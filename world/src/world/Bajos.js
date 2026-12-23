import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fromLibrary } from './materials.js'

// Los bajos del tren: lo que va entre las ruedas y la caja, para que no se vea el campo a través.
// Bastidor de chapa, traviesas, zapatas y timonería de freno, balancines, bogies, cajas de baterías, depósitos y tubería.
// Medidas en metros sobre el eje del vehículo: x adelante, y desde el suelo (el carril está a 0,30), z a la derecha.
let mats = null
const materials = () =>
{
    if(mats) return mats
    const grime = fromLibrary('st_rust'); grime.color.set('#4b443e'); grime.metalness = 0.25; grime.name = 'bajos'
    const black = fromLibrary('st_paint'); black.color.set('#26272a'); black.metalness = 0.35; black.name = 'bajos_negro'
    grime.userData.snow = black.userData.snow = 'coach'
    return mats = { grime, black }
}

class Kit
{
    constructor() { this.parts = { grime: [], black: [] } }
    push(g, mat = 'grime') { const f = g.index ? g.toNonIndexed() : g; for(const k of Object.keys(f.attributes)) if(!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k); this.parts[mat].push(f); return this }
    // caja por sus límites
    box(x0, x1, y0, y1, z0, z1, mat) { return this.push(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mat) }
    both(x0, x1, y0, y1, z0, z1, mat) { return this.box(x0, x1, y0, y1, z0, z1, mat).box(x0, x1, y0, y1, -z1, -z0, mat) }
    // chapa recortada en el plano xy
    plate(points, z, t, mat) { return this.push(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: t, bevelEnabled: false }).translate(0, 0, z - t / 2), mat) }
    plates(points, z, t, mat) { return this.plate(points, z, t, mat).plate(points, -z, t, mat) }
    cyl(axis, x, y, z, r, l, mat, n = 14) { const g = new THREE.CylinderGeometry(r, r, l, n); if(axis === 'x') g.rotateZ(Math.PI / 2); if(axis === 'z') g.rotateX(Math.PI / 2); return this.push(g.translate(x, y, z), mat) }
    tube(points, r, mat, n = 20) { return this.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.2), n, r, 7), mat) }
    // ballesta de hojas
    leaf(x, y, z, l, n = 5) { for(let k = 0; k < n; k++) this.box(x - l / 2 * (1 - k / n * 0.75), x + l / 2 * (1 - k / n * 0.75), y - 0.018 * (k + 1), y - 0.018 * k - 0.003, z - 0.045, z + 0.045); return this.box(x - 0.05, x + 0.05, y - 0.018 * n - 0.02, y + 0.03, z - 0.06, z + 0.06, 'black') }
    // zapata de freno con su péndola: d, hacia qué lado queda la rueda
    shoe(x, y, z, r, d, top)
    {
        const s = new THREE.Shape(); s.absarc(0, 0, r + 0.075, -0.42, 0.42, false); s.absarc(0, 0, r + 0.012, 0.42, -0.42, true)
        const g = new THREE.ExtrudeGeometry(s, { depth: 0.11, bevelEnabled: false, curveSegments: 8 }); if(d < 0) g.rotateY(Math.PI)
        g.translate(x, y, d < 0 ? z + 0.055 : z - 0.055); this.push(g)
        const h = x + d * (r + 0.1); return this.box(h - 0.03, h + 0.03, y - 0.06, top, z - 0.02, z + 0.02, 'black')
    }
    meshes()
    {
        const M = materials()
        return Object.entries(this.parts).filter(([, l]) => l.length).map(([name, list]) =>
        {
            const g = mergeGeometries(list), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv
            for(let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); if(az >= ax && az >= ay) u.setXY(i, p.getX(i) * 0.8, p.getY(i) * 0.8); else if(ay >= ax) u.setXY(i, p.getX(i) * 0.8, p.getZ(i) * 0.8); else u.setXY(i, p.getZ(i) * 0.8, p.getY(i) * 0.8) }
            const m = new THREE.Mesh(g, M[name]); m.castShadow = m.receiveShadow = true; m.name = 'bajos-' + name; return m
        })
    }
}

