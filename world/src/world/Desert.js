import * as THREE from 'three/webgpu'
import { placeLamps } from './Farolas.js'
import { attribute, positionLocal, vec3, smoothstep } from 'three/tsl'
import { Mason, stuff } from './mason.js'
import { Geo } from './Flora.js'
import { mulberry32, trackSamples } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { adobe as adobePlan } from './houses.js'
import { sample, slope, clear, aridity, trailGap, MESAS, PONDS, CANYON, canyonX } from './wild.js'
import { beyond } from './bounds.js'
import { day } from './daylight.js'
import { cells, cull } from './Chunks.js'
import { fromLibrary } from './materials.js'
import { shell } from './lod.js'
import { tread } from '../engine/Tread.js'
import { lanternGlass } from './ventanas.js'

const C = h => new THREE.Color(h), V = THREE.Vector3, clampTo = (v, a, b) => Math.min(b, Math.max(a, v))

// tubo acanalado (cactus, troncos de palmera) a lo largo de una curva; `radius(t)`, `ribs` costillas y color por profundidad
function ribbed(g, points, radius, { ribs = 12, depth = 0.16, sides = 4, rings = 26, low, high, tipRound = true, bark = 0 })
{
    const curve = new THREE.CatmullRomCurve3(points), n = ribs * sides, frames = curve.computeFrenetFrames(rings), base = g.p.length / 3, P = [], K = []
    for(let j = 0; j <= rings; j++)
    {
        // la punta se cierra en cúpula
        const body = rings - 8, t = !tipRound ? j / rings : j < body ? j / body * 0.93 : 0.93 + 0.07 * Math.sin((j - body) / 8 * Math.PI / 2), c = curve.getPointAt(t), fr = Math.min(rings, Math.round(t * rings)), N = frames.normals[fr], B = frames.binormals[fr], end = tipRound ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.93) / 0.07), 2))) : 1
        for(let i = 0; i <= n; i++)
        {
            const a = i / n * Math.PI * 2, w = Math.cos(a * ribs), r = radius(t) * end * (1 + w * depth) * (1 + (bark ? (j % 2 ? -bark : bark) : 0))
            P.push(c.clone().addScaledVector(N, Math.cos(a) * r).addScaledVector(B, Math.sin(a) * r))
            // espinas: puntos claros en lo alto de cada costilla
            const thorn = w > 0.9 && j % 2 && !bark ? 0.75 : 0; K.push(low.clone().lerp(high, clampTo(w * 0.5 + 0.5, 0, 1) * 0.8 + thorn * 0.2).lerp(C('#efe3bd'), thorn * 0.7))
        }
    }
    const row = n + 1
    for(let j = 0; j <= rings; j++) for(let i = 0; i <= n; i++)
    {
        const at = (a, b) => P[Math.min(rings, Math.max(0, b)) * row + (a + n) % n], q = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1))); if(q.lengthSq() < 1e-14) q.set(0, 1, 0); q.normalize()
        const p = P[j * row + i], c = P.slice(j * row, j * row + n).reduce((s, v) => s.add(v), new V()).divideScalar(n); if(q.dot(p.clone().sub(c)) < 0) q.negate(); g.p.push(p.x, p.y, p.z); g.n.push(q.x, q.y, q.z); const k = K[j * row + i]; g.c.push(k.r, k.g, k.b)
    }
    for(let j = 0; j < rings; j++) for(let i = 0; i < n; i++) { const a = base + j * row + i, b = a + 1, c = a + row, d = c + 1; g.i.push(a, b, d, a, d, c) }
}

