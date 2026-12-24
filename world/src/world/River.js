import * as THREE from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { tread } from '../engine/Tread.js'
import { attribute, texture, vec2, vec3, float, time, normalize, smoothstep, mix, sin, uniform, positionWorld, positionLocal, uv, color, abs, instanceIndex, hash, fract, positionView, pow } from 'three/tsl'
import { day } from './daylight.js'
import { RIVER, RIVERS, BANK, FALLS, bedProfile, riverAt } from './river.js'
import { shadeWater, rippleNormals, foamLace } from './water.js'
import { albedo, fromLibrary } from './materials.js'
import { mulberry32, buildPaths, trackSamples } from './shapes.js'
import { Falls } from './Falls.js'
import { cull } from './Chunks.js'
import { waterAt } from './wild.js'
import { coastZ } from './coast.js'
import { LAKE_JETTY } from '../config.js'

// El río: superficie que corre aguas abajo, cascada, rocas, puentes, juncos y salpicaduras del jugador.
export class River
{
    constructor({ scene, colliders, assets, noises, sunDirection, wind, mask, detail = 200 })
    {
        this.scene = scene
        this.colliders = colliders
        this.noises = noises
        this.sun = day.sun
        this.environment = assets.environment
        this.rand = mulberry32(777)
        this.stones = []
        this.detail = detail
        this.bridges = []
        this.rocks(assets)
        this.waterfall(assets)
        this.surface()
        this.crossings()
        this.bridges.push({ x: LAKE_JETTY.x + LAKE_JETTY.length / 2, z: LAKE_JETTY.z, yaw: Math.PI / 2, half: 1.15, length: LAKE_JETTY.length, height: () => 0.34 })
        this.reeds(wind)
        this.splashes()
        this.flotsam()
    }

    R(a, b) { return a + this.rand() * (b - a) }

    surface() { const material = this.waterMaterial(); for(const line of RIVERS) this.sheet(line, material) }

