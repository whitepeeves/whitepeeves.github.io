import { GRID, height, coast, agua, sample, aridity, coldness, golden, autumn, marsh, redwood, ashes, eternal, MAPA } from '../world/wild.js'
import { border } from '../world/bounds.js'
import { coastZ } from '../world/coast.js'
import { buildPaths } from '../world/shapes.js'
import { HOUSES, FIELDS, HAMLETS } from '../config.js'
import { RIVERS } from '../world/river.js'
import { TRAMOS, ESTACIONES, eje } from '../world/gran.js'

// El mapa de la isla: empieza en blanco y se va dibujando por donde uno pasa. Desde lo alto de un monte se ve, y se apunta, más lejos.
const PASO = 3, M = GRID.cell * PASO, W = Math.floor(GRID.w / PASO), H = Math.floor(GRID.h / PASO), CASILLA = 4, NW = Math.ceil(W / CASILLA), NH = Math.ceil(H / CASILLA), KEY = 'mundo3d.isla.mapa'
const $ = (s) => document.querySelector(s), mez = (a, b, t) => a + (b - a) * t, LIENZO = '#e9dcbc'
export class Mapa
{
    constructor({ ui })
    {
        this.ui = ui; this.visto = new Uint8Array(NW * NH); this.lee(); this.plano = this.pinta(); this.niebla = document.createElement('canvas'); this.niebla.width = NW; this.niebla.height = NH; this.vela()
        this.chico = $('#minimap canvas'); this.grande = $('#map canvas'); this.open = false; this.z = 1; this.cx = 0; this.cz = 0; this.clock = 0; this.cambia = false; { const n = $('#minimap i'); n.style.top = '-9px' } $('#minimap').addEventListener('click', () => this.toggle()); $('#map p').innerHTML = 'Rueda: zoom · arrastra para moverte · M cierra · se dibuja solo por donde pasas · <b class="k4"></b> tienda · <b class="k3"></b> mina · <b class="k5"></b> en venta · <b class="k6"></b> tuyo · <b class="k7"></b> globos'; this.escucha()
    }
    // el papel: color de cada tierra con su sombra
    pinta()
    {
        const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data, cw = (GRID.w - 1) / 2 + 1, at = (i, j) => height[Math.min(GRID.h - 1, j * PASO) * GRID.w + Math.min(GRID.w - 1, i * PASO)]
        const T = { prado: [150, 170, 112], arido: [201, 142, 98], frio: [214, 222, 226], oro: [205, 184, 108], otono: [186, 128, 76], charca: [126, 140, 98], rojo: [98, 124, 84], ceniza: [98, 90, 88], nieve: [240, 243, 246], roca: [150, 140, 126] }, k = [0, 0, 0], a = (q, t) => { for(let n = 0; n < 3; n++) k[n] = mez(k[n], q[n], t) }
        for(let j = 0; j < H; j++) for(let i = 0; i < W; i++)
        {
            const y = at(i, j), o = (j * W + i) * 4, x = GRID.x0 + i * M, z = GRID.z0 + j * M, e = Math.min(cw - 1, i * PASO >> 1) + (j * PASO >> 1) * cw, mar = coast[e] < 0
            if(mar) { const f = Math.max(0, Math.min(1, -coast[e] / 90)); d[o] = mez(158, 104, f); d[o + 1] = mez(186, 146, f); d[o + 2] = mez(184, 164, f); d[o + 3] = 255; continue }
            if(agua[e]) { d[o] = 112; d[o + 1] = 158; d[o + 2] = 178; d[o + 3] = 255; continue }
            k[0] = T.prado[0]; k[1] = T.prado[1]; k[2] = T.prado[2]; a(T.oro, golden(x, z)); a(T.otono, autumn(x, z) * 0.8); a(T.rojo, redwood(x, z) * 0.85); a(T.charca, marsh(x, z)); a(T.arido, aridity(x, z)); a(T.frio, coldness(x, z) * 0.8); a(T.ceniza, ashes(x, z))
            const sx = (i ? at(i - 1, j) : y) - at(Math.min(W - 1, i + 1), j), sz = (j ? at(i, j - 1) : y) - at(i, Math.min(H - 1, j + 1)), s = Math.hypot(sx, sz) / (2 * M); a(T.roca, Math.min(0.7, Math.max(0, s - 0.45) * 1.4)); a(T.nieve, eternal(x, z, y)); const luz = Math.max(0.55, Math.min(1.28, 1 - (sx + sz) / (2 * M) * 0.55)); for(let n = 0; n < 3; n++) d[o + n] = Math.min(255, k[n] * luz); d[o + 3] = 255
        }
        g.putImageData(im, 0, 0); return c
    }
    // lo que aún no se ha visto, tapado
    vela() { const g = this.niebla.getContext('2d'), im = g.createImageData(NW, NH), c = [233, 220, 188]; for(let k = 0; k < NW * NH; k++) { im.data[k * 4] = c[0]; im.data[k * 4 + 1] = c[1]; im.data[k * 4 + 2] = c[2]; im.data[k * 4 + 3] = this.visto[k] ? 0 : 255 } g.putImageData(im, 0, 0) }
    descubre(x, z, r)
    {
        const u = (x - GRID.x0) / M / CASILLA, v = (z - GRID.z0) / M / CASILLA, q = r / M / CASILLA; let n = 0; for(let j = Math.max(0, Math.floor(v - q)); j <= Math.min(NH - 1, v + q); j++) for(let i = Math.max(0, Math.floor(u - q)); i <= Math.min(NW - 1, u + q); i++) { const k = j * NW + i; if(!this.visto[k] && Math.hypot(i + 0.5 - u, j + 0.5 - v) < q) { this.visto[k] = 1; n++ } }
        if(n) { this.vela(); this.cambia = true } return n
    }
    get parte() { let n = 0, t = 0; const cw = (GRID.w - 1) / 2 + 1; for(let j = 0; j < NH; j += 2) for(let i = 0; i < NW; i += 2) { const e = Math.min((GRID.h - 1) / 2, j * CASILLA * PASO >> 1) * cw + Math.min(cw - 1, i * CASILLA * PASO >> 1); if(coast[e] < 0) continue; t++; n += this.visto[j * NW + i] } return n / t }
    guarda() { if(!this.cambia) return; this.cambia = false; const out = []; let k = 0; while(k < this.visto.length) { const v = this.visto[k]; let n = 1; while(this.visto[k + n] === v) n++; out.push(n.toString(36)); k += n } try { localStorage.setItem(KEY, this.visto[0] + '|' + out.join()) } catch { /* sin almacenamiento */ } }
    lee() { try { const [a, l] = (localStorage.getItem(KEY) ?? '').split('|'); if(!l) return; let v = +a, k = 0; for(const n of l.split(',')) { const m = parseInt(n, 36); if(!(m > 0)) return; if(v) this.visto.fill(1, k, k + m); k += m; v = 1 - v } } catch { /* sin almacenamiento */ } }

