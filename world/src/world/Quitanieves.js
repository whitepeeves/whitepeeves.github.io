import * as THREE from 'three/webgpu'
import { attribute, uniformArray, varying, vec4, float, int, smoothstep, step, max, min, positionWorld, positionGeometry, exp, Fn, Loop } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { snow, MAP } from './snowcover.js'
import { fromLibrary } from './materials.js'
import { refreshAll } from '../engine/Still.js'
import { aridity, ashes, coldness, tunnelOf } from './wild.js'
import { CITY } from '../config.js'

// La cuña quitanieves y lo que hace con la nieve de la vía.
//  1. la cuña en V, atornillada al frente de la locomotora cuando hay nieve
//  2. la vía entera, metro a metro: cuánta nieve ha caído desde que pasó el último tren y cuánto se ha amontonado a los lados
//  3. un mapa cenital de eso alrededor del jugador, que lee el manto (snowcover.lying): corredor abierto, cordones y la ola delante de la cuña
//  4. la nieve que salta: polvo y terrones con peso
export const NOSE = 8.75, WING = 7.05, HALF = 1.62 // punta, arranque de las alas y media anchura, en metros desde el centro de la locomotora
const clamp = THREE.MathUtils.clamp, SLOTS = 4

// ── 1. la cuña: dos vertederas alabeadas que se juntan en la proa
let parts = null
function geometry()
{
    if(parts) return parts
    const N = 22, H = 10, y0 = 0.36, black = [], red = [], steel = []
    const at = (s, t, side, back = 0) =>
    {
        // s: de la proa al ala; t: de abajo arriba. Abajo muerde hacia delante, a media altura se hunde y arriba vuelca hacia fuera
        const z = side * (0.02 + s * HALF), top = 1.05 + s * 0.42, y = y0 + t * top, curl = Math.sin(t * Math.PI * 0.62) * 0.34 - t * t * 0.22 * s
        const x = NOSE - s * (NOSE - WING) * 1.0 - curl * (0.55 + s * 0.45) - back, out = t * t * 0.2 * s * side
        return [x, y, z + out]
    }
    const sheet = (list, side, t0, t1, rows, back) =>
    {
        const p = [], uv = []; const quad = (a, b, c, d, f) => { const v = f ? [a, c, b, a, d, c] : [a, b, c, a, c, d]; for(const q of v) { p.push(...q); uv.push((q[2] + q[0] * 0.5) * 0.9, q[1] * 0.9) } }
        for(let i = 0; i < N; i++) for(let j = 0; j < rows; j++) { const f = (u, v) => at(u / N, t0 + (t1 - t0) * v / rows, side, back); quad(f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j), side > 0) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); list.push(g)
    }
    const V = a => new THREE.Vector3(...a), rod = (list, a, b, r) => { const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 8).toNonIndexed(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); list.push(g) }
    const line = (list, side, t, r, n = 14) => { for(let i = 0; i < n; i++) rod(list, V(at(i / n, t, side)), V(at((i + 1) / n, t, side)), r) }
    const box = (list, x0, x1, y, yy, z0, z1) => list.push(new THREE.BoxGeometry(x1 - x0, yy - y, z1 - z0).translate((x0 + x1) / 2, (y + yy) / 2, (z0 + z1) / 2).toNonIndexed())
    for(const side of [-1, 1])
    {
        sheet(steel, side, 0, 0.13, 2, -0.012); sheet(black, side, 0.0, 0.86, H, 0); sheet(red, side, 0.86, 1, 2, 0)
        line(red, side, 1, 0.028); line(steel, side, 0, 0.022); for(const t of [0.3, 0.58]) for(let k = 1; k < 12; k++) { const q = V(at(k / 12, t, side, -0.012)); steel.push(new THREE.SphereGeometry(0.02, 6, 4).translate(q.x, q.y, q.z).toNonIndexed()) }
        // canto del ala, costillas y tornapuntas por detrás
        for(let j = 0; j < 8; j++) rod(black, V(at(1, j / 8, side)), V(at(1, (j + 1) / 8, side)), 0.026)
        for(const s of [0.25, 0.5, 0.75, 0.97]) { for(let j = 0; j < 6; j++) rod(black, V(at(s, j / 6, side, 0.05)), V(at(s, (j + 1) / 6, side, 0.05)), 0.035); rod(black, V(at(s, 0.72, side, 0.05)), new THREE.Vector3(6.95, 1.35, side * Math.min(1.2, 0.35 + s)), 0.032); rod(black, V(at(s, 0.18, side, 0.05)), new THREE.Vector3(6.75, 0.86, side * Math.min(0.62, 0.2 + s * 0.5)), 0.032) }
    }
    for(let j = 0; j < 8; j++) rod(steel, V(at(0, j / 8, 0.01)), V(at(0, (j + 1) / 8, 0.01)), 0.04)
    box(black, 6.62, 7.5, 0.62, 0.76, -0.66, 0.66); box(black, 6.9, 7.3, 0.76, 1.0, -0.5, 0.5)
    const pack = list => mergeGeometries(list.map(g => { for(const k of Object.keys(g.attributes)) if(!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g }))
    return parts = { black: pack(black), red: pack(red), steel: pack(steel) }
}
let paint = null
export function plough()
{
    if(!paint)
    {
        const mk = (c, m) => { const q = fromLibrary('st_paint', { side: THREE.DoubleSide }); q.color.set(c); q.metalness = m; q.userData.snow = 'coach'; return q }
        paint = { black: mk('#2a2b2e', 0.35), red: mk('#a8231a', 0.2), steel: mk('#a9adb2', 0.75) }
    }
    const g = new THREE.Group(); for(const [k, geo] of Object.entries(geometry())) { const m = new THREE.Mesh(geo, paint[k]); m.castShadow = m.receiveShadow = true; g.add(m) }
    g.visible = false; return g
}

