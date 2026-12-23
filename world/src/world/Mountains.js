import * as THREE from 'three/webgpu'
import { Fn, output, attribute, vec2, vec3, vec4, float, color, mix, smoothstep, texture, positionWorld, positionView, normalWorldGeometry, transformNormalToView, normalize, sin, max, step } from 'three/tsl'
import { day } from './daylight.js'
import { snow } from './snowcover.js'
import { aridNode, snowlineNode } from './wildnodes.js'
import { albedo, normalOf } from './materials.js'
import { floorLayer } from './Snow.js'
import { reach } from './Chunks.js'
import { FALLS } from './river.js'
import { rim } from './bounds.js'
import { GRID, OUTER, height, trail, sample, naturalHeight, aridity } from './wild.js'
import { TUNNELS } from '../config.js'

export const haze = (node, amount = 0.8) => mix(node, day.haze, smoothstep(150, 750, positionView.length()).mul(amount))

// La piel de los montes, el prado y el desierto en un solo material: roca escaneada proyectada por los tres ejes
// (con su relieve), pradera, pinaza, canchales, arenisca a franjas, arena rizada y la tierra de las sendas.
// `land`: x, senda (0..1); y, hondonada o cresta (−1..1).
export function mountainMaterial(noises)
{
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, fog: false }); m.userData.snow = true
    m.outputNode = vec4(mix(output.rgb, snow.air, snow.murk), 1)
    const p = positionWorld, flat = p.xz, noise = noises.perlin, land = attribute('land', 'vec2')
    const dist = positionView.length(), up = normalWorldGeometry.y, wall = smoothstep(0.86, 0.66, up), across = smoothstep(0.35, 0.65, normalWorldGeometry.x.abs())
    // el ruido, por el eje que domina; la piedra y su relieve, mezclando los dos para que no se vea el corte
    const side = mix(p.xy, p.zy, step(0.5, across)), sided = (map, k) => mix(texture(map, p.xy.mul(k)), texture(map, p.zy.mul(k)), across)
    const tri = (k) => mix(texture(noise, flat.mul(k)).r, texture(noise, side.mul(k)).r, wall)
    const big = texture(noise, flat.mul(0.006)).r, mid = tri(0.031), fine = tri(0.14), grain = tri(0.83)
    const arid = aridNode(flat), close = smoothstep(70, 8, dist)
    const rockA = albedo('rock'), sandA = albedo('sand'), grassA = albedo('ground_grass'), pathA = albedo('ground_path'), rockN = normalOf('rock'), sandN = normalOf('sand')
    const nearFalls = smoothstep(46, 26, flat.sub(vec2(FALLS.x, FALLS.z - 6)).length())

    // qué hay en cada punto
    const tall = p.y.add(big.sub(0.5).mul(30)).add(fine.sub(0.5).mul(9))
    const lean = up.add(fine.sub(0.5).mul(0.2)).add(grain.sub(0.5).mul(0.08))
    const cliff = smoothstep(mix(float(0.84), float(0.985), nearFalls), mix(float(0.66), float(0.9), nearFalls), lean).mul(smoothstep(2, 9, tall).max(nearFalls).max(arid))
    const scree = smoothstep(0.93, 0.8, lean).mul(smoothstep(20, 40, tall)).mul(cliff.oneMinus())
    const bare = smoothstep(40, 62, tall.add(land.y.mul(9))).max(cliff)
    const white = smoothstep(snowlineNode(flat), snowlineNode(flat).add(9), tall.add(land.y.mul(-7))).mul(smoothstep(0.56, 0.78, lean)).mul(arid.oneMinus())

    m.colorNode = Fn(() =>
    {
        const stone = (k) => mix(texture(rockA, flat.mul(k)).rgb, sided(rockA, k).rgb, wall)
        const crag = mix(stone(0.021), stone(0.115), smoothstep(160, 30, dist).mul(0.6)).toVar()
        // estratos inclinados en la caliza y franjas de colores en la arenisca
        const blur = dist.div(90).add(2.6).clamp(2.6, 6)
        const dip = p.y.add(p.x.mul(0.16)).add(mid.mul(2.4)), band = texture(noise, vec2(dip.mul(0.05), flat.x.add(flat.y).mul(0.0021))).level(blur).r
        const grey = crag.mul(2.0).mul(mix(color('#6d7176'), color('#a9a69d'), band.mul(0.65).add(mid.mul(0.35)))).mul(fine.mul(0.55).add(0.72))
        const lichen = mix(grey, grey.mul(color('#b9b27c')).mul(1.35), smoothstep(0.55, 0.75, grain.mul(0.5).add(mid.mul(0.5))).mul(0.5))
        const layer = p.y.add(mid.mul(2.6)).add(fine.mul(0.35)), s1 = texture(noise, vec2(layer.mul(0.046), 0.31)).level(blur).r, s2 = sin(layer.mul(2.3).add(sin(layer.mul(0.71)).mul(2))).mul(0.5).add(0.5).mul(smoothstep(260, 60, dist))
        const ochre = mix(mix(color('#74463a'), color('#ab7557'), smoothstep(0.3, 0.6, s1)), color('#ccab8a'), smoothstep(0.6, 0.85, s1.add(s2.mul(0.07))))
        const red = ochre.mul(crag.g.mul(1.75).add(0.42)).mul(s2.mul(0.13).add(0.9)).mul(fine.mul(0.35).add(0.8))
        // pradera de monte y pinaza bajo los árboles
        const g1 = texture(grassA, flat.mul(0.31)).rgb, g2 = texture(grassA, flat.mul(0.047)).rgb, turf = mix(g2, g1, close.mul(0.6)).toVar()
        const tone = mix(color('#4d7a2a'), color('#8aa53c'), mid.mul(0.7).add(big.mul(0.3)))
        const meadow = mix(tone.mul(turf.g.mul(1.7).add(0.42)), turf.mul(1.15), close.mul(0.75))
        const woods = mix(color('#2f4c25'), color('#55612f'), fine).mul(turf.g.mul(1.1).add(0.5))
        const soil = mix(texture(pathA, flat.mul(0.34)).rgb, texture(pathA, flat.mul(0.083)).rgb, 0.45).toVar()
        const green = mix(meadow, woods, smoothstep(3, 14, tall).mul(smoothstep(0.35, 0.6, mid)).mul(0.8))
        // arena: rizos del viento de cerca, manchas de grava y costra rojiza en las vaguadas
        const sandTex = mix(texture(sandA, flat.mul(0.29)).rgb, texture(sandA, flat.mul(0.061)).rgb, 0.45)
        const dune = sandTex.mul(mix(color('#d3b594'), color('#eedcc0'), mid.mul(0.6).add(land.y.mul(0.35)).add(0.2))).mul(1.06)
        const crust = mix(dune, soil.mul(color('#d9a07a')).mul(1.4), smoothstep(0.56, 0.72, big.mul(0.4).add(mid.mul(0.6))).mul(0.65))
        const gravel = soil.mul(color('#c9c4bb')).mul(crag.g.mul(1.1).add(0.6))
        const low = mix(mix(green, gravel, scree), crust, arid), high = mix(lichen, red, arid)
        const edge = land.x.add(grain.sub(0.5).mul(0.55)).add(fine.sub(0.5).mul(0.3)), track = soil.mul(mix(color('#e6dccb'), color('#e9c6a2'), arid)).mul(mix(float(1.12), float(1.4), arid))
        const body = mix(mix(low, high, bare), track, smoothstep(0.34, 0.66, edge))
        // las hondonadas, más oscuras y húmedas; las aristas, gastadas
        return haze(mix(body.mul(land.y.mul(0.3).add(0.98).clamp(0.62, 1.2)), color('#eef0f3'), white))
    })()

    m.normalNode = Fn(() =>
    {
        const a = texture(rockN, flat.mul(0.115)).xy.mul(2).sub(1), b = sided(rockN, 0.115).xy.mul(2).sub(1), c = sided(rockN, 0.031).xy.mul(2).sub(1)
        const s = texture(sandN, flat.mul(0.29)).xy.mul(2).sub(1)
        const rocky = max(bare, scree.mul(0.7)), fade = smoothstep(240, 25, dist)
        const w = b.mul(0.8).add(c.mul(0.9)), n1 = vec3(w.x.mul(across.oneMinus()), w.y, w.x.mul(across)).mul(wall), n2 = vec3(a.x, 0, a.y.negate()).mul(wall.oneMinus()).mul(0.9)
        // rizos: ondas cruzadas al viento
        const phase = flat.x.mul(5.6).add(flat.y.mul(1.7)).add(mid.mul(26)).add(fine.mul(5)), rip = sin(phase).mul(smoothstep(34, 6, dist)).mul(arid).mul(bare.oneMinus()).mul(land.x.oneMinus()).mul(0.17)
        const soft = vec3(s.x, 0, s.y.negate()).mul(mix(float(0.5), float(0.8), arid)).mul(rocky.oneMinus())
        return transformNormalToView(normalize(normalWorldGeometry.add(n1.add(n2).mul(rocky).mul(1.15).add(soft).add(vec3(rip, 0, rip.mul(0.3))).mul(fade).mul(white.mul(0.8).oneMinus()))))
    })()
    m.roughnessNode = mix(float(0.96), float(0.8), cliff)
    m.emissiveNode = day.haze.mul(smoothstep(200, 700, dist).mul(0.16))
    return m
}

