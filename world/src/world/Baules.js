import * as THREE from 'three/webgpu'
import { attribute, float, positionGeometry, sin, smoothstep, uv, vec3, cos } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { uniform } from '../engine/Still.js'
import { fromLibrary } from './materials.js'
import { cull } from './Chunks.js'
import { BAULES } from '../game/ropero.js'

// Baúles de viaje con ropa dentro. Los que siguen cerrados tienen luciérnagas alrededor, que se ven desde lejos.
const W = 0.92, D = 0.52, H = 0.4, WIDE = W / 2, DEEP = D / 2, FLIES = 14
const m4 = new THREE.Matrix4()
const box = (x, y, z, w, h, d, r = 0.008, turn = null) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)); if(turn) g.applyMatrix4(m4.makeRotationFromEuler(new THREE.Euler(...turn))); g.translate(x, y, z); return g }
// las tablas llevan la veta a lo largo: uv en metros según la cara
const grain = (g, dx = 0, scale = 1.1) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for(let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)); u.setXY(i, (ax > 0.7 ? p.getZ(i) : p.getX(i)) * scale + dx, ((ay > 0.7 ? p.getZ(i) : p.getY(i)) * scale + dx * 1.7)) } return g }
const rivet = (x, y, z, r = 0.011) => { const g = new THREE.SphereGeometry(r, 8, 6); g.translate(x, y, z); return g }

function build()
{
    const wood = [], iron = [], skin = [], lidWood = [], lidIron = [], lidSkin = [], cloth = []
    // cuerpo: cuatro tablas por cara, fondo y zócalo
    for(let i = 0; i < 4; i++)
    {
        const y = 0.055 + (i + 0.5) * (H - 0.06) / 4, h = (H - 0.06) / 4 - 0.004
        for(const e of [-1, 1]) { wood.push(grain(box(0, y, e * (DEEP - 0.012), W - 0.01, h, 0.024), i * 0.37 + e)); wood.push(grain(box(e * (WIDE - 0.012), y, 0, 0.024, h, D - 0.05), i * 0.53 + e)) }
    }
    wood.push(grain(box(0, 0.045, 0, W - 0.03, 0.025, D - 0.03))); for(const e of [-1, 1]) wood.push(grain(box(e * 0.3, 0.016, 0, 0.07, 0.032, D - 0.04), e))
    // cantoneras, flejes y roblones
    for(const x of [-1, 1]) for(const z of [-1, 1]) { iron.push(box(x * (WIDE - 0.028), H / 2 + 0.02, z * (DEEP + 0.001), 0.056, H - 0.04, 0.007, 0.002), box(x * (WIDE + 0.001), H / 2 + 0.02, z * (DEEP - 0.028), 0.007, H - 0.04, 0.056, 0.002)); for(const y of [0.08, 0.22, 0.36]) iron.push(rivet(x * (WIDE - 0.028), y, z * (DEEP + 0.005)), rivet(x * (WIDE + 0.005), y, z * (DEEP - 0.028))) }
    for(const x of [-0.2, 0.2]) for(const z of [-1, 1]) skin.push(box(x, H / 2 + 0.02, z * (DEEP + 0.004), 0.05, H - 0.03, 0.009, 0.003))
    iron.push(box(0, H - 0.03, DEEP + 0.005, W - 0.02, 0.018, 0.006, 0.002)); iron.push(box(0, 0.05, DEEP + 0.005, W - 0.02, 0.018, 0.006, 0.002))
    // cerradura con su escudo, y asas de cuero
    iron.push(box(0, H - 0.075, DEEP + 0.008, 0.105, 0.12, 0.012, 0.004)); { const k = new THREE.CylinderGeometry(0.013, 0.013, 0.012, 14); k.rotateX(Math.PI / 2); k.translate(0, H - 0.075, DEEP + 0.018); iron.push(k) }
    for(const e of [-1, 1]) { const g = new THREE.TorusGeometry(0.075, 0.012, 8, 18, Math.PI); g.rotateY(Math.PI / 2); g.rotateX(Math.PI); g.translate(e * (WIDE + 0.016), 0.27, 0); skin.push(g); for(const z of [-1, 1]) iron.push(box(e * (WIDE + 0.008), 0.275, z * 0.075, 0.018, 0.035, 0.03, 0.004)) }
    // tapa abombada, con la bisagra en el origen
    const N = 9, R = 0.34, half = Math.asin(DEEP / R), cy = -Math.cos(half) * R
    for(let i = 0; i < N; i++) { const a = -half + (i + 0.5) / N * half * 2; lidWood.push(grain(box(0, cy + Math.cos(a) * (R - 0.012) + 0.03, DEEP + Math.sin(a) * (R - 0.012), W - 0.01, 0.024, R * half * 2 / N + 0.004, 0.007, [a, 0, 0]), i * 0.41)) }
    for(const e of [-1, 1])
    {
        const s = new THREE.Shape(); s.moveTo(-DEEP + 0.01, 0); for(let i = 0; i <= 14; i++) { const a = -half + i / 14 * half * 2; s.lineTo(Math.sin(a) * (R - 0.02), cy + Math.cos(a) * (R - 0.02) + 0.03) } s.lineTo(DEEP - 0.01, 0)
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false, curveSegments: 1 }); g.rotateY(-Math.PI / 2); g.translate(e * (WIDE - 0.012) + 0.011, 0, DEEP); lidWood.push(grain(g, e))
    }
    for(const z of [0.012, D - 0.012]) lidWood.push(grain(box(0, 0.018, z, W - 0.01, 0.036, 0.024), z * 9))
    const strap = (x, w, thick, list, t = R + 0.004) => { for(let i = 0; i < 16; i++) { const a = -half + (i + 0.5) / 16 * half * 2; list.push(box(x, cy + Math.cos(a) * t + 0.03, DEEP + Math.sin(a) * t, w, thick, R * half * 2 / 16 + 0.006, 0.002, [a, 0, 0])) } }
    strap(-WIDE + 0.028, 0.05, 0.007, lidIron); strap(WIDE - 0.028, 0.05, 0.007, lidIron); strap(-0.2, 0.05, 0.009, lidSkin); strap(0.2, 0.05, 0.009, lidSkin)
    for(const x of [-WIDE + 0.028, WIDE - 0.028]) for(let i = 0; i < 5; i++) { const a = -half * 0.86 + i / 4 * half * 1.72; lidIron.push(rivet(x, cy + Math.cos(a) * (R + 0.008) + 0.03, DEEP + Math.sin(a) * (R + 0.008))) }
    lidIron.push(box(0, 0.012, D + 0.012, 0.05, 0.075, 0.009, 0.003)); for(const x of [-0.2, 0.2]) { lidSkin.push(box(x, -0.03, D + 0.01, 0.042, 0.13, 0.008, 0.003)); lidIron.push(box(x, -0.045, D + 0.013, 0.06, 0.042, 0.008, 0.004)) }
    // lo que asoma dentro: ropa doblada
    for(const [x, y, z, w, h, d, t] of [[-0.2, 0.27, 0.02, 0.36, 0.07, 0.38, 0.05], [0.2, 0.25, -0.02, 0.38, 0.09, 0.4, -0.06], [0.16, 0.315, 0.03, 0.3, 0.05, 0.3, 0.12], [-0.02, 0.17, 0, 0.8, 0.09, 0.42, 0]]) cloth.push(box(x, y, z, w, h, d, 0.03, [0, t, 0]))
    const plain = (l) => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; for(const k of Object.keys(q.attributes)) if(!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }))
    return { base: [plain(wood), plain(iron), plain(skin), plain(cloth)], lid: [plain(lidWood), plain(lidIron), plain(lidSkin)] }
}

