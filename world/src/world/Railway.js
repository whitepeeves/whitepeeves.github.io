import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, triplanarTexture, positionWorld, color, normalWorld, float, positionView, smoothstep } from 'three/tsl'
import { day } from './daylight.js'
import { TUNNELS, STATION, LINES, CITY } from '../config.js'
import { batch } from './batch.js'
import { TRAILS, TRESTLE } from './wild.js'
import { mulberry32, lineSamples, buildPaths, halts } from './shapes.js'
import { cull, reach } from './Chunks.js'
import { loadModel } from './glb.js'
import { Luz } from './Luz.js'
import { Via, GAUGE } from './Via.js'
import { billboards } from './Horizon.js'
import { valueNoise, fbm } from './noise.js'
import { placeLamps } from './Farolas.js'
import { plankTexture, signTexture } from './textures.js'
import { riverMargin } from './river.js'
import { tex } from './materials.js'

// Vía del tren: balasto, piedras, traviesas, placas, raíles y poste de telégrafo con cables.
// Carril, traviesas y balasto: Via.js, a tamaño real (ancho ibérico, 1,668 m; cabeza del carril a 0,30 m).

// puntos del trazado (circuito cerrado) con su tangente y su normal lateral
function frames(step, k)
{
    const points = lineSamples(k, step)
    const n = points.length - 1          // el último repite el primero
    return points.map((p, i) =>
    {
        const t = points[(i + 1) % n].clone().sub(points[(i - 1 + n) % n]).normalize()
        return { p, t, n: new THREE.Vector3(-t.z, 0, t.x), yaw: Math.atan2(t.x, t.z), x: p.x, z: p.z }
    })
}

