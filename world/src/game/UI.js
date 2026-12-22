import { ZONES } from '../config.js'
import { PRESETS } from './Quality.js'
import { profile, identity } from '../content.js'

const $ = (sel) => document.querySelector(sel)

// Interfaz HTML sobre el canvas: bienvenida, indicador de interacción, menú de zonas, paneles y calidad.
export class UI
{
    constructor({ quality, onEnter, onQuality, onTeleport, onReset, onPanelClose })
    {
        this.onEnter = onEnter
        this.onQuality = onQuality
        this.onTeleport = onTeleport
        this.onReset = onReset
        this.onPanelClose = onPanelClose
        this.overlay = null // 'menu' | 'panel' | null

        $('#welcome-name').textContent = profile.name
        $('#welcome-tag').textContent = profile.tagline
        $('#enter').addEventListener('click', () => this.onEnter())

        // selector de calidad (bienvenida y menú)
        const buildQuality = (root) =>
        {
            root.innerHTML = ''
            for(const q of Object.values(PRESETS))
            {
                const b = document.createElement('button')
                b.textContent = q.label
                b.dataset.q = q.id
                b.addEventListener('click', () => this.setQuality(q.id, true))
                root.appendChild(b)
            }
        }
        document.querySelectorAll('.quality').forEach(buildQuality)
        this.setQuality(quality.id, false)

        // botones del HUD
        $('#btn-menu').addEventListener('click', () => this.toggleMenu())
        $('#btn-home').addEventListener('click', () => this.onReset())
        $('#menu-close').addEventListener('click', () => this.closeMenu())
        $('#panel-close').addEventListener('click', () => this.closePanel())

        // lista de zonas
        const list = $('#zone-list')
        for(const zone of ZONES)
        {
            const li = document.createElement('li')
            li.innerHTML = `<div><strong>${zone.name}</strong><span>${zone.hint}</span></div>`
            const go = document.createElement('button')
            if(zone.built)
            {
                go.textContent = 'Ir'
                go.addEventListener('click', () => { this.closeMenu(); this.onTeleport(zone.id) })
            }
            else
            {
                go.textContent = 'Pronto'
                go.disabled = true
                li.classList.add('soon')
            }
            li.appendChild(go)
            list.appendChild(li)
        }
        $('#menu-home').addEventListener('click', () => { this.closeMenu(); this.onReset() })
    }

    setQuality(id, notify)
    {
        document.querySelectorAll('.quality button').forEach(b => b.classList.toggle('on', b.dataset.q === id))
        if(notify) this.onQuality(id)
    }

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
        btn.textContent = 'Entrar al mundo'
    }

    hideWelcome()
    {
        const w = $('#welcome')
        w.classList.add('leaving')
        setTimeout(() => { w.hidden = true }, 700)
        $('#hud').hidden = false
        if(matchMedia('(pointer: coarse)').matches) $('#touch-ui').hidden = false
    }

    showLoading(text)
    {
        const el = $('#loading')
        el.querySelector('span').textContent = text
        el.hidden = false
    }
    hideLoading() { $('#loading').hidden = true }

    showPrompt(text)
    {
        const el = $('#prompt')
        if(text)
        {
            el.querySelector('.label').textContent = text
            el.hidden = false
        }
        else el.hidden = true
        const btn = $('#touch-ui [data-action="interact"]')
        if(btn) btn.hidden = !text
    }

    get isOpen() { return this.overlay !== null }

    toggleMenu() { this.overlay === 'menu' ? this.closeMenu() : this.openMenu() }
    openMenu()
    {
        if(this.overlay === 'panel') return
        this.overlay = 'menu'
        $('#menu').hidden = false
        this.onOverlay?.(true)
    }
    closeMenu()
    {
        if(this.overlay !== 'menu') return
        this.overlay = null
        $('#menu').hidden = true
        this.onOverlay?.(false)
    }

    openZone(id)
    {
        if(id !== 'identidad') return
        const panel = $('#panel')
        $('#panel-title').textContent = identity.title
        const tabs = $('#panel-tabs'), body = $('#panel-body')
        tabs.innerHTML = ''; body.innerHTML = ''

        const show = (section) =>
        {
            tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.id === section.id))
            let html = `<h3>${section.title}</h3>`
            if(section.body) html += section.body.map(p => `<p>${p}</p>`).join('')
            if(section.list) html += `<ul class="bullets">${section.list.map(i => `<li>${i}</li>`).join('')}</ul>`
            if(section.chips) html += `<div class="chips">${section.chips.map(c => `<span>${c}</span>`).join('')}</div>`
            if(section.timeline) html += `<ol class="timeline">${section.timeline.map(t => `<li><b>${t.when}</b><span>${t.what}</span></li>`).join('')}</ol>`
            body.innerHTML = html
            body.scrollTop = 0
        }
        identity.sections.forEach((s, i) =>
        {
            const b = document.createElement('button')
            b.textContent = s.title; b.dataset.id = s.id
            b.addEventListener('click', () => show(s))
            tabs.appendChild(b)
        })
        show(identity.sections[0])

        this.overlay = 'panel'
        panel.hidden = false
        requestAnimationFrame(() => panel.classList.add('open'))
        this.onOverlay?.(true)
    }

    closePanel()
    {
        if(this.overlay !== 'panel') return
        const panel = $('#panel')
        panel.classList.remove('open')
        setTimeout(() => { panel.hidden = true }, 350)
        this.overlay = null
        this.onOverlay?.(false)
        this.onPanelClose?.()
    }

    // Esc: cierra lo que haya abierto
    escape()
    {
        if(this.overlay === 'panel') this.closePanel()
        else if(this.overlay === 'menu') this.closeMenu()
        else this.openMenu()
    }
}
