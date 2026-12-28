import * as THREE from 'three/webgpu'
import { dot, normalize, normalWorld, positionWorld, materialColor, texture, uv, vec2, vec3, float, time, smoothstep, mix, color, positionLocal, sin, hash, instanceIndex, attribute } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'
import { loadModel } from './glb.js'
import { levelsOf, onFace } from './houses.js'
import { Estancia } from './amueblar.js'
import { carve } from './carve.js'
import { farGeometry } from './lod.js'
import { fromLibrary, dress } from './materials.js'
import { mulberry32 } from './shapes.js'
import { reach } from './Chunks.js'


// Casas en las que se puede entrar. A cada una se le recorta la puerta (que pasa a ser una hoja con bisagras),
// se le abren los cristales y se le construyen dentro las habitaciones, con su escalera y su piso de arriba (houses.js dice cómo es
// cada planta). Los muebles los coloca amueblar.js: modelos CC0 de Poly Haven y el ajuar de blender/build_ajuar.py.
export class Interiors
{
    constructor({ scene, colliders, assets, sun, noises })
    {
        this.scene = scene; this.colliders = colliders; this.assets = assets; this.perlin = noises.perlin
        this.houses = []; this.kits = new Map(); this.shells = new Map()
        this.current = null
        // luz de lámparas y lumbres: se suma en el propio material, así no la paga el resto del mundo
        this.lights = Array.from({ length: 4 }, (_, k) => ({ position: uniform(new THREE.Vector3(0, -60, 0)), color: uniform(new THREE.Color(k < 2 ? '#ffd3a0' : '#ff8238')), power: uniform(0), wide: uniform(70) }))
        this.glassNear = new THREE.MeshStandardNodeMaterial({ color: '#cfdcdc', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false })
        this.glassNear.emissive = new THREE.Color('#ffb45e'); this.glassNear.emissiveIntensity = 0.06
        this.library = new Map()
    }

    // material de interior, con la iluminación de dentro; tint: color de la casa (papel pintado, zócalo…)
    inside(name, repeat = 1, tint = null)
    {
        const key = name + repeat + (tint ?? '')
        if(!this.library.has(key))
        {
            const plain = { loza: [0.2, 0, '#f4f1ea'], liso: [0.7, 0, '#ffffff'] }[name]; let m
            if(name === 'vidrio') { m = new THREE.MeshStandardNodeMaterial({ color: '#e9f2f2', roughness: 0.08, transparent: true, opacity: 0.42, depthWrite: false }) }
            else if(name === 'llama') { m = new THREE.MeshBasicNodeMaterial({ color: '#ffc061' }); m.vertexColors = false; m.colorNode = color('#ffb54d').mul(2.4); this.library.set(key, m); return m }
            else m = plain ? new THREE.MeshStandardNodeMaterial({ color: plain[2], roughness: plain[0] }) : fromLibrary(name, { repeat })
            if(name === 'st_brass') { m.metalness = 0.75; m.roughness = 0.85 }
            if(/^(tela|terciopelo|colcha|mantel|rug|canvas)$/.test(name)) m.side = THREE.DoubleSide
            if(tint) m.color.set(tint); if(name === 'madera' && tint) m.color.multiplyScalar(1.45)
            m.vertexColors = true; this.lamplight(m, true)
            this.library.set(key, m)
        }
        return this.library.get(key)
    }

    lamplight(material, shaded)
    {
        const albedo = materialColor.rgb.mul(shaded ? attribute('color', 'vec3') : 1)
        let sum = vec3(0)
        for(const l of this.lights)
        {
            const to = l.position.sub(positionWorld), d2 = dot(to, to), facing = dot(normalize(to), normalWorld).mul(0.8).add(0.2).max(0)
            sum = sum.add(l.color.mul(l.power).mul(facing.div(d2.add(0.6)).add(0.028)).mul(smoothstep(l.wide, l.wide.mul(0.23), d2))) // y algo de rebote
        }
        const own = material.emissiveMap ? texture(material.emissiveMap).rgb.mul(material.emissive.getHex() ? 1.5 : 0) : vec3(0)
        material.emissiveNode = albedo.mul(sum).add(own)
        material.aoNode = float(0.5) // bajo techo llega menos cielo
    }

    // ── recorte de la casa ──
    boxesFor(plan, material = null)
    {
        const { floor, door } = plan, cut = plan.cut ?? -0.115, boxes = [], front = plan.front ?? plan.D / 2, half = door.w / 2 - 0.004, top = floor + door.h - 0.012
        const zone = (x0, x1) => ({ min: [x0, floor + 0.05, front - 0.55], max: [x1, top, front + 0.32], keep: !plan.hoja || plan.hoja.test(material?.userData.lib ?? material?.name ?? '') })
        if(door.double) boxes.push(zone(door.u - half, door.u), zone(door.u, door.u + half)); else boxes.push(zone(door.u - half, door.u + half))
        for(const l of levelsOf(plan))
        {
            if(l.round)
            {
                const q = l.top * 0.7; boxes.push({ min: [-q, l.floor + 0.02, -q], max: [q, l.ceil, q] })
                const side = l.windows.side; if(side) for(const s of [-1, 1]) boxes.push({ min: [s < 0 ? -2.42 : 1.6, side[0], -side[2] / 2], max: [s < 0 ? -1.6 : 2.42, side[1], side[2] / 2] })
                for(const f of ['front', 'back']) for(const [u, w, y0, y1] of l.windows[f] ?? []) { const s = f === 'front' ? 1 : -1; boxes.push({ min: [u - w / 2, y0, s > 0 ? 1.2 : -2.5], max: [u + w / 2, y1, s > 0 ? 2.5 : -1.2] }) }
                continue
            }
            // el hueco; bajo cubierta, a tajadas que siguen al tejado. Entre pisos se quita también el forjado del modelo
            const y0 = l.level ? plan.ceil + 0.01 : l.floor + 0.02
            if(l.under)
            {
                const N = 15, x = l.axis === 'x', y1 = l.under(0) + 0.05; boxes.push({ min: [-l.hx, y0, -l.hz], max: [l.hx, l.floor + 0.3, l.hz] })
                for(let k = 0; k < N; k++) { const a = l.floor + 0.3 + (y1 - l.floor - 0.3) * k / N, b = l.floor + 0.3 + (y1 - l.floor - 0.3) * (k + 1) / N, m = (a + b) / 2; let s = x ? l.hz : l.hx; while(s > 0 && l.under(s) < m) s -= 0.03; if(s > 0.05) boxes.push(x ? { min: [-l.hx, a, -s], max: [l.hx, b, s] } : { min: [-s, a, -l.hz], max: [s, b, l.hz] }) }
            }
            else boxes.push({ min: [-l.hx, y0, -l.hz], max: [l.hx, l.ceil + 0.03, l.hz] })
            for(const f of Object.keys(l.windows)) for(const [u, w, a0, a1] of l.windows[f])
            {
                const a = onFace(l, f, u - w / 2 + 0.03, cut), b = onFace(l, f, u + w / 2 - 0.03, -0.6)
                boxes.push({ min: [Math.min(a[0], b[0]), a0 + 0.03, Math.min(a[1], b[1])], max: [Math.max(a[0], b[0]), a1 - 0.03, Math.max(a[1], b[1])] })
            }
        }
        return boxes
    }

