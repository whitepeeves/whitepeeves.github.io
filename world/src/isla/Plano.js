import * as THREE from 'three/webgpu'

// Antes de construir, se mira el sitio desde arriba: la cámara sube a vista de pájaro y el edificio aparece ya hecho. Se coge con el ratón
// y se lleva a donde se quiera; con la rueda, o tirando de la flecha, se gira. Lo mismo sirve para cambiar de sitio lo ya levantado.
// Hasta que no se suelta o se confirma, no se toca la partida.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x !== undefined) e.textContent = x; return e }
const ORO = '#ffc84a', CLARO = '#fff6dc', MAL = '#ff4a30', PASO = Math.PI / 12

export class Plano
{
    constructor({ scene, camera, rig, canvas, ui, player, paneles, bosque, desbroce })
    {
        Object.assign(this, { scene, camera, rig, canvas, ui, player, paneles, bosque, desbroce }); this.on = false; this.eye = new THREE.Vector3(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.centro = new THREE.Vector3(); this.focus = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), fov: 46, pace: 3.6 }
        const mat = (c, o, depthTest) => { const m = new THREE.MeshBasicNodeMaterial({ color: c, transparent: true, opacity: o, depthTest, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.toneMapped = false; m.userData.live = true; m.userData.snow = false; return m }
        this.tinta = { si: [mat(ORO, 0.95, true), mat(ORO, 0.4, false)], no: [mat(CLARO, 0.7, true), mat(CLARO, 0.22, false)], mal: [mat(MAL, 0.95, true), mat(MAL, 0.5, false)] }
        const r = this.root = el('section'); r.id = 'plano'; r.hidden = true; this.titulo = el('b'); this.texto = el('p'); this.botones = el('nav'); this.ayuda = el('small'); const c = el('div', 'hoja'); c.append(this.titulo, this.texto, this.botones, this.ayuda); this.tu = el('i', 'tu', 'Tú'); this.aqui = el('i', 'aqui', '▼'); this.asa = el('i', 'asa', '↻'); this.asa.title = 'Tira para girar'; r.append(this.tu, this.aqui, this.asa, c); document.body.append(r)
        const P = new Map(); let pinza = 0
        canvas.addEventListener('pointerdown', e =>
        {
            if(!this.on || this.fin) return; P.set(e.pointerId, [e.clientX, e.clientY]); pinza = 0; if(P.size > 1) { this.gesto = 'pinza'; return } try { canvas.setPointerCapture(e.pointerId) } catch { /* ya se soltó */ }
            this.pulsa = [e.clientX, e.clientY]; this.raton = [e.clientX, e.clientY]; const q = e.button === 0 ? this.bajo(e.clientX, e.clientY) : null; if(q) this.coge(q); else this.gesto = e.button === 0 ? 'mapa' : 'gira'; this.pie = this.enSuelo(e.clientX, e.clientY)
            if(q) { this.desde = this.pie && [q.x - this.pie.x, q.z - this.pie.z] } this.cursor()
        })
        this.asa.addEventListener('pointerdown', e => { if(!this.on || this.fin || !this.act) return; e.preventDefault(); e.stopPropagation(); this.coge(this.act); this.gesto = 'asa'; this.raton = [e.clientX, e.clientY]; P.set(e.pointerId, [e.clientX, e.clientY]); this.cursor() })
        addEventListener('pointermove', e =>
        {
            if(!this.on) return P.clear(); const q = P.get(e.pointerId); if(!q) { if(e.target === canvas && !this.fin) { const b = this.bajo(e.clientX, e.clientY); canvas.style.cursor = b ? 'grab' : 'default' } return }
            const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; this.raton = [e.clientX, e.clientY]
            if(this.gesto === 'pinza') { if(P.size < 2) return; const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if(pinza) this.acerca(pinza / Math.max(20, d)); pinza = d }
            else if(this.gesto === 'gira') { this.giro -= dx * 0.006; this.alza = clamp(this.alza + dy * 0.004, 0.45, 1.5) } else if(this.gesto === 'mapa') { const k = 2 * Math.tan(this.focus.fov * Math.PI / 360) * this.lejos / innerHeight, s = Math.sin(this.giro), n = Math.cos(this.giro), f = dy * k / Math.max(0.5, Math.sin(this.alza)); this.anda(-dx * k * n - f * s, dx * k * s - f * n) } else this.sucio = true
        })
        for(const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if(!P.delete(e.pointerId) || !this.on || P.size) return; const g = this.gesto; if(g === 'coge' || g === 'asa') { if(this.sucio) this.arrastra(); this.gesto = null; this.suelta() } else if(g === 'mapa' && t === 'pointerup' && this.q.elige && Math.hypot(e.clientX - this.pulsa[0], e.clientY - this.pulsa[1]) < 7) this.elige(e.clientX, e.clientY); this.gesto = null; this.cursor() })
        canvas.addEventListener('wheel', e => { if(!this.on) return; e.preventDefault(); if(this.gesto === 'coge') { this.act.rot += Math.sign(e.deltaY) * PASO; this.sucio = true } else this.acerca(Math.exp(clamp(e.deltaY, -200, 200) * 0.0012)) }, { passive: false })
        canvas.addEventListener('contextmenu', e => { if(this.on) e.preventDefault() })
        this.teclas = new Set(); addEventListener('keyup', e => this.teclas.delete(e.code))
        addEventListener('keydown', e => { if(!this.on || e.ctrlKey || e.metaKey || /^F\d/.test(e.code)) return; e.stopImmediatePropagation(); e.preventDefault(); if(/^(Key[WASD]|Arrow)/.test(e.code)) this.teclas.add(e.code); if(!e.repeat) ({ Escape: () => this.vuelve(), KeyR: () => this.vuelta(), Enter: () => this.confirma() })[e.code]?.() }, true)
    }
    cursor() { this.canvas.style.cursor = this.gesto === 'coge' || this.gesto === 'asa' ? 'grabbing' : this.gesto === 'mapa' ? 'move' : 'default' }
    acerca(k) { this.lejos = clamp(this.lejos * k, 12, Math.max(150, this.q.lejos ?? 0)) }
    anda(x, z) { const h = this.q.hasta, a = this.origen; let u = this.centro.x + x - a.x, v = this.centro.z + z - a.z; const d = Math.hypot(u, v), m = h ?? 260; if(d > m) { u *= m / d; v *= m / d } this.centro.set(a.x + u, 0, a.z + v) }

