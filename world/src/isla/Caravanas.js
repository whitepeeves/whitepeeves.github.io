import { Carreta } from '../world/gente/Carreta.js'
import { Via } from '../world/gente/Via.js'
import { MAPA } from '../world/wild.js'

// Los carromatos que llevan género de un pueblo a otro por los caminos de la isla. Las cuentas y los días que tardan las lleva Comercio;
// aquí está el camino que siguen y, si uno pasa cerca, el carro de verdad, con su toldo, su caballo y su arriero.
const PASO = 14, ARRIEROS = [['cv0', 'Ulpiano', 'm', 'Construction_Male_02', 'gruñona'], ['cv1', 'Eladia', 'f', 'Female_Adult_08', 'bromista'], ['cv2', 'Teófilo', 'm', 'Male_Adult_05', 'amable']]

export class Caravanas
{
    constructor({ scene, colliders, player, gente, viajes, animals, port, pueblos }) { Object.assign(this, { scene, colliders, player, gente, viajes, animals, port, pueblos }); this.rutas = new Map(); this.carros = []; this.reloj = 3 }
    // la red entera de caminos: un nudo cada catorce metros, y los que se tocan, unidos
    red()
    {
        if(this.G) return this.G; const x = [], z = [], links = [], grid = new Map(), key = (a, b) => Math.floor(a / 24) * 8192 + Math.floor(b / 24), cerca = (a, b, r) => { let best = -1, d = r; for(let i = -1; i < 2; i++) for(let j = -1; j < 2; j++) for(const k of grid.get(key(a + i * 24, b + j * 24)) ?? []) { const e = Math.hypot(x[k] - a, z[k] - b); if(e < d) { d = e; best = k } } return best }
        const une = (a, b) => { if(a === b || a < 0 || b < 0) return; const d = Math.hypot(x[a] - x[b], z[a] - z[b]); links[a].push([b, d]); links[b].push([a, d]) }, nudo = (a, b) => { const k = x.length; x.push(a); z.push(b); links.push([]); const q = key(a, b); (grid.get(q) ?? grid.set(q, []).get(q)).push(k); return k }
        const linea = (P) => { let last = -1, lx = 0, lz = 0; P.forEach(([a, b], i) => { if(i && i < P.length - 1 && Math.hypot(a - lx, b - lz) < PASO) return; const junto = cerca(a, b, 13), k = junto >= 0 ? junto : nudo(a, b); if(last >= 0) une(last, k); last = k; lx = a; lz = b }) }
        for(const P of MAPA.caminos) if(P.length > 100) linea(P)
        // del valle se sale hacia el este, a donde empieza la red
        const sale = { x: MAPA.caminos[0][0][0], z: MAPA.caminos[0][0][1] }, R = this.gente.roads, w = R?.find({ x: 0, z: 8 }, sale, 1) ?? R?.find({ x: 0, z: 8 }, sale, 0.3); this.porValle = !!w; linea(w ? [...w.map(p => [p.x, p.z]), [sale.x, sale.z]] : [[0, 8], [250, 40], [500, 20], [sale.x, sale.z]]); return this.G = { x, z, links, cerca: (a, b) => { let best = -1, d = 1e9; for(let k = 0; k < x.length; k++) { const e = Math.hypot(x[k] - a, z[k] - b); if(e < d) { d = e; best = k } } return best } }
    }
    // el camino entre dos pueblos: [[x, z]…] y lo que mide
    camino(a, b)
    {
        const id = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`; let r = this.rutas.get(id); if(!r)
        {
            const G = this.red(), i = G.cerca(a.x, a.z), f = G.cerca(b.x, b.z), n = G.x.length, D = new Float64Array(n).fill(1e18), de = new Int32Array(n).fill(-1), H = [[0, i]]; D[i] = 0
            const mete = (q) => { let k = H.push(q) - 1; while(k) { const u = k - 1 >> 1; if(H[u][0] <= H[k][0]) break; [H[u], H[k]] = [H[k], H[u]]; k = u } }, saca = () => { const t = H[0], l = H.pop(); if(H.length) { H[0] = l; let k = 0; for(;;) { let m = k; for(const c of [2 * k + 1, 2 * k + 2]) if(c < H.length && H[c][0] < H[m][0]) m = c; if(m === k) break; [H[m], H[k]] = [H[k], H[m]]; k = m } } return t }
            while(H.length) { const [d, k] = saca(); if(k === f) break; if(d > D[k]) continue; for(const [m, w] of G.links[k]) if(d + w < D[m]) { D[m] = d + w; de[m] = k; mete([d + w, m]) } }
            const P = []; if(D[f] < 1e17) for(let k = f; k >= 0; k = de[k]) P.push([G.x[k], G.z[k]]); P.reverse(); const recta = Math.hypot(a.x - b.x, a.z - b.z); const largo = D[f] + Math.hypot(G.x[i] - a.x, G.z[i] - a.z) + Math.hypot(G.x[f] - b.x, G.z[f] - b.z); r = P.length > 1 && largo < recta * 2.6 + 600 ? { P: [[a.x, a.z], ...P, [b.x, b.z]], d: largo, si: true } : { P: [[a.x, a.z], [b.x, b.z]], d: recta * 2.2, si: false }; r.de = a.id; this.rutas.set(id, r)
        }
        return r.de === a.id ? r : { ...r, P: [...r.P].reverse() }
    }
    punto(P, t) { let L = 0; for(let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); let s = L * t; for(let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if(s <= d) return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * s / d, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * s / d]; s -= d } return P.at(-1) }
    // por dónde van ahora, para el mapa
    puntos() { const D = this.pueblos.d, S = (id) => this.pueblos.sitio(id); return D.viajes.filter(q => q.o && q.t && !q.tren && S(q.o) && S(q.a)).map(q => { const [x, z] = this.punto(this.camino(S(q.o), S(q.a)).P, 1 - Math.max(0, Math.min(1, q.h / q.t))); return { x, z } }) }

    // ── los carros que se ven
    load() { const l = ARRIEROS.map(() => ({ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 })); this.animals.herd('horse', l, { distance: 115 }); this.tiro = this.animals.herds.at(-1).items; this.ready = !!this.viajes.trazador }
    pares() { const P = this.pueblos, out = new Map(), pon = (o, a) => { if(o !== a && P.sitio(o) && P.sitio(a) && !P.com.enTren(o, a)) out.set(o + '>' + a, [P.sitio(o), P.sitio(a)]) }; for(const q of P.d.viajes) if(q.o && !q.tren) pon(q.o, q.a); for(const s of P.mios) { const p = P.de(s.id); if(p.gente) for(const a of Object.values(P.com.ruta(s, p))) if(a && a !== 'venta' && P.de(a)) pon(s.id, a) } return out }
    asoma(k, [a, b])
    {
        const e = this.player.position, { P, si } = this.camino(a, b); if(!si) return; // campo a través no se les ve
        let best = -1, d = 170; for(let i = 0; i < P.length; i++) { const q = Math.hypot(P[i][0] - e.x, P[i][1] - e.z); if(q < d) { d = q; best = i } } if(best < 0) return
        // sale de detrás, donde aún no se le ve, y va hacia el pueblo que toca
        let i = best, j = best, u = 0; while(i > 0 && u < 210) { u += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); i-- } u = 0; while(j < P.length - 1 && u < 230) { u += Math.hypot(P[j][0] - P[j + 1][0], P[j][1] - P[j + 1][1]); j++ } if(i === 0) i = 1; if(j === P.length - 1) j--; if(j - i < 5) return
        const T = this.viajes.trazador, eje = T.axis(P.slice(i, j + 1).map(([x, z]) => ({ x, z })), 14); let ini = 0; while(ini < eje.length - 60 && Math.hypot(eje[ini].x - e.x, eje[ini].z - e.z) > 190) ini++; if(Math.hypot(eje[ini].x - e.x, eje[ini].z - e.z) < 105) return; const L = T.lane(eje, 0.9, 1.05), n = [0, 1, 2].find(n => !this.carros[n]?.via); if(n === undefined) return; const via = T.cross(new Via(L)); via.ends = [1e9, 1e9]; const c = this.carro(n); if(!c) return
        c.clave = k; c.put(via, via.d[ini]); c.d = 190; this.viajes.carts.push(c)
    }
    carro(n)
    {
        if(this.carros[n]) return this.carros[n]; const m = this.port().get?.('carretero'); if(!m) return null; const [id, nombre, sexo, avatar, voz] = ARRIEROS[n], V = this.viajes, p = this.gente.born(V.area, { id, nombre, sexo, avatar, voz, edad: 38 + n * 6, oficio: 'arriero', libre: false, casa: 0, dye: [0.2 - n * 0.04, 0.14, 0.08 + n * 0.05, 0.7] }); Object.assign(p, { task: {}, phase: 'viaje', awake: true, visit: { left: 0 } })
        const c = this.carros[n] = new Carreta({ scene: this.scene, colliders: this.colliders, trazador: V.trazador, name: 'carretero', model: m, horse: this.tiro[n], pace: 2.2 + n * 0.15, toldo: true }); c.driver = p; c.people = [p]; p.trip = { kind: 'carro', cart: c, seat: 0 }; return c
    }
    fuera(c) { const V = this.viajes, i = V.carts.indexOf(c); if(i >= 0) V.carts.splice(i, 1); c.via = null; c.near = false; c.group.visible = false; c.horse.hidden = true; c.box.off = true; c.x = 0; c.z = 9000; c.people[0].shows = false }
    update(dt)
    {
        if(!this.ready) return; for(const c of this.carros) if(c?.via && (c.s > c.via.length - 4 || c.d > 260)) this.fuera(c); if((this.reloj -= dt) > 0) return; this.reloj = 2.5; if(this.player.montura === this.pueblos.globos?.pasajero && this.pueblos.globos?.vuelo) return
        const van = new Set(this.carros.filter(c => c?.via).map(c => c.clave)); if(van.size >= 3) return; for(const [k, q] of this.pares()) if(!van.has(k)) { this.asoma(k, q); if(this.carros.some(c => c?.clave === k && c.via)) return }
    }
}
