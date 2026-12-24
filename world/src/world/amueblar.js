import { boxGeometry } from './Interiors.js'
import { OFICIOS, TELAS, LLENOS } from './oficios.js'
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { PLANS, onFace } from './houses.js'
import { mulberry32 } from './shapes.js'
import { colgarCuadros } from './CasaSanti.js'

// Amuebla una planta de una casa. Cada estancia es una receta (abajo, RECETAS): qué muebles van y contra qué pared; el sitio exacto lo
// busca `against`, sin tapar ventanas, puertas ni la escalera. Una misma casa sale distinta según el oficio y el gusto de quien vive en ella.
const FACES = { front: 0, back: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }
const ID = new Map(Object.entries(PLANS).map(([k, p]) => [p, k]))

// ── gustos: papel pintado y zócalo, o cal y madera
const papel = (n, tono) => [`papel_${n}`, 2, tono], tabla = (tono) => ['madera', 1, tono], cal = (tono) => ['plaster', 1, tono]
const GUSTOS = [
    { pared: papel('ramitas', '#e6d3b0'), bajo: tabla('#8fa08a'), cortina: 'cortina_verde', suelo: ['floor_oak', 1, '#cdb9a2'] },
    { pared: papel('damasco', '#c98f7e'), bajo: tabla('#6b4632'), cortina: 'cortina_roja', suelo: ['espiga', 1, '#e0cdb8'], techo: ['plaster', 1, '#efe6d6'] },
    { pared: papel('rayas', '#c3cfd0'), bajo: tabla('#d9d6c8'), cortina: 'cortina_azul', suelo: ['floor_wood', 1, '#d2c0aa'] },
    { pared: papel('celosia', '#d6d6a8'), bajo: tabla('#cfc6a6'), cortina: 'cortina_encaje', suelo: ['floor_oak', 1, '#cdb9a2'] },
    { pared: papel('damasco', '#8fa593'), bajo: tabla('#4f5c4c'), cortina: 'cortina_verde', suelo: ['espiga', 1, '#e0cdb8'], techo: ['plaster', 1, '#e9e6d8'] },
    { pared: papel('ramitas', '#e8c4b8'), bajo: tabla('#efe6d4'), cortina: 'cortina_encaje', suelo: ['floor_wood', 1, '#d2c0aa'] },
    { pared: papel('rayas', '#dcc48e'), bajo: tabla('#7a4a30'), cortina: 'cortina_roja', suelo: ['floor_oak', 1, '#cdb9a2'] },
    { pared: papel('celosia', '#a9bccb'), bajo: tabla('#e2ded0'), cortina: 'cortina_azul', suelo: ['floor_wood', 1, '#d2c0aa'] },
]
const CAMPO = [
    { pared: cal('#f2e9d6'), bajo: tabla('#7f9079'), cortina: 'cortina_cuadros', suelo: ['hidraulico', 1.4] },
    { pared: cal('#ecd9b4'), bajo: ['planks', 1, '#caa27a'], cortina: 'cortina_encaje', suelo: ['floor_wood', 1, '#d2c0aa'] },
    { pared: cal('#dfe3da'), bajo: tabla('#5f7688'), cortina: 'cortina_cuadros', suelo: ['floor_stone'] },
    { pared: cal('#f0ddcc'), bajo: tabla('#a4604a'), cortina: 'cortina_roja', suelo: ['baldosa', 0.9] },
]
const BASE = { techo: ['plaster', 1, '#f1e8d6'], faldon: ['plaster', 1, '#f1e8d6'], viga: ['beam'], rodapie: ['planks_dark'], cenefa: ['planks_dark'], cornisa: ['planks_dark'], marco: ['planks_dark'], alfeizar: ['planks'], peldano: ['floor_oak'], tabica: ['madera', 1, '#d8cdb4'], balaustre: ['madera', 1, '#ece4d0'], pasamanos: ['planks_dark'], madera: ['planks_dark'] }
const RUDO = { cortina: null, suelo: ['floor_wood', 1, '#b9a48c'], techo: ['planks', 1, '#e6d2b0'], faldon: ['planks', 1, '#e6d2b0'], tabica: ['planks'], balaustre: ['planks'], peldano: ['planks'] }

// ── quién vive en cada casa (abajo y arriba), en el orden en que aparecen en el mapa
const VECINOS = {
    house_timber: [['hogar', 'alcoba'], ['costura', 'alcoba_ninos'], ['musica', 'alcoba'], ['hogar', 'alcoba_ninos'], ['biblioteca', 'alcoba_noble'], ['medico', 'alcoba'], ['costura', 'alcoba'], ['hogar', 'alcoba_noble'], ['musica', 'alcoba_ninos']],
    house_stone: [['cocina', 'buhardilla'], ['telar', 'buhardilla'], ['queseria', 'buhardilla_ninos'], ['cocina', 'buhardilla_ninos'], ['pescador', 'buhardilla'], ['escuela', 'buhardilla'], ['telar', 'buhardilla_ninos']],
    house_brick: [['comedor', 'buhardilla'], ['escuela', 'buhardilla'], ['colmado', 'buhardilla_ninos'], ['comedor', 'buhardilla_ninos'], ['medico', 'buhardilla'], ['biblioteca', 'buhardilla']],
    house_barn: [['establo', 'pajar'], ['granero', 'pajar'], ['bodega', 'pajar'], ['establo', 'pajar'], ['herreria', 'pajar'], ['establo', 'pajar'], ['granero', 'pajar'], ['establo', 'pajar'], ['bodega', 'pajar'], ['bodega', 'pajar']],
    house_mill: [['molino', 'molinero']], cabin: [['refugio', 'altillo']],
    casa_troncos: [['cocina', 'buhardilla']], casa_piedra: [['hogar', 'buhardilla']], posada: [['posada', 'habitaciones']], granero: [['taller', 'altillo']], casa_ocre: [['musica', 'buhardilla_ninos']], panaderia: [['panaderia', 'buhardilla']], casa_blanca: [['costura', 'buhardilla']], correos: [['correos', 'despacho']],
}
const RUDOS = /establo|granero|bodega|herreria|pajar|taller|molin|refugio|altillo|caseta|lenador|monte|torre|ermita|adobe|almacen|ferreteria|hilatura|telares|dinamos|imprenta|pescaderia/, RURAL = /cocina|telar|queseria|pescador|escuela|colmado|panaderia|posada|habitaciones|buhardilla/

export class Estancia
{
    constructor(I, h, l, group)
    {
        Object.assign(this, { I, h, l, group, F: l.floor, hx: l.round ? l.hx - 0.08 : l.hx, hz: l.round ? l.hz - 0.08 : l.hz, base: h.e.y ?? 0 })
        const twins = I.houses.filter(q => q.plan === h.plan), nth = twins.indexOf(h), id = ID.get(h.plan) ?? h.plan.id, list = h.e.vida ? [h.e.vida] : VECINOS[id] ?? [[h.plan.theme, 'alcoba']]
        this.oficio = list[nth % list.length][l.level] ?? 'alcoba'; h.oficios ??= []; h.oficios[l.level] = this.oficio
        const seed = Math.round(h.e.x * 13 + h.e.z * 7) + 99; this.rand = mulberry32(seed + l.level * 977); this.nth = nth
        const any = (list) => list[(Math.abs(seed) + l.level * 3) % list.length], rough = RUDOS.test(this.oficio)
        const wall = h.plan.wall, gusto = rough ? { pared: [wall === 'plaster' ? 'plaster' : wall], bajo: [wall === 'plaster' ? 'plaster' : wall], ...RUDO } : any(RURAL.test(this.oficio) ? CAMPO : GUSTOS)
        this.look = { ...BASE, ...gusto }
        if(/adobe/.test(this.oficio)) Object.assign(this.look, { pared: ['plaster', 1, '#f0dcc0'], bajo: ['plaster', 1, any(['#7d9aa8', '#c98a5c', '#e6cfa6'])], suelo: ['hidraulico', 1.4], viga: ['log_side'], techo: ['planks', 1, '#d8b88c'] })
        for(const [who, look] of TELAS) if(who.test(this.oficio)) Object.assign(this.look, look)
        if(/ermita/.test(this.oficio)) Object.assign(this.look, { pared: ['plaster_white'], bajo: ['stone'], suelo: ['floor_stone'], techo: ['planks', 1, '#c9a67c'] })
        if(/torre/.test(this.oficio)) Object.assign(this.look, { suelo: l.level ? ['floor_oak', 1, '#b9a288'] : ['floor_stone'], techo: ['planks', 1, '#c4a27a'], cortina: 'cortina_roja' })
        if(/caseta/.test(this.oficio)) Object.assign(this.look, { pared: ['planks', 1, '#e8dcc4'], bajo: ['planks', 1, '#a9c0c4'] })
        if(h.plan.theme === 'refugio') Object.assign(this.look, { pared: ['floor_wood'], bajo: ['floor_wood'], cortina: 'cortina_cuadros' })
        if(l.level === 0 && h.plan.ground) this.look.suelo = [h.plan.ground]
        if(l.level === 1 && !/^(floor|espiga)/.test(this.look.suelo[0]) || this.look.suelo[0] === 'floor_stone' && l.level) this.look.suelo = any([['floor_oak', 1, '#cdb9a2'], ['floor_wood', 1, '#d2c0aa']])
        this.taken = []; this.hung = { front: [], back: [], left: [], right: [] }; this.solids = h.solids ??= []; h.beds ??= []; h.lampOn ??= [9, 10]
        this.parts = new Map(); this.shared = new Map(); this.waiting = []
        if(l.door) this.taken.push({ x: l.door.u, z: (l.round ? 1.62 : l.hz) - 0.75, w: l.door.w + 0.1, d: 1.5 })
        const st = l.st; if(st)
        {
            const R = st.rect; this.taken.push({ x: (R.x0 + R.x1) / 2, z: (R.z0 + R.z1) / 2, w: R.x1 - R.x0 + 0.1, d: R.z1 - R.z0 + 0.1 })
            const X = st.along === 'x', inward = X ? -Math.sign(st.z) : -Math.sign(st.x)
            if(l.level === 0) this.taken.push(X ? { x: st.x + st.dir * 0.1, z: st.z + inward * 0.95, w: 1.2, d: 1.1 } : { x: st.x + inward * 0.95, z: st.z + st.dir * 0.1, w: 1.1, d: 1.2 }, X ? { x: st.x - st.dir * 0.4, z: st.z, w: 0.9, d: st.w } : { x: st.x, z: st.z - st.dir * 0.4, w: st.w, d: 0.9 })
            else this.taken.push(X ? { x: st.end[0] + st.dir * 0.5, z: st.z + inward * 0.3, w: 1.05, d: 1.6 } : { x: st.x + inward * 0.3, z: st.end[1] + st.dir * 0.5, w: 1.6, d: 1.05 })
        }
        for(const f of Object.keys(l.windows ?? {})) if(this.hung[f]) for(const [u, w, a, b] of l.windows[f]) this.hung[f].push([u - w / 2 - 0.22, u + w / 2 + 0.22, a - 0.1, b + 0.25])
        if(l.door && !l.round) this.hung.front.push([l.door.u - l.door.w / 2 - 0.15, l.door.u + l.door.w / 2 + 0.15, l.floor, l.floor + l.door.h + 0.15])
        if(st) { const R = st.rect, side = st.along === 'x' ? (st.z < 0 ? 'back' : 'front') : (st.x < 0 ? 'left' : 'right'), k = side === 'back' || side === 'right' ? -1 : 1, a = st.along === 'x' ? [R.x0 * k, R.x1 * k] : [R.z0 * k, R.z1 * k]; this.hung[side].push([Math.min(...a) - 0.05, Math.max(...a) + 0.05, 0, 99]) }
    }

