import * as THREE from 'three/webgpu'
import { uniform, materialColor, normalWorld, vec3 } from 'three/tsl'

const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))
const clamp = THREE.MathUtils.clamp, clamp01 = v => clamp(v, 0, 1)
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
const A = V(), B = V(), C = V(), T = V(), ab = V(), ac = V(), at = V(), axis = V(), q1 = Q(), q2 = Q(), q3 = Q()

// Personaje: cuerpo y ropa de Microsoft Rocketbox (MIT) con mochila propia, y animaciones de captura de
// movimiento (Rocketbox y CMU): quieto, andar, correr, esprintar, sentado, saltos, valla, voltereta y escalada.
// Encima de la animación, el cuerpo reacciona al mundo: los pies pisan el terreno de verdad, las manos se apoyan
// en lo que salta o escala, las rodillas amortiguan las caídas y la cabeza mira hacia donde mira la cámara.
export class Character
{
    constructor({ scene: model, animations })
    {
        this.group = new THREE.Group()
        this.body = new THREE.Group()
        this.body.add(model)
        this.group.add(this.body)
        this.model = model
        this.lean = 0; this.pitch = 0; this.speed = 0; this.phase = 0
        this.squat = 0; this.squatV = 0          // muelle de las rodillas
        this.sink = 0; this.feet = [0, 0]        // apoyo de los pies
        this.look = { yaw: 0, pitch: 0 }
        this.tired = 0; this.still = 0; this.nextGesture = 7
        this.layers = new Map()                  // animaciones puestas encima del andar: nombre → { w, time, want, fade }
        this.hands = [0, 0]; this.handAt = [V(), V()]
        this.eye = 1.62
        this.warmth = uniform(0)

        model.traverse(o =>
        {
            if(!o.isMesh) return
            o.castShadow = true
            o.receiveShadow = true
            o.frustumCulled = false
            const m = o.material
            m.userData.snow = 'body'
            // luz cálida de las lámparas cuando está bajo techo de noche
            m.emissiveNode = materialColor.rgb.mul(vec3(1, 0.7, 0.4)).mul(this.warmth).mul(normalWorld.y.mul(0.35).add(0.65))
            // la mochila no trae coordenadas de textura y la nieve las usa para su dibujo
            if(!o.geometry.attributes.uv)
            {
                const p = o.geometry.attributes.position, flat = new Float32Array(p.count * 2)
                for(let i = 0; i < p.count; i++) { flat[i * 2] = p.getX(i) + p.getZ(i); flat[i * 2 + 1] = p.getY(i) }
                o.geometry.setAttribute('uv', new THREE.BufferAttribute(flat, 2))
            }
            for(const map of [m.map, m.normalMap]) if(map) map.anisotropy = 8
            if(m.name.includes('opacity')) // pelo y pestañas: recorte por transparencia
            {
                m.transparent = false
                m.depthWrite = true
                m.alphaTest = 0.4
                m.side = THREE.DoubleSide
            }
            if(m.name === 'avatar_body') { m.roughness = 0.92; m.metalness = 0; m.normalScale?.set(1.25, 1.25) }
            if(m.name === 'avatar_head') { m.roughness = 0.62; m.metalness = 0 }
        })

        this.mixer = new THREE.AnimationMixer(model)
        this.clips = {}
        for(const clip of animations)
        {
            const metersPerSecond = /^(walk|run|sprint)$/.test(clip.name) ? removeTravel(clip) : 0
            const action = this.mixer.clipAction(clip)
            action.play()
            action.setEffectiveWeight(clip.name === 'idle' ? 1 : 0)
            action.timeScale = 0
            this.clips[clip.name] = { action, duration: clip.duration, speed: metersPerSecond }
        }
        for(const name of ['idle', 'walk', 'run', 'sprint'])
            if(!this.clips[name]) throw new Error(`Al personaje le falta la animación ${name}`)

        const bone = name => model.getObjectByName(`Bip01_${name}`)
        this.root = model.getObjectByName('Bip01')
        this.legs = ['L', 'R'].map(s => [bone(`${s}_Thigh`), bone(`${s}_Calf`), bone(`${s}_Foot`)])
        this.arms = ['L', 'R'].map(s => [bone(`${s}_UpperArm`), bone(`${s}_Forearm`), bone(`${s}_Hand`)])
        this.head = bone('Head'); this.neck = bone('Neck'); this.chest = bone('Spine2'); this.spine = bone('Spine1')
        this.touched = [this.root, ...this.legs.flat(), ...this.arms.flat(), this.head, this.neck, this.chest, this.spine]
        this.saved = this.touched.map(b => ({ b, q: Q(), p: V() }))
        this.dirty = false
    }

