// Todo el relieve de la isla, listo para consultar: la malla, el jugador, los árboles, los animales y la hierba leen de aquí.
// Las alturas vienen horneadas (public/terrain/isla.bin, ver tools/bake-island.mjs) en una rejilla de 2 m; el plano está en island.js.
import { border } from './bounds.js'
import { coastZ } from './coast.js'
import { trackSamples } from './shapes.js'
import { TUNNELS, HOUSES, HAMLETS, FIELDS, PENS, PARCELAS } from '../config.js'
import { MINAS, esculpir, sueloMina, explanadas } from './bocaminas.js'
import { NUEVA, BIO, GRID, CORE, TODAS, ambar, CANYON, canyonX, GORGE, gorgeX, aridity, coldness, ashes, autumn, golden, farmland, MESAS, HILL, VOLCANO, COAST, marsh, redwood, river, BRIDGES } from './island.js'
export { NUEVA, GRID, CORE, BRIDGES, ambar, marsh, redwood, river, CANYON, canyonX, GORGE, gorgeX, aridity, coldness, ashes, autumn, golden, farmland, MESAS, HILL, VOLCANO, COAST }

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const { x0, z0, cell, w, h } = GRID, C2 = cell * 2, C4 = cell * 4, N = w * h, W = (w - 1) / 2 + 1, H = (h - 1) / 2 + 1
export const height = new Float32Array(N), trail = NUEVA ? new Uint8Array(N) : new Float32Array(N), rail = NUEVA ? new Uint8Array(N) : new Float32Array(N), coast = new Float32Array(W * H)
// en la isla enorme van en bytes: la senda de 0 a 255, la vía en octavos de metro; y el agua dulce, su nivel cada 4 m
const SENDA = NUEVA ? 255 : 1, VIA = NUEVA ? 8 : 1
export const agua = NUEVA ? new Uint16Array(W * H) : null, MAPA = { rios: [], lagos: [], sitios: [], vias: [], caminos: [] }
export const nivel = (x, z) => { const i = Math.round((x - x0) / C2), j = Math.round((z - z0) / C2), v = i < 0 || j < 0 || i >= W || j >= H ? 0 : agua[j * W + i]; return v ? v / 40 - 2 : null }
export const OLD_TRAILS = [], NEW_TRAILS = [] // las de la isla de siempre y las de las tierras nuevas
export const TRAILS = [], PONDS = [], PADS = [], SUMMITS = []
export const pad = (name) => PADS.find(p => p.name === name)

// lo descarga y lo desempaqueta; hay que esperarlo antes de construir nada
export async function loadIsland(url)
{
    let data = await (await fetch(url)).arrayBuffer()
    if(new Uint8Array(data, 0, 1)[0] === 0x1f) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const size = new DataView(data).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size)))
    if(NUEVA) return despliega(head, data, 4 + size)
    TRAILS.push(...head.trails); PONDS.push(...head.ponds); PADS.push(...head.pads); SUMMITS.push(...head.summits)
    let at = 4 + size; const plane = (n) => { const p = new Uint8Array(data, at, n); at += n; return p }, hi = plane(N), lo = plane(N), t8 = plane(N), r8 = plane(N), s8 = new Int8Array(data, at, W * H), q = new Uint16Array(N)
    for(let k = 0; k < N; k++)
    {
        const z = hi[k] << 8 | lo[k], d = z & 1 ? ~(z >> 1) : z >> 1, left = k % w ? q[k - 1] : 0, top = k >= w ? q[k - w] : 0, both = k % w && k >= w ? q[k - w - 1] : 0
        q[k] = left + top - both + d; height[k] = q[k] / 240 - 24; trail[k] = t8[k] / 255; rail[k] = r8[k] === 255 ? 99 : r8[k] / 8
    }
    for(let k = 0; k < W * H; k++) { const v = s8[k], a = Math.abs(v); coast[k] = Math.sign(v) * (a < 64 ? a / 4 : 16 + (a - 64) / 0.5676) }
    OLD_TRAILS.push(...TRAILS.slice(0, head.old ?? TRAILS.length)); NEW_TRAILS.push(...TRAILS.slice(OLD_TRAILS.length))
    // qué trozo es tierra nueva, en cuadros de 8 m
    const fill = (P, v) => { for(let j = 0; j < newH; j++) { const z = z0 + j * 8, cuts = []; for(let k = 0, q = P.length - 1; k < P.length; q = k++) if((P[k][1] > z) !== (P[q][1] > z)) cuts.push(P[k][0] + (z - P[k][1]) / (P[q][1] - P[k][1]) * (P[q][0] - P[k][0])); cuts.sort((a, b) => a - b); for(let k = 0; k + 1 < cuts.length; k += 2) for(let i = Math.max(0, Math.ceil((cuts[k] - x0) / 8)); i < newW && x0 + i * 8 <= cuts[k + 1]; i++) news[j * newW + i] = v } }
    for(const P of TODAS) fill(P, 1); fill(COAST, 0)
    esculpir(height, GRID, valley); flats.push(...explanadas())
    const pts = TRAILS.flatMap(t => t.points.filter((_, i) => i % 3 === 0)), M = 7
    gaps.fill(999); for(const p of pts) { const ci = Math.floor((p[0] - x0) / 8), cj = Math.floor((p[1] - z0) / 8); for(let b = -M * 2; b <= M * 2; b++) for(let a = -M * 2; a <= M * 2; a++) { const i = ci + a, j = cj + b; if(i < 0 || j < 0 || i >= gapW || j >= gapH) continue; const d = Math.hypot(p[0] - x0 - (i + 0.5) * 8, p[1] - z0 - (j + 0.5) * 8), k = j * gapW + i; if(d < gaps[k]) gaps[k] = d } }
}

