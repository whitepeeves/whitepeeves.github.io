import { FIELDS, HOUSES, HAMLETS, STATION, CABIN, CASTLE, PENS, LAKE_JETTY, TUNNELS } from '../config.js'
import { buildPaths, trackSamples } from '../world/shapes.js'
import { RIVERS } from '../world/river.js'
import { coastZ, SAND } from '../world/coast.js'
import { border } from '../world/bounds.js'
import { mountainHeight, aridity, TRAILS, PONDS, PADS, MESAS, CANYON, GORGE, gorgeX } from '../world/wild.js'
import { AVENUE } from '../world/avenue.js'
import { PEAK, peakHeight, pathPoint } from '../world/terrain.js'

// Mapa dibujado como un plano antiguo: un recorte redondo que gira con la cámara y, con la tecla G, entero.
const X0 = -265, Z0 = -785, WIDE = 885, HIGH = 990, K = 2 // píxeles por metro
const CROPS = { wheat: '#d9b75a', corn: '#a9b04a', sunflower: '#e2b32e', garden: '#7f9b4a', lavender: '#9a83c9', vine: '#7d9a4c', orchard: '#a7bf73' }
const $ = (s) => document.querySelector(s)

export class MiniMap
{
    constructor()
    {
        this.sheet = this.draw()
        this.small = $('#minimap canvas'); this.big = $('#map canvas'); this.open = false; this.clock = 0
        $('#minimap').addEventListener('click', () => this.toggle())
        $('#map').addEventListener('click', () => this.toggle())
    }

