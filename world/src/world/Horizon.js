import * as THREE from 'three/webgpu'
import { snow } from './snowcover.js'
import { vec3, uv, attribute, texture, vec2, float, mix, positionLocal, cameraPosition, positionView, smoothstep } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { GRID, sample, shore, valley, slope, clear, trailGap, aridity, coldness, autumn, golden, ashes } from './wild.js'
import { mountainMaterial } from './Mountains.js'
import { border, beyond } from './bounds.js'

const haze = (node) => mix(node, day.haze, smoothstep(170, 1500, positionView.length()).mul(0.8))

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
        const c = it.tint ?? [1, 1, 1]; mesh.setColorAt(i, tint.setRGB((0.8 + n * 0.22) * c[0], (0.85 + n * 0.18) * c[1], (0.78 + n * 0.2) * c[2]))
    }
    geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 1))
    if(far) geometry.setAttribute('root', new THREE.InstancedBufferAttribute(root, 3))
    mesh.computeBoundingSphere()
    return mesh
}

// Los bosques de la isla vistos de lejos: pinares en las laderas, el rojo del bosque de otoño, los pinos nevados del norte.
// Cerca de las sendas los árboles son de verdad (Highlands.js).
export class Horizon
{
    constructor({ scene, map, noises })
    {
        this.material = mountainMaterial(noises)
        const rand = mulberry32(77), R = (a, b) => a + rand() * (b - a), clumps = valueNoise(5), sectors = new Map(), { x0, z0, cell, w, h } = GRID
        for(let guard = 0, total = 0; total < 46000 && guard < 1500000; guard++)
        {
            const x = R(x0 + 60, x0 + w * cell - 60), z = R(z0 + 60, z0 + h * cell - 40), y = sample(x, z); if(y < 1.2 || y > 92 || valley(x, z) || shore(x, z) < 16) continue
            const cold = coldness(x, z), rust = autumn(x, z), gold = golden(x, z), steep = slope(x, z, 3), lone = trailGap(x, z), wood = fbm(clumps, x * 0.02, z * 0.02, 3)
            if(steep > 1.02 || lone < 42 || aridity(x, z) > 0.25 || ashes(x, z) > 0.35 || border(x, z) < 4 || beyond(x, z) < 4 || y > 62 + wood * 40 - cold * 34) continue
            // en lo llano, bosquetes; en las laderas, monte cerrado
            if(wood < (y > 12 || steep > 0.3 ? 0.4 : 0.53) - rust * 0.08 + gold * 0.08 || rand() < gold * 0.55 || !clear(x, z, 5)) continue
            const pine = rand() < 0.55 + cold * 0.45 + Math.min(0.25, y / 160) - rust * 0.42 - gold * 0.3, key = Math.floor(x / 260) + ',' + Math.floor(z / 260)
            if(!sectors.has(key)) sectors.set(key, []); sectors.get(key).push({ x, z, y: y - 0.7, size: pine ? R(5.5, 11) : R(4.5, 8), tile: pine ? 3 : Math.floor(rand() * 2), tint: pine ? null : rust > 0.4 ? leafFall(rand()) : gold > 0.5 ? [1.05, 1.02, 0.8] : null }); total++
        }
        for(const items of sectors.values()) scene.add(billboards(map, items, false, true))
    }
}
// tonos de las hojas en otoño: del amarillo al granate, sobre el verde de la textura
export const leafFall = (r) => r < 0.3 ? [2.3, 1.25, 0.35] : r < 0.65 ? [2.2, 0.82, 0.3] : r < 0.88 ? [1.9, 0.5, 0.32] : [1.5, 1.1, 0.5]
