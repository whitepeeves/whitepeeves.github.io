import * as THREE from 'three/webgpu'
import { Fn, attribute, positionLocal, positionWorld, vec2, vec3, float, color, mix, smoothstep, texture, time, normalize } from 'three/tsl'
import { sample, slope, clear, aridity, golden, ashes, coldness, PONDS, OLD_TRAILS as TRAILS, shore, pondGap } from './wild.js'
import { beyond, rim } from './bounds.js'
import { mulberry32 } from './shapes.js'
import { valueNoise, fbm } from './noise.js'
import { day } from './daylight.js'
import { aridNode } from './wildnodes.js'
import { tread } from '../engine/Tread.js'
import { cells, cull } from './Chunks.js'
import { shell } from './lod.js'
import { FLOWERS, Geo } from './Flora.js'
import { shadeWater, rippleNormals } from './water.js'
import { albedo } from './materials.js'

// Lo que crece y corre por encima del relieve de Mountains.js (la hierba es la de engine/Grass.js): flores silvestres,
// juncos, y el agua quieta de la charca, el oasis y el ibón.
export class Prairie
{
    constructor({ scene, wind, sunDirection, environment, solo = false })
    {
        Object.assign(this, { scene, wind, sunDirection, environment, solo })
        this.rand = mulberry32(808); this.R = (a, b) => a + this.rand() * (b - a)
        this.flowers(); this.ponds()
    }

