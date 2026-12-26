// Tender vía de verdad. En el trozo en obras cada pieza va suelta: la explanada se remueve, el balasto llega en carretillas y se extiende, las
// traviesas caen del carro a la orilla y entre dos las llevan a su sitio, el carril lo acerca una cuadrilla desde las mesillas y lo asienta, y
// las escarpias entran golpe a golpe. Lo que lleva hecho la obra lo dice Ferrocarril.js (front); aquí se hace, con quien haya, hasta alcanzarlo.
// Las medidas «u» son metros de obra desde donde empezó el tramo. Donde ya está todo puesto, la vía es la misma que la definitiva.
import * as THREE from 'three/webgpu'
import { texture, uv, attribute, float, smoothstep, positionLocal, vec3, mix, sin } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { Mason, stuff } from './mason.js'
import { suelto } from './firme.js'
import { GAUGE } from './Via.js'
import { eje, aparta, ESTACIONES, LADO } from './gran.js'
import { creciente } from './piezas.js'
import { sample } from './wild.js'
import { Via as Recorrido } from './gente/Via.js'
import { Carreta } from './gente/Carreta.js'

const PI = Math.PI, HOMBRES = 32, VIVO = 130, LADO_T = 2.32 // cuánto se apartan las traviesas repartidas
const TIERRA = 15                                          // la explanación va por delante del balasto
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (t) => t * t * (3 - 2 * t), giro = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
const M = new THREE.Matrix4(), W4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), UNO = new THREE.Vector3(1, 1, 1), NADA = new THREE.Matrix4().makeScale(0, 0, 0)

export class Tendido
{
    constructor(ferro) { this.f = ferro; this.obras = new Map(); this.pisado = []; this.sello = 0 }
    get via() { return this.f.via }

