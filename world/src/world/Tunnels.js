import * as THREE from 'three/webgpu'
import { Fn, attribute, positionWorld, normalWorldGeometry, texture, vec2, vec3, float, color, mix, smoothstep, abs, normalize, uv, sin, materialColor } from 'three/tsl'
import { TUNNELS } from '../config.js'
import { Mason, stuff } from './mason.js'
import { boreLight, LAMP, beam } from './wildnodes.js'
import { albedo, normalOf } from './materials.js'
import { valueNoise, fbm } from './noise.js'
import { signTexture } from './textures.js'
import { worn } from './desgaste.js'
import { cull } from './Chunks.js'
import { BORE, TRESTLE, sample } from './wild.js'
import { day } from './daylight.js'

// Los túneles de la cordillera, abiertos de lado a lado: bóveda de sillería junto a las bocas y roca picada en medio,
// nichos de resguardo, faroles, cable y cuneta; por fuera, una portada de piedra con sus muros en la trinchera.
// Y el puente de caballetes con el que la vía salta el Barranco Rojo.
const HW = BORE.half, SPRING = BORE.spring

export class Tunnels
{
    constructor({ scene, colliders, assets, noises })
    {
        this.scene = scene; this.colliders = colliders; this.noises = noises
        this.glow = new THREE.MeshStandardNodeMaterial({ color: '#ffd9a0', emissive: new THREE.Color('#ffab4a'), emissiveIntensity: 3.2, fog: false }); this.glow.userData.snow = false
        for(const t of TUNNELS) { this.bore(t); for(const end of [0, 1]) this.portal(t, end, assets) }
        this.trestle()
    }

