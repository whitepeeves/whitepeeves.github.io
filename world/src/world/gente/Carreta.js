import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { snowRides } from '../snowcover.js'
import { fromLibrary } from '../materials.js'

// Una carreta con su caballo y quien la lleva. El modelo (blender/build_puerto.py) viene de una pieza: aquí se le separan las ruedas, para
// que rueden, y las varas con el tren delantero, para que gire con el caballo. La caja va detrás, a remolque del eje, como las de verdad.
const TYPES = {
    carretero: { zf: 1.15, zr: -1.05, wheels: [[0.94, 0.46, 1.15, 0.5, 1], [0.98, 0.62, -1.05, 0.66, 0]], shaft: (z, y) => z > 1.5 && y < 1.02, seats: [{ x: -0.36, y: 1.65, z: 1.3 }, { x: 0.36, y: 1.65, z: 1.3 }], hold: [1.95, 1.72] },
    simon: { zf: 1.0, zr: -0.72, wheels: [[0.74, 0.44, 1.0, 0.47, 1], [0.8, 0.58, -0.72, 0.61, 0]], shaft: (z, y) => z > 1.4 && y < 1.0, seats: [{ x: -0.24, y: 1.6, z: 1.0 }, { x: 0.26, y: 1.6, z: 1.0 }], hold: [1.9, 1.42] },
}
const HORSE = 2.95, ease = (dt, k) => 1 - Math.exp(-dt * k), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const cuts = new Map()

// reparte los triángulos de un modelo en trozos: caja, varas, ruedas delanteras y traseras (cada una con su centro en el origen)
// vacia: sin los barriles y sacos que trae de serie
function split(name, source, vacia)
{
    const id = name + (vacia ? '-' : ''); if(cuts.has(id)) return cuts.get(id); const T = TYPES[name], out = []; source.updateMatrixWorld(true); const v = new THREE.Vector3()
    source.traverse(o =>
    {
        if(!o.isMesh || !o.geometry.index) return; const g = o.geometry, P = g.attributes.position, ix = g.index, n = P.count, at = new Float32Array(n * 3), M = o.matrixWorld; for(let i = 0; i < n; i++) v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(at, i * 3)
        const lists = new Map(), what = (a, b, c) =>
        {
            const t = [a, b, c]; for(const [k, [wx, wy, wz, r]] of T.wheels.entries()) for(const s of [-1, 1]) if(t.every(i => { const x = at[i * 3] * s; return x > wx - 0.145 && x < wx + 0.16 && Math.hypot(at[i * 3 + 1] - wy, at[i * 3 + 2] - wz) < r }) && !(name === 'simon' && /iron/.test(o.material.name) && t.every(i => Math.abs(at[i * 3 + 2]) < 0.2))) return `r${k}${s}`
            return t.every(i => T.shaft(at[i * 3 + 2], at[i * 3 + 1])) ? 'varas' : 'caja'
        }
        for(let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = ix.getX(i + 1), c = ix.getX(i + 2), k = what(a, b, c); if(vacia && k === 'caja' && /planks|iron|canvas/.test(o.material.name) && [a, b, c].every(i => at[i * 3 + 1] > 1.07 && Math.abs(at[i * 3]) < 0.8 && at[i * 3 + 2] < 1.28)) continue; (lists.get(k) ?? lists.set(k, []).get(k)).push(a, b, c) }
        const N = new THREE.Matrix3().getNormalMatrix(M)
        for(const [k, l] of lists)
        {
            const w = k[0] === 'r' ? T.wheels[+k[1]] : null, s = k.endsWith('-1') ? -1 : 1, off = w ? [w[0] * s, w[1], w[2]] : k === 'varas' ? [0, 0, T.zf] : [0, 0, 0], map = new Map(), order = [], idx = l.map(i => { if(!map.has(i)) { map.set(i, order.length); order.push(i) } return map.get(i) }), geo = new THREE.BufferGeometry()
            for(const [an, a] of Object.entries(g.attributes))
            {
                const z = a.itemSize, d = new Float32Array(order.length * z); order.forEach((i, j) => { if(an === 'position') for(let q = 0; q < 3; q++) d[j * 3 + q] = at[i * 3 + q] - off[q]; else if(an === 'normal') v.fromBufferAttribute(a, i).applyMatrix3(N).normalize().toArray(d, j * 3); else for(let q = 0; q < z; q++) d[j * z + q] = a.getComponent(i, q) }); geo.setAttribute(an, new THREE.BufferAttribute(d, z))
            }
            geo.setIndex(idx); geo.computeBoundingSphere(); out.push({ part: k[0] === 'r' ? k : k, geo, material: o.material, at: off })
        }
    })
    cuts.set(id, out); return out
}

