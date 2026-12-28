import * as THREE from 'three/webgpu'
import { GRID, FINO, alto, MAPA, trail, rail, shore, sample, aridity, coldness, marsh, redwood, ashes, golden, autumn, eternal, nivel, PADS } from '../world/wild.js'

import { border } from '../world/bounds.js'
import { coastZ } from '../world/coast.js'
import { hueco, MINAS } from '../world/bocaminas.js'

// El terreno de la isla enorme: un árbol de cuadros de 32 celdas, de 2 m junto a la cámara y el doble en cada nivel. Un cuadro se
// parte cuando se está cerca, y no desaparece hasta que sus cuatro hijos están hechos: nunca hay huecos ni saltos.
const { x0, z0 } = GRID, { cell, w, h } = FINO, GW = GRID.w, N = 32, TOP = 7, WAY = 8, tosco = (i, j) => (j >> 1) * GW + (i >> 1) // de punto fino a punto del mapa
const at = alto, unit = (v) => Math.min(1, Math.max(0, v))

// ── sendas: los tramos que pasan por cada cuadro de 64 m
const tramos = new Map()
export function prepara() { for(const P of MAPA.caminos) for(let s = 0; s < P.length - 1; s++) { const [ax, az] = P[s], [bx, bz] = P[s + 1]; for(let i = Math.floor((Math.min(ax, bx) - WAY - x0) / 64); i <= Math.floor((Math.max(ax, bx) + WAY - x0) / 64); i++) for(let j = Math.floor((Math.min(az, bz) - WAY - z0) / 64); j <= Math.floor((Math.max(az, bz) + WAY - z0) / 64); j++) { const k = i * 4096 + j; (tramos.get(k) ?? tramos.set(k, []).get(k)).push([ax, az, bx, bz]) } } }
// una calle nueva, y un corro sin hierba
const pelados = []
export const agujeros = [] // bocas de túnel: funciones (x, z) que dicen qué celdas se quitan
export const pela = (x, z, r) => { pelados.push([x, z, r]) }
export function calle(P) { for(let s = 0; s < P.length - 1; s++) { const [ax, az] = P[s], [bx, bz] = P[s + 1]; for(let i = Math.floor((Math.min(ax, bx) - WAY - x0) / 64); i <= Math.floor((Math.max(ax, bx) + WAY - x0) / 64); i++) for(let j = Math.floor((Math.min(az, bz) - WAY - z0) / 64); j <= Math.floor((Math.max(az, bz) + WAY - z0) / 64); j++) { const k = i * 4096 + j; (tramos.get(k) ?? tramos.set(k, []).get(k)).push([ax, az, bx, bz]) } } }
// vector hasta el centro de la senda más próxima y su distancia (WAY si no hay)
const lane = [WAY, 0, WAY]
export function senda(x, z)
{
    lane[0] = WAY; lane[1] = 0; lane[2] = WAY; const list = tramos.get(Math.floor((x - x0) / 64) * 4096 + Math.floor((z - z0) / 64)); if(!list) return lane
    for(const [ax, az, bx, bz] of list) { const ux = bx - ax, uz = bz - az, t = unit(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)), dx = ax + ux * t - x, dz = az + uz * t - z, d = Math.hypot(dx, dz); if(d < lane[2]) { lane[0] = dx; lane[1] = dz; lane[2] = d } }
    return lane
}
// cuánta hierba hay en un punto de la rejilla, 0..1 (la misma cuenta que meadow.js)
export function hierba(i, j)
{
    if(i < 1 || j < 1 || i >= w - 1 || j >= h - 1) return 0
    const k = tosco(i, j), y = at(i, j), x = x0 + i * cell, z = z0 + j * cell; if(y < -0.05) return 0
    const s = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * cell); if(s > 0.95) return 0
    let g = unit((rail[k] / 8 - 2.2) / 1.2) * unit((0.95 - s) / 0.3) * unit((250 - y) / 50) * unit((shore(x, z) - 14) / 8); if(!g) return 0
    g *= (1 - ashes(x, z) * 0.93) * (1 - coldness(x, z) * 0.82) * (1 - aridity(x, z) * 0.97) * (1 - eternal(x, z, y + 4) * 0.95) * (1 - redwood(x, z) * 0.5 - marsh(x, z) * 0.12)
    const l = nivel(x, z); if(l !== null && y < l + 0.12) return 0
    for(const [a, b, r] of pelados) if(Math.abs(a - x) < r + 2 && Math.abs(b - z) < r + 2) g *= unit((Math.hypot(a - x, b - z) - r + 1) / 2)
    for(const m of MINAS) { const d = Math.hypot(x - m.x - m.s * 6, z - m.z - m.c * 6); if(d < 16) g *= unit((d - 9.5) / 5) }
    for(const q of PADS) if(q.k < 3 && Math.abs(x - q.x) < q.r && Math.abs(z - q.z) < q.r) g *= unit((Math.hypot(x - q.x, z - q.z) - q.r * 0.3) / (q.r * 0.6))
    return g
}
export const seco = (x, z) => Math.max(aridity(x, z), golden(x, z) * 0.72, autumn(x, z) * 0.45, marsh(x, z) * 0.3)

