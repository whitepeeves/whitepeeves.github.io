import { Pose, Limb, clamp, smooth, lerp, wrap, ease, noise, euler } from './hueso.js'
import { spring } from './Cuadrupedo.js'

// Aves en el suelo (o flotando): andan sobre dos patas, y la cabeza se queda quieta en el aire mientras el cuerpo avanza y luego da el
// tirón, que es lo que hace que una gallina parezca una gallina.
const TAU = Math.PI * 2
const KIND = {
    hen:     { bob: 0.045, lift: 0.045, sit: 0.058, bill: 1.25, up: 0.03 },
    rooster: { bob: 0.03, lift: 0.03, sit: 0.03, bill: 1.0, up: 0.035 },
    gull:    { bob: 0, lean: 0.72, lift: 0.05, sit: 0.125, bill: 1.0, up: 0.07 },
    paloma:  { bob: 0.05, lean: 0.72, lift: 0.045, sit: 0.125, bill: 1.1, up: 0.05 },
    duck:    { bob: 0, swim: true, bill: 1.1, up: 0.04 },
}
export const suelo = (n) => n in KIND
const H = [0, 0, 0], N0 = [0, 0, 0], E = new Float64Array(9)

export class Ave
{
    constructor(rig, a, kind = rig.name)
    {
        this.rig = rig; this.pose = new Pose(rig); this.k = KIND[kind]; this.a = a; this.s = { v: {} }; this.clock = a.seed * 90; this.phase = a.seed; this.hold = 0; this.last = a.yaw; this.turn = 0; this.side = a.seed > 0.5 ? 1 : -1; this.pecking = 0
        const J = rig.joints; this.J = J; this.legs = this.k.swim ? [] : ['i', 'd'].map((l, i) =>
        {
            const limb = new Limb(rig, [`${l}_a`, `${l}_b`, `${l}_p`], J[`${l}_fin`]); limb.sign = [1]; const o = i ? 'i' : 'd'
            return { name: l, side: i ? -1 : 1, limb, st: [(i ? -1 : 1) * (Math.abs(J[`${l}_fin`][0]) + Math.abs(J[`${o}_fin`][0])) / 2 * 0.8, J.cuerpo[2] + (J[`${l}_fin`][2] - J[`${l}_p`][2]) * 0.5 + (rig.name === 'rooster' ? 0 : 0.015)], x: null, z: 0, s: 1, swing: false, T: [0, 0, 0], P: [0, 0, 0], A: [0, 0, 0], pitch: 0, y: 0, wait: 0 }
        })
        this.h = J.cuerpo[1]; this.bill = Math.hypot(J.hocico[1] - J.cabeza[1], J.hocico[2] - J.cabeza[2])
    }
    reset() { for(const l of this.legs) { l.x = null; l.swing = false } this.last = this.a.yaw }

