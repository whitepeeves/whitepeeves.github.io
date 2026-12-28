// Los encargos de los vecinos: cartas, medicinas con prisa, animales perdidos, mineros que no han vuelto, carretas que escoltar y pieles que
// traer. Y una historia larga por capítulos, la herencia de Casimiro, que empieza cuando ya te has ganado algo de fama.
// Lo que hay en marcha se guarda en vida.aventura: [tipo, de quién, para quién, x, z, paso, premio, hora límite].
import { lejos, rumbo } from './Vida.js'

const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)], hash = (t) => { let h = 7; for(let i = 0; i < t.length; i++) h = h * 31 + t.charCodeAt(i) | 0; return Math.abs(h) }
const GANADO = ['cow', 'goat', 'sheep'], RES = { cow: ['mi vaca', 'La vaca'], goat: ['mi cabra', 'La cabra'], sheep: ['una oveja', 'La oveja'] }

export class Encargos
{
    constructor({ gente, player, vida, charla, sucesos, figurantes, montura, animals, trabajos, viajes, ui, paneles, sound, caza, fieras, secretos }) { Object.assign(this, { gente, player, vida, charla, sucesos, figurantes, montura, animals, trabajos, viajes, ui, paneles, sound, caza, fieras, secretos }); this.gente_ = []; this.t = 0; this.dice = () => {}; this.hud = document.getElementById('encargo'); this.titulo = this.hud.querySelector('b'); this.donde = this.hud.querySelector('small'); charla.encargos = paneles.encargos = this; charla.pide = (p) => !this.a && !!this.oferta(p); sucesos.encargo = () => this.a?.[0] === 'escolta' }
    get a() { return this.vida.aventura.activo } set a(v) { this.vida.aventura.activo = v }
    persona(id) { return this.gente.people.find(p => p.id === id) }
    // dónde buscar a un vecino: él mismo si está a la vista; si no, su pueblo
    sede(p) { return p?.visit?.home ?? this.gente.areas.find(a => a.people.includes(p)) ?? p?.area }
    lugar(p) { if(!p) return null; if(p.shown && p.d < 90 && !p.inside) return { x: p.x, z: p.z }; const a = this.sede(p), q = a?.plaza?.[0]; return q ? { x: q.x, z: q.z } : { x: p.x, z: p.z } }
    prepara() { this.res = {}; for(const n of GANADO) { this.animals.herd(n, [{ x: 0, z: 0, fuera: true, mando: 'solo', area: { x: 0, z: 0, r: 5 }, largo: 0.8, ancho: 0.34 }], { distance: 120 }); const a = this.res[n] = this.animals.herds[this.animals.herds.length - 1].items[0]; a.group = null; if(a.body) a.body.off = true } }

