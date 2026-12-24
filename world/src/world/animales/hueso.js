import { RIGS } from './esqueletos.js'

// Matemática del esqueleto. Cada hueso se coloca con un giro 3×3 (filas en R) y la posición de su articulación (P), en el espacio
// del animal: x a su izquierda, y arriba, z hacia delante, en metros del modelo. No hace falta más: la malla solo pide «dónde está
// ahora esta articulación y cuánto ha girado».
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x) }
export const lerp = (a, b, t) => a + (b - a) * t
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const ease = (dt, rate) => 1 - Math.exp(-dt * rate)
// ruido suave de una dimensión, para que nada se repita como un reloj
const h1 = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
export const noise = (x) => { const i = Math.floor(x), f = smooth(x - i); return (h1(i) * (1 - f) + h1(i + 1) * f) * 2 - 1 }

// giro: cabeceo (x, positivo = morro abajo), guiñada (y, positivo = a su izquierda) y balanceo (z)
export function euler(out, pitch, yaw, roll)
{
    const a = Math.cos(pitch), b = Math.sin(pitch), c = Math.cos(yaw), d = Math.sin(yaw), e = Math.cos(roll), f = Math.sin(roll)
    out[0] = c * e + d * f * b; out[1] = d * e * b - c * f; out[2] = a * d
    out[3] = a * f; out[4] = a * e; out[5] = -b
    out[6] = c * f * b - d * e; out[7] = d * f + c * e * b; out[8] = a * c
    return out
}
export function mul(out, o, A, ao, B)       // out[o..] = A[ao..] · B
{
    for(let i = 0; i < 3; i++)
    {
        const x = A[ao + i * 3], y = A[ao + i * 3 + 1], z = A[ao + i * 3 + 2]
        out[o + i * 3] = x * B[0] + y * B[3] + z * B[6]; out[o + i * 3 + 1] = x * B[1] + y * B[4] + z * B[7]; out[o + i * 3 + 2] = x * B[2] + y * B[5] + z * B[8]
    }
}

const PARENT = {
    lomo: 'pelvis', cruz: 'lomo', cuello1: 'cruz', cuello2: 'cuello1', cabeza: 'cuello2', oreja_i: 'cabeza', oreja_d: 'cabeza', cola1: 'pelvis', cola2: 'cola1', cola3: 'cola2',
}
export class Rig
{
    constructor(name)
    {
        const data = RIGS[name]; this.name = name; this.bones = data.bones; this.n = data.bones.length; this.joints = data.joints
        this.at = Object.fromEntries(data.bones.map((b, i) => [b, i])); this.rest = new Float64Array(this.n * 3); data.bones.forEach((b, i) => this.rest.set(data.joints[b], i * 3))
        this.parent = data.bones.map(b => { let p = PARENT[b]; while(p && !(p in this.at)) p = PARENT[p]; return p ? this.at[p] : -1 })
    }
}