    // ── La bóveda, por dentro
    bore(t)
    {
        const length = t.z0 - t.z1 + 4, step = 0.5, rows = Math.round(length / step), arc = 22, wallN = 7, rough = valueNoise(t.x)
        // sección: del pie derecho al izquierdo pasando por la clave
        const line = []; for(let k = 0; k < wallN; k++) line.push([HW, k / wallN * SPRING, -1, 0]); for(let k = 0; k <= arc; k++) { const a = Math.PI * k / arc; line.push([Math.cos(a) * HW, SPRING + Math.sin(a) * HW, -Math.cos(a), -Math.sin(a)]) } for(let k = wallN - 1; k >= 0; k--) line.push([-HW, k / wallN * SPRING, 1, 0])
        const n = line.length, pos = [], raw = [], uvs = [], index = []; let along = [0]; for(let k = 1; k < n; k++) along.push(along[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]))
        for(let j = 0; j <= rows; j++)
        {
            const s = j * step, z = t.z0 + 2 - s, d = Math.min(s, length - s), carved = THREE.MathUtils.smoothstep(d, 24, 26)
            // nichos cada 24 m, alternando de lado; aros de sillería cada 8
            const q = ((s + 12) % 24) - 12, niche = Math.abs(q) < 0.76, side = Math.floor((s + 12) / 24) % 2 ? 1 : -1, ring = carved > 0.5 && Math.abs(((s + 4) % 8) - 4) < 0.3
            for(let k = 0; k < n; k++)
            {
                const [x, y, nx, ny] = line[k]; let out = 0
                if(ring) out = -0.1; else if(carved > 0) out = carved * (0.1 + Math.max(0, fbm(rough, s * 0.42 + 40, along[k] * 0.5, 4) - 0.36) * 1.5)
                if(niche && Math.sign(x) === side && y < 2.25 && y >= 0 && Math.abs(x) > HW - 0.01) out = 0.85
                pos.push(t.x + x - nx * out, y - ny * out - (k === 0 || k === n - 1 ? 0.1 : 0), z); raw.push(ring ? 0 : carved, niche && out > 0.8 ? 1 : 0); uvs.push(along[k], s)
            }
        }
        for(let j = 0; j < rows; j++) for(let k = 0; k < n - 1; k++) { const a = j * n + k, b = a + 1, c = a + n, d = c + 1; index.push(a, b, c, b, d, c) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('raw', new THREE.Float32BufferAttribute(raw, 2)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(index); g.computeVertexNormals()

        // la luz se calcula aquí mismo: los faroles, el día de las bocas y el foco de la locomotora
        const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }), p = positionWorld, noise = this.noises.perlin, kind = attribute('raw', 'vec2')
        const stoneA = albedo('stone'), stoneN = normalOf('stone'), rockA = albedo('rock'), rockN = normalOf('rock')
        m.colorNode = Fn(() =>
        {
            const c = uv(), big = texture(noise, c.mul(0.06)).r, fine = texture(noise, c.mul(0.41)).r, hard = kind.x
            // sillares con sus juntas
            const row = c.x.div(0.44), bond = c.y.div(0.86).add(row.floor().mul(0.5)), joint = smoothstep(0.025, 0.075, abs(row.fract().sub(0.5)).sub(0.5).abs()).mul(smoothstep(0.012, 0.045, abs(bond.fract().sub(0.5)).sub(0.5).abs())), tone = sin(row.floor().mul(12.9).add(bond.floor().mul(78.2))).mul(0.5).add(0.5)
            const ashlar = texture(stoneA, c.mul(0.55)).rgb.mul(tone.mul(0.32).add(0.95)).mul(joint.mul(0.62).add(0.38))
            const crag = texture(rockA, c.mul(0.34)).rgb.mul(texture(rockA, c.mul(0.09)).g.mul(1.7).add(0.45)).mul(1.35)
            let body = mix(ashlar, crag, hard)
            // hollín en la clave, chorretones de agua y salitre
            const soot = smoothstep(3.4, 5.6, p.y.add(big.sub(0.5).mul(2.2))), drip = smoothstep(0.56, 0.7, texture(noise, vec2(c.y.mul(0.33), p.y.mul(0.035))).r), lime = smoothstep(0.66, 0.78, texture(noise, vec2(c.y.mul(0.5).add(0.4), p.y.mul(0.06))).r).mul(smoothstep(0.3, 1.4, p.y)).mul(smoothstep(4.2, 2.8, p.y))
            body = mix(body.mul(soot.mul(0.62).oneMinus()).mul(drip.mul(0.42).oneMinus()), vec3(0.62, 0.62, 0.56).mul(fine.mul(0.5).add(0.6)), lime.mul(0.3))
            body = body.mul(smoothstep(-0.1, 0.9, p.y).mul(0.4).add(0.6)).mul(kind.y.mul(0.35).oneMinus())
            // relieve: el eje u va por la sección y el v a lo largo
            const t1 = vec3(normalWorldGeometry.y.negate(), normalWorldGeometry.x, 0), nm = mix(texture(stoneN, c.mul(0.55)).xy, texture(rockN, c.mul(0.34)).xy, hard).mul(2).sub(1)
            const nn = normalize(normalWorldGeometry.add(t1.mul(nm.x).add(vec3(0, 0, nm.y)).mul(0.85)))
            const wet = smoothstep(0.4, 0.9, drip).mul(0.35)
            const light = boreLight(p, nn, t)
            return body.mul(light).add(light.mul(wet).mul(0.12))
        })()
        const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; this.scene.add(mesh)

        // suelo: balasto fino a los lados y cuneta con agua
        const f = new THREE.PlaneGeometry(HW * 2 + 2.6, length, 12, Math.round(length / 2)); f.rotateX(-Math.PI / 2); f.translate(t.x, 0.012, (t.z0 + t.z1) / 2)
        const fm = new THREE.MeshBasicNodeMaterial({ fog: false }), gravel = albedo('ground_gravel'), gravelN = normalOf('ground_path')
        fm.colorNode = Fn(() => { const q = positionWorld.xz, d = abs(q.x.sub(t.x)), gutter = smoothstep(2.35, 2.5, d), nn = texture(gravelN, q.mul(0.6)).xy.mul(2).sub(1), L = boreLight(positionWorld, normalize(vec3(nn.x, 1, nn.y.negate())), t); return texture(gravel, q.mul(0.55)).rgb.mul(0.92).mul(mix(float(1), float(0.38), gutter)).mul(L).add(L.mul(gutter).mul(0.05)) })()
        const floor = new THREE.Mesh(f, fm); this.scene.add(floor)

