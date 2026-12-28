// Los talleres del jugador: cantería, aserradero, horno de hierro y fragua. Se levantan pieza a pieza, a mano o con obreros, y en ellos se
// refina lo que sale de minas y talas. Las recetas y los precios, en game/Vida.js; los solares, en config.js.
//   vida.talleres = { [taller]: [obra 0..1, obreros] } · vida.oficiales = { [producto]: gente que lo hace }
import { pieza } from './tajo.js'
import * as THREE from 'three/webgpu'
import { uv, float, color, mix, smoothstep, texture, vec2, time } from 'three/tsl'
import { TALLERES } from '../config.js'
import { Mason, stuff } from './mason.js'
import { signTexture } from './textures.js'
import { suelto } from './firme.js'
import { monton } from './Caminos.js'
import { caminar } from './gente/Peones.js'
import { HORAS } from './Tierras.js'
import { TALLER, RECETA, JORNAL, TURNO, TOPE, rinde, gastar } from '../game/Vida.js'

const PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, R = (a, b) => a + Math.random() * (b - a)

// ── piezas comunes. Todo en metros, con la fachada hacia +z; cada paso() es un trocito más de obra
export class Obrador
{
    constructor(seed) { this.k = new Mason(seed); this.marks = [] }
    paso() { this.marks.push(new Map([...this.k.sets].map(([m, o]) => [m, o.i.length]))) }
    cada(n, fn) { for(let i = 0; i < n; i++) { fn(i); this.paso() } }
    // un montón de carbón, terrón a terrón
    carbon(x, z, r, h) { const { k } = this, n = Math.round(150 * r * r + 40); k.put(stuff('rock'), new THREE.ConeGeometry(r * 0.95, h, 22, 1, true), x, h / 2 - 0.03, z, { tint: [0.1, 0.1, 0.105], shade: 0.7, rough: 0.05 }); for(let i = 0; i < n; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()), s = k.R(0.07, 0.17) * (0.75 + r * 0.25); k.stone(stuff('rock'), s * 1.25, s, s, x + Math.cos(a) * d * r, h * (1 - d) + s * 0.12, z + Math.sin(a) * d * r, { tint: [0.17, 0.165, 0.175], shade: k.R(0.6, 1.25) }) } this.paso() }
    // tejado de tablillas a un agua entre dos aleros: de z0 (alto y0) a z1 (alto y1)
    faldon(x0, x1, z0, y0, z1, y1, { mat = 'timber_grey', shade = 1, vigas = 5 } = {})
    {
        const { k } = this, L = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y0 - y1, z1 - z0), at = (t, u = 0) => [z0 + (z1 - z0) * t + Math.sin(a) * u, y0 + (y1 - y0) * t + Math.cos(a) * u]
        this.cada(vigas, i => { const [z, y] = at(0.5 + 0.07 / L, -0.09); k.box(stuff('ob_aserrada'), 0.11, 0.16, L + 0.1, x0 + 0.25 + (x1 - x0 - 0.5) * i / (vigas - 1), y, z, { rx: a, shade: k.R(0.62, 0.8), bevel: 0.01 }) })
        { const [z, y] = at(0.5, 0.012), n = 6; for(let i = 0; i < n; i++) k.box(stuff('drift'), (x1 - x0 + 0.1) / n, 0.016, L - 0.02, x0 - 0.05 + (x1 - x0 + 0.1) * (i + 0.5) / n, y, z, { rx: a, shade: 0.42, bevel: 0.002 }) } this.paso() // la tabla de debajo
        const n = Math.ceil(L / 0.24); this.cada(n, r => { const t = (n - r - 0.5) / n; let x = x0 - 0.12 - (r % 2) * 0.11; while(x < x1 + 0.1) { const w = k.R(0.16, 0.3), [z, y] = at(t, 0.035 + k.R(0, 0.012)); k.box(stuff(mat), w - 0.012, 0.022, 0.37, x + w / 2, y, z, { rx: a - 0.05 + k.R(-0.012, 0.012), rz: k.R(-0.012, 0.012), shade: shade * k.R(0.62, 1.08), bevel: 0.004 }); x += w } })
    }
    pie(x, z, h, y = 0) { const { k } = this; k.stone(stuff('stone'), 0.46, 0.3, 0.46, x, y + 0.04, z, { shade: 0.85 }); k.box(stuff('ob_aserrada'), 0.17, h - 0.12, 0.17, x, y + 0.12 + (h - 0.12) / 2, z, { shade: k.R(0.6, 0.76), bevel: 0.014, ry: k.R(-0.02, 0.02) }) }
    viga(a, b, w = 0.16) { const { k } = this, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(), c = A.clone().lerp(B, 0.5), yaw = Math.atan2(d.x, d.z), pitch = -Math.asin(d.y / l); k.box(stuff('ob_aserrada'), w, w, l, c.x, c.y, c.z, { ry: yaw, rx: pitch, shade: k.R(0.6, 0.8), bevel: 0.012 }) }
    // pila de tablones con sus rastreles
    pila(x, z, { w = 0.24, h = 0.045, L = 3.2, cols = 4, rows = 9, ry = 0, mat = 'ob_aserrada', gap = 0.03 }) { const { k } = this; k.at(x, 0, z, ry, () => { for(let r = 0; r < rows; r++) { const y = 0.1 + r * (h + gap); if(gap) for(const e of [-0.4, 0, 0.4]) k.box(stuff('drift'), cols * (w + 0.02), gap, 0.05, 0, y - gap / 2, e * L, { shade: 0.8, bevel: 0.004 }); for(let c = 0; c < cols; c++) k.box(stuff(mat), w - 0.008, h, L + k.R(-0.12, 0.12), (c - (cols - 1) / 2) * (w + 0.02) + k.R(-0.006, 0.006), y + h / 2, k.R(-0.05, 0.05), { shade: k.R(0.82, 1.12), bevel: 0.005 }) } for(const e of [-0.36, 0.36]) k.box(stuff('drift'), cols * (w + 0.02) + 0.1, 0.1, 0.12, 0, 0.05, e * L, { shade: 0.7 }) }) }
    barril(x, z, r = 0.32, h = 0.86, y = 0) { const { k } = this; for(let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; for(const [q, e] of [[0, 0.93], [1, 0.93]]) k.box(stuff('drift'), r * 0.41, h / 2, 0.026, x + Math.sin(a) * r * 0.97 * e / 0.95, y + h * (0.25 + q * 0.5), z + Math.cos(a) * r * 0.97 * e / 0.95, { ry: a, rx: (q ? -1 : 1) * 0.09, shade: k.R(0.55, 0.8), bevel: 0.004 }) } for(const t of [0.1, 0.34, 0.66, 0.9]) k.put(stuff('iron'), new THREE.CylinderGeometry(r * (1.01 + 0.045 * Math.sin(t * PI)), r * (1.01 + 0.045 * Math.sin(t * PI)), 0.035, 22, 1, true), x, y + h * t, z) }
    rueda(x, y, z, r, { ry = 0, rayos = 10 } = {}) { const { k } = this; k.at(x, y, z, ry, () => { k.put(stuff('drift'), new THREE.TorusGeometry(r - 0.035, 0.036, 8, 30), 0, 0, 0); k.put(stuff('iron'), new THREE.CylinderGeometry(r, r, 0.075, 34, 1, true).rotateX(PI / 2), 0, 0, 0); for(let i = 0; i < rayos; i++) { const a = i / rayos * PI * 2; k.log(stuff('drift'), [Math.cos(a) * 0.06, Math.sin(a) * 0.06, 0], [Math.cos(a) * (r - 0.05), Math.sin(a) * (r - 0.05), 0], 0.02, { sides: 7 }) } k.put(stuff('iron'), new THREE.CylinderGeometry(0.075, 0.075, 0.2, 14).rotateX(PI / 2), 0, 0, 0) }) }
    // sillares por hiladas en los cuatro lados de una torre que se estrecha
    torre(cx, cz, y0, y1, w0, w1, { mat = 'ob_caliza', alto = 0.34, hueco = null, shade = 1 }) { const { k } = this, n = Math.round((y1 - y0) / alto); this.cada(n, r => { const t = r / n, w = w0 + (w1 - w0) * t, y = y0 + (r + 0.5) * (y1 - y0) / n; for(let s = 0; s < 4; s++) k.at(cx, y, cz, s * PI / 2, () => { let u = -w / 2 + (r % 2 ? 0 : 0.18); if(r % 2 === 0) k.box(stuff(mat), 0.18, alto - 0.014, 0.4, -w / 2 + 0.09, 0, w / 2 - 0.2, { shade: shade * k.R(0.7, 1.05), bevel: 0.022 }); while(u < w / 2 - 0.02) { const l = Math.min(k.R(0.36, 0.66), w / 2 - u), c = u + l / 2; u += l; if(l < 0.06 || hueco && s === 0 && Math.abs(c) < hueco[0] + l * 0.3 && y < hueco[1] + y0) continue; k.box(stuff(mat), l - 0.014, alto - 0.014, 0.34 + k.R(-0.02, 0.03), c, 0, w / 2 - 0.17, { shade: shade * k.R(0.66, 1.08), bevel: 0.024 }) } }) }) }
}

