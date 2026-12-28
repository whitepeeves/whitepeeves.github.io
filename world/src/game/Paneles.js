// Lo que se ve de la vida: barras y dinero arriba a la izquierda, y las ventanas de mochila, tienda y capataz.
import { COSA, COMIDA, UTIL, APEROS, GENERO, ICONOS, AGUANTE, PRECIO_ROPA, JORNAL, TURNO, COSTE_CAMPO, TOPE, CASAS, ALMACEN, CRUDO, PRECIO, RECETA, rinde, ARCON, CULTIVOS, TAMANOS, FAENA_CAMPO, cosechaDe, precioFinca, granero, lejos, rumbo } from './Vida.js'
import { MODELOS, TONES } from '../world/gente/obra.js'
import { NOMBRES, LAZO, lazo, PIENSO } from './Montura.js'
import { capaDe } from '../world/animales/Rebano.js'
import { CROP } from '../world/Trabajos.js'
import { PRENDAS } from './ropero.js'
import { TRAMOS, ESTACIONES, PERMISO, BILLETES, pedido, DESTAJO } from '../world/gran.js'
import { RUTAS, TOTAL, FIRMES } from '../world/calzada.js'

const BARS = [['salud', 'Salud', '#c0392b', false], ['comida', 'Comida', '#d68a2d', false], ['energia', 'Energía', '#5f8f3e', false], ['frio', 'Frío', '#4a86c5', true], ['calor', 'Calor', '#e0632c', true]]
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e }

// el dibujo de cada cosa, sacado de su modelo
export function icono(id, size = '') { const k = ICONOS.indexOf({ escombro: 'grava', dinamita: 'balas' }[id] ?? id), i = el('i', 'cosa ' + size); if(k >= 0) { i.style.backgroundImage = `url(${import.meta.env.BASE_URL}tex/vida_iconos.webp)`; i.style.backgroundPosition = `${(k % 6) / 5 * 100}% ${Math.floor(k / 6) / 7 * 100}%` } return i }
// prendas que salen de las pieles que traigas
const SASTRE = [{ da: 'zamarra', de: { piel: 2, piel_conejo: 2 } }, { da: 'guantes', de: { piel_conejo: 3 } }, { da: 'zahones', de: { piel: 3 } }, { da: 'chaleco_cuero', de: { piel: 2 } }, { da: 'guardapolvo', de: { piel_lobo: 3 } }, { da: 'poncho', de: { piel_oso: 1 } }]
const CLASES = [['todo', 'Todo'], ['mineral', 'Mineral'], ['campo', 'Cosecha'], ['comida', 'Comida'], ['caza', 'Caza'], ['util', 'Útiles']]

// lo excavado en una mina: los bocados de los mineros son mayores que los tuyos
const metros = (t) => { let q = 0; const d = atob(t); for(let i = 1; i < d.length; i += 3) q += d.charCodeAt(i) >> 6 ? 0.3 : 0.12; return Math.round(q).toLocaleString('es') }

export class Paneles
{
    constructor({ vida, ui, armario, peones, tierras })
    {
        Object.assign(this, { vida, ui, armario, peones, tierras }); this.view = null; this.obra = 'almacen'
        this.hud = document.getElementById('estado'); this.money = this.hud.querySelector('b'); this.bars = {}
        for(const [id, name, color, bad] of BARS) { const row = el('div', 'fila'), bar = el('span', 'barra'), fill = el('i'); fill.style.background = color; bar.append(fill); row.append(el('small', '', name), bar); this.hud.append(row); this.bars[id] = { row, fill, bad, last: -1 } }
        this.root = document.getElementById('ventana'); this.title = this.root.querySelector('h2'); this.sub = this.root.querySelector('header small'); this.body = this.root.querySelector('.cuerpo')
        this.root.querySelector('header button').addEventListener('click', () => this.close())
        this.gains = document.getElementById('ganado'); this.tab = 'todo'; this.pick = null; this.page = 'cosas'
        this.root.addEventListener('pointerdown', (e) => { if(e.target === this.root) this.close() })
    }
    draw()
    {
        const v = this.vida, money = `${Math.floor(v.dinero)} $`; if(this.money.textContent !== money) this.money.textContent = money
        for(const [id, b] of Object.entries(this.bars)) { const n = Math.round(v[id]); if(n === b.last) continue; b.last = n; b.fill.style.width = n + '%'; b.row.classList.toggle('mal', b.bad ? n > 65 : n < 22); if(b.bad) b.row.hidden = n < 6 }
    }

    get isOpen() { return this.ui.overlay === 'panel' }
    open(view)
    {
        if(this.ui.overlay && !this.isOpen) return
        this.view = view; this.ui.overlay = 'panel'; this.root.hidden = false; this.render(); this.ui.onOverlay?.(true)
    }
    close() { if(!this.isOpen) return; this.ui.overlay = null; this.root.hidden = true; this.ui.onOverlay?.(false) }
    toggle(view) { if(this.isOpen) this.close(); else this.open(view) }

    head(text) { this.body.append(el('h3', '', text)) }
    note(text) { this.body.append(el('p', 'nota', text)) }
    row(name, info, ...buttons)
    {
        const id = typeof buttons[0] === 'string' ? buttons.shift() : null, r = el('div', 'linea'), t = el('div'); if(id) r.append(icono(id)); t.append(el('b', '', name), el('span', '', info)); r.append(t)
        for(const [label, act, off] of buttons) { const b = el('button', '', label); b.type = 'button'; b.disabled = !!off; b.addEventListener('click', () => { const msg = act(); if(msg) this.ui.toast(msg); this.render() }); r.append(b) }
        this.body.append(r); return r
    }
    render()
    {
        if(!this.view) return
        const top = this.body.scrollTop; this.body.replaceChildren(); this.sub.textContent = `Tienes ${Math.floor(this.vida.dinero)} $`; this[this.view.kind](this.view); this.body.scrollTop = top
    }

    // lo que se va ganando, a un lado, con su dibujo
    gain(id, n = 1)
    {
        let q = [...this.gains.children].find(c => c.dataset.id === id && !c.classList.contains('ido')); if(!q) { q = el('div'); q.dataset.id = id; q.dataset.n = 0; q.append(icono(id), el('span')); this.gains.prepend(q); if(this.gains.children.length > 5) this.gains.lastChild.remove() }
        q.dataset.n = +q.dataset.n + n; q.querySelector('span').textContent = `+${q.dataset.n} ${COSA[id].nombre}`; q.classList.toggle('oro', id === 'oro'); q.style.animation = 'none'; void q.offsetWidth; q.style.animation = ''; clearTimeout(q.timer); q.timer = setTimeout(() => { q.classList.add('ido'); setTimeout(() => q.remove(), 400) }, 3200)
    }
    tabs(list, now, set) { const n = el('nav', 'pestanas'); for(const [id, label] of list) { const b = el('button', id === now ? 'on' : '', label); b.type = 'button'; b.addEventListener('click', () => { set(id); this.render() }); n.append(b) } this.body.append(n) }

