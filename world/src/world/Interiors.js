import * as THREE from 'three/webgpu'
import { dot, normalize, normalWorld, positionWorld, materialColor, texture, uv, vec2, vec3, float, time, smoothstep, mix, color, positionLocal, sin, hash, instanceIndex, attribute } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'
import { loadModel } from './glb.js'
import { PLANS, onFace } from './houses.js'
import { carve } from './carve.js'
import { farGeometry } from './lod.js'
import { fromLibrary, dress } from './materials.js'
import { mulberry32 } from './shapes.js'
import { reach } from './Chunks.js'

const UP = new THREE.Vector3(0, 1, 0)
const FACES = { front: 0, back: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }

// Casas en las que se puede entrar. A cada una se le recorta la puerta (que pasa a ser una hoja con bisagras),
// se le abren los cristales y se le construye dentro una habitación amueblada (modelos CC0 de Poly Haven).
export class Interiors
{
    constructor({ scene, colliders, assets, sun, noises })
    {
        this.scene = scene; this.colliders = colliders; this.assets = assets; this.perlin = noises.perlin
        this.houses = []; this.kits = new Map(); this.shells = new Map()
        this.current = null
        // luz de lámparas y lumbres: se suma en el propio material, así no la paga el resto del mundo
        this.lights = Array.from({ length: 4 }, (_, k) => ({ position: uniform(new THREE.Vector3(0, -60, 0)), color: uniform(new THREE.Color(k < 2 ? '#ffc07a' : '#ff7a32')), power: uniform(0) }))
        this.glassNear = new THREE.MeshStandardNodeMaterial({ color: '#cfdcdc', roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false })
        this.glassNear.emissive = new THREE.Color('#ffb45e'); this.glassNear.emissiveIntensity = 0.06
        this.library = new Map()
    }

    // material de interior, con la iluminación de dentro
    inside(name, repeat = 1)
    {
        const key = name + repeat
        if(!this.library.has(key))
        {
            const m = fromLibrary(name, { repeat })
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
            sum = sum.add(l.color.mul(l.power).mul(facing).div(d2.add(0.6)).mul(smoothstep(70, 16, d2)))
        }
        const own = material.emissiveMap ? texture(material.emissiveMap).rgb.mul(material.emissive.getHex() ? 1.5 : 0) : vec3(0)
        material.emissiveNode = albedo.mul(sum).add(own)
        material.aoNode = float(0.5) // bajo techo llega menos cielo
    }

    // ── recorte de la casa ──
    boxesFor(plan)
    {
        const { W, D, floor, ceil, door } = plan, t = plan.inset ?? 0.24, cut = plan.cut ?? -0.115
        const boxes = []
        const front = plan.front ?? D / 2
        const half = door.w / 2 - 0.004, top = floor + door.h - 0.012
        const zone = (x0, x1) => ({ min: [x0, floor + 0.05, front - 0.55], max: [x1, top, front + 0.32], keep: true })
        if(door.double) boxes.push(zone(door.u - half, door.u), zone(door.u, door.u + half)); else boxes.push(zone(door.u - half, door.u + half))
        if(plan.round)
        {
            const r = plan.top * 0.7
            boxes.push({ min: [-r, floor + 0.02, -r], max: [r, ceil, r] })
            const [y0, y1, w] = plan.windows.side
            for(const s of [-1, 1]) boxes.push({ min: [s < 0 ? -2.42 : 1.6, y0, -w / 2], max: [s < 0 ? -1.6 : 2.42, y1, w / 2] })
            return boxes
        }
        boxes.push({ min: [-W / 2 + t, floor + 0.02, -D / 2 + t], max: [W / 2 - t, ceil + 0.03, D / 2 - t] })
        for(const f of Object.keys(plan.windows)) for(const [u, w, y0, y1] of plan.windows[f])
        {
            const a = onFace(plan, f, u - w / 2 + 0.03, cut), b = onFace(plan, f, u + w / 2 - 0.03, -0.6)
            boxes.push({ min: [Math.min(a[0], b[0]), y0 + 0.03, Math.min(a[1], b[1])], max: [Math.max(a[0], b[0]), y1 - 0.03, Math.max(a[1], b[1])] })
        }
        return boxes
    }

