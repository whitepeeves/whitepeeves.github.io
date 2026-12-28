import * as THREE from 'three/webgpu'
import { MAPA, sample, waterAt, slope, shore, aridity, coldness, golden, marsh, redwood, ashes, VOLCANO, despeja, valley } from '../world/wild.js'
import { SOLARES, HAMLETS } from '../config.js'
import { CASAS, COSA, gastar } from '../game/Vida.js'
import { COMARCAS } from '../world/gente/vecinos.js'
import { Camino } from '../world/gente/Camino.js'
import { MODELOS } from '../world/gente/obra.js'
import { signTexture } from '../world/textures.js'
import { Mason, stuff } from '../world/mason.js'
import { calle, pela } from './Relieve.js'
import { TRAZA } from '../world/gran.js'
import { Comercio, nombreDe } from './Comercio.js'
import { GRANDES, SITIOS, TODOS, IRON } from './Ciudad.js'

// Los pueblos los llevas tú. El valle es el primero; los demás son sitios de la isla que se descubren andando y en los que se puede
// acampar. Cada pueblo tiene su gente, su comida, su ánimo y sus casas: si hay sitio, qué comer y se vive bien, llega gente; si no, se va.
// Aquí están las cuentas y lo que se ve; las ventanas, en PanelPueblos.js.
const KEY = 'mundo3d.isla.pueblos', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = (l) => l[Math.floor(Math.random() * l.length)], R = (a, b) => a + Math.random() * (b - a)

// ── en qué puede trabajar la gente. da: qué sale · n: cuánto hace cada uno al día · sueldo: lo que le pagas tú (quien vive de lo que vende no cobra)
export const TAREAS = {
    campo: { nombre: 'El campo', texto: 'raciones', da: 'comida', n: 5, sueldo: 0 }, pesca: { nombre: 'La pesca', texto: 'raciones', da: 'comida', n: 4.5, sueldo: 0 }, ganado: { nombre: 'El ganado', texto: 'raciones', da: 'comida', n: 3, extra: 4, lana: 8, sueldo: 0 },
    lena: { nombre: 'La tala', texto: 'de madera', da: 'madera', n: 36, sueldo: 10 }, cantera: { nombre: 'La cantera', texto: 'de piedra', da: 'piedra', n: 30, sueldo: 10 }, hierro: { nombre: 'La mina de hierro', texto: 'de mineral', da: 'hierro', n: 16, sueldo: 10 }, carbon: { nombre: 'La mina de carbón', texto: 'de carbón', da: 'carbon', n: 30, sueldo: 10 },
    oro: { nombre: 'La mina de oro', texto: '$', da: 'dinero', n: 30, sueldo: 10 }, cobre: { nombre: 'La mina de cobre', texto: '$', da: 'dinero', n: 26, sueldo: 10 }, azufre: { nombre: 'El azufre', texto: '$', da: 'dinero', n: 24, sueldo: 10 },
    telar: { nombre: 'El telar', texto: 'de tela, si hay lana', da: 'tela', n: 6, sueldo: 10 },
    comercio: { nombre: 'Tiendas y oficios', texto: '$', da: 'dinero', n: 14, sueldo: 0 }, obra: { nombre: 'Albañiles', texto: 'turnos de obra', da: 'obra', n: 4, sueldo: 10 }, guardia: { nombre: 'Guardia', texto: 'menos sustos', da: 'orden', n: 1, sueldo: 10 }, arriero: { nombre: 'Arrieros', texto: 'fardos llevados', da: 'porte', n: 80, sueldo: 10 },
}
// ── lo que se levanta. casas: caben tantos · servicios: desde cuánta gente, y qué hacen
export const EDIFICIOS = {
    cabana: { nombre: 'Cabaña', modelo: 0, caben: 3, ...mat(0), texto: 'Para tres. De tablas, con lumbre y cama.' }, casa: { nombre: 'Casa', modelo: 1, caben: 5, ...mat(1), texto: 'Para cinco, con ventanas a los cuatro lados.' }, casona: { nombre: 'Casona', modelo: 2, caben: 9, ...mat(2), desde: 25, texto: 'Para nueve. De piedra, con piso arriba.' },
    pozo: { nombre: 'Pozo', uno: true, material: { piedra: 40, madera: 14 }, turnos: 6, animo: 8, texto: 'Agua limpia al lado de casa. Y sirve para apagar fuegos.' }, granero: { nombre: 'Granero', modelo: 1, uno: true, material: { piedra: 25, viga: 40, tabla: 120, clavos: 80 }, turnos: 18, desde: 8, texto: 'Guarda el triple de comida, y se estropea menos.' },
    tienda: { nombre: 'Colmado', modelo: 1, uno: true, material: { piedra: 30, viga: 36, tabla: 130, clavos: 120 }, turnos: 20, desde: 10, animo: 6, texto: 'Los tenderos venden más: +40 % en tiendas y oficios.' }, telar: { nombre: 'Telar', m: true, modelo: 1, uno: true, material: { piedra: 25, viga: 40, tabla: 120, clavos: 110, hierro: 12 }, turnos: 20, desde: 10, texto: 'Hila la lana de las ovejas y teje tela: de cada dos de lana, una de tela.' }, taberna: { nombre: 'Taberna', modelo: 1, uno: true, material: { piedra: 35, viga: 45, tabla: 140, clavos: 140 }, turnos: 24, desde: 18, animo: 12, texto: 'Música, cartas y un sitio donde quejarse a gusto.' },
    escuela: { nombre: 'Escuela', modelo: 1, uno: true, material: { piedra: 45, viga: 48, tabla: 150, clavos: 150 }, turnos: 26, desde: 25, animo: 8, texto: 'Quien aprende, rinde: +12 % en todo.' }, medico: { nombre: 'Casa del médico', modelo: 2, uno: true, material: { labrada: 140, viga: 55, tabla: 110, clavos: 140 }, turnos: 40, desde: 30, animo: 9, texto: 'Las fiebres dejan de llevarse a la gente.' },
    cuartel: { nombre: 'Cuartelillo', modelo: 2, uno: true, material: { labrada: 160, viga: 50, tabla: 90, clavos: 140 }, turnos: 42, desde: 40, animo: 5, texto: 'Cada guardia vale por dos, y los bandidos se lo piensan.' },
}
Object.assign(EDIFICIOS, GRANDES)
function mat(i) { return { material: CASAS[i].material, turnos: CASAS[i].turnos } }
export const NIVELES = [[1, 'Campamento'], [8, 'Caserío'], [20, 'Aldea'], [45, 'Pueblo'], [90, 'Villa'], [160, 'Ciudad'], [260, 'Gran ciudad']]
export const IMPUESTOS = [['Nada', 0, 8], ['Bajos', 2, 3], ['Normales', 4, 0], ['Altos', 7, -14]]
const chica = (c) => !EDIFICIOS[c.t].ciudad
export const FUNDAR = { dinero: 160, gente: 4, material: { madera: 60, tabla: 40, clavos: 30 }, comida: 24 }
const LETRA = { telar: '#3d3a5c', granero: '#7a3a24', tienda: '#3f2c1e', taberna: '#5a1f22', escuela: '#2f4a5c', medico: '#3c5a34', cuartel: '#33343c' }

