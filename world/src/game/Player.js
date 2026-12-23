import * as THREE from 'three/webgpu'
import { Character } from './Character.js'
import { wildGround, open, tunnelOf, BORE } from '../world/wild.js'
import { border } from '../world/bounds.js'
import { coastZ, JETTY } from '../world/coast.js'
import { PEAK, peakHeight, peakDistance, walkable, nearestPath, PATH_HALF } from '../world/terrain.js'
import { avenueHeight } from '../world/avenue.js'
import { riverGround } from '../world/river.js'

// Velocidades en m/s. Andando recto y a cielo abierto el paso se va aligerando hasta un trote.
const STROLL = 1.75, JOG = 3.3, RUN = 6, INDOORS = 1.55
const GRAVITY = 17, LIFT = 13.5, CUT = 27          // caída, subida con el salto mantenido y al soltarlo
const JUMP = 4.9
const RADIUS = 0.3, NARROW = 0.2
const STEP = 0.5                                   // escalón que se sube andando
const CLIMB_WALL = 7                               // hasta esta altura se trepa una pared con agarres
const SEAT = 0.475                                 // cadera del que está sentado sobre la cota del asiento

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt))

export class Player
{
    constructor({ scene, colliders, model })
    {
        this.colliders = colliders
        this.character = new Character(model)
        scene.add(this.character.group)

        this.position = this.character.group.position
        this.velocity = new THREE.Vector3()
        this.heading = Math.PI // mira hacia -Z al empezar
        this.turnRate = 0
        this.grounded = true
        this.coyote = 0; this.jumpBuffer = 0; this.windup = -1
        this.speed = 0
        this.steady = 0         // cuánto lleva andando recto
        this.action = null      // salto de valla, trepada, voltereta…
        this.seat = null        // asiento ocupado
        this.wall = null        // pared que está escalando
        this.fallFrom = 0; this.air = 0
        this.stamina = 1
        this.character.group.rotation.y = this.heading
    }

    get riding() { return !!this.seat }
    get busy() { return !!(this.action || this.wall || this.seat) }

    teleport(x, z, heading = Math.PI, y = 0)
    {
        this.action = this.seat = this.wall = null
        this.position.set(x, this.groundAt(x, z, y + 0.6), z)
        this.velocity.set(0, 0, 0)
        this.heading = heading
        this.character.group.rotation.y = heading
        this.speed = 0; this.grounded = true
    }

    // en primera persona el cuerpo mira a donde mira la cámara
    face(yaw) { if(this.busy) return; this.heading = yaw; this.character.group.rotation.y = yaw }

    // el suelo que se mueve (un vagón) lleva consigo al que va encima: giro `yaw` alrededor de (ax, az) y traslado
    carry(move, yaw)
    {
        move(this.position); this.heading += yaw; this.character.group.rotation.y = this.heading
        const c = Math.cos(yaw), s = Math.sin(yaw), { x, z } = this.velocity; this.velocity.x = x * c + z * s; this.velocity.z = -x * s + z * c
        if(this.action) { for(const p of [this.action.from, this.action.to, this.action.grip]) if(p) move(p); this.action.yaw += yaw }
    }

    // suelo sin contar los obstáculos: casas, tren, faro, calle, monte, puentes y cauce del río
    terrain(x, z, y = this.position.y)
    {
        const home = this.interiors?.floorAt(x, z, y) ?? this.train?.floorAt(x, z, y) ?? this.lighthouse?.floorAt(x, z, y) ?? this.railway?.floorAt(x, z, y)
        if(home != null) return home
        const wild = wildGround(x, z, y); if(wild != null) return wild + (wild > 0.021 ? this.snow?.footing(x, z, wild) ?? 0 : 0)
        const high = Math.max(avenueHeight(x, z), peakHeight(x, z))
        // sobre la nieve apretada se pisa algo más alto que el suelo
        if(high > 0) return high + (this.snow?.footing(x, z, high) ?? 0)
        if(this.onJetty(x, z)) return 0.34
        return this.river?.deck(x, z) ?? riverGround(x, z) + (this.snow?.footing(x, z, 0) ?? 0)
    }
    onJetty(x, z) { return Math.abs(x - JETTY.x) < JETTY.hw - 0.05 && z > coastZ(JETTY.x) - 4 && z < coastZ(JETTY.x) - 4 + JETTY.length }

    // altura a la que se queda uno de pie en ese punto, viniendo de la altura y
    groundAt(x, z, y = this.position.y, reach = this.grounded ? STEP : 0.16)
    {
        return Math.max(this.terrain(x, z, y), this.colliders.support(x, z, y + reach))
    }

