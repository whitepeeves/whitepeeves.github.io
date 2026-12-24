// La ventana del portfolio: se abre desde los cuadros de la casa de Santi y deja pasar de una sección a otra.
import { SANTI, SECCIONES } from './santi.js'

const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e }

export class Portfolio
{
    constructor({ ui })
    {
        this.ui = ui; this.root = document.getElementById('portfolio'); this.tabs = this.root.querySelector('nav'); this.body = this.root.querySelector('.cuerpo')
        this.root.querySelector('h2').textContent = SANTI.completo; this.root.querySelector('header small').textContent = SANTI.titular
        this.root.querySelector('header button').addEventListener('click', () => this.close())
        this.root.addEventListener('pointerdown', (e) => { if(e.target === this.root) this.close() })
        for(const s of SECCIONES) { const b = el('button', '', s.titulo); b.type = 'button'; b.dataset.id = s.id; b.addEventListener('click', () => this.show(s.id)); this.tabs.append(b) }
    }
    get isOpen() { return this.ui.overlay === 'portfolio' }
    open(id = 'sobre') { if(this.ui.overlay && !this.isOpen) return; this.ui.overlay = 'portfolio'; this.root.hidden = false; this.show(id); this.ui.onOverlay?.(true) }
    close() { if(!this.isOpen) return; this.ui.overlay = null; this.root.hidden = true; this.ui.onOverlay?.(false) }
    show(id)
    {
        const s = SECCIONES.find(q => q.id === id) ?? SECCIONES[0], B = this.body
        for(const b of this.tabs.children) b.classList.toggle('on', b.dataset.id === s.id)
        B.replaceChildren(); B.scrollTop = 0
        if(s.logo) { const i = el('img', 'logo'); i.src = import.meta.env.BASE_URL + 'tex/santi/seeyou.png'; i.alt = 'Logotipo de SeeYou'; B.append(i) }
        for(const p of s.parrafos ?? []) B.append(el('p', '', p))
        if(s.ingles) { const p = el('p', 'ingles', s.ingles); p.lang = 'en'; B.append(el('h3', '', 'In English'), p) }
        for(const [name, list] of s.grupos ?? []) { const box = el('div', 'fichas'); for(const t of list) box.append(el('span', '', t)); B.append(el('h3', '', name), box) }
        for(const [name, info, href] of s.enlaces ?? [])
        {
            const a = el('a'); a.href = href; if(!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener noreferrer' }
            const t = el('div'); t.append(el('b', '', name), el('span', '', info)); a.append(t, el('i', '', '↗')); B.append(a)
        }
    }
}
