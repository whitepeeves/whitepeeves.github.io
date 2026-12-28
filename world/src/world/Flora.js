import * as THREE from 'three/webgpu'
import { tread } from '../engine/Tread.js'
import { attribute, positionLocal, smoothstep, vec3, normalViewGeometry, normalWorld, texture, uv, color, mix, sin } from 'three/tsl'
import { day } from './daylight.js'
import { cells, cull } from './Chunks.js'
import { shell } from './lod.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { HAMLETS } from '../config.js'
import { mulberry32, distanceToShapes } from './shapes.js'

// Flores y detalles del suelo (guijarros, hojas caídas, tréboles, matas). Geometría con color por vértice,
// instanciada, y movida por el mismo viento que el césped.
const V = THREE.Vector3
const rand = mulberry32(2024)
const R = (a, b) => a + rand() * (b - a)

class Geo
{
    constructor() { this.p = []; this.n = []; this.c = []; this.i = [] }
    // superficie paramétrica: fn(u, v) -> [punto, color]
    patch(nu, nv, fn)
    {
        const base = this.p.length / 3
        const grid = []
        for(let j = 0; j <= nv; j++) for(let i = 0; i <= nu; i++) grid.push(fn(i / nu, j / nv))
        const at = (i, j) => grid[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))][0]
        for(let j = 0; j <= nv; j++) for(let i = 0; i <= nu; i++)
        {
            const [p, c] = grid[j * (nu + 1) + i]
            const n = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1)))
            if(n.lengthSq() < 1e-14) n.set(0, 1, 0)
            n.normalize()
            if(n.y < 0) n.negate()
            this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b)
        }
        for(let j = 0; j < nv; j++) for(let i = 0; i < nu; i++)
        {
            const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1
            this.i.push(a, b, d, a, d, c)
        }
    }
    // pétalo u hoja: parte de `from`, dirección angular, se curva
    blade(from, angle, length, width, rise, droop, c0, c1, segments = 5)
    {
        const dir = new V(Math.cos(angle), 0, Math.sin(angle)), side = new V(-dir.z, 0, dir.x)
        this.patch(2, segments, (u, v) =>
        {
            const w = Math.sin(Math.PI * (0.12 + v * 0.86)) ** 0.8 * width
            const p = from.clone()
                .addScaledVector(dir, v * length)
                .addScaledVector(side, (u - 0.5) * w)
            p.y += v * rise - v * v * droop - (u === 0.5 ? width * 0.12 : 0)
            return [p, c0.clone().lerp(c1, v)]
        })
    }
    stem(a, b, r, c0, c1, bend = 0)
    {
        this.patch(5, 6, (u, v) =>
        {
            const p = a.clone().lerp(b, v)
            p.x += Math.sin(v * Math.PI) * bend
            p.x += Math.cos(u * Math.PI * 2) * r * (1 - v * 0.4)
            p.z += Math.sin(u * Math.PI * 2) * r * (1 - v * 0.4)
            return [p, c0.clone().lerp(c1, v)]
        })
    }
    dome(center, rx, ry, c0, c1, bumps = 0)
    {
        this.patch(9, 4, (u, v) =>
        {
            const a = u * Math.PI * 2, e = v * Math.PI / 2
            const k = 1 + (bumps ? (((u * 9 + v * 4) % 2) - 0.5) * bumps : 0)
            return [new V(center.x + Math.cos(a) * Math.cos(e) * rx * k, center.y + Math.sin(e) * ry * k, center.z + Math.sin(a) * Math.cos(e) * rx * k), c0.clone().lerp(c1, v)]
        })
    }
    build()
    {
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
        g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
        g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
        g.setIndex(this.i)
        return g
    }
}

const C = h => new THREE.Color(h)
const green = C('#2f5a1c'), lime = C('#6f9e34')

function foliage(g, count, length, width)
{
    for(let i = 0; i < count; i++)
        g.blade(new V(0, R(0.01, 0.09), 0), i / count * 6.28 + R(-0.4, 0.4), length * R(0.7, 1.2), width, R(0.08, 0.2), R(0.04, 0.12), green, lime)
}

