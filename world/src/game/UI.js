import { PRESETS } from './Quality.js'

const $ = (sel) => document.querySelector(sel)

// Interfaz HTML sobre el canvas: bienvenida, avisos, pausa y calidad.
export class UI
{
    constructor({ quality, onEnter, onQuality, onReset })
    {
        this.onEnter = onEnter
        this.onQuality = onQuality
        this.overlay = null // 'menu' | null

        $('#enter').addEventListener('click', () => this.onEnter())
        document.querySelectorAll('.quality').forEach(root =>
        {
            for(const q of Object.values(PRESETS))
            {
                const b = document.createElement('button')
                b.textContent = q.label
                b.dataset.q = q.id
                b.addEventListener('click', () => this.onQuality(q.id))
                root.appendChild(b)
            }
        })
        this.setQuality(quality.id)

        $('#btn-menu').addEventListener('click', () => this.toggleMenu())
        $('#btn-home').addEventListener('click', () => onReset())
        $('#menu-close').addEventListener('click', () => this.closeMenu())
        $('#menu-home').addEventListener('click', () => { this.closeMenu(); onReset() })
        $('#menu-sound').addEventListener('click', () => this.onSound?.())
        for(const [id, label] of [['auto', 'Automático'], ['clear', 'Despejado'], ['snow', 'Nevada'], ['heavy', 'Intensa'], ['blizzard', 'Ventisca']])
        {
            const b = document.createElement('button'); b.textContent = label; b.dataset.w = id
            b.addEventListener('click', () => this.onWeather?.(id)); $('#weather').appendChild(b)
        }
        this.setWeather('auto')
    }

    setQuality(id) { document.querySelectorAll('.quality button').forEach(b => b.classList.toggle('on', b.dataset.q === id)) }

    setWeather(id) { document.querySelectorAll('#weather button').forEach(b => b.classList.toggle('on', b.dataset.w === id)) }

    setSound(on) { $('#menu-sound').textContent = on ? '♪ Sonido: sí' : '♪ Sonido: no' }

    setProgress(value, label)
    {
        $('#progress-bar').style.width = `${Math.round(value * 100)}%`
        if(label) $('#progress-label').textContent = label
    }

    setReady()
    {
        $('#progress').classList.add('done')
        const btn = $('#enter')
        btn.disabled = false
        btn.textContent = 'Jugar'
    }

    setWaiting(label) { const btn = $('#enter'); btn.disabled = true; btn.textContent = label }

    hideWelcome()
    {
        const w = $('#welcome')
        w.classList.add('leaving')
        setTimeout(() => { w.hidden = true }, 700)
        $('#hud').hidden = false
        if(matchMedia('(pointer: coarse)').matches) $('#touch-ui').hidden = false
    }

    toast(text)
    {
        const el = $('#toast')
        el.textContent = text
        el.hidden = false
        clearTimeout(this.toastTimer)
        this.toastTimer = setTimeout(() => { el.hidden = true }, 2600)
    }

    // tablero de llegadas
    board(list)
    {
        const el = $('#llegadas'), text = list ? list.map(q => `<div><b>${q.line}</b><span>${q.wait < 3 ? 'en el andén' : `${Math.floor(q.wait / 60)}:${String(Math.floor(q.wait % 60)).padStart(2, '0')}`}</span></div>`).join('') : ''
        el.hidden = !list; if(text !== this.boardText) { this.boardText = text; el.innerHTML = list ? `<i>${list[0].name}</i>${text}` : '' }
    }

    showPrompt(text, other = null)
    {
        const second = $('#prompt-otro'), nap = $('#touch-ui [data-action="sleep"]'); second.hidden = !other; if(other) second.querySelector('.label').textContent = other; if(nap) nap.hidden = !other
        const el = $('#prompt')
        if(text) el.querySelector('.label').textContent = text
        el.hidden = !text
        const btn = $('#touch-ui [data-action="interact"]')
        if(btn) btn.hidden = !text
    }

    get isOpen() { return this.overlay !== null }

    toggleMenu() { if(this.overlay === 'menu') this.closeMenu(); else if(!this.overlay) this.openMenu() }
    openMenu() { this.overlay = 'menu'; $('#menu').hidden = false; this.onOverlay?.(true) }
    closeMenu() { if(this.overlay !== 'menu') return; this.overlay = null; $('#menu').hidden = true; this.onOverlay?.(false) }
    escape() { if(this.overlay === 'charla') this.onHush?.(); else if(this.overlay === 'ropa') this.onCloset?.(); else this.toggleMenu() }
    openTalk() { if(this.overlay) return false; this.overlay = 'charla'; this.onOverlay?.(true); return true }
    closeTalk() { if(this.overlay !== 'charla') return; this.overlay = null; this.onOverlay?.(false) }
}
