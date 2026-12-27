// Hornea las tierras nuevas que rodean la isla de siempre: npm run tierras (unos minutos)
// La isla de siempre (tools/terrain/nucleo.bin) se copia tal cual; solo se cosen a ella los istmos. Mismos métodos que
// bake-island.mjs: erosión fluvial, gotas, cañón, costa y sendas buscadas con A*. Escribe tools/terrain/medio.bin; después, bake-oeste.mjs le añade el Lejano Oeste y escribe public/terrain/isla.bin.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import * as I from '../src/world/island.js'
import { valueNoise, fbm } from '../src/world/noise.js'
import { border } from '../src/world/bounds.js'
import { spline } from '../src/world/path.js'
import { buildPaths, halts } from '../src/world/shapes.js'
import { TUNNELS, HAMLETS, HOUSES, PARCELAS } from '../src/config.js'
import { ESTACIONES, LARGO, eje, via } from '../src/world/gran.js'

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, mix = (a, b, t) => a + (b - a) * t, clock = Date.now(), log = (...a) => console.log(((Date.now() - clock) / 1000).toFixed(1) + ' s', ...a)
const { x0, z0, cell, w, h } = I.MEDIO, C4 = 4, W = (w - 1) / 2 + 1, H = (h - 1) / 2 + 1, N = w * h
const n1 = valueNoise(131), n2 = valueNoise(147), n3 = valueNoise(163), swell = valueNoise(117), grit = valueNoise(129)

// montículo binario de [clave, valor]
class Heap
{
    constructor(n) { this.k = new Float64Array(n); this.v = new Int32Array(n); this.n = 0 }
    push(k, v) { let i = this.n++; while(i) { const p = (i - 1) >> 1; if(this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p } this.k[i] = k; this.v[i] = v }
    pop() { const v = this.v[0]; this.key = this.k[0]; const k = this.k[--this.n], q = this.v[this.n]; let i = 0; for(;;) { let c = i * 2 + 1; if(c >= this.n) break; if(c + 1 < this.n && this.k[c + 1] < this.k[c]) c++; if(this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c } this.k[i] = k; this.v[i] = q; return v }
}

// ── La isla de siempre
const core = (() =>
{
    const { w, h } = I.CORE, N = w * h, f = zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL('./terrain/nucleo.bin', import.meta.url)))), n = f.readUInt32LE(0), head = JSON.parse(f.subarray(4, 4 + n)); let o = 4 + n
    const plane = () => { const a = f.subarray(o, o + N); o += N; return a }, hi = plane(), lo = plane(), t = plane(), r = plane(), W = (w - 1) / 2 + 1, H = (h - 1) / 2 + 1, s = new Int8Array(f.buffer, f.byteOffset + o, W * H), q = new Uint16Array(N), y = new Float32Array(N)
    for(let k = 0; k < N; k++) { const z = hi[k] << 8 | lo[k], d = z & 1 ? ~(z >> 1) : z >> 1, a = k % w ? q[k - 1] : 0, b = k >= w ? q[k - w] : 0, c = k % w && k >= w ? q[k - w - 1] : 0; q[k] = a + b - c + d; y[k] = q[k] / 240 - 24 }
    return { head, t, r, s, y, w, h, W, H, i0: (I.CORE.x0 - x0) / cell, j0: (I.CORE.z0 - z0) / cell }
})()
const viejas = core.head.trails

