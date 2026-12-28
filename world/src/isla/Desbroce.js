import * as THREE from 'three/webgpu'

// Los árboles, matas y flores del valle van plantados de una vez, en mallas que no cambian. Aquí se sabe cuál es cada uno, para poder
// quitar los que estorben a una casa y devolverlos a su sitio si al final no se construye.
const nada = new THREE.Matrix4().makeScale(0, 0, 0), CELDA = 8, clave = (x, z) => Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA), punto = (x, z) => x.toFixed(2) + ',' + z.toFixed(2)
export class Desbroce
{
    constructor({ valle, assets, colliders }) { Object.assign(this, { valle, assets, colliders }); this.mapa = null }
    apunta()
    {
        const M = this.mapa = new Map(), rocas = new Set(this.assets.rocks.map(r => r.material)), m = new THREE.Matrix4(); this.plantas = new Set()
        for(const g of [this.valle.vegetation?.group, this.valle.flora?.group]) g?.traverse(o => { if(!o.isInstancedMesh || rocas.has(o.material)) return; o.geometry.computeBoundingBox(); const alta = o.geometry.boundingBox.max.y; for(let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); const e = m.elements, x = e[12], z = e[14]; if(!x && !z) continue; const k = clave(x, z), l = M.get(k) ?? M.set(k, []).get(k); l.push({ o, i, x, z, alto: alta * e[5] > 2.4, m: m.toArray() }); this.plantas.add(punto(x, z)) } })
    }
    es(o) { if(!this.mapa) this.apunta(); return this.plantas.has(punto(o.x, o.z)) }
    // las plantas dentro de una casa de medio ancho hw y medio fondo hd
    dentro(x, z, rot, hw, hd, copa = 0)
    {
        if(!this.mapa) this.apunta(); const out = [], c = Math.cos(rot), s = Math.sin(rot), r = Math.hypot(hw, hd) + copa; for(let i = Math.floor((x - r) / CELDA); i <= Math.floor((x + r) / CELDA); i++) for(let j = Math.floor((z - r) / CELDA); j <= Math.floor((z + r) / CELDA); j++) for(const p of this.mapa.get(i * 65536 + j) ?? []) { const u = p.x - x, v = p.z - z, k = p.alto ? copa : 0; if(Math.abs(u * c - v * s) < hw + k && Math.abs(u * s + v * c) < hd + k) out.push(p) } return out
    }
    pon(lista, si) { const T = new THREE.Matrix4(); for(const p of lista) { if(!si) p.fuera = (p.fuera ?? 0) + 1; else p.fuera = Math.max(0, (p.fuera ?? 1) - 1); p.o.setMatrixAt(p.i, p.fuera ? nada : T.fromArray(p.m)); p.o.instanceMatrix.needsUpdate = true; for(const o of this.colliders.near(p.x, p.z)) if(o.r !== undefined && Math.abs(o.x - p.x) < 0.02 && Math.abs(o.z - p.z) < 0.02 && !o.top) o.off = !!p.fuera } }
}
