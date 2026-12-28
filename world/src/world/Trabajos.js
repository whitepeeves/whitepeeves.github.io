// Lo que hay en el mundo para ganarse la vida: las minas, los campos, el agua para pescar, los puestos de la tienda y los asentamientos de los
// peones. También mueve al jugador mientras trabaja, come o bebe.
import * as THREE from 'three/webgpu'
import { texture, uv, vec2, float, color, mix, smoothstep, time } from 'three/tsl'
import { loadModel } from './glb.js'
import { signTexture } from './textures.js'
import { cull } from './Chunks.js'
import { FIELDS, HOUSES, HAMLETS, CITY, enValle } from '../config.js'
import { waterAt, coldness, aridity, valley } from './wild.js'
import { coastZ, SAND } from './coast.js'
import { riverMargin } from './river.js'
import { trackSamples } from './shapes.js'
import { alMundo } from './bocaminas.js'
import { Mason, stuff } from './mason.js'
import { GENERO, COSA, RECETA } from '../game/Vida.js'

export const CROP = { wheat: 'trigo', corn: 'maiz', sunflower: 'pipas', lavender: 'lavanda', vine: 'uvas', orchard: 'manzana', garden: 'hortaliza' }
const CROP_NAME = { wheat: 'el trigal', corn: 'el maizal', sunflower: 'los girasoles', lavender: 'la lavanda', vine: 'la viña', orchard: 'el huerto de manzanos', garden: 'la huerta' }
const TIENDAS = [{ nombre: 'Colmado del pueblo', x: 9, z: 9 }, ...HAMLETS.map(h => ({ nombre: 'Tienda de ' + h.name, x: h.x + 7, z: h.z + 6, a: h })), ...globalThis.__ISLA ? [] : [{ nombre: 'Almacén de Iron Bay', x: CITY.x - 14, z: CITY.z + 12, a: CITY }]]
// cada trabajo: qué animación, qué herramienta y en qué momento de la animación cae el golpe (0..1)
const OFICIO = { tala: { clip: 'cortar', tool: 'hacha', how: 'dos', rate: 1.05 }, obra: { rate: 1 }, mina: { clip: 'cortar', tool: 'pico', how: 'dos', rate: 1 }, campo: { clip: 'cavar', tool: 'azada', how: 'dos', rate: 1 }, recoger: { clip: 'plantar', rate: 1.1 }, pesca: { clip: 'pescar', tool: 'cana', how: 'caña', rate: 1 } }

