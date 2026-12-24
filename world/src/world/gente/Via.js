import { waterAt } from '../wild.js'
import { inside } from '../../game/Colliders.js'

// Un recorrido por los caminos: de los nudos de Rutas a una línea suave por la que se anda o se rueda.
// Cada cual va por su derecha, y donde hay un árbol, una valla o una roca, la línea se aparta lo justo.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))

export class Via
{
    constructor(points, loop = false)
    {
        this.loop = loop; const p = loop ? [...points, points[0]] : points; this.p = p; this.d = new Float32Array(p.length); for(let i = 1; i < p.length; i++) this.d[i] = this.d[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); this.length = this.d[p.length - 1] || 0.001; this.crossings = []
    }
    index(s) { let a = 0, b = this.p.length - 1; while(b - a > 1) { const m = (a + b) >> 1; if(this.d[m] <= s) a = m; else b = m } return a }
    at(s, out = {})
    {
        s = this.loop ? ((s % this.length) + this.length) % this.length : clamp(s, 0, this.length); const i = this.index(s), a = this.p[i], b = this.p[i + 1] ?? a, t = clamp((s - this.d[i]) / Math.max(1e-4, this.d[i + 1] - this.d[i]), 0, 1)
        out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t; out.y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t; if(b !== a) out.yaw = Math.atan2(b.x - a.x, b.z - a.z); return out
    }
    // tramo más cercano a un punto: { s, d }
    closest(x, z) { let s = 0, d = Infinity; for(let i = 0; i < this.p.length; i++) { const e = Math.hypot(this.p[i].x - x, this.p[i].z - z); if(e < d) { d = e; s = this.d[i] } } return { s, d } }
}

