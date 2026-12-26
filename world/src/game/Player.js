import * as THREE from 'three/webgpu'
import { Character } from './Character.js'
import { wildGround, tunnelOf, BORE, deep, valley, waterAt, shore } from '../world/wild.js'
import { coastZ, JETTY } from '../world/coast.js'
import { avenueHeight } from '../world/avenue.js'
import { riverGround, riverAt } from '../world/river.js'

// Velocidades en m/s. Andando recto y a cielo abierto el paso se va aligerando hasta un trote.
const STROLL = 1.75, JOG = 3.3, RUN = 6, INDOORS = 1.55
// caída, subida con el salto mantenido y al soltarlo. Se llega a 85 cm, lo justo para las luciérnagas altas, sin quedarse colgado en el aire
const GRAVITY = 23, LIFT = 18.5, CUT = 34, SOFT = Math.sqrt(17 / GRAVITY) // SOFT: los golpes se miden como con la gravedad de antes
const JUMP = 5.4
const HIP = 0.9                                    // altura de la cadera, de pie y con las rodillas sueltas
const RADIUS = 0.3, NARROW = 0.2
const STEP = 0.5                                   // escalón que se sube andando
const CLIMB_WALL = 7                               // hasta esta altura se trepa una pared con agarres
const SEAT = 0.475                                 // cadera del que está sentado sobre la cota del asiento

