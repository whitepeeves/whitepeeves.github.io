import { PRESETS } from './Quality.js'

const $ = (sel) => document.querySelector(sel)
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// Interfaz HTML sobre el canvas: bienvenida, contador, brújula, pausa, victoria y calidad.
export class UI
{
    constructor({ quality, onEnter, onQuality, onReset, onRestart })
    {
        this.onEnter = onEnter
        this.onQuality = onQuality
        this.overlay = null // 'menu' | 'win' | null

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
        $('#menu-restart').addEventListener('click', () => { this.closeMenu(); onRestart() })
        $('#menu-sound').addEventListener('click', () => this.onSound?.())
        for(const [id, label] of [['auto', 'Automático'], ['clear', 'Despejado'], ['snow', 'Nevada'], ['heavy', 'Intensa'], ['blizzard', 'Ventisca']])
        {
            const b = document.createElement('button'); b.textContent = label; b.dataset.w = id
            b.addEventListener('click', () => this.onWeather?.(id)); $('#weather').appendChild(b)
        }
        this.setWeather('auto')
        $('#win-again').addEventListener('click', () => { this.closeWin(); onRestart() })
        $('#win-walk').addEventListener('click', () => this.closeWin())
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

    setScore(count, total, seconds)
    {
        const text = `${count} / ${total}`
        if($('#score-count').textContent !== text) $('#score-count').textContent = text
        const t = clock(seconds)
        if($('#score-time').textContent !== t) $('#score-time').textContent = t
    }

    // angle: radianes respecto al frente de la cámara (positivo a la derecha)
    setCompass(angle, label)
    {
        $('#compass i').style.transform = `rotate(${angle}rad)`
        if($('#compass span').textContent !== label) $('#compass span').textContent = label
    }

    toast(text)
    {
        const el = $('#toast')
        el.textContent = text
        el.hidden = false
        clearTimeout(this.toastTimer)
        this.toastTimer = setTimeout(() => { el.hidden = true }, 2600)
    }

    showPrompt(text)
    {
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
    openWin(seconds, best, isRecord)
    {
        $('#win-time').textContent = clock(seconds)
        $('#win-best').textContent = isRecord ? '¡Nuevo récord!' : `Tu récord: ${clock(best)}`
        this.overlay = 'win'; $('#win').hidden = false; this.onOverlay?.(true)
    }
    closeWin() { if(this.overlay !== 'win') return; this.overlay = null; $('#win').hidden = true; this.onOverlay?.(false) }

    escape()
    {
        if(this.overlay === 'win') this.closeWin()
        else this.toggleMenu()
    }
}
