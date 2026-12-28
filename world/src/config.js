// Disposición del mundo. Todas las distancias están en metros.
// en la isla enorme (isla.html) solo existe, de partida, lo que hay en el valle
export const enValle = (l) => globalThis.__ISLA ? l.filter(q => q.x > -215 && q.x < 575 && q.z > -215 && q.z < 175) : l
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 200
// El Valle del Lago: se abre al este del valle original (ver world/bounds.js)
export const EAST = { x0: 235, x1: 385, z: -20, r: 178 }

export const CABIN = { x: 0, z: -24 }

// Casas (modelos en blender/build_village.py). Las del pueblo miran a la plaza; las de fuera, al centro de su aldea.
const facing = (h, cx = 0, cz = 0) => ({ ...h, rot: Math.atan2(cx - h.x, cz - h.z) })
const SMOKE = { house_barn: null, house_timber: [2.5, 9.0, -0.9], house_brick: [-2.6, 6.9, -0.6], house_mill: null, house_stone: [-3.0, 7.0, -0.2] }
const house = (id, x, z, cx, cz) => facing({ id, x, z, smoke: SMOKE[id] }, cx, cz)

export const HOUSES = enValle([
    house('house_timber', 31, -18), house('house_brick', 27, 24), house('house_mill', -39, 15), house('house_stone', -34, -13),
    // granja del oeste
    house('house_stone', -128, 58, -112, 62), house('house_mill', -110, 84, -112, 62), house('house_brick', -96, 56, -112, 62),
    house('house_barn', -134, 84, -112, 62),
    // granja del sur
    house('house_barn', -28, 112, -16, 92), house('house_stone', -4, 82, -16, 92),
    // aldea del este
    house('house_timber', 118, 84, 120, 66), house('house_brick', 138, 62, 120, 66), house('house_stone', 104, 58, 120, 66),
    // molino del norte
    house('house_mill', 24, -132, 8, -122), house('house_timber', -10, -136, 8, -122),
    // Villa del Lago, en la orilla oeste
    house('house_timber', 241, 22, 262, 6), house('house_brick', 239, -8, 262, 6), house('house_stone', 285, 24, 262, 6), house('house_timber', 281, -15, 262, 6),
    // La Bodega, entre viñas, en la orilla este
    house('house_barn', 453, 11, 429, 5), house('house_stone', 405, 19, 429, 5), house('house_brick', 408, -14, 429, 5),
    // Los Molinos, al nordeste
    house('house_mill', 447, -105, 425, -92), house('house_mill', 401, -104, 425, -92), house('house_timber', 449, -78, 425, -92),
    // Prado Alto, al otro lado de la cordillera
    house('house_stone', -32, -514, -8, -506), house('house_timber', 16, -530, -8, -506), house('house_barn', -20, -534, -8, -506),
    // La Vega, a poniente: Granja La Espiga, Los Girasoles y La Lavanda
    house('house_brick', -424, -6, -404, 14), house('house_barn', -384, -10, -404, 14), house('house_timber', -426, 34, -404, 14),
    house('house_stone', -544, -150, -520, -156), house('house_barn', -508, -182, -520, -156),
    house('house_timber', -446, -284, -424, -272), house('house_barn', -404, -294, -424, -272),
    // Bosque Rojo: Granja Calabaza
    house('house_timber', -520, -546, -500, -564), house('house_barn', -478, -546, -500, -564),
    // Costa Fría: Aldea Blanca
    house('house_stone', 128, -950, 150, -934), house('house_timber', 172, -952, 150, -934), house('house_stone', 150, -912, 150, -934),
    // Los Olivares: el cortijo y Viña Vieja
    house('house_brick', 720, -128, 742, -110), house('house_barn', 764, -130, 742, -110), house('house_stone', 742, -84, 742, -110),
    house('house_stone', 768, -340, 792, -334), house('house_barn', 814, -350, 792, -334),
    // ── Las tierras nuevas ── Los Llanos (levante), Secuoya (noroeste), La Ciénaga (poniente) y Nevada Alta (norte)
    house('house_timber', 1678, -272, 1700, -250), house('house_barn', 1728, -270, 1700, -250), house('house_brick', 1726, -230, 1700, -250), house('house_stone', 1676, -228, 1700, -250),
    house('house_timber', -1174, -1980, -1150, -1960), house('house_mill', -1126, -1984, -1150, -1960), house('house_timber', -1128, -1936, -1150, -1960), house('house_barn', -1176, -1938, -1150, -1960),
    house('house_timber', -1364, -240, -1340, -220), house('house_stone', -1316, -200, -1340, -220), house('house_barn', -1362, -196, -1340, -220),
    house('house_stone', 38, -1530, 60, -1510), house('house_timber', 82, -1530, 60, -1510), house('house_stone', 60, -1486, 60, -1510),
    // ── El Lejano Oeste ── Dos Torres, en la Tierra Colorada, y Alerce, junto al Lago Ámbar
    house('house_stone', -2984, -352, -2960, -330), house('house_barn', -2932, -350, -2960, -330), house('house_stone', -2936, -308, -2960, -330), house('house_timber', -2986, -308, -2960, -330),
    house('house_timber', -2524, -2032, -2500, -2010), house('house_mill', -2474, -2034, -2500, -2010), house('house_timber', -2476, -1986, -2500, -2010), house('house_barn', -2526, -1988, -2500, -2010),
])

