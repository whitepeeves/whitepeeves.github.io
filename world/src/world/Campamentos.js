// El campamento de una obra: junto al camino o la vía que se está haciendo se plantan las tiendas, la lumbre, una fragua de campaña y el banco del
// cantero, y va y viene un carromato con el material desde el pueblo más cercano, o con piedra desde la mina si los mineros la mandan a las obras.
// Cuando el tajo se aleja, se recoge y se planta más adelante. No se guarda: sale de las obras que haya en la partida.
// El material sigue siendo el del almacén; con `vida.porte`, además, el arriero compra en el pueblo lo que vaya a faltar y lo trae.
import * as THREE from 'three/webgpu'
import { texture, uv, float, smoothstep, attribute } from 'three/tsl'
import { stuff } from './mason.js'
import { suelto, corro } from './firme.js'
import { Obrador } from './Talleres.js'
import { pieza } from './tajo.js'
import { eje, aparta, LADO, pedido, turnosDe } from './gran.js'
import { RUTAS, FAENAS } from './calzada.js'
import { caminar } from './gente/Peones.js'
import { HORAS } from './Tierras.js'
import { PORTEADORES } from './gente/vecinos.js'
import { Carreta } from './gente/Carreta.js'
import { COSA, PRECIO, TURNO, rinde } from '../game/Vida.js'

const PI = Math.PI, R = (a, b) => a + Math.random() * (b - a), VER = 250, OCULTO = 140, CARROS = 4
const LEJOS = { camino: 150, via: 230 }          // metros de tajo que atiende un campamento
const CARGA = { piedra: 'piedra', grava: 'piedra', arena: 'sacos', cemento: 'sacos', labrada: 'labrada', madera: 'madera', viga: 'madera', tabla: 'madera', carril: 'carril', lingote: 'barriles', hierro: 'piedra', clavos: 'barriles', carbon: 'sacos' }
const MONTON = { piedra: [-2.6, 2.7], labrada: [2.9, 2.6], madera: [3.2, -1.6], carril: [3.2, -1.6], sacos: [0.5, 3.1], barriles: [-0.9, 3.0] }

