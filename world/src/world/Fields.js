import * as THREE from 'three/webgpu'
import { attribute, positionLocal, smoothstep, vec3, positionWorld, texture, color, mix, sin, normalViewGeometry } from 'three/tsl'
import { mulberry32 } from './shapes.js'
import { cells, cull } from './Chunks.js'
import { FIELDS } from '../config.js'

// Sembrados de trigo movidos por el viento, con su valla y pacas de paja.
function wheat(rand)
{
    const position = [], colors = [], index = []
    const low = new THREE.Color('#8a7a2c'), high = new THREE.Color('#e8c65a')
    const quad = (a, b, c, d, c0, c1) =>
    {
        const i = position.length / 3
        for(const [p, col] of [[a, c0], [b, c0], [c, c1], [d, c1]]) { position.push(...p); colors.push(col.r, col.g, col.b) }
        index.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    for(let k = 0; k < 9; k++)
    {
        const x = (rand() - 0.5) * 0.55, z = (rand() - 0.5) * 0.55, h = 0.6 + rand() * 0.28
        const lx = (rand() - 0.5) * 0.16, lz = (rand() - 0.5) * 0.16, tx = x + lx, tz = z + lz
        quad([x - 0.006, 0, z], [x + 0.006, 0, z], [tx + 0.004, h, tz], [tx - 0.004, h, tz], low, high)
        for(const [dx, dz] of [[0.022, 0], [0, 0.022]])
        {
            quad([tx - dx * 0.3, h, tz - dz * 0.3], [tx + dx * 0.3, h, tz + dz * 0.3], [tx + dx + lx * 0.2, h + 0.06, tz + dz], [tx - dx + lx * 0.2, h + 0.06, tz - dz], high, high)
            quad([tx - dx + lx * 0.2, h + 0.06, tz - dz], [tx + dx + lx * 0.2, h + 0.06, tz + dz], [tx + lx * 0.4 + dx * 0.15, h + 0.17, tz + lz * 0.4 + dz * 0.15], [tx + lx * 0.4 - dx * 0.15, h + 0.17, tz + lz * 0.4 - dz * 0.15], high, high)
        }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    return g
}

export class Fields
{
    constructor({ scene, colliders, wind, assets })
    {
        const rand = mulberry32(909)
        const R = (a, b) => a + rand() * (b - a)
        const geometry = wheat(rand)

        const soil = new THREE.MeshStandardNodeMaterial({ roughness: 1 })
        const rows = sin(positionWorld.z.mul(9)).mul(0.5).add(0.5)
        soil.colorNode = mix(texture(assets.dirtColor, positionWorld.xz.mul(0.3)).rgb, color('#b99c45'), rows.mul(0.35).add(0.45))

        const wood = new THREE.MeshStandardNodeMaterial({ color: '#6e5238', roughness: 0.95 })
        const straw = new THREE.MeshStandardNodeMaterial({ roughness: 1 })
        straw.colorNode = mix(color('#b8953a'), color('#d4b252'), sin(positionWorld.y.mul(60).add(positionWorld.x.mul(23)).add(positionWorld.z.mul(31))).mul(0.5).add(0.5))

        for(const field of FIELDS)
        {
            const ground = new THREE.Mesh(new THREE.PlaneGeometry(field.w - 1, field.d - 1).rotateX(-Math.PI / 2), soil)
            ground.position.set(field.x, 0.012, field.z)
            ground.receiveShadow = true
            scene.add(ground)

            const plants = []
            for(let x = -field.w / 2 + 1.2; x < field.w / 2 - 1.2; x += 0.55)
                for(let z = -field.d / 2 + 1.2; z < field.d / 2 - 1.2; z += 0.62)
                    plants.push({ x: field.x + x + R(-0.15, 0.15), z: field.z + z + R(-0.1, 0.1) })
            for(const list of cells(plants, 14))
            {
                const g = geometry.clone()
                const offsets = new Float32Array(list.length * 2)
                const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })
                material.normalNode = normalViewGeometry.normalize()
                material.emissiveNode = attribute('color', 'vec3').mul(0.1)
                const w = wind.offsetNode(attribute('instOffset', 'vec2'))
                material.positionNode = positionLocal.add(vec3(w.x, 0, w.y).mul(smoothstep(0, 0.9, positionLocal.y).mul(0.55)))
                const mesh = new THREE.InstancedMesh(g, material, list.length)
                const m = new THREE.Matrix4()
                list.forEach((p, i) =>
                {
                    m.makeRotationY(R(0, 6.28)).setPosition(p.x, 0, p.z)
                    mesh.setMatrixAt(i, m)
                    offsets[i * 2] = p.x; offsets[i * 2 + 1] = p.z
                })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(offsets, 2))
                mesh.computeBoundingSphere()
                mesh.receiveShadow = true
                scene.add(mesh)
                cull(list, [mesh], 55)
            }

            // valla de postes y dos travesaños, con un hueco para entrar
            const fence = new THREE.Group()
            scene.add(fence)
            const post = new THREE.BoxGeometry(0.12, 1, 0.12), rail = new THREE.BoxGeometry(1, 0.08, 0.05)
            const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => [field.x + a * field.w / 2, field.z + b * field.d / 2])
            for(let s = 0; s < 4; s++)
            {
                const [ax, az] = corners[s], [bx, bz] = corners[s + 1]
                const length = Math.hypot(bx - ax, bz - az), n = Math.round(length / 2.2), yaw = -Math.atan2(bz - az, bx - ax)
                for(let i = 0; i < n; i++)
                {
                    if(s === 2 && i === Math.floor(n / 2)) continue
                    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t
                    const p = new THREE.Mesh(post, wood); p.position.set(x, 0.5, z); p.rotation.set(R(-0.05, 0.05), yaw, R(-0.05, 0.05)); p.castShadow = true; fence.add(p)
                    for(const y of [0.42, 0.78])
                    {
                        const r = new THREE.Mesh(rail, wood)
                        r.position.set(x + (bx - ax) / n / 2, y + R(-0.03, 0.03), z + (bz - az) / n / 2)
                        r.scale.x = length / n; r.rotation.y = yaw; r.castShadow = true
                        fence.add(r)
                    }
                    colliders.boxes.push({ x: x + (bx - ax) / n / 2, z: z + (bz - az) / n / 2, hw: length / n / 2, hd: 0.08, rot: yaw })
                }
            }
            cull([{ x: field.x - field.w / 2, z: field.z }, { x: field.x + field.w / 2, z: field.z }], [fence], 100)

            for(let i = 0; i < 6; i++)
            {
                const x = field.x + field.w / 2 + R(1.6, 4), z = field.z + R(-field.d / 2, field.d / 2)
                const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.1, 20), straw)
                bale.position.set(x, 0.73, z); bale.rotation.set(0, R(0, 3), Math.PI / 2, 'YXZ'); bale.castShadow = bale.receiveShadow = true
                scene.add(bale)
                cull([{ x, z }], [bale], 130)
                colliders.circles.push({ x, z, r: 0.8 })
            }
        }
    }
}
