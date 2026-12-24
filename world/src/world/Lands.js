import * as THREE from 'three/webgpu'
import { placeLamps } from './Farolas.js'
import { texture, uv, vec2, vec3, mix, smoothstep, time, color, attribute, positionLocal, cameraPosition } from 'three/tsl'
import { Mason, stuff } from './mason.js'
import { fromLibrary } from './materials.js'
import { mulberry32 } from './shapes.js'
import { LENADOR, CASETA, MOLINO } from './houses.js'
import { sample, shore, clear, slope, pad, PADS, PONDS, OLD_TRAILS as TRAILS, VOLCANO, ashes } from './wild.js'
import { pumpkin } from './crops.js'
import { shell } from './lod.js'
import { cull } from './Chunks.js'
import { FLOWERS } from './Flora.js'
import { day } from './daylight.js'
import { lanternGlass } from './ventanas.js'

const V = THREE.Vector3
// Las tierras nuevas de la isla: patios de granja, molinos blancos, puertos, el campamento del leñador, menhires, faro,
// termas, cumbres con su bandera, el humo del volcán, globos y veleros.
export class Lands
{
    constructor({ scene, colliders, assets, vapour, vegetation, noises, interiors })
    {
        Object.assign(this, { scene, colliders, assets, vapour, vegetation, noises, interiors }); this.rand = mulberry32(7171); this.R = (a, b) => a + this.rand() * (b - a)
        this.lamps = []; this.sails = []; this.flags = []; this.glow = lanternGlass(new THREE.MeshStandardNodeMaterial({ color: '#ffe2a8', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.6, name: 'window_glow' }))
        this.bloom = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); this.bloom.emissiveNode = attribute('color', 'vec3').mul(0.1).mul(day.ambient)
        this.farms(); this.windmills(); this.harbours(); this.lumber(); this.stones(); this.lighthouse(); this.springs(); this.peaks(); this.cypresses(); this.volcano(); this.balloons(); this.offshore(); this.rests()
        this.lamps = placeLamps(this.scene, this.posts ?? [])
    }
    place(x, z, ry = 0, y = Math.max(0, sample(x, z))) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; this.scene.add(g); g.updateMatrixWorld(true); return g }
    world(g, x, z) { const v = new V(x, 0, z).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z } }
    prop(name, x, z, ry = 0, scale = 1, y) { const g = this.place(x, z, ry, y); g.scale.setScalar(scale); g.add(this.assets.props.getObjectByName(name).clone(true)); cull([{ x, z }], [g], 130); return g }
    ring(x, z, r, top) { this.colliders.circles.push({ x, z, r, ...(top == null ? {} : { top }) }) }
    // macizo de flores
    bed(kind, x, z, w, d, n = 16) { const g = FLOWERS[kind](), list = new THREE.InstancedMesh(g, this.bloom, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V(0, 1, 0); for(let i = 0; i < n; i++) { const X = x + this.R(-w, w) / 2, Z = z + this.R(-d, d) / 2, s = this.R(0.7, 1.15); list.setMatrixAt(i, m.compose(new V(X, sample(X, Z), Z), q.setFromAxisAngle(up, this.R(0, 6)), new V(s, s, s))) } list.computeBoundingSphere(); list.receiveShadow = true; this.scene.add(list); cull([{ x, z }], [list], 60) }
    seat(x, z, y, rot) { this.colliders.seats.push({ x, z, y: y + 0.47, rot, ahead: 0.55 }) }
    bench(k, x, z, ry) { const w = stuff('drift'), y = Math.max(0, sample(x, z)); k.at(x, y, z, ry, () => { for(const q of [-0.13, 0.05]) k.box(w, 1.7, 0.06, 0.16, 0, 0.45, q); k.box(w, 1.7, 0.2, 0.05, 0, 0.8, -0.24, { rx: -0.15 }); for(const s of [-0.65, 0.65]) { k.box(w, 0.09, 0.45, 0.36, s, 0.22, 0); k.box(w, 0.07, 0.5, 0.07, s, 0.68, -0.22, { rx: -0.15 }) } }); this.seat(x, z, y, ry) }

    // ── Patios de granja: corral de flores, pozo, colmenas, mesa bajo la parra, balas, carros y vallado del camino
    farms()
    {
        const farms = [[-404, 14, 'sunny', 0.4], [-520, -156, 'poppy', 2.1], [-424, -272, 'lavender', 1.0], [-500, -564, 'pumpkin', 2.6], [742, -110, 'olive', 0.2], [792, -334, 'vine', 1.4]]
        for(const [x, z, kind, turn] of farms)
        {
            const k = new Mason(Math.round(x + z)), wood = stuff('drift'), old = stuff('barnwood'), stone = stuff('stone'), iron = stuff('iron'), R = (a, b) => this.R(a, b), at = (a, d) => [x + Math.cos(turn + a) * d, z + Math.sin(turn + a) * d]
            const spot = (a, d, r = 1.5) => { for(let q = 0; q < 14; q++) { const s = turn + a + q * 0.42 * (q % 2 ? 1 : -1), D = d + (q > 7 ? 2.5 : 0), X = x + Math.cos(s) * D, Z = z + Math.sin(s) * D, p = { x: X, z: Z }; this.colliders.resolve(p, r); if(Math.hypot(p.x - X, p.z - Z) < 0.02 && ![...TRAILS].some(t => t.points.some(o => (o[0] - X) ** 2 + (o[1] - Z) ** 2 < (r + 1) ** 2))) return [X, Z, Math.atan2(x - X, z - Z)] } return null }
            let s
            // pozo en la plaza, con tejadillo
            if(s = spot(0, 3.4, 1.2)) { const [X, Z, a] = s; k.at(X, 0, Z, a, () => { for(let r = 0; r < 4; r++) for(let i = 0; i < 12; i++) { const q = (i + (r % 2) / 2) / 12 * 6.283; k.box(stone, 0.44, 0.21, 0.26, Math.sin(q) * 0.82, 0.08 + r * 0.21, Math.cos(q) * 0.82, { ry: q, bevel: 0.04 }) } for(const e of [-1, 1]) k.log(wood, [e * 0.86, 0, 0], [e * 0.86, 2.2, 0], 0.065); k.log(wood, [-1, 1.75, 0], [1, 1.75, 0], 0.06); for(const e of [-1, 1]) for(let q = 0; q < 6; q++) k.box(stuff('shingles'), 0.37, 0.03, 0.95, -0.92 + q * 0.37, 2.26, e * 0.36, { rx: e * 0.72, shade: k.R(0.8, 1.1) }); k.log(iron, [0.1, 1.72, 0], [0.1, 1.1, 0], 0.01, { sides: 4 }); k.put(old, new THREE.CylinderGeometry(0.15, 0.12, 0.26, 12), 0.1, 0.98, 0) }); this.ring(X, Z, 0.95, 0.9) }
            // mesa larga bajo una parra
            if(s = spot(1.5, 10.5, 2.4)) { const [X, Z, a] = s; k.at(X, 0, Z, a, () => { for(const e of [-1, 1]) for(const f of [-1, 0, 1]) k.log(wood, [f * 2, 0, e * 1.35], [f * 2, 2.45, e * 1.35], 0.07); for(const e of [-1, 1]) k.box(wood, 4.6, 0.12, 0.12, 0, 2.5, e * 1.35); for(let q = -2.2; q <= 2.25; q += 0.44) k.box(wood, 0.07, 0.08, 3.4, q, 2.6, 0); k.box(old, 2.6, 0.07, 0.85, 0, 0.76, 0); for(const f of [-1, 1]) { k.box(old, 0.09, 0.74, 0.7, f, 0.37, 0); k.box(old, 2.5, 0.06, 0.3, 0, 0.45, f * 0.8); for(const g of [-1, 1]) k.box(old, 0.07, 0.44, 0.26, g * 0.95, 0.22, f * 0.8) } k.put(stuff('paint_cream'), new THREE.CylinderGeometry(0.07, 0.05, 0.2, 12), 0.3, 0.89, 0.1); k.put(stuff('paint_red'), new THREE.SphereGeometry(0.05, 10, 8), -0.3, 0.84, -0.1); k.put(stuff('paint_green'), new THREE.SphereGeometry(0.05, 10, 8), -0.22, 0.84, 0.02) }); this.vines(X, Z, a, 2.62); this.colliders.boxes.push({ x: X, z: Z, hw: 1.3, hd: 0.43, rot: a, top: 0.8 }); for(const f of [-1, 1]) this.seat(X + Math.sin(a) * f * 0.8, Z + Math.cos(a) * f * 0.8, 0, a + (f > 0 ? Math.PI : 0)) }
            // colmenas de colores
            if(s = spot(3.0, 13, 2)) { const [X, Z, a] = s; k.at(X, 0, Z, a, () => { ['paint_blue', 'paint_cream', 'paint_green', 'paint_white'].forEach((c, q) => { const u = -1.8 + q * 1.2; for(const e of [-0.18, 0.18]) k.box(wood, 0.5, 0.07, 0.07, u, 0.22, e); for(const e of [-0.2, 0.2]) k.box(wood, 0.06, 0.22, 0.4, u + e, 0.1, 0); k.box(stuff(c), 0.52, 0.34, 0.44, u, 0.42, 0, { bevel: 0.012 }); k.box(stuff(c), 0.5, 0.24, 0.42, u, 0.72, 0, { bevel: 0.012, shade: 0.94 }); k.box(stuff('st_chapa'), 0.58, 0.045, 0.5, u, 0.87, 0); k.box(old, 0.3, 0.03, 0.12, u, 0.27, 0.26) }) }); this.colliders.boxes.push({ x: X, z: Z, hw: 2.1, hd: 0.3, rot: a, top: 0.9 }); this.bed('lavender', X + Math.sin(a) * 1.3, Z + Math.cos(a) * 1.3, 4, 1.4, 16) }
            // tendedero
            if(s = spot(4.1, 12, 1.8)) { const [X, Z, a] = s; k.at(X, 0, Z, a, () => { for(const e of [-2, 2]) { k.log(wood, [e, 0, 0], [e, 1.9, 0], 0.05); k.box(wood, 0.06, 0.06, 0.7, e, 1.86, 0) } for(const e of [-0.28, 0.28]) k.log(iron, [-2, 1.86, e], [2, 1.86, e], 0.006, { sides: 4, rough: 0 }); [['paint_white', 0.95, 0.9], ['paint_blue', 0.5, 0.65], ['paint_cream', 0.8, 1.0], ['paint_crimson', 0.45, 0.6]].forEach(([c, w, h], q) => { const g = new THREE.PlaneGeometry(w, h, 6, 6), p = g.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 + q) * 0.05 * (0.5 - p.getY(i) / h)); g.computeVertexNormals(); for(const f of [0, Math.PI]) k.put(stuff(c), g, -1.4 + q * 0.95, 1.85 - h / 2, (q % 2 ? 0.28 : -0.28) + (f ? -0.006 : 0.006), { ry: f, uv: { x: 1, y: 1 } }) }) }) }
            // jardineras de flores alrededor de la plaza y bancos
            for(let q = 0; q < 5; q++) if(s = spot(0.7 + q * 1.25, 7.4, 0.9)) { const [X, Z, a] = s; if(q % 2) this.bench(k, X, Z, a); else { k.at(X, 0, Z, a, () => { for(const [bw, bd, bx, bz] of [[1.8, 0.09, 0, 0.42], [1.8, 0.09, 0, -0.42], [0.09, 0.9, 0.9, 0], [0.09, 0.9, -0.9, 0]]) k.box(old, bw, 0.34, bd, bx, 0.15, bz); k.box(stuff('soil'), 1.7, 0.1, 0.8, 0, 0.24, 0) }); this.flowersIn(kind === 'lavender' ? 'lavender' : ['poppy', 'daisy', 'bluebell'][q / 2 | 0], X, Z, a); this.ring(X, Z, 0.75, 0.32) } }
            // arco de rosas sobre el camino de entrada
            const road = TRAILS.find(t => t.points.some(p => Math.hypot(p[0] - x, p[1] - z) < 3)); if(road) { const n = road.points.findIndex(p => Math.hypot(p[0] - x, p[1] - z) < 16.5), p = road.points[n], q = road.points[Math.min(road.points.length - 1, n + 2)]; if(p && Math.hypot(p[0] - x, p[1] - z) > 12) this.arch(k, p, Math.atan2(q[0] - p[0], q[1] - p[1]), road.r) }
            this.fence(k, x, z)
            k.build(this.scene, { distance: 150, items: [{ x, z }] })
            // utillaje de siempre: almiares, balas, carro
            if(s = spot(2.3, 16, 2.2)) { this.prop('haystack', s[0], s[1], R(0, 6), 0.9, 0); this.ring(s[0], s[1], 1.7, 1.05) } for(const a of [5.0, 5.35]) if(s = spot(a, 14.5, 1)) { this.prop('bale', s[0], s[1], s[2] + R(-0.4, 0.4), 1, 0); this.ring(s[0], s[1], 0.72, 1.42) } if(s = spot(5.8, 15, 1.8)) { this.prop('hay_cart', s[0], s[1], s[2] + 0.8, 1, 0); this.colliders.boxes.push({ x: s[0], z: s[1], hw: 1.35, hd: 0.9, rot: s[2] + 0.8, top: 1.45 }) }
            if(kind === 'pumpkin') { const g = pumpkin(3), n = 26, mesh = new THREE.InstancedMesh(g, this.bloom, n), m = new THREE.Matrix4(), Q = new THREE.Quaternion(); for(let i = 0; i < n; i++) { const a = R(0, 6.28), d = R(9, 13), e = R(0.7, 1.5), X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; mesh.setMatrixAt(i, m.compose(new V(X, 0.02, Z), Q.setFromAxisAngle(new V(0, 1, 0), a), clear(X, Z, 0.4) || d > 9 ? new V(e, e, e) : new V(0, 0, 0))) } mesh.castShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh); cull([{ x, z }], [mesh], 90) }
        }
    }
    flowersIn(kind, x, z, a) { const g = FLOWERS[kind](), n = 14, mesh = new THREE.InstancedMesh(g, this.bloom, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(); for(let i = 0; i < n; i++) { const u = (i % 7 - 3) * 0.23, v = i < 7 ? -0.2 : 0.2; mesh.setMatrixAt(i, m.compose(new V(x + u * Math.cos(a) + v * Math.sin(a), 0.26, z - u * Math.sin(a) + v * Math.cos(a)), q.setFromAxisAngle(new V(0, 1, 0), i * 2.4), new V(0.85, 0.85, 0.85))) } mesh.computeBoundingSphere(); mesh.receiveShadow = true; this.scene.add(mesh); cull([{ x, z }], [mesh], 65) }
    leaves(list, tones)
    {
        const s = new THREE.Shape(); s.moveTo(0, -0.5); s.quadraticCurveTo(0.5, -0.1, 0, 0.55); s.quadraticCurveTo(-0.5, -0.1, 0, -0.5); this.leaf ??= (() => { const g = new THREE.ShapeGeometry(s, 2), p = g.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.4); g.computeVertexNormals(); const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.6 }); m.emissiveNode = color('#1c2a0e').mul(day.ambient); m.userData.snow = 'leaf'; return { g, m } })()
        const mesh = new THREE.InstancedMesh(this.leaf.g, this.leaf.m, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color(); list.forEach(([x, y, z, r, t], i) => { mesh.setMatrixAt(i, m.compose(new V(x, y, z), q.setFromEuler(e.set(this.R(-1, 1), this.R(0, 6), this.R(-1, 1))), new V(r, r, r))); mesh.setColorAt(i, c.set(tones[t])) }); mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh); cull([{ x: list[0][0], z: list[0][2] }], [mesh], 100)
    }
    vines(x, z, a, y) { const list = []; for(let i = 0; i < 620; i++) { const u = this.R(-2.4, 2.4), v = this.R(-1.75, 1.75), hang = this.rand() < 0.25 ? this.R(0, 0.5) : 0; list.push([x + u * Math.cos(a) + v * Math.sin(a), y + this.R(0, 0.16) - hang, z - u * Math.sin(a) + v * Math.cos(a), this.R(0.12, 0.22), this.rand() < 0.08 ? 3 : Math.floor(this.rand() * 3)]) } this.leaves(list, ['#4f7a2c', '#6d9438', '#3c6424', '#5b2a5e']) }
    arch(k, p, yaw, r)
    {
        const wood = stuff('paint_white'), w = r + 0.55, y = Math.max(0, sample(p[0], p[1])), list = [], c = Math.cos(yaw), s = Math.sin(yaw)
        k.at(p[0], y, p[1], yaw, () => { for(const e of [-1, 1]) for(const d of [-0.35, 0.35]) k.box(wood, 0.08, 2.3, 0.08, e * w, 1.1, d); for(let q = 0; q <= 10; q++) { const t = q / 10 * Math.PI; k.box(wood, 0.07, 0.07, 0.78, Math.cos(t) * w, 2.2 + Math.sin(t) * 0.85, 0) } for(const d of [-0.35, 0.35]) for(let q = 0; q < 10; q++) { const t = q / 10 * Math.PI, u = (q + 1) / 10 * Math.PI; k.log(wood, [Math.cos(t) * w, 2.2 + Math.sin(t) * 0.85, d], [Math.cos(u) * w, 2.2 + Math.sin(u) * 0.85, d], 0.035, { sides: 5 }) } })
        for(let i = 0; i < 520; i++) { const t = this.R(-0.6, 3.74), side = t < 0 ? 1 : t > Math.PI ? -1 : 0, u = side ? side * w : Math.cos(t) * w, h = side ? this.R(0.1, 2.2) : 2.2 + Math.sin(t) * 0.85, d = this.R(-0.42, 0.42), o = this.R(-0.12, 0.14); list.push([p[0] + (u + o) * c + d * s, y + h + o, p[1] - (u + o) * s + d * c, this.R(0.08, 0.16), this.rand() < 0.3 ? 2 + Math.floor(this.rand() * 2) : Math.floor(this.rand() * 2)]) }
        this.leaves(list, ['#4a7430', '#6a9440', '#d84a6a', '#f4b6c4']); for(const e of [-1, 1]) this.ring(p[0] + e * w * c, p[1] - e * w * s, 0.22)
    }
    // valla de dos palos a los lados del camino, según se llega
    fence(k, x, z)
    {
        const wood = stuff('drift'); for(const t of TRAILS) for(const side of [-1, 1])
        {
            let last = null; for(let i = 2; i < t.points.length - 2; i += 2)
            {
                const p = t.points[i], d = Math.hypot(p[0] - x, p[1] - z); if(d < 19 || d > 52) { last = null; continue } const a = t.points[i - 1], b = t.points[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, X = p[0] - (b[1] - a[1]) / l * side * (t.r + 1.15), Z = p[1] + (b[0] - a[0]) / l * side * (t.r + 1.15), q = { x: X, z: Z }; this.colliders.resolve(q, 0.4); if(Math.hypot(q.x - X, q.z - Z) > 0.02 || !clear(X, Z, 0.1)) { last = null; continue }
                const Y = sample(X, Z); if(last && Math.hypot(last[0] - X, last[2] - Z) < 2.6) continue; k.log(wood, [X, Y - 0.25, Z], [X, Y + 1.05, Z], 0.065, { sides: 7 }); if(last && Math.hypot(last[0] - X, last[2] - Z) < 6.5) { for(const h of [0.45, 0.85]) k.log(wood, [last[0], last[1] + h, last[2]], [X, Y + h, Z], 0.045, { sides: 6 }); const yaw = Math.atan2(X - last[0], Z - last[2]); this.colliders.boxes.push({ x: (X + last[0]) / 2, z: (Z + last[2]) / 2, hw: 0.06, hd: Math.hypot(last[0] - X, last[2] - Z) / 2, rot: yaw, top: Math.min(Y, last[1]) + 0.95 }) } last = [X, Y, Z]
            }
        }
    }

    // ── Tres molinos blancos en lo alto de la Vega
    windmills()
    {
        const at = pad('molino alto'), white = stuff('plaster_white'), wood = stuff('drift'), dark = stuff('planks_dark'), blue = stuff('paint_blue')
        for(const [dx, dz, s] of [[0, 0, 1.1], [-26, 10, 0.95], [21, -17, 1]])
        {
            const A = 2.1, x = at.x + dx, z = at.z + dz, g = this.place(x, z, 2.7); // las aspas, a la espalda de la puerta
            g.position.y -= 0.35; const k = new Mason(Math.round(x))
            const wall = new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => new THREE.Vector2(2.75 - i / 12 * 0.42 + Math.sin(i * 1.9) * 0.012, i / 12 * 6.4)), 40); k.put(white, wall, 0, 0, 0, { scale: 0.35, shade: 1.08, uv: { x: 8, y: 3 } }); k.put(blue, new THREE.CylinderGeometry(2.8, 2.84, 0.7, 40, 1, true), 0, 0.45, 0, { shade: 0.95 })
            for(let r = 0; r < 7; r++) { const rr = 2.75 * (1 - r / 7.4), n = Math.max(8, Math.round(rr * 11)); for(let i = 0; i < n; i++) { const a = (i + (r % 2) / 2) / n * 6.283; k.box(stuff('shingles'), 6.283 * rr / n * 1.12, 0.03, 0.62, Math.sin(a) * rr, 6.45 + r * 0.36, Math.cos(a) * rr, { ry: a, rx: 0.78, shade: k.R(0.75, 1.1) }) } }
            k.box(blue, 1.0, 2.36, 0.12, 0, 1.18, 2.7); k.box(dark, 1.25, 0.16, 0.3, 0, 2.44, 2.66); for(const a of [0.9, -0.9, 2.4, -2.4]) { k.box(dark, 0.42, 0.52, 0.12, Math.sin(a) * 2.46, 4.3, Math.cos(a) * 2.46, { ry: a, shade: 0.5 }) } k.at(0, 0, 0, A, () => { k.log(wood, [0, 5.7, 1.4], [0, 5.95, 3.5], 0.16); k.log(wood, [0, 6.0, -2.2], [0, 0.4, -6.4], 0.11) })
            k.build(g, { distance: 420 }); this.interiors.enter(g, this.interiors.settle(g, MOLINO, ['molino', 'molinero'])); const hub = new THREE.Group(); hub.position.set(Math.sin(A) * 3.45, 5.95, Math.cos(A) * 3.45); hub.rotation.set(-0.12, A, 0, 'YXZ'); hub.userData.live = true; g.add(hub); const f = new Mason(5), cloth = fromLibrary('canvas', { side: THREE.DoubleSide, vertexColors: true })
            for(let q = 0; q < 4; q++) f.at(0, 0, 0, 0, () => { f.box(wood, 0.15, 5.4, 0.13, 0, 2.7, 0); for(let y = 1.1; y < 5.4; y += 0.36) f.box(wood, 1.4, 0.045, 0.04, 0.5, y, 0.04); for(const u of [-0.15, 0.5, 1.18]) f.box(wood, 0.045, 4.3, 0.04, u, 3.2, 0.06); const c = new THREE.PlaneGeometry(1.2, 4.1, 4, 8), p = c.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 1.2 + 0.5) * Math.PI) * 0.1); c.computeVertexNormals(); f.put(cloth, c, 0.52, 3.2, 0.1, { uv: { x: 1, y: 2 } }) }, 0, q * Math.PI / 2)
            f.build(hub, { distance: 0 }); hub.traverse(o => { if(o.isMesh) o.userData.managed = true }); this.sails.push(hub)
        }
    }

    // ── Puertos: muelle, casetas de colores, redes y barcas
    harbours()
    {
        for(const [name, tones] of [['puerto oeste', ['paint_blue', 'paint_crimson', 'paint_cream', 'paint_green']], ['cala', ['paint_white', 'paint_blue', 'paint_white', 'paint_red']]])
        {
            const at = pad(name), e = 6, gx = shore(at.x - e, at.z) - shore(at.x + e, at.z), gz = shore(at.x, at.z - e) - shore(at.x, at.z + e), l = Math.hypot(gx, gz) || 1, nx = gx / l, nz = gz / l; let d = 0; while(d < 70 && shore(at.x + nx * d, at.z + nz * d) > 0) d++
            const yaw = Math.atan2(nx, nz), bx = at.x + nx * (d - 4), bz = at.z + nz * (d - 4), k = new Mason(Math.round(at.x)), wood = stuff('drift'), old = stuff('barnwood'), g = this.place(bx, bz, yaw, 0)
            // muelle de 26 m con su cabeza en T
            k.at(0, 0, 0, 0, () => { for(let z = 0; z < 26; z += 0.27) k.box(wood, 2.5 + k.R(-0.06, 0.06), 0.06, 0.25, 0, 0.62, z, { shade: k.R(0.8, 1.08) }); for(let x = -5; x < 5; x += 0.27) k.box(wood, 0.25, 0.06, 3, x, 0.625, 27.4, { shade: k.R(0.8, 1.08) }); for(const s of [-1, 1]) k.box(old, 0.14, 0.2, 26, s * 1.05, 0.5, 13); for(let z = 1; z < 27; z += 3) for(const s of [-1.2, 1.2]) k.log(wood, [s, -3.4, z], [s, z % 6 > 3 ? 1.55 : 0.9, z], 0.12); for(const x of [-4.9, 4.9]) for(const z of [26.1, 28.7]) k.log(wood, [x, -3.6, z], [x, 1.4, z], 0.13) })
            this.decks ??= []; this.decks.push({ x: bx, z: bz, c: Math.cos(yaw), s: Math.sin(yaw), half: 1.2, from: -0.6, to: 26 }, { x: bx, z: bz, c: Math.cos(yaw), s: Math.sin(yaw), half: 5, from: 25.9, to: 28.9 })
            // casetas de pescadores en fila, mirando al agua
            const huts = []
            for(let i = 0; i < 4; i++) { const u = (i - 1.5) * 4.6 + (i > 1 ? 1.6 : -1.6), v = -7, W = 3, D = 3.2, H = 2.2, p = stuff(tones[i]); k.at(u, 0, v, 0, () => { for(let x = -W / 2; x < W / 2; x += 0.2) { k.box(p, 0.19, H, 0.05, x + 0.1, H / 2, D / 2, { shade: k.R(0.86, 1.06) }); k.box(p, 0.19, H, 0.05, x + 0.1, H / 2, -D / 2, { shade: k.R(0.86, 1.06) }); const q = 1 - Math.abs(x + 0.1) / (W / 2); for(const f of [-1, 1]) k.box(p, 0.19, 1.2 * q + 0.04, 0.05, x + 0.1, H + 0.6 * q, f * D / 2, { shade: k.R(0.86, 1.06) }) } for(let z = -D / 2; z < D / 2; z += 0.2) for(const f of [-1, 1]) k.box(p, 0.05, H, 0.19, f * W / 2, H / 2, z + 0.1, { shade: k.R(0.86, 1.06) }); for(const f of [-1, 1]) for(let r = 0; r < 6; r++) for(let z = -D / 2 - 0.1; z < D / 2 + 0.2; z += 0.34) k.box(stuff('shingles'), 0.42, 0.03, 0.33, f * (W / 2 + 0.12 - r * 0.28), H + 0.02 + r * 0.225, z + 0.1, { rz: -f * 0.68, shade: k.R(0.78, 1.1) }); k.box(stuff('paint_white'), 0.95, 1.85, 0.06, -0.5, 0.93, D / 2 + 0.04); k.box(old, 0.8, 1.72, 0.05, -0.5, 0.87, D / 2 + 0.07, { shade: 0.8 }); k.box(stuff('paint_white'), 0.72, 0.72, 0.05, 0.75, 1.3, D / 2 + 0.04); k.box(this.glow, 0.56, 0.56, 0.04, 0.75, 1.3, D / 2 + 0.06) }); huts.push([u, v]) }
            // cajas, nasas, cabos y redes tendidas
            for(let i = 0; i < 9; i++) { const u = k.R(-8, 8), v = k.R(-3.6, -1.6); if(Math.abs(u) < 1.6) continue; if(i % 3) k.box(old, 0.6, 0.38, 0.45, u, 0.19, v, { ry: k.R(0, 3), shade: k.R(0.8, 1.1) }); else { for(let q = 0; q < 5; q++) k.put(wood, new THREE.TorusGeometry(0.28, 0.014, 5, 16, Math.PI), u + q * 0.14 - 0.28, 0.02, v, { ry: Math.PI / 2 }); k.box(old, 0.62, 0.03, 0.58, u, 0.03, v) } } for(const s of [-1, 1]) { for(const x of [0, 3]) k.log(wood, [s * (6 + x), 0, -3.4], [s * (6 + x), 1.9, -3.4], 0.05); k.log(wood, [s * 5.8, 1.85, -3.4], [s * 9.2, 1.85, -3.4], 0.035); for(let q = 0; q < 14; q++) { const x = s * (6 + q * 0.23); k.log(stuff('canvas'), [x, 1.85, -3.4], [x + k.R(-0.1, 0.1), 0.4 + Math.sin(q) * 0.12, -3.3], 0.007, { sides: 3 }) } for(let y = 0.6; y < 1.8; y += 0.2) k.log(stuff('canvas'), [s * 6, y, -3.38], [s * 9, y - 0.05, -3.38], 0.006, { sides: 3 }) }
            k.build(g, { distance: 210 }); this.interiors.enter(g, huts.map(q => this.interiors.settle(g, CASETA, ['caseta'], q))); for(const [n, u, v, a] of [['boat_blue', 3, 9, 0.1], ['boat_red', -3.1, 15, 3.2], ['boat_green', 3.2, 20, 0.05], ['boat_red', 7.6, 33, 1.3]]) { const w = this.world(g, u, v), b = this.prop(n, w.x, w.z, yaw + a, 1, -0.16); this.ring(w.x, w.z, 0.95); (this.boats ??= []).push(b) }
            for(const [u, v] of [[1.5, 0], [-4.8, 28.6], [4.8, 28.6]]) { const w = this.world(g, u, v); this.lamp(w.x, w.z, v > 5 ? 0.6 : 0) }
        }
    }
    lamp(x, z, y = Math.max(0, sample(x, z))) { (this.posts ??= []).push({ x, y, z, turn: (x * 7 + z * 3) % 6.283 }); this.ring(x, z, 0.2) }

    // ── El claro del leñador, junto al Lago Carmín
    lumber()
    {
        const at = pad('leñador'), g = this.place(at.x, at.z, -1.9, 0), k = new Mason(91), log = stuff('log_side'), wood = stuff('drift'), old = stuff('barnwood'), W = 5.4, D = 4.4
        // cabaña de troncos cruzados
        for(let r = 0; r < 11; r++) { const y = 0.16 + r * 0.24; for(const f of [-1, 1]) { k.log(log, [-W / 2 - 0.3, y, -D / 2], [f > 0 ? W / 2 + 0.3 : W / 2 + 0.3, y, -D / 2], 0.13, { taper: 1, sides: 10 }); k.log(log, [f * W / 2, y + 0.12, -D / 2 - 0.3], [f * W / 2, y + 0.12, D / 2 + 0.3], 0.13, { taper: 1, sides: 10 }) } if(r < 8) { k.log(log, [-W / 2 - 0.3, y, D / 2], [-1.35, y, D / 2], 0.13, { taper: 1, sides: 10 }); k.log(log, [-0.35, y, D / 2], [r > 3 ? 0.7 : W / 2 + 0.3, y, D / 2], 0.13, { taper: 1, sides: 10 }); if(r > 3) k.log(log, [1.6, y, D / 2], [W / 2 + 0.3, y, D / 2], 0.13, { taper: 1, sides: 10 }) } else k.log(log, [-W / 2 - 0.3, y, D / 2], [W / 2 + 0.3, y, D / 2], 0.13, { taper: 1, sides: 10 }) }
        for(const f of [-1, 1]) for(let r = 0; r < 8; r++) { const q = D / 2 * (1 - r / 8); k.log(log, [f * W / 2, 2.8 + r * 0.24, -q], [f * W / 2, 2.8 + r * 0.24, q], 0.13, { taper: 1, sides: 9 }); for(let x = -W / 2 - 0.4; x < W / 2 + 0.4; x += 0.36) k.box(stuff('shingles'), 0.35, 0.035, 0.52, x + 0.18, 2.85 + r * 0.262, f * (D / 2 + 0.28 - r * 0.315), { rx: f * 0.7, shade: k.R(0.75, 1.1) }) }
        k.box(old, 0.95, 1.95, 0.08, -0.85, 0.98, D / 2 + 0.02, { shade: 0.75 }); k.box(this.glow, 0.82, 0.75, 0.05, 1.15, 1.5, D / 2 - 0.02); k.box(old, 0.05, 0.8, 0.07, 1.15, 1.5, D / 2 + 0.03); k.at(W / 2 + 0.45, 0, -0.4, Math.PI / 2, () => k.wall(stuff('stone'), 1.3, 4.9, 0.7, { x: -0.65, course: 0.22 })); this.vapour.chimney(g, W / 2 + 0.45, 5.1, -0.4)
        // leña apilada, tajo con hacha, caballete y tocones
        for(let y = 0; y < 5; y++) for(let i = 0; i < 15 - y; i++) k.log(stuff('bark_oak'), [-6 + i * 0.27 + y * 0.13, 0.13 + y * 0.23, 3.4], [-6 + i * 0.27 + y * 0.13, 0.13 + y * 0.23, 5.2], k.R(0.11, 0.135), { taper: 1, sides: 9 }); k.log(stuff('bark_oak'), [3.6, 0, 4.4], [3.6, 0.6, 4.4], 0.34, { taper: 0.95, sides: 14 }); k.log(wood, [3.6, 0.62, 4.4], [4.05, 1.15, 4.5], 0.022, { sides: 6 }); k.box(stuff('iron'), 0.05, 0.15, 0.22, 3.6, 0.66, 4.4, { rz: 0.7 }); for(let i = 0; i < 9; i++) k.log(stuff('bark_oak'), [k.R(2.6, 4.8), 0.08, k.R(3.7, 5.6)], [k.R(2.6, 4.8), 0.1, k.R(3.7, 5.6)], 0.07, { sides: 7 })
        for(const s of [-0.7, 0.7]) for(const e of [-1, 1]) k.log(wood, [s - e * 0.35 * 0, 0, 7 + e * 0.4], [s, 1.05, 7 - e * 0.18], 0.045); k.log(log, [-1.5, 0.86, 7], [1.5, 0.86, 7], 0.15, { taper: 0.95, sides: 12 }); for(let i = 0; i < 8; i++) { const a = i * 0.8 + 0.3; k.log(stuff('bark_oak'), [Math.cos(a) * 9.5, -0.1, Math.sin(a) * 9.5], [Math.cos(a) * 9.5, k.R(0.25, 0.5), Math.sin(a) * 9.5], k.R(0.24, 0.4), { taper: 0.9, sides: 14 }) }
        k.build(g, { distance: 150 }); this.interiors.enter(g, this.interiors.settle(g, LENADOR, ['lenador'])); this.colliders.boxes.push({ ...this.world(g, -4.2, 4.3), hw: 2.1, hd: 0.95, rot: g.rotation.y, top: 1.2 }); const w = this.world(g, 1.5, 3.4); this.lamp(w.x, w.z)
        // embarcadero del lago
        const q = PONDS.find(p => p.name === 'Lago Carmín'), a = Math.atan2(at.z - q.z, at.x - q.x), rr = q.r * 1.04, X = q.x + Math.cos(a) * rr, Z = q.z + Math.sin(a) * rr, yaw = Math.atan2(-Math.cos(a), -Math.sin(a)), d = this.place(X, Z, yaw, 0), p = new Mason(92); for(let z = -1.5; z < 12; z += 0.27) p.box(wood, 1.7, 0.055, 0.25, 0, 0.34, z, { shade: p.R(0.8, 1.08) }); for(let z = 0.5; z < 12; z += 2.8) for(const s of [-0.85, 0.85]) p.log(wood, [s, -2.4, z], [s, 0.8, z], 0.08); this.bench(p, 0, 11, Math.PI); p.build(d, { distance: 140 }); (this.decks ??= []).push({ x: X, z: Z, c: Math.cos(yaw), s: Math.sin(yaw), half: 0.85, from: -1.6, to: 12.1, y: 0.37 }); const b = this.world(d, 2.1, 8); this.boats.push(this.prop('boat_red', b.x, b.z, yaw, 0.9, -0.26)); this.ring(b.x, b.z, 0.9)
    }

    // ── Los menhires del norte
    stones()
    {
        const at = pad('menhires'), k = new Mason(300), rock = stuff('rock'); for(let i = 0; i < 13; i++) { const a = i / 13 * 6.283, r = 10.5, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r, H = k.R(2.6, 4.4), y = sample(x, z); k.stone(rock, k.R(1.1, 1.6), H * 1.25, k.R(0.6, 0.8), x, y + H * 0.42, z, { ry: -a + Math.PI / 2, rx: k.R(-0.07, 0.07), rz: k.R(-0.07, 0.07), shade: 1.15, scale: 0.4 }); this.ring(x, z, 0.75) } for(const a of [0.5, 0.74]) k.stone(rock, 1.2, 4.6, 0.9, at.x + Math.cos(a * 6.283) * 5, at.y + 1.8, at.z + Math.sin(a * 6.283) * 5, { shade: 1.15, scale: 0.4, rx: 0, rz: 0 }); k.stone(rock, 2.6, 0.9, 1.6, at.x, at.y + 0.4, at.z, { shade: 1.2, scale: 0.4 }); this.ring(at.x, at.z, 1.2, at.y + 0.8); k.build(this.scene, { distance: 260 })
    }

    // ── El faro del norte
    lighthouse()
    {
        const at = pad('faro del norte'), g = this.place(at.x, at.z, 0, at.y), k = new Mason(301), white = stuff('lh_white'), red = stuff('lh_red'), iron = stuff('iron'), H = 17, rr = y => 2.6 - y / H * 0.95
        for(let b = 0; b < 6; b++) { const y0 = b * H / 6, y1 = (b + 1) * H / 6; k.put(b % 2 ? red : white, new THREE.CylinderGeometry(rr(y1), rr(y0), y1 - y0, 40, 3, true), 0, (y0 + y1) / 2, 0, { uv: { x: 6, y: 1.4 }, shade: 1.05 }) } k.put(stuff('flag'), new THREE.CylinderGeometry(3.1, 3.3, 0.6, 32), 0, 0.1, 0); k.put(iron, new THREE.CylinderGeometry(2.5, 2.2, 0.25, 32), 0, H + 0.1, 0); for(let i = 0; i < 20; i++) { const a = i / 20 * 6.283; k.box(iron, 0.04, 1, 0.04, Math.cos(a) * 2.4, H + 0.7, Math.sin(a) * 2.4) } for(const y of [0.65, 1.2]) k.put(iron, new THREE.TorusGeometry(2.4, 0.025, 6, 40), 0, H + y, 0, { rx: Math.PI / 2 }); for(let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.box(iron, 0.07, 1.9, 0.07, Math.cos(a) * 1.35, H + 1.15, Math.sin(a) * 1.35) } k.put(red, new THREE.ConeGeometry(1.75, 1.2, 24), 0, H + 2.7, 0); k.put(iron, new THREE.SphereGeometry(0.2, 12, 8), 0, H + 3.4, 0)
        k.box(stuff('paint_blue'), 1.0, 2.0, 0.14, 0, 1.35, 2.6); for(let i = 0; i < 3; i++) k.box(stuff('flag'), 1.8, 0.16, 0.5, 0, 0.36 - i * 0.15, 3.0 + i * 0.4); for(const y of [5, 9, 13]) k.box(stuff('st_carbon'), 0.5, 0.8, 0.2, 0, y, rr(y) - 0.03, { shade: 0.5 }); k.build(g, { distance: 700 }); const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 20), new THREE.MeshBasicNodeMaterial({ color: '#fff0c4', fog: false })); lamp.position.y = H + 1.2; g.add(lamp); this.ring(at.x, at.z, 2.95)
        const ray = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); ray.colorNode = color('#ffe9b0'); ray.opacityNode = uv().y.oneMinus().oneMinus().pow(2).mul(0.2).mul(day.night); this.ray = new THREE.Group(); this.ray.position.y = H + 1.2; for(const s of [0, Math.PI]) { const c = new THREE.CylinderGeometry(9, 0.5, 90, 20, 1, true); c.scale(1, -1, 1); c.rotateX(Math.PI / 2); c.translate(0, 0, 45); const m = new THREE.Mesh(c, ray); m.rotation.y = s; this.ray.add(m) } g.add(this.ray)
    }

    // ── Las termas: agua que humea entre las rocas, con sus toallas
    springs()
    {
        const q = PONDS.find(p => p.name === 'Las Termas'), k = new Mason(302), g = this.place(q.x, q.z, 0, q.level); for(let i = 0; i < 40; i++) { const a = i / 40 * 6.283, r = q.r * (1.04 + 0.13 * Math.sin(a * 2 + q.x) + 0.08 * Math.sin(a * 5 + 1)), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; if(a < 0.5 || a > 5.9) continue; const s = k.R(0.5, 1.4); k.stone(stuff('rock'), s * 1.3, s, s, x, Math.max(q.level, sample(x, z)) + 0.1, z, { shade: 0.9 }) }
        for(const [a, d] of [[0.2, 0.2], [2, 0.5], [3.6, 0.45], [5, 0.6]]) this.vapour.chimney(g, Math.cos(a) * d * q.r, 0.2, Math.sin(a) * d * q.r); this.bench(k, q.x + q.r + 5, q.z - 3, -Math.PI / 2); k.build(this.scene, { distance: 130 }); this.lamp(q.x + q.r + 4.5, q.z + 2.5)
    }

    // ── Cumbres: hito geodésico, bandera al viento, banco para mirar y libro de firmas
    peaks()
    {
        const cloth = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8 }); const w = uv().x, flap = time.mul(7).sub(w.mul(9)); cloth.positionNode = positionLocal.add(vec3(0, flap.cos().mul(0.04).mul(w), flap.sin().mul(0.12).mul(w))); cloth.colorNode = mix(mix(color('#d8412f'), color('#f4ead2'), smoothstep(0.325, 0.335, uv().y)), color('#2f5f9a'), smoothstep(0.665, 0.675, uv().y)); cloth.userData.snow = false
        for(const s of PADS.filter(p => p.summit))
        {
            const k = new Mason(Math.round(s.x)), y = s.y; k.at(s.x, y, s.z, 0.4, () => { k.box(stuff('st_cemento'), 0.9, 0.3, 0.9, 0, 0.08, 0); k.put(stuff('st_cemento'), new THREE.CylinderGeometry(0.16, 0.19, 1.15, 18), 0, 0.8, 0); k.log(stuff('iron'), [0.9, -0.3, 0.3], [0.9, 3.4, 0.3], 0.03, { taper: 1 }); for(let i = 0; i < 9; i++) k.stone(stuff('rock'), 0.55 - i * 0.03, 0.3, 0.45, 0.9 + Math.cos(i * 0.7) * 0.28, 0.05 + (i > 5 ? 0.18 : 0), 0.3 + Math.sin(i * 0.7) * 0.28); k.box(stuff('iron'), 0.34, 0.22, 0.24, -0.9, 0.55, 0.2); k.box(stuff('drift'), 0.1, 0.5, 0.1, -0.9, 0.2, 0.2) })
            this.bench(k, s.x - 1.2, s.z + 1.7, Math.PI + 0.4); k.build(this.scene, { distance: 260 }); const f = new THREE.PlaneGeometry(1.15, 0.7, 14, 6); f.translate(0.6, 0, 0); f.userData.whole = true; const m = new THREE.Mesh(f, cloth); m.position.set(s.x + 0.9 * Math.cos(0.4) + 0.3 * Math.sin(0.4), y + 3.0, s.z - 0.9 * Math.sin(0.4) + 0.3 * Math.cos(0.4)); m.castShadow = true; this.scene.add(m); this.flags.push(m); cull([s], [m], 330); this.ring(s.x, s.z, 0.35, y + 1.35); this.ring(m.position.x, m.position.z, 0.3, y + 0.3)
        }
    }

    // ── Cipreses a los lados del camino del cortijo y de Viña Vieja
    cypresses()
    {
        const src = this.assets.trees.pine.canopy.geometry, g = src.clone(); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(0.23, 0.92, 0.23); const list = [], mat = this.vegetation.treeMaterials.pine[1]
        for(const t of TRAILS.filter(t => /Levante|viñas|Cala Azul/.test(t.name))) for(let i = 4; i < t.points.length - 4; i += 5) for(const s of [-1, 1]) { const p = t.points[i], a = t.points[i - 1], c = t.points[i + 1], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, x = p[0] - (c[1] - a[1]) / l * s * (t.r + 2.6), z = p[1] + (c[0] - a[0]) / l * s * (t.r + 2.6), y = sample(x, z); if(x < 655 || slope(x, z) > 0.4 || !clear(x, z, 0.8)) continue; const q = { x, z }; this.colliders.resolve(q, 1); if(Math.hypot(q.x - x, q.z - z) > 0.02) continue; list.push({ x, z, y, rand: this.rand() }); this.ring(x, z, 0.5) }
        for(let i = 0; i < list.length; i += 24) { const cell = list.slice(i, i + 24), mesh = this.vegetation.makeInstanced(shell(g), mat, cell, { scale: [0.75, 1.15] }), c = new THREE.Color(); cell.forEach((_, q) => mesh.setColorAt(q, c.setRGB(0.75, 0.92, 0.75))); mesh.castShadow = mesh.receiveShadow = true; cull(cell, [mesh], 260) }
    }

    // ── El volcán: penacho, columnas de basalto y árboles calcinados
    volcano()
    {
        const n = 26, g = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 2); for(let i = 0; i < n; i++) { at[i * 2] = i / n; at[i * 2 + 1] = this.rand() } g.setAttribute('puff', new THREE.InstancedBufferAttribute(at, 2)); const puff = attribute('puff', 'vec2'), t = puff.x.add(time.mul(0.021)).fract(), noise = this.noises.perlin, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide })
        const c = vec3(VOLCANO.x, VOLCANO.h - 16, VOLCANO.z), centre = c.add(vec3(t.mul(t).mul(95).add(puff.y.sub(0.5).mul(14)), t.mul(118), t.mul(t).mul(-34).add(puff.y.mul(40).sin().mul(6)))), d = cameraPosition.xz.sub(centre.xz).normalize(), size = t.mul(62).add(15); m.positionNode = centre.add(vec3(d.y.mul(positionLocal.x), positionLocal.y, d.x.negate().mul(positionLocal.x)).mul(size))
        const r = uv().sub(0.5).length().mul(2), n1 = texture(noise, uv().mul(0.32).add(vec2(puff.y.mul(7), t.mul(0.5)))).r, body = smoothstep(1, 0.25, r.add(n1.sub(0.5).mul(1.1))); m.opacityNode = body.mul(smoothstep(0, 0.08, t)).mul(smoothstep(1, 0.4, t)).mul(0.4); m.colorNode = mix(vec3(0.34, 0.32, 0.32), vec3(0.74, 0.71, 0.7), uv().y.mul(0.6).add(n1.mul(0.4))).mul(day.ambient).add(color('#ff5a1c').mul(smoothstep(0.16, 0, t)).mul(0.5))
        const mesh = new THREE.InstancedMesh(g, m, n), I = new THREE.Matrix4(); for(let i = 0; i < n; i++) mesh.setMatrixAt(i, I); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.managed = true; this.scene.add(mesh)
        const k = new Mason(303), rock = stuff('rock'); for(let q = 0, guard = 0; q < 7 && guard < 900; guard++) { const a = this.R(0, 6.28), e = this.R(150, 235), x = VOLCANO.x + Math.cos(a) * e, z = VOLCANO.z + Math.sin(a) * e; if(ashes(x, z) < 0.6 || !clear(x, z, 5) || slope(x, z) > 0.5) continue; q++; for(let i = 0; i < 26; i++) { const u = (i % 6 - 2.5) * 0.62 + (Math.floor(i / 6) % 2) * 0.31, v = (Math.floor(i / 6) - 2) * 0.54, H = Math.max(0.5, 4.4 - Math.hypot(u, v) * 1.5 + this.R(-0.6, 0.6)), y = sample(x + u, z + v); k.put(rock, new THREE.CylinderGeometry(0.34, 0.34, H + 0.6, 6), x + u, y + H / 2 - 0.3, z + v, { shade: this.R(0.34, 0.5), scale: 0.5 }) } this.ring(x, z, 2); k.build(this.scene, { distance: 230, items: [{ x, z }] }) }
        const bark = stuff('bark_oak'); for(let q = 0, guard = 0; q < 34 && guard < 4000; guard++) { const a = this.R(0, 6.28), e = this.R(140, 250), x = VOLCANO.x + Math.cos(a) * e, z = VOLCANO.z + Math.sin(a) * e; if(ashes(x, z) < 0.5 || !clear(x, z, 2) || slope(x, z) > 0.7) continue; q++; const y = sample(x, z), H = this.R(2.4, 5), lx = this.R(-0.6, 0.6), lz = this.R(-0.6, 0.6); k.log(bark, [x, y - 0.3, z], [x + lx, y + H, z + lz], 0.2, { taper: 0.25, shade: 0.32 }); for(let i = 0; i < 6; i++) { const u = this.R(0.35, 0.95), b = this.R(0, 6.28), L = this.R(0.6, 1.6) * (1.2 - u); k.log(bark, [x + lx * u, y + H * u, z + lz * u], [x + lx * u + Math.cos(b) * L, y + H * u + L * 0.7, z + lz * u + Math.sin(b) * L], 0.06, { taper: 0.3, shade: 0.32, sides: 6 }) } this.ring(x, z, 0.24); k.build(this.scene, { distance: 170, items: [{ x, z }] }) }
    }

    // ── Globos aerostáticos que cruzan la isla
    balloons()
    {
        const shape = [[0.35, -3.6], [0.55, -3.1], [1.15, -2.2], [2.1, -0.9], [2.85, 0.5], [3.1, 1.7], [2.85, 2.9], [2.1, 3.9], [1.1, 4.5], [0, 4.7]].map(([x, y]) => new THREE.Vector2(x * 1.7, y * 1.7)), curve = new THREE.SplineCurve(shape).getPoints(34); this.fleet = []
        for(const [c1, c2, x, z, r, h, v] of [['#d8412f', '#f6e3b0', -430, -80, 170, 74, 0.016], ['#2f6fb0', '#f4f0e2', 700, -190, 150, 92, -0.014], ['#e79a2b', '#8c2f4a', -40, -560, 190, 82, 0.013], ['#3f8f5a', '#f2d24a', 120, 60, 210, 66, -0.011]])
        {
            const g = new THREE.Group(), m = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, side: THREE.DoubleSide, fog: false }), stripe = uv().x.mul(12).fract(); m.colorNode = mix(mix(color(c1), color(c2), smoothstep(0.48, 0.5, stripe).mul(smoothstep(1.0, 0.98, stripe))), color(c1), smoothstep(0.44, 0.45, uv().y).mul(smoothstep(0.56, 0.55, uv().y))); m.emissiveNode = mix(color(c1), color(c2), smoothstep(0.48, 0.5, stripe)).mul(day.night.mul(0.35).add(0.06)); m.userData.snow = false
            const geo = new THREE.LatheGeometry(curve, 48), p = geo.attributes.position; for(let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.abs(Math.sin(a * 12)) * 0.025; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k) } geo.computeVertexNormals(); g.add(new THREE.Mesh(geo, m)); const k = new Mason(Math.round(h)), rope = stuff('canvas'), old = stuff('barnwood'); for(let i = 0; i < 8; i++) { const a = i * 0.7854; k.log(rope, [Math.cos(a) * 0.62, -6.1, Math.sin(a) * 0.62], [Math.cos(a) * 0.62, -8.2, Math.sin(a) * 0.62], 0.015, { sides: 4, rough: 0 }) } for(let y = 0; y < 7; y++) k.put(old, new THREE.CylinderGeometry(0.72, 0.7, 0.14, 18, 1, true), 0, -9.2 + y * 0.15, 0, { shade: y % 2 ? 0.95 : 0.78 }); k.put(old, new THREE.CylinderGeometry(0.7, 0.7, 0.05, 18), 0, -9.27, 0); k.put(stuff('st_leather'), new THREE.TorusGeometry(0.72, 0.055, 8, 24), 0, -8.2, 0, { rx: Math.PI / 2 }); k.put(stuff('iron'), new THREE.CylinderGeometry(0.16, 0.2, 0.35, 12), 0, -6.7, 0); k.build(g, { distance: 0 }); const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.9, 10), new THREE.MeshBasicNodeMaterial({ color: '#ffb23c' })); flame.position.y = -6.1; g.add(flame); g.traverse(o => { if(o.isMesh) { o.userData.managed = true; o.userData.noShelter = true; o.castShadow = false } }); this.scene.add(g); this.fleet.push({ g, flame, x, z, r, h, v, a: this.rand() * 6.28 })
        }
    }

    // ── Mar adentro: islotes, veleros y una boya
    offshore()
    {
        const list = [], { rand, R } = this; for(const [x, z] of [[-790, -330], [-560, -1190], [560, -1240], [1190, -300], [1120, 30], [-700, 130]]) for(let i = 0; i < 9; i++) { const s = R(1.5, i < 3 ? 9 : 4); list.push({ x: x + R(-12, 12), z: z + R(-12, 12), y: -s * 0.35, s, kind: [1, 3, 6][i % 3], rot: R(0, 6.28), rand: rand(), tall: R(0.9, 1.9) }) } this.assets.placeBoulders(this.scene, list, 900, this.colliders)
        this.yachts = [[-900, -120, 60, 0.02], [260, 330, 120, -0.014], [1290, -520, 80, 0.016], [100, -1400, 100, 0.012], [640, 280, 70, 0.018]].map(([x, z, r, v]) =>
        {
            const g = this.place(x, z, 0, 0), k = new Mason(Math.round(x)), sail = fromLibrary('canvas', { side: THREE.DoubleSide, vertexColors: true }), hull = new THREE.SphereGeometry(1, 22, 12, 0, 6.283, Math.PI / 2, Math.PI / 2), p = hull.attributes.position; for(let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.25 * (1 - Math.max(0, p.getZ(i)) ** 2 * 0.45), p.getY(i) * 1.1, p.getZ(i) * 4.4); hull.computeVertexNormals(); k.put(stuff('paint_white'), hull, 0, 0.8, 0, { uv: { x: 3, y: 1 } }); k.put(stuff('planks'), new THREE.CircleGeometry(1, 24), 0, 0.78, 0, { rx: -Math.PI / 2, s: new V(1.15, 4.2, 1), uv: { x: 1, y: 3 } }); k.box(stuff('planks_dark'), 1.2, 0.5, 2, 0, 1.0, -0.5); k.log(stuff('drift'), [0, 0.6, 0.8], [0, 10, 0.8], 0.08); k.log(stuff('drift'), [0, 1.7, 0.8], [0, 1.8, -3.6], 0.06)
            const tri = (a, b, c) => { const s = new THREE.BufferGeometry(), P = [], U = [], n = 8, ix = []; for(let i = 0; i <= n; i++) for(let j = 0; j <= n - i; j++) { const u = i / n, w = j / n; P.push(Math.sin((u + w) * Math.PI * 0.9) * 0.45, a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * w, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * w); U.push(u, w) } let o = 0; for(let i = 0; i < n; i++) { const row = n - i + 1; for(let j = 0; j < row - 1; j++) { ix.push(o + j, o + j + 1, o + row + j); if(j < row - 2) ix.push(o + j + 1, o + row + j + 1, o + row + j) } o += row } s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); s.setIndex(ix); s.computeVertexNormals(); return s }; k.put(sail, tri([1.9, 0.7], [9.7, 0.7], [1.95, -3.5]), 0, 0, 0, { uv: { x: 3, y: 3 }, shade: 1.15 }); k.put(sail, tri([1.6, 1.0], [8.8, 0.95], [1.4, 4.2]), 0, 0, 0, { uv: { x: 3, y: 3 }, shade: 1.12 }); k.build(g, { distance: 0 }); return { g, x, z, r, v, a: rand() * 6.28 }
        })
    }

    // ── Bancos y farolillos por los caminos largos, y miradores sobre el mar
    rests()
    {
        for(const t of TRAILS) { if(/Barranco|Oasis|Charca/.test(t.name) || t.points.length < 60) continue; const k = new Mason(t.points.length); for(let i = 34; i < t.points.length - 20; i += 62) { const p = t.points[i], a = t.points[i - 1], b = t.points[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = i % 4 < 2 ? 1 : -1, nx = -(b[1] - a[1]) / l * s, nz = (b[0] - a[0]) / l * s, x = p[0] + nx * (t.r + 1.3), z = p[1] + nz * (t.r + 1.3), q = { x, z }; if(slope(x, z) > 0.42 || sample(x, z) < 0.05 || shore(x, z) < 4) continue; this.colliders.resolve(q, 0.9); if(Math.hypot(q.x - x, q.z - z) > 0.02) continue; this.bench(k, x, z, Math.atan2(-nx, -nz)); if(t.r > 1.15) this.lamp(x + (b[0] - a[0]) / l * 1.8, z + (b[1] - a[1]) / l * 1.8); k.build(this.scene, { distance: 95, items: [{ x, z }] }) } }
    }

    // tablas de los muelles
    deck(x, z) { for(const d of this.decks ?? []) { const dx = x - d.x, dz = z - d.z; if(Math.abs(dx) > 40 || Math.abs(dz) > 40) continue; const u = dx * d.c - dz * d.s, v = dx * d.s + dz * d.c; if(Math.abs(u) < d.half && v > d.from && v < d.to) return d.y ?? 0.65 } return null }

    update(dt, t, wind)
    {
        const gust = 0.25 + wind.gust * wind.force; for(const s of this.sails) s.rotation.z -= dt * gust * 0.75; if(this.ray) this.ray.rotation.y += dt * 0.6
        for(const f of this.flags) f.rotation.y = wind.angle - Math.PI / 2; this.glow.emissiveIntensity = 0.5 + day.night.value * 2.2
        for(const b of this.fleet) { b.a += dt * b.v; b.g.position.set(b.x + Math.cos(b.a) * b.r, b.h + Math.max(0, sample(b.x + Math.cos(b.a) * b.r, b.z + Math.sin(b.a) * b.r)) * 0.35 + Math.sin(t * 0.13 + b.r) * 5, b.z + Math.sin(b.a) * b.r); b.g.rotation.y += dt * 0.02; b.flame.visible = Math.sin(t * 0.7 + b.r) > 0.55; b.flame.scale.y = 1 + Math.sin(t * 40) * 0.2 }
        for(const y of this.yachts) { y.a += dt * y.v; const s = Math.sign(y.v); y.g.position.set(y.x + Math.cos(y.a) * y.r, Math.sin(t * 0.9 + y.r) * 0.12, y.z + Math.sin(y.a) * y.r); y.g.rotation.set(Math.sin(t * 0.8 + y.r) * 0.03, Math.atan2(-Math.sin(y.a) * s, Math.cos(y.a) * s), 0.09 * s + Math.sin(t * 0.6) * 0.03, 'YXZ') }
        for(const [i, b] of (this.boats ?? []).entries()) { b.position.y += (-0.18 + Math.sin(t * 1.3 + i * 2) * 0.04 - b.position.y) * 0.1; b.rotation.z = Math.sin(t * 1.0 + i * 3) * 0.035 }
    }
}
