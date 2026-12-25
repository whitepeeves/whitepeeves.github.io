// Los peones contratados: van al tajo, pican o cosechan, cobran su jornal por turno y traen algo más de lo que cuestan.
// Pueden levantar un asentamiento junto al trabajo; sin él van y vienen del pueblo y rinden menos.
import { JORNAL, TURNO, TOPE, COSTE_CAMPO, rinde } from '../../game/Vida.js'

const LOOKS = [['m', 'Construction_Male_06', 'Baltasar'], ['m', 'Wood_Male_01', 'Ciro'], ['f', 'Female_Adult_04', 'Jacinta'], ['m', 'Gardener_Male_01', 'Macario'], ['m', 'Construction_Male_04', 'Lisardo'], ['f', 'Female_Adult_02', 'Obdulia'],
    ['m', 'Delivery_Male_01', 'Fermín Jr.'], ['m', 'Male_Adult_13', 'Eusebio'], ['f', 'Female_Adult_07', 'Casilda'], ['m', 'Construction_Male_02', 'Ponciano'], ['m', 'Male_Adult_05', 'Aniceto'], ['f', 'Female_Adult_09', 'Fabiola']]
const VISIBLES = 8 // cuántos se ven a la vez en un tajo: los demás trabajan igual, pero no caben a la vista
const BUILD_HOURS = 3 // horas de juego que tarda un peón en levantar el campamento

// un paso hacia el sitio; al llegar, se pone a lo suyo. Devuelve si ya está allí
export function caminar(p, goal, clip, dt, tool)
{
    const dx = goal.x - p.x, dz = goal.z - p.z, r = Math.hypot(dx, dz); p.tool = tool
    if(r > 0.15) { const aim = Math.atan2(dx, dz); p.yaw += Math.atan2(Math.sin(aim - p.yaw), Math.cos(aim - p.yaw)) * Math.min(1, dt * 6); p.speed = Math.min(1.25, r * 2); const k = Math.min(1, p.speed * dt / r); p.x += dx * k; p.z += dz * k; p.body.play('andar', { fade: 0.3 }); return false }
    if(!clip) return true
    p.speed = 0; const w = goal.rot - p.yaw; p.yaw += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 5); if(p.body.name !== clip || p.body.done) p.body.play(clip, { fade: 0.4, again: true }); return true
}

export class Peones
{
    constructor({ gente, trabajos, vida, player })
    {
        Object.assign(this, { gente, trabajos, vida, player }); this.list = []; this.hour = null; this.worked = 0; this.onPay = null
    }
    site(id) { return this.trabajos.sites.find(s => s.id === id) }
    at(id) { return this.vida.peones.filter(k => k === id).length }
    far(site) { return Math.hypot(site.x, site.z) > 130 }
    camped(id) { return (this.vida.campos[id] ?? 0) >= 1 }
    // lo que sacan y cuestan por turno
    yields(site) { const [a, b] = !this.far(site) || this.camped(site.id) ? [14, 15] : [12, 13], own = this.vida.fincas[site.id] !== undefined ? 4 : 0; return [a + own, b + own] } // en lo propio no hay que dar parte al dueño

    // con el envío puesto, mineros y leñadores mandan el género al ferrocarril en vez de venderlo
    sends(site) { return this.vida.envio && (site.tipo === 'mina' || site.tipo === 'tala') }
    load(site) { const more = (this.camped(site.id) ? 1 : 0) + (this.vida.fincas[site.id] !== undefined ? 1 : 0); return site.tipo === 'tala' ? { madera: 13 + more * 2 } : { piedra: 6 + more, hierro: 4 + more } }

    hire(site, n = 1)
    {
        n = Math.min(n, TOPE - this.vida.peones.length); for(let i = 0; i < n; i++) this.vida.peones.push(site.id); this.vida.changed?.(); this.sync(); return null
    }
    fire(id, n = 1) { while(n-- > 0) { const i = this.vida.peones.lastIndexOf(id); if(i < 0) break; this.vida.peones.splice(i, 1) } this.vida.changed?.(); this.sync() }
    build(site)
    {
        if(!this.at(site.id)) return 'Primero contrata a alguien que lo levante'
        if(this.vida.campos[site.id] !== undefined) return 'Ya lo has encargado'
        if(!this.vida.pay(COSTE_CAMPO)) return `Hacen falta ${COSTE_CAMPO} $ de materiales`
        this.vida.campos[site.id] = 0.02; this.vida.changed?.(); this.trabajos.showCamp(site, 0.02); return null
    }

    // pone o quita los muñecos según lo que dice la partida
    sync()
    {
        if(!this.trabajos.ready || !this.gente.ready) return
        const want = this.vida.peones, seen = {}
        this.list = want.map((id, i) =>
        {
            const n = seen[id] = (seen[id] ?? -1) + 1; if(n >= VISIBLES) return null; const old = this.list.find(p => p.sitio === id && p.n === n); if(old) return old
            const [sexo, avatar, nombre] = LOOKS[i % LOOKS.length], site = this.site(id); if(!site) return null
            const body = new this.gente.Cuerpo(sexo), size = 0.97 + (i % 5) * 0.012; body.size = size
            return { sitio: id, n, nombre, sexo, avatar, body, size, dye: [0, 0, 0, 0], x: site.x, y: site.y, z: site.z, yaw: 0, speed: 0, tool: null, d: 1e9, placed: false, clock: Math.random() * 9 }
        }).filter(Boolean)
        for(const [id, k] of Object.entries(this.vida.campos)) { const s = this.site(id); if(s) this.trabajos.showCamp(s, k) }
        this.tierras?.sync(); this.ferro?.sync(); this.caminos?.sync(); this.talleres?.sync()
    }
    // dónde le toca trabajar a cada uno
    spot(p, site)
    {
        if(site.tipo === 'mina') return site.puestos[[1, 2, 3, 0][p.n % 4]]; if(site.tipo === 'tala') return site.puestos[(p.n + Math.floor(p.clock / 40)) % site.puestos.length]
        const k = Math.floor(p.clock / 14), col = ((p.n * 2 + 1) / (VISIBLES * 2) - 0.5), row = ((k * 0.37 + p.n * 0.21) % 1) - 0.5
        return { x: site.x + col * (site.w - 3), z: site.z + row * (site.d - 3), rot: p.n % 2 ? Math.PI / 2 : -Math.PI / 2 }
    }
    hours(site) { return !this.far(site) || this.camped(site.id) ? [6.5, 19.5] : [8.5, 17.5] }