// perfil del cordón: cara tendida hacia la vía, cresta y falda larga hacia fuera (0..1)
const FOOT = 1.7, CREST = 2.45, SKIRT = 5.0
export const ridge = (d) => { const s = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }; return s(FOOT, CREST, d) * s(SKIRT, CREST - 0.2, d) }

export class Quitanieves
{
    constructor({ scene, renderer, track, snowScene })
    {
        // todas las líneas seguidas en una sola lista; de cada metro, cuál va antes y cuál después
        const tracks = track; track = tracks.flat(); this.renderer = renderer; this.track = track; const n = this.n = track.length
        this.from = []; this.after = new Int32Array(n); this.before = new Int32Array(n); let at = 0
        for(const t of tracks) { this.from.push(at); for(let i = 0; i < t.length; i++) { const next = t.open && i === t.length - 1 ? at + i : at + (i + 1) % t.length; this.after[at + i] = next; if(next !== at + i) this.before[next] = at + i } if(t.open) this.before[at] = at; at += t.length }
        this.mark = new Float32Array(n); this.berm = new Float32Array(n); this.depth = 0; this.tick = 0; this.dirty = true
        this.bare = Float32Array.from(track, p => tunnelOf(p.x, p.z) || (Math.abs(p.x - CITY.x) < 52 && p.z < 0 && p.z > -44) ? 0 : (1 - aridity(p.x, p.z)) * (1 - ashes(p.x, p.z))) // ni en los túneles, ni bajo la nave de Iron Bay, ni en el desierto cuaja
        // casillero para saber qué metro de vía hay junto a un punto
        this.grid = new Map(); track.forEach((p, i) => { const k = Math.floor(p.x / 6) * 4096 + Math.floor(p.z / 6); if(!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(i) })
        this.normal = track.map((p, i) => { const a = track[this.before[i]], b = track[this.after[i]], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [-(b.z - a.z) / l, (b.x - a.x) / l] })
        this.setupMap(); this.setupClods(scene)
    }

    // ── 3. cinta a lo largo de la vía vista desde arriba
    setupMap()
    {
        const n = this.n, W = 6, position = new Float32Array(n * 6), index = []; this.data = new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)
        for(let i = 0; i < n; i++) { const p = this.track[i], [nx, nz] = this.normal[i], e = this.after[i]; for(const [j, s] of [[0, -1], [1, 1]]) { position.set([p.x + nx * W * s, 0, p.z + nz * W * s], (i * 2 + j) * 3); this.data.setXYZ(i * 2 + j, W * s, 0, 0) } index.push(i * 2, i * 2 + 1, e * 2, i * 2 + 1, e * 2 + 1, e * 2) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(position, 3)); g.setAttribute('via', this.data); g.setIndex(index)
        this.locos = uniformArray(Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 1e5, 1, 0))); this.loads = uniformArray(Array.from({ length: SLOTS }, () => new THREE.Vector4()))
        const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, blending: THREE.NoBlending })
        m.depthNode = varying(attribute('via', 'vec3')).x.abs().div(8) // donde dos vías van juntas, manda la más cercana
        m.fragmentNode = Fn(() =>
        {
            const v = varying(attribute('via', 'vec3')), lat = v.x.abs(), fresh = v.y.toVar(), berm = v.z.toVar(), bow = float(0).toVar()
            Loop({ start: int(0), end: int(SLOTS), type: 'int', condition: '<' }, ({ i }) =>
            {
                const q = this.locos.element(i), load = this.loads.element(i).x, push = this.loads.element(i).y, d = positionWorld.xz.sub(q.xy)
                const x = d.x.mul(q.z).sub(d.y.mul(q.w)), z = d.x.mul(q.w).add(d.y.mul(q.z)).abs()
                // por delante de la hoja, la ola que empuja; por detrás, limpio
                const blade = float(NOSE).sub(min(z, HALF).mul((NOSE - WING) / HALF)), ahead = x.sub(blade), here = step(z, 5)
                fresh.mulAssign(float(1).sub(step(ahead, 0.02).mul(step(-9, x)).mul(step(z, 2.2)).mul(this.loads.element(i).z)))
                const heap = exp(max(ahead, 0).div(0.62).negate()).mul(step(-0.12, ahead)).mul(smoothstep(4.2, 2.6, ahead)).mul(smoothstep(2.7, 1.35, z))
                // junto a las alas, la nieve rueda hacia los lados y se va posando sobre el cordón
                const roll = smoothstep(9.2, 7.6, x).mul(smoothstep(1.5, 6.2, x)).mul(smoothstep(1.5, 2.1, z)).mul(smoothstep(3.9, 2.3, z))
                bow.assign(max(bow, max(heap.mul(load), roll.mul(push)).mul(here)))
            })
            return vec4(lat.add(1), fresh, berm, bow)
        })()
        this.scene = new THREE.Scene(); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.scene.add(mesh)
        this.target = new THREE.RenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: true, generateMipmaps: false })
        this.camera = new THREE.OrthographicCamera(-MAP / 2, MAP / 2, MAP / 2, -MAP / 2, 1, 190); this.camera.up.set(0, 0, -1)
    }

    // las vías del Gran Ferrocarril: donde aún no están tendidas, la nieve se queda como está
    survey()
    {
        const g = this.gran; this.bald ??= new Uint8Array(this.n); if(!g) return; const sig = Object.entries(g.vida.tramos).map(([k, p]) => k + ':' + Math.round(p[0] * 60)).join(); if(sig === this.sig) return; this.sig = sig; this.some = !!sig
        for(const k of [2, 3]) for(let i = 0, a = this.from[k], b = this.from[k + 1] ?? this.n; a + i < b; i++) this.bald[a + i] = g.built(i, -36) ? 0 : 1
    }
    upload()
    {
        const a = this.data.array, n = this.n
        this.survey(); for(let i = 0; i < n; i++) { const f = this.bald[i] ? 1 : Math.max(0, this.depth - this.mark[i]), b = this.berm[i]; a[i * 6 + 1] = a[i * 6 + 4] = f; a[i * 6 + 2] = a[i * 6 + 5] = b }
        this.data.needsUpdate = true
    }

    // ── 4. terrones
    setupClods(scene)
    {
        const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for(let i = 0; i < p.count; i++) { const h = Math.sin(p.getX(i) * 4.1 + p.getY(i) * 3.3 + p.getZ(i) * 5.7) * 0.34 + 0.9; p.setXYZ(i, p.getX(i) * h * 1.25, p.getY(i) * h * 0.72, p.getZ(i) * h) } g.computeVertexNormals()
        const m = new THREE.MeshStandardNodeMaterial({ color: '#eef3fa', roughness: 0.75 }); m.userData.snow = false
        this.clods = Array.from({ length: 360 }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: 0, age: 9, down: 0, spin: Math.random() * 6 }))
        this.mesh = new THREE.InstancedMesh(g, m, this.clods.length); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.userData.noShelter = true; this.mesh.visible = false; scene.add(this.mesh); this.next = 0; this.o = new THREE.Object3D()
    }
    throwClod(x, y, z, vx, vy, vz, r) { const c = this.clods[this.next++ % this.clods.length]; c.p.set(x, y, z); c.v.set(vx, vy, vz); c.r = r; c.age = 0; c.down = 0 }

    // distancia al eje y metro de vía más cercano
    nearest(x, z)
    {
        let best = -1, d = 36; const a = Math.floor(x / 6), b = Math.floor(z / 6)
        for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++) for(const k of this.grid.get((a + i) * 4096 + b + j) ?? []) { const p = this.track[k], e = (p.x - x) ** 2 + (p.z - z) ** 2; if(e < d) { d = e; best = k } }
        return best < 0 ? null : { i: best, d: Math.sqrt(d) }
    }
    // para el jugador: nieve de más (o de menos) junto a la vía
    extra(x, z, depth) { const q = this.nearest(x, z); if(!q || q.d > SKIRT) return depth; return (q.d < 1.8 && !this.bald?.[q.i] ? Math.max(0, this.depth - this.mark[q.i]) : depth) + this.berm[q.i] * ridge(q.d) }

    update(dt, { depth, trains, focus, vapour, captured, wind })
    {
        const was = this.depth, n = this.n; this.depth = depth; const melt = Math.min(0, depth - was)
        for(let i = 0; i < n; i++) { if(this.mark[i] > depth) this.mark[i] = depth; if(melt && this.berm[i] > 0) this.berm[i] = Math.max(0, this.berm[i] + melt * 0.8 * (depth > 0.01 ? 1 : 1.6)) }
        const cold = this.some !== false && this.gran && coldness(focus.x, focus.z) > 0.02 // donde hay nieve todo el año, la vía tendida se mantiene limpia
        if(depth < 0.002 && !cold && this.berm.every(b => b < 0.01)) { snow.railOn.value = 0; if(this.mesh.visible) this.fly(dt); for(const t of trains) if(t.convoy) this.mount(t.convoy, false, focus); return }
        snow.railOn.value = 1
        let moving = false
        for(let k = 0; k < SLOTS; k++) { this.locos.array[k].set(0, 1e5, 1, 0); this.loads.array[k].set(0, 0, 0, 0) }
        let slot = 0
        trains.forEach(t =>
        {
            // también limpian los que van lejos, sin modelo
            const way = t.sentido ?? 1, s = t.s + way * (NOSE - 1.2), n = t.line.length, lanes = t.pistas ? t.pistas(s) : [t.line.index], base = this.from[lanes[0]]
            // la nieve que hay por delante carga la hoja; si es poca, apenas forma ola
            let front = 0; for(let i = 1; i < 5; i++) { const q = base + (Math.floor(s) + i * way + n) % n; front += Math.max(0, depth - this.mark[q]) * this.bare[q] / 4 }
            const brisk = clamp(t.speed / 4, 0, 1), want = Math.min(0.95, front * 1.9), o = t.snowLoad ??= { load: 0, push: 0, from: Math.floor(s) }
            o.load += (want * (0.45 + brisk * 0.55) - o.load) * Math.min(1, dt * (t.speed > 0.1 ? 1.6 : 0.02)); o.push += (Math.min(0.8, front * 1.5) * brisk - o.push) * Math.min(1, dt * 1.8)
            // al pasar: la vía queda limpia y lo apartado se apelmaza en el cordón
            let steps = (Math.floor(s) - o.from) * way; if(steps < 0) steps += n; if(steps > 40) { steps = 0 }
            for(const l of lanes) for(let i = 0; i < steps; i++) { const q = this.from[l] + (o.from + i * way + n) % n, f = Math.max(0, depth - this.mark[q]) * this.bare[q]; if(f > 0.004) { this.berm[q] = Math.min(1.25, this.berm[q] + f * 1.05 * (1 - this.berm[q] / 1.45)); this.mark[q] = depth } }
            o.from = Math.floor(s)
            const c = t.convoy; if(!c) return; this.mount(c, true, focus); const box = c.boxes[0], cos = Math.cos(box.rot), sin = Math.sin(box.rot)
            const d = Math.hypot(box.x - focus.x, box.z - focus.z); if(d < MAP * 0.75 && t.speed > 0.02) moving = true
            if(slot < SLOTS) { this.locos.array[slot].set(box.x, box.z, cos, sin); this.loads.array[slot++].set(o.load, o.push, 1, 0) }
            if(d < 80 && front > 0.03 && t.speed > 1.2) this.spray(dt, t, box, cos, sin, front, vapour, wind)
        })
        if((this.tick += dt) > (moving ? 0.1 : 0.5)) { this.tick = 0; this.upload(); this.dirty = true }
        if(captured && (moving || this.dirty || this.at !== captured)) this.render(captured)
        this.fly(dt)
    }

    // la cuña se monta y se quita sin que se vea: lejos, o con el tren parado en una estación
    mount(t, on, focus)
    {
        if(!t.plough || t.plough.visible === on) return
        const b = t.boxes[0], far = Math.hypot(b.x - focus.x, b.z - focus.z) > 70
        if(far || !t.plough.userData.ready || t.speed < 0.1) { t.plough.visible = on; t.plough.userData.ready = true }
    }

    render(c)
    {
        this.dirty = false; this.at = c; const r = this.renderer, cam = this.camera, state = THREE.RendererUtils.resetRendererState(r)
        cam.position.set(c.x, 95, c.z); cam.lookAt(c.x, 0, c.z); cam.updateMatrixWorld()
        r.setRenderTarget(this.target); r.setClearColor(0x000000, 0); r.clear(); r.render(this.scene, cam); THREE.RendererUtils.restoreRendererState(r, state)
        if(snow.rail.value !== this.target.texture) { snow.rail.value = this.target.texture; refreshAll() }
    }

    spray(dt, t, b, cos, sin, front, vapour, wind)
    {
        const v = t.speed, power = Math.min(1, front * 3.2) * Math.min(1, v / 7), put = (x, z) => [b.x + x * cos + z * sin, b.z - x * sin + z * cos], dir = (x, z) => [x * cos + z * sin, -x * sin + z * cos]
        this.debt = (this.debt ?? 0) + dt * power * 90; this.haze = (this.haze ?? 0) + dt * power * 26
        while(this.debt > 1)
        {
            this.debt--; const s = Math.random(), side = Math.random() < 0.5 ? -1 : 1, [x, z] = put(NOSE - s * 1.7 + 0.1, side * (s * HALF + 0.12)), [vx, vz] = dir(v * (0.55 + Math.random() * 0.35), side * (0.8 + v * (0.12 + Math.random() * 0.34)))
            this.throwClod(x, 0.45 + Math.random() * (0.5 + s * 0.6), z, vx, 0.7 + v * (0.08 + Math.random() * 0.24), vz, 0.012 + Math.random() ** 3 * 0.075 * (0.5 + power))
        }
        while(this.haze > 1)
        {
            this.haze--; const s = 0.3 + Math.random() * 0.7, side = Math.random() < 0.5 ? -1 : 1, [x, z] = put(NOSE - s * 1.7, side * (s * HALF + 0.25)), [vx, vz] = dir(v * 0.45, side * (1.4 + v * 0.3 * Math.random()))
            vapour?.emit(x, 0.7 + Math.random() * 0.7, z, vx, 0.8 + v * 0.12 * Math.random(), vz, { life: 1.3 + Math.random() * 0.8, size: 0.45, grow: 2.6, alpha: 0.24 + power * 0.32, tone: 1.22, drag: 1.7, rise: -0.5, fade: 1.3, soft: Math.random() < 0.35 })
        }
    }

    fly(dt)
    {
        const o = this.o; let any = false
        this.clods.forEach((c, i) =>
        {
            c.age += dt
            if(c.r > 0)
            {
                any = true
                if(!c.down)
                {
                    c.v.y -= 9.8 * dt; c.v.multiplyScalar(1 - dt * 0.35); c.p.addScaledVector(c.v, dt); c.spin += dt * 9
                    const q = c.v.y < 0 ? this.nearest(c.p.x, c.p.z) : null, floor = c.v.y < 0 ? (q ? (q.d < 1.7 ? Math.max(0, this.depth - this.mark[q.i]) + 0.12 : this.depth + this.berm[q.i] * ridge(q.d)) : this.depth) : -1
                    if(c.p.y < floor + c.r * 0.4) { c.p.y = floor + c.r * 0.35; c.down = c.age }
                }
                // al posarse se deshace en el montón
                else if(c.age - c.down > 2.5) { c.r *= 1 - dt * 0.8; if(c.r < 0.012) c.r = 0 }
            }
            o.position.copy(c.r > 0 ? c.p : o.position.set(0, -60, 0)); o.rotation.set(c.spin, c.spin * 0.7, i); o.scale.setScalar(Math.max(c.r, 1e-4)); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix)
        })
        this.mesh.visible = any; this.mesh.instanceMatrix.needsUpdate = true
    }
}
