// El plano de la isla: costa, biomas, sierras, charcas, sendas y lugares. Cálculo puro y sin alturas:
// lo usan el horneado del relieve (tools/bake-island.mjs) y el juego (wild.js).
// Si cambias algo de aquí que afecte al relieve, vuelve a hornear: npm run isla
import { coastZ } from './coast.js'

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const GRID = { x0: -820, z0: -1310, cell: 2, w: 1041, h: 761 }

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

// ── Biomas, 0..1 (gemelos en wildnodes.js)
export const VOLCANO = { x: 838, z: -778, r: 205, h: 158, crater: 31 }
export const aridity = (x, z) => step(158, 236, x + 20 * Math.sin(z * 0.021)) * step(-300, -372, z) * (1 - step(566, 626, x + 12 * Math.sin(z * 0.03))) * (1 - step(-775, -830, z))
export const coldness = (x, z) => step(-800, -884, z + 20 * Math.sin(x * 0.013)) * step(-340, -260, x) * (1 - step(560, 650, x))
export const ashes = (x, z) => 1 - step(175, 285, Math.hypot(x - VOLCANO.x, z - VOLCANO.z) + 22 * Math.sin(x * 0.027 + z * 0.019))
export const autumn = (x, z) => step(-236, -300, x) * step(-448, -500, z + 16 * Math.sin(x * 0.03)) * (1 - coldness(x, z))
export const golden = (x, z) => step(584, 640, x) * step(-540, -470, z)
export const farmland = (x, z) => step(-236, -300, x) * step(-500, -448, z)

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
