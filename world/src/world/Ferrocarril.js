// La obra del Gran Ferrocarril: el jugador encarga cada tramo, paga jornales y pone piedra, madera y hierro; la cuadrilla va por delante
// echando balasto, asentando traviesas y clavando carril, y al acabar se abren la estación, los pasos a nivel y el telégrafo y llegan los
// trenes (Lanzaderas.js). El trazado y las cuentas, en gran.js. La vía solo existe cerca de quien mira.
//   vida.tramos = { [tramo]: [obra 0..1, obreros, patios que le tocan (1: el del principio, 2: el del final), 1 si avanza hacia el final] }
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { signTexture } from './textures.js'
import { fromLibrary } from './materials.js'
import { loadModel } from './glb.js'
import { sample, TRAILS } from './wild.js'
import { mulberry32, buildPaths } from './shapes.js'
import { Mason, stuff } from './mason.js'
import { timber, round, woodMaterial, ironMaterial } from './madera.js'
import { batch } from './batch.js'
import { Apeaderos } from './Apeaderos.js'
import { Lanzaderas } from './Lanzaderas.js'
import { caminar } from './gente/Peones.js'
import { HORAS } from './Tierras.js'
import { JORNAL, TURNO } from '../game/Vida.js'
import { ESTACIONES, TRAMOS, LARGO, LADO, PLANO, CAMBIO, PATIO, TRAZA, MATERIAL, PRECIO_OBRA, PERMISO, MAX_CUADRILLA, BILLETES, eje, via, aparta, pedido, turnosDe } from './gran.js'

const GENTE = [['m', 'Construction_Male_04', 'Don Lázaro'], ['m', 'Construction_Male_06', 'Tadeo'], ['m', 'Wood_Male_01', 'Cosme'], ['m', 'Construction_Male_02', 'Gervasio'], ['f', 'Female_Adult_04', 'Rufina'], ['m', 'Construction_Male_03', 'Nicanor'], ['m', 'Gardener_Male_01', 'Blas'], ['m', 'Male_Adult_13', 'Melitón'], ['f', 'Female_Adult_02', 'Petra'], ['m', 'Male_Adult_05', 'Saturio']]
const VISTA = 360, FIN = TRAMOS.length - 1, COLA = { tie: 16, rail: 36 } // las traviesas van 16 m por detrás del balasto y el carril, 36
const clamp = (v, a, b) => v < a ? a : v > b ? b : v

