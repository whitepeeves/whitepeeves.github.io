import { esTierra } from './zanja.js'
import * as THREE from 'three/webgpu'
import { Fn, output, attribute, vec2, vec3, vec4, float, color, mix, smoothstep, texture, positionWorld, positionView, normalWorldGeometry, transformNormalToView, normalize, sin, max, step, time } from 'three/tsl'
import { day } from './daylight.js'
import { air } from './Aire.js'
import { snow } from './snowcover.js'
import { aridNode, snowlineNode, coldNode, ashNode, autumnNode, goldenNode, marshNode, redwoodNode } from './wildnodes.js'
import { albedo, normalOf } from './materials.js'
import { floorLayer } from './Snow.js'
import { reach } from './Chunks.js'
import { FALLS } from './river.js'
import { CANOPY } from '../engine/Grass.js'
import { border } from './bounds.js'
import { coastZ } from './coast.js'
import { GRID, height, shore, fresh, river, VOLCANO } from './wild.js'
import { real, ways } from './ways.js'
import { TUNNELS } from '../config.js'
import { MINAS, hueco } from './bocaminas.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'


// La piel de los montes, el prado y el desierto en un solo material: roca escaneada proyectada por los tres ejes
// (con su relieve), pradera, pinaza, canchales, arenisca a franjas, arena rizada y la tierra de las sendas.
// `land`: x, senda (0..1); y, hondonada o cresta (−1..1); z, arena de playa.
export function mountainMaterial(noises)
{
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, fog: false }); m.userData.snow = 'relief'
    m.outputNode = vec4(mix(air(output.rgb), snow.air, snow.murk), 1)
    const p = positionWorld, flat = p.xz, noise = noises.perlin, land = attribute('land', 'vec4'), way = attribute('way', 'vec4'), scarp = attribute('scarp', 'float')
    // metros hasta el centro de la senda, y cuánto de senda hay (ver ways.js)
    // en la isla enorme el borde serpentea un poco, y por el centro van las roderas de los carros con su lomo de hierba
    const ISLA = !!globalThis.__ISLA, vaga = ISLA ? texture(noise, flat.mul(0.021)).r.sub(0.5).mul(1.9).add(texture(noise, flat.mul(0.11)).r.sub(0.5).mul(1.3)) : float(0), eje = way.xy.length(), stray = max(eje.add(vaga.mul(smoothstep(0.5, 1.6, eje))), way.z), path = smoothstep(way.w.mul(0.45).add(1.25), 0, stray.sub(way.w.mul(0.55))).max(land.x)
    const dist = positionView.length(), up = normalWorldGeometry.y, wall = smoothstep(0.86, 0.66, up), across = smoothstep(0.35, 0.65, normalWorldGeometry.x.abs())
    // el ruido, por el eje que domina; la piedra y su relieve, mezclando los dos para que no se vea el corte
    const side = mix(p.xy, p.zy, step(0.5, across)), sided = (map, k) => mix(texture(map, p.xy.mul(k)), texture(map, p.zy.mul(k)), across)
    const tri = (k) => mix(texture(noise, flat.mul(k)).r, sided(noise, k).r, wall), quick = (k) => mix(texture(noise, flat.mul(k)).r, texture(noise, side.mul(k)).r, wall) // `quick` cambia de eje de golpe: solo para el grano fino
    const big = texture(noise, flat.mul(0.006)).r, mid = tri(0.031), fine = mix(float(0.5), tri(0.14).mul(0.55).add(tri(0.0573).mul(0.45)), smoothstep(620, 200, dist)), grain = mix(float(0.5), quick(0.83), smoothstep(110, 30, dist)) // de lejos se repetirían
    const arid = aridNode(flat), cold = coldNode(flat), ash = ashNode(flat), rust = autumnNode(flat), gold = goldenNode(flat), bog = marshNode(flat), needles = redwoodNode(flat), close = smoothstep(70, 8, dist)
    const rockA = albedo('rock'), sandA = albedo('sand'), grassA = albedo('ground_grass'), pathA = albedo('ground_path'), rockN = normalOf('rock'), sandN = normalOf('sand')
    const nearFalls = smoothstep(46, 26, flat.sub(vec2(FALLS.x, FALLS.z - 6)).length())

    // roderas: dos surcos a la anchura de un carro, más hondos a tramos
    const surco = eje.sub(0.8).add(texture(noise, flat.mul(0.067)).r.sub(0.5).mul(0.34)).add(grain.sub(0.5).mul(0.16)), rodera = ISLA ? smoothstep(0.3, 0.07, surco.abs()).mul(texture(noise, flat.mul(0.043)).r.mul(1.5).add(0.05).clamp(0.25, 1)).mul(smoothstep(75, 22, dist)).mul(step(way.z, 1.2)) : float(0)
    const lomo = ISLA ? smoothstep(0.52, 0.2, eje).mul(smoothstep(0.42, 0.6, texture(noise, flat.mul(0.09)).r.mul(0.6).add(grain.mul(0.4)))).mul(step(way.z, 1.2)) : float(0)

    // qué hay en cada punto
    const tall = p.y.add(big.sub(0.5).mul(30)).add(fine.sub(0.5).mul(9))
    const lean = up.add(fine.sub(0.5).mul(0.2)).add(grain.sub(0.5).mul(0.08))
    const cliff = smoothstep(mix(float(0.84), float(0.985), nearFalls), mix(float(0.66), float(0.9), nearFalls), lean).mul(smoothstep(2, 9, tall).max(nearFalls).max(arid).max(smoothstep(0.76, 0.56, up))).mul(smoothstep(-1.2, 0.4, p.y))
        // el canto de las mesetas es roca viva: el borde sale de un mapa suavizado, no de los triángulos
        .max(smoothstep(0.24, 0.5, scarp.add(fine.sub(0.5).mul(0.3)).add(grain.sub(0.5).mul(0.12))).mul(arid)).clamp(0, 1)
    const scree = smoothstep(0.93, 0.8, lean).mul(smoothstep(38, 66, tall)).mul(cliff.oneMinus())
    const bare = smoothstep(mix(float(66), float(34), ash), mix(float(98), float(62), ash), tall.add(land.y.mul(14))).max(cliff)
    const white = smoothstep(snowlineNode(flat), snowlineNode(flat).add(9), tall.add(land.y.mul(-7))).mul(smoothstep(0.54, 0.76, up.add(mid.sub(0.5).mul(0.2)).add(big.sub(0.5).mul(0.14)).add(grain.sub(0.5).mul(0.05)))).mul(arid.oneMinus()).mul(ash.oneMinus()).mul(smoothstep(-0.5, -0.15, p.y)).mul(land.z.mul(0.8).oneMinus()).toVar()

    m.colorNode = Fn(() =>
    {
        const stone = (k) => mix(texture(rockA, flat.mul(k)).rgb, sided(rockA, k).rgb, wall)
        const crag = mix(stone(0.021), stone(0.115), smoothstep(160, 30, dist).mul(0.6)).toVar()
        // de cerca, el grano de la piedra a su tamaño
        crag.mulAssign(mix(float(1), stone(0.47).g.div(0.2148).mul(0.75).add(0.25).clamp(0.35, 1.9), smoothstep(46, 9, dist)))
        // estratos inclinados en la caliza y franjas de colores en la arenisca
        const blur = dist.div(90).add(2.6).clamp(2.6, 6)
        const dip = p.y.add(p.x.mul(0.16)).add(mid.mul(2.4)), band = texture(noise, vec2(dip.mul(0.05), flat.x.add(flat.y).mul(0.0021))).level(blur).r
        const grey = crag.mul(2.0).mul(mix(color('#6d7176'), color('#a9a69d'), band.mul(0.65).add(mid.mul(0.35)))).mul(fine.mul(0.55).add(0.72)).toVar()
        // canales que bajan por la pared y repisas con el canto claro y la sombra debajo: la roca deja de ser lisa
        const run = flat.x.add(flat.y.mul(0.83)), flute = texture(noise, vec2(run.mul(0.047).add(fine.mul(0.06)), p.y.mul(0.0045))).level(blur.sub(1.6)).r, ledge = texture(noise, vec2(run.mul(0.004), p.y.add(mid.mul(7)).mul(0.052))).level(blur.sub(1.6)).r
        const relief = mix(float(1), float(0.6), smoothstep(0.47, 0.3, flute)).mul(mix(float(1), float(1.22), smoothstep(0.55, 0.72, flute))).mul(mix(float(1), float(0.68), smoothstep(0.46, 0.34, ledge))).mul(mix(float(1), float(1.18), smoothstep(0.58, 0.7, ledge)))
        grey.mulAssign(mix(float(1), relief, wall.mul(0.85).add(0.15)))
        const lichen = mix(grey, grey.mul(color('#b9b27c')).mul(1.35), smoothstep(0.55, 0.75, grain.mul(0.5).add(mid.mul(0.5))).mul(0.5))
        // `bent` no depende de hacia dónde mira la pared: las franjas dan la vuelta a la roca
        const bent = texture(noise, flat.mul(0.031)).r, layer = p.y.add(bent.mul(2.6)).add(fine.mul(0.35)), s1 = texture(noise, vec2(layer.mul(0.046), 0.31)).level(blur).r, s2 = sin(layer.mul(2.3).add(sin(layer.mul(0.71)).mul(2))).mul(0.5).add(0.5).mul(smoothstep(260, 60, dist))
        const ochre = mix(mix(color('#74463a'), color('#ab7557'), smoothstep(0.3, 0.6, s1)), color('#ccab8a'), smoothstep(0.6, 0.85, s1.add(s2.mul(0.07))))
        const red = ochre.mul(crag.g.mul(1.75).add(0.42)).mul(s2.mul(0.13).add(0.9)).mul(fine.mul(0.35).add(0.8))
        // pradera de monte y pinaza bajo los árboles
        // de cerca, briznas a su tamaño; la misma textura ampliada solo pone manchas (sin nitidez: se verían briznas gigantes)
        const g1 = texture(grassA, flat.mul(0.31)).rgb, g2 = texture(grassA, flat.mul(0.047)).level(4.2).rgb, turf = mix(g2, g1, smoothstep(120, 14, dist).mul(0.72)).toVar()
        const tone = mix(color('#4d7a2a'), color('#8aa53c'), mid.mul(0.7).add(big.mul(0.3)))
        const meadow = mix(tone.mul(turf.g.mul(1.7).add(0.42)), turf.mul(1.15), close.mul(0.75))
        const woods = mix(color('#2f4c25'), color('#55612f'), fine).mul(turf.g.mul(1.1).add(0.5))
        const soil = mix(texture(pathA, flat.mul(0.34)).rgb, texture(pathA, flat.mul(0.083)).rgb, 0.45).toVar()
        // el prado se vuelve ocre y rojizo en el bosque de otoño, y pajizo entre los olivos
        const fallen = turf.g.mul(1.7).add(0.4).mul(mix(color('#8a4a1e'), color('#c08a3a'), fine.mul(0.6).add(grain.mul(0.4)))), straw = turf.g.mul(1.5).add(0.45).mul(mix(color('#a89650'), color('#d2bb74'), mid))
        const green0 = mix(mix(mix(meadow, woods, smoothstep(6, 26, tall).mul(smoothstep(0.35, 0.6, mid)).mul(0.8)), fallen, rust.mul(smoothstep(0.28, 0.6, mid.mul(0.6).add(fine.mul(0.4))).mul(0.6).add(0.3)).mul(smoothstep(70, 34, tall))), straw, gold.mul(smoothstep(0.3, 0.62, big.mul(0.5).add(mid.mul(0.5))).mul(0.55).add(0.25)))
        // la ciénaga: barro oscuro y verdín entre las matas; bajo las secuoyas, un manto rojizo de agujas
        const mire = mix(soil.mul(color('#5d5a3e')).mul(1.05), turf.g.mul(1.5).add(0.35).mul(color('#56652c')), smoothstep(0.4, 0.62, mid.mul(0.6).add(fine.mul(0.4)))), duff = turf.g.mul(1.4).add(0.4).mul(mix(color('#6b4028'), color('#9a6a40'), fine.mul(0.6).add(grain.mul(0.4))))
        const green = mix(mix(green0, mire, bog.mul(smoothstep(6, 2, tall).mul(0.35).add(0.5))), duff, needles.mul(smoothstep(0.3, 0.55, mid.mul(0.5).add(big.mul(0.5))).mul(0.55).add(0.25)).mul(smoothstep(70, 40, tall)))
        // arena: rizos del viento de cerca, manchas de grava y costra rojiza en las vaguadas
        const sandTex = mix(texture(sandA, flat.mul(0.29)).rgb, texture(sandA, flat.mul(0.061)).rgb, 0.45)
        const dune = sandTex.mul(mix(color('#d3b594'), color('#eedcc0'), mid.mul(0.6).add(land.y.mul(0.35)).add(0.2))).mul(1.06)
        const crust = mix(dune, soil.mul(color('#d9a07a')).mul(1.4), smoothstep(0.56, 0.72, big.mul(0.4).add(mid.mul(0.6))).mul(0.65))
        const gravel = soil.mul(color('#c9c4bb')).mul(crag.g.mul(1.1).add(0.6))
        // ceniza y lava: escoria negra, con vetas rojizas de hierro
        const cinder = crag.g.mul(0.62).add(0.12).mul(mix(color('#4b4644'), color('#6d4a3c'), smoothstep(0.5, 0.74, mid.mul(0.5).add(big.mul(0.5))))), basalt = crag.mul(1.5).mul(mix(color('#3a3a3f'), color('#6a4438'), smoothstep(0.52, 0.8, band)))
        // donde hay briznas: a sus pies el suelo va en sombra y de lejos toma el color del prado, para que no se note dónde acaban
        const dried = max(max(gold, rust.mul(0.6)), arid), sward = mix(color(CANOPY[0]), color(CANOPY[1]), dried).mul(turf.g.mul(1.1).add(0.55)).mul(mix(float(0.78), float(1.08), smoothstep(16, 52, dist)))
        const grassy = mix(green, sward, land.w.mul(0.75).mul(smoothstep(170, 90, dist).mul(0.6).add(0.4)))
        const low = mix(mix(mix(grassy, gravel, scree), crust, arid), mix(cinder, green, smoothstep(22, 6, tall).mul(smoothstep(0.3, 0.7, mid.mul(0.6).add(fine.mul(0.4)))).mul(0.6)), ash), high = mix(mix(lichen, red, arid), basalt, ash)
        // la senda: el centro, apelmazado y claro; las orillas, más oscuras, con la tierra metiéndose entre lo de al lado
        const crumbs = soil.g.mul(2.4).sub(0.5).clamp(-0.5, 0.5).mul(smoothstep(60, 10, dist)), edge = path.add(grain.sub(0.5).mul(0.34)).add(fine.sub(0.5).mul(0.22)).add(crumbs.mul(0.22))
        const packed = mix(float(0.84), float(1.1), smoothstep(0.5, 0.98, path.add(grain.sub(0.5).mul(0.25)))), grit = mix(color('#e6dccb'), color('#e9c6a2'), arid)
        const track0 = mix(soil.mul(mix(grit, color('#c9b48a'), gold.mul(0.6))).mul(mix(float(1.12), float(1.4), arid)), crag.g.mul(0.75).add(0.1).mul(color('#8d8079')), ash).mul(packed)
        // cantos sueltos a los lados, surcos oscuros con el canto levantado y claro, y hierba pisada en el lomo
        const cantos = smoothstep(0.6, 0.78, crag.g.mul(1.3).add(grain.mul(0.5)).sub(0.12)).mul(smoothstep(0.4, 1.1, eje)).mul(smoothstep(60, 16, dist)).mul(0.55), canto = ISLA ? smoothstep(0.34, 0.2, surco.abs()).mul(rodera.oneMinus()).mul(smoothstep(60, 18, dist)) : float(0)
        const track = ISLA ? mix(mix(track0.mul(mix(float(0.9), float(1.12), mid)), gravel.mul(1.15), cantos).mul(vec3(0.3, 0.33, 0.37).mul(rodera).oneMinus()).mul(canto.mul(0.12).add(1)), mix(green, sward, 0.5).mul(0.9), lomo.mul(0.72).mul(ash.oneMinus())) : track0
        // playa y fondo del mar: arena clara, mojada junto al agua; negra al pie del volcán
        const wet = smoothstep(0.55, 0.05, p.y.add(fine.sub(0.5).mul(0.3))), beach = sandTex.mul(mix(color('#fff3dc'), color('#6b6260'), ash)).mul(wet.mul(0.42).oneMinus())
        const shoreline = smoothstep(0.3, 0.62, land.z.add(fine.sub(0.5).mul(0.35))).max(smoothstep(-0.05, -0.3, p.y).mul(arid.oneMinus())).mul(cliff.oneMinus()).mul(bog.mul(0.92).oneMinus())
        const body = mix(mix(mix(low, high, bare), beach, shoreline), track, smoothstep(0.38, 0.62, edge).mul(mix(float(0.94), float(0.8), shoreline)))
        // las hondonadas, más oscuras y húmedas; las aristas, gastadas
        return (mix(body.mul(land.y.mul(0.3).add(0.98).clamp(0.62, 1.2)), color('#d3dae3').mul(fine.mul(0.16).add(grain.mul(0.1)).add(0.86)), white))
    })()

    m.normalNode = Fn(() =>
    {
        const a = texture(rockN, flat.mul(0.115)).xy.mul(2).sub(1), b = sided(rockN, 0.115).xy.mul(2).sub(1), c = sided(rockN, 0.031).xy.mul(2).sub(1).add(sided(rockN, 0.47).xy.mul(2).sub(1).mul(smoothstep(46, 9, dist).mul(0.8)))
        const s = texture(sandN, flat.mul(0.29)).xy.mul(2).sub(1)
        const fuera = way.xy.div(max(eje, 0.05)).negate(), borde = surco.div(0.17).clamp(-1, 1).negate().mul(smoothstep(0.42, 0.1, surco.abs())).mul(rodera.max(0.15)).mul(smoothstep(75, 22, dist)).mul(step(way.z, 1.2)).mul(ISLA ? 0.62 : 0)
        const rocky = max(bare, scree.mul(0.7)), fade = smoothstep(240, 25, dist)
        const w = b.mul(0.8).add(c.mul(0.9)), n1 = vec3(w.x.mul(across.oneMinus()), w.y, w.x.mul(across)).mul(wall), n2 = vec3(a.x, 0, a.y.negate()).mul(wall.oneMinus()).mul(mix(float(0.9), float(0.35), arid))
        // rizos: ondas cruzadas al viento
        const phase = flat.x.mul(5.6).add(flat.y.mul(1.7)).add(mid.mul(26)).add(fine.mul(5)), rip = sin(phase).mul(smoothstep(34, 6, dist)).mul(arid).mul(bare.oneMinus()).mul(path.oneMinus()).mul(0.17)
        const soft = vec3(s.x, 0, s.y.negate()).mul(mix(float(0.5), float(0.8), arid)).mul(rocky.oneMinus())
        return transformNormalToView(normalize(normalWorldGeometry.add(n1.add(n2).mul(rocky).mul(1.15).add(soft).add(vec3(rip, 0, rip.mul(0.3)))
            .add(vec3(fuera.x, 0, fuera.y).mul(borde)).mul(fade).mul(white.mul(0.8).oneMinus()))))
    })()
    m.roughnessNode = mix(float(0.96), float(0.8), cliff).sub(rodera.mul(0.16))
    // la lava del cráter: costra negra que se abre en grietas encendidas
    const pit = smoothstep(VOLCANO.crater - 5, VOLCANO.crater - 15, flat.sub(vec2(VOLCANO.x, VOLCANO.z)).length()), creep = flat.add(vec2(time.mul(0.05), time.mul(-0.035)))
    const crack = smoothstep(0.075, 0.0, texture(noise, creep.mul(0.055)).r.sub(0.5).abs()).add(smoothstep(0.05, 0.0, texture(noise, creep.mul(0.16)).r.sub(0.5).abs()).mul(0.6))
    m.emissiveNode = (mix(color('#d42a05'), color('#ffb53a'), crack.clamp(0, 1)).mul(crack.mul(2.6).add(0.1)).mul(pit))
    return m
}