export class Trazador
{
    constructor({ colliders, player, lines })
    {
        Object.assign(this, { colliders, player, lines }); const g = this.rails = new Map()
        lines.forEach((l, k) => l.track.forEach((p, i) => { const q = Math.floor(p.x / 6) * 4096 + Math.floor(p.z / 6); (g.get(q) ?? g.set(q, []).get(q)).push([p.x, p.z, k, i]) }))
    }
    ground(x, z, y = 60) { return this.player.terrain(x, z, y) }
    // vía más cercana, hasta 6 m: { d, line, s }
    rail(x, z) { let best = null; for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++) for(const [a, b, k, s] of this.rails.get((Math.floor(x / 6) + i) * 4096 + Math.floor(z / 6) + j) ?? []) { const d = Math.hypot(a - x, b - z); if(!best || d < best.d) best = { d, line: k, s } } return best }
    blocked(x, z, y, r)
    {
        for(const o of this.colliders.near(x, z))
        {
            if(o.off || o.soft || o.door || o.moving || o.led) continue; if(o.relief) { if(this.colliders.rockHeight(o, x, z) > y + 0.35) return true; continue }
            if((o.top ?? o.lid ?? Infinity) <= y + 0.4 || (o.base ?? -Infinity) > y + 2.4) continue; if(inside(o, x, z, r)) return true
        }
        return false
    }
    fits(x, z, y, r, step = 0.7) { if(this.blocked(x, z, y, r)) return false; const g = this.ground(x, z, y + 1.2); return Math.abs(g - y) < step && (waterAt(x, z) ?? -99) < g + 0.05 }

    // eje del camino, a pasos de un metro y sin picos
    axis(nodes, smooth = 4)
    {
        const out = []; for(let i = 0; i < nodes.length; i++) { const a = nodes[i], b = nodes[i + 1]; if(!b) { out.push({ ...a }); break } const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z))); for(let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n }) }
        for(let q = 0; q < smooth; q++) for(let i = 1; i < out.length - 1; i++) { out[i].x = (out[i - 1].x + out[i].x * 2 + out[i + 1].x) / 4; out[i].z = (out[i - 1].z + out[i].z * 2 + out[i + 1].z) / 4 }
        let y = null; for(let i = 0; i < out.length; i++) { const p = out[i], a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.y = y = this.ground(p.x, p.z, y === null ? 60 : y + 2.5) }
        return out
    }
    // carril: a `side` metros a la derecha, con hueco r a cada lado
    lane(axis, side, r)
    {
        const n = axis.length, o = new Float32Array(n), tries = [0, -0.35, 0.4, -0.7, 0.8, -1.1, 1.2, -1.5, 1.6, -2, 2.1, -2.6, 2.7, -3.2, 3.4, -4]; let last = 0, stuck = 0
        for(let i = 0; i < n; i++)
        {
            const p = axis[i], ok = (e, q = r) => { const s = side + e; return this.fits(p.x - p.tz * s, p.z + p.tx * s, p.y, q) }; let e = null; const wide = r > 1 ? r + 0.75 : r + 0.15 // con holgura si la hay
            if(ok(last * 0.9, wide)) e = last * 0.9; else for(const q of [wide, r]) { for(const t of tries) if(Math.abs(t) < (q === r ? 9 : 2.2) && ok(t, q)) { e = t; break } if(e !== null) break } if(e === null) { e = last; stuck++ } o[i] = last = e
        }
        // hacia los lados se va poco a poco, antes de llegar al estorbo
        const k = 0.24; for(let q = 0; q < 3; q++) { const w = o.slice(); for(let i = 0; i < n; i++) { let a = 0, m = 0; for(let j = -4; j <= 4; j++) { const v = w[clamp(i + j, 0, n - 1)], g = 5 - Math.abs(j); a += v * g; m += g } a /= m; o[i] = Math.abs(w[i]) > Math.abs(a) ? a * 0.45 + w[i] * 0.55 : a } }
        for(let i = 1; i < n; i++) o[i] = clamp(o[i], o[i - 1] - k, o[i - 1] + k); for(let i = n - 2; i >= 0; i--) o[i] = clamp(o[i], o[i + 1] - k, o[i + 1] + k)
        const out = axis.map((p, i) => ({ x: p.x - p.tz * (side + o[i]), z: p.z + p.tx * (side + o[i]), y: p.y })); out.stuck = stuck; return out
    }
    foot(nodes, side = 0.7) { if(!nodes || nodes.length < 2) return null; return this.cross(new Via(this.lane(this.axis(nodes, 3), side, 0.36))) }

    // ida y vuelta de una carreta, con sitio para dar la vuelta en cada punta. null si no lo hay
    circuit(nodes)
    {
        const A = this.axis(nodes, 8), n = A.length; if(n < 90) return null; const SIDE = 1.15, r = 1.12, R = 3.6
        const flat = (p) => { const q = this.rail(p.x, p.z); return !q || q.d > 4.5 }
        // media vuelta a partir del punto i, yendo en el sentido dir; mano 1: hacia la izquierda
        const turn = (i, dir) =>
        {
            const p = A[i], tx = p.tx * dir, tz = p.tz * dir, rx = -tz, rz = tx
            for(const [hand, rad] of [[-1, R], [1, R], [-1, R + 1], [1, R + 1]])
            {
                const pts = [], put = (f, s) => { const q = { x: p.x + tx * f + rx * s, z: p.z + tz * f + rz * s, y: p.y }; pts.push(q) }, c = SIDE + hand * rad; for(let k = 0; k <= 14; k++) { const a = k / 14 * Math.PI; put(Math.sin(a) * rad, c - hand * Math.cos(a) * rad) }
                const from = c + hand * rad, to = -SIDE; for(let k = 1; k <= 15; k++) { const u = k / 16, w = u * u * (3 - 2 * u); put(-u * 16, from + (to - from) * w) }
                if(pts.every(q => flat(q) && this.fits(q.x, q.z, p.y, r, 0.9)) && this.fits(p.x + tx * (rad + 2.6) + rx * c, p.z + tz * (rad + 2.6) + rz * c, p.y, 0.8, 1)) { for(const q of pts) q.y = this.ground(q.x, q.z, p.y + 1.2); return pts }
            }
            return null
        }
        let a = -1, b = -1, ta, tb; const most = Math.min(n * 0.4, 150); for(let i = n - 8; i > n - most; i -= 2) if((tb = turn(i, 1))) { b = i; break } for(let i = 8; i < most; i += 2) if((ta = turn(i, -1))) { a = i; break }
        if(a < 0 || b < 0 || b - a < 70) return null
        const go = this.lane(A.slice(a, b + 1), SIDE, r), rev = A.slice(a + 16, b - 15).reverse().map(p => ({ ...p, tx: -p.tx, tz: -p.tz })), back = this.lane(rev, SIDE, r)
        const v = new Via([...go, ...tb.slice(1), ...back, ...ta.slice(1, -1)], true); v.stuck = go.stuck + back.stuck; v.ends = [v.d[go.length - 1], v.d[go.length - 1 + tb.length - 1 + back.length - 1]]; return this.cross(v)
    }

    // pasos a nivel: dónde pararse y qué punto de la vía hay que mirar
    cross(v)
    {
        let on = null; v.p.forEach((p, i) => { const q = this.rail(p.x, p.z), y = q && Math.abs((p.y ?? 0) - this.ground(p.x, p.z, 60)) < 1.5; if(q && y && q.d < 1.7) { if(!on || on.line !== q.line) v.crossings.push(on = { from: v.d[i], to: v.d[i], line: q.line, s: q.s }); on.to = v.d[i] } else on = null }); return v
    }
    // ¿viene un tren o está pasando?
    train(c) { const L = this.lines[c.line], n = L.length; for(const m of L.trains) { const gap = ((c.s - m.s) % n + n) % n; if(n - gap < 76) return true; if(gap < 14 + m.speed * 9 && !(m.speed < 0.1 && m.wait > 7 && gap > 13)) return true } return false }
    // hasta dónde se puede avanzar desde s antes de un paso a nivel cerrado; nose: lo que asoma por delante
    clear(v, s, nose) { let free = Infinity; for(const c of v.crossings) { let g = c.from - 2.3 - nose - s; if(v.loop) { g = ((g % v.length) + v.length) % v.length } if(g < -0.6 || g > 16 || (v.loop && g > v.length - 0.6)) continue; if(this.train(c)) free = Math.min(free, Math.max(0, g)) } return free }
}
