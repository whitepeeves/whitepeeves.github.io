import * as THREE from 'three/webgpu'
import { mulberry32 } from './shapes.js'

// Plantas de cultivo con hojas curvadas, tallos y frutos. Cada geometría es una planta (o una mata);
// 'sway' dice cuánto la mueve el viento en cada punto.
class Plant
{
    constructor() { this.p = []; this.c = []; this.s = []; this.i = [] }
    vertex(x, y, z, col, sway) { this.p.push(x, y, z); this.c.push(col.r, col.g, col.b); this.s.push(sway); return this.p.length / 3 - 1 }
    // cinta curva: nace en from, sale en dirección a, sube y cae
    leaf(from, a, length, width, rise, droop, c0, c1, sway = 1, segments = 5, fold = 0.35)
    {
        const dx = Math.cos(a), dz = Math.sin(a), base = this.p.length / 3, col = new THREE.Color()
        for(let k = 0; k <= segments; k++)
        {
            const t = k / segments, w = width * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.7) * (1 - t * 0.25)
            const out = length * t, y = from[1] + rise * Math.sin(t * Math.PI * 0.62) - droop * t * t
            col.copy(c0).lerp(c1, t)
            const x = from[0] + dx * out, z = from[2] + dz * out
            this.vertex(x - dz * w, y + w * fold, z + dx * w, col, sway * (0.4 + t * 0.6)); this.vertex(x, y, z, col.clone().multiplyScalar(0.86), sway * (0.4 + t * 0.6)); this.vertex(x + dz * w, y + w * fold, z - dx * w, col, sway * (0.4 + t * 0.6))
            if(k) { const q = base + (k - 1) * 3; this.i.push(q, q + 1, q + 3, q + 1, q + 4, q + 3, q + 1, q + 2, q + 4, q + 2, q + 5, q + 4) }
        }
    }
    tube(points, radii, colors, sides = 6, sway = null)
    {
        const base = this.p.length / 3
        points.forEach((p, k) => { for(let i = 0; i < sides; i++) { const a = i / sides * 6.283; this.vertex(p[0] + Math.cos(a) * radii[k], p[1], p[2] + Math.sin(a) * radii[k], colors[k], sway ? sway[k] : p[1]) } })
        for(let k = 0; k < points.length - 1; k++) for(let i = 0; i < sides; i++) { const a = base + k * sides + i, b = base + k * sides + (i + 1) % sides; this.i.push(a, a + sides, b, b, a + sides, b + sides) }
    }
    build()
    {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 1)); g.setIndex(this.i); g.computeVertexNormals()
        return g
    }
}
const C = (h) => new THREE.Color(h)

export function wheat(seed = 1)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant()
    for(let k = 0; k < 8; k++)
    {
        const x = R(-0.27, 0.27), z = R(-0.27, 0.27), h = R(0.68, 0.95), a = R(0, 6.28), lean = R(0.03, 0.14), green = C('#7d7a30'), gold = C(['#d9b04e', '#e6c369', '#c99a3c'][k % 3])
        const at = (t) => [x + Math.cos(a) * lean * t * t, h * t, z + Math.sin(a) * lean * t * t]
        q.tube([at(0), at(0.5), at(1)], [0.0055, 0.0045, 0.0035], [green, gold.clone().multiplyScalar(0.85), gold], 3, [0, 0.35, 1])
        q.leaf(at(0.35), a + 2, 0.24, 0.007, 0.1, 0.12, green, gold, 0.6, 3)
        // espiga: granos en dos hileras y aristas
        const top = at(1), nod = [Math.cos(a) * 0.035, Math.sin(a) * 0.035]
        for(let g = 0; g < 5; g++)
        {
            const t = g / 5, cx = top[0] + nod[0] * t * 1.6, cy = top[1] + t * 0.1, cz = top[2] + nod[1] * t * 1.6
            for(const s of [0, Math.PI]) q.leaf([cx, cy, cz], a + 1.57 + s, 0.017, 0.0085, 0.022, -0.012, gold, gold.clone().multiplyScalar(1.12), 1, 2, 0.8)
        }
        for(const s of [-0.5, 0.5]) q.leaf([top[0] + nod[0], top[1] + 0.08, top[2] + nod[1]], a + s, 0.03, 0.0016, 0.1, -0.02, gold, C('#f2dc9a'), 1, 2)
    }
    return q.build()
}