export class Baules
{
    constructor({ scene, colliders, player })
    {
        this.player = player; this.time = uniform(0); this.list = []
        const shape = build(), leather = new THREE.MeshStandardNodeMaterial({ color: '#4a2b18', roughness: 0.62 }), cloth = fromLibrary('canvas'), looks = [fromLibrary('planks_dark'), fromLibrary('iron'), leather, cloth]
        looks[0].color.set('#b7b28e'); cloth.color.set('#8d5a3e'); cloth.side = THREE.DoubleSide
        const glow = this.flies()
        // uno corriente, sin luciérnagas: el arcón de las casas propias
        this.chest = () => { const group = new THREE.Group(), lid = new THREE.Group(); lid.position.set(0, H, -DEEP); group.add(lid); for(const [list, to] of [[shape.base, group], [shape.lid, lid]]) list.forEach((q, i) => { const m = new THREE.Mesh(q, looks[i]); m.castShadow = m.receiveShadow = true; to.add(m) }); return { group, lid } }
        for(const b of BAULES)
        {
            const p = { x: b.x, z: b.z }; for(let n = 0; n < 6; n++) colliders.resolve(p, 0.62)
            // asentado en el suelo y mirando a lo despejado
            const h = (x, z) => Math.max(player.terrain(x, z, 999), colliders.support(x, z, player.terrain(x, z, 999) + 0.5)), turn = b.giro ?? this.facing(colliders, p, h)
            const c = Math.cos(turn), s = Math.sin(turn), at = (lx, lz) => h(p.x + lx * c + lz * s, p.z - lx * s + lz * c), y = (at(WIDE, DEEP) + at(-WIDE, DEEP) + at(WIDE, -DEEP) + at(-WIDE, -DEEP)) / 4
            const g = new THREE.Group(); g.position.set(p.x, y - 0.012, p.z); g.rotation.order = 'YXZ'
            g.rotation.set(THREE.MathUtils.clamp(Math.atan2(at(0, -DEEP) - at(0, DEEP), D), -0.3, 0.3), turn, THREE.MathUtils.clamp(Math.atan2(at(WIDE, 0) - at(-WIDE, 0), W), -0.3, 0.3))
            const lid = new THREE.Group(); lid.position.set(0, H, -DEEP); g.add(lid)
            shape.base.forEach((q, i) => { const m = new THREE.Mesh(q, looks[i]); m.castShadow = m.receiveShadow = true; g.add(m) }); shape.lid.forEach((q, i) => { const m = new THREE.Mesh(q, looks[i]); m.castShadow = m.receiveShadow = true; lid.add(m) })
            scene.add(g); cull([p], [g], 110)
            const lights = new THREE.Mesh(glow.geometry, glow.material); lights.position.set(p.x, y + 0.5, p.z); lights.frustumCulled = false; scene.add(lights); cull([p], [lights], 170)
            colliders.boxes.push({ x: p.x, z: p.z, hw: WIDE, hd: DEEP, rot: turn, top: y + 0.52 })
            this.list.push({ ...b, x: p.x, y, z: p.z, turn, group: g, lid, lights, open: 0, done: false })
        }
    }

