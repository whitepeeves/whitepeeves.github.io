import * as THREE from 'three/webgpu'
import { Roca, RADIO, C, X0, Y0, Z0, NX, NY, NZ, SIZE, BOCADO, TOPE } from './roca.js'
export { BOCADO, TOPE }

export async function cargarHueco(base)
{
    const info = await (await fetch(base + 'models/mina.json')).json(); let data = await (await fetch(base + 'models/mina.bin')).arrayBuffer()
    if(new Uint8Array(data, 0, 1)[0] === 0x1f) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    return { ...info, data: new Int8Array(data) }
}
// metros hasta la pared en la mina sin tocar, para las que no están activas
export function sinTocar(base)
{
    const [nx, ny, nz] = base.n, { data, cell } = base
    return (x, y, z) => { const i = Math.round((x - base.x0) / cell), j = Math.round((y - base.y0) / cell), k = Math.round((z - base.z0) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1.27 : data[(i * ny + j) * nz + k] / 100 }
}


const trozos = () => { const q = []; for(let a = 0; a * SIZE < NX - 1; a++) for(let b = 0; b * SIZE < NY - 1; b++) for(let c = 0; c * SIZE < NZ - 1; c++) q.push([a, b, c]); return q.sort((p, q) => p[2] - q[2]) } // primero (por el final) lo de la entrada

// La mina que se tiene delante, con su malla. Al picar se resta una bola y se rehacen los trozos que toca. `aparte`: se talla en otro hilo y
// mientras llega vale la mina sin tocar (`lista` dice si ya está)
export class Excavacion extends Roca
{
    constructor({ base, mine, material, digs = [], aparte = false })
    {
        super({ base, id: mine.id, digs: aparte ? [] : digs }); this.mine = mine; this.material = material; this.group = new THREE.Group(); this.chunks = new Map(); this.queue = []; this.lista = true
        if(aparte) this.encarga(base, digs); else this.queue = trozos()
    }
    encarga(base, digs)
    {
        let w; try { w = this.hilo = new Worker(new URL('./roca.worker.js', import.meta.url), { type: 'module' }) } catch { for(const d of digs) this.carve(...d); this.queue = trozos(); return }
        this.lista = false; const falla = () => { if(this.lista) return; this.suelta(); for(const d of digs) this.carve(...d); this.queue = trozos(); this.lista = true; this.onLista?.() }
        w.onerror = falla; this.llegan = []; this.tocados = new Set() // lo picado mientras tanto manda sobre lo que llegue
        w.onmessage = ({ data: d }) => { if(d.field) { this.field = d.field; this.digs = digs.slice(); this.lista = true; this.onLista?.(); return } if(d.fin) return this.suelta(); this.llegan.push(d) }
        w.postMessage({ base, id: this.mine.id, digs, trozos: trozos().reverse() })
    }
    suelta() { this.hilo?.terminate(); this.hilo = null }
    // pica en un punto; rehace lo que cambia
    bite(x, y, z, size = 0, later = false)
    {
        const i = Math.round((x - X0) / C), j = Math.round((y - Y0) / C), k = Math.round((z - Z0) / C); this.carve(i, j + size * 64, k)
        const m = Math.ceil(RADIO[size] / C) + 3, set = new Set(); for(const a of [-m, m]) for(const b of [-m, m]) for(const c of [-m, m]) set.add([(i + a) / SIZE, (j + b) / SIZE, (k + c) / SIZE].map(Math.floor).join())
        for(const key of set) { const q = key.split(',').map(Number); if(!q.every(n => n >= 0)) continue; this.tocados?.add(q.join()); if(!later) this.mesh(...q); else if(!this.queue.some(o => o[0] === q[0] && o[1] === q[1] && o[2] === q[2])) this.queue.push(q) }
    }

    // trabajo pendiente: unos cuantos trozos por fotograma
    work(ms = 5)
    {
        const end = performance.now() + ms; while(this.llegan?.length) { const d = this.llegan.shift(); if(!this.tocados?.has(d.key.join())) this.cuelga(d.key.join(), d.malla); if(performance.now() > end) return false }
        while(this.queue.length && performance.now() < end) this.mesh(...this.queue.pop()); return !this.queue.length && !this.hilo
    }
    mesh(a, b, c) { this.cuelga(`${a},${b},${c}`, this.talla(a, b, c)) }
    cuelga(key, g)
    {
        const old = this.chunks.get(key); if(old) { this.group.remove(old); old.geometry.dispose(); this.chunks.delete(key) } if(!g) return
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(g.col, 3)); geo.setIndex(new THREE.BufferAttribute(g.index, 1)); geo.computeBoundingSphere()
        const mesh = new THREE.Mesh(geo, this.material); mesh.userData.live = true; mesh.matrixAutoUpdate = true; this.group.add(mesh); this.chunks.set(key, mesh)
    }
    dispose() { this.suelta(); for(const m of this.chunks.values()) m.geometry.dispose(); this.group.removeFromParent(); this.chunks.clear() }

    // guardar: tres bytes por golpe
    static pack(digs) { let s = ''; for(const d of digs) s += String.fromCharCode(...d); return btoa(s) }
    static unpack(text) { let s; try { s = atob(text) } catch { return [] } const out = []; for(let i = 0; i + 2 < s.length && out.length < TOPE; i += 3) { const d = [s.charCodeAt(i), s.charCodeAt(i + 1), s.charCodeAt(i + 2)]; if(d[0] < NX && (d[1] & 63) < NY) out.push(d) } return out }
}
