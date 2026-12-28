import * as THREE from 'three/webgpu'
import { COSA, PRECIO } from '../game/Vida.js'
import { METRO, TRINCHERA, VIGAS, TABLAS, PORTADA } from './Tunel.js'
import { COSTE_CARRO } from './Carros.js'
import { TAREAS, EDIFICIOS, NIVELES, IMPUESTOS, FUNDAR, virtudes } from './Pueblos.js'

// Las ventanas para llevar los pueblos: la lista, cada pueblo por dentro y el papeleo de fundar uno.
const n1 = (v) => (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('es'), signo = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v))
const lista = (m, k = 1) => Object.entries(m).map(([id, n]) => `${Math.ceil(n * k)} de ${COSA[id].nombre.toLowerCase()}`).join(', ')
const vale = (m) => Math.round(Object.entries(m).reduce((s, [id, n]) => s + n * (PRECIO[id] ?? 1), 0))
const animo = (a) => a > 80 ? 'De fiesta' : a > 62 ? 'Contentos' : a > 45 ? 'Tirando' : a > 26 ? 'De morros' : 'Haciendo la maleta'

export function montaPaneles(P, pueblos)
{
    P.pueblos_ = pueblos
    // antes de construir, se ve desde arriba y se pone con el ratón donde se quiera
    const mira = (id, t) => { const E = EDIFICIOS[t], falta = Object.entries(E.material).filter(([m, n]) => (P.vida.acopio[m] ?? 0) < n), s = pueblos.sitio(id); P.plano3.abre({ titulo: `${E.nombre} en ${s.nombre}`, texto: `Gastará ${lista(E.material)}.${falta.length ? ` Aún te falta ${new Intl.ListFormat('es').format(falta.map(([m]) => COSA[m].nombre.toLowerCase()))}: la obra esperará.` : ''}`, hasta: s.hogar ? 420 : 110, pieza: pueblos.pieza(id, t), hacer: (q) => pueblos.construye(id, t, q) }) }
    // las obras grandes van en su sitio del plano: se ve cómo quedan y, si hay varios solares, se elige con el ratón
    const encarga = (id, t, solo = null) =>
    {
        const E = EDIFICIOS[t], C = pueblos.ciudad, p = pueblos.de(id), L = solo ? [pueblos.lote(null, solo)] : pueblos.huecos(p, t), ruta = C.ruta(t); P.ui.toast('Desplegando los planos…')
        C.maqueta(t, L[0]).then(() =>
        {
            if(!P.isOpen) return; const J = new Map(), trae = (q) => { C.maqueta(t, q).then(g => { J.set(q.l, g); P.plano3.cambia?.() }) }
            P.plano3.abre({ titulo: solo ? `${E.nombre}: ${solo.p < 1 ? Math.floor(solo.p * 100) + ' %' : E.plural ? 'en marcha' : E.m ? 'terminado' : 'terminada'}` : E.nombre, texto: solo ? '' : `Gastará ${lista(E.material)}.`, sitios: L.map(q => ({ ...q, mide: [q.hw, q.hd] })), ruta, lejos: Math.max(52, Math.max(L[0].hw, L[0].hd) * 2.4), alto: (L[0].alto || 3) + 2, elige: L.length > 1, llano: true,
                maqueta: solo ? null : (q) => { const g = J.get(q.l); if(!g) trae(q); return g ?? new THREE.Group() }, hacer: solo ? null : (_, q) => pueblos.encarga(id, t, q.l) })
        }).catch(e => { console.warn(e); P.ui.toast('No han llegado los planos: prueba otra vez') })
    }
    const recoloca = (id, c = null) => { const s = pueblos.sitio(id), p = pueblos.de(id), casas = p.casas.filter(q => !EDIFICIOS[q.t].ciudad), l = casas.map(q => pueblos.pieza(id, q.t, q)), a = l[c ? casas.indexOf(c) : 0], J = pueblos.player.position, e = c ? a : l.reduce((m, q) => Math.hypot(q.x - J.x, q.z - J.z) < Math.hypot(m.x - J.x, m.z - J.z) ? q : m, a); P.plano3.abre({ titulo: c ? `${EDIFICIOS[c.t].nombre}: ${c.p < 1 ? Math.floor(c.p * 100) + ' %' : 'terminado'}` : 'Cambiar cosas de sitio', texto: 'Coge cualquier edificio de los recuadros y suéltalo donde lo quieras. No cuesta nada.', hasta: s.hogar ? 420 : 110, piezas: l, en: e, lejos: 46 }) }
    const ir = (id) => () => { P.view = { kind: 'pueblo', id }; P.parte ??= 'resumen' }
    P.pueblos = function()
    {
        const D = pueblos.d; this.title.textContent = 'Tus pueblos'; this.tabs([['m', '‹ Mochila']], '', () => { this.view = { kind: 'mochila' } }); this.note(`Día ${D.dia}. Si hay casa, comida y se vive bien, llega gente. Tú decides en qué trabaja cada uno y qué se construye.`)
        for(const s of pueblos.mios) { const p = pueblos.de(s.id), o = pueblos.dia(s, p); this.row(`${s.nombre} · ${NIVELES[pueblos.nivel(p)][1]}`, p.gente ? `${p.gente} vecinos · ${animo(p.animo)} · ${signo(o.dinero)} $ y ${signo(o.comida)} raciones al día${s.hogar ? '' : ` · ${this.way(s.x, s.z)}`}` : 'Abandonado', ['Llevar', ir(s.id)]) }
        const libres = pueblos.sitios.filter(s => !s.hogar && !pueblos.de(s.id) && pueblos.visto(s.id)); this.head('Sitios descubiertos'); if(!libres.length) this.note('Ninguno todavía. Coge comida y un caballo y sal del valle: por la playa, hacia el este, se llega al resto de la isla. Donde se pueda vivir verás un cartel.')
        for(const s of libres.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) this.row(s.nombre, `${virtudes(s.tierra).join(', ') || 'poca cosa'} · ${this.way(s.x, s.z)}`, ['Ver', () => { this.view = { kind: 'fundar', id: s.id } }]); const f = pueblos.sitios.length - 1 - libres.length - (pueblos.mios.length - 1); if(f) this.note(`Quedan ${f} sitios por descubrir.`)
        if(D.viajes.length) { this.head('Carros en camino'); for(const q of D.viajes) this.row(q.de ? `De ${q.de}` : `A ${pueblos.sitio(q.a).nombre}`, `${Object.entries(q.c).map(([m, n]) => `${Math.round(n)} de ${m === 'comida' ? 'comida' : COSA[m].nombre.toLowerCase()}`).join(', ')} · llega en ${Math.max(1, Math.ceil(q.h))} h`) }
    }
    P.pueblo = function({ id })
    {
        const s = pueblos.sitio(id), p = pueblos.de(id), o = pueblos.dia(s, p), caben = pueblos.caben(s, p), libres = p.gente - pueblos.ocupados(p); pueblos.traza(s); this.title.textContent = s.nombre; this.sub.textContent = `${NIVELES[pueblos.nivel(p)][1]} · tienes ${Math.floor(this.vida.dinero)} $`
        this.parte ??= 'resumen'; this.tabs([['volver', '‹'], ['resumen', 'Cómo va'], ['trabajo', 'Trabajo'], ['construir', 'Construir'], ['diario', 'Qué ha pasado']], this.parte, k => { if(k === 'volver') this.view = { kind: 'pueblos' }; else this.parte = k })
        if(!p.gente) { this.note('No vive nadie. Las casas se van cayendo.'); return this.row('Volver a empezar', 'Cuatro vecinos, 60 $ y algo de comida', ['Repoblar', () => pueblos.vuelve(id), this.vida.dinero < 60]) }
        if(this.parte === 'resumen')
        {
            this.bar('Vecinos', Math.min(1, p.gente / Math.max(1, caben)), `${p.gente} de ${caben}`); this.bar('Ánimo', p.animo / 100, animo(p.animo)); const D = pueblos.despensa(s, p); this.bar('Despensa', Math.min(1, p.comida / D), `${Math.floor(p.comida)} de ${D}`)
            this.note(p.comida > 0 && o.comida < 0 ? `Con lo que hay, queda comida para ${n1(p.comida / -o.comida)} días.` : o.comida >= 0 ? 'Sacan más comida de la que gastan.' : 'No hay comida: así se irán.'); if(caben <= p.gente) this.note('No cabe nadie más: hacen falta casas.')
            this.head('Cada día'); this.row('Dinero', `Impuestos y ventas ${n1(o.dinero + o.sueldos)} $ · sueldos ${n1(o.sueldos)} $`, [signo(o.dinero) + ' $', () => {}, true]); this.row('Comida', `Producen ${n1(o.comida + p.gente)} raciones y comen ${p.gente}`, [signo(o.comida), () => {}, true]); for(const m of ['madera', 'piedra', 'hierro', 'carbon']) if(o[m]) this.row(COSA[m].nombre, s.hogar ? 'Va al almacén' : p.manda ? 'Sale en el carro de la mañana' : `Guardado: ${Math.floor(p.cuenta[m] ?? 0)}`, m, [signo(o[m]), () => {}, true])
            this.head('Impuestos'); this.tabs(IMPUESTOS.map(([t, c], i) => [i, `${t} · ${c} $`]), p.imp, i => { p.imp = i; pueblos.guarda() }); this.head('Por qué están así'); this.note(pueblos.porque(s, p).map(([t, v]) => `${t} ${signo(v)}`).join(' · '))
            this.head('Echar una mano'); this.row('Dar una fiesta', 'Sube el ánimo de golpe, y se nota tres días', [`${20 + p.gente * 2} $`, () => pueblos.fiesta(id), this.vida.dinero < 20 + p.gente * 2])
            if(s.hogar) { this.row('La comida que llevas encima', 'Lo que coseches, pesques o caces también vale', ['A la despensa', () => pueblos.trae()]); this.row('Comprar comida', '2 $ la ración', ['+20', () => pueblos.compra(20), this.vida.dinero < 40], ['+100', () => pueblos.compra(100), this.vida.dinero < 200]) }
            else { this.row('Mandar comida desde el valle', `Tarda unas ${Math.ceil(pueblos.camino(s))} h · el arriero cobra 8 $`, ['20', () => pueblos.manda(id, 20)], ['60', () => pueblos.manda(id, 60)]); this.row('Lo que saquen aquí', p.manda ? 'Sale cada mañana hacia tu almacén: 40 bultos, y 60 más por arriero' : 'Se queda guardado en el pueblo', [p.manda ? 'Que lo guarden' : 'Que lo manden', () => { p.manda = p.manda ? 0 : 1 }]) }
        }
        else if(this.parte === 'trabajo')
        {
            this.note(`${libres} vecinos sin tarea fija. Cada uno come una ración al día. Los que trabajan para ti cobran ${TAREAS.lena.sueldo} $ al día; los demás viven de lo suyo.`)
            for(const [k, T] of Object.entries(TAREAS)) { if(!s.tierra[k] || k === 'arriero' && s.hogar) continue; const n = p.tareas[k] ?? 0, q = pueblos.rinde(s, p, k), t = s.tierra[k]; this.row(`${T.nombre}: ${n}`, `Cada uno: ${T.da === 'orden' ? 'menos bandidos' : `${n1(q)} ${T.texto} al día`}${T.sueldo ? ` · cobra ${T.sueldo} $` : ''}${T.da !== 'obra' && T.da !== 'orden' && T.da !== 'porte' && t >= 1.3 ? ' · aquí se da de maravilla' : t < 0.7 ? ' · aquí se da mal' : ''}`, ['−5', () => pueblos.pon(id, k, -5), !n], ['−', () => pueblos.pon(id, k, -1), !n], ['+', () => pueblos.pon(id, k, 1), !libres], ['+5', () => pueblos.pon(id, k, 5), !libres]) }
        }
        else if(this.parte === 'construir')
        {
            const alb = p.tareas.obra ?? 0, obras = p.casas.filter(c => c.p < 1), T = o.obra; this.note(`${p.casas.filter(c => !EDIFICIOS[c.t].ciudad).length} de ${pueblos.solares(s, p)} solares ocupados. ${alb ? `Tus ${alb} albañiles hacen ${n1(T)} turnos al día.` : 'No tienes albañiles: pon alguno en Trabajo, o construye tú con E junto al solar.'} El material sale de tu almacén (Mochila → Obras).`)
            if(p.casas.some(c => !EDIFICIOS[c.t].ciudad)) this.row('Cambiar cosas de sitio', 'Desde arriba, arrastrándolas con el ratón', ['Mover', () => recoloca(id)])
            if(obras.length) this.head('En marcha'); for(const c of obras) { const E = EDIFICIOS[c.t], l = pueblos.lote(s, c); this.bar(E.nombre, c.p, `${Math.floor(c.p * 100)} %`); this.note(c.falta ? `Parada: falta ${c.falta}.` : `Falta por gastar: ${lista(E.material, 1 - c.p)}. ${T ? `Unos ${n1(Math.max(0.1, (1 - c.p) * E.turnos / T))} días.` : ''} Está a ${this.way(l.x, l.z)}.`); this.row('¿Dónde está?', 'Mírala desde arriba, y cámbiala de sitio si quieres', E.ciudad ? ['Ver', () => encarga(id, c.t, c)] : ['Ver o mover', () => recoloca(id, c)]) }
            const fila = (t, E, abre) => { const no = pueblos.puede(s, p, t); if(no === 'Ya hay uno') return; const falta = Object.entries(E.material).filter(([m, n]) => (this.vida.acopio[m] ?? 0) < n), hay = E.ciudad && !E.uno ? pueblos.huecos(p, t).length : 0; this.row(hay ? `${E.nombre} · quedan ${hay} solares` : E.nombre, `${E.texto} Cuesta ${lista(E.material)} (unos ${vale(E.material)} $) y ${E.turnos} turnos.${E.renta ? ` Deja ${E.renta} $ al día.` : ''}${no ? ` ${no}.` : falta.length ? ` Te falta ${new Intl.ListFormat('es').format(falta.map(([m]) => COSA[m].nombre.toLowerCase()))}.` : ''}`, ['Ver y construir', () => abre(id, t), !!no]) }
            if(s.ciudad) { this.head('La gran ciudad'); for(const [t, E] of Object.entries(EDIFICIOS)) if(E.ciudad) fila(t, E, encarga) }
            this.head(s.ciudad ? 'Casas y servicios' : 'Empezar'); for(const [t, E] of Object.entries(EDIFICIOS)) if(!E.ciudad) fila(t, E, mira)
            const ya = pueblos.hechas(p); if(ya.length) { this.head('Ya en pie'); this.note(Object.entries(ya.reduce((a, c) => (a[c.t] = (a[c.t] ?? 0) + 1, a), {})).map(([t, n]) => `${EDIFICIOS[t].nombre}${n > 1 ? ` × ${n}` : ''}`).join(' · ')) }
        }
        else { if(!p.diario.length) this.note('Nada que contar, de momento.'); for(const [d, t] of p.diario) this.row(`Día ${d}`, t) }
    }
    // el túnel: los dos frentes, sus cuadrillas y los carros
    P.tunel_ = function(v)
    {
        const T = this.tunel, D = T.d, K = this.carros, m = (n) => n.toFixed(1).replace('.', ','), a = v.acopio; if(!T.ready) return this.note('El capataz aún está mirando el monte…')
        this.note(T.abierto ? 'El túnel está calado de parte a parte. Ya puede pasar la vía.' : 'Se pica por los dos lados a la vez hasta que se encuentran. Hazlo tú (E, delante de la roca) o contrata cuadrillas, que siguen aunque no estés. Cada pocos metros hay que apuntalar, o se viene abajo.')
        this.bar(T.nombre, T.avance, `${m(Math.min(T.L, D.fin[0] + D.fin[1]))} de ${m(T.L)} m`)
        if(!T.abierto) for(const e of [0, 1])
        {
            const n = D.n[e], c = T.mundo(0, e ? T.L + 4 : -4), f = T.falta?.[e], resto = (T.L - D.fin[0] - D.fin[1]) / Math.max(0.01, T.ritmo(D.n[0]) + T.ritmo(D.n[1]))
            this.head(`Boca del ${e ? 'este, la de la bahía' : 'oeste, la del valle'}`); if(D.boca[e] < 1) this.bar('Trinchera', D.boca[e], this.pct(D.boca[e])); else this.note(`Lleva ${m(D.fin[e])} m picados y ${D.v[e]} ${D.v[e] === 1 ? 'cuadro' : 'cuadros'} de madera. ${T.suelto(e) > 4 ? '¡Hay techo sin sujetar! ' : ''}${f ? `Parado: falta ${f}.` : n ? `Al ritmo de ahora, los dos frentes se encuentran en ${Math.max(1, Math.ceil(resto))} horas de trabajo.` : ''}`)
            this.row(n ? `Obreros: ${n}` : 'Sin obreros', n ? `Avanzan ${m(T.ritmo(n))} m por hora, de 7 a 19:30 · ${METRO} $ el metro · a ${this.way(c.x, c.z)}` : `${D.boca[e] ? '' : `Abrir la trinchera cuesta ${TRINCHERA} $ · `}Lo puedes hacer tú: está a ${this.way(c.x, c.z)}`, ['Ver', () => this.plano3.abre({ titulo: `${T.nombre}: boca del ${e ? 'este' : 'oeste'}`, texto: 'La raya marca por dónde va por dentro del monte.', sitios: [{ x: c.x, z: c.z }], ruta: Array.from({ length: 20 }, (_, i) => { const q = T.mundo(0, T.L * i / 19); return [q.x, q.z] }), lejos: 60 })], ...this.manos(n, k => T.manda(e, k)))
        }
        if(!T.abierto) { this.head('Madera para apuntalar'); this.row(`${Math.floor(a.viga)} vigas y ${Math.floor(a.tabla)} tablas en el almacén`, `Cada cuadro pide ${VIGAS} vigas y ${TABLAS} tablas, y sujeta 2,4 m. Faltan unos ${Math.max(0, Math.ceil(T.L / 2.4) - D.v[0] - D.v[1])}. Se hacen en el aserradero o se compran en Almacén.`); this.row('Dinamita', `Se compra en las tiendas. Delante de la roca, con la segunda tecla, pones un cartucho: tres metros de golpe, pero corre. Llevas ${v.bolsa.dinamita ?? 0}.`) }
        this.head('Lo que sale'); const M = D.monte, enBoca = M[0][0] + M[0][1] + M[1][0] + M[1][1]; this.row(`En las bocas: ${Math.round(enBoca)} bultos`, `${Math.round(M[0][0] + M[1][0])} de piedra y ${Math.round(M[0][1] + M[1][1])} de escombro, esperando carro`); this.row(`Carromatos: ${K.d.n}`, K.sinVia ? 'No hay camino por el que pase un carro' : `Cada uno carga 24 bultos y los lleva al depósito, en la Villa del Lago. Contratar uno: ${COSTE_CARRO} $. Ya han traído ${Math.round(K.d.trae)}.`, ['−', () => K.despide(), !K.d.n], ['+', () => K.contrata(), K.d.n >= 4 || v.dinero < COSTE_CARRO])
        this.head('En el depósito'); const e = Math.floor(a.escombro ?? 0), criba = (n) => { a.escombro -= n; a.grava += n * 0.8; K.crece?.(); v.changed?.(); return `Cribado: ${Math.round(n * 0.8)} de grava para la vía` }; this.row(`Escombro: ${e}`, 'Cribado sirve de balasto para la vía: de cada 10, salen 8 de grava. También se guarda para lo que venga.', ['Cribar 10', () => criba(10), e < 10], ['Cribar todo', () => criba(e), e < 1]); this.row(`Piedra: ${Math.floor(a.piedra)}`, 'Vale para casas y talleres, y para hacer grava o sillares en la cantería.')
        if(T.abierto && !D.portada) { this.head('Para acabarlo bien'); this.row('Portadas de piedra', `Sillares en las dos bocas, con su clave y su fecha. Piden ${PORTADA} de piedra labrada: tienes ${Math.floor(a.labrada)}.`, ['Levantarlas', () => { if(a.labrada < PORTADA) return 'Falta piedra labrada'; a.labrada -= PORTADA; D.portada = 1; for(const q of [0, 1]) T.bocaVista(q); T.guarda(); v.changed?.(); return '¡Así sí parece un túnel de verdad!' }, a.labrada < PORTADA]) }
    }
    P.fundar = function({ id })
    {
        const s = pueblos.sitio(id), v = this.vida, cerca = Math.hypot(s.x - pueblos.player.position.x, s.z - pueblos.player.position.z) < 60; this.title.textContent = s.nombre; this.tabs([['v', '‹ Tus pueblos']], '', () => { this.view = { kind: 'pueblos' } }); if(pueblos.de(id)) { this.view = { kind: 'pueblo', id }; return this.render() }
        this.note(`Tierra sin dueño${cerca ? '' : `, a ${this.way(s.x, s.z)}`}. ${virtudes(s.tierra).length ? `Aquí hay ${virtudes(s.tierra).join(', ')}.` : 'No hay gran cosa, pero el sitio es bueno.'} Caben unas ${({ 0: 40, 1: 26, 2: 16, 3: 9, 4: 6, 6: 7 })[s.k] ?? 8} casas.`)
        this.head('Lo que da la tierra'); for(const k of ['campo', 'pesca', 'ganado', 'lena', 'cantera', 'hierro', 'carbon', 'oro', 'cobre', 'azufre']) if(s.tierra[k]) this.bar(TAREAS[k].nombre, Math.min(1, s.tierra[k] / 2), s.tierra[k] >= 1.3 ? 'De maravilla' : s.tierra[k] >= 0.8 ? 'Bien' : 'Poco')
        this.row('El sitio desde arriba', 'Dónde irían las casas', ['Ver', () => { const L = pueblos.traza(s); this.plano3.abre({ titulo: s.nombre, texto: 'Cada recuadro es un sitio para una casa.', sitios: [{ x: s.x, z: s.z, rot: L[0]?.rot ?? 0 }, ...L], lejos: 75 }) }]); this.head('Acampar aquí'); this.row(`${FUNDAR.gente} vecinos, ${FUNDAR.comida} raciones y ${FUNDAR.dinero} $`, `Y del almacén: ${lista(FUNDAR.material)}. Plantan cuatro tiendas y empiezan. Las casas ya son cosa tuya.`, [cerca ? 'Fundar' : 'Ve hasta allí', () => { const m = pueblos.funda(id); if(pueblos.de(id)) this.view = { kind: 'pueblo', id }; return m }, !cerca || v.dinero < FUNDAR.dinero])
    }
}
