import * as THREE from 'three/webgpu'
import { BAULES, DE_SERIE, PRENDAS, PUESTO, SITIOS, prenda } from './ropero.js'

// El armario: probarse la ropa delante de la cámara y guardar lo que se lleva y lo que se ha encontrado.
const KEY = 'mundo3d.ropa', $ = (s) => document.querySelector(s)
// encuadre de cada parte: altura a la que se mira, distancia y giro respecto al frente
const VISTAS = { cabeza: [1.62, 1.75, 0.35], torso: [1.25, 2.5, 0.3], cuerpo: [0.98, 4.1, 0.35], cadera: [1.05, 2.1, 0.3], piernas: [0.62, 3, 0.4], pies: [0.22, 2.1, 0.7], espalda: [1.2, 2.9, 2.6] }
const FOV = 40

export class Armario
{
    constructor({ ropa, player, cameraRig, ui, canvas })
    {
        Object.assign(this, { ropa, player, rig: cameraRig, ui, canvas })
        this.tengo = new Set(DE_SERIE); this.puesto = structuredClone(PUESTO); this.nuevas = new Set(); this.sitio = 'cabeza'
        this.root = $('#armario'); this.yaw = 0; this.pitch = 0.06; this.zoom = 1; this.shift = 0
        try { this.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch(e) { /* sin almacenamiento */ }
        $('#btn-ropa').addEventListener('click', () => this.toggle()); $('#armario-cerrar').addEventListener('click', () => this.close()); $('#menu-ropa').addEventListener('click', () => { ui.closeMenu(); this.open() })
        $('#armario-azar').addEventListener('click', () => this.random())
        const tabs = $('#armario-sitios')
        for(const s of SITIOS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.nombre; b.dataset.s = s.id; b.addEventListener('click', () => this.show(s.id)); tabs.append(b) }
        // arrastrar para girar al personaje, rueda para acercarse
        let from = null
        canvas.addEventListener('pointerdown', e => { if(this.isOpen) { from = e; canvas.setPointerCapture?.(e.pointerId) } })
        canvas.addEventListener('pointermove', e => { if(!from || !this.isOpen || e.pointerId !== from.pointerId) return; this.yaw -= (e.clientX - from.clientX) * 0.009; this.pitch = THREE.MathUtils.clamp(this.pitch + (e.clientY - from.clientY) * 0.005, -0.12, 0.7); from = e })
        for(const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => { from = null })
        canvas.addEventListener('wheel', e => { if(!this.isOpen) return; e.preventDefault(); this.zoom = THREE.MathUtils.clamp(this.zoom + Math.sign(e.deltaY) * 0.1, 0.6, 1.6) }, { passive: false })
        addEventListener('keydown', e => { if(e.code === 'KeyB' && !e.repeat && this.isOpen && !/INPUT/.test(e.target.tagName)) { e.stopImmediatePropagation(); this.close() } }, true)
    }

    get isOpen() { return this.ui.overlay === 'ropa' }

    // ── lo guardado
    data() { return { puesto: this.puesto, tengo: BAULES.filter(b => this.tengo.has(b.da)).map(b => b.da) } }
    restore(d)
    {
        if(!d || typeof d !== 'object') return
        for(const id of d.tengo ?? []) if(prenda(id)) this.tengo.add(id)
        for(const s of SITIOS) { const v = d.puesto?.[s.id]; if(v === null && s.libre) this.puesto[s.id] = null; else if(Array.isArray(v) && this.tengo.has(v[0]) && prenda(v[0])?.sitio === s.id) this.puesto[s.id] = [v[0], Math.min(prenda(v[0]).telas.length - 1, Math.max(0, v[1] | 0))] }
        this.ropa.wear(this.puesto); this.onRestore?.(); if(this.isOpen) this.draw()
    }
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data())) } catch(e) { /* sin almacenamiento */ } }

    // una prenda nueva, salida de un baúl
    find(id)
    {
        this.tengo.add(id); this.nuevas.add(id); this.save(); const p = prenda(id), card = $('#hallazgo')
        card.querySelector('b').textContent = p.nombre; card.querySelector('p').textContent = p.texto; icon(card.querySelector('i'), id)
        const left = BAULES.filter(b => !this.tengo.has(b.da)).length; card.querySelector('small').textContent = left ? `Quedan ${left} baúles por encontrar` : '¡Has encontrado todos los baúles!'
        card.hidden = false; clearTimeout(this.timer); this.timer = setTimeout(() => { card.hidden = true }, 6500); this.sitio = p.sitio; $('#btn-ropa').classList.add('nueva')
    }

    // ── abrir y cerrar
    toggle() { if(this.isOpen) this.close(); else this.open() }
    open()
    {
        const p = this.player; if(this.ui.overlay) return
        if(p.busy || p.seat || !p.grounded) { this.ui.toast(p.seat ? 'Levántate para cambiarte de ropa' : 'Para un momento para cambiarte'); return }
        this.ui.overlay = 'ropa'; this.root.hidden = false; $('#hallazgo').hidden = true; $('#btn-ropa').classList.remove('nueva'); document.body.classList.add('probador'); this.ui.onOverlay?.(true)
        this.zoom = 1; this.pitch = 0.06; this.show(this.sitio); this.turn = this.yaw; this.frame ??= { position: new THREE.Vector3(), lookAt: new THREE.Vector3(0, 1, 0), fov: FOV, pace: 6 }; this.high = VISTAS.cuerpo[0]; this.far = VISTAS.cuerpo[1]
        this.root.querySelector('.on')?.focus({ preventScroll: true })
    }
    close()
    {
        if(!this.isOpen) return
        this.ui.overlay = null; this.root.hidden = true; document.body.classList.remove('probador'); this.rig.focus = null; this.rig.yaw = this.player.heading + Math.PI; this.nuevas.clear(); this.ui.onOverlay?.(false); this.save(); this.onChange?.()
    }

    show(id)
    {
        this.sitio = id; this.view = VISTAS[SITIOS.find(s => s.id === id).vista]
        // se gira por el lado corto hasta ese encuadre
        const want = this.view[2]; this.yaw = want + Math.round((this.yaw - want) / (Math.PI * 2)) * Math.PI * 2; this.draw()
    }

    put(id, tela = 0) { const s = prenda(id)?.sitio ?? this.sitio; this.puesto[s] = id ? [id, tela] : null; this.ropa.wear(this.puesto); this.player.sound?.('dress'); this.save(); this.draw() }

    random()
    {
        const any = (l) => l[Math.random() * l.length | 0]
        for(const s of SITIOS) { if(s.id === 'mochila') continue; const own = PRENDAS.filter(p => p.sitio === s.id && this.tengo.has(p.id)); const skip = { abrigo: 0.55, zahones: 0.7, manos: 0.6, cuello: 0.4, cabeza: 0.2, chaleco: 0.25, cinto: 0.2 }[s.id] ?? 0; if(!own.length) continue; if(s.libre && Math.random() < skip) { this.puesto[s.id] = null; continue } const p = any(own); this.puesto[s.id] = [p.id, Math.random() * p.telas.length | 0] }
        this.ropa.wear(this.puesto); this.player.sound?.('dress'); this.save(); this.draw()
    }

    draw()
    {
        const site = SITIOS.find(s => s.id === this.sitio), now = this.puesto[this.sitio], list = $('#armario-prendas'), all = PRENDAS.filter(p => p.sitio === this.sitio), keep = document.activeElement?.dataset?.k
        document.querySelectorAll('#armario-sitios button').forEach(b => { b.classList.toggle('on', b.dataset.s === this.sitio); b.setAttribute('aria-pressed', b.dataset.s === this.sitio); b.classList.toggle('nueva', [...this.nuevas].some(id => prenda(id).sitio === b.dataset.s)) })
        $('#armario-sitios .on')?.scrollIntoView({ block: 'nearest', inline: 'center' })
        list.replaceChildren()
        const card = (id, title, note, on, act, locked = false) =>
        {
            const b = document.createElement('button'), i = document.createElement('i'), d = document.createElement('div'), t = document.createElement('b'), n = document.createElement('span')
            b.type = 'button'; b.dataset.k = id ?? 'nada'; b.className = 'prenda' + (on ? ' on' : '') + (locked ? ' falta' : '') + (this.nuevas.has(id) ? ' nueva' : ''); t.textContent = title; n.textContent = note; icon(i, id); d.append(t, n); b.append(i, d); b.setAttribute('aria-pressed', on)
            if(locked) b.disabled = true; else b.addEventListener('click', act); list.append(b)
        }
        for(const p of all) if(this.tengo.has(p.id)) card(p.id, p.nombre, p.texto, now?.[0] === p.id, () => { if(now?.[0] === p.id) { if(site.libre) this.put(null) } else this.put(p.id) })
        for(const p of all) if(!this.tengo.has(p.id)) card(p.id, 'Por encontrar', BAULES.find(b => b.da === p.id)?.pista ?? '', false, null, true)
        if(site.libre) card(null, 'Nada', { cabeza: 'A pelo.', manos: 'Manos al aire.', mochila: 'Ligero de equipaje.' }[site.id] ?? 'Sin nada en esta parte.', !now, () => this.put(null))
        const telas = $('#armario-telas'), p = now && prenda(now[0]); telas.replaceChildren(); $('#armario-tela').hidden = !p; if(p) $('#armario-tela b').textContent = p.telas[now[1]].nombre
        p?.telas.forEach((t, k) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = 'tela' + k; b.title = t.nombre; b.setAttribute('aria-label', t.nombre); b.classList.toggle('on', k === now[1]); const [[a, kind, c = a], [d]] = t.tonos; b.style.background = swatch(kind, a, c, d); b.addEventListener('click', () => this.put(p.id, k)); telas.append(b) })
        const coat = this.puesto.abrigo?.[0]; $('#armario-aviso').textContent = coat === 'poncho' && this.sitio === 'mochila' ? 'Con el poncho puesto no se ve la mochila.' : coat && coat !== 'poncho' && this.sitio === 'cinto' ? 'El abrigo tapa el cinto.' : this.sitio === 'cinto' && this.puesto.cinto?.[0] === 'cinturon' && /^chaleco/.test(this.puesto.chaleco?.[0]) ? 'El chaleco tapa el cinturón.' : coat && coat !== 'poncho' && this.puesto.chaleco?.[0] === 'tirantes' && this.sitio === 'chaleco' ? 'El abrigo tapa los tirantes.' : ''
        $('#armario-cuenta').textContent = `${this.tengo.size} de ${PRENDAS.length} prendas`
        if(keep) this.root.querySelector(`[data-k="${keep}"]`)?.focus({ preventScroll: true })
    }

    // la cámara delante del personaje, y él a un lado para dejar sitio al panel
    update(dt, camera)
    {
        const wide = innerWidth > 760, panel = this.root.firstElementChild, want = this.isOpen ? 1 : 0
        this.shift += (want - this.shift) * Math.min(1, dt * 6); if(Math.abs(want - this.shift) < 0.002) this.shift = want
        if(this.shift > 0) { const px = wide ? (panel.offsetWidth || this.px || 420) / 2 : 0, py = wide ? 0 : (panel.offsetHeight || this.py || 300) / 2; if(panel.offsetWidth) { this.px = panel.offsetWidth; this.py = panel.offsetHeight } camera.setViewOffset(innerWidth, innerHeight, px * this.shift, py * this.shift, innerWidth, innerHeight); this.moved = true }
        else if(this.moved) { camera.clearViewOffset(); this.moved = false }
        if(!this.isOpen) return
        const k = Math.min(1, dt * 5), f = this.frame, p = this.player.position; this.turn += (this.yaw - this.turn) * Math.min(1, dt * 8); this.high += (this.view[0] - this.high) * k; this.far += (this.view[1] * this.zoom * (wide ? 1 : 1.25) - this.far) * k
        const a = this.player.heading + this.turn, c = Math.cos(this.pitch)
        f.lookAt.set(p.x, p.y + this.high, p.z); f.position.set(p.x + Math.sin(a) * c * this.far, f.lookAt.y + Math.sin(this.pitch) * this.far, p.z + Math.cos(a) * c * this.far)
        if(this.rig.room) this.rig.confine(f.lookAt, f.position); else this.rig.avoid(f.lookAt, f.position, (x, z) => this.player.groundAt(x, z), p.y)
        f.position.y = Math.max(f.position.y, this.player.terrain(f.position.x, f.position.z) + 0.25); this.rig.focus = f
    }
}