export const HAMLETS = enValle([
    { name: 'Granja del oeste', x: -112, z: 62 },
    { name: 'Aldea del este', x: 120, z: 66 },
    { name: 'Molino del norte', x: 8, z: -122 },
    { name: 'Granja del sur', x: -16, z: 92 },
    { name: 'Villa del Lago', x: 262, z: 6 },
    { name: 'La Bodega', x: 429, z: 5 },
    { name: 'Los Molinos', x: 425, z: -92 },
    { name: 'Prado Alto', x: -8, z: -506 },
    { name: 'Granja La Espiga', x: -404, z: 14 },
    { name: 'Los Girasoles', x: -520, z: -156 },
    { name: 'La Lavanda', x: -424, z: -272 },
    { name: 'Granja Calabaza', x: -500, z: -564 },
    { name: 'Aldea Blanca', x: 150, z: -934 },
    { name: 'Cortijo del Olivar', x: 742, z: -110 },
    { name: 'Viña Vieja', x: 792, z: -334 },
    { name: 'Los Llanos', x: 1700, z: -250 }, { name: 'Secuoya', x: -1150, z: -1960 }, { name: 'La Ciénaga', x: -1340, z: -220 }, { name: 'Nevada Alta', x: 60, z: -1510 },
    { name: 'Dos Torres', x: -2960, z: -330 }, { name: 'Alerce', x: -2500, z: -2010 },
])

// La estación: eje del edificio. Vía 1 a z + 9,4; andén de 62 m, de x − 31 a x + 31 (medidas en estacion/README.md)
export const STATION = { x: -15, z: 39.1 }