    // ── obstáculo que hay delante: distancia, altura, fondo y lo que hay detrás
    probe(dx, dz, reach)
    {
        const { x, y, z } = this.position, C = this.colliders, S = 0.07
        for(let d = 0.12; d < reach; d += S)
        {
            const px = x + dx * d, pz = z + dz * d, top = Math.max(C.column(px, pz), this.terrain(px, pz, y + 2.2))
            if(top < y + 0.44) continue
            if(top === Infinity) return { dist: d, top }
            // la cresta y el fondo
            let crest = top, depth = 0, at = d
            for(let k = d; k < d + 2.6; k += S)
            {
                const h = Math.max(C.column(x + dx * k, z + dz * k), this.terrain(x + dx * k, z + dz * k, y + 2.2))
                if(h === Infinity) { depth = k - d; return { dist: d, top: crest, depth, at, blocked: true } }
                if(h > crest + 0.04 && k < d + 1.1) { crest = h; at = k }
                if(h < crest - 0.32 && k > at) { depth = k - d; return { dist: d, top: crest, depth, at, beyond: h, exit: k } }
            }
            return { dist: d, top: crest, depth: 2.6, at }
        }
        return null
    }

    // sitio libre para quedarse de pie
    clear(x, z, y)
    {
        const p = { x, z }
        this.colliders.resolve(p, 0.2, y, 0.2)
        return Math.hypot(p.x - x, p.z - z) < 0.12 && (border(x, z) < -11 || open(x, z))
    }

    // sitio donde quedarse encima de algo, apartándose un poco si al lado hay algo más alto
    settle(x, z, y)
    {
        const p = { x, z }
        for(let k = 0; k < 3; k++) this.colliders.resolve(p, 0.2, y, 0.3)
        if(Math.hypot(p.x - x, p.z - z) > 0.6 || (border(p.x, p.z) > -11 && !open(p.x, p.z))) return null
        const top = Math.max(this.colliders.support(p.x, p.z, y + 0.3), this.terrain(p.x, p.z, y + 0.3))
        return top > y - 0.4 ? { ...p, y: top } : null
    }

    // ── decide si lo de delante se salta, se sube o se escala; devuelve true si empieza algo
    parkour(dx, dz, { running = false, auto = false } = {})
    {
        if(this.aboard) return false
        const reach = 0.95 + this.speed * 0.17, o = this.probe(dx, dz, reach)
        if(!o || o.top === Infinity) return false
        const { x, y, z } = this.position, high = o.top - y, yaw = Math.atan2(dx, dz)
        const point = (d) => ({ x: x + dx * d, z: z + dz * d })
        // valla o murete estrecho: se pasa por encima apoyando la mano
        if(high <= 1.4 && o.exit !== undefined && o.depth < 0.95)
        {
            const land = point(o.exit + 0.42), ground = Math.max(this.terrain(land.x, land.z, y), this.colliders.support(land.x, land.z, y + 0.3))
            if(this.clear(land.x, land.z, ground) && ground > y - 2.4 && !this.forbidden(land.x, land.z))
            {
                const D = o.exit + 0.42, speed = Math.max(3.1, this.speed)
                const mid = o.dist + o.depth / 2, grip = point(mid)
                this.action = { kind: 'vault', t: 0, time: clamp(D / speed, 0.46, 0.78), from: { x, y, z }, to: { ...land, y: Math.max(ground, y - 0.9) }, yaw, s: mid / D, top: o.top, grip: { x: grip.x + dz * 0.26, y: o.top + 0.05, z: grip.z - dx * 0.26 }, out: speed, side: 0 }
                return this.begin()
            }
        }
        if(auto && !(high < 0.8 && running)) return false
        // encima de algo bajo: un cajón, una paca, una roca
        const stand = point(Math.max(o.at, o.dist + Math.min(0.34, o.depth / 2))), room = o.depth > 0.2
        if(high <= 1.25 && room)
        {
            const top = Math.max(this.colliders.support(stand.x, stand.z, o.top + 0.3), this.terrain(stand.x, stand.z, o.top + 0.3))
            const spot = top > y + 0.3 ? this.settle(stand.x, stand.z, top) : null
            if(spot)
            {
                const g = point(o.dist + 0.06)
                this.action = { kind: 'hop', t: 0, time: 0.42 + high * 0.14, from: { x, y, z }, to: spot, yaw, s: 0.62, top: o.top, grip: { x: g.x + dz * 0.24, y: o.top + 0.04, z: g.z - dx * 0.24 }, out: Math.min(this.speed, 2.6) }
                return this.begin()
            }
        }
        if(auto) return false
        // más alto que la cintura: se agarra al borde y se aúpa; más alto que los brazos, se trepa
        if(high <= 2.5 && room && this.pull(dx, dz, o, yaw)) return true
        if(high < 1.3) return false
        if(high <= CLIMB_WALL && o.dist < 1.1) { this.wall = { yaw, t: 0, stuck: 0 }; this.grounded = false; this.velocity.set(0, 0, 0); this.sound?.('grab'); return true }
        return false
    }

    begin() { this.velocity.set(0, 0, 0); this.grounded = false; this.windup = -1; this.sound?.('hop'); return true }

