import * as THREE from 'three/webgpu'
import { wildGround } from './wild.js'
import { riverGround } from './river.js'
import { Fn, positionWorld, positionView, texture, vec2, vec3, float, color, mix, smoothstep, sin, cos, time, cameraPosition, normalize, dot, max, pow, reflect, uniform, attribute, positionLocal } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { coastZ, SAND, JETTY } from './coast.js'
import { GRID, shore as distance, river } from './wild.js'
import { aridNode, marshNode } from './wildnodes.js'
import { LIGHTHOUSE } from './Lighthouse.js'
import { LAKE_JETTY } from '../config.js'
import { cull } from './Chunks.js'
import { shadeWater, rippleNormals, foamLace } from './water.js'
import { albedo } from './materials.js'
import { batch } from './batch.js'

// La lámina del mar: un árbol de cuadros, de 4 m en la orilla (2 en la playa del sur) y cada vez más grandes mar adentro.
// Vale para cualquier costa: islas, canales y ríos. Cada cuadro se abre en abanico para casar con vecinos más finos.
function seaSheets()
{
    const grande = GRID.w > 4000, S0 = grande ? 65536 : 16384, X = grande ? GRID.x0 - 22528 : -3908 - 4096, Z = grande ? GRID.z0 - 22528 : GRID.z0 - 6144, leaves = new Map(), key = (l, i, j) => l * 2 ** 28 + i * 2 ** 14 + j
    const out = (x, z) => { const a = Math.max(0, GRID.x0 - x, x - GRID.x0 - (GRID.w - 1) * GRID.cell), b = Math.max(0, GRID.z0 - z, z - GRID.z0 - (GRID.h - 1) * GRID.cell); return Math.hypot(a, b) }
    // metros tierra adentro (positivo) o mar adentro (negativo)
    const inland = (x, z) => { const far = out(x, z); if(z > 60 && x > -330 && x < 640 && far === 0) { const d = coastZ(x) - z; if(Math.abs(d) < 40) return d } return distance(x, z) - far }
    const range = (x, z, s) => { let lo = 1e9, hi = -1e9; const n = Math.min(16, Math.max(2, Math.ceil(s / 24))); for(let a = 0; a <= n; a++) for(let b = 0; b <= n; b++) { const v = inland(x + s * a / n, z + s * b / n); if(v < lo) lo = v; if(v > hi) hi = v } return [lo, hi] }
    const visit = (l, i, j) =>
    {
        const s = S0 / 2 ** l, x = X + i * s, z = Z + j * s, [lo, hi] = range(x, z, s); if(s <= 256 && lo > s * 0.3 + 2) return
        const beach = z > 100 && z < 230 && x > -160 && x < 560, d = -hi, want = d < 26 ? (beach ? 2 : grande ? 8 : 4) : d < 60 ? 8 : d < 118 ? 16 : Math.max(32, d * 0.3)
        if(s > want && s > (beach ? 2 : 4)) { for(let a = 0; a < 2; a++) for(let b = 0; b < 2; b++) visit(l + 1, i * 2 + a, j * 2 + b); return }
        if(lo < 1.8) leaves.set(key(l, i, j), [l, i, j])
    }
    visit(0, 0, 0)
    // nadie toca a otro más de un nivel más fino
    const covers = (l, i, j) => { for(let q = l; q >= 0; q--, i >>= 1, j >>= 1) if(leaves.has(key(q, i, j))) return q; return -1 }
    for(let queue = [...leaves.values()]; queue.length;) { const [l, i, j] = queue.pop(); if(!leaves.has(key(l, i, j))) continue; for(const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const p = i + a, q = j + b; if(p < 0 || q < 0 || p >= 2 ** l || q >= 2 ** l) continue; const c = covers(l, p, q); if(c >= 0 && c < l - 1) { const I = p >> (l - c), J = q >> (l - c); leaves.delete(key(c, I, J)); for(let u = 0; u < 2; u++) for(let v = 0; v < 2; v++) { const n = [c + 1, I * 2 + u, J * 2 + v]; leaves.set(key(...n), n); queue.push(n) } queue.push([l, i, j]) } } }
    const blocks = new Map()
    for(const [l, i, j] of leaves.values())
    {
        const s = S0 / 2 ** l, x = X + i * s, z = Z + j * s, name = s >= 256 ? 'lejos' : Math.floor((x - X) / 1024) + ',' + Math.floor((z - Z) / 1024); if(!blocks.has(name)) blocks.set(name, { p: [], d: [], c: [], q: [] }); const B = blocks.get(name), put = (a, b) => { const d = -inland(a, b); B.p.push(a, 0.035 + Math.min(0.03, Math.max(0, d) * 0.003), b); B.d.push(d); B.c.push(s < 64 ? river(a, b) : 0); return B.d.length - 1 }
        const fine = (a, b, u, v) => leaves.has(key(l + 1, a, b)) || leaves.has(key(l + 1, u, v)), I = i * 2, J = j * 2, ring = []
        ring.push([x, z]); if(fine(I, J - 1, I + 1, J - 1)) ring.push([x + s / 2, z]); ring.push([x + s, z]); if(fine(I + 2, J, I + 2, J + 1)) ring.push([x + s, z + s / 2]); ring.push([x + s, z + s]); if(fine(I, J + 2, I + 1, J + 2)) ring.push([x + s / 2, z + s]); ring.push([x, z + s]); if(fine(I - 1, J, I - 1, J + 1)) ring.push([x, z + s / 2])
        const c = put(x + s / 2, z + s / 2), v = ring.map(q => put(...q)); v.forEach((q, n) => B.q.push(c, v[(n + 1) % v.length], q))
    }
    return [...blocks.values()].map(({ p, d, c, q }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('shore', new THREE.Float32BufferAttribute(d, 1)); g.setAttribute('calm', new THREE.Float32BufferAttribute(c, 1)); g.setIndex(q); g.computeBoundingSphere(); return g })
}

