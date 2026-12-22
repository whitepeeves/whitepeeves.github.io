// El monte nevado al que se puede subir: su altura, la senda en espiral y por dónde se puede caminar.
import { valueNoise, fbm } from './noise.js'

export const PEAK = { x: -178, z: -178, radius: 70, summit: 12, height: 42, turns: 1.8, start: Math.PI / 4 }
export const PATH_HALF = 2.4

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const profile = (d) => PEAK.height * (0.45 * smooth(0, 1, (PEAK.radius - d) / (PEAK.radius - PEAK.summit)) + 0.55 * clamp01((PEAK.radius - d) / (PEAK.radius - PEAK.summit)))
const rough = valueNoise(91)

// radio de la senda en la fracción s (0 = pie, 1 = cima) y punto correspondiente
export const pathRadius = (s) => PEAK.radius - s * (PEAK.radius - PEAK.summit)
export function pathPoint(s, offset = 0)
{
    const a = PEAK.start + s * PEAK.turns * Math.PI * 2, r = pathRadius(s) + offset
    return { x: PEAK.x + Math.cos(a) * r, z: PEAK.z + Math.sin(a) * r, y: profile(pathRadius(s)) }
}

export const peakDistance = (x, z) => Math.hypot(x - PEAK.x, z - PEAK.z)

// vuelta de la senda más cercana a un punto: distancia radial y radio de la senda allí
export function nearestPath(x, z)
{
    const d = peakDistance(x, z)
    const u = ((Math.atan2(z - PEAK.z, x - PEAK.x) - PEAK.start) / (Math.PI * 2) % 1 + 1) % 1
    let best = null
    for(let k = 0; k < Math.ceil(PEAK.turns); k++)
    {
        const s = (u + k) / PEAK.turns
        if(s > 1) continue
        const r = pathRadius(s), off = Math.abs(d - r)
        if(!best || off < best.off) best = { off, r, d }
    }
    return best
}

export function peakHeight(x, z)
{
    const d = peakDistance(x, z)
    if(d >= PEAK.radius) return 0
    const base = profile(d)
    if(d <= PEAK.summit + 1.5) return base
    const near = nearestPath(x, z)
    const flat = near ? 1 - smooth(PATH_HALF, 13, near.off) : 0
    // peñascos y barrancos lejos de la senda
    const away = (1 - flat) * smooth(PEAK.summit + 1.5, PEAK.summit + 8, d) * clamp01(base / 7)
    const rocks = (fbm(rough, x * 0.075, z * 0.075, 4) - 0.5) * 11 * away
    return Math.max(0, base + rocks + (near ? (profile(near.r) - base) * flat : 0))
}

export function walkable(x, z)
{
    const d = peakDistance(x, z)
    if(d >= PEAK.radius - 2 || d <= PEAK.summit + 1) return true
    const near = nearestPath(x, z)
    return !!near && near.off <= PATH_HALF
}