    // en primera persona el cuerpo no se dibuja, pero sigue dando sombra
    ghost(on)
    {
        if(this.ghosted === on) return
        this.ghosted = on
        this.model.traverse(o => { if(o.isMesh) { o.material.colorWrite = !on; o.material.depthWrite = !on; o.material.needsUpdate = true } })
    }

    // el golpe del aterrizaje: las rodillas ceden y se recuperan
    land(impact) { this.squatV = Math.max(this.squatV, clamp(impact - 1.5, 0, 9) * 0.42) }

    // state: { speed, grounded, turnRate, accel, slope, pose: {name, time, fade} | null, floor(x, z) | null, hands: [{at, w}|null ×2], lookYaw, lookPitch, sitting }
    update(dt, state)
    {
        // deshacer los retoques antes de que la animación vuelva a escribir los huesos
        if(this.dirty) for(const s of this.saved) { s.b.quaternion.copy(s.q); s.b.position.copy(s.p) }

        this.speed = damp(this.speed, state.grounded ? state.speed : Math.min(state.speed, this.speed), 11, dt)
        const { idle, walk, run, sprint } = this.clips, v = this.speed

        // peso de cada animación según la velocidad
        const w = { idle: 0, walk: 0, run: 0, sprint: 0 }
        if(v < walk.speed) { w.walk = clamp01(v / walk.speed); w.idle = 1 - w.walk }
        else if(v < 1.95) w.walk = 1                                   // paso vivo: la misma zancada, más rápida
        else if(v < run.speed) { w.run = THREE.MathUtils.smoothstep(v, 1.95, run.speed); w.walk = 1 - w.run }
        else { w.sprint = clamp01((v - run.speed) / (sprint.speed - run.speed)); w.run = 1 - w.sprint }

        // andar y correr comparten la fase del paso, para que los pies no se crucen al mezclar
        const moving = w.walk + w.run + w.sprint
        if(moving > 0.001)
        {
            const stride = [walk, run, sprint].reduce((sum, c, i) => sum + [w.walk, w.run, w.sprint][i] * c.speed * c.duration, 0) / moving
            // al apurar el paso la zancada también se alarga un poco
            const longer = v > walk.speed && v < 1.95 ? 1 + (v - walk.speed) * 0.22 : 1
            this.phase = (this.phase + dt * Math.max(v, walk.speed * 0.8) / (stride * longer)) % 1
        }
        idle.action.time = (idle.action.time + dt) % idle.duration

        // gestos sueltos cuando lleva un rato parado
        if(v < 0.15 && !state.pose) this.still += dt; else { this.still = 0; this.nextGesture = 6 + Math.random() * 5 }
        let gesture = null
        if(this.still > this.nextGesture)
        {
            const name = this.gesture ??= Math.random() < 0.5 ? 'idle_look' : 'idle_shift', clip = this.clips[name], t = this.still - this.nextGesture
            if(!clip || t > clip.duration - 0.35) { this.still = 0; this.nextGesture = 7 + Math.random() * 9; this.gesture = null }
            else gesture = { name, time: t, fade: 4 }
        }
        else this.gesture = null

        // capas: entra la que toca y salen las demás
        const pose = state.pose ?? gesture
        if(pose && this.clips[pose.name] && !this.layers.has(pose.name)) this.layers.set(pose.name, { w: 0, time: 0, fade: 9 })
        let over = 0
        for(const [name, layer] of this.layers)
        {
            const on = pose?.name === name
            if(on) { layer.time = pose.time; layer.fade = pose.fade ?? 9 }
            layer.w = on ? 1 - (1 - layer.w) * Math.exp(-layer.fade * dt) : layer.w * Math.exp(-(pose?.fade ?? state.fadeOut ?? 9) * dt)
            if(layer.w > 0.995) layer.w = 1
            if(!on && layer.w < 0.01) { this.clips[name].action.setEffectiveWeight(0); this.layers.delete(name) }
            else over += layer.w
        }
        const base = Math.max(0, 1 - over), total = base + over
        for(const name of ['idle', 'walk', 'run', 'sprint'])
        {
            this.clips[name].action.setEffectiveWeight(Math.max(w[name], name === 'idle' && moving < 0.001 ? 1 : 0) * base / total)
            if(name !== 'idle') this.clips[name].action.time = this.phase * this.clips[name].duration
        }
        for(const [name, layer] of this.layers)
        {
            const c = this.clips[name]
            c.action.time = clamp(layer.time, 0, c.duration - 0.001); c.action.setEffectiveWeight(layer.w / total)
        }
        this.mixer.update(0)
        for(const s of this.saved) { s.q.copy(s.b.quaternion); s.p.copy(s.b.position) }
        this.dirty = true

        // inclinación al girar, al arrancar, al frenar y en cuesta
        const free = base / total
        this.lean = damp(this.lean, clamp(-state.turnRate * 0.045 * Math.min(1.6, v / 2.2), -0.24, 0.24), 7, dt)
        this.pitch = damp(this.pitch, clamp((state.accel ?? 0) * 0.016 + (state.slope ?? 0) * 0.32 * clamp01(v), -0.16, 0.24) - (state.brace ?? 0) * 0.2 /* contra la ventisca, el cuerpo se echa hacia el viento */, 6, dt)
        this.body.rotation.z = this.lean * free; this.body.rotation.x = this.pitch * free

        // rodillas: muelle amortiguado
        this.squatV += (-this.squat * 130 - this.squatV * 17) * dt; this.squat = clamp(this.squat + this.squatV * dt, -0.02, 0.42)
        this.react(dt, state, free)
    }