function despliega(head, data, at)
{
    Object.assign(MAPA, head); const plane = (n) => { const p = new Uint8Array(data, at, n); at += n; return p }, hi = plane(N), lo = plane(N); trail.set(plane(N)); rail.set(plane(N)); const s8 = new Int8Array(data, at, W * H); at += W * H
    const ah = plane(W * H), al = plane(W * H); BIO.data = plane(BIO.w * BIO.h * 4)
    let prev = new Uint16Array(w), row = new Uint16Array(w)
    for(let j = 0, k = 0; j < h; j++) { for(let i = 0; i < w; i++, k++) { const z = hi[k] << 8 | lo[k], d = z & 1 ? ~(z >> 1) : z >> 1; row[i] = (i ? row[i - 1] - prev[i - 1] : 0) + prev[i] + d; height[k] = row[i] / head.paso - 24 } [prev, row] = [row, prev] }
    for(let k = 0; k < W * H; k++) { const v = s8[k], a = Math.abs(v); coast[k] = Math.sign(v) * (a < 64 ? a / 4 : 16 + (a - 64) / 0.5676); agua[k] = ah[k] << 8 | al[k] }
    TRAILS.push(...head.caminos.map((points, i) => ({ name: 'Camino ' + (i + 1), points, r: 1.5 }))); PADS.push(...head.sitios.map(q => ({ ...q, r: q.r * 0.55 })))
{ const senda = []; const P = [[8, -122], [7, -146], [20, -168], [35, -183], [40, -194], [40, -200]]; for(let i = 0; i < P.length - 1; i++) for(let k = 0; k < 6; k++) senda.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k / 6, P[i][1] + (P[i + 1][1] - P[i][1]) * k / 6]); senda.push(P[P.length - 1]); TRAILS.push({ name: 'Camino de la mina', points: senda, r: 1.3 }); MAPA.caminos.push(senda) }
    // el carril de los carromatos: de los caminos del valle (se empieza a contar dentro, como los demás) a la boca del túnel, siempre al norte de la vía
    { const senda = []; const P = [[442, -81], [470, -83], [500, -84], [540, -82], [568, -79], [579, -74]]; for(let i = 0; i < P.length - 1; i++) { const n = Math.ceil(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) / 2); for(let k = 0; k < n; k++) senda.push([P[i][0] + (P[i + 1][0] - P[i][0]) * k / n, P[i][1] + (P[i + 1][1] - P[i][1]) * k / n]) } senda.push(P[P.length - 1]); TRAILS.push({ name: 'Carril del túnel', points: senda, r: 1.5 }); MAPA.caminos.push(senda) }
    for(const t of TRAILS.slice(-2)) for(const [x, z] of t.points) for(let b = -1; b <= 1; b++) for(let a = -1; a <= 1; a++) { const i = Math.round((x - x0) / cell) + a, j = Math.round((z - z0) / cell) + b, d = Math.hypot(x0 + i * cell - x, z0 + j * cell - z); if(d < 2.9) { const k = j * w + i; trail[k] = Math.max(trail[k], 200) } } // que no crezcan árboles en los caminos añadidos a mano
    bocas(); const M = Math.ceil(112 / C4); gaps.fill(999); for(const t of TRAILS) t.points.forEach((p, n) => { if(n % 2) return; const ci = Math.floor((p[0] - x0) / C4), cj = Math.floor((p[1] - z0) / C4); for(let b = -M; b <= M; b++) for(let a = -M; a <= M; a++) { const i = ci + a, j = cj + b; if(i < 0 || j < 0 || i >= gapW || j >= gapH) continue; const d = Math.hypot(a, b) * C4, k = j * gapW + i; if(d < gaps[k]) gaps[k] = d } })
}