    // punto a u metros de obra y `lat` metros a la derecha del eje de la traza; rot, hacia donde avanza la obra
    pos(t, u, lat, out = {}) { const p = eje(this.f.along(t.i, u)), k = this.f.state(t.i)[3] ? 1 : -1; out.x = p.x - p.tz * lat; out.z = p.z + p.tx * lat; out.rot = Math.atan2(p.tx * k, p.tz * k); return out }
    eje(t, u, lado) { return lado ? lado * aparta(this.f.along(t.i, u)) : 0 }
    obra(t)
    {
        let w = this.obras.get(t.i); if(w) return w; const f = this.f.front(t.i)
        w = { t, bed: f.bed, tierra: f.bed + TIERRA, frente: uniform(f.bed), tierraF: uniform(f.bed + TIERRA), ties: [], rails: [], irons: [], tops: [], units: new Set(), jobs: [], men: [], tick: 0, group: new THREE.Group(), carga: 10, uT: Math.max(2, f.rail - 4), ida: 1, montones: [] }
        this.f.group.add(w.group); this.obras.set(t.i, w); return w
    }
    // lecho de balasto y tierra removida de una obra: se descubren hasta donde llega el frente, con el borde deshecho
    lecho(w)
    {
        if(w.mat) return w.mat; const b = this.via.mat.bed, m = w.mat = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 }), u = attribute('along', 'float'), rock = texture(this.via.luz.map('st_ballast', 'a'), uv()).g, x = attribute('across', 'float'), d = w.frente.sub(u)
        const piedra = texture(this.via.luz.map('st_ballast', 'a', true), uv()), fina = texture(this.via.luz.map('st_ballast', 'a', true), uv().mul(2.3).add(0.37)); m.colorNode = piedra.rgb.mul(0.86).add(fina.rgb.mul(0.14)).mul(1.12); m.normalMap = b.normalMap; m.normalScale.copy(b.normalScale); m.roughnessNode = float(0.97); const ola = texture(this.ruido, positionLocal.xz.mul(0.13)).r.sub(0.5).mul(2.4).add(sin(x.mul(4.1)).mul(0.12))
        m.opacityNode = b.opacityNode.mul(d.add(rock.sub(0.4).mul(1.7)).add(ola).greaterThan(0).select(1, 0)); m.positionNode = vec3(positionLocal.x, mix(float(-0.05), positionLocal.y, smoothstep(-0.6, 2.4, d.add(ola))), positionLocal.z); return m
    }
    barro(w)
    {
        if(w.suelo) return w.suelo; const m = w.suelo = suelto('soil', { scale: 0.5, tint: '#c2ad90' }).clone(), u = attribute('along', 'float'), n = texture(this.ruido, uv().mul(0.21)).r, d = w.tierraF.sub(u).add(n.sub(0.5).mul(5)), lat = attribute('across', 'float').abs()
        m.colorNode = suelto('soil', { scale: 0.5, tint: '#c2ad90' }).colorNode; m.roughnessNode = float(0.97); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; m.opacityNode = smoothstep(0, 2.5, d).mul(smoothstep(3.6, 2.2, lat.add(n.sub(0.5).mul(1.6)))).mul(0.85); return m
    }

    // ── una unidad de vía que se acaba de poner suelta (Ferrocarril.look): se apunta cada pieza y se deja como esté la obra
    mete(t, unit, laid, from)
    {
        const w = this.obra(t), f = this.f.front(t.i), lado = unit.lado; w.units.add(unit); unit.w = w
        for(const it of laid.items) { const u = from + it.s, o = { u, it, lado, st: 0, unit }; ({ tie: w.ties, iron: w.irons, plate: w.irons, rock: w.tops, grass: w.tops })[it.kind].push(o) }
        for(const r of laid.rails) w.rails.push({ u: from + r.s1, u0: from + r.s0, r, lado, st: 0, unit }); for(const l of ['ties', 'rails', 'irons', 'tops']) w[l].sort((a, b) => a.u - b.u)
        laid.bed.material = this.lecho(w); laid.bed.receiveShadow = true
        // la tierra de debajo, un poco más ancha
        const c = this.eje(t, from + laid.len / 2, lado); if(lado !== -1 || Math.abs(c) > 1.2) { const e = this.cinta(t, from, laid.len, lado); e.material = this.barro(w); laid.extra = e; this.f.group.add(e) }
        this.pon(w, f, unit)
    }
    cinta(t, from, len, lado)
    {
        const n = Math.max(2, Math.round(len / 1.5)), pos = [], at = [], al = [], ac = [], ix = [], A = [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]
        for(let i = 0; i <= n; i++) for(const a of A) { const u = from + len * i / n, q = this.pos(t, u, this.eje(t, u, lado) + a); pos.push(q.x, sample(q.x, q.z) + 0.012, q.z); at.push(q.x, q.z); al.push(u); ac.push(a) }
        const m = A.length; for(let i = 0; i < n; i++) for(let k = 0; k < m - 1; k++) { const a = i * m + k, b = a + m; ix.push(a, a + 1, b, b, a + 1, b + 1) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('along', new THREE.Float32BufferAttribute(al, 1)); g.setAttribute('across', new THREE.Float32BufferAttribute(ac, 1)); g.setIndex(ix); g.computeVertexNormals()
        if(g.attributes.normal.getY(m * 2 + 3) < 0) { g.index.array.reverse(); g.computeVertexNormals() } const e = new THREE.Mesh(g); e.receiveShadow = true; e.renderOrder = 1; e.userData.managed = true; return e
    }
    saca(unit)
    {
        const w = unit.w; if(!w) return; unit.w = null; w.units.delete(unit); for(const l of ['ties', 'rails', 'irons', 'tops']) w[l] = w[l].filter(o => o.unit !== unit); for(const j of [...w.jobs]) if(j.de?.unit === unit) this.fuera(w, j)
        const e = unit.laid?.extra; if(e) { e.removeFromParent(); e.geometry.dispose() }
    }
    cierra(k)
    {
        // el tramo se ha acabado: todo a su sitio
        const w = this.obras.get(k); if(!w) return; for(const o of [...w.ties, ...w.irons, ...w.tops]) this.fija(o); for(const r of w.rails) this.asienta(r); w.frente.value = w.tierraF.value = 1e5; w.group.removeFromParent(); for(const e of w.estaciones ?? []) for(const g of e.grupos) g.removeFromParent(); for(const p of w.men) p.placed = false; this.obras.delete(k); this.guarda(w); this.pisa()
    }
    guarda(w) { if(this.carro?.w === w) { this.carro.c.via = null; this.carro.c.group.visible = false; this.carro.c.horse.hidden = true; this.carro.c.box.off = true; this.carro.w = null } }

    // ── piezas
    pinta(o, m4) { for(const [mesh, i, base] of o.it.refs) { mesh.setMatrixAt(i, m4 ? M.multiplyMatrices(m4, base) : NADA); mesh.instanceMatrix.needsUpdate = true } }
    fija(o) { o.st = 3; this.pinta(o, o.it.w) }
    asienta(r) { r.st = 3; const m = r.r.mesh; m.visible = true; m.position.set(0, 0, 0); m.rotation.y = 0 }
    // dónde espera una traviesa repartida: a la orilla, tirada de cualquier manera
    orilla(w, o)
    {
        if(o.orilla) return o.orilla; o.it.w.decompose(V, Q, UNO); const c = V.clone(), yaw = E.setFromQuaternion(Q).y, L = this.pos(w.t, o.u, 0), s = o.lado || 1, n = this.pos(w.t, o.u, s), lx = n.x - L.x, lz = n.z - L.z, k = LADO_T + R(-0.12, 0.2)
        return o.orilla = { x: c.x + lx * k, y: 0.05, z: c.z + lz * k, yaw: yaw + R(-0.2, 0.2), roll: 0.035, fin: { x: c.x, y: c.y, z: c.z, yaw }, lx, lz }
    }
    pose(x, y, z, yaw, tilt = 0) { return W4.compose(V.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, 0)), UNO.set(1, 1, 1)) }
    // de golpe, hasta donde diga la obra (al llegar de lejos, al dormir)
    pon(w, f, only = null)
    {
        const mine = (o) => !only || o.unit === only; for(const o of w.ties) if(mine(o)) { if(o.u < f.tie) this.fija(o); else if(o.u < Math.min(f.tie + 7, f.bed - 4)) { o.st = 1; const q = this.orilla(w, o); this.pinta(o, this.pose(q.x, q.y, q.z, q.yaw, q.roll)) } else { o.st = 0; this.pinta(o, null) } }
        for(const r of w.rails) if(mine(r)) { if(r.u <= f.rail + 1) this.asienta(r); else { r.st = 0; r.r.mesh.visible = false } }
        for(const o of w.irons) if(mine(o)) { if(o.u < f.rail - 3) this.fija(o); else { o.st = 0; this.pinta(o, null) } } for(const o of w.tops) if(mine(o)) { if(o.u < f.rail - 10) this.fija(o); else { o.st = 0; this.pinta(o, null) } }
        if(!only) { w.jobs.length = 0; for(const p of w.men) p.job = null; w.bed = f.bed; w.tierra = f.bed + TIERRA; w.uT = Math.max(2, f.rail - 4); w.ida = 1 } w.frente.value = w.bed; w.tierraF.value = w.tierra
    }

    // ── cada fotograma
    update(dt, eye, seen, hour, abierto)
    {
        const F = this.f; for(const [k, w] of this.obras) if(!F.state(k) || F.isOpen(k)) this.cierra(k); else void w
        for(const t of F.works)
        {
            const w = this.obra(t), f = F.front(t.i); this.estacion(w, dt, eye, seen, abierto); const p0 = this.pos(t, f.tie, 0), d = Math.hypot(p0.x - eye.x, p0.z - eye.z), near = d < VIVO
            // atrasado de más (se ha dormido, se viene de lejos): se pone al día de una vez
            const falta = f.tie - (w.ties.find(o => o.st < 2)?.u ?? f.tie); if(!near || falta > 48 || Math.abs(f.bed - w.bed) > 30) { w.vivo = false; if((w.tick -= dt) < 0) { w.tick = 0.8; this.pon(w, f) } w.group.visible = d < 340; this.escena(w, f, d, dt); if(!near) { for(const p of w.men) p.placed = false; this.guarda(w); continue } }
            w.group.visible = true; const v = Math.max(0.25, (f.bed - w.bed) * 0.8); w.bed = Math.min(Math.max(f.bed, w.bed), w.bed + v * dt); w.tierra = Math.max(w.tierra, w.bed + TIERRA - 1); w.frente.value = w.bed; w.tierraF.value = w.tierra
            this.escena(w, f, d, dt); this.cuadrilla(w, f, dt, eye, seen, hour, abierto)
        }
        if((this.pasa = (this.pasa ?? 0) - dt) < 0) { this.pasa = 1; this.pisa(eye) }
    }
    // hierba pisada y nieve apartada por donde va la obra
    pisa(eye)
    {
        const out = []; if(eye) for(const w of this.obras.values()) { const a = Math.floor((w.bed - 44) / 3), b = Math.floor((w.bed + TIERRA - 3) / 3), q = this.pos(w.t, w.bed, 0); if(Math.hypot(q.x - eye.x, q.z - eye.z) > 200) continue; for(let i = Math.max(0, a); i <= b; i++) { const p = this.pos(w.t, i * 3, 0); out.push({ x: p.x, z: p.z, R: 2.2 + aparta(this.f.along(w.t.i, i * 3)), k: 0.9 }) } }
        if(out.length !== this.pisado.length || out[0]?.x !== this.pisado[0]?.x) { this.pisado = out; this.sello++ }
    }

    // ── lo que hay por el tajo: mesillas con carril, carro de traviesas, montones de balasto, carretillas
    modelos()
    {
        if(this.piezas) return this.piezas; const out = this.piezas = {}, wood = stuff('drift'), iron = stuff('iron'), tie = stuff('beam'), hecho = (fn, seed) => { const g = new THREE.Group(), k = new Mason(seed); fn(k); k.build(g, { distance: 0 }); g.traverse(o => { o.userData.managed = true }); return g }
        // mesilla: un bastidor bajo con cuatro ruedas. Dos llevan los carriles, uno en cada punta
        out.mesilla = hecho(k => { for(const x of [-0.78, 0.78]) k.box(tie, 0.16, 0.18, 1.9, x, 0.98, 0, { shade: 0.8 }); for(const z of [-0.85, 0, 0.85]) k.box(tie, 1.9, 0.16, 0.18, 0, 1.0, z, { shade: 0.75 }); for(let i = 0; i < 7; i++) k.box(wood, 1.8, 0.05, 0.25, 0, 1.1, -0.81 + i * 0.27, { shade: k.R(0.7, 1), bevel: 0.006 }); for(const z of [-0.55, 0.55]) { k.log(iron, [-1.02, 0.68, z], [1.02, 0.68, z], 0.045, { taper: 1 }); for(const x of [-0.86, 0.86]) { k.log(iron, [x - 0.05, 0.68, z], [x + 0.05, 0.68, z], 0.36, { sides: 20, taper: 1 }); k.log(iron, [x - Math.sign(x) * 0.05, 0.68, z], [x - Math.sign(x) * 0.08, 0.68, z], 0.4, { sides: 20, taper: 1 }); k.box(iron, 0.09, 0.22, 0.24, x * 1.15, 0.78, z) } } for(const z of [-0.7, 0.7]) k.box(iron, 0.05, 0.36, 0.05, -0.74, 1.28, z), k.box(iron, 0.05, 0.36, 0.05, 0.74, 1.28, z) }, 611)
        // carretilla (cargada y vacía) y montón de balasto recién volcado
        const barrow = (k) => { for(const x of [-0.24, 0.24]) k.log(wood, [x * 0.8, 0.34, 0.62], [x * 1.25, 0.62, -0.95], 0.026, { sides: 8 }); k.box(wood, 0.56, 0.025, 0.72, 0, 0.42, 0, { rx: 0.08 }); for(const [x, z, w, d, rx, rz] of [[0, 0.37, 0.58, 0.025, 0.35, 0], [0, -0.36, 0.52, 0.025, -0.15, 0], [-0.3, 0, 0.025, 0.74, 0, 0.3], [0.3, 0, 0.025, 0.74, 0, -0.3]]) k.box(wood, w, 0.24, d, x, 0.54, z, { rx, rz }); k.put(wood, new THREE.TorusGeometry(0.2, 0.028, 8, 22), 0, 0.23, 0.68, { ry: PI / 2 }); k.put(iron, new THREE.TorusGeometry(0.228, 0.01, 6, 24), 0, 0.23, 0.68, { ry: PI / 2 }); for(let i = 0; i < 4; i++) k.box(wood, 0.02, 0.38, 0.035, 0, 0.23, 0.68, { rx: i * PI / 4 }); for(const x of [-0.25, 0.25]) k.log(wood, [x, 0.42, -0.34], [x * 1.1, 0.03, -0.42], 0.02, { sides: 7 }) }
        out.carretilla = hecho(barrow, 612); out.grava = hecho(k => { for(let i = 0; i < 90; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()), s = k.R(0.05, 0.1); k.stone(stuff('rock'), s * 1.2, s, s, Math.cos(a) * d * 0.25, 0.52 + (1 - d) * 0.17, Math.sin(a) * d * 0.31, { shade: k.R(0.5, 0.8), tint: [0.82, 0.8, 0.8] }) } }, 613)
        out.volcado = hecho(k => { for(let i = 0; i < 170; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()), s = k.R(0.05, 0.1); k.stone(stuff('rock'), s * 1.2, s, s, Math.cos(a) * d * 0.55, 0.24 * (1 - d) * k.R(0.7, 1) + 0.01, Math.sin(a) * d * 0.5, { shade: k.R(0.5, 0.8), tint: [0.82, 0.8, 0.8] }) } }, 614)
        // traviesas en el carro, por capas
        out.capa = hecho(k => { for(let i = 0; i < 5; i++) k.box(tie, 0.24, 0.14, 2.6 + k.R(-0.04, 0.04), -0.54 + i * 0.27 + k.R(-0.01, 0.01), 0, k.R(-0.05, 0.05), { ry: k.R(-0.02, 0.02), shade: k.R(0.6, 0.9), bevel: 0.012 }) }, 615)
        const g = this.via.rails((s) => ({ x: 0, z: s - 6, tx: 0, tz: 1 }), 0, 11.9); g.geometry.translate(GAUGE / 2, 0, 0); { const p = g.geometry.attributes.position, ix = g.geometry.index, keep = []; for(let i = 0; i < ix.count; i += 3) if(p.getX(ix.getX(i)) < GAUGE / 2 + 0.01 - 0) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); g.geometry.setIndex(keep); g.geometry.translate(0, -0.152, 0) } out.carril = g; return out
    }
    escena(w, f, d, dt)
    {
        const P = this.modelos(), t = w.t; if(!w.mesas) { w.mesas = [P.mesilla.clone(), P.mesilla.clone()]; w.pila = Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(P.carril.geometry, this.via.mat.rail); m.userData.managed = true; m.castShadow = true; m.position.set((i % 5 - 2) * 0.17, 1.13 + Math.floor(i / 5) * 0.17, 0); return m }); w.haz = new THREE.Group(); w.haz.add(...w.pila); w.group.add(...w.mesas, w.haz) }
        // las mesillas van y vienen por la vía hecha: al vaciarse bajan a cargar y vuelven
        const listo = (w.rails.findLast?.(r => r.st === 3)?.u ?? f.rail) - 7.6, want = w.ida < 0 ? Math.max(1, listo - 46) : Math.max(1, listo), v = w.ida < 0 || want - w.uT > 9 ? 2.4 : 0.9; if(w.jobs.every(j => j.tipo !== 'carril')) w.uT += clamp(want - w.uT, -v * dt, v * dt)
        if(w.ida > 0 && w.carga <= 0) w.ida = -1; if(w.ida < 0 && Math.abs(w.uT - want) < 0.3) { w.carga = 10; w.ida = 1 }
        const ver = listo > 0 && d < 220, lado = w.rails.find(r => r.st === 0)?.lado ?? 0; for(const [i, q] of [-3.6, 3.6].entries()) { const u = Math.max(0.5, w.uT + q), p = this.pos(t, u, this.eje(t, u, lado)); w.mesas[i].visible = ver; w.mesas[i].position.set(p.x, 0, p.z); w.mesas[i].rotation.y = p.rot } { const p = this.pos(t, w.uT, this.eje(t, w.uT, lado)); w.haz.visible = ver; w.haz.position.set(p.x, 0, p.z); w.haz.rotation.y = p.rot; w.pila.forEach((m, i) => { m.visible = i < w.carga }) }
        // montones de balasto a un lado, cada 40 m: crecen antes de que llegue la obra y se gastan al pasar
        if(!w.pilas) { const src = this.f.heap().userData.rock; w.pilas = [0, 1, 2].map(() => { const q = src.clone(); w.group.add(q); return q }) } const k0 = Math.floor((w.bed - 8) / 40); w.pilas.forEach((q, i) => { const u = (k0 + i) * 40 + 20, s = clamp((u + 24 - w.bed) / 34, 0, 1) * clamp((w.bed + 46 - u) / 12, 0, 1), p = this.pos(t, u, -(aparta(this.f.along(t.i, u)) + 4.1)), y = sample(p.x, p.z); q.visible = s > 0.06 && y > -0.2 && y < 1.2 && u > 0; q.position.set(p.x, y, p.z); q.scale.set(0.45 + s * 0.65, s * 1.15, 0.45 + s * 0.65); if(i < 2 && u > w.bed - 14 && u < w.bed + 26) w.deposito = { u, lat: -(aparta(this.f.along(t.i, u)) + 2.9), ok: q.visible } })
        // los montoncitos volcados se deshacen según se extienden
        for(const m of w.montones) { const s = clamp((m.u - w.bed + 1.4) / 1.8, 0, 1) * m.k; m.k = Math.min(1, m.k + dt * 2.5); m.g.scale.set(0.7 + s * 0.3, Math.max(0.01, s), 0.7 + s * 0.3); m.g.visible = s > 0.02 } while(w.montones[0] && w.montones[0].u < w.bed - 2) { w.montones[0].g.removeFromParent(); w.montones.shift() }
        this.carreta(w, f, d, dt); this.postes(w, f, dt)
    }
    // el telégrafo va detrás del carril: cada poste se iza cuando le toca, y luego se tiende el hilo
    postes(w, f, dt)
    {
        const F = this.f; if(!w.tele) { const [a, b] = F.range(w.t.i), fw = F.state(w.t.i)[3]; w.tele = F.telegraph(a, b, F.passes.filter(q => q.s >= a && q.s < b), true, !fw); w.group.add(w.tele); w.izado = null }
        const D = w.tele.userData, [a, b] = F.range(w.t.i), fw = F.state(w.t.i)[3], hechos = D.postes.filter(q => (fw ? q.s - a : b - q.s) < f.rail - 14).length, was = w.izado ?? hechos; w.izado = Math.abs(hechos - was) > 2 ? hechos : Math.min(hechos, was + dt / 5); const n = Math.floor(w.izado), k = w.izado - n, O = this.O ??= new THREE.Object3D()
        if(w.poste === n + k) return; w.poste = n + k; w.tele.traverse(o => { if(!o.isInstancedMesh) return; o.count = Math.max(1, Math.min(D.postes.length, n + (k > 0 ? 1 : 0))); o.visible = n + k > 0; o.frustumCulled = false; for(const i of [n - 1, n]) { const q = D.postes[i]; if(!q) continue; const e = i === n ? ease(k) : 1; O.position.set(q.x, q.y, q.z); O.rotation.set(q.tilt + (1 - e) * 1.45, q.yaw, 0, 'YXZ'); O.updateMatrix(); o.setMatrixAt(i, O.matrix) } o.instanceMatrix.needsUpdate = true }); D.lines.visible = n > 1; D.lines.geometry.setDrawRange(0, D.upTo[Math.max(0, n - 1)] ?? 0)
    }
    // el carro de las traviesas, por el lecho ya echado, delante de donde se asientan
    carreta(w, f, d, dt)
    {
        const V_ = this.f.gente.viajes, A = V_?.animals; if(d > VIVO || !V_?.ready || !A?.models?.horse || !V_.port?.()?.get) return
        if(!this.carro) { const h = [{ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 }]; A.herd('horse', h, { distance: 115 }); const c = new Carreta({ scene: this.f.scene, colliders: this.f.colliders, trazador: V_.trazador, name: 'carretero', model: V_.port().get('carretero'), horse: A.herds[A.herds.length - 1].items[0], pace: 1.1, vacia: true }); c.reins.removeFromParent(); this.carro = { c, w: null }; this.capas = [0, 1, 2, 3].map(i => { const g = this.modelos().capa.clone(); g.position.set(0, 1.13 + i * 0.145, -0.35); c.group.add(g); return g }) }
        const K = this.carro, c = K.c; if(K.w && K.w !== w) return; const u = Math.min((w.ties.find(o => o.st < 1)?.u ?? f.tie + 7) + 4.6, w.bed - 4.2); if(u < 6 || u > f.W - 6) return this.guarda(w)
        if(!K.w) { K.w = w; const n = Math.floor(f.W / 2), l = []; for(let i = 0; i <= n; i++) { const p = this.pos(w.t, i * 2, 0); l.push({ x: p.x, z: p.z, y: 0 }) } const v = new Recorrido(l); v.ends = [1e9, 1e9]; c.put(v, u); c.speed = 0; w.traviesas = 20 }
        if(Math.abs(c.s - u) > 14) { c.put(c.via, u); c.speed = 0 } c.stop = 0; c.update(dt, this.f.at, c.s >= u - 0.05); this.capas.forEach((g, i) => { g.visible = i * 5 < w.traviesas })
    }

    // las estaciones de las puntas: se levantan pieza a pieza en la segunda mitad de la obra, con su cuadrilla de carpinteros
    estacion(w, dt, eye, seen, abierto)
    {
        const F = this.f, t = w.t, p = F.state(t.i)[0], ks = [t.i, t.i + 1].filter(i => !ESTACIONES[i].stops), q = clamp((p - 0.45) / 0.54, 0, 1); w.estaciones ??= ks.map(i => ({ i, e: ESTACIONES[i], grupos: [], crece: [], k: q }))
        for(const E of w.estaciones)
        {
            const c = eje(E.e.s), d = Math.hypot(c.x - eye.x, c.z - eye.z); if(q <= 0 || d > 260 || E.e.stops) { for(const g of E.grupos) g.visible = false; if(E.e.stops) for(const g of E.grupos.splice(0)) g.removeFromParent(); continue }
            if(!E.grupos.length) { const l = LADO + 0.75; for(const s of [1, -1]) { const g = F.stops.raise({ name: E.e.name, x: c.x - c.tz * l * s, z: c.z + c.tx * l * s, yaw: Math.atan2(-c.tz * s, c.tx * s) }, 40 + E.i, true); E.grupos.push(g); E.crece.push(creciente(g)) } E.k = q }
            E.k += clamp(q - E.k, -dt, dt * 0.02 + Math.max(0, q - E.k - 0.05)); E.grupos.forEach((g, i) => { g.visible = true; E.crece[i](clamp(E.k * 1.12 - i * 0.12, 0, 1)) })
            const n = d < 90 && abierto && !w.t.short && F.state(t.i)[1] >= 6 ? 4 : 0; E.men ??= []; while(E.men.length < n) E.men.push(F.gente.obrero(E.men.length + 7, 'estacion' + E.i))
            for(const p of n ? E.men : [])
            {
                if(!p.goal || (p.rest -= dt) < 0) { const g = E.grupos[E.k < 0.9 && p.n % 2 ? 1 : 0], x = R(-6, 6), y = p.n % 4 === 3 ? 7.2 : R(5.4, 6.2), a = g.localToWorld(new THREE.Vector3(x, 0, y)); p.rest = R(7, 13); p.goal = { x: a.x, z: a.z, rot: g.rotation.y + PI, clip: ['clavar', 'serrar', 'coger', 'clavar2'][p.n % 4], tool: ['martillo', 'sierra', null, 'martillo'][p.n % 4] } }
                if(!p.placed) { p.x = p.goal.x; p.z = p.goal.z; p.yaw = p.goal.rot; p.placed = true } if(this.va(p, p.goal, dt, p.goal) && p.goal.tool === 'martillo') { p.beat = (p.beat ?? 1) - dt; if(p.beat < 0) { p.beat = R(0.8, 1.4); this.suena(p, eye) } } p.y = F.player.terrain(p.x, p.z, 0.8); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 85) seen.push(p)
            }
        }
    }

    // ── la gente
    cuadrilla(w, f, dt, eye, seen, hour, abierto)
    {
        const F = this.f, n = Math.min(HOMBRES, Math.max(0, F.state(w.t.i)[1] - (F.campamentos?.fuera(w.t) ?? 0))); while(w.men.length < n) { const p = F.gente.obrero(w.men.length, 'gran' + w.t.i); p.n = w.men.length; w.men.push(p) } while(w.men.length > n) { const p = w.men.pop(); if(p.job) this.fuera(w, p.job) }
        const on = abierto && !w.t.short; if(!on) { for(const p of w.men) { p.placed = false; p.goal = null } for(const j of [...w.jobs]) this.remata(w, j); if(!n && f.tie > 0) this.solo(w, f, dt); return }
        this.reparte(w, f)
        for(const j of [...w.jobs]) this.sigue(w, j, dt, eye)
        for(const p of w.men)
        {
            if(!p.placed) { const g = p.job ? p.job.sitio(p.job.men.indexOf(p)) : this.pos(w.t, Math.max(1, f.tie + R(-8, 8)), R(-3, 3)); p.x = g.x; p.z = g.z; p.yaw = g.rot; p.placed = true } if(!p.job) this.ocioso(w, f, p, dt)
            p.y = F.player.terrain(p.x, p.z, 0.8); p.d = Math.hypot(p.x - eye.x, p.z - eye.z); if(p.d < 85) seen.push(p)
        }
    }
    // anda hasta un sitio; true cuando está y ya mira a donde debe
    va(p, g, dt, { v = 1.45, clip = 'esperar', tool = null } = {})
    {
        const dx = g.x - p.x, dz = g.z - p.z, r = Math.hypot(dx, dz); p.tool = tool
        if(r > 0.12) { const a = Math.atan2(dx, dz); p.yaw = giro(p.yaw, a, Math.min(1, dt * 7)); p.speed = Math.min(r > 7 ? 2.5 : v, r * 3 + 0.2); // si queda lejos, a paso ligero
            const k = Math.min(1, p.speed * dt / r); p.x += dx * k; p.z += dz * k; p.body.play('andar', { fade: 0.25 }); return false }
        p.speed = 0; p.yaw = giro(p.yaw, g.rot, Math.min(1, dt * 7)); this.hace(p, clip); return Math.abs(Math.sin((g.rot - p.yaw) / 2)) < 0.2
    }
    hace(p, clip, fade = 0.3) { if(p.body.name !== clip || p.body.done) p.body.play(clip, { fade, again: true }) }
    lleva(p, si) { if(!!p.lleva !== si) { p.lleva = si; p.body.carry(si ? 'coger' : null, 0, 0.62) } }
    fuera(w, j) { const i = w.jobs.indexOf(j); if(i >= 0) w.jobs.splice(i, 1); for(const p of j.men) { p.job = null; this.lleva(p, false); p.tool = null } j.limpia?.() }
    remata(w, j) { j.fin(); this.fuera(w, j) }
    sigue(w, j, dt, eye)
    {
        if(!j.men.length && !j.go) { j.go = true; j.t = 0; j.empieza?.() }
        if(!j.go) { j.espera = (j.espera ?? 0) + dt; let all = true; j.men.forEach((p, i) => { if(!this.va(p, j.sitio(i), dt, { clip: j.pausa ?? 'esperar', tool: j.tool ?? null, v: 1.6 })) all = false }); if(!all && j.espera < 45) return; j.go = true; j.t = 0; j.empieza?.() }
        j.t += dt * (j.prisa ?? 1); j.paso(Math.min(1, j.t / j.dur), dt, eye); if(j.t >= j.dur) this.remata(w, j)
    }
    polvo(x, z, n = 4, a = 0.2) { const v = this.f.trabajos.vapour; for(let i = 0; i < n; i++) v?.emit(x + R(-0.4, 0.4), 0.1, z + R(-0.4, 0.4), R(-0.4, 0.4), R(0.1, 0.4), R(-0.4, 0.4), { life: 1.2, size: 0.09, grow: 3, alpha: a, tone: 0.5, drag: 2.4, rise: 0.05, fade: 1.5, soft: true }) }
    suena(p, eye, k = 1) { const e = Math.hypot(p.x - eye.x, p.z - eye.z); if(e < 50) this.f.onBeat?.(e / k) }

    // qué corre más prisa: se van formando parejas y cuadrillas con los que estén libres
    reparte(w, f)
    {
        const nc = w.men.length >= 15 ? 8 : w.men.length >= 8 ? 4 : 0, deCarril = (p) => p.n >= 1 && p.n <= nc // los del carril van siempre juntos: así no se pierde tiempo en reunirlos
        const N = w.men.length, fijo = (p) => N > 5 && p.n === 0 || N >= 7 && p.n === N - 1 || N >= 11 && p.n === N - 2 // el capataz, el de la carretilla y el que extiende
        const suelto = w.men.filter(p => !p.job && !fijo(p)), carrileros = nc ? suelto.filter(deCarril) : suelto, libres = nc ? suelto.filter(p => !deCarril(p)) : suelto, hay = (t) => w.jobs.filter(j => j.tipo === t).length, prisa = clamp(1 + (f.tie - (w.ties.find(o => o.st < 2)?.u ?? f.tie)) * 0.05, 1, 1.7), toma = (k, q, l) => l.sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z)).splice(0, k)
        const abre = (j, k, q, l = libres) => { j.prisa = prisa; j.men = toma(k, q, l); for(const p of j.men) { p.job = j; p.goal = null; this.lleva(p, false) } w.jobs.push(j) }
        for(let v = 0; v < 8; v++)
        {
            const tie = w.ties.find(o => o.st === 1 && !o.job && o.u < f.tie + 0.3 && !w.jobs.some(j => j.tipo === 'traviesa' && Math.abs(j.de.u - o.u) < 1.7 && j.de.lado === o.lado)), rail = w.rails.find(r => r.st === 0 && !r.job), echa = w.ties.find(o => o.st === 0 && !o.job), hecho = w.ties.find(o => o.st < 3)?.u ?? 1e9, puesto = w.rails.find(r => r.st < 3)?.u0 ?? f.rail, clavo = w.irons.find(o => o.st === 0 && !o.job && o.u < puesto - 0.2 && o.u < f.rail), top = w.tops.find(o => o.st === 0 && !o.job && o.u < (w.irons.find(q => q.st < 3)?.u ?? puesto) - 3), op = []
            if(tie && libres.length >= 2) op.push([(f.tie - tie.u) / 3 + 0.6, () => abre(this.traviesa(w, tie), 2, tie.orilla)])
            const nR = Math.min(4, carrileros.length); if(rail && rail.u <= f.rail + 10 && rail.u <= hecho + 0.4 && w.carga > 0 && w.ida > 0 && hay('carril') < 2 && Math.abs(w.uT - (rail.u0 - 7.6)) < 4) { if(nR >= (nc ? 4 : 2)) op.push([(f.rail + 10 - rail.u) / 6 + 0.5, () => abre(this.carril(w, rail), nR - nR % 2, this.pos(w.t, w.uT, 0), carrileros)]) }
            if(echa && echa.u < Math.min(f.tie + 6.5, w.bed - 6.5) && libres.length && hay('reparto') < 2) op.push([(f.tie + 6.5 - echa.u) / 5 + 0.4, () => abre(this.reparto(w, echa), 1, this.pos(w.t, echa.u, 0))])
            const mas = libres.length ? libres : rail && rail.u <= f.rail + 9 ? [] : carrileros; if(clavo && mas.length && hay('escarpia') < 6) op.push([(puesto - clavo.u) / 3.5 + 0.3, () => abre(this.clava(w, clavo), 1, this.pos(w.t, clavo.u, 0), mas)]); if(top && mas.length && hay('bate') < 5) op.push([(puesto - top.u) / 8 + 0.1, () => abre(this.bate(w, top), 1, this.pos(w.t, top.u, 0), mas)])
            if(!op.length) break; op.sort((a, b) => b[0] - a[0]); op[0][1]()
        }
        const carro = N >= 7 ? w.men[N - 1] : null; if(carro && !carro.job && w.deposito?.ok) abre(this.carretilla(w), 1, w.deposito, [carro])
        // lo que no alcanzan a hacer los que hay se da por hecho donde no se está mirando; solo si se juntara muchísimo, entra a la vista
        if(!w.men.length || f.tie - (w.ties.find(o => o.st < 2)?.u ?? f.tie) > 30) this.solo(w, f); else if(prisa > 1.3) this.aparte(w, f)
    }
    aparte(w, f)
    {
        const cam = this.f.player.camera, e = this.f.at, v = cam?.getWorldDirection(this.mira ??= new THREE.Vector3()), oculto = (u) => { const p = this.pos(w.t, u, 0), c = cam?.position ?? e, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); return d > 70 || d > 6 && v && (v.x * dx + v.z * dz) / d < 0.25 }
        const tie = w.ties.find(o => o.st < 2 && !o.job); if(tie && tie.u < f.tie - 5 && oculto(tie.u)) this.fija(tie); const rail = w.rails.find(r => r.st === 0 && !r.job); if(rail && rail.u < f.rail - 2 && rail.u <= (w.ties.find(o => o.st < 3)?.u ?? 1e9) + 0.4 && oculto(rail.u) && oculto(rail.u0)) this.asienta(rail)
        const hasta = w.rails.find(r => r.st < 3)?.u0 ?? 1e9, c = w.irons.find(o => o.st === 0 && !o.job); if(c && c.u < Math.min(f.rail - 8, hasta) && oculto(c.u)) this.fija(c); const b = w.tops.find(o => o.st === 0 && !o.job); if(b && b.u < Math.min(f.rail - 14, hasta) && oculto(b.u)) this.fija(b)
    }
    // sin cuadrilla a la vista (o desbordada, o si lo tiende el jugador): las piezas entran de una en una
    solo(w, f, dt = 0)
    {
        const one = (o, j) => { if(o && !w.jobs.some(q => q.solo && q.faena === j)) { const q = this[j](w, o); q.men = []; q.solo = true; q.faena = j; q.dur *= 0.35; w.jobs.push(q) } }, holgura = w.men.length ? 7 : 0
        const tie = w.ties.find(o => o.st < 2 && !o.job); if(tie && tie.u < f.tie - holgura) { if(tie.st === 0) { tie.st = 1; const q = this.orilla(w, tie); this.pinta(tie, this.pose(q.x, q.y, q.z, q.yaw, q.roll)) } one(tie, 'traviesa') }
        const rail = w.rails.find(r => r.st === 0 && !r.job); if(rail && rail.u < f.rail + 1 - holgura) one(rail, 'carril'); const c = w.irons.find(o => o.st === 0 && !o.job); if(c && c.u < Math.min(f.rail - 2 - holgura, w.rails.find(r => r.st < 3)?.u0 ?? 1e9)) one(c, 'clava'); const b = w.tops.find(o => o.st === 0 && !o.job); if(b && b.u < f.rail - 9 - holgura) one(b, 'bate')
        if(dt) for(const j of [...w.jobs]) this.sigue(w, j, dt, this.f.at)
    }

    // ── las faenas
    // entre dos: agacharse, alzar, cruzarla hasta el lecho y bajarla
    traviesa(w, o)
    {
        const a = this.orilla(w, o), b = a.fin; o.job = true; o.st = 2; const en = (t) => { const k = ease(clamp((t - 0.24) / 0.5, 0, 1)), up = t < 0.24 ? ease(t / 0.24) : t > 0.76 ? 1 - ease((t - 0.76) / 0.24) : 1; return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, y: a.y + (b.y - a.y) * k + up * 0.7, yaw: giro(a.yaw, b.yaw, k), roll: a.roll * (1 - k) } }
        const punta = (q, i) => { const s = i ? -1 : 1, x = Math.sin(q.yaw), z = Math.cos(q.yaw), l = 1.42; return { x: q.x + x * l * s, z: q.z + z * l * s, rot: Math.atan2(-x * s, -z * s) } }
        return { tipo: 'traviesa', de: o, dur: 3.5, sitio: (i) => punta(a, i), empieza() { for(const p of this.men) p.body.play('coger', { fade: 0.25, again: true }) }, paso: (t) => { const q = en(t); this.pinta(o, this.pose(q.x, q.y, q.z, q.yaw, q.roll)); const j = w.jobs.find(j => j.de === o); j?.men.forEach((p, i) => { const g = punta(q, i), moving = t > 0.24 && t < 0.74; p.speed = moving ? 0.9 : 0; p.x = g.x; p.z = g.z; p.yaw = giro(p.yaw, g.rot, 0.3); this.lleva(p, t > 0.12 && t < 0.86); if(moving) this.hace(p, 'andar'); else if(t >= 0.76 && p.body.name === 'andar') p.body.play('coger', { fade: 0.25, again: true }) }); if(t > 0.97 && !o.cae) { o.cae = true; this.polvo(b.x, b.z, 3) } }, fin: () => { this.fija(o); o.job = false } }
    }
    // del carro a la orilla
    reparto(w, o)
    {
        const a = this.orilla(w, o); o.job = true; const c = () => { const u = (this.carro?.w === w ? this.carro.c.s : o.u + 4) - 3.5; return this.pos(w.t, Math.max(1, u), 0) }, s = o.lado || 1
        return { tipo: 'reparto', de: o, dur: 2, sitio: () => { const q = c(); const l = this.pos(w.t, Math.max(1, (this.carro?.w === w ? this.carro.c.s : o.u + 4) - 3.7), 0.75 * s); return { x: l.x, z: l.z, rot: q.rot } }, empieza() { for(const p of this.men) p.body.play('coger', { fade: 0.2, again: true }) }, paso: (t) => { if(!o.sale) { const q = c(); o.sale = { x: q.x, z: q.z, yaw: q.rot }; w.traviesas-- ; if(w.traviesas <= 0) w.traviesas = 20 } const k = ease(clamp((t - 0.2) / 0.8, 0, 1)), q = o.sale; this.pinta(o, this.pose(q.x + (a.x - q.x) * k, 1.45 + (a.y - 1.45) * k * k + Math.sin(k * PI) * 0.25 - (k === 0 ? 0.2 : 0), q.z + (a.z - q.z) * k, giro(q.yaw, a.yaw, k), a.roll * k + Math.sin(k * PI) * 0.3)) }, fin: () => { o.st = 1; o.job = false; this.pinta(o, this.pose(a.x, a.y, a.z, a.yaw, a.roll)); this.polvo(a.x, a.z, 2) } }
    }
    // de las mesillas al sitio: la cuadrilla lo coge por parejas, lo lleva andando y lo asienta
    carril(w, r)
    {
        r.job = true; const t = w.t, L = r.r, um = (r.u0 + r.u) / 2, mesh = L.mesh, c0 = this.pos(t, um, 0), lat = (() => { const n = this.pos(t, um, 1); return (L.x - c0.x) * (n.x - c0.x) + (L.z - c0.z) * (n.z - c0.z) })(), sg = Math.sign(lat - this.eje(t, um, r.lado)) || 1; let uA = w.uT
        const en = (k) => { const m = ease(clamp((k - 0.14) / 0.66, 0, 1)), u = uA + (um - uA) * m, end = ease(clamp((k - 0.8) / 0.2, 0, 1)), sube = ease(clamp(k / 0.14, 0, 1)), e = this.eje(t, u, r.lado), l = (e + sg * (0.2 + 0.95 * sube)) * (1 - end) + lat * end; const q = this.pos(t, u, l); return { ...q, u, l, y: k < 0.14 ? 1.0 - 0.27 * sube : 0.73 * (1 - end) } }
        const sitio = (q, i, n) => { const e = n < 2 ? 0 : (Math.floor(i / 2) / Math.max(1, Math.ceil(n / 2) - 1) - 0.5) * 9.4, p = this.pos(t, Math.max(0.3, q.u + e), q.l + (i % 2 ? 0.42 : -0.42)); return p }
        const job = { tipo: 'carril', de: r, dur: 12.5, sitio: (i) => { uA = w.uT; return sitio(en(0.14), i, job.men.length) }, empieza() { for(const p of this.men) p.body.play('coger', { fade: 0.25, again: true }); w.carga-- }, paso: (k, dt, eye) => { const q = en(k), ry = q.rot - L.rot, a = Math.atan2(Math.sin(ry), Math.cos(ry)), flip = Math.abs(a) > PI / 2 ? a - Math.sign(a) * PI : a, c = Math.cos(flip), s = Math.sin(flip); mesh.visible = true; mesh.rotation.y = flip; mesh.position.set(q.x - (L.x * c + L.z * s), q.y, q.z - (-L.x * s + L.z * c)); const anda = k > 0.14 && k < 0.8; job.men.forEach((p, i) => { const g = sitio(q, i, job.men.length); p.x += (g.x - p.x) * Math.min(1, dt * 10); p.z += (g.z - p.z) * Math.min(1, dt * 10); p.yaw = giro(p.yaw, g.rot, Math.min(1, dt * 6)); p.speed = anda ? Math.abs(um - uA) / (job.dur * 0.66) * (job.prisa ?? 1) : 0; this.lleva(p, k > 0.07 && k < 0.93); if(anda) this.hace(p, 'andar'); else if(k > 0.8 && p.body.name === 'andar') p.body.play('coger', { fade: 0.25, again: true }) }); if(k > 0.985 && !r.clang) { r.clang = true; this.suena(L, eye, 2.2); this.polvo(L.x, L.z, 3, 0.12) } }, fin: () => { this.asienta(r); r.job = false }, limpia: () => { r.job = false } }; job.men = []; return job
    }
    // escarpias: cuatro golpes, y cada uno la mete un poco
    clava(w, o)
    {
        // de paso, la de la traviesa de al lado
        const dos = [o, w.irons.find(q => q !== o && q.st === 0 && !q.job && q.lado === o.lado && q.u > o.u && q.u - o.u < 0.9)].filter(Boolean); for(const q of dos) { q.job = true; q.st = 1 } const e = this.eje(w.t, o.u, o.lado), s = Math.round(o.u / 1.2) % 2 ? 1 : -1, g = this.pos(w.t, o.u + 0.3, e + s * 1.5), m = this.pos(w.t, o.u + 0.3, e); let last = 0
        return { tipo: 'escarpia', de: o, dur: 4.4, tool: 'marro', pausa: 'cortar', sitio: () => ({ x: g.x, z: g.z, rot: Math.atan2(m.x - g.x, m.z - g.z) }), paso: (t, dt, eye) => { const n = Math.floor(t * 4.01), j = w.jobs.find(q => q.de === o); for(const p of j?.men ?? []) { p.speed = 0; p.tool = 'marro'; this.hace(p, 'cortar') } if(n > last || t < 0.02) { if(n > last) { this.suena(g, eye); } last = n; for(const q of dos) { q.it.w.decompose(V, Q, UNO); this.pinta(q, W4.compose(V.setY(V.y + 0.055 * (1 - n / 4)), Q, UNO)) } } }, fin: () => { for(const q of dos) { this.fija(q); q.job = false } } }
    }
    // balasto por encima, entre traviesa y traviesa, y a apretarlo
    bate(w, o)
    {
        const dos = w.tops.filter(q => q.st === 0 && !q.job && Math.abs(q.u - o.u) < 0.9 && q.lado === o.lado); for(const q of dos) { q.job = true; q.st = 1 } const e = this.eje(w.t, o.u, o.lado), s = Math.round(o.u) % 2 ? 1 : -1, g = this.pos(w.t, o.u, e + s * 1.75), m = this.pos(w.t, o.u, e), pala = Math.random() < 0.6
        return { tipo: 'bate', de: o, dur: 5, tool: pala ? 'pala' : 'pico', pausa: pala ? 'cavar2' : 'cortar', sitio: () => ({ x: g.x, z: g.z, rot: Math.atan2(m.x - g.x, m.z - g.z) }), paso: (t) => { const j = w.jobs.find(q => q.de === o); for(const p of j?.men ?? []) { p.speed = 0; p.tool = j.tool; this.hace(p, j.pausa) } for(const q of dos) { q.it.w.decompose(V, Q, UNO); this.pinta(q, W4.compose(V.setY(V.y - 0.13 * (1 - ease(t))), Q, UNO)) } }, fin: () => { for(const q of dos) { this.fija(q); q.job = false } } }
    }
    // del montón al frente con la carretilla, volcarla, y vuelta
    carretilla(w)
    {
        const P = this.modelos(), g = P.carretilla.clone(), l = P.grava.clone(); g.add(l); w.group.add(g); const D = w.deposito, de = this.pos(w.t, D.u, D.lat), c = this.pos(w.t, D.u, D.lat - 1.2); de.rot = Math.atan2(c.x - de.x, c.z - de.z); const u = () => w.bed + R(0.5, 1.6); let uF = u(), lat = R(-1.2, 1.2), fase = 0, q = 0; g.position.set(de.x, 0, de.z); g.rotation.y = de.rot + 2; l.visible = false
        const job = { tipo: 'carretilla', de: null, dur: 1e3, tool: 'pala', pausa: 'cavar2', sitio: () => de, paso: (_, dt) =>
        {
            const p = job.men[0]; if(!p) { job.t = 1e4; return } q += dt; const pon = () => { const x = Math.sin(p.yaw), z = Math.cos(p.yaw), y = this.f.player.terrain(p.x + x, p.z + z, 0.8); g.position.set(p.x + x * 1.12, y + 0.02, p.z + z * 1.12); g.rotation.set(0, p.yaw, 0) }
            if(fase === 0) { p.speed = 0; p.tool = 'pala'; this.hace(p, 'cavar2'); l.visible = q > 1.6; l.scale.setScalar(clamp(q / 5, 0.35, 1)); if(q > 5) { fase = 1; q = 0 } }
            else if(fase === 1) { const f = this.pos(w.t, uF, this.eje(w.t, uF, 0) + lat), x = f.x - p.x, z = f.z - p.z, d = Math.hypot(x, z); if(this.va(p, d > 1.2 ? f : { x: p.x, z: p.z, rot: p.yaw }, dt, { v: 1.2, clip: 'empujar' })) { fase = 2; q = 0; if(w.montones.length < 14) { const m = P.volcado.clone(), a = p.x + Math.sin(p.yaw) * 1.6, b = p.z + Math.cos(p.yaw) * 1.6; m.position.set(a, 0.01, b); m.rotation.y = R(0, 6); m.scale.y = 0.01; w.group.add(m); w.montones.push({ g: m, u: uF, k: 0 }); w.montones.sort((i, j) => i.u - j.u); this.polvo(a, b, 5, 0.16) } } this.lleva(p, true); pon() }
            else if(fase === 2) { p.speed = 0; pon(); const k = clamp(q / 0.8, 0, 1); g.rotation.x = ease(k < 0.6 ? k / 0.6 : 1) * 0.9; g.position.y += Math.sin(g.rotation.x) * 0.3; l.visible = k < 0.5; if(q > 1.5) { fase = 3; q = 0 } }
            else { if(this.va(p, de, dt, { v: 1.4 })) { if(!w.deposito?.ok || w.deposito.u !== D.u || job.vueltas > 3) { job.t = 1e4; return } job.vueltas = (job.vueltas ?? 0) + 1; fase = 0; q = 0; uF = u(); lat = R(-1.2, 1.2) } this.lleva(p, fase === 3); pon() }
        }, fin: () => {}, limpia: () => g.removeFromParent() }; job.men = []; return job
    }
    // quien no tiene faena: extiende balasto, explana por delante o apunta
    ocioso(w, f, p, dt)
    {
        // los del carril aguardan junto a las mesillas
        if(p.n >= 1 && p.n <= (w.men.length >= 15 ? 8 : w.men.length >= 8 ? 4 : 0)) { const i = p.n - 1, s = i % 2 ? 1 : -1, g = this.pos(w.t, clamp(w.uT + 3 - (i >> 1) * 1.8, 0.5, f.W), this.eje(w.t, Math.max(0.5, w.uT), 0) + s * 2.1); g.rot -= s * PI / 2; this.va(p, g, dt); return }
        if(!p.goal || (p.rest -= dt) < 0)
        {
            const u = (a) => clamp(a, 0.5, f.W - 0.5), at = (a, l, turn, more) => { const g = this.pos(w.t, u(a), l); g.rot += turn; return Object.assign(g, more) }, agua = (a) => { const s = this.f.along(w.t.i, u(a)); return this.f.rivers.some(([x, y]) => s > x - 1 && s < y + 1) }, k = w.men.length >= 11 && p.n === w.men.length - 2 ? 3 : (p.n % 5 === 1 || p.n % 5 === 2) && (agua(w.tierra) || agua(w.tierra - 8)) ? 5 : p.n % 5; p.rest = R(6, 11)
            p.goal = p.n === 0 && w.men.length > 5 ? at(f.tie + 2, 4 + aparta(this.f.along(w.t.i, u(f.tie))), -PI / 2, { clip: 'anotar', tool: 'libreta' }) : k === 1 ? at(w.tierra - R(0, 5), R(-1.8, 1.8), R(-0.6, 0.6), { clip: 'cortar', tool: 'pico', tierra: true }) : k === 2 ? at(w.tierra - R(2, 8), R(-2, 2), R(-2, 2), { clip: 'cavar', tool: 'pala', tierra: true }) : k === 5 ? at(w.bed - R(1, 4), R(-1.8, 1.8), R(-1, 1), { clip: 'clavar', tool: 'martillo' }) : k === 3 ? at(w.bed - R(0.2, 1.5), R(-1.3, 1.3), 0, { clip: 'rastrillar', tool: 'rastrillo' }) : at(w.bed - R(0.6, 2.4), R(-1.4, 1.4), R(-1, 1), { clip: 'cavar2', tool: 'pala' })
        }
        const g = p.goal; if(this.va(p, g, dt, { clip: g.clip, tool: g.tool }) && g.tierra && Math.random() < dt * 0.5) this.polvo(p.x + Math.sin(p.yaw), p.z + Math.cos(p.yaw), 2, 0.14)
    }
}