function daisy()
{
    const g = new Geo(); foliage(g, 6, 0.16, 0.05)
    for(const [x, z, h] of [[0, 0, 0.52], [0.11, 0.05, 0.4], [-0.07, 0.09, 0.33]])
    {
        const top = new V(x, h, z)
        g.stem(new V(x * 0.3, 0, z * 0.3), top, 0.006, green, lime, R(-0.03, 0.03))
        for(let i = 0; i < 19; i++) g.blade(top, i / 19 * 6.28, R(0.07, 0.085), 0.022, R(0.008, 0.022), 0.012, C('#e9e2cf'), C('#ffffff'), 4)
        g.dome(top.clone().setY(h - 0.004), 0.023, 0.02, C('#d98a0e'), C('#ffd633'), 0.18)
    }
    return g.build()
}
function poppy()
{
    const g = new Geo(); foliage(g, 7, 0.19, 0.035)
    for(const [x, z, h] of [[0, 0, 0.56], [-0.1, -0.06, 0.41]])
    {
        const top = new V(x, h, z)
        g.stem(new V(x * 0.3, 0, z * 0.3), top, 0.0055, green, lime, R(-0.05, 0.05))
        for(let i = 0; i < 5; i++) g.blade(top, i / 5 * 6.28, 0.085, 0.13, R(0.065, 0.08), 0.022, C('#5c0d0a'), C('#e8321c'), 6)
        g.dome(top.clone().setY(h + 0.004), 0.018, 0.024, C('#1b1418'), C('#4a3d2a'), 0.3)
        for(let i = 0; i < 12; i++) g.blade(top, i / 12 * 6.28, 0.032, 0.006, 0.03, 0, C('#141014'), C('#3a3038'), 2)
    }
    return g.build()
}
function buttercup()
{
    const g = new Geo(); foliage(g, 6, 0.13, 0.06)
    for(let k = 0; k < 6; k++)
    {
        const a = R(0, 6.28), r = R(0.02, 0.14), h = R(0.2, 0.42)
        const top = new V(Math.cos(a) * r, h, Math.sin(a) * r)
        g.stem(new V(top.x * 0.2, 0, top.z * 0.2), top, 0.004, green, lime, R(-0.03, 0.03))
        for(let i = 0; i < 5; i++) g.blade(top, i / 5 * 6.28 + k, 0.038, 0.045, 0.022, 0.004, C('#e59a00'), C('#ffe12b'), 3)
        g.dome(top, 0.01, 0.011, C('#8f9a12'), C('#e8d21c'))
    }
    return g.build()
}
function lavender()
{
    const g = new Geo()
    for(let i = 0; i < 9; i++) g.blade(new V(0, 0.01, 0), R(0, 6.28), R(0.1, 0.18), 0.018, R(0.12, 0.24), 0.05, C('#4a6b45'), C('#93ab86'))
    for(let k = 0; k < 7; k++)
    {
        const a = R(0, 6.28), r = R(0.02, 0.15), h = R(0.4, 0.66)
        const top = new V(Math.cos(a) * r, h, Math.sin(a) * r)
        g.stem(new V(top.x * 0.15, 0, top.z * 0.15), top, 0.004, C('#4f7240'), C('#7c9a68'), R(-0.03, 0.03))
        for(let j = 0; j < 9; j++)
        {
            const y = h - j * 0.021
            for(let i = 0; i < 3; i++) g.blade(new V(top.x, y, top.z), i * 2.09 + j, 0.012 + j * 0.0016, 0.014, 0.018, 0.002, C('#5b3f9e'), C(j < 3 ? '#c4a3f2' : '#8a66cf'), 2)
        }
    }
    return g.build()
}
function bluebell()
{
    const g = new Geo(); foliage(g, 6, 0.24, 0.03)
    for(let k = 0; k < 3; k++)
    {
        const a = k * 2.1 + R(0, 1), top = new V(Math.cos(a) * 0.09, R(0.36, 0.5), Math.sin(a) * 0.09)
        g.stem(new V(0, 0, 0), top, 0.005, green, lime, R(-0.04, 0.04))
        for(let j = 0; j < 4; j++)
        {
            const c = top.clone().add(new V(Math.cos(a + j * 0.4) * (0.03 + j * 0.006), -j * 0.052, Math.sin(a + j * 0.4) * (0.03 + j * 0.006)))
            for(let i = 0; i < 6; i++) g.blade(c, i / 6 * 6.28, 0.028, 0.026, -0.038, -0.012, C('#27379c'), C('#7d9cf5'), 4)
        }
    }
    return g.build()
}
function clover()
{
    const g = new Geo()
    for(let k = 0; k < 14; k++)
    {
        const a = R(0, 6.28), r = R(0, 0.22), top = new V(Math.cos(a) * r, R(0.04, 0.13), Math.sin(a) * r)
        g.stem(new V(top.x * 0.6, 0, top.z * 0.6), top, 0.0025, green, lime)
        for(let i = 0; i < 3; i++) g.blade(top, i * 2.09 + k, R(0.028, 0.045), 0.05, 0.008, 0.006, C('#28491b'), C('#5a8236'), 3)
    }
    return g.build()
}
// llantén: roseta de hojas anchas pegada al suelo, con sus espigas pardas
function plantain()
{
    const g = new Geo()
    for(let i = 0; i < 9; i++) g.blade(new V(0, 0.006, 0), i / 9 * 6.28 + R(-0.25, 0.25), R(0.09, 0.16), R(0.045, 0.065), R(0.05, 0.09), R(0.05, 0.09), C('#33521f'), C('#6f8a3c'), 5)
    for(let k = 0; k < 3; k++)
    {
        const a = R(0, 6.28), top = new V(Math.cos(a) * 0.05, R(0.14, 0.24), Math.sin(a) * 0.05)
        g.stem(new V(0, 0, 0), top, 0.0028, C('#5f7434'), C('#8a8248'), R(-0.02, 0.02)); g.stem(top, top.clone().add(new V(top.x * 0.3, 0.06, top.z * 0.3)), 0.007, C('#6b5a36'), C('#4e4128'))
    }
    return g.build()
}
// diente de león: hojas dentadas en roseta, flores amarillas y algún vilano
function dandelion()
{
    const g = new Geo()
    for(let i = 0; i < 11; i++)
    {
        const a = i / 11 * 6.28 + R(-0.2, 0.2), len = R(0.1, 0.17); g.blade(new V(0, 0.005, 0), a, len, 0.02, 0.05, 0.05, C('#3a5a22'), C('#7a9440'), 5)
        for(let j = 1; j < 5; j++) { const t = j / 5, at = new V(Math.cos(a) * len * t, 0.005 + t * 0.05 - t * t * 0.05, Math.sin(a) * len * t); for(const e of [-1, 1]) g.blade(at, a + e * 1.9, 0.02 + t * 0.012, 0.014, 0.002, 0.003, C('#3f6025'), C('#718c3a'), 2) }
    }
    for(let k = 0; k < 3; k++)
    {
        const a = R(0, 6.28), h = R(0.08, 0.2), top = new V(Math.cos(a) * 0.05, h, Math.sin(a) * 0.05); g.stem(new V(0, 0, 0), top, 0.003, C('#7d8a4a'), C('#a08f5e'), R(-0.02, 0.02))
        if(k < 2) for(let r = 0; r < 3; r++) for(let i = 0; i < 12; i++) g.blade(top, i / 12 * 6.28 + r * 0.3, 0.024 - r * 0.006, 0.006, 0.004 + r * 0.006, 0, C('#d99a08'), C('#ffd92e'), 2)
        else for(let r = 0; r < 5; r++) for(let i = 0; i < 9; i++) { const e = r / 4 * 2.4 - 0.9; g.blade(top, i / 9 * 6.28 + r, 0.024 * Math.cos(e * 0.65), 0.003, 0.024 * Math.sin(e), 0, C('#b9b4a4'), C('#fbfaf4'), 2) }
    }
    return g.build()
}
function tuft()
{
    const g = new Geo()
    for(let i = 0; i < 16; i++)
        g.blade(new V(R(-0.05, 0.05), 0, R(-0.05, 0.05)), R(0, 6.28), R(0.08, 0.24), R(0.012, 0.02), R(0.16, 0.36), R(0.05, 0.16), C('#3a601c'), C(rand() < 0.3 ? '#c4b366' : '#98ba44'))
    return g.build()
}
function fallenLeaf()
{
    const g = new Geo()
    g.patch(4, 6, (u, v) =>
    {
        const w = Math.sin(Math.PI * v) ** 0.8 * 0.085 * (1 - v * 0.3)
        const y = 0.012 + (u - 0.5) ** 2 * 0.07 + Math.sin(v * 4) * 0.006
        return [new V((u - 0.5) * w, y, (v - 0.5) * 0.14), C(u === 0.5 ? '#d8b878' : '#ffffff').multiplyScalar(0.8 + v * 0.3)]
    })
    return g.build()
}
function pebble()
{
    const source = new THREE.IcosahedronGeometry(1, 1)
    const p = source.attributes.position, colors = []
    for(let i = 0; i < p.count; i++)
    {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
        const k = 1 + Math.sin(x * 3.1 + y * 2.3) * 0.18 + Math.sin(z * 4.7 - x * 2) * 0.13
        p.setXYZ(i, x * k, y * k * 0.55, z * k * 0.8)
        const t = 0.75 + Math.sin(x * 9 + z * 7) * Math.sin(y * 8) * 0.18 + (y > 0 ? 0.18 : -0.1)
        colors.push(t, t * 0.97, t * 0.92)
    }
    source.computeVertexNormals()
    source.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    return source
}

