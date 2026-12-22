import * as THREE from 'three/webgpu'
import { Fn, positionWorld, positionView, texture, vec2, vec3, float, color, mix, smoothstep, sin, cos, time, cameraPosition, normalize, dot, max, pow, reflect, uniform, attribute, positionLocal } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { coastZ, SAND, JETTY } from './coast.js'

// mapa de rizos que se repite sin costuras: suma de ondas con un número entero de crestas por lado
function rippleNormals(size = 256)
{
    const rand = mulberry32(64)
    const waves = Array.from({ length: 28 }, () =>
    {
        const kx = Math.round((rand() - 0.5) * 22), ky = Math.round((rand() - 0.5) * 22) || 3
        return { kx, ky, phase: rand() * 6.283, amp: 1 / Math.pow(Math.hypot(kx, ky), 1.35) }
    })
    const slope = new Float32Array(size * size * 2)
    let peak = 0
    for(let j = 0; j < size; j++)
        for(let i = 0; i < size; i++)
        {
            let sx = 0, sy = 0
            for(const w of waves)
            {
                const c = Math.cos((w.kx * i + w.ky * j) / size * 6.283 + w.phase) * w.amp
                sx += c * w.kx; sy += c * w.ky
            }
            slope[(j * size + i) * 2] = sx; slope[(j * size + i) * 2 + 1] = sy
            peak = Math.max(peak, Math.abs(sx), Math.abs(sy))
        }
    const data = new Uint8Array(size * size * 4)
    for(let k = 0; k < size * size; k++)
    {
        data[k * 4] = 127.5 + slope[k * 2] / peak * 127
        data[k * 4 + 1] = 127.5 + slope[k * 2 + 1] / peak * 127
        data[k * 4 + 2] = data[k * 4 + 3] = 255
    }
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
}

// El mar y la playa: agua con olas y espuma, muelle, barcas, rocas, faro y gaviotas.
export class Sea
{
    constructor({ scene, noises, colliders, sunDirection, assets })
    {
        this.sunDirection = uniform(sunDirection.clone().normalize())
        this.water(scene, noises)
        this.boats(scene, colliders, assets)
        this.beach(scene, colliders, assets)
        this.lighthouse(scene, colliders, assets)
        this.gulls(scene)
    }

