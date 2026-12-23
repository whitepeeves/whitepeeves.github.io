import * as THREE from 'three/webgpu'
import { attribute, positionLocal, smoothstep, vec3, positionWorld, texture, color, mix, sin, normalViewGeometry } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { cells, cull } from './Chunks.js'
import { FIELDS, PENS } from '../config.js'
import { wheat, corn, sunflower, cabbage, pumpkin, tomato, lavender, vine } from './crops.js'
import { tread } from '../engine/Tread.js'
import { fromLibrary } from './materials.js'
import { boxGeometry } from './Interiors.js'
import { batch } from './batch.js'

// Siembra de cada campo: [planta, separación entre surcos, separación en el surco]
const CROPS = { wheat: [wheat, 0.5, 0.46], corn: [corn, 0.95, 0.42], sunflower: [sunflower, 1.0, 0.62], lavender: [lavender, 1.15, 0.5], vine: [vine, 2.1, 1.26] }

// frutales del huerto: cerezos en marco de 6 metros
export const orchard = () => FIELDS.filter(f => f.crop === 'orchard').flatMap(f => { const out = []; for(let x = -f.w / 2 + 4; x < f.w / 2 - 2; x += 6) for(let z = -f.d / 2 + 4; z < f.d / 2 - 2; z += 6) out.push({ x: f.x + x, z: f.z + z, kind: 'cherry', rand: (Math.sin(x * 12.9 + z * 78.2) * 43758.5 % 1 + 1) % 1 * 0.5 }); return out })