    react(dt, state, free)
    {
        const { group } = this
        group.updateWorldMatrix(true, true)
        // cansancio tras correr: respira hondo un rato
        this.tired = clamp01(this.tired + (this.speed > 4.6 ? dt / 9 : -dt / 12))
        const breath = (this.breath = (this.breath ?? 0) + dt * (1.5 + this.tired * 3.4))
        turnBone(this.chest, right(group), Math.sin(breath) * (0.008 + this.tired * 0.028) + this.squat * 0.55)
        turnBone(this.spine, right(group), this.squat * 0.6)

        // cabeza hacia donde mira la cámara
        const rest = Math.abs(state.lookYaw ?? 0) > 2.2 ? 0 : 1, k = state.lookFree ?? 1
        this.look.yaw = damp(this.look.yaw, clamp(state.lookYaw ?? 0, -1.15, 1.15) * rest * k, 5, dt)
        this.look.pitch = damp(this.look.pitch, clamp(state.lookPitch ?? 0, -0.45, 0.45) * rest * k, 5, dt)
        for(const [b, s] of [[this.chest, 0.14], [this.neck, 0.36], [this.head, 0.44]]) { turnBone(b, UP, this.look.yaw * s); turnBone(b, right(group), this.look.pitch * s) }

        // pies sobre el terreno
        const floor = state.floor
        let low = 0
        if(floor)
        {
            this.legs.forEach((leg, i) =>
            {
                leg[2].getWorldPosition(A)
                let off = clamp(floor(A.x, A.z) - group.position.y, -0.45, 0.45)
                if(state.sitting) off = floor(A.x, A.z) - group.position.y
                this.feet[i] = damp(this.feet[i], off, 16, dt)
                low = Math.min(low, this.feet[i])
            })
        }
        else { this.feet[0] = damp(this.feet[0], 0, 12, dt); this.feet[1] = damp(this.feet[1], 0, 12, dt) }
        this.sink = damp(this.sink, state.sitting ? 0 : low, 14, dt)
        const drop = this.squat - this.sink
        const goals = this.legs.map(leg => leg[2].getWorldPosition(V()))
        // con nieve honda, el pie que avanza se saca más alto
        this.wade = damp(this.wade ?? 0, state.wade ?? 0, 6, dt)
        const pull = [0, 1].map(i => this.wade > 0.05 ? THREE.MathUtils.smoothstep(goals[i].y - goals[1 - i].y, 0.02, 0.18) * Math.min(0.3, this.wade * 0.6) * clamp01(this.speed) * free : 0)
        if(Math.abs(drop) > 0.002) { this.root.position.y -= drop; group.updateWorldMatrix(false, true) }
        this.legs.forEach((leg, i) =>
        {
            const goal = goals[i]; goal.y += this.feet[i] + pull[i]
            if(Math.abs(drop) + Math.abs(this.feet[i]) + pull[i] > 0.003) reach(leg, goal, 1)
        })
        // manos apoyadas
        this.arms.forEach((arm, i) =>
        {
            const want = state.hands?.[i]
            if(want) this.handAt[i].copy(want.at)
            this.hands[i] = damp(this.hands[i], want ? want.w : 0, 16, dt)
            if(this.hands[i] > 0.02) reach(arm, this.handAt[i], this.hands[i])
        })
        this.head.getWorldPosition(A)
        this.eye = damp(this.eye, A.y - group.position.y + 0.12, 14, dt)
    }
}