// una rueda dentada de sierra: disco con dientes
function sierra(r, n = 44) { const s = new THREE.Shape(); for(let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 0.75) / n * PI * 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); s.lineTo(Math.cos(b) * r, Math.sin(b) * r) } s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: 2 }); g.translate(0, 0, -0.003); const u = g.attributes.uv, p = g.attributes.position; for(let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.8, p.getY(i) * 0.8); return g }

const PLANOS = {
    canteria(o, x)
    {
        const { k } = o, stone = stuff('ob_caliza'), wood = stuff('ob_aserrada')
        for(const [a, b] of [[-3.6, -3.6], [0, -3.6], [3.6, -3.6], [-3.6, 0.2], [0, 0.2], [3.6, 0.2]]) { o.pie(a, b, b < 0 ? 2.5 : 3.15); o.paso() } o.viga([-3.8, 2.52, -3.6], [3.8, 2.52, -3.6]); o.paso(); o.viga([-3.8, 3.17, 0.2], [3.8, 3.17, 0.2]); o.paso()
        for(const a of [-3.6, 0, 3.6]) { o.viga([a, 2.5, 0.2], [a + (a ? -Math.sign(a) : 1) * 0.75, 3.1, 0.2], 0.09); o.viga([a, 1.95, -3.6], [a + (a ? -Math.sign(a) : 1) * 0.65, 2.45, -3.6], 0.09); o.paso() } o.faldon(-3.9, 3.9, -4.1, 2.56, 0.85, 3.42)
        // bancos de cantero: dos pies de sillar, losa, y encima el bloque a medio labrar
        for(const [bx, turn] of [[-2, 0.08], [1.7, -0.06]]) k.at(bx, 0, -0.9, turn, () => { for(const e of [-0.42, 0.42]) k.box(stone, 0.32, 0.52, 0.62, e, 0.26, 0, { bevel: 0.03, shade: 0.8 }); k.box(stone, 1.28, 0.16, 0.78, 0, 0.6, 0, { bevel: 0.03, shade: 0.9 }) })
        o.paso(); k.box(stone, 0.62, 0.3, 0.42, -2, 0.83, -0.9, { bevel: 0.012, shade: 1.15, ry: 0.1 }); k.stone(stuff('rock'), 0.5, 0.3, 0.44, -2.42, 0.8, -0.86, { shade: 1.1 }); for(let i = 0; i < 9; i++) k.box(stuff('ob_granito'), 0.15, 0.13, 0.15, 1.4 + (i % 4) * 0.2, 0.745 + (i > 6 ? 0.13 : 0), -1.08 + Math.floor(i % 7 / 4) * 0.2, { ry: k.R(-0.3, 0.3), bevel: 0.022, shade: k.R(0.8, 1.15) }); o.paso()
        // maza y cinceles sobre el banco
        k.log(stuff('drift'), [-1.55, 0.7, -0.68], [-1.28, 0.7, -0.6], 0.018, { sides: 8 }); k.box(stuff('ob_forja'), 0.07, 0.075, 0.14, -1.57, 0.72, -0.69, { ry: 0.3, bevel: 0.01 }); for(let i = 0; i < 4; i++) k.log(stuff('ob_forja'), [2.15 + i * 0.05, 0.69, -0.72], [2.1 + i * 0.05, 0.69, -0.5], 0.011, { sides: 6 })
        // piedra en bruto, y lo ya labrado en pirámide
        o.cada(9, i => { for(let j = 0; j < 2; j++) { const s = k.R(0.45, 1.0); k.stone(stuff('rock'), s * 1.2, s * 0.85, s, -6 + k.R(-1.1, 1.1), s * 0.24 + (i > 6 ? 0.45 : 0), -1.4 + k.R(-1.7, 1.7), { shade: k.R(0.75, 1.1) }) } })
        o.cada(6, y => { for(let i = 0; i < 11 - y; i++) for(let j = 0; j < 8 - y; j++) k.box(stuff('ob_granito'), 0.15, 0.135, 0.152, 5.7 + (i - (10 - y) / 2) * 0.158 + k.R(-0.01, 0.01), 0.068 + y * 0.136, 0.5 + (j - (7 - y) / 2) * 0.162 + k.R(-0.01, 0.01), { ry: k.R(-0.1, 0.1), shade: k.R(0.62, 1.12), bevel: 0.022 }) })
        for(let r = 0; r < 3; r++) for(let i = 0; i < 4 - r; i++) k.box(stone, 0.66, 0.32, 0.4, 5.6 + (i + r * 0.5) * 0.7 - 1.05, 0.16 + r * 0.325, -2.6, { shade: k.R(0.85, 1.1), bevel: 0.02, ry: k.R(-0.03, 0.03) }); o.paso()
        // cabria de tres palos con su bloque colgado
        const top = [-5.1, 4.15, 2.4]; for(const [a, b] of [[-6.6, 3.2], [-3.8, 3.5], [-5.2, 0.7]]) { k.log(stuff('log_side'), [a, -0.1, b], [top[0] + (a - top[0]) * -0.05, top[1], top[2]], 0.075, { sides: 10 }); o.paso() } k.put(stuff('ob_forja'), new THREE.TorusGeometry(0.09, 0.022, 7, 16), top[0], 3.72, top[2]); k.log(stuff('canvas'), [top[0], 3.95, top[2]], [top[0], 1.15, top[2]], 0.016, { sides: 7, taper: 1 }); k.log(stuff('canvas'), [top[0], 3.72, top[2]], [-3.95, 0.7, 3.3], 0.014, { sides: 7, taper: 1 }); k.box(stone, 0.72, 0.46, 0.5, top[0], 0.9, top[2], { shade: 1.05, bevel: 0.018, ry: 0.4 }); for(const e of [-0.2, 0.2]) k.put(stuff('canvas'), new THREE.TorusGeometry(0.34, 0.013, 6, 20), top[0] + e * 0.8, 0.93, top[2] + e * 0.35, { ry: PI / 2 + 0.4, s: new THREE.Vector3(0.8, 0.8, 1) }); o.paso();
        x.suelo('ob_macadan', 0, -0.9, 3.7, 0.028); x.monton('ob_macadan', 2.9, 3.2, 1.35, 0.95, 0.65); x.monton('ob_macadan', -3.1, 1.7, 0.7, 0.34, 0.65)
        x.solido(-2, -0.9, 0.68, 0.42, 0.68); x.solido(1.7, -0.9, 0.68, 0.42, 0.68); x.solido(-6, -1.4, 1.3, 1.9, 0.9); x.solido(5.7, 0.5, 0.9, 0.68, 0.8); x.solido(5.6, -2.6, 1.4, 0.24, 0.95); x.solido(top[0], top[2], 0.4, 0.3, 1.1); x.redondo(2.9, 3.2, 0.9, 0.7); for(const a of [-3.6, 0, 3.6]) for(const b of [-3.6, 0.2]) x.redondo(a, b, 0.14)
        // la muela de moler arena: una rueda de piedra que gira en su cama
        const mu = [3.1, -2.35]; k.put(stone, new THREE.CylinderGeometry(0.82, 0.88, 0.3, 26), mu[0], 0.15, mu[1], { shade: 0.8 }); k.put(stone, new THREE.TorusGeometry(0.8, 0.07, 7, 28).rotateX(PI / 2), mu[0], 0.32, mu[1], { shade: 0.9 }); k.log(wood, [mu[0], 0.2, mu[1]], [mu[0], 1.05, mu[1]], 0.06, { sides: 10 }); o.paso()
        { const g = new THREE.Group(), q = new Mason(12); q.put(stone, new THREE.CylinderGeometry(0.42, 0.42, 0.2, 26).rotateZ(PI / 2), 0.46, 0.43, 0, { shade: 0.95 }); q.log(wood, [-0.1, 0.43, 0], [1.75, 0.5, 0], 0.035, { sides: 8 }); q.build(g, { distance: 0 }); x.vivo(g, mu[0], 0.32, mu[1], 0.7); x.anima((t, on, dt) => { g.rotation.y += dt * 0.55 * on }) }
        x.monton('sand', 4.75, -1.15, 0.7, 0.42, 0.7); x.redondo(mu[0], mu[1], 0.85, 0.75); x.puesto('arena', 4.35, -1.75, PI * 1.25, 'cavar2', 'pala'); x.puesto('arena', 1.95, -3.1, PI * 0.3, 'cavar2', 'pala')
        x.puesto('grava', -3.35, 0.95, PI * 1.25, 'cortar', 'pico'); x.puesto('grava', -4.1, 1.9, PI * 0.75, 'cortar', 'pico'); x.puesto('labrada', -2, 0.02, PI, 'clavar', 'martillo'); x.puesto('labrada', 1.7, 0.02, PI, 'clavar2', 'martillo'); x.puesto('labrada', 1.7, -1.8, 0, 'clavar', 'martillo'); x.puesto('labrada', -2, -1.8, 0, 'clavar2', 'martillo')
    },
    aserradero(o, x)
    {
        const { k } = o, iron = stuff('ob_forja'), wood = stuff('ob_aserrada')
        for(const a of [-4.4, -1.4, 1.6, 4.6]) for(const b of [-3.1, 0.3]) { o.pie(a, b, 2.75); o.paso() } for(const b of [-3.1, 0.3]) { o.viga([-4.7, 2.78, b], [4.9, 2.78, b]); o.paso() } for(const a of [-4.4, -1.4, 1.6, 4.6]) { o.viga([a, 2.86, -3.3], [a, 2.86, 0.5], 0.14); o.viga([a, 2.9, -1.4], [a, 4.05, -1.4], 0.12); o.paso() } for(const a of [-4.4, 4.6]) for(const b of [-3.1, 0.3]) o.viga([a, 2.1, b], [a + (a < 0 ? 0.7 : -0.7), 2.74, b], 0.09)
        o.viga([-4.9, 4.08, -1.4], [5.1, 4.08, -1.4], 0.12); o.faldon(-4.9, 5.1, -1.4, 4.12, -3.9, 2.55, { vigas: 7 }); o.faldon(-4.9, 5.1, -1.4, 4.12, 1.1, 2.55, { vigas: 7 })
        // carriles y bancada de la sierra
        for(const b of [-1.52, -0.98]) { k.box(iron, 8.4, 0.06, 0.05, 0.1, 0.42, b); for(let i = 0; i < 9; i++) k.box(wood, 0.13, 0.4, 0.13, -3.9 + i, 0.2, b, { shade: 0.7 }) } for(let i = 0; i < 9; i++) k.box(wood, 0.13, 0.09, 0.7, -3.9 + i, 0.345, -1.25, { shade: 0.65 }); o.paso()
        for(const [a, b] of [[-0.55, -1.98], [0.95, -1.98], [-0.55, -2.55], [0.95, -2.55]]) k.box(wood, 0.16, 0.86, 0.16, a, 0.43, b, { shade: 0.7 }); for(const b of [-1.98, -2.55]) k.box(wood, 1.9, 0.14, 0.18, 0.2, 0.86, b, { shade: 0.75 }); o.paso(); k.log(iron, [0.2, 0.93, -2.85], [0.2, 0.93, -1.72], 0.035, { taper: 1, sides: 14 }); for(const b of [-1.98, -2.55]) k.box(iron, 0.26, 0.15, 0.14, 0.2, 0.96, b, { bevel: 0.03 }); o.paso()
        // la locomóvil: caldera tumbada, hogar, chimenea, cilindro y cuatro ruedas
        const ex = -6.9, ez = -4.0; for(const [a, b, r] of [[-0.85, 0.62, 0.5], [-0.85, -0.62, 0.5], [0.95, 0.62, 0.36], [0.95, -0.62, 0.36]]) { o.rueda(ex + a, r, ez + b, r, { rayos: r > 0.4 ? 12 : 10 }); o.paso() } for(const a of [-0.85, 0.95]) k.log(iron, [ex + a, a < 0 ? 0.5 : 0.36, ez - 0.62], [ex + a, a < 0 ? 0.5 : 0.36, ez + 0.62], 0.04, { taper: 1 })
        k.put(iron, new THREE.CylinderGeometry(0.46, 0.46, 2.3, 30).rotateZ(PI / 2), ex + 0.15, 1.28, ez, { uv: { x: 3, y: 2 }, shade: 0.8 }); for(const a of [-0.9, -0.35, 0.35, 1.0]) k.put(iron, new THREE.CylinderGeometry(0.475, 0.475, 0.05, 30, 1, true).rotateZ(PI / 2), ex + 0.15 + a, 1.28, ez, { shade: 1.3 }); o.paso(); k.box(iron, 0.85, 1.15, 0.98, ex - 1.2, 1.12, ez, { bevel: 0.05, shade: 0.75 }); k.box(iron, 0.03, 0.42, 0.46, ex - 1.64, 0.86, ez, { bevel: 0.01, shade: 1.3 }); for(let i = 0; i < 12; i++) k.put(iron, new THREE.SphereGeometry(0.017, 6, 5), ex - 1.63, 0.62 + (i % 6) * 0.19, ez + (i < 6 ? -0.42 : 0.42), { shade: 1.5 }); o.paso()
        k.put(iron, new THREE.CylinderGeometry(0.15, 0.17, 2.1, 20), ex + 1.0, 2.7, ez, { shade: 0.7 }); k.put(iron, new THREE.CylinderGeometry(0.27, 0.15, 0.32, 20), ex + 1.0, 3.9, ez, { shade: 0.7 }); k.put(iron, new THREE.CylinderGeometry(0.19, 0.24, 0.2, 20), ex + 1.0, 1.75, ez); o.paso(); k.put(iron, new THREE.CylinderGeometry(0.16, 0.16, 0.6, 18).rotateZ(PI / 2), ex - 0.5, 1.92, ez + 0.1); k.box(iron, 0.7, 0.12, 0.36, ex - 0.5, 1.76, ez + 0.1); k.put(stuff('st_brass'), new THREE.CylinderGeometry(0.165, 0.165, 0.05, 18).rotateZ(PI / 2), ex - 0.18, 1.92, ez + 0.1); k.put(stuff('st_brass'), new THREE.SphereGeometry(0.1, 14, 10), ex + 0.35, 1.8, ez); k.put(stuff('st_brass'), new THREE.CylinderGeometry(0.03, 0.05, 0.22, 10), ex + 0.35, 1.95, ez); k.log(iron, [ex + 0.35, 1.8, ez - 0.4], [ex + 0.35, 1.8, ez + 1.35], 0.032, { taper: 1 }); o.paso()
        // rollizos que esperan, y lo aserrado en pilas
        o.cada(5, r => { for(let i = 0; i < 5 - r; i++) { const a = -3.6, y = 0.27 + r * 0.45, z = 2.9 + (i + r * 0.5) * 0.52; k.log(stuff('log_side'), [a - 2.1, y, z], [a + 2.1, y, z], 0.25, { sides: 13, taper: 0.93 }); for(const [e, q] of [[-2.1, 1], [2.1, 0.93]]) k.log(stuff('log_end'), [a + e, y, z], [a + e + Math.sign(e) * 0.01, y, z], 0.245 * q, { sides: 13, taper: 1 }) } })
        o.pila(6.8, -1.2, { L: 3.6, cols: 4, rows: 11 }); o.paso(); o.pila(6.7, 2.7, { w: 0.2, h: 0.2, L: 3.6, cols: 4, rows: 4, gap: 0.035 }); o.paso(); o.pila(3.3, 3.4, { L: 2.8, cols: 3, rows: 6, ry: PI / 2 }); o.paso()
        for(const a of [-0.3, 0.3]) k.box(wood, 0.1, 0.6, 0.1, 3 + a, 0.3, 1.6)
        o.carbon(ex - 0.6, ez - 1.7, 0.7, 0.4); x.suelo('ob_serrin', 0.4, -0.9, 3.3, 0.03); x.monton('ob_serrin', 0.7, -0.15, 0.85, 0.42, 0.7); 
        x.solido(ex - 0.1, ez, 1.65, 0.7, 2.2); x.solido(0.2, -2.25, 0.95, 0.4, 0.95); x.solido(0.1, -1.25, 4.2, 0.36, 0.5); x.solido(-3.6, 3.95, 2.15, 1.25, 1.6); x.solido(6.8, -1.2, 0.52, 1.8, 0.95); x.solido(6.7, 2.7, 0.45, 1.8, 1.05); x.solido(3.3, 3.4, 1.4, 0.38, 0.6); for(const a of [-4.4, -1.4, 1.6, 4.6]) for(const b of [-3.1, 0.3]) x.redondo(a, b, 0.14)
        // lo que se mueve: disco, carro con su tronco, volante y correa
        const steel = new THREE.MeshStandardNodeMaterial({ color: '#b9bec2', metalness: 0.9, roughness: 0.32 }), blade = x.vivo(new THREE.Mesh(sierra(0.66), steel), 0.2, 0.93, -1.78), wheel = new THREE.Group(); { const w = new Mason(5); w.put(iron, new THREE.TorusGeometry(0.62, 0.05, 10, 40), 0, 0, 0); w.put(iron, new THREE.CylinderGeometry(0.66, 0.66, 0.13, 40, 1, true).rotateX(PI / 2), 0, 0, 0); for(let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; w.log(iron, [0, 0, 0], [Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0], 0.03, { sides: 8 }) } w.build(wheel, { distance: 0 }) } x.vivo(wheel, ex + 0.35, 1.8, ez + 1.3)
        const belt = new THREE.Group(), leather = stuff('cuero'), b = new Mason(6), A = [ex + 0.35, 1.8], B = [0.2, 0.93]; for(const e of [0.63, -0.63]) { const p = [A[0], A[1] + e], q = [B[0], B[1] + e * 0.27], l = Math.hypot(q[0] - p[0], q[1] - p[1]); b.box(leather, l, 0.012, 0.1, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0, { rz: Math.atan2(q[1] - p[1], q[0] - p[0]), bevel: 0.002, tint: [0.42, 0.27, 0.17] }) } b.put(iron, new THREE.CylinderGeometry(0.17, 0.17, 0.14, 20).rotateX(PI / 2), B[0], B[1], 0); b.build(belt, { distance: 0 }); x.vivo(belt, 0, 0, ez + 1.3)
        const cart = new THREE.Group(), c = new Mason(7); c.box(wood, 2.9, 0.1, 0.5, 0, 0.53, 0, { shade: 0.8 }); for(const a of [-1.2, 1.2]) for(const e of [-0.27, 0.27]) c.put(iron, new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14).rotateX(PI / 2), a, 0.48, e); c.log(stuff('log_side'), [-1.5, 0.83, -0.12], [1.5, 0.83, -0.12], 0.25, { sides: 14, taper: 0.95 }); for(const e of [-1.5, 1.5]) c.log(stuff('log_end'), [e, 0.83, -0.12], [e + Math.sign(e) * 0.01, 0.83, -0.12], 0.24, { sides: 14, taper: 1 }); for(const a of [-1, 1]) c.box(iron, 0.05, 0.4, 0.06, a, 0.75, 0.24); c.build(cart, { distance: 0 }); x.vivo(cart, -1.4, 0, -1.25)
        x.anima((t, on, dt) => { x.giro = (x.giro ?? 0) + dt * on * 9; blade.rotation.z = -x.giro * 2.6; wheel.rotation.z = -x.giro * 0.75; belt.visible = true; const s = (t * 0.09) % 1; if(on > 0.3) cart.position.x = s < 0.75 ? -2.3 + s / 0.75 * 3.6 : 1.3 - (s - 0.75) / 0.25 * 3.6 })
        x.humo(ex + 1.0, 4.1, ez, 0.8)
        x.puesto('viga', -0.75, -0.45, PI, 'empujar', null); x.puesto('viga', -2.2, -0.45, PI, 'empujar', null); x.puesto('viga', -5.0, -2.6, PI * 1.35, 'cavar', 'pala'); x.puesto('tabla', 1.6, -0.35, PI, 'coger', null); x.puesto('tabla', 3, 2.2, 0, 'serrar', 'sierra'); x.puesto('tabla', 5.7, -1.1, PI / 2, 'coger', 'tablon')
    },
    horno(o, x)
    {
        const { k } = o, stone = stuff('stone'), wood = stuff('ob_aserrada'), iron = stuff('ob_forja')
        k.box(stone, 3.9, 0.3, 3.9, 0, 0.1, -2.2, { bevel: 0.04, shade: 0.8 }); o.paso(); o.torre(0, -2.2, 0.25, 5.6, 3.5, 2.05, { hueco: [0.62, 1.75] }); for(const [a, w] of [[2.0, 3.12], [3.4, 2.72], [4.8, 2.34]]) { for(let s = 0; s < 4; s++) k.at(0, a, -2.2, s * PI / 2, () => { k.box(iron, w + 0.06, 0.09, 0.03, 0, 0, w / 2 + 0.03, { bevel: 0.006 }) }); o.paso() }
        for(let i = 0; i < 9; i++) { const a = PI * (i + 0.5) / 9; k.box(stuff('ob_caliza'), 0.3, 0.26, 0.5, -Math.cos(a) * 0.78, 1.28 + Math.sin(a) * 0.72, -0.62, { rz: PI / 2 - a + (a > PI / 2 ? 0 : 0), shade: k.R(0.8, 1.1), bevel: 0.02 }) } o.paso()
        for(const e of [-1, 1]) k.box(stuff('ladrillo_viejo'), 0.1, 1.5, 1.2, e * 0.66, 0.95, -1.1, { shade: 0.6 }); k.box(stuff('ladrillo_viejo'), 1.4, 0.12, 1.2, 0, 1.86, -1.1, { shade: 0.5 }); o.paso(); for(let s = 0; s < 4; s++) k.at(0, 5.68, -2.2, s * PI / 2, () => { for(let i = 0; i < 4; i++) k.box(stuff('ob_caliza'), 0.56, 0.2, 0.46, -0.84 + i * 0.56, 0, 0.94, { shade: k.R(0.7, 1), bevel: 0.024 }) }); o.paso()
        // andamio de carga con su rampa, por detrás
        for(const a of [-1.3, 1.3]) for(const b of [-4.6, -6.2]) { o.viga([a, 0, b], [a, 4.75, b], 0.18); o.paso() } for(const b of [-4.6, -6.2]) o.viga([-1.45, 4.72, b], [1.45, 4.72, b]); for(const a of [-1.3, 1.3]) { o.viga([a, 0.3, -4.6], [a, 4.6, -6.2], 0.09); o.viga([a, 4.8, -6.4], [a, 4.8, -3.1], 0.14) } o.paso(); o.cada(6, i => { for(let j = 0; j < 2; j++) k.box(wood, 2.9, 0.05, 0.26, 0, 4.9, -6.3 + (i * 2 + j) * 0.275, { shade: k.R(0.7, 0.95) }) })
        for(const e of [-0.28, 0.28]) o.viga([2.1 + e, 0, -5.4], [1.5 + e * 0.3, 5.2, -5.4 + e], 0.07); for(let i = 0; i < 14; i++) k.log(stuff('drift'), [2.05 - i * 0.042, 0.35 + i * 0.35, -5.68], [2.05 - i * 0.042, 0.35 + i * 0.35, -5.12], 0.02, { sides: 7 }); o.paso(); for(const a of [-1.35, 1.35]) { for(const b of [-6.3, -4.8, -3.6]) o.viga([a, 4.9, b], [a, 5.85, b], 0.07); o.viga([a, 5.8, -6.35], [a, 5.8, -3.3], 0.07) } o.barril(-0.7, -5.6, 0.27, 0.6, 4.92); o.paso()
        // las sopladoras: dos cubas con su émbolo y el tubo a la tobera
        for(const e of [0, 1.15]) { o.barril(3.3 + e, -3.1, 0.46, 1.15, 0.12); k.log(iron, [3.3 + e, 1.25, -3.1], [3.3 + e, 2.0, -3.1], 0.03, { taper: 1 }); o.paso() } o.viga([2.9, 0, -3.8], [2.9, 2.2, -3.8], 0.15); o.viga([4.9, 0, -3.8], [4.9, 2.2, -3.8], 0.15); o.viga([2.7, 2.2, -3.8], [5.1, 2.2, -3.8], 0.14); k.log(iron, [3.3, 0.75, -2.6], [1.5, 0.75, -2.0], 0.1, { taper: 1, sides: 14 }); k.log(iron, [4.45, 0.75, -2.6], [3.3, 0.75, -2.6], 0.1, { taper: 1, sides: 14 }); o.paso()
        // lecho de colada: arena con las lingoteras
        k.box(stuff('sand'), 2.6, 0.12, 2.5, 0, 0.05, 1.15, { shade: 0.62, bevel: 0.04, tint: [0.72, 0.62, 0.5] }); for(let i = 0; i < 7; i++) for(const e of [-1, 1]) k.box(iron, 0.82, 0.075, 0.13, e * 0.62, 0.125, 0.35 + i * 0.27, { shade: i < 3 ? 0.9 : 0.6, bevel: 0.02 }); o.paso(); for(let r = 0; r < 4; r++) for(let i = 0; i < 4; i++) k.box(iron, r % 2 ? 0.13 : 0.72, 0.085, r % 2 ? 0.72 : 0.13, 3.4 + (r % 2 ? (i - 1.5) * 0.18 : 0), 0.05 + r * 0.088, 1.9 + (r % 2 ? 0 : (i - 1.5) * 0.18), { shade: k.R(0.6, 0.9), bevel: 0.02 }); o.paso()
        // la carbonera: un túmulo de tierra sobre la leña
        const dome = new THREE.SphereGeometry(1.75, 40, 18, 0, PI * 2, 0, PI / 2), p = dome.attributes.position; for(let i = 0; i < p.count; i++) { const q = 1 + Math.sin(p.getX(i) * 3.1 + p.getZ(i) * 2.3) * 0.045 + Math.sin(p.getY(i) * 7 + p.getX(i) * 5) * 0.025; p.setXYZ(i, p.getX(i) * q, p.getY(i) * 0.86 * q - 0.05, p.getZ(i) * q) } dome.computeVertexNormals(); { const u = dome.attributes.uv; for(let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getZ(i)), arc = Math.atan2(l, p.getY(i) + 0.05) * 1.75; u.setXY(i, p.getX(i) / (l || 1) * arc, p.getZ(i) / (l || 1) * arc) } } k.put(stuff('soil'), dome, -5.3, 0, 0.6, { shade: 0.72, uv: { x: 0.7, y: 0.7 } }); for(let i = 0; i < 15; i++) { const a = i / 15 * PI * 2; k.log(stuff('log_side'), [-5.3 + Math.cos(a) * 1.92, 0.05, 0.6 + Math.sin(a) * 1.92], [-5.3 + Math.cos(a) * 1.35, 0.62, 0.6 + Math.sin(a) * 1.35], 0.07, { sides: 8, shade: 0.7 }) } k.log(stuff('log_side'), [-5.3, 1.2, 0.6], [-5.3, 1.72, 0.6], 0.16, { sides: 10, shade: 0.4 }); o.paso(); for(let r = 0; r < 4; r++) for(let i = 0; i < 8 - r; i++) k.log(stuff('log_side'), [-6.3, 0.12 + r * 0.2, -2.4 + (i + r * 0.5) * 0.24 - 1], [-5.2, 0.12 + r * 0.2, -2.4 + (i + r * 0.5) * 0.24 - 1], 0.115, { sides: 9 }); o.paso()
        // el mineral, rojo, junto al andamio
        o.cada(4, () => { for(let i = 0; i < 7; i++) { const a = k.R(0, 6.28), d = Math.sqrt(k.rand()) * 1.0, s = k.R(0.16, 0.36); k.stone(stuff('rock'), s * 1.2, s, s, 5.2 + Math.cos(a) * d, Math.max(0.06, 0.42 * (1 - d)), -0.6 + Math.sin(a) * d, { shade: k.R(0.75, 1.15), tint: [0.72, 0.36, 0.27] }) } })
        o.carbon(-3.2, -4.3, 1.15, 0.7); x.suelo('ob_quemado', -0.4, 0.4, 5.2, 0.022, 0.8)
        x.solido(0, -2.2, 1.85, 1.85); x.solido(3.9, -3.1, 1.1, 0.5, 1.4); x.solido(3.4, 1.9, 0.42, 0.42, 0.36); x.redondo(-5.3, 0.6, 1.6, 1.4); x.redondo(5.2, -0.6, 0.9, 0.45); x.redondo(-3.2, -4.3, 0.8, 0.55); x.solido(-5.75, -2.6, 0.6, 1, 0.8); for(const a of [-1.3, 1.3]) for(const b of [-4.6, -6.2]) x.redondo(a, b, 0.13)
        x.brasa(0, 0.95, -1.15, 1.18, 1.35, 0); x.brasa(0, 0.135, 0.25, 0.16, 1.2, -PI / 2, 0.8); x.fuego(0, 5.55, -2.2, 1.5, 1.25); x.humo(0, 6.2, -2.2, 1.5); x.humo(-5.3, 1.75, 0.6, 0.55)
        const rods = [0, 1].map(i => { const g = new THREE.Group(), q = new Mason(9); q.box(wood, 0.95, 0.09, 0.95, 0, 0, 0, { shade: 0.8 }); q.build(g, { distance: 0 }); return x.vivo(g, 3.3 + i * 1.15, 1.45, -3.1, 0.78) }); x.anima((t, on) => rods.forEach((g, i) => { g.position.y = 1.5 + Math.sin(t * 1.5 + i * PI) * 0.16 * on }))
        // la calera: hornillo redondo de piedra donde se cuece la caliza, y el cemento ya molido en sacos
        const cx = 4.9, cz = 4.5; for(let r = 0; r < 8; r++) { const y = 0.12 + r * 0.24, R = 0.98 - Math.max(0, r - 2) * 0.075, n = 15; for(let i = 0; i < n; i++) { const a = (i + (r % 2) * 0.5) / n * PI * 2, d = Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))); if(r < 3 && d < 0.4) continue; k.box(stuff('ob_caliza'), 0.3, 0.226, PI * 2 * R / n - 0.012, cx + Math.cos(a) * R, y, cz + Math.sin(a) * R, { ry: -a, shade: k.R(0.62, 1) * (r > 5 ? 0.6 : 1), bevel: 0.03 }) } o.paso() } k.box(stuff('ob_caliza'), 0.36, 0.2, 0.95, cx - 0.98, 0.82, cz, { shade: 0.6, bevel: 0.03 }); k.put(stuff('rock'), new THREE.CylinderGeometry(0.62, 0.62, 0.05, 20), cx, 1.8, cz, { shade: 0.3 }); o.paso()
        x.brasa(cx - 0.55, 0.36, cz, 0.62, 0.66, 0, 1, -PI / 2); x.humo(cx, 2.05, cz, 0.7); x.redondo(cx, cz, 1.05, 1.9); { const S = [pieza('saco0'), pieza('saco1')], jute = stuff('canvas'); if(S[0]) for(let i = 0; i < 9; i++) k.put(jute, S[i % 2], 2.75 + (i % 3) * 0.47, 0.075 + Math.floor(i / 3) * 0.145, 6.0 + k.R(-0.03, 0.03), { ry: PI / 2 + k.R(-0.07, 0.07), uv: { x: 1, y: 1 }, tint: [0.84, 0.76, 0.6] }); x.solido(3.22, 6.0, 0.75, 0.36, 0.5); o.paso() }
        x.puesto('cemento', cx - 1.75, cz, PI / 2, 'cavar2', 'pala'); x.puesto('cemento', cx - 1.5, cz + 1.0, PI * 0.8, 'coger', null)
        x.puesto('lingote', 0, 2.75, PI, 'cavar', 'pala'); x.puesto('lingote', -1.7, 0.9, PI * 0.72, 'rastrillar', 'rastrillo'); x.puesto('lingote', 3.9, -2.1, PI, 'empujar', null); x.puesto('carbon', -4.1, 2.35, PI * 1.25, 'cavar2', 'pala'); x.puesto('carbon', -3.3, 0.2, -PI / 2, 'cavar', 'pala'); x.puesto('carbon', -4.4, -2.6, -PI / 2, 'cortar', 'hacha')
    },
    fragua(o, x)
    {
        const { k } = o, iron = stuff('ob_forja'), wood = stuff('ob_aserrada'), brick = stuff('ladrillo_viejo'), stone = stuff('stone'), W = 3.7, D = 2.9
        // paredes de mampostería por detrás y a los lados; el frente, abierto
        for(let r = 0; r < 9; r++) { const y = r * 0.29; k.at(-W, y, -D, 0, () => k.wall(stone, W * 2, 0.3, 0.4, { course: 0.29 })); for(const e of [-1, 1]) k.at(e * W, y, -D, -PI / 2, () => k.wall(stone, D * 2 - 0.4, 0.3, 0.4, { course: 0.29, holes: [[2.1, 3.3, 1 - y, 1.9 - y]] })); o.paso() }
        for(const a of [-W, -1.2, 1.2, W]) { o.pie(a, D - 0.3, 2.62); o.paso() } for(const b of [D - 0.3, -D]) { o.viga([-W - 0.4, 2.68, b], [W + 0.4, 2.68, b], 0.18); o.paso() } for(const a of [-W, 0, W]) { o.viga([a, 2.76, -D - 0.2], [a, 2.76, D], 0.15); o.viga([a, 2.8, 0], [a, 4.3, 0], 0.13); o.paso() } o.viga([-W - 0.5, 4.32, 0], [W + 0.5, 4.32, 0], 0.13)
        o.faldon(-W - 0.5, W + 0.5, 0, 4.36, -D - 0.6, 2.5, { vigas: 6 }); o.faldon(-W - 0.5, W + 0.5, 0, 4.36, D + 0.6, 2.5, { vigas: 6 })
        // hogar de ladrillo con campana y chimenea
        k.box(brick, 1.7, 0.82, 1.25, -1.3, 0.41, -2.0, { bevel: 0.02, shade: 0.8, scale: 0.6 }); k.box(brick, 1.7, 0.16, 0.16, -1.3, 0.9, -1.45, { shade: 0.7, scale: 0.6 }); for(const e of [-0.77, 0.77]) k.box(brick, 0.16, 0.16, 1.2, -1.3 + e, 0.9, -2.0, { shade: 0.7, scale: 0.6 }); o.paso(); k.put(iron, new THREE.CylinderGeometry(0.32, 1.12, 0.95, 4, 1, true).rotateY(PI / 4), -1.3, 2.25, -2.05, { shade: 0.6 }); for(const e of [-0.72, 0.72]) k.log(iron, [-1.3 + e, 0.95, -1.5], [-1.3 + e, 1.8, -1.5], 0.022, { taper: 1 }); o.paso(); for(let r = 0; r < 11; r++) { for(let s = 0; s < 4; s++) k.at(-1.3, 2.75 + r * 0.24, -2.1, s * PI / 2, () => { for(let i = 0; i < 2; i++) k.box(brick, 0.3, 0.225, 0.16, -0.17 + i * 0.32 + (r % 2 ? 0.02 : -0.02), 0, 0.24, { shade: k.R(0.7, 1.05), bevel: 0.01, scale: 0.7 }) }); o.paso() }
        // yunque sobre su tocón
        const ax = 0.35, az = -0.55; k.log(stuff('log_side'), [ax, 0, az], [ax, 0.52, az], 0.29, { sides: 16, taper: 0.97 }); k.log(stuff('log_end'), [ax, 0.52, az], [ax, 0.53, az], 0.28, { sides: 16, taper: 1 }); k.box(iron, 0.34, 0.07, 0.24, ax, 0.565, az, { bevel: 0.02 }); k.box(iron, 0.2, 0.12, 0.13, ax, 0.65, az, { bevel: 0.03 }); k.box(iron, 0.44, 0.11, 0.14, ax + 0.03, 0.76, az, { bevel: 0.014, shade: 1.4 }); k.put(iron, new THREE.ConeGeometry(0.062, 0.3, 16).rotateZ(PI / 2), ax - 0.33, 0.765, az, { shade: 1.4 }); o.paso()
        // banco con tornillo, clavos y herramienta colgada
        k.box(wood, 2.2, 0.09, 0.62, 2.35, 0.86, -2.35, { shade: 0.7 }); for(const e of [-0.95, 0.95]) for(const f of [-0.2, 0.2]) k.box(wood, 0.1, 0.84, 0.1, 2.35 + e, 0.42, -2.35 + f, { shade: 0.65 }); k.box(iron, 0.16, 0.24, 0.12, 1.65, 1.0, -2.08, { bevel: 0.02 }); k.log(iron, [1.52, 1.0, -1.96], [1.78, 1.0, -1.96], 0.012, { taper: 1 }); o.paso(); for(let i = 0; i < 26; i++) { const a = k.R(0, 6.28), q = 2.7 + k.R(-0.3, 0.3), z = -2.35 + k.R(-0.15, 0.15); k.box(iron, 0.012, 0.012, 0.13, q, 0.915 + k.R(0, 0.02), z, { ry: a, shade: 1.3, bevel: 0.002 }); k.box(iron, 0.03, 0.02, 0.03, q - Math.sin(a) * 0.065, 0.918, z - Math.cos(a) * 0.065, { ry: a, shade: 1.3, bevel: 0.004 }) } k.box(wood, 2.4, 0.08, 0.06, 2.2, 1.75, -2.66, { shade: 0.6 }); for(let i = 0; i < 9; i++) { const a = 1.2 + i * 0.25, L = k.R(0.4, 0.72); for(const e of [-0.018, 0.018]) k.log(iron, [a + e, 1.72, -2.6], [a - e * 2, 1.72 - L, -2.6], 0.008, { taper: 1, sides: 6 }) } o.paso()
        o.barril(1.35, -0.9, 0.31, 0.8); k.put(new THREE.MeshStandardNodeMaterial({ color: '#141a1c', roughness: 0.08, metalness: 0.2, vertexColors: true }), new THREE.CircleGeometry(0.29, 22).rotateX(-PI / 2), 1.35, 0.7, -0.9); o.barril(3.1, -1.1, 0.24, 0.55); o.paso()
        // carriles acabados, en su pila, y lingotes que esperan
        for(let r = 0; r < 3; r++) for(let i = 0; i < 6 - r; i++) { const a = 5.6 + (i + r * 0.5) * 0.15 - 0.4, y = 0.16 + r * 0.155; k.box(iron, 0.12, 0.016, 5.4, a, y - 0.065, 0.2, { bevel: 0.003, shade: 1.1 }); k.box(iron, 0.016, 0.11, 5.4, a, y, 0.2, { bevel: 0.003, shade: 1.1 }); k.box(iron, 0.062, 0.032, 5.4, a, y + 0.06, 0.2, { bevel: 0.007, shade: 1.5 }) } for(const z of [-1.8, 0.2, 2.2]) k.box(wood, 1.2, 0.09, 0.13, 5.6, 0.045, z, { shade: 0.65 }); o.paso(); for(let r = 0; r < 3; r++) for(let i = 0; i < 4; i++) k.box(iron, 0.7, 0.085, 0.13, -2.9, 0.05 + r * 0.09, 1.5 + (i - 1.5) * 0.17, { shade: k.R(0.6, 0.9), bevel: 0.02 }); o.paso()
        o.carbon(-2.95, -0.9, 0.62, 0.36); x.suelo('ob_quemado', 0, -0.2, 3.6, 0.02, 0.8)
        x.solido(0, -D, W + 0.2, 0.22, 2.7); for(const e of [-1, 1]) x.solido(e * W, -0.2, 0.22, D - 0.2, 2.7); x.solido(-1.3, -2.0, 0.88, 0.66, 1.0); x.redondo(ax, az, 0.32, 0.8); x.solido(2.35, -2.35, 1.12, 0.33, 0.9); x.redondo(1.35, -0.9, 0.33, 0.8); x.redondo(3.1, -1.1, 0.26, 0.55); x.solido(5.6, 0.2, 0.5, 2.7, 0.55); x.solido(-2.9, 1.5, 0.38, 0.36, 0.3); for(const a of [-1.2, 1.2]) x.redondo(a, D - 0.3, 0.14)
        x.brasa(-1.3, 0.93, -1.98, 1.3, 0.9, -PI / 2); x.fuego(-1.3, 0.9, -1.98, 0.75, 0.7); x.humo(-1.3, 5.5, -2.1, 0.8)
        // fuelle de cuero, que respira
        const lung = new THREE.Group(), q = new Mason(11); q.at(0, 0, 0, 0, () => { const s = new THREE.Shape(); s.moveTo(-0.38, -0.55); s.quadraticCurveTo(-0.44, 0.25, -0.07, 0.7); s.lineTo(0.07, 0.7); s.quadraticCurveTo(0.44, 0.25, 0.38, -0.55); s.closePath(); for(const [y, d, m] of [[-0.2, 0.05, wood], [0.18, 0.05, wood], [-0.15, 0.33, stuff('cuero')]]) { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).rotateX(PI / 2); g.scale(m === wood ? 1 : 0.96, 1, m === wood ? 1 : 0.97); q.put(m, g, 0, y + d, 0, { shade: m === wood ? 0.75 : 0.9, tint: m === wood ? null : [0.5, 0.31, 0.19] }) } }); q.build(lung, { distance: 0 }); x.vivo(lung, -2.75, 1.05, -2.1, 0.55).rotation.y = PI / 2; x.anima((t, on) => { lung.scale.y = 0.75 + (0.5 + 0.5 * Math.sin(t * 1.9)) * 0.42 * on })
        x.puesto('carril', ax, az + 0.62, PI, 'clavar', 'martillo'); x.puesto('carril', ax + 0.62, az + 0.2, -PI / 2, 'clavar2', 'martillo'); x.puesto('carril', -1.3, -1.0, PI, 'rastrillar', 'rastrillo'); x.puesto('clavos', 1.75, -1.6, PI, 'clavar2', 'martillo'); x.puesto('clavos', 2.8, -1.6, PI, 'clavar', 'martillo')
    },
}