    // hacia dónde queda más sitio para ponerse delante
    facing(colliders, p, h)
    {
        let best = 0, most = -Infinity; const y = h(p.x, p.z)
        for(let i = 0; i < 12; i++)
        {
            const a = i / 12 * Math.PI * 2; let room = 0
            for(const d of [0.9, 1.4, 2, 2.8]) { const x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if(colliders.column(x, z, 0.25) > y + 0.4) break; room += 1 - Math.min(1, Math.abs(h(x, z) - y)) }
            if(room > most + 0.02) { most = room; best = a }
        }
        return best
    }

    // luciérnagas: puntos de luz que dan vueltas, cada uno a su aire
    flies()
    {
        const quad = new THREE.PlaneGeometry(1, 1), parts = [], N = FLIES
        for(let i = 0; i < N; i++) { const g = quad.clone(), r = (k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) }; g.setAttribute('azar', new THREE.BufferAttribute(new Float32Array(Array.from({ length: 4 }, () => [r(1), r(2), r(3), r(4)]).flat()), 4)); parts.push(g) }
        const geometry = mergeGeometries(parts), m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
        const a = attribute('azar', 'vec4'), t = this.time.mul(a.w.mul(0.35).add(0.25)).add(a.x.mul(6.283)), r = a.y.mul(0.75).add(0.35)
        m.positionNode = vec3(cos(t).mul(r).add(sin(t.mul(2.3).add(a.z.mul(9))).mul(0.18)), sin(t.mul(1.7).add(a.y.mul(7))).mul(0.32).add(a.z.mul(1.1)), sin(t).mul(r).add(cos(t.mul(1.9).add(a.x.mul(5))).mul(0.18)))
        m.scaleNode = float(0.085)
        const d = uv().sub(0.5).length().mul(2), core = smoothstep(0.24, 0.05, d), halo = smoothstep(1, 0, d).pow(2.6), blink = sin(this.time.mul(a.z.mul(1.6).add(1.2)).add(a.x.mul(20))).mul(0.5).add(0.5).pow(1.5).mul(0.85).add(0.15)
        m.colorNode = vec3(1, 0.86, 0.42).mul(core.mul(2.4).add(halo.mul(0.9))).mul(blink); m.opacityNode = core.max(halo).mul(blink)
        return { geometry, material: m }
    }

    near() { const p = this.player.position; return this.player.busy || this.player.seat ? null : this.list.find(b => !b.done && Math.hypot(b.x - p.x, b.z - p.z) < 1.65 && Math.abs(b.y - p.y) < 1.2) ?? null }

    // los ya abiertos en otra partida aparecen abiertos
    settle(found) { for(const b of this.list) if(found.has(b.da) && !b.done) { b.done = true; b.open = 1; b.lid.rotation.x = -1.75; b.lights.visible = false; b.lights.scale.setScalar(0) } }

    interact()
    {
        const b = this.near(); if(!b) return false
        b.done = true; this.onOpen?.(b); return true
    }

    update(dt, elapsed)
    {
        this.time.value = elapsed
        for(const b of this.list) if(b.done && b.open < 1)
        {
            b.open = Math.min(1, b.open + dt / 1.05); const t = b.open, e = 1 - Math.pow(1 - t, 3)
            b.lid.rotation.x = -1.75 * e - Math.sin(t * Math.PI * 3) * 0.05 * (1 - t); b.lights.scale.setScalar(1 + e * 2.4); if(b.open >= 1) { b.lights.visible = false; b.lights.scale.setScalar(0) }
        }
    }
}
