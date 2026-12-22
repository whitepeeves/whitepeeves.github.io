import * as THREE from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, positionWorld, color, mix, normalWorld } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { plankTexture } from './textures.js'
import { TRACK_RADIUS } from '../config.js'

// Vía del tren: balasto, piedras, traviesas, placas, raíles y poste de telégrafo con cables.
// Medidas (las mismas que usará el tren): 1,2 m entre centros de raíl y cabeza del raíl a 0,20 m.
export const GAUGE = 1.2
export const RAIL_TOP = 0.2

// Sólido de revolución: gira un perfil [radio relativo a la vía, altura] alrededor del pueblo
function ring(profile, segments = 480)
{
    const points = profile.map(([r, y]) => new THREE.Vector2(TRACK_RADIUS + r, y))
    // aristas vivas: cada tramo del perfil con sus propios vértices
    const parts = []
    for(let i = 0; i < points.length - 1; i++)
    {
        const g = new THREE.LatheGeometry([points[i], points[i + 1]], segments)
        parts.push(g)
    }
    return parts
}

export class Railway
{
    constructor({ scene, colliders, assets })
    {
        const rand = mulberry32(555)
        const R = (a, b) => a + rand() * (b - a)
        const group = new THREE.Group()
        scene.add(group)
        const add = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh); return mesh }

        // balasto
        const bed = new THREE.MeshStandardNodeMaterial({ roughness: 1, side: THREE.DoubleSide })
        bed.colorNode = texture(assets.dirtColor, positionWorld.xz.mul(0.7)).rgb.mul(color('#8d8a86'))
        for(const g of ring([[1.55, 0], [1.1, 0.075], [-1.1, 0.075], [-1.55, 0]])) add(new THREE.Mesh(g, bed), false)

        // piedras sueltas del balasto
        const stone = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, flatShading: true })
        const count = 6500
        const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), stone, count)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color()
        const tones = ['#8b867e', '#6f6a63', '#a39b8e', '#7d7268', '#5c5a57']
        for(let i = 0; i < count; i++)
        {
            const a = R(0, Math.PI * 2), off = R(-1.5, 1.5), r = TRACK_RADIUS + off
            const y = 0.075 - Math.max(0, Math.abs(off) - 1.1) * 0.17
            const s = R(0.025, 0.065)
            q.setFromEuler(e.set(R(0, 3), R(0, 3), R(0, 3)))
            m.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q, new THREE.Vector3(s, s * 0.7, s * R(0.8, 1.3)))
            stones.setMatrixAt(i, m)
            stones.setColorAt(i, c.set(tones[i % tones.length]))
        }
        stones.frustumCulled = false
        add(stones, false)

        // traviesas, placas de asiento y clavos
        const wood = new THREE.MeshStandardNodeMaterial({ map: plankTexture([1, 1], [86, 62, 44]), roughness: 0.92 })
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#4a3d34', roughness: 0.6, metalness: 0.7 })
        const sleepers = Math.floor(Math.PI * 2 * TRACK_RADIUS / 0.62)
        const ties = new THREE.InstancedMesh(new RoundedBoxGeometry(2.05, 0.1, 0.24, 1, 0.015), wood, sleepers)
        const plates = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.018, 0.17), iron, sleepers * 2)
        const spikes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6), iron, sleepers * 4)
        const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1)
        for(let i = 0; i < sleepers; i++)
        {
            const a = i / sleepers * Math.PI * 2
            const at = (off, y) => new THREE.Vector3(Math.cos(a) * (TRACK_RADIUS + off), y, Math.sin(a) * (TRACK_RADIUS + off))
            q.setFromAxisAngle(up, -a + R(-0.012, 0.012))
            m.compose(at(R(-0.03, 0.03), 0.07), q, one)
            ties.setMatrixAt(i, m)
            ties.setColorAt(i, c.setScalar(R(0.7, 1.15)))
            for(const [k, side] of [-1, 1].entries())
            {
                m.compose(at(side * GAUGE / 2, 0.126), q, one)
                plates.setMatrixAt(i * 2 + k, m)
                for(const [j, o] of [-0.085, 0.085].entries())
                {
                    m.compose(at(side * GAUGE / 2 + o, 0.15), q, one)
                    spikes.setMatrixAt(i * 4 + k * 2 + j, m)
                }
            }
        }
        for(const mesh of [ties, plates, spikes]) { mesh.frustumCulled = false; add(mesh, mesh === ties) }

        // raíles: patín, alma y cabeza
        const steel = new THREE.MeshStandardNodeMaterial({ metalness: 0.85, side: THREE.DoubleSide })
        const top = normalWorld.y.smoothstep(0.7, 0.95)
        steel.colorNode = mix(color('#6b4a38'), color('#9b9ea4'), top)
        steel.roughnessNode = mix(0.7, 0.42, top)
        for(const side of [-1, 1])
        {
            const x = side * GAUGE / 2
            const profile = [[0.065, 0.135], [0.065, 0.15], [0.014, 0.158], [0.014, 0.175], [0.035, 0.178], [0.035, RAIL_TOP - 0.004], [0.024, RAIL_TOP], [-0.024, RAIL_TOP], [-0.035, RAIL_TOP - 0.004], [-0.035, 0.178], [-0.014, 0.175], [-0.014, 0.158], [-0.065, 0.15], [-0.065, 0.135]]
            for(const g of ring(profile.map(([r, y]) => [x + r, y]), 720)) add(new THREE.Mesh(g, steel), false)
        }

        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const poles = 36, radius = TRACK_RADIUS + 2.6
        const porcelain = new THREE.MeshStandardNodeMaterial({ color: '#dfe8e4', roughness: 0.25 })
        const post = new THREE.CylinderGeometry(0.07, 0.11, 4.6, 9), arm = new THREE.BoxGeometry(1.1, 0.08, 0.09)
        const cup = new THREE.CylinderGeometry(0.035, 0.05, 0.11, 8), brace = new THREE.BoxGeometry(0.62, 0.04, 0.04)
        const heads = []
        for(let i = 0; i < poles; i++)
        {
            const a = (i + 0.5) / poles * Math.PI * 2
            const pole = new THREE.Group()
            pole.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius)
            pole.rotation.y = -a
            const part = (geometry, material, x, y, rz = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, 0); mesh.rotation.z = rz; mesh.castShadow = true; mesh.receiveShadow = true; pole.add(mesh) }
            part(post, wood, 0, 2.3); part(arm, wood, 0, 4.3); part(arm, wood, 0, 3.95)
            part(brace, iron, -0.24, 4.1, 0.75); part(brace, iron, 0.24, 4.1, -0.75)
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.39, 4.04]) part(cup, porcelain, x, y)
            group.add(pole)
            colliders.circles.push({ x: pole.position.x, z: pole.position.z, r: 0.14 })
            heads.push(a)
        }
        const wire = []
        for(let i = 0; i < poles; i++)
        {
            const a = heads[i], b = heads[(i + 1) % poles] + (i === poles - 1 ? Math.PI * 2 : 0)
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.45, 4.1])
            {
                const p = (t) =>
                {
                    const r = radius + x
                    const v = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).lerp(new THREE.Vector3(Math.cos(b) * r, y, Math.sin(b) * r), t)
                    v.y -= Math.sin(Math.PI * t) * 0.28
                    return v
                }
                for(let k = 0; k < 10; k++) wire.push(p(k / 10), p((k + 1) / 10))
            }
        }
        group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicNodeMaterial({ color: '#1d1c1a' })))
    }
}
