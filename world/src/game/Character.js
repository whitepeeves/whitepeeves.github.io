import * as THREE from 'three/webgpu'

const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))

// Personaje estilizado hecho con piezas articuladas. Animación procedural: quieto (respira),
// caminar, correr (inclinación y zancada más larga), salto y giro (se inclina hacia el lado del giro).
export class Character
{
    constructor()
    {
        this.group = new THREE.Group()
        this.phase = 0
        this.lean = 0
        this.blend = { walk: 0, run: 0, air: 0 }

        const mat = (color, roughness = 0.75) => new THREE.MeshStandardNodeMaterial({ color, roughness })
        const hoodie = mat('#ef6a3a', 0.85)
        const hoodieDark = mat('#c9502a', 0.85)
        const pants = mat('#2c3550', 0.9)
        const skin = mat('#e2b08a', 0.7)
        const hair = mat('#2a1d17', 0.6)
        const shoe = mat('#f1f1ec', 0.6)
        const sole = mat('#3a3a3a', 0.9)
        const dark = mat('#1a1a1a', 0.4)
        const strap = mat('#232a3a', 0.8)
        const bag = mat('#3b6b8a', 0.85)

        const cast = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; return mesh }
        const capsule = (r, l, m) => cast(new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 6, 14), m))

        // body se inclina entero; hips es el pivote del tronco
        this.body = new THREE.Group()
        this.group.add(this.body)
        this.hips = new THREE.Group()
        this.hips.position.y = 0.93
        this.body.add(this.hips)

        const pelvis = capsule(0.155, 0.1, pants)
        pelvis.rotation.z = Math.PI / 2
        pelvis.scale.set(1, 1, 0.9)
        this.hips.add(pelvis)

        // tronco
        this.torso = new THREE.Group()
        this.torso.position.y = 0.06
        this.hips.add(this.torso)
        const chest = capsule(0.185, 0.3, hoodie)
        chest.position.y = 0.27
        chest.scale.set(1.08, 1, 0.78)
        this.torso.add(chest)
        const hem = capsule(0.19, 0.04, hoodieDark)
        hem.rotation.z = Math.PI / 2
        hem.position.y = 0.04
        hem.scale.set(1, 1, 0.8)
        this.torso.add(hem)
        const pocket = cast(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.02), hoodieDark))
        pocket.position.set(0, 0.14, 0.14)
        this.torso.add(pocket)

        // mochila
        const pack = cast(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), bag))
        pack.position.set(0, 0.3, -0.19)
        this.torso.add(pack)
        for(const sx of [-1, 1])
        {
            const s = cast(new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.03), strap))
            s.position.set(sx * 0.1, 0.34, 0.13)
            this.torso.add(s)
        }

        // cuello + cabeza
        this.neck = new THREE.Group()
        this.neck.position.y = 0.55
        this.torso.add(this.neck)
        const collar = cast(new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.045, 8, 18), hoodieDark))
        collar.rotation.x = Math.PI / 2
        collar.position.y = -0.03
        this.neck.add(collar)
        const neckMesh = capsule(0.055, 0.04, skin)
        neckMesh.position.y = 0.02
        this.neck.add(neckMesh)

        this.head = new THREE.Group()
        this.head.position.y = 0.17
        this.neck.add(this.head)
        const skull = cast(new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 18), skin))
        skull.scale.set(0.95, 1.08, 1)
        this.head.add(skull)
        const hairTop = cast(new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hair))
        hairTop.position.set(0, 0.02, -0.012)
        hairTop.scale.set(0.98, 1.1, 1.03)
        hairTop.rotation.x = -0.18
        this.head.add(hairTop)
        const fringe = cast(new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), hair))
        fringe.position.set(0.04, 0.1, 0.085)
        fringe.scale.set(1.6, 0.7, 0.8)
        this.head.add(fringe)
        for(const sx of [-1, 1])
        {
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 8), dark)
            eye.position.set(sx * 0.05, 0.015, 0.128)
            eye.scale.set(1, 1.3, 0.6)
            this.head.add(eye)
            const ear = cast(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skin))
            ear.position.set(sx * 0.13, -0.005, 0)
            ear.scale.set(0.5, 1, 0.8)
            this.head.add(ear)
        }
        const nose = cast(new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), skin))
        nose.position.set(0, -0.015, 0.138)
        this.head.add(nose)

        // brazos
        const makeArm = (side) =>
        {
            const shoulder = new THREE.Group()
            shoulder.position.set(side * 0.235, 0.45, 0)
            this.torso.add(shoulder)
            const upper = capsule(0.062, 0.2, hoodie)
            upper.position.y = -0.15
            shoulder.add(upper)
            const elbow = new THREE.Group()
            elbow.position.y = -0.3
            shoulder.add(elbow)
            const fore = capsule(0.055, 0.18, hoodie)
            fore.position.y = -0.13
            elbow.add(fore)
            const cuff = capsule(0.058, 0.01, hoodieDark)
            cuff.position.y = -0.245
            cuff.rotation.z = Math.PI / 2
            elbow.add(cuff)
            const hand = cast(new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), skin))
            hand.position.y = -0.29
            elbow.add(hand)
            return { shoulder, elbow }
        }
        this.armL = makeArm(-1)
        this.armR = makeArm(1)

        // piernas
        const makeLeg = (side) =>
        {
            const hip = new THREE.Group()
            hip.position.set(side * 0.095, -0.03, 0)
            this.hips.add(hip)
            const upper = capsule(0.085, 0.27, pants)
            upper.position.y = -0.23
            hip.add(upper)
            const knee = new THREE.Group()
            knee.position.y = -0.44
            hip.add(knee)
            const lower = capsule(0.07, 0.26, pants)
            lower.position.y = -0.2
            knee.add(lower)
            const foot = new THREE.Group()
            foot.position.y = -0.42
            knee.add(foot)
            const shoeMesh = capsule(0.07, 0.1, shoe)
            shoeMesh.rotation.x = Math.PI / 2
            shoeMesh.position.set(0, 0.0, 0.07)
            shoeMesh.scale.set(1.1, 1, 0.8)
            foot.add(shoeMesh)
            const soleMesh = cast(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.27), sole))
            soleMesh.position.set(0, -0.045, 0.065)
            foot.add(soleMesh)
            return { hip, knee, foot }
        }
        this.legL = makeLeg(-1)
        this.legR = makeLeg(1)

        // Sombra de contacto suave (además de la sombra dinámica)
        this.group.traverse(o => { if(o.isMesh) o.frustumCulled = true })
    }

    // state: { speed, grounded, vy, turnRate, run }
    update(dt, state)
    {
        const walkT = THREE.MathUtils.clamp(state.speed / 3.4, 0, 1)
        const runT = THREE.MathUtils.clamp((state.speed - 3.4) / 3.2, 0, 1)
        const airT = state.grounded ? 0 : 1

        this.blend.walk = damp(this.blend.walk, walkT, 14, dt)
        this.blend.run = damp(this.blend.run, runT, 10, dt)
        this.blend.air = damp(this.blend.air, airT, 16, dt)
        const { walk, run, air } = this.blend
        const ground = 1 - air

        // frecuencia de zancada ligada a la velocidad real
        this.phase += dt * (state.speed * 1.55 + 0.001)
        const p = this.phase
        const s = Math.sin(p), c = Math.cos(p)
        const stride = THREE.MathUtils.lerp(0.5, 0.95, run) * walk * ground

        // piernas: balanceo y flexión de rodilla (la rodilla se dobla cuando la pierna sube)
        const legSwing = (sin, phaseOffset) =>
        {
            const v = Math.sin(p + phaseOffset)
            return { swing: v * stride, knee: Math.max(0, Math.cos(p + phaseOffset)) * THREE.MathUtils.lerp(0.5, 1.5, run) * walk * ground }
        }
        const l = legSwing(s, 0), r = legSwing(s, Math.PI)
        const idleSway = Math.sin(performance.now() * 0.0011) * 0.015

        const lerpAngle = (a, b, t) => a + (b - a) * t
        this.legL.hip.rotation.x = lerpAngle(l.swing, 0.55, air)
        this.legR.hip.rotation.x = lerpAngle(r.swing, -0.35, air)
        this.legL.knee.rotation.x = lerpAngle(l.knee, 0.9, air)
        this.legR.knee.rotation.x = lerpAngle(r.knee, 0.25, air)
        this.legL.foot.rotation.x = lerpAngle(-l.swing * 0.35, 0.2, air)
        this.legR.foot.rotation.x = lerpAngle(-r.swing * 0.35, 0.2, air)

        // brazos opuestos a las piernas, más flexionados al correr; levantados en el aire
        const armSwing = stride * 0.95
        const elbowBend = THREE.MathUtils.lerp(0.18, 1.35, run)
        const armLx = -Math.sin(p) * armSwing, armRx = Math.sin(p) * armSwing
        const airArm = state.vy > 0 ? -2.3 : -1.5
        this.armL.shoulder.rotation.x = lerpAngle(armLx + idleSway, airArm, air)
        this.armR.shoulder.rotation.x = lerpAngle(armRx - idleSway, airArm, air)
        this.armL.shoulder.rotation.z = lerpAngle(0.05, 0.45, air)
        this.armR.shoulder.rotation.z = lerpAngle(-0.05, -0.45, air)
        this.armL.elbow.rotation.x = lerpAngle(-elbowBend * (0.25 + Math.max(0, -Math.sin(p)) * 0.75) * walk, -0.5, air)
        this.armR.elbow.rotation.x = lerpAngle(-elbowBend * (0.25 + Math.max(0, Math.sin(p)) * 0.75) * walk, -0.5, air)

        // tronco: rebote al pisar, giro de cintura, inclinación hacia delante al correr, respiración en reposo
        const bob = Math.abs(c) * 0.045 * walk * ground * (1 + run * 0.7)
        const breath = Math.sin(performance.now() * 0.0022) * 0.006 * (1 - walk)
        this.hips.position.y = 0.93 - 0.02 * walk * ground + bob + breath
        this.torso.rotation.y = -s * 0.2 * walk * ground
        this.torso.rotation.x = 0.04 * walk + 0.2 * run - 0.1 * air
        this.hips.rotation.y = s * 0.1 * walk * ground

        this.head.rotation.x = -0.05 * walk - 0.12 * run + Math.sin(performance.now() * 0.0013) * 0.02 * (1 - walk)
        this.head.rotation.y = Math.sin(performance.now() * 0.0007) * 0.12 * (1 - walk) * ground
        this.torso.scale.y = 1 + breath * 2

        // inclinación al girar (se apoya hacia dentro de la curva)
        const targetLean = THREE.MathUtils.clamp(-state.turnRate * 0.07, -0.28, 0.28) * Math.min(1, walk * 1.6)
        this.lean = damp(this.lean, targetLean, 8, dt)
        this.body.rotation.z = this.lean
    }
}
