// Comprime la estación: luz y color por vértice a 8 bits, puertas con origen exacto y meshopt.  node tool/estacion.mjs entrada.glb salida.glz
import { NodeIO, Accessor } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { prune, dedup, meshopt, quantize, reorder, weld } from '@gltf-transform/functions'
import { gzipSync } from 'zlib'
import fs from 'fs'
const [,, input, output] = process.argv
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input), root = doc.getRoot(), done = new Set()
for(const mesh of root.listMeshes()) for(const p of mesh.listPrimitives())
{
    for(const s of p.listSemantics())
    {
        const a = p.getAttribute(s); if(done.has(a)) continue; done.add(a)
        if(s === '_LIGHT' || s === 'COLOR_0')
        {
            const n = a.getCount(), k = a.getElementSize(), out = new Uint8Array(n * 4), e = []
            for(let i = 0; i < n; i++) { a.getElement(i, e); for(let c = 0; c < 4; c++) out[i * 4 + c] = c < k ? Math.round(Math.min(1, Math.max(0, e[c])) * 255) : 255 }
            a.setType(Accessor.Type.VEC4).setArray(out).setNormalized(true)
        }
        if(s === 'TEXCOORD_0') { const q = a.getArray(); for(let i = 0; i < q.length; i++) q[i] = Math.round(q[i] * 1024) / 1024 }
    }
}
for(const node of root.listNodes()) if(/^(door_|fan_|bogie_|eje)/.test(node.getName()))
{
    // piezas móviles: su luz va toda por vértice, así que apuntan a la franja blanca del mapa
    const m = node.getMesh(); for(const p of m.listPrimitives()) { const a = p.getAttribute('TEXCOORD_1'); if(a) for(let i = 0; i < a.getCount(); i++) a.setElement(i, [0.5, 0.992]) }
    node.setMesh(null); node.addChild(doc.createNode(node.getName() + '_malla').setMesh(m)) }
await doc.transform(prune({ keepAttributes: true }), dedup(), weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeTexcoord: 14, pattern: /^(POSITION|NORMAL|TEXCOORD_1)$/ }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 16 }))
const bin = Buffer.from(await io.writeBinary(doc)); fs.writeFileSync(output, /glz$/.test(output) ? gzipSync(bin, { level: 9 }) : bin)
console.log(output, (bin.length / 1e6).toFixed(2), 'MB →', (fs.statSync(output).size / 1e6).toFixed(2), 'MB', 'mallas', root.listMeshes().length)