    update(dt, w)
    {
        const a = this.a, k = this.k, s = this.s, pose = this.pose, I = this.rig.at, J = this.J, h = this.h, size = a.size, cy = Math.cos(a.yaw), sy = Math.sin(a.yaw); this.clock += dt
        const t = this.clock, v = a.speed, moving = v > 0.03 && !k.swim, rate = clamp(wrap(a.yaw - this.last) / Math.max(dt, 1e-3), -6, 6); this.last = a.yaw; this.turn += (rate - this.turn) * ease(dt, 8)
        const stride = Math.min(h * 1.9, h * (0.75 + v * 0.7)) * size, period = clamp(stride / Math.max(v, 0.05), 0.16, 1.1); if(moving) this.phase = (this.phase + dt / period) % 1
        const go = spring(s, 'go', moving ? 1 : 0, 9, dt), sit = spring(s, 'sit', w.sit ? 1 : 0, 5, dt), up = spring(s, 'up', w.alert ?? 0, 8, dt), call = spring(s, 'call', w.call ? 1 : 0, 6, dt), groom = spring(s, 'groom', w.groom ? 1 : 0, 5, dt), sleep = spring(s, 'sleep', w.sleep ? 1 : 0, 2.5, dt), fluff = spring(s, 'fluff', w.shake ? 1 : 0, 9, dt), one = spring(s, 'one', w.one && !moving ? 1 : 0, 4, dt), scratch = spring(s, 'scratch', w.scratch ? 1 : 0, 8, dt), tip = spring(s, 'tip', w.tip ? 1 : 0, 3.5, dt), run = spring(s, 'run', clamp((v - 0.9) / 1.2), 6, dt), flap = spring(s, 'flap', w.flap ? 1 : 0, 12, dt)
        // picotazo: baja despacio, golpea y sube; no siempre al mismo ritmo
        const lower = spring(s, 'lower', w.peck ? 1 : 0, 6, dt); this.next = (this.next ?? 0.4) - dt; if(this.next < 0) { this.next = 0.28 + Math.random() * (Math.random() < 0.25 ? 1.6 : 0.5); this.hit = 1 } this.hit = Math.max(0, (this.hit ?? 0) - dt * 5.5); const peck = lower * (0.62 + 0.38 * Math.sin(Math.PI * this.hit))

        const c = this.phase * TAU, bobY = Math.cos(c * 2) * 0.02 * h * go, wob = Math.sin(t * 23) * 0.13 * fluff, breath = Math.sin(t * 3.4 + a.seed * 9)
        let y = J.cuerpo[1] + bobY - sit * (k.sit ?? 0), pitch = peck * (k.swim ? 0.06 : k.lean ?? 0.42) - up * 0.16 - call * 0.18 + run * 0.18 + scratch * 0.16 + sleep * 0.03 + noise(t * 0.3 + a.seed * 40) * 0.03, x = Math.sin(c + 0.3) * 0.012 * go + one * this.side * -0.016, roll = Math.sin(c + 0.3) * 0.05 * go + wob + one * this.side * 0.05
        if(k.swim) { y += Math.sin(t * 1.7 + a.seed * 20) * 0.006 - tip * 0.012; roll += Math.sin(t * 1.3 + a.seed * 9) * 0.045; pitch += tip * 1.25 + Math.sin(t * 1.1) * 0.02 }
        const b = I.cuerpo, B = J.cuerpo; pose.root(b, x, y, B[2], pitch, this.side * groom * 0.12 + (w.wiggle ? Math.sin(t * 12) * 0.12 : 0), roll)
        const puff = 1 + breath * 0.012 + fluff * 0.06 + sleep * 0.05 + (sit * 0.03); pose.swell(b, puff)

        // ── cabeza: fija en el aire mientras el cuerpo la alcanza, y tirón
        if(k.bob && moving) { if(this.thrust) { this.hold += dt * (v / size + k.bob * 9); if(this.hold > k.bob * 0.55) this.thrust = false } else { this.hold -= dt * v / size; if(this.hold < -k.bob * 0.55) this.thrust = true } } else this.hold *= 1 - ease(dt, 6)
        // mirada a saltitos: las aves no giran la cabeza despacio
        this.look -= dt; if(!(this.look > 0)) { this.look = 0.35 + Math.random() * 1.9; this.gy = (Math.random() - 0.5) * 1.7; this.gp = (Math.random() - 0.5) * 0.35; this.gr = Math.random() < 0.3 ? (Math.random() - 0.5) * 0.7 : 0 }
        const calm = (1 - peck) * (1 - groom) * (1 - sleep), yaw = spring(s, 'yaw', clamp((w.lookYaw ?? this.gy) * calm + this.turn * 0.12, -1.8, 1.8), 17, dt), gp = spring(s, 'gp', this.gp * calm, 17, dt), gr = spring(s, 'gr', this.gr * calm, 14, dt)
        const n0 = pose.point(b, ...J.cuello1, N0), R = J.cabeza; let hx = R[0], hy = R[1] - sit * (k.sit ?? 0) + bobY * 0.2 + up * k.up + call * k.up * 0.9, hz = R[2] + this.hold - up * 0.01 - run * 0.0 + call * 0.02, hp = gp - call * (0.55 + 0.12 * Math.sin(t * 21)), hw = yaw
        const down = k.swim ? -0.05 : 0.012, reach = (R[1] - J.hocico[1]) // pico al suelo delante de los pies
        const len = Math.hypot(R[1] - J.cuello1[1], R[2] - J.cuello1[2]); hy = lerp(hy, down + Math.sin(k.bill) * this.bill * 0.95 + reach * 0.2, peck); hz = lerp(hz, Math.max(R[2] + 0.03, n0[2] + len * 0.75), peck); hp = lerp(hp, k.bill, peck)
        if(groom) { const g = Math.sin(t * 9) * 0.012; hx = lerp(hx, this.side * 0.055, groom); hy = lerp(hy, n0[1] + 0.035 + g, groom); hz = lerp(hz, n0[2] - 0.015 + g, groom); hp = lerp(hp, 0.75, groom); hw = lerp(hw, this.side * 2.35, groom) }
        if(sleep) { hx = lerp(hx, this.side * 0.02, sleep); hy = lerp(hy, n0[1] + 0.05, sleep); hz = lerp(hz, n0[2] - 0.01, sleep); hp = lerp(hp, 0.35, sleep); hw = lerp(hw, this.side * 2.7, sleep) }
        if(tip) { hy = lerp(hy, -0.13, tip); hz = lerp(hz, n0[2] + 0.02, tip); hp = lerp(hp, 1.4, tip) }
        H[0] = hx + x; H[1] = hy; H[2] = hz; this.neck(n0, H, hp, hw, gr + wob * 2)

        pose.bend(I.cola, -peck * 0.12 - up * 0.1 + fluff * 0.2 + (k.swim ? tip * -0.3 : 0), (w.wiggle || fluff > 0.3 ? Math.sin(t * 19) * 0.22 : 0) + noise(t * 0.7) * 0.03, 0, 1, b)
        const beat = flap * Math.sin(t * 38); pose.bend(I.ala_i, 0, 0, flap * 0.55 + beat * 0.5 + fluff * 0.1, 1, b); pose.bend(I.ala_d, 0, 0, -flap * 0.55 - beat * 0.5 - fluff * 0.1, 1, b)
        if(k.swim) { for(const n of ['i_a', 'i_b', 'i_p', 'd_a', 'd_b', 'd_p']) pose.bend(I[n], 0, 0, 0, 1, b); return }

        this.steps(dt, moving, v, period, stride, cy, sy, size)
        for(const l of this.legs)
        {
            const A = pose.point(b, ...l.limb.J[0], l.A), own = l.side === this.side ? 1 : 0; let pitchF = l.pitch; if(own) A[1] += one * h * 0.3
            l.limb.heel(l.T, l.pitch, 0, l.P)
            if(one && own) { l.P[0] = lerp(l.P[0], A[0] * 0.7, one); l.P[1] = lerp(l.P[1], h * 0.52, one); l.P[2] = lerp(l.P[2], A[2] + 0.015, one); pitchF = lerp(pitchF, 1.3, one) }
            if(scratch) { const q = Math.sin(t * 15), f = Math.floor(t * 0.9) % 2 ? own : 1 - own; if(f) { l.P[1] += scratch * h * 0.16 * Math.max(0, Math.cos(t * 15)); l.P[2] += scratch * h * 0.32 * q; pitchF += scratch * 0.5 * Math.max(0, Math.cos(t * 15)) } }
            l.limb.solve(pose, A, l.P, [1], 0, pitchF, 0)
        }
    }