    nota({ titulo, texto, firma, pie }) { this.title.textContent = titulo; this.sub.textContent = ''; const d = el('div', 'papel'); d.append(el('p', '', texto)); if(firma) d.append(el('p', 'firma', firma)); this.body.append(d); if(pie) this.note(pie) }
    // ── diario: el encargo en marcha, los mapas del tesoro y las leyendas
    diario(v)
    {
        const A = v.aventura, E = this.encargos, S = this.secretos, m = E.meta; this.note(`Encargos cumplidos: ${A.hechos}. ${A.fama < 10 ? 'Todavía no te conoce nadie' : A.fama < 40 ? 'Empiezan a hablar de ti' : A.fama < 90 ? 'Te conocen en todos los pueblos' : 'Hasta los bandidos saben tu nombre'}.`)
        this.head('Ahora'); if(m) this.row(m.titulo, this.way(m.x, m.z), ['Dejarlo', () => { if(this.dejar !== E.a) { this.dejar = E.a; return 'Vuelve a pulsar para dejarlo' } if(E.a[0][0] === 'h') return 'Esta historia no se deja a medias'; E.deja() }]); else this.note('Nada entre manos. Habla con la gente: quien busca ayuda lo lleva escrito junto al nombre.')
        if(!S) return // en la isla enorme, los tesoros y las leyendas aún no están
        this.head('La herencia de Casimiro'); this.note(A.cadena >= 6 ? 'Terminada. Padre e hija viven en la Aldea Blanca.' : A.cadena || E.a?.[0]?.[0] === 'h' ? `Capítulo ${Math.max(1, A.cadena)} de 6.` : A.hechos >= 2 ? 'Don Aurelio, el jefe de estación del pueblo, tiene una carta que nadie quiere llevar.' : 'Cumple un par de encargos y alguien confiará en ti.')
        this.head('Mapas del tesoro'); const mine = S.sitios.map((_, i) => i).filter(i => S.tiene(i)); if(!mine.length) this.note('Ninguno. Los venden los forasteros, los llevan los bandidos y aparecen en campamentos abandonados.')
        for(const i of mine) { const w = el('div', 'tesoro'), t = el('div'); t.append(el('b', '', S.sacado(i) ? 'Desenterrado' : `Mapa ${i + 1}`), el('span', '', S.sitios[i].pista)); w.classList.toggle('ya', S.sacado(i)); w.append(this.plano(i), t); this.body.append(w) }
        this.head('Animales de leyenda'); for(const [i, l] of S.LEYENDAS.entries()) this.row(l.nombre, S.cazada(i) ? 'Ya es historia' : l.pista)
    }
    // ── en la hoguera: carne y pescado a la brasa, o un guiso
    cocina()
    {
        const v = this.vida; this.title.textContent = 'En la hoguera'; const R = [['Asar carne', { carne: 1 }, 'asado', 'Llena mucho y quita el frío'], ['Asar pescado', { pescado: 1 }, 'asado', 'Con la piel tostada'], ['Guisar', { carne: 1, hortaliza: 1 }, 'estofado', 'Un cuenco caliente que levanta a un muerto'], ['Guiso de monte', { carne: 2, trigo: 1 }, 'estofado', 'Con el trigo hecho sopa']]
        for(const [name, de, da, text] of R) { const ok = Object.entries(de).every(([id, n]) => (v.bolsa[id] ?? 0) >= n); this.row(name, `${Object.entries(de).map(([id, n]) => `${n} de ${COSA[id].nombre.toLowerCase()}`).join(' y ')} · ${text}`, da, ['Cocinar', () => { for(const [id, n] of Object.entries(de)) v.take(id, n); v.add(da); this.gain(da); this.caza?.chisporrotea() }, !ok]) }
        this.note('Lo que cocines va a la mochila. Pulsa Q para comer.')
    }
    // ── tu caballo: cómo está y qué hacer con él
    caballo()
    {
        const v = this.vida, c = v.caballo, M = this.montura; if(!c) { this.title.textContent = 'Caballo'; return this.note('No tienes caballo. Acércate despacio a una manada, háblale con E hasta que se fíe y salta a su lomo.') }
        const a = M.mio, p = M.player.position, near = Math.hypot(a.x - p.x, a.z - p.z) < 3.2 && !M.player.montura, act = (fn) => () => { setTimeout(() => this.close(), 0); return fn() }; this.title.textContent = M.nombre
        this.row(`${LAZO[lazo(c.fe)][1]}`, `Un ${capaDe(c.seed)} que corre a ${Math.round(M.tope(a) * 3.6)} km/h. ${near ? 'Está a tu lado' : `Está a ${this.way(a.x, a.z)}. Con X lo llamas`}`, ['Otro nombre', () => { c.n = (c.n + 1) % NOMBRES.length }])
        this.bar('Confianza', c.fe / 100, Math.round(c.fe) + ' %'); this.bar('Limpio', c.li / 100, Math.round(c.li) + ' %'); this.bar('Comido', c.ha / 100, Math.round(c.ha) + ' %')
        if(near) { this.head('Cuidarlo'); this.row('Cepillarlo', 'Limpio luce más y se fía antes de ti', ['Cepillar', act(() => M.cepilla())]); this.row('Una caricia', 'Lo tranquiliza', ['Acariciar', act(() => M.caricia())]) }
        const food = Object.keys(PIENSO).filter(id => v.bolsa[id]); if(near) { if(food.length) for(const id of food) this.row(`${COSA[id].nombre} (llevas ${v.bolsa[id]})`, id === 'manzana' ? 'Lo que más le gusta' : 'Se lo come de tu mano', id, ['Darle una', () => M.come(id)]); else this.note('No llevas nada que le guste: manzanas, hortalizas, maíz o trigo.') }
        if(near) this.row('Dejarlo libre', 'Vuelve al monte y no regresa', [this.suelto ? '¿Seguro? Soltar' : 'Soltar', () => { if(!this.suelto) { this.suelto = true; return } this.suelto = false; setTimeout(() => this.close(), 0); M.libera() }])
        this.note('Montado: Mayúsculas para galopar y Espacio para saltar. Las vallas las salta solo si va con carrerilla.')
    }

