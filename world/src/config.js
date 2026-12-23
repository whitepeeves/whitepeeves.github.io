// Disposición del mundo. Todas las distancias están en metros.
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 200
// El Valle del Lago: se abre al este del valle original (ver world/bounds.js)
export const EAST = { x0: 235, x1: 385, z: -20, r: 178 }

export const CABIN = { x: 0, z: -24 }

// Casas (modelos en blender/build_village.py). Las del pueblo miran a la plaza; las de fuera, al centro de su aldea.
const facing = (h, cx = 0, cz = 0) => ({ ...h, rot: Math.atan2(cx - h.x, cz - h.z) })
const SMOKE = { house_barn: null, house_timber: [2.5, 9.0, -0.9], house_brick: [-2.6, 6.9, -0.6], house_mill: null, house_stone: [-3.0, 7.0, -0.2] }
const house = (id, x, z, cx, cz) => facing({ id, x, z, smoke: SMOKE[id] }, cx, cz)

export const HOUSES = [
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
]

export const HAMLETS = [
    { name: 'Granja del oeste', x: -112, z: 62 },
    { name: 'Aldea del este', x: 120, z: 66 },
    { name: 'Molino del norte', x: 8, z: -122 },
    { name: 'Granja del sur', x: -16, z: 92 },
    { name: 'Villa del Lago', x: 262, z: 6 },
    { name: 'La Bodega', x: 429, z: 5 },
    { name: 'Los Molinos', x: 425, z: -92 },
    { name: 'Prado Alto', x: -8, z: -506 },
]

// La estación: eje del edificio. Vía 1 a z + 9,4; andén de 62 m, de x − 31 a x + 31 (medidas en estacion/README.md)
export const STATION = { x: -15, z: 39.1 }

// Vía del tren: un circuito por los dos valles que, por el norte, atraviesa la cordillera por dos túneles
// y da la vuelta al otro lado: primero el desierto y luego el prado.
// Recta a la altura de la estación del pueblo (z = STATION.z + 9,4). Los túneles van rectos, de norte a sur.
export const TRACK_POINTS = [
    [-45, 48.5], [-30, 48.5], [-10, 48.5], [10, 48.5], [22, 48.5], [32, 48.2], [60, 45], [96, 36], [130, 36], [170, 41], [212, 48], [256, 50], [302, 47], [350, 44], [400, 45],
    [446, 38], [486, 17], [509, -18], [511, -62], [491, -99], [466, -117], [441, -123.5], [424, -124], [406, -121.5], [388, -115], [370, -109.5], [350, -108], [330, -108], [310, -108], [292, -108],
    [252, -111], [222, -117], [199, -134], [187, -158], [184, -184], [184, -230], [184, -290], [184, -350], [184, -384],
    [192, -418], [216, -450], [255, -468], [300, -473], [345, -471], [390, -478], [424, -500], [439, -535], [431, -572], [402, -599], [360, -611], [315, -608], [270, -600], [225, -601], [180, -611], [130, -621],
    [80, -618], [30, -607], [-20, -600], [-70, -592], [-108, -568], [-121, -530], [-108, -492], [-72, -468], [-30, -458], [14, -451], [54, -436], [80, -412], [92, -382],
    [92, -350], [92, -290], [92, -230], [92, -188], [88, -160], [74, -132], [52, -112], [24, -103], [-10, -104], [-55, -112], [-104, -99], [-145, -63], [-163, -24], [-152, 12], [-126, 28],
    [-96, 33.5], [-72, 44], [-52, 48.3],
]
// Los dos túneles: rectos y paralelos al eje z. z0 es la boca del valle y z1 la del otro lado.
export const TUNNELS = [
    { name: 'Túnel del Desierto', x: 184, z0: -204, z1: -356, year: 1897 },
    { name: 'Túnel del Prado', x: 92, z0: -206, z1: -354, year: 1899 },
]

// Apeaderos: uno por aldea y el del pueblo (que ocupará la estación)
export const HALTS = [
    { name: 'El Bosque', x: 0, z: 30 },
    { name: 'Las Granjas', x: -112, z: 62 },
    { name: 'Aldea del Este', x: 120, z: 66 },
    { name: 'El Molino', x: 8, z: -122 },
    { name: 'Villa del Lago', x: 262, z: 6 },
    { name: 'La Bodega', x: 427, z: 6 },
    { name: 'Los Molinos', x: 424, z: -92 },
    { name: 'Las Dunas', x: 342, z: -512 },
    { name: 'Prado Alto', x: -8, z: -500 },
]

// Cercados con ovejas
export const PENS = [{ x: -84, z: 80, w: 16, d: 13 }, { x: -4, z: 104, w: 18, d: 14 }, { x: -30, z: -138, w: 15, d: 12 }, { x: 472, z: -78, w: 18, d: 14 }, { x: 212, z: -52, w: 18, d: 14 }, { x: 44, z: -502, w: 22, d: 16 }]

export const FIELDS = [
    { x: -77, z: -68, w: 36, d: 26, crop: 'wheat' }, { x: 68, z: -82, w: 40, d: 28, crop: 'corn' }, { x: 100, z: 114, w: 32, d: 22, crop: 'garden' }, { x: 62, z: 112, w: 34, d: 24, crop: 'sunflower' },
    { x: 238, z: 99, w: 46, d: 30, crop: 'lavender' }, { x: 300, z: 101, w: 40, d: 30, crop: 'vine' }, { x: 402, z: 95, w: 52, d: 32, crop: 'lavender' },
    { x: 460, z: 82, w: 42, d: 26, crop: 'wheat' }, { x: 470, z: -34, w: 38, d: 36, crop: 'vine' }, { x: 206, z: 4, w: 30, d: 34, crop: 'orchard' },
    { x: 62, z: -556, w: 52, d: 32, crop: 'lavender' }, { x: 4, z: -568, w: 34, d: 24, crop: 'sunflower' },
]

// Castillo en ruinas sobre el lago
export const CASTLE = { x: 249, z: -66, w: 34, d: 28 }
// Embarcadero del lago: desde la orilla oeste hacia dentro
export const LAKE_JETTY = { x: 306, z: 1, length: 21.6 }
