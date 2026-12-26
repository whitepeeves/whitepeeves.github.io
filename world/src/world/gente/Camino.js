import { inside } from '../../game/Colliders.js'
import { riverMargin } from '../river.js'

// Por dónde va la gente: una rejilla por comarca con lo que estorba, lo que está pisado y lo que no, y búsqueda del camino más cómodo.
// Se levanta a ratos, unas filas por fotograma, y se rehace si aparece una casa nueva.
const CELL = 0.6, STEP = 0.46, R = 0.3
export class Camino
{
    // box: { x0, z0, x1, z1 }; ground(x, z): cota del suelo; shapes: caminos y plazas (se prefieren al campo a través)
    constructor(box, { colliders, ground, shapes, rails })
    {
        Object.assign(this, box, { colliders, ground }); this.w = Math.ceil((box.x1 - box.x0) / CELL); this.h = Math.ceil((box.z1 - box.z0) / CELL); const n = this.w * this.h
        this.cost = new Uint8Array(n); this.y = new Float32Array(n); this.row = 0; this.ready = false; this.g = new Float32Array(n); this.stamp = new Uint32Array(n); this.from = new Int32Array(n); this.shut = new Uint32Array(n); this.mark = 0
        const m = 3; this.shapes = shapes.filter(s => { const x = s.type === 'circle' ? [s.x, s.x] : [s.ax, s.bx], z = s.type === 'circle' ? [s.z, s.z] : [s.az, s.bz]; return Math.min(...x) - s.r - m < box.x1 && Math.max(...x) + s.r + m > box.x0 && Math.min(...z) - s.r - m < box.z1 && Math.max(...z) + s.r + m > box.z0 })
        this.rails = rails.filter(p => p.x > box.x0 - 4 && p.x < box.x1 + 4 && p.z > box.z0 - 4 && p.z < box.z1 + 4)
    }
    cell(x, z) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i }
    at(k) { return { x: this.x0 + (k % this.w + 0.5) * CELL, z: this.z0 + (Math.floor(k / this.w) + 0.5) * CELL } }

    // avanza la construcción durante unos milisegundos como mucho (así no da un tirón al llegar a un pueblo); true cuando está lista
    build(ms = 2)
    {
        if(this.ready) return true; if(ms <= 0) return false; if(!this.row) { this.job = null; this.last = false } // se empieza de cero
        for(const t = performance.now(); performance.now() - t < ms && this.row < this.h; this.row++)
        {
            const j = this.row, z = this.z0 + (j + 0.5) * CELL
            for(let i = 0; i < this.w; i++) { const x = this.x0 + (i + 0.5) * CELL, k = j * this.w + i, y = this.ground(x, z); this.y[k] = y; this.cost[k] = riverMargin(x, z) < 0.35 && y < 0.02 ? 0 : 9 }
        }
        if(this.row >= this.h) { if(!this.last) { this.last = true; return false } this.join = null; this.job ??= this.paint(); const t = performance.now(); do if(this.job.next().done) { this.job = null; this.last = false; this.ready = true; break } while(performance.now() - t < ms) } // pintar, también a trocitos
        return this.ready
    }
    each(x0, z0, x1, z1, fn)
    {
        const i0 = Math.max(0, Math.floor((x0 - this.x0) / CELL)), i1 = Math.min(this.w - 1, Math.floor((x1 - this.x0) / CELL)), j0 = Math.max(0, Math.floor((z0 - this.z0) / CELL)), j1 = Math.min(this.h - 1, Math.floor((z1 - this.z0) / CELL))
        for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++) fn(j * this.w + i, this.x0 + (i + 0.5) * CELL, this.z0 + (j + 0.5) * CELL)
    }
    *paint()
    {
        const { cost, y } = this
        let n = 0; for(const s of this.shapes)
        {
            if(++n % 6 === 0) yield
            if(s.type === 'circle') this.each(s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r, (k, x, z) => { if(cost[k] && Math.hypot(x - s.x, z - s.z) < s.r) cost[k] = 5 })
            else { const bx = s.bx - s.ax, bz = s.bz - s.az, l = bx * bx + bz * bz || 1; this.each(Math.min(s.ax, s.bx) - s.r, Math.min(s.az, s.bz) - s.r, Math.max(s.ax, s.bx) + s.r, Math.max(s.az, s.bz) + s.r, (k, x, z) => { const t = Math.min(1, Math.max(0, ((x - s.ax) * bx + (z - s.az) * bz) / l)); if(cost[k] && Math.hypot(x - s.ax - bx * t, z - s.az - bz * t) < s.r) cost[k] = 5 }) }
        }
        for(const p of this.rails) { if(++n % 40 === 0) yield; this.each(p.x - 1.8, p.z - 1.8, p.x + 1.8, p.z + 1.8, (k, x, z) => { if(cost[k] && y[k] < 0.8 && Math.hypot(x - p.x, z - p.z) < 1.8) cost[k] = 40 }) }
        const C = this.colliders, r = R
        const block = (o) =>
        {
            if(o.moving || o.relief || o.door) return; const e = o.hw === undefined ? o.r : Math.hypot(o.hw, o.hd)
            if(o.x + e < this.x0 || o.x - e > this.x1 || o.z + e < this.z0 || o.z - e > this.z1) return
            this.each(o.x - e - r, o.z - e - r, o.x + e + r, o.z + e + r, (k, x, z) =>
            {
                if(!cost[k] || (o.top ?? Infinity) <= y[k] + STEP || (o.base ?? -Infinity) > y[k] + 1.8 || !inside(o, x, z, r)) return
                cost[k] = o.soft ? Math.max(cost[k], 30) : 0
            })
        }
        yield; for(const l of [C.circles, C.boxes]) for(const o of l) { block(o); if(++n % 400 === 0) yield } yield
        // pegado a un obstáculo se anda algo peor: así pasan por el centro de los huecos
        const wall = new Uint8Array(cost.length); for(let k = 0; k < cost.length; k++) if(!cost[k]) { wall[k - 1] = wall[k + 1] = wall[k - this.w] = wall[k + this.w] = 1 } for(let k = 0; k < cost.length; k++) if(wall[k] && cost[k]) cost[k] += 4
        yield
        // adónde se puede llegar andando desde la plaza
        const hub = this.snap(this.hub.x, this.hub.z), { w, y: Y } = this, join = this.join = new Uint8Array(cost.length), list = hub >= 0 ? [hub] : []; if(hub >= 0) join[hub] = 1
        while(list.length) { if(++n % 9000 === 0) yield; const k = list.pop(), i = k % w; for(const q of [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w]) if(q >= 0 && q < cost.length && !join[q] && cost[q] && Math.abs(Y[q] - Y[k]) <= STEP) { join[q] = 1; list.push(q) } }
    }
    reach(x, z) { const k = this.cell(x, z); return k >= 0 && this.join?.[k] === 1 }
    free(x, z) { const k = this.cell(x, z); return k >= 0 && this.cost[k] > 0 }
    height(x, z) { const k = this.cell(x, z); return k < 0 ? null : this.y[k] }
    // la casilla libre más cercana
    snap(x, z)
    {
        const J = this.join, k0 = this.cell(x, z), ok = (k) => k >= 0 && this.cost[k] && (!J || J[k]); if(ok(k0)) return k0
        for(let r = 1; r < 16; r++) { let best = -1, bd = 1e9; for(let a = -r; a <= r; a++) for(let b = -r; b <= r; b++) { if(Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const k = this.cell(x + a * CELL, z + b * CELL), d = a * a + b * b; if(ok(k) && d < bd) { bd = d; best = k } } if(best >= 0) return best }
        return -1
    }
    // línea recta sin obstáculos, escalones ni ir a peor
    clear(a, b, most = 1e9)
    {
        const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (CELL * 0.6)); let last = null
        for(let i = 0; i <= n; i++) { const t = i / (n || 1), k = this.cell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); if(k < 0 || !this.cost[k] || this.cost[k] > most || (last !== null && Math.abs(this.y[k] - last) > STEP)) return false; last = this.y[k] }
        return true
    }
    // A* con montículo; devuelve los puntos por los que pasar, ya alisados
    find(ax, az, bx, bz)
    {
        if(!this.ready) return null
        const s = this.snap(ax, az), e = this.snap(bx, bz); if(s < 0 || e < 0) return null
        const { cost, g, stamp, shut, from, w, y } = this, m = ++this.mark, ex = e % w, ez = Math.floor(e / w), H = (k) => { const a = Math.abs(k % w - ex), b = Math.abs(Math.floor(k / w) - ez); return (Math.max(a, b) + Math.min(a, b) * 0.414) * 8.5 }
        const heap = [], key = [], push = (k, f) => { let i = heap.length; heap.push(k); key.push(f); while(i) { const p = (i - 1) >> 1; if(key[p] <= f) break; heap[i] = heap[p]; key[i] = key[p]; i = p } heap[i] = k; key[i] = f }
        const pop = () => { const top = heap[0], k = heap.pop(), f = key.pop(), n = heap.length; if(n) { let i = 0; for(;;) { let c = i * 2 + 1; if(c >= n) break; if(c + 1 < n && key[c + 1] < key[c]) c++; if(key[c] >= f) break; heap[i] = heap[c]; key[i] = key[c]; i = c } heap[i] = k; key[i] = f } return top }
        g[s] = 0; stamp[s] = m; from[s] = -1; push(s, H(s)); let steps = 0, best = s, bh = H(s); const N = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]
        while(heap.length && steps++ < 90000)
        {
            const k = pop(); if(k === e) { best = e; break } if(shut[k] === m) continue; shut[k] = m; const i = k % w, j = Math.floor(k / w), h = H(k); if(h < bh) { bh = h; best = k }
            for(const [dx, dz, l] of N)
            {
                const a = i + dx, b = j + dz; if(a < 0 || b < 0 || a >= w || b >= this.h) continue; const q = b * w + a, c = cost[q]; if(!c || Math.abs(y[q] - y[k]) > STEP) continue
                if(dx && dz && (!cost[k + dx] || !cost[k + dz * w])) continue
                if(shut[q] === m) continue; const n = Math.fround(g[k] + l * c); if(stamp[q] === m && g[q] <= n) continue; stamp[q] = m; g[q] = n; from[q] = k; push(q, n + H(q))
            }
        }
        const raw = []; for(let k = best; k >= 0; k = from[k]) raw.push(k); raw.reverse(); const pts = raw.map(k => this.at(k)), out = []; if(best === e && this.free(bx, bz)) pts.push({ x: bx, z: bz })
        let i = 0; while(i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 34); const c = Math.max(cost[raw[Math.min(i, raw.length - 1)]], cost[raw[Math.min(j, raw.length - 1)]]) + 4; while(j > i + 1 && !this.clear(pts[i], pts[j], c)) j--; out.push(pts[j]); i = j }
        out.whole = best === e; return out
    }
}
