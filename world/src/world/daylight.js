import * as THREE from 'three/webgpu'
import { uniform } from '../engine/Still.js'

// Hora del día. Estos valores los comparten el cielo, el agua, la hierba, la bruma y todo lo que no recibe luz por sí mismo.
export const day = {
    sun: uniform(new THREE.Vector3(-0.72, 0.46, 0.38).normalize()), // de dónde viene la luz (sol, o luna de noche)
    disc: uniform(new THREE.Vector3(-0.72, 0.46, 0.38).normalize()), // el sol de verdad, para dibujarlo
    shine: uniform(new THREE.Color(1, 1, 1)),   // color y fuerza de la luz directa (1 = tarde)
    ambient: uniform(new THREE.Color(1, 1, 1)), // cuánto se ve lo que no tiene sombreado
    haze: uniform(new THREE.Color('#cdc6cc')),
    night: uniform(0),
    glare: uniform(0), // 0..1: nieve a pleno sol
}
export const START = 15.93 // la tarde dorada del principio
const DAY = 46, NIGHT = 24 // segundos por hora de juego

// por altura del sol (seno): [altura, luz, fuerza, cenit, horizonte, bruma, ambiente]
const KEYS = [
    [-0.4,  '#ffb070', 0,    '#070d22', '#142038', '#1b2742', '#3d4d74'],
    [-0.16, '#ff8a4a', 0,    '#111b3c', '#2c3658', '#2f3a5a', '#4a5880'],
    [-0.03, '#ff7a3c', 0.25, '#2c3f78', '#d07a5c', '#8c7583', '#8a7a8c'],
    [0.09,  '#ff9250', 1.7,  '#3f5c9c', '#f59a62', '#cba39a', '#d8b4a4'],
    [0.26,  '#ffb473', 3.1,  '#4767a8', '#f4b684', '#cfbab8', '#f3dccb'],
    [0.492, '#ffc789', 3.6,  '#4a6fb0', '#f0c49a', '#cdc6cc', '#ffffff'],
    [0.75,  '#ffe3bd', 3.8,  '#4276bd', '#d9dcdc', '#b9c8d6', '#f1f4f8'],
    [0.95,  '#fff0da', 3.9,  '#3a78c8', '#cfe2ef', '#aec6da', '#e6edf5'],
].map(([y, a, p, ...c]) => ({ y, light: new THREE.Color(a), power: p, zenith: new THREE.Color(c[0]), horizon: new THREE.Color(c[1]), haze: new THREE.Color(c[2]), ambient: new THREE.Color(c[3]) }))

export class Daylight
{
    constructor({ scene, renderer, sun, hemi, fill, front, sky, lamps, count })
    {
        Object.assign(this, { scene, renderer, sun, hemi, fill, front, sky })
        this.overcast = 0 // 0..1: nubes de nieve
        this.hour = START; this.target = null; this.paused = false
        this.spots = lamps
        // farolas de verdad: unas pocas luces que se mudan a los faroles más cercanos
        this.pool = Array.from({ length: count }, () => { const l = new THREE.PointLight('#ffb45c', 0, 13, 1.7); l.position.set(0, -50, 0); scene.add(l); return l })
        this.glows = []; this.clock = 9; this.fogClear = new THREE.Color(); this.version = 0
        this.mix = { light: new THREE.Color(), zenith: new THREE.Color(), horizon: new THREE.Color(), haze: new THREE.Color(), ambient: new THREE.Color() }
        this.apply()
    }

    // materiales de ventanas y faroles: brillan más al caer la noche
    glow(material, dayLevel, nightLevel) { if(!this.glows.some(g => g.material === material)) this.glows.push({ material, dayLevel, nightLevel }) }

    skip(hours) { this.target = ((this.target ?? this.hour) + hours) }

    static direction(hour, out)
    {
        const a = (hour - 6) / 12 * Math.PI
        return out.set(Math.cos(a) * 0.94, Math.sin(a), 0.44 + 0.1 * Math.sin(a)).normalize()
    }