    // ── qué ofrece cada uno hoy. Sale de su nombre y del día, así que no cambia según se le pregunte
    get dia() { return Math.floor(this.t / 1100) + (this.vida.aventura.hechos * 3) }
    oferta(p)
    {
        if(p.figurante || !p.area?.plaza?.length || p.area.id === 'camino' || p.follow || p.visit?.home) return null; const h = hash(p.id + this.dia); if(h % 100 > 46) return null; const s = this.lugar(p), all = this.gente.areas.filter(a => a.people.some(q => q !== p) && a.plaza[0])
        const far = (lo, hi) => { const l = all.filter(a => a !== p.area).map(a => [Math.hypot(a.plaza[0].x - s.x, a.plaza[0].z - s.z), a]).filter(([d]) => d > lo && d < hi); return l.length ? l[h % l.length] : null }
        const tipos = ['carta', 'medicina', 'res', 'minero', 'escolta', 'pieles'], t = tipos[(h >> 5) % tipos.length], money = (d) => Math.round(9 + d / 26)
        if(t === 'carta' || t === 'medicina') { const q = far(180, t === 'carta' ? 1700 : 1100); if(!q) return null; const to = q[1].people.filter(o => !o.visit?.home); if(!to.length) return null; const a = to[(h >> 3) % to.length]; return { t, a, d: q[0], premio: money(q[0]) + (t === 'medicina' ? 14 : 0), limite: t === 'medicina' ? Math.round(q[0] / 3.1 + 110) : 0 } }
        if(t === 'res') { const n = GANADO[(h >> 4) % 3]; return { t, n, premio: 18 + (h % 9) } }
        if(t === 'minero') { const l = this.trabajos.sites.filter(q => q.tipo === 'mina').map(q => [Math.hypot(q.x - s.x, q.z - s.z), q]).sort((a, b) => a[0] - b[0])[0]; return l && l[0] < 900 ? { t, m: l[1], premio: 26 + (h % 10) } : null }
        if(t === 'escolta') { const l = this.viajes.loops?.filter(v => v.name.split('–').includes(p.area.id) && v.length > 260); if(!l?.length) return null; const v = l[h % l.length], b = this.gente.areas.find(a => a.id === v.name.split('–').find(i => i !== p.area.id)); return b ? { t, v, b, premio: money(v.length / 2) + 20 } : null }
        return { t: 'pieles', id: (h >> 4) % 3 === 0 ? 'piel_conejo' : 'piel', n: (h >> 4) % 3 === 0 ? 3 : 2, premio: 40 }
    }
    // lo que aparece en la conversación con un vecino
    opciones(p)
    {
        const out = [], a = this.a, C = this.charla, say = (text, ops) => { if(!C.person) return; C.say(p, text, pick(['hablar', 'hablar2', 'hablar4'])); C.menu([...ops.map(([t, fn]) => [t, () => { const n = fn?.(); if(Array.isArray(n)) say(n[0], n[1]); else if(C.person) C.menu() }])]) }; this.dice = say
        const cap = this.capitulo(p); if(cap) out.push([cap[0], () => { const n = cap[1](); if(Array.isArray(n)) say(n[0], n[1]) }])
        if(a && a[0][0] !== 'h')
        {
            const [t, de, para] = a; if(p.id === para && (t === 'carta' || t === 'medicina')) out.push([t === 'carta' ? 'Te traigo una carta' : 'Te traigo la medicina', () => this.entrega(p)])
            if(p.id === de) { if(t === 'res' && a[5] === 2 || t === 'minero' && a[5] === 2) out.push([t === 'res' ? 'Aquí la tienes' : 'Mira quién viene conmigo', () => this.cobra(p)]); if(t === 'pieles') { const [id, n] = para.split('_x'); if((this.vida.bolsa[id] ?? 0) >= +n) out.push(['Traigo las pieles', () => { this.vida.take(id, +n); this.cobra(p) }]) } out.push(['No voy a poder con lo tuyo', () => { this.deja(); say('Vaya. Bueno, ya se lo pediré a otro.', [['Lo siento', null]]) }]) }
        }
        if(!a) { const o = this.oferta(p); if(o) out.push(['¿Necesitas que te eche una mano?', () => { const [texto, si] = this.texto(p, o); say(texto, [[`Cuenta conmigo (${o.premio} $)`, () => { this.acepta(p, o); return [si, [['Hasta luego', () => { C.close() }]]] }], ['Ahora no puedo', () => ['Otra vez será.', [['Vale', null]]]]]) }]) }
        return out
    }
    texto(p, o)
    {
        const s = this.lugar(p), ruta = (x, z) => `${lejos(Math.hypot(x - s.x, z - s.z))} al ${rumbo(x - s.x, z - s.z)}`
        if(o.t === 'carta') { const q = this.lugar(o.a); return [pick([`Tengo una carta para ${o.a.nombre}, de ${this.sede(o.a).nombre}. La cartera no sube hasta allí y es de las que no esperan.`, `¿Vas por ${this.sede(o.a).nombre}? Hay que darle esto a ${o.a.nombre}. En mano, y sin leerla, que nos conocemos.`]), `Está a ${ruta(q.x, q.z)}. Pregunta por ${o.a.nombre}.`] }
        if(o.t === 'medicina') { const q = this.lugar(o.a); return [`¡Menos mal que apareces! ${o.a.nombre}, de ${this.sede(o.a).nombre}, está con fiebre y esto no puede esperar al tren. ¿Tienes caballo?`, `${this.sede(o.a).nombre}, a ${ruta(q.x, q.z)}. ¡Corre!`] }
        if(o.t === 'res') return [`Se me ha escapado ${RES[o.n][0]}. Rompió la cuerda y tiró para el monte. A mí ya no me dan las piernas para ir detrás.`, 'Te he marcado por dónde la vieron. Toma mi cuerda: se la echas y viene sola.']
        if(o.t === 'minero') return [`Mi hermano salió hace dos días a mirar una veta cerca de la ${o.m.nombre} y no ha vuelto. Nadie quiere ir. ¿Irías tú?`, 'Dios te lo pague. Llévale algo de comer, por si acaso.']
        if(o.t === 'escolta') return [`Hoy sale una carreta para ${o.b.nombre} y dicen que hay gente mala en el camino. Con alguien al lado, el arriero iría más tranquilo.`, 'Está saliendo ahora. No te separes mucho de ella.']
        return [`Busco pieles buenas: ${o.n} ${o.id === 'piel' ? 'de ciervo' : 'de conejo'}. Pago mejor que en la tienda, y sin regatear.`, 'Las quiero enteras. Sigue las huellas: siempre llevan a alguna parte.']
    }
    acepta(p, o)
    {
        const s = this.lugar(p); let a = [o.t, p.id, '', 0, 0, 0, o.premio, 0]
        if(o.a) { const q = this.lugar(o.a); a = [o.t, p.id, o.a.id, q.x, q.z, 1, o.premio, o.limite] ; if(o.t === 'carta') this.vida.add('carta') }
        else if(o.t === 'res') { const q = this.monte(s, 150, 300) ?? { x: s.x + 120, z: s.z }; a = ['res', p.id, o.n, q.x, q.z, 1, o.premio, 0] }
        else if(o.t === 'minero') { const q = this.monte(o.m, 40, 110) ?? this.monte(s, 120, 320) ?? o.m; a = ['minero', p.id, o.m.id, q.x, q.z, 1, o.premio, 0] }
        else if(o.t === 'escolta') { const q = o.b.plaza[0]; a = ['escolta', p.id, o.b.id, q.x, q.z, 1, o.premio, 0]; this.via = o.v }
        else if(o.t === 'pieles') a = ['pieles', p.id, `${o.id}_x${o.n}`, s.x, s.z, 1, o.premio, 0]
        this.a = a.map((v, i) => i > 2 ? Math.round(v * 10) / 10 : v); this.vida.changed?.(); this.monta(); this.onGuarda?.()
    }
    // un claro en el monte, a cierta distancia
    monte(s, lo, hi) { const P = this.player; for(let i = 0; i < 90; i++) { const h = Math.random() * 6.28, r = R(lo, hi), x = s.x + Math.sin(h) * r, z = s.z + Math.cos(h) * r, y = P.terrain(x, z, 90); if(P.water(x, z) !== null || this.fieras.poblado({ x, z }) < 25 || !P.clear(x, z, y) || !this.sucesos.llano(x, z, y, 2) || Math.abs(y - P.terrain(s.x, s.z, 90)) > 26) continue; return { x, z } } return null }

