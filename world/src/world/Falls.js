import * as THREE from 'three/webgpu'
import { attribute, texture, vec2, vec3, float, time, smoothstep, mix, sin, uv, color, hash, fract, floor, normalize, positionGeometry, normalWorldGeometry, transformNormalToView, normalLocal, positionLocal, max } from 'three/tsl'
import { day } from './daylight.js'
import { FALLS } from './river.js'
import { rippleNormals } from './water.js'
import { albedo, fromLibrary } from './materials.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { mountainHeight } from './Horizon.js'

// La cascada. La roca es una garganta esculpida por fórmula y el agua se calcula encima de ella: cada
// hilo es una gota simulada que resbala, salta en el labio, rompe en la repisa y cae a la poza. Por eso
// encaja siempre, y como se sabe cuánto tarda en llegar a cada punto, el dibujo corre a su velocidad real.
const POOL = -0.5, BACK = -44, LIP = -2.9
const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
const lerp = (a, b, t) => a + (b - a) * t
// perfil del centro: [z, y] desde arriba hasta el fondo de la poza
const WALL = [[-5.2, 8.86], [-4.0, 8.68], [-3.2, 8.5], [-2.72, 8.16], [-2.46, 7.4], [-2.3, 6.3], [-2.12, 5.35], [-1.7, 4.86], [-0.95, 4.62], [-0.38, 4.38], [-0.05, 3.85], [0.16, 2.9], [0.4, 1.5], [0.75, 0.3], [1.2, -0.7], [1.9, -1.9]]
const coarse = valueNoise(811), fine = valueNoise(812), groove = valueNoise(813)

// bloques fracturados: cada celda es una cara plana con su inclinación
const cellRand = (x, y, k) => { const n = Math.sin(x * 157.3 + y * 311.9 + k * 73.1) * 43758.5453; return n - Math.floor(n) }
function facets(x, y)
{
    const ix = Math.floor(x), iy = Math.floor(y); let best = 9, second = 9, h = 0
    for(let j = -1; j <= 1; j++) for(let i = -1; i <= 1; i++)
    {
        const cx = ix + i, cy = iy + j, dx = x - cx - 0.15 - cellRand(cx, cy, 1) * 0.7, dy = y - cy - 0.15 - cellRand(cx, cy, 2) * 0.7, d = dx * dx + dy * dy
        if(d < best) { second = best; best = d; h = cellRand(cx, cy, 3) - 0.5 + dx * (cellRand(cx, cy, 4) - 0.5) * 1.3 + dy * (cellRand(cx, cy, 5) - 0.65) * 1.1 } else if(d < second) second = d
    }
    return h - Math.max(0, 0.12 - (Math.sqrt(second) - Math.sqrt(best))) * 1.8 // grieta entre bloques
}

export class Falls
{
    constructor({ scene, assets, noises, colliders, count = 200 })
    {
        const x = this.x = FALLS.x, z = this.z = FALLS.z - 2.2
        this.noises = noises
        const g = this.group = new THREE.Group(); g.position.set(x, 0, z); scene.add(g)
        this.profile()
        this.rock()
        assets.placeCliff(g)
        const inner = this.trace({ push: 1.25, lift: 0.07 }), outer = this.trace({ push: 2.1, lift: 0.16, narrow: 0.8 })
        this.water(inner, { seed: 0.3, veil: 0 }); this.water(outer, { seed: 5.2, veil: 0.2 })
        this.spray(inner, outer, count)
        this.banks(scene, assets)
        for(const dx of [-11, -5.5, 0, 5.5, 11]) colliders.circles.push({ x: x + dx, z: z - 3.3, r: 4 })
    }

