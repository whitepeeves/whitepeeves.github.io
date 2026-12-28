import { NIVELES, nivel, oficio, saludo, deLejos, despedida, TEMA, OFICIOS, TIEMPO, INTIMO, COTILLEO, climaDe, ignorada, PIROPOS, piropo, paseoSi, paseoNo, deCamino, citaSi, citaNo, ayuda } from '../world/gente/dialogos.js'
import { FAENA, VIDA, PREGUNTAS, observaciones, noticias, GUSTA, GRACIAS, MURMULLO, CORRILLO, MANOS } from '../world/gente/temas.js'
import { historia, PARTES } from '../world/gente/historias.js'
import { COSA, lejos, rumbo, precioFinca } from './Vida.js'
import { PHASES } from '../world/gente/obra.js'

// Hablar con la gente: el cuadro de conversación, los bocadillos sobre las cabezas y lo que cada vecino recuerda de ti.
// La memoria va en este navegador y, si hay cuenta, también con ella: { amistad, chispa, veces, día en que os visteis, juntos }
const CASA = globalThis.__ISLA ? 'mundo3d.isla.' : 'mundo3d.', KEY = CASA + 'gente', TOLD = CASA + 'dicho', DAY = 86400e3
const marca = (t) => { let h = 7; for(let i = 0; i < t.length; i++) h = h * 31 + t.charCodeAt(i) | 0; return (h >>> 0).toString(36) }
const HACE = { cavar: 'cavando', cavar2: 'cavando', rastrillar: 'pasando el rastrillo', plantar: 'plantando', cortar: 'cortando leña', pescar: 'pescando', barrer: 'barriendo la puerta', barrer2: 'barriendo la puerta', amasar: 'con las manos en la masa', violin: 'tocando el violín', pintar: 'pintando', clavar: 'dando martillazos en la obra', clavar2: 'dando martillazos en la obra', serrar: 'serrando tablones', lavar: 'lavando la ropa', cafe: 'tomando café', sentado: 'descansando en un banco' }
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v))), pick = (l) => l[Math.floor(Math.random() * l.length)]

