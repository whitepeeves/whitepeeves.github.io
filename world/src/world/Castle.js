import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture, uv, positionWorld, normalWorld, mix, smoothstep, color, vec3 } from 'three/tsl'
import { CASTLE } from '../config.js'
import { ivyLeaves } from './hiedra.js'
import { fromLibrary, albedo } from './materials.js'
import { mulberry32 } from './shapes.js'
import { TORRE } from './houses.js'
import { cull } from './Chunks.js'

// El castillo en ruinas del Lago Espejo: murallas almenadas, cuatro cubos (uno derrumbado), puerta con
// rastrillo, torre del homenaje y pozo en el patio de armas. Todo es sillería con la textura en metros.
export class Castle
{
    constructor({ scene, colliders, assets, noises, vapour, interiors })
    {
        const g = new THREE.Group(); g.position.set(CASTLE.x, 0, CASTLE.z); scene.add(g)
        const rand = this.rand = mulberry32(1492), R = (a, b) => a + rand() * (b - a)
        const parts = new Map(), W = CASTLE.w / 2, D = CASTLE.d / 2
        const put = (name, geo) => { if(!parts.has(name)) parts.set(name, []); parts.get(name).push(geo) }
        // bloque con la textura en metros; cada pieza cae en un trozo distinto
        const box = (name, sx, sy, sz, x, y, z, ry = 0, rx = 0, rz = 0) =>
        {
            const geo = new THREE.BoxGeometry(sx, sy, sz), u = geo.attributes.uv, n = geo.attributes.normal, o = [rand() * 3, 0]
            for(let i = 0; i < u.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; u.setXY(i, u.getX(i) * (ax ? sz : sx) * 0.42 + o[0], (u.getY(i) - 0.5) * (ay ? sz : sy) * 0.42 + (ay ? 0 : y * 0.42)) }
            geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)))
            put(name, geo)
        }
        // cubo redondo hueco, con la coronación a la altura que diga top(ángulo)
        const drum = (x, z, r, top, thick = 0.9, base = 0) =>
        {
            const N = 40, rows = 14, pos = [], uvs = [], ix = []
            const quad = (a, b, c, d) => ix.push(a, b, c, b, d, c)
            for(let i = 0; i <= N; i++)
            {
                const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = top(a)
                for(let j = 0; j <= rows; j++) { const t = j / rows, y = base + (h - base) * t, rr = r + Math.max(0, 1.2 - y) * 0.22 + Math.sin(a * 9 + y * 2.3) * 0.02; pos.push(x + c * rr, y, z + s * rr); uvs.push(a * r * 0.42, y * 0.42) }
                pos.push(x + c * (r - thick), h, z + s * (r - thick)); uvs.push(a * r * 0.42, (h + thick) * 0.42)
                pos.push(x + c * (r - thick), h, z + s * (r - thick), x + c * (r - thick), base, z + s * (r - thick)); uvs.push(a * r * 0.42, h * 0.42, a * r * 0.42, base * 0.42)
            }
            const S = rows + 4
            for(let i = 0; i < N; i++)
            {
                const a = i * S, b = a + S
                for(let j = 0; j <= rows; j++) quad(a + j, a + j + 1, b + j, b + j + 1)
                quad(a + rows + 2, a + rows + 3, b + rows + 2, b + rows + 3)
            }
            const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geo.setIndex(ix); geo.computeVertexNormals(); put('wall', geo)
        }
        const merlons = (x, z, r, y, n, from = 0, to = Math.PI * 2) => { for(let k = 0; k < n; k++) { const a = from + (k + 0.5) / n * (to - from); box('wall', 0.5, 0.85, (to - from) * r / n * 0.56, x + Math.cos(a) * (r - 0.28), y + 0.42, z + Math.sin(a) * (r - 0.28), -a); box('cap', 0.6, 0.1, (to - from) * r / n * 0.62, x + Math.cos(a) * (r - 0.28), y + 0.89, z + Math.sin(a) * (r - 0.28), -a) } }
        // lienzo de muralla entre dos puntos; height(t) da la altura en ruinas
        const curtain = (ax, az, bx, bz, height, out) =>
        {
            const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.95), yaw = -Math.atan2(bz - az, bx - ax), nx = -(bz - az) / L * out, nz = (bx - ax) / L * out
            for(let i = 0; i < n; i++)
            {
                const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = height(t), whole = h > 5.7
                box('wall', L / n + 0.01, h + 0.4, 1.5, x, h / 2 - 0.2, z, yaw)
                box('wall', L / n + 0.01, 1.1, 0.35, x + nx * 0.85, 0.35, z + nz * 0.85, yaw, nz * 0.0)
                if(whole && i % 2) { box('wall', L / n * 0.98, 0.95, 0.5, x + nx * 0.5, h + 0.47, z + nz * 0.5, yaw); box('cap', L / n * 1.04, 0.1, 0.6, x + nx * 0.5, h + 0.98, z + nz * 0.5, yaw) }
                else if(whole) { box('wall', L / n * 1.02, 0.3, 0.5, x + nx * 0.5, h + 0.14, z + nz * 0.5, yaw); if(i % 4 === 0) box('void', 0.16, 0.95, 0.06, x + nx * 0.76, 2.9, z + nz * 0.76, yaw) }
                else if(rand() < 0.75) box('wall', R(0.35, 0.7), R(0.25, 0.5), R(0.5, 1.1), x + R(-0.2, 0.2), h + 0.15, z + R(-0.2, 0.2), yaw + R(-0.3, 0.3), 0, R(-0.08, 0.08))
                colliders.boxes.push({ x: CASTLE.x + x, z: CASTLE.z + z, hw: L / n / 2 + 0.01, hd: 0.77, rot: yaw, h, top: h + (whole ? 0.02 : 0) })
            }
        }
        const jag = (seed) => (t) => Math.sin(t * 23 + seed) * 0.35 + Math.sin(t * 61 + seed * 2) * 0.22
        const solid = () => 5.9, j1 = jag(1), j2 = jag(4)
        // norte entero, oeste con el paño caído, este mirando al lago y desmochado, sur con la puerta
        curtain(-W, -D, W, -D, solid, -1)
        curtain(-W, D, -W, -D, t => { const hole = Math.abs(t - 0.56); return hole < 0.09 ? 0.45 : hole < 0.3 ? 1.1 + (hole - 0.09) * 22 + j1(t) : 5.9 }, -1)
        curtain(W, -D, W, D, t => Math.min(5.9, 5.9 - Math.max(0, t - 0.3) * 6.2 + j2(t)), -1)
        curtain(-W, D, -4.6, D, solid, 1); curtain(4.6, D, W, D, t => t > 0.45 ? 5.9 - (t - 0.45) * 5 + j1(t) : 5.9, 1)
        const ruin = (a) => 3.6 + Math.max(0, Math.cos(a - 3.6)) * 4.6 + Math.sin(a * 7) * 0.4 + Math.sin(a * 17) * 0.25
        for(const [x, z, h] of [[-W, -D, 9.6], [W, -D, 10.8], [-W, D, 8.6], [W, D, 0]])
        {
            drum(x, z, 3, h ? () => h : ruin); if(h) { merlons(x, z, 3.05, h, 11); drum(x, z, 3.16, () => h + 0.02, 0.3, h - 0.45) }
            colliders.circles.push({ x: CASTLE.x + x, z: CASTLE.z + z, r: 3.5 })
            if(h) for(let k = 0; k < 6; k++) { const a = k * 1.05 + 0.3; box('void', 0.08, 1.0, 0.17, x + Math.cos(a) * 3.0, 3.4 + (k % 3) * 1.9, z + Math.sin(a) * 3.0, -a) }
        }
        // la torre del lago conserva el chapitel de pizarra
        { const cone = new THREE.ConeGeometry(3.6, 4.6, 40, 6, true), u = cone.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 8, u.getY(i) * 2.2); cone.translate(W, 10.8 + 3.1, -D); put('slate', cone); for(let k = 0; k < 10; k++) { const a = k / 10 * 6.283; box('beam', 0.14, 1.0, 0.14, W + Math.cos(a) * 2.6, 11.4, -D + Math.sin(a) * 2.6, -a) } box('beam', 0.08, 2.6, 0.08, W, 17.2, -D) }

        // puerta: dos torres cuadradas, arco de dovelas, rastrillo a medio subir y hojas abiertas
        for(const s of [-1, 1])
        {
            box('wall', 3.4, 9.2, 3.6, s * 3.75, 4.4, D); box('wall', 3.8, 1.2, 4.0, s * 3.75, 0.3, D); box('cap', 3.7, 0.18, 3.9, s * 3.75, 8.95, D)
            for(let i = 0; i < 4; i++) for(let k = 0; k < 4; k++) if((i === 0 || i === 3 || k === 0 || k === 3) && (i + k) % 2 === 0) box('wall', 0.75, 0.85, 0.75, s * 3.75 - 1.3 + i * 0.87, 9.45, D - 1.4 + k * 0.94)
            for(const y of [3.2, 6.1]) box('void', 0.18, 1.1, 0.06, s * 3.75, y, D + 1.82)
            colliders.boxes.push({ x: CASTLE.x + s * 3.75, z: CASTLE.z + D, hw: 1.75, hd: 1.95, rot: 0, h: 8 })
            box('planks_dark', 0.14, 3.6, 1.95, s * 2.0, 1.85, D - 2.6, s * 0.22)
            for(const y of [0.8, 1.9, 3.0]) box('iron', 0.17, 0.12, 1.9, s * 2.0, y, D - 2.6, s * 0.22)
            for(let k = 0; k < 7; k++) { const a = Math.PI * (k + 0.5) / 14; box('cap', 0.62, 0.5, 1.5, s * Math.cos(a) * 2.15, 2.7 + Math.sin(a) * 2.15, D + 0.4, 0, 0, s * a) }
        }
        box('wall', 4.2, 3.3, 2.3, 0, 6.5, D); box('cap', 4.3, 0.16, 2.5, 0, 8.2, D)
        for(const x of [-1.5, 0, 1.5]) box('wall', 0.75, 0.8, 0.5, x, 8.65, D + 0.9)
        for(let x = -1.6; x <= 1.61; x += 0.4) box('iron', 0.07, 2.1, 0.07, x, 4.0, D + 0.2)
        for(const y of [3.4, 4.0, 4.6]) box('iron', 3.4, 0.07, 0.05, 0, y, D + 0.2)

        // torre del homenaje
        const kz = -D + 6.6, KW = 8.6, KH = 14.5
        box('wall', KW, KH, KW * 0.86, -3, KH / 2 - 0.2, kz); box('wall', KW + 0.7, 1.3, KW * 0.86 + 0.7, -3, 0.4, kz); box('cap', KW + 0.5, 0.3, KW * 0.86 + 0.5, -3, KH - 0.35, kz)
        for(const s of [-1, 1]) for(const e of [-1, 1]) box('cap', 0.7, KH - 0.4, 0.7, -3 + s * (KW / 2 - 0.2), KH / 2 - 0.3, kz + e * (KW * 0.43 - 0.2))
        for(let k = 0; k < 7; k++) for(const e of [-1, 1]) { const t = -KW / 2 + 0.55 + k * (KW - 1.1) / 6; if(k % 2 === 0) { box('wall', 0.95, 1.0, 0.5, -3 + t, KH + 0.3, kz + e * KW * 0.43); box('wall', 0.5, 1.0, 0.85, -3 + e * KW / 2, KH + 0.3, kz + t * 0.86) } }
        const front = kz + KW * 0.43
        box('planks_dark', 1.3, 2.2, 0.12, -3, 1.3, front + 0.38)
        for(let k = 0; k < 9; k++) { const a = Math.PI * (k + 0.5) / 9; box('cap', 0.42, 0.34, 0.5, -3 + Math.cos(a) * 0.98, 2.45 + Math.sin(a) * 0.98, front + 0.25, 0, 0, a) }
        for(const y of [5.4, 9.6]) for(const x of [-2, 2]) { box('glow', 0.62, 1.4, 0.06, -3 + x, y, front + 0.03); box('cap', 0.09, 1.4, 0.12, -3 + x, y, front + 0.05); box('cap', 1.0, 0.18, 0.4, -3 + x, y - 0.8, front + 0.1); box('cap', 1.0, 0.24, 0.3, -3 + x, y + 0.82, front + 0.07) }
        box('beam', 0.12, 4.4, 0.12, -3, KH + 1.6, kz)

        // pozo, banco corrido, armero y leña en el patio
        drum(7, 3, 1.0, () => 0.95, 0.28); for(const s of [-1, 1]) box('beam', 0.14, 2.6, 0.14, 7 + s * 0.95, 1.3, 3); box('beam', 2.3, 0.13, 0.13, 7, 2.3, 3); box('shingles', 2.7, 0.07, 1.1, 7, 2.85, 3.42, 0, 0.6); box('shingles', 2.7, 0.07, 1.1, 7, 2.85, 2.58, 0, -0.6)
        colliders.circles.push({ x: CASTLE.x + 7, z: CASTLE.z + 3, r: 1.02 })
        for(let k = 0; k < 16; k++) box('log_side', 0.2, 0.2, 1.6, -W + 2.0 + (k % 6) * 0.22 + (Math.floor(k / 6) % 2) * 0.1, 0.1 + Math.floor(k / 6) * 0.19, 6.5)
        box('planks', 3.2, 0.1, 0.5, W - 2.2, 0.5, -3, Math.PI / 2); colliders.boxes.push({ x: CASTLE.x + W - 2.2, z: CASTLE.z - 3, hw: 0.25, hd: 1.6, rot: 0, top: 0.55 }); for(const u of [-1, 0, 1]) colliders.seats.push({ x: CASTLE.x + W - 2.25, y: 0.56, z: CASTLE.z - 3 + u, rot: -Math.PI / 2, ahead: 0.55 }); for(const e of [-1.3, 1.3]) box('cap', 0.4, 0.48, 0.45, W - 2.2, 0.24, -3 + e)
        // enlosado del patio, gastado y con huecos
        for(let x = -W + 2.4; x < W - 2; x += 1.32) for(let z = -D + 2.2; z < D - 1.6; z += 1.12) { const worn = Math.sin(x * 0.7) * Math.cos(z * 0.55) + R(-0.5, 0.5), road = Math.abs(x) < 2.2 && z > -1; if(worn > -0.1 || road) box('floor_stone', 1.28, 0.1, 1.08, x + R(-0.02, 0.02), 0.012 + R(-0.012, 0.012), z, R(-0.02, 0.02)) }

        // hiedra: cortinas de hojas en los paños de sombra
        const leaves = []
        const ivy = (x, z, yaw, w, h) => { for(let k = 0; k < w * h * 26; k++) { const t = Math.pow(rand(), 1.5), u = (rand() - 0.5) * w * (1 - t * 0.65) + Math.sin(t * 5 + x) * 0.3, s = R(0.12, 0.24), p = new THREE.PlaneGeometry(s, s); p.rotateZ(R(0, 6.28)); p.rotateX(R(-0.6, 0.2)); p.rotateY(yaw + R(-0.5, 0.5)); p.translate(x + Math.cos(yaw) * u + Math.sin(yaw) * R(0, 0.09), t * h, z - Math.sin(yaw) * u + Math.cos(yaw) * R(0, 0.09)); leaves.push(p) } }
        ivy(-3 + 2.9, front + 0.02, 0, 2.4, 6.5); ivy(-W + 5.5, D + 0.78, 0, 3.4, 5.2); ivy(10.5, D + 0.78, 0, 3, 3.6); ivy(-W - 0.78, -6, -Math.PI / 2, 4, 5.4); ivy(3.75 + 0.6, D + 1.82, 0, 1.6, 4.4)

        const stained = (base, tone) =>
        {
            const m = fromLibrary(base), grime = texture(noises.perlin, positionWorld.xz.add(positionWorld.y).mul(0.09)).r, streak = texture(noises.perlin, vec3(positionWorld.x.add(positionWorld.z).mul(0.35), positionWorld.y.mul(0.03), 0).xy).r
            const c = texture(albedo(base), uv()).rgb.mul(color(tone)).mul(grime.mul(0.5).add(0.72)).mul(smoothstep(0.3, 0.65, streak).mul(0.28).add(0.76))
            const moss = smoothstep(0.55, 0.95, normalWorld.y).max(smoothstep(1.6, 0, positionWorld.y).mul(0.75)).mul(smoothstep(0.4, 0.7, grime))
            m.colorNode = mix(c, color('#59692f').mul(c.g.mul(1.9)), moss.mul(0.85)); return m
        }
        const materials = {
            wall: stained('wall_stone', '#e2d6c2'), cap: stained('stone', '#cfc6b6'), slate: fromLibrary('slate'), beam: fromLibrary('beam'), planks_dark: fromLibrary('planks_dark'), planks: fromLibrary('planks'), iron: fromLibrary('iron'), shingles: fromLibrary('shingles'), log_side: fromLibrary('log_side'), floor_stone: fromLibrary('floor_stone'),
            void: new THREE.MeshStandardNodeMaterial({ color: '#0b0a09', roughness: 1 }),
            glow: this.glow = new THREE.MeshStandardNodeMaterial({ color: '#6a4a22', emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0.3, roughness: 0.4, name: 'window_glow' }),
        }
        materials.slate.side = THREE.DoubleSide; materials.wall.side = THREE.DoubleSide
        const meshes = []
        for(const [name, list] of parts) { const mesh = new THREE.Mesh(mergeGeometries(list), materials[name]); mesh.castShadow = name !== 'floor_stone' && name !== 'glow'; mesh.receiveShadow = true; g.add(mesh); meshes.push(mesh) }
        const green = new THREE.MeshStandardNodeMaterial({ roughness: 0.75, side: THREE.DoubleSide }), tint = texture(noises.perlin, positionWorld.xy.add(positionWorld.zz).mul(0.8)).r, d = uv().sub(0.5)
        green.colorNode = mix(color('#2f5220'), color('#6d8f36'), tint); green.opacityNode = smoothstep(0.5, 0.46, d.length().add(d.x.abs().mul(d.y.add(0.5)).mul(0.5))); green.alphaTest = 0.5
        const cover = new THREE.Mesh(ivyLeaves(mergeGeometries(leaves), 1), green); cover.receiveShadow = true; g.add(cover)
        interiors.enter(g, interiors.settle(g, TORRE, ['torre', 'torre_alcoba'], [-3, -CASTLE.d / 2 + 6.6]))
        cull([{ x: CASTLE.x - 12, z: CASTLE.z }, { x: CASTLE.x + 12, z: CASTLE.z }], meshes, 330); cull([CASTLE], [cover], 90)

        // cascotes al pie de lo derrumbado
        const rubble = []
        const heap = (x, z, r, n) => { for(let k = 0; k < n; k++) { const a = R(0, 6.28), e = Math.sqrt(rand()) * r, s = R(0.18, 0.62); rubble.push({ x: CASTLE.x + x + Math.cos(a) * e, z: CASTLE.z + z + Math.sin(a) * e, y: -0.1 * s, s, kind: Math.floor(rand() * assets.boulders.length), rot: R(0, 6.28), rand: rand() }) } }
        heap(-W - 1.5, -1.4, 3.4, 26); heap(W + 1.5, D - 4, 3.4, 26); heap(W + 2, D + 3, 3.2, 20)
        assets.placeBoulders(scene, rubble, 110)

        // antorchas (la luz la pone el sistema de farolas)
        const flame = this.flame = new THREE.MeshStandardNodeMaterial({ color: '#ffb35a', emissive: new THREE.Color('#ff7a1e'), emissiveIntensity: 1.2 })
        this.lamps = []
        for(const [x, y, z] of [[-1.9, 3.1, D + 2.15], [1.9, 3.1, D + 2.15], [-4.6, 2.9, front + 0.45], [-1.4, 2.9, front + 0.45]])
        {
            const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.03, 0.6, 8), materials.beam); stick.position.set(x, y - 0.3, z); stick.rotation.x = 0.3; g.add(stick)
            const fire = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 1.6, 1), flame); fire.position.set(x, y + 0.1, z + 0.1); g.add(fire)
            this.lamps.push({ x: CASTLE.x + x, y: y + 0.3, z: CASTLE.z + z + 0.5 })
        }
    }
}
