// Los montes por los que se puede andar y las tierras del otro lado: alturas, sendas, cañón, mesetas, charcas y túneles.
// Todo es cálculo puro; las mallas están en Mountains.js. Las alturas se hornean una vez en una rejilla de 2 m
// y de ella leen la malla, el jugador, los árboles, los animales y la hierba.
import { valueNoise, fbm } from './noise.js'
import { border, beyond, rim, land } from './bounds.js'
import { PEAK, peakDistance } from './terrain.js'
import { FALLS } from './river.js'
import { trackSamples, buildPaths } from './shapes.js'
import { spline } from './path.js'
import { TUNNELS, HOUSES, FIELDS, PENS, HALTS } from '../config.js'

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t

export const GRID = { x0: -250, z0: -790, cell: 2, w: 440, h: 320 }          // rejilla fina
export const OUTER = { x0: -530, x1: 910, z0: -1070, z1: -150 }              // hasta donde llega la malla basta

// ── La cordillera
const ridge = valueNoise(31), shape = valueNoise(47), rough = valueNoise(63)
export function naturalHeight(x, z)
{
    const b = rim(x, z), falls = Math.abs(x - FALLS.x) < 44 && z < FALLS.z - 3 && z > -300
    if(b < -6 && !falls) return 0
    // crestas afiladas que se ramifican: cada octava pesa más donde la anterior ya hacía cumbre
    let sharp = 0, amp = 0.56, f = 0.0085, prev = 1, px = x + (shape(x * 0.012, z * 0.012) - 0.5) * 46, pz = z + (shape(x * 0.012 + 9, z * 0.012 + 4) - 0.5) * 46
    for(let k = 0; k < 5; k++) { let n = 1 - Math.abs(ridge(px * f + k * 13.7, pz * f + k * 7.1) * 2 - 1); n *= n; sharp += n * amp * prev; prev = Math.min(1, n * 1.6 + 0.12); amp *= 0.52; f *= 2.07 }
    const mass = fbm(shape, x * 0.0055, z * 0.0055, 3)
    const rise = step(-4, 128, b), foot = step(-6, 50, b), fall = 1 - step(270, 360, b)
    const h = rise * (Math.pow(sharp, 1.15) * 88 + Math.max(0, mass - 0.3) * 84) + foot * (3.4 + fbm(ridge, x * 0.03, z * 0.03, 3) * 6) + foot * (fbm(rough, x * 0.085, z * 0.085, 3) - 0.5) * 4.5
    // el collado por donde pasa la Senda del Puerto
    const saddle = z < -170 && z > -400 ? 1 - 0.56 * Math.exp(-(((x - 24) / 44) ** 2)) : 1
    const base = Math.max(0, h) * saddle * land(x, z) * fall * step(PEAK.radius - 4, PEAK.radius + 75, peakDistance(x, z))
    // la meseta de la que cae la cascada: llana delante, y a la altura del salto por detrás
    const behind = FALLS.z - 5 - z, side = Math.abs(x - FALLS.x)
    if(side > 60 || behind < -40 || z < -300) return base
    const shelf = 9.1 * step(-1, 5, behind) * (1 - step(13, 40, side))
    return Math.max(base * step(-3, 14, Math.max(behind, side - 16)), shelf)
}

// ── Clima: 0 en los montes verdes y el prado, 1 en el desierto (gemelo de aridNode, en wildnodes.js)
export const aridity = (x, z) => step(158, 236, x + 20 * Math.sin(z * 0.021)) * step(-300, -372, z)
// línea de nieves perpetuas: baja en la cumbre de siempre, más alta en la cordillera
export const snowline = (x, z) => 14 + 32 * step(PEAK.radius + 12, PEAK.radius + 26, peakDistance(x, z))
export const eternal = (x, z, y) => { const l = snowline(x, z); return step(l, l + 7, y) * (1 - aridity(x, z)) }