// helecho: frondes arqueadas con hojitas a los lados
function fern()
{
    const g = new Geo()
    for(let k = 0; k < 9; k++)
    {
        const a = k / 9 * 6.28 + R(-0.25, 0.25), len = R(0.4, 0.75), rise = R(0.45, 0.85), droop = R(0.3, 0.55)
        const at = t => new V(Math.cos(a) * len * t, t * rise - t * t * droop, Math.sin(a) * len * t)
        g.blade(new V(0, 0, 0), a, len, 0.012, rise, droop, C('#3d5219'), C('#6d8a2a'), 7)
        for(let j = 2; j < 11; j++)
        {
            const t = j / 11, size = 0.13 * Math.sin(Math.PI * (0.15 + t * 0.82))
            for(const side of [-1, 1]) g.blade(at(t), a + side * 1.15, size, size * 0.3, size * 0.15, size * 0.35, C('#27481a'), C(j > 8 ? '#8db23c' : '#5b8a2b'), 2)
        }
    }
    return g.build()
}
function mushrooms(red)
{
    const g = new Geo()
    for(let k = 0; k < 4; k++)
    {
        const s = k === 0 ? 1 : R(0.35, 0.75), x = k ? R(-0.16, 0.16) : 0, z = k ? R(-0.16, 0.16) : 0, h = 0.13 * s
        g.stem(new V(x, 0, z), new V(x, h, z), 0.024 * s, C('#cdbf9f'), C('#f1e8d4'))
        const cap = new V(x, h - 0.008, z)
        g.dome(cap, 0.075 * s, 0.055 * s, C(red ? '#8f140c' : '#7a5230'), C(red ? '#e0301a' : '#b98a56'))
        if(red) for(let i = 0; i < 9; i++)
        {
            const a = R(0, 6.28), e = R(0.35, 1.35)
            const p = new V(x + Math.cos(a) * Math.cos(e) * 0.077 * s, cap.y + Math.sin(e) * 0.057 * s, z + Math.sin(a) * Math.cos(e) * 0.077 * s)
            g.dome(p, 0.009 * s, 0.006 * s, C('#efe6cf'), C('#ffffff'))
        }
    }
    return g.build()
}

