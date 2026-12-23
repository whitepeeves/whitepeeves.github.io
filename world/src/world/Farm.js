import * as THREE from 'three/webgpu'
import { HOUSES, PENS } from '../config.js'
import { cull } from './Chunks.js'
import { mulberry32 } from './shapes.js'
import { fromLibrary } from './materials.js'
import { boxGeometry } from './Interiors.js'

// Las granjas: corral embarrado con paja, carretilla y aperos, almiares, pacas, carro, abrevaderos y gallinas.
export class Farm
{
    constructor({ scene, colliders, assets })
    {
        const rand = mulberry32(204)
        const place = (name, x, z, rot, scale = 1) =>
        {
            const holder = new THREE.Group()
            holder.position.set(x, 0, z); holder.rotation.y = rot; holder.scale.setScalar(scale)
            const model = assets.props.getObjectByName(name).clone(true)
            holder.add(model); scene.add(holder)
            cull([{ x, z }], [holder], 120)
            return holder
        }

        for(const barn of HOUSES.filter(h => h.id === 'house_barn'))
        {
            const cos = Math.cos(barn.rot), sin = Math.sin(barn.rot)
            const world = (x, z) => ({ x: barn.x + x * cos + z * sin, z: barn.z - x * sin + z * cos })
            const at = (name, lx, lz, turn = 0, scale = 1) => { const p = world(lx, lz); return place(name, p.x, p.z, barn.rot + turn, scale) }
            const circle = (lx, lz, r, top) => colliders.circles.push({ ...world(lx, lz), r, top })
            const box = (lx, lz, hw, hd, turn = 0, top) => colliders.boxes.push({ ...world(lx, lz), hw, hd, rot: barn.rot + turn, top })

            this.palisade(scene, colliders, barn, world)
            at('barn_yard', 0, 5.0)
            circle(2.7, 5.9, 0.7); circle(-3.6, 5.1, 0.45)
            at('haystack', 8.2, 1.0, rand() * 6); circle(8.2, 1.0, 1.9, 1.15); circle(8.2, 1.0, 1.35, 2.2); circle(8.2, 1.0, 0.6, 3.1)
            at('haystack', 9.3, -2.8, rand() * 6, 0.72); circle(9.3, -2.8, 1.4, 0.85); circle(9.3, -2.8, 0.95, 1.6); circle(9.3, -2.8, 0.42, 2.25)
            for(const [lx, lz, t] of [[-7.6, -1.6, 0.2], [-7.5, 0.0, -0.1], [-8.9, 1.9, 1.4]]) { at('bale', lx, lz, t); circle(lx, lz, 0.72, 1.42) }
            at('hay_cart', -6.2, 6.6, 0.55); box(-6.2, 6.6, 1.35, 0.9, 0.55, 1.45)
            at('trough', 6.4, 5.2, -0.45); box(6.4, 5.2, 1.55, 0.6, -0.45, 0.72)
        }

        // un abrevadero y un almiar en cada cercado
        for(const pen of PENS)
        {
            place('trough', pen.x - pen.w / 2 + 2.2, pen.z - pen.d / 2 + 1.4, 0)
            colliders.boxes.push({ x: pen.x - pen.w / 2 + 2.2, z: pen.z - pen.d / 2 + 1.4, hw: 1.55, hd: 0.6, rot: 0, top: 0.72 })
        }
    }

    // valla alta de tablones que cierra la era por detrás (dos metros largos: hay que auparse para saltarla)
    palisade(scene, colliders, barn, world)
    {
        const L = 9.6, H = 2.1, rand = mulberry32(Math.round(barn.x * 7 + barn.z)), R = (a, b) => a + rand() * (b - a)
        // el primer lado libre de árboles y casas
        for(const [cx, cz, turn] of [[0, -8.2, 0], [0, -10, 0], [-12.6, 1, Math.PI / 2], [13.4, 2, Math.PI / 2], [0, -12.5, 0]])
        {
            const c = Math.cos(turn), n = Math.sin(turn), at = (u) => world(cx + u * c, cz - u * n)
            const blocked = Array.from({ length: 13 }, (_, k) => at((k / 12 - 0.5) * L)).some(p => { const q = { ...p }; colliders.resolve(q, 1.1); return Math.hypot(q.x - p.x, q.z - p.z) > 0.01 })
            if(blocked) continue
            const list = [], N = Math.round(L / 0.17)
            for(let k = 0; k < N; k++) { const h = H + R(-0.05, 0.07); list.push({ x: (k + 0.5) / N * L - L / 2, y: h / 2 + 0.03, z: 0.05, sx: 0.155, sy: h, sz: 0.026, ry: R(-0.02, 0.02) }) }
            for(const y of [0.45, 1.25, 1.85]) for(let k = 0; k < 4; k++) list.push({ x: (k + 0.5) / 4 * L - L / 2, y, z: 0.0, sx: L / 4 + 0.03, sy: 0.1, sz: 0.06 })
            for(let k = 0; k <= 4; k++) list.push({ x: k / 4 * L - L / 2, y: H / 2, z: -0.07, sx: 0.14, sy: H + 0.12, sz: 0.14 })
            const fence = new THREE.Mesh(boxGeometry(list, (x, y) => 0.62 + Math.min(1, y) * 0.34), fromLibrary('barnwood', { vertexColors: true })), p = world(cx, cz)
            fence.position.set(p.x, 0, p.z); fence.rotation.y = barn.rot + turn; fence.castShadow = fence.receiveShadow = true; scene.add(fence)
            colliders.boxes.push({ x: p.x, z: p.z, hw: L / 2 + 0.05, hd: 0.11, rot: barn.rot + turn, top: H, h: H }); cull([p], [fence], 110)
            ;(this.fences ??= []).push(p); return
        }
    }
}