const E = new Float64Array(9)
export class Pose
{
    constructor(rig) { this.rig = rig; this.R = new Float64Array(rig.n * 9); this.P = new Float64Array(rig.n * 3); for(let i = 0; i < rig.n; i++) this.R[i * 9] = this.R[i * 9 + 4] = this.R[i * 9 + 8] = 1; this.P.set(rig.rest) }
    root(i, x, y, z, pitch, yaw, roll) { this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z; euler(E, pitch, yaw, roll); this.R.set(E, i * 9) }
    // hueso colgado de su padre, girado respecto a él; stretch alarga el tramo que los une
    bend(i, pitch, yaw, roll, stretch = 1, parent = this.rig.parent[i])
    {
        const { R, P } = this, r = this.rig.rest, dx = (r[i * 3] - r[parent * 3]) * stretch, dy = (r[i * 3 + 1] - r[parent * 3 + 1]) * stretch, dz = (r[i * 3 + 2] - r[parent * 3 + 2]) * stretch, k = parent * 9
        for(let c = 0; c < 3; c++) P[i * 3 + c] = P[parent * 3 + c] + R[k + c * 3] * dx + R[k + c * 3 + 1] * dy + R[k + c * 3 + 2] * dz
        euler(E, pitch, yaw, roll); mul(R, i * 9, R, k, E)
    }
    // punto del reposo llevado por el hueso i
    point(i, x, y, z, out)
    {
        const { R, P } = this, r = this.rig.rest, dx = x - r[i * 3], dy = y - r[i * 3 + 1], dz = z - r[i * 3 + 2], k = i * 9
        for(let c = 0; c < 3; c++) out[c] = P[i * 3 + c] + R[k + c * 3] * dx + R[k + c * 3 + 1] * dy + R[k + c * 3 + 2] * dz
        return out
    }
    swell(i, k) { for(let c = 0; c < 3; c++) { this.R[i * 9 + c * 3] *= k; this.R[i * 9 + c * 3 + 1] *= 1 + (k - 1) * 0.7 } } // respiración
    // escribe las matrices de los huesos ya en el mundo: 3 téxeles por hueso
    // gx, gz: cuesta del suelo; el cuerpo se inclina con ella sin despegar las patas
    write(array, offset, x, y, z, yaw, size, gx = 0, gz = 0)
    {
        const { R, P } = this, r = this.rig.rest, c = Math.cos(yaw) * size, s = Math.sin(yaw) * size
        for(let i = 0; i < this.rig.n; i++)
        {
            const k = i * 9, a = i * 3, rx = r[a], ry = r[a + 1], rz = r[a + 2]
            const tx = P[a] - R[k] * rx - R[k + 1] * ry - R[k + 2] * rz, ty = P[a + 1] - R[k + 3] * rx - R[k + 4] * ry - R[k + 5] * rz, tz = P[a + 2] - R[k + 6] * rx - R[k + 7] * ry - R[k + 8] * rz
            for(let q = 0; q < 3; q++) { const u = R[k + q], v = R[k + 3 + q], w = R[k + 6 + q]; array[offset + q] = c * u + s * w; array[offset + 4 + q] = size * v; array[offset + 8 + q] = c * w - s * u }
            array[offset + 3] = x + c * tx + s * tz; array[offset + 7] = y + size * ty; array[offset + 11] = z + c * tz - s * tx
            if(gx || gz) for(let q = 0; q < 4; q++) array[offset + 4 + q] += gx * (array[offset + q] - (q === 3 ? x : 0)) + gz * (array[offset + 8 + q] - (q === 3 ? z : 0))
            offset += 12
        }
    }
}

// ── Patas ──────────────────────────────────────────────────────────────────────────────────────────────
// Una pata son dos o tres segmentos que se pliegan a la vez. Se busca cuánto hay que plegarla para que quepa justo entre el hombro y
// el menudillo, y después se orienta hacia él: por eso el pie llega siempre a su sitio y las rodillas doblan hacia donde deben.
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1e-9; v[0] /= l; v[1] /= l; v[2] /= l; return l }
const cross = (o, a, b) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o }
const X = [0, 0, 0], e1 = [0, 0, 0], e2 = [0, 0, 0], d1 = [0, 0, 0], M = new Float64Array(9), N = new Float64Array(9)
const frame = (m, d, x) => { const u = d1; u[0] = x[0]; u[1] = x[1]; u[2] = x[2]; const k = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; for(let i = 0; i < 3; i++) u[i] -= d[i] * k; norm(u); const w0 = u[1] * d[2] - u[2] * d[1], w1 = u[2] * d[0] - u[0] * d[2], w2 = u[0] * d[1] - u[1] * d[0]; m[0] = u[0]; m[3] = u[1]; m[6] = u[2]; m[1] = d[0]; m[4] = d[1]; m[7] = d[2]; m[2] = w0; m[5] = w1; m[8] = w2 }

