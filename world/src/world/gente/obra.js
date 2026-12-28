import * as THREE from 'three/webgpu'
import { attribute, positionWorld, normalWorld, positionGeometry, normalGeometry, abs, smoothstep, texture, vec2, mix, float, vec3, luminance, step } from 'three/tsl'
import { fromLibrary } from '../materials.js'
import { mulberry32 } from '../shapes.js'
import { SOLARES } from '../../config.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cull } from '../Chunks.js'
import { windowPane } from '../ventanas.js'
import { day } from '../daylight.js'

// Las casas que el pueblo va levantando: cada una son varios cientos de piezas (sillares, tablas, vigas, tejas) en el orden en que se
// ponen de verdad, y la obra enseña las que ya están colocadas. El avance se guarda: al volver, sigue por donde iba.
const H = 2.75, F = 0.36
// los tres modelos: la cabaña y la casa, de tablas; la casona, de piedra y con piso arriba. win, back, side y alta: ventanas [centro, ancho]
export const MODELOS = [
    { W: 5.6, D: 4.6, RISE: 1.95, win: [[1.35, 1]], back: [[0, 1]], side: [[0, 0.9]], door: -1.05, vida: ['lenador'] },
    { W: 7, D: 5.4, RISE: 2.15 },
    { W: 8.4, D: 6.4, RISE: 3.25, win: [[-2.6, 1.25], [2.6, 1.25]], back: [[-2, 1.1], [2, 1.1]], side: [[0, 1.1]], alta: 0.85, door: 0, piedra: true, vida: ['hogar', 'buhardilla'] },
]
const huecos = (m, seed) => ({ win: m.win ?? (seed % 2 ? [[1.6, 1.15]] : [[-2.2, 1], [2.2, 1]]), back: m.back ?? [[-1.7, 1], [1.7, 1]], side: m.side ?? [[0, 1]], door: m.door ?? (seed % 2 ? -1.3 : 0) })
export const TONES = [{ wall: '#c9a06a', trim: '#6d4a2a', roof: '#6b4433', door: '#2f5d5a' }, { wall: '#d8cdb4', trim: '#7a4a35', roof: '#4d5560', door: '#7c2f28' }, { wall: '#a9b59c', trim: '#ece2c8', roof: '#7a4c38', door: '#5a3a22' }, { wall: '#b98a5c', trim: '#ece0c4', roof: '#55443c', door: '#2d4a6b' }, { wall: '#8fa3ad', trim: '#efe8d8', roof: '#4a4f5a', door: '#a8452f' }, { wall: '#a4503c', trim: '#ecdcc0', roof: '#4c3c36', door: '#31473a' }]
// la casa acabada, para entrar en ella (Interiors.js): una pieza con cama, mesa y lumbre
const casa = (door, m, h) => ({ id: 'nueva' + MODELOS.indexOf(m), hoja: /puerta_nueva/, W: m.W, D: m.D, floor: F + 0.02, ceil: F + H - 0.12, inset: 0.24, cut: 0.12, door: { u: door.x, w: door.w, h: F + door.h }, wall: m.piedra ? 'plaster' : 'planks', theme: m.alta ? 'dormitorio' : 'refugio',
    ...(m.alta ? { up: { axis: 'x', pts: [[m.D / 2 - 0.15, F + H + 0.12], [0, F + H + m.RISE - 0.3]], windows: { left: [[0, m.alta, F + H + 0.75, F + H + 1.6]], right: [[0, m.alta, F + H + 0.75, F + H + 1.6]] } }, stairs: { wall: 'right', from: -1, run: 2.7 } } : {}),
    windows: { front: h.win.map(([u, w]) => [u, w, F + 0.85, F + 2]), back: h.back.map(([u, w]) => [u, w, F + 0.95, F + 2]), left: h.side.map(([u, w]) => [u, w, F + 0.95, F + 2]), right: h.side.map(([u, w]) => [u, w, F + 0.95, F + 2]) } })
export const PHASES = [['cimientos', 0.14], ['suelo', 0.22], ['armazón', 0.36], ['paredes', 0.66], ['tejado', 0.92], ['remates', 1]]

