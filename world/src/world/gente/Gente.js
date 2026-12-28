import { sendasDelValle } from '../wild.js'
import * as THREE from 'three/webgpu'
import { Multitud } from './Multitud.js'
import { Cuerpo, loadClips, wrap } from './cuerpo.js'
import { Herramientas } from './herramientas.js'
import { Camino } from './Camino.js'
import { Obra } from './obra.js'
import { Rutas } from './Rutas.js'
import { COMARCAS, NUEVOS } from './vecinos.js'
import { siguiente } from './oficios.js'
import { buildShapes, trackSamples, mulberry32 } from '../shapes.js'
import { riverMargin } from '../river.js'
import { SOLARES, LINES } from '../../config.js'

// La gente del mundo: cada vecino tiene su casa, su oficio y su horario. Trabaja, come, charla con los demás, se sienta, pasea, se va a
// dormir; te mira al pasar, te saluda si te conoce y se para a hablar contigo. Solo se mueven de verdad los de la comarca en la que estás.
const TOOL = { cavar: 'azada', cavar2: 'pala', rastrillar: 'rastrillo', clavar: 'martillo', clavar2: 'martillo', pintar: 'brocha', picar: 'cuchillo', serrar: 'sierra' }
const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)], ease = (dt, k) => 1 - Math.exp(-dt * k)
const SEE = 72, LIVE = 60
const OBREROS = [['m', 'Construction_Male_02', 'Eladio'], ['m', 'Wood_Male_01', 'Froilán'], ['m', 'Construction_Male_06', 'Celedonio'], ['f', 'Female_Adult_04', 'Tomasa'], ['m', 'Construction_Male_03', 'Bonifacio'], ['m', 'Gardener_Male_01', 'Crispín'], ['m', 'Construction_Male_04', 'Hilario'], ['f', 'Female_Adult_07', 'Dorotea'], ['m', 'Male_Adult_13', 'Policarpo'], ['m', 'Male_Adult_05', 'Venancio'], ['f', 'Female_Adult_04', 'Leocadia'], ['m', 'Delivery_Male_01', 'Rufo']]

export class Gente
{
    constructor({ scene, colliders, player, interiors, train, vapour, lamps = [] })
    {
        Object.assign(this, { scene, colliders, player, interiors, train, allLamps: lamps }); this.crowd = new Multitud(scene); this.tools = new Herramientas(scene); this.Cuerpo = Cuerpo
        this.obra = new Obra({ scene, colliders, vapour, interiors }); this.people = []; this.areas = []; this.hour = 12; this.clock = 0; this.most = 34; this.bubbles = []; this.talking = null; this.friend = () => 0
        this.obra.onDone = (i) => { this.settle(); this.onHouse?.(SOLARES[i], NUEVOS[i]) }
    }

