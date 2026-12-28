import * as THREE from 'three/webgpu'
import { batch } from './batch.js'
import { cull } from './Chunks.js'
import { round, arrowBoard, woodMaterial, ironMaterial, signMaterial } from './madera.js'
import { fromLibrary } from './materials.js'
import { HAMLETS, CABIN, STATION, SPAWN } from '../config.js'
import { placeLamps } from './Farolas.js'
import { wildGround } from './wild.js'
import { buildPaths, mulberry32 } from './shapes.js'

// Poste de señales del punto de inicio y farolas a lo largo del sendero principal.
export function buildSignpost({ scene, colliders })
{
    const group = new THREE.Group()
    const px = SPAWN.x + 2.9, pz = SPAWN.z - 1.0
    group.position.set(px, 0, pz)
    scene.add(group)

    const wood = woodMaterial(), iron = ironMaterial(), signs = signMaterial(), rand = mulberry32(71)
    const add = (geometry, material, parent = group) => { const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh }
    // tronco plantado entre piedras, con un zuncho en la punta
    add(round(0.115, 0.088, 3.6, rand, { from: -0.2, bend: 0.025 }), wood)
    add(new THREE.CylinderGeometry(0.093, 0.095, 0.04, 14, 1, true).translate(0, 3.3, 0), iron)
    const stone = fromLibrary('stone')
    for(let i = 0; i < 9; i++) { const a = i * 0.698 + rand() * 0.3, s = 0.09 + rand() * 0.07, q = add(new THREE.DodecahedronGeometry(s, 1), stone); q.position.set(Math.cos(a) * 0.2, s * 0.35, Math.sin(a) * 0.2); q.rotation.set(rand() * 6, rand() * 6, 0); q.scale.y = 0.75 }

    const places = [{ name: 'Refugio', ...CABIN }, ...HAMLETS.slice(0, 4), { name: 'Valle del Lago', x: 200, z: 70 }, ...globalThis.__ISLA ? [{ name: 'Playa', x: -18, z: 140 }, { name: 'La mina', x: 40, z: -200 }] : [{ name: 'Estación', ...STATION }, { name: 'Playa', x: -18, z: 140 }, { name: 'Puerto y prado', x: 24, z: -184 }], { name: 'Calle Mayor', x: 27, z: 73 }]
    places.forEach((zone, i) =>
    {
        const dx = zone.x - px, dz = zone.z - pz
        const yaw = Math.atan2(dx, dz) // dirección hacia la zona
        // tabla acabada en punta hacia el destino, clavada de lado al tronco (celdas de flechas_a.webp, en este mismo orden)
        const holder = new THREE.Group()
        holder.position.y = 3.08 - i * 0.29
        holder.rotation.y = yaw
        const board = add(arrowBoard(i, 1.62 + (rand() - 0.5) * 0.1, 0.265, rand), signs, holder); board.position.set(0.112, 0, -0.06); board.rotation.x = (rand() - 0.5) * 0.05
        for(const y of [-0.06, 0.06]) add(new THREE.SphereGeometry(0.012, 6, 4), iron, holder).position.set(0.13, y, 0.01 + rand() * 0.03)
        group.add(holder)
    })
    colliders.circles.push({ x: px, z: pz, r: 0.2 })
    batch(group)
    cull([{ x: px, z: pz }], [group], 110)
}

export function buildLamps({ scene, colliders })
{
    // una farola cada doce metros en los caminos que salen de la plaza, alternando de lado
    const spots = []
    for(const path of buildPaths().slice(0, 6))
    {
        let walked = 0, side = 1
        for(let i = 1; i < path.points.length; i++)
        {
            const [ax, az] = path.points[i - 1], [bx, bz] = path.points[i]
            const len = Math.hypot(bx - ax, bz - az)
            walked += len
            if(walked < 11 || Math.hypot(bx, bz) < 6) continue
            walked = 0; side = -side
            const x = bx - (bz - az) / len * side * (path.r + 0.9), z = bz + (bx - ax) / len * side * (path.r + 0.9)
            if(spots.every(s => Math.hypot(s.x - x, s.z - z) > 6)) spots.push({ x, z, toward: Math.atan2(bz - z, bx - x) })
        }
    }
    // y tres de dos brazos en la plaza de cada aldea
    const squares = []
    for(const h of HAMLETS) for(let k = 0; k < 3; k++) { const a = k * 2.094 + 0.6; squares.push({ x: h.x + Math.cos(a) * 7.4, z: h.z + Math.sin(a) * 7.4, turn: -a + Math.PI / 2 }) }
    for(const s of spots) s.turn = -s.toward + Math.PI / 2
    for(const s of [...spots, ...squares]) { s.y = wildGround(s.x, s.z) ?? 0; colliders.circles.push({ x: s.x, z: s.z, r: 0.2 }) }
    return [...placeLamps(scene, spots, 'poste'), ...placeLamps(scene, squares, 'brazos')]
}
