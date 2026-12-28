import { traza, vecinos } from './calzada.js'
import * as THREE from 'three/webgpu'
import { tread } from '../engine/Tread.js'
import { attribute, positionLocal, smoothstep, vec3, float, color, time, sin, texture, normalViewGeometry, cameraPosition, positionWorld, mix, vec4, length, normalize, dot, max, pow, cross, dFdx, dFdy, positionView } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'
import { mulberry32, distanceToShapes } from './shapes.js'
import { WORLD_RADIUS, FIELDS, PENS, CASTLE, PARCELAS, TALLERES } from '../config.js'
import { cells, cull } from './Chunks.js'
import { coastZ, SAND } from './coast.js'
import { insideAvenue } from './avenue.js'
import { valueNoise, fbm } from './noise.js'
import { border, BOX } from './bounds.js'
import { billboards } from './Horizon.js'
import { thinCanopy, shell } from './lod.js'
import { fromLibrary } from './materials.js'

// Materiales de nodos a partir de los del .glb, para poder moverlos con el viento del juego
function leafMaterial(src, glow, geometry, flor = false)
{
    if(!geometry.boundingBox) geometry.computeBoundingBox()
    const bb = geometry.boundingBox, low = bb.min.y, high = bb.max.y, wide = Math.max(0.1, (bb.max.x - bb.min.x) / 2)
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0, side: THREE.DoubleSide })
    m.map = src.map
    m.map.anisotropy = 4
    m.alphaTest = 0.38
    m.vertexColors = true
    // normales del volumen de la copa también en la cara trasera (sin invertirse)
    m.normalNode = normalViewGeometry.normalize()
    // dentro y abajo de la copa llega menos luz; arriba, las hojas nuevas son más claras
    const leaf = texture(src.map), rise = smoothstep(low, high, positionLocal.y), inner = smoothstep(0.1, 0.75, length(positionLocal.xz).div(wide))
    const shade = mix(float(0.62), float(1.12), rise.mul(0.65).add(inner.mul(0.35)))
    // vistas de canto, las ramitas serían manchas alargadas: se esconden
    // y las del cerezo, que son gordas y negras entre lo claro de las flores, no se pintan
    const edge = dot(normalize(cross(dFdx(positionView), dFdy(positionView))), normalize(positionView)).abs()
    // las hojas que casi tocan la cámara se deshacen: al pasar entre ramas no tapan la vista
    m.colorNode = vec4(leaf.rgb.mul(shade.toVarying()), leaf.a.mul(smoothstep(0.7, 2.6, length(positionWorld.sub(cameraPosition)))).mul(smoothstep(0.05, 0.24, edge)).mul(flor ? smoothstep(0.075, 0.12, leaf.r.max(leaf.g)) : 1))
    // un poco de luz atravesando las hojas, y mucha más al mirar hacia el sol
    const back = pow(max(dot(normalize(positionWorld.sub(cameraPosition)), day.sun), 0), 3)
    m.emissiveNode = leaf.rgb.mul(attribute('color').rgb).mul(day.ambient.mul(glow).add(vec3(1.05, 1.15, 0.45).mul(back.mul(0.55)).mul(day.shine).mul(rise.mul(0.6).add(0.4))))
    return m
}

export class Vegetation
{
    constructor({ scene, wind, shapes, colliders, quality, assets, planted = [] })
    {
        this.planted = planted
        this.scene = scene
        this.assets = assets
        this.wind = wind
        this.shapes = shapes
        this.colliders = colliders
        this.group = new THREE.Group()
        this.group.userData.noShelter = true // las ramas no paran la nevada
        scene.add(this.group)

        this.meshes = []
        this.trees = []
        this.buildTrees()
        this.buildBushes()
        this.buildRocks()
        this.buildCrags()
        this.buildMotes()
        this.applyQuality(quality)
    }