// miniaturas: una tira con todas las prendas (blender/iconos_ropa.py), en el orden del ropero
function icon(el, id) { const k = PRENDAS.findIndex(p => p.id === id); el.className = 'icono'; el.style.backgroundPosition = k < 0 ? '' : `${(k % 6) / 5 * 100}% ${Math.floor(k / 6) / 4 * 100}%`; el.style.backgroundImage = k < 0 ? 'none' : `url(${import.meta.env.BASE_URL}tex/ropa_iconos.webp)` }
// muestra de tela para los botones de color
function swatch(kind, a, b, second)
{
    const over = { 1: `repeating-linear-gradient(90deg, ${b} 0 2px, transparent 2px 8px)`, 2: `repeating-linear-gradient(90deg, ${b} 0 1px, transparent 1px 8px)`, 3: `repeating-linear-gradient(90deg, ${b}99 0 7px, transparent 7px 16px), repeating-linear-gradient(0deg, ${b}99 0 7px, transparent 7px 16px)`, 4: `repeating-linear-gradient(45deg, ${b} 0 2px, transparent 2px 5px)`, 5: `radial-gradient(${b} 22%, transparent 26%) 0 0 / 9px 9px`, 6: `repeating-linear-gradient(90deg, ${b} 0 1.5px, transparent 1.5px 4px)`, 7: `repeating-linear-gradient(45deg, ${b} 0 1px, transparent 1px 4px)`, 12: `repeating-linear-gradient(60deg, ${b}66 0 1px, transparent 1px 3px)`, 13: `radial-gradient(${b} 14%, transparent 18%) 0 0 / 5px 5px`, 15: `repeating-linear-gradient(0deg, ${b} 0 1.5px, transparent 1.5px 4px)`, 18: `repeating-linear-gradient(0deg, ${b} 0 4px, transparent 4px 9px)`, 17: `repeating-linear-gradient(0deg, ${b} 0 3px, transparent 3px 11px)` }[kind]
    return kind === 7 || kind === 10 ? `linear-gradient(0deg, transparent 0 24%, ${second} 24% 40%, transparent 40%), ${over ? over + ', ' : ''}${a}` : over ? `${over}, ${a}` : a
}
