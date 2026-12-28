import * as THREE from 'three/webgpu'
import { float, int, ivec2, mix, select, smoothstep, texture, textureLoad, vec2, max, min, length, abs, fract, floor, clamp } from 'three/tsl'
import { GRID, height, rail, shore, valley, aridity, golden, autumn, marsh, redwood, ashes, coldness, eternal, PONDS } from './wild.js'
import { ways, real } from './ways.js'
import { FIELDS, HOUSES, PENS, WORLD_RADIUS, EAST, HAMLETS } from '../config.js'

// Lo que la hierba necesita saber fuera de los dos valles (dentro manda GrassMask): a qué altura está el suelo,
// cuánta hierba hay, a cuántos metros queda lo pisado y cuánto se ha secado. Un téxel por punto de la rejilla.
const REACH = 8, EDGE = 0.55 // la hierba empieza a este margen del semiancho de la senda
export function meadowData()
{
    const { x0, z0, cell, w, h } = GRID, N = w * h, cover = new Uint8Array(N), wear = new Float32Array(N).fill(REACH)
    const { way, rest } = ways(), rows = [...FIELDS, ...PENS].filter(f => !valley(f.x, f.z)), homes = HOUSES.filter(f => !valley(f.x, f.z)), towns = HAMLETS.filter(f => !valley(f.x, f.z))
    const unit = (v) => Math.min(1, Math.max(0, v))
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
    {
        const k = j * w + i, x = x0 + i * cell, z = z0 + j * cell, y = height[k]
        wear[k] = Math.min(REACH, Math.max(0, real(way[k * 4 + 2]) - real(way[k * 4 + 3]) - EDGE)); if(rest[k] > 0.35 * 255 || rail[k] < 2.4) wear[k] = 0
        const close = homes.filter(q => Math.abs(x - q.x) < 14 && Math.abs(z - q.z) < 14); for(const q of close) { const d = Math.hypot(x - q.x, z - q.z) - 5; if(d < wear[k]) wear[k] = Math.max(0, d) }
        // a cota cero están la orilla y las explanadas (vías, ciudad), que van sin hierba, pero también el suelo allanado de los pueblos
        let town = 1e9; if(y <= 0.02 && y > -0.02) for(const q of towns) { const d = Math.hypot(x - q.x, z - q.z); if(d < town) town = d }
        if((y <= 0.02 && town > 52) || i === 0 || j === 0 || i === w - 1 || j === h - 1) continue
        const arid = aridity(x, z), s = Math.hypot(height[k + 1] - height[k - 1], height[k + w] - height[k - w]) / (2 * cell)
        let g = unit(1 - rest[k] / 255 * 1.6) * unit((rail[k] - 2.2) / 1.2) * unit((0.95 - s) / 0.3) * unit((74 - y) / 20) * unit((shore(x, z) - 14) / 8)
        g *= (1 - ashes(x, z) * 0.93) * (1 - coldness(x, z) * 0.82) * (1 - arid * 0.97) * (1 - eternal(x, z, y + 4) * 0.95)
        g *= 1 - redwood(x, z) * 0.55 - marsh(x, z) * 0.12
        for(const f of rows) if(Math.abs(x - f.x) < f.w / 2 + 0.5 && Math.abs(z - f.z) < f.d / 2 + 0.5) g *= PENS.includes(f) ? 0.4 : 0
        if(town < 60) g *= unit((town - 6) / 7) // la plaza, pisada
        for(const q of close) g *= unit((Math.hypot(x - q.x, z - q.z) - 4.5) / 2)
        for(const q of PONDS) if(Math.abs(x - q.x) < q.r * 1.8 && Math.abs(z - q.z) < q.r * 1.8 && y < q.level + 0.14) g = 0
        cover[k] = Math.round(g * 255)
    }
    // distancia a lo pisado: dos pasadas de chaflán
    const a = cell, b = cell * Math.SQRT2, at = (k, q, c) => { const v = wear[q] + c; if(v < wear[k]) wear[k] = v }
    for(let j = 1; j < h; j++) for(let i = 1; i < w - 1; i++) { const k = j * w + i; at(k, k - 1, a); at(k, k - w, a); at(k, k - w - 1, b); at(k, k - w + 1, b) }
    for(let j = h - 2; j >= 0; j--) for(let i = w - 2; i > 0; i--) { const k = j * w + i; at(k, k + 1, a); at(k, k + w, a); at(k, k + w + 1, b); at(k, k + w - 1, b) }
    const rest8 = new Uint8Array(N * 4); for(let k = 0; k < N; k++)
    {
        if(height[k] < 0) continue // bajo el mar no hace falta más
        const x = x0 + (k % w) * cell, z = z0 + Math.floor(k / w) * cell
        rest8[k * 4] = cover[k]; rest8[k * 4 + 1] = wear[k] / REACH * 255; rest8[k * 4 + 2] = Math.max(aridity(x, z), golden(x, z) * 0.72, autumn(x, z) * 0.45, marsh(x, z) * 0.3, x > 1150 ? Math.min(1, (x - 1150) / 120) * 0.6 : 0) * 255
    }
    // el suelo de lejos no distingue briznas: su tono sí cuenta con la senda
    return { tall: height, rest8, cover, lanes: way }
}

