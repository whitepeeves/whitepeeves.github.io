// Lo que se ve de la vida: barras y dinero arriba a la izquierda, y las ventanas de mochila, tienda y capataz.
import { COSA, COMIDA, GENERO, PRECIO_ROPA, JORNAL, TURNO, COSTE_CAMPO, MAX_POR_SITIO, MAX_PEONES } from './Vida.js'
import { PRENDAS } from './ropero.js'

const BARS = [['salud', 'Salud', '#c0392b', false], ['comida', 'Comida', '#d68a2d', false], ['energia', 'Energía', '#5f8f3e', false], ['frio', 'Frío', '#4a86c5', true], ['calor', 'Calor', '#e0632c', true]]
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e }

export class Paneles
{
    constructor({ vida, ui, armario, peones })
    {
        Object.assign(this, { vida, ui, armario, peones }); this.view = null
        this.hud = document.getElementById('estado'); this.money = this.hud.querySelector('b'); this.bars = {}
        for(const [id, name, color, bad] of BARS) { const row = el('div', 'fila'), bar = el('span', 'barra'), fill = el('i'); fill.style.background = color; bar.append(fill); row.append(el('small', '', name), bar); this.hud.append(row); this.bars[id] = { row, fill, bad, last: -1 } }
        this.root = document.getElementById('ventana'); this.title = this.root.querySelector('h2'); this.sub = this.root.querySelector('header small'); this.body = this.root.querySelector('.cuerpo')
        this.root.querySelector('header button').addEventListener('click', () => this.close())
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
        const r = el('div', 'linea'), t = el('div'); t.append(el('b', '', name), el('span', '', info)); r.append(t)
        for(const [label, act, off] of buttons) { const b = el('button', '', label); b.type = 'button'; b.disabled = !!off; b.addEventListener('click', () => { const msg = act(); if(msg) this.ui.toast(msg); this.render() }); r.append(b) }
        this.body.append(r)
    }
    render()
    {
        if(!this.view) return
        const top = this.body.scrollTop; this.body.replaceChildren(); this.sub.textContent = `Tienes ${Math.floor(this.vida.dinero)} $`; this[this.view.kind](this.view); this.body.scrollTop = top
    }

    // ── mochila: comer, y cómo va el negocio
    mochila()
    {
        const v = this.vida; this.title.textContent = 'Mochila'
        const items = Object.entries(v.bolsa)
        if(!items.length) this.note('No llevas nada. Pica en una veta, cosecha en un campo o compra en una tienda.')
        for(const [id, n] of items) { const c = COSA[id]; this.row(`${c.nombre} × ${n}`, GENERO[id] ? `Se vende por ${c.precio} $` : 'Para ti', ...c.come !== undefined ? [[c.refresca ? 'Beber' : 'Comer', () => { v.eat(id) }]] : []) }
        this.head('Tu gente')
        const sites = [...new Set(v.peones)]
        if(!sites.length) this.note(`Nadie trabaja para ti todavía. Ve a una veta (⛏ en el mapa) o a un campo y pulsa F para contratar.`)
        for(const id of sites) { const s = this.peones.site(id); if(!s) continue; const [lo, hi] = this.peones.yields(s); this.row(`${s.nombre}: ${this.peones.at(id)}`, `Cada ${TURNO} h cada uno cobra ${JORNAL} $ y trae ${lo}–${hi} $${this.peones.camped(id) ? ' · con campamento' : ''}`, ['Despedir a uno', () => this.peones.fire(id)]) }
    }

    // ── tienda: vender lo sacado, comprar comida y ropa
    tienda({ shop })
    {
        const v = this.vida; this.title.textContent = shop.nombre
        this.head('Vender')
        const sale = Object.entries(v.bolsa).filter(([id]) => GENERO[id])
        if(!sale.length) this.note('Nada que vender. Trae piedra, oro, cosecha o pescado.')
        for(const [id, n] of sale) { const c = GENERO[id]; this.row(`${c.nombre} × ${n}`, `${c.precio} $ cada uno`, ['Vender', () => { v.sell(id) }]) }
        if(sale.some(([id]) => !GENERO[id].come)) this.row('Todo lo que no se come', '', ['Vender todo', () => `Has ganado ${v.sellAll()} $`])
        this.head('Comida')
        for(const [id, c] of Object.entries(COMIDA)) this.row(c.nombre, `${c.precio} $ · llevas ${v.bolsa[id] ?? 0}`, ['Comprar', () => { v.buy(id) }, v.dinero < c.precio])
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
