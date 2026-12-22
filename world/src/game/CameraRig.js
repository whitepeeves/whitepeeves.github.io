import * as THREE from 'three/webgpu'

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
            wantPos.y = Math.max(wantPos.y, 0.45)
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

        this.camera.position.copy(this.position)
        this.camera.lookAt(this.lookAt)
        if(Math.abs(this.camera.fov - this.fov) > 0.01)
        {
            this.camera.fov = this.fov
            this.camera.updateProjectionMatrix()
        }
    }
}
