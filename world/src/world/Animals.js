import * as THREE from 'three/webgpu'
import { PENS, HOUSES, PATIO_TALLERES } from '../config.js'
import { mulberry32 } from './shapes.js'
import { RIVER, riverMargin, riverAt } from './river.js'
import { sample, PONDS, valley, shore } from './wild.js'
import { coastZ } from './coast.js'
import { reach } from './Chunks.js'
import { cargar } from './animales/modelos.js'
import { Rebano } from './animales/Rebano.js'
import { Cuadrupedo } from './animales/Cuadrupedo.js'
import { Ave, Volador } from './animales/Ave.js'
import { Gato, Conejo } from './animales/Pequeno.js'
import { Vuelo } from './animales/Vuelo.js'
import { clamp, wrap, ease, noise } from './animales/hueso.js'

// Animales: modelos realistas (CC-BY, ver CREDITS.md) con esqueleto. Aquí está su conducta: el rebaño pace, se mueve y descansa a la vez,
// cada uno a su aire; se vigilan, se asustan unos a otros, se echan de noche. Cómo se mueve el cuerpo está en animales/.

// shy: a qué distancia huye de alguien que corre; turn: cuánto gira por segundo; wake: lo que tarda en decidirse
const KINDS = {
    cow:       { gait: 'walk', arc: 1.3, speed: 0.55, run: 2.4, shy: 1.5, r: 0.75, turn: 0.8 },
    cow_black: { gait: 'walk', arc: 1.4, speed: 0.6, run: 2.6, shy: 1.5, r: 0.75, turn: 0.8 },
    bull:      { gait: 'walk', arc: 1.5, speed: 0.55, run: 3, shy: 0, r: 0.8, turn: 0.8 },
    sheep:     { gait: 'walk', arc: 0.6, speed: 0.5, run: 3.4, shy: 4, r: 0.42, turn: 2 },
    goat:      { gait: 'walk', arc: 0.55, speed: 0.6, run: 3.6, shy: 3.4, r: 0.38, turn: 2.2 },
    horse:     { gait: 'walk', arc: 1.6, speed: 1, run: 6, shy: 3.4, r: 0.8, turn: 1.1 },
    stag:      { gait: 'walk', arc: 1.15, speed: 0.8, run: 7.5, shy: 13, r: 0.6, turn: 1.8 },
    doe:       { gait: 'walk', arc: 1, speed: 0.8, run: 7.5, shy: 13, r: 0.5, turn: 2 },
    dog:       { gait: 'walk', arc: 0.45, speed: 1.1, run: 5.2, shy: 0, r: 0.35, turn: 3.4 },
    wolf:      { gait: 'walk', arc: 0.7, speed: 1.2, run: 7.5, shy: 0, r: 0.4, turn: 3 },
    bear:      { gait: 'walk', arc: 1, speed: 1, run: 7, shy: 0, r: 0.7, turn: 1.6 },
    rabbit:    { gait: 'hop', arc: 0.3, speed: 0.7, run: 4.6, shy: 6, r: 0.2, turn: 5 },
    hen:       { gait: 'bird', arc: 0.16, speed: 0.36, run: 1.9, shy: 1.6, r: 0.18, turn: 4 },
    rooster:   { gait: 'bird', arc: 0.18, speed: 0.36, run: 1.9, shy: 1.4, r: 0.2, turn: 4 },
    cat:       { gait: 'sit', speed: 0, run: 0, shy: 0, r: 0.25, turn: 0 },
    gull:      { gait: 'bird', arc: 0.2, speed: 0.42, run: 1.6, shy: 4.5, r: 0.2, turn: 4, wings: 'gull_fly', cruise: 7.5 },
    duck:      { gait: 'swim', arc: 0.5, speed: 0.28, run: 1.3, shy: 4, r: 0.25, turn: 1.6 },
    eagle:     { gait: 'fly' }, gull_fly: { gait: 'fly' },
}
// qué hace cada uno: [actividad, peso con el rebaño comiendo, peso con el rebaño descansando, segundos mínimo y máximo]
const HABITS = {
    cow: [['graze', 10, 2, 12, 34], ['walk', 2, 0.5, 9, 14], ['look', 2, 2, 3, 8], ['chew', 1.5, 3, 8, 20], ['lie', 0.7, 9, 40, 110], ['lick', 0.8, 1, 3, 6]],
    sheep: [['graze', 11, 2, 10, 26], ['walk', 2, 0.5, 6, 10], ['look', 2, 2, 2, 6], ['chew', 0.8, 2, 6, 14], ['lie', 0.6, 9, 30, 90], ['shake', 0.4, 0.4, 1, 1.4], ['lick', 0.5, 1, 2, 5]],
    goat: [['graze', 8, 2, 7, 18], ['walk', 3, 1, 5, 10], ['look', 2.5, 2, 2, 6], ['paw', 0.8, 0.8, 1.5, 3], ['lie', 0.6, 7, 25, 70], ['shake', 0.5, 0.4, 1, 1.4], ['lick', 0.8, 1, 2, 5]],
    horse: [['graze', 10, 3, 12, 34], ['walk', 2.4, 1, 8, 14], ['look', 2, 2, 3, 8], ['doze', 1.2, 8, 20, 60], ['paw', 0.5, 0.2, 1.6, 3.5], ['lie', 0.15, 2.4, 30, 70], ['roll', 0.12, 0.25, 7, 11], ['shake', 0.5, 0.4, 1, 1.5], ['lick', 0.7, 0.8, 3, 6]],
    deer: [['graze', 8, 2, 6, 15], ['walk', 2.4, 0.8, 6, 12], ['look', 4, 3, 3, 9], ['lie', 0.4, 8, 30, 80], ['lick', 0.9, 1, 2, 5], ['shake', 0.4, 0.3, 0.9, 1.3]],
    dog: [['sniff', 5, 2, 4, 10], ['walk', 4, 1.5, 5, 10], ['look', 2, 1, 2, 5], ['sit', 3, 3, 6, 18], ['lie', 1.6, 6, 20, 60], ['nap', 0.6, 5, 25, 70], ['scratch', 1, 1, 2.2, 4], ['shake', 0.7, 0.5, 1.1, 1.6], ['stretch', 0.7, 0.7, 1.8, 2.6], ['bask', 0.4, 0.5, 5, 10]],
    rabbit: [['graze', 8, 4, 4, 12], ['walk', 4, 1.5, 3, 6], ['stand', 2, 1.5, 2, 5], ['wash', 1.5, 2, 3, 6], ['look', 2, 2, 2, 5], ['lie', 0.5, 4, 14, 40]],
    hen: [['peck', 9, 3, 4, 12], ['walk', 5, 1.5, 3, 7], ['dig', 3, 0.6, 2, 4.5], ['look', 2, 2, 1, 4], ['preen', 1.4, 2.5, 3, 8], ['nest', 0.6, 7, 14, 45], ['shake', 0.5, 0.5, 0.9, 1.4]],
    rooster: [['peck', 5, 2, 3, 8], ['walk', 5, 1.5, 4, 8], ['look', 4, 3, 2, 6], ['crow', 1.4, 0.4, 2, 2.8], ['preen', 1.2, 2, 3, 7], ['dig', 1.2, 0.4, 2, 4], ['shake', 0.5, 0.4, 0.9, 1.3]],
    gull: [['look', 5, 4, 3, 9], ['walk', 4, 1, 3, 7], ['peck', 3, 0.7, 2, 6], ['preen', 3, 3, 4, 11], ['onefoot', 1.6, 6, 12, 40], ['nest', 0.8, 5, 15, 45], ['crow', 0.8, 0.3, 1.8, 3.2], ['shake', 0.5, 0.4, 0.9, 1.3], ['fly', 0.9, 0.15, 1, 1]],
    duck: [['look', 3, 4, 3, 8], ['walk', 5, 1, 5, 11], ['peck', 3, 1, 2, 6], ['tip', 2.6, 0.5, 2.4, 5], ['preen', 2, 3, 4, 10], ['wiggle', 0.8, 0.4, 0.8, 1.4], ['onefoot', 0.3, 5, 12, 35]],
    cat: [['look', 5, 2, 5, 14], ['wash', 3, 1, 5, 12], ['nap', 2.5, 8, 20, 70]],
}
HABITS.cow_black = HABITS.bull = HABITS.cow; HABITS.stag = HABITS.doe = HABITS.deer; HABITS.wolf = [['sniff', 5, 2, 4, 10], ['walk', 5, 2, 6, 12], ['look', 3, 2, 2, 6]]; HABITS.bear = [['graze', 7, 3, 8, 20], ['walk', 4, 2, 6, 12], ['look', 2, 2, 2, 6]]
// lo que cada actividad le pide al cuerpo
const DO = {
    graze: { graze: 1 }, sniff: { graze: 1, sniff: 1 }, look: {}, walk: {}, chew: { chew: 1 }, doze: { rest: 1, drowsy: 1, neck: 0.3 }, lie: { lie: 1, chew: 1 }, nap: { lie: 1, flat: 1, sleep: 1 }, bask: { lie: 1, belly: 1, wag: 0.35 }, roll: { lie: 1, belly: 1 }, lick: { groom: 1 }, paw: { paw: 1, neck: 0.35 }, sit: { sit: 1, pant: 0.6 }, scratch: { sit: 1, scratch: 1 },
    shake: { shake: 1 }, stretch: { bow: 1 }, stand: { stand: 1, alert: 1 }, wash: { groom: 1 }, peck: { peck: 1 }, dig: { scratch: 1 }, preen: { groom: 1 }, nest: { sit: 1 }, crow: { call: 1, flap: 1 }, onefoot: { one: 1, sleep: 1 }, tip: { tip: 1 }, wiggle: { wiggle: 1, shake: 1 }, fly: {},
}
const BIG = new Set(['cow', 'cow_black', 'bull', 'horse', 'stag', 'doe', 'sheep', 'goat'])
const pick = (list, k) => { let sum = 0; for(const h of list) sum += h[k]; let r = Math.random() * sum; for(const h of list) if((r -= h[k]) <= 0) return h; return list[0] }

