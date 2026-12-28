import * as THREE from 'three/webgpu'
import { wildGround, valley, waterAt } from '../world/wild.js'
import { riverGround } from '../world/river.js'

// el suelo, o el agua que lo cubre (el barranco baja de cota cero y está seco)
const groundHeight = (x, z, y) => { const w = wildGround(x, z, y); if(w != null) return Math.max(w, (waterAt(x, z) ?? -99) - 0.35); return Math.max(riverGround(x, z), -0.35) }

const damp = (a, b, lambda, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt))

// Cámara en tercera persona: órbita alrededor del personaje con suavizado.
// Convención: la cámara está en target + (sin yaw·cos pitch, sin pitch, cos yaw·cos pitch)·distancia.
export class CameraRig
{
    constructor(camera)
    {
        this.camera = camera
        this.yaw = 0
        this.pitch = 0.3
        this.distance = 6.4
        this.targetDistance = 6.4
        this.lookAt = new THREE.Vector3(0, 1.5, 0)
        this.position = new THREE.Vector3(0, 3, 6)
        this.focus = null // { position: Vector3, lookAt: Vector3 } para encuadres de zona
        this.fov = 62
        this.snap = true
        this.first = false  // primera persona
        this.blend = 0      // 0 tercera, 1 primera
        this.room = null    // habitación en la que está el jugador
        this.bob = 0
    }

    toggle(on = !this.first)
    {
        this.first = on
        if(!on) { this.targetDistance = Math.max(this.targetDistance, 4.6); this.pitch = Math.max(this.pitch, -0.05) }
        this.onMode?.(on)
    }

