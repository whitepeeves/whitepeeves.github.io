import { Via, Trazador } from './Via.js'
import { Carreta } from './Carreta.js'
import { wrap } from './cuerpo.js'
import { COMARCAS, VIAJEROS } from './vecinos.js'
import { INTERIOR } from '../Train.js'

// La isla en movimiento: gente que va de un pueblo a otro a pie, en carreta o en tren. Suben al vagón por el portillo, buscan asiento, se bajan en
// su parada, cruzan el andén y siguen camino; pasan un rato en el pueblo al que iban y vuelven a salir. También los vecinos se van de visita.
// Lejos de ti solo se lleva la cuenta de por dónde va cada uno; cerca, andan, saludan y conducen de verdad.
const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)], ease = (dt, k) => 1 - Math.exp(-dt * k), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const SHOW = 72, NEAR = 110, HIDE = 105 // dibujar, simular de cerca y distancia a la que se puede aparecer sin que se note
const { COACHES, GAPS, BASE, DOORWAY, WALL, FLOOR, seatsOf } = INTERIOR
const FIXED = /capataz|obrer|panadera|posadero|musico|jefe|farolero|cartera/

export class Viajes
{
    constructor({ gente, train, animals, colliders, player, scene, port })
    {
        Object.assign(this, { gente, train, animals, colliders, player, scene, port }); this.carts = []; this.people = []; this.wheels = []; this.clock = 0; this.jobs = null; this.memo = new Map(); this.docks = new Map(); this.tick = 0
        this.area = { id: 'camino', nombre: 'los caminos', box: { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }, plaza: [], groups: [], sights: [], lamps: [], people: this.people }
    }

    // ── preparación, a trocitos para que no dé tirones
    // durante la carga, todo seguido: en marcha, sus pasos más largos daban un tirón al poco de entrar
    async prepara() { if(!this.gente.ready || !this.train.ready || !this.animals.models) return; this.jobs ??= this.setup(); for(let t = performance.now(); !this.ready;) { let end; try { end = this.jobs.next().done } catch(e) { console.warn('viajes', e); this.update = () => {}; return } if(end) return; if(performance.now() - t > 40) { await new Promise(r => setTimeout(r)); t = performance.now() } } }
    *setup()
    {
        const { gente, train } = this; this.trazador = new Trazador({ colliders: this.colliders, player: this.player, lines: train.lines }); yield
        this.hubs = gente.areas.map(a => ({ area: a, x: a.plaza[0].x, z: a.plaza[0].z, node: gente.roads.nearest(a.plaza[0].x, a.plaza[0].z, 45) })); yield
        // qué parada le toca a cada pueblo
        for(const L of train.lines) L.stops.forEach((s, i) => { const d = this.dock(L, i); let best = null, far = s.city ? -1 : 70; for(const h of this.hubs) { const b = h.area.box, e = Math.hypot(Math.max(b.x0 - d.x, 0, d.x - b.x1), Math.max(b.z0 - d.z, 0, d.z - b.z1)); if(e < far) { far = e; best = h } } d.hub = best; if(best) (best.docks ??= []).push(d) }); yield
        for(const d of VIAJEROS) { const p = gente.born(this.area, d); p.task = {}; p.phase = 'viaje'; p.awake = true; p.trip = null; p.visit = { left: 0 } } yield
        this.ways = []; for(const a of this.hubs) for(const b of this.hubs) if(a !== b) { const fresh = !this.memo.has(`${a.area.id}>${b.area.id}`), v = this.foot(a, b); if(v) this.ways.push({ v, b }); if(fresh) yield }
        // carretas: cada pareja de pueblos cuyo camino tenga ancho y sitio para dar la vuelta
        this.loops = []; const near = []; for(let i = 0; i < this.hubs.length; i++) for(let j = i + 1; j < this.hubs.length; j++) { const a = this.hubs[i], b = this.hubs[j], d = Math.hypot(a.x - b.x, a.z - b.z); if(d < 780 && a.node >= 0 && b.node >= 0) near.push([d, a, b]) } near.sort((a, b) => a[0] - b[0])
        for(const [, a, b] of near) { const way = gente.roads.find(a, b, 1); yield; if(!way || way.length < 40 || this.passes(way, a, b)) continue; const v = this.trazador.circuit(way); if(v && v.stuck < v.p.length * 0.02) { v.name = `${a.area.id}–${b.area.id}`; this.loops.push(v) } yield }
        const drivers = this.people.filter(p => p.oficio === 'arriero'), port = this.port()
        if(this.loops.length && port?.get && this.animals.models?.horse)
        {
            const horses = drivers.map(() => ({ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 })); this.animals.herd('horse', horses, { distance: 115 }); const herd = this.animals.herds[this.animals.herds.length - 1].items
            for(const [i, p] of drivers.entries()) { const name = i % 5 === 3 ? 'simon' : 'carretero', c = new Carreta({ scene: this.scene, colliders: this.colliders, trazador: this.trazador, name, toldo: i % 5 === 1 || i % 5 === 2, model: port.get(name), horse: herd[i], pace: i % 2 ? R(1.7, 2) : R(2.3, 2.8) }); c.driver = p; c.people = [p]; p.trip = { kind: 'carro', cart: c, seat: 0 }; const v = this.loops[i % this.loops.length]; c.put(v, Math.random() * v.length); this.carts.push(c); yield }
        }
        // los demás, repartidos: unos en marcha por los caminos y otros en los trenes
        const rest = this.people.filter(p => !p.trip); for(const [i, p] of rest.entries()) { if(p.oficio === 'viajante' || i % 5 === 4) this.seat(p, pick(train.trains)); else if(!this.scatter(p)) this.seat(p, pick(train.trains)); if(i % 2) yield }
        this.ready = true
    }
    // un camino que atraviesa un tercer pueblo no hace falta: ya lo cubren los otros dos
    passes(way, a, b) { return this.hubs.some(h => h !== a && h !== b && way.some(p => Math.hypot(p.x - h.x, p.z - h.z) < 14)) }

