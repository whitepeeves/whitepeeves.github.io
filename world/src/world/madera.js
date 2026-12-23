import * as THREE from 'three/webgpu'
import { materialColor, vertexColor, color } from 'three/tsl'
import { fromLibrary, tex } from './materials.js'
import { worn } from './desgaste.js'
import { day } from './daylight.js'

// Carpintería de campo: postes, tablas y rótulos hechos a mano. Nada es del todo recto ni del todo igual a lo de al lado.
let shared = null
const all = () =>
{
    if(shared) return shared
    const wood = fromLibrary('planks_dark'); wood.color.set('#f2e2cf'); wood.colorNode = worn(materialColor.rgb, 'stone', 1.1); wood.emissiveNode = wood.colorNode.mul(day.ambient).mul(0.1)
    const iron = fromLibrary('iron', { metalness: 0.45 }); iron.color.set('#b7a493'); iron.colorNode = worn(materialColor.rgb, 'iron', 1.2)
    // pintura dada a brocha sobre madera; el color va en los vértices
    const paint = fromLibrary('paint_white'); paint.colorNode = worn(materialColor.rgb.mul(vertexColor().rgb), 'pwood', 0.7)
    const sheet = (name, kind, srgb) => { const t = tex(`m/${name}_${kind}.webp`, srgb); t.flipY = false; return t }
    const [sign, trail] = ['flechas', 'sendas'].map(name => { const m = new THREE.MeshStandardNodeMaterial({ map: sheet(name, 'a', true), normalMap: sheet(name, 'n'), roughness: 0.8 }); m.emissiveNode = materialColor.rgb.mul(color('#e6eefb')).mul(day.ambient).mul(0.12); return m })
    return shared = { wood, iron, paint, sign, trail }
}
export const woodMaterial = () => all().wood, ironMaterial = () => all().iron, paintMaterial = () => all().paint, signMaterial = () => all().sign, trailMaterial = () => all().trail

// pieza a lo largo de y: anillos de una sección que se estrechan y se comban. La veta corre a lo largo, a escala real
function loft(section, L, rand, { from = 0, taper = 1, bend = 0, jitter = 0.0025, point = 0, cuts = [], step = 0.6, smooth = false })
{
    const levels = [...new Set([from, from + L - point, ...cuts, ...Array.from({ length: Math.max(0, Math.ceil(L / step) - 1) }, (_, i) => from + (i + 1) * L / Math.ceil(L / step)).filter(y => cuts.every(c => Math.abs(c - y) > 0.08) && y < from + L - point - 0.05)])].sort((a, b) => a - b)
    const n = section.length, a = rand() * 6.28, u0 = rand(), v0 = rand(), p = [], uv = [], bands = [], normal = [], wob = section.map(() => rand() * 6.28)
    const run = [0]; for(let i = 0; i < n; i++) { const q = section[i], r = section[(i + 1) % n]; run.push(run[i] + Math.hypot(r[0] - q[0], r[1] - q[1])) }
    const at = (j, i) =>
    {
        const y = levels[j], t = (y - from) / L, k = 1 + (taper - 1) * t, b = Math.sin(Math.PI * t) * bend, m = i % n, w = 1 + Math.sin(wob[m] + y * 5) * jitter / 0.06
        return [section[m][0] * k * w + Math.cos(a) * b, y + (cuts.includes(y) ? Math.sin(wob[m] * 3) * 0.009 : 0), section[m][1] * k * w + Math.sin(a) * b]
    }
    const put = (q, u, v, band, nn) => { p.push(...q); uv.push(u0 + u * 0.9, v0 + v * 0.9); bands.push(band); if(smooth) normal.push(...nn) }
    for(let j = 0; j < levels.length - 1; j++) for(let i = 0; i < n; i++)
    {
        const A = at(j, i), B = at(j + 1, i), C = at(j + 1, i + 1), D = at(j, i + 1), mid = (levels[j] + levels[j + 1]) / 2, side = k => { const [x, z] = section[k % n], l = Math.hypot(x, z); return [x / l, 0, z / l] }, N = side(i), M = side(i + 1)
        for(const [q, u, nn] of [[A, run[i], N], [B, run[i], N], [C, run[i + 1], M], [A, run[i], N], [C, run[i + 1], M], [D, run[i + 1], M]]) put(q, u, q[1], mid, nn)
    }
    // testas; la de arriba, en punta de diamante si se pide
    for(const j of [0, levels.length - 1]) for(let i = 0; i < n; i++)
    {
        const top = j > 0, c = [0, 0, 0]; for(let k = 0; k < n; k++) { const q = at(j, k); c[0] += q[0] / n; c[1] += q[1] / n; c[2] += q[2] / n } if(top) c[1] += point
        const A = at(j, i), B = at(j, i + 1); for(const q of top ? [A, c, B] : [A, B, c]) put(q, q[0], q[2], levels[j], [0, top ? 1 : -1, 0])
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    if(smooth) g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); else g.computeVertexNormals()
    g.userData.bands = bands; return g
}
// listón w × d con las aristas matadas
export function timber(w, L, d, rand, options = {})
{
    const b = Math.min(w, d) * 0.12, x = w / 2, z = d / 2
    return loft([[x - b, -z], [-x + b, -z], [-x, -z + b], [-x, z - b], [-x + b, z], [x - b, z], [x, z - b], [x, -z + b]], L, rand, options)
}
// rollizo de radio r0 abajo y r1 arriba
export function round(r0, r1, L, rand, options = {})
{
    return loft(Array.from({ length: 11 }, (_, i) => { const a = -i / 11 * Math.PI * 2, r = r0 * (0.97 + rand() * 0.06); return [Math.cos(a) * r, Math.sin(a) * r] }), L, rand, { taper: r1 / r0, jitter: 0.0015, smooth: true, ...options })
}
// franjas pintadas: pick(altura) da 0 blanco roto o 1 rojo
const COATS = [new THREE.Color('#fbf3df').multiplyScalar(1.25), new THREE.Color('#b8301f').multiplyScalar(1.5)]
export function painted(g, pick)
{
    const c = []; for(const y of g.userData.bands) { const k = COATS[pick(y)]; c.push(k.r, k.g, k.b) }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g
}

