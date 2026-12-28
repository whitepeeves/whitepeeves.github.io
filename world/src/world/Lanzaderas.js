import * as THREE from 'three/webgpu'
import { ESTACIONES, TRAZA, LARGO, CAMBIO, PLANO, eje, aparta, cerca } from './gran.js'
import { STOP_AT } from './Train.js'

// Los trenes del Gran Ferrocarril. La línea es de vía única y crece por las puntas, así que van y vienen por lo que esté abierto y se
// cruzan en las estaciones, donde hay dos vías. Reglas de siempre: un solo tren por tramo, y nadie sale si no tiene vía libre al llegar.
const STOP = 20, HOLD = 2.4, FAR = 275, MAX = 9
const N = ESTACIONES.length

class Lanzadera
{
    // c: metro en el que está el centro del tren · dir: hacia dónde va · sentido: hacia dónde mira la máquina
    constructor(line, st, lado, dir, wait) { Object.assign(this, { line, next: st, dir, sentido: dir, c: ESTACIONES[st].s, speed: 0, wait, travelled: 0, convoy: null, from: -1, order: null, event: null }); this.lado = new Int8Array(N).fill(1); this.lado[st] = lado }
    get s() { return this.c + this.sentido * STOP_AT }
    get stop() { const e = ESTACIONES[this.next], q = this.lado[this.next], p = this.line.normal[this.next]; return { name: e.name, nx: p.x * q, nz: p.z * q, s: e.s } }
    on(d) { return this.line.punto(this.c + this.sentido * (STOP_AT + d), this) }
    // qué cintas de nieve barre (Quitanieves.js): en vía única, las dos
    pistas(s) { return aparta(s) < 0.4 ? [2, 3] : [this.lado[cerca(s)] > 0 ? 2 : 3] }
    advance(dt)
    {
        this.event = null; const L = this.line
        if(this.wait > 0)
        {
            this.speed = 0; if(this.wait - dt < HOLD && !this.order) { this.order = L.claim(this); if(!this.order) { this.wait = HOLD + 0.1; return 0 } }
            this.wait -= dt; if(this.wait <= 0) { this.from = this.next; this.next = this.order.to; this.dir = this.order.dir; this.event = 'depart' }
            return 0
        }
        const goal = ESTACIONES[this.next].s, left = (goal - this.c) * this.dir, gone = (this.c - ESTACIONES[this.from]?.s) * this.dir
        // troncos en la vía (Sucesos.asalto)
        let tope = 99; if(this.corte) { const gap = (this.corte.s - this.s) * this.dir; if(gap < 0.2) { this.speed = 0; this.corte.parado = true; return 0 } tope = Math.sqrt(2.2 * Math.max(0, gap - 0.05)) + 0.05 }
        const want = Math.min(L.cruise, Math.sqrt(1.4 * Math.max(0, left - 0.02)) + 0.05, gone < 110 ? 6.5 : 99, tope); this.speed += THREE.MathUtils.clamp(want - this.speed, -1.6 * dt, 0.55 * dt)
        if(this.from >= 0 && gone > PLANO + CAMBIO + 40) L.leave(this)
        if(left < 0.12 && this.speed < 1.4) { this.c = goal; this.speed = 0; this.wait = STOP; this.event = 'arrive'; L.arrive(this); return 0 }
        const step = this.speed * dt * this.dir; this.c += step; this.travelled += step * this.sentido; return step
    }
}

export class Lanzaderas
{
    constructor()
    {
        Object.assign(this, { id: 'gran', index: 2, name: globalThis.__ISLA ? 'Ramal del Valle' : 'Gran Ferrocarril', cruise: 13, length: LARGO, track: TRAZA, trains: [], open: Array(N - 1).fill(false) }); this.clear(); this.eye = { x: 0, z: 0 }
        this.normal = ESTACIONES.map(e => { const p = eje(e.s); return { x: -p.tz, z: p.tx } })
    }
    clear() { this.slots = Array.from({ length: N }, () => ({ 1: null, '-1': null })); this.busy = Array(N - 1).fill(null) }
    at(s) { return eje(s) }
    punto(s, m) { const p = eje(s), o = aparta(s) * m.lado[cerca(s)]; return { x: p.x - p.tz * o, z: p.z + p.tx * o } }

