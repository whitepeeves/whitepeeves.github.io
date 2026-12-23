import { Fn, positionGeometry, materialColor, normalWorldGeometry, positionWorld, cameraPosition, vec3, float, mix, smoothstep, sin, color } from 'three/tsl'
import { cargar } from './modelos.js'
import { Rebano } from './Rebano.js'
import { Ave, Volador } from './Ave.js'
import { Vuelo } from './Vuelo.js'
import { clamp, wrap, ease } from './hueso.js'

// Palomas de la estación: el cuerpo de la gaviota, más pequeño, con plumaje gris azulado, dos franjas en el ala y el cuello tornasolado.
export const plumage = (air) => (m, seed) =>
{
    m.roughness = 0.6; m.normalMap = null
    return Fn(() =>
    {
        const p = positionGeometry, lum = materialColor.dot(vec3(0.3, 0.59, 0.11)), feather = mix(float(0.78), float(1.12), lum)
        const slate = mix(color('#8b949e'), color('#5d666f'), smoothstep(0.35, 0.8, seed)), pale = color('#c9ccce'), base = mix(slate, pale, smoothstep(0.86, 0.9, seed)), dark = color('#34393f'), neck = color('#4b5a5c')
        const view = cameraPosition.sub(positionWorld).normalize().dot(normalWorldGeometry).abs(), sheen = mix(color('#2f7f5e'), color('#7a4a86'), smoothstep(0.35, 0.75, view.add(sin(p.y.mul(90)).mul(0.08))))
        const c = base.mul(feather).toVar()
        if(air)
        {
            const x = p.x.abs(); c.assign(mix(c, dark, smoothstep(0.36, 0.42, x).mul(0.75))); c.assign(mix(c, pale, smoothstep(0.02, 0, p.y.sub(0.05).abs()).mul(0.2)))
            c.assign(mix(c, neck, smoothstep(0.12, 0.17, p.z).mul(smoothstep(0.1, 0.07, x)))); c.assign(mix(c, sheen, smoothstep(0.11, 0.15, p.z).mul(smoothstep(0.21, 0.17, p.z)).mul(smoothstep(0.1, 0.07, x)).mul(0.7)))
            c.assign(mix(c, dark, smoothstep(-0.24, -0.27, p.z).mul(smoothstep(0.12, 0.09, x))))
        }
        else
        {
            const head = smoothstep(0.4, 0.44, p.y), throat = smoothstep(0.31, 0.36, p.y).mul(smoothstep(0.05, 0.09, p.z)), wing = smoothstep(0.045, 0.065, p.x.abs()).mul(smoothstep(0.36, 0.33, p.y))
            const bar = (z) => smoothstep(0.013, 0.006, p.z.add(p.y.mul(0.35)).sub(z).abs()).mul(wing)
            c.assign(mix(c, sheen, throat.mul(0.75))); c.assign(mix(c, neck, head.mul(0.85))); c.assign(mix(c, dark, bar(0.0).max(bar(0.055)).mul(0.85))); c.assign(mix(c, dark, smoothstep(-0.16, -0.2, p.z).mul(0.8)))
            c.assign(mix(c, color('#2e3033'), smoothstep(0.172, 0.182, p.z).mul(smoothstep(0.42, 0.44, p.y)))) // pico
            c.assign(mix(c, color('#b4554a'), smoothstep(0.16, 0.145, p.y).mul(smoothstep(-0.02, 0.0, p.z)))) // patas
        }
        return c
    })()
}

const DO = { peck: { peck: 1 }, walk: {}, look: {}, preen: { groom: 1 }, nest: { sit: 1 }, coo: { call: 1, wiggle: 1 }, shake: { shake: 1 }, doze: { sit: 1, sleep: 1 } }
const GROUND = [['peck', 9, 3, 8], ['walk', 5, 1.5, 4], ['look', 2, 0.8, 2.5], ['preen', 1, 3, 6], ['coo', 0.8, 2, 4], ['shake', 0.4, 0.9, 1.2], ['nest', 0.6, 8, 20]], PERCH = [['look', 4, 2, 6], ['preen', 4, 4, 9], ['doze', 4, 12, 30], ['shake', 0.6, 0.9, 1.2], ['coo', 1, 2, 4]]

