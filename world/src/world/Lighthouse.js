import * as THREE from 'three/webgpu'
import { smoothstep, positionLocal, positionWorld, normalWorld, materialColor, vec3, float, dot, normalize } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { coastZ } from './coast.js'
import { cull } from './Chunks.js'
import { day } from './daylight.js'

// El faro, visitable: explanada, escalinata, puerta que se abre sola, ochenta peldaños de caracol volados sobre
// el muro, y arriba la linterna y el balcón. Las medidas son las de blender/build_faro.py.
const X = -98, Z = coastZ(-98) - 6.5
export const LIGHTHOUSE = { x: X, z: Z, rot: Math.atan2(-X, -Z) + 0.35 }
const TAU = Math.PI * 2, BASE = 1.12, TOP = 16.72, APRON = 0.32, WALL = 0.34
const A0 = Math.PI / 2 + 0.75, STEPS = 80, RISE = (TOP - BASE) / STEPS, TURN = TAU / 40, HATCH = 1.75, GATE = A0 + 1.55
const outer = (y) => 3 - (Math.min(TOP, Math.max(BASE, y)) - BASE) / (TOP - BASE) * 0.9
const clamp = THREE.MathUtils.clamp, wrap = (a) => ((a % TAU) + TAU) % TAU, near = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const cos = Math.cos(LIGHTHOUSE.rot), sin = Math.sin(LIGHTHOUSE.rot)
const local = (x, z) => { const dx = x - X, dz = z - Z; return [dx * cos - dz * sin, dx * sin + dz * cos] }
const world = (x, z) => ({ x: X + x * cos + z * sin, z: Z - x * sin + z * cos })

