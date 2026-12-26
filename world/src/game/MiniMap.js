import { FIELDS, HOUSES, HAMLETS, STATION, CABIN, CASTLE, PENS, LAKE_JETTY, TUNNELS, LINES, CITY } from '../config.js'
import { buildPaths, lineSamples, halts } from '../world/shapes.js'
import { RIVERS } from '../world/river.js'
import { coastZ, SAND } from '../world/coast.js'
import { sample, shore, valley, aridity, autumn, golden, coldness, ashes, TRAILS, OLD_TRAILS, BRIDGES, PONDS, SUMMITS, marsh, redwood, MESAS, CANYON, gorgeX, VOLCANO, pad } from '../world/wild.js'
import { AVENUE } from '../world/avenue.js'
import { loopAt, LAP, LOTS } from '../world/City.js'
import { MINAS } from '../world/bocaminas.js'
import { QUAY } from '../world/island.js'
import { TRAMOS, ESTACIONES, eje } from '../world/gran.js'
import { RUTAS, tramo } from '../world/calzada.js'

// Mapa dibujado como un plano antiguo: un recorte redondo que gira con la cámara y, con la tecla M, entero.
const X0 = -1850, Z0 = -2820, WIDE = 4140, HIGH = 3020, K = 0.95 // píxeles por metro
const CROPS = { wheat: '#d9b75a', corn: '#a9b04a', sunflower: '#e2b32e', garden: '#7f9b4a', lavender: '#9a83c9', vine: '#7d9a4c', orchard: '#a7bf73' }
const $ = (s) => document.querySelector(s)

export class MiniMap
{
    constructor({ ui })
    {
        this.ui = ui; this.sheet = this.draw()
        this.small = $('#minimap canvas'); this.big = $('#map canvas'); this.open = false; this.clock = 0
        this.z = 1; this.ox = 0; this.oy = 0; this.fit = 1 // vista del mapa grande: píxeles de pantalla por píxel del plano
        $('#minimap').addEventListener('click', () => this.toggle())
        this.listen()
    }

