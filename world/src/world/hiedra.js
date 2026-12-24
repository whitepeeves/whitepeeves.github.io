import * as THREE from 'three/webgpu'

// Las hojas de enredadera vienen como rombos sueltos de cuatro vértices. Aquí se recortan de verdad: cinco puntas, escotaduras y el nervio hundido.
// `span`: lado del recuadro de textura que marca las que son hoja (el resto de la malla no se toca).
const HALF = [[0.0, 0.0], [0.06, 0.17], [0.13, 0.33], [0.32, 0.25], [0.44, 0.5], [0.6, 0.2]], RIM = [...HALF, [1, 0], ...HALF.slice(1).reverse().map(([s, w]) => [s, -w])]
export function ivyLeaves(source, span = 0.1)
{
    const index = source.index?.array, P = source.attributes.position, U = source.attributes.uv; if(!index || !U) return source
    const parent = new Int32Array(P.count).map((_, i) => i), find = i => { while(parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
    for(let t = 0; t < index.length; t += 3) { const a = find(index[t]); parent[find(index[t + 1])] = a; parent[find(index[t + 2])] = a }
    const sets = new Map(); for(let i = 0; i < P.count; i++) { const r = find(i); if(!sets.has(r)) sets.set(r, []); sets.get(r).push(i) }
    const quads = new Map()
    for(const [r, v] of sets) if(v.length === 4)
    {
        const u = v.map(i => U.getX(i)), w = v.map(i => U.getY(i)), u0 = Math.min(...u), w0 = Math.min(...w), w1 = Math.max(...w); if(Math.abs(Math.max(...u) - u0 - span) > span * 0.25 || Math.abs(w1 - w0 - span) > span * 0.25) continue
        const at = (right, up) => v.find((_, k) => (u[k] - u0 > span / 2) === right && (w1 - w[k] > span / 2) === up), q = [at(false, false), at(true, false), at(true, true), at(false, true)]; if(q.every(k => k !== undefined)) quads.set(r, q)
    }
    if(!quads.size) return source
    const names = Object.keys(source.attributes), extra = quads.size * (RIM.length + 1), out = new THREE.BufferGeometry(), data = {}
    for(const n of names) { const a = source.attributes[n], s = a.itemSize, flat = new Float32Array((P.count + extra) * s); for(let i = 0; i < P.count; i++) for(let c = 0; c < s; c++) flat[i * s + c] = a.getComponent(i, c); data[n] = { flat, s } }
    const list = []; for(let t = 0; t < index.length; t += 3) if(!quads.has(find(index[t]))) list.push(index[t], index[t + 1], index[t + 2])
    let v = P.count; const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), o = new THREE.Vector3(), n = new THREE.Vector3(), nn = new THREE.Vector3()
    for(const q of quads.values())
    {
        const p = data.position.flat; o.fromArray(p, q[0] * 3); e1.fromArray(p, q[1] * 3).sub(o); e2.fromArray(p, q[3] * 3).sub(o); n.crossVectors(e1, e2); const size = Math.sqrt(n.length()); n.normalize(); if(data.normal && nn.fromArray(data.normal.flat, q[0] * 3).dot(n) < 0) n.negate()
        const put = (s, w, sink) =>
        {
            const a = s + w, b = s - w, k = [(1 - a) * (1 - b), a * (1 - b), a * b, (1 - a) * b]
            for(const name of names) { const { flat, s: m } = data[name]; for(let c = 0; c < m; c++) flat[v * m + c] = name === 'position' || name === 'uv' ? k[0] * flat[q[0] * m + c] + k[1] * flat[q[1] * m + c] + k[2] * flat[q[2] * m + c] + k[3] * flat[q[3] * m + c] : flat[q[0] * m + c] }
            const h = size * (Math.abs(w) * -0.34 - Math.max(0, s - 0.5) ** 2 * 0.5 + sink); p[v * 3] += n.x * h; p[v * 3 + 1] += n.y * h; p[v * 3 + 2] += n.z * h
            if(data.normal) { const N = data.normal.flat, side = Math.sign(w) * 0.42; N[v * 3] += (e1.x - e2.x) / size * side; N[v * 3 + 1] += (e1.y - e2.y) / size * side; N[v * 3 + 2] += (e1.z - e2.z) / size * side }
            return v++
        }
        const mid = put(0.42, 0, 0.03), rim = RIM.map(([s, w]) => put(s, w, 0)); const flip = nn.crossVectors(e1, e2).dot(n) < 0
        rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; flip ? list.push(mid, a, b) : list.push(mid, b, a) })
    }
    for(const name of names) out.setAttribute(name, new THREE.BufferAttribute(data[name].flat, data[name].s)); out.setIndex(list); out.computeBoundingSphere(); out.computeBoundingBox(); return out
}