// La malla: teselas de 2 m junto a la cámara, de 4 a media distancia y de 8 a lo lejos, con faldones que tapan las juntas.
// Las gruesas están siempre; las otras se construyen al acercarse y se tiran las que hace más que no se ven.
// dónde hay cortado, ensanchado un par de metros y suavizado (0..255)
function scarps()
{
    const { w, h, cell } = GRID, N = w * h, a = new Uint8Array(N), b = new Uint8Array(N)
    for(let j = 1; j < h - 1; j++) for(let i = 1; i < w - 1; i++) { const k = j * w + i, s = Math.hypot(height[k + 1] - height[k - 1], height[k + w] - height[k - w]) / (2 * cell); a[k] = Math.min(255, Math.max(0, (s - 0.6) * 320)) }
    // ensancha y suaviza por filas y luego por columnas
    const run = (from, to, d, wide) => { if(wide) for(let k = d; k < N - d; k++) { const x = from[k - d], y = from[k], z = from[k + d]; to[k] = x > y ? (x > z ? x : z) : (y > z ? y : z) } else for(let k = d; k < N - d; k++) to[k] = (from[k - d] + from[k] * 2 + from[k + d]) >> 2 }
    run(a, b, 1, true); run(b, a, w, true); for(let q = 0; q < 2; q++) { run(a, b, 1, false); run(b, a, w, false) }
    return a
}
const TILE = 40, LEVELS = [1, 2, 4]
export class Mountains
{
    constructor({ scene, material, cover })
    {
        this.cover = cover; this.scarp = scarps()
        this.scene = scene; this.material = esTierra(material); this.tiles = []; this.made = 0; this.clock = 0
        const { x0, z0, cell, w, h } = GRID
        for(let j = 0; j < h - 1; j += TILE) for(let i = 0; i < w - 1; i += TILE)
        {
            const x = x0 + (i + TILE / 2) * cell, z = z0 + (j + TILE / 2) * cell, t = { i, j, x, z, meshes: [], used: [0, 0, 0], mouth: TUNNELS.some(q => Math.abs(q.x - x) < 48 && (Math.abs(q.z0 - z) < 46 || Math.abs(q.z1 - z) < 46)) || MINAS.some(q => Math.abs(q.x - x) < 48 && Math.abs(q.z - z) < 48) }
            t.meshes[2] = this.build(t, 4); if(t.meshes[2]) this.tiles.push(t)
        }
        // lo lejano, en paños de 4×4 teselas: un solo dibujo mientras ninguna de las suyas esté cerca
        const sheets = new Map(); for(const t of this.tiles) { const key = Math.floor(t.i / TILE / 4) + ',' + Math.floor(t.j / TILE / 4); if(!sheets.has(key)) sheets.set(key, []); sheets.get(key).push(t) }
        this.sheets = [...sheets.values()].map(tiles => { const mesh = new THREE.Mesh(mergeGeometries(tiles.map(t => t.meshes[2].geometry)), material); mesh.geometry.computeBoundingSphere(); mesh.receiveShadow = true; mesh.userData.managed = true; mesh.matrixAutoUpdate = false; mesh.visible = false; scene.add(mesh); return { mesh, tiles } })
    }

