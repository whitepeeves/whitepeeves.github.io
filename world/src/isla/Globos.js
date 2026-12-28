import * as THREE from 'three/webgpu'
import { color, float, positionLocal, uniform, vertexColor, texture, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Mason, stuff } from '../world/mason.js'
import { fromLibrary } from '../world/materials.js'
import { signTexture } from '../world/textures.js'
import { sample, waterAt, shore, despeja, valley } from '../world/wild.js'
import { gastar } from '../game/Vida.js'
import { pela } from './Relieve.js'

// Las estaciones de globos: un taxi por el aire. Se levantan donde uno quiera (cuestan mucho, y lejos de un pueblo hay que llevarlo todo
// en carro, con lo que cuesta y con el peligro que tiene). Desde una se vuela a otra, o a cualquier punto del mapa: allí el globo espera un día.
export const GLOBO = { material: { tela: 200, tabla: 140, viga: 60, clavos: 120, hierro: 40, carbon: 60 }, dinero: 500, turnos: 45, hw: 7.5, hd: 7.5 }
const TOPE = 14, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), suave = (v, a = 0, b = 1) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const COLORES = [[[0.42, 0.055, 0.05], [0.8, 0.68, 0.46], [0.72, 0.42, 0.08]], [[0.045, 0.13, 0.26], [0.82, 0.72, 0.52], [0.74, 0.46, 0.1]], [[0.07, 0.2, 0.1], [0.82, 0.72, 0.5], [0.55, 0.09, 0.06]], [[0.6, 0.3, 0.035], [0.83, 0.75, 0.56], [0.2, 0.06, 0.05]]]
const RADIO = 6.4, BOCA = 3.9, ALTO = 15.4 // la vela: medio ancho, a qué altura empieza y cuánto mide
// perfil de la vela: t de 0 (boca) a 1 (corona)
const perfil = (t) => { const a = t * Math.PI * 0.5; if(t < 0.55) { const k = t / 0.55; return [0.95 + (RADIO - 0.95) * Math.pow(Math.sin(k * Math.PI / 2), 1.12), k * ALTO * 0.56] } const k = (t - 0.55) / 0.45 * Math.PI / 2; void a; return [RADIO * Math.cos(k), ALTO * 0.56 + Math.sin(k) * ALTO * 0.44] }
let kit = null
function piezas()
{
    if(kit) return kit; const N = 24, M = 5, V = 46, velas = COLORES.map(C =>
    {
        const pos = [], uvs = [], col = [], ix = [], W = N * M; for(let j = 0; j <= V; j++) for(let i = 0; i <= W; i++)
        {
            // cada paño se abomba entre dos cintas, y las cintas tiran hacia dentro
            const t = j / V, [r, y] = perfil(t), a = i / W * Math.PI * 2, u = i % M / M, tira = Math.sin(u * Math.PI), R = r * (1 + (tira - 0.6) * 0.045 * Math.min(1, t * 6)), g = Math.floor(i / M) % N, arr = t < 0.16 ? Math.sin(a * 34 + t * 40) * 0.05 * (1 - t / 0.16) : 0; pos.push(Math.sin(a) * (R + arr), y, Math.cos(a) * (R + arr)); uvs.push(i / W * 34, y * 0.9)
            // franjas a lo largo, una banda dorada en la panza y la corona de otro color
            const banda = t > 0.5 && t < 0.6, filo = t > 0.475 && t < 0.5 || t > 0.6 && t < 0.625, c = banda ? C[2] : filo ? [0.88, 0.8, 0.6] : t > 0.93 ? C[2] : C[g % 2], s = (0.78 + tira * 0.22) * (u === 0 ? 0.72 : 1) * (0.94 + Math.sin(g * 12.9) * 0.06); col.push(c[0] * s, c[1] * s, c[2] * s)
        }
        for(let j = 0; j < V; j++) for(let i = 0; i < W; i++) { const a = j * (W + 1) + i; ix.push(a, a + 1, a + W + 1, a + 1, a + W + 2, a + W + 1) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
    })
    // las cintas y la red que cose los paños
    const red = [], tubo = (P, r, n = 30, s = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))), n, r, s); for(let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, P = []; for(let j = 0; j <= 14; j++) { const t = j / 14 * 0.995, [r, y] = perfil(t), q = r * 0.977 + 0.02; P.push([Math.sin(a) * q, y, Math.cos(a) * q]) } red.push(tubo(P, 0.016, 34, 4)) } const aro = new THREE.TorusGeometry(0.97, 0.035, 8, 40).rotateX(Math.PI / 2); red.push(aro)
    // la cesta: mimbre trenzado de verdad, montante a montante, con el borde forrado de cuero
    const mimbre = [], hw = 0.92, hd = 0.74, H = 1.06, borde = (k, e) => { const p = 2 * (hw + hd) * 2, d = k * p; let x, z, nx = 0, nz = 0; if(d < hw * 2) { x = -hw + d; z = hd; nz = 1 } else if(d < hw * 2 + hd * 2) { x = hw; z = hd - (d - hw * 2); nx = 1 } else if(d < hw * 4 + hd * 2) { x = hw - (d - hw * 2 - hd * 2); z = -hd; nz = -1 } else { x = -hw; z = -hd + (d - hw * 4 - hd * 2); nx = -1 } return [x + nx * e, z + nz * e] }
    const S = 56, FILAS = 21; for(let f = 0; f < FILAS; f++) { const P = [], panza = Math.sin((f + 0.5) / FILAS * Math.PI) * 0.03; for(let i = 0; i < S * 2; i++) { const [x, z] = borde(i / (S * 2) % 1, panza + (i % 2 ? 0 : ((i / 2 + f) % 2 ? 0.02 : -0.02))); P.push(new THREE.Vector3(x, 0.08 + f * (H - 0.12) / FILAS, z)) } mimbre.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true, 'catmullrom', 0.4), S * 3, 0.021, 5, true)) }
    for(let i = 0; i < S; i++) { const [x, z] = borde(i / S, 0); mimbre.push(new THREE.CylinderGeometry(0.012, 0.012, H, 5).translate(x, H / 2, z)) } mimbre.push(new THREE.BoxGeometry(hw * 2, 0.05, hd * 2).translate(0, 0.05, 0))
    const filo = (y, r) => { const P = []; for(let i = 0; i < 48; i++) { const [x, z] = borde(i / 48, 0.005); P.push(new THREE.Vector3(x, y, z)) } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 120, r, 8, true) }, cuero = [filo(H, 0.052), filo(0.07, 0.036)], cuerda = [], hierro = [], saco = []
    const Y = BOCA - 0.05; for(const [x, z] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) { const a = Math.atan2(x, z); cuerda.push(tubo([[x, 0.3, z], [x, H, z], [x * 0.82, 2.35, z * 0.86], [Math.sin(a) * 0.93, Y, Math.cos(a) * 0.93]], 0.017, 14, 6)); for(const e of [-0.42, 0.42]) cuerda.push(tubo([[x * 0.82, 2.35, z * 0.86], [Math.sin(a + e) * 0.95, Y, Math.cos(a + e) * 0.95]], 0.01, 4, 5)); hierro.push(tubo([[x * 0.86, 2.16, z * 0.9], [x * 0.4, 2.2, z * 0.4], [0, 2.22, 0]], 0.014, 8, 6)) }
    // el hornillo de carbón, colgado sobre las cabezas, y las sacas de lastre por fuera
    hierro.push(new THREE.CylinderGeometry(0.26, 0.17, 0.26, 18, 1, true).translate(0, 2.32, 0), new THREE.CircleGeometry(0.17, 18).rotateX(-Math.PI / 2).translate(0, 2.2, 0), new THREE.TorusGeometry(0.26, 0.014, 6, 24).rotateX(Math.PI / 2).translate(0, 2.45, 0), new THREE.TorusGeometry(0.2, 0.01, 6, 20).rotateX(Math.PI / 2).translate(0, 2.27, 0)); for(let i = 0; i < 10; i++) { const a = i / 10 * 6.283; hierro.push(new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5).translate(Math.sin(a) * 0.29, 2.55, Math.cos(a) * 0.29)) }
    for(const [x, z, r] of [[-0.5, hd + 0.13, 0], [0.5, hd + 0.13, 0.2], [-0.5, -hd - 0.13, 0.1], [0.5, -hd - 0.13, 0], [hw + 0.13, 0.2, 1.57], [-hw - 0.13, -0.2, 1.57]]) { const g = new THREE.LatheGeometry([[0, -0.2], [0.09, -0.19], [0.125, -0.1], [0.12, 0.03], [0.085, 0.13], [0.03, 0.17], [0.05, 0.23], [0, 0.22]].map(p => new THREE.Vector2(...p)), 14); g.rotateY(r).translate(x, 0.66, z); saco.push(g); cuerda.push(tubo([[x, 0.84, z], [x * 0.97, 1.02, z * 0.97], [x * 0.9, H + 0.05, z * 0.9]], 0.007, 6, 4)) }
    const brasa = new THREE.SphereGeometry(0.2, 14, 8, 0, 6.3, 0, 1.4).scale(1, 0.45, 1).translate(0, 2.36, 0), junta = (l) => mergeGeometries(l.map(g => g.index ? g.toNonIndexed() : g))
    return kit = { velas, red: junta(red), cesta: [[junta(mimbre), fromLibrary('drift', { repeat: 0.6, color: '#c79a5e' })], [junta(cuero), new THREE.MeshStandardNodeMaterial({ color: '#4a2817', roughness: 0.62 })], [junta(cuerda), fromLibrary('tela', { repeat: 2, color: '#b3935f' })], [junta(hierro), fromLibrary('iron')], [junta(saco), fromLibrary('tela', { repeat: 2, color: '#b39a6e' })]], brasa, cuerda: fromLibrary('tela', { repeat: 3, color: '#b3935f' }) }
}
// un globo entero. infla(k): de tirado en el suelo a lleno · fuego: 0 a 1
export class Globo
{
    constructor(scene, tono = 0, flame = null)
    {
        const K = piezas(), g = this.group = new THREE.Group(), vivo = (geo, mat, sombra = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sombra; m.receiveShadow = true; m.userData.live = true; mat.userData.live = true; return m }; this.fuego = uniform(0); this.x = this.z = this.y = this.yaw = 0
        const lona = fromLibrary('tela', { vertexColors: true, side: THREE.DoubleSide }); lona.roughness = 0.8; lona.name = 'vela'; lona.userData.snow = false; const h = positionLocal.y.div(ALTO), luz = float(1).sub(h.smoothstep(0, 0.85)).mul(this.fuego.mul(1.5).add(0.05)); lona.emissiveNode = vertexColor().rgb.mul(texture(lona.map, uv()).rgb).mul(color('#ffb060')).mul(luz)
        const brasa = new THREE.MeshStandardNodeMaterial({ color: '#2a120a', roughness: 1 }); brasa.emissiveNode = color('#ff5a14').mul(this.fuego.mul(5).add(0.7)); this.vela = new THREE.Group(); this.vela.position.y = BOCA; this.vela.add(vivo(K.velas[tono % 4], lona), vivo(K.red, K.cuerda, false)); this.cesta = new THREE.Group(); for(const [a, m] of K.cesta) this.cesta.add(vivo(a, m)); this.cesta.add(vivo(K.brasa, brasa, false))
        this.llama = new THREE.Group(); if(flame) for(const a of [0, 1.05, 2.1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5), flame); q.position.y = 3.05; q.rotation.y = a; q.renderOrder = 6; q.userData.live = true; this.llama.add(q) } g.add(this.vela, this.cesta, this.llama); this.llama.visible = false; scene.add(g); this.t = Math.random() * 9
    }
    infla(k) { this.k = k; this.vela.visible = k > 0.02; const e = suave(k); this.vela.scale.set(0.62 + e * 0.38, 0.06 + e * 0.94, 0.62 + e * 0.38); this.vela.position.y = BOCA * Math.max(0.12, e); this.vela.position.x = (1 - e) * 4.4; this.vela.rotation.z = -(1 - e) * 0.3; this.vela.visible = k > 0.02 }
    pon(x, y, z, yaw, lx = 0, lz = 0) { this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.group.position.set(x, y, z); this.group.rotation.set(lx, yaw, lz, 'YXZ') }
    // se mece sola cuando está posada
    vive(dt, soplo = 0) { this.t += dt; const q = Math.sin(this.t * 0.5) * 0.012, f = this.fuego, w = Math.max(soplo, 0); f.value += (w - f.value) * Math.min(1, dt * 7); this.vela.rotation.x = q; if(this.k === undefined || this.k >= 1) this.vela.rotation.z = Math.sin(this.t * 0.37 + 1) * 0.012; this.llama.visible = f.value > 0.12; this.llama.scale.set(0.7 + f.value * 0.4, 0.3 + f.value * 0.75, 0.7 + f.value * 0.4); this.llama.position.y = (1 - this.llama.scale.y) * 2.4 }
    fuera() { this.group.removeFromParent() }
}