    // ── lo que hace falta poner en el mundo, al aceptar o al volver a la partida
    monta()
    {
        this.limpia(); const a = this.a; if(!a || !this.res) return; const [t, , para, x, z, paso] = a
        if(t === 'res') { const r = this.res[para]; if(!r) return; Object.assign(r, { x, z, yaw: R(0, 6.28), fuera: false, mando: 'solo', speed: 0, base: undefined, awake: false, w: { graze: 1 } }); this.montura.planta(r, true); this.bicho = r; r.atado = paso === 2 }
        if(t === 'minero' || t === 'h5') { const p = this.minero = this.figurantes.pon({ nombre: t === 'h5' ? 'Casimiro' : pick(['Efrén', 'Lázaro', 'Damián']), avatar: t === 'h5' ? 'Male_Adult_13' : 'Construction_Male_03', rotulo: t === 'h5' ? 'el muerto más vivo del valle' : 'minero perdido', x, z, clip: 'pensar', cojo: t === 'minero' }); if(paso === 2) p.sigue = true; p.habla = () => this.hallado(p); this.gente_.push(p) }
        if(t === 'escolta') this.sale(); if(t === 'h3') this.guarida(); if(t === 'h4') this.secretos.encanta(true)
    }
    limpia() { for(const p of this.gente_) this.figurantes.quita(p); this.gente_ = []; this.minero = null; if(this.bicho) { this.bicho.fuera = true; this.bicho = null } if(this.carro) { this.carro.espera = null; this.carro.escolta = false; this.carro = null } this.asalto = false }
    deja() { const a = this.a; if(a?.[0] === 'carta') this.vida.take('carta'); this.a = null; this.limpia(); this.vida.changed?.(); this.onGuarda?.() }
    hallado(p)
    {
        const E = (t, o, c) => this.charla.escena(p, t, o, c), a = this.a; if(!a) return; if(a[5] === 2) return E('Voy detrás de ti. Despacio, si puede ser.', [['Vamos', null]])
        if(a[0] === 'h5') return this.casimiro(p, E)
        E('¿Quién va? … Creí que ya no venía nadie. Me caí por el terraplén y la pierna no me sostiene.', [['Come algo y apóyate en mí', () => { const id = ['pan', 'queso', 'manzana', 'hortaliza', 'asado', 'estofado', 'uvas', 'pescado', 'carne'].find(k => this.vida.bolsa[k]); if(!id) return ['Con el estómago vacío no doy ni un paso. ¿No llevas nada?', [['Voy a por comida', null]]]; this.vida.take(id); this.paso(2); p.sigue = true; this.apunta(this.lugar(this.persona(a[1]))); return ['Bendito seas. Echa a andar, que yo te sigo.', [['Vamos a casa', null]]] }], ['Espera aquí', null]], 'hablar2')
    }
    paso(n) { this.a[5] = n; this.vida.changed?.(); this.onGuarda?.() } apunta(q) { if(q) { this.a[3] = Math.round(q.x); this.a[4] = Math.round(q.z) } }

