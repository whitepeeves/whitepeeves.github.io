import * as THREE from 'three/webgpu'
import { snow } from './snowcover.js'
import { Fn, output, vec3, vec4, uv, attribute, texture, vec2, float, color, mix, positionLocal, cameraPosition, positionWorld, positionView, smoothstep, normalWorld } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { mountainHeight, OUTER, aridity, clear, slope, trailGap } from './wild.js'
import { mountainMaterial } from './Mountains.js'
import { coastZ } from './coast.js'
import { PEAK, peakDistance } from './terrain.js'
import { WORLD_RADIUS, EAST } from '../config.js'
import { border, beyond, rim, land, BOX } from './bounds.js'
import { FALLS } from './river.js'
import { albedo } from './materials.js'

// Los límites del valle: una cordillera con relieve, pinares en las laderas y sierras azules al fondo.
// Por el sur queda abierto al mar.
const haze = (node) => mix(node, day.haze, smoothstep(150, 750, positionView.length()).mul(0.8))

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

const CX = 150, CZ = -10 // centro de los dos valles
export { mountainHeight }

// Siluetas de árboles (atlas renderizado en Blender) como una sola malla instanciada.
export function billboards(map, items, crossed = false, far = false)
{
    const count = items.length * (crossed ? 2 : 1)
    const geometry = new THREE.PlaneGeometry(1, 1)
    geometry.translate(0, 0.49, 0)
    const tiles = new Float32Array(count)
    const material = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, fog: !far })
    const sample = texture(map, vec2(uv().x.add(attribute('tile', 'float')).mul(0.25), uv().y))
    const shade = sample.rgb.mul(mix(float(0.55), float(0.95), smoothstep(0, 0.8, uv().y)))
    const seen = shade.mul(day.ambient)
    const white = smoothstep(0.35, 0.75, sample.g.mul(1.6).add(uv().y.mul(0.35))).mul(snow.dust).mul(0.8), frosted = mix(seen, vec3(0.80, 0.86, 0.94).mul(day.ambient), white)
    material.colorNode = far ? mix(haze(frosted), snow.air, snow.murk) : frosted
    material.opacityNode = sample.a
    // los de las laderas se vuelven siempre hacia la cámara: de canto parecerían lápices
    const root = far ? new Float32Array(count * 3) : null
    if(far) { const at = attribute('root', 'vec3'), local = positionLocal.sub(at), d = cameraPosition.xz.sub(at.xz).normalize(); material.positionNode = at.add(vec3(d.y.mul(local.x), local.y, d.x.negate().mul(local.x))) }
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tint = new THREE.Color()
    for(let i = 0; i < count; i++)
    {
        const it = items[crossed ? i >> 1 : i]
        const a = Math.atan2(it.z, it.x)
        q.setFromAxisAngle(up, Math.atan2(-Math.cos(a), -Math.sin(a)) + (crossed && i % 2 ? Math.PI / 2 : 0))
        if(far) { q.identity(); root.set([it.x, it.y ?? -0.2, it.z], i * 3) }
        m.compose(new THREE.Vector3(it.x, it.y ?? -0.2, it.z), q, new THREE.Vector3(it.size, it.size, it.size))
        mesh.setMatrixAt(i, m)
        tiles[i] = it.tile
        const n = Math.abs(Math.sin(it.x * 12.9 + it.z * 7.3))
        mesh.setColorAt(i, tint.setRGB(0.8 + n * 0.22, 0.85 + n * 0.18, 0.78 + n * 0.2))
    }
    geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 1))
    if(far) geometry.setAttribute('root', new THREE.InstancedBufferAttribute(root, 3))
    mesh.computeBoundingSphere()
    return mesh
}

export class Horizon
{
    constructor({ scene, map, noises })
    {
        this.terrain(scene, noises)
        this.forests(scene, map)
        this.ridges(scene)
    }

