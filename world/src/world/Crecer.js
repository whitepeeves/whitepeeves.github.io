// Los pueblos que crecen con el ferrocarril: cuando un tramo llega a una estación, alrededor se van levantando casas, una taberna y sus
// vecinos, y las tiendas de por allí pagan mejor. El avance va en vida.crece: { estación: casas hechas + parte de la que está en obra }.
import * as THREE from 'three/webgpu'
import { ESTACIONES, eje, LADO } from './gran.js'
import { signTexture } from './textures.js'

const PLANES = [[2, 1, 'TABERNA'], [0, 0], [1, 2], [0, 3], [1, 1]] // modelo de casa y colores (gente/obra.js); la primera, la taberna
const DIAS = 1.6, VER = 330, R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)]
const GENTE = [['Baldomero', 'm', 'Male_Adult_10', 'tabernero'], ['Encarna', 'f', 'Female_Adult_07', 'vecina'], ['Isaías', 'm', 'Gardener_Male_01', 'colono'], ['Rita', 'f', 'Female_Adult_09', 'costurera'], ['Lucas', 'm', 'Male_Adult_16', 'colono']]
const DICE = ['Vinimos en el segundo tren. En el primero no cabíamos.', 'Hace un mes aquí no había más que conejos.', 'Dicen que el ferrocarril lo has pagado tú. Pues que sepas que se nota.', 'Ahora la harina llega en dos días. Y las cartas. Y mi cuñado, que esa es otra.', 'Van a poner escuela, dicen. Yo, con la taberna, ya me doy por contenta la vida.', 'Las tiendas pagan más desde que hay a quién vender.']

