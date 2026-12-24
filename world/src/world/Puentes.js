import { BRIDGES } from './island.js'
import { sample } from './wild.js'
import { Mason, stuff } from './mason.js'

// Los puentes de las tierras nuevas: tablero de tablones algo arqueado sobre pilotes hincados en el cauce, con estribos de piedra
// en las orillas y barandilla. Los dos más largos llevan en el centro un vano sin pilotes colgado de una cercha.
// En los ejes del puente: u, a lo largo (0..L); v, a lo ancho.
export class Puentes
{
    constructor({ scene, colliders })
    {
        this.list = BRIDGES.map(b =>
        {
            const [ax, az] = b.a, [bx, bz] = b.b, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L
            return { ...b, L, dx, dz, ax, az, ya: sample(ax, az) + 0.07, yb: sample(bx, bz) + 0.07, half: b.w / 2, x: (ax + bx) / 2, z: (az + bz) / 2 }
        })
        this.list.forEach((b, i) => this.raise(scene, colliders, b, i))
    }

    height(b, u) { const t = Math.min(1, Math.max(0, u / b.L)); return b.ya + (b.yb - b.ya) * t + b.rise * 4 * t * (1 - t) }
    // el tablero en un punto, si se viene de encima (por debajo se pasa nadando)
    floorAt(x, z, y = 99)
    {
        for(const b of this.list)
        {
            const px = x - b.ax, pz = z - b.az, u = px * b.dx + pz * b.dz; if(u < -0.4 || u > b.L + 0.4) continue
            if(Math.abs(px * b.dz - pz * b.dx) > b.half + 0.1) continue
            const h = this.height(b, u); if(y > h - 0.95) return h
        }
        return null
    }

