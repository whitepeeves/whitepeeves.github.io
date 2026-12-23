import * as THREE from 'three/webgpu'
import { farGeometry } from './lod.js'
import { uniform } from '../engine/Still.js'

// El mapa es grande: lo que está lejos de la cámara no se dibuja (o se cambia por una silueta).
export function cells(items, size)
{
    const map = new Map()
    for(const it of items)
    {
        const key = Math.floor(it.x / size) + ',' + Math.floor(it.z / size)
        if(!map.has(key)) map.set(key, [])
        map.get(key).push(it)
    }
    return [...map.values()]
}

const chunks = []
// objects visibles hasta `distance` metros; `far` (opcional) se muestra a partir de ahí, y hasta `limit`
export function cull(items, objects, distance, far = null, limit = Infinity)
{
    const x = items.reduce((s, i) => s + i.x, 0) / items.length
    const z = items.reduce((s, i) => s + i.z, 0) / items.length
    const radius = Math.max(...items.map(i => Math.hypot(i.x - x, i.z - z)))
    // los que proyectan sombra, para apagarla cuando quedan lejos
    const casters = []
    for(const o of objects) { o.userData.managed = true; o.traverse(m => { if(m.isMesh && m.castShadow) casters.push(m) }) }
    // mallas que tienen versión lejana
    const detail = []
    for(const o of objects) o.traverse(m =>
    {
        if(!m.isMesh) return
        const low = farGeometry(m.geometry)
        if(low) detail.push({ mesh: m, high: m.geometry, low })
    })
    chunks.push({ x, z, radius, distance, objects, far, limit, casters, casting: true, detail, simple: false })
}

// Alcance según la calidad: `near` recorta lo que solo cambia por una silueta, `shadow` hasta dónde hay sombra
export const reach = { near: 1, shadow: 70, lod: 55, rooms: 15, shadows: true }
// lo mismo, para las siluetas de árboles: van muchas zonas en una malla y cada árbol decide en el sombreador si le toca
export const watch = { eye: uniform(new THREE.Vector2()), near: uniform(1) }
export function updateChunks(position)
{
    watch.eye.value.set(position.x, position.z); watch.near.value = reach.near
    for(const c of chunks)
    {
        const d = Math.hypot(position.x - c.x, position.z - c.z) - c.radius
        // lo que tiene silueta lejana puede recortarse más; lo demás desaparecería a la vista
        const near = d < c.distance * (c.far ? reach.near : Math.max(reach.near, 0.8))
        for(const o of c.objects) o.visible = near
        if(c.far) c.far.visible = !near && d < c.limit
        // con un margen para que no parpadee en el límite
        const simple = d > reach.lod + (c.simple ? -4 : 4)
        if(simple !== c.simple)
        {
            c.simple = simple
            for(const it of c.detail) it.mesh.geometry = simple ? it.low : it.high
        }
        const casting = reach.shadows && d < reach.shadow
        if(casting !== c.casting)
        {
            c.casting = casting
            for(const m of c.casters) m.castShadow = casting
        }
    }
}