export class Flora
{
    constructor({ scene, wind, shapes, quality, colliders, bark })
    {
        this.wind = wind
        this.shapes = shapes
        this.group = new THREE.Group()
        scene.add(this.group)
        this.meshes = []

        // flores en corros: cada corro es de una especie, con alguna suelta de otra
        const species = [daisy(), poppy(), buttercup(), lavender(), bluebell()]
        const beds = species.map(() => [])
        let patches = 0
        for(let guard = 0; patches < 120 && guard < 7000; guard++)
        {
            const [cx, cz] = this.point(4, 44)
            if(distanceToShapes(shapes, cx, cz) < 1.2) continue
            const kind = patches % species.length
            for(let i = 0; i < 24; i++)
            {
                const a = R(0, 6.28), r = Math.sqrt(rand()) * 2.8
                const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r
                if(distanceToShapes(shapes, x, z) < 0.3) continue
                beds[rand() < 0.9 ? kind : Math.floor(rand() * 5)].push({ x, z, s: R(0.8, 1.45) })
            }
            patches++
        }
        species.forEach((geo, i) => this.instanced(geo, beds[i], { sway: 0.55, roughness: 0.62, glow: 0.12 }))

        const where = (count, min, max, inner, outer) =>
        {
            const out = []
            for(let guard = 0; out.length < count && guard < count * 60; guard++)
            {
                const [x, z] = this.point(inner, outer)
                const d = distanceToShapes(shapes, x, z)
                if(d >= min && d <= max) out.push({ x, z })
            }
            return out
        }
        const sized = (list, a, b) => list.map(it => ({ ...it, s: R(a, b) }))
        this.instanced(clover(), sized(where(2100, -0.2, 6, 2, 40), 0.7, 1.4), { sway: 0.15, roughness: 0.8, glow: 0.08 })
        this.instanced(tuft(), sized(where(1500, -0.3, 1.1, 2, 40), 0.35, 0.8), { sway: 0.5, roughness: 0.85, glow: 0.05 })
        // plantas de borde de camino: aguantan las pisadas
        this.instanced(plantain(), sized(where(1500, -0.25, 1.3, 2, 40), 0.6, 1.25), { roughness: 0.7, glow: 0.05 })
        this.instanced(dandelion(), sized(where(1100, 0, 2.4, 2, 40), 0.7, 1.2), { sway: 0.1, roughness: 0.7, glow: 0.06 })
        this.instanced(fallenLeaf(), sized(where(2800, -3, 1.5, 1, 36), 0.7, 1.5), { roughness: 0.8, lift: 0.004,
            tints: ['#8a4d17', '#b9781f', '#6f3f18', '#9a8426', '#a8501c'] })
        this.instanced(pebble(), where(4000, -4, 0.25, 1, 36).map(it => ({ ...it, s: rand() < 0.95 ? R(0.018, 0.05) : R(0.08, 0.14) })),
            { roughness: 0.93, lift: 0.004, tints: ['#8d8478', '#a2957f', '#6f675c', '#94806a'] })

        this.instanced(fern(), sized(where(680, 0.6, 99, 6, 44), 0.65, 1.4), { sway: 0.2, roughness: 0.75, glow: 0.1 })
        this.instanced(mushrooms(true), sized(where(160, 0.5, 99, 6, 42), 0.8, 1.5), { roughness: 0.45, glow: 0.05 })
        this.instanced(mushrooms(false), sized(where(240, 0.3, 99, 5, 42), 0.7, 1.6), { roughness: 0.65, glow: 0.04 })
        this.buildDeadWood(colliders, bark, where)

        this.applyQuality(quality)
    }