    apply()
    {
        const v = this.v ??= new THREE.Vector3(); Daylight.direction(this.hour, v)
        const y = v.y; let k = KEYS.findIndex(q => q.y > y); if(k < 0) k = KEYS.length - 1; if(k === 0) k = 1
        const a = KEYS[k - 1], b = KEYS[k], t = THREE.MathUtils.clamp((y - a.y) / (b.y - a.y), 0, 1), m = this.mix
        for(const n of ['light', 'zenith', 'horizon', 'haze', 'ambient']) m[n].copy(a[n]).lerp(b[n], t)
        const o = this.overcast; if(o > 0) { const up = 0.12 + 0.88 * THREE.MathUtils.smoothstep(y, -0.16, 0.35); m.haze.lerp(GREY.set('#b4bfcc').multiplyScalar(up), o * 0.9); m.horizon.lerp(GREY, o * 0.9); m.zenith.lerp(GREY.set('#8b98aa').multiplyScalar(up), o * 0.9); m.ambient.lerp(GREY.set('#c3cddb').multiplyScalar(up), o * 0.85); m.light.lerp(GREY.set('#dfe8f5'), o * 0.8) }
        const power = (a.power + (b.power - a.power) * t) * (1 - o * 0.78), dark = THREE.MathUtils.smoothstep(-y, -0.12, 0.2)
        day.disc.value.copy(v); day.night.value = dark
        // bajo el horizonte la luz pasa a ser la de la luna, que sale por el lado contrario
        const moon = y < -0.05
        if(moon) { day.sun.value.set(0.45, 0.72, 0.42).normalize(); this.sun.color.set('#9fb9ff'); this.sun.intensity = 1.35 * THREE.MathUtils.smoothstep(-y, 0.05, 0.25) }
        else { day.sun.value.copy(v); if(day.sun.value.y < 0.06) day.sun.value.setY(0.06).normalize(); this.sun.color.copy(m.light); this.sun.intensity = power * THREE.MathUtils.smoothstep(y, -0.05, 0.02) }
        day.shine.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / 3.6)
        day.ambient.value.copy(m.ambient); day.haze.value.copy(m.haze)
        this.sky.horizon.copy(m.horizon); this.sky.zenith.copy(m.zenith)
        this.fogClear.copy(m.haze).lerp(m.horizon, 0.55)
        this.scene.environmentIntensity = 0.55 * (0.3 + 0.7 * (1 - dark)) * (0.55 + 0.45 * Math.min(1, power / 3.6))
        this.hemi.intensity = 0.45 + dark * 0.3; this.hemi.color.set('#a9bff0').lerp(NIGHT_SKY, dark); this.hemi.groundColor.set('#6a6438').lerp(NIGHT_GROUND, dark)
        // con el suelo blanco, la luz también llega rebotada desde abajo
        const white = this.snowy ?? 0; this.hemi.groundColor.lerp(GREY.set('#c9d6ea').multiplyScalar(1 - dark * 0.7), white * 0.8); this.hemi.intensity += o * 0.75 * (1 - dark * 0.7)
        this.fill.intensity = 0.8 * (1 - dark * 0.72); this.front.intensity = 0.55 * (1 - dark * 0.85)
        // a pleno sol se cierra el diafragma, o la nieve y el mar se queman
        // con todo nevado y despejado, la vista se acostumbra: menos exposición, menos luz de relleno y sombras más azules y marcadas
        const glare = white * (this.outside ?? 1) * (1 - o) * (1 - dark) * THREE.MathUtils.smoothstep(y, -0.02, 0.3); day.glare.value = glare
        this.fill.intensity *= 1 - glare * 0.4; this.front.intensity *= 1 - glare * 0.35; this.hemi.intensity *= 1 - glare * 0.35; this.scene.environmentIntensity *= 1 - glare * 0.3
        this.renderer.toneMappingExposure = (1.05 + dark * 0.42 - THREE.MathUtils.smoothstep(y, 0.5, 0.92) * 0.3) * (1 - glare * (0.06 + 0.06 * THREE.MathUtils.smoothstep(y, 0.3, 0.9)))
        for(const g of this.glows) g.material.emissiveIntensity = g.dayLevel + (g.nightLevel - g.dayLevel) * dark
        this.open = { hemi: this.hemi.intensity, fill: this.fill.intensity, front: this.front.intensity, env: this.scene.environmentIntensity, exposure: this.renderer.toneMappingExposure }; this.dim()
        this.version++
    }

    // bajo tierra apenas llega el cielo (cave: 0 fuera, 1 dentro) y la vista se acostumbra
    dim() { const o = this.open, k = 1 - (this.cave ?? 0) * 0.9; this.hemi.intensity = o.hemi * k; this.fill.intensity = o.fill * k; this.front.intensity = o.front * k; this.scene.environmentIntensity = o.env * k; this.renderer.toneMappingExposure = o.exposure * (1 + (this.cave ?? 0) * 0.35) }

    update(dt, focus)
    {
        if(this.cave !== this.caved) { this.caved = this.cave; this.dim() }
        if(this.target !== null)
        {
            this.hour += Math.min(this.target - this.hour, dt * 1.6)
            if(this.target - this.hour < 1e-3) { this.hour = this.target % 24; this.target = null }
            this.apply()
        }
        else if(!this.paused)
        {
            const h = this.hour % 24, asleep = h > 19.2 || h < 5
            this.hour = (this.hour + dt / (asleep ? NIGHT : DAY)) % 24
            // las sombras avanzan a pasitos, para que sus bordes no hiervan
            if((this.clock += dt) > 0.7) { this.clock = 0; this.apply() }
        }
        const under = (this.cave ?? 0) > 0.02, dark = under ? Math.min(1, this.cave * 1.2) * 0.42 : day.night.value
        if(dark > 0.02)
        {
            const near = (under ? this.caveSpots : this.spots).map(p => ({ p, d: (p.x - focus.x) ** 2 + (p.z - focus.z) ** 2 })).sort((a, b) => a.d - b.d)
            this.pool.forEach((l, i) =>
            {
                const q = near[i]; if(!q || q.d > 3600) { l.intensity = 0; return }
                l.position.set(q.p.x, q.p.y, q.p.z); l.intensity = 17 * dark * THREE.MathUtils.smoothstep(60 - Math.sqrt(q.d), 0, 14)
            })
        }
        else for(const l of this.pool) l.intensity = 0
    }

    get label()
    {
        const h = Math.floor(this.hour % 24), m = Math.floor((this.hour % 1) * 60)
        return `${String(h).padStart(2, '0')}:${String(m - m % 5).padStart(2, '0')}`
    }
}
const GREY = new THREE.Color()
const NIGHT_SKY = new THREE.Color('#5f7bc4'), NIGHT_GROUND = new THREE.Color('#1d2430')