function pieces(seed, m = MODELOS[1], tone = TONES[seed % 4])
{
    const { W, D, RISE } = m, h = huecos(m, seed)
    const rand = mulberry32(100 + seed * 17), R = (a, b) => a + rand() * (b - a), L = [[], [], [], [], [], []], q = new THREE.Quaternion(), e = new THREE.Euler()
    const put = (s, kind, x, y, z, w, h, d, hex, rx = 0, ry = 0, rz = 0, k = 0.08) => { const c = new THREE.Color(hex).multiplyScalar(1 - k / 2 + rand() * k); L[s].push({ kind, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)).clone(), new THREE.Vector3(w, h, d)), c }) }
    const door = { x: h.door, w: 1.05, h: 2.1 }, win = h.win
    // cimientos: dos hiladas de sillares
    for(const y of [0, 1]) for(const [ax, len, z, turn] of [[0, W, D / 2, 0], [0, W, -D / 2, 0], [1, D, W / 2, 1], [1, D, -W / 2, 1]])
    { let u = -len / 2; while(u < len / 2 - 0.05) { const w = Math.min(R(0.42, 0.72), len / 2 - u), c = u + w / 2; if(!turn) put(0, 1, c, 0.09 + y * 0.17, z, w - 0.015, 0.165, 0.34, '#9a948a', 0, 0, 0, 0.35); else put(0, 1, z, 0.09 + y * 0.17, c, 0.34, 0.165, w - 0.015, '#9a948a', 0, 0, 0, 0.35); u += w } }
    // suelo: viguetas y tablas
    for(let i = 0; i < 9; i++) put(1, 0, -W / 2 + 0.4 + i * (W - 0.8) / 8, 0.25, 0, 0.09, 0.14, D - 0.3, '#8a6a44')
    for(let i = 0; i < 24; i++) put(1, 0, 0, F - 0.02, -D / 2 + 0.2 + i * (D - 0.4) / 23, W - 0.1, 0.035, (D - 0.4) / 23 - 0.012, '#a27c50', 0, 0, 0, 0.25)
    // armazón: durmientes, pies derechos, carreras y tornapuntas
    for(const z of [-1, 1]) { put(2, 0, 0, F + 0.05, z * (D / 2 - 0.08), W, 0.1, 0.12, '#8a6540'); for(let i = 0; i < 8; i++) put(2, 0, -W / 2 + 0.07 + i * (W - 0.14) / 7, F + H / 2, z * (D / 2 - 0.08), 0.12, H - 0.2, 0.12, '#94703f', 0, 0, 0, 0.2); put(2, 0, 0, F + H - 0.05, z * (D / 2 - 0.08), W, 0.12, 0.13, '#8a6540') }
    for(const x of [-1, 1]) { for(let i = 1; i < 5; i++) put(2, 0, x * (W / 2 - 0.08), F + H / 2, -D / 2 + i * D / 5, 0.12, H - 0.2, 0.12, '#94703f', 0, 0, 0, 0.2); put(2, 0, x * (W / 2 - 0.08), F + H - 0.05, 0, 0.13, 0.12, D, '#8a6540'); for(const s of [-1, 1]) put(2, 0, x * (W / 2 - 0.08), F + 1.15, s * (D / 2 - 0.75), 0.07, 2.1, 0.09, '#94703f', s * 0.55) }
    // paredes: tablazón solapada, con los huecos de puerta y ventanas
    const course = 0.182, rows = Math.ceil(H / course)
    const wall = (len, holes, place) => { for(let r = 0; r < rows; r++) { const y = F + r * course + course / 2; let spans = [[-len / 2, len / 2]]; for(const [u, w, y0, y1] of holes) if(y > y0 && y < y1) spans = spans.flatMap(([a, b]) => u + w / 2 <= a || u - w / 2 >= b ? [[a, b]] : [[a, u - w / 2], [u + w / 2, b]].filter(([p, t]) => t - p > 0.05)); for(const [a, b] of spans) { const cut = b - a > 3 ? a + (b - a) * R(0.35, 0.65) : null; for(const [p, t] of cut ? [[a, cut], [cut, b]] : [[a, b]]) place((p + t) / 2, y, t - p, r) } } }
    const front = [[door.x, door.w, 0, F + door.h], ...win.map(([u, w]) => [u, w, F + 0.85, F + 2.0])], back = h.back.map(([u, w]) => [u, w, F + 0.95, F + 2]), side = h.side.map(([u, w]) => [u, w, F + 0.95, F + 2])
    const S = [[], [], [], []], save = L[3]; const board = (k) => (u, y, len, r) => { L[3] = S[k]; const t = 0.045; if(k === 0) put(3, 0, u, y, D / 2 + 0.02, len, course + 0.02, t, tone.wall, -0.09, 0, 0, 0.16); else if(k === 1) put(3, 0, u, y, -D / 2 - 0.02, len, course + 0.02, t, tone.wall, 0.09, 0, 0, 0.16); else put(3, 0, (k === 2 ? 1 : -1) * (W / 2 + 0.02), y, u, t, course + 0.02, len, tone.wall, 0, 0, (k === 2 ? 1 : -1) * 0.09, 0.16) }
    // la casona, de sillares a hiladas, cada uno de su tamaño y su gris
    const block = (k) => (u, y, len) => { L[3] = S[k]; const n = Math.max(1, Math.round(len / 0.55)), cuts = [0, ...Array.from({ length: n - 1 }, (_, i) => (i + 1 + (rand() - 0.5) * 0.5) / n), 1]; for(let i = 0; i < n; i++) { const w = (cuts[i + 1] - cuts[i]) * len, c = u - len / 2 + cuts[i] * len + w / 2, t = 0.24 + rand() * 0.05; if(k < 2) put(3, 1, c, y, (k ? -1 : 1) * (D / 2 - 0.05), w - 0.014, course - 0.012, t, STONES[Math.floor(rand() * 4)], 0, 0, 0, 0.3); else put(3, 1, (k === 2 ? 1 : -1) * (W / 2 - 0.05), y, c, t, course - 0.012, w - 0.014, STONES[Math.floor(rand() * 4)], 0, 0, 0, 0.3) } }
    const face = m.piedra ? block : board
    wall(W + 0.1, front, face(0)); wall(W + 0.1, back, face(1)); wall(D + 0.1, side, face(2)); wall(D + 0.1, side, face(3)); L[3] = save
    const most = Math.max(...S.map(s => s.length)); for(let i = 0; i < most; i++) for(const s of S) if(s[i]) L[3].push(s[i])      // las cuatro paredes suben a la vez
    // tejado: cerchas, hastiales, ripias y tejas de madera
    const over = 0.5, half = D / 2 + over, pitch = Math.atan2(RISE, D / 2), slope = half / Math.cos(pitch), top = F + H + RISE
    for(let i = 0; i < 9; i++) for(const s of [-1, 1]) put(4, 0, -W / 2 + i * W / 8, top - Math.sin(pitch) * slope / 2, s * half / 2, 0.08, 0.13, slope, '#8a6540', s * pitch)
    put(4, 0, 0, top - 0.06, 0, W + 0.9, 0.14, 0.08, '#8a6540')
    for(let r = 0; r < Math.floor(RISE / course); r++) { const y = F + H + r * course + course / 2, w = D * (1 - (r * course + course) / RISE) + 0.12; if(w > 0.15) for(const x of [-1, 1]) { const cut = m.alta && y > F + H + 0.7 && y < F + H + 1.65 && w > m.alta + 0.2 ? [[-w / 2, -m.alta / 2], [m.alta / 2, w / 2]] : [[-w / 2, w / 2]]; for(const [p, t] of cut) put(4, 0, x * (W / 2 + 0.02), y, (p + t) / 2, 0.045, course + 0.02, t - p, tone.wall, 0, 0, x * 0.09, 0.16) } }
    for(let i = 0; i < 7; i++) for(const s of [-1, 1]) { const t = (i + 0.5) / 7; put(4, 0, 0, top + 0.075 - Math.sin(pitch) * slope * t, s * half * t, W + 1, 0.03, 0.14, '#a08050', s * pitch) }
    const N = Math.round(13 * slope / 4.02), M = Math.round(16 * W / 7); for(let r = N - 1; r >= 0; r--) for(const s of [-1, 1]) for(let i = 0; i < M; i++) { const t = (r + 0.5) / N, w = (W + 1.1) / M; put(4, 0, -(W + 1.1) / 2 + (i + 0.5 + (r % 2 ? 0.18 : -0.18)) * w, top + 0.115 + (N - r) * 0.0 - Math.sin(pitch) * slope * t, s * half * t, w - 0.012, 0.028, slope / N + 0.09, tone.roof, s * (pitch - 0.07), 0, 0, 0.42) }
    put(4, 0, 0, top + 0.15, 0, W + 1.15, 0.07, 0.24, tone.roof)
    // remates: esquineras, marcos, contraventanas, puerta, chimenea, porche y escalón
    for(const x of [-1, 1]) for(const z of [-1, 1]) put(5, 0, x * (W / 2 + 0.03), F + H / 2 - 0.05, z * (D / 2 + 0.03), 0.16, H + 0.1, 0.16, tone.trim)
    const frame = (x, z, w, y0, y1, ry) => { const c = Math.cos(ry), s = Math.sin(ry), at = (u, o) => [x + u * c + o * s, z - u * s + o * c], P = (u, y, w2, h, hex, o = 0.05, d = 0.06) => { const [a, b] = at(u, o); put(5, 0, a, y, b, w2, h, d, hex, 0, ry) }; const hh = y1 - y0, m = (y0 + y1) / 2; P(0, y1 + 0.05, w + 0.24, 0.11, tone.trim); P(0, y0 - 0.04, w + 0.28, 0.08, tone.trim, 0.09, 0.14); for(const k of [-1, 1]) { P(k * (w / 2 + 0.05), m, 0.1, hh, tone.trim); P(k * (w / 2 + 0.33), m, 0.44, hh, tone.door, 0.06, 0.04) } P(0, m, 0.035, hh, tone.trim, 0.03, 0.04); P(0, m + 0.05, w, 0.035, tone.trim, 0.03, 0.04); const [a, b] = at(0, -0.02); L[5].push({ kind: 2, m: new THREE.Matrix4().compose(new THREE.Vector3(a, m, b), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(w, hh, 0.02)), c: new THREE.Color('#ffffff') }) }
    for(const [u, w] of win) frame(u, D / 2, w, F + 0.85, F + 2, 0); for(const [u, w] of h.back) frame(u, -D / 2, w, F + 0.95, F + 2, Math.PI); for(const s of [-1, 1]) { for(const [u, w] of h.side) frame(s * W / 2, u, w, F + 0.95, F + 2, s * Math.PI / 2); if(m.alta) frame(s * (W / 2 + 0.02), 0, m.alta, F + H + 0.75, F + H + 1.6, s * Math.PI / 2) }
    for(let i = 0; i < 5; i++) put(5, 0, door.x - door.w / 2 + (i + 0.5) * door.w / 5, F + door.h / 2, D / 2 - 0.01, door.w / 5 - 0.008, door.h, 0.05, tone.door, 0, 0, 0, 0.12)
    for(const y of [0.35, 1.7]) put(5, 0, door.x, F + y, D / 2 + 0.03, door.w - 0.08, 0.12, 0.03, tone.door); put(5, 1, door.x + 0.38, F + 1, D / 2 + 0.05, 0.05, 0.05, 0.05, '#c9a24a'); for(const k of [-1, 1]) put(5, 0, door.x + k * (door.w / 2 + 0.06), F + door.h / 2, D / 2 + 0.05, 0.13, door.h, 0.09, tone.trim); put(5, 0, door.x, F + door.h + 0.07, D / 2 + 0.06, door.w + 0.34, 0.14, 0.11, tone.trim)
    put(5, 1, door.x, 0.13, D / 2 + 0.75, 1.7, 0.26, 0.55, '#a29c90'); for(let y = 0; y < 12; y++) for(const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(5, 1, W / 2 - 1.3 + a * 0.16, top - 0.75 + y * 0.125, -0.75 + b * 0.16, 0.315, 0.118, 0.315, y > 9 ? '#8a5a48' : '#a0624c', 0, 0, 0, 0.35)
    const P = D / 2 + 1.25; for(const k of [-1, 1]) put(5, 0, door.x + k * 0.95, 1.35, P, 0.12, 2.5, 0.12, tone.trim); for(let i = 0; i < 9; i++) put(5, 0, door.x - 1.2 + i * 0.3, 2.86, D / 2 + 0.72, 0.29, 0.03, 1.5, tone.roof, 0.24, 0, 0, 0.4)
    const all = [], ends = []; for(const s of L) { all.push(...s); ends.push(all.length) } return { all, ends, tone, door, m, h }
}

