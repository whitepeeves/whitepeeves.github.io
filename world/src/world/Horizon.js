import * as THREE from 'three/webgpu'
import { snow } from './snowcover.js'
import { watch } from './Chunks.js'
import { float, vec3, vec4, uv, attribute, texture, vec2, mix, positionLocal, positionWorld, cameraPosition, cameraViewMatrix, positionView, smoothstep, step, normalize, max, pow, dot, faceDirection, varying, output } from 'three/tsl'
import { day } from './daylight.js'
import { air } from './Aire.js'
import { standsHere } from './reflejos.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { NUEVA, CORE, fresh, sample, shore, valley, slope, clear, trailGap, aridity, coldness, autumn, golden, ashes } from './wild.js'
import { aridNode, ashNode, eternalNode } from './wildnodes.js'
import { mountainMaterial } from './Mountains.js'
import { relevo } from './Bosque.js'
import { border, beyond } from './bounds.js'

const haze = (node) => mix(node, day.haze, smoothstep(170, 1500, positionView.length()).mul(0.8))

// Árboles lejanos: un plano por árbol con el color y el relieve de los modelos de verdad (tools/impostores), así que el sol,
// la luna y la nieve les dan igual que a los de cerca y el relevo no se nota.
// `zone` de cada árbol: centro y radio de su grupo, desde qué distancia se ve la silueta y hasta cuál.
const skins = {}
function treeSkin(map, crossed, far)
{
    const material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.42, fog: !far, roughness: 0.85, metalness: 0 }); material.userData.snow = false
    // `tile`: especie (0..3) + 4 si es la segunda vista
    const kind = attribute('tile', 'float'), tile = kind.sub(step(7.5, kind).mul(8)), row = step(3.5, tile), at2 = vec2(uv().x.add(tile.sub(row.mul(4))).mul(0.25), uv().y.add(row).mul(0.5)), sample = texture(map, at2)
    // del relieve pintado a la escena: x, a la derecha de quien mira; y, arriba; z, hacia quien mira
    const toEye = normalize(vec3(cameraPosition.x.sub(positionWorld.x), 0, cameraPosition.z.sub(positionWorld.z))), right = vec3(toEye.z, 0, toEye.x.negate())
    const n = texture(map.relief, at2).xyz.mul(2).sub(1), nx = far ? n.x : n.x.mul(faceDirection), world = normalize(right.mul(nx).add(vec3(0, n.y, 0)).add(toEye.mul(n.z)))
    material.normalNode = normalize(cameraViewMatrix.mul(vec4(world, 0)).xyz)
    const p = positionWorld, frost = max(snow.dust, eternalNode(p.xz, p.y).mul(NUEVA ? 0.24 : 0.88)).mul(aridNode(p.xz).oneMinus()).mul(ashNode(p.xz).oneMinus())
    const lump = texture(snow.noise, p.xz.mul(0.31).add(p.y.mul(0.43))).r, white = smoothstep(mix(float(0.7), float(0.28), frost), mix(float(1.02), float(0.7), frost), world.y.mul(0.62).add(lump.mul(0.75))).mul(smoothstep(0, 0.45, frost)).mul(0.9)
    const foliage = smoothstep(-0.012, 0.012, max(sample.g.sub(sample.r), sample.b.sub(sample.g))) // el tinte es de las hojas, no del tronco
    const leaf = sample.rgb.mul(mix(vec3(1), varying(vec3(attribute('tone', 'vec3'))), foliage)), body = mix(leaf, vec3(0.86, 0.9, 0.95), white)
    material.colorNode = vec4(body, sample.a)
    material.emissiveNode = leaf.mul(white.oneMinus()).mul(day.ambient.mul(0.17).add(vec3(1.05, 1.15, 0.45).mul(pow(max(dot(normalize(p.sub(cameraPosition)), day.sun), 0), 3)).mul(day.shine).mul(0.4)))
    if(far) material.outputNode = vec4(mix(air(output.rgb), snow.air, snow.murk), output.a)
    if(crossed)
    {
        const zone = attribute('zone', 'vec3'), span = attribute('span', 'vec2'), d = watch.eye.sub(zone.xy).length().sub(zone.z)
        material.positionNode = positionLocal.mul(step(span.x.mul(watch.near), d).mul(step(d, span.y)))
    }
    // los de las laderas se vuelven siempre hacia la cámara: de canto parecerían lápices
    if(far) { const at = attribute('root', 'vec3'), local = positionLocal.sub(at), d = cameraPosition.xz.sub(at.xz).normalize(); const whole = vec3(d.y.mul(local.x), local.y, d.x.negate().mul(local.x)), gap = watch.eye.sub(at.xz).length()
        material.positionNode = at.add(far === 'vivo' ? whole.mul(step(mix(relevo.swap, relevo.giant, step(7.5, attribute('tile', 'float'))), gap)) : whole) }
    return material
}
export function billboards(map, items, crossed = false, far = false)
{
    standsHere(items)
    const count = items.length * (crossed ? 2 : 1), material = skins[crossed + '|' + far] ??= treeSkin(map, crossed, far)
    const geometry = new THREE.PlaneGeometry(1, 1)
    geometry.translate(0, 0.49, 0)
    const tiles = new Float32Array(count), root = far ? new Float32Array(count * 3) : null, tones = new Float32Array(count * 3), zone = crossed ? new Float32Array(count * 3) : null, span = crossed ? new Float32Array(count * 2) : null
    const mesh = new THREE.InstancedMesh(geometry, material, count)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
    for(let i = 0; i < count; i++)
    {
        const it = items[crossed ? i >> 1 : i]
        const a = Math.atan2(it.z, it.x)
        q.setFromAxisAngle(up, Math.atan2(-Math.cos(a), -Math.sin(a)) + (crossed && i % 2 ? Math.PI / 2 : 0))
        if(far) { q.identity(); root.set([it.x, it.y ?? -0.2, it.z], i * 3) }
        const r = Math.abs(Math.sin(it.x * 12.9 + it.z * 7.3)), r2 = r * 17.3 % 1
        // ni dos iguales: vista, altura y tono propios, y la mitad del revés
        m.compose(new THREE.Vector3(it.x, it.y ?? -0.2, it.z), q, new THREE.Vector3(it.size, it.size * (far ? 0.88 + r2 * 0.26 : 1), it.size))
        mesh.setMatrixAt(i, m)
        if(crossed) { zone.set(it.zone, i * 3); span.set(it.span, i * 2) }
        tiles[i] = it.tile + (crossed ? i % 2 : r2 > 0.5 ? 1 : 0) * 4 + (far === 'vivo' && it.big ? 8 : 0)
        const c = it.tint ?? [1, 1, 1]; tones.set([(0.82 + r * 0.36) * c[0], (0.88 + r2 * 0.2) * c[1], (0.8 + (r * 5.7 % 1) * 0.3) * c[2]], i * 3)
    }
    geometry.setAttribute('tile', new THREE.InstancedBufferAttribute(tiles, 1)); geometry.setAttribute('tone', new THREE.InstancedBufferAttribute(tones, 3))
    if(crossed) { geometry.setAttribute('zone', new THREE.InstancedBufferAttribute(zone, 3)); geometry.setAttribute('span', new THREE.InstancedBufferAttribute(span, 2)) }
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
        const rand = mulberry32(77), R = (a, b) => a + rand() * (b - a), clumps = valueNoise(5), sectors = new Map(), { x0, z0, cell, w, h } = CORE
        for(let guard = 0, total = 0; total < 46000 && guard < 1500000; guard++)
        {
            const x = R(x0 + 60, x0 + w * cell - 60), z = R(z0 + 60, z0 + h * cell - 40), y = sample(x, z); if(y < 1.2 || y > 92 || fresh(x, z) || valley(x, z) || shore(x, z) < 16) continue
            const cold = coldness(x, z), rust = autumn(x, z), gold = golden(x, z), steep = slope(x, z, 3), lone = trailGap(x, z), wood = fbm(clumps, x * 0.02, z * 0.02, 3)
            if(steep > 1.02 || lone < 42 || aridity(x, z) > 0.25 || ashes(x, z) > 0.35 || border(x, z) < 4 || beyond(x, z) < 4 || y > 62 + wood * 40 - cold * 34) continue
            // en lo llano, bosquetes; en las laderas, monte cerrado
            if(wood < (y > 12 || steep > 0.3 ? 0.4 : 0.53) - rust * 0.08 + gold * 0.08 || rand() < gold * 0.55 || !clear(x, z, 5)) continue
            const pine = rand() < 0.55 + cold * 0.45 + Math.min(0.25, y / 160) - rust * 0.42 - gold * 0.3 || cold > 0.45, key = Math.floor(x / 260) + ',' + Math.floor(z / 260)
            if(!sectors.has(key)) sectors.set(key, []); sectors.get(key).push({ x, z, y: y - 0.7, size: pine ? R(5.5, 11) : R(4.5, 8), tile: pine ? 3 : Math.floor(rand() * 2), tint: pine ? null : rust > 0.4 ? leafFall(rand()) : gold > 0.5 ? [1.05, 1.02, 0.8] : null }); total++
        }
        for(const items of sectors.values()) scene.add(billboards(map, items, false, true))
    }
}
// tonos de las hojas en otoño: del amarillo al granate, sobre el verde de la textura
export const leafFall = (r) => r < 0.3 ? [2.3, 1.25, 0.35] : r < 0.65 ? [2.2, 0.82, 0.3] : r < 0.88 ? [1.9, 0.5, 0.32] : [1.5, 1.1, 0.5]