    // q: { titulo, texto, lejos, hasta } y una de estas cosas:
    //   sitios: [{ x, z, rot, mide }] y, si se quiere, maqueta(sitio, rot) y hacer(): algo que tiene su sitio fijo
    //   pieza: lo que se va a construir, y hacer(pieza)                  · se lleva con el ratón
    //   piezas: lo ya construido; al soltar cada una, pieza.suelta()     · igual
    // pieza: { x, z, rot, hw, hd, alto, maqueta(), valida(x, z, rot) → { y, no }, esconde(si), suelta() }
    abre(q)
    {
        if(this.on) return; const view = this.paneles.view; this.paneles.close(); if(this.ui.overlay) return
        this.q = q; this.view = view; this.fin = 0; this.gesto = null; this.teclas.clear(); this.giro = this.rig.yaw; this.alza = 0.95; this.lejos = q.lejos ?? 36; this.on = true; this.ui.overlay = 'plano'; this.ui.onOverlay?.(true); this.root.hidden = false; this.antes = this.rig.focus; this.rig.focus = this.focus; const s = q.pieza ?? q.sitios?.[0] ?? q.en
        this.centro.set(s.x, 0, s.z); this.origen = { x: s.x, z: s.z }; this.marcas = new THREE.Group(); this.scene.add(this.marcas); this.act = null; this.cual = 0; this.origen.x = s.x; this.origen.z = s.z
        if(q.pieza) { this.act = q.pieza; this.alza_(q.pieza); this.revisa() } else if(q.sitios) { this.ensena(); if(q.tala) this.despeja(s.x, s.z, s.rot ?? 0, 4.6, 4.4) }
        this.dibuja(); this.escribe(); this.coloca(); if(this.focus.lookAt.distanceTo(this.camera.position) > 260) this.rig.snap = true
    }
    // el edificio del sitio elegido; cambia(): ya ha llegado su modelo
    ensena() { const s = this.q.sitios[this.cual]; this.quita?.(); this.quita = null; const m = this.q.maqueta?.(s, s.rot ?? 0); if(typeof m === 'function') this.quita = m; else if(m) this.muestra(m) }
    cambia() { if(this.on && !this.fin && this.q.sitios) this.ensena() }
    elige(x, y) { let best = -1, d = 130; this.q.sitios.forEach((s, k) => { const p = this.enPantalla(s.x, 2, s.z), e = p ? Math.hypot(p[0] - x, p[1] - y) : 1e9; if(e < d) { d = e; best = k } }); if(best < 0 || best === this.cual) return; this.cual = best; this.ensena(); this.dibuja(); this.escribe() }
    suelo(x, z) { return this.player.terrain(x, z, 400) }
    muestra(m) { this.scene.add(m); this.obj = m; this.quita = () => { this.obj = null; m.removeFromParent(); m.traverse(o => { if(o.isInstancedMesh) o.dispose() }) } }
    alza_(p) { this.quita?.(); this.muestra(p.maqueta()); p.esconde?.(true) }