    // separa los cristales de las ventanas con habitación detrás (transparentes de cerca) del resto (siempre encendidos)
    splitGlass(geometry, tests)
    {
        const near = tests.map(() => []), other = [], ix = geometry.index.array, p = geometry.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3()
        const spots = tests.map(({ plan }) => levelsOf(plan).flatMap(l => l.round ? [...(l.windows.side ? [[-2.2, 0], [2.2, 0]].map(([x, z]) => [x, z, l.windows.side[0], l.windows.side[1], 0.7]) : []), ...['front', 'back'].flatMap(f => (l.windows[f] ?? []).map(([, , a, b]) => [0, f === 'front' ? 2.1 : -2.1, a, b, 0.7]))] : Object.keys(l.windows).flatMap(f => l.windows[f].map(([u, w, a, b]) => [...onFace(l, f, u, 0), a, b, w / 2 + 0.12]))))
        for(let t = 0; t < ix.length; t += 3)
        {
            c.set(0, 0, 0); for(let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, ix[t + k]))
            c.divideScalar(3)
            const at = tests.findIndex(({ toHouse }, i) => { v.copy(c).applyMatrix4(toHouse); return spots[i].some(([x, z, a, b, r]) => Math.abs(v.x - x) < r + 0.25 && Math.abs(v.z - z) < r + 0.25 && v.y > a - 0.15 && v.y < b + 0.15) })
            ;(at < 0 ? other : near[at]).push(ix[t], ix[t + 1], ix[t + 2])
        }
        const make = (list) => { if(!list.length) return null; const g = new THREE.BufferGeometry(); for(const [n, a] of Object.entries(geometry.attributes)) g.setAttribute(n, a); g.setIndex(list); return g }
        return [near.map(make), make(other)]
    }

    // prepara las mallas de un modelo (compartido entre casas iguales)
    kit(key, model, entries)
    {
        if(this.kits.has(key)) return this.kits.get(key)
        model.updateMatrixWorld(true)
        const base = model.matrixWorld.clone().invert(), kit = []
        model.traverse(o =>
        {
            if(!o.isMesh || o.isInstancedMesh) { kit.push(null); return }
            const local = base.clone().multiply(o.matrixWorld)
            if(o.material.name.startsWith('window_glow'))
            {
                const [near, other] = this.splitGlass(o.geometry, entries.map(e => ({ plan: e.plan, toHouse: e.toHouse.clone().multiply(local) })))
                kit.push({ glass: true, near, other }); return
            }
            const { body, parts } = carve(o.geometry, entries.map(e => ({ toHouse: e.toHouse.clone().multiply(local), boxes: this.boxesFor(e.plan, o.material) })))
            if(body) body.userData.far = farGeometry(o.geometry) ?? o.geometry
            kit.push({ body, leaves: parts, local })
        })
        this.kits.set(key, kit)
        return kit
    }

    // model: objeto con las mallas; entries: casas que contiene [{ plan, toHouse, x, y, z, rot }] (x, y, z, rot en el mundo)
    adopt(key, group, model, entries)
    {
        const kit = this.kit(key, model, entries), list = []
        model.traverse(o => list.push(o))
        const doors = entries.map(e =>
        {
            const plan = e.plan, front = plan.front ?? plan.D / 2, d = plan.door
            const home = new THREE.Group(); home.position.set(e.x, e.y ?? 0, e.z); home.rotation.y = e.rot; this.scene.add(home); home.updateMatrixWorld(true)
            const hinges = (d.double ? [-1, 1] : [-1]).map(s => { const p = new THREE.Group(); p.position.set(d.u + s * d.w / 2, 0, front + 0.02); p.userData.side = s; home.add(p); return p })
            return { e, plan, home, hinges, open: 0, want: false, spots: null }
        })
        list.forEach((o, i) =>
        {
            const k = kit[i]; if(!k) return
            if(k.glass)
            {
                const holder = o.parent
                k.near.forEach((g, h) =>
                {
                    if(!g) return
                    // de lejos, un cristal encendido; de cerca se ve la habitación
                    const pane = new THREE.Mesh(g, o.material); pane.userData.swap = { near: this.glassNear, far: o.material }; pane.renderOrder = 5
                    holder.add(pane); pane.position.copy(o.position); pane.quaternion.copy(o.quaternion); pane.scale.copy(o.scale)
                    pane.castShadow = false; (doors[h].panes ??= []).push(pane)
                })
                if(k.other) o.geometry = k.other; else o.visible = false
                return
            }
            if(k.body) o.geometry = k.body; else o.visible = false
            k.leaves.forEach((leaves, h) => leaves.forEach((g, n) =>
            {
                if(!g || !doors[h].hinges[n]) return
                const leaf = new THREE.Mesh(g, o.material), pivot = doors[h].hinges[n]
                leaf.castShadow = leaf.receiveShadow = true
                // de la malla a la casa, y de la casa a la bisagra
                const m = doors[h].e.toHouse.clone().multiply(k.local)
                m.premultiply(new THREE.Matrix4().makeTranslation(-pivot.position.x, -pivot.position.y, -pivot.position.z))
                m.decompose(leaf.position, leaf.quaternion, leaf.scale)
                pivot.add(leaf)
            }))
        })
        for(const h of doors) { this.walls(h); this.houses.push(h) }
        return doors
    }

    // casa levantada en el juego: g es su grupo, ya con sus mallas puestas. vida: [oficio de abajo, el de arriba]
    settle(g, plan, vida, at = null)
    {
        g.updateMatrixWorld(true); const p = at ? new THREE.Vector3(at[0], 0, at[1]).applyMatrix4(g.matrixWorld) : g.position, m = at ? new THREE.Matrix4().makeTranslation(-at[0], 0, -at[1]) : new THREE.Matrix4()
        return { plan, toHouse: m, x: p.x, y: g.position.y, z: p.z, rot: g.rotation.y, vida }
    }
    enter(g, entries) { const e = [entries].flat(); return this.adopt(`${e[0].plan.id}@${e[0].x.toFixed(1)},${e[0].z.toFixed(1)}`, g, g, e) }

    // una casa que se desmonta: fuera su cuarto, sus muebles y sus paredes
    quita(x, z)
    {
        const i = this.houses.findIndex(h => Math.hypot(h.e.x - x, h.e.z - z) < 0.1); if(i < 0) return; const h = this.houses[i], W = h.plan.W / 2 + 0.6, D = h.plan.D / 2 + 0.6, en = (o) => { const [a, b] = h.local(o.x, o.z); return Math.abs(a) < W && Math.abs(b) < D }
        this.houses.splice(i, 1); this.celdas = null; h.work = null; if(this.current === h) this.current = null; h.home.removeFromParent(); h.interior?.removeFromParent(); const C = this.colliders; C.remove([...C.boxes.filter(en), ...C.circles.filter(o => !o.soft && en(o)), ...C.seats.filter(en)])
    }

    // paredes con hueco para la puerta, hoja (sólida mientras está cerrada)
    walls(h)
    {
        const { plan, e } = h, cos = Math.cos(e.rot), sn = Math.sin(e.rot), d = plan.door, top = (e.y ?? 0) + plan.ceil + 2.4, base = e.y ?? 0; h.levels = levelsOf(plan)
        const world = (x, z) => ({ x: e.x + x * cos + z * sn, z: e.z - x * sn + z * cos })
        h.world = world
        h.local = (x, z) => { const dx = x - e.x, dz = z - e.z; return [dx * cos - dz * sn, dx * sn + dz * cos] }
        const box = (x, z, hw, hd, extra = {}) => { const b = { ...world(x, z), hw, hd, rot: e.rot, h: top, ...extra }; this.colliders.boxes.push(b); return b }
        const W = plan.W / 2, D = plan.D / 2, a = d.u - d.w / 2 - 0.03, b = d.u + d.w / 2 + 0.03, T = 0.13
        if(plan.round)
        {
            // torre: muro en tramos rectos alrededor, salvo la puerta
            const n = 20, R = plan.round + 0.24
            for(let k = 0; k < n; k++)
            {
                const an = (k + 0.5) / n * Math.PI * 2, x = Math.sin(an) * R, z = Math.cos(an) * R
                if(z > 0 && Math.abs(x) < d.w / 2 + 0.36) continue
                const p = world(x, z)
                this.colliders.boxes.push({ ...p, hw: R * Math.PI / n + 0.02, hd: 0.2, rot: e.rot + an, h: top })
            }
            for(const s of [-1, 1]) box(s * (d.w / 2 + 0.2), plan.front - 0.1, 0.17, 0.28)
        }
        else
        {
            box(-W + T, 0, T, D); box(W - T, 0, T, D); box(0, -D + T, W, T)
            box((-W + a) / 2, D - T, (a + W) / 2, T); box((W + b) / 2, D - T, (W - b) / 2, T)
        }
        h.leaf = box(d.u, (plan.front ?? D) - 0.02, d.w / 2, 0.07)
        if(plan.porch)
        {
            const [x0, x1, depth] = plan.porch, edge = D + depth - 0.12
            if(plan.theme === 'comedor') for(const s of [-1, 1]) box(s * 2.32, edge, 1.34, 0.07, { h: 0 })
        }
        // cada piso: sitio de la lámpara y hasta dónde llega la cámara
        h.places = h.levels.map(l =>
        {
            const c = world(0, 0), m = 0.12, r = { x: e.x, z: e.z, rot: e.rot, hx: (l.under && l.axis === 'z' ? Math.min(l.hx, l.stand + 0.25) : l.hx) - m, hz: (l.under && l.axis === 'x' ? Math.min(l.hz, l.stand + 0.25) : l.hz) - m, y0: base + l.floor + 0.12, y1: base + l.ceil - m }; if(l.under) { r.axis = l.axis; r.under = s => base + l.under(s) - 0.34 }
            return { lamp: new THREE.Vector3(c.x, base + l.ceil - 0.75, c.z), room: r }
        })
        if(h.levels[1])
        {
            const [lo, up] = h.levels, st = up.st, R = st.rect, y = base + up.floor, hole = { x0: R.x0, x1: R.x1, z0: R.z0, z1: R.z1 }
            // peldaños
            for(let k = 0; k < st.n; k++) { const a = st.run / st.n, t = (k + 0.5) * a * st.dir, sx = st.along === 'x'; box(st.x + (sx ? t : 0), st.z + (sx ? 0 : t), sx ? a / 2 + 0.01 : st.w / 2, sx ? st.w / 2 : a / 2 + 0.01, { h: 0, top: base + st.y0 + (k + 1) * st.rise / st.n, stair: true }) }
            // suelo de arriba, alrededor del hueco
            const X = up.hx + 0.2, Z = up.hz + 0.2, slab = (x0, x1, z0, z1) => { if(x1 - x0 > 0.02 && z1 - z0 > 0.02) box((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, { h: 0, top: y, base: y - 0.2, head: 1.35 }) }
            slab(-X, hole.x0, -Z, Z); slab(hole.x1, X, -Z, Z); slab(hole.x0, hole.x1, -Z, hole.z0); slab(hole.x0, hole.x1, hole.z1, Z)
            // barandilla en los lados abiertos, menos por donde se llega
            const quit = 0.5, last = st.dir > 0 ? -1 : 1, rail = (x, z, hw, hd) => box(x, z, hw, hd, { h: 0, base: y - 0.05, stair: true }), mx = (hole.x0 + hole.x1) / 2, mz = (hole.z0 + hole.z1) / 2
            h.rails = []
            const side = (axis, sign) => { const long = axis === 'x' ? hole.z1 - hole.z0 : hole.x1 - hole.x0; h.rails.push([axis, sign]); axis === 'x' ? rail(sign > 0 ? hole.x1 + 0.03 : hole.x0 - 0.03, mz + (st.along === 'z' ? last * quit / 2 : 0), 0.03, (long - (st.along === 'z' ? quit : 0)) / 2) : rail(mx + (st.along === 'x' ? last * quit / 2 : 0), sign > 0 ? hole.z1 + 0.03 : hole.z0 - 0.03, (long - (st.along === 'x' ? quit : 0)) / 2, 0.03) }
            if(st.along === 'x') { side('z', 1); if(Math.abs(st.x) < up.hx - 0.4) side('x', -st.dir) } else { side('x', st.x > 0 ? -1 : 1); if(up.round || Math.abs(st.z) < up.hz - 0.4) side('z', -st.dir); if(plan.stairs.chord && !up.round && up.hx - Math.abs(st.x) - st.w / 2 > 0.28) side('x', st.x > 0 ? 1 : -1) }
            // donde el tejado baja, no se pasa (menos por la escalera)
            if(up.under) for(const s of [-1, 1])
            {
                const a = up.stand + 0.3, b = (up.axis === 'x' ? up.hz : up.hx) + 0.2, L = (up.axis === 'x' ? up.hx : up.hz) + 0.2, cuts = [[-L, L]], clear = up.axis === 'x' ? [hole.x0 - 0.1, hole.x1 + 0.1] : [hole.z0 - 0.1, hole.z1 + 0.1], meets = up.axis === 'x' ? s * hole.z1 > a || s * hole.z0 > a : s * hole.x1 > a || s * hole.x0 > a
                const spans = meets ? [[-L, clear[0]], [clear[1], L]] : cuts
                for(const [p, q] of spans) if(q - p > 0.1) up.axis === 'x' ? box((p + q) / 2, s * (a + b) / 2, (q - p) / 2, (b - a) / 2, { h: 0, base: y - 0.05 }) : box(s * (a + b) / 2, (p + q) / 2, (b - a) / 2, (q - p) / 2, { h: 0, base: y - 0.05 })
            }
            h.shaft = { hole, y }
            for(const p of h.places) p.room.slab = { y: base + up.floor - 0.1, ...hole }
        }
        Object.defineProperty(h, 'room', { get() { return h.places[h.storey ?? 0].room } }); Object.defineProperty(h, 'lamp', { get() { return h.places[h.storey ?? 0].lamp } })
        h.door = world(d.u, (plan.front ?? D))
    }

    // altura del piso de la casa, del porche o de los escalones; null fuera
    floorAt(x, z, level = null)
    {
        // por cuadros de 32 m: con doscientas casas, mirarlas todas en cada pisada salía caro
        if(this.celdas?.n !== this.houses.length) { const C = this.celdas = new Map(); C.n = this.houses.length; for(const h of this.houses) { const r = h.far ??= Math.max(9, Math.max(h.plan.W, h.plan.D) / 2 + 3); for(let i = Math.floor((h.e.x - r) / 32); i <= Math.floor((h.e.x + r) / 32); i++) for(let j = Math.floor((h.e.z - r) / 32); j <= Math.floor((h.e.z + r) / 32); j++) { const k = i * 4096 + j; (C.get(k) ?? C.set(k, []).get(k)).push(h) } } }
        const cerca = this.celdas.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)); if(!cerca) return null
        for(const h of cerca)
        {
            const far = h.far ??= Math.max(9, Math.max(h.plan.W, h.plan.D) / 2 + 3); if(Math.abs(x - h.e.x) > far || Math.abs(z - h.e.z) > far) continue
            if(level !== null && (level - (h.e.y ?? 0) > 8 || level - (h.e.y ?? 0) < -3)) continue
            const [lx, lz] = h.local(x, z), { plan } = h, y = h.e.y ?? 0, D = plan.front ?? plan.D / 2, d = plan.door
            if(Math.abs(lx) < plan.W / 2 - 0.1 && Math.abs(lz) < plan.D / 2 - 0.02 && (!plan.round || Math.hypot(lx, lz) < plan.round + 0.1)) return y + plan.floor
            const side = Math.abs(lx - d.u) < d.w / 2 + 0.32
            if(plan.porch)
            {
                const [x0, x1, depth, level] = plan.porch
                if(lx > x0 && lx < x1 && lz >= D - 0.1 && lz < D + depth)
                    return y + (level < plan.floor - 0.1 && side ? Math.max(level, plan.floor - Math.max(0, lz - D - 0.4) / 0.7 * (plan.floor - level)) : level)
                if(side && lz >= D + depth && lz < D + depth + 0.85) return y + level * (1 - (lz - D - depth) / 0.85)
            }
            else if(side && lz >= D - 0.1 && lz < D + 1.15) return y + plan.floor * Math.min(1, 1 - (lz - D - 0.42) / 0.73)
        }
        return null
    }

    // ── cascarón: suelo, paredes, techo y escalera de una planta. Las piezas van por papeles (pared, zócalo, suelo…) y cada casa les pone tela
    shell(l)
    {
        if(this.shells.has(l)) return this.shells.get(l)
        const { t, hx, hz, floor, ceil } = l, parts = new Map(), R = l.st?.rect, holeUp = l.level === 0 && R, holeDown = l.level === 1 && R, LOW = floor + 0.95
        const add = (name, p, n, uvs, shade) =>
        {
            if(!parts.has(name)) parts.set(name, { p: [], n: [], u: [], c: [], i: [] })
            const g = parts.get(name), b = g.p.length / 3
            p.forEach((q, k) => { g.p.push(...q); g.n.push(...n); g.u.push(...uvs[k]); const s = shade[k]; g.c.push(s, s * 0.985, s * 0.96) })
            const e1 = p[1].map((v, k) => v - p[0][k]), e2 = p[2].map((v, k) => v - p[0][k])
            const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
            if(c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0) g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else g.i.push(b, b + 2, b + 1, b, b + 3, b + 2)
        }
        const over = (x, z) => l.under ? Math.min(ceil, l.under(l.axis === 'x' ? z : x)) : ceil
        // oclusión: los rincones quedan en penumbra
        const occ = (x, y, z) =>
        {
            const f = (d) => 0.56 + 0.44 * Math.min(1, Math.max(0, d) / 0.95) ** 0.6
            if(l.round) return f(y - floor) * f(ceil - y) * 0.95
            const list = [hx - x, hx + x, hz - z, hz + z, y - floor, over(x, z) - y].map(Math.abs).sort((a, b) => a - b)
            return f(list[1]) * f(list[2])
        }
        const cuts = (a, b, marks, step = 0.6) => { const s = [...new Set([a, b, ...marks.filter(v => v > a + 1e-4 && v < b - 1e-4)])].sort((p, q) => p - q), out = [s[0]]; for(let i = 1; i < s.length; i++) { const n = Math.ceil((s[i] - s[i - 1]) / step); for(let k = 1; k <= n; k++) out.push(s[i - 1] + (s[i] - s[i - 1]) * k / n) } return out }
        // pared con huecos, en cuadrícula; roof(u): hasta dónde sube
        const wall = (width, place, normal, holes, roof = null) =>
        {
            const us = cuts(-width / 2, width / 2, [...holes.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2]), 0], roof ? 0.25 : 0.6), ys = cuts(floor, ceil, [LOW, ...holes.flatMap(h => [h[2], h[3]])])
            for(let i = 0; i < us.length - 1; i++) for(let j = 0; j < ys.length - 1; j++)
            {
                const cu = (us[i] + us[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2, a = roof ? roof(us[i]) : 99, b = roof ? roof(us[i + 1]) : 99
                if(holes.some(h => Math.abs(cu - h[0]) < h[1] / 2 && cy > h[2] && cy < h[3]) || ys[j] >= Math.max(a, b) - 1e-3) continue
                const q = [[us[i], Math.min(a, ys[j])], [us[i + 1], Math.min(b, ys[j])], [us[i + 1], Math.min(b, ys[j + 1])], [us[i], Math.min(a, ys[j + 1])]], pts = q.map(([u, y]) => { const [x, z] = place(u, 0); return [x, y, z] })
                add(cy < LOW ? 'bajo' : 'pared', pts, normal(cu), q.map(([u, y]) => [u * 0.5, y * 0.5]), pts.map(p => occ(...p)))
            }
            // jambas, dintel y alféizar
            for(const [u, w, a, b, deep] of holes)
            {
                const n0 = normal(u), depth = deep ?? t - 0.02
                const quad = (u0, ya, u1, yb, nn, mat = 'pared') => { const A = place(u0, 0), B = place(u1, 0), C = place(u1, depth), E = place(u0, depth); add(mat, [[A[0], ya, A[1]], [B[0], yb, B[1]], [C[0], yb, C[1]], [E[0], ya, E[1]]], nn, [[u0 * 0.5, ya * 0.5], [u1 * 0.5, yb * 0.5], [u1 * 0.5 + depth * 0.5, yb * 0.5], [u0 * 0.5 + depth * 0.5, ya * 0.5]], [0.85, 0.85, 1, 1]) }
                const side = place(1, 0), zero = place(0, 0), tx = side[0] - zero[0], tz = side[1] - zero[1], len = Math.hypot(tx, tz)
                quad(u - w / 2, a, u - w / 2, b, [tx / len, 0, tz / len]); quad(u + w / 2, a, u + w / 2, b, [-tx / len, 0, -tz / len])
                quad(u - w / 2, b, u + w / 2, b, [0, -1, 0]); if(a > floor + 0.05) quad(u - w / 2, a, u + w / 2, a, [0, 1, 0], 'alfeizar')
            }
        }
        const boxes = [], block = (name, x, y, z, sx, sy, sz, ry = 0, o = null) => boxes.push({ name, x, y, z, sx, sy, sz, ry, ...o }), d = l.door
        // suelos y techos llanos, con el hueco de la escalera
        const flat = (name, y, ny, k, hole, X, Z, keep = null) =>
        {
            const xs = cuts(-X, X, hole ? [hole.x0, hole.x1] : [], keep ? 0.22 : 0.7), zs = cuts(-Z, Z, hole ? [hole.z0, hole.z1] : [], keep ? 0.22 : 0.7)
            for(let i = 0; i < xs.length - 1; i++) for(let j = 0; j < zs.length - 1; j++)
            {
                const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2; if(hole && cx > hole.x0 && cx < hole.x1 && cz > hole.z0 && cz < hole.z1 || keep && !keep(cx, cz)) continue
                const p = [[xs[i], y, zs[j]], [xs[i + 1], y, zs[j]], [xs[i + 1], y, zs[j + 1]], [xs[i], y, zs[j + 1]]]; add(name, p, [0, ny, 0], p.map(q => [q[0] * k, q[2] * k]), p.map(q => occ(...q)))
            }
        }
        if(l.round)
        {
            const n = 48, r0 = l.round, r1 = l.top, H = ceil - floor, at = (k, y) => { const a = k / n * Math.PI * 2, r = r0 + (r1 - r0) * (y - floor) / H; return [Math.sin(a) * r, y, Math.cos(a) * r] }
            const holes = []; if(d) holes.push([0, d.w, floor, floor + d.h]); if(l.windows.side) for(const a of [Math.PI / 2, -Math.PI / 2]) holes.push([a, l.windows.side[2], l.windows.side[0], l.windows.side[1]]); for(const [f, a] of [['front', 0], ['back', Math.PI]]) for(const [, w, y0, y1] of l.windows[f] ?? []) holes.push([a, w, y0, y1])
            const ys = cuts(floor, ceil, [LOW, ...holes.flatMap(h => [h[2], h[3]])], 0.7)
            for(let k = 0; k < n; k++) for(let j = 0; j < ys.length - 1; j++)
            {
                const mid = at(k + 0.5, (ys[j] + ys[j + 1]) / 2), rr = Math.hypot(mid[0], mid[2]), an = Math.atan2(mid[0], mid[2])
                if(holes.some(([a, w, y0, y1]) => Math.abs(Math.atan2(Math.sin(an - a), Math.cos(an - a))) * rr < w / 2 + 0.03 && mid[1] > y0 && mid[1] < y1)) continue
                const p = [at(k, ys[j]), at(k + 1, ys[j]), at(k + 1, ys[j + 1]), at(k, ys[j + 1])]
                add(mid[1] < LOW ? 'bajo' : 'pared', p, [-mid[0] / rr, 0, -mid[2] / rr], p.map((q, i) => [(k + (i === 1 || i === 2 ? 1 : 0)) * r0 * 0.131 * 0.5, q[1] * 0.5]), p.map(q => occ(...q)))
            }
            const inR = (r) => (x, z) => Math.hypot(x, z) < r + 0.2
            flat('suelo', floor, 1, 0.5, holeDown, r0 + 0.2, r0 + 0.2, inR(r0)); flat('techo', ceil, -1, 0.5, holeUp, r1 + 0.2, r1 + 0.2, inR(r1))
            for(let k = -1; k <= 1; k++) if(!(holeUp && k * 1.1 > R.x0 - 0.1 && k * 1.1 < R.x1 + 0.1)) block('viga', k * 1.1, ceil - 0.1, 0, 0.16, 0.2, 2 * Math.sqrt(l.top ** 2 - (k * 1.1) ** 2) - 0.02)
            if(d) add('suelo', [[-d.w / 2, floor, 1.9], [d.w / 2, floor, 1.9], [d.w / 2, floor, l.front + 0.02], [-d.w / 2, floor, l.front + 0.02]], [0, 1, 0], [[0, 0], [0.6, 0], [0.6, 0.4], [0, 0.4]], [0.9, 0.9, 0.9, 0.9])
        }
        else
        {
            const holes = (f) => (l.windows[f] ?? []).map(([u, w, y0, y1]) => [u, w - 0.02, y0 + 0.01, y1 - 0.01]), inner = { W: hx * 2, D: hz * 2 }, along = l.under && l.axis
            const doorHole = d ? [[d.u, d.w, floor, floor + d.h, t + 0.02]] : []
            const N = { front: [0, 0, -1], back: [0, 0, 1], left: [1, 0, 0], right: [-1, 0, 0] }
            for(const f of ['front', 'back', 'left', 'right'])
            {
                const side = f === 'left' || f === 'right', gable = along && (along === 'x') === side
                if(along && !gable) continue
                wall(side ? hz * 2 : hx * 2, (u, o) => onFace(inner, f, u, o), () => N[f], [...holes(f), ...(f === 'front' ? doorHole : [])], gable ? (u) => l.under(u) : null)
            }
            if(along)
            {
                // muretes bajos, faldones del tejado y tramo llano arriba
                const x = along === 'x', L = x ? hx : hz, marks = l.pts.map(p => p[0]), ss = cuts(l.flat, l.knee, marks, 0.5), us = cuts(-L, L, holeDown ? (x ? [R.x0, R.x1] : [R.z0, R.z1]) : [], 0.8), P = (u, y, s) => x ? [u, y, s] : [s, y, u]
                for(const e of [-1, 1]) for(let i = 0; i < us.length - 1; i++)
                {
                    const k0 = floor, k1 = l.under(l.knee), w = [P(us[i], k0, e * l.knee), P(us[i + 1], k0, e * l.knee), P(us[i + 1], k1, e * l.knee), P(us[i], k1, e * l.knee)]; add('bajo', w, x ? [0, 0, -e] : [-e, 0, 0], w.map(q => [(x ? q[0] : q[2]) * 0.5, q[1] * 0.5]), [0.62, 0.62, 0.8, 0.8])
                    for(let j = 0; j < ss.length - 1; j++)
                    {
                        const a = ss[j], b = ss[j + 1], ya = l.under(a), yb = l.under(b), ln = Math.hypot(b - a, yb - ya), nn = x ? [0, -(b - a) / ln, e * (yb - ya) / ln] : [e * (yb - ya) / ln, -(b - a) / ln, 0], q = [P(us[i], ya, e * a), P(us[i + 1], ya, e * a), P(us[i + 1], yb, e * b), P(us[i], yb, e * b)]
                        add('faldon', q, nn, [[us[i], a], [us[i + 1], a], [us[i + 1], b], [us[i], b]].map(v => [v[1] * 0.6, v[0] * 0.5]), q.map(v => 0.72 + 0.28 * Math.min(1, (v[1] - floor) / 1.6)))
                    }
                }
                const c = x ? flat('faldon', l.under(l.flat), -1, 0.5, null, hx, l.flat) : flat('faldon', l.under(l.flat), -1, 0.5, null, l.flat, hz)
                // cabios y tirantes
                const nr = Math.max(4, Math.round(L * 2 / 0.95))
                for(let k = 0; k <= nr; k++)
                {
                    const u = -L + 0.06 + k * (L * 2 - 0.12) / nr
                    for(const e of [-1, 1]) for(let j = 0; j < l.pts.length - 1; j++)
                    {
                        const a = Math.min(l.knee, l.pts[j][0]), b = Math.max(l.flat, l.pts[j + 1][0]); if(a - b < 0.1) continue
                        const ya = l.under(a - 1e-4), yb = l.under(b + 1e-4), len = Math.hypot(a - b, yb - ya), an = Math.atan2(yb - ya, a - b), m = (a + b) / 2, y = (ya + yb) / 2 - 0.05
                        x ? block('viga', u, y, e * m, 0.09, 0.12, len, 0, { rx: e * an }) : block('viga', e * m, y, u, len, 0.12, 0.09, 0, { rz: -e * an })
                    }
                    if(k % 2 === 0 && k > 0 && k < nr) x ? block('viga', u, l.under(l.flat) - 0.06, 0, 0.1, 0.14, l.flat * 2 + 0.1) : block('viga', 0, l.under(l.flat) - 0.06, u, l.flat * 2 + 0.1, 0.14, 0.1)
                }
            }
            else
            {
                flat('techo', ceil, -1, 0.5, holeUp, hx, hz)
                const nb = Math.max(3, Math.round(hx * 2 / 1.25))
                for(let k = 0; k < nb; k++) { const x = -hx + (k + 0.5) * hx * 2 / nb; if(holeUp && x > R.x0 - 0.1 && x < R.x1 + 0.1) { if(R.z0 + hz > 0.3) block('viga', x, ceil - 0.09, (R.z0 - hz) / 2, 0.15, 0.18, R.z0 + hz); if(hz - R.z1 > 0.3) block('viga', x, ceil - 0.09, (R.z1 + hz) / 2, 0.15, 0.18, hz - R.z1) } else block('viga', x, ceil - 0.09, 0, 0.15, 0.18, hz * 2) }
            }
            flat('suelo', floor, 1, 0.5, holeDown, hx, hz)
            if(d) add('suelo', [[d.u - d.w / 2, floor, hz - 0.01], [d.u + d.w / 2, floor, hz - 0.01], [d.u + d.w / 2, floor, l.D / 2 + 0.02], [d.u - d.w / 2, floor, l.D / 2 + 0.02]], [0, 1, 0], [[0, 0], [d.w / 2, 0], [d.w / 2, 0.2], [0, 0.2]], [0.9, 0.9, 0.9, 0.9])
            // rodapié, cenefa del zócalo y marcos
            const strip = (f, y, h, dd, name) =>
            {
                const side = f === 'left' || f === 'right', L = side ? hz : hx; let spans = [[-L, L]]
                for(const [u, w, a, b] of [...holes(f), ...(f === 'front' && d ? [[d.u, d.w + 0.18, floor, floor + d.h]] : [])]) if(y + h / 2 > a - 0.02 && y - h / 2 < b) spans = spans.flatMap(([p, q]) => [[p, Math.min(q, u - w / 2)], [Math.max(p, u + w / 2), q]].filter(([m, n]) => n - m > 0.05))
                if(along) { const top = (u) => l.under(u); spans = spans.map(([p, q]) => { while(top(p) < y + h && p < q) p += 0.05; while(top(q) < y + h && q > p) q -= 0.05; return [p, q] }).filter(([p, q]) => q - p > 0.1) }
                for(const [p, q] of spans) { const [x, z] = onFace(inner, f, (p + q) / 2, -dd / 2); side ? block(name, x, y, z, dd, h, q - p) : block(name, x, y, z, q - p, h, dd) }
            }
            const faces = along ? (along === 'x' ? ['left', 'right'] : ['front', 'back']) : ['front', 'back', 'left', 'right']
            for(const f of faces) { strip(f, floor + 0.08, 0.16, 0.025, 'rodapie'); strip(f, LOW, 0.05, 0.035, 'cenefa'); if(!along) strip(f, ceil - 0.05, 0.09, 0.05, 'cornisa') }
            const trim = (f, u, w, y0, y1, sill) =>
            {
                const p = (du, y, su, sy, sd, name = 'marco') => { const [x, z] = onFace(inner, f, u + du, -sd / 2); f === 'front' || f === 'back' ? block(name, x, y, z, su, sy, sd) : block(name, x, y, z, sd, sy, su) }
                p(-w / 2 - 0.045, (y0 + y1) / 2, 0.09, y1 - y0 + 0.02, 0.035); p(w / 2 + 0.045, (y0 + y1) / 2, 0.09, y1 - y0 + 0.02, 0.035); p(0, y1 + 0.05, w + 0.22, 0.1, 0.045)
                if(sill) p(0, y0 - 0.02, w + 0.24, 0.045, 0.14, 'alfeizar')
            }
            for(const f of Object.keys(l.windows)) for(const [u, w, y0, y1] of l.windows[f]) trim(f, u, w, y0, y1, true)
            if(d) trim('front', d.u, d.w, floor, floor + d.h, false)
        }
        if(holeUp) this.stairs(l, block); else if(holeDown) this.landing(l, block)
        const out = []
        for(const [name, g] of parts)
        {
            const geo = new THREE.BufferGeometry()
            geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); geo.setIndex(g.i)
            out.push([name, geo])
        }
        const merged = new Map()
        for(const b of boxes) { if(!merged.has(b.name)) merged.set(b.name, []); merged.get(b.name).push(b) }
        for(const [name, list] of merged) out.push([name + '|', boxGeometry(list, occ)])
        this.shells.set(l, out)
        return out
    }

    // escalera de zanca cerrada con balaustres, contada desde la planta baja
    stairs(l, block)
    {
        const st = l.st, X = st.along === 'x', a = st.run / st.n, r = st.rise / st.n, an = Math.atan2(st.rise, st.run), open = l.stairs?.chord ? [-1, 1] : [X ? 1 : (st.x > 0 ? -1 : 1)]
        const at = (name, u, y, v, su, sy, sv, tilt = 0) => X ? block(name, st.x + st.dir * u, y, st.z + v, su, sy, sv, 0, tilt ? { rz: st.dir * tilt } : null) : block(name, st.x + v, y, st.z + st.dir * u, sv, sy, su, 0, tilt ? { rx: -st.dir * tilt } : null)
        for(let k = 0; k < st.n; k++)
        {
            const y = st.y0 + (k + 1) * r, u = (k + 0.5) * a
            at('peldano', u - 0.012, y - 0.018, 0, a + 0.03, 0.036, st.w); at('tabica', k * a + 0.006, y - r / 2 - 0.018, 0, 0.016, r - 0.036, st.w - 0.02)
            for(const s of open) { const h = y - 0.036 - st.y0; at('tabica', u, st.y0 + h / 2, s * (st.w / 2 - 0.02), a + 0.002, h, 0.03); if(k > 1) at('balaustre', u, y + 0.42, s * (st.w / 2 - 0.06), 0.032, 0.86, 0.032) }
        }
        for(const s of open)
        {
            // los dos primeros peldaños quedan abiertos para entrar de lado
            const cut = 2 / st.n, L = Math.hypot(st.run, st.rise) * (1 - cut), v = s * (st.w / 2 - 0.06), u0 = st.run * cut, y0 = st.y0 + st.rise * cut
            at('pasamanos', st.run * (1 + cut) / 2, st.y0 + st.rise * (1 + cut) / 2 + r / 2 + 0.87, v, L, 0.055, 0.075, an)
            at('pasamanos', u0, y0 + 0.5, v, 0.1, 1.3, 0.1); at('pasamanos', u0, y0 + 1.18, v, 0.14, 0.05, 0.14); at('pasamanos', st.run - 0.03, st.y1 + 0.42, v, 0.09, 1.25, 0.09)
        }
        // canto del forjado
        const R = st.rect, y = (l.ceil + st.y1) / 2 - 0.01, h = st.y1 - l.ceil + 0.03
        block('cenefa', (R.x0 + R.x1) / 2, y, R.z0 - 0.01, R.x1 - R.x0 + 0.04, h, 0.03); block('cenefa', (R.x0 + R.x1) / 2, y, R.z1 + 0.01, R.x1 - R.x0 + 0.04, h, 0.03); block('cenefa', R.x0 - 0.01, y, (R.z0 + R.z1) / 2, 0.03, h, R.z1 - R.z0 + 0.04); block('cenefa', R.x1 + 0.01, y, (R.z0 + R.z1) / 2, 0.03, h, R.z1 - R.z0 + 0.04)
    }
    // barandilla del hueco, arriba
    landing(l, block)
    {
        const st = l.st, R = st.rect, F = l.floor, X = st.along === 'x', run = (x0, z0, x1, z1) =>
        {
            const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(len / 0.14)), h = Math.abs(x1 - x0) > 0.01; block('pasamanos', (x0 + x1) / 2, F + 0.95, (z0 + z1) / 2, h ? len + 0.06 : 0.07, 0.055, h ? 0.07 : len + 0.06)
            block('pasamanos', (x0 + x1) / 2, F + 0.06, (z0 + z1) / 2, h ? len : 0.05, 0.04, h ? 0.05 : len)
            for(let k = 0; k <= n; k++) { const t = k / n, end = k === 0 || k === n; block(end ? 'pasamanos' : 'balaustre', x0 + (x1 - x0) * t, F + (end ? 0.52 : 0.5), z0 + (z1 - z0) * t, end ? 0.085 : 0.032, end ? 1.04 : 0.88, end ? 0.085 : 0.032) }
        }
        // al final de la escalera la barandilla se abre para salir de lado
        const q = 0.5, a0 = (X ? R.x0 : R.z0) + (st.dir < 0 ? q : 0), a1 = (X ? R.x1 : R.z1) - (st.dir > 0 ? q : 0)
        if(X) { run(a0, R.z1 + 0.03, a1, R.z1 + 0.03); if(Math.abs(st.x) < l.hx - 0.4) { const x = st.x - st.dir * 0.03; run(x, R.z0, x, R.z1) } }
        else { const x = st.x > 0 ? R.x0 - 0.03 : R.x1 + 0.03; run(x, a0, x, a1); if(l.round || Math.abs(st.z) < l.hz - 0.4) { const z = st.z - st.dir * 0.03; run(R.x0, z, R.x1, z) } if(l.stairs?.chord && !l.round && l.hx - Math.abs(st.x) - st.w / 2 > 0.28) { const w = st.x > 0 ? R.x1 + 0.03 : R.x0 - 0.03; run(w, a0, w, a1) } }
    }

    // ── mobiliario ──
    async load()
    {
        const packs = await Promise.all(['furniture', 'muebles', 'ajuar', 'oficios'].map(n => loadModel(n)))
        this.items = new Map()
        const made = new Map()
        for(const gltf of packs)
        {
            gltf.scene.updateMatrixWorld(true)
            for(const piece of gltf.scene.children) piece.traverse(o =>
            {
                if(!o.isMesh) return
                const name = piece.name, lib = o.material.userData.lib
                if(!made.has(o.material))
                {
                    if(lib) { made.set(o.material, this.inside(lib)) }
                    else
                    {
                        const s = o.material, m = new THREE.MeshStandardNodeMaterial()
                        for(const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'alphaTest', 'side', 'transparent', 'opacity', 'emissiveMap']) if(s[k] !== undefined && s[k] !== null) m[k] = s[k]
                        m.color.copy(s.color).multiplyScalar(0.9); m.emissive.copy(s.emissive); m.normalScale.copy(s.normalScale)
                        if(s.transparent) { m.alphaTest = 0.4; m.transparent = false }
                        this.lamplight(m, false)
                        made.set(o.material, m)
                    }
                }
                if(!this.items.has(name)) this.items.set(name, { parts: [], box: new THREE.Box3() })
                const item = this.items.get(name); o.geometry.computeBoundingBox()
                item.parts.push({ geometry: o.geometry, material: made.get(o.material), matrix: o.matrixWorld.clone(), shared: !!lib })
                item.box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); item.raw = !!lib
            })
        }
        for(const it of this.items.values())
        {
            // al centro de la planta y sobre el suelo
            const c = it.box.getCenter(new THREE.Vector3()), shift = new THREE.Matrix4().makeTranslation(-c.x, -it.box.min.y, -c.z)
            for(const p of it.parts) p.matrix.premultiply(shift)
            it.size = it.box.getSize(new THREE.Vector3()); it.low = it.box.min.y; it.back = it.box.min.z; it.front = it.box.max.z
        }
    }
    // dónde se apoya uno en un asiento y hacia dónde mira (de espaldas al respaldo)
    sitting(it)
    {
        if(it.sit) return it.sit
        const v = new THREE.Vector3(), all = []
        for(const p of it.parts) { const a = p.geometry.attributes.position; for(let i = 0; i < a.count; i += 2) all.push(v.fromBufferAttribute(a, i).applyMatrix4(p.matrix).clone()) }
        const w = Math.min(0.14, it.size.x * 0.3), centre = all.filter(q => Math.abs(q.x) < w && Math.abs(q.z) < w && q.y > 0.25 && q.y < 0.85).map(q => q.y).sort((a, b) => a - b), top = centre.length ? centre[Math.floor(centre.length * 0.9)] : 0.45
        const back = all.filter(q => q.y > top + 0.22), mx = back.reduce((s, q) => s + q.x, 0) / (back.length || 1), mz = back.reduce((s, q) => s + q.z, 0) / (back.length || 1)
        return it.sit = { top, face: back.length > 8 && Math.hypot(mx, mz) > 0.04 ? Math.round(Math.atan2(-mx, -mz) / (Math.PI / 2)) * Math.PI / 2 : 0 }
    }

    // construye y amuebla una planta; la de arriba, un momento después para que no se note al llegar
    furnish(h, n) { for(const _ of this.amuebla(h, n)) void _ }
    // en varios fotogramas: las paredes, los muebles y los remates
    *amuebla(h, n)
    {
        const l = h.levels[n], group = new THREE.Group(); if(!h.interior) h.home.add(h.interior = new THREE.Group()); h.interior.add(group)
        const room = new Estancia(this, h, l, group), look = room.look
        for(const [part, geometry] of this.shell(l)) { const solid = part.endsWith('|'), role = solid ? part.slice(0, -1) : part, [name, repeat, tint] = look[role] ?? look.madera, m = new THREE.Mesh(tiled(geometry, repeat ?? 1), this.inside(name, 1, tint)); m.receiveShadow = true; m.castShadow = false; group.add(m) }
        yield; room.fill(); yield; room.finish(); if(h.walls?.[n]) h.places[n].room.walls = h.walls[n]
        this.clearPockets(h, l)
    }

    // chimenea de sillares con lumbre
    hearth(group, at, F, ceil)
    {
        const rand = mulberry32(5), list = [], H = ceil - F, g = new THREE.Group(); g.position.set(at.x, F, at.z); g.rotation.y = at.ry; group.add(g)
        const b = (x, y, z, sx, sy, sz) => list.push({ x, y, z, sx, sy, sz, ry: (rand() - 0.5) * 0.02 })
        for(const s of [-1, 1]) for(let r = 0; r < 4; r++) { b(s * 0.64, 0.12 + r * 0.25 + 0.12, 0, 0.38 + rand() * 0.03, 0.235, 0.56 + rand() * 0.03) }
        for(let k = 0; k < 5; k++) b(-0.66 + k * 0.33, 1.13, 0.01, 0.315, 0.2, 0.58)
        for(let r = 0; r < Math.floor((H - 1.32) / 0.24); r++) for(let k = 0; k < 4; k++) b(-0.5 + k * 0.33 + (r % 2 ? 0.05 : -0.02), 1.44 + r * 0.24, -0.06, 0.32, 0.225, 0.44 + rand() * 0.03)
        b(0, 0.03, 0.16, 1.75, 0.06, 0.95)
        const stone = new THREE.Mesh(boxGeometry(list, () => 0.92), this.inside('stone_chimney')); stone.castShadow = stone.receiveShadow = true; g.add(stone)
        const back = new THREE.Mesh(boxGeometry([{ x: 0, y: 0.6, z: -0.26, sx: 0.95, sy: 1.1, sz: 0.06, ry: 0 }], () => 0.18), this.inside('stone')); g.add(back)
        const wood = new THREE.Mesh(boxGeometry([{ x: 0, y: 1.255, z: 0.05, sx: 1.86, sy: 0.075, sz: 0.74, ry: 0 }], () => 0.95), this.inside('beam')); wood.castShadow = true; g.add(wood)
        // troncos y brasas
        const logs = new THREE.MeshStandardNodeMaterial({ color: '#2a1a10', roughness: 1 }); logs.emissiveNode = color('#ff4a10').mul(texture(this.perlin, uv().mul(vec2(1.5, 1)).add(time.mul(0.03))).r.sub(0.45).max(0).mul(3.4))
        for(const [x, y, z, r, a] of [[-0.05, 0.12, 0, 0.06, 0.2], [0.08, 0.13, 0.1, 0.055, -0.25], [0, 0.23, 0.04, 0.05, 0.9]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, 0.62, 9), logs); m.rotation.set(0, a, Math.PI / 2); m.position.set(x, y, z); g.add(m) }
        // llamas: planos cruzados con ruido que asciende
        if(!this.flame)
        {
            const m = this.flame = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
            const c = uv(), n = texture(this.perlin, vec2(c.x.mul(0.55), c.y.mul(0.42).sub(time.mul(0.55)))).r, n2 = texture(this.perlin, vec2(c.x.mul(1.4).add(0.3), c.y.mul(0.9).sub(time.mul(0.95)))).r
            const x = c.x.sub(0.5).add(n.sub(0.5).mul(c.y).mul(0.5)), shape = float(1).sub(x.abs().mul(2.3)).sub(c.y.mul(0.95)).add(n.mul(0.65)).add(n2.mul(0.35)).sub(0.42)
            const heat = smoothstep(0.0, 0.55, shape)
            m.colorNode = mix(color('#ff3c08'), color('#ffe28a'), heat.mul(heat)).mul(1.5); m.opacityNode = smoothstep(0.02, 0.25, shape).mul(smoothstep(0, 0.08, c.y))
        }
        for(const a of [0, 1.05, 2.1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), this.flame); p.position.set(0, 0.52, 0.03); p.rotation.y = a; p.renderOrder = 6; g.add(p) }
    }

    // ── cada fotograma ──
    // Nadie debe quedarse encajado entre muebles: se inunda la planta desde la puerta (o desde la escalera) y, si queda un hueco
    // sin salida, el mueble más pequeño que lo cierra deja de estorbar.
    clearPockets(h, l)
    {
        const S = 0.1, W = l.hx + 0.24, D = l.hz + 0.24, front = l.door ? h.plan.front ?? h.plan.D / 2 : D, nx = Math.ceil(W * 2 / S), nz = Math.ceil((front + D) / S), feet = (h.e.y ?? 0) + l.floor
        const boxes = this.colliders.boxes.filter(b => b !== h.leaf && Math.hypot(b.x - h.e.x, b.z - h.e.z) < Math.hypot(W, D) + 4 && !((b.top ?? Infinity) <= feet + 0.42 || (b.base ?? -Infinity) > feet + 1.75))
        const spots = []
        for(let j = 0; j <= nz; j++) for(let i = 0; i <= nx; i++) spots.push(h.world(-W + i * S, -D + j * S))
        const gap = (b, p) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.hw), Math.max(0, Math.abs(dx * s + dz * c) - b.hd)) }
        const st = l.st, R = st?.rect, well = (k) => { if(!R || l.level === 0) return false; const x = -W + (k % (nx + 1)) * S, z = -D + Math.floor(k / (nx + 1)) * S; return x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1 }
        for(let round = 0; round < 16; round++)
        {
            const room = new Float32Array(spots.length).fill(9)
            // cada caja solo toca las celdas que tiene alrededor
            for(const b of boxes) if(!b.off)
            {
                const [bx, bz] = h.local(b.x, b.z), t = b.rot - h.e.rot, c = Math.abs(Math.cos(t)), n = Math.abs(Math.sin(t)), rx = b.hw * c + b.hd * n + 0.55, rz = b.hw * n + b.hd * c + 0.55
                const i0 = Math.max(0, Math.floor((bx - rx + W) / S)), i1 = Math.min(nx, Math.ceil((bx + rx + W) / S)), j0 = Math.max(0, Math.floor((bz - rz + D) / S)), j1 = Math.min(nz, Math.ceil((bz + rz + D) / S))
                for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++) { const k = j * (nx + 1) + i, v = gap(b, spots[k]); if(v < room[k]) room[k] = v }
            }
            for(let k = 0; k < spots.length; k++) if(well(k)) room[k] = 0
            const seen = new Uint8Array(spots.length), queue = [], cols = nx + 1
            if(l.door) { const di = Math.round((l.door.u + W) / S); for(let j = nz; j >= 0 && !queue.length; j--) { const k = j * cols + di; if((nz - j) * S > 0.3 && room[k] > 0.41) { queue.push(k); seen[k] = 1 } } }
            else
            {
                // rellano: lo libre más cercano al final de la escalera
                const ex = st.end[0] + (st.along === 'x' ? st.dir * 0.5 : 0), ez = st.end[1] + (st.along === 'z' ? st.dir * 0.5 : 0); let best = -1, bd = 1.3
                for(let k = 0; k < spots.length; k++) if(room[k] > 0.36) { const d = Math.hypot(-W + (k % cols) * S - ex, -D + Math.floor(k / cols) * S - ez); if(d < bd) { bd = d; best = k } }
                if(best >= 0) { queue.push(best); seen[best] = 1 }
            }
            for(let n = 0; n < queue.length; n++) { const k = queue[n], i = k % cols; for(const q of [i > 0 ? k - 1 : -1, i < nx ? k + 1 : -1, k - cols, k + cols]) if(q >= 0 && q < spots.length && !seen[q] && room[q] > (l.door ? 0.41 : 0.36)) { seen[q] = 1; queue.push(q) } }
            const lost = []
            for(let k = 0; k < spots.length; k++)
            {
                if(room[k] < 0.3 || seen[k]) continue
                const i = k % cols, j = Math.floor(k / cols); if(i < 3 || i > nx - 3 || j < 3 || j > nz - 3) continue
                let close = false
                for(let a = -2; a <= 2 && !close; a++) for(let b = -2; b <= 2; b++) if(seen[(j + a) * cols + i + b]) { close = true; break }
                if(!close) lost.push(k)
            }
            if(!lost.length) return
            const guilty = h.solids.filter(b => !b.off && b.level === l.level && lost.some(k => gap(b, spots[k]) < 0.6)).sort((a, b) => a.hw * a.hd - b.hw * b.hd)[0]
            if(!guilty) return
            guilty.off = true
        }
    }

    // ¿está en la escalera de su casa? (ahí no se trepa ni se salta solo)
    climbing(p) { const h = this.current; if(!h?.shaft) return false; const [x, z] = h.local(p.x, p.z), R = h.shaft.hole, m = 1.1; return x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m }

    // a qué distancia queda una casa: de su puerta o, si está más cerca, de sus muros (las naves grandes tienen la puerta lejos)
    away(h, p)
    {
        const door = Math.hypot(h.door.x - p.x, h.door.z - p.z); if(h.plan.W < 9.5 || door > 60) return door
        const [x, z] = h.local(p.x, p.z), wall = Math.hypot(Math.max(0, Math.abs(x) - h.plan.W / 2), Math.max(0, Math.abs(z) - h.plan.D / 2)); return Math.min(door, wall ? wall + 5 : 0)
    }

    // la cama en la que se está sentado, o null
    bedOf(seat) { return seat?.bed ?? null }

    update(dt, elapsed, player)
    {
        const p = player.position
        const near = this.houses.map(h => ({ h, d: this.away(h, p) + Math.max(0, Math.abs((h.e.y ?? 0) + 1.5 - p.y) - 3.4) * 2 })).sort((a, b) => a.d - b.d)
        let inside = null, building = false
        for(const { h, d } of near)
        {
            // la puerta se abre al acercarse y se cierra al alejarse
            const [lx, lz] = h.local(p.x, p.z), front = h.plan.front ?? h.plan.D / 2, y = p.y - (h.e.y ?? 0), top = h.levels.at(-1), level = y > -1 && y < top.ceil
            const within = level && Math.abs(lx) < h.plan.W / 2 && Math.abs(lz) < h.plan.D / 2 && lz < front - 0.1
            if(within) { inside = h; h.storey = h.levels[1] && y > h.levels[1].floor - (h.storey ? 1.1 : 0.7) ? 1 : 0 }
            const low = y < 2
            const gate = Math.hypot(h.door.x - p.x, h.door.z - p.z); h.want = low && !!(this.items || this.failed) && (h.want ? gate < 2.9 : gate < 1.9) // cerrada hasta que estén los muebles
            if(h.want || h.open > 0.001)
            {
                h.open += ((h.want ? 1 : 0) - h.open) * (1 - Math.exp(-dt * 5))
                const swing = h.open < 0.002 ? 0 : h.open
                for(const pivot of h.hinges) pivot.rotation.y = -pivot.userData.side * swing * 1.75
                h.leaf.off = h.open > 0.35
            }
            // cristales y muebles: solo cerca. Se preparan un poco antes de que se vean, una planta por fotograma
            const show = d < reach.rooms
            if(d < reach.rooms + 12 && this.items && !building && (h.built ?? 0) < h.levels.length) { building = true; if(this.rest) this.rest--; else { const w = h.work ??= this.amuebla(h, h.built ?? 0); if(w.next().done) { h.work = null; h.built = (h.built ?? 0) + 1; this.rest = 3 } else this.rest = 1 } }
            if(h.interior) h.interior.visible = show
            const ready = show && h.built > 0
            if(ready !== h.seen) { h.seen = ready; for(const pane of h.panes ?? []) pane.material = ready ? pane.userData.swap.near : pane.userData.swap.far }
            for(const pivot of h.hinges) pivot.visible = d < reach.lod + 16
            if(show) for(const s of h.spin ?? []) s.rotation.y = elapsed * 0.7
        }
        this.current = inside
        // salvaguarda: si aun así el jugador empuja encajado entre muebles, se apartan
        const held = this.held ??= { x: 0, z: 0, t: 0 }
        if(!inside || player.speed < 1.2 || Math.hypot(p.x - held.x, p.z - held.z) > 0.3) { held.x = p.x; held.z = p.z; held.t = 0 }
        else if((held.t += dt) > 1.5)
        {
            held.t = 0
            const touching = inside.solids?.filter(b => { if(b.off || b.level !== inside.storey) return false; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.hw), Math.max(0, Math.abs(dx * s + dz * c) - b.hd)) < 0.5 }) ?? []
            if(touching.length > 1) for(const b of touching) b.off = true
        }
        // las dos casas más cercanas se reparten las lámparas; en la que está el jugador, la otra alumbra el otro piso
        const lit = near.filter(n => n.h.interior && n.d < 22).sort((a, b) => (b.h === inside) - (a.h === inside)).slice(0, 2)
        for(let k = 0; k < 2; k++)
        {
            const h = lit[k]?.h, lamp = this.lights[k], fire = this.lights[k + 2], other = k === 1 && inside?.levels[1] && lit[0]?.h === inside
            const from = other ? inside : h, storey = other ? 1 - inside.storey : h?.storey ?? 0
            lamp.power.value = from ? (from.lampOn?.[storey] ?? 7) * (this.dim ?? 1) * (0.2 + day.night.value * 0.12) : 0
            if(from) { const q = from.levels[storey]; lamp.wide.value = q.round ? 70 : Math.max(70, (Math.max(q.hx, q.hz) + 3) ** 2); const at = from.places[storey].lamp; if(lamp.position.value.distanceTo(at) > 7) lamp.position.value.copy(at); else lamp.position.value.lerp(at, Math.min(1, dt * 4)) }
            const flicker = 0.85 + Math.sin(elapsed * 11 + k) * 0.08 + Math.sin(elapsed * 23.7) * 0.07 + Math.sin(elapsed * 5.1) * 0.06
            fire.power.value = h?.fire ? 2.1 * flicker : 0; if(h?.fire) fire.position.value.copy(h.fire); if(this.onTrain) fire.color.value.set('#ff8238')
        }
        // en el tren, las cuatro lámparas son las del coche
        const coach = !inside && this.train?.salon(p); this.onTrain = !!(coach && (coach.inside || !lit.length))
        if(this.onTrain) this.lights.forEach((l, k) => { l.position.value.copy(coach.at[k]); l.color.value.set('#ffd3a0'); l.wide.value = 40; l.power.value = 2.7 + day.night.value * 0.9 })
    }
}

