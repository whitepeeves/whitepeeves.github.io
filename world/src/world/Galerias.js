// El trabajo de los mineros: por dónde abren galerías, cómo andan por dentro sin atravesar la roca, y el entibado y los faroles que van dejando.
// No se guarda nada nuevo: con los golpes que lleva la mina (Excavar.js) se vuelve a saber dónde está cada frente, echando a andar por cada galería
// hasta topar con la roca.
import * as THREE from 'three/webgpu'
import { sample } from './wild.js'
import { alMundo, aLaMina } from './bocaminas.js'
import { Excavacion, TOPE } from './Excavar.js'
import { Roca, C as RC, X0 as RX, Y0 as RY, Z0 as RZ } from './roca.js'

const PASO = 0.3, X0 = -16.5, Z0 = -36, NX = 110, NZ = 166, BRIO = 3 // golpes de hueco por minero y hora
const ALTO = [0.45, 1, 1.55], ANCHO = [-0.55, 0, 0.55], ATRAS = 1.0
export const FUERA = [0, 10] // la explanada: por ahí llegan y se van

export class Galerias
{
    constructor({ minas, colliders, vida, panos })
    {
        Object.assign(this, { minas, colliders, vida, panos }); this.fondo = {}; this.dig = null; this.fronts = []; this.group = new THREE.Group(); this.group.userData.live = true; this.posts = []; this.onVeta = null
    }