    // rueda, arrastre, pellizco, botones y teclas del mapa grande
    listen()
    {
        const c = this.big, fingers = new Map(), at = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
        c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), ...at(e)) }, { passive: false })
        c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)) })
        c.addEventListener('pointermove', (e) =>
        {
            const was = fingers.get(e.pointerId); if(!was) return
            const now = at(e), other = [...fingers].find(q => q[0] !== e.pointerId)?.[1]; fingers.set(e.pointerId, now)
            if(!other) return this.pan(now[0] - was[0], now[1] - was[1])
            const d = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]); this.pan((now[0] - was[0]) / 2, (now[1] - was[1]) / 2)
            if(d(was) > 8) this.zoomAt(d(now) / d(was), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2)
        })
        for(const type of ['pointerup', 'pointercancel']) c.addEventListener(type, (e) => fingers.delete(e.pointerId))
        c.addEventListener('dblclick', (e) => this.zoomAt(2, ...at(e)))
        const mid = () => [c.clientWidth / 2, c.clientHeight / 2]
        const act = { mas: () => this.zoomAt(1.6, ...mid()), menos: () => this.zoomAt(1 / 1.6, ...mid()), yo: () => this.centre(Math.max(this.z, this.fit * 3.5)), todo: () => this.zoomAt(this.fit / this.z, ...mid()), cerrar: () => this.toggle() }
        for(const b of document.querySelectorAll('#map [data-map]')) b.addEventListener('click', () => { b.blur(); act[b.dataset.map]() })
        addEventListener('keydown', (e) =>
        {
            if(!this.open) return
            const key = e.code === 'KeyM' ? 'cerrar' : e.key === '+' ? 'mas' : e.key === '-' ? 'menos' : e.code === 'Space' ? 'yo' : null
            if(!key) return
            e.preventDefault(); e.stopImmediatePropagation(); if(!e.repeat || key === 'mas' || key === 'menos') act[key]()
        }, true)
    }

    // no deja sacar el plano de la ventana; si cabe entero, va centrado
    clamp()
    {
        const w = this.big.clientWidth, h = this.big.clientHeight, sw = this.sheet.width * this.z, sh = this.sheet.height * this.z
        this.ox = sw <= w ? (w - sw) / 2 : Math.min(0, Math.max(w - sw, this.ox))
        this.oy = sh <= h ? (h - sh) / 2 : Math.min(0, Math.max(h - sh, this.oy))
    }

    pan(dx, dy) { this.ox += dx; this.oy += dy; this.clamp(); this.redraw() }

    zoomAt(f, x, y)
    {
        const z = Math.min(this.fit * 11, Math.max(this.fit, this.z * f)), k = z / this.z
        this.ox = x - (x - this.ox) * k; this.oy = y - (y - this.oy) * k; this.z = z; this.clamp(); this.redraw()
    }

    // un mapa del tesoro, recortado del plano de la isla
    tesoro(secretos, i) { return secretos.plano(i, this.sheet, X0, Z0, K) }

    centre(z)
    {
        const p = this.view?.player.position; if(!p) return
        this.z = z; this.ox = this.big.clientWidth / 2 - (p.x - X0) * K * z; this.oy = this.big.clientHeight / 2 - (p.z - Z0) * K * z; this.clamp(); this.redraw()
    }

    redraw() { if(this.open && !this.pending) this.pending = requestAnimationFrame(() => { this.pending = 0; if(this.open) this.drawBig() }) }

    draw()
    {
        const c = document.createElement('canvas'); c.width = WIDE * K; c.height = HIGH * K
        const g = c.getContext('2d')
        // relieve: pradera, montes sombreados, arena y mar
        const s = 4, w = Math.ceil(WIDE / s), h = Math.ceil(HIGH / s), img = g.createImageData(w, h), H = new Float32Array(w * h)
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) { const x = X0 + i * s, z = Z0 + j * s; H[j * w + i] = valley(x, z) ? 0 : sample(x, z) }
        const blend = (a, b, t) => a.map((v, q) => v + (b[q] - v) * t)
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
        {
            const x = X0 + i * s, z = Z0 + j * s, k = j * w + i, inland = valley(x, z) ? coastZ(x) - z : shore(x, z), y = H[k]
            const light = 1 + Math.max(-0.42, Math.min(0.36, ((H[Math.min(H.length - 1, k + 1)] - y) + (H[Math.min(H.length - 1, k + w)] - y)) * -0.05))
            let col = y > 1.5 ? [150, 170, 108] : [184, 198, 134]
            col = blend(col, [196, 128, 88].map((v, q) => y > 9 ? v : [233, 205, 156][q]), aridity(x, z)); col = blend(col, [206, 150, 92], autumn(x, z) * 0.75); col = blend(col, [214, 200, 134], golden(x, z) * 0.7); col = blend(col, [234, 238, 240], coldness(x, z) * 0.85); col = blend(col, [112, 104, 100], ashes(x, z) * 0.85)
            col = blend(col, [128, 146, 104], marsh(x, z) * 0.6); col = blend(col, [126, 142, 92], redwood(x, z) * 0.55); if(x > 1150) col = blend(col, [218, 204, 142], Math.min(1, (x - 1150) / 120) * 0.6 * (1 - aridity(x, z)))
            if(aridity(x, z) < 0.5) { col = blend(col, [168, 158, 134], Math.min(1, Math.max(0, (y - 22) / 30))); col = blend(col, [244, 242, 236], Math.min(1, Math.max(0, (y - 72) / 26)) * (1 - ashes(x, z))) }
            if(inland < SAND && y < 2) col = blend(col, [232, 214, 166], Math.min(1, (SAND - inland) / 8)); if(inland < 0) col = [118, 164, 176].map(v => v - Math.min(34, -inland * 0.5))
            for(let q = 0; q < 3; q++) img.data[k * 4 + q] = col[q] * light
            img.data[k * 4 + 3] = 255
        }
        const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(img, 0, 0)
        this.relief = tmp; this.reliefSize = [w * s * K, h * s * K]
        this.paint(g)
        this.names = [...HAMLETS.map(q => [q.name, q.x, q.z - 26]), ['Refugio', CABIN.x, CABIN.z - 12], ['Coyote Junction', STATION.x, STATION.z + 27], [CITY.name, CITY.x + 20, CITY.z + 40], ...ESTACIONES.map(e => [e.name, e.x, e.z - 16]), ...halts().filter(h => h.line === 1 && !h.own).map(h => [h.name, h.x + h.nx * 12, h.z + h.nz * 12]), ['Calle Mayor', AVENUE.x, AVENUE.z + 27], ['Lago Espejo', 337, -46], ['Las Dunas', 342, -533], ...PONDS.map(q => [q.name, q.x, q.z + 4]), ['Refugio del Puerto', pad('refugio').x - 34, pad('refugio').z - 6], ['Mirador', pad('mirador').x, pad('mirador').z - 10], ['Ermita', pad('ermita').x, pad('ermita').z - 14], ...MINAS.map(m => [m.nombre, m.x, m.z - 12]), ['Menhires', pad('menhires').x, pad('menhires').z - 20], ['Faro del Norte', pad('faro del norte').x + 60, pad('faro del norte').z], ['Puerto Viejo', pad('puerto oeste').x, pad('puerto oeste').z + 26], ['Cala Azul', pad('cala').x, pad('cala').z - 20], ['El Volcán', VOLCANO.x, VOLCANO.z - 50], ['Bosque Rojo', -560, -660], ['Sierra Blanca', 420, -1960], ...BRIDGES.map(b => [b.name, (b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2 + 14]), ['Gran Cañón', 1640, -2090], ['Río Colorado', 1880, -1890], ['Bosque de las Secuoyas', -820, -1780], ['Bahía del Norte', -300, -1330], ...SUMMITS.map(q => [q.name + ' ▲', q.x, q.z - 8]), ['Barranco Rojo', CANYON.x - 40, -640], ['La Cañada', gorgeX(-290) + 26, -300], ['El Arco', 372, -626], ['Mesetas Rojas', MESAS[0].x, MESAS[0].z], ...TUNNELS.map(t => [t.name, t.x, -330]), ['Castillo', CASTLE.x, CASTLE.z - 20], ['Playa', 20, 140], ['Cascada', -59, -188], ['Faro', -98, 138]]
        return c
    }

    paint(g)
    {
        g.imageSmoothingEnabled = true; g.drawImage(this.relief, 0, 0, ...this.reliefSize)
        const X = (x) => (x - X0) * K, Z = (z) => (z - Z0) * K
        const line = (pts, width, color, dash = []) => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.lineWidth = width * K; g.strokeStyle = color; g.setLineDash(dash); g.stroke(); g.setLineDash([]) }
        g.lineCap = g.lineJoin = 'round'
        for(const f of [...FIELDS, ...PENS.map(p => ({ ...p, crop: 'pen' }))]) { g.fillStyle = CROPS[f.crop] ?? '#b59c6b'; g.fillRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), f.w * K, f.d * K); g.strokeStyle = 'rgba(80,55,25,.45)'; g.lineWidth = 1.5; g.strokeRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), f.w * K, f.d * K) }
        for(const list of RIVERS) { const a = [], b = []; for(const p of list) { if(p.z > coastZ(p.x) + 4) break; a.push([p.x - p.tz * p.w, p.z + p.tx * p.w]); b.push([p.x + p.tz * p.w, p.z - p.tx * p.w]) } g.beginPath(); [...a, ...b.reverse()].forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); g.fillStyle = '#7fa9b4'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#5b8592'; g.stroke() }
        for(const q of PONDS) { g.beginPath(); g.ellipse(X(q.x), Z(q.z), q.r * K, q.r * 0.95 * K, 0, 0, 7); g.fillStyle = '#86b3bd'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#5b8b97'; g.stroke() }
        const roads = [...(this.roads ??= buildPaths()), ...TRAILS.map(t => ({ points: t.points.map(p => [p[0], p[1]]), r: t.r }))]
        for(const p of roads) line(p.points, p.r * 2 + 1.6, '#9a7b4c')
        for(const p of roads) line(p.points, p.r * 2, '#efdcae')
        for(const b of BRIDGES) { line([b.a, b.b], b.w + 2.4, '#5a3d22'); line([b.a, b.b], b.w, '#c79f68') }
        line([[AVENUE.x - 27, AVENUE.z], [AVENUE.x + 27, AVENUE.z]], 7, '#d8cdb8')
        LINES.forEach((_, k) => { const track = (this.tracks ??= [])[k] ??= lineSamples(k, 4).map(p => [p.x, p.z]); line(track, 2.6, k ? '#6b2f22' : '#3d3128'); line(track, 1.5, '#f3ead2', [7, 7]) })
        // por dentro del monte, la vía va punteada
        for(const t of TUNNELS) { const cut = [[t.x, t.z0], [t.x, t.z1]]; line(cut, 3.4, '#a3a37c'); line(cut, 2.2, '#4a3d30', [5, 9]); for(const z of [t.z0, t.z1]) line([[t.x - 5, z], [t.x + 5, z]], 2, '#4a3d30') }
        line([[LAKE_JETTY.x, LAKE_JETTY.z], [LAKE_JETTY.x + LAKE_JETTY.length, LAKE_JETTY.z]], 2.4, '#7a5a36')
        const roof = (x, z, w2, d, rot, color) => { g.save(); g.translate(X(x), Z(z)); g.rotate(-rot); g.fillStyle = color; g.strokeStyle = '#4a2f1c'; g.lineWidth = 1.5; g.fillRect(-w2 * K / 2, -d * K / 2, w2 * K, d * K); g.strokeRect(-w2 * K / 2, -d * K / 2, w2 * K, d * K); g.restore() }
        for(const q of HOUSES) roof(q.x, q.z, 9, 7, q.rot, '#b5563a')
        for(let k = 0; k < 4; k++) for(const e of [-1, 1]) roof(AVENUE.x - 22 + k * 14.8, AVENUE.z + e * 12.5, 9, 8, 0, '#b5563a')
        // Iron Bay: calles, vía del tranvía, muelle y edificios
        { const lap = o => Array.from({ length: 121 }, (_, i) => { const p = loopAt(i / 120 * LAP, o); return [p.x, p.z] }); g.fillStyle = '#ddd2ba'; g.fillRect(X(QUAY.x0), Z(86), (QUAY.x1 - QUAY.x0) * K, (QUAY.z - 86) * K); g.fillRect(X(QUAY.x1 - 1), Z(QUAY.z), 2.8 * K, 25 * K); g.fillRect(X(708), Z(8), 138 * K, 14 * K); g.fillRect(X(721.6), Z(22), 50 * K, 40 * K); g.fillRect(X(848), Z(8), 44 * K, 21 * K)
        line(lap(-1.3), 15.5, '#ddd2ba'); line(lap(-1.3), 8.8, '#b9ad97'); line(lap(0), 1.5, '#5a4a3a'); g.lineCap = 'butt'
        for(const [id, x, z, rot] of LOTS) { const [w, d, c] = { hotel: [16, 11, '#8a6a4a'], banco: [14, 11, '#a49a86'], almacen: [16, 12, '#9a5a42'], fabrica: [32, 14, '#8c4a38'], central: [20, 13, '#8c4a38'] }[id] ?? [10, 10, '#b5563a']; roof(x, z, w, d, rot, c) } roof(746, 51.4, 26, 15, 0, '#6f7f86'); roof(CITY.x, 2.6, 88, 12, 0, '#a04a34'); roof(CITY.x + 5.5, -20.2, 88, 34, 0, 'rgba(111,127,134,.55)'); roof(866.4, 17, 20, 18, 0, '#8c4a38'); roof(774, 115.1, 45, 7.4, 0, '#2c3036'); roof(722, 113.9, 21, 5.2, 0, '#3a6a5a'); for(const [x, z, r, c] of [[746, 33.5, 4.4, '#86b3bd'], [897, 53, 7.5, '#6f7f86']]) { g.beginPath(); g.arc(X(x), Z(z), r * K, 0, 7); g.fillStyle = c; g.fill(); g.stroke() } g.lineCap = 'round' }
        roof(CABIN.x, CABIN.z, 9, 8, 0, '#d0462c'); roof(STATION.x, STATION.z + 10.8, 56, 19, 0, '#6f7f86'); roof(STATION.x, STATION.z - 4, 41, 8, 0, '#b5563a'); roof(CASTLE.x, CASTLE.z, CASTLE.w, CASTLE.d, 0, '#8f8a80'); g.fillStyle = '#c9bfa8'; g.fillRect(X(CASTLE.x - 12), Z(CASTLE.z - 9), 24 * K, 18 * K)
    }

    toggle()
    {
        if(!this.open && (this.ui.overlay || !this.view)) return
        this.open = !this.open; $('#map').hidden = !this.open; this.clock = 9
        this.ui.overlay = this.open ? 'mapa' : null; this.ui.onOverlay?.(this.open)
        if(!this.open) return
        const c = this.big; this.fit = this.z = Math.min(c.clientWidth / this.sheet.width, c.clientHeight / this.sheet.height)
        this.centre(this.fit * 3.5) // se abre cerca, contigo en el centro
    }

    // el marcador de cada cosa que se mueve
    marks(g, scale, turn, { noPlayer, player, montura, encargos, train, baules, trabajos, vida, tierras, ferro, caminos, talleres })
    {
        const dot = (x, z, r, fill, ring = '#2b2118') => { g.beginPath(); g.arc((x - X0) * K * scale, (z - Z0) * K * scale, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = ring; g.stroke() }
        // baúles: los abiertos quedan apuntados; los cerrados solo se adivinan de cerca
        for(const b of baules?.list ?? []) if(b.done) dot(b.x, b.z, 3, '#d9a63c'); else if(Math.hypot(b.x - player.position.x, b.z - player.position.z) < 130) { dot(b.x, b.z, 6.5, '#ffe08a', '#7a4a12'); g.save(); g.translate((b.x - X0) * K * scale, (b.z - Z0) * K * scale); g.rotate(-turn); g.fillStyle = '#7a4a12'; g.font = '800 10px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 0.5); g.restore() }
        for(const s of trabajos?.sites ?? []) { if(s.tipo === 'mina') dot(s.x, s.z, 4.5, '#f0c030', '#5a3d00'); else if(s.tipo === 'tala') dot(s.x, s.z, 3.6, '#8a5a2c', '#f3ead2'); if(vida?.peones.includes(s.id)) dot(s.x, s.z, 3, '#3f8f4a', '#fff8e6') }
        const tag = (x, z, fill) => { const a = (x - X0) * K * scale, b = (z - Z0) * K * scale; g.save(); g.translate(a, b); g.rotate(-turn); g.beginPath(); g.moveTo(-5, 4.5); g.lineTo(-5, -0.5); g.lineTo(0, -5.5); g.lineTo(5, -0.5); g.lineTo(5, 4.5); g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#fff8e6'; g.stroke(); g.restore() }
        const goal = encargos?.meta; if(goal) { dot(goal.x, goal.z, 7 + Math.sin(performance.now() / 260) * 1.5, '#e0482a', '#fff6e0'); if(!noPlayer) { const dx = (goal.x - player.position.x) * K * scale, dz = (goal.z - player.position.z) * K * scale, l = Math.hypot(dx, dz); if(l > 74) { g.save(); g.translate((player.position.x - X0) * K * scale + dx / l * 68, (player.position.z - Z0) * K * scale + dz / l * 68); g.rotate(Math.atan2(dx, -dz)); g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 6); g.lineTo(-7, 6); g.closePath(); g.fillStyle = '#e0482a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff6e0'; g.stroke(); g.restore() } } }
        const c = montura?.vida.caballo, jaco = montura?.mio; if(c && jaco && !jaco.fuera && !player.montura) dot(jaco.x, jaco.z, 5, '#8a4a22', '#ffe9b0')
        for(const l of tierras?.lots ?? []) tag(l.x, l.z, vida.parcelas[l.id] ? '#3f8f4a' : '#2f78c4')
        for(const h of vida?.huertas ?? []) dot(h.x, h.z, 4, h.f === 4 ? '#e0b040' : '#6aa84a', '#fff8e6')
        for(const s of trabajos?.sites ?? []) if(vida?.fincas[s.id] !== undefined) dot(s.x, s.z, 5, '#3f8f4a', '#fff8e6')
        for(const s of trabajos?.shops ?? []) dot(s.x, s.z, 3.5, '#b5402c', '#fff8e6')
        // caminos mejorados: gris la grava, pardo el empedrado, rojizo el adoquín. Solo se rehacen cuando cambian
        if(caminos?.any)
        {
            if(this.paveAt !== caminos.version) { this.paveAt = caminos.version; this.pave = [1, 2, 3].map(() => new Path2D()); for(const r of RUTAS) { const l = vida.caminos[r.id]; if(!l) continue; for(let i = 0; i < l.length; i++) if(l[i]) { const path = this.pave[l[i] - 1], [a] = tramo(r, i); let e = i; while(l[e + 1] === l[i]) e++; const b = tramo(r, e)[1]; for(let s = Math.round(a); s <= b; s += 3) { const p = r.pts[Math.min(r.largo, s)]; path[s === Math.round(a) ? 'moveTo' : 'lineTo']((p[0] - X0) * K, (p[1] - Z0) * K) } i = e } } }
            g.save(); g.scale(scale, scale); this.pave.forEach((path, i) => { g.lineWidth = Math.max(2.2 * K, 2.4 / scale); g.strokeStyle = ['#8d8a80', '#6f665c', '#8a4a3a'][i]; g.stroke(path) }); g.restore()
        }
        for(const t of talleres?.list ?? []) tag(t.x, t.z, talleres.isOpen(t.id) ? '#3f8f4a' : '#c98a2a')
        // el Gran Ferrocarril: punteado lo que falta, en rojo la obra y con traviesas lo abierto
        if(ferro)
        {
            this.lines ??= TRAMOS.map(t => { const l = []; for(let s = t.a.s; s < t.b.s; s += 9) { const p = eje(s); l.push([p.x, p.z]) } l.push([t.b.x, t.b.z]); return l }); const px = scale * K
            const draw = (l, w, color, dash = []) => { g.beginPath(); l.forEach(([x, z], i) => i ? g.lineTo((x - X0) * px, (z - Z0) * px) : g.moveTo((x - X0) * px, (z - Z0) * px)); g.lineWidth = w; g.strokeStyle = color; g.setLineDash(dash); g.stroke(); g.setLineDash([]) }
            TRAMOS.forEach((t, i) => { const p = ferro.state(i), l = this.lines[i], w = Math.min(9, Math.max(1.6, 2.6 * px)); if(p?.[0] >= 1) { draw(l, w, '#2f3f55'); draw(l, w * 0.55, '#f3ead2', [w * 2.4, w * 2.4]) } else { draw(l, w * 0.6, 'rgba(47,63,85,.75)', [w * 1.5, w * 1.8]); if(p) { const n = Math.max(2, Math.round(l.length * p[0])); draw(p[3] ? l.slice(0, n) : l.slice(-n), w * 1.2, '#b32018') } } })
            ESTACIONES.forEach((e, i) => dot(e.x, e.z, ferro.isOpen(i) || ferro.isOpen(i - 1) ? 4 : 2.6, ferro.isOpen(i) || ferro.isOpen(i - 1) ? '#f3ead2' : '#c9bfa8', '#2f3f55'))
        }
        for(const m of [...train.trains ?? [], ...ferro?.trains ?? []]) for(let i = 4; i >= 0; i--) { const q = m.on ? m.on(-i * 15) : m.line.at(m.s - i * 15); dot(q.x, q.z, i ? 2.2 : 4, i ? '#7a1f1a' : '#1d1b1a', '#f5ecd6') }
        if(!noPlayer) { g.save(); g.translate((player.position.x - X0) * K * scale, (player.position.z - Z0) * K * scale); g.rotate(-player.heading + Math.PI)
        g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath(); g.fillStyle = '#e8432c'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff8e6'; g.stroke(); g.restore() }
    }

    update(view)
    {
        this.view = view
        if(++this.clock < 6) return // unas diez veces por segundo
        this.clock = 0
        const ratio = Math.min(2, devicePixelRatio), c = this.small, size = c.clientWidth
        if(size)
        {
            if(c.width !== size * ratio) c.width = c.height = size * ratio
            const g = c.getContext('2d'), p = view.player.position, zoom = 1.15 // píxeles de pantalla por píxel del plano
            g.setTransform(ratio, 0, 0, ratio, size * ratio / 2, size * ratio / 2)
            g.fillStyle = '#8fa377'; g.fillRect(-size, -size, size * 2, size * 2)
            g.rotate(view.yaw); g.translate(-(p.x - X0) * K * zoom, -(p.z - Z0) * K * zoom)
            g.drawImage(this.sheet, 0, 0, this.sheet.width * zoom, this.sheet.height * zoom)
            this.marks(g, zoom, view.yaw, view)
            $('#minimap i').style.transform = `rotate(${view.yaw}rad) translateY(${-size / 2 + 9}px) rotate(${-view.yaw}rad)`
        }
        if(this.open) this.drawBig()
    }

    drawBig()
    {
        const view = this.view, c = this.big, ratio = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight
        if(!w || !h) return
        if(c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) { c.width = Math.round(w * ratio); c.height = Math.round(h * ratio); this.fit = Math.min(w / this.sheet.width, h / this.sheet.height); this.z = Math.max(this.z, this.fit); this.clamp() }
        const g = c.getContext('2d'), k = this.z
        g.setTransform(ratio, 0, 0, ratio, 0, 0); g.fillStyle = '#4f808c'; g.fillRect(0, 0, w, h)
        g.save(); g.translate(this.ox, this.oy); g.scale(k, k); g.lineCap = g.lineJoin = 'round'; this.paint(g); g.restore()
        const p = view.player.position, me = [this.ox + (p.x - X0) * K * k, this.oy + (p.z - Z0) * K * k]
        g.save(); g.translate(this.ox, this.oy); this.marks(g, k, 0, { ...view, noPlayer: true }); g.restore()
        g.font = 'italic 700 14px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
        // los rótulos que se pisarían con otro, o que te taparían, se dejan fuera (al acercar salen)
        const taken = [[me[0], me[1] - 10, 46, 34]]
        for(const [name, x, z] of this.names)
        {
            const X = this.ox + (x - X0) * K * k, Y = this.oy + (z - Z0) * K * k
            if(X < -80 || X > w + 80 || Y < -20 || Y > h + 20) continue
            const half = g.measureText(name).width / 2 + 4
            if(taken.some(q => Math.abs(q[0] - X) < q[2] + half && Math.abs(q[1] - Y) < (q[3] ?? 9) + 9)) continue
            taken.push([X, Y, half]); g.lineWidth = 3.5; g.strokeStyle = 'rgba(250,243,222,.9)'; g.strokeText(name, X, Y); g.fillStyle = '#3a2a18'; g.fillText(name, X, Y)
        }
        this.me(g, me, view.player.heading)
        let near = null, best = 1e9; for(const [name, x, z] of this.names) { const d = Math.hypot(x - p.x, z - p.z); if(d < best && !name.endsWith('▲')) { best = d; near = name } }
        const where = `Estás ${best < 90 ? 'en' : 'cerca de'} ${near}`, out = $('#map .donde'); if(out.textContent !== where) out.textContent = where
    }

    // tú: siempre lo último que se dibuja, con un aro que late
    me(g, [x, y], heading)
    {
        const t = (performance.now() % 1400) / 1400
        g.beginPath(); g.arc(x, y, 12 + t * 22, 0, 7); g.lineWidth = 3; g.strokeStyle = `rgba(232,67,44,${1 - t})`; g.stroke()
        g.save(); g.translate(x, y); g.rotate(-heading + Math.PI)
        g.beginPath(); g.moveTo(0, -15); g.lineTo(11, 11); g.lineTo(0, 5.5); g.lineTo(-11, 11); g.closePath(); g.fillStyle = '#e8432c'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff8e6'; g.stroke(); g.restore()
        g.font = '800 12px system-ui, sans-serif'; const half = g.measureText('Estás aquí').width / 2 + 8
        g.beginPath(); g.roundRect(x - half, y - 44, half * 2, 20, 10); g.fillStyle = '#e8432c'; g.fill(); g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#fff8e6'; g.fillText('Estás aquí', x, y - 33.5)
    }
}