export class Relieve
{
    constructor({ scene, material, detalle = 1.5 })
    {
        prepara(); Object.assign(this, { scene, material, detalle }); this.roots = []; this.hechos = 0; this.reloj = 0; this.vistos = new Set()
        const n = N << TOP; for(let j = 0; j < h - 1; j += n) for(let i = 0; i < w - 1; i += n) this.roots.push(this.nodo(i, j, TOP))
    }
    nodo(i, j, l) { const s = (N << l) * cell; return { i, j, l, s, x: x0 + i * cell + s / 2, z: z0 + j * cell + s / 2, mesh: undefined, hijos: null, uso: 0 } }

    haz(t)
    {
        const k = 1 << t.l, row = N + 1, count = row * row + row * 4, pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), land = new Float32Array(count * 4), way = new Float32Array(count * 4), scarp = new Float32Array(count), index = [], e = Math.max(1, k >> 1); let v = 0, top = -99
        if(t.i >= w - 1 || t.j >= h - 1) { t.mesh = null; return }
        const ring = (a, b, r) => (at(a - r, b) + at(a + r, b) + at(a, b - r) + at(a, b + r)) / 4
        // el llano del valle lo pone Ground.js: aquí se hunde un poco y, de cerca, ni se dibuja
        const cerca = Math.hypot(t.x - 190, t.z + 20) < 620 + t.s, casa = cerca && k <= 2 ? (x, z) => border(x, z) < -14 && z < coastZ(x) - 1 : null
        const put = (i, j, drop) =>
        {
            const a = Math.min(w - 1, i), b = Math.min(h - 1, j), x = x0 + a * cell, z = z0 + b * cell, y = at(a, b), nx = (at(a - e, b) - at(a + e, b)) / (2 * e * cell), nz = (at(a, b - e) - at(a, b + e)) / (2 * e * cell), l = Math.hypot(nx, 1, nz), o = v * 3, q = v * 4; if(y > top) top = y
            pos[o] = x; pos[o + 1] = (cerca && border(x, z) < 22 && z < coastZ(x) + 1.5 ? y < 0.06 ? -0.5 : y - 0.04 : y) - drop; pos[o + 2] = z; nor[o] = nx / l; nor[o + 1] = 1 / l; nor[o + 2] = nz / l
            if(k < 5) { const s = senda(x, z); way[q] = s[0]; way[q + 1] = s[1]; way[q + 2] = Math.max(0, s[2] - cell * k * 0.72) } else { way[q] = way[q + 2] = WAY; land[q] = trail[tosco(a, b)] / 255 * 0.8 }
            if(cerca && k < 3) for(const m of MINAS) { const d = Math.hypot(x - m.x - m.s * 5, z - m.z - m.c * 5) - 8; if(d < way[q + 2]) way[q + 2] = Math.max(0, d) } way[q + 3] = 1.6; const cut = Math.hypot(at(a + 1, b) - at(a - 1, b), at(a, b + 1) - at(a, b - 1)) / (4 * cell) * 2; scarp[v] = unit((cut - 0.6) * 1.25)
            land[q + 1] = Math.max(-1, Math.min(1, ((ring(a, b, 2) - y) / 2 * 0.55 + (ring(a, b, 6) - y) / 6 * 0.45) * -0.9)); land[q + 3] = hierba(a, b)
            land[q + 2] = y > 3.4 ? 0 : unit((26 - shore(x, z)) / 12) * unit((3.4 - y) / 1.6); v++
        }
        for(let j = 0; j <= N; j++) for(let i = 0; i <= N; i++) put(t.i + i * k, t.j + j * k, 0)
        // la diagonal, por donde menos se dobla el suelo salvo de cerca, que es la que pisa el jugador
        for(let j = 0; j < N; j++) for(let i = 0; i < N; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; if(casa?.(pos[a * 3] + k, pos[a * 3 + 2] + k) || k === 1 && cerca && (hueco(pos[a * 3] + 1, pos[a * 3 + 2] + 1) || agujeros.some(f => f(pos[a * 3] + 1, pos[a * 3 + 2] + 1)))) continue; if(k > 1 && Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) index.push(a, c, d, a, d, b); else index.push(a, c, b, b, c, d) }
        for(const [side, flip] of [[q => [q, 0], 1], [q => [q, N], 0], [q => [0, q], 0], [q => [N, q], 1]]) { const base = v; for(let q = 0; q <= N; q++) { const [i, j] = side(q); put(t.i + i * k, t.j + j * k, 1.2 + k * 1.3) } for(let q = 0; q < N; q++) { const [i, j] = side(q), [i2, j2] = side(q + 1), a = j * row + i, b = j2 * row + i2, c = base + q; flip ? index.push(a, b, c, b, c + 1, c) : index.push(a, c, b, b, c, c + 1) } }
        if(top < -14) { t.mesh = null; return } // fondo del mar: no se ve
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('land', new THREE.BufferAttribute(land, 4)); g.setAttribute('way', new THREE.BufferAttribute(way, 4)); g.setAttribute('scarp', new THREE.BufferAttribute(scarp, 1)); g.setIndex(index); g.computeBoundingSphere()
        const m = new THREE.Mesh(g, this.material); m.receiveShadow = true; m.userData.managed = true; m.matrixAutoUpdate = false; m.visible = false; m.userData.top = top; m.userData.cuadro = t; this.scene.add(m); t.mesh = m; this.hechos++
    }
    tira(t) { if(t.hijos) { t.hijos.forEach(q => this.tira(q)); t.hijos = null } if(t.mesh) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); this.hechos-- } t.mesh = undefined }

    // se rehace lo de cerca de un punto (calles y solares nuevos)
    rehaz(x, z, r) { const v = (t) => { if(Math.abs(t.x - x) > r + t.s / 2 || Math.abs(t.z - z) > r + t.s / 2) return; if(t.hijos) t.hijos.forEach(v); if(t.l < 4 && t.mesh) { this.vistos.delete(t.mesh); this.scene.remove(t.mesh); t.mesh.geometry.dispose(); this.hechos--; t.mesh = undefined } }; this.roots.forEach(v); this.last = null }

    update(eye, todo = false)
    {
        if(!this.last || Math.hypot(eye.x - this.last.x, eye.z - this.last.z) > 90) todo = true
        this.last = { x: eye.x, z: eye.z }; this.reloj++; let gasto = todo ? 1e5 : 3; const antes = this.vistos, ahora = this.vistos = new Set(), alto = Math.max(0, eye.y - sample(eye.x, eye.z))
        const listo = (t) => { if(t.mesh === undefined) { if(gasto <= 0) return false; gasto--; this.haz(t) } return true }
        const visita = (t) =>
        {
            t.uso = this.reloj; const d = Math.hypot(Math.max(0, Math.abs(eye.x - t.x) - t.s / 2), Math.max(0, Math.abs(eye.z - t.z) - t.s / 2), alto * 0.8)
            if(t.l && d < t.s * this.detalle)
            {
                if(!t.hijos) { const m = N << (t.l - 1); t.hijos = [0, 1, 2, 3].map(q => this.nodo(t.i + (q & 1) * m, t.j + (q >> 1) * m, t.l - 1)) }
                let ok = true; for(const q of t.hijos) if(!listo(q)) ok = false
                if(ok) { t.hijos.forEach(visita); return }
            }
            if(t.mesh) { ahora.add(t.mesh); const cast = t.l < 2 && d < 90; if(t.mesh.castShadow !== cast) t.mesh.castShadow = cast }
        }
        for(const t of this.roots) { if(t.mesh === undefined) this.haz(t); visita(t) }
        for(const m of antes) if(!ahora.has(m)) m.visible = false
        // y lo que tapa un monte, tampoco
        const H = this.horizonte; for(const m of ahora) { const q = m.userData.cuadro; m.visible = !H || m.userData.hv === H.version ? m.userData.ve ?? true : (m.userData.hv = H.version, m.userData.ve = H.ve(q.x, q.z, q.s * 0.7072, m.userData.top)) }
        // lo que lleva un rato sin mirarse, fuera
        if(this.reloj % 120 === 0) { const poda = (t) => { if(!t.hijos) return; if(this.reloj - Math.max(...t.hijos.map(q => q.uso)) > 1200) { t.hijos.forEach(q => this.tira(q)); t.hijos = null } else t.hijos.forEach(poda) }; this.roots.forEach(poda) }
    }
}