const FLOAT = 1.35, SWIM = 1.2, CRAWL = 1.95          // nadando: los pies quedan a FLOAT bajo la superficie; brazadas tranquilas y deprisa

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

    get riding() { return !!(this.seat || this.montura) }
    get busy() { return !!(this.action || this.wall || this.seat || this.montura) }

    teleport(x, z, heading = Math.PI, y = 0)
    {
        this.montura?.suelta(); this.montura = null; this.swimming = null; if(this.lying) this.onRise?.(); this.action = this.seat = this.wall = this.lying = null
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
        const mine = this.minas?.floorAt(x, z, y); if(mine != null) return mine
        const home = this.city?.tram?.floorAt(x, z, y) ?? this.city?.port?.floorAt(x, z, y) ?? this.interiors?.floorAt(x, z, y) ?? this.train?.floorAt(x, z, y) ?? this.lighthouse?.floorAt(x, z, y) ?? this.railway?.floorAt(x, z, y)
        if(home != null) return home
        if(y > -0.7 && this.onJetty(x, z)) return 0.34
        const bridge = this.puentes?.floorAt(x, z, y); if(bridge != null) return bridge
        const deck = this.lands?.deck(x, z); if(deck != null && y > -0.35) return deck
        const wild = wildGround(x, z, y), paved = y > -0.6 ? this.caminos?.lift(x, z) ?? 0 : 0; if(wild != null) return wild + paved + (wild > 0.021 ? this.snow?.footing(x, z, wild) ?? 0 : 0)
        const high = avenueHeight(x, z)
        // sobre la nieve apretada se pisa algo más alto que el suelo
        if(high > 0) return high + (this.snow?.footing(x, z, high) ?? 0)
        return (y > -0.8 ? this.river?.deck(x, z) : null) ?? riverGround(x, z) + paved + (this.snow?.footing(x, z, 0) ?? 0)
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
            const px = x + dx * d, pz = z + dz * d, top = Math.max(C.column(px, pz, 0.02, y), this.terrain(px, pz, y + 2.2))
            if(top < y + 0.44) continue
            if(top === Infinity) return { dist: d, top }
            // la cresta y el fondo
            let crest = top, depth = 0, at = d
            for(let k = d; k < d + 2.6; k += S)
            {
                const h = Math.max(C.column(x + dx * k, z + dz * k, 0.02, y), this.terrain(x + dx * k, z + dz * k, y + 2.2))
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
        return Math.hypot(p.x - x, p.z - z) < 0.12 && (!deep(x, z) || !!this.city?.port?.dry(x, z))
    }

    // sitio donde quedarse encima de algo, apartándose un poco si al lado hay algo más alto
    settle(x, z, y)
    {
        const p = { x, z }
        for(let k = 0; k < 3; k++) this.colliders.resolve(p, 0.2, y, 0.3)
        if(Math.hypot(p.x - x, p.z - z) > 0.6 || (deep(p.x, p.z) && !this.city?.port?.dry(p.x, p.z))) return null
        const top = Math.max(this.colliders.support(p.x, p.z, y + 0.3), this.terrain(p.x, p.z, y + 0.3))
        return top > y - 0.4 ? { ...p, y: top } : null
    }

    // ── decide si lo de delante se salta, se sube o se escala; devuelve true si empieza algo
    parkour(dx, dz, { running = false, auto = false } = {})
    {
        if(this.aboard || this.interiors?.climbing(this.position)) return false
        const reach = 1.25 + this.speed * 0.2, o = this.probe(dx, dz, reach)
        if(!o || o.top === Infinity) return false
        const { x, y, z } = this.position, high = o.top - y, yaw = Math.atan2(dx, dz)
        const point = (d) => ({ x: x + dx * d, z: z + dz * d })
        // valla o murete estrecho: se pasa por encima apoyando la mano
        if(high <= 1.4 && o.exit !== undefined && o.depth < 0.95)
        {
            const quick = this.speed > 2.2, D = o.exit + (quick ? 0.85 : 0.6), land = point(D), ground = Math.max(this.terrain(land.x, land.z, y), this.colliders.support(land.x, land.z, y + 0.3))
            if(this.clear(land.x, land.z, ground) && ground > y - 2.4 && !this.forbidden(land.x, land.z))
            {
                // corriendo se apura hasta el sitio de batir; solo entonces empieza el gesto
                const near = o.dist, mark = quick ? 0.72 + this.speed * 0.05 : 0.5, speed = quick ? clamp(this.speed, 2.6, 5.4) : 0
                if(auto && near > mark + 0.12) return false
                this.action = { kind: 'vault', t: 0, run: Math.max(0, near - mark), quick, speed, from: { x, y, z }, to: { ...land, y: Math.max(ground, y - 0.9) }, yaw, D, near, far: o.exit, top: o.top, high, out: quick ? speed : 1.1 }
                return this.begin()
            }
        }
        if(auto && !(high < 0.8 && running)) return false
        if(high <= 1.25 && this.mount(dx, dz, o, yaw, auto)) return true
        if(auto) return false
        // más alto que la cintura: se agarra al borde y se aúpa; más alto que los brazos, se trepa
        if(high <= 2.5 && o.dist < 1.1 && o.depth > 0.2 && this.pull(dx, dz, o, yaw)) return true
        if(high < 1.3) return false
        if(high <= CLIMB_WALL && o.dist < 1.1) { this.wall = { yaw, t: 0, stuck: 0 }; this.grounded = false; this.velocity.set(0, 0, 0); this.sound?.('grab'); return true }
        return false
    }

    // encima de algo bajo: un cajón, una paca, una roca. También en pleno salto, si el canto queda a mano
    mount(dx, dz, o, yaw, auto = false)
    {
        const { x, y, z } = this.position, high = o.top - y, at = Math.max(o.at, o.dist + Math.min(0.34, o.depth / 2)); if(o.depth <= 0.34) return false // en un listón no se sube nadie
        const sx = x + dx * at, sz = z + dz * at, top = Math.max(this.colliders.support(sx, sz, o.top + 0.3), this.terrain(sx, sz, o.top + 0.3)), spot = top > y + 0.3 ? this.settle(sx, sz, top) : null
        if(!spot) return false
        const near = o.dist, mark = 0.36 + this.speed * 0.04, air = !this.grounded
        if(auto && near > mark + 0.12) return false
        this.action = { kind: 'hop', t: 0, air, run: air ? 0 : Math.max(0, near - mark - 0.05), quick: this.speed > 2.2, speed: clamp(this.speed, 1.6, 4), from: { x, y, z }, to: spot, yaw, near, top: o.top, high, out: Math.min(this.speed, 2.2) }
        return this.begin()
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
    forbidden(x, z) { return !this.onJetty(x, z) && this.lighthouse?.floorAt(x, z, 1) == null && ((waterAt(x, z) ?? -99) > this.terrain(x, z, 0) + 0.25 || (this.river?.deck(x, z) == null && riverGround(x, z) < -1.2)) }

    // acciones con guion: trayectoria calculada, animación acompasada y manos en su sitio
    act(dt, state)
    {
        const a = this.action, p = this.position
        a.t += dt
        const u = clamp(a.t / a.time, 0, 1)
        this.heading += angleDelta(this.heading, a.yaw) * Math.min(1, dt * 14)
        if((a.kind === 'vault' || a.kind === 'hop') && a.run > 0) this.approach(a, dt, state)
        else if(a.kind === 'vault') this.vault(a, dt, state)
        else if(a.kind === 'hop') this.hop(a, dt, state)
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
                state.pose = k < 0.7 ? { name: 'mantle', time, fade: 12 } : { name: 'jump', time: lerp(0.2, 0.02, (k - 0.7) / 0.3), fade: 9 }
                // una bota arriba, luego la otra, y las piernas estiran
                const c = Math.cos(a.yaw), n = Math.sin(a.yaw), far = Math.hypot(a.to.x - a.edge.x, a.to.z - a.edge.z), over = a.top + 0.14
                const put = (d, side, y) => ({ x: a.edge.x + n * d + c * side, y, z: a.edge.z + c * d - n * side })
                const foot = (t0, side, ahead) =>
                {
                    const v = clamp((k - t0) / 0.26, 0, 1); if(v <= 0) return null
                    const lip = far > 0.4 ? 0.3 : far - 0.1, end = put(far + ahead, side, 0); end.y = Math.max(this.colliders.support(end.x, end.z, a.to.y + 0.3), a.to.y - 0.25)
                    const at = v < 0.55 ? put(lerp(lip - 0.35, lip + 0.12, v / 0.55), side * 1.5, lerp(a.top - 0.5, over, Math.sin(v / 0.55 * Math.PI / 2))) : { x: 0 }
                    if(v >= 0.55) { const e = smooth(0.55, 1, v), b = put(lip + 0.12, side * 1.5, over); at.x = lerp(b.x, end.x, e); at.y = lerp(b.y, end.y, e * e); at.z = lerp(b.z, end.z, e) }
                    return { at, w: smooth(0, 0.35, v), out: 0.55 * (1 - v), pitch: 0 }
                }
                state.legs = [foot(0.62, 0.12, -0.05), foot(0.38, -0.11, 0.1)]
                const up = smooth(0.42, 0.62, k); if(up > 0) state.hip = { y: lerp(a.top + 0.5, a.to.y + HIP, smooth(0.6, 1, k)), w: up }
                state.bow = 0.35 * (1 - smooth(0.6, 0.95, k)) * up
            }
            const w = (1 - smooth(0.42, 0.62, k)) * smooth(0, hung * 0.7, a.t), c = Math.cos(a.yaw), n = Math.sin(a.yaw)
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

    // carrerilla hasta el sitio de batir: se sigue corriendo de verdad, con los pies en el suelo
    approach(a, dt, state)
    {
        const p = this.position, v = Math.max(a.speed, 1.8), d = Math.min(a.run, v * dt), dx = Math.sin(a.yaw), dz = Math.cos(a.yaw)
        p.x += dx * d; p.z += dz * d; p.y = damp(p.y, Math.max(this.terrain(p.x, p.z, p.y), this.colliders.support(p.x, p.z, p.y + STEP)), 14, dt)
        a.run -= d; a.near -= d; a.t = 0; if(a.D) { a.D -= d; a.far -= d }
        a.from = { x: p.x, y: p.y, z: p.z }; this.velocity.set(dx * v, 0, dz * v); state.stepping = true
    }

    // dónde están las botas al empezar un gesto, en metros hacia delante y hacia el lado, y cuál va por delante
    footing(a)
    {
        const p = this.position, dx = Math.sin(a.yaw), dz = Math.cos(a.yaw), q = new THREE.Vector3(), lift = this.character.ankle
        a.feet = this.character.legs.map(leg => { leg[2].getWorldPosition(q); const x = q.x - p.x, z = q.z - p.z; return { d: x * dx + z * dz, s: x * dz - z * dx, y: q.y - lift } })
        a.lead = a.quick ? (a.feet[0].d > a.feet[1].d ? 1 : 0) : 1   // se bate con la que está plantada delante; pasa primero la que viene de atrás
    }

    // camino de una bota: [momento, avance, lado, altura]…
    path(a, keys, u)
    {
        let i = 1; while(i < keys.length - 1 && u > keys[i][0]) i++
        const [t0, d0, s0, y0] = keys[i - 1], [t1, d1, s1, y1] = keys[i], v = clamp((u - t0) / Math.max(1e-4, t1 - t0), 0, 1), e = v * v * (3 - 2 * v)
        // al subir gana altura antes que avance, y al bajar al revés: así no roza el canto
        const rise = y1 > y0 ? Math.sin(v * Math.PI / 2) : 1 - Math.cos(v * Math.PI / 2), d = lerp(d0, d1, e), s = lerp(s0, s1, e), dx = Math.sin(a.yaw), dz = Math.cos(a.yaw)
        return { x: a.from.x + dx * d + dz * s, y: lerp(y0, y1, y1 > y0 ? rise : rise), z: a.from.z + dz * d - dx * s }
    }

    // saltar una valla: se bate con un pie, la mano se apoya en el canto, la cadera pasa rozando y cada pierna cruza por turno
    vault(a, dt, state)
    {
        if(!a.feet)
        {
            this.footing(a); a.t = dt
            const tall = a.top - a.from.y; a.hand = tall > 0.72
            a.time = a.quick ? Math.max(a.D / a.speed, 0.44 + tall * 0.16) : 0.62 + tall * 0.34
            a.peak = a.top + (a.hand ? 0.2 : 0.42); a.peak = Math.max(a.peak, a.from.y + HIP + 0.08)
        }
        const p = this.position, u = clamp(a.t / a.time, 0, 1), i = a.lead, j = 1 - i, side = i ? -1 : 1, mid = (a.near + a.far) / 2
        const x = (v) => a.D * (a.quick ? v : lerp(v, smooth(0.1, 1, v), 0.85)), when = (d, lo, hi) => { let v = lo; while(v < hi && x(v) < d) v += 0.01; return v }
        // momentos: la primera pierna pasa por delante de la cadera; la otra, recogida, por detrás
        const m = a.marks ??= (() =>
        {
            const a1 = when(a.near - 0.5, a.quick ? 0.2 : 0.36, 0.6), a2 = Math.max(a1 + 0.1, when(a.far - 0.4, 0, 0.72)), b1 = Math.max(a1 + 0.12, when(a.near + 0.12, 0, 0.8)), b2 = Math.max(b1 + 0.1, when(a.far + 0.3, 0, 0.9))
            return { a1, a2, a3: Math.max(a2 + 0.14, a.quick ? 0.84 : 0.88), b1, b2, off: Math.min(a.quick ? 0.16 : 0.3, b1 - 0.12), cross: when(mid, 0.2, 0.8) }
        })()
        const over = a.top + 0.07, ground = a.to.y, F = a.feet
        const first = this.path(a, [[0, F[i].d, F[i].s, F[i].y], [m.a1 * 0.72, Math.min(a.near - 0.27, lerp(F[i].d, a.near, 0.6)), side * 0.17, a.quick ? lerp(F[i].y, over, 0.72) : over - 0.06], [m.a1, a.near - 0.1, side * 0.16, over + 0.05], [m.a2, a.far + 0.12, side * 0.15, over], [m.a3, a.D + 0.1, side * 0.09, ground], [1, a.D + 0.1, side * 0.09, ground]], u)
        const second = this.path(a, [[0, F[j].d, F[j].s, F[j].y], [m.off, F[j].d, F[j].s, Math.min(F[j].y, a.from.y + 0.02)], [lerp(m.off, m.b1, 0.7), a.near - 0.26, side * -0.24, over - 0.12], [m.b1, a.near - 0.08, side * -0.24, over + 0.03], [m.b2, a.far + 0.1, side * -0.24, over], [1.12, a.D + 0.3, side * -0.1, ground + 0.05]], u)
        const w = smooth(0, 0.1, u), leave = 1 - smooth(0.9, 1, u); state.legs = []
        state.legs[i] = { at: first, w, out: 0.12, pitch: 0.3 * smooth(0.05, m.a1, u) * (1 - smooth(m.a2, m.a3, u)) }
        state.legs[j] = { at: second, w: w * leave, out: 0.75 * smooth(m.off, m.b1, u) * (1 - smooth(m.b2, 1, u)), pitch: -0.55 * smooth(m.off * 0.5, m.off, u) * (1 - smooth(m.b1, m.b2, u) * 0.6) }
        // cadera: flexión, por encima del canto, y a recibir
        const dip = a.quick ? 0.04 : 0.12, start = a.from.y + HIP, end = ground + HIP - 0.1, c = m.cross
        const y = (u < c ? lerp(start, a.peak, smooth(a.quick ? 0 : 0.12, c, u)) - dip * Math.sin(Math.PI * clamp(u / (c * 0.6), 0, 1)) : lerp(a.peak, end, smooth(c, 0.97, u) ** 1.15))
        const d = x(u), dx = Math.sin(a.yaw), dz = Math.cos(a.yaw)
        p.x = a.from.x + dx * d; p.z = a.from.z + dz * d; p.y = y - HIP + 0.1 * u
        state.hip = { y, w: smooth(0, 0.12, u) }
        const reach = smooth(m.a1 - 0.22, m.a1 - 0.04, u) * (1 - smooth(m.b1 + 0.02, m.b2 + 0.02, u))
        if(a.hand) { const g = side * -0.4; state.hands = []; state.hands[j] = { at: { x: a.from.x + dx * mid + dz * g, y: a.top + 0.05, z: a.from.z + dz * mid - dx * g }, w: reach } }
        state.bow = (a.hand ? 0.62 : 0.3) * smooth(0.04, m.a1, u) * (1 - smooth(m.b2, 1, u)); state.bank = a.hand ? side * 0.28 * reach : 0
        state.pose = { name: 'vault', time: lerp(0.07, 0.33, u), fade: 14 }
        if(u >= 1) this.finish(a, a.quick ? 2.4 : 2)
    }

    // subirse a un cajón, un tronco o una roca: primero un pie arriba, la mano ayuda si es alto, y la otra pierna empuja y sube
    hop(a, dt, state)
    {
        const p = this.position, dx = Math.sin(a.yaw), dz = Math.cos(a.yaw)
        if(!a.feet)
        {
            this.footing(a); a.t = dt; a.lead = a.feet[0].d > a.feet[1].d ? 1 : 0
            const qx = a.to.x - a.from.x, qz = a.to.z - a.from.z; a.D = qx * dx + qz * dz; a.S = qx * dz - qz * dx
            a.time = (0.52 + a.high * 0.42) * (a.quick ? 0.8 : 1); a.hand = a.high > 0.58
            const side = a.lead ? -1 : 1, on = (d, s) => { const x = a.from.x + dx * d + dz * s, z = a.from.z + dz * d - dx * s, y = Math.max(this.colliders.support(x, z, a.to.y + 0.25, 0.02), this.terrain(x, z, a.to.y + 0.25)); return y > a.to.y - 0.3 ? y : a.to.y }
            a.on = [[a.D + 0.07, a.S + side * 0.1], [a.D - 0.05, a.S - side * 0.1]].map(([d, s]) => [d, s, on(d, s)])
            const gs = side * -0.3, gx = a.near + 0.1; a.grip = { x: a.from.x + dx * gx + dz * gs, y: on(gx, gs) + 0.04, z: a.from.z + dz * gx - dx * gs }
        }
        const u = clamp(a.t / a.time, 0, 1), i = a.lead, j = 1 - i, side = i ? -1 : 1, F = a.feet, [one, two] = a.on, rim = Math.max(a.top, a.to.y) + 0.08
        const first = this.path(a, [[0, F[i].d, F[i].s, F[i].y], [0.19, Math.min(a.near - 0.26, lerp(F[i].d, a.near, 0.5)), side * 0.14, rim - 0.06], [0.27, a.near - 0.08, side * 0.13, rim + 0.04], [0.44, ...one], [1, ...one]], u)
        const second = this.path(a, [[0, F[j].d, F[j].s, F[j].y], [0.46, F[j].d, F[j].s, a.air ? F[j].y : a.from.y], [0.64, a.near - 0.24, side * -0.17, rim - 0.14], [0.74, a.near - 0.06, side * -0.16, rim], [0.94, ...two], [1, ...two]], u)
        const w = smooth(0, 0.12, u); state.legs = []
        state.legs[i] = { at: first, w, out: 0.18 * (1 - smooth(0.4, 0.8, u)), pitch: 0.2 * smooth(0.05, 0.25, u) * (1 - smooth(0.3, 0.44, u)) }
        state.legs[j] = { at: second, w, out: 0.35 * smooth(0.46, 0.7, u) * (1 - smooth(0.75, 0.95, u)), pitch: -0.7 * smooth(0.3, 0.48, u) * (1 - smooth(0.62, 0.9, u)) }
        const start = a.from.y + HIP, plant = Math.max(start + 0.04, a.to.y + 0.3), end = a.to.y + HIP
        const y = u < 0.44 ? lerp(start, plant, smooth(0.1, 0.44, u)) - 0.06 * Math.sin(Math.PI * clamp(u / 0.3, 0, 1)) : lerp(plant, end, smooth(0.42, 0.97, u))
        // avanza hasta quedar sobre el pie de arriba
        const e = lerp(smooth(0, 1, u), u, a.quick ? 0.6 : 0.1), over = smooth(0.2, 0.95, u); p.x = a.from.x + dx * a.D * e + dz * a.S * over; p.z = a.from.z + dz * a.D * e - dx * a.S * over
        p.y = lerp(a.from.y, a.to.y, smooth(0.15, 0.95, u))
        state.hip = { y, w: smooth(0, 0.14, u) }
        if(a.hand) { state.hands = []; state.hands[j] = { at: a.grip, w: smooth(0.1, 0.28, u) * (1 - smooth(0.52, 0.72, u)) } }
        state.bow = (a.hand ? 0.55 : 0.38) * smooth(0.05, 0.35, u) * (1 - smooth(0.6, 0.98, u)); state.bank = a.hand ? side * 0.16 * smooth(0.1, 0.3, u) * (1 - smooth(0.5, 0.7, u)) : 0
        state.pose = { name: 'vault', time: lerp(0.06, 0.3, u), fade: 12 }
        if(u >= 1) this.finish(a, 0.8)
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
        const p = this.position, list = [...(this.train?.seats?.(p) ?? []), ...(this.city?.tram?.seats(p) ?? []), ...this.colliders.seats]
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
        if(this.lying && this.lying.t < 1.2) return true
        if(this.seat) { this.stand(); return true }
        const seat = this.seatNear(); if(!seat) return false
        this.velocity.set(0, 0, 0)
        this.action = { kind: 'sit', t: 0, time: 0.6, from: { ...this.position }, to: { x: seat.x, y: seat.y - SEAT, z: seat.z }, yaw: seat.rot, seat }
        this.sound?.('sit'); return true
    }
    // sentado en la cama: tumbarse boca arriba, sin sombrero ni abrigo (eso lo pone main.js)
    lie()
    {
        const bed = this.seat?.bed; if(!bed || this.lying) return false
        this.lying = { bed, t: 0, from: { ...this.position }, yaw: this.heading }; this.sound?.('sit'); return true
    }
    stand()
    {
        if(this.lying) { this.lying = null; this.seated = 0; this.onRise?.() }
        const s = this.seat, p = this.position, yaw = s.rot, ahead = s.ahead ?? 0.5
        // de pie delante del asiento, o al pasillo
        const to = s.exit ? { ...s.exit } : { x: s.x + Math.sin(yaw) * ahead, z: s.z + Math.cos(yaw) * ahead }
        this.seat = null
        const y = Math.max(this.terrain(to.x, to.z, s.y), this.colliders.support(to.x, to.z, s.y + 0.1)); if(!s.exit) { const q = { ...to }; this.colliders.resolve(q, 0.2, y); if(Math.hypot(q.x - to.x, q.z - to.z) < 0.7) { to.x = q.x; to.z = q.z } }
        this.action = { kind: 'rise', t: 0, time: 0.42, from: { x: p.x, y: p.y, z: p.z }, to: { ...to, y }, yaw: this.heading }
    }

    // ── cada fotograma
    // input: { x: derecha(+), y: adelante(+), run, jump, hold } ; camYaw: ángulo orbital de la cámara
    update(dt, input, camYaw, camPitch = 0.2)
    {
        const wx = -Math.sin(camYaw) * input.y + Math.cos(camYaw) * input.x, wz = -Math.cos(camYaw) * input.y - Math.sin(camYaw) * input.x
        const mag = Math.min(1, Math.hypot(wx, wz)), wish = mag > 0.001 ? { x: wx / Math.hypot(wx, wz), z: wz / Math.hypot(wx, wz), mag } : { x: 0, z: 0, mag: 0 }
        const state = { speed: 0, grounded: true, turnRate: 0, pose: null, hands: null, sitting: false, floor: null, slope: 0, accel: 0 }
        this.aboard = this.train?.aboard(this.position) || (this.city?.tram?.aboard(this.position) ? 99 : 0)
        const before = this.speed

        if(this.montura) this.montura.lleva(dt, input, wish, state)
        else if(this.seat)
        {
            const s = this.train?.follow?.(this.seat) ?? this.seat
            this.seated += dt
            this.position.set(s.x, s.y - SEAT, s.z); this.heading = s.rot; this.velocity.set(0, 0, 0); this.speed = 0; this.grounded = true
            const look = this.character.clips.sit_look, turn = this.seated % 22
            state.pose = look && turn > 13 ? { name: 'sit_look', time: Math.min(look.duration - 0.02, turn - 13), fade: 3 } : { name: 'sit', time: this.seated % (this.character.clips.sit?.duration ?? 8), fade: 5 }
            state.sitting = true
            const bed = this.lying
            if(bed)
            {
                // de sentado en el borde a tendido, con la cabeza en la almohada
                bed.t += dt; const { x, y, z, rot } = bed.bed, k = smooth(0.1, 1.15, bed.t), turn = angleDelta(bed.yaw, rot)
                this.position.set(lerp(bed.from.x, x + Math.sin(rot) * 0.84, k), lerp(bed.from.y, y + 0.1, k), lerp(bed.from.z, z + Math.cos(rot) * 0.84, k)); this.heading = bed.yaw + turn * k
                state.lie = k; state.pose = null; state.sitting = bed.t < 0.25
            }
            if((mag > 0.3 && this.seated > 0.5 && !(bed?.t < 1.3)) || (input.jump && !bed)) this.stand()
        }
        else if(this.action) this.act(dt, state)
        else if(this.wall) this.climb(dt, input, wish, state)
        else if(this.swimming || this.dive()) this.swim(dt, input, wish, state)
        else this.move(dt, input, wish, state)

        this.character.group.rotation.y = this.heading
        state.speed = this.speed; state.turnRate = this.turnRate; state.grounded = this.grounded || !!this.action
        const hang = this.wall ? 1 : this.action?.kind === 'mantle' ? 1 - smooth(this.action.hang + 0.25, this.action.hang + 0.55, this.action.t) : 0; state.cling = hang * smooth(0.04, 0.26, (this.wall ?? this.action)?.t ?? 0)
        if(hang > 0) { const p = this.position, w = this.wall ?? this.action, c = Math.cos(w.yaw), n = Math.sin(w.yaw), C = this.colliders; state.wall = (side, y) => { const x = p.x + c * side, z = p.z - n * side; for(let d = 0; d < 0.95; d += 0.04) if(C.column(x + n * d, z + c * d) > y) return d; return null } }
        state.accel = this.grounded && !this.action ? (this.rate = damp(this.rate ?? 0, clamp((this.speed - before) / Math.max(dt, 1e-3), -14, 12), 9, dt)) : 0
        if(!this.lying && !this.montura && (state.sitting || state.stepping || (this.grounded && !this.action)))
        {
            const y = this.position.y, base = state.sitting ? (this.seat?.y ?? this.position.y + SEAT) - 0.05 : y
            state.floor = (x, z) => Math.max(this.terrain(x, z, base), this.colliders.support(x, z, state.sitting ? base - 0.2 : y + 0.55, state.sitting ? 0.02 : -0.035))
        }
        // la cabeza acompaña a la cámara
        state.lookYaw = angleDelta(this.heading, camYaw + Math.PI); state.lookPitch = camPitch - 0.22; state.lookFree = this.action || this.wall || this.lying ? 0 : 1
        this.character.update(dt, state)
    }

    // ── nadar
    // a qué altura está el agua en un punto (mar, ríos, charcas y lago), o null
    water(x, z)
    {
        const sea = waterAt(x, z); if(sea != null) return sea
        const r = valley(x, z) ? riverAt(x, z, 16) : null; return r && r.d < r.w + 0.3 ? r.level : null
    }
    // ¿cubre? Andando se entra hasta el pecho y ahí se echa a nadar; cayendo, en cuanto el agua lo recoge
    dive()
    {
        const p = this.position; if(this.aboard || this.interiors?.current || this.minas?.within?.(p)) return false
        const level = this.water(p.x, p.z); if(level === null || p.y > level - (this.grounded ? FLOAT - 0.06 : 0.7) || this.terrain(p.x, p.z, p.y) > level - FLOAT - 0.02) return false
        const fall = this.velocity.y; this.swimming = { prone: 0, phase: 0.8, t: 0 }; this.grounded = false; this.windup = -1; this.jumpBuffer = 0; this.air = 0
        if(fall < -3) { this.velocity.y = Math.max(fall * 0.55, -5); this.sound?.('splash'); this.river?.burst?.(p.x, level, p.z, Math.min(1, -fall / 9)) } else this.velocity.y = 0
        return true
    }
    swim(dt, input, wish, state)
    {
        const s = this.swimming, p = this.position, v = this.velocity, mag = wish.mag, level = this.water(p.x, p.z), from = { x: p.x, z: p.z }; s.t += dt
        const land = () => { this.swimming = null; this.grounded = true; v.y = 0; this.fallFrom = p.y; this.air = 0; this.rose = 0; this.steady = 0 }
        const bed = this.terrain(p.x, p.z, p.y); if(level === null || bed > level - FLOAT + 0.1) { p.y = Math.max(p.y, bed); return land() }
        // el agua acelera y frena despacio; se avanza a impulsos, con cada patada
        const kick = 0.8 + 0.45 * smooth(0.72, 0.95, s.phase) * (1 - smooth(0.95, 1, s.phase)) + 0.3 * (1 - smooth(0, 0.35, s.phase)), max = (input.run ? CRAWL : SWIM) * mag * (this.load ?? 1) * (this.weary ?? 1) * lerp(0.55, 1, s.prone) * lerp(1, kick, s.prone)
        v.x = damp(v.x, wish.x * max, 2.6, dt); v.z = damp(v.z, wish.z * max, 2.6, dt)
        // flota: sube hacia su sitio y se queda meciéndose
        const goal = level - FLOAT + Math.sin(s.t * 1.7) * 0.025 + (s.prone > 0.5 ? 0.03 * Math.sin(s.phase * 6.283) : 0); v.y += ((goal - p.y) * 16 - v.y * 5.5) * dt
        p.x += v.x * dt; p.z += v.z * dt; p.y = Math.max(p.y + v.y * dt, bed)
        for(let k = 0; k < 2; k++) this.colliders.resolve(p, RADIUS, p.y, 0.1); this.city?.tram?.confine(p, p.y)
        // orillas a pico y, muy mar adentro, el límite
        const stop = (x, z) => this.terrain(x, z, p.y) - p.y > STEP || (!valley(x, z) && shore(x, z) < -112 && shore(x, z) < shore(from.x, from.z))
        if(stop(p.x, p.z)) { if(!valley(p.x, p.z) && shore(p.x, p.z) < -112) this.onDeep?.(); if(!stop(from.x, p.z)) p.x = from.x; else if(!stop(p.x, from.z)) p.z = from.z; else { p.x = from.x; p.z = from.z } }
        if(dt > 0) { const gx = (p.x - from.x) / dt, gz = (p.z - from.z) / dt; if(Math.hypot(gx, gz) < Math.hypot(v.x, v.z) * 0.9) { v.x = gx; v.z = gz } }
        // salir a pulso a un muelle, una barca o una orilla alta
        const dirX = mag > 0 ? wish.x : Math.sin(this.heading), dirZ = mag > 0 ? wish.z : Math.cos(this.heading)
        if(input.jump && s.t > 0.4) { const o = this.probe(dirX, dirZ, 1.05); if(o && o.top < Infinity && o.top - p.y < 2.7 && o.top > level - 0.3 && this.pull(dirX, dirZ, o, Math.atan2(dirX, dirZ))) { this.swimming = null; this.action.hang = 0.2; return } }
        this.speed = Math.hypot(v.x, v.z); const moving = mag > 0.1; s.prone = damp(s.prone, moving ? 1 : 0, moving ? 2.4 : 1.7, dt)
        const before = s.phase; s.phase += dt * lerp(0.42, input.run ? 0.98 : 0.68, s.prone); if(before < 0.3 && s.phase >= 0.3 && s.prone > 0.4) this.sound?.('swim'); s.phase %= 1
        const diff = moving ? angleDelta(this.heading, Math.atan2(wish.x, wish.z)) : 0, turn = Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.2); this.heading += turn; this.turnRate = damp(this.turnRate, turn / Math.max(dt, 1e-4) * 0.4, 6, dt)
        this.stroke(s, level, state); this.grounded = false; this.fallFrom = p.y; this.air = 0; state.swim = s
    }
    // braza: deslizarse, abrir los brazos, recogerlos al pecho y patada de rana. Parado, se mantiene a flote removiendo el agua
    stroke(s, level, state)
    {
        const p = this.position, h = this.heading, dx = Math.sin(h), dz = Math.cos(h), u = s.phase, k = smooth(0, 1, s.prone), W = Math.PI * 2, put = (ahead, side, y) => ({ x: p.x + dx * ahead + dz * side, y, z: p.z + dz * ahead - dx * side })
        const key = (list) => { let i = 1; while(i < list.length - 1 && u > list[i][0]) i++; const a = list[i - 1], b = list[i], e = smooth(0, 1, (u - a[0]) / (b[0] - a[0])); return a.slice(1).map((q, n) => lerp(q, b[n + 1], e)) }
        const hand = key([[0, 1.06, 0.1, -0.16], [0.22, 1.06, 0.12, -0.18], [0.42, 0.8, 0.58, -0.3], [0.58, 0.42, 0.42, -0.42], [0.7, 0.42, 0.12, -0.34], [0.84, 0.72, 0.09, -0.2], [1, 1.06, 0.1, -0.16]])
        const foot = key([[0, -0.84, 0.1, -0.55], [0.5, -0.84, 0.09, -0.55], [0.72, -0.42, 0.24, -0.66], [0.82, -0.56, 0.5, -0.66], [0.95, -0.84, 0.14, -0.56], [1, -0.84, 0.1, -0.55]])
        const c = dz, n = dx
        state.hands = [1, -1].map(e => { const w = s.t * 2.3 + (e > 0 ? 0 : 0.5), a = put(0.3 + 0.1 * Math.sin(w), e * (0.44 + 0.16 * Math.cos(w)), level - 0.34 + 0.05 * Math.sin(w * 2)), b = put(hand[0], e * hand[1], level + hand[2]); return { at: { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }, w: 0.96 } })
        state.legs = [1, -1].map(e => { const w = s.t * 2.9 + (e > 0 ? 0 : Math.PI), a = put(0.05 + 0.2 * Math.sin(w), e * 0.13, level - 1.24 + 0.13 * Math.max(0, Math.cos(w))), b = put(foot[0], e * foot[1], level + foot[2]); return { at: { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }, w: 0.97, out: 0.2, pitch: lerp(-0.5, -1.65, k), pole: { x: n * lerp(1, 0.15, k) + c * e * lerp(0.15, 0.75, k), y: lerp(0.3, -0.75, k), z: c * lerp(1, 0.15, k) - n * e * lerp(0.15, 0.75, k) } } })
    }

    move(dt, input, wish, state)
    {
        const p = this.position, v = this.velocity, mag = wish.mag
        const inside = this.interiors?.current || this.aboard || this.lighthouse?.inside(p) || this.train?.station.room
        const now = Math.hypot(v.x, v.z)

        // ritmo: el paso se aligera andando recto; con Mayúsculas se corre
        const straight = now > 0.6 && mag > 0.6 ? (v.x * wish.x + v.z * wish.z) / now : 0
        this.steady = straight > 0.9 && this.grounded ? Math.min(3.4, this.steady + dt) : Math.max(0, this.steady - dt * 3)
        const pace = this.rifle?.alza ? 1.5 : inside ? (input.run ? 2.9 : INDOORS) : input.run ? RUN : lerp(STROLL, JOG, smooth(1.1, 3.1, this.steady))
        // cuesta arriba cuesta más, cuesta abajo se va más ligero; el matorral y el agua frenan
        let slope = 0
        if(this.grounded && now > 0.3) { const e = 0.45, a = this.groundAt(p.x + v.x / now * e, p.z + v.z / now * e); slope = clamp((a - p.y) / e, -0.7, 0.9) }
        this.slope = damp(this.slope ?? 0, slope, 8, dt); state.slope = this.slope
        const brush = this.colliders.brush(p.x, p.z), depth = Math.max(0, (this.river?.wading?.(p) ?? 0))
        this.brushing = brush && now > 0.5
        // la nieve honda frena, y contra la ventisca se avanza peor que a favor
        const snow = this.snow, push = snow?.gust() ?? { x: 0, z: 0 }
        const max = pace * (1 + (this.caminos && this.grounded ? this.caminos.at(p.x, p.z) : 0) * 0.04) * (this.load ?? 1) * (this.weary ?? 1) * mag * (1 - clamp(this.slope, -0.3, 0.55) * 0.75) * (brush ? 0.55 : 1) * (1 - clamp(depth - 0.15, 0, 1.2) * 0.45) * (this.windup > 0 ? 0.8 : 1)
            * (this.mire = damp(this.mire ?? 1, snow && this.grounded ? snow.drag(p.x, p.z, p.y) : 1, 3.5, dt)) * (1 - Math.max(-0.12, -(wish.x * push.x + wish.z * push.z)) * 0.42)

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
                v.y = JUMP + Math.min(0.3, now * 0.06); this.long = now > 2.4; this.grounded = false; this.coyote = 0; this.windup = -1; this.held = true; this.fallFrom = p.y; this.air = 0; this.rose = v.y
                this.sound?.('jump')
            }
        }
        // agarrarse en pleno salto a lo que no se ha podido superar
        if(!this.grounded && this.air > 0.12 && mag > 0.4 && (input.jump || v.y < 1.2) && !this.aboard)
        {
            const o = this.probe(dirX, dirZ, 0.75)
            if(o && o.top < Infinity && o.top - p.y > 0.28 && o.top - p.y < 1.1 && this.mount(dirX, dirZ, o, Math.atan2(dirX, dirZ))) return
            if(o && o.top < Infinity && o.top - p.y > 0.5 && o.top - p.y < 1.7 && o.depth > 0.34 && this.pull(dirX, dirZ, o, Math.atan2(dirX, dirZ))) { this.action.hang = 0.14; return }
        }
        // corriendo hacia una valla se salta sola
        if(this.grounded && now > (input.run ? 2.6 : 4.4) && straight > 0.8 && !inside && this.parkour(wish.x, wish.z, { running: true, auto: true })) return

        if(!this.grounded)
        {
            this.held &&= !!input.hold && v.y > 0
            v.y = Math.max(-26, v.y - (v.y > 0 ? (this.held ? LIFT : CUT) : GRAVITY) * dt); this.air += dt
        }

        this.walk(dt); if(this.grounded) this.balance(dt)
        if(snow && this.grounded) state.wade = snow.at(p.x, p.z, p.y) * (1 - snow.trodden(p.x, p.z) * 0.5)
        state.brace = push.x * Math.sin(this.heading) + push.z * Math.cos(this.heading)

        // postura en el aire
        if(!this.grounded && this.windup < 0)
        {
            const high = p.y - this.groundAt(p.x, p.z), jump = this.air < 1.1 && this.rose > 0
            const u = v.y > 0 ? 0.5 * (1 - v.y / (this.rose || JUMP)) : 0.5 + 0.5 * (1 - clamp(high / 0.75, 0, 1))
            if(this.long && jump) state.pose = { name: 'leap', time: u < 0.5 ? lerp(0.07, 0.21, u * 2) : lerp(0.21, 0.34, u * 2 - 1), fade: 16 }
            else if(jump) state.pose = { name: 'jump', time: u < 0.5 ? lerp(0.27, 0.62, Math.sqrt(u * 2)) : lerp(0.62, 1.03, u * 2 - 1), fade: 18 }
            else if(this.air > 0.16) state.pose = { name: 'jump', time: 0.75 + Math.sin(this.air * 7) * 0.16, fade: 6 }
        }

        // empujar con las dos manos, o llevar algo en ellas
        if(this.rifle?.alza) { state.hands = this.rifle.manos(state); v.x *= 0.94; v.z *= 0.94 }
        else if(this.working && this.windup < 0) { state.pose = this.working.pose; state.faena = true }
        else if(this.holding) state.hands = this.holding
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
        if(!this.aboard) { this.bore(p, from, radius); this.minas?.confine(p, from, radius) }
        this.train?.confine(p, radius, this.aboard, feet); this.city?.tram?.confine(p, feet); this.lighthouse?.confine(p, radius)

        // un escalón más alto que la rodilla no se sube andando; por una roca empinada tampoco: se prueba a deslizar por un lado
        const steep = (x, z, dx, dz) => { if(p.y > feet + 0.4 || valley(x, z)) return false; return this.terrain(x + dx * 0.9, z + dz * 0.9, feet) - feet > 1.06 }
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
        if(above <= 0 || (this.grounded && v.y <= 0 && above < 0.5 - Math.min(0.26, Math.hypot(v.x, v.z) * 0.05)))
        {
            if(!this.grounded) this.touch(-v.y * SOFT)
            // los peldaños se suben con suavidad
            p.y = this.grounded && above < 0 && above > -0.55 ? Math.min(floor, p.y + Math.max(1.6, Math.hypot(v.x, v.z) * 1.5) * dt * (1 - above)) : above > 0.02 && this.grounded ? Math.max(floor, p.y - Math.max(2, Math.hypot(v.x, v.z) * 1.8) * dt) : floor
            v.y = Math.max(0, v.y); this.grounded = true; this.fallFrom = p.y; this.air = 0; this.rose = 0
        }
        else if(above > 0.05) { if(this.grounded) { this.rose = 0; this.fallFrom = p.y; this.air = 0 } this.grounded = false }
    }

    // encima de algo pequeño: el peso se va hacia dentro del apoyo, y en un listón no hay quien se quede de pie
    balance(dt)
    {
        const p = this.position, C = this.colliders
        if(this.aboard || p.y - this.terrain(p.x, p.z) < 0.25) return
        let n = 0, mx = 0, mz = 0, ax = 0, az = 0
        for(let k = 0; k < 8; k++)
        {
            const a = k * Math.PI / 4, x = Math.cos(a), z = Math.sin(a)
            if(Math.max(C.support(p.x + x * 0.2, p.z + z * 0.2, p.y + 0.4, 0), this.terrain(p.x + x * 0.2, p.z + z * 0.2)) < p.y - 0.3) continue
            n++; mx += x; mz += z; ax += Math.cos(2 * a); az += Math.sin(2 * a)
        }
        if(n === 8) return
        if(n <= 2 && Math.hypot(mx, mz) < 1.5)
        {
            // cae hacia el lado al que mira, de través al listón
            const t = Math.atan2(az, ax) / 2 + Math.PI / 2, x = Math.cos(t), z = Math.sin(t), v = this.velocity, side = Math.sign((v.x || Math.sin(this.heading) * 0.01) * x + (v.z || Math.cos(this.heading) * 0.01) * z) || 1
            v.set(x * side * 2.1, 2.1, z * side * 2.1); this.grounded = false; this.fallFrom = p.y; this.air = 0; this.rose = 0
            return
        }
        const l = Math.hypot(mx, mz); if(l < 0.3) return
        if(this.speed < 0.5) { p.x += mx / l * dt * 0.9; p.z += mz / l * dt * 0.9 }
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
