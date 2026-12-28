import { TRAILS, BRIDGES, NUEVA } from '../wild.js'
import { buildPaths, trackSamples } from '../shapes.js'
import { inside } from '../../game/Colliders.js'

// La red de caminos de la isla: sendas y caminos de los pueblos en un solo grafo, con un nudo cada par de metros.
// ancho: hueco libre a los lados en cada nudo (0 a 1,6 m). Por donde no cabe un carro solo se va a pie.
const STEP = 2, JOIN = 3.4
// en la isla enorme, solo lo que queda a un paseo del valle: la red entera no cabría
const cercanas = () => TRAILS.flatMap(t => { const out = []; let on = null; for(const p of t.points) if(Math.hypot(p[0] - 190, p[1] + 20) < 1100) { if(!on) out.push(on = []); on.push(p) } else on = null; return out.filter(l => l.length > 1) })
export class Rutas
{
    constructor({ colliders, ground, deck })
    {
        Object.assign(this, { colliders, ground, deck }); this.x = []; this.z = []; this.links = []; this.grid = new Map(); const key = (x, z) => Math.floor(x / 4) * 4096 + Math.floor(z / 4)
        const node = (x, z) => { const k = this.x.length; this.x.push(x); this.z.push(z); this.links.push([]); const g = key(x, z); (this.grid.get(g) ?? this.grid.set(g, []).get(g)).push(k); return k }
        const join = (a, b) => { if(a !== b && !this.links[a].includes(b)) { this.links[a].push(b); this.links[b].push(a) } }
        for(const path of [...(NUEVA ? cercanas() : TRAILS.map(t => t.points)), ...BRIDGES.map(b => [b.a, b.b]), ...buildPaths().map(p => p.points)])
        {
            let last = -1; const line = []; for(let i = 0; i < path.length; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1] ?? path[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP)); for(let q = 0; q < n; q++) line.push([ax + (bx - ax) * q / n, az + (bz - az) * q / n]) }
            const ids = new Set(); for(const [x, z] of line) { const k = node(x, z); ids.add(k); if(last >= 0) join(last, k); last = k; for(let dx = -4; dx <= 4; dx += 4) for(let dz = -4; dz <= 4; dz += 4) for(const o of this.grid.get(key(x + dx, z + dz)) ?? []) if(!ids.has(o) && Math.hypot(this.x[o] - x, this.z[o] - z) < JOIN) join(k, o) }
        }
        const n = this.n = this.x.length; this.wide = new Float32Array(n).fill(1.6); this.y = new Float32Array(n); for(let k = 0; k < n; k++) { const x = this.x[k], z = this.z[k], y = this.y[k] = ground(x, z); if(deck?.(x, z) != null) this.wide[k] = Math.min(this.wide[k], 1.1) }
        const C = colliders, put = (o) =>
        {
            if(o.moving || o.relief || o.off || o.door) return; const e = (o.hw === undefined ? o.r : Math.hypot(o.hw, o.hd)) + 1.6
            for(let gx = Math.floor((o.x - e) / 4); gx <= Math.floor((o.x + e) / 4); gx++) for(let gz = Math.floor((o.z - e) / 4); gz <= Math.floor((o.z + e) / 4); gz++) for(const k of this.grid.get(gx * 4096 + gz) ?? [])
            {
                if((o.top ?? Infinity) < this.y[k] + 0.4 || (o.base ?? -Infinity) > this.y[k] + 2.2 || o.soft) continue; while(this.wide[k] > 0 && inside(o, this.x[k], this.z[k], this.wide[k])) this.wide[k] = Math.max(0, this.wide[k] - 0.2)
            }
        }
        C.circles.forEach(put); C.boxes.forEach(put); this.memo = new Map()
    }
    nearest(x, z, most = 30) { let b = -1, d = most * most; for(let k = 0; k < this.n; k++) { const e = (this.x[k] - x) ** 2 + (this.z[k] - z) ** 2; if(e < d) { d = e; b = k } } return b }

    // camino más corto entre dos puntos; room: hueco que necesita (0,3 a pie, 1 con carro). Devuelve [{ x, z, y, w }] o null
    find(a, b, room = 0.3)
    {
        const s = this.nearest(a.x, a.z), e = this.nearest(b.x, b.z); if(s < 0 || e < 0) return null; const key = `${s},${e},${room}`; if(this.memo.has(key)) return this.memo.get(key)
        const D = new Float64Array(this.n).fill(Infinity), from = new Int32Array(this.n).fill(-1), heap = [[0, s]]; D[s] = 0
        const push = (v) => { let i = heap.length; heap.push(v); while(i) { const p = (i - 1) >> 1; if(heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p } heap[i] = v }, pop = () => { const t = heap[0], v = heap.pop(); if(heap.length) { let i = 0; for(;;) { let c = i * 2 + 1; if(c >= heap.length) break; if(c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if(heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c } heap[i] = v } return t }
        while(heap.length)
        {
            const [d, k] = pop(); if(k === e) break; if(d > D[k]) continue
            for(const q of this.links[k]) { const l = Math.hypot(this.x[q] - this.x[k], this.z[q] - this.z[k]), up = Math.abs(this.y[q] - this.y[k]) / Math.max(0.5, l), c = l * (1 + up * 2 + (this.wide[q] < room ? 60 : 0) + (up > (room > 0.6 ? 0.42 : 1.1) ? 60 : 0)); if(d + c < D[q]) { D[q] = d + c; from[q] = k; push([d + c, q]) } }
        }
        let out = null; if(D[e] < Infinity) { out = []; for(let k = e; k >= 0; k = from[k]) out.push({ x: this.x[k], z: this.z[k], y: this.y[k], w: this.wide[k] }); out.reverse(); out.tight = out.filter(p => p.w < room).length } this.memo.set(key, out); return out
    }
}
