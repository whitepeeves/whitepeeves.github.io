// saca las mallas de los animales para rig_animales.py:  node mallas_animales.mjs animals.glz ../mallas.json
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer'; import zlib from 'zlib'; import fs from 'fs'
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
const d = await io.readBinary(new Uint8Array(zlib.gunzipSync(fs.readFileSync(process.argv[2])))); const out = {}
for(const n of d.getRoot().listScenes()[0].listChildren()) { const m = n.getWorldMatrix(); out[n.getName()] = n.getMesh().listPrimitives().map(p => { const P = p.getAttribute('POSITION'), q = [], v = []; for(let i = 0; i < P.getCount(); i++) { P.getElement(i, v); q.push(m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]) } const U = p.getAttribute('TEXCOORD_0'), uv = []; if(U) for(let i = 0; i < U.getCount(); i++) uv.push(...U.getElement(i, [])); return { p: q, uv, i: Array.from(p.getIndices().getArray()), m: p.getMaterial().getName() } }); console.log(n.getName(), out[n.getName()].map(q => q.p.length / 3 + 'v ' + q.i.length / 3 + 't').join(' ')) }
fs.writeFileSync(process.argv[3], JSON.stringify(out))
for(const t of d.getRoot().listTextures()) console.log(t.getName(), t.getMimeType(), t.getSize(), t.getImage().length)
console.log(d.getRoot().listExtensionsUsed().map(e => e.extensionName))
