import * as THREE from 'three/webgpu'
import { coastZ, SAND } from '../world/coast.js'
import { Fn, texture, vec2 } from 'three/tsl'

// Mapa de dónde crece la hierba (1) y dónde hay tierra, camino o vía (0).
// Se pinta una vez en una textura a partir de las formas: así puede haber muchos caminos curvos
// sin que el césped cueste más. Los bordes se rompen con ruido.
// Además, a media resolución, a cuántos metros queda lo pisado más cercano (mask.wear): la hierba está a ras junto
// a los caminos y crece al alejarse. Los ríos no cuentan: en la orilla crece alta. Los caminos de carro dejan en
// medio un lomo de hierba corta, entre las dos rodadas.
// Cubre los dos valles: de X0 a X0 + EXTENT_X y ±EXTENT/2, a 21 cm por píxel.
const SIZE = 2048, WIDE = 4096, EXTENT = 430, EXTENT_X = 860, X0 = -215, REACH = 8

function valueNoise(scale, seed)
{
    const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n) }
    return (x, y) =>
    {
        x *= scale; y *= scale
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
    }
}

export function createGrassMask(shapes)
{
    const field = new Float32Array(WIDE * SIZE).fill(1)
    const wobble = valueNoise(0.55, 1), fine = valueNoise(2.6, 2)
    const toPixel = (v) => (v / EXTENT + 0.5) * SIZE
    const toWorld = (i) => ((i + 0.5) / SIZE - 0.5) * EXTENT
    const toPixelX = (v) => (v - X0) / EXTENT_X * WIDE, toWorldX = (i) => X0 + (i + 0.5) / WIDE * EXTENT_X

    const worn = new Float32Array(WIDE * SIZE / 4).fill(1e3), ridge = new Uint8Array(WIDE * SIZE), hard = new Uint8Array(WIDE * SIZE)
    for(const s of shapes)
    {
        const cart = s.type === 'path' && s.strength === 0.96 && s.r >= 1.3, start = s.strength === undefined ? 0.9 : 0 // la vía y los sembrados tienen la linde sin segar
        const soft = s.soft ?? 0.9, strength = s.strength ?? 1, margin = s.r + soft + 1.2
        const circle = s.type === 'circle'
        const x0 = Math.min(circle ? s.x : s.ax, circle ? s.x : s.bx) - margin, x1 = Math.max(circle ? s.x : s.ax, circle ? s.x : s.bx) + margin
        const z0 = Math.min(circle ? s.z : s.az, circle ? s.z : s.bz) - margin, z1 = Math.max(circle ? s.z : s.az, circle ? s.z : s.bz) + margin
        for(let j = Math.max(0, Math.floor(toPixel(z0))); j < Math.min(SIZE, Math.ceil(toPixel(z1))); j++)
        {
            const z = toWorld(j)
            for(let i = Math.max(0, Math.floor(toPixelX(x0))); i < Math.min(WIDE, Math.ceil(toPixelX(x1))); i++)
            {
                const x = toWorldX(i)
                let d
                if(circle) d = Math.hypot(x - s.x, z - s.z) - s.r
                else
                {
                    const bax = s.bx - s.ax, baz = s.bz - s.az, pax = x - s.ax, paz = z - s.az
                    const h = Math.min(1, Math.max(0, (pax * bax + paz * baz) / (bax * bax + baz * baz || 1)))
                    d = Math.hypot(pax - bax * h, paz - baz * h) - s.r
                }
                if(d > soft + 1.1) continue
                const t = Math.min(1, Math.max(0, (d + (wobble(x, z) - 0.5) * 1.1 + (fine(x, z) - 0.5) * 0.45) / soft))
                const value = 1 - strength + strength * t * t * (3 - 2 * t)
                const k = j * WIDE + i
                if(value < field[k]) field[k] = value
                if(!s.river && value < 0.5) { const w = (j >> 1) * (WIDE / 2) + (i >> 1); if(start < worn[w]) worn[w] = start }
                if(cart) { if(d < 0.32 - s.r) ridge[k] = 1 } else if(value < 0.6) hard[k] = 1
            }
        }
    }
    // el lomo entre rodadas, a corros
    for(let j = 0; j < SIZE; j++) for(let i = 0; i < WIDE; i++)
    {
        const k = j * WIDE + i; if(!ridge[k] || hard[k]) continue
        const x = toWorldX(i), z = toWorld(j), v = (wobble(x * 0.7, z * 0.7) * 0.7 + fine(x, z) * 0.45 - 0.22) * 1.15
        if(v > field[k]) field[k] = Math.min(0.62, v)
    }
    // distancia a lo pisado: dos pasadas de chaflán
    {
        const W = WIDE / 2, H = SIZE / 2, a = EXTENT / H, b = a * Math.SQRT2, at = (k, q, c) => { const v = worn[q] + c; if(v < worn[k]) worn[k] = v }
        for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) { const k = j * W + i; if(i) at(k, k - 1, a); if(j) { at(k, k - W, a); if(i) at(k, k - W - 1, b); if(i < W - 1) at(k, k - W + 1, b) } }
        for(let j = H - 1; j >= 0; j--) for(let i = W - 1; i >= 0; i--) { const k = j * W + i; if(i < W - 1) at(k, k + 1, a); if(j < H - 1) { at(k, k + W, a); if(i < W - 1) at(k, k + W + 1, b); if(i) at(k, k + W - 1, b) } }
    }

    // en la arena no crece hierba
    for(let i = 0; i < WIDE; i++)
    {
        const x = toWorldX(i), shore = coastZ(x) - SAND
        for(let j = Math.max(0, Math.floor(toPixel(shore - 5))); j < SIZE; j++)
        {
            const z = toWorld(j), k = j * WIDE + i
            const value = Math.min(1, Math.max(0, (shore - z + (wobble(x, z) - 0.5) * 6 + (fine(x, z) - 0.5) * 2) / 3))
            if(value < field[k]) field[k] = value
        }
    }

    // un solo mapa con los dos datos (r: cubierta, g: distancia): el suelo ya gasta las 16 texturas que admite WebGPU
    const data = new Uint8Array(WIDE * SIZE * 2), W = WIDE / 2, H = SIZE / 2, get = (i, j) => worn[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))]
    for(let j = 0; j < SIZE; j++) for(let i = 0; i < WIDE; i++)
    {
        const k = j * WIDE + i, a = i / 2 - 0.25, b = j / 2 - 0.25, x = Math.floor(a), y = Math.floor(b), u = a - x, v = b - y
        const far = (get(x, y) * (1 - u) + get(x + 1, y) * u) * (1 - v) + (get(x, y + 1) * (1 - u) + get(x + 1, y + 1) * u) * v
        data[k * 2] = Math.round(field[k] * 255); data[k * 2 + 1] = Math.min(255, far / REACH * 255)
    }
    const map = new THREE.DataTexture(data, WIDE, SIZE, THREE.RGFormat)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true

    const at = Fn(([p]) => texture(map, vec2(p.x.sub(X0).div(EXTENT_X), p.y.div(EXTENT).add(0.5))).level(0).rg)
    // un corro de tierra pelada, ya en marcha la partida
    const pela = (x, z, r) => { const m = r + 1.4; for(let j = Math.max(0, Math.floor(toPixel(z - m))); j < Math.min(SIZE, toPixel(z + m)); j++) for(let i = Math.max(0, Math.floor(toPixelX(x - m))); i < Math.min(WIDE, toPixelX(x + m)); i++) { const a = toWorldX(i), b = toWorld(j), d = Math.hypot(a - x, b - z) - r + (wobble(a, b) - 0.5) * 1.1, k = (j * WIDE + i) * 2, v = Math.round(Math.min(1, Math.max(0.05, d / 1.3)) * 255); if(v < data[k]) data[k] = v; data[k + 1] = Math.min(data[k + 1], Math.max(0, d + 0.9) / REACH * 255) } map.needsUpdate = true }
    return Object.assign(p => at(p).x, { wear: p => at(p).y.mul(REACH), pela })
}
