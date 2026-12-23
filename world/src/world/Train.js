import * as THREE from 'three/webgpu'
import { smoothstep, positionLocal } from 'three/tsl'
import { STATION } from '../config.js'
import { trackSamples, halts } from './shapes.js'
import { loadModel } from './glb.js'
import { farGeometry } from './lod.js'
import { reach, cull } from './Chunks.js'
import { day } from './daylight.js'

// La estación de Las Luciérnagas y su tren: la Mikado RENFE 141F-2111 «Galicia», ténder de fuel y tres coches
// (blender/build_station.py y build_train.py; medidas y mecánica en blender/README-estacion-tren.md).
// Da la vuelta a los dos valles, para en cada andén y se puede viajar en la plataforma de cualquier coche.
const CRUISE = 10.5, STOP = 15
// cada vehículo: modelo, distancia al centro de la locomotora, medio empate, media caja y ruedas [nombre, radio]
const S = 1.2 / 1.668 // de metros reales a la vía del juego
const CARS = [
    { model: 'locomotive', gap: 0, wheelbase: 1.85, hw: 5.1, wheels: [['wheel_1', 0.78 * S], ['wheel_2', 0.78 * S], ['wheel_3', 0.78 * S], ['wheel_4', 0.78 * S], ['wheel_front', 0.43 * S], ['wheel_rear', 0.48 * S]] },
    { model: 'tender', gap: 8.27, wheelbase: 2.1, hw: 3.1, wheels: [1, 2, 3, 4].map(i => ['wheel_' + i, 0.465 * S]) },
    ...[14.63, 21.17, 27.71].map(gap => ({ model: 'wagon', gap, wheelbase: 1.9, hw: 3.25, wheels: [1, 2, 3, 4].map(i => ['wheel_' + i, 0.3]) })),
]
const COACHES = [2, 3, 4]

// distribución Walschaerts: posición de cada biela según el ángulo t de la manivela (en metros reales)
const AX = -0.723, WR = 0.78, CR = 0.355, ROD = 3.24, EC = 0.28, EA = 1.11701, LX = 1.09, LY = 1.45, LF = 0.66, LE = Math.hypot(LX - AX, LY - LF - WR)
function motion(t)
{
    const px = AX + CR * Math.cos(t), py = WR + CR * Math.sin(t), phi = Math.asin((WR - py) / ROD), hx = px + ROD * Math.cos(phi)
    const ex = AX + EC * Math.cos(t + EA), ey = WR + EC * Math.sin(t + EA), dx = LX - ex, dy = LY - ey, q = Math.hypot(dx, dy)
    const f = Math.atan2(-dy, -dx) + Math.acos((q * q + LF * LF - LE * LE) / (2 * q * LF))
    const er = Math.atan2(LY + LF * Math.sin(f) - ey, LX + LF * Math.cos(f) - ex), lk = f + Math.PI / 2, v = 0.16 * Math.sin(lk)
    return { px, py, phi, hx, ex, ey, er, lk, v, lv: Math.asin((hx + 0.45 - 2.95 - v) / 0.97) }
}

// andén y peldaños: [x0, x1, z0, z1, altura]
const LEVELS = [[-7, 7, 1.55, 3.2, 0.55], [4.2, 7, -0.9, 1.55, 0.55], [-7, -4.2, -0.9, 1.55, 0.55], [4.33, 5.23, -1.22, -0.9, 0.367], [-5.23, -4.33, -1.22, -0.9, 0.367], [4.33, 5.23, -1.55, -1.22, 0.183], [-5.23, -4.33, -1.55, -1.22, 0.183], [-0.68, 0.68, -1.76, -1.55, 0.367], [-0.83, 0.83, -1.99, -1.76, 0.183]]
const BOXES = [[0, 0, 4.26, 1.62, 0], [-3.1, 1.97, 0.78, 0.3, 0], [2.5, 1.97, 0.83, 0.3, 0], [-5.6, -0.28, 0.78, 0.3, 0], [5.95, -0.42, 0.95, 0.16, 0], [-4.95, 1.35, 0.44, 0.27, 0.12], [-4.67, 1.88, 0.26, 0.1, 0.35], [-5.75, 1.3, 0.3, 0.25, -0.15], [-4.85, 2.06, 0.8, 0.32, 0.5], [-6.15, -0.78, 0.77, 0.05, 0], [6.15, -0.78, 0.77, 0.05, 0], [-6.88, 0.58, 0.05, 1.37, 0], [6.88, 0.58, 0.05, 1.37, 0], [-5.3, -1.22, 0.05, 0.3, 0], [5.3, -1.22, 0.05, 0.3, 0]]
const CIRCLES = [[-4.3, 2.72, 0.17], [-1.45, 2.72, 0.17], [1.45, 2.72, 0.17], [4.3, 2.72, 0.17], [-6.35, 2.35, 0.19], [6.35, 2.35, 0.19], [4.85, 1.15, 0.25], [5.75, 2.45, 0.18], [-6.35, 0.9, 0.3], [6.45, 0.9, 0.3], [-6.22, 1.33, 0.21], [0.98, 1.85, 0.18], [-0.95, 1.83, 0.16], [4.02, 1.85, 0.19], [-4, 1.83, 0.17], [5.3, 1.35, 0.2], [5.62, 1.12, 0.15]]

