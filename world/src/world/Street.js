import * as THREE from 'three/webgpu'
import { day } from './daylight.js'
import { AVENUE, AVENUE_CIRCLES, AVENUE_BOXES, AVENUE_HOUSES, avenueWorld } from './avenue.js'
import { PLANS } from './houses.js'
import { cull } from './Chunks.js'
import { windowPane, lanternGlass } from './ventanas.js'

// Coloca la Calle Mayor. Devuelve sus árboles para plantarlos con los del juego (copas buenas, mismo viento).

// cota de la cara de arriba de cada obstáculo bajo (medida sobre el modelo); el resto no se puede saltar
const BOX_TOPS = { 4: 1.1, 6: 1.09, 7: 1.09, 9: 0.99, 10: 0.99, 13: 2.43, 15: 1.09, 16: 1.09, 18: 1.14, 19: 1.55, 25: 1.09, 26: 1.09, 29: 0.99, 30: 0.99 }
const CIRCLE_TOPS = { 0: 1.26, 1: 1.37, 3: 1.34, 4: 0.84, 5: 0.71, 6: 1.04, 7: 0.51, 8: 1.15, 9: 1.15, 10: 0.99, 11: 0.49, 12: 1.01, 13: 1.27, 14: 1.45, 29: 0.99 }

export class Street
{
    constructor({ scene, colliders, assets, interiors, vapour })
    {
        // chimeneas de la calle: boca de cada una, en metros del mundo
        for(const [x, y, z] of [[38.3, 7, 87], [47.6, 8, 88.1], [61.2, 9.8, 86], [34.6, 7.7, 59.6], [48.4, 7.75, 60.2], [68.1, 8.05, 60.3], [79.6, 7.55, 59]]) vapour.chimney(scene, x, y, z)
        const model = assets.avenue
        const group = new THREE.Group()
        group.position.set(AVENUE.x, 0, AVENUE.z)
        group.rotation.y = AVENUE.rot
        group.add(model)
        scene.add(group)

        const meshes = []
        model.traverse(o => { if(o.isMesh) meshes.push(o) })
        const matrix = new THREE.Matrix4(), p = new THREE.Vector3()
        const spots = mesh => Array.from({ length: mesh.count }, (_, i) =>
        {
            mesh.getMatrixAt(i, matrix)
            p.setFromMatrixPosition(matrix.premultiply(mesh.matrixWorld))
            return { x: p.x, z: p.z }
        })
        group.updateMatrixWorld(true)

        this.trees = []
        const trunks = meshes.filter(o => o.isInstancedMesh && o.material.name.startsWith('bark_'))
        for(const trunk of trunks)
        {
            const kind = trunk.material.name.slice(5)
            const list = spots(trunk)
            list.forEach((s, i) => this.trees.push({ ...s, kind, rand: ((s.x * 7.31 + s.z * 3.17 + i) % 1 + 1) % 1 }))
            trunk.removeFromParent()
            // su copa: las mismas posiciones, con hojas
            const canopy = meshes.find(o => o.isInstancedMesh && o.material.name === 'leaves_' + kind && o.count === trunk.count && spots(o).every((s, i) => Math.hypot(s.x - list[i].x, s.z - list[i].z) < 0.6))
            canopy?.removeFromParent()
        }

        this.glass = new Set()
        model.traverse(o =>
        {
            if(!o.isMesh) return
            const name = o.material.name
            const glow = name === 'window_glow' || name === 'lamp_glow'
            o.castShadow = !glow
            o.receiveShadow = true
            if(o.isInstancedMesh) o.computeBoundingSphere()
            if(name === 'window_glow') { this.glass.add(o.material); windowPane(o.material) } else if(name === 'lamp_glow') lanternGlass(o.material)
            // setos y arbustos: las mismas hojas nuevas que los árboles
            if(name.startsWith('leaves_')) { o.material.map = assets.trees[name.slice(7)].canopy.material.map; o.material.alphaTest = 0.38; o.material.side = THREE.DoubleSide; o.material.transparent = false }
        })

        AVENUE_CIRCLES.forEach(([x, z, r], i) => colliders.circles.push({ ...avenueWorld(x, z), r, top: CIRCLE_TOPS[i] }))
        AVENUE_BOXES.forEach(([x, z, hw, hd, rot], i) =>
        {
            if(hw >= 3 && hd >= 3) return
            const bench = hw === 0.88 && hd === 0.34, at = avenueWorld(x, z), yaw = rot + AVENUE.rot
            colliders.boxes.push({ ...at, hw, hd, rot: yaw, h: hw * hd > 4 ? 6.5 : 1.1, top: bench ? 0.6 : BOX_TOPS[i] })
            if(bench) for(const u of [-0.42, 0.42]) colliders.seats.push({ x: at.x + Math.cos(yaw) * u + Math.sin(yaw) * 0.05, y: 0.61, z: at.z - Math.sin(yaw) * u + Math.cos(yaw) * 0.05, rot: yaw, ahead: 0.55 })
        })

        // las ocho casas: la malla es común, así que se recortan todas de una vez
        model.updateMatrix()
        const names = ['casa_troncos', 'casa_piedra', 'posada', 'granero', 'casa_ocre', 'panaderia', 'casa_blanca', 'correos']
        const bodies = AVENUE_BOXES.filter(b => b[2] > 3 && b[3] > 3)
        interiors.adopt('avenue', group, model, names.map(name =>
        {
            const [hx, hz] = AVENUE_HOUSES[names.indexOf(name)], b = bodies.find(q => Math.hypot(q[0] - hx, q[1] - hz) < 1.2)
            const place = new THREE.Matrix4().makeRotationY(b[4]).setPosition(b[0], 0, b[1])
            return { plan: PLANS[name], toHouse: place.invert().multiply(model.matrix), ...avenueWorld(b[0], b[1]), rot: b[4] + AVENUE.rot }
        }))
        cull([{ x: AVENUE.x - 26, z: AVENUE.z }, { x: AVENUE.x + 26, z: AVENUE.z }], [group], 190)
    }

    update(elapsed)
    {
        for(const m of this.glass) m.emissiveIntensity = 0.65 + day.night.value * 0.85 + Math.sin(elapsed * 6.1) * 0.03
    }
}
