// Las obras de los caminos: qué firme lleva cada trozo, por dónde va cada obra, su cuadrilla y lo que se ve cerca. Se mejora de uno en uno
// (tierra → grava → empedrado → adoquín), a mano o con obreros, gastando el material del almacén. Trazado y cuentas, en calzada.js.
// Cada trozo se levanta por faenas (cavar, base, apisonar, bordillos, mortero, piedras, juntas): el trozo abierto lo dibuja tajo.js.
//   vida.caminos = { [ruta]: [firme de cada trozo] } · vida.obras = [{ r, i, f (faena), p (metros hechos de ella), to, dir, n }]
import * as THREE from 'three/webgpu'
import { wildGround, waterAt } from './wild.js'
import { riverGround, riverMargin } from './river.js'
import { avenueHeight } from './avenue.js'
import { Mason, stuff } from './mason.js'
import { caminar } from './gente/Peones.js'
import { HORAS } from './Tierras.js'
import { JORNAL, TURNO, rinde, gastar } from '../game/Vida.js'
import { RUTAS, TOTAL, FAENAS, gasta, ALTO, FIRMES, punto, tramo, vecinos } from './calzada.js'
import { Tajo, BORDE, cargaPiedras, pieza, mortero } from './tajo.js'
import { abre } from './zanja.js'
import { firme, suelto, cinta, corro, bordillos, setNoise } from './firme.js'
import { pela, lejosDelMapa } from './pelado.js'
import { eje, aparta } from './gran.js'

const VISTA = 175, FINO = 13, CUERPOS = 9
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = (a, b) => a + Math.random() * (b - a)
export const suelo = (x, z) => { const w = wildGround(x, z, 90); if(w != null) return w; const h = avenueHeight(x, z); return h > 0 ? h : riverGround(x, z) }
const NADA = new THREE.Matrix4().makeScale(0, 0, 0), TAJOS = 3, CERCA = 95, sentido = (o) => o.f % 2 ? -o.dir : o.dir, faena = (o) => FAENAS[o.to][o.f] // las faenas de un trozo se hacen yendo y viniendo

export class Caminos
{
    constructor({ renderer, scene, colliders, player, vida, railway, ferro, river, puentes, lands, gente, noise })
    {
        Object.assign(this, { renderer, scene, colliders, player, vida, railway, ferro, river, puentes, lands, gente }); setNoise(noise); this.group = new THREE.Group(); scene.add(this.group); this.version = 0; this.any = false; this.noise = noise; this.tajos = new Map(); cargaPiedras().then(() => { this.piedras = true }); this.mode = 0; this.tick = 9; this.hour = null; this.near = []; this.sites = new Map()
        this.lots = RUTAS.flatMap(r => Array.from({ length: r.trozos }, (_, i) => { const [a, b] = tramo(r, i), p = punto(r, (a + b) / 2); return { r, i, a, b, x: p.x, z: p.z, key: '', parts: [], holes: null } })); this.first = []; let n = 0; for(const r of RUTAS) { this.first.push(n); n += r.trozos }
    }
    lot(r, i) { return this.lots[this.first[r.k] + i] }
    level(r, i) { return this.vida.caminos[r.id]?.[i] ?? 0 }
    set(r, i, v) { (this.vida.caminos[r.id] ??= Array(r.trozos).fill(0))[i] = v; this.version++; this.any = true }
    sync() { this.any = Object.keys(this.vida.caminos).length > 0 || this.vida.obras.length > 0; this.version++; this.tick = 9; if(!this.any) { for(const l of this.lots) if(l.key) { for(const m of l.parts) this.lift_(m); l.parts = []; l.key = '' } pela(this.renderer, 0, 0, []); for(const c of this.knots ?? []) if(c.mesh) { this.lift_(c.mesh); c.mesh = null; c.level = 0 } this.tied = []; this.shaved = ''; for(const s of this.sites?.values() ?? []) s.props.removeFromParent(); this.sites?.clear() } for(const [o, t] of this.tajos ?? []) if(!this.vida.obras.includes(o)) { t.quita(); this.tajos.delete(o); t.l.key = 'x'; abre([...this.tajos.values()].flatMap(t => t.huecos(t.vf, t.p, t.dir))) } }

