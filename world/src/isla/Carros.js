import * as THREE from 'three/webgpu'
import { Carreta } from '../world/gente/Carreta.js'
import { Mason, stuff } from '../world/mason.js'
import { signTexture } from '../world/textures.js'

// Los carromatos que sacan del túnel la piedra y el escombro y los llevan al depósito del pueblo. Son carros de verdad, que van y vienen por
// los caminos con su caballo y su carretero; cargan en la boca y descargan en los corrales del depósito, y ahí queda para lo que haga falta.
const KEY = 'mundo3d.isla.carros', CARGA = 24, TOPE = 4, PRECIO = 45, BOCA = 0, HORSES = 4
export const COSTE_CARRO = PRECIO
const NOMBRES = [{ id: 'arr0', nombre: 'Evaristo', oficio: 'cochero', sexo: 'm', avatar: 'Wood_Male_01' }, { id: 'arr1', nombre: 'Melitón', oficio: 'cochero', sexo: 'm', avatar: 'Construction_Male_04' }, { id: 'arr2', nombre: 'Saturio', oficio: 'cochero', sexo: 'm', avatar: 'Construction_Male_02' }, { id: 'arr3', nombre: 'Nicasia', oficio: 'cochero', sexo: 'f', avatar: 'Female_Adult_04' }].map((q, i) => ({ edad: 34 + i * 7, voz: ['gruñona', 'amable', 'bromista', 'orgullosa'][i], libre: false, casa: 0, dye: [[0.2, 0.13, 0.08, 0.7], [0.12, 0.16, 0.2, 0.7], [0.24, 0.2, 0.12, 0.7], [0.28, 0.1, 0.09, 0.7]][i], ...q }))