export class Talleres
{
    constructor({ scene, colliders, player, vida, gente, trabajos, tierras, vapour })
    {
        Object.assign(this, { scene, colliders, player, vida, gente, trabajos, tierras, vapour }); this.hour = null; this.shift = {}; this.clock = 0; this.crews = new Map()
        this.list = TALLERES.map(t => ({ ...t, ...TALLER[t.id], c: Math.cos(t.rot), s: Math.sin(t.rot), y: 0, puestos: [], solids: [], anims: [], humos: [], extra: [], shown: -1, on: 0 }))
    }
    at(t, x, z) { return { x: t.x + x * t.c + z * t.s, z: t.z - x * t.s + z * t.c } }
    get(id) { return this.list.find(t => t.id === id) }
    state(id) { return this.vida.talleres[id] ?? null }
    isOpen(id) { return (this.state(id)?.[0] ?? 0) >= 1 }

    load(flame, noise)
    {
        this.ember = new THREE.MeshStandardNodeMaterial({ color: '#120604', roughness: 1 }); { const p = uv(), n = texture(noise, p.mul(3.1)).r, q = texture(noise, vec2(p.x.mul(0.6), p.y.mul(0.6).add(time.mul(0.04)))).r; this.ember.emissiveNode = mix(color('#8a1604'), color('#ffa648'), smoothstep(0.25, 0.75, q.mul(0.45).add(n.mul(0.55)))).mul(float(1.7).add(time.mul(2.3).sin().mul(0.15))); this.ember.side = THREE.DoubleSide }
        this.list.forEach((t, i) =>
        {
            const g = t.group = new THREE.Group(); g.position.set(t.x, 0, t.z); g.rotation.y = t.rot; this.scene.add(g); const o = new Obrador(400 + i), add = (m, late = 1) => { m.userData.at = late; m.userData.managed = true; m.traverse(q => { if(q.isMesh) { q.castShadow = q.receiveShadow = true; q.userData.managed = true } }); g.add(m); t.extra.push(m); return m }
            PLANOS[t.id](o, {
                suelo: (n, x, z, r, y, scale = 0.55) => { const c = new THREE.CircleGeometry(r, 56), p = c.attributes.position, u = c.attributes.uv; for(let k = 0; k < p.count; k++) { const a = Math.atan2(p.getY(k), p.getX(k)), q = 1 + Math.sin(a * 3 + r) * 0.08 + Math.sin(a * 7 + x) * 0.04; p.setXYZ(k, p.getX(k) * q, 0, p.getY(k) * q); u.setXY(k, p.getX(k), p.getZ(k)) } c.setIndex([...c.index.array].reverse()); c.computeVertexNormals(); const m = new THREE.Mesh(c, suelto(n, { scale })); m.position.set(x, y, z); add(m, 0.4).castShadow = false },
                monton: (n, x, z, r, h, scale) => { const m = new THREE.Mesh(monton(r, h, x + z), suelto(n, { scale, tint: n === 'st_carbon' ? '#777777' : '#ffffff' })); m.position.set(x, 0, z); add(m, 0.8) },
                solido: (x, z, hw, hd, top) => { const b = { ...this.at(t, x, z), hw, hd, rot: t.rot, off: true, ...(top ? { top } : {}) }; t.solids.push(b); this.colliders.boxes.push(b) }, redondo: (x, z, r, top) => { const b = { ...this.at(t, x, z), r, off: true, ...(top ? { top } : {}) }; t.solids.push(b); this.colliders.circles.push(b) },
                vivo: (m, x, y, z, late = 0.86) => { m.position.set(x, y, z); return add(m, late) }, anima: (fn) => t.anims.push(fn), humo: (x, y, z, s) => t.humos.push({ ...this.at(t, x, z), y, s, clock: Math.random() }),
                brasa: (x, y, z, w, d, rx, late = 1, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.ember); m.position.set(x, y, z); m.rotation.x = rx; m.rotation.y = ry; m.userData.lumbre = true; add(m, late).castShadow = false }, fuego: (x, y, z, w, h) => { for(const a of [0, 1.05, 2.1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flame); m.position.set(x, y + h * 0.46, z); m.rotation.y = a; m.renderOrder = 6; m.userData.lumbre = true; add(m, 1).castShadow = m.receiveShadow = false } },
                puesto: (que, x, z, rot, clip, tool) => t.puestos.push({ que, ...this.at(t, x, z), rot: rot + t.rot, clip, tool }),
            })
            // la obra: las mallas, por pasos
            t.meshes = o.k.build(g, { distance: 0 }); const mats = t.meshes.map(m => m.material); t.marks = o.marks.map(w => mats.map(m => w.get(m) ?? 0)); t.marks.push(t.meshes.map(m => m.geometry.index.count)); for(const m of t.meshes) m.userData.managed = true
            // cartel en la entrada
            const T = this.tierras, face = (b, sub, bg) => new THREE.MeshStandardNodeMaterial({ map: signTexture(b, { width: 512, height: 232, bg, fg: '#f6e7c4', font: `${b.length > 11 ? 44 : 60}px Rye, Georgia, serif`, sub }), roughness: 0.8 }); t.faces = [face(t.nombre.toUpperCase(), 'SOLAR PREPARADO', '#6a4a2c'), face(t.nombre.toUpperCase(), 'TU TALLER', '#3c5a34')]
            const q = new THREE.Group(), a = new THREE.Mesh(T.frame, T.wood), b = t.board = new THREE.Mesh(T.board, t.faces[0]), c = t.board2 = new THREE.Mesh(T.board, t.faces[0]); c.rotation.y = PI; a.castShadow = a.receiveShadow = true; q.add(a, b, c); const s = t.sign = this.at(t, 4.6, 6.2); q.position.set(s.x, 0, s.z); q.rotation.y = t.rot; this.scene.add(q); t.signGroup = q; this.colliders.boxes.push({ ...s, hw: 0.7, hd: 0.09, rot: t.rot, h: 1.75 })
        }); this.ready = true; this.sync()
    }
    sync()
    {
        if(!this.ready) return
        for(const t of this.list) { const p = this.state(t.id), k = p ? p[0] : 0; this.show(t, k); const on = k > 0.25; for(const b of t.solids) b.off = !on; for(const m of [t.board, t.board2]) m.material = t.faces[k >= 1 ? 1 : 0] }
    }
    show(t, k) { const n = k >= 1 ? t.marks.length - 1 : k > 0 ? Math.floor(k * (t.marks.length - 1)) : -1; if(n === t.shown) return; t.shown = n; t.meshes.forEach((m, i) => { const c = n < 0 ? 0 : t.marks[n][i]; m.geometry.setDrawRange(0, c); m.visible = c > 0 }); for(const m of t.extra) m.visible = k >= m.userData.at && k > 0 }

    // ── levantarlos
    // acabado, solo para verlo; lo que devuelve lo deja como estaba
    previa(t) { t.previa = true; t.group.visible = true; this.show(t, 1); return () => { t.previa = false; t.shown = -2; this.show(t, this.state(t.id)?.[0] ?? 0) } }
    order(id, n) { const t = this.get(id); if(this.state(id)) return null; if(!this.vida.pay(t.dinero)) return `Hacen falta ${t.dinero} $`; this.vida.talleres[id] = [0.005, n]; this.vida.changed?.(); this.sync(); return n ? `La cuadrilla empieza ${t.nombre.toLowerCase()}` : 'Replanteado: acércate al solar y ponte a construir' }
    crewOf(id, n) { const p = this.state(id); if(p) { p[1] = clamp(n, 0, TOPE); this.vida.changed?.() } }
    push(t, dp, wage) { const p = this.state(t.id); dp = Math.min(dp, 1 - p[0]); const no = gastar(this.vida, t.material, dp, wage); if(no) return no; p[0] = Math.min(1, p[0] + dp); if(1 - p[0] < 1e-6) p[0] = 1; return null }
    finish(t) { this.sync(); this.vida.save(); this.onNews?.('taller', t); this.onPay?.(`¡${t.nombre} en marcha! Trabaja en ella con E o pon oficiales con F`) }
    // ── refinar. k: cuántas veces se hace la receta
    make(que, k, wage = 0) { const r = RECETA[que], no = gastar(this.vida, r.de, k, wage); if(no) return no; this.vida.acopio[que] += r.da * k; return null }
    // cuántos oficiales: { que: n }
    hire(que, n) { const v = this.vida; v.oficiales[que] = clamp((v.oficiales[que] ?? 0) + n, 0, TOPE); if(!v.oficiales[que]) delete v.oficiales[que]; v.changed?.() }
    clockTo(hour)
    {
        const was = this.hour; this.hour = hour; if(was === null || !this.ready) return; const passed = (hour - was + 24) % 24; if(passed <= 0 || passed > 13) return; const v = this.vida
        for(const t of this.list)
        {
            const p = this.state(t.id); if(!p) continue
            if(p[0] < 1) { let stop = null; for(let left = passed, h = was; left > 1e-6 && p[1] && p[0] < 1; ) { const step = Math.min(0.05, left); left -= step; h = (h + step) % 24; if(h < HORAS[0] || h > HORAS[1]) continue; stop = this.push(t, step * rinde(p[1]) / (t.turnos * TURNO), step / TURNO * JORNAL * p[1]); if(stop) break } if(stop && t.short !== stop) this.onPay?.(`${t.nombre}: la obra se para, falta ${stop}`); t.short = stop; this.show(t, p[0]); if(p[0] > 0.25 && t.solids[0]?.off) this.sync(); if(p[0] >= 1) this.finish(t); continue }
            for(const [que, r] of Object.entries(RECETA)) if(r.taller === t.id && v.oficiales[que])
            {
                const n = v.oficiales[que]; let stop = null, hours = 0; for(let left = passed, h = was; left > 1e-6; ) { const step = Math.min(0.1, left); left -= step; h = (h + step) % 24; if(h >= HORAS[0] && h <= HORAS[1]) hours += step }
                if(!hours) continue; const k = hours / TURNO * r.turno * rinde(n) / r.da; stop = this.make(que, k, hours / TURNO * JORNAL * n); (t.lack ??= {}); if(stop && t.lack[que] !== stop) this.onPay?.(`${t.nombre}: falta ${stop} para ${r.hacer.toLowerCase()}`); t.lack[que] = stop; if(!stop) v.changed?.()
            }
        }
    }

    // ── a mano
    workAt(p) { return this.ready ? this.list.find(t => { const q = this.state(t.id); return q && q[0] < 1 && Math.hypot(t.x - p.x, t.z - p.z) < 8.5 }) ?? null : null }
    hit(t) { const no = this.push(t, 0.12 / t.turnos, 0); if(no) return no; this.vida.changed?.(); const p = this.state(t.id); this.show(t, p[0]); if(p[0] > 0.25 && t.solids[0]?.off) this.sync(); if(p[0] >= 1) { this.finish(t); return 'fin' } return null }
    benchAt(p) { if(!this.ready) return null; let best = null, m = 1.25; for(const t of this.list) if(this.isOpen(t.id) && Math.hypot(t.x - p.x, t.z - p.z) < 10) for(const q of t.puestos) { const d = Math.hypot(q.x - p.x, q.z - p.z); if(d < m) { m = d; best = { ...q, t } } } return best }
    // el taller en el que se está, para poner gente
    here(p) { return this.ready ? this.list.find(t => this.isOpen(t.id) && Math.hypot(t.x - p.x, t.z - p.z) < 8) ?? null : null }
    action(open) { if(!this.ready || this.player.aboard) return null; const p = this.player.position, t = this.list.find(q => Math.hypot(q.sign.x - p.x, q.sign.z - p.z) < 1.8); return t ? { label: this.isOpen(t.id) ? 'Llevar el taller' : this.state(t.id) ? 'Ver cómo va la obra' : `Levantar ${t.id === 'horno' || t.id === 'aserradero' ? 'el' : 'la'} ${t.nombre.toLowerCase()}`, run: () => open.view({ kind: 'taller', taller: t }) } : null }

    update(dt, eye, seen, hour)
    {
        if(!this.ready) return; this.clock += dt
        for(const t of this.list)
        {
            const d = Math.hypot(t.x - eye.x, t.z - eye.z), p = this.state(t.id); t.group.visible = t.previa || d < 260 && !!p; t.signGroup.visible = d < 140; const mine = this.trabajos.work?.t2 === t, shift = hour >= HORAS[0] && hour <= HORAS[1], run = p?.[0] >= 1 && (mine || shift && Object.entries(this.vida.oficiales).some(([q, n]) => n && RECETA[q].taller === t.id && !t.lack?.[q]))
            t.on += ((run ? 1 : 0) - t.on) * Math.min(1, dt * 0.8); if(d > 130) { for(const c of this.crews.get(t.id) ?? []) c.placed = false; continue }
            for(const m of [...t.meshes, ...t.extra]) if(m.isMesh) m.castShadow = d < 60 && !m.userData.lumbre; for(const m of t.extra) if(m.userData.lumbre) m.visible = p?.[0] >= 1 && t.on > 0.1
            if(p?.[0] >= 1) { for(const fn of t.anims) fn(this.clock, t.on, dt); if(t.on > 0.2 && this.vapour) for(const h of t.humos) if((h.clock -= dt) < 0) { h.clock = 0.13 / t.on; this.vapour.emit(h.x + R(-0.1, 0.1), h.y, h.z + R(-0.1, 0.1), R(-0.15, 0.15), 0.9 + h.s * 0.5, R(-0.15, 0.15), { life: 5, size: 0.35 * h.s + 0.15, grow: 3.4, alpha: 0.42, tone: 0.34, drag: 0.7, rise: 0.7, fade: 1.2 }) } }
            this.people(t, p, dt, eye, seen, shift)
        }
    }
    people(t, p, dt, eye, seen, shift)
    {
        // quién toca: los de la obra, o los oficiales en sus puestos (los que quepan)
        const jobs = []; if(p && p[0] < 1) for(let i = 0; i < Math.min(p[1], 6); i++) jobs.push(null); else if(p) for(const que of Object.keys(RECETA)) { const n = this.vida.oficiales[que] ?? 0, spots = t.puestos.filter(q => q.que === que); for(let i = 0; i < Math.min(n, spots.length); i++) if(!(this.trabajos.work?.bench && Math.hypot(this.trabajos.work.bench.x - spots[i].x, this.trabajos.work.bench.z - spots[i].z) < 0.6)) jobs.push(spots[i]) }
        let c = this.crews.get(t.id); if(!c) this.crews.set(t.id, c = []); while(c.length < jobs.length) c.push(this.gente.obrero(c.length + this.list.indexOf(t) * 3, 'taller' + t.id)); c.length = jobs.length
        c.forEach((w, i) =>
        {
            const job = jobs[i]; if(!shift || t.short || job && t.lack?.[job.que]) { w.placed = false; return }
            let g = job; if(!job) { if(!w.goal || w.rest <= 0) { const a = R(0, 6.28), q = this.at(t, Math.sin(a) * R(4.5, 6), Math.cos(a) * R(4, 5)); w.goal = { ...q, rot: Math.atan2(t.x - q.x, t.z - q.z), clip: ['clavar', 'cavar', 'clavar2', 'serrar', 'cavar2'][Math.floor(Math.random() * 5)] }; w.goal.tool = { clavar: 'martillo', clavar2: 'martillo', cavar: 'pala', cavar2: 'pala', serrar: 'sierra' }[w.goal.clip]; w.rest = R(7, 13) } g = w.goal }
            if(!w.placed) { w.x = g.x; w.z = g.z; w.yaw = g.rot; w.placed = true } if(caminar(w, g, g.clip, dt, g.tool)) { w.rest = (w.rest ?? 0) - dt; if(g.tool === 'martillo') { w.beat = (w.beat ?? Math.random()) - dt; if(w.beat < 0) { w.beat = 0.95 + Math.random() * 0.5; const e = Math.hypot(w.x - eye.x, w.z - eye.z); if(e < 40) this.onBeat?.(e) } } }
            w.y = this.player.terrain(w.x, w.z, 90); w.d = Math.hypot(w.x - eye.x, w.z - eye.z); if(w.d < 80) seen.push(w)
        })
    }
}