// ── Lo que da forma a la hondonada
// mesetas de arenisca: paredes con repisas y un cono de derrubios al pie
export const MESAS = [
    { x: 486, z: -608, r: 27, h: 33 }, { x: 507, z: -536, r: 19, h: 25 }, { x: 474, z: -440, r: 21, h: 22 }, { x: 306, z: -664, r: 27, h: 25 },
    { x: 388, z: -662, r: 23, h: 36 }, { x: 224, z: -536, r: 13, h: 17 }, { x: 437, z: -672, r: 13, h: 21 }, { x: 262, z: -432, r: 12, h: 13 },
]
// el Barranco Rojo: lo cruza el tren por un puente de caballetes; por las dos puntas se baja andando
export const CANYON = { x: 268, z0: -664, z1: -528, depth: 9.5 }
export const canyonX = (z) => CANYON.x + 9 * Math.sin(z * 0.052 + 1) + 3 * Math.sin(z * 0.13)
const canyonDepth = (z) => CANYON.depth * step(CANYON.z0, CANYON.z0 + 44, z) * (1 - step(CANYON.z1 - 46, CANYON.z1, z))
// la Cañada: garganta que une el Valle del Lago con el desierto
export const GORGE = { z0: -182, z1: -388 }
export const gorgeX = (z) => 337 + 17 * Math.sin((z + 182) * 0.031) + 5 * Math.sin((z + 182) * 0.083)
// aguas quietas: la charca del prado, el oasis y el ibón del puerto
export const PONDS = [
    { name: 'La Charca', x: -62, z: -536, r: 19, level: -0.12 }, { name: 'El Oasis', x: 392, z: -552, r: 13, level: -0.1 }, { name: 'El Ibón', x: 60, z: -302, r: 13, level: null },
]

export const HILL = { x: -108, z: -702, h: 17 }

const flats = [
    ...HOUSES.filter(h => h.z < -330).map(h => ({ x: h.x, z: h.z, r: 13, soft: 9 })),
    { x: -10, z: -515, r: 19, soft: 12 }, { x: 341, z: -513, r: 24, soft: 11 },
    ...[...FIELDS, ...PENS].filter(f => f.z < -330).map(f => ({ x: f.x, z: f.z, hx: f.w / 2 + 1, hz: f.d / 2 + 1, soft: 9 })),
]
const flat = (f, x, z) => { const d = f.r ? Math.hypot(x - f.x, z - f.z) - f.r : Math.hypot(Math.max(0, Math.abs(x - f.x) - f.hx), Math.max(0, Math.abs(z - f.z) - f.hz)); return 1 - step(0, f.soft, d) }

const swell = valueNoise(17), grit = valueNoise(29)
function basin(x, z)
{
    const b = beyond(x, z), inside = step(8, -26, b)
    if(inside <= 0) return 0
    const dry = aridity(x, z)
    // lomas del prado
    let green = 0.12 + Math.max(0, fbm(swell, x * 0.0125, z * 0.0125, 3) - 0.36) * 15 + fbm(grit, x * 0.06, z * 0.06, 2) * 0.5
    // dunas: el viento sopla de poniente; barlovento largo y sotavento empinado
    const bend = fbm(swell, x * 0.013 + 5, z * 0.013, 2) * 3.4, u = (x * 0.034 + z * 0.012 + bend) % 1, t = (u + 1) % 1
    const crest = t < 0.72 ? step(0, 0.72, t) : 1 - step(0.72, 1, t), field = step(0.42, 0.62, fbm(swell, x * 0.011 + 31, z * 0.011 + 8, 2)) * 0.8 + 0.2
    const sand = 0.12 + crest * 6.2 * field + fbm(grit, x * 0.05, z * 0.05, 3) * 0.9
    return mix(green, sand, dry) * inside
}
function mesas(x, z, h)
{
    for(const m of MESAS)
    {
        const d0 = Math.hypot(x - m.x, z - m.z); if(d0 > m.r * 2.4 + 12) continue
        const d = d0 + (fbm(rough, x * 0.06 + m.x, z * 0.06, 3) - 0.5) * m.r * 1.05 + (rough(x * 0.23, z * 0.23) - 0.5) * 3.2
        // tres cantiles con repisa entre ellos
        const tier = 0.42 * step(m.r + 1, m.r - 2.4, d) + 0.33 * step(m.r - 4.6, m.r - 7.6, d) + 0.25 * step(m.r - 8.6, m.r - 11, d)
        const talus = 0.34 * m.h * Math.pow(step(m.r + m.h * 0.75, m.r - 1, d), 1.3)
        h = Math.max(h, talus + tier * m.h * 0.72)
    }
    return h
}

