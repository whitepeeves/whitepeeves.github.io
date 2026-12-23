import * as THREE from 'three/webgpu'
import { aridity, coldness, ashes, autumn } from './wild.js'

// Vida en el aire: mariposas sobre el prado y hojas que caen.
// hoja con nervio y puntas curvadas
function leafShape()
{
    const pos = [], ix = [], n = 6
    for(let i = 0; i <= n; i++)
    {
        const t = i / n, w = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.036, y = (t - 0.5) * 0.13, lift = Math.pow(Math.abs(t - 0.5) * 2, 2) * 0.018
        pos.push(-w, y, lift + w * 0.35, 0, y, lift, w, y, lift + w * 0.35)
        if(i) { const a = (i - 1) * 3; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals()
    return g
}

export class Ambient
{
    constructor({ scene })
    {
        const wing = new THREE.Shape()
        wing.moveTo(0, 0.01)
        wing.bezierCurveTo(0.03, 0.09, 0.13, 0.09, 0.11, 0.02)
        wing.bezierCurveTo(0.1, -0.01, 0.06, -0.01, 0.05, -0.012)
        wing.bezierCurveTo(0.09, -0.03, 0.07, -0.075, 0.035, -0.06)
        wing.lineTo(0, -0.015)
        const wingGeo = new THREE.ShapeGeometry(wing)
        wingGeo.rotateX(-Math.PI / 2)
        const body = new THREE.CapsuleGeometry(0.008, 0.07, 3, 6).rotateX(Math.PI / 2)
        const dark = new THREE.MeshStandardMaterial({ color: '#1d150f' })
        const colors = ['#f2a81d', '#f4f0e0', '#6f9bf0', '#e8651f', '#f7d63c']

        this.butterflies = Array.from({ length: 14 }, (_, i) =>
        {
            const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], emissive: colors[i % colors.length], emissiveIntensity: 0.18, side: THREE.DoubleSide, roughness: 0.6 })
            const group = new THREE.Group()
            const right = new THREE.Mesh(wingGeo, mat), left = new THREE.Mesh(wingGeo, mat)
            left.scale.x = -1
            group.add(right, left, new THREE.Mesh(body, dark))
            scene.add(group)
            const a = i * 2.4, r = 5 + (i * 7.3) % 28
            return { group, left, right, x: Math.cos(a) * r, z: Math.sin(a) * r, seed: i * 1.7 }
        })

        const leafGeo = leafShape()
        const leafMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, emissive: '#3a2005' })
        this.leaves = new THREE.InstancedMesh(leafGeo, leafMat, 70)
        this.leaves.frustumCulled = false
        const tint = new THREE.Color(), tints = ['#c4872a', '#a9561c', '#b9a230', '#8a9a30']
        this.tints = tints.map(c => new THREE.Color(c)); this.cinder = new THREE.Color('#5b5653')
        for(let i = 0; i < 70; i++) this.leaves.setColorAt(i, tint.set(tints[i % 4]))
        scene.add(this.leaves)
        this.state = Array.from({ length: 70 }, (_, i) => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), a: i, rest: 0, live: false }))
        this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler()
        this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.small = new THREE.Vector3(0.32, 0.22, 0.32)
    }

    update(t, focus, dt, wind, ground)
    {
        for(const b of this.butterflies)
        {
            const s = b.seed
            const x = b.x + Math.sin(t * 0.31 + s) * 3 + Math.sin(t * 0.9 + s * 2) * 0.8
            const z = b.z + Math.cos(t * 0.27 + s * 1.3) * 3 + Math.cos(t * 1.1 + s) * 0.7
            const y = 0.9 + Math.sin(t * 1.4 + s) * 0.35 + Math.sin(t * 5 + s) * 0.06
            const dx = x - b.group.position.x, dz = z - b.group.position.z
            if(dx * dx + dz * dz > 1e-7) b.group.rotation.y = Math.atan2(dx, dz)
            b.group.position.set(x, y, z)
            const flap = Math.sin(t * 17 + s * 9) * 0.95 + 0.25
            b.right.rotation.z = flap
            b.left.rotation.z = -flap
        }

        // hojas: caen planeando, el viento las arrastra y a ras de suelo ruedan con las rachas
        const air = { x: 0, z: 0 }
        // donde no hay árboles no caen hojas; en el bosque de otoño, todas; junto al volcán, pavesas de ceniza
        const cinder = ashes(focus.x, focus.z), fall = Math.max(cinder * 0.9, Math.min(1, 0.45 + autumn(focus.x, focus.z)) * (1 - Math.max(aridity(focus.x, focus.z), coldness(focus.x, focus.z), cinder)) * (1 - THREE.MathUtils.smoothstep(focus.y ?? 0, 50, 78)))
        for(let i = 0; i < 70; i++)
        {
            const l = this.state[i]
            if(l.wait > 0) { l.wait -= dt; continue }
            if(!l.live || Math.hypot(l.p.x - focus.x, l.p.z - focus.z) > 22 || l.rest > 14)
            {
                l.live = true; l.rest = 0
                if(Math.random() > fall) { l.wait = 1.5 + Math.random() * 2; l.live = false; l.p.set(0, -60, 0); this.leaves.setMatrixAt(i, this.m.makeTranslation(0, -60, 0)); continue }
                l.ash = cinder > 0.5; this.leaves.setColorAt(i, l.ash ? this.cinder : this.tints[i % 4]); this.leaves.instanceColor.needsUpdate = true
                l.p.set(focus.x + (Math.random() - 0.5) * 36, (focus.y ?? 0) + 2 + Math.random() * 5, focus.z + (Math.random() - 0.5) * 36); l.v.set(0, 0, 0)
            }
            wind.at(l.p.x, l.p.z, air)
            const floor = ground(l.p.x, l.p.z) + 0.02, down = l.p.y <= floor + 0.01, grip = down ? 0.25 : 1
            const sway = Math.sin(t * 2.6 + i) * 0.9
            l.v.x += ((air.x * 0.42 + Math.cos(i) * sway) * grip - l.v.x) * dt * (down ? 1.2 : 1.7)
            l.v.z += ((air.z * 0.42 + Math.sin(i) * sway) * grip - l.v.z) * dt * (down ? 1.2 : 1.7)
            l.v.y += ((down ? (wind.gust > 0.72 && Math.sin(t * 4 + i * 3) > 0.9 ? 1.6 : 0) : -0.85 + Math.sin(t * 3.3 + i * 2) * 0.35) - l.v.y) * dt * 4
            l.p.addScaledVector(l.v, dt)
            if(l.p.y < floor) l.p.y = floor
            const speed = Math.hypot(l.v.x, l.v.z)
            l.rest += down && speed < 0.4 ? dt : 0
            l.a += dt * (down ? speed * 5 : 2.4 + speed)
            this.q.setFromEuler(down && speed < 0.35 ? this.e.set(-Math.PI / 2 + 0.12, 0, l.a) : this.e.set(l.a * 0.9 + i, l.a * 0.6 + i * 2, Math.sin(l.a + i)))
            this.leaves.setMatrixAt(i, this.m.compose(l.p, this.q, l.ash ? this.small : this.one))
        }
        this.leaves.instanceMatrix.needsUpdate = true
    }
}
