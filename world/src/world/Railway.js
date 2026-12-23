import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, triplanarTexture, positionWorld, color, mix, normalWorld, float } from 'three/tsl'
import { day } from './daylight.js'
import { TUNNEL, STATION } from '../config.js'
import { batch } from './batch.js'
import { mulberry32, trackSamples, buildPaths, halts } from './shapes.js'
import { reach } from './Chunks.js'
import { loadModel } from './glb.js'
import { Luz } from './Luz.js'
import { Apeaderos } from './Apeaderos.js'
import { Via, GAUGE } from './Via.js'
import { billboards } from './Horizon.js'
import { valueNoise, fbm } from './noise.js'
import { timber, round, painted, woodMaterial, paintMaterial, signMaterial, signBoard, ironMaterial } from './madera.js'
import { worn } from './desgaste.js'
import { riverMargin } from './river.js'
import { albedo, tex, fromLibrary } from './materials.js'

// Vía del tren: balasto, piedras, traviesas, placas, raíles y poste de telégrafo con cables.
// Carril, traviesas y balasto: Via.js, a tamaño real (ancho ibérico, 1,668 m; cabeza del carril a 0,30 m).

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

export class Railway
{
    // piso de los apeaderos
    floorAt(x, z) { return this.stops.floorAt(x, z) }

