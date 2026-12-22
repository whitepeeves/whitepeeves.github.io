import * as THREE from 'three/webgpu'
import { Character } from './Character.js'
import { WORLD_RADIUS } from '../config.js'
import { coastZ, JETTY } from '../world/coast.js'

const WALK_SPEED = 3.1
const RUN_SPEED = 5.2
const GRAVITY = 24
const JUMP_VELOCITY = 7.6
const RADIUS = 0.38

const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

export class Player
{
    constructor({ scene, colliders, model })
    {
        this.colliders = colliders
        this.character = new Character(model)
        scene.add(this.character.group)

        this.position = this.character.group.position
        this.velocity = new THREE.Vector3()
        this.heading = Math.PI // mira hacia -Z al empezar
        this.turnRate = 0
        this.grounded = true
        this.coyote = 0
        this.jumpBuffer = 0
        this.speed = 0
        this.character.group.rotation.y = this.heading
    }

    teleport(x, z, heading = Math.PI)
    {
        this.position.set(x, 0, z)
        this.velocity.set(0, 0, 0)
        this.heading = heading
        this.character.group.rotation.y = heading
        this.speed = 0
    }

    // input: { x: derecha(+), y: adelante(+), run, jump } ; camYaw: ángulo orbital de la cámara
    update(dt, input, camYaw)
    {
        const forward = new THREE.Vector2(-Math.sin(camYaw), -Math.cos(camYaw))
        const right = new THREE.Vector2(Math.cos(camYaw), -Math.sin(camYaw))
        const wish = forward.multiplyScalar(input.y).add(right.multiplyScalar(input.x))
        const mag = Math.min(1, wish.length())
        if(mag > 0.001) wish.normalize()

        const maxSpeed = (input.run ? RUN_SPEED : WALK_SPEED) * mag
        const target = new THREE.Vector2(wish.x * maxSpeed, wish.y * maxSpeed)
        const current = new THREE.Vector2(this.velocity.x, this.velocity.z)
        const accel = this.grounded ? (mag > 0 ? 42 : 55) : 14
        const delta = target.sub(current)
        const step = accel * dt
        if(delta.length() > step) delta.setLength(step)
        current.add(delta)
        this.velocity.x = current.x
        this.velocity.z = current.y

        // salto con tiempo de gracia (coyote) y buffer de pulsación
        this.coyote = this.grounded ? 0.12 : this.coyote - dt
        this.jumpBuffer = input.jump ? 0.14 : this.jumpBuffer - dt
        if(this.jumpBuffer > 0 && this.coyote > 0)
        {
            this.velocity.y = JUMP_VELOCITY
            this.grounded = false
            this.coyote = 0
            this.jumpBuffer = 0
        }
        if(!this.grounded) this.velocity.y -= GRAVITY * dt

        this.position.x += this.velocity.x * dt
        this.position.z += this.velocity.z * dt
        this.position.y += this.velocity.y * dt

        if(this.position.y <= 0)
        {
            this.position.y = 0
            if(this.velocity.y < 0) this.velocity.y = 0
            this.grounded = true
        }

        this.colliders.resolve(this.position, RADIUS)

        const dist = Math.hypot(this.position.x, this.position.z)
        const limit = WORLD_RADIUS - 12
        if(dist > limit)
        {
            this.position.x *= limit / dist
            this.position.z *= limit / dist
        }

        // no se entra en el mar, salvo por el muelle
        const jetty = Math.abs(this.position.x - JETTY.x) < JETTY.hw - 0.2 && this.position.z > coastZ(JETTY.x) - 4
        const edge = jetty ? coastZ(JETTY.x) - 4 + JETTY.length + 3.5 : coastZ(this.position.x) - 0.6
        if(this.position.z > edge) this.position.z = edge
        // sobre las tablas del muelle se camina un poco más alto
        const floor = jetty ? 0.34 : 0
        if(this.position.y < floor) { this.position.y = floor; this.velocity.y = Math.max(0, this.velocity.y); this.grounded = true }

        // orientación suave hacia la dirección de movimiento
        this.speed = Math.hypot(this.velocity.x, this.velocity.z)
        if(this.speed > 0.25)
        {
            const targetHeading = Math.atan2(this.velocity.x, this.velocity.z)
            const diff = angleDelta(this.heading, targetHeading)
            const turn = Math.sign(diff) * Math.min(Math.abs(diff), dt * 11)
            this.heading += turn
            this.turnRate = THREE.MathUtils.lerp(this.turnRate, turn / Math.max(dt, 1e-4) * 0.35, 1 - Math.exp(-10 * dt))
        }
        else
        {
            this.turnRate = THREE.MathUtils.lerp(this.turnRate, 0, 1 - Math.exp(-10 * dt))
        }
        this.character.group.rotation.y = this.heading

        this.character.update(dt, {
            speed: this.speed,
            grounded: this.grounded,
            vy: this.velocity.y,
            turnRate: this.turnRate,
        })
    }
}
