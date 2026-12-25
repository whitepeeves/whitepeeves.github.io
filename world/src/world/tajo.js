// El tajo: un trozo de camino en obras, con todo lo que se ha hecho hasta ahora a la vista. La caja cavada (con sus paredes de tierra y el caballón
// de lo sacado), la base suelta y luego apisonada, los bordillos, el mortero fresco y las piedras, puestas de una en una. Las faenas, en calzada.js.
import * as THREE from 'three/webgpu'
import { texture, uv, attribute, positionWorld, color, mix, smoothstep, float, sin } from 'three/tsl'
import { tex } from './materials.js'
import { Mason, stuff } from './mason.js'
import { loadModel } from './glb.js'
import { mulberry32 } from './shapes.js'
import { FAENAS, ALTO, punto } from './calzada.js'
import { cinta, firme, suelto } from './firme.js'

export const BORDE = 0.2 // lo que sobresale la caja por cada lado: ahí van los bordillos
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, suave = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v) }
const ruido = (x, z) => Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(x * 7.3 - z * 5.9 + 1.3) * 0.3 + Math.sin(x * 17.1 + z * 13.7) * 0.2

let piezas = null
export const cargaPiedras = async () => { if(piezas) return piezas; const g = await loadModel('obra'), out = {}; g.scene.traverse(o => { if(o.isMesh) out[o.name] = o.geometry }); return piezas = out }

export const pieza = (n) => piezas?.[n]

let fresco = null
export function mortero(noise)
{
    if(fresco) return fresco; const p = positionWorld.xz, m = new THREE.MeshStandardNodeMaterial(), a = texture(noise, p.mul(0.23)).r, b = texture(noise, p.mul(1.9)).r, grit = texture(tex('m/sand_a.webp', true), uv().mul(1.3)).r
    // húmedo a corros, con las marcas de la azada
    const wet = smoothstep(0.3, 0.75, a.mul(0.6).add(b.mul(0.4))), ridge = sin(uv().y.mul(38).add(a.mul(9))).mul(0.5).add(0.5)
    m.colorNode = mix(color('#98928a'), color('#7b7771'), wet).mul(grit.mul(0.55).add(0.62)).mul(ridge.mul(0.16).add(0.86)); m.roughnessNode = mix(float(0.95), float(0.42), wet); m.normalMap = tex('m/sand_n.webp'); m.normalScale.set(1.6, 1.6); m.userData.snow = 'camino'; return fresco = m
}
let losa = null // la piedra suelta: la misma del bordillo, con el tono de cada una
const piedra = () => losa ??= (() => { const m = stuff('ob_granito').clone(); m.vertexColors = false; m.map = stuff('ob_granito').map; m.normalMap = stuff('ob_granito').normalMap; m.roughnessMap = stuff('ob_granito').roughnessMap; m.userData.snow = 'camino'; return m })()

