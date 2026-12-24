import * as THREE from 'three/webgpu'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { materialColor, materialRoughness } from 'three/tsl'
import { fromLibrary } from './materials.js'
import { worn, dull } from './desgaste.js'
import { cells, cull } from './Chunks.js'

// Farolas de fundición de finales del XIX, a tamaño real. Tres modelos:
//   'poste'     columna con basa de granito, fuste estriado y farol de cuatro caras en lo alto
//   'brazos'    la misma columna con dos brazos de volutas y un farol colgado de cada uno (plazas)
//   'farolillo' farol de mano para los postes de la montaña
// Cada modelo son cuatro mallas (fundición, granito, latón y vidrio, más la llama), instanciadas por zonas.
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z)

let shared = null
export function lampMaterials()
{
    if(shared) return shared
    const iron = fromLibrary('st_paint'); iron.color.set('#22352f'); iron.metalness = 0.35; iron.normalScale.set(0.7, 0.7); iron.colorNode = worn(materialColor.rgb, 'paint', 0.8); iron.roughnessNode = dull(materialRoughness)
    const stone = fromLibrary('stone'); stone.color.set('#c9c6be'); stone.colorNode = worn(materialColor.rgb, 'stone')
    const brass = fromLibrary('st_brass'); brass.metalness = 0.85; brass.colorNode = worn(materialColor.rgb, 'brassm')
    const glass = new THREE.MeshStandardNodeMaterial({ color: '#fff3d8', emissive: new THREE.Color('#ffb45a'), emissiveIntensity: 0.05, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })
    const flame = new THREE.MeshStandardNodeMaterial({ color: '#ffe9bd', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.8, roughness: 0.5 })
    return shared = { iron, stone, brass, glass, flame }
}

// ── piezas ──
const lathe = (profile, segments = 24) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments)
const ball = (r, x, y, z, w = 12) => new THREE.SphereGeometry(r, w, Math.ceil(w * 0.7)).translate(x, y, z)
const rod = (points, r, n = 16, sides = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), n, r, sides)
// caras planas, sin suavizar las aristas
function flat(g) { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f }
// tronco de pirámide de n lados que sigue un perfil [apotema, altura]
function prism(profile, n = 4)
{
    const k = 1 / Math.cos(PI / n), p = [], uv = []
    const at = ([r, y], i) => { const a = (i + 0.5) / n * PI * 2; return [Math.cos(a) * r * k, y, Math.sin(a) * r * k] }
    const quad = (a, b, c, d) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0) }
    for(let j = 1; j < profile.length; j++) for(let i = 0; i < n; i++) quad(at(profile[j - 1], i), at(profile[j], i), at(profile[j], i + 1), at(profile[j - 1], i + 1))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
}
// listón entre dos puntos
function bar(a, b, w, d = w)
{
    const g = new THREE.BoxGeometry(w, a.distanceTo(b), d), m = new THREE.Matrix4()
    const y = b.clone().sub(a).normalize(), out = V((a.x + b.x) / 2, 0, (a.z + b.z) / 2), x = y.clone().cross(out.lengthSq() > 1e-6 ? out.normalize() : V(0, 0, 1)).normalize()
    m.makeBasis(x, y, x.clone().cross(y)).setPosition(a.clone().add(b).multiplyScalar(0.5)); return g.applyMatrix4(m)
}
// fuste con estrías
function fluted(r0, r1, y0, y1, n = 12)
{
    const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, n * 5, 5, true).translate(0, (y0 + y1) / 2, 0), p = g.attributes.position
    for(let i = 0; i < p.count; i++)
    {
        const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), t = (p.getY(i) - y0) / (y1 - y0), k = 1 - 0.13 * Math.abs(Math.sin(a * n / 2)) * Math.min(1, t * 40, (1 - t) * 40)
        p.setX(i, x * k); p.setZ(i, z * k)
    }
    g.computeVertexNormals(); return g
}
// voluta: espiral en el plano xy que termina en un botón
function scroll(cx, cy, r, from, turns, thick, z = 0)
{
    const pts = []; for(let i = 0; i <= 22; i++) { const t = i / 22, a = from + turns * PI * 2 * t, q = r * (1 - t * 0.78); pts.push(V(cx + Math.cos(a) * q, cy + Math.sin(a) * q, z)) }
    const e = pts.at(-1); return [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 34, thick, 6), ball(thick * 1.9, e.x, e.y, e.z, 8)]
}