    neck(n0, H, pitch, yaw, roll)
    {
        const { pose, J } = this, I = this.rig.at, { P, R } = pose, c1 = I.cuello1, c2 = I.cuello2, hd = I.cabeza, a0 = J.cuello1, a1 = J.cabeza
        const rest = Math.atan2(a1[2] - a0[2], a1[1] - a0[1]), now = Math.atan2(H[2] - n0[2], H[1] - n0[1]), lean = wrap(now - rest), sway = Math.atan2(H[0] - n0[0], Math.abs(H[1] - n0[1]) + 0.05)
        for(let c = 0; c < 3; c++) { P[c1 * 3 + c] = n0[c]; P[hd * 3 + c] = H[c]; const f = (J.cuello2[1] - a0[1]) / (a1[1] - a0[1]); P[c2 * 3 + c] = lerp(n0[c], H[c], f) }
        P[c2 * 3 + 2] += 0.12 * Math.min(0.12, Math.hypot(H[1] - n0[1], H[2] - n0[2])) // el cuello hace una S
        euler(E, lean * 0.75, yaw * 0.2, -sway * 0.6); R.set(E, c1 * 9); euler(E, lerp(lean, pitch, 0.35), yaw * 0.55, -sway * 0.6 + roll * 0.4); R.set(E, c2 * 9); euler(E, pitch, yaw, roll); R.set(E, hd * 9)
    }

