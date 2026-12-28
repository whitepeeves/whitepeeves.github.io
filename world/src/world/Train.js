import * as THREE from 'three/webgpu'
import { smoothstep, positionLocal, color } from 'three/tsl'
import { STATION, LINES } from '../config.js'
import { lineSamples, halts } from './shapes.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadModel } from './glb.js'
import { Estacion, swing } from './Estacion.js'
import { RAIL_TOP, GAUGE } from './Via.js'
import { farGeometry, solidFar, shell } from './lod.js'
import { fillLoco, fillTender, fillBogie, fillCoach } from './Bajos.js'
import { plough } from './Quitanieves.js'
import { reach } from './Chunks.js'
import { day } from './daylight.js'
import { snow } from './snowcover.js'
import { pushOut } from '../game/Colliders.js'

// La estación de Coyote Junction y su tren: la Mikado RENFE 141F-2111 «Galicia», ténder de fuel y tres coches de 17 m,
// todo a tamaño real (blender/build_estacion.py, build_train.py y build_coches.py; medidas en estacion/README.md).
// Hay dos líneas (LINES, en config.js) y en cada una varios trenes repartidos para que ninguna espera pase de dos minutos.
// Paran en cada andén: los portillos que dan al andén se abren solos, se sube andando, se recorren los tres coches por
// dentro (también en marcha) y se puede uno sentar en cualquier banco. Los trenes son pura cuenta (Marcha); solo los
// cuatro más cercanos tienen máquina y coches de verdad (Convoy).
const STOP = 20, POOL = 4, SIGHT = 330
// cada vehículo: modelo, distancia al centro de la locomotora, medio empate, media caja y ruedas [nombre, radio]
const S = 1.2 / 1.668, K = GAUGE / 1.2 // locomotora y ténder se modelaron a vía de 1,2 m: K los devuelve a su tamaño
const DROP = RAIL_TOP - 0.2 * K // y apoya sus ruedas en el carril
const CARS = [
    { model: 'locomotive', gap: 0, wheelbase: 2.57, hw: 7.1, wheels: [['wheel_1', 0.78 * S], ['wheel_2', 0.78 * S], ['wheel_3', 0.78 * S], ['wheel_4', 0.78 * S], ['wheel_front', 0.43 * S], ['wheel_rear', 0.48 * S]] },
    { model: 'tender', gap: 11.5, wheelbase: 2.9, hw: 4.3, wheels: [1, 2, 3, 4].map(i => ['wheel_' + i, 0.465 * S]) },
    ...[24.5, 41.85, 59.2].map(gap => ({ model: 'coche', gap, wheelbase: 5.35, hw: 8.3, wheels: [1, 2, 3, 4].map(i => ['eje_' + i, 0.47]) })),
]
export const STOP_AT = 33.17 // de la locomotora al hueco entre los dos primeros coches, que para en medio del andén
const COACHES = [2, 3, 4], ENDS = [-1, 1]

// ── el coche por dentro (coordenadas del coche: x a lo largo, z a lo ancho; medidas de blender/build_coches.py) ──
const FLOOR = 1.2 + RAIL_TOP                     // piso
const WALL = 7.33, EDGE = 8.17, SIDE = 1.42      // testeros, barandilla de los balconcillos y costados
const LAP = 0.66                                 // largo de cada chapa entre coches: el hueco es de 1 m, así que se montan
const DOORWAY = 7.77                             // eje del hueco por el que se sube al balconcillo
const BAY = 14.7 - 1.9, PITCH = BAY / 9          // nueve ventanas, con dos bancos enfrentados en cada una
const BACKS = Array.from({ length: 10 }, (_, i) => -BAY / 2 + i * PITCH), WINDOWS = Array.from({ length: 9 }, (_, i) => -BAY / 2 + (i + 0.5) * PITCH)
const SOLIDS = [
    { x: 0, z: 1.44, hw: WALL + 0.06, hd: 0.06 }, { x: 0, z: -1.44, hw: WALL + 0.06, hd: 0.06 },       // costados
    ...ENDS.flatMap(e => ENDS.flatMap(s => [
        { x: e * WALL, z: s * 0.92, hw: 0.05, hd: 0.51 },                                              // testeros
        { x: e * EDGE, z: s * 0.94, hw: 0.04, hd: 0.46 },                                              // barandillas de los balconcillos
        { x: e * DOORWAY, z: s * 1.42, hw: 0.4, hd: 0.05, gate: s, end: e },                           // portillos
    ])),
    ...ENDS.map(e => ({ x: e * WALL, z: 0, hw: 0.04, hd: 0.41, door: e })),
    ...ENDS.map(e => ({ x: e * EDGE, z: 0, hw: 0.04, hd: 0.5, tail: e })),                             // cadena en las puntas del tren
    ...ENDS.flatMap(e => ENDS.map(s => ({ x: e * 8.7, z: s * 0.5, hw: 0.5, hd: 0.05, bridge: e }))),   // pasamanos de cuerda entre coches
].map(b => ({ rot: 0, ...b })), BENCH = [
    ...BACKS.flatMap((x, i) => ENDS.map(s => ({ x: i === 0 ? x + 0.23 : i === 9 ? x - 0.23 : x, z: s * 0.85, hw: i % 9 ? 0.46 : 0.26, hd: 0.49 }))), // bancos
].map(b => ({ rot: 0, ...b }))
// asientos: dos plazas por banco, mirando a la ventana de enfrente
const BENCHES = WINDOWS.flatMap(x => ENDS.flatMap(d => ENDS.flatMap(s => [0.6, 1.1].map(w => ({ lx: x + d * 0.47, lz: s * w, turn: -d * Math.PI / 2, y: 1.6475 + RAIL_TOP, ex: x })))))
// los tres coches: segunda (bancos corridos), restaurante y salón de primera, con sus muebles (blender/build_vagones.py)
const box = (x, z, hw, hd) => ({ rot: 0, x, z, hw, hd }), across = (x, half) => ENDS.flatMap(d => ENDS.map(s => ({ lx: x + d * half, lz: s * 0.94, turn: -d * Math.PI / 2, y: 1.66 + RAIL_TOP, ex: x + d * half })))
const SALONS = {
    segunda: { solids: [...SOLIDS, ...BENCH], seats: BENCHES },
    restaurante: { solids: [...SOLIDS, ...WINDOWS.slice(0, 7).flatMap(x => ENDS.map(s => box(x, s * 0.97, 0.71, 0.38))), box(5.2, 1.05, 1.6, 0.4), box(5.9, -1.14, 0.8, 0.24), box(4.22, -1.08, 0.46, 0.28)], seats: [...WINDOWS.slice(0, 7).flatMap(x => across(x, 0.5)), ...[3.95, 4.5].map(x => ({ lx: x, lz: -0.95, turn: Math.PI, y: 1.9 + RAIL_TOP, ex: x }))] },
    primera: { solids: [...SOLIDS, ...[1, 3, 5].flatMap(i => ENDS.map(s => box(WINDOWS[i], s * 0.98, 1.08, 0.37))), box(WINDOWS[7], -1.04, 1.1, 0.34), box(WINDOWS[7] + 0.08, 1.05, 1.12, 0.33)], seats: [...[1, 3, 5].flatMap(i => across(WINDOWS[i], 0.74)), ...[-0.63, 0, 0.63].map(q => ({ lx: WINDOWS[7] + q, lz: -0.98, turn: 0, y: 1.71 + RAIL_TOP, ex: WINDOWS[7] + q }))] },
}
const SALON = { 2: 'segunda', 3: 'restaurante', 4: 'primera' }
// lo que necesita saber de los coches quien viaja en ellos (gente/Viajes.js)
export const INTERIOR = { COACHES, GAPS: COACHES.map(c => CARS[c].gap), BASE: CARS[2].wheelbase, DOORWAY, WALL, FLOOR, seatsOf: (c) => SALONS[SALON[c]].seats }
const last = (c, e) => (c === COACHES[0] && e > 0) || (c === COACHES[2] && e < 0)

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