// farol de cuatro caras; el origen, en el centro de su base. s: escala
function lantern(out, x, y, z, s = 1)
{
    const move = (g) => g.scale(s, s, s).translate(x, y, z), iron = (...list) => out.iron.push(...list.map(move))
    const B = 0.115, T = 0.178, H = 0.36, corner = (r, h, i) => { const a = (i + 0.5) * PI / 2; return V(Math.cos(a) * r * Math.SQRT2, h, Math.sin(a) * r * Math.SQRT2) }
    // bandeja, marcos y montantes, con un junquillo que parte cada cristal
    iron(prism([[0.03, -0.075], [0.055, -0.05], [0.06, -0.03], [0.125, -0.012], [0.135, 0], [0.135, 0.022], [0.115, 0.026], [0.03, 0.026]]), ball(0.022, 0, -0.085, 0, 10))
    for(let i = 0; i < 4; i++)
    {
        const a = corner(B, 0.02, i), b = corner(T, H, i), c = corner(B, 0.02, i + 1), d = corner(T, H, i + 1), t = 0.76, e = a.clone().lerp(b, t), f = c.clone().lerp(d, t)
        iron(bar(a, b, 0.02), bar(b, d, 0.02, 0.02), bar(a, c, 0.016, 0.02), bar(e, f, 0.009))
        // crestería: palmeta en cada esquina y pequeñas ondas entre ellas
        const top = corner(0.2, H + 0.03, i); iron(new THREE.ConeGeometry(0.013, 0.075, 6).translate(top.x, top.y + 0.045, top.z), ball(0.014, top.x, top.y + 0.012, top.z, 8), ball(0.008, top.x, top.y + 0.086, top.z, 6))
        const n = corner(0.2, H + 0.03, i + 1); for(let k = 1; k < 6; k++) { const q = top.clone().lerp(n, k / 6); iron(ball(k === 3 ? 0.014 : 0.009, q.x, q.y + 0.008, q.z, 6)) }
        // cristal
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, d, a, d, c].flatMap(q => [q.x * 0.985, q.y, q.z * 0.985]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); out.glass.push(move(g))
    }
    // tejadillo de cuatro aguas con perfil de gola, chimenea con respiradero y remate
    iron(prism([[0.15, H + 0.004], [0.208, H + 0.006], [0.212, H + 0.028], [0.196, H + 0.036], [0.15, H + 0.075], [0.112, H + 0.125], [0.084, H + 0.175], [0.07, H + 0.19]]))
    iron(lathe([[0.074, H + 0.185], [0.074, H + 0.2], [0.05, H + 0.205], [0.05, H + 0.255], [0.082, H + 0.262], [0.078, H + 0.275], [0.045, H + 0.305], [0.02, H + 0.325], [0.012, H + 0.335], [0.024, H + 0.35], [0.024, H + 0.362], [0.01, H + 0.378], [0.006, H + 0.42], [0, H + 0.44]], 14))
    for(let k = 0; k < 8; k++) { const a = k * PI / 4; iron(new THREE.BoxGeometry(0.012, 0.05, 0.012).rotateY(-a).translate(Math.cos(a) * 0.056, H + 0.23, Math.sin(a) * 0.056)) }
    // mechero de latón y camisa encendida
    out.brass.push(move(lathe([[0, 0.02], [0.042, 0.022], [0.044, 0.035], [0.018, 0.05], [0.014, 0.1], [0.03, 0.115], [0.032, 0.135], [0.012, 0.14]], 12)))
    out.flame.push(move(lathe([[0.018, 0.138], [0.036, 0.165], [0.04, 0.2], [0.033, 0.24], [0.016, 0.268], [0, 0.275]], 12)))
}