    // ── mochila: el inventario, los aperos y la gente que trabaja para ti
    mochila()
    {
        const v = this.vida; this.title.textContent = 'Mochila'
        this.tabs([['cosas', 'Inventario'], ['aperos', 'Aperos'], ['gente', 'Tu gente'], ['tierras', 'Propiedades'], ...(this.pueblos_ ? [['pueblos_', 'Pueblos']] : []), ['obras_', 'Obras'], ['minas', 'Minas'], ['caballo', 'Caballo'], ['diario', 'Diario']], this.page, p => { if(p === 'obras_') this.view = { kind: 'obras' }; else if(p === 'pueblos_') this.view = { kind: 'pueblos' }; else this.page = p }); if(this.page === 'tierras') this.tierras_(v); else this[this.page](v)
    }
    cosas(v)
    {
        const kilos = v.peso, w = el('div', 'carga'), bar = el('span'), fill = el('i'); fill.style.width = Math.min(100, kilos / AGUANTE * 100) + '%'; w.classList.toggle('llena', kilos > AGUANTE * 0.85); bar.append(fill); w.append(el('small', '', 'Peso'), bar, el('small', '', `${kilos.toFixed(1).replace('.', ',')} / ${AGUANTE} kg`)); this.body.append(w)
        this.tabs(CLASES, this.tab, t => { this.tab = t })
        const items = [...ICONOS, 'dinamita'].filter(id => v.bolsa[id] && (this.tab === 'todo' || COSA[id].clase === this.tab)), grid = el('div', 'rejilla'); if(!items.includes(this.pick)) this.pick = items[0] ?? null
        for(let k = 0; k < Math.max(10, Math.ceil(items.length / 5) * 5); k++)
        {
            const id = items[k], b = el('button', 'hueco' + (id ? '' : ' vacio') + (id && id === this.pick ? ' on' : '')); b.type = 'button'; if(!id) b.disabled = true; else { b.title = COSA[id].nombre; b.append(icono(id), el('b', '', String(v.bolsa[id]))); b.addEventListener('click', () => { this.pick = id; this.render() }) } grid.append(b)
        }
        this.body.append(grid); if(!this.pick) return this.note(this.tab === 'todo' ? 'No llevas nada. Pica en una mina, cosecha en un campo o compra en una tienda.' : 'Nada de esto por ahora.')
        const id = this.pick, c = COSA[id], card = el('div', 'ficha'), t = el('div'); t.append(el('b', '', `${c.nombre} × ${v.bolsa[id]}`), el('p', '', c.texto)); const facts = el('span', 'datos', [GENERO[id] ? `Vale ${c.precio} $` : null, `${String(c.peso).replace('.', ',')} kg`, c.come ? `Comida +${c.come}` : null, c.refresca ? 'Quita el calor' : null, c.calienta ? 'Quita el frío' : null].filter(Boolean).join(' · ')); t.append(facts); card.append(icono(id, 'grande'), t)
        const act = el('div', 'botones'), add = (label, run) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', () => { const m = run(); if(m) this.ui.toast(m); this.render() }); act.append(b) }
        if(c.come !== undefined) add(c.refresca ? 'Beber' : 'Comer', () => { this.close(); v.eat(id) }); if(id === 'madera' && v.bolsa.madera >= 2) add('Encender hoguera', () => { this.close(); return this.caza?.hoguera() }); if(id === 'mapa') add('Mirarlo', () => { this.page = 'diario' }); if(id === 'farol') add('Colocar', () => { this.close(); return this.onPlant?.() }); add('Tirar uno', () => { v.take(id) }); if(v.bolsa[id] > 1) add('Tirar todo', () => { v.take(id, v.bolsa[id]) }); card.append(act); this.body.append(card)
    }
    aperos()
    {
        this.note('Siempre los llevas contigo. Salen solos cuando te pones a trabajar.')
        for(const [id, a] of Object.entries(APEROS)) this.row(a.nombre, a.texto, id)
        this.head('Ropa puesta'); const on = Object.values(this.armario.puesto).filter(Boolean).map(([id]) => PRENDAS.find(p => p.id === id)?.nombre).filter(Boolean); this.note(on.join(' · ')); this.note('Pulsa R para cambiarte.')
    }
    gente(v)
    {
        const sites = [...new Set(v.peones)]
        if(!sites.length) this.note('Nadie trabaja para ti todavía. Ve a una mina o a un campo y pulsa F para contratar.')
        for(const id of sites) { const s = this.peones.site(id); if(!s) continue; const [lo, hi] = this.peones.yields(s), load = this.peones.sends(s) && Object.entries(this.peones.load(s)).map(([m, n]) => `${n} de ${m}`).join(' y '); this.row(`${s.nombre}: ${this.peones.at(id)}`, `Cada ${TURNO} h cada uno cobra ${JORNAL} $ y ${load ? `manda ${load} ${this.ferroc ? 'al ferrocarril' : 'a tu almacén'}` : `trae ${lo}–${hi} $`}${this.peones.camped(id) ? ' · con campamento' : ''}`, ...this.manos(this.peones.at(id), k => { if(k > 0) this.peones.hire(s, k); else this.peones.fire(id, -k) })) }
    }
    minas(v)
    {
        this.note('Cada golpe de pico se lleva un trozo de roca. Sigue el cuarzo blanco: ahí está el oro. Con G dejas un farol en el suelo.')
        for(const s of this.peones.trabajos.sites.filter(q => q.tipo === 'mina')) { const n = (v.minas[s.id]?.length ?? 0) / 4; this.row(s.nombre, n ? `Excavados ${metros(v.minas[s.id])} m³ · ${(v.faroles[s.id] ?? []).length} faroles puestos` : 'Sin tocar todavía') }
    }

    // hacia dónde queda algo desde donde estás
    way(x, z) { const p = this.peones.player.position, dx = x - p.x, dz = z - p.z; return `${lejos(Math.hypot(dx, dz))} al ${rumbo(dx, dz)}` }
    tierras_(v)
    {
        const T = this.tierras, mine = T.lots.filter(l => v.parcelas[l.id]), farms = T.trabajos.sites.filter(s => v.fincas[s.id] !== undefined)
        this.head('Tuyo'); if(!mine.length && !farms.length) this.note('Nada todavía. Busca un cartel de SE VENDE: hay parcelas para hacerte una casa, campos y hasta minas.')
        for(const l of mine) { const p = v.parcelas[l.id]; this.row(l.nombre, `${p[0] < 0 ? 'Solo el terreno: encarga la casa en el cartel' : p[2] < 1 ? `${CASAS[p[0]].nombre} en obras: ${Math.round(p[2] * 100)} %` : CASAS[p[0]].nombre + (p[4] ? ` · alquilada por ${CASAS[p[0]].alquiler} $ al día` : '')} · ${this.way(l.x, l.z)}`) }
        for(const s of farms) this.row(s.nombre, `${s.tipo === 'mina' ? 'Concesión tuya' : `${Math.floor(v.fincas[s.id])} de ${granero(s)} listas`} · ${this.way(s.x, s.z)}`)
        const near = (l) => { const p = this.peones.player.position; return Math.hypot(l.x - p.x, l.z - p.z) }
        this.head('Parcelas en venta'); for(const l of T.lots.filter(q => !v.parcelas[q.id] && T.served(q)).sort((a, b) => near(a) - near(b))) this.row(`${l.nombre}: ${l.precio} $`, `${l.donde[0].toUpperCase() + l.donde.slice(1)} · ${this.way(l.x, l.z)}`)
        const later = T.lots.filter(q => !v.parcelas[q.id] && !T.served(q)).length; if(later) this.note(`Y otras ${later} parcelas en las tierras nuevas, que saldrán a la venta cuando el Gran Ferrocarril llegue a su estación.`)
        this.head('Campos y minas en venta'); for(const s of T.signs.filter(q => q.site && v.fincas[q.id] === undefined).sort((a, b) => near(a) - near(b)).slice(0, 8)) this.row(`${s.site.nombre}: ${precioFinca(s.site)} $`, this.way(s.x, s.z))
    }