    // agarrarse al borde y auparse
    pull(dx, dz, o, yaw)
    {
        const { x, y, z } = this.position, at = (d) => ({ x: x + dx * d, z: z + dz * d }), stand = at(o.dist + Math.min(0.45, Math.max(0.2, o.depth * 0.5)))
        const top = Math.max(this.colliders.support(stand.x, stand.z, o.top + 0.5), this.terrain(stand.x, stand.z, o.top + 0.5))
        const spot = top < y + 0.5 ? null : this.settle(stand.x, stand.z, top)
        if(!spot) return false
        const edge = at(o.dist - 0.4), g = at(o.dist + 0.05), rise = Math.max(0, o.top - 0.8 - y)
        this.action = { kind: 'mantle', t: 0, time: 1.5 + rise * 0.12, hang: 0.26 + rise * 0.1, from: { x, y, z }, edge: { ...edge }, to: spot, yaw, top: o.top, grip: { x: g.x, y: o.top + 0.03, z: g.z }, out: 0 }
        return this.begin()
    }

    // orilla del mar, borde del mapa y lago hondo: ahí no se aterriza
    forbidden(x, z) { return (this.lighthouse?.floorAt(x, z, 1) == null && z > coastZ(x) - 0.4 && !this.onJetty(x, z)) || (border(x, z) > -11.5 && !open(x, z)) || (this.river?.deck(x, z) == null && riverGround(x, z) < -1.75) }

    // acciones con guion: trayectoria calculada, animación acompasada y manos en su sitio
    act(dt, state)
    {
        const a = this.action, p = this.position
        a.t += dt
        const u = clamp(a.t / a.time, 0, 1)
        this.heading += angleDelta(this.heading, a.yaw) * Math.min(1, dt * 14)
        if(a.kind === 'vault' || a.kind === 'hop')
        {
            // parábola que pasa justo por encima del obstáculo con las piernas recogidas
            const base = lerp(a.from.y, a.to.y, a.s), H = Math.max(0.12, (a.top - (a.kind === 'hop' ? -0.06 : 0.3) - base) / (4 * a.s * (1 - a.s)))
            p.x = lerp(a.from.x, a.to.x, u); p.z = lerp(a.from.z, a.to.z, u); p.y = lerp(a.from.y, a.to.y, u) + H * 4 * u * (1 - u)
            state.pose = { name: 'vault', time: lerp(0.06, a.kind === 'hop' ? 0.36 : 0.34, u), fade: 18 }
            const w = smooth(a.s - 0.42, a.s - 0.08, u) * (1 - smooth(a.s + 0.05, a.s + 0.3, u))
            state.hands = [w > 0.01 ? { at: a.grip, w } : null, null]
            if(u >= 1) this.finish(a, a.kind === 'hop' ? 2.2 : 3.2)
        }
        else if(a.kind === 'mantle')
        {
            const hung = a.hang, k = clamp((a.t - hung) / (a.time - hung), 0, 1)
            const low = a.top - 0.82
            if(a.t < hung)
            {
                // salto al borde: el cuerpo sube hasta que las manos llegan
                const s = a.t / hung, e = 1 - (1 - s) * (1 - s)
                p.x = lerp(a.from.x, a.edge.x, e); p.z = lerp(a.from.z, a.edge.z, e); p.y = lerp(a.from.y, Math.max(low, a.from.y), e)
                state.pose = { name: 'climb', time: 0.33, fade: 14 }
            }
            else
            {
                const time = 1.18 * Math.min(1, k / 0.72)
                // altura del cuerpo para que las palmas sigan en el borde mientras se estiran los brazos
                const lift = [[0, 0.8], [0.3, 0.84], [0.55, 0.72], [0.8, 0.55], [1.0, 0.36], [1.18, 0]], i = lift.findIndex(q => q[0] >= time), [t1, h1] = lift[Math.max(1, i)], [t0, h0] = lift[Math.max(1, i) - 1]
                const y = lerp(a.top, a.to.y, k) - lerp(h0, h1, clamp((time - t0) / (t1 - t0), 0, 1))
                p.y = Math.max(y, a.from.y); const s = smooth(0.22, 0.86, k)
                p.x = lerp(a.edge.x, a.to.x, s); p.z = lerp(a.edge.z, a.to.z, s)
                state.pose = k < 0.72 ? { name: 'mantle', time, fade: 12 } : { name: 'jump', time: lerp(0.16, 0.02, (k - 0.72) / 0.28), fade: 7 }
            }
            const w = (1 - smooth(0.3, 0.5, k)) * smooth(0, hung, a.t), c = Math.cos(a.yaw), n = Math.sin(a.yaw)
            if(w > 0.01) state.hands = [1, -1].map(s => ({ at: { x: a.grip.x + c * 0.27 * s, y: a.grip.y, z: a.grip.z - n * 0.27 * s }, w }))
            if(k >= 1) this.finish(a, 0.6)
        }
        else if(a.kind === 'roll')
        {
            state.pose = { name: 'roll', time: lerp(0.12, 1.42, u), fade: 16 }
            const v = lerp(a.out, a.out * 0.75, u)
            this.velocity.x = Math.sin(a.yaw) * v; this.velocity.z = Math.cos(a.yaw) * v
            this.walk(dt); if(u >= 1 || !this.grounded) { this.action = null; this.character.speed = v }
        }
        else if(a.kind === 'sit' || a.kind === 'rise')
        {
            const e = u * u * (3 - 2 * u); p.set(lerp(a.from.x, a.to.x, e), lerp(a.from.y, a.to.y, e), lerp(a.from.z, a.to.z, e))
            if(a.kind === 'sit') { state.pose = { name: 'sit', time: 0, fade: 7 }; state.sitting = u > 0.55 }
            if(u >= 1) { this.action = null; if(a.kind === 'sit') { this.seat = a.seat; this.seated = 0 } else { this.grounded = true; this.seat = null } }
        }
        this.speed = Math.hypot(this.velocity.x, this.velocity.z)
    }