// ── Orilla: la unión de la isla de siempre y las tierras nuevas, menos los ríos
const land = new Float32Array(W * H).fill(-999), ria = new Float32Array(W * H).fill(999)
for(const P of I.LANDS)
{
    const n = P.length, px = Float64Array.from(P, p => p[0]), pz = Float64Array.from(P, p => p[1]); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for(const [x, z] of P) { a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, z); b1 = Math.max(b1, z) }
    for(let j = 0; j < H; j++)
    {
        const z = z0 + j * C4; if(z < b0 - 130 || z > b1 + 130) continue; const cuts = []; for(let k = 0, q = n - 1; k < n; q = k++) if((pz[k] > z) !== (pz[q] > z)) cuts.push(px[k] + (z - pz[k]) / (pz[q] - pz[k]) * (px[q] - px[k]))
        for(let i = 0; i < W; i++)
        {
            const x = x0 + i * C4; if(x < a0 - 130 || x > a1 + 130) continue; let best = 1e9; for(let k = 0; k < n; k++) { const dx = px[k] - x, dz = pz[k] - z, d = dx * dx + dz * dz; if(d < best) best = d }
            let odd = false; for(const c of cuts) if(c < x) odd = !odd; const k = j * W + i; land[k] = Math.max(land[k], Math.sqrt(best) * (odd ? 1 : -1))
        }
    }
}
// `ria`: metros hasta el agua del río (negativo dentro)
for(const R of I.RIAS) { const P = spline(R.points.map(p => [p[0], p[1]]), 4), L = R.points.length - 1; P.forEach(([x, z], q) => { const u = q / (P.length - 1) * L, a = Math.min(L - 1, Math.floor(u)), r = mix(R.points[a][2], R.points[a + 1][2], u - a) + Math.sin(q * 0.31) * 1.2; const c = Math.round((x - x0) / C4), d = Math.round((z - z0) / C4), m = 40; for(let b = -m; b <= m; b++) for(let e = -m; e <= m; e++) { const i = c + e, j = d + b; if(i < 0 || j < 0 || i >= W || j >= H) continue; const k = j * W + i, g = Math.hypot(x0 + i * C4 - x, z0 + j * C4 - z) - r; if(g < ria[k]) ria[k] = g } }) }
const EXACT = new Float32Array(core.W * core.H); { const P = I.COAST, n = P.length; for(let j = 0; j < core.H; j++) { const z = I.CORE.z0 + j * C4, cuts = []; for(let k = 0, q = n - 1; k < n; q = k++) if((P[k][1] > z) !== (P[q][1] > z)) cuts.push(P[k][0] + (z - P[k][1]) / (P[q][1] - P[k][1]) * (P[q][0] - P[k][0])); for(let i = 0; i < core.W; i++) { const x = I.CORE.x0 + i * C4; let best = 1e9, odd = false; for(let k = 0; k < n; k++) { const dx = P[k][0] - x, dz = P[k][1] - z, d = dx * dx + dz * dz; if(d < best) best = d } for(const c of cuts) if(c < x) odd = !odd; EXACT[j * core.W + i] = Math.sqrt(best) * (odd ? 1 : -1) } } }
const old4 = (i, j) => { const a = i - core.i0 / 2, b = j - core.j0 / 2; return a < 0 || b < 0 || a >= core.W || b >= core.H ? -999 : EXACT[b * core.W + a] }
const shore = new Float32Array(W * H); for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) { const k = j * W + i, a = old4(i, j); shore[k] = Math.max(a, Math.min(land[k], ria[k])) }
const lerp4 = (f, x, z) => { const u = Math.min(W - 1.001, Math.max(0, (x - x0) / C4)), v = Math.min(H - 1.001, Math.max(0, (z - z0) / C4)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * W + i; return mix(mix(f[k], f[k + 1], a), mix(f[k + W], f[k + W + 1], a), b) }
const shoreOld = new Float32Array(W * H); for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) shoreOld[j * W + i] = old4(i, j)
const inCore = (i, j) => { const a = i - core.i0, b = j - core.j0; return a < 0 || b < 0 || a >= core.w || b >= core.h ? -1 : b * core.w + a }
log('costa')

