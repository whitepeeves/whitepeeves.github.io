// Disposición del mundo. Todas las distancias están en metros.
export const SPAWN = { x: 0, z: 0 }
export const WORLD_RADIUS = 78
export const TRACK_RADIUS = 49          // vía del tren: un anillo alrededor del pueblo

export const CABIN = { x: 0, z: -24 }

// Casas del pueblo (modelos en blender/build_village.py). Miran hacia la plaza.
const facing = (h) => ({ ...h, rot: Math.atan2(-h.x, -h.z) })
export const HOUSES = [
    { id: 'house_timber', name: 'Casa de entramado', x: 31,  z: -18, smoke: [2.5, 9.0, -0.9] },
    { id: 'house_brick',  name: 'Casa del porche',   x: 27,  z: 24,  smoke: [-2.6, 6.9, -0.6] },
    { id: 'house_mill',   name: 'Molino',            x: -28, z: 25,  smoke: null },
    { id: 'house_stone',  name: 'Casa de piedra',    x: -34, z: -13, smoke: [-3.0, 7.0, -0.2] },
].map(facing)

// Explanada reservada para la estación, junto a la vía
export const STATION = { x: 0, z: 44 }