    // línea central: aguas arriba sigue la ladera, y nunca vuelve a subir hacia el salto
    profile()
    {
        const pts = [], curve = new THREE.CatmullRomCurve3(WALL.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal')
        let y = WALL[0][1]
        const up = []
        for(let z = WALL[0][0] - 0.75; z > BACK; z -= 0.75) { y = Math.max(y + 0.012, Math.min(y + 0.5, mountainHeight(this.x + this.bend(z), this.z + z) + 0.02)); up.push([z, y]) }
        for(const [z, y] of up.reverse()) pts.push({ z, y })
        this.upper = pts.length
        const n = Math.round(curve.getLength() / 0.16)
        for(let i = 0; i <= n; i++) { const p = curve.getPointAt(i / n); pts.push({ z: p.z, y: p.y }) }
        let s = 0
        pts.forEach((p, i) =>
        {
            const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.z - a.z, b.y - a.y)
            p.nz = -(b.y - a.y) / l; p.ny = (b.z - a.z) / l // hacia fuera de la roca
            if(i) s += Math.hypot(p.z - pts[i - 1].z, p.y - pts[i - 1].y)
            p.s = s
        })
        this.pts = pts
    }
    bend(z) { const k = step(-6, -16, z); return k * (Math.sin(z * 0.16 + 0.9) * 2.6 + Math.sin(z * 0.37) * 0.8) }
    spread(z) { return lerp(1, 0.52, step(-5, -14, z)) }

    // punto de la roca: u metros a un lado del centro, fila j del perfil
    at(u, j)
    {
        const p = this.pts[j], side = Math.abs(u), upstream = step(-4.6, -9, p.z)
        const half = 2.35 + (coarse(p.s * 0.35, u > 0 ? 3 : 9) - 0.5) * 1.1
        const shoulder = step(half - 0.35, half + 2.3, side)
        const chunk = fbm(coarse, u * 0.34 + 20, p.s * 0.42, 3) - 0.5, chip = fbm(fine, u * 1.1, p.s * 1.25 + 7, 2) - 0.5
        const warp = (coarse(u * 0.6 + 5, p.s * 0.6) - 0.5) * 0.9
        const block = facets(u * 0.42 + warp + 30, p.s * 0.34 + warp * 0.6), brick = facets(u * 1.05 - warp + 9, p.s * 0.8 + warp)
        const open = lerp(0.36, 1, shoulder), rough = block * 1.05 + brick * 0.42 + chunk * 1.3
        // hacia los lados se retrae y se mete detrás del paredón escaneado
        const tuck = step(4.6, 8, side) * 2.6
        let out = shoulder * 1.6 - tuck + rough * open + chip * 0.3 * open + (groove(u * 1.3, p.s * 0.12) - 0.5) * 0.3 * (1 - shoulder)
        // arroyo de arriba: cauce de piedra con las orillas metidas bajo la hierba
        const bank = step(1.7, 3.6, side) * 0.55 - step(4.2, 6.6, side) * 1.7 + chip * 0.22 + chunk * 0.2
        out = lerp(out, bank, upstream)
        const k = this.spread(p.z)
        return { x: this.bend(p.z) + u * k, y: p.y + p.ny * out, z: p.z + p.nz * out, s: p.s, hollow: lerp(rough + chip * 0.5, 0.2, upstream), wet: 1 - step(half - 0.2, half + 1.3, side) }
    }

