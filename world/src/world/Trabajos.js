// Lo que hay en el mundo para ganarse la vida: vetas donde picar, los campos, el agua para pescar, los puestos de la tienda
// y los asentamientos de los peones. También mueve al jugador mientras trabaja.
import * as THREE from 'three/webgpu'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { fromLibrary } from './materials.js'
import { apero } from './gente/herramientas.js'
import { FIELDS, HOUSES, HAMLETS, CITY } from '../config.js'
import { waterAt, coldness, aridity } from './wild.js'
import { riverMargin } from './river.js'
import { trackSamples, mulberry32 } from './shapes.js'
import { GENERO, COSTE_CAMPO } from '../game/Vida.js'

const CROP = { wheat: 'trigo', corn: 'maiz', sunflower: 'pipas', lavender: 'lavanda', vine: 'uvas', orchard: 'manzana', garden: 'hortaliza' }
const CROP_NAME = { wheat: 'el trigal', corn: 'el maizal', sunflower: 'los girasoles', lavender: 'la lavanda', vine: 'la viña', orchard: 'el huerto de manzanos', garden: 'la huerta' }
// vetas: dónde se buscan y lo rica que es cada una (parte de pepitas y de cuarzo)
const VETAS = [
    { id: 'penas', nombre: 'Veta de las Peñas', x: -52, z: -46, oro: 0.18, cuarzo: 0.22 },
    { id: 'molinos', nombre: 'Cantera de los Molinos', x: 360, z: -70, oro: 0.22, cuarzo: 0.24 },
    { id: 'diablo', nombre: 'Mina del Diablo', x: 318, z: -548, oro: 0.34, cuarzo: 0.2 },
    { id: 'olivar', nombre: 'Veta del Olivar', x: 690, z: -200, oro: 0.26, cuarzo: 0.22 },
    { id: 'rojo', nombre: 'Mina del Bosque Rojo', x: -545, z: -500, oro: 0.3, cuarzo: 0.22 },
]
const TIENDAS = [{ nombre: 'Colmado del pueblo', x: 9, z: 9 }, ...HAMLETS.map(h => ({ nombre: 'Tienda de ' + h.name, x: h.x + 7, z: h.z + 6 })), { nombre: 'Almacén de Iron Bay', x: CITY.x - 14, z: CITY.z + 12 }]
const mat = (color, o = {}) => new THREE.MeshStandardNodeMaterial({ color, roughness: 0.85, ...o })