// relieve completo antes de abrir sendas y vía
function relief(x, z)
{
    let h = naturalHeight(x, z)
    const b2 = beyond(x, z)
    if(b2 < 10) h = Math.max(h * step(-10, 8, b2), 0) + basin(x, z)
    const dry = aridity(x, z)
    if(dry > 0.2) h = mesas(x, z, h)
    // el cerro de la ermita
    { const d = Math.hypot(x - HILL.x, z - HILL.z) + (rough(x * 0.05, z * 0.05) - 0.5) * 12; if(d < 60) h = mix(h, HILL.h, step(54, 9, d)) }
    for(const f of flats) { const k = flat(f, x, z); if(k > 0) h = mix(h, 0, k) }
    // la garganta: fondo casi llano y paredes de roca
    if(z < GORGE.z0 + 30 && z > GORGE.z1 - 30)
    {
        const d = Math.abs(x - gorgeX(z)) + (rough(x * 0.16, z * 0.16) - 0.5) * 3.4, t = (GORGE.z0 - z) / (GORGE.z0 - GORGE.z1), floor = 5.5 * step(0, 0.45, t) * (1 - step(0.6, 1, t)) + 0.1
        const wall = step(5.2, 9.5, d) * 0.62 + step(11, 30, d) * 0.38
        if(h > floor) h = mix(floor, h, wall)
    }
    if(z < CANYON.z1 && z > CANYON.z0)
    {
        const d = Math.abs(x - canyonX(z)) + (rough(x * 0.2, z * 0.2) - 0.5) * 2.4, deep = canyonDepth(z), cut = 1 - (0.55 * step(3.2, 5.6, d) + 0.45 * step(6.4, 10.5, d))
        h -= (h + deep) * cut * step(0, 1.5, deep)
    }
    return h
}

// ── Sendas: { name, r (medio ancho), points }, con la altura del suelo suavizada para que la pendiente sea andadera
const way = (name, r, points) => ({ name, r, points: spline(points, 2) })
export const TRAILS = [
    // del Molino al prado, por el puerto
    way('Senda del Puerto', 1.15, [[8, -122], [5, -146], [13, -166], [24, -184], [37, -203], [21, -219], [40, -235], [23, -251], [38, -267], [30, -284], [24, -300], [6, -312], [24, -326], [6, -340], [20, -356], [8, -378], [-10, -400], [-40, -424], [-54, -450], [-52, -478], [-34, -496], [-8, -506]]),
    // por la cuerda de la sierra: mirador y gargantas
    way('Senda de las Águilas', 0.95, [[38, -267], [55, -276], [74, -268], [92, -279], [110, -268], [130, -278], [150, -270], [168, -283], [186, -272], [207, -286], [228, -274], [250, -287], [270, -277], [262, -298], [290, -311], [267, -327], [297, -340], [279, -356], [309, -371], [335, -394]]),
    // la Cañada, del lago al desierto
    way('La Cañada', 1.5, [[337, -186], ...[-205, -225, -245, -265, -285, -305, -325, -345, -365, -385].map(z => [gorgeX(z), z]), [336, -410], [322, -436], [314, -458], [313, -482], [322, -500], [341, -512]]),
    // el camino que une el prado con el desierto
    way('Camino de las Dos Tierras', 1.4, [[-8, -506], [8, -510], [26, -513], [48, -518], [72, -527], [120, -537], [176, -528], [238, -505], [288, -505], [341, -512]]),
    way('Al Oasis', 1.1, [[341, -512], [362, -526], [376, -538], [381, -545]]),
    way('Al Barranco', 1.05, [[341, -512], [318, -530], [290, -528], [canyonX(-538), -536], [canyonX(-552), -552], [canyonX(-575), -575], [canyonX(-600), -600], [canyonX(-625), -625], [canyonX(-650), -650], [262, -672]]),
    way('A la Charca', 1.0, [[-8, -506], [-24, -522], [-40, -526]]),
    // a la ermita, sobre el prado
    way('Senda de la Ermita', 1.0, [[-40, -526], [-52, -566], [-66, -592], [-78, -618], [-62, -640], [-84, -654], [-70, -672], [-92, -684], [-104, -700]]),
]
export const PADS = [{ name: 'refugio', x: 15, z: -291, r: 5.5, soft: 7, bare: true }, { name: 'mirador', x: 130, z: -275.4, r: 4.8, soft: 6, bare: true }, { name: 'ermita', x: -108, z: -705, r: 9, soft: 10, bare: true }, { name: 'acampada', x: 38.5, z: -295, r: 4.6, soft: 5, bare: true }]

