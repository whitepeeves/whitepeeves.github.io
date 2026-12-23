// El río: nace en una cascada al pie de los montes del norte, cruza el valle y desemboca en la playa.
// Datos de su cauce: [x, z, media anchura]
import { spline } from './path.js'

export const FALLS = { x: -59, z: -177 }
const POINTS = [
    [-59, -171, 7.6], [-58, -164, 6.0], [-54, -154, 3.9], [-49, -143, 3.7], [-49, -127, 3.6], [-44, -110, 3.6], [-39, -92, 3.9], [-43, -72, 4.2],
    [-47, -50, 4.0], [-55, -30, 3.8], [-63, -10, 3.7], [-65, 10, 3.9], [-62, 30, 4.1], [-59, 48, 4.0], [-56, 68, 4.4], [-52, 88, 4.6],
    [-49, 106, 4.8], [-47, 122, 5.6], [-48, 138, 7.2], [-50, 156, 10], [-51, 176, 14],
]
// Lago Espejo y su arroyo: una cubeta ancha que se estrecha y baja hasta la playa. [x, z, media anchura, fondo]
const LAKE_POINTS = [
    [330, -134, 7, 1.0], [331, -124, 14, 1.6], [332, -108, 23, 2.2], [334, -86, 36, 2.8], [336, -58, 45, 3.1], [340, -28, 44, 3.0], [344, -2, 32, 2.4], [348, 17, 14, 1.4],
    [350, 32, 5.6, 0.95], [352, 54, 4.2, 0.85], [351, 78, 4.2, 0.85], [346, 102, 4.6, 0.8], [342, 124, 5.6, 0.7], [341, 140, 7.2, 0.6], [340, 158, 10, 0.55], [339, 178, 14, 0.55],
]
export const BANK = 2.1
const LEVEL = -0.5
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

function trace(points, start, line)
{
    let length = start
    const out = spline(points, 1.6).map(([x, z, w, depth]) => ({ x, z, w, depth, line }))
    out.forEach((p, i) =>
    {
        const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z)
        p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l
        if(i) length += Math.hypot(p.x - a.x, p.z - a.z)
        p.s = length
        // en la desembocadura el agua sube hasta la del mar y el cauce pierde fondo
        p.level = LEVEL * (1 - smooth(118, 146, p.z)) + 0.02 * smooth(118, 146, p.z)
        p.depth ??= i < 6 ? 1.15 : 0.95 - 0.35 * smooth(120, 150, p.z) + Math.sin(p.s * 0.09) * 0.12
        p.still = smooth(8, 17, p.w) // 1 en el lago: agua quieta
    })
    return out
}
export const RIVER = trace(POINTS, 0, 0)
export const LAKE = trace(LAKE_POINTS, 2000, 1) // la distancia recorrida no se solapa con la del río
export const RIVERS = [RIVER, LAKE]

// Punto del cauce más cercano: distancia al eje y datos interpolados
export function riverAt(x, z, reach = 24)
{
    let best = null, bd = Infinity
    for(const list of RIVERS)
    {
        const wide = list === LAKE ? 46 : 0
        if(x < (wide ? 270 : -100) || x > (wide ? 410 : 0)) continue
        for(let i = 0; i < list.length - 1; i++)
        {
            const a = list[i], b = list[i + 1], span = reach + (wide ? a.w : 0)
            if(Math.abs(a.z - z) > span + 3 || Math.abs(a.x - x) > span + 3) continue
            const dx = b.x - a.x, dz = b.z - a.z
            const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
            const ex = x - a.x - dx * t, ez = z - a.z - dz * t, d2 = ex * ex + ez * ez
            if(d2 < bd && d2 < span * span) { bd = d2; best = { a, b, t, side: Math.sign(ex * -dz + ez * dx) } }
        }
    }
    if(!best) return null
    const { a, b } = best, mix = (k) => a[k] + (b[k] - a[k]) * best.t
    return { d: Math.sqrt(bd), side: best.side, w: mix('w'), level: mix('level'), depth: mix('depth'), still: mix('still'), tx: a.tx, tz: a.tz, s: mix('s'), line: a.line }
}

// Perfil del cauce a distancia d del eje
export function bedProfile(d, r)
{
    if(d >= r.w + BANK) return 0
    if(d <= r.w) return r.level - r.depth * Math.pow(1 - (d / r.w) ** 2, 0.6)
    return r.level * (1 - smooth(0, BANK, d - r.w))
}
export function riverGround(x, z)
{
    const r = riverAt(x, z, 18)
    return r ? bedProfile(r.d, r) : 0
}
// margen libre hasta la orilla (negativo dentro del cauce)
export function riverMargin(x, z)
{
    const r = riverAt(x, z, 30)
    return r ? r.d - r.w - BANK : 99
}

// Contorno de la zanja, para recortar el suelo llano
export function riverOutline(list = RIVER)
{
    const left = [], right = []
    for(let i = 0; i < list.length; i++)
    {
        const p = list[i], o = p.w + BANK
        left.push([p.x - p.tz * o, p.z + p.tx * o]); right.push([p.x + p.tz * o, p.z - p.tx * o])
    }
    // extremo redondeado del nacimiento
    const p = list[0], o = p.w + BANK, cap = []
    for(let k = 1; k < 18; k++)
    {
        const a = k / 18 * Math.PI, nx = p.tz * Math.cos(a) - p.tx * Math.sin(a), nz = -p.tx * Math.cos(a) - p.tz * Math.sin(a)
        cap.push([p.x + nx * o, p.z + nz * o])
    }
    return [...left.reverse(), ...cap.reverse(), ...right]
}
