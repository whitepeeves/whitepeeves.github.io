import * as THREE from 'three/webgpu'
import { peakHeight } from '../world/terrain.js'
import { riverGround } from '../world/river.js'

const groundHeight = (x, z) => { const h = peakHeight(x, z); return h > 0 ? h : Math.max(riverGround(x, z), -0.35) }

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
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy, this.first ? -1.3 : -0.05, 1.25)
    }

    zoom(delta)
    {
        // acercar del todo pasa a primera persona; alejar, vuelve a tercera
        if(this.first) { if(delta > 0) { this.targetDistance = 2.6; this.first = false; this.pitch = Math.max(this.pitch, -0.05); this.onMode?.(false) } return }
        if(delta < 0 && this.targetDistance <= 2.61) { this.toggle(true); return }
        this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + delta, 2.6, 11)
    }

    // Si la cámara quedara dentro de una casa, se acerca al personaje
    avoid(from, to)
    {
        const p = new THREE.Vector3()
        for(let i = 1; i <= 24; i++)
        {
            p.lerpVectors(from, to, i / 24)
            const inside = this.obstacles?.some(b =>
            {
                if(!b.h || p.y > b.h) return false
                const dx = p.x - b.x, dz = p.z - b.z, c = Math.cos(b.rot), s = Math.sin(b.rot)
                return Math.abs(dx * c - dz * s) < b.hw + 0.2 && Math.abs(dx * s + dz * c) < b.hd + 0.2
            })
            if(inside) { to.lerpVectors(from, to, Math.max(0.12, (i - 1) / 24)); return }
        }
    }

    // Dentro de una casa la cámara no atraviesa paredes ni techo
    confine(from, to)
    {
        const r = this.room, c = Math.cos(r.rot), s = Math.sin(r.rot)
        const local = (p) => { const dx = p.x - r.x, dz = p.z - r.z; return [dx * c - dz * s, p.y, dx * s + dz * c] }
        const a = local(from), b = local(to), min = [-r.hx, r.y0, -r.hz], max = [r.hx, r.y1, r.hz]
        let t = 1
        for(let k = 0; k < 3; k++)
        {
            const d = b[k] - a[k]
            if(d > 1e-6) t = Math.min(t, (max[k] - a[k]) / d); else if(d < -1e-6) t = Math.min(t, (min[k] - a[k]) / d)
        }
        to.lerpVectors(from, to.clone(), Math.max(0.05, t))
    }

    update(dt, target, runAmount = 0, speed = 0)
    {
        const wantLook = new THREE.Vector3(target.x, target.y + 1.45, target.z)
        let wantPos
        let wantFov = 62 + runAmount * 6

        if(this.focus)
        {
            wantPos = this.focus.position
            wantLook.copy(this.focus.lookAt)
            wantFov = this.focus.fov ?? 50
        }
        else
        {
            this.distance = damp(this.distance, this.targetDistance, 8, dt)
            const cp = Math.cos(this.pitch)
            wantPos = new THREE.Vector3(
                wantLook.x + Math.sin(this.yaw) * cp * this.distance,
                wantLook.y + Math.sin(this.pitch) * this.distance,
                wantLook.z + Math.cos(this.yaw) * cp * this.distance
            )
            wantPos.y = Math.max(wantPos.y, groundHeight(wantPos.x, wantPos.z) + 0.7)
            if(this.room) this.confine(wantLook, wantPos); else this.avoid(wantLook, wantPos)
        }

        const k = this.snap ? 1 : (this.focus ? 3.2 : 12)
        this.lookAt.x = damp(this.lookAt.x, wantLook.x, k, dt)
        this.lookAt.y = damp(this.lookAt.y, wantLook.y, k, dt)
        this.lookAt.z = damp(this.lookAt.z, wantLook.z, k, dt)
        this.position.x = damp(this.position.x, wantPos.x, k, dt)
        this.position.y = damp(this.position.y, wantPos.y, k, dt)
        this.position.z = damp(this.position.z, wantPos.z, k, dt)
        this.fov = damp(this.fov, wantFov, 4, dt)
        const jump = this.snap
        this.snap = false

        if(!this.focus) this.position.y = Math.max(this.position.y, groundHeight(this.position.x, this.position.z) + 0.6)
        // primera persona: ojos del personaje, con un leve balanceo al andar
        this.blend = jump ? (this.first ? 1 : 0) : damp(this.blend, this.first && !this.focus ? 1 : 0, 9, dt)
        if(this.blend < 0.002) this.blend = 0; else if(this.blend > 0.998) this.blend = 1
        this.camera.position.copy(this.position)
        const aim = this.lookAt.clone()
        if(this.blend > 0)
        {
            this.bob += dt * speed * 2.05
            const sway = Math.min(1, speed / 3), cp = Math.cos(this.pitch)
            const eye = new THREE.Vector3(target.x - Math.sin(this.yaw) * 0.1, target.y + 1.64 + Math.abs(Math.sin(this.bob)) * 0.045 * sway, target.z - Math.cos(this.yaw) * 0.1)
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
