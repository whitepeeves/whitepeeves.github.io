import * as THREE from 'three/webgpu'
import { fromLibrary } from './materials.js'

// Telas con física (integración de Verlet): banderas y ropa tendida que empuja el viento del juego.
class Cloth
{
    constructor({ origin, across, down, columns, rows, pinned, material })
    {
        this.columns = columns; this.rows = rows
        const n = (columns + 1) * (rows + 1)
        this.now = new Float32Array(n * 3); this.old = new Float32Array(n * 3); this.fixed = new Uint8Array(n)
        this.links = []
        const id = (i, j) => j * (columns + 1) + i
        const uvs = [], index = []
        for(let j = 0; j <= rows; j++) for(let i = 0; i <= columns; i++)
        {
            const k = id(i, j), p = origin.clone().addScaledVector(across, i / columns).addScaledVector(down, j / rows)
            this.now.set([p.x, p.y, p.z], k * 3); this.fixed[k] = pinned(i / columns, j / rows) ? 1 : 0
            uvs.push(i / columns, 1 - j / rows)
        }
        this.old.set(this.now)
        const link = (a, b, stiff) => { const d = Math.hypot(...[0, 1, 2].map(c => this.now[a * 3 + c] - this.now[b * 3 + c])); this.links.push([a, b, d, stiff]) }
        for(let j = 0; j <= rows; j++) for(let i = 0; i <= columns; i++)
        {
            if(i < columns) link(id(i, j), id(i + 1, j), 1); if(j < rows) link(id(i, j), id(i, j + 1), 1)
            if(i < columns && j < rows) { link(id(i, j), id(i + 1, j + 1), 0.4); link(id(i + 1, j), id(i, j + 1), 0.4); index.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)) }
            if(i < columns - 1) link(id(i, j), id(i + 2, j), 0.12); if(j < rows - 1) link(id(i, j), id(i, j + 2), 0.12)
        }
        const g = this.geometry = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(this.now, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals()
        g.boundingSphere = new THREE.Sphere(origin.clone().addScaledVector(across, 0.5).addScaledVector(down, 0.5), across.length() + down.length())
        this.mesh = new THREE.Mesh(g, material); this.mesh.castShadow = this.mesh.receiveShadow = true
        this.centre = g.boundingSphere.center; this.rest = 0
    }

    step(dt, wind)
    {
        const p = this.now, o = this.old, h = Math.min(dt, 1 / 30), air = wind.at(this.centre.x, this.centre.z), t = wind.time
        const nor = this.geometry.attributes.normal, count = p.length / 3
        for(let k = 0; k < count; k++)
        {
            if(this.fixed[k]) continue
            const a = k * 3, nx = nor.getX(k), ny = nor.getY(k), nz = nor.getZ(k)
            // el aire empuja según lo de cara que esté la tela, con torbellinos; el rozamiento la frena
            const flutter = 1 + Math.sin(p[a] * 5 + p[a + 1] * 7 + t * 9) * 0.45
            const vx = air.x * flutter - (p[a] - o[a]) / h, vy = -(p[a + 1] - o[a + 1]) / h + Math.sin(t * 6 + k) * 0.5, vz = air.z * flutter - (p[a + 2] - o[a + 2]) / h
            const push = (vx * nx + vy * ny + vz * nz) * 2.1
            const ax = push * nx + vx * 0.32, ay = push * ny + vy * 0.32 - 9.8, az = push * nz + vz * 0.32
            for(const [c, acc] of [[0, ax], [1, ay], [2, az]])
            {
                const q = p[a + c], v = (q - o[a + c]) * 0.992
                o[a + c] = q; p[a + c] = q + Math.max(-0.12, Math.min(0.12, v + acc * h * h))
            }
        }
        for(let it = 0; it < 5; it++) for(const [a, b, d, stiff] of this.links)
        {
            const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], l = Math.hypot(dx, dy, dz) || 1e-5
            const fa = this.fixed[a], fb = this.fixed[b]; if(fa && fb) continue
            const k = (l - d) / l * stiff, wa = fa ? 0 : fb ? 1 : 0.5, wb = fb ? 0 : fa ? 1 : 0.5
            p[i] += dx * k * wa; p[i + 1] += dy * k * wa; p[i + 2] += dz * k * wa
            p[j] -= dx * k * wb; p[j + 1] -= dy * k * wb; p[j + 2] -= dz * k * wb
        }
        this.geometry.attributes.position.needsUpdate = true
        this.geometry.computeVertexNormals()
    }
}

function stripes(colors, vertical = false)
{
    const c = document.createElement('canvas'); c.width = 128; c.height = 96
    const g = c.getContext('2d')
    colors.forEach((q, i) => { g.fillStyle = q; vertical ? g.fillRect(i * 128 / colors.length, 0, 128 / colors.length + 1, 96) : g.fillRect(0, i * 96 / colors.length, 128, 96 / colors.length + 1) })
    // trama de la tela y costuras
    for(let y = 0; y < 96; y += 2) { g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, y, 128, 1) }
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.strokeRect(2.5, 2.5, 123, 91)
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
    return t
}

