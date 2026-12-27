import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Los modelos viajan comprimidos (.glz = .glb en gzip, la mitad de peso) y se descomprimen en el navegador.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export async function loadModel(name)
{
    const response = await fetch(`${import.meta.env.BASE_URL}models/${name}.glz`)
    if(!response.ok) throw new Error(`No se pudo descargar el modelo ${name} (${response.status})`)
    let data = await response.arrayBuffer()
    if(new Uint8Array(data, 0, 2)[0] === 0x1f) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const model = await loader.parseAsync(data, ''); delete model.parser; return model // el lector se quedaba con el archivo entero en memoria
}
