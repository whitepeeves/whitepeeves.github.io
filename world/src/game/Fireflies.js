import * as THREE from 'three/webgpu'
import { HAMLETS } from '../config.js'

// Las luciérnagas del juego: flotan por el bosque, se recogen al tocarlas y luego siguen al jugador.
export const TOTAL = 20
const HIGH = 3 // las que solo se alcanzan saltando

function halo()
{
    const c = document.createElement('canvas'); c.width = c.height = 128
    const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    r.addColorStop(0, 'rgba(255,255,235,1)'); r.addColorStop(0.12, 'rgba(240,255,140,0.95)')
    r.addColorStop(0.4, 'rgba(190,240,60,0.28)'); r.addColorStop(1, 'rgba(160,220,40,0)')
    g.fillStyle = r; g.fillRect(0, 0, 128, 128)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
    return t
}

export class Fireflies
{
    constructor({ scene, colliders })
    {
        this.colliders = colliders
        const map = halo()
        this.material = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
        const core = new THREE.SphereGeometry(0.045, 10, 8)
        const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fbffc8').multiplyScalar(2.6) })
        this.items = Array.from({ length: TOTAL }, (_, i) =>
        {
            const mesh = new THREE.Group()
            const glow = new THREE.Sprite(this.material)
            mesh.add(new THREE.Mesh(core, coreMat), glow)
            scene.add(mesh)
            return { mesh, glow, seed: i * 2.39, home: new THREE.Vector3() }
        })
        this.reset()
    }

    reset()
    {
        const placed = []
        this.items.forEach((it, i) =>
        {
            const probe = new THREE.Vector3()
            for(let guard = 0; guard < 500; guard++)
            {
                // siete por el pueblo y las demás repartidas por las siete aldeas
                const hamlet = i >= 7 ? HAMLETS[(i - 7) % HAMLETS.length] : null
                const a = Math.random() * Math.PI * 2, r = hamlet ? 6 + Math.random() * 18 : 9 + Math.sqrt(Math.random()) * 36
                probe.set((hamlet?.x ?? 0) + Math.cos(a) * r, 0, (hamlet?.z ?? 0) + Math.sin(a) * r)
                if(this.colliders.resolve(probe.clone(), 1.2)) continue
                if(placed.every(p => p.distanceTo(probe) > (guard < 300 ? 11 : 6))) break
            }
            placed.push(probe.clone())
            it.home.set(probe.x, i < HIGH ? 2.75 : 1.0 + Math.random() * 0.4, probe.z)
            it.mesh.position.copy(it.home)
            it.mesh.visible = true
            it.taken = false
        })
        this.count = 0
        this.released = 0
    }

    // devuelve cuántas se han recogido en este fotograma
    update(dt, t, player, releaseAt)
    {
        let got = 0, k = 0
        for(const it of this.items)
        {
            const s = it.seed, p = it.mesh.position
            const pulse = 0.82 + Math.sin(t * 3.1 + s * 5) * 0.18
            it.glow.scale.setScalar((it.taken ? 0.42 : 0.95) * pulse)
            if(this.released)
            {
                // suben en espiral alrededor del farol
                const age = t - this.released, a = s + age * (1.1 + (s % 1))
                const r = 0.6 + (s % 2) + age * 0.25
                const target = new THREE.Vector3(releaseAt.x + Math.cos(a) * r, 2.2 + age * 0.35 + Math.sin(a * 2) * 0.4, releaseAt.z + Math.sin(a) * r)
                p.lerp(target, 1 - Math.exp(-2.5 * dt))
                continue
            }
            if(it.taken)
            {
                const a = t * 1.6 + k++ * 0.73, r = 0.6 + (k % 3) * 0.17
                const target = new THREE.Vector3(player.x + Math.cos(a) * r, player.y + 1.25 + Math.sin(a * 1.7 + s) * 0.45, player.z + Math.sin(a) * r)
                p.lerp(target, 1 - Math.exp(-5 * dt))
                continue
            }
            p.set(it.home.x + Math.sin(t * 0.7 + s) * 0.45 + Math.sin(t * 1.9 + s * 3) * 0.1, it.home.y + Math.sin(t * 1.3 + s * 2) * 0.18, it.home.z + Math.cos(t * 0.55 + s) * 0.45)
            if(Math.hypot(p.x - player.x, p.z - player.z) < 1.0 && Math.abs(p.y - player.y - 1.15) < 0.95)
            {
                it.taken = true
                this.count++
                got++
            }
        }
        return got
    }

    release(t) { this.released = t }

    nearest(from)
    {
        let best = null, d = Infinity
        for(const it of this.items)
        {
            if(it.taken) continue
            const e = Math.hypot(it.home.x - from.x, it.home.z - from.z)
            if(e < d) { d = e; best = it }
        }
        return best && { position: best.home, distance: d, high: best.home.y > 2 }
    }
}