    finish(a, impact)
    {
        this.action = null
        this.position.set(a.to.x, a.to.y, a.to.z); this.velocity.set(Math.sin(a.yaw) * a.out * 0.9, 0, Math.cos(a.yaw) * a.out * 0.9)
        this.grounded = this.position.y - this.groundAt(a.to.x, a.to.z) < 0.12; this.fallFrom = this.position.y; this.air = 0
        this.speed = a.out * 0.9; this.character.speed = this.speed
        if(this.grounded) { this.character.land(impact); this.onLand?.(impact, this.position) }
    }

    // ── trepar por una roca o un muro
    climb(dt, input, wish, state)
    {
        const w = this.wall, p = this.position, C = this.colliders
        w.t += dt
        const height = (x, z) => Math.max(C.column(x, z), this.terrain(x, z, p.y + 0.6))
        // dónde está la pared a la altura del pecho, y a los lados para seguir su curva
        const face = (side, level) => { const c = Math.cos(w.yaw), n = Math.sin(w.yaw), x = p.x + c * side, z = p.z - n * side; for(let d = -0.1; d < 1.35; d += 0.05) if(height(x + n * d, z + c * d) > p.y + level) return d; return null }
        const mid = face(0, 1.0)
        const dx = Math.sin(w.yaw), dz = Math.cos(w.yaw)
        const up = wish.mag > 0.1 ? wish.x * dx + wish.z * dz : 0, side = wish.mag > 0.1 ? wish.x * dz - wish.z * dx : 0
        if(input.jump && w.t > 0.25)
        {
            // se suelta y salta hacia atrás
            this.wall = null; this.velocity.set(-dx * 2.4, 3.2, -dz * 2.4); this.fallFrom = p.y; this.air = 0; this.sound?.('hop'); return
        }
        if(mid === null)
        {
            // se acaba la pared: arriba está el borde
            const o = this.probe(dx, dz, 1.2)
            this.wall = null
            if(o && o.top < Infinity && o.top - p.y < 2.4 && this.pull(dx, dz, o, w.yaw)) { this.action.hang = 0.12; return }
            this.velocity.set(0, 0, 0); this.fallFrom = p.y; this.air = 0
            return
        }
        const l = face(-0.28, 1.0), r = face(0.28, 1.0)
        if(l !== null && r !== null) w.yaw += clamp(Math.atan2(r - l, 0.56), -0.6, 0.6) * -1 * Math.min(1, dt * 5)
        const speed = 1.05 * (input.run ? 1.35 : 1), rise = (up > 0.2 ? speed : up < -0.2 ? -speed : 0) * (w.t < 0.25 ? 0.4 : 1), slide = Math.abs(side) > 0.35 ? side * 0.7 : 0
        p.y += rise * dt
        const c = Math.cos(w.yaw), n = Math.sin(w.yaw)
        if(slide) { const q = { x: p.x + c * slide * dt * 1.0, z: p.z - n * slide * dt }; const keep = face(Math.sign(slide) * 0.35, 1.0); if(keep !== null) { p.x = q.x; p.z = q.z } }
        const want = mid - 0.37; p.x += Math.sin(w.yaw) * clamp(want, -0.3, 0.3) * Math.min(1, dt * 12); p.z += Math.cos(w.yaw) * clamp(want, -0.3, 0.3) * Math.min(1, dt * 12)
        const floor = this.terrain(p.x, p.z, p.y)
        if(p.y <= floor + 0.02 && rise <= 0) { p.y = floor; if(rise < 0 || w.t > 6 && !rise) { this.wall = null; this.grounded = true; this.velocity.set(0, 0, 0); return } }
        // al llegar las manos al borde, se aúpa
        const o = this.probe(Math.sin(w.yaw), Math.cos(w.yaw), 1.1)
        if(o && o.top - p.y < 1.45 && up > 0 && w.t > 0.2 && this.pull(Math.sin(w.yaw), Math.cos(w.yaw), o, w.yaw)) { this.wall = null; this.action.hang = 0.1; return }
        w.phase = (w.phase ?? 0.33) + (Math.abs(rise) * 1.25 * Math.sign(rise || 1) + Math.abs(slide) * 0.9) * dt
        const D = this.character.clips.climb?.duration ?? 2.4; w.phase = ((w.phase % D) + D) % D
        if(Math.abs(rise) + Math.abs(slide) > 0.1) { w.stuck += dt; if(w.stuck > 0.55) { w.stuck = 0; this.sound?.('grab') } }
        state.pose = { name: 'climb', time: w.phase, fade: 11 }
        this.heading += angleDelta(this.heading, w.yaw) * Math.min(1, dt * 12)
        this.speed = 0; this.grounded = false; this.velocity.set(0, 0, 0)
    }