// ── quién llega
const NOMBRES = { m: 'Adrián Basilio Cayetano Damián Ernesto Fermín Gonzalo Honorio Isidro Julián Leandro Marcial Nicanor Olegario Primitivo Quintín Rogelio Saturnino Telmo Valeriano Wenceslao Zacarías Amadeo Benito Cipriano Dionisio Emeterio Florián Gaspar Hermenegildo'.split(' '), f: 'Amparo Belén Cándida Delfina Encarna Fuensanta Genoveva Herminia Isabel Josefa Leonor Mercedes Natividad Obdulia Petra Remedios Sabina Teodora Úrsula Virtudes Amalia Blanca Catalina Dolores Eulalia Felisa Gregoria Hortensia Inmaculada Jacoba'.split(' ') }
const TRAJES = { m: ['Construction_Male_02', 'Male_Adult_05', 'Gardener_Male_01', 'Male_Adult_08', 'Wood_Male_01', 'Male_Adult_10', 'Male_Adult_12', 'Male_Adult_13', 'Male_Adult_14', 'Male_Adult_16', 'Delivery_Male_01', 'Construction_Male_04'], f: ['Female_Adult_01', 'Female_Adult_02', 'Female_Adult_04', 'Female_Adult_07', 'Female_Adult_08', 'Female_Adult_09', 'Female_Adult_13', 'Female_Adult_15', 'Female_Adult_17'] }
const VOCES = ['amable', 'timida', 'gruñona', 'bromista', 'soñadora', 'orgullosa'], PASO = { campo: ['granjero', 'granjera'], pesca: ['pescador', 'pescadora'], ganado: ['pastor', 'pastora'], lena: ['lenador', 'casera'], obra: ['obrero', 'obrera'], comercio: ['posadero', 'florista'], cantera: ['lenador', 'casera'], telar: ['casera', 'casera'], arriero: ['molinero', 'molinera'] }
const azar = (t) => { let h = 2166136261; for(let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return ((h ^ h >>> 15) >>> 0) / 4294967296 }

// ── qué da la tierra en cada sitio: 1 es lo normal, 0 que no hay
const CERCA = (x, z, r, f) => { for(let a = 0; a < 6.28; a += 0.4) for(let d = r / 4; d <= r; d += r / 4) if(f(x + Math.cos(a) * d, z + Math.sin(a) * d)) return true; return false }
export function tierra(x, z, y = sample(x, z))
{
    const seco = aridity(x, z), frio = coldness(x, z), oro = golden(x, z), agua = marsh(x, z), rojo = redwood(x, z), monte = clamp((y - 45) / 70, 0, 1), fuego = Math.hypot(x - VOLCANO.x, z - VOLCANO.z) < 4200 ? 1 : 0, mar = CERCA(x, z, 520, (a, b) => shore(a, b) < 0 || waterAt(a, b) !== null)
    const dos = (v) => v < 0.25 ? 0 : Math.round(v * 10) / 10
    return { campo: dos((1 + oro * 0.7) * (1 - seco * 0.65) * (1 - frio * 0.6) * (1 - monte * 0.4)), pesca: mar ? dos(1 + agua * 0.3) : 0, ganado: dos((0.7 + oro * 0.9 + agua * 0.2) * (1 - seco * 0.6) * (1 - frio * 0.4)), lena: dos((1 + rojo * 1.1) * (1 - seco * 0.85) * (1 - oro * 0.55)), cantera: dos(0.8 + monte * 0.5 + seco * 0.5),
        hierro: dos(seco * 1.7 + monte * 0.5 * (1 - frio)), carbon: dos(frio * 1.2 * (0.4 + monte * 0.8) + (frio > 0.4 ? 0.3 : 0)), oro: dos(seco * monte * 1.6), cobre: dos(seco > 0.5 ? 0.9 : 0), azufre: fuego ? 1.2 : 0, telar: 1, comercio: 1, obra: 1, guardia: 1, arriero: 1 }
}
const FUERTE = { campo: 'buena tierra de labor', pesca: 'pesca', ganado: 'pastos', lena: 'madera', cantera: 'piedra', hierro: 'hierro', carbon: 'carbón', oro: 'oro', cobre: 'cobre', azufre: 'azufre' }
export const virtudes = (t) => Object.entries(FUERTE).filter(([k]) => t[k] >= (k === 'pesca' ? 1 : /hierro|carbon|oro|cobre|azufre/.test(k) ? 0.5 : 1.25)).map(([, v]) => v)

// dos rectángulos girados, ¿se tocan? [x, z, medio ancho, medio fondo, giro]
const choca = (a, b) => { for(const [p, q] of [[a, b], [b, a]]) { const c = Math.cos(p[4]), s = Math.sin(p[4]), d = q[4] - p[4], C = Math.abs(Math.cos(d)), S = Math.abs(Math.sin(d)), x = q[0] - p[0], z = q[1] - p[1]; if(Math.abs(x * c - z * s) > p[2] + q[2] * C + q[3] * S || Math.abs(x * s + z * c) > p[3] + q[2] * S + q[3] * C) return false } return true }

// la estación de globos se pone con las mismas reglas que una casa, pero pide un claro
export class Pueblos
{
    constructor({ scene, colliders, player, vida, gente, trabajos, tierras, talleres, bosque, relieve, pradera, mask, ui, sound, paneles, desbroce })
    {
        Object.assign(this, { desbroce, scene, colliders, player, vida, gente, trabajos, tierras, talleres, bosque, relieve, pradera, mask, ui, sound, paneles }); this.hour = null; this.reloj = 0; this.vistas = new Map(); this.obra = gente.obra; this.obra.libre = true
        this.sitios = [{ id: 'valle', nombre: 'El Refugio', x: 0, z: 8, y: 0, r: 110, k: 1, hogar: true }, { ...IRON }, ...MAPA.sitios.filter(q => q.k !== 5).map(q => ({ id: q.name, nombre: q.name, x: q.x, z: q.z, y: q.y, r: q.r, k: q.k }))]
        for(const s of this.sitios) s.tierra = s.hogar ? { campo: 1, pesca: 1, ganado: 1, lena: 1, cantera: 1, hierro: 0.6, carbon: 0, oro: 0, cobre: 0, azufre: 0, comercio: 1, telar: 1, obra: 1, guardia: 1, arriero: 1 } : tierra(s.x, s.z, s.y)
        gente.obraDe = (a) => this.tajo(a); this.d = this.lee() ?? { v: 1, dia: 1, h: 8, vistos: [], p: {}, viajes: [] }; this.d.p.valle ??= this.nuevo(36, 90, { campo: 9, comercio: 5, lena: 2, cantera: 1, obra: 4 }); this.com = new Comercio(this)
    }
    nuevo(gente, comida, tareas) { return { gente, base: gente, comida, animo: 62, imp: 2, tareas: { ...tareas }, casas: [], manda: 1, diario: [], hambre: 0, cuenta: {} } }

    // ── partida
    lee() { try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return d?.v === 1 && d.p && Array.isArray(d.vistos) ? d : null } catch { return null } }
    guarda() { try { localStorage.setItem(KEY, JSON.stringify(this.d)) } catch { /* sin almacenamiento */ } }

    // ── preguntas
    material(t) { return EDIFICIOS[t].material }
    sitio(id) { return this.sitios.find(s => s.id === id) } de(id) { return this.d.p[id] ?? null } get mios() { return this.sitios.filter(s => this.d.p[s.id]) } visto(id) { return this.d.vistos.includes(id) }
    nivel(p) { let n = 0; NIVELES.forEach(([g], i) => { if(p.gente >= g) n = i }); return n }
    hechas(p, tipo = null) { return p.casas.filter(c => c.p >= 1 && (!tipo || c.t === tipo)) } tiene(p, tipo) { return this.hechas(p, tipo).length > 0 }
    caben(s, p) { return (s.hogar ? 40 : 6) + this.hechas(p).reduce((n, c) => n + (EDIFICIOS[c.t].caben ?? 0), 0) }
    despensa(s, p) { return Math.round((60 + p.gente * 3) * (this.tiene(p, 'granero') ? 3 : 1)) }
    ocupados(p) { return Object.values(p.tareas).reduce((a, b) => a + b, 0) }
    // cuántos solares admite el sitio: crece con el pueblo
    solares(s, p) { return Math.min(s.ciudad ? 40 : s.lotes?.length ?? 99, ({ 0: 40, 1: 26, 2: 16, 3: 9, 4: 6, 6: 7 }[s.k] ?? 8), 4 + this.nivel(p) * 5) }
    // lo que rinde cada uno en una tarea, hoy
    teje(p) { return this.tiene(p, 'fabrica') ? 3 : this.tiene(p, 'telar') ? 1 : 0 }
    rinde(s, p, k) { return TAREAS[k].n * (s.tierra[k] ?? 0) * (k === 'telar' ? this.teje(p) : 1) * (this.tiene(p, 'escuela') ? 1.12 : 1) * (k === 'comercio' && this.tiene(p, 'tienda') ? 1.4 : 1) * (0.7 + p.animo / 200) }
    // las cuentas de un día: lo que entra y lo que sale
    dia(s, p)
    {
        const o = { comida: -p.gente, dinero: Math.round(p.gente * IMPUESTOS[p.imp][1]), madera: 0, piedra: 0, hierro: 0, carbon: 0, lana: 0, tela: 0, obra: 0, orden: 0, porte: 0, sueldos: 0 }
        for(const [k, n] of Object.entries(p.tareas)) if(n) { const T = TAREAS[k], q = this.rinde(s, p, k) * n; o[T.da] += q; if(T.extra) o.dinero += T.extra * n; if(T.lana) o.lana += T.lana * (0.4 + s.tierra.ganado * 0.6) * n; o.sueldos += T.sueldo * n } for(const c of p.casas) if(c.p >= 1) o.dinero += EDIFICIOS[c.t].renta ?? 0; o.dinero -= o.sueldos; if(o.tela) { o.tela = Math.min(o.tela, (o.lana + (s.hogar ? this.vida.acopio.lana ?? 0 : p.cuenta.lana ?? 0)) / 2); o.lana -= o.tela * 2 } return o
    }
    // hacia dónde va el ánimo, y por qué
    porque(s, p)
    {
        const l = [['Vivir aquí', 45]], libre = this.caben(s, p) - p.gente, paro = 1 - this.ocupados(p) / Math.max(1, p.gente); if(IMPUESTOS[p.imp][2]) l.push(['Impuestos ' + IMPUESTOS[p.imp][0].toLowerCase(), IMPUESTOS[p.imp][2]])
        for(const [k, e] of Object.entries(EDIFICIOS)) if(e.animo && this.tiene(p, k)) l.push([e.nombre, e.animo]); if(p.comida <= 0) l.push(['Pasan hambre', -40]); else if(p.comida < p.gente) l.push(['Queda poca comida', -10]); else l.push(['Hay qué comer', 10])
        if(libre < 0) l.push(['Viven apretados', Math.max(-30, libre * 4)]); if(paro > 0.55) l.push(['Mucha gente sin nada que hacer', -8]); else if(paro < 0.12) l.push(['Trabajan todos, sin descanso', -6]); if(p.susto > 0) l.push(['El último susto', -Math.round(p.susto)]); if(this.d.fiesta > this.d.dia) l.push(['Aún se habla de la fiesta', 8]); l.push(...this.com.animo(p)); return l
    }

    // ── órdenes
    pon(id, k, n) { const s = this.sitio(id), p = this.de(id), v = clamp((p.tareas[k] ?? 0) + n, 0, 999), libre = p.gente - this.ocupados(p); if(!s.tierra[k] || k === 'telar' && n > 0 && !this.teje(p)) return; p.tareas[k] = n > 0 ? Math.min(v, (p.tareas[k] ?? 0) + Math.max(0, libre)) : v; if(!p.tareas[k]) delete p.tareas[k]; this.viste(s) }
    puede(s, p, t)
    {
        const e = EDIFICIOS[t]; if(e.desde && p.gente < e.desde) return `Hacen falta ${e.desde} vecinos`; if(e.uno && p.casas.some(c => c.t === t)) return 'Ya hay uno'; if(e.ciudad) { if(e.tren && !this.ferro?.isOpen(1)) return 'Primero tiene que llegar el tren'; const falta = e.pide?.find(k => !this.tiene(p, k)); if(falta) return `Antes: ${EDIFICIOS[falta].nombre.toLowerCase()}`; return this.huecos(p, t).length ? null : 'Ya no queda sitio' } const mias = p.casas.filter(chica).length; if(mias >= this.solares(s, p)) return mias >= (s.ciudad ? 40 : s.lotes?.length ?? 99) ? 'No queda sitio' : 'No hay más solares hasta que crezca'; return null
    }
    // sitios del plano de la ciudad que siguen libres para una obra grande
    huecos(p, t) { return SITIOS[t].filter(q => !p.casas.some(c => c.l === q.l)) }
    encarga(id, t, l) { const s = this.sitio(id), p = this.de(id), no = this.puede(s, p, t); if(no) return no; if(!this.huecos(p, t).some(q => q.l === l)) return 'Ese sitio ya está cogido'; const c = { t, l, p: 0.004 }; p.casas.push(c); this.ensena(s, c); this.apunta(s, `Empieza la obra: ${EDIFICIOS[t].nombre.toLowerCase()}`); this.guarda(); return p.tareas.obra ? 'Los albañiles ya lo saben' : 'Replanteado. Pon albañiles, o acércate y clava tú' }
    // el solar de una casa: uno de los del sitio, o el trozo de suelo que se eligió con el ratón
    lote(s, c) { if(EDIFICIOS[c.t].ciudad) return this.ciudad.fijo(c.l); if(typeof c.l === 'number') return s.lotes[c.l]; const M = s.propios ??= new Map(); if(!M.has(c.l)) M.set(c.l, { x: c.x, z: c.z, y: c.y, rot: c.r, barrio: s.nombre, propio: true }); return M.get(c.l) }
    giro(s, c) { return this.lote(s, c).rot + (c.g ?? 0) * Math.PI / 2 }
    mide(t) { if(t === 'globo') return { hw: 7.5, hd: 7.5, alto: 19 }; if(t === 'pozo') return { hw: 1.5, hd: 1.5, alto: 2.8 }; const m = MODELOS[EDIFICIOS[t].modelo]; return { hw: m.W / 2 + 0.6, hd: m.D / 2 + 1.1, alto: 3.2 + m.RISE } }
    tono(id, t) { return { granero: 5, telar: 3, tienda: 1, taberna: 5, escuela: 4, medico: 2, cuartel: 0 }[t] ?? Math.floor(azar(id) * 5) }
    // ¿cabe aquí? menos: la casa que se está moviendo
    cabe(s, t, x, z, rot, menos = null)
    {
        const { hw, hd } = this.mide(t), yo = [x, z, hw, hd, rot], c = Math.cos(rot), n = Math.sin(rot), T = (a, b) => this.player.terrain(a, b, 400), en = (o, m) => { const a = o.x - x, b = o.z - z; return Math.hypot(Math.max(0, Math.abs(a * c - b * n) - hw), Math.max(0, Math.abs(a * n + b * c) - hd)) < m }; let lo = 1e9, hi = -1e9, agua = false
        for(const u of [-1, 0, 1]) for(const v of [-1, 0, 1]) { const X = x + u * hw * c + v * hd * n, Z = z - u * hw * n + v * hd * c, h = T(X, Z), w = waterAt(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h); if(w !== null && w > h - 0.2 || h < -0.12 || shore(X, Z) < 8) agua = true }
        const y = s.hogar && Math.abs(lo) < 0.1 && Math.abs(hi) < 0.1 ? 0 : lo + (hi - lo) * 0.35 + 0.02, no = (m) => ({ y, no: m }); if(s.hogar ? !valley(x, z) : Math.hypot(x - s.x, z - s.z) > 95) return no('Eso ya queda fuera del pueblo'); if(agua) return no('Hay agua'); if(hi - lo > (t === 'globo' ? 1.9 : 1.5)) return no('El suelo está muy inclinado')
        const suya = menos ? this.obra.own.get(`${s.id}:${menos.l}`) : null, sitio = menos ? this.lote(s, menos) : null, vieja = menos ? this.mide(t) : null, caja = menos ? [sitio.x, sitio.z, vieja.hw, vieja.hd, this.giro(s, menos)] : null
        for(const q of this.mios) if(q.lotes) for(const o of this.de(q.id).casas) if(o !== menos) { if(!chica(o)) continue; const l = this.lote(q, o); if(!l || Math.hypot(l.x - x, l.z - z) > 16) continue; const m = this.mide(o.t); if(choca(yo, [l.x, l.z, m.hw, m.hd, this.giro(q, o)])) return no('Hay otra casa') }
        if(s.ciudad) for(const q of TODOS) if(choca(yo, [q.x, q.z, q.hw + 0.5, q.hd + 0.5, q.rot])) return no(/parada|gran/.test(q.l) ? 'Es el sitio de la estación' : 'Eso se guarda para el centro de la ciudad')
        if(t !== 'globo') for(const g of this.d.globos ?? []) if(choca(yo, [g.x, g.z, 7.5, 7.5, g.r])) return no('Es la estación de globos')
        for(const l of this.tierras.lots) if(choca(yo, [l.x, l.z, 5.6, 5.2, l.rot])) return no('Ahí hay una parcela'); for(const t of this.talleres.list) if(choca(yo, [t.x, t.z, 6.2, 5.6, t.rot])) return no('Es el solar de un taller'); for(const f of this.trabajos.sites) if(f.w && choca(yo, [f.x, f.z, f.w / 2 + 0.4, f.d / 2 + 0.4, f.rot ?? 0])) return no(f.crop ? 'Es un campo de labor' : 'Es la zona de la tala')
        if(TRAZA.some(p => Math.abs(p.x - x) < 14 && Math.abs(p.z - z) < 14 && en(p, 4.4))) return no('Por ahí pasa la vía')
        const G = this.gente.roads; if(G?.grid) for(let i = Math.floor((x - 9) / 4); i <= Math.floor((x + 9) / 4); i++) for(let j = Math.floor((z - 9) / 4); j <= Math.floor((z + 9) / 4); j++) for(const k of G.grid.get(i * 4096 + j) ?? []) if(en({ x: G.x[k], z: G.z[k] }, 0.7)) return no('Cortaría el camino')
        for(const [a, b] of s.hogar ? [] : s.calles) for(let i = 0; i <= 62; i++) if(en({ x: a.x + (b.x - a.x) * i / 62, z: a.z + (b.z - a.z) * i / 62 }, 0.9)) return no('Cortaría la calle')
        const vistos = new Set(); for(const u of [-7, 0, 7]) for(const v of [-7, 0, 7]) for(const o of this.colliders.near(x + u, z + v))
        {
            if(vistos.has(o) || o.off || o.soft || o.moving || suya?.solids.includes(o)) continue; vistos.add(o); if(caja && choca([o.x, o.z, 0.01, 0.01, 0], [caja[0], caja[1], caja[2] + 0.3, caja[3] + 0.3, caja[4]])) continue
            const toca = o.hw === undefined ? en(o, Math.max(0.05, o.r * (o.relief ? 0.8 : 1))) : choca(yo, [o.x, o.z, o.hw, o.hd, o.rot ?? 0]); if(!toca) continue; if(o.relief || o.ghost) { return no('Hay una peña') } if(o.r !== undefined && (this.colliders.living?.size && this.colliders.near(o.x, o.z).includes(o) && !this.colliders.circles.includes(o) || this.desbroce.es(o))) continue; return no('Está ocupado')
        }
        return { y, no: null }
    }
    // lo que se lleva con el ratón: una casa nueva, o (c) una de las que ya hay
    pieza(id, t, c = null)
    {
        const s = this.sitio(id); this.traza(s); const m = this.mide(t), valida = (x, z, r) => this.cabe(s, t, x, z, r, c), tono = c?.o ?? this.tono(`${id}:${this.d.dia}:${this.de(id).casas.length}`, t), maqueta = () => t === 'pozo' ? this.brocal() : this.obra.maqueta({ x: 0, y: 0, z: 0 }, 0, EDIFICIOS[t].modelo, tono)
        if(c) { const l = this.lote(s, c), k = `${id}:${c.l}`, p = { ...m, x: l.x, z: l.z, y: l.y ?? 0, rot: this.giro(s, c), maqueta: () => t === 'pozo' ? this.brocal() : this.obra.maqueta({ x: 0, y: 0, z: 0 }, 0, EDIFICIOS[t].modelo, c.o ?? this.tono(k, t)), valida, esconde: (si) => { const q = this.lote(s, c), g = t === 'pozo' ? q.pozo : this.obra.own.get(`${id}:${c.l}`)?.group; if(g) g.scale.setScalar(si ? 0.0001 : t === 'pozo' && c.p < 1 ? 0.35 + c.p * 0.6 : 1); const h = this.gente.interiors?.houses.find(h => Math.hypot(h.e.x - q.x, h.e.z - q.z) < 0.1); if(h) h.home.scale.setScalar(si ? 0.0001 : 1) }, suelta: () => this.mueve(s, c, p) }; return p }
        // empieza en el primer hueco bueno, cerca de donde se está
        const P = this.player.position, aqui = s.hogar ? valley(P.x, P.z) : Math.hypot(P.x - s.x, P.z - s.z) < 95, o = aqui ? P : s, L = s.lotes.map(l => ({ x: l.x, z: l.z, rot: l.rot, d: Math.hypot(l.x - o.x, l.z - o.z) })).sort((a, b) => a.d - b.d).filter(l => l.d < 45); for(let d = 8; d < 60; d += 5) for(let a = 0; a < 6.2; a += 0.5) { const x = o.x + Math.sin(a) * d, z = o.z + Math.cos(a) * d; L.push({ x, z, rot: Math.round(Math.atan2(o.x - x, o.z - z) / 0.2618) * 0.2618 }) }
        const l = L.find(l => !valida(l.x, l.z, l.rot).no) ?? L[0] ?? { x: o.x, z: o.z, rot: 0 }; return { ...m, x: l.x, z: l.z, rot: l.rot, tono, maqueta, valida }
    }
    clave(p) { return 'r' + (p.casas.reduce((m, c) => /^r\d/.test(c.l) ? Math.max(m, +c.l.slice(1)) : m, 0) + 1) }
    planta(p, q) { const r = (v) => Math.round(v * 100) / 100; return { l: this.clave(p), x: r(q.x), z: r(q.z), y: r(q.y), r: Math.round(q.rot * 1e4) / 1e4 } }
    construye(id, t, q)
    {
        const s = this.sitio(id), p = this.de(id); this.traza(s); const sitio = this.cabe(s, t, q.x, q.z, q.rot), no = this.puede(s, p, t) ?? sitio.no; if(no) return no; q.y = sitio.y
        const c = { t, p: 0.004, ...this.planta(p, q), ...(t === 'pozo' ? {} : { o: q.tono }) }; p.casas.push(c); this.ensena(s, c); this.apunta(s, `Empieza la obra: ${EDIFICIOS[t].nombre.toLowerCase()}`); this.guarda(); return p.tareas.obra ? `${EDIFICIOS[t].nombre}: los albañiles ya lo saben` : 'Solar preparado. Pon albañiles, o acércate y clava tú'
    }
    // cambiar de sitio algo ya puesto, con lo que lleve hecho
    mueve(s, c, q)
    {
        const v = this.cabe(s, c.t, q.x, q.z, q.rot, c); if(v.no) return v.no; q.y = v.y; const p = this.de(s.id), l = this.lote(s, c), k = `${s.id}:${c.l}`; if(c.t !== 'pozo') c.o ??= this.tono(k, c.t)
        this.desmonta(k); if(l.pozo) { l.pozo.removeFromParent(); this.colliders.remove([l.brocal]); l.pozo = null } if(l.propio) { if(l.segado) this.desbroce.pon(l.segado, true); s.propios.delete(c.l) }
        delete c.g; Object.assign(c, this.planta(p, q)); this.ensena(s, c); this.viste(s); this.guarda(); return `${EDIFICIOS[c.t].nombre}, en su sitio nuevo`
    }
    // quita una casa del mundo: sus piezas, por dónde no se podía pasar, los muebles y el humo
    desmonta(k)
    {
        const O = this.obra, q = O.own.get(k); if(!q) return; q.group.removeFromParent(); this.colliders.remove(q.solids); O.own.delete(k); O.changed = (O.changed ?? 0) + 1; this.gente.interiors?.quita(q.lot.x, q.lot.z); const V = O.vapour; if(V?.chimneys) V.chimneys = V.chimneys.filter(h => Math.hypot(h.p.x - q.lot.x, h.p.z - q.lot.z) > 4.6)
    }
    funda(id)
    {
        const s = this.sitio(id), v = this.vida, de = this.mios.map(q => [q, this.de(q.id)]).filter(([, p]) => p.gente > FUNDAR.gente + 6).sort((a, b) => b[1].gente - a[1].gente)[0]; if(this.de(id)) return null; if(!de) return `Hacen falta ${FUNDAR.gente} vecinos que quieran venirse`; if(v.dinero < FUNDAR.dinero) return `Hacen falta ${FUNDAR.dinero} $`
        if(de[1].comida < FUNDAR.comida) return 'No hay comida para el viaje'; const no = gastar(v, FUNDAR.material, 1, FUNDAR.dinero); if(no) return `Falta ${no} en el almacén`; de[1].gente -= FUNDAR.gente; de[1].comida -= FUNDAR.comida; this.recorta(de[0], de[1])
        const p = this.d.p[id] = this.nuevo(FUNDAR.gente, FUNDAR.comida, s.tierra.campo >= 0.6 ? { campo: 1, obra: 2 } : s.tierra.pesca ? { pesca: 1, obra: 2 } : { ganado: 1, obra: 2 }); p.base = 0; p.nace = this.d.dia; this.apunta(s, `Se acampa por primera vez en ${s.nombre}`); this.levanta(s); this.viste(de[0]); this.guarda(); this.sound?.gleam?.(); return `¡${s.nombre} ya tiene dueño! Cuatro tiendas y muchas ganas`
    }
    // a un pueblo abandonado se puede volver
    vuelve(id) { const s = this.sitio(id), p = this.de(id), de = this.mios.map(q => [q, this.de(q.id)]).filter(([q, o]) => q !== s && o.gente > 10).sort((a, b) => b[1].gente - a[1].gente)[0]; if(!de) return 'No hay vecinos que quieran ir'; if(!this.vida.pay(60)) return 'Hacen falta 60 $'; const c = Math.min(20, de[1].comida * 0.4); de[1].gente -= 4; de[1].comida -= c; this.recorta(...de); Object.assign(p, { gente: 4, comida: p.comida + c, animo: 55, hambre: 0, solo: 0, susto: 0, tareas: { ...(s.tierra.campo ? { campo: 1 } : s.tierra.pesca ? { pesca: 1 } : { ganado: 1 }), obra: 2 } }); this.apunta(s, 'Vuelve a haber humo en las chimeneas', true); this.viste(s); this.viste(de[0]); return `Cuatro vecinos salen hacia ${s.nombre}` }
    // comida y material entre pueblos: el valle guarda el almacén
    trae() { const v = this.vida, p = this.de('valle'), s = this.sitio('valle'); let n = 0; for(const id of Object.keys(v.bolsa)) { const c = COSA[id]; if(!(c.come > 0) && !/trigo|maiz|pipas/.test(id)) continue; const q = v.bolsa[id], r = (c.come > 0 ? c.come / 18 : 1.5) * q; if(v.take(id, q)) n += r } p.comida = Math.min(this.despensa(s, p), p.comida + n); return n ? `${Math.round(n)} raciones a la despensa` : 'No llevas comida encima' }
    compra(n) { const p = this.de('valle'), s = this.sitio('valle'); if(p.comida >= this.despensa(s, p)) return 'La despensa está llena'; if(!this.vida.pay(n * 2)) return 'No te llega'; p.comida += n; return `${n} raciones compradas` }
    fiesta(id) { const p = this.de(id), c = 20 + p.gente * 2; if(this.d.fiesta > this.d.dia) return 'Aún están recogiendo la última'; if(p.comida < p.gente) return 'Sin comida no hay fiesta'; if(!this.vida.pay(c)) return `Cuesta ${c} $`; p.comida -= p.gente * 0.5; p.animo = Math.min(100, p.animo + 15); this.d.fiesta = this.d.dia + 3; this.apunta(this.sitio(id), 'Fiesta hasta las tantas'); return '¡Fiesta! Mañana nadie madruga' }
    apunta(s, t, avisa = false) { const p = this.de(s.id); if(p) { p.diario.unshift([this.d.dia, t]); p.diario.length = Math.min(p.diario.length, 14) } if(avisa) this.onPay?.(`${s.nombre}: ${t}`) }
    recorta(s, p) { let sobra = this.ocupados(p) - p.gente; for(const k of ['guardia', 'arriero', 'comercio', 'obra', 'telar', 'cantera', 'lena', 'hierro', 'carbon', 'oro', 'cobre', 'azufre', 'ganado', 'pesca', 'campo']) while(sobra > 0 && p.tareas[k]) { p.tareas[k]--; sobra--; if(!p.tareas[k]) delete p.tareas[k] } }

    // ── pasa el tiempo
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null) return; const h = (hour - was + 24) % 24; if(h <= 0 || h > 13) return; this.pasa(h)
    }
    pasa(h)
    {
        const v = this.vida, D = this.d
        for(const s of this.mios)
        {
            const p = this.de(s.id), o = this.dia(s, p), k = h / 24, C = p.cuenta; if(!p.gente) continue
            // si no hay para los sueldos, quien cobra no trabaja
            let sin = false; if(o.dinero < 0 && v.dinero < -o.dinero * k + 1) { sin = true; if(!p.sinpaga) { p.sinpaga = true; this.apunta(s, 'No hay dinero para los sueldos: se paran los trabajos', true) } } else p.sinpaga = false
            const da = (m, n) => { C[m] = s.hogar ? (C[m] ?? 0) + n : Math.max(0, (C[m] ?? 0) + n) }
            if(sin) { v.dinero += Math.max(0, (o.dinero + o.sueldos)) * k } else { v.dinero = Math.max(0, v.dinero + o.dinero * k); for(const m of ['madera', 'piedra', 'hierro', 'carbon', 'lana', 'tela']) if(o[m]) da(m, o[m] * k); if(o.obra) this.trabaja(s, p, o.obra * k) }
            p.comida = Math.min(this.despensa(s, p), p.comida + o.comida * k); if(p.comida < 0) { p.comida = 0; p.hambre += h } else p.hambre = Math.max(0, p.hambre - h * 2)
            this.com.pasa(s, p, h)
            const quiere = clamp(this.porque(s, p).reduce((a, [, n]) => a + n, 0), 0, 100); p.animo += (quiere - p.animo) * Math.min(1, h / 20); p.susto = Math.max(0, (p.susto ?? 0) - h * 0.6)
            // lo que se saca va al almacén: en el valle, directo; de fuera, en carro
            if(s.hogar) { for(const m of Object.keys(C)) { v.acopio[m] = Math.max(0, (v.acopio[m] ?? 0) + C[m]); delete C[m] } }
        }
        for(const q of [...D.viajes]) if((q.h -= h) <= 0) { D.viajes.splice(D.viajes.indexOf(q), 1); this.llega(q) }
        D.h += h; while(D.h >= 24) { D.h -= 24; D.dia++; this.amanece() } this.vida.changed?.()
    }
    // la obra: van a la primera sin acabar, gastando material
    trabaja(s, p, turnos)
    {
        for(const c of p.casas) { if(c.p >= 1) continue; const E = EDIFICIOS[c.t], q = Math.min(turnos / E.turnos, 1 - c.p), no = gastar(this.vida, E.material, q); if(no) { if(c.falta !== no) { c.falta = no; this.apunta(s, `La obra (${E.nombre.toLowerCase()}) se para: falta ${no}`, true) } return } c.falta = null; c.p = Math.min(1, c.p + q); this.ensena(s, c); if(c.p >= 1) this.acaba(s, p, c); return }
        this.globos?.trabaja(s, turnos)
    }
    acaba(s, p, c) { c.p = 1; const E = EDIFICIOS[c.t]; this.apunta(s, `${E.nombre} ${E.plural ? 'terminadas' : E.m || /^(Pozo|Granero|Colmado|Cuartelillo)$/.test(E.nombre) ? 'terminado' : 'terminada'}`, true); this.ensena(s, c); this.obra.changed = (this.obra.changed ?? 0) + 1; this.guarda() }
    llega(q)
    {
        const s = this.sitio(q.a), p = this.de(q.a), h = p ? s : this.sitio('valle'), o = p ?? this.de('valle'); let sobra = 0; if(q.riesgo && !this.sinSustos && Math.random() < q.riesgo) { for(const m in q.c) q.c[m] = Math.ceil(q.c[m] / 2); this.onPay?.(`Asaltan el carro${q.de ? ` de ${q.de}` : ''} por el camino: se llevan la mitad`) } for(const [m, n] of Object.entries(q.c)) { const r = this.com.suma(h, o, m, n); if(r > 0.5) sobra += this.com.vende(m, r) }
        const l = Object.entries(q.c).map(([m, n]) => `${Math.round(n)} de ${nombreDe(m).toLowerCase()}`).join(', '); this.onPay?.(`Llega ${q.tren ? 'el tren' : 'el carro'}${q.de ? ` de ${q.de}` : ''} a ${h.nombre}: ${l}${sobra ? `. Lo que no cabía se ha vendido por ${Math.round(sobra)} $` : ''}`)
    }
    amanece()
    {
        this.com.amanece(); this.globos?.amanece()
        for(const s of this.mios)
        {
            const p = this.de(s.id); if(!p.gente) { p.solo = (p.solo ?? 0) + 1; for(const c of p.casas) if(c.p > 0.36 && chica(c)) { c.p = Math.max(0.35, c.p - 0.16); this.ensena(s, c, true) } continue } const sitio = this.caben(s, p) - p.gente
            // llega y se va gente
            if(sitio > 0 && p.animo > 45 && p.comida > p.gente * 0.8) { const n = Math.min(sitio, 1 + Math.floor((p.animo - 45) / 14) + (Math.random() < 0.4 ? 1 : 0) + this.com.tira(p)); p.gente += n; this.apana(s, p); this.apunta(s, n === 1 ? 'Llega un vecino nuevo' : `Llegan ${n} vecinos nuevos`, true); this.viste(s) }
            else if(p.animo < 26 || p.hambre > 30) { const n = Math.min(p.gente, 1 + Math.floor(p.gente * 0.08)); p.gente -= n; this.recorta(s, p); this.apunta(s, n === 1 ? 'Un vecino hace las maletas' : `${n} vecinos se marchan: ${p.hambre > 30 ? 'no hay qué comer' : 'aquí no se vive bien'}`, true); this.viste(s); if(!p.gente) this.apunta(s, 'Se va el último. No queda nadie', true) }
            const n = this.nivel(p); if(n > (p.nivel ?? this.nivel({ gente: p.base }))) { this.apunta(s, `Ya es ${n === 3 || n === 0 || n === 1 ? 'un' : 'una'} ${NIVELES[n][1].toLowerCase()}`, true); this.sound?.gleam?.() } p.nivel = n
            if(!this.sinSustos && this.d.dia > (p.nace ?? 0) + 2) this.sucede(s, p)
        }
        this.guarda()
    }
    // si falta comida, los recién llegados se buscan la vida en lo que la dé
    apana(s, p) { const k = ['campo', 'pesca', 'ganado'].filter(q => s.tierra[q]).sort((a, b) => this.rinde(s, p, b) - this.rinde(s, p, a))[0]; for(let i = 0; k && i < 40 && this.ocupados(p) < p.gente && this.dia(s, p).comida < 1; i++) p.tareas[k] = (p.tareas[k] ?? 0) + 1 }
    // un día cualquiera puede pasar algo. Con guardia, pozo y médico, menos
    sucede(s, p)
    {
        const guardia = (p.tareas.guardia ?? 0) * (this.tiene(p, 'cuartel') ? 2 : 1), pide = Math.max(1, p.gente / 18), r = Math.random(), casas = this.hechas(p).filter(c => c.t !== 'pozo' && chica(c))
        if(r < 0.025 && casas.length) { const c = pick(casas), pozo = this.tiene(p, 'pozo'); c.p = pozo ? 0.72 : 0.3; p.susto = 16; this.ensena(s, c, true); this.apunta(s, `Fuego en la noche: se quema ${EDIFICIOS[c.t].caben ? 'una casa' : (/^(granero|tienda|cuartel)$/.test(c.t) ? 'el ' : 'la ') + EDIFICIOS[c.t].nombre.toLowerCase()}${pozo ? ', pero llegan a tiempo con los cubos' : '. Sin pozo no hubo manera'}`, true); const sobra = p.gente - this.caben(s, p); if(sobra > 6) { p.gente -= sobra - 6; this.recorta(s, p); this.viste(s) } }
        else if(r < 0.055 && Math.random() > guardia / pide * 0.9) { const n = Math.round(Math.min(p.comida * 0.35, 20 + p.gente)), d = Math.min(Math.round(this.vida.dinero * 0.08), 80); p.comida -= n; this.vida.dinero -= d; p.susto = 14; this.apunta(s, `Bandidos de madrugada: se llevan ${n} raciones${d ? ` y ${d} $` : ''}. ${guardia ? 'La guardia no dio abasto' : 'Y nadie de guardia'}`, true) }
        else if(r < 0.07 && !this.tiene(p, 'medico') && p.gente > 12) { const n = 1 + Math.floor(p.gente * 0.04); p.gente -= n; p.susto = 10; this.recorta(s, p); this.viste(s); this.apunta(s, `Fiebres: ${n === 1 ? 'un vecino se marcha' : n + ' vecinos se marchan'} a que lo vea un médico`, true) }
        else if(r < 0.1 && (p.tareas.campo ?? 0) > 1) { const n = Math.round(p.tareas.campo * 8 * s.tierra.campo); p.comida = Math.min(this.despensa(s, p), p.comida + n); this.apunta(s, `Cosecha de las buenas: ${n} raciones de más`, true) }
        else if(r < 0.125 && s.tierra.oro + s.tierra.hierro > 0.5 && (p.tareas.hierro || p.tareas.oro)) { const n = Math.round(R(40, 110)); this.vida.dinero += n; this.apunta(s, `Dan con una veta: ${n} $`, true) }
    }

    // ── lo que se ve ──
    // los solares de cada sitio. En el valle, los que ya había y huecos junto a las aldeas; fuera, a los lados de dos calles que se cruzan
    traza(s)
    {
        if(s.lotes) return s.lotes; const T = (x, z) => this.player.terrain(x, z, 400); if(s.hogar) { const l = SOLARES.map(q => ({ ...q, y: 0 })); for(const h of [{ x: 0, z: 8 }, ...HAMLETS]) for(const a of [0.6, 1.9, 3.1, 4.4]) { if(l.length >= 30) break; const q = this.trabajos.spot(h.x + Math.cos(a) * 26, h.z + Math.sin(a) * 26, 6.4, 22); if(q && l.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 15.5) && this.tierras.lots.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 14) && this.talleres.list.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 17)) l.push({ x: q.x, z: q.z, y: 0, rot: Math.atan2(h.x - q.x, h.z - q.z), barrio: h.name ?? 'la plaza' }) } return s.lotes = l }
        if(s.ciudad) { s.calles = [[{ x: 690, z: -25 }, { x: 812, z: -25 }], [{ x: 750.5, z: -57 }, { x: 750.5, z: 6 }]]; return s.lotes = this.reparte(s, 750.5, -25, 0, T).filter(l => Math.abs(l.z + 25) < 28) }
        // el mejor sitio de los alrededores: seco, llano y con hueco para las casas
        const g = azar(s.id) * Math.PI, c = Math.cos(g), n = Math.sin(g), pide = { 1: 24, 2: 16, 3: 10 }[s.k] ?? 8, seco = (x, z) => { const y = T(x, z); for(let a = 0; a < 6.28; a += 0.785) for(const d of [5, 11]) { const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, w = waterAt(X, Z); if(w !== null && w > T(X, Z) - 0.25 || Math.abs(T(X, Z) - y) > 1.6) return false } return shore(x, z) > 25 }
        let mejor = null; for(let d = 0; d <= 210 && !(mejor?.out.length >= pide); d += 30) for(let a = 0, N = d ? Math.round(d / 12) : 1; a < N; a++) { const x = s.x + Math.cos(a / N * 6.283) * d, z = s.z + Math.sin(a / N * 6.283) * d; if(!seco(x, z)) continue; const out = this.reparte(s, x, z, g, T); if(!mejor || out.length > mejor.out.length) mejor = { x, z, out }; if(out.length >= pide) break }
        if(mejor) { s.x = mejor.x; s.z = mejor.z; s.y = T(s.x, s.z) } const at = (u, v) => ({ x: s.x + u * c + v * n, z: s.z - u * n + v * c })
        s.calles = [[at(-62, 0), at(62, 0)], [at(0, -44), at(0, 44)]]; return s.lotes = mejor?.out ?? []
    }
    reparte(s, x0, z0, g, T)
    {
        const c = Math.cos(g), n = Math.sin(g), out = [], y0 = T(x0, z0), at = (u, v) => ({ x: x0 + u * c + v * n, z: z0 - u * n + v * c })
        for(const [u, v, f] of LADOS) { if(out.length >= 30) break; const p = at(u, v), y = T(p.x, p.z), q = f + g; let lo = y, hi = y, mal = shore(p.x, p.z) < 25; for(let a = 0; a < 6.28 && !mal; a += 0.785) { const X = p.x + Math.cos(a) * 4.6, Z = p.z + Math.sin(a) * 4.6, h = T(X, Z), w = waterAt(X, Z); lo = Math.min(lo, h); hi = Math.max(hi, h); if(w !== null && w > h - 0.2) mal = true } if(mal || hi - lo > 1.3 || Math.abs(y - y0) > 9) continue; out.push({ ...p, y: lo + (hi - lo) * 0.35 + 0.02, rot: q, barrio: s.nombre }) }
        return out
    }
    // al cargar, y al fundar: calles, suelo pelado, tiendas, casas y gente
    levanta(s)
    {
        this.traza(s); if(s.hogar) { this.monta(s); this.viste(s); return } if(s.puesto) return; s.puesto = true; const L = s.lotes; despeja(s.x, s.z, 15); for(const l of L) despeja(l.x, l.z, 9)
        const larga = Math.max(...L.map(l => Math.hypot(l.x - s.x, l.z - s.z)), 20) + 4; for(const [a, b] of s.calles) { const l = [], d = Math.hypot(b.x - a.x, b.z - a.z), N = Math.ceil(d / 4); for(let i = 0; i <= N; i++) { const x = a.x + (b.x - a.x) * i / N, z = a.z + (b.z - a.z) * i / N; if(Math.hypot(x - s.x, z - s.z) < larga && waterAt(x, z) === null) l.push([x, z]) } if(l.length > 1) calle(l) }
        pela(s.x, s.z, 9); for(const l of s.ciudad ? [] : L) pela(l.x, l.z, 6.6); if(s.ciudad) pela(722, -39, 8); this.bosque.rehaz(s.x, s.z, 90); this.relieve.rehaz(s.x, s.z, 90); this.pradera.centro = null
        const F = s.ciudad ? { x: 722, z: -39 } : { x: s.x, z: s.z }, y = this.player.terrain(F.x, F.z, 400), m = this.trabajos.monta({ x: F.x, y, z: F.z }, 0.4); s.campo = m; this.trabajos.alza(m, 1); (this.trabajos.fogatas ??= []).push({ ...F }); if(s.cartel) { this.quita(s) }
        this.comarca(s); this.monta(s); this.viste(s)
    }
    monta(s) { for(const c of this.de(s.id).casas) this.ensena(s, c) }
    ensena(s, c, rota = false)
    {
        if(!chica(c)) return this.ciudad.ensena(c)
        const E = EDIFICIOS[c.t], l = this.lote(s, c); if(!l) return; const id = `${s.id}:${c.l}`; if(!l.pelado)
        {
            l.pelado = true; if(l.propio) { const m = this.mide(c.t); l.segado = this.desbroce.dentro(l.x, l.z, l.rot, m.hw, m.hd, 2.2); this.desbroce.pon(l.segado, false) }
            if(s.hogar) { this.mask?.pela?.(l.x, l.z, c.t === 'pozo' ? 3 : 6); this.tala(l) } else if(l.propio) { despeja(l.x, l.z, 8); pela(l.x, l.z, c.t === 'pozo' ? 3 : 6); this.bosque.rehaz(l.x, l.z, 12); this.relieve.rehaz(l.x, l.z, 12); this.pradera.centro = null }
        }
        if(c.t === 'pozo') return this.pozo(s, l, c); const O = this.obra; let q = O.own.get(id); if(q && (rota || q.tipo !== c.t)) { this.desmonta(id); q = null }
        if(!q) { q = O.plan(id, c.g ? { ...l, rot: l.rot + c.g * Math.PI / 2 } : l, E.modelo, c.o ?? this.tono(id, c.t)); q.tipo = c.t; if(LETRA[c.t]) this.rotulo(q, E, LETRA[c.t]) } O.show(id, c.p)
    }
    rotulo(q, E, bg) { const m = MODELOS[E.modelo], b = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.46, 0.05), new THREE.MeshStandardNodeMaterial({ map: signTexture(E.nombre.toUpperCase(), { width: 1024, height: 204, bg, fg: '#f0dcae', font: `${E.nombre.length > 11 ? 84 : 108}px Rye, Georgia, serif` }), roughness: 0.75 })); b.position.set(q.P.door.x, 3.28, m.D / 2 + 1.33); b.castShadow = true; b.userData.propio = true; q.group.add(b); q.letrero = b }
    brocal(distance = 0)
    {
        const g = new THREE.Group(); const k = new Mason(77), st = stuff('stone'), w = stuff('drift'); for(let r = 0; r < 4; r++) for(let i = 0; i < 13; i++) { const a = (i + r * 0.5) / 13 * 6.283; k.stone(st, 0.5, 0.24, 0.27, Math.sin(a) * 0.98, 0.12 + r * 0.23, Math.cos(a) * 0.98, { ry: a }) } for(const e of [-1, 1]) { k.log(w, [e * 1.12, 0, 0], [e * 1.12, 2.35, 0], 0.075, { sides: 9 }); k.log(w, [e * 1.12, 2.25, -0.62], [e * 1.12, 2.25, 0.62], 0.05, { sides: 8 }) } k.log(w, [-1.2, 1.72, 0], [1.2, 1.72, 0], 0.075, { sides: 10 }); k.log(w, [-1.35, 2.72, 0], [1.35, 2.72, 0], 0.05, { sides: 8 }); for(const e of [-1, 1]) for(let i = 0; i < 9; i++) k.box(w, 0.3, 0.028, 1.02, -1.28 + i * 0.32, 2.47, e * 0.42, { rx: e * 0.62 }); k.log(stuff('rope'), [0, 1.66, 0], [0, 0.98, 0], 0.014, { sides: 6 }); k.log(w, [0, 0.98, 0], [0, 0.72, 0], 0.13, { sides: 12, taper: 0.86 })
            const agua = new THREE.Mesh(new THREE.CircleGeometry(0.86, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial({ color: '#0c1a1c', roughness: 0.12 })); agua.position.y = 0.3; g.add(agua); k.build(g, { distance }); return g
    }
    pozo(s, l, c)
    {
        if(!l.pozo) { const g = this.brocal(150); g.position.set(l.x, l.y, l.z); g.rotation.y = l.rot; this.scene.add(g); l.pozo = g; const b = l.brocal = { x: l.x, z: l.z, r: 1.18, top: l.y + 1 }; this.colliders.circles.push(b); this.obra.changed = (this.obra.changed ?? 0) + 1 }
        l.pozo.scale.setScalar(c.p >= 1 ? 1 : 0.35 + c.p * 0.6)
    }
    // en el valle, el árbol que estorbe
    tala(l) { const V = this.gente.interiors; void V; for(let i = Math.floor((l.x - 7) / 32); i <= Math.floor((l.x + 7) / 32); i++) for(let j = Math.floor((l.z - 7) / 32); j <= Math.floor((l.z + 7) / 32); j++) { const k = i * 4096 + j, t = this.bosque.trees.get(k); if(t) this.bosque.trees.set(k, t.filter(q => Math.hypot(q.x - l.x, q.z - l.z) > 7)) } this.bosque.at = null }

    // ── la gente ──
    comarca(s) { const G = this.gente, r = Math.min(74, Math.max(...s.lotes.map(l => Math.hypot(l.x - s.x, l.z - s.z)), 14) + 12), box = { x0: s.x - r, x1: s.x + r, z0: s.z - r, z1: s.z + r }, shapes = s.calles.map(([a, b]) => ({ type: 'path', ax: a.x, az: a.z, bx: b.x, bz: b.z, r: 1.6 })), plaza = [{ x: s.x + 5, z: s.z + 4 }, { x: s.x - 5, z: s.z + 5 }, { x: s.x + 1, z: s.z - 7 }]
        const a = { id: s.id, nombre: s.nombre, box, plaza, gente: [], people: [], groups: plaza.map(q => ({ ...q, who: [], next: 0, speaker: null })), dist: 1e9, sights: plaza, lamps: [], nuestra: true }; a.nav = new Camino({ ...box, hub: plaza[0] }, { colliders: this.colliders, shapes, rails: [], ground: (x, z) => this.player.terrain(x, z, 400) }); G.areas.push(a); s.area = a }
    dentro(s, l) { return (s.area ? [s.area] : this.gente.areas).some(a => l.x > a.box.x0 && l.x < a.box.x1 && l.z > a.box.z0 && l.z < a.box.z1) }
    // el tajo en el que están los albañiles de una comarca, para que se les vea
    tajo(a) { for(const s of this.mios) { const p = this.de(s.id); for(const c of p.casas) if(c.p < 1 && c.t !== 'pozo' && chica(c)) { const l = s.lotes && this.lote(s, c), q = l && this.obra.own.get(`${s.id}:${c.l}`); if(q && l.x > a.box.x0 && l.x < a.box.x1 && l.z > a.box.z0 && l.z < a.box.z1) return { active: q.lot, index: 0, site: () => q, phase: this.obra.phaseOf(c.p) } } } return { active: null } }
    // quien aún no tiene casa propia en el valle vive en una de las de siempre, cada uno en la suya: antes salían todos de la plaza
    prestada(id) { const G = this.gente, l = G.interiors.houses.flatMap((h, k) => { const d = h.door, area = d && G.areas.find(a => !a.nuestra && d.x > a.box.x0 && d.x < a.box.x1 && d.z > a.box.z0 && d.z < a.box.z1); return area ? [{ k, area }] : [] }); return l.length ? l[Math.floor(azar(id + 'h') * l.length)] : null }
    // pone en la calle a los vecinos nuevos: cada uno con su casa, su nombre y su oficio, siempre los mismos
    viste(s)
    {
        const p = this.de(s.id), G = this.gente; if(!G.ready || !p) return; const casas = this.hechas(p).filter(c => EDIFICIOS[c.t].caben), camas = casas.flatMap(c => Array(EDIFICIOS[c.t].caben).fill(c)), lista = Object.entries(p.tareas).flatMap(([k, n]) => Array(n).fill(k)); s.vecinos ??= []
        const hay = Math.min(s.hogar ? 16 : 18, Math.max(0, p.gente - (s.hogar ? p.base : 0))); while(s.vecinos.length > hay) { const q = s.vecinos.pop(), i = q.area.people.indexOf(q); G.drop(q); if(i >= 0) q.area.people.splice(i, 1); const j = G.people.indexOf(q); if(j >= 0) G.people.splice(j, 1); if(G.talking === q) G.onLeave?.(q) }
        for(let i = 0; i < hay; i++)
        {
            const id = `${s.id}#${i}`, e = azar(id), sexo = e < 0.5 ? 'm' : 'f', c = camas[i % Math.max(1, camas.length)], k = lista[Math.floor((i + 0.5) / hay * lista.length)] ?? null, oficio = PASO[k]?.[sexo === 'm' ? 0 : 1] ?? 'paseante', casa = c && chica(c) && this.dentro(s, this.lote(s, c)) ? `${s.id}:${c.l}` : null, puerta = casa ? null : c && !chica(c) ? ((l) => ({ x: l.x + Math.sin(l.rot) * 6.4, z: l.z + Math.cos(l.rot) * 6.4, rot: l.rot }))(this.lote(s, c)) : { x: s.x + Math.cos(i * 1.3) * 4.2, z: s.z + Math.sin(i * 1.3) * 4.2, rot: -i * 1.3 }
            let q = s.vecinos[i]; const l = c && this.lote(s, c), H = s.hogar && !casa ? this.prestada(id) : null, area = H?.area ?? s.area ?? G.areas.find(a => l && l.x > a.box.x0 && l.x < a.box.x1 && l.z > a.box.z0 && l.z < a.box.z1) ?? G.areas[0]
            if(!q) { const L = NOMBRES[sexo], T = TRAJES[sexo], hue = azar(id + 'c'); q = G.born(area, { id, nombre: (() => { let k = Math.floor(azar(id + 'n') * L.length); while(s.vecinos.some(o => o.nombre === L[k])) k = (k + 1) % L.length; return L[k] })(), sexo, avatar: T[Math.floor(azar(id + 't') * T.length)], edad: 20 + Math.floor(azar(id + 'e') * 40), oficio, voz: VOCES[Math.floor(azar(id + 'v') * 6)], libre: azar(id + 'l') < 0.6, casa: casa ?? H?.k ?? 0, dye: [0.12 + hue * 0.3, 0.1 + azar(id + 'd') * 0.22, 0.08 + (1 - hue) * 0.25, 0.8] }); s.vecinos.push(q); q.awake = false }
            q.oficio = oficio; q.casa = casa ?? H?.k ?? q.casa; q.door = H ? G.doorOf(H.k) : casa && this.obra.own.get(casa)?.solid === 3 ? G.doorOf(casa) : puerta ?? { x: area.plaza[0].x + 3, z: area.plaza[0].z + 3, rot: 0 }; if(q.x === undefined || !q.awake) { q.x = q.door.x; q.z = q.door.z; q.y = this.player.terrain(q.x, q.z, 400) } q.fields = q.pens = q.shore = q.work = q.block = undefined
        }
    }

    // ── sitios por descubrir: un cartel clavado donde se puede acampar
    prepara() { for(const s of this.mios) this.levanta(s) }
    clava(s) { if(s.cartel || this.de(s.id)) return; this.traza(s); const y = this.player.terrain(s.x, s.z, 400), T = this.tierras, g = new THREE.Group(), a = new THREE.Mesh(T.frame, T.wood), cara = new THREE.MeshStandardNodeMaterial({ map: signTexture(s.nombre.toUpperCase(), { width: 512, height: 232, bg: '#6a4a2c', fg: '#f6e7c4', font: `${s.nombre.length > 12 ? 40 : 54}px Rye, Georgia, serif`, sub: 'TIERRA SIN DUEÑO' }), roughness: 0.8 }), b = new THREE.Mesh(T.board, cara), c = new THREE.Mesh(T.board, cara); c.rotation.y = Math.PI; a.castShadow = a.receiveShadow = true; g.add(a, b, c); g.position.set(s.x, y, s.z); g.rotation.y = azar(s.id) * 6; this.scene.add(g); const solid = { x: s.x, z: s.z, r: 0.5, top: y + 1.75 }; this.colliders.circles.push(solid); s.cartel = { g, solid } }
    quita(s) { s.cartel.g.removeFromParent(); s.cartel.solid.off = true; s.cartel.solid.r = 0; s.cartel = null }
    aqui(p) { return this.sitios.find(s => !s.hogar && !this.de(s.id) && this.visto(s.id) && Math.hypot(s.x - p.x, s.z - p.z) < 3.2) ?? null }
    obraAqui(p) { for(const s of this.mios) { if(!s.lotes || Math.hypot(s.x - p.x, s.z - p.z) > 620) continue; for(const c of this.de(s.id).casas) if(c.p < 1) { const l = this.lote(s, c); if(l && (chica(c) ? Math.hypot(l.x - p.x, l.z - p.z) < 8.2 : Math.hypot(Math.max(0, Math.abs(p.x - l.x) - Math.max(l.hw, l.hd)), Math.max(0, Math.abs(p.z - l.z) - Math.max(l.hw, l.hd))) < 3.4)) return { s, c, l } } } return null }
    action()
    {
        const p = this.player.position, P = this.player; if(P.busy || P.seat || P.montura) return null; const s = this.aqui(p); if(s) return { label: `Asentarse en ${s.nombre}`, run: () => this.paneles.open({ kind: 'fundar', id: s.id }) }
        const o = this.obraAqui(p); if(o) return { label: `Construir: ${EDIFICIOS[o.c.t].nombre.toLowerCase()}`, run: () => this.trabajos.start('obra', { id: 'pueblo', clip: 'clavar', tool: 'martillo', sound: 'martillo', hit: () => this.golpe(o) }) }; return null
    }
    golpe({ s, c }) { const p = this.de(s.id), E = EDIFICIOS[c.t], no = gastar(this.vida, E.material, Math.min(1 - c.p, 0.13 / E.turnos)); if(no) return no; c.p = Math.min(1, c.p + 0.13 / E.turnos); c.falta = null; this.ensena(s, c); if(c.p >= 1) { this.acaba(s, p, c); return 'fin' } return null }
    // el pueblo en el que se está, o el valle
    cercano() { const p = this.player.position; let best = this.sitio('valle'), d = 1e9; for(const s of this.mios) { const e = Math.hypot(s.x - p.x, s.z - p.z); if(e < d) { d = e; best = s } } return best }

    update(dt)
    {
        if((this.reloj -= dt) > 0) return; this.reloj = 0.6; const p = this.player.position
        if(!this.visto('Iron Bay') && this.ferro?.isOpen(1)) { this.d.vistos.push('Iron Bay'); this.onPay?.('El tren ya llega a Iron Bay: junto al apeadero hay sitio para una ciudad entera. Míralo en P → Tus pueblos'); this.guarda() }
        for(const s of this.sitios) { if(s.hogar) continue; const d = Math.hypot(s.x - p.x, s.z - p.z); if(!this.visto(s.id) && d < 170 + s.r) { this.d.vistos.push(s.id); const v = virtudes(s.tierra); this.ui.toast(`Has descubierto ${s.nombre}${v.length ? `: ${v.slice(0, 3).join(', ')}` : ''}`); this.sound?.gleam?.(); this.guarda() } if(d < 700 && this.visto(s.id) && !this.de(s.id)) this.clava(s) }
        const h = this.gente.hour, luz = h > 19 || h < 6; void luz
    }
}
// dónde caen las casas, en la rejilla de las dos calles: a lo largo, a cada lado, y mirando a la calle
const LADOS = []; for(const u of [13, -13, 27, -27, 41, -41, 55, -55]) for(const e of [1, -1]) LADOS.push([u, e * 9.5, e > 0 ? Math.PI : 0]); for(const v of [24, -24, 38, -38]) for(const e of [1, -1]) LADOS.push([e * 9.5, v, e > 0 ? -Math.PI / 2 : Math.PI / 2]); for(const u of [27, -27, 41, -41]) for(const e of [1, -1]) LADOS.push([u, e * 25, e > 0 ? 0 : Math.PI])
void slope; void COMARCAS
