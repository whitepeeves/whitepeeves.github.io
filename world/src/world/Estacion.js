import * as THREE from 'three/webgpu'
import { Luz } from './Luz.js'
import { vec3, texture, color } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { Ambiente } from './Ambiente.js'
import { Interiors } from './Interiors.js'
import { BOX_TOPS, CIRCLE_TOPS, BENCHES } from './estacionMedidas.js'

// La estación (blender/build_estacion.py): seis salas, nave de hierro sobre las vías, puertas que se abren al pasar, luz horneada y colisiones.
//   const estacion = new Estacion({ scene, colliders, x, z, loadModel, loadTexture, loadJson })
//   await estacion.load()                  // fachada, nave y puertas; el interior se carga solo al acercarse
//   estacion.update(dt, player, { night, hour, sun, sunColor }) // night: 0 día … 1 noche; sun: dirección hacia el sol
//   estacion.floorAt(x, z)                 // altura del suelo, o null fuera
//   estacion.room                          // sala en la que está el jugador (para confinar la cámara), o null
const NEAR = 1.9, AWAY = 2.6, SWING = 1.5
// giro con inercia: arranca y frena solo, sin rebotar ni quedarse pegado al tope
export const swing = (o, target, w, dt) => { const d = o.open - target, v = o.speed ?? 0, k = (v + w * d) * dt, e = Math.exp(-w * dt); o.speed = (v - w * k) * e; o.open = Math.min(1, Math.max(0, target + (d + k) * e)); return o.open }

export class Estacion
{
    constructor({ scene, colliders, x = 0, z = 39.1, loadModel, loadTexture, loadJson, simplify = null, luz = null, detail = 1, vuelta = false })
    {
        this.f = vuelta ? -1 : 1 // vuelta: con la fachada al sur en vez de al norte
        Object.assign(this, { scene, colliders, x, z, loadModel, loadTexture, loadJson, simplify, detail })
        this.luz = luz ?? new Luz(loadTexture)
        this.group = new THREE.Group(); this.group.position.set(x, 0, z); if(vuelta) this.group.rotation.y = Math.PI; scene.add(this.group)
        this.doors = []; this.fans = []; this.clocks = []; this.room = null; this.data = null; this.inside = null; this.hour = 10.15
        this.near = this.luz.near
        this.interiorAt = 46; this.furnitureAt = 30; this.simpleAt = 60
    }

    async load()
    {
        const [data, model, ext, nave] = await Promise.all([this.loadJson('estacion'), this.loadModel('estacion'), this.luz.bake('estacion_ext'), this.luz.bake('estacion_nave')])
        this.data = data; this.luz.top = data.top
        this.shell = model.scene
        const parts = [...this.shell.children]
        for(const p of parts) this.luz.dress(p, /nave|Nave/.test(p.name) ? nave : ext, false)
        this.shell.traverse(o => { if(o.isMesh && this.simplify && !/glass|glow|decal/.test(o.material.name)) { const low = this.simplify(o.geometry); if(low) (this.detailed ??= []).push({ o, high: o.geometry, low }) } })
        this.group.add(this.shell)
        const { x, z, f } = this, G = f < 0 ? Math.PI : 0
        data.boxes.forEach(([bx, bz, hw, hd, rot, h], i) => this.colliders.boxes.push({ x: x + bx * f, z: z + bz * f, hw, hd, rot, h, top: BOX_TOPS[i] }))
        data.circles.forEach(([cx, cz, r], i) => this.colliders.circles.push({ x: x + cx * f, z: z + cz * f, r, top: CIRCLE_TOPS[i] }))
        for(const [bx, y, bz, rot] of BENCHES) this.colliders.seats.push({ x: x + bx * f, y, z: z + bz * f, rot: rot + G, ahead: 0.6 })
        this.shell.traverse(o => { if(o.isMesh && /glass/.test(o.material.name) && /techo|nave/i.test(o.parent?.name + o.name)) o.userData.shelter = true }) // el cristal de la nave también para la nieve
        for(const d of data.doors)
        {
            const box = { x: x + d.x * f, z: z + d.z * f, hw: d.w / 2, hd: 0.06, rot: d.rot, h: 0, off: false }
            this.colliders.boxes.push(box); this.doors.push({ ...d, box, open: 0, side: 1, want: false, nodes: [] })
        }
        this.adopt(this.shell); this.hands(); this.air = f > 0 ? new Ambiente(this) : null
    }

