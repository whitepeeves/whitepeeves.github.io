import { clamp, wrap, ease, noise, smooth, lerp } from './hueso.js'

// Vuelo: el ave se inclina para girar, gana altura aleteando y la pierde planeando. Nada de círculos perfectos.
export class Vuelo
{
    // sin `trip`, patrulla alrededor de a.sky; con él, despega, da una vuelta y se posa
    constructor(a, trip = null)
    {
        this.a = a; this.trip = trip; this.w = { flap: 0, bank: 0, pitch: 0, brake: 0, tuck: 0 }; this.time = a.seed * 100; this.rate = 0; this.climb = 0; this.t = 0
        if(trip)
        {
            const ang = Math.atan2(a.x - trip.away.x, a.z - trip.away.z) + (Math.random() - 0.5) * 1.2; this.v = trip.v0 ?? 1.4; a.aim = ang; this.stay = trip.stay ?? 5 + Math.random() * 11; this.high = trip.high ?? 4 + Math.random() * 6
        }
        else { const c = a.sky; this.big = c.h > 25; this.v = this.big ? 8.5 : 6.5; const g = a.seed * 6.28; a.x = c.x + Math.cos(g) * c.r; a.z = c.z + Math.sin(g) * c.r; a.y = c.h; a.yaw = -g; this.dir = a.seed > 0.5 ? 1 : -1 }
    }
    steer(dt, want, sharp) { this.rate += (clamp(wrap(want - this.a.yaw) * 1.6, -sharp, sharp) - this.rate) * ease(dt, 2.6); this.a.yaw += this.rate * dt }
    move(dt) { const a = this.a; a.x += Math.sin(a.yaw) * this.v * dt; a.z += Math.cos(a.yaw) * this.v * dt; a.y += this.climb * dt; this.w.bank = clamp(-this.rate * this.v * 0.085, -0.95, 0.95); this.w.pitch = clamp(-this.climb / Math.max(this.v, 2) * 0.8, -0.7, 0.8) }

    update(dt)
    {
        const a = this.a, w = this.w; this.t += dt; this.time += dt; const t = this.time
        if(!this.trip)
        {
            const c = a.sky, r = c.r * (1 + 0.45 * noise(t * 0.05 + a.seed * 20)), dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), ang = Math.atan2(dx, dz) + this.dir * (Math.PI / 2 + clamp((d - r) / r, -0.9, 0.9) * 0.9) + noise(t * 0.22 + a.seed * 7) * 0.5
            if(noise(t * 0.021 + a.seed * 60) > 0.88) this.dir = noise(t * 0.013) > 0 ? 1 : -1
            this.steer(dt, ang, this.big ? 0.4 : 0.7)
            const goal = c.h + noise(t * 0.06 + a.seed * 33) * Math.min(c.h * 0.4, c.r * 0.4), up = goal - a.y; this.climb += (clamp(up * 0.25, -1.8, 1.2) - this.climb) * ease(dt, 0.9)
            // aletea a ratos para subir; en las bajadas, planea
            const beat = noise(t * (this.big ? 0.16 : 0.33) + a.seed * 90) + this.climb * (this.big ? 0.35 : 0.5); w.flap += ((beat > (this.big ? 0.5 : 0.12) ? 1 : 0) - w.flap) * ease(dt, 3); w.tuck = this.climb < -1.1 ? 0.55 : 0
            this.v += ((this.big ? 8.5 : 6.5) - this.climb * 1.1 - this.v) * ease(dt, 0.8); this.move(dt); return false
        }
        const T = this.trip
        if(this.landing)
        {
            // último tramo: levanta el pecho, abre las alas y se deja caer sobre las patas
            const L = this.landing; L.t = Math.min(1, L.t + dt / L.time); const q = L.t, s = 1 - (1 - q) * (1 - q); a.x = lerp(L.x, L.to.x, s); a.z = lerp(L.z, L.to.z, s); a.y = lerp(L.y, L.to.y, smooth(q)); a.yaw += wrap(L.yaw - a.yaw) * ease(dt, 5); w.brake = smooth(q / 0.35); w.flap = 1; w.bank = 0; w.pitch = 0; return q >= 1
        }
        if(this.t < 0.5) { w.brake = 1 - this.t; w.flap = 1; this.climb = 1.6 + this.t * 4; this.v += dt * 5; a.yaw += clamp(wrap(a.aim - a.yaw), -5 * dt, 5 * dt); this.move(dt); return false }
        w.brake *= 1 - ease(dt, 5); this.v += (T.cruise - this.v) * ease(dt, 1.4)
        let want = a.aim, level = this.high
        if(this.t > this.stay || this.target) { this.target ??= T.land(); if(!this.target) { this.stay = this.t + 3 } }
        if(this.target)
        {
            const g = this.target, dx = g.x - a.x, dz = g.z - a.z, d = Math.hypot(dx, dz); want = Math.atan2(dx, dz); level = g.y + clamp(d * 0.32, 0.4, 9); if(d < 9) this.v += (T.cruise * 0.55 - this.v) * ease(dt, 2)
            const near = 1.6 + this.v * 0.35; if(d < near && a.y - g.y < 3.5) { this.landing = { t: 0, x: a.x, y: a.y, z: a.z, to: g, yaw: want, time: clamp(d / this.v * 2 + (a.y - g.y) * 0.12, 0.6, 1.5) }; return false }
            this.close = (this.close ?? 0) + (d < 6 ? dt : 0); if(this.close > 4) { this.target = null; this.close = 0; this.t = this.stay + 0.01 } // no atina: vuelve a intentarlo
        }
        else { const h = T.home, d = Math.hypot(a.x - h.x, a.z - h.z); if(d > (T.range ?? 42)) want = Math.atan2(h.x - a.x, h.z - a.z); else want = a.yaw + noise(t * 0.5 + a.seed * 9) * 0.7 + (a.seed > 0.5 ? 0.16 : -0.16); if(this.t < 1.6) want = a.aim }
        this.steer(dt, want, T.sharp ?? (this.target ? 1.6 : 1.05)); this.climb += (clamp((level - a.y) * 0.9, -2.6, 2.6) - this.climb) * ease(dt, 2.2); w.flap += ((this.climb > -0.5 && (this.climb > 0.4 || noise(t * 0.7 + a.seed * 5) > -0.1 || T.busy) ? 1 : 0) - w.flap) * ease(dt, 5)
        this.move(dt); T.bound?.(a); return false
    }
}