const made = {}
const dress = (key, build) => (parent) => { const list = made[key] ??= (() => { const k = new Kit(); build(k); return k.meshes() })(); for(const m of list) { const c = m.clone(); parent.add(c) } }

// ── locomotora: ruedas motoras en 2,69 · 0,98 · −0,72 · −2,43 (r 0,78), bisel en 5,49 y portador en −5,36
export const fillLoco = dress('loco', k =>
{
    const W = [2.69, 0.98, -0.72, -2.43], R = 0.78, Y = 1.08
    // largueros del bastidor, de tope a tope, y el hueco entre ellos cerrado por el vientre de la caldera y el cenicero
    k.plates([[6.42, 1.0], [6.42, 1.62], [-7.05, 1.62], [-7.05, 1.1], [-6.5, 0.98], [-4.6, 0.95], [-3.7, 0.66], [3.7, 0.66], [4.4, 0.92], [6.2, 0.95]], 0.6, 0.045, 'grime')
    k.box(-3.9, 4.2, 1.3, 2.46, -0.52, 0.52, 'black').box(-3.4, -1.2, 0.72, 1.4, -0.5, 0.5)
    // silla de la caja de humos y bloque de cilindros
    k.box(3.55, 5.15, 0.98, 2.15, -0.98, 0.98, 'black').box(3.7, 5.0, 0.86, 1.02, -0.7, 0.7)
    // traviesas
    for(const x of [6.36, 5.95, 3.55, 1.83, 0.13, -1.58, -3.4, -4.4, -6.3]) k.box(x - 0.05, x + 0.05, 0.78, 1.55, -0.6, 0.6)
    // delantera: piso bajo la plataforma, tirantes y bogie bisel con su triángulo, ballestas y cajas
    k.box(5.1, 6.42, 1.5, 1.66, -1.12, 1.12, 'black').both(5.15, 6.42, 1.2, 1.5, 0.62, 0.7, 'black')
    k.plate([[4.0, 0.72], [4.0, 0.86], [6.1, 0.86], [6.1, 0.72]], 0, 0.5).both(5.0, 5.98, 0.66, 0.9, 0.56, 0.62).box(5.93, 6.05, 0.62, 0.9, -0.62, 0.62)
    for(const s of [-1, 1]) { k.leaf(5.49, 1.32, s * 0.64, 0.95).box(5.38, 5.6, 0.62, 1.24, s * 0.64 - 0.07, s * 0.64 + 0.07, 'black') }
    // frenos: zapata y péndola delante de cada motora, vigas y tirante
    for(const x of W) { for(const s of [-1, 1]) k.shoe(x, Y - 0.05, s * 0.83, R, -1, 1.6); k.box(x - R - 0.13, x - R - 0.06, 0.56, 0.63, -0.95, 0.95) }
    k.both(-3.5, 3.2, 0.57, 0.62, 0.3, 0.34, 'black'); k.cyl('x', -3.85, 0.98, 0.36, 0.2, 0.62, 'black', 18).cyl('x', -3.85, 0.98, -0.36, 0.2, 0.62, 'black', 18)
    // balancines de la suspensión, a la vista por encima de los ejes
    for(const x of W) for(const s of [-1, 1]) k.leaf(x, 1.98, s * 0.68, 1.1, 6).box(x - 0.04, x + 0.04, 1.2, 1.9, s * 0.68 - 0.03, s * 0.68 + 0.03, 'black')
    for(let i = 0; i < 3; i++) for(const s of [-1, 1]) k.box(W[i + 1] + 0.5, W[i] - 0.5, 1.9, 1.97, s * 0.68 - 0.03, s * 0.68 + 0.03, 'black')
    // bajo la marquesina: caja de tracción, cenicero en tolva, bogie portador e inyectores
    k.box(-7.2, -4.1, 1.55, 2.12, -1.3, 1.3, 'black').box(-6.9, -3.7, 1.2, 1.56, -0.95, 0.95)
    k.push(new THREE.CylinderGeometry(0.95, 0.5, 0.62, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, 1.05).translate(-4.15, 1.12, 0), 'grime')
    k.both(-6.35, -4.45, 0.7, 0.98, 0.98, 1.05).box(-6.4, -6.28, 0.68, 1.0, -1.05, 1.05).box(-4.5, -4.4, 0.68, 1.0, -1.05, 1.05)
    for(const s of [-1, 1])
    {
        k.leaf(-5.36, 1.26, s * 1.06, 1.05, 6).box(-5.52, -5.2, 0.6, 0.98, s * 1.08 - 0.07, s * 1.08 + 0.07, 'black')
        k.cyl('x', -6.1, 1.42, s * 1.18, 0.09, 0.55, 'grime').tube([[-6.35, 1.42, s * 1.18], [-6.75, 1.36, s * 1.16], [-6.95, 1.15, s * 1.05], [-7.3, 1.1, s * 0.95]], 0.04, 'black').tube([[-5.8, 1.42, s * 1.18], [-5.0, 1.5, s * 1.2], [-3.6, 1.62, s * 1.16], [-2.9, 1.9, s * 1.05]], 0.035, 'black')
    }
    // enganche con el ténder: barra, fuelle de las mangueras y chapa de paso
    k.box(-8.0, -6.9, 1.12, 1.28, -0.13, 0.13, 'black').box(-7.75, -7.1, 2.08, 2.13, -0.75, 0.75, 'black')
    for(const z of [-0.75, -0.5, 0.5, 0.75]) k.tube([[-7.1, 1.5, z], [-7.3, 1.2, z], [-7.55, 1.16, z], [-7.8, 1.4, z]], 0.038, 'black', 12)
})