    // ── coger, llevar y soltar
    coge(p) { if(this.act !== p) { this.deja(); this.act = p } if(!this.obj) this.alza_(p); this.antesDe = { x: p.x, z: p.z, rot: p.rot }; this.gesto = 'coge'; this.revisa(); this.dibuja(); this.escribe() }
    // lo que está puesto, otra vez como estaba
    deja() { const p = this.act; if(!p) return; this.quita?.(); this.quita = null; this.despeja(); p.esconde?.(false); this.act = null }
    arrastra()
    {
        const p = this.act; if(!p || !this.raton) return; const g = this.enSuelo(...this.raton); if(!g) return
        if(this.gesto === 'asa') p.rot = Math.round(Math.atan2(g.x - p.x, g.z - p.z) / PASO) * PASO; else if(this.desde) { p.x = g.x + this.desde[0]; p.z = g.z + this.desde[1] } this.sucio = false; this.revisa(); this.dibuja()
    }
    revisa() { const p = this.act, r = p.valida(p.x, p.z, p.rot); p.y = r.y; const cambia = p.no !== r.no; p.no = r.no; this.despeja(p.x, p.z, p.rot, p.hw, p.hd); if(this.obj) { this.obj.position.set(p.x, p.y, p.z); this.obj.rotation.y = p.rot } if(cambia || typeof this.q.texto === 'function') this.escribe() }
    suelta()
    {
        const p = this.act; if(!p) return; if(!p.suelta) return this.escribe(); const o = this.antesDe
        if(p.no) { this.ui.toast(p.no); Object.assign(p, o); this.revisa() }
        if(!p.no && Math.hypot(p.x - o.x, p.z - o.z) + Math.abs(p.rot - o.rot) > 0.05) { this.deja(); const t = p.suelta(); if(t) this.ui.toast(t) } else this.deja(); this.act = p; this.dibuja(); this.escribe()
    }
    vuelta() { const p = this.act; if(!p || this.fin) return; const solo = !this.gesto; if(solo && p.suelta) this.coge(p); p.rot += PASO * 3; this.revisa(); if(solo) { this.gesto = null; if(p.suelta) this.suelta() } this.dibuja() }
    // las plantas que estorban, fuera mientras se mira
    despeja(x, z, rot, hw, hd)
    {
        const D = this.desbroce; if(x === undefined) { if(this.segado) D.pon(this.segado, true); this.segado = null; this.tala_(); return }
        const l = D.dentro(x, z, rot, hw, hd, 2.2), k = l.map(p => p.o.id + ':' + p.i).join(); if(k !== this.segadoK || !this.segado) { if(this.segado) D.pon(this.segado, true); D.pon(l, false); this.segado = l; this.segadoK = k }
        this.tala_(x, z, Math.hypot(hw, hd) + 1.6)
    }
    tala_(x, z, r)
    {
        const B = this.bosque, cerca = (o) => Math.hypot(o.x - x, o.z - z) <= r, toca = []; if(x !== undefined) for(let a = Math.floor((x - r) / 32); a <= Math.floor((x + r) / 32); a++) for(let b = Math.floor((z - r) / 32); b <= Math.floor((z + r) / 32); b++) { const k = a * 4096 + b, t = this.talado?.get(k) ?? B.trees.get(k); if(t?.some(cerca)) toca.push([k, t]) }
        if(this.talado) { for(const [k, t] of this.talado) B.trees.set(k, t); this.talado = null; B.at = null } if(toca.length) { this.talado = new Map(toca); for(const [k, t] of toca) B.trees.set(k, t.filter(o => !cerca(o))); B.at = null }
    }