    // ── sentarse
    seatNear()
    {
        if(this.busy || !this.grounded) return null
        const p = this.position, list = [...(this.train?.seats?.(p) ?? []), ...this.colliders.seats]
        let best = null, bd = 1.25
        for(const s of list)
        {
            if(Math.abs(s.x - p.x) > 2 || Math.abs(s.z - p.z) > 2) continue
            const d = Math.hypot(s.x - p.x, s.z - p.z); if(d < bd && Math.abs(s.y - 0.45 - p.y) < 0.7) { bd = d; best = s }
        }
        return best
    }
    interact()
    {
        if(this.seat) { this.stand(); return true }
        const seat = this.seatNear(); if(!seat) return false
        this.velocity.set(0, 0, 0)
        this.action = { kind: 'sit', t: 0, time: 0.6, from: { ...this.position }, to: { x: seat.x, y: seat.y - SEAT, z: seat.z }, yaw: seat.rot, seat }
        this.sound?.('sit'); return true
    }
    stand()
    {
        const s = this.seat, p = this.position, yaw = s.rot, ahead = s.ahead ?? 0.5
        // de pie delante del asiento, o al pasillo
        const to = s.exit ? { ...s.exit } : { x: s.x + Math.sin(yaw) * ahead, z: s.z + Math.cos(yaw) * ahead }
        this.seat = null
        const y = this.terrain(to.x, to.z, s.y); if(!s.exit) { const q = { ...to }; this.colliders.resolve(q, 0.2, y); if(Math.hypot(q.x - to.x, q.z - to.z) < 0.7) { to.x = q.x; to.z = q.z } }
        this.action = { kind: 'rise', t: 0, time: 0.42, from: { x: p.x, y: p.y, z: p.z }, to: { ...to, y }, yaw: this.heading }
    }

    // ── cada fotograma
    // input: { x: derecha(+), y: adelante(+), run, jump, hold } ; camYaw: ángulo orbital de la cámara
    update(dt, input, camYaw, camPitch = 0.2)
    {
        const wx = -Math.sin(camYaw) * input.y + Math.cos(camYaw) * input.x, wz = -Math.cos(camYaw) * input.y - Math.sin(camYaw) * input.x
        const mag = Math.min(1, Math.hypot(wx, wz)), wish = mag > 0.001 ? { x: wx / Math.hypot(wx, wz), z: wz / Math.hypot(wx, wz), mag } : { x: 0, z: 0, mag: 0 }
        const state = { speed: 0, grounded: true, turnRate: 0, pose: null, hands: null, sitting: false, floor: null, slope: 0, accel: 0 }
        this.aboard = this.train?.aboard(this.position) ?? false
        const before = this.speed

        if(this.seat)
        {
            const s = this.train?.follow?.(this.seat) ?? this.seat
            this.seated += dt
            this.position.set(s.x, s.y - SEAT, s.z); this.heading = s.rot; this.velocity.set(0, 0, 0); this.speed = 0; this.grounded = true
            const look = this.character.clips.sit_look, turn = this.seated % 22
            state.pose = look && turn > 13 ? { name: 'sit_look', time: Math.min(look.duration - 0.02, turn - 13), fade: 3 } : { name: 'sit', time: this.seated % (this.character.clips.sit?.duration ?? 8), fade: 5 }
            state.sitting = true
            if((mag > 0.3 && this.seated > 0.5) || input.jump) this.stand()
        }
        else if(this.action) this.act(dt, state)
        else if(this.wall) this.climb(dt, input, wish, state)
        else this.move(dt, input, wish, state)

        this.character.group.rotation.y = this.heading
        state.speed = this.speed; state.turnRate = this.turnRate; state.grounded = this.grounded || !!this.action
        state.accel = this.grounded && !this.action ? (this.rate = damp(this.rate ?? 0, clamp((this.speed - before) / Math.max(dt, 1e-3), -14, 12), 9, dt)) : 0
        if(state.sitting || (this.grounded && !this.action))
        {
            const y = this.position.y, base = state.sitting ? (this.seat?.y ?? this.position.y + SEAT) - 0.05 : y
            state.floor = (x, z) => Math.max(this.terrain(x, z, base), this.colliders.support(x, z, state.sitting ? base - 0.2 : y + 0.45, 0.02))
        }
        // la cabeza acompaña a la cámara
        state.lookYaw = angleDelta(this.heading, camYaw + Math.PI); state.lookPitch = camPitch - 0.22; state.lookFree = this.action || this.wall ? 0 : 1
        this.character.update(dt, state)
    }

