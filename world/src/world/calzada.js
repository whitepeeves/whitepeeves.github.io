// Los caminos como obra pública: todas las sendas y calles, partidas en trozos de 8 m, y el firme que lleva cada uno. Aquí van el trazado,
// las cuentas y la altura del piso; lo que se ve y las cuadrillas, en Caminos.js.
import { TRAILS } from './wild.js'
import { buildPaths } from './shapes.js'
import { HAMLETS } from '../config.js'

const CELL = 4, grid = new Map() // casillero: qué rutas pasan cerca de un punto
export const PASO = 8 // metros de cada trozo
// 0, tierra pisada · 1, macadán: grava machacada y apisonada · 2, empedrado de canto · 3, adoquín labrado con bordillo
export const FIRMES = ['Tierra', 'Grava apisonada', 'Empedrado', 'Adoquín']
// Cada trozo se levanta por faenas, una detrás de otra y yendo y viniendo. y: a qué altura queda el suelo al acabarla · gasto y turnos por metro ·
// paso: metros por golpe a mano · da: lo que sale al cavar
const CAVAR = { id: 'cavar', nombre: 'Cavar la caja', hacer: 'Cavar', turnos: 0.028, paso: 0.4, clip: 'cavar', tool: 'pala', sound: 'campo', gasto: {}, da: { piedra: 0.12 } }
const BASE = { id: 'base', nombre: 'Base de grava', hacer: 'Echar la base de grava', turnos: 0.014, paso: 0.75, clip: 'cavar2', tool: 'pala', sound: 'campo', gasto: { grava: 0.8 } }
const PISAR = { id: 'pison', nombre: 'Apisonar', hacer: 'Apisonar', turnos: 0.014, paso: 0.55, clip: 'apisonar', tool: 'pison', sound: 'pison', gasto: {} }
export const FAENAS = [[],
    [{ ...CAVAR, y: -0.2 }, { id: 'ripio', nombre: 'Piedra gruesa', hacer: 'Echar piedra gruesa', y: -0.07, turnos: 0.016, paso: 0.6, clip: 'cavar2', tool: 'pala', sound: 'campo', gasto: { piedra: 0.7 } }, { ...BASE, id: 'recebo', nombre: 'Grava fina', hacer: 'Extender la grava', y: 0.05, clip: 'rastrillar', tool: 'rastrillo', gasto: { grava: 1 } }, { ...PISAR, y: 0.04 }],
    [{ ...CAVAR, y: -0.27 }, { ...BASE, y: -0.12 }, { ...PISAR, y: -0.15 }, { id: 'arena', nombre: 'Cama de arena', hacer: 'Extender la arena', y: -0.09, turnos: 0.01, paso: 0.75, clip: 'rastrillar', tool: 'rastrillo', sound: 'campo', gasto: { arena: 0.6 } }, { id: 'cantos', nombre: 'Colocar los cantos', hacer: 'Colocar cantos', y: 0.045, turnos: 0.035, paso: 0.3, clip: 'plantar', tool: null, sound: 'piedra', gasto: { piedra: 1.2 } }, { ...PISAR, id: 'recebar', nombre: 'Recebar y apisonar', hacer: 'Recebar con arena', y: 0.05, gasto: { arena: 0.25 } }],
    [{ ...CAVAR, y: -0.3 }, { ...BASE, y: -0.14 }, { ...PISAR, y: -0.17 }, { id: 'bordillo', nombre: 'Poner los bordillos', hacer: 'Poner bordillos', y: -0.17, turnos: 0.02, paso: 0.48, clip: 'clavar2', tool: 'maceta', sound: 'piedra', gasto: { labrada: 0.5 } }, { id: 'mortero', nombre: 'Cama de mortero', hacer: 'Extender el mortero', y: -0.105, turnos: 0.018, paso: 0.55, clip: 'rastrillar', tool: 'azada', sound: 'campo', gasto: { cemento: 0.4, arena: 0.6 } }, { id: 'adoquin', nombre: 'Colocar los adoquines', hacer: 'Colocar adoquines', y: 0.05, turnos: 0.045, paso: 0.28, clip: 'clavar2', tool: 'maceta', sound: 'piedra', gasto: { labrada: 1.1 } }, { id: 'lechada', nombre: 'Rejuntar y barrer', hacer: 'Rejuntar', y: 0.06, turnos: 0.016, paso: 0.6, clip: 'rastrillar', tool: 'escoba', sound: 'campo', gasto: { cemento: 0.15, arena: 0.15 } }],
]
// de dónde se viene: donde ya había grava, la piedra de la base se aprovecha
export const gasta = (to, f, de) => { const g = FAENAS[to][f].gasto; return de && FAENAS[to][f].id === 'base' ? { grava: g.grava * 0.35 } : g }
export const ALTO = [0, 0.05, 0.075, 0.085] // lo que levanta el firme por el centro
const slug = (t) => t.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase().slice(0, 24)