    async loadInterior()
    {
        const [model, light] = await Promise.all([this.loadModel('estacion_interior'), this.luz.bake('estacion_int')])
        this.inside = this.luz.dress(model.scene, light, true); this.group.add(this.inside); this.adopt(this.inside)
        this.inside.traverse(o => { if(/^fan_/.test(o.name) && !o.isMesh) this.fans.push(o) })
        const furniture = await this.loadModel('furniture'); this.furnish(furniture.scene)
    }

    // segunda vía: sale de la general por un desvío al este, entra en la nave y muere en una topera; con vagones apartados
    async yard(via)
    {
        const [z1, z2] = this.data.tracks, { x, z } = this, a = 6, b = 37, west = -33, L = this.luz, bend = u => { const t = THREE.MathUtils.clamp((u - a) / (b - a), 0, 1), s = t * t * t * (t * (6 * t - 15) + 10); return z2 + (z1 - z2) * s }
        const samples = []; for(let u = west, s = 0; u < b - 1; u += 0.25) { const p = { u, z: bend(u), s }; if(samples.length) { const q = samples.at(-1); s += Math.hypot(p.u - q.u, p.z - q.z); p.s = s } samples.push(p) }
        const total = samples.at(-1).s, frame = s => { const k = THREE.MathUtils.clamp(s / total * (samples.length - 1), 0, samples.length - 1.001), i = Math.floor(k), p = samples[i], q = samples[i + 1], t = k - i, l = Math.hypot(q.u - p.u, q.z - p.z); return { x: x + p.u + (q.u - p.u) * t, z: z + p.z + (q.z - p.z) * t, tx: (q.u - p.u) / l, tz: (q.z - p.z) / l } }
        via.lay(frame, total, { skip: s => Math.abs(frame(s).z - z - z1) < 2.35, weeds: 2.4 })
        via.single('topera', x + west + 0.4, z + z2, Math.PI); via.single('cambio', x + 31.5, z + z1 + 2.5, Math.PI)
        // suelo de la playa de vías, entre los dos andenes: balasto viejo y apelmazado
        const old = new THREE.MeshStandardNodeMaterial({ color: '#d3c8ba', roughness: 1 }), ground = new THREE.PlaneGeometry(74, 8.6), gu = ground.attributes.uv
        for(let i = 0; i < gu.count; i++) gu.setXY(i, gu.getX(i) * 74 * 0.41, gu.getY(i) * 8.6 * 0.41)
        old.map = L.map('st_ballast', 'a', true); old.normalMap = L.map('st_ballast', 'n'); ground.rotateX(-Math.PI / 2); const floor = new THREE.Mesh(ground, old); floor.position.set(3, 0.05, (z1 + z2) / 2); floor.receiveShadow = true; this.group.add(floor)
        const [model, light] = await Promise.all([this.loadModel('mercancias'), L.bake('estacion_mercancias')]); L.dress(model.scene, light, false)
        const pick = names => { const g = new THREE.Group(); for(const n of names) { const o = model.scene.getObjectByName(n); if(o) g.add(o.clone(true)) } return g }
        for(const [names, u, turn] of [[['cerrado', 'ejeA_1', 'ejeA_2'], -26.4, 0], [['abierto', 'ejeB_1', 'ejeB_2'], -17.7, 0], [['cerrado', 'ejeA_1', 'ejeA_2'], -9, Math.PI]])
        {
            const g = pick(names); g.position.set(u, 0.3, z2); g.rotation.y = turn; this.group.add(g); this.colliders.boxes.push({ x: x + u, z: z + z2, hw: 4.3, hd: 1.4, rot: 0, h: 3.6 })
        }
    }