    // ── el Gran Ferrocarril: cuánto llevas, el almacén, las obras y los tramos que puedes empezar
    bar(label, k, text) { const w = el('div', 'carga'), s = el('span'), i = el('i'); i.style.width = Math.round(k * 100) + '%'; s.append(i); w.append(el('small', '', label), s, el('small', '', text)); this.body.append(w) }
    // ── Obras: el almacén, los talleres, los caminos y el ferrocarril
    obras() { this.title.textContent = 'Obras'; const v = this.vida; this.tabs([['almacen', 'Almacén'], ['talleres', 'Talleres'], ...(this.cultivos ? [['campos', 'Campos']] : []), ...(this.caminos ? [['caminos', 'Caminos']] : []), ...(this.ferroc ? [['ferro', 'Ferrocarril']] : []), ...(this.tunel ? [['tunel', 'Túnel']] : [])], this.obra, p => { this.obra = p }); this[this.obra + '_'](v) }
    campos_(v)
    {
        const C = this.cultivos, w = this.siembra ??= { c: 'trigo', t: 'mediano' }, K = CULTIVOS[w.c], [a, b] = TAMANOS[w.t], n = cosechaDe(w.c, a * b), bocas = C.bocas()
        this.note('Pon un campo donde quieras: se cerca, se ara, se siembra, crece y se siega. Lo trabajas tú con E o con braceros, y la cosecha se vende o da de comer a tus obreros.')
        this.head('Campo nuevo'); this.tabs(Object.entries(CULTIVOS).map(([k, q]) => [k, q.nombre]), w.c, k => { w.c = k }); this.tabs([['huerto', 'Huerto'], ['mediano', 'Mediano'], ['grande', 'Grande']], w.t, k => { w.t = k })
        this.row(`${K.nombre}, de ${a} × ${b} m`, `Tarda unos ${String(K.dias).replace('.', ',')} días y da ${n}: ${Math.round(n * GENERO[w.c].precio * 0.9)} $ en el mercado${K.racion ? ` o ${Math.round(n * K.racion)} comidas` : ''}`, w.c, [`Elegir el sitio · ${C.coste(w.c, a, b)} $`, () => { C.empieza(w.c, w.t); setTimeout(() => this.close(), 0); return 'Mira hacia donde lo quieras y pulsa E. Con F lo dejas' }, v.dinero < C.coste(w.c, a, b)])
        this.head('Rancho de los obreros'); this.row(`Despensa: ${v.raciones} comidas`, bocas ? `Tienes ${bocas} ${bocas > 1 ? 'obreros' : 'obrero'}: ${v.raciones ? `da para ${Math.floor(v.raciones / bocas)} días` : 'no hay nada que darles'}${v.animo > 0 ? ' · hoy han comido y rinden más' : ''}` : 'Cuando tengas obreros, comerán de aquí', [v.rancho ? 'No darles de comer' : 'Darles de comer', () => { v.rancho = !v.rancho; v.changed?.(); return v.rancho ? 'Comerán a la una. Comidos, rinden una cuarta parte más' : null }])
        const lleva = ['trigo', 'maiz', 'hortaliza', 'pipas'].filter(k => v.bolsa[k]); if(lleva.length) this.row('Lo que llevas en la mochila', lleva.map(k => `${v.bolsa[k]} de ${GENERO[k].nombre.toLowerCase()}`).join(', '), ['A la despensa', () => { for(const k of lleva) v.guarda(k) }])
        if(v.huertas.length) this.head('Tus campos'); for(const h of v.huertas) { const F = FAENA_CAMPO[h.f]; this.row(`${CULTIVOS[h.c].nombre} · ${h.w} × ${h.d} m`, `${F.nombre}: ${this.pct(h.p)}${h.short ? ` · parado: falta ${h.short}` : ''} · ${this.way(h.x, h.z)}`, h.c, [h.v ? 'Se vende' : 'A la despensa', () => { h.v = h.v ? 0 : 1; v.changed?.() }, !CULTIVOS[h.c].racion], ['Quitar', () => { if(this.fuera !== h) { this.fuera = h; return 'Vuelve a pulsar «Quitar» para borrar el campo' } this.fuera = null; C.quita(h) }]); this.row(h.n ? `Braceros: ${h.n}` : 'Lo trabajas tú', h.n ? `Cobran ${JORNAL} $ por turno de ${TURNO} h, y solo cuando hay faena` : 'Con E, dentro del campo', ...this.manos(h.n, k => C.braceros(h, k))) }
    }
    ferro() { this.obra = 'ferro'; this.view = { kind: 'obras' }; this.render() }
    // manos: quitar y poner gente, de uno en uno y de cinco en cinco
    manos(n, set) { return [['−5', () => set(-Math.min(5, n)), !n], ['−', () => set(-1), !n], ['+', () => set(1), n >= TOPE], ['+5', () => set(5), n >= TOPE]] }
    lista(need, k = 1) { return Object.entries(need).filter(([, n]) => n * k > 0.5).map(([m, n]) => `${Math.ceil(n * k)} de ${COSA[m].nombre.toLowerCase()}`).join(', ') }
    get pct() { return (n) => (n > 0 && n < 0.01 ? '<1' : Math.floor(n * 100)) + ' %' }
    // lo que piden todas las obras en marcha y aún no está en el almacén
    lacks()
    {
        const v = this.vida, need = {}, add = (o, k = 1) => { for(const [m, n] of Object.entries(o)) need[m] = (need[m] ?? 0) + n * k }; for(const t of this.ferroc?.works ?? []) add(pedido(t), 1 - this.ferroc.state(t.i)[0]); for(const l of this.tierras.busy) add(CASAS[v.parcelas[l.id][0]].material, 1 - v.parcelas[l.id][2]); for(const t of this.talleres.list) { const p = v.talleres[t.id]; if(p && p[0] < 1) add(t.material, 1 - p[0]) } const Q = this.pueblos_; if(Q) for(const s of Q.mios) for(const c of Q.de(s.id).casas) if(c.p < 1) add(Q.material(c.t), 1 - c.p); for(const o of v.obras) add(this.caminos.total(RUTAS[o.k], o.to).material)
        return Object.fromEntries(ALMACEN.map(m => [m, Math.max(0, Math.ceil((need[m] ?? 0) - v.acopio[m]))]))
    }
    almacen_(v)
    {
        const lack = this.lacks(), mine = CRUDO.reduce((s, m) => s + (v.bolsa[m] ?? 0), 0); this.note('De aquí sale el material de todas tus obras. Lo consigues tú, lo mandan tus peones, lo hacen los talleres, o lo compras.')
        this.row('Lo que llevas en la mochila', mine ? CRUDO.filter(m => v.bolsa[m]).map(m => `${v.bolsa[m]} de ${COSA[m].nombre.toLowerCase()}`).join(', ') : 'Pica en las minas (piedra y hierro) o corta en las talas (madera)', ['Mandar', () => `${v.send()} al almacén`, !mine])
        this.row('Lo que sacan tus mineros y leñadores', v.envio ? 'Va al almacén: cobran su jornal, pero no lo venden' : 'Se vende. Puedes hacer que lo manden aquí', [v.envio ? 'Que lo vendan' : 'Que lo manden', () => { v.envio = !v.envio; v.changed?.() }])
        if(this.caminos) this.row('Que el arriero compre lo que falte', v.porte ? 'Las obras con cuadrilla no se paran: el carro trae del pueblo lo justo, y lo pagas al llegar' : 'Un carro del pueblo más cercano traería el material de caminos y vías según se gasta', [v.porte ? 'Que no compre' : 'Encargarlo', () => { v.porte = !v.porte; v.changed?.() }])
        const buy = (m, n) => { n = Math.min(n, Math.floor(v.dinero / PRECIO[m])); if(n > 0 && v.pay(n * PRECIO[m])) { v.acopio[m] += n; v.changed?.() } }
        for(const [title, list] of [['En bruto', CRUDO], ['Refinado', ALMACEN.slice(CRUDO.length)]]) { this.head(title); for(const m of list) this.row(`${COSA[m].nombre}: ${Math.floor(v.acopio[m])}`, `${lack[m] ? `Faltan ${lack[m]} para tus obras` : COSA[m].texto} · ${String(PRECIO[m]).replace('.', ',')} $`, m, ['+20', () => buy(m, 20), v.dinero < PRECIO[m]], ...(lack[m] ? [[`${Math.ceil(lack[m] * PRECIO[m])} $`, () => buy(m, lack[m]), v.dinero < PRECIO[m]]] : [])) }
    }
    talleres_()
    {
        this.note('Están juntos, al oeste del pueblo. Los levantas tú a martillazos o con una cuadrilla, y dentro trabajas tú (E) o pones oficiales.')
        for(const t of this.talleres.list) { const p = this.vida.talleres[t.id]; this.row(t.nombre, `${!p ? t.texto : p[0] < 1 ? `En obras: ${this.pct(p[0])}` : Object.entries(RECETA).filter(([, r]) => r.taller === t.id).map(([q]) => `${COSA[q].nombre}: ${this.vida.oficiales[q] ?? 0}`).join(' · ')} · ${this.way(t.x, t.z)}`, [p ? 'Ver' : 'Levantar', () => { this.view = { kind: 'taller', taller: t } }]) }
    }
    taller({ taller: t })
    {
        const v = this.vida, T = this.talleres, p = v.talleres[t.id]; this.title.textContent = t.nombre; this.tabs([['v', '‹ Obras']], '', () => { this.view = { kind: 'obras' }; this.obra = 'talleres' })
        if(!p) { this.note(t.texto); const w = this.squad ??= { n: 0 }; this.row(w.n ? `Obreros: ${w.n}` : 'Lo levantas tú', w.n ? `Cobran ${JORNAL} $ cada uno por turno de ${TURNO} h` : 'Con el martillo, pulsando E en el solar. Si quieres, contrata ayuda', ...this.manos(w.n, k => { w.n = Math.max(0, w.n + k) })); return this.row('Empezar la obra', `Irá gastando ${this.lista(t.material)}${t.dinero ? ` · ${t.dinero} $ ahora` : ''}`, [this.plano3 ? 'Ver y empezar' : 'Empezar', () => { const hacer = () => T.order(t.id, w.n); if(!this.plano3) return hacer(); this.plano3.abre({ titulo: t.nombre, texto: `Gastará ${this.lista(t.material)}.`, sitios: [{ x: t.x, z: t.z, rot: t.rot, mide: [6, 5.4] }], gira: false, maqueta: () => T.previa(t), si: 'Levantarlo aquí', hacer }) }, v.dinero < t.dinero]) }
        if(p[0] < 1) { this.bar('Obra', p[0], this.pct(p[0])); this.note(t.short ? `Parada: falta ${t.short}.` : `Falta por gastar: ${this.lista(t.material, 1 - p[0]) || 'nada'}.`); return this.row(p[1] ? `Obreros: ${p[1]}` : 'Nadie contratado', p[1] ? 'Trabajan de 7 a 19:30' : 'La levantas tú con E, junto al solar', ...this.manos(p[1], k => T.crewOf(t.id, p[1] + k))) }
        this.note(`Trabaja tú en cualquiera de los bancos con E, o pon oficiales: ${JORNAL} $ por turno de ${TURNO} h cada uno. Todo sale del almacén y vuelve a él.`)
        for(const [q, r] of Object.entries(RECETA)) if(r.taller === t.id) { const n = v.oficiales[q] ?? 0; this.head(r.hacer); this.row(`${COSA[q].nombre}: ${Math.floor(v.acopio[q])}`, `Con ${this.lista(r.de)} salen ${r.da}${t.lack?.[q] && n ? ` · parado: falta ${t.lack[q]}` : ''}`, q); this.row(`Oficiales: ${n}`, n ? `Hacen ${Math.round(r.turno * rinde(n))} por turno` : 'Nadie', ...this.manos(n, k => T.hire(q, k))) }
    }
    caminos_(v)
    {
        const C = this.caminos, h = C.here(this.peones.player.position), km = (n) => (n / 1000).toFixed(1).replace('.', ','); this.bar('Caminos mejorados', C.done(), this.pct(C.done())); this.note(`Hay ${km(TOTAL)} km de caminos y calles. Se mejoran por capas: grava apisonada, empedrado y adoquín con bordillo. En los buenos se anda más ligero y se quita la nieve.`)
        this.head('A mano'); this.tabs([[0, 'Nada'], ...FIRMES.slice(1).map((f, i) => [i + 1, f])], C.mode, k => { C.mode = k }); this.note(C.mode ? 'Cierra la ventana y pulsa E pisando cualquier camino: lo vas mejorando según avanzas.' : 'Elige hasta qué firme quieres llegar trabajando tú.')
        this.head('Con cuadrilla'); if(!h) this.note('Ponte encima del camino que quieras mejorar y vuelve a abrir esto.')
        else
        {
            const w = this.pave ??= { to: 1, n: 4 }, all = C.total(h.r, w.to); this.row(h.r.name, `${Math.round(h.r.largo)} m · aquí hay ${FIRMES[C.level(h.r, h.i)].toLowerCase()}`); this.tabs(FIRMES.slice(1).map((f, i) => [i + 1, f]), w.to, k => { w.to = k }); this.row(`Obreros: ${w.n}`, `Unas ${Math.max(1, Math.round(all.turnos * TURNO / rinde(Math.max(1, w.n))))} horas de trabajo`, ...this.manos(w.n, k => { w.n = Math.max(0, w.n + k) }))
            this.row('Empezar desde aquí', all.metros ? `${all.metros} m: ${this.lista(all.material)} y ${Math.round(all.turnos * JORNAL)} $ en jornales` : 'Ya lleva ese firme de punta a punta', ['Empezar', () => C.order(h, w.to, w.n), !all.metros || !w.n])
        }
        if(v.obras.length) this.head('En marcha'); for(const o of v.obras) { const r = RUTAS[o.k], all = C.total(r, o.to), at = C.spot(o, 0, 0); this.row(r.name, `${FIRMES[o.to]} · quedan ${all.metros} m · ${this.way(at.x, at.z)}${o.short ? ` · parada: falta ${o.short}` : ''}`, ['Dejarlo', () => C.drop(o)]); this.row(o.n ? `Obreros: ${o.n}` : 'Lo haces tú', '', ...this.manos(o.n, k => { o.n = Math.max(0, o.n + k); v.changed?.() })) }
    }
    // por dónde irá la vía, desde muy arriba
    verVia(t) { const F = this.ferroc, a = t.a.s, b = t.b.s, P = Array.from({ length: 90 }, (_, i) => { const q = F.line.at(a + (b - a) * i / 89); return [q.x, q.z] }), m = P[45]; this.plano3.abre({ titulo: `${t.a.name} – ${t.b.name}`, texto: 'La raya marca por dónde irá la vía.', sitios: [{ x: m[0], z: m[1] }], ruta: P, anchura: 4, lejos: Math.min(420, Math.max(120, (b - a) * 0.8)) }) }
    ferro_(v)
    {
        const F = this.ferroc; if(!F.ready) return this.note('Los planos aún vienen de camino…')
        const own = F.owned(), total = TRAMOS.reduce((s, t) => s + t.largo, 0), laid = TRAMOS.reduce((s, t) => s + t.largo * (F.state(t.i)?.[0] ?? 0), 0), km = (n) => (n / 1000).toFixed(1).replace('.', ','), pct = (n) => Math.floor(n * 100) + ' %'
        this.note(own.via >= 1 && globalThis.__ISLA ? 'El Ramal del Valle está abierto: ya hay tren del Refugio a Iron Bay.' : globalThis.__ISLA ? 'Tu primer ferrocarril: del pueblo a la bahía de Iron Bay. Pones el material y los jornales, y la cuadrilla hace el resto; o la tiendes tú a pico. Antes de llegar a la bahía hay que atravesar el monte con un túnel.' : own.via >= 1 ? 'La vía da la vuelta entera al mapa. Es todo tuyo: ahora, a levantar casas y comprar tierras.' : 'Tiende la vía por todo el mapa, tramo a tramo. Pones el material y los jornales, y la cuadrilla hace el resto. Cada estación nueva trae trenes, billetes y parcelas donde construir.')
        if(!globalThis.__ISLA) this.bar('El mapa es tuyo', own.todo, pct(own.todo)); this.bar('Vía', laid / total, `${km(laid)} de ${km(total)} km`); if(!globalThis.__ISLA) { this.bar('Casas', own.casas, pct(own.casas)); this.bar('Tierras y minas', own.fincas, pct(own.fincas)) } if(F.done.length) this.note(`Los billetes dejan ${F.done.length * BILLETES} $ cada mañana.`)

        const works = F.works
        if(works.length) this.head('En obras')
        for(const t of works)
        {
            const p = F.state(t.i), left = F.left(t); this.bar(`${t.a.name} – ${t.b.name}`, p[0], pct(p[0])); this.note(!p[1] ? 'Sin obreros: la tiendes tú, pulsando E junto al último carril.' : t.short ? `Parada: falta ${t.short}.` : `Quedan unas ${Math.max(1, Math.round(left))} horas de trabajo (de 7 a 19:30) y ${Math.ceil(t.largo * (1 - p[0]) * DESTAJO)} $ de destajo.`)
            const at = F.spot(t, F.front(t.i).bed, 0); this.row(`Obreros: ${p[1]}`, `La obra va a ${this.way(at.x, at.z)}`, ...this.manos(p[1], k => F.crewOf(t.i, p[1] + k)))
        }
        const next = TRAMOS.filter(t => F.can(t.i)); if(next.length) this.head('Puedes empezar')
        for(const t of next) { const need = pedido(t); this.row(`${t.a.name} – ${t.b.name}`, `${km(t.largo)} km hasta ${t.b.donde} · ${this.lista(need)} y ${Math.round(t.largo * DESTAJO)} $ a la cuadrilla`, ...(this.plano3 ? [['Ver', () => this.verVia(t)]] : []), [`Empezar: ${PERMISO} $`, () => F.order(t.i, 6), v.dinero < PERMISO || works.length >= 2]) }
        const far = TRAMOS.filter(t => !F.state(t.i) && !F.can(t.i)).length; if(far && !globalThis.__ISLA) this.note(`Después quedan ${far} tramos más: la obra avanza desde Eastgate, al este, y desde Westgate, al oeste.`)
    }