    move(dt, input, wish, state)
    {
        const p = this.position, v = this.velocity, mag = wish.mag
        const inside = this.interiors?.current || this.aboard || this.lighthouse?.inside(p) || this.train?.station.room
        const now = Math.hypot(v.x, v.z)

        // ritmo: el paso se aligera andando recto; con Mayúsculas se corre
        const straight = now > 0.6 && mag > 0.6 ? (v.x * wish.x + v.z * wish.z) / now : 0
        this.steady = straight > 0.9 && this.grounded ? Math.min(3.4, this.steady + dt) : Math.max(0, this.steady - dt * 3)
        const pace = inside ? (input.run ? 2.9 : INDOORS) : input.run ? RUN : lerp(STROLL, JOG, smooth(1.1, 3.1, this.steady))
        // cuesta arriba cuesta más, cuesta abajo se va más ligero; el matorral y el agua frenan
        let slope = 0
        if(this.grounded && now > 0.3) { const e = 0.45, a = this.groundAt(p.x + v.x / now * e, p.z + v.z / now * e); slope = clamp((a - p.y) / e, -0.7, 0.9) }
        this.slope = damp(this.slope ?? 0, slope, 8, dt); state.slope = this.slope
        const brush = this.colliders.brush(p.x, p.z), depth = Math.max(0, (this.river?.wading?.(p) ?? 0))
        this.brushing = brush && now > 0.5
        // la nieve honda frena, y contra la ventisca se avanza peor que a favor
        const snow = this.snow, push = snow?.gust() ?? { x: 0, z: 0 }
        const max = pace * (this.load ?? 1) * mag * (1 - clamp(this.slope, -0.3, 0.55) * 0.75) * (brush ? 0.55 : 1) * (1 - clamp(depth - 0.15, 0, 1.2) * 0.45) * (this.windup > 0 ? 0.8 : 1)
            * (snow && this.grounded ? snow.drag(p.x, p.z, p.y) : 1) * (1 - Math.max(-0.12, -(wish.x * push.x + wish.z * push.z)) * 0.42)

        // inercia: acelerar, frenar y girar llevan su tiempo; en el aire apenas se corrige
        if(this.stun > 0) this.stun -= dt
        const tx = wish.x * max + (mag > 0 ? push.x * 0.3 : 0), tz = wish.z * max + (mag > 0 ? push.z * 0.3 : 0), ex = tx - v.x, ez = tz - v.z, el = Math.hypot(ex, ez)
        const back = now > 1 && mag > 0 && straight < -0.2
        const grip = !this.grounded ? (mag > 0 ? 5.5 : 0.6) : this.stun > 0 ? 9 : mag === 0 ? 11 + now * 1.2 : back ? 17 : now < max ? lerp(11, 6.5, clamp(now / RUN, 0, 1)) + (1 - Math.abs(straight)) * 9 : 9
        const k = el > 0 ? Math.min(1, grip * dt / el) : 0
        v.x += ex * k; v.z += ez * k

        // salto: un gesto de impulso, y más alto cuanto más se mantiene la tecla
        this.coyote = this.grounded ? 0.12 : this.coyote - dt
        this.jumpBuffer = input.jump ? 0.16 : this.jumpBuffer - dt
        const dirX = mag > 0 ? wish.x : Math.sin(this.heading), dirZ = mag > 0 ? wish.z : Math.cos(this.heading)
        if(this.jumpBuffer > 0 && this.coyote > 0 && this.windup < 0)
        {
            this.jumpBuffer = 0
            if(this.grounded && this.parkour(dirX, dirZ, { running: now > 3.8 })) { state.pose = null; return }
            this.windup = now > 2.4 ? 0.045 : 0.1
        }
        if(this.windup >= 0)
        {
            this.windup -= dt; state.pose = now > 2.4 ? null : { name: 'jump', time: 0.2, fade: 20 }
            if(this.windup < 0)
            {
                v.y = JUMP + Math.min(0.55, now * 0.1); this.long = now > 2.4; this.grounded = false; this.coyote = 0; this.windup = -1; this.held = true; this.fallFrom = p.y; this.air = 0; this.rose = v.y
                this.sound?.('jump')
            }
        }
        // agarrarse en pleno salto a lo que no se ha podido superar
        if(!this.grounded && this.air > 0.12 && mag > 0.4 && (input.jump || v.y < 1.2) && !this.aboard)
        {
            const o = this.probe(dirX, dirZ, 0.75)
            if(o && o.top < Infinity && o.top - p.y > 0.5 && o.top - p.y < 1.7 && o.depth > 0.2 && this.pull(dirX, dirZ, o, Math.atan2(dirX, dirZ))) { this.action.hang = 0.14; return }
        }
        // corriendo hacia una valla se salta sola
        if(this.grounded && now > (input.run ? 2.6 : 4.4) && straight > 0.8 && !inside && this.parkour(wish.x, wish.z, { running: true, auto: true })) return

        if(!this.grounded)
        {
            this.held &&= !!input.hold && v.y > 0
            v.y = Math.max(-26, v.y - (v.y > 0 ? (this.held ? LIFT : CUT) : GRAVITY) * dt); this.air += dt
        }

        this.walk(dt)
        if(snow && this.grounded) state.wade = snow.at(p.x, p.z, p.y) * (1 - snow.trodden(p.x, p.z) * 0.5)
        state.brace = push.x * Math.sin(this.heading) + push.z * Math.cos(this.heading)

        // postura en el aire
        if(!this.grounded && this.windup < 0)
        {
            const high = p.y - this.groundAt(p.x, p.z), jump = this.air < 1.1 && this.rose > 0
            const u = v.y > 0 ? 0.5 * (1 - v.y / (this.rose || JUMP)) : 0.5 + 0.5 * (1 - clamp(high / 0.75, 0, 1))
            if(this.long && jump) state.pose = { name: 'leap', time: u < 0.5 ? lerp(0.07, 0.21, u * 2) : lerp(0.21, 0.34, u * 2 - 1), fade: 16 }
            else if(jump) state.pose = { name: 'jump', time: u < 0.5 ? lerp(0.4, 0.62, u * 2) : lerp(0.62, 1.03, u * 2 - 1), fade: 18 }
            else if(this.air > 0.16) state.pose = { name: 'jump', time: 0.75 + Math.sin(this.air * 7) * 0.16, fade: 6 }
        }

        // empujar con las dos manos, o llevar algo en ellas
        if(this.holding) state.hands = this.holding
        else if(this.pushing && this.grounded && mag > 0.3 && this.pushing.high > 0.5)
        {
            const o = this.pushing, dx = o.x - p.x, dz = o.z - p.z, l = Math.hypot(dx, dz) || 1, at = Math.max(0.24, l - o.r)
            state.hands = [1, -1].map(s => ({ at: { x: p.x + dx / l * at + dz / l * 0.17 * s, y: o.y, z: p.z + dz / l * at - dx / l * 0.17 * s }, w: 1 })); state.slope = Math.max(state.slope, 0.8)
        }

        // orientación suave hacia la dirección de movimiento: a más velocidad, giro más abierto
        this.speed = Math.hypot(v.x, v.z)
        let turn = 0
        if(this.speed > 0.2 && this.grounded || this.speed > 1.5)
        {
            const diff = angleDelta(this.heading, Math.atan2(v.x, v.z))
            turn = Math.sign(diff) * Math.min(Math.abs(diff), dt * (this.grounded ? lerp(10, 7.5, clamp(this.speed / RUN, 0, 1)) : 2.5)); this.heading += turn
        }
        else if(mag > 0.1 && this.grounded) { const diff = angleDelta(this.heading, Math.atan2(wish.x, wish.z)); turn = Math.sign(diff) * Math.min(Math.abs(diff), dt * 9); this.heading += turn }
        this.turnRate = damp(this.turnRate, turn / Math.max(dt, 1e-4), 10, dt)
    }