export class Globos
{
    constructor({ scene, colliders, player, rig, vida, pueblos, bosque, relieve, pradera, desbroce, mask, mapa, ui, sound, vapour, trabajos, gente, viajes, paneles })
    {
        Object.assign(this, { scene, colliders, player, rig, vida, pueblos, bosque, relieve, pradera, desbroce, mask, mapa, ui, sound, vapour, trabajos, gente, viajes, paneles }); this.vistas = new Map(); this.reloj = 0; this.d.globos ??= []; this.d.ng ??= 0
    }
    get d() { return this.pueblos.d } get lista() { return this.d.globos } get hechas() { return this.lista.filter(g => g.p >= 1) }
    guarda() { this.pueblos.guarda() }
    // ── construir una estación
    pueblo(x, z) { let best = null, d = 1e9; for(const s of this.pueblos.mios) { if(!this.pueblos.de(s.id).gente) continue; const e = Math.hypot(s.x - x, s.z - z); if(e < d) { d = e; best = s } } return { s: best, km: d / 1000 } }
    // lo que cuesta llevar allí el material, y lo que se arriesga
    porte(x, z) { const { s, km } = this.pueblo(x, z), lejos = Math.max(0, km - 0.45), P = this.pueblos, guardia = s ? (P.de(s.id).tareas.guardia ?? 0) * (P.tiene(P.de(s.id), 'cuartel') ? 2 : 1) : 0; return { s, km, dinero: Math.round(lejos * 95), turnos: Math.round(GLOBO.turnos * (1 + lejos * 0.08)), riesgo: lejos < 0.3 ? 0 : clamp(0.08 + lejos * 0.025, 0, 0.45) * (guardia >= 3 ? 0.4 : 1) } }
    cabe(x, z, rot)
    {
        if(this.lista.some(g => Math.hypot(g.x - x, g.z - z) < 60)) return { y: this.player.terrain(x, z, 400), no: 'Ya hay una estación de globos al lado' }; const { s, km } = this.pueblo(x, z), casa = s && km < 0.2 ? s : null; return this.pueblos.cabe({ id: 'globo', x, z, hogar: valley(x, z), ciudad: Math.hypot(x - 750, z + 25) < 150, calles: casa?.calles ?? [] }, 'globo', x, z, rot)
    }
    nueva(x, z)
    {
        const P = this.pueblos; if(this.lista.length >= TOPE) return `Con ${TOPE} estaciones ya se llega a todas partes`; if(!P.mios.some(s => P.de(s.id).gente)) return 'No hay quien la levante'
        const valida = (a, b, r) => this.cabe(a, b, r); let p = null; for(let d = 0; d < 130 && !p; d += 9) for(let a = 0; a < (d ? 6.2 : 0.1) && !p; a += 0.6) { const X = x + Math.sin(a) * (d + 9), Z = z + Math.cos(a) * (d + 9), r = Math.round(Math.atan2(x - X, z - Z) / 0.2618) * 0.2618; if(!valida(X, Z, r).no) p = { x: X, z: Z, rot: r } } p ??= { x, z, rot: 0 }; this.bosque.siembra(new THREE.Vector3(p.x, 0, p.z), true); this.bosque.at = null
        const tono = this.d.ng % 4, pieza = { ...p, hw: GLOBO.hw, hd: GLOBO.hd, alto: 19, valida, maqueta: () => this.maqueta(tono) }, texto = (q) => { const o = this.porte(q.x, q.z); return o.riesgo ? `A ${o.km.toFixed(1).replace('.', ',')} km de ${o.s.nombre}. Llevar allí el material cuesta ${o.dinero} $ más, y cada noche hay un ${Math.round(o.riesgo * 100)} % de peligro de que asalten los carros.` : `Junto a ${o.s.nombre}: el material se lleva sin gastar más.` }
        this.paneles.plano3.abre({ titulo: 'Estación de globos', texto, lejos: 62, hasta: 900, pieza, hacer: (q) => this.empieza(q, tono) }); return null
    }
    empieza(q, tono)
    {
        const v = this.cabe(q.x, q.z, q.rot); if(v.no) return v.no; const o = this.porte(q.x, q.z), r = (n) => Math.round(n * 100) / 100, cerca = o.km < 0.6 && !this.lista.some(g => g.nombre === `Globos de ${o.s.nombre}`), sitio = this.pueblos.sitios.filter(s => Math.hypot(s.x - q.x, s.z - q.z) < 900 && this.pueblos.visto(s.id))[0]
        const g = { id: 'g' + ++this.d.ng, nombre: cerca ? `Globos de ${o.s.nombre}` : sitio && !this.lista.some(g => g.nombre === `Globos de ${sitio.nombre}`) ? `Globos de ${sitio.nombre}` : `Puesto de globos ${this.d.ng}`, x: r(q.x), z: r(q.z), y: r(v.y), r: r(q.rot), c: tono, p: 0.004, porte: o.dinero }; this.lista.push(g); this.ensena(g); this.guarda(); const s = this.pueblos.de(o.s.id); return s.tareas.obra ? `Los albañiles de ${o.s.nombre} se ponen a ello` : 'Terreno marcado. Pon albañiles, o acércate y clava tú'
    }
    quita(g) { const q = this.vistas.get(g.id); if(q) { q.group.removeFromParent(); this.colliders.remove(q.solids); q.globo.fuera(); if(q.segado) this.desbroce.pon(q.segado, true); this.vistas.delete(g.id) } this.lista.splice(this.lista.indexOf(g), 1); this.guarda(); return 'Desmontada' }
    // un poco de obra: con su material, su dinero y, si está lejos, el porte. Devuelve lo que falta
    avanza(g, turnos) { const o = this.porte(g.x, g.z), k = Math.min(1 - g.p, turnos / o.turnos), no = gastar(this.vida, GLOBO.material, k, (GLOBO.dinero + g.porte) * k); if(no) { if(g.falta !== no) { g.falta = no; this.aviso?.(`${g.nombre}: la obra se para, falta ${no}`) } return no } g.falta = null; g.p = Math.min(1, g.p + k); if(g.p > 0.9999) { g.p = 1; this.aviso?.(`${g.nombre}: lista para volar`); this.sound?.gleam?.(); this.guarda() } this.ensena(g); return null }
    // los albañiles que quedan libres en el pueblo más cercano
    trabaja(s, turnos) { const g = this.lista.find(g => g.p < 1 && this.pueblo(g.x, g.z).s === s); if(g) this.avanza(g, turnos) }
    amanece()
    {
        const D = this.d; for(const g of this.lista) if(g.p > 0.05 && g.p < 1 && !this.pueblos.sinSustos && Math.random() < this.porte(g.x, g.z).riesgo) { g.p = Math.max(0.01, g.p - 0.1); this.aviso?.(`Asaltan los carros camino de ${g.nombre}: se pierde parte del material`); this.ensena(g) }
        if(D.globo && D.globo.hasta <= D.dia && !this.vuelo) { this.aviso?.('El globo que te esperaba se ha vuelto a su estación'); this.sube = 0 }
    }