function column(out, top)
{
    const I = out.iron
    // zócalo de granito, achaflanado
    out.stone.push(prism([[0.235, -0.12], [0.235, 0.09], [0.215, 0.115], [0, 0.115]], 8))
    // basa: dado con molduras, tableros y pernos; encima, campana con hojas y anillos
    I.push(prism([[0.165, 0.112], [0.165, 0.15], [0.148, 0.165], [0.14, 0.175], [0.13, 0.4], [0.146, 0.415], [0.15, 0.435], [0.138, 0.452], [0.1, 0.46]], 8))
    for(let i = 0; i < 8; i++)
    {
        const a = (i + 0.5) / 8 * PI * 2 + PI / 8, c = Math.cos(a), s = Math.sin(a), panel = (w, h, d, r, y) => new THREE.BoxGeometry(d, h, w).rotateZ(0.045).translate(r, y, 0).rotateY(-a)
        I.push(panel(0.012, 0.17, 0.012, 0.139, 0.29).translate(-s * 0.032, 0, c * 0.032), panel(0.012, 0.17, 0.012, 0.139, 0.29).translate(s * 0.032, 0, -c * 0.032), panel(0.076, 0.012, 0.012, 0.143, 0.206), panel(0.076, 0.012, 0.012, 0.135, 0.374))
        if(i % 2) I.push(ball(0.013, c * 0.185, 0.125, s * 0.185, 6))
        // hoja de acanto que abraza el arranque del fuste
        const leaf = [], w = [0.03, 0.036, 0.026, 0.012, 0.002], R = [0.106, 0.098, 0.088, 0.09, 0.106], Y = [0.46, 0.53, 0.61, 0.665, 0.69]
        for(let k = 1; k < 5; k++) { const P = (j, e, o) => { const r = R[j] + o; return [c * r - s * w[j] * e, Y[j], s * r + c * w[j] * e] }; for(const [e, o0, o1] of [[-1, 0, 0.012], [1, 0.012, 0]]) { const A = P(k - 1, e < 0 ? -1 : 0, e < 0 ? o0 : o0), B = P(k, e < 0 ? -1 : 0, o0), C = P(k, e < 0 ? 0 : 1, o1), D = P(k - 1, e < 0 ? 0 : 1, o1); leaf.push(...A, ...B, ...C, ...A, ...C, ...D) } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(leaf, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(leaf.length / 3 * 2), 2)); g.computeVertexNormals(); I.push(g)
    }
    I.push(lathe([[0.1, 0.455], [0.102, 0.48], [0.09, 0.54], [0.076, 0.62], [0.07, 0.68], [0.084, 0.695], [0.088, 0.712], [0.084, 0.73], [0.066, 0.742], [0.062, 0.76]], 24))
    I.push(fluted(0.06, 0.043, 0.755, top - 0.42))
    // anillos, collarino y capitel
    const mid = 0.755 + (top - 1.175) * 0.36, ring = (y, r) => lathe([[r - 0.012, y - 0.03], [r + 0.004, y - 0.022], [r + 0.016, y - 0.006], [r + 0.016, y + 0.006], [r + 0.004, y + 0.022], [r - 0.012, y + 0.03]], 20)
    I.push(ring(mid, 0.057), ring(top - 0.42, 0.046))
    I.push(lathe([[0.04, top - 0.4], [0.036, top - 0.33], [0.036, top - 0.2], [0.05, top - 0.185], [0.052, top - 0.17], [0.036, top - 0.155], [0.04, top - 0.12], [0.066, top - 0.08], [0.07, top - 0.065], [0.05, top - 0.055], [0.03, top - 0.05]], 20))
    out.brass.push(lathe([[0.04, top - 0.41], [0.053, top - 0.402], [0.053, top - 0.388], [0.04, top - 0.38]], 18))
    // travesaño donde el farolero apoyaba la escalera
    const y = top - 0.27; I.push(rod([V(-0.3, y, 0), V(0, y, 0), V(0.3, y, 0)], 0.011, 4), ball(0.021, -0.31, y, 0, 10), ball(0.021, 0.31, y, 0, 10), ball(0.045, 0, y, 0, 12)); for(const s of [-1, 1]) I.push(...scroll(s * 0.105, y + 0.052, 0.052, s > 0 ? -PI / 2 : -PI / 2, s * 0.9, 0.007))
}

