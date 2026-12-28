import * as THREE from 'three/webgpu'
import { Fn, float, materialColor, normalWorld, texture, vec3 } from 'three/tsl'
import { uniform } from '../engine/Still.js'

const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, clamp01 = v => clamp(v, 0, 1)
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
const A = V(), B = V(), C = V(), T = V(), ab = V(), ac = V(), at = V(), axis = V(), q1 = Q(), q2 = Q(), q3 = Q()

// Personaje: cuerpo y ropa de Microsoft Rocketbox (MIT) con mochila propia, y animaciones de captura de
// movimiento (Rocketbox y CMU): quieto, andar, correr, esprintar, sentado, saltos, valla, voltereta y escalada.
// Encima de la animación, el cuerpo reacciona al mundo: los pies pisan el terreno de verdad, las manos se apoyan
// en lo que salta o escala, las rodillas amortiguan las caídas y la cabeza mira hacia donde mira la cámara.
export class Character
{
    // sin suavizado de bordes (calidad baja) el pelo se recorta y punto: a medio tapar dejaba ver el fondo de la página, en puntos azulados
    static suave = true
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
        this.shift = [V(), V()]; this.tilt = [{ x: 0, z: 0 }, { x: 0, z: 0 }]  // pie recogido hacia lo firme, e inclinado como el suelo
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
                m.side = THREE.DoubleSide
                // el borde de cada mechón se deshilacha en vez de cortarse a tijera, y el pelo no refleja el cielo como un plástico
                m.alphaToCoverage = Character.suave; m.alphaTest = Character.suave ? 0.12 : 0.45
                m.roughness = 0.8; m.metalness = 0.9; m.aoNode = float(0.7) // casi metal: así lo que refleja sale del color del pelo y no azul del cielo
                m.colorNode = Fn(() => { const c = materialColor.rgb, strand = c.dot(vec3(0.3, 0.6, 0.1)); return c.mul(vec3(1.22, 1.08, 0.94)).mul(strand.mul(1.6).add(0.9)) })()
                m.opacityNode = texture(m.map).a.mul(1.25).clamp(0, 1)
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
        this.toes = ['L', 'R'].map(s => bone(`${s}_Toe0`))
        this.touched = [this.root, ...this.legs.flat(), ...this.arms.flat(), this.head, this.neck, this.chest, this.spine]
        this.saved = this.touched.map(b => ({ b, q: Q(), p: V() }))
        this.dirty = false
        // el pie plano, tal como lo apoya estando quieto: de ahí parte cuando lo coloca el juego
        this.mixer.update(0); this.group.updateWorldMatrix(true, true)
        this.flat = this.legs.map(leg => leg[2].getWorldQuaternion(Q()).premultiply(this.group.getWorldQuaternion(Q()).invert()))
        this.ankle = this.legs.reduce((s, leg) => s + leg[2].getWorldPosition(A).y - this.group.position.y, 0) / 2
        this.stature = this.root.getWorldPosition(A).y - this.group.position.y // altura de la cadera de pie
        // la cara: párpados que giran alrededor del ojo, ojos que miran y mandíbula
        const head = this.head, back = head.getWorldQuaternion(Q()).invert(), hinge = V().set(1, 0, 0).applyQuaternion(this.group.getWorldQuaternion(Q())).applyQuaternion(back).normalize(), plumb = V().set(0, 1, 0).applyQuaternion(back).normalize()
        const part = (name, pivot) => { const b = bone(name); return b && b.parent === head ? { b, p: b.position.clone(), q: b.quaternion.clone(), c: (pivot ? bone(pivot) ?? b : b).position.clone() } : null }
        this.face = { hinge, plumb, lids: ['L', 'R'].map(s => part(`${s}EyeBlinkTop`, `${s}Eye`)), lower: ['L', 'R'].map(s => part(`${s}EyeBlinkBottom`, `${s}Eye`)), eyes: ['L', 'R'].map(s => part(`${s}Eye`)), brows: ['LInnerEyebrow', 'RInnerEyebrow', 'MMiddleEyebrow'].map(n => part(n)), jaw: part('MJaw'), next: 2, t: 1, yaw: 0, pitch: 0, dart: [0, 0], wait: 1 }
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