    sheet(RIVER, material)
    {
        // malla a lo largo del río: across -1..1, depth en metros, s avance; rocks = cercanía a piedras (espuma)
        const across = RIVER[0].line ? Array.from({ length: 41 }, (_, k) => { const u = k / 20 - 1; return Math.sign(u) * Math.pow(Math.abs(u), 0.7) }) : Array.from({ length: 33 }, (_, k) => k / 16 - 1)
        const position = [], data = [], flow = [], index = []
        const push = (x, z, u, r) =>
        {
            const d = Math.hypot(u) * (r.w + 0.55)
            position.push(x, r.level + 0.0, z)
            let near = 0
            for(const st of this.stones)
            {
                const ex = x - st.x, ez = z - st.z; if(Math.abs(ex) > 7 || Math.abs(ez) > 7) continue
                const q = Math.hypot(ex, ez) - st.r; if(q < 0.8) near = Math.max(near, 1 - Math.max(0, q) / 0.8)
                // estela: dos bigotes que se abren aguas abajo
                const down = ex * r.tx + ez * r.tz, off = Math.abs(ez * r.tx - ex * r.tz), arm = st.r * 0.85 + down * 0.2
                if(down > 0 && down < 5.5) near = Math.max(near, (1 - down / 5.5) * 0.8 * Math.max(0, 1 - Math.abs(off - arm) / (0.28 + down * 0.07)))
            }
            data.push(Math.max(0, r.level - bedProfile(Math.min(d, r.w + 0.5), r)), near, r.still ?? 0)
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
        for(let i = 0; i < RIVER.length - 1; i++)
        {
            const a = RIVER[i], b = RIVER[i + 1]
            if(a.z > coastZ(a.x) + 6) break
            for(let k = 0; k < 4; k++)
            {
                const t = k / 4, r = {}; for(const n in a) r[n] = a[n] + (b[n] - a[n]) * t
                for(const u of across) push(r.x - r.tz * u * (r.w + 0.55), r.z + r.tx * u * (r.w + 0.55), u, r)
            }
        }
        const n = across.length, count = position.length / 3 / n
        for(let j = 0; j < count - 1; j++) for(let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; index.push(a, b, a + 1, a + 1, b, b + 1) }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setAttribute('water', new THREE.Float32BufferAttribute(data, 3))
        g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 4))
        g.setIndex(index); g.computeVertexNormals()
        if(g.attributes.normal.getY(9 * n + 5) < 0) g.setIndex(index.reverse())
        const mesh = new THREE.Mesh(g, material)
        mesh.renderOrder = 2
        this.scene.add(mesh)
    }

    waterMaterial()
    {

        const map = rippleNormals(), perlin = this.noises.perlin
        const water = attribute('water', 'vec3'), still = water.z, f = attribute('flow', 'vec4')
        const depth = water.x, rock = water.y
        const along = vec2(f.x, f.y), dir = f.zw
        // rizos que bajan con la corriente: tres tamaños, más rápidos por el centro del cauce
        const middle = smoothstep(0.15, 0.8, depth), away = positionWorld.xz.sub(vec2(FALLS.x, this.fallsRig.z + this.fallsRig.poolZ + 0.15))
        const reach = vec2(away.x.abs().sub(this.fallsRig.half * 0.8).max(0).mul(away.x.sign()), away.y), far = reach.length().max(0.001), radial = reach.div(far)
        const poolish = smoothstep(11, 5, far), calm = float(1).sub(poolish.mul(0.75)).mul(float(1).sub(still))
        const lay = (k, stretch, v, off) => texture(map, vec2(along.x.mul(k), along.y.sub(time.mul(v)).mul(k * stretch)).add(off)).xy.sub(0.5)
        const swirl = texture(perlin, vec2(along.x.mul(0.16), along.y.mul(0.05).sub(time.mul(0.07)))).r.sub(0.5)
        const n2 = lay(0.15, 0.42, 2.05, 0).mul(0.75).add(lay(0.42, 0.5, 1.7, 0.4).mul(0.55)).add(lay(1.1, 0.7, 1.35, 0.13).mul(0.24)).add(swirl.mul(0.3)).mul(calm)
        const riffle = smoothstep(0.35, 0.95, sin(along.y.mul(0.13)).mul(sin(along.y.mul(0.047).add(1.7)))).mul(middle) // tramos de rabión
        const strength = mix(float(0.5), float(0.95), rock.max(riffle.mul(0.7)))
        // en el lago, ondas cortas que empuja la brisa y calmas que cambian de sitio
        const pw = positionWorld.xz, lulls = smoothstep(0.3, 0.7, texture(perlin, pw.mul(0.011).add(vec2(time.mul(0.004), time.mul(-0.003)))).r).mul(0.8).add(0.2)
        const breeze = texture(map, pw.mul(0.07).add(vec2(time.mul(0.011), time.mul(0.007)))).xy.sub(0.5).mul(0.34).add(texture(map, pw.mul(0.23).add(vec2(time.mul(-0.021), time.mul(0.026)))).xy.sub(0.5).mul(0.24)).add(texture(map, pw.mul(0.019).add(vec2(time.mul(0.004), 0))).xy.sub(0.5).mul(0.2)).mul(lulls).mul(still).mul(0.62)
        // del sistema del río (a través, a lo largo) al mundo, más las ondas que salen de la cascada
        const shiver = texture(perlin, positionWorld.xz.mul(0.09).add(vec2(time.mul(0.03), 0))).r.sub(0.5)
        const waves = sin(far.mul(3.4).add(shiver.mul(9)).sub(time.mul(5.2))).mul(0.2).add(sin(far.mul(6.7).add(shiver.mul(15)).sub(time.mul(8.4))).mul(0.12)).mul(smoothstep(12, 1, far))
        const tilt = vec2(n2.x.mul(dir.y.negate()).add(n2.y.mul(dir.x)), n2.x.mul(dir.x).add(n2.y.mul(dir.y))).mul(strength).add(radial.mul(waves)).add(breeze)
        const normal = normalize(vec3(tilt.x.negate(), 1, tilt.y.negate()))

        const pebbles = albedo('pebbles'), sand = albedo('ground_path')
        const bed = (p) =>
        {
            const stones = texture(pebbles, p.mul(0.42)).rgb.mul(texture(pebbles, p.mul(0.13)).g.add(0.55))
            return mix(stones.mul(0.85), texture(sand, p.mul(0.5)).rgb.mul(0.5), smoothstep(0.35, 0.05, depth).mul(0.6))
        }
        // espuma de encaje: nace en la cascada, en las estelas y los rabiones, y la corriente la estira y la deshace
        const net = foamLace(), wob = swirl.mul(0.35)
        const flowing = (k, v) => texture(net, vec2(along.x.mul(k).add(wob), along.y.sub(time.mul(v)).mul(k * 0.55)))
        const lace = flowing(0.21, 1.85), small = flowing(0.52, 1.6)
        const streak = texture(perlin, vec2(along.x.mul(0.34).add(wob), along.y.sub(time.mul(1.5)).mul(0.035))).r
        const strip = smoothstep(0.56, 0.8, streak).mul(middle).mul(calm)
        const quick = rock.mul(0.95).max(riffle.mul(0.62)).max(strip.mul(0.3)).max(smoothstep(0.13, 0.0, depth).mul(0.32))
        const running = smoothstep(float(1.0).sub(quick), float(1.75).sub(quick.mul(0.8)), lace.r.mul(0.45).add(small.r.mul(0.35)).add(small.b.mul(0.3)).add(lace.b.mul(0.15)))
        // en la poza se abre en círculos desde donde golpea el agua
        const phase = (o) => { const p = fract(time.mul(0.75).add(o)); return { p, w: float(1).sub(p.mul(2).sub(1).abs()), at: positionWorld.xz.sub(radial.mul(p.mul(1.7))).add(vec2(o * 7.3, o * 3.1)) } }
        const A = phase(0), B = phase(0.5)
        const boil = texture(net, A.at.mul(0.3)).r.mul(A.w).add(texture(net, B.at.mul(0.3)).r.mul(B.w)).mul(0.75).add(texture(net, A.at.mul(0.72)).r.mul(A.w).add(texture(net, B.at.mul(0.72)).r.mul(B.w)).mul(0.4))
        const force = pow(smoothstep(9.5, 0.4, far), 1.5).mul(shiver.mul(1.1).add(0.95)), pool = smoothstep(float(1.05).sub(force.mul(1.05)), float(1.45).sub(force.mul(0.95)), boil).max(smoothstep(1.5, 0.1, far.add(shiver.mul(2.4))).mul(boil.mul(0.5).add(0.55)))
        const lapping = smoothstep(0.1, 0.02, depth.add(sin(time.mul(1.1).add(pw.x.mul(0.5)).add(pw.y.mul(0.4))).mul(0.03))).mul(small.r.mul(0.6).add(0.15)).mul(still).mul(0.5)
        const foam = running.mul(calm).max(pool.mul(poolish)).max(lapping)
        // hebras largas y claras que delatan la corriente
        const threads = texture(perlin, vec2(along.x.mul(0.62).add(wob), along.y.sub(time.mul(2.0)).mul(0.055))).r.mul(0.6).add(texture(perlin, vec2(along.x.mul(1.5).sub(wob), along.y.sub(time.mul(1.75)).mul(0.13))).r.mul(0.4))
        const froth = foam.max(smoothstep(0.52, 0.78, threads).mul(small.r.mul(0.55).add(0.2)).mul(middle.mul(0.75).add(0.25)).mul(smoothstep(9, 20, far)).mul(still.oneMinus()).mul(0.17))
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        material.colorNode = shadeWater({
            normal, depth, bed, absorb: [0.72, 0.31, 0.4], scatter: mix(color('#33503f'), color('#27474a'), still), foam: froth.mul(0.9),
            sunDirection: this.sun, environment: this.environment, banks: mix(float(0.85), float(0.3), still), causticScale: 0.3,
        })
        material.opacityNode = smoothstep(0.0, 0.16, depth).mul(0.93).max(foam.mul(0.85).mul(smoothstep(0.0, 0.05, depth)))
        return material
    }

    // piedras en el cauce y en las orillas
    rocks(assets)
    {
        const spots = []
        for(let k = 0; k < 560; k++)
        {
            const list = k < 330 ? RIVERS[0] : RIVERS[1], r = list[Math.floor(this.rand() * (list.length - 22))]
            const inside = k % 3 === 0 && r.still < 0.1
            const off = (inside ? this.R(0.1, 0.85) * r.w : r.w + this.R(-0.3, 1.9)) * (this.rand() < 0.5 ? -1 : 1)
            const s = inside ? this.R(0.3, 1.0) : this.R(0.18, 0.75)
            const x = r.x - r.tz * off + this.R(-1, 1), z = r.z + r.tx * off + this.R(-1, 1)
            const at = riverAt(x, z); if(!at) continue
            spots.push({ x, z, y: bedProfile(at.d, at) - 0.12 * s, s: inside && this.rand() < 0.3 ? s * 1.6 : s, wet: at.d < at.w, kind: Math.floor(this.rand() * assets.boulders.length), rot: this.R(0, 6.28), rand: this.rand() })
        }
        // y guijarros menudos en la orilla, donde el agua los va dejando
        for(let k = 0; k < 900; k++)
        {
            const list = k < 560 ? RIVERS[0] : RIVERS[1], r = list[Math.floor(this.rand() * (list.length - 22))], off = (r.w + this.R(-0.45, 0.8)) * (this.rand() < 0.5 ? -1 : 1), s = this.R(0.07, 0.2)
            const x = r.x - r.tz * off + this.R(-1, 1), z = r.z + r.tx * off + this.R(-1, 1), at = riverAt(x, z); if(!at) continue
            spots.push({ x, z, y: bedProfile(at.d, at) - 0.3 * s, s, wet: at.d < at.w, kind: Math.floor(this.rand() * assets.boulders.length), rot: this.R(0, 6.28), rand: this.rand() })
        }
        const blocked = [...trackSamples(3).map(p => ({ x: p.x, z: p.z, r: 3 })), ...buildPaths().flatMap(p => p.points.map(([x, z]) => ({ x, z, r: 2.6 })))]
        const list = spots.filter(p => blocked.every(b => Math.hypot(b.x - p.x, b.z - p.z) > b.r + p.s))
        assets.placeBoulders(this.scene, list, 46, this.colliders)
        for(const p of list) if(p.s > 0.42)
        {
            const r = p.s * 0.62
            this.colliders.circles.push({ x: p.x, z: p.z, r, ghost: true })
            if(p.wet && p.y + p.s * 1.05 * (0.8 + p.rand * 0.5) > riverAt(p.x, p.z).level + 0.12) this.stones.push({ x: p.x, z: p.z, r: r * 0.9 }) // las hundidas no hacen espuma
        }
    }

    waterfall(assets)
    {
        this.fallsRig = new Falls({ scene: this.scene, assets, noises: this.noises, colliders: this.colliders, count: this.detail })
        this.falls = new THREE.Vector3(FALLS.x, 2, FALLS.z)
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
        roads.forEach((road, k) => this.bridge(road, k === 0 || road.m[0] > 200))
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
            // cantos gastados y caras un poco irregulares
            const geo = new RoundedBoxGeometry(sx, sy, sz, 1, Math.min(0.045, Math.min(sx, sy, sz) * 0.32)), at = geo.attributes.position, seed = this.rand() * 40, rough = Math.min(0.022, Math.min(sx, sy, sz) * 0.12)
            for(let i = 0; i < at.count; i++)
            {
                const a = at.getX(i), b = at.getY(i), c = at.getZ(i)
                at.setXYZ(i, a + Math.sin(b * 23 + c * 17 + seed) * rough, b + Math.sin(c * 19 + a * 13 + seed * 2) * rough, c + Math.sin(a * 29 + b * 11 + seed * 3) * rough)
            }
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
        const parapets = []
        for(const s of [-1, 1]) { const off = s * (half - (stone ? 0.12 : 0.02)); this.colliders.boxes.push({ x: cx + off * cos, z: cz - off * sin2, hw: stone ? 0.17 : 0.07, hd: L / 2, rot: yaw }) ; parapets.push([this.colliders.boxes.pop(), stone, height]) }
        // los pretiles siguen el lomo del puente: en tramos, cada uno con su altura
        for(const [b, solid, rise] of parapets) for(let k = 0; k < 8; k++) { const t = (k + 0.5) / 8, at = (t - 0.5) * L; this.colliders.boxes.push({ ...b, x: b.x + at * sin2, z: b.z + at * cos, hd: L / 16, top: rise(t) + (solid ? 0.95 : 1.06) }) }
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
        for(const z of [-L / 2 + 0.9, L / 2 - 0.9]) for(let r = 0; r < 5; r++) for(let k = 0; k < 6; k++) box('stone', 0.88, 0.31, 1.5, -2.25 + k * 0.9 + (r % 2) * 0.05, -1.45 + r * 0.32, z)
        box('rust', 4.2, 0.1, L, 0, -0.06, 0)
        // en un vano largo (el viaducto del lago), pilas de sillería con tajamar y arcos de celosía entre ellas
        const spans = L > 18 ? Math.round(L / 9) : 1
        for(let k = 1; k < spans; k++)
        {
            const z = -L / 2 + k * L / spans, c = Math.cos(yaw), s = Math.sin(yaw), foot = bedProfile(riverAt(cx + z * s, cz + z * c)?.d ?? 99, riverAt(cx + z * s, cz + z * c) ?? { w: 0, level: 0, depth: 0 }) - 0.4
            const courses = Math.ceil((-0.28 - foot) / 0.36)
            for(let r = 0; r < courses; r++) for(let i = 0; i < 6; i++) box('stone', 0.92, 0.34, 1.25 + r * 0.035, -2.35 + i * 0.94 + (r % 2 ? 0.12 : -0.06), -0.45 - r * 0.36, z)
            box('flag', 5.7, 0.2, 1.6, 0, -0.28, z)
            for(const e of [-1, 1]) for(let r = 0; r < courses; r++) box('stone', 0.9, 0.34, 0.9, e * 2.9, -0.45 - r * 0.36, z, 0)
        }
        if(spans > 1) for(const s of [-1, 1]) for(let k = 0; k < spans; k++) for(let q = 0; q < 6; q++)
        {
            // cercha por encima del tablero
            const a = -L / 2 + (k + q / 6) * L / spans, b = a + L / spans / 6, h0 = 0.45 + Math.sin(q / 6 * Math.PI) * 1.9, h1 = 0.45 + Math.sin((q + 1) / 6 * Math.PI) * 1.9, len = Math.hypot(b - a, h1 - h0)
            box('rust', 0.16, 0.16, len + 0.06, s * 2.2, (h0 + h1) / 2, (a + b) / 2, -Math.atan2(h1 - h0, b - a))
            if(q) box('iron', 0.07, h0 - 0.45, 0.07, s * 2.2, (h0 + 0.45) / 2, a)
            if(q && q < 5) { const d = Math.hypot(b - a, h1 - 0.45); box('iron', 0.05, 0.05, d, s * 2.2, (h1 + 0.45) / 2, (a + b) / 2, -Math.atan2(h1 - 0.45, b - a)) }
        }
        for(const s of [-1, 1])
        {
            box('rust', 0.12, 0.62, L, s * 2.2, 0.12, 0); box('iron', 0.3, 0.05, L, s * 2.2, 0.45, 0); box('iron', 0.3, 0.05, L, s * 2.2, -0.2, 0)
            for(let k = 0; k <= Math.round(L / 0.7); k++) box('iron', 0.2, 0.6, 0.05, s * 2.2, 0.12, -L / 2 + k * L / Math.round(L / 0.7))
            for(let k = 0; k <= Math.round(L / 2.3); k++) box('iron', 0.05, 0.95, 0.05, s * 2.22, 0.92, -L / 2 + 0.1 + k * (L - 0.2) / Math.round(L / 2.3))
            for(const y of [0.95, 1.36]) box('iron', 0.035, 0.035, L, s * 2.22, y, 0)
            const cos = Math.cos(yaw), sn = Math.sin(yaw)
            this.colliders.boxes.push({ x: cx + s * 2.2 * cos, z: cz - s * 2.2 * sn, hw: 0.15, hd: L / 2, rot: yaw })
        }
        this.finish(g, boxes)
        cull([{ x: cx, z: cz }], [g], 170 + L)
        this.bridges.push({ x: cx, z: cz, yaw, half: 2.15, length: L, height: () => 0.12 })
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
                if(geo.index) { for(const i of geo.index.array) index.push(base + i) } else for(let i = 0; i < geo.attributes.position.count; i++) index.push(base + i)
            }
            const g = new THREE.BufferGeometry()
            g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); if(name === 'iron' || name === 'rust') g.userData.far = g // las celosías finas no se simplifican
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
        for(let k = 0; k < 1250; k++)
        {
            const line = k < 620 ? RIVERS[0] : RIVERS[1], r = line[6 + Math.floor(this.rand() * (line.length - 40))]
            if(Math.sin(r.s * 0.13) + Math.sin(r.s * 0.041 + 2) < 0.15) continue // en matas, no por toda la orilla
            const off = (r.w + this.R(-0.55, 0.5)) * (this.rand() < 0.5 ? -1 : 1), x = r.x - r.tz * off, z = r.z + r.tx * off
            if(this.bridges.some(b => Math.hypot(b.x - x, b.z - z) < 7.5)) continue
            const at = riverAt(x, z); items.push({ x, z, y: bedProfile(at.d, at) - 0.03, s: this.R(0.7, 1.35), a: this.R(0, 6.28) })
        }
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 })
        const offset = attribute('instOffset', 'vec2'), w = wind.offsetNode(offset), t = attribute('lift', 'float')
        material.positionNode = positionLocal.add(vec3(w.x, 0, w.y).mul(t.mul(t)).mul(0.55)).add(tread.pushNode(offset).mul(vec3(0.45, -0.2, 0.45)).mul(t))
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
        const groups = new Map()
        for(const it of items) { const k = Math.floor(it.z / 40) + ',' + Math.floor(it.x / 60); if(!groups.has(k)) groups.set(k, []); groups.get(k).push(it) }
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

    // hojas y copos de espuma que bajan flotando cerca del jugador
    flotsam()
    {
        const N = this.detail > 150 ? 150 : 84, g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2)
        const kinds = new Float32Array(N * 2); for(let i = 0; i < N; i++) { kinds[i * 2] = i % 3 ? 0 : 1; kinds[i * 2 + 1] = this.rand() }
        g.setAttribute('kind', new THREE.InstancedBufferAttribute(kinds, 2))
        const k = attribute('kind', 'vec2'), c = uv().sub(0.5), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
        const net = texture(foamLace(), uv().mul(0.24).add(k.y.mul(7)))
        const leaf = smoothstep(0.0, 0.05, float(0.2).mul(float(1).sub(c.y.mul(2.1).pow(2))).sub(c.x.abs())), rib = smoothstep(0.0, 0.025, c.x.abs())
        const tint = mix(mix(color('#8a5a20'), color('#b98a2c'), k.y), color('#6d7a2a'), smoothstep(0.7, 0.75, k.y))
        m.colorNode = mix(vec3(0.9, 0.93, 0.93), tint.mul(rib.mul(0.4).add(0.6)), k.x).mul(day.ambient.mul(0.7).add(day.shine.mul(0.3)))
        m.opacityNode = mix(smoothstep(0.5, 0.2, c.length().add(net.b.mul(0.12))).mul(net.r.mul(0.9).add(net.g.mul(0.5))).mul(0.85), leaf, k.x)
        this.rafts = new THREE.InstancedMesh(g, m, N); this.rafts.frustumCulled = false; this.rafts.renderOrder = 3; this.rafts.visible = false; this.scene.add(this.rafts)
        this.floating = Array.from({ length: N }, (_, i) => ({ s: -1e6, u: 0, a: this.rand() * 6, w: this.rand() - 0.5, size: i % 3 ? 0.16 + this.rand() ** 2 * 0.5 : 0.1 + this.rand() * 0.08 }))
    }
    drift(dt, player)
    {
        const r = riverAt(player.position.x, player.position.z, 45); this.rafts.visible = !!r
        if(!r || r.still > 0.5) { this.rafts.visible = false; return }
        const RIVER = RIVERS[r.line], start = RIVER[0].s
        const m = this.dm ??= new THREE.Matrix4(), e = this.de ??= new THREE.Euler(), q = this.dq ??= new THREE.Quaternion(), p = this.dp ??= new THREE.Vector3(), s3 = this.ds ??= new THREE.Vector3(), span = 42
        this.floating.forEach((f, i) =>
        {
            if(f.s < r.s - span || f.s > r.s + span) { const fresh = Math.abs(f.s - r.s) > span * 2; f.s = fresh ? r.s + (Math.random() * 2 - 1) * span : f.s > r.s ? r.s - span + 0.5 : r.s + span - 0.5; f.u = Math.random() * 1.5 - 0.75 }
            f.s += dt * 1.8 * (1 - 0.55 * f.u * f.u); f.a += f.w * dt * 1.6
            let k = this.hint ?? 0; while(k > 0 && RIVER[k].s > f.s) k--; while(k < RIVER.length - 2 && RIVER[k + 1].s < f.s) k++
            const a = RIVER[k], b = RIVER[k + 1], t = Math.min(1, Math.max(0, (f.s - a.s) / (b.s - a.s))), w = a.w + (b.w - a.w) * t
            let u = f.u * w + Math.sin(f.s * 0.35 + i) * 0.35
            p.set(a.x + (b.x - a.x) * t - a.tz * u, a.level + (b.level - a.level) * t + 0.02, a.z + (b.z - a.z) * t + a.tx * u)
            for(const st of this.stones) { const dx = p.x - st.x, dz = p.z - st.z, d = Math.hypot(dx, dz), near = st.r + f.size * 0.4; if(d < near && d > 0.01) { p.x += dx / d * (near - d); p.z += dz / d * (near - d) } } // rodea las piedras
            const edge = Math.min(1, (span - Math.abs(f.s - r.s)) / 5), hidden = f.s < start + 4 || f.s > RIVER.at(-1).s - 30 ? 0 : edge
            this.rafts.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(0, f.a, 0)), s3.setScalar(Math.max(0.001, f.size * hidden))))
        })
        this.rafts.instanceMatrix.needsUpdate = true
    }

    // devuelve la profundidad de agua en la que está el jugador
    wading(position)
    {
        if(this.deck(position.x, position.z) !== null) return 0
        const sea = waterAt(position.x, position.z); if(sea != null) return Math.max(0, Math.min(1.8, sea - position.y))
        const r = riverAt(position.x, position.z, 16)
        return r && r.d < r.w + 0.3 ? Math.max(0, r.level - position.y) : 0
    }

    // chapuzón
    burst(x, level, z, force)
    {
        const ring = this.rings.reduce((a, b) => a.age > b.age ? a : b); ring.age = 0; ring.mesh.position.set(x, level + 0.02, z)
        for(let i = 0; i < 16 + force * 26 && this.drops.length < 60; i++) { const a = Math.random() * 6.283, r = 0.6 + Math.random() * 2.2 * force; this.drops.push({ p: new THREE.Vector3(x + Math.cos(a) * 0.25, level, z + Math.sin(a) * 0.25), v: new THREE.Vector3(Math.cos(a) * r, 1.6 + Math.random() * 3.2 * force, Math.sin(a) * r), level }) }
    }

    update(dt, player)
    {
        this.drift(dt, player)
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
