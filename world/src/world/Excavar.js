import * as THREE from 'three/webgpu'
import { mulberry32 } from './shapes.js'

// La roca de una mina como volumen: un byte cada 15 cm con los centímetros que hay hasta la pared (negativo, hueco). Al picar se resta una
// bola y se rehacen los trozos de malla que toca, así que se excava de verdad y por donde uno quiera.
const C = 0.15, X0 = -16.5, Y0 = -0.15, Z0 = -36, NX = 221, NY = 50, NZ = 256, SIZE = 24
export const BOCADO = 0.4, TOPE = 2600 // radio de cada golpe, y golpes que se guardan por mina
const MOUTH = -1.2                      // de ahí hacia fuera la roca es del modelo de la boca
const clamp = (v, a, b) => v < a ? a : v > b ? b : v

export async function cargarHueco(base)
{
    const info = await (await fetch(base + 'models/mina.json')).json(); let data = await (await fetch(base + 'models/mina.bin')).arrayBuffer()
    if(new Uint8Array(data, 0, 1)[0] === 0x1f) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    return { ...info, data: new Int8Array(data) }
}
// metros hasta la pared en la mina sin tocar, para las que no están activas
export function sinTocar(base)
{
    const [nx, ny, nz] = base.n, { data, cell } = base
    return (x, y, z) => { const i = Math.round((x - base.x0) / cell), j = Math.round((y - base.y0) / cell), k = Math.round((z - base.z0) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1.27 : data[(i * ny + j) * nz + k] / 100 }
}

export class Excavacion
{
    constructor({ base, mine, material, digs = [] })
    {
        this.mine = mine; this.material = material; this.group = new THREE.Group(); this.field = new Int8Array(NX * NY * NZ).fill(127); this.digs = []; this.chunks = new Map(); this.queue = []
        const [nx, ny, nz] = base.n, di = Math.round((base.x0 - X0) / C), dk = Math.round((base.z0 - Z0) / C)
        for(let i = 0; i < nx; i++) for(let j = 0; j < ny; j++) this.field.set(base.data.subarray((i * ny + j) * nz, (i * ny + j) * nz + Math.min(nz, NZ - dk)), ((i + di) * NY + j) * NZ + dk)
        for(const d of digs) this.carve(...d)
        // vetas: láminas inclinadas de cuarzo con oro. Las primeras asoman en las paredes; las demás hay que buscarlas
        const rand = mulberry32([...mine.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 11)), R = (a, b) => a + rand() * (b - a); this.lodes = []
        for(const v of base.vetas) this.lodes.push(this.lode(v.x + Math.sin(v.rot) * 0.4, 1.2, v.z + Math.cos(v.rot) * 0.4, R(1.6, 2.3), 0.2, rand))
        for(let n = 0; n < 44; n++) this.lodes.push(this.lode(R(-15, 15), R(0.4, 2.2), R(-35, -5), R(1.1, 2.7), R(0.13, 0.27), rand))
        for(let a = 0; a * SIZE < NX - 1; a++) for(let b = 0; b * SIZE < NY - 1; b++) for(let c = 0; c * SIZE < NZ - 1; c++) this.queue.push([a, b, c])
        // primero lo de la entrada
        this.queue.sort((p, q) => p[2] - q[2])
    }
    lode(x, y, z, r, thick, rand) { const yaw = rand() * 6.283, lean = 0.5 + rand() * 0.6, n = [Math.sin(yaw) * Math.sin(lean), Math.cos(lean), Math.cos(yaw) * Math.sin(lean)]; return { x, y, z, r, thick, n, o: rand() * 9 } }
    // cuánto hay de veta en un punto (0..1)
    vein(x, y, z)
    {
        let best = 0
        for(const l of this.lodes)
        {
            const dx = x - l.x, dy = y - l.y, dz = z - l.z, d2 = dx * dx + dy * dy + dz * dz; if(d2 > l.r * l.r) continue
            const wave = (Math.sin(x * 2.3 + l.o) * Math.sin(z * 1.9 - l.o) + Math.sin(y * 3.1 + x * 1.3 + l.o) * 0.6) * 0.11, d = Math.abs(dx * l.n[0] + dy * l.n[1] + dz * l.n[2] + wave)
            const v = clamp((l.thick - d) / 0.14, 0, 1) * clamp((l.r - Math.sqrt(d2)) / 0.5, 0, 1); if(v > best) best = v
        }
        return best
    }
    // metros hasta la pared
    at(x, y, z)
    {
        const u = (x - X0) / C, v = (y - Y0) / C, w = (z - Z0) / C, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w); if(i < 0 || j < 0 || k < 0 || i >= NX - 1 || j >= NY - 1 || k >= NZ - 1) return 1.27
        const a = u - i, b = v - j, c = w - k, F = this.field, p = (i * NY + j) * NZ + k, Q = NY * NZ, mix = (q) => { const m = F[q] * (1 - c) + F[q + 1] * c, n = F[q + NZ] * (1 - c) + F[q + NZ + 1] * c; return m * (1 - b) + n * b }
        return (mix(p) * (1 - a) + mix(p + Q) * a) / 100
    }
    // hueco, contando el suelo
    open(x, y, z) { return Math.max(this.at(x, y, z), -y + 0.012 * Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.3 - x * 1.7)) }

    carve(qi, qj, qk)
    {
        const F = this.field, m = Math.ceil(BOCADO / C) + 2, x = X0 + qi * C, y = Y0 + qj * C, z = Z0 + qk * C, o = (qi * 7 + qk * 13 + qj * 5) % 17
        for(let i = Math.max(1, qi - m); i <= Math.min(NX - 2, qi + m); i++) for(let j = Math.max(0, qj - m); j <= Math.min(NY - 2, qj + m); j++) for(let k = Math.max(1, qk - m); k <= Math.min(NZ - 2, qk + m); k++)
        {
            const px = X0 + i * C, py = Y0 + j * C, pz = Z0 + k * C, dx = px - x, dy = py - y, dz = pz - z
            // el bocado no es redondo: sale en facetas, como la piedra de verdad
            const d = Math.max(Math.abs(dx * 0.81 + dz * 0.58), Math.abs(dx * 0.58 - dz * 0.81), Math.abs(dy), Math.hypot(dx, dy, dz) * 0.86) - BOCADO + 0.05 * Math.sin(px * 9.1 + o) * Math.sin(py * 8.3 + pz * 7.7), p = (i * NY + j) * NZ + k, v = Math.round(clamp(d, -1.27, 1.27) * 100)
            if(v < F[p]) F[p] = v
        }
        this.digs.push([qi, qj, qk])
    }
    // pica en un punto; rehace lo que cambia
    bite(x, y, z)
    {
        const i = Math.round((x - X0) / C), j = Math.round((y - Y0) / C), k = Math.round((z - Z0) / C); this.carve(i, j, k)
        const m = Math.ceil(BOCADO / C) + 3, set = new Set(); for(const a of [-m, m]) for(const b of [-m, m]) for(const c of [-m, m]) set.add([(i + a) / SIZE, (j + b) / SIZE, (k + c) / SIZE].map(Math.floor).join())
        for(const key of set) { const q = key.split(',').map(Number); if(q.every(n => n >= 0)) this.mesh(...q) }
    }
    // primera roca que encuentra un rayo horizontal
    ray(x, y, z, dx, dz, far) { for(let t = 0; t < far; t += 0.05) if(this.at(x + dx * t, y, z + dz * t) > 0) return t; return null }

    // trabajo pendiente al llegar: unos cuantos trozos por fotograma
    work(ms = 5) { const end = performance.now() + ms; while(this.queue.length && performance.now() < end) this.mesh(...this.queue.pop()); return !this.queue.length }

    mesh(a, b, c)
    {
        const key = `${a},${b},${c}`, N = SIZE + 1, F = this.field, i0 = a * SIZE - 1, j0 = b * SIZE - 1, k0 = c * SIZE - 1, ids = (this.ids ??= new Int32Array(N * N * N)).fill(-1), pos = [], index = []
        const g = (i, j, k) => { if(i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ) return 127; const y = Y0 + j * C, x = X0 + i * C, z = Z0 + k * C; return Math.max(F[(i * NY + j) * NZ + k], (-y + 0.012 * Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.3 - x * 1.7)) * 100) }
        // si no hay ni un hueco, aquí no hay nada que dibujar
        let empty = true; for(let i = Math.max(0, i0); empty && i <= Math.min(NX - 1, i0 + N); i++) for(let j = Math.max(0, j0); empty && j <= Math.min(NY - 1, j0 + N); j++) { const row = (i * NY + j) * NZ; for(let k = Math.max(0, k0), to = Math.min(NZ - 1, k0 + N); k <= to; k++) if(F[row + k] < 0) { empty = false; break } }
        if(empty) return; const v = new Float32Array(8), last = Math.floor((MOUTH - Z0) / C)
        for(let p = 0; p < N; p++) for(let q = 0; q < N; q++) for(let r = 0; r < N; r++)
        {
            const i = i0 + p, j = j0 + q, k = k0 + r; if(k > last) break
            let n = 0; for(let e = 0; e < 8; e++) { v[e] = g(i + (e & 1), j + (e >> 1 & 1), k + (e >> 2)); if(v[e] < 0) n++ } if(!n || n === 8) continue
            let x = 0, y = 0, z = 0, m = 0
            for(let e = 0; e < 8; e++) for(const d of [1, 2, 4]) { if(e & d) continue; const s = v[e], t = v[e | d]; if((s < 0) === (t < 0)) continue; const f = s / (s - t); x += (e & 1) + (d === 1 ? f : 0); y += (e >> 1 & 1) + (d === 2 ? f : 0); z += (e >> 2) + (d === 4 ? f : 0); m++ }
            ids[(p * N + q) * N + r] = pos.length / 3; pos.push(X0 + (i + x / m) * C, Y0 + (j + y / m) * C, Z0 + (k + z / m) * C)
        }
        const id = (p, q, r) => ids[(p * N + q) * N + r]
        for(let p = 1; p < N; p++) for(let q = 1; q < N; q++) for(let r = 1; r < N; r++)
        {
            const i = i0 + p, j = j0 + q, k = k0 + r, s = g(i, j, k) < 0
            for(let d = 0; d < 3; d++)
            {
                const t = g(i + (d === 0), j + (d === 1), k + (d === 2)) < 0; if(s === t) continue
                const l = d === 0 ? [id(p, q, r), id(p, q - 1, r), id(p, q - 1, r - 1), id(p, q, r - 1)] : d === 1 ? [id(p, q, r), id(p, q, r - 1), id(p - 1, q, r - 1), id(p - 1, q, r)] : [id(p, q, r), id(p - 1, q, r), id(p - 1, q - 1, r), id(p, q - 1, r)]
                if(l.some(n => n < 0)) continue
                if(s) index.push(l[0], l[2], l[1], l[0], l[3], l[2]); else index.push(l[0], l[1], l[2], l[0], l[2], l[3])
            }
        }
        const old = this.chunks.get(key); if(old) { this.group.remove(old); old.geometry.dispose(); this.chunks.delete(key) } if(!index.length) return
        const count = pos.length / 3, nor = new Float32Array(count * 3), col = new Float32Array(count * 3), e = 0.11
        for(let n = 0; n < count; n++)
        {
            const x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2]; let gx = this.open(x - e, y, z) - this.open(x + e, y, z), gy = this.open(x, y - e, z) - this.open(x, y + e, z), gz = this.open(x, y, z - e) - this.open(x, y, z + e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l
            nor[n * 3] = gx; nor[n * 3 + 1] = gy; nor[n * 3 + 2] = gz
            let ao = 1; for(const d of [0.2, 0.5, 1]) ao -= Math.max(0, d + this.open(x + gx * d, y + gy * d, z + gz * d)) / d * 0.3
            col[n * 3] = this.vein(x, y, z); col[n * 3 + 1] = clamp(ao, 0.14, 1)
        }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(index); geo.computeBoundingSphere()
        const mesh = new THREE.Mesh(geo, this.material); mesh.userData.live = true; mesh.matrixAutoUpdate = true; this.group.add(mesh); this.chunks.set(key, mesh)
    }
    dispose() { for(const m of this.chunks.values()) m.geometry.dispose(); this.group.removeFromParent(); this.chunks.clear() }

    // guardar: tres bytes por golpe
    static pack(digs) { let s = ''; for(const d of digs) s += String.fromCharCode(...d); return btoa(s) }
    static unpack(text) { let s; try { s = atob(text) } catch { return [] } const out = []; for(let i = 0; i + 2 < s.length && out.length < TOPE; i += 3) { const d = [s.charCodeAt(i), s.charCodeAt(i + 1), s.charCodeAt(i + 2)]; if(d[0] < NX && d[1] < NY) out.push(d) } return out }
}