export function corn(seed = 2)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant(), h = R(1.9, 2.25), stem = C('#6c8a35'), pale = C('#93a548')
    q.tube([[0, 0, 0], [0.01, h * 0.4, 0], [0.02, h * 0.8, 0.01], [0.03, h, 0.02]], [0.021, 0.018, 0.012, 0.005], [C('#7a7a3a'), stem, stem, pale], 6, [0, 0.2, 0.7, 1])
    let a = R(0, 6)
    for(let k = 0; k < 10; k++) { const t = 0.1 + k * 0.085; a += Math.PI + R(-0.35, 0.35); q.leaf([0.012 * t, h * t, 0], a, R(0.6, 0.88) * (1 - Math.abs(t - 0.45) * 0.55), 0.037, 0.34, R(0.4, 0.75), C(k < 2 ? '#a0923f' : '#4f7a2b'), C(k < 2 ? '#b9a358' : '#86a746'), 0.35 + t * 0.7, 6) }
    // mazorcas con barbas
    for(const [t, d] of [[0.42, 0.4], [0.52, 3.4]])
    {
        const b = [Math.cos(d) * 0.035, h * t, Math.sin(d) * 0.035], o = [Math.cos(d) * 0.11, h * t + 0.21, Math.sin(d) * 0.11], m = b.map((v, i) => (v + o[i]) / 2)
        q.tube([b, m, [m[0] * 1.25, m[1] + 0.05, m[2] * 1.25], o], [0.016, 0.033, 0.03, 0.006], [C('#88a044'), C('#9db356'), C('#b7bf62'), C('#d9c26a')], 7, [0.4, 0.45, 0.5, 0.5])
        for(let k = 0; k < 4; k++) q.leaf(o, d + k * 1.6, 0.05, 0.003, 0.03, 0.07, C('#8a4d24'), C('#5e3015'), 0.7, 2)
    }
    for(let k = 0; k < 7; k++) q.leaf([0.03, h, 0.02], k * 0.9, 0.13, 0.005, 0.22, 0.05, C('#c9a85a'), C('#dcc07a'), 1, 3)
    return q.build()
}

export function sunflower(seed = 3)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant(), h = R(1.55, 1.95), green = C('#5b7f2f'), dark = C('#466a27')
    const tip = [0.05, h, 0.1]
    q.tube([[0, 0, 0], [0, h * 0.5, 0.01], [0.02, h * 0.92, 0.04], tip], [0.02, 0.016, 0.012, 0.012], [dark, green, green, green], 6, [0, 0.25, 0.85, 1])
    for(let k = 0; k < 8; k++) { const t = 0.18 + k * 0.095; q.leaf([0, h * t, 0.01], k * 2.4 + R(-0.2, 0.2), R(0.24, 0.36), 0.085, 0.12, R(0.1, 0.24), dark, C('#7a9a3c'), 0.4 + t * 0.6, 4, 0.2) }
    // capítulo: mira al sol y algo hacia abajo
    const n = new THREE.Vector3(-0.72, 0.18, 0.38).normalize(), u = new THREE.Vector3(0, 1, 0).cross(n).normalize(), v = n.clone().cross(u), r = R(0.085, 0.115), O = new THREE.Vector3(tip[0], tip[1] + 0.02, tip[2]).addScaledVector(n, 0.03)
    const at = (a, d, f) => O.clone().addScaledVector(u, Math.cos(a) * d).addScaledVector(v, Math.sin(a) * d).addScaledVector(n, f)
    const ring = (count, r0, r1, width, f0, f1, c0, c1, shift) => { for(let k = 0; k < count; k++) { const a = (k + shift) / count * 6.283, w = width, m = (r0 + r1) / 2, b = q.p.length / 3, pts = [at(a, r0, f0), at(a - w / m / 2, m, (f0 + f1) / 2 + 0.008), at(a + w / m / 2, m, (f0 + f1) / 2 + 0.008), at(a, r1, f1)]; pts.forEach((p, i) => q.vertex(p.x, p.y, p.z, i ? (i === 3 ? c1 : c0.clone().lerp(c1, 0.5)) : c0, 1)); q.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2) } }
    ring(17, r * 0.85, r * 2.05, 0.055, 0.0, 0.012, C('#c9780f'), C('#f6c21f'), 0); ring(15, r * 0.85, r * 1.85, 0.05, 0.012, 0.03, C('#d98a12'), C('#ffd23a'), 0.5); ring(12, r * 0.8, r * 1.35, 0.05, -0.02, -0.03, green, dark, 0.2)
    const rings = [[0, 0.026, '#5a3a16'], [r * 0.4, 0.024, '#6b451a'], [r * 0.75, 0.02, '#3a2210'], [r, 0.004, '#8a5a1c'], [r * 0.7, -0.03, '#5b7f2f'], [0.01, -0.035, '#5b7f2f']], b = q.p.length / 3, S = 14
    rings.forEach(([d, f, col]) => { for(let k = 0; k < S; k++) { const p = at(k / S * 6.283, d, f); q.vertex(p.x, p.y, p.z, C(col), 1) } })
    for(let j = 0; j < rings.length - 1; j++) for(let k = 0; k < S; k++) { const a = b + j * S + k, e = b + j * S + (k + 1) % S; q.i.push(a, a + S, e, e, a + S, e + S) }
    return q.build()
}

