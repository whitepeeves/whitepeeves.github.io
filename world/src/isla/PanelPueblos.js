import * as THREE from 'three/webgpu'
import { COSA, PRECIO } from '../game/Vida.js'
import { METRO, TRINCHERA, VIGAS, TABLAS, PORTADA } from './Tunel.js'
import { COSTE_CARRO } from './Carros.js'
import { GENEROS, PIDEN, nombreDe } from './Comercio.js'
import { GLOBO } from './Globos.js'
import { shore, waterAt, sample } from '../world/wild.js'
import { TAREAS, EDIFICIOS, NIVELES, IMPUESTOS, FUNDAR, virtudes } from './Pueblos.js'

// Las ventanas para llevar los pueblos: la lista, cada pueblo por dentro y el papeleo de fundar uno.
const n1 = (v) => (Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString('es'), signo = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + n1(Math.abs(v))
const lista = (m, k = 1) => Object.entries(m).map(([id, n]) => `${Math.ceil(n * k)} de ${COSA[id].nombre.toLowerCase()}`).join(', ')
const vale = (m) => Math.round(Object.entries(m).reduce((s, [id, n]) => s + n * (PRECIO[id] ?? 1), 0))
const animo = (a) => a > 80 ? 'De fiesta' : a > 62 ? 'Contentos' : a > 45 ? 'Tirando' : a > 26 ? 'De morros' : 'Haciendo la maleta'

const tierraFirme = (x, z) => shore(x, z) > 14 && (waterAt(x, z) ?? -99) < sample(x, z)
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
        const D = pueblos.d; this.title.textContent = 'Tus pueblos'; this.tabs([['m', '‹ Mochila'], ['p', 'Pueblos'], ['c', 'Comercio'], ['g', 'Globos'], ['s', 'Lo siguiente']], 'p', k => { if(k !== 'p') this.view = { kind: { m: 'mochila', c: 'comercio', g: 'globos', s: 'metas' }[k] } }); this.note(`Día ${D.dia}. Si hay casa, comida y se vive bien, llega gente. Tú decides en qué trabaja cada uno y qué se construye.`)
        for(const s of pueblos.mios) { const p = pueblos.de(s.id), o = pueblos.dia(s, p); this.row(`${s.nombre} · ${NIVELES[pueblos.nivel(p)][1]}`, p.gente ? `${p.gente} vecinos · ${animo(p.animo)} · ${signo(o.dinero)} $ y ${signo(o.comida)} raciones al día${s.hogar ? '' : ` · ${this.way(s.x, s.z)}`}` : 'Abandonado', ['Llevar', ir(s.id)]) }
        const libres = pueblos.sitios.filter(s => !s.hogar && !pueblos.de(s.id) && pueblos.visto(s.id)); this.head('Sitios descubiertos'); if(!libres.length) this.note('Ninguno todavía. Coge comida y un caballo y sal del valle: por la playa, hacia el este, se llega al resto de la isla. Donde se pueda vivir verás un cartel.')
        for(const s of libres.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) this.row(s.nombre, `${virtudes(s.tierra).join(', ') || 'poca cosa'} · ${this.way(s.x, s.z)}`, ['Ver', () => { this.view = { kind: 'fundar', id: s.id } }]); const f = pueblos.sitios.length - 1 - libres.length - (pueblos.mios.length - 1); if(f) this.note(`Quedan ${f} sitios por descubrir.`)
        if(D.viajes.length) { this.head('De camino'); for(const q of D.viajes) this.row(`${q.de ? `De ${q.de} a` : 'A'} ${pueblos.sitio(q.a).nombre}${q.tren ? ' · en tren' : ''}`, `${Object.entries(q.c).map(([m, n]) => `${Math.round(n)} de ${nombreDe(m).toLowerCase()}`).join(', ')} · llega en ${Math.max(1, Math.ceil(q.h))} h`) }
    }
    const precio = (v) => v.toFixed(2).replace('.', ','), destino = (s, p, m) => { const q = pueblos.com.ruta(s, p)[m]; return !q ? 'Se guarda' : q === 'venta' ? 'Se vende' : `Se manda a ${pueblos.sitio(q).nombre}` }
    // un desplegable dentro de una fila
    const elige = (fila, l, now, set) => { const q = document.createElement('select'); for(const [v, t] of l) { const o = document.createElement('option'); o.value = v; o.textContent = t; o.selected = v === now; q.append(o) } q.addEventListener('change', () => { set(q.value); P.render() }); fila.firstElementChild.parentElement.insertBefore(q, fila.querySelector('button')); fila.classList.add('con-lista'); return q }
    // todos los pueblos de un vistazo, los tratos y el mercado
    P.comercio = function()
    {
        const C = pueblos.com, D = pueblos.d; this.title.textContent = 'Comercio'; this.lado ??= 'tabla'; this.tabs([['v', '‹ Pueblos'], ['tabla', 'Quién produce qué'], ['tratos', `Tratos (${D.tratos.length})`], ['mercado', 'Mercado']], this.lado, k => { if(k === 'v') this.view = { kind: 'pueblos' }; else this.lado = k })
        if(this.lado === 'tabla')
        {
            this.note('Arriba, lo que sobra (+) o falta (−) cada día. Debajo, lo que hay guardado. En rojo, lo que necesitan y no tienen. Pulsa un pueblo para decidir qué se hace con lo suyo.')
            const T = document.createElement('table'), pon = (tr, t, c = '', tag = 'td') => { const e = document.createElement(tag); if(c) e.className = c; e.textContent = t; tr.append(e); return e }; T.className = 'cuentas'; const h = T.insertRow(); pon(h, '', '', 'th'); for(const m of [...GENEROS.map(nombreDe), 'Dinero']) pon(h, m.replace('Mineral de hierro', 'Hierro').replace(' vegetal', ''), '', 'th')
            const suma = {}; let caja = 0; for(const s of pueblos.mios)
            {
                const p = pueblos.de(s.id); if(!p.gente) continue; const o = pueblos.dia(s, p), tr = T.insertRow(), a = pon(tr, '', 'pueblo'); const b = document.createElement('button'); b.type = 'button'; b.textContent = s.nombre; b.addEventListener('click', () => { this.parte = 'comercio'; this.view = { kind: 'pueblo', id: s.id }; this.render() }); a.append(b, Object.assign(document.createElement('small'), { textContent: `${p.gente} vecinos` }))
                for(const m of GENEROS) { const n = C.neto(s, p, m, o), q = pon(tr, Math.abs(n) < 0.05 ? '·' : signo(n), C.falta(s, p, m) ? 'falta' : n > 0.05 ? 'mas' : ''); suma[m] = (suma[m] ?? 0) + n; const d = C.ruta(s, p)[m]; q.append(Object.assign(document.createElement('small'), { textContent: `${Math.floor(C.hay(s, p, m))}${d === 'venta' ? ' · se vende' : d && d !== s.id && (n > 0.05 || C.hay(s, p, m) >= 1) ? ` → ${pueblos.sitio(d).nombre}` : ''}` })) }
                pon(tr, signo(Math.round(o.dinero)), o.dinero > 0 ? 'mas' : 'falta'); caja += o.dinero
            }
            if(T.rows.length > 2) { const tr = T.insertRow(); tr.className = 'total'; pon(tr, 'Entre todos'); for(const m of GENEROS) pon(tr, Math.abs(suma[m]) < 0.05 ? '·' : signo(suma[m])); pon(tr, signo(Math.round(caja))) } const w = document.createElement('div'); w.className = 'desliza'; w.append(T); this.body.append(w)
            const pena = pueblos.mios.flatMap(s => { const p = pueblos.de(s.id), l = p.gente ? GENEROS.filter(m => C.falta(s, p, m)) : []; return l.length ? [[s, l]] : [] }); this.head('Qué les falta'); { const h = pueblos.sitio('valle'), p = pueblos.de('valle'); if(!C.reparte(h, p) && p.gente) this.row(h.nombre, 'Todo va al almacén de las obras: a los vecinos no se les reparte leña ni nada', ['Repartir', () => { p.surte = 1; pueblos.guarda() }]) } if(!pena.length) this.note('A nadie le falta de nada. Así viene más gente.'); for(const [s, l] of pena) this.row(s.nombre, `Necesitan ${new Intl.ListFormat('es').format(l.map(m => nombreDe(m).toLowerCase()))}`, ['Arreglarlo', () => { this.parte = 'comercio'; this.view = { kind: 'pueblo', id: s.id } }])
            if(D.viajes.length) { this.head('De camino'); for(const q of D.viajes) this.row(`${q.de ? `De ${q.de} a` : 'A'} ${pueblos.sitio(q.a).nombre}${q.tren ? ' · en tren' : ''}`, `${Object.entries(q.c).map(([m, n]) => `${Math.round(n)} de ${nombreDe(m).toLowerCase()}`).join(', ')} · llega en ${Math.max(1, Math.ceil(q.h))} h`) }
        }
        else if(this.lado === 'tratos')
        {
            this.note('Gente que quiere hacer negocios contigo. Pagan mejor que el mercado, pero no esperan siempre.'); if(!D.tratos.length) this.note('Hoy no hay nadie. Mañana por la mañana vendrán.'); const dias = (t) => { const n = t.hasta - D.dia; return n <= 0 ? 'solo hoy' : n === 1 ? 'hasta mañana' : `quedan ${n} días` }, L = pueblos.mios.filter(s => pueblos.de(s.id).gente); if(!L.some(s => s.id === this.lleva)) this.lleva = 'valle'
            const A = D.tratos.filter(t => t.pide), B = D.tratos.filter(t => !t.pide); if(A.length) this.head('Te compran'); for(const t of A) { const n = C.tengo(t.m); this.row(`${t.quien}: ${t.n} de ${nombreDe(t.m).toLowerCase()} por ${t.$} $`, `En el mercado te darían ${Math.round(t.n * C.precio(t.m))} $ · tienes ${n} entre todos los pueblos · ${dias(t)}`, t.m === 'comida' ? 'pan' : t.m, ['Entregar', () => C.cierra(t.id), n < t.n]) }
            if(B.length) { this.head('Te venden'); for(const t of B) { const d = this.row(`${t.quien}: ${t.n} de ${nombreDe(t.m).toLowerCase()} por ${t.$} $`, `En el mercado cuesta ${Math.round(t.n * C.compra(t.m))} $ · ${dias(t)}`, t.m === 'comida' ? 'pan' : t.m, ['Comprar', () => C.cierra(t.id, this.lleva), this.vida.dinero < t.$]); if(L.length > 1) elige(d, L.map(s => [s.id, `Para ${s.nombre}`]), this.lleva, k => { this.lleva = k }) } }
        }
        else { this.note('Los precios cambian cada día. Si vendes mucho de golpe, bajan; luego se recuperan.'); for(const m of GENEROS) { const f = D.mercado[m]; this.row(nombreDe(m), `Lo compran a ${precio(C.precio(m))} $ y lo venden a ${precio(C.compra(m))} $ · ${f > 1.15 ? 'hoy está caro: buen día para vender' : f < 0.85 ? 'hoy lo pagan mal' : 'precio normal'}`, m === 'comida' ? 'pan' : m) } }
    }
    P.metas = function() { this.metas_.panel(this) }
    // las estaciones de globos
    P.globos = function()
    {
        const G = this.globos_, v = this.vida, falta = Object.entries(GLOBO.material).filter(([m, n]) => (v.acopio[m] ?? 0) < n); this.title.textContent = 'Globos'; this.tabs([['v', '‹ Pueblos'], ['g', 'Estaciones']], 'g', k => { if(k === 'v') this.view = { kind: 'pueblos' } }); this.note('Un taxi por el aire. Desde una estación se vuela a otra, o al punto del mapa que quieras; cuanto más lejos, más caro, y bajar en medio de la nada cuesta más del doble. Acércate al globo o a la ventanilla y pulsa E.')
        this.head('Estación nueva'); this.row(`${GLOBO.dinero} $ y mucho material`, `${lista(GLOBO.material)}.${falta.length ? ` Te falta ${new Intl.ListFormat('es').format(falta.map(([m, n]) => `${Math.ceil(n - (v.acopio[m] ?? 0))} de ${COSA[m].nombre.toLowerCase()}`))}.` : ' Lo tienes todo.'} La tela sale de los telares, con lana de los pastores. Junto a un pueblo es donde sale a cuenta: lejos hay que llevarlo todo en carro, y es caro y peligroso.`, ['Por aquí', () => G.nueva(pueblos.player.position.x, pueblos.player.position.z)], ['En el mapa', () => { this.close(); G.mapa.elige({ titulo: 'Estación de globos', ayuda: 'Pulsa dónde la quieres. Luego la pones en su sitio con el ratón.', si: 'Verlo desde arriba', sitios: pueblos.mios.map(s => ({ x: s.x, z: s.z, n: s.nombre })), mira: (x, z) => { if(!tierraFirme(x, z)) return { no: 'Ahí hay agua' }; const o = G.porte(x, z); return { t: o.riesgo ? `A ${o.km.toFixed(1).replace('.', ',')} km de ${o.s.nombre}: ${o.dinero} $ más en portes, y ${Math.round(o.riesgo * 100)} % de peligro cada noche` : `Cerca de ${o.s.nombre}: sin portes` } }, hacer: (x, z) => G.nueva(x, z) }) }])
        if(G.lista.length) this.head('Las que hay'); for(const g of G.lista) { if(g.p < 1) this.bar(g.nombre, g.p, `${Math.floor(g.p * 100)} %`); this.row(g.nombre, `${g.p >= 1 ? 'Lista para volar' : g.falta ? `Parada: falta ${g.falta}` : 'En obras'} · ${this.way(g.x, g.z)}`, ...(g.p < 1 ? [['Dejarlo', () => G.quita(g)]] : [])) }
        const e = pueblos.d.globo; if(e) this.row('Tu globo te espera', `${this.way(e.x, e.z)}, hasta el día ${e.hasta}`)
    }
    P.pueblo = function({ id })
    {
        const s = pueblos.sitio(id), p = pueblos.de(id), o = pueblos.dia(s, p), caben = pueblos.caben(s, p), libres = p.gente - pueblos.ocupados(p); pueblos.traza(s); this.title.textContent = s.nombre; this.sub.textContent = `${NIVELES[pueblos.nivel(p)][1]} · tienes ${Math.floor(this.vida.dinero)} $`
        this.parte ??= 'resumen'; this.tabs([['volver', '‹'], ['resumen', 'Cómo va'], ['trabajo', 'Trabajo'], ['comercio', 'Comercio'], ['construir', 'Construir'], ['diario', 'Qué ha pasado']], this.parte, k => { if(k === 'volver') this.view = { kind: 'pueblos' }; else this.parte = k })
        if(!p.gente) { this.note('No vive nadie. Las casas se van cayendo.'); return this.row('Volver a empezar', 'Cuatro vecinos, 60 $ y algo de comida', ['Repoblar', () => pueblos.vuelve(id), this.vida.dinero < 60]) }
        if(this.parte === 'resumen')
        {
            this.bar('Vecinos', Math.min(1, p.gente / Math.max(1, caben)), `${p.gente} de ${caben}`); this.bar('Ánimo', p.animo / 100, animo(p.animo)); const D = pueblos.despensa(s, p); this.bar('Despensa', Math.min(1, p.comida / D), `${Math.floor(p.comida)} de ${D}`)
            this.note(p.comida > 0 && o.comida < 0 ? `Con lo que hay, queda comida para ${n1(p.comida / -o.comida)} días.` : o.comida >= 0 ? 'Sacan más comida de la que gastan.' : 'No hay comida: así se irán.'); if(caben <= p.gente) this.note('No cabe nadie más: hacen falta casas.')
            this.head('Cada día'); this.row('Dinero', `Impuestos y ventas ${n1(o.dinero + o.sueldos)} $ · sueldos ${n1(o.sueldos)} $`, [signo(o.dinero) + ' $', () => {}, true]); this.row('Comida', `Producen ${n1(o.comida + p.gente)} raciones y comen ${p.gente}`, [signo(o.comida), () => {}, true]); for(const m of ['madera', 'piedra', 'hierro', 'carbon', 'lana', 'tela']) if(o[m]) this.row(COSA[m].nombre, s.hogar ? 'Va al almacén' : `Hay ${Math.floor(p.cuenta[m] ?? 0)} · ${destino(s, p, m).toLowerCase()}`, m, [signo(o[m]), () => {}, true])
            this.head('Impuestos'); this.tabs(IMPUESTOS.map(([t, c], i) => [i, `${t} · ${c} $`]), p.imp, i => { p.imp = i; pueblos.guarda() }); this.head('Por qué están así'); this.note(pueblos.porque(s, p).map(([t, v]) => `${t} ${signo(v)}`).join(' · '))
            this.head('Echar una mano'); this.row('Dar una fiesta', 'Sube el ánimo de golpe, y se nota tres días', [`${20 + p.gente * 2} $`, () => pueblos.fiesta(id), this.vida.dinero < 20 + p.gente * 2])
            if(s.hogar) { this.row('La comida que llevas encima', 'Lo que coseches, pesques o caces también vale', ['A la despensa', () => pueblos.trae()]); this.row('Comprar comida', '2 $ la ración', ['+20', () => pueblos.compra(20), this.vida.dinero < 40], ['+100', () => pueblos.compra(100), this.vida.dinero < 200]) }
            this.row('Lo que sobra y lo que falta', 'Guardarlo, venderlo o mandarlo a otro pueblo', ['Comercio', () => { this.parte = 'comercio' }])
        }
        else if(this.parte === 'trabajo')
        {
            this.note(`${libres} vecinos sin tarea fija. Cada uno come una ración al día. Los que trabajan para ti cobran ${TAREAS.lena.sueldo} $ al día; los demás viven de lo suyo.`)
            for(const [k, T] of Object.entries(TAREAS)) { if(!s.tierra[k] || k === 'telar' && !pueblos.teje(p) && !p.tareas.telar) continue; const n = p.tareas[k] ?? 0, q = pueblos.rinde(s, p, k), t = s.tierra[k]; this.row(`${T.nombre}: ${n}`, `Cada uno: ${T.da === 'orden' ? 'menos bandidos' : `${n1(q)} ${T.texto} al día`}${T.lana ? ` y ${n1(T.lana * (0.4 + t * 0.6))} de lana` : ''}${T.sueldo ? ` · cobra ${T.sueldo} $` : ''}${T.da !== 'obra' && T.da !== 'orden' && T.da !== 'porte' && t >= 1.3 ? ' · aquí se da de maravilla' : t < 0.7 ? ' · aquí se da mal' : ''}`, ['−5', () => pueblos.pon(id, k, -5), !n], ['−', () => pueblos.pon(id, k, -1), !n], ['+', () => pueblos.pon(id, k, 1), !libres], ['+5', () => pueblos.pon(id, k, 5), !libres]) }
        }
        else if(this.parte === 'comercio')
        {
            const C = pueblos.com, r = C.ruta(s, p), otros = pueblos.mios.filter(q => q !== s && pueblos.de(q.id).gente); this.note(`Cada mañana sale lo que pase de lo que mandes guardar: ${C.cabe(p)} bultos en carro, y 80 más por cada arriero.${otros.some(q => C.enTren(s.id, q.id)) ? ' Entre estaciones, el tren lleva otros 300, llega en una hora y no lo asaltan.' : ''}`)
            for(const m of GENEROS)
            {
                const sale = C.saca(s, p, m, o), va = C.gasta(s, p, m), neto = sale - va, d = this.row(`${nombreDe(m)}: hay ${Math.floor(C.hay(s, p, m))}`, `${sale > 0 ? `Sacan ${n1(sale)} al día` : sale < 0 ? `El telar gasta ${n1(-sale)} al día` : 'No sacan'}${va ? ` y gastan ${n1(va)}` : ''}${Math.abs(neto) > 0.05 ? ` · ${neto > 0 ? 'sobran' : 'faltan'} ${n1(Math.abs(neto))} al día` : ''}. Guardar siempre ${C.queda(s, p, m)}`, m === 'comida' ? 'pan' : m, ['−', () => C.guarda(s, p, m, m === 'hierro' ? -10 : -50), !C.queda(s, p, m)], ['+', () => C.guarda(s, p, m, m === 'hierro' ? 10 : 50)])
                elige(d, [['', 'Se guarda'], ['venta', `Se vende a ${precio(C.precio(m))} $`], ...otros.map(q => [q.id, `A ${q.nombre} · ${C.enTren(s.id, q.id) ? 'tren' : 'carro'}, ${Math.ceil(C.horas(s, q))} h`])], r[m] ?? '', k => { if(k) r[m] = k; else delete r[m]; if(k && k !== 'venta') pueblos.d.mandado = 1; pueblos.guarda() })
            }
            this.head('Lo que piden para crecer'); if(s.hogar) this.row('Repartir del almacén', p.surte ? 'Los vecinos cogen lo que necesitan, y viven mejor' : 'Ahora el almacén es solo para tus obras', [p.surte ? 'No repartir' : 'Repartir', () => { p.surte = p.surte ? 0 : 1; pueblos.guarda() }])
            for(const [m, q] of Object.entries(PIDEN)) { const n = C.pide(p, m); if(!n) { this.row(nombreDe(m), `Lo pedirán cuando sean ${q.desde} vecinos`, m); continue } const ok = (p.surtido?.[m] ?? 0) > 0.5; this.row(`${ok ? '✓' : '✗'} ${nombreDe(m)}: ${n1(n)} al día`, ok ? `${q.bien}: +${q.animo} de ánimo, y llega más gente` : `Les falta. Con ello, +${q.animo} de ánimo y llegaría más gente`, m, [`Traer 50 · ${Math.ceil(50 * C.compra(m))} $`, () => C.trae(id, m, 50), this.vida.dinero < 50 * C.compra(m)]) }
            if(otros.length)
            {
                const e = this.envio ??= {}; if(!GENEROS.includes(e.m)) e.m = 'comida'; if(!otros.some(q => q.id === e.a)) e.a = otros[0].id; const hay = Math.floor(C.hay(s, p, e.m)), b = pueblos.sitio(e.a); this.head('Mandar algo ahora'); const d = this.row('Un envío suelto', `Hay ${hay}. Llega en ${Math.ceil(C.horas(s, b))} h${C.enTren(s.id, b.id) ? ', en tren' : `, en carromato${C.riesgo(s, b) > 0.005 ? ` · peligro de asalto ${Math.round(C.riesgo(s, b) * 100)} %` : ''}`}`, ...[20, 100, hay].filter((n, i, l) => n > 0 && n <= hay && l.indexOf(n) === i).map(n => [n === hay ? `Todo · ${C.porte(n)} $` : `${n} · ${C.porte(n)} $`, () => C.manda(id, e.a, e.m, n), this.vida.dinero < C.porte(n)]))
                elige(d, GENEROS.map(m => [m, nombreDe(m)]), e.m, k => { e.m = k }); elige(d, otros.map(q => [q.id, `A ${q.nombre}`]), e.a, k => { e.a = k })
            } else this.note('Cuando tengas otro pueblo podrás mandarle lo que aquí sobre.')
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
