import * as THREE from 'three/webgpu'
import { positionWorld, vec3, float, exp, attribute, materialColor } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { parche, sample } from '../world/wild.js'
import { Mason, stuff } from '../world/mason.js'
import { signTexture } from '../world/textures.js'
import { day } from '../world/daylight.js'
import { caminar } from '../world/gente/Peones.js'
import { eje, LARGO } from '../world/gran.js'
import { gastar, rinde, TOPE } from '../game/Vida.js'
import { agujeros, pela } from './Relieve.js'
import { Roca3, C, SIZE, TROZO, NB, NY, A0, N, TODO, RONDA, MEDIO, TECHO, GOLPES } from './Roca3.js'

// Un túnel que se excava de verdad, a pico, por las dos puntas a la vez: el jugador donde se ponga, y las cuadrillas que contrate aunque no
// esté. Se abre la trinchera, se pica el frente golpe a golpe, se apuntala con cuadros de madera (o se viene abajo) y el escombro sale a la
// boca, de donde se lo llevan los carros (Carros.js). Con dinamita se va deprisa, pero hay que apartarse.
const KEY = 'mundo3d.isla.tunel', CUADRO = 2.4, HOLGURA = 3.1, HORAS = [7, 19.5], VISTOS = 7
export const METRO = 6, TRINCHERA = 40, VIGAS = 3, TABLAS = 5, DA = { piedra: 1.1, escombro: 2.1 }, PORTADA = 36 // $ el metro a destajo; $ la trinchera; madera de cada cuadro; lo que sale de cada metro; sillares de las dos portadas
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, paso = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }, RING = Array.from({ length: 12 }, (_, k) => [Math.cos(k * Math.PI / 6), Math.sin(k * Math.PI / 6)]), BODY = [0.45, 0.95, 1.5], LADOS = ['oeste', 'este']
const R = (a, b) => a + Math.random() * (b - a)

export class Tunel
{
    // la traza del ferrocarril pasa recta por aquí: x0, z0 es la boca del oeste
    constructor({ scene, colliders, player, vida, minas, gente, relieve, bosque, pradera, mask, ui, sound, vapour, daylight, trabajos })
    {
        Object.assign(this, { scene, colliders, player, vida, minas, gente, relieve, bosque, pradera, mask, ui, sound, vapour, daylight, trabajos }); this.nombre = 'Túnel del Refugio'; this.L = TROZO * 16; this.g = 0
        const cerca = (x, z) => { let s = 0, d = 1e9; for(let i = 0; i <= LARGO; i++) { const p = eje(i), q = Math.hypot(p.x - x, p.z - z); if(q < d) { d = q; s = i } } return s }
        this.s0 = cerca(587, -64.1); this.s1 = this.s0 + this.L; const p = eje(this.s0), q = eje(this.s1), l = Math.hypot(q.x - p.x, q.z - p.z); this.x = p.x; this.z = p.z; this.dx = (q.x - p.x) / l; this.dz = (q.z - p.z) / l; this.rot = Math.atan2(this.dx, this.dz)
        this.d = { boca: [0, 0], n: [0, 0], v: [0, 0], r: [0, 0], fin: [0, 0], hechos: [0, 0], monte: [[0, 0], [0, 0]], cala: 0, portada: 0 }; this.lee(); this.hour = null; this.hombres = [[], []]; this.mechas = []; this.clock = 0; this.zonas = [0, 1].map(e => this.terreno(e))
        agujeros.push((x, z) => { const [b, a] = this.local(x, z); return Math.abs(b) < 3.7 && (this.d.boca[0] >= 1 && a > -0.7 && a < 3.6 || this.d.boca[1] >= 1 && a < this.L + 0.7 && a > this.L - 3.6) })
        this.corte = uniform(0); this.pasa = uniform(0); for(const e of [0, 1]) if(this.d.boca[e]) this.talla(e, false)
    }
    // ── ejes propios: b de lado a lado, a a lo largo
    local(x, z) { const u = x - this.x, v = z - this.z; return [u * this.dz - v * this.dx, u * this.dx + v * this.dz] }
    mundo(b, a) { return { x: this.x + b * this.dz + a * this.dx, z: this.z - b * this.dx + a * this.dz } }
    dentro(e, a) { return e ? this.L - a : a } // metros desde la boca e
    get abierto() { return this.d.cala === 1 } get libre() { return this.abierto }
    get avance() { return Math.min(1, (this.d.fin[0] + this.d.fin[1]) / this.L) }