// ── piezas: se modelan una vez y se clonan
const MOLDES = {
    // toldo de lona, hogar portátil con su fuelle, yunque en el tocón, tina de templar y carbón
    fragua(o)
    {
        const { k } = o, iron = stuff('ob_forja'), wood = stuff('ob_aserrada'), pole = stuff('log_side')
        for(const [x, z, h] of [[-1.7, -1.5, 2.1], [1.7, -1.5, 2.1], [-1.75, 1.35, 2.65], [1.75, 1.35, 2.65]]) k.log(pole, [x, -0.15, z], [x * 0.98, h + 0.08, z], 0.05, { sides: 8 })
        k.log(pole, [-1.9, 2.1, -1.5], [1.9, 2.12, -1.5], 0.04, { sides: 8 }); k.log(pole, [-1.95, 2.65, 1.35], [1.95, 2.64, 1.35], 0.04, { sides: 8 })
        { const g = new THREE.PlaneGeometry(4.1, 3.4, 22, 16), p = g.attributes.position; for(let i = 0; i < p.count; i++) { const u = p.getX(i), t = p.getY(i) / 3.4 + 0.5, e = Math.abs(u) / 2.05; p.setXYZ(i, u, 2.1 + 0.62 * t - Math.sin(t * PI) * 0.13 * (1 - e * e) - Math.max(0, e - 0.9) * 0.9 + Math.sin(u * 5 + t * 3) * 0.008, -1.78 + t * 3.4) } g.computeVertexNormals(); const b = g.clone(); b.index.array.reverse(); b.computeVertexNormals(); for(const q of [g, b]) k.put(stuff('canvas'), q, 0, 0.04, 0, { uv: { x: 2, y: 1.7 }, shade: 0.95 }) }
        // el hogar: bandeja de hierro sobre patas, con su campana
        k.put(iron, new THREE.CylinderGeometry(0.5, 0.4, 0.16, 26, 1, true), -0.75, 0.76, -0.85); k.put(iron, new THREE.CylinderGeometry(0.42, 0.4, 0.03, 26), -0.75, 0.7, -0.85); k.put(iron, new THREE.TorusGeometry(0.5, 0.018, 6, 30).rotateX(PI / 2), -0.75, 0.84, -0.85); for(let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.log(iron, [-0.75 + Math.cos(a) * 0.36, 0.72, -0.85 + Math.sin(a) * 0.36], [-0.75 + Math.cos(a) * 0.5, 0, -0.85 + Math.sin(a) * 0.5], 0.018, { taper: 1, sides: 7 }) }
        k.put(iron, new THREE.CylinderGeometry(0.1, 0.46, 0.5, 22, 1, true, PI * 0.5, PI), -0.75, 1.1, -0.85, { shade: 0.7 }); for(let i = 0; i < 46; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()) * 0.4, s = k.R(0.05, 0.1); k.stone(stuff('rock'), s, s, s, -0.75 + Math.cos(a) * d, 0.78 + (0.4 - d) * 0.16, -0.85 + Math.sin(a) * d, { tint: [0.13, 0.125, 0.13] }) }
        // soplador de manivela
        k.put(iron, new THREE.CylinderGeometry(0.21, 0.21, 0.12, 24).rotateX(PI / 2), -1.42, 0.86, -0.72); k.log(iron, [-1.42, 0.7, -0.75], [-0.85, 0.66, -0.85], 0.045, { taper: 1 }); k.log(iron, [-1.42, 0.86, -0.64], [-1.42, 0.86, -0.5], 0.014, { taper: 1 }); k.log(iron, [-1.42, 0.86, -0.5], [-1.3, 1.02, -0.5], 0.012, { taper: 1 }); k.log(wood, [-1.3, 1.02, -0.52], [-1.3, 1.02, -0.38], 0.02, { taper: 1 }); for(const e of [-0.12, 0.12]) k.log(iron, [-1.42 + e * 0.6, 0.7, -0.72], [-1.42 + e * 2, 0, -0.72 + e], 0.018, { taper: 1 })
        // yunque
        const ax = 0.45, az = -0.15; k.log(stuff('log_side'), [ax, -0.05, az], [ax, 0.5, az], 0.26, { sides: 16, taper: 0.97 }); k.log(stuff('log_end'), [ax, 0.5, az], [ax, 0.512, az], 0.25, { sides: 16, taper: 1 }); k.box(iron, 0.32, 0.06, 0.22, ax, 0.54, az, { bevel: 0.02 }); k.box(iron, 0.19, 0.12, 0.12, ax, 0.62, az, { bevel: 0.03 }); k.box(iron, 0.42, 0.1, 0.13, ax + 0.03, 0.725, az, { bevel: 0.014, shade: 1.4 }); k.put(iron, new THREE.ConeGeometry(0.058, 0.28, 16).rotateZ(PI / 2), ax - 0.31, 0.73, az, { shade: 1.4 })
        // tina, carbón, y tenazas y herraduras colgadas del palo
        o.barril(1.32, -0.95, 0.27, 0.6); k.put(stuff('ob_forja'), new THREE.CylinderGeometry(0.23, 0.23, 0.01, 22), 1.32, 0.52, -0.95, { shade: 0.35 }); o.carbon(-1.35, 0.6, 0.42, 0.28)
        for(let i = 0; i < 4; i++) { const x = 0.5 + i * 0.2; for(const e of [-0.012, 0.012]) k.log(iron, [x + e, 2.02, -1.44], [x - e * 2.5, 1.55, -1.44], 0.008, { taper: 1, sides: 5 }) } for(let i = 0; i < 5; i++) k.put(iron, new THREE.TorusGeometry(0.055, 0.011, 5, 14, PI * 1.45).rotateZ(-PI * 1.22), -1.2 + i * 0.17, 1.98, -1.44)
    },
    // banco de sillar con el bloque a medio labrar, lascas y herramienta; al lado, borriquetas con una viga empezada
    banco(o)
    {
        const { k } = o, stone = stuff('ob_caliza'), wood = stuff('ob_aserrada')
        for(const e of [-0.4, 0.4]) k.box(stone, 0.3, 0.5, 0.56, e, 0.23, 0, { bevel: 0.03, shade: 0.8 }); k.box(stone, 1.2, 0.15, 0.72, 0, 0.56, 0, { bevel: 0.03, shade: 0.88 }); k.box(stone, 0.58, 0.28, 0.4, 0.12, 0.775, 0, { bevel: 0.012, shade: 1.12, ry: 0.1 }); k.stone(stuff('rock'), 0.36, 0.24, 0.32, -0.36, 0.74, 0.03, { shade: 1.1 })
        k.log(stuff('drift'), [0.5, 0.655, 0.2], [0.3, 0.655, 0.29], 0.017, { sides: 8 }); k.box(stuff('ob_forja'), 0.065, 0.07, 0.13, 0.51, 0.675, 0.19, { ry: 0.4, bevel: 0.01 }); for(let i = 0; i < 3; i++) k.log(stuff('ob_forja'), [-0.1 + i * 0.05, 0.645, 0.24], [-0.14 + i * 0.05, 0.645, 0.33], 0.01, { sides: 6 })
        for(let i = 0; i < 90; i++) { const a = k.R(0, 6.28), d = 0.55 + Math.sqrt(k.rand()) * 0.9, s = k.R(0.025, 0.075); k.stone(stuff('rock'), s * 1.5, s * 0.5, s, Math.cos(a) * d, 0.012, Math.sin(a) * d * 0.8, { shade: k.R(1, 1.45) }) }
        // borriquetas
        k.at(0, 0, 2.6, 0.12, () => { for(const x of [-0.85, 0.85]) { k.box(wood, 0.1, 0.1, 0.9, x, 0.66, 0, { shade: 0.7 }); for(const z of [-0.34, 0.34]) for(const e of [-0.2, 0.2]) k.log(stuff('drift'), [x, 0.66, z], [x + e, -0.03, z * 1.25], 0.032, { sides: 7 }) } k.box(wood, 2.9, 0.2, 0.2, 0.1, 0.81, -0.05, { shade: 0.95, bevel: 0.01 }); k.log(stuff('log_side'), [-1.5, 0.83, 0.26], [1.2, 0.83, 0.24], 0.11, { sides: 12 }); for(let i = 0; i < 50; i++) k.box(wood, 0.05, 0.006, 0.025, k.R(-0.5, 1.4), 0.008, k.R(-0.6, 0.7), { ry: k.R(0, 6), shade: 1.15, bevel: 0.001 }) })
    },
    piedra(o) { const { k } = o; for(let i = 0; i < 74; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()), s = k.R(0.18, 0.4); k.stone(stuff('rock'), s * 1.2, s * 0.85, s, Math.cos(a) * d * 1.05, Math.max(0.06, 0.62 * (1 - d)), Math.sin(a) * d * 0.95, { shade: k.R(0.75, 1.2) }) } },
    labrada(o) { const { k } = o; for(let y = 0; y < 3; y++) for(let i = 0; i < 4 - y; i++) for(let j = 0; j < 2; j++) k.box(stuff('ob_caliza'), 0.52, 0.28, 0.36, (i + y * 0.5 - 1.5) * 0.55, 0.14 + y * 0.285, (j - 0.5) * 0.39, { shade: k.R(0.8, 1.1), bevel: 0.018, ry: k.R(-0.03, 0.03) }) },
    madera(o) { o.pila(0, 0, { w: 0.2, h: 0.17, L: 3.1, cols: 4, rows: 4, gap: 0.03 }) },
    carril(o) { const { k } = o, iron = stuff('iron'); for(const z of [-1.4, 0, 1.4]) k.box(stuff('drift'), 1.1, 0.12, 0.16, 0, 0.06, z); for(let i = 0; i < 7; i++) { const x = -0.45 + i * 0.15; k.box(iron, 0.115, 0.018, 4.4, x, 0.13, 0, { bevel: 0.003 }); k.box(iron, 0.018, 0.1, 4.4, x, 0.19, 0, { bevel: 0.003 }); k.box(iron, 0.06, 0.03, 4.4, x, 0.245, 0, { bevel: 0.006 }) } },
    sacos(o) { const { k } = o, S = [pieza('saco0'), pieza('saco1')]; k.box(stuff('drift'), 1.5, 0.06, 1.0, 0, 0.03, 0, { shade: 0.7 }); if(S[0]) for(let i = 0; i < 11; i++) { const r = i < 6 ? 0 : i < 10 ? 1 : 2, n = r ? i - 6 : i; k.put(stuff('canvas'), S[i % 2], r === 2 ? 0 : (n % (r ? 2 : 3) - (r ? 0.5 : 1)) * 0.47, 0.135 + r * 0.145, r === 2 ? 0 : (Math.floor(n / (r ? 2 : 3)) - 0.5) * 0.46, { ry: PI / 2 + k.R(-0.08, 0.08), uv: { x: 1, y: 1 }, tint: [0.84, 0.76, 0.6] }) } },
    barriles(o) { o.barril(-0.36, 0, 0.25, 0.62); o.barril(0.22, 0.14, 0.25, 0.62); o.barril(-0.05, -0.45, 0.25, 0.62); const { k } = o; k.box(stuff('drift'), 0.6, 0.36, 0.42, 0.62, 0.18, -0.42, { shade: 0.85, ry: 0.2 }) },
    // lo mismo, cargado en la caja del carro (suelo a 1,05 m)
    c_piedra(o) { const { k } = o; for(let i = 0; i < 62; i++) { const x = k.R(-0.62, 0.62), z = k.R(-1.45, 1.05), s = k.R(0.18, 0.34), e = 1 - Math.max(Math.abs(x) / 0.75, Math.abs(z + 0.2) / 1.5) ; k.stone(stuff('rock'), s * 1.15, s * 0.85, s, x, 1.12 + Math.max(0, e) * 0.42 * k.R(0.5, 1), z, { shade: k.R(0.75, 1.2) }) } },
    c_labrada(o) { const { k } = o; for(let y = 0; y < 2; y++) for(let i = 0; i < 5 - y; i++) for(const x of [-0.36, 0.36]) k.box(stuff('ob_caliza'), 0.6, 0.27, 0.42, x, 1.19 + y * 0.275, -1.25 + (i + y * 0.5) * 0.48, { shade: k.R(0.8, 1.1), bevel: 0.018, ry: k.R(-0.03, 0.03) }) },
    c_madera(o) { const { k } = o; for(let y = 0; y < 3; y++) for(let i = 0; i < 6 - y; i++) k.box(stuff('ob_aserrada'), 0.2, 0.18, 3.5 + k.R(-0.12, 0.12), (i - (5 - y) / 2) * 0.225, 1.15 + y * 0.185, -0.72 + k.R(-0.06, 0.06), { shade: k.R(0.75, 1.1), bevel: 0.01 }); for(const z of [-1.2, 0.6]) k.log(stuff('canvas'), [-0.7, 1.63, z], [0.7, 1.63, z], 0.014, { sides: 6, taper: 1 }) },
    c_carril(o) { const { k } = o, iron = stuff('iron'); for(const z of [-1.3, 0.8]) k.box(stuff('drift'), 1.4, 0.1, 0.14, 0, 1.1, z); for(let i = 0; i < 8; i++) { const x = -0.53 + i * 0.15; k.box(iron, 0.115, 0.018, 4.3, x, 1.16, -1.05, { bevel: 0.003 }); k.box(iron, 0.018, 0.1, 4.3, x, 1.22, -1.05, { bevel: 0.003 }); k.box(iron, 0.06, 0.03, 4.3, x, 1.275, -1.05, { bevel: 0.006 }) } },
    c_sacos(o) { const { k } = o, S = [pieza('saco0'), pieza('saco1')]; if(S[0]) for(let i = 0; i < 17; i++) { const r = i < 12 ? 0 : 1, n = r ? i - 12 : i; k.put(stuff('canvas'), S[i % 2], r ? k.R(-0.1, 0.1) + (n % 2 - 0.5) * 0.6 : (n % 2 - 0.5) * 0.74, 1.13 + r * 0.15, -1.3 + (r ? n * 0.44 + 0.2 : Math.floor(n / 2) * 0.45), { ry: k.R(-0.09, 0.09), uv: { x: 1, y: 1 }, tint: [0.84, 0.76, 0.6] }) } },
    c_barriles(o) { for(let i = 0; i < 4; i++) for(const x of [-0.36, 0.36]) o.barril(x, -1.2 + i * 0.66, 0.27, 0.66, 1.05) },
}
const hechos = new Map()
function molde(name) { let g = hechos.get(name); if(!g) { const o = new Obrador(700 + name.length * 13 + name.charCodeAt(0)); g = new THREE.Group(); MOLDES[name](o); o.k.build(g, { distance: 0 }); g.traverse(q => { q.userData.managed = true; if(q.isMesh) q.castShadow = q.receiveShadow = true }); if(!/sacos/.test(name) || pieza('saco0')) hechos.set(name, g) } return g.clone() }

