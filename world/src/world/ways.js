import { GRID, TRAILS, trail } from './wild.js'

// Por dónde va el centro de la senda más próxima, para dibujarla con su ancho exacto aunque el relieve tenga un punto cada 2 m.
// En cada punto de la rejilla se guarda el vector hasta la senda (dx, dz), su distancia y el semiancho: interpolado, el vector
// da la distancia de verdad en cada píxel (se anula justo en el centro). La distancia suelta evita que entre dos sendas
// vecinas, donde los vectores se cancelan, aparezca una tercera que no existe.
export const REACH = 8
export const pathMask = (d, r) => { const t = Math.min(1, Math.max(0, (d - r * 0.55) / (r * 0.45 + 1.25))); return 1 - t * t * (3 - 2 * t) } // la misma curva del horneado
let field = null
export function ways()
{
    if(field) return field
    const { x0, z0, cell, w, h } = GRID, N = w * h, way = new Float32Array(N * 4); for(let k = 0; k < N; k++) { way[k * 4] = REACH; way[k * 4 + 2] = REACH; way[k * 4 + 3] = 1 }
    for(const { points: P, r } of TRAILS) for(let s = 0; s < P.length - 1; s++)
    {
        const [ax, az] = P[s], [bx, bz] = P[s + 1], ux = bx - ax, uz = bz - az, l2 = ux * ux + uz * uz || 1
        const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - REACH - x0) / cell)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, bx) + REACH - x0) / cell)), j0 = Math.max(0, Math.ceil((Math.min(az, bz) - REACH - z0) / cell)), j1 = Math.min(h - 1, Math.floor((Math.max(az, bz) + REACH - z0) / cell))
        for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++)
        {
            const x = x0 + i * cell, z = z0 + j * cell, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / l2)), dx = ax + ux * t - x, dz = az + uz * t - z, d = Math.hypot(dx, dz), k = (j * w + i) * 4
            if(d < way[k + 2]) { way[k] = dx; way[k + 1] = dz; way[k + 2] = d; way[k + 3] = r }
        }
    }
    // lo pisado que no es senda: plazas, rellanos y claros
    const rest = new Float32Array(N); for(let k = 0; k < N; k++) if(trail[k] > 0.02 && trail[k] - pathMask(way[k * 4 + 2], way[k * 4 + 3]) > 0.1) rest[k] = trail[k]
    return field = { way, rest }
}
