import { wildGround, tunnelOf, near as nearest, trail, aridity, slope, valley, shore, waterAt } from '../world/wild.js'
import { coastZ, SAND } from '../world/coast.js'
import { riverAt, FALLS } from '../world/river.js'
import { avenueHeight } from '../world/avenue.js'
import { distanceToShapes } from '../world/shapes.js'

// Sonido del mundo, sintetizado sobre la marcha: no descarga ni un solo archivo.
const KEY = 'mundo3d.sound'
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const pick = (l) => l[Math.floor(Math.random() * l.length)]
const near = (d, full, none) => clamp((none - d) / (none - full)) ** 2

export class Sound
{
    constructor({ shapes })
    {
        this.shapes = shapes
        this.on = true
        try { this.on = localStorage.getItem(KEY) !== 'off' } catch(e) { /* sin almacenamiento */ }
        this.stride = 0; this.foot = 1; this.clock = 0; this.bird = 1.5; this.cricket = 0.5; this.sheep = 12; this.beat = 0; this.wasGrounded = true
    }

    // los navegadores solo dejan sonar tras un clic: se llama al pulsar «Jugar»
    start()
    {
        if(this.ctx) return
        const Context = window.AudioContext ?? window.webkitAudioContext
        if(!Context) return
        const c = this.ctx = new Context()
        this.master = c.createGain(); this.master.gain.value = 0
        const limit = c.createDynamicsCompressor(); limit.threshold.value = -14; limit.ratio.value = 5
        this.master.connect(limit).connect(c.destination)
        // todo lo de fuera pasa por un filtro que se cierra al entrar en una casa
        this.outside = c.createBiquadFilter(); this.outside.type = 'lowpass'; this.outside.frequency.value = 16000; this.outside.connect(this.master)
        this.inside = c.createGain(); this.inside.connect(this.master)

        const make = (seconds, fill) => { const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate); fill(b.getChannelData(0)); return b }
        this.white = make(3, d => { for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 })
        // ruido rosa con las puntas cosidas para que el bucle no se note
        this.pink = make(7, d =>
        {
            let a = 0, b = 0, e = 0
            for(let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = 0.997 * a + w * 0.03; b = 0.963 * b + w * 0.08; e = 0.57 * e + w * 0.2; d[i] = (a + b + e) * 1.25 }
            const n = c.sampleRate * 0.4 | 0, L = d.length
            for(let i = 0; i < n; i++) { const t = i / n; d[L - n + i] = d[L - n + i] * Math.sqrt(1 - t) + d[i] * Math.sqrt(t) }
            d.copyWithin(0, n, L)
        })
        const loop = (buffer, filters, out = this.outside, rate = 1) =>
        {
            const s = c.createBufferSource(); s.buffer = buffer; s.loop = true; s.loopEnd = buffer.duration - (buffer === this.pink ? 0.4 : 0); s.playbackRate.value = rate
            let node = s; const made = filters.map(([type, f, q]) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q ?? 0.7; node = node.connect(x); return x })
            const g = c.createGain(), pan = c.createStereoPanner?.(); g.gain.value = 0; node.connect(g); if(pan) { g.connect(pan); pan.connect(out) } else g.connect(out)
            s.start(0, Math.random() * 2)
            return { gain: g.gain, pan: pan?.pan, filters: made }
        }
        this.wind = loop(this.pink, [['bandpass', 320, 0.6]])
        this.howl = loop(this.pink, [['bandpass', 540, 7]], this.outside, 0.8)
        this.leaves = loop(this.white, [['highpass', 2600], ['lowpass', 7800]])
        this.river = loop(this.pink, [['bandpass', 900, 0.5]], this.outside, 1.3)
        this.babble = loop(this.pink, [['bandpass', 1900, 1.6]], this.outside, 0.7)
        this.fall = loop(this.white, [['lowpass', 1500, 0.4]])
        this.waves = loop(this.pink, [['lowpass', 900, 0.4]])
        this.hiss = loop(this.white, [['bandpass', 3800, 0.6]])
        this.fire = loop(this.pink, [['lowpass', 260]], this.inside)
        this.steam = loop(this.white, [['bandpass', 3000, 0.5]])
        this.wheels = loop(this.pink, [['lowpass', 190, 1]])
    }

    toggle()
    {
        this.on = !this.on
        try { localStorage.setItem(KEY, this.on ? 'on' : 'off') } catch(e) { /* sin almacenamiento */ }
        if(this.on) this.start()
        return this.on
    }

    // golpe corto de ruido filtrado
    puff({ f = 800, q = 1, type = 'bandpass', gain = 0.2, attack = 0.004, decay = 0.1, delay = 0, pan = 0, out = this.outside, sweep = 0 })
    {
        const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), x = c.createBiquadFilter(), g = c.createGain()
        s.buffer = this.white; x.type = type; x.frequency.setValueAtTime(f, t); if(sweep) x.frequency.exponentialRampToValueAtTime(sweep, t + attack + decay); x.Q.value = q
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
        s.connect(x).connect(g); this.place(g, pan, out); s.start(t, Math.random() * 2, attack + decay + 0.05)
    }
    tone({ f, to = f, gain = 0.1, attack = 0.01, decay = 0.2, delay = 0, type = 'sine', pan = 0, out = this.outside, vibrato = 0, rate = 30 })
    {
        const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(), end = t + attack + decay
        o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, end)
        if(vibrato) { const v = c.createOscillator(), d = c.createGain(); v.frequency.value = rate; d.gain.value = vibrato; v.connect(d).connect(o.frequency); v.start(t); v.stop(end) }
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, end)
        o.connect(g); this.place(g, pan, out); o.start(t); o.stop(end + 0.02)
    }
    place(node, pan, out) { const p = pan && this.ctx.createStereoPanner?.(); if(p) { p.pan.value = clamp(pan, -1, 1); node.connect(p).connect(out) } else node.connect(out) }

    door() { if(!this.ready) return; this.puff({ f: 300, gain: 0.16, decay: 0.09, out: this.master }); for(let i = 0; i < 7; i++) this.tone({ f: 210 + i * 14 + Math.random() * 20, to: 230 + i * 12, type: 'sawtooth', gain: 0.007, attack: 0.02, decay: 0.05, delay: 0.08 + i * 0.055, out: this.master }) }
    whistle() { if(!this.ready || !(this.trainAt >= 0.004)) return; const g = 0.11 * Math.sqrt(this.trainAt); for(const [d, l] of [[0, 0.45], [0.75, 1.3]]) for(const f of [523, 622, 784]) this.tone({ f: f * 0.985, to: f, gain: g, attack: 0.08, decay: l, delay: d, type: 'triangle', vibrato: 4, rate: 6, pan: this.trainPan }) }

    // campana de pie del tranvía
    tram(d) { if(!this.ready) return; const g = 0.1 * Math.max(0, 1 - d / 110) ** 2; if(g < 0.002) return; for(const t of [0, 0.17]) for(const [k, v] of [[1, 1], [2.76, 0.5], [5.4, 0.22]]) this.tone({ f: 1180 * k, gain: g * v, attack: 0.002, decay: 0.7 / k ** 0.4, delay: t }) }

    // golpe de un objeto: madera, metal, balón o paja
    // un barreno o un derrumbe: golpe sordo, retumbo y piedras que caen
    boom(k = 1)
    {
        if(!this.ready) return; const out = this.master; this.puff({ f: 90, q: 0.6, gain: 1.4 * k, attack: 0.004, decay: 1.5, out }); this.puff({ f: 340, q: 0.5, gain: 0.8 * k, attack: 0.002, decay: 0.5, out }); this.tone({ f: 62, to: 28, gain: 0.5 * k, attack: 0.004, decay: 1.3, out })
        for(let i = 0; i < 26; i++) this.puff({ f: 300 + Math.random() * 1400, q: 1.4, gain: 0.22 * k * Math.random(), attack: 0.002, decay: 0.08, delay: 0.3 + Math.random() * 2.4, out })
    }
    knock(kind, force = 0.5)
    {
        if(!this.ready || !(force >= 0.03)) return
        const g = Math.min(1, force), r = 0.85 + Math.random() * 0.3, out = this.master, now = this.ctx.currentTime; if(now - (this.knocked ?? 0) < 0.045) return; this.knocked = now
        if(kind === 'metal') { for(const f of [1, 2.32, 3.9]) this.tone({ f: 640 * f * r, gain: 0.05 * g / f, attack: 0.002, decay: 0.35, out }); this.puff({ f: 2600, q: 1, gain: 0.12 * g, decay: 0.03, out }) }
        else if(kind === 'ball') { this.tone({ f: 170 * r, to: 95, gain: 0.3 * g, attack: 0.002, decay: 0.09, out }); this.puff({ f: 900 * r, q: 0.8, gain: 0.16 * g, decay: 0.04, out }) }
        else if(kind === 'grass') this.puff({ f: 900 * r, q: 0.5, gain: 0.2 * g, attack: 0.015, decay: 0.16, out })
        else { this.puff({ f: 230 * r, q: 3, gain: 0.55 * g, decay: 0.1, out }); this.puff({ f: 780 * r, q: 2.5, gain: 0.2 * g, decay: 0.05, out }) }
    }
    // picar piedra, cavar, vaciar en la vagoneta; y el tintineo de una pepita
    strike(kind, vein = 0)
    {
        if(!this.ready) return; const r = 0.92 + Math.random() * 0.16, out = this.master
        if(kind === 'mina') { for(const [f, g, d] of [[2350, 0.05, 0.16], [3870, 0.03, 0.1], [5200, 0.016, 0.07]]) this.tone({ f: f * r * (1 + vein * 0.12), gain: g, attack: 0.001, decay: d, out }); this.puff({ f: 1500 * r, q: 0.7, gain: 0.34, attack: 0.001, decay: 0.05, out }); this.puff({ f: 260 * r, q: 1.2, gain: 0.4, attack: 0.001, decay: 0.09, out }); for(let i = 0; i < 4; i++) this.puff({ f: 1800 + Math.random() * 2400, q: 3, gain: 0.05 + Math.random() * 0.04, attack: 0.001, decay: 0.03, delay: 0.16 + Math.random() * 0.4, out }) }
        else if(kind === 'cart') for(let i = 0; i < 14; i++) { this.puff({ f: 500 + Math.random() * 1500, q: 1.6, gain: 0.16, attack: 0.002, decay: 0.07, delay: i * 0.055 + Math.random() * 0.04, out }); if(i % 3 === 0) this.tone({ f: 420 * r + Math.random() * 200, gain: 0.03, attack: 0.001, decay: 0.2, delay: i * 0.055, out }) }
        else if(kind === 'yunque') { for(const [f, g, d] of [[1480, 0.06, 0.5], [3120, 0.045, 0.42], [4730, 0.02, 0.28]]) this.tone({ f: f * r, gain: g, attack: 0.001, decay: d, out }); this.puff({ f: 900 * r, q: 1.2, gain: 0.2, attack: 0.001, decay: 0.05, out }) }
        else if(kind === 'martillo') { this.puff({ f: 620 * r, q: 2.2, gain: 0.34, attack: 0.001, decay: 0.06, out }); this.puff({ f: 1900 * r, q: 1.4, gain: 0.12, attack: 0.001, decay: 0.03, out }); this.tone({ f: 2100 * r, gain: 0.012, attack: 0.001, decay: 0.06, out }) }
        else if(kind === 'pison') { this.puff({ f: 120 * r, q: 1.1, gain: 0.5, attack: 0.002, decay: 0.12, out }); this.puff({ f: 900 * r, q: 0.7, gain: 0.12, attack: 0.002, decay: 0.09, out }) }
        else if(kind === 'piedra') { this.puff({ f: 780 * r, q: 2.4, gain: 0.3, attack: 0.001, decay: 0.05, out }); this.puff({ f: 2600 * r, q: 1.8, gain: 0.12, attack: 0.001, decay: 0.03, out }); this.tone({ f: 1650 * r, gain: 0.01, attack: 0.001, decay: 0.05, out }) }
        else if(kind === 'pesca') this.puff({ f: 700 * r, q: 0.8, gain: 0.07, attack: 0.02, decay: 0.2, out })
        else { this.puff({ f: 330 * r, q: 0.9, gain: 0.3, attack: 0.004, decay: 0.1, out }); this.puff({ f: 1300 * r, q: 0.6, gain: 0.08, attack: 0.02, decay: 0.18, out }) }
    }
    gleam() { if(this.ready) [1568, 2093, 2637].forEach((f, i) => this.tone({ f, gain: 0.035, attack: 0.003, decay: 0.6, delay: 0.1 + i * 0.07, out: this.master })) }
    // un baúl: el cierre, la bisagra y unas notas de caja de música
    chest() { if(!this.ready) return; const out = this.master; this.knock('metal', 0.5); for(let i = 0; i < 9; i++) this.tone({ f: 170 + i * 11 + Math.random() * 16, to: 185 + i * 12, type: 'sawtooth', gain: 0.008, attack: 0.02, decay: 0.06, delay: 0.12 + i * 0.075, out }); [523, 659, 784, 1047, 988, 1319].forEach((f, i) => { this.tone({ f, gain: 0.05, attack: 0.004, decay: 0.9, delay: 0.75 + i * 0.13, out }); this.tone({ f: f * 3.01, gain: 0.008, attack: 0.003, decay: 0.3, delay: 0.75 + i * 0.13, out }) }) }
    // roce de la ropa y de la mano al agarrarse, tomar impulso o sentarse
    body(kind)
    {
        if(!this.ready) return
        const r = 0.9 + Math.random() * 0.2, out = this.master
        if(kind === 'swim') { this.puff({ f: 520 * r, sweep: 1500, q: 0.7, gain: 0.13, attack: 0.12, decay: 0.34, out }); this.tone({ f: 360 * r, to: 760 * r, gain: 0.018, decay: 0.09, delay: 0.2, out }); return }
        if(kind === 'splash') { this.puff({ f: 420 * r, sweep: 2100, q: 0.5, gain: 0.5, attack: 0.008, decay: 0.55, out }); this.puff({ f: 2600 * r, q: 0.6, gain: 0.16, attack: 0.04, decay: 0.5, delay: 0.06, out }); for(let i = 0; i < 4; i++) this.tone({ f: (300 + i * 90) * r, to: (700 + i * 160) * r, gain: 0.03, decay: 0.09, delay: 0.16 + i * 0.09, out }); return }
        this.puff({ f: 1900 * r, q: 0.7, gain: kind === 'jump' ? 0.05 : 0.07, attack: 0.03, decay: 0.12, out })
        if(kind === 'grab' || kind === 'hop') { this.puff({ f: 480 * r, q: 1.4, gain: 0.16, decay: 0.05, delay: 0.05, out }); this.puff({ f: 2600 * r, q: 0.9, gain: 0.05, attack: 0.02, decay: 0.14, delay: 0.09, out }) }
        if(kind === 'dress') { this.puff({ f: 1300 * r, q: 0.6, gain: 0.1, attack: 0.05, decay: 0.2, out }); this.puff({ f: 2400 * r, q: 0.8, gain: 0.06, attack: 0.03, decay: 0.12, delay: 0.16, out }) }
        if(kind === 'sit') this.puff({ f: 240, q: 2, gain: 0.14, decay: 0.09, delay: 0.34, out })
    }

    get ready() { return this.ctx && this.on && this.ctx.state === 'running' }

    step(kind, strong, side, depth = 0)
    {
        const g = strong ? 1.35 : 1, r = 0.9 + Math.random() * 0.25, pan = side * 0.12, out = this.master
        if(kind === 'wood') { this.puff({ f: 210 * r, q: 2.5, gain: 0.34 * g, decay: 0.08, pan, out }); this.puff({ f: 1100 * r, q: 1.2, gain: 0.05 * g, decay: 0.03, pan, out }) }
        else if(kind === 'stone') { this.puff({ f: 1500 * r, q: 1.3, gain: 0.12 * g, decay: 0.035, pan, out }); this.puff({ f: 260 * r, gain: 0.13 * g, decay: 0.05, pan, out }) }
        else if(kind === 'snow') { const n = 4 + Math.round(Math.min(5, depth * 14)); this.puff({ f: 150 * r, q: 0.8, gain: 0.1 * g * Math.min(1, depth * 5), attack: 0.03, decay: 0.12, pan, out }); for(let i = 0; i < n; i++) this.puff({ f: 1900 * r + i * 260, q: 2.2, gain: 0.07 * g, attack: 0.015, decay: 0.05, delay: i * 0.028, pan, out }) }
        else if(kind === 'water') { this.puff({ f: 700 * r, sweep: 1700, q: 0.8, gain: 0.22 * g, attack: 0.02, decay: 0.2, pan, out }); this.tone({ f: 420 * r, to: 900 * r, gain: 0.03, decay: 0.08, delay: 0.07, pan, out }) }
        else if(kind === 'gravel') for(let i = 0; i < 3; i++) this.puff({ f: 2300 * r + i * 500, q: 1.1, gain: 0.075 * g, decay: 0.03, delay: i * 0.017 * r, pan, out })
        else if(kind === 'sand') this.puff({ f: 1200 * r, q: 0.6, gain: 0.08 * g, attack: 0.025, decay: 0.1, pan, out })
        else { this.puff({ f: 3300 * r, q: 0.6, gain: 0.05 * g, attack: 0.02, decay: 0.09, pan, out }); this.puff({ f: 180 * r, gain: 0.12 * g, decay: 0.05, pan, out }) }
    }

    surface(player, world)
    {
        const { x, y, z } = player.position
        if(world.interiors.current) return 'wood'
        if(player.lighthouse?.floorAt(x, z, y) != null) return y > 16 && player.lighthouse.room(player.position) ? 'wood' : 'stone'
        if(player.brushing) return 'snow'
        if(player.railway?.floorAt(x, z) != null || player.aboard || player.puentes?.floorAt(x, z, y) != null) return 'wood'
        if(world.train.station.floorAt(x, z) != null) return /despacho|correos/.test(world.train.station.roomId) ? 'wood' : 'stone'
        if(!valley(x, z))
        {
            const w = wildGround(x, z, y)
            if(tunnelOf(x, z, y)) return 'gravel'
            if(w === 0.26) return 'wood'
            if((waterAt(x, z) ?? -99) > y + 0.04) return 'water'
            if(shore(x, z) < 20 && y < 1.4) return 'sand'
            if(w != null && world.train.floorAt(x, z, y) == null) return world.snow.at(x, z, y) > 0.015 ? 'snow' : nearest(trail, x, z) > 0.4 ? 'gravel' : aridity(x, z) > 0.5 ? (slope(x, z) > 0.8 ? 'stone' : 'sand') : slope(x, z) > 0.8 ? 'stone' : 'grass'
        }
        if(world.train.floorAt(x, z, y) != null) return y > 0.2 ? 'wood' : 'gravel'
        if(y < -0.55 && riverAt(x, z, 8)) return 'water'
        if(world.snow.at(x, z, y) > 0.015) return 'snow'
        if(avenueHeight(x, z) > 0) return 'stone'
        if(world.river.deck(x, z) != null) return 'wood'
        const c = coastZ(x); if(z > c - 4 && y > 0.2) return 'wood'; if(z > c - SAND) return 'sand'
        return y > 2 || distanceToShapes(this.shapes, x, z) < 0.2 ? 'gravel' : 'grass'
    }

    update(dt, { player, camera, wind, train, interiors, river, night, paused, playing, snow })
    {
        const c = this.ctx; if(!c) return
        const t = c.currentTime, set = (param, value, k = 0.35) => param?.setTargetAtTime(value, t, k)
        set(this.master.gain, !this.on || !playing || document.hidden ? 0 : paused ? 0.25 : 0.85, 0.2)
        if(!this.ready || !playing) return
        // los bucles se reajustan diez veces por segundo; de sobra para el oído
        const p = this.ear = player.position, indoors = !!(interiors.current || train.room?.(p) || train.station.room || player.lighthouse?.room(p)), right = this.right ??= { x: 1, z: 0 }
        const yaw = Math.atan2(camera.matrixWorld.elements[8], camera.matrixWorld.elements[10]); right.x = Math.cos(yaw); right.z = -Math.sin(yaw)
        const panTo = this.panTo = (x, z) => { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) + 4; return clamp((dx * right.x + dz * right.z) / d, -1, 1) * 0.8 }
        if((this.clock += dt) > 0.1)
        {
            this.clock = 0
            const high = clamp((p.y - 12) / 26), gust = wind.gust
            set(this.outside.frequency, indoors ? 520 : 16000, 0.18); set(this.outside.gain, 1)
            set(this.wind.gain, (0.05 + gust * gust * 0.32) * (1 + high * 0.9)); set(this.wind.filters[0].frequency, 220 + gust * 420)
            const storm = snow.weather.storm * (0.55 + snow.weather.surge * 0.45), hush = Math.min(1, snow.weather.depth * 4)
            set(this.howl.gain, high * (0.05 + gust * 0.16) * 0.8 + storm * 0.2); set(this.howl.filters[0].frequency, 380 + gust * 420 + storm * 160)
            if(storm > 0.02) set(this.wind.gain, (0.05 + gust * gust * 0.32) * (1 + high * 0.9 + storm * 1.3))
            set(this.leaves.gain, gust * gust * 0.05 * (1 - high) * (1 - hush * 0.7))
            const r = riverAt(p.x, p.z, 30), d = r ? Math.max(0, r.d - r.w) : 99, flow = r ? near(d, 0, 28) * (1 - r.still * 0.85) : 0, side = r ? panTo(p.x - r.side * -r.tz * r.d, p.z - r.side * r.tx * r.d) : 0
            set(this.river.gain, flow * 0.2); set(this.babble.gain, flow * flow * (0.1 + Math.random() * 0.06), 0.12); set(this.river.pan, side); set(this.babble.pan, side)
            const f = Math.hypot(p.x - FALLS.x, p.z - FALLS.z); set(this.fall.gain, near(f, 5, 75) * 0.42); set(this.fall.pan, panTo(FALLS.x, FALLS.z))
            // las olas vienen y se van
            const sea = near(Math.max(0, valley(p.x, p.z) ? coastZ(p.x) - p.z : shore(p.x, p.z)), 2, 85), swell = 0.5 + 0.5 * Math.sin(t * 0.72), wash = Math.pow(0.5 + 0.5 * Math.sin(t * 0.72 - 1.1), 3)
            set(this.waves.gain, sea * (0.12 + swell * 0.3)); set(this.hiss.gain, sea * wash * 0.075)
            const hearth = indoors && interiors.current && !/granero|molino|taller/.test(interiors.current.plan.theme) ? 1 : 0; set(this.fire.gain, hearth * 0.12)
            if(hearth && Math.random() < 0.3) this.puff({ f: 1500 + Math.random() * 2500, q: 3, gain: 0.02 + Math.random() * 0.05, decay: 0.012, out: this.inside })
            const loco = train.cars?.[0]?.group.position; this.trainAt = 0
            if(loco)
            {
                const q = train.rider ? 6 : Math.hypot(loco.x - p.x, loco.z - p.z); this.trainAt = near(q, 6, 120); this.trainPan = train.rider ? 0 : panTo(loco.x, loco.z)
                set(this.steam.gain, this.trainAt * (train.speed < 0.2 ? 0.035 : 0.012)); set(this.wheels.gain, this.trainAt * clamp(train.speed / 7) * 0.5)
                set(this.steam.pan, this.trainPan); set(this.wheels.pan, this.trainPan)
            }
        }
        // resoplidos y traqueteo del tren
        if(this.trainAt > 0.003 && train.speed > 0.15)
        {
            const last = this.beat; this.beat += dt * (1.1 + train.speed * 0.56)
            if(Math.floor(this.beat) !== Math.floor(last)) this.puff({ f: 420 + Math.random() * 120, sweep: 240, q: 0.7, gain: this.trainAt * (Math.floor(this.beat) % 2 ? 0.34 : 0.42), attack: 0.02, decay: 0.2 + 0.3 / (1 + train.speed), pan: this.trainPan })
            this.rail = (this.rail ?? 0) + dt * train.speed
            if(this.rail > 6) { this.rail = 0; for(const w of [0, 0.11]) this.puff({ f: 950, q: 3, gain: this.trainAt * 0.14, decay: 0.03, delay: w, pan: this.trainPan }) }
        }
        // pájaros de día, grillos y algún búho de noche
        // bajo la nevada el campo se calla
        const wild = p.y < 20 && !indoors && snow.weather.fall < 0.3 && snow.weather.depth < 0.12
        if(wild && (this.bird -= dt) < 0 && night < 0.4) { this.bird = 1.2 + Math.random() * 5; this.sing() }
        if(wild && (this.cricket -= dt) < 0 && night > 0.5)
        {
            this.cricket = 0.45 + Math.random() * 1.1; const f = 4100 + Math.random() * 500, pan = Math.random() * 1.6 - 0.8, g = 0.006 + Math.random() * 0.012
            for(let i = 0; i < 3; i++) this.tone({ f, gain: g, attack: 0.006, decay: 0.035, delay: i * 0.055, pan })
            if(Math.random() < 0.035) for(const [w, l] of [[0, 0.25], [0.45, 0.6]]) this.tone({ f: 370, to: 340, gain: 0.05, attack: 0.06, decay: l, delay: w, pan: pan * -1 })
        }
        // pasos: uno cada zancada
        if(player.grounded && player.speed > 0.6 && !player.riding)
        {
            this.stride += dt * player.speed
            const run = player.speed > 4, length = run ? 1.22 : 0.78
            if(this.stride > length) { this.stride = 0; this.foot *= -1; this.step(this.surface(player, { interiors, train, river, snow }), run, this.foot, snow.at(p.x, p.z, p.y)) }
        }
        else this.stride = 0.5
        if(player.grounded && !this.wasGrounded) this.step(this.surface(player, { interiors, train, river, snow }), true, 0, snow.at(p.x, p.z, p.y))
        this.wasGrounded = player.grounded
        if(indoors !== this.wasIndoors) { if(this.wasIndoors !== undefined) this.door(); this.wasIndoors = indoors }
    }

    // la gente trabajando: martillazos, sierra, hacha, escoba y el violín de la plaza
    people(dt, gente)
    {
        if(!this.ready || !gente.ready) return; const p = this.ear; if(!p) return
        for(const q of gente.people)
        {
            if(q.inside || q.phase !== 'do' || !(q.d < 38) || !q.awake) continue; const b = q.body, n = b.name, g = near(q.d, 3, 38); if(g < 0.004) continue
            if(n === 'violin') { this.fiddle(dt, g, q); continue } if(!b.hit && !b.rub || q.d > 30) { continue } const pan = this.panTo(q.x, q.z), r = 0.9 + Math.random() * 0.2, h = b.hit; b.hit = 0
            if(h && /clavar/.test(n)) { this.puff({ f: 950 * r, q: 2.4, gain: 0.34 * g, decay: 0.05, pan }); this.tone({ f: 1850 * r, gain: 0.05 * g, attack: 0.002, decay: 0.12, pan }) }
            else if(h && n === 'cortar') { this.puff({ f: 260 * r, q: 2.2, gain: 0.8 * g, decay: 0.12, pan }); this.puff({ f: 1300 * r, q: 1.4, gain: 0.25 * g, decay: 0.05, pan }) }
            else if(h && /cavar|plantar/.test(n)) this.puff({ f: 620 * r, sweep: 240, q: 0.8, gain: 0.26 * g, attack: 0.02, decay: 0.16, pan })
            else if(b.rub && n === 'serrar') this.puff({ f: 2300 * r, sweep: 1500, q: 1.1, gain: 0.12 * g, attack: 0.05, decay: 0.24, pan })
            else if(b.rub && /barrer|rastrillar|empujar/.test(n)) this.puff({ f: 3600 * r, q: 0.6, gain: 0.07 * g, attack: 0.07, decay: 0.22, pan })
            b.rub = false
        }
    }
    // melodía propia, frase a frase, en re mayor
    fiddle(dt, g, q)
    {
        if((this.bow = (this.bow ?? 0) - dt) > 0) return; const S = [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3, 740], m = this.tune ??= { k: 0, i: 3, phrase: [] }
        if(m.k % 8 === 0) { if(!m.phrase.length || m.k % 32 === 0) { let i = 3; m.phrase = Array.from({ length: 8 }, (_, n) => { i = clamp(i + pick([-2, -1, -1, 1, 1, 2]), 0, 7); return [n === 7 ? 3 : i, n % 4 === 3 ? 2 : 1] }) } else if(m.k % 16 === 8) m.phrase = m.phrase.map(([i, l], n) => n > 4 && n < 7 ? [clamp(i + 1, 0, 7), l] : [i, l]) }
        const [i, l] = m.phrase[m.k++ % 8], beat = 0.27, f = S[i], pan = this.panTo(q.x, q.z); this.bow = beat * l; for(const [k, a] of [[1, 1], [2, 0.45], [3, 0.24]]) this.tone({ f: f * k, gain: 0.075 * g * a, attack: 0.06, decay: beat * l * 1.25, type: k === 1 ? 'triangle' : 'sine', pan, vibrato: f * k * 0.006, rate: 5.6 })
    }
    // carretas: cascos a su paso, llantas que rechinan sobre la tierra y algún crujido de la madera
    carts(dt, list, snowy)
    {
        if(!this.ready) return; const p = this.ear; if(!p) return
        for(const c of list)
        {
            if(!c.near || c.d > 45 || c.speed < 0.1) continue; const g = near(c.d, 4, 45), pan = this.panTo(c.x, c.z), w = c.noise ??= { hoof: 0, roll: 0, creak: 3 }, soft = snowy ? 0.45 : 1
            if((w.hoof -= dt * (c.speed > 2.1 ? 5.4 : 3.6 * c.speed / 1.8)) < 0) { w.hoof += 1; const r = 0.88 + Math.random() * 0.24; this.puff({ f: (snowy ? 420 : 980) * r, q: 2.2, gain: 0.26 * g * soft, decay: 0.05, pan }); this.puff({ f: 190 * r, q: 1.2, gain: 0.3 * g * soft, decay: 0.07, pan }) }
            if((w.roll -= dt) < 0) { w.roll = 0.11 + Math.random() * 0.05; this.puff({ f: (snowy ? 1500 : 300) * (0.8 + Math.random() * 0.4), q: 0.7, gain: 0.1 * g * Math.min(1, c.speed / 2), attack: 0.04, decay: 0.16, pan }) }
            if((w.creak -= dt * c.speed) < 0) { w.creak = 3 + Math.random() * 6; const f = 330 + Math.random() * 160; this.tone({ f, to: f * 1.22, gain: 0.02 * g, attack: 0.05, decay: 0.17, type: 'sawtooth', pan }) }
        }
    }
    // al hablar contigo se oye un murmullo, no palabras
    murmur(text, sex) { if(!this.ready) return; const n = Math.min(16, Math.ceil(text.length / 5)), base = sex === 'f' ? 235 : 135; for(let i = 0; i < n; i++) { const f = base * (0.88 + Math.random() * 0.3) * (i === n - 1 ? 0.85 : 1); this.tone({ f, to: f * (0.92 + Math.random() * 0.16), gain: 0.028, attack: 0.012, decay: 0.07, delay: i * 0.085 + Math.random() * 0.02, type: 'triangle', out: this.master }) } }

    sing()
    {
        const pan = Math.random() * 1.8 - 0.9, g = 0.012 + Math.random() * 0.028, kind = Math.random()
        if(kind < 0.4) { const n = 2 + Math.random() * 4 | 0, f = 2600 + Math.random() * 1500; for(let i = 0; i < n; i++) this.tone({ f: f * (1 + Math.random() * 0.15), to: f * (0.8 + Math.random() * 0.5), gain: g, attack: 0.015, decay: 0.09, delay: i * 0.15, pan }) }
        else if(kind < 0.7) { const f = 3000 + Math.random() * 900; this.tone({ f, to: f * 1.12, gain: g, attack: 0.08, decay: 0.5, vibrato: 260, rate: 24 + Math.random() * 12, pan }) }
        else if(kind < 0.88) { const f = 2100 + Math.random() * 500; [1, 1.26, 0.94].forEach((k, i) => this.tone({ f: f * k, to: f * k * 0.96, gain: g, attack: 0.03, decay: 0.16, delay: i * 0.22, pan })) }
        else [0, 0.32].forEach((w, i) => this.tone({ f: i ? 520 : 660, to: i ? 505 : 640, gain: g * 1.4, attack: 0.03, decay: 0.2, delay: w, pan })) // cuco
    }
}
