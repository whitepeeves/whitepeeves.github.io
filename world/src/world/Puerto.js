import * as THREE from 'three/webgpu'
import { cull } from './Chunks.js'
import { batch } from './batch.js'
import { sheer } from './lod.js'
import { loadModel } from './glb.js'
import { mulberry32 } from './shapes.js'
import { QUAY } from './island.js'

// Los barcos del muelle, los coches de caballos, la mercancía y los anuncios de Iron Bay (modelos en blender/build_puerto.py)
const PI = Math.PI, KERB = 0.14
// cascos: los mismos números que en build_puerto.py; de ahí salen la cubierta que se pisa y la borda que no deja caer al agua
const HULLS = {
    vapor: { L: 46, B: 7.6, D: 2.1, a: 1.15, np: 3.4, ns: 3.0, rail: 1.0, x: 774, z: 115.1, rot: 0, solid: [[-1.5, 0, 5.52, 2.47, 4.7], [11.4, 0, 0.5, 1.1, 3.5], [-13.2, 0, 0.5, 1.1, 3.5], [12.5, 0, 0.42, 1.1, 3.2], [-12.1, 0, 0.42, 1.1, 3.2], [7.8, 0, 1.55, 1.85, 2.85], [-9.6, 0, 1.55, 1.85, 2.85], [-1.5, 0, 6, 3.2, 4.66, 4.4], [2.3, 0, 1.5, 1.95, 7.1], [-2.6, 0, 0.95, 0.95, 9]], decks: [[0.62, 1, 2.1], [-1, -0.62, 1.9]], ladder: 2.9 },
    goleta: { L: 21, B: 5.4, D: 1.15, a: 0.85, np: 2.3, ns: 2.6, rail: 0.62, x: 722, z: 113.9, rot: PI, solid: [[-6.2, 0, 1.4, 1.1, 2.35], [0.1, 0, 0.9, 0.9, 1.9], [3.4, 0, 0.22, 0.22, 14], [-3.4, 0, 0.22, 0.22, 14], [0.2, 1.6, 1.7, 0.5, 1.9], [0.2, -1.6, 1.7, 0.5, 1.9], [-8.6, 0, 0.3, 0.5, 2.5], [6, 0, 0.55, 0.55, 1.9], [7.7, 0, 0.2, 0.8, 2.2]], decks: [] },
}
const sheerLine = (h, u) => h.D + h.a * u * u * (u > 0 ? 1.15 : 0.75), breadth = (h, u) => h.B / 2 * Math.max(0, 1 - Math.abs(u) ** (u > 0 ? h.np : h.ns * 1.25)) ** (u > 0 ? 0.62 : 0.5)

export class Puerto
{
    constructor(city) { this.city = city; this.ships = []; this.gangs = [] }

    // en la isla enorme, por partes: el muelle, y las calles cuando las haya
    async load(parte = null)
    {
        const { scene: root } = await loadModel('puerto'), { city } = this; root.updateMatrixWorld(true); city.materials(root)
        for(const n of ['vapor', 'goleta']) root.getObjectByName(n).traverse(o => { if(o.isMesh && o.geometry.index) sheer(o.geometry, 0.5, o.matrixWorld.getMaxScaleOnAxis()) })
        this.get = name => { const o = root.getObjectByName(name); if(!o) throw new Error('puerto: falta ' + name); const c = o.clone(true); c.updateMatrix(); return c }
        if(parte) { this.muelle = true; this.moor(); this.cargo(); return } this.moor(); this.cargo(); this.coaches(); this.posters(); this.terrace(); this.murals()
    }

