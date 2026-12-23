import * as THREE from 'three/webgpu'
import { attribute, texture, vec2, vec3, float, time, normalize, smoothstep, mix, sin, uniform, positionWorld, positionLocal, uv, color, abs, instanceIndex, hash, fract, positionView } from 'three/tsl'
import { day } from './daylight.js'
import { RIVER, BANK, FALLS, bedProfile, riverAt } from './river.js'
import { shadeWater, rippleNormals } from './water.js'
import { albedo, fromLibrary } from './materials.js'
import { mulberry32, buildPaths, trackSamples } from './shapes.js'
import { cull } from './Chunks.js'
import { coastZ } from './coast.js'

// El río: superficie que corre aguas abajo, cascada, rocas, puentes, juncos y salpicaduras del jugador.
export class River
{
    constructor({ scene, colliders, assets, noises, sunDirection, wind, mask })
    {
        this.scene = scene
        this.colliders = colliders
        this.noises = noises
        this.sun = day.sun
        this.environment = assets.environment
        this.rand = mulberry32(777)
        this.stones = []
        this.bridges = []
        this.rocks(assets)
        this.surface()
        this.waterfall(assets)
        this.crossings()
        this.reeds(wind)
        this.splashes()
    }

    R(a, b) { return a + this.rand() * (b - a) }