    async load()
    {
        await loadClips(); const shapes = buildShapes(sendasDelValle()), rails = trackSamples(1)
        for(const c of COMARCAS)
        {
            const a = { ...c, people: [], groups: c.plaza.map(q => ({ ...q, who: [], next: 0, speaker: null })), dist: 1e9 }
            const main = c.id === 'pueblo'; a.nav = new Camino({ ...c.box, hub: c.plaza[0] }, { colliders: this.colliders, shapes, rails, ground: (x, z) => this.player.terrain(x, z, main ? 1.45 : 0.6) })
            a.sights = [...c.plaza, ...LINES.flatMap(l => l.halts).filter(h => !h.main && !h.city && Math.hypot(h.x - c.plaza[0].x, h.z - c.plaza[0].z) < 30).map(h => ({ x: h.x, z: h.z })), ...(main ? [{ x: 0, z: -14 }, { x: -20, z: 24 }, { x: 34, z: 73 }, { x: 80, z: 73 }, { x: 24, z: 60 }, { x: 20, z: 14 }, { x: -24, z: -6 }] : [])]
            a.lamps = this.allLamps.filter(l => l.x > c.box.x0 && l.x < c.box.x1 && l.z > c.box.z0 && l.z < c.box.z1 && (l.y ?? 0) < 4)
            for(const d of c.gente) this.born(a, d); this.areas.push(a)
        }
        this.settle(); this.props(); this.roads = new Rutas({ colliders: this.colliders, ground: (x, z) => this.player.terrain(x, z, 60) }); this.ready = true
    }
    // en la pantalla de carga: los del pueblo, ya vestidos
    async prepara()
    {
        const want = [...new Set(this.areas[0].people.map(p => p.avatar))].slice(0, 12), C = this.crowd; C.prisa = true
        for(let i = 0; i < 400; i++) { let left = 0; for(const n of want) if(!C.model(n) && C.sets.get(n).state !== 'failed') left++; if(!left) break; await new Promise(r => setTimeout(r, 25)) }
        C.prisa = false
    }
    // ¿está montado lo que rodea al jugador?
    asentada() { return !this.ready || !this.crowd.loading && !this.areas.some(a => a.dist < LIVE && !a.nav.ready) }
    born(area, d)
    {
        const rand = mulberry32([...d.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7)), seed = rand(), body = new Cuerpo(d.sexo), p = { ...d, area, seed, body, size: 0.965 + rand() * 0.07, pace: 0.9 + rand() * 0.25, yaw: rand() * 6.28, x: 0, y: 0, z: 0, speed: 0, path: null, task: null, wait: 0, until: 0, inside: false, awake: false, greet: 0, glance: 0 }
        body.size = p.size; p.door = this.doorOf(d.casa); p.x = p.door.x; p.z = p.door.z; area.people.push(p); this.people.push(p); return p
    }
    doorOf(k)
    {
        const propia = this.obra.own.get(k); if(propia) { const w = propia.world(propia.P.door.x, propia.P.m.D / 2 + 0.05); return { ...w, rot: propia.lot.rot } }
        if(typeof k === 'string') { const i = +k.slice(5), l = SOLARES[i], s = this.obra.site(i), w = s.world(s.P.door.x, 2.75); return { ...w, rot: l.rot } }
        const h = this.interiors.houses[k]; return h ? { x: h.door.x, z: h.door.z, rot: h.e.rot } : { x: 0, z: 0, rot: 0 }
    }
    // los que estrenan casa
    settle() { for(let i = 0; i < this.obra.index; i++) { const d = NUEVOS[i]; if(d && !this.people.some(p => p.id === d.id) && this.areas.length) { const l = SOLARES[i], area = this.areas.find(a => l.x > a.box.x0 && l.x < a.box.x1 && l.z > a.box.z0 && l.z < a.box.z1) ?? this.areas[0]; this.born(area, d) } } }

    // lo que un vecino puede preguntar sobre su comarca
    helper(p)
    {
        const g = this.view ??= {}, a = p.area; g.box = a.box; g.hour = this.hour; g.storm = this.shut; g.sights = a.sights; g.lamps = a.lamps.length ? a.lamps : a.sights; g.obra = this.obraDe?.(a) ?? this.obra; g.music = this.people.find(q => q.music && q.area === a && !q.path) ?? null
        g.door = (k) => this.doorOf(k); g.rincones = a.rincones ??= this.interiors.houses.filter(h => h.door.x > a.box.x0 && h.door.x < a.box.x1 && h.door.z > a.box.z0 && h.door.z < a.box.z1).flatMap(h => [[4.5, -5], [5, 5]].map(([d, s]) => ({ x: h.door.x + Math.sin(h.e.rot) * d + Math.cos(h.e.rot) * s, z: h.door.z + Math.cos(h.e.rot) * d - Math.sin(h.e.rot) * s }))).filter(q => a.nav.reach(q.x, q.z))
        g.seat = (q) => { const l = this.colliders.seats.filter(s => s.y < 1.6 && !s.taken && Math.hypot(s.x - q.x, s.z - q.z) < 60 && a.nav.reach(s.x + Math.sin(s.rot) * (s.ahead ?? 0.5), s.z + Math.cos(s.rot) * (s.ahead ?? 0.5)) && !this.interiors.houses.some(h => Math.hypot(h.e.x - s.x, h.e.z - s.z) < 3.6)), s = l.length ? pick(l) : null; if(!s) return null; const d = s.ahead ?? 0.5; return Object.assign(s, { stand: { x: s.x + Math.sin(s.rot) * d, z: s.z + Math.cos(s.rot) * d } }) }
        g.circle = (q) => { const hablan = a.groups.reduce((n, c) => n + c.who.length, 0); if(hablan > 3 + a.people.length * 0.14) return null; const l = a.groups.filter(c => c.who.length < 3 && !c.who.includes(q)); if(!l.length) return null; const busy = l.filter(c => c.who.length), c = busy.length && Math.random() < 0.6 ? pick(busy) : pick(l), t = [0, 1, 2].find(i => !c.who.some(w => w.slot === i)), ang = t * 2.1 + c.x, r = 0.78; q.slot = t; c.who.push(q); return { group: c, at: { x: c.x + Math.sin(ang) * r, z: c.z + Math.cos(ang) * r }, rot: ang + Math.PI } }
        g.shores = () => this.shores(a)
        return g
    }
    // un obrero contratado, el número i de su cuadrilla
    obrero(i, sitio) { const [sexo, avatar, nombre] = OBREROS[i % OBREROS.length], body = new Cuerpo(sexo), size = 0.96 + (i * 7 % 9) * 0.009; body.size = size; return { sitio, id: sitio + i, n: i, nombre, sexo, avatar, body, size, dye: [0, 0, 0, 0], x: 0, y: 0, z: 0, yaw: 0, speed: 0, tool: null, d: 1e9, placed: false } }
    // sitios de la orilla desde los que pescar
    shores(a)
    {
        if(a.shore) return a.shore; const out = [], b = a.box; for(let x = b.x0 + 2; x < b.x1 - 2; x += 3) for(let z = b.z0 + 2; z < b.z1 - 2; z += 3) { const m = riverMargin(x, z); if(m > 0.6 && m < 2.4 && a.nav.reach(x, z)) { let best = null, low = m; for(let k = 0; k < 12; k++) { const r = k * Math.PI / 6, q = riverMargin(x + Math.sin(r) * 2.2, z + Math.cos(r) * 2.2); if(q < low - 1.2) { low = q; best = r } } if(best !== null) out.push({ x, z, rot: best }) } }
        return a.shore = out
    }

