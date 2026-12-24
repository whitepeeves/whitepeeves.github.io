import { Pose, Limb, clamp, smooth, lerp, ease, noise } from './hueso.js'
import { spring } from './Cuadrupedo.js'

// Gato: el modelo está sentado, así que vive sentado: mira, mueve el rabo, se lava la cara y se amodorra encogido.
export class Gato
{
    constructor(rig, a) { this.rig = rig; this.a = a; this.pose = new Pose(rig); this.s = { v: {} }; this.clock = a.seed * 70; const J = rig.joints; this.side = a.seed > 0.5 ? 1 : -1; this.arms = [['di', 1], ['dd', -1]].map(([l, side]) => ({ l, side, limb: new Limb(rig, [`${l}_a`, `${l}_b`, `${l}_p`], J[`${l}_fin`]), T: [0, 0, 0], A: [0, 0, 0] })); this.flick = 0 }
    reset() {}
    update(dt, w)
    {
        const { pose, s, a } = this, I = this.rig.at, J = this.rig.joints; this.clock += dt; const t = this.clock, wash = spring(s, 'wash', w.groom ? 1 : 0, 5, dt), nap = spring(s, 'nap', w.sleep ? 1 : 0, 1.8, dt), breath = Math.sin(t * lerp(2.3, 1.5, nap))
        const yaw = spring(s, 'yaw', (w.lookYaw ?? noise(t * 0.23 + a.seed * 40) * 1.1) * (1 - wash * 0.7) * (1 - nap), 5, dt), pit = spring(s, 'pit', (w.lookPitch ?? noise(t * 0.19 + a.seed * 9) * 0.22) * (1 - nap), 5, dt), lick = Math.sin(t * 7.5) * wash
        pose.root(I.pelvis, 0, J.pelvis[1] - nap * 0.012, J.pelvis[2], nap * 0.12, 0, 0); pose.bend(I.lomo, nap * 0.3 + wash * 0.08, yaw * 0.06, 0); pose.bend(I.cruz, nap * 0.42 + wash * 0.12, yaw * 0.12, this.side * wash * -0.05)
        pose.bend(I.cuello1, -nap * 0.35 + wash * 0.35, yaw * 0.35, 0); pose.bend(I.cabeza, pit - nap * 0.2 + wash * 0.25 + lick * 0.12 + nap * 0.06 * breath, yaw * 0.6 + wash * this.side * 0.25, wash * this.side * (0.2 + lick * 0.12) + noise(t * 0.4) * 0.08)
        pose.swell(I.lomo, 1 + breath * 0.016); pose.swell(I.cruz, 1 + breath * 0.01)
        this.next = (this.next ?? 2) - dt; if(this.next < 0) { this.next = 1 + Math.random() * 5; this.flick = 1; this.which = Math.random() < 0.5 } this.flick = Math.max(0, this.flick - dt * 3); const f = Math.sin(this.flick * 16) * this.flick * 0.45
        pose.bend(I.oreja_i, 0, noise(t * 0.5) * 0.3 + (this.which ? f : 0), nap * -0.12); pose.bend(I.oreja_d, 0, noise(t * 0.45 + 7) * 0.3 + (this.which ? 0 : f), nap * 0.12)
        const sw = (1 - nap * 0.8) * (0.35 + 0.65 * Math.max(0, noise(t * 0.3 + a.seed * 5))); pose.bend(I.cola1, 0, Math.sin(t * 1.9) * 0.25 * sw, 0); pose.bend(I.cola2, 0, Math.sin(t * 1.9 - 0.8) * 0.45 * sw, 0); pose.bend(I.cola3, 0, Math.sin(t * 1.9 - 1.6) * 0.7 * sw, 0)
        for(const r of this.arms)
        {
            const A = pose.point(I.cruz, ...r.limb.J[0], r.A), p = J[`${r.l}_p`], T = r.T; let foot = 0; T[0] = p[0] * (1 - nap * 0.2); T[1] = p[1]; T[2] = p[2] + nap * 0.045
            if(wash && r.side === this.side) { const c = Math.sin(t * 3.7); T[0] = lerp(T[0], r.side * (0.03 + 0.012 * c), wash); T[1] = lerp(T[1], pose.P[I.cabeza * 3 + 1] + 0.005 + 0.03 * c, wash); T[2] = lerp(T[2], pose.P[I.cabeza * 3 + 2] + 0.085 - 0.02 * c, wash); foot = -1.1 * wash }
            r.limb.solve(pose, A, T, [1], wash && r.side === this.side ? -r.side * 0.5 * wash : 0, foot, 0)
        }
    }
}