export class Train
{
    constructor({ scene, colliders, vapour })
    {
        this.scene = scene; this.colliders = colliders; this.vapour = vapour
        const { x, z } = STATION
        for(const [bx, bz, hw, hd, rot] of BOXES) colliders.boxes.push({ x: x + bx, z: z + bz, hw, hd, rot, h: hw > 4 ? 5.5 : 0 })
        for(const [cx, cz, r] of CIRCLES) colliders.circles.push({ x: x + cx, z: z + cz, r })

        // la vía, cada metro, con su longitud
        this.track = trackSamples(1); this.track.pop()
        this.length = this.track.length
        // paradas: en cada andén, con el vagón delante de él
        this.stops = halts().map(h =>
        {
            let best = 0, d = Infinity
            this.track.forEach((p, i) => { const e = Math.hypot(p.x - h.x, p.z - h.z); if(e < d) { d = e; best = i } })
            return { s: (best + 3) % this.length, name: h.name === 'El Bosque' ? 'Las Luciérnagas' : h.name }
        }).sort((a, b) => a.s - b.s)
        const home = this.stops.findIndex(q => q.name === 'Las Luciérnagas')
        this.s = this.stops[home].s; this.next = home; this.speed = 0; this.wait = STOP; this.travelled = 0
        this.boxes = CARS.map(({ hw }) => { const b = { x: 0, z: -900, hw, hd: 1.08, rot: 0, h: 3.4 }; colliders.boxes.push(b); return b })
        this.seat = 2
        this.rider = null
        this.place(0)
    }

