// mete huesos y pesos (4 por vértice) en las mallas, sin tocar nada más
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import zlib from 'zlib'; import fs from 'fs'
const [,, input, weights, output] = process.argv
await MeshoptDecoder.ready; await MeshoptEncoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const d = await io.readBinary(new Uint8Array(zlib.gunzipSync(fs.readFileSync(input)))), W = JSON.parse(fs.readFileSync(weights)), buffer = d.getRoot().listBuffers()[0]
for(const n of d.getRoot().listScenes()[0].listChildren()) { const w = W[n.getName()]; let o = 0; for(const p of n.getMesh().listPrimitives()) { const c = p.getAttribute('POSITION').getCount(); for(const [k, a, norm] of [['_HUESOS', w.j, false], ['_PESOS', w.w, true]]) p.setAttribute(k, d.createAccessor().setType('VEC4').setBuffer(buffer).setArray(new Uint8Array(a.slice(o * 4, (o + c) * 4))).setNormalized(norm)); o += c } }
const bin = Buffer.from(await io.writeBinary(d)); fs.writeFileSync(output, zlib.gzipSync(bin, { level: 9 })); console.log(output, (fs.statSync(output).size / 1e6).toFixed(2), 'MB')
