// Obstáculos sobre el plano XZ con altura: círculos {x, z, r}, cajas giradas {x, z, hw, hd, rot} y rocas (mapa de alturas).
//  top    cota de la cara de arriba; sin ella el obstáculo no se puede saltar, pisar ni escalar
//  base   cota de la cara de abajo (por debajo se pasa)
//  h      hasta qué cota tapa la cámara
//  lid    cota a partir de la cual deja de estorbar aunque no se pueda pisar (muebles vistos desde el piso de arriba)
//  ghost  solo para los animales: el jugador pisa la roca de verdad
//  off    desactivado (una puerta abierta) · moving  se mueve cada fotograma · soft  matorral: frena pero no para
const CELL = 8, STEP = 0.42
const EMPTY = []

export class Colliders
{
    constructor()
    {
        this.circles = []
        this.boxes = []
        this.rocks = []
        this.seats = []      // asientos fijos: { x, y (cota del asiento), z, rot (hacia dónde se mira) }
        this.count = -1
    }

    // roca tal como se ve: su relieve se calcula la primera vez que alguien se acerca
    addRock(geometry, matrix) { this.rocks.push(this.rockOf(geometry, matrix)) }
    rockOf(geometry, matrix)
    {
        const p = geometry.attributes.position, e = matrix.elements
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = -Infinity
        for(let i = 0; i < p.count; i += p.count > 900 ? 3 : 1)
        {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wx = e[0] * x + e[4] * y + e[8] * z + e[12], wy = e[1] * x + e[5] * y + e[9] * z + e[13], wz = e[2] * x + e[6] * y + e[10] * z + e[14]
            if(wx < x0) x0 = wx; if(wx > x1) x1 = wx; if(wz < z0) z0 = wz; if(wz > z1) z1 = wz; if(wy > top) top = wy
        }
        return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, z1 - z0) / 2, x0, x1, z0, z1, top, geometry, matrix: matrix.clone(), relief: true }
    }

    // mapa de alturas de una roca: la cota más alta de sus triángulos en una rejilla
    sculpt(rock)
    {
        const N = Math.min(40, Math.max(12, Math.ceil(Math.max(rock.x1 - rock.x0, rock.z1 - rock.z0) / 0.12)))
        const map = new Float32Array((N + 1) * (N + 1)).fill(-9), p = rock.geometry.attributes.position, ix = rock.geometry.index?.array, e = rock.matrix.elements
        const n = ix ? ix.length : p.count, sx = N / (rock.x1 - rock.x0 || 1), sz = N / (rock.z1 - rock.z0 || 1), v = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]
        for(let t = 0; t < n; t += 3)
        {
            for(let k = 0; k < 3; k++)
            {
                const i = ix ? ix[t + k] : t + k, x = p.getX(i), y = p.getY(i), z = p.getZ(i)
                v[k][0] = (e[0] * x + e[4] * y + e[8] * z + e[12] - rock.x0) * sx; v[k][1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[k][2] = (e[2] * x + e[6] * y + e[10] * z + e[14] - rock.z0) * sz
            }
            const [a, b, c] = v, area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
            if(Math.abs(area) < 1e-9) continue
            const i0 = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))), i1 = Math.min(N, Math.floor(Math.max(a[0], b[0], c[0]))), j0 = Math.max(0, Math.ceil(Math.min(a[2], b[2], c[2]))), j1 = Math.min(N, Math.floor(Math.max(a[2], b[2], c[2])))
            for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++)
            {
                const w1 = ((i - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (j - a[2])) / area, w2 = ((b[0] - a[0]) * (j - a[2]) - (i - a[0]) * (b[2] - a[2])) / area
                if(w1 < -1e-4 || w2 < -1e-4 || w1 + w2 > 1.0001) continue
                const y = a[1] + (b[1] - a[1]) * w1 + (c[1] - a[1]) * w2, k = j * (N + 1) + i
                if(y > map[k]) map[k] = y
            }
        }
        rock.N = N; rock.map = map; rock.geometry = null
    }

    rockHeight(rock, x, z)
    {
        if(x < rock.x0 || x > rock.x1 || z < rock.z0 || z > rock.z1) return -9
        if(!rock.map) this.sculpt(rock)
        const { N, map } = rock, u = (x - rock.x0) / (rock.x1 - rock.x0) * N, w = (z - rock.z0) / (rock.z1 - rock.z0) * N, i = Math.min(N - 1, u | 0), j = Math.min(N - 1, w | 0), a = u - i, b = w - j, k = j * (N + 1) + i
        return (map[k] * (1 - a) + map[k + 1] * a) * (1 - b) + (map[k + N + 1] * (1 - a) + map[k + N + 2] * a) * b
    }

    // rejilla para no recorrer todos los obstáculos del mapa en cada consulta. Son decenas de miles: lo que se añade (los muebles de una casa,
    // un campamento) entra suelto, y lo que se quita, con remove(). Rehacerla entera era un parón de una décima de segundo
    index()
    {
        const { circles: a, boxes: b, rocks: c } = this, count = a.length + b.length * 7 + c.length * 31; if(count === this.count) return
        const n = this.done, same = this.count >= 0 && n && a.length >= n[0] && b.length >= n[1] && c.length >= n[2]; this.count = count; if(!same) { this.grid = new Map(); this.moving = [] }
        const from = same ? n : [0, 0, 0]; [a, b, c].forEach((l, q) => { for(let i = from[q]; i < l.length; i++) this.put(l[i]) }); this.done = [a.length, b.length, c.length]
    }
    cells(o, fn) { const e = (o.hw === undefined ? o.r : Math.hypot(o.hw, o.hd)) + 1; for(let i = Math.floor((o.x - e) / CELL); i <= Math.floor((o.x + e) / CELL); i++) for(let j = Math.floor((o.z - e) / CELL); j <= Math.floor((o.z + e) / CELL); j++) fn(i * 4096 + j) }
    put(o) { if(o.moving) this.moving.push(o); else this.cells(o, k => { const l = this.grid.get(k); if(l) l.push(o); else this.grid.set(k, [o]) }) }
    remove(list)
    {
        if(!list.length) return; this.index(); const old = new Set(list), keep = (l) => l.filter(o => !old.has(o)); for(const o of old) if(o.x !== undefined && (o.r !== undefined || o.hw !== undefined)) this.cells(o, k => { const l = this.grid.get(k); if(l) this.grid.set(k, keep(l)) })
        this.moving = keep(this.moving); this.circles = keep(this.circles); this.boxes = keep(this.boxes); this.seats = keep(this.seats); this.done = [this.circles.length, this.boxes.length, this.rocks.length]; this.count = this.done[0] + this.done[1] * 7 + this.done[2] * 31
    }
    // `living`: lo que brota alrededor del jugador en las tierras nuevas (Bosque.js), en las mismas celdas
    near(x, z) { this.index(); const k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL), a = this.grid.get(k), b = this.living?.get(k); return a ? b ? a.concat(b) : a : b ?? EMPTY }

    // Empuja `pos` (con un radio) fuera de cualquier obstáculo. Devuelve true si tocó algo.
    // `feet`: cota de los pies; lo que queda por debajo (o es un peldaño) no estorba.
    resolve(pos, radius, feet = null, step = STEP)
    {
        let hit = false
        const visit = (o) =>
        {
            if(o.off || o.soft || o.relief || (o.ghost && feet !== null)) return
            if(feet !== null && ((o.top ?? o.lid ?? Infinity) <= feet + step || (o.base ?? -Infinity) > feet + (o.head ?? 1.75))) return
            if(o.hw === undefined)
            {
                const dx = pos.x - o.x, dz = pos.z - o.z, min = o.r + radius, d2 = dx * dx + dz * dz
                if(d2 < min * min)
                {
                    const d = Math.sqrt(d2) || 0.0001
                    pos.x = o.x + dx / d * min; pos.z = o.z + dz / d * min; hit = true
                }
                return
            }
            if(pushOut(o, pos, radius)) hit = true
        }
        for(const o of this.near(pos.x, pos.z)) visit(o)
        for(const o of this.moving) visit(o)
        return hit
    }

    // cota sobre la que se puede estar de pie en ese punto, entre los obstáculos cuya cara de arriba no pasa de `limit`
    support(x, z, limit, margin = 0.13)
    {
        let best = -Infinity
        const visit = (o) =>
        {
            if(o.off || o.soft || o.ghost) return
            if(o.relief) { const y = this.rockHeight(o, x, z); if(y > best && y <= limit) best = y; return }
            if(o.top === undefined || o.top > limit || o.top <= best) return
            if(inside(o, x, z, margin)) best = o.top
        }
        for(const o of this.near(x, z)) visit(o)
        for(const o of this.moving) visit(o)
        return best
    }

    // lo más alto que hay en ese punto (Infinity si no se puede subir encima)
    column(x, z, margin = 0.02, feet = -Infinity)
    {
        let best = -Infinity
        const visit = (o) =>
        {
            if(o.off || o.soft || o.ghost) return
            if(o.relief) { best = Math.max(best, this.rockHeight(o, x, z)); return }
            if(o.base > feet + (o.head ?? 1.75) || o.lid <= feet) return // el piso de arriba, o los muebles de abajo
            const top = o.top ?? Infinity
            if(top > best && inside(o, x, z, margin)) best = top
        }
        for(const o of this.near(x, z)) visit(o)
        for(const o of this.moving) visit(o)
        return best
    }

    // matorral en ese punto
    brush(x, z) { for(const o of this.near(x, z)) if(o.soft && inside(o, x, z, 0)) return true; return false }
}