    // ── lo que se ve
    // caseta con su ventanilla, brasero, sacas, postes de amarre y manga de viento
    caseta(k, h)
    {
        const tab = stuff('planks'), viga = stuff('beam'), pal = stuff('log_side'), teja = stuff('shingles'), osc = stuff('planks_dark'), X = -4.6, Z = -3.6, W = 3.2, D = 2.6, y0 = h(X, Z) + 0.22, y = y0 + 0.06
        k.at(X, 0, Z, 0.35, () =>
        {
            for(const u of [-1, 1]) for(const v of [-1, 1]) { k.stone(stuff('stone'), 0.5, 0.5, 0.5, u * W / 2, y0 - 0.32, v * D / 2); k.box(viga, 0.14, 2.35 + (v < 0 ? 0 : 0.35), 0.14, u * W / 2, y + 1.17 + (v < 0 ? 0 : 0.17), v * D / 2, { bevel: 0.012 }) } for(let i = 0; i < 11; i++) k.box(tab, W / 11 - 0.008, 0.05, D + 0.5, -W / 2 + (i + 0.5) * W / 11, y, 0.12, { shade: k.R(0.7, 1), bevel: 0.006 })
            const pared = (x0, z0, x1, z1, alto, hueco) => { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.round(l / 0.19), a = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2; for(let i = 0; i < n; i++) { const t = (i + 0.5) / n, u = (t - 0.5) * l, q = typeof alto === 'function' ? alto(t) : alto, pon = (a0, a1) => k.box(tab, l / n - 0.006, a1 - a0, 0.035, x0 + (x1 - x0) * t, y + (a0 + a1) / 2, z0 + (z1 - z0) * t, { ry: a, shade: k.R(0.72, 1.06), rz: k.R(-0.004, 0.004), bevel: 0.005 }); if(hueco && u > hueco[0] && u < hueco[1]) { if(hueco[2] > 0.05) pon(0, hueco[2]); if(hueco[3] < q) pon(hueco[3], q) } else pon(0, q) } }
            pared(-W / 2, -D / 2, W / 2, -D / 2, 2.3); pared(-W / 2, D / 2, -W / 2, -D / 2, t => 2.66 - t * 0.36); pared(W / 2, -D / 2, W / 2, D / 2, t => 2.3 + t * 0.36, [-0.5, 0.35, 0, 2.0]); pared(-W / 2, D / 2, W / 2, D / 2, 2.66, [-1.15, 0.85, 1.02, 2.12])
            k.box(osc, 2.25, 0.06, 0.5, -0.15, y + 1.05, D / 2 + 0.16, { bevel: 0.012 }); for(const u of [-1.2, 0.9]) k.box(viga, 0.07, 1.16, 0.08, u, y + 1.57, D / 2 + 0.03); k.box(viga, 2.2, 0.08, 0.09, -0.15, y + 2.15, D / 2 + 0.03); for(const u of [-1, 0.7]) k.log(viga, [u, y + 0.6, D / 2 + 0.03], [u, y + 1.02, D / 2 + 0.34], 0.026, { sides: 6 })
            // tejado a un agua, con alero sobre la ventanilla
            const largo = D + 1.25, ang = Math.atan2(0.36, D), alt = (z) => y + 2.48 + (z / D) * 0.36; for(const u of [-1.7, -0.6, 0.6, 1.7]) k.box(viga, 0.07, 0.1, largo, u, alt(0.14) + 0.06, 0.14, { rx: -ang }); for(let f = 0; f < 10; f++) for(let i = 0; i < 15; i++) { const z = -D / 2 - 0.42 + f * largo / 10 + 0.18; k.box(teja, 0.25, 0.022, 0.46, -1.87 + (i + (f % 2) * 0.5) * 0.257, alt(z) + 0.15 + k.R(0, 0.008), z, { rx: -ang - 0.05, shade: k.R(0.62, 1.05), bevel: 0.004 }) }
            k.box(osc, 0.5, 0.9, 0.42, 0.9, y + 0.48, -0.8); k.log(viga, [-1.1, y + 0.03, -0.7], [-1.1, y + 0.75, -0.7], 0.24, { sides: 14 })
        })
        // sacas de carbón y de lastre, leña y un barril
        const saca = stuff('tela'); for(const [x, z, s] of [[-2.2, -4.7, 1], [-1.65, -4.9, 0.92], [-1.95, -4.3, 0.85], [-1.9, -4.7, 0.9]]) k.stone(saca, 0.55 * s, 0.62 * s, 0.46 * s, x, h(x, z) + 0.26 * s + (z === -4.7 && s < 1 ? 0.42 : 0), z, { shade: 0.8, tint: [0.5, 0.36, 0.2] }); for(let r = 0; r < 3; r++) for(let i = 0; i < 6 - r; i++) k.log(pal, [-6.6, h(-6.2, 0.2) + 0.1 + r * 0.17, -0.5 + (i + r / 2) * 0.2], [-5.7, h(-6.2, 0.2) + 0.1 + r * 0.17, -0.5 + (i + r / 2) * 0.2], 0.088, { sides: 8 }); k.log(viga, [-2.9, h(-2.9, -1.7) - 0.02, -1.7], [-2.9, h(-2.9, -1.7) + 0.78, -1.7], 0.27, { sides: 16, taper: 0.97 }); for(const q of [0.12, 0.4, 0.68]) k.put(stuff('iron'), new THREE.TorusGeometry(0.276, 0.013, 5, 24), -2.9, h(-2.9, -1.7) + q, -1.7, { rx: Math.PI / 2 })
        // estacas de amarre con su cuerda, y la tarima de subir
        for(const [x, z] of [[4.2, 4.2], [-4, 4.4], [4.4, -3.6], [-1.5, -3]]) { const g = h(x, z); k.log(pal, [x, g - 0.4, z], [x + Math.sign(x) * 0.12, g + 0.62, z + Math.sign(z) * 0.12], 0.075, { sides: 9 }); const a = Math.hypot(x, z), e = [x / a * 0.95, h(0, 0) + 0.95, z / a * 0.78]; for(let i = 0; i < 6; i++) { const L = (t) => [x + (e[0] - x) * t, g + 0.5 + (e[1] - g - 0.5) * t - Math.sin(t * Math.PI) * 0.16, z + (e[2] - z) * t]; k.log(stuff('rope'), L(i / 6), L((i + 1) / 6), 0.016, { sides: 5, taper: 1 }) } }
        const b = h(0, 1.6); for(let i = 0; i < 3; i++) { k.box(osc, 1, 0.05, 0.3, 0, b + 0.2 + i * 0.19, 1.86 - i * 0.24, { shade: k.R(0.75, 1), bevel: 0.008 }) } for(const u of [-0.42, 0.42]) k.box(viga, 0.06, 0.09, 0.95, u, b + 0.24, 1.6, { rx: 0.66 })
        // el mástil de la manga
        const m = h(5.4, 0.6); k.log(pal, [5.4, m - 0.6, 0.6], [5.4, m + 5.6, 0.6], 0.075, { sides: 10, taper: 0.7 }); k.put(stuff('iron'), new THREE.TorusGeometry(0.24, 0.014, 6, 22), 5.4, m + 5.5, 0.9, {}); return { caseta: [X, Z], mastil: m }
    }
    manga(m) { const P = []; for(let i = 0; i <= 10; i++) P.push(new THREE.Vector2(0.24 - i * 0.012, i * 0.17)); const g = new THREE.LatheGeometry(P, 16); g.rotateX(Math.PI / 2); const c = new Float32Array(g.attributes.position.count * 3); for(let i = 0; i < c.length / 3; i++) { const on = Math.floor((i % 11) / 2) % 2; c.set(on ? [0.75, 0.68, 0.52] : [0.5, 0.09, 0.05], i * 3) } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const mat = fromLibrary('tela', { vertexColors: true, side: THREE.DoubleSide }), o = new THREE.Mesh(g, mat); mat.userData.live = o.userData.live = true; o.castShadow = true; o.position.set(5.4, m + 5.5, 0.9); return o }
    maqueta(tono) { const g = new THREE.Group(), k = new Mason(31), a = this.caseta(k, () => 0); k.build(g, { distance: 0 }); g.add(this.manga(a.mastil), this.letrero('GLOBOS')); const b = new Globo(this.scene, tono); b.group.removeFromParent(); b.infla(1); b.llama.visible = false; b.pon(0, 0.06, 0, 0); g.add(b.group); return g }
    letrero(t) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.52, 0.05), new THREE.MeshStandardNodeMaterial({ map: signTexture(t.toUpperCase(), { width: 1024, height: 197, bg: '#6b1f1a', fg: '#f3dfae', font: `${t.length > 18 ? 62 : t.length > 11 ? 78 : 116}px Rye, Georgia, serif` }), roughness: 0.75 })); m.castShadow = true; const c = Math.cos(0.35), s = Math.sin(0.35), z = 1.72; m.position.set(-4.6 + z * s, 3.62, -3.6 + z * c); m.rotation.y = 0.35; m.userData.propio = true; return m }
    ensena(g)
    {
        let q = this.vistas.get(g.id); if(!q)
        {
            const c = Math.cos(g.r), n = Math.sin(g.r), at = (x, z) => ({ x: g.x + x * c + z * n, z: g.z - x * n + z * c }), T = (x, z) => { const p = at(x, z); return this.player.terrain(p.x, p.z, 400) }
            q = { solids: [] }; if(valley(g.x, g.z)) { q.segado = this.desbroce.dentro(g.x, g.z, g.r, 7.5, 7.5, 1); this.desbroce.pon(q.segado, false); this.mask?.pela?.(g.x, g.z, 6); this.pueblos.tala({ x: g.x, z: g.z }) } else { despeja(g.x, g.z, 12); pela(g.x, g.z, 6.5); this.bosque.rehaz(g.x, g.z, 14); this.relieve.rehaz(g.x, g.z, 14); this.pradera.centro = null }
            const o = q.group = new THREE.Group(); o.position.set(g.x, 0, g.z); o.rotation.y = g.r; this.scene.add(o); const k = new Mason(31), y = T(0, 0), a = this.caseta(k, T); q.mallas = k.build(o, { distance: 0 }); for(const m of q.mallas) { m.userData.live = true; this.ordena(m.geometry) } q.manga = this.manga(a.mastil); q.cartel = this.letrero(g.nombre); q.cartel.position.y += T(-4.6, -3.6); o.add(q.manga, q.cartel); q.globo = new Globo(this.scene, g.c, this.trabajos.flame); q.y = y + 0.06; q.globo.pon(g.x, q.y, g.z, g.r)
            const p = at(-4.6, -3.6); q.caseta = { x: p.x, z: p.z, hw: 1.75, hd: 1.5, rot: g.r + 0.35, off: true }; q.cesta = { x: g.x, z: g.z, hw: 1, hd: 0.84, rot: g.r, top: q.y + 1.1, off: true }; const m = at(5.4, 0.6), b = at(-2.9, -1.7); q.solids.push(q.caseta, q.cesta); this.colliders.boxes.push(q.caseta, q.cesta); for(const [w, r] of [[m, 0.1], [b, 0.3]]) { const s = { ...w, r }; this.colliders.circles.push(s); q.solids.push(s) } q.taquilla = at(-4, -1.1); this.vistas.set(g.id, q)
        }
        // primero la caseta, tabla a tabla; luego la cesta, y al final se infla la vela
        const v = clamp(g.p / 0.72, 0, 1); for(const m of q.mallas) { const n = m.geometry.index.count; m.geometry.setDrawRange(0, Math.floor(n / 3 * (0.04 + v * 0.96)) * 3) } q.cartel.visible = q.manga.visible = g.p > 0.72; q.globo.cesta.visible = g.p > 0.78; q.globo.infla(clamp((g.p - 0.84) / 0.16, 0, 1)); q.caseta.off = g.p < 0.3; q.cesta.off = g.p < 0.78
    }
    // de abajo arriba, para que la obra vaya subiendo
    ordena(g) { const P = g.attributes.position, I = g.index.array, n = I.length / 3, y = new Float32Array(n); for(let i = 0; i < n; i++) y[i] = P.getY(I[i * 3]) + P.getY(I[i * 3 + 1]) + P.getY(I[i * 3 + 2]); const o = Array.from({ length: n }, (_, i) => i).sort((a, b) => y[a] - y[b]), out = new I.constructor(I.length); o.forEach((k, i) => { for(let j = 0; j < 3; j++) out[i * 3 + j] = I[k * 3 + j] }); g.setIndex(new THREE.BufferAttribute(out, 1)) }
    // el globo que espera donde se quiso bajar
    posa(e) { if(!this.libre) { this.libre = new Globo(this.scene, e.c ?? 0, this.trabajos.flame); this.libre.infla(1); this.cajon = { x: 0, z: 9000, hw: 1, hd: 0.84, rot: 0, top: 0, off: true }; this.colliders.boxes.push(this.cajon) } this.libre.pon(e.x, e.y, e.z, e.r); Object.assign(this.cajon, { x: e.x, z: e.z, rot: e.r, top: e.y + 1.1, off: false }); this.libre.group.visible = true }
    recoge() { this.libre?.fuera(); this.libre = null; if(this.cajon) { this.colliders.remove([this.cajon]); this.cajon = null } }
    async load() { for(const g of this.lista) { this.ensena(g); await 0 } if(this.d.globo) this.posa(this.d.globo) }

    // ── volar
    // desde dónde se puede salir: una estación acabada o el globo que espera
    aqui(p = this.player.position) { const e = this.d.globo; if(e && this.sube === undefined && Math.hypot(e.x - p.x, e.z - p.z) < 3.4) return { ...e, nombre: 'aquí', suelto: true }; for(const g of this.lista) if(g.p >= 1) { const q = this.vistas.get(g.id); if(q && (Math.hypot(g.x - p.x, g.z - p.z) < 3 || Math.hypot(q.taquilla.x - p.x, q.taquilla.z - p.z) < 1.8)) return g } return null }
    precio(a, b, campo) { const km = Math.hypot(a.x - b.x, a.z - b.z) / 1000, alto = sample(b.x, b.z); return Math.round((campo ? 15 + km * 11 : 6 + km * 5) * (campo && alto > 260 ? 1.3 : 1)) }
    tarda(d) { return Math.min(130, 20 + Math.sqrt(d) * 0.68) }
    // un claro donde bajar, lo más cerca posible de donde se ha dicho
    claro(x, z)
    {
        const T = (a, b) => this.player.terrain(a, b, 900); for(let d = 0; d < 170; d += 8) for(let a = 0; a < (d ? 6.2 : 0.1); a += d ? Math.max(0.3, 9 / d) : 1) { const X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d, y = T(X, Z); if(shore(X, Z) < 14 || y < -0.3) continue; let mal = false; for(let b = 0; b < 6.2 && !mal; b += 0.785) for(const r of [2.4, 5]) { const u = X + Math.cos(b) * r, w = Z + Math.sin(b) * r, h = T(u, w), ag = waterAt(u, w); if(Math.abs(h - y) > r * 0.32 || ag !== null && ag > h - 0.2) { mal = true; break } }
            if(!mal && valley(X, Z)) mal = this.gente.roads?.nearest(X, Z, 4) >= 0 || [-4, 0, 4].some(u => [-4, 0, 4].some(w => this.colliders.near(X + u, Z + w).some(o => !o.off && !o.soft && Math.hypot(Math.max(0, Math.abs(o.x - X) - (o.hw ?? o.r)), Math.max(0, Math.abs(o.z - Z) - (o.hd ?? o.r))) < 3))); if(!mal && !valley(X, Z)) mal = this.colliders.near(X, Z).some(o => !o.off && o.hw && Math.hypot(o.x - X, o.z - Z) < Math.max(o.hw, o.hd) + 3) || this.lista.some(g => Math.hypot(g.x - X, g.z - Z) < 16); if(!mal) return { x: X, z: Z, y } } return null
    }
    elige(de)
    {
        const otras = this.hechas.filter(g => g !== de && g.id !== de.id), t = (n, s) => `${n} $ · unos ${Math.round(s)} segundos de vuelo`
        this.mapa.elige({ titulo: '¿A dónde vamos?', ayuda: otras.length ? 'Pulsa otra estación (sale barato) o cualquier punto del mapa. Si bajas en medio de la nada, el globo te espera hasta el día siguiente.' : 'Pulsa cualquier punto del mapa. El globo te espera allí hasta el día siguiente. Entre estaciones sale mucho más barato.', si: 'Volar', sitios: otras.map(g => ({ ...g, n: g.nombre })), de, mira: (x, z, g) =>
        {
            const d = Math.hypot(x - de.x, z - de.z), c = this.precio(de, { x, z }, !g), llega = this.vida.dinero >= c; if(!g && (shore(x, z) < 14 || (waterAt(x, z) ?? -99) > sample(x, z))) return { no: 'Ahí hay agua: no se puede bajar' }; if(d < 90) return { no: 'Eso está aquí al lado: se va andando' }
            return { t: `${g ? g.nombre : 'Bajar en el campo'}: ${(d / 1000).toFixed(1).replace('.', ',')} km · ${t(c, this.tarda(d))}`, no: llega ? null : `Cuesta ${c} $ y no los llevas` }
        }, hacer: (x, z, g) => this.sal(de, g ?? { x, z }, !!g) })
    }
    sal(de, a, estacion)
    {
        let fin; if(estacion) { const q = this.vistas.get(a.id); fin = { x: a.x, z: a.z, y: q.y, r: a.r } } else { this.bosque.siembra(new THREE.Vector3(a.x, 0, a.z), true); this.bosque.at = null; const c = this.claro(a.x, a.z); if(!c) return 'Por ahí no hay un claro donde bajar'; fin = { ...c, y: c.y + 0.05, r: Math.atan2(c.x - de.x, c.z - de.z) } }
        const precio = this.precio(de, a, !estacion); if(!this.vida.pay(precio)) return `Cuesta ${precio} $`
        // el camino por el aire: por encima de los montes, subiendo y bajando con calma
        const L = Math.hypot(fin.x - de.x, fin.z - de.z), N = Math.max(12, Math.min(500, Math.ceil(L / 40))), ux = (fin.x - de.x) / L, uz = (fin.z - de.z) / L, comba = Math.min(90, L * 0.05) * (Math.random() < 0.5 ? 1 : -1), P = [], h = []; for(let i = 0; i <= N; i++) { const t = i / N, w = Math.sin(t * Math.PI) * comba, x = de.x + ux * L * t - uz * w, z = de.z + uz * L * t + ux * w; P.push([x, z]); h.push(Math.max(0, sample(x, z))) }
        const v = Math.ceil(420 / (L / N)), m = h.map((_, i) => { let k = 0; for(let j = Math.max(0, i - v); j <= Math.min(N, i + v); j++) k = Math.max(k, h[j]); return k + 58 }), s = m.map((_, i) => { let k = 0, n = 0; for(let j = Math.max(0, i - v); j <= Math.min(N, i + v); j++) { k += m[j]; n++ } return k / n }), y0 = de.suelto ? de.y : this.vistas.get(de.id).y, bajo = Math.min(700, L * 0.36)
        const alto = s.map((y, i) => { const d = i / N * L, k = Math.min(suave(d, -bajo * 0.15, bajo), suave(L - d, -bajo * 0.15, bajo)), base = d < L / 2 ? y0 : fin.y; return Math.max(h[i] + 20, base + 26 + (y - base - 26) * k) }); alto[0] = y0 + 26; alto[N] = fin.y + 26
        const g = new Globo(this.scene, de.c ?? 0, this.trabajos.flame); g.infla(1); g.pon(de.x, y0, de.z, de.r); this.vuelo = { g, de, a: estacion ? a : null, fin, P, alto, L, N, y0, t: 0, T: this.tarda(L), sube: 7, baja: 9, dist: this.rig.targetDistance, giro: Math.atan2(ux, uz), px: de.x, pz: de.z, v: 0 }; if(de.suelto) { this.recoge(); this.d.globo = null } else { this.fuera_(de, true) }
        const J = this.player; J.teleport(de.x, de.z, de.r, y0); J.montura = this.pasajero ??= { globo: true, lleva: (dt, input, wish, st) => this.lleva(dt, st), suelta: () => {}, junto: () => { const v = this.vuelo; return v ? v.de : this.player.position } }; this.rig.lejos = 30; this.rig.targetDistance = 8.5; this.guarda(); this.piloto(g); this.ui.toast('¡Arriba! Rueda para ver más de lejos · E para llegar ya'); return null
    }
    fuera_(g, si) { const q = this.vistas.get(g.id); if(!q) return; q.globo.group.visible = !si; q.cesta.off = si; q.ido = si }
    // el globero, que va contigo
    piloto(c) { if(!this.gente.ready || !this.viajes?.area) return; const p = this.globero ??= this.gente.born(this.viajes.area, { id: 'globero', nombre: 'Aquilino', edad: 51, oficio: 'viajero', sexo: 'm', voz: 'soñadora', avatar: 'Male_Adult_12', libre: false, casa: 0, dye: [0.16, 0.1, 0.07, 0.7] }); Object.assign(p, { phase: 'viaje', awake: true, visit: { left: 0 }, task: {}, greet: 1e9 }); const cart = { near: true, steer: 0, x: c.x, z: c.z, y: c.y, seat: (_, o) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); cart.x = c.x; cart.z = c.z; cart.y = c.y + 0.08; o.x = c.x - 0.45 * k - 0.25 * s; o.z = c.z + 0.45 * s - 0.25 * k; o.rot = c.yaw + 0.9; return o } }; p.trip = { kind: 'carro', cart, seat: 1, set: true }; p.body.play('quieto'); p.body.carry(null); this.puesto = cart }
    // cada fotograma del vuelo: lleva al jugador y a la cámara
    lleva(dt, st)
    {
        const v = this.vuelo, J = this.player; if(!v) { J.montura = null; return } if(!this.ui.isOpen) v.t += dt; const g = v.g, t = v.t, fin = v.sube + v.T + v.baja; let x, z, y, soplo = 0
        if(t < v.sube) { const k = t / v.sube; x = v.de.x; z = v.de.z; y = v.y0 + 26 * k * k * (2 - k); soplo = 1 } else if(t < v.sube + v.T) { const u = (t - v.sube) / v.T, a = 0.12, s = u < a ? u * u / (2 * a) : u > 1 - a ? 1 - a - (1 - u) ** 2 / (2 * a) : u - a / 2, q = s / (1 - a) * v.N, i = Math.min(v.N - 1, Math.floor(q)), f = q - i; x = v.P[i][0] + (v.P[i + 1][0] - v.P[i][0]) * f; z = v.P[i][1] + (v.P[i + 1][1] - v.P[i][1]) * f; const Y = (k) => v.alto[clamp(k, 0, v.N)], a0 = Y(i - 1), a1 = Y(i), a2 = Y(i + 1), a3 = Y(i + 2); y = 0.5 * (2 * a1 + (a2 - a0) * f + (2 * a0 - 5 * a1 + 4 * a2 - a3) * f * f + (3 * a1 - a0 - 3 * a2 + a3) * f * f * f); soplo = y > (v.py ?? y) - 0.01 && Math.sin(t * 0.9) > 0.1 || Math.sin(t * 0.9) > 0.75 ? 1 : 0 } else { const k = clamp((t - v.sube - v.T) / v.baja, 0, 1); x = v.fin.x; z = v.fin.z; y = v.fin.y + 26 * (1 - k) ** 2 * (1 + k * 0.6); soplo = k > 0.55 && k < 0.8 ? 1 : 0 }
        const dx = x - v.px, dz = z - v.pz, vel = Math.hypot(dx, dz) / Math.max(dt, 1e-3); v.v += (Math.min(vel, 60) - v.v) * Math.min(1, dt * 1.2); const mece = Math.sin(t * 0.8) * 0.012, quiere = t >= v.sube + v.T ? v.fin.r : v.giro; let da = ((quiere - g.yaw) % 6.2832 + 9.4248) % 6.2832 - Math.PI; da *= Math.min(1, dt * 0.35); const yb = y - g.y; g.pon(x, y, z, g.yaw + (t > 2 ? da : 0), mece + v.v * 0.0006, Math.cos(t * 0.63) * 0.012); v.px = x; v.pz = z; v.py = y; g.vive(dt, soplo); if(soplo && (this.fuelle = (this.fuelle ?? 0) - dt) < 0) { this.fuelle = 0.5; this.sound?.ready && this.sound.puff({ f: 420, q: 0.5, type: 'lowpass', gain: 0.12, attack: 0.12, decay: 0.6 }) }
        const di = [[1.5, '¡Agárrate, que subimos!'], [v.sube + v.T * 0.3, v.L > 4000 ? 'Desde aquí se entiende la isla, ¿verdad?' : 'No mires si te da apuro. O mira, que es gratis.'], [v.sube + v.T + 1, 'Dobla las rodillas, que tocamos tierra.']][v.dice ?? 0]; if(di && t > di[0]) { v.dice = (v.dice ?? 0) + 1; if(this.globero && t < di[0] + 3) this.gente.say(this.globero, di[1], 4) }
        const s = Math.sin(g.yaw), c = Math.cos(g.yaw); this.rig.carry(p => { p.x += dx; p.y += yb; p.z += dz }, 0); J.position.set(x + 0.42 * c + 0.05 * s, y + 0.08, z - 0.42 * s + 0.05 * c); J.velocity.set(0, 0, 0); J.speed = 0; J.grounded = true; J.fallFrom = J.position.y; J.air = 0; J.heading = g.yaw - 0.35; st.speed = 0
        for(const l of this.lista) { const q = this.vistas.get(l.id); if(q?.ido && l !== v.a && Math.hypot(l.x - x, l.z - z) > 420) this.fuera_(l, false) } if(v.a && Math.hypot(v.a.x - x, v.a.z - z) < 500 && !this.vistas.get(v.a.id).ido) this.fuera_(v.a, true); if(t >= fin) this.baja()
    }
    // tocar tierra: se baja uno por el lado que esté libre
    baja()
    {
        const v = this.vuelo, J = this.player, F = v.fin; this.vuelo = null; J.montura = null; v.g.fuera(); for(const l of this.lista) this.fuera_(l, false); if(this.globero) { this.globero.trip.cart.near = false; this.globero.shows = false }
        if(!v.a) { const e = this.d.globo = { x: F.x, y: F.y, z: F.z, r: F.r, c: v.de.c ?? 0, hasta: this.d.dia + 1 + (this.d.h > 12 ? 1 : 0) }; this.posa(e) } this.rig.lejos = null; this.rig.targetDistance = Math.min(v.dist, 11)
        let to = null; for(const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI, 0.8, -0.8]) { const x = F.x + Math.sin(F.r + a) * 2.5, z = F.z + Math.cos(F.r + a) * 2.5; if(!to || !to.ok) { const p = { x, z }; this.colliders.resolve(p, 0.25, F.y, 0.3); const ok = Math.hypot(p.x - x, p.z - z) < 0.1; if(ok || !to) to = { x, z, a: F.r + a, ok } } } J.teleport(to.x, to.z, to.a, F.y); this.guarda(); this.ui.toast(v.a ? v.a.nombre : 'El globo te espera aquí hasta mañana. Sube otra vez cuando quieras volver')
    }
    async ya()
    {
        const v = this.vuelo; if(!v || this.salta) return; this.salta = true; const velo = document.getElementById('sueno'), espera = (ms) => new Promise(r => setTimeout(r, ms)); velo.classList.add('on'); await espera(1500); if(this.vuelo === v) { this.player.montura = null; this.ir?.(v.fin.x, v.fin.z, v.fin.r); this.player.montura = this.pasajero; v.t = Math.max(v.t, v.sube + v.T + v.baja * 0.62); v.px = v.fin.x; v.pz = v.fin.z; v.g.y = v.fin.y; this.rig.snap = true } await espera(500); velo.classList.remove('on'); this.salta = false
    }
    // ── al lado de una, o en obras
    obra(p) { return this.lista.find(g => g.p < 1 && Math.hypot(g.x - p.x, g.z - p.z) < 9.5) ?? null }
    action()
    {
        if(this.vuelo) return { label: 'Llegar ya', run: () => this.ya() }; const J = this.player, p = J.position; if(J.busy || J.swimming) return null; const a = this.aqui(p); if(a) return { label: a.suelto ? 'Subir al globo' : 'Viajar en globo', run: () => this.elige(a) }
        const o = this.obra(p); if(o) return { label: 'Construir: estación de globos', run: () => this.trabajos.start('obra', { id: 'globo', clip: 'clavar', tool: 'martillo', sound: 'martillo', hit: () => { const no = this.avanza(o, 0.13); return no ?? (o.p >= 1 ? 'fin' : null) } }) }; return null
    }
    update(dt)
    {
        const p = this.player.position; for(const g of this.lista) { const q = this.vistas.get(g.id); if(!q) continue; const d = Math.hypot(g.x - p.x, g.z - p.z), ve = d < 420; if(q.ve !== ve) { q.ve = ve; q.group.visible = ve } if(!q.ido) q.globo.group.visible = d < 3200; if(d < 260 && g.p >= 0.78) { q.globo.vive(dt, g.p >= 1 && Math.sin(q.globo.t * 0.21) > 0.93 ? 0.8 : 0); q.manga.rotation.y = 0.5 + Math.sin(q.globo.t * 0.4) * 0.35; q.manga.rotation.x = 0.28 + Math.sin(q.globo.t * 1.7) * 0.07 } }
        const e = this.d.globo; if(e && this.libre) { if(this.sube !== undefined) { this.sube += dt; this.cajon.off = true; this.libre.pon(e.x + this.sube ** 2 * 0.06, e.y + this.sube ** 2 * 0.35, e.z, e.r); this.libre.vive(dt, 1); if(this.sube > 45) { this.recoge(); this.d.globo = null; this.sube = undefined; this.guarda() } } else this.libre.vive(dt) } else if(this.sube !== undefined) this.sube = undefined
    }
}