// Vía del tren: un circuito por los dos valles que, por el norte, atraviesa la cordillera por dos túneles
// y da la vuelta al otro lado: primero el desierto y luego el prado.
// Recta a la altura de la estación del pueblo (z = STATION.z + 9,4). Los túneles van rectos, de norte a sur.
const TRACK_POINTS = [
    [-45, 48.5], [-30, 48.5], [-10, 48.5], [10, 48.5], [22, 48.5], [32, 48.2], [60, 45], [96, 36], [130, 36], [170, 41], [212, 48], [256, 50], [302, 47], [350, 44], [400, 45],
    [446, 41], [480, 27], [508, 0], [540, -31], [580, -46.5], [620, -46], [656, -34.5], [690, -25.5], [712, -24], [742, -24], [772, -24], [806, -23], [844, -19], [880, -26], [903, -50], [904, -82], [882, -103], [852, -100],
    [833, -78], [821, -54], [803, -35.5], [778, -29], [742, -28.5], [712, -28.5], [690, -30], [656, -39], [620, -50.5], [580, -51.5], [549, -56], [518, -76], [491, -99], [466, -117], [441, -123.5], [424, -124], [406, -121.5], [388, -115], [370, -109.5], [350, -108], [330, -108], [310, -108], [292, -108],
    [252, -111], [222, -117], [199, -134], [187, -158], [184, -184], [184, -230], [184, -290], [184, -350], [184, -384],
    [192, -418], [216, -450], [255, -468], [300, -473], [345, -471], [390, -478], [424, -500], [439, -535], [431, -572], [402, -599], [360, -611], [315, -608], [270, -600], [225, -601], [180, -611], [130, -621],
    [80, -618], [30, -607], [-20, -600], [-70, -592], [-108, -568], [-121, -530], [-108, -492], [-72, -468], [-30, -458], [14, -451], [54, -436], [80, -412], [92, -382],
    [92, -350], [92, -290], [92, -230], [92, -188], [88, -160], [74, -132], [52, -112], [24, -103], [-10, -104], [-55, -112], [-104, -99], [-145, -63], [-163, -24], [-152, 12], [-126, 28],
    [-96, 33.5], [-72, 44], [-52, 48.3],
]
// La línea de la isla: sale de la ciudad hacia la playa y la rodea entera por la costa, siempre a ras de mar; en el cabo del
// noroeste va por un malecón al pie del acantilado. Trazado buscado por donde menos hay que cavar.
const RING_POINTS = [
    [620.5, 125.7], [580.7, 131.1], [540.4, 130.6], [500.1, 130.5], [459.8, 130.5], [419.5, 130.5], [379.3, 130.5], [339, 130.5], [298.7, 130.5], [258.4, 130.5], [218.1, 130.5], [177.8, 130.5], [137.5, 130.5], [97.2, 130.5], [56.9, 130.5], [16.6, 130.5],
    [-23.7, 130.5], [-64, 130.6], [-104.3, 130.2], [-144.5, 128.2], [-184.8, 127.9], [-225.1, 128], [-265.4, 128], [-305.7, 128], [-346, 129.3], [-386.2, 127.4], [-424.1, 114.3], [-459.3, 94.7], [-491.9, 71], [-523.4, 45.9], [-555.5, 21.7], [-576, -12.7],
    [-590.9, -50.1], [-610.2, -85.5], [-624.8, -122.7], [-620.6, -162.5], [-612.4, -201.9], [-615.4, -241.9], [-626.8, -280.5], [-642.2, -317.8], [-656.5, -355.4], [-665.6, -394.7], [-675, -433.8], [-672.1, -473.7], [-656.5, -510.7], [-635.5, -545.1], [-618.1, -581.3], [-623.3, -620.5],
    [-634.5, -658.9], [-625.9, -697.9], [-608.1, -734.1], [-599.8, -773], [-607.9, -812.4], [-614, -852.1], [-606.6, -891.5], [-592.4, -929.2], [-578.8, -967.1], [-562.8, -1004.1], [-544.1, -1039.8], [-519.4, -1071.5], [-486.3, -1094.2], [-450.1, -1111.9], [-412.4, -1126.1], [-373.1, -1135.1],
    [-334.9, -1147.5], [-296.3, -1159], [-257, -1153.2], [-220.2, -1136.8], [-184.1, -1118.9], [-149.6, -1098], [-115.3, -1076.9], [-78, -1062.2], [-38.1, -1065], [1.1, -1073.5], [39.2, -1061.9], [72.5, -1039.3], [105.4, -1016], [141.7, -998.8], [180.8, -989.3], [220.9, -985.7],
    [261.2, -985.1], [301.5, -985.7], [341.3, -991.5], [379.3, -1004.6], [417.3, -1018.2], [453.6, -1035.6], [492.6, -1045.2], [532.8, -1045.4], [572.9, -1041.6], [613.2, -1041.2], [653.1, -1046.3], [693.2, -1046.1], [731.4, -1033.3], [768.3, -1017.3], [807.4, -1007.5], [845.8, -995.5],
    [881.9, -977.7], [915.4, -955.4], [945.1, -928.2], [971.5, -897.7], [1000.8, -870.2], [1032.5, -845.2], [1063.5, -819.6], [1087.5, -787.5], [1097.9, -748.8], [1094.7, -708.7], [1089.6, -668.8], [1099, -630], [1116.8, -593.9], [1125.9, -554.8], [1126.4, -514.6], [1112, -477.5],
    [1083.8, -448.8], [1057, -418.8], [1046.1, -380.8], [1053.4, -341.2], [1053.9, -301.1], [1044.7, -261.9], [1034.2, -223], [1017, -186.8], [992.3, -155], [974.4, -119], [963.6, -80.2], [953.3, -41.4], [928.1, -10.4], [891.7, 5.7], [851.7, 3.1], [832, -2.5],
    [812, -8], [795, -11.2], [782, -12], [746, -12], [712, -12], [697, -8.8], [686.4, -0.6], [680.5, 12], [677.6, 29.5], [674.8, 69.5], [668, 90], [654.3, 107],
]
// Los dos túneles: rectos y paralelos al eje z. z0 es la boca del valle y z1 la del otro lado.
export const TUNNELS = globalThis.__ISLA ? [] : [
    { name: 'Túnel del Desierto', x: 184, z0: -204, z1: -356, year: 1897 },
    { name: 'Túnel del Prado', x: 92, z0: -206, z1: -354, year: 1899 },
]

