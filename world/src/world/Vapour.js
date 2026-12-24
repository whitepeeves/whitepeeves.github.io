import * as THREE from 'three/webgpu'
import { uv, attribute, texture, vec2, vec3, float, smoothstep, mix, positionWorld, max, color } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'

// Humo y vapor con volumen: bocanadas de coliflor iluminadas por el sol, empujadas por el viento y
// deshilachadas al enfriarse. Un solo dibujo para el tren, todas las chimeneas y la bruma de la cascada.

// Atlas de 2×2 bocanadas: normal (rg), grosor (b) y silueta (a), esculpidas con esferas
function puffAtlas(size = 128)
{
    const data = new Uint8Array(size * size * 16), row = size * 2, rand = mulberry32(5)
    for(let tile = 0; tile < 4; tile++)
    {
        const balls = [{ x: 0, y: 0, r: 0.42 }]
        for(let k = 0; k < 46; k++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * 0.62, r = 0.1 + rand() * 0.2 * (1.15 - d); balls.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r }) }
        const h = new Float32Array(size * size)
        for(let j = 0; j < size; j++) for(let i = 0; i < size; i++)
        {
            const x = (i + 0.5) / size * 2 - 1, y = (j + 0.5) / size * 2 - 1; let sum = 0
            for(const b of balls) { const q = b.r * b.r - (x - b.x) ** 2 - (y - b.y) ** 2; if(q > 0) sum += Math.pow(Math.sqrt(q) + (1 - Math.hypot(b.x, b.y)) * 0.32, 5) } // unión suave
            h[j * size + i] = Math.pow(sum, 0.2)
        }
        const at = (i, j) => h[Math.min(size - 1, Math.max(0, j)) * size + Math.min(size - 1, Math.max(0, i))]
        const ox = (tile % 2) * size, oy = (tile >> 1) * size
        for(let j = 0; j < size; j++) for(let i = 0; i < size; i++)
        {
            const dx = (at(i - 2, j) - at(i + 2, j)) * size / 8, dy = (at(i, j - 2) - at(i, j + 2)) * size / 8, l = Math.hypot(dx, dy, 1), v = at(i, j), o = ((j + oy) * row + i + ox) * 4
            data[o] = 127.5 + dx / l * 127; data[o + 1] = 127.5 + dy / l * 127
            data[o + 2] = Math.min(255, v * 300)
            // silueta blanda: el grosor manda, y nada llega al borde de la casilla
            const edge = 1 - Math.hypot((i + 0.5) / size * 2 - 1, (j + 0.5) / size * 2 - 1)
            data[o + 3] = 255 * Math.min(1, v * 2.1) * Math.min(1, Math.max(0, edge * 5))
        }
    }
    const t = new THREE.DataTexture(data, row, row, THREE.RGBAFormat)
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true
    return t
}

