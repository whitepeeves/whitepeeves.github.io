import * as THREE from 'three/webgpu'
import { fromLibrary } from './materials.js'
import { mulberry32 } from './shapes.js'
import { cull } from './Chunks.js'

// Taller de piezas pequeñas: sillares, maderos, tubos y piedras sueltas con la arista gastada, UV en metros
// y el tono un poco distinto en cada una. Todo lo de un mismo material acaba en una sola malla.
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
const shared = new Map()
export function stuff(name)
{
    if(!shared.has(name)) shared.set(name, name === 'rope' ? fromLibrary('tela', { vertexColors: true, color: '#b3935f' }) : fromLibrary(name, { vertexColors: true }))
    return shared.get(name)
}

export class Mason
{
    constructor(seed = 1) { this.rand = mulberry32(seed); this.sets = new Map(); this.stack = [new THREE.Matrix4()] }
    R(a, b) { return a + this.rand() * (b - a) }
    // sistema de ejes: lo que se haga dentro de fn queda colocado y girado
    at(x, y, z, ry, fn, rx = 0, rz = 0)
    {
        this.stack.push(this.stack.at(-1).clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), ONE)))
        fn(); this.stack.pop(); return this
    }
    set(material) { if(!this.sets.has(material)) this.sets.set(material, { p: [], n: [], u: [], c: [], i: [] }); return this.sets.get(material) }
    // mete una geometría: uv 'box' las calcula en metros según la cara
    put(material, g, x, y, z, { rx = 0, ry = 0, rz = 0, s = null, shade = 1, tint = null, uv = 'box', rough = 0, scale = 0.8 } = {})
    {
        const o = this.set(material), base = o.p.length / 3, P = g.attributes.position, G = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color
        M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), s ?? ONE).premultiply(this.stack.at(-1)); N.getNormalMatrix(M)
        const k1 = this.rand(), k2 = this.rand(), k = shade * (0.86 + this.rand() * 0.22), t = tint ?? [1, 1, 1], sx = s?.x ?? 1, sy = s?.y ?? 1, sz = s?.z ?? 1
        const box = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox), L = [(box.max.x - box.min.x) * sx, (box.max.y - box.min.y) * sy, (box.max.z - box.min.z) * sz], long = L[0] >= L[1] && L[0] >= L[2] ? 0 : L[1] >= L[2] ? 1 : 2
        for(let i = 0; i < P.count; i++)
        {
            let a = P.getX(i), b = P.getY(i), c = P.getZ(i); const nx = Math.abs(G.getX(i)), ny = Math.abs(G.getY(i)), nz = Math.abs(G.getZ(i))
            if(rough) { const q = Math.sin(a * 91.7 + b * 47.3 + c * 71.1 + k1 * 60) * rough; a += G.getX(i) * q; b += G.getY(i) * q; c += G.getZ(i) * q }
            V.set(a, b, c).applyMatrix4(M); o.p.push(V.x, V.y, V.z)
            if(uv === 'box' || !U)
            {
                const at = [a * sx, b * sy, c * sz], [q, r] = nx > ny && nx > nz ? [2, 1] : ny > nz ? [0, 2] : [0, 1], [ua, va] = q === long ? [r, q] : [q, r] // la veta, a lo largo
                o.u.push(at[ua] * scale + k1, at[va] * scale + k2)
            }
            else o.u.push(U.getX(i) * (uv.x ?? 1) + k1, U.getY(i) * (uv.y ?? 1) + k2)
            V.set(G.getX(i), G.getY(i), G.getZ(i)).applyMatrix3(N).normalize(); o.n.push(V.x, V.y, V.z)
            o.c.push(k * t[0] * (K ? K.getX(i) : 1), k * t[1] * (K ? K.getY(i) : 1), k * t[2] * (K ? K.getZ(i) : 1))
        }
        if(g.index) for(let i = 0; i < g.index.count; i++) o.i.push(base + g.index.getX(i)); else for(let i = 0; i < P.count; i++) o.i.push(base + i)
        return this
    }
    box(m, w, h, d, x, y, z, o = {}) { return this.put(m, block(w, h, d, o.bevel), x, y, z, { ...o, s: new THREE.Vector3(1, 1, 1) }) }
    // madero redondo entre dos puntos
    log(m, a, b, r, o = {})
    {
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), g = tube(o.sides ?? 9, o.taper ?? 0.92), d = B.clone().sub(A).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), e = new THREE.Euler().setFromQuaternion(q, 'YXZ'), c = A.add(B).multiplyScalar(0.5)
        return this.put(m, g, c.x, c.y, c.z, { rx: e.x, ry: e.y, rz: e.z, s: new THREE.Vector3(r, l, r), uv: { x: Math.max(0.3, r * 5), y: l * 0.8 }, rough: 0.02, ...o })
    }
    // canto o laja irregular
    stone(m, w, h, d, x, y, z, o = {})
    {
        const g = pebble(Math.floor(this.rand() * 6)); return this.put(m, g, x, y, z, { ry: this.R(0, 6.28), rx: this.R(-0.12, 0.12), rz: this.R(-0.12, 0.12), scale: 0.7, ...o, s: new THREE.Vector3(w / 2, h / 2, d / 2) })
    }
    // muro de mampostería: hiladas de piedras de largo desigual, de (0,0) a (l,h) en el plano x-y
    wall(m, l, h, d, { x = 0, y = 0, z = 0, course = 0.24, holes = [], top = null, shade = 1, stagger = 0.03 } = {})
    {
        for(let j = 0, yy = 0; yy < h - 0.05; j++)
        {
            const c = Math.min(h - yy, course * this.R(0.82, 1.2)); let u = -(j % 2) * 0.17
            while(u < l)
            {
                const w = this.R(0.28, 0.66), a = Math.max(0, u), b = Math.min(l, u + w); u += w; if(b - a < 0.08) continue
                const cx = (a + b) / 2, cy = yy + c / 2; if(top && cy > top(cx)) continue
                if(holes.some(q => b > q[0] + 0.04 && a < q[1] - 0.04 && cy > q[2] && cy < q[3])) continue
                this.box(m, b - a - 0.012, c - 0.012, d + this.R(-stagger, stagger), x + cx, y + cy, z + this.R(-stagger, stagger) * 0.5, { shade: shade * this.R(0.9, 1.06), bevel: 0.03 })
            }
            yy += c
        }
        return this
    }
    // entrega las mallas (y su ocultación a distancia)
    build(parent, { distance = 160, cast = true, items = null, whole = false } = {}) // whole: no simplificar de lejos (piezas sueltas que se perderían)
    {
        const out = []
        for(const [material, o] of this.sets)
        {
            if(!o.i.length) continue
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i); g.computeBoundingSphere(); g.userData.whole = whole
            const mesh = new THREE.Mesh(g, material); mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh); out.push(mesh)
        }
        if(out.length && distance) { const c = out[0].geometry.boundingSphere.center.clone(); parent.updateMatrixWorld?.(true); c.applyMatrix4(parent.matrixWorld); cull(items ?? [{ x: c.x, z: c.z }], out, distance) }
        this.sets.clear(); return out
    }
}