    // agujas de todos los relojes: marcan la hora del juego
    hands()
    {
        // esferas de opalina con luz detrás: se leen a contraluz y de noche
        const [u0, v0, u1, v1] = [0.80127, 0.70752, 0.956543, 0.862793], print = this.luz.map('st_atlas', 'a', true), opal = new THREE.MeshStandardNodeMaterial({ map: print, roughness: 0.35 }), face = texture(print).rgb; opal.emissiveNode = face.mul(color('#fff0d2')).mul(this.luz.lampsOut.mul(0.75).add(0.2)); opal.userData.snow = false
        const disc = new THREE.CircleGeometry(1, 48), du = disc.attributes.uv; for(let i = 0; i < du.count; i++) du.setXY(i, u0 + (u1 - u0) * (0.5 + (du.getX(i) - 0.5) * 0.984), 1 - (v0 + (v1 - v0) * (0.5 + (du.getY(i) - 0.5) * 0.984)))
        const ink = new THREE.MeshStandardNodeMaterial({ color: '#17120d', roughness: 0.5 }), blade = (w, l) => { const g = new THREE.BoxGeometry(w, l * 1.18, 0.008); g.translate(0, l * 0.41, 0); return g }
        for(const [x, y, z, ry, r, inside] of this.data.clocks)
        {
            const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry
            const h = new THREE.Mesh(blade(r * 0.075, r * 0.5), ink), m = new THREE.Mesh(blade(r * 0.05, r * 0.8), ink); h.position.z = 0.004; m.position.z = 0.012; const f = new THREE.Mesh(disc, opal); f.scale.setScalar(r * 1.04); f.position.z = -0.004; g.add(f, h, m); this.group.add(g); this.clocks.push({ g, h, m, inside })
        }
    }

    // hojas de puerta: nodos con el origen en la bisagra
    adopt(root) { for(const d of this.doors) for(const l of d.leaves) { const node = root.getObjectByName(l.node); if(node) d.nodes.push({ node, dir: l.dir }) } }