    drop(p) { const t = p.task; if(t?.talk) { const w = t.talk.who, i = w.indexOf(p); if(i >= 0) w.splice(i, 1); if(t.talk.speaker === p) t.talk.speaker = null } if(t?.seat) t.seat.taken = false; p.music = false; p.task = null; p.tool = null; p.sit = null; p.body.carry(null); p.hang = null }
    think(p)
    {
        this.drop(p); const t = p.task = this.viajes?.leaving(p) ?? siguiente(p, this.helper(p)); if(t.tool === 'auto') t.tool = TOOL[t.clip]; if(t.seat) t.seat.taken = true
        if(t.fix) { const o = (this.obraDe?.(p.area) ?? this.obra).active; if(o) t.rot = Math.atan2(o.x - t.x, o.z - t.z) }
        const w = t.walk ?? {}; if(w.carry) { p.body.carry('coger', 22); p.tool = w.carry } else if(w.hang) p.tool = w.hang; else if(w.tool) p.tool = w.tool; else if(t.tool && /azada|pala|rastrillo|horca|escoba|caña|hacha/.test(t.tool)) p.tool = t.tool
        p.path = null; p.asked = true; p.phase = 'walk'; p.stuck = 0; p.late = 0
    }
    arrive(p)
    {
        const t = p.task; if(t.viaje) return this.viajes.depart(p); p.phase = 'do'; p.path = null; p.until = t.time; p.body.carry(null); p.tool = t.tool ?? null; p.clipAt = 0; p.k = 0; if(t.seat) p.sit = t.seat; p.music = !!t.music
        if(t.in) { p.until = t.time }
    }

