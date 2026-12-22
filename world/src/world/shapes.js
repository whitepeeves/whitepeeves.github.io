import { SPAWN, ZONES } from '../config.js'

// Claros y senderos del mapa. Los usan la máscara del césped, el suelo y la colocación de árboles.
export function buildShapes()
{
    const shapes = []
    shapes.push({ type: 'circle', x: SPAWN.x, z: SPAWN.z, r: 3.6, soft: 1.0 })

    for(const zone of ZONES)
    {
        if(zone.built)
        {
            shapes.push({ type: 'path', ax: SPAWN.x, az: SPAWN.z - 2, bx: zone.x, bz: zone.z + 4.5, r: 1.35, soft: 0.9, strength: 0.97 })
            shapes.push({ type: 'circle', x: zone.x, z: zone.z + 1.5, r: 6.8, soft: 1.1 })
        }
        else
        {
            // Senderos hacia las zonas pendientes: más estrechos y con algo de hierba
            const dx = zone.x - SPAWN.x, dz = zone.z - SPAWN.z
            const len = Math.hypot(dx, dz)
            const ex = zone.x - dx / len * 3, ez = zone.z - dz / len * 3
            shapes.push({ type: 'path', ax: SPAWN.x + dx / len * 3, az: SPAWN.z + dz / len * 3, bx: ex, bz: ez, r: 0.95, soft: 0.8, strength: 0.82 })
            shapes.push({ type: 'circle', x: zone.x, z: zone.z, r: 3.4, soft: 1.0, strength: 0.9 })
        }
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
