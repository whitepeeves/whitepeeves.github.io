import * as THREE from 'three/webgpu'
import { attribute, positionLocal, positionGeometry, vec3, float, sin, cos, smoothstep, mix, texture, materialColor, color, positionWorld } from 'three/tsl'
import { loadModel } from './glb.js'
import { PENS, HOUSES } from '../config.js'
import { mulberry32 } from './shapes.js'
import { RIVER, riverMargin, riverAt } from './river.js'
import { sample, PONDS, valley, shore } from './wild.js'
import { coastZ } from './coast.js'
import { reach } from './Chunks.js'
import { farGeometry } from './lod.js'

// Animales: modelos realistas (CC-BY, ver CREDITS.md) instanciados por especie. El movimiento se hace en el
// sombreador: zancada de las cuatro patas, cabeza que pace o mira, cola, respiración y aleteo.
// Cada ejemplar tiene su conducta: pastar, pasear por su prado, mirar y huir si te acercas.

// cuello: altura y avance (fracción del cuerpo) desde donde baja la cabeza; bend: cuánto baja al pacer
const KINDS = {
    cow:       { gait: 'walk', speed: 0.55, run: 1.6, neck: [0.62, 0.52], bend: 0.35, belly: 0.46, shy: 0, r: 0.75 },
    cow_black: { gait: 'walk', speed: 0.55, run: 1.6, neck: [0.62, 0.5], bend: 0.95, belly: 0.44, shy: 0, r: 0.75 },
    bull:      { gait: 'walk', speed: 0.5, run: 2, neck: [0.62, 0.5], bend: 0.7, belly: 0.42, shy: 0, r: 0.8 },
    sheep:     { gait: 'walk', speed: 0.5, run: 2.6, neck: [0.6, 0.52], bend: 0.75, belly: 0.4, shy: 3.2, r: 0.42 },
    goat:      { gait: 'walk', speed: 0.6, run: 3, neck: [0.6, 0.48], bend: 0.85, belly: 0.42, shy: 3, r: 0.38 },
    horse:     { gait: 'walk', speed: 0.9, run: 5.5, neck: [0.58, 0.4], bend: 1.05, belly: 0.47, shy: 2.6, r: 0.8 },
    stag:      { gait: 'walk', speed: 0.8, run: 7, neck: [0.42, 0.42], bend: 0.7, belly: 0.33, shy: 13, r: 0.6 },
    doe:       { gait: 'walk', speed: 0.8, run: 7, neck: [0.42, 0.42], bend: 0.9, belly: 0.33, shy: 13, r: 0.5 },
    dog:       { gait: 'walk', speed: 1.3, run: 4.6, neck: [0.6, 0.5], bend: 0.5, belly: 0.42, shy: 0, r: 0.35 },
    rabbit:    { gait: 'hop', speed: 0.8, run: 5, neck: [0.4, 0.3], bend: 0.25, belly: 0.3, shy: 6, r: 0.2 },
    hen:       { gait: 'bird', speed: 0.4, run: 2.2, neck: [0.62, 0.35], bend: 1.15, belly: 0.33, shy: 1.6, r: 0.18 },
    rooster:   { gait: 'bird', speed: 0.45, run: 2.2, neck: [0.6, 0.45], bend: 0.9, belly: 0.25, shy: 1.6, r: 0.2 },
    cat:       { gait: 'sit', speed: 0, run: 0, neck: [0.62, 0.3], bend: 0.12, belly: 0.1, shy: 0, r: 0.25 },
    gull:      { gait: 'bird', speed: 0.45, run: 2.4, neck: [0.66, 0.3], bend: 0.7, belly: 0.33, shy: 4, r: 0.2 },
    duck:      { gait: 'swim', speed: 0.3, run: 1.4, neck: [0.55, 0.4], bend: 0.8, belly: 0, shy: 4, r: 0.25 },
    eagle:     { gait: 'fly', belly: 0 }, gull_fly: { gait: 'fly', belly: 0 },
}

