import * as THREE from 'three/webgpu'

const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))
const clamp01 = v => THREE.MathUtils.clamp(v, 0, 1)

// Personaje: avatar de Microsoft Rocketbox (MIT) con animaciones capturadas de personas reales
// (quieto, andar, correr, esprintar). El salto se hace doblando las piernas sobre la animación.
export class Character
{
    constructor({ scene: model, animations })
    {
        this.group = new THREE.Group()
        this.body = new THREE.Group()
        this.body.add(model)
        this.group.add(this.body)
        this.model = model
        this.lean = 0
        this.air = 0
        this.speed = 0
        this.phase = 0

        model.traverse(o =>
        {
            if(!o.isMesh) return
            o.castShadow = true
            o.receiveShadow = true
            o.frustumCulled = false
            const m = o.material
            m.userData.snow = 'body'
            if(m.map) m.map.anisotropy = 8
            if(m.name.includes('opacity')) // pelo y pestañas: recorte por transparencia
            {
                m.transparent = false
                m.depthWrite = true
                m.alphaTest = 0.4
                m.side = THREE.DoubleSide
            }
        })

        this.mixer = new THREE.AnimationMixer(model)
        this.clips = {}
        for(const clip of animations)
        {
            const metersPerSecond = removeTravel(clip)
            const action = this.mixer.clipAction(clip)
            action.play()
            action.setEffectiveWeight(clip.name === 'idle' ? 1 : 0)
            action.timeScale = 0
            this.clips[clip.name] = { action, duration: clip.duration, speed: metersPerSecond }
        }
        for(const name of ['idle', 'walk', 'run', 'sprint'])
            if(!this.clips[name]) throw new Error(`Al personaje le falta la animación ${name}`)

        const bone = name => model.getObjectByName(`Bip01_${name}`)
        this.legs = ['L', 'R'].map(s => ({ thigh: bone(`${s}_Thigh`), calf: bone(`${s}_Calf`), arm: bone(`${s}_UpperArm`) }))
        this.saved = new Map()
    }

    // en primera persona el cuerpo no se dibuja, pero sigue dando sombra
    ghost(on)
    {
        if(this.ghosted === on) return
        this.ghosted = on
        this.model.traverse(o => { if(o.isMesh) { o.material.colorWrite = !on; o.material.depthWrite = !on; o.material.needsUpdate = true } })
    }

    // state: { speed, grounded, vy, turnRate }
    update(dt, state)
    {
        // deshacer los retoques del salto antes de que la animación vuelva a escribir los huesos
        for(const [b, q] of this.saved) b.quaternion.copy(q)

        this.speed = damp(this.speed, state.speed, 12, dt)
        this.air = damp(this.air, state.grounded ? 0 : 1, 14, dt)
        const { idle, walk, run, sprint } = this.clips
        const v = this.speed

        // peso de cada animación según la velocidad
        const w = { idle: 0, walk: 0, run: 0, sprint: 0 }
        if(v < walk.speed) { w.walk = clamp01(v / walk.speed); w.idle = 1 - w.walk }
        else if(v < run.speed) { w.run = (v - walk.speed) / (run.speed - walk.speed); w.walk = 1 - w.run }
        else { w.sprint = clamp01((v - run.speed) / (sprint.speed - run.speed)); w.run = 1 - w.sprint }

        // andar y correr comparten la fase del paso, para que los pies no se crucen al mezclar
        const moving = w.walk + w.run + w.sprint
        if(moving > 0.001)
        {
            const stride = [walk, run, sprint].reduce((sum, c, i) => sum + [w.walk, w.run, w.sprint][i] * c.speed * c.duration, 0) / moving
            this.phase = (this.phase + dt * Math.max(v, walk.speed * 0.8) / stride) % 1
        }
        for(const [name, c] of Object.entries(this.clips))
        {
            c.action.setEffectiveWeight(Math.max(w[name], name === 'idle' && moving < 0.001 ? 1 : 0))
            if(name !== 'idle') c.action.time = this.phase * c.duration
        }
        idle.action.time = (idle.action.time + dt) % idle.duration
        this.mixer.update(0)

        this.saved.clear()
        if(this.air > 0.01) this.jumpPose(state.vy)
        else { this.wade = damp(this.wade ?? 0, state.wade ?? 0, 6, dt); if(this.wade > 0.05 && v > 0.3) this.wadePose() }
        // contra la ventisca, el cuerpo se inclina hacia el viento
        this.brace = damp(this.brace ?? 0, state.brace ?? 0, 3, dt); this.body.rotation.x = -this.brace * 0.2

        const targetLean = THREE.MathUtils.clamp(-state.turnRate * 0.07, -0.2, 0.2) * clamp01(v / 2)
        this.lean = damp(this.lean, targetLean, 8, dt)
        this.body.rotation.z = this.lean
    }

    // con nieve por la rodilla se levanta más la pierna que avanza
    wadePose()
    {
        this.group.updateWorldMatrix(true, true)
        const feet = this.soles ??= ['L', 'R'].map(s => this.model.getObjectByName(`Bip01_${s}_Foot`)), [a, b] = feet.map(f => f.matrixWorld.elements[13])
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion())), k = Math.min(1, this.wade * 2.4)
        this.legs.forEach((leg, i) =>
        {
            const lift = THREE.MathUtils.smoothstep(i ? b - a : a - b, 0.02, 0.2) * k
            if(lift < 0.01) return
            this.bend(leg.thigh, -0.55 * lift, right); this.bend(leg.calf, 0.75 * lift, right)
        })
    }
    bend(b, angle, axis)
    {
        if(!b) return
        this.saved.set(b, b.quaternion.clone())
        const parent = b.parent.getWorldQuaternion(new THREE.Quaternion())
        b.quaternion.premultiply(parent.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)).multiply(parent))
        b.updateWorldMatrix(false, true)
    }

    jumpPose(vy)
    {
        this.group.updateWorldMatrix(true, true)
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.group.getWorldQuaternion(new THREE.Quaternion()))
        const rising = vy > 0 ? 1 : 0.55
        const bend = (b, angle) =>
        {
            if(!b) return
            this.saved.set(b, b.quaternion.clone())
            const parent = b.parent.getWorldQuaternion(new THREE.Quaternion())
            const turn = new THREE.Quaternion().setFromAxisAngle(right, angle * this.air)
            b.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent))
            b.updateWorldMatrix(false, true)
        }
        const [l, r] = this.legs
        bend(l.thigh, -0.85 * rising); bend(l.calf, 1.3 * rising)
        bend(r.thigh, -0.25 * rising); bend(r.calf, 0.8 * rising)
        bend(l.arm, -0.7 * rising); bend(r.arm, -0.7 * rising)
    }
}

// Las animaciones de andar y correr avanzan de verdad: se quita ese avance (lo mueve el juego)
// y se devuelve su velocidad en metros por segundo.
function removeTravel(clip)
{
    const track = clip.tracks.find(t => t.name === 'Bip01.position')
    if(!track) return 0
    const { times, values } = track
    const n = times.length, span = times[n - 1] - times[0]
    const dx = values[(n - 1) * 3] - values[0], dz = values[(n - 1) * 3 + 2] - values[2]
    for(let i = 0; i < n; i++)
    {
        const k = (times[i] - times[0]) / span
        values[i * 3] -= dx * k
        values[i * 3 + 2] -= dz * k
    }
    return Math.hypot(dx, dz) / span
}
