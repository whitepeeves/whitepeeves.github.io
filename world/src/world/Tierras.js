// Las propiedades: parcelas donde levantar casa, y campos y minas que se pueden comprar. Aquí están los carteles, la cuadrilla de albañiles
// que construye y lo que se ofrece al acercarse; los precios y las cuentas van en game/Vida.js, y las piezas de la casa en gente/obra.js.
import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fromLibrary } from './materials.js'
import { signTexture } from './textures.js'
import { cull } from './Chunks.js'
import { PARCELAS } from '../config.js'
import { MODELOS, TONES } from './gente/obra.js'
import { caminar } from './gente/Peones.js'
import { CASAS, JORNAL, TURNO, TOPE, rinde, gastar, precioFinca, granero } from '../game/Vida.js'

const CUADRILLA = [['m', 'Construction_Male_06', 'Higinio'], ['m', 'Construction_Male_04', 'Santos'], ['f', 'Female_Adult_04', 'Brígida'], ['m', 'Construction_Male_02', 'Venancio'], ['m', 'Construction_Male_03', 'Isidro'], ['m', 'Wood_Male_01', 'Lope']]
const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)]
export const HORAS = [7, 19.5] // a qué horas trabajan

export class Tierras
{
    constructor({ scene, colliders, player, vida, trabajos, gente, baules })
    {
        Object.assign(this, { scene, colliders, player, vida, trabajos, gente, baules }); this.signs = []; this.crews = new Map(); this.homes = new Map(); this.hour = null; this.onNews = null
        this.lots = PARCELAS.map(p => ({ ...p, c: Math.cos(p.rot), s: Math.sin(p.rot) }))
    }
    lot(id) { return this.lots.find(p => p.id === id) }
    at(l, x, z) { return { x: l.x + x * l.c + z * l.s, z: l.z - x * l.s + z * l.c } }
    mine(id) { return this.vida.parcelas[id] ?? null }

