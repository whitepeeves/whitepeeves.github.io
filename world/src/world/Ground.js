import * as THREE from 'three/webgpu'
import { Fn, vec2, vec3, float, mix, smoothstep, texture, positionWorld, positionView, normalWorldGeometry, color, transformNormalToView, normalize, sin, attribute } from 'three/tsl'
import { albedo, normalOf } from './materials.js'
import { floorLayer } from './Snow.js'
import { SAND, coastZ } from './coast.js'
import { esTierra } from './zanja.js'
import { border } from './bounds.js'
import { prairie, CANOPY } from '../engine/Grass.js'
import { RIVERS, BANK, bedProfile, riverOutline } from './river.js'

// El suelo: pradera, caminos, playa y el cauce del río, con texturas escaneadas a dos escalas para que no se repitan.
export class Ground
{
    constructor({ scene, noises, mask })
    {
        const grassA = albedo('ground_grass'), leafA = albedo('ground_leaf'), pathA = albedo('ground_path'), gravelA = albedo('ground_gravel')
        const sandA = albedo('sand'), pebbleA = albedo('pebbles')
        const perlin = noises.perlin
        const p = positionWorld.xz
        const two = (map, a, b, k) => mix(texture(map, p.mul(a)).rgb, texture(map, p.mul(b).add(0.37)).rgb, k)

        const material = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
        const big = texture(perlin, p.mul(0.09)).r, patch = texture(perlin, p.mul(0.021)).r
        const coast = float(152).add(sin(p.x.mul(0.035)).mul(6)).add(sin(p.x.mul(0.11).add(1)).mul(2.5))
        const inland = coast.sub(p.y)
        // cuánto hay de cauce: 0 en el llano, 1 bajo el agua
        const below = positionWorld.y.negate()
        const wet = smoothstep(0.12, 0.5, below)

        const g = mask(p)
        const { dry: arid, meadow: height, grown, warp } = prairie(perlin, mask, p)
        // junto a lo pisado la hierba clarea y asoma la tierra
        const isGrass = smoothstep(0.22, 0.72, g.add(big.sub(0.5).mul(0.5))).mul(mix(smoothstep(0.62, 0.3, warp).mul(0.45).add(0.55), float(1), smoothstep(0, 0.45, grown)))
        const beach = smoothstep(float(SAND + 1.5), float(SAND - 3), inland.add(big.sub(0.5).mul(7)))
        material.colorNode = Fn(() =>
        {
            // tierra de los caminos con corros de grava, y hierba baja bajo las briznas
            const gravel = smoothstep(0.5, 0.72, texture(perlin, p.mul(0.17)).r)
            const dirt = mix(two(pathA, 0.34, 0.083, big.mul(0.5)), two(gravelA, 0.29, 0.071, float(0.35)), gravel.mul(0.75)).mul(float(0.9).add(big.mul(0.28)))
            const leafy = two(leafA, 0.27, 0.061, float(0.4)), turf = mix(two(grassA, 0.31, 0.047, float(0.4)), leafy, smoothstep(0.35, 0.65, patch).mul(0.6))
            // de cerca, el pie de la hierba: césped bajo donde se pisa y sombra con hojarasca bajo las matas;
            // de lejos, el color del prado, moteado como si se vieran las matas
            const far = smoothstep(16, 52, positionView.z.negate()), tall = smoothstep(0.1, 0.5, height.mul(grown))
            // a la textura se le suma un grano fino: de cerca, briznas y tierra; tono más pardo cuanto más se pisa
            const grain = texture(grassA, p.mul(1.13)).g.mul(1.7).add(0.42), speck = texture(perlin, p.mul(1.7)).r
            const low = turf.mul(grain).mul(mix(mix(color('#d3d8a2'), color('#c6dc92'), grown), color('#f2e3b0'), arid)).mul(speck.mul(0.45).add(1.12)), under = mix(turf, leafy, 0.45).mul(mix(color('#7d7f52'), color('#9c8a58'), arid))
            const tufts = texture(perlin, p.mul(0.63)).r.mul(0.5).add(texture(perlin, p.mul(0.19).add(0.6)).r.mul(0.5)).sub(0.5).mul(0.7).add(1)
            const canopy = mix(color(CANOPY[0]), color(CANOPY[1]), arid).mul(mix(float(1.12), tufts, tall.mul(0.7).add(0.3))).mul(turf.g.mul(0.9).add(0.78))
            const meadow = mix(mix(low, under, tall.mul(0.85)), canopy, far)
            const soil = mix(dirt, meadow, isGrass)
            // arena, mojada y más oscura junto al agua, con rizos del viento
            const ripple = sin(p.y.mul(2.6).add(big.mul(14)).add(p.x.mul(0.15))).mul(0.03)
            const dry = two(sandA, 0.31, 0.07, float(0.45)).mul(float(1).add(ripple)).mul(patch.mul(0.2).add(0.92))
            const sand = mix(dry.mul(color('#8f8168')), dry, smoothstep(1.2, 4.5, inland.add(big.sub(0.5).mul(3))))
            const land = mix(soil, sand, beach)
            // orilla del río: barro húmedo y cantos rodados
            const mud = two(pathA, 0.5, 0.12, big).mul(color('#8d8478'))
            const stones = two(pebbleA, 0.42, 0.19, float(0.25))
            const bed = mix(mud, stones, smoothstep(0.3, 0.55, below.add(big.sub(0.5).mul(0.35))))
            return mix(land, mix(bed, sand.mul(0.8), beach), smoothstep(0.03, 0.22, below.add(big.sub(0.5).mul(0.12))))
                .mul(float(1).sub(wet.mul(0.42)))
        })()
        material.roughnessNode = mix(float(0.97), float(0.35), wet)
        const nPath = normalOf('ground_path'), nGrass = normalOf('ground_grass'), nSand = normalOf('sand'), nPebble = normalOf('pebbles')
        material.normalNode = Fn(() =>
        {
            const land = mix(mix(texture(nPath, p.mul(0.34)).rgb, texture(nGrass, p.mul(0.31)).rgb, isGrass), texture(nSand, p.mul(0.31)).rgb, beach)
            const n = mix(land, texture(nPebble, p.mul(0.42)).rgb, smoothstep(0.15, 0.45, below)).mul(2).sub(1)
            // la UV va en metros sobre el plano XZ; el eje V de la textura mira hacia -Z
            return transformNormalToView(normalize(vec3(n.x, 0, n.y.negate()).mul(1.15).add(normalWorldGeometry)))
        })()
        material.userData.snow = 'ground'
        this.material = esTierra(material)

        // llano de los dos valles, con la zanja del río recortada: acaba bajo los montes y en la orilla; lo demás es de Mountains.js
        const CX = 150, CZ = -10, rim = []
        for(let i = 0; i < 900; i++)
        {
            const a = -i / 900 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 560; for(let k = 0; k < 22; k++) { const m = (lo + hi) / 2, x = CX + c * m, z = CZ + s * m; if(border(x, z) < 22 && z < coastZ(x) + 1.5) lo = m; else hi = m }
            rim.push(new THREE.Vector2(CX + c * lo, -(CZ + s * lo)))
        }
        const shape = new THREE.Shape(rim)
        for(const list of RIVERS) shape.holes.push(new THREE.Path(riverOutline(list).map(([x, z]) => new THREE.Vector2(x, -Math.min(z, coastZ(x) + 0.8)))))
        const plain = new THREE.ShapeGeometry(shape)
        plain.rotateX(-Math.PI / 2)
        const ground = new THREE.Mesh(plain, material)
        ground.receiveShadow = true; floorLayer(ground)
        scene.add(ground)

        // el cauce (y la cubeta del lago): una malla a lo largo del agua con su perfil
        for(const RIVER of RIVERS)
        {
        const across = []
        const half = RIVER[0].line ? 26 : 14; for(let k = -half; k <= half; k++) across.push(k / half)
        const position = [], index = []
        const row = (x, z, tx, tz, r, sides = across) => { for(const u of sides) { const a = Math.sign(u) * Math.pow(Math.abs(u), 0.85), d = Math.abs(a) * (r.w + BANK); position.push(x - tz * a * (r.w + BANK), bedProfile(d, r), z + tx * a * (r.w + BANK)) } }
        // abanico del nacimiento
        const first = RIVER[0]
        for(let k = 10; k > 0; k--)
        {
            const back = k / 10 * (first.w + BANK), half = Math.sqrt(Math.max(0, (first.w + BANK) ** 2 - back ** 2))
            for(const u of across) { const lx = u * half; position.push(first.x - first.tz * lx - first.tx * back, bedProfile(Math.hypot(lx, back), first), first.z + first.tx * lx - first.tz * back) }
        }
        for(const r of RIVER) row(r.x, r.z, r.tx, r.tz, r)
        const n = across.length, rows = position.length / 3 / n
        for(let j = 0; j < rows - 1; j++) for(let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; index.push(a, b, a + 1, a + 1, b, b + 1) }
        const bed = new THREE.BufferGeometry()
        bed.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        bed.setIndex(index); bed.computeVertexNormals()
        if(bed.attributes.normal.getY(5 * n + 3) < 0) { bed.setIndex(index.reverse()); bed.computeVertexNormals() }
        const channel = new THREE.Mesh(bed, material)
        channel.receiveShadow = true; floorLayer(channel)
        scene.add(channel)
        }
    }
}
