import * as THREE from 'three/webgpu'
import { float, int, ivec2, mix, select, smoothstep, textureLoad, vec2, max, min, length, abs, fract, floor, clamp } from 'three/tsl'
import { GRID, height, trail, rail, shore, valley, aridity, golden, autumn, ashes, coldness, eternal, PONDS } from './wild.js'
import { FIELDS, HOUSES, PENS, WORLD_RADIUS, EAST } from '../config.js'

// Lo que la hierba necesita saber fuera de los dos valles (dentro manda GrassMask): a qué altura está el suelo,
// cuánta hierba hay, a cuántos metros queda lo pisado y cuánto se ha secado. Un téxel por punto de la rejilla.
const REACH = 8
export function meadowData()
{
    const { x0, z0, cell, w, h } = GRID, N = w * h, cover = new Float32Array(N), wear = new Float32Array(N).fill(REACH), data = new Float32Array(N * 4)
    const rows = [...FIELDS, ...PENS].filter(f => !valley(f.x, f.z)), homes = HOUSES.filter(f => !valley(f.x, f.z))
    const unit = (v) => Math.min(1, Math.max(0, v))
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
    {
        const k = j * w + i, x = x0 + i * cell, z = z0 + j * cell, y = height[k]
        if(trail[k] > 0.35 || rail[k] < 2.4) wear[k] = 0
        for(const q of homes) { const d = Math.hypot(x - q.x, z - q.z) - 5; if(d < wear[k]) wear[k] = Math.max(0, d) }
        if(y <= 0.02 || i === 0 || j === 0 || i === w - 1 || j === h - 1) continue
        const arid = aridity(x, z), s = Math.hypot(height[k + 1] - height[k - 1], height[k + w] - height[k - w]) / (2 * cell)
        let g = unit(1 - trail[k] * 1.6) * unit((rail[k] - 2.2) / 1.2) * unit((0.95 - s) / 0.3) * unit((74 - y) / 20) * unit((shore(x, z) - 14) / 8)
        g *= (1 - ashes(x, z) * 0.93) * (1 - coldness(x, z) * 0.82) * (1 - arid * 0.97) * (1 - eternal(x, z, y + 4) * 0.95)
        for(const f of rows) if(Math.abs(x - f.x) < f.w / 2 + 0.5 && Math.abs(z - f.z) < f.d / 2 + 0.5) g *= PENS.includes(f) ? 0.4 : 0
        for(const q of homes) g *= unit((Math.hypot(x - q.x, z - q.z) - 4.5) / 2)
        for(const q of PONDS) if(Math.abs(x - q.x) < q.r * 1.8 && Math.abs(z - q.z) < q.r * 1.8 && y < q.level + 0.14) g = 0
        cover[k] = g
    }
    // distancia a lo pisado: dos pasadas de chaflán
    const a = cell, b = cell * Math.SQRT2, at = (k, q, c) => { const v = wear[q] + c; if(v < wear[k]) wear[k] = v }
    for(let j = 1; j < h; j++) for(let i = 1; i < w - 1; i++) { const k = j * w + i; at(k, k - 1, a); at(k, k - w, a); at(k, k - w - 1, b); at(k, k - w + 1, b) }
    for(let j = h - 2; j >= 0; j--) for(let i = w - 2; i > 0; i--) { const k = j * w + i; at(k, k + 1, a); at(k, k + w, a); at(k, k + w + 1, b); at(k, k + w - 1, b) }
    for(let k = 0; k < N; k++)
    {
        const x = x0 + (k % w) * cell, z = z0 + Math.floor(k / w) * cell
        data[k * 4] = height[k]; data[k * 4 + 1] = cover[k]; data[k * 4 + 2] = wear[k]; data[k * 4 + 3] = Math.max(aridity(x, z), golden(x, z) * 0.72, autumn(x, z) * 0.45)
    }
    return { data, cover }
}

// gemela de bounds.border
function borderNode(p)
{
    const a = length(p).sub(WORLD_RADIUS), t = clamp(p.x.sub(EAST.x0).div(EAST.x1 - EAST.x0), 0, 1)
    const b = length(vec2(p.x.sub(EAST.x0).sub(t.mul(EAST.x1 - EAST.x0)), p.y.sub(EAST.z))).sub(EAST.r)
    const h = max(float(70).sub(abs(a.sub(b))), 0).div(70)
    return min(a, b).sub(h.mul(h).mul(70 * 0.25))
}

// para el sombreador: (p) => { y, cover, wear, dry, wild }; wild vale 1 fuera de los valles
export function meadowNode({ data })
{
    const { x0, z0, cell, w, h } = GRID
    const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType); map.needsUpdate = true
    return (p) =>
    {
        const u = clamp(p.sub(vec2(x0, z0)).div(cell), vec2(0), vec2(w - 1.001, h - 1.001)).toVar(), c = floor(u), f = fract(u).toVar()
        const i = int(c.x).toVar(), j = int(c.y).toVar(), load = (a, b) => textureLoad(map, ivec2(i.add(a), j.add(b)))
        const q = load(0, 0).toVar(), r = load(1, 0).toVar(), s = load(0, 1).toVar(), t = load(1, 1).toVar()
        // la altura, por el mismo triángulo que se dibuja
        const y = select(f.x.add(f.y).lessThan(1), q.x.add(r.x.sub(q.x).mul(f.x)).add(s.x.sub(q.x).mul(f.y)), t.x.add(s.x.sub(t.x).mul(f.x.oneMinus())).add(r.x.sub(t.x).mul(f.y.oneMinus())))
        const soft = mix(mix(q, r, f.x), mix(s, t, f.x), f.y).toVar()
        return { y, cover: soft.y, wear: soft.z, dry: soft.w, wild: smoothstep(-13.5, -12, borderNode(p)) }
    }
}
