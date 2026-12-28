import * as THREE from 'three/webgpu'

// Antes de construir, se mira el sitio desde arriba: la cámara sube a vista de pájaro, el edificio aparece ya hecho donde quedaría y
// se puede cambiar de solar o girarlo. Hasta que no se confirma, ni se gasta nada ni se toca la partida.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x !== undefined) e.textContent = x; return e }
const LADO = [4.9, 4.9], ORO = '#ffc84a', CLARO = '#fff6dc'

export class Plano
{
    constructor({ scene, camera, rig, canvas, ui, player, paneles, bosque })
    {
        Object.assign(this, { scene, camera, rig, canvas, ui, player, paneles, bosque }); this.on = false; this.eye = new THREE.Vector3(); this.v = new THREE.Vector3(); this.focus = { position: new THREE.Vector3(), lookAt: new THREE.Vector3(), fov: 46, pace: 3.6 }
        const mat = (c, o, depthTest) => { const m = new THREE.MeshBasicNodeMaterial({ color: c, transparent: true, opacity: o, depthTest, depthWrite: false, side: THREE.DoubleSide, fog: false }); m.toneMapped = false; m.userData.live = true; m.userData.snow = false; return m }
        this.tinta = { si: [mat(ORO, 0.95, true), mat(ORO, 0.4, false)], no: [mat(CLARO, 0.7, true), mat(CLARO, 0.22, false)] }
        const r = this.root = el('section'); r.id = 'plano'; r.hidden = true; this.titulo = el('b'); this.texto = el('p'); this.botones = el('nav'); this.ayuda = el('small'); const c = el('div', 'hoja'); c.append(this.titulo, this.texto, this.botones, this.ayuda); this.tu = el('i', 'tu', 'Tú'); this.aqui = el('i', 'aqui', '▼'); r.append(this.tu, this.aqui, c); document.body.append(r)
        const P = new Map(); let movido = 0, pinza = 0
        canvas.addEventListener('pointerdown', e => { if(!this.on) return; P.set(e.pointerId, [e.clientX, e.clientY]); if(P.size === 1) movido = 0; pinza = 0 })
        addEventListener('pointermove', e => { const q = P.get(e.pointerId); if(!q) return; if(!this.on) return P.clear(); const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY; movido += Math.abs(dx) + Math.abs(dy)
            if(P.size > 1) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if(pinza) this.acerca(pinza / Math.max(20, d)); pinza = d } else { this.giro -= dx * 0.006; this.alza = clamp(this.alza + dy * 0.004, 0.45, 1.45) } })
        for(const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if(P.delete(e.pointerId) && this.on && t === 'pointerup' && movido < 7) this.toca(e.clientX, e.clientY) })
        canvas.addEventListener('wheel', e => { if(this.on) { e.preventDefault(); this.acerca(Math.exp(clamp(e.deltaY, -200, 200) * 0.0012)) } }, { passive: false })
        addEventListener('keydown', e => { if(!this.on) return; const f = { Escape: () => this.vuelve(), ArrowLeft: () => this.pasa(-1), KeyA: () => this.pasa(-1), ArrowRight: () => this.pasa(1), KeyD: () => this.pasa(1), KeyR: () => this.gira(), Enter: () => this.confirma(), KeyE: () => this.confirma() }[e.code]; e.stopImmediatePropagation(); if(f) { e.preventDefault(); if(!e.repeat) f() } }, true)
    }
    acerca(k) { this.lejos = clamp(this.lejos * k, 12, Math.max(130, this.q.lejos ?? 0)) }

    // q: { titulo, texto, sitios: [{ x, z, rot }], i, ruta: [[x, z]], maqueta(sitio, giro) → objeto o función para quitarlo, gira, tala, si: 'Construir aquí', hacer(i, giro) → mensaje, lejos }
    abre(q)
    {
        if(this.on || !q.sitios.length) return; const view = this.paneles.view; this.paneles.close(); if(this.ui.overlay) return
        this.q = q; this.view = view; this.i = clamp(q.i ?? 0, 0, q.sitios.length - 1); this.cuarto = 0; this.fin = 0; this.giro = this.rig.yaw; this.alza = 0.95; this.lejos = q.lejos ?? 36; this.on = true; this.ui.overlay = 'plano'; this.ui.onOverlay?.(true); this.root.hidden = false; this.antes = this.rig.focus; this.rig.focus = this.focus
        this.marcas = new THREE.Group(); this.scene.add(this.marcas); this.pon(); this.coloca(); if(this.focus.lookAt.distanceTo(this.camera.position) > 260) this.rig.snap = true
    }
    suelo(x, z) { return this.player.terrain(x, z, 400) }
    cinta(P, ancho, tinta, cerrada = false)
    {
        // una raya pintada en el suelo, pegada al terreno
        const pos = [], idx = [], n = P.length; for(let i = 0; i < n; i++) { const a = P[cerrada ? (i + n - 1) % n : Math.max(0, i - 1)], b = P[cerrada ? (i + 1) % n : Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = -(b[1] - a[1]) / l * ancho / 2, v = (b[0] - a[0]) / l * ancho / 2; for(const s of [1, -1]) { const x = P[i][0] + u * s, z = P[i][1] + v * s; pos.push(x, this.suelo(x, z) + 0.14, z) } if(i < n - 1 || cerrada) { const k = i * 2, m = (i + 1) % n * 2; idx.push(k, m, k + 1, k + 1, m, m + 1) } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); this.tinta[tinta].forEach((m, k) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8 + k; this.marcas.add(o) })
    }
    cuadro(s, rot, tinta)
    {
        const c = Math.cos(rot), n = Math.sin(rot), at = (u, v) => [s.x + u * c + v * n, s.z - u * n + v * c], [a, b] = s.mide ?? LADO, L = []; for(const [u0, v0, u1, v1] of [[-a, -b, a, -b], [a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b]]) for(let k = 0; k < 7; k++) L.push(at(u0 + (u1 - u0) * k / 7, v0 + (v1 - v0) * k / 7)); this.cinta(L, tinta === 'si' ? 0.3 : 0.2, tinta, true)
        if(tinta === 'si' && this.q.maqueta && this.q.gira !== false) this.cinta([at(-0.9, b + 0.7), at(0, b + 1.6), at(0.9, b + 0.7)], 0.3, 'si') // hacia dónde mira la puerta
    }
    // el edificio en el solar elegido, las rayas y los botones
    pon()
    {
        this.limpia(); const { q, i } = this, s = q.sitios[i], rot = (s.rot ?? 0) + this.cuarto * Math.PI / 2
        if(q.ruta) this.cinta(q.ruta, q.anchura ?? 2.6, 'si'); else q.sitios.forEach((o, k) => { if(k !== i) this.cuadro(o, o.rot ?? 0, 'no') }); if(!q.ruta && !q.sinRaya) this.cuadro(s, rot, 'si')
        if(q.tala) { const B = this.bosque; this.talado = []; for(let a = Math.floor((s.x - 7) / 32); a <= Math.floor((s.x + 7) / 32); a++) for(let b = Math.floor((s.z - 7) / 32); b <= Math.floor((s.z + 7) / 32); b++) { const k = a * 4096 + b, t = B.trees.get(k); if(t?.some(o => Math.hypot(o.x - s.x, o.z - s.z) <= 7)) { this.talado.push([k, t]); B.trees.set(k, t.filter(o => Math.hypot(o.x - s.x, o.z - s.z) > 7)) } } if(this.talado.length) B.at = null }
        const m = q.maqueta?.(s, rot); if(typeof m === 'function') this.quita = m; else if(m) { this.scene.add(m); this.quita = () => { m.removeFromParent(); m.traverse(o => { if(o.isInstancedMesh) o.dispose() }) } }
        const P = this.player.position, d = Math.hypot(s.x - P.x, s.z - P.z); this.titulo.textContent = q.titulo; this.texto.textContent = `${q.texto ? q.texto + ' ' : ''}${d < 12 ? 'Está donde tú.' : `Queda a ${this.paneles.way(s.x, s.z)} de ti.`}`
        const n = q.sitios.length, B = [['‹ Volver', () => this.vuelve(), 'no']]; if(n > 1) B.push(['←', () => this.pasa(-1), ''], [`Solar ${i + 1} de ${n}`, () => this.pasa(1), ''], ['→', () => this.pasa(1), '']); if(q.maqueta && q.gira !== false) B.push(['Girar', () => this.gira(), '']); if(q.hacer) B.push([q.si ?? 'Construir aquí', () => this.confirma(), 'si'])
        this.botones.replaceChildren(...B.map(([t, f, c]) => { const b = el('button', c, t); b.type = 'button'; b.addEventListener('click', () => { b.blur(); f() }); return b })); this.ayuda.textContent = `Arrastra para mirar alrededor · rueda para acercar${n > 1 ? ' · pulsa un recuadro para elegirlo' : ''}${q.maqueta && q.gira !== false ? ' · R girar' : ''}${q.hacer ? ' · Intro construir' : ''} · Esc volver`
    }
    limpia() { this.quita?.(); this.quita = null; if(this.talado?.length) { for(const [k, t] of this.talado) this.bosque.trees.set(k, t); this.bosque.at = null } this.talado = null; if(this.marcas) { for(const o of [...this.marcas.children]) { o.geometry.dispose(); this.marcas.remove(o) } } }
    pasa(n) { const N = this.q.sitios.length; if(this.fin || N < 2) return; this.i = (this.i + n + N) % N; this.pon() }
    gira() { if(this.fin || !this.q.maqueta || this.q.gira === false) return; this.cuarto = (this.cuarto + 1) % 4; this.pon() }
    // se elige el solar que quede más cerca del dedo
    toca(x, y) { if(this.fin || this.q.sitios.length < 2) return; let best = -1, d = 110; this.q.sitios.forEach((s, k) => { const p = this.enPantalla(s.x, this.suelo(s.x, s.z), s.z), e = p ? Math.hypot(p[0] - x, p[1] - y) : 1e9; if(e < d) { d = e; best = k } }); if(best >= 0 && best !== this.i) { this.i = best; this.pon() } }
    enPantalla(x, y, z) { const p = this.v.set(x, y, z).project(this.camera); return p.z > 1 || p.z < -1 ? null : [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight] }
    confirma() { if(this.fin || !this.q.hacer) return; const i = this.i, g = this.cuarto; this.limpia(); const t = this.q.hacer(i, g); if(t) this.ui.toast(t); this.botones.replaceChildren(); this.ayuda.textContent = ''; this.fin = 1.7 } // un momento para ver cómo empieza la obra
    vuelve()
    {
        if(!this.on) return; this.limpia(); this.marcas.removeFromParent(); this.on = false; this.root.hidden = true; if(this.rig.focus === this.focus) this.rig.focus = this.antes ?? null; if(this.camera.position.distanceTo(this.player.position) > 220) this.rig.snap = true
        this.ui.overlay = null; this.ui.onOverlay?.(false); if(this.view) this.paneles.open(this.view)
    }
    coloca()
    {
        const s = this.q.sitios[this.i], c = Math.cos(this.alza) * this.lejos, y = this.suelo(s.x, s.z), F = this.focus; const b = this.lejos * 0.15, bx = Math.sin(this.giro) * b, bz = Math.cos(this.giro) * b; F.lookAt.set(s.x + bx, y + 1.2, s.z + bz); F.position.set(s.x + bx + Math.sin(this.giro) * c, y + 1.2 + Math.sin(this.alza) * this.lejos, s.z + bz + Math.cos(this.giro) * c); F.position.y = Math.max(F.position.y, this.suelo(F.position.x, F.position.z) + 6); this.eye.set(s.x, y, s.z)
    }
    update(dt)
    {
        if(!this.on) return; if(this.ui.overlay !== 'plano') return this.vuelve(); this.coloca(); if(this.fin && (this.fin -= dt) <= 0) return this.vuelve()
        const p = this.player.position, a = this.enPantalla(p.x, p.y + 2.2, p.z), s = this.q.sitios[this.i], b = this.fin ? null : this.enPantalla(s.x, this.suelo(s.x, s.z) + (this.q.alto ?? 8), s.z); for(const [e, q] of [[this.tu, a], [this.aqui, b]]) { e.hidden = !q; if(q) e.style.transform = `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px) translate(-50%, -100%)` }
    }
}
