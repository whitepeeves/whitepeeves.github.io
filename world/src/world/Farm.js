import * as THREE from 'three/webgpu'
import { HOUSES, PENS } from '../config.js'
import { cull } from './Chunks.js'
import { mulberry32 } from './shapes.js'

// Las granjas: corral embarrado con paja, carretilla y aperos, almiares, pacas, carro, abrevaderos y gallinas.
export class Farm
{
    constructor({ scene, colliders, assets })
    {
        this.hens = []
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
            const circle = (lx, lz, r) => colliders.circles.push({ ...world(lx, lz), r })
            const box = (lx, lz, hw, hd, turn = 0) => colliders.boxes.push({ ...world(lx, lz), hw, hd, rot: barn.rot + turn })

            at('barn_yard', 0, 5.0)
            circle(2.7, 5.9, 0.7); circle(-3.6, 5.1, 0.45)
            at('haystack', 8.2, 1.0, rand() * 6); circle(8.2, 1.0, 1.6)
            at('haystack', 9.3, -2.8, rand() * 6, 0.72); circle(9.3, -2.8, 1.15)
            for(const [lx, lz, t] of [[-7.6, -1.6, 0.2], [-7.5, 0.0, -0.1], [-8.9, 1.9, 1.4]]) { at('bale', lx, lz, t); circle(lx, lz, 0.8) }
            at('hay_cart', -6.2, 6.6, 0.55); box(-6.2, 6.6, 1.4, 0.95, 0.55)
            at('trough', 6.4, 5.2, -0.45); box(6.4, 5.2, 1.6, 0.6, -0.45)

            for(let i = 0; i < 9; i++)
            {
                const home = world(-1 + (rand() - 0.5) * 6, 7.2 + rand() * 2.5)
                const hen = place(i % 3 ? 'hen_white' : 'hen_brown', home.x, home.z, rand() * 6, 0.85 + rand() * 0.25)
                this.hens.push({ hen, home, phase: rand() * 40, speed: 0.35 + rand() * 0.3, x: home.x, z: home.z })
            }
        }

        // un abrevadero y un almiar en cada cercado
        for(const pen of PENS)
        {
            place('trough', pen.x - pen.w / 2 + 2.2, pen.z - pen.d / 2 + 1.4, 0)
            colliders.boxes.push({ x: pen.x - pen.w / 2 + 2.2, z: pen.z - pen.d / 2 + 1.4, hw: 1.6, hd: 0.6, rot: 0 })
        }
    }

    // picotean y dan pasitos cortos alrededor de su sitio
    update(dt, elapsed)
    {
        for(const h of this.hens)
        {
            if(!h.hen.visible) continue
            const t = elapsed * 0.45 + h.phase
            const walking = Math.sin(t) > 0.15
            const heading = Math.sin(h.phase * 7 + Math.floor(t / (Math.PI * 2)) * 2.4) * 3.14
            if(walking)
            {
                const away = Math.hypot(h.x - h.home.x, h.z - h.home.z) > 1.8
                const a = away ? Math.atan2(h.home.x - h.x, h.home.z - h.z) : heading
                h.x += Math.sin(a) * h.speed * dt; h.z += Math.cos(a) * h.speed * dt
                h.hen.rotation.set(0, a, 0)
                h.hen.position.set(h.x, Math.abs(Math.sin(elapsed * 11 + h.phase)) * 0.025, h.z)
            }
            else
            {
                h.hen.rotation.order = 'YXZ'
                h.hen.rotation.x = Math.max(0, Math.sin(elapsed * 6 + h.phase)) * 0.55
                h.hen.position.y = 0
            }
        }
    }
}