    // ── partida
    lee() { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if(!d) return; const par = (l, m, w = 1e4) => Array.isArray(l) && l.length === 2 && l.every(Number.isFinite) ? l.map(v => clamp(v, 0, w)) : m, o = this.d; o.boca = par(d.boca, o.boca, 1); o.n = par(d.n, o.n, TOPE).map(Math.round); o.v = par(d.v, o.v, 99).map(Math.round); o.r = par(d.r, o.r, 1); o.fin = par(d.fin, o.fin, this.L).map(v => Math.round(v / RONDA) * RONDA); o.hechos = par(d.hechos, o.hechos, TODO); if(Array.isArray(d.monte)) o.monte = [par(d.monte[0], [0, 0]), par(d.monte[1], [0, 0])]; o.cala = d.cala ? 1 : 0; o.portada = d.portada ? 1 : 0 } catch { /* sin almacenamiento */ } }
    guarda() { try { localStorage.setItem(KEY, JSON.stringify(this.d, (k, v) => typeof v === 'number' ? Math.round(v * 1e3) / 1e3 : v)) } catch { /* sin almacenamiento */ } }

    // ── la trinchera: el terreno se rebaja delante de la boca y se recorta la cara de roca
    terreno(e)
    {
        const o = this.mundo(0, e ? this.L - 1 : 1), p = parche(o.x, o.z, 41, 41), was = p.y.slice(), meta = new Float32Array(was.length)
        for(let j = 0; j < p.m; j++) for(let i = 0; i < p.n; i++)
        {
            const k = j * p.n + i, y = was[k], [b, a] = this.local(p.x0 + i * 2, p.z0 + j * 2), d = this.dentro(e, a), q = e ? -b : b, borde = Math.max(Math.abs(p.x0 + i * 2 - o.x), Math.abs(p.z0 + j * 2 - o.z)); if(borde > 39) { meta[k] = y; continue }
            // delante: suelo llano (más ancho a un lado, para el montón y los carros) con taludes. Dentro: roca de sobra por encima
            const ancho = q > 0 ? 4.4 + 7.4 * paso(-3.5, -7, d) : 4.4, lado = Math.abs(q) - ancho
            if(d < 1.4) { const top = Math.max(0, lado) * 1.25; meta[k] = y > top ? Math.min(y, top) : Math.abs(q) < ancho + 1 && d > -34 ? y + (0 - y) * (1 - paso(ancho - 1, ancho + 6, Math.abs(q))) * (1 - paso(-24, -36, d)) : y; if(d < -26) meta[k] += (y - meta[k]) * paso(-26, -36, d) }
            else { const need = TECHO + 0.7 + Math.min(3, (d - 2) * 0.5) - Math.max(0, Math.abs(q) - 6.4) * 0.9 - Math.max(0, d - 14) * 0.6; meta[k] = Math.max(y, need); if(d < 2.6 && Math.abs(q) < 6) meta[k] = Math.min(meta[k], TECHO + 1.2) }
        }
        return { p, was, meta, x: o.x, z: o.z, k: 0 }
    }
    talla(e, ver = true)
    {
        const t = this.zonas[e], k = this.d.boca[e] >= 1 ? 1 : Math.floor(this.d.boca[e] * 6) / 6; if(k === t.k) return; t.k = k; for(let i = 0; i < t.was.length; i++) t.p.y[i] = t.was[i] + (t.meta[i] - t.was[i]) * k
        const c = (d) => this.mundo(e ? -2.5 : 2.5, e ? this.L - d : d); if(!t.calvo) { t.calvo = true; for(const d of [-2, -9, -16]) { const q = c(d); pela(q.x, q.z, 8); this.bosque.vetos.push({ x: q.x, z: q.z, R: 8.5 }); this.mask?.pela?.(q.x, q.z, 8) } }
        if(!ver) return; this.relieve.rehaz(t.x, t.z, 44); this.bosque.rehaz(t.x, t.z, 40); this.pradera.centro = null
    }

    // ── la roca: por dentro solo la alumbran los faroles y el día que entra por las bocas; por fuera, como la de las minas
    materiales()
    {
        const M = this.minas, keep = [M.mouth, M.way, M.dark], c = [0, 1].map(e => { const p = this.mundo(0, e ? this.L : 0); return new THREE.Vector3(p.x, 0, p.z) })
        M.mouth = uniform(c[0].clone()); M.way = uniform(new THREE.Vector2(-this.dx, -this.dz)); M.dark = (m) => this.oscuro(m); this.piedra = M.rock('#ffffff', false)
        this.cara = [0, 1].map(e => { M.mouth = uniform(c[e].clone()); M.way = uniform(new THREE.Vector2(e ? this.dx : -this.dx, e ? this.dz : -this.dz)); return M.rock('#dcdad4', true) }); [M.mouth, M.way] = keep; delete M.dark
    }
    // hasta que no se cala, a cada lado solo le llega la luz de su boca
    oscuro(m)
    {
        const a = positionWorld.xz.sub(vec3(this.x, 0, this.z).xz).dot(vec3(this.dx, 0, this.dz).xz), u = a.max(0), v = float(this.L).sub(a).max(0), hondo = this.pasa.greaterThan(0.5).select(u.min(v), a.lessThan(this.corte).select(u, v))
        const cielo = day.ambient.mul(exp(hondo.mul(-0.24)).mul(0.8).add(exp(hondo.mul(-0.07)).mul(0.07))).add(vec3(0.034, 0.026, 0.018)), base = m.colorNode ?? (m.vertexColors ? materialColor.rgb.mul(attribute('color', 'vec3')) : materialColor.rgb)
        m.emissiveNode = base.mul(cielo).add(m.emissiveIntensity > 0 && m.emissive.getHex() ? vec3(m.emissive.r, m.emissive.g, m.emissive.b).mul(m.emissiveIntensity) : 0); m.lightsNode = this.minas.lit; m.envNode = vec3(0); m.userData.snow = false; m.userData.live = true
    }

    async load()
    {
        this.materiales(); this.group = new THREE.Group(); this.group.position.set(this.x, 0, this.z); this.group.rotation.y = this.rot; this.scene.add(this.group); this.trozos = new Map(); this.cola = []
        const madera = (n) => { const m = stuff(n).clone(); m.userData = { ...stuff(n).userData }; this.oscuro(m); return m }, viga = madera('beam'), tabla = madera('drift')
        // un cuadro de entibación: dos pies, dos tornapuntas y su puente, con tablas detrás
        const k = new Mason(71), pie = 2.62, h = 3.45, g = new THREE.Group(); for(const s of [-1, 1]) { k.log(viga, [s * (pie + 0.06), -0.12, 0], [s * pie, h, 0], 0.135, { sides: 10 }); k.log(viga, [s * (pie + 0.08), h - 0.08, 0], [s * 1.12, 5.28, 0], 0.125, { sides: 10 }); k.log(viga, [s * 1.95, h - 0.55, 0.02], [s * pie, h - 1.35, 0.02], 0.06, { sides: 7 })
            for(let i = 0; i < 5; i++) k.box(tabla, 0.045, 0.19, CUADRO + 0.1, s * (pie + 0.2), 0.5 + i * 0.62 + k.R(-0.08, 0.08), -CUADRO / 2, { shade: k.R(0.6, 1), bevel: 0.006 }) }
        k.log(viga, [-1.35, 5.28, 0], [1.35, 5.28, 0], 0.135, { sides: 10 }); for(let i = -2; i <= 2; i++) k.box(tabla, 0.2, 0.045, CUADRO + 0.1, i * 0.5 + k.R(-0.05, 0.05), 5.46, -CUADRO / 2, { shade: k.R(0.6, 1), bevel: 0.006 }); k.build(g, { distance: 0, whole: true })
        this.cuadros = []; g.traverse(o => { if(!o.isMesh) return; const m = new THREE.InstancedMesh(o.geometry, o.material, 40); m.count = 0; m.frustumCulled = false; m.receiveShadow = false; m.castShadow = false; m.userData.live = true; this.group.add(m); this.cuadros.push(m) })
        this.boca = [0, 1].map(e => this.portico(e)); this.montones = [0, 1].map(e => this.monton(e)); this.estacas(); this.faroles = []; this.frentes(); this.minas.tunel = this; this.ready = true; for(const e of [0, 1]) this.bocaVista(e)
        this.solido = [0, 1].map(e => [-1, 1].map(s => { const p = this.mundo(s * 5, e ? this.L - 1.8 : 1.8), b = { ...p, hw: 1.6, hd: 1.4, rot: this.rot, top: 7, off: true }; this.colliders.boxes.push(b); return b })); this.sella()
    }
    // cartel y estacas donde irá cada boca
    estacas()
    {
        this.postes = [0, 1].map(e => { const p = this.mundo(e ? -4.6 : 4.6, e ? this.L + 7 : -7), T = this.trabajos.tierras, g = new THREE.Group(), y = Math.max(0, sample(p.x, p.z)), face = new THREE.MeshStandardNodeMaterial({ map: signTexture(this.nombre.toUpperCase(), { width: 512, height: 232, bg: '#4a3220', fg: '#f6e7c4', font: '46px Rye, Georgia, serif', sub: `BOCA DEL ${LADOS[e].toUpperCase()}` }), roughness: 0.8 })
            const a = new THREE.Mesh(T.frame, T.wood), b = new THREE.Mesh(T.board, face); a.castShadow = a.receiveShadow = b.receiveShadow = true; g.add(a, b); g.position.set(p.x, y, p.z); g.rotation.y = this.rot + (e ? 0 : Math.PI); this.scene.add(g); this.colliders.boxes.push({ ...p, hw: 0.7, hd: 0.09, rot: g.rotation.y, h: y + 1.75 }); return { g, ...p } })
    }
    // la entrada: pórtico de troncos gordos con su letrero. Con sillares, portada de piedra
    portico(e)
    {
        const g = new THREE.Group(), madera = new THREE.Group(), piedra = new THREE.Group(), k = new Mason(90 + e), viga = stuff('beam'), pal = stuff('log_side'), tabla = stuff('drift'), sillar = stuff('stone'), cal = stuff('stone'); g.position.z = e ? this.L : 0; g.rotation.y = e ? 0 : Math.PI; this.group.add(g); g.add(madera, piedra)
        // (z hacia fuera)
        for(const z of [0.35, -0.55]) { for(const s of [-1, 1]) { k.log(pal, [s * 2.98, -0.3, z], [s * 2.86, 4.15, z], 0.2, { sides: 12 }); k.log(viga, [s * 2.8, 3.1, z + 0.02], [s * 1.75, 4.2, z + 0.02], 0.085, { sides: 8 }) } k.log(pal, [-3.75, 4.35, z], [3.75, 4.35, z], 0.22, { sides: 12 }) }
        for(let i = 0; i < 13; i++) k.box(tabla, 0.5, 0.05, 1.7, -3.1 + i * 0.52, 4.6, -0.15, { rx: 0.09, shade: k.R(0.6, 1), bevel: 0.006 }); for(const s of [-1, 1]) for(let i = 0; i < 9; i++) k.box(tabla, 1.5 + k.R(-0.12, 0.12), 0.34, 0.06, s * 3.85, 0.3 + i * 0.42, 0.12, { rz: k.R(-0.02, 0.02), shade: k.R(0.6, 1), bevel: 0.008 }); for(const s of [-1, 1]) k.log(pal, [s * 4.5, -0.3, 0.2], [s * 4.5, 3.9, 0.2], 0.12, { sides: 9 })
        k.build(madera, { distance: 0 }); const plate = (y, z, bg, fg, sub) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.62), new THREE.MeshStandardNodeMaterial({ map: signTexture(this.nombre.toUpperCase(), { width: 1024, height: 204, bg, fg, font: '74px Rye, Georgia, serif', sub }), roughness: 0.85 })); q.position.set(0, y, z); q.receiveShadow = true; return q }; madera.add(plate(4.38, 0.59, '#5a3d26', '#f0d9a4'))
        // portada: rosca de dovelas, machones, cornisa y aletas en la trinchera
        const p = new Mason(190 + e), r0 = 2.78; for(let i = 0; i < 17; i++) { const a = Math.PI * (i + 0.5) / 17, clave = i === 8, w = clave ? 0.95 : 0.74, r = r0 + w / 2; p.box(sillar, w, 0.545, 0.95, Math.cos(a) * r, 3.3 + Math.sin(a) * r, 0.1 + (clave ? 0.08 : 0), { rz: a, shade: p.R(0.8, 1.12), bevel: 0.03 }) }
        for(const s of [-1, 1]) { for(let i = 0; i < 6; i++) p.box(sillar, 0.76, 0.53, 1, s * (r0 + 0.38), 0.27 + i * 0.55, 0.1, { shade: p.R(0.8, 1.12), bevel: 0.03 }); for(let i = 0; i < 13; i++) for(let j = 0; j < 2; j++) { const w = 0.9, x = r0 + 0.76 + w * (j + 0.5 - (i % 2) * 0.25) + 0.12; p.box(sillar, w - 0.02, 0.53, 0.7, s * x, 0.27 + i * 0.55, 0, { shade: p.R(0.74, 1.08), bevel: 0.03 }) }
            for(let i = 0; i < 8; i++) for(let j = 0; j < 6 - Math.floor(i * 0.7); j++) p.box(cal, 0.5, 0.5, 0.98, s * 5.05, 0.25 + i * 0.52, 0.85 + j * 1 + (i % 2) * 0.3, { shade: p.R(0.7, 1.05), bevel: 0.03 }) }
        for(let i = 0; i < 9; i++) for(let j = 0; j < 3; j++) { const x = -3.6 + i * 0.9 + (j % 2) * 0.45, y = 5.75 + j * 0.55; if(Math.hypot(x, y - 3.3) < r0 + 1.05) continue; p.box(sillar, 0.88, 0.53, 0.7, x, y, 0, { shade: p.R(0.74, 1.08), bevel: 0.03 }) } for(let i = 0; i < 10; i++) p.box(sillar, 1.05, 0.3, 1.1, -4.72 + i * 1.05, 7.55, 0.1, { shade: p.R(0.85, 1.1), bevel: 0.03 })
        p.build(piedra, { distance: 0 }); piedra.add(plate(6.93, 0.4, '#9a958a', '#2c2822', '1899')); return { g, madera, piedra, e }
    }
    // entre lo alto de la roca y donde vuelve a empezar la hierba queda una rendija: la tapa un frontón de roca con su repisa
    fronton(e)
    {
        const NI = 40, pos = [], index = [], col = [], filas = [[2.3, 0], [2.0, 0.5], [2.15, 1], [3.4, 1], [4.6, 1], [5.8, 1]]
        for(let j = 0; j < filas.length; j++) for(let i = 0; i <= NI; i++)
        {
            const b = -4.7 + 9.4 * i / NI, [d, k] = filas[j], w = this.mundo(b, e ? this.L - d : d), top = Math.max(TECHO, sample(w.x, w.z) - 0.06), r = Math.sin(b * 3.7 + j * 2.1) * 0.18 + Math.sin(b * 9.3 - j * 5.7) * 0.07, a = d + (k < 1 || j === 2 ? r : 0)
            pos.push(b, TECHO - 0.35 + (top - TECHO + 0.35) * k, e ? this.L - a : a); col.push(0, 0.72 + 0.28 * k, 1)
        }
        for(let j = 0; j < filas.length - 1; j++) for(let i = 0; i < NI; i++) { const p = j * (NI + 1) + i, q = p + NI + 1; e ? index.push(p, p + 1, q, p + 1, q + 1, q) : index.push(p, q, p + 1, p + 1, q, q + 1) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals()
        const m = new THREE.Mesh(g, this.cara[e]); m.receiveShadow = true; m.userData.live = true; this.group.add(m); return m
    }
    bocaVista(e) { const b = this.boca[e], on = this.d.boca[e] >= 1; b.g.visible = on; b.madera.visible = !this.d.portada; b.piedra.visible = !!this.d.portada; if(on) b.fronton ??= this.fronton(e); this.postes[e].g.visible = !on; const p = this.montones[e]; p.g.visible = on; this.crece(e); if(this.d.boca[e] >= 1 && this.solido) for(const s of this.solido[e]) s.off = false }
    // lo que ha salido: un montón de escombro y otro de piedra buena
    monton(e)
    {
        const g = new THREE.Group(), q = this.mundo(e ? -8.2 : 8.2, e ? this.L + 13 : -13), M = this.minas; g.position.set(q.x, 0.02, q.z); g.rotation.y = this.rot; this.scene.add(g)
        const c = new THREE.ConeGeometry(2.2, 1.5, 40, 12), P = c.attributes.position; for(let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) + 0.75, z = P.getZ(i), n = Math.sin(x * 3.1 + z * 2.3) * 0.12 + Math.sin(x * 7.3 - z * 6.1) * 0.06 + Math.sin(z * 13 + x * 11) * 0.03; P.setXYZ(i, x * (1 + n), y < 0.02 ? -0.06 : Math.max(0, y * (1 - y * 0.16) + n * 0.5), z * (1 + n * 0.8)) } c.computeVertexNormals(); const U = c.attributes.uv; for(let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) * 0.5, P.getZ(i) * 0.5 + P.getY(i) * 0.4); c.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(1), 3))
        const tierra = new THREE.Mesh(c, M.bulk); tierra.castShadow = tierra.receiveShadow = true; g.add(tierra); const k = new Mason(33 + e), h = new THREE.Group(), st = stuff('stone'); h.position.set(0.3, 0, 4.6); for(let i = 0; i < 46; i++) { const a = k.R(0, 6.28), r = Math.sqrt(k.R(0, 1)) * 1.35, y = Math.max(0, 0.95 - r * 0.72) * k.R(0.6, 1); k.stone(st, k.R(0.35, 0.65), k.R(0.26, 0.42), k.R(0.3, 0.5), Math.cos(a) * r, y + 0.1, Math.sin(a) * r) } k.build(h, { distance: 0 }); g.add(h)
        const solid = [{ x: q.x, z: q.z, r: 1.4, top: 1.2, off: true }]; this.colliders.circles.push(...solid); return { g, tierra, piedra: h, solid, x: q.x, z: q.z }
    }
    crece(e) { const [p, s] = this.d.monte[e], m = this.montones[e], f = (v, t) => v < 0.3 ? 0 : 0.35 + Math.min(1.1, Math.cbrt(v / t)); const a = f(s, 40), b = f(p, 26); m.tierra.visible = a > 0; if(a) m.tierra.scale.setScalar(a); m.piedra.visible = b > 0; if(b) m.piedra.scale.setScalar(b); m.solid[0].off = a < 0.5 || this.d.boca[e] < 1; m.solid[0].r = 1.4 * Math.max(0.5, a) }

    // ── malla
    trozo(c)
    {
        const r = this.roca; for(let p = 0; p < (NB - 1) / SIZE; p++) for(let q = 0; q < (NY - 1) / SIZE; q++)
        {
            const key = p + ',' + q + ',' + c, old = this.trozos.get(key), t = r.talla(p, q, c); if(old) { this.group.remove(old); old.geometry.dispose(); this.trozos.delete(key) } if(!t) continue
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(t.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(t.col, 3)); g.setIndex(new THREE.BufferAttribute(t.index, 1)); g.computeBoundingSphere()
            const last = Math.round((r.NA - 1) / SIZE) - 1, m = new THREE.Mesh(g, c === 0 ? this.cara[0] : c === last ? this.cara[1] : this.piedra); m.receiveShadow = c === 0 || c === last; m.userData.live = true; this.group.add(m); this.trozos.set(key, m)
        }
    }
    pide(k0, k1) { for(let c = Math.max(0, Math.floor((k0 - 1) / SIZE)); c <= Math.min(Math.round((this.roca.NA - 1) / SIZE) - 1, Math.floor((k1 + 1) / SIZE)); c++) if(!this.cola.includes(c)) this.cola.push(c) }
    // al acercarse se prepara la roca; al irse se suelta
    acerca(si)
    {
        if(si === !!this.roca) return; if(!si) { for(const m of this.trozos.values()) { this.group.remove(m); m.geometry.dispose() } this.trozos.clear(); this.cola = []; this.roca = null; return }
        const r = this.roca = new Roca3(this.L, 4.7); this.vuelca(); r.rehaz(0, r.NA - 1); const n = Math.round((r.NA - 1) / SIZE); this.cola = Array.from({ length: n }, (_, c) => c).filter(c => { const e = c * 2 >= n ? 1 : 0, d = e ? n - 1 - c : c; return this.d.boca[e] >= 1 && (this.abierto || d * TROZO - 5 < r.fin[e]) }).sort((a, b) => Math.min(b, n - 1 - b) - Math.min(a, n - 1 - a)); this.frentes()
    }
    vuelca() { const r = this.roca; if(!r) return; r.fin = [...this.d.fin]; r.hechos = [...this.d.hechos]; this.corte.value = (r.fin[0] + this.L - r.fin[1]) / 2; this.pasa.value = this.abierto ? 1 : 0 }
    rebanada(e, de, a) { const r = this.roca; if(!r) return; this.vuelca(); const [x, y] = r.banda(e, de, a); r.rehaz(x, y); this.pide(x, y) }
    // cuadros puestos y faroles
    frentes()
    {
        const M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), Q = new THREE.Quaternion(), V = new THREE.Vector3(); let n = 0; this.focos = []; const lamps = []
        for(const e of [0, 1]) for(let i = 0; i < this.d.v[e] && n < 40; i++) { const d = 1.3 + i * CUADRO, a = e ? this.L - d : d; Q.setFromAxisAngle(V.set(0, 1, 0), e ? Math.PI : 0); M.compose(V.set(Math.sin(i * 7) * 0.03, 0, a), Q, S); for(const m of this.cuadros) m.setMatrixAt(n, M); n++; if(i % 3 === 1) { const b = (i % 2 ? 1 : -1) * 2.4, p = this.mundo(b, a); lamps.push([b, a]); this.focos.push({ x: p.x, y: 2.05, z: p.z }) } }
        for(const m of this.cuadros) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true }
        if(!this.minas.lantern) return; const base = this.farol ??= this.minas.lantern((m, name) => { if(name !== 'llama') this.oscuro(m) }); while(this.faroles.length < lamps.length) { const q = base.clone(true); this.group.add(q); this.faroles.push(q) } this.faroles.forEach((q, i) => { q.visible = i < lamps.length; if(q.visible) q.position.set(lamps[i][0], 1.95, lamps[i][1]) })
    }

    // ── avanzar
    // un trabajo de excavar en el frente e: n golpes (los de abajo a la altura de quien pica, si pica alguien)
    golpea(e, n, cerca = null)
    {
        const D = this.d; if(this.abierto) return; const libres = GOLPES.map((g, i) => ({ i, k: cerca ? Math.hypot(g[0] - cerca.b, (g[1] - cerca.y) * 0.55) : i + Math.random() * 3 })).filter(o => !(D.hechos[e] >> o.i & 1)).sort((a, b) => a.k - b.k).slice(0, n); for(const o of libres) D.hechos[e] |= 1 << o.i
        if(D.hechos[e] === TODO) this.ronda(e); else this.rebanada(e, 1.4, 1.8)
    }
    ronda(e, veces = 1)
    {
        const D = this.d; for(let i = 0; i < veces && !this.abierto; i++)
        {
            D.fin[e] = Math.min(this.L, D.fin[e] + RONDA); D.hechos[e] = 0; D.monte[e][0] += DA.piedra * RONDA; D.monte[e][1] += DA.escombro * RONDA; if(D.fin[0] + D.fin[1] >= this.L - 0.05) { D.cala = 1; D.hechos = [0, 0] }
        }
        this.rebanada(e, 2 + veces * RONDA, 2.6); if(this.abierto) this.calado(); this.crece(e)
    }
    calado()
    {
        this.rebanada(0, 4, 4); this.rebanada(1, 4, 4); this.d.n = [0, 0]; const falta = [0, 1].map(e => Math.max(0, Math.floor((this.d.fin[e] - 1) / CUADRO) + 1 - this.d.v[e])); for(const e of [0, 1]) this.d.v[e] += falta[e]; this.frentes(); this.sella(); this.vida.dinero += 150; this.vida.changed?.(); this.guarda(); this.sound?.whistle?.(); this.onPay?.('¡Se ve luz al otro lado! El túnel está calado de parte a parte: +150 $. Ya puede pasar la vía')
    }
    // cuánto hay del último cuadro al frente
    suelto(e) { return this.d.fin[e] - (this.d.v[e] ? 1.3 + (this.d.v[e] - 1) * CUADRO : 0) }
    apuntala(e) { const falta = gastar(this.vida, { viga: VIGAS, tabla: TABLAS }, 1, 0); if(falta) return falta; this.d.v[e]++; this.frentes(); this.sella(); this.vida.changed?.(); return null }
    // si se deja mucho techo sin sujetar, un día se viene abajo
    aguanta(e, manos)
    {
        const s = this.suelto(e); if(s < 5.2 || this.abierto || Math.random() > (s - 4.6) * 0.09 * (manos ? 1 : 0.6)) return true; const D = this.d, cae = Math.min(D.fin[e], Math.ceil((s - 1.6) / RONDA) * RONDA), borde = D.fin[e] - cae
        const p = this.player.position, [b, a] = this.local(p.x, p.z), d = this.dentro(e, a), pilla = Math.abs(b) < 3.5 && p.y < 5 && d > borde - 0.8 && d < D.fin[e] + 1; D.fin[e] = Math.max(0, borde); D.hechos[e] = 0; this.rebanada(e, 2, cae + 3); this.trueno(e, 26); if(pilla) { const q = this.mundo(0, e ? this.L - Math.max(-1.5, borde - 1.8) : Math.max(-1.5, borde - 1.8)); this.player.teleport(q.x, q.z, this.player.heading, 0); this.vida.salud = Math.max(4, this.vida.salud - 34); this.vida.changed?.() }
        this.trabajos.stop(); this.onPay?.(pilla ? '¡Derrumbe! Te has librado por los pelos. Apuntala antes de seguir' : `Derrumbe en el frente del ${LADOS[e]}: se han perdido ${cae.toFixed(1).replace('.', ',')} m por no apuntalar`); this.guarda(); return false
    }
    trueno(e, n) { const a = e ? this.L - this.d.fin[e] : this.d.fin[e], q = this.mundo(0, a), s = e ? 1 : -1; for(let i = 0; i < n; i++) this.vapour.emit(q.x + R(-1.5, 1.5), R(0.4, 3.6), q.z + R(-1.5, 1.5), this.dx * s * R(0.5, 6), R(0, 1.2), this.dz * s * R(0.5, 6), { life: R(3, 6), size: 0.8, grow: 4, alpha: 0.4, tone: 0.46, drag: 1.1, rise: 0.15, fade: 1.4, soft: true }); const p = this.player.position, d = Math.hypot(q.x - p.x, q.z - p.z); this.sound?.boom?.(1 / (1 + d * 0.02)) }

    // ── dinamita
    get hayMecha() { return this.mechas.length > 0 }
    prende(e)
    {
        if(!this.vida.take('dinamita')) return 'No te queda dinamita: se compra en las tiendas'; const d = this.d.fin[e] - 0.15, a = e ? this.L - d : d, g = new THREE.Group(), k = new Mason(5), rojo = new THREE.MeshStandardNodeMaterial({ color: '#8c2f22', roughness: 0.8 }); void k
        for(const [x, y] of [[-0.05, 0], [0.05, 0], [0, 0.085], [-0.1, 0.085], [0.1, 0.085]]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 12).rotateX(Math.PI / 2), rojo); c.position.set(x, y, 0); g.add(c) } const p = this.mundo(0.2, a + (e ? 0.4 : -0.4)); g.position.set(p.x, 0.12, p.z); g.rotation.y = this.rot; g.userData.live = true; g.traverse(o => { o.userData.live = true }); this.scene.add(g); this.mechas.push({ e, t: 9, g, x: p.x, z: p.z }); this.trabajos.stop(); this.ui.toast('¡Mecha encendida! Sal de ahí: tienes nueve segundos'); return null
    }
    revienta(m)
    {
        m.g.removeFromParent(); const p = this.player.position, d = Math.hypot(m.x - p.x, m.z - p.z), [b, a] = this.local(p.x, p.z), sitio = Math.abs(b) < 5 && p.y < 6 && this.dentro(m.e, a) > -14; this.trueno(m.e, 60); this.ronda(m.e, 3); this.guarda(); if(d < 26 && sitio) { this.vida.salud = Math.max(3, this.vida.salud - Math.max(6, 70 * (1 - d / 26))); this.vida.changed?.(); this.ui.toast(d < 12 ? 'La explosión te ha tirado al suelo. ¡Más lejos la próxima vez!' : 'La onda te ha zarandeado') } else if(!this.abierto) this.ui.toast('¡Tres metros de golpe! Ojo al techo: hay que apuntalar')
    }

    // ── lo que puede hacer el jugador aquí
    puesto(p) { const [b, a] = this.local(p.x, p.z); if(Math.abs(b) > 9 || a < -26 || a > this.L + 26 || p.y > 7) return null; const e = a * 2 > this.L ? 1 : 0; return { e, b, d: this.dentro(e, a) } }
    trabajo(p, go)
    {
        if(this.abierto || !this.ready) return null; const q = this.puesto(p); if(!q) return null; const { e, d } = q, D = this.d
        if(!D.boca[e]) return d > -12 && d < 6 && Math.abs(q.b) < 6 ? go(`Abrir la boca del ${LADOS[e]}`, this.faenaBoca(e)) : null
        if(D.boca[e] < 1) return d > -20 && d < 7 && Math.abs(q.b) < 8 ? go('Cavar la trinchera', this.faenaBoca(e)) : null
        const f = D.fin[e]; if(Math.abs(q.b) > 3.2 || d < f - 2.9 || this.hayMecha) return null; const s = this.suelto(e)
        if(s > HOLGURA && (this.vida.acopio.viga >= VIGAS && this.vida.acopio.tabla >= TABLAS)) return go('Apuntalar el techo', { id: 'tunel', clip: 'clavar', tool: 'martillo', sound: 'martillo', hit: () => { if((this.clava = (this.clava ?? 0) + 1) < 5) return null; this.clava = 0; const no = this.apuntala(e); this.guarda(); return no ?? 'fin' } })
        return go('Picar el frente', { id: 'tunel', clip: 'cortar', tool: 'pico', sound: 'mina', dust: true, face: this.rot + (e ? Math.PI : 0), hit: (p) => this.pica(p, e), avanza: true })
    }
    faenaBoca(e) { return { id: 'tunel', clip: 'cavar2', tool: 'pala', sound: 'campo', dust: true, hit: () => { this.cava(e, 1 / 45); return this.d.boca[e] >= 1 ? 'fin' : null } } }
    cava(e, k) { const D = this.d; D.boca[e] = Math.min(1, D.boca[e] + k); D.monte[e][1] += k * 14; this.talla(e); if(D.boca[e] >= 1) { this.bocaVista(e); if(this.roca) { this.roca.rehaz(0, this.roca.NA - 1); this.pide(e ? this.roca.NA - 60 : 0, e ? this.roca.NA - 1 : 60) } this.onPay?.(`Boca del ${LADOS[e]} abierta: ya se puede picar la roca`) } this.guarda() }
    pica(p, e)
    {
        const [b] = this.local(p.x, p.z), s = this.suelto(e); this.golpea(e, 3, { b, y: R(0.4, 3.4) }); const h = this.player.heading; this.minas.active ? 0 : 0; this.lascas(p.x + Math.sin(h) * 1.1, 1.3, p.z + Math.cos(h) * 1.1, h); if(!this.abierto && !this.aguanta(e, true)) return 'fin'
        if(s > 4.2 && (this.cruje = (this.cruje ?? 0) - 1) < 0) { this.cruje = 9; this.ui.toast(this.vida.acopio.viga >= VIGAS ? 'La roca cruje: hay que apuntalar' : `La roca cruje. Hacen falta ${VIGAS} vigas y ${TABLAS} tablas en el almacén para apuntalar`) }
        this.sucio = true; return this.abierto || this.suelto(e) > HOLGURA && this.vida.acopio.viga >= VIGAS && this.vida.acopio.tabla >= TABLAS ? 'fin' : null
    }
    lascas(x, y, z, h) { for(let i = 0; i < 3; i++) this.vapour.emit(x, y + R(-0.4, 0.6), z, -Math.sin(h) * R(0.2, 1), R(0, 0.6), -Math.cos(h) * R(0.2, 1), { life: 1.6, size: 0.14, grow: 4, alpha: 0.24, tone: 0.5, drag: 2, rise: 0.05, fade: 1.5, soft: true }) }
    // sigue al frente mientras pica
    sigue(dt) { const w = this.trabajos.work, P = this.player.position; if(!w?.site?.avanza) return; const q = this.puesto(P); if(!q || !this.roca) return; const s = q.e ? -1 : 1, a = q.e ? this.L - q.d : q.d; let g = 0; while(g < 3 && Math.max(this.roca.at(q.b, 0.9, a + s * g), this.roca.at(q.b, 1.5, a + s * g)) < 0) g += 0.1; if(g > 1.15) { const k = Math.min(0.6 * dt, g - 1.1) * s; P.x += this.dx * k; P.z += this.dz * k } }
    otro(p) { const q = this.puesto(p); if(!q || this.abierto || this.d.boca[q.e] < 1 || this.hayMecha || Math.abs(q.b) > 3.2 || q.d < this.d.fin[q.e] - 2.9 || !this.vida.bolsa.dinamita) return null; return { label: `Poner dinamita (${this.vida.bolsa.dinamita})`, run: () => { const no = this.prende(q.e); if(no) this.ui.toast(no) } } }

    // ── cuadrillas: trabajan aunque el jugador no esté
    manda(e, n) { const D = this.d; if(n > 0 && !D.n[e] && !D.boca[e] && !this.vida.pay(TRINCHERA)) return `Hacen falta ${TRINCHERA} $ para empezar la trinchera`; D.n[e] = clamp(D.n[e] + n, 0, TOPE); if(D.n[e] && !D.boca[e]) { D.boca[e] = 0.02; this.talla(e) } this.guarda(); return null }
    // metros por hora de cada frente con n hombres
    ritmo(n) { return n ? 0.14 * Math.min(14, rinde(n)) : 0 }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null || !this.ready) return; const pasa = (hour - was + 24) % 24; if(pasa <= 0 || pasa > 13 || this.abierto) return; let h = was
        for(let left = pasa; left > 1e-6 && !this.abierto;)
        {
            const st = Math.min(0.1, left); left -= st; h = (h + st) % 24; if(h < HORAS[0] || h > HORAS[1]) continue
            for(const e of [0, 1])
            {
                const D = this.d, n = D.n[e]; if(!n || this.abierto || this.mechas.some(m => m.e === e)) continue; let falta = null
                if(D.boca[e] < 1) { this.cava(e, st * rinde(n) / 26); continue }
                if(this.suelto(e) > HOLGURA) falta = this.apuntala(e); if(falta && this.suelto(e) > 4) { this.para(e, falta); continue }
                const m = this.ritmo(n) * st; if(this.vida.dinero < m * METRO) { this.para(e, 'dinero para los jornales'); continue } this.vida.dinero -= m * METRO; D.r[e] += m / RONDA * N; this.falta ??= [null, null]; this.falta[e] = null; let k = Math.floor(D.r[e]); D.r[e] -= k
                while(k > 0 && !this.abierto) { const q = Math.min(k, 4); this.golpea(e, q); k -= q }
            }
        }
        this.sucio = true
    }
    para(e, f) { this.falta ??= [null, null]; if(this.falta[e] === f) return; this.falta[e] = f; this.onPay?.(`El frente del ${LADOS[e]} se para: falta ${f}`) }

    // ── suelo, paredes y cámara (los pregunta Minas.js)
    floorAt(x, z, y) { if(!this.ready || y > 5 || y < -1.3) return null; const [b, a] = this.local(x, z); if(Math.abs(b) > 3.4 || a < -0.6 || a > this.L + 0.6) return null; const e = a * 2 > this.L ? 1 : 0, d = this.dentro(e, a); if(this.d.boca[e] < 1 || !this.abierto && d > this.d.fin[e] + 1.2) return null; const T = this.player.train; if(T?.convoys && y > -0.5) for(const v of T.convoys) { const f = v.floorAt(x, z, y); if(f != null) return f } return Math.max(0.004, T?.gran?.heightAt?.(x, z, y) ?? 0) }
    within(p) { if(!this.ready || p.y > 5.5 || p.y < -1 || this.player.aboard) return false; const [b, a] = this.local(p.x, p.z); if(Math.abs(b) > 3.4 || a < 0.4 || a > this.L - 0.4) return false; return this.abierto || a < this.d.fin[0] + 1.2 && this.d.boca[0] >= 1 || a > this.L - this.d.fin[1] - 1.2 && this.d.boca[1] >= 1 }
    confine(p, from, radius)
    {
        const r = this.roca; if(!r || p.y > 5 || p.y < -1) return false; let [b, a] = this.local(p.x, p.z); if(Math.abs(b) > 4.7 || a < -2 || a > this.L + 2) return false; const [fb, fa] = this.local(from.x, from.z), y = p.y; if(this.d.boca[a * 2 > this.L ? 1 : 0] < 1) return false
        const roza = (u, v) => { let x = 0, z = 0, n = 0; for(const [c, s] of RING) for(const h of BODY) if(r.at(u + c * radius, y + h, v + s * radius) > 0) { x -= c; z -= s; n++; break } if(Math.abs(u) > 2.42 - radius * 0.4 && (this.abierto || this.dentro(v * 2 > this.L ? 1 : 0, v) < this.suelto_(v)) && v > 0 && v < this.L) { x -= Math.sign(u) * 3; n++ } return n ? [x, z, n] : null }
        let hit = roza(b, a); if(!hit) return true; for(let k = 0; k < 7 && hit; k++) { const l = Math.hypot(hit[0], hit[1]); if(l < 1e-3 || hit[2] > 9) break; b += hit[0] / l * 0.045; a += hit[1] / l * 0.045; hit = roza(b, a) }
        if(hit && !(roza(fb, fa)?.[2] > hit[2])) { p.x = from.x; p.z = from.z; return true } const q = this.mundo(b, a); p.x = q.x; p.z = q.z; return true
    }
    suelto_(a) { const e = a * 2 > this.L ? 1 : 0; return this.d.v[e] ? 1.5 + (this.d.v[e] - 1) * CUADRO : 0 } // hasta aquí hay pies derechos
    blocks(p, at) { if(!this.roca || !this.within(at)) return false; const [b, a] = this.local(p.x, p.z); return a > -0.2 && a < this.L + 0.2 && (p.y < 0.15 || Math.abs(b) > 2.35 || p.y > 4.2 + (1.2 - Math.abs(b)) * 0.5 || this.roca.at(b, p.y, a) > -0.2) }
    // el tren (y quien va por el monte) no cruza lo que no está abierto
    sella() { /* nada que cerrar: la roca manda */ }
    hondo(p) { if(!this.within(p)) return 0; const [, a] = this.local(p.x, p.z); return paso(1.5, 9, this.abierto ? Math.min(a, this.L - a) : a < this.corte.value ? a : this.L - a) }
    get lamps() { const p = this.player.position; return this.ready && Math.hypot(p.x - this.x - this.dx * this.L / 2, p.z - this.z - this.dz * this.L / 2) < 90 ? this.focos : null }

    // ── cada fotograma
    update(dt, eye, seen, hour)
    {
        if(!this.ready) return; const c = this.mundo(0, this.L / 2), d = Math.hypot(c.x - eye.x, c.z - eye.z); this.group.visible = d < 420; for(const e of [0, 1]) { this.montones[e].g.visible = d < 300 && this.d.boca[e] >= 1; this.postes[e].g.visible = d < 260 && this.d.boca[e] < 1 }
        if((this.mira = (this.mira ?? 0) - dt) < 0) { this.mira = 0.5; if((this.d.boca[0] || this.d.boca[1]) && d < 230) this.acerca(true); else if(d > 280) this.acerca(false); if(this.sucio) { this.sucio = false; this.guarda() } }
        if(this.cola.length) { const t = performance.now(), ms = this.within(eye) || d < 60 ? 16 : 6; do this.trozo(this.cola.pop()); while(this.cola.length && performance.now() - t < ms) }
        this.sigue(dt)
        for(const m of [...this.mechas]) { m.t -= dt; const y = 0.32; if(Math.random() < dt * 40) this.vapour.emit(m.x, y, m.z, R(-0.5, 0.5), R(0.4, 1.4), R(-0.5, 0.5), { life: 0.4, size: 0.05, grow: 1, alpha: 0.9, tone: 1, ember: 1, drag: 1.5, rise: 0.2 }); if(m.t <= 0) { this.mechas.splice(this.mechas.indexOf(m), 1); this.revienta(m) } }
        const trabaja = hour >= HORAS[0] && hour <= HORAS[1]; for(const e of [0, 1]) this.gentes(e, dt, eye, seen, trabaja && !this.abierto && d < 130 && this.roca)
    }
    gentes(e, dt, eye, seen, on)
    {
        const l = this.hombres[e], D = this.d, n = on ? Math.min(VISTOS, D.n[e]) : 0; while(l.length < n) l.push(Object.assign(this.gente.obrero(l.length + e * 7, 'tunel' + e), { t: Math.random() * 6, ida: 0 })); const mecha = this.mechas.some(m => m.e === e), roto = this.falta?.[e]
        l.forEach((p, i) =>
        {
            if(i >= n) { p.placed = false; return } p.t += dt; const f = D.fin[e], w = (b, d) => { const q = this.mundo(e ? -b : b, e ? this.L - d : d); return q }, frente = this.rot + (e ? Math.PI : 0); let g, clip = 'esperar', tool = null, lleva = false
            if(D.boca[e] < 1) { const q = w([-2.6, 0.4, 2.8, -1.2, 1.6, 4, -3.4][i], -3 - (i * 2.3 % 6)); g = { ...q, rot: frente + (i % 3 - 1) * 0.6 }; clip = i % 2 ? 'cavar2' : 'cortar'; tool = i % 2 ? 'pala' : 'pico' }
            else if(mecha || roto) { g = { ...w(5.5 + (i % 3) * 1.1, -9 - (i >> 1) * 1.2), rot: frente + Math.PI * 0.6 + i } }
            else if(i < 3 && i < Math.max(1, n - 1)) { const b = [0, -1.75, 1.75][i], a = e ? this.L - f : f, r = this.roca; let k = f + 1.4; const bb = e ? -b : b; while(k > f - 2 && r.at(bb, 0.9, e ? this.L - k : k) > -0.1) k -= 0.12; void a; g = { ...w(b, Math.max(-1.6, k - 0.85)), rot: frente }; clip = 'cortar'; tool = 'pico' }
            else if(i === 3) { g = { ...w(-1.5, Math.max(-2.4, f - 2.7)), rot: frente + 0.7 }; clip = 'cavar2'; tool = 'pala' }
            else // de espuerta en espuerta, del frente al montón
            {
                const den = w(0.6 + (i % 2) * 0.9, Math.max(-1.8, f - 2.2 - (i - 4) * 0.5)), sal = w(1.3, -3.2), mon = w(6.6, -10.4 - i * 0.5); lleva = p.ida === 1 || p.ida === 2; g = [den, sal, mon, sal][p.ida]; g = { ...g, rot: p.ida === 0 ? frente : frente + Math.PI * 0.75 }; if(p.ida === 0 || p.ida === 2) { clip = 'coger' } else clip = null
            }
            if(!p.placed) { p.x = g.x; p.z = g.z; p.yaw = g.rot; p.placed = true; p.y = 0 }
            const ahi = caminar(p, g, clip, dt, lleva ? 'espuerta' : tool); if(lleva && !(ahi && clip)) p.body.carry?.('coger', 22); else p.body.carry?.(null); if(i > 3 && D.boca[e] >= 1 && !mecha && !roto && ahi) { p.q = (p.q ?? 0) + dt; if(!clip || p.q > 2) { p.q = 0; p.ida = (p.ida + 1) % 4 } }
            if(ahi && clip === 'cortar') { p.beat = (p.beat ?? Math.random()) + dt / (p.body.clip?.time ?? 2); if(p.beat >= 1) { p.beat = 0; const q = Math.hypot(p.x - eye.x, p.z - eye.z); if(q < 45) { this.onPico?.(q); this.lascas(p.x + Math.sin(p.yaw), 1.1, p.z + Math.cos(p.yaw), p.yaw) } } }
            p.y += (this.player.terrain(p.x, p.z, p.y + 0.6) - p.y) * Math.min(1, dt * 12); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 72) seen.push(p)
        })
    }
}
void C; void MEDIO; void A0