// Paradas del tren, con nombres del Viejo Oeste: la estación grande (main) y un apeadero por aldea
const HALTS = [
    { name: 'Coyote Junction', x: 0, z: 30, main: true },
    { name: 'Rancho Bravo', x: -112, z: 62 },
    { name: 'Dry Gulch', x: 120, z: 66 },
    { name: 'Broken Wheel', x: 8, z: -122 },
    { name: 'Silver Lake', x: 262, z: 6 },
    { name: 'Whiskey Creek', x: 427, z: 6 },
    { name: 'Iron Bay', x: 746, z: -12, city: true }, // ida: vía 2
    { name: 'Iron Bay', x: 746, z: -44, city: true }, // vuelta: vía 3
    { name: 'Tumbleweed', x: 424, z: -92 },
    { name: 'Dust Devil', x: 342, z: -512 },
    { name: 'Eagle Meadow', x: -8, z: -500 },
]

// path: false → no lleva camino propio (ya le llega una senda, en world/island.js)
const RING_HALTS = [
    { name: 'Iron Bay', x: 746, z: 0, city: true },
    { name: 'Seagull Beach', x: 6, z: 121 },
    { name: 'Golden Wheat', x: -452, z: 84, path: false },
    { name: 'Old Harbor', x: -572, z: -30, path: false },
    { name: 'Sundown', x: -600, z: -200, path: false },
    { name: 'Red Maple', x: -608, z: -606, path: false },
    { name: 'Crimson Lake', x: -588, z: -775, path: false },
    { name: 'White Hollow', x: 162, z: -980, path: false },
    { name: 'Standing Stones', x: 432, z: -1012, path: false },
    { name: 'Cinder Point', x: 1026, z: -838, path: false },
    { name: 'Olive Ridge', x: 1040, z: -310, path: false },
    { name: 'Blue Cove', x: 983, z: -108, path: false },
]
// Las dos líneas se cruzan en la estación de la ciudad. trains: los que hacen falta para no esperar más de dos minutos en ningún andén
export const LINES = globalThis.__ISLA ? [] : [
    { id: 'valle', name: 'Línea del Valle', points: TRACK_POINTS, halts: HALTS, trains: 8, cruise: 10.5 },
    { id: 'isla', name: 'Línea de la Isla', points: RING_POINTS, halts: RING_HALTS, trains: 8, cruise: 13 },
]
// Iron Bay, la ciudad (blender/build_ciudad.py): centro de la plaza de la estación. Mira al sur, al puerto
export const CITY = { name: 'Iron Bay', x: 746, z: 24 }

// Cercados con ovejas
export const PENS = enValle([{ x: -84, z: 80, w: 16, d: 13 }, { x: -4, z: 104, w: 18, d: 14 }, { x: -30, z: -138, w: 15, d: 12 }, { x: 472, z: -78, w: 18, d: 14 }, { x: 212, z: -52, w: 18, d: 14 }, { x: 44, z: -502, w: 22, d: 16 }, { x: -360, z: 24, w: 24, d: 18 }, { x: -560, z: -186, w: 24, d: 18 }, { x: -382, z: -250, w: 20, d: 16 }, { x: -452, z: -578, w: 22, d: 16 }, { x: 790, z: -98, w: 24, d: 16 }, { x: 838, z: -330, w: 20, d: 16 }])