// Lo que cuelga de un carromato de camino: toldo de lona sobre aros de fresno (con su panza entre aro y aro y la boca fruncida),
// barrica de agua en el costado, cubo bajo el eje, farol en el pescante y la palanca del freno.
let kit = null
function avios()
{
    if(kit) return kit
    const lona = fromLibrary('tela', { repeat: 5, side: THREE.DoubleSide, color: '#e2d3b0' }), palo = fromLibrary('drift', { repeat: 1.5, color: '#b08b62' }), hierro = fromLibrary('iron'), HOOPS = [-1.62, -0.98, -0.34, 0.3, 0.94], W = 0.86, LOW = 1.12, TOP = 2.3
    const arch = (a, k = 1) => [Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.62) * W * k, LOW + Math.pow(Math.max(0, Math.sin(a)), 0.78) * (TOP - LOW) * (0.35 + 0.65 * k)]
    const U = 40, Z = 56, pos = [], st = [], ix = [], z0 = HOOPS[0] - 0.24, z1 = HOOPS.at(-1) + 0.12
    for(let i = 0; i <= Z; i++) for(let j = 0; j <= U; j++)
    {
        const t = i / Z, z = z0 + (z1 - z0) * t, a = j / U * Math.PI; let sag = 0; for(let h = 0; h < HOOPS.length - 1; h++) if(z > HOOPS[h] && z < HOOPS[h + 1]) sag = Math.sin((z - HOOPS[h]) / (HOOPS[h + 1] - HOOPS[h]) * Math.PI)
        const mouth = Math.max(0, HOOPS[0] - z) / 0.24 + Math.max(0, z - HOOPS.at(-1)) / 0.12, pucker = Math.sin(a * 23) * 0.022 * mouth + Math.sin(a * 9 + z * 5) * 0.006, [x, y] = arch(a, 1 - mouth * mouth * (z < 0 ? 0.4 : 0.08) - sag * 0.045 * Math.sin(a) + pucker)
        pos.push(x * (1 + 0.02), y + 0.02 - sag * 0.035 * Math.sin(a), z); st.push(a * 0.42, z * 0.33)
    }
    for(let i = 0; i < Z; i++) for(let j = 0; j < U; j++) { const a = i * (U + 1) + j; ix.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1) }
    const cloth = new THREE.BufferGeometry(); cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2)); cloth.setIndex(ix); cloth.computeVertexNormals()
    const tube = (pts, r, n = 20, s = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, s), hoops = HOOPS.map(z => tube(Array.from({ length: 15 }, (_, i) => { const [x, y] = arch(i / 14 * Math.PI, 0.985); return [x, i % 14 ? y : 0.92, z] }), 0.016, 30))
    const lash = [-1, 1].flatMap(s => HOOPS.map(z => tube([[s * 0.885, 1.2, z + 0.1], [s * 0.9, 1.06, z + 0.06], [s * 0.88, 0.95, z + 0.1]], 0.006, 6, 5))), hem = [-1, 1].map(s => tube([[s * 0.886, 1.13, z0 + 0.1], [s * 0.89, 1.12, -0.3], [s * 0.886, 1.13, z1 - 0.1]], 0.009, 20, 5))
    // barrica: duelas con panza y tres aros
    const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), keg = at(new THREE.LatheGeometry([[0, -0.24], [0.13, -0.24], [0.158, -0.12], [0.168, 0], [0.158, 0.12], [0.13, 0.24], [0, 0.235]].map(p => new THREE.Vector2(...p)), 22), 1.04, 0.9, -0.35), rings = [-0.17, 0, 0.17].map(y => at(new THREE.TorusGeometry(0.168 - Math.abs(y) * 0.13, 0.006, 6, 26), 1.04, 0.9 + y, -0.35, Math.PI / 2)), shelf = new THREE.BoxGeometry(0.34, 0.03, 0.36).translate(1.03, 0.65, -0.35)
    const pail = at(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 20, 1, true), 0.12, 0.42, -1.72), pailIron = [0.09, -0.08].map(y => at(new THREE.TorusGeometry(0.115 + y * 0.12, 0.006, 5, 22), 0.12, 0.42 + y, -1.72, Math.PI / 2)), bail = tube([[-0.01, 0.52, -1.72], [0.12, 0.72, -1.72], [0.25, 0.52, -1.72]], 0.005, 12, 5), foot = new THREE.CircleGeometry(0.1, 18).rotateX(-Math.PI / 2).translate(0.12, 0.33, -1.72)
    const lever = [tube([[-0.93, 0.62, 1.0], [-0.95, 1.2, 1.12], [-0.97, 1.72, 1.32]], 0.014, 12, 7), at(new THREE.SphereGeometry(0.028, 10, 8), -0.97, 1.74, 1.33)]
    const L = [-0.66, 1.98, 1.02], lamp = [at(new THREE.CylinderGeometry(0.055, 0.065, 0.03, 14), L[0], L[1] - 0.11, L[2]), at(new THREE.ConeGeometry(0.062, 0.06, 14), L[0], L[1] + 0.1, L[2]), tube([[L[0] - 0.05, L[1] + 0.07, L[2]], [L[0], L[1] + 0.2, L[2]], [L[0] + 0.05, L[1] + 0.07, L[2]]], 0.004, 10, 5), ...[0, 1, 2, 3].map(i => at(new THREE.CylinderGeometry(0.004, 0.004, 0.18, 5), L[0] + Math.cos(i * 1.57) * 0.055, L[1], L[2] + Math.sin(i * 1.57) * 0.055))], glass = at(new THREE.CylinderGeometry(0.042, 0.05, 0.16, 14), ...L)
    const join = (list) => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g)), vidrio = new THREE.MeshStandardNodeMaterial({ color: '#f3dfae', roughness: 0.25, emissive: '#ffb44a', emissiveIntensity: 0.25 })
    return kit = { toldo: [[cloth, lona], [join([...hoops]), palo], [join([...lash, ...hem]), lona]], enseres: [[join([keg, shelf, pail, foot]), palo], [join([...rings, ...pailIron, bail, ...lever]), hierro]], farol: [[join(lamp), hierro], [glass, vidrio]] }
}

