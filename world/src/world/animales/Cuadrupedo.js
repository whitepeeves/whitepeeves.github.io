import { Pose, Limb, clamp, smooth, lerp, wrap, ease, noise } from './hueso.js'

// Cuerpo de un cuadrúpedo: camina apoyando de verdad cada pata (el casco se queda clavado en el suelo mientras aguanta peso), y con las
// mismas patas se tumba, se sienta, pace o se rasca. La conducta solo dice qué quiere («pacer», «tumbarse»); aquí se decide el cómo.
const TAU = Math.PI * 2
const LEGS = ['ti', 'di', 'td', 'dd'] // trasera/delantera, izquierda/derecha, en el orden en que se mueven al paso
const WALK = [0, 0.25, 0.5, 0.75], TROT = [0, 0.5, 0.5, 0], GALLOP = [0, 0.42, 0.13, 0.56]

// down: cómo se echa. first: qué baja antes. face: cabeceo de la cabeza al pacer. lift: garbo de la zancada. sway: vaivén del lomo.
const KIND = {
    cow:       { time: 3.4, first: 'front', face: 0.52, lift: 0.85, sway: 1.15, tail: 1, spine: 0.4, sink: 1.32 },
    cow_black: { time: 3.4, first: 'front', face: 0.55, lift: 0.85, sway: 1.15, tail: 1, spine: 0.4, sink: 1.19 },
    bull:      { time: 3.8, first: 'front', face: 0.5, lift: 0.8, sway: 1.25, tail: 1, spine: 0.35 },
    sheep:     { time: 1.9, first: 'front', face: 0.62, lift: 0.9, sway: 0.7, tail: 0.6, spine: 0.6, sink: 1.19 },
    goat:      { time: 1.7, first: 'front', face: 0.62, lift: 1.05, sway: 0.7, tail: 1.6, spine: 0.7 },
    horse:     { time: 3.4, first: 'front', rise: 'front', sink: 0.93, face: 0.36, lift: 1.05, sway: 0.8, tail: 1.1, spine: 0.35 },
    stag:      { time: 2.2, first: 'front', face: 0.95, lift: 1.25, sway: 0.5, tail: 0.6, spine: 0.9, sink: 0.96 },
    doe:       { time: 2.0, first: 'front', face: 1.0, lift: 1.25, sway: 0.5, tail: 1.2, spine: 1, sink: 0.95 },
    dog:       { time: 1.25, first: 'back', face: 0.75, lift: 1.1, sway: 0.8, tail: 1, spine: 1.2, dog: true },
    wolf:      { time: 1.3, first: 'back', face: 0.75, lift: 1.05, sway: 0.7, tail: 0.6, spine: 1.15, dog: true },
    bear:      { stride: 1.95, time: 1.8, first: 'back', face: 0.5, lift: 0.95, sway: 1.7, tail: 0, spine: 0.9, dog: true },
}

export const spring = (s, k, target, w, dt) =>     // muelle amortiguado: arranca y frena solo, nunca a golpe
{
    const v = s.v[k] ?? 0, x = s[k] ?? target, d = x - target, t = (v + w * d) * dt, e = Math.exp(-w * dt)
    s.v[k] = (v - w * t) * e; return s[k] = target + (d + t) * e
}

