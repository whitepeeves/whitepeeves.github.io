import * as THREE from 'three/webgpu'
import { attribute, positionLocal, smoothstep, vec3, float, color, time, sin, uniform, texture, normalViewGeometry } from 'three/tsl'
import { mulberry32, distanceToShapes } from './shapes.js'
import { WORLD_RADIUS } from '../config.js'

// Materiales de nodos a partir de los del .glb, para poder moverlos con el viento del juego
function barkLike(src)
{
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 })
    m.map = src.map; m.normalMap = src.normalMap; m.roughnessMap = src.roughnessMap
    if(m.map) m.map.anisotropy = 8
    return m
}

function leafMaterial(src, glow)
{
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide })
    m.map = src.map
    m.map.anisotropy = 4
    m.alphaTest = 0.45
    m.vertexColors = true
    // normales del volumen de la copa también en la cara trasera (sin invertirse)
    m.normalNode = normalViewGeometry.normalize()
    // un poco de luz atravesando las hojas
    m.emissiveNode = texture(src.map).rgb.mul(attribute('color').rgb).mul(glow)
    return m
}

export class Vegetation
{
    constructor({ scene, wind, shapes, colliders, quality, assets })
    {
        this.scene = scene
        this.assets = assets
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
        const kinds = ['oak', 'birch', 'cherry']
        const trunkRadius = { oak: 0.45, birch: 0.3, cherry: 0.36 }
        const all = this.scatter(62, { seed: 11, minDistance: 7, minRadius: 10, clearance: 3.4 })
        kinds.forEach((kind, k) =>
        {
            const items = all.filter((_, i) => i % kinds.length === k)
            const src = this.assets.trees[kind]

            const trunkMat = barkLike(src.trunk.material)
            trunkMat.positionNode = this.swayNode(2.0, 6.0, 0.1)
            const canopyMat = leafMaterial(src.canopy.material, kind === 'cherry' ? 0.34 : 0.16)
            canopyMat.positionNode = this.swayNode(2.2, 7.0, 0.5)

            const trunks = this.makeInstanced(src.trunk.geometry.clone(), trunkMat, items, { scale: [0.85, 1.25] })
            const canopies = this.makeInstanced(src.canopy.geometry.clone(), canopyMat, items, { scale: [0.85, 1.25] })
            for(const mesh of [trunks, canopies]) { mesh.castShadow = true; mesh.receiveShadow = true }

            for(const it of items) this.colliders.circles.push({ x: it.x, z: it.z, r: trunkRadius[kind] * it.scale })
        })
    }

    buildBushes()
    {
        // Los arbustos reutilizan la copa del roble, a pequeña escala y apoyada en el suelo
        const items = this.scatter(55, { seed: 29, minDistance: 3.4, minRadius: 6, clearance: 1.7 })
        const src = this.assets.trees.oak.canopy
        const geometry = src.geometry.clone()
        geometry.computeBoundingBox()
        const box = geometry.boundingBox
        geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
        geometry.scale(0.26, 0.24, 0.26)
        geometry.translate(0, -0.12, 0)
        const material = leafMaterial(src.material, 0.14)
        material.positionNode = this.swayNode(0.1, 1.2, 0.22)
        const mesh = this.makeInstanced(geometry, material, items, { scale: [0.7, 1.25] })
        mesh.castShadow = true; mesh.receiveShadow = true
        for(const it of items) if(it.scale > 0.95) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.6 * it.scale })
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
        const items = this.scatter(34, { seed: 63, minDistance: 5, minRadius: 6, clearance: 1.4 })
        const rocks = this.assets.rocks
        const material = barkLike(rocks[0].material)
        for(let k = 0; k < rocks.length; k++)
        {
            const sub = items.filter((_, i) => i % rocks.length === k)
            const mesh = this.makeInstanced(rocks[k].geometry.clone(), material, sub, { scale: [0.55, 1.6], sink: -0.03 })
            mesh.castShadow = true; mesh.receiveShadow = true
            for(const it of sub) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.7 * it.scale })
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