export class Campamentos
{
    constructor({ scene, colliders, player, vida, gente, viajes, animals, port, trabajos, caminos, ferro, tierras, vapour, bosque, noise, camera })
    {
        Object.assign(this, { camera, bosque, noise, scene, colliders, player, vida, gente, viajes, animals, port, trabajos, caminos, ferro, tierras, vapour }); this.list = []; this.carros = []; this.tick = 0; this.hour = null; this.pedidos = []; this.reloj = 0; this.falla = new Map(); this.pisado = []; this.onPay = null
        viajes.corta = (c) => this.corta(c)
    }

    // ── las obras con cuadrilla: dónde va cada una y qué va gastando
    obras()
    {
        const out = []; for(const o of this.vida.obras) if(o.n > 0) { const p = this.caminos.spot(o, 0, 0), q = this.caminos.faena(o); out.push({ o, tipo: 'camino', n: o.n, x: p.x, z: p.z, gasto: Object.keys(q.gasto ?? {}), nombre: RUTAS[o.k].name }) }
        if(this.ferro.ready) for(const t of this.ferro.works) { const n = this.ferro.state(t.i)[1]; if(n > 0) { const p = this.ferro.spot(t, this.ferro.front(t.i).bed, 0); out.push({ o: t, tipo: 'via', n, x: p.x, z: p.z, gasto: ['viga', 'carril', 'piedra', 'clavos'], nombre: 'la vía' }) } } return out
    }
    de(o) { return this.list.find(c => !c.viejo && c.usan?.some(w => w.o === o)) }
    // los que se quedan en el campamento salen de la cuadrilla
    fuera(o) { const c = this.de(o), w = c?.usan[0]; return w?.o === o ? c.gente.length : 0 }

