import * as THREE from 'three/webgpu'
import { attribute, positionLocal, smoothstep, vec3, float, mix, color, time, sin, uniform } from 'three/tsl'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32, distanceToShapes } from './shapes.js'
import { WORLD_RADIUS } from '../config.js'

function colorize(geometry, getColor)
{
    const pos = geometry.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for(let i = 0; i < pos.count; i++)
    {
        getColor(c, pos.getX(i), pos.getY(i), pos.getZ(i))
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return geometry
}

function cleanIndexed(geometry)
{
    geometry.deleteAttribute('uv')
    if(!geometry.index) geometry = mergeVertices(geometry.deleteAttribute('normal') || geometry, 1e-4)
    geometry.deleteAttribute('uv')
    return geometry
}

// Árbol procedural: tronco con raíces y ramas, y copa hecha de varias masas de follaje desplazadas con ruido.
function buildTreeGeometries(seed, { height = 4.4, canopyScale = 1, palette })
{
    const rand = mulberry32(seed)
    const trunkParts = []

    const trunk = new THREE.CylinderGeometry(0.15, 0.36, height, 10, 8, true)
    trunk.translate(0, height / 2, 0)
    {
        const p = trunk.attributes.position
        for(let i = 0; i < p.count; i++)
        {
            const y = p.getY(i)
            const bend = Math.sin(y * 0.9 + seed) * 0.12 * (y / height)
            const flare = 1 + Math.max(0, 0.9 - y) * 0.9
            p.setX(i, p.getX(i) * flare + bend)
            p.setZ(i, p.getZ(i) * flare + Math.cos(y * 0.7 + seed) * 0.09 * (y / height))
        }
    }
    trunkParts.push(trunk)

    for(let b = 0; b < 4; b++)
    {
        const len = 1.5 + rand() * 1.1
        const branch = new THREE.CylinderGeometry(0.035, 0.1, len, 6, 1, true)
        branch.translate(0, len / 2, 0)
        branch.rotateZ(0.7 + rand() * 0.45)
        branch.rotateY(rand() * Math.PI * 2)
        branch.translate(0, height * (0.55 + rand() * 0.3), 0)
        trunkParts.push(branch)
    }

    const bark = new THREE.Color(palette.bark)
    const trunkGeometry = mergeGeometries(trunkParts.map(g =>
    {
        const out = cleanIndexed(g)
        out.computeVertexNormals()
        return colorize(out, (c, x, y) => c.copy(bark).multiplyScalar(0.8 + Math.sin(x * 14 + y * 3) * 0.08 + Math.min(y / height, 1) * 0.1))
    }))
    trunkGeometry.computeVertexNormals()

    // Copa
    const blobs = []
    const lightA = new THREE.Color(palette.leafLight)
    const lightB = new THREE.Color(palette.leafDark)
    const blobCount = 13
    for(let i = 0; i < blobCount; i++)
    {
        const angle = rand() * Math.PI * 2
        const ring = i === 0 ? 0 : 0.9 + rand() * 1.3
        const radius = (1.0 + rand() * 0.75) * canopyScale
        const cx = Math.cos(angle) * ring * canopyScale
        const cz = Math.sin(angle) * ring * canopyScale
        const cy = height + 0.4 + (i === 0 ? 1.4 : rand() * 1.9) * canopyScale

        let g = new THREE.IcosahedronGeometry(radius, 4)
        g = cleanIndexed(g)
        const p = g.attributes.position
        const tint = rand()
        for(let v = 0; v < p.count; v++)
        {
            const x = p.getX(v), y = p.getY(v), z = p.getZ(v)
            const n = Math.sin(x * 4.1 + seed) * Math.cos(z * 3.7 + y * 2.3) * 0.5 + Math.sin(x * 9 + y * 8 + z * 7) * 0.22
            const k = 1 + n * 0.28
            p.setXYZ(v, x * k + cx, y * k * 0.82 + cy, z * k + cz)
        }
        g.computeVertexNormals()
        colorize(g, (c, x, y) =>
        {
            const t = THREE.MathUtils.clamp((y - (height + 0.2)) / (3.4 * canopyScale), 0, 1)
            c.copy(lightB).lerp(lightA, t * 0.85 + tint * 0.15)
        })
        blobs.push(g)
    }
    const canopyGeometry = mergeGeometries(blobs)
    return { trunkGeometry, canopyGeometry }
}

export class Vegetation
{
    constructor({ scene, wind, shapes, colliders, quality })
    {
        this.scene = scene
        this.wind = wind
        this.shapes = shapes
        this.colliders = colliders
        this.group = new THREE.Group()
        scene.add(this.group)

        this.meshes = []
        this.trees = []
        this.buildTrees()
        this.buildBushes()
        this.buildFlowers()
        this.buildRocks()
        this.buildMotes()
        this.applyQuality(quality)
    }

    // Colocación por muestreo con rechazo: fuera de claros y senderos, sin amontonarse
    scatter(count, { seed, minDistance, minRadius = 7, maxRadius = WORLD_RADIUS - 4, clearance = 1.5, keepOut = [] })
    {
        const rand = mulberry32(seed)
        const out = []
        let guard = 0
        while(out.length < count && guard++ < count * 80)
        {
            const a = rand() * Math.PI * 2
            const r = Math.sqrt(minRadius * minRadius + rand() * (maxRadius * maxRadius - minRadius * minRadius))
            const x = Math.cos(a) * r, z = Math.sin(a) * r
            if(distanceToShapes(this.shapes, x, z) < clearance) continue
            let ok = true
            for(const o of out)
                if(Math.hypot(o.x - x, o.z - z) < minDistance) { ok = false; break }
            if(ok) for(const k of keepOut)
                if(Math.hypot(k.x - x, k.z - z) < k.r) { ok = false; break }
            if(ok) out.push({ x, z, rand: rand() })
        }
        return out
    }

    swayNode(heightFrom, heightTo, amplitude)
    {
        // Mismo viento que el césped: offsetNode(posición xz del mundo). La posición de instancia viaja en un atributo.
        const offset = attribute('instOffset', 'vec2')
        const w = this.wind.offsetNode(offset)
        const f = smoothstep(heightFrom, heightTo, positionLocal.y).mul(amplitude)
        return positionLocal.add(vec3(w.x, 0, w.y).mul(f))
    }

    makeInstanced(geometry, material, items, { scale = [0.9, 1.25], sink = 0 } = {})
    {
        const mesh = new THREE.InstancedMesh(geometry, material, items.length)
        const offsets = new Float32Array(items.length * 2)
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3()
        items.forEach((it, i) =>
        {
            const sc = THREE.MathUtils.lerp(scale[0], scale[1], it.rand)
            q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.rand * 40.0)
            p.set(it.x, sink, it.z)
            s.set(sc, sc * (0.92 + (it.rand * 7 % 1) * 0.22), sc)
            m.compose(p, q, s)
            mesh.setMatrixAt(i, m)
            offsets[i * 2] = it.x; offsets[i * 2 + 1] = it.z
            it.scale = sc
        })
        geometry.setAttribute('instOffset', new THREE.InstancedBufferAttribute(offsets, 2))
        mesh.instanceMatrix.needsUpdate = true
        mesh.frustumCulled = false
        this.group.add(mesh)
        this.meshes.push(mesh)
        return mesh
    }

    buildTrees()
    {
        const palettes = [
            { bark: '#5b4630', leafLight: '#6fa03a', leafDark: '#2f5a24' },   // roble
            { bark: '#a59b88', leafLight: '#9ab548', leafDark: '#486a2a' },   // abedul
            { bark: '#5a4034', leafLight: '#e58aa5', leafDark: '#b95a79' },   // cerezo
        ]
        const heights = [4.4, 5.4, 3.9]
        const scales = [1.0, 0.82, 0.95]

        const all = this.scatter(70, { seed: 11, minDistance: 6.5, minRadius: 9, clearance: 3.0 })
        this.treeSets = []
        palettes.forEach((palette, k) =>
        {
            const items = all.filter((_, i) => i % palettes.length === k)
            const { trunkGeometry, canopyGeometry } = buildTreeGeometries(101 + k * 7, { height: heights[k], canopyScale: scales[k], palette })

            const trunkMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95 })
            trunkMat.positionNode = this.swayNode(2.0, 6.0, 0.12)
            const canopyMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.82 })
            canopyMat.positionNode = this.swayNode(heights[k] * 0.55, heights[k] + 3.2, 0.45)

            const trunks = this.makeInstanced(trunkGeometry, trunkMat, items, { scale: [0.85, 1.3] })
            const canopies = this.makeInstanced(canopyGeometry, canopyMat, items, { scale: [0.85, 1.3] })
            for(const mesh of [trunks, canopies]) { mesh.castShadow = true; mesh.receiveShadow = true }

            for(const it of items) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.4 * it.scale })
            this.treeSets.push({ items, trunks, canopies })
            this.trees.push(...items)
        })
    }

    buildBushes()
    {
        const items = this.scatter(60, { seed: 29, minDistance: 3.4, minRadius: 5, clearance: 1.6 })
        const palette = { bark: '#4d3b29', leafLight: '#86ad3f', leafDark: '#355d2a' }

        const blobs = []
        const rand = mulberry32(5)
        for(let i = 0; i < 5; i++)
        {
            let g = cleanIndexed(new THREE.IcosahedronGeometry(0.5 + rand() * 0.28, 3))
            const p = g.attributes.position
            const cx = (rand() - 0.5) * 0.9, cz = (rand() - 0.5) * 0.9, cy = 0.42 + rand() * 0.25
            for(let v = 0; v < p.count; v++)
            {
                const x = p.getX(v), y = p.getY(v), z = p.getZ(v)
                const k = 1 + Math.sin(x * 7 + y * 5 + z * 6 + i) * 0.14
                p.setXYZ(v, x * k + cx, Math.max(y * k * 0.85 + cy, 0.04), z * k + cz)
            }
            g.computeVertexNormals()
            colorize(g, (c, x, y) => c.set(palette.leafDark).lerp(new THREE.Color(palette.leafLight), THREE.MathUtils.clamp(y / 1.0, 0, 1)))
            blobs.push(g)
        }
        const geometry = mergeGeometries(blobs)
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85 })
        material.positionNode = this.swayNode(0.1, 1.1, 0.25)
        const mesh = this.makeInstanced(geometry, material, items, { scale: [0.8, 1.5] })
        mesh.castShadow = true; mesh.receiveShadow = true
        for(const it of items) if(it.scale > 1.1) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.55 * it.scale })
    }

    buildFlowers()
    {
        const items = this.scatter(260, { seed: 41, minDistance: 0.9, minRadius: 3, maxRadius: 40, clearance: 0.6 })
        // agrupar en ramilletes alrededor de unos pocos centros
        const rand = mulberry32(77)
        const centers = this.scatter(14, { seed: 53, minDistance: 8, minRadius: 5, maxRadius: 38, clearance: 2 })
        const patches = []
        for(const c of centers)
            for(let i = 0; i < 20; i++)
            {
                const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 3.2
                const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r
                if(distanceToShapes(this.shapes, x, z) < 0.6) continue
                patches.push({ x, z, rand: rand() })
            }

        const stemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.55, 5, 3)
        stemGeo.translate(0, 0.275, 0)
        const stemMat = new THREE.MeshStandardNodeMaterial({ color: '#4e8a32', roughness: 0.9 })
        stemMat.positionNode = this.swayNode(0.05, 0.55, 0.9)
        this.makeInstanced(stemGeo, stemMat, patches, { scale: [0.8, 1.4] })

        const headGeo = new THREE.SphereGeometry(0.075, 10, 6)
        headGeo.scale(1, 0.38, 1)
        headGeo.translate(0, 0.56, 0)
        const headMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.6 })
        headMat.positionNode = this.swayNode(0.05, 0.6, 0.9)
        const heads = this.makeInstanced(headGeo, headMat, patches, { scale: [0.8, 1.4] })
        const palette = ['#f6f1e6', '#ffd447', '#ff7a8a', '#b58cff', '#ff9d3c'].map(c => new THREE.Color(c))
        patches.forEach((it, i) => heads.setColorAt(i, palette[Math.floor(it.rand * 977) % palette.length]))
        heads.instanceColor.needsUpdate = true

        const coreGeo = new THREE.SphereGeometry(0.026, 6, 4)
        coreGeo.translate(0, 0.585, 0)
        const coreMat = new THREE.MeshStandardNodeMaterial({ color: '#e8a21c', roughness: 0.7 })
        coreMat.positionNode = this.swayNode(0.05, 0.6, 0.9)
        this.makeInstanced(coreGeo, coreMat, patches, { scale: [0.8, 1.4] })
    }

    buildRocks()
    {
        const items = this.scatter(34, { seed: 63, minDistance: 5, minRadius: 6, clearance: 1.2 })
        const rand = mulberry32(9)
        const geoms = []
        for(let i = 0; i < 3; i++)
        {
            let g = cleanIndexed(new THREE.IcosahedronGeometry(0.55, 3))
            const p = g.attributes.position
            for(let v = 0; v < p.count; v++)
            {
                const x = p.getX(v), y = p.getY(v), z = p.getZ(v)
                const n = 1 + Math.sin(x * 5 + i * 3) * Math.cos(z * 4.5 + y * 2) * 0.22 + Math.sin(x * 12 + y * 11 + z * 10) * 0.05
                p.setXYZ(v, x * n * (1.1 + i * 0.1), Math.max(y * n * 0.7, -0.08), z * n * (0.9 + i * 0.12))
            }
            g.computeVertexNormals()
            colorize(g, (c, x, y, z) => c.set('#8d8b82').multiplyScalar(0.8 + Math.sin(x * 9 + z * 8) * 0.07 + THREE.MathUtils.clamp(y, 0, 0.5) * 0.35))
            geoms.push(g)
        }
        const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.96 })
        for(let k = 0; k < geoms.length; k++)
        {
            const sub = items.filter((_, i) => i % geoms.length === k)
            const mesh = this.makeInstanced(geoms[k], material, sub, { scale: [0.9, 2.1], sink: -0.05 })
            mesh.castShadow = true; mesh.receiveShadow = true
            for(const it of sub) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.52 * it.scale })
        }
    }

    // Motas de polen que flotan arrastradas por el viento: dan vida al aire
    buildMotes()
    {
        const count = 90
        const rand = mulberry32(3)
        const geometry = new THREE.SphereGeometry(0.028, 6, 4)
        const offsets = new Float32Array(count * 3)
        for(let i = 0; i < count; i++)
        {
            offsets[i * 3] = rand(); offsets[i * 3 + 1] = rand(); offsets[i * 3 + 2] = rand()
        }
        geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(offsets, 3))
        this.motesCenter = uniform(new THREE.Vector3())
        const seed = attribute('seed', 'vec3')
        const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: true })
        const span = 36
        material.positionNode = positionLocal.add(vec3(
            seed.x.sub(0.5).mul(span).add(sin(time.mul(0.31).add(seed.y.mul(20))).mul(1.4)).add(time.mul(0.35)).mod(span).sub(span / 2).add(this.motesCenter.x),
            seed.y.mul(3.2).add(0.4).add(sin(time.mul(0.7).add(seed.z.mul(30))).mul(0.25)),
            seed.z.sub(0.5).mul(span).add(sin(time.mul(0.23).add(seed.x.mul(25))).mul(1.4)).add(time.mul(0.12)).mod(span).sub(span / 2).add(this.motesCenter.z)
        ))
        material.colorNode = color('#fff3c4')
        material.opacityNode = float(0.55)
        const mesh = new THREE.InstancedMesh(geometry, material, count)
        mesh.frustumCulled = false
        const m = new THREE.Matrix4()
        for(let i = 0; i < count; i++) mesh.setMatrixAt(i, m.identity())
        this.group.add(mesh)
        this.motes = mesh
    }

    applyQuality(q)
    {
        this.motes.visible = q.motes
        for(const mesh of this.meshes)
        {
            if(mesh.userData.casts === undefined) mesh.userData.casts = mesh.castShadow
            mesh.castShadow = mesh.userData.casts && q.shadows
        }
    }

    update(focus)
    {
        this.motesCenter.value.set(focus.x, 0, focus.z)
    }
}
