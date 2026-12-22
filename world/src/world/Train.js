import * as THREE from 'three/webgpu'
import { uv, smoothstep, color, attribute, float, texture, vec2, time } from 'three/tsl'
import { day } from './daylight.js'
import { STATION } from '../config.js'
import { trackSamples, halts } from './shapes.js'
import { loadModel } from './glb.js'
import { farGeometry } from './lod.js'
import { reach, cull } from './Chunks.js'

// La estación de Las Luciérnagas y el tren de vapor (blender/build_station.py y build_train.py).
// El tren da la vuelta al valle, para en cada andén y se puede viajar en la plataforma del vagón.
const CRUISE = 7.5, STOP = 14, GAP = [0, 5.31, 10.95]
// andén y peldaños: [x0, x1, z0, z1, altura]
const LEVELS = [[-7, 7, 1.55, 3.2, 0.55], [4.2, 7, -0.9, 1.55, 0.55], [-7, -4.2, -0.9, 1.55, 0.55], [4.33, 5.23, -1.22, -0.9, 0.367], [-5.23, -4.33, -1.22, -0.9, 0.367], [4.33, 5.23, -1.55, -1.22, 0.183], [-5.23, -4.33, -1.55, -1.22, 0.183], [-0.68, 0.68, -1.76, -1.55, 0.367], [-0.83, 0.83, -1.99, -1.76, 0.183]]
const BOXES = [[0, 0, 4.26, 1.62, 0], [-3.1, 1.97, 0.78, 0.3, 0], [2.5, 1.97, 0.83, 0.3, 0], [-5.6, -0.28, 0.78, 0.3, 0], [5.95, -0.42, 0.95, 0.16, 0], [-4.95, 1.35, 0.44, 0.27, 0.12], [-4.67, 1.88, 0.26, 0.1, 0.35], [-5.75, 1.3, 0.3, 0.25, -0.15], [-4.85, 2.06, 0.8, 0.32, 0.5], [-6.15, -0.78, 0.77, 0.05, 0], [6.15, -0.78, 0.77, 0.05, 0], [-6.88, 0.58, 0.05, 1.37, 0], [6.88, 0.58, 0.05, 1.37, 0], [-5.3, -1.22, 0.05, 0.3, 0], [5.3, -1.22, 0.05, 0.3, 0]]
const CIRCLES = [[-4.3, 2.72, 0.17], [-1.45, 2.72, 0.17], [1.45, 2.72, 0.17], [4.3, 2.72, 0.17], [-6.35, 2.35, 0.19], [6.35, 2.35, 0.19], [4.85, 1.15, 0.25], [5.75, 2.45, 0.18], [-6.35, 0.9, 0.3], [6.45, 0.9, 0.3], [-6.22, 1.33, 0.21], [0.98, 1.85, 0.18], [-0.95, 1.83, 0.16], [4.02, 1.85, 0.19], [-4, 1.83, 0.17], [5.3, 1.35, 0.2], [5.62, 1.12, 0.15]]