    water(scene, noises)
    {
        // franjas paralelas a la orilla ("shore" = distancia mar adentro), tupidas donde se ven las olas
        const offsets = [-1.6, -1, -0.4, 0.2, 0.8, 1.4, 2, 2.8]
        for(let d = 3.6; d < 46; d += 1.2) offsets.push(d)
        offsets.push(50, 58, 70, 90, 130, 200, 420, 900)
        const columns = []
        for(let x = -900; x < -150; x += 25) columns.push(x)
        for(let x = -150; x < 150; x += 1.5) columns.push(x)
        for(let x = 150; x <= 900; x += 25) columns.push(x)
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

            const view = normalize(cameraPosition.sub(positionWorld))
            const fresnel = pow(float(1).sub(max(dot(normal, view), 0)), 5).mul(0.93).add(0.025)

            // reflejo del cielo del atardecer en la dirección reflejada
            const bounced = reflect(view.negate(), normal)
            const up = bounced.y.abs()
            const skyColor = mix(color('#f0c49a'), color('#5679b4'), pow(up, 0.55))
            const s = max(dot(bounced, this.sunDirection), 0)
            const glitter = vec3(1.0, 0.82, 0.55).mul(pow(s, 900).mul(16).add(pow(s, 90).mul(0.55)))
            const mirrored = skyColor.add(glitter)

            // color del agua según la profundidad; las crestas dejan pasar la luz
            const shallow = mix(color('#4fc2b0'), color('#15808c'), smoothstep(1, 12, d))
            const deep = mix(shallow, color('#0e4667'), smoothstep(8, 45, d))
            const body = mix(deep, color('#092c4a'), smoothstep(45, 200, d))
                .add(color('#2fbfa0').mul(crest.mul(1.6).clamp(0, 0.45)).mul(smoothstep(60, 5, d)))
                .mul(normal.x.mul(0.25).add(0.95))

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

            const water = mix(body, mirrored, fresnel).add(glitter.mul(0.12))
            return mix(water, vec3(0.93, 0.94, 0.9), foam)
        })()
        // transparente en la orilla: se ve la arena del fondo
        const foamEdge = smoothstep(1.2, -0.2, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(1.1)))
        material.opacityNode = smoothstep(-0.5, 7, d).mul(0.72).add(0.25).max(foamEdge.mul(0.85)).mul(smoothstep(-1.6, -0.6, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(0.6))))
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
        this.floating = place('boat_green', JETTY.x + 3.0, -0.16, coastZ(JETTY.x) + 9, 0.08)
        colliders.circles.push({ x: JETTY.x + 3.0, z: coastZ(JETTY.x) + 9, r: 1.0 })
    }

    beach(scene, colliders, assets)
    {
        const rand = mulberry32(431)
        const R = (a, b) => a + rand() * (b - a)
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.8, ...o })
        const add = (geometry, material, x, y, z, parent = scene) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

        // rocas en los extremos de la playa, y conchas y piedrecitas por la arena
        for(let i = 0; i < 90; i++)
        {
            const x = (i % 2 ? 1 : -1) * R(72, 125), z = coastZ(x) + R(-9, 5), s = R(0.3, 1.9)
            const source = assets.rocks[i % assets.rocks.length]
            const rock = add(source.geometry, source.material, x, -s * 0.05, z)
            rock.scale.set(s * 1.25, s * R(0.9, 1.7), s * R(0.9, 1.5)); rock.rotation.y = R(0, 6)
            if(s > 0.7) colliders.circles.push({ x, z, r: s * 0.95 })
        }
        const shells = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), paint('#ffffff'), 1600)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color()
        const tones = ['#efe2cc', '#c9a98a', '#9b8c7a', '#e9c3b0', '#f7f1e4']
        for(let i = 0; i < 1600; i++)
        {
            const x = R(-80, 80), z = coastZ(x) - Math.pow(rand(), 1.6) * (SAND - 3), s = R(0.02, 0.06)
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
        beamMaterial.opacityNode = float(0.11).mul(smoothstep(-24, -2, positionLocal.x.abs().negate()))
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

    gulls(scene)
    {
        const white = new THREE.MeshStandardNodeMaterial({ color: '#f3f3ef', roughness: 0.8, side: THREE.DoubleSide })
        const tip = new THREE.MeshStandardNodeMaterial({ color: '#3b3f45', roughness: 0.8, side: THREE.DoubleSide })
        const tri = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return g }
        const inner = tri([[0, 0, 0.14], [0.55, 0, 0.06], [0, 0, -0.14], [0, 0, -0.14], [0.55, 0, 0.06], [0.5, 0, -0.1]])
        const outer = tri([[0.55, 0, 0.06], [1.05, 0, -0.14], [0.5, 0, -0.1]])
        const body = new THREE.SphereGeometry(0.11, 10, 8); body.scale(1, 0.85, 2.6)
        this.flock = Array.from({ length: 16 }, (_, i) =>
        {
            const g = new THREE.Group()
            const wings = [1, -1].map(s => { const w = new THREE.Group(); w.scale.x = s; w.add(new THREE.Mesh(inner, white), new THREE.Mesh(outer, tip)); g.add(w); return w })
            g.add(new THREE.Mesh(body, white))
            scene.add(g)
            return { g, wings, cx: -90 + (i * 47) % 160, cz: 150 + (i * 13) % 36, r: 7 + (i * 5) % 17, h: 6 + (i * 3) % 11, speed: (0.16 + (i % 5) * 0.035) * (i % 2 ? 1 : -1), phase: i * 1.9 }
        })
    }

    update(elapsed)
    {
        for(const b of this.flock)
        {
            const a = elapsed * b.speed + b.phase
            b.g.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(elapsed * 0.7 + b.phase) * 0.8, b.cz + Math.sin(a) * b.r)
            b.g.rotation.set(0, -a + (b.speed > 0 ? 0 : Math.PI), -Math.sign(b.speed) * 0.25, 'YXZ')
            // aletean a ratos y planean el resto
            const flap = Math.sin(elapsed * 7 + b.phase) * 0.55 * Math.max(0, Math.sin(elapsed * 0.5 + b.phase))
            b.wings[0].rotation.z = 0.12 + flap; b.wings[1].rotation.z = -0.12 - flap
        }
        this.beam.rotation.y = elapsed * 0.5
        this.floating.position.y = -0.14 + Math.sin(elapsed * 1.4) * 0.07
        this.floating.rotation.z = Math.sin(elapsed * 1.1) * 0.05
    }
}