    // troncos caídos y tocones, con la corteza de los árboles y musgo por arriba
    buildDeadWood(colliders, bark, where)
    {
        const moss = smoothstep(0.25, 0.85, normalWorld.y)
        const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 })
        material.map = bark.map
        material.normalMap = bark.normalMap
        material.colorNode = mix(texture(bark.map, uv()).rgb, color('#46611c'), moss.mul(0.7))
        const wood = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 })
        const ring = sin(uv().sub(0.5).length().mul(95)).mul(0.5).add(0.5)
        wood.colorNode = mix(color('#8a6238'), color('#c29a66'), ring)

        const add = (geometry, x, y, z, ry, rz = 0) =>
        {
            const mesh = new THREE.Object3D(); mesh.userData.geometry = geometry
            mesh.position.set(x, y, z)
            mesh.rotation.set(0, ry, rz, 'YXZ')
            pieces.push(mesh)
            return mesh
        }
        // corteza por un lado y cortes por otro, juntos por zonas: sueltos eran trescientos dibujos
        const pieces = [], join = () =>
        {
            for(const zone of cells(pieces.map(o => ({ x: o.position.x, z: o.position.z, o })), 34))
            {
                const parts = [[], []]
                for(const { o } of zone)
                {
                    o.updateMatrix(); const g = o.userData.geometry, ix = Array.from(g.index.array), cut = g.groups[0].count
                    for(const [k, list] of [[0, ix.slice(0, cut)], [1, ix.slice(cut)]]) { const q = shell(g); q.clearGroups(); q.setIndex(list); parts[k].push(q.toNonIndexed().applyMatrix4(o.matrix)) }
                }
                const meshes = parts.map((list, k) => { const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(list), 1e-4), k ? wood : material); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh); return mesh })
                cull(zone, meshes, 75)
            }
        }
        const trunk = (r0, r1, len) =>
        {
            const g = new THREE.CylinderGeometry(r0, r1, len, 18, 8)
            const p = g.attributes.position, t = g.attributes.uv
            for(let i = 0; i < p.count; i++)
            {
                const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 5 + p.getY(i) * 3) * 0.06 + Math.sin(a * 11) * 0.03
                p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k)
            }
            // la corteza se repite a lo largo (las tapas conservan su UV para los anillos)
            for(let i = 0; i < 19 * 9; i++) t.setXY(i, t.getX(i) * 2, t.getY(i) * len * 0.6)
            g.computeVertexNormals()
            return g
        }
        for(const it of where(14, 2.2, 99, 9, 40))
        {
            const len = R(2.4, 4), r = R(0.22, 0.34), yaw = R(0, 3.14)
            add(trunk(r * 0.85, r, len), it.x, r * 0.8, it.z, yaw, Math.PI / 2)
            const dx = Math.cos(yaw), dz = -Math.sin(yaw)
            // muñones de ramas rotas
            for(let k = 0; k < 4; k++)
            {
                const t = R(-0.4, 0.4) * len, tilt = R(-1, 1), stubLen = R(0.2, 0.55), out = r * 0.8 + stubLen * 0.35
                const stub = add(trunk(r * 0.14, r * 0.3, stubLen), it.x + dx * t + dz * Math.sin(tilt) * out, r * 0.8 + Math.cos(tilt) * out, it.z + dz * t - dx * Math.sin(tilt) * out, yaw, 0)
                stub.quaternion.setFromUnitVectors(new V(0, 1, 0), new V(dz * Math.sin(tilt), Math.cos(tilt), -dx * Math.sin(tilt)).normalize())
            }
            for(let t = -len / 2 + r; t <= len / 2 - r + 0.01; t += r * 1.2) colliders.circles.push({ x: it.x + dx * t, z: it.z + dz * t, r, top: r * 1.75 })
        }
        for(const it of where(24, 1.4, 99, 8, 42))
        {
            const r = R(0.22, 0.4), h = R(0.3, 0.6)
            add(trunk(r, r * 1.35, h), it.x, h / 2, it.z, R(0, 6.28))
            colliders.circles.push({ x: it.x, z: it.z, r: r * 1.1, top: h })
        }
        join()
    }

    point(inner, outer)
    {
        // la mitad en el pueblo y el resto repartido por las aldeas
        const k = Math.floor(rand() * 9)
        const center = k < 2 ? { x: 0, z: 0 } : HAMLETS[k - 2]
        const reach = k < 2 ? outer : outer * 0.8
        const a = R(0, 6.28), r = Math.sqrt(R(inner * inner, reach * reach))
        return [center.x + Math.cos(a) * r, center.z + Math.sin(a) * r]
    }

    instanced(geometry, items, options)
    {
        const isla = globalThis.__ISLA; for(const list of cells(items, isla ? 32 : 46)) cull(list, [this.sector(geometry.clone(), list, options)], isla ? 38 : 50)
    }

    sector(geometry, items, { sway = 0, roughness, glow = 0, lift = 0, tints = null })
    {
        const known = [sway, roughness, glow].join(), old = (this.paints ??= {})[known], material = this.paints[known] ??= new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness, metalness: 0, side: THREE.DoubleSide })
        // la misma normal por las dos caras: los pétalos y hojas no se oscurecen por detrás
        if(!old) material.normalNode = normalViewGeometry.normalize()
        const offsets = new Float32Array(items.length * 2)
        const mesh = new THREE.InstancedMesh(geometry, material, items.length)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V(0, 1, 0)
        items.forEach((it, i) =>
        {
            q.setFromAxisAngle(up, R(0, 6.28))
            m.compose(new V(it.x, lift, it.z), q, new V(it.s, it.s, it.s))
            mesh.setMatrixAt(i, m)
            offsets[i * 2] = it.x; offsets[i * 2 + 1] = it.z
            if(tints) mesh.setColorAt(i, C(tints[Math.floor(rand() * tints.length)]))
        })
        geometry.setAttribute('instOffset', new THREE.InstancedBufferAttribute(offsets, 2))
        if(sway && !old)
        {
            const w = this.wind.offsetNode(attribute('instOffset', 'vec2'))
            const f = smoothstep(0, 0.55, positionLocal.y).mul(sway)
            material.positionNode = positionLocal.add(vec3(w.x, 0, w.y).mul(f)).add(tread.pushNode(attribute('instOffset', 'vec2')).mul(vec3(0.22, -0.14, 0.22)).mul(smoothstep(0, 0.35, positionLocal.y)))
        }
        if(glow && !old) material.emissiveNode = attribute('color', 'vec3').mul(glow).mul(day.ambient)
        mesh.receiveShadow = true
        mesh.computeBoundingSphere()
        mesh.userData.total = items.length
        this.group.add(mesh)
        this.meshes.push(mesh)
        return mesh
    }

    // en calidad baja se dibuja una parte de cada tipo
    applyQuality(q)
    {
        const k = q.id === 'low' ? 0.45 : q.id === 'medium' ? 0.8 : 1
        for(const mesh of this.meshes) mesh.count = Math.floor(mesh.userData.total * k)
    }
}

// para sembrarlas también al otro lado de la cordillera
export const FLOWERS = { daisy, poppy, buttercup, lavender, bluebell, clover, tuft, fern, plantain, dandelion }
export { Geo }
