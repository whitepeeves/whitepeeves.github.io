import * as THREE from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, triplanarTexture, positionWorld, color, mix, normalWorld, float } from 'three/tsl'
import { mulberry32, trackSamples, buildPaths } from './shapes.js'
import { cells, cull } from './Chunks.js'
import { plankTexture } from './textures.js'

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

// puntos del trazado con su tangente y su normal lateral
function frames(step)
{
    const points = trackSamples(step)
    return points.map((p, i) =>
    {
        const t = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).normalize()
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
        for(const g of sweep(line, [[1.55, 0.002], [1.1, 0.075], [-1.1, 0.075], [-1.55, 0.002]])) add(new THREE.Mesh(g, bed), false)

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
        for(const side of [-1, 1])
        {
            const x = side * GAUGE / 2
            const profile = [[0.065, 0.135], [0.065, 0.15], [0.014, 0.158], [0.014, 0.175], [0.035, 0.178], [0.035, RAIL_TOP - 0.004], [0.024, RAIL_TOP], [-0.024, RAIL_TOP], [-0.035, RAIL_TOP - 0.004], [-0.035, 0.178], [-0.014, 0.175], [-0.014, 0.158], [-0.065, 0.15], [-0.065, 0.135]]
            for(const g of sweep(line, profile.map(([r, y]) => [x + r, y]))) add(new THREE.Mesh(g, steel), false)
        }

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
        const cliff = tri(assets.dirtColor, 0.16).mul(color('#d8d2c6')).add(color('#1c1b18'))
        const meadow = mix(color('#5b8a2c'), color('#93ad3e'), tri(assets.forestColor, 0.12).g.mul(2.2))
        rock.colorNode = mix(cliff, meadow, normalWorld.y.smoothstep(0.2, 0.6))
        rock.emissiveNode = rock.colorNode.mul(0.12)
        const ashlar = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        ashlar.colorNode = tri(assets.dirtColor, 0.7).mul(color('#e4e0d6')).add(color('#26251f'))
        ashlar.emissiveNode = ashlar.colorNode.mul(0.14)
        const dark = new THREE.MeshBasicNodeMaterial({ color: '#050505', side: THREE.BackSide, fog: false })
        for(const [end, sign] of [[line[0], -1], [line.at(-1), 1]])
        {
            const out = end.t.clone().multiplyScalar(sign)          // hacia fuera de la vía
            const portal = new THREE.Group()
            portal.position.copy(end.p); portal.rotation.y = Math.atan2(out.x, out.z)   // +Z local: hacia dentro del monte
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
            // el monte
            const R0 = 19
            const hill = new THREE.SphereGeometry(R0, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2)
            const hp = hill.attributes.position
            for(let i = 0; i < hp.count; i++)
            {
                const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i)
                const k = 1 + Math.sin(x * 0.45 + z * 0.3) * 0.09 + Math.sin(z * 0.8 - x * 0.6) * 0.06 + Math.sin(y * 1.3 + x) * 0.04
                let nz = z * k
                const nx = x * k, ny = y * k * 0.72
                // el frente se recorta para dejar limpia la boca
                if(nz < -R0 + 3.2 && Math.abs(nx) < 6) nz = -R0 + 3.2
                hp.setXYZ(i, nx, ny, nz)
            }
            hill.computeVertexNormals()
            const mound = new THREE.Mesh(hill, rock)
            mound.position.set(0, -0.3, R0 - 2.4)
            mound.receiveShadow = true
            portal.add(mound)
            // recorte oscuro para que el monte no tape el hueco
            part(new THREE.PlaneGeometry(HW * 2, SPRING), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING / 2, 0.75)
            part(new THREE.CircleGeometry(HW, 24, 0, Math.PI), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING, 0.75)
            const centre = end.p.clone().addScaledVector(out, R0 - 2.4)
            colliders.circles.push({ x: centre.x, z: centre.z, r: R0 - 2 })
            colliders.boxes.push({ x: end.p.x, z: end.p.z, hw: 5.4, hd: 0.8, rot: portal.rotation.y, h: 6 })
        }

        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const spots = frames(9).slice(2, -2).filter(f => crossings.every(c => c.distanceTo(f.p) > 4.5))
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
            cull([h.base], [pole], 110)
            colliders.circles.push({ x: h.base.x, z: h.base.z, r: 0.14 })
        }
        const wire = []
        for(let i = 0; i < heads.length - 1; i++)
        {
            const a = heads[i], b = heads[i + 1]
            if(a.base.distanceTo(b.base) > 22) continue
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.45, 4.1])
            {
                const p = (t) =>
                {
                    const v = a.base.clone().addScaledVector(a.n, x).lerp(b.base.clone().addScaledVector(b.n, x), t)
                    v.y = y - Math.sin(Math.PI * t) * 0.24
                    return v
                }
                for(let k = 0; k < 8; k++) wire.push(p(k / 8), p((k + 1) / 8))
            }
        }
        group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), new THREE.LineBasicNodeMaterial({ color: '#1d1c1a' })))
    }
}
