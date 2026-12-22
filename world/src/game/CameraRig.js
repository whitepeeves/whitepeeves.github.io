import * as THREE from 'three/webgpu'
import { peakHeight } from '../world/terrain.js'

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
    }

    rotate(dx, dy)
    {
        this.yaw -= dx
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy, -0.05, 1.25)
    }

    zoom(delta)
    {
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

    update(dt, target, runAmount = 0)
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
            wantPos.y = Math.max(wantPos.y, peakHeight(wantPos.x, wantPos.z) + 0.7)
            this.avoid(wantLook, wantPos)
        }

        const k = this.snap ? 1 : (this.focus ? 3.2 : 12)
        this.lookAt.x = damp(this.lookAt.x, wantLook.x, k, dt)
        this.lookAt.y = damp(this.lookAt.y, wantLook.y, k, dt)
        this.lookAt.z = damp(this.lookAt.z, wantLook.z, k, dt)
        this.position.x = damp(this.position.x, wantPos.x, k, dt)
        this.position.y = damp(this.position.y, wantPos.y, k, dt)
        this.position.z = damp(this.position.z, wantPos.z, k, dt)
        this.fov = damp(this.fov, wantFov, 4, dt)
        this.snap = false

        if(!this.focus) this.position.y = Math.max(this.position.y, peakHeight(this.position.x, this.position.z) + 0.6)
        this.camera.position.copy(this.position)
        this.camera.lookAt(this.lookAt)
        if(Math.abs(this.camera.fov - this.fov) > 0.01)
        {
            this.camera.fov = this.fov
            this.camera.updateProjectionMatrix()
        }
    }
}
