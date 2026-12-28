import * as THREE from 'three/webgpu'
import { int, ivec2, select, smoothstep, texture, textureLoad, vec2, max, min, length, fract, floor, clamp } from 'three/tsl'
import { uniform, refreshAll } from '../engine/Still.js'
import { GRID, FINO, alto } from '../world/wild.js'
import { borderNode } from '../world/meadow.js'
import { hierba, seco, senda } from './Relieve.js'

// Lo que la hierba necesita saber del suelo, en una ventana de 768 m que sigue al jugador. Se rellena por filas, sin tirones, y se
// cambia de golpe cuando está entera.
const M = 384, { x0, z0 } = GRID, { cell, w, h } = FINO, REACH = 8
export class Pradera
{
    constructor()
    {
        const tex = (data, format, type, filter) => { const t = new THREE.DataTexture(data, M, M, format, type); t.minFilter = t.magFilter = filter; t.needsUpdate = true; return t }
        this.alto = new Float32Array(M * M); this.lado = new Uint8Array(M * M * 4); this.calle = new Uint16Array(M * M * 4)
        this.map = tex(this.alto, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); this.side = tex(this.lado, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); this.way = tex(this.calle, THREE.RGBAFormat, THREE.HalfFloatType, THREE.LinearFilter)
        this.origin = uniform(new THREE.Vector2(1e6, 1e6)); this.nuevo = [this.alto.slice(), this.lado.slice(), this.calle.slice()]; this.obra = null; this.centro = null
    }
    fila(j)
    {
        const { i0, j0 } = this.obra, [A, L, C] = this.nuevo, half = THREE.DataUtils.toHalfFloat
        for(let i = 0; i < M; i++)
        {
            const a = Math.min(w - 1, Math.max(0, i0 + i)), b = Math.min(h - 1, Math.max(0, j0 + j)), x = x0 + a * cell, z = z0 + b * cell, k = j * M + i, s = senda(x, z); A[k] = alto(a, b)
            L[k * 4] = hierba(a, b) * 255; L[k * 4 + 1] = Math.min(1, Math.max(0, (s[2] - 1.1) / REACH)) * 255; L[k * 4 + 2] = seco(x, z) * 255; C[k * 4] = half(s[0]); C[k * 4 + 1] = half(s[1]); C[k * 4 + 2] = half(s[2]); C[k * 4 + 3] = half(1.5)
        }
    }
    update(p)
    {
        if(!this.obra && (!this.centro || Math.hypot(p.x - this.centro.x, p.z - this.centro.z) > 150)) { const i0 = Math.round((p.x - x0) / cell) - M / 2, j0 = Math.round((p.z - z0) / cell) - M / 2; this.obra = { i0, j0, j: 0, x: p.x, z: p.z } }
        if(!this.obra) return; const todo = !this.centro || Math.hypot(p.x - this.centro.x, p.z - this.centro.z) > 330, n = todo ? M : 8
        for(let q = 0; q < n && this.obra.j < M; q++) this.fila(this.obra.j++)
        if(this.obra.j >= M) { this.alto.set(this.nuevo[0]); this.lado.set(this.nuevo[1]); this.calle.set(this.nuevo[2]); this.map.needsUpdate = this.side.needsUpdate = this.way.needsUpdate = true; this.origin.value.set(x0 + this.obra.i0 * cell, z0 + this.obra.j0 * cell); this.centro = { x: this.obra.x, z: this.obra.z }; this.obra = null; refreshAll() } // lo quieto no mira si sus texturas cambian (Still.js): se le avisa
    }
    node()
    {
        return (p) =>
        {
            const g = p.sub(this.origin).div(cell), u = clamp(g, vec2(0), vec2(M - 1.001)).toVar(), c = floor(u), f = fract(u).toVar(), i = int(c.x).toVar(), j = int(c.y).toVar(), load = (a, b) => textureLoad(this.map, ivec2(i.add(a), j.add(b)))
            const q = load(0, 0).toVar(), r = load(1, 0).toVar(), s = load(0, 1).toVar(), t = load(1, 1).toVar()
            const y = select(f.x.add(f.y).lessThan(1), q.x.add(r.x.sub(q.x).mul(f.x)).add(s.x.sub(q.x).mul(f.y)), t.x.add(s.x.sub(t.x).mul(f.x.oneMinus())).add(r.x.sub(t.x).mul(f.y.oneMinus())))
            const at = u.add(0.5).div(M), soft = texture(this.side, at).level(0).toVar(), o = texture(this.way, at).level(0).toVar(), gap = max(length(o.xy), o.z.sub(cell * 0.72)).sub(o.w).toVar()
            return { y, cover: soft.x.mul(smoothstep(0, 1, gap)), wear: min(soft.y.mul(REACH), max(gap.sub(0.55), 0)), dry: soft.z, wild: smoothstep(-13.5, -12, borderNode(p)) }
        }
    }
}