// Conejo: avanza a saltos (y solo mientras está en el aire), se yergue a vigilar y se lava la cara con las dos manos.
export class Conejo
{
    constructor(rig, a) { this.rig = rig; this.a = a; this.pose = new Pose(rig); this.s = { v: {} }; this.clock = a.seed * 70; this.hop = 1; this.pace = 1; this.flick = 0 }
    reset() {}
    update(dt, w)
    {
        const { pose, s, a } = this, I = this.rig.at, J = this.rig.joints, v = a.speed; this.clock += dt; const t = this.clock, fast = clamp(v / 3.5)
        // un salto dura más cuanto más corre; al paso, brinco y pausa
        const air = lerp(0.24, 0.2, fast), rest = lerp(0.26, 0.05, fast); if(v > 0.08) { this.hop += dt / (air + rest); if(this.hop >= 1) { this.hop %= 1 } } else if(this.hop < 1) this.hop = Math.min(1, this.hop + dt / (air + rest))
        const cut = air / (air + rest), q = clamp(this.hop / cut), on = this.hop < cut; this.pace = v > 0.08 ? on ? 1 / cut : 0 : 1
        const lift = Math.sin(Math.PI * q) * (0.05 + fast * 0.1), go = Math.sin(Math.PI * q), up = spring(s, 'up', w.stand || w.groom ? 1 : 0, 6, dt), wash = spring(s, 'wash', w.groom ? 1 : 0, 6, dt), eat = spring(s, 'eat', w.graze ? 1 : 0, 5, dt), lie = spring(s, 'lie', w.lie ? 1 : 0, 3, dt)
        const tilt = on ? lerp(-0.42, 0.45, smooth(q)) * go : 0, pitch = tilt - up * 0.95 + eat * 0.12, crouch = on ? 0 : Math.sin(Math.PI * clamp((this.hop - cut) / (1 - cut))) * 0.012 * (v > 0.08 ? 1 : 0)
        pose.root(I.pelvis, 0, J.pelvis[1] + lift - crouch - lie * 0.022 + up * 0.012, J.pelvis[2] - up * 0.0, pitch, 0, 0); pose.bend(I.lomo, on ? -tilt * 0.25 + go * -0.1 : 0.05 * eat, 0, 0); pose.bend(I.cruz, up * 0.2 + eat * 0.12, 0, 0)
        const yaw = spring(s, 'yaw', (w.lookYaw ?? noise(t * 0.3 + a.seed * 40) * 0.8) * (1 - eat) * (1 - wash), 7, dt), munch = Math.sin(t * 19) * 0.03
        pose.bend(I.cuello1, eat * 0.5 + up * 0.35 + wash * 0.25 - go * 0.1, yaw * 0.3, 0); pose.bend(I.cabeza, eat * 0.35 + up * 0.4 + munch * (eat + 0.35) + wash * (0.25 + Math.sin(t * 13) * 0.14) - tilt * 0.6, yaw * 0.6, 0); pose.swell(I.lomo, 1 + Math.sin(t * 7) * 0.02)
        this.next = (this.next ?? 2) - dt; if(this.next < 0) { this.next = 0.8 + Math.random() * 3; this.flick = 1; this.which = Math.random() < 0.5 } this.flick = Math.max(0, this.flick - dt * 3); const f = Math.sin(this.flick * 14) * this.flick * 0.4, ear = -fast * 1.1 * (v > 1 ? 1 : 0) - lie * 0.9 + (w.alert ?? 0) * 0.15 - go * 0.2, e = spring(s, 'ear', ear, 7, dt)
        pose.bend(I.oreja_i, e, noise(t * 0.5) * 0.5, (this.which ? f : 0) - 0.05); pose.bend(I.oreja_d, e, noise(t * 0.5 + 9) * 0.5, (this.which ? 0 : f) + 0.05); pose.bend(I.cola1, up * 0.3, 0, Math.sin(t * 14) * 0.1 * this.flick)
        for(const l of ['ti', 'td'])
        {
            // el pie largo empuja hacia atrás al despegar y se adelanta a las manos al caer
            const push = on ? lerp(1.15, -0.55, smooth(q)) * go : 0; pose.bend(I[l + '_a'], push * 0.7 - pitch * (up) * 0.4 - (on ? tilt * 0.5 : 0), 0, 0, 1, I.pelvis); pose.bend(I[l + '_b'], 0, 0, 0, 1, I[l + '_a']); pose.bend(I[l + '_p'], push * 0.8 - (up ? (pitch - pitch * up * 0.4) : 0), 0, 0, 1, I[l + '_b'])
        }
        for(const [l, side] of [['di', 1], ['dd', -1]])
        {
            const reach = on ? lerp(0.7, -1.0, smooth(q)) * go + (side > 0 ? 0.12 : -0.12) * go : 0, c = Math.sin(t * 13 + side * 0.4) * wash; pose.bend(I[l + '_a'], reach - up * 0.35 - wash * (0.9 + c * 0.25), 0, 0, 1, I.cruz); pose.bend(I[l + '_b'], up * 0.9 - wash * 1.2 + (on ? Math.max(0, reach) * 0.6 : 0), 0, side * wash * -0.3, 1, I[l + '_a']); pose.bend(I[l + '_p'], up * 0.7, 0, 0, 1, I[l + '_b'])
        }
        if(up || lie) { // que las patas de atrás sigan en el suelo al erguirse
            let min = 9; for(const l of ['ti', 'td']) min = Math.min(min, pose.point(I[l + '_p'], ...J[l + '_fin'], this.tmp ??= [0, 0, 0])[1], pose.P[I[l + '_p'] * 3 + 1] - 0.02); if(min < 0) for(let i = 0; i < this.rig.n; i++) pose.P[i * 3 + 1] -= min }
    }
}