export class Cloths
{
    constructor({ scene, colliders })
    {
        this.items = []
        const wood = fromLibrary('log_side'), rope = new THREE.MeshStandardNodeMaterial({ color: '#b7a27a', roughness: 1 })
        const fabric = (map) => new THREE.MeshStandardNodeMaterial({ map, roughness: 0.95, side: THREE.DoubleSide })
        const add = (cloth) => { scene.add(cloth.mesh); this.items.push(cloth) }
        const pole = (x, y, z, h, r = 0.05) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 10), wood); m.position.set(x, y + h / 2, z); m.castShadow = true; scene.add(m) }

        // banderas: refugio, Calle Mayor, playa, cumbre y aldea
        const flag = (x, y, z, height, map, size = 1.5) =>
        {
            pole(x, y, z, height); colliders.circles.push({ x, z, r: 0.1 })
            const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), new THREE.MeshStandardNodeMaterial({ color: '#c89b3c', metalness: 0.9, roughness: 0.3 })); knob.position.set(x, y + height + 0.05, z); scene.add(knob)
            add(new Cloth({ origin: new THREE.Vector3(x + 0.05, y + height - 0.08, z), across: new THREE.Vector3(size, 0, 0.02), down: new THREE.Vector3(0, -size * 0.64, 0), columns: 14, rows: 8, pinned: u => u === 0, material: fabric(map) }))
        }
        const green = stripes(['#2f5d3a', '#e9e2cc', '#2f5d3a']), red = stripes(['#a32a22', '#e7b93c', '#e7b93c', '#a32a22']), blue = stripes(['#1f4a78', '#eee8d6', '#1f4a78'], true)
        flag(4.9, 0, -20.2, 4.6, green); flag(24.6, 0, 78.2, 5.2, red, 1.7); flag(-7.5, 0, 136.5, 4.8, blue); flag(113.5, 0, 71.5, 4.8, red); flag(-171.5, 42, -186.2, 4.4, red, 1.6)

        // ropa tendida
        const line = (x, z, yaw, length, clothes) =>
        {
            const dx = Math.cos(yaw), dz = -Math.sin(yaw), H = 1.95
            for(const s of [-0.5, 0.5]) { pole(x + dx * length * s, 0, z + dz * length * s, H + 0.12, 0.055); colliders.circles.push({ x: x + dx * length * s, z: z + dz * length * s, r: 0.12 }) }
            const sag = (u) => H - 0.12 * (1 - (2 * u - 1) ** 2)
            const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(x + dx * length * (i / 8 - 0.5), sag(i / 8), z + dz * length * (i / 8 - 0.5)))
            const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.009, 5), rope); scene.add(cord)
            clothes.forEach(([at, w, h, map]) =>
            {
                const u = at / length, o = new THREE.Vector3(x + dx * (at - length / 2), sag(u) - 0.01, z + dz * (at - length / 2))
                add(new Cloth({ origin: o, across: new THREE.Vector3(dx * w, 0, dz * w), down: new THREE.Vector3(0, -h, 0), columns: Math.max(5, Math.round(w * 8)), rows: Math.max(6, Math.round(h * 8)), pinned: (a, b) => b === 0 && (a === 0 || a === 1 || Math.abs(a - 0.5) < 0.09), material: fabric(map) }))
            })
        }
        const white = stripes(['#ece7da']), plaid = stripes(['#5b7fa6', '#dfe6ea', '#5b7fa6', '#dfe6ea', '#5b7fa6'], true), rose = stripes(['#b5655f']), mustard = stripes(['#c99a3f', '#e9dfc4', '#c99a3f', '#e9dfc4'])
        line(-41.5, -20.5, 0.5, 6, [[0.5, 1.5, 1.15, white], [2.25, 0.7, 0.85, plaid], [3.2, 0.6, 0.7, rose], [4.1, 1.3, 1.05, mustard]])
        line(33.5, 32.5, -0.7, 6, [[0.6, 1.4, 1.1, plaid], [2.3, 0.6, 0.75, white], [3.3, 0.65, 0.8, mustard], [4.3, 1.2, 1.1, white]])
        line(-101, 47.5, 0.2, 6, [[0.6, 1.5, 1.15, white], [2.4, 0.65, 0.8, rose], [3.5, 1.6, 1.1, white]])
    }

    update(dt, wind, position, reach = 48)
    {
        for(const c of this.items)
        {
            const d = Math.hypot(c.centre.x - position.x, c.centre.z - position.z)
            c.mesh.visible = d < 130
            if(d < reach) c.step(dt, wind); else if((c.rest += dt) > 0.12) { c.step(1 / 30, wind); c.rest = 0 }
        }
    }
}
