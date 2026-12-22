import * as THREE from 'three/webgpu'
import { color } from 'three/tsl'
import { day } from './daylight.js'
import { signTexture } from './textures.js'
import { PLANS } from './houses.js'

// Cabaña de la zona "Identidad". El modelo se hace en Blender (blender/build_cabin.py);
// aquí van lo que se anima o ilumina: farol, rótulo, humo, ventanas y colisiones.
// Mira hacia +Z. Origen en el centro de la planta.
export class Cabin
{
    constructor({ scene, x, z, colliders, assets, interiors })
    {
        this.group = new THREE.Group()
        this.group.position.set(x, 0, z)
        scene.add(this.group)
        this.smoke = []

        this.group.add(assets.cabin)
        const glass = assets.cabin.getObjectByName('windowGlass')
        this.glassMaterial = glass?.material ?? null
        assets.cabin.updateMatrix()
        interiors.adopt('cabin', this.group, assets.cabin, [{ plan: PLANS.cabin, toHouse: assets.cabin.matrix.clone(), x, z, rot: 0 }])

        const std = (o) => new THREE.MeshStandardNodeMaterial(o)
        const iron = std({ color: '#262626', roughness: 0.45, metalness: 0.8 })
        const add = (geometry, material, px, py, pz) =>
        {
            const m = new THREE.Mesh(geometry, material)
            m.position.set(px, py, pz); m.castShadow = true
            this.group.add(m)
            return m
        }

        const W = 7.2, D = 5.6, doorZ = D / 2, porchZ = doorZ + 2.25

        // rótulo colgante
        const signMat = std({ map: signTexture('REFUGIO', { width: 768, height: 240, sub: null, font: 'bold 120px Georgia, serif' }), roughness: 0.8 })
        this.sign = add(new THREE.BoxGeometry(1.6, 0.5, 0.08), signMat, 0, 2.68, porchZ + 0.02)
        for(const sx of [-0.65, 0.65]) add(new THREE.BoxGeometry(0.025, 0.2, 0.025), iron, sx, 2.99, porchZ + 0.02)

        // farol colgante con luz
        this.lanternMat = std({ color: '#ffd9a0', emissive: new THREE.Color('#ffae42'), emissiveIntensity: 2.2, roughness: 0.4 })
        const lx = -2.0, ly = 2.55
        add(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 8), this.lanternMat, lx, ly, porchZ)
        add(new THREE.ConeGeometry(0.17, 0.13, 8), iron, lx, ly + 0.19, porchZ)
        add(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), iron, lx, ly + 0.4, porchZ)
        add(new THREE.CylinderGeometry(0.12, 0.09, 0.04, 8), iron, lx, ly - 0.15, porchZ)
        this.lanternLight = new THREE.PointLight('#ffb25c', 12, 11, 1.6)
        this.lanternLight.position.set(lx, ly, porchZ + 0.25)
        this.group.add(this.lanternLight)

        // humo de la chimenea
        this.chimneyTop = new THREE.Vector3(2.3, 7.05, -1.1)
        const smokeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        smokeMat.colorNode = color('#d9d9d9').mul(day.ambient)
        for(let i = 0; i < 7; i++)
        {
            const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 2), smokeMat.clone())
            puff.userData.t = i / 7
            this.group.add(puff)
            this.smoke.push(puff)
        }

        // colisiones (coordenadas de mundo)
        const boxAt = (bx, bz, hw, hd) => colliders.boxes.push({ x: x + bx, z: z + bz, hw, hd, rot: 0 })
        for(const sx of [-1, 1])
        {
            boxAt(sx * 2.45, doorZ + 1.35, 0.11, 0.95)                       // barandillas y postes
            colliders.circles.push({ x: x + sx * 3.05, z: z + doorZ + 0.65, r: 0.28 })   // macetas
        }
        boxAt(-1.55, doorZ + 0.55, 0.78, 0.3)                                 // banco
        colliders.circles.push({ x: x + 1.7, z: z + doorZ + 0.7, r: 0.36 })   // barril
        boxAt(-W / 2 - 0.6, -0.5, 0.4, 0.95)                                  // leñera

        this.interactPoint = new THREE.Vector3(x, 0, z + doorZ + 1.5)
    }

    update(dt, elapsed, wind)
    {
        for(const puff of this.smoke)
        {
            puff.userData.t = (puff.userData.t + dt * 0.11) % 1
            const t = puff.userData.t
            puff.position.set(
                this.chimneyTop.x + Math.sin(wind.angle) * (0.4 + wind.gust * 4.4) * t * (0.4 + t) + Math.sin(t * 7 + puff.id) * 0.12,
                this.chimneyTop.y + t * (4.3 - wind.gust * 1.6),
                this.chimneyTop.z + Math.cos(wind.angle) * (0.4 + wind.gust * 4.4) * t * (0.4 + t) + Math.cos(t * 5 + puff.id) * 0.1
            )
            puff.scale.setScalar(0.7 + t * 2.4)
            puff.material.opacity = Math.sin(Math.min(t * 1.4, 1) * Math.PI) * 0.26 * (1 - t * 0.5)
        }
        const flicker = 1 + Math.sin(elapsed * 9.1) * 0.025 + Math.sin(elapsed * 23.3) * 0.015
        this.lanternLight.intensity = 12 * flicker
        this.lanternMat.emissiveIntensity = 2.2 * flicker
        if(this.glassMaterial) this.glassMaterial.emissiveIntensity = (0.6 + day.night.value * 0.8) * flicker
        this.sign.rotation.x = Math.sin(elapsed * 1.9) * 0.05 * wind.gust + wind.gust * 0.06
    }
}