    // vía libre para salir: el tramo de delante y una vía en la estación siguiente. Al final de lo abierto, se da la vuelta
    claim(m)
    {
        const i = m.next, ok = (d) => { const k = d > 0 ? i : i - 1; return k >= 0 && k < N - 1 && this.open[k] }; let d = m.dir; if(!ok(d)) d = -d; if(!ok(d)) return null
        const k = d > 0 ? i : i - 1, j = i + d, side = d > 0 ? 1 : -1, last = !(d > 0 ? this.open[j] : this.open[j - 1]); if(this.busy[k]) return null
        const lado = !this.slots[j][side] ? side : last && !this.slots[j][-side] ? -side : 0; if(!lado) return null
        // la máquina se pone por delante cuando no hay nadie mirando; si lo hay, el tren vuelve empujado
        if(m.sentido !== d) { const p = eje(m.c); if(!m.convoy || !m.convoy.rider && Math.hypot(p.x - this.eye.x, p.z - this.eye.z) > FAR) m.sentido = d }
        this.busy[k] = m; this.slots[j][lado] = m; m.lado[j] = lado; return { to: j, dir: d }
    }
    leave(m) { const q = this.slots[m.from]; for(const l of [1, -1]) if(q[l] === m) q[l] = null; m.from = -1 }
    arrive(m) { if(m.from >= 0) this.leave(m); m.order = null; for(let k = 0; k < N - 1; k++) if(this.busy[k] === m) this.busy[k] = null }

    // pone los trenes que tocan con lo que hay abierto: uno por tramo
    set(open)
    {
        const lost = this.open.some((o, k) => o && !open[k]), news = open.map((o, k) => o && !this.open[k] ? k : -1).filter(k => k >= 0); this.open = [...open]
        if(lost) { for(const m of this.trains) m.convoy?.bind(null); this.trains = []; this.clear(); this.open.forEach((o, k) => o && this.add(k)) } else for(const k of news) this.add(k)
    }
    add(k)
    {
        if(this.trains.length >= MAX) return
        for(const [st, dir] of [[k + 1, -1], [k, 1]]) for(const lado of [dir, -dir]) if(!this.slots[st][lado]) { const m = new Lanzadera(this, st, lado, dir, 6 + (this.trains.length * 7) % STOP); this.slots[st][lado] = m; this.trains.push(m); return }
    }
    advance(dt) { for(const m of this.trains) if(!m.convoy) m.advance(dt) }
    // la partida se quedó en un tren: vale el que esté más cerca de aquel punto
    resume(s) { return this.trains.reduce((a, b) => Math.abs(b.c - s) < Math.abs(a.c - s) ? b : a) }

    // cuánto falta, más o menos, para que pase un tren por la estación i
    wait(i)
    {
        let best = Infinity
        for(const m of this.trains)
        {
            let j = m.next, d = m.dir, t = m.wait > 0 ? 0 : Math.abs(ESTACIONES[j].s - m.c) / this.cruise + 9; if(m.wait > 0 && j === i) return 0; let stay = m.wait > 0 ? m.wait : STOP
            for(let n = 0; n < 2 * N && j !== i; n++) { const ok = (e) => { const k = e > 0 ? j : j - 1; return k >= 0 && k < N - 1 && this.open[k] }; if(!ok(d)) d = -d; if(!ok(d)) { t = Infinity; break } t += stay + Math.abs(ESTACIONES[j + d].s - ESTACIONES[j].s) / this.cruise + 16; stay = STOP; j += d }
            if(j === i) best = Math.min(best, t)
        }
        return best
    }
    arrivals(p)
    {
        const i = ESTACIONES.findIndex(e => Math.hypot(e.x - p.x, e.z - p.z) < 48); if(i < 0 || !(this.open[i] || this.open[i - 1])) return []
        const wait = this.wait(i); return Number.isFinite(wait) ? [{ name: ESTACIONES[i].name, line: this.name, wait }] : []
    }
}