    steps(dt, moving, v, period, stride, cy, sy, size)
    {
        const a = this.a; let up = 0; for(const l of this.legs) if(l.swing) up++
        const duty = v > 0.9 ? 0.5 : 0.62
        for(const [i, l] of this.legs.entries())
        {
            const [nx, nz] = l.st; if(l.x === null) { l.x = a.x + (nx * cy + nz * sy) * size; l.z = a.z + (nz * cy - nx * sy) * size }
            const time = moving ? Math.max(0.07, (1 - duty) * period) : 0.2, left = l.swing ? (1 - l.s) * l.time : time, ahead = moving ? v * (left + duty * period * 0.5) / size : 0, gz = nz + ahead, wx = a.x + (nx * cy + gz * sy) * size, wz = a.z + (gz * cy - nx * sy) * size
            if(!l.swing)
            {
                const f = (this.phase + i * 0.5) % 1, due = f >= duty, d = Math.hypot(l.x - a.x - (nx * cy + nz * sy) * size, l.z - a.z - (nz * cy - nx * sy) * size) / size; l.wait -= dt
                let go = moving ? due && !l.done : l.wait <= 0 && !up && d > this.h * 0.16; if(!due) l.done = false; if(moving && d > this.h * 1.05) go = true
                if(go) { l.swing = true; l.done = true; l.s = 0; l.time = time; l.fx = l.x; l.fz = l.z; l.from = l.pitch; up++ }
            }
            if(l.swing)
            {
                l.s += dt / l.time; const q = clamp(l.s), e = q * q * (3 - 2 * q); l.x = lerp(l.fx, wx, e); l.z = lerp(l.fz, wz, e); l.y = Math.sin(Math.PI * q) * this.k.lift; l.pitch = q < 0.4 ? lerp(l.from, 1.0, smooth(q / 0.4)) : lerp(1.0, 0, smooth((q - 0.4) / 0.55))
                if(l.s >= 1) { l.swing = false; l.y = 0; l.pitch = 0; l.wait = 0.1 + Math.random() * 0.3 }
            }
            else l.pitch += (0 - l.pitch) * ease(dt, 20)
            const dx = l.x - a.x, dz = l.z - a.z; l.T[0] = (dx * cy - dz * sy) / size; l.T[1] = l.y; l.T[2] = (dx * sy + dz * cy) / size
        }
    }
}