// El desierto: saguaros, chumberas, agaves y matojos; el arco de roca, el oasis con sus palmeras, el poblado de adobe
// de Las Dunas con pozo, aguada del tren y molino de viento, y bolas de paja que ruedan con el aire.
export class Desert
{
    // `solo`: nada más que las plantas, sin sembrar (las usa la isla enorme)
    constructor({ scene, colliders, assets, wind, vapour, skin, interiors, solo = false })
    {
        this.solo = solo
        Object.assign(this, { scene, colliders, assets, wind, vapour, skin, interiors }); this.rand = mulberry32(6021); this.R = (a, b) => a + this.rand() * (b - a)
        this.lamps = []; this.glow = lanternGlass(new THREE.MeshStandardNodeMaterial({ color: '#ffe2a8', emissive: new THREE.Color('#ffb04a'), emissiveIntensity: 1.6, name: 'window_glow' }))
        // plantas: color por vértice, algo de luz a través y el viento del juego
        const home = attribute('instOffset', 'vec2'), push = wind.offsetNode(home)
        this.plant = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.78 }); this.plant.emissiveNode = attribute('color', 'vec3').mul(0.05).mul(day.ambient)
        this.leafy = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }); this.leafy.emissiveNode = attribute('color', 'vec3').mul(0.1).mul(day.ambient)
        this.leafy.positionNode = positionLocal.add(vec3(push.x, 0, push.y).mul(smoothstep(0.1, 1.5, positionLocal.y)).mul(0.3)).add(tread.pushNode(home).mul(vec3(0.15, -0.12, 0.15)).mul(smoothstep(0, 0.6, positionLocal.y)))
        this.frond = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }); this.frond.emissiveNode = attribute('color', 'vec3').mul(0.14).mul(day.ambient)
        this.frond.positionNode = positionLocal.add(vec3(push.x, push.length().mul(-0.35), push.y).mul(smoothstep(4.5, 8.5, positionLocal.y.add(positionLocal.xz.length().mul(0.9)))).mul(1.5))
        this.cacti(); this.scrub(); if(solo) return
        this.stones(); this.arch(); this.palms(); this.village(); this.fossil(); this.tumbleweeds()
    }

    spots(count, { gap = 5, room = 1.5, steep = 0.5, near = 0, seed = 0, accept = null })
    {
        const rand = mulberry32(900 + seed), out = []; if(this.solo) return out
        for(let guard = 0; out.length < count && guard < count * 160; guard++)
        {
            const x = 172 + rand() * 390, z = -722 + rand() * 350, a = aridity(x, z); if(beyond(x, z) > 14 || a < 0.55 || rand() > a || (near && trailGap(x, z) > near && rand() < 0.7)) continue
            if(!clear(x, z, room) || slope(x, z, 1.2) > steep || (Math.abs(x - canyonX(z)) < 9 && z > CANYON.z0 && z < CANYON.z1) || (accept && !accept(x, z)) || out.some(o => Math.abs(o.x - x) < gap && Math.hypot(o.x - x, o.z - z) < gap)) continue
            out.push({ x, z, y: sample(x, z), rand: rand() })
        }
        return out
    }
    sow(shapes, material, items, { scale = [0.8, 1.2], distance = 150, cell = 46, sink = 0.05, cast = true } = {})
    {
        (this.sown ??= []).push({ shapes, material })
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new V(0, 1, 0), tint = new THREE.Color(), { R } = this
        items.forEach((it, i) => { it.kind = i % shapes.length; it.scale = R(...scale) })
        for(let k = 0; k < shapes.length; k++) for(const list of cells(items.filter(it => it.kind === k), cell))
        {
            const g = shell(shapes[k]), mesh = new THREE.InstancedMesh(g, material, list.length), off = new Float32Array(list.length * 2)
            list.forEach((it, i) => { mesh.setMatrixAt(i, M.compose(new V(it.x, it.y - sink * it.scale, it.z), q.setFromAxisAngle(UP, R(0, 6.28)), new V(it.scale, it.scale * R(0.92, 1.12), it.scale))); mesh.setColorAt(i, tint.setRGB(R(0.88, 1.12), R(0.9, 1.08), R(0.85, 1.05))); off.set([it.x, it.z], i * 2) })
            g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); mesh.castShadow = cast; mesh.receiveShadow = true; mesh.userData.noShelter = true; this.scene.add(mesh); cull(list, [mesh], distance)
        }
    }

    cacti()
    {
        const { R } = this, low = C('#26401f'), high = C('#7f9a58')
        const saguaro = (arms, H) =>
        {
            const g = new Geo(), r0 = 0.27; ribbed(g, [new V(0, -0.3, 0), new V(0.02, H * 0.35, 0), new V(-0.03, H * 0.7, 0.03), new V(0, H, 0)], t => r0 * (0.8 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.8) * 0.24), { ribs: 15, depth: 0.13, rings: 34, low, high })
            for(let k = 0; k < arms; k++) { const a = k * 2.3 + R(0, 1), y = H * R(0.36, 0.58), l = R(0.55, 0.85), up = R(1, 2.1), d = new V(Math.cos(a), 0, Math.sin(a)); ribbed(g, [new V(0, y, 0).addScaledVector(d, 0.1), new V(0, y - 0.02, 0).addScaledVector(d, l * 0.65), new V(0, y + 0.2, 0).addScaledVector(d, l), new V(0, y + up * 0.55, 0).addScaledVector(d, l + 0.05), new V(0, y + up, 0).addScaledVector(d, l + 0.02)], t => 0.17 * (0.85 + Math.sin(t * 2.6) * 0.18), { ribs: 11, depth: 0.14, rings: 24, low, high }) }
            // corona de flores
            for(let k = 0; k < 9; k++) { const a = k * 0.7; for(let q = 0; q < 6; q++) g.blade(new V(Math.cos(a) * 0.14, H - 0.02, Math.sin(a) * 0.14), a + (q - 2.5) * 0.5, 0.075, 0.045, 0.06, 0.01, C('#d8cf9a'), C('#fffbe8'), 3) }
            return g.build()
        }
        const tall = this.spots(120, { gap: 9, room: 2, near: 70, seed: 1 }); this.sow([saguaro(2, 4.6), saguaro(3, 5.4), saguaro(1, 3.8), saguaro(0, 2.7), saguaro(4, 6)], this.plant, tall, { scale: [0.75, 1.25], distance: 260 })
        for(const it of tall) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.33 * it.scale })
        const barrel = (n) => { const g = new Geo(); for(let k = 0; k < n; k++) { const a = k * 2.1, d = k ? 0.42 : 0, s = R(0.75, 1) * (k ? 0.7 : 1), x = Math.cos(a) * d, z = Math.sin(a) * d; ribbed(g, [new V(x, -0.12, z), new V(x, 0.2 * s, z), new V(x, 0.62 * s, z)], t => 0.27 * s * Math.sin(Math.PI * (0.22 + t * 0.62)), { ribs: 19, depth: 0.11, sides: 3, rings: 14, low: C('#2f4a22'), high: C('#a8a04f') }); for(let q = 0; q < 7; q++) for(let e = 0; e < 5; e++) g.blade(new V(x + Math.cos(q * 0.9) * 0.08 * s, 0.6 * s, z + Math.sin(q * 0.9) * 0.08 * s), q * 0.9 + (e - 2) * 0.6, 0.06, 0.035, 0.05, 0.01, C('#c23a5a'), C('#ff9ab0'), 3) } return g.build() }
        this.sow([barrel(1), barrel(3), barrel(4)], this.plant, this.spots(150, { gap: 4, room: 0.8, near: 40, seed: 2 }), { scale: [0.6, 1.15], distance: 75 })
        // chumbera: palas que salen unas de otras
        const pear = () =>
        {
            const g = new Geo(), pad = (at, up, face, s, level) =>
            {
                const side = new V().crossVectors(up, face).normalize(), nor = new V().crossVectors(side, up).normalize(), c0 = C('#3f6330'), c1 = C('#8fae62')
                g.patch(16, 9, (u, v) => { const a = u * Math.PI * 2, e = v * Math.PI, w = Math.sin(e) * (0.78 + 0.22 * Math.sin(e * 0.5 + 0.7)), dot = (Math.round(u * 16) + Math.round(v * 9)) % 3 === 0 ? 0.55 : 0; return [at.clone().addScaledVector(up, (1 - Math.cos(e)) * 0.19 * s).addScaledVector(side, Math.cos(a) * w * 0.145 * s).addScaledVector(nor, Math.sin(a) * w * 0.034 * s), c0.clone().lerp(c1, v * 0.7 + 0.1).lerp(C('#efe6c2'), dot * 0.5)] })
                const top = at.clone().addScaledVector(up, 0.36 * s)
                if(level < 3) for(let k = 0, n = level ? (this.rand() < 0.7 ? 2 : 1) : 3; k < n; k++) { const lean = (k - (n - 1) / 2) * 0.95 + R(-0.25, 0.25), u2 = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean)).addScaledVector(nor, R(-0.35, 0.35)).normalize(); pad(at.clone().addScaledVector(up, 0.33 * s).addScaledVector(side, Math.sin(lean) * 0.1 * s), u2, face.clone().applyAxisAngle(up, R(-0.9, 0.9)), s * R(0.8, 1), level + 1) }
                else for(let k = -1; k <= 1; k++) g.dome(top.clone().addScaledVector(side, k * 0.07 * s).setY(top.y - 0.02 + (k ? -0.02 : 0)), 0.026, 0.055, C('#8c1f3a'), C('#d8486a'))
            }
            for(let k = 0; k < 4; k++) { const a = k * 1.7 + R(0, 0.5); pad(new V(Math.cos(a) * 0.2, -0.04, Math.sin(a) * 0.2), new V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35).normalize(), new V(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(new V(0, 1, 0), R(-0.6, 0.6)), R(1, 1.35), 0) } return g.build()
        }
        const pears = this.spots(110, { gap: 6, room: 1.3, near: 45, seed: 3 }); this.sow([pear(), pear(), pear()], this.plant, pears, { scale: [0.8, 1.6], distance: 110 }); for(const it of pears) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.45 * it.scale })
        const agave = () => { const g = new Geo(); for(let k = 0; k < 34; k++) { const a = k * 2.39996, t = k / 34; g.blade(new V(Math.cos(a) * 0.05, 0.02 + t * 0.12, Math.sin(a) * 0.05), a, 0.72 - t * 0.35, 0.13 - t * 0.04, 0.16 + t * 0.62, 0.05, C('#4a6a5c'), k % 5 ? C('#a5bda0') : C('#c9b98a'), 6) } return g.build() }
        this.sow([agave(), agave()], this.plant, this.spots(150, { gap: 4.5, room: 1, near: 45, seed: 4 }), { scale: [0.6, 1.4], distance: 80 })
    }

    scrub()
    {
        const { R } = this
        const sage = (c0, c1, H) => { const g = new Geo(); for(let k = 0; k < 24; k++) { const a = k * 2.39996, d = R(0.08, 0.5), top = new V(Math.cos(a) * d, R(0.24, 0.62) * H, Math.sin(a) * d); g.stem(new V(0, -0.04, 0), top, 0.009, C('#5b4632'), C('#8a7656'), R(-0.05, 0.05)); for(let q = 0; q < 9; q++) { const t = 0.4 + q * 0.07; g.blade(new V(top.x * t, top.y * t, top.z * t), q * 2.4 + a, R(0.05, 0.1), 0.02, R(0.02, 0.08), 0.01, c0, c1, 2) } } return g.build() }
        const bunch = () => { const g = new Geo(); for(let k = 0; k < 46; k++) { const a = k * 2.39996, r = R(0, 0.09); g.blade(new V(Math.cos(a) * r, -0.02, Math.sin(a) * r), a, R(0.12, 0.36), 0.009, R(0.28, 0.55), R(0.04, 0.2), C('#7a6234'), C('#e2c98c'), 4) } return g.build() }
        this.sow([sage(C('#6f7f5c'), C('#b3bd94'), 1), sage(C('#7d7a4c'), C('#cbbd7e'), 0.85), sage(C('#5e7350'), C('#9cae7c'), 1.3)], this.leafy, this.spots(520, { gap: 2.6, room: 0.7, near: 48, seed: 5 }), { scale: [0.7, 1.7], distance: 62, cell: 26 })
        this.sow([bunch(), bunch()], this.leafy, this.spots(900, { gap: 1.7, room: 0.5, near: 40, seed: 6 }), { scale: [0.6, 1.35], distance: 48, cell: 22, cast: false })
    }

    stones()
    {
        const { rand, R } = this, list = []
        for(const it of this.spots(230, { gap: 3, room: 0.8, steep: 0.9, seed: 7 })) { const s = rand() < 0.16 ? R(0.9, 2.1) : R(0.18, 0.75); list.push({ ...it, y: it.y - s * 0.3, s, kind: [1, 3, 6][Math.floor(rand() * 3)], rot: R(0, 6.28), tall: R(0.7, 1.3) }) }
        // derrubios al pie de las mesetas y por el fondo del barranco
        for(const m of MESAS) for(let k = 0; k < 26; k++) { const a = R(0, 6.28), d = m.r * R(1.05, 1.75), x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d, s = R(0.4, 2.3) * (d < m.r * 1.35 ? 1 : 0.55); if(!clear(x, z, s + 1)) continue; list.push({ x, z, y: sample(x, z) - s * 0.35, s, kind: [1, 3, 6][k % 3], rot: R(0, 6.28), rand: rand(), tall: R(0.7, 1.4) }) }
        for(let k = 0; k < 46; k++) { const z = R(CANYON.z0 + 20, CANYON.z1 - 14), x = canyonX(z) + (k % 2 ? 1 : -1) * R(2.4, 4.6), s = R(0.2, 1.05); if(!clear(x, z, 0.2)) continue; list.push({ x, z, y: sample(x, z) - s * 0.3, s, kind: [1, 3, 6][k % 3], rot: R(0, 6.28), rand: rand(), tall: R(0.8, 1.3) }) }
        for(const it of list) if(it.s > 0.42) this.colliders.circles.push({ x: it.x, z: it.z, r: it.s * 0.75, ghost: true })
        this.assets.placeBoulders(this.scene, list, 150, this.colliders)
    }

    // ── El Arco: un puente de arenisca por debajo del cual pasa el tren
    arch()
    {
        const track = trackSamples(1), i = track.reduce((b, p, k) => Math.hypot(p.x - 372, p.z + 610) < Math.hypot(track[b].x - 372, track[b].z + 610) ? k : b, 0), p = track[i], q = track[i + 1], yaw = Math.atan2(q.x - p.x, q.z - p.z), rough = valueNoise(11), fine = valueNoise(12)
        const around = 60, along = 110, pos = [], land = [], ix = [], c = Math.cos(yaw), s = Math.sin(yaw)
        for(let j = 0; j <= along; j++) for(let k = 0; k <= around; k++)
        {
            const t = j / along * Math.PI, a = k / around * Math.PI * 2, thick = 2.5 + Math.pow(Math.abs(Math.cos(t)), 3) * 3.4 + 0.5 * Math.sin(t * 3 + 1), ex = Math.cos(t), ey = Math.sin(t)
            const X = ex * 10.6, Y = ey * 11.5 - 1.2, ca = Math.cos(a), sa = Math.sin(a), nx = ex * ca, ny = ey * ca, lump = (fbm(rough, X * 0.24 + ca * 1.4 + 9, Y * 0.3 + sa * 1.6, 4) - 0.5) * 2.7, ledge = (fine(Math.floor((Y + ny * thick) * 1.5) * 3.1, 7) - 0.5) * 0.65
            const r = Math.max(1.3, thick + lump + ledge); const inner = ca < 0 ? Math.min(r, Math.max(1.2, 10.6 - 5.4 - Math.max(0, 3 - Y) * 0.1)) : r
            const lx = X + nx * (ca < 0 ? inner : r), ly = Y + ny * (ca < 0 ? inner : r), lz = sa * r * 1.12
            pos.push(p.x + lx * c + lz * s, ly, p.z - lx * s + lz * c); land.push(0, 0, 0)
        }
        for(let j = 0; j < along; j++) for(let k = 0; k < around; k++) { const a = j * (around + 1) + k, b = a + 1, d = a + around + 1, e = d + 1; ix.push(a, d, b, b, d, e) }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const n = pos.length / 3, all = new Float32Array(n * 4), way = new Float32Array(n * 4); for(let i = 0; i < n; i++) { all.set([land[i * 3], land[i * 3 + 1], land[i * 3 + 2], 0], i * 4); way.set([8, 0, 8, 1], i * 4) } g.setAttribute('land', new THREE.BufferAttribute(all, 4)); g.setAttribute('way', new THREE.BufferAttribute(way, 4)); g.setAttribute('scarp', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(ix); g.computeVertexNormals()
        // la cara de fuera tiene que mirar hacia fuera
        { const N = g.attributes.normal, m = Math.floor(along / 2) * (around + 1); if(N.getY(m) < 0) { g.setIndex(ix.reverse()); g.computeVertexNormals() } }
        g.userData.whole = true; const mesh = new THREE.Mesh(g, this.skin); mesh.castShadow = mesh.receiveShadow = true; this.scene.add(mesh); mesh.userData.managed = true
        for(const e of [-1, 1]) this.colliders.circles.push({ x: p.x + c * e * 10.9, z: p.z - s * e * 10.9, r: 5.1 })
        this.gate = { x: p.x, z: p.z }
    }

    // ── Palmeras datileras, alrededor del agua
    palms()
    {
        const { rand, R } = this, make = (H, lean) =>
        {
            const g = new Geo(), top = new V(lean, H, lean * 0.4); ribbed(g, [new V(0, -0.4, 0), new V(lean * 0.12, H * 0.35, 0), new V(lean * 0.5, H * 0.72, lean * 0.15), top], t => 0.2 - t * 0.055 + 0.16 * Math.exp(-t * 14), { ribs: 9, depth: 0.05, sides: 2, rings: 58, low: C('#5e4a34'), high: C('#a08a66'), tipRound: false, bark: 0.085 })
            const frond = (a, rise, L, dry) =>
            {
                const d = new V(Math.cos(a), 0, Math.sin(a)), side = new V(-d.z, 0, d.x), at = (t) => top.clone().addScaledVector(d, t * L * (1 - 0.12 * t)).add(new V(0, rise * t * L * 0.75 - t * t * L * (0.62 + rise * 0.12), 0)), n = 24, c0 = dry ? C('#6f5a30') : C('#2f4d1c'), c1 = dry ? C('#c0a566') : C('#86a344')
                for(let k = 0; k < 7; k++) { const a0 = at(k / 7), a1 = at((k + 1) / 7); g.stem(a0, a1, 0.022 * (1 - k / 9), C('#8a8440'), C('#a39a50')) }
                for(let k = 2; k < n; k++) for(const s of [-1, 1]) { const t = k / n, p = at(t), l = 0.62 * Math.sin(Math.PI * (0.16 + t * 0.78)), dir = side.clone().multiplyScalar(s).addScaledVector(d, 0.62), ang = Math.atan2(dir.z, dir.x); g.blade(p, ang, l, 0.045, 0.1, 0.22, c0, c1, 2) }
            }
            for(let k = 0; k < 24; k++) frond(k * 2.39996, 1.25 - k * 0.062, R(2.1, 2.9), k > 21)
            for(let k = 0; k < 4; k++) { const a = k * 1.6 + 0.4; for(let q = 0; q < 22; q++) { const r = 0.24 + R(0, 0.15); g.dome(new V(top.x + Math.cos(a) * r + R(-0.06, 0.06), H - 0.25 - R(0, 0.42), top.z + Math.sin(a) * r + R(-0.06, 0.06)), 0.028, 0.036, C('#7a3a14'), C('#d08a34')) } }
            return g.build()
        }
        const o = PONDS[1], list = []; for(let guard = 0; list.length < 26 && guard < 4000; guard++) { const a = R(0, 6.28), r = o.r * R(1.12, 2.15), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if(!clear(x, z, 1) || slope(x, z) > 0.6 || list.some(q => Math.hypot(q.x - x, q.z - z) < 2.6)) continue; list.push({ x, z, y: sample(x, z), rand: rand() }) }
        for(const [x, z] of [[322, -500], [360, -502], [323, -539]]) list.push({ x, z, y: sample(x, z), rand: rand() })
        this.sow([make(6.6, 0.9), make(8, -0.7), make(5.2, 1.5), make(7.2, 0.25)], this.frond, list, { scale: [0.8, 1.15], distance: 240, cell: 60 }); for(const it of list) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.26 })
        // verdor junto al agua
        const fern = () => { const g = new Geo(); for(let k = 0; k < 18; k++) { const a = k * 2.39996; g.blade(new V(0, 0, 0), a, R(0.3, 0.6), 0.05, R(0.3, 0.6), 0.25, C('#2f5520'), C('#86b04a'), 5) } return g.build() }, low = []
        for(let guard = 0; low.length < 90 && guard < 4000; guard++) { const a = R(0, 6.28), r = o.r * R(0.98, 1.75), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, y = sample(x, z); if(y < o.level + 0.1 || slope(x, z) > 0.8) continue; low.push({ x, z, y, rand: rand() }) } this.sow([fern(), fern()], this.leafy, low, { scale: [0.6, 1.4], distance: 80 })
    }

    // ── Las Dunas: casas de adobe alrededor de una plaza con pozo
    village()
    {
        const { colliders } = this, adobe = fromLibrary('plaster', { vertexColors: true, color: '#c4a488' }), cream = fromLibrary('plaster', { vertexColors: true, color: '#e6cfae' }), wood = stuff('drift'), old = stuff('barnwood'), iron = stuff('iron'), stone = stuff('stone'), clay = fromLibrary('plaster', { vertexColors: true, color: '#a05a3a' }), blue = stuff('paint_blue'), rug = stuff('rug')
        const put = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, sample(x, z) - 0.02, z); g.rotation.y = ry; this.scene.add(g); g.updateMatrixWorld(true); return g }
        const spot = (g, x, z) => { const v = new V(x, 0, z).applyMatrix4(g.matrixWorld); return { x: v.x, z: v.z } }, solid = (g, x, z, hw, hd, o = {}) => colliders.boxes.push({ ...spot(g, x, z), hw, hd, rot: g.rotation.y, ...o })
        // un volumen de adobe: paredes en talud, aristas romas y superficie ondulada a mano
        const lump = (() => { const made = new Map(); return (w, h, d) => { const key = [w, h, d].join(); if(made.has(key)) return made.get(key); const g = new THREE.BoxGeometry(w, h, d, Math.round(w * 4), Math.round(h * 4), Math.round(d * 4)), p = g.attributes.position, n1 = valueNoise(w * 7 + d), v = new V(), r = 0.24, in3 = new V(w / 2 - r, h / 2 - r, d / 2 - r)
            for(let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = new V(clampTo(v.x, -in3.x, in3.x), clampTo(v.y, -h / 2, in3.y), clampTo(v.z, -in3.z, in3.z)), o = v.clone().sub(q); if(o.lengthSq() > 1e-9) { o.normalize(); v.copy(q).addScaledVector(o, r) } const taper = 1 - (v.y / h + 0.5) * 0.055, bump = (n1(v.x * 1.3 + v.y * 0.7 + 20, v.z * 1.3 + v.y * 1.1 + 20) - 0.5) * 0.11; v.x = v.x * taper + Math.sign(v.x) * bump * (Math.abs(v.x) > in3.x - 0.01 ? 1 : 0); v.z = v.z * taper + Math.sign(v.z) * bump * (Math.abs(v.z) > in3.z - 0.01 ? 1 : 0); p.setXYZ(i, v.x, v.y, v.z) }
            g.computeVertexNormals(); g.computeBoundingBox(); made.set(key, g); return g } })()
        const house = (x, z, ry, w, d, h, { upper = null, door = 0, windows = [], side = [], mat = adobe, trim = wood, awning = false } = {}) =>
        {
            const g = put(x, z, ry), k = new Mason(Math.round(x * 13 + z)), R = (a, b) => k.R(a, b)
            const mass = (X, Z, W, D, Y, H) =>
            {
                k.put(mat, lump(W, H, D), X, Y + H / 2, Z, { scale: 0.42, shade: 1.03 })
                // pretil en los cuatro lados, vigas que asoman y gárgolas de madera
                for(const [a, b, l, dd] of [[0, D / 2 - 0.22, W - 0.1, 0.32], [0, -D / 2 + 0.22, W - 0.1, 0.32]]) k.put(mat, lump(+(l * 0.95).toFixed(1), 0.6, dd), X + a, Y + H + 0.12, Z + b, { scale: 0.42 }); for(const s of [-1, 1]) k.put(mat, lump(0.32, 0.6, +((D - 0.5) * 0.95).toFixed(1)), X + s * (W / 2 - 0.26), Y + H + 0.12, Z, { scale: 0.42 })
                for(let q = -W / 2 + 0.55; q < W / 2 - 0.3; q += 0.72) k.log(trim, [X + q, Y + H - 0.42 + R(-0.03, 0.03), Z + D / 2 - 0.35], [X + q + R(-0.03, 0.03), Y + H - 0.42 + R(-0.02, 0.02), Z + D / 2 + R(0.24, 0.42)], R(0.075, 0.1), { sides: 9, taper: 1 })
                k.box(old, 0.17, 0.11, 0.62, X + W * 0.36, Y + H - 0.12, Z + D / 2 + 0.26)
            }
            mass(0, 0, w, d, -0.3, h + 0.3); if(upper) { const [ux, uz, uw, ud, uh] = upper; mass(ux, uz, uw, ud, h - 0.1, uh); // escalera de mano para subir
                k.at(-w / 2, 0, -0.5, -Math.PI / 2, () => { for(const s of [-0.22, 0.22]) k.log(wood, [s, 0, 0.95], [s, h + 1.25, 0.12], 0.04, { sides: 7 }); for(let y = 0.35; y < h + 1; y += 0.36) { const t = y / (h + 1.25); k.log(wood, [-0.3, y, 0.95 - t * 0.83], [0.3, y, 0.95 - t * 0.83], 0.026, { sides: 6 }) } }) }
            // huecos: jambas hundidas, dintel de tronco, puerta de tablas y ventanas con reja o contraventana
            const opening = (X, Y, Z, W, H, turn, kind) => k.at(X, Y, Z, turn, () =>
            {
                k.box(old, W, H, 0.05, 0, H / 2, 0.015, { shade: kind === 'door' ? 0.75 : 0.28 }); k.log(wood, [-W / 2 - 0.24, H + 0.07, 0.04], [W / 2 + 0.24, H + 0.09, 0.04], 0.1, { sides: 9 }); for(const s of [-1, 1]) k.put(mat, lump(0.2, +(H + 0.1).toFixed(1), 0.2), s * (W / 2 + 0.09), H / 2, 0.02, { scale: 0.42, shade: 1.05 })
                if(kind === 'door') { for(let i = 0; i < 5; i++) k.box(blue, W / 5 - 0.012, H - 0.03, 0.045, -W / 2 + (i + 0.5) * W / 5, H / 2, 0.055, { shade: 0.9 }); for(const y of [0.35, H - 0.4]) k.box(blue, W - 0.04, 0.13, 0.03, 0, y, 0.09, { shade: 0.75 }); k.put(iron, new THREE.TorusGeometry(0.05, 0.011, 6, 12), W * 0.32, H * 0.5, 0.1); k.stone(stuff('flag'), W + 0.4, 0.14, 0.55, 0, 0.0, 0.32) }
                else { for(let i = 0; i < 4; i++) k.log(wood, [-W / 2 + (i + 0.5) * W / 4, 0, 0.06], [-W / 2 + (i + 0.5) * W / 4, H, 0.06], 0.022, { sides: 6 }); k.put(mat, lump(+(W + 0.4).toFixed(1), 0.2, 0.3), 0, -0.05, 0.06, { scale: 0.42 }) }
            })
            opening(door, 0, d / 2 - 0.02, 0.95, 1.95, 0, 'door'); 
            for(const X of windows) { opening(X, 1.15, d / 2 - 0.03, 0.62, 0.72, 0); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.7), this.glow); p.position.set(X, 1.5, d / 2 + 0.028); g.add(p) } for(const Z of side) opening(w / 2 - 0.04, 1.15, Z, 0.62, 0.72, Math.PI / 2)
            if(awning) { for(const s of [-1, 0, 1]) { k.log(wood, [s * (w / 2 - 0.3), -0.2, d / 2 + 2.3], [s * (w / 2 - 0.3), 2.35, d / 2 + 2.3], 0.08); if(s) colliders.circles.push({ ...spot(g, s * (w / 2 - 0.3), d / 2 + 2.3), r: 0.1 }) } k.log(wood, [-w / 2, 2.4, d / 2 + 2.3], [w / 2, 2.4, d / 2 + 2.3], 0.075); for(let q = -w / 2 + 0.1; q < w / 2; q += 0.17) k.log(wood, [q, 2.62, d / 2 - 0.1], [q + R(-0.05, 0.05), 2.5 + R(-0.03, 0.03), d / 2 + 2.7], R(0.022, 0.04), { sides: 5 }) }
            k.build(g, { distance: 170 }); this.interiors.enter(g, this.interiors.settle(g, adobePlan(w, d, h, door, windows, side, upper && [upper[2], upper[3], upper[4]]), ['adobe', 'adobe_alcoba'])); return g
        }
        house(333, -533, 0.25, 6.4, 4.6, 3.0, { upper: [0, 0, 5.3, 3.8, 2.85], door: 0.9, windows: [-1.5], side: [0.2] })
        house(348, -531, -0.15, 7.2, 4.8, 2.9, { door: -1.6, windows: [0.8, 2.5], awning: true, mat: cream })
        house(361.5, -514, -1.5, 5.4, 4.4, 2.8, { door: 0.4, windows: [-1.4], side: [0] })
        house(355, -503.5, -2.35, 5.8, 4.4, 3.0, { upper: [0, 0, 4.8, 3.7, 2.85], door: -1.3, windows: [1.4] })
        house(312.5, -518, 1.25, 4.8, 4.0, 2.7, { door: 0.5, windows: [-1.2] })

        // el pozo, con brocal, horcas y cubo
        const w = put(341, -512.5, 0.3), k = new Mason(404); for(let r = 0; r < 5; r++) for(let i = 0; i < 14; i++) { const a = (i + (r % 2) / 2) / 14 * 6.283; k.box(stone, 0.46, 0.2, 0.3, Math.sin(a) * 1.0, 0.06 + r * 0.2, Math.cos(a) * 1.0, { ry: a, bevel: 0.045 }) } k.put(stuff('st_carbon'), new THREE.CircleGeometry(0.9, 20), 0, 0.25, 0, { rx: -Math.PI / 2, shade: 0.4 })
        for(const s of [-1, 1]) k.log(wood, [s * 1.02, 0, 0], [s * 0.95, 2.5, 0], 0.08); k.log(wood, [-1.25, 2.45, 0], [1.25, 2.5, 0], 0.075); k.put(wood, new THREE.CylinderGeometry(0.17, 0.17, 0.12, 16), 0, 2.2, 0, { rx: Math.PI / 2 }); k.log(iron, [0.16, 2.2, 0], [0.16, 1.35, 0], 0.012, { sides: 5 }); k.put(old, new THREE.CylinderGeometry(0.17, 0.13, 0.3, 14), 0.16, 1.18, 0); for(const y of [1.08, 1.27]) k.put(iron, new THREE.TorusGeometry(0.155, 0.01, 5, 18), 0.16, y, 0, { rx: Math.PI / 2 })
        colliders.circles.push({ x: 341, z: -512.5, r: 1.15, top: w.position.y + 0.98 })
        // tinajas, horno de barro, alfombras al sol, amarradero y bancos
        const jar = (s) => new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.27, 0.16], [0.31, 0.34], [0.25, 0.52], [0.15, 0.62], [0.14, 0.68], [0.19, 0.73], [0.16, 0.735], [0.11, 0.68]].map(([x, y]) => new THREE.Vector2(x * s, y * s)), 20)
        for(const [x, z, s] of [[2.0, 7.2, 1], [2.55, 7.0, 0.75], [2.2, 6.6, 0.6], [-13.0, -3.2, 1.1], [-12.5, -2.7, 0.7], [10.4, -4.4, 0.95], [-9, 6.8, 0.8]]) { k.put(clay, jar(s), x, 0, z, { shade: k.R(0.85, 1.1) }); colliders.circles.push({ ...spot(w, x, z), r: 0.28 * s, top: w.position.y + 0.72 * s }) }
        k.at(-6.4, 0, -11.4, 0.6, () => { const dome = new THREE.SphereGeometry(1, 26, 16, 0, 6.283, 0, 1.6), p = dome.attributes.position; for(let i = 0; i < p.count; i++) { const q = 1 + Math.sin(i * 1.7) * 0.012; p.setXYZ(i, p.getX(i) * q, p.getY(i) * 1.08, p.getZ(i) * q) } dome.computeVertexNormals(); k.put(adobe, dome, 0, 0, 0, { scale: 0.4 }); k.put(stuff('st_carbon'), new THREE.CircleGeometry(0.34, 16), 0, 0.42, 0.98, { shade: 0.3 }); for(let i = 0; i < 9; i++) { const a = Math.PI * i / 8; k.stone(adobe, 0.2, 0.2, 0.22, Math.cos(a) * 0.4, 0.4 + Math.sin(a) * 0.4, 0.95) } }); { const q = spot(w, -6.4, -11.4); colliders.circles.push({ ...q, r: 1.05 }); this.vapour.chimney(w, -6.4, 1.15, -11.4) }
        k.at(6.2, 0, 7.2, 0.2, () => { for(const s of [-1.6, 1.6]) k.log(wood, [s, -0.2, 0], [s, 1.7, 0], 0.055); k.log(wood, [-1.8, 1.62, 0], [1.8, 1.65, 0], 0.035); for(const x of [-0.85, 0.6]) { const c = new THREE.PlaneGeometry(1.1, 1.25, 8, 8), p = c.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5) * 0.04 * (0.7 - p.getY(i))); c.computeVertexNormals(); for(const f of [0, Math.PI]) k.put(rug, c, x, 1.02, f ? -0.045 : 0.045, { ry: f, uv: { x: 1, y: 1 } }) } })
        k.at(-10.5, 0, 9, 0.9, () => { for(const s of [-1.5, 0, 1.5]) k.log(wood, [s, -0.2, 0], [s, 1.0, 0], 0.07); k.log(wood, [-1.9, 0.95, 0], [1.9, 0.98, 0], 0.06) }); k.at(3.4, 0, -3.6, 0.4, () => { k.box(wood, 1.9, 0.08, 0.4, 0, 0.44, 0); for(const s of [-0.7, 0.7]) k.stone(stone, 0.4, 0.5, 0.4, s, 0.2, 0) }); colliders.seats.push({ ...spot(w, 3.4, -3.6), y: w.position.y + 0.48, rot: w.rotation.y + 0.4 + Math.PI, ahead: 0.55 })
        k.build(w, { distance: 130 })
        // faroles de la plaza
        const posts = [[334, -517], [349, -515], [337, -504]].map(([x, z]) => ({ x, y: sample(x, z), z, turn: x % 6.283 }))
        this.lamps.push(...placeLamps(this.scene, posts)); for(const { x, z } of posts) colliders.circles.push({ x, z, r: 0.2 })

        // ── la aguada del tren, al otro lado de la vía, y el molino de viento que la llena
        const t = put(364, -462.5, 0.1), q = new Mason(406), H = 4.4
        for(const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { q.log(old, [a * 1.55, -0.3, b * 1.55], [a * 1.25, H, b * 1.25], 0.13, { sides: 4 }); q.stone(stone, 0.8, 0.5, 0.8, a * 1.58, 0.05, b * 1.58) } for(const s of [-1, 1]) { for(const [y0, y1] of [[0.4, 2.3], [2.3, 4.2]]) { q.log(old, [-1.5, y0, s * 1.45], [1.4, y1, s * 1.35], 0.06, { sides: 4 }); q.log(old, [s * 1.45, y0, 1.5], [s * 1.35, y1, -1.4], 0.06, { sides: 4 }) } q.box(old, 3.2, 0.2, 0.16, 0, 2.3, s * 1.42); q.box(old, 0.16, 0.2, 3.2, s * 1.42, 2.3, 0) }
        for(let x = -1.7; x <= 1.7; x += 0.27) q.box(old, 0.25, 0.09, 3.6, x, H + 0.05, 0); for(let i = 0; i < 34; i++) { const a = i / 34 * 6.283; q.box(stuff('planks_dark'), 0.3, 2.5, 0.07, Math.sin(a) * 1.55, H + 1.35, Math.cos(a) * 1.55, { ry: a, shade: 1.1 }) } for(const y of [0.35, 1.0, 1.7, 2.35]) q.put(iron, new THREE.TorusGeometry(1.6, 0.024, 6, 40), 0, H + y, 0, { rx: Math.PI / 2 })
        for(let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * 6.283; for(let r = 0; r < 4; r++) q.box(stuff('shingles'), 0.62 - r * 0.13, 0.03, 0.56, Math.sin(a) * (1.62 - r * 0.42), H + 2.72 + r * 0.24, Math.cos(a) * (1.62 - r * 0.42), { ry: a, rx: 0.52 }) } q.put(iron, new THREE.SphereGeometry(0.12, 10, 8), 0, H + 3.72, 0)
        q.log(iron, [0, H + 0.5, -1.55], [0, H + 0.42, -3.5], 0.1, { taper: 1 }); q.log(iron, [0, H + 0.42, -3.5], [0, H - 0.45, -3.75], 0.11, { taper: 1 }); q.log(iron, [0, H + 1.9, -1.55], [0, H + 0.5, -3.3], 0.02, { sides: 5 }); q.build(t, { distance: 200 })
        for(const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) colliders.circles.push({ ...spot(t, a * 1.55, b * 1.55), r: 0.2 })
        const p = put(371.5, -458, 0), l = new Mason(407), Z = 8.2; for(const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) l.log(old, [a * 1.15, -0.3, b * 1.15], [a * 0.16, Z, b * 0.16], 0.07, { sides: 4 }); for(let y = 0.2; y < Z - 1; y += 1.5) { const r0 = 1.15 - y / Z, r1 = 1.15 - (y + 1.5) / Z; for(const s of [-1, 1]) { l.log(iron, [-r0, y, s * r0], [r1, y + 1.5, s * r1], 0.022, { sides: 5 }); l.log(iron, [s * r0, y, r0], [s * r1, y + 1.5, -r1], 0.022, { sides: 5 }); l.log(old, [-r1, y + 1.5, s * r1], [r1, y + 1.5, s * r1], 0.035, { sides: 4 }); l.log(old, [s * r1, y + 1.5, -r1], [s * r1, y + 1.5, r1], 0.035, { sides: 4 }) } } l.log(iron, [0, 0, 0], [0, Z, 0], 0.02, { sides: 6 }); l.build(p, { distance: 220 }); colliders.circles.push({ x: 371.5, z: -458, r: 1.3 })
        this.head = new THREE.Group(); this.head.position.set(0, Z + 0.1, 0); this.head.userData.live = true; p.add(this.head); const n = new Mason(408); n.box(iron, 0.26, 0.28, 0.7, 0, 0, 0.1); n.log(iron, [0, 0, -0.2], [0, 0.05, -2.3], 0.028, { sides: 6 }); n.box(stuff('paint_red'), 0.025, 0.85, 1.05, 0, 0.06, -2.55); n.build(this.head, { distance: 0 })
        this.fan = new THREE.Group(); this.fan.position.z = 0.55; this.head.add(this.fan); const f = new Mason(409); for(let i = 0; i < 18; i++) { const a = i / 18 * 6.283; f.at(0, 0, 0, 0, () => f.box(stuff('st_chapa'), 0.3, 0.95, 0.012, 0, 1.0, 0, { ry: 0.5, shade: 1.1 }), 0, a) } for(const r of [0.62, 1.28]) f.put(iron, new THREE.TorusGeometry(r, 0.014, 5, 40), 0, 0, 0); for(let i = 0; i < 6; i++) { const a = i * 1.047; f.log(iron, [0, 0, 0], [Math.sin(a) * 1.28, Math.cos(a) * 1.28, 0], 0.013, { sides: 5 }) } f.put(iron, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12), 0, 0, 0, { rx: Math.PI / 2 }); f.build(this.fan, { distance: 0 })
        // abrevadero al pie del molino y carro
        const a = put(374.5, -461.5, 0.5); a.add(this.assets.props.getObjectByName('trough').clone(true)); cull([{ x: 374.5, z: -461.5 }], [a], 120); colliders.boxes.push({ x: 374.5, z: -461.5, hw: 1.55, hd: 0.6, rot: 0.5, top: a.position.y + 0.72 }); const cart = put(334.5, -497.5, 2.2); cart.add(this.assets.props.getObjectByName('hay_cart').clone(true)); cull([{ x: 334.5, z: -497.5 }], [cart], 120); colliders.boxes.push({ x: 334.5, z: -497.5, hw: 1.35, hd: 0.9, rot: 2.2, top: cart.position.y + 1.45 })
    }

    // ── Un gigante de otro tiempo, medio enterrado en la arena
    fossil()
    {
        const x0 = 298, z0 = -545, bone = new THREE.MeshStandardNodeMaterial({ color: '#d9cba9', roughness: 0.85, vertexColors: true }), k = new Mason(500), at = (s) => [x0 + s * 0.86, z0 - s * 0.5 + Math.sin(s * 0.3) * 0.6]
        for(let i = 0; i < 26; i++) { const s = i * 0.46, [x, z] = at(s), y = sample(x, z), r = 0.24 * Math.sin(Math.PI * (0.18 + i / 26 * 0.72)); k.stone(bone, r * 2.6, r * 2, r * 1.7, x, y + 0.12 + Math.sin(i / 26 * Math.PI) * 0.28, z, { shade: 1.05 }); k.box(bone, 0.08, r * 1.7, 0.14, x, y + 0.3 + Math.sin(i / 26 * Math.PI) * 0.28 + r, z, { ry: 0.53, rx: 0.2 })
            if(i > 5 && i < 19) for(const e of [-1, 1]) { const S = 1.5 * Math.sin((i - 5) / 14 * Math.PI) + 0.5; let a = [x, y + 0.3, z]; for(let q = 1; q <= 7; q++) { const u = q / 7, o = Math.sin(u * 2.5) * S * e, b = [x + 0.5 * o, y + 0.3 + Math.sin(u * 2.7) * S * 1.05 - u * 0.75, z + 0.86 * o]; k.log(bone, a, b, 0.075 * (1.15 - u * 0.7), { sides: 7, taper: 0.9 }); a = b } } }
        const [hx, hz] = at(-1.5), y = sample(hx, hz); k.stone(bone, 1.7, 0.9, 1.0, hx, y + 0.38, hz, { ry: 0.53, rx: 0, rz: 0.1 }); k.stone(bone, 1.5, 0.34, 0.6, hx - 1.2, y + 0.3, hz + 0.68, { ry: 0.53, rx: 0, rz: 0.12 }); for(const e of [-1, 1]) k.put(stuff('st_carbon'), new THREE.SphereGeometry(0.17, 12, 8), hx - 0.2 + e * 0.24, y + 0.62, hz + 0.1 + e * 0.4, { shade: 0.3 }); for(let i = 0; i < 9; i++) k.put(bone, new THREE.ConeGeometry(0.045, 0.2, 6), hx - 0.6 - i * 0.14, y + 0.08, hz + 0.72 + i * 0.05, { rx: Math.PI })
        k.build(this.scene, { distance: 130 }); for(let i = 0; i < 6; i++) { const [x, z] = at(i * 2 - 1); this.colliders.circles.push({ x, z, r: 0.5, top: sample(x, z) + 0.6 }) }
    }

    // bolas de paja
    tumbleweeds()
    {
        const { R } = this, g = new Geo(); for(let k = 0; k < 70; k++) { const n = new V(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), m = new V(R(-1, 1), R(-1, 1), R(-1, 1)).cross(n).normalize(), a = n.clone().multiplyScalar(R(0.26, 0.42)), b = n.clone().multiplyScalar(0.3).addScaledVector(m, R(0.2, 0.36)); g.stem(a, b, 0.005, C('#7d6238'), C('#c7a869'), R(-0.12, 0.12)) }
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), geo = g.build(); this.balls = Array.from({ length: 9 }, () => { const mesh = new THREE.Mesh(geo, m); mesh.castShadow = true; mesh.userData.managed = mesh.userData.noShelter = true; mesh.visible = false; this.scene.add(mesh); return { mesh, x: 1e5, z: 0, y: 0, vy: 0, s: R(0.7, 1.3) } })
    }

    update(dt, elapsed, wind, player)
    {
        const p = player.position, here = aridity(p.x, p.z), a = wind.angle, dx = Math.sin(a), dz = Math.cos(a), speed = wind.gust * wind.force * 5.2
        if(this.fan) { this.fan.rotation.z += dt * (0.4 + speed * 0.9); this.head.rotation.y += Math.atan2(Math.sin(a + Math.PI - this.head.rotation.y), Math.cos(a + Math.PI - this.head.rotation.y)) * Math.min(1, dt * 0.6) }
        this.glow.emissiveIntensity = 0.5 + day.night.value * 2.2
        this.axis ??= new V(); this.turn ??= new THREE.Quaternion(); this.axis.set(dz, 0, -dx)
        for(const b of this.balls)
        {
            if(here < 0.5) { b.mesh.visible = false; b.x = 1e5; continue }
            if(Math.hypot(b.x - p.x, b.z - p.z) > 75) { const s = this.R(-45, 45); b.x = p.x - dx * this.R(20, 70) + dz * s; b.z = p.z - dz * this.R(20, 70) - dx * s; if(aridity(b.x, b.z) < 0.6 || beyond(b.x, b.z) > 10) { b.x = 1e5; b.mesh.visible = false; continue } b.y = sample(b.x, b.z) + 0.4 }
            const v = speed * (0.55 + b.s * 0.25); b.x += dx * v * dt; b.z += dz * v * dt; b.vy -= 7 * dt; b.y += b.vy * dt
            const floor = sample(b.x, b.z) + 0.4 * b.s; if(b.y < floor) { b.y = floor; b.vy = speed > 1.2 ? Math.random() * speed * 0.55 : 0 }
            b.mesh.visible = true; b.mesh.position.set(b.x, b.y, b.z); b.mesh.scale.setScalar(b.s); b.mesh.quaternion.premultiply(this.turn.setFromAxisAngle(this.axis, v * dt / (0.4 * b.s)))
        }
        // arena que corre a ras del suelo con las rachas
        if(here > 0.6 && speed > 1.6 && (this.puff = (this.puff ?? 0) - dt) < 0)
        {
            this.puff = 0.16; const x = p.x + this.R(-16, 16) - dx * 6, z = p.z + this.R(-16, 16) - dz * 6
            this.vapour.emit(x, sample(x, z) + 0.15, z, dx * speed * 1.3, 0.12, dz * speed * 1.3, { life: 2.4, size: 0.7, grow: 2.2, alpha: 0.1, tone: 0.78, drag: 0.3, rise: 0.05 })
        }
    }
}
