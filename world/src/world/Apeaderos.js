import * as THREE from 'three/webgpu'
import { signTexture } from './textures.js'
import { mulberry32 } from './shapes.js'
import { cull } from './Chunks.js'
import { farGeometry } from './lod.js'
import { icicles, along, growth } from './hielo.js'

// Las seis paradas pequeñas: un refugio de madera (blender/build_apeadero.py) repetido, con el nombre pintado, el reloj en hora y,
// cuando nieva, carámbanos en los aleros. Ejes: x a lo largo de la vía, z alejándose de ella; andén a 0,54 m.
export const DECK = 0.54
const HANDS = [[0, DECK + 2.3, 4.5]]
export class Apeaderos
{
    constructor({ scene, luz, colliders }) { Object.assign(this, { scene, luz, colliders }); this.list = []; this.clocks = [] }

    // colisiones y asientos; se ponen antes de que llegue el modelo
    place(h, yaw)
    {
        const c = Math.cos(yaw), s = Math.sin(yaw), at = (x, z) => ({ x: h.x + x * c + z * s, z: h.z - x * s + z * c }), k = this.colliders
        const solid = (x, z, hw, hd, extra) => k.boxes.push({ ...at(x, z), hw, hd, rot: yaw, ...extra }), round = (x, z, r, extra) => k.circles.push({ ...at(x, z), r, ...extra })
        solid(0, 4.6, 3.1, 0.07, { h: 3.2 }); for(const e of [-1, 1]) solid(e * 3.02, 3.77, 0.06, 0.8, { h: 3.2 })
        for(const x of [-3.02, -1, 1, 3.02]) round(x, 2.92, 0.09)
        for(const x of [-1.62, 1.62]) { solid(x, 4.24, 0.85, 0.26, { top: DECK + 0.45 }); for(const u of [-0.42, 0.42]) k.seats.push({ ...at(x + u, 4.18), y: DECK + 0.455, rot: yaw + Math.PI, ahead: 0.6 }) }
        for(const e of [-1, 1]) { solid(e * 5.25, 3, 1.15, 0.17, { h: 2.4 }); solid(e * 5.98, 3.28, 1.05, 0.04, { top: DECK + 0.92 }); round(e * 6.72, 2.95, 0.14) }
        solid(4.22, 2.55, 0.38, 0.23, { top: DECK + 0.67 }); round(9.2, 1.9, 0.2); round(3.4, 4.98, 0.34); solid(-3.42, 4.47, 0.3, 0.62, { top: 0.84 })
        this.list.push({ ...h, yaw, c, s, at })
    }
    lamps() { return this.list.flatMap(h => [[-6.72, 2.95, 3.1], [6.72, 2.95, 3.1], [0, 3.3, 3.0]].map(([x, z, y]) => ({ ...h.at(x, z), y }))) }

    // piso: andén, refugio, peldaños de las puntas y de atrás
    floorAt(x, z)
    {
        for(const h of this.list)
        {
            const dx = x - h.x, dz = z - h.z; if(Math.abs(dx) > 9.5 || Math.abs(dz) > 9.5) continue
            const lx = Math.abs(dx * h.c - dz * h.s), lz = dx * h.s + dz * h.c
            if(lz > 1.35 && lz < 3.24 && lx < 7.8) return lx < 7.05 ? DECK : lx < 7.4 ? 0.36 : 0.18
            if(lz >= 3.24 && lz < 4.6 && lx < 3.1) return DECK
            if(lz >= 3.24 && lz < 3.8 && Math.abs(lx - 3.58) < 0.56) return lz < 3.54 ? 0.36 : 0.18
        }
        return null
    }

    build(model, light)
    {
        const root = this.luz.dress(model, light, false); root.traverse(o => { if(o.isMesh && o.castShadow) { o.userData.shelter = true; farGeometry(o.geometry, 0.45) } }) // techo para la nieve, y versión lejana sin perder las estacas
        const ink = new THREE.MeshStandardNodeMaterial({ color: '#17120d', roughness: 0.5 }), blade = (w, l) => { const g = new THREE.BoxGeometry(w, l * 1.18, 0.006); g.translate(0, l * 0.41, 0); return g }
        const hour = blade(0.015, 0.1), minute = blade(0.01, 0.16), long = new THREE.PlaneGeometry(3.04, 0.37), board = new THREE.PlaneGeometry(1.98, 0.52)
        this.list.forEach((h, i) =>
        {
            const g = new THREE.Group(); g.position.set(h.x, 0, h.z); g.rotation.y = h.yaw; g.add(i ? root.clone(true) : root)
            const paint = (w, hh, font) => { const m = new THREE.MeshStandardNodeMaterial({ map: signTexture(h.name, { width: w, height: hh, sub: null, font }), roughness: 0.8 }); m.map.anisotropy = 8; return m }, sign = paint(1024, 268, '128px Rye, Georgia, serif'), wide = paint(1024, 126, '88px Rye, Georgia, serif')
            const put = (geometry, m, x, y, z, turn) => { const o = new THREE.Mesh(geometry, m); o.position.set(x, y, z); o.rotation.y = turn; o.receiveShadow = true; g.add(o) }
            for(const e of [-1, 1]) for(const f of [0, Math.PI]) put(board, sign, e * 5.25, DECK + 1.74, 3 + (f ? -0.028 : 0.028), f)
            put(long, wide, 0, DECK + 2.68, 2.807, Math.PI)
            for(const [x, y, z] of HANDS) { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = Math.PI; const a = new THREE.Mesh(hour, ink), b = new THREE.Mesh(minute, ink); b.position.z = 0.008; q.add(a, b); g.add(q); this.clocks.push({ a, b }) }
            const rand = mulberry32(900 + i), ice = icicles([...along(-3.5, 3.5, 3.135, 1.69, rand, 0.42), ...along(-3.5, 3.5, 3.02, 5.05, rand, 0.3)], rand); g.add(ice); (this.ice ??= []).push(ice)
            this.scene.add(g); cull([{ x: h.x, z: h.z }], [g], 150)
        })
    }

    update(hour, depth, dt)
    {
        const t = -(hour % 1) * Math.PI * 2, q = -(hour % 12) / 12 * Math.PI * 2; for(const c of this.clocks) { c.a.rotation.z = q; c.b.rotation.z = t }
        const want = THREE.MathUtils.clamp((depth - 0.015) / 0.13, 0, 1); growth.value += (want - growth.value) * Math.min(1, dt * 0.5); if(this.ice) for(const o of this.ice) o.visible = growth.value > 0.03
    }
}