const STONES = ['#a39c8e', '#948d80', '#b0a896', '#8c877e']

export class Obra
{
    constructor({ scene, colliders, vapour, interiors = null })
    {
        Object.assign(this, { scene, colliders, vapour, interiors }); this.sites = []; this.own = new Map(); this.total = 0 // casas acabadas + parte de la que está en marcha
        const wood = fromLibrary('drift').map ?? null, stone = fromLibrary('stone_chimney')?.map ?? null, wp = positionWorld, flat = step(0.7, normalWorld.y.abs()), st = mix(vec2(wp.x.add(wp.z), wp.y.mul(2.2)), wp.xz, flat)
        // la junta entre pieza y pieza, más oscura
        const joint = (p, n) => smoothstep(0.3, 0.5, mix(abs(p.y), abs(p.z), step(0.7, abs(n.y)))).mul(-0.42).add(1.04)
        const grain = (map, k) => map ? luminance(texture(map, st.mul(k)).rgb).mul(1.5).add(0.42).clamp(0.45, 1.35) : float(1)
        this.materials = [new THREE.MeshStandardNodeMaterial({ roughness: 0.86 }), new THREE.MeshStandardNodeMaterial({ roughness: 0.94 }), new THREE.MeshStandardNodeMaterial({ color: '#2a3138', roughness: 0.15, metalness: 0.1, emissive: '#ffb765', emissiveIntensity: 0 })]
        ;[grain(wood, 0.55), grain(stone ?? wood, 0.6)].forEach((g, k) => { const look = (p, n) => vec3(g).mul(joint(p, n)); this.materials[k].userData.look = look; this.materials[k].colorNode = look(positionGeometry, normalGeometry) }); this.box = new THREE.BoxGeometry(1, 1, 1)
    }
    // las piezas sueltas, fundidas en mallas corrientes: así Interiors puede abrir la puerta y las ventanas
    finish(i)
    {
        const s = this.site(i), D = s.P.m.D, list = [[], [], [], []], box = this.box, plan = casa(s.P.door, s.P.m, s.P.h)
        this.solid ??= this.materials.slice(0, 2).map(m => { const o = m.clone(); o.vertexColors = true; o.colorNode = m.userData.look(attribute('caja', 'vec3'), attribute('cara', 'vec3')); return o })
        for(const p of s.P.all)
        {
            const g = box.clone(), n = g.attributes.position.count, c = new Float32Array(n * 3), e = p.m.elements; g.setAttribute('caja', g.attributes.position.clone()); g.setAttribute('cara', g.attributes.normal.clone()); for(let k = 0; k < n; k++) c.set([p.c.r, p.c.g, p.c.b], k * 3)
            g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.applyMatrix4(p.m)
            const leaf = p.kind < 2 && Math.abs(e[12] - s.P.door.x) < s.P.door.w / 2 && e[13] > F && e[13] < F + s.P.door.h && Math.abs(e[14] - D / 2) < 0.07; list[leaf ? 3 : p.kind].push(g)
        }
        const mats = [this.solid[0], this.solid[1], this.materials[2].clone(), this.solid[0].clone()]; windowPane(mats[2]); mats[2].name = 'window_glow'; mats[3].name = 'puerta_nueva'; s.meshes.forEach(m => { s.group.remove(m); m.visible = false })
        const g = new THREE.Group(); s.group.add(g); list.forEach((l, k) => { if(!l.length) return; const m = new THREE.Mesh(mergeGeometries(l), mats[k]); m.castShadow = k !== 2; m.receiveShadow = true; g.add(m) }); s.glass = mats[2]
        s.group.updateMatrixWorld(true); this.interiors.enter(s.group, this.interiors.settle(s.group, plan, s.P.m.vida ?? [['lenador'], ['refugio'], ['monte']][(s.lot.seed ?? i) % 3]))
    }