    // ── la carreta que hay que acompañar
    sale()
    {
        const v = this.via ?? this.viajes.loops?.find(l => l.name.split('–').includes(this.a[2]) && l.name.split('–').includes(this.sede(this.persona(this.a[1]))?.id)), V = this.viajes; if(!v) { if(V.ready) this.deja(); else this.pend = true; return } this.pend = false
        const p = this.player.position, c = V.carts.filter(q => !q.obra).sort((a, b) => b.d - a.d)[0]; if(!c) return this.deja(); const de = this.sede(this.persona(this.a[1])).plaza[0], A = v.at(v.ends[0] - 14), k = Math.hypot(A.x - de.x, A.z - de.z) < Math.hypot(v.at(v.ends[1] - 14).x - de.x, v.at(v.ends[1] - 14).z - de.z) ? 0 : 1
        c.put(v, (v.ends[k] - 13 + v.length) % v.length); c.last = k; c.escolta = true; c.meta = 1 - k; c.desde = c.s; c.espera = () => { const d = Math.hypot(c.x - this.player.position.x, c.z - this.player.position.z); return d > 42 || !!this.asalto && this.sucesos.now?.malos && !this.sucesos.now.hecho }; this.carro = c; this.asalto = false; void p
    }
    escolta()
    {
        const c = this.carro; if(!c) { if(this.pend) this.sale(); return } const v = c.via, goal = v.ends[c.meta] - 14, todo = ((goal - c.desde) % v.length + v.length) % v.length, hecho = ((c.s - c.desde) % v.length + v.length) % v.length, k = hecho / todo; this.apunta(c); this.k = k
        const d = Math.hypot(c.x - this.player.position.x, c.z - this.player.position.z); if(d > 230) { this.ui.toast('Has perdido de vista la carreta. Sigue sin ti'); return this.deja() }
        if(!this.asalto && k > 0.35 && k < 0.8 && d < 60 && this.fieras.poblado(v.at((c.s + 26) % v.length)) > 28)
        {
            const q = v.at((c.s + 26) % v.length), S = this.sucesos; if(S.now) S.cierra(); if(!S.now && !this.player.water(q.x, q.z)) { this.asalto = true; S.bandidos({ x: q.x, z: q.z, y: q.y, al: { x: q.x, z: q.z }, rot: q.yaw, s: 1 }, { cuantos: 3, victima: c.driver, fijo: true }); S.salvada = () => { this.gente.say(c.driver, '¡Bien hecho! ¡Sigamos, antes de que vuelvan!', 4); S.now && (S.now.fijo = false) } }
        }
        if(Math.abs(((c.s - goal) % v.length + v.length) % v.length) < 3 || hecho > todo - 3) { const premio = this.a[6]; this.gana(premio, 5); this.gente.say(c.driver, `Hemos llegado. ${premio} dólares bien ganados.`, 5); this.deja() }
    }
    gana(n, fama = 3) { const A = this.vida.aventura; this.vida.dinero += n; A.hechos++; A.fama += fama; this.vida.changed?.(); this.sound.gleam(); this.ui.toast(`Encargo cumplido: ${n} $`) }
    entrega(p)
    {
        const a = this.a, carta = a[0] === 'carta'; if(carta) this.vida.take('carta'); this.gana(a[6], 3); this.charla.change(p, 12); const de = this.persona(a[1]); if(de) { const r = this.charla.of(de); r[0] = Math.min(100, r[0] + 10) } this.a = null; this.limpia(); this.onGuarda?.()
        this.dice(carta ? pick(['A ver… Ja. Ya sabía yo que volvería a escribir. Toma, por el viaje.', 'Llevo meses esperando esto. Perdona, me voy a sentar un momento.']) : 'Justo a tiempo. Un rato más y no sé yo. No lo olvidaré.', [['Para eso estamos', null]])
    }
    cobra(p) { const a = this.a; this.gana(a[6], 4); this.charla.change(p, 16); if(this.bicho) { const r = this.bicho; this.bicho = null; r.atado = false; r.mando = null; r.area = { x: r.x, z: r.z, r: 8 }; setTimeout(() => { r.fuera = true; r.mando = 'solo' }, 240000) } if(this.minero) { const m = this.minero; m.sigue = false; m.habla = null; m.ve = { x: p.x + 1.4, z: p.z }; this.gente_ = []; this.minero = null; setTimeout(() => this.figurantes.quita(m), 90000) } this.a = null; this.onGuarda?.(); this.dice(a[0] === 'res' ? '¡Ahí estás, sinvergüenza! No, tú no, ella. Gracias. De verdad.' : a[0] === 'minero' ? '¡Está vivo! ¡Ven aquí, animal! … Gracias. Esto no se paga con dinero, pero toma.' : 'Buenas pieles, sí señor. Lo prometido.', [['Ha sido un placer', null]]) }

