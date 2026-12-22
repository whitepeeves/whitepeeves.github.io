// Disposición del mundo. Todas las distancias están en metros.
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 200

export const CABIN = { x: 0, z: -24 }

// Casas (modelos en blender/build_village.py). Las del pueblo miran a la plaza; las de fuera, al centro de su aldea.
const facing = (h, cx = 0, cz = 0) => ({ ...h, rot: Math.atan2(cx - h.x, cz - h.z) })
const SMOKE = { house_timber: [2.5, 9.0, -0.9], house_brick: [-2.6, 6.9, -0.6], house_mill: null, house_stone: [-3.0, 7.0, -0.2] }
const house = (id, x, z, cx, cz) => facing({ id, x, z, smoke: SMOKE[id] }, cx, cz)

export const HOUSES = [
    house('house_timber', 31, -18), house('house_brick', 27, 24), house('house_mill', -28, 25), house('house_stone', -34, -13),
    // granja del oeste
    house('house_stone', -128, 58, -112, 62), house('house_mill', -110, 80, -112, 62), house('house_brick', -96, 56, -112, 62),
    // aldea del este
    house('house_timber', 118, 84, 120, 66), house('house_brick', 138, 62, 120, 66), house('house_stone', 104, 58, 120, 66),
    // molino del norte
    house('house_mill', 24, -132, 8, -122), house('house_timber', -10, -136, 8, -122),
]

export const HAMLETS = [
    { name: 'Granja del oeste', x: -112, z: 62 },
    { name: 'Aldea del este', x: 120, z: 66 },
    { name: 'Molino del norte', x: 8, z: -122 },
]

// Explanada reservada para la estación, junto a la vía
export const STATION = { x: 0, z: 44 }

// Vía del tren: entra y sale por un túnel. Recta a la altura de la estación (z = STATION.z + 4,5).
export const TRACK_POINTS = [
    [-182, -86], [-150, -66], [-116, -14], [-86, 33], [-55, 48.5], [-30, 48.5], [-10, 48.5], [10, 48.5], [30, 48.5], [55, 48.5],
    [86, 36], [112, -2], [130, -50], [156, -84], [180, -100],
]

export const FIELDS = [
    { x: -72, z: -68, w: 36, d: 26 }, { x: 68, z: -82, w: 40, d: 28 }, { x: -58, z: 104, w: 38, d: 30 }, { x: 62, z: 112, w: 34, d: 24 },
]