    // muebles escaneados (los mismos de las casas), cada uno con la luz que le toca en su sitio
    furnish(library)
    {
        library.updateMatrixWorld(true)
        const items = new Map(), holder = this.furniture = new THREE.Group(); this.group.add(holder)
        for(const piece of library.children)
        {
            const parts = [], box = new THREE.Box3()
            piece.traverse(o => { if(!o.isMesh) return; o.geometry.computeBoundingBox(); parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)) })
            const c = box.getCenter(new THREE.Vector3()); items.set(piece.name, { parts, size: box.getSize(new THREE.Vector3()), shift: new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z) })
        }
        for(const p of this.data.props)
        {
            const it = items.get(p.n); if(!it) { console.warn('estación: falta el mueble', p.n); continue }
            const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.ry; g.scale.setScalar(p.s); holder.add(g)
            // sillas y butacas: también se sienta uno
            if(/chair|stool|bench$|sofa/i.test(p.n))
            {
                it.seat ??= Interiors.prototype.sitting.call(null, { size: it.size, parts: it.parts.map(q => ({ geometry: q.geometry, matrix: it.shift.clone().multiply(q.matrix) })) })
                const a = p.ry + it.seat.face + (this.f < 0 ? Math.PI : 0); for(const u of /bench/.test(p.n) ? [-0.35, 0.35] : [0]) this.colliders.seats.push({ x: this.x + p.x * this.f + Math.cos(a) * u, y: p.y + it.seat.top * p.s, z: this.z + p.z * this.f - Math.sin(a) * u, rot: a, ahead: 0.55 })
            }
            for(const part of it.parts)
            {
                const s = part.material, m = new THREE.MeshStandardNodeMaterial()
                for(const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'side']) if(s[k] !== undefined && s[k] !== null) m[k] = s[k]
                m.color.copy(s.color); if(s.transparent || s.alphaTest) m.alphaTest = 0.4
                this.luz.lit(m, uniform(new THREE.Vector3(...(p.l ?? [0.8, 0.5, 0.4]).map(v => Math.min(1, v * 1.3)))), true, false)
                const mesh = new THREE.Mesh(part.geometry, m); mesh.matrixAutoUpdate = false; mesh.matrix.multiplyMatrices(it.shift, part.matrix); mesh.receiveShadow = true; g.add(mesh)
            }
        }
    }

    floorAt(x, z)
    {
        if(!this.data) return null
        const lx = (x - this.x) * this.f, lz = (z - this.z) * this.f
        for(const [x0, x1, z0, z1, a, b] of this.data.floors) if(lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) return a === b ? a : a + (b - a) * (lx - x0) / (x1 - x0)
        return null
    }

    update(dt, player, { night = 0, hour = null, sun = null, sunColor = null } = {})
    {
        if(!this.data) return
        const p = player.position, lx = (p.x - this.x) * this.f, lz = (p.z - this.z) * this.f, far = Math.hypot(Math.max(0, Math.abs(lx) - 21), Math.max(0, Math.abs(lz + 3) - 6))
        const close = far < this.interiorAt, show = close && !!this.inside
        this.luz.night(night, this.near.value + ((show ? THREE.MathUtils.smoothstep(this.interiorAt - far, 0, 12) : 0) - this.near.value) * Math.min(1, dt * 4))
        if(sun) this.luz.sun.value.copy(sun); if(sunColor) this.luz.sunColor.value.copy(sunColor)
        if(close && !this.asked) { this.asked = true; this.loadInterior().catch(e => { this.asked = false; console.warn('interior de la estación', e) }) }
        if(this.inside) this.inside.visible = show; if(this.furniture) this.furniture.visible = far < this.furnitureAt
        const simple = far > this.simpleAt
        if(this.detailed && simple !== this.simple) { this.simple = simple; for(const e of this.detailed) e.o.geometry = simple ? e.low : e.high }
        this.hour = hour ?? (this.hour + dt / 3600) % 24
        const minute = this.hour % 1, tick = Math.floor(minute * 60) / 60; for(const c of this.clocks) { c.g.visible = c.inside ? show : far < 90; c.m.rotation.z = -tick * Math.PI * 2; c.h.rotation.z = -(this.hour % 12) / 12 * Math.PI * 2 }
        this.air?.update(dt, p, far, night)

        for(const d of this.doors)
        {
            if(!d.nodes.length) continue
            // en los ejes de la puerta: u a lo largo de la hoja, v hacia un lado u otro
            const dx = lx - d.x, dz = lz - d.z, c = Math.cos(d.rot), s = Math.sin(d.rot), u = dx * c - dz * s, v = dx * s + dz * c
            const reach = Math.hypot(Math.max(0, Math.abs(u) - d.w / 2), v), level = p.y > 0.3 && p.y < 2.6, want = level && reach < (d.want ? AWAY : NEAR)
            if(want !== d.want) { if(want && d.open < 0.05) d.side = Math.sign(v) || 1; d.want = want; this.onDoor?.(d, want) }
            if(!want && d.open < 0.001) { d.box.off = false; continue }
            // se abre con decisión y se cierra despacio, como con un cierrapuertas; una hoja va un pelo detrás de la otra
            d.nodes.forEach((l, i) =>
            {
                l.open ??= 0; l.wait = l.want === want ? Math.max(0, (l.wait ?? 0) - dt) : i * (want ? 0.09 : 0.16); l.want = want
                if(l.wait <= 0) swing(l, want ? 1 : 0, want ? 5.6 : l.open < 0.12 ? 4.2 : 2.7, dt); l.node.rotation.y = d.side * l.dir * SWING * l.open
            })
            d.open = Math.max(...d.nodes.map(l => l.open)); if(!want && d.open < 0.004) { d.open = 0; for(const l of d.nodes) { l.open = l.speed = 0; l.node.rotation.y = 0 } }
            d.box.off = d.open > 0.35 || (d.open > 0.02 && reach < 0.45)
        }
        for(const f of this.fans) f.rotation.y += dt * 2.4
        const r = this.data.rooms.find(q => lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1)
        // mismo formato que las casas de Interiors.js, para CameraRig.room
        if(r?.id !== this.roomId) { this.roomId = r?.id; this.room = r ? { id: r.id, x: this.x + (r.x0 + r.x1) / 2 * this.f, z: this.z + (r.z0 + r.z1) / 2 * this.f, rot: 0, hx: (r.x1 - r.x0) / 2 - 0.12, hz: (r.z1 - r.z0) / 2 - 0.12, y0: r.y0 + 0.12, y1: r.y1 - 0.15 } : null }
    }
}
