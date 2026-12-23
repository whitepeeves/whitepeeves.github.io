import * as THREE from 'three/webgpu'
import { batch } from './batch.js'
import { cull } from './Chunks.js'
import { signTexture, plankTexture } from './textures.js'
import { HAMLETS, CABIN, STATION, SPAWN } from '../config.js'
import { placeLamps } from './Farolas.js'
import { wildGround } from './wild.js'
import { buildPaths } from './shapes.js'

// Poste de señales del punto de inicio y farolas a lo largo del sendero principal.
export function buildSignpost({ scene, colliders })
{
    const group = new THREE.Group()
    const px = SPAWN.x + 2.9, pz = SPAWN.z - 1.0
    group.position.set(px, 0, pz)
    scene.add(group)

    const wood = new THREE.MeshStandardNodeMaterial({ map: plankTexture([0.4, 1.6], [112, 78, 48]), roughness: 0.9 })
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.1, 0.2), wood)
    post.position.y = 1.55; post.castShadow = true; post.receiveShadow = true
    group.add(post)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.28, 4), wood)
    cap.position.y = 3.22; cap.rotation.y = Math.PI / 4; group.add(cap)

    const places = [{ name: 'Refugio', ...CABIN }, ...HAMLETS.slice(0, 4), { name: 'Valle del Lago', x: 200, z: 70 }, { name: 'Estación', ...STATION }, { name: 'Playa', x: -18, z: 140 }, { name: 'Puerto y prado', x: 24, z: -184 }, { name: 'Calle Mayor', x: 27, z: 73 }]
    places.forEach((zone, i) =>
    {
        const dx = zone.x - px, dz = zone.z - pz
        const yaw = Math.atan2(dx, dz) // dirección hacia la zona
        const tex = signTexture(zone.name, { width: 512, height: 128, sub: null, font: 'bold 56px Georgia, serif' })
        const face = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.85 })
        // El rótulo se extiende en +Z local y el texto está en sus caras laterales (±X)
        const box = new THREE.BoxGeometry(0.06, 0.36, 1.7); box.clearGroups(); box.addGroup(0, 12, 0); box.addGroup(12, 24, 1) // dos dibujos por tabla, y no seis
        const board = new THREE.Mesh(box, [face, wood])
        board.position.set(0, 0, 0.98)
        board.castShadow = true
        const holder = new THREE.Group()
        holder.position.y = 3.0 - i * 0.31
        holder.rotation.y = yaw
        holder.add(board)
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