export class Vapour
{
    constructor({ scene, noises, count = 200 })
    {
        this.count = count; this.cursor = 0; this.chimneys = []
        const g = new THREE.PlaneGeometry(1, 1), dynamic = (n) => new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage)
        g.setAttribute('look', this.look = dynamic(4))   // opacidad, casilla, desgaste, tono
        g.setAttribute('lit', this.lit = dynamic(4))     // sol visto desde la bocanada (derecha, arriba, frente) y brasa
        const look = attribute('look', 'vec4'), lit = attribute('lit', 'vec4'), c = uv()
        const soft = smoothstep(3.5, 3.6, look.y), tile = look.y.mod(4) // +4: bruma, sin relieve ni bordes
        const cell = vec2(tile.mod(2), tile.div(2).floor()), puff = texture(puffAtlas(), c.mul(0.984).add(0.008).add(cell).mul(0.5))
        const frays = texture(noises.perlin, c.mul(0.42).add(vec2(look.y.mul(0.31), look.z.mul(0.35)))).r
        const nx = puff.r.mul(2).sub(1), ny = puff.g.mul(2).sub(1), nz = max(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), 0).sqrt()
        const facing = nx.mul(lit.x).add(ny.mul(lit.y)).add(nz.mul(lit.z))
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        // cara al sol, luz que atraviesa los bordes finos cuando está detrás, y cielo por arriba
        const sun = smoothstep(-0.55, 1, facing).mul(0.62).add(max(lit.z.negate(), 0).mul(float(1).sub(puff.b)).mul(0.9))
        const sky = ny.mul(0.16).add(0.46).mul(puff.b.mul(0.3).add(0.75))
        const plain = day.ambient.mul(0.62).add(day.shine.mul(0.2)).mul(vec3(0.93, 0.98, 1.0)), haze = smoothstep(0.5, 0.0, c.sub(0.5).length()).pow(1.6).mul(frays.mul(0.8).add(0.55))
        m.colorNode = mix(day.shine.mul(sun).add(day.ambient.mul(vec3(0.86, 0.92, 1.0)).mul(sky)).mul(look.w), plain.mul(look.w), soft).add(color('#ff7a2a').mul(lit.w).mul(puff.b))
        // al envejecer se abre en jirones, y no corta en seco contra el suelo
        const body = puff.a.mul(mix(float(1), smoothstep(0.2, 0.75, frays), look.z.mul(0.85)))
        m.opacityNode = mix(smoothstep(look.z.mul(0.5), look.z.mul(0.5).add(0.5), body), haze, soft).mul(look.x).mul(smoothstep(-0.7, 0.5, positionWorld.y))
        this.mesh = new THREE.InstancedMesh(g, m, count); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7
        this.puffs = Array.from({ length: count }, (_, i) => ({ p: new THREE.Vector3(0, -80, 0), v: new THREE.Vector3(), age: 9, life: 1, tile: i % 4 }))
        this.order = [...this.puffs]; this.air = { x: 0, z: 0 }
        scene.add(this.mesh)
        for(const k of ['m', 'q', 'q2', 's', 'right', 'up', 'to']) this[k] = k === 'm' ? new THREE.Matrix4() : k[0] === 'q' ? new THREE.Quaternion() : new THREE.Vector3()
    }

    // drag: con qué rapidez coge la velocidad del aire · rise: a qué velocidad acaba subiendo
    emit(x, y, z, vx, vy, vz, { life = 4, size = 0.5, grow = 3, alpha = 0.6, tone = 1, ember = 0, drag = 1, rise = 0.7, fade = 1.3, soft = false } = {})
    {
        const q = this.puffs[this.cursor++ % this.count]
        q.p.set(x, y, z); q.v.set(vx, vy, vz)
        Object.assign(q, { age: 0, life: life * (0.8 + Math.random() * 0.4), size: size * (0.8 + Math.random() * 0.4), grow, alpha, tone, ember, drag, rise, fade, roll: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.7, tile: (Math.random() * 4 | 0) + (soft ? 4 : 0) })
    }

    // un hogar encendido: object + punto local de la boca
    chimney(object, x, y, z, options = {})
    {
        object.updateWorldMatrix(true, false)
        const p = new THREE.Vector3(x, y, z).applyMatrix4(object.matrixWorld)
        this.chimneys.push({ p, next: Math.random(), ...options })
    }

    update(dt, camera, wind)
    {
        dt = Math.min(dt, 0.12)
        const cam = camera.position, night = day.night.value
        // solo humean las chimeneas más cercanas: de lejos no se distinguen
        const lit = this.chimneys.map(c => ({ c, d: c.p.distanceToSquared(cam) })).filter(q => q.d < (q.c.far ?? 90) ** 2).sort((a, b) => a.d - b.d).slice(0, Math.floor(this.count / 28))
        for(const { c } of lit) if((c.next -= dt) < 0)
        {
            c.next = 0.34 + Math.random() * 0.18
            if(c.big) { const b = c.big; this.emit(c.p.x + (Math.random() - 0.5) * b * 0.4, c.p.y, c.p.z + (Math.random() - 0.5) * b * 0.4, 0, 2.4, 0, { life: 13, size: 0.9 * b, grow: 5, alpha: 0.72, tone: 0.42, fade: 1.2, drag: 0.35, rise: 1.5 }); continue }
            this.emit(c.p.x + (Math.random() - 0.5) * 0.15, c.p.y, c.p.z + (Math.random() - 0.5) * 0.15, 0, 1.5, 0, { life: 5.4, size: 0.55, grow: 4, alpha: 0.62, tone: 0.86, fade: 1.1, drag: 0.8, rise: 0.75 })
        }
        const e = camera.matrixWorld.elements, { right, up, to, m, q, q2, s } = this, sun = day.sun.value
        right.set(e[0], e[1], e[2]); up.set(e[4], e[5], e[6]); to.set(e[8], e[9], e[10])
        const sr = sun.dot(right), su = sun.dot(up), st = sun.dot(to), Z = Vapour.Z ??= new THREE.Vector3(0, 0, 1)
        for(const p of this.puffs)
        {
            p.age += dt; const t = p.age / p.life
            if(t >= 1) { p.d = -1; continue }
            const air = wind.at(p.p.x, p.p.z, this.air), k = 1 - Math.exp(-dt * p.drag)
            p.v.x += (air.x * 0.6 - p.v.x) * k; p.v.z += (air.z * 0.6 - p.v.z) * k; p.v.y += (p.rise - p.v.y) * k
            p.p.addScaledVector(p.v, dt); p.roll += p.spin * dt; p.d = p.p.distanceToSquared(cam)
        }
        this.order.sort((a, b) => b.d - a.d) // de lejos a cerca
        let n = 0
        for(const p of this.order)
        {
            if(p.d < 0) break
            const t = p.age / p.life, c = Math.cos(p.roll), w = Math.sin(p.roll), close = Math.min(1, Math.max(0, (Math.sqrt(p.d) - 0.6) / 2.2)) // no tapar la cara al jugador
            q.copy(camera.quaternion).multiply(q2.setFromAxisAngle(Z, p.roll))
            this.mesh.setMatrixAt(n, m.compose(p.p, q, s.setScalar(p.size * (1 + p.grow * (1 - (1 - t) ** 1.7)))))
            this.look.setXYZW(n, p.alpha * Math.min(1, 0.35 + t * 24) * (1 - t) ** p.fade * close, p.tile, t ** 1.35 * 0.95, p.tone)
            this.lit.setXYZW(n, sr * c + su * w, su * c - sr * w, st, p.ember * night * Math.max(0, 1 - t * 5) ** 2)
            n++
        }
        this.mesh.count = n; this.mesh.visible = n > 0
        this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = this.lit.needsUpdate = true
    }
}
