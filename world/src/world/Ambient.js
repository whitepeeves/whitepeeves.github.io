import * as THREE from 'three/webgpu'

// Vida en el aire: mariposas sobre el prado y hojas que caen.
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

        const leafGeo = new THREE.CircleGeometry(0.06, 6).scale(1, 0.55, 1)
        const leafMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8, emissive: '#3a2005' })
        this.leaves = new THREE.InstancedMesh(leafGeo, leafMat, 70)
        this.leaves.frustumCulled = false
        const tint = new THREE.Color(), tints = ['#c4872a', '#a9561c', '#b9a230', '#8a9a30']
        for(let i = 0; i < 70; i++) this.leaves.setColorAt(i, tint.set(tints[i % 4]))
        scene.add(this.leaves)
        this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler()
        this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1)
    }

    update(t, focus)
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

        const span = 36, mod = v => ((v % span) + span) % span - span / 2
        for(let i = 0; i < 70; i++)
        {
            const s = i * 12.9898
            const fall = (t * (0.35 + (i % 5) * 0.05) + s) % 6
            const x = focus.x + mod(s * 3.7 + t * 0.5 + Math.sin(t * 0.8 + s) * 0.7 - focus.x)
            const z = focus.z + mod(s * 9.1 + t * 0.18 + Math.cos(t * 0.6 + s) * 0.7 - focus.z)
            this.p.set(x, 6 - fall, z)
            this.q.setFromEuler(this.e.set(t * 1.7 + s, t * 1.1 + s * 2, Math.sin(t * 2 + s)))
            this.leaves.setMatrixAt(i, this.m.compose(this.p, this.q, this.one))
        }
        this.leaves.instanceMatrix.needsUpdate = true
    }
}