    // ── de la pantalla al suelo, y al revés
    enSuelo(x, y) { const c = this.camera, d = this.v.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2, 0.5).unproject(c).sub(c.position).normalize(); if(d.y > -0.05) return null; let h = this.suelo(this.centro.x, this.centro.z), X = 0, Z = 0; for(let k = 0; k < 5; k++) { const t = (h - c.position.y) / d.y; X = c.position.x + d.x * t; Z = c.position.z + d.z * t; h = this.suelo(X, Z) } return { x: X, z: Z } }
    enPantalla(x, y, z) { const p = this.w.set(x, y, z).project(this.camera); return p.z > 1 || p.z < -1 ? null : [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight] }
    // la pieza que hay bajo el puntero
    bajo(x, y)
    {
        let best = null, d = 1e9; for(const p of this.q.piezas ?? (this.q.pieza ? [this.q.pieza] : []))
        {
            const g = p.y ?? this.suelo(p.x, p.z), c = Math.cos(p.rot), s = Math.sin(p.rot); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, fuera = false; for(const u of [-1, 1]) for(const v of [-1, 1]) for(const h of [0, p.alto]) { const q = this.enPantalla(p.x + u * p.hw * c + v * p.hd * s, g + h, p.z - u * p.hw * s + v * p.hd * c); if(!q) { fuera = true; continue } x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]) }
            if(fuera || x < x0 - 8 || x > x1 + 8 || y < y0 - 8 || y > y1 + 8) continue; const e = Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2); if(e < d) { d = e; best = p }
        } return best
    }

    // ── rayas en el suelo
    cinta(P, ancho, tinta, cerrada = false)
    {
        const pos = [], idx = [], n = P.length; for(let i = 0; i < n; i++) { const a = P[cerrada ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[cerrada ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = -(b[1] - a[1]) / l * ancho / 2, v = (b[0] - a[0]) / l * ancho / 2; for(const s of [1, -1]) { const x = P[i][0] + u * s, z = P[i][1] + v * s; pos.push(x, this.suelo(x, z) + 0.14, z) } if(i < n - 1 || cerrada) { const k = i * 2, m = (i + 1) % n * 2; idx.push(k, m, k + 1, k + 1, m, m + 1) } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.tinta[tinta].forEach((m, k) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8 + k; this.marcas.add(o) })
    }
    cuadro(s, rot, a, b, tinta, flecha)
    {
        const c = Math.cos(rot), n = Math.sin(rot), at = (u, v) => [s.x + u * c + v * n, s.z - u * n + v * c], L = []; for(const [u0, v0, u1, v1] of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) for(let k = 0; k < 7; k++) L.push(at(u0 + (u1 - u0) * k / 7, v0 + (v1 - v0) * k / 7)); this.cinta(L, tinta === 'no' ? 0.2 : 0.3, tinta, true)
        if(flecha) this.cinta([at(-0.9, b + 0.7), at(0, b + 1.6), at(0.9, b + 0.7)], 0.3, tinta) // hacia dónde mira la puerta
    }
    borra() { for(const o of [...this.marcas.children]) { o.geometry.dispose(); this.marcas.remove(o) } }
    dibuja()
    {
        this.borra(); const { q, act } = this; if(q.ruta) this.cinta(q.ruta, q.anchura ?? 2.6, 'si'); else q.sitios?.forEach((o, k) => { const [a, b] = o.mide ?? [4.9, 4.9]; this.cuadro(o, o.rot ?? 0, a, b, k === this.cual ? 'si' : 'no', k === this.cual && q.elige) })
        for(const p of q.piezas ?? []) if(p !== act) this.cuadro(p, p.rot, p.hw, p.hd, 'no'); if(act) this.cuadro(act, act.rot, act.hw, act.hd, act.no ? 'mal' : 'si', true)
    }
    escribe()
    {
        const { q, act } = this, s = act ?? q.sitios?.[this.cual], P = this.player.position; this.titulo.textContent = q.titulo; let t = typeof q.texto === 'function' ? act ? q.texto(act) : '' : q.texto ?? ''
        if(act?.no) t = `Ahí no: ${act.no[0].toLowerCase()}${act.no.slice(1)}.`; else if(q.sitios && s) { const d = Math.hypot(s.x - P.x, s.z - P.z); t += d < 12 ? ' Está donde tú.' : ` Queda a ${this.paneles.way(s.x, s.z)} de ti.` } this.texto.textContent = t.trim(); this.texto.classList.toggle('mal', !!act?.no)
        const B = [['‹ Volver', () => this.vuelve(), 'no']]; if(q.hacer) B.push([q.si ?? 'Construir aquí', () => this.confirma(), 'si', !!act?.no]); this.botones.replaceChildren(...B.map(([t, f, c, off]) => { const b = el('button', c, t); b.type = 'button'; b.disabled = !!off; b.addEventListener('click', () => { b.blur(); f() }); return b }))
        if(q.elige) { this.ayuda.textContent = 'Pulsa un recuadro para elegir el solar · arrastra para moverte · botón derecho: mirar alrededor · rueda: acercar'; return }
        const mueve = q.pieza || q.piezas; this.ayuda.textContent = mueve ? 'Arrastra el edificio para llevarlo · rueda mientras lo llevas, o tira de ↻, para girarlo · arrastra el suelo para moverte · botón derecho: mirar alrededor · rueda: acercar' : 'Arrastra para moverte · botón derecho: mirar alrededor · rueda: acercar · Esc volver'
    }
    confirma() { const { q, act } = this; if(this.fin || !q.hacer || act?.no) return; if(act) this.deja(); else { this.quita?.(); this.quita = null; this.despeja() } this.borra(); const t = q.hacer(act, q.sitios?.[this.cual]); if(t) this.ui.toast(t); this.act = null; this.botones.replaceChildren(); this.ayuda.textContent = ''; this.fin = 1.7 } // un momento para ver cómo empieza la obra
    vuelve()
    {
        if(!this.on) return; if(this.act && this.gesto && this.antesDe) Object.assign(this.act, this.antesDe); this.deja(); this.quita?.(); this.quita = null; this.despeja(); this.borra(); this.marcas.removeFromParent(); this.on = false; this.gesto = null; this.canvas.style.cursor = ''; this.root.hidden = true; if(this.rig.focus === this.focus) this.rig.focus = this.antes ?? null; if(this.camera.position.distanceTo(this.player.position) > 220) this.rig.snap = true
        this.ui.overlay = null; this.ui.onOverlay?.(false); if(this.view) this.paneles.open(this.view)
    }
    coloca()
    {
        const s = this.centro, c = Math.cos(this.alza) * this.lejos, y = this.suelo(s.x, s.z), F = this.focus, b = this.lejos * 0.13, bx = Math.sin(this.giro) * b, bz = Math.cos(this.giro) * b; F.lookAt.set(s.x + bx, y + 1.2, s.z + bz); F.position.set(s.x + bx + Math.sin(this.giro) * c, y + 1.2 + Math.sin(this.alza) * this.lejos, s.z + bz + Math.cos(this.giro) * c); F.position.y = Math.max(F.position.y, this.suelo(F.position.x, F.position.z) + 6); this.eye.set(s.x, y, s.z)
    }
    update(dt)
    {
        if(!this.on) return; if(this.ui.overlay !== 'plano') return this.vuelve(); this.focus.pace = this.gesto ? 14 : 5
        // teclas, o el borde de la pantalla mientras se lleva algo
        const T = this.teclas, a = (...k) => k.some(c => T.has(c)) ? 1 : 0; let x = a('KeyD', 'ArrowRight') - a('KeyA', 'ArrowLeft'), y = a('KeyW', 'ArrowUp') - a('KeyS', 'ArrowDown'); if(this.gesto === 'coge') { const [u, v] = this.raton, m = 46; x += u < m ? -1 : u > innerWidth - m ? 1 : 0; y += v < m ? 1 : v > innerHeight - m ? -1 : 0 }
        if(x || y) { const k = this.lejos * 0.7 * dt, s = Math.sin(this.giro), n = Math.cos(this.giro); this.anda((x * n - y * s) * k, (-x * s - y * n) * k); if(this.gesto === 'coge') this.sucio = true }
        this.coloca(); if(this.fin && (this.fin -= dt) <= 0) return this.vuelve(); if(this.sucio && (this.gesto === 'coge' || this.gesto === 'asa')) this.arrastra()
        const p = this.player.position, s = this.act ?? this.q.sitios?.[this.cual], g = s && !this.fin ? s.y ?? this.suelo(s.x, s.z) : 0, h = this.act ? this.act.hd + 3.1 : 0, marca = [[this.tu, this.enPantalla(p.x, p.y + 2.2, p.z)?.slice()], [this.aqui, !this.fin && this.q.sitios ? this.enPantalla(s.x, g + (this.q.alto ?? 8), s.z)?.slice() : null], [this.asa, !this.fin && this.act ? this.enPantalla(s.x + Math.sin(s.rot) * h, g + 0.3, s.z + Math.cos(s.rot) * h)?.slice() : null]]
        for(const [e, q] of marca) { e.hidden = !q; if(q) e.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px) translate(-50%, ${e === this.asa ? -50 : -100}%)` }
    }
}
