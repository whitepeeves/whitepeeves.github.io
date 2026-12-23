import * as THREE from 'three/webgpu'
import { loadModel } from './glb.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { dress, texturesReady, albedo, normalOf } from './materials.js'
import { cull } from './Chunks.js'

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
    const textures = new THREE.TextureLoader()
    const files = ['cabin', 'tree_oak', 'tree_birch', 'tree_cherry', 'rocks', 'avatar', 'village', 'tree_pine', 'props', 'avenue']
    let done = 0
    const total = files.length + 1
    const tick = () => onProgress?.(++done / total)

    const models = await Promise.all(files.map(f => loadModel(f).then(m => { tick(); return m })))
    const treeline = await textures.loadAsync(`${base}tex/treeline.png`)
    treeline.colorSpace = THREE.SRGBColorSpace
    treeline.anisotropy = 8
    tick()

    models.forEach(m =>
    {
        m.scene.updateMatrixWorld(true)
        m.scene.traverse(o => { if(o.isMesh && o.geometry.attributes.uv) dress(o.material) })
    })
    const environment = await new HDRLoader().loadAsync(`${base}tex/sky.hdr`)
    environment.mapping = THREE.EquirectangularReflectionMapping

    const assets = { treeline, environment, cabin: models[0].scene, hero: models[5], village: models[6].scene, trees: {}, rocks: [], dirtColor: albedo('ground_path'), dirtNormal: normalOf('ground_path'), forestColor: albedo('ground_leaf'), forestNormal: normalOf('ground_leaf') }
    ;[['oak', 1], ['birch', 2], ['cherry', 3], ['pine', 7]].forEach(([kind, i]) =>
    {
        const scene = models[i].scene
        // Blender numera los nombres repetidos (trunk, trunk.001…): se busca por prefijo
        const find = prefix => { let found; scene.traverse(o => { if(o.isMesh && o.name.startsWith(prefix)) found = o }); return found }
        assets.trees[kind] = { trunk: bake(find('trunk')), canopy: bake(find('canopy')) }
    })
    // rocas escaneadas (Poly Haven): normalizadas a ~0,8 m de radio y apoyadas en el suelo
    const scans = {}
    models[4].scene.traverse(o => { if(o.isMesh) scans[o.name] = o })
    const rock = (name) =>
    {
        const { geometry, material } = bake(scans[name])
        geometry.computeBoundingBox()
        const size = geometry.boundingBox.getSize(new THREE.Vector3()), k = 1.6 / Math.max(size.x, size.z)
        geometry.scale(k, k, k)
        material.metalness = 0
        return { geometry, material }
    }
    assets.rocks = ['rock_moss_set_01_0', 'boulder_01', 'rock_moss_set_01_3', 'namaqualand_boulder_04', 'rock_moss_set_02_3', 'rock_moss_set_01_4', 'namaqualand_boulder_06', 'rock_moss_set_02_5', 'rock_moss_set_02_1'].map(rock)
    assets.boulders = assets.rocks
    assets.scan = (name) => { const { geometry, material } = bake(scans[name]); return new THREE.Mesh(geometry, material) }
    // piedras sueltas: { x, z, y, s (radio en metros), kind, rot }
    assets.placeBoulders = (scene, list, distance) =>
    {
        const groups = new Map()
        for(const p of list) { const key = p.kind + ',' + Math.floor(p.x / 45) + ',' + Math.floor(p.z / 45); if(!groups.has(key)) groups.set(key, []); groups.get(key).push(p) }
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
        for(const items of groups.values())
        {
            const src = assets.rocks[items[0].kind], mesh = new THREE.InstancedMesh(src.geometry, src.material, items.length)
            items.forEach((p, i) => { const s = p.s / 0.8; mesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromEuler(e.set((p.rand - 0.5) * 0.3, p.rot, 0)), new THREE.Vector3(s, s * (0.8 + p.rand * 0.5), s))) })
            mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere()
            scene.add(mesh); cull(items, [mesh], distance)
        }
    }
    // paredón de la cascada
    assets.placeCliff = (group, height) =>
    {
        const put = (name, x, y, z, scale, ry) => { const mesh = assets.scan(name); mesh.position.set(x, y, z); mesh.scale.setScalar(scale); mesh.rotation.y = ry; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh) }
        put('mountainside', 0, -1.9, -3.6, height / 10.2, 0)
        put('mountainside', -7.2, -1.3, -3.0, height / 10.4, 0.3); put('mountainside', 7.4, -1.6, -3.1, height / 10.0, -0.34)
        put('mountainside', -14.5, -2.4, -2.6, height / 11.2, 2.9); put('mountainside', 15, -2.2, -2.8, height / 11.8, 3.4)
        put('namaqualand_cliff_02', -26, -2.2, -2.2, 0.95, 0.35); put('namaqualand_cliff_02', 27, -2.2, -2.6, 0.95, -0.3)
        // repisa donde rompe el agua y bloques caídos
        put('coast_rocks_05', 0.2, 2.7, -0.9, 1.35, 0.4); put('coast_rocks_05', -2.6, 0.2, 0.6, 0.8, 2.2); put('rock_face_02', 2.7, -0.7, 1.0, 0.85, -0.3)
        put('rock_moss_set_01_3', -3.1, 7.3, -2.7, 1.1, 0.5); put('rock_moss_set_01_3', 3.0, 8.0, -2.5, 1.2, 1.7); put('rock_moss_set_01_3', 0.9, 8.55, -1.9, 0.45, 0.2)
        put('namaqualand_cliff_02', -17, -1.5, 0.5, 0.85, 0.7); put('namaqualand_cliff_02', 17, -1.5, 0.2, 0.9, -0.65)
        put('rock_face_02', -4.6, -0.9, 1.0, 1.25, 0.5); put('rock_face_02', 5.6, -0.9, 0.8, 1.35, -0.7)
        put('coast_rocks_05', -6.5, -0.9, 5.0, 1.0, 1.1); put('coast_rocks_05', 7.2, -0.9, 4.6, 0.95, -2.1)
    }

    models[6].scene.traverse(o =>
    {
        if(!o.isMesh) return
        o.castShadow = !o.material.name.startsWith('window_glow')
        o.receiveShadow = true
        o.material.aoMapIntensity = 0.75
        if(o.material.map) o.material.map.anisotropy = 8
    })
    assets.avenue = models[9].scene
    assets.avenue.traverse(o => { if(o.isMesh && o.material.map) o.material.map.anisotropy = 8 })
    assets.props = models[8].scene
    assets.props.traverse(o =>
    {
        if(!o.isMesh) return
        o.castShadow = o.receiveShadow = true
        o.material.aoMapIntensity = 0.75
        if(o.material.map) o.material.map.anisotropy = 8
        if(o.material.name === 'lamp_glow') { o.material.emissive.set('#ffb648'); o.material.emissiveIntensity = 1.8; o.castShadow = false }
    })
    models[0].scene.traverse(o =>
    {
        if(!o.isMesh) return
        o.castShadow = o.name !== 'windowGlass'
        o.receiveShadow = true
        if(o.material.map) o.material.map.anisotropy = 8
    })
    await texturesReady()
    return assets
}