// se traza una vez, cuando ya se ha cargado el terreno (las sendas vienen con él)
export const RUTAS = []
export let TOTAL = 0
export function traza()
{
    if(RUTAS.length || globalThis.__ISLA) return; /* en la isla enorme las obras de caminos aún no existen */ const out = RUTAS, add = (id, name, points, r) =>
    {
        // a metro justo, con lo andado en cada punto
        const pts = [], seg = []; for(let i = 1; i < points.length; i++) seg.push(Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); const L = seg.reduce((a, b) => a + b, 0); if(L < 6) return
        const n = Math.max(1, Math.round(L)); let i = 0, run = 0; for(let k = 0; k <= n; k++) { const s = L * k / n; while(i < seg.length - 1 && run + seg[i] < s) run += seg[i++]; const t = Math.min(1, (s - run) / (seg[i] || 1)), a = points[i], b = points[i + 1]; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) }
        out.push({ id, name, r, ancho: Math.max(1.15, r + 0.1), pts, largo: n, trozos: Math.max(1, Math.round(n / PASO)), k: out.length })
    }
    for(const t of TRAILS) add(slug(t.name), t.name, t.points, t.r)
    // las calles no tienen nombre: el del pueblo más próximo
    const seen = {}; buildPaths().forEach((p) => { const m = p.points[p.points.length >> 1]; let best = null, d = 1e9; for(const h of [{ name: 'el Refugio', x: 0, z: 0 }, ...HAMLETS]) { const e = Math.hypot(h.x - m[0], h.z - m[1]); if(e < d) { d = e; best = h.name } } seen[best] = (seen[best] ?? 0) + 1; add('c' + [p.points[0], p.points.at(-1)].flat().map(v => Math.round(v)).join('_').replace(/-/g, 'm'), `Calle ${seen[best]} de ${best}`, p.points, p.r) })
    TOTAL = RUTAS.reduce((s, r) => s + r.largo, 0)
    for(const r of RUTAS) r.pts.forEach(([x, z], i) => { const k = Math.round(x / CELL) * 8192 + Math.round(z / CELL); let l = grid.get(k); if(!l) grid.set(k, l = []); l.push(r.k, i) })
}

// punto a s metros del principio y su dirección
export function punto(r, s, out = {})
{
    const P = r.pts, k = Math.min(r.largo - 1e-4, Math.max(0, s)), i = Math.floor(k), t = k - i, a = P[i], b = P[i + 1], p = P[Math.max(0, i - 1)], q = P[Math.min(r.largo, i + 2)]
    let tx = (b[0] - p[0]) * (1 - t) + (q[0] - a[0]) * t, tz = (b[1] - p[1]) * (1 - t) + (q[1] - a[1]) * t; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.tx = tx; out.tz = tz; return out
}
// de qué metro a qué metro va un trozo
export const tramo = (r, i) => [r.largo * i / r.trozos, r.largo * (i + 1) / r.trozos]

// llama a fn(ruta, metro, distancia²) con cada punto a menos de unos 5 m
export function vecinos(x, z, fn) { const i = Math.round(x / CELL), j = Math.round(z / CELL); for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) { const l = grid.get((i + a) * 8192 + j + b); if(l) for(let q = 0; q < l.length; q += 2) { const r = RUTAS[l[q]], p = r.pts[l[q + 1]]; fn(r, l[q + 1], (p[0] - x) ** 2 + (p[1] - z) ** 2) } } }

// guardado: «12x3,40x0» son doce trozos de adoquín y cuarenta de tierra
export const escribe = (l) => { const out = []; for(let i = 0; i < l.length;) { let n = 1; while(l[i + n] === l[i]) n++; out.push(n + 'x' + l[i]); i += n } return out.join() }
export const lee = (t, n) => { const l = []; for(const q of String(t).split(',')) { const [c, v] = q.split('x').map(Number); if(!(c > 0 && v >= 0 && v <= 3)) return null; for(let i = 0; i < c && l.length < n; i++) l.push(v) } while(l.length < n) l.push(0); return l }
