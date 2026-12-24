// Lo que hay en el mundo para ganarse la vida: las minas, los campos, el agua para pescar, los puestos de la tienda y los asentamientos de los
// peones. También mueve al jugador mientras trabaja, come o bebe.
import * as THREE from 'three/webgpu'
import { texture, uv, vec2, float, color, mix, smoothstep, time } from 'three/tsl'
import { loadModel } from './glb.js'
import { signTexture } from './textures.js'
import { cull } from './Chunks.js'
import { FIELDS, HOUSES, HAMLETS, CITY } from '../config.js'
import { waterAt, coldness, aridity } from './wild.js'
import { riverMargin } from './river.js'
import { trackSamples } from './shapes.js'
import { alMundo } from './bocaminas.js'
import { GENERO, COSA } from '../game/Vida.js'

export const CROP = { wheat: 'trigo', corn: 'maiz', sunflower: 'pipas', lavender: 'lavanda', vine: 'uvas', orchard: 'manzana', garden: 'hortaliza' }
const CROP_NAME = { wheat: 'el trigal', corn: 'el maizal', sunflower: 'los girasoles', lavender: 'la lavanda', vine: 'la viña', orchard: 'el huerto de manzanos', garden: 'la huerta' }
const TIENDAS = [{ nombre: 'Colmado del pueblo', x: 9, z: 9 }, ...HAMLETS.map(h => ({ nombre: 'Tienda de ' + h.name, x: h.x + 7, z: h.z + 6, a: h })), { nombre: 'Almacén de Iron Bay', x: CITY.x - 14, z: CITY.z + 12, a: CITY }]
// cada trabajo: qué animación, qué herramienta y en qué momento de la animación cae el golpe (0..1)
const OFICIO = { mina: { clip: 'cortar', tool: 'pico', how: 'dos', rate: 1 }, campo: { clip: 'cavar', tool: 'azada', how: 'dos', rate: 1 }, recoger: { clip: 'plantar', rate: 1.1 }, pesca: { clip: 'pescar', tool: 'cana', how: 'caña', rate: 1 } }

