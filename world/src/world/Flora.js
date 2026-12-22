import * as THREE from 'three/webgpu'
import { attribute, positionLocal, smoothstep, vec3, normalViewGeometry } from 'three/tsl'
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
        for(let i = 0; i < 3; i++) g.blade(top, i * 2.09 + k, R(0.028, 0.045), 0.05, 0.008, 0.006, C('#2b611b'), C('#64a233'), 3)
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
    const source = new THREE.IcosahedronGeometry(1, 2)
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

export class Flora
{
    constructor({ scene, wind, shapes, quality })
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
        for(let guard = 0; patches < 30 && guard < 2000; guard++)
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
        this.instanced(clover(), sized(where(520, -0.2, 6, 2, 40), 0.7, 1.4), { sway: 0.15, roughness: 0.8, glow: 0.08 })
        this.instanced(tuft(), sized(where(700, -0.55, 0.7, 2, 40), 0.6, 1.25), { sway: 0.5, roughness: 0.85, glow: 0.08 })
        this.instanced(fallenLeaf(), sized(where(900, -3, 1.5, 1, 36), 0.7, 1.5), { roughness: 0.8, lift: 0.004,
            tints: ['#8a4d17', '#b9781f', '#6f3f18', '#9a8426', '#a8501c'] })
        this.instanced(pebble(), where(1400, -4, 0.25, 1, 36).map(it => ({ ...it, s: rand() < 0.95 ? R(0.018, 0.05) : R(0.08, 0.14) })),
            { roughness: 0.93, lift: 0.004, tints: ['#8d8478', '#a2957f', '#6f675c', '#94806a'] })

        this.applyQuality(quality)
    }

    point(inner, outer)
    {
        const a = R(0, 6.28), r = Math.sqrt(R(inner * inner, outer * outer))
        return [Math.cos(a) * r, Math.sin(a) * r]
    }

    instanced(geometry, items, { sway = 0, roughness, glow = 0, lift = 0, tints = null })
    {
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness, metalness: 0, side: THREE.DoubleSide })
        // la misma normal por las dos caras: los pétalos y hojas no se oscurecen por detrás
        material.normalNode = normalViewGeometry.normalize()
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
        if(sway)
        {
            const w = this.wind.offsetNode(attribute('instOffset', 'vec2'))
            const f = smoothstep(0, 0.55, positionLocal.y).mul(sway)
            material.positionNode = positionLocal.add(vec3(w.x, 0, w.y).mul(f))
        }
        if(glow) material.emissiveNode = attribute('color', 'vec3').mul(glow)
        mesh.receiveShadow = true
        mesh.frustumCulled = false
        mesh.userData.total = items.length
        this.group.add(mesh)
        this.meshes.push(mesh)
    }

    // en calidad baja se dibuja una parte de cada tipo
    applyQuality(q)
    {
        const k = q.id === 'low' ? 0.45 : q.id === 'medium' ? 0.8 : 1
        for(const mesh of this.meshes) mesh.count = Math.floor(mesh.userData.total * k)
    }
}