// ── Sierras
const mesa = (x, z) => { const p = I.PLATEAU, d = Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) + (fbm(n2, x * 0.006, z * 0.006, 3) - 0.5) * 0.5; return step(1, 0.72, d) }
const flats = [...I.TOWNS.map(t => ({ ...t, soft: 60 })), { x: 170, z: -1660, r: 62, soft: 60, y: 14 }]
const flat = (f, x, z) => 1 - step(0, f.soft, Math.hypot(x - f.x, z - f.z) - f.r)
const U = new Float32Array(W * H), base = new Uint8Array(W * H), E = new Float32Array(W * H)
for(let j = 0; j < H; j++) for(let i = 0; i < W; i++)
{
    const x = x0 + i * C4, z = z0 + j * C4, k = j * W + i
    if(Math.min(land[k], ria[k]) < 4 || old4(i, j) > 30 || i < 1 || j < 1 || i > W - 2 || j > H - 2 || flats.some(f => flat(f, x, z) > 0.4) || I.marsh(x, z) > 0.5) { base[k] = 1; continue }
    const wx = x + (fbm(n2, x * 0.011, z * 0.011, 3) - 0.5) * 130, wz = z + (fbm(n2, x * 0.011 + 40, z * 0.011 + 9, 3) - 0.5) * 130; let u = 0
    for(const line of I.NEW_RANGES) for(let q = 0; q < line.length - 1; q++)
    {
        const [ax, az, as, aw] = line[q], [bx, bz, bs, bw] = line[q + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(wx - ax - dx * t, wz - az - dz * t)
        if(d < 480) u = Math.max(u, mix(as, bs, t) * Math.exp(-((d / mix(aw, bw, t)) ** 2) * 1.05) * (0.42 + 1.1 * fbm(n1, wx * 0.0105 + 3, wz * 0.0105, 2)))
    }
    for(const [px, pz, r] of I.NEW_PASSES) u *= 1 - 0.74 * Math.exp(-(((x - px) ** 2 + (z - pz) ** 2) / (r * r)))
    U[k] = 0.2 * (u + 0.012 + 0.03 * Math.max(0, fbm(n3, x * 0.007, z * 0.007, 2) - 0.45)); E[k] = n3(x * 0.31, z * 0.31) * 0.5 + U[k]
}
{
    const N = W * H, to = new Int32Array(N), order = new Int32Array(N), area = new Float32Array(N), seen = new Uint8Array(N), fill = new Float32Array(N), D = [[-1, 0, 1], [1, 0, 1], [0, -1, 1], [0, 1, 1], [-1, -1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [1, 1, 1.4142]], heap = new Heap(N * 2)
    const K = 0.0105, M = 0.43, dt = 9
    const saved = process.argv[2] && process.argv[2] + '/E.f32', ready = saved && fs.existsSync(saved); if(ready) E.set(new Float32Array(new Uint8Array(fs.readFileSync(saved)).buffer)) // con carpeta de pruebas, la erosión se guarda (bórrala si cambian las sierras)
    for(let it = 0; it < 130 && !ready; it++)
    {
        // de abajo arriba, inundando las hoyas: cada punto desagua por su vecino más hondo
        seen.fill(0); heap.n = 0; let n = 0
        for(let k = 0; k < N; k++) if(base[k]) { seen[k] = 1; to[k] = k; fill[k] = 0; let edge = false; const i = k % W, j = (k / W) | 0; for(const [a, b] of D) if(i + a >= 0 && j + b >= 0 && i + a < W && j + b < H && !base[k + b * W + a]) edge = true; if(edge) heap.push(0, k); else order[n++] = k }
        while(heap.n)
        {
            const k = heap.pop(), i = k % W; order[n++] = k
            for(const [a, b] of D) { const q = k + b * W + a; if(i + a < 0 || i + a >= W || q < 0 || q >= N || seen[q]) continue; seen[q] = 1; to[q] = k; fill[q] = Math.max(E[q], fill[k] + 1e-4); heap.push(fill[q], q) }
        }
        for(let k = 0; k < N; k++) if(!base[k]) { const i = k % W; let best = 0, r = to[k]; for(const [a, b, l] of D) { const q = k + b * W + a; if(i + a < 0 || i + a >= W) continue; const s = (fill[k] - fill[q]) / l; if(s > best) { best = s; r = q } } to[k] = r }
        area.fill(16); for(let m = n - 1; m >= 0; m--) { const k = order[m]; if(to[k] !== k) area[to[k]] += area[k] }
        for(let m = 0; m < n; m++)
        {
            const k = order[m]; if(base[k]) { E[k] = 0; continue }
            const r = to[k], diag = Math.abs(k - r) === 1 || Math.abs(k - r) === W ? 4 : 5.657, F = K * dt * Math.pow(area[k], M) / diag * (0.1 + 0.9 * step(120, 1100, area[k])) // por debajo de cierta cuenca no hay arroyo, solo ladera
            E[k] = (E[k] + dt * U[k] + F * E[r]) / (1 + F)
        }
        // las laderas reptan un poco y lo que pasa de 47° se desploma
        const src = E.slice(); for(let k = W; k < N - W; k++) if(!base[k]) { const lap = src[k - 1] + src[k + 1] + src[k - W] + src[k + W] - 4 * src[k]; E[k] += lap * 0.1 }
        for(let pass = 0; pass < 2; pass++) for(let k = W + 1; k < N - W - 1; k++) if(!base[k]) for(const [a, b, l] of D) { const q = k + b * W + a, over = E[k] - E[q] - 1.12 * 4 * l; if(over > 0) { E[k] -= over * 0.28; if(!base[q]) E[q] += over * 0.28 } }
    }
    if(saved && !ready) fs.writeFileSync(saved, Buffer.from(E.buffer)); let top = 0; for(let k = 0; k < N; k++) top = Math.max(top, E[k]); const s = Math.min(1.5, 214 / top); log('erosión, techo', top.toFixed(1), 'escala', s.toFixed(2)); for(let k = 0; k < N; k++) E[k] *= s
}


// ── A 2 m: interpolación cúbica y detalle
const height = new Float32Array(N), trail = new Float32Array(N), rail = new Float32Array(N).fill(99), up = new Float32Array(N)
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
const at4 = (i, j) => E[Math.min(H - 1, Math.max(0, j)) * W + Math.min(W - 1, Math.max(0, i))]
for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
{
    const u = i / 2, v = j / 2, a = Math.floor(u), b = Math.floor(v), row = q => cubic(at4(a - 1, b + q), at4(a, b + q), at4(a + 1, b + q), at4(a + 2, b + q), u - a), y = Math.max(0, cubic(row(-1), row(0), row(1), row(2), v - b)), x = x0 + i * cell, z = z0 + j * cell
    // roca viva: crestones y surcos finos, más cuanto más alto
    const crag = 1 - Math.abs(fbm(n1, x * 0.045, z * 0.045, 4) * 2 - 1), k = step(6, 60, y); up[j * w + i] = y + ((crag - 0.62) * 6 + (fbm(n3, x * 0.16, z * 0.16, 2) - 0.5) * 1.5) * k + (fbm(n3, x * 0.085, z * 0.085, 3) - 0.5) * 2.4 * step(0.5, 6, y)
}
{
    // gotas: arrancan donde aceleran y sueltan donde frenan
    let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }, P = up
    const grad = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * w + i, A = P[k], B = P[k + 1], C = P[k + w], D = P[k + w + 1]; return [(B - A) * (1 - b) + (D - C) * b, (C - A) * (1 - a) + (D - B) * a, A * (1 - a) * (1 - b) + B * a * (1 - b) + C * (1 - a) * b + D * a * b, k, a, b] }
    for(let d = 0; d < 620000; d++)
    {
        let x = 2 + rnd() * (w - 5), y = 2 + rnd() * (h - 5), dx = 0, dy = 0, v = 1, water = 1, load = 0; if(P[(y | 0) * w + (x | 0)] < 9) continue
        for(let s = 0; s < 60; s++)
        {
            const [gx, gy, z, k, a, b] = grad(x, y); dx = dx * 0.08 - gx * 0.92; dy = dy * 0.08 - gy * 0.92; const l = Math.hypot(dx, dy); if(l < 1e-6) break; dx /= l; dy /= l; const X = x + dx, Y = y + dy; if(X < 2 || Y < 2 || X > w - 3 || Y > h - 3) break
            const dz = grad(X, Y)[2] - z, cap = Math.max(-dz, 0.02) * v * water * 3.2
            const put = (q) => { P[k] += q * (1 - a) * (1 - b); P[k + 1] += q * a * (1 - b); P[k + w] += q * (1 - a) * b; P[k + w + 1] += q * a * b }
            if(load > cap || dz > 0) { const q = dz > 0 ? Math.min(dz, load) : (load - cap) * 0.25; load -= q; put(q) } else { const q = Math.min((cap - load) * 0.12, -dz) * 0.8; load += q; put(-q) }
            v = Math.sqrt(Math.max(0.05, v * v - dz * 4 * 0.25)); water *= 0.975; x = X; y = Y; if(P[k] < 3) break
        }
    }
    const src = P.slice(); for(let j = 1; j < h - 1; j++) for(let i = 1; i < w - 1; i++) { const k = j * w + i, m = (src[k - 1] + src[k + 1] + src[k - w] + src[k + w]) / 4; P[k] = mix(src[k], m, 0.5) }
    // canchales: lo que está demasiado empinado se derrumba, salvo donde la roca es dura
    const hard = new Float32Array(N); for(let k = 0; k < N; k++) { const x = x0 + (k % w) * cell, z = z0 + ((k / w) | 0) * cell; hard[k] = 0.98 + 0.9 * step(0.5, 0.72, fbm(n2, x * 0.016 + 7, z * 0.016, 3)) }
    for(let pass = 0; pass < 14; pass++) for(let j = 1; j < h - 1; j++) for(let i = 1; i < w - 1; i++) { const k = j * w + i; if(P[k] < 4) continue; for(const [q, l] of [[k - 1, 2], [k + 1, 2], [k - w, 2], [k + w, 2], [k - w - 1, 2.83], [k + w + 1, 2.83], [k - w + 1, 2.83], [k + w - 1, 2.83]]) { const over = P[k] - P[q] - hard[k] * l; if(over > 0) { P[k] -= over * 0.22; if(P[q] > 1) P[q] += over * 0.22 } } }
}
log('gotas')