export const FIELDS = enValle([
    { x: -77, z: -68, w: 36, d: 26, crop: 'wheat' }, { x: 68, z: -82, w: 40, d: 28, crop: 'corn' }, { x: 100, z: 114, w: 32, d: 22, crop: 'garden' }, { x: 62, z: 112, w: 34, d: 24, crop: 'sunflower' },
    { x: 238, z: 99, w: 46, d: 30, crop: 'lavender' }, { x: 300, z: 101, w: 40, d: 30, crop: 'vine' }, { x: 402, z: 95, w: 52, d: 32, crop: 'lavender' },
    { x: 460, z: 82, w: 42, d: 26, crop: 'wheat' }, { x: 470, z: -34, w: 38, d: 36, crop: 'vine' }, { x: 206, z: 4, w: 30, d: 34, crop: 'orchard' },
    { x: 62, z: -556, w: 52, d: 32, crop: 'lavender' }, { x: 4, z: -568, w: 34, d: 24, crop: 'sunflower' },
    { x: -404, z: 62, w: 62, d: 36, crop: 'wheat' }, { x: -456, z: 58, w: 30, d: 28, crop: 'garden' }, { x: -366, z: -44, w: 38, d: 28, crop: 'corn' },
    { x: -574, z: -132, w: 50, d: 40, crop: 'sunflower' }, { x: -480, z: -124, w: 34, d: 26, crop: 'wheat' }, { x: -470, z: -248, w: 44, d: 46, crop: 'lavender' }, { x: -398, z: -224, w: 56, d: 24, crop: 'lavender' },
    { x: -540, z: -588, w: 40, d: 30, crop: 'garden' }, { x: -470, z: -608, w: 34, d: 24, crop: 'corn' },
    { x: 700, z: -82, w: 40, d: 34, crop: 'vine' }, { x: 776, z: -62, w: 40, d: 28, crop: 'wheat' }, { x: 748, z: -300, w: 46, d: 40, crop: 'vine' }, { x: 806, z: -294, w: 40, d: 36, crop: 'lavender' }, { x: 742, z: -164, w: 40, d: 30, crop: 'orchard' },
])

// Solares donde el pueblo levanta casas nuevas, en el orden en que se construyen (world/gente/obra.js). rot: hacia dónde mira la puerta
export const SOLARES = enValle([
    { x: 15, z: 78, rot: Math.PI / 2, barrio: 'la entrada de la Calle Mayor' }, { x: -36, z: 1.5, rot: Math.PI / 2, barrio: 'la plaza' }, { x: 120, z: 49, rot: 0, barrio: 'la Aldea del este' },
    { x: 143, z: 80, rot: -2.1, barrio: 'la Aldea del este' }, { x: -78, z: 21, rot: Math.PI, barrio: 'el camino de la granja' }, { x: 28, z: -61, rot: -Math.PI / 2, barrio: 'el camino del molino' }, { x: 98, z: 85, rot: Math.PI, barrio: 'la salida de la Calle Mayor' },
])