    // separa los cristales de la planta baja de cada casa (transparentes de cerca) del resto (siempre encendidos)
    splitGlass(geometry, tests)
    {
        const near = tests.map(() => []), other = [], ix = geometry.index.array, p = geometry.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3()
        for(let t = 0; t < ix.length; t += 3)
        {
            c.set(0, 0, 0); for(let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, ix[t + k]))
            c.divideScalar(3)
            const at = tests.findIndex(({ toHouse, plan }) => { v.copy(c).applyMatrix4(toHouse); return Math.abs(v.x) < plan.W / 2 + 0.3 && Math.abs(v.z) < plan.D / 2 + 0.3 && v.y > plan.floor && v.y < plan.ceil })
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
            const { body, parts } = carve(o.geometry, entries.map(e => ({ toHouse: e.toHouse.clone().multiply(local), boxes: this.boxesFor(e.plan) })))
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

    // paredes con hueco para la puerta, hoja (sólida mientras está cerrada)
    walls(h)
    {
        const { plan, e } = h, cos = Math.cos(e.rot), sn = Math.sin(e.rot), d = plan.door, top = (e.y ?? 0) + plan.ceil + 2.4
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
        h.lamp = new THREE.Vector3(...[world(0, 0)].flatMap(p => [p.x, (e.y ?? 0) + plan.ceil - 0.75, p.z]))
        h.room = { x: e.x, z: e.z, rot: e.rot, hx: (plan.round ? 1.7 : W - (plan.inset ?? 0.24)) - 0.12, hz: (plan.round ? 1.7 : D - (plan.inset ?? 0.24)) - 0.12, y0: (e.y ?? 0) + plan.floor + 0.12, y1: (e.y ?? 0) + plan.ceil - 0.12 }
        h.door = world(d.u, (plan.front ?? D))
    }

    // altura del piso de la casa, del porche o de los escalones; null fuera
    floorAt(x, z, level = null)
    {
        for(const h of this.houses)
        {
            if(Math.abs(x - h.e.x) > 9 || Math.abs(z - h.e.z) > 9) continue
            if(level !== null && Math.abs(level - (h.e.y ?? 0)) > 3) continue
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

    // ── habitación ──
    shell(plan)
    {
        if(this.shells.has(plan)) return this.shells.get(plan)
        const t = plan.inset ?? 0.24, H = plan.ceil - plan.floor, parts = new Map()
        const hx = plan.W / 2 - t, hz = plan.D / 2 - t
        const add = (name, p, n, uvs, shade) =>
        {
            if(!parts.has(name)) parts.set(name, { p: [], n: [], u: [], c: [], i: [] })
            const g = parts.get(name), b = g.p.length / 3
            p.forEach((q, k) => { g.p.push(...q); g.n.push(...n); g.u.push(...uvs[k]); const s = shade[k]; g.c.push(s, s * 0.985, s * 0.96) })
            const e1 = p[1].map((v, k) => v - p[0][k]), e2 = p[2].map((v, k) => v - p[0][k])
            const c = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
            if(c[0] * n[0] + c[1] * n[1] + c[2] * n[2] > 0) g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else g.i.push(b, b + 2, b + 1, b, b + 3, b + 2)
        }
        // oclusión: los rincones quedan en penumbra
        const occ = (x, y, z) =>
        {
            const f = (d) => 0.56 + 0.44 * Math.min(1, Math.max(0, d) / 0.95) ** 0.6
            if(plan.round) return f(y - plan.floor) * f(plan.ceil - y) * 0.95
            const list = [hx - x, hx + x, hz - z, hz + z, y - plan.floor, plan.ceil - y].map(Math.abs).sort((a, b) => a - b)
            return f(list[1]) * f(list[2])
        }
        // pared rectangular con huecos, en cuadrícula
        const wall = (name, width, place, normal, holes, y0 = plan.floor, y1 = plan.ceil) =>
        {
            const cuts = (a, b, marks) => { const s = new Set([a, b, ...marks.filter(v => v > a && v < b)]); let l = [...s].sort((p, q) => p - q); const out = [l[0]]; for(let i = 1; i < l.length; i++) { const n = Math.ceil((l[i] - l[i - 1]) / 0.6); for(let k = 1; k <= n; k++) out.push(l[i - 1] + (l[i] - l[i - 1]) * k / n) } return out }
            const us = cuts(-width / 2, width / 2, holes.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2])), ys = cuts(y0, y1, holes.flatMap(h => [h[2], h[3]]))
            for(let i = 0; i < us.length - 1; i++) for(let j = 0; j < ys.length - 1; j++)
            {
                const cu = (us[i] + us[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2
                if(holes.some(h => Math.abs(cu - h[0]) < h[1] / 2 && cy > h[2] && cy < h[3])) continue
                const q = [[us[i], ys[j]], [us[i + 1], ys[j]], [us[i + 1], ys[j + 1]], [us[i], ys[j + 1]]]
                const pts = q.map(([u, y]) => { const [x, z] = place(u, 0); return [x, y, z] })
                add(name, pts, normal(cu), q.map(([u, y]) => [u * 0.5, y * 0.5]), pts.map(p => occ(...p)))
            }
            // jambas, dintel y alféizar
            for(const [u, w, a, b, deep] of holes)
            {
                const n0 = normal(u), depth = deep ?? t - 0.02
                const quad = (u0, ya, u1, yb, nn, mat = name) =>
                {
                    const A = place(u0, 0), B = place(u1, 0), C = place(u1, depth), E = place(u0, depth)
                    add(mat, [[A[0], ya, A[1]], [B[0], yb, B[1]], [C[0], yb, C[1]], [E[0], ya, E[1]]], nn, [[u0 * 0.5, ya * 0.5], [u1 * 0.5 + (u0 === u1 ? 0 : 0), yb * 0.5], [u1 * 0.5 + depth * 0.5, yb * 0.5], [u0 * 0.5 + depth * 0.5, ya * 0.5]], [0.85, 0.85, 1, 1])
                }
                const side = place(1, 0), zero = place(0, 0), tx = side[0] - zero[0], tz = side[1] - zero[1], len = Math.hypot(tx, tz)
                quad(u - w / 2, a, u - w / 2, b, [tx / len, 0, tz / len]); quad(u + w / 2, a, u + w / 2, b, [-tx / len, 0, -tz / len])
                quad(u - w / 2, b, u + w / 2, b, [0, -1, 0]); if(a > plan.floor + 0.05) quad(u - w / 2, a, u + w / 2, a, [0, 1, 0], 'planks')
            }
        }
        const boxes = []
        const block = (name, x, y, z, sx, sy, sz, ry = 0) => boxes.push({ name, x, y, z, sx, sy, sz, ry })
        const d = plan.door
        if(plan.round)
        {
            const n = 24, r0 = plan.round, r1 = plan.top, at = (k, y) => { const a = k / n * Math.PI * 2, r = r0 + (r1 - r0) * (y - plan.floor) / H; return [Math.sin(a) * r, y, Math.cos(a) * r] }
            const [wy0, wy1, ww] = plan.windows.side, ys = [plan.floor, 1.0, plan.floor + d.h, wy0, wy1, plan.ceil].sort((a, b) => a - b)
            for(let k = 0; k < n; k++) for(let j = 0; j < ys.length - 1; j++)
            {
                const mid = at(k + 0.5, (ys[j] + ys[j + 1]) / 2), dz = mid[2] > 0 && Math.abs(mid[0]) < d.w / 2 + 0.02 && mid[1] < plan.floor + d.h
                const wn = Math.abs(mid[2]) < ww / 2 - 0.04 && mid[1] > wy0 && mid[1] < wy1
                if(dz || wn) continue
                const p = [at(k, ys[j]), at(k + 1, ys[j]), at(k + 1, ys[j + 1]), at(k, ys[j + 1])], l = Math.hypot(mid[0], mid[2])
                add(plan.wall, p, [-mid[0] / l, 0, -mid[2] / l], p.map((q, i) => [(k + (i === 1 || i === 2 ? 1 : 0)) * r0 * 0.262 * 0.5, q[1] * 0.5]), p.map(q => occ(...q)))
            }
            for(let k = 0; k < n; k++)
            {
                const a = at(k, plan.floor), b = at(k + 1, plan.floor)
                add('floor_wood', [[0, plan.floor, 0], a, b, b], [0, 1, 0], [[0, 0], [a[0] / 2, a[2] / 2], [b[0] / 2, b[2] / 2], [b[0] / 2, b[2] / 2]], [1, 0.6, 0.6, 0.6])
                const c = at(k, plan.ceil), e = at(k + 1, plan.ceil)
                add('planks_dark', [[0, plan.ceil, 0], c, e, e], [0, -1, 0], [[0, 0], [c[0], c[2]], [e[0], e[2]], [e[0], e[2]]], [0.75, 0.5, 0.5, 0.5])
            }
            for(let k = -1; k <= 1; k++) block('beam', k * 1.1, plan.ceil - 0.1, 0, 0.16, 0.2, 2 * Math.sqrt(plan.top ** 2 - (k * 1.1) ** 2) - 0.02)
            // umbral
            add('floor_wood', [[-d.w / 2, plan.floor, 1.9], [d.w / 2, plan.floor, 1.9], [d.w / 2, plan.floor, plan.front + 0.02], [-d.w / 2, plan.floor, plan.front + 0.02]], [0, 1, 0], [[0, 0], [0.6, 0], [0.6, 0.4], [0, 0.4]], [0.9, 0.9, 0.9, 0.9])
        }
        else
        {
            const holes = (f) => plan.windows[f].map(([u, w, y0, y1]) => [u, w - 0.02, y0 + 0.01, y1 - 0.01])
            const doorHole = [d.u, d.w, plan.floor, plan.floor + d.h, t + 0.02]
            const inner = { W: hx * 2, D: hz * 2 }
            wall(plan.wall, hx * 2, (u, o) => onFace(inner, 'front', u, o), () => [0, 0, -1], [...holes('front'), doorHole])
            wall(plan.wall, hx * 2, (u, o) => onFace(inner, 'back', u, o), () => [0, 0, 1], holes('back'))
            wall(plan.wall, hz * 2, (u, o) => onFace(inner, 'left', u, o), () => [1, 0, 0], holes('left'))
            wall(plan.wall, hz * 2, (u, o) => onFace(inner, 'right', u, o), () => [-1, 0, 0], holes('right'))
            const slab = (name, y, ny, k, zmax = hz) => { const nx = Math.ceil(hx * 2 / 0.7), nz = Math.ceil((hz + zmax) / 0.7); for(let i = 0; i < nx; i++) for(let j = 0; j < nz; j++) { const x0 = -hx + i * hx * 2 / nx, x1 = x0 + hx * 2 / nx, z0 = -hz + j * (hz + zmax) / nz, z1 = z0 + (hz + zmax) / nz, p = [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]; add(name, p, [0, ny, 0], p.map(q => [q[0] * k, q[2] * k]), p.map(q => occ(...q))) } }
            slab(plan.ground ?? (plan.theme === 'panaderia' || plan.theme === 'taller' ? 'floor_stone' : plan.theme === 'posada' || plan.theme === 'correos' ? 'floor_wood' : 'floor_oak'), plan.floor, 1, 0.5)
            slab('planks_dark', plan.ceil, -1, 0.5)
            // umbral de la puerta
            add('floor_wood', [[d.u - d.w / 2, plan.floor, hz - 0.01], [d.u + d.w / 2, plan.floor, hz - 0.01], [d.u + d.w / 2, plan.floor, plan.D / 2 + 0.02], [d.u - d.w / 2, plan.floor, plan.D / 2 + 0.02]], [0, 1, 0], [[0, 0], [d.w / 2, 0], [d.w / 2, 0.2], [0, 0.2]], [0.9, 0.9, 0.9, 0.9])
            // vigas, rodapié y marcos por dentro
            const nb = Math.max(3, Math.round(hx * 2 / 1.25))
            for(let k = 0; k < nb; k++) block('beam', -hx + (k + 0.5) * hx * 2 / nb, plan.ceil - 0.09, 0, 0.15, 0.18, hz * 2)
            const skirt = (x0, x1, z, along) => { if(x1 - x0 > 0.05) along ? block('planks_dark', (x0 + x1) / 2, plan.floor + 0.07, z, x1 - x0, 0.14, 0.03) : block('planks_dark', z, plan.floor + 0.07, (x0 + x1) / 2, 0.03, 0.14, x1 - x0) }
            if(plan.theme !== 'granero' && plan.theme !== 'taller') { skirt(-hx, d.u - d.w / 2 - 0.09, hz - 0.015, true); skirt(d.u + d.w / 2 + 0.09, hx, hz - 0.015, true); skirt(-hx, hx, -hz + 0.015, true); skirt(-hz, hz, -hx + 0.015, false); skirt(-hz, hz, hx - 0.015, false) }
            const trim = (f, u, w, y0, y1, sill) =>
            {
                const p = (du, y, su, sy, sd, name = 'planks_dark') => { const [x, z] = onFace(inner, f, u + du, -sd / 2); f === 'front' || f === 'back' ? block(name, x, y, z, su, sy, sd) : block(name, x, y, z, sd, sy, su) }
                p(-w / 2 - 0.045, (y0 + y1) / 2, 0.09, y1 - y0 + 0.02, 0.035); p(w / 2 + 0.045, (y0 + y1) / 2, 0.09, y1 - y0 + 0.02, 0.035); p(0, y1 + 0.05, w + 0.22, 0.1, 0.045)
                if(sill) p(0, y0 - 0.02, w + 0.24, 0.045, 0.14, 'planks')
            }
            for(const f of Object.keys(plan.windows)) for(const [u, w, y0, y1] of plan.windows[f]) trim(f, u, w, y0, y1, true)
            trim('front', d.u, d.w, plan.floor, doorHole[3], false)
        }
        const out = []
        for(const [name, g] of parts)
        {
            const geo = new THREE.BufferGeometry()
            geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.u, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3)); geo.setIndex(g.i)
            out.push([name, geo])
        }
        const merged = new Map()
        for(const b of boxes) { if(!merged.has(b.name)) merged.set(b.name, []); merged.get(b.name).push(b) }
        for(const [name, list] of merged) out.push([name, boxGeometry(list, occ)])
        this.shells.set(plan, out)
        return out
    }

    // ── mobiliario ──
    async load()
    {
        const gltf = await loadModel('furniture')
        gltf.scene.updateMatrixWorld(true)
        this.items = new Map()
        const made = new Map()
        for(const piece of gltf.scene.children) piece.traverse(o =>
        {
            if(!o.isMesh) return
            const name = piece.name
            if(!made.has(o.material))
            {
                const s = o.material, m = new THREE.MeshStandardNodeMaterial()
                for(const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'alphaTest', 'side', 'transparent', 'opacity', 'emissiveMap']) if(s[k] !== undefined && s[k] !== null) m[k] = s[k]
                m.color.copy(s.color).multiplyScalar(0.9); m.emissive.copy(s.emissive); m.normalScale.copy(s.normalScale)
                if(s.transparent) { m.alphaTest = 0.4; m.transparent = false }
                this.lamplight(m, false)
                made.set(o.material, m)
            }
            if(!this.items.has(name)) this.items.set(name, { parts: [], box: new THREE.Box3() })
            const item = this.items.get(name); o.geometry.computeBoundingBox()
            item.parts.push({ geometry: o.geometry, material: made.get(o.material), matrix: o.matrixWorld.clone() })
            item.box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))
        })
        for(const it of this.items.values())
        {
            // al centro de la planta y sobre el suelo
            const c = it.box.getCenter(new THREE.Vector3()), shift = new THREE.Matrix4().makeTranslation(-c.x, -it.box.min.y, -c.z)
            for(const p of it.parts) p.matrix.premultiply(shift)
            it.size = it.box.getSize(new THREE.Vector3())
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
    furnish(h)
    {
        const { plan } = h, group = new THREE.Group()
        h.home.add(group); h.interior = group
        for(const [name, geometry] of this.shell(plan)) { const m = new THREE.Mesh(geometry, this.inside(name)); m.receiveShadow = true; m.castShadow = false; group.add(m) }
        const t = plan.inset ?? 0.24, hx = plan.round ? 1.62 : plan.W / 2 - t, hz = plan.round ? 1.62 : plan.D / 2 - t
        const rand = mulberry32(Math.round(h.e.x * 13 + h.e.z * 7) + 99), R = (a, b) => a + rand() * (b - a)
        const taken = [], F = plan.floor, solids = h.solids = []
        // paso libre delante de la puerta
        taken.push({ x: plan.door.u, z: hz - 0.75, w: plan.door.w + 0.1, d: 1.5 })
        const free = (r) => taken.every(o => Math.abs(o.x - r.x) > (o.w + r.w) / 2 || Math.abs(o.z - r.z) > (o.d + r.d) / 2) && Math.abs(r.x) + r.w / 2 < hx + 0.02 && Math.abs(r.z) + r.d / 2 < hz + 0.02
        const put = (name, x, y, z, ry = 0, s = 1) =>
        {
            const it = this.items.get(name); if(!it) { console.warn('falta mueble', name); return null }
            const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s)
            for(const p of it.parts) { const m = new THREE.Mesh(p.geometry, p.material); m.matrixAutoUpdate = false; m.matrix.copy(p.matrix); m.castShadow = false; m.receiveShadow = true; g.add(m) }
            group.add(g)
            if(/chair|stool|bench$|day_bed|armchair/i.test(name))
            {
                const s0 = this.sitting(it), at = h.world(x, z), n = /bench|day_bed/.test(name) ? 2 : 1
                for(let k = 0; k < n; k++) { const u = n > 1 ? (k - 0.5) * 0.7 : 0, turn = h.e.rot + ry, a = turn + s0.face; this.colliders.seats.push({ x: at.x + Math.cos(a) * u + Math.sin(a) * 0.04, y: (h.e.y ?? 0) + y + s0.top * s, z: at.z - Math.sin(a) * u + Math.cos(a) * 0.04, rot: a, ahead: 0.55 }) }
            }
            return g
        }
        const solid = (x, z, w, d, ry) => { const p = h.world(x, z); solids.push({ ...p, hw: w / 2, hd: d / 2, rot: h.e.rot + ry }); this.colliders.boxes.push(solids[solids.length - 1]) }
        // contra una pared: busca un tramo libre, sin tapar ventanas
        const against = (name, { walls = ['back', 'left', 'right', 'front'], tall = true, s = 1, size = null, gap = 0.03, block = true, prefer = 0 } = {}) =>
        {
            const it = size ? { size: new THREE.Vector3(...size) } : this.items.get(name); if(!it) return null
            const w = it.size.x * s, dep = it.size.z * s, high = it.size.y * s
            for(const f of walls)
            {
                const L = f === 'front' || f === 'back' ? hx : hz, inner = { W: hx * 2, D: hz * 2 }, slots = []
                for(let u = -L + w / 2 + 0.05; u <= L - w / 2 - 0.05 + 1e-6; u += 0.12) slots.push(u)
                slots.sort((a, b) => Math.abs(a - prefer * L) - Math.abs(b - prefer * L))
                for(const u of slots)
                {
                    if(tall && !plan.round && (plan.windows[f] ?? []).some(([c, ww, y0]) => F + high > y0 - 0.05 && Math.abs(u - c) < (w + ww) / 2 + 0.06)) continue
                    const [x, z] = onFace(inner, f, u, -dep / 2 - gap), turn = FACES[f] + Math.PI
                    const flip = f === 'left' || f === 'right', r = { x, z, w: flip ? dep : w, d: flip ? w : dep }
                    if(!free(r)) continue
                    taken.push(r); if(block) solid(x, z, w, dep, turn)
                    if(!size) put(name, x, F, z, turn, s)
                    return { x, z, ry: turn, top: F + high, w, d: dep, f, u }
                }
            }
            return null
        }
        // en medio de la habitación
        const centre = (name, x, z, ry = 0, { s = 1, block = true, pad = 0 } = {}) =>
        {
            const it = this.items.get(name); if(!it) return null
            const w = it.size.x * s, dep = it.size.z * s, c = Math.abs(Math.cos(ry)), n = Math.abs(Math.sin(ry)), r = { x, z, w: w * c + dep * n + pad, d: w * n + dep * c + pad }
            for(const [ox, oz] of [[0, 0], [0.3, 0], [-0.3, 0], [0, -0.3], [0, 0.3], [0.6, 0], [-0.6, 0], [0.6, -0.4], [-0.6, -0.4], [0.9, 0], [-0.9, 0]])
            {
                if(!free({ ...r, x: x + ox, z: z + oz })) continue
                taken.push({ ...r, x: x + ox, z: z + oz }); if(block) solid(x + ox, z + oz, w, dep, ry)
                put(name, x + ox, F, z + oz, ry, s)
                return { x: x + ox, z: z + oz, ry, top: F + it.size.y * s, w, d: dep }
            }
            return null
        }
        // encima de un mueble: (dx, dz) relativos a él
        const on = (base, name, dx, dz, ry = 0, s = 1, y = null) => { if(!base) return; const c = Math.cos(base.ry), n = Math.sin(base.ry); put(name, base.x + dx * c + dz * n, (y ?? base.top) - 0.004, base.z - dx * n + dz * c, base.ry + ry, s) }
        const hang = (name, f, u, y, s = 1) =>
        {
            if((plan.windows[f] ?? []).some?.(([c, w]) => Math.abs(u - c) < w / 2 + 0.4)) return
            const it = this.items.get(name); if(!it) return
            const [x, z] = onFace({ W: hx * 2, D: hz * 2 }, f, u, -it.size.z * s / 2 - 0.01); put(name, x, F + y, z, FACES[f] + Math.PI, s)
        }
        const chandelier = () => { const it = this.items.get('lantern_chandelier_01'); put('lantern_chandelier_01', 0, plan.ceil - it.size.y * 0.8 - 0.14, 0, 0, 0.8); h.lampOn = 9 }
        const fireplace = (walls = ['back', 'left', 'right']) =>
        {
            const at = against(null, { walls, size: [1.7, 2.6, 0.62], gap: 0 }); if(!at) return null
            this.hearth(group, at, F, plan.ceil); const p = h.world(at.x + Math.sin(at.ry) * 0.35, at.z + Math.cos(at.ry) * 0.35)
            h.fire = new THREE.Vector3(p.x, (h.e.y ?? 0) + F + 0.5, p.z); return { ...at, top: F + 1.28 }
        }
        const rug = (x, z, w, d, ry = 0) => { const g = new THREE.PlaneGeometry(w, d, 8, 6); g.rotateX(-Math.PI / 2); const c = new Float32Array(g.attributes.position.count * 3).fill(0.85); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const u = g.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w * 0.8, u.getY(i) * d * 0.8); const m = new THREE.Mesh(g, this.inside('rug')); m.position.set(x, F + 0.012, z); m.rotation.y = ry; m.receiveShadow = true; group.add(m) }
        const chairs = (table, name, n, off = 0.28) => { if(!table) return; const it = this.items.get(name); for(let k = 0; k < n; k++) { const s = k % 2 ? 1 : -1, dx = n > 2 ? (k < 2 ? -0.25 : 0.25) * table.w : R(-0.1, 0.1), dz = s * (table.d / 2 + off), c = Math.cos(table.ry), q = Math.sin(table.ry), x = table.x + dx * c + dz * q, z = table.z - dx * q + dz * c; if(Math.abs(x) + 0.25 > hx || Math.abs(z) + 0.25 > hz || (Math.abs(x - plan.door.u) < 0.75 && z > hz - 1.3)) continue; put(name, x, F, z, table.ry + (s > 0 ? Math.PI : 0) + R(-0.25, 0.25)); solid(x, z, it.size.x * 0.8, it.size.z * 0.8, table.ry) } }
        const prop = (name, x, y, z, ry = 0, s = 1) => { const src = this.assets.props.getObjectByName(name); if(!src) return; const g = new THREE.Group(); g.add(src.clone(true)); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); group.add(g) }

        const T = plan.theme
        if(T === 'salon')
        {
            const fire = fireplace(); on(fire, 'mantel_clock_01', 0, 0.05); on(fire, 'Lantern_01', -0.55, 0.05); on(fire, 'jug_01', 0.5, 0.05, 0.4)
            const cab = against('vintage_cabinet_01', { walls: ['left', 'right', 'front'], prefer: 0.7 })
            against('vintage_grandfather_clock_01', { walls: ['back', 'right', 'left'], prefer: 1 })
            const bed = against('vintage_day_bed', { walls: ['right', 'left', 'back', 'front'], tall: false, prefer: -0.6 }); on(bed, 'throw_pillows_01', 0.1, 0.05, 0, 0.8, F + 0.5)
            against('wooden_bookshelf_worn', { walls: ['front', 'left', 'right', 'back'], prefer: 0.9 })
            const table = centre('round_wooden_table_01', hx * 0.35, 0.1, 0, { pad: 0.5 }); chairs(table, 'painted_wooden_chair_01', 2); on(table, 'tea_set_01', 0, 0, 0.5); on(table, 'carrot_cake', 0.35, 0.3)
            if(fire) { rug(fire.x * 0.4, fire.z * 0.35, 2.4, 1.6); centre('Rockingchair_01', fire.x + Math.sin(fire.ry) * 1.6 - 0.8, fire.z + Math.cos(fire.ry) * 1.5, fire.ry + Math.PI - 0.5) }
            against('potted_plant_02', { walls: ['front', 'back'], tall: false, prefer: -1 }); hang('fancy_picture_frame_01', 'left', -hz * 0.6, 1.45, 1.2); chandelier()
        }
        else if(T === 'dormitorio' || T === 'refugio')
        {
            const fire = fireplace(); on(fire, 'mantel_clock_01', 0.1, 0.05); on(fire, 'brass_candleholders', -0.45, 0.05, 0, 0.45)
            const bed = against(T === 'refugio' ? 'old_bed_frame' : 'GothicBed_01', { walls: ['left', 'right', 'back'], tall: false, prefer: -0.8 }); if(T === 'refugio' && bed) this.blanket(group, bed, F)
            const night = against('painted_wooden_nightstand', { walls: bed ? [bed.f] : ['left'], tall: false, prefer: 0.1, s: 0.9 }); on(night, 'Lantern_01', 0, 0)
            const cab = against('painted_wooden_cabinet', { walls: ['right', 'back', 'left'], tall: false, prefer: 0.8 }); on(cab, 'brass_pot_01', -0.3, 0); on(cab, 'jug_01', 0.25, 0.05, 0.7); on(cab, 'wooden_bowl_01', 0, 0.08)
            const shelf = against('painted_wooden_shelves', { walls: ['front', 'right', 'back'], prefer: 0.9 }); on(shelf, 'brass_pot_02', 0, 0)
            const table = centre('wooden_table_02', hx * 0.35, 0.2, 0.1, { pad: 0.55 }); chairs(table, 'painted_wooden_chair_01', 2); on(table, 'food_apple_01', 0.1, 0.05); on(table, 'food_apple_01', 0.2, -0.02); on(table, 'wooden_cutting_board', -0.2, 0.1, 0.3); on(table, T === 'refugio' ? 'seadogs_compass' : 'brass_pan_01', -0.15, -0.18, 0.8)
            const chest = against('treasure_chest', { walls: ['front', 'left', 'right', 'back'], tall: false, prefer: -0.7 })
            if(T === 'refugio') { against('rubber_boots', { walls: ['front'], tall: false, prefer: 0.3, block: false }); hang('lifebuoy', 'right', hz * 0.65, 1.2, 0.9); hang('wooden_axe', 'left', hz * 0.75, 1.2) }
            else { against('spinning_wheel_01', { walls: ['right', 'back', 'front'], tall: false, prefer: -0.9 }); hang('ornate_mirror_01', 'front', hx * 0.05, 1.2) }
            rug(-hx * 0.15, -0.1, 2.2, 1.5, 0.05); chandelier()
        }
        else if(T === 'comedor')
        {
            const fire = fireplace(['back', 'right', 'left']); on(fire, 'vintage_telephone_wall_clock', 0.45, 0.02, 0, 0.8); on(fire, 'brass_candleholders', -0.35, 0.05, 0, 0.45)
            const table = centre('painted_wooden_table', -hx * 0.42, 0.15, Math.PI / 2, { pad: 0.5, s: 0.85 }); chairs(table, 'WoodenChair_01', 0); chairs(table, 'painted_wooden_chair_01', 4); on(table, 'tea_set_01', 0, 0); on(table, 'wine_bottles_01', 0.55, 0.05, 0.4, 0.9); on(table, 'wooden_bowl_01', -0.6, 0); on(table, 'food_apple_01', -0.6, 0, 0, 1, table ? table.top + 0.04 : 0)
            const heater = against('painted_wooden_cabinet', { walls: ['left', 'right', 'back'], tall: false, prefer: 0.9 }); on(heater, 'brass_pot_01', 0.2, 0); on(heater, 'wicker_basket_01', -0.28, 0, 0.1)
            against('wooden_bookshelf_worn', { walls: ['right', 'back', 'left'], prefer: 0.9 })
            if(fire) for(const s of [-1, 1]) centre('ArmChair_01', fire.x + s * 0.95 + 0.4, fire.z + 1.6, Math.PI + s * 0.45)
            const g = against('gallinera_table', { walls: ['front', 'right'], tall: false, prefer: 0.8 }); on(g, 'potted_plant_02', 0, 0, 0, 0.7)
            hang('fancy_picture_frame_01', 'left', -hz * 0.7, 1.45, 1.3); hang('fancy_picture_frame_01', 'back', -hx * 0.9, 1.5, 0.9); rug(hx * 0.42, -0.2, 2.3, 1.7); chandelier()
        }
        else if(T === 'panaderia')
        {
            const fire = fireplace(['back', 'left']); on(fire, 'brass_pan_01', -0.4, 0.05); on(fire, 'jug_01', 0.4, 0.05)
            // mostrador frente a la puerta y estantes llenos de pan
            const c1 = centre('WoodenTable_01', 0.2, 0.55, 0, { s: 1.35 }), c2 = centre('WoodenTable_01', 0.2 + 2.0, 0.55, 0, { s: 1.0 })
            on(c1, 'CashRegister_01', -0.85, 0, Math.PI, 0.8); for(let k = 0; k < 3; k++) on(c1, 'croissant', 0.05 + k * 0.23, R(-0.12, 0.12), R(0, 6), 1.3); on(c1, 'wicker_basket_01', 0.85, 0)
            for(let k = 0; k < 4; k++) on(c1, 'croissant', 0.78 + (k % 2) * 0.14, -0.06 + Math.floor(k / 2) * 0.12, R(0, 6), 1, c1 ? c1.top + 0.05 : 0)
            on(c2, 'carrot_cake', -0.3, 0, 0, 1.2); on(c2, 'carrot_cake', 0.3, 0, 1, 1.2)
            for(const w of ['right', 'back', 'left']) { const s = against('wooden_bookshelf_worn', { walls: [w], prefer: -0.8 }); if(s) for(let r = 0; r < 5; r++) for(let k = 0; k < 5; k++) if(rand() < 0.78) on(s, rand() < 0.2 ? 'carrot_cake' : 'croissant', -0.5 + k * 0.25, 0.02, R(0, 6), rand() < 0.5 ? 1.2 : 1.45, F + 0.27 + r * 0.345) }
            const t2 = against('wooden_table_02', { walls: ['right', 'left', 'back'], tall: false }); on(t2, 'wooden_cutting_board', 0, 0, 0.2); on(t2, 'wooden_bowl_01', 0.35, 0)
            against('wine_barrel_01', { walls: ['left', 'back', 'right'], tall: false, prefer: 1, s: 0.85 }); const cr = against('wooden_crate_01', { walls: ['front', 'left'], tall: false }); on(cr, 'wicker_basket_02', 0, 0)
            chandelier()
        }
        else if(T === 'posada')
        {
            const fire = fireplace(['left', 'right', 'back']); on(fire, 'mantel_clock_01', 0, 0.05); on(fire, 'brass_candleholders', 0.45, 0.04, 0, 0.45)
            // barra al fondo con botellas y barriles
            const cab = against('vintage_cabinet_01', { walls: ['back'], prefer: 0.75 }); const b1 = against('wine_barrel_01', { walls: ['back'], tall: false, prefer: -0.8 }), b2 = against('wine_barrel_01', { walls: ['back'], tall: false, prefer: -0.6 }); on(b1, 'wine_bottles_01', 0, 0, 0, 0.8); on(b2, 'jug_01', 0, 0)
            const bar = centre('painted_wooden_table', hx * 0.2, -hz + 1.55, 0, { s: 1.05 }); on(bar, 'wine_bottles_01', -0.5, 0); on(bar, 'tea_set_01', 0.4, 0); on(bar, 'Lantern_01', 1.0, 0)
            for(const k of [-1, 0, 1]) if(bar) centre('bar_chair_round_01', bar.x + k * 0.75, bar.z + 0.85, 0, { block: false })
            for(const [x, z] of [[-hx * 0.55, 0.7], [hx * 0.58, 0.9], [-hx * 0.6, hz * 0.68], [hx * 0.6, hz * 0.7]]) { const tb = centre('round_wooden_table_01', x, z, 0, { s: 0.72 }); if(!tb) continue; on(tb, 'Lantern_01', 0, 0, 0, 1); on(tb, 'jug_01', 0.2, 0.15, 1, 0.8); for(let k = 0; k < 3; k++) { const a = k * 2.1 + R(0, 1), px = tb.x + Math.sin(a) * 0.75, pz = tb.z + Math.cos(a) * 0.75; if(free({ x: px, z: pz, w: 0.3, d: 0.3 })) put('wooden_stool_01', px, F, pz, a) } }
            hang('fancy_picture_frame_01', 'right', hz * 0.7, 1.35, 1.3); hang('fancy_picture_frame_01', 'left', hz * 0.72, 1.35, 1.1); chandelier()
        }
        else if(T === 'correos')
        {
            const c = centre('painted_wooden_table', 0.1, -0.35, 0, { s: 1.1 }); on(c, 'CashRegister_01', 0.8, 0, 0, 0.8); on(c, 'cardboard_box_01', -0.6, 0, 0.3, 0.8); on(c, 'vintage_telephone_wall_clock', 0.2, -0.2, 0, 0.9)
            for(const w of ['back', 'left', 'right']) { const d = against('vintage_wooden_drawer_01', { walls: [w], tall: false }); on(d, 'book_encyclopedia_set_01', -0.35, 0); on(d, 'cardboard_box_01', 0.4, 0, R(0, 3), R(0.6, 0.9)) }
            const s = against('wooden_bookshelf_worn', { walls: ['back', 'right', 'left'], prefer: 0.9 }); if(s) for(let r = 0; r < 5; r++) for(let k = 0; k < 3; k++) if(rand() < 0.7) on(s, 'cardboard_box_01', -0.4 + k * 0.4, 0, Math.PI / 2, 0.55, F + 0.27 + r * 0.345)
            for(let k = 0; k < 4; k++) { const b = against('cardboard_box_01', { walls: ['front', 'left', 'right'], tall: false, prefer: k % 2 ? 1 : -1, s: 1.15 }); if(rand() < 0.6) on(b, 'cardboard_box_01', 0, 0, 0.3, 0.9) }
            against('vintage_suitcase', { walls: ['right', 'front'], tall: false }); against('painted_wooden_bench', { walls: ['front', 'left'], tall: false }); against('vintage_grandfather_clock_01', { walls: ['back', 'left', 'right'] }); chandelier()
        }
        else if(T === 'granero')
        {
            for(const [x, z, y, ry] of [[-hx + 0.8, -hz + 0.7, 0, 0.1], [-hx + 2.4, -hz + 0.7, 0, -0.1], [-hx + 1.5, -hz + 0.75, 1.1, 0.2], [hx - 0.9, -hz + 0.8, 0, 1.4]]) { prop('bale', x, F + y * 0.9, z, ry, 0.9); if(!y) { taken.push({ x, z, w: 1.6, d: 1.4 }); solid(x, z, 1.5, 1.2, ry) } }
            prop('haystack', hx - 1.3, F - 0.1, 0.4, 0, 0.55); taken.push({ x: hx - 1.3, z: 0.4, w: 2.2, d: 2.2 }); solid(hx - 1.3, 0.4, 1.7, 1.7, 0)
            const tb = against('wooden_table_02', { walls: ['left', 'back'], tall: false }); on(tb, 'bench_vice_01', -0.25, 0); on(tb, 'watering_can_metal_01', 0.3, 0)
            against('wooden_ladder', { walls: ['back', 'left', 'right'], s: 1.35, tall: false }); against('wine_barrel_01', { walls: ['left', 'front'], tall: false, prefer: 0.8 }); against('wine_barrel_01', { walls: ['left', 'front'], tall: false, prefer: 0.6 }); const c = against('wooden_crate_02', { walls: ['front', 'left'], tall: false }); on(c, 'wicker_basket_02', 0, 0.2); against('wooden_crate_01', { walls: ['front', 'right'], tall: false }); hang('rusted_spade_01', 'left', -hz * 0.5, 0.2, 1.2); hang('wooden_axe', 'right', -hz * 0.3, 1.1); h.lampOn = 7; put('wooden_lantern_01', 0, plan.ceil - 0.8, 0)
        }
        else if(T === 'taller')
        {
            const t1 = against('wooden_table_02', { walls: ['left', 'back', 'right'], tall: false, s: 1.15 }); on(t1, 'bench_vice_01', -0.4, 0.1); on(t1, 'Lantern_01', 0.35, 0); const t2 = against('gallinera_table', { walls: ['back', 'right'], tall: false }); on(t2, 'wicker_basket_01', 0, 0)
            against('wooden_ladder', { walls: ['back', 'right', 'left'], s: 1.3, tall: false }); against('barrel_stove', { walls: ['right', 'back'], tall: false }); against('wooden_bookshelf_worn', { walls: ['back', 'right', 'left'] }); for(let k = 0; k < 3; k++) { const c = against(k % 2 ? 'wooden_crate_02' : 'wooden_crate_01', { walls: ['front', 'right', 'left'], tall: false }); on(c, 'wooden_bowl_01', 0, 0) }
            prop('bale', -hx + 0.9, F, hz - 0.8, 0.2, 0.85); against('wine_barrel_01', { walls: ['left', 'right'], tall: false }); centre('wooden_stool_02', -0.4, -0.5, 0.4, { s: 1.8, block: false }); hang('wooden_axe', 'left', hz * 0.7, 1.2); hang('rusted_spade_01', 'right', hz * 0.05, 0.3, 1.1); chandelier()
        }
        else if(T === 'molino')
        {
            // muelas y eje que baja de las aspas
            const cyl = (r0, r1, hgt, y, name, seg = 28) => { const g = new THREE.CylinderGeometry(r0, r1, hgt, seg); const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.85), 3)); const m = new THREE.Mesh(g, this.inside(name)); m.position.set(0, y, -0.55); m.castShadow = m.receiveShadow = true; group.add(m); return m }
            cyl(0.82, 0.88, 0.62, F + 0.31, 'planks'); cyl(0.74, 0.74, 0.2, F + 0.73, 'stone'); h.mill = cyl(0.7, 0.7, 0.2, F + 0.95, 'stone'); h.axle = cyl(0.09, 0.09, plan.ceil - F - 1.05, (plan.ceil + F + 1.05) / 2, 'log_side', 12); cyl(0.32, 0.12, 0.35, F + 1.45, 'planks', 8)
            taken.push({ x: 0, z: -0.55, w: 1.9, d: 1.8 }); solid(0, -0.55, 1.5, 1.5, 0)
            for(const a of [1.35, 1.75, 4.6, 5.0]) { const x = Math.sin(a) * 1.75, z = Math.cos(a) * 1.75; put(a < 2 ? 'wine_barrel_01' : 'wooden_crate_01', x, F, z, a + Math.PI, 0.72) }
            put('wicker_basket_02', 0.55, F + 0.62, 0.05, 0, 1); put('wooden_ladder', -1.25, F, 0.35, 0.9, 1.25); put('wooden_lantern_01', 0.9, plan.ceil - 0.8, 0.6); h.lampOn = 6
        }
        if(h.lampOn === undefined) h.lampOn = 8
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

    // colchón y manta para el somier de hierro
    blanket(group, bed, F)
    {
        const g = new THREE.Group(); g.position.set(bed.x, F, bed.z); g.rotation.y = bed.ry; group.add(g)
        const soft = (name, x, y, z, sx, sy, sz, shade) => { const geo = new THREE.BoxGeometry(sx, sy, sz, 10, 3, 14), p = geo.attributes.position, u = geo.attributes.uv; for(let i = 0; i < p.count; i++) { const e = (1 - Math.abs(p.getX(i)) / sx * 2) * (1 - Math.abs(p.getZ(i)) / sz * 2); if(p.getY(i) > 0) p.setY(i, p.getY(i) + Math.min(0.05, e * 0.3) + Math.sin(p.getX(i) * 9 + p.getZ(i) * 5) * 0.008); u.setXY(i, p.getX(i) * 1.6, p.getZ(i) * 1.6) } geo.computeVertexNormals(); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(shade), 3)); const m = new THREE.Mesh(geo, this.inside(name)); m.position.set(x, y, z); m.receiveShadow = true; g.add(m) }
        soft('canvas', 0, 0.5, 0, 0.84, 0.18, 1.86, 1); soft('rug', 0, 0.56, 0.3, 0.92, 0.14, 1.3, 0.9); soft('wall_plaster', 0, 0.63, -0.72, 0.56, 0.1, 0.32, 1.1)
    }

    // ── cada fotograma ──
    // Nadie debe quedarse encajado entre muebles: se inunda la planta desde la puerta y, si queda un hueco
    // sin salida, el mueble más pequeño que lo cierra deja de estorbar.
    clearPockets(h)
    {
        const S = 0.1, W = h.plan.W / 2, D = h.plan.D / 2, front = h.plan.front ?? D, nx = Math.ceil(W * 2 / S), nz = Math.ceil((front + D) / S)
        const boxes = this.colliders.boxes.filter(b => b !== h.leaf && Math.hypot(b.x - h.e.x, b.z - h.e.z) < Math.hypot(W, D) + 4)
        const spots = []
        for(let j = 0; j <= nz; j++) for(let i = 0; i <= nx; i++) spots.push(h.world(-W + i * S, -D + j * S))
        const gap = (b, p) => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.hw), Math.max(0, Math.abs(dx * s + dz * c) - b.hd)) }
        for(let round = 0; round < 14; round++)
        {
            const room = new Float32Array(spots.length).fill(9)
            for(const b of boxes) if(!b.off) for(let k = 0; k < spots.length; k++) room[k] = Math.min(room[k], gap(b, spots[k]))
            // desde el umbral
            const seen = new Uint8Array(spots.length), queue = [], di = Math.round((h.plan.door.u + W) / S), cols = nx + 1
            for(let j = nz; j >= 0 && !queue.length; j--) { const k = j * cols + di; if((nz - j) * S > 0.3 && room[k] > 0.41) { queue.push(k); seen[k] = 1 } }
            for(let n = 0; n < queue.length; n++) { const k = queue[n], i = k % cols; for(const q of [i > 0 ? k - 1 : -1, i < nx ? k + 1 : -1, k - cols, k + cols]) if(q >= 0 && q < spots.length && !seen[q] && room[q] > 0.41) { seen[q] = 1; queue.push(q) } }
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
            const guilty = h.solids.filter(b => !b.off && lost.some(k => gap(b, spots[k]) < 0.6)).sort((a, b) => a.hw * a.hd - b.hw * b.hd)[0]
            if(!guilty) return
            guilty.off = true
        }
    }

    update(dt, elapsed, player)
    {
        const p = player.position
        const near = this.houses.map(h => ({ h, d: Math.hypot(h.door.x - p.x, h.door.z - p.z) + Math.abs((h.e.y ?? 0) - p.y) * 2 })).sort((a, b) => a.d - b.d)
        let inside = null
        for(const { h, d } of near)
        {
            // la puerta se abre al acercarse y se cierra al alejarse
            const [lx, lz] = h.local(p.x, p.z), front = h.plan.front ?? h.plan.D / 2, level = Math.abs(p.y - (h.e.y ?? 0)) < 2
            const within = level && Math.abs(lx) < h.plan.W / 2 && Math.abs(lz) < h.plan.D / 2 && lz < front - 0.1
            if(within) inside = h
            h.want = level && !!(this.items || this.failed) && (h.want ? d < 2.9 : d < 1.9) // cerrada hasta que estén los muebles
            if(h.want || h.open > 0.001)
            {
                h.open += ((h.want ? 1 : 0) - h.open) * (1 - Math.exp(-dt * 5))
                const swing = h.open < 0.002 ? 0 : h.open
                for(const pivot of h.hinges) pivot.rotation.y = -pivot.userData.side * swing * 1.75
                h.leaf.off = h.open > 0.35
            }
            // cristales y muebles: solo cerca
            const show = d < reach.rooms
            if(show && !h.interior && this.items) { this.furnish(h); this.clearPockets(h) }
            if(h.interior) h.interior.visible = show
            if((show && !!h.interior) !== h.seen) { h.seen = show && !!h.interior; for(const pane of h.panes ?? []) pane.material = show && h.interior ? pane.userData.swap.near : pane.userData.swap.far }
            for(const pivot of h.hinges) pivot.visible = d < reach.lod + 16
            if(h.mill && show) { h.mill.rotation.y = h.axle.rotation.y = elapsed * 0.7 }
        }
        this.current = inside
        // salvaguarda: si aun así el jugador empuja encajado entre muebles, se apartan
        const held = this.held ??= { x: 0, z: 0, t: 0 }
        if(!inside || player.speed < 1.2 || Math.hypot(p.x - held.x, p.z - held.z) > 0.3) { held.x = p.x; held.z = p.z; held.t = 0 }
        else if((held.t += dt) > 1.5)
        {
            held.t = 0
            const touching = inside.solids?.filter(b => { if(b.off) return false; const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - b.hw), Math.max(0, Math.abs(dx * s + dz * c) - b.hd)) < 0.5 }) ?? []
            if(touching.length > 1) for(const b of touching) b.off = true
        }
        // las dos casas más cercanas se reparten las lámparas
        const lit = near.filter(n => n.h.interior && n.d < 22).sort((a, b) => (b.h === inside) - (a.h === inside)).slice(0, 2)
        for(let k = 0; k < 2; k++)
        {
            const h = lit[k]?.h, lamp = this.lights[k], fire = this.lights[k + 2]
            lamp.power.value = h ? h.lampOn * (0.2 + day.night.value * 0.12) : 0; if(h) lamp.position.value.copy(h.lamp)
            const flicker = 0.85 + Math.sin(elapsed * 11 + k) * 0.08 + Math.sin(elapsed * 23.7) * 0.07 + Math.sin(elapsed * 5.1) * 0.06
            fire.power.value = h?.fire ? 2.1 * flicker : 0; if(h?.fire) fire.position.value.copy(h.fire)
        }
    }
}

// Cajas fundidas en una geometría, con UV en metros y color por vértice
export function boxGeometry(list, shade)
{
    const p = [], n = [], u = [], c = [], ix = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3()
    list.forEach((b, k) =>
    {
        const geo = new THREE.BoxGeometry(b.sx, b.sy, b.sz), base = p.length / 3, gp = geo.attributes.position, gn = geo.attributes.normal, gu = geo.attributes.uv
        const long = b.sx > b.sy ? (b.sx > b.sz ? 0 : 2) : (b.sy > b.sz ? 1 : 2), o1 = (k * 0.37) % 1, o2 = (k * 0.61) % 1
        m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(UP, b.ry ?? 0), new THREE.Vector3(1, 1, 1))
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
