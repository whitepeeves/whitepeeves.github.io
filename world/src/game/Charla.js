import { NIVELES, nivel, oficio, saludo, deLejos, charla, despedida, ignorada, PIROPOS, piropo, paseoSi, paseoNo, deCamino, citaSi, citaNo, ayuda } from '../world/gente/dialogos.js'

// Hablar con la gente: el cuadro de conversación, los bocadillos sobre las cabezas y lo que cada vecino recuerda de ti.
// La memoria va en este navegador y, si hay cuenta, también con ella: { amistad, chispa, veces, día en que os visteis, juntos }
const KEY = 'mundo3d.gente', DAY = 86400e3
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v))), pick = (l) => l[Math.floor(Math.random() * l.length)]

export class Charla
{
    constructor({ gente, player, camera, cameraRig, weather, ui })
    {
        Object.assign(this, { gente, player, camera, cameraRig, weather, ui }); this.person = null; this.now = 0
        this.root = document.getElementById('charla'); this.text = this.root.querySelector('.dice'); this.options = this.root.querySelector('.opciones'); this.layer = document.getElementById('bocadillos')
        try { this.merge(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { /* sin memoria guardada */ } this.data ??= { v: {}, obra: 0, t: Date.now() }
        gente.friend = (id) => this.data.v[id]?.[0] ?? 0; gente.hello = (p) => deLejos(p, this.context(p)); gente.stroll = (p) => deCamino(p, this.context(p)); gente.onLeave = () => this.close(false)
        gente.onHouse = (lot, who) => { this.save(); ui.toast(`¡Casa terminada en ${lot.barrio}!${who ? ` ${who.nombre} se muda al pueblo` : ''}`) }
        addEventListener('keydown', (e) => { if(!this.person) return; const n = +e.key; if(n >= 1 && n <= 9) { this.options.children[n - 1]?.click(); e.preventDefault() } })
        this.pool = Array.from({ length: 5 }, () => { const d = document.createElement('div'); d.className = 'bocadillo'; d.hidden = true; this.layer.append(d); return d }); this.tag = document.createElement('div'); this.tag.className = 'nombre'; this.tag.hidden = true; this.layer.append(this.tag)
    }

    // ── memoria
    of(p) { return this.data.v[p.id] ??= [0, 0, 0, 0, 0] }
    merge(d) { if(!d || typeof d !== 'object' || !d.v) return; const mine = this.data; if(!mine) { this.data = { v: { ...d.v }, obra: +d.obra || 0, t: +d.t || Date.now() }; return } for(const [id, r] of Object.entries(d.v)) { const m = mine.v[id]; if(!m || (r[2] ?? 0) >= (m[2] ?? 0)) mine.v[id] = r } mine.obra = Math.max(mine.obra, +d.obra || 0); mine.t = Math.max(mine.t, +d.t || 0) }
    // al volver, la obra ha seguido sin ti (como mucho, una casa y media)
    resume() { const away = Math.max(0, Date.now() - this.data.t) / 3600e3; this.gente.obra.total = Math.max(this.gente.obra.total, Math.min(7, this.data.obra + Math.min(1.5, away * 0.25))); this.gente.settle() }
    pack() { this.data.obra = Math.round(this.gente.obra.total * 1000) / 1000; this.data.t = Date.now(); return this.data }
    save() { if(!this.gente.ready) return; try { localStorage.setItem(KEY, JSON.stringify(this.pack())) } catch { /* navegación privada */ } this.dirty = false; this.onSave?.(this.data) }

    context(p)
    {
        const r = this.data.v[p.id] ?? [0, 0, 0, 0, 0], others = p.area.people.filter(q => q !== p)
        return { h: this.gente.hour, amistad: r[0], chispa: r[1], vista: r[2] > 0, dias: r[3] ? Math.floor(Date.now() / DAY) - r[3] : 0, juntos: !!r[4], nieve: this.weather.depth > 0.05 || this.weather.fall > 0.3, tormenta: this.weather.storm > 0.5, otro: others.length ? pick(others) : null, seguidos: this.flirts ?? 0 }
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
        if(this.met) { this.say(p, saludo(p, c), pick(['saludar', 'hablar', 'asentir'])); this.greeted = true; if(!this.fresh(p, 'hola', 600)) this.change(p, 2) } else { this.say(p, '…', 'escuchar'); this.text.textContent = `${p.nombre === '' ? 'Alguien' : 'Te mira'}${p.sexo === 'f' ? ' una' : ' un'} ${oficio(p) === 'del pueblo' ? 'vecin' + (p.sexo === 'f' ? 'a' : 'o') + ' del pueblo' : oficio(p)}. ¿Qué haces?` }
        this.menu()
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
            if(!this.greeted) O.push(['Saludar', () => this.hello(false)], ['Echarle un piropo', () => this.compliments()], ['Ignorar y seguir', () => this.ignore()])
            else
            {
                O.push(['Charlar un rato', () => this.talk()]); if(a && !this.said.ayuda) O.push([a.opcion, () => this.help(a)]); O.push(['Echarle un piropo', () => this.compliments()])
                if(p.follow) O.push(['Despedirse del paseo', () => { this.say(p, despedida(p, c), 'saludar'); this.gente.release(p); this.close() }]); else O.push(['¿Damos un paseo?', () => this.walk()])
                if(p.libre && c.amistad >= 50 && !c.juntos && c.chispa >= 35) O.push(['Decirle que te gusta', () => this.love()]); O.push(['Adiós', () => { this.say(p, despedida(p, c), 'saludar2'); this.close(true, 900) }])
            }
        }
        this.options.replaceChildren(...O.map(([t, fn], i) => { const b = document.createElement('button'); b.innerHTML = '<kbd></kbd><span></span>'; b.firstChild.textContent = i + 1; b.lastChild.textContent = t; b.addEventListener('click', () => { if(this.person) fn() }); return b }))
    }
    hello() { const p = this.person; this.greeted = true; this.say(p, saludo(p, { ...this.context(p), vista: false, dias: 0 }), 'saludar'); this.change(p, 5); this.menu() }
    ignore() { const p = this.person; this.gente.say(p, ignorada(p), 2.6); this.change(p, this.met ? -2 : 0); this.close() }
    talk() { const p = this.person, c = this.context(p); let t; const heard = this.heard ??= []; for(let k = 0; k < 14; k++) { t = charla(p, c); if(!heard.includes(t)) break } heard.push(t); if(heard.length > 14) heard.shift(); this.said.n = (this.said.n ?? 0) + 1; this.say(p, t, pick(['hablar', 'hablar2', 'hablar3', 'hablar4'])); this.change(p, this.said.n < 4 ? 3 : this.said.n < 7 ? 1 : 0); this.menu() }
    compliments()
    {
        const p = this.person, l = [...PIROPOS].sort(() => Math.random() - 0.5).slice(0, 3); if(!this.greeted) this.greeted = true
        this.menu([...l.map(q => [`«${q.t}»`, () => { const a = piropo(p, this.context(p), q); this.flirts++; this.say(p, a.texto, a.gesto); this.change(p, a.amistad, a.chispa); this.menu() }]), ['Mejor no', () => this.menu()]])
    }
    help(a) { const p = this.person; this.said.ayuda = true; const again = this.fresh(p, 'ayuda', 420); this.root.classList.add('haciendo'); this.options.replaceChildren(); this.text.textContent = 'Os ponéis a ello…'; p.body.play(a.clip, { fade: 0.4 }); const T = p.body.get(a.clip); setTimeout(() => { this.root.classList.remove('haciendo'); if(this.person !== p) return; if(/obrer|capataz/.test(p.oficio)) { this.gente.obra.total = Math.min(7, this.gente.obra.total + 0.03) } this.say(p, a.gracias, 'aplaudir'); this.change(p, again ? 2 : 9); this.menu() }, Math.min(5200, Math.max(3200, (T?.time ?? 3) * 1000 * 1.4))) }
    walk() { const p = this.person, c = this.context(p); if(this.gente.viajes?.busy(p)) { this.say(p, p.trip.kind === 'carro' ? 'Me encantaría, pero ¿y el caballo? No puedo dejar las riendas.' : 'Cuando lleguemos a mi parada, encantad' + (p.sexo === 'f' ? 'a' : 'o') + '. Ahora vamos en marcha.', 'negar'); return this.menu() } if(c.amistad < 25) { this.say(p, paseoNo(p, c), 'negar'); return this.menu() } this.say(p, paseoSi(p, c), 'asentir'); this.change(p, 3, c.chispa >= 30 ? 3 : 0); this.gente.invite(p); this.close(true, 1100) }
    love() { const p = this.person, r = this.of(p); if(r[1] >= 60) { r[4] = 1; this.say(p, citaSi(p), 'reir'); this.change(p, 8, 10); this.ui.toast(`${p.nombre} y tú: os gustáis`) } else { this.say(p, citaNo(p), 'hombros'); this.change(p, 0, 2) } this.menu() }
    close(tell = true, wait = 0)
    {
        const p = this.person; if(!p) return; const end = () => { if(this.person !== p) return; this.person = null; this.gente.talking = null; this.root.hidden = true; this.root.classList.remove('haciendo'); if(!p.follow) { p.tool = p.phase === 'do' ? p.task?.tool ?? null : this.keptTool; p.greet = 60; if(p.phase === 'do') { p.until = Math.max(p.until, 3); if(p.task?.clip) p.body.play(p.task.clip, { fade: 0.5 }) } } this.save(); this.onClose?.() }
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
        const V = this.v ??= this.camera.position.clone(), place = (el, p, up) => { V.set(p.x, p.y + p.size * ((p.sit ? 1.32 : 1.86) + up), p.z).project(this.camera); if(V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.1) { el.hidden = true; return } el.hidden = false; el.style.transform = `translate(${((V.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - V.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%, -100%)` }
        g.bubbles = g.bubbles.filter(b => (b.left -= dt) > 0); this.pool.forEach((el, i) => { const b = g.bubbles[i]; if(!b || b.p.d > 14) { el.hidden = true; return } if(el.textContent !== b.text) el.textContent = b.text; place(el, b.p, 0.12) })
        const n = !this.person && g.near && !g.bubbles.some(b => b.p === g.near) ? g.near : null; if(!n) this.tag.hidden = true; else { const known = this.data.v[n.id]?.[2] > 0, t = known ? n.nombre : oficio(n); if(this.tag.textContent !== t) this.tag.textContent = t; place(this.tag, n, 0.06) }
    }
}