// ── Una línea: su trazado, sus paradas y el horario de sus trenes ──
class Linea
{
    constructor(spec, k)
    {
        this.id = spec.id; this.index = k; this.name = spec.name; this.cruise = spec.cruise
        this.track = lineSamples(k, 1).slice(0, -1); this.length = this.track.length
        // paradas: en cada andén, con el vagón delante de él
        this.stops = halts().filter(h => h.line === k).map(h =>
        {
            let best = 0, d = Infinity
            this.track.forEach((p, i) => { const e = Math.hypot(p.x - h.x, p.z - h.z); if(e < d) { d = e; best = i } })
            // en el pueblo, la locomotora asoma por la nave; en los apeaderos, el hueco entre los dos primeros coches queda en medio del andén; en la ciudad cabe el tren entero
            return { s: (best + (h.main ? 23.5 : h.city ? 30 : 33.17)) % this.length, name: h.name, main: h.main, city: h.city, nx: h.nx, nz: h.nz }
        }).sort((a, b) => a.s - b.s)
        // horario: un tren de prueba da una vuelta entera y los demás salen en la misma vuelta, a intervalos iguales
        const home = Math.max(0, this.stops.findIndex(q => q.main || q.city)), test = new Marcha(this, 0); Object.assign(test, { s: this.stops[home].s, next: home, wait: STOP }); this.trains = []
        this.book = []; let laps = 0; for(let t = 0; t < 40000; t++) { if(t % 4 === 0) this.book.push([test.s, test.next, test.speed, test.wait]); const was = test.wait; test.advance(0.1); if(test.next === home && test.wait > 0 && was <= 0) { laps = 1; break } }
        this.lap = this.book.length * 0.4; this.trains = Array.from({ length: spec.trains }, (_, i) => new Marcha(this, i)); this.phase(0)
    }
    phase(at) { const n = this.book.length; this.trains.forEach((m, i) => m.set(this.book[Math.round(at + i / this.trains.length * n) % n])) }
    // coloca un tren en el punto s (partida guardada) y los demás, a su distancia de siempre
    resume(s)
    {
        let best = 0, d = Infinity; this.book.forEach((b, i) => { const e = Math.abs(((b[0] - s) % this.length + this.length * 1.5) % this.length - this.length / 2); if(e < d - 1e-6) { d = e; best = i } })
        this.phase(best); return this.trains[0]
    }
    at(s)
    {
        const n = this.length, k = ((s % n) + n) % n, i = Math.floor(k), a = this.track[i], b = this.track[(i + 1) % n], t = k - i
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
    }
}

// Un tren en su línea: por dónde va, a qué velocidad y a qué parada
class Marcha
{
    constructor(line, i) { this.line = line; this.i = i; this.s = 0; this.next = 0; this.speed = 0; this.wait = 0; this.travelled = 0; this.convoy = null }
    set([s, next, speed, wait]) { if(this.line.corte?.m === this) this.line.corte = null; this.corte = null; this.s = s; this.next = next; this.speed = speed; this.wait = wait }
    get stop() { return this.line.stops[this.next] }
    // conducción: frena para parar justo en la marca, arranca despacio y no se echa encima del tren de delante
    advance(dt)
    {
        const L = this.line, stop = this.stop, left = ((stop.s - this.s) % L.length + L.length) % L.length; this.event = null
        // vía cortada (Sucesos.asalto): los demás trenes de la línea esperan, y así el horario sigue repartido cuando se reanuda
        if(L.corte && L.corte.m !== this && L.corte.parado && (!this.convoy || this.wait > 0)) { if(this.wait > 0) this.speed = 0; return 0 }
        if(this.wait > 0)
        {
            this.wait -= dt; this.speed = 0
            if(this.wait <= 0) { this.next = (this.next + 1) % L.stops.length; this.event = 'depart' }
        }
        else
        {
            let want = Math.min(L.cruise, Math.sqrt(2 * 0.7 * Math.max(0, left - 0.02)) + 0.05); const ahead = L.trains[(this.i + 1) % L.trains.length]
            if(ahead && ahead !== this) { const gap = ((ahead.s - this.s) % L.length + L.length) % L.length; if(gap > 1) want = Math.min(want, Math.sqrt(2 * 0.6 * Math.max(0, gap - 92))) }
            if(this.corte) { const gap = ((this.corte.s - this.s) % L.length + L.length) % L.length; if(gap < 0.2 || gap > L.length - 3) { this.speed = 0; this.corte.parado = true; return 0 } want = Math.min(want, Math.sqrt(2 * 1.1 * Math.max(0, gap - 0.05)) + 0.05) }
            this.speed += THREE.MathUtils.clamp(want - this.speed, -1.6 * dt, 0.55 * dt)
            if(left < 0.12 || left > L.length - 1) { if(this.speed < 1.2) { this.s = stop.s; this.speed = 0; this.wait = STOP; this.event = 'arrive' } }
        }
        const step = this.speed * dt; this.s = (this.s + step) % L.length; this.travelled += step; return step
    }
}