export class Tajo
{
    // l: el trozo · to: a qué firme va · de: el que tenía
    constructor(parent, l, to, de, suelo, holes, noise, curb)
    {
        Object.assign(this, { l, to, de, suelo, holes, noise }); this.group = new THREE.Group(); parent.add(this.group); this.W = l.r.ancho + BORDE; this.F = FAENAS[to]; this.layers = new Map(); this.L = l.b - l.a; this.hondo = -this.F[0].y; this.f = -1; this.key = ''
        const n = holes.length; this.vanos = []; for(let i = 0; i < n;) { if(holes[i]) { i++; continue } let e = i; while(e < n && !holes[e]) e++; this.vanos.push([l.a + i * this.L / n, l.a + e * this.L / n]); i = e }
        this.curb = curb; if(to > 1) this.cuerda()
        // la tierra sobre la que se trabaja, muestreada una vez cada 25 cm
        const cu = this.cu = Math.ceil(this.L / 0.25), cv = this.cv = Math.ceil(this.W * 2.6 / 0.25), H = this.H = new Float32Array((cu + 1) * (cv + 1)), P = {}; for(let i = 0; i <= cu; i++) { punto(l.r, l.a + this.L * i / cu, P); for(let j = 0; j <= cv; j++) { const v = (j / cv - 0.5) * this.W * 2.6; H[i * (cv + 1) + j] = suelo(P.x - P.tz * v, P.z + P.tx * v) } }
    }
    alto(s, v) { const { cu, cv, H } = this, x = clamp((s - this.l.a) / this.L * cu, 0, cu - 1e-3), y = clamp((v / (this.W * 2.6) + 0.5) * cv, 0, cv - 1e-3), i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, k = i * (cv + 1) + j; return (H[k] * (1 - w) + H[k + 1] * w) * (1 - u) + (H[k + cv + 1] * (1 - w) + H[k + cv + 2] * w) * u }
    en(s, v, y, out) { const P = this.P ??= {}; punto(this.l.r, s, P); out[0] = P.x - P.tz * v; out[1] = this.alto(s, v) + y; out[2] = P.z + P.tx * v; return out }
    // una malla por filas: fila(s) da la lista de [v, y, tono]; muros verticales en los extremos si se piden
    malla(a, b, du, fila, mat, uvScale = 1)
    {
        const nu = Math.max(1, Math.ceil((b - a) / du)), pos = [], at = [], col = [], idx = [], q = [0, 0, 0]; let m = 0
        for(let i = 0; i <= nu; i++) { const s = a + (b - a) * i / nu, row = fila(s, i === 0, i === nu); m = row.length; let arc = 0; row.forEach(([v, y, c = 1], j) => { if(j) arc += Math.hypot(v - row[j - 1][0], y - row[j - 1][1]); this.en(s, v, y, q); pos.push(...q); at.push(arc * uvScale, s * uvScale); col.push(c, c, c) }); if(i) for(let j = 0; j < m - 1; j++) { const k = i * m + j, o = k - m; idx.push(o, o + 1, k, k, o + 1, k + 1) } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return this.pieza(g, mat)
    }
    pieza(g, mat) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = false; m.userData.managed = true; m.userData.noShelter = true; return m }
    pon(name, list) { for(const m of this.layers.get(name) ?? []) { m.removeFromParent(); if(m.isInstancedMesh) m.dispose(); else m.geometry.dispose() } this.layers.set(name, list); for(const m of list) this.group.add(m) }