// la misma geometría con el dibujo más menudo: se cambian las UV, que clonar la textura gasta memoria
function tiled(g, k)
{
    if(k === 1) return g; const made = g.userData.tiled ??= new Map(); if(made.has(k)) return made.get(k)
    const out = new THREE.BufferGeometry(), u = g.attributes.uv, v = new Float32Array(u.count * 2); for(const [n, a] of Object.entries(g.attributes)) out.setAttribute(n, a)
    for(let i = 0; i < u.count; i++) { v[i * 2] = u.getX(i) * k; v[i * 2 + 1] = u.getY(i) * k } out.setAttribute('uv', new THREE.BufferAttribute(v, 2)); out.setIndex(g.index); made.set(k, out); return out
}

// Cajas fundidas en una geometría, con UV en metros y color por vértice
export function boxGeometry(list, shade)
{
    const p = [], n = [], u = [], c = [], ix = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3()
    list.forEach((b, k) =>
    {
        const geo = new THREE.BoxGeometry(b.sx, b.sy, b.sz), base = p.length / 3, gp = geo.attributes.position, gn = geo.attributes.normal, gu = geo.attributes.uv
        const long = b.sx > b.sy ? (b.sx > b.sz ? 0 : 2) : (b.sy > b.sz ? 1 : 2), o1 = (k * 0.37) % 1, o2 = (k * 0.61) % 1
        m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromEuler(e.set(b.rx ?? 0, b.ry ?? 0, b.rz ?? 0)), new THREE.Vector3(1, 1, 1))
        for(let i = 0; i < gp.count; i++)
        {
            const nx = Math.abs(gn.getX(i)) > 0.5, ny = Math.abs(gn.getY(i)) > 0.5
            // ejes de la cara: la veta (v) sigue el lado largo de la pieza
            const axes = nx ? [2, 1] : ny ? [0, 2] : [0, 1], pos = [gp.getX(i), gp.getY(i), gp.getZ(i)]
            const [ua, va] = axes[0] === long ? [axes[1], axes[0]] : axes
            v.fromBufferAttribute(gp, i).applyMatrix4(m); p.push(v.x, v.y, v.z); const s = shade(v.x, v.y, v.z); c.push(s, s * 0.985, s * 0.96)
            v.fromBufferAttribute(gn, i).applyQuaternion(q); n.push(v.x, v.y, v.z); u.push(pos[ua] * 0.8 + o1, pos[va] * 0.8 + o2)
        }
        for(const i of geo.index.array) ix.push(base + i)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix)
    return g
}