    // carteles: dos postes, tablero con tejadillo y el rótulo
    build()
    {
        const wood = fromLibrary('drift'), box = (w, h, d, x, y, z, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); return g }
        this.frame = mergeGeometries([box(0.09, 1.75, 0.09, -0.62, 0.87, 0), box(0.09, 1.75, 0.09, 0.62, 0.87, 0), box(1.3, 0.62, 0.035, 0, 1.28, 0), box(1.46, 0.03, 0.17, 0, 1.68, 0.07, 0.42), box(1.46, 0.03, 0.17, 0, 1.68, -0.07, -0.42), box(1.34, 0.05, 0.05, 0, 0.94, 0.01)]); this.board = new THREE.PlaneGeometry(1.24, 0.56); this.board.translate(0, 1.28, 0.021); this.wood = wood
        const paint = (text, sub, bg) => new THREE.MeshStandardNodeMaterial({ map: signTexture(text, { width: 512, height: 232, bg, fg: '#f6e7c4', font: '62px Rye, Georgia, serif', sub }), roughness: 0.8 })
        this.faces = { venta: paint('SE VENDE', 'PREGUNTE AQUÍ', '#8a3a24'), tuya: paint('PARCELA', 'PROPIEDAD TUYA', '#3c5a34'), finca: paint('TU FINCA', 'PASO A SUS PEONES', '#3c5a34'), mina: paint('TU MINA', 'PELIGRO: DERRUMBES', '#3c5a34') }
        // estacas y cuerda alrededor de cada parcela
        const X = 4.9, Z = 4.1, stake = [...[-1, 1].flatMap(a => [-1, 1].map(b => box(0.06, 0.85, 0.06, a * X, 0.4, b * Z)))], line = [box(X * 2, 0.014, 0.014, 0, 0.66, -Z), box(0.014, 0.014, Z * 2, X, 0.66, 0), box(0.014, 0.014, Z * 2, -X, 0.66, 0)]
        this.fence = mergeGeometries([...stake, ...line])
        for(const l of this.lots) { l.y = this.player.terrain(l.x, l.z, 90); const q = this.at(l, 3.4, 5.4); l.sign = this.post({ ...q, y: l.y, rot: l.rot, id: l.id, lot: l }); const f = l.fence = new THREE.Mesh(this.fence, wood); f.position.set(l.x, l.y, l.z); f.rotation.y = l.rot; f.castShadow = true; this.scene.add(f); cull([l], [f], 120) }
        for(const site of this.trabajos.sites)
        {
            if(site.tipo === 'tala') continue; const m = site.mina, w = m ? this.trabajos.spot(m.x + 6 * m.c + 9 * m.s, m.z - 6 * m.s + 9 * m.c, 0.9, 16) : this.corner(site); if(!w) continue
            const to = m ? Math.atan2(m.x + 12 * m.s - w.x, m.z + 12 * m.c - w.z) : w.rot; this.post({ ...w, y: this.player.terrain(w.x, w.z, 90), rot: to, id: site.id, site })
        }
        this.ready = true; this.sync()
    }
    // junto a un campo: el lado más despejado, con el cartel mirando hacia fuera
    corner(f)
    {
        for(const d of [1.4, 2.4, 3.6]) for(const k of [0.32, -0.32, 0, 0.45, -0.45]) for(const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]])
        {
            const x = f.x + nx * (f.w / 2 + d) + nz * k * f.w, z = f.z + nz * (f.d / 2 + d) + nx * k * f.d, y = this.player.terrain(x, z, 90)
            if([0, 1.3].every(o => { const a = x + nx * o, b = z + nz * o, h = this.player.terrain(a, b, 90); return Math.abs(h - y) < 0.35 && this.colliders.column(a, b, 0.7, y - 0.5) < h + 0.3 && !this.player.forbidden(a, b) })) return { x, z, rot: Math.atan2(nx, nz) }
        }
        return null
    }
    post(s)
    {
        const g = new THREE.Group(), a = new THREE.Mesh(this.frame, this.wood), b = new THREE.Mesh(this.board, this.faces.venta), back = new THREE.Mesh(this.board, this.faces.venta); back.rotation.y = Math.PI; a.castShadow = a.receiveShadow = b.receiveShadow = true; for(const m of [b, back]) m.userData.live = true
        g.add(a, b, back); g.position.set(s.x, s.y, s.z); g.rotation.y = s.rot; this.scene.add(g); cull([s], [g], 130)
        const solid = { x: s.x, z: s.z, hw: 0.7, hd: 0.09, rot: s.rot, h: s.y + 1.75 }; this.colliders.boxes.push(solid); const out = { ...s, group: g, faces: [b, back], solid }; this.signs.push(out); return out
    }

    // pone el mundo como dice la partida
    sync()
    {
        if(!this.ready || !this.gente.ready) return; const v = this.vida, obra = this.gente.obra
        for(const s of this.signs) { const own = s.lot ? v.parcelas[s.id] : v.fincas[s.id] !== undefined, face = !own ? 'venta' : s.lot ? 'tuya' : s.site.tipo === 'mina' ? 'mina' : 'finca'; for(const f of s.faces) f.material = this.faces[face] }
        for(const l of this.lots)
        {
            const p = v.parcelas[l.id], built = p && p[0] >= 0, old = obra.own.get(l.id); if(old && !old.done && (!built || old.look !== p[0] + ',' + p[1])) { old.group.removeFromParent(); for(const b of old.solids) b.off = true; obra.own.delete(l.id) }
            l.fence.scale.setScalar(built ? 0 : 1); const done = built && p[2] >= 1; l.sign.group.scale.setScalar(done ? 0.001 : 1); l.sign.solid.off = !!done
            if(built) { const s = obra.plan(l.id, l, p[0], p[1]); s.look ??= p[0] + ',' + p[1]; obra.show(l.id, p[2]); if(done) { s.done = true; this.chest(l) } }
        }
    }
    // el arcón de la entrada
    chest(l)
    {
        if(this.homes.has(l.id)) return; const s = this.gente.obra.site(l.id), { W, D } = s.P.m, q = s.world(s.P.door.x + 1.52, D / 2 + 0.42), { group, lid } = this.baules.chest(); group.position.set(q.x, l.y, q.z); group.rotation.y = l.rot; this.scene.add(group); cull([q], [group], 90); void W
        this.colliders.boxes.push({ ...q, hw: 0.46, hd: 0.26, rot: l.rot, top: l.y + 0.52 }); const f = s.world(s.P.door.x + 1.52, D / 2 + 1.1); this.homes.set(l.id, { lot: l, lid, x: q.x, z: q.z, y: l.y, front: f, open: 0 })
    }

    // las parcelas de las tierras nuevas salen a la venta cuando el Gran Ferrocarril llega a su estación
    served(l) { return l.tren === undefined || !!(this.ferro?.isOpen(l.tren) || this.ferro?.isOpen(l.tren - 1)) }

    // ── comprar y encargar
    buyLot(id) { const l = this.lot(id), v = this.vida; if(v.parcelas[id]) return null; if(!this.served(l)) return 'Hasta que llegue el tren no se vende'; if(!v.pay(l.precio)) return 'No te llega el dinero'; v.parcelas[id] = [-1, 0, 0, 0, 0]; v.changed?.(); this.sync(); this.onNews?.('parcela', l); return `${l.nombre} ya es tuya` }
    order(id, tipo, tono, n)
    {
        const p = this.vida.parcelas[id]; if(!p || p[0] >= 0) return null
        Object.assign(p, [tipo, tono, 0.004, n, 0]); this.vida.changed?.(); this.sync(); this.onNews?.('obra', this.lot(id)); return n ? 'Trato hecho. La cuadrilla ya viene con las herramientas' : 'El solar está replanteado: acércate y ponte a construir'
    }
    crewOf(id, n) { const p = this.vida.parcelas[id]; if(p) { p[3] = Math.max(0, Math.min(TOPE, n)); this.vida.changed?.() } }
    buyFarm(site) { const v = this.vida, cost = precioFinca(site); if(v.fincas[site.id] !== undefined) return null; if(!v.pay(cost)) return 'No te llega el dinero'; v.fincas[site.id] = 0; v.changed?.(); this.sync(); this.onNews?.('finca', site); return `Has comprado: ${site.nombre.toLowerCase()}` }
    get busy() { return this.lots.filter(l => { const p = this.vida.parcelas[l.id]; return p && p[0] >= 0 && p[2] < 1 }) }
    // horas de trabajo que le quedan a una obra
    left(id) { const p = this.vida.parcelas[id]; return p && p[3] ? (1 - p[2]) * CASAS[p[0]].turnos * TURNO / rinde(p[3]) : Infinity }

    // ── el reloj: avanzan las obras, se pagan los jornales, maduran las cosechas y llegan los alquileres
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null || !this.ready) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return; const v = this.vida
        for(const site of this.trabajos.sites) if(site.crop && v.fincas[site.id] !== undefined) { const most = granero(site), b = v.fincas[site.id]; v.fincas[site.id] = Math.min(most, b + most * passed / 24); if(b < most && v.fincas[site.id] >= most) this.onPay?.(`${site.nombre}: la cosecha está lista`) }
        if(was < 8 && was + passed >= 8 || was + passed >= 32) { let rent = 0; for(const p of Object.values(v.parcelas)) if(p[2] >= 1 && p[4]) rent += CASAS[p[0]].alquiler; if(rent) { v.dinero += rent; this.onPay?.(`Cobras ${rent} $ de alquileres`) } }
        for(const l of this.busy)
        {
            const p = v.parcelas[l.id], C = CASAS[p[0]]; let paid = 0
            for(let left = passed, h = was; left > 1e-6 && p[2] < 1; )
            {
                const step = Math.min(0.1, left); left -= step; h = (h + step) % 24; if(h < HORAS[0] || h > HORAS[1] || !p[3]) continue
                const wage = step / TURNO * JORNAL * p[3], dp = Math.min(1 - p[2], step * rinde(p[3]) / (C.turnos * TURNO)), no = gastar(v, C.material, dp, wage); if(no) { if(l.broke !== no) this.onPay?.(`Los albañiles de ${l.nombre} paran: falta ${no}`); l.broke = no; break } l.broke = null
                paid += wage; p[2] = Math.min(1, p[2] + dp)
            }
            if(paid) { v.changed?.(); l.wages = (l.wages ?? 0) + paid }
            this.gente.obra.show(l.id, p[2]); if(p[2] >= 1) this.finish(l)
        }
    }
    finish(l) { const C = CASAS[this.vida.parcelas[l.id][0]], v = this.vida; this.sync(); v.save(); this.onNews?.('casa', l); this.onPay?.(`¡Tu ${C.nombre.toLowerCase()} de ${l.nombre} está terminada! Pasa, que es tuya`); this.gente.obra.changed++ }
    // el jugador, con el martillo en la mano
    workAt(p) { return this.ready ? this.busy.find(l => Math.hypot(l.x - p.x, l.z - p.z) < 8.2 && Math.abs(l.y - p.y) < 2) ?? null : null }
    hit(l) { const p = this.vida.parcelas[l.id], C = CASAS[p[0]], no = gastar(this.vida, C.material, Math.min(1 - p[2], 0.13 / C.turnos), 0); if(no) return no; p[2] = Math.min(1, p[2] + 0.13 / C.turnos); this.vida.changed?.(); this.gente.obra.show(l.id, p[2]); if(p[2] >= 1) { this.finish(l); return 'fin' } return null }

    // ── lo que se ofrece aquí
    action(open)
    {
        const p = this.player.position; if(!this.ready || this.player.aboard) return null
        for(const h of this.homes.values()) if(Math.hypot(h.front.x - p.x, h.front.z - p.z) < 0.95 && Math.abs(p.y - h.y) < 1) return { label: 'Abrir el arcón', run: () => { h.want = 1; open.view({ kind: 'casa', lot: h.lot }) } }
        const s = this.signs.find(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.7 && Math.abs(q.y - p.y) < 1.6 && !q.solid.off); if(!s) return null
        if(s.lot) { const own = this.mine(s.id); return { label: !own && !this.served(s.lot) ? 'Parcela: se venderá cuando llegue el tren' : !own ? `Parcela en venta: ${s.lot.precio} $` : own[0] < 0 ? 'Encargar la casa' : 'Ver cómo va la obra', run: () => open.view({ kind: 'parcela', lot: s.lot }) } }
        return { label: this.vida.fincas[s.id] !== undefined ? 'Llevar la finca' : `${s.site.tipo === 'mina' ? 'Mina' : 'Campo'} en venta: ${precioFinca(s.site)} $`, run: () => open.view({ kind: 'finca', site: s.site }) }
    }
    // la casa propia en la que se está, o null
    home(p) { for(const h of this.homes.values()) if(Math.hypot(h.lot.x - p.x, h.lot.z - p.z) < 6.5) return h.lot; return null }

    // ── la cuadrilla
    team(l)
    {
        let c = this.crews.get(l.id); if(!c) this.crews.set(l.id, c = []); const n = this.vida.parcelas[l.id][3]
        while(c.length < Math.min(n, CUADRILLA.length)) { const [sexo, avatar, nombre] = CUADRILLA[c.length], body = new this.gente.Cuerpo(sexo), size = 0.97 + c.length * 0.011; body.size = size; c.push({ sitio: l.id, albañil: true, id: 'cuadrilla' + c.length, n: c.length, nombre, sexo, avatar, body, size, dye: [0, 0, 0, 0], x: l.x, y: l.y, z: l.z, yaw: 0, speed: 0, tool: null, d: 1e9, placed: false }) }
        c.length = Math.min(n, CUADRILLA.length); return c
    }
    // qué hace cada uno, según por dónde va la casa
    task(p, l, s, k)
    {
        const { W, D } = s.P.m, X = W / 2 + 0.95, Z = D / 2 + 1.05, to = (x, z, rot, o) => ({ ...this.at(l, x, z), rot: rot + l.rot, until: R(8, 15), ...o }), r = Math.random()
        if(p.loaded) { p.loaded = false; const w = pick([[R(-W / 3, W / 3), Z, Math.PI], [R(-W / 3, W / 3), -Z, 0]]); return to(...w, { clip: 'coger', until: 2, carry: 'tablon' }) }
        if(r < 0.3) { p.loaded = true; return to(-4.35, 0.6, -Math.PI / 2, { clip: 'coger', until: 2 }) }
        if(r < 0.45) return to(4.9, 3.35, Math.PI, { clip: 'serrar', tool: 'sierra' })
        const side = pick([[R(-W / 2.4, W / 2.4), Z, Math.PI], [R(-W / 2.4, W / 2.4), -Z, 0], [X, R(-D / 3, D / 2.6), -Math.PI / 2], [-X, R(-D / 2.6, -D / 3), Math.PI / 2]])
        if(k === 0) return to(...side, { clip: pick(['cavar', 'cavar2', 'plantar']), tool: 'pala' })
        if(r < 0.52 && p.n === 0) return to(R(-1, 2), Z + 2.6, Math.PI, { clip: 'anotar', tool: 'libreta' })
        return to(...side, k >= 5 && r > 0.75 ? { clip: 'pintar', tool: 'brocha' } : { clip: pick(['clavar', 'clavar2']), tool: 'martillo' })
    }
    // rodeando la obra: la esquina por la que se llega antes, si la línea recta la cruza
    round(p, g, l, s)
    {
        const { W, D } = s.P.m, X = W / 2 + 0.7, Z = D / 2 + 0.8, loc = (q) => { const dx = q.x - l.x, dz = q.z - l.z; return [dx * l.c - dz * l.s, dx * l.s + dz * l.c] }, cuts = (a, b) => { for(let i = 1; i < 20; i++) { const t = i / 20, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if(Math.abs(x) < X - 0.02 && Math.abs(z) < Z - 0.02) return true } return false }
        const a = loc(p), b = loc(g); if(!cuts(a, b)) return null; let best = null, m = Infinity
        for(const c of [[X, Z], [-X, Z], [X, -Z], [-X, -Z]].map(([x, z]) => [x * 1.06, z * 1.06])) { const d = Math.hypot(c[0] - a[0], c[1] - a[1]); if(d < 0.3 || cuts(a, c)) continue; const w = d + Math.hypot(b[0] - c[0], b[1] - c[1]) + (cuts(c, b) ? 6 : 0); if(w < m) { m = w; best = c } }
        return best && this.at(l, ...best)
    }
    update(dt, eye, seen, hour)
    {
        if(!this.ready) return
        for(const h of this.homes.values()) { const d = Math.hypot(h.x - eye.x, h.z - eye.z), want = h.want && d < 3 ? 1 : 0; if(!want) h.want = 0; if(h.open !== want) { h.open += Math.sign(want - h.open) * Math.min(Math.abs(want - h.open), dt * 1.8); h.lid.rotation.x = -1.6 * (1 - (1 - h.open) ** 3) } }
        for(const l of this.busy)
        {
            if(Math.hypot(l.x - eye.x, l.z - eye.z) > 110) { for(const p of this.crews.get(l.id) ?? []) p.placed = false; continue } const s = this.gente.obra.site(l.id); if(!s) continue
            const on = hour >= HORAS[0] && hour <= HORAS[1] && !l.broke, k = this.gente.obra.phaseOf(this.vida.parcelas[l.id][2])
            for(const p of this.team(l))
            {
                if(!on) { p.placed = false; p.goal = null; continue } if(!p.goal || (p.rest ?? 1) <= 0) { p.goal = this.task(p, l, s, k); p.rest = p.goal.until; p.via = undefined; if(p.goal.carry) p.body.carry('coger', 22); else p.body.carry(null) }
                if(!p.placed) { p.x = p.goal.x; p.z = p.goal.z; p.yaw = p.goal.rot; p.placed = true }
                if(this.gente.talking === p) { p.speed = 0; const w = Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw; p.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 5) } else
                {
                    if(p.via === undefined || p.via && Math.hypot(p.via.x - p.x, p.via.z - p.z) < 0.25) p.via = this.round(p, p.goal, l, s)
                    const g = p.via ?? p.goal, there = caminar(p, g, p.via ? null : p.goal.clip, dt, p.goal.carry ?? (p.via ? p.tool : p.goal.tool ?? null)); if(there && !p.via) { p.rest -= dt; if(p.goal.carry && p.rest < 1.2) { p.goal.carry = null; p.body.carry(null) } p.tool = p.goal.carry ?? p.goal.tool ?? null }
                }
                p.y = this.player.terrain(p.x, p.z, l.y + 0.5); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 72) seen.push(p)
            }
        }
    }
}
export { MODELOS, TONES }