const R = V()
function right(group) { return R.set(1, 0, 0).applyQuaternion(group.getWorldQuaternion(q3)) }

// gira un hueso alrededor de un eje del mundo
function turnBone(b, around, angle)
{
    if(Math.abs(angle) < 1e-4) return
    b.parent.getWorldQuaternion(q1); q2.setFromAxisAngle(around, angle)
    b.quaternion.premultiply(q1.clone().invert().multiply(q2).multiply(q1))
    b.updateWorldMatrix(false, true)
}

// cinemática inversa de dos huesos: lleva el extremo (pie o mano) a un punto doblando rodilla o codo
function reach([a, b, c], goal, weight)
{
    a.getWorldPosition(A); b.getWorldPosition(B); c.getWorldPosition(C)
    T.lerpVectors(C, goal, weight)
    const end = c.getWorldQuaternion(Q()), lab = A.distanceTo(B), lcb = C.distanceTo(B), lat = clamp(T.distanceTo(A), Math.abs(lab - lcb) + 0.02, lab + lcb - 0.004)
    ac.subVectors(C, A).normalize(); ab.subVectors(B, A).normalize(); at.subVectors(T, A).normalize()
    axis.crossVectors(ac, ab)
    if(axis.lengthSq() < 1e-6) return
    axis.normalize()
    const cb = V().subVectors(C, B).normalize(), a0 = Math.acos(clamp(ac.dot(ab), -1, 1)), b0 = Math.acos(clamp(-ab.dot(cb), -1, 1))
    const a1 = Math.acos(clamp((lab * lab + lat * lat - lcb * lcb) / (2 * lab * lat), -1, 1)), b1 = Math.acos(clamp((lab * lab + lcb * lcb - lat * lat) / (2 * lab * lcb), -1, 1))
    const swing = Math.acos(clamp(ac.dot(at), -1, 1)), around = V().crossVectors(ac, at)
    turnBone(a, axis, a1 - a0); turnBone(b, axis, b1 - b0)
    if(around.lengthSq() > 1e-8) turnBone(a, around.normalize(), swing)
    // el pie (o la mano) conserva su orientación
    c.parent.getWorldQuaternion(q1); c.quaternion.copy(q1.invert().multiply(end)); c.updateWorldMatrix(false, true)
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
