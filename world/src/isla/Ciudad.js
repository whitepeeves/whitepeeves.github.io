import * as THREE from 'three/webgpu'
import { City, LOTS, LOOP, S, LAP, loopAt } from '../world/City.js'
import { Puerto } from '../world/Puerto.js'
import { Tranvia } from '../world/Tranvia.js'
import { Estacion } from '../world/Estacion.js'
import { QUAY } from '../world/island.js'
import { loadModel } from '../world/glb.js'
import { farGeometry } from '../world/lod.js'
import { Mason, stuff } from '../world/mason.js'
import { fromLibrary } from '../world/materials.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { despejaCaja, parche } from '../world/wild.js'
import { pela } from './Relieve.js'

// Iron Bay no existe al empezar: es una explanada junto al mar en la que para el tren. Se acampa, se levantan casas y, cuando hay gente,
// se le van encargando las obras grandes: la estación de villa, las calles, el muelle, las casas de pisos, el banco… y al final la gran
// estación de tres andenes. Cada una tiene su sitio en el plano, y sube hilada a hilada entre andamios.
export const IRON = { id: 'Iron Bay', nombre: 'Iron Bay', x: 750, z: -25, y: 0, r: 110, k: 0, ciudad: true }
const PI = Math.PI, ESTACION = 2 // cuál es en gran.js
const pisoDe = ([id, x, z, rot, , , nombre], i) => ({ l: 'c' + i, id, x, z, rot, y: 0, hw: id === 'hotel' ? 8.4 : id === 'banco' ? 7.4 : id === 'almacen' ? 8.4 : id === 'fabrica' ? 16.4 : id === 'central' ? 10.4 : 5.2, hd: id === 'fabrica' ? 17.4 : id === 'banco' ? 7.8 : id === 'hotel' ? 7.4 : 6.6, alto: { hotel: 17, banco: 11, almacen: 9, fabrica: 15, central: 10 }[id] ?? 15, rotulo: nombre, lote: i })
const CASAS = LOTS.map(pisoDe), de = (r) => CASAS.filter(q => r.test(q.id))
for(const q of CASAS) if(q.id === 'fabrica') { q.x += Math.sin(q.rot) * -10; q.z += Math.cos(q.rot) * -10 } // el modelo cae hacia atrás de su puerta
const caja = (l, x, z, hw, hd, alto) => ({ l, x, z, rot: 0, y: 0, hw, hd, alto })
export const SITIOS = {
    parada: [{ ...caja('cparada', 751, -83, 33, 18, 12), tajo: [751, -75, 20.6, 4.6] }], calles: [caja('ccalles', 775, 48, 86, 41, 0)], plaza: [caja('cplaza', 746, 41, 24, 20, 8)], muelle: [caja('cmuelle', 768, 105, 70, 9, 0)], piso: de(/^piso/), hotel: de(/hotel/), banco: de(/banco/), almacen: de(/almacen/), fabrica: de(/fabrica/), central: de(/central/), tranvia: [caja('ctranvia', 866, 17, 11, 9, 8)], gran: [{ ...caja('cgran', 751, -78, 46, 25, 20), tajo: [746, -62.2, 37, 7] }],
}
export const TODOS = Object.values(SITIOS).flat()
const DE = new Map(TODOS.map(q => [q.l, q]))

