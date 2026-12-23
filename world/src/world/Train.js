import * as THREE from 'three/webgpu'
import { smoothstep, positionLocal, positionWorld, normalWorld, materialColor, uniform, vec3, dot, normalize, float } from 'three/tsl'
import { STATION } from '../config.js'
import { trackSamples, halts } from './shapes.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loadModel } from './glb.js'
import { farGeometry } from './lod.js'
import { reach, cull } from './Chunks.js'
import { day } from './daylight.js'
import { snow } from './snowcover.js'
import { pushOut } from '../game/Colliders.js'

// La estación de Las Luciérnagas y su tren: la Mikado RENFE 141F-2111 «Galicia», ténder de fuel y tres coches
// (blender/build_station.py y build_train.py; medidas y mecánica en blender/README-estacion-tren.md).
// Da la vuelta a los dos valles y para en cada andén: los portillos de ese lado se abren solos, se sube andando,
// se recorren los tres coches por dentro (también en marcha) y se puede uno sentar en cualquier banco.
const CRUISE = 10.5, STOP = 18
// cada vehículo: modelo, distancia al centro de la locomotora, medio empate, media caja y ruedas [nombre, radio]
const S = 1.2 / 1.668 // de metros reales a la vía del juego
const CARS = [
    { model: 'locomotive', gap: 0, wheelbase: 1.85, hw: 5.1, wheels: [['wheel_1', 0.78 * S], ['wheel_2', 0.78 * S], ['wheel_3', 0.78 * S], ['wheel_4', 0.78 * S], ['wheel_front', 0.43 * S], ['wheel_rear', 0.48 * S]] },
    { model: 'tender', gap: 8.27, wheelbase: 2.1, hw: 3.1, wheels: [1, 2, 3, 4].map(i => ['wheel_' + i, 0.465 * S]) },
    ...[14.63, 21.17, 27.71].map(gap => ({ model: 'wagon', gap, wheelbase: 1.9, hw: 3.25, wheels: [1, 2, 3, 4].map(i => ['wheel_' + i, 0.3]) })),
]
const COACHES = [2, 3, 4]

// ── el coche por dentro (coordenadas del coche: x a lo largo, z a lo ancho) ──
const FLOOR = 1.07, ROWS = [-1.5, -0.5, 0.5, 1.5]
const SOLIDS = [
    { x: 0, z: 1.0, hw: 2.42, hd: 0.07 }, { x: 0, z: -1.0, hw: 2.42, hd: 0.07 },                       // costados
    ...[-1, 1].flatMap(e => [-1, 1].flatMap(s => [
        { x: e * 2.37, z: s * 0.66, hw: 0.05, hd: 0.33 },                                              // testeros
        { x: e * 2.97, z: s * 0.66, hw: 0.04, hd: 0.31 },                                              // barandillas de la plataforma
        { x: e * 2.7, z: s * 1.03, hw: 0.3, hd: 0.05, gate: s },                                       // portillos
    ])),
    ...[-1, 1].map(e => ({ x: e * 2.37, z: 0, hw: 0.04, hd: 0.33, door: e })),
    ...[-1, 1].map(e => ({ x: e * 2.97, z: 0, hw: 0.04, hd: 0.37, end: e })),                          // cadena en las puntas del tren
    ...ROWS.flatMap(x => [-1, 1].map(s => ({ x, z: s * 0.64, hw: 0.42, hd: 0.33 }))),                  // bancos
].map(b => ({ rot: 0, ...b }))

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
const BOX_TOPS = [, 1.5, 1.5, 1.45, , 1.32, 1.16, 1.27, , 1.46, 1.46, 1.46, 2.18, 1.43, 1.43]
const CIRCLES = [[-4.3, 2.72, 0.17], [-1.45, 2.72, 0.17], [1.45, 2.72, 0.17], [4.3, 2.72, 0.17], [-6.35, 2.35, 0.19], [6.35, 2.35, 0.19], [4.85, 1.15, 0.25], [5.75, 2.45, 0.18], [-6.35, 0.9, 0.3], [6.45, 0.9, 0.3], [-6.22, 1.33, 0.21], [0.98, 1.85, 0.18], [-0.95, 1.83, 0.16], [4.02, 1.85, 0.19], [-4, 1.83, 0.17], [5.3, 1.35, 0.2], [5.62, 1.12, 0.15]]
const CIRCLE_TOPS = [, , , , , , , 1.12, 1.17, 1.19, 1.06, 1.04, , 1.06, 1.35, 1.1, 0.93]
// bancos del andén: [x, z] con el respaldo hacia la fachada
const BENCHES = [[-3.5, 1.97], [-2.7, 1.97], [2.1, 1.97], [2.9, 1.97], [-6.0, -0.28], [-5.2, -0.28]]