    // state: { speed, grounded, turnRate, accel, slope, pose: {name, time, fade} | null, floor(x, z) | null, hands: [{at, w}|null ×2], lookYaw, lookPitch, sitting,
    //   legs: [{ at: suela, w, out: cuánto abre la rodilla, pitch }|null ×2], hip: { y, w } altura de la cadera, bow y bank: inclinación del tronco, wall(lado, y): distancia a la pared }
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
        if(v < 0.15 && !state.pose && !state.hands) this.still += dt; else { this.still = 0; this.nextGesture = 6 + Math.random() * 5 }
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
        this.body.rotation.z = this.lean * free * (1 - (state.lie ?? 0)); this.body.rotation.x = this.pitch * free * (1 - (state.lie ?? 0)) - (state.lie ?? 0) * Math.PI / 2

        // nadando el cuerpo se tiende boca abajo girando por la cadera, que queda casi a flote
        const w1 = this.afloat = damp(this.afloat ?? 0, state.swim ? 1 : 0, 7, dt), tip = lerp(0.12, 1.06, state.swim ? (this.prone = state.swim.prone) : this.prone ?? 0) * w1
        this.body.rotation.x += tip; this.body.position.set(0, w1 > 0.002 ? w1 * (this.prone ?? 0) * 0.62 : 0, w1 > 0.002 ? -0.9 * Math.sin(tip) : 0)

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

        this.express(dt, state)
        if(this.afloat > 0.02) { const up = -(this.prone ?? 0) * this.afloat; turnBone(this.chest, right(group), up * 0.12); turnBone(this.neck, right(group), up * 0.42); turnBone(this.head, right(group), up * 0.4) } // la cara, fuera del agua

        // el tronco se echa sobre la mano que apoya
        this.bow = damp(this.bow ?? 0, state.bow ?? 0, 13, dt); this.bank = damp(this.bank ?? 0, state.bank ?? 0, 13, dt)
        if(this.bow || this.bank) { const f = ahead(group).clone(); for(const [b, s] of [[this.spine, 0.6], [this.chest, 0.4]]) { turnBone(b, right(group), this.bow * s); turnBone(b, f, this.bank * s) } turnBone(this.head, right(group), -this.bow * 0.55) }

        this.stoop = damp(this.stoop ?? 0, state.faena && !state.legs && !state.sitting && !state.swim ? 1 : 0, 9, dt); if(this.stoop > 0.01) this.agacha(this.stoop, state, dt)
        if(state.legs || state.hip) this.plant(dt, state)
        else this.stand(dt, state, free)
        if(state.wall) this.cling(state.wall, state.cling ?? 1)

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