    // ── la herencia de Casimiro, en seis capítulos
    capitulo(p)
    {
        if(!this.secretos || !this.persona('ingrid')) return null // la herencia de Casimiro pasa en tierras que aquí aún no existen
        const A = this.vida.aventura, a = this.a, k = A.cadena, go = (tipo, para, x, z, paso = 1) => { this.a = [tipo, p.id, para, Math.round(x), Math.round(z), paso, 0, 0]; this.vida.changed?.(); this.monta(); this.onGuarda?.() }, S = (id) => this.lugar(this.persona(id)) ?? { x: 0, z: 0 }
        if(!a && k === 0 && A.hechos >= 2 && p.id === 'aurelio') return ['He oído que hay una carta sin dueño', () => ['Baja la voz. Es de Casimiro, un buscador. Murió este invierno, o eso dicen: el cuerpo no apareció. Dejó esta carta para su hija Ingrid, en la Aldea Blanca, al norte. Nadie se atreve a llevarla.', [['La llevo yo', () => { this.vida.add('carta'); const q = S('ingrid'); go('h1', 'ingrid', q.x, q.z); return ['Dásela en mano. Y si te siguen por el camino, no digas que te la di yo.', [['¿Seguirme? ¿Quién?', () => ['Buen viaje.', [['…', () => this.charla.close()]]]]]] }], ['No me meto en líos', null]]]]
        if(a?.[0] === 'h1' && p.id === 'ingrid') return ['Traigo una carta de tu padre', () => { this.vida.take('carta'); A.cadena = 2; const q = S('ulises'); go('h2', 'ulises', q.x, q.z); return ['Es su letra… «Si lees esto, me han encontrado. Partí el mapa en dos: una mitad la tiene Ulises, el leñador de Secuoya. La otra me la quitaron.» Un mapa. Toda la vida igual. ¿Irías a ver a Ulises? Yo no puedo dejar la casa.', [['Iré a verle', () => { this.charla.close() }]]] }]
        if(a?.[0] === 'h2' && p.id === 'ulises') return ['Vengo por la mitad del mapa de Casimiro', () => { A.cadena = 3; const q = this.monte(S('ulises'), 260, 420) ?? { x: -960, z: -1880 }; go('h3', '', q.x, q.z); return ['¿Te manda la chica? Entonces, toma. La otra mitad la lleva encima El Zurdo, que tiene el campamento en el monte, no muy lejos. Son cuatro. Yo no iría sin rifle.', [['Me las arreglaré', () => { this.charla.close() }]]] }]
        if(a?.[0] === 'h6' && p.id === 'ingrid') return ['Mira quién viene conmigo', () => { A.cadena = 6; this.a = null; const m = this.minero; if(m) { m.sigue = false; m.habla = () => this.charla.escena(m, 'Buscando oro me perdí lo que tenía en casa. Menudo buscador.', [['Cuídala', null]]); this.gente_ = []; this.minero = null } this.gana(250, 20); if(this.vida.add('medallon')) this.paneles.gain('medallon'); this.onPremio?.('sombrero_llano'); this.charla.change(p, 40); return ['Papá… ¡Un año! ¡Un año llorándote! … Pasa, anda. Pasa. Y tú, quédate con esto. Era de mi madre. Y con la mitad de lo que haya bajo esa cruz, que mi padre no va a volver a cavar en su vida.', [['Me alegro de haber abierto aquella puerta', null]]] }]
        return null
    }
    // el campamento del Zurdo: se le quita la otra mitad por las buenas o por las malas
    guarida() { this.puesta = false }
    banda()
    {
        const a = this.a, S = this.sucesos, d = Math.hypot(a[3] - this.player.position.x, a[4] - this.player.position.z); if(this.puesta && S.now?.guarida) return; if(d > 120) { this.puesta = false; return } if(S.now) S.cierra(); this.puesta = true; const y = this.player.terrain(a[3], a[4], 90)
        const m = this.trabajos.monta({ x: a[3], z: a[4], y }, R(0, 6)); m.stages.forEach((q, i) => { q.h.visible = i < 4 }); S.bandidos({ x: a[3], z: a[4], y, al: { x: a[3], z: a[4] }, rot: 0, s: 1 }, { cuantos: 4, guarida: true, fijo: true }); S.now.cosas.push(m.group); for(const [i, p] of S.now.malos.entries()) { const q = m.at(Math.cos(i * 1.6) * 2.7, Math.sin(i * 1.6) * 2.7); p.x = q.x; p.z = q.z }
        S.onBotin = (n) => { if(!n.guarida || this.a?.[0] !== 'h3') return; this.vida.aventura.cadena = 4; const q = this.secretos.diablo; this.a = ['h4', '', '', Math.round(q.x), Math.round(q.z), 1, 0, 0]; n.fijo = false; this.secretos.encanta(true); this.onGuarda?.(); this.paneles.open({ kind: 'nota', titulo: 'Las dos mitades', texto: 'Encajan. La cruz cae justo dentro de la Mina del Diablo, la que los mineros dejaron porque «cantaba» de noche. En el margen, con la letra de Casimiro: «No tengáis miedo de los lamentos. Seguidlos».', firma: '', pie: 'Ve a la Mina del Diablo y entra hasta el fondo.' }) }
    }
    casimiro(p, E) { E('¡No des un paso más, o…! Espera. Tú no eres de los del Zurdo.', [['Tu hija ha leído la carta', () => ['¿Ingrid? ¿Está bien? … Los lamentos soy yo, sí: un fuelle roto y una botella. Mientras creyeran que la mina estaba maldita y yo muerto, a ella la dejarían en paz.', [['El Zurdo ya no molesta. Vuelve a casa', () => { p.sigue = true; p.rotulo = 'Casimiro'; const A = this.vida.aventura; A.cadena = 5; const q = this.lugar(this.persona('ingrid')); this.a = ['h6', '', 'ingrid', Math.round(q.x), Math.round(q.z), 2, 0, 0]; this.secretos.encanta(false); this.onGuarda?.(); return ['Un año sin ver el sol. Ve delante. Y si lloro, di que es el polvo.', [['Vamos a la Aldea Blanca', null]]] }]]]], ['¿Eras tú el fantasma?', () => ['A mis años uno hace lo que puede.', [['Tu hija te espera', () => this.casimiro(p, E)]]]]], 'negar') }