export class Charla
{
    constructor({ gente, player, camera, cameraRig, weather, ui })
    {
        Object.assign(this, { gente, player, camera, cameraRig, weather, ui }); this.person = null; this.now = 0
        this.root = document.getElementById('charla'); this.text = this.root.querySelector('.dice'); this.options = this.root.querySelector('.opciones'); this.layer = document.getElementById('bocadillos')
        try { this.merge(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { /* sin memoria guardada */ } this.data ??= { v: {}, obra: 0, t: Date.now() }; this.data.yo ??= {}
        try { this.told = JSON.parse(localStorage.getItem(TOLD) ?? 'null') } catch { /* empieza de cero */ } if(!this.told || typeof this.told !== 'object') this.told = {}
        gente.script = (a, b) => { const l = this.fresco('corrillo', CORRILLO.map(q => q.join('|'))).split('|'); return l.map((t, i) => t.replaceAll('{a}', a.nombre).replaceAll('{b}', b.nombre)) }
        gente.friend = (id) => this.data.v[id]?.[0] ?? 0; gente.hello = (p) => { const c = this.context(p); c.guiño = this.unsaid(p.id, observaciones(p, c)).filter(t => typeof t === 'string' && t.length < 62); return deLejos(p, c) }; gente.stroll = (p) => deCamino(p, this.context(p)); gente.onLeave = () => this.close(false)
        gente.onHouse = (lot, who) => { this.save(); ui.toast(`¡Casa terminada en ${lot.barrio}!${who ? ` ${who.nombre} se muda al pueblo` : ''}`) }
        addEventListener('keydown', (e) => { if(!this.person) return; const n = +e.key; if(n >= 1 && n <= 9) { this.options.children[n - 1]?.click(); e.preventDefault() } })
        this.pool = Array.from({ length: 5 }, () => { const d = document.createElement('div'); d.className = 'bocadillo'; d.hidden = true; this.layer.append(d); return d }); this.tag = document.createElement('div'); this.tag.className = 'nombre'; this.tag.hidden = true; this.layer.append(this.tag)
    }

    // ── memoria
    of(p) { return this.data.v[p.id] ??= [0, 0, 0, 0, 0] }
    merge(d) { if(!d || typeof d !== 'object' || !d.v) return; const mine = this.data; if(!mine) { this.data = { v: { ...d.v }, obra: +d.obra || 0, t: +d.t || Date.now(), yo: { ...d.yo } }; return } for(const [id, r] of Object.entries(d.v)) { const m = mine.v[id]; if(!m || (r[2] ?? 0) >= (m[2] ?? 0)) mine.v[id] = r } mine.yo = { ...d.yo, ...mine.yo }; mine.obra = Math.max(mine.obra, +d.obra || 0); mine.t = Math.max(mine.t, +d.t || 0) }
    // al volver, la obra ha seguido sin ti (como mucho, una casa y media)
    resume() { const away = Math.max(0, Date.now() - this.data.t) / 3600e3; this.gente.obra.total = Math.max(this.gente.obra.total, Math.min(7, this.data.obra + Math.min(1.5, away * 0.25))); this.gente.settle() }
    pack() { this.data.obra = Math.round(this.gente.obra.total * 1000) / 1000; this.data.t = Date.now(); return this.data }
    save() { if(!this.gente.ready) return; try { localStorage.setItem(KEY, JSON.stringify(this.pack())); localStorage.setItem(TOLD, JSON.stringify(this.told)) } catch { /* navegación privada */ } this.dirty = false; this.onSave?.(this.data) }

    // ── no repetirse: de una lista, algo que este vecino aún no te haya dicho; cuando se acaba, se olvida lo más viejo
    note(id) { return this.told[id] ??= { s: [] } }
    fresco(id, list)
    {
        const m = this.note(id), text = (q) => typeof q === 'string' ? q : q.t, left = list.filter(q => !m.s.includes(marca(text(q)))); let q
        if(left.length) q = pick(left); else { const old = new Map(m.s.map((h, i) => [h, i])), sorted = [...list].sort((a, b) => old.get(marca(text(a))) - old.get(marca(text(b)))); q = pick(sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 3)))) }
        const h = marca(text(q)); m.s = m.s.filter(k => k !== h); m.s.push(h); if(m.s.length > 90) m.s.shift(); return q
    }
    unsaid(id, list) { const s = this.told[id]?.s ?? []; return list.filter(q => !s.includes(marca(typeof q === 'string' ? q : q.t))) }

    // lo que salta a la vista de ti, y lo que se sabe
    get tu()
    {
        const w = this.world; if(!w) return null; const { vida: v, armario, tierras } = w, lots = tierras.lots.map(l => [l, v.parcelas[l.id]]).filter(([, q]) => q), has = (s) => !!armario.puesto[s]
        return { dinero: v.dinero, oro: v.bolsa.oro ?? 0, pescado: v.bolsa.pescado ?? 0, salud: v.salud, comida: v.comida, energia: v.energia, frio: v.frio, calor: v.calor, abrigo: has('abrigo'), sombrero: has('cabeza'), parcelas: lots.length, casas: lots.filter(([, q]) => q[2] >= 1).length, alquila: lots.some(([, q]) => q[4]), obras: lots.filter(([, q]) => q[0] >= 0 && q[2] < 1).map(([l, q]) => ({ nombre: l.nombre, fase: this.gente.obra.phaseOf(q[2]) })), fincas: Object.keys(v.fincas).length, peones: v.peones.length, picado: Object.values(v.minas).some(q => q.length > 80) }
    }
    // qué pasa ahora mismo en la isla
    novedades(p)
    {
        const w = this.world, g = this.gente, o = g.obra, at = this.player.position, d = (q) => Math.hypot(q.x - at.x, q.z - at.z), near = (l) => l.sort((a, b) => d(a) - d(b))[0], n = { hora: g.hour, gente: [] }; if(!w) return n
        const c = this.context(p); n.nieve = c.nieve; n.tormenta = c.tormenta; if(!o.done) n.obra = { barrio: o.active.barrio, fase: ({ cimientos: 'los cimientos', suelo: 'el suelo', armazón: 'el armazón', paredes: 'las paredes', tejado: 'el tejado', remates: 'los remates' })[PHASES[Math.max(0, o.phase)][0]] }
        n.nuevo = g.people.find(q => typeof q.casa === 'string' && !this.data.v[q.id]); const lot = near(w.tierras.lots.filter(l => !w.vida.parcelas[l.id])), farm = near(w.tierras.signs.filter(s => s.site && w.vida.fincas[s.id] === undefined)), mine = near(w.trabajos.sites.filter(s => s.tipo === 'mina'))
        n.parcela = lot; if(farm) n.finca = { nombre: farm.site.nombre, precio: precioFinca(farm.site) }; if(mine) n.mina = { nombre: mine.nombre, rumbo: rumbo(mine.x - at.x, mine.z - at.z), lejos: lejos(d(mine)) }
        n.gente = p.area.people.filter(q => q !== p && !q.inside && q.phase === 'do' && HACE[q.task?.clip ?? q.task?.clips?.[0]]).slice(0, 4).map(q => ({ nombre: q.nombre, hace: HACE[q.task.clip ?? q.task.clips[0]] }))
        const known = g.people.filter(q => q !== p && this.data.v[q.id]); n.amigo = known.find(q => this.data.v[q.id][0] >= 40); n.enfado = known.find(q => this.data.v[q.id][0] < 3 && this.data.v[q.id][2] > 1); n.baul = w.baules.list.some(b => !b.done); return n
    }

    context(p)
    {
        const r = this.data.v[p.id] ?? [0, 0, 0, 0, 0], others = p.area.people.filter(q => q !== p)
        return { h: this.gente.hour, amistad: r[0], chispa: r[1], vista: r[2] > 0, dias: r[3] ? Math.floor(Date.now() / DAY) - r[3] : 0, juntos: !!r[4], nieve: this.weather.depth > 0.05 || this.weather.fall > 0.3, tormenta: this.weather.storm > 0.5, otro: others.length ? pick(others) : null, seguidos: this.flirts ?? 0, tu: this.tu }
    }
    change(p, a, c = 0)
    {
        const r = this.of(p), was = nivel(r[0]); r[0] = clamp(r[0] + a); r[1] = clamp(r[1] + c); this.dirty = true; const now = nivel(r[0]); this.head(p, a > 0 || c > 0 ? 1 : a < 0 || c < 0 ? -1 : 0); if(now > was && now) this.ui.toast(`${p.nombre}: ${NIVELES[now][1].toLowerCase()}`)
    }

    // ── conversación
    open(p)
    {
        if(this.person) return; this.person = p; const g = this.gente, c = this.context(p), r = this.of(p); g.talking = p; this.flirts = 0; this.said = {}; this.met = r[2] > 0; r[2]++; r[3] = Math.floor(Date.now() / DAY); this.dirty = true; this.keptTool = p.tool; p.tool = null
        const pl = this.player; pl.heading = Math.atan2(p.x - pl.position.x, p.z - pl.position.z); pl.character.group.rotation.y = pl.heading; this.side = 0
        this.root.hidden = false; this.greeted = false; this.head(p, 0)
        // si aún no os conocéis, espera a ver qué haces tú
        if(this.met) { this.say(p, this.welcome(p, c), pick(['saludar', 'hablar', 'asentir'])); this.greeted = true; if(!this.fresh(p, 'hola', 600)) this.change(p, 2) } else { this.say(p, '…', 'escuchar'); this.text.textContent = `${p.nombre === '' ? 'Alguien' : 'Te mira'}${p.sexo === 'f' ? ' una' : ' un'} ${oficio(p) === 'del pueblo' ? 'vecin' + (p.sexo === 'f' ? 'a' : 'o') + ' del pueblo' : oficio(p)}. ¿Qué haces?` }
        this.menu()
    }
    // lo que dice alguien de paso, con sus respuestas: [[lo que contestas, () => [texto, opciones] | nada]]
    escena(p, texto, opciones, clip)
    {
        const g = this.gente; if(!this.person) { if(!this.ui.openTalk()) return false; this.person = p; g.talking = p; this.keptTool = p.tool; this.greeted = true; this.said = {}; const pl = this.player; pl.heading = Math.atan2(p.x - pl.position.x, p.z - pl.position.z); pl.character.group.rotation.y = pl.heading; this.side = 0; this.root.hidden = false }
        const $ = (s) => this.root.querySelector(s); $('.quien').textContent = p.nombre; $('.que').textContent = p.rotulo ?? oficio(p); $('.nivel').textContent = ''; $('.barra i').style.width = '0%'; $('.chispa').textContent = ''; $('.barra').style.visibility = 'hidden'; this.say(p, texto, clip ?? pick(['hablar', 'hablar2', 'hablar4']))
        this.menu(opciones.map(([t, fn]) => [t, () => { const next = fn?.(); if(Array.isArray(next)) this.escena(p, next[0], next[1]); else if(this.person === p) this.close() }])); return true
    }
    // al volver a verte: a veces se fija en algo, o se acuerda de lo último
    welcome(p, c)
    {
        const hi = saludo(p, c), m = this.note(p.id), k = Math.random(); if(m.g && k < 0.5) { const t = `${hi} ${pick([`Todavía me acuerdo de ${MANOS[m.g]} que me trajiste.`, `Por cierto, lo que me regalaste me vino de perlas.`])}`; m.g = null; return t }
        const l = this.unsaid(p.id, observaciones(p, c)).filter(t => typeof t === 'string'); return l.length && k < 0.65 ? this.fresco(p.id, l) : hi
    }
    // true si eso ya se hizo hace menos de `secs`
    fresh(p, what, secs) { const m = (this.times ??= {}), k = p.id + what, t = performance.now() / 1000; if(m[k] && t - m[k] < secs) return true; m[k] = t; return false }
    head(p, mood)
    {
        const r = this.of(p), known = r[2] > 1 || this.greeted, $ = (s) => this.root.querySelector(s); $('.quien').textContent = known ? p.nombre : p.sexo === 'f' ? 'Desconocida' : 'Desconocido'; $('.que').textContent = oficio(p); $('.nivel').textContent = r[4] ? 'Os gustáis' : NIVELES[nivel(r[0])][1]; $('.barra i').style.width = r[0] + '%'; $('.chispa').textContent = r[1] >= 80 ? '♥♥♥' : r[1] >= 45 ? '♥♥' : r[1] >= 15 ? '♥' : ''
        const b = $('.barra'); b.classList.remove('sube', 'baja'); if(mood) { void b.offsetWidth; b.classList.add(mood > 0 ? 'sube' : 'baja') }
    }
    say(p, text, clip) { this.text.textContent = text; if(text.length > 3) this.onSay?.(text, p); if(clip && !p.sit) p.body.play(clip, { fade: 0.3, again: true }) }
    menu(list = null)
    {
        const p = this.person, c = this.context(p), O = list ?? []
        if(!list)
        {
            const a = ayuda(p)
            if(!this.greeted && this.encargos?.a) for(const [t, fn] of this.encargos.opciones(p)) O.push([t, () => { this.greeted = true; fn() }])
            if(!this.greeted) O.push(['Saludar', () => this.hello(false)], ['Echarle un piropo', () => this.compliments()], ['Ignorar y seguir', () => this.ignore()]);
            else
            {
                O.push([this.said.n ? 'Seguir charlando' : 'Charlar un rato', () => this.talk()], ['¿Qué se cuenta por aquí?', () => this.news()]); { const k = this.chapter(p); if(k >= 0) O.push([k ? 'Cuéntame más de tu vida' : 'Cuéntame algo de ti', () => this.story()]) } if(a && !this.said.ayuda) O.push([a.opcion, () => this.help(a)]); for(const q of this.encargos?.opciones(p) ?? []) O.unshift(q); if(this.world && Object.keys(this.world.vida.bolsa).some(id => GUSTA[id])) O.push(['Hacerle un regalo', () => this.gift()]); if(!this.said.piropo) O.push(['Echarle un piropo', () => this.compliments()])
                if(p.follow) O.push(['Despedirse del paseo', () => { this.say(p, despedida(p, c), 'saludar'); this.gente.release(p); this.close() }]); else O.push(['¿Damos un paseo?', () => this.walk()])
                if(p.libre && c.amistad >= 50 && !c.juntos && c.chispa >= 35) O.push(['Decirle que te gusta', () => this.love()]); O.push(['Adiós', () => { this.say(p, despedida(p, c), 'saludar2'); this.close(true, 900) }])
            }
        }
        this.options.replaceChildren(...O.map(([t, fn], i) => { const b = document.createElement('button'); b.innerHTML = '<kbd></kbd><span></span>'; b.firstChild.textContent = i + 1; b.lastChild.textContent = t; b.addEventListener('click', () => { if(this.person) fn() }); return b }))
    }
    hello() { const p = this.person; this.greeted = true; this.say(p, saludo(p, { ...this.context(p), vista: false, dias: 0 }), 'saludar'); this.change(p, 5); this.menu() }
    ignore() { const p = this.person; this.gente.say(p, ignorada(p), 2.6); this.change(p, this.met ? -2 : 0); this.close() }
    // una frase y, si pide respuesta, lo que puedes contestar
    tell(p, q, clip)
    {
        const t = typeof q === 'string' ? q : q.t; this.say(p, t, clip ?? (/…$|soñ|pens/.test(t) ? pick(['pensar', 'hablar2']) : /[!¡]/.test(t) ? pick(['hablar3', 'reir', 'hablar4']) : pick(['hablar', 'hablar2', 'hablar3', 'hablar4'])))
        if(q.r) this.menu([...q.r.map(([mine, reply, a]) => [`«${mine}»`, () => { this.say(p, reply, pick(a > 2 ? ['reir', 'asentir', 'hablar4'] : ['asentir', 'hablar', 'hombros'])); this.change(p, a); this.menu() }]), ['Cambiar de tema', () => this.menu()]]); else this.menu()
    }
    talk()
    {
        const p = this.person, c = this.context(p), m = this.note(p.id), n = this.said.n = (this.said.n ?? 0) + 1, yo = this.data.yo; this.change(p, n < 4 ? 3 : n < 7 ? 1 : 0)
        if(c.tormenta && Math.random() < 0.6) return this.tell(p, this.fresco(p.id, TIEMPO.ventisca))
        // una pregunta que nadie te ha hecho todavía, o algo que le han contado de ti
        const ask = PREGUNTAS.filter(q => yo[q.k] === undefined), heard = PREGUNTAS.filter(q => yo[q.k] !== undefined && m.q !== q.k && !(m.e ??= []).includes(q.k) && this.told.yo?.[q.k] !== p.id)
        if(ask.length && !this.said.ask && n > 1 && Math.random() < 0.45) { this.said.ask = true; const q = pick(ask); this.say(p, q.t, 'hablar2'); return this.menu(q.o.map((o, i) => [`«${o}»`, () => { yo[q.k] = i; (this.told.yo ??= {})[q.k] = p.id; this.dirty = true; this.say(p, q.r[i], pick(['reir', 'asentir'])); this.change(p, 4); this.menu() }])) }
        if(heard.length && Math.random() < 0.3) { const q = pick(heard), who = this.gente.people.find(o => o.id === this.told.yo?.[q.k]) ?? this.gente.people.find(o => o !== p && this.data.v[o.id]); if(who && who !== p) { m.e.push(q.k); return this.tell(p, q.eco[yo[q.k]].replace('{q}', who.nombre)) } }
        const tema = TEMA[p.oficio] ?? 'paseo', bags = [[3, this.unsaid(p.id, observaciones(p, c))], [4, this.unsaid(p.id, [...(FAENA[tema] ?? []), ...(OFICIOS[tema] ?? OFICIOS.paseo)])], [3, this.unsaid(p.id, VIDA)], [1, this.unsaid(p.id, TIEMPO[climaDe(c)])], [c.otro ? 2 : 0, c.otro ? this.unsaid(p.id, COTILLEO.map(f => f(c.otro))) : []], [c.amistad >= 45 ? 2 : 0, c.amistad >= 45 ? this.unsaid(p.id, INTIMO.map(f => f(p))) : []]].filter(([w, l]) => w && l.length)
        let k = Math.random() * bags.reduce((s, b) => s + b[0], 0); const bag = bags.find(b => (k -= b[0]) <= 0) ?? bags[0]; this.tell(p, this.fresco(p.id, bag ? bag[1] : [...VIDA, ...(FAENA[tema] ?? [])]))
    }
    news() { const p = this.person; this.said.news = (this.said.news ?? 0) + 1; this.tell(p, this.fresco(p.id, noticias(p, this.novedades(p)))); this.change(p, this.said.news < 3 ? 1 : 0) }
    // su historia, por partes: la siguiente llega cuando hay más confianza
    chapter(p) { const k = this.data.v[p.id]?.[5] ?? 0; return k < 3 && !this.said?.story && (this.data.v[p.id]?.[0] ?? 0) >= PARTES[k] ? k : -1 }
    story() { const p = this.person, k = this.chapter(p); if(k < 0) return this.menu(); const r = this.of(p); r[5] = k + 1; this.said.story = true; this.tell(p, historia(p)[k], pick(['hablar', 'hablar4', 'pensar'])); this.change(p, 5) }
    gift()
    {
        const p = this.person, v = this.world.vida, items = Object.keys(v.bolsa).filter(id => GUSTA[id]).sort((a, b) => COSA[b].precio - COSA[a].precio).slice(0, 7)
        this.text.textContent = `¿Qué le das a ${p.nombre}?`; this.menu([...items.map(id => [`${COSA[id].nombre} (llevas ${v.bolsa[id]})`, () => { if(!v.take(id)) return this.menu(); const k = GUSTA[id](p), again = this.fresh(p, 'regalo', 300), a = p.sexo === 'f' ? 'a' : 'o'; this.note(p.id).g = k > 1 ? id : null; this.say(p, again ? pick(['¿Otra cosa? Me vas a malacostumbrar.', 'De verdad, no hace falta tanto. Pero gracias.']) : pick(GRACIAS[k][p.voz]).replace('@', a), ['hombros', 'asentir', 'reir', 'celebrar'][k]); this.change(p, again ? 1 : [1, 4, 8, 14][k], k === 3 && p.libre && !again ? 4 : 0); this.menu() }]), ['Mejor no', () => { this.text.textContent = '…'; this.menu() }]])
    }
    compliments()
    {
        const p = this.person; this.said.piropo = this.flirts >= 2; const l = [...PIROPOS].sort(() => Math.random() - 0.5).slice(0, 3); if(!this.greeted) this.greeted = true
        this.menu([...l.map(q => [`«${q.t}»`, () => { const a = piropo(p, this.context(p), q); this.flirts++; this.say(p, a.texto, a.gesto); this.change(p, a.amistad, a.chispa); this.menu() }]), ['Mejor no', () => this.menu()]])
    }
    help(a) { const p = this.person; this.said.ayuda = true; const again = this.fresh(p, 'ayuda', 420); this.root.classList.add('haciendo'); this.options.replaceChildren(); this.text.textContent = 'Os ponéis a ello…'; p.body.play(a.clip, { fade: 0.4 }); const T = p.body.get(a.clip); setTimeout(() => { this.root.classList.remove('haciendo'); if(this.person !== p) return; if(/obrer|capataz/.test(p.oficio)) { this.gente.obra.total = Math.min(7, this.gente.obra.total + 0.03) } this.say(p, a.gracias, 'aplaudir'); this.change(p, again ? 2 : 9); this.menu() }, Math.min(5200, Math.max(3200, (T?.time ?? 3) * 1000 * 1.4))) }
    walk() { const p = this.person, c = this.context(p); if(this.gente.viajes?.busy(p)) { this.say(p, p.trip.kind === 'carro' ? 'Me encantaría, pero ¿y el caballo? No puedo dejar las riendas.' : 'Cuando lleguemos a mi parada, encantad' + (p.sexo === 'f' ? 'a' : 'o') + '. Ahora vamos en marcha.', 'negar'); return this.menu() } if(c.amistad < 25) { this.say(p, paseoNo(p, c), 'negar'); return this.menu() } this.say(p, paseoSi(p, c), 'asentir'); this.change(p, 3, c.chispa >= 30 ? 3 : 0); this.gente.invite(p); this.close(true, 1100) }
    love() { const p = this.person, r = this.of(p); if(r[1] >= 60) { r[4] = 1; this.say(p, citaSi(p), 'reir'); this.change(p, 8, 10); this.ui.toast(`${p.nombre} y tú: os gustáis`) } else { this.say(p, citaNo(p), 'hombros'); this.change(p, 0, 2) } this.menu() }
    close(tell = true, wait = 0)
    {
        const p = this.person; if(!p) return; const end = () => { if(this.person !== p) return; this.person = null; this.gente.talking = null; this.root.hidden = true; this.root.querySelector('.barra').style.visibility = ''; { const f = this.alCerrar; this.alCerrar = null; f?.() } this.root.classList.remove('haciendo'); if(!p.follow) { p.tool = p.phase === 'do' ? p.task?.tool ?? null : this.keptTool; p.greet = 60; if(p.phase === 'do') { p.until = Math.max(p.until, 3); if(p.task?.clip) p.body.play(p.task.clip, { fade: 0.5 }) } } this.save(); this.onClose?.() }
        if(wait) { this.options.replaceChildren(); setTimeout(end, wait) } else end()
    }

    // encuadre por encima del hombro, con la cara de quien habla en la mitad de arriba (abajo está el cuadro)
    frame(dt)
    {
        const p = this.person, w = this.shotW = Math.max(0, Math.min(1, (this.shotW ?? 0) + (p ? dt : -dt) * 1.9)); if(w <= 0) return; const cam = this.camera, k = w * w * (3 - 2 * w), pl = this.player.position, V = cam.position
        if(p)
        {
            const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, at = (s) => ({ x: pl.x - ux * 1.15 - uz * 0.85 * s, z: pl.z - uz * 1.15 + ux * 0.85 * s })
            if(!this.side) { const C = this.player.colliders, free = (s) => { let n = 0; for(let t = 0; t <= 1; t += 0.2) { const c = at(s), x = c.x + (p.x - c.x) * t * 0.7, z = c.z + (p.z - c.z) * t * 0.7; if(C.column(x, z, 0.12) < pl.y + 1.5) n++ } return n }; this.side = free(1) >= free(-1) ? 1 : -1 }
            const c = at(this.side), dist = Math.hypot(p.x - c.x, p.z - c.z), head = p.y + p.size * (p.sit ? 1.18 : 1.6); this.spot = { x: c.x, y: pl.y + 1.72, z: c.z, tx: p.x, ty: head - dist * Math.tan(cam.fov * Math.PI / 360) * Math.min(0.62, (this.root.offsetHeight + 20) / innerHeight), tz: p.z }
        }
        const s = this.spot, q = this.q0 ??= cam.quaternion.clone(); q.copy(cam.quaternion); V.set(V.x + (s.x - V.x) * k, V.y + (s.y - V.y) * k, V.z + (s.z - V.z) * k); const end = this.q1 ??= cam.quaternion.clone(); cam.lookAt(s.tx, s.ty, s.tz); end.copy(cam.quaternion); cam.quaternion.copy(q).slerp(end, k)
    }

    // ── bocadillos y nombres por encima de las cabezas
    update(dt)
    {
        const g = this.gente; if(!g.ready) return; if(this.dirty && (this.wait = (this.wait ?? 0) + dt) > 5) { this.wait = 0; this.save() }
        // alguien cerca, a lo suyo, habla solo
        if((this.hush = (this.hush ?? 5) - dt) < 0) { this.hush = 5 + Math.random() * 7; const l = this.person ? [] : g.people.filter(p => p.shown && p.awake && !p.inside && p.phase === 'do' && !p.task?.talk && !p.follow && p.d < 9 && MURMULLO[TEMA[p.oficio]] && !g.bubbles.some(b => b.p === p)); if(l.length) { const p = pick(l); g.say(p, this.fresco('solo.' + TEMA[p.oficio], MURMULLO[TEMA[p.oficio]]), 3) } }
        const V = this.v ??= this.camera.position.clone(), place = (el, p, up) => { V.set(p.x, p.y + p.size * ((p.sit ? 1.32 : 1.86) + up), p.z).project(this.camera); if(V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.1) { el.hidden = true; return } el.hidden = false; el.style.transform = `translate(${((V.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - V.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)` }
        g.bubbles = g.bubbles.filter(b => (b.left -= dt) > 0); this.pool.forEach((el, i) => { const b = g.bubbles[i]; if(!b || b.p.d > 14) { el.hidden = true; return } if(el.textContent !== b.text) el.textContent = b.text; place(el, b.p, 0.12) })
        const n = !this.person && g.near && !g.bubbles.some(b => b.p === g.near) ? g.near : null; if(!n) this.tag.hidden = true; else { const known = this.data.v[n.id]?.[2] > 0, t = n.figurante ? n.rotulo : (known ? n.nombre : oficio(n)) + (this.pide?.(n) ? ' · busca ayuda' : ''); if(this.tag.textContent !== t) this.tag.textContent = t; place(this.tag, n, 0.06) }
    }
}
