// Lo que se ve de la vida: barras y dinero arriba a la izquierda, y las ventanas de mochila, tienda y capataz.
import { COSA, COMIDA, UTIL, APEROS, GENERO, ICONOS, AGUANTE, PRECIO_ROPA, JORNAL, TURNO, COSTE_CAMPO, MAX_POR_SITIO, MAX_PEONES } from './Vida.js'
import { PRENDAS } from './ropero.js'

const BARS = [['salud', 'Salud', '#c0392b', false], ['comida', 'Comida', '#d68a2d', false], ['energia', 'Energía', '#5f8f3e', false], ['frio', 'Frío', '#4a86c5', true], ['calor', 'Calor', '#e0632c', true]]
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e }

// el dibujo de cada cosa, sacado de su modelo
export function icono(id, size = '') { const k = ICONOS.indexOf(id), i = el('i', 'cosa ' + size); if(k >= 0) { i.style.backgroundImage = `url(${import.meta.env.BASE_URL}tex/vida_iconos.webp)`; i.style.backgroundPosition = `${(k % 6) / 5 * 100}% ${Math.floor(k / 6) / 3 * 100}%` } return i }
const CLASES = [['todo', 'Todo'], ['mineral', 'Mineral'], ['campo', 'Cosecha'], ['comida', 'Comida'], ['util', 'Útiles']]