function basin(x, z, dry)
{
    const green = 0.12 + Math.max(0, fbm(swell, x * 0.0125, z * 0.0125, 3) - 0.36) * 15 + fbm(grit, x * 0.06, z * 0.06, 2) * 0.5; if(dry <= 0) return green
    // dunas: barlovento largo y sotavento empinado
    const bend = fbm(swell, x * 0.013 + 5, z * 0.013, 2) * 3.4, t = ((x * 0.034 + z * 0.012 + bend) % 1 + 1) % 1, crest = t < 0.72 ? step(0, 0.72, t) : 1 - step(0.72, 1, t), field = step(0.42, 0.62, fbm(swell, x * 0.011 + 31, z * 0.011 + 8, 2)) * 0.8 + 0.2
    return mix(green, 0.12 + crest * 6.2 * field + fbm(grit, x * 0.05, z * 0.05, 3) * 0.9, dry)
}
for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
{
    const x = x0 + i * cell, z = z0 + j * cell, k = j * w + i, c = inCore(i, j), was = c < 0 ? -127 : lerp4(shoreOld, x, z), sd = lerp4(shore, x, z), l = lerp4(land, x, z), r = lerp4(ria, x, z)
    // lo de siempre, intacto
    if(c >= 0 && (was > 46 || (l < -22 && was > -60))) { height[k] = core.y[c]; trail[k] = core.t[c] / 255; rail[k] = core.r[c] === 255 ? 99 : core.r[c] / 8; continue }
    let y
    if(sd <= 0) { const d = -sd; y = Math.max(-19, -0.03 - Math.min(d, 26) * 0.062 - Math.max(0, d - 26) * 0.2 - fbm(n3, x * 0.03, z * 0.03, 2) * Math.min(1, d / 20) * 1.2); if(r < 0) y -= Math.min(1.1, -r * 0.16) }
    else
    {
        const dry = I.aridity(x, z), cold = I.coldness(x, z), wet = I.marsh(x, z), red = I.redwood(x, z)
        // llanos que ondulan despacio; más movidos en las secuoyas y en la nieve
        const long = Math.max(0, fbm(swell, x * 0.0042 + 20, z * 0.0042, 3) - 0.38), hills = basin(x, z, 0) * mix(0.6, 1.2, cold) + long * mix(34, 64, Math.max(red, cold))
        y = Math.max(up[k], up[k] * 0.6 + hills * step(6, 90, sd)); if(dry > 0) y = mix(y, y * 0.4 + basin(x, z, dry) * step(4, 60, sd), dry)
        y = mix(y, 0.1 + fbm(grit, x * 0.05, z * 0.05, 3) * 0.9 * step(0.35, 0.6, fbm(n2, x * 0.02, z * 0.02, 2)) + 0.12, wet)
        // los ríos se abren su valle
        if(r < 150) y = mix(Math.min(y, 0.15 + Math.max(0, r - 5) * 0.05 + Math.max(0, r - 22) * mix(0.3, 0.2, wet)), y, step(40, 148, r + (fbm(n1, x * 0.012, z * 0.012, 3) - 0.5) * 50))
        // el Gran Cañón: meseta de estratos cortada en escalones hasta el río
        const p = mesa(x, z); if(p > 0)
        {
            const e = r + (fbm(n1, x * 0.02, z * 0.02, 4) - 0.5) * 46 + (n3(x * 0.15, z * 0.15) - 0.5) * 4, top = I.PLATEAU.h * p + (fbm(swell, x * 0.01, z * 0.01, 2) - 0.5) * 7 * p
            const cut2 = 0.13 * step(12, 40, e) + 0.29 * step(38, 46, e) + 0.06 * step(48, 66, e) + 0.27 * step(66, 74, e) + 0.05 * step(76, 98, e) + 0.2 * step(98, 105, e)
            y = Math.max(Math.min(y, top + 6) * step(20, 120, e), top * cut2, 0.12 + fbm(grit, x * 0.06, z * 0.06, 2) * 0.4)
        }
        const cliff = step(0.47, 0.6, fbm(n2, x * 0.0075 + 90, z * 0.0075, 2)) * (1 - wet)
        y = mix(0.05 + Math.min(sd, 30) * 0.032, y, r < l ? step(0, 7, sd) : mix(step(6, 62, sd), step(1.5, 11, sd), cliff)) + (r < l ? 0 : cliff * step(1, 9, sd) * step(90, 20, sd) * (6 + 9 * fbm(n1, x * 0.02, z * 0.02, 2)) * (1 - p))
        for(const f of flats) { const q = flat(f, x, z); if(q > 0) y = mix(y, f.y ?? 0, q) }
    }
    // la costura con la isla
    if(c >= 0) { const q = step(4, 46, was); if(was > -8) { y = mix(y, core.y[c], was > 0 ? Math.max(q, 1 - step(-20, 14, l)) : 1 - step(-20, 14, l)) } trail[k] = core.t[c] / 255; rail[k] = core.r[c] === 255 ? 99 : core.r[c] / 8; if(rail[k] < 24) y = mix(core.y[c], y, step(9, 24, rail[k])) }
    height[k] = y
}
function sample(x, z) { const u = Math.min(w - 1.001, Math.max(0, (x - x0) / cell)), v = Math.min(h - 1.001, Math.max(0, (z - z0) / cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * w + i, p = height[k + 1], q = height[k + w]; return a + b < 1 ? height[k] + (p - height[k]) * a + (q - height[k]) * b : height[k + w + 1] + (q - height[k + w + 1]) * (1 - a) + (p - height[k + w + 1]) * (1 - b) }
const around = (x, z, R, fn) => { const i0 = Math.max(0, Math.ceil((x - R - x0) / cell)), i1 = Math.min(w - 1, Math.floor((x + R - x0) / cell)), j0 = Math.max(0, Math.ceil((z - R - z0) / cell)), j1 = Math.min(h - 1, Math.floor((z + R - z0) / cell)); for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++) fn(j * w + i, x0 + i * cell, z0 + j * cell) }
log('relieve')
const ponds = I.NEW_PONDS.map(p => ({ ...p, level: p.level ?? +(sample(p.x, p.z) - 0.4).toFixed(2) }))
const summits = I.NEW_SUMMITS.map(s => { let best = -1, at; around(s.near[0], s.near[1], s.reach, (k, x, z) => { if(height[k] > best && Math.hypot(x - s.near[0], z - s.near[1]) < s.reach) { best = height[k]; at = [x, z] } }); return { name: s.name, x: at[0], z: at[1], y: best } })

// ── La traza del Gran Ferrocarril: `traza`, metros hasta la vía más próxima; `llano`, lo mismo contando la explanada de cada estación
const traza = new Float32Array(N).fill(99), llano = new Float32Array(N).fill(99)
for(let s = 0; s <= LARGO; s += 1) for(const lado of [1, -1]) { const p = via(s, lado); around(p.x, p.z, 32, (k, x, z) => { const d = Math.hypot(x - p.x, z - p.z); if(d < traza[k]) traza[k] = d }) }
for(let k = 0; k < N; k++) { llano[k] = traza[k]; if(traza[k] < rail[k]) rail[k] = traza[k] }
for(const e of ESTACIONES) { const p = eje(e.s); around(p.x, p.z, 48, (k, x, z) => { const u = Math.abs((x - p.x) * p.tx + (z - p.z) * p.tz), v = Math.abs((x - p.x) * p.tz - (z - p.z) * p.tx); llano[k] = Math.min(llano[k], 4 + Math.hypot(Math.max(0, u - 15), Math.max(0, v - 10))) }) }

// ── Buscar sendas
const stops = halts()
const cost = new Float32Array(W * H).fill(1), used = new Uint8Array(W * H)
for(let j = 0; j < H; j++) for(let i = 0; i < W; i++)
{
    const x = x0 + i * C4, z = z0 + j * C4, k = j * W + i; let c = 1; if(shore[k] < 7) c = 1e6; if(rail[j * 2 * w + i * 2] < 9) c += 3; if(stops.some(q => Math.hypot(q.x - x, q.z - z) < 21)) c += 60 // el paso a nivel, lejos del andén
    for(const p of ponds) if(Math.abs(x - p.x) < 90 && Math.hypot(x - p.x, z - p.z) < p.r * 1.25 + 2) c = 1e6
    for(const q of HOUSES) if(Math.abs(x - q.x) < 11 && Math.hypot(x - q.x, z - q.z) < 11) c += 300
    cost[k] = c
}
const DIRS = []; for(let a = -2; a <= 2; a++) for(let b = -2; b <= 2; b++) if((a || b) && !(Math.abs(a) % 2 === 0 && Math.abs(b) % 2 === 0)) DIRS.push([a, b, Math.hypot(a, b) * C4])
function route(from, to, steep)
{
    const idx = ([x, z]) => Math.round((z - z0) / C4) * W + Math.round((x - x0) / C4), s = idx(from), e = idx(to), G = new Float64Array(W * H).fill(1e18), prev = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H), heap = new Heap(W * H * 6), ex = e % W, ey = (e / W) | 0, y4 = k => height[((k / W) | 0) * 2 * w + (k % W) * 2]
    G[s] = 0; heap.push(0, s)
    while(heap.n)
    {
        const k = heap.pop(); if(done[k]) continue; done[k] = 1; if(k === e) break; const i = k % W, j = (k / W) | 0, y = y4(k)
        for(const [a, b, l] of DIRS)
        {
            const I2 = i + a, J = j + b; if(I2 < 1 || J < 1 || I2 >= W - 1 || J >= H - 1) continue; const q = J * W + I2; if(done[q]) continue
            const s2 = Math.abs(y4(q) - y) / l, side = Math.abs(y4(Math.min(W * H - 1, q + 1)) - y4(q - 1)) / 8 + Math.abs(y4(Math.min(W * H - 1, q + W)) - y4(Math.max(0, q - W))) / 8
            const g = G[k] + l * (cost[q] * (used[q] ? 0.55 : 1) + (s2 / steep) ** 3 * 3 + Math.max(0, side - 0.7) * 1.4); if(g < G[q]) { G[q] = g; prev[q] = k; heap.push(g + Math.hypot(I2 - ex, J - ey) * C4 * 0.55, q) }
        }
    }
    const out = []; for(let k = e; k !== -1; k = prev[k]) out.push([x0 + (k % W) * C4, z0 + ((k / W) | 0) * C4]); out.reverse(); if(out.length < 2) throw new Error('sin camino ' + from + ' → ' + to); out[0] = [...from]; out[out.length - 1] = [...to]; return out
}
const trails = [], mark4 = (P) => { for(const [x, z] of P) { const i = Math.round((x - x0) / C4), j = Math.round((z - z0) / C4); for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) used[(j + b) * W + i + a] = 1 } }
for(const t of viejas) mark4(t.points)
for(const [name, r, via] of I.NEW_TRAILS)
{
    let P = []; const place = q => { if(typeof q !== 'string') return q; const s = summits.find(s => '@' + s.name === q); return [s.x, s.z] }
    for(let i = 1; i < via.length; i++) { const leg = route(place(via[i - 1]), place(via[i]), typeof via[i] === 'string' ? 0.3 : 0.22); P.push(...(i > 1 ? leg.slice(1) : leg)) }
    P = P.filter((q, i) => !i || Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) > 0.5); for(let s = 0; s < 5; s++) P = P.map((q, i) => i && i < P.length - 1 ? [(P[i - 1][0] + q[0] * 2 + P[i + 1][0]) / 4, (P[i - 1][1] + q[1] * 2 + P[i + 1][1]) / 4] : q)
    const t = { name, r, points: spline(P, 2) }; trails.push(t); mark4(P); log('senda', name, (t.points.length * 2) + ' m')
}

