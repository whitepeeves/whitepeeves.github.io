import * as THREE from 'three/webgpu'
import SHARED from './materials.json'

// Biblioteca de materiales (tex/m): escaneos CC0 de Poly Haven. Las casas, el mobiliario y el suelo
// comparten estas texturas en vez de llevarlas repetidas dentro de cada modelo.
const base = import.meta.env.BASE_URL
const loader = new THREE.TextureLoader()
const cache = new Map()
const waiting = []

export function tex(file, srgb = false)
{
    if(!cache.has(file))
    {
        const job = {}
        job.promise = new Promise(resolve => { job.resolve = resolve })
        const t = loader.load(`${base}tex/${file}`, job.resolve, undefined, job.resolve)
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.anisotropy = 8
        if(srgb) t.colorSpace = THREE.SRGBColorSpace
        t.userData.ready = job.promise; cache.set(file, t)
        waiting.push(job.promise)
    }
    return cache.get(file)
}

export const albedo = (name) => tex(`m/${name}_a.webp`, true)
export const normalOf = (name) => tex(`m/${SHARED[name] ?? name}_n.webp`)
export const roughOf = (name) => tex(`m/${SHARED[name] ?? name}_r.webp`)
export const texturesReady = () => Promise.all(waiting)

const METAL = { iron: 0.55, rust: 0.2, ob_forja: 0.55, st_brass: 0.75 }
// Viste un material de un .glb con su textura de la biblioteca
export function dress(material)
{
    const name = material.userData.lib
    if(!name || material.userData.dressed) return material
    material.userData.dressed = true
    material.map = albedo(name)
    material.normalMap = normalOf(name)
    material.roughnessMap = roughOf(name)
    material.color.set('#ffffff')
    material.roughness = 1
    material.metalness = METAL[name] ?? 0
    material.normalScale.set(1, 1)
    return material
}

// Material nuevo a partir de la biblioteca
export function fromLibrary(name, { repeat = 1, ...options } = {})
{
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: METAL[name] ?? 0, ...options })
    const pick = t => { if(repeat === 1) return t; const ready = t.userData.ready; t.userData.ready = null; const c = t.clone(); t.userData.ready = ready; c.repeat.set(repeat, repeat); c.source = t.source; if(!t.image) { c.version = 0; ready.then(() => { c.needsUpdate = true }) } return c }
    m.name ||= name
    m.map = pick(albedo(name)); m.normalMap = pick(normalOf(name)); m.roughnessMap = pick(roughOf(name))
    return m
}