    // ── a dónde hay que ir y qué hay que hacer
    get meta()
    {
        const a = this.a; if(!a) return null; const [t, de, para, x, z, paso] = a, P = (id) => this.persona(id)?.nombre ?? '…', q = { x, z }
        if(t === 'carta' || t === 'medicina' || t === 'h1' || t === 'h2') { const o = this.persona(para), l = this.lugar(o); return { ...(l ?? q), titulo: t === 'medicina' ? `Medicina para ${P(para)}` : t === 'h2' ? 'Habla con Ulises, en Secuoya' : `Carta para ${P(para)}`, resto: t === 'medicina' ? a[7] : 0 } }
        if(t === 'res') return paso === 2 ? { ...this.lugar(this.persona(de)), titulo: `Llévasela a ${P(de)}` } : { x: this.bicho?.x ?? x, z: this.bicho?.z ?? z, titulo: `Busca ${RES[para]?.[0] ?? 'al animal'}` }
        if(t === 'minero') return paso === 2 ? { ...this.lugar(this.persona(de)), titulo: `Llévalo con ${P(de)}` } : { ...q, titulo: 'Busca al minero' }
        if(t === 'escolta') return { ...q, titulo: `Acompaña la carreta · ${Math.round(Math.min(1, this.k ?? 0) * 100)} %` }
        if(t === 'pieles') { const [id, n] = para.split('_x'); return { ...this.lugar(this.persona(de)), titulo: `Pieles para ${P(de)}: ${Math.min(+n, this.vida.bolsa[id] ?? 0)} de ${n}` } }
        return { ...q, ...(t === 'h6' ? this.lugar(this.persona('ingrid')) : {}), titulo: { h3: 'El campamento del Zurdo', h4: 'La Mina del Diablo, hasta el fondo', h5: 'Habla con el fantasma', h6: 'Lleva a Casimiro con Ingrid' }[t] ?? '' }
    }