// ── Horneado
const { x0, z0, cell, w, h } = GRID
export const height = new Float32Array(w * h), trail = new Float32Array(w * h), rail = new Float32Array(w * h).fill(99)

// carretera de Los Molinos a la boca de la Cañada (va por el valle: es un camino más, ver shapes.js)
export const near = (field, x, z) => { const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); return i < 0 || j < 0 || i >= w || j >= h ? null : field[j * w + i] }

const tunnelAt = (x, z, side = 0) => TUNNELS.find(t => Math.abs(x - t.x) < 3.4 + side && z <= t.z0 && z >= t.z1)
;(() =>
{
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) height[j * w + i] = relief(x0 + i * cell, z0 + j * cell)
    // el ibón: su nivel es el del terreno donde está
    const tarn = PONDS[2]; tarn.level = +(sample(tarn.x, tarn.z) * 0.9).toFixed(2)
    // el cerro de cada boca: tiene que haber monte encima del arco
    for(const t of TUNNELS) for(const [mouth, dir] of [[t.z0, -1], [t.z1, 1]])
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
        {
            const x = x0 + i * cell, z = z0 + j * cell, along = (z - mouth) * dir, lat = Math.abs(x - t.x)
            if(along < 0 || along > 60 || lat > 34) continue
            const k = j * w + i, bump = (rough(x * 0.13, z * 0.13) - 0.5) * 3 * step(3, 9, lat + along), want = 8.4 + along * 0.62 + bump
            height[k] = mix(height[k], Math.max(height[k], want * (1 - step(9, 34, lat) * 0.75)), 1 - step(40, 60, along))
        }
    // sendas: perfil suavizado y sin rampas de más de un 40 %
    const done = [], near = new Float32Array(w * h).fill(99), sum = new Float32Array(w * h), mass = new Float32Array(w * h), half = new Float32Array(w * h)
    for(const t of TRAILS)
    {
        const P = t.points, L = P.map(([x, z]) => sample(x, z)), n = P.length
        let y = L.map((_, i) => { let s = 0, m = 0; for(let k = -8; k <= 8; k++) { const g = Math.exp(-k * k / 26); s += L[Math.min(n - 1, Math.max(0, i + k))] * g; m += g } return s / m })
        // sobre un túnel, monte de sobra; junto a la vía y en las puntas, el suelo que haya
        // donde sale de otra senda, a su misma altura
        const ends = [0, n - 1].map(i => { for(const o of done) for(const q of o) if(Math.hypot(q[0] - P[i][0], q[1] - P[i][1]) < 2.2) return q[2]; return i && t.name === 'Senda de la Ermita' ? y[i] : L[i] })
        for(let pass = 0; pass < 400; pass++)
        {
            for(let i = 1; i < n; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) * 0.36; if(y[i] > y[i - 1] + d) { const q = (y[i] - y[i - 1] - d) / 2; y[i] -= q; y[i - 1] += q } else if(y[i] < y[i - 1] - d) { const q = (y[i - 1] - d - y[i]) / 2; y[i] += q; y[i - 1] -= q } }
            y[0] = ends[0]; y[n - 1] = ends[1]
        }
        for(let i = 0; i < n; i++) P[i] = [P[i][0], P[i][1], Math.max(y[i], tunnelAt(P[i][0], P[i][1], 4) ? 13 : -20)]
        done.push(P)
        for(const [x, z, e] of P)
        {
            const R = 14, i0 = Math.max(0, Math.floor((x - R - x0) / cell)), i1 = Math.min(w - 1, Math.ceil((x + R - x0) / cell)), j0 = Math.max(0, Math.floor((z - R - z0) / cell)), j1 = Math.min(h - 1, Math.ceil((z + R - z0) / cell))
            for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++)
            {
                const d = Math.hypot(x0 + i * cell - x, z0 + j * cell - z), k = j * w + i, g = 1 / (d * d * d * d + 0.6)
                if(d < near[k]) { near[k] = d; half[k] = t.r }
                sum[k] += e * g; mass[k] += g
            }
        }
    }
    for(let k = 0; k < w * h; k++)
    {
        if(near[k] > 14 || !mass[k]) continue
        const e = sum[k] / mass[k], gap = Math.abs(e - height[k]), a = half[k] + 0.7
        height[k] = mix(e, height[k], step(a, Math.min(13.5, a + 2.4 + gap * 1.15), near[k]))
        trail[k] = 1 - step(half[k] * 0.55, half[k] + 1.25, near[k])
    }
    // caminos de las casas y plazas
    const mark = (x, z, r) => { for(let j = Math.floor((z - r - 3 - z0) / cell); j <= (z + r + 3 - z0) / cell; j++) for(let i = Math.floor((x - r - 3 - x0) / cell); i <= (x + r + 3 - x0) / cell; i++) { const k = j * w + i, d = Math.hypot(x0 + i * cell - x, z0 + j * cell - z); trail[k] = Math.max(trail[k], 1 - step(r - 0.6, r + 1.6, d)) } }
    for(const p of buildPaths()) for(const [x, z] of p.points[0][1] < -330 ? spline(p.points, 1.5) : []) mark(x, z, p.r)
    mark(-8, -506, 6); mark(341, -512, 9)
    // rellanos: refugio, mirador y ermita
    for(const q of PADS) { const y = q.y = sample(q.x, q.z); for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) { const d = Math.hypot(x0 + i * cell - q.x, z0 + j * cell - q.z); if(d < q.r + q.soft) { const k = j * w + i; height[k] = mix(y, height[k], step(q.r, q.r + q.soft, d)); if(q.bare) trail[k] = Math.max(trail[k], 1 - step(q.r * 0.6, q.r + 0.5, d)) } } }
    // charcas
    for(const q of PONDS) for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
    {
        const x = x0 + i * cell, z = z0 + j * cell; if(Math.abs(x - q.x) > q.r * 2 || Math.abs(z - q.z) > q.r * 2) continue
        const a = Math.atan2(z - q.z, x - q.x), d = Math.hypot(x - q.x, z - q.z) / (q.r * (1 + 0.13 * Math.sin(a * 2 + q.x) + 0.08 * Math.sin(a * 5 + 1))), k = j * w + i
        if(d > 1.6) continue
        const bank = mix(q.level + 0.28, height[k], step(1, 1.6, d))
        height[k] = d < 1 ? mix(q.level - 1.35, q.level + 0.28, Math.pow(step(0.25, 1.02, d), 0.9)) : bank
    }
    // la vía: trinchera en el monte, llano en la hondonada y nada donde va por dentro
    const track = trackSamples(1).filter(p => p.z < z0 + h * cell + 30)
    for(const p of track)
    {
        const R = 24, i0 = Math.max(0, Math.floor((p.x - R - x0) / cell)), i1 = Math.min(w - 1, Math.ceil((p.x + R - x0) / cell)), j0 = Math.max(0, Math.floor((p.z - R - z0) / cell)), j1 = Math.min(h - 1, Math.ceil((p.z + R - z0) / cell))
        for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++) { const d = Math.hypot(x0 + i * cell - p.x, z0 + j * cell - p.z), k = j * w + i; if(d < rail[k]) rail[k] = d }
    }
    for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
    {
        const k = j * w + i, d = rail[k], x = x0 + i * cell, z = z0 + j * cell; if(d > 24) continue
        if(TUNNELS.some(t => Math.abs(x - t.x) < 30 && z <= t.z0 && z >= t.z1)) continue
        const y = height[k], deep = CANYON.z0 < z && z < CANYON.z1 && Math.abs(x - canyonX(z)) < 13 // el barranco se salta por el puente
        if(deep) { if(y > 0) height[k] = Math.min(y, 0); continue }
        height[k] = mix(-0.03, y, step(4.6, Math.min(23, 7 + Math.abs(y) * 1.05), d))
    }
    for(const t of TUNNELS) t.floor = 0
})()

