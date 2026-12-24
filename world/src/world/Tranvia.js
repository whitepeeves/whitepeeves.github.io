import { snowRides } from './snowcover.js'
import * as THREE from 'three/webgpu'
import { pushOut } from '../game/Colliders.js'
import { loopAt, LAP } from './City.js'

// El tranvía circular de Iron Bay: dos coches de plataformas abiertas (blender/build_ciudad.py) que dan la vuelta a la ciudad,
// cogiendo la corriente del hilo con su pantógrafo de rombo. Paran en cuatro sitios; se sube por cualquiera de las cuatro esquinas,
// se puede ir de pie en la plataforma o sentado en los bancos corridos. Si alguien se pone delante, tocan la campana y frenan.
const CRUISE = 5.6, DWELL = 9, FLOOR = 0.82, STEP = 0.43, RAIL = 0.052, ROOF = 3.49, ENDS = [-1, 1]
export const STOPS = [{ s: 32, name: 'Estación' }, { s: 160.8, name: 'Las Fábricas' }, { s: 259.7, name: 'El Puerto' }, { s: 360.5, name: 'Gran Hotel' }]
const SOLIDS = [
    ...ENDS.map(s => ({ x: 0, z: s * 1.07, hw: 2.82, hd: 0.05 })), ...ENDS.flatMap(e => ENDS.map(s => ({ x: e * 2.8, z: s * 0.76, hw: 0.05, hd: 0.36 }))),
    ...ENDS.map(s => ({ x: 0, z: s * 0.82, hw: 2.56, hd: 0.27, seat: true })), ...ENDS.map(e => ({ x: e * 4.12, z: 0, hw: 0.07, hd: 1.05 })), ...ENDS.map(e => ({ x: e * 3.74, z: -0.44, hw: 0.2, hd: 0.2 })),
    ...ENDS.flatMap(e => ENDS.map(s => ({ x: e * 3.45, z: s * 1.06, hw: 0.68, hd: 0.05, gate: true }))),
].map(b => ({ rot: 0, ...b }))
const SEATS = [-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1].flatMap(x => ENDS.map(s => ({ lx: x, lz: s * 0.78, turn: s > 0 ? Math.PI : 0, y: FLOOR + 0.47 })))

