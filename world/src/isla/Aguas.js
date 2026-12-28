import * as THREE from 'three/webgpu'
import { MAPA, GRID, sample, nivel } from '../world/wild.js'

// Ríos y lagos de agua dulce: cintas que bajan con su cauce y láminas a la altura de cada lago. El horneado ya ha excavado el lecho.
export class Aguas
{
    constructor({ scene, material })
    {
        this.meshes = []; const pon = (pos, deep, ix) => { if(!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.renderOrder = 2; scene.add(m); this.meshes.push(m) }
        // cintas de ocho puntos de ancho, un poco más que el cauce: la orilla la corta el propio terreno
        const U = [-1.25, -0.95, -0.6, -0.2, 0.2, 0.6, 0.95, 1.25]
        for(const P of MAPA.rios) for(let from = 0; from < P.length - 1; from += 60)
        {
            const list = P.slice(from, from + 61), pos = [], deep = [], ix = []
            list.forEach((p, n) => { const a = P[Math.max(0, from + n - 1)], b = P[Math.min(P.length - 1, from + n + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = -(b[1] - a[1]) / l, sz = (b[0] - a[0]) / l; for(const u of U) { const r = (p[3] + 0.6) * u, x = p[0] + sx * r, z = p[1] + sz * r; pos.push(x, p[2], z); deep.push(p[2] - sample(x, z)) } })
            for(let n = 0; n < list.length - 1; n++) for(let u = 0; u < U.length - 1; u++) { const a = n * U.length + u, b = a + 1, c = a + U.length, d = c + 1; if(Math.max(deep[a], deep[b], deep[c], deep[d]) < -0.35) continue; ix.push(a, b, c, b, d, c) }
            pon(pos, deep, ix)
        }
        for(const q of MAPA.lagos)
        {
            const R = q.r * 0.8 + 40, S = q.r > 500 ? 14 : 8, n = Math.ceil(R * 2 / S), pos = [], deep = [], ix = []
            for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) { const x = q.x - R + i * S, z = q.z - R + j * S, l = nivel(x, z); pos.push(x, q.nivel, z); deep.push(l !== null && Math.abs(l - q.nivel) < 0.6 ? q.nivel - sample(x, z) : -1) }
            for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if(Math.max(deep[a], deep[b], deep[c], deep[d]) < 0) continue; ix.push(a, c, b, b, c, d) }
            pon(pos, deep, ix)
        }
    }
}
