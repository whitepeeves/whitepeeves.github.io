import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const base = import.meta.env.BASE_URL

// Los .glb comprimidos usan atributos enteros y una matriz en el nodo. Para instanciar la geometría
// hay que pasarla a coma flotante y aplicarle esa matriz.
function bake(mesh)
{
    const source = mesh.geometry
    const geometry = new THREE.BufferGeometry()
    if(source.index) geometry.setIndex(source.index)
    for(const [name, attribute] of Object.entries(source.attributes))
    {
        const size = attribute.itemSize
        const data = new Float32Array(attribute.count * size)
        for(let i = 0; i < attribute.count; i++)
            for(let c = 0; c < size; c++)
                data[i * size + c] = attribute.getComponent(i, c)
        geometry.setAttribute(name, new THREE.BufferAttribute(data, size))
    }
    geometry.applyMatrix4(mesh.matrixWorld)
    return { geometry, material: mesh.material }
}

// Modelos hechos en Blender (scripts en blender/) y texturas sueltas.
export async function loadAssets(onProgress)
{
    const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const textures = new THREE.TextureLoader()
    const files = ['cabin', 'tree_oak', 'tree_birch', 'tree_cherry', 'rocks']
    let done = 0
    const total = files.length + 2
    const tick = () => onProgress?.(++done / total)

    const models = await Promise.all(files.map(f => gltf.loadAsync(`${base}models/${f}.glb`).then(m => { tick(); return m.scene })))
    const [dirtColor, dirtNormal] = await Promise.all(['dirt_albedo', 'dirt_normal'].map(n => textures.loadAsync(`${base}tex/${n}.jpg`).then(t =>
    {
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        tick()
        return t
    })))
    dirtColor.colorSpace = THREE.SRGBColorSpace

    models.forEach(m => m.updateMatrixWorld(true))

    const assets = { cabin: models[0], trees: {}, rocks: [], dirtColor, dirtNormal }
    ;['oak', 'birch', 'cherry'].forEach((kind, i) =>
    {
        const scene = models[i + 1]
        // Blender numera los nombres repetidos (trunk, trunk.001…): se busca por prefijo
        const find = prefix => { let found; scene.traverse(o => { if(o.isMesh && o.name.startsWith(prefix)) found = o }); return found }
        assets.trees[kind] = { trunk: bake(find('trunk')), canopy: bake(find('canopy')) }
    })
    models[4].traverse(o =>
    {
        if(!o.isMesh) return
        o.position.set(0, 0, 0) // las rocas venían en fila: se recentran antes de fijar la geometría
        o.updateMatrixWorld(true)
        assets.rocks.push(bake(o))
    })

    models[0].traverse(o =>
    {
        if(!o.isMesh) return
        o.castShadow = o.name !== 'windowGlass'
        o.receiveShadow = true
        if(o.material.map) o.material.map.anisotropy = 8
    })
    return assets
}
