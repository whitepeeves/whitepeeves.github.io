import * as THREE from 'three/webgpu'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

// Versiones lejanas de la geometría: mismos vértices (no gastan memoria) y muchos menos triángulos.
export const lodReady = MeshoptSimplifier.ready
const cache = new WeakMap(), reduced = new WeakMap()

// La misma geometría con sus propios atributos de instancia: comparte los vértices en vez de copiarlos
export function shell(source)
{
    const out = new THREE.BufferGeometry()
    for(const [name, attribute] of Object.entries(source.attributes)) out.setAttribute(name, attribute)
    out.setIndex(source.index); for(const g of source.groups) out.addGroup(g.start, g.count, g.materialIndex)
    out.boundingBox = source.boundingBox; out.boundingSphere = source.boundingSphere; out.userData = { ...source.userData }
    return out
}

export function farGeometry(source, ratio = 0.22)
{
    if(source.userData.whole) return null // pieza que se rompería al simplificar
    if(source.userData.far) return source.userData.far
    if(cache.has(source)) return cache.get(source)
    const known = source.index && reduced.get(source.index)
    if(known !== undefined && known !== null)
    {
        let out = null; if(known) { out = shell(source); out.userData = {}; out.setIndex(known) }
        cache.set(source, out); return out
    }
    const triangles = source.index ? source.index.count / 3 : 0
    let out = null
    if(triangles > 600 && source.groups.length < 2)
    {
        const p = source.attributes.position
        const positions = new Float32Array(p.count * 3)
        for(let i = 0; i < p.count; i++) positions.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
        const indices = new Uint32Array(source.index.array)
        const target = Math.max(100, Math.floor(triangles * ratio)) * 3
        let [result] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.03)
        // piezas sueltas (tejas, sillares…): si no se dejan reducir, se agrupan por rejilla
        if(result.length > target * 2) [result] = MeshoptSimplifier.simplifySloppy(indices, positions, 3, null, target, 0.03)
        if(result.length && result.length < indices.length * 0.75)
        {
            out = new THREE.BufferGeometry()
            for(const [name, attribute] of Object.entries(source.attributes)) out.setAttribute(name, attribute)
            out.setIndex(new THREE.BufferAttribute(result, 1))
            out.boundingSphere = source.boundingSphere
            out.boundingBox = source.boundingBox
        }
    }
    if(source.index) reduced.set(source.index, out ? out.index : false)
    cache.set(source, out)
    return out
}

// Edificios de lejos: los muros enteros, sin las piezas menudas (balaustres, peinazos, dentículos…). No deforma nada.
export function sheer(source, size, unit = 1)
{
    if(source.userData.far) return source.userData.far
    const p = source.attributes.position, index = source.index.array, parent = new Int32Array(p.count).map((_, i) => i), find = i => { while(parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
    for(let t = 0; t < index.length; t += 3) { parent[find(index[t + 1])] = find(index[t]); parent[find(index[t + 2])] = find(index[t]) }
    const lo = new Float32Array(p.count * 3).fill(1e9), hi = new Float32Array(p.count * 3).fill(-1e9)
    for(let i = 0; i < p.count; i++) { const r = find(i) * 3; for(let k = 0; k < 3; k++) { const v = p.getComponent(i, k); if(v < lo[r + k]) lo[r + k] = v; if(v > hi[r + k]) hi[r + k] = v } }
    const keep = [], out = shell(source); out.userData = {}
    for(let t = 0; t < index.length; t += 3) { const r = find(index[t]) * 3, d = [0, 1, 2].map(k => (hi[r + k] - lo[r + k]) * unit).sort((a, b) => b - a); if(d[0] * d[1] > size * size || d[0] > size * 6) keep.push(index[t], index[t + 1], index[t + 2]) }
    if(keep.length < 30) { source.userData.whole = true; return null }
    out.setIndex(keep); source.userData.far = out; return out
}

// Copas lejanas: una de cada tres ramitas, algo más grandes para que la copa siga igual de llena.
export function thinCanopy(source, keep = 3, grow = 1.55)
{
    const p = source.attributes.position, index = source.index.array
    const parent = Array.from({ length: p.count }, (_, i) => i)
    const find = i => { while(parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
    for(let t = 0; t < index.length; t += 3) { parent[find(index[t + 1])] = find(index[t]); parent[find(index[t + 2])] = find(index[t]) }
    const cards = new Map()
    for(let i = 0; i < p.count; i++)
    {
        const root = find(i)
        if(!cards.has(root)) cards.set(root, [])
        cards.get(root).push(i)
    }
    const kept = new Set([...cards.keys()].filter((_, n) => n % keep === 0))
    const position = new Float32Array(p.count * 3)
    for(const [root, list] of cards)
    {
        const c = [0, 1, 2].map(k => list.reduce((s, i) => s + p.getComponent(i, k), 0) / list.length)
        for(const i of list) for(let k = 0; k < 3; k++) position[i * 3 + k] = c[k] + (p.getComponent(i, k) - c[k]) * (kept.has(root) ? grow : 1)
    }
    const out = new THREE.BufferGeometry()
    for(const [name, attribute] of Object.entries(source.attributes)) out.setAttribute(name, attribute)
    out.setAttribute('position', new THREE.BufferAttribute(position, 3))
    const result = []
    for(let t = 0; t < index.length; t += 3) if(kept.has(find(index[t]))) result.push(index[t], index[t + 1], index[t + 2])
    out.setIndex(result)
    return out
}

// Para máquinas: quita triángulos sin mover ninguna chapa más de unos milímetros por metro. Nada de agrupar por rejilla, que abre agujeros.
const fine = new WeakMap()
export function solidFar(source, error = 0.0016)
{
    if(fine.has(source)) return fine.get(source)
    let out = null
    if(source.index && source.index.count > 1800 && source.groups.length < 2)
    {
        const p = source.attributes.position, positions = new Float32Array(p.count * 3)
        for(let i = 0; i < p.count; i++) positions.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
        const [result] = MeshoptSimplifier.simplify(new Uint32Array(source.index.array), positions, 3, Math.floor(source.index.count / 3 * 0.18) * 3, error)
        if(result.length && result.length < source.index.count * 0.85)
        {
            out = new THREE.BufferGeometry(); for(const [name, a] of Object.entries(source.attributes)) out.setAttribute(name, a)
            out.setIndex(new THREE.BufferAttribute(result, 1)); out.boundingSphere = source.boundingSphere; out.boundingBox = source.boundingBox
        }
    }
    fine.set(source, out); return out
}