    // ── parcela: comprarla, elegir la casa y llevar la obra
    dibujo(tipo, tono)
    {
        const c = document.createElement('canvas'), g = c.getContext('2d'), m = MODELOS[tipo], t = TONES[tono], K = 34, w = 480, h = 250; c.width = w; c.height = h; c.className = 'alzado'; const X = (x) => w / 2 + x * K, Y = (y) => h - 18 - y * K, box = (x, y, a, b, col) => { g.fillStyle = col; g.fillRect(X(x - a / 2), Y(y + b), a * K, b * K) }
        const top = 3.11, ridge = top + m.RISE; g.fillStyle = '#cfe0e4'; g.fillRect(0, 0, w, h); g.fillStyle = '#a9b883'; g.fillRect(0, h - 22, w, 22); box(m.W / 2 - 1.3, ridge - 1, 0.6, 1.7, '#a0624c')
        box(0, 0, m.W + 0.1, 0.36, '#9a948a'); box(0, 0.36, m.W, 2.75, m.piedra ? '#a39c8e' : t.wall); g.strokeStyle = 'rgba(40,25,10,.28)'; for(let y = 0.36; y < top; y += m.piedra ? 0.3 : 0.18) { g.beginPath(); g.moveTo(X(-m.W / 2), Y(y)); g.lineTo(X(m.W / 2), Y(y)); g.stroke() } if(m.piedra) for(let y = 0.36, r = 0; y < top - 0.1; y += 0.3, r++) for(let x = -m.W / 2 + (r % 2 ? 0.3 : 0.6); x < m.W / 2; x += 0.6) { g.beginPath(); g.moveTo(X(x), Y(y)); g.lineTo(X(x), Y(y + 0.3)); g.stroke() }
        box(0, top - 0.25, m.W + 1.1, m.RISE + 0.35, t.roof); g.strokeStyle = 'rgba(20,10,5,.3)'; for(let y = top - 0.05; y < ridge; y += 0.24) { g.beginPath(); g.moveTo(X(-m.W / 2 - 0.55), Y(y)); g.lineTo(X(m.W / 2 + 0.55), Y(y)); g.stroke() } for(const x of [-1, 1]) box(x * m.W / 2, 0.36, 0.18, 2.7, t.trim)
        const seed = 20 + tipo * 7 + tono, d = m.door ?? (seed % 2 ? -1.3 : 0); for(const [u, a] of m.win ?? (seed % 2 ? [[1.6, 1.15]] : [[-2.2, 1], [2.2, 1]])) { box(u, 1.2, a + 0.2, 1.3, t.trim); box(u, 1.25, a, 1.15, '#f4d79a'); box(u, 1.25, 0.05, 1.15, t.trim); for(const s of [-1, 1]) box(u + s * (a / 2 + 0.3), 1.22, 0.4, 1.2, t.door) }
        box(d, 0.36, 1.3, 2.25, t.trim); box(d, 0.36, 1.05, 2.1, t.door); box(d + 0.36, 1.3, 0.08, 0.08, '#e2bd62'); box(d, 0, 1.7, 0.26, '#b0aa9c'); for(const s of [-1, 1]) box(d + s * 0.95, 0.1, 0.12, 2.6, t.trim); box(d, 2.7, 2.7, 0.22, t.roof); this.body.append(c)
    }
    parcela({ lot })
    {
        const v = this.vida, T = this.tierras, p = v.parcelas[lot.id]; this.title.textContent = lot.nombre
        if(!p && !T.served(lot)) return this.note(`Terreno llano ${lot.donde}. Saldrá a la venta cuando el Gran Ferrocarril llegue a ${ESTACIONES[lot.tren].name}.`)
        if(!p) { this.note(`Terreno llano ${lot.donde}. Al comprarlo, puedes levantar una casa tú mismo o con albañiles.`); return this.row(`Comprar la parcela`, `${lot.precio} $`, ['Comprar', () => T.buyLot(lot.id), v.dinero < lot.precio]) }
        if(p[0] < 0)
        {
            const w = this.wish ??= { tipo: 0, tono: 0, n: 3 }, c = CASAS[w.tipo], wages = c.turnos * JORNAL, hours = c.turnos * TURNO / rinde(Math.max(1, w.n))
            this.head('Qué casa quieres'); this.tabs(CASAS.map((q, i) => [i, q.nombre]), w.tipo, i => { w.tipo = i }); this.dibujo(w.tipo, w.tono)
            const box = el('div', 'tonos'); TONES.forEach((t, i) => { const b = el('button', i === w.tono ? 'on' : ''); b.type = 'button'; b.setAttribute('aria-label', `Colores ${i + 1}`); b.style.background = `linear-gradient(135deg, ${t.roof} 0 33%, ${t.wall} 33% 66%, ${t.door} 66%)`; b.addEventListener('click', () => { w.tono = i; this.render() }); box.append(b) }); this.body.append(box); this.note(c.texto + (w.tipo === 2 ? ' Los colores son del tejado, las puertas y los hastiales.' : ''))
            this.head('La cuadrilla'); this.row(w.n ? `Albañiles: ${w.n}` : 'La levantas tú', w.n ? `Cada uno cobra ${JORNAL} $ por turno de ${TURNO} h. Con ${w.n}, unas ${Math.round(hours)} horas de trabajo, de 7 a 19:30` : 'A martillazos, con E junto a la obra. O contrata a quien quieras', ...this.manos(w.n, k => { w.n = Math.max(0, w.n + k) }))
            this.row('Empezar la casa', `Irá gastando del almacén ${this.lista(c.material)}${w.n ? `, y ${wages} $ en jornales` : ''}`, [this.plano3 ? 'Ver y empezar' : 'Empezar', () => { const hacer = () => T.order(lot.id, w.tipo, w.tono, w.n); if(!this.plano3) return hacer(); this.plano3.abre({ titulo: `${c.nombre} en ${lot.nombre}`, texto: `Gastará ${this.lista(c.material)}.`, sitios: [lot], gira: false, maqueta: (l, rot) => T.gente.obra.maqueta({ x: l.x, y: l.y ?? 0, z: l.z }, rot, w.tipo, w.tono), hacer }) }]); return
        }
        const c = CASAS[p[0]]; if(p[2] >= 1) return this.casa({ lot })
        const k = Math.round(p[2] * 100), left = T.left(lot.id), bar = el('div', 'carga'), s = el('span'), i = el('i'); i.style.width = k + '%'; s.append(i); bar.append(el('small', '', ['Cimientos', 'Suelo', 'Armazón', 'Paredes', 'Tejado', 'Remates'][T.gente.obra.phaseOf(p[2])]), s, el('small', '', k + ' %')); this.dibujo(p[0], p[1]); this.body.append(bar)
        this.note(!p[3] ? `Sin obreros: la levantas tú con E, junto a la obra. Falta por gastar: ${this.lista(c.material, 1 - p[2])}.` : lot.broke ? `Han parado: falta ${lot.broke}. En cuanto lo haya en el almacén, siguen.` : `Quedan unas ${Math.max(1, Math.round(left))} horas de trabajo y ${Math.ceil((1 - p[2]) * c.turnos * JORNAL)} $ en jornales.`)
        this.row(`Albañiles: ${p[3]}`, 'Con más manos acaba antes. A partir de ocho se estorban y rinden algo menos', ...this.manos(p[3], k => T.crewOf(lot.id, p[3] + k)))
    }
    // ── la casa acabada: arcón y alquiler
    casa({ lot })
    {
        const v = this.vida, p = v.parcelas[lot.id], c = CASAS[p[0]]; this.title.textContent = `${c.nombre} de ${lot.nombre}`
        const kilos = v.guardado, w = el('div', 'carga'), bar = el('span'), fill = el('i'); fill.style.width = Math.min(100, kilos / ARCON * 100) + '%'; bar.append(fill); w.append(el('small', '', 'Arcón'), bar, el('small', '', `${Math.round(kilos)} / ${ARCON} kg`)); this.body.append(w); if(Object.values(v.parcelas).filter(q => q[2] >= 1).length > 1) this.note('Lo que guardas aquí lo encuentras en todas tus casas.')
        this.head('En el arcón'); const inside = Object.entries(v.arcon); if(!inside.length) this.note('Está vacío.'); for(const [id, n] of inside) this.row(`${COSA[id].nombre} × ${n}`, '', id, ['Coger 1', () => v.fetch(id) ? null : 'No te cabe en la mochila'], ['Coger todo', () => v.fetch(id, n) ? null : 'No te cabe en la mochila'])
        this.head('En la mochila'); const bag = Object.entries(v.bolsa); if(!bag.length) this.note('No llevas nada.'); for(const [id, n] of bag) this.row(`${COSA[id].nombre} × ${n}`, '', id, ['Guardar 1', () => v.stow(id) ? null : 'No cabe más'], ['Guardar todo', () => v.stow(id, n) ? null : 'No cabe más'])
        this.head('Alquiler'); this.row(p[4] ? 'Alquilada' : 'Alquilarla', p[4] ? `Cobras ${c.alquiler} $ cada mañana. Mientras, no puedes dormir en ella` : `Si tienes otra casa, saca partido a esta: ${c.alquiler} $ cada mañana`, [p[4] ? 'Recuperarla' : 'Alquilar', () => { p[4] = p[4] ? 0 : 1; v.changed?.() }])
        this.note('Dentro tienes tu cama: siéntate en ella con E y duerme con F.')
    }
    // ── campo o mina en venta, o ya tuyos
    finca({ site })
    {
        const v = this.vida, own = v.fincas[site.id] !== undefined, cost = precioFinca(site), mina = site.tipo === 'mina', id = CROP[site.crop]; this.title.textContent = site.nombre
        if(!own)
        {
            this.note(mina ? 'Con la concesión en tu mano, los peones te dejan 4 $ más por turno.' : `Da ${granero(site)} de ${GENERO[id].nombre.toLowerCase()} al día sin que hagas nada. Lo que coseches tú vale el doble, y los peones te dejan 4 $ más por turno.`)
            return this.row(mina ? 'Comprar la concesión' : 'Comprar el campo', `${cost} $`, ['Comprar', () => this.tierras.buyFarm(site), v.dinero < cost])
        }
        if(!mina) { const n = Math.floor(v.fincas[site.id]); this.head('Cosecha'); this.row(`${GENERO[id].nombre} × ${n}`, `Lista para recoger · el granero llega hasta ${granero(site)}`, id, ['A la mochila', () => { const k = v.reap(site.id, id); return k ? `Te llevas ${k}` : 'No te cabe nada más' }, !n], ['Al arriero', () => `El arriero te paga ${v.haul(site.id, id)} $`, !n]); this.note('El arriero la lleva al mercado y se queda la décima parte.') }
        this.head('Peones'); this.tajo({ site })
    }