export class Cuadrupedo
{
    static shared = new Map()
    constructor(rig, a)
    {
        this.rig = rig; this.pose = new Pose(rig); this.k = KIND[rig.name]; this.a = a
        let s = Cuadrupedo.shared.get(rig.name)
        if(!s)
        {
            const J = rig.joints, limbs = Object.fromEntries(LEGS.map(l => [l, new Limb(rig, 'abcp'.split('').map(p => `${l}_${p}`), J[`${l}_fin`])])), dog = rig.name === 'dog'
            // dónde pisa cada pata con el animal cuadrado, y cuánto hay que girar el pie modelado para que asiente plano
            const stand = {}, sole = {}
            for(const l of LEGS) { const o = l[0] + (l[1] === 'i' ? 'd' : 'i'), p = J[`${l}_fin`], q = J[`${o}_fin`], f = l[0] === 'd', side = l[1] === 'i' ? 1 : -1; stand[l] = [side * (Math.abs(p[0]) + Math.abs(q[0])) / 2 * (dog ? 0.85 : 0.92), 0, dog ? (f ? 0.17 : -0.3) : (p[2] + q[2]) / 2]; sole[l] = 0 }
            // andando, cada pata trabaja debajo de su cadera o de su hombro; parado, el modelo a veces las tiene demasiado atrás
            const centre = {}, tall = J.ti_a[1]; for(const l of LEGS) { const f = l[0] === 'd', a = J[`${l}_a`], o = J[`${l[0]}${l[1] === 'i' ? 'd' : 'i'}_a`]; centre[l] = (a[2] + o[2]) / 2 - (f ? 0.05 : 0.1) * tall; if(!f && centre[l] - stand[l][2] > 0.12 * tall) stand[l][2] += (centre[l] - stand[l][2]) * 0.55 }
            if(dog) { sole.di = 0.38; sole.ti = 0.12; sole.td = 0.12 }
            const hip = J.pelvis, wither = J.cruz, len = Math.hypot(wither[1] - hip[1], wither[2] - hip[2])
            s = { limbs, stand, sole, centre, hip, wither, len, slope: Math.atan2(wither[1] - hip[1], wither[2] - hip[2]), h: J.ti_a[1], floor: J._suelo, muzzle: J.hocico, hang: Math.atan2(J.cabeza[1] - J.cuello1[1], J.cabeza[2] - J.cuello1[2]) + 1.3,
                droop: [['cola1', 'cola2'], ['cola2', 'cola3'], ['cola3', 'cola_fin']].map(([a, b]) => Math.atan2(J[a][2] - J[b][2], J[a][1] - J[b][1]) * (this.k.sink > 0.5 ? 0.75 : 0.2)) }
            Cuadrupedo.shared.set(rig.name, s)
        }
        Object.assign(this, s)
        this.legs = LEGS.map((l, i) => ({ name: l, i, fore: l[0] === 'd', side: l[1] === 'i' ? 1 : -1, x: null, z: 0, fx: 0, fz: 0, s: 1, swing: false, time: 0.3, T: [0, 0, 0], P: [0, 0, 0], A: [0, 0, 0], pitch: 0, wait: 0, high: 0 }))
        this.offset = [...WALK]; this.phase = a.seed * 7 % 1; this.s = { v: {} }; this.clock = a.seed * 100; this.lie = 0; this.F = 0; this.H = 0; this.turn = 0; this.last = a.yaw; this.duty = 0.7; this.period = 1.2; this.side = a.seed > 0.5 ? 1 : -1; this.stretched = a.seed * 7.7 % 1 > 0.6
        this.flick = [0, 0]; this.nextFlick = 1; this.swish = 0; this.lash = 1; this.nextSwish = a.seed * 4
    }

    // zancada según la velocidad, como en los animales de verdad (número de Froude): al paso, al trote o al galope
    gait(v, dt)
    {
        const h = this.h * this.a.size, fr = v * v / (9.8 * h), long = (this.k.stride ?? 2.3) * Math.pow(Math.max(fr, 0.006), 0.3) * h
        const free = fr < 0.45 ? clamp(0.52 * Math.pow(Math.max(fr, 1e-3), -0.13), 0.58, 0.7) : fr < 2.2 ? 0.45 : 0.25
        // lo que recorre el cuerpo con el pie clavado tiene un tope: con más, las patas acaban tiesas por delante y por detrás y el lomo se hunde. Al paso se acorta la zancada; más deprisa, se vuela
        const most = (fr < 0.45 ? 0.72 : fr < 2.2 ? 0.8 : this.k.dog ? 0.98 : 0.92) * h, stride = fr < 0.45 && free * long > most ? Math.max(most / free, long * 0.72) : long, duty = Math.min(free, most / stride), period = clamp(stride / Math.max(v, 0.04), 0.26, 2.6)
        this.fr = fr; const f = ease(dt, 5); this.period += (period - this.period) * f; this.duty += (duty - this.duty) * f
        const to = fr < 0.45 ? WALK : fr < 2.2 ? TROT : GALLOP; for(let i = 0; i < 4; i++) this.offset[i] += clamp(to[i] - this.offset[i], -dt * 1.6, dt * 1.6)
        this.galloping = (this.galloping ?? 0) + ((fr >= 2.2 ? 1 : 0) - (this.galloping ?? 0)) * ease(dt, 4); this.trotting = (this.trotting ?? 0) + ((fr >= 0.45 && fr < 2.2 ? 1 : 0) - (this.trotting ?? 0)) * ease(dt, 4)
    }

