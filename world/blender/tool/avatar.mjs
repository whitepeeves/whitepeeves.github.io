// Comprime el personaje: texturas webp (cuerpo a 2048; normales a 1024), animaciones sin claves sobrantes y meshopt.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import { prune, dedup, meshopt, textureCompress, resample } from '@gltf-transform/functions'
import sharp from 'sharp'
import fs from 'fs'
const [,, input, output] = process.argv
await MeshoptDecoder.ready; await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(input)
// los huesos de la cara no se mueven: fuera sus pistas, y las posiciones y escalas fijas
for(const a of doc.getRoot().listAnimations()) for(const c of a.listChannels())
{
    const n = c.getTargetNode().getName(), p = c.getTargetPath()
    if(p === 'scale' || (p === 'translation' && n !== 'Bip01') || /Canin|Cheek|Eye|brow|Masset|Mouth|lip|Jaw|Tongue|Nose|Lip/.test(n)) { c.getSampler().dispose(); c.dispose() }
}
await doc.transform(resample({ tolerance: 0.0004 }), prune(), dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [2048, 2048], quality: 84, slots: /baseColor/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 86, slots: /normal/ }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
await io.write(output, doc)
console.log(output, (fs.statSync(output).size / 1e6).toFixed(2), 'MB', doc.getRoot().listAnimations().map(a => a.getName()).join(' '), doc.getRoot().listMaterials().map(m => m.getName() + (m.getBaseColorTexture() ? '*' : '')).join(' '))