// ── La máquina, el ténder y los tres coches de uno de los trenes ──
class Convoy
{
    constructor({ scene, colliders, vapour, owner })
    {
        this.scene = scene; this.colliders = colliders; this.vapour = vapour; this.owner = owner; this.m = null
        this.boxes = CARS.map(({ hw }) => { const b = { x: 0, z: -900, hw, hd: 1.5, rot: 0, h: 4.3, lid: 4.7, moving: true, off: true }; colliders.boxes.push(b); return b })
        this.side = 1                                  // lado del andén, en el eje z de los coches
        this.gates = CARS.map(() => [0, 0]); this.landing = CARS.map(() => [false, false]); this.doors = CARS.map(() => [0, 0])
    }

    // el tren al que da cuerpo, o ninguno
    bind(m)
    {
        if(this.m) this.m.convoy = null
        this.m = m; if(!m) this.rider = null; for(const b of this.boxes) { b.off = !m; if(!m) { b.x = 0; b.z = 9000 } } if(this.cars) for(const c of this.cars) c.group.visible = false
        if(!m) return
        m.convoy = this; this.ready = undefined; this.last = null; this.hinges = {}; for(const c of COACHES) { this.gates[c].fill(0); this.doors[c].fill(0) }
        this.place(); this.face()
    }
    get s() { return this.m.s } get speed() { return this.m.speed } get wait() { return this.m.wait } set wait(v) { this.m.wait = v } get travelled() { return this.m.travelled }
    // a d metros por delante (o por detrás) del centro de la locomotora, por la vía
    on(d) { return this.m.on ? this.m.on(d) : this.m.line.at(this.m.s + d) }
    get track() { return this.m.line.track } get length() { return this.m.line.length }
    at(s) { return this.m.line.at(s) }