// ── Abrirlas
const over = (x, z) => TUNNELS.some(t => Math.abs(x - t.x) < 7.4 && z <= t.z0 && z >= t.z1), nearest = new Float32Array(N).fill(99), sum = new Float32Array(N), mass = new Float32Array(N), half = new Float32Array(N), done = viejas.map(t => t.points)
for(const t of trails)
{
    const P = t.points, n = P.length, L = P.map(([x, z]) => sample(x, z)), y = L.map((_, i) => { let s = 0, m = 0; for(let k = -8; k <= 8; k++) { const g = Math.exp(-k * k / 26); s += L[Math.min(n - 1, Math.max(0, i + k))] * g; m += g } return s / m }), up2 = /Subida/.test(t.name) ? 0.44 : 0.36
    // puntos con la altura obligada: las puntas y donde pisa otra senda ya hecha
    const loose = /Ermita|Subida/.test(t.name), fixed = P.map((p, i) => { let best = 3.2, y0 = null; for(const o of done) for(const q of o) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if(d < best) { best = d; y0 = q[2] } } if(border(p[0], p[1]) < -9) return 0; { const k = Math.round((p[1] - z0) / cell) * w + Math.round((p[0] - x0) / cell); if(rail[k] < 3.2 && !over(p[0], p[1]) && !(p[1] < I.CANYON.z1 && p[1] > I.CANYON.z0 && Math.abs(p[0] - I.canyonX(p[1])) < 14)) return 0 } return y0 ?? (i === 0 || (i === n - 1 && !loose) ? L[i] : null) }), run = [0]
    for(let i = 1; i < n; i++) run[i] = run[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * up2
    // entre ellos, ninguna cuesta de más: se recorta al cono de cada extremo y se promedian las envolventes de arriba y de abajo
    const set = fixed.map((v, i) => v == null ? -1 : i).filter(i => i >= 0); for(const i of set) y[i] = fixed[i]
    const cut = (a, b) => { for(let i = a + 1; i < b; i++) { const lo = Math.max(y[a] - (run[i] - run[a]), b < n ? y[b] - (run[b] - run[i]) : -99), hi = Math.min(y[a] + run[i] - run[a], b < n ? y[b] + run[b] - run[i] : 999); y[i] = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, y[i])) } }
    for(let k = 0; k < set.length; k++) cut(set[k], set[k + 1] ?? n)
    const inf = y.slice(), sup = y.slice(); for(let i = 1; i < n; i++) { const d = run[i] - run[i - 1]; inf[i] = Math.min(inf[i], inf[i - 1] + d); sup[i] = Math.max(sup[i], sup[i - 1] - d) } for(let i = n - 2; i >= 0; i--) { const d = run[i + 1] - run[i]; inf[i] = Math.min(inf[i], inf[i + 1] + d); sup[i] = Math.max(sup[i], sup[i + 1] - d) } for(let i = 0; i < n; i++) y[i] = (inf[i] + sup[i]) / 2
    for(let i = 0; i < n; i++) P[i] = [P[i][0], P[i][1], Math.max(y[i], over(P[i][0], P[i][1]) ? 13 : -20)]
    done.push(P); for(const [x, z, e] of P) around(x, z, 14, (k, X, Z) => { const d = Math.hypot(X - x, Z - z), g = 1 / (d * d * d * d + 0.6); if(d < nearest[k]) { nearest[k] = d; half[k] = t.r } sum[k] += e * g; mass[k] += g })
}
for(let k = 0; k < N; k++) { if(nearest[k] > 14 || !mass[k]) continue; const e = sum[k] / mass[k], gap = Math.abs(e - height[k]), a = half[k] + 0.7; height[k] = mix(e, height[k], step(a, Math.min(13.5, a + 2.4 + gap * 1.15), nearest[k])); trail[k] = Math.max(trail[k], 1 - step(half[k] * 0.55, half[k] + 1.25, nearest[k])) }
// plazas y caminos de las casas
const fresh = ([x, z]) => I.TOWNS.some(t => Math.hypot(t.x - x, t.z - z) < 60), mark = (x, z, r) => around(x, z, r + 3, (k, X, Z) => { trail[k] = Math.max(trail[k], 1 - step(r - 0.6, r + 1.6, Math.hypot(X - x, Z - z))) })
for(const p of buildPaths()) if(fresh(p.points[0])) for(const [x, z] of spline(p.points, 1.5)) mark(x, z, p.r); for(const q of HAMLETS) if(fresh([q.x, q.z])) mark(q.x, q.z, 7)
summits.forEach(s => { s.y = +sample(s.x, s.z).toFixed(3); around(s.x, s.z, 8, (k, X, Z) => { const d = Math.hypot(X - s.x, Z - s.z); height[k] = mix(s.y, height[k], step(3.2, 8, d)); trail[k] = Math.max(trail[k], 1 - step(2, 3.7, d)) }) })
for(const e of ESTACIONES) for(const a of [-1, 1]) { const p = eje(e.s); mark(p.x - p.tz * a * 7.6, p.z + p.tx * a * 7.6, 1.6) }
const pads = summits.map(s => ({ name: s.name, x: s.x, z: s.z, r: 3.2, soft: 5, bare: true, summit: true, y: s.y }))
for(const q of ponds) around(q.x, q.z, q.r * 2, (k, x, z) =>
{
    const a = Math.atan2(z - q.z, x - q.x), d = Math.hypot(x - q.x, z - q.z) / (q.r * (1 + 0.13 * Math.sin(a * 2 + q.x) + 0.08 * Math.sin(a * 5 + 1))); if(d > 1.6) return
    height[k] = d < 1 ? mix(q.level - (q.r > 24 ? 2.4 : 1.35), q.level + 0.28, Math.pow(step(0.25, 1.02, d), 0.9)) : mix(q.level + 0.28, height[k], step(1, 1.6, d))
})
// desmontes: la vía va siempre a nivel, y la tierra se corta a los lados (en los ríos no se toca: van los puentes)
for(let k = 0; k < N; k++) { const d = llano[k]; if(d > 31) continue; const x = x0 + (k % w) * cell, z = z0 + ((k / w) | 0) * cell, r = lerp4(ria, x, z); if(r < 0.5) continue; const y = height[k], dry = step(0.5, 5, r); height[k] = mix(y, mix(-0.03, y, step(4.6, Math.min(30, 7 + Math.abs(y) * (1.15 + 0.5 * fbm(n1, x * 0.05, z * 0.05, 2))), d)), dry) }
// las parcelas de por aquí, llanas
for(const q of PARCELAS) if(q.tren !== undefined) { let s = 0, n = 0; around(q.x, q.z, 7, k => { s += height[k]; n++ }); const y = s / n; around(q.x, q.z, 17, (k, x, z) => { height[k] = mix(y, height[k], step(8, 17, Math.hypot(x - q.x, z - q.z))) }) mark(q.x, q.z, 5.6) }
pads.unshift(...core.head.pads); ponds.unshift(...core.head.ponds); summits.unshift(...core.head.summits)