    // Colocación por muestreo con rechazo: fuera de claros y senderos, sin amontonarse
    scatter(count, { seed, minDistance, minRadius = 7, maxRadius = WORLD_RADIUS - 4, clearance = 1.5, keepOut = [], accept = null, east = false })
    {
        const rand = mulberry32(seed)
        const out = []
        let guard = 0
        while(out.length < count && guard++ < count * 80)
        {
            const a = rand() * Math.PI * 2
            const r = Math.sqrt(minRadius * minRadius + rand() * (maxRadius * maxRadius - minRadius * minRadius))
            let x = Math.cos(a) * r, z = Math.sin(a) * r
            if(east) { x = 90 + rand() * (BOX.x1 - 90); z = BOX.z0 + rand() * (BOX.z1 - BOX.z0); if(Math.hypot(x, z) < maxRadius || border(x, z) > maxRadius - WORLD_RADIUS) continue }
            if(z > coastZ(x) - SAND - 3) continue
            if(insideAvenue(x, z, 1)) continue
            if(accept && !accept(x, z, rand())) continue
            if(distanceToShapes(this.shapes, x, z) < clearance) continue
            if(Math.abs(x - CASTLE.x) < CASTLE.w / 2 + 5 && Math.abs(z - CASTLE.z) < CASTLE.d / 2 + 5) continue
            if([...FIELDS, ...PENS].some(f => Math.abs(x - f.x) < f.w / 2 + 3 && Math.abs(z - f.z) < f.d / 2 + 3)) continue
            let ok = true
            for(const o of out)
                if(Math.hypot(o.x - x, o.z - z) < minDistance) { ok = false; break }
            if(ok) for(const k of keepOut)
                if(Math.hypot(k.x - x, k.z - z) < k.r) { ok = false; break }
            if(ok) out.push({ x, z, rand: rand() })
        }
        // al final, para que el resto del bosque no cambie de sitio: nada dentro de las parcelas en venta
        traza(); const paved = (x, z) => { let on = false; vecinos(x, z, (r, _, d) => { if(d < (r.ancho + (minDistance > 2.5 ? 0.35 : 0)) ** 2) on = true }); return on } // ni en mitad de un camino
        return out.filter(o => !paved(o.x, o.z) && !TALLERES.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 11.5) && !PARCELAS.some(p => Math.hypot(p.x - o.x, p.z - o.z) < (minDistance > 2.5 ? 10 : 7.8)))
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
            p.set(it.x, sink + (it.y ?? 0), it.z)
            s.set(sc, sc * (0.92 + (it.rand * 7 % 1) * 0.22), sc)
            m.compose(p, q, s)
            mesh.setMatrixAt(i, m)
            offsets[i * 2] = it.x; offsets[i * 2 + 1] = it.z
            it.scale = sc
        })
        const offsetAttribute = new THREE.InstancedBufferAttribute(offsets, 2)
        geometry.setAttribute('instOffset', offsetAttribute)
        if(geometry.userData.far)
        {
            const low = shell(geometry.userData.far)
            low.setAttribute('instOffset', offsetAttribute)
            geometry.userData = { far: low }
        }
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
        this.group.add(mesh)
        this.meshes.push(mesh)
        return mesh
    }

    buildTrees()
    {
        const kinds = ['oak', 'birch', 'cherry', 'pine']

        // bosques en manchas, con praderas abiertas entre medias
        const groves = valueNoise(21), species = valueNoise(83)
        const density = (x, z) => fbm(groves, x * 0.024, z * 0.024, 3)
        const wild = { seed: 11, minDistance: 4.6, minRadius: 10, maxRadius: WORLD_RADIUS - 8, clearance: 3.0,
            accept: (x, z, r) => (z < 100 && density(x, z) > 0.57) || r < (Math.hypot(x, z) < 50 ? 0.16 : 0.025) }
        const all = [...this.scatter(760, wild), ...this.scatter(620, { ...wild, seed: 12, east: true })]

        const materials = {}, sizes = {}
        for(const kind of kinds)
        {
            const src = this.assets.trees[kind]
            const trunkMat = fromLibrary('bark_' + kind)
            trunkMat.positionNode = this.swayNode(2.0, 6.0, 0.1)
            const canopyMat = leafMaterial(src.canopy.material, kind === 'cherry' ? 0.34 : kind === 'pine' ? 0.12 : 0.2, src.canopy.geometry, kind === 'cherry')
            canopyMat.positionNode = this.swayNode(2.2, kind === 'pine' ? 9.0 : 7.0, kind === 'pine' ? 0.28 : 0.5)
            src.canopy.geometry.computeBoundingBox()
            const box = src.canopy.geometry.boundingBox
            sizes[kind] = Math.max(box.max.y, box.max.x - box.min.x) * 1.02
            materials[kind] = [trunkMat, canopyMat]
            src.canopy.geometry.userData.far = thinCanopy(src.canopy.geometry)
        }
        this.kinds = kinds; this.treeMaterials = materials; this.treeSizes = sizes
        // cada bosque tiene una especie dominante; pinares hacia el norte y los montes, cerezos sueltos junto a las casas
        const mix = mulberry32(8)
        for(const it of all)
        {
            const s = fbm(species, it.x * 0.016, it.z * 0.016, 2) + (it.z < -55 || border(it.x, it.z) > -50 ? 0.24 : 0)
            const roll = mix()
            it.kind = roll < 0.05 ? 'cherry' : s > 0.6 ? (roll < 0.9 ? 'pine' : 'birch') : s < 0.4 ? (roll < 0.75 ? 'birch' : 'oak') : (roll < 0.82 ? 'oak' : 'birch')
            if(Math.hypot(it.x, it.z) < 55 && roll > 0.72) it.kind = 'cherry'
        }
        all.push(...this.planted)
        this.plant(all)
    }

    // árboles de verdad, por zonas, con su silueta para cuando quedan lejos. `y`, la cota del pie
    plant(all, { distance = 85, scale = [0.75, 1.3], limit = Infinity } = {})
    {
        const { kinds, treeMaterials: materials, treeSizes: sizes } = this, trunkRadius = { oak: 0.45, birch: 0.3, cherry: 0.36, pine: 0.3 }, tiles = { oak: 0, birch: 1, cherry: 2, pine: 3 }
        const tint = new THREE.Color(), distant = []
        for(const cell of cells(all, 40))
        {
            const meshes = []
            for(const kind of kinds)
            {
                const items = cell.filter(it => it.kind === kind)
                if(!items.length) continue
                const src = this.assets.trees[kind]
                for(const [part, material] of [[src.trunk, materials[kind][0]], [src.canopy, materials[kind][1]]])
                {
                    const mesh = this.makeInstanced(shell(part.geometry), material, items, { scale })
                    mesh.castShadow = true; mesh.receiveShadow = true
                    if(part === src.canopy) items.forEach((it, i) => { const c = it.tint ?? [1, 1, 1]; mesh.setColorAt(i, tint.setRGB((0.82 + (it.rand * 13 % 1) * 0.36) * c[0], (0.88 + (it.rand * 5 % 1) * 0.2) * c[1], (0.8 + (it.rand * 3 % 1) * 0.3) * c[2])) })
                    meshes.push(mesh)
                }
                for(const it of items) this.colliders.circles.push({ x: it.x, z: it.z, r: trunkRadius[kind] * it.scale })
            }
            // a lo lejos, dos planos cruzados con la silueta de cada árbol
            const x = cell.reduce((s, i) => s + i.x, 0) / cell.length, z = cell.reduce((s, i) => s + i.z, 0) / cell.length, zone = [x, z, Math.max(...cell.map(i => Math.hypot(i.x - x, i.z - z)))]
            for(const it of cell) distant.push({ x: it.x, z: it.z, y: it.y === undefined ? undefined : it.y - 0.2, size: sizes[it.kind] * it.scale, tile: tiles[it.kind], tint: it.tint, zone, span: [distance, Math.min(limit, 1e5)] })
            cull(cell, meshes, distance, {}, limit)
        }
        for(const sector of cells(distant, 220)) { const far = billboards(this.assets.treeline, sector, true); this.group.add(far); if(limit < Infinity) cull(sector, [far], limit / 0.8) }
    }

    buildBushes()
    {
        // Los arbustos reutilizan la copa del roble, a pequeña escala y apoyada en el suelo
        const thick = { seed: 29, minDistance: 3.4, minRadius: 6, clearance: 1.7 }, items = [...this.scatter(420, thick), ...this.scatter(340, { ...thick, seed: 30, east: true })]
        const src = this.assets.trees.oak.canopy
        const geometry = src.geometry.clone()
        geometry.computeBoundingBox()
        const box = geometry.boundingBox
        geometry.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)
        geometry.scale(0.27, 0.25, 0.27)
        geometry.translate(0, -0.12, 0)
        geometry.userData = { far: thinCanopy(geometry) }
        const material = leafMaterial(src.material, 0.14, src.geometry)
        material.positionNode = this.swayNode(0.1, 1.2, 0.22).add(tread.pushNode(attribute('instOffset', 'vec2')).mul(vec3(0.2, -0.16, 0.2)).mul(smoothstep(0, 0.9, positionLocal.y)))
        for(const list of cells(items, 48))
        {
            const mesh = this.makeInstanced(shell(geometry), material, list, { scale: [0.7, 1.25] })
            mesh.castShadow = true; mesh.receiveShadow = true
            cull(list, [mesh], 65)
        }
        for(const it of items) if(it.scale > 0.95) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.62 * it.scale, soft: true })
    }

    buildRocks()
    {
        const loose = { seed: 63, minDistance: 5, minRadius: 6, clearance: 1.4 }, items = [...this.scatter(200, loose), ...this.scatter(160, { ...loose, seed: 64, east: true })]
        const rocks = this.assets.rocks.slice(0, 6)
        for(let k = 0; k < rocks.length; k++)
        {
            const sub = items.filter((_, i) => i % rocks.length === k)
            for(const list of cells(sub, 80))
            {
                const mesh = this.makeInstanced(shell(rocks[k].geometry), rocks[k].material, list, { scale: [0.55, 1.6], sink: -0.03 })
                mesh.castShadow = true; mesh.receiveShadow = true
                const m = new THREE.Matrix4(); for(let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, m); this.colliders.addRock(rocks[k].geometry, m) }
                cull(list, [mesh], 100)
            }
            for(const it of sub) this.colliders.circles.push({ x: it.x, z: it.z, r: 0.7 * it.scale, ghost: true })
        }
    }

    // Peñas para trepar, en claros sin nada alrededor: grupos de tres o cuatro bloques de distinta altura
    buildCrags()
    {
        const rand = mulberry32(515), R = (a, b) => a + rand() * (b - a), list = []
        const wild = { seed: 90, minDistance: 34, minRadius: 26, clearance: 5.5 }, spots = [...this.scatter(26, wild), ...this.scatter(22, { ...wild, seed: 91, east: true })]
        for(const c of spots)
        {
            const free = (r) => !this.colliders.near(c.x, c.z).some(o => Math.hypot(o.x - c.x, o.z - c.z) < (o.r ?? Math.hypot(o.hw, o.hd)) + r)
            if(!free(3.6)) continue
            const a = R(0, 6.28), kinds = [1, 3, 6, 4]
            ;[[0, 0, R(1.9, 2.5), R(1.25, 1.6)], [2.3, 0.4, R(1.2, 1.6), R(0.9, 1.2)], [1.2, 2.0, R(0.7, 1.0), R(0.8, 1)]].forEach(([d, t, s, tall], i) =>
                { const x = c.x + Math.cos(a + t) * d, z = c.z + Math.sin(a + t) * d; list.push({ x, z, y: -0.18 * s, s, tall, kind: kinds[Math.floor(rand() * 4)], rot: R(0, 6.28), rand: rand() }); this.colliders.circles.push({ x, z, r: s * 0.85, ghost: true }) })
        }
        this.assets.placeBoulders(this.scene ?? this.group, list, 130, this.colliders)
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
        const drift = vec3(
            seed.x.sub(0.5).mul(span).add(sin(time.mul(0.31).add(seed.y.mul(20))).mul(1.4)).add(time.mul(0.35)).mod(span).sub(span / 2).add(this.motesCenter.x),
            seed.y.mul(3.2).add(0.4).add(sin(time.mul(0.7).add(seed.z.mul(30))).mul(0.25)),
            seed.z.sub(0.5).mul(span).add(sin(time.mul(0.23).add(seed.x.mul(25))).mul(1.4)).add(time.mul(0.12)).mod(span).sub(span / 2).add(this.motesCenter.z))
        // junto a la cámara se encogen: si no, una sola mota taparía media pantalla
        material.positionNode = positionLocal.mul(smoothstep(1.6, 5, drift.sub(cameraPosition).length()).mul(0.7)).add(drift)
        material.colorNode = color('#fff3c4').mul(day.ambient)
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
    }

    update(focus)
    {
        this.motesCenter.value.set(focus.x, 0, focus.z)
    }
}
