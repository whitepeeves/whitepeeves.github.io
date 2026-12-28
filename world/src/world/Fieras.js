// Los peligros del monte: manadas de lobos por la noche y algún oso en las sierras. Los lobos rodean, tantean y muerden; el fuego, los gritos y
// los disparos los echan. El oso avisa antes: si te apartas despacio, te deja en paz.
import { coldness, valley } from './wild.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), R = (a, b) => a + Math.random() * (b - a)
// por dónde andan los osos
const OSERAS = globalThis.__ISLA ? [{ x: 620, z: -11300, r: 90 }, { x: -8200, z: -9000, r: 90 }, { x: 40, z: -620, r: 60 }, { x: 900, z: -1500, r: 60 }, { x: -900, z: -1700, r: 60 }] : [{ x: -330, z: -1560, r: 60 }, { x: 860, z: -1790, r: 60 }, { x: -1290, z: -2120, r: 55 }, { x: 60, z: -300, r: 40 }, { x: -3300, z: -2330, r: 60 }]

export class Fieras
{
    constructor({ animals, player, gente, caza, montura, trabajos, ui, sound, vida, interiors }) { Object.assign(this, { animals, player, gente, caza, montura, trabajos, ui, sound, vida, interiors }); this.lobos = []; this.osos = []; this.miedo = 0; this.reloj = 25; this.on = false; this.t = 0; caza.onTiro = (p) => this.trueno(p) }
    prepara()
    {
        const base = { mando: 'solo', fuera: true, x: 0, z: 0, fiera: true, area: { x: 0, z: 0, r: 60 } }, last = () => this.animals.herds[this.animals.herds.length - 1].items
        this.animals.herd('wolf', Array.from({ length: 5 }, () => ({ ...base, largo: 0.5, ancho: 0.24 })), { distance: 130, scale: [0.92, 1.1] }); this.lobos = last(); this.animals.herd('bear', OSERAS.map(o => ({ ...base, largo: 0.75, ancho: 0.42, casa: o })), { distance: 150, scale: [1, 1.18] }); this.osos = last()
        for(const a of [...this.lobos, ...this.osos]) { a.group = null; if(a.body) a.body.off = true; a.duele = () => { a.herido = true; if(a.name === 'bear') { a.modo = 'carga'; a.furia = 9 } } }
    }
    // cuánto hay hasta el pueblo más próximo
    poblado(p) { let d = 1e9; for(const a of this.gente.areas) { const b = a.box; d = Math.min(d, Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1))) } return d }
    fuego(p) { return this.trabajos.fireAt(p) || this.caza.fogatas.some(f => Math.hypot(f.x - p.x, f.z - p.z) < 9) }
    resguardo() { const P = this.player; return P.aboard || this.interiors.current || P.minas?.within(P.position) || P.swimming }
    noche(h) { return h > 20 || h < 5.6 }

    // aparecen fuera de la vista, contra el viento
    llegan(n = 3 + Math.floor(Math.random() * 3))
    {
        const P = this.player, p = P.position, back = P.heading + Math.PI + R(-1, 1); let k = 0; for(const a of this.lobos) { if(k >= n) break; if(a.mando === 'muerto') continue; for(let t = 0; t < 20; t++) { const q = back + R(-0.35, 0.35), r = R(58, 74), x = p.x + Math.sin(q) * r, z = p.z + Math.cos(q) * r, y = P.terrain(x, z, 90); if(P.water(x, z) !== null || Math.abs(y - p.y) > 22 || !P.clear(x, z, y)) continue; Object.assign(a, { x, z, yaw: Math.atan2(p.x - x, p.z - z), base: undefined, fuera: false, mando: 'solo', speed: 0, vida: undefined, modo: 'ronda', turno: R(4, 9), lado: k % 2 ? 1 : -1, awake: false, herido: false }); this.montura.planta(a, true); k++; break } }
        if(k) { this.on = true; this.miedo = 0; this.bajas = 0; this.aulla(); this.ui.toast('Aullidos. No estás solo: busca luz, fuego o un caballo rápido') }
        return k
    }
    aulla() { const S = this.sound; if(!S?.ready) return; for(let i = 0; i < 3; i++) { const f = 330 * R(0.9, 1.12), d = i * 1.3 + Math.random() * 0.5; S.tone({ f: f * 0.8, to: f * 1.5, gain: 0.035, attack: 0.25, decay: 0.7, delay: d, vibrato: 5, rate: 5 }); S.tone({ f: f * 1.5, to: f * 1.12, gain: 0.04, attack: 0.3, decay: 1.7, delay: d + 0.65, vibrato: 7, rate: 5.5 }) } }
    grunie(d, oso) { const S = this.sound; if(!S?.ready) return; const g = 0.3 / (1 + d * 0.12); S.puff({ f: oso ? 95 : 190, q: 1.8, gain: g, attack: 0.08, decay: oso ? 0.9 : 0.45, sweep: oso ? 60 : 130 }); S.tone({ f: oso ? 62 : 118, to: oso ? 48 : 92, gain: g * 0.4, type: 'sawtooth', attack: 0.05, decay: oso ? 0.8 : 0.4, vibrato: 9, rate: 27 }) }
    trueno(p) { if(this.on) { this.miedo += 0.4 } for(const a of this.osos) if(!a.fuera && a.mando !== 'muerto' && !a.herido && Math.hypot(a.x - p.x, a.z - p.z) < 60) a.modo = 'huye' }
    // gritar y agitar los brazos: con un farol encendido, mejor
    espanta() { const P = this.player, now = performance.now(); if(now - (this.grito ?? -1e9) < 1200) return; this.grito = now; this.miedo += this.vida.bolsa.farol ? 0.34 : 0.2; P.working = { pose: { name: 'cortar', time: 0.6, fade: 10 } }; setTimeout(() => { if(P.working && !this.trabajos.work) P.working = null }, 500); this.ui.toast(['«¡Fuera! ¡Fuera de aquí!»', '«¡Largo!»', '«¡Atrás!»'][Math.floor(Math.random() * 3)]); for(const a of this.lobos) if(!a.fuera && a.mando !== 'muerto' && a.modo === 'ataca') { a.modo = 'ronda'; a.turno = R(2, 5) } for(const a of this.osos) if(!a.fuera && a.modo === 'avisa' && Math.random() < 0.4) a.modo = 'huye' }
    acecho() { const p = this.player.position; return this.on && this.lobos.some(a => !a.fuera && a.mando !== 'muerto' && Math.hypot(a.x - p.x, a.z - p.z) < 15) || this.osos.some(a => !a.fuera && a.modo === 'avisa' && a.mando !== 'muerto' && Math.hypot(a.x - p.x, a.z - p.z) < 16) }
    action() { return !this.player.busy && this.acecho() ? { label: 'Espantar a gritos', run: () => this.espanta() } : null }

    update(dt, hour)
    {
        this.t += dt; const P = this.player, p = P.position, safe = this.resguardo(), town = this.poblado(p)
        if((this.reloj -= dt) < 0) { this.reloj = 20; if(!this.on && this.noche(hour) && !safe && town > 130 && !valley(p.x, p.z) && !this.fuego(p) && this.vida.salud > 30 && Math.random() < 0.13 + coldness(p.x, p.z) * 0.14) this.llegan() }
        if(this.on) this.manada(dt, p, safe || town < 45 || this.fuego(p) || !this.noche(hour) && !this.forzado)
        for(const a of this.osos) this.oso(a, dt, p, hour, safe)
    }
    mueve(a, dt, want, aim, lig = 2) { this.montura.anda(a, dt, want, aim, { ligero: lig }); this.montura.vuela(a, dt); this.montura.planta(a, false, dt) }
    manada(dt, p, fuera)
    {
        const P = this.player, live = this.lobos.filter(a => !a.fuera && a.mando !== 'muerto'), dead = this.lobos.filter(a => !a.fuera && a.mando === 'muerto').length; if(dead > this.bajas) { this.miedo += 0.5 * (dead - this.bajas); this.bajas = dead } if(!live.length) { this.on = false; this.forzado = false; this.reloj = 240; return }
        this.miedo = Math.max(0, this.miedo - dt * 0.02); if(!this.huyen && (this.miedo >= 1 || fuera)) { this.huyen = true; for(const a of live) a.modo = 'huye'; this.ui.toast(fuera && this.miedo < 1 ? 'Los lobos se quedan en lo oscuro' : 'Los lobos se van con el rabo entre las patas'); this.onLibra?.() }
        const attack = live.filter(a => a.modo === 'ataca').length; let left = 0
        for(const [i, a] of live.entries())
        {
            const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz); a.turno -= dt
            if(a.modo === 'huye') { if(d > 85) { a.fuera = true; continue } left++; this.mueve(a, dt, 7.5, to + Math.PI + Math.sin(this.t + i) * 0.3); a.w = { neck: -0.1, tail: -0.4 }; continue } left++
            if(d > 110) { a.modo = 'huye'; continue } if(d < 9 && P.montura) this.montura.asusta(a.x, a.z)
            // ronda: da vueltas a unos metros, mirando; de uno en uno, se lanzan
            if(a.modo === 'ronda')
            {
                const r = 9.5 + i * 1.3, aim = d > r + 9 ? to : to + a.lado * (Math.PI / 2 - clamp((d - r) * 0.16, -0.8, 0.9)); this.mueve(a, dt, d > r + 9 ? clamp(d * 0.35, 3, 8.4) : 2.1, aim); a.w = { neck: 0.25, crouch: 0.35, alert: 1, lookYaw: clamp(wrap(to - a.yaw), -1.3, 1.3) }
                if(a.turno < 0) { if(attack < 1 + (live.length > 3 ? 1 : 0) && d < r + 8 && !P.montura) { a.modo = 'ataca'; a.turno = 4; this.grunie(d) } else { a.turno = R(1.5, 4); if(Math.random() < 0.3) a.lado *= -1; if(Math.random() < 0.4) this.grunie(d) } }
            }
            else if(a.modo === 'ataca')
            {
                this.mueve(a, dt, clamp(d * 1.6, 3.4, 8), to, 3); a.w = { neck: 0.1, alert: 1 }
                if(d < 1.25 && Math.abs(p.y - a.base) < 1.2) { if(Math.random() < 0.8) this.caza.hiere(7, 'Un lobo te muerde'); a.modo = 'salta'; a.turno = R(1, 1.8); this.grunie(1) } else if(a.turno < 0) { a.modo = 'ronda'; a.turno = R(2, 5) }
            }
            else { this.mueve(a, dt, 5, to + Math.PI + a.lado * 0.5, 3); a.w = { neck: 0 }; if(a.turno < 0) { a.modo = 'ronda'; a.turno = R(2.5, 6) } }
        }
        if(this.huyen && !left) { this.huyen = false; this.on = false; this.forzado = false; this.reloj = R(200, 340) }
    }
    oso(a, dt, p, hour, safe)
    {
        if(a.mando === 'muerto') { a.vuelta = this.t + 1500; return } const c = a.casa, far = Math.hypot(c.x - p.x, c.z - p.z)
        if(a.fuera) { if(far < 165 && far > 60 && this.t > (a.vuelta ?? 0) && !this.noche(hour)) { const P = this.player; for(let t = 0; t < 20; t++) { const x = c.x + R(-1, 1) * c.r * 0.6, z = c.z + R(-1, 1) * c.r * 0.6, y = P.terrain(x, z, 90); if(P.water(x, z) !== null || !P.clear(x, z, y) || Math.hypot(x - p.x, z - p.z) < 55) continue; Object.assign(a, { x, z, yaw: R(0, 6.28), base: undefined, fuera: false, mando: 'solo', speed: 0, vida: undefined, modo: 'pasea', turno: 3, rum: R(0, 6.28), herido: false, awake: false, furia: 0 }); this.montura.planta(a, true); break } } return }
        const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), P = this.player; a.turno -= dt; if(d > 190) { a.fuera = true; return }
        if(d < 11 && P.montura) this.montura.asusta(a.x, a.z)
        if(a.modo === 'pasea')
        {
            if(a.turno < 0) { a.turno = R(5, 13); a.come = Math.random() < 0.5; const h = Math.atan2(c.x - a.x, c.z - a.z); a.rum = Math.hypot(a.x - c.x, a.z - c.z) > c.r ? h : a.yaw + R(-1, 1) } this.mueve(a, dt, a.come ? 0 : 1.1, a.rum, 1.2); a.w = { graze: a.come ? 1 : 0, sniff: 1 }
            if(d < (P.speed > 3 ? 21 : 13) && !safe) { a.modo = 'avisa'; a.turno = 6; this.grunie(d, true); this.ui.toast('Un oso. Apártate despacio, sin correr') }
        }
        else if(a.modo === 'avisa')
        {
            this.mueve(a, dt, 0, to, 1); const w = wrap(to - a.yaw); a.yaw += clamp(w, -dt * 1.6, dt * 1.6); a.w = { alert: 1, neck: -0.12, lookYaw: clamp(w, -1, 1), paw: Math.sin(this.t * 0.8) > 0.4 ? 1 : 0 }; if((a.voz = (a.voz ?? 0) - dt) < 0) { a.voz = R(2, 3.5); this.grunie(d, true) }
            if(!safe && (d < 6.5 || P.speed > 3.4 && d < 18 && !P.montura)) { a.modo = 'carga'; a.furia = 7; this.grunie(1, true) } else if(d > 22 || a.turno < -6) { a.modo = 'pasea'; a.turno = 0 }
        }
        else if(a.modo === 'carga')
        {
            a.furia -= dt; this.mueve(a, dt, 6.9, to, 1.8); a.w = { neck: 0.05, alert: 1 }; if(d < 1.7 && Math.abs(p.y - a.base) < 1.4 && this.t > (a.zarpa ?? 0)) { a.zarpa = this.t + 1.5; this.caza.hiere(24, 'El oso te alcanza de un zarpazo'); this.grunie(1, true); a.speed *= 0.2 }
            if(safe || a.furia < 0 || d > 45 || this.vida.salud < 12) { a.modo = a.herido ? 'huye' : 'pasea'; a.turno = 0; a.rum = to + Math.PI }
        }
        else { this.mueve(a, dt, 6.2, to + Math.PI, 1.6); a.w = { neck: 0 }; if(d > 75) { a.fuera = true; a.vuelta = this.t + 240 } }
    }
}