// línea de nieves perpetuas: a ras de mar en el norte, alta en las sierras (gemela de snowlineNode)
export const snowline = (x, z) => NUEVA ? 345 - 375 * coldness(x, z) : 96 - 128 * coldness(x, z)
export const eternal = (x, z, y) => { const l = snowline(x, z); return step(l, l + 7, y) * (1 - aridity(x, z)) * (1 - ashes(x, z)) }

// ── Isla enorme: el mapa guarda un punto cada 4 m y el juego pone el de en medio. Es la curva que pasa por sus vecinos más un grano
// de terrones y piedras, más fuerte cuanto más cuesta; siempre el mismo, así que lo ven igual la malla, el jugador y la hierba.
export const FINO = { cell: 2, w: (w - 1) * 2 + 1, h: (h - 1) * 2 + 1 }
const GR = 512, grano = NUEVA ? new Float32Array(GR * GR) : null
if(grano) { let q = 9; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647 - 0.5; for(const [s, a] of [[1, 0.45], [2, 0.8], [4, 1.1], [8, 1.2]]) { const n = GR / s, L = Float32Array.from({ length: n * n }, rnd); for(let j = 0; j < GR; j++) for(let i = 0; i < GR; i++) { const u = i / s, v = j / s, I = Math.floor(u), J = Math.floor(v), x = u - I, y = v - J, X = x * x * (3 - 2 * x), Y = y * y * (3 - 2 * y), at = (a, b) => L[((J + b) % n) * n + (I + a) % n]; grano[j * GR + i] += a * ((at(0, 0) * (1 - X) + at(1, 0) * X) * (1 - Y) + (at(0, 1) * (1 - X) + at(1, 1) * X) * Y) } } }
const G = (i, j) => height[(j < 0 ? 0 : j >= h ? h - 1 : j) * w + (i < 0 ? 0 : i >= w ? w - 1 : i)]
// alrededor de cada mina, el monte se esculpe punto a punto
const parches = []
// un trozo de monte que alguien va a cavar: copia de lo que hay, para retocar p.y a placer (Tunel.js)
export function parche(x, z, nx, nz) { const i0 = Math.round((x - x0) / 2) - (nx >> 1), j0 = Math.round((z - z0) / 2) - (nz >> 1), y = new Float32Array(nx * nz); for(let j = 0; j < nz; j++) for(let i = 0; i < nx; i++) y[j * nx + i] = alto(i0 + i, j0 + j); const p = { i0, j0, n: nx, m: nz, y, x0: x0 + i0 * 2, z0: z0 + j0 * 2 }; parches.push(p); return p }
function bocas() { for(const m of MINAS) { const n = 57, i0 = Math.round((m.x - x0) / 2) - 28, j0 = Math.round((m.z - z0) / 2) - 28, y = new Float32Array(n * n); for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) y[j * n + i] = alto(i0 + i, j0 + j); esculpir(y, { x0: x0 + i0 * 2, z0: z0 + j0 * 2, cell: 2, w: n, h: n }, valley, [m]); parches.push({ i0, j0, n, y }) } flats.push(...explanadas()) }
export function alto(i, j)
{
    if(i < 0) i = 0; if(j < 0) j = 0; if(i >= FINO.w) i = FINO.w - 1; if(j >= FINO.h) j = FINO.h - 1
    for(const p of parches) { const u = i - p.i0, v = j - p.j0; if(u >= 0 && v >= 0 && u < p.n && v < (p.m ?? p.n)) return p.y[v * p.n + u] }
    const a = i >> 1, b = j >> 1, u = i & 1, v = j & 1, k = b * w + a; let y
    if(!u && !v) y = height[k]
    else if(!v) y = (9 * (G(a, b) + G(a + 1, b)) - G(a - 1, b) - G(a + 2, b)) / 16
    else if(!u) y = (9 * (G(a, b) + G(a, b + 1)) - G(a, b - 1) - G(a, b + 2)) / 16
    else y = (G(a, b) + G(a + 1, b) + G(a, b + 1) + G(a + 1, b + 1)) * 0.3125 - (G(a - 1, b - 1) + G(a + 2, b - 1) + G(a - 1, b + 2) + G(a + 2, b + 2)) * 0.0625
    if(y < 0.6 || trail[k] > 10) return y
    const x = a < w - 1 ? height[k + 1] - height[k] : 0, z = b < h - 1 ? height[k + w] - height[k] : 0, s = Math.min(1.4, Math.sqrt(x * x + z * z) / cell)
    return y + grano[(j & 511) * GR + (i & 511)] * Math.min(1, (y - 0.6) / 3) * (0.05 + s * s * 1.5)
}
// altura en un punto, por el mismo triángulo que se dibuja
export function sample(x, z)
{
    if(NUEVA)
    {
        const u = (x - x0) / 2, v = (z - z0) / 2, i = Math.floor(u), j = Math.floor(v); if(i < 0 || j < 0 || i >= FINO.w - 1 || j >= FINO.h - 1) return -19
        const a = u - i, b = v - j, p = alto(i + 1, j), q = alto(i, j + 1); if(a + b < 1) { const o = alto(i, j); return o + (p - o) * a + (q - o) * b } const o = alto(i + 1, j + 1); return o + (q - o) * (1 - a) + (p - o) * (1 - b)
    }
    const u = (x - x0) / cell, v = (z - z0) / cell, i = Math.floor(u), j = Math.floor(v)
    if(i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return -19
    const a = u - i, b = v - j, k = j * w + i, p = height[k + 1], q = height[k + w]
    return a + b < 1 ? height[k] + (p - height[k]) * a + (q - height[k]) * b : height[k + w + 1] + (q - height[k + w + 1]) * (1 - a) + (p - height[k + w + 1]) * (1 - b)
}
const newW = Math.ceil(w / 4), newH = Math.ceil(h / 4), news = new Uint8Array(newW * newH)
export const fresh = (x, z) => { if(NUEVA) return true; const i = Math.round((x - x0) / 8), j = Math.round((z - z0) / 8); return i >= 0 && j >= 0 && i < newW && j < newH && news[j * newW + i] === 1 }
export const mountainHeight = sample
export const near = (field, x, z) => { const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); return i < 0 || j < 0 || i >= w || j >= h ? 0 : field[j * w + i] }
// metros hasta la orilla: positivo tierra adentro
export function shore(x, z) { const u = Math.min(W - 1.001, Math.max(0, (x - x0) / C2)), v = Math.min(H - 1.001, Math.max(0, (z - z0) / C2)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * W + i; return (coast[k] * (1 - a) + coast[k + 1] * a) * (1 - b) + (coast[k + W] * (1 - a) + coast[k + W + 1] * a) * b }

// dentro de un túnel (y por debajo de la bóveda)
export const BORE = { half: 2.75, spring: 3.3 }
export function tunnelOf(x, z, y = 0) { if(y > 6.3 || z > -200 || z < -360) return null; for(const t of TUNNELS) if(Math.abs(x - t.x) < BORE.half + 0.9 && z < t.z0 + 2.6 && z > t.z1 - 2.6) return t; return null }

// el puente de caballetes: tramo de vía sobre el barranco
export const TRESTLE = (() =>
{
    const list = trackSamples(0.5).filter(p => p.z < CANYON.z1 && p.z > CANYON.z0 && Math.abs(p.x - canyonX(p.z)) < 12.5)
    return { a: list[0], b: list[list.length - 1], points: list }
})()
const onTrestle = (x, z) => { for(const p of TRESTLE.points) if((p.x - x) ** 2 + (p.z - z) ** 2 < 4.2) return true; return false }

// el llano de los dos valles de siempre, que tiene su propio suelo (Ground.js)
// los trozos de senda que caen en el valle, para pintarlos en su suelo (shapes.js)
export const sendasDelValle = () => TRAILS.map(t => ({ r: t.r, points: t.points.slice(0, t.points.findIndex(p => border(p[0], p[1]) > 2) + 1) })).filter(t => t.points.length > 1)
export const valley = (x, z) => border(x, z) < -12.5 && z < coastZ(x)
// suelo que se pisa fuera de esos valles (y bajo el mar); null dentro de ellos y en el monte nevado
export function wildGround(x, z, y = 0)
{
    if(valley(x, z)) return null
    if(NUEVA) return sueloMina(x, z, y) ?? sample(x, z)
    if(tunnelOf(x, z, y)) return 0.02
    const mine = sueloMina(x, z, y); if(mine !== null) return mine
    if(y > -1.4 && Math.abs(x - CANYON.x) < 30 && z < -580 && z > -620 && onTrestle(x, z)) return 0.26
    return sample(x, z)
}

// a cuánto está un punto del centro de una charca, en radios de su orilla (la misma forma que excava el horneado)
export const pondGap = (q, x, z) => { const a = Math.atan2(z - q.z, x - q.x); return Math.hypot(x - q.x, z - q.z) / (q.r * (1 + 0.13 * Math.sin(a * 2 + q.x) + 0.08 * Math.sin(a * 5 + 1))) }
// agua quieta o mar en un punto: a qué altura está la superficie, o null
export function waterAt(x, z)
{
    if(border(x, z) < -12.5 && z < coastZ(x) - 1) return null
    if(NUEVA) { const l = nivel(x, z); if(l !== null) return l }
    if(shore(x, z) < 1.5) return 0.02
    for(const q of PONDS) if(Math.abs(x - q.x) < q.r * 1.4 && Math.abs(z - q.z) < q.r * 1.4 && pondGap(q, x, z) < 1.1) return q.level
    return null
}
// el único límite: donde el agua cubre
export const DEEP = 1.42
export const deep = (x, z) => { const l = waterAt(x, z); return l != null && l - sample(x, z) > DEEP }

// lo llano de casas, corrales, campos y plazas
const flats = [...HOUSES.map(q => ({ x: q.x, z: q.z, r: 9 })), ...HAMLETS.map(q => ({ x: q.x, z: q.z, r: 11 })), ...PARCELAS.map(q => ({ x: q.x, z: q.z, r: 9 })), { x: 341, z: -513, r: 26 }, ...[...FIELDS, ...PENS].map(f => ({ x: f.x, z: f.z, hx: f.w / 2 + 2, hz: f.d / 2 + 2 }))]
export const despeja = (x, z, r) => { flats.push({ x, z, r }) }
export const despejaCaja = (x, z, hx, hz) => { flats.push({ x, z, hx, hz }) }
const inFlat = (f, x, z) => f.r ? Math.hypot(x - f.x, z - f.z) < f.r : Math.abs(x - f.x) < f.hx && Math.abs(z - f.z) < f.hz
// sitio libre para plantar algo: ni senda, ni vía, ni agua, ni casas
export const clear = (x, z, r = 2.6) =>
{
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); if(i < 9 || j < 9 || i >= w - 9 || j >= h - 9) return false
    const m = Math.ceil(r / cell); for(let b = -m; b <= m; b++) for(let a = -m; a <= m; a++) if(trail[(j + b) * w + i + a] > 0.12 * SENDA) return false
    if(NUEVA && nivel(x, z) !== null) return false
    if(rail[j * w + i] / VIA < r + 3.4 || shore(x, z) < 3 || valley(x, z)) return false
    for(const q of PONDS) if(Math.hypot(x - q.x, z - q.z) < q.r * 1.16 + r * 0.4) return false
    for(const q of PADS) if(Math.hypot(x - q.x, z - q.z) < q.r + r) return false
    return !flats.some(f => inFlat(f, x, z))
}
// metros hasta la senda más próxima (rejilla de 8 m, hasta 110)
const gapW = Math.ceil(w / 4), gapH = Math.ceil(h / 4), gaps = new Float32Array(gapW * gapH)
export const trailGap = (x, z) => { const i = Math.floor((x - x0) / C4), j = Math.floor((z - z0) / C4); return i < 0 || j < 0 || i >= gapW || j >= gapH ? 999 : gaps[j * gapW + i] }
export const slope = (x, z, e = 1.5) => Math.hypot(sample(x + e, z) - sample(x - e, z), sample(x, z + e) - sample(x, z - e)) / (2 * e)
