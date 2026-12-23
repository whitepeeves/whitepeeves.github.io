import * as THREE from 'three/webgpu'
import { snow } from './snowcover.js'
import { Fn, output, vec3, vec4, uv, attribute, texture, vec2, float, color, mix, positionWorld, positionView, smoothstep, normalWorld } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { coastZ } from './coast.js'
import { PEAK, peakDistance } from './terrain.js'
import { WORLD_RADIUS, EAST } from '../config.js'
import { border, land, BOX } from './bounds.js'
import { FALLS } from './river.js'
import { albedo } from './materials.js'

// Los límites del valle: una cordillera con relieve, pinares en las laderas y sierras azules al fondo.
// Por el sur queda abierto al mar.
const haze = (node) => mix(node, day.haze, smoothstep(150, 750, positionView.length()).mul(0.8))

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

const CX = 150, CZ = -10 // centro de los dos valles
const ridge = valueNoise(31), shape = valueNoise(47)
export function mountainHeight(x, z)
{
    const r = WORLD_RADIUS + border(x, z)
    if(r < WORLD_RADIUS - 6 && !(Math.abs(x - FALLS.x) < 44 && z < FALLS.z - 3)) return 0
    const sharp = 1 - Math.abs(fbm(ridge, x * 0.0085, z * 0.0085, 4) * 2 - 1)       // crestas redondeadas
    const mass = fbm(shape, x * 0.0055, z * 0.0055, 3)
    const rise = step(WORLD_RADIUS - 4, WORLD_RADIUS + 230, r), foot = step(WORLD_RADIUS - 6, WORLD_RADIUS + 50, r)
    const fall = 1 - step(470, 560, r)
    const h = rise * (Math.pow(sharp, 1.5) * 50 + Math.max(0, mass - 0.3) * 80) + foot * (3 + fbm(ridge, x * 0.03, z * 0.03, 3) * 6)
    const base = h * land(x, z) * fall * step(PEAK.radius - 4, PEAK.radius + 75, peakDistance(x, z))
    // la meseta de la que cae la cascada: llana delante, y a la altura del salto por detrás
    const behind = FALLS.z - 5 - z, side = Math.abs(x - FALLS.x)
    if(side > 60 || behind < -40) return base
    const shelf = 9.1 * step(-1, 5, behind) * (1 - step(13, 40, side))
    return Math.max(base * step(-3, 14, Math.max(behind, side - 16)), shelf)
}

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
                index.push(a, b, c, b, d, c)
            }
        const geometry = new THREE.BufferGeometry()
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        geometry.setIndex(index)
        geometry.computeVertexNormals()

        const material = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, fog: false, side: THREE.DoubleSide }); material.userData.snow = true; material.outputNode = vec4(mix(output.rgb, snow.air, snow.murk), 1)
        const p = positionWorld
        // en las paredes el ruido se proyecta de lado, para que no se estire en chorretones
        const wall = smoothstep(0.88, 0.68, normalWorld.y)
        const side = smoothstep(0.35, 0.65, normalWorld.x.abs())
        const tri = (k) => mix(texture(noises.perlin, p.xz.mul(k)).r, mix(texture(noises.perlin, vec2(p.x, p.y).mul(k)).r, texture(noises.perlin, vec2(p.z, p.y).mul(k)).r, side), wall)
        const big = texture(noises.perlin, p.xz.mul(0.006)).r, mid = tri(0.031)
        const fine = tri(0.14)
        const height = p.y.add(big.sub(0.5).mul(34)).add(fine.sub(0.5).mul(9))
        const nearFalls = smoothstep(46, 26, p.xz.sub(vec2(FALLS.x, FALLS.z - 6)).length())
        const steep = smoothstep(mix(float(0.86), float(0.985), nearFalls), mix(float(0.62), float(0.9), nearFalls), normalWorld.y.add(fine.sub(0.5).mul(0.22)))
        const meadow = mix(color('#56792a'), color('#7d8f36'), mid)
        const woods = mix(color('#2b4a24'), color('#46602c'), fine)
        const strata = tri(0.062)
        const rock = mix(color('#4f545b'), color('#80858a'), strata.mul(0.6).add(mid.mul(0.4))).mul(fine.mul(0.6).add(0.7))
        const turf = mix(texture(albedo('ground_grass'), p.xz.mul(0.09)).rgb, texture(albedo('ground_grass'), p.xz.mul(0.021)).rgb, 0.5).g.mul(2.1).add(0.35)
        const rockMap = albedo('rock'), stone = (k) => mix(texture(rockMap, p.xz.mul(k)).rgb, mix(texture(rockMap, vec2(p.x, p.y).mul(k)).rgb, texture(rockMap, vec2(p.z, p.y).mul(k)).rgb, side), wall)
        const crag = mix(stone(0.018), stone(0.07), 0.45).mul(2.1)
        let ground = mix(meadow.mul(turf), woods.mul(turf.mul(0.5).add(0.5)), smoothstep(5, 18, height))
        ground = mix(ground, rock.mul(crag), smoothstep(34, 52, height).max(steep.mul(smoothstep(8, 30, height).max(nearFalls))))
        const peaks = smoothstep(56, 70, height).mul(smoothstep(0.55, 0.8, normalWorld.y))
        material.colorNode = haze(mix(ground, color('#f1f0ee'), peaks))
        material.emissiveNode = day.haze.mul(smoothstep(200, 700, positionView.length()).mul(0.16))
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
        const sectors = Array.from({ length: 16 }, () => [])
        let total = 0
        for(let guard = 0; total < 15000 && guard < 400000; guard++)
        {
            const x = R(BOX.x0 - 150, BOX.x1 + 150), z = R(BOX.z0 - 150, BOX.z1 + 60), edge = border(x, z)
            if(edge < -8 || edge > 142 || rand() > 1.15 - Math.pow((edge + 8) / 150, 0.6)) continue
            const a = Math.atan2(z - CZ, x - CX) + Math.PI
            if(land(x, z) < 0.6 || z > coastZ(x) - 8 || peakDistance(x, z) < PEAK.radius + 6) continue
            if(Math.abs(x - FALLS.x) < 15 && z > FALLS.z - 11) continue
            const h = mountainHeight(x, z)
            if(h > 36 + rand() * 12 || fbm(clumps, x * 0.028, z * 0.028, 3) < 0.47) continue
            const pine = rand() < 0.75
            sectors[Math.floor(a / (Math.PI * 2) * 16) % 16].push({ x, z, y: h - 0.7, size: pine ? R(5, 10) : R(4, 7), tile: pine ? 3 : Math.floor(rand() * 2) })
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