    draw()
    {
        const c = document.createElement('canvas'); c.width = WIDE * K; c.height = HIGH * K
        const g = c.getContext('2d')
        // relieve: pradera, montes sombreados, arena y mar
        const s = 3, w = Math.ceil(WIDE / s), h = Math.ceil(HIGH / s), img = g.createImageData(w, h), H = new Float32Array(w * h)
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) { const x = X0 + i * s, z = Z0 + j * s; H[j * w + i] = border(x, z) > -20 || peakHeight(x, z) > 0 ? Math.max(mountainHeight(x, z), peakHeight(x, z)) : 0 }
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
        {
            const x = X0 + i * s, z = Z0 + j * s, k = j * w + i, inland = coastZ(x) - z, y = H[k]
            const light = 1 + Math.max(-0.35, Math.min(0.35, ((H[Math.min(H.length - 1, k + 1)] - y) + (H[Math.min(H.length - 1, k + w)] - y)) * -0.06))
            let col = inland < 0 ? [118, 164, 176] : inland < SAND && y < 2 ? [232, 214, 166] : y > 38 ? [240, 238, 230] : y > 16 ? [170, 160, 132] : y > 1.5 ? [140, 158, 104] : [184, 198, 134]
            const dry = aridity(x, z); if(dry > 0) { const sand = y > 9 ? [196, 128, 88] : y < -1.5 ? [186, 122, 82] : y > 3.4 ? [226, 188, 134] : [233, 205, 156]; col = col.map((v, q) => v + (sand[q] - v) * dry) }
            if(inland < 0) col = col.map(v => v - Math.min(26, -inland * 0.4))
            for(let q = 0; q < 3; q++) img.data[k * 4 + q] = col[q] * light
            img.data[k * 4 + 3] = 255
        }
        const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; tmp.getContext('2d').putImageData(img, 0, 0)
        g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, w * s * K, h * s * K)
        const X = (x) => (x - X0) * K, Z = (z) => (z - Z0) * K
        const line = (pts, width, color, dash = []) => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.lineWidth = width * K; g.strokeStyle = color; g.setLineDash(dash); g.stroke(); g.setLineDash([]) }
        g.lineCap = g.lineJoin = 'round'
        for(const f of [...FIELDS, ...PENS.map(p => ({ ...p, crop: 'pen' }))]) { g.fillStyle = CROPS[f.crop] ?? '#b59c6b'; g.fillRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), f.w * K, f.d * K); g.strokeStyle = 'rgba(80,55,25,.45)'; g.lineWidth = 1.5; g.strokeRect(X(f.x - f.w / 2), Z(f.z - f.d / 2), f.w * K, f.d * K) }
        for(const list of RIVERS) { const a = [], b = []; for(const p of list) { if(p.z > coastZ(p.x) + 4) break; a.push([p.x - p.tz * p.w, p.z + p.tx * p.w]); b.push([p.x + p.tz * p.w, p.z - p.tx * p.w]) } g.beginPath(); [...a, ...b.reverse()].forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); g.fillStyle = '#7fa9b4'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#5b8592'; g.stroke() }
        for(const q of PONDS) { g.beginPath(); g.ellipse(X(q.x), Z(q.z), q.r * K, q.r * 0.9 * K, 0, 0, 7); g.fillStyle = '#86b3bd'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#5b8b97'; g.stroke() }
        const roads = [...buildPaths(), ...TRAILS.map(t => ({ points: t.points.map(p => [p[0], p[1]]), r: t.r }))]
        for(const p of roads) line(p.points, p.r * 2 + 1.6, '#9a7b4c')
        for(const p of roads) line(p.points, p.r * 2, '#efdcae')
        line([[AVENUE.x - 27, AVENUE.z], [AVENUE.x + 27, AVENUE.z]], 7, '#d8cdb8')
        line(Array.from({ length: 60 }, (_, i) => { const p = pathPoint(i / 59); return [p.x, p.z] }), 2.2, '#fffaf0')
        const track = trackSamples(4).map(p => [p.x, p.z]); line(track, 2.6, '#3d3128'); line(track, 1.5, '#f3ead2', [7, 7])
        // por dentro del monte, la vía va punteada
        for(const t of TUNNELS) { const cut = [[t.x, t.z0], [t.x, t.z1]]; line(cut, 3.4, '#a3a37c'); line(cut, 2.2, '#4a3d30', [5, 9]); for(const z of [t.z0, t.z1]) line([[t.x - 5, z], [t.x + 5, z]], 2, '#4a3d30') }
        line([[LAKE_JETTY.x, LAKE_JETTY.z], [LAKE_JETTY.x + LAKE_JETTY.length, LAKE_JETTY.z]], 2.4, '#7a5a36')
        const roof = (x, z, w2, d, rot, color) => { g.save(); g.translate(X(x), Z(z)); g.rotate(-rot); g.fillStyle = color; g.strokeStyle = '#4a2f1c'; g.lineWidth = 1.5; g.fillRect(-w2 * K / 2, -d * K / 2, w2 * K, d * K); g.strokeRect(-w2 * K / 2, -d * K / 2, w2 * K, d * K); g.restore() }
        for(const q of HOUSES) roof(q.x, q.z, 9, 7, q.rot, '#b5563a')
        for(let k = 0; k < 4; k++) for(const e of [-1, 1]) roof(AVENUE.x - 22 + k * 14.8, AVENUE.z + e * 12.5, 9, 8, 0, '#b5563a')
        roof(CABIN.x, CABIN.z, 9, 8, 0, '#d0462c'); roof(STATION.x, STATION.z + 10.8, 56, 19, 0, '#6f7f86'); roof(STATION.x, STATION.z - 4, 41, 8, 0, '#b5563a'); roof(CASTLE.x, CASTLE.z, CASTLE.w, CASTLE.d, 0, '#8f8a80'); g.fillStyle = '#c9bfa8'; g.fillRect(X(CASTLE.x - 12), Z(CASTLE.z - 9), 24 * K, 18 * K)
        this.names = [...HAMLETS.map(q => [q.name, q.x, q.z - 26]), ['Refugio', CABIN.x, CABIN.z - 12], ['Estación', STATION.x, STATION.z + 27], ['Calle Mayor', AVENUE.x, AVENUE.z + 27], ['Cumbre nevada', PEAK.x, PEAK.z + 4], ['Lago Espejo', 337, -46], ['Las Dunas', 342, -533], ...PONDS.map(q => [q.name, q.x, q.z + 4]), ['Puerto y Refugio', PADS[0].x - 26, PADS[0].z], ['Mirador', PADS[1].x, PADS[1].z - 8], ['Ermita', PADS[2].x, PADS[2].z - 14], ['Barranco Rojo', CANYON.x - 40, -640], ['La Cañada', gorgeX(-290) + 26, -300], ['El Arco', 372, -626], ['Mesetas Rojas', MESAS[0].x, MESAS[0].z], ...TUNNELS.map(t => [t.name, t.x, -330]), ['Castillo', CASTLE.x, CASTLE.z - 20], ['Playa', 20, 140], ['Cascada', -59, -188], ['Faro', -98, 138]]
        return c
    }

    toggle() { this.open = !this.open; $('#map').hidden = !this.open; this.clock = 9 }

    // el marcador de cada cosa que se mueve
    marks(g, scale, turn, { player, train, fireflies })
    {
        const dot = (x, z, r, fill, ring = '#2b2118') => { g.beginPath(); g.arc((x - X0) * K * scale, (z - Z0) * K * scale, r, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = ring; g.stroke() }
        for(const f of fireflies.items) if(!f.taken) dot(f.home.x, f.home.z, 3.2, '#e9ff4d', '#6d7a12')
        if(train.boxes) for(let i = train.boxes.length - 1; i >= 0; i--) dot(train.boxes[i].x, train.boxes[i].z, i ? 2.6 : 4.4, i ? '#7a1f1a' : '#1d1b1a', '#f5ecd6')
        g.save(); g.translate((player.position.x - X0) * K * scale, (player.position.z - Z0) * K * scale); g.rotate(-player.heading + Math.PI)
        g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath(); g.fillStyle = '#e8432c'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff8e6'; g.stroke(); g.restore()
    }

    update(view)
    {
        if(++this.clock < 6) return // unas diez veces por segundo
        this.clock = 0
        const ratio = Math.min(2, devicePixelRatio), c = this.small, size = c.clientWidth
        if(size)
        {
            if(c.width !== size * ratio) c.width = c.height = size * ratio
            const g = c.getContext('2d'), p = view.player.position, zoom = 0.55 // píxeles de pantalla por píxel del plano
            g.setTransform(ratio, 0, 0, ratio, size * ratio / 2, size * ratio / 2)
            g.fillStyle = '#8fa377'; g.fillRect(-size, -size, size * 2, size * 2)
            g.rotate(view.yaw); g.translate(-(p.x - X0) * K * zoom, -(p.z - Z0) * K * zoom)
            g.drawImage(this.sheet, 0, 0, this.sheet.width * zoom, this.sheet.height * zoom)
            this.marks(g, zoom, view.yaw, view)
            $('#minimap i').style.transform = `rotate(${view.yaw}rad) translateY(${-size / 2 + 9}px) rotate(${-view.yaw}rad)`
        }
        if(this.open)
        {
            const b = this.big, w = b.clientWidth, h = w * HIGH / WIDE
            if(b.width !== Math.round(w * ratio)) { b.width = Math.round(w * ratio); b.height = Math.round(h * ratio) }
            const g = b.getContext('2d'), k = w / this.sheet.width
            g.setTransform(ratio, 0, 0, ratio, 0, 0); g.drawImage(this.sheet, 0, 0, w, h)
            this.marks(g, k, 0, view)
            const px = Math.max(8, Math.min(15, w / 72)); g.font = `italic 700 ${px}px Georgia, serif`; g.textAlign = 'center'; g.lineJoin = 'round'
            for(const [name, x, z] of this.names) { const X = (x - X0) * K * k, Y = (z - Z0) * K * k; g.lineWidth = 3.5; g.strokeStyle = 'rgba(250,243,222,.9)'; g.strokeText(name, X, Y); g.fillStyle = '#3a2a18'; g.fillText(name, X, Y) }
        }
    }
}