// El mar y la playa: agua con olas y espuma, muelle, barcas, rocas, faro y gaviotas.
export class Sea
{
    constructor({ scene, noises, colliders, sunDirection, assets })
    {
        this.sunDirection = day.sun
        this.environment = assets.environment
        this.water(scene, noises)
        this.boats(scene, colliders, assets)
        this.beach(scene, colliders, assets)
    }

    water(scene, noises)
    {
        const sheets = seaSheets()

        const ripples = rippleNormals()
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false })
        const d = attribute('shore', 'float'), p = positionWorld.xz, flow = attribute('calm', 'float'), open = flow.oneMinus() // en los ríos no hay olas ni rompientes

        // olas de Gerstner que entran hacia la playa: [dirección x, z, longitud, altura]
        const waves = [[0.1, -1, 11, 0.13], [-0.38, -0.92, 6.3, 0.07], [0.52, -0.85, 3.9, 0.035]]
        const amplitude = smoothstep(0.5, 14, attribute('shore', 'float')).mul(smoothstep(110, 40, attribute('shore', 'float'))).mul(open)
        const phase = (w) => { const k = Math.PI * 2 / w[2], len = Math.hypot(w[0], w[1]); return { k, x: w[0] / len, z: w[1] / len, speed: Math.sqrt(9.8 * k) } }
        let displaced = positionLocal
        for(const w of waves)
        {
            const q = phase(w)
            const a = positionLocal.x.mul(q.x).add(positionLocal.z.mul(q.z)).mul(q.k).sub(time.mul(q.speed))
            const h = amplitude.mul(w[3])
            displaced = displaced.add(vec3(cos(a).mul(h).mul(q.x), sin(a).mul(h).add(h.mul(0.55)), cos(a).mul(h).mul(q.z)))
        }
        material.positionNode = displaced

        material.colorNode = Fn(() =>
        {
            // pendiente: las olas grandes más dos capas de rizos
            let sx = float(0), sz = float(0), crest = float(0)
            const amp = smoothstep(0.5, 14, d).mul(open)
            for(const w of waves)
            {
                const q = phase(w)
                const a = p.x.mul(q.x).add(p.y.mul(q.z)).mul(q.k).sub(time.mul(q.speed))
                const slope = cos(a).mul(q.k * w[3]).mul(amp)
                sx = sx.add(slope.mul(q.x)); sz = sz.add(slope.mul(q.z))
                crest = crest.add(sin(a).mul(w[3]).mul(amp))
            }
            const r1 = texture(ripples, p.mul(0.11).add(vec2(time.mul(0.013), time.mul(-0.031)))).xy.sub(0.5)
            const r2 = texture(ripples, p.mul(0.37).add(vec2(time.mul(-0.047), time.mul(-0.029)))).xy.sub(0.5)
            const r3 = texture(ripples, p.mul(0.023).add(vec2(time.mul(0.006), time.mul(-0.009)))).xy.sub(0.5)
            const detail = r1.mul(0.55).add(r2.mul(0.35)).add(r3.mul(0.6)).mul(flow.mul(0.62).oneMinus())
            const distance = positionView.length()
            const calm = smoothstep(350, 30, distance).mul(0.8).add(smoothstep(1400, 300, distance).mul(0.2))
            // de lejos y desde lo alto las olas no caben en un píxel: se aplanan para que no hagan aguas
            const swell = smoothstep(430, 110, distance).toVar(); crest = crest.mul(swell)
            const normal = normalize(vec3(sx.negate().mul(swell).add(detail.x.mul(calm)), 1, sz.negate().mul(swell).add(detail.y.mul(calm))))

            // espuma: burbujas a dos escalas, rompientes que avanzan y la lámina de la orilla
            const n1 = texture(noises.perlin, p.mul(0.045).add(vec2(time.mul(0.012), time.mul(-0.02)))).r
            const n2 = texture(noises.perlin, p.mul(0.13).add(vec2(time.mul(-0.03), time.mul(-0.017)))).r
            // hilos de burbujas a dos tamaños, arrastrados por la ola: nada de redecilla
            const drift = detail.mul(0.5).add(vec2(n1, n2).sub(0.5).mul(0.5)), big = texture(foamLace(), p.mul(0.115).add(drift).add(vec2(time.mul(0.01), time.mul(-0.016)))), fine = texture(foamLace(), p.mul(0.37).add(drift.mul(1.7)).add(vec2(time.mul(-0.014), time.mul(-0.02))))
            const lace = big.r.mul(0.62).add(fine.g.mul(0.34)).add(big.b.mul(0.16))
            const swash = sin(time.mul(0.8).add(p.x.mul(0.09)).add(n1.mul(4))).mul(1.1)
            const edge = smoothstep(1.5, 0.1, d.add(n2.sub(0.5).mul(2.6)).add(swash))
            const breakers = smoothstep(0.82, 1.0, sin(d.mul(0.75).add(time.mul(1.45)).add(n1.mul(7)))).mul(smoothstep(15, 4, d)).mul(smoothstep(1, 3, d))
            const whitecaps = smoothstep(0.17, 0.25, crest.add(n2.sub(0.5).mul(0.16)).add(0.05)).mul(smoothstep(0.5, 0.66, n1.mul(0.7).add(n2.mul(0.3)))).mul(smoothstep(8, 20, d))
            const foam = edge.add(breakers).add(whitecaps.mul(0.5)).mul(smoothstep(0.3, 0.8, lace)).add(edge.mul(0.35)).clamp(0, 1).mul(flow.mul(0.94).oneMinus())

            // la playa baja suave y luego cae: el fondo de arena se ve con sus cáusticas hasta un par de metros
            const depth = smoothstep(0, 9, d).mul(d.max(0)).mul(0.11).add(smoothstep(12, 60, d).mul(9)).add(crest.mul(0.8)).max(0.01).mul(flow.mul(1.6).add(1))
            const sand = albedo('sand')
            const bed = (q) => texture(sand, q.mul(0.24)).rgb.mul(sin(q.y.mul(5.2).add(sin(q.x.mul(0.7)).mul(1.4))).mul(0.06).add(0.86))
            const silt = mix(mix(color('#2c4a34'), color('#3a3f22'), marshNode(p)), color('#8a5a38'), aridNode(p)) // agua turbia: verde, parda en la ciénaga y rojiza en el cañón
            const scatter = mix(mix(color('#1b8f94'), color('#0a3a58'), smoothstep(4, 70, d)).add(color('#2fbfa0').mul(crest.mul(2.2).clamp(0, 0.5)).mul(smoothstep(70, 4, d))), silt, flow.mul(0.9))
            return shadeWater({ normal, depth, bed, absorb: [0.62, 0.17, 0.12], scatter, foam, sunDirection: this.sunDirection, environment: this.environment, causticScale: 0.13 })
        })()
        // transparente en la orilla: se ve la arena del fondo
        const foamEdge = smoothstep(1.2, -0.2, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(1.1)))
        material.opacityNode = smoothstep(-0.6, 1.6, d).mul(0.75).add(0.22).max(foamEdge.mul(0.85)).mul(smoothstep(-1.6, -0.6, d.add(sin(time.mul(0.8).add(positionWorld.x.mul(0.09))).mul(0.6))))
        this.sheets = []; for(const g of sheets) { const mesh = new THREE.Mesh(g, material); scene.add(mesh); this.sheets.push(mesh) } // cada paño, solo si se ve
    }

    // muelle y barcas de madera (modelados en Blender: blender/build_props.py)
    boats(scene, colliders, assets)
    {
        const place = (name, x, y, z, yaw = 0, roll = 0) =>
        {
            const holder = new THREE.Group()
            holder.position.set(x, y, z); holder.rotation.set(0, yaw, roll, 'YXZ')
            const model = assets.props.getObjectByName(name).clone(true)
            holder.add(model); scene.add(holder)
            return holder
        }
        const z0 = coastZ(JETTY.x) - 4
        place('jetty', JETTY.x, 0, z0)
        for(let i = 0; i < 8; i++)
            for(const s of [-1, 1]) colliders.circles.push({ x: JETTY.x + s * (JETTY.hw + 0.09), z: z0 + 1.2 + i * 2.9, r: 0.14 })

        const beached = (name, x, back, yaw, roll) =>
        {
            const z = coastZ(x) - back
            place(name, x, 0.0, z, yaw, roll)
            for(const d of [-1.3, 0, 1.3]) colliders.circles.push({ x: x + Math.sin(yaw) * d, z: z + Math.cos(yaw) * d, r: 0.8, top: 0.72 })
        }
        beached('boat_blue', -11, 4.6, 0.6, 0.17)
        beached('boat_red', -33, 6, -0.9, -0.15)
        // el embarcadero del lago y sus barcas, que cabecean
        const jx = LAKE_JETTY.x, jz = LAKE_JETTY.z
        const pier = [place('jetty', jx, 0, jz, Math.PI / 2)]
        this.moored = [['boat_red', jx + 9, jz + 2.4, 1.5], ['boat_blue', jx + 15.5, jz - 2.5, 1.66], ['boat_green', jx + 40, jz - 34, 0.7]].map(([name, x, z, yaw], i) => { const b = place(name, x, -0.62, z, yaw); pier.push(b); colliders.circles.push({ x, z, r: 1 }); return { b, i } })
        cull([{ x: jx, z: jz }, { x: jx + 20, z: jz - 15 }], pier, 210)
        this.floating = place('boat_green', JETTY.x + 3.0, -0.16, coastZ(JETTY.x) + 9, 0.08)
        colliders.circles.push({ x: JETTY.x + 3.0, z: coastZ(JETTY.x) + 9, r: 1.0 })
    }

    beach(scene, colliders, assets)
    {
        const rand = mulberry32(431)
        const R = (a, b) => a + rand() * (b - a)
        const paint = (c, o = {}) => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.8, ...o })
        const add = (geometry, material, x, y, z, parent = scene) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

        // la arena, o el fondo donde desemboca el río y donde la playa se mete en el agua
        const bottom = (x, z) => wildGround(x, z) ?? riverGround(x, z)
        const stones = new THREE.Group(); scene.add(stones)
        // rocas en los extremos de la playa, y conchas y piedrecitas por la arena
        for(let i = 0; i < 130; i++)
        {
            const x = i % 3 === 2 ? R(478, 545) : (i % 2 ? 1 : -1) * R(72, 125), z = coastZ(x) + R(-9, 5), s = R(0.3, 1.9)
            const off = Math.hypot(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z); if(off < 7.2 + s * 1.6 || (off < 15 && Math.abs(Math.atan2(x - LIGHTHOUSE.x, z - LIGHTHOUSE.z) - LIGHTHOUSE.rot) < 0.75)) continue // el faro y su entrada, despejados
            const source = assets.rocks[i % assets.rocks.length]
            const rock = add(source.geometry, source.material, x, bottom(x, z) - s * 0.05, z, stones)
            rock.scale.set(s * 1.25, s * R(0.9, 1.7), s * R(0.9, 1.5)); rock.rotation.y = R(0, 6)
            if(s > 0.7) colliders.circles.push({ x, z, r: s * 0.95, ghost: true })
            rock.updateMatrixWorld(true); if(s > 0.4) colliders.addRock(source.geometry, rock.matrixWorld)
        }
        batch(stones, { cell: 45, distance: 200 })
        const shells = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), paint('#ffffff'), 3000)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color()
        const tones = ['#efe2cc', '#c9a98a', '#9b8c7a', '#e9c3b0', '#f7f1e4']
        for(let i = 0; i < 3000; i++)
        {
            const x = i < 1500 ? R(-80, 80) : R(130, 470), z = coastZ(x) - Math.pow(rand(), 1.6) * (SAND - 3), s = R(0.02, 0.06)
            m.compose(new THREE.Vector3(x, bottom(x, z) + s * 0.2, z), q.setFromEuler(e.set(0, R(0, 6), 0)), new THREE.Vector3(s, s * 0.35, s * R(0.6, 1.4)))
            shells.setMatrixAt(i, m); shells.setColorAt(i, col.set(tones[i % 5]))
        }
        shells.computeBoundingSphere(); shells.receiveShadow = true
        scene.add(shells)
    }

    update(elapsed)
    {
        for(const { b, i } of this.moored) { b.position.y = -0.6 + Math.sin(elapsed * 1.1 + i * 2) * 0.03; b.rotation.z = Math.sin(elapsed * 0.9 + i * 3) * 0.03 }
        this.floating.position.y = -0.14 + Math.sin(elapsed * 1.4) * 0.07
        this.floating.rotation.z = Math.sin(elapsed * 1.1) * 0.05
    }
}