    raise(scene, colliders, b, seed)
    {
        const k = new Mason(700 + seed), plank = stuff('drift'), beam = stuff('beam'), pole = stuff('log_side'), stone = stuff('stone'), H = u => this.height(b, u), W = b.half
        // de los ejes del puente al mundo
        const at = (u, v, y) => [b.ax + b.dx * u + b.dz * v, y, b.az + b.dz * u - b.dx * v], yaw = Math.atan2(b.dx, b.dz), bed = (u, v) => { const p = at(u, v, 0); return sample(p[0], p[2]) }
        const free = b.truss ? 7.2 : 0, mid = b.L / 2
        // tablones atravesados, ninguno igual
        for(let u = 0.1; u < b.L; u += 0.29) { const p = at(u, k.R(-0.05, 0.05), H(u) - 0.035), tilt = Math.atan2(H(u + 0.2) - H(u - 0.2), 0.4); k.box(plank, W * 2 + k.R(0.12, 0.34), 0.07, 0.262, ...p, { ry: yaw + k.R(-0.012, 0.012), rx: -tilt, shade: k.R(0.72, 1.12), bevel: 0.01 }) }
        // largueros, pilotes con su cepo y aspas
        const bents = []; for(let u = 3.4; u < b.L - 3; u += 4.4) if(Math.abs(u - mid) > free) bents.push(u)
        const spans = [0, ...bents, b.L]; for(let i = 1; i < spans.length; i++) for(const v of [-W + 0.35, 0, W - 0.35]) { const n = Math.max(1, Math.ceil((spans[i] - spans[i - 1]) / 4.5)); for(let q = 0; q < n; q++) { const u0 = spans[i - 1] + (spans[i] - spans[i - 1]) * q / n, u1 = spans[i - 1] + (spans[i] - spans[i - 1]) * (q + 1) / n; k.log(beam, at(u0 - 0.15, v, H(u0) - 0.21), at(u1 + 0.15, v, H(u1) - 0.21), 0.125, { sides: 8, taper: 1 }) } }
        for(const u of bents)
        {
            const y = H(u) - 0.42, wide = W - 0.15, foot = [-1, 1].map(s => bed(u, s * (wide + 0.35))); k.log(beam, at(u, -W - 0.25, y), at(u, W + 0.25, y), 0.15, { sides: 9, taper: 1 })
            ;[-1, 1].forEach((s, i) => { const low = Math.min(foot[i], y - 0.4) - 0.9; k.log(pole, at(u, s * (wide + 0.35), low), at(u, s * wide, y + 0.05), 0.155, { sides: 11 }); const p = at(u, s * (wide + 0.15), 0); colliders.circles.push({ x: p[0], z: p[2], r: 0.2, top: y }) })
            const low = Math.min(...foot); if(y - low > 1.5) for(const s of [-1, 1]) k.log(pole, at(u + 0.13 * s, -s * (wide + 0.24), low + 0.35), at(u + 0.13 * s, s * wide, y - 0.12), 0.065, { sides: 7 })
        }
        // estribos: sillares a los lados del arranque
        for(const [u, e] of [[0.2, 1], [b.L - 0.2, -1]]) for(const s of [-1, 1]) for(let r = 0; r < 4; r++) for(let q = 0; q < 3; q++) { const U = u + e * (q * 0.62 + (r % 2) * 0.24), v = s * (W + 0.3), g = bed(U, v), y = H(u) - 0.24 - r * 0.32; if(y < g - 0.5) continue; const p = at(U, v, y); k.stone(stone, 0.5, 0.31, 0.6, ...p, { ry: yaw + k.R(-0.05, 0.05), shade: k.R(0.8, 1.1) }) }
        // barandilla
        const posts = Math.round(b.L / 2.3); for(const s of [-1, 1])
        {
            let last = null; for(let i = 0; i <= posts; i++)
            {
                const u = 0.25 + (b.L - 0.5) * i / posts, y = H(u), v = s * (W + 0.02); k.log(pole, at(u, v, y - 0.34), at(u, v + s * k.R(-0.02, 0.03), y + 1.04), 0.062, { sides: 8 })
                if(last !== null) { const y0 = H(last); for(const [h, r] of [[0.98, 0.052], [0.54, 0.04]]) k.log(pole, at(last - 0.12, v, y0 + h + k.R(-0.015, 0.015)), at(u + 0.12, v, y + h + k.R(-0.015, 0.015)), r, { sides: 7 }); const c = at((u + last) / 2, v, 0); colliders.boxes.push({ x: c[0], z: c[2], hw: 0.07, hd: (u - last) / 2 + 0.06, rot: yaw, base: Math.min(y, y0) - 0.1, top: Math.max(y, y0) + 1.0 }) }
                last = u
            }
        }
        // cercha del vano central: pendolón, tornapuntas y tirante, a cada lado
        if(free) for(const s of [-1, 1])
        {
            const v = s * (W + 0.24), a = mid - free + 0.35, c = mid + free - 0.35, top = H(mid) + 2.75; k.log(beam, at(a, v, H(a) - 0.3), at(mid, v, top), 0.125, { sides: 9, taper: 1 }); k.log(beam, at(c, v, H(c) - 0.3), at(mid, v, top), 0.125, { sides: 9, taper: 1 }); k.log(beam, at(mid, v, H(mid) - 0.5), at(mid, v, top + 0.22), 0.13, { sides: 9, taper: 1 })
            k.log(beam, at(a, v, H(a) - 0.3), at(mid, v, H(mid) - 0.34), 0.11, { sides: 8, taper: 1 }); k.log(beam, at(c, v, H(c) - 0.3), at(mid, v, H(mid) - 0.34), 0.11, { sides: 8, taper: 1 }); for(const e of [-1, 1]) { const u = mid + e * free * 0.48, h = H(mid) + 2.75 * 0.5; k.log(beam, at(u, v, H(u) - 0.35), at(u, v, h), 0.08, { sides: 8, taper: 1 }); k.log(beam, at(u, v, h), at(mid, v, H(mid) + 0.1), 0.07, { sides: 7, taper: 1 }) }
            for(const [u, h] of [[mid, top - 0.05], [a, H(a) - 0.2], [c, H(c) - 0.2]]) k.box(stuff('iron'), 0.05, 0.3, 0.34, ...at(u, v + s * 0.13, h), { ry: yaw, bevel: 0.006 })
        }
        k.build(scene, { distance: 420, items: [{ x: b.x, z: b.z }], whole: true })
    }
}