// ── En el aire ─────────────────────────────────────────────────────────────────────────────────────────
// Cada ala son brazo, antebrazo y mano: al bajar va estirada y empuja; al subir se recoge, y la punta siempre llega tarde.
const AIR = {
    eagle:    { glide: [0.16, 0.05, 0.2], beat: 7.5, amp: 0.62, sweep: [-0.1, 0.12, 0.1] },
    gull_fly: { glide: [0.3, -0.04, -0.2], beat: 12, amp: 0.66, sweep: [-0.22, 0.3, 0.2] },
    paloma:   { glide: [0.34, 0.12, 0.05], beat: 34, amp: 0.95, sweep: [-0.12, 0.3, 0.35] },
}
export class Volador
{
    constructor(rig, a, kind = rig.name)
    {
        this.rig = rig; this.a = a; this.k = AIR[kind]; this.pose = new Pose(rig); this.s = { v: {} }; this.clock = a.seed * 50; this.phase = a.seed * 6; const J = rig.joints
        this.rest = ['i', 'd'].map((l, q) => [1, 2, 3].map(n => { const p = J[`ala_${l}${n}`], e = J[n < 3 ? `ala_${l}${n + 1}` : `ala_${l}_fin`]; return Math.atan2(e[1] - p[1], (e[0] - p[0]) * (q ? -1 : 1)) }))
    }
    reset() {}
    // w: flap 0..1 (aletea), bank (balanceo), pitch, brake 0..1 (frena para posarse), tuck 0..1 (pica con las alas recogidas), lookYaw
    update(dt, w)
    {
        const { pose, k, s } = this, I = this.rig.at, J = this.rig.joints; this.clock += dt; const t = this.clock, brake = spring(s, 'brake', w.brake ?? 0, 6, dt), tuck = spring(s, 'tuck', w.tuck ?? 0, 3, dt), flap = spring(s, 'flap', Math.max(w.flap ?? 0, brake * 0.9), 5, dt)
        this.phase += dt * k.beat * (0.82 + flap * 0.25 + brake * 0.35); const f = this.phase, S = Math.sin(f), up = Math.max(0, Math.cos(f)) * flap, bank = spring(s, 'bank', w.bank ?? 0, 4, dt), pitch = spring(s, 'pitch', (w.pitch ?? 0) - brake * 0.75, 5, dt), amp = k.amp * flap
        const y = -S * amp * 0.1 * J.ala_i1[1], b = I.cuerpo; pose.root(b, 0, J.cuerpo[1] + y, J.cuerpo[2], pitch + Math.cos(f) * amp * 0.05, 0, bank)
        const wing = [k.glide[0] + S * amp - tuck * 0.1 + brake * 0.25, k.glide[1] + Math.sin(f - 0.55) * amp * 0.85 - up * 0.5 + tuck * 0.25, k.glide[2] + Math.sin(f - 1.15) * amp * 0.95 - up * 0.35 - tuck * 0.1]
        // ráfagas: las alas corrigen sin parar
        const gust = noise(t * 0.9 + this.a.seed * 30) * 0.05
        for(const [q, l] of ['i', 'd'].entries())
        {
            const m = q ? -1 : 1, r = this.rest[q]; let pa = 0
            for(let n = 0; n < 3; n++)
            {
                const want = wing[n] + gust * m * (n + 1) * 0.5 + (w.bank ? -bank * 0.12 * m : 0), turn = want - r[n] - pa; pa += turn
                const sweep = k.sweep[n] + (n === 0 ? -0.05 : 0.5 + n * 0.12) * up * 0.7 + tuck * [-0.55, 1.25, 0.75][n], twist = -Math.cos(f - n * 0.5) * amp * [0.16, 0.12, 0.2][n] - brake * 0.25 * (n === 0)
                pose.bend(I[`ala_${l}${n + 1}`], twist, sweep * m, turn * m, 1, n ? I[`ala_${l}${n}`] : b)
            }
        }
        const yaw = spring(s, 'yaw', w.lookYaw ?? noise(t * 0.35 + this.a.seed * 9) * 0.7, 5, dt)
        pose.bend(I.cabeza, -pitch * 0.8 + (w.lookPitch ?? 0.12) , yaw * 0.7, -bank * 0.75, 1, b); pose.bend(I.cola, -pitch * 0.15 + brake * 0.7 - Math.cos(f) * amp * 0.08, 0, -bank * 0.35 + noise(t * 0.6 + 3) * 0.14, 1, b)
    }
}
