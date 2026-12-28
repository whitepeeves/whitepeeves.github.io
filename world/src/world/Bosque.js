import * as THREE from 'three/webgpu'
import { NUEVA, golden, ashes, snowline, sample, shore, slope, clear, fresh, ambar, aridity, coldness, marsh, redwood, trailGap, PONDS, height, GRID } from './wild.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { shell } from './lod.js'
import { FLOWERS } from './Flora.js'
import { billboards, leafFall } from './Horizon.js'
import { MEDIO } from './island.js'
import { Mason, stuff } from './mason.js'
import { cull } from './Chunks.js'
import { uniform } from '../engine/Still.js'

// El campo de las tierras nuevas. De lejos, cada árbol es su silueta; alrededor de ti se cambian por árboles de verdad con su
// tronco macizo, y brotan matas, helechos, flores, juncos, cactus y peñas. Todo sale de una semilla por celda, así que no se
// carga ni se guarda nada: por mucho que crezca el mapa, solo existe lo que tienes cerca.
// metros a los que la silueta pasa a árbol (los normales y las secuoyas) y cuánto más lejos llegan matas, flores y peñas: lo manda la calidad
export const relevo = { swap: uniform(62), giant: uniform(118), k: 1 }
export const alcance = (q) => { relevo.swap.value = q.trees ?? 62; relevo.giant.value = (q.trees ?? 62) * 1.45 + 28; relevo.k = q.wide ?? 1 }
const CELL = 16, STEP = 5, KINDS = ['oak', 'birch', 'cherry', 'pine'], TRUNK = { oak: 0.45, birch: 0.3, cherry: 0.36, pine: 0.3 }
const groves = valueNoise(141), patches = valueNoise(59), V = THREE.Vector3, UP = new V(0, 1, 0)
const seed = (i, j) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0
const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const plains = (x, z) => NUEVA ? golden(x, z) > 0.45 : x > 1180 && z > -1120

export class Bosque
{
    constructor({ scene, colliders, assets, vegetation, highlands, prairie, desert })
    {
        Object.assign(this, { scene, colliders, assets, vegetation }); this.pools = {}; this.cache = new Map(); this.at = null; this.vetos = [] // corros sin matas: los campamentos de obra (Campamentos.js)
        this.trees = new Map(); if(!NUEVA) this.sow(); this.build(highlands, prairie, desert); if(!NUEVA) this.camps(); this.sectores = new Map()
    }