class Coche
{
    constructor(owner, s)
    {
        const { city, scene, colliders } = owner, g = this.group = new THREE.Group(); this.owner = owner; this.s = s; this.speed = 0; this.wait = 0; this.travelled = 0; scene.add(g)
        this.next = STOPS.reduce((b, q, i) => ((q.s - s + LAP) % LAP) < ((STOPS[b].s - s + LAP) % LAP) ? i : b, 0)
        const part = (name, y = 0) => { const h = new THREE.Group(); h.position.y = y; h.add(city.get(name)); g.add(h); return h }; part('tranvia', RAIL); g.userData.noShelter = true
        this.wheels = [-1.1, 1.1].flatMap(x => [-0.75, 0.75].map(z => { const pivot = new THREE.Group(), turn = new THREE.Group(); pivot.position.set(x, RAIL + 0.36, z); if(z < 0) turn.rotation.y = Math.PI; turn.add(city.get('tranvia_rueda')); pivot.add(turn); g.add(pivot); return { o: pivot, k: 1 } }))
        const base = part('pantografo_base', ROOF + RAIL)
        this.arms = ENDS.flatMap(e => [0, 1].map(k => { return { o: part('pantografo_brazo'), e, k } })); this.table = part('pantografo_mesa')
        this.detail = [...this.wheels.map(w => w.o), base, ...this.arms.map(a => a.o), this.table]
        snowRides(g); this.box = { x: 0, z: 0, hw: 4.3, hd: 1.12, rot: 0, h: 3.4, lid: 4.7, moving: true }; colliders.boxes.push(this.box)
        this.lamp = { x: 0, y: 2.6, z: 0 }; city.daylight.spots?.push(this.lamp); this.place()
    }
    get stopped() { return this.speed < 0.12 }
    place()
    {
        const f = loopAt(this.s + 1.1), b = loopAt(this.s - 1.1), x = (f.x + b.x) / 2, z = (f.z + b.z) / 2, yaw = Math.atan2(-(f.z - b.z), f.x - b.x); Object.assign(this.box, { x, z, rot: yaw })
        this.group.position.set(x, 0, z); this.group.rotation.set(Math.sin(this.travelled * 1.1) * 0.004 * Math.min(1, this.speed), yaw, Math.sin(this.travelled * 0.8) * 0.003 * Math.min(1, this.speed), 'YXZ'); this.lamp.x = x; this.lamp.z = z
    }
    // rombo: cada lado son dos brazos con la rodilla hacia fuera, y la mesa toca el hilo
    reach(height)
    {
        const y0 = ROOF + RAIL + 0.13, H = height - y0 - 0.03, L1 = 1.12, L2 = 1.24
        for(const { o, e, k } of this.arms)
        {
            const ax = 0.52, bx = 0.12, d = Math.hypot(ax - bx, H), a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L1 * L1 - a * a)), ux = (bx - ax) / d, uy = H / d, kx = ax + ux * a + uy * h, ky = uy * a - ux * h
            const [x0, yy, x1, y1] = k ? [kx, ky, bx, H] : [ax, 0, kx, ky]; o.position.set(e * x0, y0 + yy, 0); o.rotation.z = -Math.atan2(e * (x1 - x0), y1 - yy); o.scale.y = Math.hypot(x1 - x0, y1 - yy)
        }
        this.table.position.y = y0 + H
    }
    local(x, z) { const b = this.box, dx = x - b.x, dz = z - b.z, k = Math.cos(b.rot), n = Math.sin(b.rot); return [dx * k - dz * n, dx * n + dz * k] }
    world(lx, lz) { const b = this.box, k = Math.cos(b.rot), n = Math.sin(b.rot); return { x: b.x + lx * k + lz * n, z: b.z - lx * n + lz * k } }
    aboard(p) { if(p.y < 0.6 || p.y > 3) return false; const [x, z] = this.local(p.x, p.z); return Math.abs(x) < 4.2 && Math.abs(z) < 1.06 }
    floorAt(x, z, y)
    {
        if(Math.abs(x - this.box.x) > 6 || Math.abs(z - this.box.z) > 6) return null
        const [lx, lz] = this.local(x, z), ax = Math.abs(lx), az = Math.abs(lz)
        if(y > 0.36 && ax < 4.18 && az < 1.02) return FLOOR
        if(this.stopped && ax > 2.92 && ax < 4.1 && az >= 1.02 && az < 1.36) return STEP
        return null
    }
    confine(p, inside, feet)
    {
        const [lx, lz] = this.local(p.x, p.z), q = { x: lx, z: lz }; if(Math.abs(lx) > 5 || Math.abs(lz) > 1.9 || (!inside && (feet < 0.36 || feet > 3.8))) return
        for(const b of SOLIDS) { if(b.gate && this.stopped) continue; pushOut(b, q, 0.17) }
        const w = this.world(q.x, q.z); p.x = w.x; p.z = w.z
    }
    seats(p) { const [lx] = this.local(p.x, p.z); return SEATS.filter(s => Math.abs(s.lx - lx) < 1.1).map(s => this.follow({ ...s, convoy: this })) }
    follow(seat) { const w = this.world(seat.lx, seat.lz), e = this.world(seat.lx, 0); seat.x = w.x; seat.z = w.z; seat.rot = this.box.rot + seat.turn; seat.exit = e; return seat }
    get room() { const b = this.box; return { x: b.x, z: b.z, rot: b.rot, hx: 4.6, hz: 1.6, y0: FLOOR + 0.12, y1: FLOOR + 1.9 } }

    update(dt, player, near, rig)
    {
        const p = player.position, inside = near && this.aboard(p), old = inside ? { ...this.box } : null, stop = STOPS[this.next], left = ((stop.s - this.s) % LAP + LAP) % LAP
        if(this.wait > 0) { this.speed = 0; if((this.wait -= dt) <= 0) { this.next = (this.next + 1) % STOPS.length; this.owner.bell(this) } else if(near && this.wait < 1.5 && !inside && p.y > 0.3 && this.floorAt(p.x, p.z, p.y) != null) this.wait = 1.5 }
        else
        {
            let want = Math.min(CRUISE, Math.sqrt(1.5 * Math.max(0, left - 0.02)) + 0.05); const other = this.owner.cars.find(c => c !== this), gap = other ? ((other.s - this.s) % LAP + LAP) % LAP : 99; if(gap < 26) want = Math.min(want, Math.max(0, gap - 13) * 0.6)
            // alguien en la vía
            if(near && !inside && p.y < 0.6) { const [lx, lz] = this.local(p.x, p.z); if(lx > 2 && lx < 5.4 + this.speed * 1.6 && Math.abs(lz) < 1.5) { want = 0; if((this.rang = (this.rang ?? 0) - dt) < 0) { this.rang = 1.6; this.owner.bell(this) } } }
            this.speed += THREE.MathUtils.clamp(want - this.speed, -(want === 0 ? 4.2 : 1.7) * dt, 0.8 * dt); this.speed = Math.max(0, this.speed)
            if(left < 0.1 && this.speed < 1) { this.s = stop.s; this.speed = 0; this.wait = DWELL; if(inside) this.owner.city.onStop?.(stop.name) }
        }
        const step = this.speed * dt; this.s = (this.s + step) % LAP; this.travelled += step; this.place()
        if(inside && step > 0)
        {
            const b = this.box, yaw = b.rot - old.rot, k = Math.cos(yaw), n = Math.sin(yaw), move = q => { const dx = q.x - old.x, dz = q.z - old.z; q.x = b.x + dx * k + dz * n; q.z = b.z - dx * n + dz * k }
            player.carry(move, yaw); rig?.carry(move, yaw)
        }
        this.box.hw = this.stopped ? 2.75 : 4.3; this.box.h = inside ? 0 : 3.4; this.rider = inside
        const far = Math.hypot(p.x - this.box.x, p.z - this.box.z); this.group.visible = far < 300; if(far > 300) return
        for(const w of this.wheels) w.o.rotation.z = -this.travelled / 0.36
        for(const o of this.detail) o.visible = far < 140
        if(far < 140) this.reach(this.owner.city.wire(this.s) - 0.02)
    }
}