    build(byName, slim, salons, strip)
    {
        this.cars = CARS.map(spec =>
        {
            const model = byName[spec.model].clone(true), index = CARS.indexOf(spec)
            const group = new THREE.Group(), coach = spec.model === 'coche'; group.add(model); group.userData.noShelter = true; this.scene.add(group)
            if(coach) model.position.y = RAIL_TOP; else { model.scale.setScalar(K); model.position.y = DROP }
            if(!coach) { const g = new THREE.Group(); g.position.y = RAIL_TOP; for(const k of ['extra_', 'luces_']) { const o = byName.extras.getObjectByName(k + spec.model); if(o) g.add(o.clone(true)) } group.add(g) }
            // los bojes giran con la curva y arrastran sus ejes
            model.updateMatrixWorld(true); const bogies = coach ? [1, 2].map(i => { const o = model.getObjectByName('bogie_' + i); for(const e of [2 * i - 1, 2 * i]) o.attach(model.getObjectByName('eje_' + e)); return { o, at: o.position.x } }) : []
            const wheels = spec.wheels.map(([name, r]) => ({ o: model.getObjectByName(name), r: coach ? r : r * K })).filter(w => w.o), detail = [], small = []
            if(coach && salons && SALON[index] !== 'segunda') strip(model)
            group.traverse(o => { if(o.isMesh) { const low = slim(o.geometry); if(low) detail.push({ o, high: o.geometry, low }); if(/dirt/.test(o.material.name)) small.push(o) } })
            if(coach) { fillCoach(group); for(const b of bogies) fillBogie(b.o) } else (spec.model === 'tender' ? fillTender : fillLoco)(group)
            if(spec.model === 'locomotive') { this.plough = plough(); group.add(this.plough) }
            if(coach && salons) { const inner = salons.getObjectByName(SALON[index]).clone(true); inner.position.y += RAIL_TOP; group.add(inner); small.push(inner) }
            const find = (n) => coach ? ['detras', 'delante'].map(e => model.getObjectByName(`${n}_${e}`)) : null
            // cada hoja gira en su bisagra: al comprimir el modelo, el origen de la pieza se quedó en el centro y daba vueltas como una puerta giratoria
            const hung = (o, i) => { if(!o) return null; const e = ENDS[i], pin = new THREE.Group(); pin.position.set(e * WALL, 0, -e * 0.4); model.add(pin); model.updateMatrixWorld(true); pin.attach(o); return pin }
            return { group, model, wheels, bogies, detail, small, simple: false, leaves: find('puerta')?.map(hung), chains: find('cadena') }
        })
        this.buildGates()
        const loco = this.cars[0].model
        this.rods = Object.fromEntries(['coupling', 'connecting', 'piston', 'eccentric', 'link', 'radius', 'lever'].flatMap(n => ['R', 'L'].map(s => [n + s, loco.getObjectByName(`rod_${n}_${s}`)])))
        // faro: un haz que se enciende al anochecer
        const beam = new THREE.CylinderGeometry(3.4, 0.16, 30, 24, 1, true); beam.rotateZ(-Math.PI / 2); beam.translate(15, 0, 0)
        const ray = new THREE.MeshBasicNodeMaterial({ color: '#fff0c8', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        ray.opacityNode = day.night.mul(0.16).mul(smoothstep(30, 1, positionLocal.x))
        this.beam = new THREE.Mesh(beam, ray); this.beam.position.set(4.3, 3.19, 0); this.beam.rotation.z = -0.07; this.beam.renderOrder = 8; loco.add(this.beam)
        for(const c of this.cars) c.group.visible = false
    }

    place()
    {
        for(let c = 0; c < CARS.length; c++)
        {
            // cada coche se apoya en dos puntos de la vía: gira como con sus bojes
            const w = CARS[c].wheelbase, s = -CARS[c].gap, f = this.on(s + w), b = this.on(s - w), x = (f.x + b.x) / 2, z = (f.z + b.z) / 2, yaw = Math.atan2(-(f.z - b.z), f.x - b.x)
            const box = this.boxes[c]; box.x = x; box.z = z; box.rot = yaw
            const car = this.cars?.[c]
            if(car) { car.group.position.set(x, 0, z); car.group.rotation.set(Math.sin(this.travelled * 1.3 + c) * 0.0025 * Math.min(1, this.speed), yaw, 0, 'YXZ'); for(const g of car.bogies) { const p = this.on(s + g.at + 1.15), q = this.on(s + g.at - 1.15); g.o.rotation.y = Math.atan2(-(p.z - q.z), p.x - q.x) - yaw } }
        }
    }

    // portillos de forja en los balconcillos y pasarela de chapa entre coche y coche
    buildGates()
    {
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#1d1f22', metalness: 0.75, roughness: 0.42 }), brass = new THREE.MeshStandardNodeMaterial({ color: '#c39a4e', metalness: 0.9, roughness: 0.3 })
        iron.userData.snow = brass.userData.snow = 'coach'
        const bar = (r, l, x, y, along) => { const g = new THREE.CylinderGeometry(r, r, l, 8); if(along) g.rotateZ(Math.PI / 2); g.translate(x, y, 0); return g }, W = 0.7
        const frame = mergeGeometries([bar(0.017, 0.92, 0, 0.5), bar(0.015, 0.92, -W, 0.5), bar(0.017, W, -W / 2, 0.96, true), bar(0.011, W, -W / 2, 0.72, true), bar(0.013, W, -W / 2, 0.08, true), ...[1, 2, 3, 4, 5].map(k => bar(0.008, 0.66, -W * k / 6, 0.4)), ...[1, 3, 5].map(k => { const g = new THREE.TorusGeometry(0.07, 0.007, 5, 14); g.translate(-W * k / 6, 0.84, 0); return g })])
        const knob = new THREE.SphereGeometry(0.03, 10, 8); knob.translate(-W, 1.0, 0)
        // de cada balconcillo sale su chapa estriada, fija a su coche: en medio se montan una sobre otra y en curva resbalan entre sí
        const plate = [new THREE.BoxGeometry(LAP, 0.014, 0.86)]; for(let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(0.014, 0.006, 0.8); g.translate(-LAP / 2 + 0.07 + i * (LAP - 0.12) / 5, 0.009, 0); plate.push(g) }
        // la bisagra: un tubo con sus dos orejas sobre el borde del piso
        const pin = new THREE.CylinderGeometry(0.013, 0.013, 0.88, 8); pin.rotateX(Math.PI / 2); pin.translate(-LAP / 2, 0.006, 0); plate.push(pin); for(const q of ENDS) { const g = new THREE.BoxGeometry(0.09, 0.012, 0.1); g.translate(-LAP / 2 - 0.05, 0.003, q * 0.3); plate.push(g) }
        // cuerdas de un poste a otro, de largo 1 y con su comba, y el gancho de cada punta
        const sheet = mergeGeometries(plate), rope = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.5, -0.2, 0), new THREE.Vector3(1, 0, 0)), 14, 0.012, 7), hook = new THREE.TorusGeometry(0.024, 0.006, 6, 14)
        const hemp = new THREE.MeshStandardNodeMaterial({ color: '#8a6d45', roughness: 0.95 }), tread = new THREE.MeshStandardNodeMaterial({ color: '#34373a', metalness: 0.6, roughness: 0.55 }); hemp.userData.snow = tread.userData.snow = false // se pisa y se mueve: ahí no cuaja
        for(const c of COACHES)
        {
            const car = this.cars[c]; car.gates = []; car.gangway = null
            for(const e of ENDS)
            {
                for(const side of ENDS)
                {
                    const pivot = new THREE.Group(); pivot.position.set(e * 8.11, FLOOR, side * 1.4); pivot.scale.x = e
                    for(const [g, m] of [[frame, iron], [knob, brass]]) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = m === iron; mesh.receiveShadow = true; pivot.add(mesh) }
                    pivot.userData = { side, e }; car.group.add(pivot); car.gates.push(pivot)
                }
                // entre coches se quita la cadena
                if(!last(c, e) && car.chains?.[e > 0 ? 1 : 0]) car.chains[e > 0 ? 1 : 0].visible = false
            }
            if(c !== COACHES[2])
            {
                // [0] la chapa de este coche (la de abajo) y [1] la del siguiente
                const add = (g, m) => { const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; car.gangway.add(mesh); return mesh }
                car.gangway = new THREE.Group(); car.plates = [add(sheet, tread), add(sheet, tread)]
                car.ropes = ENDS.flatMap(side => [0.97, 0.6].map(y => ({ side, y, line: add(rope, hemp), hooks: [add(hook, iron), add(hook, iron)] })))
                car.group.add(car.gangway)
            }
        }
    }

    // la unión entre dos coches, en coordenadas del primero: cada chapa sigue recta con su coche y cada cuerda va de poste a poste
    bridge()
    {
        for(const c of COACHES.slice(0, 2))
        {
            const { gangway: g, plates, ropes } = this.cars[c]; g.visible = this.near; if(!g.visible) continue
            const to = (x, z) => { const w = this.world(c + 1, x, z); return this.local(c, w.x, w.z) }, turn = this.boxes[c + 1].rot - this.boxes[c].rot
            const lip = 8.17 + LAP / 2; plates[0].position.set(-lip, FLOOR + 0.004, 0); plates[0].rotation.y = Math.PI
            const [px, pz] = to(lip, 0); plates[1].position.set(px, FLOOR + 0.021, pz); plates[1].rotation.y = turn
            for(const { side, y, line, hooks } of ropes)
            {
                const ax = -8.17, az = side * 0.48, [bx, bz] = to(8.17, side * 0.48); line.position.set(ax, FLOOR + y, az); line.rotation.y = Math.atan2(az - bz, bx - ax); line.scale.set(Math.hypot(bx - ax, bz - az), 1, 1)
                hooks[0].position.set(ax, FLOOR + y, az); hooks[1].position.set(bx, FLOOR + y, bz)
            }
        }
    }

    // coordenadas del coche y del mundo
    local(c, x, z) { const b = this.boxes[c], dx = x - b.x, dz = z - b.z, k = Math.cos(b.rot), n = Math.sin(b.rot); return [dx * k - dz * n, dx * n + dz * k] }
    world(c, lx, lz) { const b = this.boxes[c], k = Math.cos(b.rot), n = Math.sin(b.rot); return { x: b.x + lx * k + lz * n, z: b.z - lx * n + lz * k } }

    // coche en el que va el jugador (0 si no va en ninguno)
    aboard(p)
    {
        if(!this.cars || !this.m || p.y < 0.74 || p.y > 3.6) return 0
        for(const c of COACHES)
        {
            if(Math.abs(p.x - this.boxes[c].x) > 10 || Math.abs(p.z - this.boxes[c].z) > 10) continue
            const [x, z] = this.local(c, p.x, p.z), ax = Math.abs(x), az = Math.abs(z)
            if((ax < 8.24 && az < SIDE + 0.03) || (ax < 8.7 && az < 0.55 && !last(c, Math.sign(x))) || (ax > WALL && ax < 8.2 && az < 1.66 && this.way(c, x, z))) return c
        }
        return 0
    }

    // ¿está abierto el portillo de esa esquina?
    way(c, lx, lz) { return this.stopped && Math.sign(lz) === this.side && this.gates[c][lx > 0 ? 1 : 0] > 0.5 }

    // piso de los coches y de sus estribos
    floorAt(x, z, y)
    {
        if(this.m && y > -0.5) for(const c of COACHES)
        {
            if(Math.abs(x - this.boxes[c].x) > 10 || Math.abs(z - this.boxes[c].z) > 10) continue
            const [lx, lz] = this.local(c, x, z), ax = Math.abs(lx), az = Math.abs(lz)
            if(y > 0.74 && ((ax < 8.24 && az < SIDE) || (ax < 8.74 && az < 0.5 && !last(c, Math.sign(lx))))) return FLOOR
            // los tres peldaños del estribo (0,56 · 0,88 · 1,20); entre ellos y el andén queda el hueco, que se salva de una zancada
            // fuera de los andenes, el revisor pone una banqueta delante del estribo
            if(this.m.corte && ax > WALL - 0.05 && ax < 8.25 && az >= 1.98 && az < 2.5 && this.way(c, lx, lz)) return y > 0.45 ? 0.56 : 0.29
            if(ax > WALL - 0.02 && ax < 8.22 && az >= SIDE - 0.1 && az < 2.2 && this.way(c, lx, lz)) { if(az > 1.66) return y > 0.7 ? 0.9 : 0.56; return y > 0.8 ? 1.2 : y > 0.5 ? 0.88 : 0.56 }
        }
        return null
    }

    get stopped() { return this.speed < 0.15 }
    get open() { return this.stopped && COACHES.some(c => this.gates[c].some(g => g > 0.5)) }

    // paredes, bancos, barandillas y puertas; ayuda a enfilar los huecos estrechos
    confine(p, radius, aboard, feet)
    {
        if(!this.cars || !this.m) return
        const r = 0.2
        for(const c of COACHES)
        {
            if(aboard ? Math.abs(c - aboard) > 1 : !this.stopped) continue
            if(Math.abs(p.x - this.boxes[c].x) > 12 || Math.abs(p.z - this.boxes[c].z) > 12) continue
            const [lx, lz] = this.local(c, p.x, p.z), q = { x: lx, z: lz }, ax = Math.abs(lx), az = Math.abs(lz), was = this.last?.c === c ? this.last : { x: lx, z: lz }
            if(ax > 9.4 || az > 3.2 || (!aboard && (feet < 0.35 || feet > 4.2))) { if(this.last?.c === c) this.last = null; continue }
            // hacia el estribo abierto: se centra solo entre los pasamanos
            if(this.way(c, lx, lz) && az > SIDE - 0.1 && az < 2.9 && Math.abs(ax - DOORWAY) < 0.95 && az < Math.abs(was.z)) q.x += (Math.sign(lx) * DOORWAY - lx) * 0.16
            // y hacia la puerta del salón, la pasarela y el pasillo
            if(aboard === c && ax > 6.6 && az < 0.75 && Math.abs(lx - was.x) > Math.abs(lz - was.z)) q.z *= 0.88
            if(aboard === c && ax <= 6.6 && Math.abs(lx - was.x) > Math.abs(lz - was.z) * 1.2) q.z *= 0.93
            for(const b of SALONS[SALON[c]].solids)
            {
                if(b.gate !== undefined && b.gate === this.side && this.gates[c][b.end > 0 ? 1 : 0] > 0.4 && this.stopped) continue
                if(b.door !== undefined && this.doors[c][b.door > 0 ? 1 : 0] > 0.35) continue
                if(b.tail !== undefined && !last(c, b.tail)) continue
                if(b.bridge !== undefined && last(c, b.bridge)) continue
                pushOut(b, q, r)
            }
            this.last = { c, x: q.x, z: q.z }
            const w = this.world(c, q.x, q.z); p.x = w.x; p.z = w.z
        }
    }

    // asientos cercanos
    seats(p)
    {
        const c = this.aboard(p); if(!c) return []
        const [lx] = this.local(c, p.x, p.z)
        return SALONS[SALON[c]].seats.filter((s, i) => Math.abs(s.lx - lx) < 1.6 && !this.m.folk?.some(q => q.trip?.coach === c && q.trip.place === i)).map(s => this.follow({ ...s, coach: c, convoy: this }))
    }
    follow(seat)
    {
        if(!seat.coach) return seat
        const w = this.world(seat.coach, seat.lx, seat.lz), e = this.world(seat.coach, seat.ex, 0)
        seat.x = w.x; seat.z = w.z; seat.rot = this.boxes[seat.coach].rot + seat.turn; seat.exit = e
        return seat
    }

    // encuadre: dentro del salón la cámara no atraviesa las paredes
    room(p)
    {
        const c = this.aboard(p); if(!c) return null
        const b = this.boxes[c], [lx] = this.local(c, p.x, p.z)
        return Math.abs(lx) < WALL ? { x: b.x, z: b.z, rot: b.rot, hx: 7.2, hz: 1.3, y0: FLOOR + 0.12, y1: 3.72 } : null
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
        const jet = (x, y, z, vx, vy, vz, o) => { x *= K; z *= K; y = y * K + DROP; o.size *= 1.3; return V.emit(loco.position.x + x * c + z * n, y, loco.position.z - x * n + z * c, (vx + v * 0.6) * c + vz * n, vy, -(vx + v * 0.6) * n + vz * c, o) }
        const every = (name, gap) => { const k = this.timers ??= {}; k[name] = (k[name] ?? 0) - dt; if(k[name] > 0) return false; k[name] = gap; return true }

        const working = this.wait <= 0 && v > 0.05, climb = working && v < this.m.line.cruise * 0.92 // cuando tira, humo más denso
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

    // a qué lado queda el andén de la parada y qué puertas caen delante de él
    face()
    {
        const b = this.boxes[3], h = this.m.corte ?? this.m.stop
        this.side = Math.sign(h.nx * Math.sin(b.rot) + h.nz * Math.cos(b.rot)) || 1
        for(const c of COACHES) ENDS.forEach((e, i) => { const w = this.world(c, e * DOORWAY, this.side * 2.6); this.landing[c][i] = !!this.m.corte || this.owner.platform(w.x, w.z) != null })
    }

    // portillos y puertas: se abren al parar, y las del salón también cuando uno se acerca
    swing(dt, player, c)
    {
        const ready = this.stopped && (this.wait > 2.2 || !!this.m.corte?.parado && (this.m.corte.sale ?? 9) > 2.2), p = player.position
        if(ready !== this.ready) { this.ready = ready; if(ready) this.face(); if(this.near) this.owner.onDoor?.() }
        this.near = COACHES.some(k => Math.abs(p.x - this.boxes[k].x) < 26 && Math.abs(p.z - this.boxes[k].z) < 26)
        // no arranca con nadie en el estribo
        if(c && this.wait > 0 && this.wait < 2.8 && Math.abs(this.local(c, p.x, p.z)[1]) > 1.2 && Math.abs(this.local(c, p.x, p.z)[0]) > WALL) this.wait = 2.8
        for(const k of COACHES)
        {
            const car = this.cars[k], [lx, lz] = this.near ? this.local(k, p.x, p.z) : [99, 99], d = this.doors[k], g = this.gates[k]
            ENDS.forEach((e, i) =>
            {
                // el revisor va abriendo y cerrando los portillos uno detrás de otro
                const m = (this.hinges ??= {})[`${k}${i}`] ??= { gate: { open: 0 }, door: { open: 0 }, wait: 0, side: 1 }, go = ready && this.landing[k][i]
                if(go !== m.go) { m.go = go; m.wait = ((k - 2) * 2 + i) * 0.13 } m.wait -= dt; if(m.wait <= 0) swing(m.gate, go ? 1 : 0, go ? 4.2 : 5, dt); g[i] = m.gate.open
                // la puerta del salón, solo para quien pasa: abre hacia dentro, pegada al costado del pasillo, y así deja libre el balconcillo
                const reach = Math.hypot(Math.max(0, Math.abs(lz) - 0.3), lx - e * WALL), want = p.y > 1 && reach < (m.want ? 2.3 : 1.95) || !!this.m.folk?.some(q => q.trip?.at && q.trip.coach === k && Math.abs(q.trip.at.x - e * WALL) < 1.35 && Math.abs(q.trip.at.z) < 0.9)
                if(want !== m.want) { m.want = want; if(this.near && reach < 4) this.owner.onDoor?.() } swing(m.door, want ? 1 : 0, want ? 7 : m.door.open < 0.12 ? 4.5 : 3, dt); d[i] = m.door.open
                const o = car.leaves?.[i]; if(o) o.rotation.y = -d[i] * 1.5 * m.side
            })
            for(const o of car.gates) { const a = o.userData.side === this.side ? g[o.userData.e > 0 ? 1 : 0] : 0; o.rotation.y = -a * 1.5 * o.userData.side * o.userData.e; o.visible = this.near }
        }
        this.bridge()
        // parado, los estribos quedan libres; en marcha, el coche entero es sólido por fuera
        for(const k of COACHES) { const box = this.boxes[k]; box.hw = this.stopped ? 7.2 : 8.3; box.h = c ? 0 : 4.3 }
    }

    update(dt, elapsed, player, rig)
    {
        const m = this.m; if(!m || !this.cars) return
        const c = this.aboard(player.position), old = c ? { ...this.boxes[c] } : null
        const step = m.advance(dt)
        this.place()
        if(m.event === 'arrive') { this.face(); this.owner.arrive(this, m.stop.name) } else if(m.event === 'depart') this.owner.depart(this, m.stop.name)
        // el coche se lleva consigo a quien va dentro (y a su cámara)
        if(c && step !== 0)
        {
            const b = this.boxes[c], yaw = b.rot - old.rot, k = Math.cos(yaw), n = Math.sin(yaw)
            const move = (p) => { const dx = p.x - old.x, dz = p.z - old.z; p.x = b.x + dx * k + dz * n; p.z = b.z - dx * n + dz * k }
            player.carry(move, yaw); rig?.carry(move, yaw)
        }
        this.rider = c ? player : null
        this.swing(dt, player, c)

        // ruedas y bielas
        const d = this.travelled, t0 = -d / WR
        this.cars.forEach(car => { for(const w of car.wheels) w.o.rotation.z = -d / w.r })
        const close = Math.hypot(this.boxes[0].x - player.position.x, this.boxes[0].z - player.position.z) < 90
        if(close) for(const [s, phase] of [['R', 0], ['L', Math.PI / 2]])
        {
            const m = motion(t0 + phase), put = (name, x, y, r) => { const o = this.rods[name + s]; if(o) { o.position.set(x * S, 0.2 + y * S, 0); o.rotation.z = r } }
            put('coupling', m.px, m.py, 0); put('connecting', m.px, m.py, m.phi); put('piston', m.hx, WR, 0); put('eccentric', m.ex, m.ey, m.er)
            put('link', LX, LY, m.lk); put('radius', 2.95 + m.v, 1.47, 0); put('lever', 2.95 + m.v, 1.47, m.lv)
        }
        { const slot = this.owner.convoys.indexOf(this) * 3; COACHES.forEach((c, i) => { const b = this.boxes[c]; snow.coaches[slot + i].value.set(b.x, b.z, Math.cos(b.rot), Math.sin(b.rot)) }) }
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
    }
}

