// Campos de cultivo donde uno quiera: se marca el sitio con cuatro mojones y una cuerda, se cerca, se ara, se siembra, crece y se siega. Se trabaja
// a mano (E) o con braceros. La cosecha se vende al arriero o va a la despensa, de donde comen todos los obreros (vida.rancho).
//   vida.huertas = [{ x, z, r (giro), w, d, c (cultivo), f (faena), p (0..1 de ella), n (braceros), v (1: se vende), e (1: ya está cercado) }]
import * as THREE from 'three/webgpu'
import { attribute, positionLocal, vec3, float, texture, color, mix, smoothstep, uv } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'
import { tread } from '../engine/Tread.js'
import { mulberry32, trackSamples } from './shapes.js'
import { wheat, corn, sunflower, cabbage, pumpkin, tomato, lavender } from './crops.js'
import { waterAt, coldness, aridity, slope } from './wild.js'
import { riverMargin } from './river.js'
import { coastZ, SAND } from './coast.js'
import { Mason, stuff } from './mason.js'
import { suelto } from './firme.js'
import { creciente } from './piezas.js'
import { vecinos } from './calzada.js'
import { eje, aparta, LADO } from './gran.js'
import { FIELDS, PENS, HOUSES } from '../config.js'
import { HORAS } from './Tierras.js'
import { Obrador } from './Talleres.js'
import { CULTIVOS, TAMANOS, FAENA_CAMPO, JORNAL, TURNO, TOPE, GENERO, rinde, cosechaDe, semilla } from '../game/Vida.js'

const PI = Math.PI, R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => v < a ? a : v > b ? b : v, giro = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t
const PLANTA = { trigo: [[wheat], 0.5, 0.46], maiz: [[corn], 0.95, 0.42], pipas: [[sunflower], 1.0, 0.62], lavanda: [[lavender], 1.15, 0.5], hortaliza: [[cabbage, tomato, pumpkin, cabbage], 1.25, 0.7] }
const VER = 170, CERCA = 95, VISIBLES = 7

export class Cultivos
{
    constructor({ scene, colliders, player, vida, gente, viajes, animals, trabajos, tierras, ferro, bosque, wind, noise, camera })
    {
        Object.assign(this, { scene, colliders, player, vida, gente, viajes, animals, trabajos, tierras, ferro, bosque, wind, noise, camera }); this.vistas = new Map(); this.hour = null; this.marca = null; this.onPay = null; this.cajas = []; this.sello = 0; this.vias = null
    }
    suelo(x, z) { return this.player.terrain(x, z, 90) }
    at(h, x, z) { const c = Math.cos(h.r), s = Math.sin(h.r); return { x: h.x + x * c + z * s, z: h.z - x * s + z * c } }
    de(h, x, z) { const c = Math.cos(h.r), s = Math.sin(h.r), dx = x - h.x, dz = z - h.z; return [dx * c - dz * s, dx * s + dz * c] }
    dentro(p) { for(const h of this.vida.huertas) { const [x, z] = this.de(h, p.x, p.z); if(Math.abs(x) < h.w / 2 + 0.6 && Math.abs(z) < h.d / 2 + 0.6) return h } return null }