export class Trabajos
{
    constructor({ scene, colliders, player, vida, vapour, minas, panos, manos, noises })
    {
        Object.assign(this, { scene, colliders, player, vida, vapour, minas, panos, manos }); this.sites = []; this.shops = []; this.work = null; this.meal = null; this.onStrike = null; this.onFind = null
        const m = this.flame = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), c = uv(), n = texture(noises.perlin, vec2(c.x.mul(0.55), c.y.mul(0.42).sub(time.mul(0.55)))).r, n2 = texture(noises.perlin, vec2(c.x.mul(1.4).add(0.3), c.y.mul(0.9).sub(time.mul(0.95)))).r
        const heat = smoothstep(0, 0.55, float(1).sub(c.x.sub(0.5).add(n.sub(0.5).mul(c.y).mul(0.5)).abs().mul(2.3)).sub(c.y.mul(0.95)).add(n.mul(0.65)).add(n2.mul(0.35)).sub(0.42)); m.colorNode = mix(color('#ff3c08'), color('#ffe28a'), heat.mul(heat)).mul(1.5); m.opacityNode = smoothstep(0.02, 0.4, heat).mul(smoothstep(0, 0.08, c.y)); m.userData.live = true
    }
    piece(name, variant, change) { return this.panos.piece(this.root, name, variant, change) }

    // cuando ya están las casas y el tren: busca un claro para cada puesto
    async build()
    {
        this.root = (await loadModel('mercado')).scene; await this.minas.load(); this.minas.lantern = (inner) => this.piece('farol', '·', inner)
        this.tools = Object.fromEntries(['pico', 'azada', 'cana'].map(n => { const g = this.piece(n); g.traverse(o => { o.frustumCulled = false; if(o.isMesh) o.userData.live = true }); return [n, g] })); this.food = new Map()
        const rails = [...trackSamples(3)], ground = (x, z) => this.player.terrain(x, z, 90)
        const free = (x, z, r) =>
        {
            const g = ground(x, z)
            for(let a = 0; a < 6.28; a += 0.785) for(const d of [r, r * 0.5]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = ground(px, pz); if(Math.abs(h - g) > 0.4 || this.colliders.column(px, pz, 0.3, g - 0.5) > h + 0.35 || this.player.forbidden(px, pz)) return false }
            if(this.colliders.column(x, z, 0.4, g - 0.5) > g + 0.35) return false
            if(rails.some(p => Math.abs(p.x - x) < r + 4 && Math.abs(p.z - z) < r + 4)) return false
            if(HOUSES.some(h => Math.hypot(h.x - x, h.z - z) < r + 8)) return false
            return !FIELDS.some(f => Math.abs(f.x - x) < f.w / 2 + r && Math.abs(f.z - z) < f.d / 2 + r)
        }
        const spot = this.spot = (x, z, r, far = 90) => { for(let d = 0; d < far; d += 2.5) for(let k = 0, n = Math.max(1, Math.round(d * 2)); k < n; k++) { const a = k / n * 6.283, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if(free(px, pz, r)) return { x: px, z: pz, y: ground(px, pz) } } return null }
        for(const m of this.minas.list) this.sites.push({ id: m.id, tipo: 'mina', nombre: m.nombre, mina: m, x: m.x, z: m.z, y: m.y, puestos: this.minas.hollow.vetas.map(v => ({ ...alMundo(m, v.x - Math.sin(v.rot) * 0.85, v.z - Math.cos(v.rot) * 0.85), rot: v.rot + m.rot })) })
        for(const [i, f] of FIELDS.entries()) this.sites.push({ id: 'campo' + i, tipo: 'campo', nombre: CROP_NAME[f.crop][0].toUpperCase() + CROP_NAME[f.crop].slice(1) + ' ' + this.near(f.x, f.z), x: f.x, z: f.z, w: f.w, d: f.d, crop: f.crop, y: ground(f.x, f.z) })
        for(const t of TIENDAS) { const p = spot(t.x, t.z, 2.9, 40); if(p) this.puesto({ ...t, ...p }) }
        this.ready = true
    }
    near(x, z) { let best = 'del pueblo', d = 120; for(const h of HAMLETS) { const q = Math.hypot(h.x - x, h.z - z); if(q < d) { d = q; best = 'de ' + h.name } } return best }

    puesto(shop)
    {
        // el mostrador mira a la plaza
        const g = new THREE.Group(), rot = Math.atan2((shop.a?.x ?? 0) - shop.x, (shop.a?.z ?? 0) - shop.z); g.position.set(shop.x, shop.y, shop.z); g.rotation.y = rot; this.scene.add(g); g.add(this.piece('puesto'))
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.84, 0.26), new THREE.MeshStandardNodeMaterial({ map: signTexture(shop.nombre, { width: 1024, height: 146, bg: '#3f2c1e', fg: '#f0dcae', font: `${shop.nombre.length > 24 ? 56 : 70}px Rye, Georgia, serif` }), roughness: 0.75 })); sign.position.set(0, 2.44, 1.023); g.add(sign); cull([{ x: shop.x, z: shop.z }], [g], 170)
        const s = Math.sin(rot), c = Math.cos(rot), at = (x, z) => ({ x: shop.x + x * c + z * s, z: shop.z - x * s + z * c }), C = this.colliders
        C.boxes.push({ ...at(0, 0.5), hw: 1.4, hd: 0.44, rot, top: shop.y + 0.9 }, { ...at(0, -0.85), hw: 1.42, hd: 0.14, rot, h: shop.y + 2.6 }, { ...at(1.88, 0.4), hw: 0.33, hd: 0.26, rot: rot + 0.1, top: shop.y + 0.62 }); for(const [x, z, r, t] of [[-1.75, 0.55, 0.25, 0.55], [-1.8, -0.05, 0.25, 0.55], [1.72, 0.98, 0.18, 0.34], [1.38, -0.92, 0.08], [-1.38, -0.92, 0.08]]) C.circles.push({ ...at(x, z), r, ...(t ? { top: shop.y + t } : {}) })
        shop.front = at(0, 1.55); this.shops.push(shop)
    }

    // ── asentamientos: se levantan junto al tajo mientras los peones trabajan (0..1)
    camp(site)
    {
        if(site.camp) return site.camp
        const w = site.mina ? alMundo(site.mina, 13, 11) : { x: site.x + site.w / 2 + 10, z: site.z }, p = this.spot(w.x, w.z, 5.6, 70) ?? { ...w, y: this.player.terrain(w.x, w.z, 90) }, g = new THREE.Group(), rot = Math.atan2(site.x - p.x, site.z - p.z); g.position.set(p.x, p.y, p.z); g.rotation.y = rot; this.scene.add(g)
        const stages = [0.02, 0.3, 0.55, 0.8, 1].map((at, i) => { const h = this.piece('camp_' + i); h.visible = false; g.add(h); return { at, h } })
        const fire = stages[2].h; for(const a of [0, 1.05, 2.1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.85), this.flame); q.position.y = 0.5; q.rotation.y = a; q.renderOrder = 6; fire.add(q) }
        const text = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.27), new THREE.MeshStandardNodeMaterial({ map: signTexture('CAMPAMENTO', { width: 768, height: 168, bg: '#a98a62', fg: '#3a2412', font: '84px Rye, Georgia, serif' }), roughness: 0.85 })); text.position.set(1.3, 1.35, 3.485); stages[4].h.add(text)
        const s = Math.sin(rot), c = Math.cos(rot), at = (x, z) => ({ x: p.x + x * c + z * s, z: p.z - x * s + z * c })
        cull([{ x: p.x, z: p.z }], [g], 200); return site.camp = { x: p.x, y: p.y, z: p.z, rot, group: g, stages, at, solid: 0, seats: [[0.3, 1.75], [2.4, 1.8], [4.4, 1.8]].map(([a, r]) => ({ ...at(Math.cos(a) * r, Math.sin(a) * r), rot: rot + Math.atan2(-Math.cos(a), -Math.sin(a)) })) }
    }
    showCamp(site, progress)
    {
        const c = this.camp(site), C = this.colliders; c.stages.forEach((s, i) =>
        {
            s.h.visible = progress >= s.at; if(!s.h.visible || c.solid > i) return; c.solid = i + 1
            const tent = (x, z, r) => { for(const q of [-1, 1]) C.boxes.push({ ...c.at(x + Math.cos(r) * 0.95 * q, z - Math.sin(r) * 0.95 * q), hw: 0.32, hd: 1.55, rot: c.rot + r, h: c.y + 1.4 }) }
            if(i === 0) C.boxes.push({ ...c.at(-3.1, 1.8), hw: 1.05, hd: 0.42, rot: c.rot, top: c.y + 0.35 }); if(i === 1) tent(-2.9, -1.7, 0.75); if(i === 3) tent(2.9, -1.7, -0.75); if(i === 4) { tent(0, -4.4, 0); C.boxes.push({ ...c.at(3.3, 0.6), hw: 0.75, hd: 0.38, rot: c.rot, top: c.y + 0.75 }) }
            if(i === 2) { C.circles.push({ ...c.at(0, 0), r: 0.62, top: c.y + 0.25 }); for(const q of c.seats) { C.boxes.push({ x: q.x, z: q.z, hw: 0.75, hd: 0.19, rot: q.rot, top: c.y + 0.38 }); C.seats.push({ x: q.x, z: q.z, y: c.y + 0.4, rot: q.rot, ahead: 0.5 }) } }
        })
        return c
    }
    fireAt(p) { for(const s of this.sites) if(s.camp && (this.vida.campos[s.id] ?? 0) >= 0.55 && Math.hypot(s.camp.x - p.x, s.camp.z - p.z) < 3) return s; return null }

    // ── qué hay delante de ti
    siteAt(p)
    {
        const m = this.minas.active; if(m && (this.minas.within(p) || (Math.hypot(m.x - p.x, m.z - p.z) < 13 && Math.abs(p.y - m.y) < 2.5))) return this.sites.find(s => s.id === m.id)
        for(const s of this.sites) if(s.tipo === 'campo' && Math.abs(p.x - s.x) < s.w / 2 + 0.6 && Math.abs(p.z - s.z) < s.d / 2 + 0.6) return s
        return null
    }
    shopAt(p) { return this.shops.find(s => Math.hypot(s.front.x - p.x, s.front.z - p.z) < 1.7 && Math.abs(p.y - s.y) < 1.6) ?? null }
    cartAt(p) { const m = this.minas.active; return m && Math.abs(p.y - m.y) < 1.2 ? m.carts?.find(c => Math.hypot(c.x - p.x, c.z - p.z) < 1.35) ?? null : null }
    waterAhead()
    {
        const p = this.player.position, h = this.player.heading; if(this.minas.within(p) || this.player.aboard || this.player.puentes?.floorAt(p.x, p.z, p.y) != null) return false
        for(const d of [0, 1.2, 2.4]) { const x = p.x + Math.sin(h) * d, z = p.z + Math.cos(h) * d, w = waterAt(x, z); if((w != null && w > this.player.terrain(x, z, p.y) - 0.05 && p.y - w < 2.5) || riverMargin(x, z) < -0.3 && p.y < 2) return true }
        return false
    }
    // la acción que ofrece la tecla E: { label, run() } o null
    action(open)
    {
        const p = this.player.position; if(this.player.swimming) return null
        if(this.work) return { label: 'Dejar de trabajar', run: () => this.stop() }
        const land = this.tierras?.action(open); if(land) return land
        const shop = this.shopAt(p); if(shop) return { label: 'Comprar y vender', run: () => open.shop(shop) }
        const cart = this.cartAt(p), ore = ['piedra', 'cuarzo', 'oro'].some(k => this.vida.bolsa[k]); if(cart && ore) return { label: 'Vaciar el mineral en la vagoneta', run: () => { const got = this.vida.cart(); this.onStrike?.('cart'); this.onFind?.(`La vagoneta se lo lleva al pueblo: +${got} $`) } }
        const site = this.siteAt(p)
        if(site?.tipo === 'mina') { if(this.minas.aim(p, this.player.heading)) return { label: 'Picar', run: () => this.start('mina', site) }; return null }
        if(site) return { label: 'Cosechar', run: () => this.start(/garden|lavender|orchard|vine/.test(site.crop) ? 'recoger' : 'campo', site) }
        if(this.waterAhead()) return this.vida.calor > 30 ? { label: 'Beber agua', run: () => { this.vida.calor = Math.max(0, this.vida.calor - 45); this.consume(null, 'coger'); this.onFind?.('Bebes agua fresca') } } : { label: 'Pescar', run: () => this.start('pesca', null) }
        return null
    }
    start(tipo, site)
    {
        const pl = this.player; if(pl.busy || pl.seat || !pl.grounded || this.meal) return
        if(this.vida.energia < 3) return this.onFind?.('Estás agotado: siéntate, come o duerme')
        const o = OFICIO[tipo], clip = pl.character.clips[o.clip]; if(!clip) return; if(o.tool) this.manos.hold(this.tools[o.tool], o.how); this.work = { tipo, site, o, clip, t: 0, low: 0 }
    }
    stop() { if(!this.work) return; this.work = null; this.manos.drop(); this.player.working = null }
    // comer o beber: la mano a la boca con lo que sea
    consume(id, name = 'cafe')
    {
        if(this.work || this.player.seat || !this.player.grounded || !this.player.character.clips[name]) return; if(id && this.root) { let g = this.food.get(id); if(!g) { g = this.piece(id); const s = { pan: 0.62, queso: 0.5, estofado: 0.8, uvas: 0.8, pescado: 0.7, cantimplora: 0.75, hortaliza: 0.6 }[id] ?? 1; g.scale.setScalar(s); g.traverse(o => { if(o.isMesh) o.userData.live = true }); this.food.set(id, g) } this.manos.hold(g, 'mano') }
        this.meal = { clip: this.player.character.clips[name], name, t: 0 }
    }

    update(dt, moving)
    {
        const pl = this.player, m = this.meal
        if(m) { m.t += dt; if(moving || m.t > Math.min(3.6, m.clip.duration)) { this.meal = null; this.manos.drop(); pl.working = null } else pl.working = { pose: { name: m.name, time: m.t % m.clip.duration, fade: 7 } } }
        const w = this.work; if(!w) return; if(moving || pl.seat || !pl.grounded) return this.stop()
        w.t += dt * w.o.rate; pl.working = { pose: { name: w.o.clip, time: w.t % w.clip.duration, fade: 8 } }
        // el golpe cae cuando las manos, que bajaban deprisa, se paran
        const h = this.manos.height?.() ?? 0, v = (h - (w.h ?? h)) / Math.max(dt, 1e-3); w.h = h; w.rest = (w.rest ?? 0) - dt
        if(w.o.how === 'dos') { if(w.v < -1.1 && v > w.v * 0.45 && w.rest < 0) { w.rest = 0.7; this.strike(w) } } else if((w.beat = (w.beat ?? 0) + dt) > (w.tipo === 'pesca' ? 3.2 : 2.2)) { w.beat = 0; this.strike(w) }
        w.v = v
        // según se abre hueco, se va avanzando
        if(w.tipo === 'mina' && (w.look = (w.look ?? 0) - dt) < 0) { w.look = 0.3; const a = this.minas.aim(pl.position, pl.heading, 2.6); w.gap = a ? a.t : 0; if(!a) { this.onFind?.('Has abierto paso: busca otra pared'); return this.stop() } }
        if(w.gap > 0.95) { const d = Math.min(0.5 * dt, w.gap - 0.95), from = { x: pl.position.x, z: pl.position.z }; pl.position.x += Math.sin(pl.heading) * d; pl.position.z += Math.cos(pl.heading) * d; this.minas.confine(pl.position, from, 0.3); w.gap -= d }
    }
    get reach() { const p = this.player.position, h = this.player.heading; return { x: p.x + Math.sin(h) * 0.9, y: p.y + 0.05, z: p.z + Math.cos(h) * 0.9 } }
    strike(w)
    {
        const v = this.vida, r = Math.random(), P = this.player; let got = null, tip = this.reach
        if(w.tipo === 'mina')
        {
            const hit = this.minas.dig(P.position, P.heading); if(!hit) return; tip = hit; if(hit.stop) { this.onFind?.(hit.stop); this.onStrike?.('mina', tip, 0); return this.stop() }
            const rich = hit.vein > 0.25; got = rich ? r < 0.3 + hit.mine.oro ? 'oro' : r < 0.9 ? 'cuarzo' : 'piedra' : r < 0.04 ? 'cuarzo' : r < 0.6 ? 'piedra' : null
            if(rich && !w.seam) { w.seam = true; this.onFind?.('¡Una veta! Síguela') } else if(!rich) w.seam = false; w.vein = hit.vein
        }
        else if(w.tipo === 'pesca') got = r < 0.3 ? 'pescado' : null
        else got = r < 0.82 ? CROP[w.site.crop] : null
        v.energia = Math.max(0, v.energia - (w.tipo === 'pesca' ? 0.8 : w.tipo === 'mina' ? 0.75 : 1)); v.comida = Math.max(0, v.comida - 0.25); this.onStrike?.(w.tipo, tip, w.vein ?? 0)
        if(w.tipo !== 'pesca') for(let i = 0; i < 5; i++) this.vapour.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 0.9, Math.random() * 0.5, (Math.random() - 0.5) * 0.9, { life: 1.2, size: 0.09, grow: 3, alpha: w.tipo === 'mina' ? 0.16 : 0.24, tone: w.tipo === 'mina' ? 0.42 : 0.45, drag: 2.4, rise: 0.05, fade: 1.5, soft: true })
        const own = w.site && v.fincas[w.site.id] !== undefined, twice = own && w.tipo !== 'mina' ? 2 : 1 // en tu campo, todo para ti
        if(got) { if(v.add(got, twice)) this.onGain?.(got, twice); else { this.onFind?.('La mochila va llena: vacíala en la vagoneta o en una tienda'); if(w.tipo !== 'mina') this.stop() } }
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
        if(this.minas.within(p)) { frio = 12; calor = 8 }
        if(indoors) { frio = 0; calor = Math.min(calor, 20) }
        if(this.fireAt(p)) frio = 0
        if(waterAt(p.x, p.z) != null || riverMargin(p.x, p.z) < 1) calor -= 25
        return { frio, calor }
    }
}
void COSA; void GENERO
