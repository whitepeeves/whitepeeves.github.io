// Separa las dos puertas de testero del coche en nodos propios (door_a, door_b) con la bisagra en su origen, para poder abrirlas.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { prune, meshopt, dequantize } from '@gltf-transform/functions'
const [,, input, output] = process.argv
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input); await doc.transform(dequantize())
const root = doc.getRoot(), buffer = root.listBuffers()[0], scene = root.listScenes()[0]
const doors = [1, -1].map(s => ({ s, mesh: doc.createMesh('door_' + s), node: doc.createNode(s > 0 ? 'door_front' : 'door_back').setTranslation([s * 2.365, 0, -s * 0.32]) }))
for(const node of root.listNodes()) for(const p of node.getMesh()?.listPrimitives() ?? [])
{
    if(doors.some(d => d.node === node) || node.getName() === 'dirt' || /wheel/.test(node.getName())) continue
    const M = node.getWorldMatrix(), pos = p.getAttribute('POSITION'), ix = p.getIndices().getArray(), n = pos.getCount(), W = [], v = []
    for(let i = 0; i < n; i++) { pos.getElement(i, v); W.push([0, 1, 2].map(k => M[k] * v[0] + M[4 + k] * v[1] + M[8 + k] * v[2] + M[12 + k])) }
    // piezas conexas: una pieza entera va a la puerta o se queda
    const key = new Map(), rep = W.map((q, i) => { const k = q.map(x => Math.round(x * 5000)).join(); if(!key.has(k)) key.set(k, i); return key.get(k) }), up = [...rep.keys()]
    const find = i => { while(up[i] !== i) i = up[i] = up[up[i]]; return i }
    for(let t = 0; t < ix.length; t += 3) { const a = find(rep[ix[t]]); up[find(rep[ix[t + 1]])] = a; up[find(rep[ix[t + 2]])] = a }
    const box = new Map()
    for(let i = 0; i < n; i++) { const c = find(rep[i]), b = box.get(c) ?? box.set(c, [[9, 9, 9], [-9, -9, -9]]).get(c); for(let k = 0; k < 3; k++) { b[0][k] = Math.min(b[0][k], W[i][k]); b[1][k] = Math.max(b[1][k], W[i][k]) } }
    const which = (c) => { const [a, b] = box.get(c); return doors.find(({ s }) => Math.min(a[0] * s, b[0] * s) > 2.3 && Math.max(a[0] * s, b[0] * s) < 2.46 && a[2] > -0.329 && b[2] < 0.329 && a[1] > 1.03 && b[1] < 2.7) }
    const keep = []
    const taken = new Map(doors.map(d => [d, []]))
    for(let t = 0; t < ix.length; t += 3) { const d = which(find(rep[ix[t]])); (d ? taken.get(d) : keep).push(ix[t], ix[t + 1], ix[t + 2]) }
    for(const [d, list] of taken)
    {
        if(!list.length) continue
        const ids = [...new Set(list)], to = new Map(ids.map((i, k) => [i, k])), q = doc.createPrimitive().setMaterial(p.getMaterial())
        for(const name of p.listSemantics())
        {
            const a = p.getAttribute(name), size = a.getElementSize(), out = new Float32Array(ids.length * size)
            ids.forEach((i, k) => { const e = name === 'POSITION' ? [W[i][0] - d.s * 2.365, W[i][1], W[i][2] + d.s * 0.32] : a.getElement(i, []); if(name !== 'POSITION' && name === 'NORMAL') { const l = [0, 1, 2].map(r => M[r] * e[0] + M[4 + r] * e[1] + M[8 + r] * e[2]), h = Math.hypot(...l); out.set(l.map(x => x / h), k * size) } else out.set(e, k * size) })
            q.setAttribute(name, doc.createAccessor().setType(a.getType()).setArray(out).setBuffer(buffer))
        }
        q.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list.map(i => to.get(i)))).setBuffer(buffer)); d.mesh.addPrimitive(q)
        console.log(node.getName(), p.getMaterial().getName(), '→ puerta', d.s, list.length / 3)
    }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(buffer))
}
for(const d of doors) { d.node.setMesh(d.mesh); scene.addChild(d.node) }
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
await io.write(output, doc)