    // malla polar: fina donde empieza la ladera, más basta a lo lejos
    terrain(scene, noises)
    {
        // en cada dirección empieza donde acaba el valle
        const around = 720, out = 90, inner = Array.from({ length: around + 1 }, (_, i) =>
        {
            const a = i / around * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
            let lo = 0, hi = 520; for(let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if(border(CX + c * m, CZ + s * m) < -14) lo = m; else hi = m }
            return lo
        })
        const position = [], index = []
        for(let j = 0; j <= out; j++)
        {
            for(let i = 0; i <= around; i++)
            {
                const r = inner[i] + 374 * Math.pow(j / out, 1.35)
                const a = i / around * Math.PI * 2, x = CX + Math.cos(a) * r, z = CZ + Math.sin(a) * r
                const h = mountainHeight(x, z)
                position.push(x, h > 0.05 ? h - 0.05 : -0.6, z)
            }
        }
        for(let j = 0; j < out; j++)
            for(let i = 0; i < around; i++)
            {
                const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1
                // por el norte, la cordillera es la de Mountains.js
                if([a, b, c, d].every(k => position[k * 3 + 2] < OUTER.z1 - 6 && position[k * 3] > OUTER.x0 && position[k * 3] < OUTER.x1)) continue
                index.push(a, b, c, b, d, c)
            }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        geometry.setIndex(index)
        geometry.computeVertexNormals()

        geometry.setAttribute('land', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3 * 2), 2))
        const material = this.material = mountainMaterial(noises)
        const mesh = new THREE.Mesh(geometry, material)
        mesh.frustumCulled = false
        scene.add(mesh)
    }

    // pinares y manchas de árboles en las laderas bajas
    forests(scene, map)
    {
        const rand = mulberry32(77)
        const R = (a, b) => a + rand() * (b - a)
        const clumps = valueNoise(5)
        const sectors = Array.from({ length: 32 }, () => [])
        let total = 0
        for(let guard = 0; total < 24000 && guard < 900000; guard++)
        {
            const x = R(BOX.x0 - 150, BOX.x1 + 150), z = R(-880, BOX.z1 + 60), edge = rim(x, z)
            if(edge < -8 || edge > 142 || rand() > 1.15 - Math.pow((edge + 8) / 150, 0.6)) continue
            const a = Math.atan2(z - CZ, x - CX) + Math.PI
            if(land(x, z) < 0.6 || z > coastZ(x) - 8 || peakDistance(x, z) < PEAK.radius + 6) continue
            if(Math.abs(x - FALLS.x) < 15 && z > FALLS.z - 11) continue
            // cerca de las sendas y la hondonada hay árboles de verdad (Highlands.js); en el desierto, ninguno
            if(aridity(x, z) > 0.25 || (z < -150 && (trailGap(x, z) < 42 || !clear(x, z, 7) || (z < -340 && beyond(x, z) < 6)))) continue
            const h = mountainHeight(x, z)
            if(z < -150 && slope(x, z, 4) > 1.05) continue
            if(h > 34 + rand() * 14 || fbm(clumps, x * 0.028, z * 0.028, 3) < 0.47) continue
            const pine = rand() < 0.75
            sectors[Math.floor(a / (Math.PI * 2) * 16) % 16 + (z < -330 ? 16 : 0)].push({ x, z, y: h - 0.7, size: pine ? R(5, 10) : R(4, 7), tile: pine ? 3 : Math.floor(rand() * 2) })
            total++
        }
        for(const items of sectors) if(items.length) scene.add(billboards(map, items, false, true))
    }

    // dos sierras lejanas, cada una más clara y azulada (perspectiva aérea)
    ridges(scene)
    {
        for(const [radius, height, seed, near, far] of [[860, 135, 2, '#7a8496', '#d5c0b0'], [1040, 185, 3, '#9a9cb6', '#e3c6ae']])
        {
            const segs = 360, positions = [], index = []
            const noise = valueNoise(seed)
            for(let i = 0; i <= segs; i++)
            {
                const a = i / segs * Math.PI * 2, x = CX + 20 + Math.cos(a) * radius, z = CZ + Math.sin(a) * radius
                // lomas suaves, sin picos en punta
                const h = height * (0.28 + 0.62 * step(0.28, 0.72, fbm(noise, Math.cos(a) * 3.2 + 9, Math.sin(a) * 3.2 + 9, 3))) * land(x, z)
                positions.push(x, -2, z, x, h - 1, z)
                if(i < segs) { const b = i * 2; index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3) }
            }
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
            g.setIndex(index)
            const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false })
            mat.colorNode = Fn(() => mix(mix(mix(mix(color(far), day.haze, 0.35), color(near), smoothstep(0, height * 0.75, positionWorld.y)).mul(day.ambient), vec3(0.82, 0.87, 0.95).mul(day.ambient), snow.dust.mul(0.45)), snow.air, snow.murk.max(snow.dust.mul(0.25))))()
            const mesh = new THREE.Mesh(g, mat)
            mesh.frustumCulled = false
            scene.add(mesh)
        }
    }
}