// gemela de bounds.border
export function borderNode(p)
{
    const a = length(p).sub(WORLD_RADIUS), t = clamp(p.x.sub(EAST.x0).div(EAST.x1 - EAST.x0), 0, 1)
    const b = length(vec2(p.x.sub(EAST.x0).sub(t.mul(EAST.x1 - EAST.x0)), p.y.sub(EAST.z))).sub(EAST.r)
    const h = max(float(70).sub(abs(a.sub(b))), 0).div(70)
    return min(a, b).sub(h.mul(h).mul(70 * 0.25))
}

// para el sombreador: (p) => { y, cover, wear, dry, wild }; wild vale 1 fuera de los valles
export function meadowNode({ tall, rest8, lanes })
{
    const { x0, z0, cell, w, h } = GRID
    const map = new THREE.DataTexture(tall, w, h, THREE.RedFormat, THREE.FloatType), side = new THREE.DataTexture(rest8, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); side.minFilter = side.magFilter = THREE.LinearFilter; map.needsUpdate = side.needsUpdate = true
    const lane = new THREE.DataTexture(lanes, w, h, THREE.RGBAFormat, THREE.HalfFloatType); lane.minFilter = lane.magFilter = THREE.LinearFilter; lane.needsUpdate = true
    return (p) =>
    {
        const u = clamp(p.sub(vec2(x0, z0)).div(cell), vec2(0), vec2(w - 1.001, h - 1.001)).toVar(), c = floor(u), f = fract(u).toVar()
        const i = int(c.x).toVar(), j = int(c.y).toVar(), load = (a, b) => textureLoad(map, ivec2(i.add(a), j.add(b)))
        const q = load(0, 0).toVar(), r = load(1, 0).toVar(), s = load(0, 1).toVar(), t = load(1, 1).toVar()
        // la altura, por el mismo triángulo que se dibuja
        const y = select(f.x.add(f.y).lessThan(1), q.x.add(r.x.sub(q.x).mul(f.x)).add(s.x.sub(q.x).mul(f.y)), t.x.add(s.x.sub(t.x).mul(f.x.oneMinus())).add(r.x.sub(t.x).mul(f.y.oneMinus())))
        const soft = texture(side, u.add(0.5).div(vec2(w, h))).level(0).toVar()
        const o = texture(lane, u.add(0.5).div(vec2(w, h))).level(0).toVar(), gap = max(length(o.xy), o.z.sub(cell * 0.72)).sub(o.w).toVar()
        return { y, cover: soft.x.mul(smoothstep(0.0, 1.0, gap)), wear: min(soft.y.mul(REACH), max(gap.sub(EDGE), 0)), dry: soft.z, wild: smoothstep(-13.5, -12, borderNode(p)) }
    }
}