    // ── un andén: dónde queda cada portillo con el tren parado, y sitios para esperar
    dock(L, i)
    {
        const key = `${L.id}${i}`; if(this.docks.has(key)) return this.docks.get(key); const stop = L.stops[i], T = this.train, cars = COACHES.map((c, k) => { const s = stop.s - GAPS[k], f = L.at(s + BASE), b = L.at(s - BASE); return { c, x: (f.x + b.x) / 2, z: (f.z + b.z) / 2, rot: Math.atan2(-(f.z - b.z), f.x - b.x) } })
        const side = Math.sign(stop.nx * Math.sin(cars[1].rot) + stop.nz * Math.cos(cars[1].rot)) || 1, at = (car, lx, lz) => { const k = Math.cos(car.rot), n = Math.sin(car.rot); return { x: car.x + lx * k + lz * n, z: car.z - lx * n + lz * k } }
        const doors = [], spots = []; for(const car of cars) for(const e of [-1, 1]) { const o = at(car, e * DOORWAY, side * 2.6); if(T.platform(o.x, o.z) == null) continue; doors.push({ c: car.c, e, ...at(car, e * DOORWAY, side * 2.9) }); for(const lz of [3.3, 3.9, 4.6]) for(const lx of [-1.8, -0.9, 0.9, 1.8]) { const q = at(car, e * DOORWAY + lx, side * lz), y = T.platform(q.x, q.z); if(y != null && !this.trazador.blocked(q.x, q.z, y, 0.34)) spots.push({ ...q, y, door: doors.length - 1, rot: Math.atan2(car.x - q.x, car.z - q.z) }) } }
        const m = doors[Math.floor(doors.length / 2)] ?? cars[1], d = { key, line: L, i, stop, side, doors, spots, x: m.x, z: m.z, wait: [] }; this.docks.set(key, d); return d
    }
    // del andén al pueblo por el camino (o al revés). Se calcula una vez
    access(d)
    {
        if(d.way !== undefined) return d.way; d.way = null; const h = d.hub, G = this.gente; if(!h || !d.spots.length || d.stop.main) return null; const spot = d.spots[Math.floor(d.spots.length / 2)], y0 = spot.y
        // por los peldaños de las puntas o los de atrás, y de ahí al camino más próximo que esté libre
        const post = this.train.railway.stops?.list.find(q => Math.hypot(q.x - spot.x, q.z - spot.z) < 14); if(!post) return null
        const free = (pts) => { let y = y0; for(let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) * 2); for(let q = 1; q <= n; q++) { const x = a.x + (b.x - a.x) * q / n, z = a.z + (b.z - a.z) * q / n, g = this.player.groundAt(x, z, y + 0.3); if(Math.abs(g - y) > 0.5 || this.trazador.blocked(x, z, g, 0.24) || (this.trazador.rail(x, z)?.d ?? 9) < 1.5) return false; y = g } } return true }
        const close = []; for(let k = 0; k < G.roads.n; k++) { const e = Math.hypot(G.roads.x[k] - spot.x, G.roads.z[k] - spot.z); if(e < 24) close.push([e, k]) } close.sort((a, b) => a[0] - b[0]); let best = null
        const exits = [[[2.2, 2.6], [3.58, 3], [3.58, 4.3]], [[-2.2, 2.6], [-3.58, 3], [-3.58, 4.3]], [[4, 1.95], [6.4, 1.95], [8.3, 2.6]], [[-4, 1.95], [-6.4, 1.95], [-8.3, 2.6]], [[4, 1.95], [6.4, 1.95], [8.2, 2.5], [8.4, 5]], [[-4, 1.95], [-6.4, 1.95], [-8.2, 2.5], [-8.4, 5]]].map(l => l.map(([x, z]) => post.at(x, z))).filter(free)
        for(const e of exits) for(const [, k] of close) { const q = { x: G.roads.x[k], z: G.roads.z[k] }, l = Math.hypot(q.x - e[e.length - 1].x, q.z - e[e.length - 1].z); if(best && l > best.l) continue; if(!free([...e, q])) continue; const path = k === h.node ? [q] : h.node < 0 ? null : G.roads.find(q, h); if(path && path.length < 170) { best = { l, e, path }; break } }
        if(!best) return null; const T = this.trazador, line = (l) => l.map(p => ({ ...p, y: this.player.groundAt(p.x, p.z, y0 + 0.3) })), lane = (l) => l.length > 1 ? T.lane(T.axis(l, 3), 0.75, 0.36) : line(l)
        d.inward = T.cross(new Via([...line(best.e), ...lane(best.path)])); d.outward = T.cross(new Via([...lane([...best.path].reverse()), ...line([...best.e].reverse())])); return d.way = best.path
    }

    // ── salidas
    hub(area) { return this.hubs.find(h => h.area === area) }
    foot(a, b) { const k = `${a.area.id}>${b.area.id}`; if(this.memo.has(k)) return this.memo.get(k); const w = a.node >= 0 && b.node >= 0 && Math.hypot(a.x - b.x, a.z - b.z) < 640 ? this.gente.roads.find(a, b, 0.3) : null, v = w && w.length > 12 && w.length < 420 && !this.passes(w, a, b) ? this.trazador.foot(w, 0.75) : null; this.memo.set(k, v); return v }
    // de camino, en un punto cualquiera; si puede ser, cerca de quien juega pero fuera de su vista
    scatter(p, eye = null)
    {
        for(let t = 0; t < 7; t++)
        {
            const l = eye ? this.ways.filter(w => w.v.closest(eye.x, eye.z).d < 170) : this.ways; if(!l.length) return false; const { v, b } = pick(l)
            let s = R(0.05, 0.9) * v.length; if(eye) { const c = v.closest(eye.x, eye.z); s = c.s - R(HIDE, 190); if(s < 0) s = 0; const q = v.at(s); if(Math.hypot(q.x - eye.x, q.z - eye.z) < HIDE) continue }
            this.walk(p, v, s, { hub: b }); return true
        }
        return false
    }
    walk(p, via, s, then) { this.leave(p); this.out(p); const q = via.at(s); Object.assign(p, { x: q.x, z: q.z, y: q.y, yaw: q.yaw, sit: null, inside: false }); p.trip = { kind: 'pie', via, s, then, off: 0, rest: 0, next: R(20, 70), gone: 0 }; p.phase = 'viaje'; p.task = {}; p.awake = true; this.dress(p) }
    // lo que lleva encima
    dress(p) { const h = this.gente.hour, dark = h > 20 || h < 6.5, k = p.seed * 7 % 1; p.body.carry(null); p.tool = dark ? 'farol' : k < 0.2 ? 'cesta' : k < 0.34 ? 'cubo' : null; if(p.tool === 'cesta') p.body.carry('coger', 22) }
    // deja la lista en la que estuviera y pasa a la de los caminos
    out(p) { if(p.area === this.area) return; const G = this.gente, l = p.area.people, i = l.indexOf(p); G.drop(p); if(i >= 0) l.splice(i, 1); p.area = this.area; this.people.push(p) }
    // llega a un pueblo y se queda un rato
    join(p, hub)
    {
        const i = this.people.indexOf(p); if(i >= 0) this.people.splice(i, 1); const a = hub.area, G = this.gente; p.trip = null; p.area = a; a.people.push(p); p.sit = null; p.tool = null; p.body.carry(null); p.task = null; p.path = null; p.asked = false; p.stuck = 0; p.fields = p.pens = p.shore = p.work = undefined; p.awake = !!a.on; p.inside = false; p.phase = 'do'
        if(p.visit?.home === a) { p.door = p.visit.door; p.visit = null } else { p.visit ??= { left: 0 }; p.visit.left = R(70, 200); p.visit.leave = false; const ds = G.interiors.houses.filter(h => h.door.x > a.box.x0 && h.door.x < a.box.x1 && h.door.z > a.box.z0 && h.door.z < a.box.z1); if(ds.length) { const h = pick(ds); p.door = { x: h.door.x, z: h.door.z, rot: h.e.rot } } }
        if(p.awake) G.think(p)
    }
    // Gente pregunta, cuando alguien acaba lo que hacía, si le toca marcharse
    leaving(p)
    {
        const v = p.visit; if(!this.ready || !v?.leave || this.gente.shut) return null; const a = this.hub(p.area); if(!a || !a.area.nav.ready) return null; const to = v.to ??= this.plan(p, a); if(!to) { v.leave = false; v.left = 40; return null }
        const at = to.start, n = a.area.nav; if(!n.reach(at.x, at.z)) { v.to = null; v.leave = false; v.left = 30; return null } return { x: at.x, z: at.z, clip: 'quieto', time: 0.4, viaje: true }
    }
    // adónde y cómo: { via, start, then }
    plan(p, a)
    {
        const back = p.visit?.home, night = this.gente.hour > 19.5 || this.gente.hour < 6, opts = []
        for(const b of this.hubs) { if(b === a || (back && night && b.area !== back) || (back && !night && b.area !== back && Math.random() < 0.5)) continue; const v = Math.hypot(a.x - b.x, a.z - b.z) < 640 ? this.foot(a, b) : null; if(v) opts.push({ via: v, then: { hub: b }, w: 2 }) }
        for(const d of a.docks ?? []) if(d.stop.main) { const s = pick(d.spots); if(!a.area.nav.ready || a.area.nav.reach(s.x, s.z)) opts.push({ start: s, then: { dock: d }, w: 4 }) } else { const w = this.access(d); if(!w) continue; const v = d.outward; if(v) opts.push({ via: v, then: { dock: d }, w: 3 }) }
        if(!opts.length) return null; let k = Math.random() * opts.reduce((s, o) => s + o.w, 0); const o = opts.find(q => (k -= q.w) <= 0) ?? opts[0]; if(!o.via) return o
        // sale por el punto del camino que le pille más a mano
        let best = 0, far = Infinity; const n = a.area.nav; for(let i = 0; i < o.via.p.length && i < 60; i += 2) { const q = o.via.p[i], e = Math.hypot(q.x - p.x, q.z - p.z) + i * 0.3; if(e < far && (!n.ready || n.reach(q.x, q.z))) { far = e; best = i } } o.s = o.via.d[best]; o.start = o.via.p[best]; return o
    }
    depart(p) { const v = p.visit, o = v?.to; if(!o) return this.gente.think(p); v.to = null; v.leave = false; if(!o.via) return this.stand(p, o.then.dock); const x = p.x, z = p.z, y = p.y, yaw = p.yaw; this.walk(p, o.via, o.s, o.then); Object.assign(p, { x, z, y, yaw }) }

    // ── cuenta general
    update(dt, eye, seen)
    {
        if(!this.ready) { if(!this.gente.ready || !this.train.ready || !this.animals.models) return; this.jobs ??= this.setup(); const t = performance.now(); try { do { if(this.jobs.next().done) break } while(performance.now() - t < 3) } catch(e) { console.warn('viajes', e); this.update = () => {} } return }
        this.clock += dt; this.eye = eye; if((this.tick -= dt) < 0) { this.tick = 2.5; this.direct(eye) }
        this.halts(eye); const G = this.gente
        for(const a of G.areas) for(const p of [...a.people]) if(p.visit && !p.follow && G.talking !== p) { const v = p.visit; if((v.left -= dt) > 0 || v.leave || G.shut) continue; v.leave = true; if(!a.on) this.vanish(p, a) }
        for(const p of [...this.people])
        {
            if(p.follow) continue; const t = p.trip; if(!t) { if(p.d < HIDE && p.shown) this.resume(p); else if(!this.scatter(p)) this.seat(p, pick(this.train.trains)); continue }
            p.d = Math.hypot(p.x - eye.x, p.z - eye.z)
            if(t.kind === 'pie') this.go(p, t, dt, eye); else if(t.kind === 'tren') this.ride(p, t, dt, eye); else if(t.kind === 'espera') this.await(p, t, dt, eye); else if(t.kind === 'carro') this.drive(p, t, dt, eye)
            if(p.area === this.area && p.trip && p.shows && p.d < SHOW && !p.inside) seen.push(p); else if(p.area === this.area) p.shown = false
        }
    }
    // un vecino que se va sin que nadie lo vea
    vanish(p, a) { const o = this.plan(p, this.hub(a)); p.visit.leave = false; p.visit.to = null; if(!o) { const h = p.visit.home && (this.gente.hour > 19.5 || this.gente.hour < 6) && this.hub(p.visit.home); if(h && !h.area.on) { this.out(p); return this.join(p, h) } p.visit.left = 60; return } if(!o.via) return this.stand(p, o.then.dock, true); this.walk(p, o.via, o.s, o.then) }

    // que siempre haya vida cerca: a quien anda muy lejos se le cambia el camino, la carreta o el tren por uno próximo, siempre fuera de la vista
    direct(eye)
    {
        const G = this.gente, busy = (p) => G.talking === p || p.follow, foot = this.people.filter(p => p.trip?.kind === 'pie' && !p.visit?.home), close = foot.filter(p => p.d < 230).length
        if(close < 7) { const p = foot.find(q => q.d > 300 && !busy(q)) ?? this.people.find(q => q.trip?.kind === 'tren' && q.oficio === 'caminante' && q.d > 300 && !busy(q)); if(p) this.scatter(p, eye) }
        const carts = this.carts.filter(c => c.d < 260).length; if(carts < 3) { const c = this.carts.filter(q => q.d > 320 && !q.obra && !q.escolta && !q.people.some(busy)).sort((a, b) => b.d - a.d)[0]; if(c) { const l = this.loops.map(v => ({ v, c: v.closest(eye.x, eye.z) })).filter(q => q.c.d < 150 && !this.carts.some(o => o !== c && o.via === q.v && o.d < 400 && Math.random() < 0.7)); if(l.length) { const { v } = pick(l); for(let t = 0; t < 8; t++) { const s = Math.random() * v.length, q = v.at(s), d = Math.hypot(q.x - eye.x, q.z - eye.z); if(d > 155 && d < 330 && !this.carts.some(o => o !== c && o.via === v && Math.abs(o.s - s) < 30)) { c.put(v, s); break } } } } }
        // trenes: los que vienen hacia ti llevan gente
        const list = this.train.trains.map(m => { const q = m.line.at(m.s - 42); return { m, d: Math.hypot(q.x - eye.x, q.z - eye.z), n: this.folk(m).length } }).filter(q => q.d < 700).sort((a, b) => a.d - b.d).slice(0, 3)
        for(const q of list) if(q.d > 170 && q.n < 7) { const p = this.people.find(o => o.trip?.kind === 'tren' && !busy(o) && !list.some(l => l.m === o.trip.m) && o.d > 170); if(p) { this.seat(p, q.m); q.n++ } }
        // gente esperando en el andén más próximo al que se acerque alguien
        let dock = null, far = 420; for(const d of this.docks.values()) { const e = Math.hypot(d.x - eye.x, d.z - eye.z); if(e > 95 && e < far && d.wait.length < 2 && d.spots.length) { far = e; dock = d } } if(dock) { const p = this.people.find(o => (o.trip?.kind === 'tren' || o.trip?.kind === 'espera') && !busy(o) && o.d > 420 && o.trip.dock !== dock); if(p) { this.stand(p, dock, true) } }
        // de vez en cuando, un vecino se va de visita a otro pueblo; de noche, todos a casa
        const away = [...this.people, ...G.areas.flatMap(a => a.people)].filter(p => p.visit?.home), h = G.hour; if(away.length < 9 && h > 7.5 && h < 18 && Math.random() < 0.12) { const a = pick(G.areas), p = pick(a.people); if(p && !p.visit && !FIXED.test(p.oficio) && !busy(p) && a.people.length > 1) p.visit = { home: a, door: p.door, left: 0, leave: false } }
        if(h > 19.5) for(const p of away) if(p.area !== this.area && p.area !== p.visit.home) p.visit.left = Math.min(p.visit.left, 5)
    }

    // ── a pie
    go(p, t, dt, eye)
    {
        const G = this.gente, b = p.body, v = t.via; p.shows = true; p.sit = null; if(p.d > NEAR) { t.s += 1.25 * p.pace * dt; const q = v.at(t.s); p.x = q.x; p.z = q.z; p.y = q.y; p.yaw = q.yaw; p.speed = 0; t.off = 0; t.live = false; if(t.s >= v.length - 0.5) this.reached(p, t); return }
        p.greet = Math.max(0, p.greet - dt); if(G.talking === p) { p.speed += (0 - p.speed) * ease(dt, 8); G.live(p, dt, eye, this.player); this.settle(p, dt); return }
        const toYou = Math.atan2(eye.x - p.x, eye.z - p.z), turn = wrap(toYou - p.yaw), calm = Math.abs(turn) < 1.9 && p.d < 6.5; if(calm && p.glance > -3) { p.glance -= dt; b.look.want = p.glance > 0 ? G.face(p, eye, 1.62) : null } else { b.look.want = null; if(p.d > 9) p.glance = 2.5 + p.seed * 3 }
        if(p.greet <= 0 && p.d < 5.5 && Math.abs(turn) < 1.3) { p.greet = 80 + Math.random() * 60; if(G.friend(p.id) >= 10 || Math.random() < 0.55) { b.gesture(pick(['saludar', 'saludar2'])); G.say(p, G.hello?.(p) ?? '¡Buenas!', 3) } }
        // un alto: mira el paisaje, se estira, se seca el sudor
        if(t.rest > 0) { t.rest -= dt; p.speed += (0 - p.speed) * ease(dt, 6); if(!t.pose || b.done) { t.pose = pick(p.tool === 'cesta' ? ['quieto', 'mirar'] : ['mirar', 'estirarse', 'cara', 'pensar', 'mirar']); b.play(t.pose, { fade: 0.5, again: true }) } if(t.rest <= 0) { t.pose = null; t.next = R(35, 110) } this.settle(p, dt); return }
        if((t.next -= dt) < 0 && !G.shut && !v.crossings.some(c => Math.abs(c.from - t.s) < 8)) { t.rest = R(4, 9); return }
        // aparta a la derecha al pasar una carreta; si viene de frente alguien, se saludan
        let want = Math.sin(t.s * 0.06 + p.seed * 40) * 0.25, pace = (G.shut ? 2.5 : 1.28) * p.pace * (b.hold ? 0.9 : 1); const q = v.at(t.s, this.q ??= {}), rx = -Math.cos(q.yaw), rz = Math.sin(q.yaw)
        for(const c of this.carts) if(c.near && c.d < 160) { const dx = c.x - p.x, dz = c.z - p.z, e = Math.hypot(dx, dz); if(e < 10) { const along = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw), lat = (c.x - q.x) * rx + (c.z - q.z) * rz; if(Math.abs(along) < 8.5 && Math.abs(lat - t.off) < 2.3) want = lat > want ? lat - 2.35 : lat + 2.35; if(t.meet !== c && e < 7) { t.meet = c; b.gesture('saludar') } } }
        for(const o of this.crew ?? []) if(o !== p) { const dx = o.x - p.x, dz = o.z - p.z, e = Math.hypot(dx, dz); if(e < 3.4 && Math.abs((o.y ?? 0) - p.y) < 1.5) { const along = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw), lat = (o.x - q.x) * rx + (o.z - q.z) * rz; if(along > 0 && Math.abs(lat - t.off) < 0.8) { want = lat + (lat > t.off ? -0.95 : 0.95); if(Math.cos(o.yaw - p.yaw) > 0.4 && along < 1.3) pace = Math.min(pace, Math.max(0.5, o.speed * 0.9)) } if(Math.cos(o.yaw - p.yaw) < -0.5 && t.meet !== o && o.trip?.kind === 'pie') { t.meet = o; if(Math.random() < 0.7) { b.gesture(pick(['saludar', 'saludar2', 'asentir'])); if(p.d < 14) G.say(p, pick(['¡Buenas!', '¡Buen camino!', '¡Con Dios!', '¿Qué, de viaje?']), 2.4) } } } }
        if(p.d < 1.9 && Math.abs(eye.y - p.y) < 1.5) { const w = wrap(toYou - p.yaw); if(Math.abs(w) < 1.1) { const lat = (eye.x - q.x) * rx + (eye.z - q.z) * rz; want = lat + (lat > t.off ? -1 : 1); if(p.d < 0.75) pace = 0 } }
        t.off += clamp(want - t.off, -dt * 0.8, dt * 0.8); const free = this.trazador.clear(v, t.s, 0.3); if(free < 0.4) pace = 0
        // la meta va por delante sobre la línea; quien anda la sigue a su paso
        const aim = v.at(t.s + 1.3, this.aim ??= {}), ax = aim.x + rx * t.off - p.x, az = aim.z + rz * t.off - p.z, l = Math.hypot(ax, az), lag = Math.hypot(q.x + rx * t.off - p.x, q.z + rz * t.off - p.z); t.s += pace * dt * clamp(1.6 - lag * 0.6, 0, 1.15); if(lag > 6) { p.x = q.x; p.z = q.z }
        const w = wrap(Math.atan2(ax, az) - p.yaw); if(l > 0.15 && pace > 0) p.yaw += clamp(w * ease(dt, 6), -3 * dt, 3 * dt); const go = pace * (Math.abs(w) > 0.8 ? 0.35 : 1) * (l < 0.9 ? 0.7 : l > 1.8 ? 1.12 : 1); p.speed += clamp(go - p.speed, -3 * dt, 2.2 * dt); p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt
        b.play(p.speed < 0.12 ? 'quieto' : p.speed > 2.1 ? 'correr' : p.seed > 0.75 && p.sexo === 'm' ? 'andar2' : 'andar', { fade: 0.3 }); this.settle(p, dt)
        const hub = t.then.hub; if(hub && hub.area.on && hub.area.nav.ready && v.length - t.s < 22 && hub.area.nav.reach(p.x, p.z)) return this.join(p, hub); if(t.s >= v.length - 0.6) this.reached(p, t)
    }
    settle(p, dt) { const y = this.player.groundAt(p.x, p.z, p.y + 0.35); if(p.trip && !p.trip.live) { p.trip.live = true; p.y = y } p.y += (y - p.y) * ease(dt, 12) }
    reached(p, t) { if(t.then.hub) this.join(p, t.then.hub); else if(t.then.dock) this.stand(p, t.then.dock) ; else p.trip = null }

    // retoma el viaje desde donde esté: venía contigo de paseo, o se quedó sin camino
    resume(p)
    {
        for(const v of this.train.convoys) { const c = v.m && v.aboard(p); if(c) { const [lx, lz] = v.local(c, p.x, p.z), place = this.place(v.m, c); if(!place) break; p.trip = { kind: 'tren', m: v.m, coach: c, place: place[1], to: (v.m.next + 1) % v.m.line.stops.length, st: 'entra', at: { x: lx, z: lz }, e: Math.sign(lx) || 1, clip: 0, wait: 0 }; p.trip.plan = [{ x: lx, z: 0 }, ...this.toSeat(p.trip)]; this.folk(v.m).push(p); return } }
        const { x, z, y, yaw } = p; for(let k = 0; k < 6; k++) { const b = pick(this.hubs), w = b.node < 0 ? null : this.gente.roads.find(p, b, 0.3); if(!w || w.length < 6 || w.length > 420) continue; const v = this.trazador.cross(new Via([{ x, z, y }, ...this.trazador.lane(this.trazador.axis(w, 3), 0.75, 0.36)])); this.walk(p, v, 0, { hub: b }); Object.assign(p, { x, z, y, yaw }); p.trip.live = true; return }
        if(!this.scatter(p)) this.seat(p, pick(this.train.trains))
    }
    // quien lleva las riendas o va en marcha no puede irse de paseo
    busy(p) { return p.trip?.kind === 'carro' || p.trip?.kind === 'tren' }

    // ── en tren
    folk(m) { return m.folk ??= [] }
    leave(p) { const t = p.trip; if(t?.kind === 'tren') { const l = this.folk(t.m), i = l.indexOf(p); if(i >= 0) l.splice(i, 1) } if(t?.kind === 'espera') { const l = t.dock.wait, i = l.indexOf(p); if(i >= 0) l.splice(i, 1) } }
    place(m, only = null) { const all = []; for(const c of only ? [only] : COACHES) seatsOf(c).forEach((s, i) => { if(!this.folk(m).some(q => q.trip.coach === c && q.trip.place === i)) all.push([c, i]) }); return all.length ? pick(all) : null }
    // asiento en un tren en marcha, sin más
    seat(p, m)
    {
        if(!m) { this.out(p); p.trip = null; p.shown = false; return } // sin trenes no hay dónde
        this.leave(p); this.out(p); const [coach, place] = this.place(m) ?? [COACHES[0], 0], n = m.line.stops.length; p.trip = { kind: 'tren', m, coach, place, to: (m.next + 1 + Math.floor(Math.random() * 3)) % n, st: 'sentado', at: null, clip: 0 }; this.folk(m).push(p); p.phase = 'viaje'; p.task = {}; p.awake = true; p.inside = false; p.tool = null; p.body.carry(null); const q = m.line.at(m.s - 42); p.x = q.x; p.z = q.z
    }
    // de pie en el andén, a esperar. quiet: aparece allí sin andar
    stand(p, dock, quiet = false)
    {
        const spot = dock.spots.filter(s => !dock.wait.some(o => o.trip.spot === s)); if(!spot.length) { this.leave(p); p.trip = null; return } this.leave(p); this.out(p); const s = quiet ? pick(spot) : spot.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[Math.floor(Math.random() * Math.min(5, spot.length))]
        p.trip = { kind: 'espera', dock, spot: s, st: 'va', t: 0 }; dock.wait.push(p); p.phase = 'viaje'; p.task = {}; p.awake = true; p.inside = false; p.tool = null; p.body.carry(null); p.sit = null; if(quiet || p.d > SHOW) { p.x = s.x; p.z = s.z; p.y = s.y; p.yaw = s.rot }
    }
    // llegadas: quién baja y quién sube
    halts(eye)
    {
        for(const m of this.train.trains)
        {
            const on = m.wait > 0; if(on && !m.halted) { const d = this.dock(m.line, m.next), near = m.convoy && Math.hypot(d.x - eye.x, d.z - eye.z) < NEAR; m.dock = d
                for(const p of [...this.folk(m)]) if(p.trip.to === m.next && this.gente.talking !== p) { if(!d.doors.length) p.trip.to = (m.next + 1) % m.line.stops.length; else if(near) { if(p.trip.st === 'sentado') this.rise(p, d) } else { this.leave(p); p.trip = null; const s = pick(d.spots.length ? d.spots : [d]); p.x = s.x; p.z = s.z; this.next(p, d) } }
                if(!near) for(const p of [...d.wait]) if(p.d > NEAR) this.seat(p, m) }
            if(!on && m.halted) { for(const p of this.folk(m)) if(p.trip.st !== 'sentado' && p.trip.at) { p.trip.st = 'entra'; p.trip.plan = this.toSeat(p.trip); p.trip.to = (m.next + 1) % m.line.stops.length } } m.halted = on
        }
    }
    // qué hace al bajar: al pueblo, o a esperar el tren siguiente
    next(p, d) { if(d.stop.main && Math.random() < 0.7) { const a = d.hub?.area; if(a && (!a.on || (a.nav.ready && a.nav.reach(p.x, p.z)))) return this.join(p, d.hub) } const w = d.hub && Math.random() < 0.6 ? this.access(d) : null; if(w) { const v = d.inward, x = p.x, z = p.z, y = p.y, yaw = p.yaw; if(v) { this.walk(p, v, 0, { hub: d.hub }); if(p.d < NEAR) { Object.assign(p, { x, z, y, yaw }); p.trip.live = true } return } } this.stand(p, d) }
    toSeat(t) { const s = seatsOf(t.coach)[t.place]; return [{ x: s.ex, z: 0 }, { x: s.ex + (s.lx - s.ex) * 0.5, z: s.lz * 0.72, last: true }] }
    rise(p, d) { const t = p.trip, s = seatsOf(t.coach)[t.place], l = d.doors.filter(q => q.c === t.coach), e = (l.length ? l.reduce((a, b) => Math.abs(b.e * WALL - s.lx) < Math.abs(a.e * WALL - s.lx) ? b : a) : null)?.e; if(e === undefined) { t.to = (t.m.next + 1) % t.m.line.stops.length; return } t.st = 'sale'; t.e = e; t.dock = d; t.at = { x: s.lx * 0.5 + s.ex * 0.5, z: s.lz * 0.8 }; t.wait = R(0, 1.2); t.plan = [{ x: s.ex, z: 0 }, { x: e * 6.7, z: 0 }, { x: e * DOORWAY, z: 0 }, { x: e * DOORWAY, z: d.side * 1.5 }, { x: e * DOORWAY, z: d.side * 2.95, out: true }]; p.sit = null }
    ride(p, t, dt, eye)
    {
        const v = t.m.convoy, G = this.gente, b = p.body, m = t.m
        if(!v || !v.cars) { const q = m.line.at(m.s - 42); p.x = q.x; p.z = q.z; p.shows = false; if(t.at) { t.at = null; t.st = 'sentado' } return }
        const box = v.boxes[t.coach]; p.shows = Math.hypot(box.x - eye.x, box.z - eye.z) < 58; p.greet = Math.max(0, p.greet - dt)
        // un poco antes de su parada se va levantando y se acerca a la puerta
        if(t.st === 'sentado' && p.shows && t.to === m.next && m.wait <= 0 && G.talking !== p) { const left = ((m.stop.s - m.s) % m.line.length + m.line.length) % m.line.length; if(left < 26) { const d = this.dock(m.line, m.next); this.rise(p, d); if(t.st === 'sale') t.early = true } }
        if(t.st === 'sentado')
        {
            const s = v.follow({ ...seatsOf(t.coach)[t.place], coach: t.coach }); p.sit = s; p.x = s.x; p.z = s.z; p.y = FLOOR; p.yaw = s.rot; p.speed = 0; if((t.clip -= dt) < 0) { t.clip = R(7, 18); b.play(pick(['sentado', 'sentado_mira', 'sentado_piensa']), { fade: 0.7 }) }
            const toYou = wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw); b.look.want = G.talking === p || (p.d < 3 && Math.abs(toYou) < 1.6 && Math.sin(this.clock * 0.4 + p.seed * 20) > 0) ? G.face(p, eye, 1.5) : null; return
        }
        // de pie en el coche: pasillo, puerta, balconcillo y estribo
        p.sit = null; b.look.want = null; const a = t.at, q = t.plan[0]; if(t.wait > 0) t.wait -= dt; let pace = t.wait > 0 || !q || G.talking === p ? 0 : 1.15
        if(q)
        {
            const dx = q.x - a.x, dz = q.z - a.z, l = Math.hypot(dx, dz), gate = v.gates[t.coach][t.e > 0 ? 1 : 0], leaf = v.doors[t.coach][t.e > 0 ? 1 : 0]
            if(t.st === 'sale' && Math.abs(a.x) > 6.5 && Math.abs(a.z) < 0.5 && !v.stopped) pace = 0 // espera junto a la puerta a que pare
            if(Math.abs(q.x) > 7 && Math.abs(a.x) < 7 && Math.abs(a.x) > 6.4 && leaf < 0.75) pace = 0; if(Math.abs(q.x) < 7 && Math.abs(a.x) > 7.3 && Math.abs(a.z) < 0.4 && leaf < 0.75) pace = 0; if(Math.abs(q.z) > 1.4 && Math.abs(a.z) < 1.2 && gate < 0.85) pace = 0
            // en fila: no se echa encima del de delante
            for(const o of m.folk) if(o !== p && o.trip.at && o.trip.coach === t.coach) { const ox = o.trip.at.x - a.x, oz = o.trip.at.z - a.z, e = Math.hypot(ox, oz); if(e < 0.62 && (ox * dx + oz * dz) > 0 && (o.seed < p.seed || o.trip.st === 'sale')) pace = 0 }
            if(l < 0.08 + pace * dt) { a.x = q.x; a.z = q.z; t.plan.shift(); if(q.last) { t.st = 'sentado'; t.at = null; t.clip = 0; return } if(q.out) { const w = v.world(t.coach, a.x, a.z); p.x = w.x; p.z = w.z; const d = t.dock; this.leave(p); p.trip = null; p.d = Math.hypot(p.x - eye.x, p.z - eye.z); this.next(p, d); if(p.trip?.kind === 'espera') p.trip.skip = m; return } }
            else if(pace > 0) { a.x += dx / l * p.speed * dt; a.z += dz / l * p.speed * dt; const w = wrap(box.rot + Math.atan2(dx, dz) - p.yaw); p.yaw += clamp(w * ease(dt, 8), -5 * dt, 5 * dt) }
        }
        p.speed += clamp(pace - p.speed, -5 * dt, 3 * dt); if(pace && p.speed < 0.3) p.speed = 0.3; const w = v.world(t.coach, a.x, a.z), az = Math.abs(a.z), y = az < 1.5 ? FLOOR : az < 1.78 ? 1.2 : az < 2.15 ? 0.95 : this.train.platform(w.x, w.z) ?? 0.9; p.x = w.x; p.z = w.z; p.y += (y - p.y) * (Math.abs(y - p.y) > 1 ? 1 : ease(dt, 11)); b.play(p.speed < 0.15 ? 'quieto' : 'andar', { fade: 0.25 })
        if(az > 1.3 && m.wait > 0 && m.wait < 1.6) m.wait = 1.6 // con gente en el estribo no se arranca
        if(G.talking === p) { const g = wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw); p.yaw += g * ease(dt, 4) }
    }
    await(p, t, dt, eye)
    {
        const G = this.gente, b = p.body, s = t.spot, d = t.dock; p.shows = true; p.sit = null; p.greet = Math.max(0, p.greet - dt); if(G.talking === p) { G.live(p, dt, eye, this.player); return } t.t += dt
        const m = d.line.trains.find(q => q.wait > 0 && q.next === d.i), v = m?.convoy; let gx = s.x, gz = s.z, door = null
        // con el tren parado, primero dejan salir y luego suben
        if(p.d < NEAR && v?.cars && m.wait > 5.5 && t.t > 1 && m !== t.skip) { door = d.doors[s.door]; const busy = this.folk(m).some(q => q.trip.st === 'sale' && q.trip.coach === door.c && q.trip.e === door.e), open = v.gates[door.c][door.e > 0 ? 1 : 0] > 0.85; if(!busy && open) { gx = door.x; gz = door.z } else door = null }
        if(p.d >= NEAR) { p.x = s.x; p.z = s.z; p.y = s.y; p.yaw = s.rot; return }
        const dx = gx - p.x, dz = gz - p.z, l = Math.hypot(dx, dz); let pace = l > 0.2 ? Math.min(1.2, 0.35 + l) : 0; if(door) for(const o of d.wait) if(o !== p && o.trip.spot.door === s.door && o.seed < p.seed) { const e = Math.hypot(o.x - p.x, o.z - p.z); if(e < 0.75) pace = 0 }
        if(door && l < 0.32) { const place = this.place(m, door.c); if(place) { this.leave(p); const [lx, lz] = v.local(door.c, p.x, p.z), seat = seatsOf(place[0])[place[1]], n = d.line.stops.length; p.trip = { kind: 'tren', m, coach: place[0], place: place[1], to: (m.next + 1 + Math.floor(Math.random() * 3)) % n, st: 'entra', at: { x: lx, z: lz }, e: door.e, clip: 0, wait: 0, dock: d }; p.trip.plan = [{ x: door.e * DOORWAY, z: d.side * 1.5 }, { x: door.e * DOORWAY, z: 0 }, { x: door.e * 6.7, z: 0 }, ...this.toSeat(p.trip)]; this.folk(m).push(p); return void seat } }
        if(pace > 0) { const w = wrap(Math.atan2(dx, dz) - p.yaw); p.yaw += clamp(w * ease(dt, 7), -3.5 * dt, 3.5 * dt); if(Math.abs(w) > 1) pace *= 0.3; p.speed += clamp(pace - p.speed, -3 * dt, 2.4 * dt); p.x += dx / l * Math.min(l, p.speed * dt); p.z += dz / l * Math.min(l, p.speed * dt); b.play('andar', { fade: 0.3 }); b.look.want = null }
        else
        {
            p.speed += (0 - p.speed) * ease(dt, 8); const w = wrap(s.rot - p.yaw); p.yaw += Math.sign(w) * Math.min(Math.abs(w), dt * 2.4); if(!t.clip || (t.clip -= dt) < 0 || b.name === 'andar') { t.clip = R(6, 14); b.play(pick(['esperar', 'mirar', 'quieto', 'quieto2', 'pensar', 'esperar']), { fade: 0.5 }) }
            // asoma la cabeza por si llega
            const you = wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw); b.look.want = p.d < 5 && Math.abs(you) < 1.6 && Math.sin(t.t * 0.5 + p.seed * 9) > -0.2 ? G.face(p, eye, 1.62) : Math.sin(t.t * 0.23 + p.seed * 30) > 0.5 ? { yaw: d.side * 1.1, pitch: 0 } : null
            if(p.greet <= 0 && p.d < 4.5 && Math.abs(you) < 1.3) { p.greet = 90; G.say(p, G.friend(p.id) >= 10 ? G.hello?.(p) ?? '¡Hola!' : pick(['Buenas. ¿También esperas el tren?', 'Ya no tardará.', '¡Buenas!']), 3) }
        }
        const y = this.train.platform(p.x, p.z) ?? this.player.groundAt(p.x, p.z, p.y + 0.4); p.y += (y - p.y) * (Math.abs(y - p.y) > 1.2 ? 1 : ease(dt, 12))
    }

    // ── carretas. Va antes que los animales, para que el caballo y las varas no se separen ni un fotograma
    roll(dt, eye)
    {
        this.wheels.length = 0; if(!this.ready) return; const G = this.gente, near = this.crew = G.people.filter(p => p.shown && !p.inside && !p.sit && p.d < 60)
        for(const c of this.carts)
        {
            if(!c.via) continue
            // para si hay alguien delante o si el cochero está de charla
            let held = c.people.some(p => G.talking === p) || !!c.espera?.() || c.obra && this.corta?.(c), who = null; if(c.near && c.d < 60) { const n = Math.sin(c.yaw + c.steer), k = Math.cos(c.yaw + c.steer), h = c.horse, look = (q, w) => { const dx = q.x - h.x, dz = q.z - h.z, a = dx * n + dz * k, l = Math.abs(dx * k - dz * n); return a > 0.2 && a < 3.6 + c.speed && l < w } ; if(!this.player.riding && Math.abs(this.player.position.y - c.y) < 2 && look(this.player.position, 1.25)) { held = true; who = 1 } for(const q of near) if(look(q, 0.95)) held = true
                for(const o of this.carts) if(o !== c && o.near && look({ x: o.x, z: o.z }, 1.4) && Math.cos(o.yaw - c.yaw) > 0.3) held = true }
            for(const o of this.carts) if(o !== c && o.via === c.via) { const g = ((o.s - c.s) % c.via.length + c.via.length) % c.via.length; if(g < 11 && (g > 0.01 || this.carts.indexOf(o) < this.carts.indexOf(c))) held = true } // en fila
            if(who && c.d < 12 && !(c.shout > this.clock)) { c.shout = this.clock + 14; G.say(c.driver, pick(['¡So, caballo! ¿Me dejas pasar?', '¡Cuidado, que voy cargado!', '¡Paso, por favor!']), 3) } c.update(dt, eye, held); if(c.near && c.d < 90) this.wheels.push(...c.wheels)
        }
    }
    drive(p, t, dt, eye)
    {
        const c = t.cart, b = p.body; p.shows = c.near; if(!c.near) { p.x = c.x; p.z = c.z; return } const s = c.seat(t.seat, p.sit ??= {}); p.x = s.x; p.z = s.z; p.y = c.y; p.yaw = s.rot; p.speed = 0; p.greet = Math.max(0, p.greet - dt); if(!t.set) { t.set = true; b.play('sentado'); if(t.seat === 0) b.carry('coger', 22) }
        const you = wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw), G = this.gente; b.look.want = G.talking === p || (p.d < 9 && Math.abs(you) < 1.7 && Math.sin(this.clock * 0.5 + p.seed * 12) > -0.3) ? G.face(p, eye, 1.6) : { yaw: Math.sin(this.clock * 0.31 + p.seed * 20) * 0.35 + c.steer * 0.8, pitch: 0 }
        if(p.greet <= 0 && p.d < 9 && Math.abs(you) < 1.5 && G.talking !== p) { p.greet = 70 + Math.random() * 40; b.gesture('saludar'); G.say(p, G.friend(p.id) >= 10 ? G.hello?.(p) ?? '¡Hola!' : pick(['¡Buenas!', '¡Arre, que llegamos tarde!', '¡Buen día para la carretera!', '¡A la paz de Dios!']), 3) }
    }
}
