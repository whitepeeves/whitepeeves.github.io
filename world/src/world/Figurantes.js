// Gente de paso que no es vecina de ningún sitio: viajeros en apuros, bandidos, quien te encarga algo… Usan los mismos cuerpos que los vecinos,
// pero los mueve quien los crea: van a un punto, siguen al jugador, se sientan o hacen un gesto.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (dt, k) => 1 - Math.exp(-dt * k)

export class Figurantes
{
    constructor({ gente, player, colliders }) { Object.assign(this, { gente, player, colliders }); this.list = gente.figurantes = []; gente.mueve = (p, dt) => this.mueve(p, dt); this.n = 0 }
    // d: { nombre, sexo, avatar, rotulo, x, z, yaw, tool, clip, habla: () => … }
    pon(d)
    {
        const body = new this.gente.Cuerpo(d.sexo ?? 'm'), size = 0.97 + Math.random() * 0.05; body.size = size; const p = { id: 'fig' + this.n++, oficio: 'caminante', edad: 40, caracter: 'amable', voz: 'amable', seed: Math.random(), dye: [0, 0, 0, 0], figurante: true, area: { id: 'figurante', people: [], plaza: [], groups: [] }, body, size, pace: 1, speed: 0, tool: null, d: 1e9, phase: 'do', task: {}, greet: 1e9, glance: 0, clip: 'quieto', sexo: 'm', ...d }
        p.y = d.y ?? this.player.terrain(p.x, p.z, 90); p.yaw ??= 0; this.list.push(p); return p
    }
    quita(p) { const i = this.list.indexOf(p); if(i >= 0) this.list.splice(i, 1); p.fuera = true; this.gente.bubbles = this.gente.bubbles.filter(b => b.p !== p); if(this.gente.talking === p) this.gente.onLeave?.(p) }
    // ve: adónde va { x, z } · pace · sigue: va detrás del jugador · mira: hacia dónde se vuelve · clip: lo que hace parado
    mueve(p, dt)
    {
        const e = this.player.position, b = p.body, G = this.gente, toYou = Math.atan2(e.x - p.x, e.z - p.z); p.piensa?.(p, dt)
        if(p.fuera) return
        if(G.talking === p) { p.speed += (0 - p.speed) * ease(dt, 8); if(!p.sit) p.yaw += wrap(toYou - p.yaw) * ease(dt, 4); if(!p.sit && (b.done || /andar|correr/.test(b.name ?? ''))) b.play('escuchar', { fade: 0.4 }); b.look.want = G.face(p, e, 1.62); return }
        let goal = p.ve, pace = p.pace; if(p.sigue) { const d = Math.hypot(e.x - p.x, e.z - p.z); goal = d > 2.1 ? e : null; pace = Math.min(p.cojo ? 1.9 : 5.4, 0.8 + (d - 1.8) * 0.9); if(d > 40 && !this.player.aboard) { const h = this.player.heading; const x = e.x - Math.sin(h) * 9, z = e.z - Math.cos(h) * 9; if(this.player.clear(x, z, e.y)) { p.x = x; p.z = z; p.y = this.player.groundAt(x, z, e.y) } } }
        if(goal)
        {
            const dx = goal.x - p.x, dz = goal.z - p.z, r = Math.hypot(dx, dz); if(r < (p.cerca ?? 0.4)) { if(p.ve) { p.ve = null; p.llega?.(p) } p.speed *= 1 - ease(dt, 8) }
            else
            {
                let aim = Math.atan2(dx, dz) + (p.rodeo > 0 ? p.lado * 1.2 : 0); p.rodeo = Math.max(0, (p.rodeo ?? 0) - dt); const w = wrap(aim - p.yaw); p.yaw += Math.max(-4 * dt, Math.min(4 * dt, w * ease(dt, 9))); p.speed += Math.max(-5 * dt, Math.min(3.5 * dt, pace * (Math.abs(w) > 0.9 ? 0.4 : 1) - p.speed))
                const v = p.speed * dt, at = { x: p.x + Math.sin(p.yaw) * v, z: p.z + Math.cos(p.yaw) * v }; this.colliders.resolve(at, 0.26, p.y); if(this.player.water(at.x, at.z) !== null && this.player.terrain(at.x, at.z, p.y) < this.player.water(at.x, at.z) - 0.8) { p.rodeo = 1; p.lado = -(p.lado ?? 1) } else { if(Math.hypot(at.x - p.x, at.z - p.z) < v * 0.4 && !(p.rodeo > 0)) { p.rodeo = 0.7; p.lado = Math.random() < 0.5 ? 1 : -1 } p.x = at.x; p.z = at.z }
                b.look.want = null; b.play(p.speed < 0.15 ? 'quieto' : p.speed > 2.1 ? 'correr' : p.cojo ? 'pasear' : 'andar', { fade: 0.3 })
            }
        }
        else
        {
            p.speed += (0 - p.speed) * ease(dt, 8); if(p.sit) { p.x = p.sit.x; p.z = p.sit.z; p.yaw = p.sit.rot } else if(p.mira || p.d < 6) { const w = wrap((p.mira ? Math.atan2(p.mira.x - p.x, p.mira.z - p.z) : toYou) - p.yaw); if(Math.abs(w) > 0.35 || p.mira) p.yaw += w * ease(dt, 3) }
            const c = p.clip; if(c && b.name !== c && b.name !== 'm_' + c && b.name !== 'f_' + c) b.play(c, { fade: 0.4 }); b.look.want = p.d < 9 && Math.abs(wrap(toYou - p.yaw)) < 1.7 ? G.face(p, e, 1.62) : null
        }
        if(!p.sit) { const y = this.player.groundAt(p.x, p.z, p.y + 0.35); p.y += (y - p.y) * ease(dt, 12) }
    }
    // alguien a quien se le puede disparar: devuelve la distancia si la línea de tiro lo roza
    static roza(o, f, p, far) { let best = 0; for(const h of [0.35, 0.8, 1.25, 1.62]) { const x = p.x - o.x, y = p.y + h * p.size - o.y, z = p.z - o.z, t = x * f.x + y * f.y + z * f.z; if(t < 0.6 || t > far + 0.4) continue; if(Math.hypot(x - f.x * t, y - f.y * t, z - f.z * t) < 0.26 + t * 0.003 && (!best || t < best)) best = t } return best }
}