// las sendas que pasan por encima de un túnel o por debajo del puente no cruzan la vía
const walkableOver = (x, z) => TUNNELS.every(t => Math.abs(x - t.x) > 12 || z > t.z0 || z < t.z1) && TRESTLE.points.every(p => Math.hypot(p.x - x, p.z - z) > 9)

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

        const lines = LINES.map((_, k) => frames(1, k))

        // la vía: el mismo trazado, tendido con las piezas de blender/build_via.py
        const framer = line => { const n = line.length - 1; return s => { const k = ((s % n) + n) % n, i = Math.floor(k), t = k - i, a = line[i], b = line[i + 1], tx = a.t.x + (b.t.x - a.t.x) * t, tz = a.t.z + (b.t.z - a.t.z) * t, l = Math.hypot(tx, tz); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: tx / l, tz: tz / l } } }
        const loader = new THREE.TextureLoader(), base = import.meta.env.BASE_URL
        this.loadTexture = (name, shared) => shared ? tex(`m/${name}.webp`) : loader.loadAsync(`${base}tex/${name}.webp`)
        this.luz = new Luz(this.loadTexture)
        this.ready = loadModel('via').then(({ scene: pieces }) => { this.via = new Via({ scene, luz: this.luz, pieces, detail: reach.near }); for(const line of lines) this.via.lay(framer(line), line.length - 1) })
        // casillero de la vía, para saber a qué altura se pisa
        this.near = new Map(); for(const line of lines) for(let i = 0; i < line.length - 1; i++) { const k = Math.round(line[i].x / 4) * 4096 + Math.round(line[i].z / 4); if(!this.near.has(k)) this.near.set(k, []); this.near.get(k).push(line[i]) }
        const wood = new THREE.MeshStandardNodeMaterial({ map: plankTexture([1, 1], [86, 62, 44]), roughness: 0.92 }), iron = new THREE.MeshStandardNodeMaterial({ color: '#4a3d34', roughness: 0.6, metalness: 0.7 })

        // pasos a nivel: donde un camino cruza la vía, tablones enrasados con los raíles y aspas de aviso
        this.crossings = []
        const crossing = (at, f, width) =>
        {
            const g = new THREE.Group()
            g.position.copy(at); g.rotation.y = f.yaw
            group.add(g)
            const part = (geometry, material, x, y, z, rz = 0, ry = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(0, ry, rz); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh) }
            const long = width * 2 + 0.6
            for(const x of [-1.27, -1.02, -0.62, -0.372, -0.124, 0.124, 0.372, 0.62, 1.02, 1.27]) part(new THREE.BoxGeometry(0.235, 0.07, long), wood, x, 0.255 + R(-0.004, 0.004), 0, R(-0.01, 0.01))
            // rampas de tablón hasta el camino
            for(const s of [-1, 1]) for(let k = 0; k < 5; k++) part(new THREE.BoxGeometry(0.232, 0.06, long - 0.1), wood, s * (1.52 + k * 0.235), 0.235 - k * 0.056, 0, -s * 0.235)
            this.crossings.push({ x: at.x, z: at.z, c: Math.cos(f.yaw), s: Math.sin(f.yaw), half: long / 2 })
            const white = new THREE.MeshStandardNodeMaterial({ color: '#e9e4d6', roughness: 0.6 }), red = new THREE.MeshStandardNodeMaterial({ color: '#a3261c', roughness: 0.6 })
            for(const [sx, sz] of [[-3, width + 0.8], [3, -width - 0.8]])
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
        const roads = [...buildPaths(), ...TRAILS.map(t => ({ points: t.points.map(p => [p[0], p[1]]), r: Math.max(1.1, t.r) }))]
        const crossings = []
        for(const road of roads)
            for(let i = 1; i < road.points.length; i++) for(const line of lines)
                for(let j = 1; j < line.length; j++)
                {
                    const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i], c = line[j - 1].p, d = line[j].p
                    if((d.x - ax > 2 && d.x - bx > 2) || (ax - d.x > 2 && bx - d.x > 2) || (d.z - az > 2 && d.z - bz > 2) || (az - d.z > 2 && bz - d.z > 2)) continue
                    const den = (bx - ax) * (d.z - c.z) - (bz - az) * (d.x - c.x)
                    if(Math.abs(den) < 1e-6) continue
                    const u = ((c.x - ax) * (d.z - c.z) - (c.z - az) * (d.x - c.x)) / den, v = ((c.x - ax) * (bz - az) - (c.z - az) * (bx - ax)) / den
                    if(u < 0 || u > 1 || v < 0 || v > 1 || (az < -150 && !walkableOver(ax, az))) continue
                    const hit = new THREE.Vector3(ax + (bx - ax) * u, 0, az + (bz - az) * u)
                    if(crossings.every(o => o.distanceTo(hit) > 6)) { crossings.push(hit); crossing(hit, line[j], road.r) }
                }

        // sillería de los andenes; los túneles y el puente están en Tunnels.js
        const tri = (map, scale) => triplanarTexture(texture(map), null, null, float(scale), positionWorld, normalWorld).rgb
        const ashlar = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        ashlar.colorNode = tri(assets.dirtColor, 0.7).mul(color('#e4e0d6')).add(color('#26251f'))

        // apeaderos: andén de piedra con tablones, marquesina, banco, farola, rótulo y señal
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.75, ...o })
        const trim = paint('#e9e4d6'), green = paint('#35604a'), tile = paint('#8f3f2a'), redPaint = paint('#a3261c'), black = paint('#1c1c1e', { metalness: 0.6, roughness: 0.45 })
        const glow = paint('#ffe2a8', { emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.8 })
        const face = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        face.colorNode = ashlar.colorNode.mul(0.8)
        for(const stop of halts().filter(h => !h.own)) // el del pueblo es la estación (Train.js) y el de la ciudad, la suya
        {
            const h = { ...stop, x: stop.x + stop.nx * 0.75, z: stop.z + stop.nz * 0.75 } // gálibo de los coches de 17 m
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
            // rótulos
            const sign = new THREE.MeshStandardNodeMaterial({ map: signTexture(h.name, { width: 768, height: 192, sub: null, font: '84px Rye, Georgia, serif' }), roughness: 0.8 })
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
            for(const x of [-5.9, 5.9]) { const q = at(x, 2.75); colliders.circles.push({ ...q, r: 0.2 }); (this.posts ??= []).push({ ...q, y: 0.45, turn: h.yaw, scale: 0.92 }) }
            colliders.circles.push({ ...at(9.2, 1.9), r: 0.14 })
            batch(g)
            cull([{ x: h.x, z: h.z }], [g], 140)
        }

        this.lamps = placeLamps(scene, this.posts)

        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const stops = halts()
        // ni bajo la nave de Iron Bay, ni donde el poste caería sobre otra vía
        const every = LINES.flatMap((_, k) => lineSamples(k, 1.5)), clear = f => { const x = f.p.x + f.n.x * 2.8, z = f.p.z + f.n.z * 2.8; return !(Math.abs(x - CITY.x) < 64 && z > -44 && z < 0) && every.every(q => Math.hypot(q.x - x, q.z - z) > 2.5) }
        const spots = LINES.flatMap((_, k) => frames(9, k).slice(0, -1).map((f, i) => Object.assign(f, { line: k }))).filter(f => clear(f) && crossings.every(c => c.distanceTo(f.p) > 4.5)
            && stops.every(h => Math.hypot(h.x - f.x, h.z - f.z) > 12) && !(f.z > 30 && f.x > STATION.x - 38 && f.x < STATION.x + 40) && TUNNELS.every(t => Math.abs(f.x - t.x) > 30 || f.z > t.z0 + 24 || f.z < t.z1 - 24) && TRESTLE.points.every(p => Math.hypot(p.x - f.x, p.z - f.z) > 4) && riverMargin(f.x + f.n.x * 2.8, f.z + f.n.z * 2.8) > 0.4)
        const porcelain = new THREE.MeshStandardNodeMaterial({ color: '#dfe8e4', roughness: 0.25 })
        const post = new THREE.CylinderGeometry(0.07, 0.11, 4.6, 9), arm = new THREE.BoxGeometry(1.1, 0.08, 0.09)
        const cup = new THREE.CylinderGeometry(0.035, 0.05, 0.11, 8), brace = new THREE.BoxGeometry(0.62, 0.04, 0.04)
        const heads = spots.map(f => ({ base: f.p.clone().addScaledVector(f.n, 2.8), n: f.n, yaw: f.yaw, line: f.line }))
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
            const a = heads[i], b = heads[i + 1]?.line === a.line ? heads[i + 1] : heads.find(h => h.line === a.line)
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
        // una línea nunca mide menos de un píxel: de lejos se aclara, o el tendido parecería una maroma
        const wires = new THREE.LineBasicNodeMaterial({ color: '#2a2825', transparent: true, depthWrite: false }); wires.opacityNode = smoothstep(120, 6, positionView.length()).mul(0.72).add(0.1)
        group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), wires))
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
