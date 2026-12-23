import * as THREE from 'three/webgpu'
import { Fn, positionWorld, positionView, texture, vec2, vec3, float, color, mix, smoothstep, sin, cos, time, cameraPosition, normalize, dot, max, pow, reflect, uniform, attribute, positionLocal } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { coastZ, SAND, JETTY } from './coast.js'
import { LAKE_JETTY } from '../config.js'
import { cull } from './Chunks.js'
import { shadeWater, rippleNormals } from './water.js'
import { albedo } from './materials.js'
import { batch } from './batch.js'

// El mar y la playa: agua con olas y espuma, muelle, barcas, rocas, faro y gaviotas.
export class Sea
{
    constructor({ scene, noises, colliders, sunDirection, assets })
    {
        this.sunDirection = day.sun
        this.environment = assets.environment
        this.water(scene, noises)
        this.boats(scene, colliders, assets)
        this.beach(scene, colliders, assets)
        this.lighthouse(scene, colliders, assets)
    }

    water(scene, noises)
    {
        // franjas paralelas a la orilla ("shore" = distancia mar adentro), tupidas donde se ven las olas
        const offsets = [-1.6, -1, -0.4, 0.2, 0.8, 1.4, 2, 2.8]
        for(let d = 3.6; d < 46; d += 1.2) offsets.push(d)
        offsets.push(50, 58, 70, 90, 130, 200, 420, 900)
        const columns = []
        for(let x = -900; x < -150; x += 25) columns.push(x)
        for(let x = -150; x < 550; x += 1.75) columns.push(x)
        for(let x = 550; x <= 1250; x += 25) columns.push(x)
        const position = [], shore = [], index = []
        for(const x of columns)
            for(const d of offsets) { position.push(x, 0.035 + Math.min(0.03, Math.max(0, d) * 0.003), coastZ(x) + d); shore.push(d) }
        const n = offsets.length
        for(let i = 0; i < columns.length - 1; i++)
            for(let j = 0; j < n - 1; j++)
            {
                const a = i * n + j, b = a + n
                index.push(a, a + 1, b, a + 1, b + 1, b)
            }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1))
        g.setIndex(index)

        const ripples = rippleNormals()
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
        const d = attribute('shore', 'float'), p = positionWorld.xz

        // olas de Gerstner que entran hacia la playa: [dirección x, z, longitud, altura]
        const waves = [[0.1, -1, 11, 0.13], [-0.38, -0.92, 6.3, 0.07], [0.52, -0.85, 3.9, 0.035]]
        const amplitude = smoothstep(0.5, 14, attribute('shore', 'float')).mul(smoothstep(260, 90, positionLocal.z))
        const phase = (w) => { const k = Math.PI * 2 / w[2], len = Math.hypot(w[0], w[1]); return { k, x: w[0] / len, z: w[1] / len, speed: Math.sqrt(9.8 * k) } }
        let displaced = positionLocal
        for(const w of waves)
        {
            const q = phase(w)
            const a = positionLocal.x.mul(q.x).add(positionLocal.z.mul(q.z)).mul(q.k).sub(time.mul(q.speed))
            const h = amplitude.mul(w[3])
            displaced = displaced.add(vec3(cos(a).mul(h).mul(q.x), sin(a).mul(h).add(h.mul(0.55)), cos(a).mul(h).mul(q.z)))
        }
        material.positionNode = displaced

        material.colorNode = Fn(() =>
        {
            // pendiente: las olas grandes más dos capas de rizos
            let sx = float(0), sz = float(0), crest = float(0)
            const amp = smoothstep(0.5, 14, d)
            for(const w of waves)
            {
                const q = phase(w)
                const a = p.x.mul(q.x).add(p.y.mul(q.z)).mul(q.k).sub(time.mul(q.speed))
                const slope = cos(a).mul(q.k * w[3]).mul(amp)
                sx = sx.add(slope.mul(q.x)); sz = sz.add(slope.mul(q.z))
                crest = crest.add(sin(a).mul(w[3]).mul(amp))
            }
            const r1 = texture(ripples, p.mul(0.11).add(vec2(time.mul(0.013), time.mul(-0.031)))).xy.sub(0.5)
            const r2 = texture(ripples, p.mul(0.37).add(vec2(time.mul(-0.047), time.mul(-0.029)))).xy.sub(0.5)
            const r3 = texture(ripples, p.mul(0.023).add(vec2(time.mul(0.006), time.mul(-0.009)))).xy.sub(0.5)
            const detail = r1.mul(0.55).add(r2.mul(0.35)).add(r3.mul(0.6))
            const distance = positionView.length()
            const calm = smoothstep(350, 30, distance).mul(0.75).add(0.25)
            const normal = normalize(vec3(sx.negate().add(detail.x.mul(calm)), 1, sz.negate().add(detail.y.mul(calm))))

            // espuma: burbujas a dos escalas, rompientes que avanzan y la lámina de la orilla
            const n1 = texture(noises.perlin, p.mul(0.045).add(vec2(time.mul(0.012), time.mul(-0.02)))).r
            const n2 = texture(noises.perlin, p.mul(0.13).add(vec2(time.mul(-0.03), time.mul(-0.017)))).r
            const bubbles = texture(noises.voronoi ?? noises.perlin, p.mul(0.9).add(detail.mul(0.3))).r
            const lace = texture(noises.perlin, p.mul(1.3).add(vec2(time.mul(0.09), time.mul(-0.05)))).r.add(bubbles.mul(0.35))
            const swash = sin(time.mul(0.8).add(p.x.mul(0.09)).add(n1.mul(4))).mul(1.1)
            const edge = smoothstep(1.5, 0.1, d.add(n2.sub(0.5).mul(2.6)).add(swash))
            const breakers = smoothstep(0.82, 1.0, sin(d.mul(0.75).add(time.mul(1.45)).add(n1.mul(7)))).mul(smoothstep(15, 4, d)).mul(smoothstep(1, 3, d))
            const whitecaps = smoothstep(0.17, 0.22, crest.add(n2.mul(0.1))).mul(smoothstep(8, 20, d))
            const foam = edge.add(breakers).add(whitecaps.mul(0.5)).mul(smoothstep(0.42, 0.95, lace)).add(edge.mul(0.35)).clamp(0, 1)

            // la playa baja suave y luego cae: el fondo de arena se ve con sus cáusticas hasta un par de metros
            const depth = smoothstep(0, 9, d).mul(d.max(0)).mul(0.11).add(smoothstep(12, 60, d).mul(9)).add(crest.mul(0.8)).max(0.01)
            const sand = albedo('sand')
            const bed = (q) => texture(sand, q.mul(0.24)).rgb.mul(sin(q.y.mul(5.2).add(sin(q.x.mul(0.7)).mul(1.4))).mul(0.06).add(0.86))
            const scatter = mix(color('#1b8f94'), color('#0a3a58'), smoothstep(4, 70, d)).add(color('#2fbfa0').mul(crest.mul(2.2).clamp(0, 0.5)).mul(smoothstep(70, 4, d)))
            return shadeWater({ normal, depth, bed, absorb: [0.62, 0.17, 0.12], scatter, foam, sunDirection: this.sunDirection, environment: this.environment, causticScale: 0.13 })
        })()
        // transparente en la orilla: se ve la arena del fondo
        const foamEdge = smoothstep(1.2, -0.2, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(1.1)))
        material.opacityNode = smoothstep(-0.6, 1.6, d).mul(0.75).add(0.22).max(foamEdge.mul(0.85)).mul(smoothstep(-1.6, -0.6, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(0.6))))
        const mesh = new THREE.Mesh(g, material)
        mesh.frustumCulled = false
        scene.add(mesh)
    }

    // muelle y barcas de madera (modelados en Blender: blender/build_props.py)
    boats(scene, colliders, assets)
    {
        const place = (name, x, y, z, yaw = 0, roll = 0) =>
        {
            const holder = new THREE.Group()
            holder.position.set(x, y, z); holder.rotation.set(0, yaw, roll, 'YXZ')
            const model = assets.props.getObjectByName(name).clone(true)
            holder.add(model); scene.add(holder)
            return holder
        }
        const z0 = coastZ(JETTY.x) - 4
        place('jetty', JETTY.x, 0, z0)
        for(let i = 0; i < 8; i++)
            for(const s of [-1, 1]) colliders.circles.push({ x: JETTY.x + s * (JETTY.hw + 0.09), z: z0 + 1.2 + i * 2.9, r: 0.14 })

        const beached = (name, x, back, yaw, roll) =>
        {
            const z = coastZ(x) - back
            place(name, x, 0.0, z, yaw, roll)
            for(const d of [-1.3, 0, 1.3]) colliders.circles.push({ x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, r: 0.85 })
        }
        beached('boat_blue', -11, 4.6, 0.6, 0.17)
        beached('boat_red', -33, 6, -0.9, -0.15)
        // el embarcadero del lago y sus barcas, que cabecean
        const jx = LAKE_JETTY.x, jz = LAKE_JETTY.z
        const pier = [place('jetty', jx, 0, jz, Math.PI / 2)]
        this.moored = [['boat_red', jx + 9, jz + 2.4, 1.5], ['boat_blue', jx + 15.5, jz - 2.5, 1.66], ['boat_green', jx + 40, jz - 34, 0.7]].map(([name, x, z, yaw], i) => { const b = place(name, x, -0.62, z, yaw); pier.push(b); colliders.circles.push({ x, z, r: 1 }); return { b, i } })
        cull([{ x: jx, z: jz }, { x: jx + 20, z: jz - 15 }], pier, 210)
        this.floating = place('boat_green', JETTY.x + 3.0, -0.16, coastZ(JETTY.x) + 9, 0.08)
        colliders.circles.push({ x: JETTY.x + 3.0, z: coastZ(JETTY.x) + 9, r: 1.0 })
    }

    beach(scene, colliders, assets)
    {
        const rand = mulberry32(431)
        const R = (a, b) => a + rand() * (b - a)
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.8, ...o })
        const add = (geometry, material, x, y, z, parent = scene) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

        const stones = new THREE.Group(); scene.add(stones)
        // rocas en los extremos de la playa, y conchas y piedrecitas por la arena
        for(let i = 0; i < 130; i++)
        {
            const x = i % 3 === 2 ? R(478, 545) : (i % 2 ? 1 : -1) * R(72, 125), z = coastZ(x) + R(-9, 5), s = R(0.3, 1.9)
            const source = assets.rocks[i % assets.rocks.length]
            const rock = add(source.geometry, source.material, x, -s * 0.05, z, stones)
            rock.scale.set(s * 1.25, s * R(0.9, 1.7), s * R(0.9, 1.5)); rock.rotation.y = R(0, 6)
            if(s > 0.7) colliders.circles.push({ x, z, r: s * 0.95 })
        }
        batch(stones, { cell: 45, distance: 200 })
        const shells = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), paint('#ffffff'), 3000)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color()
        const tones = ['#efe2cc', '#c9a98a', '#9b8c7a', '#e9c3b0', '#f7f1e4']
        for(let i = 0; i < 3000; i++)
        {
            const x = i < 1500 ? R(-80, 80) : R(130, 470), z = coastZ(x) - Math.pow(rand(), 1.6) * (SAND - 3), s = R(0.02, 0.06)
            m.compose(new THREE.Vector3(x, s * 0.2, z), q.setFromEuler(e.set(0, R(0, 6), 0)), new THREE.Vector3(s, s * 0.35, s * R(0.6, 1.4)))
            shells.setMatrixAt(i, m); shells.setColorAt(i, col.set(tones[i % 5]))
        }
        shells.computeBoundingSphere(); shells.receiveShadow = true
        scene.add(shells)
    }

    lighthouse(scene, colliders, assets)
    {
        const x = -98, z = coastZ(-98) - 3, rot = Math.atan2(-x, -z)
        const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g)
        const tower = new THREE.Group(); tower.rotation.y = rot; g.add(tower)
        const model = assets.props.getObjectByName('lighthouse').clone(true)
        tower.add(model)
        const H = 15.3 // la linterna queda a 1,6 + H + 1,4
        const beamMaterial = new THREE.MeshBasicNodeMaterial({ color: '#fff0c2', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        beamMaterial.opacityNode = day.night.mul(0.2).add(0.05).mul(smoothstep(-24, -2, positionLocal.x.abs().negate()))
        this.beam = new THREE.Group(); this.beam.position.y = 1.6 + H + 1.4; g.add(this.beam)
        for(const s of [-1, 1])
        {
            const cone = new THREE.CylinderGeometry(2.4, 0.25, 26, 20, 1, true)
            cone.rotateZ(-s * Math.PI / 2); cone.translate(s * 14, 0, 0)
            this.beam.add(new THREE.Mesh(cone, beamMaterial))
        }
        colliders.circles.push({ x, z, r: 4.6 })
        colliders.boxes.push({ x: x - 3.6 * Math.cos(rot) - 0.6 * Math.sin(rot), z: z + 3.6 * Math.sin(rot) - 0.6 * Math.cos(rot), hw: 2, hd: 1.8, rot, h: 4 })
    }

    update(elapsed)
    {
        this.beam.rotation.y = elapsed * 0.5
        for(const { b, i } of this.moored) { b.position.y = -0.6 + Math.sin(elapsed * 1.1 + i * 2) * 0.03; b.rotation.z = Math.sin(elapsed * 0.9 + i * 3) * 0.03 }
        this.floating.position.y = -0.14 + Math.sin(elapsed * 1.4) * 0.07
        this.floating.rotation.z = Math.sin(elapsed * 1.1) * 0.05
    }
}