// ── ténder: dos bogies, en 2,53 y −1,58 (ejes a ±0,88, r 0,47)
export const fillTender = dress('tender', k =>
{
    k.both(-3.95, 3.95, 1.12, 1.62, 0.42, 0.5, 'black').box(-3.8, 3.85, 1.56, 1.84, -1.3, 1.3, 'black')
    for(const x of [-3.7, -2.6, -0.4, 0.4, 1.4, 3.6]) k.box(x - 0.05, x + 0.05, 1.1, 1.6, -1.2, 1.2)
    for(const c of [2.525, -1.575])
    {
        k.box(c - 0.32, c + 0.32, 0.72, 1.14, -1.0, 1.0).cyl('y', c, 1.2, 0, 0.3, 0.2, 'black', 20).both(c - 1.38, c + 1.38, 0.72, 0.98, 0.58, 0.64).box(c - 1.42, c - 1.34, 0.7, 1.0, -1.05, 1.05).box(c + 1.34, c + 1.42, 0.7, 1.0, -1.05, 1.05)
        for(const s of [-1, 1]) { for(const e of [-1, 1]) k.shoe(c + e * 0.875, 0.74, s * 0.83, 0.47, -e, 1.1).cyl('y', c + e * 0.17, 0.9, s * 0.96, 0.075, 0.34, 'black', 12); k.box(c - 0.38, c + 0.38, 0.66, 0.72, s * 0.96 - 0.12, s * 0.96 + 0.12) }
        for(const e of [-1, 1]) k.box(c + e * 0.3 - 0.03, c + e * 0.3 + 0.03, 0.62, 0.69, -0.95, 0.95)
    }
    // entre los bogies: cajón de herramientas a cada lado y depósito de aire
    k.both(0.02, 0.95, 0.72, 1.5, 0.86, 1.28, 'black').cyl('x', 0.48, 0.98, 0, 0.27, 0.92, 'black', 20)
    k.both(0.3, 0.66, 1.02, 1.12, 1.28, 1.31).tube([[3.9, 1.0, 0.3], [1.2, 0.86, 0.34], [-0.2, 0.86, 0.34], [-3.9, 1.0, 0.3]], 0.035, 'black')
})