export function cabbage(seed = 4)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant()
    for(let ring = 0; ring < 4; ring++) for(let k = 0; k < 7 - ring; k++)
    {
        const a = k / (7 - ring) * 6.283 + ring * 0.7 + R(-0.1, 0.1), L = 0.27 - ring * 0.045
        q.leaf([Math.cos(a) * 0.02, 0.04 + ring * 0.03, Math.sin(a) * 0.02], a, L, 0.1 - ring * 0.012, 0.045 + ring * 0.06, 0.03 - ring * 0.035, C(['#4a7340', '#5d8a4c', '#7fa862', '#a5c47f'][ring]), C(['#6f9560', '#82a970', '#a0c284', '#bdd49a'][ring]), 0.1, 4, 0.55 + ring * 0.15)
    }
    const b = q.p.length / 3, S = 9, N = 5
    for(let j = 0; j <= N; j++) for(let k = 0; k < S; k++) { const t = j / N * Math.PI * 0.62, a = k / S * 6.283, r = 0.1 * Math.sin(t) * (1 + Math.sin(a * 3) * 0.06); q.vertex(Math.cos(a) * r, 0.1 + 0.1 * Math.cos(t), Math.sin(a) * r, C('#c3d9a0').multiplyScalar(0.85 + 0.15 * Math.cos(t)), 0.05) }
    for(let j = 0; j < N; j++) for(let k = 0; k < S; k++) { const a = b + j * S + k, e = b + j * S + (k + 1) % S; q.i.push(a, e, a + S, e, e + S, a + S) }
    return q.build()
}

export function pumpkin(seed = 5)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant(), r = R(0.17, 0.25), S = 30, N = 9, b = 0
    for(let j = 0; j <= N; j++) for(let k = 0; k < S; k++)
    {
        const t = j / N * Math.PI, a = k / S * 6.283, rib = 1 - 0.1 * Math.pow(Math.abs(Math.cos(a * 5)), 3) * Math.sin(t), d = r * Math.sin(t) * rib
        const col = C('#d9731a').lerp(C('#a84d10'), Math.pow(Math.abs(Math.cos(a * 5)), 4) * 0.8).lerp(C('#b99a3a'), Math.max(0, Math.cos(t)) * 0.2)
        q.vertex(Math.cos(a) * d, r * 0.72 + r * 0.72 * Math.cos(t) - Math.exp(-Math.pow(Math.sin(t) * 3, 2)) * r * 0.13 * Math.sign(Math.cos(t)), Math.sin(a) * d, col, 0)
    }
    for(let j = 0; j < N; j++) for(let k = 0; k < S; k++) { const a = b + j * S + k, e = b + j * S + (k + 1) % S; q.i.push(a, e, a + S, e, e + S, a + S) }
    q.tube([[0, r * 1.25, 0], [0.01, r * 1.55, 0.01], [0.05, r * 1.72, 0.03]], [0.028, 0.02, 0.016], [C('#6d6a35'), C('#7f7a40'), C('#8f8a4c')], 6, [0, 0, 0])
    for(let k = 0; k < 9; k++) { const a = k * 2.4, d = R(0.2, 0.55); q.leaf([Math.cos(a) * d, 0.02, Math.sin(a) * d], a + R(-0.8, 0.8), R(0.2, 0.3), 0.11, 0.2, R(0.02, 0.1), C('#41682c'), C('#6f9440'), 0.35, 4, 0.25) }
    return q.build()
}

export function tomato(seed = 6)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant()
    q.tube([[0.03, 0, 0], [0.03, 1.35, 0]], [0.014, 0.012], [C('#8a6a45'), C('#a58258')], 5, [0, 0]) // tutor
    q.tube([[0, 0, 0], [0.02, 0.6, 0.02], [0.03, 1.2, 0]], [0.012, 0.01, 0.005], [C('#5d7a34'), C('#64853a'), C('#7f9d4a')], 5, [0, 0.2, 0.4])
    for(let k = 0; k < 20; k++) { const t = 0.12 + k / 20 * 0.85; q.leaf([0.02, 1.2 * t, 0], k * 2.4, R(0.2, 0.32) * (1.15 - t * 0.5), 0.05, 0.08, R(0.08, 0.2), C('#3d6428'), C('#6d9040'), 0.3 + t * 0.4, 4, 0.2) }
    for(let k = 0; k < 9; k++)
    {
        const a = k * 2.1, y = R(0.25, 0.95), d = R(0.07, 0.13), r = R(0.028, 0.042), b = q.p.length / 3, ripe = C(k % 4 === 0 ? '#c9a23a' : k % 3 ? '#c8281c' : '#d9531e'), S = 8, N = 5
        for(let j = 0; j <= N; j++) for(let i = 0; i < S; i++) { const t = j / N * Math.PI, e = i / S * 6.283; q.vertex(Math.cos(a) * d + Math.cos(e) * r * Math.sin(t), y + r * 0.9 * Math.cos(t), Math.sin(a) * d + Math.sin(e) * r * Math.sin(t), ripe, 0.25) }
        for(let j = 0; j < N; j++) for(let i = 0; i < S; i++) { const p = b + j * S + i, e = b + j * S + (i + 1) % S; q.i.push(p, e, p + S, e, e + S, p + S) }
    }
    return q.build()
}