// altura en un punto, por el mismo triángulo que se dibuja
export function sample(x, z)
{
    const u = (x - x0) / cell, v = (z - z0) / cell, i = Math.floor(u), j = Math.floor(v)
    if(i < 0 || j < 0 || i >= w - 1 || j >= h - 1) return naturalHeight(x, z)
    const a = u - i, b = v - j, k = j * w + i, p = height[k + 1], q = height[k + w]
    return a + b < 1 ? height[k] + (p - height[k]) * a + (q - height[k]) * b : height[k + w + 1] + (q - height[k + w + 1]) * (1 - a) + (p - height[k + w + 1]) * (1 - b)
}
export const mountainHeight = (x, z) => z < -150 ? sample(x, z) : naturalHeight(x, z)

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

// suelo que se pisa en los montes y al otro lado; null en los valles de siempre
export function wildGround(x, z, y = 0)
{
    if(z > -160) return null
    if(tunnelOf(x, z, y)) return 0.02
    if(y > -1.4 && Math.abs(x - CANYON.x) < 30 && z < -580 && z > -620 && onTrestle(x, z)) return 0.26
    if(border(x, z) < -12.5 || peakDistance(x, z) < PEAK.radius + 2) return null
    return sample(x, z)
}

// por dónde se deja andar fuera de los valles
export function open(x, z)
{
    if(z > -165) return false
    if(tunnelOf(x, z)) return true
    if(z > -345) return x > -22 && x < 392 && border(x, z) > -14
    return beyond(x, z) < 46 && z > z0 + 14 && x > x0 + 14 && x < x0 + w * cell - 14
}

