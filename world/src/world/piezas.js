// Lo que se construye se ve crecer pieza a pieza: aquí se separa una malla en las piezas sueltas de que está hecha (cada tabla, cada piedra), se
// ordenan de abajo arriba y se enseñan tantas como lleve la obra.
import * as THREE from 'three/webgpu'

const hechas = new WeakMap()
export function porPiezas(g)
{
    let out = hechas.get(g); if(out) return out; const P = g.attributes.position, n = P.count, up = new Int32Array(n), ix = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i); for(let i = 0; i < n; i++) up[i] = i
    const de = (i) => { while(up[i] !== i) i = up[i] = up[up[i]]; return i }, une = (a, b) => { a = de(a); b = de(b); if(a !== b) up[a] = b }
    // los vértices repetidos en el mismo sitio son de la misma pieza
    const at = new Map(); for(let i = 0; i < n; i++) { const k = `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`, q = at.get(k); if(q === undefined) at.set(k, i); else une(i, q) }
    for(let t = 0; t < ix.length; t += 3) { une(ix[t], ix[t + 1]); une(ix[t], ix[t + 2]) }
    const all = new Map(); for(let t = 0; t < ix.length; t += 3) { const r = de(ix[t]); let c = all.get(r); if(!c) all.set(r, c = { i: [], y: 1e9 }); for(let k = 0; k < 3; k++) { c.i.push(ix[t + k]); c.y = Math.min(c.y, P.getY(ix[t + k])) } }
    const list = [...all.values()].sort((a, b) => a.y - b.y), index = new Uint32Array(ix.length), ends = [], ys = []; let o = 0; for(const c of list) { index.set(c.i, o); o += c.i.length; ends.push(o); ys.push(c.y) }
    const geo = new THREE.BufferGeometry(); for(const k in g.attributes) geo.setAttribute(k, g.attributes[k]); geo.setIndex(new THREE.BufferAttribute(index, 1)); geo.boundingSphere = g.boundingSphere; geo.boundingBox = g.boundingBox; out = { geo, ends, ys }; hechas.set(g, out); return out
}
// prepara un grupo entero para enseñarlo por piezas. La función que devuelve recibe cuánto lleva hecho (0..1)
export function creciente(group)
{
    const list = []; group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), m = new THREE.Matrix4()
    group.traverse(o => { if(!o.isMesh || o.isInstancedMesh) return; const s = porPiezas(o.geometry); o.geometry = Object.assign(new THREE.BufferGeometry(), { attributes: s.geo.attributes, index: s.geo.index, boundingSphere: s.geo.boundingSphere, boundingBox: s.geo.boundingBox }); m.multiplyMatrices(inv, o.matrixWorld); const up = m.elements[5] || 1, y = m.elements[13]; s.ys.forEach((v, i) => list.push({ o, end: s.ends[i], y: v * up + y })); o.userData.managed = true })
    list.sort((a, b) => a.y - b.y); let was = -1
    return (k) => { const n = Math.round(Math.min(1, Math.max(0, k)) * list.length); if(n === was) return; was = n; const top = new Map(); for(let i = 0; i < n; i++) top.set(list[i].o, Math.max(top.get(list[i].o) ?? 0, list[i].end)); group.traverse(o => { if(!o.isMesh || o.isInstancedMesh) return; const e = top.get(o) ?? 0; o.visible = e > 0; o.geometry.setDrawRange(0, e) }) }
}