    rotate(dx, dy)
    {
        this.yaw -= dx
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy, this.first ? -1.3 : this.apunta ? -0.55 : -0.05, 1.25)
    }

    zoom(delta)
    {
        // acercar del todo pasa a primera persona; alejar, vuelve a tercera
        if(this.first) { if(delta > 0) { this.targetDistance = 2.6; this.first = false; this.pitch = Math.max(this.pitch, -0.05); this.onMode?.(false) } return }
        if(delta < 0 && this.targetDistance <= 2.61) { this.toggle(true); return }
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta * (this.lejos ? 2 : 1), 2.6, this.lejos ?? 11)
    }

    // en un vagón en marcha, la cámara va con él
    carry(move, yaw) { move(this.position); move(this.lookAt); this.yaw += yaw }

    // Hasta qué parte del camino (0..1) puede ir la cámara desde el personaje sin meterse en una casa, una roca o una loma
    cast(from, to, floor = null, y = 0)
    {
        const p = new THREE.Vector3(), far = from.distanceTo(to) + 1, near = this.obstacles?.filter(b => b.h && Math.max(b.hw, b.hd) > 0.3 && Math.abs(b.x - from.x) < far + b.hw + b.hd && Math.abs(b.z - from.z) < far + b.hw + b.hd) // solo lo que está al alcance
        const dentro = (t) =>
        {
            p.lerpVectors(from, to, t)
            return this.blocks?.some(f => f(p)) || near?.some(b =>
            {
                if(!b.h || p.y > b.h) return false
                const dx = p.x - b.x, dz = p.z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot)
                return Math.abs(dx * c - dz * s) < b.hw + 0.2 && Math.abs(dx * s + dz * c) < b.hd + 0.2
            })
        }
        // el tope exacto se afina partiendo por la mitad: a pasos fijos, la imagen temblaba
        const tope = (test, i) => { let a = (i - 1) / 24, b = i / 24; for(let k = 0; k < 5; k++) { const c = (a + b) / 2; if(test(c)) b = c; else a = c } return Math.max(0.12, a) }
        for(let i = 1; i <= 24; i++) if(dentro(i / 24)) return tope(dentro, i)
        // en el monte, una loma o una pared de roca tampoco se cuela entre la cámara y el personaje
        if(!floor || valley(from.x, from.z) && valley(to.x, to.z)) return 1
        const loma = (t) => { p.lerpVectors(from, to, t); return floor(p.x, p.z, y) > p.y - 0.22 }
        for(let i = 2; i <= 24; i++) if(loma(i / 24)) return tope(loma, i)
        return 1
    }
    avoid(from, to, floor = null, y = 0) { const t = this.cast(from, to, floor, y); if(t < 1) to.lerpVectors(from, to.clone(), t) }

    // Dentro de una casa la cámara no atraviesa paredes ni techo
    confine(from, to)
    {
        const r = this.room
        if(r.round)
        {
            // cuarto redondo: hasta donde el rayo corta el cilindro
            const ax = from.x - r.x, az = from.z - r.z, dx = to.x - from.x, dz = to.z - from.z, dy = to.y - from.y, a = dx * dx + dz * dz, b = ax * dx + az * dz, q = Math.min(-1e-4, ax * ax + az * az - r.round * r.round)
            let t = a > 1e-8 ? Math.min(1, (-b + Math.sqrt(Math.max(0, b * b - a * q))) / a) : 1
            if(dy > 1e-6) t = Math.min(t, (r.y1 - from.y) / dy); else if(dy < -1e-6) t = Math.min(t, (r.y0 - from.y) / dy)
            to.lerpVectors(from, to.clone(), Math.max(0.05, t)); return
        }
        const c = Math.cos(r.rot), s = Math.sin(r.rot)
        const local = (p) => { const dx = p.x - r.x, dz = p.z - r.z; return [dx * c - dz * s, p.y, dx * s + dz * c] }
        const a = local(from), b = local(to), min = [-r.hx, r.y0, -r.hz], max = [r.hx, r.y1, r.hz]
        let t = 1
        for(let k = 0; k < 3; k++)
        {
            const d = b[k] - a[k]
            if(d > 1e-6) t = Math.min(t, (max[k] - a[k]) / d); else if(d < -1e-6) t = Math.min(t, (min[k] - a[k]) / d)
        }
        // el forjado entre pisos solo se cruza por el hueco de la escalera
        if(r.slab && (a[1] - r.slab.y) * (b[1] - r.slab.y) < 0) { const k = (r.slab.y - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * k, z = a[2] + (b[2] - a[2]) * k; if(x < r.slab.x0 || x > r.slab.x1 || z < r.slab.z0 || z > r.slab.z1) t = Math.min(t, k - 0.04) }
        // tabiques de dentro
        if(r.walls) for(const [axis, w, u0, u1] of r.walls) { const i = axis === 'x' ? 0 : 2, j = 2 - i; if((a[i] - w) * (b[i] - w) < 0) { const k = (w - a[i]) / (b[i] - a[i]), u = a[j] + (b[j] - a[j]) * k; if(u > u0 - 0.05 && u < u1 + 0.05) t = Math.min(t, k - 0.09 / Math.max(0.2, Math.abs(b[i] - a[i]))) } }
        // bajo cubierta manda la pendiente del tejado
        if(r.under) for(let i = 1; i <= 24; i++) { const k = t * i / 24, w = r.axis === 'x' ? a[2] + (b[2] - a[2]) * k : a[0] + (b[0] - a[0]) * k; if(a[1] + (b[1] - a[1]) * k > r.under(w)) { t *= (i - 1) / 24; break } }
        to.lerpVectors(from, to.clone(), Math.max(0.05, t))
    }

    // punto al que mira: la cabeza, o algo más abajo donde el tejado no deja sitio detrás de ella
    head(target, eyes)
    {
        const p = new THREE.Vector3(target.x, target.y + Math.max(0.7, eyes * 0.9), target.z), r = this.room
        if(r?.under) { const dx = p.x - r.x, dz = p.z - r.z, c = Math.cos(r.rot), s = Math.sin(r.rot); p.y = Math.max(target.y + 0.75, Math.min(p.y, r.under(r.axis === 'x' ? dx * s + dz * c : dx * c - dz * s) - 0.12)) }
        return p
    }

    update(dt, target, runAmount = 0, speed = 0, eyes = 1.62, floor = groundHeight)
    {
        const wantLook = this.head(target, eyes)
        let wantPos
        let wantFov = 62 + runAmount * 6; this.ojo = damp(this.ojo ?? 0, this.apunta ? 1 : 0, 9, dt); if(!this.apunta && this.pitch < -0.05 && !this.first) this.pitch = damp(this.pitch, -0.05, 6, dt); wantFov -= this.ojo * 17 // con el rifle, cámara al hombro

        if(this.focus)
        {
            wantPos = this.focus.position
            wantLook.copy(this.focus.lookAt)
            wantFov = this.focus.fov ?? 50
        }
        else
        {
            this.distance = damp(this.distance, this.apunta ? 1.9 : this.targetDistance, 8, dt)
            const cp = Math.cos(this.pitch)
            wantPos = new THREE.Vector3(
                wantLook.x + Math.sin(this.yaw) * cp * this.distance,
                wantLook.y + Math.sin(this.pitch) * this.distance,
                wantLook.z + Math.cos(this.yaw) * cp * this.distance
            )
            { const need = floor(wantPos.x, wantPos.z, target.y) + 0.6 - wantPos.y; if(need > 0) wantPos.y += Math.min(need, 1.6) } // lo que falte lo resuelve avoid(), acercándola
            if(this.room) { this.confine(wantLook, wantPos); this.reach = null }
            else
            {
                // se acerca con decisión pero sin saltos, y se aleja despacio y solo si el sitio sigue libre un momento.
                // Dos tanteos a los lados la avisan antes de llegar a la esquina
                const full = wantPos.distanceTo(wantLook), side = (a) => { const s = Math.sin(this.yaw + a), c = Math.cos(this.yaw + a); return this.cast(wantLook, new THREE.Vector3(wantLook.x + s * cp * this.distance, wantPos.y, wantLook.z + c * cp * this.distance), floor, target.y) }
                const t = this.cast(wantLook, wantPos, floor, target.y), near = Math.min(side(0.2), side(-0.2)), goal = Math.min(t, t * 0.55 + near * 0.45) * full
                if(this.reach == null || this.snap) this.reach = goal
                else if(goal < this.reach - 0.01) { this.clear = 0; this.reach += Math.max(goal - this.reach, -dt * (1.2 + (this.reach - goal) * 7)) }
                else if((this.clear = (this.clear ?? 0) + dt) > 0.25) this.reach = damp(this.reach, goal, 2.6, dt)
                wantPos.lerpVectors(wantLook, wantPos.clone(), Math.min(1, Math.min(this.reach, full) / full))
            }
            // en sitios estrechos, cámara al hombro: el cuerpo se queda a un lado y se ve por dónde se va
            const tight = THREE.MathUtils.clamp(1 - (wantPos.distanceTo(wantLook) - 0.5) / 1.9, 0, 1)
            this.shoulder = this.snap ? tight : damp(this.shoulder ?? 0, Math.max(tight, this.apunta ? 1 : 0), this.apunta ? 9 : 5, dt)
            if(this.shoulder > 0.01)
            {
                const side = 0.44 * this.shoulder, rx = Math.cos(this.yaw) * side, rz = -Math.sin(this.yaw) * side
                const from = wantLook.clone(); wantPos.x += rx; wantPos.z += rz; wantPos.y += 0.16 * this.shoulder; wantLook.x += rx * 0.8; wantLook.z += rz * 0.8; wantLook.y += 0.1 * this.shoulder
                if(this.room) this.confine(from, wantPos); else this.avoid(from, wantPos, floor, target.y)
            }
        }

        const k = this.snap ? 1e4 : (this.focus ? this.focus.pace ?? 3.2 : 12)
        if(this.snap) { this.distance = this.targetDistance; this.fov = wantFov }
        this.lookAt.x = damp(this.lookAt.x, wantLook.x, k, dt)
        this.lookAt.y = damp(this.lookAt.y, wantLook.y, k, dt)
        this.lookAt.z = damp(this.lookAt.z, wantLook.z, k, dt)
        this.position.x = damp(this.position.x, wantPos.x, k, dt)
        this.position.y = damp(this.position.y, wantPos.y, k, dt)
        this.position.z = damp(this.position.z, wantPos.z, k, dt)
        this.fov = damp(this.fov, wantFov, 4 + this.ojo * 6, dt)
        const jump = this.snap
        this.snap = false

        // al cruzar una puerta la cámara no atraviesa la pared mientras se recoloca
        if(this.room && !this.focus) { const from = this.head(target, eyes); this.confine(from, this.position) }
        // ni se queda metida en la roca de una mina mientras llega a su sitio
        else if(!this.focus && this.blocks?.some(f => f(this.position))) this.avoid(this.head(target, eyes), this.position)
        this.close = Math.hypot(this.position.x - target.x, this.position.y - target.y - eyes * 0.85, this.position.z - target.z)
        if(!this.focus) this.position.y = Math.max(this.position.y, floor(this.position.x, this.position.z, target.y) + 0.5)
        // primera persona: ojos del personaje, con un leve balanceo al andar
        this.blend = jump ? (this.first ? 1 : 0) : damp(this.blend, this.first && !this.focus ? 1 : 0, 9, dt)
        if(this.blend < 0.002) this.blend = 0; else if(this.blend > 0.998) this.blend = 1
        this.camera.position.copy(this.position)
        const aim = this.lookAt.clone()
        if(this.blend > 0)
        {
            this.bob += dt * speed * 2.05
            const sway = Math.min(1, speed / 3), cp = Math.cos(this.pitch)
            const eye = new THREE.Vector3(target.x - Math.sin(this.yaw) * 0.1, target.y + eyes + Math.abs(Math.sin(this.bob)) * 0.045 * sway, target.z - Math.cos(this.yaw) * 0.1)
            eye.x += Math.cos(this.yaw) * Math.sin(this.bob) * 0.022 * sway; eye.z -= Math.sin(this.yaw) * Math.sin(this.bob) * 0.022 * sway
            const ahead = new THREE.Vector3(eye.x - Math.sin(this.yaw) * cp * 4, eye.y - Math.sin(this.pitch) * 4, eye.z - Math.cos(this.yaw) * cp * 4)
            const e = this.blend * this.blend * (3 - 2 * this.blend)
            this.camera.position.lerp(eye, e); aim.lerp(ahead, e)
        }
        this.camera.lookAt(aim)
        if(Math.abs(this.camera.fov - this.fov) > 0.01)
        {
            this.camera.fov = this.fov
            this.camera.updateProjectionMatrix()
        }
    }
}