    surface()
    {
        // malla a lo largo del río: across -1..1, depth en metros, s avance; rocks = cercanía a piedras (espuma)
        const across = Array.from({ length: 25 }, (_, k) => k / 12 - 1)
        const position = [], data = [], flow = [], index = []
        const push = (x, z, u, r) =>
        {
            const d = Math.hypot(u) * (r.w + 0.55)
            position.push(x, r.level + 0.0, z)
            let near = 0
            for(const st of this.stones) { const q = Math.hypot(st.x - x, st.z - z) - st.r; if(q < 1.1) near = Math.max(near, 1 - Math.max(0, q) / 1.1) }
            data.push(Math.max(0, r.level - bedProfile(Math.min(d, r.w + 0.5), r)), near)
            flow.push(u * r.w, r.s, r.tx, r.tz)
        }
        const first = RIVER[0], rows = []
        for(let k = 8; k > 0; k--)
        {
            const back = k / 8 * (first.w + 0.5), half = Math.sqrt(Math.max(0, (first.w + 0.5) ** 2 - back ** 2)) / (first.w + 0.55)
            for(const u of across)
            {
                const lx = u * half * (first.w + 0.55), x = first.x - first.tz * lx - first.tx * back, z = first.z + first.tx * lx - first.tz * back
                push(x, z, Math.min(1, Math.hypot(lx, back) / (first.w + 0.55)), first); flow[flow.length - 4] = lx; flow[flow.length - 3] = -back
            }
        }
        for(const r of RIVER)
        {
            if(r.z > coastZ(r.x) + 6) break
            for(const u of across) push(r.x - r.tz * u * (r.w + 0.55), r.z + r.tx * u * (r.w + 0.55), u, r)
        }
        const n = across.length, count = position.length / 3 / n
        for(let j = 0; j < count - 1; j++) for(let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; index.push(a, b, a + 1, a + 1, b, b + 1) }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setAttribute('water', new THREE.Float32BufferAttribute(data, 2))
        g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4))
        g.setIndex(index); g.computeVertexNormals()
        if(g.attributes.normal.getY(9 * n + 5) < 0) g.setIndex(index.reverse())

        const map = rippleNormals(), perlin = this.noises.perlin
        const water = attribute('water', 'vec2'), f = attribute('flow', 'vec4')
        const depth = water.x, rock = water.y
        const along = vec2(f.x, f.y), dir = f.zw
        // rizos estirados con la corriente: dos capas a distinta velocidad y una de remolinos lentos
        const speed = float(1.15).sub(smoothstep(0.2, 0.0, depth).mul(0.5))
        const lay = (k, stretch, v, off) => texture(map, vec2(along.x.mul(k), along.y.mul(k * stretch).sub(time.mul(v * k * stretch))).add(off)).xy.sub(0.5)
        const swirl = texture(perlin, vec2(along.x.mul(0.16), along.y.mul(0.05).sub(time.mul(0.05)))).r.sub(0.5)
        const n2 = lay(0.16, 0.5, 1.5, 0).mul(0.5).add(lay(0.43, 0.62, 1.05, 0.4).mul(0.45)).add(lay(1.1, 0.7, 0.9, 0.13).mul(0.22)).add(swirl.mul(0.25))
        const strength = mix(float(0.24), float(0.75), rock).mul(speed)
        // del sistema del río (a través, a lo largo) al mundo
        const tilt = vec2(n2.x.mul(dir.y.negate()).add(n2.y.mul(dir.x)), n2.x.mul(dir.x).add(n2.y.mul(dir.y))).mul(strength)
        const normal = normalize(vec3(tilt.x.negate(), 1, tilt.y.negate()))

        const pebbles = albedo('pebbles'), sand = albedo('ground_path')
        const bed = (p) =>
        {
            const stones = texture(pebbles, p.mul(0.42)).rgb.mul(texture(pebbles, p.mul(0.13)).g.add(0.55))
            return mix(stones.mul(0.85), texture(sand, p.mul(0.5)).rgb.mul(0.5), smoothstep(0.35, 0.05, depth).mul(0.6))
        }
        // espuma: en las orillas, tras las piedras y en vetas que arrastra la corriente
        const streak = texture(perlin, vec2(along.x.mul(0.9), along.y.mul(0.16).sub(time.mul(0.2)))).r
        const fall = smoothstep(8.5, 2.5, positionWorld.xz.sub(vec2(FALLS.x, FALLS.z)).length())
        const drift = swirl.mul(1.6)
        const cells = (k, v) => // hilos de espuma: donde se cruzan dos ruidos que corren a distinto paso
            smoothstep(0.17, 0.0, texture(perlin, vec2(along.x.mul(k), along.y.mul(k * 0.7).sub(time.mul(v))).add(drift)).r.sub(texture(perlin, vec2(along.x.mul(k * 1.13).add(0.37), along.y.mul(k * 0.8).sub(time.mul(v * 0.8))).sub(drift)).r).abs())
        const web = cells(0.55, 0.42).mul(0.6).add(cells(1.45, 1.1).mul(0.55))
        const amount = rock.mul(rock).mul(0.72).add(fall.mul(0.8)).add(smoothstep(0.14, 0.0, depth).mul(0.24)).add(smoothstep(0.58, 0.8, streak).mul(0.2)).clamp(0, 1)
        const foam = smoothstep(float(1.02).sub(amount), float(1.5).sub(amount.mul(0.85)), web.add(streak.mul(0.35))).mul(smoothstep(0.1, 0.42, amount))
        const froth = foam
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        material.colorNode = shadeWater({
            normal, depth, bed, absorb: [0.72, 0.31, 0.4], scatter: color('#33503f'), foam: froth.mul(0.9),
            sunDirection: this.sun, environment: this.environment, banks: float(0.85), causticScale: 0.3,
        })
        material.opacityNode = smoothstep(0.0, 0.16, depth).mul(0.93).max(foam.mul(0.85).mul(smoothstep(0.0, 0.05, depth)))
        const mesh = new THREE.Mesh(g, material)
        mesh.renderOrder = 2
        this.scene.add(mesh)
    }

    // piedras en el cauce y en las orillas
    rocks(assets)
    {
        const spots = []
        for(let k = 0; k < 330; k++)
        {
            const r = RIVER[Math.floor(this.rand() * (RIVER.length - 22))]
            const inside = k % 3 === 0
            const off = (inside ? this.R(0.1, 0.85) * r.w : r.w + this.R(-0.3, 1.9)) * (this.rand() < 0.5 ? -1 : 1)
            const s = inside ? this.R(0.3, 1.0) : this.R(0.18, 0.75)
            const x = r.x - r.tz * off + this.R(-1, 1), z = r.z + r.tx * off + this.R(-1, 1)
            const at = riverAt(x, z); if(!at) continue
            spots.push({ x, z, y: bedProfile(at.d, at) - 0.12 * s, s: inside && this.rand() < 0.3 ? s * 1.6 : s, wet: at.d < at.w, kind: Math.floor(this.rand() * assets.boulders.length), rot: this.R(0, 6.28), rand: this.rand() })
        }
        const blocked = [...trackSamples(3).map(p => ({ x: p.x, z: p.z, r: 3 })), ...buildPaths().flatMap(p => p.points.map(([x, z]) => ({ x, z, r: 2.6 })))]
        const list = spots.filter(p => blocked.every(b => Math.hypot(b.x - p.x, b.z - p.z) > b.r + p.s))
        assets.placeBoulders(this.scene, list, 46)
        for(const p of list) if(p.s > 0.42)
        {
            const r = p.s * 0.62
            this.colliders.circles.push({ x: p.x, z: p.z, r })
            if(p.wet && p.y + p.s * 1.05 * (0.8 + p.rand * 0.5) > riverAt(p.x, p.z).level + 0.12) this.stones.push({ x: p.x, z: p.z, r: r * 0.9 }) // las hundidas no hacen espuma
        }
    }

    waterfall(assets)
    {
        const { x, z } = FALLS, H = 11
        const g = new THREE.Group(); g.position.set(x, 0, z - 2.2); this.scene.add(g)
        // paredón de roca: caras escaneadas a los lados y detrás
        assets.placeCliff(g, H)
        // el agua baja en dos saltos: rompe en una repisa y se abre en hebras
        const perlin = this.noises.perlin
        const sheet = ({ width, top, bottom, z0, out, off = 0, spread = 0.2, seed, veil = 0 }) =>
        {
            const rows = 24, cols = 22, pos = [], uvs = [], ix = [], drop = top - bottom
            for(let j = 0; j <= rows; j++) for(let i = 0; i <= cols; i++)
            {
                const t = j / rows, u = i / cols - 0.5, lip = Math.min(1, t * 5)
                // el borde de arriba no es recto: el agua sale por los huecos entre las piedras
                const edge = Math.sin(u * 13 + seed * 3) * 0.16 + Math.sin(u * 29 + seed) * 0.07
                pos.push(u * width * (1 + t * spread) + off + Math.sin(t * 3 + seed) * 0.12, top + edge * (1 - t) - Math.pow(Math.max(0, t - 0.05) / 0.95, 1.3) * drop,
                    z0 - 1.1 + lip * 0.8 + Math.sqrt(t) * out + Math.cos(u * 17 + seed) * 0.16 * lip + Math.cos(u * 41 + seed * 5) * 0.06)
                uvs.push(i / cols, t)
            }
            for(let j = 0; j < rows; j++) for(let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; ix.push(a, b, a + 1, a + 1, b, b + 1) }
            const geo = new THREE.BufferGeometry()
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(ix); geo.computeVertexNormals()
            const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.3 })
            const c = uv(), metres = c.y.mul(drop), across = c.x.mul(width)
            // al caer, el agua acelera: el dibujo se estira y corre más abajo
            const fallen = metres.mul(float(1).sub(c.y.mul(0.35)))
            const wobble = texture(perlin, vec2(across.mul(0.09).add(seed), fallen.mul(0.05).sub(time.mul(0.35)))).r.sub(0.5).mul(0.22)
            const ropes = texture(perlin, vec2(across.mul(0.2).add(wobble).add(seed), fallen.mul(0.045).sub(time.mul(0.42)))).r
            const strands = texture(perlin, vec2(across.mul(0.72).add(wobble).add(seed * 1.7), fallen.mul(0.075).sub(time.mul(0.7)))).r
            const spray = texture(perlin, vec2(across.mul(1.7).add(seed * 2.3), fallen.mul(0.5).sub(time.mul(2.1)))).r
            const body = ropes.mul(0.75).add(strands.mul(0.6)), white = smoothstep(0.52, 0.86, body.add(spray.mul(0.28)).add(c.y.mul(0.1)).sub(0.12))
            const glassy = mix(color('#4d7473'), color('#a9c6c6'), strands)
            m.colorNode = mix(glassy, color('#eef5f6').mul(spray.mul(0.35).add(0.75)), white)
            m.emissiveNode = color('#dfeef2').mul(white).mul(0.1).mul(day.ambient)
            // los lados se deshilachan en vez de cortarse en línea recta
            const side = c.x.mul(float(1).sub(c.x)).mul(4), ragged = smoothstep(0.02, 0.6, side.add(ropes.sub(0.55).mul(1.5)))
            const gaps = smoothstep(0.42, 0.68, body.add(float(1).sub(c.y).mul(0.2)).add(spray.mul(0.12)).sub(veil))
            m.opacityNode = gaps.mul(0.78).add(0.12).mul(ragged).mul(smoothstep(0.0, 0.05, c.y)).mul(mix(float(0.72), float(0.96), white))
            const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = 3; mesh.receiveShadow = true
            g.add(mesh)
        }
        const lip = H - 1.75
        sheet({ width: 4.6, top: lip, bottom: 3.7, z0: -0.7, out: 0.9, seed: 0.3 })
        sheet({ width: 3.0, top: lip + 0.08, bottom: 3.6, z0: -0.5, out: 1.35, off: -0.5, seed: 4.1, veil: 0.08 })
        sheet({ width: 5.6, top: 3.95, bottom: -0.55, z0: 0.75, out: 1.0, spread: 0.12, seed: 2.6 })
        sheet({ width: 3.6, top: 4.0, bottom: -0.55, z0: 1.0, out: 1.45, off: 0.5, spread: 0.2, seed: 6.4, veil: 0.07 })
        sheet({ width: 0.9, top: lip - 0.3, bottom: -0.5, z0: -0.4, out: 1.5, off: 4.0, spread: 0.7, seed: 7.7, veil: 0.05 })
        // el arroyo que llega por arriba, entre piedras
        const brook = new THREE.PlaneGeometry(4.4, 13, 10, 20); brook.rotateX(-Math.PI / 2)
        const bp = brook.attributes.position
        for(let i = 0; i < bp.count; i++) { const t = (6.5 - bp.getZ(i)) / 13; bp.setX(i, bp.getX(i) * (1 - t * 0.35) + Math.sin(t * 3.4) * 1.7); bp.setY(i, t * 0.55) }
        brook.computeVertexNormals()
        const bm = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.18 })
        const ru = texture(perlin, vec2(uv().x.mul(1.4), uv().y.mul(0.9).add(time.mul(0.11)))).r.mul(0.6).add(texture(perlin, vec2(uv().x.mul(3.4), uv().y.mul(3).add(time.mul(0.3)))).r.mul(0.5))
        bm.colorNode = mix(color('#2f4c4c'), color('#e8f1f2'), smoothstep(0.62, 0.86, ru.add(smoothstep(0.25, 0.0, uv().y).mul(0.14))))
        bm.opacityNode = smoothstep(0.0, 0.14, uv().x).mul(smoothstep(1.0, 0.86, uv().x)).mul(smoothstep(1.0, 0.8, uv().y)).mul(0.92)
        const stream = new THREE.Mesh(brook, bm); stream.position.set(0, lip + 0.02, -8.0); stream.renderOrder = 2; stream.receiveShadow = true; g.add(stream)
        // neblina al pie
        const mist = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        const id = float(instanceIndex), life = fract(time.mul(0.16).add(hash(id)))
        const spread = hash(id.add(31)).sub(0.5)
        const centre = vec3(spread.mul(8.5), life.mul(3.2).add(smoothstep(0.7, 0.71, hash(id.add(13))).mul(3.6)).add(0.1), hash(id.add(77)).mul(3.2).add(1.4).add(life.mul(2.4)))
        const quad = new THREE.PlaneGeometry(1, 1)
        const sprite = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false })
        sprite.positionNode = centre
        sprite.scaleNode = life.mul(3.2).add(1.4)
        const puff = smoothstep(0.5, 0.05, uv().sub(0.5).length())
        sprite.colorNode = color('#eef5f6').mul(day.ambient)
        sprite.opacityNode = puff.mul(sin(life.mul(3.14159))).mul(0.2)
        const cloud = new THREE.InstancedMesh(quad, sprite, 34); cloud.frustumCulled = false; cloud.renderOrder = 4
        g.add(cloud)
        cull([{ x, z }], [cloud], 90)
        for(const dx of [-11, -5.5, 0, 5.5, 11]) this.colliders.circles.push({ x: x + dx, z: z - 5.5, r: 4 })
        this.falls = new THREE.Vector3(x, 2, z)
    }

    // puentes: de piedra en la carretera del oeste, de madera en la del norte y vigas de hierro bajo la vía
    crossings()
    {
        const roads = [], seen = []
        for(const path of buildPaths())
        {
            let entry = null
            path.points.forEach(([x, z], i) =>
            {
                const r = riverAt(x, z), inside = r && r.d < r.w + BANK
                if(inside && !entry) entry = i
                if(!inside && entry)
                {
                    const a = path.points[entry - 1], b = path.points[i], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
                    if(seen.every(q => Math.hypot(q[0] - m[0], q[1] - m[1]) > 8)) { seen.push(m); roads.push({ a, b, m }) }
                    entry = null
                }
            })
        }
        roads.forEach((road, k) => this.bridge(road, k === 0))
        // vía
        const track = trackSamples(0.5)
        let start = null
        track.forEach((p, i) =>
        {
            const r = riverAt(p.x, p.z), inside = r && r.d < r.w + BANK
            if(inside && !start) start = p
            if(!inside && start) { this.railBridge(start, track[i - 1]); start = null }
        })
    }

    bridge({ a, b }, stone)
    {
        const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) + 3.2, yaw = Math.atan2(dx, dz)
        const cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, half = stone ? 1.9 : 1.5, rise = stone ? 0.75 : 0.42
        const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = yaw; this.scene.add(g)
        const height = (t) => rise * (1 - (2 * t - 1) ** 2) + 0.04 // t 0..1 a lo largo
        const boxes = new Map()
        const box = (name, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) =>
        {
            const geo = new THREE.BoxGeometry(sx, sy, sz)
            // la textura va en metros y cada pieza cae en un trozo distinto
            const u = geo.attributes.uv, n = geo.attributes.normal, o = [this.rand(), this.rand()]
            for(let i = 0; i < u.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; u.setXY(i, u.getX(i) * (ax ? sz : sx) * 0.7 + o[0], u.getY(i) * (ay ? sz : sy) * 0.7 + o[1]) }
            geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)))
            if(!boxes.has(name)) boxes.set(name, []); boxes.get(name).push(geo)
        }
        if(stone)
        {
            const span = L - 3.6, n = 26
            // bóveda de dovelas, a los dos lados y por dentro
            for(let k = 0; k < n; k++)
            {
                const an = Math.PI * (k + 0.5) / n, y = -0.75 + Math.sin(an) * (rise + 0.42), z = -Math.cos(an) * span / 2
                const tilt = Math.atan2(Math.cos(an) * (rise + 0.42), Math.sin(an) * span / 2)
                box('stone', half * 2 + 0.14, 0.3, span * Math.PI / 2 / n * (0.62 + 0.38 * Math.sin(an)) + 0.02, 0, y, z, -tilt)
            }
            // tímpanos de sillares y pretil
            for(const s of [-1, 1])
                for(let k = 0; k < Math.round(L / 0.55); k++)
                {
                    const z = -L / 2 + (k + 0.5) * L / Math.round(L / 0.55), t = z / L + 0.5, top = height(t), w = L / Math.round(L / 0.55) - 0.025
                    const inner = Math.abs(z) < span / 2 ? -0.75 + Math.sqrt(1 - (2 * z / span) ** 2) * (rise + 0.42) + 0.1 : -1.0
                    if(top - inner > 0.08) box('stone', 0.34, top - inner, w, s * (half - 0.12), (top + inner) / 2, z)
                    for(let row = 0; row < 2; row++) box('stone', 0.3 + this.R(0, 0.03), 0.29, w * this.R(0.93, 1), s * (half - 0.12), top + 0.15 + row * 0.3, z + (row % 2 ? w * 0.3 : 0), 0, this.R(-0.02, 0.02))
                    box('flag', 0.42, 0.1, w + 0.01, s * (half - 0.12), top + 0.65, z)
                }
            for(let k = 0; k < Math.round(L / 0.4); k++)
            {
                const n2 = Math.round(L / 0.4), z = -L / 2 + (k + 0.5) * L / n2, t = z / L + 0.5, slope = -(height(t + 0.01) - height(t - 0.01)) / (0.02 * L)
                for(let i = 0; i < 6; i++) box('flag', (half * 2 - 0.55) / 6 - 0.02, 0.12, L / n2 - 0.02, -half + 0.28 + (i + 0.5) * (half * 2 - 0.55) / 6, height(t) - 0.05 + this.R(-0.008, 0.008), z + this.R(-0.01, 0.01), Math.atan(slope), this.R(-0.03, 0.03))
            }
            for(const s of [-1, 1]) for(const e of [-1, 1]) { box('stone', 0.6, 1.15, 0.6, s * (half - 0.12), 0.5, e * (L / 2 + 0.05)); box('flag', 0.74, 0.14, 0.74, s * (half - 0.12), 1.14, e * (L / 2 + 0.05)) }
        }
        else
        {
            for(const s of [-1, 1])
                for(let k = 0; k < 12; k++) { const z = -L / 2 + (k + 0.5) * L / 12, t = z / L + 0.5; box('log_side', 0.24, 0.3, L / 12 + 0.03, s * (half - 0.35), height(t) - 0.24, z, -Math.atan((height(t + 0.01) - height(t - 0.01)) / (0.02 * L))) }
            const n = Math.round(L / 0.2)
            for(let k = 0; k < n; k++) { const z = -L / 2 + (k + 0.5) * L / n, t = z / L + 0.5; box('drift', half * 2 + this.R(-0.05, 0.08), 0.07, L / n - 0.018, this.R(-0.02, 0.02), height(t) - 0.035, z, -Math.atan((height(t + 0.01) - height(t - 0.01)) / (0.02 * L)), this.R(-0.012, 0.012)) }
            for(const s of [-1, 1])
            {
                const posts = 7
                for(let k = 0; k <= posts; k++) { const t = k / posts, z = (t - 0.5) * (L - 0.3); box('log_side', 0.13, 1.35, 0.13, s * (half - 0.02), height(t) + 0.42, z, 0, 0, this.R(-0.02, 0.02)) }
                for(let k = 0; k < posts; k++)
                {
                    const t0 = k / posts, t1 = (k + 1) / posts, z0 = (t0 - 0.5) * (L - 0.3), z1 = (t1 - 0.5) * (L - 0.3), h0 = height(t0), h1 = height(t1), len = Math.hypot(z1 - z0, h1 - h0), tilt = -Math.atan2(h1 - h0, z1 - z0)
                    box('drift', 0.07, 0.11, len + 0.08, s * (half + 0.01), (h0 + h1) / 2 + 1.0, (z0 + z1) / 2, tilt)
                    box('drift', 0.05, 0.08, len, s * (half - 0.0), (h0 + h1) / 2 + 0.55, (z0 + z1) / 2, tilt)
                }
            }
            for(const z of [-L * 0.22, L * 0.22]) for(const s of [-1, 1]) box('log_side', 0.24, 2.4, 0.24, s * (half - 0.35), -0.9, z, 0, 0, s * 0.05)
        }
        this.finish(g, boxes)
        cull([{ x: cx, z: cz }], [g], 170)
        this.bridges.push({ x: cx, z: cz, yaw, half, length: L, height })
        const cos = Math.cos(yaw), sin2 = Math.sin(yaw)
        for(const s of [-1, 1]) { const off = s * (half - (stone ? 0.12 : 0.02)); this.colliders.boxes.push({ x: cx + off * cos, z: cz - off * sin2, hw: stone ? 0.17 : 0.07, hd: L / 2, rot: yaw }) }
    }

    railBridge(a, b)
    {
        const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) + 2.4, yaw = Math.atan2(dx, dz), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2
        const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = yaw; this.scene.add(g)
        const boxes = new Map()
        const box = (name, sx, sy, sz, x, y, z, rx = 0) =>
        {
            const geo = new THREE.BoxGeometry(sx, sy, sz); const u = geo.attributes.uv, n = geo.attributes.normal, o = this.rand()
            for(let i = 0; i < u.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; u.setXY(i, u.getX(i) * (ax ? sz : sx) * 0.6 + o, u.getY(i) * (ay ? sz : sy) * 0.6 + o) }
            geo.rotateX(rx); geo.translate(x, y, z)
            if(!boxes.has(name)) boxes.set(name, []); boxes.get(name).push(geo)
        }
        // estribos y pila de sillares, tablero y vigas roblonadas con celosía
        for(const z of [-L / 2 + 0.9, L / 2 - 0.9]) for(let r = 0; r < 5; r++) for(let k = 0; k < 5; k++) box('stone', 0.82, 0.31, 1.5, -1.7 + k * 0.85 + (r % 2) * 0.05, -1.45 + r * 0.32, z)
        box('rust', 3.2, 0.1, L, 0, -0.06, 0)
        for(const s of [-1, 1])
        {
            box('rust', 0.12, 0.62, L, s * 1.72, 0.12, 0); box('iron', 0.3, 0.05, L, s * 1.72, 0.45, 0); box('iron', 0.3, 0.05, L, s * 1.72, -0.2, 0)
            for(let k = 0; k <= Math.round(L / 0.7); k++) box('iron', 0.2, 0.6, 0.05, s * 1.72, 0.12, -L / 2 + k * L / Math.round(L / 0.7))
            for(let k = 0; k <= Math.round(L / 2.3); k++) box('iron', 0.05, 0.95, 0.05, s * 1.74, 0.92, -L / 2 + 0.1 + k * (L - 0.2) / Math.round(L / 2.3))
            for(const y of [0.95, 1.36]) box('iron', 0.035, 0.035, L, s * 1.74, y, 0)
            const cos = Math.cos(yaw), sn = Math.sin(yaw)
            this.colliders.boxes.push({ x: cx + s * 1.72 * cos, z: cz - s * 1.72 * sn, hw: 0.15, hd: L / 2, rot: yaw })
        }
        this.finish(g, boxes)
        cull([{ x: cx, z: cz }], [g], 170)
        this.bridges.push({ x: cx, z: cz, yaw, half: 1.7, length: L, height: () => 0 })
    }

    finish(group, boxes)
    {
        for(const [name, list] of boxes)
        {
            const position = [], normal = [], uvs = [], index = []
            for(const geo of list)
            {
                const base = position.length / 3
                position.push(...geo.attributes.position.array); normal.push(...geo.attributes.normal.array); uvs.push(...geo.attributes.uv.array)
                for(const i of geo.index.array) index.push(base + i)
            }
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index)
            const mesh = new THREE.Mesh(g, fromLibrary(name)); mesh.castShadow = mesh.receiveShadow = true
            group.add(mesh)
        }
    }

    // altura del tablero si (x, z) está sobre un puente; null si no
    deck(x, z)
    {
        for(const b of this.bridges)
        {
            const dx = x - b.x, dz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw)
            const across = dx * c - dz * s, along = dx * s + dz * c
            if(Math.abs(across) < b.half + 0.1 && Math.abs(along) < b.length / 2) return Math.max(0, b.height(along / b.length + 0.5))
        }
        return null
    }

    // juncos y espadañas en las orillas, mecidos por el viento del juego
    reeds(wind)
    {
        const geo = new THREE.BufferGeometry(), pos = [], col = [], ix = [], lift = []
        const blades = 15
        for(let b = 0; b < blades; b++)
        {
            const a = b * 2.4, r = 0.06 + (b % 5) * 0.05, h = 0.85 + (b * 7 % 5) * 0.16, lean = 0.14 + (b % 4) * 0.09, w = 0.017
            const cattail = b % 5 === 0
            const base = pos.length / 3, dx = Math.cos(a), dz = Math.sin(a)
            for(let k = 0; k <= 4; k++)
            {
                const t = k / 4, out = r + lean * t * t, half = w * (1 - t * 0.85)
                for(const s of [-1, 1]) { pos.push(dx * out - dz * half * s, h * t, dz * out + dx * half * s); col.push(0.23 + t * 0.2, 0.33 + t * 0.17, 0.12 + t * 0.07); lift.push(t) }
                if(k) ix.push(base + k * 2 - 2, base + k * 2 - 1, base + k * 2, base + k * 2 - 1, base + k * 2 + 1, base + k * 2)
            }
            if(cattail)
            {
                const c = pos.length / 3, ox = dx * (r + lean * 0.9), oz = dz * (r + lean * 0.9)
                for(let k = 0; k <= 3; k++) for(let i = 0; i < 6; i++) { const q = i / 6 * 6.283, rr = k % 3 ? 0.03 : 0.012; pos.push(ox + Math.cos(q) * rr, h * 0.98 + [0, 0.03, 0.2, 0.23][k], oz + Math.sin(q) * rr); col.push(0.24, 0.13, 0.06); lift.push(1) }
                for(let k = 0; k < 3; k++) for(let i = 0; i < 6; i++) { const p = c + k * 6 + i, q = c + k * 6 + (i + 1) % 6; ix.push(p, q, p + 6, q, q + 6, p + 6) }
            }
        }
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 1)); geo.setIndex(ix); geo.computeVertexNormals()
        const items = []
        for(let k = 0; k < 620; k++)
        {
            const r = RIVER[6 + Math.floor(this.rand() * (RIVER.length - 40))]
            if(Math.sin(r.s * 0.13) + Math.sin(r.s * 0.041 + 2) < 0.15) continue // en matas, no por toda la orilla
            const off = (r.w + this.R(-0.55, 0.5)) * (this.rand() < 0.5 ? -1 : 1), x = r.x - r.tz * off, z = r.z + r.tx * off
            if(this.bridges.some(b => Math.hypot(b.x - x, b.z - z) < 7.5)) continue
            const at = riverAt(x, z); items.push({ x, z, y: bedProfile(at.d, at) - 0.03, s: this.R(0.7, 1.35), a: this.R(0, 6.28) })
        }
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 })
        const offset = attribute('instOffset', 'vec2'), w = wind.offsetNode(offset), t = attribute('lift', 'float')
        material.positionNode = positionLocal.add(vec3(w.x, 0, w.y).mul(t.mul(t)).mul(0.55))
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
        const groups = new Map()
        for(const it of items) { const k = Math.floor(it.z / 40); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(it) }
        for(const list of groups.values())
        {
            const own = geo.clone(), offsets = new Float32Array(list.length * 2)
            const mesh = new THREE.InstancedMesh(own, material, list.length)
            list.forEach((it, i) => { m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.a), new THREE.Vector3(it.s, it.s, it.s)); mesh.setMatrixAt(i, m); offsets[i * 2] = it.x; offsets[i * 2 + 1] = it.z })
            own.setAttribute('instOffset', new THREE.InstancedBufferAttribute(offsets, 2))
            mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere()
            this.scene.add(mesh); cull(list, [mesh], 60)
        }
    }

    // gotas y ondas al vadear
    splashes()
    {
        this.drops = []
        const geometry = new THREE.IcosahedronGeometry(0.028, 0), material = new THREE.MeshStandardNodeMaterial({ color: '#dff1f5', roughness: 0.1, transparent: true, opacity: 0.8 })
        this.dropMesh = new THREE.InstancedMesh(geometry, material, 60); this.dropMesh.frustumCulled = false; this.dropMesh.count = 0
        this.scene.add(this.dropMesh)
        const ring = new THREE.RingGeometry(0.82, 1, 28); ring.rotateX(-Math.PI / 2)
        this.rings = Array.from({ length: 7 }, () =>
        {
            const mesh = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#eaf6f7', transparent: true, opacity: 0, depthWrite: false }))
            mesh.renderOrder = 3; mesh.visible = false; this.scene.add(mesh); return { mesh, age: 9 }
        })
        this.stepped = 0
    }

    // devuelve la profundidad de agua en la que está el jugador
    wading(position)
    {
        if(this.deck(position.x, position.z) !== null) return 0
        const r = riverAt(position.x, position.z, 16)
        return r && r.d < r.w + 0.3 ? Math.max(0, r.level - position.y) : 0
    }

    update(dt, player)
    {
        const deep = this.wading(player.position), p = player.position
        if(deep > 0.04 && player.speed > 0.4)
        {
            this.stepped += dt * player.speed
            if(this.stepped > 0.55)
            {
                this.stepped = 0
                const level = p.y + deep
                const ring = this.rings.reduce((a, b) => a.age > b.age ? a : b); ring.age = 0; ring.mesh.position.set(p.x, level + 0.015, p.z)
                for(let i = 0; i < 9 && this.drops.length < 60; i++) this.drops.push({ p: new THREE.Vector3(p.x, level, p.z), v: new THREE.Vector3((Math.random() - 0.5) * 2.4 + player.velocity.x * 0.35, 1 + Math.random() * 1.9, (Math.random() - 0.5) * 2.4 + player.velocity.z * 0.35), level })
            }
        }
        for(const r of this.rings)
        {
            r.age += dt; r.mesh.visible = r.age < 1.5
            r.mesh.scale.setScalar(0.25 + r.age * 1.15); r.mesh.material.opacity = 0.38 * (1 - r.age / 1.5)
        }
        this.drops = this.drops.filter(d => { d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt); return d.p.y > d.level })
        const m = new THREE.Matrix4()
        this.drops.forEach((d, i) => this.dropMesh.setMatrixAt(i, m.makeTranslation(d.p.x, d.p.y, d.p.z)))
        this.dropMesh.count = this.drops.length
        if(this.drops.length) this.dropMesh.instanceMatrix.needsUpdate = true
    }
}
