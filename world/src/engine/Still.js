import { uniform as plain, renderGroup } from 'three/tsl'

// Dos ahorros de procesador, que en un mundo con miles de objetos son la mitad de cada fotograma.
//
// 1. Valores compartidos: el viento, el sol o la nieve valen lo mismo para todos los objetos, así que se suben a la gráfica
//    una vez por pasada y no una vez por objeto. Todo el juego crea sus «uniform» con esta función.
export const uniform = (...args) => plain(...args).setGroup(renderGroup)

// 2. Lo que no cambia, no se toca: three.js da por hecho que un material con nodos puede cambiar en cada fotograma y rehace
//    todos sus datos. Con los valores comunes ya compartidos basta con mirar si se ha movido el objeto o ha cambiado su material.
//    Se excluye lo que sí cambia por su cuenta: material.userData.live (texturas que se alternan) y listas de valores propias.
let stale = 0
export const refreshAll = (passes = 12) => { stale = passes } // tras cambiar de textura o de calidad
let known = new WeakMap()
export const olvida = () => { known = new WeakMap() } // lo dibujado hasta ahora se vuelve a mirar entero la próxima vez
export function keepStill(renderer, scene)
{
    const nodes = renderer._nodes; if(!nodes?.needsRefresh) return
    const ask = nodes.needsRefresh.bind(nodes)
    const quiet = (ro) =>
    {
        if(ro.scene !== scene || ro.material.userData.live || ro.object.userData.live || ro.object.isSkinnedMesh) return false
        for(const group of ro.getBindings()) for(const b of group.bindings) if(b.isNodeUniformBuffer && !b.groupNode?.shared && !ro.object.isInstancedMesh) return false
        return true
    }
    nodes.needsRefresh = (ro) =>
    {
        const monitor = ro.getMonitor(), o = ro.object; if(!monitor.hasNode) return ask(ro)
        let s = known.get(ro)
        if(!s) { known.set(ro, s = { quiet: quiet(ro), a: o.instanceMatrix?.version, b: o.instanceColor?.version }); return ask(ro) }
        if(!s.quiet || stale > 0) return ask(ro)
        if(o.isInstancedMesh && (s.a !== o.instanceMatrix.version || s.b !== o.instanceColor?.version)) { s.a = o.instanceMatrix.version; s.b = o.instanceColor?.version; return ask(ro) }
        monitor.hasNode = false; const answer = ask(ro); monitor.hasNode = true; return answer
    }
    const render = renderer.render.bind(renderer); renderer.render = (s, c) => { const r = render(s, c); if(s === scene && stale > 0) stale--; return r }
}

// 3. Las posiciones de la escena se calculan una vez por fotograma y solo en lo que se ve. Lo oculto queda apuntado y se pone al
//    día al reaparecer.
export function placeVisible(scene)
{
    const base = scene.updateMatrixWorld
    const walk = (o, force) =>
    {
        if(!o.visible) { if(force) o.matrixWorldNeedsUpdate = true; return }
        if(o.updateMatrixWorld !== base) { o.updateMatrixWorld(force); return }
        if(o.matrixAutoUpdate) o.updateMatrix()
        if(o.matrixWorldNeedsUpdate || force) { if(o.matrixWorldAutoUpdate) { if(o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix) } o.matrixWorldNeedsUpdate = false; force = true }
        const list = o.children; for(let i = 0; i < list.length; i++) walk(list[i], force)
    }
    scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = false
    return () => { for(const c of scene.children) walk(c, false) }
}