export class Tranvia
{
    constructor({ city, scene, colliders }) { Object.assign(this, { city, scene, colliders }); this.cars = []; this.cars.push(new Coche(this, 6), new Coche(this, 6 + LAP / 2)); this.signs() }
    // en cada parada, un poste con su disco
    signs()
    {
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#2f4a40', metalness: 0.5, roughness: 0.5 })
        for(const { s, name } of STOPS)
        {
            const p = loopAt(s + 5.4, 3.5), c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#1f3d33'; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.strokeStyle = '#e8cf8e'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke(); x.fillStyle = '#f6e7c4'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 40px Georgia, serif'; x.fillText('TRANVÍA', 128, 100); x.font = `600 ${name.length > 9 ? 27 : 32}px Georgia, serif`; x.fillText(name, 128, 156)
            const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; const face = new THREE.MeshStandardNodeMaterial({ map, roughness: 0.5 }), g = new THREE.Group(); g.position.set(p.x, 0.14, p.z); g.rotation.y = Math.atan2(p.tx, p.tz)
            const add = (geo, m, y, z = 0, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(0, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o }
            add(new THREE.CylinderGeometry(0.035, 0.05, 2.7, 10), iron, 1.35); add(new THREE.CylinderGeometry(0.12, 0.16, 0.16, 12), iron, 0.08); add(new THREE.SphereGeometry(0.06, 10, 8), iron, 2.74); add(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 32), iron, 2.32, 0, Math.PI / 2)
            for(const e of ENDS) { const o = add(new THREE.CircleGeometry(0.33, 32), face, 2.32, e * 0.018); if(e < 0) o.rotation.y = Math.PI }
            this.scene.add(g); this.colliders.circles.push({ x: p.x, z: p.z, r: 0.12 })
        }
    }
    aboard(p) { return this.cars.find(c => c.aboard(p)) ?? null }
    floorAt(x, z, y) { for(const c of this.cars) { const f = c.floorAt(x, z, y); if(f != null) return f } return null }
    confine(p, feet) { for(const c of this.cars) c.confine(p, c.aboard(p), feet) }
    seats(p) { return this.aboard(p)?.seats(p) ?? [] }
    room(p) { return this.aboard(p)?.room ?? null }
    bell(car) { const p = car.box; this.city.onBell?.(Math.hypot(p.x - (this.ear?.x ?? 0), p.z - (this.ear?.z ?? 0))) }
    update(dt, elapsed, player, near) { this.ear = player.position; for(const c of this.cars) c.update(dt, player, near, this.city.rig) }
}