    // ── Flores: el prado entero a manchas de color, y gencianas y campanillas por la montaña
    flowers()
    {
        const { rand, R } = this, patch = valueNoise(53), lists = new Map(), put = (kind, it) => { if(!lists.has(kind)) lists.set(kind, []); lists.get(kind).push(it) }
        for(let guard = 0, n = 0; !this.solo && n < 15000 && guard < 260000; guard++)
        {
            const x = R(-195, 215), z = R(-705, -385); if(beyond(x, z) > 0 || aridity(x, z) > 0.4 || !clear(x, z, 0.4)) continue
            const a = fbm(patch, x * 0.034, z * 0.034, 2), b = fbm(patch, x * 0.034 + 40, z * 0.034, 2); if(a < 0.52 && b < 0.55 && rand() < 0.965) continue
            const kind = b > 0.6 ? 'poppy' : a > 0.62 ? 'daisy' : a > 0.5 ? (rand() < 0.75 ? 'buttercup' : 'daisy') : b > 0.54 ? (rand() < 0.6 ? 'bluebell' : 'poppy') : ['daisy', 'buttercup', 'clover', 'lavender'][Math.floor(rand() * 4)]
            put(kind, { x, z }); n++
        }
        // por toda la isla, a los lados de los caminos y a corros en los llanos
        const ways = TRAILS.flatMap(t => t.points.filter((_, i) => i % 4 === 0)), beside = (far) => { const p = ways[Math.floor(rand() * ways.length)], a = R(0, 6.283), d = far * Math.sqrt(rand()); return [p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d] }
        for(let guard = 0, n = 0; !this.solo && n < 9000 && guard < 200000; guard++) { const [x, z] = beside(40); if(rim(x, z) < 4 || shore(x, z) < 20 || aridity(x, z) > 0.3 || ashes(x, z) > 0.3 || coldness(x, z) > 0.5 || !clear(x, z, 0.4) || slope(x, z) > 0.45 || sample(x, z) > 16) continue; const a = fbm(patch, x * 0.034, z * 0.034, 2), b = fbm(patch, x * 0.034 + 40, z * 0.034, 2); if(a < 0.54 && b < 0.56 && rand() < 0.96) continue; put(golden(x, z) > 0.5 ? (b > 0.56 ? 'poppy' : rand() < 0.6 ? 'lavender' : 'daisy') : b > 0.6 ? 'poppy' : a > 0.62 ? 'daisy' : rand() < 0.55 ? 'buttercup' : 'bluebell', { x, z }); n++ }
        for(let guard = 0, n = 0; !this.solo && n < 2600 && guard < 90000; guard++) { const [x, z] = beside(13); if(rim(x, z) < -4 || aridity(x, z) > 0.3 || ashes(x, z) > 0.3 || coldness(x, z) > 0.4 || !clear(x, z, 0.3) || slope(x, z) > 0.8 || sample(x, z) > 72 || sample(x, z) < 1) continue; const q = rand(); put(q < 0.36 ? 'fern' : q < 0.6 ? 'bluebell' : q < 0.76 ? 'buttercup' : q < 0.9 ? 'daisy' : 'lavender', { x, z }); n++ }
        // plantas de borde de senda, las mismas que en los caminos del valle
        for(let guard = 0, n = 0; !this.solo && n < 14000 && guard < 200000; guard++) { const [x, z] = beside(3.4); if(shore(x, z) < 16 || aridity(x, z) > 0.45 || ashes(x, z) > 0.3 || coldness(x, z) > 0.5 || slope(x, z) > 0.7 || sample(x, z) > 60 || sample(x, z) < 0.6 || !clear(x, z, 0.05)) continue; const q = rand(); put(q < 0.32 ? 'plantain' : q < 0.55 ? 'clover' : q < 0.82 ? 'tuft' : 'dandelion', { x, z }); n++ }
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), home = attribute('instOffset', 'vec2'), push = this.wind.offsetNode(home), k = smoothstep(0, 0.6, positionLocal.y)
        m.emissiveNode = attribute('color', 'vec3').mul(0.1).mul(day.ambient); m.positionNode = positionLocal.add(vec3(push.x, 0, push.y).mul(k).mul(0.42)).add(tread.pushNode(home).mul(vec3(0.34, -0.26, 0.34)).mul(k)); m.userData.snow = 'grass'; this.flowerSkin = m
        const M = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color()
        for(const [kind, list] of lists)
        {
            const shapes = [FLOWERS[kind](), FLOWERS[kind]()]
            for(const cell of cells(list, 34))
            {
                const g = shell(shapes[Math.floor(rand() * 2)]), mesh = new THREE.InstancedMesh(g, m, cell.length), off = new Float32Array(cell.length * 2)
                cell.forEach((p, i) => { const s = R(0.75, 1.3); mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, sample(p.x, p.z) - 0.02, p.z), q.setFromAxisAngle(UP, R(0, 6.28)), new THREE.Vector3(s, s, s))); mesh.setColorAt(i, tint.setRGB(R(0.88, 1.1), R(0.88, 1.08), R(0.86, 1.1))); off.set([p.x, p.z], i * 2) })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.userData.noShelter = true; this.scene.add(mesh); cull(cell, [mesh], 52)
            }
        }
    }

    // ── Charca, oasis e ibón
    ponds()
    {
        const map = rippleNormals(), pebbles = albedo('pebbles'), silt = albedo('ground_path'), p = positionWorld.xz, depth = attribute('deep', 'float')
        const ripple = texture(map, p.mul(0.11).add(vec2(time.mul(0.012), time.mul(0.008)))).xy.sub(0.5).mul(0.3).add(texture(map, p.mul(0.37).add(vec2(time.mul(-0.02), time.mul(0.024)))).xy.sub(0.5).mul(0.16))
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
        const bed = (q) => mix(texture(pebbles, q.mul(0.4)).rgb.mul(0.8), texture(silt, q.mul(0.4)).rgb.mul(mix(color('#7f8a5c'), color('#d2b086'), aridNode(q))), 0.62)
        m.colorNode = shadeWater({ normal: normalize(vec3(ripple.x.negate(), 1, ripple.y.negate())), depth: depth.max(0.02), bed, absorb: [0.95, 0.42, 0.5], scatter: [0.035, 0.085, 0.07], foam: smoothstep(0.07, 0.0, depth).mul(0.12), sunDirection: day.sun, environment: this.environment, banks: float(0.45) })
        m.opacityNode = smoothstep(0.0, 0.09, depth)
        this.aguaSkin = m
        for(const q of PONDS)
        {
            const n = Math.min(70, Math.round(20 + q.r)), R = q.r * 1.32, pos = [], deep = [], ix = []
            for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) { const x = q.x + (i / n * 2 - 1) * R, z = q.z + (j / n * 2 - 1) * R; pos.push(x, q.level, z); deep.push(pondGap(q, x, z) < 1.1 ? q.level - sample(x, z) : Math.min(-0.05, q.level - sample(x, z))) }
            for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if(Math.max(deep[a], deep[b], deep[c], deep[d]) < -0.02) continue; ix.push(a, c, b, b, c, d) }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); g.setIndex(ix); g.computeVertexNormals(); g.userData.whole = true
            const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; this.scene.add(mesh); cull([{ x: q.x, z: q.z }], [mesh], 320 + q.r * 4)
        }
        this.reeds()
    }

    // juncos y espadañas por la orilla
    reeds()
    {
        const { R } = this, C = h => new THREE.Color(h), make = (cat) =>
        {
            const g = new Geo(); for(let i = 0; i < 13; i++) { const a = R(0, 6.28), r = R(0, 0.17); g.blade(new THREE.Vector3(Math.cos(a) * r, -0.12, Math.sin(a) * r), a, R(0.12, 0.42), 0.02, R(0.9, 1.75), R(0.02, 0.22), C('#2f4a1c'), C('#8fa04a'), 6) }
            if(cat) for(let i = 0; i < 3; i++) { const a = i * 2.1, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, H = R(1.25, 1.7); g.stem(new THREE.Vector3(x, 0, z), new THREE.Vector3(x * 1.6, H, z * 1.6), 0.008, C('#4a5a26'), C('#a08c4a'), 0.03); g.stem(new THREE.Vector3(x * 1.6, H - 0.02, z * 1.6), new THREE.Vector3(x * 1.65, H + 0.17, z * 1.65), 0.021, C('#3e2414'), C('#5a3418')) }
            return g.build()
        }
        const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), home = attribute('instOffset', 'vec2'), push = this.wind.offsetNode(home), k = smoothstep(0, 1.6, positionLocal.y)
        m.emissiveNode = attribute('color', 'vec3').mul(0.08).mul(day.ambient); m.positionNode = positionLocal.add(vec3(push.x, 0, push.y).mul(k).mul(0.75)).add(tread.pushNode(home).mul(vec3(0.4, -0.3, 0.4)).mul(k)); m.userData.snow = 'grass'; this.reedShapes = [make(false), make(true)]; this.reedSkin = m
        const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
        PONDS.forEach((q, w) =>
        {
            for(const cat of [false, true])
            {
                const list = []; for(let guard = 0; list.length < [120, 80, 26, 240, 70, 0, 60, 90][w] / (cat ? 2 : 1) && guard < 9000; guard++) { const a = R(0, 6.28), r = q.r * R(0.72, 1.12), x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r, d = q.level - sample(x, z); if(d < -0.1 || d > 0.42 || Math.sin(a * 3 + w * 2) < -0.15) continue; list.push({ x, z }) }
                if(!list.length) continue
                const g = make(cat), mesh = new THREE.InstancedMesh(g, m, list.length), off = new Float32Array(list.length * 2); list.forEach((p, i) => { const s = R(0.7, 1.2); mesh.setMatrixAt(i, M.compose(new THREE.Vector3(p.x, sample(p.x, p.z), p.z), Q.setFromAxisAngle(UP, R(0, 6.28)), new THREE.Vector3(s, s, s))); off.set([p.x, p.z], i * 2) })
                g.setAttribute('instOffset', new THREE.InstancedBufferAttribute(off, 2)); mesh.computeBoundingSphere(); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.noShelter = true; this.scene.add(mesh); cull(list, [mesh], 90)
            }
        })
    }
}
