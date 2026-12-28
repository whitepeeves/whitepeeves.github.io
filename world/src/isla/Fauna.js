import { sample, slope, shore, waterAt, valley, aridity, coldness, golden, marsh, ashes, clear } from '../world/wild.js'

// Los animales del monte. La isla es demasiado grande para tenerlos a todos: hay unas cuantas manadas que se cambian de sitio cuando
// quedan muy lejos, siempre por delante y fuera de la vista, y cada una vive donde le toca según la tierra.
const R = (a, b) => a + Math.random() * (b - a), LEJOS = 340
const GRUPOS = [
    { que: [['horse', 6]], r: 22, va: (x, z) => golden(x, z) > 0.3 ? 3 : aridity(x, z) > 0.4 ? 0.8 : 0 }, { que: [['stag', 1], ['doe', 4]], r: 18, va: (x, z) => aridity(x, z) < 0.35 && marsh(x, z) < 0.4 ? 2 : 0 }, { que: [['stag', 2], ['doe', 3]], r: 18, va: (x, z) => aridity(x, z) < 0.35 ? 1 + coldness(x, z) : 0 },
    { que: [['goat', 5]], r: 12, monte: true, va: (x, z, y) => y > 60 || aridity(x, z) > 0.5 ? 2 : 0 }, { que: [['rabbit', 3]], r: 9, va: (x, z) => coldness(x, z) < 0.7 ? 1 : 0 }, { que: [['rabbit', 3]], r: 9, va: () => 1 }, { que: [['cow', 5]], r: 18, va: (x, z) => golden(x, z) > 0.45 ? 1.5 : 0 },
]
export class Fauna
{
    constructor({ animals, player, bosque }) { Object.assign(this, { animals, player, bosque }); this.grupos = []; this.k = 0; this.reloj = 0 }
    prepara()
    {
        for(const g of GRUPOS)
        {
            const area = { x: 0, z: 60000 + this.grupos.length * 100, r: g.r }, todos = []
            for(const [name, n] of g.que) { this.animals.herd(name, Array.from({ length: n }, () => ({ x: area.x, z: area.z, area, fuera: true })), { distance: name === 'rabbit' ? 50 : 130, ...(name === 'doe' ? { scale: [0.82, 1] } : {}) }); todos.push(...this.animals.herds[this.animals.herds.length - 1].items) }
            for(const a of todos) if(a.body) a.body.off = true; this.grupos.push({ ...g, area, todos, fuera: true })
        }
    }
    sirve(g, x, z)
    {
        if(valley(x, z) || Math.hypot(x - 190, z + 20) < 330 || shore(x, z) < 30 || waterAt(x, z) !== null || ashes(x, z) > 0.4) return 0; const y = sample(x, z); if(slope(x, z, 6) > (g.monte ? 0.7 : 0.32)) return 0
        for(let a = 0; a < 6.28; a += 1.05) if(waterAt(x + Math.cos(a) * g.r, z + Math.sin(a) * g.r) !== null) return 0; return clear(x, z, 3) ? g.va(x, z, y) : 0
    }
    pone(g)
    {
        const p = this.player.position, h = this.player.speed > 1 ? Math.atan2(this.player.velocity.x, this.player.velocity.z) : this.player.heading; let best = null, m = 0
        for(let i = 0; i < 14; i++) { const a = h + R(-1.5, 1.5), d = g.que[0][0] === 'rabbit' ? R(70, 130) : R(150, 280), x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, v = this.sirve(g, x, z) * R(0.6, 1); if(v > m) { m = v; best = { x, z } } }
        if(!best || Math.random() > m * 0.6) return; g.area.x = best.x; g.area.z = best.z; g.fuera = false
        for(const a of g.todos) { if(a.mando) continue; const q = R(0, 6.28), d = Math.sqrt(Math.random()) * g.r * 0.7; a.x = best.x + Math.cos(q) * d; a.z = best.z + Math.sin(q) * d; a.fuera = false; a.awake = false; a.yaw = R(0, 6.28); if(a.body) { a.body.off = false; a.body.x = a.x; a.body.z = a.z } }
    }
    update(dt)
    {
        if(!this.grupos.length || (this.reloj -= dt) > 0) return; this.reloj = 0.5; const g = this.grupos[this.k++ % this.grupos.length], p = this.player.position, d = Math.hypot(g.area.x - p.x, g.area.z - p.z)
        if(!g.fuera && d > LEJOS) { g.fuera = true; for(const a of g.todos) if(a.mando !== 'montado' && !a.propio) { a.fuera = true; if(a.body) a.body.off = true } } if(g.fuera) this.pone(g)
    }
}