    // el animal acaba de aparecer cerca: patas bajo el cuerpo, sin transición
    reset() { for(const l of this.legs) { l.x = null; l.swing = false } this.last = this.a.yaw }

    update(dt, w)
    {
        const a = this.a, k = this.k, s = this.s, size = a.size, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw), h = this.h, pose = this.pose, I = this.rig.at
        this.clock += dt; const t = this.clock, v = a.speed, moving = v > 0.04
        const rate = clamp(wrap(a.yaw - this.last) / Math.max(dt, 1e-3), -4, 4); this.last = a.yaw; this.turn += (rate - this.turn) * ease(dt, 6)
        this.gait(v, dt); if(moving) this.phase = (this.phase + dt / this.period) % 1
        const go = spring(s, 'go', moving ? 1 : 0, 6, dt), run = this.galloping, trot = this.trotting

        // ── echarse, sentarse, levantarse
        const low = w.lie ? 1 : 0; this.rising = low < this.lie ? true : low > this.lie ? false : this.rising
        if(low && k.dog && s.H > 0.8) this.lie = Math.max(this.lie, 0.5) // ya estaba sentado
        this.lie = clamp(this.lie + Math.sign(low - this.lie) * dt / k.time, Math.min(this.lie, low), Math.max(this.lie, low))
        const early = smooth(this.lie / 0.55), late = smooth((this.lie - 0.4) / 0.6), front = k.first === 'front' && !(this.rising && k.rise === 'front')
        this.F = spring(s, 'F', front ? early : late, 14, dt); this.H = spring(s, 'H', Math.max(front ? late : early, w.sit ? 1 : 0), w.sit || k.dog ? 7 : 14, dt)
        const F = this.F, H = this.H, sit = k.dog ? H * (1 - F) : 0, ground = Math.max(F, H)
        const side = spring(s, 'flat', w.flat ? 1 : 0, 3, dt) * smooth((F + H - 1.6) / 0.4)   // de costado, dormido como un tronco
        const belly = spring(s, 'belly', w.belly ? 1 : 0, 4, dt) * smooth((F + H - 1.6) / 0.4) // panza arriba
        const bow = spring(s, 'bow', w.bow ? 1 : 0, 6, dt), graze = spring(s, 'graze', w.graze ?? 0, w.graze ? 3.2 : 3.6, dt), cock = spring(s, 'cock', w.rest && !moving ? 1 : 0, 3, dt), crouch = spring(s, 'crouch', w.crouch ?? 0, 5, dt)
        const shake = spring(s, 'shake', w.shake ? 1 : 0, 10, dt), scratch = spring(s, 'scratch', w.scratch ? 1 : 0, 7, dt), paw = spring(s, 'paw', w.paw ? 1 : 0, 6, dt)

        // ── tronco: altura de la cruz y de la grupa
        const c1 = this.phase * TAU, walkBob = (Math.cos(c1 * 2 + 0.6) * 0.012 * (1 - run) + Math.sin(c1 * 2) * 0.022 * trot) * h * go, rock = Math.sin(c1 - 0.7) * run * go
        const lieF = this.wither[1] - Math.min(this.floor[0], this.floor[1]) * (k.dog ? 1.12 : k.sink ?? 1.1), lieH = k.dog ? lerp(0.25, 0.205, sit) : this.hip[1] - Math.min(this.floor[1], this.floor[2]) * (k.sink ?? 1.1)
        const breath = Math.sin(t * lerp(1.6, 3.4, clamp(v / 3 + (w.pant ?? 0))) * (h < 0.7 ? 1.35 : 1)), dip = this.dip ?? 0
        let yF = lerp(this.wither[1] + walkBob + rock * 0.045 * h - bow * 0.42 * h - crouch * 0.16 * h - dip, lieF, F), yH = lerp(this.hip[1] + walkBob * 0.8 - rock * 0.05 * h - crouch * 0.14 * h - cock * 0.012 * h, lieH, H)
        if(side) { yF = lerp(yF, this.wide(0.95), side); yH = lerp(yH, this.wide(0.88), side) } if(belly) { yF = lerp(yF, this.wide(1.35), belly); yH = lerp(yH, this.wide(1.3), belly) }
        // peso de una pata a otra cuando está parado, y vaivén de la grupa al andar
        const idle = (1 - go) * (1 - ground), shift = noise(t * 0.16 + a.seed * 50) * 0.018 * h * idle + Math.sin(c1 + 0.5) * 0.013 * h * k.sway * go * (1 - run) + cock * this.side * 0.02 * h
        const wag = (w.wag ?? 0), hipYaw = Math.sin(c1 - 0.4) * 0.045 * k.sway * go * (1 - run) + (wag > 0.6 ? Math.sin(t * 17) * 0.05 * wag : 0), hipRoll = Math.sin(c1 + 0.2) * 0.045 * k.sway * go * (1 - run) + cock * this.side * -0.055
        const shakeRoll = shake * Math.sin(t * 27) * 0.24, roll = lerp(F * H * this.side * (k.dog ? 0.05 : 0.17), this.side * 1.3, side) * (1 - belly) + belly * this.side * (2.75 + Math.sin(t * 2.3) * 0.22)
        const curve = clamp(this.turn * 0.16, -0.32, 0.32) * (0.5 + 0.5 * k.spine), flex = rock * 0.10 * k.spine