export class Carros
{
    constructor({ scene, colliders, vida, tunel, gente, viajes, animals, trabajos, player, port, mask, ui })
    {
        Object.assign(this, { scene, colliders, vida, tunel, gente, viajes, animals, trabajos, player, port, mask, ui }); this.d = { n: 0, lleva: [], trae: 0 }; this.lista = []; this.hour = null; this.reloj = 0
        try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if(d) { this.d.n = Math.min(TOPE, Math.max(0, d.n | 0)); this.d.trae = +d.trae || 0; this.d.lleva = Array.isArray(d.lleva) ? d.lleva.filter(l => Array.isArray(l) && l.length === 2 && l.every(Number.isFinite)).slice(0, TOPE) : [] } } catch { /* sin almacenamiento */ }
    }
    guarda() { try { localStorage.setItem(KEY, JSON.stringify({ n: this.d.n, trae: Math.round(this.d.trae), lleva: this.lista.map(c => c.carga.map(v => Math.round(v * 10) / 10)) })) } catch { /* sin almacenamiento */ } }
    contrata() { if(this.d.n >= TOPE) return 'Con cuatro carros ya hay cola'; if(!this.via) return this.sinVia ? 'No hay por dónde pasar con un carro' : 'Espera a que el carretero mire el camino'; if(!this.vida.pay(PRECIO)) return `Hacen falta ${PRECIO} $`; this.d.n++; this.pon(); this.guarda(); return null }
    despide() { if(!this.d.n) return null; this.d.n--; const c = this.lista.pop(); if(c) { this.descarga(c); this.fuera(c) } this.guarda(); return null }

    // ── el depósito: dos corrales de tablones, uno para cada cosa, y un cobertizo con la báscula
    load() { this.jobs = this.prepara() }
    *prepara()
    {
        while(!this.viajes.ready || !this.tunel.ready) yield; const G = this.gente.roads, T = this.viajes.trazador, t = this.tunel.montones[BOCA]
        // de los sitios llanos junto a un camino, a unos 200–420 m de la boca, el primero que valga con carro
        const fin = this.cerca(G, t.x, t.z, 90); let best = null; if(fin < 0) { this.sinVia = true; return }
        const cand = []; for(let k = 0; k < G.n; k += 3) { const d = Math.hypot(G.x[k] - t.x, G.z[k] - t.z), v = Math.hypot(G.x[k] - 270, G.z[k] - 20); if(d > 170 && d < 430 && v < 150) cand.push({ k, v }) } cand.sort((a, b) => a.v - b.v); let n = 0
        for(const { k } of cand)
        {
            if(++n % 6 === 0) yield; const x = G.x[k], z = G.z[k], o = G.links[k][0]; if(o === undefined) continue; const l = Math.hypot(G.x[o] - x, G.z[o] - z) || 1, nx = -(G.z[o] - z) / l, nz = (G.x[o] - x) / l
            for(const s of [1, -1]) { const X = x + nx * s * 10.5, Z = z + nz * s * 10.5; if(!this.trabajos.spot(X, Z, 6.4, 0.25) || G.nearest(X, Z, 6.6) >= 0) continue; const y = this.player.terrain(X, Z, 60), llano = [[6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, b]) => Math.abs(this.player.terrain(X + a, Z + b, 60) - y) < 0.35); if(!llano) continue
                const way = G.find({ x: G.x[fin], z: G.z[fin] }, { x, z }, 1); if(!way || way.length < 60) continue; const v = this.circuito(T, way); if(!v) continue; best = { x: X, z: Z, y, rot: Math.atan2(-nx * s, -nz * s), v, way }; break }
            if(best) break
        }
        if(!best) { this.sinVia = true; console.warn('carros: sin ruta al depósito'); return }
        this.via = best.v; const e = [0, 1].map(i => { const p = this.via.at(this.via.ends[i] - 14); return Math.hypot(p.x - t.x, p.z - t.z) }); this.punta = e[0] < e[1] ? 0 : 1; yield; this.monta(best); yield
        const horses = NOMBRES.slice(0, HORSES).map(() => ({ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 })); this.animals.herd('horse', horses, { distance: 115 }); this.tiro = this.animals.herds.at(-1).items; this.ready = true; for(let i = 0; i < this.d.n; i++) this.pon()
    }
    cerca(G, x, z, r) { return G.nearest(x, z, r) }
    // el camino con sus dos vueltas, si cabe
    circuito(T, way) { for(const w of [way, way.slice(4), way.slice(0, -4), way.slice(4, -4)]) { const v = w.length > 40 ? T.circuit(w) : null; if(v && v.stuck <= v.p.length * 0.03) return v } return null }
    monta(q)
    {
        this.sitio = { x: q.x, z: q.z }; const g = this.group = new THREE.Group(); g.position.set(q.x, q.y, q.z); g.rotation.y = q.rot; this.scene.add(g); const k = new Mason(812), pal = stuff('log_side'), tab = stuff('drift'), viga = stuff('beam'), s = Math.sin(q.rot), c = Math.cos(q.rot), at = (x, z) => ({ x: q.x + x * c + z * s, z: q.z - x * s + z * c })
        const muro = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0); for(let i = 0; i <= 2; i++) k.log(pal, [x0 + (x1 - x0) * i / 2, -0.35, z0 + (z1 - z0) * i / 2], [x0 + (x1 - x0) * i / 2, 1.55 + k.R(-0.05, 0.08), z0 + (z1 - z0) * i / 2], 0.1, { sides: 9 }); for(let i = 0; i < 5; i++) k.box(tab, 0.055, 0.26, l + 0.16, (x0 + x1) / 2 + Math.cos(a) * 0.1, 0.18 + i * 0.285, (z0 + z1) / 2 - Math.sin(a) * 0.1, { ry: a + k.R(-0.006, 0.006), shade: k.R(0.6, 1.05), bevel: 0.008 }); const m = at((x0 + x1) / 2, (z0 + z1) / 2); this.colliders.boxes.push({ ...m, hw: 0.16, hd: l / 2 + 0.1, rot: q.rot + a, top: q.y + 1.5 }) }
        for(const [a, b, d, e] of [[-5.4, 1.6, -5.4, -3], [-5.4, -3, -0.9, -3], [-0.9, -3, -0.9, 1.6], [-0.9, -3, 3.6, -3], [3.6, -3, 3.6, 1.6]]) muro(a, b, d, e)
        // cobertizo de la báscula, a un lado
        for(const [x, z, h] of [[4.3, -2.9, 2.35], [6.2, -2.9, 2.35], [4.3, 0.2, 2.75], [6.2, 0.2, 2.75]]) { k.log(pal, [x, -0.35, z], [x, h, z], 0.085, { sides: 9 }); this.colliders.circles.push({ ...at(x, z), r: 0.1 }) } for(const x of [4.3, 6.2]) k.log(viga, [x, 2.38, -3.2], [x, 2.84, 0.6], 0.06, { sides: 7 }); for(let i = 0; i < 12; i++) k.box(tab, 2.6, 0.03, 0.36, 5.25, 2.42 + i * 0.041, -3.15 + i * 0.335, { rx: -0.12 + 0.03, shade: k.R(0.55, 1), bevel: 0.005 })
        k.box(tab, 1.3, 0.05, 0.6, 5.25, 0.85, -2.3, { bevel: 0.01 }); for(const x of [4.7, 5.8]) for(const z of [-2.52, -2.08]) k.box(viga, 0.07, 0.85, 0.07, x, 0.42, z); k.box(viga, 1.5, 0.1, 1.2, 5.25, 0.06, -0.8, { bevel: 0.015 }); this.colliders.boxes.push({ ...at(5.25, -2.3), hw: 0.68, hd: 0.34, rot: q.rot, top: q.y + 0.88 }); k.build(g, { distance: 170 })
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.5), new THREE.MeshStandardNodeMaterial({ map: signTexture('DEPÓSITO', { width: 1024, height: 204, bg: '#5a3d26', fg: '#f0d9a4', font: '104px Rye, Georgia, serif' }), roughness: 0.85 })); plate.position.set(5.25, 2.62, 0.66); plate.receiveShadow = true; g.add(plate)
        // los montones, iguales que los de la boca
        const m = this.tunel.montones[0]; this.tierra = m.tierra.clone(); this.tierra.position.set(-3.15, 0, -1); this.piedra = m.piedra.clone(true); this.piedra.position.set(1.35, 0, -1); g.add(this.tierra, this.piedra); this.mask?.pela?.(q.x, q.z, 6.5); this.crece()
    }
    crece() { if(!this.tierra) return; const v = this.vida.acopio, f = (n, t, m) => n < 0.5 ? 0 : 0.3 + Math.min(m, Math.cbrt(n / t) * 0.7); const a = f(v.escombro ?? 0, 60, 0.75), b = f(v.piedra, 60, 1.1); this.tierra.visible = a > 0; if(a) this.tierra.scale.setScalar(a); this.piedra.visible = b > 0; if(b) this.piedra.scale.setScalar(b) }

    // ── los carros
    pon()
    {
        if(!this.ready || this.lista.length >= this.d.n) return; const V = this.viajes, i = this.lista.length, p = this.arrieros?.[i] ?? this.gente.born(V.area, NOMBRES[i]); (this.arrieros ??= [])[i] = p; Object.assign(p, { task: {}, phase: 'viaje', awake: true, visit: { left: 0 } })
        const c = this.hechos?.[i] ?? new Carreta({ scene: this.scene, colliders: this.colliders, trazador: V.trazador, name: 'carretero', model: this.port().get('carretero'), horse: this.tiro[i], pace: 2.1 + i * 0.06, vacia: true }); (this.hechos ??= [])[i] = c; c.obra = true; c.driver = p; c.people = [p]; p.trip = { kind: 'carro', cart: c, seat: 0 }; c.carga = this.d.lleva[i] ?? [0, 0]; if(!c.bulto) this.caja(c); this.pinta(c)
        // salen repartidos por el camino, y el primero cerca de la boca
        c.put(this.via, (this.via.ends[this.punta] - 60 - i * this.via.length / Math.max(1, TOPE) + this.via.length * 2) % this.via.length); c.last = 1 - this.punta; V.carts.push(c); this.lista.push(c)
    }
    fuera(c) { const V = this.viajes, i = V.carts.indexOf(c); if(i >= 0) V.carts.splice(i, 1); c.via = null; c.near = false; c.group.visible = false; c.horse.hidden = true; c.box.off = true; c.x = 0; c.z = 9000; c.people[0].shows = false }
    // lo que lleva encima: un colmo de tierra y cascotes, con la piedra buena por encima
    caja(c)
    {
        const g = c.bulto = new THREE.Group(), geo = new THREE.PlaneGeometry(1.5, 2.9, 22, 40).rotateX(-Math.PI / 2), P = geo.attributes.position; for(let i = 0; i < P.count; i++) { const x = P.getX(i) / 0.75, z = P.getZ(i) / 1.45, h = Math.max(0, (1 - Math.abs(x) ** 2.6) * (1 - Math.abs(z) ** 3)); P.setY(i, h * 0.46 + Math.sin(x * 9 + z * 7) * 0.025 * h + Math.sin(x * 23 - z * 31) * 0.014 * h) } geo.computeVertexNormals(); const U = geo.attributes.uv; for(let i = 0; i < U.count; i++) U.setXY(i, P.getX(i) * 0.7, P.getZ(i) * 0.7); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(P.count * 3).fill(1), 3))
        const m = new THREE.Mesh(geo, this.tunel.minas.bulk); m.castShadow = m.receiveShadow = true; const k = new Mason(9), st = stuff('stone'); for(let i = 0; i < 17; i++) { const x = k.R(-0.5, 0.5), z = k.R(-1.1, 1.1); k.stone(st, k.R(0.24, 0.42), k.R(0.18, 0.28), k.R(0.2, 0.36), x, 0.4 - Math.abs(x) * 0.35 - Math.abs(z) * 0.09, z) } const h = new THREE.Group(); k.build(h, { distance: 0 }); g.add(m, h); c.cantos = h; g.position.set(0, 0.98, -0.42); c.group.add(g)
    }
    pinta(c) { const n = c.carga[0] + c.carga[1]; c.bulto.visible = n > 0.5; c.bulto.scale.set(1, 0.25 + 0.75 * Math.min(1, n / CARGA), 1); c.cantos.visible = c.carga[0] > 1 }
    recoge(c) { for(const e of [BOCA, 1]) { const m = this.tunel.d.monte[e]; for(const i of [0, 1]) { const sitio = CARGA - c.carga[0] - c.carga[1], n = Math.min(m[i], i ? sitio : Math.min(sitio, 10)); c.carga[i] += n; m[i] -= n } this.tunel.crece(e) } this.pinta(c) }
    descarga(c) { const v = this.vida, n = c.carga[0] + c.carga[1]; if(!n) return; v.acopio.piedra += c.carga[0]; v.acopio.escombro += c.carga[1]; this.d.trae += n; c.carga = [0, 0]; v.changed?.(); this.pinta(c); this.crece() }
    // lo que tarda un viaje, en horas de juego
    get viaje() { return this.via ? (this.via.length / 1.9 + 50) / 46 : 12 }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null || !this.ready) return; const pasa = (hour - was + 24) % 24; if(pasa < 0.2 || pasa > 13) return
        // el tiempo ha saltado: los viajes que habrían hecho
        this.debe = (this.debe ?? 0) + pasa / this.viaje; while(this.debe >= 1) { this.debe--; for(const c of this.lista) { this.recoge(c); this.descarga(c) } } this.guarda()
    }
    update(dt, eye)
    {
        if(this.jobs) { const t = performance.now(); try { let r; do r = this.jobs.next(); while(!r.done && performance.now() - t < 2.5); if(r.done) this.jobs = null } catch(e) { console.warn('carros', e); this.jobs = null; this.sinVia = true } }
        if(!this.ready) return; const d = Math.hypot(this.sitio.x - eye.x, this.sitio.z - eye.z); this.group.visible = d < 260; if((this.reloj -= dt) < 0) { this.reloj = 1.5; if(d < 260) this.crece() }
        for(const c of this.lista) { if(c.stop > 0 && c.visto !== c.last) { c.visto = c.last; if(c.last === this.punta) { this.recoge(c); if(c.carga[0] + c.carga[1] < 1 && !this.tunel.abierto) c.stop = 40 } else this.descarga(c); this.guarda() } else if(c.stop <= 0) c.visto = -1 }
    }
}