    get index() { return this.libre ? 0 : Math.min(SOLARES.length, Math.floor(this.total)) }
    get done() { return this.libre || this.index >= SOLARES.length }
    get phase() { const p = this.total - this.index; return PHASES.findIndex(f => p < f[1]) }
    phaseOf(p) { const k = PHASES.findIndex(f => p < f[1]); return k < 0 ? 5 : k }
    get active() { return this.done ? null : SOLARES[this.index] }

    site(i)
    {
        if(typeof i === 'string') return this.own.get(i)
        return this.sites[i] ??= this.lay(SOLARES[i], pieces(i))
    }
    // la casa del jugador en su parcela: modelo y colores a su gusto. id: el de la parcela
    plan(id, lot, tipo, tono) { if(!this.own.has(id)) this.own.set(id, this.lay({ ...lot, seed: tipo }, pieces(20 + tipo * 7 + tono, MODELOS[tipo], TONES[tono]))); return this.own.get(id) }
    // la casa ya acabada, solo para verla: ni estorba el paso ni se guarda
    maqueta({ x, y, z }, rot, tipo, tono)
    {
        const P = pieces(20 + tipo * 7 + tono, MODELOS[tipo], TONES[tono]), g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot
        this.materials.forEach((m, k) => { const l = P.all.filter(p => p.kind === k), o = new THREE.InstancedMesh(this.box, m, l.length); l.forEach((p, n) => { o.setMatrixAt(n, p.m); if(k < 2) o.setColorAt(n, p.c) }); o.castShadow = k < 2; o.receiveShadow = true; o.frustumCulled = false; o.userData.live = true; g.add(o) }); return g
    }
    lay(lot, P)
    {
        const group = new THREE.Group(), base = lot.y ?? 0; group.position.set(lot.x, base, lot.z); group.rotation.y = lot.rot; this.scene.add(group)
        const meshes = this.materials.map((m, k) => { const list = P.all.map((p, n) => [p, n]).filter(([p]) => p.kind === k), mesh = new THREE.InstancedMesh(this.box, k === 2 ? m.clone() : m, list.length); list.forEach(([p], n) => { mesh.setMatrixAt(n, p.m); if(k < 2) mesh.setColorAt(n, p.c) }); mesh.computeBoundingSphere(); mesh.boundingSphere.radius = 7; mesh.boundingSphere.center.set(0, 2.5, 0); mesh.count = 0; mesh.castShadow = k < 2; mesh.receiveShadow = true; mesh.userData.order = list.map(([, n]) => n); mesh.userData.managed = true; group.add(mesh); return mesh })
        const yard = this.yard(group, P.m), c = Math.cos(lot.rot), s = Math.sin(lot.rot), world = (x, z) => ({ x: lot.x + x * c + z * s, z: lot.z - x * s + z * c })
        const out = { lot, base, group, meshes, yard, P, world, shown: -1, solids: [] }; cull([lot], [group], 190); return out
    }
    // el tajo: estacas y cuerda, tablones apilados, sillares, caballetes, artesa y escalera
    yard(group, { W, D })
    {
        const L = [], q = new THREE.Quaternion(), e = new THREE.Euler(), rand = mulberry32(9), put = (x, y, z, w, h, d, hex, rx = 0, ry = 0, rz = 0) => L.push([new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)).clone(), new THREE.Vector3(w, h, d)), new THREE.Color(hex).multiplyScalar(0.88 + rand() * 0.24)])
        const X = W / 2 + 0.7, Z = D / 2 + 0.7; for(const [x, z] of [[-X, -Z], [X, -Z], [X, Z], [-X, Z]]) put(x, 0.35, z, 0.06, 0.8, 0.06, '#b08a58'); for(const s of [-1, 1]) { put(0, 0.6, s * Z, X * 2, 0.012, 0.012, '#e8dcc0'); put(s * X, 0.6, 0, 0.012, 0.012, Z * 2, '#e8dcc0') }
        for(let r = 0; r < 4; r++) for(let i = 0; i < 5; i++) put(-5.7 + i * 0.19, 0.12 + r * 0.075, 0.3, 0.17, 0.045, 2.9, '#b8925e', 0, (rand() - 0.5) * 0.03); for(const z of [-0.8, 1.4]) put(-5.3, 0.05, z, 1.05, 0.09, 0.1, '#7a5a38')
        for(let r = 0; r < 3; r++) for(let i = 0; i < 4 - r; i++) put(5.4 + (i + r * 0.5) * 0.42 - 0.6, 0.11 + r * 0.2, -1.6, 0.38, 0.19, 0.3, '#9a948a', 0, (rand() - 0.5) * 0.15)
        for(const x of [-1, 1]) { for(const s of [-1, 1]) { put(4.9 + x * 0.55, 0.38, 2.6 + s * 0.2, 0.06, 0.82, 0.06, '#8a6540', s * 0.32); } put(4.9 + x * 0.55, 0.77, 2.6, 0.1, 0.09, 0.7, '#8a6540') } put(4.9, 0.84, 2.6, 2.2, 0.045, 0.22, '#c09a64')
        const poles = L.length; for(const x of [-1, 1]) put(-3.2 + x * 0.24, 1.6, D / 2 + 0.75, 0.05, 3.5, 0.06, '#9a7444', -0.24); for(let i = 0; i < 9; i++) put(-3.2, 0.25 + i * 0.36, D / 2 + 1.08 - i * 0.088, 0.46, 0.04, 0.05, '#8a6540')
        const mesh = new THREE.InstancedMesh(this.box, this.materials[0], L.length); L.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c) }); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); mesh.userData.low = poles; mesh.userData.all = L.length; group.add(mesh); return mesh
    }
    // enseña las piezas puestas y ajusta por dónde se puede pasar
    show(i, p)
    {
        const s = this.site(i), { W, D, RISE } = s.P.m, k = PHASES.findIndex(f => p < f[1]), ends = s.P.ends, a = k < 0 ? 1 : (p - (k ? PHASES[k - 1][1] : 0)) / (PHASES[k][1] - (k ? PHASES[k - 1][1] : 0)), n = k < 0 ? s.P.all.length : Math.floor((k ? ends[k - 1] : 0) + a * (ends[k] - (k ? ends[k - 1] : 0)))
        if(n === s.shown) return; const was = s.shown; s.shown = n
        for(const m of s.meshes) { const o = m.userData.order; let lo = 0, hi = o.length; while(lo < hi) { const q = (lo + hi) >> 1; if(o[q] < n) lo = q + 1; else hi = q } m.count = lo; m.visible = lo > 0 }
        s.yard.visible = p < 1; s.yard.count = k >= 3 ? s.yard.userData.all : s.yard.userData.low // la escalera, cuando ya hay dónde apoyarla
        const solid = p >= 1 ? 3 : p > 0.1 ? 2 : 1
        if(s.solid !== solid)
        {
            for(const b of s.solids) b.off = true
            const add = (x, z, hw, hd, top, tag) => { const b = { ...s.world(x, z), hw, hd, rot: s.lot.rot, top: top === undefined ? top : top + s.base, h: top === undefined ? top : top + s.base }; s.solids.push(b); this.colliders.boxes.push(b); return b }
            if(solid === 2) { add(0, 0, W / 2 + 0.2, D / 2 + 0.2, undefined) } if(solid < 3) { add(-5.3, 0.3, 0.5, 1.5, 0.42); add(5.4, -1.6, 0.85, 0.2, 0.65); add(4.9, 2.6, 1.1, 0.3, 0.86) }
            if(solid === 3) { if(this.interiors && !this.interiors.failed) this.finish(i); else add(0, 0, W / 2 + 0.05, D / 2 + 0.05, undefined).h = s.base + 5; add(s.P.door.x, D / 2 + 0.75, 0.85, 0.28, 0.26); for(const q of [-1, 1]) add(s.P.door.x + q * 0.95, D / 2 + 1.25, 0.07, 0.07, undefined); this.vapour?.chimney?.(s.group, W / 2 - 1.3, F + H + RISE + 0.95, -0.75) }
            s.solid = solid; this.changed = (this.changed ?? 0) + 1
        }
        return was >= 0
    }
    // work: cuánto se trabaja (0..1)
    update(dt, work)
    {
        if(!this.libre) {
        if(!this.done) this.total = Math.min(SOLARES.length, this.total + dt * work / SECONDS)
        const i = this.index, p = this.total - i; if(this.shownIndex !== i) { for(let k = 0; k < i; k++) this.show(k, 1); if(this.shownIndex !== undefined && i > this.shownIndex) this.onDone?.(i - 1); this.shownIndex = i } if(!this.done) this.show(i, p)
        } // en la isla enorme no se construye solo: lo manda quien lleva el pueblo
        const glow = 0.1 + day.night.value * 1.3; for(const s of [...this.sites, ...this.own.values()]) if(s?.solid === 3) (s.glass ?? s.meshes[2].material).emissiveIntensity = glow
    }
}
export const SECONDS = 26 * 60 // lo que tarda una casa, con la cuadrilla trabajando