export class Animals
{
    constructor({ scene, colliders, player })
    {
        this.scene = scene; this.colliders = colliders; this.player = player
        this.herds = []
        this.rand = mulberry32(5150)
        this.scratch = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(0, 0, 0, 'YXZ'), p: new THREE.Vector3(), s: new THREE.Vector3() }
    }
    R(a, b) { return a + this.rand() * (b - a) }

    async load()
    {
        const gltf = await loadModel('animals')
        gltf.scene.updateMatrixWorld(true)
        this.models = {}
        for(const child of gltf.scene.children)
        {
            const parts = []
            child.traverse(o =>
            {
                if(!o.isMesh) return
                const g = new THREE.BufferGeometry(), src = o.geometry
                if(src.index) g.setIndex(src.index)
                for(const n of ['position', 'normal', 'uv']) if(src.attributes[n])
                {
                    const a = src.attributes[n], out = new Float32Array(a.count * a.itemSize)
                    for(let i = 0; i < a.count; i++) for(let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c)
                    g.setAttribute(n, new THREE.BufferAttribute(out, a.itemSize))
                }
                g.applyMatrix4(o.matrixWorld); g.computeBoundingBox()
                parts.push({ geometry: g, source: o.material })
            })
            // al origen (los modelos iban en fila)
            const box = new THREE.Box3(); for(const p of parts) box.union(p.geometry.boundingBox)
            const c = box.getCenter(new THREE.Vector3())
            for(const p of parts) p.geometry.translate(-c.x, -box.min.y, -c.z)
            box.translate(new THREE.Vector3(-c.x, -box.min.y, -c.z))
            this.models[child.name] = { parts, box }
        }
        this.populate(); if(this.waiting) this.tether(this.waiting)
    }

    // material con la animación de la especie
    material(name, source, box, geometry)
    {
        const k = KINDS[name], H = box.max.y, L = box.max.z, p = positionGeometry
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 })
        m.map = source.map; m.normalMap = source.normalMap; m.color.copy(source.color); m.side = source.side
        if(m.map) m.map.anisotropy = 4
        if(source.alphaTest || source.transparent) { m.alphaTest = 0.4; m.side = THREE.DoubleSide }
        // vida: fase de la zancada, amplitud, cabeza (0 alta, 1 paciendo) y un azar por ejemplar
        const life = attribute('life', 'vec4'), phase = life.x, stride = life.y, graze = life.z, seed = life.w
        let q = vec3(p)
        if(k.gait === 'fly')
        {
            const span = box.max.x, side = p.x.sign(), out = smoothstep(span * 0.1, span, p.x.abs())
            const flap = sin(phase).mul(stride), bend = sin(phase.sub(0.9)).mul(stride)
            q = vec3(p.x.mul(float(1).sub(out.mul(flap.abs()).mul(0.12))), p.y.add(out.mul(span).mul(flap.mul(0.55).add(bend.mul(out).mul(0.35)))), p.z)
        }
        else
        {
            const belly = H * k.belly
            // centro de las patas delanteras y traseras, medido en el modelo
            const pos = geometry.attributes.position; let f = 0, fn = 0, b = 0, bn = 0
            for(let i = 0; i < pos.count; i++) if(pos.getY(i) < H * 0.16) { const z = pos.getZ(i); if(z > 0) { f += z; fn++ } else { b += z; bn++ } }
            const front = fn ? f / fn : L * 0.5, back = bn ? b / bn : -L * 0.5
            if(k.gait === 'walk' || k.gait === 'bird' || k.gait === 'hop')
            {
                const ahead = k.gait === 'bird' ? float(0) : smoothstep(-0.02, 0.02, p.z.sub((front + back) / 2)), right = smoothstep(-0.005, 0.005, p.x)
                const pivot = k.gait === 'bird' ? float((f + b) / Math.max(1, fn + bn)) : mix(float(back), float(front), ahead)
                // paso cruzado: cada pata, un cuarto de ciclo después (en la carrera del conejo van a pares)
                const turn = phase.add(k.gait === 'hop' ? ahead.mul(2.4) : right.mul(Math.PI).add(k.gait === 'bird' ? 0 : ahead.mul(1.7)))
                const leg = smoothstep(belly, belly * 0.72, p.y), low = smoothstep(belly * 0.6, 0, p.y)
                const swing = sin(turn).mul(stride).mul(0.52).mul(leg), knee = cos(turn).max(0).mul(stride).mul(low)
                const dy = p.y.sub(belly), dz = p.z.sub(pivot)
                const c = cos(swing), s = sin(swing)
                q = vec3(q.x, mix(p.y, dy.mul(c).add(dz.mul(s)).add(belly).add(knee.mul(belly * 0.24)), leg), mix(p.z, dz.mul(c).sub(dy.mul(s)).add(pivot).sub(knee.mul(belly * 0.22)), leg))
                // el cuerpo sube y baja con el paso
                q = q.add(vec3(0, sin(phase.mul(2)).mul(stride).mul(H * 0.012), 0))
                if(k.gait === 'hop') q = q.add(vec3(0, sin(phase).max(0).mul(stride).mul(H * 0.55), 0))
            }
            // cabeza y cuello: giran hacia abajo alrededor de la cruz
            const ny = H * k.neck[0], nz = L * k.neck[1]
            const reachN = smoothstep(nz * 0.72, Math.min(L * 0.96, nz * 1.55), p.z).mul(smoothstep(belly * 0.9, belly * 1.35 + 0.001, p.y))
            const look = sin(seed.mul(50).add(phase.mul(0.02))).mul(0.0)
            const nod = graze.mul(k.bend).add(sin(phase).mul(stride).mul(0.06)).mul(reachN)
            const hy = q.y.sub(ny), hz = q.z.sub(nz), cn = cos(nod), sn = sin(nod)
            q = vec3(q.x.add(look), hy.mul(cn).sub(hz.mul(sn)).add(ny), hz.mul(cn).add(hy.mul(sn)).add(nz))
            // cola y respiración
            const tail = smoothstep(-L * 0.8, -L, p.z).mul(smoothstep(belly * 0.4, H * 0.7, p.y))
            const beat = attribute('beat', 'float')
            q = q.add(vec3(sin(beat.mul(2.3).add(seed.mul(20))).mul(tail).mul(H * 0.06), 0, 0))
            const chest = smoothstep(belly * 0.9, H * 0.6, p.y).mul(smoothstep(L * 0.75, 0, p.z.abs()))
            q = vec3(q.x.mul(float(1).add(sin(beat.mul(1.7).add(seed.mul(9))).mul(chest).mul(0.014))), q.y, q.z)
        }
        // three aplica antes la matriz de cada ejemplar: aquí se suma solo la deformación, girada y a su escala
        const move = q.sub(p), pose = attribute('pose', 'vec3')
        m.positionNode = positionLocal.add(vec3(move.x.mul(pose.x).add(move.z.mul(pose.y)), move.y.mul(pose.z), move.z.mul(pose.x).sub(move.x.mul(pose.y))))
        // pelaje algo distinto en cada ejemplar
        m.colorNode = materialColor.mul(mix(float(0.86), float(1.1), seed))
        return m
    }

    herd(name, list, { scale = [0.92, 1.08], shadow = true, distance = 75 } = {})
    {
        const model = this.models[name]; if(!model || !list.length) return
        const life = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4).setUsage(THREE.DynamicDrawUsage), beat = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1).setUsage(THREE.DynamicDrawUsage), pose = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage)
        const meshes = model.parts.map(({ geometry, source }) =>
        {
            const material = this.material(name, source, model.box, geometry)
            const high = geometry.clone(), low = farGeometry(geometry, 0.3)?.clone() ?? high
            for(const g of [high, low]) { g.setAttribute('life', life); g.setAttribute('beat', beat); g.setAttribute('pose', pose) }
            const mesh = new THREE.InstancedMesh(high, material, list.length)
            mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
            mesh.userData.noShelter = true; this.scene.add(mesh); return { mesh, high, low }
        })
        const kind = KINDS[name], items = list.map(it =>
        {
            const a = { size: this.R(...scale), yaw: this.R(0, 6.28), phase: this.R(0, 6.28), seed: this.rand(), stride: 0, graze: 0, mood: 'graze', until: this.R(0, 8), speed: 0, y: 0, ...it }
            if(kind.r > 0.5 && kind.gait !== 'fly') { a.body = { x: a.x, z: a.z, r: kind.r }; this.colliders.circles.push(a.body) }
            return a
        })
        this.herds.push({ name, kind, items, meshes, life, beat, pose, distance, simple: false })
    }

    tether(list) { if(this.models?.horse) this.herd('horse', list, { distance: 110 }); else this.waiting = list }
    populate()
    {
        const pen = (p, n) => Array.from({ length: n }, () => ({ x: p.x + this.R(-p.w / 2 + 1.6, p.w / 2 - 1.6), z: p.z + this.R(-p.d / 2 + 1.6, p.d / 2 - 1.6), area: { x: p.x, z: p.z, hx: p.w / 2 - 1.2, hz: p.d / 2 - 1.2 } }))
        const field = (x, z, r, n) => Array.from({ length: n }, () => { const a = this.R(0, 6.28), d = Math.sqrt(this.rand()) * r; return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, area: { x, z, r } } })
        this.herd('cow', [...pen(PENS[6], 5), ...field(-450, -20, 12, 3), ...pen(PENS[10], 4), ...pen(PENS[5], 4), ...field(130, -580, 14, 4), ...pen(PENS[0], 4), ...field(-92, 8, 14, 3), ...pen(PENS[3], 4)]); this.herd('cow_black', [...pen(PENS[0], 3), ...field(-92, 8, 14, 3), ...pen(PENS[3], 2)]); this.herd('bull', field(-108, 14, 8, 1))
        this.herd('sheep', [...pen(PENS[7], 9), ...field(-440, -196, 18, 10), ...pen(PENS[8], 7), ...pen(PENS[11], 7), ...field(260, -930, 18, 7), ...pen(PENS[5], 4), ...field(-120, -640, 14, 9), ...pen(PENS[1], 8), ...field(36, -62, 11, 6), ...pen(PENS[4], 7), ...field(262, -48, 6, 3)], { scale: [0.85, 1.08] }); this.herd('goat', [...pen(PENS[9], 7), ...field(690, -520, 10, 4), ...pen(PENS[2], 6), ...field(-150, 40, 9, 3), ...field(30, -308, 9, 4), ...field(206, -300, 8, 4), ...field(-88, -676, 10, 4), ...field(352, -492, 5, 2)], { scale: [0.8, 1.08] })
        this.herd('horse', [...field(-470, 0, 12, 3), ...field(-560, -230, 18, 5), ...field(870, -60, 12, 4), ...field(92, 88, 13, 3), ...field(70, -30, 12, 2), ...field(190, -40, 14, 3), ...field(396, -40, 8, 2), ...field(-70, -640, 18, 5), ...field(110, -500, 16, 4), ...field(312, -500, 5, 1)])
        this.herd('stag', [...field(-420, -790, 16, 2), ...field(-560, -680, 16, 1), ...field(60, -1040, 16, 1), ...field(20, -420, 14, 1), ...field(-150, -600, 14, 1), ...field(300, -150, 16, 1), ...field(470, -150, 14, 1), ...field(-25, -165, 14, 1), ...field(110, -140, 16, 1), ...field(-105, -40, 14, 1)]); this.herd('doe', [...field(-420, -790, 16, 4), ...field(60, -1040, 16, 3), ...field(20, -420, 14, 3), ...field(-150, -600, 14, 3), ...field(300, -150, 16, 3), ...field(470, -150, 14, 3), ...field(-25, -165, 14, 3), ...field(110, -140, 16, 3), ...field(-105, -40, 14, 2)], { scale: [0.82, 1] })
        this.herd('dog', [{ x: 3.4, z: -16.5, area: { x: 2, z: -14, r: 7 }, pet: true }, { x: -118, z: 66, area: { x: -114, z: 66, r: 10 } }, { x: 60, z: 73, area: { x: 58, z: 73, r: 5, hx: 24, hz: 2.4 } }])
        this.herd('cat', [{ x: -1.55, z: -20.2, y: 0.52, yaw: 0.4, still: true }, { x: 52.8, z: 77.4, y: 0.15, yaw: 2.6, still: true }, { x: 24.2, z: 20.5, y: 0.4, yaw: -2.2, still: true }, { x: -31.5, z: -9.6, y: 0, yaw: 0.8, still: true }], { distance: 45 })
        this.herd('rabbit', [...field(-430, 40, 9, 3), ...field(-500, -90, 9, 3), ...field(760, -200, 9, 3), ...field(30, -480, 9, 3), ...field(-40, -580, 9, 3), ...field(285, -498, 10, 3), ...field(400, -575, 9, 2), ...field(275, -70, 9, 3), ...field(392, 30, 9, 3), ...field(180, 100, 9, 2), ...field(18, -52, 9, 3), ...field(-20, 62, 9, 3), ...field(120, 100, 8, 2), ...field(-90, -100, 10, 3)], { distance: 45 })
        const yards = HOUSES.filter(h => h.id === 'house_barn').map(h => ({ x: h.x + Math.sin(h.rot) * 8, z: h.z + Math.cos(h.rot) * 8 }))
        this.herd('hen', yards.flatMap(y => field(y.x, y.z, 5, 8)), { scale: [0.88, 1.08], distance: 45 }); this.herd('rooster', yards.flatMap(y => field(y.x, y.z, 5, 1)), { distance: 45 })
        this.herd('gull', Array.from({ length: 17 }, (_, i) => { const x = i < 9 ? this.R(-85, 40) : this.R(200, 440), z = coastZ(x) - this.R(2, 12); return { x, z, area: { x, z, r: 6 } } }), { distance: 55 })
        // patos: por el río, en grupos
        this.herd('duck', [14, 60, 100, 128, 150].flatMap(i => Array.from({ length: 3 }, () => { const r = RIVER[Math.min(RIVER.length - 40, i + Math.floor(this.R(-5, 5)))], o = this.R(-0.55, 0.55) * r.w; return { x: r.x - r.tz * o, z: r.z + r.tx * o, area: { x: r.x, z: r.z, r: 9 }, y: r.level } })).concat([[318, -30], [352, -62], [326, -84], [350, -10]].flatMap(([x, z]) => Array.from({ length: 4 }, () => ({ x: x + this.R(-5, 5), z: z + this.R(-5, 5), area: { x, z, r: 9 }, y: -0.5 })))), { distance: 55 })
        this.herd('eagle', [{ sky: { x: 130, z: -285, r: 38, h: 96 } }, { sky: { x: 390, z: -640, r: 34, h: 58 } }, { sky: { x: 340, z: -560, r: 26, h: 44 } }, { sky: { x: 330, z: -50, r: 46, h: 40 } }, { sky: { x: PENS[2].x - 60, z: -120, r: 34, h: 38 } }, { sky: { x: -150, z: -150, r: 26, h: 62 } }, { sky: { x: 90, z: 20, r: 40, h: 34 } }], { scale: [1.5, 1.8], shadow: false, distance: 260 })
        this.herd('gull_fly', Array.from({ length: 15 }, (_, i) => ({ sky: { x: -90 + (i * 47) % 160, z: 152 + (i * 13) % 34, r: 8 + (i * 5) % 17, h: 6 + (i * 3) % 12 } })), { scale: [1.4, 1.7], shadow: false, distance: 160 })
    }

    allowed(a, x, z)
    {
        const r = a.area
        if(r.hx ? Math.abs(x - r.x) > r.hx || Math.abs(z - r.z) > r.hz : Math.hypot(x - r.x, z - r.z) > r.r) return false
        if(PONDS.some(q => Math.hypot(x - q.x, z - q.z) < q.r * 1.15)) return false
        return a.y ? true : riverMargin(x, z) > 0.6 && (valley(x, z) ? z < coastZ(x) - 1 : shore(x, z) > 1)
    }

    update(dt, elapsed, player)
    {
        const { m, q, e, p, s } = this.scratch, eye = player.position
        for(const h of this.herds)
        {
            const k = h.kind; let nearest = Infinity, shown = 0
            for(let i = 0; i < h.items.length; i++)
            {
                const a = h.items[i]
                if(k.gait === 'fly') { this.fly(a, dt, elapsed) }
                const d = Math.hypot(a.x - eye.x, a.z - eye.z); nearest = Math.min(nearest, d)
                if(d < h.distance + 15 && k.gait !== 'fly') this.live(a, k, dt, elapsed, eye, d, player)
                const visible = d < h.distance; if(visible) shown++
                // los pequeños andan por encima de la nieve; a los grandes les llega a las patas
                const lift = this.snow && k.gait !== 'fly' && k.gait !== 'swim' && !a.still ? Math.max(this.snow.weather.depth * 0.16, this.snow.weather.depth - k.r * 0.7) : 0
                p.set(a.x, a.y + lift + (k.gait !== 'fly' && k.gait !== 'swim' && !valley(a.x, a.z) ? Math.max(sample(a.x, a.z), -0.3) : 0), a.z); q.setFromEuler(e.set(a.pitch ?? 0, a.yaw, a.roll ?? 0)); s.setScalar(visible ? a.size : 0)
                m.compose(p, q, s)
                for(const { mesh } of h.meshes) mesh.setMatrixAt(i, m)
                h.life.setXYZW(i, a.phase, a.stride, a.graze, a.seed); h.beat.setX(i, elapsed + a.seed * 30); h.pose.setXYZ(i, Math.cos(a.yaw) * a.size, Math.sin(a.yaw) * a.size, a.size)
            }
            const simple = nearest > reach.lod + 6
            for(const part of h.meshes)
            {
                part.mesh.visible = shown > 0
                if(shown) { part.mesh.instanceMatrix.needsUpdate = true; const g = simple ? part.low : part.high; if(part.mesh.geometry !== g) part.mesh.geometry = g }
            }
            if(shown) { h.life.needsUpdate = true; h.beat.needsUpdate = true; h.pose.needsUpdate = true }
        }
    }

    live(a, k, dt, t, eye, d, player)
    {
        // enganchado a un coche o atado: cabecea, cambia el peso de pata y mira alrededor
        if(a.tied) { const w = Math.sin(t * 0.13 + a.seed * 40); a.graze = a.drink ? 0.62 + Math.sin(t * 0.5) * 0.2 : Math.max(0, w) * 0.22 + 0.05 + Math.sin(t * 1.3 + a.seed * 9) * 0.02; a.stride = 0; return }
        if(a.still) { a.graze = 0.5 + Math.sin(t * 0.4 + a.seed * 9) * 0.5; return }
        a.until -= dt
        const scared = k.shy && d < k.shy && player.speed > 0.3
        if(scared) { a.mood = 'flee'; a.until = 1.6 + a.seed; a.target = null }
        else if(a.pet && d > 3.2 && d < 26 && riverMargin(eye.x, eye.z) > 0) { a.mood = 'follow'; a.until = 0.4 } // el perro del refugio te acompaña
        if(a.until <= 0)
        {
            const roll = Math.random()
            a.mood = roll < 0.5 ? 'graze' : roll < 0.7 ? 'look' : 'walk'; a.until = a.mood === 'walk' ? 7 : 3 + Math.random() * 8
            if(a.mood === 'walk')
                for(let n = 0; n < 12; n++)
                {
                    const r = a.area, x = r.x + (Math.random() - 0.5) * 2 * (r.hx ?? r.r), z = r.z + (Math.random() - 0.5) * 2 * (r.hz ?? r.r)
                    if(this.allowed(a, x, z)) { a.target = { x, z }; break }
                }
        }
        let want = 0, aim = a.yaw
        if(a.mood === 'flee') { want = k.run; aim = Math.atan2(a.x - eye.x, a.z - eye.z) + (a.seed - 0.5) * 0.9 }
        else if(a.mood === 'follow') { want = d > 6 ? k.run : k.speed * 1.6; aim = Math.atan2(eye.x - a.x, eye.z - a.z) }
        else if(a.mood === 'walk' && a.target)
        {
            const dx = a.target.x - a.x, dz = a.target.z - a.z
            if(Math.hypot(dx, dz) < 0.5) { a.target = null; a.mood = 'graze'; a.until = 5 + Math.random() * 8 } else { want = k.speed; aim = Math.atan2(dx, dz) }
        }
        a.speed += (want - a.speed) * Math.min(1, dt * (want > a.speed ? 3.5 : 2.5))
        let turn = Math.atan2(Math.sin(aim - a.yaw), Math.cos(aim - a.yaw))
        if(want > 0) a.yaw += Math.sign(turn) * Math.min(Math.abs(turn), dt * (k.r > 0.5 ? 1.7 : 3.6))
        if(a.speed > 0.02)
        {
            const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt
            if(a.mood === 'follow' ? riverMargin(nx, nz) > 0.3 : this.allowed(a, nx, nz)) { a.x = nx; a.z = nz }
            else { a.yaw += dt * 3; a.target = null; if(a.mood === 'walk') a.until = 0 }
            const probe = { x: a.x, z: a.z }, own = a.body; if(own) own.r = 0
            this.colliders.resolve(probe, k.r * 0.7); a.x = probe.x; a.z = probe.z
            if(own) { own.r = k.r; own.x = a.x; own.z = a.z }
        }
        const gait = k.gait === 'swim' ? 0 : Math.min(1, a.speed / (k.speed * 1.15)) * (a.speed > k.speed * 1.5 ? 1.35 : 0.85)
        a.stride += (gait - a.stride) * Math.min(1, dt * 6)
        // la zancada avanza lo que el animal recorre: las patas no patinan
        a.phase += dt * a.speed * 6.283 / Math.max(0.16, k.r * (k.gait === 'bird' ? 1.5 : 2.4) * (a.speed > k.speed * 1.6 ? 2 : 1))
        const bird = k.gait === 'bird', head = a.mood === 'graze' ? (bird ? Math.max(0, Math.sin(t * 5.5 + a.seed * 20)) * (Math.sin(t * 0.7 + a.seed * 30) > -0.3 ? 1 : 0) : 0.86 + Math.sin(t * 1.9 + a.seed * 9) * 0.12) : 0
        a.graze += (head - a.graze) * Math.min(1, dt * (bird ? 14 : 1.8))
        if(k.gait === 'swim') { const r = riverAt(a.x, a.z); a.y = (r?.level ?? -0.5) - 0.045 + Math.sin(t * 1.7 + a.seed * 20) * 0.012; a.roll = Math.sin(t * 1.3 + a.seed * 9) * 0.05; if(r && r.d > r.w * 0.8) { a.yaw = Math.atan2(RIVER[0].x * 0 + a.area.x - a.x, a.area.z - a.z) } }
    }

    // planean en círculo, ganan altura con las corrientes y aletean a ratos
    fly(a, dt, t)
    {
        const c = a.sky, dir = a.seed > 0.5 ? 1 : -1, w = (c.h > 25 ? 7 : 5.5) / c.r * dir, ang = t * w + a.seed * 40
        a.x = c.x + Math.cos(ang) * c.r; a.z = c.z + Math.sin(ang) * c.r
        a.y = c.h + Math.sin(t * 0.23 + a.seed * 20) * c.r * 0.12
        a.yaw = Math.atan2(-Math.sin(ang) * dir, Math.cos(ang) * dir); a.roll = -dir * 0.32; a.pitch = -Math.cos(t * 0.23 + a.seed * 20) * 0.08
        const active = Math.max(0, Math.sin(t * 0.45 + a.seed * 30))
        a.stride += ((active > 0.25 ? 0.85 : 0.06) - a.stride) * Math.min(1, dt * 2); a.phase += dt * (c.h > 25 ? 6.5 : 9)
    }
}