    // ── dónde plantarlo
    libre(x, z, r, v)
    {
        if(!this.trabajos.spot(x, z, r, 0.1)) return false; const near = this.gente.roads.nearest(x, z, r + 1.6); if(near >= 0) return false; if(v && v.closest(x, z).d < r + 1.7) return false
        // ni un tronco dentro, ni de los que aún no han brotado de lejos
        for(let i = Math.floor((x - r - 1) / 32); i <= Math.floor((x + r + 1) / 32); i++) for(let j = Math.floor((z - r - 1) / 32); j <= Math.floor((z + r + 1) / 32); j++) for(const t of this.bosque.trees.get(i * 4096 + j) ?? []) if(Math.hypot(t.x - x, t.z - z) < r + 0.6 + t.scale * 0.4) return false
        for(let i = -r - 4; i <= r + 4; i += 4) for(let j = -r - 4; j <= r + 4; j += 4) for(const o of this.colliders.near(x + i, z + j)) if(!o.moving && !o.led && !o.off && Math.hypot(o.x - x, o.z - z) < r - (o.soft || o.ghost ? 1 : 0) + (o.r ?? Math.max(o.hw, o.hd)) + 0.2 && o.r !== 0) return false
        const g = this.ferro.grid, i = Math.round(x / 4), j = Math.round(z / 4), n = Math.ceil((r + 6) / 4); for(let a = -n; a <= n; a++) for(let b = -n; b <= n; b++) for(const s of g.get((i + a) * 8192 + j + b) ?? []) { const p = eje(s); if(Math.hypot(p.x - x, p.z - z) < r + LADO + aparta(s) + 1) return false }
        if(this.tierras.lots?.some(l => Math.hypot(l.x - x, l.z - z) < r + 9)) return false; return !this.trabajos.sites.some(s => s.camp && Math.hypot(s.camp.x - x, s.camp.z - z) < r + 7 || s.tipo !== 'campo' && Math.hypot(s.x - x, s.z - z) < r + 13)
    }
    // de dónde sale el material: pueblos (y minas propias, si mandan la piedra), del más próximo al más lejano
    origenes(w)
    {
        const near = (l) => l.map(q => ({ ...q, d: Math.hypot(q.x - w.x, q.z - w.z) })).sort((a, b) => a.d - b.d)
        const minas = this.vida.envio ? near(this.trabajos.sites.filter(s => s.tipo === 'mina' && this.vida.peones.includes(s.id)).map(s => ({ x: s.x, z: s.z, nombre: s.nombre, mina: true }))) : []
        return { pueblos: near(this.viajes.hubs.filter(h => h.node >= 0).map(h => ({ x: h.x, z: h.z, nombre: h.area.nombre }))).filter(h => h.d < 1500), minas: minas.filter(m => m.d < 1300) }
    }
    // un camino de carro de allí hasta el tajo, sin pisar lo que está levantado
    ruta(q, w)
    {
        const G = this.gente.roads, T = this.viajes.trazador, end = G.nearest(w.x, w.z, w.tipo === 'via' ? 90 : 30), from = G.nearest(q.x, q.z, 60); if(end < 0 || from < 0) return null
        let way = G.find({ x: G.x[from], z: G.z[from] }, { x: G.x[end], z: G.z[end] }, 1); if(!way) return null; const abierto = this.vida.obras.filter(o => o.f || o.p > 0).map(o => { const l = this.caminos.lot(RUTAS[o.k], o.i); return { x: l.x, z: l.z } }); if(w.tipo === 'camino') abierto.push({ x: w.x, z: w.z })
        const cut = way.findIndex((p, i) => i > 4 && abierto.some(a => Math.hypot(a.x - p.x, a.z - p.z) < 13)); if(cut > 0) way = way.slice(0, cut); if(way.length > 330) way = way.slice(-330); if(way.length < 46) return null
        const v = T.circuit(way); if(!v || v.stuck > v.p.length * 0.02) return null; const s = v.ends[0] - 14, p = v.at(s); v.parada = { x: p.x, z: p.z, yaw: p.yaw }; v.de = q; return v
    }

