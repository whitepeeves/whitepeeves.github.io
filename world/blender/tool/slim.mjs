// Quita de un .glb las texturas que ya están en tex/m y orienta la veta de cada tabla a lo largo de la pieza.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { prune, dedup, meshopt, textureCompress, quantize, reorder } from '@gltf-transform/functions'
import sharp from 'sharp'
import fs from 'fs'
const [,, input, output, atlas = '1024'] = process.argv
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input)
const lib = new Set(fs.readdirSync('/home/claude/mundo-3d/public/tex/m').filter(f => f.endsWith('_a.webp')).map(f => f.slice(0, -7)))
const alias = { faro_plaster: 'plaster', faro_stone: 'stone_chimney', faro_wood: 'planks_dark', masonry: 'stone', clay: 'rooftile', timber: 'planks', timber_dark: 'planks_dark' }
const wood = new Set(['planks', 'planks_dark', 'timber', 'timber_dark', 'timber_grey', 'barnwood', 'door', 'drift', 'shingles', 'canvas_', ...[...lib].filter(n => n.startsWith('paint_'))])
let stripped = 0, turned = 0
const isAvenue = /avenue/.test(input)
for(const m of doc.getRoot().listMaterials())
{
    let name = m.getName().replace(/\.\d+$/, '')
    if(/station/.test(input) && name === 'brick') continue
    if(!isAvenue && name === 'clay') continue // en las demás casas «clay» es barro liso
    if(!lib.has(alias[name] ?? name)) continue
    if(!m.getBaseColorTexture() && !/^(iron|paint_|canvas|soil)/.test(name)) continue
    m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null)
    m.setExtras({ lib: alias[name] ?? name, ...(/^faro/.test(name) && { id: name }) }); stripped++
}
const done = new Set()
for(const mesh of doc.getRoot().listMeshes()) for(const p of mesh.listPrimitives())
{
    const name = p.getMaterial()?.getName().replace(/\.\d+$/, '')
    if(!wood.has(name)) continue
    const pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), ix = p.getIndices()
    if(!uv || done.has(uv)) continue; done.add(uv)
    const n = pos.getCount(), P = Array.from({ length: n }, (_, i) => pos.getElement(i, [])), U = Array.from({ length: n }, (_, i) => uv.getElement(i, []))
    const ids = new Map(), rep = new Int32Array(n), parent = []
    P.forEach((q, i) => { const k = q.map(v => Math.round(v * 2e4)).join(); if(!ids.has(k)) { ids.set(k, parent.length); parent.push(parent.length) } rep[i] = ids.get(k) })
    const find = i => { while(parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
    const I = ix.getArray()
    for(let t = 0; t < I.length; t += 3) { const a = find(rep[I[t]]); parent[find(rep[I[t + 1]])] = a; parent[find(rep[I[t + 2]])] = a }
    const comp = new Map()
    for(let i = 0; i < n; i++) { const c = find(rep[i]); if(!comp.has(c)) comp.set(c, []); comp.get(c).push(i) }
    const axis = new Map()
    for(const [c, list] of comp)
    {
        const mean = [0, 1, 2].map(k => list.reduce((s, i) => s + P[i][k], 0) / list.length)
        const C = [0, 0, 0, 0, 0, 0]
        for(const i of list) { const d = P[i].map((v, k) => v - mean[k]); C[0] += d[0] * d[0]; C[1] += d[0] * d[1]; C[2] += d[0] * d[2]; C[3] += d[1] * d[1]; C[4] += d[1] * d[2]; C[5] += d[2] * d[2] }
        let v = [1, 0.9, 1.1]
        for(let k = 0; k < 24; k++) { v = [C[0] * v[0] + C[1] * v[1] + C[2] * v[2], C[1] * v[0] + C[3] * v[1] + C[4] * v[2], C[2] * v[0] + C[4] * v[1] + C[5] * v[2]]; const l = Math.hypot(...v) || 1; v = v.map(x => x / l) }
        axis.set(c, v)
    }
    const decided = new Int8Array(n)
    for(let t = 0; t < I.length; t += 3)
    {
        const [a, b, c] = [I[t], I[t + 1], I[t + 2]], d = axis.get(find(rep[a]))
        const e = [b, c].map(i => P[i].map((v, k) => v - P[a][k])), w = [b, c].map(i => [U[i][0] - U[a][0], U[i][1] - U[a][1]])
        const det = w[0][0] * w[1][1] - w[1][0] * w[0][1]; if(Math.abs(det) < 1e-9) continue
        const du = [0, 1, 2].map(k => (e[0][k] * w[1][1] - e[1][k] * w[0][1]) / det), dv = [0, 1, 2].map(k => (e[1][k] * w[0][0] - e[0][k] * w[1][0]) / det)
        const nu = Math.abs(du.reduce((s, x, k) => s + x * d[k], 0)) / Math.hypot(...du), nv = Math.abs(dv.reduce((s, x, k) => s + x * d[k], 0)) / Math.hypot(...dv)
        const s = nu > nv * 1.15 ? 1 : -1
        for(const i of [a, b, c]) if(!decided[i]) decided[i] = s
    }
    for(let i = 0; i < n; i++) if(decided[i] === 1) { uv.setElement(i, [U[i][1], U[i][0]]); turned++ }
}
// UV redondeadas a medio milímetro: sin perder nada visible, comprimen mucho mejor
for(const mesh of doc.getRoot().listMeshes()) for(const p of mesh.listPrimitives())
{
    const uv = p.getAttribute('TEXCOORD_0'); if(!uv || uv.getNormalized() || !(uv.getArray() instanceof Float32Array)) continue
    const a = uv.getArray(); for(let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * 1024) / 1024
}
await doc.transform(prune({ keepAttributes: true }), dedup(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+atlas, +atlas], quality: 82 }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizeTexcoord: 14 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }))
await io.write(output, doc)
console.log(output, 'materiales', stripped, 'vértices girados', turned, (fs.statSync(output).size / 1e6).toFixed(1), 'MB')
