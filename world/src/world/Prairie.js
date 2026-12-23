import * as THREE from 'three/webgpu'
import { Fn, attribute, positionLocal, positionWorld, vec2, vec3, float, color, mix, smoothstep, texture, uniform, mod, sin, cos, time, normalize, transformNormalToView } from 'three/tsl'
import { GRID, height, trail, rail, sample, slope, clear, aridity, golden, autumn, ashes, coldness, PONDS, TRAILS, shore, valley, tunnelOf } from './wild.js'
import { FIELDS, HOUSES, PENS } from '../config.js'
import { border, beyond, rim } from './bounds.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { day } from './daylight.js'
import { snow } from './snowcover.js'
import { aridNode } from './wildnodes.js'
import { tread } from '../engine/Tread.js'
import { cells, cull } from './Chunks.js'
import { shell } from './lod.js'
import { FLOWERS, Geo } from './Flora.js'
import { shadeWater, rippleNormals } from './water.js'
import { albedo } from './materials.js'

// Lo que crece y corre por encima del relieve de Mountains.js: hierba en matas alrededor del jugador, flores silvestres,
// juncos, y el agua quieta de la charca, el oasis y el ibón.
export class Prairie
{
    constructor({ scene, wind, quality, sunDirection, environment })
    {
        Object.assign(this, { scene, wind, sunDirection, environment })
        this.focus = uniform(new THREE.Vector2()); this.rand = mulberry32(808); this.R = (a, b) => a + this.rand() * (b - a)
        this.plan(); this.grass(quality); this.flowers(); this.ponds()
    }

    // mapa que lee la hierba: r, altura; g, cuánta hierba; b, lozanía; a, tono
    plan()
    {
        const { x0, z0, cell, w, h } = GRID, data = new Uint16Array(w * h * 4), half = THREE.DataUtils.toHalfFloat, lush = valueNoise(71)
        const rows = [...FIELDS, ...PENS].filter(f => !valley(f.x, f.z)), homes = HOUSES.filter(f => !valley(f.x, f.z))
        for(let j = 0; j < h; j++) for(let i = 0; i < w; i++)
        {
            const k = j * w + i, x = x0 + i * cell, z = z0 + j * cell, y = height[k], arid = aridity(x, z), gold = golden(x, z), dry = Math.max(arid, gold * 0.72, autumn(x, z) * 0.34)
            let g = 0
            if(y > 0.02 && border(x, z) > -14)
            {
                const s = Math.hypot(height[k + 1] - height[k - 1] || 0, height[k + w] - height[k - w] || 0) / (2 * cell)
                g = (1 - trail[k] * 1.6) * Math.min(1, Math.max(0, (rail[k] - 2.6) / 1.4)) * Math.min(1, Math.max(0, (0.95 - s) / 0.3)) * Math.min(1, Math.max(0, (74 - y) / 20))
                if(y > 9) g *= 0.75; g *= Math.min(1, Math.max(0, (shore(x, z) - 14) / 8)) * (1 - ashes(x, z) * 0.93) * (1 - coldness(x, z) * 0.7)
                // en el desierto, solo matas ralas
                g *= 1 - arid * 0.97
                for(const f of rows) if(Math.abs(x - f.x) < f.w / 2 + 0.5 && Math.abs(z - f.z) < f.d / 2 + 0.5) g *= PENS.includes(f) ? 0.4 : 0
                for(const q of homes) g *= Math.min(1, Math.max(0, (Math.hypot(x - q.x, z - q.z) - 5.5) / 3))
                for(const q of PONDS) if(Math.abs(x - q.x) < q.r * 1.8 && Math.abs(z - q.z) < q.r * 1.8 && y < q.level + 0.14) g = 0
            }
            data[k * 4] = half(y); data[k * 4 + 1] = half(Math.max(0, g)); data[k * 4 + 2] = half(fbm(lush, x * 0.03, z * 0.03, 3)); data[k * 4 + 3] = half(dry)
        }
        const t = this.map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true
        this.uv = (p) => p.sub(vec2(x0, z0)).div(cell).add(0.5).div(vec2(w, h))
    }

    // dos anillos: junto al jugador, tupida y con briznas finas; más allá, matas algo mayores y más sueltas
    grass(quality)
    {
        const q = { low: [[4000, 22], [5200, 46]], medium: [[10500, 27], [14500, 66]], high: [[21000, 36], [27000, 88]] }[quality.id]
        this.rings = q.map(([count, side], i) => this.ring(count, side, i))
    }

