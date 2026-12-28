import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture, triplanarTexture, positionWorld, color, normalWorld, float, positionView, smoothstep } from 'three/tsl'
import { day } from './daylight.js'
import { TUNNELS, STATION, LINES, CITY } from '../config.js'
import { batch } from './batch.js'
import { TRAILS, TRESTLE } from './wild.js'
import { mulberry32, lineSamples, buildPaths, halts } from './shapes.js'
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
import { tex, fromLibrary } from './materials.js'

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
    // piso de los apeaderos
    floorAt(x, z) { return this.stops.floorAt(x, z) }

    constructor({ scene, colliders, assets })
    {
        const rand = mulberry32(555)
        const R = (a, b) => a + rand() * (b - a)
        const group = this.group = new THREE.Group()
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
        const wood = woodMaterial(), iron = ironMaterial(), paint = paintMaterial(), signs = signMaterial(), stone = fromLibrary('stone')

        // pasos a nivel: donde un camino cruza la vía, tablones enrasados con los raíles y aspas de aviso
        this.crossings = []; const tabla = wood.clone(); tabla.userData = { ...wood.userData, snow: 'camino' } // la gente y los carros los barren: no se quedan en blanco
        const crossing = this.cross = (at, f, width, group = this.group) =>
        {
            const g = new THREE.Group()
            g.position.copy(at); g.rotation.y = f.yaw
            group.add(g)
            const part = (geometry, material, x, y, z, rz = 0, ry = 0) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z); mesh.rotation.set(0, ry, rz, 'ZYX'); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh) }
            const long = width * 2 + 0.6
            for(const x of [-1.27, -1.02, -0.62, -0.372, -0.124, 0.124, 0.372, 0.62, 1.02, 1.27]) part(timber(0.235, long + R(-0.09, 0.05), 0.07, rand, { bend: 0.004 }).rotateX(Math.PI / 2).translate(0, 0, -long / 2), tabla, x, 0.255 + R(-0.005, 0.005), 0, R(-0.014, 0.014), R(-0.003, 0.003))
            // rampas de tablón hasta el camino
            for(const s of [-1, 1]) for(let k = 0; k < 5; k++) part(timber(0.23, long + R(-0.22, -0.04), 0.06, rand, { bend: 0.004 }).rotateX(Math.PI / 2).translate(0, 0, -long / 2 + 0.05), tabla, s * (1.52 + k * 0.235), 0.235 - k * 0.056, 0, -s * 0.235, R(-0.004, 0.004))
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

        // apeaderos (Apeaderos.js); el del pueblo es la estación (Train.js) y el de la ciudad, la suya (City.js)
        this.stops = new Apeaderos({ scene, luz: this.luz, colliders })
        for(const h of halts().filter(h => !h.own)) this.stops.place({ name: h.name, x: h.x + h.nx * 0.75, z: h.z + h.nz * 0.75 }, h.yaw) // gálibo de los coches de 17 m
        this.halts = this.stops.list
        this.ready = Promise.all([this.ready, Promise.all([loadModel('apeadero'), this.luz.bake('estacion_apeadero')]).then(([m, light]) => this.stops.build(m.scene, light))])


        // telégrafo: postes con cruceta y aisladores, y cables que cuelgan entre ellos
        const stops = halts()
        // ni bajo la nave de Iron Bay, ni donde el poste caería sobre otra vía
        const every = LINES.flatMap((_, k) => lineSamples(k, 1.5)), clear = f => { const x = f.p.x + f.n.x * 2.8, z = f.p.z + f.n.z * 2.8; return !(Math.abs(x - CITY.x) < 64 && z > -44 && z < 0) && every.every(q => Math.hypot(q.x - x, q.z - z) > 2.5) }
        const spots = LINES.flatMap((_, k) => frames(9, k).slice(0, -1).map((f, i) => Object.assign(f, { line: k }))).filter(f => clear(f) && crossings.every(c => c.distanceTo(f.p) > 4.5)
            && stops.every(h => Math.hypot(h.x - f.x, h.z - f.z) > 12) && !(f.z > 30 && f.x > STATION.x - 38 && f.x < STATION.x + 40) && TUNNELS.every(t => Math.abs(f.x - t.x) > 30 || f.z > t.z0 + 24 || f.z < t.z1 - 24) && TRESTLE.points.every(p => Math.hypot(p.x - f.x, p.z - f.z) > 4) && riverMargin(f.x + f.n.x * 2.8, f.z + f.n.z * 2.8) > 0.4)
        const porcelain = new THREE.MeshStandardNodeMaterial({ roughness: 0.38 }); porcelain.colorNode = worn(color('#c9d2c6'), 'stone')
        const cup = new THREE.LatheGeometry([[0.018, -0.06], [0.05, -0.055], [0.052, -0.035], [0.034, -0.015], [0.042, 0], [0.042, 0.012], [0.026, 0.028], [0.03, 0.045], [0.02, 0.06], [0, 0.063]].map(([r, y]) => new THREE.Vector2(r, y)), 9), pin = new THREE.CylinderGeometry(0.009, 0.009, 0.1, 5), strap = new THREE.CylinderGeometry(0.089, 0.091, 0.035, 11, 1, true)
        const heads = spots.map(f => ({ base: f.p.clone().addScaledVector(f.n, 2.8), n: f.n, yaw: f.yaw, line: f.line }))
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
        const wires = this.wires = new THREE.LineBasicNodeMaterial({ color: '#2a2825', transparent: true, depthWrite: false }); wires.opacityNode = smoothstep(120, 6, positionView.length()).mul(0.72).add(0.1)
        if(wire.length) group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), wires))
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
