import * as THREE from 'three/webgpu'
import { loadModel } from '../glb.js'
import { Rig } from './hueso.js'

// Modelos de los animales con su esqueleto, centrados: el origen entre las patas, a ras de suelo, mirando a +z.
let ready = null
export const cargar = () => ready ??= Promise.all(['animals', 'fieras'].map(loadModel)).then(all =>
{
    const out = {}; for(const gltf of all) gltf.scene.updateMatrixWorld(true)
    for(const child of all.flatMap(g => [...g.scene.children]))
    {
        const parts = []
        child.traverse(o =>
        {
            if(!o.isMesh) return
            const g = new THREE.BufferGeometry(), src = o.geometry; if(src.index) g.setIndex(src.index)
            for(const [n, name] of [['position', 'position'], ['normal', 'normal'], ['uv', 'uv'], ['_huesos', 'huesos'], ['_pesos', 'pesos']])
            {
                const a = src.attributes[n]; if(!a) continue; const v = new Float32Array(a.count * a.itemSize)
                for(let i = 0; i < a.count; i++) for(let c = 0; c < a.itemSize; c++) v[i * a.itemSize + c] = a.getComponent(i, c)
                // los huesos van como bytes: cuatro por vértice
                if(n[0] === '_') { const b = new Uint8Array(v.length); for(let i = 0; i < v.length; i++) b[i] = Math.round(v[i] * (name === 'pesos' ? 255 : 1)); g.setAttribute(name, new THREE.BufferAttribute(name === 'pesos' ? b : new Float32Array(v), a.itemSize, name === 'pesos')) }
                else g.setAttribute(name, new THREE.BufferAttribute(v, a.itemSize))
            }
            g.applyMatrix4(o.matrixWorld); g.computeBoundingBox(); parts.push({ geometry: g, source: o.material })
        })
        const box = new THREE.Box3(); for(const p of parts) box.union(p.geometry.boundingBox)
        const c = box.getCenter(new THREE.Vector3()); for(const p of parts) p.geometry.translate(-c.x, -box.min.y, -c.z)
        box.translate(new THREE.Vector3(-c.x, -box.min.y, -c.z)); out[child.name] = { parts, box, rig: new Rig(child.name) }
    }
    return out
})
