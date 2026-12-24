// La cuenta del jugador: crearla, entrar, salir y guardar el sitio donde está (lo atiende server.js).
// Sin cuenta también se juega; entonces no se guarda nada.
const EVERY = 4 // segundos entre guardados

async function call(path, data)
{
    const r = await fetch('/api/' + path, data ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : undefined)
    if(!/json/.test(r.headers.get('content-type') ?? '')) throw Object.assign(new Error('Ahora no se puede conectar.'), { status: 0 })
    const out = await r.json(); if(!r.ok) throw Object.assign(new Error(out.error ?? 'Algo ha fallado. Prueba otra vez.'), { status: r.status })
    return out
}

export class Cuenta
{
    // where(): el sitio actual, o null si ahora no es un buen momento (en el aire, trepando…)
    // onEnter(sitio): se ha entrado con una cuenta que ya tenía sitio guardado
    constructor({ where, onEnter, onLost, onPeople, onMines })
    {
        Object.assign(this, { where, onEnter, onLost, onPeople, onMines })
        this.name = null; this.place = null; this.playing = false; this.clock = 0; this.sent = ''; this.failed = false; this.mode = 'nueva'
        const $ = (s) => this.root.querySelector(s)
        this.root = document.getElementById('cuenta'); this.form = $('form'); this.note = $('.nota'); this.status = $('.estado')
        this.root.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => this.show(b.dataset.modo)))
        $('.cerrar').addEventListener('click', () => this.show(null))
        $('.salir').addEventListener('click', () => this.leave())
        $('.borrar').addEventListener('click', () => this.show('borrar'))
        this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submit() })
        // al cerrar o cambiar de pestaña se guarda lo último
        addEventListener('pagehide', () => this.save(true)); document.addEventListener('visibilitychange', () => { if(document.hidden) this.save(true) })
        this.ready = call('yo').then(me => { this.available = true; this.set(me); if(this.playing && this.place) this.onEnter?.(this.place) }).catch(() => { this.available = false; this.root.hidden = true })
    }

    set({ nombre, sitio, gente, minas }) { this.name = nombre; if(minas) this.onMines?.(minas); this.place = sitio ?? null; if(gente) this.onPeople?.(gente); this.sent = ''; this.failed = false; this.show(null) }

    show(mode)
    {
        this.mode = mode; const $ = (s) => this.root.querySelector(s), inside = !!this.name
        this.root.hidden = this.available === false
        $('.fuera').hidden = inside || !!mode; $('.dentro').hidden = !inside || !!mode; this.form.hidden = !mode; this.note.hidden = true
        $('.quien').textContent = this.name ?? ''
        this.tell()
        if(!mode) return
        const name = this.form.nombre, pass = this.form.clave
        $('.titulo').textContent = { nueva: 'Crear cuenta', entrar: 'Entrar', borrar: 'Borrar la cuenta' }[mode]
        $('.ayuda').textContent = { nueva: 'Usa un apodo, no tu nombre real. Apunta la contraseña: no hay forma de recuperarla.', entrar: 'Seguirás donde lo dejaste.', borrar: 'Se borran la cuenta y el sitio guardado. Escribe tu contraseña para confirmarlo.' }[mode]
        $('.enviar').textContent = { nueva: 'Crear cuenta', entrar: 'Entrar', borrar: 'Borrar para siempre' }[mode]
        name.closest('label').hidden = name.disabled = mode === 'borrar'
        pass.value = ''; pass.autocomplete = mode === 'nueva' ? 'new-password' : 'current-password'
        ;(mode === 'borrar' ? pass : name).focus()
    }

    tell() { this.status.textContent = this.failed ? 'Sin conexión: tu sitio no se está guardando.' : this.playing ? 'Tu sitio se guarda solo.' : this.place ? 'Al jugar seguirás donde lo dejaste.' : 'Tu sitio se guardará mientras juegas.' }

    async submit()
    {
        const mode = this.mode, button = this.root.querySelector('.enviar'), data = { clave: this.form.clave.value }
        if(mode !== 'borrar') data.nombre = this.form.nombre.value
        button.disabled = true; this.note.hidden = true
        try
        {
            const me = await call({ nueva: 'cuenta', entrar: 'entrar', borrar: 'borrar' }[mode], data)
            this.form.reset(); this.set(me)
            if(mode === 'entrar' && this.playing && this.place) this.onEnter?.(this.place)
            else if(this.playing) this.save()
        }
        catch(e) { this.note.textContent = e.status === undefined ? 'Ahora no se puede conectar. Prueba en un momento.' : e.message; this.note.hidden = false }
        button.disabled = false
    }

    async leave()
    {
        try { await this.save(); await call('salir', {}); this.set({ nombre: null }) }
        catch { this.failed = true; this.tell() }
    }

    // empieza la partida: la ficha de la cuenta pasa al menú de pausa
    play() { this.playing = true; if(!this.form.hidden) this.show(null); document.getElementById('cuenta-menu').append(this.root); this.tell() }

    update(dt) { if(this.name && this.playing && (this.clock += dt) > EVERY) { this.clock = 0; this.save() } }

    // lo que recuerdan de ti los vecinos
    async people(d) { if(!this.name) return; try { await call('gente', d) } catch { /* queda guardado en este navegador */ } }

    async mines(d) { if(!this.name) return true; try { await call('minas', d); return true } catch { return false } }

    async save(leaving = false)
    {
        if(!this.name || !this.playing) return
        const place = this.where(); if(!place) return
        const text = JSON.stringify(place); if(text === this.sent) return
        if(leaving) { if(navigator.sendBeacon?.('/api/sitio', new Blob([text], { type: 'application/json' }))) this.sent = text; return }
        if(this.saving) return
        this.saving = true
        try { await call('sitio', place); this.sent = text; if(this.failed) { this.failed = false; this.tell() } }
        catch(e)
        {
            if(e.status === 401) { this.set({ nombre: null }); this.onLost?.() }
            else if(!this.failed) { this.failed = true; this.tell() }
        }
        this.saving = false
    }
}
