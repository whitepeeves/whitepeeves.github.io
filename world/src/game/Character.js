import * as THREE from 'three/webgpu'

const damp = (current, target, lambda, dt) => THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt))

// Personaje modelado en Blender (blender/build_hero.py): malla con esqueleto. La animación es procedural
// sobre los huesos: quieto (respira), caminar, correr, salto e inclinación al girar.
export class Character
{
    constructor(model)
    {
        this.group = new THREE.Group()
        this.phase = 0
        this.lean = 0
        this.blend = { walk: 0, run: 0, air: 0 }

        this.body = new THREE.Group()
        this.body.add(model)
        this.group.add(this.body)
        model.traverse(o =>
        {
            if(!o.isMesh) return
            o.castShadow = true
            o.receiveShadow = true
            o.frustumCulled = false
        })

        const bone = name =>
        {
            const b = model.getObjectByName(name)
            if(!b) throw new Error(`Al personaje le falta el hueso ${name}`)
            return b
        }
        this.hips = bone('hips')
        this.torso = bone('torso')
        this.head = bone('head')
        this.baseY = this.hips.position.y
        this.armL = { shoulder: bone('shL'), elbow: bone('elL') }
        this.armR = { shoulder: bone('shR'), elbow: bone('elR') }
        this.legL = { hip: bone('hipL'), knee: bone('knL'), foot: bone('ftL') }
        this.legR = { hip: bone('hipR'), knee: bone('knR'), foot: bone('ftR') }
    }

    // state: { speed, grounded, vy, turnRate }
    update(dt, state)
    {
        const walkT = THREE.MathUtils.clamp(state.speed / 3.4, 0, 1)
        const runT = THREE.MathUtils.clamp((state.speed - 3.4) / 3.2, 0, 1)
        this.blend.walk = damp(this.blend.walk, walkT, 14, dt)
        this.blend.run = damp(this.blend.run, runT, 10, dt)
        this.blend.air = damp(this.blend.air, state.grounded ? 0 : 1, 16, dt)
        const { walk, run, air } = this.blend
        const ground = 1 - air
        const mix = THREE.MathUtils.lerp
        const now = performance.now()

        this.phase += dt * (state.speed * 1.55 + 0.001)
        const p = this.phase
        const s = Math.sin(p)
        const stride = mix(0.45, 0.85, run) * walk * ground

        const leg = (offset) => ({
            swing: -Math.sin(p + offset) * stride,
            knee: Math.max(0, Math.cos(p + offset)) * mix(0.75, 1.6, run) * walk * ground,
        })
        for(const [limb, offset, airHip, airKnee] of [[this.legL, 0, -0.65, 1.1], [this.legR, Math.PI, 0.25, 0.35]])
        {
            const l = leg(offset)
            limb.hip.rotation.x = mix(l.swing, airHip, air)
            limb.knee.rotation.x = mix(l.knee, airKnee, air)
            limb.foot.rotation.x = mix(-(l.swing + l.knee) * 0.4, 0.2, air)
        }

        const idle = Math.sin(now * 0.0011) * 0.02
        const armSwing = stride * 0.85
        const bend = mix(0.3, 1.45, run)
        const airArm = state.vy > 0 ? -1.9 : -1.1
        this.armL.shoulder.rotation.x = mix(s * armSwing + idle, airArm, air)
        this.armR.shoulder.rotation.x = mix(-s * armSwing - idle, airArm, air)
        this.armL.shoulder.rotation.z = mix(-0.04, -0.55, air)
        this.armR.shoulder.rotation.z = mix(0.04, 0.55, air)
        this.armL.elbow.rotation.x = mix(-0.12 - bend * (0.3 + Math.max(0, -s) * 0.7) * walk, -0.6, air)
        this.armR.elbow.rotation.x = mix(-0.12 - bend * (0.3 + Math.max(0, s) * 0.7) * walk, -0.6, air)

        const bob = Math.abs(Math.cos(p)) * 0.045 * walk * ground * (1 + run * 0.7)
        const breath = Math.sin(now * 0.0022) * 0.005 * (1 - walk)
        this.hips.position.y = this.baseY - 0.03 * walk * ground + bob + breath
        this.hips.rotation.y = s * 0.09 * walk * ground
        this.torso.rotation.y = -s * 0.17 * walk * ground
        this.torso.rotation.x = 0.05 * walk + 0.2 * run - 0.08 * air
        this.head.rotation.x = -0.04 * walk - 0.14 * run + Math.sin(now * 0.0013) * 0.025 * (1 - walk)
        this.head.rotation.y = Math.sin(now * 0.0007) * 0.22 * (1 - walk) * ground

        const targetLean = THREE.MathUtils.clamp(-state.turnRate * 0.07, -0.25, 0.25) * Math.min(1, walk * 1.6)
        this.lean = damp(this.lean, targetLean, 8, dt)
        this.body.rotation.z = this.lean
    }
}
