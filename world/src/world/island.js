// El plano de la isla: costa, biomas, sierras, charcas, sendas y lugares. Cálculo puro y sin alturas:
// lo usan el horneado del relieve (tools/bake-island.mjs) y el juego (wild.js).
// Si cambias algo de aquí que afecte al relieve, vuelve a hornear: npm run isla
import { coastZ } from './coast.js'

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const CORE = { x0: -820, z0: -1310, cell: 2, w: 1041, h: 761 } // la isla de siempre (tools/bake-island.mjs)
export const MEDIO = { x0: -1860, z0: -2830, cell: 2, w: 2081, h: 1521 } // con las tierras nuevas alrededor (tools/bake-grande.mjs)
// La isla enorme (isla.html): mismo juego, otro mapa. Sus biomas no son fórmulas, vienen pintados en el horneado (tools/enorme).
export const NUEVA = !!globalThis.__ISLA
export const GRID = NUEVA ? { x0: -11180, z0: -15776, cell: 4, w: 4921, h: 4681 } : { x0: -3908, z0: -2830, cell: 2, w: 3105, h: 1521 } // y con el Lejano Oeste (tools/bake-oeste.mjs)

// ── Costa: por el sur, la playa de siempre; el resto da la vuelta a la isla. En sentido antihorario visto en el mapa.
export const QUAY = { x0: 700, x1: 836, z: 109 }
const SOUTH = [-330, 640]
const ROUND = [[752, 144], [866, 108], [966, 22], [1062, -120], [1112, -262], [1088, -400], [1150, -560], [1128, -722], [1060, -880], [950, -992], [800, -1052], [640, -1112], [470, -1200], [280, -1168], [110, -1222], [-80, -1172], [-260, -1202], [-430, -1132], [-572, -1012], [-682, -862], [-702, -702], [-642, -562], [-702, -422], [-732, -272], [-692, -112], [-642, 18], [-528, 106], [-424, 142]]
export const COAST = (() =>
{
    const key = []; for(let x = SOUTH[0]; x <= SOUTH[1]; x += 5) key.push([x, coastZ(x), 0])
    // el resto, curva suave con calas y cabos
    const P = [[SOUTH[1] - 60, coastZ(SOUTH[1] - 60)], [SOUTH[1], coastZ(SOUTH[1])], ...ROUND, [SOUTH[0], coastZ(SOUTH[0])], [SOUTH[0] + 60, coastZ(SOUTH[0] + 60)]], curve = []
    for(let i = 1; i < P.length - 2; i++) { const [a, b, c, d] = [P[i - 1], P[i], P[i + 1], P[i + 2]], n = Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 5); for(let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; curve.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))) } }
    const n = curve.length, out = []
    curve.forEach((p, i) =>
    {
        const a = curve[Math.max(0, i - 1)], b = curve[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = i * 5, ends = step(0, 26, i) * step(0, 26, n - 1 - i)
        const o = (Math.sin(s * 0.021 + 1) * 15 + Math.sin(s * 0.047 + 4) * 9 + Math.sin(s * 0.093 + 2) * 4.5 + Math.sin(s * 0.19) * 1.6) * ends
        out.push([p[0] - (b[1] - a[1]) / l * o, p[1] + (b[0] - a[0]) / l * o])
    })
    // el muelle de Iron Bay corta la costa a cordel
    return [...key.slice(0, -1).map(p => [p[0], p[1]]), ...out].map(p => p[0] > QUAY.x0 && p[0] < QUAY.x1 && p[1] > 60 ? [p[0], QUAY.z] : p)
})()