// caja con las aristas matadas: 24 vértices (tres por esquina) y la luz que resbala por el chaflán
function chamfer(w, h, d, r)
{
    const p = [], n = [], ix = [], half = [w / 2, h / 2, d / 2], at = (sx, sy, sz, axis) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + axis
    for(const sx of [-1, 1]) for(const sy of [-1, 1]) for(const sz of [-1, 1]) for(let axis = 0; axis < 3; axis++) { const s = [sx, sy, sz]; p.push(...half.map((v, k) => s[k] * (k === axis ? v : v - r))); n.push(...[0, 1, 2].map(k => k === axis ? s[k] : 0)) }
    const V3 = (i) => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), tri = (a, b, c) => { const A = V3(a), q = V3(b).sub(A).cross(V3(c).sub(A)); q.dot(A.add(V3(b)).add(V3(c))) > 0 ? ix.push(a, b, c) : ix.push(a, c, b) }, quad = (a, b, c, e) => { tri(a, b, c); tri(a, c, e) }
    const S = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    for(let axis = 0; axis < 3; axis++) for(const s of [-1, 1]) quad(...S.map(([a, b]) => { const c = [0, 0, 0]; c[axis] = s; c[(axis + 1) % 3] = a; c[(axis + 2) % 3] = b; return at(...c, axis) }))
    for(let axis = 0; axis < 3; axis++) for(const [a, b] of S) { const u = (axis + 1) % 3, v = (axis + 2) % 3, c = (t) => { const q = [0, 0, 0]; q[axis] = t; q[u] = a; q[v] = b; return q }; quad(at(...c(-1), u), at(...c(1), u), at(...c(1), v), at(...c(-1), v)) }
    for(const sx of [-1, 1]) for(const sy of [-1, 1]) for(const sz of [-1, 1]) tri(at(sx, sy, sz, 0), at(sx, sy, sz, 1), at(sx, sy, sz, 2))
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); g.computeBoundingBox(); return g
}
const blocks = new Map()
function block(w, h, d, bevel = 0.02)
{
    const r = Math.min(bevel, w * 0.3, h * 0.3, d * 0.3), key = [w, h, d].map(v => v.toFixed(2)).join() + r.toFixed(3)
    if(!blocks.has(key)) { if(blocks.size > 900) blocks.clear(); blocks.set(key, chamfer(w, h, d, r)) }
    return blocks.get(key)
}
const tubes = new Map()
function tube(sides, taper) { const k = sides + '|' + taper; if(!tubes.has(k)) tubes.set(k, new THREE.CylinderGeometry(taper, 1, 1, sides, 2)); return tubes.get(k) }
const pebbles = []
function pebble(k)
{
    if(pebbles[k]) return pebbles[k]
    const g = new THREE.IcosahedronGeometry(1, 2), rand = mulberry32(40 + k), p = g.attributes.position
    // se corta la esfera con planos al azar: caras de rotura
    const cuts = Array.from({ length: 11 }, () => { const v = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(); return [v, 0.62 + rand() * 0.28] }), v = new THREE.Vector3()
    for(let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for(const [n, d] of cuts) { const q = v.dot(n) - d; if(q > 0) v.addScaledVector(n, -q * 0.92) } p.setXYZ(i, v.x, v.y, v.z) }
    g.computeVertexNormals(); g.computeBoundingBox(); return pebbles[k] = g
}