    // ── dónde se cava
    // hasta dónde está abierta una galería que sale de (x, z) hacia (dx, dz)
    anda(dig, x, z, dx, dz) { let t = 0; while(t < 40 && dig.at(x + dx * t, 1.05, z + dz * t) < -0.02) t += 0.12; return t }
    // si por ahí se puede seguir: dentro de la concesión, con monte encima, y sin tocar la entrada
    firme(m, x, z) { if(Math.abs(x) > 14.4 || z < -34.2 || z > -5.5 || (z > -15 && Math.abs(x) < 3.4)) return false; const w = alMundo(m, x, z); return sample(w.x, w.z) - m.y > 3.7 }
    traza(m, dig, most = 4)
    {
        const cola = [...this.minas.hollow.vetas.map(v => { const dx = Math.sin(v.rot), dz = Math.cos(v.rot); return { x: v.x - dx * 0.9, z: v.z - dz * 0.9, dx, dz, nivel: 0 } }), ...SALAS], frentes = [], galerias = []
        for(let n = 0; n < cola.length && n < 260 && (frentes.length < most || n < 6); n++)
        {
            const g = cola[n], { x, z, dx, dz } = g; if(dig.at(x, 1.05, z) > -0.25) continue; const L = g.L = this.anda(dig, x, z, dx, dz); if(L > 2.2) galerias.push(g)
            const ex = x + dx * (L + 0.9), ez = z + dz * (L + 0.9)
            // ni pegado a otra galería, ni a dos cuadrillas en el mismo sitio
            const libre = this.firme(m, ex, ez) && [-1, 1].every(s => dig.at(ex + dz * s * 1.7, 1.05, ez - dx * s * 1.7) > 0) && dig.at(ex + dx * 0.9, 1.05, ez + dz * 0.9) > 0
            if(libre && frentes.length < most && frentes.every(f => Math.hypot(f.ex - ex, f.ez - ez) > 3.2)) frentes.push({ ...g, ex, ez })
            if(g.nivel < 6) for(let t = 5.2; t < L - 2.2; t += 5.2) for(const s of [-1, 1]) cola.push({ x: x + dx * t, z: z + dz * t, dx: dz * s, dz: -dx * s, nivel: g.nivel + 1 })
        }
        if(frentes.length < most) this.ensancha(m, dig, most, frentes)
        // agotada del todo: siguen sacando mineral de los cantos, sin abrir más
        if(!frentes.length) for(const g of cola) if(g.L > 1 && frentes.length < most && frentes.every(f => Math.hypot(f.x + f.dx * f.L - g.x - g.dx * g.L, f.z + f.dz * f.L - g.z - g.dz * g.L) > 3.2)) frentes.push({ ...g, ex: 0, ez: 0, seco: true })
        return { frentes, galerias }
    }
    // sin galerías que alargar, se ensanchan las que hay, dejando pilares de roca cada pocos metros para que aguante el techo
    ensancha(m, dig, most, frentes)
    {
        const pilar = (x, z) => ((x + 40) % 5.4) < 1.9 && ((z + 40) % 5.4) < 1.9
        for(let z = -8; z > -34; z -= 0.6) for(let x = -14; x < 14.2; x += 0.6)
        {
            if(dig.at(x, 1.05, z) > -0.22) continue
            for(let k = 0; k < 4; k++)
            {
                const dx = VEC[k][0], dz = VEC[k][1]; if(dig.at(x + dx * 1.7, 1.05, z + dz * 1.7) < 0) continue; const L = this.anda(dig, x, z, dx, dz), ex = x + dx * (L + 0.7), ez = z + dz * (L + 0.7)
                if(!this.firme(m, ex, ez) || pilar(ex, ez) || pilar(ex + dz * 0.35, ez - dx * 0.35) || pilar(ex - dz * 0.35, ez + dx * 0.35) || !frentes.every(f => Math.hypot(f.ex - ex, f.ez - ez) > 3.2)) continue
                frentes.push({ x, z, dx, dz, nivel: 9, L, ex, ez }); if(frentes.length >= most) return
            }
        }
    }
    // un golpe de los que abren hueco: a lo que más sobresale, mirando desde el arranque de la galería, para que quede ancha por entero y se pueda andar
    golpe(m, dig, f, later)
    {
        if(dig.digs.length >= TOPE || f.seco) return null; let best = null; const from = 0
        for(const h of ALTO) for(const s of ANCHO) { const x = f.x + f.dz * s, z = f.z - f.dx * s; let t = from; while(t < f.L + 1.6 && dig.at(x + f.dx * t, h, z + f.dz * t) < 0) t += 0.08; const c = t + Math.random() * 0.06; if(!best || c < best.c) best = { c, x: x + f.dx * (t + 0.12), y: h, z: z + f.dz * (t + 0.12) } }
        dig.bite(best.x, best.y, best.z, 1, later); f.L = this.anda(dig, f.x, f.z, f.dx, f.dz); return best
    }
    // n golpes de una vez, en la mina que sea, se tenga delante o no
    cava(m, n)
    {
        const cerca = this.minas.active === m; if(cerca && !m.dig.lista) return; const dig = cerca ? m.dig : this.sombra(m), antes = dig.digs.length
        let { frentes } = this.traza(m, dig), k = 0; for(let i = 0; i < n && frentes.length; i++) { const f = frentes[k++ % frentes.length]; if(!this.golpe(m, dig, f, true)) break; if(i % 6 === 5) frentes = this.traza(m, dig).frentes }
        if(dig.digs.length > antes) this.anota(m, dig); if(cerca) this.mira(m)
    }
    // la de las minas que no se tienen delante se guarda, para no rehacerla cada vez
    sombra(m) { const S = this.sombras ??= new Map(), t = this.vida.minas[m.id] ?? '', old = S.get(m.id); if(old && old.digs.length === t.length / 4) return old; const r = new Roca({ base: this.minas.hollow, id: m.id, digs: Excavacion.unpack(t) }); r.bite = function(x, y, z, size) { this.carve(Math.round((x - RX) / RC), Math.round((y - RY) / RC) + size * 64, Math.round((z - RZ) / RC)) }; S.set(m.id, r); return r }
    anota(m, dig) { this.vida.minas[m.id] = Excavacion.pack(dig.digs); this.vida.dug = true; this.monton(m, dig.digs.length) }
    // el reloj de la partida: lo que han dado de sí los mineros en ese rato
    turno(m, horas, gente)
    {
        const q = this.fondo[m.id] = Math.min(900, (this.fondo[m.id] ?? 0) + horas * gente * BRIO); if(!this.minas.ready) return
        // los que se ven pican ellos; lo atrasado, de golpe
        const tope = this.minas.active === m ? 30 : 60; if(q > tope) { const n = Math.floor(q - (this.minas.active === m ? 6 : 0)); this.fondo[m.id] -= n; this.cava(m, n) }
    }
    // lo sacado va a la escombrera, que crece
    monton(m, n) { const h = m.heap; if(!h) return; const k = 1 + 0.4 * Math.min(1, n / 2500), c = m.heapAt; h.scale.set(k, 1 + (k - 1) * 1.6, k); h.position.set(c.x * (1 - k), 0, c.z * (1 - k)) }