    // ── la caja: paredes con su borde desmoronado, y el frente en rampa por donde se va cavando
    caja([x0, x1], frente, dir)
    {
        const { W, hondo } = this, out = [], s0 = this.l.a
        for(const [p, q] of this.vanos)
        {
            const a = Math.max(p, x0), b = Math.min(q, x1); if(b - a < 0.05) continue
            const ramp = (s) => frente === null ? 1 : suave(0, 0.75, dir > 0 ? frente - s : s - frente), row = (k) => (s) =>
            {
                const h = hondo * k(s), n = (o) => ruido(s * 1.3 + o, s0 + o * 3), e = W + n(1) * 0.035, d = W + n(5) * 0.035, half = []; const lado = (w, g, o) => [[w + 0.17, -0.02, 0.8], [w + 0.1 + g * 0.03, 0.018 + Math.max(0, g) * 0.03, 0.78], [w + 0.02, 0.012 + n(o) * 0.012, 0.72], [w - 0.012, -h * 0.35 - 0.004, 0.62], [w - 0.035 + g * 0.02, -h * 0.75, 0.5], [w - 0.09, -h + 0.012, 0.42]]
                for(const [v, y, c] of lado(e, n(2), 3)) half.push([-v, y, c]); for(let i = 1; i < 8; i++) { const v = -W + 0.1 + (2 * W - 0.2) * i / 8; half.push([v, -h + ruido(s * 2, v * 4) * 0.016 * k(s), 0.44 + ruido(s, v * 3) * 0.05]) } for(const [v, y, c] of lado(d, n(7), 8).reverse()) half.push([v, y, c]); return half
            }
            // muro vertical donde empieza el hueco, o donde se acaba al terminar de cavar
            const rows = row(ramp), m = this.malla(a, b, 0.17, rows, stuff('soil'), 0.9); out.push(m)
            for(const s of [a, b]) { if(frente !== null && Math.abs(s - frente) < 0.3) continue; const h = hondo * ramp(s), g = this.pared(s, h, s === a ? 1 : -1); out.push(g) }
        }
        return out
    }
    pared(s, h, dir) { const n = 12, pos = [], at = [], col = [], idx = [], q = [0, 0, 0]; for(let i = 0; i <= n; i++) { const v = (i / n * 2 - 1) * (this.W + 0.02); for(const [y, c, o] of [[0.012, 0.7, -0.02], [-h * 0.6, 0.55, 0.004 + ruido(v * 5, s) * 0.01], [-h, 0.42, 0.04]]) { this.en(clamp(s + o * dir, 0, this.l.r.largo), v, y, q); pos.push(...q); at.push(v, y); col.push(c, c, c) } if(i) for(let j = 0; j < 2; j++) { const k = i * 3 + j, o = k - 3; dir > 0 ? idx.push(o, k, o + 1, k, k + 1, o + 1) : idx.push(o, o + 1, k, k, o + 1, k + 1) } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return this.pieza(g, stuff('soil')) }
    // el caballón de tierra sacada, a un lado; k: cuánta queda
    monton([x0, x1], k)
    {
        const out = []; for(const [p, q] of this.vanos)
        {
            const a = Math.max(p, x0), b = Math.min(q, x1); if(b - a < 0.4) continue
            out.push(this.malla(a, b, 0.16, (s) => { const end = suave(0, 0.7, s - a) * suave(0, 0.7, b - s), h = this.hondo * 1.3 * k * end * (0.8 + ruido(s * 0.55, 3) * 0.3 + Math.abs(Math.sin(s * 2.3 + Math.sin(s * 0.9) * 2)) * 0.28), c = this.W + 0.8 + ruido(s * 0.6, 9) * 0.1; return Array.from({ length: 13 }, (_, i) => { const e = i / 12 * 2 - 1, w = 0.6 * (0.75 + 0.25 * k); return [c + e * w, Math.max(-0.03, h * Math.pow(Math.max(0, 1 - e * e), 1.15) + (i && i < 12 ? (ruido(s * 3.7 + i, e * 9 + s) * 0.045 + Math.max(0, Math.sin(s * 9.3 + i * 2.1) * Math.sin(i * 3.7 + s * 5)) * 0.06 * k) * end : -0.03)), 0.92 + ruido(s * 5, e * 7) * 0.2] }) }, stuff('soil'), 0.8))
            for(const m of out) m.castShadow = true
        }
        // terrones sueltos al pie
        const R = mulberry32(this.l.i + 90), K = new Mason(3), g = new THREE.Group(), o = this.en((x0 + x1) / 2, 0, 0, []); let n = 0; for(let i = 0; i < 70; i++) { const s = this.l.a + R() * this.L, v = this.W + 0.12 + R() * 1.55, z = 0.03 + R() * R() * 0.11; if(s < x0 + 0.2 || s > x1 - 0.2 || !this.vanos.some(([a, b]) => s > a && s < b) || R() > 0.35 + k * 0.65) continue; const e = (v - this.W - 0.8) / 0.6, q = this.en(s, v, Math.max(0, this.hondo * 1.1 * k * (1 - e * e)), []); K.stone(stuff('soil'), z * 1.3, z, z * 1.1, q[0] - o[0], q[1] - o[1], q[2] - o[2], { shade: 0.7 + R() * 0.35 }); n++ }
        if(n) for(const m of K.build(g, { distance: 0 })) { m.position.set(...o); m.userData.managed = true; m.userData.noShelter = true; out.push(m) }
        return out
    }
    // una capa de un lado a otro; y(s, v): altura sobre el terreno
    capa([x0, x1], y, mat, { wide = this.l.r.ancho + 0.17, du = 0.12, nv = 22, frente = null, dir = 1, bajo = 0, tone = 1 } = {})
    {
        const out = []; for(const [p, q] of this.vanos)
        {
            const a = Math.max(p, x0), b = Math.min(q, x1); if(b - a < 0.04) continue
            out.push(this.malla(a, b, du, (s) => { const k = frente === null ? 1 : suave(-0.02, 0.4 + ruido(s, 2) * 0.1, dir > 0 ? frente - s : s - frente); return Array.from({ length: nv + 1 }, (_, i) => { const v = (i / nv * 2 - 1) * wide; return [v, bajo + (y(s, v) - bajo) * k - (k < 0.02 ? 0.03 : 0), tone] }) }, mat))
        }
        return out
    }

    // ── piedras sueltas, cada una con su sitio
    siembra(tipo)
    {
        const { l } = this, R = mulberry32(l.r.k * 977 + l.i * 31 + 7), w = l.r.ancho - 0.012, list = [], add = (s, v, sx, sz, sy, yaw, k) => { if(!this.vanos.some(([a, b]) => s > a + 0.02 && s < b - 0.02)) return; list.push({ s, v, sx, sy, sz, yaw, k, rx: (R() - 0.5) * 0.05, rz: (R() - 0.5) * 0.05, dy: (R() - 0.5) * 0.008, c: 1.35 + R() * 0.7, h: R() }) }
        if(tipo === 'adoquin')
        {
            const rows = Math.round(this.L / 0.139), dz = this.L / rows; for(let j = 0; j < rows; j++)
            {
                // hiladas a rompejuntas, con piedras de largo desigual que cierran justo contra el bordillo
                const cut = []; let u = 0; while(u < 2 * w - 0.03) { const q = (u === 0 && j % 2 ? 0.1 : 0.165) + R() * 0.055; cut.push(q); u += q } const k = 2 * w / u; let v = -w; for(const q of cut) { const a = q * k; add(l.a + (j + 0.5) * dz + (R() - 0.5) * 0.006, v + a / 2, (a - 0.011) / 0.2, (dz - 0.01) / 0.132, 0.96 + R() * 0.08, (R() - 0.5) * 0.035 + (R() < 0.5 ? Math.PI : 0), Math.floor(R() * 8)); v += a }
            }
        }
        else { const g = tipo === 'canto' ? 0.152 : 0.118, rows = Math.round(this.L / (g * 0.88)); for(let j = 0; j < rows; j++) for(let v = -w + g * (j % 2 ? 0.5 : 1) - g * 0.45; v < w; v += g * (0.94 + R() * 0.12)) { const z = 0.94 + R() * 0.2; add(l.a + (j + 0.5) * this.L / rows + (R() - 0.5) * 0.02, v, z, z, 0.9 + R() * 0.2, R() * 6.28, Math.floor(R() * (tipo === 'canto' ? 8 : 6))) } }
        return list
    }
    piedras(tipo, y, tonos)
    {
        const name = { adoquin: 'adoquin', canto: 'canto', ripio: 'ripio' }[tipo], list = this.siembra(tipo), kinds = Array.from({ length: tipo === 'ripio' ? 6 : 8 }, () => []); for(const q of list) kinds[q.k].push(q)
        const T = tonos.map(t => new THREE.Color(t)), C = new THREE.Color(), O = new THREE.Object3D(), P = {}; O.rotation.order = 'YXZ'
        const meshes = kinds.map((l, k) => { const m = new THREE.InstancedMesh(piezas[name + k], piedra(), Math.max(1, l.length)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.managed = true; m.userData.noShelter = true; l.forEach((q, i) => { C.copy(T[Math.floor(q.h * T.length)]).multiplyScalar(q.c); m.setColorAt(i, C) }); return m })
        const sit = (q, drop) => { punto(this.l.r, q.s, P); const e = q.v / this.l.r.ancho; O.position.set(P.x - P.tz * q.v, this.alto(q.s, q.v) + y + 0.038 * (1 - e * e) + q.dy + drop, P.z + P.tx * q.v); O.rotation.set(q.rx * (1 + drop * 8) - Math.atan2(this.alto(Math.min(this.l.b, q.s + 0.2), q.v) - this.alto(Math.max(this.l.a, q.s - 0.2), q.v), 0.4), Math.atan2(P.tx, P.tz) + q.yaw, q.rz); O.scale.set(q.sx, q.sy, q.sz); O.updateMatrix(); return O.matrix }
        const orden = (dir) => { for(const l of kinds) l.sort((a, b) => (a.s - b.s) * dir || a.v - b.v); this.sentido = dir }
        return { meshes, muestra: (p, dir, blanda = true) =>
        {
            // p: metros puestos. Las últimas aún están altas: se asientan con el mazo cuando la obra ha avanzado un poco
            if(this.sentido !== dir || this.tipo !== tipo) { orden(dir); this.tipo = tipo; kinds.forEach((l, k) => l.forEach((q, i) => { meshes[k].setMatrixAt(i, sit(q, 0)); C.copy(T[Math.floor(q.h * T.length)]).multiplyScalar(q.c); meshes[k].setColorAt(i, C) })) }
            const { ancho } = this.l.r; kinds.forEach((l, k) => { let n = 0; for(const q of l) { const u = (dir > 0 ? q.s - this.l.a : this.l.b - q.s) + (q.v / ancho * 0.5 + 0.5) * 0.139, left = p - u; if(left < 0) break; n++; if(blanda && left < 1.8) meshes[k].setMatrixAt(n - 1, sit(q, left < 0.05 ? 0.05 : left < 0.45 ? 0.017 : 0)) } meshes[k].count = n; meshes[k].visible = n > 0; meshes[k].instanceMatrix.needsUpdate = true; if(meshes[k].instanceColor) meshes[k].instanceColor.needsUpdate = true })
        } }
    }
    // dos cuerdas tensas entre estacas, a la altura que tendrá el bordillo
    cuerda()
    {
        const k = new Mason(5 + this.l.i), g = new THREE.Group(), P = {}, w = this.W + 0.13, n = Math.max(1, Math.round(this.L / 2.6)), at = (i, e, y) => { punto(this.l.r, this.l.a + this.L * i / n, P); const x = P.x - P.tz * e * w, z = P.z + P.tx * e * w; return [x, this.suelo(x, z) + y, z] }
        const o = at(0, 0, 0); g.position.set(...o); const rel = (q) => q.map((v, i) => v - o[i])
        for(const e of [-1, 1]) for(let i = 0; i <= n; i++) { if(this.holes[Math.min(this.holes.length - 1, Math.floor(i / n * this.holes.length))]) continue; const a = rel(at(i, e, -0.1)), b = rel(at(i, e, 0.3)); k.log(stuff('drift'), a, [b[0] + 0.02, b[1], b[2] + 0.01], 0.019, { sides: 6 }); if(i < n) k.log(stuff('canvas'), rel(at(i, e, 0.2)), rel(at(i + 1, e, 0.2)), 0.0035, { sides: 4, taper: 1, shade: 1.3 }) }
        k.build(g, { distance: 0 }); g.traverse(m => { if(m.isMesh) { m.userData.managed = true; m.userData.noShelter = true } }); this.group.add(g); this.hilos = g
    }

    // ── todo a la vez: faena f, hecha hasta el metro p, avanzando hacia dir
    pinta(f, p, dir)
    {
        const { l, F, to } = this, L = this.L, id = F[f].id, ancho = l.r.ancho, whole = [l.a, l.b], hecho = dir > 0 ? [l.a, l.a + p] : [l.b - p, l.b], falta = dir > 0 ? [l.a + p, l.b] : [l.a, l.b - p], frente = dir > 0 ? l.a + p : l.b - p, has = (n) => F.findIndex(q => q.id === n), crown = (v) => 0.03 * (1 - (v / ancho) ** 2)
        const nuevo = this.f !== f; this.f = f; const did = (n) => { const i = has(n); return i >= 0 && f > i }, now = (n) => id === n, once = (name, fn) => { if(nuevo || !this.layers.has(name)) this.pon(name, fn()) }
        // la caja y lo que queda del camino viejo por delante
        if(now('cavar')) { this.pon('caja', p > 0.02 ? this.caja(hecho, frente, dir) : []); this.pon('tierra', p > 0.5 ? this.monton(hecho, 1) : []); this.pon('viejo', this.de && L - p > 0.1 ? this.vanos.filter(([a, b]) => Math.min(b, falta[1]) - Math.max(a, falta[0]) > 0.06).map(([a, b]) => this.pieza(cinta(l.r, Math.max(a, falta[0]), Math.min(b, falta[1]), this.suelo, ALTO[this.de]), firme(this.de, false))) : []) }
        else { once('caja', () => this.caja(whole, null, 1)); once('viejo', () => []); once('tierra', () => this.monton(whole, 1 - 0.75 * f / F.length)) }
        // base de grava: suelta mientras se echa, prieta donde ha pasado el pisón
        const base = suelto('ob_macadan', { scale: 0.62, tint: '#fff0d8', gain: 1.75 }), prieta = suelto('ob_macadan', { scale: 0.75, tint: '#f0dcb8', gain: 1.45 })
        if(has('base') >= 0)
        {
            const B = F[has('base')].y, C = F[has('pison')].y, loose = (s, v) => B - 0.02 + ruido(s * 4.3, v * 5.1) * 0.022 + crown(v) * 0.5, flat = (s, v) => C + crown(v) * 0.6 + ruido(s * 2.1, v * 2.3) * 0.004
            if(now('base')) this.pon('base', this.capa(hecho, loose, base, { frente, dir, bajo: -this.hondo })); else if(now('pison')) { this.pon('base', this.capa(falta, loose, base)); this.pon('prieta', this.capa(hecho, flat, prieta)) } else if(f > has('pison')) { once('base', () => []); once('prieta', () => this.capa(whole, flat, prieta)) }
        }
        if(has('ripio') >= 0)
        {
            if(did('ripio') || now('ripio')) { if(!this.rip) { this.rip = this.piedras('ripio', F[1].y - 0.035, ['#d8cbb2', '#c2b8a6', '#b3a68e']); for(const m of this.rip.meshes) this.group.add(m) } if(now('ripio')) this.rip.muestra(p, dir); else if(nuevo) this.rip.muestra(99, dir, false) }
            const under = (s, v) => F[1].y - 0.05 + ruido(s * 6, v * 6) * 0.02; if(now('ripio')) this.pon('base', this.capa(hecho, under, base, { frente, dir, bajo: -this.hondo })); else if(f > 1) once('base', () => this.capa(whole, under, base))
            const fine = (s, v) => 0.045 + ruido(s * 4.3, v * 5.1) * 0.016 + crown(v); if(now('recebo')) this.pon('recebo', this.capa(hecho, fine, base, { frente, dir, bajo: F[1].y - 0.03, wide: ancho })); if(now('pison')) { this.pon('recebo', this.capa(falta, fine, base, { wide: ancho })); this.rib(hecho) }
        }
        if(has('arena') >= 0) { const y = (s, v) => F[has('arena')].y + crown(v) * 0.8 + Math.sin(v * 46 + ruido(s, v) * 1.5) * 0.006, arena = suelto('sand', { scale: 0.7, tint: '#e6d2a8' }); if(now('arena')) this.pon('cama', this.capa(hecho, y, arena, { frente, dir, bajo: F[2].y })); else if(f > has('arena')) once('cama', () => this.capa(whole, y, arena)) }
        if(has('mortero') >= 0) { const y = (s, v) => F[has('mortero')].y + crown(v) * 0.8 + Math.sin(s * 38 + ruido(s, v * 2) * 2) * 0.007 + ruido(s * 3, v * 4) * 0.008, mix_ = mortero(this.noise); if(now('mortero')) this.pon('cama', this.capa(hecho, y, mix_, { frente, dir, bajo: F[2].y, wide: ancho, du: 0.05, nv: 30 })); else if(f > has('mortero')) once('cama', () => this.capa(whole, y, mix_, { wide: ancho, du: 0.05, nv: 30 })) }
        // bordillos, uno detrás de otro
        if(has('bordillo') >= 0 && f >= has('bordillo'))
        {
            if(!this.bord) { this.bord = []; for(const [a, b] of this.vanos) this.curb(l, a, b, this.bord, 0, this.group); this.bord.forEach(m => { m.userData.todo = m.count; m.userData.base = m.instanceMatrix.array.slice() }) }
            if(now('bordillo')) for(const m of this.bord) { const A = m.instanceMatrix.array, B = m.userData.base, n = m.userData.todo; let k = 0; for(let i = 0; i < n; i++) { const x = B[i * 16 + 12], z = B[i * 16 + 14], q = punto(l.r, frente, this.Q ??= {}); if(((x - q.x) * q.tx + (z - q.z) * q.tz) * dir < -0.2) { for(let j = 0; j < 16; j++) A[k * 16 + j] = B[i * 16 + j]; k++ } } m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true } else if(nuevo) for(const m of this.bord) { m.instanceMatrix.array.set(m.userData.base); m.count = m.userData.todo; m.visible = true; m.instanceMatrix.needsUpdate = true }
        }
        // las piedras
        const top = to === 3 ? 'adoquin' : 'cantos'; if(has(top) >= 0 && f >= has(top))
        {
            this.pav ??= (() => { const q = to === 3 ? this.piedras('adoquin', -0.03, ['#d6d0c8', '#bfc0c2', '#d2c4b4', '#adb0b5', '#c8c2ba']) : this.piedras('canto', -0.028, ['#d0cac0', '#b6b2ac', '#a5a5a6', '#c8b8a4', '#959699']); for(const m of q.meshes) this.group.add(m); return q })()
            if(now(top)) this.pav.muestra(p, dir); else { if(nuevo) this.pav.muestra(99, dir, false); this.rib(hecho) }
        }
        if(this.hilos) this.hilos.visible = f < F.length - 1
    }
    // el firme acabado, con sus juntas llenas, por donde ya se ha pasado
    rib([x0, x1]) { this.pon('firme', this.vanos.filter(([a, b]) => Math.min(b, x1) - Math.max(a, x0) > 0.06).map(([a, b]) => this.pieza(cinta(this.l.r, Math.max(a, x0), Math.min(b, x1), this.suelo, ALTO[this.to]), firme(this.to, false)))) }
    // por dónde se recorta el terreno
    huecos(f, p, dir)
    {
        const { l } = this, [x0, x1] = f ? [l.a, l.b] : dir > 0 ? [l.a, l.a + p - 0.06] : [l.b - p + 0.06, l.b], out = [], A = {}, B = {}
        for(const [u, w] of this.vanos) { const a = Math.max(u, x0), b = Math.min(w, x1), n = Math.ceil((b - a) / 0.9); if(b - a < 0.05) continue; for(let i = 0; i < n; i++) { punto(l.r, a + (b - a) * i / n, A); punto(l.r, a + (b - a) * (i + 1) / n, B); const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz) || 1; out.push({ x: A.x, z: A.z, tx: dx / d, tz: dz / d, largo: d, ancho: this.W + 0.02 }) } }
        return out
    }
    quita() { for(const k of [...this.layers.keys()]) this.pon(k, []); for(const q of [this.rip, this.pav]) for(const m of q?.meshes ?? []) { m.removeFromParent(); m.dispose() } for(const m of this.bord ?? []) { m.removeFromParent(); m.dispose() } this.hilos?.traverse(m => { if(m.isMesh) m.geometry.dispose() }); this.group.removeFromParent() }
}