export class Train
{
    constructor({ scene, colliders, noises })
    {
        this.scene = scene; this.colliders = colliders; this.perlin = noises.perlin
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
            return { s: (best + 8) % this.length, name: h.name === 'El Bosque' ? 'Las Luciérnagas' : h.name }
        }).sort((a, b) => a.s - b.s)
        const home = this.stops.findIndex(q => q.name === 'Las Luciérnagas')
        this.s = this.stops[home].s; this.next = home; this.speed = 0; this.wait = STOP; this.travelled = 0
        this.boxes = [3.15, 2.4, 3.3].map(hw => { const b = { x: 0, z: -900, hw, hd: 1.12, rot: 0, h: 3.4 }; colliders.boxes.push(b); return b })
        this.rider = null
        this.place(0)
    }

    async load()
    {
        const [station, ...cars] = await Promise.all(['station', 'locomotive', 'tender', 'wagon'].map(loadModel))
        const dress = (root, glow) => root.traverse(o =>
        {
            if(!o.isMesh) return
            const lit = /window_glow|lamp_glow/.test(o.material.name)
            o.castShadow = !lit; o.receiveShadow = true
            if(o.material.map) o.material.map.anisotropy = 8
        })
        dress(station.scene)
        const holder = new THREE.Group(); holder.position.set(STATION.x, 0, STATION.z); holder.add(station.scene); this.scene.add(holder)
        cull([{ x: STATION.x - 6, z: STATION.z }, { x: STATION.x + 6, z: STATION.z }], [holder], 190)
        this.cars = cars.map(({ scene: model }) =>
        {
            dress(model)
            const group = new THREE.Group(); group.add(model); this.scene.add(group)
            const wheels = [], detail = []
            model.traverse(o => { if(/^wheel_/.test(o.name) && !/^wheel_/.test(o.parent?.name ?? '')) wheels.push(o); if(o.isMesh) { const low = farGeometry(o.geometry); if(low) detail.push({ o, high: o.geometry, low }) } })
            return { group, model, wheels, detail, simple: false }
        })
        this.rods = Object.fromEntries(['coupling', 'connecting', 'piston'].flatMap(n => ['R', 'L'].map(s => [n + s, this.cars[0].model.getObjectByName(`rod_${n}_${s}`)])))
        this.vapour()
        this.place(0)
    }

    // humo de la chimenea y vapor de los cilindros
    vapour()
    {
        const N = this.count = 46, g = new THREE.PlaneGeometry(1, 1)
        this.fade = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('fade', this.fade)
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), f = attribute('fade', 'vec2'), c = uv().sub(0.5)
        const lump = texture(this.perlin, uv().mul(0.33).add(vec2(f.y.mul(7), time.mul(0.03)))).r
        m.colorNode = color('#d9d6d2').mul(float(0.72).add(uv().y.mul(0.3)).add(lump.sub(0.5).mul(0.35))).mul(day.ambient)
        m.opacityNode = smoothstep(0.5, 0.08, c.length().add(lump.sub(0.5).mul(0.42))).mul(f.x)
        this.smoke = new THREE.InstancedMesh(g, m, N); this.smoke.frustumCulled = false; this.smoke.renderOrder = 7
        this.puffs = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), age: 99, life: 1, size: 1, dark: 0 }))
        this.scene.add(this.smoke); this.cursor = 0; this.beat = 0
    }
    puff(x, y, z, vx, vy, vz, life, size, strength)
    {
        const q = this.puffs[this.cursor++ % this.count]
        q.p.set(x, y, z); q.v.set(vx, vy, vz); q.age = 0; q.life = life; q.size = size; q.dark = strength
    }

    at(s)
    {
        const n = this.length, k = ((s % n) + n) % n, i = Math.floor(k), a = this.track[i], b = this.track[(i + 1) % n], t = k - i
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }
    }

    place()
    {
        for(let c = 0; c < 3; c++)
        {
            // cada coche se apoya en dos puntos de la vía: gira como con sus bojes
            const s = this.s - GAP[c], f = this.at(s + 1.7), b = this.at(s - 1.7), x = (f.x + b.x) / 2, z = (f.z + b.z) / 2, yaw = Math.atan2(-(f.z - b.z), f.x - b.x)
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

    near(player) { const b = this.boxes[2]; return Math.hypot(player.position.x - b.x, player.position.z - b.z) < 4.6 }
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
            const b = this.boxes[2], c = Math.cos(b.rot), s = Math.sin(b.rot)
            // baja por el lado del andén más cercano
            const h = halts().reduce((p, q) => Math.hypot(p.x - b.x, p.z - b.z) < Math.hypot(q.x - b.x, q.z - b.z) ? p : q), side = Math.sign((h.x + h.nx * 3 - b.x) * s + (h.z + h.nz * 3 - b.z) * c) || 1
            this.rider = null; player.riding = false; player.teleport(b.x + s * side * 2.0, b.z + c * side * 2.0, player.heading); return true
        }
        if(this.near(player) && this.stopped) { this.rider = player; player.riding = true; this.wait = Math.min(this.wait, 5); return true }
        return false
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
        const d = this.travelled
        this.cars.forEach((car, i) => { const r = [0.4, 0.33, 0.3][i]; for(const w of car.wheels) w.rotation.z = -d / r })
        for(const [s, phase] of [['R', 0], ['L', Math.PI / 2]])
        {
            const R = 0.17, L = 1.13, Y = 0.6, t = -d / 0.4 + phase, px = 0.05 + R * Math.cos(t), py = Y + R * Math.sin(t), phi = Math.asin((Y - py) / L), phi0 = Math.asin(-R * Math.sin(phase) / L)
            this.rods['coupling' + s]?.position.set(px, py, 0)
            const rod = this.rods['connecting' + s]; if(rod) { rod.position.set(px, py, 0); rod.rotation.z = phi - phi0 }
            const piston = this.rods['piston' + s]; if(piston) piston.position.x = px + L * Math.cos(phi)
        }

        // detalle y sombra según la distancia
        for(const car of this.cars)
        {
            const far = Math.hypot(car.group.position.x - player.position.x, car.group.position.z - player.position.z), simple = far > reach.lod + 16
            car.group.visible = far < 260
            if(simple !== car.simple) { car.simple = simple; for(const e of car.detail) { e.o.geometry = simple ? e.low : e.high } }
        }

        // bocanadas al ritmo de los émbolos
        const loco = this.cars[0].group, c = Math.cos(loco.rotation.y), n = Math.sin(loco.rotation.y), world = (x, y, z) => [loco.position.x + x * c + z * n, y, loco.position.z - x * n + z * c]
        this.beat += dt * (0.7 + this.speed * 0.62)
        if(this.beat > 1)
        {
            this.beat = 0; const [x, y, z] = world(1.85, 3.45, 0), v = this.speed
            this.puff(x, y, z, c * v * 0.55, 2.2 + v * 0.28, -n * v * 0.55, 4.2, 0.55 + v * 0.05, 0.34 + v * 0.035)
            if(v < 3.2) for(const side of [-1, 1]) { const [sx, sy, sz] = world(1.9, 0.55, side * 1.05); this.puff(sx, sy, sz, n * side * 1.5, 0.35, c * side * 1.5, 1.3, 0.35, v < 0.1 ? 0.12 : 0.32) }
        }
        const cam = player.camera?.position ?? player.position, m = this.m ??= new THREE.Matrix4(), q = this.q ??= new THREE.Quaternion(), e = this.e ??= new THREE.Euler(0, 0, 0, 'YXZ'), s3 = this.s3 ??= new THREE.Vector3(), air = wind.at(loco.position.x, loco.position.z)
        this.puffs.forEach((p, i) =>
        {
            p.age += dt; const t = p.age / p.life
            if(t < 1)
            {
                p.v.x += (air.x * 0.65 - p.v.x) * dt * 0.9; p.v.z += (air.z * 0.65 - p.v.z) * dt * 0.9; p.v.y += (0.55 - p.v.y) * dt * 0.8
                p.p.addScaledVector(p.v, dt)
            }
            const size = t < 1 ? p.size * (1 + t * 4.4) : 0
            e.set(-Math.atan2(cam.y - p.p.y, Math.hypot(cam.x - p.p.x, cam.z - p.p.z)), Math.atan2(cam.x - p.p.x, cam.z - p.p.z), 0)
            this.smoke.setMatrixAt(i, m.compose(p.p, q.setFromEuler(e), s3.setScalar(size)))
            this.fade.setXY(i, t < 1 ? p.dark * Math.sin(Math.min(1, t * 5) * Math.PI / 2) * (1 - t) ** 1.3 : 0, (i * 0.37) % 1)
        })
        this.smoke.instanceMatrix.needsUpdate = true; this.fade.needsUpdate = true

        // viajero en la plataforma trasera del vagón
        if(this.rider)
        {
            const g = this.cars[2].group, cc = Math.cos(g.rotation.y), nn = Math.sin(g.rotation.y), lx = -2.78
            player.position.set(g.position.x + lx * cc, 1.02, g.position.z - lx * nn); player.velocity.set(0, 0, 0); player.speed = 0
        }
    }
}