        // faroles con su brazo y el cable que los une
        const k = new Mason(t.x), iron = stuff('iron'), lights = []
        for(let s = 8; s < t.z0 - t.z1 - 4; s += LAMP.gap)
        {
            const side = Math.round((s - 8) / LAMP.gap) % 2 ? -1 : 1, z = t.z0 - s, x = t.x + side * (HW - 0.12)
            k.box(iron, 0.05, 0.34, 0.16, x, LAMP.height + 0.1, z); k.box(iron, 0.5, 0.045, 0.045, x - side * 0.24, LAMP.height + 0.24, z)
            k.put(iron, new THREE.ConeGeometry(0.2, 0.13, 10), x - side * 0.42, LAMP.height + 0.19, z); for(const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(iron, 0.016, 0.24, 0.016, x - side * 0.42 + a * 0.085, LAMP.height + 0.02, z + b * 0.085)
            lights.push([x - side * 0.42, LAMP.height + 0.02, z])
            // cable grapado a la pared
            for(const wall of [side]) for(let q = 0; q < 8; q++) { const a = z - q * 2, y = LAMP.height + 0.42; if(a - 2 < t.z1) break; k.log(iron, [t.x + wall * (HW - 0.05), y - (q % 2 ? 0.05 : 0), a], [t.x + wall * (HW - 0.05), y - (q % 2 ? 0 : 0.05), a - 2], 0.014, { sides: 5, taper: 1, rough: 0 }) }
        }
        const lamp = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.055, 0.09, 4, 10), this.glow, lights.length), mm = new THREE.Matrix4(); lights.forEach((q, i) => lamp.setMatrixAt(i, mm.makeTranslation(...q))); lamp.computeBoundingSphere(); this.scene.add(lamp)
        const parts = k.build(this.scene, { distance: 0, cast: false })
        const spots = [{ x: t.x, z: t.z0 }, { x: t.x, z: t.z1 }]; for(const o of [mesh, floor]) o.geometry.userData.whole = true
        cull(spots, [mesh, floor, lamp, ...parts], 200)
    }

    // ── La portada. Ejes locales: z hacia fuera del monte, el plano de la boca en z = 0
    portal(t, end, assets)
    {
        const g = new THREE.Group(), z = end ? t.z1 : t.z0; g.position.set(t.x, 0, z); g.rotation.y = end ? Math.PI : 0; this.scene.add(g)
        const k = new Mason(t.x * 3 + end), stone = stuff('stone'), pale = stuff('flag'), slate = stuff('slate'), F = 2.35 // cara de la fachada
        const R = (a, b) => k.R(a, b), inArch = (x, y, extra = 0) => Math.abs(x) < HW + extra && (y < SPRING || Math.hypot(x, y - SPRING) < HW + extra)
        // frente almohadillado, con los costados escalonados hacia la ladera
        const top = (x) => 8.7 - Math.max(0, Math.abs(x) - 4.6) * 0.95
        for(let row = 0; row < 23; row++) for(let x = -8.2 + (row % 2) * 0.42; x <= 8.3; x += 0.84)
        {
            const y = 0.2 + row * 0.4; if(y > top(x) - 0.2 || inArch(x, y, 1.02)) continue
            const base = row < 3 ? 0.14 : 0; k.box(stone, 0.825, 0.385, 0.62 + base, x + R(-0.01, 0.01), y, F - 0.35 + base / 2 + R(-0.025, 0.025), { bevel: 0.045, shade: R(0.88, 1.06) * (row < 2 ? 0.82 : 1) })
        }
        // relleno macizo hasta el monte (tapa el escalón de la malla del terreno)
        for(const s of [-1, 1]) k.box(stone, 5.2, 7.1, 2.6, s * (HW + 0.15 + 2.6), 3.5, 0.75, { bevel: 0.02, shade: 0.8 })
        k.box(stone, HW * 2 + 5, 2.5, 2.5, 0, SPRING + HW + 1.52, 0.72, { bevel: 0.02, shade: 0.8 })
        // jambas, dos roscas de dovelas y clave
        for(const s of [-1, 1]) for(let row = 0; row < 8; row++) k.box(pale, row % 2 ? 0.8 : 1.05, 0.4, 0.86, s * (HW + (row % 2 ? 0.4 : 0.52)), 0.21 + row * 0.41, F - 0.3, { bevel: 0.04 })
        for(const [r, w, d, count] of [[HW + 0.31, 0.62, 0.95, 21], [HW + 0.84, 0.36, 1.06, 27]]) for(let q = 0; q < count; q++)
        {
            const a = Math.PI * (q + 0.5) / count; k.box(pale, w, Math.PI * r / count - 0.014, d, Math.cos(a) * r, SPRING + Math.sin(a) * r, F - 0.33, { rz: a, bevel: 0.035, shade: R(0.92, 1.06) })
        }
        k.box(pale, 0.62, 0.95, 1.2, 0, SPRING + HW + 0.2, F - 0.24, { bevel: 0.06, shade: 1.06 })
        // pilastras, imposta, cornisa con canecillos y pretil
        for(const s of [-1, 1]) { for(let row = 0; row < 18; row++) k.box(pale, row % 2 ? 0.86 : 0.96, 0.415, 0.5, s * 4.55, 0.22 + row * 0.42, F + 0.12, { bevel: 0.04 }); k.box(pale, 1.2, 0.26, 0.8, s * 4.55, 7.78, F + 0.12, { bevel: 0.05 }); k.box(pale, 1.15, 0.3, 0.75, s * 4.55, 0.12, F + 0.16, { bevel: 0.05 }) }
        k.box(pale, 11.4, 0.24, 1.15, 0, 8.05, F - 0.1, { bevel: 0.06 }); for(let x = -5.1; x <= 5.1; x += 0.68) k.box(pale, 0.24, 0.26, 0.4, x, 7.82, F + 0.2, { bevel: 0.03 })
        for(let x = -5.2; x <= 5.2; x += 0.8) k.box(stone, 0.79, 0.5, 0.6, x, 8.42, F - 0.2, { bevel: 0.05 }); k.box(pale, 11.2, 0.16, 0.85, 0, 8.76, F - 0.2, { bevel: 0.05 })
        for(const s of [-1, 1]) { k.box(pale, 0.9, 1.0, 0.95, s * 4.55, 8.6, F - 0.12, { bevel: 0.07 }); k.put(pale, new THREE.SphereGeometry(0.36, 18, 12), s * 4.55, 9.4, F - 0.12); k.box(pale, 0.5, 0.14, 0.5, s * 4.55, 9.14, F - 0.12) }
        // muros de la trinchera, bajando hacia fuera, con coronación y mechinales
        for(const s of [-1, 1]) for(let q = 0; q < 17; q++)
        {
            const d = F + 0.45 + q * 0.92, hh = 6.6 * Math.pow(1 - q / 17.5, 0.85), x = s * (4.95 + q * 0.075)
            for(let row = 0; row * 0.42 < hh; row++) k.box(stone, 0.7, 0.405, 0.9, x + s * row * 0.03 + R(-0.03, 0.03), 0.2 + row * 0.42, d + (row % 2) * 0.24, { bevel: 0.045, shade: R(0.84, 1.05) * (row < 2 ? 0.85 : 1) })
            k.box(pale, 0.9, 0.17, 0.95, x + s * Math.ceil(hh / 0.42) * 0.03, Math.ceil(hh / 0.42) * 0.42 + 0.07, d + 0.1, { bevel: 0.05 })
            if(q % 4 === 2) k.box(slate, 0.3, 0.14, 0.14, x - s * 0.3, 0.85, d)
        }
        // placa con el nombre y el año
        const label = new THREE.MeshStandardNodeMaterial({ map: signTexture(t.name, { width: 1024, height: 192, bg: '#2d3a33', fg: '#ecdcae', font: 'bold 84px Georgia, serif', sub: String(t.year) }), roughness: 0.55, metalness: 0.2 }); label.colorNode = worn(materialColor.rgb, 'paint', 0.8)
        k.box(stuff('iron'), 3.5, 0.72, 0.07, 0, 7.2, F + 0.02); const board = new THREE.Mesh(new THREE.PlaneGeometry(3.36, 0.62), label); board.position.set(0, 7.2, F + 0.065); board.receiveShadow = true; g.add(board)
        // farol sobre la boca, a cada lado
        for(const s of [-1, 1]) { const x = s * 3.72, y = 4.6; k.box(stuff('iron'), 0.05, 0.05, 0.6, x, y + 0.34, F + 0.42); k.log(stuff('iron'), [x, y + 0.05, F + 0.14], [x, y + 0.32, F + 0.55], 0.018, { sides: 6 }); k.put(stuff('iron'), new THREE.ConeGeometry(0.21, 0.16, 8), x, y + 0.24, F + 0.68); k.put(stuff('iron'), new THREE.CylinderGeometry(0.06, 0.1, 0.05, 8), x, y - 0.17, F + 0.68)
            const l = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.28, 10), this.glow); l.position.set(x, y, F + 0.68); g.add(l); g.updateMatrixWorld(true); const w = l.getWorldPosition(new THREE.Vector3()); (this.lamps ??= []).push({ x: w.x, y: w.y, z: w.z }) }
        k.build(g, { distance: 0 }); cull([{ x: t.x, z }], [g], 220)
        // colisiones: el macizo a cada lado del hueco y los muros
        const flip = end ? -1 : 1, S = this.colliders
        for(const s of [-1, 1]) { S.boxes.push({ x: t.x + s * (HW + 2.9), z: z + flip * 1.2, hw: 2.9, hd: 1.35, rot: 0, h: 8.6 }); S.boxes.push({ x: t.x + s * 5.5, z: z + flip * (F + 4), hw: 0.45, hd: 4, rot: 0, h: 5.4 }); S.boxes.push({ x: t.x + s * 6.1, z: z + flip * (F + 11.8), hw: 0.45, hd: 4, rot: 0, h: 2.6 }) }
        // hiedra que cuelga del pretil y trepa por los muros
        this.ivy(g, k.rand, assets, top)
    }

    ivy(g, rand, assets, top)
    {
        this.leaf ??= (() =>
        {
            const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(0.12, -0.36, 0.5, -0.4, 0.46, -0.1); s.lineTo(0.3, 0.02); s.bezierCurveTo(0.42, 0.2, 0.24, 0.3, 0.14, 0.24); s.lineTo(0, 0.55); s.lineTo(-0.14, 0.24); s.bezierCurveTo(-0.24, 0.3, -0.42, 0.2, -0.3, 0.02); s.lineTo(-0.46, -0.1); s.bezierCurveTo(-0.5, -0.4, -0.12, -0.36, 0, -0.5)
            const q = new THREE.ShapeGeometry(s, 1), p = q.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.35 - Math.pow(p.getY(i), 2) * 0.25); q.computeVertexNormals()
            const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.55 }); m.emissiveNode = color('#17260c').mul(day.ambient); m.userData.snow = 'leaf'; return { q, m }
        })()
        const R = (a, b) => a + rand() * (b - a), list = [], F = 2.35
        for(let v = 0; v < 26; v++)
        {
            // un tallo que baja serpenteando desde lo alto
            let x = (rand() < 0.5 ? -1 : 1) * R(3.3, 8), y = Math.min(8.8, top(x) + 0.1), n = Math.floor(R(8, 34)), bend = R(-0.05, 0.05)
            for(let q = 0; q < n; q++) { x += bend + R(-0.07, 0.07); y -= R(0.07, 0.14); if(Math.abs(x) < HW + 0.9 && y < SPRING + HW) break; if(y < 0.2) break; const w = Math.min(0.5, 0.12 + q * 0.03); for(let c = 0; c < 3; c++) list.push([x + R(-w, w), y + R(-0.1, 0.1), F + (Math.abs(Math.abs(x) - 4.55) < 0.5 ? 0.4 : 0.02) + R(0.01, 0.12), R(0.1, 0.2)]) }
        }
        const mesh = new THREE.InstancedMesh(this.leaf.q, this.leaf.m, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color()
        list.forEach(([x, y, z, s], i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(R(-0.7, 0.1), R(-0.6, 0.6), Math.PI + R(-0.8, 0.8))), new THREE.Vector3(s, s, s))); mesh.setColorAt(i, c.setHSL(R(0.23, 0.31), R(0.4, 0.6), R(0.13, 0.27))) })
        mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); g.add(mesh); cull([{ x: g.position.x, z: g.position.z }], [mesh], 95)
    }

    // ── El puente de caballetes
    trestle()
    {
        const { points } = TRESTLE, a = points[0], b = points.at(-1), k = new Mason(77), wood = stuff('timber_grey'), dark = stuff('beam'), iron = stuff('iron'), stone = stuff('stone')
        const L = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), at = (s) => points[Math.max(0, Math.min(points.length - 1, Math.round(s / L * (points.length - 1))))]
        // caballetes cada 4 m: cinco pilotes inclinados, riostras en aspa y durmientes
        const N = Math.round(L / 3.7)
        for(let i = 0; i <= N; i++)
        {
            const p = at(i / N * L), c = Math.cos(yaw), s = Math.sin(yaw)
            let foot = 0; const feet = [-1, -0.5, 0, 0.5, 1].map(u => { const x = p.x + c * u * 2.6, z = p.z - s * u * 2.6; return sample(x, z) }); foot = Math.min(...feet)
            k.at(p.x, 0, p.z, yaw, () =>
            {
                const deep = Math.min(...feet) < -0.8
                k.box(dark, 4.5, 0.34, 0.36, 0, -0.42, 0, { bevel: 0.03 })
                if(!deep) { k.wall(stone, 5.2, 1.5, 1.1, { x: -2.6, y: -1.75, course: 0.34 }); return }
                feet.forEach((y, j) => { const u = -1 + j * 0.5; k.log(wood, [u * (1.75 + 0.95 * Math.min(1, -y / 9)), y - 0.5, 0], [u * 1.75, -0.58, 0], 0.17, { sides: 10 }) })
                const H = -foot; for(let y = 0.9; y < H - 0.9; y += 3)
                {
                    const y1 = Math.min(H - 0.3, y + 2.7), w0 = 1.9 + y * 0.12, w1 = 1.9 + y1 * 0.12
                    for(const e of [-1, 1]) { k.box(wood, 2 * w0 + 0.3, 0.22, 0.1, 0, -y, e * 0.21); k.log(wood, [-w0 * e, -y, e * 0.24], [w1 * e, -y1, e * 0.24], 0.085, { sides: 4 }) }
                    for(const u of [-1, -0.5, 0, 0.5, 1]) k.put(iron, new THREE.CylinderGeometry(0.035, 0.035, 0.6, 6), u * w0, -y, 0, { rx: Math.PI / 2 })
                }
                k.box(stone, 5.8, 0.5, 0.9, 0, foot - 0.2, 0, { bevel: 0.06 })
            })
        }
        // largueros, traviesas largas, pasarela con barandilla y riostras de caballete a caballete
        const pieces = Math.round(L / 1.85)
        for(let i = 0; i < pieces; i++)
        {
            const p = at((i + 0.5) / pieces * L), q0 = at(i / pieces * L), q1 = at((i + 1) / pieces * L), l = Math.hypot(q1.x - q0.x, q1.z - q0.z) + 0.03, turn = Math.atan2(q1.x - q0.x, q1.z - q0.z)
            k.at(p.x, 0, p.z, turn, () =>
            {
                for(const u of [-1.05, -0.62, 0.62, 1.05]) k.box(dark, 0.3, 0.42, l, u, -0.08 - 0.05, 0, { bevel: 0.02 })
                for(let j = 0; j < 5; j++) k.box(wood, j === 2 ? 5.4 : 4.4, 0.13, 0.235, 0, 0.07, (j - 2) * l / 5, { rz: k.R(-0.004, 0.004), shade: k.R(0.8, 1.05) })
                for(const e of [-1, 1])
                {
                    k.box(wood, 0.24, 0.05, l, e * 1.75, 0.165, 0); k.box(wood, 0.24, 0.05, l, e * 2.02, 0.165, 0, { shade: 0.93 })
                    k.box(wood, 0.11, 1.2, 0.11, e * 2.25, 0.68, 0); k.box(wood, 0.08, 0.12, l, e * 2.25, 1.24, 0); k.box(wood, 0.05, 0.1, l, e * 2.22, 0.74, 0); k.log(wood, [e * 2.62, 0.1, 0], [e * 2.27, 0.8, 0], 0.045, { sides: 5 })
                }
            })
            const c = Math.cos(turn), s = Math.sin(turn); for(const e of [-1, 1]) this.colliders.boxes.push({ x: p.x + c * e * 2.27, z: p.z - s * e * 2.27, hw: 0.08, hd: l / 2, rot: turn, h: 1.3, base: -0.6 })
        }
        for(let i = 0; i < N; i++)
        {
            const p = at(i / N * L), q = at((i + 1) / N * L), y0 = sample(p.x, p.z), y1 = sample(q.x, q.z), c = Math.cos(yaw), s = Math.sin(yaw); if(Math.min(y0, y1) > -3) continue
            for(const e of [-1, 1]) { const o = e * 1.95; k.log(wood, [p.x + c * o, -1, p.z - s * o], [q.x + c * o, Math.max(-6.5, y1 + 0.6), q.z - s * o], 0.09, { sides: 4 }); k.log(wood, [p.x + c * o * 1.2, -4.2, p.z - s * o * 1.2], [q.x + c * o * 1.2, -4.2, q.z - s * o * 1.2], 0.1, { sides: 4 }) }
        }
        k.build(this.scene, { distance: 230 })
    }

    // ¿hay roca entre la cámara y el jugador? (para que la cámara no salga del túnel)
    blocks(p, player)
    {
        for(const t of TUNNELS)
        {
            if(player.z > t.z0 + 1 || player.z < t.z1 - 1 || Math.abs(player.x - t.x) > HW + 0.4 || player.y > 6) continue
            if(p.z > t.z0 + 2 || p.z < t.z1 - 2) return false
            const x = Math.abs(p.x - t.x); return x > HW - 0.25 || (p.y > SPRING && Math.hypot(x, p.y - SPRING) > HW - 0.25)
        }
        return false
    }

    // el foco de la locomotora alumbra la bóveda
    update(train)
    {
        const loco = train.boxes?.[0]; if(!loco) return
        const inside = TUNNELS.some(t => Math.abs(loco.x - t.x) < 4 && loco.z < t.z0 + 30 && loco.z > t.z1 - 30), next = train.track[(Math.floor(train.s) + 6) % train.length], here = train.track[Math.floor(train.s) % train.length]
        beam.value.set(loco.x, loco.z, Math.sign(next.z - here.z) || 1, inside ? 1 : 0)
        this.glow.emissiveIntensity = 2.4 + day.night.value * 1.6
    }
}
