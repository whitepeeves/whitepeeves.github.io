import * as THREE from 'three/webgpu'
import { placeLamps } from './Farolas.js'
import { Mason, stuff } from './mason.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { PUERTO, ERMITA } from './houses.js'
import { CORE, fresh, OLD_TRAILS as TRAILS, PADS, PONDS, pad, near, trail, sample, slope, shore, clear, aridity, coldness, autumn, golden, ashes } from './wild.js'
import { leafFall } from './Horizon.js'
import { TUNNELS } from '../config.js'
import { border, beyond, rim } from './bounds.js'
import { fromLibrary } from './materials.js'
import { arrowBoard, trailMaterial } from './madera.js'
import SENDAS from './sendas.json'
import { cells, cull } from './Chunks.js'
import { thinCanopy, shell } from './lod.js'
import { lanternGlass } from './ventanas.js'

// Lo que hay por las sendas de la cordillera: bosque de verdad, matorral, peñas, hitos, postes de dirección,
// pasamanos, escalones de tronco, el refugio del puerto, el mirador, la acampada del ibón y la ermita del cerro.
export class Highlands
{
    constructor({ scene, colliders, assets, vegetation, vapour, interiors, solo = false })
    {
        this.solo = solo
        Object.assign(this, { scene, colliders, assets, vegetation, vapour, interiors })
        this.rand = mulberry32(3104); this.R = (a, b) => a + this.rand() * (b - a)
        if(solo) { this.shrubs(); return } // solo la forma de la mata
        this.lamps = []; this.glow = lanternGlass(new THREE.MeshStandardNodeMaterial({ color: '#ffe2a8', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.6, name: 'window_glow' }))
        this.forest(); this.shrubs(); this.rocks(); this.trailside(); this.refuge(); this.lookout(); this.camp(); this.chapel(); this.signs()
    }

    // un punto al azar a menos de `far` metros de una senda
    beside(far) { const t = this.ways ??= TRAILS.flatMap(t => t.points.filter((_, i) => i % 4 === 0)), p = t[Math.floor(this.rand() * t.length)], a = this.R(0, 6.283), d = far * Math.sqrt(this.rand()); return [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d] }

    // ── Árboles de verdad junto a las sendas: pinar en las laderas, frondosas abajo, el bosque de otoño, los olivos
    // y los pinos del norte; en los llanos, bosquetes y árboles solos con mucho sitio alrededor
    forest()
    {
        const { rand, R } = this, groves = valueNoise(37), out = [], grid = new Map()
        const free = (x, z, d) => { const i = Math.floor(x / 5), j = Math.floor(z / 5), m = Math.ceil(d / 5); for(let a = -m; a <= m; a++) for(let b = -m; b <= m; b++) for(const o of grid.get(i + a + ',' + (j + b)) ?? []) if(Math.hypot(o.x - x, o.z - z) < d) return false; return true }
        const add = (x, z, kind, extra = {}) => { const it = { x, z, y: sample(x, z) - 0.25, kind, rand: rand(), ...extra }, key = Math.floor(x / 5) + ',' + Math.floor(z / 5); if(!grid.has(key)) grid.set(key, []); grid.get(key).push(it); out.push(it) }
        const lookout = pad('mirador'), tarn = PONDS[2]
        for(let guard = 0, n = 0; n < 3300 && guard < 260000; guard++)
        {
            const [x, z] = this.beside(44), y = sample(x, z), flat = beyond(x, z) < 4 || rim(x, z) < 4; if(y < 0.6 || shore(x, z) < 18 || (flat && border(x, z) < 0)) continue
            const dry = aridity(x, z), cold = coldness(x, z), rust = autumn(x, z), gold = golden(x, z); if(dry > 0.12 || ashes(x, z) > 0.3) continue
            const wood = fbm(groves, x * 0.026, z * 0.026, 3), steep = slope(x, z, 2), hill = y > 12 || steep > 0.3; if(steep > 0.9 || y > 60 + rand() * 16 - cold * 22) continue
            if(wood < (rust > 0.5 ? 0.36 : hill ? 0.42 : 0.56) && rand() < (hill ? 0.8 : 0.97)) continue
            if(!clear(x, z, 2.2) || !free(x, z, rust > 0.5 ? 4.2 : hill ? 3.3 : 5.2)) continue
            if(TUNNELS.some(t => Math.abs(x - t.x) < 9 && (Math.abs(z - t.z0) < 12 || Math.abs(z - t.z1) < 12))) continue
            // sin tapar el refugio, el ibón ni las vistas de los miradores
            if(PADS.some(q => Math.hypot(x - q.x, z - q.z) < q.r + 7) || Math.hypot(x - tarn.x, z - tarn.z) < tarn.r + 12 || (Math.abs(x - lookout.x) < 20 && z > lookout.z - 2 && z < lookout.z + 46)) continue
            const pine = rand() < (hill ? 0.68 : 0.3) + cold * 0.5 - rust * 0.55 - gold * 0.35 || cold > 0.45, kind = pine ? 'pine' : rand() < 0.5 ? 'oak' : rand() < 0.82 ? 'birch' : 'cherry'
            add(x, z, kind, pine ? {} : rust > 0.4 ? { tint: leafFall(rand()) } : gold > 0.5 ? { tint: [1.05, 1.02, 0.8] } : {}); n++
        }
        // olivares: en hileras, copa redonda y gris plateada
        for(const [cx, cz, cols, rows, turn] of [[858, -132, 9, 7, 0.2], [842, -246, 8, 5, -0.3], [690, -214, 7, 6, 0.1], [900, -300, 7, 6, 0.35]]) for(let i = 0; i < cols; i++) for(let j = 0; j < rows; j++) { const u = (i - (cols - 1) / 2) * 7.5, v = (j - (rows - 1) / 2) * 7.5, x = cx + u * Math.cos(turn) + v * Math.sin(turn) + R(-0.4, 0.4), z = cz - u * Math.sin(turn) + v * Math.cos(turn) + R(-0.4, 0.4); if(clear(x, z, 2) && slope(x, z, 2) < 0.6 && free(x, z, 4)) add(x, z, 'oak', { tint: [1.12, 1.12, 1.35], small: true }) }
        this.trees = out; this.vegetation.plant(out.filter(o => !o.small), { scale: [0.7, 1.4], limit: 520 }); this.vegetation.plant(out.filter(o => o.small), { scale: [0.42, 0.58], limit: 420 })
    }