export class Trabajos
{
    constructor({ scene, colliders, player, vida, vapour })
    {
        Object.assign(this, { scene, colliders, player, vida, vapour }); this.sites = []; this.shops = []; this.work = null; this.onStrike = null; this.onFind = null
        this.M = { rock: fromLibrary('rock', { color: '#c9c2b8' }), dark: fromLibrary('rock', { color: '#8d8780' }), gold: mat('#e8b530', { roughness: 0.25, metalness: 0.9, emissive: '#5a3d00' }), wood: fromLibrary('planks_dark'), pale: fromLibrary('planks'), cloth: fromLibrary('canvas', { color: '#e8dcbc', side: THREE.DoubleSide }), red: mat('#8c3b2c', { side: THREE.DoubleSide }), iron: mat('#3c3a38', { roughness: 0.6, metalness: 0.4 }), fire: mat('#ff9a2e', { emissive: '#ff6a00', emissiveIntensity: 2.4 }), bread: mat('#c98a3c'), green: mat('#6f8b3a'), pink: mat('#b8402a'), tool: new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7 }) }
        this.tools = {}
    }
    mesh(geo, m, x, y, z, ry = 0, parent = this.scene) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; o.userData.live = true; parent.add(o); return o }

    // se llama cuando ya están las casas y el tren: busca un claro para cada veta y cada puesto
    build()
    {
        const rails = [...trackSamples(3)], ground = (x, z) => this.player.terrain(x, z, 90)
        const free = (x, z, r) =>
        {
            const g = ground(x, z)
            for(let a = 0; a < 6.28; a += 0.785) for(const d of [r, r * 0.5]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = ground(px, pz); if(Math.abs(h - g) > 0.55 || this.colliders.column(px, pz, 0.3, g - 0.5) > h + 0.35 || this.player.forbidden(px, pz)) return false }
            if(this.colliders.column(x, z, 0.4, g - 0.5) > g + 0.35) return false
            if(rails.some(p => Math.abs(p.x - x) < r + 4 && Math.abs(p.z - z) < r + 4)) return false
            if(HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < r + 8)) return false
            if(FIELDS.some(f => Math.abs(f.x - x) < f.w / 2 + r && Math.abs(f.z - z) < f.d / 2 + r)) return false
            return true
        }
        const spot = (x, z, r, far = 90) => { for(let d = 0; d < far; d += 2.5) for(let k = 0, n = Math.max(1, Math.round(d * 2)); k < n; k++) { const a = k / n * 6.283, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if(free(px, pz, r)) return { x: px, z: pz, y: ground(px, pz) } } return null }
        this.spot = spot
        for(const v of VETAS) { const p = spot(v.x, v.z, 5.5); if(p) this.veta({ ...v, ...p, tipo: 'mina' }) }
        for(const [i, f] of FIELDS.entries()) this.sites.push({ id: 'campo' + i, tipo: 'campo', nombre: CROP_NAME[f.crop][0].toUpperCase() + CROP_NAME[f.crop].slice(1) + ' ' + this.near(f.x, f.z), x: f.x, z: f.z, w: f.w, d: f.d, crop: f.crop, y: ground(f.x, f.z) })
        for(const t of TIENDAS) { const p = spot(t.x, t.z, 2.6, 40); if(p) this.puesto({ ...t, ...p }) }
        this.ready = true
    }
    near(x, z) { let best = 'del pueblo', d = 120; for(const h of HAMLETS) { const q = Math.hypot(h.x - x, h.z - z); if(q < d) { d = q; best = 'de ' + h.name } } return best }

    veta(site)
    {
        const rand = mulberry32([...site.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 3)), g = new THREE.Group(); g.position.set(site.x, site.y, site.z); this.scene.add(g); g.userData.live = true
        site.rocks = []
        const bump = (x, y, z, s) => Math.sin(x * 3.1 + s * 7) * Math.sin(y * 2.7 + s * 3) * Math.sin(z * 3.6 + s) * 0.3 + Math.sin(x * 7.3 + y * 5.1) * Math.sin(z * 6.7 - y * 4.3) * 0.11
        const rock = (x, z, s, gold) =>
        {
            let geo = new THREE.IcosahedronGeometry(s, 4); const p = geo.attributes.position
            for(let i = 0; i < p.count; i++) { const h = bump(p.getX(i) / s, p.getY(i) / s, p.getZ(i) / s, s); p.setXYZ(i, p.getX(i) * (1 + h), p.getY(i) * (0.8 + h), p.getZ(i) * (1 + h)) }
            geo = mergeVertices(geo); geo.computeVertexNormals(); const uv = geo.attributes.uv; for(let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s * 3, uv.getY(i) * s * 1.6)
            this.mesh(geo, rand() > 0.5 ? this.M.rock : this.M.dark, x, s * 0.45, z, rand() * 6.3, g)
            for(let k = 0; k < gold; k++) { const a = rand() * 6.3, b = rand() * 1.1 + 0.15, x0 = Math.cos(a) * Math.cos(b), y0 = Math.sin(b), z0 = Math.sin(a) * Math.cos(b), h = bump(x0, y0, z0, s); this.mesh(new THREE.OctahedronGeometry(0.06 + rand() * 0.07), this.M.gold, x + x0 * s * (1 + h), s * 0.45 + y0 * s * (0.8 + h), z + z0 * s * (1 + h), rand() * 3, g) }
            this.colliders.circles.push({ x: site.x + x, z: site.z + z, r: s * 0.9, top: site.y + s * 1.2 }); site.rocks.push({ x: site.x + x, z: site.z + z, r: s })
        }
        rock(0, 0, 1.25, 12); rock(1.9, -0.7, 0.8, 6); rock(-1.7, -1, 0.95, 7); rock(0.5, -2, 1.5, 6); rock(-2.6, 0.6, 0.45, 2); rock(2.7, 0.9, 0.4, 2)
        for(let i = 0; i < 16; i++) { const a = rand() * 6.3, d = 1.6 + rand() * 2.4; this.mesh(new THREE.DodecahedronGeometry(0.06 + rand() * 0.12, 0), this.M.rock, Math.cos(a) * d, 0.05, Math.sin(a) * d, a, g) }
        // vagoneta y cartel
        this.mesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), this.M.wood, -2.9, 0.45, 2.1, 0.5, g); for(let i = 0; i < 7; i++) this.mesh(new THREE.DodecahedronGeometry(0.13, 0), i % 3 ? this.M.dark : this.M.gold, -2.9 + (i % 3 - 1) * 0.22, 0.72, 2.1 + (i % 2 - 0.5) * 0.24, i, g)
        for(const s of [-0.3, 0.3]) for(const t of [-0.32, 0.32]) { const w = this.mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 10), this.M.iron, -2.9 + s * 0.88 + t * 0.48, 0.14, 2.1 - s * 0.48 + t * 0.88, 0.5, g); w.rotation.x = Math.PI / 2 }
        this.sign(site.nombre, 2.9, 2.2, -0.4, g); this.sites.push(site)
    }
    sign(text, x, z, ry, parent)
    {
        const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d')
        g.fillStyle = '#d9bd8a'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#5a3a1c'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 112); g.fillStyle = '#3a2410'; g.textAlign = 'center'; g.textBaseline = 'middle'
        let size = 52; do { g.font = `${size--}px Rye, Georgia, serif` } while(g.measureText(text).width > 470); g.fillText(text, 256, 68)
        const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4
        this.mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), this.M.wood, x, 0.75, z, ry, parent)
        this.mesh(new THREE.BoxGeometry(1.5, 0.38, 0.06), this.M.wood, x, 1.55, z, ry, parent)
        this.mesh(new THREE.PlaneGeometry(1.46, 0.35), mat('#ffffff', { map: tex }), x + Math.sin(ry) * 0.035, 1.55, z + Math.cos(ry) * 0.035, ry, parent)
    }
    puesto(shop)
    {
        const g = new THREE.Group(), face = Math.atan2(shop.x - 0, shop.z - 0); g.position.set(shop.x, shop.y, shop.z); g.rotation.y = 0; g.userData.live = true; this.scene.add(g); void face
        const box = (w, h, d, m, x, y, z, ry = 0) => this.mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, ry, g)
        box(2.4, 0.08, 0.9, this.M.pale, 0, 0.95, 0); box(2.3, 0.9, 0.08, this.M.wood, 0, 0.47, 0.38)
        for(const x of [-1.15, 1.15]) for(const z of [-0.4, 0.4]) box(0.09, z < 0 ? 2.35 : 2.1, 0.09, this.M.wood, x, z < 0 ? 1.17 : 1.05, z)
        for(let i = 0; i < 8; i++) { const a = box(0.33, 0.04, 1.45, i % 2 ? this.M.cloth : this.M.red, -1.155 + i * 0.33, 2.27, 0.1); a.rotation.x = 0.24 }
        for(let i = 0; i < 6; i++) { const o = this.mesh(new THREE.SphereGeometry(0.13, 10, 8), this.M.bread, -0.9 + i * 0.2, 1.08, -0.05 + (i % 2) * 0.2, 0, g); o.scale.set(1, 0.65, 0.8) }
        for(let i = 0; i < 9; i++) this.mesh(new THREE.SphereGeometry(0.07, 8, 6), i % 3 ? this.M.pink : this.M.green, 0.45 + (i % 3) * 0.14, 1.06, -0.2 + Math.floor(i / 3) * 0.14, 0, g)
        box(0.55, 0.45, 0.55, this.M.pale, 1.65, 0.23, 0.1, 0.3); box(0.4, 0.35, 0.4, this.M.wood, 1.62, 0.63, 0.12, 0.7); this.mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.75, 12), this.M.wood, -1.65, 0.38, 0, 0, g)
        this.sign(shop.nombre, 0, 0.43, 0, g); g.children.at(-1).position.y = 1.95; g.children.at(-2).position.y = 1.95; g.children.at(-3).visible = false
        this.colliders.boxes.push({ x: shop.x, z: shop.z, hw: 1.3, hd: 0.55, rot: 0, top: shop.y + 1.0 }); this.shops.push(shop)
    }

    // ── asentamientos: se levantan junto al tajo mientras los peones trabajan (0..1)
    camp(site)
    {
        if(site.camp) return site.camp
        const bx = site.tipo === 'campo' ? site.x + site.w / 2 + 9 : site.x + 8, bz = site.tipo === 'campo' ? site.z : site.z + 7
        const p = this.spot(bx, bz, 5, 60) ?? { x: bx, z: bz, y: this.player.terrain(bx, bz, 90) }, g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.userData.live = true; this.scene.add(g)
        const stages = []
        const part = (at, make) => { const h = new THREE.Group(); h.userData.live = true; h.visible = false; g.add(h); make(h); stages.push({ at, h }) }
        const tent = (h, x, z, ry) =>
        {
            const shape = new THREE.Shape([new THREE.Vector2(-1.1, 0), new THREE.Vector2(1.1, 0), new THREE.Vector2(0, 1.5)]), geo = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false }); geo.translate(0, 0, -1.1)
            this.mesh(geo, this.M.cloth, x, 0.02, z, ry, h); this.mesh(new THREE.PlaneGeometry(0.7, 0.9), this.M.iron, x + Math.sin(ry) * 1.11, 0.46, z + Math.cos(ry) * 1.11, ry, h); this.mesh(new THREE.BoxGeometry(0.07, 1.62, 0.07), this.M.wood, x + Math.sin(ry) * 1.13, 0.81, z + Math.cos(ry) * 1.13, ry, h)
        }
        part(0.02, h => { for(let i = 0; i < 10; i++) this.mesh(new THREE.BoxGeometry(1.8, 0.09, 0.16), this.M.pale, -2.8, 0.06 + Math.floor(i / 4) * 0.1, 1.6 + (i % 4) * 0.19, 0, h); this.mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), this.M.wood, 2.7, 0.25, 2, 0.4, h) })
        part(0.3, h => tent(h, -2.4, -1.4, 0.5))
        part(0.55, h => { for(let i = 0; i < 9; i++) this.mesh(new THREE.DodecahedronGeometry(0.14, 0), this.M.dark, Math.cos(i * 0.7) * 0.55, 0.08, Math.sin(i * 0.7) * 0.55, i, h); for(let i = 0; i < 3; i++) { const l = this.mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 6), this.M.wood, 0, 0.12, 0, i * 1.05, h); l.rotation.z = Math.PI / 2 } h.userData.flames = [0, 1, 2].map(i => this.mesh(new THREE.ConeGeometry(0.16 - i * 0.04, 0.55 - i * 0.1, 7), this.M.fire, (i - 1) * 0.12, 0.38, (i % 2) * 0.1, 0, h)); for(const s of [-1, 1]) { const b = this.mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.4, 8), this.M.wood, s * 1.35, 0.17, 0, 0, h); b.rotation.x = Math.PI / 2 } })
        part(0.8, h => tent(h, 2.4, -1.4, -0.5))
        part(1, h => { tent(h, 0, -3.1, 0); this.sign('Campamento', 1.6, 2.4, 0, h) })
        return site.camp = { x: p.x, y: p.y, z: p.z, group: g, stages, fire: stages[2].h }
    }
    showCamp(site, progress) { const c = this.camp(site); for(const s of c.stages) s.h.visible = progress >= s.at; return c }
    fireAt(p) { for(const s of this.sites) if(s.camp && (this.vida.campos[s.id] ?? 0) >= 0.55 && Math.hypot(s.camp.x - p.x, s.camp.z - p.z) < 3.8) return s; return null }

    // ── qué hay delante de ti
    siteAt(p)
    {
        for(const s of this.sites) if(s.tipo === 'mina' && s.rocks.some(r => Math.hypot(r.x - p.x, r.z - p.z) < r.r + 0.9) && Math.abs(p.y - s.y) < 1.6) return s
        for(const s of this.sites) if(s.tipo === 'campo' && Math.abs(p.x - s.x) < s.w / 2 + 0.6 && Math.abs(p.z - s.z) < s.d / 2 + 0.6) return s
        return null
    }
    shopAt(p) { return this.shops.find(s => Math.hypot(s.x - p.x, s.z - p.z) < 2.6 && Math.abs(p.y - s.y) < 1.6) ?? null }
    waterAhead()
    {
        const p = this.player.position, h = this.player.heading
        for(const d of [0, 1.2, 2.4]) { const x = p.x + Math.sin(h) * d, z = p.z + Math.cos(h) * d, w = waterAt(x, z); if((w != null && w > this.player.terrain(x, z, p.y) - 0.05 && p.y - w < 2.5) || riverMargin(x, z) < -0.3 && p.y < 2) return true }
        return false
    }
    // la acción que ofrece la tecla E: { verbo, run() } o null
    action(open)
    {
        const p = this.player.position
        if(this.work) return { label: 'Dejar de trabajar', run: () => this.stop() }
        const shop = this.shopAt(p); if(shop) return { label: 'Comprar y vender', run: () => open.shop(shop) }
        const site = this.siteAt(p); if(site) return { label: site.tipo === 'mina' ? 'Picar' : 'Cosechar', run: () => this.start(site.tipo, site) }
        if(this.waterAhead()) return this.vida.calor > 30 ? { label: 'Beber agua', run: () => { this.vida.calor = Math.max(0, this.vida.calor - 45); this.onFind?.('Bebes agua fresca') } } : { label: 'Pescar', run: () => this.start('pesca', null) }
        return null
    }
    start(tipo, site)
    {
        if(this.player.busy || this.player.seat || !this.player.grounded) return
        if(this.vida.energia < 3) return this.onFind?.('Estás agotado: siéntate, come o duerme')
        const name = tipo === 'mina' ? 'pico' : tipo === 'campo' ? 'azada' : 'caña'
        const tool = this.tools[name] ??= apero(name, this.M.tool); this.scene.add(tool); tool.visible = false
        // de cara a la roca más cercana
        if(tipo === 'mina') { const p = this.player.position, r = [...site.rocks].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - a.r - (Math.hypot(b.x - p.x, b.z - p.z) - b.r))[0]; this.player.heading = Math.atan2(r.x - p.x, r.z - p.z) }
        this.work = { tipo, site, tool, t: 0, hit: false, period: tipo === 'pesca' ? 3.2 : tipo === 'mina' ? 1.5 : 1.8 }
    }
    stop() { if(!this.work) return; this.work.tool.visible = false; this.work = null; this.player.working = null }

    // el gesto: dónde van las manos y el apero según el momento del golpe
    pose(w)
    {
        const p = this.player.position, h = this.player.heading, f = { x: Math.sin(h), z: Math.cos(h) }, u = (w.t % w.period) / w.period
        const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
        // 0 abajo · 1 arriba
        const up = w.tipo === 'pesca' ? 0 : u < 0.55 ? ease(0, 0.55, u) : u < 0.68 ? 1 - ((u - 0.55) / 0.13) ** 2 : 0
        let phi, height, out, bow
        if(w.tipo === 'pesca') { phi = 0.75 + Math.sin(w.t * 1.3) * 0.05; height = 1.02; out = 0.3; bow = 0.05 }
        else { const top = w.tipo === 'mina' ? 1.95 : 0.9, low = w.tipo === 'mina' ? -0.42 : -0.85; phi = low + (top - low) * up; height = 0.98 + 0.5 * up * (w.tipo === 'mina' ? 1 : 0.45); out = 0.34 - 0.22 * up; bow = (w.tipo === 'mina' ? 0.42 : 0.62) * (1 - up) }
        const d = new THREE.Vector3(f.x * Math.cos(phi), Math.sin(phi), f.z * Math.cos(phi))
        const grip = new THREE.Vector3(p.x + f.x * out, p.y + height, p.z + f.z * out)
        const second = grip.clone().addScaledVector(d, w.tipo === 'pesca' ? 0.24 : 0.36)
        return { u, d, grip, hands: [{ at: second.clone().add(new THREE.Vector3(f.z * 0.05, 0, -f.x * 0.05)), w: 1 }, { at: grip.clone().add(new THREE.Vector3(-f.z * 0.05, 0, f.x * 0.05)), w: 1 }], bow }
    }
    update(dt, moving)
    {
        for(const s of this.sites) if(s.camp?.fire.visible) s.camp.fire.userData.flames.forEach((o, i) => { const k = 1 + Math.sin(performance.now() * 0.012 + i * 2) * 0.22 + Math.sin(performance.now() * 0.029 + i) * 0.12; o.scale.set(1, k, 1) })
        const w = this.work; if(!w) return
        if(moving || this.player.seat || !this.player.grounded) return this.stop()
        w.t += dt; const q = this.pose(w); this.player.working = q
        const tool = w.tool, rod = w.tipo === 'pesca'
        // el mango va a lo largo de y; la cabeza del pico y la azada queda hacia -y, la punta de la caña hacia +y
        const axis = rod ? q.d.clone() : q.d.clone().negate(), side = new THREE.Vector3(Math.cos(this.player.heading), 0, -Math.sin(this.player.heading)), third = new THREE.Vector3().crossVectors(side, axis).normalize(), x = new THREE.Vector3().crossVectors(axis, third)
        tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, axis, third)); if(!rod) tool.rotateY(Math.PI)
        tool.position.copy(q.grip).addScaledVector(q.d, rod ? 0 : 0.04); tool.visible = true
        const before = w.last ?? 0; w.last = q.u
        if(before < 0.68 && q.u >= 0.68) this.strike(w, q)
    }
    strike(w, q)
    {
        const v = this.vida, r = Math.random()
        v.energia = Math.max(0, v.energia - (w.tipo === 'pesca' ? 0.8 : 1.5)); v.comida = Math.max(0, v.comida - 0.45)
        if(w.tipo !== 'pesca') { const tip = q.grip.clone().addScaledVector(q.d, 1.05); tip.y = Math.max(tip.y, this.player.position.y + 0.1); this.onStrike?.(w.tipo, tip); for(let i = 0; i < 6; i++) this.vapour.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 1.4, Math.random() * 0.9, (Math.random() - 0.5) * 1.4, { life: 0.7, size: 0.07, grow: 2.6, alpha: 0.35, tone: w.tipo === 'mina' ? 0.6 : 0.45, drag: 2.4, rise: 0.05, fade: 1.5, soft: true }) }
        let got = null
        if(w.tipo === 'mina') got = r < w.site.oro ? 'oro' : r < w.site.oro + w.site.cuarzo ? 'cuarzo' : 'piedra'
        else if(w.tipo === 'campo') got = r < 0.8 ? CROP[w.site.crop] : null
        else got = r < 0.3 ? 'pescado' : null
        if(got) { v.add(got); this.onFind?.(got === 'oro' ? '¡Oro! +1 pepita' : `+1 ${GENERO[got].nombre.toLowerCase()}`, got) }
        if(v.energia < 3) { this.onFind?.('Estás agotado'); this.stop() }
    }
    // lo que hace el tiempo en el cuerpo: a qué tienden el frío y el calor aquí y ahora
    climate({ weather, hour, indoors, puesto })
    {
        const p = this.player.position, night = hour > 19.5 || hour < 6.5, noon = hour > 11.5 && hour < 17 ? 1 : 0, cold = coldness(p.x, p.z), dry = aridity(p.x, p.z)
        const has = (s, ...ids) => puesto[s] && (!ids.length || ids.includes(puesto[s][0])), coat = has('abrigo')
        let frio = cold * 75 + weather.fall * 30 + weather.storm * 40 + Math.min(20, weather.depth * 60) + (night ? 28 : 0) + Math.max(0, p.y - 25) * 1.4
        frio -= (coat ? 42 : 0) + (has('chaleco') ? 8 : 0) + (has('manos') ? 8 : 0) + (has('cuello') ? 5 : 0) + (has('cabeza') ? 6 : 0) + (has('botas') ? 5 : 0)
        let calor = (dry * 62 + noon * 24) * (night ? 0.25 : 1) * (1 - weather.cloud * 0.6) - cold * 60
        calor += (coat ? 24 : 0) - (has('cabeza') ? 24 : 0)
        if(indoors) { frio = 0; calor = Math.min(calor, 20) }
        if(this.fireAt(p)) frio = 0
        if(waterAt(p.x, p.z) != null || riverMargin(p.x, p.z) < 1) calor -= 25
        return { frio, calor }
    }
}