// ── Escribir: cabecera JSON y planos de bytes con diferencias entre vecinos (comprimen mucho mejor)
const q16 = new Uint16Array(N), hi = new Uint8Array(N), lo = new Uint8Array(N), t8 = new Uint8Array(N), r8 = new Uint8Array(N); for(let k = 0; k < N; k++) { q16[k] = Math.round(Math.min(65535, Math.max(0, (height[k] + 24) * 240))); t8[k] = Math.round(trail[k] * 255); r8[k] = Math.round(Math.min(255, rail[k] * 8)) }
for(let k = 0; k < N; k++) { const left = k % w ? q16[k - 1] : 0, top = k >= w ? q16[k - w] : 0, both = k % w && k >= w ? q16[k - w - 1] : 0, d = (q16[k] - (left + top - both)) & 0xffff, z = (d & 0x8000 ? ((~d & 0xffff) << 1 | 1) : d << 1) & 0xffff; hi[k] = z >> 8; lo[k] = z & 255 }
const s8 = new Int8Array(W * H); for(let k = 0; k < W * H; k++) { const d = Math.min(127, Math.abs(shore[k])); s8[k] = Math.round(Math.sign(shore[k]) * (d < 16 ? d * 4 : 64 + (d - 16) * 0.5676)) } // a cuartos de metro junto a la orilla
const head = Buffer.from(JSON.stringify({ old: viejas.length, trails: [...viejas, ...trails].map(t => ({ name: t.name, r: t.r, points: t.points.map(p => p.map(v => +v.toFixed(2))) })), ponds, pads, summits })), size = Buffer.alloc(4); size.writeUInt32LE(head.length)
const out = zlib.gzipSync(Buffer.concat([size, head, hi, lo, t8, r8, Buffer.from(s8.buffer)]), { level: 9 }), file = fileURLToPath(new URL('./terrain/medio.bin', import.meta.url)); fs.writeFileSync(file, out); log('escrito', (out.length / 1e6).toFixed(2) + ' MB', summits.map(s => s.name + ' ' + s.y.toFixed(0) + ' m').join(', '))
if(process.argv[2]) { fs.writeFileSync(process.argv[2] + '/H.f32', Buffer.from(height.buffer)); fs.writeFileSync(process.argv[2] + '/T.f32', Buffer.from(trail.buffer)); fs.writeFileSync(process.argv[2] + '/S.f32', Buffer.from(shore.buffer)) }
