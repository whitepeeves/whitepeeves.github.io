import * as THREE from 'three/webgpu'
import { Fn, uv, attribute, texture, vec2, float, color, mix, positionWorld, smoothstep, sin } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { WORLD_RADIUS } from '../config.js'

// Siluetas de árboles (atlas renderizado en Blender) como una sola malla instanciada.
export function billboards(map, items, crossed = false)
{
    const count = items.length * (crossed ? 2 : 1)
    const geometry = new THREE.PlaneGeometry(1, 1)
    geometry.translate(0, 0.49, 0)
    const tiles = new Float32Array(count)
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 })
    const sample = texture(map, vec2(uv().x.add(attribute('tile', 'float')).mul(0.25), uv().y))
    material.colorNode = sample.rgb.mul(mix(float(0.55), float(0.95), smoothstep(0, 0.8, uv().y)))
    material.opacityNode = sample.a
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color()
    for(let i = 0; i < count; i++)
    {
        const it = items[crossed ? i >> 1 : i]
        const a = Math.atan2(it.z, it.x)
        q.setFromAxisAngle(up, Math.atan2(-Math.cos(a), -Math.sin(a)) + (crossed && i % 2 ? Math.PI / 2 : 0))
        m.compose(new THREE.Vector3(it.x, it.y ?? -0.2, it.z), q, new THREE.Vector3(it.size, it.size, it.size))
        mesh.setMatrixAt(i, m)
        tiles[i] = it.tile
        const n = Math.abs(Math.sin(it.x * 12.9 + it.z * 7.3))
        mesh.setColorAt(i, tint.setRGB(0.8 + n * 0.22, 0.85 + n * 0.18, 0.78 + n * 0.2))
    }
    geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 1))
    mesh.computeBoundingSphere()
    return mesh
}

// La lejanía: un anillo de bosque (siluetas renderizadas en Blender) y montes al fondo.
export class Horizon
{
    constructor({ scene, map })
    {
        const rand = mulberry32(77)
        const R = (a, b) => a + rand() * (b - a)

        const items = []
        for(let i = 0; i < 3800; i++)
        {
            const a = R(0, Math.PI * 2)
            // más densos a lo lejos, en bosquetes
            const clump = Math.sin(a * 7) * 6 + Math.sin(a * 17 + 2) * 4
            const r = WORLD_RADIUS + 4 + Math.pow(rand(), 0.8) * 95 + clump
            const pine = rand() < 0.45
            items.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, size: pine ? R(8, 15) : R(6, 11), tile: pine ? 3 : (rand() < 0.07 ? 2 : Math.floor(rand() * 2)) })
        }
        scene.add(billboards(map, items))

        // tres sierras, cada una más clara y azulada (perspectiva aérea); sin niebla para que no desaparezcan
        for(const [radius, height, seed, near, far] of [[430, 62, 1, '#5d6b55', '#c9b29a'], [560, 110, 2, '#7a8090', '#dcc0a8'], [720, 165, 3, '#9a9bb4', '#e8c9ab']])
        {
            const segs = 180
            const positions = [], index = []
            const r2 = mulberry32(seed)
            const phase = [r2() * 6, r2() * 6, r2() * 6]
            for(let i = 0; i <= segs; i++)
            {
                const a = i / segs * Math.PI * 2
                const h = height * (0.55 + 0.25 * Math.sin(a * 3 + phase[0]) + 0.16 * Math.sin(a * 8 + phase[1]) + 0.07 * Math.sin(a * 23 + phase[2]))
                positions.push(Math.cos(a) * radius, -2, Math.sin(a) * radius, Math.cos(a) * radius, h, Math.sin(a) * radius)
                if(i < segs) { const b = i * 2; index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3) }
            }
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
            g.setIndex(index)
            const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false })
            mat.colorNode = Fn(() =>
            {
                const p = positionWorld
                const woods = sin(p.x.mul(0.047).add(p.z.mul(0.031))).add(sin(p.z.mul(0.083).sub(p.x.mul(0.059)).add(p.y.mul(0.11)))).mul(0.018)
                return mix(color(far), color(near).add(woods), smoothstep(0, height * 0.7, p.y))
            })()
            const ridge = new THREE.Mesh(g, mat)
            ridge.frustumCulled = false
            scene.add(ridge)
        }
    }
}