// ── Todos los trenes de la isla, y la estación del pueblo. De puertas afuera se comporta como «el tren»: el que lleva al jugador o el que tiene más cerca ──
export class Train
{
    constructor({ scene, colliders, vapour, railway })
    {
        this.scene = scene; this.colliders = colliders; this.vapour = vapour; this.railway = railway
        // en la isla enorme no hay estación del pueblo ni líneas de serie: todo es del Ferrocarril que tiende el jugador (gran)
        if(globalThis.__ISLA) this.station = { ready: true, room: null, roomId: '', group: new THREE.Group(), data: { smoke: [] }, floorAt: () => null, load: async () => {}, yard: async () => {}, update() {} }
        else this.station = new Estacion({ scene, colliders, x: STATION.x, z: STATION.z, loadModel, loadTexture: railway.loadTexture, luz: railway.luz, simplify: farGeometry, detail: reach.near,
            loadJson: name => fetch(`${import.meta.env.BASE_URL}models/${name}.json`).then(r => r.json()) })
        this.lines = LINES.map((l, k) => new Linea(l, k)); this.trains = this.lines.flatMap(l => l.trains); this.gran = null // el Gran Ferrocarril (Ferrocarril.js), con sus trenes aparte
        this.convoys = Array.from({ length: POOL }, () => new Convoy({ scene, colliders, vapour, owner: this })); this.cur = this.convoys[0]; this.cur.bind(this.trains[0] ?? null); this.clock = 9
    }