export class Crecer
{
    constructor({ scene, player, vida, gente, ferro, trabajos, tierras, figurantes, charla, colliders, ui, sucesos }) { Object.assign(this, { sucesos, scene, player, vida, gente, ferro, trabajos, tierras, figurantes, charla, colliders, ui }); this.hour = null; this.lotes = new Map(); this.vecinos = new Map(); this.tic = 0 }
    abierta(i) { return this.ferro.isOpen(i) || this.ferro.isOpen(i - 1) }
    // solares alrededor de la estación, mirando hacia ella y lejos de vías, caminos y parcelas en venta
    solares(i)
    {
        if(this.lotes.has(i)) return this.lotes.get(i); const e = ESTACIONES[i], out = [], P = this.player, T = this.trabajos, N = this.gente.roads, rails = []; for(let s = -130; s <= 130; s += 5) { const q = eje(e.s + s); if(q) rails.push(q) }
        for(let d = 24; d < 95 && out.length < PLANES.length; d += 5) for(let k = 0, n = Math.round(d * 0.7); k < n && out.length < PLANES.length; k++)
        {
            const a = k / n * 6.283 + d, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d; if(rails.some(q => Math.hypot(q.x - x, q.z - z) < 11 + LADO) || out.some(o => Math.hypot(o.x - x, o.z - z) < 15) || this.tierras.lots.some(l => Math.hypot(l.x - x, l.z - z) < 17) || this.gente.interiors.houses.some(h => Math.hypot(h.e.x - x, h.e.z - z) < 15) || N.nearest(x, z, 7) >= 0 || this.sucesos.arbol(x, z, 7)) continue
            const y = P.terrain(x, z, 90); let ok = true; for(let q = 0; q < 12 && ok; q++) { const c = Math.cos(q * 0.524), s = Math.sin(q * 0.524); for(const r of [3, 6]) { const X = x + c * r, Z = z + s * r, h = P.terrain(X, Z, 90); if(Math.abs(h - y) > 0.34 || this.colliders.column(X, Z, 0.4, y - 0.4) > h + 0.5 || P.water(X, Z) !== null) { ok = false; break } } } if(!ok) continue
            out.push({ id: `cr${i}_${out.length}`, x, z, y, rot: Math.atan2(e.x - x, e.z - z), n: out.length }) } void T
        this.lotes.set(i, out); return out
    }
    casas(i) { return this.vida.crece[i] ?? 0 }
    // cuánto mejor se vende aquí: un diez por ciento más por casa, hasta un cuarenta
    mercado(x, z) { let k = 0; ESTACIONES.forEach((e, i) => { if(this.abierta(i) && Math.hypot(e.x - x, e.z - z) < 420) k = Math.max(k, 0.1 + Math.min(3, Math.floor(this.casas(i))) * 0.1) }); return 1 + k }
    reloj(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null) return; const h = (hour - was + 24) % 24; if(h <= 0 || h > 13) return; const C = this.vida.crece
        for(let i = 0; i < ESTACIONES.length; i++) if(this.abierta(i) && (C[i] ?? 0) < PLANES.length) { const old = C[i] ?? 0; C[i] = Math.min(PLANES.length, old + h / 24 / DIAS); if(old === 0) this.onNews?.(`${ESTACIONES[i].name}: con el tren llegan los primeros colonos`); else if(Math.floor(C[i]) > Math.floor(old)) this.onNews?.(Math.floor(C[i]) === 1 ? `${ESTACIONES[i].name} ya tiene taberna` : `${ESTACIONES[i].name} crece: ${Math.floor(C[i])} casas nuevas`) }
    }
    update(dt, hour)
    {
        this.reloj(hour); if((this.tic -= dt) > 0 || !this.ferro.ready || !this.gente.ready || !this.tierras.ready) return; this.tic = 0.7; const p = this.player.position, obra = this.gente.obra
        ESTACIONES.forEach((e, i) =>
        {
            const n = this.casas(i), d = Math.hypot(e.x - p.x, e.z - p.z); if(n <= 0 || d > VER) return this.vacia(i)
            const L = this.solares(i); for(const l of L) { const k = Math.min(1, n - l.n); if(k <= 0) break; const [tipo, tono, rotulo] = PLANES[l.n]; if(!obra.own.has(l.id)) { obra.plan(l.id, l, tipo, tono); l.k = -1 } if(l.k < 1 && k !== l.k) { obra.show(l.id, Math.max(0.01, k)); l.k = k } if(rotulo && k >= 1 && !l.cartel) this.rotula(l, rotulo) }
            if(d < 130 && hour > 7 && hour < 21.5) this.puebla(i, L, Math.floor(n)); else this.vacia(i)
        })
    }
    rotula(l, text)
    {
        const s = this.gente.obra.site(l.id), { D } = s.P.m, q = s.world(s.P.door.x, D / 2 + 1.42), m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.5), new THREE.MeshStandardNodeMaterial({ map: signTexture(text, { width: 768, height: 168, bg: '#3f2c1e', fg: '#f0dcae', font: '96px Rye, Georgia, serif' }), roughness: 0.75 })); m.position.set(q.x, l.y + 2.72, q.z); m.rotation.y = l.rot; this.scene.add(m); l.cartel = m
    }
    puebla(i, L, n)
    {
        if(this.vecinos.has(i)) return; const all = [], e = ESTACIONES[i]; for(const l of L.slice(0, n)) { const s = this.gente.obra.site(l.id), q = s.world(s.P.door.x, s.P.m.D / 2 + 2.4), [nombre, sexo, avatar, rotulo] = GENTE[l.n]; const p = this.figurantes.pon({ nombre, sexo, avatar, rotulo, x: q.x, z: q.z, yaw: l.rot, clip: 'mirar' }); let t = R(1, 8); p.piensa = (o, dt) => { if(o.ve || (t -= dt) > 0) return; t = R(7, 22); o.clip = pick(['mirar', 'esperar', 'quieto', 'pensar', 'cara']); const a = Math.random(), to = a < 0.45 ? q : { x: q.x + (e.x - q.x) * R(0.2, 0.6) + R(-3, 3), z: q.z + (e.z - q.z) * R(0.2, 0.6) + R(-3, 3) }; o.pace = 1.2; o.ve = to }; p.habla = () => this.charla.escena(p, pick(DICE), [['¿Cómo va la vida por aquí?', () => [pick(DICE), [['Que siga así', null]]]], ['Hasta luego', null]]); all.push(p) } this.vecinos.set(i, all)
    }
    vacia(i) { const l = this.vecinos.get(i); if(l) { for(const p of l) this.figurantes.quita(p); this.vecinos.delete(i) } }
    // al cargar otra partida
    rehaz() { const obra = this.gente.obra; for(const [i, L] of this.lotes) { this.vacia(i); for(const l of L) { const s = obra.own.get(l.id); if(!s || this.casas(i) - l.n >= (l.k ?? 0)) continue; s.group.removeFromParent(); for(const b of s.solids) b.off = true; obra.own.delete(l.id); l.k = -1; l.cartel?.removeFromParent(); l.cartel = null } } }
}