        // alcance: si una pata que pisa no llega, el cuerpo baja lo justo
        this.steps(dt, w, moving, run, trot, graze, bow, cy, sy, size, F, H)
        for(const l of this.legs)
        {
            const lay = l.fore ? F : H; if(lay > 0.4) continue
            const limb = this.limbs[l.name], j = limb.J[0], up = l.fore ? yF - this.wither[1] : yH - this.hip[1]; limb.heel(l.T, l.pitch + this.sole[l.name], 0, l.P)
            const dx = l.P[0] - j[0], dz = l.P[2] - (j[2] + this.glide(l)), top = l.P[1] + Math.sqrt(Math.max(0.01, limb.reach ** 2 - dx * dx - dz * dz)) - j[1]
            if(top < up) { const m = Math.min(up - top, lerp(0.3, 0.05, run) * h) * (1 - lay / 0.4) * (l.swing ? 0 : 1); if(l.fore) yF -= m; else yH -= m }
        }
        const pitch = this.slope - Math.asin(clamp((yF - yH) / this.len, -0.95, 0.95)), anchor = lerp(0.5, 0.96, sit), zf = this.wither[2] - bow * 0.1 * h - scratch * sit * 0.04
        const reach = Math.cos(this.slope - pitch) * this.len, z = lerp(this.hip[2] - bow * 0.02 * h, zf - reach, anchor)
        const p = I.pelvis, m = I.lomo, q = I.cruz
        pose.root(p, shift, yH, z, pitch + flex, hipYaw - curve * 0.5, roll + hipRoll + shakeRoll * 0.8)
        pose.bend(m, -flex, curve * 0.5 - hipYaw * 0.6 + side * this.side * -0.12, -hipRoll * 0.6 + shakeRoll * 0.3)
        pose.bend(q, -flex * 0.6 - sit * 0.12, curve * 0.5 - hipYaw * 0.4 + side * this.side * -0.1, -hipRoll * 0.4 - (F * H) * (1 - side - belly) * this.side * 0.06 - shakeRoll * 0.6)