const HEIGHT = { poste: 2.62, brazos: 2.95 }
function build(kind)
{
    const out = { iron: [], stone: [], brass: [], glass: [], flame: [] }
    if(kind === 'farolillo')
    {
        lantern(out, 0, 0.07, 0, 0.62)
        out.iron.push(rod([V(-0.1, 0.36, 0), V(-0.085, 0.46, 0), V(0, 0.52, 0), V(0.085, 0.46, 0), V(0.1, 0.36, 0)], 0.006, 18))
    }
    else if(kind === 'poste')
    {
        const top = HEIGHT.poste; column(out, top); lantern(out, 0, top + 0.07, 0, 1.12)
        // cuatro tornapuntas que recogen el farol
        for(let i = 0; i < 4; i++) { const a = (i + 0.5) * PI / 2, c = Math.cos(a), s = Math.sin(a), q = (r, y) => V(c * r, top + y, s * r); out.iron.push(rod([q(0.045, -0.1), q(0.13, -0.07), q(0.175, 0.0), q(0.178, 0.085)], 0.009, 12, 6)) }
    }
    else
    {
        const top = HEIGHT.brazos; column(out, top)
        out.iron.push(lathe([[0.03, top - 0.06], [0.05, top - 0.03], [0.055, top], [0.03, top + 0.03], [0.022, top + 0.07], [0.045, top + 0.1], [0.05, top + 0.13], [0.03, top + 0.17], [0.012, top + 0.2], [0.018, top + 0.22], [0.006, top + 0.27], [0, top + 0.34]], 16))
        for(const s of [-1, 1])
        {
            const X = 0.56, q = (x, y) => V(s * x, top + y, 0)
            out.iron.push(rod([q(0.03, -0.12), q(0.16, -0.16), q(0.3, -0.06), q(0.42, 0.1), q(0.52, 0.13), q(X, 0.07), q(X, 0.0)], 0.015, 30, 8), rod([q(0.03, -0.36), q(0.12, -0.31), q(0.24, -0.2), q(0.31, -0.065)], 0.01, 18, 7))
            out.iron.push(...scroll(s * 0.175, top - 0.055, 0.075, -PI / 2, s * 1.35, 0.009), ...scroll(s * 0.36, top - 0.085, 0.06, s > 0 ? PI * 0.75 : PI * 0.25, s * -1.2, 0.008), ...scroll(s * 0.62, top + 0.1, 0.045, s > 0 ? PI : 0, s * -1.1, 0.008))
            out.iron.push(new THREE.TorusGeometry(0.022, 0.006, 6, 14).translate(s * X, top - 0.02, 0), ball(0.02, s * X, top + 0.0, 0, 8))
            lantern(out, s * X, top - 0.86, 0, 1)
        }
    }
    const parts = {}
    for(const [name, list] of Object.entries(out)) if(list.length)
    {
        const clean = list.map(g => { const f = g.index ? g.toNonIndexed() : g; for(const k of Object.keys(f.attributes)) if(!['position', 'normal', 'uv'].includes(k)) f.deleteAttribute(k); return f })
        const g = mergeGeometries(clean)
        // el dibujo de la textura, en metros: alrededor y a lo alto
        const p = g.attributes.position, u = g.attributes.uv; for(let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) + p.getZ(i)) * 2.2, p.getY(i) * 1.8)
        parts[name] = name === 'glass' ? g : mergeVertices(g, 1e-4)
    }
    return parts
}

const models = {}
// spots: [{ x, y, z, turn, scale }] · devuelve dónde queda cada luz
export function placeLamps(scene, spots, kind = 'poste', { cell = 50, distance = 130 } = {})
{
    const parts = models[kind] ??= build(kind), M = lampMaterials(), at = new THREE.Object3D(), lights = []
    for(const zone of cells(spots, cell))
    {
        const meshes = Object.entries(parts).map(([name, geometry]) =>
        {
            const mesh = new THREE.InstancedMesh(geometry, M[name], zone.length)
            zone.forEach((s, i) => { at.position.set(s.x, s.y ?? 0, s.z); at.rotation.set(0, s.turn ?? 0, 0); at.scale.setScalar(s.scale ?? 1); at.updateMatrix(); mesh.setMatrixAt(i, at.matrix) })
            mesh.castShadow = name === 'iron' || name === 'stone'; mesh.receiveShadow = name !== 'flame' && name !== 'glass'
            mesh.userData.noShelter = true; mesh.computeBoundingSphere(); scene.add(mesh); return mesh
        })
        cull(zone, meshes, distance)
    }
    for(const s of spots)
    {
        const y = (s.y ?? 0), c = Math.cos(s.turn ?? 0), n = Math.sin(s.turn ?? 0)
        if(kind === 'brazos') for(const e of [-0.56, 0.56]) lights.push({ x: s.x + e * c, y: y + HEIGHT.brazos - 0.62, z: s.z - e * n }); else lights.push({ x: s.x, y: y + (kind === 'poste' ? HEIGHT.poste + 0.3 : 0.2) * (s.scale ?? 1), z: s.z })
    }
    return lights
}
