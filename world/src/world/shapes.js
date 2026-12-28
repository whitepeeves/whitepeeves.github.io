import { TRAZA } from './gran.js'
import * as THREE from 'three/webgpu'
import { SPAWN, CABIN, HOUSES, HAMLETS, FIELDS, STATION, LINES, PENS, CASTLE, LAKE_JETTY, SOLARES, PATIO_TALLERES } from '../config.js'
import { spline } from './path.js'
import { RIVERS } from './river.js'
import { AVENUE, AVENUE_HOUSES, avenueWorld } from './avenue.js'

// Punto a `d` metros por delante de una casa
export const front = (h, d) => [h.x + Math.sin(h.rot) * d, h.z + Math.cos(h.rot) * d]

// Camino que une dos puntos con una curva: `bend` metros de desvío lateral en el medio
function winding(a, b, bend)
{
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
    const side = (t, k) => [a[0] + dx * t - dz / len * bend * k, a[1] + dz * t + dx / len * bend * k]
    return spline([a, side(0.3, 1), side(0.7, -0.45), b])
}

// El trazado de cada línea, muestreado cada `step` metros (circuito cerrado: el último punto repite el primero)
const sampled = new Map()
export function lineSamples(k, step = 1)
{
    const key = k + ':' + step
    if(!sampled.has(key))
    {
        const curve = new THREE.CatmullRomCurve3(LINES[k].points.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
        curve.arcLengthDivisions = 8000; sampled.set(key, curve.getSpacedPoints(Math.round(curve.getLength() / step)))
    }
    return sampled.get(key)
}
// todas las líneas seguidas, para quien solo necesita saber por dónde hay vía
export const trackSamples = (step = 1) => globalThis.__ISLA ? TRAZA.filter((_, i) => i % Math.max(1, Math.round(step)) === 0) : LINES.flatMap((_, k) => lineSamples(k, step))

// Sitio de cada parada: el punto de su línea más cercano, mirando hacia su aldea
let stopping = null
export function halts()
{
    return stopping ??= LINES.flatMap((line, k) =>
    {
        const track = lineSamples(k, 1), n = track.length - 1
        return line.halts.map(h =>
        {
            let i = 0, best = Infinity
            track.forEach((p, q) => { const d = Math.hypot(p.x - h.x, p.z - h.z); if(d < best) { best = d; i = q } })
            const p = track[i], t = track[(i + 1) % n].clone().sub(track[(i + n - 1) % n]).normalize()
            let nx = -t.z, nz = t.x
            if(nx * (h.x - p.x) + nz * (h.z - p.z) < 0) { nx = -nx; nz = -nz }
            // el pueblo tiene su andén en el centro de la recta
            const x = h.main ? STATION.x : p.x, z = p.z
            return { name: h.name, line: k, main: !!h.main, city: !!h.city, own: h.main || h.city, path: h.path !== false, hub: h, x, z, nx, nz, yaw: Math.atan2(nx, nz) }
        })
    })
}

// Todos los caminos del pueblo, como polilíneas
export function buildPaths()
{
    const spawn = [SPAWN.x, SPAWN.z]
    const cabin = [CABIN.x, CABIN.z + 5.5]
    const station = [STATION.x, STATION.z - 12.4]        // la plaza, al pie de la escalinata
    const [timber, brick, mill, stone] = HOUSES.slice(0, 4).map(h => front(h, 7.6))
    const paths = [
        { points: winding(spawn, cabin, 0.6), r: 1.35 },
        { points: winding(spawn, station, -2.5), r: 1.35 },
        ...[timber, brick, mill, stone].map((p, i) => ({ points: winding(spawn, p, i % 2 ? -3 : 3), r: 1.15 })),
        // la vuelta al pueblo
        { points: winding([CABIN.x + 6, CABIN.z + 3], timber, -3), r: 0.9 },
        { points: winding(timber, brick, -7), r: 0.9 },
        { points: winding(brick, station, -3), r: 0.9 },
        { points: winding(station, mill, -3), r: 0.9 },
        { points: winding(mill, stone, -7), r: 0.9 },
        { points: winding(stone, [CABIN.x - 6, CABIN.z + 3], -3), r: 0.9 },
    ]
    // carreteras a las aldeas de fuera (cruzan la vía por pasos a nivel)
    const [west, east, north, south] = HAMLETS.map(h => [h.x, h.z])
    paths.push(
        { points: spline([stone, [-52, -6], [-78, 4], [-102, 32], west]), r: 1.3 },
        { points: spline([timber, [56, -30], [88, -28], [122, -10], [134, 26], east]), r: 1.3 },
        { points: spline([[CABIN.x + 6, CABIN.z], [14, -52], [2, -84], north]), r: 1.3 },
        { points: spline([[25.5, 56], [16, 66], [0, 70.5], [-13, 77], south]), r: 1.3 },
        { points: spline([south, [-26, 112], [-16, 124], [-20, 134]]), r: 1.2 },
        { points: [[-18.5, 123], [6, 121]], r: 1.1 }, // al apeadero de la playa
    )
    for(const h of HOUSES.slice(4))
    {
        const hub = HAMLETS.reduce((a, b) => Math.hypot(a.x - h.x, a.z - h.z) < Math.hypot(b.x - h.x, b.z - h.z) ? a : b)
        paths.push({ points: [[hub.x, hub.z], front(h, 7.6)], r: 1.1 })
    }
    // de cada aldea a su andén
    // carretera a la Calle Mayor, desde la estación, y salida hacia la aldea del este
    paths.push(
        { points: spline([station, [STATION.x + 16, 28], [12, 28.5], [21, 34], [26, 42], [26, 55], [24.5, 65], [27, AVENUE.z]]), r: 1.4 },
        { points: spline([[85, AVENUE.z], [98, 74], [111, 70], east]), r: 1.3 },
    )
    // Valle del Lago: la carretera sigue desde la aldea del este, pasa entre los campos y rodea el lago por el sur
    const [villa, bodega, mills] = HAMLETS.slice(4).map(h => [h.x, h.z])
    paths.push(
        { points: spline([east, [146, 78], [176, 80], [208, 74], [238, 68], [251, 60], [254, 42], [257, 22], villa]), r: 1.4 },
        { points: spline([[238, 68], [262, 74], [296, 74], [330, 71], [352, 70], [378, 69], [404, 66], [421, 58], [426, 42], [427, 24], bodega]), r: 1.4 },
        // de Los Molinos a la boca de la Cañada, camino del desierto
        { points: spline([[414, -74], [400, -85], [385, -97], [374, -112], [357, -140], [342, -168], [337, -190]]), r: 1.3 },
        { points: spline([villa, [259, -14], [251, -32], [CASTLE.x, CASTLE.z + CASTLE.d / 2 + 3], [CASTLE.x, CASTLE.z + 4]]), r: 1.2 },
        { points: spline([bodega, [422, -26], [412, -52], [414, -74], mills]), r: 1.2 },
        { points: spline([villa, [284, 3], [LAKE_JETTY.x - 6, LAKE_JETTY.z], [LAKE_JETTY.x + 1, LAKE_JETTY.z]]), r: 1.1 },
    )
    paths.push({ points: spline([[-78, 4], [-87, -4], [-95, -15], [PATIO_TALLERES.x, PATIO_TALLERES.z]]), r: 1.3 }) // a Los Talleres
    for(const h of halts()) if(!h.own && h.path) paths.push({ points: [[h.hub.x, h.hub.z], [h.x + h.nx * 4.5, h.z + h.nz * 4.5]], r: 1.1 })
    return paths
}

// Claros, caminos y vía. Los usan la máscara del césped, el suelo y la colocación de árboles.
export function buildShapes(sendas = [])
{
    const shapes = []
    shapes.push({ type: 'circle', x: SPAWN.x, z: SPAWN.z, r: 3.6, soft: 1.0 })
    shapes.push({ type: 'circle', x: CABIN.x, z: CABIN.z + 1.5, r: 6.8, soft: 1.1 })
    for(const h of halts()) if(!h.city) shapes.push({ type: 'circle', x: h.x + h.nx * 4, z: h.z + h.nz * 4, r: 4.5, soft: 1.2, strength: 0.95 })
    for(const p of PENS) shapes.push({ type: 'path', ax: p.x - p.w / 2 + p.d / 2, az: p.z, bx: p.x + p.w / 2 - p.d / 2, bz: p.z, r: p.d / 2 - 0.5, soft: 2, strength: 0.75 })
    for(const s of SOLARES) shapes.push({ type: 'circle', x: s.x, z: s.z, r: 6.4, soft: 1.6, strength: 0.94 }) // solares pelados
    for(const h of HAMLETS) shapes.push({ type: 'circle', x: h.x, z: h.z, r: 8, soft: 2, strength: 0.92 })
    for(const h of HOUSES)
    {
        const [x, z] = front(h, 1.5)
        shapes.push({ type: 'circle', x, z, r: 7.4, soft: 1.4, strength: 0.9 })
    }
    // la estación: plaza, edificio, los dos andenes y las vías
    if(!globalThis.__ISLA) for(const [x0, x1, z, r] of [[-23, 23, -10.5, 3.2], [-15, 15, -4, 6.5], [-29, 31, 4, 4.5], [-31, 33, 11.7, 5], [-29, 31, 18.4, 3.8]]) shapes.push({ type: 'path', ax: STATION.x + x0, az: STATION.z + z, bx: STATION.x + x1, bz: STATION.z + z, r, soft: 0.8 })
    if(!globalThis.__ISLA) shapes.push({ type: 'circle', x: STATION.x + 25, z: STATION.z - 6.2, r: 3.4, soft: 0.8 }) // depósito de agua

    shapes.push({ type: 'path', ax: AVENUE.x - 27, az: AVENUE.z, bx: AVENUE.x + 27, bz: AVENUE.z, r: 5.7, soft: 0.6 })
    for(const [x, z] of AVENUE_HOUSES) shapes.push({ type: 'circle', ...avenueWorld(x, z), r: 4.6, soft: 0.8, strength: 0.95 })
    for(const path of buildPaths())
        for(let i = 0; i < path.points.length - 1; i++)
        {
            const [ax, az] = path.points[i], [bx, bz] = path.points[i + 1]
            shapes.push({ type: 'path', ax, az, bx, bz, r: path.r, soft: 0.8, strength: 0.96 })
        }
    // las sendas de la isla, en lo que les toca del valle: el suelo de allí no las trae pintadas
    for(const t of sendas) for(let i = 0; i < t.points.length - 1; i++) { const [ax, az] = t.points[i], [bx, bz] = t.points[i + 1]; shapes.push({ type: 'path', ax, az, bx, bz, r: t.r, soft: 0.8, strength: 0.96 }) }

    shapes.push({ type: 'path', ax: CASTLE.x - 5, az: CASTLE.z, bx: CASTLE.x + 5, bz: CASTLE.z, r: 11, soft: 3, strength: 0.7 })
    // cauce del río y sus orillas, y el lago
    for(const RIVER of RIVERS) for(let i = 0; i < RIVER.length - 2; i += 2)
        shapes.push({ type: 'path', ax: RIVER[i].x, az: RIVER[i].z, bx: RIVER[i + 2].x, bz: RIVER[i + 2].z, r: RIVER[i].w + 0.75, soft: 0.9, river: true })
    if(!globalThis.__ISLA) for(let k = 0; k < LINES.length; k++) { const track = lineSamples(k, 4); for(let i = 0; i < track.length - 1; i++) shapes.push({ type: 'path', ax: track[i].x, az: track[i].z, bx: track[i + 1].x, bz: track[i + 1].z, r: 2.3, soft: 0.6 }) }
    // sembrados (sin césped)
    for(const f of FIELDS) if(f.crop !== 'orchard')
        shapes.push({ type: 'path', ax: f.x - f.w / 2 + f.d / 2, az: f.z, bx: f.x + f.w / 2 - f.d / 2, bz: f.z, r: f.d / 2, soft: 1.2 })
    return shapes
}

// Distancia con signo (negativa dentro) a la forma más cercana; de FAR metros en adelante devuelve FAR.
// Sirve para no plantar nada encima. Las formas se reparten en una rejilla: solo se miran las de alrededor.
const FAR = 9, CELL = 16, grids = new WeakMap()
function gridOf(shapes)
{
    if(grids.has(shapes)) return grids.get(shapes)
    const grid = new Map()
    for(const s of shapes)
    {
        const m = s.r + FAR, x0 = Math.min(s.x ?? s.ax, s.x ?? s.bx) - m, x1 = Math.max(s.x ?? s.ax, s.x ?? s.bx) + m, z0 = Math.min(s.z ?? s.az, s.z ?? s.bz) - m, z1 = Math.max(s.z ?? s.az, s.z ?? s.bz) + m
        for(let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for(let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) { const k = i * 4096 + j; if(!grid.has(k)) grid.set(k, []); grid.get(k).push(s) }
    }
    grids.set(shapes, grid)
    return grid
}
export function distanceToShapes(shapes, x, z)
{
    let min = FAR
    for(const s of gridOf(shapes).get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? [])
    {
        let d
        if(s.type === 'circle') d = Math.hypot(x - s.x, z - s.z) - s.r
        else
        {
            const bax = s.bx - s.ax, baz = s.bz - s.az
            const pax = x - s.ax, paz = z - s.az
            const h = Math.min(1, Math.max(0, (pax * bax + paz * baz) / (bax * bax + baz * baz || 1)))
            d = Math.hypot(pax - bax * h, paz - baz * h) - s.r
        }
        if(d < min) min = d
    }
    return min
}

export function mulberry32(seed)
{
    let a = seed >>> 0
    return function()
    {
        a |= 0; a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

// Reparte los elementos en cuatro cuadrantes: cada uno es una malla aparte y la cámara descarta las que no ve.
export function sectors(items)
{
    const out = [[], [], [], []]
    for(const it of items) out[(it.x > 0 ? 1 : 0) + (it.z > 0 ? 2 : 0)].push(it)
    return out.filter(list => list.length)
}