    // ── la mina que se tiene cerca
    mira(m)
    {
        if(!m?.dig?.lista) { this.dig = null; this.fronts = []; return } const nueva = this.dig !== m.dig; this.dig = m.dig; this.mina = m; const { frentes, galerias } = this.traza(m, m.dig); this.fronts = frentes; if(nueva) this.mirado = null; if(nueva) { this.malla(m); this.campos = new Map(); this.sello = '' } this.version = (this.version ?? 0) + 1
        this.alcanza(m)
        const sello = galerias.map(g => `${g.x.toFixed(1)},${g.z.toFixed(1)}:${Math.floor((g.L - 1.4) / 2.6)}`).join('|'); if(sello !== this.sello) { this.sello = sello; this.entiba(m, galerias) }
    }
    // cuadros de madera y faroles por las galerías nuevas
    // de los frentes, solo valen los que tienen paso desde la calle; si faltan, se pica en las paredes a las que sí se llega
    alcanza(m)
    {
        const D = this.campo(...FUERA), dig = this.dig; if(!D) return; const llega = (f) => { const t = Math.max(0, f.L - ATRAS); return [-0.42, 0, 0.42].every(e => { const c = this.celda(f.x + f.dx * t + f.dz * e, f.z + f.dz * t - f.dx * e); return c && D[c[0] * NZ + c[1]] !== 65535 }) }, F = this.fronts.filter(llega); if(F.length < 4)
        {
            const sirve = (f) => Math.abs(this.anda(dig, f.x, f.z, f.dx, f.dz) - f.L) < 1.5 && llega(f); let l = (this.paredes ??= []).filter(f => this.mirado === dig && sirve(f)); if(l.length + F.length < 4)
            {
                l = []; for(let k = 6; k < -4 / PASO - Z0 / PASO; k += 3) for(let i = 3; i < NX - 3; i += 3) { if(l.length + F.length >= 4) break; if(D[i * NZ + k] === 65535) continue; const x = X0 + i * PASO, z = Z0 + k * PASO; for(let v = 0; v < 4; v++) { const [dx, dz] = VEC[v], L = this.anda(dig, x, z, dx, dz); if(L < 0.7 || L > 1.7 || Math.abs(x + dx * L) < 2.6 && z > -15) continue; if(!llega({ x, z, dx, dz, L }) || [...F, ...l].some(f => Math.hypot(f.x + f.dx * f.L - x - dx * L, f.z + f.dz * f.L - z - dz * L) < 3.4)) continue; l.push({ x, z, dx, dz, nivel: 9, L, ex: 0, ez: 0, seco: true }); break } }
            } this.paredes = l; this.mirado = dig; F.push(...l.slice(0, 4 - F.length))
        } if(F.length) this.fronts = F
    }
    entiba(m, galerias)
    {
        const cuadros = [], luces = [], dig = m.dig, roca = (x, z, y = 1.05) => dig.at(x, y, z) > -0.12
        for(const g of galerias) for(let t = 1.5, n = 0; t < g.L - 1.4; t += 2.6, n++)
        {
            const x = g.x + g.dx * t, z = g.z + g.dz * t; if(!this.firme(m, x, z) || !roca(x + g.dz * 1.38, z - g.dx * 1.38) || !roca(x - g.dz * 1.38, z + g.dx * 1.38) || cuadros.some(c => Math.hypot(c.x - x, c.z - z) < 1.7)) continue
            cuadros.push({ x, z, g }); if(n % 2 === 0 && luces.length < 20) { const s = n % 4 ? 1 : -1; luces.push({ x: x + g.dz * 0.72 * s + g.dx * 0.45, z: z - g.dx * 0.72 * s + g.dz * 0.45 }) }
        }
        this.group.clear(); this.mesh?.dispose(); const C = this.colliders; C.remove(this.posts)
        this.posts = cuadros.flatMap(c => [-1, 1].map(s => ({ ...alMundo(m, c.x + c.g.dz * 0.86 * s, c.z - c.g.dx * 0.86 * s), r: 0.1, top: m.y + 2.1, minero: true }))); C.circles.push(...this.posts)
        if(cuadros.length)
        {
            const wood = this.madera ??= this.panos.get({ name: 'drift' }, '·', this.minas.inner), geo = this.tronco ??= (() => { const g = new THREE.CylinderGeometry(0.075, 0.09, 1, 9, 3), p = g.attributes.position; for(let i = 0; i < p.count; i++) { const k = 1 + Math.sin(p.getY(i) * 9 + p.getX(i) * 40) * 0.07; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } g.computeVertexNormals(); const u = g.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 0.5, u.getY(i) * 1.6); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.8), 3)); return g })()
            const M = this.mesh = new THREE.InstancedMesh(geo, wood, cuadros.length * 3), O = new THREE.Object3D(); M.frustumCulled = false; M.userData.live = true; let n = 0; const put = (x, y, z, yaw, roll, l) => { O.position.set(x, y, z); O.rotation.set(0, yaw, roll, 'YXZ'); O.scale.set(1, l, 1); O.updateMatrix(); M.setMatrixAt(n++, O.matrix) }
            cuadros.forEach((c, i) => { const yaw = Math.atan2(c.g.dx, c.g.dz); for(const s of [-1, 1]) put(c.x + c.g.dz * 0.86 * s, 0.99, c.z - c.g.dx * 0.86 * s, yaw + i, 0.03 * s, 2.02); put(c.x, 2.06, c.z, yaw, Math.PI / 2 + Math.sin(i * 7) * 0.02, 2.15) }); this.group.add(M)
        }
        if(this.minas.lantern) for(const l of luces) { const q = this.minas.lantern(this.minas.inner); q.position.set(l.x, 0.365, l.z); this.group.add(q) }
        m.crew = luces.map(l => ({ ...alMundo(m, l.x, l.z), y: m.y + 0.45 })); this.minas.inside.add(this.group)
    }

    // ── andar: una rejilla de por dónde se cabe, y desde cada destino, cuántos pasos hay a todas partes
    malla(m)
    {
        const S = this.solido = new Uint8Array(NX * NZ), C = this.colliders, near = (o) => !o.off && !o.soft && !o.minero && Math.hypot(o.x - m.x, o.z - m.z) < 52 && (o.base ?? -99) < m.y + 1.8, R = 0.27
        const marca = (x, z, r, test) => { const [u, v] = aLaMina(m, x, z); for(let i = Math.max(0, Math.floor((u - r - X0) / PASO)); i <= Math.min(NX - 1, (u + r - X0) / PASO); i++) for(let k = Math.max(0, Math.floor((v - r - Z0) / PASO)); k <= Math.min(NZ - 1, (v + r - Z0) / PASO); k++) { const w = alMundo(m, X0 + i * PASO, Z0 + k * PASO); if(test(w.x, w.z)) S[i * NZ + k] = 1 } }
        for(const c of C.circles) if(near(c)) marca(c.x, c.z, c.r + R, (x, z) => Math.hypot(x - c.x, z - c.z) < c.r + R)
        for(const b of C.boxes) if(near(b)) marca(b.x, b.z, Math.hypot(b.hw, b.hd) + R, (x, z) => { const s = Math.sin(b.rot ?? 0), c = Math.cos(b.rot ?? 0), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.hw + R && Math.abs(dx * s + dz * c) < b.hd + R })
        for(let i = 0; i < NX; i++) for(let k = Math.floor(-Z0 / PASO); k < NZ; k++) { const x = X0 + i * PASO, z = Z0 + k * PASO, w = alMundo(m, x, z); if(z > 1 ? Math.abs(sample(w.x, w.z) - m.y) > 0.7 : Math.abs(x) > 0.95) S[i * NZ + k] = 1 }
    }
    cabe(i, k)
    {
        if(i < 0 || k < 0 || i >= NX || k >= NZ || this.solido[i * NZ + k]) return false; const x = X0 + i * PASO, z = Z0 + k * PASO; if(z > -0.3) return true; if(z > -2.2) return Math.abs(x) < 0.95
        return this.dig.at(x, 0.5, z) < -0.12 && this.dig.at(x, 1.1, z) < -0.16 && this.dig.at(x, 1.6, z) < -0.04
    }
    celda(x, z)
    {
        const i = Math.round((x - X0) / PASO), k = Math.round((z - Z0) / PASO); if(this.cabe(i, k)) return [i, k]
        let best = null, m = 1e9; for(let a = -6; a <= 6; a++) for(let b = -6; b <= 6; b++) if(a * a + b * b < m && this.cabe(i + a, k + b)) { m = a * a + b * b; best = [i + a, k + b] } return best
    }
    campo(x, z)
    {
        const c = this.celda(x, z); if(!c) return null; const key = c[0] * NZ + c[1], old = this.campos.get(key); if(old && (old.v === this.version || performance.now() - old.t < 4000)) return old.D
        const D = new Uint16Array(NX * NZ).fill(65535), Q = new Int32Array(NX * NZ); let a = 0, b = 0; D[key] = 0; Q[b++] = key; const free = new Int8Array(NX * NZ).fill(-1), ok = (i, k) => { if(i < 0 || k < 0 || i >= NX || k >= NZ) return false; const q = i * NZ + k; return (free[q] < 0 ? free[q] = this.cabe(i, k) ? 1 : 0 : free[q]) === 1 }
        while(a < b) { const q = Q[a++], i = Math.floor(q / NZ), k = q % NZ; for(const [u, w] of VEC) { const p = (i + u) * NZ + k + w; if(!ok(i + u, k + w) || D[p] !== 65535 || (u && w && (!ok(i + u, k) || !ok(i, k + w)))) continue; D[p] = D[q] + 1; Q[b++] = p } }
        if(this.campos.size > 24) this.campos.delete(this.campos.keys().next().value); this.campos.set(key, { D, v: this.version, t: performance.now() }); return D
    }
    // el siguiente punto al que ir para llegar a `goal` (en metros del mundo) sin tocar una pared; el propio destino si ya se ve; null si no hay paso
    hacia(p, goal)
    {
        const m = this.mina, [x, z] = aLaMina(m, p.x, p.z), [gx, gz] = aLaMina(m, goal.x, goal.z), D = this.campo(gx, gz), c = this.celda(x, z); if(!D || !c || D[c[0] * NZ + c[1]] === 65535) return null
        let [i, k] = c, best = c; if(D[i * NZ + k] <= 1) return goal
        for(let n = 0; n < 12 && D[i * NZ + k] > 0; n++) { let d = D[i * NZ + k], q = null; for(const [u, w] of VEC) { const a = i + u, b = k + w; if(a < 0 || b < 0 || a >= NX || b >= NZ || (u && w && (D[a * NZ + k] === 65535 || D[i * NZ + b] === 65535))) continue; const e = D[a * NZ + b]; if(e < d) { d = e; q = [a, b] } } if(!q) break; [i, k] = q; if(!this.recto(x, z, X0 + i * PASO, Z0 + k * PASO)) break; best = q; if(D[i * NZ + k] === 0) return goal }
        if(best === c) best = [i, k]; return alMundo(m, X0 + best[0] * PASO, Z0 + best[1] * PASO)
    }
    recto(x, z, a, b) { const l = Math.hypot(a - x, b - z), n = Math.ceil(l / 0.15); for(let q = 1; q <= n; q++) if(!this.cabe(Math.round((x + (a - x) * q / n - X0) / PASO), Math.round((z + (b - z) * q / n - Z0) / PASO))) return false; return true }

    // ── qué hace cada minero: de cada cuatro, tres pican (de dos en dos por frente) y uno acarrea lo que cae
    tarea(p, i, total)
    {
        const m = this.mina, F = this.fronts; if(!F.length) return null; const acarrea = total > 2 && i % 4 === 3, w = i - Math.floor(i / 4) * (total > 2 ? 1 : 0), f = F[Math.floor((acarrea ? i / 4 : w / 2)) % F.length], en = (t, s) => alMundo(m, f.x + f.dx * t + f.dz * s, f.z + f.dz * t - f.dx * s), rot = Math.atan2(f.dx, f.dz) + m.rot
        if(acarrea) { if(p.cargado) { const q = alMundo(m, 1.15, 6.2 + Math.floor(i / 4) * 0.95); return { ...q, rot: m.rot - Math.PI / 2, clip: 'coger', tool: null, lleva: true } } return { ...en(Math.max(0, f.L - 2.3), 0), rot, clip: 'coger', tool: null } }
        const fila = Math.floor(w / 2 / F.length); const pareja = total > 1 && F.length * 2 > 0 ? (w % 2 ? 0.42 : -0.42) : 0; return { ...en(Math.max(0, f.L - ATRAS - fila * 1.1), pareja), rot, clip: 'cortar', tool: 'pico', f, lado: pareja }
    }
    // golpe de uno que se ve: saltan lascas, y cuando toca, cede la roca
    pica(goal)
    {
        const m = this.mina, f = goal.f, dig = m.dig; if(!dig) return; const y = 0.7 + Math.random() * 0.8, x = f.x + f.dz * goal.lado, z = f.z - f.dx * goal.lado; let t = Math.max(0, f.L - 1); while(t < f.L + 1.4 && dig.at(x + f.dx * t, y, z + f.dz * t) < 0) t += 0.08
        const lx = x + f.dx * t, lz = z + f.dz * t, w = alMundo(m, lx, lz); this.minas.burst(w.x, m.y + y, w.z, goal.rot, dig.vein(lx, y, lz))
        if((this.fondo[m.id] ?? 0) >= 1) { this.fondo[m.id]--; if(this.golpe(m, dig, f, false)) { this.anota(m, dig); this.mira(m) } }
    }
}
// cuando las vetas no dan más, se abre desde las salas a los ocho rumbos
const SALAS = [[4.5, -17], [-3, -20.8], [1.5, -20.5], [7.8, -16]].flatMap(([x, z], i) => Array.from({ length: 8 }, (_, k) => { const a = k * Math.PI / 4 + i * 0.3; return { x, z, dx: Math.sin(a), dz: Math.cos(a), nivel: 1 } }))
const VEC = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