    // ── dónde no hay firme que poner: pasos a nivel, puentes, agua, la Calle Mayor, y donde ya va otra ruta
    holes(l)
    {
        if(l.holes) return l.holes; const n = Math.round((l.b - l.a) / 0.5), P = {}, out = []
        for(let k = 0; k < n; k++)
        {
            punto(l.r, l.a + (k + 0.5) * (l.b - l.a) / n, P); const { x, z } = P; let no = this.via(x, z) || this.river.deck(x, z) != null || riverMargin(x, z) < 0.25 || this.puentes.floorAt(x, z, 90) != null || waterAt(x, z) != null || avenueHeight(x, z) > 0 || this.lands.deck(x, z) != null || this.rail(x, z) || this.indoors(x, z)
            if(!no) vecinos(x, z, (r, s, d) => { if(r.k < l.r.k && d < 1.1) no = true }); out.push(no)
        }
        l.free = out.filter(v => !v).length / n; return l.holes = out
    }
    // algunas sendas viejas cruzaban por donde luego hubo casas: dentro no se empiedra
    indoors(x, z) { return this.player.interiors?.floorAt(x, z) != null }
    // la vía a ras de suelo; la que pasa por debajo, en túnel, no estorba
    via(x, z) { const h = this.railway.heightAt(x, z); return h != null && Math.abs(suelo(x, z) - h) < 1.5 }
    // el trazado del gran ferrocarril solo corta el camino desde que empieza su obra
    rail(x, z) { const g = this.ferro.grid, i = Math.round(x / 4), j = Math.round(z / 4); for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) for(const s of g.get((i + a) * 8192 + j + b) ?? []) { if(!this.ferro.pisa(s)) continue; const p = eje(s), lat = -(x - p.x) * p.tz + (z - p.z) * p.tx, along = (x - p.x) * p.tx + (z - p.z) * p.tz, o = aparta(s); if(Math.abs(along) < 0.8 && Math.min(Math.abs(lat - o), Math.abs(lat + o)) < 2.7) return true } return false }
    useful(l) { this.holes(l); return l.free > 0.2 }

    // ── cruces: donde una ruta entra en otra (o se cortan) va un corro de piedra, cuando las calles que llegan ya tienen firme
    get cruces()
    {
        if(this.knots) return this.knots; const at = [], add = (x, z) => { const c = at.find(c => Math.hypot(c.x - x, c.z - z) < 3.2); if(c) { c.x += (x - c.x) / ++c.n; c.z += (z - c.z) / c.n } else at.push({ x, z, n: 1 }) }
        for(const r of RUTAS) { let was = null; r.pts.forEach(([x, z], i) => { let on = false; vecinos(x, z, (q, _, d) => { if(q !== r && q.k < r.k && d < 1.1) on = true; else if(q !== r && (i === 0 || i === r.pts.length - 1) && d < 4) add(x, z) }); if(was !== null && on !== was) add(x, z); was = on }) }
        // qué trozos llegan a cada uno, y de qué tamaño sale
        this.knots = at.map(c => { const lots = [], W = []; for(const l of this.lots) if(Math.hypot(l.x - c.x, l.z - c.z) < 9) { let m = 99; for(let i = Math.floor(l.a); i <= Math.min(l.r.pts.length - 1, Math.ceil(l.b)); i++) m = Math.min(m, Math.hypot(l.r.pts[i][0] - c.x, l.r.pts[i][1] - c.z)); if(m < 2.6) { lots.push(l); W.push(l.r.ancho) } } return { x: c.x, z: c.z, R: Math.max(...W, 0) * 1.75, lots, mesh: null, level: 0 } }).filter(c => new Set(c.lots.map(l => l.r)).size > 1 && this.clearOf(c)); return this.knots
    }
    // nada de corros sobre la vía, un puente, el agua o la Calle Mayor
    clearOf(c) { for(let i = 0; i <= 12; i++) { const a = i / 12 * 6.283, e = i ? c.R : 0, x = c.x + Math.cos(a) * e, z = c.z + Math.sin(a) * e; if(this.via(x, z) || this.river.deck(x, z) != null || riverMargin(x, z) < 0.25 || this.puentes.floorAt(x, z, 90) != null || waterAt(x, z) != null || avenueHeight(x, z) > 0 || this.rail(x, z)) return false } return true }
    knotLevel(c) { let v = 3; for(const l of c.lots) if(this.useful(l)) v = Math.min(v, this.level(l.r, l.i)); return v }
    tie(eye) { this.tied = []; for(const c of this.cruces) { const d = Math.hypot(c.x - eye.x, c.z - eye.z), v = d < VISTA ? this.knotLevel(c) : 0; if(v !== c.level) { if(c.mesh) { this.lift_(c.mesh); c.mesh = null } c.level = v; for(const l of c.lots) l.key = l.key && 'x'; if(v) { c.mesh = new THREE.Mesh(corro(c.x, c.z, c.R, suelo, ALTO[v] - 0.028), firme(v, false)); c.mesh.receiveShadow = true; c.mesh.userData.managed = true; this.group.add(c.mesh) } } if(v) this.tied.push(c) } }

    // ── encargar y avanzar
    // el camino que se pisa: { r, i, s } o null
    here(p) { let best = null, m = 9; vecinos(p.x, p.z, (r, s, d) => { if(d < m && d < (r.ancho + 1.2) ** 2) { m = d; best = { r, s } } }); if(!best) return null; const { r, s } = best; return { r, s, i: Math.min(r.trozos - 1, Math.floor(s / r.largo * r.trozos)) } }
    // el siguiente trozo: cada uno se acaba del todo antes de abrir el de al lado, y así el camino nunca queda cortado
    next(o)
    {
        const r = RUTAS[o.k]
        for(let d = 0; d < r.trozos; d++) for(const s of d ? [o.dir, -o.dir] : [1]) { const i = o.i + s * d; if(i >= 0 && i < r.trozos && this.level(r, i) < o.to && this.useful(this.lot(r, i)) && !this.vida.obras.some(q => q !== (o.self ?? o) && q.k === o.k && q.i === i)) return { i, dir: d && s !== o.dir ? s : o.dir } }
        return null
    }
    order(h, to, n, dir = 1)
    {
        const v = this.vida; if(v.obras.length >= 60) return 'Demasiadas obras abiertas: termina o deja alguna'; const o = { k: h.r.k, i: h.i, f: 0, p: 0, to, dir, n }, w = this.next(o); if(!w) return `Todo «${h.r.name}» lleva ya ese firme`
        Object.assign(o, w); v.obras.push(o); this.any = true; this.version++; v.changed?.(); return n ? `¡A la obra! ${FIRMES[to]} en «${h.r.name}»` : null
    }
    drop(o) { const i = this.vida.obras.indexOf(o); if(i >= 0) this.vida.obras.splice(i, 1); const s = this.sites.get(o); s?.props.removeFromParent(); this.sites.delete(o); this.version++; this.vida.changed?.() }
    need(r, to, f, m, de) { const w = r.ancho / 1.45; return Object.fromEntries(Object.entries(gasta(to, f, de)).map(([k, q]) => [k, q * m * w])) }
    // lo que pide un camino entero (o lo que le falta) hasta un firme: { material, turnos, metros }
    total(r, to)
    {
        const out = {}, L = r.largo / r.trozos, w = r.ancho / 1.45; let turnos = 0, m = 0
        for(let i = 0; i < r.trozos; i++)
        {
            const l = this.lot(r, i), de = this.level(r, i); if(de >= to || !this.useful(l)) continue; m += L; const o = this.vida.obras.find(o => o.k === r.k && o.i === i && o.to === to)
            FAENAS[to].forEach((q, f) => { const k = !o || f > o.f ? 1 : f < o.f ? 0 : 1 - o.p / L; for(const [g, n] of Object.entries(this.need(r, to, f, L * l.free * k, de))) out[g] = (out[g] ?? 0) + n; turnos += q.turnos * L * w * k })
        }
        for(const k in out) out[k] = Math.ceil(out[k]); return { material: out, turnos, metros: Math.round(m) }
    }
    // avanza una obra `m` metros. Devuelve lo que falta, o null
    push(o, m, wage)
    {
        const r = RUTAS[o.k], l = this.lot(r, o.i), len = l.b - l.a, q = faena(o); this.holes(l); m = Math.min(m, len - o.p); const short = gastar(this.vida, this.need(r, o.to, o.f, m * l.free, this.level(r, o.i)), 1, wage); if(short) return short
        o.p += m; if(q.da) for(const [k, n] of Object.entries(q.da)) this.vida.acopio[k] = (this.vida.acopio[k] ?? 0) + n * m * l.free; if(o.p < len - 1e-3) return null
        o.p = 0; if(++o.f < FAENAS[o.to].length) return null
        o.f = 0; this.set(r, o.i, o.to); const w = this.next({ ...o, self: o }); if(w) { Object.assign(o, w); return null }
        this.drop(o); this.vida.save(); this.onPay?.(`¡«${r.name}» terminado! ${FIRMES[o.to]} de punta a punta`); return 'fin'
    }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return
        for(const o of [...this.vida.obras])
        {
            let stop = null, did = false; for(let left = passed, h = was; left > 1e-6 && o.n && !stop; )
            {
                const step = Math.min(0.05, left); left -= step; h = (h + step) % 24; if(h < HORAS[0] || h > HORAS[1]) continue
                // el rato puede dar para acabar una faena y empezar la siguiente
                for(let w = step / TURNO * rinde(o.n); w > 1e-6 && !stop; ) { const per = faena(o).turnos * RUTAS[o.k].ancho / 1.45, l = this.lot(RUTAS[o.k], o.i), m = Math.min(w / per, l.b - l.a - o.p); stop = this.push(o, m, m * per / rinde(o.n) * o.n * JORNAL); w -= Math.max(m * per, 1e-6); if(!stop) did = true }
            }
            if(stop && stop !== 'fin' && o.short !== stop) this.onPay?.(`La obra de «${RUTAS[o.k].name}» se para: falta ${stop}`); o.short = stop; if(did) this.vida.changed?.()
        }
    }
    // cuánto de todos los caminos está mejorado, contando el firme: 1 = todo adoquinado
    done() { let s = 0; for(const r of RUTAS) { const l = this.vida.caminos[r.id]; if(l) for(const v of l) s += v / 3 * r.largo / r.trozos } return s / TOTAL }

    // ── altura del firme sobre el suelo, para pisar
    // sobre firme se anda más ligero, y no hay nieve que abrir
    at(x, z) { if(!this.any) return 0; let v = 0; vecinos(x, z, (r, s, d) => { if(d < r.ancho * r.ancho) v = Math.max(v, this.level(r, Math.min(r.trozos - 1, Math.floor(s / r.largo * r.trozos)))) }); return v }
    // dentro de la caja abierta se pisa el fondo, o la capa que toque
    hondo(x, z)
    {
        for(const t of this.tajos.values())
        {
            const l = t.l; if(Math.hypot(l.x - x, l.z - z) > 9) continue; let m = 9, s = 0; vecinos(x, z, (r, q, d) => { if(r === l.r && d < m) { m = d; s = q } }); if(m === 9) continue; const p = punto(l.r, s), u0 = s + (x - p.x) * p.tx + (z - p.z) * p.tz, v = Math.abs((z - p.z) * p.tx - (x - p.x) * p.tz)
            if(v > t.W || u0 < l.a || u0 > l.b || l.holes?.[Math.min(l.holes.length - 1, Math.floor((u0 - l.a) / (l.b - l.a) * l.holes.length))]) continue; const F = FAENAS[t.to], f = t.f, u = t.dir > 0 ? u0 - l.a : l.b - u0, was = f ? F[f - 1].y : ALTO[t.de], k = clamp((t.p - u) / (f ? 0.3 : 0.75) + (f ? 0.5 : 0), 0, 1); return was + (F[f].y - was) * k + 0.02
        }
        return null
    }
    lift(x, z) { if(!this.any) return 0; if(this.tajos.size) { const h = this.hondo(x, z); if(h != null) return h } let best = 0; vecinos(x, z, (r, s, d) => { const w = r.ancho; if(d > w * w) return; const i = Math.min(r.trozos - 1, Math.floor(s / r.largo * r.trozos)), v = this.level(r, i); if(!v) return; const l = this.lot(r, i); if(this.holes(l)[Math.min(l.holes.length - 1, Math.floor((s - l.a) / (l.b - l.a) * l.holes.length))]) return; best = Math.max(best, ALTO[v] * (0.45 + 0.55 * (1 - d / (w * w)))) }); if(!best) for(const c of this.tied ?? []) if(Math.hypot(c.x - x, c.z - z) < c.R * 0.95) return ALTO[c.level] - 0.028; return best }

    // ── lo que se ve
    build(l, key, fine, o)
    {
        const old = l.parts, parts = [], r = l.r, v = this.level(r, l.i), holes = this.holes(l), n = holes.length, L = l.b - l.a, plus = (r.k % 5) * 0.005; l.key = key
        const what = holes.map(no => no || o ? 0 : v)
        for(let k = 0; k < n;)
        {
            let e = k + 1; while(e < n && what[e] === what[k]) e++; const w = what[k], a = l.a + k * L / n, b = l.a + e * L / n; k = e
            const put = (level, mat, dense, lift, wide = 1) => { const m = new THREE.Mesh(cinta(r, a, b, suelo, lift + plus, dense ? { du: 0.034, dv: 0.034, wide } : { wide }), mat); m.receiveShadow = true; m.userData.managed = true; this.group.add(m); parts.push(m) }
            if(w > 0) put(w, firme(w, fine), fine, ALTO[w]);
            if(w === 3) this.curb(l, a, b, parts, plus)
        }
        l.parts = parts; for(const m of old) this.lift_(m)
    }
    lift_(m) { m.removeFromParent(); if(m.isInstancedMesh) m.dispose(); else m.geometry.dispose() }
    curb(l, a, b, parts, plus, to = this.group)
    {
        const r = l.r, n = Math.max(1, Math.round((b - a) / 0.945)), at = [], P = {}, Q = {}; for(let i = 0; i < n; i++) for(const e of [-1, 1])
        {
            const s = a + (i + 0.5) * (b - a) / n, v = e * (r.ancho + 0.075); punto(r, s, P); const x = P.x - P.tz * v, z = P.z + P.tx * v; let cut = false; vecinos(x, z, (q, _, d) => { if(q !== r && d < (q.ancho + 0.25) ** 2) cut = true }); if(cut || this.indoors(x, z) || this.tied?.some(c => Math.hypot(c.x - x, c.z - z) < c.R * 0.96)) continue
            const h = (b - a) / n / 2; punto(r, s - h, Q); const y0 = suelo(Q.x - Q.tz * v, Q.z + Q.tx * v), qx = Q.x - Q.tz * v, qz = Q.z + Q.tx * v; punto(r, s + h, Q); const y1 = suelo(Q.x - Q.tz * v, Q.z + Q.tx * v), dx = Q.x - Q.tz * v - qx, dz = Q.z + Q.tx * v - qz, len = Math.hypot(dx, dz); at.push([x, (y0 + y1) / 2 + plus, z, Math.atan2(dx, dz), -Math.atan2(y1 - y0, len), Math.hypot(len, y1 - y0) / 0.95])
        }
        if(!at.length) return; const [src] = [bordillos()[l.i % 4]], m = new THREE.InstancedMesh(src.geometry, src.material, at.length), o = new THREE.Object3D(); o.rotation.order = 'YXZ'; at.forEach(([x, y, z, yaw, pitch, k], i) => { const t = Math.sin(x * 12.9 + z * 78.2) * 0.5; o.position.set(x, y + 0.015 + t * 0.012, z); o.rotation.set(pitch + t * 0.012, yaw + t * 0.02 + (i % 3 === 1 ? Math.PI : 0), t * 0.05); if(i % 3 === 1) o.rotation.x = -pitch; o.scale.set(1, 1, k); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
        m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.userData.managed = true; to.add(m); parts.push(m)
    }
    // la hierba se quita de donde ya hay firme
    shave(eye)
    {
        const key = this.version + '|' + this.vida.obras.map(o => o.i + '.' + (o.f || o.p > 0 ? 1 : 0)).join() + '|' + (this.campamentos?.pisado.length ?? 0) + (this.campamentos?.pisado[0]?.x ?? '') + '|' + (this.ferro.tendido?.sello ?? 0) + '|' + (this.cultivos?.sello ?? 0); if(key === this.shaved && !lejosDelMapa(eye.x, eye.z)) return; this.shaved = key; const list = []
        for(const l of this.lots) { if(Math.max(Math.abs(l.x - eye.x), Math.abs(l.z - eye.z)) > 135) continue; const o = this.vida.obras.find(o => o.k === l.r.k && o.i === l.i); if(o && (o.f || o.p > 0)) list.push({ r: { ...l.r, ancho: l.r.ancho + 1 }, i: l.i, a: l.a, b: l.b, W: l.r.ancho + BORDE + 0.1 }); else if(this.level(l.r, l.i)) list.push(l) }
        for(const s of this.highlands?.steps ?? []) { let off = false; if(this.any) vecinos(s.x, s.z, (r, k, d) => { if(off || d > (r.ancho + 1) ** 2) return; const i = Math.min(r.trozos - 1, Math.floor(k / r.largo * r.trozos)); off = this.level(r, i) > 0 || this.vida.obras.some(o => o.k === r.k && o.i === i && (o.f || o.p > 0)) }); if(off !== s.off) { s.off = off; s.mesh.setMatrixAt(s.i, off ? NADA : s.m); s.mesh.instanceMatrix.needsUpdate = true } }
        pela(this.renderer, eye.x, eye.z, list, [...this.tied, ...this.campamentos?.pisado ?? [], ...this.ferro.tendido?.pisado ?? []], (x, z) => this.via(x, z), this.cultivos?.cajas ?? [])
    }
    // los trozos abiertos que se ven de cerca: hasta tres a la vez. Lo dibujado sigue a la obra poco a poco: las piedras van apareciendo de una en una
    abiertos(eye, dt)
    {
        const near = this.piedras ? this.vida.obras.filter(o => o.f || o.p > 0).map(o => { const l = this.lots[this.first[o.k] + o.i]; return [Math.hypot(l.x - eye.x, l.z - eye.z), o, l] }).filter(q => q[0] < CERCA).sort((a, b) => a[0] - b[0]).slice(0, TAJOS) : []; let cambia = false
        for(const [o, t] of this.tajos) if(!near.some(q => q[1] === o && q[2] === t.l && o.to === t.to && o.f >= t.vf)) { t.quita(); this.tajos.delete(o); t.l.key = t.l.key || 'x'; cambia = true }
        for(const [, o, l] of near)
        {
            let t = this.tajos.get(o); if(!t) { this.tajos.set(o, t = new Tajo(this.group, l, o.to, this.level(l.r, l.i), suelo, this.holes(l), this.noise, (...a) => this.curb(...a))); t.f = -1; t.vf = o.f; t.p = o.p; t.last = -1; cambia = true }
            if(o.f > t.vf + 1) { t.vf = o.f; t.p = o.p } const end = o.f > t.vf ? t.L : o.p, d = end - t.p; t.p += Math.min(Math.max(0, d), dt * Math.max(0.3, d * 1.6, o.f > t.vf ? 2.5 : 0)); if(o.f > t.vf && t.L - t.p < 0.02) { t.vf++; t.p = 0 }
            t.dir = t.vf % 2 ? -o.dir : o.dir; const k = t.vf * 100 + t.p; if(Math.abs(k - t.last) > 0.045 || t.f !== t.vf || k !== t.last && d < 0.01) { t.last = k; if(t.vf === 0) cambia = true; else if(t.f <= 0) cambia = true; t.pinta(t.vf, t.p, t.dir) }
        }
        if(cambia) abre([...this.tajos.values()].flatMap(t => t.huecos(t.vf, t.p, t.dir)))
    }
    look(eye, dt)
    {
        if(!this.any) { if((this.campamentos?.pisado.length || this.ferro.tendido?.pisado.length || this.cultivos?.cajas.length || this.pise) && (this.tick += dt) > 0.6) { this.tick = 0; this.tied ??= []; this.pise = this.campamentos?.pisado.length > 0 || this.ferro.tendido?.pisado.length > 0 || this.cultivos?.cajas.length > 0; this.shave(eye) } return } this.tick += dt; if(this.tick > 0.3 || this.seenVersion !== this.version) { this.tick = 0; this.seenVersion = this.version; const near = []; for(const l of this.lots) { const d = Math.hypot(l.x - eye.x, l.z - eye.z); if(d < VISTA) near.push(l); else if(l.key && d > VISTA + 20) { for(const m of l.parts) this.lift_(m); l.parts = []; l.key = '' } } this.near = near; this.tie(eye); this.shave(eye) }
        // las casas llegan más tarde que el resto: al completarse, se vuelve a mirar dónde hay hueco
        const built = this.player.interiors?.houses.length; const vias = Object.keys(this.vida.tramos).join(); if(built !== this.built || vias !== this.vias) { this.built = built; this.vias = vias; this.shaved = ''; this.knots?.forEach(c => { if(c.mesh) { this.lift_(c.mesh); c.mesh = null } }); this.knots = null; for(const t of this.tajos.values()) { t.quita(); t.l.key = 'x' } this.tajos.clear(); abre([]); for(const l of this.lots) { l.holes = null; if(l.key) l.key = 'x' } }
        this.abiertos(eye, dt); const works = new Map([...this.tajos].map(([o, t]) => [this.first[o.k] + t.l.i, t])); let best = null, m = Infinity
        for(const l of this.near)
        {
            const v = this.level(l.r, l.i), o = works.get(this.first[l.r.k] + l.i); if(!v && !o) { if(l.key) { for(const q of l.parts) this.lift_(q); l.parts = []; l.key = '' } continue }
            const d = Math.hypot(l.x - eye.x, l.z - eye.z), fine = this.dense !== false && d < (l.fine ? FINO + 2.5 : FINO), key = v + (o ? '|o' : '') + (fine ? 'f' : ''); for(const q of l.parts) q.castShadow = q.isInstancedMesh && d < 45; if(key !== l.key && d < m) { m = d; best = [l, key, fine, o] }
        }
        if(best) { best[0].fine = best[2]; this.build(...best) }
    }

    // ── la cuadrilla
    spot(o, u, v, turn = 0) { const r = RUTAS[o.k], l = this.lot(r, o.i), d = sentido(o), s = clamp(d > 0 ? l.a + o.p + u : l.b - o.p - u, 0.2, r.largo - 0.2), p = punto(r, s); return { x: p.x - p.tz * v * d, z: p.z + p.tx * v * d, rot: Math.atan2(p.tx * d, p.tz * d) + turn } }
    spotAt(r, at, v) { const p = punto(r, clamp(at, 0.2, r.largo - 0.2)); return { x: p.x - p.tz * v, z: p.z + p.tx * v, rot: Math.atan2(p.tx, p.tz) + (v > 0 ? -1 : 1) * Math.PI / 2 } }
    task(o, p)
    {
        const w = RUTAS[o.k].ancho, q = faena(o), n = p.n, H = this.sites.get(o), to = (u, v, turn, q) => ({ ...this.spot(o, u, v, turn), until: R(5, 9), ...q }), v = ((n % 3) - 1) * w * 0.55 + R(-0.2, 0.2), pila = (h, more) => { const a = H?.[h]; return a ? { ...a, x: a.x + R(-0.4, 0.4), z: a.z + R(-0.4, 0.4), until: R(4, 7), ...more } : to(-1.5, w + 0.8, -Math.PI / 2, more) }
        if(n === 3) return to(-2.6, -w - 0.9, Math.PI / 2, { clip: 'anotar', tool: 'libreta', until: 12 })
        // los que acarrean: de la pila al tajo
        const lleva = (h) => { p.loaded = !p.loaded; return p.loaded ? pila(h, { until: 1.6, clip: 'coger' }) : to(-0.5, v, 0, { clip: 'coger', until: 2, carry: 'espuerta' }) }
        if(q.id === 'cavar') return n % 2 ? to(0.35, v, Math.PI, { clip: 'cavar', tool: 'pala' }) : to(-0.75, v, 0, { clip: 'cortar', tool: 'pico' })
        if(q.id === 'base' || q.id === 'ripio') return n % 4 === 0 ? pila('grava', { clip: 'cavar2', tool: 'pala' }) : n % 2 ? to(0.5, v, Math.PI, { clip: 'rastrillar', tool: 'rastrillo' }) : to(-0.7, v, 0, { clip: 'cavar2', tool: 'pala' })
        if(q.id === 'recebo' || q.id === 'arena') return n % 4 === 0 ? pila(q.id === 'arena' ? 'arena' : 'grava', { clip: 'cavar2', tool: 'pala' }) : to(-0.6, v, 0, { clip: 'rastrillar', tool: 'rastrillo' })
        if(q.id === 'pison') return to(n % 2 ? -0.3 : 0.5, v, n % 2 ? 0 : Math.PI, { clip: 'apisonar', tool: 'pison' })
        if(q.id === 'recebar') return n % 3 === 1 ? to(-0.8, v, 0, { clip: 'rastrillar', tool: 'escoba' }) : to(0.3, v, Math.PI, { clip: 'apisonar', tool: 'pison' })
        if(q.id === 'mortero') return n % 4 === 0 ? pila('artesa', { clip: 'rastrillar', tool: 'azada' }) : n % 4 === 2 ? pila('arena', { clip: 'cavar2', tool: 'pala' }) : to(-0.7, v, 0, { clip: 'rastrillar', tool: 'azada' })
        if(q.id === 'lechada') return n % 4 === 0 ? pila('artesa', { clip: 'rastrillar', tool: 'azada' }) : to(-0.6, v, 0, { clip: 'rastrillar', tool: 'escoba' })
        if(n % 4 === 0) return lleva('piedra')
        if(q.id === 'bordillo') { const e = n % 2 ? 1 : -1; return to(0.2, e * (w - 0.35), e * Math.PI / 2 * -1 + Math.PI, { clip: n % 3 ? 'clavar2' : 'plantar', tool: n % 3 ? 'maceta' : null }) }
        return to(-0.62, v, 0, { clip: n % 2 ? 'plantar' : 'clavar2', tool: n % 2 ? null : 'maceta' })
    }
    // montones junto a la obra: piedra, grava y una carretilla
    heap()
    {
        const g = new THREE.Group(), k = new Mason(828), at = (fn) => { const q = new THREE.Group(); g.add(q); fn(q); return q }, stone = stuff('ob_granito'), wood = stuff('drift'), iron = stuff('iron')
        g.userData.setts = at(q => { for(let y = 0; y < 5; y++) for(let i = 0; i < 9 - y; i++) for(let j = 0; j < 6 - y; j++) k.box(stone, 0.145, 0.13, 0.15, (i - (8 - y) / 2) * 0.155 + k.R(-0.012, 0.012), 0.065 + y * 0.132, (j - (5 - y) / 2) * 0.16 + k.R(-0.012, 0.012), { ry: k.R(-0.12, 0.12), rz: k.R(-0.05, 0.05), shade: k.R(0.62, 1.12), bevel: 0.022 }); k.build(q, { distance: 0 }) })
        g.userData.cantos = at(q => { for(let i = 0; i < 150; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()), z = k.R(0.13, 0.19); k.stone(stuff('rock'), z * 1.15, z * 0.9, z, Math.cos(a) * d * 0.95, 0.5 * (1 - d) * k.R(0.8, 1) + 0.05, Math.sin(a) * d * 0.8, { shade: k.R(0.75, 1.25) }) } k.build(q, { distance: 0 }) })
        g.userData.gravel = at(q => { const m = new THREE.Mesh(monton(1.15, 0.72, 3), suelto('ob_macadan', { scale: 0.6 })); m.castShadow = m.receiveShadow = true; q.add(m) })
        g.userData.barrow = at(q => { for(const x of [-0.24, 0.24]) k.log(wood, [x * 0.8, 0.34, 0.62], [x * 1.25, 0.58, -0.95], 0.026, { sides: 8 }); k.box(wood, 0.56, 0.025, 0.72, 0, 0.42, 0, { rx: 0.08 }); for(const [x, z, w, d, rx, rz] of [[0, 0.37, 0.58, 0.025, 0.35, 0], [0, -0.36, 0.52, 0.025, -0.15, 0], [-0.3, 0, 0.025, 0.74, 0, 0.3], [0.3, 0, 0.025, 0.74, 0, -0.3]]) k.box(wood, w, 0.24, d, x, 0.54, z, { rx, rz }); k.put(wood, new THREE.TorusGeometry(0.2, 0.028, 8, 22), 0, 0.23, 0.68, { ry: Math.PI / 2 }); k.put(iron, new THREE.TorusGeometry(0.228, 0.01, 6, 24), 0, 0.23, 0.68, { ry: Math.PI / 2 }); for(let i = 0; i < 4; i++) k.box(wood, 0.02, 0.38, 0.035, 0, 0.23, 0.68, { rx: i * Math.PI / 4 }); for(const x of [-0.25, 0.25]) k.log(wood, [x, 0.42, -0.34], [x * 1.1, 0, -0.42], 0.02, { sides: 7 }); for(let i = 0; i < 14; i++) k.stone(stone, 0.17, 0.12, 0.15, k.R(-0.19, 0.19), 0.5 + k.R(0, 0.13), k.R(-0.25, 0.25), { shade: k.R(0.7, 1.1) }); k.build(q, { distance: 0 }) })
        g.userData.arena = at(q => { const m = new THREE.Mesh(monton(1, 0.58, 5), suelto('sand', { scale: 0.7, tint: '#e6d2a8' })); m.castShadow = m.receiveShadow = true; q.add(m) })
        // la artesa donde se amasa el mortero, con los sacos y el cubo del agua
        g.userData.artesa = at(q => { k.box(wood, 1.5, 0.04, 0.8, 0, 0.05, 0, { shade: 0.8 }); for(const e of [-1, 1]) { k.box(wood, 1.56, 0.24, 0.035, 0, 0.15, e * 0.42, { rx: e * 0.22, shade: 0.9 }); k.box(wood, 0.035, 0.24, 0.84, e * 0.76, 0.15, 0, { rz: -e * 0.22, shade: 0.95 }) } k.build(q, { distance: 0 }); const m = new THREE.Mesh(monton(0.6, 0.12, 9), mortero(this.noise)); m.scale.set(1.18, 1, 0.62); m.position.y = 0.12; m.receiveShadow = true; q.add(m) })
        g.userData.sacos = at(q => { const L = pieza('saco0'), M = pieza('saco1'); if(!L) return; [[0, 0, 0.1], [0.02, 0.47, -0.08], [-0.03, 0.22, 1.5], [0.5, 0.15, 0.3]].forEach(([x, z, r], i) => { const m = new THREE.Mesh(i % 2 ? L : M, stuff('canvas').saco ??= (() => { const c = stuff('canvas').clone(); c.vertexColors = false; for(const n of ['map', 'normalMap', 'roughnessMap']) c[n] = stuff('canvas')[n]; c.color.set('#d8c49c'); return c })()); m.position.set(x, 0.075 + (i === 2 ? 0.15 : 0), z); m.rotation.y = r; m.castShadow = m.receiveShadow = true; q.add(m) }) })
        g.traverse(o => { if(o.isMesh) { o.userData.managed = true; o.userData.noShelter = true } }); return g
    }
    place(o, s)
    {
        // van a los lados del trozo y se quedan ahí hasta que se acaba; según la faena, se ve lo que hace falta
        const id = faena(o).id, key = o.i + id; if(s.key === key) return; s.key = key; const r = RUTAS[o.k], l = this.lot(r, o.i), w = r.ancho, H = s.props.userData, P = {}, show = { cavar: ['barrow'], base: ['gravel', 'barrow'], ripio: ['gravel', 'barrow'], recebo: ['gravel', 'barrow'], pison: ['barrow'], bordillo: ['setts'], arena: ['arena', 'barrow'], cantos: ['cantos', 'arena'], recebar: ['arena'], mortero: ['artesa', 'arena', 'sacos', 'setts'], adoquin: ['setts', 'artesa', 'sacos', 'arena'], lechada: ['artesa', 'arena', 'sacos'] }[id]
        const put = (n, name, at, v, turn = 0) => { const q = H[n]; punto(r, clamp(l.a + (l.b - l.a) * at, 0.2, r.largo - 0.2), P); const x = P.x - P.tz * v, z = P.z + P.tx * v, yaw = Math.atan2(P.tx, P.tz); q.position.set(x, suelo(x, z), z); q.rotation.y = yaw + turn; q.visible = show.includes(n) && !this.via(x, z) && !this.rail(x, z) && !this.indoors(x, z); if(name) { const e = v - Math.sign(v) * 1.05; s[name] = q.visible ? { x: P.x - P.tz * e, z: P.z + P.tx * e, rot: yaw + (v > 0 ? -Math.PI / 2 : Math.PI / 2) } : null } }
        put('setts', 'piedra', 0.25, -w - 1.5); put('cantos', null, 0.25, -w - 1.6); if(show.includes('cantos')) s.piedra = this.spotAt(r, l.a + (l.b - l.a) * 0.25, -w - 0.5); put('gravel', 'grava', 0.62, -w - 1.9); put('arena', 'arena', 0.85, -w - 1.8); put('artesa', 'artesa', 0.56, -w - 1.45, Math.PI / 2); put('sacos', null, 0.4, -w - 2.7, 0.3); put('barrow', null, 0.12, -w - 1.1, 0.5)
    }
    update(dt, eye, seen, hour)
    {
        this.look(eye, dt)
        for(const o of this.vida.obras)
        {
            const p0 = this.spot(o, 0, 0), d = Math.hypot(p0.x - eye.x, p0.z - eye.z); let s = this.sites.get(o); if(d > 150) { if(s) { s.props.visible = false; for(const p of s.crew) p.placed = false } continue }
            if(!s) { if(!this.piedras) continue; this.sites.set(o, s = { crew: [], props: this.heap() }); this.group.add(s.props) } s.props.visible = true; this.place(o, s); if(d > 100) continue
            const n = Math.min(Math.max(0, o.n - (this.campamentos?.fuera(o) ?? 0)), CUERPOS), on = hour >= HORAS[0] && hour <= HORAS[1] && !o.short; while(s.crew.length < n) s.crew.push(this.gente.obrero(s.crew.length, 'camino')); s.crew.length = n
            for(const p of s.crew)
            {
                if(!on) { p.placed = false; p.goal = null; continue } if(!p.goal || p.rest <= 0 || p.fae !== o.i + faena(o).id) { p.fae = o.i + faena(o).id; p.goal = this.task(o, p); p.rest = p.goal.until; if(p.goal.carry) p.body.carry('coger', 22); else p.body.carry(null) }
                if(!p.placed) { p.x = p.goal.x; p.z = p.goal.z; p.yaw = p.goal.rot; p.placed = true } const g = p.goal, tool = g.carry ?? g.tool ?? null
                if(caminar(p, g, g.clip, dt, tool)) { p.rest -= dt; if(g.carry && p.rest < 1.1) { g.carry = null; p.body.carry(null) } if(tool === 'martillo' || tool === 'maceta') { p.beat = (p.beat ?? Math.random()) - dt; if(p.beat < 0) { p.beat = 1 + Math.random() * 0.6; const e = Math.hypot(p.x - eye.x, p.z - eye.z); if(e < 40) this.onBeat?.(e) } } }
                p.y = this.player.terrain(p.x, p.z, 90); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 80) seen.push(p)
            }
        }
    }

    // ── a mano: con el plan puesto (desde el panel), E trabaja el trozo que se pisa
    action()
    {
        if(!this.mode || this.player.aboard) return null; const p = this.player.position, h = this.here(p); if(!h || Math.abs(p.y - suelo(h.r.pts[h.s][0], h.r.pts[h.s][1])) > 1) return null
        let o = this.vida.obras.find(q => q.k === h.r.k && (() => { const e = this.spot(q, 0, 0); return Math.hypot(e.x - p.x, e.z - p.z) < 5 })()); const v = this.level(h.r, h.i); if(!o && (v >= this.mode || !this.useful(this.lot(h.r, h.i)))) return null
        const q = o ? faena(o) : FAENAS[this.mode][0]; if(o) { const e = this.spot(o, 0, 0); if(Math.hypot(e.x - p.x, e.z - p.z) > 5) return null }
        return { label: q.hacer, start: () => { if(!o) { const a = punto(h.r, h.s), dir = Math.sin(this.player.heading) * a.tx + Math.cos(this.player.heading) * a.tz >= 0 ? 1 : -1, no = this.order(h, this.mode, 0, dir); if(no) return this.onPay?.(no); o = this.vida.obras.at(-1) } return o } }
    }
    faena(o) { return faena(o) }
    // cada golpe adelanta un trecho; el que trabaja va avanzando con la obra
    hit(o, p)
    {
        const q = faena(o), i = o.i, short = this.push(o, q.paso, 0); if(short) return short; this.vida.changed?.(); if(q !== faena(o) || o.i !== i) return 'fin'
        const e = this.spot(o, q.id === 'cavar' ? 0.55 : -0.6, 0), d = Math.hypot(e.x - p.x, e.z - p.z); if(d > 7) return 'fin'; const k = Math.min(1, 0.6 / Math.max(d, 0.01)); p.x += (e.x - p.x) * k; p.z += (e.z - p.z) * k; this.player.heading = this.cara(o); return null
    }
    // cavando se mira hacia lo hecho, para sacar la tierra; en lo demás, hacia delante
    cara(o) { return this.spot(o, 0, 0).rot + (faena(o).id === 'cavar' ? Math.PI : 0) }
}

// un montón de árido: cono achatado, irregular, con uv en metros
export function monton(r, h, seed = 1) { const g = new THREE.ConeGeometry(r, h, 34, 12), p = g.attributes.position, u = g.attributes.uv; for(let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i) + h / 2, z = p.getZ(i), a = Math.atan2(z, x), d = Math.hypot(x, z), k = 1 + Math.sin(a * 3 + seed) * 0.07 + Math.sin(a * 7 + seed * 2 + y * 9) * 0.035; const top = h * (1 - d / r); p.setXYZ(i, x * k, Math.max(-0.02, top - 0.12 * h * Math.sin(Math.min(1, d / r) * Math.PI) - (d < r * 0.12 ? (r * 0.12 - d) * 0.45 : 0)) - 0.02, z * k); u.setXY(i, x * k, z * k * 1.25) } g.computeVertexNormals(); return g }

