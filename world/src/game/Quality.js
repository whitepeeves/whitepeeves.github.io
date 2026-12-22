// Presets de calidad gráfica. "grass" es la densidad del campo de briznas (subdivisiones por lado).
export const PRESETS = {
    low:    { id: 'low',    label: 'Baja',  pixelRatio: 1,   grass: 130, shadows: true,  cascades: false, shadowMap: 1536, motes: false, lights: false, effects: false, radius: 20 },
    medium: { id: 'medium', label: 'Media', pixelRatio: 1.4, grass: 200, shadows: true,  cascades: true,  shadowMap: 2048, motes: true,  lights: true,  effects: true,  radius: 24 },
    high:   { id: 'high',   label: 'Alta',  pixelRatio: 2,   grass: 280, shadows: true,  cascades: true,  shadowMap: 3072, motes: true,  lights: true,  effects: true,  radius: 26 },
}

export function detectQuality()
{
    try
    {
        const saved = localStorage.getItem('mundo3d.quality')
        if(saved && PRESETS[saved]) return PRESETS[saved]
    }
    catch(e) { /* sin almacenamiento */ }

    const coarse = matchMedia('(pointer: coarse)').matches
    const cores = navigator.hardwareConcurrency || 4
    if(coarse || cores <= 2) return PRESETS.low
    return PRESETS.medium
}

export function saveQuality(id)
{
    try { localStorage.setItem('mundo3d.quality', id) } catch(e) { /* sin almacenamiento */ }
}