// distancia a la senda más cercana, en metros aproximados (para plantar)
export const clear = (x, z, r = 2.6) =>
{
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell); if(i < 1 || j < 1 || i >= w - 1 || j >= h - 1) return true
    const m = Math.ceil(r / cell); for(let b = -m; b <= m; b++) for(let a = -m; a <= m; a++) { const k = (j + b) * w + i + a; if(trail[k] > 0.12) return false }
    if(rail[j * w + i] < r + 3.4) return false
    for(const q of PONDS) if(Math.hypot(x - q.x, z - q.z) < q.r * 1.16 + r * 0.4) return false
    return !flats.some(f => flat(f, x, z) > 0.55)
}
// metros hasta la senda más próxima (rejilla de 8 m)
const gapW = Math.ceil(w / 4), gaps = new Float32Array(gapW * Math.ceil(h / 4)).fill(999)
{ const pts = TRAILS.flatMap(t => t.points.filter((_, i) => i % 3 === 0)); for(let j = 0; j < h / 4; j++) for(let i = 0; i < gapW; i++) { let b = 1e9; const x = x0 + (i + 0.5) * 8, z = z0 + (j + 0.5) * 8; for(const p of pts) b = Math.min(b, (p[0] - x) ** 2 + (p[1] - z) ** 2); gaps[j * gapW + i] = Math.sqrt(b) } }
export const trailGap = (x, z) => { const i = Math.floor((x - x0) / 8), j = Math.floor((z - z0) / 8); return i < 0 || j < 0 || i >= gapW || j * 4 >= h ? 999 : gaps[j * gapW + i] }
export const slope = (x, z, e = 1.5) => Math.hypot(sample(x + e, z) - sample(x - e, z), sample(x, z + e) - sample(x, z - e)) / (2 * e)