// mata redonda de lavanda en plena flor
export function lavender(seed = 7)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant()
    for(let k = 0; k < 16; k++) q.leaf([0, 0.02, 0], k * 2.4, R(0.16, 0.26), 0.009, R(0.18, 0.26), 0.02, C('#5f7350'), C('#8d9f78'), 0.25, 3)
    for(let k = 0; k < 26; k++)
    {
        const a = k * 2.4, d = Math.sqrt(k / 26) * 0.3, h = R(0.46, 0.62) - d * 0.35, x = Math.cos(a) * d, z = Math.sin(a) * d, green = C('#6f8558')
        q.tube([[x * 0.25, 0.05, z * 0.25], [x, h, z]], [0.0035, 0.0028], [green, green], 3, [0, 0.8])
        const violet = C(['#7a5bb5', '#8d6cc7', '#6a4aa3'][k % 3]), pale = violet.clone().lerp(C('#c9b4ec'), 0.45)
        q.tube([[x, h - 0.01, z], [x * 1.03, h + 0.035, z * 1.03], [x * 1.06, h + 0.08, z * 1.06], [x * 1.08, h + 0.115, z * 1.08]], [0.007, 0.0145, 0.012, 0.003], [violet, violet, pale, violet], 4, [0.8, 0.9, 1, 1])
    }
    return q.build()
}

// cepa en espaldera: tronco retorcido, poste, pámpanos y racimos
export function vine(seed = 8)
{
    const rand = mulberry32(seed), R = (a, b) => a + rand() * (b - a), q = new Plant(), bark = C('#5b4634'), post = C('#8a7355'), wire = C('#6f7072')
    q.tube([[0, 0, 0], [0.04, 0.25, 0.02], [-0.02, 0.5, -0.02], [0.01, 0.78, 0]], [0.04, 0.032, 0.03, 0.026], [bark, bark, bark, bark], 7, [0, 0, 0, 0])
    q.tube([[0.62, 0, 0], [0.62, 1.62, 0]], [0.032, 0.028], [post, post], 6, [0, 0])
    for(const y of [0.8, 1.15, 1.5]) q.tube([[-0.62, y, 0], [0.62, y, 0]].map(p => [p[0], p[1], p[2]]), [0.004, 0.004], [wire, wire], 3, [0, 0])
    for(const s of [-1, 1]) q.tube([[0.01, 0.78, 0], [s * 0.3, 0.84, 0.01], [s * 0.6, 0.82, 0]], [0.02, 0.014, 0.009], [bark, bark, bark], 5, [0, 0.05, 0.05])
    for(let k = 0; k < 54; k++) { const x = R(-0.64, 0.64), y = R(0.72, 1.58), a = R(0, 6.28); q.leaf([x, y, R(-0.07, 0.07)], a, R(0.12, 0.2), R(0.055, 0.085), 0.05, R(0.05, 0.13), C(k % 9 ? '#4f7a2a' : '#a88a2c'), C(k % 9 ? '#86a83e' : '#c4a640'), 0.12 + (y - 0.7) * 0.25, 3, 0.3) }
    for(let g = 0; g < 6; g++)
    {
        const cx = R(-0.5, 0.5), cy = R(0.76, 0.95), cz = R(0.04, 0.09) * (g % 2 ? 1 : -1), tone = C(['#4b2350', '#5b2c5c', '#3b1d45'][g % 3])
        for(let b = 0; b < 11; b++)
        {
            const t = b / 11, r = 0.017, d = 0.032 * (1 - t), a = b * 2.4, base = q.p.length / 3, px = cx + Math.cos(a) * d, py = cy - t * 0.13, pz = cz + Math.sin(a) * d
            for(const [x, y, z] of [[0, r, 0], [r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r], [0, -r, 0]]) q.vertex(px + x, py + y, pz + z, y > 0 ? tone.clone().lerp(C('#8d6a96'), 0.5) : tone, 0.08)
            q.i.push(...[0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1].map(i => base + i))
        }
    }
    return q.build()
}