export class Train
{
    constructor({ scene, colliders, vapour })
    {
        this.scene = scene; this.colliders = colliders; this.vapour = vapour
        const { x, z } = STATION
        BOXES.forEach(([bx, bz, hw, hd, rot], i) => colliders.boxes.push({ x: x + bx, z: z + bz, hw, hd, rot, h: hw > 4 ? 5.5 : 0, top: BOX_TOPS[i] }))
        CIRCLES.forEach(([cx, cz, r], i) => colliders.circles.push({ x: x + cx, z: z + cz, r, top: CIRCLE_TOPS[i] }))
        for(const [bx, bz] of BENCHES) colliders.seats.push({ x: x + bx, y: 1.0, z: z + bz + 0.06, rot: 0, ahead: 0.55 })

        // la vía, cada metro, con su longitud
        this.track = trackSamples(1); this.track.pop()
        this.length = this.track.length
        // paradas: en cada andén, con el vagón delante de él
        this.stops = halts().map(h =>
        {
            let best = 0, d = Infinity
            this.track.forEach((p, i) => { const e = Math.hypot(p.x - h.x, p.z - h.z); if(e < d) { d = e; best = i } })
            return { s: (best + 21.17) % this.length, // el coche del medio, centrado en el andén
                name: h.name === 'El Bosque' ? 'Las Luciérnagas' : h.name }
        }).sort((a, b) => a.s - b.s)
        const home = this.stops.findIndex(q => q.name === 'Las Luciérnagas')
        this.s = this.stops[home].s; this.next = home; this.speed = 0; this.wait = STOP; this.travelled = 0
        this.boxes = CARS.map(({ hw }) => { const b = { x: 0, z: -900, hw, hd: 1.08, rot: 0, h: 3.4, moving: true }; colliders.boxes.push(b); return b })
        this.rider = null
        this.side = 1                                  // lado del andén, en el eje z de los coches
        this.gates = [0, 0]; this.doors = CARS.map(() => [0, 0])
        this.place(0); this.face()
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
        // luz de los tres plafones de cada coche, calculada en el material: solo alcanza a lo que mira hacia ellos
        byName.wagon.traverse(o => { if(o.material) o.material.userData.snow = 'coach' })
        this.lamps = COACHES.flatMap(c => [-1.13, 0, 1.13].map(x => ({ c, x, at: uniform(new THREE.Vector3(0, -99, 0)) })))
        const cosy = day.night.mul(0.85).add(0.2)
        byName.wagon.traverse(o =>
        {
            const m = o.material; if(!m || m.userData.lit || !/^(paint|wood|paintwood|loco_black)$/.test(m.name)) return
            m.userData.lit = true
            let sum = vec3(0)
            for(const l of this.lamps) { const to = l.at.sub(positionWorld), d2 = dot(to, to); sum = sum.add(vec3(1, 0.68, 0.36).mul(dot(normalize(to), normalWorld).max(0)).div(d2.add(0.7)).mul(smoothstep(9, 3, d2))) }
            m.emissiveNode = materialColor.rgb.mul(sum).mul(cosy)
        })
        // ventanillas: de lejos, encendidas; de cerca, cristal por el que se ve pasar el campo
        this.pane = new THREE.MeshStandardNodeMaterial({ color: '#dfe9ea', transparent: true, roughness: 0.03, metalness: 0, depthWrite: false, side: THREE.DoubleSide }); this.pane.opacityNode = float(0.13)
        const used = new Set()
        this.cars = CARS.map(spec =>
        {
            const model = used.has(spec.model) ? byName[spec.model].clone(true) : byName[spec.model]; used.add(spec.model)
            const group = new THREE.Group(); group.add(model); group.userData.noShelter = true; this.scene.add(group)
            const panes = []; if(spec.model === 'wagon') model.traverse(o => { if(o.isMesh && /window_glow/.test(o.material.name)) panes.push({ o, far: o.material }) })
            const wheels = spec.wheels.map(([name, r]) => ({ o: model.getObjectByName(name), r })).filter(w => w.o), detail = [], small = []
            model.traverse(o => { if(o.isMesh) { const low = farGeometry(o.geometry); if(low) detail.push({ o, high: o.geometry, low }); if(/dirt/.test(o.material.name)) small.push(o) } })
            const leaves = spec.model === 'wagon' ? ['door_back', 'door_front'].map(n => model.getObjectByName(n)) : null
            return { group, model, wheels, detail, small, simple: false, leaves, panes }
        })
        this.buildGates()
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

    // portillos de forja en los estribos y cadenas en las dos puntas del tren
    buildGates()
    {
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#1d1f22', metalness: 0.75, roughness: 0.42 }), brass = new THREE.MeshStandardNodeMaterial({ color: '#c39a4e', metalness: 0.9, roughness: 0.3 })
        const bar = (r, l, x, y, along) => { const g = new THREE.CylinderGeometry(r, r, l, 8); if(along) g.rotateZ(Math.PI / 2); g.translate(x, y, 0); return g }
        const parts = [bar(0.016, 0.8, 0, 0.44), bar(0.014, 0.8, -0.49, 0.44), bar(0.016, 0.5, -0.245, 0.84, true), bar(0.011, 0.5, -0.245, 0.62, true), bar(0.013, 0.5, -0.245, 0.08, true), ...[-0.1, -0.2, -0.3, -0.4].map(x => bar(0.007, 0.56, x, 0.35))]
        const frame = mergeGeometries(parts), knob = new THREE.SphereGeometry(0.026, 10, 8); knob.translate(-0.49, 0.87, 0)
        const links = []; for(let k = 0; k < 15; k++) { const t = k / 14 * 2 - 1, g = new THREE.TorusGeometry(0.019, 0.005, 5, 9); g.scale(1, 1.4, 1); g.rotateX(Math.PI / 2 * (k % 2)); g.rotateY(Math.PI / 2); g.translate(0, 0.62 + t * t * 0.13, t * 0.36); links.push(g) }
        const chain = mergeGeometries(links)
        for(const c of COACHES)
        {
            const car = this.cars[c]; car.gates = []
            for(const e of [-1, 1])
            {
                for(const side of [-1, 1])
                {
                    const pivot = new THREE.Group(); pivot.position.set(e * 2.94, FLOOR, side * 1.0); pivot.scale.x = e
                    for(const [g, m] of [[frame, iron], [knob, brass]]) { const mesh = new THREE.Mesh(g, m); mesh.castShadow = m === iron; mesh.receiveShadow = true; pivot.add(mesh) }
                    pivot.userData = { side, e }; car.group.add(pivot); car.gates.push(pivot)
                }
                if((c === COACHES[0] && e > 0) || (c === COACHES[2] && e < 0)) { const m = new THREE.Mesh(chain, iron); m.position.set(e * 2.95, FLOOR, 0); m.castShadow = true; car.group.add(m) }
            }
        }
    }

    // coordenadas del coche y del mundo
    local(c, x, z) { const b = this.boxes[c], dx = x - b.x, dz = z - b.z, k = Math.cos(b.rot), n = Math.sin(b.rot); return [dx * k - dz * n, dx * n + dz * k] }
    world(c, lx, lz) { const b = this.boxes[c], k = Math.cos(b.rot), n = Math.sin(b.rot); return { x: b.x + lx * k + lz * n, z: b.z - lx * n + lz * k } }

    // coche en el que va el jugador (0 si no va en ninguno)
    aboard(p)
    {
        if(!this.cars || p.y < 0.58 || p.y > 2.9) return 0
        for(const c of COACHES)
        {
            if(Math.abs(p.x - this.boxes[c].x) > 5 || Math.abs(p.z - this.boxes[c].z) > 5) continue
            const [x, z] = this.local(c, p.x, p.z), ax = Math.abs(x), az = Math.abs(z)
            if((ax < 3.27 && az < 1.1) || (this.open && ax < 2.98 && ax > 2.38 && az < 1.24)) return c
        }
        return 0
    }

    // el andén de la estación y el piso y los estribos de los coches
    floorAt(x, z, y = 0)
    {
        if(this.cars) for(const c of COACHES)
        {
            if(Math.abs(x - this.boxes[c].x) > 5 || Math.abs(z - this.boxes[c].z) > 5) continue
            const [lx, lz] = this.local(c, x, z), ax = Math.abs(lx), az = Math.abs(lz)
            if((ax < 3.0 && az < 1.04) || (ax < 3.33 && az < 0.45)) return y > 0.4 ? FLOOR : null
            if(y > -0.5 && this.open && ax > 2.36 && ax < 3.02 && az < 1.52 && Math.sign(lz) === this.side) return y < 0.42 ? 0.47 : 0.8
        }
        const lx = x - STATION.x, lz = z - STATION.z
        if(Math.abs(lx) > 7 || lz < -2 || lz > 3.2) return null
        for(const [x0, x1, z0, z1, h] of LEVELS) if(lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) return h
        return null
    }

    get stopped() { return this.speed < 0.15 }
    get open() { return this.stopped && this.gates[this.side > 0 ? 1 : 0] > 0.5 }

    // paredes, bancos, barandillas y puertas; ayuda a enfilar los huecos estrechos
    confine(p, radius, aboard, feet)
    {
        if(!this.cars) return
        const r = 0.19
        for(const c of COACHES)
        {
            if(aboard ? Math.abs(c - aboard) > 1 : !this.stopped) continue
            if(Math.abs(p.x - this.boxes[c].x) > 6 || Math.abs(p.z - this.boxes[c].z) > 6) continue
            const [lx, lz] = this.local(c, p.x, p.z), q = { x: lx, z: lz }, ax = Math.abs(lx), az = Math.abs(lz), was = this.last ?? q
            if(ax > 3.7 || az > 2.6) continue
            // hacia el estribo abierto: se centra solo entre los pasamanos
            if(this.open && Math.sign(lz) === this.side && az > 0.95 && az < 2.4 && Math.abs(ax - 2.69) < 0.75 && az < Math.abs(was.z)) q.x += (Math.sign(lx) * 2.69 - lx) * 0.16
            // y hacia la puerta del salón y el pasillo
            if(aboard === c && ax < 3.3 && ax > 1.95 && az < 0.6 && Math.abs(lx - was.x) > Math.abs(lz - was.z)) q.z *= 0.86
            if(aboard === c && ax <= 1.95 && Math.abs(lx - was.x) > Math.abs(lz - was.z) * 1.2) q.z *= 0.9
            for(const b of SOLIDS)
            {
                if(b.gate !== undefined && this.gates[b.gate > 0 ? 1 : 0] > 0.4) continue
                if(b.door !== undefined && this.doors[c][b.door > 0 ? 1 : 0] > 0.35) continue
                if(b.end !== undefined && !((c === COACHES[0] && b.end > 0) || (c === COACHES[2] && b.end < 0))) continue
                pushOut(b, q, r)
            }
            this.last = { x: q.x, z: q.z }
            const w = this.world(c, q.x, q.z); p.x = w.x; p.z = w.z
        }
    }

    // asientos cercanos: cuatro bancos dobles a cada lado del pasillo
    seats(p)
    {
        const c = this.aboard(p); if(!c) return []
        const out = [], b = this.boxes[c]
        for(const x of ROWS) for(const d of [-1, 1]) for(const s of [-1, 1]) out.push(this.follow({ coach: c, lx: x + d * 0.24, lz: s * 0.63, turn: d * Math.PI / 2, y: 1.475, ex: x + d * 0.5 }))
        return out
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
        return Math.abs(lx) < 2.4 ? { x: b.x, z: b.z, rot: b.rot, hx: 2.27, hz: 0.88, y0: 1.2, y1: 3.12 } : null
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

    // a qué lado queda el andén de la parada
    face()
    {
        const b = this.boxes[3], h = halts().reduce((p, q) => Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(q.x - b.x, q.z - b.z) ? p : q)
        this.side = Math.sign((h.x + h.nx * 3 - b.x) * Math.sin(b.rot) + (h.z + h.nz * 3 - b.z) * Math.cos(b.rot)) || 1
    }

    // portillos y puertas: se abren al parar, y las del salón también cuando uno se acerca
    swing(dt, player, c)
    {
        const ready = this.stopped && this.wait > 1.4
        ;[-1, 1].forEach((s, i) => { const want = ready && s === this.side ? 1 : 0, g = this.gates[i]; if(want !== this.wanted?.[i]) { (this.wanted ??= [0, 0])[i] = want; if(this.near) this.onDoor?.() } this.gates[i] = THREE.MathUtils.clamp(g + (want ? 1 : -1) * dt * 1.6, 0, 1) })
        const b = this.boxes[3]; this.near = Math.hypot(player.position.x - b.x, player.position.z - b.z) < 16
        // no arranca con nadie en el estribo
        if(c && this.wait > 0 && this.wait < 2 && Math.abs(this.local(c, player.position.x, player.position.z)[1]) > 0.86) this.wait = 2
        for(const k of COACHES)
        {
            const car = this.cars[k], [lx, lz] = this.near ? this.local(k, player.position.x, player.position.z) : [99, 99]
            ;[-1, 1].forEach((e, i) =>
            {
                const want = ready || (Math.hypot(lx - e * 2.37, lz) < 1.05 && player.position.y > 0.7) ? 1 : 0, d = this.doors[k]
                d[i] = THREE.MathUtils.clamp(d[i] + (want ? 1 : -1) * dt * 2.2, 0, 1)
                const o = car.leaves?.[i], q = d[i] * d[i] * (3 - 2 * d[i]); if(o) o.rotation.y = -q * 1.52
            })
            for(const g of car.gates) { const o = this.gates[g.userData.side > 0 ? 1 : 0], q = o * o * (3 - 2 * o); g.rotation.y = -q * 1.5 * g.userData.side * g.userData.e; g.visible = this.near }
        }
        // parado, los estribos quedan libres; en marcha, el coche entero es sólido por fuera
        for(const k of COACHES) { const box = this.boxes[k]; box.hw = this.stopped ? 2.3 : 3.25; box.h = c ? 0 : 3.4 }
    }

    update(dt, elapsed, player, wind, rig)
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
            if(left < 0.12 || left > this.length - 1) { if(this.speed < 1.2) { this.s = stop.s; this.speed = 0; this.wait = STOP; this.place(); this.face(); this.onArrive?.(stop.name) } }
        }
        const step = this.speed * dt
        const c = this.aboard(player.position), old = c ? { ...this.boxes[c] } : null
        this.s = (this.s + step) % this.length; this.travelled += step
        this.place()
        // el coche se lleva consigo a quien va dentro (y a su cámara)
        if(c && step > 0)
        {
            const b = this.boxes[c], yaw = b.rot - old.rot, k = Math.cos(yaw), n = Math.sin(yaw)
            const move = (p) => { const dx = p.x - old.x, dz = p.z - old.z; p.x = b.x + dx * k + dz * n; p.z = b.z - dx * n + dz * k }
            player.carry(move, yaw); rig?.carry(move, yaw)
        }
        this.rider = c ? player : null
        this.swing(dt, player, c)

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
        COACHES.forEach((c, i) => { const b = this.boxes[c]; snow.coaches[i].value.set(b.x, b.z, Math.cos(b.rot), Math.sin(b.rot)) })
        for(const l of this.lamps) { const w = this.world(l.c, l.x, 0); l.at.value.set(w.x, 2.95, w.z) }
        this.beam.visible = day.night.value > 0.03

        // detalle y sombra según la distancia
        for(const car of this.cars)
        {
            const far = Math.hypot(car.group.position.x - player.position.x, car.group.position.z - player.position.z), simple = far > reach.lod + 16
            car.group.visible = far < 260
            for(const o of car.small) o.visible = far < 45
            if(car.panes.length && (far < 14) !== !!car.clear) { car.clear = far < 14; for(const p of car.panes) { p.o.material = car.clear ? this.pane : p.far; p.o.castShadow = false; p.o.renderOrder = car.clear ? 6 : 0 } }
            if(simple !== car.simple) { car.simple = simple; for(const e of car.detail) { e.o.geometry = simple ? e.low : e.high } }
        }

        this.steam(dt, player)
    }
}