// lo que se puede encargar. pide: lo que tiene que haber antes · desde: vecinos · renta: $ al día · m: es masculino
export const GRANDES = {
    parada: { nombre: 'Estación de villa', uno: true, desde: 8, tren: true, animo: 8, renta: 15, turnos: 60, material: { labrada: 160, viga: 120, tabla: 220, clavos: 260 }, texto: 'Con vestíbulo, cantina, correos y una nave de hierro sobre las vías. Sustituye al apeadero.' },
    calles: { nombre: 'Calles adoquinadas', plural: true, uno: true, desde: 14, animo: 8, renta: 0, turnos: 55, material: { grava: 160, labrada: 260 }, texto: 'La avenida de la estación y la vuelta del centro, con aceras y farolas. Sin ellas no hay ciudad.' },
    muelle: { nombre: 'Muelle', m: true, uno: true, desde: 18, renta: 25, turnos: 50, material: { labrada: 220, viga: 110, tabla: 90 }, texto: 'Muro de sillería, grúas y sitio para atracar. Llegan un vapor y una goleta.' },
    piso: { nombre: 'Casa de pisos', desde: 20, caben: 12, renta: 6, pide: ['calles'], turnos: 34, material: { labrada: 90, viga: 60, tabla: 110, clavos: 120 }, texto: 'Tienda abajo y vecinos arriba: viven doce, y el alquiler deja algo.' },
    almacen: { nombre: 'Tinglado del puerto', m: true, desde: 24, renta: 10, pide: ['muelle'], turnos: 28, material: { labrada: 60, viga: 70, tabla: 140, clavos: 120 }, texto: 'Donde se guarda lo que traen los barcos.' },
    plaza: { nombre: 'Plaza y mercado', uno: true, desde: 30, animo: 12, renta: 15, pide: ['calles'], turnos: 40, material: { labrada: 120, viga: 80, tabla: 120, hierro: 40 }, texto: 'Fuente, quioscos, bancos y un mercado de hierro.' },
    hotel: { nombre: 'Gran Hotel', m: true, uno: true, desde: 45, animo: 6, renta: 35, pide: ['calles', 'parada'], turnos: 60, material: { labrada: 180, viga: 110, tabla: 240, clavos: 260 }, texto: 'Para quien llega en tren y paga bien.' },
    banco: { nombre: 'Banco de la Isla', m: true, uno: true, desde: 60, renta: 45, pide: ['plaza'], turnos: 60, material: { labrada: 320, viga: 60, hierro: 60 }, texto: 'Columnas, caja fuerte y señores con chaleco.' },
    fabrica: { nombre: 'Hilaturas Iron Bay', plural: true, uno: true, desde: 75, renta: 80, pide: ['calles', 'muelle'], turnos: 90, material: { labrada: 300, viga: 160, tabla: 180, hierro: 120 }, texto: 'Telares, chimenea y gasómetro. Da más dinero que ninguna otra cosa.' },
    central: { nombre: 'Central eléctrica', uno: true, desde: 95, renta: 30, pide: ['fabrica'], turnos: 70, material: { labrada: 220, viga: 90, hierro: 160 }, texto: 'Dos dinamos y dos chimeneas. Hace falta para el tranvía.' },
    tranvia: { nombre: 'Tranvía', m: true, uno: true, desde: 110, animo: 10, renta: 40, pide: ['central', 'plaza'], turnos: 80, material: { carril: 90, viga: 80, hierro: 140, clavos: 200 }, texto: 'Dos coches dando la vuelta al centro, con su hilo y sus cocheras.' },
    gran: { nombre: 'Gran estación', uno: true, desde: 130, animo: 15, renta: 90, pide: ['parada', 'plaza'], turnos: 160, material: { labrada: 700, viga: 300, tabla: 320, hierro: 320, clavos: 500 }, texto: 'Tres andenes bajo una nave de hierro y cristal, pasarela y torre del reloj. Mientras dura la obra se para en un apeadero.' },
}
for(const e of Object.values(GRANDES)) e.ciudad = true