// talas: claros donde se cortan pinos para sacar traviesas. Se busca el llano más próximo a cada punto
const TALAS = enValle([{ nombre: 'Tala del Refugio', x: -58, z: -36 }, { nombre: 'Tala del istmo', x: 640, z: -1180 }, { nombre: 'Tala de Eastgate', x: 1150, z: -380 }, { nombre: 'Tala de las Secuoyas', x: -960, z: -1880 }, { nombre: 'Tala de Westwind', x: -1010, z: -1060 }])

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
        TALAS.forEach((t, i) => { const p = spot(t.x, t.z, 6.2, 130); if(p) this.sites.push(this.clearing({ id: 'tala' + i, tipo: 'tala', nombre: t.nombre, w: 11, d: 10, ...p }, i)) })
        for(const t of TIENDAS) { const p = spot(t.x, t.z, 2.9, 40); if(p) this.puesto({ ...t, ...p }) }
        this.ready = true
    }
    near(x, z) { let best = 'del pueblo', d = 120; for(const h of HAMLETS) { const q = Math.hypot(h.x - x, h.z - z); if(q < d) { d = q; best = 'de ' + h.name } } return best }

    // una tala: troncos tumbados a medio trocear, tocones, una pila de leña rajada y el caballete
    clearing(site, i)
    {
        const k = new Mason(640 + i), bark = stuff('log_side'), cut = stuff('log_end'), g = new THREE.Group(), y = (x, z) => this.player.terrain(site.x + x, site.z + z, 90) - site.y, C = this.colliders; g.position.set(site.x, site.y, site.z); this.scene.add(g); site.puestos = []
        const trunk = (x, z, rot, L, r) =>
        {
            const c = Math.cos(rot), s = Math.sin(rot), h = Math.max(y(x, z), y(x + c * L / 2, z + s * L / 2), y(x - c * L / 2, z - s * L / 2)) + r * 0.9, a = [x - c * L / 2, h, z - s * L / 2], b = [x + c * L / 2, h, z + s * L / 2]; k.log(bark, a, b, r, { sides: 14, taper: 0.86 }); for(const [e, q, t] of [[a, r * 0.97, -1], [b, r * 0.83, 1]]) k.log(cut, e, [e[0] + c * 0.012 * t, e[1], e[2] + s * 0.012 * t], q, { sides: 14, taper: 1 })
            for(let n = 0; n < 5; n++) { const u = k.R(-0.42, 0.42) * L, w = k.R(-1, 1), px = x + c * u, pz = z + s * u; k.log(bark, [px, h, pz], [px - s * w * (r + 0.16), h + r * 0.9 + k.R(0.05, 0.2), pz + c * w * (r + 0.16)], 0.045, { sides: 6 }) }
            C.boxes.push({ x: site.x + x, z: site.z + z, hw: L / 2, hd: r * 0.92, rot: -rot, top: site.y + h + r * 0.9 }); for(const u of [-0.25, 0.22]) for(const e of [-1, 1]) site.puestos.push({ x: site.x + x + c * u * L - s * e * (r + 0.62), z: site.z + z + s * u * L + c * e * (r + 0.62), rot: Math.atan2(s * e, -c * e) })
        }
        trunk(-1.3, -1.5, 0.35, 6.4, 0.36); trunk(1.6, 1.7, -0.5, 5.2, 0.3)
        for(const [x, z, r] of [[-3.9, 1.7, 0.4], [3.7, -2.4, 0.34], [-0.4, 4.1, 0.3], [4.2, 3.4, 0.37]]) { const h = y(x, z); k.log(bark, [x, h - 0.2, z], [x, h + 0.42, z], r, { sides: 14, taper: 0.93 }); k.log(cut, [x, h + 0.42, z], [x, h + 0.434, z], r * 0.92, { sides: 14, taper: 1 }); for(let n = 0; n < 5; n++) { const a = n * 1.26 + x; k.log(bark, [x + Math.cos(a) * r * 0.6, h + 0.16, z + Math.sin(a) * r * 0.6], [x + Math.cos(a) * r * 1.7, h - 0.08, z + Math.sin(a) * r * 1.7], 0.09, { sides: 7, taper: 0.4 }) } C.circles.push({ x: site.x + x, z: site.z + z, r: r + 0.06, top: site.y + h + 0.42 }) }
        const px = -4, pz = -3.4, h = y(px, pz); for(let r = 0; r < 5; r++) for(let n = 0; n < 9 - r; n++) { const x = px - 1.1 + n * 0.27 + r * 0.135, L = 0.5 + k.R(-0.03, 0.03), z = pz + k.R(-0.03, 0.03), at = h + 0.13 + r * 0.225; k.log(bark, [x, at, z - L], [x, at, z + L], 0.128, { sides: 9, taper: 0.95 }); for(const e of [-1, 1]) k.log(cut, [x, at, z + L * e], [x, at, z + (L + 0.008) * e], 0.12, { sides: 9, taper: 1 }) } C.boxes.push({ x: site.x + px, z: site.z + pz, hw: 1.3, hd: 0.55, rot: 0, top: site.y + h + 1.1 })
        k.build(g, { distance: 170 }); return site
    }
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
        const w = site.mina ? alMundo(site.mina, 13, 11) : { x: site.x + site.w / 2 + 10, z: site.z }, p = this.spot(w.x, w.z, 5.6, 70) ?? { ...w, y: this.player.terrain(w.x, w.z, 90) }
        const c = site.camp = this.monta(p, Math.atan2(site.x - p.x, site.z - p.z)); cull([{ x: p.x, z: p.z }], [c.group], 200); return c
    }
    // las tiendas, la lumbre y el cartel de un campamento cualquiera, aún sin levantar
    monta(p, rot)
    {
        const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = rot; this.scene.add(g)
        const stages = [0.02, 0.3, 0.55, 0.8, 1].map((at, i) => { const h = this.piece('camp_' + i); h.visible = false; g.add(h); return { at, h } })
        const fire = stages[2].h; for(const a of [0, 1.05, 2.1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.85), this.flame); q.position.y = 0.5; q.rotation.y = a; q.renderOrder = 6; fire.add(q) }
        const text = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.27), new THREE.MeshStandardNodeMaterial({ map: signTexture('CAMPAMENTO', { width: 768, height: 168, bg: '#a98a62', fg: '#3a2412', font: '84px Rye, Georgia, serif' }), roughness: 0.85 })); text.userData.propio = true; text.position.set(1.3, 1.35, 3.485); stages[4].h.add(text)
        const s = Math.sin(rot), c = Math.cos(rot), at = (x, z) => ({ x: p.x + x * c + z * s, z: p.z - x * s + z * c })
        return { x: p.x, y: p.y, z: p.z, rot, group: g, stages, at, solid: 0, seats: [[0.3, 1.75], [2.4, 1.8], [4.4, 1.8]].map(([a, r]) => ({ ...at(Math.cos(a) * r, Math.sin(a) * r), rot: rot + Math.atan2(-Math.cos(a), -Math.sin(a)) })) }
    }
    showCamp(site, progress) { return this.alza(this.camp(site), progress) }
    alza(c, progress)
    {
        const C = this.colliders; c.stages.forEach((s, i) =>
        {
            s.h.visible = progress >= s.at; if(!s.h.visible || c.solid > i) return; c.solid = i + 1
            const tent = (x, z, r) => { for(const q of [-1, 1]) C.boxes.push({ ...c.at(x + Math.cos(r) * 0.95 * q, z - Math.sin(r) * 0.95 * q), hw: 0.32, hd: 1.55, rot: c.rot + r, h: c.y + 1.4 }) }
            if(i === 0) C.boxes.push({ ...c.at(-3.1, 1.8), hw: 1.05, hd: 0.42, rot: c.rot, top: c.y + 0.35 }); if(i === 1) tent(-2.9, -1.7, 0.75); if(i === 3) tent(2.9, -1.7, -0.75); if(i === 4) { tent(0, -4.4, 0); C.boxes.push({ ...c.at(3.3, 0.6), hw: 0.75, hd: 0.38, rot: c.rot, top: c.y + 0.75 }) }
            if(i === 2) { C.circles.push({ ...c.at(0, 0), r: 0.62, top: c.y + 0.25 }); for(const q of c.seats) { C.boxes.push({ x: q.x, z: q.z, hw: 0.75, hd: 0.19, rot: q.rot, top: c.y + 0.38 }); C.seats.push({ x: q.x, z: q.z, y: c.y + 0.4, rot: q.rot, ahead: 0.5 }) } }
        })
        return c
    }
    fireAt(p) { for(const s of this.sites) if(s.camp && (this.vida.campos[s.id] ?? 0) >= 0.55 && Math.hypot(s.camp.x - p.x, s.camp.z - p.z) < 3) return s; for(const f of this.fogatas ?? []) if(Math.hypot(f.x - p.x, f.z - p.z) < 2.8) return f; for(const c of this.campamentos?.list ?? []) if(c.k >= 0.5 && Math.hypot(c.camp.x - p.x, c.camp.z - p.z) < 3) return c; return null }

    // ── qué hay delante de ti
    siteAt(p)
    {
        const m = this.minas.active; if(m && (this.minas.enMina(p) || (Math.hypot(m.x - p.x, m.z - p.z) < 13 && Math.abs(p.y - m.y) < 2.5))) return this.sites.find(s => s.id === m.id)
        for(const s of this.sites) if(s.tipo === 'tala' && Math.hypot(p.x - s.x, p.z - s.z) < 5.8 && Math.abs(p.y - s.y) < 2) return s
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
    // arena seca que se puede sacar: la playa del sur y el desierto
    playa(p) { if(this.minas.within(p) || this.player.puentes?.floorAt(p.x, p.z, p.y) != null || this.player.interiors?.current || this.waterAhead()) return false; const d = coastZ(p.x) - p.z; return valley(p.x, p.z) ? d > 1 && d < SAND - 5 && p.y < 0.6 : aridity(p.x, p.z) > 0.75 && this.player.slope < 0.3 && !this.caminos?.at(p.x, p.z) }
    // obras que se pueden trabajar desde aquí: un banco de taller, una casa, un taller, la vía o el camino que se pisa
    job(p)
    {
        const go = (label, o) => ({ label, run: () => this.start('obra', o) })
        const b = this.talleres?.benchAt(p); if(b) { const r = RECETA[b.que], clip = this.player.character.clips[b.clip] ? b.clip : 'cavar'; return go(r.hacer, { id: 'taller', clip, tool: b.tool === 'tablon' ? null : b.tool, bench: b, t2: b.t, face: b.rot, hit: () => this.talleres.make(b.que, r.golpe / r.da), gain: [b.que, r.golpe], sound: { martillo: 'yunque', pico: 'mina', sierra: 'campo' }[b.tool] ?? 'campo', dust: b.que === 'grava' }) }
        const t = this.talleres?.workAt(p); if(t) return go(`Construir: ${t.nombre.toLowerCase()}`, { id: 'taller', clip: 'clavar', tool: 'martillo', hit: () => this.talleres.hit(t), sound: 'martillo' })
        const l = this.tierras?.workAt(p); if(l) return go('Construir la casa', { id: 'casa', clip: 'clavar', tool: 'martillo', hit: () => this.tierras.hit(l), sound: 'martillo' })
        const cava = this.tunel?.trabajo(p, go); if(cava) return cava
        const v = this.ferro?.workAt(p); if(v) return go('Tender vía', { id: 'via', clip: 'cortar', tool: 'pico', hit: (q) => this.ferro.hit(v) ?? (this.ferro.workAt(q) ? null : 'fin'), sound: 'mina', dust: true })
        const c = this.caminos?.action(); if(c) return { label: c.label, run: () => { const o = c.start(); if(!o) return; const q = this.caminos.faena(o); this.start('obra', { id: 'camino', clip: q.clip, tool: q.tool, face: this.caminos.cara(o), hit: (p) => this.caminos.hit(o, p), sound: q.sound, dust: !/mortero|lechada/.test(q.id) }) } }
        return null
    }
    // la acción que ofrece la tecla E: { label, run() } o null
    action(open)
    {
        const p = this.player.position; if(this.player.swimming) return null
        if(this.work) return { label: 'Dejar de trabajar', run: () => this.stop() }
        const huerta = this.cultivos?.action(); if(huerta) return huerta.run ? huerta : { label: huerta.label, run: () => { const { h, F } = huerta; this.start('obra', { id: 'huerta', clip: F.clip, tool: F.tool, hit: () => this.cultivos.golpe(h), sound: F.sound, dust: F.sound === 'campo' }) } }
        const pueblo = this.pueblos?.action(); if(pueblo) return pueblo; const land = this.tierras?.action(open) ?? this.ferro?.action(open) ?? this.talleres?.action(open); if(land) return land; const job = this.job(p); if(job) return job
        const shop = this.shopAt(p); if(shop) return { label: 'Comprar y vender', run: () => open.shop(shop) }
        const cart = this.cartAt(p), ore = ['piedra', 'cuarzo', 'oro', 'hierro'].some(k => this.vida.bolsa[k]); if(cart && ore) return { label: 'Vaciar el mineral en la vagoneta', run: () => { const v = this.vida, load = v.envio ? (v.bolsa.piedra ?? 0) + (v.bolsa.hierro ?? 0) : 0, got = v.cart(); this.onStrike?.('cart'); this.onFind?.(load ? `La vagoneta deja ${load} de material en el almacén${got ? ` y vende el resto: +${got} $` : ''}` : `La vagoneta se lo lleva al pueblo: +${got} $`) } }
        if(this.playa(p)) return { label: 'Sacar arena', run: () => this.start('obra', { id: 'arena', clip: 'cavar2', tool: 'pala', sound: 'campo', dust: true, hit: (q) => this.playa(q) ? this.vida.add('arena', 1) ? null : (this.onFind?.('La mochila va llena: manda la arena al almacén (Mochila → Obras)'), 'fin') : 'fin', gain: ['arena', 1] }) }
        const site = this.siteAt(p)
        if(site?.tipo === 'mina') { if(this.minas.aim(p, this.player.heading)) return { label: 'Picar', run: () => this.start('mina', site) }; return null }
        if(site?.tipo === 'tala') return { label: 'Cortar madera', run: () => this.start('tala', site) }
        if(site) return { label: 'Cosechar', run: () => this.start(/garden|lavender|orchard|vine/.test(site.crop) ? 'recoger' : 'campo', site) }
        if(this.waterAhead()) return this.vida.calor > 30 ? { label: 'Beber agua', run: () => { this.vida.calor = Math.max(0, this.vida.calor - 45); this.consume(null, 'coger'); this.onFind?.('Bebes agua fresca') } } : { label: 'Pescar', run: () => this.start('pesca', null) }
        return null
    }
    // los aperos sin modelo propio se toman de los de los vecinos
    tool(n) { if(!this.tools[n]) { const k = this.gente.tools.kind(n).mesh, g = new THREE.Group(), q = new THREE.Mesh(k.geometry, k.material); q.frustumCulled = false; q.castShadow = true; q.userData.live = true; g.add(q); g.userData.live = true; this.tools[n] = g } return this.tools[n] }
    start(tipo, site)
    {
        const pl = this.player; if(pl.busy || pl.seat || !pl.grounded || this.meal) return
        if(this.vida.energia < 3) return this.onFind?.('Estás agotado: siéntate, come o duerme')
        const o = tipo === 'obra' ? { rate: 1, clip: site.clip, tool: site.tool, how: site.tool === 'pison' ? 'pisón' : ['pico', 'hacha', 'azada', 'pala', 'guadana'].includes(site.tool) ? 'dos' : ['martillo', 'maceta', 'sierra'].includes(site.tool) ? 'puño' : site.tool ? 'dos' : null, beat: /cortar|cavar/.test(site.clip) ? 0 : site.clip === 'apisonar' ? 1.3 : 1.25 } : OFICIO[tipo], clip = pl.character.clips[o.clip]; if(site?.face !== undefined) { pl.heading = site.face } if(!clip) return; if(o.tool) this.manos.hold(this.tool(o.tool), o.how); this.work = { tipo, site, o, clip, t: 0, low: 0, t2: site?.t2, bench: site?.bench }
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
        if(w.o.how === 'dos' && !w.o.beat) { if(w.v < -1.1 && v > w.v * 0.45 && w.rest < 0) { w.rest = 0.7; this.strike(w) } } else if((w.beat = (w.beat ?? 0) + dt) > (w.o.beat || (w.tipo === 'pesca' ? 3.2 : 2.2))) { w.beat = 0; this.strike(w) }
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
            const rich = hit.vein > 0.25; got = rich ? r < 0.3 + hit.mine.oro ? 'oro' : r < 0.9 ? 'cuarzo' : 'piedra' : r < 0.04 ? 'cuarzo' : r < 0.46 ? 'piedra' : r < 0.68 ? 'hierro' : null
            if(rich && !w.seam) { w.seam = true; this.onFind?.('¡Una veta! Síguela') } else if(!rich) w.seam = false; w.vein = hit.vein
        }
        else if(w.tipo === 'obra')
        {
            const s = w.site, no = s.hit(P.position); this.onStrike?.(s.sound ?? 'campo', tip, 0); v.energia = Math.max(0, v.energia - 0.35); v.comida = Math.max(0, v.comida - 0.12); if(s.gain && !no) this.onGain?.(...s.gain)
            if(s.dust) for(let i = 0; i < 4; i++) this.vapour.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 0.8, Math.random() * 0.5, (Math.random() - 0.5) * 0.8, { life: 1.1, size: 0.08, grow: 3, alpha: 0.2, tone: 0.5, drag: 2.4, rise: 0.05, fade: 1.5, soft: true })
            if(no === 'fin' && s.id === 'camino' && v.energia >= 3) { this.stop(); const c = this.caminos.action() && this.job(P.position); return c?.run() } // cambia de capa y de herramienta sin soltar la obra
            if(no) { if(no !== 'fin') this.onFind?.(s.id === 'huerta' ? `Falta ${no}` : `Falta ${no}: cómpralo o hazlo en un taller (Mochila → Obras)`); this.stop() } else if(v.energia < 3) { this.onFind?.('Estás agotado'); this.stop() } return
        }
        else if(w.tipo === 'tala') got = r < 0.72 ? 'madera' : null
        else if(w.tipo === 'pesca') got = r < 0.3 ? 'pescado' : null
        else got = r < 0.82 ? CROP[w.site.crop] : null
        v.energia = Math.max(0, v.energia - (w.tipo === 'pesca' ? 0.8 : w.tipo === 'mina' ? 0.75 : 1)); v.comida = Math.max(0, v.comida - 0.25); this.onStrike?.(w.tipo, tip, w.vein ?? 0)
        if(w.tipo !== 'pesca') for(let i = 0; i < 5; i++) this.vapour.emit(tip.x, tip.y, tip.z, (Math.random() - 0.5) * 0.9, Math.random() * 0.5, (Math.random() - 0.5) * 0.9, { life: 1.2, size: 0.09, grow: 3, alpha: w.tipo === 'mina' ? 0.16 : 0.24, tone: w.tipo === 'mina' ? 0.42 : 0.45, drag: 2.4, rise: 0.05, fade: 1.5, soft: true })
        const own = w.site && v.fincas[w.site.id] !== undefined, twice = own && w.tipo === 'campo' ? 2 : 1 // en tu campo, todo para ti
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