    R(a, b) { return a + this.rand() * (b - a) }
    pick(...l) { return l[this.rand() * l.length | 0] }
    size(name) { const it = this.I.items.get(name); if(!it) console.warn('falta mueble', name); return it?.size }
    over(x, z) { const l = this.l; return l.under ? Math.min(l.ceil, l.under(l.axis === 'x' ? z : x)) : l.ceil }
    free(r, high = 0.5)
    {
        if(this.l.round && Math.hypot(Math.abs(r.x) + r.w / 2, Math.abs(r.z) + r.d / 2) > (this.l.level ? 1.95 : 2.32)) return false
        if(Math.abs(r.x) + r.w / 2 > this.hx + 0.02 || Math.abs(r.z) + r.d / 2 > this.hz + 0.02) return false
        if(this.l.under) { const s = this.l.axis === 'x' ? Math.abs(r.z) + r.d / 2 : Math.abs(r.x) + r.w / 2; if(s > this.l.knee + 0.02 || this.l.under(s) < this.F + high - 0.03) return false }
        return this.taken.every(o => Math.abs(o.x - r.x) > (o.w + r.w) / 2 || Math.abs(o.z - r.z) > (o.d + r.d) / 2)
    }

    // ── colocar
    put(name, x, y, z, ry = 0, s = 1)
    {
        const it = this.I.items.get(name); if(!it) { console.warn('falta mueble', name); return null }
        const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))
        for(const p of it.parts) { const k = m.clone().multiply(p.matrix), key = p.shared ? p.material : p; const map = p.shared ? this.shared : this.parts; if(!map.has(key)) map.set(key, []); map.get(key).push(p.shared ? [p.geometry, k] : k) }
        if(/chair|stool|taburete|silla|bench$|day_bed|sofa|ottoman/i.test(name))
        {
            const s0 = this.I.sitting(it), at = this.h.world(x, z), k = Array.isArray(s) ? s[1] : s, n = /bench|day_bed|sofa/i.test(name) ? 2 : 1
            for(let q = 0; q < n; q++) { const u = n > 1 ? (q - 0.5) * 0.7 : 0, a = this.h.e.rot + ry + s0.face; this.I.colliders.seats.push({ x: at.x + Math.cos(a) * u + Math.sin(a) * 0.04, y: this.base + y + s0.top * k, z: at.z - Math.sin(a) * u + Math.cos(a) * 0.04, rot: a, ahead: 0.55 }) }
        }
        return it
    }
    solid(x, z, w, d, ry)
    {
        const p = this.h.world(x, z), b = { ...p, hw: w / 2, hd: d / 2, rot: this.h.e.rot + ry, level: this.l.level, h: 0 }; if(this.l.level) b.base = this.base + this.F - 0.1; else if(this.h.levels[1]) b.lid = this.base + this.l.ceil
        // abajo, el mueble no llega al piso de arriba
        if(!this.l.level && this.h.levels[1]) b.top = undefined
        this.solids.push(b); this.I.colliders.boxes.push(b)
    }
    // contra una pared: busca un tramo libre, sin tapar ventanas
    against(name, { walls = ['back', 'left', 'right', 'front'], tall = null, s = 1, size = null, gap = 0.03, block = true, prefer = 0, front = 0.45 } = {})
    {
        const sz = size ? new THREE.Vector3(...size) : this.size(name); if(!sz) return null
        const { hx, hz, F, l } = this, w = sz.x * s, dep = sz.z * s, high = sz.y * s
        for(const f of walls)
        {
            const L = f === 'front' || f === 'back' ? hx : hz, inner = { W: hx * 2, D: hz * 2 }, slots = []
            for(let u = -L + w / 2 + 0.05; u <= L - w / 2 - 0.05 + 1e-6; u += 0.1) slots.push(u)
            slots.sort((a, b) => Math.abs(a - prefer * L) - Math.abs(b - prefer * L))
            for(const u of slots)
            {
                if((tall ?? true) && !l.round && (l.windows[f] ?? []).some(([c, ww, y0]) => F + high > y0 - 0.05 && Math.abs(u - c) < (w + ww) / 2 + 0.06)) continue
                const knee = l.under && (l.axis === 'x' ? f === 'front' || f === 'back' : f === 'left' || f === 'right') ? (l.axis === 'x' ? hz : hx) - l.knee : 0
                const [x, z] = onFace(inner, f, u, -dep / 2 - gap - knee), turn = FACES[f] + Math.PI, flip = f === 'left' || f === 'right', r = { x, z, w: flip ? dep : w, d: flip ? w : dep }
                if(!this.free(r, high)) continue
                if(this.reserved?.[f]?.some(([a, b, y0]) => F + high > y0 && u + w / 2 > a && u - w / 2 < b)) continue
                // sitio para ponerse delante
                const q = onFace(inner, f, u, -dep - gap - knee - front / 2), ahead = { x: q[0], z: q[1], w: flip ? front : w * 0.7, d: flip ? w * 0.7 : front }; if(front && this.taken.some(o => o.hard && Math.abs(o.x - ahead.x) < (o.w + ahead.w) / 2 && Math.abs(o.z - ahead.z) < (o.d + ahead.d) / 2)) continue
                r.hard = block; this.taken.push(r); if(block) this.solid(x, z, w, dep, turn)
                if(!size) this.put(name, x, F, z, turn, s)
                this.hung[f]?.push([u - w / 2, u + w / 2, F, F + high + 0.05])
                return { x, z, ry: turn, top: F + high, w, d: dep, f, u, high }
            }
        }
        return null
    }
    // el primero que quepa
    first(names, o) { for(const n of names) { const r = this.against(n, o); if(r) return r } return null }
    // en medio de la habitación
    centre(name, x, z, ry = 0, { s = 1, block = true, pad = 0 } = {})
    {
        const sz = this.size(name); if(!sz) return null
        const w = sz.x * s, dep = sz.z * s, c = Math.abs(Math.cos(ry)), n = Math.abs(Math.sin(ry)), r = { w: w * c + dep * n + pad, d: w * n + dep * c + pad }, tries = [[0, 0]]
        for(const k of [0.3, 0.6, 0.9, 1.3]) for(let a = 0; a < 8; a++) tries.push([Math.cos(a * 0.785) * k, Math.sin(a * 0.785) * k])
        for(const [ox, oz] of tries)
        {
            if(!this.free({ ...r, x: x + ox, z: z + oz }, sz.y * s)) continue
            this.taken.push({ ...r, x: x + ox, z: z + oz, hard: block }); if(block) this.solid(x + ox, z + oz, w, dep, ry)
            this.put(name, x + ox, this.F, z + oz, ry, s)
            return { x: x + ox, z: z + oz, ry, top: this.F + sz.y * s, w, d: dep }
        }
        return null
    }
    // encima de un mueble: (dx, dz) relativos a él
    on(base, name, dx = 0, dz = 0, ry = 0, s = 1, y = null) { if(!base) return; const c = Math.cos(base.ry), n = Math.sin(base.ry); this.put(name, base.x + dx * c + dz * n, (y ?? base.top) - 0.004, base.z - dx * n + dz * c, base.ry + ry, s) }
    // colgado de la pared: y es la altura de su base sobre el suelo
    hang(name, y, { walls = ['back', 'left', 'right', 'front'], prefer = 0, s = 1 } = {})
    {
        const sz = this.size(name); if(!sz || this.l.round) return null
        const w = sz.x * s, hgt = sz.y * s, { hx, hz, F, l } = this
        for(const f of walls)
        {
            if(l.under && (l.axis === 'x' ? f === 'front' || f === 'back' : f === 'left' || f === 'right')) continue
            const L = f === 'front' || f === 'back' ? hx : hz, slots = []; for(let u = -L + w / 2 + 0.08; u <= L - w / 2 - 0.08; u += 0.12) slots.push(u)
            slots.sort((a, b) => Math.abs(a - prefer * L) - Math.abs(b - prefer * L))
            for(const u of slots)
            {
                if(this.hung[f].some(([a, b, c, d]) => u + w / 2 > a && u - w / 2 < b && F + y + hgt > c && F + y < d)) continue
                if(l.under && l.under(Math.abs(u) + w / 2) < F + y + hgt + 0.03) continue
                this.hung[f].push([u - w / 2 - 0.05, u + w / 2 + 0.05, F + y, F + y + hgt]); const [x, z] = onFace({ W: hx * 2, D: hz * 2 }, f, u, -sz.z * s / 2 - 0.012); this.put(name, x, F + y, z, FACES[f] + Math.PI, s); return { f, u, x, z }
            }
        }
        return null
    }
    // colgado de una viga
    fromBeam(name, x, z, drop = 0.1, s = 1, ry = 0) { const sz = this.size(name); if(!sz) return; const R = this.l.st?.rect; if(R && this.l.level === 0 && x > R.x0 - 0.3 && x < R.x1 + 0.3 && z > R.z0 - 0.3 && z < R.z1 + 0.3) return; this.put(name, x, this.over(x, z) - drop - sz.y * s, z, ry, s) }

    // ── piezas compuestas
    bed(name, o = {})
    {
        const at = this.against(name, { walls: ['left', 'right', 'back', 'front'], tall: false, ...o }); if(!at) return null
        const L = this.size(name).z, half = this.size(name).x / 2, w = this.h.world(at.x, at.z), yaw = this.h.e.rot + at.ry, bed = { x: w.x, y: this.base + this.F + 0.64, z: w.z, rot: yaw, level: this.l.level }; this.h.beds.push(bed)
        this.waiting.push(() =>
        {
            for(const e of [-1, 1])
            {
                const c = Math.cos(at.ry), n = Math.sin(at.ry), px = at.x + e * (half + 0.42) * c, pz = at.z - e * (half + 0.42) * n; if(!this.free({ x: px, z: pz, w: 0.36, d: 0.36 }, 1.2)) continue
                const a = yaw + e * Math.PI / 2, p = this.h.world(at.x + e * (half - 0.16) * c + 0.15 * n, at.z - e * (half - 0.16) * n + 0.15 * Math.cos(at.ry)); this.I.colliders.seats.push({ x: p.x, y: this.base + this.F + 0.63, z: p.z, rot: a, ahead: 0.62, bed })
            }
        })
        // mesillas a los lados de la cabecera
        const mesa = o.mesilla === undefined ? this.pick('painted_wooden_nightstand', 'ClassicNightstand_01') : o.mesilla
        if(mesa) for(const e of [-1, 1]) { const u = at.u + e * (half + this.size(mesa).x / 2 + 0.07), L2 = at.f === 'front' || at.f === 'back' ? this.hx : this.hz, sz = this.size(mesa), [x, z] = onFace({ W: this.hx * 2, D: this.hz * 2 }, at.f, u, -sz.z / 2 - 0.03), flip = at.f === 'left' || at.f === 'right', r = { x, z, w: flip ? sz.z : sz.x, d: flip ? sz.x : sz.z }; if(Math.abs(u) + sz.x / 2 > L2 || !this.free(r, sz.y + 0.35)) continue; this.taken.push({ ...r, hard: true }); this.put(mesa, x, this.F, z, at.ry); this.solid(x, z, sz.x, sz.z, at.ry); const b = { x, z, ry: at.ry, top: this.F + sz.y }; if(e < 0) { this.on(b, this.pick('quinque', 'quinque_verde'), 0, -0.04, 0, 0.85) } else { this.on(b, 'wooden_candlestick', -0.12, 0); this.on(b, 'round_spectacles', 0.08, 0.06, 0.4); this.on(b, 'book_encyclopedia_set_01', 0.1, -0.08, 0, 0.6) } break }
        return at
    }
    fireplace(walls = ['back', 'left', 'right'], prefer = 0)
    {
        const { F, l } = this, at = this.against(null, { walls, size: [1.7, 2.3, 0.62], gap: 0, prefer }); if(!at) return null
        this.I.hearth(this.group, at, F, l.ceil); const p = this.h.world(at.x + Math.sin(at.ry) * 0.35, at.z + Math.cos(at.ry) * 0.35)
        this.h.fire = new THREE.Vector3(p.x, this.base + F + 0.5, p.z); this.h.warm = true
        const side = (name, dx) => { const s = this.size(name), c = Math.cos(at.ry), n = Math.sin(at.ry), x = at.x + dx * c + 0.05 * n, z = at.z - dx * n + 0.05 * Math.cos(at.ry); if(this.free({ x, z, w: s.x * 0.8, d: s.z * 0.8 })) { this.taken.push({ x, z, w: s.x, d: s.z }); this.put(name, x, F, z, at.ry) } }
        this.waiting.push(() => { side('cesta_lena', 1.2); side('hierros_chimenea', -1.05) })
        return { ...at, top: F + 1.28 }
    }
    mantel(fire) { this.on(fire, this.pick('mantel_clock_01', 'marble_bust_01'), 0, 0.02); this.on(fire, 'brass_candleholders', -0.45, 0.05, 0, 0.45); this.on(fire, this.pick('ceramic_vase_01', 'brass_vase_03', 'ceramic_vase_03'), 0.5, 0.03, 0.4, 0.85); this.on(fire, 'standing_picture_frame_01', 0.27, 0.02, 0.2) }
    rug(x, z, w, d, ry = 0, name = 'rug', tint = null) { const g = new THREE.PlaneGeometry(w, d, 8, 6); g.rotateX(-Math.PI / 2); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.85), 3)); const u = g.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w * 0.8, u.getY(i) * d * 0.8); const m = new THREE.Mesh(g, this.I.inside(name, 1, tint)); m.position.set(x, this.F + 0.012, z); m.rotation.y = ry; m.receiveShadow = true; this.group.add(m) }
    oval(x, z, s = 1, ry = 0) { this.put('alfombra_oval', x, this.F + 0.002, z, ry, s) }
    chairs(table, name, n, off = 0.28)
    {
        if(!table) return; const sz = this.size(name)
        for(let k = 0; k < n; k++)
        {
            const s = k % 2 ? 1 : -1, dx = n > 2 ? (k < 2 ? -0.25 : 0.25) * table.w : this.R(-0.1, 0.1), dz = s * (table.d / 2 + off), c = Math.cos(table.ry), q = Math.sin(table.ry), x = table.x + dx * c + dz * q, z = table.z - dx * q + dz * c
            if(!this.around(x, z, 0.2, table)) continue
            this.put(name, x, this.F, z, table.ry + (s > 0 ? Math.PI : 0) + this.R(-0.25, 0.25)); this.solid(x, z, sz.x * 0.8, sz.z * 0.8, table.ry); this.taken.push({ x, z, w: 0.4, d: 0.4, hard: true })
        }
    }
    // ¿hay sitio alrededor de una mesa? (se admite rozar la propia mesa)
    around(x, z, r, table) { if(Math.abs(x) + r > this.hx || Math.abs(z) + r > this.hz) return false; return this.taken.every(o => (table && Math.abs(o.x - table.x) < 0.01 && Math.abs(o.z - table.z) < 0.01) || Math.abs(o.x - x) > o.w / 2 + r || Math.abs(o.z - z) > o.d / 2 + r) }
    ring(table, name, n, r, s = 1) { if(!table) return; for(let k = 0; k < n; k++) { const a = k / n * 6.283 + this.R(-0.2, 0.2), x = table.x + Math.sin(a) * r, z = table.z + Math.cos(a) * r; if(!this.around(x, z, 0.2, table)) continue; this.put(name, x, this.F, z, a + Math.PI, s); this.taken.push({ x, z, w: 0.36, d: 0.36 }) } }
    // mesa puesta, con su lámpara encima
    laid(t, kind = 0)
    {
        if(!t) return
        if(kind === 0) { this.on(t, 'tea_set_01', 0, 0, 0.4); this.on(t, 'strawberry_chocolate_cake', t.w * 0.3, 0.05); this.on(t, 'wooden_bowl_01', -t.w * 0.3, 0); this.on(t, 'food_apple_01', -t.w * 0.3, 0, 0, 1, t.top + 0.05) }
        else if(kind === 1) { this.on(t, 'pot_enamel_01', 0, 0, 0.5); this.on(t, 'wooden_cutting_board', t.w * 0.28, 0.06, 0.3); this.on(t, 'yellow_onion', t.w * 0.25, 0.02, 0, 1, t.top + 0.02); this.on(t, 'yellow_onion', t.w * 0.33, 0.1, 1, 0.9, t.top + 0.02); this.on(t, 'sweet_potato', -t.w * 0.2, 0.12, 1); this.on(t, 'metal_jug', -t.w * 0.32, -0.05); this.on(t, 'wooden_bowl_02', -t.w * 0.08, -0.16) }
        else { this.on(t, 'brass_goblets', 0, 0); this.on(t, 'wine_bottles_01', t.w * 0.25, 0, 0.4, 0.9); this.on(t, 'CheeseBox_01', -t.w * 0.25, 0.05, 0.3) }
        if(!this.l.level) { const s = this.size('lampara_mesa'); if(this.l.ceil - this.F > 2.2) this.put('lampara_mesa', t.x, this.l.ceil - s.y * 0.8 - 0.02, t.z, 0, 0.8), this.hasLamp = true }
    }
    // cocina económica con su tubo hasta el techo, fregadero y cacharros
    kitchen(walls = ['back', 'left', 'right'])
    {
        const r = this.against('cocina_hierro', { walls }); if(r) { const s = this.size('cocina_hierro'), h = this.over(r.x, r.z) - this.F - s.y; if(h > 0.05) this.on(r, 'tubo_estufa', 0.36, -0.2, 0, [1, h / this.size('tubo_estufa').y, 1], r.top - 0.02); const p = this.h.world(r.x + Math.sin(r.ry) * 0.5, r.z + Math.cos(r.ry) * 0.5); this.h.fire ??= new THREE.Vector3(p.x, this.base + this.F + 0.6, p.z) }
        const sink = this.against('fregadero', { walls: ['back', 'left', 'right', 'front'], tall: false, prefer: 0.5 }); this.on(sink, 'wooden_bucket_01', -0.45, 0.45, 0, 0.8, this.F)
        this.hang('colgador_cazos', 1.55); this.hang('repisa_tarros', 1.45); return r
    }
    tidy(shelf, what, rows = 5, cols = 4, chance = 0.8) { if(!shelf) return; for(let r = 0; r < rows; r++) for(let k = 0; k < cols; k++) if(this.rand() < chance) { const [n, s, ry = 0] = this.pick(...what); this.on(shelf, n, (k - (cols - 1) / 2) * 0.24, 0.01, ry + this.R(-0.1, 0.1), s, this.F + 0.27 + r * 0.345) } }
    curtains(kind = this.look.cortina)
    {
        if(!kind || this.l.round) return; const sz = this.size(kind)
        for(const f of Object.keys(this.l.windows)) for(const [u, w, a, b] of this.l.windows[f]) { const sx = (w + 0.42) / sz.x, sy = (b - a + 0.34) / sz.y, [x, z] = onFace({ W: this.hx * 2, D: this.hz * 2 }, f, u, -sz.z / 2 - 0.045); this.put(kind, x, b + 0.17 - sz.y * sy, z, FACES[f] + Math.PI, [sx, sy, 1]) }
    }
    pictures(n = 4) { const all = ['fancy_picture_frame_01', 'hanging_picture_frame_01', 'hanging_picture_frame_02', 'hanging_picture_frame_03', 'fancy_picture_frame_02', 'estampa_monte', 'estampa_barco', 'retrato_oval', 'bordado']; for(let k = 0; k < n; k++) { const i = this.rand() * all.length | 0, name = all.splice(i, 1)[0]; this.hang(name, this.R(1.32, 1.5), { walls: this.pick(['left', 'back', 'right', 'front'], ['right', 'front', 'left', 'back'], ['back', 'right', 'front', 'left']), prefer: this.R(-0.8, 0.8), s: Math.min(1, 0.62 / this.size(name).y) }) } }
    lights(ceiling = true)
    {
        for(const w of [['left', 'front'], ['right', 'back']]) this.hang('aplique', 1.4, { walls: w, prefer: this.R(-0.6, 0.6) })
        if(this.hasLamp || !ceiling) return; const l = this.l, name = l.ceil - l.floor > 2.45 && !l.under ? 'lantern_chandelier_01' : 'wooden_lantern_01', s = name === 'wooden_lantern_01' ? 1 : 0.62, sz = this.size(name); this.put(name, l.level && l.st ? 0 : -0.3, l.ceil - sz.y * s - 0.12, 0.1, 0, s)
    }

    // tabique de dentro: 'x' (plano x = c, a lo largo de z) o 'z' (plano z = c, a lo largo de x), de a a b, con sus huecos de puerta
    tabique(axis, c, a, b, doors = [])
    {
        const { F, l } = this, H = l.ceil, T = 0.12, half = 0.52, top = F + 2.12, X = axis === 'z', out = new Map(), role = (n, u0, u1, y0, y1, t = T) => { if(u1 - u0 < 0.02) return; if(!out.has(n)) out.set(n, []); out.get(n).push({ x: X ? (u0 + u1) / 2 : c, z: X ? c : (u0 + u1) / 2, y: (y0 + y1) / 2, sx: X ? u1 - u0 : t, sy: y1 - y0, sz: X ? t : u1 - u0, ry: 0 }) }
        const cuts = [a, ...[...doors].sort((p, q) => p - q).flatMap(d => [d - half, d + half]), b]; this.h.walls ??= []; const seg = (this.h.walls[l.level] ??= [])
        for(let k = 0; k < cuts.length; k += 2)
        {
            const [u0, u1] = [cuts[k], cuts[k + 1]]; if(u1 - u0 < 0.05) continue; role('bajo', u0, u1, F, F + 0.95); role('pared', u0, u1, F + 0.95, H); role('cenefa', u0, u1, F + 0.93, F + 1.0, T + 0.03); role('rodapie', u0, u1, F, F + 0.13, T + 0.04)
            const m = (u0 + u1) / 2; this.solid(X ? m : c, X ? c : m, X ? u1 - u0 : T, X ? T : u1 - u0, 0); this.taken.push({ x: X ? m : c, z: X ? c : m, w: X ? u1 - u0 : 0.24, d: X ? 0.24 : u1 - u0, hard: true }); seg.push([axis, c, u0, u1])
        }
        for(const d of doors) { role('pared', d - half, d + half, top, H); for(const e of [-1, 1]) role('marco', d + e * half - 0.05, d + e * half + 0.05, F, top + 0.05, T + 0.08); role('marco', d - half - 0.09, d + half + 0.09, top, top + 0.1, T + 0.09); this.taken.push(X ? { x: d, z: c, w: 1.1, d: 1.7 } : { x: c, z: d, w: 1.7, d: 1.1 }) }
        for(const [n, list] of out) { const [name, repeat, tint] = this.look[n] ?? this.look.madera, g = boxGeometry(list, () => 0.96), u = g.attributes.uv; if(repeat && repeat !== 1) for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * repeat, u.getY(i) * repeat); const m = new THREE.Mesh(g, this.I.inside(name, 1, tint)); m.receiveShadow = true; this.group.add(m) }
    }

    fill()
    {
        // los pisos de la ciudad: sala a la calle, alcoba atrás y el paso de la escalera
        if(this.l.level === 1 && /^piso_/.test(this.h.plan.id)) { const s = Math.sign(this.l.st.x); this.tabique('z', 0.95, -this.hx, this.hx, [s * 2.3]); this.tabique('x', s * 0.7, -this.hz, 0.95, [-0.2]) }
        (RECETAS[this.oficio] ?? OFICIOS[this.oficio] ?? RECETAS.alcoba).call(this); for(const f of this.waiting) f(); this.waiting.length = 0
        if(!this.l.round && !/ermita|caseta|monte/.test(this.oficio) && !LLENOS.test(this.oficio)) this.crowd()
    }
    // lo que se va juntando en una casa vivida: muebles menores y trastos por las paredes que quedan libres
    crowd()
    {
        const rough = RUDOS.test(this.oficio) && !/refugio|altillo|torre|adobe|lenador|imprenta|pescaderia/.test(this.oficio), up = this.l.level === 1, area = this.hx * this.hz
        const casa = [
            ['drawer_cabinet', null, true], ['GothicCommode_01', ['ceramic_vase_01', 'standing_picture_frame_01']], ['ClassicConsole_01', ['brass_vase_03', 'book_encyclopedia_set_01']], ['painted_wooden_cabinet', ['jug_01', 'wicker_basket_01']], ['vintage_wooden_drawer_01', ['mantel_clock_01', 'wooden_candlestick']], ['wooden_display_shelves_01', null, true],
            ['side_table_tall_01', ['potted_plant_04']], ['side_table_01', ['quinque']], ['potted_plant_02', null], ['potted_plant_01', null], ['planter_box_01', null], ['painted_wooden_bench', ['throw_pillows_01']], ['spinning_wheel_01', null], ['treasure_chest', null], ['wicker_basket_01', null], ['vintage_suitcase', null], ['sombrerero', null], ['wooden_broom', null], ['painted_wooden_stool', null], ['folding_wooden_stool', null],
        ], campo = [['wine_barrel_01', ['vintage_oil_lamp']], ['wooden_crate_01', ['wicker_basket_02']], ['wooden_crate_02', ['wooden_bowl_01']], ['sacos', null], ['wine_barrel_01', null], ['wooden_bucket_01', null], ['wooden_bucket_02', null], ['wooden_ladder', null], ['hand_truck', null], ['cesta_lena', null], ['wicker_basket_02', null], ['wooden_crate_01', ['metal_toolbox']], ['wooden_broom', null], ['wooden_stool_01', null], ['wine_barrel_01', ['wooden_bucket_02']], ['sacos', null], ['vintage_wooden_drawer_01', ['metal_toolbox']], ['wooden_crate_02', null]]
        const pool = (rough ? campo : casa).map(v => [this.rand(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]); let left = Math.min(16, Math.round(area * (up ? 0.55 : 0.62))), used = new Set()
        for(const [name, tops, tall] of [...pool, ...pool.slice(0, rough ? 9 : 0)])
        {
            if(left <= 0) break; if(!rough && [...this.parts.keys()].some(p => this.I.items.get(name).parts.includes(p)) && !/basket|stool|plant/.test(name)) continue
            const at = this.against(name, { tall: !!tall, prefer: this.R(-1, 1), walls: [['back', 'left', 'right', 'front'], ['right', 'front', 'left', 'back'], ['left', 'back', 'front', 'right'], ['front', 'right', 'back', 'left']][this.rand() * 4 | 0], front: /basket|broom|plant|suitcase|bucket|ladder/.test(name) ? 0 : 0.4, s: name === 'wine_barrel_01' ? this.R(0.72, 0.95) : 1 }); if(!at) continue
            left--; if(tops) tops.forEach((t, k) => this.on(at, t, tops.length > 1 ? (k - 0.5) * at.w * 0.5 : 0, 0, this.R(-0.3, 0.3), 0.85))
        }
        if(rough) for(const [n, y, k] of [['tablero_herramientas', 1.0, 1], ['wooden_axe', 1.1, 1], ['rusted_spade_01', 0.4, 1.1], ['repisa_tarros', 1.4, 1]]) { if(this.rand() < 0.75) this.hang(n, y, { s: k, prefer: this.R(-0.8, 0.8), walls: ['front', 'right', 'left', 'back'] }) }
        else for(const [n, y] of [['repisa_libros', 1.45], ['bordado', 1.4], ['repisa_tarros', 1.5]]) if(this.rand() < 0.6) this.hang(n, y, { prefer: this.R(-0.8, 0.8), walls: ['right', 'back', 'left', 'front'] })
    }

    // junta las mallas: las piezas repetidas, en una sola llamada; el ajuar, por material
    finish()
    {
        const { group } = this
        for(const [p, list] of this.parts)
        {
            if(list.length === 1) { const m = new THREE.Mesh(p.geometry, p.material); m.matrixAutoUpdate = false; m.matrix.copy(list[0]); m.receiveShadow = true; group.add(m); continue }
            const m = new THREE.InstancedMesh(p.geometry, p.material, list.length); list.forEach((k, i) => m.setMatrixAt(i, k)); m.receiveShadow = true; m.computeBoundingSphere(); group.add(m)
        }
        const N = ['position', 'normal', 'uv', 'color']
        for(const [material, list] of this.shared)
        {
            const g = mergeGeometries(list.map(([src, matrix]) => { const q = new THREE.BufferGeometry(); for(const n of N) { const a = src.attributes[n], size = n === 'uv' ? 2 : 3, d = new Float32Array(a.count * size); for(let i = 0; i < a.count; i++) for(let c = 0; c < size; c++) d[i * size + c] = a.getComponent(i, c); q.setAttribute(n, new THREE.BufferAttribute(d, size)) } q.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1)); return q.applyMatrix4(matrix) }))
            const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.renderOrder = material.transparent ? 7 : 0; group.add(m)
        }
    }
}

