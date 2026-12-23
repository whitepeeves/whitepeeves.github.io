import * as THREE from 'three/webgpu'
import { Character } from './Character.js'
import { border } from '../world/bounds.js'
import { coastZ, JETTY } from '../world/coast.js'
import { PEAK, peakHeight, peakDistance, walkable, nearestPath, PATH_HALF } from '../world/terrain.js'
import { avenueHeight } from '../world/avenue.js'
import { riverGround } from '../world/river.js'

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
        this.position.set(x, this.groundAt(x, z), z)
        this.velocity.set(0, 0, 0)
        this.heading = heading
        this.character.group.rotation.y = heading
        this.speed = 0
    }

    // en primera persona el cuerpo mira a donde mira la cámara
    face(yaw) { this.heading = yaw; this.character.group.rotation.y = yaw }

    // input: { x: derecha(+), y: adelante(+), run, jump } ; camYaw: ángulo orbital de la cámara
    // altura del suelo: calle, monte, puentes y cauce del río
    groundAt(x, z)
    {
        const home = this.interiors?.floorAt(x, z) ?? this.train?.floorAt(x, z)
        if(home != null) return home
        const high = Math.max(avenueHeight(x, z), peakHeight(x, z))
        if(high > 0) return high
        return this.river?.deck(x, z) ?? riverGround(x, z)
    }

    update(dt, input, camYaw)
    {
        if(this.riding) { this.grounded = true; this.character.update(dt, { speed: 0, grounded: true, vy: 0, turnRate: 0 }); return }
        const forward = new THREE.Vector2(-Math.sin(camYaw), -Math.cos(camYaw))
        const right = new THREE.Vector2(Math.cos(camYaw), -Math.sin(camYaw))
        const wish = forward.multiplyScalar(input.y).add(right.multiplyScalar(input.x))
        const mag = Math.min(1, wish.length())
        if(mag > 0.001) wish.normalize()

        // la nieve honda frena, y contra la ventisca se avanza peor que a favor
        const snow = this.snow, drag = snow && this.grounded ? snow.drag(this.position.x, this.position.z, this.position.y) : 1
        const push = snow?.gust(this.sheltered) ?? { x: 0, z: 0 }, against = mag > 0 ? Math.max(-0.12, -(wish.x * push.x + wish.y * push.z)) : 0
        const maxSpeed = (input.run ? RUN_SPEED : WALK_SPEED) * mag * drag * (1 - against * 0.42)
        const target = new THREE.Vector2(wish.x * maxSpeed + (mag > 0 ? push.x * 0.3 : 0), wish.y * maxSpeed + (mag > 0 ? push.z * 0.3 : 0))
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

        const from = { x: this.position.x, z: this.position.z }
        this.position.x += this.velocity.x * dt
        this.position.z += this.velocity.z * dt
        this.position.y += this.velocity.y * dt

        this.colliders.resolve(this.position, RADIUS)

        // al pie de los montes se resbala de vuelta al valle
        const out = border(this.position.x, this.position.z) + 12
        if(out > 0 && peakDistance(this.position.x, this.position.z) >= PEAK.radius)
        {
            const e = 0.5, gx = border(this.position.x + e, this.position.z) - border(this.position.x - e, this.position.z), gz = border(this.position.x, this.position.z + e) - border(this.position.x, this.position.z - e), l = Math.hypot(gx, gz) || 1
            this.position.x -= gx / l * out; this.position.z -= gz / l * out
        }
        // en el lago se entra hasta la cintura; más adentro no
        if(this.river?.deck(this.position.x, this.position.z) == null && riverGround(this.position.x, this.position.z) < -1.75 && !this.riding)
        {
            if(riverGround(from.x, this.position.z) >= -1.75) this.position.x = from.x
            else if(riverGround(this.position.x, from.z) >= -1.75) this.position.z = from.z
            else { this.position.x = from.x; this.position.z = from.z }
        }

        // no se entra en el mar, salvo por el muelle
        const jetty = Math.abs(this.position.x - JETTY.x) < JETTY.hw - 0.2 && this.position.z > coastZ(JETTY.x) - 4
        const edge = jetty ? coastZ(JETTY.x) - 4 + JETTY.length : coastZ(this.position.x) - 0.6
        if(this.position.z > edge) this.position.z = edge
        // en el monte solo se anda por la senda y la cumbre: fuera de ellas se resbala de vuelta
        if(!walkable(this.position.x, this.position.z))
        {
            const near = nearestPath(this.position.x, this.position.z), d = peakDistance(this.position.x, this.position.z)
            const to = near && near.off < 5 ? THREE.MathUtils.clamp(d, near.r - PATH_HALF, near.r + PATH_HALF) : PEAK.radius - 2
            this.position.x = PEAK.x + (this.position.x - PEAK.x) * to / d
            this.position.z = PEAK.z + (this.position.z - PEAK.z) * to / d
        }

        // suelo: el llano, las tablas del muelle o la ladera (cuesta abajo, los pies no se despegan)
        let floor = jetty ? 0.34 : this.groundAt(this.position.x, this.position.z)
        if(!jetty) floor += this.snow?.footing(this.position.x, this.position.z, this.position.y) ?? 0
        // un escalón más alto que la rodilla no se sube andando: hay que saltar
        if(!jetty && floor - this.position.y > 0.48 && this.groundAt(from.x, from.z) <= this.position.y + 0.1)
        {
            this.position.x = from.x; this.position.z = from.z; floor = this.groundAt(from.x, from.z)
        }
        const above = this.position.y - floor
        if(above <= 0 || (this.grounded && this.velocity.y <= 0 && above < 0.8))
        {
            this.position.y = floor
            this.velocity.y = Math.max(0, this.velocity.y)
            this.grounded = true
        }
        else if(above > 0.05) this.grounded = false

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
            wade: snow && this.grounded ? snow.at(this.position.x, this.position.z, this.position.y) * (1 - snow.trodden(this.position.x, this.position.z) * 0.5) : 0,
            brace: mag > 0 || push.x || push.z ? push.x * Math.sin(this.heading) + push.z * Math.cos(this.heading) : 0,
        })
    }
}