    // ── elegir el sitio
    empieza(c, t) { const [w, d] = TAMANOS[t]; this.marca = { c, w, d, x: 0, z: 0, r: 0, no: null }; if(!this.cuerda) { const m = this.pintura = new THREE.MeshBasicNodeMaterial({ color: '#4fae4f' }); m.userData.live = true; this.cuerda = new THREE.Group(); this.cuerda.userData.live = true; for(let i = 0; i < 48; i++) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1), m); q.userData.live = q.userData.managed = true; this.cuerda.add(q) } for(let i = 0; i < 4; i++) { const q = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 1.1, 8).translate(0, 0.45, 0), m); q.userData.live = q.userData.managed = true; this.cuerda.add(q) } this.scene.add(this.cuerda) } this.cuerda.visible = true }
    deja() { this.marca = null; if(this.cuerda) this.cuerda.visible = false }
    coste(c, w, d) { return Math.round(semilla(c, w * d) + 15) }
    // por qué ahí no se puede, o null
    estorbo(h)
    {
        const c = Math.hypot(h.w, h.d) / 2; if(this.vida.huertas.length >= 24) return 'Ya llevas veinticuatro campos'; if(coldness(h.x, h.z) > 0.5) return 'Aquí hiela: no crecería nada'; if(aridity(h.x, h.z) > 0.72) return 'La tierra está demasiado seca'
        if(this.vida.huertas.some(o => Math.hypot(o.x - h.x, o.z - h.z) < c + Math.hypot(o.w, o.d) / 2 + 1 && this.pisan(o, h))) return 'Pisa otro campo tuyo'; for(const f of [...FIELDS, ...PENS]) if(this.pisan({ ...f, r: 0 }, h)) return 'Ahí ya hay un campo'
        if(HOUSES.some(q => Math.hypot(q.x - h.x, q.z - h.z) < c + 7) || this.tierras.lots.some(l => Math.hypot(l.x - h.x, l.z - h.z) < c + 6)) return 'Demasiado cerca de una casa'
        let lo = 1e9, hi = -1e9, empinado = 0; const nx = Math.ceil(h.w / 2), nz = Math.ceil(h.d / 2)
        for(let i = 0; i <= nx; i++) for(let j = 0; j <= nz; j++)
        {
            const p = this.at(h, (i / nx - 0.5) * (h.w + 1), (j / nz - 0.5) * (h.d + 1)), y = this.suelo(p.x, p.z); lo = Math.min(lo, y); hi = Math.max(hi, y); if(slope(p.x, p.z) > 0.3) empinado++
            if((waterAt(p.x, p.z) ?? -99) > y - 0.15 || riverMargin(p.x, p.z) < 1.2 || y < 0.02 && coastZ(p.x) - p.z < SAND) return 'Hay agua o arena'; if(this.player.interiors?.floorAt(p.x, p.z) != null) return 'Hay una casa'
            let camino = false; vecinos(p.x, p.z, (r, _, d) => { if(d < (r.ancho + 0.5) ** 2) camino = true }); if(camino) return 'Corta un camino'
        }
        if(empinado > 2 || hi - lo > 0.16 * (h.w + h.d) / 2 + 0.3) return 'Está demasiado inclinado'
        // la vía: la que hay y el trazado del gran ferrocarril
        this.vias ??= trackSamples(3); if(this.vias.some(p => Math.hypot(p.x - h.x, p.z - h.z) < c + 6 && (([x, z]) => Math.abs(x) < h.w / 2 + 3.5 && Math.abs(z) < h.d / 2 + 3.5)(this.de(h, p.x, p.z)))) return 'Pisa la vía del tren'
        const g = this.ferro.grid, n = Math.ceil((c + 6) / 4), a = Math.round(h.x / 4), b = Math.round(h.z / 4); for(let i = -n; i <= n; i++) for(let j = -n; j <= n; j++) for(const s of g.get((a + i) * 8192 + b + j) ?? []) { const p = eje(s), [x, z] = this.de(h, p.x, p.z), e = LADO + aparta(s) + 1.5; if(Math.abs(x) < h.w / 2 + e && Math.abs(z) < h.d / 2 + e) return 'Por ahí va el trazado del ferrocarril' }
        // árboles y piedras
        const seen = new Set(); for(let x = h.x - c - 4; x <= h.x + c + 4; x += 6) for(let z = h.z - c - 4; z <= h.z + c + 4; z += 6) for(const o of this.colliders.near(x, z)) { if(seen.has(o) || o.moving || o.led || o.off || o.ghost && !o.relief) continue; seen.add(o); const [u, v] = this.de(h, o.x, o.z), e = o.soft ? 0.2 : o.r ?? Math.max(o.hw, o.hd); if(Math.abs(u) < h.w / 2 + e && Math.abs(v) < h.d / 2 + e) return o.soft ? 'Hay matorrales en medio' : o.relief ? 'Hay piedras en medio' : 'Hay árboles u otras cosas en medio' }
        for(let i = Math.floor((h.x - c) / 32); i <= Math.floor((h.x + c) / 32); i++) for(let j = Math.floor((h.z - c) / 32); j <= Math.floor((h.z + c) / 32); j++) for(const t of this.bosque.trees.get(i * 4096 + j) ?? []) { const [u, v] = this.de(h, t.x, t.z); if(Math.abs(u) < h.w / 2 + 1 && Math.abs(v) < h.d / 2 + 1) return 'Hay árboles en medio' }
        if(this.trabajos.sites.some(s => s.tipo !== 'campo' && Math.hypot(s.x - h.x, s.z - h.z) < c + 14)) return 'Demasiado cerca de una mina o una tala'; if(this.trabajos.shops.some(s => Math.hypot(s.x - h.x, s.z - h.z) < c + 4)) return 'Hay una tienda'; return null
    }
    pisan(a, b) { const m = 1.2; for(let i = -2; i <= 2; i++) for(let j = -2; j <= 2; j++) { let p = this.at(b, i / 4 * b.w, j / 4 * b.d), [x, z] = this.de(a, p.x, p.z); if(Math.abs(x) < a.w / 2 + m && Math.abs(z) < a.d / 2 + m) return true; p = this.at(a, i / 4 * a.w, j / 4 * a.d); [x, z] = this.de(b, p.x, p.z); if(Math.abs(x) < b.w / 2 + m && Math.abs(z) < b.d / 2 + m) return true } return false }
    apunta(dt)
    {
        const m = this.marca, P = this.player.position, v = this.camera.getWorldDirection(this.mira ??= new THREE.Vector3()), a = Math.atan2(v.x, v.z), l = m.d / 2 + 3; m.r = Math.round(a / (PI / 24)) * PI / 24; m.x = Math.round((P.x + Math.sin(m.r) * l) * 4) / 4; m.z = Math.round((P.z + Math.cos(m.r) * l) * 4) / 4
        if((m.t = (m.t ?? 0) - dt) < 0) { m.t = 0.15; m.no = this.estorbo(m); this.pintura.color.set(m.no ? '#c8442e' : '#4fae4f') }
        const q = this.cuerda.children, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * m.w / 2, z * m.d / 2]); for(let s = 0; s < 4; s++) { const [ax, az] = C[s], [bx, bz] = C[(s + 1) % 4], p = this.at(m, ax, az); q[48 + s].position.set(p.x, this.suelo(p.x, p.z), p.z); for(let i = 0; i < 12; i++) { const f = this.at(m, ax + (bx - ax) * i / 12, az + (bz - az) * i / 12), g = this.at(m, ax + (bx - ax) * (i + 1) / 12, az + (bz - az) * (i + 1) / 12), y0 = this.suelo(f.x, f.z) + 0.7, y1 = this.suelo(g.x, g.z) + 0.7, o = q[s * 12 + i]; o.position.set((f.x + g.x) / 2, (y0 + y1) / 2, (f.z + g.z) / 2); o.lookAt(g.x, y1, g.z); o.scale.z = Math.hypot(g.x - f.x, y1 - y0, g.z - f.z) } }
    }
    planta()
    {
        const m = this.marca, no = this.estorbo(m); if(no) return no; const cost = this.coste(m.c, m.w, m.d); if(!this.vida.pay(cost)) return `Hacen falta ${cost} $ de semilla y aperos`
        this.vida.huertas.push({ x: m.x, z: m.z, r: m.r, w: m.w, d: m.d, c: m.c, f: 0, p: 0, n: 0, v: 1, e: 0 }); this.deja(); this.vida.changed?.(); this.vida.save(); return 'Campo marcado: ponte a ello con E, o contrata braceros en Obras → Campos'
    }
    quita(h) { const l = this.vida.huertas, i = l.indexOf(h); if(i >= 0) l.splice(i, 1); this.tira(h); this.vida.changed?.() }

    // ── la labor
    turnos(h, f = h.f) { return FAENA_CAMPO[f].turnos * (f ? h.w * h.d : (h.w + h.d) * 2) }
    // adelanta `t` turnos. Devuelve lo que falta, o null
    avanza(h, t, wage)
    {
        const v = this.vida, F = FAENA_CAMPO[h.f]; if(!F.turnos) return null; const dp = Math.min(1 - h.p, t / this.turnos(h)); if(v.dinero < wage) return 'dinero para los jornales'
        if(!h.f) { const m = dp * (h.w + h.d) * 0.5; if((v.acopio.madera ?? 0) < m) return 'madera en el almacén para la cerca'; v.acopio.madera -= m }
        if(h.f === 2 && !h.p && h.e > 1) { const s = Math.round(semilla(h.c, h.w * h.d)); if(v.dinero < s + wage) return `${s} $ para semilla`; v.dinero -= s }
        v.dinero -= wage; h.p += dp; if(h.p > 1 - 1e-6) { h.p = 0; this.pasa(h) } return null
    }
    pasa(h)
    {
        const v = this.vida, C = CULTIVOS[h.c]; if(h.f === 4) { const n = cosechaDe(h.c, h.w * h.d), id = h.c, name = GENERO[id].nombre.toLowerCase(); h.e = 2; h.f = 1; if(h.v) { const got = Math.round(n * GENERO[id].precio * 0.9); v.dinero += got; this.onPay?.(`Cosecha de ${name}: ${n} al mercado, +${got} $`) } else { v.despensa[id] = (v.despensa[id] ?? 0) + n; this.onPay?.(`${n} de ${name} a la despensa`) } v.save() }
        else { if(h.f === 0) h.e = 1; h.f++; if(h.f === 3) this.onPay?.(`Campo sembrado: ${C.nombre.toLowerCase()} en unos ${C.dias} días`) } v.changed?.()
    }
    // todos los que cobran de ti, para el rancho
    bocas() { const v = this.vida, s = (l) => l.reduce((a, b) => a + (b || 0), 0); return v.peones.length + s(v.obras.map(o => o.n)) + s(Object.values(v.tramos).filter(t => t[0] < 1).map(t => t[1])) + s(Object.values(v.talleres).filter(t => t[0] < 1).map(t => t[1])) + s(Object.values(v.oficiales)) + s(Object.values(v.parcelas).filter(p => p[0] >= 0 && p[2] < 1).map(p => p[3])) + s(v.huertas.map(h => h.n)) }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return; const v = this.vida
        // a la una se come: raciones de la despensa, y con la tripa llena se trabaja mejor hasta el día siguiente
        if(was < 13 && was + passed >= 13 || was + passed >= 37) { const n = this.bocas(); let k = 0; if(v.rancho && n) { const hay = v.raciones; k = Math.min(1, hay / n); v.come(Math.min(hay, n)); if(k > 0) this.onPay?.(k >= 1 ? `Los ${n} obreros han comido caliente: hoy rinden una cuarta parte más` : `Solo ha habido rancho para ${Math.round(k * n)} de ${n} obreros`); else if(!v.ayuno) this.onPay?.('La despensa está vacía: hoy no hay rancho para los obreros') } v.ayuno = k ? 0 : 1; v.harto(k) }
        for(const h of v.huertas)
        {
            if(h.f === 3) { const C = CULTIVOS[h.c]; h.p = Math.min(1, h.p + passed / 24 / C.dias * (h.n ? 1.15 : 1)); if(h.p >= 1) { h.p = 0; h.f = 4; this.onPay?.(`${C.nombre} a punto: hay que segarlo`); v.changed?.() } continue }
            if(!h.n) continue; let stop = null, did = false; for(let left = passed, q = was; left > 1e-6 && !stop && h.f !== 3; ) { const step = Math.min(0.1, left); left -= step; q = (q + step) % 24; if(q < HORAS[0] || q > HORAS[1]) continue; stop = this.avanza(h, step / TURNO * rinde(h.n), step / TURNO * JORNAL * h.n); did = true }
            if(stop && h.short !== stop) this.onPay?.(`Los braceros paran: falta ${stop}`); h.short = stop; if(did) v.changed?.()
        }
    }
    braceros(h, k) { h.n = clamp(h.n + k, 0, TOPE); this.vida.changed?.() }

    // ── a mano
    action()
    {
        const m = this.marca; if(m) return m.no ? { label: m.no, run: () => this.onPay?.(m.no) } : { label: `Marcar aquí el campo · ${this.coste(m.c, m.w, m.d)} $`, run: () => { const t = this.planta(); if(t) this.onPay?.(t) } }
        const p = this.player.position, h = this.player.aboard ? null : this.dentro(p); if(!h || Math.abs(this.suelo(p.x, p.z) - p.y) > 1.2) return null; const F = FAENA_CAMPO[h.f]; if(!F.turnos) return null; return { label: F.hacer, h, F }
    }
    golpe(h) { const f = h.f, no = this.avanza(h, 0.06, 0); if(no) return no; this.vida.changed?.(); return h.f !== f ? 'fin' : null }

    // ── lo que se ve
    tira(h) { const v = this.vistas.get(h); if(!v) return; for(const o of v.todo) { o.removeFromParent(); o.traverse?.(q => { if(q.isInstancedMesh) q.dispose(); if(q.userData.propia) q.geometry.dispose() }) } this.colliders.remove(v.solidos); for(const p of v.men) p.placed = false; this.vistas.delete(h); this.pisa() }
    pisa() { this.bosque.campos = [...this.vistas.keys()].map(h => ({ x: h.x, z: h.z, r: h.r, w: h.w / 2 + 0.5, d: h.d / 2 + 0.5 })); this.bosque.at = null; const l = [...this.vistas.entries()].filter(([h]) => h.f > 1 || h.e > 1 || h.f === 1 && h.p > 0).map(([h]) => ({ x: h.x, z: h.z, r: h.r, w: h.w - 0.4, d: h.d - 0.4, hasta: h.e > 1 || h.f > 1 ? 1 : h.p })); this.cajas = l; this.sello++ }
    materia()
    {
        // la planta: crece de brote a mata hecha, y desaparece por donde ya ha pasado la hoz
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, side: THREE.DoubleSide }), crece = uniform(0), segado = uniform(0), sway = attribute('sway', 'float'), at = attribute('instOffset', 'vec4'), base = vec3(at.x, at.w, at.y), push = this.wind.offsetNode(at.xy), k = crece.mul(0.94).add(0.06)
        const vivo = at.z.greaterThan(segado).select(1, 0), size = vec3(k.pow(0.8), k, k.pow(0.8)).mul(vivo); const c = attribute('color', 'vec3'); m.colorNode = mix(vec3(c.g.mul(0.62), c.g.mul(0.95), c.g.mul(0.3)), c, smoothstep(0.45, 0.95, crece)); m.vertexColors = false; m.emissiveNode = c.mul(0.09).mul(day.ambient)
        m.positionNode = positionLocal.sub(base).mul(size).add(base).add(vec3(push.x, push.length().mul(-0.12), push.y).mul(sway.mul(sway)).mul(0.62).mul(k)).add(tread.pushNode(at.xy).mul(vec3(0.5, -0.3, 0.5)).mul(sway).mul(k)); return { m, crece, segado }
    }
    monta(h)
    {
        const v = { h, todo: [], solidos: [], men: [], tick: 0 }, rand = mulberry32(Math.round(h.x * 13 + h.z * 7) >>> 0), J = (a, b) => a + rand() * (b - a), [makes, gz, gx] = PLANTA[h.c], W = h.w - 1, D = h.d - 1, rows = Math.floor(D / gz)
        // tierra labrada, con sus caballones, siguiendo el terreno. `orden`: cuándo le toca al arado
        const nx = Math.ceil(W / 0.7), nz = Math.min(260, rows * 6), pos = [], at = [], or = [], ix = [], ed = []
        for(let j = 0; j <= nz; j++) for(let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * W, z = (j / nz - 0.5) * D, p = this.at(h, x, z), e = Math.min(1, (W / 2 - Math.abs(x)) / 0.8, (D / 2 - Math.abs(z)) / 0.6); pos.push(p.x, this.suelo(p.x, p.z) + 0.02 + Math.max(0, e) * ((0.5 + 0.5 * Math.cos(z / gz * PI * 2)) * Math.min(0.1, gz * 0.13) + Math.sin(x * 3.1 + z * 7.7) * 0.012), p.z); at.push(x, z); const q = clamp((z + D / 2) / D, 0, 0.9999) * rows, r = Math.floor(q), a = (x + W / 2) / W; or.push((r + (r % 2 ? 1 - a : a)) / rows); ed.push(Math.max(0, e)) }
        for(let j = 0; j < nz; j++) for(let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setAttribute('orden', new THREE.Float32BufferAttribute(or, 1)); g.setAttribute('borde', new THREE.Float32BufferAttribute(ed, 1)); g.setIndex(ix); g.computeVertexNormals()
        const S = suelto('soil', { scale: 0.42 }), m = S.clone(), arado = v.arado = uniform(0), viejo = v.viejo = uniform(0), n = texture(this.noise, uv().mul(0.17)).r, o = attribute('orden', 'float'), hecho = smoothstep(-0.004, 0.004, arado.sub(o)); m.normalMap = suelto('soil', { scale: 0.42 }).normalMap; m.colorNode = S.colorNode.mul(mix(color('#d9c6a4'), color('#9a8874'), hecho)); m.roughnessNode = float(0.97); m.transparent = true; m.opacityNode = smoothstep(0.05, 0.5, attribute('borde', 'float').add(n.sub(0.5).mul(0.5))).mul(viejo.max(hecho)); m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -1
        const suelo = v.suelo = new THREE.Mesh(g, m); suelo.receiveShadow = true; suelo.renderOrder = 1; suelo.userData.managed = suelo.userData.propia = true; this.scene.add(suelo); v.todo.push(suelo)
        // las matas
        const { m: hoja, crece, segado } = this.materia(); v.crece = crece; v.segado = segado; v.matas = new THREE.Group(); v.matas.userData.managed = true; this.scene.add(v.matas); v.todo.push(v.matas); const lots = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), U = new THREE.Vector3(0, 1, 0)
        for(let r = 0; r < rows; r++) { const z = (r + 0.5) / rows * D - D / 2, k = Math.floor(r / 3) % makes.length, step = makes[k] === pumpkin ? 1.25 : gx; if(Math.abs(z) > D / 2 - 0.4) continue; for(let x = -W / 2 + 0.6; x < W / 2 - 0.5; x += step) { if(rand() < 0.03) continue; const p = this.at(h, x + J(-0.06, 0.06), z + J(-0.05, 0.05)), kind = k * 2 + (rand() < 0.5 ? 0 : 1), a = (x + W / 2) / W; (lots.get(kind) ?? lots.set(kind, []).get(kind)).push([p.x, this.suelo(p.x, p.z) + 0.06, p.z, J(0.88, 1.14), J(0, 6.28), (r + (r % 2 ? 1 - a : a)) / rows]) } }
        for(const [kind, l] of lots) { const make = makes[kind >> 1], geo = make(kind % 2 ? 23 : 11), off = new Float32Array(l.length * 4), q = new THREE.InstancedMesh(geo, hoja, l.length); l.forEach(([x, y, z, s, a, ord], i) => { M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(U, make === sunflower ? h.r + a * 0.08 : a), new THREE.Vector3(s, s, s)); q.setMatrixAt(i, M); off.set([x, z, ord, y], i * 4) }); geo.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 4)); q.computeBoundingSphere(); q.castShadow = h.c !== 'trigo'; q.receiveShadow = true; q.userData.managed = q.userData.propia = true; v.matas.add(q) }
        // cerca de postes y dos largueros, con su paso
        const k = new Mason(Math.round(h.x + h.z) & 1023), wood = stuff('drift'), F = new THREE.Group(), C = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => [x * h.w / 2, z * h.d / 2]); v.tramos = []
        for(let s = 0; s < 4; s++) { const [ax, az] = C[s], [bx, bz] = C[(s + 1) % 4], L = Math.hypot(bx - ax, bz - az), q = Math.round(L / 2.3), P = (i) => { const p = this.at(h, ax + (bx - ax) * i / q, az + (bz - az) * i / q); return [p.x, this.suelo(p.x, p.z), p.z] }; for(let i = 0; i < q; i++) { const a = P(i), b = P(i + 1), paso = s === 2 && i === Math.floor(q / 2); v.tramos.push({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2 }); k.log(wood, [a[0], a[1] - 0.3, a[2]], [a[0] + k.R(-0.03, 0.03), a[1] + 1.12, a[2] + k.R(-0.03, 0.03)], 0.065, { sides: 8 }); if(paso) continue; for(const y of [0.48, 0.92]) k.log(wood, [a[0], a[1] + y + k.R(-0.03, 0.03), a[2]], [b[0], b[1] + y + k.R(-0.03, 0.03), b[2]], 0.045, { sides: 7, taper: 0.85 }); const l = Math.hypot(b[0] - a[0], b[2] - a[2]); v.solidos.push({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, hw: l / 2, hd: 0.08, rot: -Math.atan2(b[2] - a[2], b[0] - a[0]), top: (a[1] + b[1]) / 2 + 1.0, off: h.e < 1 }) } }
        k.build(F, { distance: 0 }); this.scene.add(F); v.cerca = F; v.todo.push(F); v.pon = creciente(F); this.colliders.boxes.push(...v.solidos)
        // gavillas o sacos que se van juntando al segar
        const G = new Obrador(31), J2 = G.k; for(let i = 0; i < 9; i++) J2.at((i % 3 - 1) * 0.75, 0, (Math.floor(i / 3) - 1) * 0.7, J2.R(0, 6), () => { if(/trigo|lavanda/.test(h.c)) { for(let q = 0; q < 15; q++) { const a = q * 2.4, r = 0.05 + (q % 4) * 0.035; J2.log(stuff('drift'), [Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9], [Math.cos(a) * r * 1.9, 0.82 + J2.R(-0.06, 0.06), Math.sin(a) * r * 1.9], 0.02, { sides: 5, tint: h.c === 'trigo' ? [1.5, 1.2, 0.55] : [0.9, 0.7, 1.4], shade: J2.R(0.9, 1.2) }) } } else { J2.box(stuff('drift'), 0.6, 0.03, 0.42, 0, 0.03, 0, { shade: 0.7 }); for(const e of [-1, 1]) { J2.box(stuff('drift'), 0.6, 0.26, 0.02, 0, 0.16, e * 0.21, { shade: J2.R(0.8, 1) }); J2.box(stuff('drift'), 0.02, 0.26, 0.42, e * 0.3, 0.16, 0, { shade: J2.R(0.8, 1) }) } for(let q = 0; q < 12; q++) J2.stone(stuff('rock'), 0.15, 0.13, 0.15, J2.R(-0.22, 0.22), 0.27 + J2.R(0, 0.06), J2.R(-0.14, 0.14), { tint: { maiz: [1.6, 1.25, 0.4], pipas: [0.7, 0.55, 0.35], hortaliza: q % 3 ? [0.7, 1.3, 0.45] : [1.7, 0.6, 0.3] }[h.c] ?? [1, 1, 1] }) } })
        const haz = v.haz = new THREE.Group(); G.k.build(haz, { distance: 0 }); const hp = this.at(h, h.w / 2 - 2, -h.d / 2 - 1.6); haz.position.set(hp.x, this.suelo(hp.x, hp.z), hp.z); haz.rotation.y = h.r; this.scene.add(haz); v.todo.push(haz); v.junta = creciente(haz)
        this.vistas.set(h, v); this.pisa(); return v
    }
    // caballo y arado: uno, para el campo que se esté arando más cerca
    yunta()
    {
        if(this.arado) return this.arado; if(!this.animals.models?.horse) return null; const l = [{ x: 0, z: 9000, y: 0, led: true, hidden: true, size: 1 }]; this.animals.herd('horse', l, { distance: 115 }); const g = new THREE.Group(), k = new Mason(414), w = stuff('drift'), i = stuff('iron')
        k.log(w, [0, 0.42, -0.3], [0, 0.55, 1.55], 0.045, { sides: 8 }); for(const s of [-1, 1]) { k.log(w, [s * 0.04, 0.3, -0.1], [s * 0.3, 0.98, -1.15], 0.028, { sides: 7 }); k.log(stuff('canvas'), [s * 0.12, 0.55, 1.5], [s * 0.36, 0.95, 2.9], 0.012, { sides: 5, taper: 1 }) } k.log(w, [-0.17, 0.66, -0.63], [0.17, 0.66, -0.63], 0.02, { sides: 6 }); k.box(w, 0.7, 0.05, 0.06, 0, 0.55, 1.52); k.box(i, 0.05, 0.42, 0.1, 0, 0.26, 0.05, { rx: 0.25 }); k.box(i, 0.06, 0.1, 0.62, 0, 0.05, 0.02, { bevel: 0.02 }); k.put(i, new THREE.ConeGeometry(0.09, 0.36, 4).rotateX(PI / 2), 0, 0.05, 0.42); k.box(i, 0.03, 0.26, 0.5, 0.11, 0.17, -0.08, { ry: 0.45, rz: -0.35 }); k.build(g, { distance: 0 }); g.visible = false; this.scene.add(g); return this.arado = { g, horse: this.animals.herds[this.animals.herds.length - 1].items[0], h: null }
    }
    guarda() { const A = this.arado; if(A?.h) { A.h = null; A.g.visible = false; A.horse.hidden = true; A.horse.z = 9000 } }
    // por dónde va la labor: fila a fila, ida y vuelta
    surco(h, p) { const [, gz] = PLANTA[h.c], W = h.w - 1.6, D = h.d - 1, rows = Math.floor(D / gz), q = clamp(p, 0, 0.99999) * rows, r = Math.floor(q), a = q - r, s = r % 2 ? -1 : 1, x = (a - 0.5) * W * s, z = (r + 0.5) / rows * D - D / 2, at = this.at(h, x, z); return { ...at, rot: h.r + s * PI / 2, s, x0: x, z0: z } }

    update(dt, eye, seen, hour)
    {
        if(this.marca) this.apunta(dt); for(const h of this.vistas.keys()) if(!this.vida.huertas.includes(h)) this.tira(h)
        const on = hour >= HORAS[0] && hour <= HORAS[1]; let montar = null, yunta = null, best = CERCA; this.eye = eye
        for(const h of this.vida.huertas) { h.dist = Math.hypot(h.x - eye.x, h.z - eye.z); if(h.dist < VER && !this.vistas.has(h) && (!montar || h.dist < montar.dist)) montar = h; if(h.f === 1 && h.n && on && !h.short && h.dist < best) { best = h.dist; yunta = h } } if(montar) this.monta(montar); if(this.arado?.h && this.arado.h !== yunta) this.guarda()
        for(const [h, v] of this.vistas)
        {
            if(h.dist > VER + 30) { this.tira(h); continue } const near = h.dist < VER; v.suelo.visible = near && (h.f > 0 || h.e > 0); v.matas.visible = h.dist < 110 && h.f >= 3; v.cerca.visible = near; v.haz.visible = near && h.f === 4 && h.p > 0.04
            // lo que se ve sigue a la labor sin saltos
            const k = h.f + h.p, was = v.k ?? k, now = Math.abs(k - was) > 0.35 || k < was ? k : was + Math.min(k - was, dt * Math.max(0.01, (k - was) * 1.5)); v.k = now; const f = Math.floor(now + 1e-6), p = now - f
            v.pon(h.e > 0 ? 1 : f > 0 ? 1 : p); if(v.solidos[0]?.off && h.e > 0) for(const s of v.solidos) s.off = false; v.arado.value = f < 1 ? 0 : f === 1 ? p : 1.1; v.viejo.value = h.e > 1 ? 1 : 0; v.crece.value = f === 3 ? p : f > 3 ? 1 : 0; v.segado.value = f === 4 ? p : -1; if(f === 4) v.junta(p)
            const paso = f === 1 ? Math.floor(p * 20) : f; if(paso !== v.paso) { v.paso = paso; if(f <= 2) this.pisa() }
            if(h.dist < CERCA) this.gente_(h, v, f, p, dt, eye, seen, on, yunta === h); else for(const q of v.men) q.placed = false
        }
    }
    gente_(h, v, f, p, dt, eye, seen, on, yunta)
    {
        const n = Math.min(VISIBLES, h.n); while(v.men.length < n) { const q = this.gente.obrero(v.men.length + 2, 'huerta'); q.n = v.men.length; v.men.push(q) } v.men.length = n; if(!on || h.short) { for(const q of v.men) q.placed = false; return } const A = yunta ? this.yunta() : null
        for(const q of v.men)
        {
            let g, tool = null, clip = 'esperar', vel = 1.35
            if(f === 1 && q.n === 0 && A)
            {
                // detrás del arado, con las manos en la esteva
                const s = this.surco(h, p), H = A.horse; if(A.h !== h) { A.h = h; A.x = s.x; A.z = s.z; A.yaw = s.rot; A.sp = 0 } const dx = s.x - A.x, dz = s.z - A.z, d = Math.hypot(dx, dz), sp = d > 9 ? d / dt : Math.min(1.7, d * 1.2); A.sp = Math.min(sp, 1.7); if(d > 0.03) { const a = Math.atan2(dx, dz); A.yaw = giro(A.yaw, a, Math.min(1, dt * 2.4)); const m = Math.min(d, sp * dt); A.x += dx / d * m; A.z += dz / d * m }
                const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw), y = this.suelo(A.x, A.z); A.g.visible = true; A.g.position.set(A.x, y - 0.02, A.z); A.g.rotation.set(0, A.yaw, 0); Object.assign(H, { hidden: false, x: A.x + fx * 2.95, z: A.z + fz * 2.95, yaw: A.yaw, speed: A.sp, g: 0, gx: 0, gz: 0 }); H.y = this.suelo(H.x, H.z)
                q.x = A.x - fx * 1.5; q.z = A.z - fz * 1.5; q.yaw = A.yaw; q.speed = A.sp; q.tool = null; q.placed = true; q.body.play(A.sp > 0.1 ? 'andar' : 'quieto', { fade: 0.3 }); q.body.carry('coger', 0, 0.8); if(A.sp > 0.3 && Math.random() < dt * 5) this.polvo(A.x, y, A.z)
            }
            else
            {
                if(q.body.hold) q.body.carry(null); if(!q.goal || q.goal.f !== f || (q.rest -= dt) < 0)
                {
                    q.rest = R(4, 8); const s = this.surco(h, clamp(p + (f === 4 || f === 2 ? 0.02 : -R(0.06, 0.3)), 0, 1)), off = (a) => this.at(h, clamp(s.x0 + a, -h.w / 2 + 0.8, h.w / 2 - 0.8), clamp(s.z0 + R(-0.4, 0.4), -h.d / 2 + 0.6, h.d / 2 - 0.6))
                    if(f === 0) { const t = v.tramos[Math.min(v.tramos.length - 1, Math.floor(p * v.tramos.length) + (q.n % 3))], [x, z] = this.de(h, t.x, t.z), e = this.at(h, x * (1 + 0.7 / Math.max(1, Math.abs(x))), z * (1 + 0.7 / Math.max(1, Math.abs(z)))); g = { ...e, rot: Math.atan2(t.x - e.x, t.z - e.z), clip: q.n % 2 ? 'clavar2' : 'clavar', tool: 'martillo' } }
                    else if(f === 1) g = { ...off(R(-8, 8)), rot: s.rot + R(-0.5, 0.5), clip: 'cavar', tool: 'azada' }; else if(f === 2) g = { ...off((q.n - n / 2) * 1.6 + R(-0.4, 0.4)), rot: s.rot, clip: 'plantar', tool: null }; else if(f === 4) g = { ...off((q.n - n / 2) * 1.9), rot: s.rot, clip: /trigo|lavanda/.test(h.c) ? 'rastrillar' : 'coger', tool: /trigo|lavanda/.test(h.c) ? 'guadana' : null }
                    else { const a = this.at(h, R(-0.45, 0.45) * h.w, R(-0.45, 0.45) * h.d); g = { ...a, rot: R(0, 6.28), clip: q.n % 3 ? 'cavar' : 'plantar', tool: q.n % 3 ? 'azada' : null }; q.rest = R(12, 24) } g.f = f; q.goal = g
                } g = q.goal; ({ tool, clip } = g); if(!q.placed) { q.x = g.x; q.z = g.z; q.yaw = g.rot; q.placed = true }
                const dx = g.x - q.x, dz = g.z - q.z, d = Math.hypot(dx, dz); q.tool = tool; if(d > 0.2) { q.yaw = giro(q.yaw, Math.atan2(dx, dz), Math.min(1, dt * 6)); q.speed = Math.min(vel, d * 2 + 0.2); const m = Math.min(1, q.speed * dt / d); q.x += dx * m; q.z += dz * m; q.body.play('andar', { fade: 0.3 }) } else { q.speed = 0; q.yaw = giro(q.yaw, g.rot, Math.min(1, dt * 5)); if(q.body.name !== clip || q.body.done) q.body.play(clip, { fade: 0.4, again: true }) }
            }
            q.y = this.suelo(q.x, q.z); q.d = Math.hypot(q.x - eye.x, q.z - eye.z); if(q.d < 80) seen.push(q)
        }
    }
    polvo(x, y, z) { this.trabajos.vapour?.emit(x, y + 0.1, z, R(-0.4, 0.4), R(0.2, 0.6), R(-0.4, 0.4), { life: 1.1, size: 0.07, grow: 3, alpha: 0.2, tone: 0.42, drag: 2.4, rise: 0.05, fade: 1.5, soft: true }) }
}