// Parcelas en venta, donde el jugador puede hacerse una casa (world/Tierras.js). ver: hacia dónde mira la puerta
export const PARCELAS = enValle([
    { id: 'pinar', nombre: 'El Pinar', donde: 'junto al refugio', x: -19, z: -46, ver: [-8, -30], precio: 90 }, { id: 'ribera', nombre: 'La Ribera', donde: 'al lado del río, cerca de la Calle Mayor', x: 60, z: 23, ver: [44, 10], precio: 120 },
    { id: 'eras', nombre: 'Las Eras', donde: 'camino de la Granja del sur', x: -42, z: 70, ver: [-26, 78], precio: 100 }, { id: 'poniente', nombre: 'El Poniente', donde: 'pasada la Granja del oeste', x: -144, z: 66, ver: [-124, 62], precio: 80 },
    { id: 'tahona', nombre: 'La Tahona Vieja', donde: 'camino del Molino del norte', x: 16, z: -89, ver: [10, -110], precio: 100 }, { id: 'espejo', nombre: 'Orilla del Espejo', donde: 'en la Villa del Lago, con vistas al agua', x: 300, z: 31, ver: [320, 0], precio: 220 },
    { id: 'castillo', nombre: 'Al pie del castillo', donde: 'entre la Villa del Lago y las ruinas', x: 274, z: -34, ver: [290, -20], precio: 180 }, { id: 'playa', nombre: 'La Caracola', donde: 'en Seagull Beach, frente al mar', x: 24, z: 144, ver: [24, 170], precio: 200 },
    { id: 'vinas', nombre: 'Las Viñas', donde: 'entre los viñedos de La Bodega', x: 441, z: -30, ver: [429, 0], precio: 160 }, { id: 'viento', nombre: 'El Viento', donde: 'debajo de Los Molinos', x: 423, z: -70, ver: [425, -92], precio: 110 },
    { id: 'prado', nombre: 'Prado Hondo', donde: 'en Prado Alto, al otro lado de la cordillera', x: -5, z: -525, ver: [-8, -506], precio: 120 }, { id: 'ensanche', nombre: 'El Ensanche', donde: 'a las afueras de Iron Bay', x: 692, z: 84, ver: [712, 60], precio: 300 },
    // en las tierras nuevas: se venden cuando el Gran Ferrocarril llega a su estación (tren: cuál, en world/gran.js)
    { id: 'llanura', nombre: 'La Llanura', donde: 'junto a la estación de Open Plains', x: 1599, z: -195, ver: [1604, -226], precio: 140, tren: 1 }, { id: 'trigal', nombre: 'Trigal Alto', donde: 'a las afueras de Los Llanos', x: 1628, z: -190, ver: [1640, -214], precio: 150, tren: 1 },
    { id: 'cobre', nombre: 'El Cobre', donde: 'en Copper Bend, con el mar detrás', x: 1372, z: -682, ver: [1392, -700], precio: 130, tren: 2 }, { id: 'borde', nombre: 'Al Borde del Cañón', donde: 'en Canyon Rim, entre dunas', x: 1445, z: -1466, ver: [1400, -1452], precio: 190, tren: 3 },
    { id: 'nieve', nombre: 'Casa de la Nieve', donde: 'entre White Peak y la costa helada', x: 41, z: -1424, ver: [58, -1446], precio: 210, tren: 5 }, { id: 'bahia', nombre: 'La Bahía', donde: 'en Timber Bay, frente al mar', x: -498, z: -1425, ver: [-484, -1480], precio: 170, tren: 6 },
    { id: 'gigantes', nombre: 'Los Gigantes', donde: 'entre secuoyas, en Redwood', x: -1141, z: -1895, ver: [-1080, -1902], precio: 180, tren: 7 }, { id: 'claro', nombre: 'El Claro', donde: 'a la entrada de Secuoya', x: -1172, z: -1891, ver: [-1160, -1920], precio: 160, tren: 7 },
    { id: 'viento2', nombre: 'Viento Oeste', donde: 'en las praderas de Westwind', x: -1073, z: -1112, ver: [-1098, -1084], precio: 130, tren: 8 }, { id: 'garza', nombre: 'La Garza', donde: 'en Heron Swamp, junto a La Ciénaga', x: -1243, z: -211, ver: [-1272, -238], precio: 150, tren: 9 },
]).map(p => ({ ...p, rot: Math.atan2(p.ver[0] - p.x, p.ver[1] - p.z) }))

// Los Talleres: los cuatro solares donde el jugador levanta su cantería, aserradero, horno y fragua (world/Talleres.js), alrededor de un patio
export const PATIO_TALLERES = { x: -96, z: -26 }
export const TALLERES = [
    { id: 'canteria', x: -109, z: -38, ver: [-96, -26] }, { id: 'aserradero', x: -83, z: -39, ver: [-88, -26] }, { id: 'horno', x: -109, z: -13, ver: [-98, -26] }, { id: 'fragua', x: -84, z: -13, ver: [-94, -26] },
].map(p => ({ ...p, rot: Math.atan2(p.ver[0] - p.x, p.ver[1] - p.z) }))

// Castillo en ruinas sobre el lago
export const CASTLE = { x: 249, z: -66, w: 34, d: 28 }
// Embarcadero del lago: desde la orilla oeste hacia dentro
export const LAKE_JETTY = { x: 306, z: 1, length: 21.6 }