    // ── tienda: vender lo sacado, comprar comida y ropa
    tienda({ shop })
    {
        const v = this.vida; this.title.textContent = shop.nombre
        v.mercado = this.crecer?.mercado(shop.x, shop.z) ?? 1; this.head('Vender'); if(v.mercado > 1) this.note(`Desde que hay tren pagan un ${Math.round((v.mercado - 1) * 100)} % más.`)
        const sale = Object.entries(v.bolsa).filter(([id]) => GENERO[id])
        if(!sale.length) this.note('Nada que vender. Trae piedra, oro, cosecha o pescado.')
        for(const [id, n] of sale) { const c = GENERO[id]; this.row(`${c.nombre} × ${n}`, `${(c.precio * v.mercado).toFixed(1).replace('.0', '').replace('.', ',')} $ cada uno`, id, ['Vender', () => { v.sell(id) }]) }
        if(sale.some(([id]) => !GENERO[id].come)) this.row('Todo lo que no se come', '', ['Vender todo', () => `Has ganado ${v.sellAll()} $`])
        this.head('Comida y útiles')
        for(const [id, c] of Object.entries({ ...COMIDA, ...UTIL })) if(id === 'balas') this.row('Balas, media docena', `6 $ · llevas ${v.bolsa.balas ?? 0}`, id, ['Comprar', () => v.dinero >= 6 && v.add('balas', 6) && v.pay(6) ? null : 'No te cabe en la mochila', v.dinero < 6]); else this.row(c.nombre, `${c.precio} $ · llevas ${v.bolsa[id] ?? 0}`, id, ['Comprar', () => v.buy(id) ? null : 'No te cabe en la mochila', v.dinero < c.precio])
        // con pieles, el sastre cose
        const cose = SASTRE.filter(q => !this.armario.tengo.has(q.da) && Object.keys(q.de).some(id => v.bolsa[id])); if(cose.length) this.head('El sastre, con tus pieles')
        for(const q of cose) { const p = PRENDAS.find(o => o.id === q.da), ok = Object.entries(q.de).every(([id, n]) => (v.bolsa[id] ?? 0) >= n); this.row(p.nombre, Object.entries(q.de).map(([id, n]) => `${n} de ${COSA[id].nombre.toLowerCase()} (llevas ${v.bolsa[id] ?? 0})`).join(' y '), Object.keys(q.de)[0], ['Coser', () => { for(const [id, n] of Object.entries(q.de)) v.take(id, n); this.armario.tengo.add(p.id); this.armario.nuevas.add(p.id); this.armario.sitio = p.sitio; this.armario.save(); this.armario.onChange?.(); return `${p.nombre}: pulsa R para ponértela` }, !ok]) }
        this.head('Ropa')
        let left = 0
        for(const p of PRENDAS)
        {
            if(this.armario.tengo.has(p.id)) continue; const price = PRECIO_ROPA[p.sitio] ?? 25; left++
            this.row(p.nombre, `${price} $${p.sitio === 'abrigo' ? ' · quita mucho frío' : p.sitio === 'cabeza' ? ' · quita calor' : ''}`, ['Comprar', () => { if(!v.pay(price)) return; this.armario.tengo.add(p.id); this.armario.nuevas.add(p.id); this.armario.sitio = p.sitio; this.armario.save(); this.armario.onChange?.(); return `${p.nombre}: pulsa R para ponértelo` }, v.dinero < price])
        }
        if(!left) this.note('Ya tienes toda la ropa que hay.')
    }

