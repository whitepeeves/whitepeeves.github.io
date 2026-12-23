import * as THREE from 'three/webgpu'

// El tiempo que hace: va cambiando solo y se puede forzar con la tecla H o desde el menú.
// fall: intensidad de la nevada · storm: ventisca · cloud: cielo cubierto
export const KINDS = {
    clear:    { label: 'Despejado',      fall: 0,    storm: 0,   cloud: 0 },
    flurries: { label: 'Copos sueltos',  fall: 0.16, storm: 0,   cloud: 0.45 },
    snow:     { label: 'Nevada',         fall: 0.55, storm: 0.1, cloud: 0.8 },
    heavy:    { label: 'Nevada intensa', fall: 1,    storm: 0.3, cloud: 0.95 },
    blizzard: { label: 'Ventisca',       fall: 1,    storm: 1,   cloud: 1 },
}
// guion de un temporal: [tiempo, segundos]
const STORY = [['clear', 60], ['flurries', 30], ['snow', 80], ['heavy', 60], ['blizzard', 80], ['snow', 35], ['flurries', 20], ['clear', 320]]
export const DEEPEST = 0.55
const PER_SECOND = 0.0042 // metros de nieve por segundo con nevada intensa: un minuto son 25 cm
const MELT = 0.0026 // con sol, unos tres minutos y vuelve el verde

export class Weather
{
    constructor() { this.auto = true; this.scene = 0; this.left = STORY[0][1]; this.kind = 'clear'; this.fall = 0; this.storm = 0; this.cloud = 0; this.depth = 0; this.surge = 0.5; this.time = 0 }

    set(kind)
    {
        this.auto = kind === 'auto'
        if(this.auto) { this.left = 0; this.scene = 0 } else this.kind = kind
    }
    next() { const k = Object.keys(KINDS); this.set(k[(k.indexOf(this.kind) + 1) % k.length]); return KINDS[this.kind].label }

    update(dt, sun)
    {
        this.time += dt
        if(this.auto && (this.left -= dt) <= 0) { this.scene = (this.scene + 1) % STORY.length; [this.kind, this.left] = STORY[this.scene] }
        const k = KINDS[this.kind], to = (a, b, s) => a + (b - a) * (1 - Math.exp(-dt / s))
        this.cloud = to(this.cloud, k.cloud, 5); this.fall = to(this.fall, k.fall, 5); this.storm = to(this.storm, k.storm, 7)
        if(k.fall === 0 && this.fall < 0.004) this.fall = 0
        // la ventisca llega a oleadas: arrecia hasta no ver nada y afloja un momento
        const t = this.time; this.surge = 0.5 + 0.5 * Math.sin(t * 0.31 + Math.sin(t * 0.13) * 2) * (0.6 + 0.4 * Math.sin(t * 0.83))
        // cuaja más despacio cuanto más hay (se asienta por su peso) y se derrite con el sol
        this.depth += this.fall * PER_SECOND * dt * (1 - this.depth / DEEPEST)
        if(this.fall < 0.05) this.depth -= MELT * dt * Math.max(0.3, sun) * (1 - this.cloud)
        this.depth = THREE.MathUtils.clamp(this.depth, 0, DEEPEST)
    }
}