// ── boje de coche, en sus propios ejes (ejes a ±1,15; el carril está en y 0)
export const fillBogie = dress('boje', k =>
{
    k.both(-1.74, 1.74, 0.4, 0.66, 0.56, 0.62).box(-1.8, -1.7, 0.42, 0.7, -1.0, 1.0).box(1.7, 1.8, 0.42, 0.7, -1.0, 1.0)
    k.box(-0.3, 0.3, 0.42, 0.8, -1.02, 1.02).box(-0.46, -0.38, 0.36, 0.76, -0.98, 0.98).box(0.38, 0.46, 0.36, 0.76, -0.98, 0.98).cyl('y', 0, 0.86, 0, 0.3, 0.16, 'black', 20)
    // costado de chapa embutida por fuera, con las guardas de las cajas de grasa
    k.plates([[-1.76, 0.5], [-1.5, 0.42], [-0.86, 0.42], [-0.6, 0.3], [0.6, 0.3], [0.86, 0.42], [1.5, 0.42], [1.76, 0.5], [1.76, 0.72], [0.7, 0.8], [-0.7, 0.8], [-1.76, 0.72]], 0.96, 0.03, 'black')
    for(const s of [-1, 1])
    {
        for(const x of [-0.17, 0, 0.17]) k.cyl('y', x, 0.52, s * 1.05, 0.07, 0.32, 'grime', 12); k.box(-0.32, 0.32, 0.3, 0.36, s * 1.05 - 0.1, s * 1.05 + 0.1).box(-0.32, 0.32, 0.68, 0.74, s * 1.05 - 0.1, s * 1.05 + 0.1)
        for(const e of [-1, 1]) k.shoe(e * 1.15, 0.46, s * 0.8, 0.47, -e, 0.84)
    }
    for(const e of [-1, 1]) k.box(e * 0.56 - 0.03, e * 0.56 + 0.03, 0.3, 0.37, -0.92, 0.92)
    k.both(-0.56, 0.56, 0.31, 0.35, 0.2, 0.24, 'black')
})

// ── bastidor de coche: vigas, cajas de baterías, depósitos, cilindro de freno, dinamo y tirantes
export const fillCoach = dress('coche', k =>
{
    k.both(-8.1, 8.1, 1.12, 1.46, 0.3, 0.38, 'black').box(-8.2, 8.2, 1.4, 1.48, -1.25, 1.25, 'black')
    for(let x = -7.6; x <= 7.7; x += 0.95) k.box(x - 0.035, x + 0.035, 1.16, 1.42, -1.25, 1.25)
    for(const e of [-1, 1]) k.box(e * 5.35 - 0.35, e * 5.35 + 0.35, 1.08, 1.42, -1.2, 1.2)
    for(const s of [-1, 1])
    {
        // cajas de baterías con puertas, bisagras y colgantes
        for(const [a, b] of s > 0 ? [[-2.35, -0.75], [0.9, 2.1]] : [[-1.7, -0.5], [0.4, 2.3]])
        {
            k.push(new THREE.BoxGeometry(b - a, 0.62, 0.55).translate((a + b) / 2, 0.98, s * 1.0), 'black'); const n = Math.round((b - a) / 0.55)
            for(let i = 0; i < n; i++) { const w = (b - a) / n, x = a + (i + 0.5) * w; k.box(x - w / 2 + 0.03, x + w / 2 - 0.03, 0.72, 1.24, s * 1.285 - 0.012, s * 1.285 + 0.012).box(x - 0.05, x + 0.05, 0.94, 0.98, s * 1.305 - 0.015, s * 1.305 + 0.015) }
            for(const x of [a + 0.08, b - 0.08]) k.box(x - 0.03, x + 0.03, 0.66, 1.44, s * 1.0 - 0.3, s * 1.0 + 0.3)
        }
        // tirante de la viga, con su tensor
        k.tube([[-3.5, 1.4, s * 1.22], [-2.7, 0.86, s * 1.22], [2.7, 0.86, s * 1.22], [3.5, 1.4, s * 1.22]], 0.022, 'grime', 40).tube([[-8.1, 1.12, s * 0.5], [-4, 0.98, s * 0.46], [4, 0.98, s * 0.46], [8.1, 1.12, s * 0.5]], 0.032, 'black', 30)
    }
    k.cyl('x', -0.05, 0.98, 0.38, 0.24, 1.5, 'grime', 20).cyl('x', 1.5, 0.98, -0.32, 0.24, 1.5, 'grime', 20).cyl('x', -1.6, 0.98, -0.3, 0.2, 0.7, 'black', 18).box(-3.4, 3.4, 0.94, 0.99, -0.05, 0.02, 'grime')
    k.cyl('x', 3.05, 0.92, 0.55, 0.19, 0.6, 'black', 18).box(2.8, 3.3, 1.05, 1.42, 0.45, 0.65)
})