    // ── dónde hay árboles: una rejilla de 7 m con su sitio movido, así no se amontonan
    sow()
    {
        // la rejilla se cuenta desde la esquina de antes: así, al crecer el mapa, los árboles de siempre no se mueven
        const { x0, z0 } = MEDIO, { cell, w, h } = GRID, west = Math.ceil((x0 - GRID.x0) / 7), sizes = this.vegetation.treeSizes, S = 7, sectors = new Map(), tiles = { oak: 0, birch: 1, cherry: 2, pine: 3 }; let total = 0
        for(let j = 0; j < h * cell / S; j++) for(let i = -west; i < w * cell / S - west; i++)
        {
            const cx = x0 + (i + 0.5) * S, cz = z0 + (j + 0.5) * S; if(!fresh(cx, cz)) continue
            const rand = mulberry32(seed(i, j)), x = cx + (rand() - 0.5) * 5.4, z = cz + (rand() - 0.5) * 5.4, y = sample(x, z); if(y < 0.35 || y > 104 || shore(x, z) < 12 || aridity(x, z) > 0.2) continue
            const wood = fbm(groves, x * 0.013, z * 0.013, 3), giant = redwood(x, z) > 0.5 && y < 60, wet = marsh(x, z), open = plains(x, z), rust = ambar(x, z) > 0.5, cold = coldness(x, z), steep = slope(x, z, 3); if(steep > 1.05 || y > 58 + wood * 46) continue
            let p = open ? step(0.6, 0.72, wood) * 0.6 + 0.008 : wet > 0.5 ? step(0.4, 0.58, wood) * 0.72 + 0.03 : step(0.45, 0.58, wood) * 0.78 + (y > 14 || steep > 0.3 ? 0.14 : 0.012)
            const big = giant && (i & 1) === 0 && (j & 1) === 0; if(giant) p = big ? 0.25 + step(0.36, 0.52, wood) * 0.65 : 0.05
            if(cold > 0.4 && !big) p *= 0.8; if(rand() > p || !clear(x, z, big ? 5 : 2.4)) continue
            const roll = rand(), kind = big || (cold > 0.4 && roll < 0.96) ? 'pine' : giant ? (roll < 0.6 ? 'birch' : 'oak') : wet > 0.5 ? (roll < 0.62 ? 'birch' : 'oak') : open ? (roll < 0.85 ? 'oak' : 'birch') : rust ? (roll < 0.1 + Math.min(0.42, y / 95) ? 'pine' : roll < 0.62 ? 'birch' : 'oak') : roll < 0.5 + Math.min(0.42, y / 70) ? 'pine' : roll < 0.8 ? 'birch' : 'oak'
            const scale = big ? 2.1 + rand() * 1.15 : 0.7 + rand() * (wet > 0.5 ? 0.45 : 0.62), it = { x, z, y: y - (big ? 0.7 : 0.25), kind, scale, rand: rand(), big, size: sizes[kind] * scale, tile: tiles[kind], tint: rust && kind !== 'pine' ? leafFall(rand()) : big ? [1.02, 0.98, 0.9] : wet > 0.5 ? [0.86, 0.88, 0.68] : open ? [1.12, 1.04, 0.72] : null }
            const key = Math.floor(x / 32) * 4096 + Math.floor(z / 32); (this.trees.get(key) ?? this.trees.set(key, []).get(key)).push(it); const far = Math.floor(x / 420) + ',' + Math.floor(z / 420); (sectors.get(far) ?? sectors.set(far, []).get(far)).push(it); total++
        }
        for(const items of sectors.values()) this.scene.add(billboards(this.assets.treeline, items, false, 'vivo')); this.total = total
    }