    toggle() { const u = this.ui; if(this.open) { this.open = false; this.q = this.sel = null; if(this.caja) this.caja.hidden = true; $('#map').hidden = true; u.overlay = null; u.onOverlay?.(false) } else { if(u.overlay) return; this.open = true; u.overlay = 'mapa'; $('#map').hidden = false; u.onOverlay?.(true); this.z = Math.max(this.minimo(), 0.8); if(this.yo) { this.cx = this.yo.x; this.cz = this.yo.z } this.dibuja() } }
    // elegir un punto del mapa: q = { titulo, ayuda, si, sitios: [{ x, z, n }], de, mira(x, z, sitio) → { t, no }, hacer(x, z, sitio) }
    elige(q)
    {
        if(this.ui.overlay) return; this.toggle(); if(!this.open) return; this.q = q; this.sel = null; this.z = this.minimo() * 1.02; this.cx = GRID.x0 + W * M / 2; this.cz = GRID.z0 + H * M / 2
        const d = this.caja ??= $('#map section').appendChild(Object.assign(document.createElement('div'), { className: 'elegir' })); d.hidden = false; this.rotula(); this.dibuja()
    }
    rotula()
    {
        const q = this.q, d = this.caja, e = (t, x) => Object.assign(document.createElement(t), { textContent: x }), s = this.sel, n = document.createElement('nav'), no = e('button', 'Dejarlo'), si = e('button', q.si); no.type = si.type = 'button'; si.className = 'si'; si.disabled = !s || !!s.no; no.addEventListener('click', () => this.toggle()); si.addEventListener('click', () => { const k = this.sel, g = this.q; if(!k || k.no) return; this.toggle(); const t = g.hacer(k.x, k.z, k.g); if(t) this.ui.toast(t) }); n.append(no, si); const t = e('p', s ? s.no ?? s.t : q.ayuda); t.className = s?.no ? 'mal' : ''; d.replaceChildren(e('b', q.titulo), t, n)
    }
    toca(px, py) { const c = this.grande, r = c.getBoundingClientRect(), f = M / this.z; let x = this.cx + (px - r.left - r.width / 2) * f, z = this.cz + (py - r.top - r.height / 2) * f, g = null, d = 18 * f; for(const s of this.q.sitios ?? []) { const e = Math.hypot(s.x - x, s.z - z); if(e < d) { d = e; g = s } } if(g) { x = g.x; z = g.z } this.sel = { x, z, g, ...this.q.mira(x, z, g) }; this.rotula(); this.dibuja() }
    minimo() { const c = this.grande; return Math.min(c.clientWidth / W, c.clientHeight / H) || 0.4 }
    zoom(f, x = this.grande.clientWidth / 2, y = this.grande.clientHeight / 2) { const c = this.grande, z = Math.max(this.minimo(), Math.min(14, this.z * f)), dx = x - c.clientWidth / 2, dy = y - c.clientHeight / 2; this.cx += dx * M * (1 / this.z - 1 / z); this.cz += dy * M * (1 / this.z - 1 / z); this.z = z; this.dibuja() }
    escucha()
    {
        const c = this.grande; let drag = null; c.addEventListener('wheel', e => { e.preventDefault(); const r = c.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top) }, { passive: false }); let en = null; c.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; en = [e.clientX, e.clientY] }); addEventListener('pointerup', e => { if(drag && en && this.open && this.q && Math.hypot(e.clientX - en[0], e.clientY - en[1]) < 6) this.toca(e.clientX, e.clientY); drag = null }); addEventListener('pointercancel', () => { drag = null })
        c.addEventListener('pointermove', e => { if(!drag) return; this.cx -= (e.clientX - drag[0]) * M / this.z; this.cz -= (e.clientY - drag[1]) * M / this.z; drag = [e.clientX, e.clientY]; this.dibuja() })
        const act = { mas: () => this.zoom(1.6), menos: () => this.zoom(1 / 1.6), yo: () => { this.cx = this.yo.x; this.cz = this.yo.z; this.z = Math.max(this.z, 3); this.dibuja() }, todo: () => { this.z = this.minimo(); this.cx = GRID.x0 + W * M / 2; this.cz = GRID.z0 + H * M / 2; this.dibuja() }, cerrar: () => this.toggle() }
        for(const b of document.querySelectorAll('#map [data-map]')) b.addEventListener('click', () => { b.blur(); act[b.dataset.map]?.() }); addEventListener('keydown', e => { if(!this.open) return; const k = { KeyM: 'cerrar', Space: 'yo' }[e.code] ?? { '+': 'mas', '-': 'menos' }[e.key]; if(!k) return; e.preventDefault(); e.stopImmediatePropagation(); act[k]() }, true)
    }
    // dibuja una vista centrada en (cx, cz) a z píxeles por celda
    vista(g, w, h, cx, cz, z, giro, chico)
    {
        g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = LIENZO; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); if(giro) g.rotate(giro); g.scale(z / M, z / M); g.translate(-cx, -cz); g.imageSmoothingEnabled = true; const { x0, z0 } = GRID; g.drawImage(this.plano, x0, z0, W * M, H * M)
        const px = M / z, D = this.datos, cerca = Math.hypot(cx - 190, cz + 20) < 1200 + w * px; g.lineCap = g.lineJoin = 'round'
        g.strokeStyle = '#b08d5c'; g.lineWidth = Math.max(2.4, px * 1.3); g.beginPath(); for(const l of MAPA.caminos) { let on = false; for(let i = 0; i < l.length; i++) { if(chico && Math.abs(l[i][0] - cx) + Math.abs(l[i][1] - cz) > 900) { on = false; continue } on ? g.lineTo(l[i][0], l[i][1]) : g.moveTo(l[i][0], l[i][1]); on = true } } g.stroke()
        if(cerca && z > 0.7)
        {
            // el valle no está en el mapa de alturas: su río y sus calles van aparte
            this.calles ??= buildPaths(); g.strokeStyle = '#c2a274'; g.lineWidth = Math.max(3, px); g.beginPath(); for(const q of this.calles) q.points.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); if(D?.rios) { g.strokeStyle = g.fillStyle = '#6f9fb4'; for(const r of D.rios) { g.lineWidth = 9; g.beginPath(); r.forEach((p, i) => i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)); g.stroke(); for(const p of r) if(p.w > 7) { g.beginPath(); g.arc(p.x, p.z, p.w, 0, 7); g.fill() } } }
            g.fillStyle = '#d3b45e'; for(const f of FIELDS) g.fillRect(f.x - f.w / 2, f.z - f.d / 2, f.w, f.d); g.fillStyle = '#7c4a30'; for(const q of HOUSES) g.fillRect(q.x - 4.5, q.z - 4.5, 9, 9)
        }
        g.imageSmoothingEnabled = true; if(this.q && !chico) g.globalAlpha = 0.72 // el globero tiene su propio mapa: se intuye lo que aún no se ha visto
        g.drawImage(this.niebla, x0, z0, NW * CASILLA * M, NH * CASILLA * M); g.globalAlpha = 1
        // Iron Bay y las casas de tus pueblos, según se van levantando
        if(this.casas && z > 0.7) for(const q of this.casas) { if(Math.abs(q.x - cx) + Math.abs(q.z - cz) > 1600) continue; g.save(); g.translate(q.x, q.z); g.rotate(-q.rot); g.fillStyle = q.c; g.fillRect(-q.hw, -q.hd, q.hw * 2, q.hd * 2); g.restore() }
        // el ferrocarril: a trazos lo que falta, en rojo la obra y con traviesas lo abierto
        const F = this.ferro; if(F && z > 0.6)
        {
            const L = this.lineas ??= TRAMOS.map(t => { const l = []; for(let s = t.a.s; s < t.b.s; s += 9) { const p = eje(s); l.push([p.x, p.z]) } l.push([t.b.x, t.b.z]); return l }), w = Math.max(3, 3 * px), traza = (l, a, c, d = []) => { g.beginPath(); l.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.lineCap = 'butt'; g.lineWidth = a; g.strokeStyle = c; g.setLineDash(d); g.stroke(); g.setLineDash([]) }
            TRAMOS.forEach((t, i) => { const p = F.state(i), l = L[i]; if(p?.[0] >= 1) { traza(l, w, '#2f3f55'); traza(l, w * 0.55, '#f3ead2', [w * 2, w * 2]); return } if(chico && !p) return; traza(l, w * 0.5, 'rgba(47,63,85,.7)', [w * 1.6, w * 1.8]); if(p) { const n = Math.max(2, Math.round(l.length * p[0])); traza(p[3] ? l.slice(0, n) : l.slice(-n), w, '#b32018') } })
            if(!chico || F.works.length || F.done.length) for(const [i, e] of ESTACIONES.entries()) { const on = F.isOpen(i) || F.isOpen(i - 1); g.beginPath(); g.arc(e.x, e.z, (on ? 4.5 : 3) * px, 0, 7); g.fillStyle = on ? '#f3ead2' : '#c9bfa8'; g.fill(); g.lineWidth = 1.5 * px; g.strokeStyle = '#2f3f55'; g.stroke() }
            for(const m of F.trains) for(let i = 4; i >= 0; i--) { const q = m.on(-i * 15); g.beginPath(); g.arc(q.x, q.z, (i ? 2.2 : 4) * px, 0, 7); g.fillStyle = i ? '#7a1f1a' : '#1d1b1a'; g.fill() }
        }
        const punto = (x, z2, c, r = 4.5) => { g.beginPath(); g.arc(x, z2, r * px, 0, 7); g.fillStyle = c; g.fill(); g.lineWidth = 1.4 * px; g.strokeStyle = '#2b2118'; g.stroke() }; if(D) for(const q of D.puntos) if(!chico || Math.hypot(q.x - cx, q.z - cz) < w * px) { punto(q.x, q.z, q.c, chico ? 3.6 : 5); if(q.n && !chico) { g.font = `700 ${13 * px}px Georgia,serif`; g.textAlign = 'center'; g.lineWidth = 3.5 * px; g.strokeStyle = '#f3e8cd'; g.strokeText(q.n, q.x, q.z - 9 * px); g.fillStyle = '#3a2414'; g.fillText(q.n, q.x, q.z - 9 * px) } }
        if(!chico && z > 2.2 && cerca) { g.font = `700 ${13 * px}px Georgia,serif`; g.textAlign = 'center'; g.lineWidth = 3.5 * px; for(const [n, x, y] of [['Refugio', 0, -30], ...HAMLETS.map(q => [q.name, q.x, q.z - 20])]) { g.strokeStyle = '#f3e8cd'; g.strokeText(n, x, y); g.fillStyle = '#3a2414'; g.fillText(n, x, y) } }
        if(D?.carros) for(const q of D.carros) punto(q.x, q.z, '#a8713a', 3.4)
        if(!chico && this.q) { const { q, sel: s } = this, de = q.de; for(const o of q.sitios ?? []) { g.beginPath(); g.arc(o.x, o.z, 10 * px, 0, 7); g.lineWidth = 2.5 * px; g.strokeStyle = '#7a2f8a'; g.stroke() } if(s) { g.setLineDash([9 * px, 7 * px]); g.lineWidth = 3 * px; g.strokeStyle = s.no ? '#a8301c' : '#7a2f8a'; g.beginPath(); if(de) g.moveTo(de.x, de.z); else g.moveTo(s.x, s.z); g.lineTo(s.x, s.z); g.stroke(); g.setLineDash([]); punto(s.x, s.z, s.no ? '#a8301c' : '#7a2f8a', 7) } }
        if(D?.meta) punto(D.meta.x, D.meta.z, '#e0482e', chico ? 5 : 7)
        const y = this.yo; if(y) { g.save(); g.translate(y.x, y.z); g.rotate(-y.r + Math.PI); g.scale(px, px); g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.6); g.lineTo(-6.5, 7); g.closePath(); g.fillStyle = '#c8371f'; g.fill(); g.lineWidth = 1.8; g.strokeStyle = '#fff6e0'; g.stroke(); g.restore() }
    }
    ajusta(c) { const k = Math.min(2, devicePixelRatio), w = Math.round(c.clientWidth * k), h = Math.round(c.clientHeight * k); if(c.width !== w || c.height !== h) { c.width = w; c.height = h } return k }
    dibuja() { const c = this.grande, k = this.ajusta(c); if(c.width) this.vista(c.getContext('2d'), c.width, c.height, this.cx, this.cz, this.z * k, 0, false); const q = $('#map .donde'); if(q) q.textContent = `Has recorrido el ${(this.parte * 100).toFixed(this.parte < 0.1 ? 1 : 0).replace('.', ',')} % de la isla` }
    update(dt, J)
    {
        if((this.clock += dt) < 0.1) return; this.clock = 0; const p = J.player.position, valle = border(p.x, p.z) < 0 && p.z < coastZ(p.x); this.yo = { x: p.x, z: p.z, r: J.player.heading }
        if(!this.last || Math.hypot(p.x - this.last.x, p.z - this.last.z) > 14) { this.last = { x: p.x, z: p.z }; const alto = valle ? 0 : Math.max(0, p.y - Math.min(sample(p.x + 300, p.z), sample(p.x - 300, p.z), sample(p.x, p.z + 300), sample(p.x, p.z - 300))); this.descubre(p.x, p.z, 190 + Math.min(700, alto * 4)) }
        if((this.lento = (this.lento ?? 0) - 1) < 0) { this.lento = 10; this.ferro = J.ferro.ready ? J.ferro : null; { const D = J.pueblos; this.casas = D.mios.flatMap(s => s.lotes ? D.de(s.id).casas.flatMap(c => { const l = D.lote(s, c); if(!l || c.t === 'tranvia') return []; const m = l.hw ? l : D.mide(c.t); return [{ x: l.x, z: l.z, rot: D.giro(s, c), hw: m.hw, hd: m.hd, c: c.p < 1 ? '#d8a24a' : c.t === 'calles' ? 'rgba(200,190,170,.8)' : c.t === 'plaza' ? '#d9cdb2' : c.t === 'muelle' ? '#a39c8e' : '#8a4a32' }] }) : []).sort((a, b) => b.hw * b.hd - a.hw * a.hd) } const v = J.vida; this.datos = { carros: J.caravanas?.ready ? J.caravanas.puntos() : [], rios: RIVERS, meta: J.encargos.meta, puntos: [...J.trabajos.shops.map(s => ({ x: s.x, z: s.z, c: '#b5402c' })), ...J.trabajos.sites.filter(s => s.tipo === 'mina').map(s => ({ x: s.x, z: s.z, c: '#f0c030' })), ...J.tierras.lots.map(l => ({ x: l.x, z: l.z, c: v.parcelas[l.id] ? '#3f8f4a' : '#2f78c4' })), ...J.talleres.list.filter(t => v.talleres[t.id]).map(t => ({ x: t.x, z: t.z, c: '#3f8f4a' })), ...J.pueblos.sitios.filter(s => !s.hogar && J.pueblos.visto(s.id)).map(s => ({ x: s.x, z: s.z, c: J.pueblos.de(s.id) ? '#3f8f4a' : '#e9dcbc', n: s.nombre })), ...J.globos.lista.map(g => ({ x: g.x, z: g.z, c: g.p >= 1 ? '#8a3f9c' : '#cbb0d2' })), ...(J.pueblos.d.globo ? [{ x: J.pueblos.d.globo.x, z: J.pueblos.d.globo.z, c: '#8a3f9c', n: 'Tu globo' }] : []), ...(v.caballo ? [{ x: v.caballo.x, z: v.caballo.z, c: '#7a4a24' }] : [])].filter(q => Number.isFinite(q.x)) } }
        if(!this.ui.isOpen) { const c = this.chico, k = this.ajusta(c); if(c.width) this.vista(c.getContext('2d'), c.width, c.height, p.x, p.z, 7.5 * k, 0, true) }
    }
}