export function inside(o, x, z, margin)
{
    const dx = x - o.x, dz = z - o.z
    if(o.hw === undefined) return dx * dx + dz * dz < (o.r + margin) * (o.r + margin)
    const c = Math.cos(o.rot), s = Math.sin(o.rot)
    return Math.abs(dx * c - dz * s) < o.hw + margin && Math.abs(dx * s + dz * c) < o.hd + margin
}

// saca un punto con radio de una caja girada
export function pushOut(b, pos, radius)
{
    const cos = Math.cos(b.rot), sin = Math.sin(b.rot), dx = pos.x - b.x, dz = pos.z - b.z
    let lx = dx * cos - dz * sin, lz = dx * sin + dz * cos
    const cx = Math.max(-b.hw, Math.min(b.hw, lx)), cz = Math.max(-b.hd, Math.min(b.hd, lz)), nx = lx - cx, nz = lz - cz, d2 = nx * nx + nz * nz
    if(d2 >= radius * radius) return false
    if(d2 > 1e-8) { const d = Math.sqrt(d2); lx = cx + nx / d * radius; lz = cz + nz / d * radius }
    else
    {
        // centro dentro de la caja: salir por la cara más cercana
        const px = b.hw - Math.abs(lx), pz = b.hd - Math.abs(lz)
        if(px < pz) lx = Math.sign(lx || 1) * (b.hw + radius); else lz = Math.sign(lz || 1) * (b.hd + radius)
    }
    pos.x = b.x + lx * cos + lz * sin; pos.z = b.z - lx * sin + lz * cos
    return true
}