// ══ recetas ══ (this: la estancia)
const libros = [['book_encyclopedia_set_01', 0.9], ['book_encyclopedia_set_01', 0.8], ['ceramic_vase_03', 0.6], ['brass_vase_03', 1], ['horse_statue_01', 1]]
const RECETAS = {
    hogar()
    {
        const fire = this.fireplace(); this.mantel(fire); this.kitchen(['left', 'back', 'front']); this.against(this.pick('alacena', 'alacena_roble'), { prefer: 0.6 })
        const t = this.centre('round_wooden_table_01', this.hx * 0.15, 0.2, 0, { pad: 0.55 }); this.ring(t, 'painted_wooden_chair_01', 4, t ? t.w / 2 + 0.24 : 0.7); this.laid(t)
        if(fire) { this.rug(fire.x * 0.5, fire.z * 0.4, 2.3, 1.5); this.centre('Rockingchair_01', fire.x + Math.sin(fire.ry) * 1.5 - 0.7, fire.z + Math.cos(fire.ry) * 1.4, fire.ry + Math.PI - 0.5) }
        this.against('vintage_grandfather_clock_01', { prefer: 1 }); this.against(this.pick('painted_wooden_sofa', 'Sofa_01'), { tall: false, s: 0.8 }); this.tidy(this.against('wooden_bookshelf_worn'), libros, 5, 4); const q = this.against('GothicCommode_01', { tall: false }); this.on(q, 'quinque', 0.35, 0); this.on(q, 'standing_picture_frame_01', 0, 0.05); this.on(q, 'wicker_basket_01', -0.35, 0, 0, 0.7); this.against('potted_plant_02', { tall: false, front: 0 }); this.hang('perchero', 1.15, { walls: ['front', 'left', 'right'] }); this.pictures(3); this.lights(); this.curtains()
    },
    cocina()
    {
        const r = this.kitchen(); this.against(this.pick('alacena', 'alacena_azul', 'alacena_roble'), { walls: ['left', 'back', 'right', 'front'], prefer: 0.4 }); const fire = this.fireplace(['left', 'right', 'back']); this.mantel(fire)
        const t = this.centre('painted_wooden_table', -this.hx * 0.1, 0.25, 0, { pad: 0.5, s: 0.85 }); this.chairs(t, 'painted_wooden_chair_01', 4); this.laid(t, 1)
        this.fromBeam('manojos', -this.hx * 0.3, -this.hz * 0.5, 0.2); this.fromBeam('jamon', this.hx * 0.05, -this.hz * 0.55, 0.18, 0.8); this.fromBeam('jamon', this.hx * 0.13, -this.hz * 0.5, 0.18, 0.75)
        this.against('sacos', { tall: false, prefer: 1, s: 0.8 }); this.against('wine_barrel_01', { tall: false, s: 0.75, prefer: -1 }); this.against('wooden_broom', { tall: false, block: false, prefer: 0.9, front: 0 })
        this.hang('repisa_cazos', 1.6); this.hang('perchero', 1.15, { walls: ['front', 'right', 'left'] }); this.pictures(2); this.lights(); this.curtains(); this.oval(this.hx * 0.35, 0.6, 0.8, 0.3)
    },
    comedor()
    {
        const fire = this.fireplace(['back', 'left', 'right']); this.mantel(fire); const t = this.centre('painted_wooden_table', -this.hx * 0.25, 0.3, 0, { pad: 0.45, s: 0.95 }); this.chairs(t, 'dining_chair_02', 4); this.laid(t, 2)
        this.first(['alacena_roble', 'vintage_cabinet_01'], { prefer: 0.6 }); this.against('cocina_hierro', { walls: ['left', 'front', 'back'] }); this.against('ClassicConsole_01', { tall: false, prefer: 0.8 }); const s = this.against('GothicCommode_01', { tall: false }); this.on(s, 'antique_ceramic_vase_01', 0, 0, 0, 0.9); this.on(s, 'quinque', 0.4, 0); this.on(s, 'standing_picture_frame_01', -0.4, 0.05)
        if(fire) this.centre('ArmChair_01', fire.x + Math.sin(fire.ry) * 1.6, fire.z + Math.cos(fire.ry) * 1.6, fire.ry + Math.PI + 0.35); this.rug(-this.hx * 0.25, 0.3, 2.8, 1.9)
        this.against('potted_plant_02', { tall: false, prefer: -1, front: 0 }); this.pictures(4); this.lights(); this.curtains()
    },
    musica()
    {
        const p = this.against('piano', { walls: ['back', 'left', 'right', 'front'], tall: false }); if(p) { const n = this.size('piano').z / 2 + 0.42; this.on(p, 'taburete_piano', 0, n, 0, 1, this.F); this.taken.push({ x: p.x + Math.sin(p.ry) * n, z: p.z + Math.cos(p.ry) * n, w: 0.4, d: 0.4 }) }
        const fire = this.fireplace(['left', 'right', 'back']); this.mantel(fire); const sofa = this.against(this.pick('painted_wooden_sofa', 'Sofa_01'), { tall: false, walls: ['front', 'back', 'left', 'right'], s: 0.85 }); this.on(sofa, 'throw_pillows_01', 0.3, 0.05, 0, 0.7, this.F + 0.42)
        const t = this.centre('CoffeeTable_01', 0, 0.4, 0, { s: 0.72, pad: 0.3 }); this.on(t, 'tea_set_01', 0.1, 0, 0.3, 0.9); this.on(t, 'book_encyclopedia_set_01', -0.3, 0, 1.2, 0.8); this.rug(t?.x ?? 0, t?.z ?? 0.4, 2.6, 1.8)
        this.centre('GreenChair_01', this.hx * 0.4, 0.8, Math.PI + 0.8); this.hang('Ukulele_01', 1.3, { prefer: 0.5 }); this.tidy(this.against('wooden_bookshelf_worn', { prefer: 0.8 }), libros, 5, 4); this.against('potted_plant_01', { tall: false, prefer: 1, front: 0 }); this.against('cocina_hierro', { walls: ['front', 'left', 'right'] }); this.pictures(4); this.lights(); this.curtains()
    },
    costura()
    {
        this.against('estante_telas', { prefer: 0.3 }); const m = this.against('maquina_coser', { tall: false, walls: ['front', 'left', 'right', 'back'], prefer: 0.6 }); if(m) this.on(m, 'painted_wooden_chair_01', 0, 0.62, Math.PI, 1, this.F)
        this.centre('maniqui', this.hx * 0.35, -this.hz * 0.2, 0.5); this.centre('maniqui_azul', this.hx * 0.05, -this.hz * 0.45, -0.3); const t = this.centre('WoodenTable_01', -this.hx * 0.25, 0.4, 0, { s: 1.05, pad: 0.4 }); this.on(t, 'throw_pillows_01', -0.4, 0, 0.3, 0.6); this.on(t, 'wicker_basket_01', 0.35, 0.05, 0, 0.8); this.on(t, 'quinque_verde', 0, -0.12); this.chairs(t, 'painted_wooden_chair_01', 2);
        const fire = this.fireplace(['left', 'back', 'right']); this.mantel(fire); this.against('biombo', { tall: false }); this.hang('ornate_mirror_01', 1.0); const c = this.against('GothicCommode_01', { tall: false }); this.on(c, 'wicker_basket_02', 0, 0, 0, 0.7); this.against('cocina_hierro', { walls: ['back', 'right', 'left', 'front'] })
        this.hang('perchero', 1.15, { walls: ['front', 'right'] }); this.pictures(3); this.oval(-this.hx * 0.2, 0.3, 1.1); this.lights(); this.curtains()
    },
    biblioteca()
    {
        for(const w of [['back'], ['left'], ['back', 'right'], ['front', 'left', 'right']]) this.against('estanteria_libros', { walls: w, prefer: this.R(-0.7, 0.7) }); const d = this.against('escritorio_persiana', { tall: false, walls: ['front', 'right', 'left', 'back'] }); if(d) this.on(d, 'painted_wooden_chair_02', 0, 0.72, Math.PI, 0.8, this.F)
        const fire = this.fireplace(['left', 'right', 'back']); this.mantel(fire); this.rug(0, 0.2, 2.8, 2); this.centre('ArmChair_01', -0.6, 0.5, 0.7); const t = this.centre('side_table_01', 0.1, 0.4); this.on(t, 'quinque_verde', -0.08, 0); this.on(t, 'round_spectacles', 0.14, 0.05); this.centre('Ottoman_01', -0.2, 1.1, 0.4, { s: 0.7 })
        this.hang('mapa_isla', 1.2); const s = this.against('side_table_tall_01', { tall: false, front: 0 }); this.on(s, 'marble_bust_01'); this.against('wooden_ladder', { tall: false, s: 1.05, front: 0 }); this.pictures(2); this.lights(); this.curtains()
    },
    medico()
    {
        this.against('estanteria_botica'); const d = this.against('escritorio_persiana', { tall: false, walls: ['front', 'left', 'right', 'back'] }); if(d) this.on(d, 'painted_wooden_chair_02', 0, 0.72, Math.PI, 0.8, this.F); const c = this.against('vintage_day_bed', { tall: false, walls: ['right', 'left', 'back'] }); this.against('biombo', { tall: false, walls: ['back', 'right', 'left'] })
        const t = this.against('ClassicConsole_01', { tall: false }); this.on(t, 'vintage_microscope', -0.4, 0); this.on(t, 'balanza', 0.15, 0, 0, 0.8); this.on(t, 'brass_goblets', 0.55, 0, 0, 0.6); this.against('lavabo', { tall: false }); const fire = this.fireplace(['left', 'right', 'back']); this.mantel(fire); this.against('painted_wooden_bench', { tall: false, walls: ['front', 'left', 'right'] }); this.against('cocina_hierro')
        this.centre('BarberShopChair_01', 0, 0.2, 0.4, { s: 0.85 }); this.against('vintage_grandfather_clock_01'); this.hang('retrato_oval', 1.4); this.hang('perchero', 1.15, { walls: ['front'] }); this.pictures(2); this.lights(); this.curtains()
    },
    escuela()
    {
        const b = this.against('standing_chalkboard_01', { walls: ['back', 'left'], tall: false }); this.hang('mapa_isla', 1.1, { walls: ['back', 'left', 'right'] }); const m = this.against('escritorio_persiana', { tall: false, walls: ['back', 'left'], prefer: 0.7 })
        for(let r = 0; r < 2; r++) for(let k = 0; k < 3; k++) { const x = -this.hx * 0.6 + k * 1.75, z = -0.3 + r * 1.25, d = this.free({ x, z, w: 1.06, d: 0.98 }); if(!d) continue; this.put('pupitre', x, this.F, z, 0); this.solid(x, z, 1.02, 0.95, 0); this.taken.push({ x, z, w: 1.06, d: 1, hard: true }); const w = this.h.world(x, z + 0.28); for(const u of [-0.25, 0.25]) this.I.colliders.seats.push({ x: w.x + Math.cos(this.h.e.rot) * u, y: this.base + this.F + 0.43, z: w.z - Math.sin(this.h.e.rot) * u, rot: this.h.e.rot + Math.PI, exit: this.h.world(x + (u > 0 ? 0.85 : -0.85), z + 0.35) }) }
        this.against('estanteria_libros'); const g = this.against('side_table_01', { tall: false }); this.on(g, 'dutch_ship_large_01', 0, 0, 0, 0.018); this.against('barrel_stove', { tall: false }); this.hang('campana', 1.9, { walls: ['front'] }); this.hang('perchero', 1.15, { walls: ['front', 'right', 'left'] }); this.hang('vintage_telephone_wall_clock', 1.6); this.pictures(3); this.lights(); this.curtains()
    },
    telar()
    {
        this.centre('telar', this.hx * 0.15, 0, 0.1, { pad: 0.2 }); this.against('spinning_wheel_01', { tall: false }); this.against('estante_telas'); const fire = this.fireplace(['left', 'back', 'right']); this.mantel(fire); this.against('cocina_hierro'); const a = this.against('wicker_basket_01', { tall: false, front: 0, s: 1.3 }); this.against('wicker_basket_02', { tall: false, front: 0, s: 1.2 })
        const t = this.centre('round_wooden_table_02', -this.hx * 0.45, 0.6, 0, { pad: 0.4 }); this.ring(t, 'painted_wooden_chair_01', 3, 0.68); this.laid(t); this.against(this.pick('alacena', 'alacena_azul')); this.hang('bordado', 1.4); this.hang('bordado', 1.45, { walls: ['right', 'left'] }); this.hang('perchero', 1.15); this.pictures(2); this.lights(); this.curtains()
    },
    queseria()
    {
        const c = this.centre('mostrador', 0, 0.35, 0, { s: 0.95 }); this.on(c, 'balanza', 0.5, 0); for(let k = 0; k < 4; k++) this.on(c, 'CheeseBox_01', -0.75 + k * 0.27, this.R(-0.1, 0.1), this.R(0, 6), 1.2); const sh = []; for(const w of ['back', 'left', 'right']) sh.push(this.against('wooden_bookshelf_worn', { walls: [w], prefer: -0.5 })); for(const s of sh) this.tidy(s, [['CheeseBox_01', 1.3], ['pot_enamel_01', 0.8], ['metal_jug', 0.8]], 5, 5, 0.8)
        this.kitchen(); for(const p of [-1, 1]) this.against('wine_barrel_01', { tall: false, s: 0.75, prefer: p }); this.against('wooden_bucket_02', { tall: false, front: 0 }); this.fromBeam('jamon', 0.4, -0.6, 0.18, 0.8); this.fromBeam('manojos', -0.6, -0.7, 0.2); this.hang('campana', 1.9, { walls: ['front'] }); this.pictures(1); this.lights(); this.curtains()
    },
    pescador()
    {
        const fire = this.fireplace(); this.mantel(fire); this.kitchen(); const t = this.centre('wooden_table_02', 0, 0.3, 0.1, { pad: 0.5 }); this.chairs(t, 'folding_wooden_stool', 4); this.laid(t, 2); const s = this.against('GothicCommode_01', { tall: false }); this.on(s, 'dutch_ship_large_01', 0, 0, 0, 0.026); this.hang('lifebuoy', 1.2, { s: 0.9 }); this.hang('estampa_barco', 1.4); this.hang('mapa_isla', 1.2)
        this.against('treasure_chest', { tall: false }); this.against('rubber_boots', { tall: false, front: 0, block: false }); const n = this.against('wooden_crate_01', { tall: false }); this.on(n, 'fishermans_hat'); this.on(s, 'binoculars', 0.42, 0.08, 0.6); this.hang('perchero', 1.15); this.oval(0, 0.3, 1.2); this.pictures(1); this.lights(); this.curtains()
    },
    colmado()
    {
        const c = this.centre('mostrador', 0, -this.hz * 0.12, 0); this.on(c, 'CashRegister_01', 0.65, 0, 0, 0.85); this.on(c, 'balanza', -0.55, 0, 0, 0.9); this.on(c, 'campana', 0.2, 0.15, 0, 0.6); for(const w of [['back'], ['back', 'left'], ['left', 'right'], ['right', 'left', 'front']]) this.against('estanteria_colmado', { walls: w, prefer: this.R(-0.8, 0.8) })
        this.against('sacos', { tall: false, walls: ['front', 'left', 'right'] }); for(const p of [-1, 0.8]) { const b = this.against('wine_barrel_01', { tall: false, s: 0.7, prefer: p, walls: ['front', 'left', 'right'] }); this.on(b, p < 0 ? 'wicker_basket_01' : 'wooden_bowl_01', 0, 0); if(b) for(let k = 0; k < 4; k++) this.on(b, this.pick('food_apple_01', 'food_pears_asian_01', 'lemon'), this.R(-0.1, 0.1), this.R(-0.1, 0.1), k, 1, b.top + 0.05) } const cr = this.against('wooden_crate_02', { tall: false }); this.on(cr, 'wicker_basket_02', 0, 0.1); this.against('barrel_stove', { tall: false }); this.against('wooden_ladder', { tall: false, front: 0, s: 1.1 }); this.hang('campana', 1.95, { walls: ['front'] }); this.fromBeam('manojos', 0.6, 0.6, 0.2); this.lights(); this.curtains()
    },
    panaderia()
    {
        const fire = this.fireplace(['left', 'back']); this.on(fire, 'brass_pan_01', -0.4, 0.05); this.on(fire, 'jug_01', 0.4, 0.05); const c = this.centre('mostrador', 0.5, 0.6, 0); this.on(c, 'CashRegister_01', -0.7, 0, 0, 0.8); for(let k = 0; k < 4; k++) this.on(c, 'croissant', -0.2 + k * 0.17, this.R(-0.12, 0.12), this.R(0, 6), 1.3); this.on(c, 'carrot_cake', 0.65, 0, 0, 1.2); this.on(c, 'strawberry_chocolate_cake', 0.85, 0.15, 1)
        for(const w of ['right', 'left', 'back']) this.tidy(this.against('wooden_bookshelf_worn', { walls: [w], prefer: -0.6 }), [['croissant', 1.4, 1], ['croissant', 1.2, 3], ['carrot_cake', 1]], 5, 5, 0.85); this.kitchen(['back', 'left', 'right']); this.against('sacos', { tall: false }); const t = this.against('wooden_table_02', { tall: false }); this.on(t, 'wooden_cutting_board', 0, 0, 0.2); this.on(t, 'wooden_bowl_01', 0.35, 0); this.against('wine_barrel_01', { tall: false, s: 0.8, prefer: 1 }); this.hang('campana', 1.95, { walls: ['front'] }); this.pictures(1); this.lights(); this.curtains('cortina_cuadros')
    },
    posada()
    {
        const fire = this.fireplace(['left', 'back']); this.mantel(fire); this.hang('bull_head', 1.65, { walls: ['left', 'back'] }); this.against('estanteria_licores', { walls: ['back'], prefer: 0.4 }); const b = this.centre('mostrador', -this.hx * 0.15, -this.hz + 1.5, 0); this.on(b, 'brass_goblets', -0.5, 0); this.on(b, 'wine_bottles_01', 0.2, 0, 0.3, 0.9); this.on(b, 'quinque', 0.8, 0); if(b) for(const k of [-1, 0, 1]) { const x = b.x + k * 0.6, z = b.z + 0.75; if(this.around(x, z, 0.18)) this.put('bar_chair_round_01', x, this.F, z) }
        for(const [x, z] of [[-this.hx * 0.6, 0.8], [0, 0.9], [this.hx * 0.45, 1.4], [-this.hx * 0.55, 2.3], [0.2, 2.4]]) { const t = this.centre('round_wooden_table_02', x, z, 0, { s: 0.95, pad: 0.35 }); if(!t) continue; this.ring(t, this.pick('wooden_stool_01', 'painted_wooden_chair_01', 'bar_chair_round_01'), 3, 0.64); this.on(t, this.pick('vintage_oil_lamp', 'wooden_candlestick'), 0, 0, 0, 0.6); this.on(t, 'jug_01', 0.2, 0.12, 1, 0.8); this.on(t, 'chess_set', -0.1, 0.2, 0, 0.45) }
        this.hang('dartboard', 1.4, { walls: ['right', 'left'] }); for(const p of [-1, -0.75]) this.against('wine_barrel_01', { tall: false, prefer: p, s: 0.85 }); this.fromBeam('jamon', -1, -this.hz + 1, 0.18, 0.8); this.fromBeam('jamon', -0.75, -this.hz + 1.05, 0.18, 0.75); this.fromBeam('manojos', 0.5, -this.hz + 1, 0.2); this.against('vintage_grandfather_clock_01'); this.against('sombrerero', { tall: false, front: 0, walls: ['front', 'right'] }); this.pictures(4); this.lights(); this.curtains()
    },
    correos()
    {
        const c = this.centre('mostrador', 0, -0.2, 0); this.on(c, 'balanza', 0.6, 0); this.on(c, 'paquetes', -0.6, 0, 0.3, 0.7); this.on(c, 'campana', 0.1, 0.15, 0, 0.6); for(const w of ['left', 'right', 'back']) { const d = this.against('vintage_wooden_drawer_01', { walls: [w], tall: false }); this.on(d, 'book_encyclopedia_set_01', -0.35, 0); this.on(d, 'paquetes', 0.4, 0, this.R(0, 3), this.R(0.6, 0.9)) } this.tidy(this.against('wooden_bookshelf_worn', { prefer: 0.8 }), [['paquetes', 0.5]], 5, 3, 0.8)
        this.against('escritorio_persiana', { tall: false }); this.against('hand_truck', { tall: false, front: 0 }); for(let k = 0; k < 3; k++) { const b = this.against('paquetes', { tall: false, prefer: k - 1, s: 1.1, front: 0 }); this.on(b, 'paquetes', 0, 0, 0.3, 0.85) } this.against('vintage_suitcase', { tall: false, front: 0 }); this.against('painted_wooden_bench', { tall: false, walls: ['front', 'left'] }); this.hang('vintage_telephone_wall_clock', 1.55); this.hang('mapa_isla', 1.2); this.against('barrel_stove', { tall: false }); this.pictures(2); this.lights(); this.curtains()
    },
    refugio()
    {
        // la casa de Santi: primero sus cuadros, y los muebles debajo o a los lados
        colgarCuadros(this)
        const desk = this.against('escritorio_persiana', { walls: ['back'], prefer: -0.6, tall: false }); void desk
        const fire = this.fireplace(['right', 'left'], 0.9); this.on(fire, 'mantel_clock_01', 0.1, 0.05); this.on(fire, 'brass_candleholders', -0.45, 0.05, 0, 0.45)
        this.bed('cama_hierro', { walls: ['right', 'left', 'back'], prefer: 0.5 }); this.kitchen(['left', 'front', 'right']); const t = this.centre('wooden_table_02', 0.2, 0.5, 0.1, { pad: 0.5 }); this.chairs(t, 'painted_wooden_chair_01', 2); this.laid(t, 1); this.on(t, 'seadogs_compass', 0.1, -0.2, 0.8)
        this.against('treasure_chest', { tall: false }); this.against('rubber_boots', { tall: false, front: 0, block: false }); this.hang('perchero', 1.15, { walls: ['front', 'left'] }); this.centre('Rockingchair_01', 1.6, 0.6, -0.9); this.rug(0.6, 0.4, 2.4, 1.7, 0.05); this.lights(); this.curtains()
    },
    // ── trabajo
    granero()
    {
        const { hx, hz, F } = this, bale = (x, z, y, ry) => { const q = this.I.assets.props.getObjectByName('bale'); if(!q) return; if(!y && !this.free({ x, z, w: 1.5, d: 1.2 })) return; const g = new THREE.Group(); g.add(q.clone(true)); g.position.set(x, F + y, z); g.rotation.y = ry; g.scale.setScalar(0.9); this.group.add(g); if(!y) { this.taken.push({ x, z, w: 1.5, d: 1.25, hard: true }); this.solid(x, z, 1.4, 1.1, ry) } }
        for(const [x, z, y, ry] of [[-hx + 0.9, -hz + 0.75, 0, 0.05], [-hx + 2.5, -hz + 0.75, 0, -0.05], [-hx + 1.7, -hz + 0.75, 1, 0.1], [-hx + 0.8, -hz + 2.2, 0, 1.5]]) bale(x, z, y, ry)
        this.hang('tablero_herramientas', 1.0, { walls: ['left', 'right', 'front'] }); const t = this.against('wooden_table_02', { tall: false }); this.on(t, 'bench_vice_01', -0.3, 0); this.on(t, 'metal_toolbox', 0.25, 0); this.against('sacos', { tall: false }); this.against('hand_truck', { tall: false, front: 0 }); for(const p of [0.9, 0.6]) this.against('wine_barrel_01', { tall: false, prefer: p }); const c = this.against('wooden_crate_02', { tall: false }); this.on(c, 'wicker_basket_02', 0, 0.2); this.against('wooden_crate_01', { tall: false }); this.against('wooden_ladder', { tall: false, s: 1.3, front: 0 }); this.hang('rusted_spade_01', 0.3, { s: 1.2 }); this.hang('wooden_axe', 1.1); this.hang('watering_can_metal_01', 1.3, { s: 0.9 }); this.lights()
    },
    establo()
    {
        // tres cuadras al fondo, con su pesebre, y el pasillo delante
        const { hx, hz, F } = this, s = this.size('cuadra'), p = this.size('pesebre'), X0 = -hx + 0.1, bay = 1.75
        for(let k = 0; k < 3; k++) { const x = X0 + (k + 1) * bay, z = -hz + s.z / 2 + 0.05; this.put('cuadra', x, F, z, 0); this.solid(x, z, 0.16, s.z, 0); this.taken.push({ x, z, w: 0.35, d: s.z, hard: true }) }
        for(let k = 0; k < 3; k++) { const q = Math.min(1, 1.5 / p.x), x = X0 + (k + 0.5) * bay, z = -hz + p.z / 2 + 0.03; this.put('pesebre', x, F, z, 0, [q, 1, 1]); this.solid(x, z, p.x * q, p.z, 0); this.taken.push({ x, z: z + 0.5, w: 1.6, d: 1.6 }) }
        this.scatter()
        this.against('sacos', { tall: false, walls: ['front', 'left', 'right'] }); this.against('wooden_bucket_01', { tall: false, front: 0 }); this.against('wooden_bucket_02', { tall: false, front: 0 }); this.against('wine_barrel_01', { tall: false, prefer: 0.9 }); const t = this.against('wooden_table_02', { tall: false }); this.on(t, 'metal_toolbox', -0.2, 0); this.on(t, 'vintage_oil_lamp', 0.3, 0, 0, 0.7); this.hang('tablero_herramientas', 1.0, { walls: ['right', 'front', 'left'] }); this.against('wooden_broom', { tall: false, front: 0, block: false }); this.hang('rusted_spade_01', 0.3, { s: 1.2 }); this.lights()
    },
    bodega()
    {
        for(let k = 0; k < 4; k++) this.against('cuba', { walls: ['back', 'left'], prefer: -0.9 + k * 0.45, tall: false, s: 0.95 }); this.centre('prensa', this.hx * 0.35, 0.4, 0.3); for(const p of [-1, -0.7, 0.8]) this.against('wine_barrel_01', { tall: false, prefer: p, walls: ['front', 'left', 'right'] }); const t = this.centre('wooden_table_02', -this.hx * 0.2, 0.8, 0, { pad: 0.4 }); this.on(t, 'brass_goblets', 0, 0); this.on(t, 'wine_bottles_01', 0.3, 0); this.on(t, 'CheeseBox_01', -0.3, 0); this.on(t, 'vintage_oil_lamp', 0, -0.2, 0, 0.6); this.ring(t, 'wooden_stool_01', 4, 0.8)
        this.against('estanteria_licores', { walls: ['front', 'left', 'right'] }); this.against('hand_truck', { tall: false, front: 0 }); this.against('wooden_bucket_02', { tall: false, front: 0 }); for(let k = 0; k < 2; k++) this.against('wooden_crate_01', { tall: false, prefer: k }); this.fromBeam('jamon', -1.2, 0.3, 0.2, 0.9); this.fromBeam('jamon', -0.9, 0.35, 0.2, 0.85); this.fromBeam('manojos', 0.6, -0.8, 0.2); this.lights()
    },
    herreria()
    {
        const f = this.against('fragua', { tall: false, walls: ['back', 'left'] }); if(f) { const p = this.h.world(f.x + Math.sin(f.ry) * 0.4, f.z + Math.cos(f.ry) * 0.4); this.h.fire = new THREE.Vector3(p.x, this.base + this.F + 1.1, p.z) } this.centre('yunque', 0, 0.1, 0.4); this.hang('tablero_herramientas', 1.0); this.hang('tablero_herramientas', 1.0, { walls: ['right', 'left', 'front'] }); const t = this.against('wooden_table_02', { tall: false }); this.on(t, 'bench_vice_01', -0.3, 0); this.against('old_drill_press', { tall: false }); this.against('wooden_bucket_02', { tall: false, front: 0 }); this.against('cesta_lena', { tall: false, front: 0, s: 1.3 }); this.against('metal_toolbox', { tall: false, front: 0 }); for(const p of [0.9, -0.8]) this.against('wine_barrel_01', { tall: false, prefer: p }); this.against('cuadra', { tall: false, front: 0 }); this.lights()
    },
    taller()
    {
        const t = this.against('WoodenTable_01', { tall: false }); this.on(t, 'hand_plane_no4', -0.3, 0, 0.3); this.on(t, 'bench_vice_01', 0, 0.1); this.hang('tablero_herramientas', 1.0); this.hang('tablero_herramientas', 1.0, { walls: ['left', 'right'] }); const u = this.against('gallinera_table', { tall: false }); this.on(u, 'wicker_basket_01'); this.against('old_drill_press', { tall: false }); this.against('barrel_stove', { tall: false }); this.tidy(this.against('wooden_bookshelf_worn'), [['paquetes', 0.5], ['pot_enamel_01', 0.8], ['metal_toolbox', 0.7]], 5, 3, 0.7); this.against('wooden_ladder', { tall: false, s: 1.2, front: 0 }); this.centre('Rockingchair_01', 0.2, 0.4, 0.6); this.centre('wooden_stool_01', -0.7, -0.4); for(let k = 0; k < 2; k++) this.against(k ? 'wooden_crate_02' : 'wooden_crate_01', { tall: false }); this.against('wooden_broom', { tall: false, front: 0, block: false }); this.lights()
    },
    molino()
    {
        const { F, l } = this, cyl = (r0, r1, hgt, y, name, seg = 28) => { const g = new THREE.CylinderGeometry(r0, r1, hgt, seg); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.85), 3)); const m = new THREE.Mesh(g, this.I.inside(name)); m.position.set(-0.45, y, -0.4); m.castShadow = m.receiveShadow = true; this.group.add(m); return m }
        cyl(0.74, 0.8, 0.62, F + 0.31, 'planks'); cyl(0.68, 0.68, 0.2, F + 0.73, 'stone'); const mill = cyl(0.64, 0.64, 0.2, F + 0.95, 'stone'), axle = cyl(0.09, 0.09, l.ceil - F - 1.05, (l.ceil + F + 1.05) / 2, 'log_side', 12); cyl(0.32, 0.12, 0.35, F + 1.45, 'planks', 8); this.h.spin = [mill, axle]
        this.taken.push({ x: -0.45, z: -0.4, w: 1.6, d: 1.6, hard: true }); this.solid(-0.45, -0.4, 1.35, 1.35, 0); for(const [x, z, n, s] of [[-1.55, 0.95, 'wine_barrel_01', 0.7], [-0.4, -1.95, 'sacos', 0.65], [-1.85, 0.1, 'wooden_bucket_01', 0.8]]) this.put(n, x, F, z, 0.4, s); this.put('wicker_basket_02', 0.25, F, 0.75, 0, 1); this.put('wooden_lantern_01', 0.5, l.ceil - 0.8, 0.9); this.h.lampOn[0] = 6
    },
    molinero() { const b = this.bed('cama_sencilla', { walls: ['left', 'back'], mesilla: null }); const { F } = this; this.put('painted_wooden_nightstand', -0.3, F, -1.35, 0, 0.85); this.put('quinque', -0.3, F + this.size('painted_wooden_nightstand').y * 0.85, -1.35, 0, 0.8); this.put('alfombra_oval', 0, F + 0.004, 0.1, 0, 0.5); this.put('wooden_lantern_01', 0, this.l.ceil - 0.9, 0); this.h.lampOn[1] = 6 },
    // ── dormir
    alcoba()
    {
        this.bed(this.pick('cama_nogal', 'cama_pino', 'cama_hierro', 'cama_hierro_azul')); this.against(this.pick('armario_nogal', 'armario_pino', 'armario_crema')); this.against('lavabo', { tall: false }); this.against('cuna', { tall: false }); const c = this.against('GothicCommode_01', { tall: false }); this.on(c, 'ceramic_vase_01', 0.3, 0, 0, 0.8); this.on(c, 'standing_picture_frame_01', -0.3, 0.05); this.on(c, 'quinque', 0, 0, 0, 0.9); this.hang('ornate_mirror_01', 1.05)
        this.against('treasure_chest', { tall: false }); this.centre('GreenChair_01', 0.3, 0.6, 0.6); this.against('biombo', { tall: false }); this.against('banera', { tall: false }); this.oval(-0.2, 0.2, 1.1); this.pictures(4); this.lights(); this.curtains()
    },
    alcoba_noble()
    {
        this.bed('cama_dosel', { walls: ['left', 'back', 'right'] }); this.against('armario_nogal'); this.against('banera', { tall: false }); this.against('biombo', { tall: false }); const c = this.against('ClassicConsole_01', { tall: false }); this.on(c, 'antique_ceramic_vase_01', 0.4, 0, 0, 0.8); this.on(c, 'quinque_verde', -0.4, 0); this.hang('ornate_mirror_01', 1.05); this.against('lavabo', { tall: false }); this.centre('ArmChair_01', 0.6, 0.8, 0.8); this.centre('Ottoman_01', 0.2, 1.5, 0.3, { s: 0.6 }); this.rug(-0.2, 0.2, 2.8, 2); this.pictures(5); this.lights(); this.curtains()
    },
    alcoba_ninos()
    {
        this.bed('cama_nina', { walls: ['left'], prefer: -0.6 }); this.bed('cama_sencilla', { walls: ['left', 'back'], prefer: 0.7 }); this.bed('cama_sencilla_roja', { walls: ['back', 'right', 'front'], prefer: 0.2 }); this.against('armario_crema'); const t = this.centre('small_wooden_table_01', 0.4, 0.5, 0, { pad: 0.3 }); this.on(t, 'chess_set', 0, 0, 0, 0.5); this.ring(t, 'painted_wooden_stool', 2, 0.55, 0.8); const c = this.against('treasure_chest', { tall: false }); this.on(c, 'horse_statue_01', 0, 0, 0.5, 1.2); this.against('lavabo', { tall: false }); const m = this.against('side_table_01', { tall: false }); this.on(m, 'dutch_ship_large_01', 0, 0, 0, 0.016); this.hang('repisa_libros', 1.35); this.hang('mapa_isla', 1.2); this.oval(0.2, 0.4, 1.2); this.pictures(3); this.lights(); this.curtains('cortina_cuadros')
    },
    buhardilla()
    {
        this.bed(this.pick('cama_pino', 'cama_hierro', 'cama_hierro_azul', 'cama_nogal'), { prefer: 0 }); this.first(['GothicCommode_01', 'painted_wooden_cabinet', 'treasure_chest'], { tall: false }); const c = this.against('treasure_chest', { tall: false }); this.on(c, 'throw_pillows_01', 0, 0, 0.4, 0.7); this.against('lavabo', { tall: false }); this.against('vintage_suitcase', { tall: false, front: 0 }); this.centre('Rockingchair_01', 0.2, 0, 0.8, { s: 0.95 }); this.against('cuna', { tall: false }); const s = this.against('side_table_01', { tall: false }); this.on(s, 'quinque_verde'); this.against('wooden_crate_01', { tall: false, front: 0 }); this.against('wicker_basket_01', { tall: false, front: 0 }); this.oval(0, 0, 1); this.pictures(3); this.lights(); this.curtains('cortina_encaje')
    },
    buhardilla_ninos()
    {
        this.bed('cama_sencilla', { prefer: 0.35, mesilla: null }); this.bed('cama_nina', { prefer: -0.35, mesilla: null }); this.bed('cama_sencilla_roja', { prefer: 0, mesilla: null }); const c = this.against('treasure_chest', { tall: false }); this.on(c, 'horse_statue_01', 0.1, 0, 0.5, 1.3); const d = this.against('painted_wooden_cabinet', { tall: false }); this.on(d, 'dutch_ship_large_01', 0, 0, 0, 0.02); const t = this.centre('small_wooden_table_01', 0.2, 0.1, 0, { s: 0.9 }); this.on(t, 'chess_set', 0, 0, 0, 0.45); this.ring(t, 'painted_wooden_stool', 2, 0.52, 0.8); this.against('lavabo', { tall: false }); this.against('vintage_suitcase', { tall: false, front: 0 }); this.against('wicker_basket_02', { tall: false, front: 0 }); this.oval(0, 0.1, 1); this.pictures(3); this.lights(); this.curtains('cortina_cuadros')
    },
    altillo()
    {
        this.bed('cama_sencilla', { prefer: 0 }); this.bed('cama_sencilla_roja', { prefer: 0.4, mesilla: null }); this.against('treasure_chest', { tall: false }); this.against('vintage_suitcase', { tall: false, front: 0 }); const t = this.against('side_table_01', { tall: false }); this.on(t, 'vintage_oil_lamp', 0, 0, 0, 0.6); this.against('wooden_crate_02', { tall: false }); this.against('wicker_basket_01', { tall: false, front: 0 }); this.fromBeam('manojos', 0.4, 0, 0.35, 0.8); this.centre('wooden_stool_01', 0.4, 0.3); this.oval(0, 0, 0.9); this.pictures(2); this.lights()
    },
    pajar()
    {
        this.bed('cama_sencilla', { prefer: 0, mesilla: null }); this.scatter(150); const { hx, F, l } = this; for(const [x, z, y] of [[-hx + 0.9, -1.1, 0], [-hx + 0.9, 0.2, 0], [-hx + 0.9, -0.5, 0.9], [-hx + 2.4, -1.2, 0], [-hx + 0.95, 1.4, 0]]) { const q = this.I.assets.props.getObjectByName('bale'); if(!q || (!y && !this.free({ x, z, w: 1.4, d: 1.1 }, 1))) continue; const g = new THREE.Group(); g.add(q.clone(true)); g.position.set(x, F + y, z); g.rotation.y = this.R(-0.1, 0.1); g.scale.setScalar(0.85); this.group.add(g); if(!y) { this.taken.push({ x, z, w: 1.4, d: 1.15, hard: true }); this.solid(x, z, 1.35, 1.05, 0) } }
        this.against('wooden_ladder', { tall: false, front: 0 }); this.against('wooden_crate_01', { tall: false }); const t = this.against('wooden_crate_02', { tall: false }); this.on(t, 'vintage_oil_lamp', 0, 0, 0, 0.6); this.against('sacos', { tall: false, s: 0.8 }); this.fromBeam('manojos', 0.5, 0, 0.3); this.lights()
    },
    habitaciones()
    {
        // tres camas de posada, separadas con biombos
        this.bed('cama_pino', { walls: ['left'], prefer: -0.7 }); this.against('biombo', { walls: ['left'], tall: false, prefer: 0, front: 0 }); this.bed('cama_hierro_azul', { walls: ['left', 'back'], prefer: 0.75 }); this.bed('cama_nogal', { walls: ['back', 'front', 'right'], prefer: 0.1 }); this.bed('cama_sencilla', { walls: ['front', 'right'], prefer: 0.6 }); this.against('banera', { tall: false }); this.against('armario_pino'); this.against('lavabo', { tall: false }); this.against('lavabo', { tall: false, prefer: 0.8 }); this.against('vintage_suitcase', { tall: false, front: 0 }); this.against('sombrerero', { tall: false, front: 0 }); this.rug(0, 0.4, 3.2, 2); this.pictures(5); this.lights(); this.curtains()
    },
    despacho()
    {
        this.bed('cama_sencilla_roja', { prefer: 0, mesilla: null }); const d = this.against('escritorio_persiana', { tall: false }); if(d) this.on(d, 'painted_wooden_chair_02', 0, 0.72, Math.PI, 0.78, this.F); this.against('vintage_wooden_drawer_01', { tall: false }); this.against('treasure_chest', { tall: false }); for(let k = 0; k < 3; k++) { const b = this.against('paquetes', { tall: false, front: 0, prefer: k - 1 }); this.on(b, 'paquetes', 0, 0, 0.3, 0.8) } this.against('lavabo', { tall: false }); this.oval(0, 0, 1); this.hang('mapa_isla', 0.9); this.pictures(2); this.lights(); this.curtains('cortina_encaje')
    },
    // ── adobes del desierto
    adobe()
    {
        const fire = this.fireplace(['left', 'back']); this.on(fire, 'ceramic_vase_01', -0.4, 0.03, 0, 0.8); this.on(fire, 'wooden_candlestick', 0.3, 0); const t = this.centre('small_wooden_table_01', 0, 0.3, 0, { pad: 0.4 }); this.laid(t, 1); this.ring(t, 'wooden_stool_01', 3, 0.62); this.against('cocina_hierro', { tall: false }); this.against('alacena_azul', { walls: ['back', 'left', 'right'] }); this.fromBeam('manojos', 0, -0.6, 0.12); this.hang('repisa_tarros', 1.4); this.hang('bull_head', 1.45); this.rug(0, 0.3, 2.2, 1.5, 0.05); if(this.h.levels.length < 2) this.bed('cama_sencilla', { walls: ['right', 'back', 'left'], mesilla: null })
        for(const n of ['ceramic_vase_03', 'antique_ceramic_vase_01']) this.against(n, { tall: false, front: 0, s: 1.3, block: false }); this.against('wicker_basket_01', { tall: false, front: 0 }); this.against('spinning_wheel_01', { tall: false }); this.hang('perchero', 1.1); this.lights()
    },
    adobe_alcoba() { this.bed('cama_hierro', { walls: ['left', 'back', 'front'] }); this.bed('cama_sencilla_roja', { walls: ['left', 'back', 'front'], mesilla: null }); this.against('treasure_chest', { tall: false }); this.against('lavabo', { tall: false }); this.rug(-0.3, 0.2, 1.9, 1.3); this.lights() },
    // ── caseta de pescadores
    caseta() { this.bed('cama_sencilla', { walls: ['left', 'back'], mesilla: null }); const s = this.against('wooden_crate_01', { tall: false, front: 0 }); this.on(s, 'vintage_oil_lamp', 0, 0, 0, 0.6); this.on(s, 'fishermans_hat', 0.2, 0.05); this.against('barrel_stove', { tall: false, front: 0, s: 0.8 }); this.against('wooden_stool_01', { tall: false, front: 0 }); this.against('wine_barrel_01', { tall: false, s: 0.65, front: 0 }); this.hang('lifebuoy', 1.2, { s: 0.7 }); this.hang('repisa_tarros', 1.3); this.hang('estampa_barco', 1.35, { s: 0.8 }); this.against('rubber_boots', { tall: false, front: 0, block: false }); this.h.lampOn[0] = 5; this.put('wooden_lantern_01', 0.2, this.l.ceil - 0.62, 0, 0, 0.9) },
    lenador() { const f = this.fireplace(['right', 'back']); this.on(f, 'mantel_clock_01', 0, 0.03); this.bed('cama_sencilla', { walls: ['back', 'left'], prefer: -0.8 }); const t = this.centre('wooden_table_02', -0.2, 0.3, 0.1, { pad: 0.4 }); this.chairs(t, 'folding_wooden_stool', 2); this.laid(t, 1); this.hang('wooden_axe', 1.2); this.hang('bull_head', 1.5); this.hang('tablero_herramientas', 1.0); this.against('cesta_lena', { tall: false, front: 0, s: 1.2 }); this.against('alacena_roble'); this.against('treasure_chest', { tall: false }); this.hang('perchero', 1.1); this.oval(0.3, 0.2, 0.9); this.lights(); this.curtains('cortina_cuadros') },
    monte() { this.fireplace(['right', 'back']); this.bed('cama_sencilla', { walls: ['left', 'back'], prefer: -0.6, mesilla: null }); this.bed('cama_sencilla_roja', { walls: ['back', 'left'], mesilla: null }); const t = this.centre('small_wooden_table_01', 0.3, 0.2, 0, { pad: 0.3 }); this.ring(t, 'wooden_stool_01', 3, 0.58); this.on(t, 'vintage_oil_lamp', 0, 0, 0, 0.6); this.on(t, 'seadogs_compass', 0.18, 0.1); this.against('barrel_stove', { tall: false, front: 0, s: 0.85 }); this.against('cesta_lena', { tall: false, front: 0 }); this.hang('mapa_isla', 0.9, { s: 0.8 }); this.hang('repisa_tarros', 1.25); this.hang('perchero', 1.0); this.lights() },
    ermita()
    {
        // altar al fondo, bancos a los lados del pasillo y velas
        const a = this.against('ClassicConsole_01', { walls: ['back'], tall: false, gap: 0.35 }); this.on(a, 'brass_candleholders', -0.5, 0, 0, 0.8); this.on(a, 'brass_candleholders', 0.5, 0, 0, 0.8); this.on(a, 'brass_goblets', 0, 0.02, 0, 0.7); this.on(a, 'brass_vase_01', -0.68, 0, 0, 0.55); this.on(a, 'brass_vase_01', 0.68, 0, 0, 0.55); this.hang('fancy_picture_frame_02', 1.7, { walls: ['back'], s: 1.2 })
        for(let r = 0; r < 4; r++) for(const e of [-1, 1]) { const x = e * 1.18, z = -1.2 + r * 0.95; if(!this.free({ x, z, w: 1.3, d: 0.5 })) continue; const s = Math.min(1, 1.3 / this.size('painted_wooden_bench').x); this.put('painted_wooden_bench', x, this.F, z, Math.PI, s); this.solid(x, z, 1.25, 0.4, 0); this.taken.push({ x, z, w: 1.3, d: 0.5, hard: true }) }
        this.rug(0, 0.2, 0.95, 5.6, 0, 'terciopelo', '#7a2a2c'); for(const e of [-1, 1]) { this.hang('aplique', 1.7, { walls: [e < 0 ? 'left' : 'right'], prefer: 0 }); this.hang('retrato_oval', 1.6, { walls: [e < 0 ? 'left' : 'right'], prefer: 0.9 * e }) } this.put('Chandelier_02', 0, this.l.ceil - this.size('Chandelier_02').y - 0.1, 0.2); this.h.lampOn[0] = 11
    },
    torre()
    {
        const f = this.fireplace(['left', 'back']); this.mantel(f); this.hang('bull_head', 2.4, { walls: ['left', 'back'], s: 1.3 }); const t = this.centre('dining_table', 0, 0.3, 0, { pad: 0.6, s: 1.05 }); this.chairs(t, 'dining_chair_02', 6); this.on(t, 'brass_candleholders', 0, 0); this.on(t, 'brass_goblets', 0.5, 0.1); this.on(t, 'wine_bottles_01', -0.5, 0.1); this.rug(0, 0.3, 3.8, 2.6); this.against('GothicCabinet_01'); this.against('GothicCommode_01', { tall: false }); this.against('chinese_screen_panels', { tall: false }); for(const p of [-0.8, 0.8]) this.against('treasure_chest', { tall: false, prefer: p }); this.against('estanteria_libros'); this.against('estanteria_libros', { prefer: 0.8 }); for(let k = 0; k < 4; k++) this.hang('aplique', 1.8, { prefer: k * 0.5 - 0.8, walls: [['left', 'back', 'right', 'front'][k]] }); this.hang('mapa_isla', 1.5); this.pictures(3); const s = this.size('lantern_chandelier_01'); this.put('lantern_chandelier_01', 0, this.l.ceil - s.y * 1.3 - 0.1, 0.3, 0, 1.3); this.h.lampOn[0] = 14
    },
    torre_alcoba() { this.bed('cama_dosel', { walls: ['back', 'left'] }); const f = this.fireplace(['left', 'back', 'front']); this.mantel(f); this.against('armario_nogal'); this.against('banera', { tall: false }); this.against('biombo', { tall: false }); this.against('escritorio_persiana', { tall: false }); this.against('GothicCommode_01', { tall: false }); this.centre('ArmChair_01', -0.5, 0.6, 0.6); this.centre('Ottoman_01', 0.2, 1.2, 0.3, { s: 0.7 }); this.rug(-0.4, 0.4, 3.4, 2.4); this.hang('ornate_mirror_01', 1.1); this.pictures(5); for(let k = 0; k < 3; k++) this.hang('aplique', 1.7, { prefer: k * 0.6 - 0.6 }); this.put('Chandelier_02', 0, this.l.ceil - this.size('Chandelier_02').y * 1.3, 0, 0, 1.3); this.curtains('cortina_roja'); this.h.lampOn[1] = 14 },
}
// paja suelta por el suelo
Estancia.prototype.scatter = function(n = 110)
{
    const g = new THREE.BoxGeometry(0.2, 0.006, 0.012), c = new Float32Array(g.attributes.position.count * 3).fill(0.95); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.InstancedMesh(g, this.I.inside('farm', 1, '#e8c878'), n * 3), e = new THREE.Euler(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), s = new THREE.Vector3(1, 1, 1)
    for(let i = 0; i < n * 3; i++) m.setMatrixAt(i, M.compose(new THREE.Vector3(this.R(-this.hx, this.hx * 0.6), this.F + 0.006 + this.rand() * 0.015, this.R(-this.hz, this.hz * 0.5)), q.setFromEuler(e.set(this.R(-0.15, 0.15), this.R(0, 3.14), this.R(-0.1, 0.1))), s)); m.computeBoundingSphere(); m.receiveShadow = true; this.group.add(m)
}
