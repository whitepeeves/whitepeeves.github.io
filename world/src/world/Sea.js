import * as THREE from 'three/webgpu'
import { Fn, positionWorld, texture, vec2, vec3, float, color, mix, smoothstep, sin, time, cameraPosition, normalize, dot, pow, transformNormalToView, attribute, positionLocal } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { coastZ, SAND, JETTY } from './coast.js'

// El mar y la playa: agua con olas y espuma, muelle, barcas, sombrillas, casetas, faro y gaviotas.
export class Sea
{
    constructor({ scene, noises, colliders })
    {
        this.water(scene, noises)
        this.beach(scene, colliders)
        this.lighthouse(scene, colliders)
        this.gulls(scene)
    }

    water(scene, noises)
    {
        // franjas paralelas a la orilla; el atributo "shore" es la distancia mar adentro
        const xs = 360, offsets = [-1.6, -0.6, 0, 1, 2.5, 4.5, 8, 14, 24, 45, 90, 200, 420, 900]
        const position = [], shore = [], index = []
        for(let i = 0; i <= xs; i++)
        {
            const x = -900 + i * 5
            for(const d of offsets) { position.push(x, 0.035 + Math.min(0.03, Math.max(0, d) * 0.003), coastZ(x) + d); shore.push(d) }
        }
        const n = offsets.length
        for(let i = 0; i < xs; i++)
            for(let j = 0; j < n - 1; j++)
            {
                const a = i * n + j, b = a + n
                index.push(a, a + 1, b, a + 1, b + 1, b)
            }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setAttribute('shore', new THREE.Float32BufferAttribute(shore, 1))
        g.setIndex(index)

        const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.16, metalness: 0, transparent: true, depthWrite: false, fog: false })
        const d = attribute('shore', 'float'), p = positionWorld.xz
        const n1 = texture(noises.perlin, p.mul(0.045).add(vec2(time.mul(0.012), time.mul(-0.02)))).r
        const n2 = texture(noises.perlin, p.mul(0.13).add(vec2(time.mul(-0.03), time.mul(-0.017)))).r
        const n3 = texture(noises.perlin, p.mul(0.41).add(vec2(time.mul(0.05), time.mul(-0.06)))).r
        material.normalNode = Fn(() =>
        {
            const swell = sin(p.y.mul(0.55).add(time.mul(1.3)).add(n1.mul(5))).mul(0.12)
            return transformNormalToView(normalize(vec3(n2.sub(0.5).mul(0.6).add(n3.sub(0.5).mul(0.35)), 1, swell.add(n1.sub(0.5).mul(0.5)).add(n3.sub(0.5).mul(0.3)))))
        })()
        const deep = mix(color('#2fa9a0'), color('#1d5f86'), smoothstep(2, 30, d))
        const sea = mix(deep, color('#173f63'), smoothstep(30, 220, d))
        // reflejo del cielo al mirar rasante
        const view = normalize(cameraPosition.sub(positionWorld))
        const fresnel = pow(float(1).sub(view.y.abs()), 4)
        const reflected = mix(sea, color('#e3c3ab'), fresnel.mul(0.75))
        // espuma: líneas que avanzan hacia la orilla y el borde donde rompe
        const lines = smoothstep(0.86, 1.0, sin(d.mul(1.15).add(time.mul(1.5)).add(n1.mul(7)))).mul(smoothstep(11, 2, d))
        const edge = smoothstep(1.3, -0.3, d.add(n2.sub(0.5).mul(2.4)).add(sin(time.mul(0.9).add(p.x.mul(0.12))).mul(0.6)))
        const foam = lines.add(edge).mul(n3.mul(0.9).add(0.35)).clamp(0, 1)
        material.colorNode = mix(reflected, color('#f4f7f4'), foam)
        material.emissiveNode = color('#e3c3ab').mul(fresnel.mul(0.18)).add(color('#1b4f66').mul(0.12))
        material.opacityNode = smoothstep(-1.5, 2.5, d).mul(0.55).add(0.4).max(foam).mul(smoothstep(-1.6, -0.7, d))
        const mesh = new THREE.Mesh(g, material)
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        scene.add(mesh)
    }

    beach(scene, colliders)
    {
        const rand = mulberry32(431)
        const R = (a, b) => a + rand() * (b - a)
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.8, ...o })
        const wood = paint('#8a6844'), dark = paint('#4e3a28'), white = paint('#efeade'), red = paint('#b8382c'), blue = paint('#2f6390'), yellow = paint('#e0b23a'), green = paint('#3f7a5c')
        const add = (geometry, material, x, y, z, parent = scene) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

        // muelle de tablas sobre pilotes
        const z0 = coastZ(JETTY.x) - 4
        for(let z = z0; z < z0 + JETTY.length + 4; z += 0.34) add(new THREE.BoxGeometry(JETTY.hw * 2, 0.08, 0.31), wood, JETTY.x + R(-0.03, 0.03), 0.3, z)
        for(let z = z0 + 0.5; z < z0 + JETTY.length + 4; z += 3)
            for(const s of [-1, 1])
            {
                add(new THREE.CylinderGeometry(0.13, 0.15, 1.5, 10), dark, JETTY.x + s * (JETTY.hw + 0.05), 0.1, z)
                if(z > z0 + 5) add(new THREE.CylinderGeometry(0.05, 0.05, 0.7, 8), dark, JETTY.x + s * (JETTY.hw + 0.05), 1.1, z)
                colliders.circles.push({ x: JETTY.x + s * (JETTY.hw + 0.1), z, r: 0.16 })
            }

        // barcas: casco afilado con borda, bancadas y remos
        const boat = (x, z, yaw, paintColor, lean) =>
        {
            const g = new THREE.Group()
            g.position.set(x, lean ? 0.12 : 0.24, z); g.rotation.set(0, yaw, lean, 'YXZ'); scene.add(g)
            const hull = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)
            hull.scale(0.8, 0.55, 2.1)
            add(hull, paint(paintColor, { side: THREE.DoubleSide }), 0, 0.2, 0, g)
            const rim = new THREE.TorusGeometry(1, 0.05, 8, 48); rim.rotateX(Math.PI / 2); rim.scale(0.8, 1, 2.1)
            add(rim, white, 0, 0.21, 0, g)
            for(const bz of [-0.8, 0.2, 1.1]) add(new THREE.BoxGeometry(1.45 - Math.abs(bz) * 0.3, 0.06, 0.26), wood, 0, 0.05, bz, g)
            for(const s of [-1, 1]) { const oar = add(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8), wood, s * 0.35, 0.14, -0.1, g); oar.rotation.set(Math.PI / 2, 0, s * 0.08); add(new THREE.BoxGeometry(0.16, 0.03, 0.5), wood, s * 0.42, 0.14, 1.15, g) }
            colliders.circles.push({ x, z, r: 1.2 })
            return g
        }
        boat(-12, coastZ(-12) - 4.5, 0.5, '#2f6390', 0.14)
        boat(-32, coastZ(-32) - 6, -0.8, '#b8382c', -0.12)
        this.floating = boat(JETTY.x + 3.2, coastZ(JETTY.x) + 9, 0.1, '#3f7a5c', 0)

        // sombrillas a rayas con toalla
        for(let i = 0; i < 9; i++)
        {
            const x = 4 + i * 6.5 + R(-1.5, 1.5), z = coastZ(x) - R(6, 13)
            const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.z = R(-0.14, 0.14); scene.add(g)
            add(new THREE.CylinderGeometry(0.035, 0.035, 2.3, 8), white, 0, 1.15, 0, g)
            const stripe = [red, blue, yellow, green][i % 4]
            for(let k = 0; k < 12; k++) add(new THREE.ConeGeometry(1.35, 0.55, 3, 1, true, k * Math.PI / 6, Math.PI / 6), k % 2 ? white : stripe, 0, 2.25, 0, g).material.side = THREE.DoubleSide
            add(new THREE.SphereGeometry(0.07, 8, 6), stripe, 0, 2.56, 0, g)
            const towel = new THREE.Group(); towel.position.set(x + 1.2, 0.03, z + 0.3); towel.rotation.y = R(-0.5, 0.5); scene.add(towel)
            add(new THREE.BoxGeometry(0.9, 0.025, 1.8), [blue, red, green, yellow][i % 4], 0, 0, 0, towel)
            for(const s of [-0.55, 0, 0.55]) add(new THREE.BoxGeometry(0.9, 0.03, 0.14), white, 0, 0.002, s, towel)
            if(i % 3 === 0) add(new THREE.SphereGeometry(0.22, 20, 14), red, x - 1.3, 0.22, z + 1)
            colliders.circles.push({ x, z, r: 0.1 })
        }

        // casetas de baño de colores
        for(let i = 0; i < 6; i++)
        {
            const x = -62 + i * 2.6, z = coastZ(x) - SAND + 6, body = [red, blue, yellow, green, blue, red][i]
            const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g)
            for(let k = 0; k < 9; k++) add(new THREE.BoxGeometry(0.2, 2.1, 1.7), k % 2 ? white : body, -0.8 + k * 0.2, 1.2, 0, g)
            add(new THREE.BoxGeometry(2.0, 0.14, 1.95), dark, 0, 0.12, 0, g)
            for(const s of [-1, 1]) add(new THREE.BoxGeometry(1.25, 0.1, 2.05), body, s * 0.52, 2.55, 0, g).rotation.z = -s * 0.62
            add(new THREE.BoxGeometry(0.75, 1.7, 0.08), dark, 0, 1.05, 0.88, g)
            add(new THREE.SphereGeometry(0.04, 8, 6), yellow, 0.25, 1.05, 0.95, g)
            colliders.boxes.push({ x, z, hw: 1.0, hd: 0.9, rot: 0, h: 2.8 })
        }

        // rocas en los extremos de la playa, y conchas y piedrecitas por la arena
        const rockGeometry = new THREE.IcosahedronGeometry(1, 3)
        const p = rockGeometry.attributes.position
        for(let i = 0; i < p.count; i++)
        {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.sin(x * 4 + y * 3) * 0.17 + Math.sin(z * 7 - y * 5) * 0.09 + Math.sin(x * 13 + z * 11) * 0.04
            p.setXYZ(i, x * k, y * k, z * k)
        }
        rockGeometry.computeVertexNormals()
        const rockMaterial = paint('#7d756a', { flatShading: true })
        for(let i = 0; i < 90; i++)
        {
            const x = (i % 2 ? 1 : -1) * R(72, 125), z = coastZ(x) + R(-9, 5), s = R(0.3, 1.9)
            const rock = add(rockGeometry, rockMaterial, x, s * 0.15, z)
            rock.scale.set(s, s * R(0.45, 0.85), s * R(0.7, 1.2)); rock.rotation.y = R(0, 6)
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

    lighthouse(scene, colliders)
    {
        const x = -98, z = coastZ(-98) - 3
        const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g)
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.75, ...o })
        const white = paint('#f0ece2'), red = paint('#b33a2e'), stone = paint('#8a8278', { flatShading: true }), iron = paint('#22262a', { metalness: 0.7, roughness: 0.4 })
        const add = (geometry, material, y, px = 0, pz = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(px, y, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m }
        add(new THREE.CylinderGeometry(4.2, 5.2, 1.6, 11), stone, 0.8)
        const H = 15, radius = (t) => 2.6 - t * 1.1
        for(let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(radius((i + 1) / 6), radius(i / 6), H / 6, 28), i % 2 ? red : white, 1.6 + H / 12 + i * H / 6)
        for(const y of [4, 8, 12]) add(new THREE.BoxGeometry(0.5, 0.8, 0.2), iron, y, 0, -radius((y - 1.6) / H) + 0.02)
        add(new THREE.BoxGeometry(1, 1.9, 0.3), iron, 2.55, 0, -radius(0.05))
        add(new THREE.CylinderGeometry(2.2, 2.0, 0.3, 24), iron, 1.6 + H + 0.1)
        for(let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; add(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), iron, 1.6 + H + 0.7, Math.cos(a) * 2.05, Math.sin(a) * 2.05) }
        const rail = add(new THREE.TorusGeometry(2.05, 0.05, 6, 36), iron, 1.6 + H + 1.15); rail.rotation.x = Math.PI / 2
        add(new THREE.CylinderGeometry(1.15, 1.15, 1.7, 12), paint('#ffe9b0', { emissive: new THREE.Color('#ffc45e'), emissiveIntensity: 1.6 }), 1.6 + H + 1.1)
        for(let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; add(new THREE.BoxGeometry(0.07, 1.75, 0.07), iron, 1.6 + H + 1.1, Math.cos(a) * 1.18, Math.sin(a) * 1.18) }
        add(new THREE.ConeGeometry(1.55, 1.3, 12), red, 1.6 + H + 2.6)
        add(new THREE.SphereGeometry(0.22, 12, 10), iron, 1.6 + H + 3.35)
        const beamMaterial = new THREE.MeshBasicNodeMaterial({ color: '#fff0c2', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        beamMaterial.opacityNode = float(0.11).mul(smoothstep(-24, -2, positionLocal.x.abs().negate()))
        this.beam = new THREE.Group(); this.beam.position.y = 1.6 + H + 1.1; g.add(this.beam)
        for(const s of [-1, 1])
        {
            const cone = new THREE.CylinderGeometry(2.4, 0.25, 26, 20, 1, true)
            cone.rotateZ(-s * Math.PI / 2); cone.translate(s * 14, 0, 0)
            this.beam.add(new THREE.Mesh(cone, beamMaterial))
        }
        colliders.circles.push({ x, z, r: 5 })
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
        this.floating.position.y = 0.2 + Math.sin(elapsed * 1.4) * 0.07
        this.floating.rotation.z = Math.sin(elapsed * 1.1) * 0.05
    }
}