const LED = {} // de tiro: solo anda
const SOLO_VALLE = !!globalThis.__ISLA // en la isla enorme, los de siempre se quedan en el valle; los del monte los lleva isla/Fauna.js
export class Animals
{
    constructor({ scene, colliders, player })
    {
        this.scene = scene; this.colliders = colliders; this.player = player
        this.herds = []; this.groups = new Map(); this.hour = 12; this.idle = 0
        this.rand = mulberry32(5150)
    }
    R(a, b) { return a + this.rand() * (b - a) }

    async load() { this.models = await cargar(); this.poblando = true; this.populate(); this.poblando = false; if(this.waiting) this.tether(this.waiting) }

    herd(name, list, { scale = [0.92, 1.08], shadow = true, distance = 75, silla = false } = {})
    {
        const model = this.models[name]; if(SOLO_VALLE && this.poblando) list = list.filter(a => { const q = a.sky ?? a.area ?? a; return q.x > -215 && q.x < 575 && q.z > -215 && q.z < 260 }); if(!model || !list.length) return
        const kind = KINDS[name], wing = kind.wings && this.models[kind.wings], items = list.map(it =>
        {
            const a = { size: this.R(...scale), yaw: this.R(0, 6.28), phase: 0, seed: this.rand(), speed: 0, y: 0, name, until: 0, act: 'look', w: {}, spin: 0, ...it }
            if(kind.r > 0.5 && !a.led && !a.propio) { a.body = { x: a.x, z: a.z, r: kind.r }; this.colliders.circles.push(a.body) }
            a.rig = kind.gait === 'fly' ? new Volador(model.rig, a) : name === 'cat' ? new Gato(model.rig, a) : name === 'rabbit' ? new Conejo(model.rig, a) : kind.gait === 'walk' ? new Cuadrupedo(model.rig, a) : new Ave(model.rig, a)
            if(kind.gait === 'fly') a.path = new Vuelo(a)
            if(wing) a.wings = new Volador(wing.rig, a)
            // los que comparten prado son un grupo: comen y descansan más o menos a la vez
            if(a.area) { const key = `${BIG.has(name) ? '' : name}${Math.round(a.area.x)},${Math.round(a.area.z)}`; let g = this.groups.get(key); if(!g) this.groups.set(key, g = { calm: this.rand() < 0.3 ? 1 : 0, until: this.R(20, 90), items: [], fear: 0 }); g.items.push(a); a.group = g }
            return a
        })
        this.herds.push({ name, kind, silla, items, distance, mesh: new Rebano(this.scene, model, model.rig, items.length, { shadow, tiro: name === 'horse' && items.some(a => a.led), silla }), wing: wing ? new Rebano(this.scene, wing, wing.rig, items.length, { shadow }) : null })
    }