    constructor({ scene, colliders, assets })
    {
        const rand = mulberry32(555)
        const R = (a, b) => a + rand() * (b - a)
        const group = new THREE.Group()
        scene.add(group)
        const add = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh); return mesh }

        const line = frames(1)

        // la vía: el mismo trazado, tendido con las piezas de blender/build_via.py
        const n = line.length - 1, frame = s => { const k = ((s % n) + n) % n, i = Math.floor(k), t = k - i, a = line[i], b = line[i + 1], tx = a.t.x + (b.t.x - a.t.x) * t, tz = a.t.z + (b.t.z - a.t.z) * t, l = Math.hypot(tx, tz); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: tx / l, tz: tz / l } }
        const loader = new THREE.TextureLoader(), base = import.meta.env.BASE_URL
        this.loadTexture = (name, shared) => shared ? tex(`m/${name}.webp`) : loader.loadAsync(`${base}tex/${name}.webp`)
        this.luz = new Luz(this.loadTexture); this.length = n
        this.ready = loadModel('via').then(({ scene: pieces }) => { this.via = new Via({ scene, luz: this.luz, pieces, detail: reach.near }); this.via.lay(frame, n) })
        // casillero de la vía, para saber a qué altura se pisa
        this.near = new Map(); for(let i = 0; i < n; i++) { const k = Math.round(line[i].x / 4) * 4096 + Math.round(line[i].z / 4); if(!this.near.has(k)) this.near.set(k, []); this.near.get(k).push(line[i]) }
        const wood = woodMaterial(), iron = ironMaterial(), paint = paintMaterial(), signs = signMaterial(), stone = fromLibrary('stone')

        // pasos a nivel: donde un camino cruza la vía, tablones enrasados con los raíles y aspas de aviso
        this.crossings = []
        const crossing = (at, f, width) =>
        {
            const g = new THREE.Group()
            g.position.copy(at); g.rotation.y = f.yaw
            group.add(g)
            const part = (geometry, material, x, y, z, rz = 0, ry = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(0, ry, rz, 'ZYX'); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh) }
            const long = width * 2 + 0.6
            for(const x of [-1.27, -1.02, -0.62, -0.372, -0.124, 0.124, 0.372, 0.62, 1.02, 1.27]) part(timber(0.235, long + R(-0.09, 0.05), 0.07, rand, { bend: 0.004 }).rotateX(Math.PI / 2).translate(0, 0, -long / 2), wood, x, 0.255 + R(-0.005, 0.005), 0, R(-0.014, 0.014), R(-0.003, 0.003))
            // rampas de tablón hasta el camino
            for(const s of [-1, 1]) for(let k = 0; k < 5; k++) part(timber(0.23, long + R(-0.22, -0.04), 0.06, rand, { bend: 0.004 }).rotateX(Math.PI / 2).translate(0, 0, -long / 2 + 0.05), wood, s * (1.52 + k * 0.235), 0.235 - k * 0.056, 0, -s * 0.235, R(-0.004, 0.004))
            this.crossings.push({ x: at.x, z: at.z, c: Math.cos(f.yaw), s: Math.sin(f.yaw), half: long / 2 })
            // señales: poste de madera pintado a mano, aspa de dos tablas atornilladas y tablilla de aviso
            for(const [sx, sz] of [[-3, width + 0.8], [3, -width - 0.8]])
            {
                const sign = new THREE.Group(); sign.position.set(sx, 0, sz); sign.rotation.set(R(-0.018, 0.018), sx > 0 ? 0 : Math.PI, R(-0.022, 0.022)); g.add(sign)
                const fix = (geometry, material, x, y, z, rx = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = mesh.receiveShadow = true; sign.add(mesh) }
                fix(painted(timber(0.135, 3.15, 0.135, rand, { from: -0.15, taper: 0.9, bend: 0.012, point: 0.07, cuts: [0.42, 0.84, 1.26, 1.68, 2.1] }), y => y > 2.1 || Math.floor(y / 0.42) % 2 === 0 ? 0 : 1), paint, 0, 0, 0)
                fix(timber(0.3, 0.26, 0.3, rand, { from: -0.16, taper: 0.86, jitter: 0.012 }), stone, 0, 0, 0)
                for(const [a, x] of [[0.8, 0.087], [-0.8, 0.118]]) fix(painted(timber(0.03, 1.36, 0.17, rand, { from: -0.68, bend: 0.004, cuts: [-0.45, 0.45] }), y => Math.abs(y) > 0.45 ? 1 : 0), paint, x, 2.5, 0, a + R(-0.03, 0.03))
                for(const [y, z] of [[2.5, 0], [2.5, 0.05], [1.925, 0.004], [1.755, -0.004]]) fix(new THREE.CylinderGeometry(0.014, 0.016, 0.016, 6).rotateZ(Math.PI / 2), iron, y > 2 ? 0.139 : 0.1, y, z)
                fix(signBoard(11, 1.02, 0.215, 0.025).rotateY(Math.PI / 2), signs, 0.082, 1.84, 0, R(-0.03, 0.03))
                const c = Math.cos(f.yaw), s2 = Math.sin(f.yaw)
                colliders.circles.push({ x: at.x + sx * c + sz * s2, z: at.z - sx * s2 + sz * c, r: 0.12 })
            }
        }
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
            const HW = 2.5, SPRING = 3.4
            for(const s of [-1, 1])
                for(let row = 0; row < 8; row++) block(row % 2 ? 0.75 : 0.95, 0.42, 1.1, s * (HW + 0.42), 0.22 + row * 0.44, 0, 0)
            for(let k = 0; k < 17; k++)
            {
                const a = Math.PI * (k + 0.5) / 17
                block(0.47, k === 8 ? 0.95 : 0.78, 1.15, Math.cos(a) * (HW + 0.36), SPRING + Math.sin(a) * (HW + 0.36), 0, a - Math.PI / 2)
            }
            for(let row = 0; row < 19; row++)
                for(let x = -6.2 + (row % 2) * 0.35; x <= 6.2; x += 0.72)
                {
                    const y = 0.22 + row * 0.42
                    if(Math.abs(x) < HW + 1.1 && Math.hypot(x, Math.max(0, y - SPRING)) < HW + 1.0) continue
                    if(y > 7.7 - Math.max(0, Math.abs(x) - 3.4) * 1.3) continue
                    block(0.68, 0.39, 0.5, x, y, 0.45, 0)
                }
            block(7, 0.3, 1.3, 0, 7.8, 0.2, 0)
            part(new THREE.BoxGeometry(HW * 2, SPRING + HW, 9), dark, 0, (SPRING + HW) / 2, 4.9)
            // recorte oscuro para que el monte no tape el hueco
            part(new THREE.PlaneGeometry(HW * 2, SPRING), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING / 2, 0.75)
            part(new THREE.CircleGeometry(HW, 24, 0, Math.PI), new THREE.MeshBasicNodeMaterial({ color: '#050505', fog: false, side: THREE.DoubleSide }), 0, SPRING, 0.75)
            colliders.boxes.push({ x: end.p.x, z: end.p.z, hw: 6.4, hd: 0.8, rot: portal.rotation.y, h: 7.6 })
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
                { const lim = reach - 1.4 + Math.pow(Math.max(0, Math.abs(nx) - 5.8), 1.5) * 0.9; nz = THREE.MathUtils.clamp(nz, -lim, lim) }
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
                const angle = R(0, Math.PI * 2), lx = mouth ? side * R(6.6, 11) : Math.cos(angle) * R(19, 24), lz = mouth ? end * (reach + R(-3, 1.8)) : Math.sin(angle) * R(19, 24)
                if(!mouth && Math.abs(lx) < 7) continue
                const c = Math.cos(mound.rotation.y), sn = Math.sin(mound.rotation.y), x = mid.x + lx * c + lz * sn, z = mid.z - lx * sn + lz * c
                crags.push({ x, z, y: -0.25 * s, s, kind: Math.floor(rand() * assets.boulders.length), rot: R(0, 6.28), rand: rand() }); if(s > 0.8) colliders.circles.push({ x, z, r: s * 0.6, ghost: true })
            }
            assets.placeBoulders(scene, crags, 130, colliders)
        }

        // apeaderos (Apeaderos.js); el del pueblo es la estación (Train.js)
        this.stops = new Apeaderos({ scene, luz: this.luz, colliders })
        for(const h of halts().slice(1)) this.stops.place({ name: h.name, x: h.x + h.nx * 0.75, z: h.z + h.nz * 0.75 }, h.yaw) // gálibo de los coches de 17 m
        this.halts = this.stops.list
        this.ready = Promise.all([this.ready, Promise.all([loadModel('apeadero'), this.luz.bake('estacion_apeadero')]).then(([m, light]) => this.stops.build(m.scene, light))])


        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const stops = halts()
        const spots = frames(9).slice(0, -1).filter(f => crossings.every(c => c.distanceTo(f.p) > 4.5)
            && stops.every(h => Math.hypot(h.x - f.x, h.z - f.z) > 12) && !(f.z > 30 && f.x > STATION.x - 38 && f.x < STATION.x + 40) && Math.hypot(f.x - TUNNEL.x, f.z - TUNNEL.z) > 23 && riverMargin(f.x + f.n.x * 2.8, f.z + f.n.z * 2.8) > 0.4)
        const porcelain = new THREE.MeshStandardNodeMaterial({ roughness: 0.38 }); porcelain.colorNode = worn(color('#c9d2c6'), 'stone')
        const cup = new THREE.LatheGeometry([[0.018, -0.06], [0.05, -0.055], [0.052, -0.035], [0.034, -0.015], [0.042, 0], [0.042, 0.012], [0.026, 0.028], [0.03, 0.045], [0.02, 0.06], [0, 0.063]].map(([r, y]) => new THREE.Vector2(r, y)), 9), pin = new THREE.CylinderGeometry(0.009, 0.009, 0.1, 5), strap = new THREE.CylinderGeometry(0.089, 0.091, 0.035, 11, 1, true)
        const heads = spots.map(f => ({ base: f.p.clone().addScaledVector(f.n, 2.8), n: f.n, yaw: f.yaw }))
        for(const h of heads)
        {
            const pole = new THREE.Group()
            pole.position.copy(h.base)
            pole.rotation.y = h.yaw
            const part = (geometry, material, x, y, rz = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, 0); mesh.rotation.z = rz; mesh.castShadow = true; mesh.receiveShadow = true; pole.add(mesh) }
            // tronco descortezado, algo torcido, con las crucetas atornilladas cada una a su aire
            part(round(0.118, 0.078, 4.85, rand, { from: -0.2, bend: R(0.02, 0.055) }), wood, 0, 0)
            for(const y of [4.3, 3.95]) { part(timber(0.085, 1.12 + R(-0.03, 0.05), 0.075, rand, { bend: 0.006 }).translate(0, -0.56, 0).rotateZ(Math.PI / 2).translate(0, 0, 0.085), wood, 0, y, R(-0.014, 0.014)); part(strap, iron, 0, y + R(-0.01, 0.01)) }
            for(const s of [-1, 1]) part(new THREE.BoxGeometry(0.5, 0.03, 0.008).translate(0, 0, 0.128), iron, s * 0.2, 4.1, s * 0.72)
            for(const x of [-0.46, -0.24, 0.24, 0.46]) for(const y of [4.42, 4.07]) { part(cup, porcelain, x, y); part(pin, iron, x, y - 0.08) }
            group.add(pole)
            colliders.circles.push({ x: h.base.x, z: h.base.z, r: 0.14 })
        }
        const wire = []
        for(let i = 0; i < heads.length; i++)
        {
            const a = heads[i], b = heads[(i + 1) % heads.length]
            if(a.base.distanceTo(b.base) > 72) continue // sobre el lago, un vano largo; en la estación el tendido va soterrado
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

    // altura del balasto y de los tablones de los pasos a nivel, o null lejos de la vía
    heightAt(x, z)
    {
        for(const c of this.crossings)
        {
            const dx = x - c.x, dz = z - c.z, side = Math.abs(dx * c.c - dz * c.s), along = Math.abs(dx * c.s + dz * c.c)
            if(along < c.half && side < 2.6) return side < 1.4 ? 0.29 : 0.29 * (2.6 - side) / 1.2
        }
        let best = 2.35; const i = Math.round(x / 4), j = Math.round(z / 4)
        for(let a = -1; a < 2; a++) for(let b = -1; b < 2; b++) for(const f of this.near.get((i + a) * 4096 + j + b) ?? [])
        {
            const dx = x - f.x, dz = z - f.z; if(Math.abs(dx * f.t.x + dz * f.t.z) < 0.8) best = Math.min(best, Math.abs(dx * f.t.z - dz * f.t.x))
        }
        return best < 2.35 ? 0.12 * Math.min(1, (2.35 - best) / 0.8) : null
    }
}