// celdas de flechas_a.webp (blender/tex_carteles.py): dos columnas por seis filas. (s, t) de 0 a 1 desde arriba a la izquierda
const cellUV = (cell, s, t, cols = 2, rows = 6) => [(cell % cols + 0.003 + s * 0.994) / cols, (Math.floor(cell / cols) + 0.01 + t * 0.98) / rows]
export function signBoard(cell, w, h, d)
{
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv
    for(let i = 0; i < uv.count; i++) { const s = i >= 16 ? uv.getX(i) : uv.getX(i) * 0.015, [u, v] = cellUV(cell, s, 1 - uv.getY(i)); uv.setXY(i, u, v) }
    return g
}
// tabla en flecha a lo largo de z, con el nombre legible por las dos caras (±x)
export function arrowBoard(cell, L, h, rand, cols, rows)
{
    const k = () => (rand() - 0.5) * 0.02, q = h / 2, d = 0.016, edge = [[k(), -q], [L - 0.1 + k(), -q + k() * 0.4], [L, k()], [L - 0.1 + k(), q + k() * 0.4], [k(), q]], p = [], uv = []
    const put = (x, [z, y], s) => { p.push(x, y, z); uv.push(...cellUV(cell, s, THREE.MathUtils.clamp(0.5 - y / h, 0, 1), cols, rows)) }
    for(const x of [d, -d]) for(let i = 1; i < 4; i++) for(const e of x > 0 ? [edge[0], edge[i + 1], edge[i]] : [edge[0], edge[i], edge[i + 1]]) { const s = THREE.MathUtils.clamp(e[0] / L, 0, 1); put(x, e, x > 0 ? 1 - s : s) }
    for(let i = 0; i < 5; i++) { const a = edge[i], b = edge[(i + 1) % 5]; for(const [x, e, s] of [[d, a, 0.002], [d, b, 0.012], [-d, b, 0.012], [d, a, 0.002], [-d, b, 0.012], [-d, a, 0.002]]) put(x, e, s) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