        this.neck(dt, w, t, { graze, go, run, trot, c1, F, H, sit, side, belly, bow, shake, pitch, roll, rate: this.turn, scratch })
        this.tail(dt, w, t, { go, run, shake, sit, F, H, side, wag, c1 })
        for(const l of this.legs) this.leg(l, t, { F, H, sit, side, belly, scratch, paw, roll, w, run })
        pose.swell(m, 1 + breath * 0.011); pose.swell(q, 1 + breath * 0.006)
    }
    wide(k) { return (this.girth ??= this.k.dog ? 0.135 : Math.abs(this.stand.ti[0]) * 1.55) * k }
    glide(l) { return clamp((l.T[2] - lerp(this.stand[l.name][2], this.centre[l.name], clamp(this.s.go ?? 0))) * (l.fore ? 0.3 : 0.12), -0.12 * this.h, 0.12 * this.h) }

    // ── pisadas: cada pie está clavado en el mundo o en el aire camino de su siguiente apoyo
    steps(dt, w, moving, run, trot, graze, bow, cy, sy, size, F, H)
    {
        const a = this.a, h = this.h, v = a.speed; let up = 0; for(const l of this.legs) if(l.swing) up++
        for(const l of this.legs)
        {
            const st = this.stand[l.name], lay = l.fore ? F : H; let nx = st[0], nz = lerp(st[2], this.centre[l.name], clamp(this.s.go ?? 0))
            if(l.fore) nz += graze * (this.a.seed * 13 % 1 > 0.5 === l.side > 0 ? 0.2 : -0.07) * h * (moving ? 0.3 : 1) + bow * 0.34 * h + (w.sit ? -0.02 * h : 0); else nz += -bow * 0.05 * h + (w.rest && !moving && l.side === this.side ? 0.09 * h : 0)
            if(run) nx *= 1 - run * 0.35; if(l.x === null) { l.x = a.x + (nx * cy + nz * sy) * size; l.z = a.z + (nz * cy - nx * sy) * size }
            const swingTime = moving ? Math.max(0.12, (1 - this.duty) * this.period) : 0.34 + h * 0.12, left = l.swing ? (1 - l.s) * l.time : swingTime
            // dónde estará bien apoyada cuando toque el suelo
            const ahead = moving ? v * (left + this.duty * this.period * 0.5) / size : 0, ty = moving ? this.turn * (left + this.duty * this.period * 0.4) : 0, c = Math.cos(ty), s = Math.sin(ty)
            const gx = nx * c + nz * s + Math.sin(ty) * ahead * 0.5, gz = nz * c - nx * s + ahead, wx = a.x + (gx * cy + gz * sy) * size, wz = a.z + (gz * cy - gx * sy) * size
            if(!l.swing && lay < 0.25)
            {
                const f = (this.phase + this.offset[l.i]) % 1, due = f >= this.duty, dx = l.x - a.x, dz = l.z - a.z, lx = (dx * cy - dz * sy) / size, lz = (dx * sy + dz * cy) / size
                l.wait -= dt; let go = false
                if(moving) { go = due && !l.done; if(!due) l.done = false; if(lz < nz - 0.62 * h || Math.hypot(lx - nx, lz - nz) > 0.9 * h) go = true }
                else if(l.wait <= 0 && up < 1) go = Math.hypot(lx - nx, lz - nz) > 0.085 * h
                if(go) { l.swing = true; l.done = true; l.s = 0; l.time = swingTime; l.fx = l.x; l.fz = l.z; l.high = (moving ? 0.055 + clamp(this.fr, 0, 2) * 0.05 + run * 0.05 : 0.035) * h * this.k.lift * (l.fore ? 1 : 0.72); l.from = l.pitch; up++ }
            }
            if(l.swing)
            {
                l.s += dt / l.time; const q = clamp(l.s), e = q * q * (3 - 2 * q); l.x = lerp(l.fx, wx, e); l.z = lerp(l.fz, wz, e); l.y = Math.sin(Math.PI * Math.pow(q, 0.8)) * l.high
                const flick = (moving ? 0.55 + this.duty * -0.2 + run * 0.5 : 0.35) * (l.fore ? 1.1 : 0.9); l.pitch = q < 0.35 ? lerp(l.from, flick * 1.6, smooth(q / 0.35)) : lerp(flick * 1.6, -0.06, smooth((q - 0.35) / 0.55)); if(q > 0.9) l.pitch = lerp(-0.06, 0, (q - 0.9) / 0.1)
                l.air = Math.sin(Math.PI * q); if(l.s >= 1) { l.swing = false; l.pitch = 0; l.y = 0; l.air = 0; l.wait = 0.15 + Math.random() * 0.5; this.onStep?.(l) }
            }
            else
            {
                l.y = 0; l.air = 0
                // al final del apoyo el talón se levanta y la pata empuja con la punta
                const f = (this.phase + this.offset[l.i]) % 1, push = moving ? smooth((f / this.duty - 0.72) / 0.28) * (0.42 + run * 0.4) : 0; l.pitch += ((f < this.duty ? push : l.pitch) - l.pitch) * ease(dt, 25); if(!moving) l.pitch += (0 - l.pitch) * ease(dt, 8)
            }
            const dx = l.x - a.x, dz = l.z - a.z; l.T[0] = (dx * cy - dz * sy) / size; l.T[1] = l.y / size; l.T[2] = (dx * sy + dz * cy) / size
        }
    }

    leg(l, t, o)
    {
        const { pose, h } = this, I = this.rig.at, limb = this.limbs[l.name], j = limb.J[0], lay = l.fore ? o.F : o.H, d = this.k.dog, sd = l.side
        const A = pose.point(l.fore ? I.cruz : I.pelvis, j[0], j[1], j[2] + this.glide(l) * (1 - lay), l.A), T = l.P
        let pitch = l.pitch, mix = l.fore ? [0.7, 0.05 + 1.75 * smooth(l.air * 1.6)] : [1, 1 + l.air * 0.25], splay = 0
        const cock = this.s.cock * (!l.fore && sd === this.side ? 1 : 0) * (1 - lay)
        if(cock) { pitch += cock * 0.75; l.T[1] += cock * 0.004 }
        limb.heel(l.T, pitch + this.sole[l.name], 0, T); let foot = pitch + this.sole[l.name], yaw = 0, axis = null
        if(lay > 0.001)
        {
            // recogida bajo el cuerpo; el destino se da respecto al hombro o la cadera, en largos de pata
            const e = smooth(lay), L = limb.max, long = l.fore && this.stretched && sd === this.side, low = limb.foot[1] * 0.55; let x, y, z, f, m, sp
            if(d) { if(l.fore) { x = j[0] * 0.95; y = 0.035; z = A[2] + 0.2; f = this.sole[l.name]; m = [1, 0.12]; sp = 0.12 } else { x = j[0] * lerp(1.35, 1.2, o.sit); y = 0.05; z = A[2] + lerp(0.1, 0.12, o.sit); f = this.sole[l.name] - 0.1; m = [1, 0.95]; sp = 0.3 } }
            else if(l.fore) { x = j[0] * 0.85; y = low + 0.03 * h; z = A[2] + (long ? 0.42 : -0.02) * L; f = long ? -0.5 : 1.75; m = long ? [1, 0.55] : [0.9, 1.45]; sp = 0.12 }
            else { x = j[0] * 1.25; y = low + 0.02 * h; z = A[2] + (sd === this.side ? 0.3 : 0.4) * L; f = -0.9; m = [1, 1.02]; sp = 0.38 }
            x += pose.P[I.pelvis * 3] * (1 - e)
            if(o.side || o.belly) // patas sueltas hacia delante, giradas con el cuerpo
            {
                const g = Math.max(o.side, o.belly), wob = o.belly * Math.sin(t * 7 + l.i * 1.7) * 0.12 * L, i = l.fore ? I.cruz : I.pelvis, q = pose.point(i, j[0] * 0.9, j[1] - L * lerp(l.fore ? 0.72 : 0.78, 0.5, o.belly) + wob, j[2] + L * (l.fore ? lerp(0.32, 0.3, o.belly) : lerp(0.12, 0.1, o.belly)), this.tmp ??= [0, 0, 0])
                x = lerp(x, q[0], g); y = lerp(y, Math.max(low, q[1]), g); z = lerp(z, q[2], g); f = lerp(f, 0.5, g); m = [1, lerp(m[1], l.fore ? 0.7 : 0.8, g)]; sp *= 1 - g
                const R = pose.R, b = i * 9; axis = [lerp(1, R[b], g), lerp(0, R[b + 3], g), lerp(0, R[b + 6], g)]; this.over = g
            }
            const arc = Math.sin(Math.PI * e) * 0.03 * h; T[0] = lerp(T[0], x, e); T[1] = lerp(T[1], y, e) + arc; T[2] = lerp(T[2], z, e); foot = lerp(foot, f, e); mix = [lerp(mix[0], m[0], e), lerp(mix[1], m[1], e)]; splay = -sd * sp * e
        }
        if(l.fore && o.paw && sd === this.side) // escarbar o dar la pata
        {
            const c = t * 5.2, q = o.paw * (1 - lay); T[1] = lerp(T[1], h * (0.2 + 0.09 * Math.sin(c)), q); T[2] = lerp(T[2], A[2] + h * (0.16 + 0.2 * Math.cos(c)), q); foot = lerp(foot, 0.9, q); mix[1] = lerp(mix[1], 1.4, q)
        }
        if(!l.fore && o.scratch && sd === this.side) // rascarse la oreja con la pata de atrás
        {
            const q = o.scratch, c = Math.sin(t * 34); T[0] = lerp(T[0], sd * 0.12, q); T[1] = lerp(T[1], A[1] + 0.27 + c * 0.03, q); T[2] = lerp(T[2], A[2] + 0.31 + c * 0.015, q); foot = lerp(foot, -0.9, q); mix = [1, lerp(mix[1], 0.75, q)]; splay = lerp(splay, -sd * 0.55, q)
        }
        limb.solve(pose, A, T, mix, splay, foot, yaw, axis)
    }

    neck(dt, w, t, o)
    {
        const { pose, k, s } = this, I = this.rig.at, a = this.a, up = 1 - o.graze
        // mirada: hacia donde diga la conducta, con pequeñas ojeadas
        let look = clamp(w.lookYaw ?? noise(t * 0.21 + a.seed * 31) * 0.38 * (1 - o.go * 0.7), -1.7, 1.7) + clamp(this.turn * 0.22, -0.5, 0.5); let nod = (w.lookPitch ?? 0) + noise(t * 0.17 + a.seed * 77) * 0.06
        const yaw = spring(s, 'yaw', look * lerp(1, 0.35, o.graze), 4.5, dt), pit = spring(s, 'pit', nod, 4.5, dt), tilt = spring(s, 'tilt', w.tilt ?? 0, 6, dt), neck = spring(s, 'neck', (w.neck ?? 0) + o.run * 0.32 + o.trot * 0.08 + (w.drowsy ? 0.35 : 0), 3.6, dt)
        // cabeceo del paso: la cabeza baja cuando apoya una mano
        const step = o.go * (Math.sin(o.c1 * 2 + 2.2) * 0.045 * (1 - o.run) + Math.sin(o.c1 + 0.4) * 0.11 * o.run), groom = spring(s, 'groom', w.groom ?? 0, 4, dt), chew = (w.chew ?? 0)
        let total = neck + step + o.pitch * -0.75 * (1 - o.bow * 0.3) - o.sit * 0.12, head = pit + step * 0.4 + (w.drowsy ? 0.3 * Math.abs(Math.sin(t * 0.35)) : 0) + chew * Math.sin(t * 8.5) * 0.012
        total += o.scratch * 0.75; const wig = o.shake * Math.sin(t * 27 + 0.9) * 0.5, chewRoll = chew * Math.sin(t * 8.5) * 0.02 + (o.scratch ? o.scratch * -this.side * 0.5 : 0)
        const flat = Math.max(o.side, o.belly); if(!k.dog) total += o.belly * 0.75 // boca arriba, la cabeza se recoge hacia el pecho
        const set = (n, hp, sx) =>
        {
            const low = o.graze * 0.13 * this.h * (k.dog ? 0.4 : 1)
            const y = yaw * (1 - flat) + groom * this.side * 1.9
            pose.bend(I.cuello1, n * 0.5, y * 0.38, wig * 0.3, sx); pose.P[I.cuello1 * 3 + 1] -= low; pose.P[I.cuello1 * 3 + 2] += low * 0.35; pose.bend(I.cuello2, n * 0.5, y * 0.32, wig * 0.3, sx)
            pose.bend(I.cabeza, hp - o.pitch - n + groom * 0.5, y * 0.3, wig * 0.6 + tilt + chewRoll)
        }
        const at = this.mz ??= [0, 0, 0], M = this.muzzle
        if(o.graze > 0.002)
        {
            // baja el cuello hasta que el morro toca la hierba; si no llega, adelanta una mano y estira un poco el cuello, con las patas casi rectas
            const face = k.face + Math.sin(t * 2.1 + a.seed * 9) * 0.07 * o.graze, floor = (w.sniff ? 0.05 : 0.012) + 0.02 * Math.max(0, Math.sin(t * 2.1 + a.seed * 9)), st = 1 + ((k.sink > 1.2 ? 0.34 : 0.2) + (this.tira ?? 0)) * o.graze; let lo = 0, hi = this.hang
            for(let i = 0; i < 11; i++) { const n = (lo + hi) / 2; set(n, face, st); pose.point(I.cabeza, M[0], M[1], M[2], at); if(at[1] > floor) lo = n; else hi = n }
            const n = (lo + hi) / 2, miss = clamp(at[1] - floor - 0.01, 0, 0.2 * this.h), most = 0.115 * this.h; this.dip = lerp(this.dip ?? 0, Math.min((this.dip ?? 0) + miss, most) * o.graze, ease(dt, 2.5)); if(miss > 0.01 && this.dip > most * 0.8) this.tira = Math.min(0.3, (this.tira ?? 0) + dt * 0.2); if(miss < 0.002) this.dip *= 1 - ease(dt, 0.25)
            total = lerp(total, n, o.graze); head = lerp(head, face, o.graze); set(total, head, lerp(1, st, o.graze))
        }
        else { this.dip = (this.dip ?? 0) * (1 - ease(dt, 4)); set(total, head + flat * (o.pitch), 1) }
        // la cabeza nunca atraviesa el suelo
        pose.point(I.cabeza, M[0], M[1], M[2], at); if(at[1] < 0.0) { const e = Math.atan2(-at[1], Math.hypot(M[1] - this.rig.joints.cabeza[1], M[2] - this.rig.joints.cabeza[2])); set(total - e * 0.6, head - e, 1) }
        // orejas: sacudidas sueltas, atrás al correr, hacia lo que le llama la atención
        this.nextFlick -= dt; if(this.nextFlick < 0) { this.nextFlick = 0.8 + Math.random() * 4; this.flick[Math.random() < 0.5 ? 0 : 1] = 1 }
        for(const [i, b] of [I.oreja_i, I.oreja_d].entries())
        {
            const sd = i ? -1 : 1; this.flick[i] = Math.max(0, this.flick[i] - dt * 2.6); const f = Math.sin(this.flick[i] * 19) * this.flick[i] * 0.55, back = o.run * 0.6 + (w.drowsy ? 0.35 : 0) + (w.wag ?? 0) * 0.25 - (w.alert ?? 0) * 0.35
            pose.bend(b, -back * 0.5 + f * 0.4 + wig, sd * (back * 0.6 + noise(t * 0.5 + i * 9 + a.seed * 20) * 0.22), sd * (f - back * 0.3) + wig)
        }
    }

    tail(dt, w, t, o)
    {
        const { pose, k } = this, I = this.rig.at, a = this.a; this.nextSwish -= dt; if(this.nextSwish < 0) { this.nextSwish = 1.2 + Math.random() * 5; this.swish = 1; this.lash = Math.random() < 0.5 ? 1 : -1 }
        this.swish = Math.max(0, this.swish - dt * 0.85); const q = Math.sin(this.swish * 9.4) * this.swish * this.lash * 0.75 * k.tail * (o.wag > 0.05 ? 0 : 1), hang = Math.sin(o.c1 + 0.8) * 0.12 * o.go + noise(t * 0.4 + a.seed * 12) * 0.08
        const wag = o.wag * Math.sin(t * (9 + 8 * o.wag)) * 0.62, raise = spring(this.s, 'raise', (1 - o.side) * ((w.tail ?? 0) + o.run * (k.dog ? 0.5 : 0.75) + o.wag * 0.9 - (k.dog ? o.F * 0.45 : 0)), 5, dt), counter = -pose.R[I.pelvis * 9 + 7] * (k.dog ? 0.5 : 0.8) * (1 - o.side)
        const y1 = q * 0.45 + hang + wag * 0.7, y2 = q * 0.7 + hang * 0.6 + wag * 0.5
        // el rabo cuelga: se compensa la inclinación del cuerpo, y tumbado descansa hacia un lado
        const D = this.droop, down = 1 - clamp(raise + o.run); pose.bend(I.cola1, raise * 0.7 + counter - D[0] * down, y1, q * 0.5 + wag * 0.3 + o.F * this.side * 0.25); pose.bend(I.cola2, raise * 0.4 + Math.abs(q) * 0.25 + (k.dog ? 0 : o.F * o.H * 0.5) - (D[1] - D[0]) * down, y2, q * 0.6 + o.F * this.side * 0.45); pose.bend(I.cola3, raise * 0.25 - Math.abs(q) * 0.2 + o.F * o.H * 0.45 - (D[2] - D[1]) * down, y2 * 1.1, q * 0.5 + o.F * this.side * 0.35)
        // que no se clave en el suelo
        for(const b of [I.cola2, I.cola3]) if(pose.P[b * 3 + 1] < 0.03) pose.P[b * 3 + 1] = 0.03
    }
}
