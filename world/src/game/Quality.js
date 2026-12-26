// Presets de calidad gráfica. "grass" es la densidad del campo de briznas (subdivisiones por lado).
// snow: cell es el paso de la malla junto al jugador; window y pixels, lo que abarca la simulación de huellas
const SNOW = {
    low:    { cell: 0.075, grid: 88,  rings: 4, window: 30, pixels: 512,  flakes: 5500 },
    medium: { cell: 0.05,  grid: 112, rings: 4, window: 40, pixels: 1024, flakes: 13500 },
    high:   { cell: 0.04,  grid: 144, rings: 5, window: 44, pixels: 1536, flakes: 24000 },
    ultra:  { cell: 0.036, grid: 160, rings: 5, window: 48, pixels: 2048, flakes: 30000 },
}

// trees: metros a los que las siluetas del bosque pasan a árboles de verdad · wide: cuánto más lejos llegan matas, flores y peñas · crisp: realce de nitidez
export const PRESETS = {
    low:    { id: 'low', textures: 0.5, snow: SNOW.low,    label: 'Baja',  pixelRatio: 1,   grass: 120, near: 0.5, trees: 58, wide: 0.9, reach: 22, lod: 18, rooms: 10, lamps: 2, vapour: 130, scale: 0.85, shadows: true,  cascades: false, shadowMap: 1536, motes: false, lights: false, effects: false, radius: 20 },
    medium: { id: 'medium', textures: 1, snow: SNOW.medium, label: 'Media', pixelRatio: 1.4, grass: 205, near: 0.85, trees: 78, wide: 1.2, crisp: 0.5, reach: 40, lod: 34, rooms: 15, lamps: 4, vapour: 220, scale: 1,    shadows: true,  cascades: true,  shadowMap: 2048, motes: true,  lights: true,  effects: true, ao: { scale: 0.5, samples: 9 }, rays: true, radius: 24 },
    high:   { id: 'high', textures: 1, snow: SNOW.high,   label: 'Alta',  pixelRatio: 2,   grass: 280, near: 1.25, trees: 104, wide: 1.55, crisp: 0.5, reach: 74, lod: 62, rooms: 22, lamps: 6, vapour: 320, scale: 1,    shadows: true,  cascades: true,  shadowMap: 3072, motes: true,  lights: true,  effects: true, ao: { scale: 0.75, samples: 16 }, rays: true, radius: 26 },
    ultra:  { id: 'ultra', textures: 1, snow: SNOW.ultra,  label: 'Ultra', pixelRatio: 2,   grass: 330, near: 1.7, trees: 135, wide: 1.95, crisp: 0.5, reach: 95, lod: 95, rooms: 26, lamps: 8, vapour: 320, scale: 1,    shadows: true,  cascades: true,  shadowMap: 4096, motes: true,  lights: true,  effects: true, ao: { scale: 1, samples: 16 }, rays: true, radius: 28 },
}

export function detectQuality()
{
    try
    {
        const saved = localStorage.getItem('mundo3d.quality')
        if(saved && PRESETS[saved]) return PRESETS[saved]
    }
    catch(e) { /* sin almacenamiento */ }

    // gráficos integrados (portátiles): empezar en baja
    const gl = document.createElement('canvas').getContext('webgl')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
    if(/Intel(?!.*Arc)|Radeon(\(TM\)| \(TM\))? Graphics|Mali|Adreno/i.test(gpu)) return PRESETS.low
    const coarse = matchMedia('(pointer: coarse)').matches
    const cores = navigator.hardwareConcurrency || 4
    if(coarse || cores <= 2) return PRESETS.low
    return PRESETS.medium
}

export function saveQuality(id)
{
    try { localStorage.setItem('mundo3d.quality', id) } catch(e) { /* sin almacenamiento */ }
}
