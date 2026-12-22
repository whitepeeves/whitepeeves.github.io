import * as THREE from 'three/webgpu'
import { SPAWN, CABIN, HOUSES, HAMLETS, FIELDS, STATION, TRACK_POINTS, HALTS, PENS } from '../config.js'
import { AVENUE, AVENUE_HOUSES, avenueWorld } from './avenue.js'

// Punto a `d` metros por delante de una casa
export const front = (h, d) => [h.x + Math.sin(h.rot) * d, h.z + Math.cos(h.rot) * d]

// Curva suave (Catmull-Rom) por una lista de puntos [x, z]
function spline(points, step = 2.2)
{
    const out = []
    for(let i = 0; i < points.length - 1; i++)
    {
        const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)]
        const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
        for(let k = 0; k < n; k++)
        {
            const t = k / n, t2 = t * t, t3 = t2 * t
            out.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)))
        }
    }
    out.push(points[points.length - 1])
    return out
}

// Camino que une dos puntos con una curva: `bend` metros de desvío lateral en el medio
function winding(a, b, bend)
{
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz)
    const side = (t, k) => [a[0] + dx * t - dz / len * bend * k, a[1] + dz * t + dx / len * bend * k]
    return spline([a, side(0.3, 1), side(0.7, -0.45), b])
}

// El trazado de la vía, muestreado cada metro
export function trackSamples(step = 1)
{
    const curve = new THREE.CatmullRomCurve3(TRACK_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal')
    curve.arcLengthDivisions = 2000
    return curve.getSpacedPoints(Math.round(curve.getLength() / step))
}

// Sitio de cada apeadero: el punto de la vía más cercano, mirando hacia su aldea
export function halts()
{
    const track = trackSamples(1)
    return HALTS.map(h =>
    {
        let i = 0, best = Infinity
        track.forEach((p, k) => { const d = Math.hypot(p.x - h.x, p.z - h.z); if(d < best) { best = d; i = k } })
        const p = track[i], t = track[(i + 1) % (track.length - 1)].clone().sub(track[(i + track.length - 2) % (track.length - 1)]).normalize()
        let nx = -t.z, nz = t.x
        if(nx * (h.x - p.x) + nz * (h.z - p.z) < 0) { nx = -nx; nz = -nz }
        // el pueblo tiene su andén en el centro de la recta
        const x = h.name === 'El Bosque' ? 0 : p.x, z = p.z
        return { name: h.name, hub: h, x, z, nx, nz, yaw: Math.atan2(nx, nz) }
    })
}

// Todos los caminos del pueblo, como polilíneas
export function buildPaths()
{
    const spawn = [SPAWN.x, SPAWN.z]
    const cabin = [CABIN.x, CABIN.z + 5.5]
    const station = [STATION.x, STATION.z]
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
        { points: spline([[-6, 36], [-20, 44], [-22, 62], south]), r: 1.3 },
        { points: spline([south, [-26, 112], [-16, 124], [-20, 134]]), r: 1.2 },
        { points: spline([[8, -122], [-30, -123], [-68, -132], [-102, -126], [-129, -129]]), r: 1.2 },
    )
    for(const h of HOUSES.slice(4))
    {
        const hub = HAMLETS.reduce((a, b) => Math.hypot(a.x - h.x, a.z - h.z) < Math.hypot(b.x - h.x, b.z - h.z) ? a : b)
        paths.push({ points: [[hub.x, hub.z], front(h, 7.6)], r: 1.1 })
    }
    // de cada aldea a su andén
    // carretera a la Calle Mayor, desde la estación, y salida hacia la aldea del este
    paths.push(
        { points: spline([[STATION.x, STATION.z], [8, 56], [14, 70], [27, AVENUE.z]]), r: 1.4 },
        { points: spline([[85, AVENUE.z], [98, 74], [111, 70], east]), r: 1.3 },
    )
    for(const h of halts().slice(1)) paths.push({ points: [[h.hub.x, h.hub.z], [h.x + h.nx * 4.5, h.z + h.nz * 4.5]], r: 1.1 })
    return paths
}

// Claros, caminos y vía. Los usan la máscara del césped, el suelo y la colocación de árboles.
export function buildShapes()
{
    const shapes = []
    shapes.push({ type: 'circle', x: SPAWN.x, z: SPAWN.z, r: 3.6, soft: 1.0 })
    shapes.push({ type: 'circle', x: CABIN.x, z: CABIN.z + 1.5, r: 6.8, soft: 1.1 })
    for(const h of halts()) shapes.push({ type: 'circle', x: h.x + h.nx * 4, z: h.z + h.nz * 4, r: 4.5, soft: 1.2, strength: 0.95 })
    for(const p of PENS) shapes.push({ type: 'path', ax: p.x - p.w / 2 + p.d / 2, az: p.z, bx: p.x + p.w / 2 - p.d / 2, bz: p.z, r: p.d / 2 - 0.5, soft: 2, strength: 0.75 })
    for(const h of HAMLETS) shapes.push({ type: 'circle', x: h.x, z: h.z, r: 8, soft: 2, strength: 0.92 })
    for(const h of HOUSES)
    {
        const [x, z] = front(h, 1.5)
        shapes.push({ type: 'circle', x, z, r: 7.4, soft: 1.4, strength: 0.9 })
    }
    shapes.push({ type: 'circle', x: STATION.x, z: STATION.z, r: 6.5, soft: 1.2, strength: 0.95 })

    shapes.push({ type: 'path', ax: AVENUE.x - 27, az: AVENUE.z, bx: AVENUE.x + 27, bz: AVENUE.z, r: 5.7, soft: 0.6 })
    for(const [x, z] of AVENUE_HOUSES) shapes.push({ type: 'circle', ...avenueWorld(x, z), r: 4.6, soft: 0.8, strength: 0.95 })
    for(const path of buildPaths())
        for(let i = 0; i < path.points.length - 1; i++)
        {
            const [ax, az] = path.points[i], [bx, bz] = path.points[i + 1]
            shapes.push({ type: 'path', ax, az, bx, bz, r: path.r, soft: 0.8, strength: 0.96 })
        }

    const track = trackSamples(4)
    for(let i = 0; i < track.length - 1; i++)
        shapes.push({ type: 'path', ax: track[i].x, az: track[i].z, bx: track[i + 1].x, bz: track[i + 1].z, r: 1.7, soft: 0.8 })
    // sembrados (sin césped)
    for(const f of FIELDS)
        shapes.push({ type: 'path', ax: f.x - f.w / 2 + f.d / 2, az: f.z, bx: f.x + f.w / 2 - f.d / 2, bz: f.z, r: f.d / 2, soft: 1.2 })
    return shapes
}

// Distancia con signo (negativa dentro) a la forma más cercana. Sirve para no plantar nada encima.
export function distanceToShapes(shapes, x, z)
{
    let min = Infinity
    for(const s of shapes)
    {
        let d
        if(s.type === 'circle')
        {
            d = Math.hypot(x - s.x, z - s.z) - s.r
        }
        else
        {
            const bax = s.bx - s.ax, baz = s.bz - s.az
            const pax = x - s.ax, paz = z - s.az
            const h = Math.min(1, Math.max(0, (pax * bax + paz * baz) / (bax * bax + baz * baz)))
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
