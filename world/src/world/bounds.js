import { WORLD_RADIUS, EAST } from '../config.js'

// Contorno de lo transitable: el valle de siempre (un círculo) unido al Valle del Lago (una cápsula hacia el este).
// Negativo dentro, positivo en los montes.
export function border(x, z)
{
    const a = Math.hypot(x, z) - WORLD_RADIUS
    const t = Math.min(1, Math.max(0, (x - EAST.x0) / (EAST.x1 - EAST.x0))), b = Math.hypot(x - EAST.x0 - (EAST.x1 - EAST.x0) * t, z - EAST.z) - EAST.r
    // unión suave: la garganta entre los dos valles no hace pico
    const k = 70, h = Math.max(k - Math.abs(a - b), 0) / k
    return Math.min(a, b) - h * h * k * 0.25
}

// 0 mirando al mar, 1 donde hay montaña
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const land = (x, z) => { const t = Math.min(1, Math.max(0, x / EAST.x1)); return step(0.82, 1.12, Math.abs(Math.atan2(x - t * EAST.x1, z - t * EAST.z))) }

// caja que lo contiene todo
export const BOX = { x0: -WORLD_RADIUS, x1: EAST.x1 + EAST.r, z0: -WORLD_RADIUS, z1: 165 }