export class Ciudad
{
    constructor({ scene, colliders, assets, interiors, vapour, railway, daylight, train, player, animals, ui, sound, rig, mapa })
    {
        Object.assign(this, { scene, colliders, assets, interiors, vapour, railway, daylight, train, player, animals, ui, sound, rig, mapa }); this.hechas = new Set(); this.obras = new Map(); this.cola = Promise.resolve(); this.orden = new Map()
        // el monte se retira un poco detrás de las vías, para que quepa la nave
        const p = parche(757, -100, 53, 25); for(let j = 0; j < 25; j++) for(let i = 0; i < 53; i++) { const x = p.x0 + i * 2, z = p.z0 + j * 2, k = j * 53 + i, y = p.y[k], d = Math.hypot(Math.max(0, 705 - x, x - 799), Math.max(0, -104.5 - z)), b = Math.min(i, 52 - i, j) / 5, w = Math.min(1, b), top = d * 1.35; p.y[k] = y + (Math.min(y, top) - y) * w }
    }
    fijo(l) { return DE.get(l) }
    // ── los modelos solo se traen cuando hacen falta
    async planos()
    {
        if(!this.city) { const c = this.city = new City({ scene: this.scene, colliders: this.colliders, assets: this.assets, interiors: this.interiors, vapour: this.vapour, railway: this.railway }); Object.assign(c, { daylight: this.daylight, rig: this.rig, animals: this.animals, fromLibrary, merge: mergeGeometries, clocks: [], onStop: n => this.ui.toast(`Tranvía: ${n}`), onBell: d => this.sound?.tram?.(d), ready: true }) }
        await this.city.prepara(); return this.city
    }
    villa() { return this.villas ??= (async () => { const R = this.railway, e = new Estacion({ scene: new THREE.Group(), colliders: { boxes: [], circles: [], seats: [] }, x: 751, z: -79.3, vuelta: true, loadModel, loadTexture: R.loadTexture, luz: R.luz, simplify: farGeometry, loadJson: n => fetch(`${import.meta.env.BASE_URL}models/${n}.json`).then(r => r.json()) }); await e.load(); e.onDoor = () => { if(this.sound?.ready) this.sound.door() }; return e })() }
    // el edificio suelto, sin puertas ni choques: para verlo antes de encargarlo y para la obra
    async maqueta(t, q)
    {
        const g = new THREE.Group(), pon = (o, x, z, ry = 0, y = 0) => { const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.y = ry; h.add(o); g.add(h) }
        if(t === 'parada') { const e = await this.villa(), o = e.shell.clone(true); if(e.detailed) { const alto = new Map(e.detailed.map(d => [d.low, d.high])); o.traverse(m => { if(m.isMesh && alto.has(m.geometry)) m.geometry = alto.get(m.geometry) }) } pon(o, 751, -79.3, PI) }
        else
        {
            const c = await this.planos(); if(q.lote !== undefined) { const [id, x, z, rot] = LOTS[q.lote]; pon(c.get(id), x, z, rot) } else if(t === 'plaza') { pon(c.get('mercado'), 746, 51.4, 0, 0.14); pon(c.get('fuente'), 746, 33.5, 0, 0.14); for(const x of [731, 761]) pon(c.get('quiosco'), x, 26.6, 0, 0.14) }
            else if(t === 'gran') { pon(c.get('estacion'), S.x, S.z); pon(c.get('nave'), S.x + 5.5, S.tracks); pon(c.get('andenes'), S.x, S.tracks); pon(c.get('pasarela'), S.x + 33, S.tracks) } else if(t === 'tranvia') { pon(c.get('cochera'), 866.4, 17, -PI / 2); g.add(this.aparte(c, () => c.catenary())) } else if(t === 'muelle') { for(const x of [733.5, 785.5]) pon(c.get('grua'), x, 104.6); g.add(this.aparte(c, () => c.wharf())) }
            else if(t === 'calles') g.add(this.aparte(c, () => { c.ground(); c.lights(p => p.z < 90) }))
        }
        g.updateMatrixWorld(true); return g
    }
    // hace una parte de la ciudad fuera del mundo, sin que estorbe el paso: una copia para la obra
    aparte(c, haz) { const g = new THREE.Group(), was = [c.scene, c.colliders, c.lamps, c.wire]; c.scene = g; c.colliders = { boxes: [], circles: [], seats: [] }; c.lamps = []; try { haz() } finally { [c.scene, c.colliders, c.lamps, c.wire] = was } g.updateMatrixWorld(true); const o = g.clone(true); o.traverse(m => { m.visible = true }); return o }
    ruta(t) { return t === 'tranvia' ? Array.from({ length: 90 }, (_, i) => { const p = loopAt(i / 89 * LAP); return [p.x, p.z] }) : null }

