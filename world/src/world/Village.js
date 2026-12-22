import * as THREE from 'three/webgpu'
import { color } from 'three/tsl'
import { day } from './daylight.js'
import { HOUSES } from '../config.js'
import { cull } from './Chunks.js'
import { PLANS } from './houses.js'

// Las casas del pueblo: colocación, ventanas encendidas, humo, aspas del molino y colisiones.
// Colisiones en coordenadas locales de cada casa: cajas [x, z, medio ancho, medio fondo, alto] y círculos [x, z, radio].
const SOLIDS = {
    house_timber: { boxes: [], circles: [[3.95, 0.8, 0.5], [-3.9, 2.3, 0.35], [-0.95, 3.0, 0.25], [0.95, 3.0, 0.25]] },
    house_stone:  { boxes: [[-4.6, -0.6, 0.4, 0.95], [1.7, 3.35, 0.75, 0.3]], circles: [[5.6, 1.6, 0.95], [3.6, 3.0, 0.35]] },
    house_mill:   { boxes: [[-2.55, 1.7, 0.65, 0.15], [-3.3, 0.4, 0.15, 0.55]], circles: [[1.85, 2.75, 0.55], [-1.8, 2.7, 0.35], [2.75, 1.6, 0.42]] },
    house_barn:   { boxes: [[-5.3, 1.6, 0.4, 1.4], [3.9, 4.9, 1.6, 0.75], [5.1, -0.8, 0.4, 0.9]], circles: [[-2.3, 3.8, 0.35], [2.25, 3.65, 0.5]] },
    house_brick:  { boxes: [[-3.5, 6.6, 2.1, 0.08], [3.5, 6.6, 2.1, 0.08], [-5.6, 1.6, 0.08, 5.0], [5.6, 1.6, 0.08, 5.0]], circles: [[1.75, 6.9, 0.15], [4.25, 1.8, 0.35]] },
}

export class Village
{
    constructor({ scene, colliders, assets, interiors })
    {
        this.smoke = []
        this.blades = []
        this.glass = new Set()
        const smokeMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        smokeMat.colorNode = color('#d9d9d9').mul(day.ambient)
        const puffGeometry = new THREE.IcosahedronGeometry(0.2, 2)

        for(const house of HOUSES)
        {
            const model = assets.village.getObjectByName(house.id).clone(true)
            const group = new THREE.Group()
            group.position.set(house.x, 0, house.z)
            group.rotation.y = house.rot
            model.position.set(0, 0, 0)
            group.add(model)
            scene.add(group)
            model.updateMatrix()
            interiors.adopt(house.id, group, model, [{ plan: PLANS[house.id], toHouse: model.matrix.clone(), x: house.x, z: house.z, rot: house.rot }])
            cull([house], [group], 170)

            const cos = Math.cos(house.rot), sin = Math.sin(house.rot)
            const world = (x, z) => ({ x: house.x + x * cos + z * sin, z: house.z - x * sin + z * cos })
            const solids = SOLIDS[house.id]
            for(const [x, z, hw, hd, h] of solids.boxes) colliders.boxes.push({ ...world(x, z), hw, hd, rot: house.rot, h })
            for(const [x, z, r] of solids.circles) colliders.circles.push({ ...world(x, z), r })

            model.traverse(o => { if(o.isMesh && o.material.name.startsWith('window_glow')) this.glass.add(o.material) })

            if(house.id === 'house_mill')
            {
                // pivote en el eje (mismo punto que HUB en build_village.py)
                const blades = model.getObjectByName('mill_blades')
                const pivot = new THREE.Group()
                pivot.position.set(0, 7.95, 2.5)
                model.add(pivot)
                group.updateMatrixWorld(true)
                pivot.attach(blades)
                this.blades.push(pivot)
            }

            if(house.smoke) for(let i = 0; i < 6; i++)
            {
                const puff = new THREE.Mesh(puffGeometry, smokeMat.clone())
                puff.userData = { t: i / 6, from: new THREE.Vector3(...house.smoke) }
                group.add(puff)
                this.smoke.push(puff)
            }
        }
    }

    update(dt, elapsed, wind)
    {
        this.turn = (this.turn ?? 0) + dt * (0.15 + wind.gust * 1.15)
        this.blades.forEach((b, i) => b.rotation.z = -this.turn - i)
        for(const puff of this.smoke)
        {
            const data = puff.userData
            data.t = (data.t + dt * 0.1) % 1
            const t = data.t
            // el penacho sube y se dobla con el viento (en los ejes de la casa)
            const r = puff.parent.rotation.y, c = Math.cos(r), n = Math.sin(r), wx = Math.sin(wind.angle), wz = Math.cos(wind.angle), k = (0.4 + wind.gust * 4.4) * t * (0.4 + t)
            puff.position.set(data.from.x + (wx * c - wz * n) * k + Math.sin(t * 7 + puff.id) * 0.12, data.from.y + t * (4.2 - wind.gust * 1.6), data.from.z + (wx * n + wz * c) * k)
            puff.scale.setScalar(0.7 + t * 2.2)
            puff.material.opacity = Math.sin(Math.min(t * 1.4, 1) * Math.PI) * 0.24 * (1 - t * 0.5)
        }
        for(const m of this.glass) m.emissiveIntensity = 0.55 + day.night.value * 0.85 + Math.sin(elapsed * 7.3) * 0.02
    }
}