    update(dt)
    {
        this.t += dt; const a = this.a, p = this.player.position; if(this.listo !== true) { if(!this.gente.ready || !this.res || !this.trabajos.ready) return; this.listo = true; this.monta() }
        if(a)
        {
            if(a[7] > 0 && (a[7] -= dt) <= 0) { const q = this.persona(a[1]); this.ui.toast('Has llegado tarde: mandaron a otro con la medicina'); if(q) this.charla.of(q)[0] = Math.max(0, this.charla.of(q)[0] - 5); this.deja() }
            else if(a[0] === 'escolta') this.escolta(); else if(a[0] === 'h3') this.banda()
            else if(a[0] === 'h4' && !this.minero && this.secretos.dentro()) { const q = this.secretos.fondo(); this.a = ['h5', '', '', q.x, q.z, 1, 0, 0]; const m = this.minero = this.figurantes.pon({ nombre: 'Casimiro', avatar: 'Male_Adult_13', rotulo: '¿un fantasma?', x: q.x, z: q.z, y: q.y, clip: 'esperar', tool: 'farol' }); m.habla = () => this.hallado(m); this.gente_.push(m) }
            const r = this.bicho; if(r && !r.fuera && a[0] === 'res')
            {
                const dx = p.x - r.x, dz = p.z - r.z, d = Math.hypot(dx, dz); if(d < 150) { if(r.atado) { const far = d > 2.6; this.montura.anda(r, dt, far ? Math.min(4.6, 0.7 + (d - 2.4) * 1.1) : 0, Math.atan2(dx, dz), { ligero: 1.4 }); r.w = far ? {} : { graze: 0.6, look: 1 }; if(d > 26) { r.atado = false; this.paso(1); this.ui.toast(`${RES[a[2]][1]} se ha soltado`) } } else { if((r.pasea = (r.pasea ?? 3) - dt) < 0) { r.pasea = R(4, 9); r.rum = r.yaw + R(-1.2, 1.2); r.come = !r.come } this.montura.anda(r, dt, r.come ? 0 : 0.5, r.rum ?? r.yaw); r.w = { graze: r.come ? 1 : 0 } } this.montura.vuela(r, dt); this.montura.planta(r, false, dt); this.mide = (this.mide ?? 0) + dt; if(this.mide > 4) { this.mide = 0; this.a[3] = Math.round(r.x); this.a[4] = Math.round(r.z) } }
            }
            if(this.minero && a[5] === 2 && (this.mide = (this.mide ?? 0) + dt) > 4) { this.mide = 0; if(a[0] === 'minero') { a[3] = Math.round(this.minero.x); a[4] = Math.round(this.minero.z) } }
        }
        this.cuerda(); if((this.tic = (this.tic ?? 0) - dt) < 0) { this.tic = 0.4; const m = this.meta; this.hud.hidden = !m || this.ui.isOpen; if(m) { const d = Math.hypot(m.x - p.x, m.z - p.z), s = m.resto > 0 ? ` · quedan ${Math.floor(m.resto / 60)}:${String(Math.floor(m.resto % 60)).padStart(2, '0')}` : ''; const t = `${d < 18 ? 'Aquí mismo' : `${lejos(d)} al ${rumbo(m.x - p.x, m.z - p.z)}`}${s}`; if(this.titulo.textContent !== m.titulo) this.titulo.textContent = m.titulo; if(this.donde.textContent !== t) this.donde.textContent = t } }
    }
    // la cuerda, de la mano al cuello del animal
    cuerda()
    {
        const r = this.bicho, on = r?.atado && !r.fuera, h = this.player.character, M = this.caza; if(!on) { if(this.soga) this.soga.visible = false; return } if(!this.soga) { this.soga = M.soga(); M.scene.add(this.soga) } this.soga.visible = true; const J = r.rig.rig.joints, q = this.montura.punto(r, 'cuello1', 0, J.cuello1[1] + 0.05, J.cuello1[2]), a = h.group.position, e = this.player.heading; M.tiende(this.soga, { x: a.x - Math.cos(e) * 0.28 + Math.sin(e) * 0.12, y: a.y + 0.86, z: a.z + Math.sin(e) * 0.28 + Math.cos(e) * 0.12 }, q)
    }
    action() { const r = this.bicho, p = this.player.position; if(!r || r.fuera || r.atado || this.a?.[0] !== 'res' || this.player.busy || Math.hypot(r.x - p.x, r.z - p.z) > 2.6) return null; return { label: 'Echarle la cuerda', run: () => { r.atado = true; this.paso(2); this.ui.toast(`${RES[this.a[2]][1]} va contigo. Ve despacio: si te alejas, se suelta`) } } }
}
