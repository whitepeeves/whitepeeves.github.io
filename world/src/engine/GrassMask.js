import * as THREE from 'three/webgpu'
import { coastZ, SAND } from '../world/coast.js'
import { Fn, texture } from 'three/tsl'

// Mapa de dónde crece la hierba (1) y dónde hay tierra, camino o vía (0).
// Se pinta una vez en una textura a partir de las formas: así puede haber muchos caminos curvos
// sin que el césped cueste más. Los bordes se rompen con ruido.
const SIZE = 2048, EXTENT = 430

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
    const field = new Float32Array(SIZE * SIZE).fill(1)
    const wobble = valueNoise(0.55, 1), fine = valueNoise(2.6, 2)
    const toPixel = (v) => (v / EXTENT + 0.5) * SIZE
    const toWorld = (i) => ((i + 0.5) / SIZE - 0.5) * EXTENT

    for(const s of shapes)
    {
        const soft = s.soft ?? 0.9, strength = s.strength ?? 1, margin = s.r + soft + 1.2
        const circle = s.type === 'circle'
        const x0 = Math.min(circle ? s.x : s.ax, circle ? s.x : s.bx) - margin, x1 = Math.max(circle ? s.x : s.ax, circle ? s.x : s.bx) + margin
        const z0 = Math.min(circle ? s.z : s.az, circle ? s.z : s.bz) - margin, z1 = Math.max(circle ? s.z : s.az, circle ? s.z : s.bz) + margin
        for(let j = Math.max(0, Math.floor(toPixel(z0))); j < Math.min(SIZE, Math.ceil(toPixel(z1))); j++)
        {
            const z = toWorld(j)
            for(let i = Math.max(0, Math.floor(toPixel(x0))); i < Math.min(SIZE, Math.ceil(toPixel(x1))); i++)
            {
                const x = toWorld(i)
                let d
                if(circle) d = Math.hypot(x - s.x, z - s.z) - s.r
                else
                {
                    const bax = s.bx - s.ax, baz = s.bz - s.az, pax = x - s.ax, paz = z - s.az
                    const h = Math.min(1, Math.max(0, (pax * bax + paz * baz) / (bax * bax + baz * baz)))
                    d = Math.hypot(pax - bax * h, paz - baz * h) - s.r
                }
                if(d > soft + 1.1) continue
                const t = Math.min(1, Math.max(0, (d + (wobble(x, z) - 0.5) * 1.1 + (fine(x, z) - 0.5) * 0.45) / soft))
                const value = 1 - strength + strength * t * t * (3 - 2 * t)
                const k = j * SIZE + i
                if(value < field[k]) field[k] = value
            }
        }
    }

    // en la arena no crece hierba
    for(let i = 0; i < SIZE; i++)
    {
        const x = toWorld(i), shore = coastZ(x) - SAND
        for(let j = Math.max(0, Math.floor(toPixel(shore - 5))); j < SIZE; j++)
        {
            const z = toWorld(j), k = j * SIZE + i
            const value = Math.min(1, Math.max(0, (shore - z + (wobble(x, z) - 0.5) * 6 + (fine(x, z) - 0.5) * 2) / 3))
            if(value < field[k]) field[k] = value
        }
    }

    const data = new Uint8Array(SIZE * SIZE * 4)
    for(let k = 0; k < field.length; k++) data[k * 4] = Math.round(field[k] * 255)
    const map = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat)
    map.magFilter = map.minFilter = THREE.LinearFilter
    map.needsUpdate = true

    return Fn(([p]) => texture(map, p.div(EXTENT).add(0.5)).level(0).r)
}