    // las paredes de los túneles, por dentro y (junto a las bocas) por fuera
    bore(p, from, radius)
    {
        const t = tunnelOf(p.x, p.z, p.y); if(!t) return
        const room = BORE.half - radius, inside = Math.abs(from.x - t.x) <= room + 0.3
        if(inside) p.x = clamp(p.x, t.x - room, t.x + room); else { p.x = from.x; p.z = from.z }
    }

    // desplazamiento, choques, bordes del mapa y suelo
    walk(dt)
    {
        const p = this.position, v = this.velocity, from = { x: p.x, z: p.z }, tight = this.aboard || !!this.lighthouse?.inside(p), radius = tight ? NARROW : RADIUS
        p.x += v.x * dt; p.z += v.z * dt; p.y += v.y * dt
        const tried = { x: p.x, z: p.z }
        const feet = p.y, step = this.grounded ? STEP - 0.04 : 0.14
        if(!this.aboard) for(let k = 0; k < 2; k++) this.colliders.resolve(p, radius, feet, step)
        if(!this.aboard) this.bore(p, from, radius)
        this.train?.confine(p, radius, this.aboard, feet); this.lighthouse?.confine(p, radius)

        const free = this.aboard || this.lighthouse?.floorAt(p.x, p.z, p.y) != null
        if(!free)
        {
            // al pie de los montes se resbala de vuelta al valle
            const out = border(p.x, p.z) + 12, roam = open(p.x, p.z)
            // por los montes y al otro lado se anda libremente hasta sus propios límites
            if(!roam && open(from.x, from.z) && out > 0) { if(open(from.x, p.z)) p.x = from.x; else if(open(p.x, from.z)) p.z = from.z; else { p.x = from.x; p.z = from.z } }
            else if(!roam && out > 0 && peakDistance(p.x, p.z) >= PEAK.radius)
            {
                const e = 0.5, gx = border(p.x + e, p.z) - border(p.x - e, p.z), gz = border(p.x, p.z + e) - border(p.x, p.z - e), l = Math.hypot(gx, gz) || 1
                p.x -= gx / l * out; p.z -= gz / l * out
            }
            // en el lago se entra hasta la cintura; más adentro no
            if(this.river?.deck(p.x, p.z) == null && riverGround(p.x, p.z) < -1.75)
            {
                if(riverGround(from.x, p.z) >= -1.75) p.x = from.x
                else if(riverGround(p.x, from.z) >= -1.75) p.z = from.z
                else { p.x = from.x; p.z = from.z }
            }
            // no se entra en el mar, salvo por el muelle
            const jetty = Math.abs(p.x - JETTY.x) < JETTY.hw - 0.2 && p.z > coastZ(JETTY.x) - 4
            const edge = jetty ? coastZ(JETTY.x) - 4 + JETTY.length - 0.1 : coastZ(p.x) - 0.6
            if(p.z > edge) { p.z = from.z > edge + 1 ? Math.max(edge, from.z) : edge; if(from.z > edge + 1) p.x = from.x }
            // en el monte solo se anda por la senda y la cumbre: fuera de ellas se resbala de vuelta
            if(!walkable(p.x, p.z))
            {
                const near = nearestPath(p.x, p.z), d = peakDistance(p.x, p.z), to = near && near.off < 5 ? clamp(d, near.r - PATH_HALF, near.r + PATH_HALF) : PEAK.radius - 2
                p.x = PEAK.x + (p.x - PEAK.x) * to / d; p.z = PEAK.z + (p.z - PEAK.z) * to / d
            }
        }

        // un escalón más alto que la rodilla no se sube andando; por una roca empinada tampoco: se prueba a deslizar por un lado
        const steep = (x, z, dx, dz) => { if(z > -165 || p.y > feet + 0.4) return false; const h = wildGround(x + dx * 0.9, z + dz * 0.9, feet); return h != null && h - feet > 1.02 }
        const wall = (x, z) => { const h = Math.max(this.terrain(x, z, feet), this.colliders.support(x, z, feet + 1.6, 0.02)); return h - feet > (this.grounded ? STEP : 0.2) }
        const lead = (x, z) => { const dx = x - from.x, dz = z - from.z, l = Math.hypot(dx, dz); return l < 1e-5 ? false : wall(x, z) || steep(x, z, dx / l, dz / l) || (this.grounded && wall(x + dx / l * 0.2, z + dz / l * 0.2)) }
        if(lead(p.x, p.z))
        {
            if(!lead(p.x, from.z)) p.z = from.z
            else if(!lead(from.x, p.z)) p.x = from.x
            else { p.x = from.x; p.z = from.z }
        }
        // lo que se ha frenado contra un obstáculo se pierde de verdad
        if(dt > 0)
        {
            const gx = (p.x - from.x) / dt, gz = (p.z - from.z) / dt, want = Math.hypot(v.x, v.z), got = want > 0 ? (gx * v.x + gz * v.z) / want : 0
            if(want > 0.3 && Math.hypot(p.x - tried.x, p.z - tried.z) > 0.004 && got < want) { const s = Math.max(0.12, got / want); v.x = lerp(v.x, gx, 0.7) * Math.max(s, 0.5); v.z = lerp(v.z, gz, 0.7) * Math.max(s, 0.5) }
        }

        // suelo: el llano, las tablas del muelle, la ladera o lo que se esté pisando (cuesta abajo, los pies no se despegan)
        const floor = this.groundAt(p.x, p.z), above = p.y - floor
        if(above <= 0 || (this.grounded && v.y <= 0 && above < 0.5))
        {
            if(!this.grounded) this.touch(-v.y)
            // los peldaños se suben con suavidad
            p.y = this.grounded && above < 0 && above > -0.55 ? Math.min(floor, p.y + Math.max(1.6, Math.hypot(v.x, v.z) * 1.5) * dt * (1 - above)) : above > 0.02 && this.grounded ? Math.max(floor, p.y - Math.max(2, Math.hypot(v.x, v.z) * 1.8) * dt) : floor
            v.y = Math.max(0, v.y); this.grounded = true; this.fallFrom = p.y; this.air = 0; this.rose = 0
        }
        else if(above > 0.05) { if(this.grounded) { this.rose = 0; this.fallFrom = p.y; this.air = 0 } this.grounded = false }
    }

    // aterrizaje: según el golpe, flexión, voltereta o quedarse clavado un momento
    touch(impact)
    {
        const speed = Math.hypot(this.velocity.x, this.velocity.z)
        this.onLand?.(impact, this.position)
        if(impact > 8.2 && speed > 1.6) { const yaw = Math.atan2(this.velocity.x, this.velocity.z); this.action = { kind: 'roll', t: 0, time: 1.0, yaw, out: clamp(speed, 2.6, 5) }; this.grounded = true; return }
        this.character.land(impact)
        const keep = 1 - clamp((impact - 4) * 0.075, 0, 0.75); this.velocity.x *= keep; this.velocity.z *= keep
        if(impact > 9) this.stun = 0.55
    }
}