export class Ferrocarril
{
    constructor({ scene, colliders, player, vida, railway, gente, trabajos, tierras })
    {
        Object.assign(this, { scene, colliders, player, vida, railway, gente, trabajos, tierras }); this.id = 'gran'; this.line = new Lanzaderas(); this.hour = null; this.units = []; this.opened = new Set(); this.sites = new Map(); this.crossings = []
        this.onNews = null; this.onPay = null; this.group = new THREE.Group(); scene.add(this.group)
        this.grid = new Map(); TRAZA.forEach((p, i) => { const k = Math.round(p.x / 4) * 8192 + Math.round(p.z / 4); if(!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(i) })
        this.rivers = this.spans()
    }
    // lo que Train.js necesita saber: trenes, andenes y horarios
    get trains() { return this.line.trains }
    advance(dt) { this.line.advance(dt) }
    arrivals(p) { return this.line.arrivals(p) }
    resume(s) { return this.line.resume(s) }
    floorAt(x, z) { return this.stops?.floorAt(x, z) ?? null }

    // ── estado de los tramos
    state(k) { return this.vida.tramos[k] ?? null }
    isOpen(k) { return (this.state(k)?.[0] ?? 0) >= 1 }
    get works() { return TRAMOS.filter(t => { const p = this.state(t.i); return p && p[0] < 1 }) }
    get done() { return TRAMOS.filter(t => this.isOpen(t.i)) }
    // se avanza desde las dos puntas, que son las que ya tienen tren para traer el material
    can(k) { return !this.state(k) && (k === 0 || k === FIN || this.isOpen(k - 1) || this.isOpen(k + 1)) }
    // de qué metro a qué metro va la obra de un tramo
    range(k) { const [, , yard] = this.state(k), a = ESTACIONES[k].s, b = ESTACIONES[k + 1].s; return [yard & 1 ? k ? a - PATIO : 0 : a + PATIO, yard & 2 ? k < FIN ? b + PATIO : LARGO : b - PATIO] }
    // hasta dónde ha llegado cada cosa, en metros desde donde empezó
    front(k) { const [p] = this.state(k), [a, b] = this.range(k), W = b - a, f = p >= 1 ? W + 99 : p * (W + COLA.rail); return { W, bed: f, tie: f - COLA.tie, rail: f - COLA.rail } }
    // de metros de obra a metros de línea
    along(k, u) { const [a, b] = this.range(k); return this.state(k)[3] ? a + u : b - u }

    order(k, n)
    {
        const t = TRAMOS[k]; if(!this.can(k)) return null; if(this.works.length >= 2) return 'Con dos obras a la vez ya hay bastante'; if(!this.vida.pay(PERMISO)) return `Hacen falta ${PERMISO} $ para los permisos`
        const has = (q, bit) => this.state(q) && this.state(q)[2] & bit, yard = (k === 0 || !has(k - 1, 2) ? 1 : 0) | (k === FIN || !has(k + 1, 1) ? 2 : 0), ahead = k === 0 || this.isOpen(k - 1) ? 1 : 0
        this.vida.tramos[k] = [0.002, n, yard, ahead]; this.vida.changed?.(); this.sync(); this.onNews?.('via', t); return `¡Empieza la obra de ${t.a.name} a ${t.b.name}!`
    }
    crewOf(k, n) { const p = this.state(k); if(p) { p[1] = clamp(n, 0, MAX_CUADRILLA); this.vida.changed?.() } }
    // horas de trabajo que le quedan
    left(t) { const p = this.state(t.i); return p?.[1] ? (1 - p[0]) * turnosDe(t) * TURNO / p[1] : Infinity }
    // lo que aún falta por comprar para acabar las obras en marcha
    lacks() { const out = {}; for(const m of Object.keys(MATERIAL)) out[m] = Math.max(0, Math.ceil(this.works.reduce((s, t) => s + pedido(t)[m] * (1 - this.state(t.i)[0]), 0) - (this.vida.acopio[m] ?? 0))); return out }
    supply(m, n) { n = Math.max(0, Math.min(n, Math.floor(this.vida.dinero / PRECIO_OBRA[m]))); if(!n || !this.vida.pay(n * PRECIO_OBRA[m])) return 0; this.vida.acopio[m] = (this.vida.acopio[m] ?? 0) + n; this.vida.changed?.(); return n }
    // cuánto del mundo es ya del jugador: vía, parcelas con casa, y campos y minas
    owned() { const v = this.vida, T = this.tierras, km = this.done.reduce((s, t) => s + t.largo, 0) / TRAMOS.reduce((s, t) => s + t.largo, 0), lots = T.lots, homes = lots.filter(l => (v.parcelas[l.id]?.[2] ?? 0) >= 1).length / lots.length, farms = T.signs.filter(s => s.site), land = farms.filter(s => v.fincas[s.id] !== undefined).length / Math.max(1, farms.length); return { via: km, casas: homes, fincas: land, todo: km * 0.5 + homes * 0.25 + land * 0.25 } }

    // un trozo de obra: gasta material y jornal. free: lo pone el jugador con sus manos
    push(t, dp, wage)
    {
        const v = this.vida, p = this.state(t.i), need = pedido(t); dp = Math.min(dp, 1 - p[0])
        const short = v.dinero < wage ? 'dinero' : Object.keys(need).find(m => (v.acopio[m] ?? 0) < need[m] * dp); if(short) return short
        v.dinero -= wage; for(const m of Object.keys(need)) v.acopio[m] = Math.max(0, v.acopio[m] - need[m] * dp); p[0] = Math.min(1, p[0] + dp); if(1 - p[0] < 1e-6) p[0] = 1; return null
    }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null || !this.ready) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return; const v = this.vida
        if(was < 8 && was + passed >= 8 || was + passed >= 32) { const n = this.done.length, got = n * BILLETES; if(got) { v.dinero += got; v.changed?.(); this.onPay?.(`El Gran Ferrocarril deja ${got} $ en billetes`) } }
        for(const t of this.works)
        {
            const p = this.state(t.i), before = p[0], hours = turnosDe(t) * TURNO; let stop = null
            for(let left = passed, h = was; left > 1e-6 && p[0] < 1; ) { const step = Math.min(0.05, left); left -= step; h = (h + step) % 24; if(h < HORAS[0] || h > HORAS[1] || !p[1]) continue; stop = this.push(t, step * p[1] / hours, step / TURNO * JORNAL * p[1]); if(stop) break }
            if(stop && t.short !== stop) this.onPay?.(stop === 'dinero' ? `La cuadrilla de ${t.b.name} para: no hay para los jornales` : `La vía a ${t.b.name} se para: falta ${stop}`); t.short = stop
            if(p[0] !== before) { v.changed?.(); if(p[0] >= 1) this.finish(t) }
        }
    }
    finish(t)
    {
        this.sync(); this.vida.save(); this.onNews?.('tramo', t); const all = this.done.length === TRAMOS.length
        this.onPay?.(all ? '¡Última escarpia! El tren da la vuelta entera al mapa' : `¡Tramo abierto! Ya hay tren de ${t.a.name} a ${t.b.name}`); if(all) { this.vida.dinero += 2500; this.vida.changed?.(); this.onEnd?.() }
    }
    // el jugador, a pico, bateando el balasto
    hit(t) { const short = this.push(t, 0.3 / t.largo, 0); if(short) return `Falta ${short}: súbelo al almacén desde la mochila (Ferrocarril)`; this.vida.changed?.(); if(this.state(t.i)[0] >= 1) this.finish(t); return null }

    // ── preparación
    async load()
    {
        await this.railway.ready; this.via = this.railway.via; const [model, light] = await Promise.all([loadModel('apeadero'), this.railway.luz.bake('estacion_apeadero')])
        this.stops = new Apeaderos({ scene: this.scene, luz: this.railway.luz, colliders: this.colliders }); this.stops.build(model.scene, light)
        this.wood = woodMaterial(); this.iron = ironMaterial(); this.stakes(); this.signs(); this.bridges(); this.cuts(); this.ready = true; this.sync()
    }
    // estacas del topógrafo, con su trapo rojo, por toda la traza
    stakes()
    {
        const rand = mulberry32(31), g = (() => { const post = new THREE.BoxGeometry(0.045, 0.95, 0.045).translate(0, 0.36, 0), rag = new THREE.PlaneGeometry(0.2, 0.13, 3, 1).translate(0.115, 0.74, 0), p = rag.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * 0.022); rag.computeVertexNormals(); const paint = (q, c) => { const a = new THREE.Color(c), n = q.attributes.position.count; q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [a.r, a.g, a.b]).flat(), 3)); return q }; return mergeGeometries([paint(post, '#b99a6b'), paint(rag, '#b32018')]) })()
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }); this.poles = []; const o = new THREE.Object3D()
        for(let a = 6; a < LARGO; a += 96)
        {
            const at = []; for(let s = a; s < Math.min(LARGO, a + 96); s += 16) for(const side of [-1, 1]) { const p = eje(s), l = side * (aparta(s) + 2.9), x = p.x - p.tz * l, z = p.z + p.tx * l, y = sample(x, z); if(y > -0.25) at.push([x, y, z, s]) } if(!at.length) continue
            const mesh = new THREE.InstancedMesh(g, material, at.length); at.forEach(([x, y, z], i) => { o.position.set(x, y, z); o.rotation.set((rand() - 0.5) * 0.12, rand() * 6.28, (rand() - 0.5) * 0.12); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }); mesh.castShadow = true; mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.visible = false; this.group.add(mesh)
            const m = eje(a + 48); this.poles.push({ mesh, at, x: m.x, z: m.z, a, b: a + 96 })
        }
    }
    // un cartel en cada futura estación
    signs()
    {
        const T = this.tierras; this.boards = ESTACIONES.map((e, i) =>
        {
            const p = eje(e.s + (i === 0 ? 24 : i === FIN + 1 ? -24 : 26)), l = LADO + 4.6, x = p.x - p.tz * l, z = p.z + p.tx * l, y = sample(x, z), rot = Math.atan2(p.tz, -p.tx), face = new THREE.MeshStandardNodeMaterial({ map: signTexture(e.name.toUpperCase(), { width: 512, height: 232, bg: '#2f3f55', fg: '#f6e7c4', font: '54px Rye, Georgia, serif', sub: 'GRAN FERROCARRIL' }), roughness: 0.8 })
            const g = new THREE.Group(), a = new THREE.Mesh(T.frame, T.wood), b = new THREE.Mesh(T.board, face), c = new THREE.Mesh(T.board, face); c.rotation.y = Math.PI; a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b, c); g.position.set(x, y, z); g.rotation.y = rot; this.group.add(g)
            this.colliders.boxes.push({ x, z, hw: 0.7, hd: 0.09, rot, h: y + 1.75 }); return { i, x, y, z, g }
        })
    }
    // por dónde cruza la traza un río
    spans()
    {
        const out = []; let a = null; for(let s = 0; s <= LARGO; s += 0.5) { const p = eje(s), wet = [-2, 0, 2].some(l => sample(p.x - p.tz * l, p.z + p.tx * l) < -0.32); if(wet && a === null) a = s; if(!wet && a !== null) { if(s - a > 3) out.push([a - 2.2, s + 2.2]); a = null } } return out
    }
    // puente de caballetes: pilotes, cepos, largueros y tablero, en paños que aparecen según llega la obra
    bridges()
    {
        const beam = stuff('beam'), pole = stuff('log_side'), plank = stuff('drift'), stone = stuff('stone'); this.trestles = []
        this.rivers.forEach(([a, b], q) =>
        {
            const n = Math.max(2, Math.round((b - a) / 4.3)), step = (b - a) / n, k = new Mason(910 + q), at = (s, l, y) => { const p = eje(s); return [p.x - p.tz * l, y, p.z + p.tx * l] }, yaw = (s) => { const p = eje(s); return Math.atan2(p.tx, p.tz) }, bed = (s, l) => { const p = at(s, l, 0); return sample(p[0], p[2]) }
            for(let i = 0; i < n; i++)
            {
                const s0 = a + i * step, s1 = s0 + step, g = new THREE.Group(); g.visible = false; this.group.add(g)
                for(let s = s0 + 0.14; s < s1; s += 0.285) k.box(plank, 5.1 + k.R(-0.08, 0.2), 0.08, 0.262, ...at(s, k.R(-0.04, 0.04), -0.075), { ry: yaw(s) + k.R(-0.01, 0.01), shade: k.R(0.7, 1.1), bevel: 0.01 })
                for(const l of [-1.95, -0.85, 0.85, 1.95]) k.log(beam, at(s0 - 0.12, l, -0.32), at(s1 + 0.12, l, -0.32), 0.2, { sides: 8, taper: 1, shade: 0.92 })
                for(const l of [-2.5, 2.5]) k.log(beam, at(s0 - 0.05, l, 0.09), at(s1 + 0.05, l, 0.09), 0.13, { sides: 8, taper: 1 })
                for(const s of i === n - 1 ? [s0, s1] : [s0])
                {
                    const w = 2.75, foot = Math.min(bed(s, -w - 0.5), bed(s, w + 0.5), bed(s, 0)); k.log(beam, at(s, -w - 0.3, -0.68), at(s, w + 0.3, -0.68), 0.2, { sides: 8, taper: 1 })
                    if(foot > -0.9) { for(let l = -2.7; l < 2.8; l += 0.75) for(let r = 0; r < 3; r++) k.stone(stone, 0.78, 0.36, 0.8, ...at(s, l + (r % 2) * 0.3, -0.98 - r * 0.33), { ry: yaw(s) }); continue }
                    for(const l of [-w, -0.95, 0.95, w]) k.log(pole, at(s, l * 1.16, foot - 1), at(s, l, -0.55), 0.17, { sides: 10 }); if(foot < -1.7) for(const e of [-1, 1]) k.log(pole, at(s + 0.18 * e, -e * w * 1.12, foot + 0.35), at(s + 0.18 * e, e * w, -0.78), 0.08, { sides: 7 })
                }
                k.build(g, { distance: 0 }); const m = eje((s0 + s1) / 2); this.trestles.push({ g, s: (s0 + s1) / 2, x: m.x, z: m.z })
            }
        })
    }
    // dónde la cruza un camino
    cuts()
    {
        this.passes = []; const roads = [...buildPaths(), ...TRAILS.map(t => ({ points: t.points.map(p => [p[0], p[1]]), r: Math.max(1.1, t.r) }))]
        for(const road of roads) for(let i = 1; i < road.points.length; i++) for(const side of [1, -1])
        {
            const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], near = new Set(); for(let u = 0; u < 1; u += 0.25) { const x = Math.round((ax + (bx - ax) * u) / 4), z = Math.round((az + (bz - az) * u) / 4); for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) for(const s of this.grid.get((x + a) * 8192 + z + b) ?? []) near.add(s) }
            for(const s of near) { if(s >= LARGO) continue; const c = via(s, side), d = via(s + 1, side), den = (bx - ax) * (d.z - c.z) - (bz - az) * (d.x - c.x); if(Math.abs(den) < 1e-6) continue; const u = ((c.x - ax) * (d.z - c.z) - (c.z - az) * (d.x - c.x)) / den, v = ((c.x - ax) * (bz - az) - (c.z - az) * (bx - ax)) / den; if(u < 0 || u > 1 || v < 0 || v > 1) continue; const x = ax + (bx - ax) * u, z = az + (bz - az) * u; if(this.passes.every(o => Math.hypot(o.x - x, o.z - z) > (aparta(s) > 1.4 ? 3 : 6))) this.passes.push({ x, z, s, r: road.r, yaw: Math.atan2(c.tx, c.tz) }) }
        }
    }

    // ── pone el mundo como dice la partida
    sync()
    {
        this.line.set(TRAMOS.map(t => this.isOpen(t.i))); if(!this.ready) return
        // las vías, partidas en trozos: largos donde ya está acabada, cortos en la obra
        const old = this.units; this.units = []
        for(const t of TRAMOS)
        {
            if(!this.state(t.i)) continue; const [a, b] = this.range(t.i), size = this.isOpen(t.i) ? 57.6 : 14.4, marks = [a, b]; for(const e of ESTACIONES) for(const u of [e.s - PLANO - CAMBIO, e.s + PLANO + CAMBIO]) if(u > a + 1 && u < b - 1) marks.push(u); marks.sort((p, q) => p - q)
            for(let i = 1; i < marks.length; i++) { const p = marks[i - 1], q = marks[i], n = Math.max(1, Math.round((q - p) / size)), twin = aparta((p + q) / 2) > 0.001; for(let j = 0; j < n; j++) for(const lado of twin ? [1, -1] : [0]) { const u = p + (q - p) * j / n, w = p + (q - p) * (j + 1) / n, m = eje((u + w) / 2); this.units.push({ k: t.i, a: u, b: w, lado, x: m.x, z: m.z, laid: null, key: '', tag: [t.i, u.toFixed(1), w.toFixed(1), lado, this.state(t.i)[3]].join() }) } }
        }
        const kept = new Map(old.filter(u => u.laid).map(u => [u.tag, u])); for(const u of this.units) { const w = kept.get(u.tag); if(w) { u.laid = w.laid; u.key = w.key; kept.delete(u.tag) } } this.stale = [...this.stale ?? [], ...kept.values()] // lo viejo se levanta cuando ya esté puesto lo nuevo
        for(const t of TRAMOS) { const on = this.isOpen(t.i); if(on && !this.opened.has(t.i)) this.inaugurate(t); else if(!on && this.opened.has(t.i)) this.close(t) }
        ESTACIONES.forEach((e, i) => this.station(i, this.isOpen(i) || this.isOpen(i - 1)))
        for(const [k, s] of this.sites) if(!this.state(k) || this.isOpen(k)) { s.props?.removeFromParent(); this.sites.delete(k) }
    }
    station(i, on)
    {
        const e = ESTACIONES[i]; if(!!e.stops === on) return; const C = this.colliders
        if(!on) { for(const h of e.stops) { h.group.removeFromParent(); this.stops.list.splice(this.stops.list.indexOf(h), 1) } for(const l of ['boxes', 'circles', 'seats']) C[l] = C[l].filter(o => !e.solid.has(o)); e.stops = null; return }
        const p = eje(e.s), was = { boxes: C.boxes.length, circles: C.circles.length, seats: C.seats.length }, l = LADO + 0.75
        e.stops = [1, -1].map(q => this.stops.place({ name: e.name, x: p.x - p.tz * l * q, z: p.z + p.tx * l * q }, Math.atan2(-p.tz * q, p.tx * q))); for(const h of e.stops) this.stops.raise(h); e.solid = new Set(['boxes', 'circles', 'seats'].flatMap(k => C[k].slice(was[k])))
    }
    // pasos a nivel y telégrafo de un tramo acabado
    inaugurate(t)
    {
        const [a, b] = this.range(t.i), R = this.railway, g = new THREE.Group(); this.scene.add(g); const n = R.crossings.length, C = this.colliders, c0 = C.circles.length
        const mine = this.passes.filter(q => q.s >= a && q.s < b); for(const q of mine) R.cross(new THREE.Vector3(q.x, 0, q.z), { yaw: q.yaw }, q.r, g); batch(g, { cell: 60, distance: 130 })
        const wires = this.telegraph(a, b, mine); this.opened.add(t.i); (this.dressed ??= new Map()).set(t.i, { g, wires, crossings: R.crossings.slice(n), circles: new Set(C.circles.slice(c0)) })
    }
    close(t) { const d = this.dressed.get(t.i); d.g.removeFromParent(); d.wires.removeFromParent(); this.railway.crossings = this.railway.crossings.filter(c => !d.crossings.includes(c)); this.colliders.circles = this.colliders.circles.filter(c => !d.circles.has(c)); this.dressed.delete(t.i); this.opened.delete(t.i) }
    telegraph(a, b, passes)
    {
        const rand = mulberry32(Math.round(a) + 5), g = new THREE.Group(), at = [], wire = [], POLE = this.pole ??= (() =>
        {
            const r = mulberry32(77), strip = (q) => { const o = q.index ? q.toNonIndexed() : q; for(const k of Object.keys(o.attributes)) if(!/^(position|normal|uv)$/.test(k)) o.deleteAttribute(k); return o }, wood = [round(0.118, 0.078, 5.15, r, { from: -0.5, bend: 0.035 })], iron = [], cup = [], bell = new THREE.LatheGeometry([[0.018, -0.06], [0.05, -0.055], [0.052, -0.035], [0.034, -0.015], [0.042, 0], [0.042, 0.012], [0.026, 0.028], [0.03, 0.045], [0.02, 0.06], [0, 0.063]].map(([x, y]) => new THREE.Vector2(x, y)), 9)
            for(const y of [4.3, 3.95]) { wood.push(timber(0.085, 1.14, 0.075, r, { bend: 0.006 }).translate(0, -0.57, 0).rotateZ(Math.PI / 2).translate(0, y, 0.085)); iron.push(new THREE.CylinderGeometry(0.089, 0.091, 0.035, 11, 1, true).translate(0, y, 0)); for(const x of [-0.46, -0.24, 0.24, 0.46]) cup.push(bell.clone().translate(x, y + 0.12, 0.085)) }
            for(const s of [-1, 1]) iron.push(new THREE.BoxGeometry(0.5, 0.03, 0.008).translate(0, 0, 0.128).rotateZ(s * 0.72).translate(s * 0.2, 4.1, 0)); return [[wood, this.wood], [iron, this.iron], [cup, new THREE.MeshStandardNodeMaterial({ color: '#c9d2c6', roughness: 0.38 })]].map(([l, m]) => [mergeGeometries(l.map(strip)), m])
        })()
        for(let s = a + 12; s < b; s += 38) { const near = ESTACIONES.find(e => Math.abs(e.s - s) < 17), u = near ? near.s + (s < near.s ? -17 : 17) : s, p = eje(u), l = -(aparta(u) + 3.1), x = p.x - p.tz * l, z = p.z + p.tx * l, y = sample(x, z); if(y < -0.2 || u < a || u > b || passes.some(q => Math.hypot(q.x - x, q.z - z) < 3.4)) continue; at.push({ x, y, z, yaw: Math.atan2(p.tx, p.tz) + (rand() - 0.5) * 0.05 }) }
        const o = new THREE.Object3D(); for(const [geometry, material] of POLE) { const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, at.length)); mesh.count = at.length; at.forEach((q, i) => { o.position.set(q.x, q.y, q.z); o.rotation.set((rand() - 0.5) * 0.02, q.yaw, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); g.add(mesh) } for(const q of at) this.colliders.circles.push({ x: q.x, z: q.z, r: 0.14 })
        for(let i = 1; i < at.length; i++) { const p = at[i - 1], q = at[i], L = Math.hypot(q.x - p.x, q.z - p.z); if(L > 90) continue; for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.47, 4.12]) { const end = (e) => new THREE.Vector3(e.x + Math.cos(e.yaw) * x, e.y + y, e.z - Math.sin(e.yaw) * x), A = end(p), B = end(q), hang = (v) => { const w = A.clone().lerp(B, v); w.y -= Math.sin(Math.PI * v) * 0.02 * L; return w }; for(let k = 0; k < 8; k++) wire.push(hang(k / 8), hang((k + 1) / 8)) } }
        const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), this.railway.wires); g.add(lines); this.scene.add(g); const m = eje((a + b) / 2); g.userData.at = { x: m.x, z: m.z, r: (b - a) / 2 }; return g
    }

    // ── lo que se ve cerca
    frame(u) { const ahead = this.state(u.k)[3], out = {}; return (d) => { const s = ahead ? u.a + d : u.b - d, h = 0.4, p = u.lado ? via(s - h, u.lado) : eje(s - h), q = u.lado ? via(s + h, u.lado) : eje(s + h), w = u.lado ? via(s, u.lado) : eje(s); let tx = q.x - p.x, tz = q.z - p.z; const l = Math.hypot(tx, tz) * (ahead ? 1 : -1); out.x = w.x; out.z = w.z; return { x: w.x, z: w.z, tx: tx / l, tz: tz / l } } }
    look(eye, dt)
    {
        const fresh = this.at === undefined; this.at = eye; let best = null, m = Infinity
        for(const u of this.units)
        {
            const d = Math.hypot(u.x - eye.x, u.z - eye.z), len = u.b - u.a; if(d > VISTA + 40) { if(u.laid) { this.via.lift(u.laid); u.laid = null; u.key = '' } continue } if(d > VISTA) continue
            let key = 'x', upto = null; if(!this.isOpen(u.k)) { const f = this.front(u.k), [a, b] = this.range(u.k), from = this.state(u.k)[3] ? u.a - a : b - u.b, q = (v) => clamp(Math.floor((v - from) / 1.2) * 1.2, 0, len); if(f.rail - from < len) { upto = { bed: q(f.bed), tie: q(f.tie), rail: q(f.rail) }; key = upto.bed > 0 ? [upto.bed, upto.tie, upto.rail].map(v => v.toFixed(1)).join() : '' } }
            if(key !== u.key && d < m) { m = d; best = { u, key, upto } }
        }
        if(best) { const { u, key, upto } = best, old = u.laid; u.laid = key ? this.via.lay(this.frame(u), u.b - u.a, { weeds: 0.3, upto, seed: Math.round(u.a * 7) + u.lado, y: u.lado < 0 ? -0.006 : 0, skip: u.lado < 0 && aparta((u.a + u.b) / 2) < LADO - 0.01 ? (d) => aparta(this.state(u.k)[3] ? u.a + d : u.b - d) < 1.25 : null }) : null; u.key = key; if(old) this.via.lift(old) }
        else if(this.stale?.length) { for(const u of this.stale) if(u.laid) this.via.lift(u.laid); this.stale = [] }
        if((this.tick = (this.tick ?? 9) + dt) < 0.5 && !fresh) return; this.tick = 0; const o = new THREE.Matrix4().makeScale(0, 0, 0)
        // estacas: se quitan por donde ya ha pasado la obra
        for(const p of this.poles) { const d = Math.hypot(p.x - eye.x, p.z - eye.z), full = [p.a, (p.a + p.b) / 2, p.b - 1].every(s => this.built(s)); p.mesh.visible = d < 190 && !full; if(p.mesh.visible) { p.keep ??= p.at.map((_, i) => { const w = new THREE.Matrix4(); p.mesh.getMatrixAt(i, w); return w }); let n = false; p.at.forEach((q, i) => { const gone = this.built(q[3]); if((p.gone ??= [])[i] !== gone) { p.gone[i] = gone; p.mesh.setMatrixAt(i, gone ? o : p.keep[i]); n = true } }); if(n) p.mesh.instanceMatrix.needsUpdate = true } }
        for(const b of this.trestles) b.g.visible = Math.hypot(b.x - eye.x, b.z - eye.z) < 420 && this.built(b.s, 9)
        for(const b of this.boards) b.g.visible = Math.hypot(b.x - eye.x, b.z - eye.z) < 130
        for(const d of this.dressed?.values() ?? []) { const q = d.wires.userData.at; d.wires.visible = Math.hypot(q.x - eye.x, q.z - eye.z) < q.r + 330 }
    }
    // ¿ha llegado ya la obra a este metro? early: tantos metros antes
    built(s, early = 0) { for(const t of TRAMOS) { const p = this.state(t.i); if(!p) continue; const [a, b] = this.range(t.i); if(s < a || s > b) continue; const u = p[3] ? s - a : b - s; if(u <= this.front(t.i).bed + early) return true } return false }
    // altura del balasto, o null
    heightAt(x, z, y = 0)
    {
        if(!this.units.length) return null; const i = Math.round(x / 4), j = Math.round(z / 4); let best = null, m = 60; for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) for(const s of this.grid.get((i + a) * 8192 + j + b) ?? []) { const p = TRAZA[s], d = (p.x - x) ** 2 + (p.z - z) ** 2; if(d < m) { m = d; best = s } }
        if(best === null || !this.built(best)) return null; const p = eje(best), lat = -(x - p.x) * p.tz + (z - p.z) * p.tx, o = aparta(best), d = Math.min(Math.abs(lat - o), Math.abs(lat + o)); if(d >= 2.35 && !(this.rivers.some(([a, b]) => best > a && best < b) && d < 2.6)) return null
        if(y < -0.75 && this.rivers.some(([a, b]) => best > a && best < b)) return null; return 0.12 * Math.min(1, Math.max(0, 2.35 - d) / 0.8)
    }

    // ── la cuadrilla y sus montones
    team(t, s) { const n = this.state(t.i)[1]; while(s.crew.length < n) { const [sexo, avatar, nombre] = GENTE[s.crew.length], body = new this.gente.Cuerpo(sexo), size = 0.96 + s.crew.length * 0.009; body.size = size; s.crew.push({ sitio: 'gran' + t.i, id: 'via' + t.i + s.crew.length, n: s.crew.length, nombre, sexo, avatar, body, size, dye: [0, 0, 0, 0], x: 0, y: 0, z: 0, yaw: 0, speed: 0, tool: null, d: 1e9, placed: false }) } s.crew.length = n; return s.crew }
    // punto a u metros de obra y l de lado de la vía 1, mirando hacia donde se diga (0: hacia delante)
    spot(t, u, l, turn = 0) { const [a, b] = this.range(t.i), ahead = this.state(t.i)[3], s = clamp(this.along(t.i, u), a, b), p = eje(s), w = l + aparta(s), k = ahead ? 1 : -1; return { x: p.x - p.tz * w, z: p.z + p.tx * w, rot: Math.atan2(p.tx * k, p.tz * k) + turn } }
    task(t, p)
    {
        const f = this.front(t.i), R = (a, b) => a + Math.random() * (b - a), to = (u, l, turn, o) => ({ ...this.spot(t, Math.max(0.5, u), l, turn), until: R(5, 9), ...o }), ahead = this.state(t.i)[3], side = (l) => Math.sign(l) * (ahead ? 1 : -1) * Math.PI / 2, rail = Math.max(f.rail, 1), tie = Math.max(f.tie, 1)
        if(p.n === 0) return to(f.bed - 9, 3.5, side(3.5), { clip: 'anotar', tool: 'libreta', until: 12 })
        if([1, 2, 8].includes(p.n)) { const l = (p.n === 2 ? -1 : 1) * 1.62; return f.rail > 1 ? to(rail - (p.n === 8 ? 5 : 0.8), l, side(l), { clip: p.n === 2 ? 'clavar2' : 'clavar', tool: 'martillo' }) : to(f.bed - 1.4, l * 0.5, 0, { clip: 'cavar', tool: 'pala' }) }
        if([4, 5].includes(p.n) && f.tie > 1) { p.loaded = !p.loaded; const q = p.loaded && this.sites.get(t.i)?.pile; return q ? { ...q, x: q.x + R(-0.6, 0.6), z: q.z + R(-0.6, 0.6), until: 1.6, clip: 'coger' } : to(tie, p.n === 4 ? 0.6 : -0.6, 0, { clip: 'coger', until: 2, carry: 'tablon' }) }
        if(p.n === 7) return to(f.bed - 5, R(-1, 1), 0, { clip: 'rastrillar', tool: 'rastrillo' })
        return to(f.bed - 0.6 - (p.n % 3) * 0.7, p.n % 2 ? 1.1 : -1.1, side(p.n % 2 ? -1 : 1) * 0.4, { clip: p.n % 2 ? 'cavar2' : 'cavar', tool: 'pala' })
    }
    // traviesas y carril apilados, balasto, un barril y el vagón de obra sobre la vía ya hecha
    heap()
    {
        const g = new THREE.Group(), k = new Mason(515), tie = stuff('beam'), iron = stuff('iron'), wood = stuff('drift'), rock = this.via.mat.stone, at = (x, z, fn) => { const q = new THREE.Group(); q.position.set(x, 0, z); g.add(q); fn(q); return q }
        const stack = (rows, y0) => { for(let r = 0; r < rows; r++) for(let i = 0; i < 6 - (r === rows - 1 ? 2 : 0); i++) k.box(tie, 0.25, 0.15, 2.6 + k.R(-0.04, 0.04), -0.78 + i * 0.31 + k.R(-0.015, 0.015), y0 + 0.08 + r * 0.16, k.R(-0.05, 0.05), { ry: k.R(-0.02, 0.02), shade: k.R(0.55, 0.85), bevel: 0.012 }) }
        g.userData.tie = at(0, 0, q => { for(const z of [-0.8, 0.8]) k.box(wood, 1.9, 0.12, 0.14, 0, 0.06, z); stack(5, 0.12); k.build(q, { distance: 0 }) })
        g.userData.rail = at(0, 0, q => { for(const z of [-2, 0, 2]) k.box(wood, 1.1, 0.12, 0.16, 0, 0.06, z); for(let i = 0; i < 7; i++) { const x = -0.45 + i * 0.15, y = i % 2 ? 0.2 : 0.19; k.box(iron, 0.115, 0.018, 6, x, y - 0.06, 0, { bevel: 0.003 }); k.box(iron, 0.018, 0.1, 6, x, y, 0, { bevel: 0.003 }); k.box(iron, 0.06, 0.03, 6, x, y + 0.055, 0, { bevel: 0.006 }) } k.build(q, { distance: 0 }) })
        g.userData.rock = at(0, 0, q => { const c = new THREE.ConeGeometry(1.35, 0.85, 26, 8), p = c.attributes.position, r = mulberry32(8); for(let i = 0; i < p.count; i++) { const n = 1 + (Math.sin(p.getX(i) * 9 + p.getZ(i) * 7) + Math.sin(p.getY(i) * 17)) * 0.05 + r() * 0.03; p.setXYZ(i, p.getX(i) * n, Math.max(-0.42, p.getY(i) * n - Math.hypot(p.getX(i), p.getZ(i)) * 0.04), p.getZ(i) * n) } c.translate(0, 0.38, 0); const u = c.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.62, p.getZ(i) * 0.62 + p.getY(i) * 0.5); c.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); c.computeVertexNormals(); const m = new THREE.Mesh(c, rock); m.castShadow = m.receiveShadow = true; q.add(m) })
        g.userData.cart = at(0, 0, q => { for(let i = 0; i < 16; i++) k.box(wood, 2.5, 0.06, 0.29, 0, 1.02, -2.33 + i * 0.31, { shade: k.R(0.7, 1.05), bevel: 0.008 }); for(const x of [-1.15, 1.15, -0.5, 0.5]) k.box(tie, 0.16, 0.24, 5, x, 0.87, 0); for(const z of [-2.45, 2.45]) k.box(tie, 2.5, 0.26, 0.16, 0, 0.87, z); for(const z of [-1.55, 1.55]) { k.log(iron, [-1.05, 0.68, z], [1.05, 0.68, z], 0.05, { taper: 1 }); for(const x of [-0.86, 0.86]) { k.log(iron, [x - 0.05, 0.68, z], [x + 0.05, 0.68, z], 0.38, { sides: 20, taper: 1 }); k.log(iron, [x - Math.sign(x) * 0.05, 0.68, z], [x - Math.sign(x) * 0.08, 0.68, z], 0.42, { sides: 20, taper: 1 }); k.box(iron, 0.09, 0.24, 0.3, x * 1.16, 0.74, z) } } for(const e of [-1, 1]) for(const x of [-0.8, 0.8]) k.log(iron, [x, 0.87, e * 2.5], [x, 0.87, e * 2.85], 0.05, { taper: 1 }); stack(3, 1.05); k.build(q, { distance: 0 }) })
        g.traverse(o => { if(o.isMesh) o.userData.managed = true }); return g
    }
    place(t, s, eye)
    {
        const f = this.front(t.i), u = Math.round(f.bed / 26) * 26, h = s.props; if(s.u !== u) { const p = this.spot(t, u, 0), far = Math.hypot(p.x - eye.x, p.z - eye.z); if(s.u === undefined || far > 45 || f.bed - s.u > 40) { s.u = u; const put = (o, d, l, turn = 0) => { const q = this.spot(t, u + d, l), y = sample(q.x, q.z); o.position.set(q.x, y, q.z); o.rotation.y = q.rot + turn; o.visible = y > -0.2 && y < 0.9; return q }; const q = h.userData; s.pile = put(q.tie, 2, 3.75); s.pile.rot += Math.PI / 2; const w = this.spot(t, u + 2, 2.35); Object.assign(s.pile, { x: w.x, z: w.z }); put(q.rail, -9, 3.6); put(q.rock, 11, -3.9) } }
        const c = h.userData.cart, r = f.rail - 9; c.visible = r > 3; if(c.visible) { const q = this.spot(t, r, 0); c.position.set(q.x, 0, q.z); c.rotation.y = q.rot }
    }
    update(dt, eye, seen, hour)
    {
        if(!this.ready) return; this.line.eye = eye; this.look(eye, dt)
        for(const t of this.works)
        {
            const p0 = this.spot(t, this.front(t.i).bed, 0), d = Math.hypot(p0.x - eye.x, p0.z - eye.z); let s = this.sites.get(t.i); if(d > 170) { if(s) { s.props.visible = false; for(const p of s.crew) p.placed = false } continue }
            if(!s) { this.sites.set(t.i, s = { crew: [], props: this.heap() }); this.group.add(s.props) } s.props.visible = true; this.place(t, s, eye); if(d > 110) continue
            const on = hour >= HORAS[0] && hour <= HORAS[1] && !t.short
            for(const p of this.team(t, s))
            {
                if(!on) { p.placed = false; p.goal = null; continue } if(!p.goal || p.rest <= 0) { p.goal = this.task(t, p); p.rest = p.goal.until; if(p.goal.carry) p.body.carry('coger', 22); else p.body.carry(null) }
                if(!p.placed) { p.x = p.goal.x; p.z = p.goal.z; p.yaw = p.goal.rot; p.placed = true }
                const g = p.goal, tool = g.carry ?? g.tool ?? null; if(caminar(p, g, g.clip, dt, tool)) { p.rest -= dt; if(g.carry && p.rest < 1.1) { g.carry = null; p.body.carry(null) } if(this.onBeat && tool === 'martillo') { p.beat = (p.beat ?? Math.random()) - dt; if(p.beat < 0) { p.beat = 0.95 + Math.random() * 0.5; const e = Math.hypot(p.x - eye.x, p.z - eye.z); if(e < 45) this.onBeat(e) } } }
                p.y = this.player.terrain(p.x, p.z, 0.8); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 80) seen.push(p)
            }
        }
    }
    // la obra que hay al lado, para arrimar el hombro
    workAt(p) { for(const t of this.works) { const q = this.spot(t, Math.max(1, this.front(t.i).rail), 0); if(Math.hypot(q.x - p.x, q.z - p.z) < 13) return t } return null }
    action(open)
    {
        const p = this.player.position; if(!this.ready || this.player.aboard) return null; const b = this.boards.find(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.8 && Math.abs(q.y - p.y) < 1.6)
        return b ? { label: 'Ver el Gran Ferrocarril', run: () => open.view({ kind: 'ferro' }) } : null
    }
}