    async load()
    {
        const [models, light] = await Promise.all([Promise.all(['locomotive', 'tender', 'coche', 'tren_detalles'].map(loadModel)), this.railway.luz.bake('estacion_coche'), this.station.load(), this.railway.ready])
        const dress = (root) => root.traverse(o =>
        {
            if(!o.isMesh) return
            const flat = /glow|dirt/.test(o.material.name)
            o.castShadow = !flat; o.receiveShadow = true
            if(o.material.name === 'dirt') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })
            if(o.material.map) o.material.map.anisotropy = 8
        })
        for(const [x, y, z] of this.station.data.smoke) this.vapour?.chimney(this.station.group, x, y, z)
        await this.station.yard(this.railway.via)
        const byName = Object.fromEntries(['locomotive', 'tender', 'coche'].map((n, i) => [n, models[i].scene]))
        dress(byName.locomotive); dress(byName.tender); for(const k of ['locomotive', 'tender']) byName[k].traverse(o => { if(o.material && !o.material.transparent) o.material.userData.snow = 'rides' }); this.railway.luz.dress(byName.coche, light, false)
        byName.coche.traverse(o => { if(o.material && !o.material.transparent) o.material.userData.snow = 'coach' }) // bajo techo no se nieva
        // piezas que visten la máquina y el ténder (tuberías, faroles, herramientas, barandillas), a tamaño real
        byName.extras = this.railway.luz.dress(models[3].scene, null, false); byName.extras.traverse(o => { if(o.material && !/glow/.test(o.material.name)) o.material.userData.snow = 'coach' })
        this.glaze(byName.locomotive)
        const made = new Map(), slim = g => { if(!made.has(g)) made.set(g, solidFar(g)); return made.get(g) }
        // los interiores comparten los materiales de las casas: los alumbran las mismas lámparas (Interiors)
        const salons = await loadModel('vagones').then(({ scene: root }) => { root.updateMatrixWorld(true); root.traverse(o => { if(!o.isMesh) return; o.material = this.interiors.inside(o.material.userData.lib ?? o.material.name); o.castShadow = false; o.receiveShadow = true; if(o.material.transparent) o.renderOrder = 5 }); return root }).catch(e => { console.warn('coches', e); return null })
        for(const c of this.convoys) c.build(byName, slim, salons, model => this.strip(model))
        this.ready = true
    }

    // las ventanas de la cabina compartían material con los faros y parecían de papel: se les pone cristal
    glaze(root)
    {
        const lunas = new THREE.MeshStandardNodeMaterial({ color: '#b9c7c5', roughness: 0.1, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }); lunas.name = 'glass'; lunas.emissiveNode = color('#ffb45e').mul(day.night).mul(0.35)
        root.updateMatrixWorld(true); const v = new THREE.Vector3(), found = []; root.traverse(o => { if(o.isMesh && /glow/.test(o.material.name)) found.push(o) })
        for(const o of found)
        {
            const p = o.geometry.attributes.position, ix = o.geometry.index?.array; if(!ix) continue
            const cab = [], rest = []; for(let i = 0; i < ix.length; i += 3) { v.set(0, 0, 0); for(let k = 0; k < 3; k++) { v.x += p.getX(ix[i + k]) / 3; v.y += p.getY(ix[i + k]) / 3; v.z += p.getZ(ix[i + k]) / 3 } v.applyMatrix4(o.matrixWorld); (v.x < -4.3 * S && v.y > 0.2 + 2.85 * S ? cab : rest).push(ix[i], ix[i + 1], ix[i + 2]) }
            if(!cab.length) continue
            const g = o.geometry.clone(); g.setIndex(cab); const pane = new THREE.Mesh(g, lunas); pane.renderOrder = 5; pane.userData.pane = true; o.parent.add(pane); pane.position.copy(o.position); pane.quaternion.copy(o.quaternion); pane.scale.copy(o.scale); o.geometry = o.geometry.clone(); o.geometry.setIndex(rest)
        }
    }

    // la caja del coche sin bancos, redes ni lámparas de techo, para los que llevan otro mobiliario
    strip(model)
    {
        const cut = this.stripped ??= new Map(), v = new THREE.Vector3()
        for(const n of ['coche', 'lamparas']) model.getObjectByName(n).traverse(o =>
        {
            if(!o.isMesh || !o.geometry.index) return
            if(!cut.has(o.geometry))
            {
                const g = o.geometry, p = g.attributes.position, gone = new Uint8Array(p.count), keep = []; o.updateWorldMatrix(true, false); const m = model.matrixWorld.clone().invert().multiply(o.matrixWorld)
                for(let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); const x = Math.abs(v.x), y = v.y, z = Math.abs(v.z); gone[i] = x < 7.22 && ((y > 1.19 && y < 2.75 && z < 1.362) || (y > 2.75 && y < 3.42 && z < 1.392) || (z < 0.14 && y > 3.38 && y < 3.935)) ? 1 : 0 }
                const ix = g.index; for(let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2); if(!(gone[a] && gone[b] && gone[c])) keep.push(a, b, c) }
                const out = shell(g); out.userData = {}; out.setIndex(keep); cut.set(g, out)
            }
            o.geometry = cut.get(o.geometry)
        })
    }
    // lámparas del coche en el que se va, o del que se tiene delante: las enciende Interiors
    salon(p)
    {
        if(!this.ready) return null; let c = this.aboard(p), v = this.cur
        if(!c) { let best = 16; for(const q of this.convoys) if(q.m) for(const k of COACHES) { const d = Math.hypot(q.boxes[k].x - p.x, q.boxes[k].z - p.z); if(d < best) { best = d; c = k; v = q } } }
        return c ? { inside: !!this.aboard(p), at: [-4.6, -1.5, 1.5, 4.6].map(x => ({ ...v.world(c, x, 0), y: RAIL_TOP + 3.12 })) } : null
    }

    // ── el tren de ahora
    get cars() { return this.ready ? this.cur.cars : null }
    get boxes() { return this.cur.boxes }
    get speed() { return this.cur.m?.speed ?? 0 } get s() { return this.cur.m.s } get track() { return this.cur.track } get length() { return this.cur.length } get line() { return this.cur.m.line }
    get stopped() { return this.cur.stopped } get open() { return this.cur.open }
    get rider() { return this.cur.rider ?? null }
    local(c, x, z) { return this.cur.local(c, x, z) } world(c, x, z) { return this.cur.world(c, x, z) }
    whistle() { this.cur.whistle() }
    aboard(p) { for(const v of [this.cur, ...this.convoys]) { const c = v.m && v.aboard(p); if(c) { this.cur = v; return c } } return 0 }
    seats(p) { return this.aboard(p) ? this.cur.seats(p) : [] }
    follow(seat) { return seat.convoy ? seat.convoy.follow(seat) : seat }
    room(p) { return this.aboard(p) ? this.cur.room(p) : null }
    confine(p, radius, aboard, feet) { if(aboard) this.cur.confine(p, radius, aboard, feet); else for(const v of this.convoys) v.confine(p, radius, 0, feet) }
    // andenes: los de la estación del pueblo, los de la ciudad y los apeaderos
    platform(x, z) { return this.station.floorAt(x, z) ?? this.central?.floorAt(x, z) ?? this.railway.floorAt(x, z) ?? this.gran?.floorAt(x, z) ?? null }
    arrive(v, name) { if(v === this.cur) this.onArrive?.(name); else v.whistle() }
    depart(v, name) { if(v === this.cur) this.onDepart?.(name); else v.whistle() }

    // a pie: coches, andenes y salas, playa de vías entre los andenes, y balasto o pasos a nivel en el resto del trazado
    floorAt(x, z, y = 0)
    {
        for(const v of this.convoys) { const f = v.floorAt(x, z, y); if(f != null) return f }
        const inside = this.platform(x, z), lx = x - STATION.x, lz = z - STATION.z
        if(inside != null) return inside
        if(lx > 33.5 && lx < 36.3 && lz > 7.5 && lz < 15.9) return 0.29 // paso de tablones entre andenes
        if(Math.abs(lx) < 33.5 && lz > 7.5 && lz < 15.9) return 0.12
        // ni por debajo del puente del barranco ni en el monte que hay sobre los túneles
        return y < -1.3 || (y > 6.5 && z < -200) ? null : this.railway.heightAt(x, z) ?? this.gran?.heightAt(x, z, y) ?? null
    }

    // minutos y segundos hasta el próximo tren en una parada, para quien espera
    next(p) { return this.arrivals(p).sort((a, b) => a.wait - b.wait)[0] ?? null }
    // lo que falta en cada línea que para aquí
    arrivals(p)
    {
        const all = new Map()
        for(const L of this.lines) L.stops.forEach((q, i) =>
        {
            const at = L.at(q.s - 33), d = Math.hypot(at.x - p.x, at.z - p.z); if(d > 48) return
            const n = L.book.length, find = (s, next, wait) => { let b = 0, e = Infinity; for(let k = 0; k < n; k++) { const r = L.book[k]; if(r[1] !== next) continue; const v = Math.abs(((r[0] - s) % L.length + L.length * 1.5) % L.length - L.length / 2) + Math.abs(r[3] - wait) * 0.5; if(v < e) { e = v; b = k } } return b }
            const mark = find(q.s, i, STOP - 0.4), wait = Math.min(...L.trains.map(m => m.next === i && m.wait > 1 ? 0 : ((mark - find(m.s, m.next, Math.max(0, m.wait))) % n + n) % n * 0.4))
            if(!all.has(L.id) || wait < all.get(L.id).wait) all.set(L.id, { name: q.name, line: L.name, wait })
        })
        for(const q of this.gran?.arrivals(p) ?? []) all.set('gran' + q.name, q)
        return [...all.values()]
    }

    // vuelve al punto `s` del recorrido (partida guardada)
    resume(s, id = LINES[0]?.id)
    {
        const L = id === 'gran' && this.gran?.trains.length ? this.gran : this.lines.find(l => l.id === id) ?? this.lines[0]; if(!L) return false; const m = L.resume(s)
        for(const v of this.convoys) if(v.m?.line === m.line) { v.place(); v.face() }
        this.cur = m.convoy ?? this.cur; if(!m.convoy) this.cur.bind(m)
    }

    // las máquinas y coches de verdad van a los trenes que se ven
    assign(p)
    {
        const list = [...this.trains, ...(this.gran?.trains ?? [])].map(m => { const a = m.line.at(m.s), b = m.on ? m.on(-60) : m.line.at(m.s - 60); return { m, d: Math.min(Math.hypot(a.x - p.x, a.z - p.z), Math.hypot(b.x - p.x, b.z - p.z)) } }).sort((a, b) => a.d - b.d)
        const want = list.slice(0, POOL).filter((q, i) => q.d < SIGHT || !i).map(q => q.m), free = this.convoys.filter(v => !want.includes(v.m))
        for(const m of want) if(!m.convoy) free.pop()?.bind(m)
        for(const v of free) if(v.m) v.bind(null)
        // el de ahora: en el que se va, o el más próximo
        if(!this.cur.rider || !this.cur.m) this.cur = list[0]?.m.convoy ?? this.cur
    }

    update(dt, elapsed, player, wind, rig)
    {
        this.railway.via?.update(player.position); this.station.update(dt, player, { night: day.night.value, hour: this.hour, sun: day.sun.value, sunColor: day.shine.value }); this.central?.update(dt, elapsed, player)
        this.railway.stops.update(this.hour ?? 10, snow.depth.value, dt)
        if(!this.ready) return
        if((this.clock += dt) > 0.4 || !this.cur.m) { this.clock = 0; this.assign(player.position) }
        for(const m of this.trains) if(!m.convoy) m.advance(dt); this.gran?.advance(dt)
        for(const v of this.convoys) v.update(dt, elapsed, player, rig)
    }
}