    // ── la obra: los triángulos se enseñan de abajo arriba, como si fuera subiendo la fábrica
    // eje: 1 de abajo arriba; las calles avanzan de la estación al mar (2), y el muelle y el hilo del tranvía, de punta a punta (0)
    prepara(g, eje = 1)
    {
        const v = new THREE.Vector3(), lista = [], tarde = []; let alto = -1e9, bajo = 1e9
        g.traverse(o =>
        {
            if(o.isInstancedMesh) { tarde.push(o); return } if(!o.isMesh && !o.isLine) return; if(!o.isMesh) { tarde.push(o); return } o.userData.live = true; const G = o.geometry, P = G.attributes.position, key = eje + G.uuid + (eje === 1 ? o.matrixWorld.elements.slice(4, 7).map(n => n.toFixed(2)) + o.matrixWorld.elements[13].toFixed(1) : o.matrixWorld.elements.map(n => n.toFixed(1))); let q = this.orden.get(key)
            if(!q)
            {
                const Y = new Float32Array(P.count); for(let i = 0; i < P.count; i++) Y[i] = v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).getComponent(eje); const I = G.index?.array ?? Uint32Array.from({ length: P.count }, (_, i) => i), n = Math.floor(I.length / 3), T = new Float32Array(n), O = new Uint32Array(n); for(let k = 0; k < n; k++) { T[k] = Math.max(Y[I[k * 3]], Y[I[k * 3 + 1]], Y[I[k * 3 + 2]]); O[k] = k } O.sort((a, b) => T[a] - T[b])
                const J = new Uint32Array(n * 3), H = new Float32Array(n); for(let k = 0; k < n; k++) { const a = O[k] * 3; J[k * 3] = I[a]; J[k * 3 + 1] = I[a + 1]; J[k * 3 + 2] = I[a + 2]; H[k] = T[O[k]] } this.orden.set(key, q = { J, H })
            }
            const h = new THREE.BufferGeometry(); for(const k in G.attributes) h.setAttribute(k, G.attributes[k]); h.setIndex(new THREE.BufferAttribute(q.J, 1)); h.boundingSphere = G.boundingSphere?.clone() ?? null; if(!h.boundingSphere) h.computeBoundingSphere(); h.boundingBox = G.boundingBox; o.geometry = h; lista.push({ o, H: q.H }); alto = Math.max(alto, q.H.at(-1) ?? 0); bajo = Math.min(bajo, q.H[0] ?? 0)
        })
        return { lista, tarde, eje, alto: lista.length ? alto : 0, bajo: lista.length ? bajo : 0 }
    }
    sube(w, p)
    {
        const y = w.eje === 1 ? -0.5 + (w.alto + 0.6) * Math.min(1, p * 1.02) : w.bajo + (w.alto - w.bajo + 0.1) * Math.min(1, p * 1.02); for(const o of w.tarde) o.visible = p > 0.88; for(const { o, H } of w.lista) { let a = 0, b = H.length; while(a < b) { const m = (a + b) >> 1; if(H[m] <= y) a = m + 1; else b = m } o.geometry.setDrawRange(0, a * 3); o.visible = a > 0 }
        const n = Math.min(Math.ceil(w.alto / 2.1), Math.floor(Math.max(0, y) / 2.1) + 1); if(w.eje === 1 && w.q.alto && n !== w.pisos) { w.pisos = n; this.andamio(w, n) } w.g.updateMatrixWorld(true)
    }
    andamio(w, n)
    {
        w.tablas?.removeFromParent(); w.tablas?.traverse(o => o.geometry?.dispose()); const g = w.tablas = new THREE.Group(), { q } = w, k = new Mason(q.x * 7 | 0), pal = stuff('log_side'), tab = stuff('drift'), [cx, cz, ax, az] = q.tajo ?? [q.x, q.z, q.hw, q.hd], A = ax + 0.9, B = az + 0.9, H = n * 2.1 + 0.9; g.position.set(cx, 0, cz); g.rotation.y = q.rot
        const lado = (x0, z0, x1, z1) =>
        {
            const L = Math.hypot(x1 - x0, z1 - z0), m = Math.max(2, Math.round(L / 3)), ux = (x1 - x0) / L, uz = (z1 - z0) / L, ry = Math.atan2(ux, uz); for(let i = 0; i <= m; i++) { const x = x0 + ux * L * i / m, z = z0 + uz * L * i / m; k.log(pal, [x, -0.2, z], [x + k.R(-0.05, 0.05), H + k.R(0, 0.5), z + k.R(-0.05, 0.05)], 0.06, { sides: 6 }) }
            for(let f = 1; f <= n; f++) { const y = f * 2.1 - 0.1; k.log(pal, [x0, y, z0], [x1, y, z1], 0.045, { sides: 5 }); for(const o of [0.2, 0.5]) k.box(tab, 0.26, 0.045, L, (x0 + x1) / 2 - uz * -o * w.dentro, y + 0.08, (z0 + z1) / 2 + ux * -o * w.dentro, { ry, shade: k.R(0.6, 1.05) }) } if(n > 1) k.log(pal, [x0, 0.2, z0], [x0 + ux * Math.min(L, 6), Math.min(H, 6), z0 + uz * Math.min(L, 6)], 0.04, { sides: 5 })
        }
        w.dentro = 1; lado(-A, -B, A, -B); lado(A, -B, A, B); lado(A, B, -A, B); lado(-A, B, -A, -B); k.build(g, { distance: 0 }); this.scene.add(g)
    }
    // pone una obra como va: c es { t, l, p } de la lista del pueblo
    get quedan() { return this.pendientes > 0 }
    ensena(c) { this.pendientes = (this.pendientes ?? 0) + 1; this.cola = this.cola.then(() => this.pone(c)).catch(e => console.warn('ciudad', c.t, e)).then(() => { this.pendientes-- }); return this.cola }
    async pone(c)
    {
        if(this.hechas.has(c.l)) return; const q = DE.get(c.l); if(!q) return
        if(c.p < 1)
        {
            let w = this.obras.get(c.l); if(!w) { if(c.t === 'gran') this.quitaVilla(); this.limpia(c.t, q); const g = await this.maqueta(c.t, q); w = { g, q, pisos: -1, ...this.prepara(g, { calles: 2, muelle: 0, tranvia: 0 }[c.t] ?? 1) }; if(q.alto) { w.choque = { x: q.x, z: q.z, hw: q.hw, hd: q.hd, rot: q.rot, h: 4 }; if(!/parada|gran|plaza/.test(c.t)) this.colliders.boxes.push(w.choque) } this.obras.set(c.l, w); this.scene.add(g) }
            this.sube(w, c.p); return
        }
        const w = this.obras.get(c.l); if(!w) this.limpia(c.t, q); await this.acaba(c.t, q); this.hechas.add(c.l); if(w) { w.g.removeFromParent(); w.tablas?.removeFromParent(); if(w.choque) w.choque.off = true; this.obras.delete(c.l) } this.onHecho?.(c)
    }
    // fuera árboles y hierba de donde va a ir
    limpia(t, q)
    {
        const c = Math.abs(Math.cos(q.rot)), s = Math.abs(Math.sin(q.rot)), hx = q.hw * c + q.hd * s, hz = q.hw * s + q.hd * c; despejaCaja(q.x, q.z, hx + 2, hz + 2)
        if(t === 'calles') { despejaCaja(750, -20, 9, 38); for(let x = 724; x < 782; x += 7) pela(x, -51.5, 6); for(let u = 0; u < LAP; u += 7) { const p = loopAt(u, -1.3); pela(p.x, p.z, 7.4) } for(let z = -52; z < 12; z += 6) pela(750.5, z, 7); for(let x = 712; x <= 782; x += 8) for(let z = 28; z < 66; z += 8) pela(x, z, 7) }
        else if(t === 'muelle') for(let x = QUAY.x0; x <= QUAY.x1 + 8; x += 8) for(const z of [90, 99, 106]) pela(x, z, 7); else for(let x = -hx; x <= hx + 3; x += 7) for(let z = -hz; z <= hz + 3; z += 7) pela(q.x + Math.min(x, hx), q.z + Math.min(z, hz), 5.6)
        this.bosque.rehaz(q.x, q.z, Math.max(hx, hz)); this.relieve.rehaz(q.x, q.z, Math.max(hx, hz) + 4); this.pradera.centro = null
    }
    quitaVilla()
    {
        const e = this.puesta; if(!e) return; this.puesta = null; e.group.removeFromParent(); this.colliders.remove(this.villaChoca); this.colliders.seats = this.colliders.seats.filter(o => !this.villaAsientos.has(o)); this.vapour.chimneys = this.vapour.chimneys.filter(h => Math.hypot(h.p.x - 751, h.p.z + 79) > 34); this.train.station = this.nada
        this.ferro.conEstacion?.delete(ESTACION); this.ferro.sync()
    }
    // suelo de la nave: balasto viejo entre andén y andén
    balasto() { const L = this.railway.luz, m = new THREE.MeshStandardNodeMaterial({ color: '#d3c8ba', roughness: 1 }), g = new THREE.PlaneGeometry(92, 33.4).rotateX(-PI / 2), u = g.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 92 * 0.41, u.getY(i) * 33.4 * 0.41); m.map = L.map('st_ballast', 'a', true); m.normalMap = L.map('st_ballast', 'n'); const o = new THREE.Mesh(g, m); o.position.set(751.5, 0.045, S.tracks); o.receiveShadow = true; this.scene.add(o) }
    sinApeadero() { (this.ferro.conEstacion ??= new Set()).add(ESTACION); this.ferro.sync() }
    // la obra acabada: con sus puertas, su gente dentro y sus luces
    async acaba(t, q)
    {
        if(t === 'parada')
        {
            if(this.hechas.has('cgran') || this.obras.has('cgran')) return; const e = await this.villa(), C = e.colliders; this.nada ??= this.train.station; this.villaChoca = [...C.boxes, ...C.circles]; this.villaAsientos = new Set(C.seats); this.colliders.boxes.push(...C.boxes); this.colliders.circles.push(...C.circles); this.colliders.seats.push(...C.seats)
            e.colliders = { boxes: this.colliders.boxes, circles: this.colliders.circles, seats: { push: (...l) => { for(const o of l) this.villaAsientos.add(o); this.colliders.seats.push(...l) } } }; e.scene = this.scene; this.scene.add(e.group); e.group.updateMatrixWorld(true); for(const [x, y, z] of e.data.smoke) this.vapour.chimney(e.group, x, y, z); this.puesta = this.train.station = e; this.sinApeadero(); return
        }
        const c = await this.planos(), n = c.lamps.length; this.player.city = c; this.train.central = c
        if(q.lote !== undefined) c.build(LOTS[q.lote]); if(t === 'fabrica' || t === 'central') c.works(t)
        if(t === 'calles') { c.ground(); c.lights(p => p.z < 90) } if(t === 'plaza') c.square()
        if(t === 'muelle') { c.wharf(); c.lights(p => p.z > 90); c.works('muelle'); const P = new Puerto(c); await P.load('muelle'); c.port = P } if(t === 'tranvia') { c.works('tranvia'); c.catenary(); c.tram = new Tranvia({ city: c, scene: this.scene, colliders: this.colliders }) }
        if(t === 'gran') { this.quitaVilla(); c.station(); c.nave = true; this.balasto(); this.sinApeadero() }
        this.daylight.spots.push(...c.lamps.slice(n))
    }
    update(dt, elapsed) { if(!this.city) return; this.city.hour = this.daylight.hour; if(!this.train.central) this.city.update(dt, elapsed, this.player) }
}
void LOOP