export class Lighthouse
{
    constructor({ scene, colliders, assets })
    {
        this.open = 0
        const group = this.group = new THREE.Group(); group.position.set(X, 0, Z); group.rotation.y = LIGHTHOUSE.rot; scene.add(group)
        const find = (name) => assets.faro.getObjectByName(name)
        const tower = find('faro'), door = find('faro_door')
        group.add(tower)
        this.door = new THREE.Group(); this.door.position.set(-0.53, BASE, 2.84); door.position.set(0, 0, 0); this.door.add(door); group.add(this.door)

        // faroles de dentro: su luz se calcula en el propio material (sin luces de verdad, que cuestan caras)
        const spots = [6, 20, 36, 53, 68].map(i => { const a = A0 + (i + 0.5) * TURN, y = BASE + i * RISE + 2.05, r = outer(y) - WALL - 0.45, p = world(Math.cos(a) * r, Math.sin(a) * r); return new THREE.Vector3(p.x, y, p.z) })
        this.power = uniform(1)
        group.traverse(o =>
        {
            if(!o.isMesh) return
            const m = o.material, inner = (m.userData.id ?? m.name).startsWith('faro_')
            o.castShadow = o.receiveShadow = true
            if(m.map) m.map.anisotropy = 8
            if(/stone|planks|canvas|rope/.test(m.name) && !inner) o.geometry.userData.whole = true
            m.aoMapIntensity = 0.7
            if(m.name === 'faro_glass') { Object.assign(m, { transparent: true, opacity: 0.22, roughness: 0.04, metalness: 0, depthWrite: false, side: THREE.DoubleSide }); o.castShadow = false }
            else if(m.name === 'lamp_glow') { m.emissive.set('#ffb648'); m.emissiveIntensity = 1.7; o.castShadow = false }
            else if(inner)
            {
                let sum = vec3(0)
                for(const p of spots) { const to = vec3(p.x, p.y, p.z).sub(positionWorld), d2 = dot(to, to); sum = sum.add(vec3(1, 0.62, 0.3).mul(dot(normalize(to), normalWorld).mul(0.7).add(0.3).max(0)).div(d2.add(0.5)).mul(smoothstep(50, 10, d2))) }
                m.emissiveNode = materialColor.rgb.mul(sum.mul(this.power).add(day.night.oneMinus().mul(0.05)))
                m.aoNode = float(0.62)
            }
        })

        // haces giratorios
        const light = new THREE.MeshBasicNodeMaterial({ color: '#fff0c2', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        light.opacityNode = day.night.mul(0.2).add(0.04).mul(smoothstep(-24, -2, positionLocal.x.abs().negate()))
        this.beam = new THREE.Group(); this.beam.position.set(X, TOP + 1.5, Z); scene.add(this.beam)
        for(const s of [-1, 1])
        {
            const cone = new THREE.CylinderGeometry(2.4, 0.3, 26, 20, 1, true); cone.rotateZ(-s * Math.PI / 2); cone.translate(s * 14, 0, 0)
            const mesh = new THREE.Mesh(cone, light); mesh.renderOrder = 8; this.beam.add(mesh)
        }
        cull([{ x: X, z: Z }], [group], 420)

        // lo macizo de la explanada
        const solid = (x, z, hw, hd, top, turn = 0) => colliders.boxes.push({ ...world(x, z), hw, hd, rot: LIGHTHOUSE.rot + turn, top, h: top ?? 4 })
        solid(-4.35, -0.6, 1.84, 1.64); for(const s of [-1, 1]) solid(s * 1.28, 4.75, 0.2, 0.92, APRON + 0.98)
        solid(4.75, 2.33, 0.76, 0.22, APRON + 0.48, 0.6)
        for(const s of [-0.38, 0.38]) colliders.seats.push({ ...world(4.75 + Math.cos(0.6) * s, 2.33 - Math.sin(0.6) * s), y: APRON + 0.49, rot: LIGHTHOUSE.rot + 0.6, ahead: 0.55 })
        for(const a of [-1.2, -0.35, -2]) colliders.circles.push({ ...world(Math.cos(a) * 6.15, Math.sin(a) * 6.15), r: 0.17, top: APRON + 0.62 })
        // muebles bajo la escalera (solo a ras de suelo)
        const at = (i, r) => world(Math.cos(A0 + i * TURN) * r, Math.sin(A0 + i * TURN) * r)
        for(const [i, r, size, top] of [[24, 2.1, 0.62, 0.8], [15, 2.2, 0.5, 0.55], [31, 2.25, 0.3, 0.86], [34.2, 2.27, 0.3, 0.86]]) colliders.circles.push({ ...at(i, r), r: size, top: BASE + top })
    }

    // peldaño más alto al que se llega desde la altura y, en ese ángulo
    stair(a, y)
    {
        const rel = wrap(a - A0); let best = null
        for(const lap of [0, 1]) { const n = Math.floor((rel + lap * TAU) / TURN) + 1, h = BASE + n * RISE; if(n <= STEPS && h <= y + 0.5) best = h }
        return best
    }

    floorAt(x, z, y = 0)
    {
        if(Math.abs(x - X) > 7 || Math.abs(z - Z) > 7) return null
        const [lx, lz] = local(x, z), r = Math.hypot(lx, lz), a = Math.atan2(lz, lx)
        if(r > 6.7) return null
        if(y > TOP - 0.55 && r < 3.05)
        {
            const rel = wrap(a - A0)
            return r > 0.78 && r < 1.8 && rel > TAU - HATCH ? this.stair(a, y) ?? TOP : TOP
        }
        const R = outer(y) - WALL
        if(y > BASE - 0.4 && r < R + 0.03) return r > R - 1.04 ? this.stair(a, y) ?? BASE : BASE
        if(r < 4.22) return BASE
        // escalinata
        if(Math.abs(lx) < 1.1 && lz > 0 && lz < 5.64) return APRON + 0.2 * clamp(Math.floor((5.62 - lz) / 0.36) + 1, 0, 4)
        return APRON
    }

    inside(p)
    {
        if(Math.abs(p.x - X) > 3.2 || Math.abs(p.z - Z) > 3.2 || p.y < BASE - 0.3) return false
        const [lx, lz] = local(p.x, p.z), r = Math.hypot(lx, lz)
        return r < outer(p.y) - 0.1 || p.y > TOP - 1.5
    }

    // muro redondo, puerta, ojo de la escalera, linterna y barandilla del balcón
    confine(p, radius)
    {
        if(Math.abs(p.x - X) > 4.5 || Math.abs(p.z - Z) > 4.5 || p.y > TOP + 3) return
        let [lx, lz] = local(p.x, p.z)
        let r = Math.hypot(lx, lz) || 1e-4, a = Math.atan2(lz, lx)
        if(p.y > TOP - 0.7)
        {
            // arriba: dentro de la linterna, o en el balcón; se cruza por su puerta
            const rel = wrap(a - A0), off = near(a, GATE)
            if(p.y > TOP - 0.2 && r < 1.85)
            {
                if(r < 0.8) r = 0.8
                if(rel > TAU - HATCH - 0.14 && rel < TAU - 0.75) a = A0 - HATCH - 0.14 // no se pisa el hueco por el lado alto
            }
            else if(r < 1.75) r = Math.max(r, 0.98)
            if(r > 1.6 && r < 2.12)
            {
                if(Math.abs(off) < 0.24 && p.y > TOP - 0.2) a = GATE + clamp(off, -0.09, 0.09)
                else r = r < 1.86 ? 1.6 : 2.12
            }
            r = Math.min(r, 2.72)
        }
        else
        {
            const R = outer(p.y), inner = R - WALL, doorway = p.y < BASE + 0.35 && lz > 0 && Math.abs(lx) < 0.6 && this.open > 0.4
            if(r > inner - 0.24 && r < R + radius)
            {
                if(doorway) { lx = clamp(lx, -0.32, 0.32); r = Math.hypot(lx, lz); a = Math.atan2(lz, lx) }
                else r = r < (inner + R) / 2 ? inner - 0.2 : R + radius
            }
            if(r < inner)
            {
                const y = p.y, rel = wrap(a - A0)
                if(y > BASE + 0.45) r = Math.max(r, inner - 0.98 + 0.2) // la barandilla no deja caer al ojo
                else
                {
                    // bajo el arranque de la escalera no se cabe
                    const over = BASE + (rel / TURN + 1) * RISE
                    if(over > y + 0.5 && over < y + 1.85 && r > inner - 1.2) r = inner - 1.2
                }
            }
        }
        const w = world(Math.cos(a) * r, Math.sin(a) * r); p.x = w.x; p.z = w.z
    }

    // para la cámara: cuarto redondo por dentro, y por fuera la torre tapa
    room(p)
    {
        if(!this.inside(p)) return null
        const [lx, lz] = local(p.x, p.z), r = Math.hypot(lx, lz)
        if(p.y > TOP - 0.7) return r < 1.8 ? { x: X, z: Z, round: 1.7, y0: TOP - 2.4, y1: TOP + 2.4 } : null
        return { x: X, z: Z, round: outer(p.y + 2) - WALL - 0.1, y0: BASE + 0.15, y1: Math.min(TOP - 0.3, p.y + 6) }
    }
    blocks(p) { const dx = p.x - X, dz = p.z - Z; return p.y < TOP + 0.1 ? dx * dx + dz * dz < Math.pow(outer(p.y) + 0.25, 2) : p.y < TOP + 3.4 && dx * dx + dz * dz < 4.4 }

    update(dt, elapsed, player)
    {
        this.beam.rotation.y = elapsed * 0.5
        const p = player.position, [lx, lz] = local(p.x, p.z), want = Math.hypot(lx, lz - 2.8) < (this.want ? 2.6 : 1.9) && p.y > 0.6 && p.y < BASE + 1
        if(want !== !!this.want) { this.want = want; this.onDoor?.() }
        this.open += ((want ? 1 : 0) - this.open) * (1 - Math.exp(-dt * 4.5))
        this.door.rotation.y = Math.min(1, this.open) * 1.5
        this.power.value = 0.55 + day.night.value * 0.9 + Math.sin(elapsed * 9) * 0.02
    }
}