export class Carreta
{
    constructor({ scene, colliders, trazador, name, model, horse, pace, vacia = false, toldo = false })
    {
        Object.assign(this, { scene, colliders, trazador, name, horse, pace }); this.T = TYPES[name]; this.group = new THREE.Group(); this.fore = new THREE.Group(); this.fore.position.z = this.T.zf; this.group.add(this.fore); this.axles = [[], []]
        for(const { part, geo, material, at } of split(name, model, vacia))
        {
            const m = new THREE.Mesh(geo, material); m.castShadow = !material.transparent; m.receiveShadow = true; const k = part[0] === 'r' ? +part[1] : -1
            if(k < 0) { (part === 'varas' ? this.fore : this.group).add(m); continue }
            m.position.set(at[0], at[1], at[2] - (k === 0 ? this.T.zf : 0)); (k === 0 ? this.fore : this.group).add(m); this.axles[k].push(m)
        }
        if(name === 'carretero') for(const [g, material] of [...avios().enseres, ...(toldo ? [...avios().toldo, ...avios().farol] : [])]) { const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; this.group.add(m) }
        // riendas: de las manos a la boca del caballo, con su comba
        const [hy, hz] = this.T.hold, seat = this.T.seats[0], line = (s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[seat.x + s * 0.13, hy, hz], [s * 0.2, 1.62, 2.5], [s * 0.2, 1.52, 3.35], [s * 0.12, 1.58, HORSE + 1.02]].map(p => new THREE.Vector3(...p))), 18, 0.009, 4); this.reins = new THREE.Group(); const hide = new THREE.MeshStandardNodeMaterial({ color: '#2a1c14', roughness: 0.7 }); for(const s of [-1, 1]) this.reins.add(new THREE.Mesh(line(s), hide)); this.group.add(this.reins)
        snowRides(this.group); this.group.visible = false; scene.add(this.group); this.box = { x: 0, z: 9000, hw: 1.02, hd: 3.2, rot: 0, h: 2.2, lid: 2.6, moving: true, off: true }; colliders.boxes.push(this.box)
        this.s = 0; this.speed = 0; this.stop = 0; this.ends = [0, 0]; this.x = 0; this.z = 0; this.y = 0; this.yaw = 0; this.steer = 0; this.roll = 0; this.d = 999; this.wheels = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 })); this.F = {}; this.H = {}; this.people = []; this.seed = Math.random()
    }
    put(via, s) { this.via = via; this.s = s; this.near = false; this.speed = this.pace; this.stop = 0; this.last = -1 }

    // held: hay alguien delante o el cochero está hablando
    update(dt, eye, held)
    {
        const v = this.via, T = this.T; if(!v) return; const F = v.at(this.s, this.F); this.d = Math.hypot(F.x - eye.x, F.z - eye.z); const near = this.d < 150
        // en cada punta para un rato: carga, descarga y da un respiro al caballo
        if(this.stop > 0) this.stop -= dt; else for(let k = 0; k < 2; k++) { const g = v.ends[k] - 14 - this.s; if(g < 0.4 && g > -0.6 && this.last !== k) { this.last = k; this.stop = 14 + Math.random() * 16 } }
        const a = v.at(this.s - 1).yaw, b = v.at(this.s + 3.2, this.H).yaw, bend = Math.abs(wrap(b - a)), slope = ((this.H.y ?? 0) - F.y) / 3.2; let want = held || this.stop > 0 ? 0 : this.pace / (1 + bend * 1.5) * clamp(1 - slope * 1.6, 0.55, 1.1); const free = this.trazador.clear(v, this.s, 3.2); if(free < 16) want = Math.min(want, Math.sqrt(2 * 0.7 * Math.max(0, free - 0.1)))
        if(this.stop <= 0 && !held) { const k = v.ends.find((e, i) => i !== this.last && e - 14 > this.s && e - 14 - this.s < 5); if(k) want = Math.min(want, 0.5 + (k - 14 - this.s) * 0.45) }
        this.speed += clamp(want - this.speed, -(held ? 3.2 : 1.6) * dt, 0.7 * dt); if(this.speed < 0.02 && want === 0) this.speed = 0; this.s += this.speed * dt; if(this.s > v.length) { this.s -= v.length }
        this.group.visible = near && this.d < 140; this.box.off = this.d > 60; const h = this.horse; h.led = true
        if(!near) { this.near = false; h.x = F.x; h.z = F.z + 0; h.hidden = true; this.x = F.x; this.z = F.z; return }
        h.hidden = false; const wb = T.zf - T.zr; v.at(this.s, F); if(!this.near) { this.near = true; const q = v.at(this.s - wb); this.R = { x: q.x, z: q.z }; this.steer = 0; this.fy = null }
        const R = this.R, dx = F.x - R.x, dz = F.z - R.z, l = Math.hypot(dx, dz) || 1; R.x = F.x - dx / l * wb; R.z = F.z - dz / l * wb; const yaw = this.yaw = Math.atan2(dx, dz), H = v.at(this.s + 1.9, this.H), aim = clamp(wrap(Math.atan2(H.x - F.x, H.z - F.z) - yaw), -0.75, 0.75); this.steer += (aim - this.steer) * ease(dt, 7)
        const G = (x, z, y) => this.trazador.ground(x, z, y + 0.9), yf = G(F.x, F.z, F.y), yr = G(R.x, R.z, F.y), f = ease(dt, 9); if(this.fy === null) { this.fy = yf; this.ry = yr; this.hy = yf } this.fy += (yf - this.fy) * f; this.ry += (yr - this.ry) * f
        const jolt = Math.sin(this.s * 2.7 + this.seed * 9) * Math.sin(this.s * 1.13) * 0.012 * Math.min(1, this.speed), c = Math.cos(yaw), n = Math.sin(yaw), g = this.group; this.x = F.x - n * T.zf; this.z = F.z - c * T.zf; this.y = this.ry + (this.fy - this.ry) * (-T.zr / wb)
        g.position.set(this.x, this.y + Math.abs(jolt) * 0.6, this.z); g.rotation.set(-Math.atan2(this.fy - this.ry, wb), yaw, jolt, 'YXZ'); this.fore.rotation.y = this.steer; g.updateMatrixWorld()
        this.roll += this.speed * dt; this.axles.forEach((w, k) => { for(const m of w) m.rotation.x = this.roll / T.wheels[k][1] })
        // el caballo, entre las varas
        const hyaw = yaw + this.steer, reach = HORSE - T.zf; h.x = F.x + Math.sin(hyaw) * reach; h.z = F.z + Math.cos(hyaw) * reach; h.yaw = hyaw; this.hy += (G(h.x, h.z, F.y) - this.hy) * f; h.y = this.hy; h.g = 0; h.gx = h.gz = 0; h.speed = this.speed
        this.wheels.forEach((w, i) => { const [wx, , wz] = T.wheels[i < 2 ? 0 : 1], s = i % 2 ? 1 : -1; w.x = this.x + c * wx * s + n * wz; w.z = this.z - n * wx * s + c * wz; w.y = this.y })
        const m = this.box; m.x = this.x + n * 1.3; m.z = this.z + c * 1.3; m.rot = yaw; m.lid = this.y + 2.6; this.reins.visible = this.d < 45
    }
    // sitio del pescante, en el mundo
    seat(i, out) { const q = this.T.seats[i], v = this.v3 ??= new THREE.Vector3(); v.set(q.x, q.y, q.z).applyMatrix4(this.group.matrixWorld); out.x = v.x; out.y = v.y; out.z = v.z; out.rot = this.yaw; return out }
}
