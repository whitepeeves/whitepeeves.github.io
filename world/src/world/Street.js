import * as THREE from 'three/webgpu'
import { day } from './daylight.js'
import { AVENUE, AVENUE_CIRCLES, AVENUE_BOXES, AVENUE_HOUSES, avenueWorld } from './avenue.js'
import { PLANS } from './houses.js'
import { cull } from './Chunks.js'

// Coloca la Calle Mayor. Devuelve sus árboles para plantarlos con los del juego (copas buenas, mismo viento).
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
            if(name === 'window_glow') this.glass.add(o.material)
            // setos y arbustos: las mismas hojas nuevas que los árboles
            if(name.startsWith('leaves_')) { o.material.map = assets.trees[name.slice(7)].canopy.material.map; o.material.alphaTest = 0.38; o.material.side = THREE.DoubleSide; o.material.transparent = false }
        })

        for(const [x, z, r] of AVENUE_CIRCLES) colliders.circles.push({ ...avenueWorld(x, z), r })
        for(const [x, z, hw, hd, rot] of AVENUE_BOXES) if(hw < 3 || hd < 3) colliders.boxes.push({ ...avenueWorld(x, z), hw, hd, rot: rot + AVENUE.rot, h: hw * hd > 4 ? 6.5 : 1.1 })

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