    // el caballo del jugador (game/Montura.js): va aparte porque lleva silla
    ensillar(a) { this.herd('horse', [a], { distance: 160, silla: true }); return this.herds[this.herds.length - 1].items[0] }
    tether(list) { if(this.models?.horse) this.herd('horse', list, { distance: 110 }); else this.waiting = list }
    populate()
    {
        const pen = (p, n) => !p ? [] : Array.from({ length: n }, () => ({ x: p.x + this.R(-p.w / 2 + 1.6, p.w / 2 - 1.6), z: p.z + this.R(-p.d / 2 + 1.6, p.d / 2 - 1.6), area: { x: p.x, z: p.z, hx: p.w / 2 - 1.2, hz: p.d / 2 - 1.2 } }))
        // los prados que caían donde están los talleres se corren a un lado
        const clearOf = (x, z, r) => { const dx = x - PATIO_TALLERES.x, dz = z - PATIO_TALLERES.z, d = Math.hypot(dx, dz) || 1, need = r + 22; return d < need ? [PATIO_TALLERES.x + dx / d * need, PATIO_TALLERES.z + dz / d * need] : [x, z] }
        const field = (x, z, r, n) => ([x, z] = clearOf(x, z, r)) && Array.from({ length: n }, () => { const a = this.R(0, 6.28), d = Math.sqrt(this.rand()) * r; return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, area: { x, z, r } } })
        this.herd('cow', [...pen(PENS[6], 5), ...field(-450, -20, 12, 3), ...pen(PENS[10], 4), ...pen(PENS[5], 4), ...field(130, -580, 14, 4), ...pen(PENS[0], 4), ...field(-92, 8, 14, 3), ...pen(PENS[3], 4)]); this.herd('cow_black', [...pen(PENS[0], 3), ...field(-92, 8, 14, 3), ...pen(PENS[3], 2)]); this.herd('bull', field(-108, 14, 8, 1))
        this.herd('sheep', [...pen(PENS[7], 9), ...field(-440, -196, 18, 10), ...pen(PENS[8], 7), ...pen(PENS[11], 7), ...field(260, -930, 18, 7), ...pen(PENS[5], 4), ...field(-120, -640, 14, 9), ...pen(PENS[1], 8), ...field(36, -62, 11, 6), ...pen(PENS[4], 7), ...field(262, -48, 6, 3)], { scale: [0.85, 1.08] }); this.herd('goat', [...pen(PENS[9], 7), ...field(690, -520, 10, 4), ...pen(PENS[2], 6), ...field(-150, 40, 9, 3), ...field(30, -308, 9, 4), ...field(206, -300, 8, 4), ...field(-88, -676, 10, 4), ...field(352, -492, 5, 2)], { scale: [0.8, 1.08] })
        this.herd('horse', [...field(-470, 0, 12, 3), ...field(-560, -230, 18, 5), ...field(870, -60, 12, 4), ...field(92, 88, 13, 3), ...field(70, -30, 12, 2), ...field(190, -40, 14, 3), ...field(396, -40, 8, 2), ...field(-70, -640, 18, 5), ...field(110, -500, 16, 4), ...field(312, -500, 5, 1)])
        this.herd('stag', [...field(-420, -790, 16, 2), ...field(-560, -680, 16, 1), ...field(60, -1040, 16, 1), ...field(20, -420, 14, 1), ...field(-150, -600, 14, 1), ...field(300, -150, 16, 1), ...field(470, -150, 14, 1), ...field(-25, -165, 14, 1), ...field(110, -140, 16, 1), ...field(-105, -40, 14, 1)]); this.herd('doe', [...field(-420, -790, 16, 4), ...field(60, -1040, 16, 3), ...field(20, -420, 14, 3), ...field(-150, -600, 14, 3), ...field(300, -150, 16, 3), ...field(470, -150, 14, 3), ...field(-25, -165, 14, 3), ...field(110, -140, 16, 3), ...field(-105, -40, 14, 2)], { scale: [0.82, 1] })
        this.herd('dog', [{ x: 3.4, z: -16.5, area: { x: 2, z: -14, r: 7 }, pet: true }, { x: -118, z: 66, area: { x: -114, z: 66, r: 10 } }, { x: 60, z: 73, area: { x: 58, z: 73, r: 5, hx: 24, hz: 2.4 } }])
        this.herd('cat', [{ x: -1.55, z: -20.2, y: 0.52, yaw: 0.4, still: true }, { x: 52.8, z: 77.4, y: 0.15, yaw: 2.6, still: true }, { x: 24.2, z: 20.5, y: 0.4, yaw: -2.2, still: true }, { x: -31.5, z: -9.6, y: 0, yaw: 0.8, still: true }], { distance: 45 })
        this.herd('rabbit', [...field(-430, 40, 9, 3), ...field(-500, -90, 9, 3), ...field(760, -200, 9, 3), ...field(30, -480, 9, 3), ...field(-40, -580, 9, 3), ...field(285, -498, 10, 3), ...field(400, -575, 9, 2), ...field(275, -70, 9, 3), ...field(392, 30, 9, 3), ...field(180, 100, 9, 2), ...field(18, -52, 9, 3), ...field(-20, 62, 9, 3), ...field(120, 100, 8, 2), ...field(-90, -100, 10, 3)], { distance: 45 })
        const yards = HOUSES.filter(h => h.id === 'house_barn').map(h => ({ x: h.x + Math.sin(h.rot) * 8, z: h.z + Math.cos(h.rot) * 8 }))
        this.herd('hen', yards.flatMap(y => field(y.x, y.z, 5, 8)), { scale: [0.88, 1.08], distance: 45 }); this.herd('rooster', yards.flatMap(y => field(y.x, y.z, 5, 1)), { distance: 45 })
        this.herd('gull', Array.from({ length: 17 }, (_, i) => { const x = i < 9 ? this.R(-85, 40) : this.R(200, 440), z = coastZ(x) - this.R(2, 12); return { x, z, area: { x, z, r: 6 } } }), { distance: 55 })
        // patos: por el río, en grupos
        this.herd('duck', [14, 60, 100, 128, 150].flatMap(i => Array.from({ length: 3 }, () => { const r = RIVER[Math.min(RIVER.length - 40, i + Math.floor(this.R(-5, 5)))], o = this.R(-0.55, 0.55) * r.w; return { x: r.x - r.tz * o, z: r.z + r.tx * o, area: { x: r.x, z: r.z, r: 9 }, y: r.level } })).concat([[318, -30], [352, -62], [326, -84], [350, -10]].flatMap(([x, z]) => Array.from({ length: 4 }, () => ({ x: x + this.R(-5, 5), z: z + this.R(-5, 5), area: { x, z, r: 9 }, y: -0.5 })))), { distance: 55 })
        this.herd('eagle', [{ sky: { x: 130, z: -285, r: 38, h: 96 } }, { sky: { x: 390, z: -640, r: 34, h: 58 } }, { sky: { x: 340, z: -560, r: 26, h: 44 } }, { sky: { x: 330, z: -50, r: 46, h: 40 } }, { sky: { x: PENS[2].x - 60, z: -120, r: 34, h: 38 } }, { sky: { x: -150, z: -150, r: 26, h: 62 } }, { sky: { x: 90, z: 20, r: 40, h: 34 } }], { scale: [1.5, 1.8], shadow: false, distance: 260 })
        // las tierras nuevas: caballos sueltos en los llanos, ciervos entre las secuoyas y al pie de la Sierra Blanca, conejos, y águilas sobre el cañón
        this.herd('horse', [...field(1840, -640, 24, 6), ...field(1560, -90, 20, 4)]); this.herd('stag', [...field(-880, -1740, 22, 3), ...field(-1360, -2060, 20, 2), ...field(-330, -1500, 18, 2), ...field(900, -1720, 20, 3)])
        this.herd('cow', field(1770, -330, 18, 5)); this.herd('rabbit', [...field(1400, -340, 10, 3), ...field(-1130, -470, 10, 3)], { distance: 45 }); this.herd('eagle', [{ sky: { x: 1560, z: -1900, r: 52, h: 96 } }, { sky: { x: 1800, z: -1870, r: 40, h: 84 } }])
        // el Lejano Oeste: manadas entre las torres, ciervos en los alerces y águilas por encima
        this.herd('horse', [...field(-2830, -840, 26, 6), ...field(-3330, -640, 24, 5), ...field(-2360, -1010, 18, 3)]); this.herd('stag', [...field(-2360, -2160, 20, 2), ...field(-2900, -2290, 20, 2), ...field(-2470, -1700, 20, 2)]); this.herd('doe', [...field(-2360, -2160, 20, 4), ...field(-2900, -2290, 20, 4), ...field(-2470, -1700, 20, 3)], { scale: [0.82, 1] })
        this.herd('goat', field(-2900, -400, 14, 6), { scale: [0.8, 1.08] }); this.herd('sheep', field(-2560, -1960, 12, 6), { scale: [0.85, 1.08] }); this.herd('rabbit', [...field(-2700, -560, 12, 3), ...field(-2620, -1880, 12, 3)], { distance: 45 }); this.herd('eagle', [{ sky: { x: -2620, z: -860, r: 60, h: 128 } }, { sky: { x: -3080, z: -800, r: 48, h: 132 } }, { sky: { x: -3050, z: -2380, r: 44, h: 120 } }], { scale: [1.5, 1.8], shadow: false, distance: 260 })
        this.herd('gull_fly', Array.from({ length: 15 }, (_, i) => ({ sky: { x: -90 + (i * 47) % 160, z: 152 + (i * 13) % 34, r: 18 + (i * 5) % 22, h: 6 + (i * 3) % 12 } })), { scale: [1.4, 1.7], shadow: false, distance: 160 })
    }

    allowed(a, x, z)
    {
        const r = a.area
        if(r.hx ? Math.abs(x - r.x) > r.hx || Math.abs(z - r.z) > r.hz : Math.hypot(x - r.x, z - r.z) > r.r) return false
        if(PONDS.some(q => Math.hypot(x - q.x, z - q.z) < q.r * 1.15)) return false
        return a.y ? true : riverMargin(x, z) > 0.6 && (valley(x, z) ? z < coastZ(x) - 1 : shore(x, z) > 1)
    }

    update(dt, elapsed, player)
    {
        if(!this.models) return
        dt = Math.min(dt, 0.05); const eye = player.position, cam = player.camera; this.night = this.hour < 6.5 || this.hour > 21; this.idle = player.speed > 0.3 ? 0 : this.idle + dt
        let fx = 0, fz = 0; if(cam) { const e = cam.matrixWorld.elements; fx = -e[8]; fz = -e[10] }
        for(const g of this.groups.values()) { g.until -= dt; g.fear = Math.max(0, g.fear - dt); if(g.march) g.march.until -= dt; if(g.until <= 0) { g.calm = Math.random() < (this.night ? 0.85 : 0.35) ? 1 : 0; g.until = 40 + Math.random() * 110 } }
        for(const h of this.herds)
        {
            const k = h.kind; let nearest = Infinity; h.mesh.begin(); h.wing?.begin()
            for(const a of h.items)
            {
                if(k.gait === 'fly') { a.path.update(dt); a.rig.w = a.path.w }
                if(a.fuera) continue
                const dx = a.x - eye.x, dz = a.z - eye.z, d = Math.hypot(dx, dz); if(d > h.distance + 8 && !a.fly) { a.awake = false; continue }
                if(!a.awake) { a.awake = true; if(a.led) a.rig.reset(); else this.wake(a, k) }
                if(a.led) { if(a.hidden) { a.awake = false; continue } a.w = LED } else if(a.mando) { /* lo lleva Montura */ } else if(k.gait !== 'fly') { if(a.fly) this.flight(a, k, dt, eye); else this.live(a, k, dt, elapsed, eye, d, player) }
                if(d > h.distance) continue
                this.ground(a, k)
                const body = a.fly ? a.wings : a.rig; if(a.mando !== 'montado') body.update(dt, a.fly ? a.fly.path.w : k.gait === 'fly' ? a.path.w : a.w); a.phase = (body.phase ?? 0) * (k.gait === 'walk' ? 6.283 : 1)
                // a la espalda y lejos no se dibujan, pero siguen con lo suyo
                if(cam && d > 26 && dx * fx + dz * fz < -d * 0.25) continue
                nearest = Math.min(nearest, d)
                // los pequeños andan por encima de la nieve; a los grandes les llega a las patas
                const lift = this.snow && k.gait !== 'fly' && k.gait !== 'swim' && !a.still && !a.tied && !a.fly && !a.propio && !a.mando ? Math.max(this.snow.weather.depth * 0.16, this.snow.weather.depth - k.r * 0.7) : 0
                ;(a.fly ? h.wing : h.mesh).add(body.pose, a, a.y + a.g + lift, d)
            }
            const simple = nearest > reach.lod * 0.7; h.mesh.end(simple); h.wing?.end(simple)
        }
    }

    // altura y cuesta del terreno bajo el animal: fuera de los dos valles llanos, la isla tiene relieve
    ground(a, k)
    {
        if(a.led || a.propio || a.mando) return // lo lleva la carreta, o su dueño
        if(k.gait === 'fly' || k.gait === 'swim' || a.still || a.tied || a.fly || valley(a.x, a.z)) { a.g = a.gx = a.gz = 0; return }
        const e = Math.max(0.3, k.r); a.g = Math.max(sample(a.x, a.z), -0.3)
        a.gx = clamp((sample(a.x + e, a.z) - sample(a.x - e, a.z)) / (2 * e), -0.6, 0.6); a.gz = clamp((sample(a.x, a.z + e) - sample(a.x, a.z - e)) / (2 * e), -0.6, 0.6)
    }

    // al acercarte ya está en mitad de algo, no arranca desde cero
    wake(a, k) { if(k.gait === 'fly') return; a.fly = null; a.rig.reset(); if(a.tied) return; this.choose(a); if('lie' in a.rig && a.w.lie) { a.rig.lie = 1 } a.until *= Math.random() }

    choose(a, act = null)
    {
        const list = HABITS[a.name], h = act ? list.find(q => q[0] === act) ?? [act, 1, 1, 2, 4] : pick(list, a.still ? (this.night ? 2 : 1) : a.group?.calm || this.night ? 2 : 1)
        if(a.act === h[0] && !act && !/graze|peck|look/.test(h[0])) return this.choose(a, 'look')
        a.act = h[0]; a.until = h[3] + Math.random() * (h[4] - h[3]); a.w = { ...DO[a.act] }; a.target = null; a.nibble = 1 + Math.random() * 3
        if(a.act === 'lie' && BIG.has(a.name) && Math.random() < (this.night ? 0.5 : 0.15)) { a.w.chew = 0; a.w.drowsy = 1; if(a.name === 'horse' && Math.random() < 0.6) a.w.flat = 1 }
        if(a.name === 'rooster' || a.name === 'gull') a.w.flap = a.name === 'rooster' && a.act === 'crow'
        if(a.act === 'walk')
        {
            // van adonde están los demás, no cada uno a una esquina
            // y siguen más o menos hacia donde ya miran: nadie se da la vuelta porque sí
            const r = a.area, g = a.group, k = KINDS[a.name], many = g && g.items.length > 2, mate = many && Math.random() < 0.4 ? g.items[Math.floor(Math.random() * g.items.length)] : null; let best = 1e9
            const march = many && g.march?.until > 0 && g.march.name === a.name ? g.march : null
            for(let n = 0; n < 18; n++)
            {
                const x = march && n < 6 ? a.x + march.dx + (Math.random() - 0.5) * 3 : mate && n < 8 ? mate.x + (Math.random() - 0.5) * 6 : r.x + (Math.random() - 0.5) * 2 * (r.hx ?? r.r), z = march && n < 6 ? a.z + march.dz + (Math.random() - 0.5) * 3 : mate && n < 8 ? mate.z + (Math.random() - 0.5) * 6 : r.z + (Math.random() - 0.5) * 2 * (r.hz ?? r.r)
                const q = Math.hypot(x - a.x, z - a.z); if(q < Math.max(1, k.arc * 2.2) || !this.allowed(a, x, z)) continue
                const t = Math.abs(wrap(Math.atan2(x - a.x, z - a.z) - a.yaw)), cost = Math.max(0, t - 0.5) * 3 + Math.random() * 1.2 - (march && n < 6 ? 1.5 : 0); if(cost < best) { best = cost; a.target = { x, z } }
            }
            // si uno echa a andar, los demás suelen ir detrás
            if(a.target && many && !march && BIG.has(a.name) && Math.random() < 0.5) { g.march = { dx: a.target.x - a.x, dz: a.target.z - a.z, until: 9, name: a.name }; for(const o of g.items) if(o !== a && o.name === a.name && /graze|look|chew/.test(o.act) && Math.hypot(o.x - a.x, o.z - a.z) < 14 && Math.random() < 0.6) { o.until = Math.min(o.until, 1 + Math.random() * 5); o.next = 'walk' } }
            a.gusto = 0.8 + Math.random() * 0.4
        }
        if(a.act === 'fly') this.takeOff(a)
    }

    live(a, k, dt, t, eye, d, player)
    {
        // enganchado a un coche o atado: cabecea, cambia el peso de pata y mira alrededor
        if(a.tied) { const q = Math.sin(t * 0.13 + a.seed * 40), l = Math.sin(t * 0.21 + a.seed * 17); a.w = { graze: a.drink ? 0.75 + Math.sin(t * 0.5) * 0.15 : 0, neck: Math.max(0, q) * 0.3, rest: l > 0.2 ? 1 : 0, lookYaw: d < 7 ? clamp(wrap(Math.atan2(eye.x - a.x, eye.z - a.z) - a.yaw), -0.9, 0.9) : l * 0.35 }; a.speed = 0; return }
        a.until -= dt; const w = a.w, toYou = wrap(Math.atan2(eye.x - a.x, eye.z - a.z) - a.yaw), height = Math.atan2((eye.y ?? 0) + 1.5 - a.y - (a.g ?? 0) - (k.r > 0.5 ? 1.2 : 0.4) * a.size, Math.max(d, 0.8))
        const see = (far) => { w.lookYaw = Math.abs(toYou) < 2.3 ? clamp(toYou, -1.45, 1.45) : undefined; w.lookPitch = clamp(-height * 0.8, -0.6, 0.6) }
        if(a.still) { if(a.until <= 0) this.choose(a); if(d < 5 && a.act === 'look') see(); else w.lookYaw = w.lookPitch = undefined; return }

        // ── miedo: primero levanta la cabeza y mira, luego se aparta, y si corres hacia él, huye; los demás se contagian
        const moving = player.speed > 0.3, fast = player.speed > 3, shy = k.shy * (fast ? 1.25 : 0.75) * (a.propio ? 0 : 1 - (a.fe ?? 0) * (fast ? 0.2 : 0.95)), g = a.group
        if(k.shy && moving && d < shy && a.act !== 'flee') { this.scare(a, k); if(g) g.fear = Math.max(g.fear, 1.2) }
        else if(g?.fear > 0 && a.act !== 'flee' && k.shy > 3 && d < shy * 2.6 && Math.random() < dt * 5) this.scare(a, k)
        else if(k.shy > 1 && !a.propio && !(a.fe > 0.5) && moving && d < k.shy * 1.7 + 2 && !/flee|alert|lie|nap|nest/.test(a.act) && Math.random() < dt * 2.5) { this.choose(a, 'alert'); a.w = { alert: 1, neck: -0.12 }; a.until = 2.5 + Math.random() * 3 }
        if(a.fly) return

        if(a.name === 'dog') this.dog(a, k, dt, d, toYou, eye, player)
        if(a.until <= 0) { const was = a.act; if(was === 'flee') { this.choose(a, 'alert'); a.w = { alert: 1, neck: -0.12 }; a.until = 3 + Math.random() * 4 } else if(was === 'roll') this.choose(a, 'shake'); else if(/^(nap|bask)$/.test(was)) this.choose(a, 'stretch'); else { const next = a.next; a.next = null; this.choose(a, next) } }

        let want = 0, aim = a.yaw; const W = a.w, R = k.arc * (a.size ?? 1), free = (h, far) => this.allowed(a, a.x + Math.sin(h) * far, a.z + Math.cos(h) * far)
        if(a.act === 'alert' || (a.act === 'look' && d < 7) || (a.act === 'sit' && d < 9)) see(); else if(!a.pet) W.lookYaw = W.lookPitch = undefined
        if(a.act === 'flee')
        {
            // todos huyen hacia el mismo lado, en línea casi recta; el conejo sí quiebra
            want = k.run * (0.75 + a.seed * 0.25) * (fast || k.shy > 6 ? 1 : 0.45); aim = (a.away ?? a.yaw) + (a.name === 'rabbit' ? Math.sin(t * 2.2 + a.seed * 9) * 0.55 : Math.sin(t * 0.7 + a.seed * 9) * 0.12)
        }
        else if(a.act === 'follow') { aim = a.yaw + toYou; want = (a.goal ?? 0) * clamp(1.45 - Math.abs(toYou) * 0.55, 0.12, 1) }
        else if(a.act === 'walk')
        {
            if(!a.target) a.until = 0
            else
            {
                const dx = a.target.x - a.x, dz = a.target.z - a.z, q = Math.hypot(dx, dz), to = Math.atan2(dx, dz)
                // llegado, o el sitio cae dentro de su propia curva: se da por bueno, no lo rodea
                if(q < 0.45 || (q < R * 1.7 && Math.abs(wrap(to - a.yaw)) > 0.9)) { a.until = Math.min(a.until, 0.1); a.target = null } else { want = k.speed * (a.gusto ?? 1) * clamp(q / 0.9, 0.45, 1); aim = to }
            }
        }
        else if(a.act === 'graze' || a.act === 'sniff' || a.act === 'peck' || a.act === 'dig')
        {
            // come, da un par de pasos sin levantar la cabeza y sigue; a ratos la levanta y mastica. Va siempre hacia delante, con un rumbo que cambia poco a poco
            a.nibble -= dt; a.course ??= a.yaw; if(Math.abs(wrap(a.course - a.yaw)) > 0.9) a.course = a.yaw
            if(a.nibble < 0) { if(a.stroll) { a.stroll = 0; a.nibble = (a.act === 'sniff' ? 0.6 : 2.5) + Math.random() * 4 } else if(Math.random() < 0.22 && a.act !== 'dig') { a.pause = 1.5 + Math.random() * 2.5; a.nibble = a.pause + 1 } else { a.stroll = 1; a.nibble = 0.7 + Math.random() * (a.act === 'sniff' ? 2.2 : 1.1); a.course = a.yaw + (Math.random() - 0.5) * 0.55 } }
            a.pause = Math.max(0, (a.pause ?? 0) - dt); const eat = a.pause > 0 ? 0 : 1; if('graze' in W) { W.graze = eat; W.chew = 1 - eat } else if('peck' in W) W.peck = eat
            if(a.stroll && eat) { want = k.speed * (a.act === 'sniff' ? 0.75 : 0.5); aim = a.course }
        }
        // echado no se anda: antes hay que levantarse
        const down = Math.max(a.rig.lie ?? 0, (a.rig.H ?? 0) * 0.9, a.rig.s.sit ?? 0); if(want > 0 && down > 0.12) want = 0

        // ── ve la valla, el agua o el borde del prado antes de llegar y se va abriendo hacia el lado libre
        let shut = false
        if(want > 0 && a.act !== 'follow')
        {
            const far = k.r + R * (0.9 + clamp(a.speed / k.run) * 2.2)
            if(!free(a.yaw, far))
            {
                a.side ??= 0; if(!a.side) { const l = free(a.yaw + 0.7, far) + free(a.yaw + 1.3, far) + free(a.yaw + 2, far), q = free(a.yaw - 0.7, far) + free(a.yaw - 1.3, far) + free(a.yaw - 2, far), c = Math.sign(wrap(Math.atan2(a.area.x - a.x, a.area.z - a.z) - a.yaw)) || 1; a.side = l > q ? 1 : q > l ? -1 : c }
                a.hug = 0.6; if(a.act === 'walk' && !a.target) a.until = 0
            }
            if((a.hug = Math.max(0, (a.hug ?? 0) - dt)) > 0) { aim = a.yaw + a.side * 1.1; a.course = a.yaw + a.side * 0.4; if(a.act === 'flee') a.away = a.yaw + a.side * 0.5; shut = !free(a.yaw, k.r * 0.7 + 0.25); if(shut) want *= a.act === 'flee' ? 0.3 : 0.12 } else a.side = 0
        }

        // ── andar describe curvas: cuanto más despacio va, más cerrada puede ser, pero nunca gira como una peonza
        const turn = wrap(aim - a.yaw); if(Math.abs(turn) > 0.8 && want > 0 && !shut) want *= a.act === 'flee' ? 0.75 : 0.7
        a.speed += clamp(want - a.speed, -dt * (k.run * 0.5 + 0.5), dt * (k.run * 0.4 + 0.35)); if(want === 0 && a.speed < 0.03) a.speed = 0
        const quick = a.act === 'flee' || a.act === 'follow', most = Math.min(k.turn * (quick ? 1 : 0.6), a.speed / R * (quick ? 1.7 : 1) + (shut ? k.turn * 0.35 : a.act === 'follow' && Math.abs(turn) > 0.6 ? k.turn * 0.5 : 0))
        const spin = down > 0.12 || (want === 0 && a.speed === 0) ? 0 : clamp(turn * (quick ? 2.6 : 1.3), -most, most); a.spin += (spin - a.spin) * ease(dt, quick ? 6 : 3); a.yaw += a.spin * dt
        // si ya ha dado media vuelta seguida, se para un rato en vez de seguir girando
        a.wheel = (a.wheel ?? 0) * (1 - ease(dt, 0.09)) + a.spin * dt; if(Math.abs(a.wheel) > 1.9 && !quick && !shut) { a.wheel = 0; a.stroll = 0; a.nibble = 4 + Math.random() * 4; a.course = a.yaw; if(a.act === 'walk') { this.choose(a, BIG.has(a.name) ? 'graze' : 'look'); a.target = null } }
        // la cabeza va por delante: mira adonde piensa girar
        if(want > 0 && W.lookYaw === undefined && !a.pet && Math.abs(turn) > 0.12) W.lookYaw = clamp(turn * 0.7, -0.8, 0.8)
        if(a.speed > 0.02)
        {
            const v = a.speed * dt * (a.rig.pace ?? 1), nx = a.x + Math.sin(a.yaw) * v, nz = a.z + Math.cos(a.yaw) * v
            if(a.act === 'follow' ? riverMargin(nx, nz) > 0.3 : this.allowed(a, nx, nz)) { a.x = nx; a.z = nz; a.out = 0 }
            else
            {
                a.speed *= 1 - ease(dt, 6)
                // se quedó fuera de su prado (lo empujaron o entró asustado): vuelve despacio hacia dentro
                if(!this.allowed(a, a.x, a.z)) { const r = a.area, c = Math.hypot(r.x - a.x, r.z - a.z) || 1; a.x += (r.x - a.x) / c * dt * 0.4; a.z += (r.z - a.z) / c * dt * 0.4 }
            }
            const px = a.x, pz = a.z, probe = { x: a.x, z: a.z }, own = a.body; if(own) own.r = 0
            this.colliders.resolve(probe, k.r * 0.7); a.x = probe.x; a.z = probe.z
            if(own) { own.r = k.r; own.x = a.x; own.z = a.z }
            // si choca, rodea el obstáculo por un lado en vez de empujarlo
            if(Math.hypot(a.x - px, a.z - pz) > v * 0.5) { a.stuck = (a.stuck ?? 0) + dt; if(a.stuck > 0.35) { a.stuck = 0; if(!(a.hug > 0)) a.side = Math.sin(a.yaw) * (a.z - pz) - Math.cos(a.yaw) * (a.x - px) > 0 ? -1 : 1; a.hug = 0.8 } } else a.stuck = 0
        }
        // no se pisan unos a otros
        if(g && !a.body && a.speed > 0.02) for(const o of g.items) if(o !== a) { const dx = a.x - o.x, dz = a.z - o.z, q = Math.hypot(dx, dz), m = k.r * 1.7; if(q < m && q > 1e-3) { a.x += dx / q * (m - q) * dt * 3; a.z += dz / q * (m - q) * dt * 3 } }
        if(k.gait === 'swim') { const r = riverAt(a.x, a.z); a.y = (r?.level ?? -0.5) - 0.045 + Math.sin(t * 1.7 + a.seed * 20) * 0.012; }
    }

    scare(a, k)
    {
        if(k.wings) { a.group && (a.group.fear = 1.5); this.takeOff(a); return }
        a.act = 'flee'; a.w = { neck: -0.1, tail: k.shy > 6 ? 1.2 : 0.4, alert: 0.6 }; a.until = 1.8 + a.seed * 1.6 + (k.shy > 6 ? 2 : 0); a.target = null; const eye = this.player.position, g = a.group, away = Math.atan2(a.x - eye.x, a.z - eye.z)
        if(g && g.fear > 0 && g.away !== undefined && Math.abs(wrap(g.away - away)) < 1) a.away = g.away + (a.seed - 0.5) * 0.3; else { a.away = away + (a.seed - 0.5) * 0.5; if(g) g.away = a.away }
    }

    // el perro del refugio te acompaña: trota a tu lado, se sienta cuando te paras, juega, se tumba si tardas
    dog(a, k, dt, d, toYou, eye, player)
    {
        const water = riverMargin(eye.x, eye.z) > 0 && Math.abs((eye.y ?? 0) - a.y - (a.g ?? 0)) < 2.5, W = a.w; a.joy = Math.max(0, (a.joy ?? 0) - dt)
        if(!a.pet)
        {
            if(d < 7 && d > 1.7 && water && !a.met && this.allowed(a, eye.x, eye.z) && a.act !== 'follow') { this.choose(a, 'follow'); a.until = 5; a.met = 40; a.joy = 14 } // sale a saludarte
            a.met = Math.max(0, (a.met ?? 0) - dt) || 0
        }
        const heel = 1.9 + a.seed * 0.5
        if((a.pet && d > 3.4 && d < 30 && water) || a.act === 'follow')
        {
            if(a.act !== 'follow') { this.choose(a, 'follow'); a.joy = Math.max(a.joy, 6) }
            a.until = 0.5; a.goal = d < heel ? 0 : clamp(Math.max(player.speed, 0.6) * 0.9 + (d - heel) * 0.9, 0.7, d > 9 ? k.run * 1.25 : k.run); a.w.wag = d < 5 ? 0.6 : 0.2; a.w.pant = 1; a.w.lookYaw = clamp(toYou, -0.8, 0.8)
            if(d < heel && a.speed < 0.3) { this.choose(a, this.idle > 0.5 ? (Math.random() < 0.3 ? 'stretch' : 'sit') : 'look'); if(this.idle < 0.5) a.until = 1.2 }
        }
        else if(a.pet && d < 6 && player.speed > 0.5 && /sit|look|sniff|walk/.test(a.act) && a.until > 2) a.until = 1 + Math.random()
        if(/^(sit|look|lie|stretch|follow)$/.test(a.act) && d < 6) { a.w.wag = Math.max(a.act === 'follow' ? a.w.wag ?? 0 : 0, a.joy > 0 ? 0.9 : d < 2.2 ? 0.55 : 0.12); a.w.lookYaw = Math.abs(toYou) < 2 ? clamp(toYou, -1.3, 1.3) : undefined; a.w.lookPitch = -clamp(1.0 / Math.max(d, 1), 0, 0.55); a.w.tilt = a.act === 'sit' && d < 3 ? noise(this.idle * 0.35 + a.seed) > 0.35 ? 0.28 : 0 : 0 }
    }

    takeOff(a)
    {
        const land = () => { const r = a.area; for(let n = 0; n < 20; n++) { const x = r.x + (Math.random() - 0.5) * 2 * r.r, z = r.z + (Math.random() - 0.5) * 2 * r.r; if(this.allowed(a, x, z) && Math.hypot(x - this.player.position.x, z - this.player.position.z) > 7) return { x, y: 0, z } } return null }
        a.fly = { path: new Vuelo(a, { from: { x: a.x, y: a.y, z: a.z }, away: this.player.position, cruise: KINDS[a.name].cruise, land, home: a.area }) }; a.wings.s.brake = 1; this.onWings?.(a)
    }
    flight(a, k, dt) { if(a.fly.path.update(dt)) { a.fly = null; a.y = 0; a.speed = 0; a.rig.reset(); this.choose(a, Math.random() < 0.5 ? 'shake' : 'look') } }
}
