import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, triplanarTexture, positionWorld, color, mix, normalWorld, float } from 'three/tsl'
import { day } from './daylight.js'
import { TUNNEL } from '../config.js'
import { batch } from './batch.js'
import { mulberry32, trackSamples, buildPaths, halts } from './shapes.js'
import { cells, cull } from './Chunks.js'
import { billboards } from './Horizon.js'
import { valueNoise, fbm } from './noise.js'
import { plankTexture, signTexture } from './textures.js'
import { riverMargin } from './river.js'
import { albedo } from './materials.js'

// Vía del tren: balasto, piedras, traviesas, placas, raíles y poste de telégrafo con cables.
// Medidas (las mismas que usará el tren): 1,2 m entre centros de raíl y cabeza del raíl a 0,20 m.
export const GAUGE = 1.2
export const RAIL_TOP = 0.2

// Barre un perfil [desplazamiento lateral, altura] a lo largo del trazado. Cada tramo del perfil es una tira
// independiente, para que las aristas queden vivas.
function sweep(track, profile)
{
    const parts = []
    for(let k = 0; k < profile.length - 1; k++)
    {
        const position = [], index = []
        track.forEach((s, i) =>
        {
            for(const [off, y] of [profile[k], profile[k + 1]]) position.push(s.p.x + s.n.x * off, y, s.p.z + s.n.z * off)
            if(i) { const a = i * 2 - 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
        })
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setIndex(index)
        g.computeVertexNormals()
        parts.push(g)
    }
    return parts
}

// puntos del trazado (circuito cerrado) con su tangente y su normal lateral
function frames(step)
{
    const points = trackSamples(step)
    const n = points.length - 1          // el último repite el primero
    return points.map((p, i) =>
    {
        const t = points[(i + 1) % n].clone().sub(points[(i - 1 + n) % n]).normalize()
        return { p, t, n: new THREE.Vector3(-t.z, 0, t.x), yaw: Math.atan2(t.x, t.z), x: p.x, z: p.z }
    })
}

// malla instanciada repartida por celdas
function scattered(group, geometry, material, entries, size, distance, shadow)
{
    for(const list of cells(entries, size))
    {
        const mesh = new THREE.InstancedMesh(geometry, material, list.length)
        list.forEach((e, i) => { mesh.setMatrixAt(i, e.matrix); if(e.color) mesh.setColorAt(i, e.color) })
        mesh.computeBoundingSphere()
        mesh.castShadow = shadow; mesh.receiveShadow = true
        group.add(mesh)
        cull(list, [mesh], distance)
    }
}

export class Railway
{
    // piso de los apeaderos: el andén y los peldaños de las puntas
    floorAt(x, z)
    {
        for(const h of this.halts ?? [])
        {
            const dx = x - h.x, dz = z - h.z; if(Math.abs(dx) > 9 || Math.abs(dz) > 9) continue
            const lx = Math.abs(dx * h.c - dz * h.sn), lz = dx * h.sn + dz * h.c
            if(lz > 1.35 && lz < 3.24 && lx < 7.85) return lx < 7.05 ? 0.54 : 0.24
        }
        return null
    }

    constructor({ scene, colliders, assets })
    {
        const rand = mulberry32(555)
        const R = (a, b) => a + rand() * (b - a)
        const group = new THREE.Group()
        scene.add(group)
        const add = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh); return mesh }

        const line = frames(1)

        // balasto
        const bed = new THREE.MeshStandardNodeMaterial({ roughness: 1, side: THREE.DoubleSide })
        bed.colorNode = texture(assets.dirtColor, positionWorld.xz.mul(0.7)).rgb.mul(color('#8d8a86'))
        const runs = []; for(let i = 0; i < line.length - 1; i += 120) runs.push(line.slice(i, i + 121))
const lay = (profiles, material) =>
        {
            for(const run of runs)
            {
                const g = mergeGeometries(profiles.flatMap(p => sweep(run, p))); g.userData.far = g
                const mesh = add(new THREE.Mesh(g, material), false)
                cull(run.filter((_, i) => i % 20 === 0), [mesh], 330)
            }
        }
        lay([[[1.55, 0.002], [1.1, 0.075], [-1.1, 0.075], [-1.55, 0.002]]], bed)

        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1)
        const entry = (position, matrix, color) => ({ x: position.x, z: position.z, matrix: matrix.clone(), color })

        // piedras sueltas del balasto
        const stone = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, flatShading: true })
        const tones = ['#8b867e', '#6f6a63', '#a39b8e', '#7d7268', '#5c5a57'].map(t => new THREE.Color(t))
        const stones = []
        for(let i = 0; i < line.length * 22; i++)
        {
            const f = line[Math.floor(i / 22)], off = R(-1.5, 1.5)
            const pos = f.p.clone().addScaledVector(f.n, off).addScaledVector(f.t, R(-0.5, 0.5))
            pos.y = 0.075 - Math.max(0, Math.abs(off) - 1.1) * 0.17
            const s = R(0.025, 0.065)
            q.setFromEuler(e.set(R(0, 3), R(0, 3), R(0, 3)))
            m.compose(pos, q, new THREE.Vector3(s, s * 0.7, s * R(0.8, 1.3)))
            stones.push(entry(pos, m, tones[i % tones.length]))
        }
        scattered(group, new THREE.IcosahedronGeometry(1, 0), stone, stones, 24, 45, false)

        // traviesas, placas de asiento y clavos
        const wood = new THREE.MeshStandardNodeMaterial({ map: plankTexture([1, 1], [86, 62, 44]), roughness: 0.92 })
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#4a3d34', roughness: 0.6, metalness: 0.7 })
        const ties = [], plates = [], spikes = []
        for(const f of frames(0.62))
        {
            const at = (off, y) => f.p.clone().addScaledVector(f.n, off).setY(y)
            q.setFromAxisAngle(up, f.yaw + R(-0.012, 0.012))
            m.compose(at(R(-0.03, 0.03), 0.07), q, one)
            ties.push(entry(f.p, m, new THREE.Color().setScalar(R(0.7, 1.15))))
            for(const side of [-1, 1])
            {
                m.compose(at(side * GAUGE / 2, 0.126), q, one)
                plates.push(entry(f.p, m))
                for(const o of [-0.085, 0.085])
                {
                    m.compose(at(side * GAUGE / 2 + o, 0.15), q, one)
                    spikes.push(entry(f.p, m))
                }
            }
        }
        scattered(group, new RoundedBoxGeometry(2.05, 0.1, 0.24, 1, 0.015), wood, ties, 40, 150, false)
        scattered(group, new THREE.BoxGeometry(0.24, 0.018, 0.17), iron, plates, 30, 40, false)
        scattered(group, new THREE.CylinderGeometry(0.018, 0.018, 0.045, 6), iron, spikes, 30, 25, false)

        // raíles: patín, alma y cabeza
        const steel = new THREE.MeshStandardNodeMaterial({ metalness: 0.85, side: THREE.DoubleSide })
        const top = normalWorld.y.abs().smoothstep(0.7, 0.95)
        steel.colorNode = mix(color('#6b4a38'), color('#9b9ea4'), top)
        steel.roughnessNode = mix(0.7, 0.42, top)
        const rails = []
        for(const side of [-1, 1])
        {
            const x = side * GAUGE / 2
            const profile = [[0.065, 0.135], [0.065, 0.15], [0.014, 0.158], [0.014, 0.175], [0.035, 0.178], [0.035, RAIL_TOP - 0.004], [0.024, RAIL_TOP], [-0.024, RAIL_TOP], [-0.035, RAIL_TOP - 0.004], [-0.035, 0.178], [-0.014, 0.175], [-0.014, 0.158], [-0.065, 0.15], [-0.065, 0.135]]
            rails.push(profile.map(([r, y]) => [x + r, y]))
        }
        lay(rails, steel)

        // pasos a nivel: donde un camino cruza la vía, tablones enrasados con los raíles y aspas de aviso
        const roads = buildPaths()
        const crossings = []
        for(const road of roads)
            for(let i = 1; i < road.points.length; i++)
                for(let j = 1; j < line.length; j++)
                {
                    const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], c = line[j - 1].p, d = line[j].p
                    const den = (bx - ax) * (d.z - c.z) - (bz - az) * (d.x - c.x)
                    if(Math.abs(den) < 1e-6) continue
                    const u = ((c.x - ax) * (d.z - c.z) - (c.z - az) * (d.x - c.x)) / den, v = ((c.x - ax) * (bz - az) - (c.z - az) * (bx - ax)) / den
                    if(u < 0 || u > 1 || v < 0 || v > 1) continue
                    const hit = new THREE.Vector3(ax + (bx - ax) * u, 0, az + (bz - az) * u)
                    if(crossings.every(o => o.distanceTo(hit) > 6)) { crossings.push(hit); crossing(hit, line[j], road.r) }
                }
        function crossing(at, f, width)
        {
            const g = new THREE.Group()
            g.position.copy(at); g.rotation.y = f.yaw
            group.add(g)
            const part = (geometry, material, x, y, z, rz = 0, ry = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(0, ry, rz); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh) }
            const long = width * 2 + 0.6
            for(const [x, w] of [[-1.15, 0.24], [-0.9, 0.24], [-0.33, 0.24], [-0.07, 0.24], [0.19, 0.24], [0.43, 0.2], [0.9, 0.24], [1.15, 0.24]])
                part(new THREE.BoxGeometry(w - 0.02, 0.07, long), wood, x, 0.158, 0)
            const white = new THREE.MeshStandardNodeMaterial({ color: '#e9e4d6', roughness: 0.6 }), red = new THREE.MeshStandardNodeMaterial({ color: '#a3261c', roughness: 0.6 })
            for(const [sx, sz] of [[-2.4, width + 0.8], [2.4, -width - 0.8]])
            {
                for(let k = 0; k < 7; k++) part(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 10), k % 2 ? red : white, sx, 0.2 + k * 0.4, sz)
                for(const a of [0.62, -0.62])
                {
                    part(new THREE.BoxGeometry(0.06, 0.18, 1.3), white, sx + a * 0.03, 2.55, sz, 0, 0)
                    g.children.at(-1).rotation.x = a
                    for(const t of [-0.55, 0.55]) { part(new THREE.BoxGeometry(0.07, 0.19, 0.2), red, sx + a * 0.031, 2.55 - Math.sin(a) * t, sz + Math.cos(a) * t); g.children.at(-1).rotation.x = a }
                }
                const c = Math.cos(f.yaw), s2 = Math.sin(f.yaw)
                colliders.circles.push({ x: at.x + sx * c + sz * s2, z: at.z - sx * s2 + sz * c, r: 0.12 })
            }
        }

        // bocas de túnel en los dos extremos
        const rock = new THREE.MeshStandardNodeMaterial({ roughness: 1 })
        // proyección en los tres ejes para que la textura no se estire en las laderas
        const tri = (map, scale) => triplanarTexture(texture(map), null, null, float(scale), positionWorld, normalWorld).rgb
        // ladera de hierba y hojarasca, con la roca asomando donde se empina
        const speck = tri(albedo('ground_leaf'), 0.031).g, turf = mix(tri(albedo('ground_grass'), 0.23), tri(albedo('ground_leaf'), 0.19), speck.smoothstep(0.16, 0.34)).mul(mix(color('#b9c78a'), color('#e6d9a0'), speck.mul(2)))
        const crag = tri(albedo('rock'), 0.13).mul(color('#b3a08c')).mul(tri(albedo('rock'), 0.03).g.mul(1.6).add(0.35))
        rock.colorNode = mix(crag, turf, normalWorld.y.add(speck.sub(0.25).mul(0.9)).smoothstep(0.42, 0.62))
        const ashlar = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        ashlar.colorNode = tri(assets.dirtColor, 0.7).mul(color('#e4e0d6')).add(color('#26251f'))
        ashlar.emissiveNode = ashlar.colorNode.mul(0.14).mul(day.ambient)
        const dark = new THREE.MeshBasicNodeMaterial({ color: '#050505', side: THREE.BackSide, fog: false })
        const nearest = line.reduce((best, f, i) => Math.hypot(f.x - TUNNEL.x, f.z - TUNNEL.z) < Math.hypot(line[best].x - TUNNEL.x, line[best].z - TUNNEL.z) ? i : best, 0)
        const half = TUNNEL.length / 2
        const mouths = [line[nearest - half], line[nearest + half]]
        for(const [end, sign] of [[mouths[0], 1], [mouths[1], -1]])
        {
            const into = end.t.clone().multiplyScalar(sign)          // hacia dentro del monte
            const portal = new THREE.Group()
            portal.position.copy(end.p); portal.rotation.y = Math.atan2(into.x, into.z)
            group.add(portal)
            const part = (geometry, material, x, y, z, rz = 0, shade = 1) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.z = rz; mesh.castShadow = mesh.receiveShadow = true; mesh.scale.multiplyScalar(shade); portal.add(mesh); return mesh }
            const block = (w, h, d, x, y, z, rz) => part(new RoundedBoxGeometry(w, h, d, 1, 0.05), ashlar, x, y, z, rz, R(0.98, 1.02))
            // jambas, dovelas del arco y muros de acompañamiento, sillar a sillar
            const HW = 1.75, SPRING = 2.6
            for(const s of [-1, 1])
                for(let row = 0; row < 6; row++) block(row % 2 ? 0.75 : 0.95, 0.42, 1.1, s * (HW + 0.42), 0.22 + row * 0.44, 0, 0)
            for(let k = 0; k < 13; k++)
            {
                const a = Math.PI * (k + 0.5) / 13
                block(0.44, k === 6 ? 0.95 : 0.78, 1.15, Math.cos(a) * (HW + 0.36), SPRING + Math.sin(a) * (HW + 0.36), 0, a - Math.PI / 2)
            }
            for(let row = 0; row < 14; row++)
                for(let x = -5.2 + (row % 2) * 0.35; x <= 5.2; x += 0.72)
                {
                    const y = 0.22 + row * 0.42
                    if(Math.abs(x) < HW + 1.1 && Math.hypot(x, Math.max(0, y - SPRING)) < HW + 1.0) continue
                    if(y > 6.1 - Math.max(0, Math.abs(x) - 2.6) * 1.1) continue
                    block(0.68, 0.39, 0.5, x, y, 0.45, 0)
                }
            block(5.4, 0.3, 1.3, 0, 6.2, 0.2, 0)
            part(new THREE.BoxGeometry(HW * 2, SPRING + HW, 9), dark, 0, (SPRING + HW) / 2, 4.9)
            // recorte oscuro para que el monte no tape el hueco
            part(new THREE.PlaneGeometry(HW * 2, SPRING), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING / 2, 0.75)
            part(new THREE.CircleGeometry(HW, 24, 0, Math.PI), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING, 0.75)
            colliders.boxes.push({ x: end.p.x, z: end.p.z, hw: 5.4, hd: 0.8, rot: portal.rotation.y, h: 6 })
        }

        {
            // el monte: cubre el tramo entre las dos bocas, con el frente recortado junto a cada una
            const a = mouths[0].p, b = mouths[1].p
            const mid = a.clone().add(b).multiplyScalar(0.5), axis = b.clone().sub(a)
            const reach = axis.length() / 2, R0 = 24
            const bumps = valueNoise(77), hill = new THREE.SphereGeometry(R0, 150, 60, 0, Math.PI * 2, 0, Math.PI / 2)
            const hp = hill.attributes.position
            for(let i = 0; i < hp.count; i++)
            {
                const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i)
                const u = Math.atan2(z, x), k = 0.94 + (fbm(bumps, x * 0.09 + 7, z * 0.09 + y * 0.12, 4) - 0.5) * 0.42 + Math.sin(u * 3 + 1) * 0.05
                const nx = x * k
                let nz = z * k
                { const lim = reach - 1.4 + Math.pow(Math.max(0, Math.abs(nx) - 5), 1.5) * 0.9; nz = THREE.MathUtils.clamp(nz, -lim, lim) }
                hp.setXYZ(i, nx, y * k * 0.56, nz)
            }
            hill.computeVertexNormals()
            const mound = new THREE.Mesh(hill, rock)
            mound.position.set(mid.x, -0.3, mid.z)
            mound.rotation.y = Math.atan2(axis.x, axis.z)
            mound.receiveShadow = mound.castShadow = true
            group.add(mound)
            colliders.circles.push({ x: mid.x, z: mid.z, r: reach + 0.5 })
            // pinos y robles sobre el monte, dejando despejadas las bocas
            const woods = []
            for(let i = 0; i < 400 && woods.length < 130; i++)
            {
                const angle = R(0, Math.PI * 2), r = Math.sqrt(rand()) * (R0 - 2)
                const lx = Math.cos(angle) * r, lz = Math.sin(angle) * r
                if(Math.abs(lx) < 7.5 && Math.abs(lz) > reach - 5) continue
                const c = Math.cos(mound.rotation.y), s = Math.sin(mound.rotation.y)
                const pine = rand() < 0.65
                woods.push({ x: mid.x + lx * c + lz * s, z: mid.z - lx * s + lz * c, y: Math.sqrt(R0 * R0 - r * r) * 0.56 - 1.1, size: pine ? R(3.5, 7) : R(2.5, 4.5), tile: pine ? 3 : Math.floor(rand() * 2) })
            }
            group.add(billboards(assets.treeline, woods, true))
            // peñas a los lados de cada boca y por la falda
            const crags = []
            for(let i = 0; i < 90; i++)
            {
                const mouth = i < 44, side = i % 2 ? 1 : -1, end = i % 4 < 2 ? 1 : -1, s = R(0.5, 1.7)
                const angle = R(0, Math.PI * 2), lx = mouth ? side * R(5.4, 10) : Math.cos(angle) * R(19, 24), lz = mouth ? end * (reach + R(-3, 1.8)) : Math.sin(angle) * R(19, 24)
                if(!mouth && Math.abs(lx) < 7) continue
                const c = Math.cos(mound.rotation.y), sn = Math.sin(mound.rotation.y), x = mid.x + lx * c + lz * sn, z = mid.z - lx * sn + lz * c
                crags.push({ x, z, y: -0.25 * s, s, kind: Math.floor(rand() * assets.boulders.length), rot: R(0, 6.28), rand: rand() }); if(s > 0.8) colliders.circles.push({ x, z, r: s * 0.6, ghost: true })
            }
            assets.placeBoulders(scene, crags, 130, colliders)
        }

        // apeaderos: andén de piedra con tablones, marquesina, banco, farola, rótulo y señal
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.75, ...o })
        const trim = paint('#e9e4d6'), green = paint('#35604a'), tile = paint('#8f3f2a'), redPaint = paint('#a3261c'), black = paint('#1c1c1e', { metalness: 0.6, roughness: 0.45 })
        const glow = paint('#ffe2a8', { emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.8 })
        const face = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        face.colorNode = ashlar.colorNode.mul(0.8)
        for(const h of halts().slice(1)) // el del pueblo es la estación (Train.js)
        {
            const g = new THREE.Group()
            g.position.set(h.x, 0, h.z); g.rotation.y = h.yaw          // +Z local: desde la vía hacia la aldea
            group.add(g)
            const part = (geometry, material, x, y, z, rx = 0, rz = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(rx, 0, rz); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh); return mesh }
            const box = (w, hh, d, material, x, y, z, rx, rz) => part(new RoundedBoxGeometry(w, hh, d, 1, Math.min(0.02, hh * 0.3, d * 0.3, w * 0.3)), material, x, y, z, rx, rz)
            box(14, 0.47, 1.8, face, 0, 0.235, 2.3)
            box(14.1, 0.08, 0.3, trim, 0, 0.51, 1.45)
            for(let x = -6.85; x < 6.9; x += 0.31) box(0.29, 0.07, 1.55, wood, x, 0.505, 2.38)
            for(const x of [-7.35, 7.35]) box(0.9, 0.24, 1.7, face, x, 0.12, 2.3)
            // marquesina
            for(const x of [-2.6, 0, 2.6]) { box(0.14, 2.5, 0.14, green, x, 1.75, 3.0); box(0.08, 0.7, 0.08, green, x, 2.75, 2.72, -0.75) }
            for(let x = -2.95; x < 3; x += 0.2) box(0.185, 1.55, 0.06, green, x, 1.55, 3.12)
            box(6.3, 0.12, 0.14, green, 0, 3.02, 3.0)
            for(let k = 0; k < 6; k++)
                for(let x = -3.2 + (k % 2) * 0.13; x < 3.2; x += 0.27)
                    box(0.25, 0.045, 0.36, tile, x, 3.13 + k * 0.075, 1.82 + k * 0.29, -0.25)
            for(let x = -3.15; x < 3.2; x += 0.18) part(new THREE.ConeGeometry(0.07, 0.22, 3), trim, x, 2.97, 1.74, Math.PI, 0)
            for(const x of [-1.4, 1.4])
            {
                for(const z of [2.72, 2.86, 3.0]) box(1.5, 0.05, 0.11, wood, x, 0.98, z)
                box(1.5, 0.3, 0.05, wood, x, 1.3, 3.07)
                for(const s of [-0.65, 0.65]) box(0.07, 0.45, 0.4, black, x + s, 0.76, 2.86)
            }
            // farolas y rótulos
            for(const x of [-5.6, 5.6])
            {
                part(new THREE.CylinderGeometry(0.05, 0.08, 2.7, 10), black, x, 1.9, 2.9)
                box(0.26, 0.3, 0.26, glow, x, 3.38, 2.9)
                part(new THREE.ConeGeometry(0.27, 0.18, 4), black, x, 3.62, 2.9).rotation.y = Math.PI / 4
            }
            const sign = new THREE.MeshStandardNodeMaterial({ map: signTexture(h.name, { width: 768, height: 192, sub: null, font: 'bold 88px Georgia, serif' }), roughness: 0.8 })
            for(const x of [-4.2, 4.2])
            {
                const board = part(new THREE.BoxGeometry(2.1, 0.52, 0.07), [wood, wood, wood, wood, sign, sign], x, 2.0, 3.05)
                board.castShadow = true
                for(const s of [-0.85, 0.85]) box(0.08, 1.4, 0.08, black, x + s, 1.2, 3.05)
            }
            // equipajes
            box(0.6, 0.4, 0.35, paint('#6b3f22'), 3.6, 0.76, 2.5); box(0.45, 0.3, 0.3, paint('#2f4a5c'), 3.62, 1.11, 2.5)
            // semáforo de brazo al final del andén
            part(new THREE.CylinderGeometry(0.07, 0.11, 5.2, 10), trim, 9.2, 2.6, 1.9)
            box(1.3, 0.24, 0.06, redPaint, 9.85, 4.8, 1.9, 0, 0.12); box(0.16, 0.25, 0.07, trim, 10.2, 4.84, 1.9, 0, 0.12)
            part(new THREE.SphereGeometry(0.1, 12, 10), glow, 9.2, 5.32, 1.9)
            const c = Math.cos(h.yaw), sn = Math.sin(h.yaw)
            const at = (x, z) => ({ x: h.x + x * c + z * sn, z: h.z - x * sn + z * c })
            ;(this.halts ??= []).push({ x: h.x, z: h.z, c, sn })
            const solid = (x, z, hw, hd, extra) => colliders.boxes.push({ ...at(x, z), hw, hd, rot: h.yaw, ...extra })
            solid(0, 3.11, 3.05, 0.07, { h: 3.1 }); for(const x of [-1.4, 1.4]) { solid(x, 2.88, 0.76, 0.2, { top: 1.0 }); for(const u of [-0.38, 0.38]) colliders.seats.push({ ...at(x + u, 2.82), y: 1.005, rot: h.yaw + Math.PI, ahead: 0.55 }) }
            for(const x of [-4.2, 4.2]) solid(x, 3.05, 1.05, 0.06, { base: 1.95 }); solid(3.6, 2.5, 0.3, 0.18, { top: 1.26 })
            for(const x of [-5.6, 5.6]) colliders.circles.push({ ...at(x, 2.9), r: 0.09 })
            colliders.circles.push({ ...at(9.2, 1.9), r: 0.14 })
            batch(g)
            cull([{ x: h.x, z: h.z }], [g], 140)
        }

        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const stops = halts()
        const spots = frames(9).slice(0, -1).filter(f => crossings.every(c => c.distanceTo(f.p) > 4.5)
            && stops.every(h => Math.hypot(h.x - f.x, h.z - f.z) > 12) && Math.hypot(f.x - TUNNEL.x, f.z - TUNNEL.z) > 23 && riverMargin(f.x + f.n.x * 2.8, f.z + f.n.z * 2.8) > 0.4)
        const porcelain = new THREE.MeshStandardNodeMaterial({ color: '#dfe8e4', roughness: 0.25 })
        const post = new THREE.CylinderGeometry(0.07, 0.11, 4.6, 9), arm = new THREE.BoxGeometry(1.1, 0.08, 0.09)
        const cup = new THREE.CylinderGeometry(0.035, 0.05, 0.11, 8), brace = new THREE.BoxGeometry(0.62, 0.04, 0.04)
        const heads = spots.map(f => ({ base: f.p.clone().addScaledVector(f.n, 2.8), n: f.n, yaw: f.yaw }))
        for(const h of heads)
        {
            const pole = new THREE.Group()
            pole.position.copy(h.base)
            pole.rotation.y = h.yaw
            const part = (geometry, material, x, y, rz = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, 0); mesh.rotation.z = rz; mesh.castShadow = true; mesh.receiveShadow = true; pole.add(mesh) }
            part(post, wood, 0, 2.3); part(arm, wood, 0, 4.3); part(arm, wood, 0, 3.95)
            part(brace, iron, -0.24, 4.1, 0.75); part(brace, iron, 0.24, 4.1, -0.75)
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.39, 4.04]) part(cup, porcelain, x, y)
            group.add(pole)
            colliders.circles.push({ x: h.base.x, z: h.base.z, r: 0.14 })
        }
        const wire = []
        for(let i = 0; i < heads.length; i++)
        {
            const a = heads[i], b = heads[(i + 1) % heads.length]
            if(a.base.distanceTo(b.base) > 72) continue // sobre el lago, un vano largo
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.45, 4.1])
            {
                const p = (t) =>
                {
                    const v = a.base.clone().addScaledVector(a.n, x).lerp(b.base.clone().addScaledVector(b.n, x), t)
                    v.y = y - Math.sin(Math.PI * t) * 0.24 * Math.max(1, a.base.distanceTo(b.base) / 26)
                    return v
                }
                for(let k = 0; k < 8; k++) wire.push(p(k / 8), p((k + 1) / 8))
            }
        }
        group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicNodeMaterial({ color: '#1d1c1a' })))
        batch(group, { cell: 60, distance: 130 })
    }
}