export class Paneles
{
    constructor({ vida, ui, armario, peones })
    {
        Object.assign(this, { vida, ui, armario, peones }); this.view = null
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
        this.body.append(r)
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

    // ── mochila: el inventario, los aperos y la gente que trabaja para ti
    mochila()
    {
        const v = this.vida; this.title.textContent = 'Mochila'
        this.tabs([['cosas', 'Inventario'], ['aperos', 'Aperos'], ['gente', 'Tu gente'], ['minas', 'Minas']], this.page, p => { this.page = p }); this[this.page](v)
    }
    cosas(v)
    {
        const kilos = v.peso, w = el('div', 'carga'), bar = el('span'), fill = el('i'); fill.style.width = Math.min(100, kilos / AGUANTE * 100) + '%'; w.classList.toggle('llena', kilos > AGUANTE * 0.85); bar.append(fill); w.append(el('small', '', 'Peso'), bar, el('small', '', `${kilos.toFixed(1).replace('.', ',')} / ${AGUANTE} kg`)); this.body.append(w)
        this.tabs(CLASES, this.tab, t => { this.tab = t })
        const items = ICONOS.filter(id => v.bolsa[id] && (this.tab === 'todo' || COSA[id].clase === this.tab)), grid = el('div', 'rejilla'); if(!items.includes(this.pick)) this.pick = items[0] ?? null
        for(let k = 0; k < Math.max(10, Math.ceil(items.length / 5) * 5); k++)
        {
            const id = items[k], b = el('button', 'hueco' + (id ? '' : ' vacio') + (id && id === this.pick ? ' on' : '')); b.type = 'button'; if(!id) b.disabled = true; else { b.title = COSA[id].nombre; b.append(icono(id), el('b', '', String(v.bolsa[id]))); b.addEventListener('click', () => { this.pick = id; this.render() }) } grid.append(b)
        }
        this.body.append(grid); if(!this.pick) return this.note(this.tab === 'todo' ? 'No llevas nada. Pica en una mina, cosecha en un campo o compra en una tienda.' : 'Nada de esto por ahora.')
        const id = this.pick, c = COSA[id], card = el('div', 'ficha'), t = el('div'); t.append(el('b', '', `${c.nombre} × ${v.bolsa[id]}`), el('p', '', c.texto)); const facts = el('span', 'datos', [GENERO[id] ? `Vale ${c.precio} $` : null, `${String(c.peso).replace('.', ',')} kg`, c.come ? `Comida +${c.come}` : null, c.refresca ? 'Quita el calor' : null, c.calienta ? 'Quita el frío' : null].filter(Boolean).join(' · ')); t.append(facts); card.append(icono(id, 'grande'), t)
        const act = el('div', 'botones'), add = (label, run) => { const b = el('button', '', label); b.type = 'button'; b.addEventListener('click', () => { const m = run(); if(m) this.ui.toast(m); this.render() }); act.append(b) }
        if(c.come !== undefined) add(c.refresca ? 'Beber' : 'Comer', () => { this.close(); v.eat(id) }); if(id === 'farol') add('Colocar', () => { this.close(); return this.onPlant?.() }); add('Tirar uno', () => { v.take(id) }); if(v.bolsa[id] > 1) add('Tirar todo', () => { v.take(id, v.bolsa[id]) }); card.append(act); this.body.append(card)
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
        for(const id of sites) { const s = this.peones.site(id); if(!s) continue; const [lo, hi] = this.peones.yields(s); this.row(`${s.nombre}: ${this.peones.at(id)}`, `Cada ${TURNO} h cada uno cobra ${JORNAL} $ y trae ${lo}–${hi} $${this.peones.camped(id) ? ' · con campamento' : ''}`, ['Despedir a uno', () => this.peones.fire(id)]) }
    }
    minas(v)
    {
        this.note('Cada golpe de pico se lleva un trozo de roca. Sigue el cuarzo blanco: ahí está el oro. Con G dejas un farol en el suelo.')
        for(const s of this.peones.trabajos.sites.filter(q => q.tipo === 'mina')) { const n = (v.minas[s.id]?.length ?? 0) / 4; this.row(s.nombre, n ? `Has excavado ${(n * 0.12).toFixed(1).replace('.', ',')} m³ · ${(v.faroles[s.id] ?? []).length} faroles puestos` : 'Sin tocar todavía') }
    }

    // ── tienda: vender lo sacado, comprar comida y ropa
    tienda({ shop })
    {
        const v = this.vida; this.title.textContent = shop.nombre
        this.head('Vender')
        const sale = Object.entries(v.bolsa).filter(([id]) => GENERO[id])
        if(!sale.length) this.note('Nada que vender. Trae piedra, oro, cosecha o pescado.')
        for(const [id, n] of sale) { const c = GENERO[id]; this.row(`${c.nombre} × ${n}`, `${c.precio} $ cada uno`, id, ['Vender', () => { v.sell(id) }]) }
        if(sale.some(([id]) => !GENERO[id].come)) this.row('Todo lo que no se come', '', ['Vender todo', () => `Has ganado ${v.sellAll()} $`])
        this.head('Comida y útiles')
        for(const [id, c] of Object.entries({ ...COMIDA, ...UTIL })) this.row(c.nombre, `${c.precio} $ · llevas ${v.bolsa[id] ?? 0}`, id, ['Comprar', () => v.buy(id) ? null : 'No te cabe en la mochila', v.dinero < c.precio])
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
        this.note(`Cada peón cobra ${JORNAL} $ por turno de ${TURNO} h y trae ${lo}–${hi} $ de género. Te quedas la diferencia; no pagas nada por adelantado.`)
        this.row(`Peones aquí: ${n} de ${MAX_POR_SITIO}`, `En total: ${v.peones.length} de ${MAX_PEONES}`, ['Contratar', () => P.hire(site) ?? 'Contratado. Ya se pone a trabajar', n >= MAX_POR_SITIO || v.peones.length >= MAX_PEONES], ['Despedir', () => P.fire(site.id), !n])
        if(camp === undefined) this.row('Asentamiento junto al tajo', `${COSTE_CAMPO} $ de materiales · lo levantan ellos · duermen aquí y rinden más`, ['Encargar', () => P.build(site) ?? 'Se ponen a levantarlo', !n || v.dinero < COSTE_CAMPO])
        else this.row('Asentamiento', camp >= 1 ? 'Terminado. Junto al fuego (tecla F) descansas y entras en calor' : `Levantándose: ${Math.round(camp * 100)} %`)
    }
}
