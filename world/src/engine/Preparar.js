// La primera vez que algo se dibuja, la gráfica tiene que preparar su material y el juego da un tirón. Aquí se dibuja una pieza de
// cada clase mientras se ve la barra de carga, por tandas, para que al entrar ya esté todo listo.
// Las texturas de lo que está lejos se sueltan después: los materiales quedan listos sin llenar la memoria de la gráfica.
// draw(): dibuja un fotograma como los del juego. paso(v): avance de 0 a 1
import { olvida } from './Still.js'

const LEJOS = 70, TOPE = 160e6
export async function prepara({ renderer, scene, draw, paso, cerca, limite = 45000 })
{
    let hechas = 0; const known = new Set(), pick = [], saved = [], start = performance.now()
    scene.traverse(o =>
    {
        const light = o.isLight; saved.push([o, o.visible, o.layers.mask, o.frustumCulled, o.count]); if(light) return
        if(!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material || !o.geometry) return
        for(const m of [o.material].flat())
        {
            const g = o.geometry, key = [m.uuid, o.type, Object.keys(g.attributes ?? {}).sort(), !!g.index, o.isInstancedMesh && !!o.instanceColor, o.castShadow, o.receiveShadow, o.isSkinnedMesh].join()
            if(!known.has(key)) { known.add(key); if(!pick.includes(o)) pick.push(o) }
        }
    })
    // primero lo que rodea al jugador: si el equipo es lento y se acaba el tiempo, lo que queda está lejos
    const far = new Map(pick.map(o => { const e = o.matrixWorld.elements, s = o.isInstancedMesh ? null : o.geometry.boundingSphere?.center; return [o, Math.hypot(e[12] + (s?.x ?? 0) - cerca.x, e[14] + (s?.z ?? 0) - cerca.z)] })); pick.sort((a, b) => far.get(a) - far.get(b))
    const store = renderer._textures, update = store.updateTexture, loose = new Set(); let away = false, held = 0
    const weight = (t) => { const i = t.image; return (i?.width ?? 0) * (i?.height ?? 0) * 5.3 }
    store.updateTexture = function(t, ...rest) { const fresh = !store.get(t).initialized, r = update.call(this, t, ...rest); if(fresh && away && (t.source?.data instanceof ImageBitmap || t.source?.data instanceof HTMLCanvasElement || t.source?.data instanceof HTMLImageElement) && weight(t) > 3e5) { loose.add(t); held += weight(t) } return r }
    const release = () => { for(const t of loose) { t.dispose(); t.needsUpdate = true } loose.clear(); held = 0 }
    // todo encendido pero en una capa que no se dibuja; cada tanda pasa a la buena
    for(const [o] of saved) if(!o.isLight) { o.visible = true; o.layers.mask = 0 }
    try
    {
        for(let i = 0, size = 6; i < pick.length && performance.now() - start < limite;)
        {
            const part = pick.slice(i, i + size), t = performance.now()
            away = far.get(part[0]) > LEJOS
            for(const o of part) { o.layers.mask = 1; o.frustumCulled = false; if(o.isInstancedMesh && !o.count) o.count = 1 }
            try { draw() } catch(e) { console.warn('preparar', part.map(o => o.name || o.material.name || o.type).join(), e) }
            for(const o of part) o.layers.mask = 0
            if(held > TOPE) release()
            i += part.length; hechas = i; const spent = performance.now() - t; size = Math.max(2, Math.min(40, Math.round(size * (spent > 160 ? 0.6 : spent < 60 ? 1.6 : 1)))); paso?.(i / pick.length)
            await new Promise(r => setTimeout(r, 0))
        }
    }
    finally { store.updateTexture = update; release(); olvida(); for(const [o, visible, mask, culled, count] of saved) { o.visible = visible; o.layers.mask = mask; o.frustumCulled = culled; if(o.isInstancedMesh) o.count = count } }
    return { clases: pick.length, hechas, ms: Math.round(performance.now() - start) }
}