export class Limb
{
    // names: articulaciones de arriba abajo, la última es el menudillo (P del pie); tip: la punta del pie que pisa
    constructor(rig, names, tip)
    {
        this.rig = rig; this.i = names.map(n => rig.at[n]); const J = names.map(n => rig.joints[n]); this.tip = tip; this.J = J; this.count = names.length - 1
        this.len = []; this.ang = []; this.basis = []
        for(let k = 0; k < this.count; k++) { const d = [0, 1, 2].map(c => J[k + 1][c] - J[k][c]); this.len.push(norm(d)); this.ang.push(Math.atan2(d[2], -d[1])); const m = new Float64Array(9); frame(m, d, [1, 0, 0]); this.basis.push(m) }
        this.delta = []; this.sign = []; for(let k = 1; k < this.count; k++) { const d = this.ang[k] - this.ang[k - 1]; this.delta.push(d); this.sign.push(d === 0 ? 1 : Math.sign(d)) }
        this.max = this.len.reduce((a, b) => a + b, 0); this.foot = [0, 1, 2].map(c => J.at(-1)[c] - tip[c]); this.out = names.map(() => [0, 0, 0])
    }
    fold(u, mix)        // pliega y devuelve la distancia que cubre; deja en e y f el extremo (abajo, adelante)
    {
        let a = this.ang[0], x = Math.cos(a) * this.len[0], z = Math.sin(a) * this.len[0]; this.a = this.a ?? []; this.a[0] = a
        for(let k = 1; k < this.count; k++)
        {
            const s = this.sign[k - 1], bend = clamp(Math.abs(this.delta[k - 1]) * (u < 0 ? Math.max(0, 1 + u) : 1) + Math.max(0, u) * mix[k - 1], 0.04, 2.72); a += s * bend; this.a[k] = a
            x += Math.cos(a) * this.len[k]; z += Math.sin(a) * this.len[k]
        }
        this.e = x; this.f = z; return Math.hypot(x, z)
    }
    // alcance con la pata casi estirada
    get reach() { return this.span ??= this.fold(-0.8, [0, 0]) }
    // A: hombro o cadera; T: menudillo; side: hacia dónde mira el eje de las rodillas; splay las abre hacia fuera
    solve(pose, A, T, mix, splay, footPitch, footYaw, axis = null)
    {
        const { P, R } = pose, n = this.count; e1[0] = T[0] - A[0]; e1[1] = T[1] - A[1]; e1[2] = T[2] - A[2]; const D = norm(e1)
        let lo = -1, hi = 3.2
        for(let k = 0; k < 15; k++) { const u = (lo + hi) / 2; if(this.fold(u, mix) > D) lo = u; else hi = u }
        this.fold((lo + hi) / 2, mix); const turn = -Math.atan2(this.f, this.e)
        X[0] = 1; X[1] = 0; X[2] = 0; if(axis) { X[0] = axis[0]; X[1] = axis[1]; X[2] = axis[2] }
        const k = X[0] * e1[0] + X[1] * e1[1] + X[2] * e1[2]; for(let c = 0; c < 3; c++) X[c] -= e1[c] * k; norm(X); cross(e2, e1, X)
        if(splay) { const c = Math.cos(splay), s = Math.sin(splay); for(let q = 0; q < 3; q++) { const x = X[q], f = e2[q]; X[q] = x * c + f * s; e2[q] = f * c - x * s } }
        let x = A[0], y = A[1], z = A[2]
        for(let q = 0; q < n; q++)
        {
            const i = this.i[q], a = this.a[q] + turn, c = Math.cos(a), s = Math.sin(a), d = this.out[q]; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z
            d[0] = e1[0] * c + e2[0] * s; d[1] = e1[1] * c + e2[1] * s; d[2] = e1[2] * c + e2[2] * s; frame(M, d, X)
            const B = this.basis[q]; for(let r = 0; r < 3; r++) for(let t = 0; t < 3; t++) R[i * 9 + r * 3 + t] = M[r * 3] * B[t * 3] + M[r * 3 + 1] * B[t * 3 + 1] + M[r * 3 + 2] * B[t * 3 + 2]
            x += d[0] * this.len[q]; y += d[1] * this.len[q]; z += d[2] * this.len[q]
        }
        const i = this.i[n]; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; euler(N, footPitch, footYaw, 0); R.set(N, i * 9)
    }
    // dónde queda el menudillo si la punta pisa en T con el pie inclinado
    heel(T, pitch, yaw, out)
    {
        const [fx, fy, fz] = this.foot, c = Math.cos(pitch), s = Math.sin(pitch), y = fy * c - fz * s, z = fy * s + fz * c, a = Math.cos(yaw), b = Math.sin(yaw)
        out[0] = T[0] + fx * a + z * b; out[1] = T[1] + y; out[2] = T[2] + z * a - fx * b; return out
    }
}
