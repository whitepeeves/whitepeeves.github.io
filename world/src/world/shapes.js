import { SPAWN, CABIN, HOUSES, STATION, TRACK_RADIUS } from '../config.js'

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

// Todos los caminos del pueblo, como polilíneas
export function buildPaths()
{
    const spawn = [SPAWN.x, SPAWN.z]
    const cabin = [CABIN.x, CABIN.z + 5.5]
    const station = [STATION.x, STATION.z]
    const [timber, brick, mill, stone] = HOUSES.map(h => front(h, 7.6))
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
    return paths
}

// Claros, caminos y vía. Los usan la máscara del césped, el suelo y la colocación de árboles.
export function buildShapes()
{
    const shapes = []
    shapes.push({ type: 'circle', x: SPAWN.x, z: SPAWN.z, r: 3.6, soft: 1.0 })
    shapes.push({ type: 'circle', x: CABIN.x, z: CABIN.z + 1.5, r: 6.8, soft: 1.1 })
    for(const h of HOUSES)
    {
        const [x, z] = front(h, 1.5)
        shapes.push({ type: 'circle', x, z, r: 7.4, soft: 1.4, strength: 0.9 })
    }
    shapes.push({ type: 'circle', x: STATION.x, z: STATION.z, r: 6.5, soft: 1.2, strength: 0.95 })

    for(const path of buildPaths())
        for(let i = 0; i < path.points.length - 1; i++)
        {
            const [ax, az] = path.points[i], [bx, bz] = path.points[i + 1]
            shapes.push({ type: 'path', ax, az, bx, bz, r: path.r, soft: 0.8, strength: 0.96 })
        }

    const n = 110
    for(let i = 0; i < n; i++)
    {
        const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2
        shapes.push({ type: 'path', ax: Math.cos(a) * TRACK_RADIUS, az: Math.sin(a) * TRACK_RADIUS, bx: Math.cos(b) * TRACK_RADIUS, bz: Math.sin(b) * TRACK_RADIUS, r: 1.7, soft: 0.8 })
    }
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