    async load()
    {
        const [station, ...models] = await Promise.all(['station', 'locomotive', 'tender', 'wagon'].map(loadModel))
        const dress = (root) => root.traverse(o =>
        {
            if(!o.isMesh) return
            const flat = /glow|dirt/.test(o.material.name)
            o.castShadow = !flat; o.receiveShadow = true
            if(o.material.name === 'dirt') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })
            if(o.material.map) o.material.map.anisotropy = 8
        })
        dress(station.scene)
        const holder = new THREE.Group(); holder.position.set(STATION.x, 0, STATION.z); holder.add(station.scene); this.scene.add(holder)
        cull([{ x: STATION.x - 6, z: STATION.z }, { x: STATION.x + 6, z: STATION.z }], [holder], 190)
        for(const x of [2.33, 2.67]) this.vapour?.chimney(holder, x, 6.56, -0.55)
        const byName = Object.fromEntries(['locomotive', 'tender', 'wagon'].map((n, i) => [n, models[i].scene]))
        Object.values(byName).forEach(dress)
        const used = new Set()
        this.cars = CARS.map(spec =>
        {
            const model = used.has(spec.model) ? byName[spec.model].clone(true) : byName[spec.model]; used.add(spec.model)
            const group = new THREE.Group(); group.add(model); group.userData.noShelter = true; this.scene.add(group)
            const wheels = spec.wheels.map(([name, r]) => ({ o: model.getObjectByName(name), r })).filter(w => w.o), detail = [], small = []
            model.traverse(o => { if(o.isMesh) { const low = farGeometry(o.geometry); if(low) detail.push({ o, high: o.geometry, low }); if(/dirt/.test(o.material.name)) small.push(o) } })
            return { group, model, wheels, detail, small, simple: false }
        })
        const loco = this.cars[0].model
        this.rods = Object.fromEntries(['coupling', 'connecting', 'piston', 'eccentric', 'link', 'radius', 'lever'].flatMap(n => ['R', 'L'].map(s => [n + s, loco.getObjectByName(`rod_${n}_${s}`)])))
        // faro: un haz que se enciende al anochecer
        const beam = new THREE.CylinderGeometry(3.4, 0.16, 30, 24, 1, true); beam.rotateZ(-Math.PI / 2); beam.translate(15, 0, 0)
        const ray = new THREE.MeshBasicNodeMaterial({ color: '#fff0c8', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        ray.opacityNode = day.night.mul(0.16).mul(smoothstep(30, 1, positionLocal.x))
        this.beam = new THREE.Mesh(beam, ray); this.beam.position.set(4.3, 3.19, 0); this.beam.rotation.z = -0.07; this.beam.renderOrder = 8; this.cars[0].group.add(this.beam)
        this.place(0)
    }

    at(s)
    {
        const n = this.length, k = ((s % n) + n) % n, i = Math.floor(k), a = this.track[i], b = this.track[(i + 1) % n], t = k - i
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
    }

    place()
    {
        for(let c = 0; c < CARS.length; c++)
        {
            // cada coche se apoya en dos puntos de la vía: gira como con sus bojes
            const w = CARS[c].wheelbase, s = this.s - CARS[c].gap, f = this.at(s + w), b = this.at(s - w), x = (f.x + b.x) / 2, z = (f.z + b.z) / 2, yaw = Math.atan2(-(f.z - b.z), f.x - b.x)
            const box = this.boxes[c]; box.x = x; box.z = z; box.rot = yaw
            const car = this.cars?.[c]
            if(car) { car.group.position.set(x, 0, z); car.group.rotation.set(Math.sin(this.travelled * 1.3 + c) * 0.0025 * Math.min(1, this.speed), yaw, 0, 'YXZ') }
        }
    }

    // el andén, a pie
    floorAt(x, z)
    {
        const lx = x - STATION.x, lz = z - STATION.z
        if(Math.abs(lx) > 7 || lz < -2 || lz > 3.2) return null
        for(const [x0, x1, z0, z1, y] of LEVELS) if(lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) return y
        return null
    }

    // coche más cercano al que se puede subir
    near(player)
    {
        let best = null, bd = 4.8
        for(const i of COACHES) { const b = this.boxes[i], d = Math.hypot(player.position.x - b.x, player.position.z - b.z); if(d < bd) { bd = d; best = i } }
        return best
    }
    get stopped() { return this.speed < 0.15 }

    prompt(player)
    {
        if(!this.cars) return null
        if(this.rider) return this.stopped ? 'Bajar del tren' : null
        return this.near(player) && this.stopped ? 'Subir al tren' : null
    }

    // sube o baja; devuelve true si la tecla era para el tren
    interact(player)
    {
        if(!this.cars) return false
        if(this.rider)
        {
            if(!this.stopped) return true
            const b = this.boxes[this.seat], c = Math.cos(b.rot), s = Math.sin(b.rot)
            // baja por el lado del andén más cercano
            const h = halts().reduce((p, q) => Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(q.x - b.x, q.z - b.z) ? p : q), side = Math.sign((h.x + h.nx * 3 - b.x) * s + (h.z + h.nz * 3 - b.z) * c) || 1
            this.rider = null; player.riding = false; player.teleport(b.x + s * side * 2.0, b.z + c * side * 2.0, player.heading); return true
        }
        if(this.near(player) && this.stopped) { this.seat = this.near(player); this.rider = player; player.riding = true; this.wait = Math.min(this.wait, 5); return true }
        return false
    }

    whistle() { this.blow = [[0, 0.45], [0.75, 2.05]]; this.blowing = 0 }

    // Cada vapor sale de su sitio: humo a golpes de émbolo por la chimenea, purga de los cilindros al
    // arrancar, válvula de seguridad en las paradas, silbato y fugas entre las ruedas.
    steam(dt, player)
    {
        const loco = this.cars[0].group, V = this.vapour, v = this.speed, t = this.clock = (this.clock ?? 0) + dt
        if(!V || Math.hypot(loco.position.x - player.position.x, loco.position.z - player.position.z) > 170) return
        const c = Math.cos(loco.rotation.y), n = Math.sin(loco.rotation.y), R = (a, b) => a + Math.random() * (b - a)
        // punto y velocidad en los ejes de la locomotora (x adelante, z a la derecha)
        const jet = (x, y, z, vx, vy, vz, o) => V.emit(loco.position.x + x * c + z * n, y, loco.position.z - x * n + z * c, (vx + v * 0.6) * c + vz * n, vy, -(vx + v * 0.6) * n + vz * c, o)
        const every = (name, gap) => { const k = this.timers ??= {}; k[name] = (k[name] ?? 0) - dt; if(k[name] > 0) return false; k[name] = gap; return true }

        const working = this.wait <= 0 && v > 0.05, climb = working && v < CRUISE * 0.92 // cuando tira, humo más denso
        this.beat = (this.beat ?? 0) + dt * (1.1 + v * 0.56)
        if(working && this.beat > 1)
        {
            this.beat %= 1
            const slow = v < 3, many = slow ? 7 : 4
            for(let k = 0; k < many; k++) jet(3.06, 3.5 + k * 0.3, R(-0.05, 0.05), R(-0.3, 0.3), (slow ? 6.4 : 4.8) - k * (slow ? 0.65 : 0.9) + v * 0.12, R(-0.4, 0.4), { life: slow ? 6 : 4.4, size: slow ? 0.75 : 0.7, grow: slow ? 4.2 : 3.6, alpha: climb ? 0.92 : 0.85, tone: climb ? 0.66 + k * 0.05 : 0.8, fade: 0.9, ember: 1.6, drag: 1.15, rise: 1.0 })
        }
        if(!working && every('idle', 0.2)) jet(3.06, 3.5, 0, 0, 1.9, 0, { life: 4.6, size: 0.5, grow: 3.8, alpha: 0.52, tone: 0.86, drag: 0.8, rise: 0.8 })
        if(working && v < 3.4 && every('cocks', 0.09)) for(const s of [-1, 1]) jet(3.75, 0.42, s * 0.95, 0.9, 0.25, s * R(2.6, 4), { life: 1.7, size: 0.34, grow: 4.4, alpha: 0.6 * (1 - v / 4), tone: 1.06, drag: 2.2, rise: 0.5 })
        if(!working && Math.sin(t * 0.55) > 0.45 && every('valve', 0.06)) jet(-2.68, 3.45, 0, R(-0.3, 0.3), 6.5, R(-0.3, 0.3), { life: 1.7, size: 0.2, grow: 7, alpha: 0.5, tone: 1.08, drag: 1.9, rise: 1.1, fade: 1.6 })
        if(every('leak', 0.32)) jet(R(-2.4, 2.6), 0.45, R(-0.6, 0.6), 0, 0.2, R(-0.8, 0.8), { life: 1.6, size: 0.4, grow: 2.4, alpha: 0.24, tone: 1, drag: 1.4, rise: 0.35 })
        if(this.blow)
        {
            this.blowing += dt
            if(this.blow.some(([a, b]) => this.blowing > a && this.blowing < b) && every('blow', 0.05)) jet(-1.9, 3.4, 0.3, 0, 9, 0.8, { life: 1.5, size: 0.22, grow: 7, alpha: 0.75, tone: 1.1, drag: 2.4, rise: 0.9, fade: 1.7 })
            if(this.blowing > 2.2) this.blow = null
        }
    }

    update(dt, elapsed, player, wind)
    {
        if(!this.cars) return
        // conducción: frena para parar justo en la marca y arranca despacio
        const stop = this.stops[this.next], left = ((stop.s - this.s) % this.length + this.length) % this.length
        if(this.wait > 0)
        {
            this.wait -= dt; this.speed = 0
            if(this.wait <= 0) { this.next = (this.next + 1) % this.stops.length; this.onDepart?.(this.stops[this.next].name) }
        }
        else
        {
            const want = Math.min(CRUISE, Math.sqrt(2 * 0.7 * Math.max(0, left - 0.02)) + 0.05)
            this.speed += THREE.MathUtils.clamp(want - this.speed, -1.6 * dt, 0.55 * dt)
            if(left < 0.12 || left > this.length - 1) { if(this.speed < 1.2) { this.s = stop.s; this.speed = 0; this.wait = STOP; this.onArrive?.(stop.name) } }
        }
        const step = this.speed * dt
        this.s = (this.s + step) % this.length; this.travelled += step
        this.place()

        // ruedas y bielas
        const d = this.travelled, t0 = -d / (WR * S)
        this.cars.forEach(car => { for(const w of car.wheels) w.o.rotation.z = -d / w.r })
        const close = Math.hypot(this.boxes[0].x - player.position.x, this.boxes[0].z - player.position.z) < 90
        if(close) for(const [s, phase] of [['R', 0], ['L', Math.PI / 2]])
        {
            const m = motion(t0 + phase), put = (name, x, y, r) => { const o = this.rods[name + s]; if(o) { o.position.set(x * S, 0.2 + y * S, 0); o.rotation.z = r } }
            put('coupling', m.px, m.py, 0); put('connecting', m.px, m.py, m.phi); put('piston', m.hx, WR, 0); put('eccentric', m.ex, m.ey, m.er)
            put('link', LX, LY, m.lk); put('radius', 2.95 + m.v, 1.47, 0); put('lever', 2.95 + m.v, 1.47, m.lv)
        }
        this.beam.visible = day.night.value > 0.03

        // detalle y sombra según la distancia
        for(const car of this.cars)
        {
            const far = Math.hypot(car.group.position.x - player.position.x, car.group.position.z - player.position.z), simple = far > reach.lod + 16
            car.group.visible = far < 260
            for(const o of car.small) o.visible = far < 45
            if(simple !== car.simple) { car.simple = simple; for(const e of car.detail) { e.o.geometry = simple ? e.low : e.high } }
        }

        this.steam(dt, player)

        // viajero en la plataforma trasera del vagón
        if(this.rider)
        {
            const g = this.cars[this.seat].group, cc = Math.cos(g.rotation.y), nn = Math.sin(g.rotation.y), lx = -2.78
            player.position.set(g.position.x + lx * cc, 1.02, g.position.z - lx * nn); player.velocity.set(0, 0, 0); player.speed = 0
        }
    }
}
