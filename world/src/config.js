// Disposición del mundo. Todas las distancias están en metros.
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 200

export const CABIN = { x: 0, z: -24 }

// Casas (modelos en blender/build_village.py). Las del pueblo miran a la plaza; las de fuera, al centro de su aldea.
const facing = (h, cx = 0, cz = 0) => ({ ...h, rot: Math.atan2(cx - h.x, cz - h.z) })
const SMOKE = { house_barn: null, house_timber: [2.5, 9.0, -0.9], house_brick: [-2.6, 6.9, -0.6], house_mill: null, house_stone: [-3.0, 7.0, -0.2] }
const house = (id, x, z, cx, cz) => facing({ id, x, z, smoke: SMOKE[id] }, cx, cz)

export const HOUSES = [
    house('house_timber', 31, -18), house('house_brick', 27, 24), house('house_mill', -28, 25), house('house_stone', -34, -13),
    // granja del oeste
    house('house_stone', -128, 58, -112, 62), house('house_mill', -110, 84, -112, 62), house('house_brick', -96, 56, -112, 62),
    house('house_barn', -134, 84, -112, 62),
    // granja del sur
    house('house_barn', -28, 112, -16, 92), house('house_stone', -4, 82, -16, 92),
    // aldea del este
    house('house_timber', 118, 84, 120, 66), house('house_brick', 138, 62, 120, 66), house('house_stone', 104, 58, 120, 66),
    // molino del norte
    house('house_mill', 24, -132, 8, -122), house('house_timber', -10, -136, 8, -122),
]

export const HAMLETS = [
    { name: 'Granja del oeste', x: -112, z: 62 },
    { name: 'Aldea del este', x: 120, z: 66 },
    { name: 'Molino del norte', x: 8, z: -122 },
    { name: 'Granja del sur', x: -16, z: 92 },
]

// Explanada reservada para la estación, junto a la vía
export const STATION = { x: 0, z: 44 }

// Vía del tren: un circuito irregular por todo el valle, que pasa junto a cada aldea.
// Recta a la altura de la estación del pueblo (z = STATION.z + 4,5).
export const TRACK_POINTS = [
    [-30, 48.5], [-10, 48.5], [10, 48.5], [30, 48.5], [60, 45], [96, 36], [130, 36], [157, 20], [164, -20], [147, -61],
    [114, -93], [72, -105], [30, -102], [-10, -104], [-55, -112], [-104, -99], [-145, -63], [-163, -24], [-152, 12], [-126, 28],
    [-92, 34], [-58, 46],
]
// punto de la vía en cuyo entorno está el monte con el túnel
export const TUNNEL = { x: 132, z: -78, length: 34 }

// Apeaderos: uno por aldea y el del pueblo (que ocupará la estación)
export const HALTS = [
    { name: 'El Bosque', x: 0, z: 30 },
    { name: 'Las Granjas', x: -112, z: 62 },
    { name: 'Aldea del Este', x: 120, z: 66 },
    { name: 'El Molino', x: 8, z: -122 },
]

// Cercados con ovejas
export const PENS = [{ x: -84, z: 80, w: 16, d: 13 }, { x: -4, z: 104, w: 18, d: 14 }, { x: -30, z: -138, w: 15, d: 12 }]

export const FIELDS = [
    { x: -77, z: -68, w: 36, d: 26, crop: 'wheat' }, { x: 68, z: -82, w: 40, d: 28, crop: 'corn' }, { x: 100, z: 114, w: 32, d: 22, crop: 'garden' }, { x: 62, z: 112, w: 34, d: 24, crop: 'sunflower' },
]