// Biomas pintados, un punto cada 16 m: árido, frío, otoño (sobre 0,5) o ciénaga (bajo 0,5), secuoyas (sobre) o pradera dorada (bajo)
export const BIO = { cell: GRID.cell * 4, w: (GRID.w - 1) / 4 + 1, h: (GRID.h - 1) / 4 + 1, data: null }
const pinta = (x, z, c) => { if(!BIO.data) return 0; const u = Math.min(BIO.w - 1.001, Math.max(0, (x - GRID.x0) / BIO.cell)), v = Math.min(BIO.h - 1.001, Math.max(0, (z - GRID.z0) / BIO.cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = (j * BIO.w + i) * 4 + c, q = BIO.w * 4, D = BIO.data; return ((D[k] * (1 - a) + D[k + 4] * a) * (1 - b) + (D[k + q] * (1 - a) + D[k + q + 4] * a) * b) / 255 }
const alza = (v) => Math.max(0, v * 2 - 1), baja = (v) => Math.max(0, 1 - v * 2)
// ── Biomas, 0..1 (gemelos en wildnodes.js)
export const VOLCANO = NUEVA ? { x: 4920, z: -12836, r: 340, h: 372, crater: 100 } : { x: 838, z: -778, r: 205, h: 158, crater: 31 }
const badlands = (x, z) => step(1130, 1240, x + 20 * Math.sin(z * 0.021)) * step(-1080, -1190, z + 18 * Math.sin(x * 0.017)) // la tierra del Gran Cañón
// el Lejano Oeste: la Tierra Colorada, al sur, y los Montes de Ámbar, al norte. Nada de esto toca lo que hay al este de x = −1870
const ocaso = (x) => step(-1870, -1935, x)
const colorada = (x, z) => step(-1945, -2030, x + 20 * Math.sin(z * 0.021)) * step(-1470, -1390, z + 18 * Math.sin(x * 0.017))
export const ambar = (x, z) => NUEVA ? alza(pinta(x, z, 2)) : ocaso(x) * step(-1400, -1490, z + 18 * Math.sin(x * 0.017))
export const aridity = (x, z) => NUEVA ? pinta(x, z, 0) : Math.max(badlands(x, z), colorada(x, z), step(158, 236, x + 20 * Math.sin(z * 0.021)) * step(-300, -372, z) * (1 - step(566, 626, x + 12 * Math.sin(z * 0.03))) * (1 - step(-775, -830, z)))
// la nieve: el norte de la isla de siempre y, al otro lado de la bahía, lo que rodea la Sierra Blanca
export const coldness = (x, z) => { if(NUEVA) return pinta(x, z, 1); const old = step(-800, -884, z + 20 * Math.sin(x * 0.013)) * step(-340, -260, x) * (1 - step(560, 650, x)), t = step(-1230, -1330, z); if(!t) return old
    const d = Math.hypot((x - 150) * 0.86, z + 1960) + 44 * Math.sin(x * 0.011 + z * 0.006) + 26 * Math.sin(z * 0.019 - x * 0.008) + 9 * Math.sin(x * 0.047 + z * 0.039); return old + (1 - step(470, 640, d) - old) * t }
export const ashes = (x, z) => 1 - step(175, 285, Math.hypot(x - VOLCANO.x, z - VOLCANO.z) * (NUEVA ? 0.5 : 1) + 22 * Math.sin(x * 0.027 + z * 0.019))
export const autumn = (x, z) => NUEVA ? alza(pinta(x, z, 2)) : Math.max(ambar(x, z), step(-236, -300, x) * step(-860, -780, x) * step(-448, -500, z + 16 * Math.sin(x * 0.03)) * step(-1330, -1230, z) * (1 - coldness(x, z)))
export const golden = (x, z) => NUEVA ? baja(pinta(x, z, 3)) : step(584, 640, x) * step(-540, -470, z)
export const farmland = (x, z) => NUEVA ? 0 : (1 - ocaso(x)) * step(-236, -300, x) * step(-500, -448, z)

// ── Sierras: líneas de cumbre [x, z, empuje, media anchura]; la erosión hace el resto
export const RANGES = [
    [[-262, -190, 0.8, 58], [-206, -238, 0.85, 60], [-120, -292, 0.8, 66], [0, -288, 0.95, 70], [140, -284, 1, 70], [300, -286, 1, 70], [440, -292, 1.1, 78], [570, -270, 1.1, 84]],
    [[-300, -120, 0.6, 52], [-292, -230, 0.95, 66], [-300, -340, 1.15, 78], [-292, -470, 1.05, 70], [-276, -640, 0.95, 66], [-268, -770, 1.1, 80]],
    [[-262, 78, 0.32, 40], [-286, -60, 0.4, 46], [-300, -130, 0.6, 52]],
    [[-268, -770, 1.1, 82], [-330, -880, 1.5, 122], [-300, -990, 1.25, 105], [-420, -1000, 1.1, 98]],
    [[-268, -770, 1.1, 80], [-120, -806, 0.95, 70], [30, -800, 0.9, 66], [180, -800, 1, 68], [330, -806, 1.05, 70], [500, -800, 1.1, 76], [612, -742, 1, 74]],
    [[612, -742, 1, 74], [634, -620, 0.95, 62], [640, -470, 1.15, 78], [632, -330, 1.1, 74], [628, -190, 0.9, 62], [612, -80, 0.5, 46], [620, 40, 0.35, 42]],
    [[640, -470, 1.15, 80], [770, -506, 1.25, 98], [900, -500, 1.35, 108], [1010, -470, 0.95, 84]],
    [[-300, -430, 1.05, 72], [-420, -418, 0.95, 70], [-530, -432, 0.85, 66], [-620, -470, 0.6, 58]],
]
// puertos: donde la sierra baja para dejar paso [x, z, radio]
export const PASSES = [[24, -292, 62], [-290, 22, 58], [-286, -572, 60], [118, -802, 60], [616, -46, 62], [634, -610, 58], [-470, -424, 54], [702, -492, 50], [-300, -168, 40]]

// ── Al otro lado de la cordillera: mesetas, barranco, garganta y cerro
export const MESAS = [
    { x: 486, z: -608, r: 27, h: 33 }, { x: 507, z: -536, r: 19, h: 25 }, { x: 474, z: -440, r: 21, h: 22 }, { x: 306, z: -664, r: 27, h: 25 },
    { x: 388, z: -662, r: 23, h: 36 }, { x: 224, z: -536, r: 13, h: 17 }, { x: 437, z: -672, r: 13, h: 21 }, { x: 262, z: -432, r: 12, h: 13 },
]
// el Barranco Rojo: lo cruza el tren por un puente de caballetes; por las dos puntas se baja andando
export const CANYON = { x: 268, z0: -664, z1: -528, depth: 9.5 }
export const canyonX = (z) => CANYON.x + 9 * Math.sin(z * 0.052 + 1) + 3 * Math.sin(z * 0.13)
// la Cañada: garganta que une el Valle del Lago con el desierto
export const GORGE = { z0: -182, z1: -388 }
export const gorgeX = (z) => 337 + 17 * Math.sin((z + 182) * 0.031) + 5 * Math.sin((z + 182) * 0.083)
export const HILL = { x: -108, z: -702, h: 17 }

// ── Aguas quietas (null: a la altura del centro; 'orilla': a la del punto más bajo de su orilla)
export const PONDS = [
    { name: 'La Charca', x: -62, z: -536, r: 19, level: -0.12 }, { name: 'El Oasis', x: 392, z: -552, r: 13, level: -0.1 }, { name: 'El Ibón', x: 60, z: -302, r: 13, level: null },
    { name: 'Lago Carmín', x: -470, z: -742, r: 52, level: -0.1 }, { name: 'La Balsa', x: -548, z: -76, r: 15, level: -0.12 }, { name: 'Las Termas', x: 18, z: -962, r: 11, level: 'orilla' },
    { name: 'Alberca del Olivar', x: 846, z: -196, r: 11, level: -0.1 }, { name: 'Laguna del Norte', x: 330, z: -1040, r: 26, level: -0.1 },
]

// ── Rellanos. Los de cumbre se colocan solos en lo más alto de su entorno
export const PADS = [
    { name: 'refugio', x: 15, z: -291, r: 5.5, soft: 7, bare: true }, { name: 'mirador', x: 130, z: -275.4, r: 4.8, soft: 6, bare: true }, { name: 'ermita', x: -108, z: -705, r: 9, soft: 10, bare: true }, { name: 'acampada', x: 38.5, z: -295, r: 4.6, soft: 5, bare: true },
    { name: 'menhires', x: 430, z: -960, r: 15, soft: 14 }, { name: 'faro del norte', x: 236, z: -1118, r: 9, soft: 12 }, { name: 'molino alto', x: -470, z: -178, r: 4.5, soft: 12, bare: true }, { name: 'molino de en medio', x: -496, z: -168, r: 4.5, soft: 9, bare: true }, { name: 'molino chico', x: -449, z: -195, r: 4.5, soft: 9, bare: true },
    { name: 'puerto oeste', x: -646, z: -52, r: 12, soft: 14, zero: true }, { name: 'cala', x: 1000, z: -90, r: 17, soft: 46, zero: true }, { name: 'leñador', x: -398, z: -690, r: 13, soft: 12, zero: true },
]
export const SUMMITS = [
    { name: 'Pico Mayor', near: [-330, -880], reach: 90 }, { name: 'Peña del Águila', near: [470, -290], reach: 90 }, { name: 'La Centinela', near: [-300, -340], reach: 70 },
    { name: 'Cuchilla del Norte', near: [330, -806], reach: 80 }, { name: 'El Mirón', near: [890, -500], reach: 90 }, { name: 'Alto de Poniente', near: [-420, -418], reach: 60 },
]

// ── Sendas trazadas a mano (las de siempre)…
export const HAND = [
    ['Senda del Puerto', 1.15, [[8, -122], [5, -146], [13, -166], [24, -184], [37, -203], [21, -219], [40, -235], [23, -251], [38, -267], [30, -284], [24, -300], [6, -312], [24, -326], [6, -340], [20, -356], [8, -378], [-10, -400], [-40, -424], [-54, -450], [-52, -478], [-34, -496], [-8, -506]]],
    ['Senda de las Águilas', 0.95, [[38, -267], [55, -276], [74, -268], [92, -279], [110, -268], [130, -278], [150, -270], [168, -283], [186, -272], [207, -286], [228, -274], [250, -287], [270, -277], [262, -298], [290, -311], [267, -327], [297, -340], [279, -356], [309, -371], [335, -394]]],
    ['La Cañada', 1.5, [[337, -186], ...[-205, -225, -245, -265, -285, -305, -325, -345, -365, -385].map(z => [gorgeX(z), z]), [336, -410], [322, -436], [314, -458], [313, -482], [322, -500], [341, -512]]],
    ['Camino de las Dos Tierras', 1.4, [[-8, -506], [8, -510], [26, -513], [48, -518], [72, -527], [120, -537], [176, -528], [238, -505], [288, -505], [341, -512]]],
    ['Al Oasis', 1.1, [[341, -512], [362, -526], [376, -538], [381, -545]]],
    ['Al Barranco', 1.05, [[341, -512], [318, -530], [290, -528], ...[-538, -552, -575, -600, -625, -650].map(z => [canyonX(z), z === -538 ? -536 : z]), [262, -672]]],
    ['A la Charca', 1.0, [[-8, -506], [-24, -522], [-40, -526]]],
    ['Senda de la Ermita', 1.0, [[-40, -526], [-52, -566], [-66, -592], [-78, -618], [-62, -640], [-84, -654], [-70, -672], [-92, -684], [-104, -700]]],
    ['Vuelta al Lago Carmín', 1.0, [[-388, -670], [-402, -684], ...Array.from({ length: 17 }, (_, i) => { const a = 0.62 - i / 16 * 6.0; return [-470 + Math.cos(a - 1.4) * 69, -742 + Math.sin(a - 1.4) * 69] })]],
]
// …y las que busca el horneado: por dónde pasar, y él encuentra el paso con menos cuesta (`@` = cumbre)
export const FOUND = [
    ['Camino de la Vega', 1.5, [[-112, 62], [-190, 44], [-290, 22], [-404, 14]]],
    ['Vereda de los Molinos', 1.3, [[-404, 14], [-470, -60], [-520, -152], [-462, -186]]],
    ['Vereda de la Lavanda', 1.2, [[-462, -186], [-424, -268]]],
    ['Al Puerto Viejo', 1.3, [[-404, 14], [-520, -20], [-640, -50]]],
    ['Paso del Cierzo', 1.2, [[-424, -268], [-470, -424], [-500, -560]]],
    ['Camino Rojo', 1.3, [[-52, -478], [-190, -552], [-286, -572], [-400, -580], [-500, -560]]],
    ['Al Leñador', 1.1, [[-400, -580], [-388, -670]]],
    ['Camino del Hielo', 1.2, [[70, -527], [100, -690], [118, -802], [130, -890], [150, -934]]],
    ['A las Termas', 1.0, [[150, -934], [38, -950]]],
    ['A los Menhires', 1.0, [[150, -934], [300, -960], [414, -960]]],
    ['Al Faro del Norte', 1.0, [[150, -934], [200, -1030], [236, -1108]]],
    ['Camino de Levante', 1.5, [[429, 5], [430, -9], [502, -92], [616, -78], [742, -110]]],
    ['A Cala Azul', 1.3, [[742, -110], [820, -122], [910, -124], [994, -100]]],
    ['A Iron Bay', 1.5, [[742, -110], [704, -60], [699, -40], [698, 10]]],
    ['A Golden Wheat', 1.1, [[-404, 14], [-446, 88]]],
    ['A Old Harbor', 1.1, [[-520, -20], [-576, -29]]],
    ['A Sundown', 1.1, [[-520, -156], [-606, -201]]],
    ['A Red Maple', 1.1, [[-500, -564], [-614, -605]]],
    ['A Crimson Lake', 1.0, [[-539, -752], [-594, -775]]],
    ['A White Hollow', 1.1, [[150, -934], [162, -987]]],
    ['A Standing Stones', 1.0, [[424, -972], [434, -1020]]],
    ['Ladera de Fuego', 1.0, [[1030, -838], [980, -640], [860, -590], [730, -660]]],
    ['A Olive Ridge', 1.1, [[792, -330], [1046, -310]]],
    ['Entre viñas', 1.2, [[742, -110], [800, -210], [792, -330]]],
    ['Puerto de Ceniza', 1.2, [[792, -330], [702, -492], [690, -600], [730, -660]]],
    ['Paso del Fuego', 1.2, [[405, -500], [560, -580], [634, -610], [690, -600]]],
    ['Subida al Volcán', 1.0, [[730, -660], '@volcan']],
    ['Subida al Pico Mayor', 0.95, [[-434, -801], '@Pico Mayor']],
    ['Subida a la Peña del Águila', 0.95, [[357, -140], [400, -168], [440, -190], '@Peña del Águila']],
    ['Subida a La Centinela', 0.95, [[-424, -268], '@La Centinela']],
    ['Subida a la Cuchilla', 0.95, [[130, -890], '@Cuchilla del Norte']],
    ['Subida a El Mirón', 0.95, [[792, -330], '@El Mirón']],
    ['Subida al Alto de Poniente', 0.95, [[-470, -424], '@Alto de Poniente']],
]

// ══ Las tierras nuevas ══ Rodean la isla de siempre por el oeste, el norte y el este, con canales de mar en medio y tres
// istmos. Poca cosa construida a propósito: cuatro pueblos, caminos y mucho campo. Aquí no llega el tren.
const suaviza = (L, amps) => L.map((P, q) =>
{
    // curva suave con calas y cabos, un punto cada 6 m
    const m = P.length, out = [], amp = amps[q]; let s = q * 700
    for(let i = 0; i < m; i++)
    {
        const [a, b, c, d] = [P[(i + m - 1) % m], P[i], P[(i + 1) % m], P[(i + 2) % m]], n = Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 6), at = (t, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
        for(let k = 0; k < n; k++) { const t = k / n, x = at(t, 0), z = at(t, 1), ux = at(t + 0.01, 0) - x, uz = at(t + 0.01, 1) - z, l = Math.hypot(ux, uz) || 1, o = amp * (Math.sin(x * 0.012 + z * 0.009 + q) * 26 + Math.sin(x * 0.031 - z * 0.027) * 13 + Math.sin(x * 0.083 + z * 0.071) * 5); s += 6; out.push([x - uz / l * o, z + ux / l * o]) }
    }
    return out
})
export const LANDS = suaviza([
    // Poniente: ciénaga y praderas
    [[-905, 10], [-868, -200], [-905, -400], [-902, -640], [-880, -900], [-930, -1150], [-965, -1400], [-1000, -1700], [-1250, -1850], [-1560, -1780], [-1715, -1600], [-1770, -1300], [-1735, -900], [-1785, -520], [-1700, -140], [-1430, 80], [-1110, 105]],
    // el norte: secuoyas, la Sierra Blanca y el Gran Cañón
    [[-1000, -1500], [-600, -1425], [-250, -1395], [80, -1375], [350, -1430], [700, -1365], [1000, -1295], [1400, -1350], [1760, -1480], [2050, -1680], [2140, -2050], [1930, -2480], [1500, -2680], [1000, -2610], [600, -2720], [200, -2650], [-200, -2725], [-600, -2610], [-1000, -2680], [-1400, -2500], [-1620, -2150], [-1500, -1750]],
    // levante: los llanos
    [[1290, 70], [1262, -200], [1335, -430], [1310, -700], [1335, -950], [1250, -1200], [1400, -1500], [1800, -1600], [2130, -1400], [2205, -1000], [2130, -600], [2195, -250], [2050, 15], [1650, 100]],
    // istmos
    [[-590, -440], [-760, -462], [-960, -430], [-1000, -530], [-960, -625], [-770, -596], [-590, -640]],
    [[548, -1050], [560, -1200], [530, -1420], [660, -1480], [790, -1420], [752, -1220], [748, -1040]],
    [[1040, -260], [1190, -302], [1340, -250], [1390, -360], [1340, -462], [1200, -428], [1040, -430]],
], [1, 1, 1, 0.35, 0.35, 0.35])
// ríos anchos que entran del mar [x, z, semiancho]; el agua es la misma del mar
export const RIAS = [
    { name: 'Río Colorado', points: [[2230, -1730, 34], [2090, -1770, 22], [1985, -1820, 17], [1880, -1920, 15], [1760, -1880, 14], [1650, -1965, 13], [1530, -1900, 12], [1425, -1990, 10], [1320, -1965, 8], [1245, -2050, 5]] },
    { name: 'Río de los Llanos', points: [[2260, -430, 30], [2090, -470, 17], [1950, -430, 13], [1830, -500, 11], [1700, -455, 9], [1580, -520, 7], [1490, -480, 4]] },
    { name: 'Caño Grande', points: [[-1840, -600, 34], [-1680, -640, 18], [-1560, -590, 13], [-1450, -660, 11], [-1330, -620, 10], [-1220, -700, 8], [-1130, -660, 5]] },
    { name: 'Caño Chico', points: [[-1560, -590, 9], [-1520, -500, 8], [-1440, -450, 7], [-1410, -370, 4]] },
    { name: 'Río de las Secuoyas', points: [[-770, -2700, 30], [-800, -2540, 16], [-740, -2420, 12], [-820, -2300, 10], [-790, -2180, 8], [-880, -2080, 4]] },
]
// lo que excava el Río Colorado: una meseta alta partida por el cañón
export const PLATEAU = { x: 1640, z: -1960, rx: 500, rz: 430, h: 52 }
// cuánto de río tiene un punto: 1 en su cauce y sus orillas, 0 en mar abierto y tierra adentro
export function river(x, z)
{
    if(NUEVA) return 0
    let best = 0; for(const { points: P } of RIAS) for(let i = 0; i < P.length - 1; i++)
    {
        const [ax, az, ar] = P[i], [bx, bz, br] = P[i + 1]; if(x < Math.min(ax, bx) - 90 || x > Math.max(ax, bx) + 90 || z < Math.min(az, bz) - 90 || z > Math.max(az, bz) + 90) continue
        const ux = bx - ax, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))), r = ar + (br - ar) * t, v = (1 - step(r + 14, r + 46, Math.hypot(ax + ux * t - x, az + uz * t - z))) * (1 - step(18, 30, r)); if(v > best) best = v
    }
    return best
}
export const marsh = (x, z) => NUEVA ? baja(pinta(x, z, 2)) : (1 - ocaso(x)) * step(-860, -930, x + 24 * Math.sin(z * 0.017)) * step(-1010, -870, z + 46 * Math.sin(x * 0.013) + 18 * Math.sin(x * 0.037)) * (1 - step(-360, -290, z + 20 * Math.sin(x * 0.014)))
export const redwood = (x, z) => NUEVA ? alza(pinta(x, z, 3)) : (1 - ocaso(x)) * step(-420, -520, x) * step(-1420, -1500, z)
export const NEW_RANGES = [
    [[-420, -1720, 0.7, 95], [-200, -1900, 1.3, 150], [60, -2050, 1.75, 185], [330, -2080, 1.7, 180], [560, -1980, 1.25, 145], [780, -1820, 0.8, 100]],
    [[60, -2050, 1.5, 150], [-40, -2350, 1.2, 130], [-200, -2520, 0.8, 95]],
    [[330, -2080, 1.4, 140], [420, -1830, 0.9, 105], [400, -1650, 0.4, 70]],
    [[-1450, -2230, 0.5, 120], [-1200, -2380, 0.7, 120], [-960, -2400, 0.7, 110]], [[-640, -2350, 0.7, 110], [-560, -2130, 0.65, 100]],
    [[-1660, -1380, 0.6, 95], [-1400, -1300, 0.9, 110], [-1130, -1340, 0.7, 95]],
    [[1350, -900, 0.5, 85], [1600, -860, 0.95, 110], [1850, -880, 0.95, 110], [2080, -850, 0.5, 85]],
    [[820, -2300, 0.5, 110], [1000, -2380, 0.6, 110]],
]
export const NEW_PASSES = [[-1330, -1300, 80], [1480, -880, 80], [-300, -1780, 60], [1960, -860, 60]]
export const NEW_PONDS = [
    { name: 'Laguna Negra', x: -1240, z: -520, r: 30, level: -0.1 }, { name: 'Ojo de Garza', x: -1030, z: -790, r: 22, level: -0.1 }, { name: 'Poza Honda', x: -1560, z: -790, r: 24, level: -0.1 }, { name: 'El Lodazal', x: -1330, z: -850, r: 17, level: -0.1 }, { name: 'Charca de las Ranas', x: -1600, z: -450, r: 18, level: -0.1 },
    { name: 'Lago Blanco', x: 170, z: -1660, r: 44, level: null }, { name: 'Abrevadero', x: 1880, z: -190, r: 20, level: -0.1 },
]
// pueblos: el llano donde se levantan (las casas, en config.js)
export const TOWNS = [{ x: 1700, z: -250, r: 50 }, { x: -1150, z: -1960, r: 48 }, { x: -1340, z: -220, r: 48 }, { x: 60, z: -1510, r: 44 }]
export const NEW_SUMMITS = [{ name: 'Pico Blanco', near: [190, -2070], reach: 170 }, { name: 'Alto del Cañón', near: [1580, -1770], reach: 40 }]
// puentes de las tierras nuevas: de orilla a orilla (Puentes.js); las sendas acaban justo en sus puntas
export const BRIDGES = [
    { name: 'Puente Largo', a: [1770.9, -460.5], b: [1759.1, -494.5], w: 3, rise: 1.25 },
    { name: 'Puente del Colorado', a: [1464, -1929.8], b: [1490, -1960.2], w: 2.6, rise: 1.3, truss: true },
    { name: 'Puente de los Caños', a: [-1264.4, -645.4], b: [-1285.6, -674.6], w: 2.6, rise: 1.05 },
    { name: 'Puente de las Secuoyas', a: [-763.4, -2348.9], b: [-796.6, -2371.1], w: 2.8, rise: 1.35, truss: true },
]
export const NEW_TRAILS = [
    ['Camino de los Llanos', 1.6, [[1027, -305], [1038, -333], [1068, -338], [1200, -365], [1420, -330], [1682, -262]]],
    ['Camino del Cañón', 1.4, [[1700, -268], [1560, -400], [1450, -560], [1480, -880], [1500, -1150], [1450, -1420]]],
    ['Vereda del Borde', 1.1, [[1450, -1420], [1540, -1600], [1580, -1770]]],
    ['Bajada al Colorado', 1.0, [[1580, -1770], [1500, -1840], [1470, -1912], [1464, -1929.8]]],
    ['Camino del Norte', 1.5, [[436, -1006], [449, -1020], [459, -1051], [560, -1085], [650, -1200], [655, -1400], [420, -1490], [80, -1512]]],
    ['Camino de Levante Alto', 1.3, [[655, -1400], [1000, -1420], [1300, -1440], [1450, -1420]]],
    ['Camino de las Secuoyas', 1.4, [[60, -1525], [-250, -1540], [-560, -1600], [-900, -1850], [-1132, -1950]]],
    ['Camino de Poniente', 1.4, [[-1150, -1942], [-1250, -1600], [-1330, -1300], [-1200, -1000], [-1130, -850], [-1060, -560]]],
    ['Paso del Istmo', 1.5, [[-598, -578], [-608, -575], [-634, -570], [-760, -535], [-960, -530], [-1060, -560]]],
    ['Camino de la Ciénaga', 1.4, [[-1060, -560], [-1080, -400], [-1200, -300], [-1322, -232]]],
    ['Vuelta al Lago Blanco', 1.0, [[60, -1525], [110, -1600]]],
    ['Subida al Pico Blanco', 1.0, [[110, -1600], [40, -1780], '@Pico Blanco']],
    ['Camino del Puente Largo', 1.3, [[1700, -268], [1745, -390], [1773, -454], [1770.9, -460.5]]],
    ['Camino de la Sierra Rubia', 1.3, [[1759.1, -494.5], [1757, -502], [1690, -640], [1560, -760], [1480, -880]]],
    ['Subida a la Mesa Alta', 1.0, [[1490, -1960.2], [1495, -1967], [1560, -2060], [1610, -2210]]],
    ['Senda de los Caños', 1.2, [[-1080, -400], [-1190, -590], [-1260, -639], [-1264.4, -645.4]]],
    ['Senda de los Juncos', 1.2, [[-1285.6, -674.6], [-1290, -681], [-1270, -800], [-1200, -1000]]],
    ['Senda del Río', 1.2, [[-1132, -1950], [-1000, -2150], [-803, -2375.5], [-796.6, -2371.1]]],
    ['Vereda Alta', 1.1, [[-763.4, -2348.9], [-757, -2344.5], [-640, -2200], [-560, -1900], [-560, -1600]]],
]