    // la cara vive: parpadea, los ojos se adelantan a la cabeza y saltan de un punto a otro, y la boca se abre al recuperar el aliento
    express(dt, state)
    {
        const f = this.face, set = (o, pitch, yaw = 0, lift = 0) => { if(!o) return; q1.setFromAxisAngle(f.hinge, pitch); if(yaw) q1.premultiply(q2.setFromAxisAngle(f.plumb, yaw)); o.b.position.copy(o.p).sub(o.c).applyQuaternion(q1).add(o.c).addScaledVector(f.plumb, lift); o.b.quaternion.copy(o.q).premultiply(q1) }
        f.t += dt; if((f.next -= dt) < 0) { f.t = 0; f.next = Math.random() < 0.16 ? 0.28 : 1.8 + Math.random() * 4.2 } // de vez en cuando, dos seguidos
        if((f.wait -= dt) < 0) { f.wait = 0.5 + Math.random() * 2.4; f.dart = [(Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.09]; if(Math.random() < 0.2) f.next = Math.min(f.next, 0.05) }
        const near = Math.abs(state.lookYaw ?? 0) > 2.2 ? 0 : 1, k = state.lookFree ?? 1
        f.yaw = damp(f.yaw, clamp(((state.lookYaw ?? 0) * near * k - this.look.yaw) * 0.8 + f.dart[0], -0.42, 0.42), 26, dt); f.pitch = damp(f.pitch, clamp(((state.lookPitch ?? 0) * near * k - this.look.pitch) * 0.8 + f.dart[1], -0.2, 0.24), 26, dt)
        // cierra en 70 ms y abre en 130
        const shut = f.t < 0.07 ? f.t / 0.07 : f.t < 0.2 ? 1 - (f.t - 0.07) / 0.13 : 0, effort = clamp01(this.tired * 0.6 + (state.brace ?? 0)), squint = 0.07 + effort * 0.12
        for(const o of f.eyes) set(o, f.pitch, f.yaw)
        for(const o of f.lids) set(o, lerp(squint + f.pitch * 0.45, 0.78, shut)); for(const o of f.lower) set(o, -shut * 0.06 - effort * 0.05)
        for(const o of f.brows) set(o, 0, 0, (-effort * 0.003 + shut * -0.0008) * (this.unit ??= 1 / this.head.getWorldScale(A).y))
        set(f.jaw, this.tired * (0.05 + Math.sin(this.breath ?? 0) * 0.03))
    }

    // Las capturas de cavar, plantar o clavar doblan la espalda con las piernas tiesas y flotan un poco. Aquí las caderas bajan y las rodillas
    // se doblan cuanto más se inclina el tronco, con las suelas en el suelo y los hombros y los brazos casi donde estaban.
    agacha(w, state, dt)
    {
        const { group } = this, front = ahead(group).clone(), side = right(group).clone(), hip = this.root.getWorldPosition(V()), top = this.neck.getWorldPosition(V()).sub(hip), z = top.dot(front), y = top.y, r = Math.hypot(y, z)
        const feet = this.legs.map(l => ({ at: l[2].getWorldPosition(V()), q: l[2].getWorldQuaternion(Q()), knee: l[1].getWorldPosition(V()), hip: l[0].getWorldPosition(V()) })), keep = [this.head, ...this.arms.map(a => a[0])].map(b => [b, b.getWorldQuaternion(Q())])
        const straight = Math.min(...feet.map(f => f.at.distanceTo(f.hip) / (f.at.distanceTo(f.knee) + f.knee.distanceTo(f.hip)))), low = Math.min(...feet.map(f => f.at.y)) - this.ankle - group.position.y
        this.hang = damp(this.hang ?? 0, clamp(low, -0.05, 0.16), 14, dt); const gap = this.hang * w, drop = z > 0 ? clamp(0.46 * (r - y - 0.035), 0, 0.2) * THREE.MathUtils.smoothstep(straight, 0.8, 0.95) * w : 0
        const back = drop > 0.003 ? Math.acos(Math.min(1, (y + drop) / r)) - Math.atan2(z, y) : 0
        this.root.position.y -= drop + gap; group.updateWorldMatrix(false, true)
        if(back) { turnBone(this.root, side, back); for(const [b, q] of keep) { b.parent.getWorldQuaternion(q1); b.quaternion.copy(q1.invert().multiply(q)); b.updateWorldMatrix(false, true) } }
        this.legs.forEach((leg, i) => { const f = feet[i]; f.at.y -= gap; const out = f.knee.clone().sub(f.at).dot(side) * 1.2 + (i ? -0.14 : 0.14); reach(leg, f.at, 1, front.clone().addScaledVector(side, out), f.q) })
    }

    // cadera y pies en el sitio que dice el juego: pasar una valla, subirse a algo, auparse
    plant(dt, state)
    {
        const { group } = this, hip = state.hip
        if(hip)
        {
            const lift = (hip.y - this.squat * 0.5 - this.root.getWorldPosition(A).y) * hip.w
            this.root.position.y += lift; group.updateWorldMatrix(false, true)
        }
        const side = right(group).clone(), front = ahead(group).clone(), turn = group.getWorldQuaternion(Q())
        this.legs.forEach((leg, i) =>
        {
            const want = state.legs?.[i]; if(!want || want.w < 0.01) return
            const out = i ? -1 : 1, goal = V().copy(want.at); goal.y += this.ankle
            const pole = want.pole ? V().set(want.pole.x, want.pole.y, want.pole.z) : front.clone().multiplyScalar(1 - (want.out ?? 0) * 0.65).addScaledVector(side, out * (0.12 + (want.out ?? 0))).addScaledVector(UP, 0.35)
            const pitch = want.pitch ?? 0, flat = turn.clone().multiply(this.flat[i]); q2.setFromAxisAngle(side, -pitch); flat.premultiply(q2)
            // de puntillas, el talón sube para que la punta siga en su sitio
            if(pitch < 0) goal.y += Math.sin(-pitch) * 0.13
            reach(leg, goal, want.w, pole, flat)
        })
        // al soltar, los pies vuelven a buscar el suelo desde cero
        this.feet[0] = this.feet[1] = this.sink = 0; for(const i of [0, 1]) { this.shift[i].set(0, 0, 0); this.tilt[i].x = this.tilt[i].z = 0 }
    }

    // manos y botas pegadas a la pared que se trepa
    cling(wall, w)
    {
        const { group } = this, side = right(group).clone(), front = ahead(group).clone(), o = group.position
        const press = (limb, gap) =>
        {
            limb[2].getWorldPosition(A); const p = A.clone(), lx = (p.x - o.x) * side.x + (p.z - o.z) * side.z, lz = (p.x - o.x) * front.x + (p.z - o.z) * front.z, d = wall(lx, p.y)
            if(d === null) return
            const move = clamp(d - gap - lz, -0.35, 0.35); reach(limb, p.addScaledVector(front, move), w * 0.95)
        }
        this.legs.forEach(l => press(l, 0.15)); this.arms.forEach(a => press(a, 0.07))
    }

    // pies sobre el terreno
    stand(dt, state, free)
    {
        const { group } = this, floor = state.floor, here = group.position, calm = this.speed < 0.7
        const side = right(group).clone(), front = ahead(group).clone()
        let low = 0
        if(floor)
        {
            this.legs.forEach((leg, i) =>
            {
                leg[2].getWorldPosition(A)
                let off = floor(A.x, A.z) - here.y, mx = 0, mz = 0, tx = 0, tz = 0
                if(!state.sitting)
                {
                    if(off < -0.34)
                    {
                        // debajo no hay nada: parado, el pie se recoge hacia lo firme; andando, pasa por el aire
                        let found = false
                        if(calm) for(let t = 0.2; t < 1.7 && !found; t += 0.15)
                        {
                            const x = A.x + (here.x - A.x) * t, z = A.z + (here.z - A.z) * t, y = floor(x, z) - here.y
                            if(y > -0.3) { found = true; off = y; mx = x - A.x; mz = z - A.z }
                        }
                        if(!found) off = 0
                    }
                    // el pie que avanza ve venir el escalón y se levanta antes de darle
                    const up = A.y - here.y - this.ankle
                    if(!calm && up > 0.025) { const f = 0.13 + this.speed * 0.07, next = floor(A.x + front.x * f, A.z + front.z * f) - here.y; if(next > off + 0.05) off = next }
                    off = clamp(off, -0.34, 0.5)
                    // inclinación del suelo bajo la suela, solo cuando el pie está abajo
                    const down = 1 - THREE.MathUtils.smoothstep(A.y - here.y - this.ankle, 0.03, 0.16)
                    if(down > 0)
                    {
                        const x = A.x + mx, z = A.z + mz, h = (f, s) => floor(x + front.x * f + side.x * s, z + front.z * f + side.z * s), rise = h(0.15, 0) - h(-0.05, 0), roll = h(0.06, 0.05) - h(0.06, -0.05)
                        if(Math.abs(rise) < 0.2) tx = Math.atan2(rise, 0.2) * down
                        if(Math.abs(roll) < 0.1) tz = Math.atan2(roll, 0.1) * down * 0.7
                        // en cuesta arriba, la punta no se clava
                        if(rise > 0 && rise < 0.2) off += rise * 0.35 * down
                    }
                }
                const s = this.shift[i], k = this.tilt[i]
                s.x = damp(s.x, mx, 12, dt); s.z = damp(s.z, mz, 12, dt); k.x = damp(k.x, clamp(tx, -0.6, 0.6), 18, dt); k.z = damp(k.z, clamp(tz, -0.4, 0.4), 18, dt)
                this.feet[i] = damp(this.feet[i], off, off > this.feet[i] ? 26 : 16, dt)
                low = Math.min(low, this.feet[i])
            })
        }
        else for(const i of [0, 1]) { this.feet[i] = damp(this.feet[i], 0, 12, dt); this.shift[i].multiplyScalar(Math.exp(-12 * dt)); this.tilt[i].x *= Math.exp(-12 * dt); this.tilt[i].z *= Math.exp(-12 * dt) }
        this.sink = damp(this.sink, state.sitting ? 0 : low, 14, dt)
        const drop = this.squat - this.sink
        const goals = this.legs.map(leg => leg[2].getWorldPosition(V()))
        // con nieve honda, el pie que avanza se saca más alto
        this.wade = damp(this.wade ?? 0, state.wade ?? 0, 6, dt)
        const pull = [0, 1].map(i => this.wade > 0.05 ? THREE.MathUtils.smoothstep(goals[i].y - goals[1 - i].y, 0.02, 0.18) * Math.min(0.3, this.wade * 0.6) * clamp01(this.speed) * free : 0)
        if(Math.abs(drop) > 0.002) { this.root.position.y -= drop; group.updateWorldMatrix(false, true) }
        this.legs.forEach((leg, i) =>
        {
            const goal = goals[i].add(this.shift[i]), k = this.tilt[i]; goal.y += this.feet[i] + pull[i]
            if(Math.abs(drop) + Math.abs(this.feet[i]) + pull[i] + this.shift[i].lengthSq() > 0.003) reach(leg, goal, 1)
            if(Math.abs(k.x) + Math.abs(k.z) > 0.01) { turnBone(leg[2], side, -k.x); turnBone(leg[2], front, k.z) }
        })
    }
}

const R = V()
const N = V()
function ahead(group) { return N.set(0, 0, 1).applyQuaternion(group.getWorldQuaternion(q3)) }
function right(group) { return R.set(1, 0, 0).applyQuaternion(group.getWorldQuaternion(q3)) }

// gira un hueso alrededor de un eje del mundo
function turnBone(b, around, angle)
{
    if(Math.abs(angle) < 1e-4) return
    b.parent.getWorldQuaternion(q1); q2.setFromAxisAngle(around, angle)
    b.quaternion.premultiply(q1.clone().invert().multiply(q2).multiply(q1))
    b.updateWorldMatrix(false, true)
}

// gira un hueso con un giro dado en el mundo
function spin(b, turn)
{
    b.parent.getWorldQuaternion(q1); b.quaternion.premultiply(q1.clone().invert().multiply(turn).multiply(q1)); b.updateWorldMatrix(false, true)
}

// cinemática inversa de dos huesos: lleva el extremo (pie o mano) a un punto doblando rodilla o codo.
// pole: hacia dónde apunta la rodilla (si no, sigue doblando como en la animación); aim: orientación final del extremo.
function reach([a, b, c], goal, weight, pole = null, aim = null)
{
    a.getWorldPosition(A); b.getWorldPosition(B); c.getWorldPosition(C)
    T.lerpVectors(C, goal, weight)
    const end = c.getWorldQuaternion(Q()), lab = A.distanceTo(B), lcb = C.distanceTo(B), lat = clamp(T.distanceTo(A), Math.max(Math.abs(lab - lcb) + 0.02, 0.24), lab + lcb - 0.004)
    at.subVectors(T, A).normalize()
    // rodilla de ahora: su desvío respecto a la recta cadera-pie
    ac.subVectors(C, A).normalize(); ab.subVectors(B, A)
    axis.copy(ab).addScaledVector(ac, -ab.dot(ac))
    if(axis.lengthSq() < 1e-8 && !pole) return
    if(axis.lengthSq() > 1e-8) axis.normalize()
    // se lleva con el giro de la pierna y, si hay dirección pedida, se mezcla con ella
    q2.setFromUnitVectors(ac, at); axis.applyQuaternion(q2)
    if(pole) axis.lerp(ab.copy(pole).normalize(), weight)
    axis.addScaledVector(at, -axis.dot(at)); if(axis.lengthSq() < 1e-8) return; axis.normalize()
    const cos = clamp((lab * lab + lat * lat - lcb * lcb) / (2 * lab * lat), -1, 1), sin = Math.sqrt(1 - cos * cos)
    const knee = V().copy(A).addScaledVector(at, lab * cos).addScaledVector(axis, lab * sin), foot = V().copy(A).addScaledVector(at, lat)
    spin(a, Q().setFromUnitVectors(ab.subVectors(B, A).normalize(), ac.subVectors(knee, A).normalize()))
    b.getWorldPosition(B); c.getWorldPosition(C)
    spin(b, Q().setFromUnitVectors(ab.subVectors(C, B).normalize(), ac.subVectors(foot, B).normalize()))
    // el pie (o la mano) conserva su orientación, o toma la pedida
    if(aim) end.slerp(aim, weight)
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
