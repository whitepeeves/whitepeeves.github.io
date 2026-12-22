import * as THREE from 'three/webgpu'
import { Fn, uv, attribute, texture, vec2, float, color, mix, positionWorld, smoothstep, sin } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { WORLD_RADIUS } from '../config.js'

// La lejanía: un anillo de bosque (siluetas renderizadas en Blender) y montes al fondo.
export class Horizon
{
    constructor({ scene, map })
    {
        const rand = mulberry32(77)
        const R = (a, b) => a + rand() * (b - a)

        const count = 1500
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
            const a = R(0, Math.PI * 2)
            // más densos a lo lejos, en bosquetes
            const clump = Math.sin(a * 7) * 6 + Math.sin(a * 17 + 2) * 4
            const r = WORLD_RADIUS + 4 + Math.pow(rand(), 0.8) * 75 + clump
            const pine = rand() < 0.45
            const size = pine ? R(8, 15) : R(6, 11)
            q.setFromAxisAngle(up, Math.atan2(-Math.cos(a), -Math.sin(a)))
            m.compose(new THREE.Vector3(Math.cos(a) * r, -0.2, Math.sin(a) * r), q, new THREE.Vector3(size, size, size))
            mesh.setMatrixAt(i, m)
            tiles[i] = pine ? 3 : (rand() < 0.07 ? 2 : Math.floor(rand() * 2))
            mesh.setColorAt(i, tint.setRGB(R(0.75, 1.05), R(0.8, 1.05), R(0.75, 1)))
        }
        geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 1))
        mesh.frustumCulled = false
        scene.add(mesh)

        // tres sierras, cada una más clara y azulada (perspectiva aérea); sin niebla para que no desaparezcan
        for(const [radius, height, seed, near, far] of [[230, 30, 1, '#5d6b55', '#c9b29a'], [300, 55, 2, '#7a8090', '#dcc0a8'], [390, 85, 3, '#9a9bb4', '#e8c9ab']])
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
                const woods = sin(p.x.mul(0.19)).mul(sin(p.z.mul(0.23))).mul(sin(p.y.mul(0.5).add(p.x.mul(0.07)))).mul(0.09)
                return mix(color(far), color(near).add(woods), smoothstep(0, height * 0.7, p.y))
            })()
            const ridge = new THREE.Mesh(g, mat)
            ridge.frustumCulled = false
            scene.add(ridge)
        }
    }
}