    // ── capataz: contratar en este tajo y encargar el campamento
    tajo({ site })
    {
        const v = this.vida, P = this.peones, n = P.at(site.id), [lo, hi] = P.yields(site), camp = v.campos[site.id]; this.title.textContent = site.nombre
        this.note(`Cada peón cobra ${JORNAL} $ por turno de ${TURNO} h y trae ${lo}–${hi} $ de género. Te quedas la diferencia; no pagas nada por adelantado.${P.sends(site) ? this.ferroc ? ' Ahora lo mandan al ferrocarril (se cambia en Ferrocarril).' : ' Ahora lo mandan a tu almacén (se cambia en Obras).' : ''}`)
        this.row(`Peones aquí: ${n}`, `En total trabajan para ti ${v.peones.length}. ${n > 8 ? 'Pasados de ocho se estorban: cada uno rinde menos' : 'Contrata a los que quieras'}`, ...this.manos(n, k => { if(k > 0) P.hire(site, k); else P.fire(site.id, -k) }))
        if(camp === undefined) this.row('Asentamiento junto al tajo', `${COSTE_CAMPO} $ de materiales · lo levantan ellos · duermen aquí y rinden más`, ['Encargar', () => P.build(site) ?? 'Se ponen a levantarlo', !n || v.dinero < COSTE_CAMPO])
        else this.row('Asentamiento', camp >= 1 ? 'Terminado. Junto al fuego (tecla F) descansas y entras en calor' : `Levantándose: ${Math.round(camp * 100)} %`)
    }
}
