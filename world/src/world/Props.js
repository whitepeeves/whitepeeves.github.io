import * as THREE from 'three/webgpu'
import { signTexture, plankTexture } from './textures.js'
import { ZONES, SPAWN } from '../config.js'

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

    ZONES.forEach((zone, i) =>
    {
        const dx = zone.x - px, dz = zone.z - pz
        const yaw = Math.atan2(dx, dz) // dirección hacia la zona
        const tex = signTexture(zone.name, { width: 512, height: 128, sub: zone.built ? zone.hint : 'Próximamente', dim: !zone.built, font: 'bold 56px Georgia, serif' })
        const face = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 0.85 })
        // El rótulo se extiende en +Z local y el texto está en sus caras laterales (±X)
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 1.7), [face, face, wood, wood, wood, wood])
        board.position.set(0, 0, 0.98)
        board.castShadow = true
        const holder = new THREE.Group()
        holder.position.y = 2.75 - i * 0.43
        holder.rotation.y = yaw
        holder.add(board)
        group.add(holder)
    })
    colliders.circles.push({ x: px, z: pz, r: 0.2 })
}

export function buildLamps({ scene, colliders, quality })
{
    const group = new THREE.Group()
    scene.add(group)
    const iron = new THREE.MeshStandardNodeMaterial({ color: '#2b2b2b', roughness: 0.5, metalness: 0.7 })
    const glow = new THREE.MeshStandardNodeMaterial({ color: '#ffe2a8', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.8, roughness: 0.4 })
    const lamps = []

    const zone = ZONES.find(z => z.built)
    const spots = []
    for(let i = 0; i < 4; i++)
    {
        const t = (i + 0.6) / 5.4
        const x = THREE.MathUtils.lerp(SPAWN.x, zone.x, t)
        const z = THREE.MathUtils.lerp(SPAWN.z - 2, zone.z + 4.5, t)
        spots.push({ x: x + (i % 2 ? 2.4 : -2.4), z })
    }
    spots.forEach(s =>
    {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 2.4, 8), iron)
        pole.position.set(s.x, 1.2, s.z); pole.castShadow = true
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.04), iron)
        arm.position.set(s.x + (s.x > 0 ? -0.2 : 0.2), 2.38, s.z)
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), glow)
        bulb.position.set(s.x + (s.x > 0 ? -0.4 : 0.4), 2.28, s.z)
        const hood = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.12, 12), iron)
        hood.position.set(bulb.position.x, 2.45, s.z)
        group.add(pole, arm, bulb, hood)
        colliders.circles.push({ x: s.x, z: s.z, r: 0.1 })
        lamps.push(bulb)
    })
    return { group, glow }
}