    update(dt, player)
    {
        if(!this.ready) return; this.clock += dt; const w = this.weather?.storm ?? 0, shut = this.shut ? w > 0.35 : w > 0.6; if(shut && !this.shut) for(const p of this.people) if(p.awake && !p.inside && !p.follow) p.hurry = 0.5 + p.seed * 7; this.shut = shut; const eye = player.position, work = this.hour > 7 && this.hour < 19 ? 1 : 0.12; this.obra.update(dt, work)
        this.crowd.begin(); this.tools.begin(); this.near = null; let nearest = 3, asked = 0, building = false; const seen = []
        for(const a of this.areas)
        {
            const b = a.box, dx = Math.max(b.x0 - eye.x, 0, eye.x - b.x1), dz = Math.max(b.z0 - eye.z, 0, eye.z - b.z1); a.dist = Math.hypot(dx, dz)
            if(a.dist > LIVE) { if(a.on) { a.on = false; for(const p of a.people) { p.awake = false; this.drop(p) } } continue }
            if(!a.nav.ready) { if(building) continue; building = true; if(!a.nav.build(this.prisa ? 25 : a.dist < 5 ? 3 : 1.5)) continue } if(a.built !== this.obra.changed) { if(a.built !== undefined || this.obra.changed) { const n = a.nav; n.row = 0; n.ready = false; a.built = this.obra.changed; continue } a.built = this.obra.changed }
            a.on = true; for(const c of a.groups) this.chat(c, dt)
            for(const p of [...a.people])
            {
                p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(!p.awake) this.wake(p); if(p.area !== a) continue // acaba de salir de viaje
                if(p.phase === 'walk' && !p.path && p.asked && asked < 1) { asked++; this.route(p) }
                this.live(p, dt, eye, player); if(!p.inside && p.d < SEE && p.area === a) seen.push(p)
            }
        }
        for(const p of [...this.figurantes ?? []]) { p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 190) this.mueve(p, dt); if(p.d < SEE && !p.fuera) seen.push(p) }
        for(const p of this.guests ?? []) { p.d = Math.hypot(p.x - eye.x, p.z - eye.z); this.live(p, dt, eye, player); seen.push(p) }
        this.viajes?.update(dt, eye, seen); this.hired?.update(dt, eye, seen, this.hour); this.walkers = seen.filter(p => p.speed > 0.08 && !p.sit && !p.trip?.at)
        seen.sort((q, w) => q.d - w.d); const cam = player.camera; let fx = 0, fz = 0; if(cam) { const e = cam.matrixWorld.elements; fx = -e[8]; fz = -e[10] }
        seen.slice(0, this.most).forEach((p, i) =>
        {
            const model = this.crowd.model(p.avatar); if(!model) return; p.body.model = model; p.shown = true
            const hidden = cam && p.d > 9 && (p.x - cam.position.x) * fx + (p.z - cam.position.z) * fz < -1; if(hidden) { p.lag = (p.lag ?? 0) + dt; return }
            // de lejos se mueven a la mitad de fotogramas
            p.lag = (p.lag ?? 0) + dt; if(p.d < 24 || (this.beat = (this.beat ?? 0) + 1) % 2) { p.body.want[0] = p.body.want[1] = p.tool ? 1 : p.speed > 0.2 ? 0.38 : p.body.name?.startsWith('salud') || p.body.top ? 0.06 : 0.26; p.body.update(Math.min(p.lag, 0.12), p.speed); p.lag = 0 }
            const y = p.sit ? p.sit.y + 0.1 - (p.body.pose[89] * model.P[1]) * p.size : p.y; p.body.piso = p.sit ? (p.y - y) / p.size : undefined; this.crowd.add(p.avatar, p.body, p.x, y, p.z, p.yaw, p.size, p.dye, p.d)
            if(p.tool && p.d < 45) for(const t of p.tool.split('+')) this.tools.add(t, p.body, p.x, y, p.z, p.yaw, p.size)
            if(p.d < nearest && !p.sleeping && !p.sitio && (!p.figurante || p.habla)) { const front = Math.sin(player.heading) * (p.x - eye.x) + Math.cos(player.heading) * (p.z - eye.z); if(front > -0.3 || p.d < 1.2) { nearest = p.d; this.near = p } }
        })
        this.crowd.end(); this.tools.end()
    }

    // al llegar tú, cada cual ya está en lo suyo
    wake(p)
    {
        p.awake = true; p.inside = false; this.think(p); const t = p.task, far = Math.hypot(t.x - this.player.position.x, t.z - this.player.position.z) > 16 || !p.shown
        if(t.in) { p.inside = true; p.x = p.door.x; p.z = p.door.z; p.phase = 'do'; p.until = t.dentro ? t.dentro * Math.random() : 20; return }
        if(far) { const n = p.area.nav, k = n.snap(t.x, t.z), q = t.seat || t.direct || k < 0 ? t : n.free(t.x, t.z) ? t : n.at(k); p.x = q.x; p.z = q.z; p.y = this.floor(p); if(t.rot !== undefined) p.yaw = t.rot; this.arrive(p); p.until *= Math.random() }
    }
    floor(p) { const n = p.area.nav, h = n.height(p.x, p.z) ?? 0; return Math.max(h, this.colliders.support(p.x, p.z, Math.max(h, p.y) + 0.42, 0)) }
    route(p)
    {
        p.asked = false; const t = p.task, n = p.area.nav; if(t.direct && Math.hypot(t.x - p.x, t.z - p.z) < 6) { p.path = [{ x: t.x, z: t.z }]; return }
        const way = n.find(p.x, p.z, t.x, t.z); p.path = way?.length ? way : [{ x: t.x, z: t.z }]; if(!way || !way.whole) p.lost = true; else p.lost = false
        if(way?.whole) p.path.push({ x: t.x, z: t.z }); if(p.lost && way?.length) { const e = way[way.length - 1]; if(Math.hypot(e.x - t.x, e.z - t.z) > 3) { p.phase = 'do'; p.until = 0.5; p.task.time = 0.5 } }
    }

    live(p, dt, eye, player)
    {
        const b = p.body, t = p.task, toYou = Math.atan2(eye.x - p.x, eye.z - p.z), turn = wrap(toYou - p.yaw), d = p.d
        p.greet = Math.max(0, p.greet - dt); if(p.inside) { if(this.talking === p) this.onLeave?.(p); p.until -= dt; if(p.until <= 0) { p.until = 6; const h = this.hour, late = h > 21.6 || h < 6.4 + p.seed; if(!this.shut && (!late || p.oficio === 'farolero')) { p.inside = false; p.x = p.door.x + Math.sin(p.door.rot) * 0.6; p.z = p.door.z + Math.cos(p.door.rot) * 0.6; p.yaw = p.door.rot; p.y = this.floor(p); this.think(p) } } return }

        // ── hablando contigo
        if(this.talking === p) { p.speed += (0 - p.speed) * ease(dt, 8); if(!p.sit && Math.abs(turn) > 0.08) p.yaw += turn * ease(dt, 4); if(!p.sit) { if(b.done || !/hablar|reir|asentir|negar|hombros|saludar|aplaudir|celebrar|pensar|escuchar|cara|mirar/.test(b.name ?? '')) b.play('escuchar', { fade: 0.4 }) } b.look.want = this.face(p, eye, 1.62); return }
        if(p.follow) return this.accompany(p, dt, eye, player, toYou)
        // se echa encima la ventisca: cada cual deja lo que hace y corre a casa
        if(p.hurry > 0 && (p.hurry -= dt) <= 0 && this.shut) this.think(p)

        // ── te ve pasar: la cabeza te sigue un rato, y si te conoce, saluda
        const calm = Math.abs(turn) < 1.9 && d < 6.5; if(calm && p.glance > -3) { p.glance -= dt; b.look.want = p.glance > 0 ? this.face(p, eye, 1.62) : null } else { b.look.want = null; if(d > 9) p.glance = 2.5 + p.seed * 3 }
        const f = this.friend(p.id); if(p.greet <= 0 && d < 5.5 && Math.abs(turn) < 1.3 && f >= 10 && !p.sit) { p.greet = 90 + Math.random() * 60; if(!p.tool || p.phase === 'walk') b.gesture(pick(['saludar', 'saludar2'])); this.say(p, this.hello?.(p) ?? '¡Hola!', 3) }

        if(p.phase === 'walk')
        {
            if(!p.path) { p.speed += (0 - p.speed) * ease(dt, 6); if(!b.clip) b.play('quieto'); this.ground(p, dt); return }
            const q = p.path[0], dx = q.x - p.x, dz = q.z - p.z, r = Math.hypot(dx, dz), last = p.path.length === 1
            if(r < (last ? 0.12 : 0.45)) { p.path.shift(); if(!p.path.length) { p.speed *= 0.5; this.arrive(p) } return }
            let aim = Math.atan2(dx, dz), pace = (this.shut ? 2.5 : t.slow ? 0.95 : 1.28) * p.pace * (b.hold ? 0.88 : 1); if(last && r < 1) pace *= Math.max(0.35, r)
            // se aparta de la gente y de ti
            for(const o of p.area.people) if(o !== p && !o.inside) { const ox = o.x - p.x, oz = o.z - p.z, od = Math.hypot(ox, oz); if(od < 1.5 && od > 0.01 && !(last && r < 1.6)) { const w = wrap(Math.atan2(ox, oz) - aim); if(Math.abs(w) < 1) { aim -= (w >= 0 ? 1 : -1) * (1.5 - od) * 0.8; if(od < 0.7) pace *= 0.45 } } }
            if(d < 1.7 && Math.abs(eye.y - p.y) < 1.5) { const w = wrap(toYou - aim); if(Math.abs(w) < 1.1) { aim -= (w >= 0 ? 1 : -1) * (1.7 - d) * 1.1; if(d < 0.75) pace = 0 } }
            this.walk(p, dt, aim, pace, t.slow && p.seed > 0.5 ? 'pasear' : p.seed > 0.75 && p.sexo === 'm' ? 'andar2' : 'andar')
            // atascado: salta al siguiente punto o cambia de idea
            p.late += dt; const gone = Math.hypot(p.x - (p.ox ?? p.x), p.z - (p.oz ?? p.z)); p.check = (p.check ?? 0) + dt; if(p.check > 1.4) { p.check = 0; if(gone < 0.25 && pace > 0.3) { p.stuck++; if(p.stuck > 1) { p.stuck = 0; if(d > 22) { p.x = q.x; p.z = q.z } else this.think(p) } } else p.stuck = 0; p.ox = p.x; p.oz = p.z }
            return
        }

        // ── en su tarea
        p.speed += (0 - p.speed) * ease(dt, 9); p.until -= dt; const face = t.face ? Math.atan2(t.face.x - p.x, t.face.z - p.z) : t.rot; if(p.sit) { const s = p.sit, k = ease(dt, 5); p.x += (s.x - p.x) * k; p.z += (s.z - p.z) * k; p.yaw += wrap(s.rot - p.yaw) * k } else if(face !== undefined) { const w = wrap(face - p.yaw); p.yaw += Math.sign(w) * Math.min(Math.abs(w), dt * 2.8) }
        if(t.in && p.until <= 0) { p.inside = true; p.until = t.dentro ?? 8; this.drop(p); p.task = t; return }
        if(!t.talk)
        {
            p.clipAt -= dt; const list = t.clips
            if(list) { if(p.clipAt <= 0) { const c = list[p.k++ % list.length]; b.play(c, { fade: 0.5, again: true }); p.clipAt = b.clip.loop ? R(5, 11) : b.clip.time - 0.35 } } else if(b.name !== t.clip) b.play(t.clip, { fade: 0.45, rate: 0.92 + p.seed * 0.16 })
            else if(b.done) p.until = Math.min(p.until, 0)
            // a ratos para, se seca el sudor o mira alrededor
            if(t.sweat && p.until < t.time * 0.4 && !p.rested && Math.random() < t.sweat * dt) { p.rested = true; t.clips = ['cara', 'estirarse', 'mirar']; p.clipAt = 0; p.tool = null; p.until = 4 }
        }
        if(p.until <= 0) { p.rested = false; this.think(p) }
        if(!p.sit) this.ground(p, dt)
    }
    face(p, eye, h) { return { yaw: wrap(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw), pitch: Math.atan2(p.y + p.size * (p.sit ? 1.2 : 1.6) - (eye.y + h), Math.max(0.6, p.d)) } }
    ground(p, dt) { const y = this.floor(p); p.y += (y - p.y) * ease(dt, 12) }
    walk(p, dt, aim, pace, clip)
    {
        const w = wrap(aim - p.yaw); if(Math.abs(w) > 0.7) pace *= Math.max(0.12, 1 - Math.abs(w) * 0.55); p.yaw += Math.max(-3.4 * dt, Math.min(3.4 * dt, w * ease(dt, 7))); p.speed += Math.max(-3 * dt, Math.min(2.2 * dt, pace - p.speed))
        p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt; const at = { x: p.x, z: p.z }; this.colliders.resolve(at, 0.24, p.y); p.x = at.x; p.z = at.z; this.ground(p, dt); p.body.play(p.speed < 0.12 ? 'quieto' : p.speed > 2.1 ? 'correr' : clip, { fade: 0.3 })
    }

    // corrillo: uno habla, los demás escuchan, asienten y se ríen
    chat(c, dt)
    {
        const here = c.who.filter(p => p.phase === 'do' && p.task?.talk === c && this.talking !== p); c.next -= dt
        if(here.length < 2) { for(const p of here) if(p.body.name !== 'esperar') p.body.play('esperar', { fade: 0.5 }); c.speaker = null; return }
        // si pasas cerca, se oye de qué hablan: una conversación por turnos
        if(c.play && !c.pair.every(p => here.includes(p))) c.play = null
        if(c.next <= 0 && here.some(p => p.d < 15) && this.script && (c.play || Math.random() < 0.75))
        {
            if(!c.play) { const a = pick(here), b = pick(here.filter(p => p !== a)); c.pair = [a, b]; c.play = this.script(a, b); c.turn = 0 }
            const text = c.play.shift(), who = c.pair[c.turn++ % 2], long = 1.5 + text.length * 0.055; c.speaker = who; this.say(who, text, long); who.body.play(/^(Ah|No|Ya)/.test(text) ? 'hombros' : pick(['hablar', 'hablar2', 'hablar3', 'hablar4']), { fade: 0.35 }); for(const p of here) if(p !== who) p.body.play(c.play.length ? 'escuchar' : pick(['reir', 'asentir', 'reir2']), { fade: 0.4, again: true })
            c.next = long + 0.25; if(!c.play.length) { c.play = null; c.next += R(5, 12) }
        }
        else if(c.next <= 0 || !here.includes(c.speaker)) { const l = here.filter(p => p !== c.speaker); c.speaker = pick(l); c.next = R(3.5, 8); c.speaker.body.play(pick(['hablar', 'hablar2', 'hablar3', 'hablar4']), { fade: 0.4 }); for(const p of here) if(p !== c.speaker) p.body.play(pick(['escuchar', 'escuchar', 'asentir', 'reir', 'negar', 'asentir2']), { fade: 0.4, again: true }) }
        for(const p of here) { if(p !== c.speaker && p.body.done) p.body.play('escuchar'); const q = p === c.speaker ? here.find(o => o !== p) : c.speaker; if(!p.body.look.want || p.d > 6.5) p.body.look.want = { yaw: wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.yaw), pitch: 0 } }
    }

    // ── contigo de paseo
    invite(p) { this.viajes?.leave(p); this.drop(p); p.follow = { t: 0, side: Math.random() < 0.5 ? 1 : -1 }; const a = p.area, i = a.people.indexOf(p); if(i >= 0) a.people.splice(i, 1); (this.guests ??= []).push(p) }
    release(p) { p.follow = null; if(p.trip) p.trip = null; this.guests = (this.guests ?? []).filter(q => q !== p); p.area.people.push(p); p.awake = p.area.on ?? false; if(p.awake) this.think(p) }
    accompany(p, dt, eye, player, toYou)
    {
        const f = p.follow, b = p.body; f.t += dt; const side = f.side * 0.95, h = player.heading, gx = eye.x + Math.cos(h) * side - Math.sin(h) * 0.35, gz = eye.z - Math.sin(h) * side - Math.cos(h) * 0.35, dx = gx - p.x, dz = gz - p.z, r = Math.hypot(dx, dz)
        if(player.riding || player.aboard || p.d > 60 || Math.abs(eye.y - p.y) > 9) { this.say(p, 'Yo me quedo por aquí. ¡Hasta luego!', 4); this.onPart?.(p); return this.release(p) }
        // donde cubre no se mete: espera en la orilla, y si te alejas mucho se despide
        const afloat = (x, z) => { const w = player.water(x, z); return w !== null && player.groundAt(x, z, p.y + 0.3) < w - 0.9 }, was = { x: p.x, z: p.z }
        if(p.d > 26 && !player.swimming) { p.x = eye.x - Math.sin(h) * 5; p.z = eye.z - Math.cos(h) * 5; p.y = player.groundAt(p.x, p.z, eye.y) }
        const pace = p.d < 1.5 && player.speed < 0.3 ? 0 : r < 0.5 ? player.speed : Math.min(5.6, player.speed + (r - 0.4) * 1.1)
        if(pace < 0.15 && player.speed < 0.3) { p.speed += (0 - p.speed) * ease(dt, 7); const w = wrap(toYou - p.yaw); if(Math.abs(w) > 0.5) p.yaw += w * ease(dt, 2.5); if(b.done || !/quieto|mirar|cara|pensar/.test(b.name)) b.play(pick(['quieto', 'mirar', 'quieto2', 'pensar']), { fade: 0.5 }); b.look.want = this.face(p, eye, 1.62) }
        else { b.look.want = Math.sin(f.t * 0.35) > 0.4 ? this.face(p, eye, 1.62) : null; const w = wrap(Math.atan2(dx, dz) - p.yaw); p.yaw += Math.max(-4.5 * dt, Math.min(4.5 * dt, w * ease(dt, 9))); p.speed += Math.max(-6 * dt, Math.min(4.5 * dt, pace - p.speed)); p.x += Math.sin(p.yaw) * p.speed * dt; p.z += Math.cos(p.yaw) * p.speed * dt; const at = { x: p.x, z: p.z }; this.colliders.resolve(at, 0.24, p.y); p.x = at.x; p.z = at.z; b.play(p.speed < 0.15 ? 'quieto' : p.speed > 2 ? 'correr' : 'andar', { fade: 0.3 }) }
        if(afloat(p.x, p.z) && !afloat(was.x, was.z)) { p.x = was.x; p.z = was.z; p.speed = 0 }
        const y = player.groundAt(p.x, p.z, p.y + 0.3); p.y += (y - p.y) * ease(dt, 12); f.word = (f.word ?? 14) - dt; if(f.word < 0) { f.word = R(22, 40); this.say(p, this.stroll?.(p) ?? 'Qué bien se está.', 4.5) }
    }

    say(p, text, secs = 3) { this.bubbles = this.bubbles.filter(b => b.p !== p); this.bubbles.push({ p, text, left: secs }); if(this.bubbles.length > 4) this.bubbles.shift() }
    get wheels() { return this.viajes?.wheels ?? [] }
    // ruido de cada oficio, para el sonido: el golpe cae en un momento fijo de la animación
    get sounds() { return this.people.filter(p => p.shown && !p.inside && p.phase === 'do' && p.d < 40 && p.tool) }

    // mesa de la panadera y tajo de los leñadores
    props()
    {
        const wood = new THREE.MeshStandardNodeMaterial({ color: '#8f6a42', roughness: 0.85 }), pale = new THREE.MeshStandardNodeMaterial({ color: '#c79a63', roughness: 0.9 }), dough = new THREE.MeshStandardNodeMaterial({ color: '#efe2c4', roughness: 0.8 })
        const put = (g, m, x, y, z, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(0, ry, rz); o.castShadow = o.receiveShadow = true; this.scene.add(o); return o }, h = this.doorOf(5), at = (d, s) => ({ x: h.x + Math.sin(h.rot) * d + Math.cos(h.rot) * s, z: h.z + Math.cos(h.rot) * d - Math.sin(h.rot) * s })
        const t = at(2.05, 3.1); if(Math.hypot(h.x, h.z) > 1) { put(new THREE.BoxGeometry(1.5, 0.05, 0.62), pale, t.x, 1.0, t.z, h.rot); for(const a of [-0.65, 0.65]) for(const b of [-0.22, 0.22]) { const q = at(2.05 + b, 3.1 + a); put(new THREE.BoxGeometry(0.07, 0.86, 0.07), wood, q.x, 0.56, q.z, h.rot) } for(const [a, b, s] of [[0, 0, 0.13], [-0.45, 0.05, 0.09], [-0.5, -0.12, 0.09], [0.48, 0, 0.1], [0.55, 0.14, 0.08]]) { const q = at(2.05 + b, 3.1 + a), o = put(new THREE.SphereGeometry(s, 14, 10), dough, q.x, 1.04 + s * 0.25, q.z); o.scale.y = 0.6 } this.colliders.boxes.push({ ...t, hw: 0.75, hd: 0.31, rot: h.rot, top: 1.03 }) }
        for(const p of this.people) if(p.oficio === 'lenador') { siguiente.call(null, p, { ...this.helper(p), hour: 10 }); const b = p.block; if(!b) continue; const g = this.player.terrain(b.x, b.z, 0.6), f = (d, s) => ({ x: b.x + Math.sin(b.rot) * d + Math.cos(b.rot) * s, z: b.z + Math.cos(b.rot) * d - Math.sin(b.rot) * s }), c = f(0.85, 0); put(new THREE.CylinderGeometry(0.3, 0.34, 0.5, 14), wood, c.x, g + 0.25, c.z); put(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 8, 1, false, 0, Math.PI), pale, c.x, g + 0.65, c.z, 0.4); this.colliders.circles.push({ x: c.x, z: c.z, r: 0.32, top: g + 0.5 }); for(let i = 0; i < 9; i++) { const q = f(0.6 + (i % 3) * 0.5, 1.1 + (i * 7 % 4) * 0.22); put(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 7, 1, false, 0, Math.PI), pale, q.x, g + 0.06, q.z, i * 1.3, Math.PI / 2) } }
    }
}