    ring(count, side, far)
    {
        // una mata: seis briznas de distinta altura, curvadas hacia fuera
        const pos = [], tip = [], root = [], ix = [], { R } = this, BL = 6
        const levels = far ? [[0, 1], [0.55, 0.8], [1, 0]] : [[0, 1], [0.36, 0.92], [0.7, 0.62], [1, 0]], faces = far ? [[0, 1, 2], [1, 3, 2], [2, 3, 4]] : [[0, 1, 2], [1, 3, 2], [2, 3, 4], [3, 5, 4], [4, 5, 6]]
        for(let b = 0; b < BL; b++)
        {
            const a = b / BL * 6.283 + R(-0.4, 0.4), r = R(0.02, far ? 0.24 : 0.16), cx = Math.cos(a) * r, cz = Math.sin(a) * r, H = R(0.24, 0.56) * (far ? 1.12 : 1), lean = R(0.05, 0.2), wd = R(0.005, 0.0085) * (far ? 2.1 : 1), sx = -Math.sin(a + R(-0.7, 0.7)), sz = Math.cos(a), base = pos.length / 3
            for(const [v, k] of levels) { const ox = cx + Math.cos(a) * lean * v * v, oz = cz + Math.sin(a) * lean * v * v; for(const s of k ? [-1, 1] : [0]) { pos.push(ox + sx * wd * k * s, H * v * (1 - v * 0.08), oz + sz * wd * k * s); tip.push(v); root.push(b / BL) } }
            for(const [q, w, e] of faces) ix.push(base + q, base + w, base + e)
        }
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1)); g.setAttribute('root', new THREE.Float32BufferAttribute(root, 1)); g.setIndex(ix)
        g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3))
        const spots = new Float32Array(count * 4), n = Math.ceil(Math.sqrt(count))
        for(let i = 0; i < count; i++) { spots[i * 4] = ((i % n) + R(0, 1)) / n * side; spots[i * 4 + 1] = (Math.floor(i / n) + R(0, 1)) / n * side; spots[i * 4 + 2] = R(0, 6.283); spots[i * 4 + 3] = this.rand() }
        g.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4)); g.instanceCount = count

        const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 1 }); m.userData.snow = 'grass'
        const spot = attribute('spot', 'vec4'), v = attribute('tip', 'float'), S = float(side)
        const home = mod(spot.xy.sub(this.focus).add(S.mul(0.5)), S).sub(S.mul(0.5)).add(this.focus), info = texture(this.map, this.uv(home)).level(0)
        m.positionNode = Fn(() =>
        {
            const d = home.sub(this.focus).length(), edge = smoothstep(S.mul(0.5), S.mul(0.36), d), lush = smoothstep(0.32, 0.66, info.b)
            // donde ralea, solo queda parte de las matas
            const keep = smoothstep(spot.w.mul(0.9), spot.w.mul(0.9).add(0.12), info.g), size = keep.mul(edge).mul(mix(float(0.62), float(1.45), lush)).mul(spot.w.mul(0.5).add(0.75)).mul(mix(float(1), float(0.75), info.a))
            const c = cos(spot.z), s = sin(spot.z), q = positionLocal.mul(size), turned = vec3(q.x.mul(c).sub(q.z.mul(s)), q.y, q.x.mul(s).add(q.z.mul(c)))
            const blow = this.wind.offsetNode(home), k = v.mul(v), push = tread.pushNode(home)
            const sway = vec3(blow.x, blow.length().mul(-0.3), blow.y).mul(k).mul(0.62).mul(size.min(1))
            return turned.add(sway).add(vec3(push.x.mul(0.42), push.y.mul(-0.75).mul(turned.y), push.z.mul(0.42)).mul(k.mul(0.8).add(0.2)).mul(keep)).add(vec3(home.x, info.r.sub(0.03), home.y))
        })()
        const lush = smoothstep(0.32, 0.66, info.b).toVarying(), dry = info.a.toVarying(), odd = attribute('root', 'float').add(spot.w).fract().toVarying(), high = v.toVarying()
        m.colorNode = Fn(() =>
        {
            const base = mix(color('#233c12'), color('#33501a'), lush), end = mix(mix(color('#8a9a3c'), color('#5f8f2c'), lush), color('#c9b766'), smoothstep(0.8, 1, odd).mul(0.75))
            const green = mix(base, end, high.mul(high).mul(0.75).add(high.mul(0.25))), straw = mix(color('#6a5530'), color('#d6bd80'), high)
            return mix(green, straw, dry)
        })()
        // la normal mira arriba: la mata recibe la misma luz que el suelo, y al trasluz se enciende
        m.normalNode = transformNormalToView(vec3(0, 1, 0))
        m.emissiveNode = mix(color('#28400c'), color('#6d8f22'), high).mul(high).mul(0.24).mul(day.ambient).mul(snow.dust.oneMinus())
        const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.managed = true; mesh.userData.noShelter = true; mesh.visible = false; this.scene.add(mesh); return mesh
    }

    // ── Flores: el prado entero a manchas de color, y gencianas y campanillas por la montaña
    flowers()
    {
        const { rand, R } = this, patch = valueNoise(53), lists = new Map(), put = (kind, it) => { if(!lists.has(kind)) lists.set(kind, []); lists.get(kind).push(it) }
        for(let guard = 0, n = 0; n < 15000 && guard < 260000; guard++)
        {
            const x = R(-195, 215), z = R(-705, -385); if(beyond(x, z) > 0 || aridity(x, z) > 0.4 || !clear(x, z, 0.4)) continue
            const a = fbm(patch, x * 0.034, z * 0.034, 2), b = fbm(patch, x * 0.034 + 40, z * 0.034, 2); if(a < 0.52 && b < 0.55 && rand() < 0.965) continue
            const kind = b > 0.6 ? 'poppy' : a > 0.62 ? 'daisy' : a > 0.5 ? (rand() < 0.75 ? 'buttercup' : 'daisy') : b > 0.54 ? (rand() < 0.6 ? 'bluebell' : 'poppy') : ['daisy', 'buttercup', 'clover', 'lavender'][Math.floor(rand() * 4)]
            put(kind, { x, z }); n++
        }
        // por toda la isla, a los lados de los caminos y a corros en los llanos
        const ways = TRAILS.flatMap(t => t.points.filter((_, i) => i % 4 === 0)), beside = (far) => { const p = ways[Math.floor(rand() * ways.length)], a = R(0, 6.283), d = far * Math.sqrt(rand()); return [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d] }
        for(let guard = 0, n = 0; n < 9000 && guard < 200000; guard++) { const [x, z] = beside(40); if(rim(x, z) < 4 || shore(x, z) < 20 || aridity(x, z) > 0.3 || ashes(x, z) > 0.3 || coldness(x, z) > 0.5 || !clear(x, z, 0.4) || slope(x, z) > 0.45 || sample(x, z) > 16) continue; const a = fbm(patch, x * 0.034, z * 0.034, 2), b = fbm(patch, x * 0.034 + 40, z * 0.034, 2); if(a < 0.54 && b < 0.56 && rand() < 0.96) continue; put(golden(x, z) > 0.5 ? (b > 0.56 ? 'poppy' : rand() < 0.6 ? 'lavender' : 'daisy') : b > 0.6 ? 'poppy' : a > 0.62 ? 'daisy' : rand() < 0.55 ? 'buttercup' : 'bluebell', { x, z }); n++ }
        for(let guard = 0, n = 0; n < 2600 && guard < 90000; guard++) { const [x, z] = beside(13); if(rim(x, z) < -4 || aridity(x, z) > 0.3 || ashes(x, z) > 0.3 || !clear(x, z, 0.3) || slope(x, z) > 0.8 || sample(x, z) > 72 || sample(x, z) < 1) continue; const q = rand(); put(q < 0.36 ? 'fern' : q < 0.6 ? 'bluebell' : q < 0.76 ? 'buttercup' : q < 0.9 ? 'daisy' : 'lavender', { x, z }); n++ }
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), home = attribute('instOffset', 'vec2'), push = this.wind.offsetNode(home), k = smoothstep(0, 0.6, positionLocal.y)
        m.emissiveNode = attribute('color', 'vec3').mul(0.1).mul(day.ambient); m.positionNode = positionLocal.add(vec3(push.x, 0, push.y).mul(k).mul(0.42)).add(tread.pushNode(home).mul(vec3(0.34, -0.26, 0.34)).mul(k)); m.userData.snow = 'grass'
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color()
        for(const [kind, list] of lists)
        {
            const shapes = [FLOWERS[kind](), FLOWERS[kind]()]
            for(const cell of cells(list, 17))
            {
                const g = shell(shapes[Math.floor(rand() * 2)]), mesh = new THREE.InstancedMesh(g, m, cell.length), off = new Float32Array(cell.length * 2)
                cell.forEach((p, i) => { const s = R(0.75, 1.3); mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, sample(p.x, p.z) - 0.02, p.z), q.setFromAxisAngle(UP, R(0, 6.28)), new THREE.Vector3(s, s, s))); mesh.setColorAt(i, tint.setRGB(R(0.88, 1.1), R(0.88, 1.08), R(0.86, 1.1))); off.set([p.x, p.z], i * 2) })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.userData.noShelter = true; this.scene.add(mesh); cull(cell, [mesh], 52)
            }
        }
    }

    // ── Charca, oasis e ibón
    ponds()
    {
        const map = rippleNormals(), pebbles = albedo('pebbles'), silt = albedo('ground_path'), p = positionWorld.xz, depth = attribute('deep', 'float')
        const ripple = texture(map, p.mul(0.11).add(vec2(time.mul(0.012), time.mul(0.008)))).xy.sub(0.5).mul(0.3).add(texture(map, p.mul(0.37).add(vec2(time.mul(-0.02), time.mul(0.024)))).xy.sub(0.5).mul(0.16))
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        const bed = (q) => mix(texture(pebbles, q.mul(0.4)).rgb.mul(0.8), texture(silt, q.mul(0.4)).rgb.mul(mix(color('#7f8a5c'), color('#d2b086'), aridNode(q))), 0.62)
        m.colorNode = shadeWater({ normal: normalize(vec3(ripple.x.negate(), 1, ripple.y.negate())), depth: depth.max(0.02), bed, absorb: [0.95, 0.42, 0.5], scatter: [0.035, 0.085, 0.07], foam: smoothstep(0.07, 0.0, depth).mul(0.12), sunDirection: day.sun, environment: this.environment, banks: float(0.45) })
        m.opacityNode = smoothstep(0.0, 0.09, depth)
        for(const q of PONDS)
        {
            const n = Math.min(70, Math.round(20 + q.r)), R = q.r * 1.32, pos = [], deep = [], ix = []
            for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) { const x = q.x + (i / n * 2 - 1) * R, z = q.z + (j / n * 2 - 1) * R; pos.push(x, q.level, z); deep.push(q.level - sample(x, z)) }
            for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if(Math.max(deep[a], deep[b], deep[c], deep[d]) < -0.02) continue; ix.push(a, c, b, b, c, d) }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); g.setIndex(ix); g.computeVertexNormals(); g.userData.whole = true
            const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; this.scene.add(mesh); cull([{ x: q.x, z: q.z }], [mesh], 320 + q.r * 4)
        }
        this.reeds()
    }

    // juncos y espadañas por la orilla
    reeds()
    {
        const { R } = this, C = h => new THREE.Color(h), make = (cat) =>
        {
            const g = new Geo(); for(let i = 0; i < 13; i++) { const a = R(0, 6.28), r = R(0, 0.17); g.blade(new THREE.Vector3(Math.cos(a) * r, -0.12, Math.sin(a) * r), a, R(0.12, 0.42), 0.02, R(0.9, 1.75), R(0.02, 0.22), C('#2f4a1c'), C('#8fa04a'), 6) }
            if(cat) for(let i = 0; i < 3; i++) { const a = i * 2.1, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, H = R(1.25, 1.7); g.stem(new THREE.Vector3(x, 0, z), new THREE.Vector3(x * 1.6, H, z * 1.6), 0.008, C('#4a5a26'), C('#a08c4a'), 0.03); g.stem(new THREE.Vector3(x * 1.6, H - 0.02, z * 1.6), new THREE.Vector3(x * 1.65, H + 0.17, z * 1.65), 0.021, C('#3e2414'), C('#5a3418')) }
            return g.build()
        }
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), home = attribute('instOffset', 'vec2'), push = this.wind.offsetNode(home), k = smoothstep(0, 1.6, positionLocal.y)
        m.emissiveNode = attribute('color', 'vec3').mul(0.08).mul(day.ambient); m.positionNode = positionLocal.add(vec3(push.x, 0, push.y).mul(k).mul(0.75)).add(tread.pushNode(home).mul(vec3(0.4, -0.3, 0.4)).mul(k)); m.userData.snow = 'grass'
        const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
        PONDS.forEach((q, w) =>
        {
            for(const cat of [false, true])
            {
                const list = []; for(let guard = 0; list.length < [120, 80, 26, 240, 70, 0, 60, 90][w] / (cat ? 2 : 1) && guard < 9000; guard++) { const a = R(0, 6.28), r = q.r * R(0.72, 1.12), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, d = q.level - sample(x, z); if(d < -0.1 || d > 0.42 || Math.sin(a * 3 + w * 2) < -0.15) continue; list.push({ x, z }) }
                if(!list.length) continue
                const g = make(cat), mesh = new THREE.InstancedMesh(g, m, list.length), off = new Float32Array(list.length * 2); list.forEach((p, i) => { const s = R(0.7, 1.2); mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, sample(p.x, p.z), p.z), Q.setFromAxisAngle(UP, R(0, 6.28)), new THREE.Vector3(s, s, s))); off.set([p.x, p.z], i * 2) })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noShelter = true; this.scene.add(mesh); cull(list, [mesh], 90)
            }
        })
    }

    // la hierba de siempre vive en los valles; ésta, donde el suelo sube y baja
    update(player, grass)
    {
        const { x, y, z } = player, b = border(x, z), here = b > -40 && !tunnelOf(x, z, y)
        for(const r of this.rings) r.visible = here; this.focus.value.set(x, z)
        const old = grass.mesh ?? grass.group; if(old) old.visible = b < 26 && z < 200 || y > 200
    }
}
