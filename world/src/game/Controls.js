// Entrada: teclado (WASD y flechas), ratón (arrastrar o bloqueo de puntero) y táctil (joystick + arrastre).
export class Controls
{
    constructor({ canvas, cameraRig, onInteract, onMenu, onReset, onEscape, onTime, onSound, onMap, onWeather, onCloset, onSleep, onBag, onEat, onLantern, onWhistle, onAim, onFire })
    {
        this.canvas = canvas
        this.cameraRig = cameraRig
        this.enabled = false
        this.keys = new Set()
        this.jumpPressed = false
        this.touch = { active: false, moveId: null, lookId: null, origin: { x: 0, y: 0 }, vector: { x: 0, y: 0 }, run: false }
        this.isTouch = matchMedia('(pointer: coarse)').matches
        this.dragging = false

        const keyMap = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' }
        this.keyMap = keyMap

        addEventListener('keydown', (e) =>
        {
            if(e.repeat) return
            if(e.code === 'Escape') { onEscape?.(); return }
            if(!this.enabled) return
            if(keyMap[e.code]) { this.keys.add(keyMap[e.code]); e.preventDefault() }
            else if(e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.add('run')
            else if(e.code === 'Space') { this.jumpPressed = true; this.keys.add('jump'); e.preventDefault() }
            else if(e.code === 'KeyE' || e.code === 'Enter') onInteract?.()
            else if(e.code === 'KeyM') onMap?.()
            else if(e.code === 'KeyI' || e.code === 'Tab') { onBag?.(); e.preventDefault() }
            else if(e.code === 'KeyV' || e.code === 'KeyC') cameraRig.toggle()
            else if(e.code === 'KeyR') onCloset?.()
            else if(e.code === 'KeyQ') onEat?.()
            else if(e.code === 'KeyG') onLantern?.()
            else if(e.code === 'KeyF') onSleep?.()
            else if(e.code === 'KeyX') onWhistle?.()
            else if(e.code === 'KeyN') onSound?.()
            else if(e.code === 'KeyT') onTime?.()
            else if(e.code === 'KeyH') onWeather?.()
        })
        addEventListener('keyup', (e) =>
        {
            if(keyMap[e.code]) this.keys.delete(keyMap[e.code])
            else if(e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.delete('run')
            else if(e.code === 'Space') this.keys.delete('jump')
        })
        addEventListener('blur', () => this.keys.clear())

        // Ratón: bloqueo de puntero al hacer clic; si no se puede, arrastrar
        canvas.addEventListener('pointerdown', (e) =>
        {
            if(!this.enabled || e.pointerType === 'touch') return
            if(e.button === 2) { this.dragging = true; onAim?.(true); return } if(e.button === 0 && onFire?.()) return
            this.dragging = true
            try { canvas.setPointerCapture?.(e.pointerId) } catch { /* el puntero ya se soltó */ }
            // sin la aceleración del sistema el giro es más fiel; donde no se puede, como siempre
            if(!this.isTouch && document.pointerLockElement !== canvas) { const plain = () => { try { canvas.requestPointerLock?.()?.catch?.(() => {}) } catch { /* sin bloqueo */ } }; try { const q = canvas.requestPointerLock?.({ unadjustedMovement: true }); q?.catch?.(e => { if(e.name === 'NotSupportedError') plain() }) } catch { plain() } }
        })
        addEventListener('pointerup', (e) => { if(e.pointerType !== 'touch') { if(e.button === 2) onAim?.(false); this.dragging = false } })
        addEventListener('contextmenu', (e) => { if(this.enabled) e.preventDefault() })
        addEventListener('pointermove', (e) =>
        {
            if(!this.enabled || e.pointerType === 'touch') return
            const locked = document.pointerLockElement === canvas
            if(!locked && !this.dragging) return
            // Chrome a veces cuela un salto suelto de cientos de píxeles: no es la mano
            const size = Math.hypot(e.movementX, e.movementY), usual = this.usual ?? 12; if(size > 140 && size > usual * 7 + 60 && !this.odd) { this.odd = true; return } this.odd = false; this.usual = usual * 0.85 + size * 0.15
            cameraRig.rotate(e.movementX * 0.0026, e.movementY * 0.0026)
        })
        canvas.addEventListener('wheel', (e) =>
        {
            if(!this.enabled) return
            e.preventDefault()
            cameraRig.zoom(Math.sign(e.deltaY) * 0.7)
        }, { passive: false })

        this.setupTouch(onInteract, onSleep, onMap, onBag, onWhistle); { const b = document.querySelector('#touch-ui [data-action="rifle"]'); let on = false; b?.addEventListener('click', () => { if(!on) { on = onAim?.(true) !== false; b.textContent = on ? 'Disparar' : 'Apuntar'; clearTimeout(b.t); b.t = setTimeout(() => { on = false; onAim?.(false); b.textContent = 'Apuntar' }, 6000) } else onFire?.() }) }
    }

    releasePointer()
    {
        this.dragging = false
        if(document.pointerLockElement) document.exitPointerLock?.()
    }

    setupTouch(onInteract, onSleep, onMap, onBag, onWhistle)
    {
        const root = document.getElementById('touch-ui')
        if(!root) return
        const stick = root.querySelector('.stick')
        const knob = root.querySelector('.knob')
        const radius = 54

        const canvas = this.canvas
        const t = this.touch
        let lastLook = null

        const startMove = (e) =>
        {
            if(t.moveId !== null) return
            t.moveId = e.pointerId
            const rect = stick.getBoundingClientRect()
            t.origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
            stick.setPointerCapture(e.pointerId)
            moveMove(e)
        }
        const moveMove = (e) =>
        {
            if(e.pointerId !== t.moveId) return
            let dx = e.clientX - t.origin.x, dy = e.clientY - t.origin.y
            const d = Math.hypot(dx, dy)
            if(d > radius) { dx = dx / d * radius; dy = dy / d * radius }
            knob.style.transform = `translate(${dx}px, ${dy}px)`
            t.vector = { x: dx / radius, y: -dy / radius }
        }
        const endMove = (e) =>
        {
            if(e.pointerId !== t.moveId) return
            t.moveId = null
            t.vector = { x: 0, y: 0 }
            knob.style.transform = 'translate(0px, 0px)'
        }
        stick.addEventListener('pointerdown', startMove)
        stick.addEventListener('pointermove', moveMove)
        stick.addEventListener('pointerup', endMove)
        stick.addEventListener('pointercancel', endMove)

        canvas.addEventListener('pointerdown', (e) =>
        {
            if(e.pointerType !== 'touch' || !this.enabled || t.lookId !== null) return
            t.lookId = e.pointerId
            lastLook = { x: e.clientX, y: e.clientY }
        })
        canvas.addEventListener('pointermove', (e) =>
        {
            if(e.pointerId !== t.lookId || !lastLook) return
            this.cameraRig.rotate((e.clientX - lastLook.x) * 0.006, (e.clientY - lastLook.y) * 0.006)
            lastLook = { x: e.clientX, y: e.clientY }
        })
        const endLook = (e) => { if(e.pointerId === t.lookId) { t.lookId = null; lastLook = null } }
        canvas.addEventListener('pointerup', endLook)
        canvas.addEventListener('pointercancel', endLook)

        root.querySelector('[data-action="jump"]')?.addEventListener('pointerdown', () => { this.jumpPressed = true; this.keys.add('jump') })
        for(const end of ['pointerup', 'pointercancel', 'pointerleave']) root.querySelector('[data-action="jump"]')?.addEventListener(end, () => this.keys.delete('jump'))
        root.querySelector('[data-action="run"]')?.addEventListener('pointerdown', (e) =>
        {
            t.run = !t.run
            e.currentTarget.classList.toggle('on', t.run)
        })
        root.querySelector('[data-action="map"]')?.addEventListener('click', () => onMap?.())
        root.querySelector('[data-action="silbar"]')?.addEventListener('click', () => onWhistle?.())
        root.querySelector('[data-action="bag"]')?.addEventListener('click', () => onBag?.())
        root.querySelector('[data-action="view"]')?.addEventListener('pointerdown', () => this.cameraRig.toggle())
        root.querySelector('[data-action="interact"]')?.addEventListener('pointerdown', () => onInteract?.())
        root.querySelector('[data-action="sleep"]')?.addEventListener('pointerdown', () => onSleep?.())
    }

    // Devuelve el vector de movimiento y las acciones de este fotograma
    read()
    {
        if(!this.enabled) return { x: 0, y: 0, run: false, jump: false, hold: false }

        let x = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0)
        let y = (this.keys.has('f') ? 1 : 0) - (this.keys.has('b') ? 1 : 0)
        let run = this.keys.has('run')

        const t = this.touch.vector
        if(Math.hypot(t.x, t.y) > 0.05)
        {
            x = t.x; y = t.y
            run = this.touch.run || Math.hypot(t.x, t.y) > 0.9
        }
        const len = Math.hypot(x, y)
        if(len > 1) { x /= len; y /= len }

        const jump = this.jumpPressed
        this.jumpPressed = false
        return { x, y, run, jump, hold: this.keys.has('jump') }
    }
}