// La malla: teselas finas (2 m) cerca de la cámara y bastas (8 m) a lo lejos, con faldones que tapan las juntas.
const TILE = 40
export class Mountains
{
    constructor({ scene, material })
    {
        this.tiles = []
        const { x0, z0, cell, w, h } = GRID
        // cavidad: cuánto queda un punto por debajo (+) o por encima de lo que lo rodea
        const hollow = (i, j) => { const c = (a, b) => height[Math.min(h - 1, Math.max(0, b)) * w + Math.min(w - 1, Math.max(0, a))], y = c(i, j); let s = 0; for(const [r, k] of [[2, 0.55], [6, 0.45]]) s += ((c(i - r, j) + c(i + r, j) + c(i, j - r) + c(i, j + r)) / 4 - y) / r * k; return Math.max(-1, Math.min(1, -s * 0.9)) }
        const valley = (x, z) => z > -330 && rim(x, z) < -14
        const cut = (x, z) => TUNNELS.some(t => Math.abs(x - t.x) < 7 && ((z < t.z0 + 2.5 && z > t.z0 - 0.5) || (z > t.z1 - 2.5 && z < t.z1 + 0.5)))
        const build = (i0, j0, k) =>
        {
            const n = TILE / k, pos = [], nor = [], land = [], index = []
            const put = (i, j, drop = 0) =>
            {
                const a = Math.min(w - 1, i), b = Math.min(h - 1, j), x = x0 + a * cell, z = z0 + b * cell, y = height[b * w + a], e = k > 1 ? 2 : 1
                const g = (p, q) => height[Math.min(h - 1, Math.max(0, q)) * w + Math.min(w - 1, Math.max(0, p))]
                const nx = (g(a - e, b) - g(a + e, b)) / (2 * e * cell), nz = (g(a, b - e) - g(a, b + e)) / (2 * e * cell), l = Math.hypot(nx, 1, nz)
                pos.push(x, (z > -330 && y < 0.06 ? -0.5 : y - (z > -330 ? 0.04 : 0)) - drop, z); nor.push(nx / l, 1 / l, nz / l); land.push(trail[b * w + a], hollow(a, b))
            }
            for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) put(i0 + i * k, j0 + j * k)
            const row = n + 1
            for(let j = 0; j < n; j++) for(let i = 0; i < n; i++)
            {
                if(i0 + (i + 1) * k > w - 1 || j0 + (j + 1) * k > h - 1) continue
                const x = x0 + (i0 + (i + 0.5) * k) * cell, z = z0 + (j0 + (j + 0.5) * k) * cell; if(valley(x, z) || (k === 1 && cut(x, z))) continue
                const a = j * row + i, b = a + 1, c = a + row, d = c + 1; index.push(a, c, b, b, c, d)
            }
            if(!index.length) return null
            // faldón
            for(const [at, flip] of [[q => [q, 0], 1], [q => [q, n], 0], [q => [0, q], 0], [q => [n, q], 1]])
            {
                const base = pos.length / 3
                for(let q = 0; q <= n; q++) { const [i, j] = at(q); put(i0 + i * k, j0 + j * k, k > 1 ? 5 : 1.6) }
                for(let q = 0; q < n; q++) { const [i, j] = at(q), [i2, j2] = at(q + 1), a = j * row + i, b = j2 * row + i2, c = base + q, d = c + 1; const x = x0 + (i0 + i * k) * cell, z = z0 + (j0 + j * k) * cell; if(valley(x, z)) continue; flip ? index.push(a, b, c, b, d, c) : index.push(a, c, b, b, c, d) }
            }
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('land', new THREE.Float32BufferAttribute(land, 2)); g.setIndex(index); g.computeBoundingSphere()
            const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.userData.managed = true; mesh.matrixAutoUpdate = false; scene.add(mesh); return mesh
        }
        for(let j = 0; j < h - 1; j += TILE) for(let i = 0; i < w - 1; i += TILE)
        {
            const fine = build(i, j, 1); if(!fine) continue
            const coarse = build(i, j, 4), x = x0 + (i + TILE / 2) * cell, z = z0 + (j + TILE / 2) * cell
            floorLayer(fine)
            this.tiles.push({ fine, coarse, x, z, mouth: TUNNELS.some(t => Math.abs(t.x - x) < 48 && (Math.abs(t.z0 - z) < 46 || Math.abs(t.z1 - z) < 46)) })
        }
        this.outskirts(scene, material)
        this.update({ x: 0, z: 0 })
    }

    // lo de más allá de la rejilla, donde no se llega: mallas de 10 m
    outskirts(scene, material)
    {
        const S = 10, { x0, z0, cell, w, h } = GRID, X1 = x0 + (w - 1) * cell, Z1 = z0 + (h - 1) * cell
        const W = Math.round((OUTER.x1 - OUTER.x0) / S), H = Math.round((OUTER.z1 - OUTER.z0) / S), pos = [], land = [], index = []
        for(let j = 0; j <= H; j++) for(let i = 0; i <= W; i++)
        {
            const x = OUTER.x0 + i * S, z = OUTER.z0 + j * S, inside = x > x0 + 6 && x < X1 - 6 && z > z0 + 6 && z < Z1 - 6
            const y = inside ? -30 : sample(x, z); pos.push(x, y < 0.1 ? -2 : y - 0.25, z); land.push(0, 0)
        }
        for(let j = 0; j < H; j++) for(let i = 0; i < W; i++)
        {
            const x = OUTER.x0 + i * S, z = OUTER.z0 + j * S; if(x > x0 + 4 && x + S < X1 - 4 && z > z0 + 4 && z + S < Z1 - 4) continue
            const a = j * (W + 1) + i, b = a + 1, c = a + W + 1; index.push(a, c, b, b, c, c + 1)
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('land', new THREE.Float32BufferAttribute(land, 2)); g.setIndex(index); g.computeVertexNormals()
        const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.userData.managed = true; scene.add(mesh)
    }

    update(eye)
    {
        const far = 110 + 110 * reach.near
        for(const t of this.tiles)
        {
            const d = Math.max(0, Math.hypot(eye.x - t.x, eye.z - t.z) - 56), fine = d < far + (t.near ? 8 : 0) || (t.mouth && d < 420)
            if(fine !== t.near) { t.near = fine; t.fine.visible = fine; if(t.coarse) t.coarse.visible = !fine }
            const cast = reach.shadows && d < 60; if(cast !== t.fine.castShadow) t.fine.castShadow = cast
        }
    }
}