    // ── barcos atracados, con su cubierta ──
    moor()
    {
        const { city } = this, { scene, colliders, vapour } = city
        for(const [name, h] of Object.entries(HULLS))
        {
            const g = new THREE.Group(); g.position.set(h.x, 0, h.z); g.rotation.y = h.rot; g.add(this.get(name)); scene.add(g); g.updateMatrixWorld(true); cull([{ x: h.x - h.L / 2, z: h.z }, { x: h.x + h.L / 2, z: h.z }], [g], 520)
            const c = Math.cos(h.rot), put = (u, v, hw, hd, o, turn = 0) => colliders.boxes.push({ x: h.x + u * c, z: h.z + v * c, hw, hd, rot: h.rot + turn, h: 0, ...o })
            for(const [u, v, a, b, top, base] of h.solid) put(u, v, a, b, base ? { top, base, stair: true } : { top, h: top > 4 ? top : 0, base: -3 })
            // la borda, a tramos
            const n = 22; for(let i = 0; i < n; i++) for(const s of [-1, 1])
            {
                const p = -0.99 + 1.98 * i / n, q = -0.99 + 1.98 * (i + 1) / n, x0 = p * h.L / 2, x1 = q * h.L / 2, z0 = breadth(h, p) * s, z1 = breadth(h, q) * s, m = (p + q) / 2, up = h.decks.find(d => m > d[0] && m < d[1])?.[2] ?? 0
                put((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 0.09, { base: -3, top: sheerLine(h, m) + (up ? up + 0.95 : h.rail) }, -Math.atan2(z1 - z0, x1 - x0))
            }
            // castillo y toldilla: se sube por las escalas de los costados
            for(const [a, b, up] of h.decks)
            {
                const e = a > 0 ? a : b, x = e * h.L / 2, s = a > 0 ? -1 : 1, y = sheerLine(h, e), w = breadth(h, e)
                put(x + s * 0.0, 0, 0.12, w, { base: y - 1, top: y + up, stair: true })
                for(const v of [-1, 1]) for(let i = 0; i < 8; i++) put(x + s * (0.15 + (7 - i) * 0.27), v * h.ladder, 0.135, 0.36, { base: y + i * up / 8 - 0.2, top: y + (i + 1) * up / 8, stair: true })
            }
            this.ships.push({ ...h, name, g, c })
        }
        const V = HULLS.vapor; vapour.chimney(this.ships[0].g, -2.6, 9.7, 0, { big: 1.1, far: 330 })
        this.plank = city.fromLibrary('planks'); const rope = this.rope = city.fromLibrary('canvas', { color: '#b08c58' }); this.gangway(V, V.x - 16.4, V.x - 11.2, 13, 3); this.gangway(HULLS.goleta, 719.4, 722.0, 7, 2)
        // amarras, con su comba, de los norays a las bitas
        const lines = []; const line = (a, b, sag) => { const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2]; lines.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(...a), new THREE.Vector3(...mid), new THREE.Vector3(...b)), 14, 0.032, 6)) }
        const bolt = i => [QUAY.x0 + 8 + i * 15, 0.72, QUAY.z + 0.5]
        line(bolt(6), [V.x + 17.2, 5.2, V.z - 2.4], 0.9); line(bolt(5), [V.x + 16.4, 5.1, V.z - 2.7], 1.3); line(bolt(3), [V.x - 20, 4.6, V.z - 2.0], 0.8); line(bolt(4), [V.x - 19.6, 4.6, V.z - 2.2], 1.1)
        const G = HULLS.goleta; line(bolt(0), [G.x - 8.4, 1.95, G.z - 1.7], 0.5); line(bolt(2), [G.x + 9.2, 2.1, G.z - 1.2], 0.6); line(bolt(1), [G.x + 6.5, 1.9, G.z - 2.2], 0.2)
        const m = new THREE.Mesh(city.merge(lines), rope); m.castShadow = true; scene.add(m); cull([{ x: 715, z: 111 }, { x: 800, z: 111 }], [m], 160)
        // botes en la dársena
        this.boats = []; const props = city.assets.props; for(const [n, x, z, yaw] of [['boat_red', 812, 112.4, 1.62], ['boat_blue', 821, 112.6, 1.5], ['boat_green', 826.5, 121, 0.1], ['boat_blue', 746, 113.2, 1.58]]) { const b = props.getObjectByName(n).clone(true); b.position.set(x, -0.6, z); b.rotation.y = yaw; b.rotation.order = 'YXZ'; scene.add(b); cull([{ x, z }], [b], 170); this.boats.push(b); colliders.circles.push({ x, z, r: 1 }) }
    }

    // plancha de embarque: sube a lo largo del muelle hasta la borda, y dentro unos peldaños bajan a cubierta
    gangway(V, x0, x1, n, down)
    {
        const { city } = this, { scene, colliders } = city, { plank, rope } = this, steps = new THREE.Group(), y0 = 0.28, y1 = V.D + V.rail + 0.16, z = V.z - V.B / 2 - 0.5; steps.position.set(0, 0, z)
        for(let i = 0; i < n; i++) { const t = (i + 0.5) / n, X = x0 + (x1 - x0) * t, Y = y0 + (y1 - y0) * (i + 1) / n, m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) / n + 0.05, 0.05, 0.78), plank); m.position.set(X, Y - 0.025, 0); m.castShadow = m.receiveShadow = true; steps.add(m); colliders.boxes.push({ x: X, z, hw: (x1 - x0) / n / 2 + 0.01, hd: 0.42, rot: 0, h: 0, base: Y - 0.3, top: Y, stair: true }) }
        const land = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 1.0), plank); land.position.set(x1 + 0.62, y1 - 0.035, 0.08); land.castShadow = true; steps.add(land); colliders.boxes.push({ x: x1 + 0.62, z: z + 0.08, hw: 0.65, hd: 0.5, rot: 0, h: 0, base: y1 - 0.3, top: y1, stair: true })
        for(let i = 0; i < down; i++) { const Y = y1 - (i + 1) * 0.29, m = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.3), plank); m.position.set(x1 + 0.62, Y - 0.025, 0.74 + i * 0.27); m.castShadow = m.receiveShadow = true; steps.add(m); colliders.boxes.push({ x: x1 + 0.62, z: z + 0.74 + i * 0.27, hw: 0.5, hd: 0.15, rot: 0, h: 0, base: -1, top: Y, stair: true }) }
        const L = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0)
        for(const s of [-1, 1]) { const beam = new THREE.Mesh(new THREE.BoxGeometry(L + 0.3, 0.16, 0.06), plank); beam.position.set((x0 + x1) / 2, (y0 + y1) / 2 - 0.02, s * 0.42); beam.rotation.z = a; beam.castShadow = true; steps.add(beam); if(s < 0) { for(let i = 0; i <= 4; i++) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 7), city.ink); post.position.set(x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * i / 4 + 0.45, s * 0.42); steps.add(post) } for(const q of [0.5, 0.9]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, L, 5), rope); r.rotation.z = a - PI / 2; r.position.set((x0 + x1) / 2, (y0 + y1) / 2 + q, s * 0.42); steps.add(r) } } }
        colliders.boxes.push({ x: (x0 + x1) / 2, z: z - 0.5, hw: (x1 - x0) / 2, hd: 0.02, rot: 0, h: 0, base: 0.3, top: y1 + 0.9, stair: true })
        scene.add(steps); batch(steps); cull([{ x: x0, z }], [steps], 160); this.gangs.push({ x0: x0 - 0.3, x1: x1 + 1.4, z0: z - 0.6, z1: z + 1.6 })
    }

    // la cubierta en ese punto (null fuera de los barcos)
    deck(x, z)
    {
        for(const s of this.ships)
        {
            const u = (x - s.x) * s.c / (s.L / 2), v = (z - s.z) * s.c; if(Math.abs(u) > 0.985 || Math.abs(v) > breadth(s, u)) continue
            const up = s.decks.find(d => u > d[0] && u < d[1])?.[2] ?? 0; return { y: sheerLine(s, u) + 0.05 * (1 - (v / s.B * 2) ** 2) + up, low: sheerLine(s, u) }
        }
        return null
    }
    floorAt(x, z, y) { if(z < QUAY.z + 1 || z > QUAY.z + 12) return null; const d = this.deck(x, z); return d && y > d.low - 0.7 ? (y > d.y - 0.5 ? d.y : d.low) : null }
    // dónde se puede estar aunque debajo haya agua honda
    dry(x, z)
    {
        if(z < QUAY.z - 0.5 || z > QUAY.z + 26 || x < QUAY.x0 - 1 || x > QUAY.x1 + 2.4) return false
        if(z < QUAY.z + 1.55 || Math.abs(x - QUAY.x1 - 0.4) < 1.45) return true
        return this.gangs.some(g => x > g.x0 && x < g.x1 && z > g.z0 && z < g.z1) || !!this.deck(x, z)
    }

    // piezas quietas fundidas por zonas: pocas llamadas de dibujo
    lot(list, distance = 130)
    {
        const { city } = this, zones = new Map()
        for(const [name, x, z, ry = 0, y = 0, hw = 0, hd = 0, top] of list)
        {
            const key = Math.floor(x / 46) + ',' + Math.floor(z / 46); if(!zones.has(key)) zones.set(key, { g: new THREE.Group(), at: [] }); const { g, at } = zones.get(key), o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = ry; o.add(this.get(name)); g.add(o); at.push({ x, z })
            if(hw) city.colliders.boxes.push({ x, z, hw, hd, rot: ry, h: 0, top: top === undefined ? undefined : y + top })
        }
        for(const { g, at } of zones.values()) { city.scene.add(g); batch(g); cull(at, [g], distance) }
    }

    cargo()
    {
        const r = mulberry32(77), J = a => (r() - 0.5) * a, list = [], C = ['pila_cajas', 1.35, 0.7, 1.1], S = ['pila_sacos', 1.15, 0.85, 0.7], B = ['pila_barriles', 1.1, 0.5, 1.1], put = ([n, a, b, t], x, z, ry, y = 0) => list.push([n, x, z, ry + J(0.2), y, a, b, t])
        // contra las traseras de los tinglados y al pie de las grúas
        for(const [k, x, z, ry] of [[C, 717, 99.6, PI], [B, 727, 99.5, 0], [S, 738.5, 99.7, 0.05], [C, 749, 99.6, 0], [S, 760.5, 99.8, PI], [B, 771.5, 99.4, 0], [C, 801, 99.6, 0], [S, 811.5, 99.6, 0.1], [C, 738, 105.6, 1.5], [B, 729, 104, 1.4], [C, 790.5, 105.4, 1.7], [S, 781, 105.8, 0.2], [C, 765, 105.6, 0.1], [B, 820, 103.5, 0.5], [C, 826, 101, 2.2], [S, 706, 103, 1.2], [C, 846, 92, 1.5], [B, 846, 96, 1.6]]) put(k, x, z, ry)
        for(const [x, z] of [[716, 107], [752.5, 106.8], [798, 107.2], [809, 106.6], [833, 107]]) list.push(['rollo_cabo', x, z, r() * 6, 0, 0.45, 0.45, 0.42])
        list.push(['nasas', 709.5, 105.8, 0.1, 0, 0.9, 0.7, 0.85], ['nasas', 817, 106.4, 0.4, 0, 0.9, 0.7, 0.85], ['nasas', 836.4, 121, PI / 2, 0.28, 0.9, 0.6, 0.85])
        for(const [x, z, a] of [[743.5, 103.5, 0.6], [769, 102.2, 2.6], [806, 102.5, -1], [759, 58.6, 0.3]]) list.push(['carretilla', x, z, a, z < 60 ? KERB : 0, 0.35, 0.6, 0.6])
        // calles y plaza
        for(const [x, z, t] of [[768.4, 24.2, PI], [723.8, 60, -PI / 2], [833, 33, PI / 2], [781, 72.4, 0]]) list.push(['buzon', x, z, t, KERB, 0.24, 0.24])
        for(const [x, z, t] of [[724.5, 26.5, PI / 2], [765.5, 37.8, -PI / 2]]) list.push(['puesto_flores', x, z, t, KERB, 0.95, 0.6])
        for(const [x, z] of [[731.5, 24.3], [762, 24.3]]) list.push(['amarradero', x, z, 0, KERB, 1.3, 0.1, 1.0])
        list.push(['surtidor', 770.2, 31.5, -PI / 2, KERB, 0.5, 0.9, 0.62], ['surtidor', 842.2, 36, PI / 2, KERB, 0.5, 0.9, 0.62])
        // equipajes en los andenes y a la puerta de la estación
        const S0 = 0.56; for(const [x, z, a] of [[737, -5.0, 1.4], [759.5, -5.4, 1.75], [728, -18.6, 1.5], [765.5, -17.6, 1.6], [741, -33.0, 1.7], [754.5, 9.8, 0.4]]) list.push(['equipaje', x, z, a, z > 5 ? KERB : S0, 0.5, 0.9, 0.55])
        // mercancía delante de las tiendas
        for(const [k, x, z, ry] of [[S, 722.4, 73.0, 0], [B, 742.3, 73.0, 0], [C, 806.6, 73.0, 0], [C, 827.6, 57.6, PI / 2], [B, 827.8, 42.8, PI / 2]]) put(k, x, z, ry, KERB)
        this.lot(this.muelle ? list.filter(q => q[2] > 85) : list)
    }

    // coches de punto y carros con sus caballos enganchados
    coaches()
    {
        const list = [], horses = this.horses = []
        const rig = (name, x, z, yaw, y = 0.03) => { list.push([name, x, z, yaw, y, name === 'simon' ? 0.85 : 1.02, name === 'simon' ? 1.55 : 1.8, name === 'simon' ? 2.14 : 1.95]); horses.push({ x: x + Math.sin(yaw) * 2.95, z: z + Math.cos(yaw) * 2.95, y, yaw, tied: true, size: 1 }) }
        rig('simon', 727, 20.35, PI / 2); rig('simon', 734.5, 20.4, PI / 2); rig('simon', 757.5, 20.35, PI / 2); rig('carretero', 806, 20.2, PI / 2); rig('carretero', 752, 75.8, -PI / 2); rig('simon', 811, 75.8, -PI / 2); rig('carretero', 790.5, 95, PI, 0.02); rig('carretero', 757, 102.4, PI / 2 + 0.05, 0.02); rig('carretero', 843.7, 52, 0); rig('simon', 706.4, 41, PI)
        horses.push({ x: 731.2, z: 23.0, y: KERB, yaw: 0.1, tied: true }, { x: 768.4, z: 31.8, y: KERB, yaw: PI / 2, tied: true, drink: true })
        this.lot(list, 190)
    }

    // ── carteles: columna de anuncios y paredes pintadas ──
    poster(i)
    {
        const P = [
            ['VAPORES DE LEVANTE', 'SALIDA CADA MARTES', 'Pasaje y carga a todos los puertos', '#e9dcb8', '#1f3b57', 'barco'], ['GRAN BAILE', 'EN EL HOTEL', 'Sábado a las nueve · Orquesta', '#e8c9b0', '#7a1f28', 'nota'], ['CIRCO CENTELLA', '¡SOLO TRES DÍAS!', 'Trapecistas · Caballos · Payasos', '#f0d88a', '#a03020', 'carpa'],
            ['JABÓN LA ESPUMA', 'LAVA Y PERFUMA', 'De venta en Ultramarinos', '#cfe0dc', '#1f5a50', 'sol'], ['LÍNEA DE LA ISLA', 'UN TREN CADA DOS MINUTOS', 'Dieciséis locomotoras a su servicio', '#e8dcc0', '#2a2420', 'tren'], ['CAFÉ EL FARO', 'TOSTADO CADA DÍA', 'Pruébelo en el Gran Café', '#d8b684', '#4a2416', 'taza'],
        ][i % 6], c = document.createElement('canvas'); c.width = 256; c.height = 384; const g = c.getContext('2d'), [a, b, d, paper, ink, art] = P, r = mulberry32(300 + i)
        g.fillStyle = paper; g.fillRect(0, 0, 256, 384); g.fillStyle = g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(10, 10, 236, 364); g.lineWidth = 1.5; g.strokeRect(17, 17, 222, 350); g.textAlign = 'center'
        const fit = (t, y, max, font) => { let s = max; do g.font = `${s}px ${font}`; while(g.measureText(t).width > 206 && --s > 8); g.fillText(t, 128, y) }
        fit(a, 62, 34, 'Rye, Georgia, serif'); g.fillRect(40, 74, 176, 3); fit(b, 318, 22, 'Rye, Georgia, serif'); fit(d, 346, 15, 'Georgia, serif')
        g.save(); g.translate(128, 190); g.lineWidth = 5; g.lineJoin = g.lineCap = 'round'; const path = (...p) => { g.beginPath(); p.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill() }, disc = (x, y, q) => { g.beginPath(); g.arc(x, y, q, 0, 7); g.fill() }
        if(art === 'barco') { path([-92, 20], [96, 20], [78, 56], [-74, 56]); g.fillRect(-44, -4, 84, 22); g.fillRect(-14, -52, 24, 48); g.fillRect(-70, -60, 5, 80); g.fillRect(58, -60, 5, 80); g.globalAlpha = 0.45; for(let k = 0; k < 6; k++) disc(-20 - k * 14, -62 - k * 5, 9 + k * 3); g.globalAlpha = 1; for(let k = 0; k < 7; k++) { g.beginPath(); g.arc(-84 + k * 28, 68, 14, PI, 0); g.stroke() } }
        else if(art === 'nota') { for(const [x, y] of [[-50, 40], [30, 24]]) { disc(x, y, 18); g.fillRect(x + 12, y - 92, 6, 92) } path([-38, -52], [48, -68], [48, -48], [-38, -32]) }
        else if(art === 'carpa') { path([0, -70], [92, -4], [-92, -4]); for(let k = 0; k < 6; k += 2) path([-84 + k * 28, 0], [-56 + k * 28, 0], [-60 + k * 28, 62], [-80 + k * 28, 62]); g.fillRect(-2, -92, 4, 26); path([2, -92], [34, -82], [2, -72]) }
        else if(art === 'sol') { disc(0, 0, 34); for(let k = 0; k < 14; k++) { g.save(); g.rotate(k / 14 * 2 * PI); g.fillRect(-3, 44, 6, 34); g.restore() } }
        else if(art === 'tren') { g.fillRect(-60, -20, 110, 46); g.fillRect(24, -56, 52, 82); g.fillRect(-48, -58, 16, 40); path([-54, -76], [-26, -76], [-34, -56], [-46, -56]); for(const [x, q] of [[-44, 17], [-6, 17], [46, 26]]) { disc(x, 50 - (q - 17), q) } path([-60, 26], [-92, 58], [-60, 58]); g.globalAlpha = 0.4; for(let k = 0; k < 5; k++) disc(-34 + k * 22, -88 - k * 2, 9 + k * 3); g.globalAlpha = 1 }
        else { path([-52, -14], [52, -14], [38, 50], [-38, 50]); g.lineWidth = 9; g.beginPath(); g.arc(54, 12, 20, -1.5, 1.6); g.stroke(); g.fillRect(-74, 56, 148, 8); g.lineWidth = 5; for(const x of [-22, 4, 28]) { g.beginPath(); g.moveTo(x, -28); g.bezierCurveTo(x - 16, -46, x + 16, -58, x, -78); g.stroke() } } g.restore()
        for(let k = 0; k < 1500; k++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,40,20' : '255,248,230'},${r() * 0.12})`; g.fillRect(r() * 256, r() * 384, 1 + r() * 3, 1 + r() * 2) } g.fillStyle = 'rgba(80,55,25,0.13)'; g.fillRect(0, 190 + r() * 12, 256, 2); g.fillRect(126, 0, 2, 384)
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardNodeMaterial({ map: t, roughness: 0.9 })
    }
    posters()
    {
        const { city } = this, mats = this.bills = Array.from({ length: 6 }, (_, i) => this.poster(i)), all = []
        for(const [x, z] of [[738.5, 24.6], [769.6, 27.6], [712, 24], [836, 72.6]])
        {
            const g = new THREE.Group(); g.position.set(x, KERB, z); g.add(this.get('columna_anuncios')); city.scene.add(g); city.colliders.circles.push({ x, z, r: 0.72 })
            for(let i = 0; i < 6; i++) { const w = PI / 3 * 0.9, m = new THREE.Mesh(new THREE.CylinderGeometry(0.585, 0.585, 1.62 * 0.6, 8, 1, true, i * PI / 3 + x, w), mats[i]); m.position.y = 1.08; m.receiveShadow = true; const n = m.clone(); n.material = mats[(i + 3) % 6]; n.position.y = 2.22; n.rotation.y = 0.5; g.add(m, n) }
            cull([{ x, z }], [g], 150); all.push(g)
        }
        // y pegados en las tapias de los tinglados y de la cochera
        const quad = new THREE.PlaneGeometry(0.82, 1.23); for(const [x, z, ry, n] of [[711.6, 85.93, PI, 2], [755.6, 85.93, PI, 3], [795.7, 85.93, PI, 2]]) for(let k = 0; k < n; k++) { const m = new THREE.Mesh(quad, mats[(k * 2 + (x | 0)) % 6]); m.position.set(x + k * 0.95, 1.75 + (k % 2) * 0.07, z); m.rotation.set(0, ry, (k % 3 - 1) * 0.02); m.receiveShadow = true; city.scene.add(m); cull([{ x, z }], [m], 110) }
    }

    // la terraza del café: mesas de mármol y sillas curvadas en la acera, para sentarse
    terrace()
    {
        const { city } = this, { items } = city.interiors, table = items.get('mesa_cafe'), chair = items.get('silla_thonet'); if(!table || !chair) return
        const T = [], C = [], at = (list, x, z, ry) => list.push(new THREE.Matrix4().makeRotationY(ry).setPosition(x, KERB, z))
        for(const [x, z] of [[805.3, 22.9], [807.8, 23.1], [810.2, 22.9], [755, 73.2], [757.6, 73.1], [760, 73.2]]) { at(T, x, z, 0); city.colliders.circles.push({ x, z, r: 0.34, top: KERB + 0.75 }); for(const s of [-1, 1]) { const ry = -s * PI / 2 + (z % 1 - 0.5) * 0.4, X = x + s * 0.68; at(C, X, z, ry); city.colliders.boxes.push({ x: X, z, hw: 0.2, hd: 0.2, rot: ry, h: 0, top: KERB + 0.47 }); city.colliders.seats.push({ x: X, y: KERB + 0.475, z, rot: ry, ahead: 0.45 }) } }
        for(const [item, list] of [[table, T], [chair, C]]) for(const p of item.parts) { const m = new THREE.InstancedMesh(p.geometry, city.outdoor(p.material), list.length); list.forEach((q, i) => m.setMatrixAt(i, q.clone().multiply(p.matrix))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; city.scene.add(m); cull([{ x: 809, z: 23 }, { x: 756, z: 73 }], [m], 90) }
    }

    // anuncios pintados en las medianeras: letra gastada sobre el propio ladrillo
    murals()
    {
        const draw = (lines, w, h, ground, seed) =>
        {
            const c = document.createElement('canvas'); c.width = 768; c.height = Math.round(768 * h / w); const g = c.getContext('2d'), H = c.height, r = mulberry32(seed); if(ground) { g.fillStyle = ground; g.fillRect(0, 0, 768, H); g.strokeStyle = lines[0][2]; g.lineWidth = 10; g.strokeRect(18, 18, 732, H - 36) }
            g.textAlign = 'center'; g.textBaseline = 'middle'; for(const [t, y, col, size, font = 'Rye, Georgia, serif'] of lines) { let s = size; do g.font = `${s}px ${font}`; while(g.measureText(t).width > 670 && --s > 10); g.fillStyle = col; g.fillText(t, 384, y * H) }
            // desconchones y chorretones
            g.globalCompositeOperation = 'destination-out'; for(let k = 0; k < 2600; k++) { g.globalAlpha = r() * 0.5; const x = r() * 768, y = r() * H, q = r() ** 4 * 26 + 1; g.fillRect(x, y, q * (1 + r()), q * 0.4) } for(let k = 0; k < 60; k++) { g.globalAlpha = r() * 0.2; g.fillRect(r() * 768, r() * H * 0.6, 1 + r() * 7, H) } for(let y = 0; y < H; y += H / (h / 0.075)) { g.globalAlpha = 0.3; g.fillRect(0, y, 768, 1.6) }
            const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardNodeMaterial({ map: t, transparent: true, opacity: 0.86, roughness: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
        }
        this.walls = [
            [783.93, 6.6, 29.4, -PI / 2, 7.6, 5.4, [['CHOCOLATE', 0.2, '#f0dcae', 120], ['EL NAVEGANTE', 0.42, '#f0dcae', 130], ['el que da fuerzas para el viaje', 0.6, '#e8c878', 50, 'italic Georgia, serif'], ['FÁBRICA EN IRON BAY', 0.8, '#f0dcae', 66]], '#5a2420', 5],
            [711 - 0.08, 6.4, 66.4, -PI / 2, 7.4, 4.6, [['TABACOS', 0.24, '#23303a', 150], ['LA GAVIOTA', 0.52, '#23303a', 140], ['Calidad y aroma desde 1861', 0.78, '#6a2820', 50, 'italic Georgia, serif']], '#d8c9a2', 9],
        ]
        for(const [x, y, z, ry, w, h, lines, ground, seed] of this.walls) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), draw(lines, w, h, ground, seed)); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.renderOrder = 1; this.city.scene.add(m); cull([{ x, z }], [m], 260) }
    }

    update(elapsed, near)
    {
        if(!near || !this.boats) return
        this.boats.forEach((b, i) => { b.position.y = -0.6 + Math.sin(elapsed * 1.1 + i * 2) * 0.035; b.rotation.z = Math.sin(elapsed * 0.9 + i * 3) * 0.035 })
    }
}