    build(t, k)
    {
        const { x0, z0, cell, w, h } = GRID, n = TILE / k, row = n + 1, count = row * row + row * 4, pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), land = new Float32Array(count * 4), way = new Float32Array(count * 4), scarp = new Float32Array(count), index = [], { way: paths, rest } = ways(), slack = cell * k * 0.72
        const g = (p, q) => height[Math.min(h - 1, Math.max(0, q)) * w + Math.min(w - 1, Math.max(0, p))]
        const ring = (a, b, r) => (g(a - r, b) + g(a + r, b) + g(a, b - r) + g(a, b + r)) / 4
        const home = (x, z) => border(x, z) < -14 && z < coastZ(x) - 1, e = k > 2 ? 2 : 1
        let v = 0
        const put = (i, j, drop) =>
        {
            const a = Math.min(w - 1, i), b = Math.min(h - 1, j), x = x0 + a * cell, z = z0 + b * cell, y = g(a, b), under = border(x, z) < 22 && z < coastZ(x) + 1.5
            const nx = (g(a - e, b) - g(a + e, b)) / (2 * e * cell), nz = (g(a, b - e) - g(a, b + e)) / (2 * e * cell), l = Math.hypot(nx, 1, nz), o = v * 3, q = v * 4
            pos[o] = x; pos[o + 1] = (under ? y < 0.06 ? -0.5 : y - 0.04 : y) - drop; pos[o + 2] = z; nor[o] = nx / l; nor[o + 1] = 1 / l; nor[o + 2] = nz / l
            // senda, hondonada (+) o cresta (−), y arena de playa
            { const s = (b * w + a) * 4; way[q] = real(paths[s]); way[q + 1] = real(paths[s + 1]); way[q + 2] = Math.max(0, real(paths[s + 2]) - slack); way[q + 3] = real(paths[s + 3]) }
            scarp[v] = this.scarp[b * w + a] / 255
            land[q] = rest[b * w + a] / 255; land[q + 3] = this.cover[b * w + a] / 255; land[q + 1] = Math.max(-1, Math.min(1, ((ring(a, b, 2) - y) / 2 * 0.55 + (ring(a, b, 6) - y) / 6 * 0.45) * -0.9)); land[q + 2] = y > 3.4 ? 0 : Math.min(1, Math.max(0, (26 - shore(x, z) - (fresh(x, z) ? river(x, z) * 19 : 0)) / 12)) * Math.min(1, Math.max(0, (3.4 - y) / 1.6)); v++
        }
        for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) put(t.i + i * k, t.j + j * k, 0)
        const cut = (x, z) => k === 1 && t.mouth && TUNNELS.find(q => Math.abs(x - q.x) < 7 && ((z < q.z0 + 2.5 && z > q.z0 - 0.5) || (z > q.z1 - 2.5 && z < q.z1 + 0.5)))
        const at = (i, j) => [x0 + (t.i + i * k) * cell, z0 + (t.j + j * k) * cell]
        // sobre las bocas no se quita la ladera (dejaba ver el cielo): sus celdas se levantan hasta la cornisa de la portada
        // y se meten detrás de la fachada
        const lifted = (q, mouth) =>
        {
            const x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], front = mouth.z0 + 2.5 > z && z > mouth.z0 - 3
            const top = Math.abs(x - mouth.x) > 5.2 ? 6.9 : 8.5
            raised.push(x, Math.max(y, top), front ? Math.min(z, mouth.z0 + 0.9) : Math.max(z, mouth.z1 - 0.9))
            raisedNor.push(nor[q * 3], nor[q * 3 + 1], nor[q * 3 + 2]); raisedLand.push(land[q * 4], land[q * 4 + 1], land[q * 4 + 2], 0); raisedWay.push(8, 0, 8, 1); raisedScarp.push(scarp[q])
            return count + raised.length / 3 - 1
        }
        const raised = [], raisedNor = [], raisedLand = [], raisedWay = [], raisedScarp = []
        for(let j = 0; j < n; j++) for(let i = 0; i < n; i++)
        {
            const [x, z] = at(i + 0.5, j + 0.5); if(home(x, z) || (k === 1 && t.mouth && hueco(x, z))) continue
            let a = j * row + i, b = a + 1, c = a + row, d = c + 1
            const mouth = cut(x, z)
            if(mouth)
            {
                const old = [a, b, c, d]; [a, b, c, d] = old.map(q => lifted(q, mouth))
                // cierra las rendijas con las celdas vecinas, que se quedan a su altura
                for(const [p, q, up, uq, side] of [[old[0], old[2], a, c, -1], [old[1], old[3], b, d, 1]]) if(!cut(x + side * cell, z)) index.push(p, q, up, q, uq, up, p, up, q, q, up, uq)
            }
            index.push(a, c, b, b, c, d)
        }
        if(!index.length) return null
        for(const [side, flip] of [[q => [q, 0], 1], [q => [q, n], 0], [q => [0, q], 0], [q => [n, q], 1]])
        {
            const base = v; for(let q = 0; q <= n; q++) { const [i, j] = side(q); put(t.i + i * k, t.j + j * k, [0, 1.6, 3, 0, 6][k]) }
            for(let q = 0; q < n; q++) { const [i, j] = side(q), [i2, j2] = side(q + 1), [x, z] = at(i, j); if(home(x, z)) continue; const a = j * row + i, b = j2 * row + i2, c = base + q; flip ? index.push(a, b, c, b, c + 1, c) : index.push(a, c, b, b, c, c + 1) }
        }
        const join = (a, b) => { if(!b.length) return a; const out = new Float32Array(a.length + b.length); out.set(a); out.set(b, a.length); return out }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(join(pos, raised), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(join(nor, raisedNor), 3)); geo.setAttribute('land', new THREE.BufferAttribute(join(land, raisedLand), 4)); geo.setAttribute('way', new THREE.BufferAttribute(join(way, raisedWay), 4)); geo.setAttribute('scarp', new THREE.BufferAttribute(join(scarp, raisedScarp), 1)); geo.setIndex(index); geo.computeBoundingSphere()
        const mesh = new THREE.Mesh(geo, this.material); mesh.receiveShadow = true; mesh.userData.managed = true; mesh.matrixAutoUpdate = false; mesh.visible = false; if(k === 1) floorLayer(mesh); this.scene.add(mesh); return mesh
    }

    // `all` construye de una vez lo que haga falta (al cargar o al teletransportarse)
    update(eye, all = false)
    {
        const near = 110 + 110 * reach.near, mid = near * 2.7; this.clock++
        if(!this.last || Math.hypot(eye.x - this.last.x, eye.z - this.last.z) > 60) all = true
        this.last = { x: eye.x, z: eye.z }; let budget = all ? 1e3 : 1, extra = 0
        for(const t of this.tiles)
        {
            const d = Math.max(0, Math.hypot(eye.x - t.x, eye.z - t.z) - 56), want = d < near + (t.level === 0 ? 8 : 0) || (t.mouth && d < 420) ? 0 : d < mid + (t.level === 1 ? 12 : 0) ? 1 : 2
            let level = want; if(!t.meshes[level]) { if(budget > 0) { t.meshes[level] = this.build(t, LEVELS[level]); budget-- } else level = t.level ?? 2 }
            if(level !== t.level) { for(let q = 0; q < 3; q++) if(t.meshes[q]) t.meshes[q].visible = q === level; t.level = level }
            t.used[level] = this.clock; const fine = t.meshes[0], cast = level === 0 && reach.shadows && d < 60; if(fine && cast !== fine.castShadow) fine.castShadow = cast
            for(let q = 0; q < 2; q++) if(t.meshes[q]) { extra++; if(q !== level && this.clock - t.used[q] > 2400) { this.scene.remove(t.meshes[q]); t.meshes[q].geometry.dispose(); t.meshes[q] = null } }
        }
        for(const s of this.sheets) { const whole = s.tiles.every(t => t.level === 2); if(whole !== s.whole) { s.whole = whole; s.mesh.visible = whole; for(const t of s.tiles) t.meshes[2].visible = !whole && t.level === 2 } else if(!whole) for(const t of s.tiles) t.meshes[2].visible = t.level === 2 }
        this.made = extra
    }
}
