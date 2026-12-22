import * as THREE from 'three/webgpu'
import { logWallTexture, plankTexture, shingleTexture, stoneTexture, windowGlowTexture, signTexture } from './textures.js'
import { mulberry32 } from './shapes.js'

// Cabaña de la zona "Identidad". Mira hacia +Z. Origen local en el centro de la planta.
export class Cabin
{
    constructor({ scene, x, z, colliders, quality })
    {
        this.group = new THREE.Group()
        this.group.position.set(x, 0, z)
        scene.add(this.group)
        this.x = x; this.z = z
        this.smoke = []
        this.windowMats = []

        const std = (opts) => new THREE.MeshStandardNodeMaterial(opts)
        const logs = std({ map: logWallTexture([2.6, 1.5]), roughness: 0.92 })
        const logsSide = std({ map: logWallTexture([2.0, 1.5]), roughness: 0.92 })
        const wood = std({ map: plankTexture([1, 1]), roughness: 0.9 })
        const darkWood = std({ map: plankTexture([1, 1], [92, 62, 40]), roughness: 0.88 })
        const doorWood = std({ map: plankTexture([1, 1.4], [120, 52, 40]), roughness: 0.82 })
        const roofMat = std({ map: shingleTexture([5, 2.2]), roughness: 0.95 })
        const stone = std({ map: stoneTexture([4, 0.5]), roughness: 0.97 })
        const stoneChim = std({ map: stoneTexture([1.2, 3]), roughness: 0.97 })
        const iron = std({ color: '#262626', roughness: 0.5, metalness: 0.7 })
        const brass = std({ color: '#c8963c', roughness: 0.35, metalness: 0.85 })
        const glowTex = windowGlowTexture()

        const box = (w, h, d, mat, px, py, pz, { cast = true, receive = true } = {}) =>
        {
            const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
            m.position.set(px, py, pz); m.castShadow = cast; m.receiveShadow = receive
            this.group.add(m)
            return m
        }

        const W = 7.2, D = 5.6, WALL = 3.1, BASE = 0.38

        // cimientos y muros
        box(W + 0.5, BASE, D + 0.5, stone, 0, BASE / 2, 0)
        const wallFront = box(W, WALL, D, logs, 0, BASE + WALL / 2, 0)
        // texturas distintas en los laterales (los troncos asoman en las esquinas)
        wallFront.material = [logsSide, logsSide, logs, logs, logs, logs]

        for(const sx of [-1, 1]) for(const sz of [-1, 1])
            box(0.42, WALL + 0.12, 0.42, darkWood, sx * (W / 2), BASE + WALL / 2, sz * (D / 2))
        // vigas bajo el alero
        box(W + 0.4, 0.2, 0.22, darkWood, 0, BASE + WALL + 0.06, D / 2)
        box(W + 0.4, 0.2, 0.22, darkWood, 0, BASE + WALL + 0.06, -D / 2)

        // tejado a dos aguas
        const topY = BASE + WALL
        const rise = 2.45, half = D / 2 + 0.75
        const slabLen = Math.hypot(rise, half)
        const angle = Math.atan2(rise, half)
        for(const s of [-1, 1])
        {
            const slab = box(W + 1.1, 0.2, slabLen, roofMat, 0, topY + rise / 2 + 0.05, s * half / 2)
            slab.rotation.x = s * angle
            // hilera de remate
            const fascia = box(W + 1.2, 0.12, 0.1, darkWood, 0, topY - 0.06 + 0.02, s * (half - 0.02))
            fascia.rotation.x = s * angle * 0.0
        }
        box(W + 1.2, 0.2, 0.34, darkWood, 0, topY + rise + 0.16, 0)

        // frontones triangulares
        const gableShape = new THREE.Shape()
        gableShape.moveTo(-D / 2 - 0.05, 0); gableShape.lineTo(D / 2 + 0.05, 0); gableShape.lineTo(0, rise + 0.05); gableShape.closePath()
        const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.26, bevelEnabled: false })
        for(const sx of [-1, 1])
        {
            const g = new THREE.Mesh(gableGeo, wood)
            g.rotation.y = Math.PI / 2
            g.position.set(sx * (W / 2 - 0.02) + (sx > 0 ? 0 : -0.24), topY, 0)
            g.castShadow = true; g.receiveShadow = true
            this.group.add(g)
        }

        // chimenea
        const chimney = box(0.95, 4.6, 0.95, stoneChim, 2.3, topY + 0.8, -1.1)
        box(1.2, 0.22, 1.2, darkWood, 2.3, topY + 3.18, -1.1)
        box(0.5, 0.15, 0.5, iron, 2.3, topY + 3.35, -1.1)
        this.chimneyTop = new THREE.Vector3(2.3, topY + 3.5, -1.1)

        // puerta
        const doorZ = D / 2
        box(1.5, 2.55, 0.16, darkWood, 0, BASE + 1.27, doorZ + 0.05)
        const door = box(1.12, 2.28, 0.1, doorWood, 0, BASE + 1.14, doorZ + 0.13)
        for(const y of [0.55, 1.75]) box(1.12, 0.07, 0.04, iron, 0, BASE + y, doorZ + 0.2, { cast: false })
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), brass)
        knob.position.set(0.38, BASE + 1.1, doorZ + 0.2); this.group.add(knob)
        box(1.7, 0.1, 0.5, darkWood, 0, BASE + 2.6, doorZ + 0.22) // dintel
        // alfombrilla
        box(1.3, 0.025, 0.8, std({ color: '#7d2f2f', roughness: 1 }), 0, 0.04, doorZ + 1.1, { cast: false })

        // ventanas con luz cálida
        const addWindow = (wx) =>
        {
            const wy = BASE + 1.75, wz = doorZ + 0.02
            box(1.6, 1.3, 0.12, darkWood, wx, wy, wz)
            const mat = new THREE.MeshStandardNodeMaterial({ map: glowTex, emissive: new THREE.Color('#ffb860'), emissiveMap: glowTex, emissiveIntensity: 1.0, roughness: 0.3 })
            this.windowMats.push(mat)
            const glass = new THREE.Mesh(new THREE.BoxGeometry(1.34, 1.04, 0.08), mat)
            glass.position.set(wx, wy, wz + 0.05); this.group.add(glass)
            box(0.07, 1.1, 0.1, darkWood, wx, wy, wz + 0.1, { cast: false })
            box(1.4, 0.07, 0.1, darkWood, wx, wy, wz + 0.1, { cast: false })
            box(1.9, 0.1, 0.34, darkWood, wx, wy - 0.72, wz + 0.2)
            // jardinera con flores
            box(1.5, 0.28, 0.3, darkWood, wx, wy - 0.95, wz + 0.3)
            const rand = mulberry32(Math.floor(wx * 10) + 5)
            for(let i = 0; i < 9; i++)
            {
                const f = new THREE.Mesh(new THREE.SphereGeometry(0.075 + rand() * 0.04, 8, 6), new THREE.MeshStandardNodeMaterial({ color: ['#ff6f8e', '#ffd447', '#f6f1e6', '#b58cff'][i % 4], roughness: 0.7 }))
            f.position.set(wx - 0.62 + i * 0.155, wy - 0.72 + rand() * 0.06, wz + 0.3 + (rand() - 0.5) * 0.1); this.group.add(f)
                const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshStandardNodeMaterial({ color: '#3f7a2c', roughness: 0.9 }))
                leaf.scale.set(1, 0.6, 1)
                leaf.position.set(f.position.x, wy - 0.84, wz + 0.3); this.group.add(leaf)
            }
        }
        addWindow(-2.35); addWindow(2.35)

        // porche (terraza a ras de suelo con tarima)
        box(5.2, 0.06, 2.0, wood, 0, 0.03, doorZ + 1.4, { cast: false })
        for(const sx of [-1, 1])
        {
            box(0.2, 3.05, 0.2, darkWood, sx * 2.45, BASE + 1.4, doorZ + 2.25)
            box(0.5, 0.18, 0.5, stone, sx * 2.45, 0.09, doorZ + 2.25)
        }
        // cobertizo del porche
        const porchRoof = box(5.7, 0.14, 2.7, roofMat, 0, BASE + 2.95, doorZ + 1.1)
        porchRoof.rotation.x = 0.1
        box(5.6, 0.18, 0.2, darkWood, 0, BASE + 2.72, doorZ + 2.3)

        // rótulo colgante
        const signTex = signTexture('SOBRE MÍ', { width: 512, height: 160, sub: 'Identidad' })
        const signMat = new THREE.MeshStandardNodeMaterial({ map: signTex, roughness: 0.85 })
        const sign = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.52, 0.08), signMat)
        sign.position.set(0, BASE + 2.35, doorZ + 2.1); sign.castShadow = true
        this.group.add(sign)
        for(const sx of [-0.7, 0.7]) box(0.025, 0.4, 0.025, iron, sx, BASE + 2.62, doorZ + 2.1, { cast: false })
        this.sign = sign

        // farol colgante con luz
        const lanternMat = new THREE.MeshStandardNodeMaterial({ color: '#ffd9a0', emissive: new THREE.Color('#ffae42'), emissiveIntensity: 2.2, roughness: 0.4 })
        const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.28, 8), lanternMat)
        lantern.position.set(-2.45 + 0.52, BASE + 2.2, doorZ + 2.25); this.group.add(lantern)
        box(0.3, 0.06, 0.3, iron, lantern.position.x, lantern.position.y + 0.18, lantern.position.z, { cast: false })
        this.lanternMat = lanternMat
        if(true)
        {
            const light = new THREE.PointLight('#ffb25c', 14, 11, 1.6)
            light.position.copy(lantern.position).add(new THREE.Vector3(0, 0.1, 0.2))
            this.group.add(light)
            this.lanternLight = light
        }

        // banco, barril y leña
        box(1.7, 0.08, 0.5, wood, -1.4, 0.5, doorZ + 0.55)
        for(const sx of [-0.7, 0.7]) box(0.08, 0.5, 0.45, darkWood, -1.4 + sx, 0.25, doorZ + 0.55)
        box(1.7, 0.4, 0.06, wood, -1.4, 0.76, doorZ + 0.33)
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.8, 14), wood)
        barrel.position.set(1.7, 0.4, doorZ + 0.7); barrel.castShadow = true; this.group.add(barrel)
        for(const y of [0.2, 0.62])
        {
            const ring = new THREE.Mesh(new THREE.TorusGeometry(0.325 - (y > 0.4 ? 0.0 : 0.01), 0.02, 6, 16), iron)
            ring.rotation.x = Math.PI / 2; ring.position.set(1.7, y, doorZ + 0.7); this.group.add(ring)
        }
        // pila de leña en el lateral
        const logGeo = new THREE.CylinderGeometry(0.12, 0.12, 1.4, 10)
        const logMat = std({ color: '#7a5a3a', roughness: 0.95 })
        const pile = new THREE.InstancedMesh(logGeo, logMat, 15)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))
        let n = 0
        for(let row = 0; row < 5; row++) for(let i = 0; i < 5 - row; i++)
        {
            m.compose(new THREE.Vector3(-W / 2 - 0.45, 0.14 + row * 0.22, -1.1 + i * 0.27 + row * 0.135), q, new THREE.Vector3(1, 1, 1))
            pile.setMatrixAt(n++, m)
        }
        pile.castShadow = true; pile.receiveShadow = true
        this.group.add(pile)

        // macetas
        for(const sx of [-1, 1])
        {
            const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 10), std({ color: '#b5623c', roughness: 0.9 }))
            pot.position.set(sx * 3.0, 0.15, doorZ + 0.6); pot.castShadow = true; this.group.add(pot)
            const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 2), std({ color: '#3e7d2e', roughness: 0.9 }))
            bush.position.set(sx * 3.0, 0.5, doorZ + 0.6); bush.castShadow = true; this.group.add(bush)
        }

        // humo
        const smokeMat = new THREE.MeshBasicNodeMaterial({ color: '#d9d9d9', transparent: true, depthWrite: false })
        for(let i = 0; i < 7; i++)
        {
            const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), smokeMat.clone())
            puff.userData.t = i / 7
            this.group.add(puff)
            this.smoke.push(puff)
        }

        // colisiones (coordenadas de mundo)
        colliders.boxes.push({ x, z, hw: (W + 0.5) / 2, hd: (D + 0.5) / 2, rot: 0 })
        for(const sx of [-1, 1]) colliders.circles.push({ x: x + sx * 2.45, z: z + doorZ + 2.25, r: 0.14 })
        colliders.boxes.push({ x: x - 1.4, z: z + doorZ + 0.55, hw: 0.85, hd: 0.25, rot: 0 })
        colliders.circles.push({ x: x + 1.7, z: z + doorZ + 0.7, r: 0.34 })
        colliders.boxes.push({ x: x - W / 2 - 0.45, z: z - 0.4, hw: 0.2, hd: 0.85, rot: 0 })

        // punto de interacción: delante de la puerta
        this.interactPoint = new THREE.Vector3(x, 0, z + doorZ + 1.5)
    }

    setNight(night) { /* reservado para ciclo día/noche */ }

    update(dt, elapsed)
    {
        // humo ascendente que se disipa y se inclina con el viento
        for(const puff of this.smoke)
        {
            puff.userData.t = (puff.userData.t + dt * 0.11) % 1
            const t = puff.userData.t
            puff.position.set(
                this.chimneyTop.x + t * 1.8 + Math.sin(t * 7 + puff.id) * 0.12,
                this.chimneyTop.y + t * 3.6,
                this.chimneyTop.z - t * 0.9 + Math.cos(t * 5 + puff.id) * 0.1
            )
            const s = 0.7 + t * 2.4
            puff.scale.setScalar(s)
            puff.material.opacity = Math.sin(Math.min(t * 1.4, 1) * Math.PI) * 0.28 * (1 - t * 0.5)
        }
        // la luz del farol y de las ventanas titila suavemente
        const flicker = 1 + Math.sin(elapsed * 9.1) * 0.025 + Math.sin(elapsed * 23.3) * 0.015
        if(this.lanternLight) this.lanternLight.intensity = 14 * flicker
        this.lanternMat.emissiveIntensity = 2.2 * flicker
        for(const mat of this.windowMats) mat.emissiveIntensity = 1.0 * flicker
        this.sign.rotation.z = Math.sin(elapsed * 1.3) * 0.02
    }
}