    // matas y arbustos
    shrubs()
    {
        const { rand } = this, list = [], src = this.assets.trees.oak.canopy, geometry = src.geometry.clone(); geometry.computeBoundingBox(); const b = geometry.boundingBox
        geometry.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); geometry.scale(0.24, 0.2, 0.24); geometry.translate(0, -0.14, 0); geometry.userData = { far: thinCanopy(geometry) }
        for(let guard = 0; !this.solo && list.length < 1500 && guard < 50000; guard++)
        {
            const [x, z] = this.beside(28), y = sample(x, z); if(y < 0.4 || y > 78 || aridity(x, z) > 0.3 || ashes(x, z) > 0.4 || !clear(x, z, 1.2) || slope(x, z) > 0.95 || rand() < coldness(x, z) * 0.75) continue
            list.push({ x, z, y, rand: rand(), tint: autumn(x, z) > 0.5 && rand() < 0.7 ? leafFall(rand()) : null })
        }
        const material = this.vegetation.treeMaterials.oak[1], c = new THREE.Color(); this.bush = { geometry, material }
        for(const cell of cells(list, 48)) { const mesh = this.vegetation.makeInstanced(shell(geometry), material, cell, { scale: [0.55, 1.35] }); cell.forEach((it, i) => mesh.setColorAt(i, c.setRGB(...(it.tint ?? [1, 1, 1])))); mesh.castShadow = mesh.receiveShadow = true; cull(cell, [mesh], 70) }
    }

    // peñas y canchales
    rocks()
    {
        const { rand, R } = this, list = [], kinds = this.assets.rocks.length
        for(let guard = 0; list.length < 1700 && guard < 90000; guard++)
        {
            const [x, z] = this.beside(34), y = sample(x, z), black = ashes(x, z) > 0.5; if(y < 0.3 || aridity(x, z) > 0.5 || !clear(x, z, 0.4)) continue
            const s = slope(x, z); if(rand() > 0.07 + s * 0.5 + (y > 50 ? 0.3 : 0) + (black ? 0.3 : 0) || s > 1.5) continue
            const big = rand() < 0.16 && clear(x, z, 3), r = big ? R(1, 2.3) : R(0.16, 0.85), kind = () => black ? [1, 3, 6][Math.floor(rand() * 3)] : Math.floor(rand() * kinds); list.push({ x, z, y: y - r * 0.34, s: r, kind: kind(), rot: R(0, 6.28), rand: rand(), tall: R(0.75, 1.25) })
            // un pedregal alrededor de las grandes
            if(big) for(let k = 0; k < 5; k++) { const a = R(0, 6.28), d = r + R(0.1, 1.3), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, q = R(0.12, 0.42); if(clear(X, Z, 0.2)) list.push({ x: X, z: Z, y: sample(X, Z) - q * 0.3, s: q, kind: kind(), rot: R(0, 6.28), rand: rand() }) }
        }
        for(const it of list) if(it.s > 0.42) this.colliders.circles.push({ x: it.x, z: it.z, r: it.s * 0.75, ghost: true })
        this.assets.placeBoulders(this.scene, list, 120, this.colliders)
        // canchales: bloques caídos al pie de los cortados de toda la isla, que rompen la ladera lisa
        const scree = [], { x0, z0, cell, w, h } = CORE
        for(let guard = 0, n = 0; n < 650 && guard < 60000; guard++)
        {
            const x = x0 + R(20, (w - 20) * cell), z = z0 + R(20, (h - 20) * cell), s = slope(x, z, 3), y = sample(x, z)
            if(y < 4 || fresh(x, z) || s < 0.42 || s > 1.0 || aridity(x, z) > 0.5 || !clear(x, z, 3)) continue
            // solo donde por encima hay pared
            const gx = sample(x + 3, z) - sample(x - 3, z), gz = sample(x, z + 3) - sample(x, z - 3), l = Math.hypot(gx, gz) || 1
            if((sample(x + gx / l * 14, z + gz / l * 14) - y) / 14 < 0.75) continue
            n++; const black = ashes(x, z) > 0.5, kind = () => black ? [1, 3, 6][Math.floor(rand() * 3)] : Math.floor(rand() * kinds)
            for(let k = 0; k < 7; k++) { const a = R(0, 6.28), d = k ? R(1, 6) : 0, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, q = k ? R(0.25, 1) : R(1.4, 3); if(clear(X, Z, q)) scree.push({ x: X, z: Z, y: sample(X, Z) - q * 0.4, s: q, kind: kind(), rot: R(0, 6.28), rand: rand() }) }
        }
        for(const it of scree) if(it.s > 0.42) this.colliders.circles.push({ x: it.x, z: it.z, r: it.s * 0.75, ghost: true })
        this.assets.placeBoulders(this.scene, scree, 240, this.colliders)
    }

    // ── Al borde de la senda: escalones, pasamanos e hitos
    trailside()
    {
        const hung = [], steps = []
        const wood = stuff('drift'), stone = stuff('rock'), rope = new THREE.MeshStandardNodeMaterial({ color: '#8f7a55', roughness: 0.95, vertexColors: true })
        for(const t of TRAILS.filter(t => !/Oasis|Barranco|Charca|Dos Tierras|Vega|Lavanda|Viejo|Leñador/.test(t.name)))
        {
            const P = t.points; let mason = new Mason(P.length), from = null, posts = [], next = 24
            const high = /Subida|Águilas|Cierzo|Hielo|Ceniza/.test(t.name); let light = 12
            const flush = () => { if(from) mason.build(this.scene, { distance: 95, items: [{ x: from[0], z: from[1] }] }); mason = new Mason(P.length + next); from = null; posts = [] }
            for(let i = 2, walked = 0; i < P.length - 2; i++)
            {
                const [x, z] = P[i], [ax, az] = P[i - 1], [bx, bz] = P[i + 1], l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l, y = sample(x, z)
                walked += Math.hypot(x - ax, z - az); if(border(x, z) < -8) continue; from ??= [x, z]
                const grade = (sample(bx, bz) - sample(ax, az)) / l
                // escalones de tronco donde aprieta la cuesta
                if(Math.abs(grade) > 0.24) for(const u of [-0.5, 0.5]) { const X = x + tx * u, Z = z + tz * u, Y = sample(X, Z); steps.push({ x: X, z: Z, y: Y - 0.02 + mason.R(-0.012, 0.012), yaw: Math.atan2(-tx, -tz), w: (t.r + 0.1) * 2, r: mason.R(0.065, 0.09) / 0.078 }) }
                // pasamanos de cuerda del lado del cortado
                let drop = 0, side = 0; for(const s of [-1, 1]) { const q = y - sample(x - tz * s * 4.5, z + tx * s * 4.5); if(q > drop) { drop = q; side = s } }
                if(drop > 3.1 && t.name !== 'La Cañada')
                {
                    const X = x - tz * side * (t.r + 0.32), Z = z + tx * side * (t.r + 0.32), Y = sample(X, Z), last = posts.at(-1)
                    if(near(trail, X, Z) < 0.5 && (!last || Math.hypot(last[0] - X, last[2] - Z) > 2.6))
                    {
                        mason.log(wood, [X, Y - 0.3, Z], [X + mason.R(-0.04, 0.04), Y + 1.02, Z + mason.R(-0.04, 0.04)], 0.06, { sides: 8 }); posts.push([X, Y, Z]); this.colliders.circles.push({ x: X, z: Z, r: 0.07, top: Y + 1.02 })
                        if(last && Math.hypot(last[0] - X, last[2] - Z) < 5.5) for(const h of [0.5, 0.92]) { let a = [last[0], last[1] + h, last[2]]; for(let q = 1; q <= 5; q++) { const u = q / 5, b = [last[0] + (X - last[0]) * u, last[1] + (Y - last[1]) * u + h - Math.sin(u * Math.PI) * 0.13, last[2] + (Z - last[2]) * u]; mason.log(rope, a, b, 0.016, { sides: 5, taper: 1, rough: 0 }); a = b } }
                    }
                }
                else posts = []
                // hitos de piedras
                if(walked > next && y > 8) { next = walked + mason.R(34, 60); const s = mason.rand() < 0.5 ? -1 : 1, X = x - tz * s * (t.r + 0.8), Z = z + tx * s * (t.r + 0.8), Y = sample(X, Z); let h = -0.05; for(let q = 0; q < 7; q++) { const w = 0.6 - q * 0.075, e = mason.R(0.1, 0.17); mason.stone(stone, w * 1.25, e * 1.5, w, X + mason.R(-0.03, 0.03), Y + h + e / 2, Z + mason.R(-0.03, 0.03), { shade: 1.25 }); h += e } this.colliders.circles.push({ x: X, z: Z, r: 0.3, top: Y + h }) }
                // farolillos colgados de un palo, para no perderse de noche en las subidas
                if(high && walked > light && y > 6)
                {
                    light = walked + 26 + (i * 7 % 13); const s = side ? -side : i % 2 ? 1 : -1, X = x - tz * s * (t.r + 0.55), Z = z + tx * s * (t.r + 0.55), Y = sample(X, Z), ux = tz * s, uz = -tx * s
                    mason.log(wood, [X, Y - 0.35, Z], [X, Y + 1.92, Z], 0.055, { sides: 8 }); mason.log(wood, [X - ux * 0.08, Y + 1.8, Z - uz * 0.08], [X + ux * 0.36, Y + 1.87, Z + uz * 0.36], 0.032, { sides: 7 }); mason.log(wood, [X, Y + 1.5, Z], [X + ux * 0.24, Y + 1.83, Z + uz * 0.24], 0.024, { sides: 6 })
                    hung.push({ x: X + ux * 0.32, y: Y + 1.32, z: Z + uz * 0.32, turn: Math.atan2(ux, uz) }); this.colliders.circles.push({ x: X, z: Z, r: 0.08, top: Y + 1.95 })
                }
                if(Math.hypot(x - from[0], z - from[1]) > 30) flush()
            }
            flush()
        }
        this.lamps.push(...placeLamps(this.scene, hung, 'farolillo', { cell: 30, distance: 95 })); this.escalones(steps, wood)
    }
    // los escalones van sueltos, para poder quitarlos de donde se cava o se empiedra el camino (Caminos.js)
    escalones(steps, wood)
    {
        const mold = new THREE.Group(), k = new Mason(77), O = new THREE.Object3D(), cells = new Map(); k.log(wood, [-0.5, 0, 0], [0.5, 0, 0], 0.078, { sides: 9 }); k.build(mold, { distance: 0 }); const src = mold.children[0]; if(!src) return
        for(const s of steps) { const key = Math.floor(s.x / 40) + ',' + Math.floor(s.z / 40); (cells.get(key) ?? cells.set(key, []).get(key)).push(s) }
        for(const l of cells.values())
        {
            const mesh = new THREE.InstancedMesh(src.geometry, src.material, l.length); mesh.castShadow = mesh.receiveShadow = true
            l.forEach((s, i) => { O.position.set(s.x, s.y, s.z); O.rotation.set(0, s.yaw, 0); O.scale.set(s.w, s.r, s.r); O.updateMatrix(); mesh.setMatrixAt(i, O.matrix); Object.assign(s, { mesh, i, m: O.matrix.clone(), off: false }) }); mesh.computeBoundingSphere(); this.scene.add(mesh); cull(l, [mesh], 95)
        }
        this.steps = steps
    }

    // ── El refugio del puerto: piedra, pizarra y chimenea
    refuge()
    {
        const at = pad('refugio'), g = this.place(at.x - 0.5, at.y, at.z, 2.2), k = new Mason(9), stone = stuff('stone'), pale = stuff('flag'), slate = stuff('slate'), wood = stuff('barnwood'), beam = stuff('beam'), W = 5.2, D = 4, H = 2.35
        k.at(-W / 2, 0, D / 2, 0, () => k.wall(stone, W, H, 0.42, { y: -0.4, course: 0.2, holes: [[1.1, 2.1, 0, 2.42], [3.3, 4.1, 1.25, 2.1]] }))
        k.at(-W / 2, 0, -D / 2, 0, () => k.wall(stone, W, H, 0.42, { y: -0.4, course: 0.2 }))
        for(const s of [-1, 1]) k.at(s * W / 2, 0, D / 2, Math.PI / 2, () => k.wall(stone, D, H + 1.75, 0.42, { y: -0.4, course: 0.2, top: x => H + 0.02 + (1 - Math.abs(x - D / 2) / (D / 2)) * 1.7, holes: s > 0 ? [[1.6, 2.4, 1.6, 2.4]] : [] }))
        // dintel, jambas, puerta de tablones y ventanas con contraventana
        k.box(beam, 1.5, 0.22, 0.52, -W / 2 + 1.6, 2.12, D / 2); k.box(beam, 1.1, 0.18, 0.5, -W / 2 + 3.7, 1.78, D / 2); k.box(pale, 1.1, 0.12, 0.6, -W / 2 + 3.7, 0.83, D / 2 + 0.05)
        for(let i = 0; i < 5; i++) k.box(wood, 0.19, 1.98, 0.05, -W / 2 + 1.2 + i * 0.2, 1.0, D / 2 + 0.06, { shade: 0.85 }); for(const y of [0.4, 1.6]) k.box(wood, 0.96, 0.13, 0.04, -W / 2 + 1.6, y, D / 2 + 0.1, { shade: 0.7 }); k.put(stuff('iron'), new THREE.TorusGeometry(0.06, 0.012, 6, 14), -W / 2 + 1.98, 1.02, D / 2 + 0.12)
        for(const s of [-1, 1]) for(let i = 0; i < 3; i++) k.box(wood, 0.13, 0.86, 0.035, -W / 2 + 3.7 + s * (0.52 + i * 0.135), 1.3, D / 2 + 0.24, { shade: 0.72 })
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.84), this.glow); pane.position.set(-W / 2 + 3.7, 1.27, D / 2 + 0.02); g.add(pane); k.box(wood, 0.05, 0.86, 0.05, -W / 2 + 3.7, 1.27, D / 2 + 0.05); k.box(wood, 0.8, 0.05, 0.05, -W / 2 + 3.7, 1.3, D / 2 + 0.05)
        // tejado de lajas de pizarra, irregulares, sobre cabios
        const rise = 1.72, half = D / 2 + 0.42, len = Math.hypot(rise + 0.36, half), pitch = Math.atan2(rise + 0.36, half)
        for(const s of [-1, 1]) for(let row = 0; row * 0.27 < len; row++) for(let x = -W / 2 - 0.35 + (row % 2) * 0.17; x < W / 2 + 0.35; x += k.R(0.3, 0.46)) { const u = row * 0.27 + 0.12; k.box(slate, k.R(0.36, 0.5), 0.035, 0.46, x, H + rise - 0.1 - Math.sin(pitch) * u + 0.05, s * Math.cos(pitch) * u, { rx: s * (pitch - 0.07) + k.R(-0.02, 0.02), rz: k.R(-0.03, 0.03), shade: k.R(0.75, 1.15), bevel: 0.01 }) }
        for(let x = -W / 2 - 0.25; x < W / 2 + 0.3; x += 0.42) k.stone(slate, 0.5, 0.14, 0.42, x, H + rise + 0.02, 0, { shade: 0.9 })
        for(let x = -W / 2 - 0.2; x <= W / 2 + 0.25; x += 0.62) for(const s of [-1, 1]) k.box(beam, 0.11, 0.12, len, x, H + rise / 2 - 0.45, s * half / 2, { rx: s * pitch })
        // chimenea, banco, leñera y farol
        k.at(1.7, H + 0.2, -0.9, 0, () => { for(const [x, z, r] of [[0, 0.3, 0], [0, -0.3, 0], [0.3, 0, Math.PI / 2], [-0.3, 0, Math.PI / 2]]) k.at(x, 0, z, r, () => k.wall(stone, 0.72, 1.95, 0.16, { x: -0.36, course: 0.17 })); k.stone(slate, 1, 0.1, 1, 0, 2.2, 0) ; for(const [a, b] of [[-0.3, -0.3], [0.3, 0.3], [-0.3, 0.3], [0.3, -0.3]]) k.box(stone, 0.13, 0.22, 0.13, a, 2.06, b) })
        this.vapour.chimney(g, 1.7, H + 2.6, -0.9)
        k.at(1.1, 0, D / 2 + 0.55, 0, () => this.bench(k)); this.seat(g, 0.75, D / 2 + 0.55); this.seat(g, 1.5, D / 2 + 0.55)
        for(let y = 0; y < 5; y++) for(let i = 0; i < 9 - y % 2; i++) k.log(stuff('log_side'), [W / 2 + 0.3, 0.12 + y * 0.2, -1.5 + i * 0.23 + (y % 2) * 0.11], [W / 2 + 1.0 + k.R(-0.05, 0.05), 0.12 + y * 0.2, -1.5 + i * 0.23 + (y % 2) * 0.11], k.R(0.085, 0.115), { sides: 9, taper: 1 })
        this.lantern(k, g, -W / 2 + 0.75, 2.05, D / 2 + 0.36)
        k.build(g, { distance: 150 }); this.interiors.enter(g, this.interiors.settle(g, PUERTO, ['monte'])); this.solid(g, W / 2 + 0.65, -0.6, 0.4, 1.1, { top: at.y + 1.05 })
    }
    place(x, y, z, ry) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; this.scene.add(g); g.updateMatrixWorld(true); return g }
    world(g, x, z) { const v = new THREE.Vector3(x, 0, z).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z } }
    solid(g, x, z, hw, hd, extra = {}) { this.colliders.boxes.push({ ...this.world(g, x, z), hw, hd, rot: g.rotation.y, ...extra }) }
    seat(g, x, z, turn = 0) { this.colliders.seats.push({ ...this.world(g, x, z), y: g.position.y + 0.47, rot: g.rotation.y + turn, ahead: 0.55 }) }
    bench(k) { const w = stuff('drift'); k.box(w, 1.9, 0.075, 0.36, 0, 0.43, 0); for(const s of [-0.7, 0.7]) k.log(w, [s, -0.05, 0], [s, 0.4, 0], 0.13, { sides: 10 }) }
    lantern(k, g, x, y, z)
    {
        const iron = stuff('iron'); k.box(iron, 0.04, 0.04, 0.34, x, y + 0.24, z - 0.12); k.put(iron, new THREE.ConeGeometry(0.13, 0.1, 6), x, y + 0.17, z); k.put(iron, new THREE.CylinderGeometry(0.09, 0.09, 0.025, 6), x, y - 0.1, z); for(let i = 0; i < 6; i++) k.box(iron, 0.01, 0.22, 0.01, x + Math.cos(i * 1.047) * 0.08, y + 0.01, z + Math.sin(i * 1.047) * 0.08)
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.17, 8), this.glow); m.position.set(x, y, z); g.add(m); const v = new THREE.Vector3(x, y, z + 0.3).applyMatrix4(g.matrixWorld); this.lamps.push({ x: v.x, y: v.y, z: v.z })
    }

    // ── El mirador: pretil curvo, bancos, mesa de orientación y catalejo
    lookout()
    {
        const at = pad('mirador'), g = this.place(at.x, at.y, at.z, 0), k = new Mason(21), stone = stuff('stone'), pale = stuff('flag'), brass = fromLibrary('st_brass', { metalness: 0.8, vertexColors: true })
        for(let i = 0; i < 40; i++) for(let r = 0; r < 14; r++) { const a = i * 2.4, d = Math.sqrt((r + i * 0.35) / 28) * 4.3; if(d < 4.1 && (i * 14 + r) % 7 === 0) k.stone(pale, k.R(0.7, 1.1), 0.12, k.R(0.6, 0.9), Math.cos(a) * d, 0.0, Math.sin(a) * d) }
        for(let i = 0; i <= 26; i++)
        {
            const a = 0.12 + i / 26 * (Math.PI - 0.24); k.at(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5, Math.PI / 2 - a, () => { for(let q = 0; q < 6; q++) k.box(stone, 0.52, 0.185, 0.42 - (q % 2) * 0.03, (q % 2 - 0.5) * 0.12, -0.12 + q * 0.19, 0, { bevel: 0.035, shade: k.R(0.85, 1.08) }); k.box(pale, 0.57, 0.1, 0.5, 0, 0.98, 0, { bevel: 0.03 }) })
            if(i % 2 === 0) { const p = this.world(g, Math.cos(a) * 4.5, Math.sin(a) * 4.5); this.colliders.circles.push({ ...p, r: 0.42, top: at.y + 1.04 }) }
        }
        for(const a of [0.9, 2.24]) { k.at(Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6, Math.PI / 2 - a, () => this.bench(k)); this.seat(g, Math.cos(a) * 2.6, Math.sin(a) * 2.6, Math.PI / 2 - a) }
        // mesa de orientación
        k.put(stone, new THREE.CylinderGeometry(0.32, 0.4, 0.85, 14), 0, 0.42, 1.5); k.put(pale, new THREE.CylinderGeometry(0.56, 0.54, 0.09, 24), 0, 0.89, 1.5); k.put(brass, new THREE.CylinderGeometry(0.42, 0.42, 0.012, 28), 0, 0.945, 1.5); for(let i = 0; i < 12; i++) k.box(stuff('iron'), 0.012, 0.006, 0.3, Math.sin(i * 0.5236) * 0.24, 0.954, 1.5 + Math.cos(i * 0.5236) * 0.24, { ry: i * 0.5236 })
        // catalejo
        k.log(stuff('iron'), [1.5, 0, 3.3], [1.5, 1.28, 3.3], 0.05); k.put(stuff('iron'), new THREE.CylinderGeometry(0.2, 0.24, 0.06, 16), 1.5, 0.03, 3.3); k.at(1.5, 1.42, 3.3, 0.2, () => { for(const s of [-0.075, 0.075]) { k.put(brass, new THREE.CylinderGeometry(0.06, 0.05, 0.5, 14), s, 0, 0, { rx: Math.PI / 2 + 0.08 }); k.put(stuff('iron'), new THREE.CylinderGeometry(0.07, 0.07, 0.06, 14), s, -0.02, 0.24, { rx: Math.PI / 2 + 0.08 }) } k.box(brass, 0.14, 0.1, 0.2, 0, 0, -0.02) })
        this.colliders.circles.push({ ...this.world(g, 0, 1.5), r: 0.5, top: at.y + 0.95 }, { ...this.world(g, 1.5, 3.3), r: 0.16 })
        k.build(g, { distance: 150 })
    }

    // ── La acampada junto al ibón: tienda, hoguera y troncos
    camp()
    {
        const { x, z, y } = pad('acampada'), g = this.place(x, y, z, 0.9), k = new Mason(33), canvas = fromLibrary('canvas', { side: THREE.DoubleSide, vertexColors: true }), wood = stuff('drift')
        const L = 2.6, W = 1.25, H = 1.65, cloth = new THREE.BufferGeometry(), pos = [], uv = [], ix = [], n = 10
        for(const s of [-1, 1]) for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) { const u = i / n, v = j / n, sag = Math.sin(v * Math.PI) * 0.13 + Math.sin(u * Math.PI * 4) * 0.015 * v; pos.push(s * (v * W - sag * 0.7), H * (1 - v) - sag * 0.4 - Math.sin(u * Math.PI) * 0.07 * (1 - v) + 0.03 - sampleGap(g, s * v * W, (u - 0.5) * L), (u - 0.5) * L); uv.push(u * L, v * 2) }
        function sampleGap(group, lx, lz) { const p = new THREE.Vector3(lx, 0, lz).applyMatrix4(group.matrixWorld); return Math.max(0, y - sample(p.x, p.z)) * 0.6 }
        for(const b of [0, (n + 1) * (n + 1)]) for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) { const a = b + j * (n + 1) + i; ix.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1) }
        cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); cloth.setIndex(ix); cloth.computeVertexNormals(); k.put(canvas, cloth, 0, 0, 0, { uv: { x: 1, y: 1 }, shade: 1.05 })
        const back = new THREE.BufferGeometry(); back.setAttribute('position', new THREE.Float32BufferAttribute([-W, 0, 0, W, 0, 0, 0, H, 0], 3)); back.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 1, 1.6], 2)); back.computeVertexNormals(); k.put(canvas, back, 0, 0.02, -L / 2 + 0.05, { uv: { x: 1, y: 1 }, shade: 0.75 })
        k.log(wood, [0, -0.1, L / 2 + 0.03], [0, H + 0.16, L / 2 + 0.03], 0.035); k.log(wood, [0, -0.1, -L / 2], [0, H + 0.12, -L / 2], 0.035); k.log(wood, [0, H + 0.03, -L / 2 - 0.1], [0, H + 0.03, L / 2 + 0.15], 0.026)
        for(const s of [-1, 1]) for(const e of [-1, 1]) { k.log(wood, [s * (W + 0.65), 0.18, e * (L / 2 + 0.2)], [s * (W + 0.75), -0.2, e * (L / 2 + 0.2)], 0.025); k.log(canvas, [s * W, 0.12, e * L / 2], [s * (W + 0.65), 0.1, e * (L / 2 + 0.2)], 0.007, { sides: 4 }) }
        k.box(stuff('rug'), 0.8, 0.07, 1.9, 0.1, 0.06, -0.1); k.box(canvas, 0.6, 0.13, 0.32, 0.1, 0.14, -0.85, { shade: 0.9 })
        // hoguera, con sus piedras, y troncos para sentarse
        const F = [0.2, 3.7]; for(let i = 0; i < 11; i++) k.stone(stuff('rock'), 0.3, 0.24, 0.24, F[0] + Math.cos(i * 0.571) * 0.52, 0.07, F[1] + Math.sin(i * 0.571) * 0.52, { shade: 0.7 }); for(let i = 0; i < 6; i++) k.log(stuff('log_side'), [F[0] + Math.cos(i * 1.05) * 0.36, 0.05, F[1] + Math.sin(i * 1.05) * 0.36], [F[0], 0.42, F[1]], 0.05, { shade: 0.45 })
        for(const [a, d] of [[0.3, 1.7], [2.5, 1.65], [4.0, 1.7]]) { const X = F[0] + Math.cos(a) * d, Z = F[1] + Math.sin(a) * d; k.log(stuff('bark_oak'), [X - Math.sin(a) * 0.8, 0.2, Z + Math.cos(a) * 0.8], [X + Math.sin(a) * 0.8, 0.2, Z - Math.cos(a) * 0.8], 0.22, { sides: 14 }); this.colliders.seats.push({ ...this.world(g, X, Z), y: y + 0.44, rot: g.rotation.y + Math.atan2(-Math.cos(a), -Math.sin(a)), ahead: 0.5 }) }
        const ember = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicNodeMaterial({ color: '#ff6a1c' })); ember.scale.y = 0.6; ember.position.set(F[0], 0.1, F[1]); g.add(ember)
        this.vapour.chimney(g, F[0], 0.5, F[1]); this.lamps.push({ ...this.world(g, ...F), y: y + 0.7 }); this.solid(g, 0, 0, W * 0.8, L / 2, { h: y + 1.6 })
        k.build(g, { distance: 120 })
    }

    // ── La ermita del cerro: espadaña con campana, pórtico, ciprés y crucero
    chapel()
    {
        const at = pad('ermita'), g = this.place(at.x, at.y, at.z, 0.55), k = new Mason(55), stone = stuff('stone'), pale = stuff('flag'), tile = stuff('rooftile'), white = stuff('plaster_white'), wood = stuff('barnwood'), iron = stuff('iron'), W = 4.8, D = 7, H = 3.3
        const door = (x) => { const u = x - W / 2; return u }, archTop = 2.0
        // fachada con arco, óculo y espadaña de dos cuerpos
        k.at(-W / 2, 0, D / 2, 0, () => k.wall(stone, W, 7.2, 0.55, { y: -0.4, course: 0.27, top: x => { const u = Math.abs(door(x)); return u < 1.15 ? 6.8 : H + 0.2 + (1 - u / (W / 2)) * 1.6 }, holes: [[W / 2 - 0.78, W / 2 + 0.78, 0, archTop + 0.4], [W / 2 - 0.5, W / 2 + 0.5, archTop + 0.4, archTop + 0.95], [W / 2 - 0.36, W / 2 + 0.36, 3.75, 4.4], [W / 2 - 0.5, W / 2 + 0.5, 5.25, 6.6]] }))
        for(let i = 0; i < 13; i++) { const a = Math.PI * (i + 0.5) / 13; k.box(pale, 0.36, 0.235, 0.66, Math.cos(a) * 0.93, archTop + Math.sin(a) * 0.93, D / 2, { rz: a, bevel: 0.03 }) } for(const s of [-1, 1]) for(let y = 0; y < 5; y++) k.box(pale, y % 2 ? 0.34 : 0.46, 0.41, 0.66, s * 0.95, 0.2 + y * 0.42, D / 2, { bevel: 0.03 })
        for(let i = 0; i < 14; i++) { const a = i / 14 * 6.283; k.box(pale, 0.16, 0.2, 0.62, Math.cos(a) * 0.44, 4.07 + Math.sin(a) * 0.44, D / 2, { rz: a, bevel: 0.02 }) }
        for(let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.box(pale, 0.26, 0.21, 0.66, Math.cos(a) * 0.58, 6.1 + Math.sin(a) * 0.58, D / 2, { rz: a, bevel: 0.025 }) } k.box(pale, 2.7, 0.16, 0.78, 0, 5.18, D / 2); k.box(pale, 2.7, 0.18, 0.8, 0, 6.95, D / 2); for(const s of [-1, 1]) k.put(pale, new THREE.ConeGeometry(0.2, 0.55, 4), s * 1.1, 7.3, D / 2, { ry: 0.785 })
        k.box(iron, 0.06, 0.9, 0.06, 0, 7.45, D / 2); k.box(iron, 0.5, 0.06, 0.06, 0, 7.6, D / 2)
        // campana
        const bell = new THREE.LatheGeometry([[0.02, 0.42], [0.1, 0.4], [0.15, 0.3], [0.17, 0.12], [0.23, 0.02], [0.27, -0.03], [0.24, -0.03], [0.14, 0.1], [0.1, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 20); k.put(fromLibrary('st_brass', { metalness: 0.7, vertexColors: true, side: THREE.DoubleSide }), bell, 0, 5.75, D / 2, { shade: 0.8 }); k.box(wood, 0.9, 0.16, 0.16, 0, 6.24, D / 2)
        // nave encalada con zócalo de piedra
        for(const s of [-1, 1]) { k.box(white, 0.42, H + 0.4, D - 0.4, s * (W / 2 - 0.05), H / 2 - 0.2, -0.1, { bevel: 0.05, shade: 1.02 }); k.at(s * (W / 2 + 0.02), 0, D / 2 - 0.3, Math.PI / 2, () => k.wall(stone, D - 0.4, 1.0, 0.5, { y: -0.4, course: 0.24 })); for(const z of [-1.8, 1.2]) { k.box(pale, 0.52, 1.15, 0.12, s * W / 2, 2.05, z - 0.32); k.box(pale, 0.52, 1.15, 0.12, s * W / 2, 2.05, z + 0.32); k.box(pale, 0.56, 0.14, 0.84, s * W / 2, 1.43, z); k.box(pale, 0.56, 0.16, 0.84, s * W / 2, 2.68, z); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 1.12), this.glow); p.position.set(s * (W / 2 + 0.175), 2.05, z); p.rotation.y = s * Math.PI / 2; g.add(p) } }
        k.at(-W / 2, 0, -D / 2, 0, () => k.wall(stone, W, H + 2.1, 0.45, { y: -0.4, course: 0.27, top: x => H + (1 - Math.abs(x - W / 2) / (W / 2)) * 1.6 }))
        // teja árabe, canal y cobija
        const rise = 1.62, half = W / 2 + 0.4, len = Math.hypot(rise + 0.27, half), pitch = Math.atan2(rise + 0.27, half), half1 = new THREE.CylinderGeometry(0.13, 0.105, 0.46, 9, 1, true, 0, Math.PI)
        const roof = fromLibrary('rooftile', { vertexColors: true, side: THREE.DoubleSide }); for(const s of [-1, 1]) for(let z = -D / 2 - 0.15; z < D / 2 - 0.3; z += 0.245) for(let row = 0; row * 0.36 < len; row++) { const u = len - row * 0.36 - 0.2, x = s * Math.cos(pitch) * u, y = H + rise + 0.12 - Math.sin(pitch) * u; k.put(roof, half1, x, y, z, { rz: s * (Math.PI / 2 - pitch) * 1 + (s > 0 ? 0 : 0), ry: 0, rx: 0, shade: k.R(0.75, 1.12), uv: { x: 0.4, y: 0.4 }, s: new THREE.Vector3(1, 1, 1) }) }
        for(const s of [-1, 1]) k.box(tile, len, 0.05, D - 0.15, s * half / 2, H + rise / 2 - 0.06, -0.1, { rz: -s * pitch, shade: 0.55 }); for(let z = -D / 2; z < D / 2 - 0.3; z += 0.4) k.put(roof, half1, 0, H + rise + 0.13, z, { rx: Math.PI / 2, rz: 0, ry: 0, shade: 0.95, uv: { x: 0.4, y: 0.4 }, s: new THREE.Vector3(1.4, 1, 1.2) })
        // puerta y escalinata
        for(let i = 0; i < 8; i++) { const x = -0.7 + i * 0.2, h = archTop + Math.sqrt(Math.max(0, 0.78 * 0.78 - x * x)) - 0.03; k.box(wood, 0.19, h, 0.07, x, h / 2, D / 2 + 0.02, { shade: 0.68 }) } for(const y of [0.5, 1.5]) for(const s of [-1, 1]) k.box(iron, 0.6, 0.06, 0.02, s * 0.38, y, D / 2 + 0.065)
        for(let i = 0; i < 2; i++) k.box(pale, 2.6 - i * 0.6, 0.16, 0.7, 0, 0.02 + i * 0.12, D / 2 + 0.85 - i * 0.35, { bevel: 0.03 })
        // empedrado y crucero
        for(let i = 0; i < 46; i++) k.stone(pale, k.R(0.6, 1), 0.1, k.R(0.5, 0.8), k.R(-1.5, 1.5), 0.0, D / 2 + 1.4 + i * 0.09)
        k.at(3.6, 0, D / 2 + 3, 0.3, () => { for(const [w, y] of [[1.5, 0.1], [1.1, 0.3], [0.7, 0.5]]) k.box(pale, w, 0.21, w, 0, y, 0, { bevel: 0.04 }); k.put(stone, new THREE.CylinderGeometry(0.13, 0.17, 2.3, 8), 0, 1.75, 0); k.box(pale, 0.42, 0.24, 0.42, 0, 2.95, 0, { bevel: 0.05 }); k.box(pale, 0.16, 1.05, 0.16, 0, 3.55, 0, { bevel: 0.04 }); k.box(pale, 0.7, 0.16, 0.16, 0, 3.72, 0, { bevel: 0.04 }) })
        k.at(-3.7, 0, D / 2 + 0.4, 0.5, () => this.bench(k)); this.seat(g, -3.7, D / 2 + 0.4, 0.5); this.lantern(k, g, 1.35, 2.5, D / 2 + 0.5)
        // tapia baja alrededor del cerro
        for(let i = 0; i < 30; i++) { const a = 1.95 + i / 30 * 4.6, X = Math.cos(a) * 8.3, Z = Math.sin(a) * 8.3; k.at(X, 0, Z, Math.PI / 2 - a, () => k.wall(stone, 1.8, 0.85 + 0.25 * Math.sin(i * 1.7), 0.42, { x: -0.9, y: -0.35, course: 0.2 })); this.colliders.boxes.push({ ...this.world(g, X, Z), hw: 0.9, hd: 0.24, rot: g.rotation.y + Math.PI / 2 - a, top: at.y + 0.6 }) }
        k.build(g, { distance: 210 }); this.interiors.enter(g, this.interiors.settle(g, ERMITA, ['ermita'])); this.colliders.circles.push({ ...this.world(g, 3.6, D / 2 + 3), r: 0.75, top: at.y + 0.6 })
    }

    // ── Postes de dirección
    signs()
    {
        for(const [x, z, ...list] of [
            [11.5, -152, ['Puerto y prado', 20, -230], ['El Molino', 8, -122]],
            [40.5, -264, ['Las Águilas', 60, -276], ['Refugio', 20, -290], ['El Molino', 20, -240]],
            [27, -303, ['Prado Alto', 8, -330], ['El Ibón', 60, -302], ['El Molino', 38, -267]],
            [134.6, -274.5, ['La Cañada', 180, -276], ['Refugio', 80, -270]],
            [340.4, -194, ['Desierto', 338, -260], ['Los Molinos', 374, -120]],
            [331, -398, ['Las Dunas', 320, -450], ['Las Águilas', 300, -368], ['Los Molinos', 345, -340]],
            [-14, -495, ['Las Dunas', 60, -520], ['Puerto', -52, -470], ['La Charca', -45, -526], ['Ermita', -60, -600]],
            [330.5, -514, ['El Oasis', 380, -540], ['El Barranco', 280, -530], ['Prado Alto', 240, -505], ['La Cañada', 314, -458]],
            [-206, 50, ['La Vega', -300, 22], ['Las Granjas', -112, 62]],
            [-394, 22, ['La Espiga', -404, 4], ['Los Girasoles', -470, -60], ['Puerto Viejo', -500, -10], ['El Bosque', -290, 22]],
            [-512, -146, ['Molino Alto', -466, -184], ['La Espiga', -470, -60]],
            [-416, -262, ['Bosque Rojo', -470, -424], ['La Centinela', -330, -210], ['Los Girasoles', -462, -190]],
            [-462, -430, ['Granja Calabaza', -500, -556], ['Alto de Poniente', -430, -420], ['La Lavanda', -430, -280]],
            [-396, -574, ['Lago Carmín', -395, -680], ['Prado Alto', -286, -572], ['Granja Calabaza', -500, -562]],
            [-446, -800, ['Pico Mayor', -380, -900], ['El Leñador', -400, -700]],
            [76, -534, ['Aldea Blanca', 90, -660], ['Las Dunas', 176, -528], ['Prado Alto', 26, -513]],
            [142, -926, ['Las Termas', 38, -950], ['Los Menhires', 414, -960], ['Faro del Norte', 236, -1108], ['Prado Alto', 118, -802]],
            [134, -884, ['La Cuchilla', 330, -806], ['Aldea Blanca', 150, -934]],
            [440, -2, ['Los Olivares', 616, -46], ['La Bodega', 429, 5]],
            [750, -118, ['Cala Azul', 994, -100], ['Viña Vieja', 800, -210], ['La Bodega', 616, -46]],
            [798, -342, ['El Volcán', 702, -492], ['El Mirón', 890, -500], ['El Cortijo', 800, -210]],
            [694, -608, ['El Volcán', 730, -660], ['Las Dunas', 634, -610], ['Viña Vieja', 702, -492]],
            [361, -146, ['Peña del Águila', 400, -168], ['Los Molinos', 385, -97]],
        ])
        {
            const y = Math.max(0, sample(x, z)), g = this.place(x, y, z, 0), k = new Mason(Math.round(x * 3)); k.log(stuff('drift'), [0, -0.4, 0], [0.03, 2.75, 0.02], 0.085, { sides: 10 }); for(let i = 0; i < 6; i++) k.stone(stuff('rock'), 0.42, 0.3, 0.36, Math.cos(i * 1.05) * 0.24, 0.05, Math.sin(i * 1.05) * 0.24)
            list.forEach(([text, tx, tz], i) =>
            {
                const h = new THREE.Group(); h.position.y = 2.42 - i * 0.37; h.rotation.y = Math.atan2(-(tz - z), tx - x); g.add(h)
                // tabla en punta pintada a mano, clavada de lado al tronco (celdas de sendas_a.webp)
                const b = new THREE.Mesh(arrowBoard(SENDAS.indexOf(text), 1.62 + (k.rand() - 0.5) * 0.1, 0.29, k.rand, 4, Math.ceil(SENDAS.length / 4)), trailMaterial()); b.rotation.set((k.rand() - 0.5) * 0.05, Math.PI / 2, 0, 'YXZ'); b.position.set(-0.05, 0, 0.105); b.castShadow = b.receiveShadow = true; h.add(b)
            })
            k.build(g, { distance: 0 }); cull([{ x, z }], [g], 95); this.colliders.circles.push({ x, z, r: 0.2 })
        }
    }
}