    rock()
    {
        const U = [], pos = [], uvs = [], wet = [], hollow = [], ix = []
        for(let u = -8; u <= 8.001; u += Math.abs(u) < 3.9 ? 0.2 : 0.4) U.push(u)
        const rows = this.pts.length, cols = U.length
        for(let j = 0; j < rows; j++) for(const u of U)
        {
            const p = this.at(u, j); pos.push(p.x, p.y, p.z); uvs.push(p.x * 0.27, p.s * 0.27); wet.push(p.wet); hollow.push(p.hollow)
        }
        for(let j = 0; j < rows - 1; j++) for(let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; ix.push(a, b, a + 1, a + 1, b, b + 1) }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setAttribute('wet', new THREE.Float32BufferAttribute(wet, 1))
        geo.setAttribute('hollow', new THREE.Float32BufferAttribute(hollow, 1)); geo.setIndex(ix); geo.computeVertexNormals()
        const m = fromLibrary('rock'), w = attribute('wet', 'float'), up = normalWorldGeometry.y
        const blot = texture(this.noises.perlin, uv().mul(0.55)).r, grain = texture(albedo('rock'), uv()).rgb
        const warm = grain.mul(mix(vec3(0.98, 0.72, 0.52), vec3(0.66, 0.52, 0.42), blot)).mul(smoothstep(-0.9, 0.5, attribute('hollow', 'float')).mul(0.75).add(0.4))
        const moss = smoothstep(0.35, 0.85, up.add(blot.sub(0.5).mul(1.1))).mul(float(1).sub(w)).mul(smoothstep(0.05, 0.4, w.add(blot.mul(0.5))))
        m.colorNode = mix(mix(warm, grain.g.mul(vec3(0.42, 0.52, 0.2)).mul(1.15), moss.mul(0.8)), warm.mul(vec3(0.42, 0.46, 0.46)), smoothstep(0.1, 0.9, w.add(blot.sub(0.5).mul(0.5))))
        m.roughnessNode = mix(float(0.95), float(0.34), smoothstep(0.2, 0.9, w))
        m.normalScale.set(1.3, 1.3)
        const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh)
    }

    // Simula un hilo de agua por columna. Devuelve filas de { x, y, z, t (segundos de viaje), v, air (blancura) }
    trace({ push, lift, narrow = 1 })
    {
        const lipRow = this.pts.findIndex(p => p.z > LIP), level = this.level ??= (() => { let y = 0; for(const u of [-1, -0.5, 0, 0.5, 1]) y += this.at(u, lipRow).y / 5; return y + 0.2 })()
        // el labio marca el ancho: hasta donde la roca asoma sobre el agua
        let a = 0, b = 0
        while(a > -3.4 && this.at(a, lipRow).y < level + 0.05) a -= 0.05
        while(b < 3.4 && this.at(b, lipRow).y < level + 0.05) b += 0.05
        const mid = (a + b) / 2, half = (b - a) / 2 * narrow
        const N = 30, K = 64, Z0 = -4.4, S = 0.04, columns = []
        for(let i = 0; i <= N; i++)
        {
            const u = mid + (i / N * 2 - 1) * half, edge = 1 - Math.pow(Math.abs(i / N * 2 - 1), 3)
            // altura máxima de la roca para cada z, sin huecos por debajo
            const bins = Math.ceil((5 - Z0) / S), top = new Float32Array(bins).fill(-9)
            for(let j = this.upper - 2; j < this.pts.length - 1; j++)
            {
                const p = this.at(u, j), q = this.at(u, j + 1), n = Math.max(1, Math.ceil(Math.hypot(q.z - p.z, q.y - p.y) / 0.02))
                for(let k = 0; k <= n; k++) { const c = Math.floor((lerp(p.z, q.z, k / n) - Z0) / S); if(c >= 0 && c < bins) top[c] = Math.max(top[c], lerp(p.y, q.y, k / n)) }
            }
            for(let c = bins - 2; c >= 0; c--) top[c] = Math.max(top[c], top[c + 1])
            const height = (z) => { const f = Math.max(0, Math.min(bins - 1.001, (z - Z0) / S - 0.5)), c = Math.floor(f); return lerp(top[c], top[c + 1], f - c) }
            let z = Z0, y = Math.max(height(Z0) + lift, level + 0.12), vz = push, vy = 0, t = 0, air = 0.08
            const h = lift * (0.35 + 0.65 * edge), path = [], dt = 0.006
            for(let n = 0; n < 3000 && y > POOL - 0.25 && z < 4.8; n++)
            {
                vy -= 9.8 * dt; z += vz * dt; y += vy * dt; t += dt
                const floor = height(z) + h
                let touching = false
                if(y <= floor)
                {
                    const slope = (height(z + 0.05) - height(z - 0.05)) / 0.1, l = Math.hypot(1, slope), tz = 1 / l, ty = slope / l
                    const along = vz * tz + vy * ty, hit = Math.abs(vz * -ty + vy * tz), speed = Math.max(along, hit > 1.5 ? 0.42 * Math.hypot(vz, vy) : 0.9)
                    air = Math.min(1, air + Math.max(0, hit - 0.8) * 0.16)
                    const eased = speed + (3.4 - speed) * dt * 1.4 * (speed > 3.4 ? 1 : 0.25)
                    vz = tz * eased; vy = ty * eased; y = Math.max(y, Math.min(floor, y + 0.05)); touching = hit > 1.5
                }
                const v = Math.hypot(vz, vy); air += ((0.12 + step(1.8, 6.5, v) * 0.75) - air) * dt * 2.2
                path.push({ z, y, t, v, air, hit: touching })
            }
            columns.push({ u, path })
        }
        const first = (c) => c.path[0].t
        const rows = []
        // tramo de arriba: lámina casi plana entre las orillas
        const F = Math.min(this.upper, 48)
        for(let k = 0; k < F; k++)
        {
            const p = this.pts[Math.round(k / F * this.upper)], blend = step(-9, Z0, p.z)
            rows.push(columns.map(({ u, path }, i) => { const wide = lerp((i / N * 2 - 1) * 4.4, u, blend); return { x: this.bend(p.z) + wide * this.spread(p.z), y: lerp(p.y + 0.24 + lift * 0.3, path[0].y, blend), z: p.z, t: first(columns[i]) + (p.z - Z0) / 1.5, v: 1.5, air: 0.1, up: 1 } }))
        }
        const impacts = []
        const falls = columns.map(({ u, path }) =>
        {
            const len = [0]; for(let i = 1; i < path.length; i++) len.push(len[i - 1] + Math.hypot(path[i].z - path[i - 1].z, path[i].y - path[i - 1].y))
            const total = len.at(-1), out = []; let q = 0
            for(let k = 0; k <= K; k++) { const want = k / K * total; while(q < len.length - 2 && len[q + 1] < want) q++; const p = path[q]; out.push({ x: u, y: p.y, z: p.z, t: p.t, v: p.v, air: p.air, up: 0 }) }
            for(let i = 1; i < path.length; i++) if(path[i].hit && !path[i - 1].hit) impacts.push({ x: u, y: path[i].y, z: path[i].z, v: path[i - 1].v })
            const end = path.at(-1); impacts.push({ x: u, y: POOL, z: end.z, v: end.v, pool: true })
            return out
        })
        // suaviza entre columnas: el agua no hace dientes de sierra
        for(let k = 0; k <= K; k++)
        {
            const row = falls.map(c => c[k])
            rows.push(row.map((p, i) => { const l = row[Math.max(0, i - 1)], r = row[Math.min(N, i + 1)], f = (n) => Math.max(n === 'z' ? p.z : -99, (l[n] + p[n] * 2 + r[n]) / 4); return { ...p, z: f('z'), y: f('y'), t: f('t'), air: f('air') } }))
        }
        const pool = impacts.filter(q => q.pool); this.poolZ = Math.max(this.poolZ ?? -9, pool.reduce((s, q) => s + q.z, 0) / pool.length); this.half = Math.max(this.half ?? 0, half)
        return { rows, N, impacts, falls }
    }

    water({ rows, N }, { seed, veil })
    {
        const pos = [], flow = [], extra = [], ix = [], perlin = this.noises.perlin
        rows.forEach(row => row.forEach((p, i) => { pos.push(p.x, p.y, p.z); flow.push(p.x, p.t, p.air, p.up); extra.push(i / N, p.v) }))
        for(let j = 0; j < rows.length - 1; j++) for(let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4)); geo.setAttribute('extra', new THREE.Float32BufferAttribute(extra, 2)); geo.setIndex(ix); geo.computeVertexNormals()
        const f = attribute('flow', 'vec4'), across = f.x, air = f.z, brook = f.w, e = attribute('extra', 'vec2')
        // segundos de viaje menos la hora: el dibujo baja a la velocidad del agua y se estira al acelerar
        const fray = texture(perlin, vec2(across.mul(0.11).add(seed), f.y.mul(0.12).sub(time.mul(0.12)))).r.sub(0.5)
        const run = f.y.sub(time).add(fray.mul(0.55))
        const lumps = texture(perlin, vec2(across.mul(0.2).add(seed), run.mul(0.4))).r
        const ropes = texture(perlin, vec2(across.mul(0.55).add(fray.mul(0.5)).add(seed * 1.7), run.mul(0.62).add(0.3))).r
        const beads = texture(perlin, vec2(across.mul(1.5).add(seed * 2.3), run.mul(1.25))).r
        const strand = texture(perlin, vec2(across.mul(1.15).add(fray.mul(0.35)).add(seed), run.mul(0.1))).r // vetas finas, casi quietas a lo ancho
        const mass = lumps.mul(0.85).add(ropes.mul(0.75)).add(strand.mul(0.35)).add(beads.mul(0.2)).sub(0.58)
        const white = smoothstep(float(0.72).sub(air.mul(0.62)), float(1.08).sub(air.mul(0.5)), mass.add(air.mul(0.12)))

        const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        // los borbotones abultan la lámina de verdad
        const bulge = texture(perlin, vec2(across.mul(0.2).add(seed), f.y.sub(time).mul(0.4))).r.sub(0.45)
        m.positionNode = positionLocal.add(normalLocal.mul(bulge.mul(air).mul(0.34).mul(float(1).sub(brook))))
        const map = rippleNormals(), r1 = texture(map, vec2(across.mul(0.33), run.mul(0.36))).xy.sub(0.5), r2 = texture(map, vec2(across.mul(0.8).add(0.3), run.mul(0.7))).xy.sub(0.5)
        const tilt = r1.add(r2.mul(0.7))
        m.normalNode = transformNormalToView(normalize(normalWorldGeometry.add(vec3(tilt.x.mul(1.1), tilt.y.mul(0.8), tilt.y.mul(0.5)))))
        m.roughnessNode = mix(float(0.12), float(0.75), white)
        const glass = mix(color('#24423f'), color('#7fa9a6'), ropes.mul(0.55).add(air.mul(0.35)))
        const pulse = smoothstep(0.36, 0.78, lumps.mul(0.42).add(ropes.mul(0.4)).add(beads.mul(0.24)))
        m.colorNode = mix(glass, mix(vec3(0.36, 0.5, 0.54), vec3(0.95, 0.98, 1.0), pulse), white)
        m.emissiveNode = vec3(0.8, 0.92, 0.96).mul(white).mul(0.16).mul(day.ambient).mul(pulse.add(0.15))
        const side = e.x.mul(float(1).sub(e.x)).mul(4), ragged = smoothstep(0.0, 0.5, side.add(lumps.sub(0.5).mul(air).mul(1.3)))
        const holes = smoothstep(float(0.16).add(veil), float(0.5).add(veil * 1.6), mass.add(float(1).sub(air).mul(0.32 - veil)))
        m.opacityNode = mix(ragged, float(1), brook).mul(mix(holes, float(0.86), brook)).mul(mix(float(0.7), float(0.97), white))
        const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = veil ? 4 : 3; mesh.receiveShadow = true; mesh.frustumCulled = false
        this.group.add(mesh)
    }

    // gotas: saltan donde el agua rompe y otras se desprenden de la lámina
    spray(inner, outer, count)
    {
        const rand = mulberry32(17), R = (a, b) => a + rand() * (b - a), hits = [...inner.impacts, ...outer.impacts], pool = hits.filter(h => h.pool), ledge = hits.filter(h => !h.pool && h.y > 1)
        const from = [], kick = [], seeds = []
        for(let i = 0; i < count; i++)
        {
            const kind = i % 10, pick = (l) => l[Math.floor(rand() * l.length)]
            if(kind < 5) { const q = pick(pool), up = R(1.8, 4.6); from.push(q.x + R(-0.3, 0.3), POOL, q.z + R(-0.2, 0.5)); kick.push(R(-1.5, 1.5), up, R(-0.3, 2.2)); seeds.push(rand(), up / 4.9) }
            else if(kind < 7 && ledge.length) { const q = pick(ledge), up = R(0.8, 2.6), T = (up + Math.sqrt(up * up + 19.6 * (q.y - POOL))) / 9.8; from.push(q.x, q.y, q.z); kick.push(R(-1, 1), up, R(1.2, 2.6)); seeds.push(rand(), T) }
            else { const c = pick(outer.falls), p = c[Math.floor(R(0.05, 0.6) * c.length)], n = c[Math.min(c.length - 1, c.indexOf(p) + 1)], vy = -Math.min(4, p.v * 0.6) * (n.y < p.y - 0.05 ? 1 : 0), T = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0.2, p.y - POOL))) / 9.8; from.push(p.x, p.y, p.z + 0.1); kick.push(R(-0.35, 0.35), vy, R(1.2, 2.4)); seeds.push(rand(), T) }
        }
        const geo = new THREE.PlaneGeometry(1, 1)
        geo.setAttribute('origin', new THREE.InstancedBufferAttribute(new Float32Array(from), 3)); geo.setAttribute('launch', new THREE.InstancedBufferAttribute(new Float32Array(kick), 3)); geo.setAttribute('dropSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 2))
        const o = attribute('origin', 'vec3'), v = attribute('launch', 'vec3'), s = attribute('dropSeed', 'vec2')
        const turn = time.div(s.y).add(s.x.mul(17)), n = hash(floor(turn).add(s.x.mul(991)).abs().mul(13).floor()), life = fract(turn), t = life.mul(s.y), power = n.mul(0.45).add(0.72)
        const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })
        m.positionNode = o.add(vec3(n.sub(0.5).mul(1.1), 0, 0)).add(vec3(v.x, 0, v.z).mul(t).mul(power)).add(vec3(0, v.y.mul(t).mul(power).sub(t.mul(t).mul(4.9)), 0))
        const speed = v.y.mul(power).sub(t.mul(9.8)).abs(), size = n.mul(0.05).add(0.035)
        m.scaleNode = vec2(size, size.mul(speed.mul(0.32).add(1)))
        m.colorNode = day.ambient.mul(0.8).add(day.shine.mul(0.35))
        m.opacityNode = smoothstep(0.5, 0.12, uv().sub(0.5).length()).mul(smoothstep(0.0, 0.06, life)).mul(smoothstep(1.0, 0.85, life)).mul(0.85)
        const mesh = new THREE.InstancedMesh(geo, m, count); mesh.frustumCulled = false; mesh.renderOrder = 5
        this.drops = mesh; this.group.add(mesh)
        this.ledge = ledge; this.clock = 0
    }

    // piedras sueltas en las orillas del arroyo de arriba
    banks(scene, assets)
    {
        const rand = mulberry32(55), list = []
        for(let k = 0; k < 34; k++)
        {
            const j = Math.floor(rand() * (this.upper - 4)), side = rand() < 0.5 ? -1 : 1, u = side * (2.5 + rand() * 1.9), p = this.at(u, j), s = 0.25 + rand() * 0.6
            list.push({ x: this.x + p.x, z: this.z + p.z, y: p.y - s * 0.3, s, kind: Math.floor(rand() * assets.boulders.length), rot: rand() * 6.28, rand: rand() })
        }
        assets.placeBoulders(scene, list, 120)
    }

    update(dt, camera, vapour, elapsed)
    {
        const d = Math.hypot(camera.position.x - this.x, camera.position.z - this.z)
        this.drops.visible = d < 90
        if(d > 85) return
        // bruma: nace donde rompe el agua y se la lleva el aire
        this.clock = Math.max(-0.5, this.clock - dt)
        for(let burst = 0; this.clock < 0 && burst < 5; burst++)
        {
            this.clock += 0.1
            const R = (a, b) => a + Math.random() * (b - a), low = Math.random() < 0.8 || !this.ledge.length, q = low ? { x: R(-this.half, this.half), y: POOL + 0.1, z: this.poolZ + 0.3 } : this.ledge[Math.floor(Math.random() * this.ledge.length)]
            vapour.emit(this.x + q.x, q.y, this.z + q.z + 0.3, R(-0.8, 0.8), low ? R(0.5, 1.7) : 0.5, R(0.7, 2.2), { soft: true, life: low ? 3.4 : 2, size: low ? 1.7 : 1.0, grow: 1.9, alpha: low ? 0.42 : 0.34, tone: 1.1, drag: 0.3, rise: 0.15, fade: 1.4 })
        }
    }
}