// ══ El Lejano Oeste ══ Más allá de la ciénaga y de las secuoyas: un desierto de torres de piedra y unos montes en otoño perpetuo. Dos pueblos
// pequeños, caminos y nada más. Lo hornea tools/bake-oeste.mjs sin tocar lo de antes.
export const OESTE = suaviza([
    // la Tierra Colorada
    [[-2060, -90], [-2010, -330], [-2070, -560], [-2030, -800], [-2060, -1060], [-2230, -1260], [-2560, -1330], [-2900, -1290], [-3240, -1370], [-3560, -1230], [-3730, -950], [-3690, -600], [-3760, -280], [-3560, 0], [-3150, 70], [-2760, 20], [-2380, 80]],
    // los Montes de Ámbar
    [[-2090, -1700], [-2040, -2010], [-2100, -2330], [-2330, -2590], [-2720, -2650], [-3100, -2560], [-3440, -2640], [-3690, -2420], [-3740, -2060], [-3600, -1740], [-3260, -1610], [-2900, -1660], [-2540, -1590], [-2280, -1540]],
    // istmos: a la ciénaga, a las secuoyas y entre los dos
    [[-1690, -770], [-1860, -800], [-2100, -760], [-2140, -900], [-2080, -1010], [-1860, -960], [-1680, -980]],
    [[-1560, -2070], [-1760, -2110], [-2000, -2060], [-2160, -2090], [-2150, -2230], [-1990, -2250], [-1760, -2230], [-1560, -2220]],
    [[-2960, -1200], [-2990, -1450], [-2950, -1760], [-2760, -1770], [-2740, -1460], [-2770, -1200]],
], [1, 1, 0.3, 0.3, 0.4])
export const OESTE_RIAS = [
    { name: 'Río Ámbar', points: [[-3860, -2230, 32], [-3700, -2210, 20], [-3560, -2270, 15], [-3420, -2200, 13], [-3290, -2260, 11], [-3160, -2190, 9], [-3040, -2230, 6], [-2950, -2200, 4]] },
    { name: 'Rambla Colorada', points: [[-2420, 170, 26], [-2450, 40, 14], [-2400, -90, 10], [-2470, -200, 7], [-2430, -300, 4]] },
]
export const OESTE_SIERRAS = [
    [[-3480, -1900, 0.5, 95], [-3300, -2010, 0.9, 120], [-3080, -1960, 1.05, 125], [-2860, -1900, 0.75, 105]],
    [[-3560, -2480, 0.5, 90], [-3300, -2440, 0.85, 110], [-3020, -2430, 1.0, 120], [-2740, -2460, 0.8, 110], [-2460, -2430, 0.55, 95]],
    [[-2360, -1760, 0.45, 85], [-2300, -1920, 0.6, 90], [-2260, -2060, 0.35, 70]],
    [[-3620, -420, 0.5, 90], [-3520, -700, 0.85, 115], [-3540, -960, 0.6, 95]],
]
export const OESTE_PASOS = [[-3200, -1990, 70], [-2580, -2450, 70], [-3530, -820, 60]]
// las Torres: columnas y mesetas de arenisca sobre su cono de derrubios [centro, radio de arriba, altura, alargada, giro]
export const TORRES = [
    { x: -2520, z: -640, r: 44, h: 92, e: 1.5, a: 0.3 }, { x: -2690, z: -760, r: 21, h: 84, e: 1.1, a: 0 }, { x: -2745, z: -745, r: 9, h: 76, e: 1, a: 0 }, { x: -2380, z: -820, r: 30, h: 70, e: 1.3, a: 1.1 },
    { x: -2620, z: -980, r: 58, h: 96, e: 1.7, a: 0.7 }, { x: -2860, z: -1010, r: 26, h: 88, e: 1.2, a: 2 }, { x: -3060, z: -860, r: 50, h: 102, e: 1.4, a: 1.7 }, { x: -3130, z: -700, r: 13, h: 80, e: 1, a: 0 },
    { x: -3260, z: -1090, r: 36, h: 74, e: 1.6, a: 0.2 }, { x: -2260, z: -470, r: 24, h: 58, e: 1.2, a: 0.9 }, { x: -3230, z: -420, r: 34, h: 66, e: 1.5, a: 2.4 }, { x: -3330, z: -170, r: 22, h: 52, e: 1.2, a: 0.5 },
    { x: -2640, z: -300, r: 11, h: 60, e: 1, a: 0 }, { x: -2690, z: -270, r: 17, h: 66, e: 1.3, a: 1 },
]
export const OESTE_CHARCAS = [
    { name: 'Lago Ámbar', x: -2660, z: -2150, r: 64, level: -0.1 }, { name: 'Ibón de los Alerces', x: -3180, z: -2110, r: 18, level: null }, { name: 'Laguna del Ciervo', x: -2420, z: -2280, r: 26, level: -0.1 }, { name: 'La Tinaja', x: -2890, z: -560, r: 15, level: -0.1 },
]
export const OESTE_PUEBLOS = [{ x: -2960, z: -330, r: 50 }, { x: -2500, z: -2010, r: 48 }]
export const OESTE_CUMBRES = [{ name: 'Alto de los Alerces', near: [-3060, -1960], reach: 130 }]
export const OESTE_SENDAS = [
    ['Paso del Ocaso', 1.4, [[-1200, -1000], [-1480, -960], [-1720, -880], [-1960, -880], [-2180, -900]]],
    ['Camino de las Torres', 1.4, [[-2180, -900], [-2460, -880], [-2560, -790], [-2780, -640], [-2940, -470], [-2960, -350]]],
    ['Camino de la Costa Roja', 1.2, [[-2960, -350], [-2780, -210], [-2560, -190], [-2330, -330], [-2190, -620], [-2180, -900]]],
    ['Camino del Sol Poniente', 1.2, [[-2980, -340], [-3160, -290], [-3390, -300], [-3420, -560], [-3300, -900], [-3000, -1160], [-2860, -1220]]],
    ['Paso de los Dos Colores', 1.4, [[-2560, -790], [-2500, -1080], [-2760, -1130], [-2860, -1220], [-2860, -1480], [-2820, -1720]]],
    ['Camino de Ámbar', 1.4, [[-2820, -1720], [-2620, -1800], [-2510, -1990]]],
    ['Camino de los Alerces', 1.3, [[-1174, -1945], [-1330, -2080], [-1560, -2150], [-1850, -2160], [-2150, -2150], [-2380, -2120], [-2490, -2020]]],
    ['Vuelta al Lago Ámbar', 1.0, [[-2520, -2020], [-2660, -2050], [-2770, -2150], [-2660, -2255], [-2550, -2160], [-2520, -2020]]],
    ['Senda del Río Ámbar', 1.1, [[-2770, -2150], [-2920, -2160], [-3040, -2120], [-3250, -2130], [-3480, -2110]]],
    ['Subida a los Alerces', 1.0, [[-3040, -2120], '@Alto de los Alerces']],
]
export const TODAS = [...LANDS, ...OESTE]