    // el reloj de la partida: turnos cumplidos, cobros y obra del campamento
    clockTo(hour)
    {
        // un salto largo (dormir) se reparte en cuartos de hora: el material que llega se va refinando y gastando sobre la marcha
        if(this.hour !== null && !this.leap) { const jump = (hour - this.hour + 24) % 24; if(jump > 0.3 && jump <= 13) { this.leap = true; for(let h = this.hour, left = jump; left > 0.25; left -= 0.25) { h = (h + 0.25) % 24; this.clockTo(h) } this.leap = false } }
        this.tierras?.clockTo(hour); this.ferro?.clockTo(hour); this.caminos?.clockTo(hour); this.talleres?.clockTo(hour); const was = this.hour; this.hour = hour; if(was === null || !this.trabajos.ready) return
        const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return
        let sold = 0, paid = 0; const sent = {}
        for(let left = passed, h = was; left > 1e-6; )
        {
            const step = Math.min(0.25, left); left -= step; h = (h + step) % 24
            for(const id of new Set(this.vida.peones))
            {
                const site = this.site(id); if(!site) continue; const [a, b] = this.hours(site); if(h < a || h > b) continue
                const n = this.at(id), camp = this.vida.campos[id]
                if(camp !== undefined && camp < 1) { this.vida.campos[id] = Math.min(1, camp + step * rinde(n) / BUILD_HOURS); this.trabajos.showCamp(site, this.vida.campos[id]); if(this.vida.campos[id] >= 1) this.onPay?.(`¡Campamento listo en ${site.nombre}!`) }
                const key = id; (this.shift ??= {})[key] = (this.shift[key] ?? 0) + step
                while(this.shift[key] >= TURNO - 1e-6) { this.shift[key] -= TURNO; const eff = rinde(n) / n; if(this.sends(site) && this.vida.dinero + sold - paid >= n * JORNAL) { for(const [m, q] of Object.entries(this.load(site))) { const got = Math.round(q * n * eff); this.vida.acopio[m] += got; sent[m] = (sent[m] ?? 0) + got } paid += n * JORNAL; continue } const [lo, hi] = this.yields(site); for(let i = 0; i < n; i++) { sold += eff * (lo + Math.floor(Math.random() * (hi - lo + 1))); paid += JORNAL } }
            }
        }
        sold = Math.round(sold); if(sold || paid) { this.vida.dinero = Math.max(0, this.vida.dinero + sold - paid); this.vida.changed?.(); const goods = Object.entries(sent).map(([m, n]) => `${n} de ${m}`).join(', '); if(this.leap) return; this.onPay?.(goods ? `Al almacén: ${goods} · ${sold ? `ventas ${sold} $ · ` : ''}jornales ${paid} $` : `Tus peones traen ${sold} $ · jornales ${paid} $ · ganas ${sold - paid} $`) }
    }

    update(dt, eye, seen, hour)
    {
        this.tierras?.update(dt, eye, seen, hour); this.ferro?.update(dt, eye, seen, hour); this.caminos?.update(dt, eye, seen, hour); this.talleres?.update(dt, eye, seen, hour)
        for(const p of this.list)
        {
            const site = this.site(p.sitio); p.d = Math.hypot(site.x - eye.x, site.z - eye.z)
            if(p.d > 120) { p.placed = false; continue }
            p.clock += dt
            const [a, b] = this.hours(site), working = hour >= a && hour <= b, camp = this.camped(site.id) ? site.camp : null
            const building = this.vida.campos[site.id] !== undefined && this.vida.campos[site.id] < 1 && p.n === 0 && site.camp
            let goal, clip, tool = null
            if(!working && !camp) { p.placed = false; continue } // se ha ido al pueblo
            if(!working) { const night = hour > 22 || hour < 6; if(night) { p.placed = false; continue } const k = p.n * 1.6 + 0.8; goal = { x: camp.x + Math.sin(k) * 1.15, z: camp.z + Math.cos(k) * 1.15, rot: k + Math.PI }; clip = 'esperar' }
            else if(building) { goal = { ...site.camp.at(-1.75, 1.8), rot: site.camp.rot - Math.PI / 2 }; clip = 'clavar'; tool = 'martillo' }
            else { goal = this.spot(p, site); clip = site.tipo !== 'campo' ? 'cortar' : p.n % 2 ? 'cavar' : 'rastrillar'; tool = site.tipo === 'mina' ? 'pico' : site.tipo === 'tala' ? 'hacha' : p.n % 2 ? 'azada' : 'rastrillo' }
            if(!p.placed) { p.x = goal.x; p.z = goal.z; p.yaw = goal.rot; p.placed = true }
            caminar(p, goal, clip, dt, tool)
            p.y = this.player.terrain(p.x, p.z, site.y + 0.5)
            p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 72) seen.push(p)
        }
    }
}