    // a trocitos: buscar rutas y sitio cuesta, y no debe dar tirones
    *planta(w)
    {
        const { pueblos, minas } = this.origenes(w); let v = null, m = null, corto = null; for(const q of pueblos.slice(0, 5)) { v = this.ruta(q, w); yield; if(!v || Math.hypot(v.parada.x - w.x, v.parada.z - w.z) > 130) v = null; if(v) { if(!corto || v.length > corto.length) corto = v; if(v.length > 380) break } v = null } v = corto; for(const q of minas.slice(0, 2)) { m = this.ruta(q, w); yield; if(m && Math.hypot(m.parada.x - w.x, m.parada.z - w.z) < 130) break; m = null }
        // al lado de donde para el carro; si no hay carro, al lado del tajo
        const c = v?.parada ?? m?.parada ?? w; let best = null; for(let d = 7; d < 62 && !best; d += 3) { for(let k = 0, n = Math.round(d * 1.6); k < n; k++) { const a = k / n * 2 * PI, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if(!this.libre(x, z, 5.4, v ?? m) || m && v && m.closest(x, z).d < 7) continue; for(let j = 0; j < 8; j++) { const b = a + PI / 2 * (j % 2 ? 1 : -1) + (j >> 1) * 0.5, X = x + Math.cos(b) * 9, Z = z + Math.sin(b) * 9; if(this.libre(X, Z, 3.9, v ?? m) && !(m && v && m.closest(X, Z).d < 5.5)) { best = { x, z, X, Z }; break } } if(best) break } yield }
        if(!best) return null; const y = (x, z) => this.player.terrain(x, z, 90), T = this.trabajos
        const camp = T.monta({ x: best.x, z: best.z, y: y(best.x, best.z) }, Math.atan2(c.x - best.x, c.z - best.z)); yield
        const g = new THREE.Group(), rot = Math.atan2(c.x - best.X, c.z - best.Z), Y = y(best.X, best.Z); g.position.set(best.X, Y, best.Z); g.rotation.y = rot; this.scene.add(g); const s = Math.sin(rot), n = Math.cos(rot), at = (x, z) => ({ x: best.X + x * n + z * s, z: best.Z - x * s + z * n })
        const put = (name, x, z, r = 0) => { const q = molde(name); q.position.set(x, 0, z); const p = at(x, z); q.position.y = y(p.x, p.z) - Y; q.rotation.y = r; q.visible = false; g.add(q); return q }
        const o = { w, tipo: w.tipo, x: (best.x + best.X) / 2, z: (best.z + best.Z) / 2, y: Y, rot, camp, patio: g, at, vias: [v, m], cabe: [], gente: [], k: 0, usan: [w], montones: {}, solidos: [], hecho: 0 }
        for(const [q, r] of [[best, 5.6], [{ x: best.X, z: best.Z }, 4.6]]) { const t = new THREE.Mesh(corro(q.x, q.z, r, y, 0.022), this.tierra()); t.receiveShadow = true; t.renderOrder = 1; t.userData.managed = true; this.scene.add(t); (o.suelos ??= []).push(t); (o.corros ??= []).push({ x: q.x, z: q.z, R: r - 0.9, k: 0.86 }) } yield
        o.piezas = [put('fragua', -1.7, -1.5)]; yield; o.piezas.push(put('banco', 1.6, -2.4)); yield
        for(const [id, [x, z]] of Object.entries(MONTON)) { if((id === 'carril') !== (w.tipo === 'via') && /carril|labrada/.test(id)) continue; const q = put(id, x, z, id === 'madera' && w.tipo === 'via' ? 0 : id === 'carril' ? 0.02 : (x * 7 + z * 3) % 0.3); if(id === 'madera' && w.tipo === 'via') q.position.x -= 6.6; o.montones[id] = { g: q, n: 0 }; yield }
        // ascuas del hogar
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), T.flame); f.position.set(-0.75, 1.0, -0.85); f.renderOrder = 6; const f2 = f.clone(); f2.rotation.y = PI / 2; o.fuego = new THREE.Group(); o.fuego.add(f, f2); o.piezas[0].add(o.fuego); o.humo = at(-2.45, -2.35); return o
    }
    // qué se ve según lo que lleven montado (0..1)
    alza(c, k)
    {
        c.k = k; const C = this.colliders, was = C.boxes.length, wc = C.circles.length, ws = C.seats.length; this.trabajos.alza(c.camp, Math.min(1, k * 1.25)); const fr = c.piezas[0], b = c.piezas[1], caja = (x, z, hw, hd, h, r = 0) => C.boxes.push({ ...c.at(x, z), hw, hd, rot: c.rot + r, top: c.y + h })
        if(k > 0.35 && !fr.visible) { fr.visible = true; caja(-2.45, -2.35, 0.5, 0.5, 1.1); caja(-1.25, -1.65, 0.27, 0.27, 0.8); caja(-0.38, -2.45, 0.27, 0.27, 0.6); for(const [x, z] of [[-3.4, -3], [0, -3], [-3.45, -0.15], [0.05, -0.15]]) C.circles.push({ ...c.at(x, z), r: 0.07 }) }
        if(k > 0.6 && !b.visible) { b.visible = true; caja(1.6, -2.4, 0.62, 0.38, 0.65); caja(1.6, 0.2, 1.5, 0.35, 0.92, 0.12) }
        c.solidos.push(...C.boxes.slice(was), ...C.circles.slice(wc), ...C.seats.slice(ws))
        if(k > 0.75) for(const [id, q] of Object.entries(c.montones)) this.apila(c, id, q.n)
    }
    apila(c, id, n) { const q = c.montones[id]; if(!q) return; q.n = Math.max(0, Math.min(3, n)); q.g.visible = q.n > 0.2 && c.k > 0.75; const s = 0.55 + q.n * 0.17; if(/piedra/.test(id)) q.g.scale.setScalar(s); if(q.g.visible && !q.solido) { const p = c.patio.localToWorld(q.g.position.clone()), b = { x: p.x, z: p.z, hw: /madera|carril/.test(id) ? 0.5 : 0.7, hd: /carril/.test(id) ? 2.2 : /madera/.test(id) ? 1.5 : 0.5, rot: c.rot + q.g.rotation.y, top: c.y + 0.55 }; q.solido = b; this.colliders.boxes.push(b); c.solidos.push(b); } if(q.solido) q.solido.off = !q.g.visible }
    quita(c)
    {
        this.colliders.remove(c.solidos); for(const t of c.suelos) { t.removeFromParent(); t.geometry.dispose() } c.patio.removeFromParent(); c.camp.group.removeFromParent(); c.camp.group.traverse(o => { if(o.isMesh && o.userData.propio) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose() } }); this.list.splice(this.list.indexOf(c), 1); this.pisa(); for(const q of this.carros) if(q.camp === c) q.camp = null
    }

    // ── los carros
    *prepara()
    {
        const port = this.port(), V = this.viajes, horses = PORTEADORES.map(() => ({ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 })); this.animals.herd('horse', horses, { distance: 115 }); const herd = this.animals.herds[this.animals.herds.length - 1].items; yield
        for(let i = 0; i < CARROS; i++)
        {
            const p = this.gente.born(V.area, PORTEADORES[i]); Object.assign(p, { task: {}, phase: 'viaje', awake: true, visit: { left: 0 } })
            const c = new Carreta({ scene: this.scene, colliders: this.colliders, trazador: V.trazador, name: 'carretero', model: port.get('carretero'), horse: herd[i], pace: R(2, 2.5), vacia: true }); c.obra = true; c.stopId = 1; c.driver = p; c.people = [p]; p.trip = { kind: 'carro', cart: c, seat: 0 }; c.cargas = {}; c.x = 0; c.z = 9000; V.carts.push(c); this.carros.push(c); yield
        }
        this.listos = true
    }
    lleno(c) { const v = c.via; return c.s < v.ends[0] - 13.5 + (c.stop > 0 && c.last === 0 ? 1.5 : 0) || c.s > v.ends[1] - 14.8 }
    carga(c, tipo) { if(c.tipo === tipo) return; c.tipo = tipo; for(const q of Object.values(c.cargas)) q.visible = false; if(!tipo) return; let g = c.cargas[tipo]; if(!g) { g = c.cargas[tipo] = molde('c_' + tipo); c.group.add(g) } g.visible = true }
    // lo próximo que hace falta traer
    encargo(c, mina) { if(mina) return 'piedra'; const l = [...new Set(c.usan.flatMap(w => w.gasto).map(m => CARGA[m]))]; return l.length ? l[Math.floor(Math.random() * l.length)] : 'sacos' }
    suelta(c) { c.via = null; c.camp = null; c.near = false; c.group.visible = false; c.horse.hidden = true; c.box.off = true; c.x = 0; c.z = 9000; c.d = 999; c.speed = 0; c.people[0].shows = false }
    // no se mete en el trozo levantado
    corta(c) { if(!c.near) return false; const h = c.horse; for(const t of this.caminos.tajos.values()) { const dx = t.l.x - h.x, dz = t.l.z - h.z, a = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw); if(a > -1 && a < 8.5 && Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < 4.5) return true } return false }
    reparte(eye)
    {
        const lejos = (c) => c.d > OCULTO || c.via && c.d > 45 && c.d > (c.via.length > 420 ? OCULTO : 45) && c.stop > 0 && c.last === 1; for(const c of this.carros) if(c.via && (!c.camp || c.camp.viejo) && lejos(c)) this.suelta(c)
        const want = this.list.filter(c => !c.viejo && c.k >= 1 && (c.vias[0] || c.vias[1])).map(c => ({ c, d: Math.hypot(c.x - eye.x, c.z - eye.z) })).filter(q => q.d < 420).sort((a, b) => a.d - b.d).slice(0, 2)
        for(const { c } of want) for(let i = this.carros.filter(q => q.camp === c).length; i < 2; i++)
        {
            const q = this.carros.find(o => !o.via) ?? this.carros.find(o => o.camp && !want.some(k => k.c === o.camp) && lejos(o)); if(!q) return; const otro = this.carros.find(o => o.camp === c), via = c.vias[0] && c.vias[1] ? c.vias[otro ? otro.via === c.vias[0] ? 1 : 0 : 0] : c.vias[0] ?? c.vias[1]
            // aparece donde no se le ve llegar de la nada
            let s = null; for(let t = 0; t < 24 && s === null; t++) { const u = Math.random() * via.length, p = via.at(u); if(Math.hypot(p.x - eye.x, p.z - eye.z) > OCULTO + 8 && !this.viajes.carts.some(o => o !== q && o.via && Math.hypot(o.x - p.x, o.z - p.z) < 14)) s = u }
            // en un camino corto no hay dónde esconderse: sale de la otra punta, si no se está mirando
            if(s === null) { const u = via.ends[1] - 13, p = via.at(u), dx = p.x - eye.x, dz = p.z - eye.z, l = Math.hypot(dx, dz), v = this.camera.getWorldDirection(this.mira ??= new THREE.Vector3()); if(l < 38 || (v.x * dx + v.z * dz) / l > 0.45 || this.viajes.carts.some(o => o !== q && o.via && Math.hypot(o.x - p.x, o.z - p.z) < 14)) continue; s = u }
            if(q.via) this.suelta(q); q.camp = c; q.put(via, s); q.mina = via === c.vias[1] && via !== c.vias[0]; this.carga(q, this.lleno(q) ? this.encargo(c, q.mina) : null)
        }
    }

    // ── cada fotograma
    update(dt, eye, seen, hour)
    {
        if(!this.viajes.ready || !this.trabajos.ready || !this.trabajos.root) return; if(!this.vida.obras.length && !this.ferro.works?.length && !this.list.length) return
        if(this.tarea) { const t = performance.now(); try { let r; do r = this.tarea.next(); while(!r.done && performance.now() - t < 2.5); if(r.done) { const w = this.para; this.tarea = null; if(w) { this.para = null; if(r.value) this.nace(r.value, eye); else this.falla.set(w.o, { x: w.x, z: w.z }) } } } catch(e) { console.warn('campamento', e); this.tarea = null; if(this.para) this.falla.set(this.para.o, { x: this.para.x, z: this.para.z }); this.para = null } }
        if((this.tick -= dt) < 0) { this.tick = 1.2; this.revisa(eye) }
        const abierto = hour >= HORAS[0] && hour <= HORAS[1]
        for(const c of [...this.list])
        {
            const d = c.d = Math.hypot(c.x - eye.x, c.z - eye.z); c.patio.visible = c.camp.group.visible = d < 230; for(const t of c.suelos) t.visible = d < 150
            if(c.viejo) { if(d > OCULTO) { this.quita(c); continue } } else if(c.k < 1 && abierto) this.alza(c, d > OCULTO ? 1 : Math.min(1, c.k + dt / 80))
            if(d < 110) this.faena(c, dt, eye, seen, hour, abierto); else for(const p of c.gente) p.placed = false
            c.fuego.visible = abierto && c.k > 0.4 && !c.viejo; if(d < 90 && c.fuego.visible && (c.soplo = (c.soplo ?? 0) - dt) < 0) { c.soplo = 0.35; this.vapour.emit(c.humo.x, c.y + 1.55, c.humo.z, R(-0.05, 0.05), 0.5, R(-0.05, 0.05), { life: 3.2, size: 0.12, grow: 2.6, alpha: 0.13, tone: 0.3, drag: 0.5, rise: 0.35, fade: 1.5, soft: true }) }
        }
        // carga y descarga
        for(const c of this.carros)
        {
            if(!c.via || !c.near) continue; const full = this.lleno(c); if(full && !c.tipo && c.camp) this.carga(c, this.encargo(c.camp, c.mina)); else if(!full && c.tipo) this.carga(c, null)
            if(c.stop > 0 && c.last === 0 && c.entrega !== c.stopId && c.tipo && c.camp) { c.entrega = c.stopId; c.lleva = c.tipo; c.stop = Math.max(c.stop, 24); const m = c.camp.montones[c.tipo]; if(m) this.apila(c.camp, c.tipo, m.n + 1) } if(c.stop <= 0) c.stopId += c.fue ? 1 : 0; c.fue = c.stop > 0
        }
    }
    nace(c, eye) { c.gente = []; this.list.push(c); this.pisa(); for(const id in c.montones) c.montones[id].n = Math.random() < 0.6 ? 1 + Math.floor(R(0, 2)) : 0; this.alza(c, Math.hypot(c.x - eye.x, c.z - eye.z) > 100 ? 1 : 0.02) }
    // la hierba se pisa y la nieve se quita donde se acampa
    pisa() { this.pisado = this.list.flatMap(c => c.corros); this.bosque.vetos = this.pisado; this.bosque.at = null }
    tierra() { return this.barro ??= (() => { const m = suelto('soil', { scale: 0.45, tint: '#b9a58c' }).clone(), n = texture(this.noise, uv().mul(0.23)).r, k = attribute('lat', 'float'); m.colorNode = suelto('soil', { scale: 0.45, tint: '#b9a58c' }).colorNode; m.roughnessNode = float(0.96); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.opacityNode = smoothstep(1, 0.5, k.add(n.sub(0.5).mul(0.9))).mul(0.9); return m })() }
    revisa(eye)
    {
        const W = this.obras(), dist = (c, w) => Math.hypot(c.x - w.x, c.z - w.z); for(const c of this.list) c.usan = c.viejo ? [] : W.filter(w => w.tipo === c.tipo && dist(c, w) < LEJOS[c.tipo])
        for(const c of this.list)
        {
            if(!c.viejo && !c.usan.length) c.viejo = true; const n = Math.min(3, Math.floor(c.usan.reduce((s, w) => Math.max(s, w.n), 0) / 3)); while(c.gente.length < n) c.gente.push(this.gente.obrero(c.gente.length + 4, 'campamento')); c.gente.length = n
            for(const id in c.montones) { const m = c.montones[id]; if(m.n > 1) this.apila(c, id, m.n - 0.006) } // se va gastando
        }
        if(!this.listos) { if(W.length && !this.tarea && this.animals.models?.horse && this.port()?.get) this.tarea = this.prepara(); return }
        this.reparte(eye); if(this.tarea) return
        const w = W.filter(w => Math.hypot(w.x - eye.x, w.z - eye.z) < VER && !this.list.some(c => c.usan.includes(w)) && !(this.falla.has(w.o) && Math.hypot(this.falla.get(w.o).x - w.x, this.falla.get(w.o).z - w.z) < 40)).sort((a, b) => Math.hypot(a.x - eye.x, a.z - eye.z) - Math.hypot(b.x - eye.x, b.z - eye.z))[0]
        if(w) { this.para = w; this.tarea = this.planta(w) }
    }
    // el herrero, el cantero y el que descarga
    faena(c, dt, eye, seen, hour, abierto)
    {
        const carro = this.carros.find(q => q.camp === c && q.near && q.stop > 0 && q.last === 0), noche = hour > 22 || hour < 6
        for(const p of c.gente)
        {
            const i = p.n - 4; if(noche || (!abierto && c.viejo)) { p.placed = false; continue } let g
            if(!abierto) { const k = i * 1.9 + 0.6; g = { x: c.camp.x + Math.sin(k) * 1.2, z: c.camp.z + Math.cos(k) * 1.2, rot: k + PI, clip: 'esperar' } }
            else if(c.k < 1) { const l = [[-1.7, 1.2], [1.6, 0.9], [-3.8, -1.4]][i]; g = { ...c.at(...l), rot: c.rot + PI, clip: 'clavar', tool: 'martillo' } }
            else if(carro && (i === 2 || c.gente.length < 3 && i === c.gente.length - 1))
            {
                const s = Math.sin(carro.yaw), k = Math.cos(carro.yaw), m = c.montones[carro.lleva ?? 'piedra']; if(p.lleno === undefined) p.lleno = false; const q = m ? c.patio.localToWorld(m.g.position.clone()) : c.at(0, 2.5), a = Math.atan2(c.x - q.x, c.z - q.z)
                g = p.lleno ? { x: q.x + Math.sin(a) * 1.3, z: q.z + Math.cos(a) * 1.3, rot: a + PI, clip: 'coger', tool: 'espuerta' } : { x: carro.x - s * 2.6, z: carro.z - k * 2.6, rot: carro.yaw, clip: 'coger' }; g.acarrea = true
            }
            else g = i === 0 ? { ...c.at(-1.25, -0.98), rot: c.rot + PI, clip: 'clavar', tool: 'martillo', yunque: true } : i === 1 ? { ...c.at(1.65, -1.6), rot: c.rot + PI, clip: 'clavar2', tool: 'maceta', piedra: true } : { ...c.at(1.6, 0.92), rot: c.rot + PI, clip: 'serrar', tool: 'sierra' }
            if(!p.placed) { p.x = g.x; p.z = g.z; p.yaw = g.rot; p.placed = true } const tool = g.tool ?? null; if(g.acarrea && p.lleno) p.body.carry('coger', 22); else p.body.carry(null)
            if(caminar(p, this.rodea(c, p, g), g.clip, dt, tool) && Math.hypot(p.x - g.x, p.z - g.z) < 0.4)
            {
                if(g.acarrea) { if((p.quieto = (p.quieto ?? 0) + dt) > 1.7) { p.quieto = 0; p.lleno = !p.lleno } }
                else if(g.yunque || g.piedra || c.k < 1) { p.beat = (p.beat ?? 1) - dt; if(p.beat < 0) { p.beat = R(0.95, 1.5); const e = Math.hypot(p.x - eye.x, p.z - eye.z); if(e < 45) this.onBeat?.(e); if(g.yunque && e < 25) { const q = c.at(-1.25, -1.65); for(let n = 0; n < 5; n++) this.vapour.emit(q.x, c.y + 0.8, q.z, R(-1, 1), R(0.4, 1.4), R(-1, 1), { life: 0.35, size: 0.012, grow: 1, alpha: 0.9, tone: 3, drag: 1, rise: -2, fade: 1 }) } } }
            }
            p.y = this.player.terrain(p.x, p.z, c.y + 0.6); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 80) seen.push(p)
        }
    }
    // por el pasillo del medio, para no cruzar por encima de los bancos
    rodea(c, p, g)
    {
        const l = (q) => { const dx = q.x - c.patio.position.x, dz = q.z - c.patio.position.z, s = Math.sin(c.rot), n = Math.cos(c.rot); return [dx * n - dz * s, dx * s + dz * n] }, [ax, az] = l(p), [bx, bz] = l(g); if(Math.hypot(ax - bx, az - bz) < 1.2 || az > 1.25 && bz > 1.25) return g
        if(az < 1.25 && Math.abs(ax + 0.1) > 0.35 && !(bz < 1.25 && Math.abs(ax - bx) < 0.5)) { const lane = ax < 0 ? -1.25 : 3.4; if(az < 0.6) { if(Math.abs(ax - lane) > 0.3) return c.at(lane, az); return c.at(lane, 1.5) } }
        if(bz < 1.25 && az > 0.9) { const lane = bx < 0 ? -1.25 : 3.4; if(Math.abs(ax - lane) > 0.35) return c.at(lane, 1.6) } return g
    }

    // ── el porte: lo que falte para unas horas de obra se pide al pueblo y llega con el carro. Se paga al recibirlo
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return; this.reloj += passed; const v = this.vida
        for(const p of this.pedidos.filter(q => q.llega <= this.reloj))
        {
            this.pedidos.splice(this.pedidos.indexOf(p), 1); if(!v.porte) continue; let coste = 0; const got = []; for(const [m, n] of Object.entries(p.lista)) { const q = Math.min(n, Math.floor(Math.max(0, v.dinero - coste) / PRECIO[m])); if(q > 0) { v.acopio[m] = (v.acopio[m] ?? 0) + q; coste += q * PRECIO[m]; got.push(`${q} de ${COSA[m].nombre.toLowerCase()}`) } }
            if(got.length) { v.dinero = Math.max(0, v.dinero - Math.round(coste)); v.changed?.(); this.onPay?.(`Llega el carro de ${p.de}: ${got.join(', ')} · ${Math.round(coste)} $`) }
        }
        if(!v.porte || (this.mirado ?? -9) > this.reloj - 0.4) return; this.mirado = this.reloj; const W = this.obras(); if(!W.length) return; const falta = this.falta(W, 5), pide = this.falta(W, 26), va = {}; for(const p of this.pedidos) for(const m in p.lista) va[m] = (va[m] ?? 0) + p.lista[m]
        const lista = {}; for(const m in falta) if((v.acopio[m] ?? 0) + (va[m] ?? 0) < falta[m]) lista[m] = Math.ceil(pide[m] - (v.acopio[m] ?? 0) - (va[m] ?? 0)); if(!Object.keys(lista).length) return
        const w = W[0], h = this.viajes.hubs?.filter(q => q.node >= 0).map(q => ({ q, d: Math.hypot(q.x - w.x, q.z - w.z) })).sort((a, b) => a.d - b.d)[0]; this.pedidos.push({ lista, llega: this.reloj + 0.6 + Math.min(3, (h?.d ?? 400) / 500), de: h?.q.area.nombre ?? 'el pueblo' })
    }
    // material para las próximas `horas` de trabajo de todas las obras
    falta(W, horas)
    {
        const out = {}, add = (o, k) => { for(const m in o) out[m] = (out[m] ?? 0) + o[m] * k }
        for(const w of W)
        {
            if(w.tipo === 'via') { const left = 1 - this.ferro.state(w.o.i)[0], k = Math.min(left, horas / TURNO * rinde(w.n) / turnosDe(w.o)); add(pedido(w.o), k); continue }
            // faena a faena, en el orden en que tocan
            const o = w.o, r = RUTAS[o.k], F = FAENAS[o.to]; let t = horas / TURNO * rinde(w.n), i = o.i, f = o.f, p = o.p; for(let n = 0; n < 60 && t > 0; n++) { const l = this.caminos.lot(r, i); this.caminos.holes(l); const len = l.b - l.a - p, per = F[f].turnos * r.ancho / 1.45, m = Math.min(len, t / per); add(this.caminos.need(r, o.to, f, 1, this.caminos.level(r, i)), m * l.free); t -= Math.max(m * per, 1e-3); p = 0; if(++f >= F.length) { f = 0; i += o.dir; if(i < 0 || i >= r.trozos || this.caminos.level(r, i) >= o.to) break } }
        }
        for(const m in out) out[m] = Math.ceil(out[m] + 1); return out
    }
}