    // ── en la isla enorme se siembra por sectores de 256 m, los que alcanza la vista; `todo` lo hace de una vez
    siembra(eye, todo = false)
    {
        const L = 256, far = this.lejos ?? 2300, ci = Math.floor(eye.x / L), cj = Math.floor(eye.z / L), R = Math.ceil(far / L), want = []
        for(let j = cj - R; j <= cj + R; j++) for(let i = ci - R; i <= ci + R; i++) { const d = Math.hypot((i + 0.5) * L - eye.x, (j + 0.5) * L - eye.z); if(d < far && !this.sectores.has(i + ',' + j)) want.push([d, i, j]) }
        want.sort((a, b) => a[0] - b[0]); for(const [, i, j] of todo ? want : want.slice(0, 1)) this.sector(i, j, L)
        for(const [key, s] of this.sectores) if(Math.hypot(s.x - eye.x, s.z - eye.z) > far * 1.25) { if(s.mesh) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.dispose() } for(const k of s.celdas) { const l = this.trees.get(k)?.filter(t => Math.floor(t.x / L) !== Math.floor(s.x / L) || Math.floor(t.z / L) !== Math.floor(s.z / L)); if(l?.length) this.trees.set(k, l); else this.trees.delete(k) } this.sectores.delete(key) }
    }
    // se vuelven a sembrar los sectores de alrededor de un punto
    rehaz(x, z, r) { const L = 256; for(const [key, s] of [...this.sectores]) if(Math.abs(s.x - x) < r + L / 2 && Math.abs(s.z - z) < r + L / 2) { if(s.mesh) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.dispose() } for(const k of s.celdas) { const l = this.trees.get(k)?.filter(t => Math.floor(t.x / L) !== Math.floor(s.x / L) || Math.floor(t.z / L) !== Math.floor(s.z / L)); if(l?.length) this.trees.set(k, l); else this.trees.delete(k) } this.sectores.delete(key) } this.cache.clear(); this.at = null; const [I, J] = [Math.floor(x / L), Math.floor(z / L)]; for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) if(!this.sectores.has(`${I + a},${J + b}`)) this.sector(I + a, J + b, L) }
    sector(I, J, L)
    {
        const S = 7.1111111, n = 36, items = [], celdas = new Set(), sizes = this.vegetation.treeSizes, tiles = { oak: 0, birch: 1, cherry: 2, pine: 3 }
        for(let b = 0; b < n; b++) for(let a = 0; a < n; a++)
        {
            const i = I * n + a, j = J * n + b, rand = mulberry32(seed(i, j)), x = (i + 0.5) * S + (rand() - 0.5) * 5.6, z = (j + 0.5) * S + (rand() - 0.5) * 5.6, y = sample(x, z); if(y < 0.6 || y > 330 || shore(x, z) < 14) continue
            const dry = aridity(x, z); if(dry > 0.25) continue
            const cold = coldness(x, z), line = 250 - cold * 60, wood = fbm(groves, x * 0.011, z * 0.011, 3), steep = slope(x, z, 3); if(steep > 1.15 || y > line - 40 + wood * 90) continue
            const giant = redwood(x, z) > 0.5 && y < 150, wet = marsh(x, z), open = plains(x, z), rust = ambar(x, z) > 0.5, ash = ashes(x, z)
            let p = open ? step(0.62, 0.74, wood) * 0.55 + 0.006 : wet > 0.5 ? step(0.42, 0.6, wood) * 0.66 + 0.03 : rust ? step(0.36, 0.52, wood) * 0.8 + 0.05 : step(0.45, 0.58, wood) * 0.8 + (y > 30 || steep > 0.3 ? 0.2 : 0.012)
            const big = giant && (i & 1) === 0 && (j & 1) === 0; if(giant) p = big ? 0.3 + step(0.34, 0.5, wood) * 0.62 : 0.07
            if(cold > 0.4 && !big) p *= 0.75; p *= 1 - ash * 0.95; if(rand() > p || !clear(x, z, big ? 5 : 2.4)) continue
            const roll = rand(), up = Math.min(0.5, y / 200), kind = big || (cold > 0.4 && roll < 0.96) ? 'pine' : giant ? (roll < 0.6 ? 'birch' : 'oak') : wet > 0.5 ? (roll < 0.62 ? 'birch' : 'oak') : open ? (roll < 0.85 ? 'oak' : 'birch') : rust ? (roll < 0.1 + up ? 'pine' : roll < 0.62 ? 'birch' : 'oak') : roll < 0.45 + up ? 'pine' : roll < 0.8 ? 'birch' : 'oak'
            const scale = big ? 2.1 + rand() * 1.15 : 0.7 + rand() * (wet > 0.5 ? 0.45 : 0.62), it = { x, z, y: y - (big ? 0.7 : 0.25) - steep * 0.35, kind, scale, rand: rand(), big, size: sizes[kind] * scale, tile: tiles[kind], tint: rust && kind !== 'pine' ? leafFall(rand()) : big ? [1.02, 0.98, 0.9] : wet > 0.5 ? [0.86, 0.88, 0.68] : open ? [1.12, 1.04, 0.72] : null }
            const key = Math.floor(x / 32) * 4096 + Math.floor(z / 32); (this.trees.get(key) ?? this.trees.set(key, []).get(key)).push(it); celdas.add(key); items.push(it)
        }
        const mesh = items.length ? billboards(this.assets.treeline, items, false, 'vivo') : null; if(mesh) this.scene.add(mesh)
        const techo = items.reduce((m, q) => Math.max(m, q.y + q.size), 0); this.sectores.set(I + ',' + J, { mesh, celdas, x: (I + 0.5) * L, z: (J + 0.5) * L, n: items.length, techo })
    }

    pool(id, geometry, material, cap, { reach = 60, cast = true, sink = 0 } = {})
    {
        const g = shell(geometry); g.userData = {}; const mesh = new THREE.InstancedMesh(g, material, cap), off = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2)
        off.setUsage(THREE.DynamicDrawUsage); g.setAttribute('instOffset', off); mesh.setColorAt(0, new THREE.Color(1, 1, 1)); mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = true; mesh.userData.noShelter = true; mesh.userData.managed = true; mesh.count = 0; mesh.visible = false
        this.scene.add(mesh); return this.pools[id] = { mesh, off, cap, reach, sink, n: 0 }
    }

    build(highlands, prairie, desert)
    {
        const { trees, rocks } = this.assets
        for(const k of KINDS) { const [bark, leaf] = this.vegetation.treeMaterials[k], src = trees[k]; this.pool(k + 'T', src.trunk.geometry, bark, 1100); this.pool(k + 'C', src.canopy.geometry, leaf, 240); this.pool(k + 'F', src.canopy.geometry.userData.far, leaf, 1100) }
        this.pool('mata', highlands.bush.geometry, highlands.bush.material, 420, { reach: 74 }); this.pool('matita', highlands.bush.geometry.userData.far ?? highlands.bush.geometry, highlands.bush.material, 900, { reach: 74 })
        for(const k of ['fern', 'daisy', 'poppy', 'bluebell', 'buttercup', 'lavender', 'tuft']) this.pool(k, FLOWERS[k](), prairie.flowerSkin, k === 'fern' ? 1700 : 1100, { reach: 46, cast: false, sink: 0.02 })
        prairie.reedShapes.forEach((g, i) => this.pool('junco' + i, g, prairie.reedSkin, 900, { reach: 78 }))
        desert.sown.forEach((s, i) => s.shapes.slice(0, i ? 2 : 3).forEach((g, q) => this.pool(`seco${i}${q}`, g, s.material, i ? 380 : 120, { reach: i ? 70 : 190, sink: 0.05 })))
        this.stones = [0, 1, 2, 3].map(k => k % rocks.length); this.stones.forEach(k => this.pool('roca' + k, rocks[k].geometry, rocks[k].material, 460, { reach: 120 }))
    }

    // lo que hay en una celda, siempre lo mismo
    cell(i, j)
    {
        const key = i * 4096 + j, old = this.cache.get(key); if(old) return old
        const out = { list: [], solid: [] }, rand = mulberry32(seed(i + 9001, j + 77)), R = (a, b) => a + rand() * (b - a), X = i * CELL, Z = j * CELL; this.cache.set(key, out); if(this.cache.size > 1400) this.cache.delete(this.cache.keys().next().value)
        if(!fresh(X + CELL / 2, Z + CELL / 2)) return out
        const spot = (gap) => { const x = X + rand() * CELL, z = Z + rand() * CELL; return clear(x, z, gap) ? [x, z, sample(x, z)] : null }, put = (id, p, s, more = {}) => { const it = { id, x: p[0], z: p[1], y: p[2], s, turn: rand() * 6.283, tone: rand(), ...more }; out.list.push(it); return it }
        const mid = [X + CELL / 2, Z + CELL / 2], dry = aridity(...mid), wet = marsh(...mid), giant = redwood(...mid) > 0.5, open = plains(...mid), wood = fbm(groves, mid[0] * 0.013, mid[1] * 0.013, 3), beach = shore(...mid) < 20, s0 = slope(...mid, 4), cold = coldness(...mid), fall = ambar(...mid) > 0.5
        // peñas: donde hay cuesta o altura; en el llano, alguna suelta
        for(let k = 0, n = dry > 0.5 ? 3 : 2; k < n; k++) { const p = spot(1.2); if(!p || p[2] < 0.3) continue; const s = slope(p[0], p[1]); if(s > 1.3 || rand() > 0.05 + s * 0.42 + (p[2] > 50 ? 0.3 : 0) + (dry > 0.5 ? 0.12 : 0)) continue; const r = rand() < 0.22 ? R(1, 2.4) : R(0.2, 0.9); if(r > 1 && !clear(p[0], p[1], r + 0.8)) continue; put('roca' + this.stones[Math.floor(rand() * 4)], [p[0], p[1], p[2] - r * 0.34], r / 0.8, { tall: R(0.75, 1.25), rock: r > 0.42 }); if(r > 1.2) for(let q = 0; q < 4; q++) { const a = R(0, 6.28), d = r + R(0.1, 1.4), x = p[0] + Math.cos(a) * d, z = p[1] + Math.sin(a) * d, e = R(0.12, 0.42); put('roca' + this.stones[q], [x, z, sample(x, z) - e * 0.3], e / 0.8) } }
        if(dry > 0.5)
        {
            // tierra del cañón: poca planta y a corros
            const patch = fbm(patches, mid[0] * 0.02, mid[1] * 0.02, 2); if(s0 > 0.55) return out
            if(rand() < 0.07) { const p = spot(2.2); if(p) { const it = put('seco0' + Math.floor(rand() * 3), p, R(0.75, 1.2)); out.solid.push({ x: it.x, z: it.z, r: 0.33 * it.s }) } }
            if(rand() < 0.1) { const p = spot(1.4); if(p) put('seco2' + Math.floor(rand() * 2), p, R(0.8, 1.5)) }
            for(const [id, n, chance] of [['seco1', 1, 0.16], ['seco3', 1, 0.16], ['seco4', 5, patch > 0.5 ? 0.6 : 0.14], ['seco5', 7, patch > 0.46 ? 0.55 : 0.12]]) for(let k = 0; k < n; k++) if(rand() < chance) { const p = spot(0.6); if(p) put(id + Math.floor(rand() * 2), p, R(0.65, 1.4)) }
            return out
        }
        const top = (p) => p[2] > (NUEVA ? 230 : 66) || slope(p[0], p[1]) > 0.95 || p[2] < 0.25
        if(!beach && cold > 0.45)
        {
            // en la nieve solo asoma alguna mata seca
            for(let k = 0; k < 3; k++) if(rand() < 0.13) { const p = spot(1.2); if(p && !top(p)) put(rand() < 0.4 ? 'mata' : 'tuft', [p[0], p[1], p[2] - 0.05], R(0.5, 0.95)) }
        }
        else if(!beach)
        {
            for(let k = 0; k < 4; k++) if(rand() < (wood > 0.48 ? 0.34 : open ? 0.07 : 0.1) + wet * 0.12) { const p = spot(1.2); if(!p || top(p)) continue; const s = R(0.55, 1.35), it = put('mata', [p[0], p[1], p[2] - 0.05], s, { tint: fall && rand() < 0.6 ? leafFall(rand()).map(v => 0.5 + v * 0.4) : wet > 0.5 ? [0.8, 0.86, 0.6] : open ? [1.15, 1.02, 0.66] : null }); if(s > 0.9) out.solid.push({ x: it.x, z: it.z, r: 0.55 * s, soft: true }) }
            if(giant || wood > 0.46) for(let k = 0, n = giant ? 11 : 5; k < n; k++) if(rand() < 0.62) { const p = spot(0.4); if(p && !top(p)) put('fern', p, R(0.8, giant ? 2.1 : 1.35)) }
            const f = fbm(patches, mid[0] * 0.018, mid[1] * 0.018, 2), g = fbm(patches, mid[0] * 0.03 + 50, mid[1] * 0.03, 2)
            if(!giant && wet < 0.5 && f > 0.52 && s0 < 0.6) { const kind = open ? (g > 0.5 ? 'poppy' : 'buttercup') : g > 0.58 ? 'lavender' : g > 0.5 ? 'bluebell' : g > 0.42 ? 'daisy' : 'buttercup'; for(let k = 0, n = Math.round((f - 0.5) * 90); k < Math.min(13, n); k++) { const p = spot(0.4); if(p && !top(p)) put(rand() < 0.8 ? kind : 'daisy', p, R(0.75, 1.3)) } }
            for(let k = 0; k < (open ? 3 : 2); k++) if(rand() < 0.5) { const p = spot(0.4); if(p && !top(p)) put('tuft', p, R(0.8, 1.6)) }
        }
        // juncos con los pies en el agua: caños, lagunas y charcas
        if(wet > 0.3 || PONDS.some(q => Math.hypot(q.x - mid[0], q.z - mid[1]) < q.r + 14)) for(let k = 0; k < 26; k++)
        {
            const x = X + rand() * CELL, z = Z + rand() * CELL, y = sample(x, z); let level = shore(x, z) < 5 ? 0.02 : null; for(const q of PONDS) if(Math.hypot(q.x - x, q.z - z) < q.r * 1.3) level = q.level
            if(level === null) { if(wet > 0.6 && rand() < 0.1 && y < 0.6 && clear(x, z, 0.6)) put('junco0', [x, z, y], R(0.5, 0.9)); continue } const d = level - y; if(d > -0.14 && d < 0.5 && fbm(patches, x * 0.06, z * 0.06, 2) > 0.44) put('junco' + (rand() < 0.3 ? 1 : 0), [x, z, y], R(0.7, 1.25))
        }
        return out
    }

    update(eye, player = eye)
    {
        if(NUEVA) this.siembra(eye)
        const e = this.at; if(e && Math.hypot(eye.x - e.x, eye.z - e.z) < STEP) return; this.at = { x: eye.x, z: eye.z }
        const P = this.pools, M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new V(), s = new V(), c = new THREE.Color(), solid = new Map(); for(const k in P) P[k].n = 0
        const add = (k, it, size, tall, turn, sink, t) => { const o = P[k]; if(!o || o.n >= o.cap) return; M.compose(p.set(it.x, it.y - sink, it.z), q.setFromAxisAngle(UP, turn), s.set(size, size * tall, size)); o.mesh.setMatrixAt(o.n, M); o.off.setXY(o.n, it.x, it.z); o.mesh.setColorAt(o.n, c.setRGB(t[0], t[1], t[2])); o.n++ }
        const block = (o) => { for(let i = Math.floor((o.x - o.r - 1) / 8); i <= Math.floor((o.x + o.r + 1) / 8); i++) for(let j = Math.floor((o.z - o.r - 1) / 8); j <= Math.floor((o.z + o.r + 1) / 8); j++) { const k = i * 4096 + j; (solid.get(k) ?? solid.set(k, []).get(k)).push(o) } }
        const white = [1, 1, 1], swap = relevo.swap.value, far0 = 30 + (swap - 62) * 0.3, K = relevo.k, G = Math.max(relevo.giant.value, swap) + STEP + 2
        for(let i = Math.floor((eye.x - G) / 32); i <= Math.floor((eye.x + G) / 32); i++) for(let j = Math.floor((eye.z - G) / 32); j <= Math.floor((eye.z + G) / 32); j++) for(const it of this.trees.get(i * 4096 + j) ?? [])
        {
            const d = Math.hypot(it.x - eye.x, it.z - eye.z); if(d > (it.big ? G : swap + STEP + 2)) continue
            const t = it.tint ?? white, r = it.rand, tall = 0.92 + (r * 7 % 1) * 0.22, tone = [(0.82 + (r * 13 % 1) * 0.36) * t[0], (0.88 + (r * 5 % 1) * 0.2) * t[1], (0.8 + (r * 3 % 1) * 0.3) * t[2]]
            add(it.kind + 'T', it, it.scale, tall, r * 40, 0, white); add(it.kind + (d < (it.big ? 52 : far0) && P[it.kind + 'C'].n < P[it.kind + 'C'].cap ? 'C' : 'F'), it, it.scale, tall, r * 40, 0, tone); block(it.body ??= { x: it.x, z: it.z, r: TRUNK[it.kind] * it.scale * (it.big ? 0.95 : 1) })
        }
        const F = 190 * Math.max(1, K * 0.8) + CELL; for(let i = Math.floor((eye.x - F) / CELL); i <= Math.floor((eye.x + F) / CELL); i++) for(let j = Math.floor((eye.z - F) / CELL); j <= Math.floor((eye.z + F) / CELL); j++)
        {
            const far = Math.hypot((i + 0.5) * CELL - eye.x, (j + 0.5) * CELL - eye.z); if(far > F || (far > 132 * K && aridity((i + 0.5) * CELL, (j + 0.5) * CELL) < 0.5)) continue
            const { list, solid: hard } = this.cell(i, j)
            for(const it of list)
            {
                if(this.vetos.length && this.vetos.some(v => Math.hypot(v.x - it.x, v.z - it.z) < v.R) || this.campos?.some(h => { const dx = it.x - h.x, dz = it.z - h.z, c = Math.cos(h.r), s = Math.sin(h.r); return Math.abs(dx * c - dz * s) < h.w && Math.abs(dx * s + dz * c) < h.d })) continue
                const o = P[it.id]; if(!o) continue; const d = Math.hypot(it.x - eye.x, it.z - eye.z), span = o.reach * K, size = it.s * Math.min(1, (span - d) / (span * 0.22)); if(size < 0.06 * it.s) continue // en el borde nacen pequeños
                const t = it.tint ?? white, w = 0.86 + it.tone * 0.26; add(it.id === 'mata' && d > 34 * K ? 'matita' : it.id, it, size, it.tall ?? 1, it.turn, o.sink * size, it.rock !== undefined || it.id.startsWith('roca') ? white : [w * t[0], (0.9 + it.tone * 0.16) * t[1], w * t[2]])
                if(it.rock && d < 60) block(it.body ??= this.colliders.rockOf(this.assets.rocks[+it.id.slice(4)].geometry, new THREE.Matrix4().compose(new V(it.x, it.y, it.z), new THREE.Quaternion().setFromAxisAngle(UP, it.turn), new V(it.s, it.s * it.tall, it.s))))
            }
            if(far < 70) for(const o of hard) if(!this.vetos.some(v => Math.hypot(v.x - o.x, v.z - o.z) < v.R)) block(o)
        }
        for(const k in P) { const o = P[k]; o.mesh.count = o.n; o.mesh.visible = o.n > 0; if(o.n) { o.mesh.instanceMatrix.needsUpdate = o.mesh.instanceColor.needsUpdate = o.off.needsUpdate = true } }
        this.colliders.living = solid
    }

    // ── Lo poco que ha dejado alguien por aquí: tres acampadas apagadas y dos ruinas
    camps()
    {
        const at = (x, z) => { for(let d = 0; d < 60; d += 3) for(let a = 0; a < 6.28; a += 0.5) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if(clear(X, Z, 5) && slope(X, Z, 3) < 0.16 && sample(X, Z) > 0.4) return [X, sample(X, Z), Z] } return null }
        const wood = stuff('drift'), stone = stuff('rock'), cloth = stuff('canvas'), old = stuff('stone')
        for(const [x, z, turn] of [[1530, -640, 0.6], [-520, -1640, 2.2], [1600, -1620, 4.1]])
        {
            const p = at(x, z); if(!p) continue; const [X, Y, Z] = p, k = new Mason(Math.round(Math.abs(x + z))); this.places = [...(this.places ?? []), { x: X, z: Z }]
            k.at(X, Y, Z, turn, () =>
            {
                for(let i = 0; i < 11; i++) { const a = i / 11 * 6.283; k.stone(stone, 0.27, 0.2, 0.22, Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62, { ry: a, shade: 0.8 }) } for(let i = 0; i < 5; i++) { const a = i * 1.26; k.log(stuff('barnwood'), [Math.cos(a) * 0.5, 0.04, Math.sin(a) * 0.5], [Math.cos(a) * 0.05, 0.2, Math.sin(a) * 0.05], 0.045, { sides: 7 }) }
                k.log(wood, [-1.1, 0.2, 2.0], [1.1, 0.22, 2.1], 0.2, { sides: 11 }); k.log(wood, [-2.2, 0.18, 0.9], [-2.0, 0.2, -0.9], 0.18, { sides: 11 })
                // lona a un agua sobre dos palos
                for(const e of [-1.3, 1.3]) { k.log(wood, [e, -0.2, -2.1], [e, 1.75, -2.1], 0.045, { sides: 7 }); k.log(wood, [e, 1.72, -2.1], [e, 0, -4.3], 0.035, { sides: 7 }) } k.log(wood, [-1.5, 1.74, -2.1], [1.5, 1.74, -2.1], 0.04, { sides: 7 })
                k.box(cloth, 3, 0.03, 2.82, 0, 0.9, -3.2, { rx: -0.665 }); k.box(cloth, 1.9, 0.07, 0.75, 0.1, 0.05, -3.0, { ry: 0.05, shade: 0.8 })
            }); k.build(this.scene, { distance: 140, items: [{ x: X, z: Z }], whole: true })
            const c = Math.cos(turn), s = Math.sin(turn), W = (a, b) => ({ x: X + a * c + b * s, z: Z - a * s + b * c }); this.colliders.boxes.push({ ...W(0, 2.05), hw: 1.1, hd: 0.2, rot: turn, top: Y + 0.4 }, { ...W(-2.1, 0), hw: 0.2, hd: 0.9, rot: turn, top: Y + 0.38 }, { ...W(0, -3.9), hw: 1.4, hd: 0.45, rot: turn, h: Y + 1 }); this.colliders.circles.push({ x: X, z: Z, r: 0.7, top: Y + 0.18 })
        }
        for(const [x, z, turn] of [[-1240, -1080, 0.3], [820, -1560, 1.9]])
        {
            const p = at(x, z); if(!p) continue; const [X, Y, Z] = p, k = new Mason(Math.round(Math.abs(x))), W = 6.4, D = 4.6, c = Math.cos(turn), s = Math.sin(turn), at2 = (a, b) => ({ x: X + a * c + b * s, z: Z - a * s + b * c }); this.places.push({ x: X, z: Z })
            // cuatro paredes comidas por el tiempo, más altas en una esquina
            k.at(X, Y - 0.35, Z, turn, () => { const worn = (u, o) => 0.9 + Math.max(0, 1.9 * Math.sin(u * 0.55 + o)) + 0.22 * Math.sin(u * 3.1 + o); k.at(-W / 2, 0, D / 2, 0, () => k.wall(old, W, 2.9, 0.5, { course: 0.22, top: u => worn(u, 0.2), holes: [[2.6, 3.7, 0, 2.6]] })); k.at(-W / 2, 0, -D / 2, 0, () => k.wall(old, W, 2.9, 0.5, { course: 0.22, top: u => worn(u, 1.1) })); for(const e of [-1, 1]) k.at(e * W / 2, 0, D / 2, Math.PI / 2, () => k.wall(old, D, 2.9, 0.5, { course: 0.22, top: u => worn(u, 1.6 + e * 0.5) })); for(let i = 0; i < 16; i++) k.stone(old, k.R(0.25, 0.6), k.R(0.18, 0.34), k.R(0.25, 0.5), k.R(-4.4, 4.4), 0.42, k.R(-3.6, 3.6), { ry: k.R(0, 6) }); k.log(stuff('beam'), [-2.4, 0.45, -1.7], [1.7, 1.7, 1.2], 0.12, { sides: 9 }) })
            k.build(this.scene, { distance: 190, items: [{ x: X, z: Z }], whole: true }); const wall = (a, b, hw, hd) => this.colliders.boxes.push({ ...at2(a, b), hw, hd, rot: turn, h: Y + 1.6 }); wall(-1.9, D / 2, 1.3, 0.25); wall(1.85, D / 2, 1.35, 0.25); wall(0, -D / 2, W / 2, 0.25); wall(-W / 2, 0, 0.25, D / 2); wall(W / 2, 0, 0.25, D / 2)
        }
    }
}