export class Fields
{
    constructor({ scene, colliders, wind, assets })
    {
        const rand = mulberry32(909)
        const R = (a, b) => a + rand() * (b - a)
        const soil = fromLibrary('soil', { repeat: 1 })
        const wood = fromLibrary('drift')
        // una sola planta moviéndose con el viento del juego; el contraluz atraviesa las hojas
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide })
        material.emissiveNode = attribute('color', 'vec3').mul(0.09).mul(day.ambient)
        const push = wind.offsetNode(attribute('instOffset', 'vec2')), sway = attribute('sway', 'float')
        material.positionNode = positionLocal.add(vec3(push.x, push.length().mul(-0.12), push.y).mul(sway.mul(sway)).mul(0.62)).add(tread.pushNode(attribute('instOffset', 'vec2')).mul(vec3(0.5, -0.3, 0.5)).mul(sway))

        const sow = (make, spots, distance = 62, scale = [0.88, 1.14]) =>
        {
            const kinds = [make(11), make(23)]
            spots.forEach(p => { p.kind = Math.floor(rand() * 2) })
            for(const kind of [0, 1]) for(const list of cells(spots.filter(p => p.kind === kind), 26))
            {
                const g = kinds[kind].clone(), offsets = new Float32Array(list.length * 2), mesh = new THREE.InstancedMesh(g, material, list.length)
                const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color()
                list.forEach((p, i) =>
                {
                    const s = R(...scale); m.compose(new THREE.Vector3(p.x, p.y ?? 0.05, p.z), q.setFromAxisAngle(up, make === sunflower ? R(-0.25, 0.25) : make === vine ? 0 : R(0, 6.28)), new THREE.Vector3(s, s, s)); mesh.setMatrixAt(i, m)
                    mesh.setColorAt(i, tint.setRGB(R(0.88, 1.1), R(0.92, 1.08), R(0.85, 1.05))); offsets[i * 2] = p.x; offsets[i * 2 + 1] = p.z
                })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(offsets, 2)); mesh.computeBoundingSphere()
                mesh.castShadow = make !== wheat; mesh.receiveShadow = true; scene.add(mesh); cull(list, [mesh], distance)
            }
        }

        for(const field of [...FIELDS, ...PENS.map(p => ({ ...p, pen: true }))])
        {
            if(!field.pen && field.crop !== 'orchard')
            {
            // tierra labrada: surcos y caballones con relieve de verdad
            const [make, gapZ, gapX] = CROPS[field.crop] ?? [null, 1.25, 0.6], W = field.w - 1, D = field.d - 1
            const rowsN = Math.floor(D / gapZ), ground = new THREE.PlaneGeometry(W, D, 40, Math.min(220, rowsN * 6)).rotateX(-Math.PI / 2), gp = ground.attributes.position, gu = ground.attributes.uv
            for(let i = 0; i < gp.count; i++)
            {
                const x = gp.getX(i), z = gp.getZ(i), edge = Math.min(1, (W / 2 - Math.abs(x)) / 0.8, (D / 2 - Math.abs(z)) / 0.6)
                gp.setY(i, 0.012 + Math.max(0, edge) * ((0.5 + 0.5 * Math.cos((z / gapZ) * Math.PI * 2)) * Math.min(0.1, gapZ * 0.13) + Math.sin(x * 3.1 + z * 7.7) * 0.008))
                gu.setXY(i, x * 0.42, z * 0.42)
            }
            ground.computeVertexNormals()
            const bed = new THREE.Mesh(ground, soil); bed.position.set(field.x, 0, field.z); bed.receiveShadow = true; scene.add(bed)
            const row = (k) => field.z + (k - Math.floor((rowsN - 1) / 2)) * gapZ, spots = []
            for(let k = 0; k < rowsN; k++)
            {
                const z = row(k); if(Math.abs(z - field.z) > D / 2 - 0.5) continue
                // en el huerto, cada bancal es de una cosa
                const plot = make ? null : [cabbage, tomato, pumpkin, cabbage][Math.floor(k / 3) % 4], step = plot === pumpkin ? 1.25 : plot === tomato ? 0.75 : gapX
                for(let x = -W / 2 + 0.8; x < W / 2 - 0.7; x += step) if(rand() > 0.03) spots.push({ x: field.x + x + R(-0.06, 0.06), z: z + R(-0.05, 0.05), y: 0.07, plot })
            }
            if(make) sow(make, spots, make === wheat ? 55 : make === lavender ? 85 : 80, make === vine ? [0.96, 1.05] : [0.88, 1.14]); else for(const p of [cabbage, tomato, pumpkin]) sow(p, spots.filter(s => s.plot === p), 55)
            if(field.crop === 'corn' || field.crop === 'sunflower' || field.crop === 'garden') this.scarecrow(scene, field, R)
            }

            // valla de postes y dos travesaños, con un hueco para entrar
            const list = [], corners = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => [field.x + a * field.w / 2, field.z + b * field.d / 2])
            for(let s = 0; s < 4; s++)
            {
                const [ax, az] = corners[s], [bx, bz] = corners[s + 1]
                const length = Math.hypot(bx - ax, bz - az), n = Math.round(length / 2.2), yaw = -Math.atan2(bz - az, bx - ax)
                for(let i = 0; i < n; i++)
                {
                    if(s === 2 && i === Math.floor(n / 2) && !field.pen) continue
                    const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t
                    list.push({ x: x - field.x, y: 0.53, z: z - field.z, sx: 0.13, sy: 1.1 + R(-0.05, 0.05), sz: 0.13, ry: yaw + R(-0.1, 0.1) })
                    for(const y of [0.4, 0.68, 0.94]) list.push({ x: x + (bx - ax) / n / 2 - field.x, y: y + R(-0.02, 0.02), z: z + (bz - az) / n / 2 - field.z, sx: length / n + 0.05, sy: 0.11, sz: 0.045, ry: yaw + R(-0.012, 0.012) })
                    colliders.boxes.push({ x: x + (bx - ax) / n / 2, z: z + (bz - az) / n / 2, hw: length / n / 2, hd: 0.08, rot: yaw, top: 1.0 })
                }
            }
            const fence = new THREE.Mesh(boxGeometry(list, (x, y) => 0.75 + Math.min(1, y) * 0.25), wood); fence.position.set(field.x, 0, field.z); fence.castShadow = fence.receiveShadow = true; scene.add(fence)
            cull([{ x: field.x - field.w / 2, z: field.z }, { x: field.x + field.w / 2, z: field.z }], [fence], 100)

            for(let i = 0; i < (field.crop === 'wheat' || field.crop === 'corn' || field.crop === 'sunflower' ? 6 : 0); i++)
            {
                const x = field.x + field.w / 2 + R(1.6, 4), z = field.z + R(-field.d / 2, field.d / 2)
                const bale = new THREE.Group()
                const model = assets.props.getObjectByName('bale').clone(true)
                bale.add(model)
                bale.position.set(x, 0, z); bale.rotation.y = R(0, 3)
                scene.add(bale)
                cull([{ x, z }], [bale], 130)
                colliders.circles.push({ x, z, r: 0.72, top: 1.42 })
            }
        }
    }

    // espantapájaros con ropa vieja y paja en las mangas
    scarecrow(scene, field, R)
    {
        const g = new THREE.Group(); g.position.set(field.x + field.w * 0.18, 0, field.z - field.d * 0.12); g.rotation.y = R(-0.4, 0.8); scene.add(g)
        const pole = fromLibrary('drift'), shirt = fromLibrary('rug', { repeat: 2 }), sack = fromLibrary('canvas', { repeat: 2 }), pants = fromLibrary('canvas', { repeat: 3, color: '#5d6b86' }), straw = new THREE.MeshStandardNodeMaterial({ color: '#d2ab4e', roughness: 1, side: THREE.DoubleSide })
        const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o }
        add(new THREE.CylinderGeometry(0.045, 0.055, 2.5, 8), pole, 0, 1.25, -0.06); add(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 8), pole, 0, 1.78, -0.03, 0, 0, Math.PI / 2 + 0.05)
        const lump = (geo, k) => { const p = geo.attributes.position; for(let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 23 + p.getY(i) * 17) * Math.cos(p.getZ(i) * 19) * k; p.setXYZ(i, p.getX(i) * (1 + n), p.getY(i), p.getZ(i) * (1 + n)) } geo.computeVertexNormals(); return geo }
        add(lump(new THREE.CylinderGeometry(0.2, 0.26, 0.72, 18, 8), 0.2), shirt, 0, 1.5, 0.03)
        for(const s of [-1, 1]) { add(lump(new THREE.CylinderGeometry(0.075, 0.105, 0.66, 12, 6), 0.25), shirt, s * 0.47, 1.77, 0, 0, 0, s * (Math.PI / 2 + 0.06)); add(lump(new THREE.CylinderGeometry(0.1, 0.085, 0.72, 12, 6), 0.25), pants, s * 0.12, 0.82, 0.03, 0.05 * s, 0, s * 0.06); for(let k = 0; k < 14; k++) { add(new THREE.PlaneGeometry(0.012, 0.24), straw, s * (0.86 + R(0, 0.06)), 1.79 + R(-0.05, 0.05), R(-0.05, 0.05), R(-0.4, 0.4), R(0, 3), s * (1.57 + R(-0.4, 0.4))); add(new THREE.PlaneGeometry(0.012, 0.2), straw, s * 0.12 + R(-0.06, 0.06), 0.4 + R(-0.05, 0.04), 0.03 + R(-0.05, 0.05), R(-0.3, 0.3), R(0, 3), R(-0.3, 0.3)) } }
        add(lump(new THREE.SphereGeometry(0.17, 20, 16), 0.09), sack, 0, 2.08, 0.02); const hat = fromLibrary('canvas', { repeat: 4, color: '#b98f4a' })
        add(new THREE.CylinderGeometry(0.36, 0.38, 0.025, 24), hat, 0, 2.2, 0.02, 0.1, 0, 0.08); add(new THREE.CylinderGeometry(0.13, 0.18, 0.18, 18), hat, 0.01, 2.29, 0.01, 0.1, 0, 0.08); add(new THREE.CylinderGeometry(0.183, 0.186, 0.045, 18), pants, 0.01, 2.235, 0.01, 0.1, 0, 0.08)
        for(const s of [-1, 1]) add(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshStandardNodeMaterial({ color: '#171210', roughness: 0.4 }), s * 0.06, 2.1, 0.185)
        batch(g)
        cull([{ x: g.position.x, z: g.position.z }], [g], 80)
    }
}
