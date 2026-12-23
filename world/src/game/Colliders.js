// Colisiones 2D sobre el plano XZ: círculos (árboles, rocas) y cajas giradas (edificios).
export class Colliders
{
    constructor()
    {
        this.circles = []
        this.boxes = []
    }

    // Empuja `pos` (con un radio) fuera de cualquier obstáculo. Devuelve true si tocó algo.
    resolve(pos, radius)
    {
        let hit = false

        for(const c of this.circles)
        {
            const dx = pos.x - c.x, dz = pos.z - c.z
            const min = c.r + radius
            const d2 = dx * dx + dz * dz
            if(d2 < min * min)
            {
                const d = Math.sqrt(d2) || 0.0001
                pos.x = c.x + dx / d * min
                pos.z = c.z + dz / d * min
                hit = true
            }
        }

        for(const b of this.boxes)
        {
            if(b.off) continue
            const cos = Math.cos(b.rot), sin = Math.sin(b.rot)
            const dx = pos.x - b.x, dz = pos.z - b.z
            // al espacio local de la caja
            let lx = dx * cos - dz * sin
            let lz = dx * sin + dz * cos
            const cx = Math.max(-b.hw, Math.min(b.hw, lx))
            const cz = Math.max(-b.hd, Math.min(b.hd, lz))
            let nx = lx - cx, nz = lz - cz
            const d2 = nx * nx + nz * nz
            if(d2 < radius * radius)
            {
                if(d2 > 1e-8)
                {
                    const d = Math.sqrt(d2)
                    lx = cx + nx / d * radius
                    lz = cz + nz / d * radius
                }
                else
                {
                    // centro dentro de la caja: salir por la cara más cercana
                    const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz)
                    if(px < pz) lx = Math.sign(lx || 1) * (b.hw + radius)
                    else lz = Math.sign(lz || 1) * (b.hd + radius)
                }
                pos.x = b.x + lx * cos + lz * sin
                pos.z = b.z - lx * sin + lz * cos
                hit = true
            }
        }
        return hit
    }
}
