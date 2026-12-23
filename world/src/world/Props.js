import * as THREE from 'three/webgpu'
import { batch } from './batch.js'
import { cull } from './Chunks.js'
import { signTexture, plankTexture } from './textures.js'
import { HAMLETS, CABIN, STATION, SPAWN } from '../config.js'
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

    const places = [{ name: 'Refugio', ...CABIN }, ...HAMLETS.slice(0, 4), { name: 'Valle del Lago', x: 200, z: 70 }, { name: 'Estación', ...STATION }, { name: 'Playa', x: -18, z: 140 }, { name: 'Cumbre nevada', x: -129, z: -129 }, { name: 'Calle Mayor', x: 27, z: 73 }]
    places.forEach((zone, i) =>
    {
        const dx = zone.x - px, dz = zone.z - pz
        const yaw = Math.atan2(dx, dz) // dirección hacia la zona
        const tex = signTexture(zone.name, { width: 512, height: 128, sub: null, font: 'bold 56px Georgia, serif' })
        const face = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.85 })
        // El rótulo se extiende en +Z local y el texto está en sus caras laterales (±X)
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.7), [face, face, wood, wood, wood, wood])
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

export function buildLamps({ scene, colliders, quality })
{
    const group = new THREE.Group()
    scene.add(group)
    const iron = new THREE.MeshStandardNodeMaterial({ color: '#2b2b2b', roughness: 0.5, metalness: 0.7 })
    const glow = new THREE.MeshStandardNodeMaterial({ color: '#ffe2a8', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.8, roughness: 0.4 })
    const lamps = []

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
    // y tres en la plaza de cada aldea
    for(const h of HAMLETS) for(let k = 0; k < 3; k++) { const a = k * 2.094 + 0.6, x = h.x + Math.cos(a) * 7.4, z = h.z + Math.sin(a) * 7.4; spots.push({ x, z, toward: a + Math.PI }) }
    spots.forEach(s =>
    {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 2.4, 8), iron)
        pole.position.set(s.x, 1.2, s.z); pole.castShadow = true
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), iron)
        arm.position.set(s.x + Math.cos(s.toward) * 0.2, 2.38, s.z + Math.sin(s.toward) * 0.2)
        arm.rotation.y = -s.toward
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), glow)
        bulb.position.set(s.x + Math.cos(s.toward) * 0.4, 2.28, s.z + Math.sin(s.toward) * 0.4)
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.12, 12), iron)
        hood.position.set(bulb.position.x, 2.45, bulb.position.z)
        group.add(pole, arm, bulb, hood)
        colliders.circles.push({ x: s.x, z: s.z, r: 0.1 })
        lamps.push({ x: bulb.position.x, y: bulb.position.y, z: bulb.position.z })
    })
    batch(group, { cell: 50, distance: 120 })
    return { group, glow, lamps }
}