export class Palomas
{
    // place: { x, z } de la estación; floor: cota del andén; zones: franjas donde picotean; perches: posaderos (línea x0..x1 a una cota)
    constructor(scene, { x, z, floor, zones, perches, inside, count = 16 }) { Object.assign(this, { x, z, floor, zones, perches, inside }); this.birds = []; this.player = { x: 0, z: 0, y: 0 }; this.ready = cargar().then(m => this.build(scene, m, count)).catch(e => console.warn('palomas', e)) }
    build(scene, models, count)
    {
        const g = models.gull, f = models.gull_fly; this.mesh = new Rebano(scene, g, g.rig, count, { dress: plumage(false) }); this.air = new Rebano(scene, f, f.rig, count, { dress: plumage(true) })
        for(let i = 0; i < count; i++)
        {
            const zone = this.zones[i % 3 === 0 ? 1 : 0], a = { size: 0.6 + Math.random() * 0.07, seed: Math.random(), x: 0, z: 0, y: this.floor, yaw: Math.random() * 6.28, speed: 0, zone, act: 'look', until: Math.random() * 3, w: {}, spin: 0 }
            Object.assign(a, this.spot(a, i % 5 === 4)); a.rig = new Ave(g.rig, a, 'paloma'); a.wings = new Volador(f.rig, a, 'paloma'); this.birds.push(a)
        }
    }
    spot(a, high)
    {
        if(high) { const p = this.perches[Math.floor(Math.random() * this.perches.length)]; return { x: this.x + p.x0 + Math.random() * (p.x1 - p.x0), y: p.y, z: this.z + p.z, perch: true } }
        const q = a.zone; return { x: this.x + q.x0 + Math.random() * (q.x1 - q.x0), y: this.floor, z: this.z + q.z0 + Math.random() * (q.z1 - q.z0), perch: false }
    }
    go(a, high)
    {
        const land = () => { for(let i = 0; i < 12; i++) { const s = this.spot(a, high); if(high || Math.hypot(s.x - this.player.x, s.z - this.player.z) > 5) { a.next = s; return s } } a.next = this.spot(a, true); high = true; return a.next }
        const b = this.inside; a.perch = false
        a.fly = new Vuelo(a, { away: this.player, cruise: 6.2, stay: 0.7 + Math.random() * 1.8, high: this.floor + 2 + Math.random() * 2, sharp: 3.4, range: 14, home: { x: this.x + (b.x0 + b.x1) / 2, z: this.z + (b.z0 + b.z1) / 2 }, busy: true, land, bound: q => { q.x = clamp(q.x, this.x + b.x0, this.x + b.x1); q.z = clamp(q.z, this.z + b.z0, this.z + b.z1); q.y = clamp(q.y, this.floor + 0.05, b.top) } }); a.wings.s.brake = 1
    }
    update(dt, player, far)
    {
        if(!this.mesh) return; this.mesh.begin(); this.air.begin(); dt = Math.min(dt, 0.05); this.player = player; let startled = false
        if(far < 60) for(const a of this.birds)
        {
            const d = Math.hypot(player.x - a.x, player.z - a.z, (player.y ?? 0) - a.y)
            if(a.fly) { if(a.fly.update(dt)) { a.fly = null; a.perch = a.next.perch; a.y = a.next.y; a.speed = 0; if(a.perch) a.yaw = Math.random() < 0.5 ? 0 : Math.PI; a.rig.reset(); a.act = 'look'; a.w = {}; a.until = 0.8 } }
            else
            {
                a.until -= dt; a.fright = Math.max(0, (a.fright ?? 0) - dt)
                // a paso tranquilo se aparta andando; si te echas encima o corres, vuela, y las de al lado detrás
                if(!a.perch && (d < (this.fast ? 3.4 : 1.7) || a.fright > 0 && a.fright < 0.1)) { this.go(a, Math.random() < 0.55); startled = true; for(const o of this.birds) if(o !== a && !o.fly && !o.perch && !(o.fright > 0) && Math.hypot(o.x - a.x, o.z - a.z) < 4.5 && Math.random() < 0.7) o.fright = 0.15 + Math.random() * 0.5; continue }
                if(a.until <= 0)
                {
                    const list = a.perch ? PERCH : GROUND; let r = Math.random() * list.reduce((s, q) => s + q[1], 0), h = list[0]; for(const q of list) if((r -= q[1]) <= 0) { h = q; break }
                    if(a.perch ? Math.random() < 0.12 : Math.random() < 0.02) { this.go(a, !a.perch); continue }
                    a.act = h[0]; a.w = { ...DO[a.act] }; a.until = h[2] + Math.random() * (h[3] - h[2]); a.veer = (Math.random() - 0.5) * 2; if(a.act === 'coo') a.veer = Math.random() < 0.5 ? 2.2 : -2.2
                }
                let want = a.perch ? 0 : a.act === 'walk' ? 0.3 : a.act === 'peck' ? (Math.sin(a.until * 2.3 + a.seed * 9) > 0.35 ? 0.16 : 0) : 0, spin = a.perch ? 0 : a.act === 'coo' ? a.veer : want ? a.veer * 0.8 : 0; const z = a.zone
                if(!a.perch && d < 3.2 && !a.fly) { want = 0.55; spin = clamp(wrap(Math.atan2(a.x - player.x, a.z - player.z) - a.yaw) * 4, -5, 5); a.w.peck = 0; a.w.alert = 0.8 } else a.w.alert = 0
                const cx = this.x + (z.x0 + z.x1) / 2, cz = this.z + (z.z0 + z.z1) / 2
                a.speed += (want - a.speed) * ease(dt, 8); if(want === 0 && a.speed < 0.02) a.speed = 0; a.spin += (spin - a.spin) * ease(dt, 8); a.yaw += a.spin * dt
                const nx = a.x + Math.sin(a.yaw) * a.speed * dt, nz = a.z + Math.cos(a.yaw) * a.speed * dt; if(nx > this.x + z.x0 && nx < this.x + z.x1 && nz > this.z + z.z0 && nz < this.z + z.z1) { a.x = nx; a.z = nz } else if(!a.perch) { a.speed *= 0.8; a.yaw += clamp(wrap(Math.atan2(cx - a.x, cz - a.z) - a.yaw), -1, 1) * dt * 7 }
            }
            const body = a.fly ? a.wings : a.rig; body.update(dt, a.fly ? a.fly.w : a.w); (a.fly ? this.air : this.mesh).add(body.pose, a, a.y)
        }
        this.mesh.end(far > 30); this.air.end(far > 30); return startled
    }
}
