import * as THREE from 'three/webgpu'
import { texture, uv, attribute, uniform, vec3, float, mix, color, materialColor, vertexColor } from 'three/tsl'

// La estación grande (blender/build_estacion.py): edificio con cuatro salas, puertas que se abren al pasar, luz horneada y colisiones.
//   const estacion = new Estacion({ scene, colliders, x, z, loadModel, loadTexture, loadJson })
//   await estacion.load()                  // fachada, andén y puertas; el interior se carga solo al acercarse
//   estacion.update(dt, player, { night }) // night: 0 día … 1 noche
//   estacion.floorAt(x, z)                 // altura del suelo, o null fuera
//   estacion.room                          // sala en la que está el jugador (para confinar la cámara), o null
// La luz va en un mapa por edificio: R = oclusión, G = lámparas, B = claridad de las ventanas (G y B en raíz cuadrada).
const TEX = { // material: [textura, metal, rugosidad, relieve]
    plaster: ['plaster_white', 0, 1, 1, 'plaster'], wall: ['wall_plaster'], stone: ['flag', 0, 1, 1, 'stone'], brick: ['brick'], teja: ['rooftile', 0, 1, 1, 'plaster'], beam: ['planks_dark', 0, 1, 1, 'log_side'], wood: ['st_varnish'], pwood: ['paint_white', 0, 1, 1, 'barnwood'], paint: ['st_paint', 0.15],
    iron: ['iron', 0.55], brassm: ['st_brass', 0.85], pavers: ['st_pavers'], hydro: ['st_hydro'], parquet: ['st_parquet'], checker: ['st_checker'], plank: ['floor_wood'], tile: ['st_tile'], marble: ['st_marble'], leather: ['st_leather'], cloth: ['canvas'], print: ['st_atlas', 0, 0.75, 0], plant: [null, 0, 0.85, 0], mirrorm: [null, 1, 0.07, 0],
}
const NEAR = 1.75, AWAY = 2.5, SWING = 1.5

export class Estacion
{
    constructor({ scene, colliders, x = 0, z = 44, loadModel, loadTexture, loadJson, simplify = null })
    {
        Object.assign(this, { scene, colliders, x, z, loadModel, loadTexture, loadJson, simplify })
        this.group = new THREE.Group(); this.group.position.set(x, 0, z); scene.add(this.group)
        this.doors = []; this.fans = []; this.materials = new Map(); this.room = null; this.data = null; this.inside = null
        this.lampsIn = uniform(0.6); this.lampsOut = uniform(0); this.daylight = uniform(1); this.near = uniform(0); this.dark = uniform(0)
        this.interiorAt = 46; this.furnitureAt = 32; this.simpleAt = 75
    }

    async load()
    {
        const [data, model, light] = await Promise.all([this.loadJson('estacion'), this.loadModel('estacion'), this.loadTexture('estacion_ext', false)])
        this.data = data; light.flipY = false; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping; this.lightOut = light
        this.shell = this.dress(model.scene, light, false); this.group.add(this.shell)
        const { x, z } = this
        for(const [bx, bz, hw, hd, rot, h] of data.boxes) this.colliders.boxes.push({ x: x + bx, z: z + bz, hw, hd, rot, h })
        for(const [cx, cz, r] of data.circles) this.colliders.circles.push({ x: x + cx, z: z + cz, r })
        for(const d of data.doors)
        {
            const box = { x: x + d.x, z: z + d.z, hw: d.w / 2, hd: 0.06, rot: d.rot, h: 0, off: false }
            this.colliders.boxes.push(box); this.doors.push({ ...d, box, open: 0, side: 1, want: false, nodes: [] })
        }
        this.adopt(this.shell)
    }

    async loadInterior()
    {
        const [model, light] = await Promise.all([this.loadModel('estacion_interior'), this.loadTexture('estacion_int', false)])
        light.flipY = false; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping
        this.inside = this.dress(model.scene, light, true); this.group.add(this.inside); this.adopt(this.inside)
        this.inside.traverse(o => { if(/^fan_/.test(o.name) && !o.isMesh) this.fans.push(o) })
        const furniture = await this.loadModel('furniture'); this.furnish(furniture.scene)
    }

    // hojas de puerta: nodos con el origen en la bisagra
    adopt(root) { for(const d of this.doors) for(const l of d.leaves) { const node = root.getObjectByName(l.node); if(node) d.nodes.push({ node, dir: l.dir }) } }

    dress(root, light, inside)
    {
        root.updateMatrixWorld(true)
        root.traverse(o =>
        {
            if(!o.isMesh) return
            const name = o.material.name.replace(/\.\d+$/, ''), flat = /glass|glow|decal/.test(name)
            o.material = this.material(name, light, inside)
            o.castShadow = !flat && (!inside || /door_/.test(o.parent?.name ?? '')); o.receiveShadow = !/glow/.test(name)
            if(name === 'glass') o.renderOrder = 5
            if(name === 'decal') o.renderOrder = 2
            if(!flat && this.simplify && !inside) { const low = this.simplify(o.geometry); if(low) (this.detail ??= []).push({ o, high: o.geometry, low }) }
        })
        return root
    }

    material(name, light, inside)
    {
        const key = name + (inside ? '/in' : '')
        if(this.materials.has(key)) return this.materials.get(key)
        const m = new THREE.MeshStandardNodeMaterial(); this.materials.set(key, m); m.name = name
        if(name === 'glow')
        {
            m.color.set('#fff1d0'); m.roughness = 0.4; m.emissiveNode = color('#ffc676').mul(inside ? this.lampsIn.mul(2.6) : this.lampsOut.mul(3.2).add(0.12)); return m
        }
        if(name === 'glass')
        {
            // de cerca, cristal; de lejos, reflejo oscuro de día y ventana encendida de noche
            m.transparent = true; m.depthWrite = false; m.roughness = 0.08; m.side = THREE.DoubleSide
            m.colorNode = mix(color('#2b3438'), color('#cfdcdc'), this.near); m.opacityNode = mix(float(0.93), float(0.16), this.near)
            m.emissiveNode = color('#ffb45e').mul(this.dark).mul(mix(float(0.75), float(0.03), this.near)); return m
        }
        if(name === 'decal')
        {
            m.map = this.map('st_dirt', 'a', true); m.transparent = true; m.depthWrite = false; m.roughness = 0.95; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.opacity = 0.8
            if(inside) m.aoNode = float(0.3); return m
        }
        const [tex, metal = 0, rough = 1, bump = 1, relief] = TEX[name] ?? [null]
        m.vertexColors = true; m.metalness = metal; m.roughness = rough
        if(tex) { m.map = this.map(tex, 'a', true); if(bump) { m.normalMap = this.map(relief ?? tex, 'n'); m.roughnessMap = this.map(relief ?? tex, 'r') } }
        if(name === 'mirrorm') m.color.set('#b9c2c2')
        if(name === 'plant') m.side = THREE.DoubleSide
        this.lit(m, texture(light, uv(1)).rgb.mul(attribute('_light', 'vec4').rgb), inside, true)
        return m
    }

    // suma la luz horneada al material. bake = (oclusión, lámparas, ventanas)
    lit(m, bake, inside, tinted)
    {
        const albedo = tinted ? materialColor.rgb.mul(vertexColor().rgb) : materialColor.rgb, top = this.data.top
        const lamps = bake.y.mul(bake.y).mul(top.lamp).mul(inside ? this.lampsIn : this.lampsOut), sky = bake.z.mul(bake.z).mul(top.day).mul(this.daylight)
        const glow = m.metalness > 0.6 ? 0.75 : 1
        m.emissiveNode = inside ? albedo.mul(color('#ffc98a').mul(lamps.mul(1.3)).add(vec3(0.86, 0.95, 1.08).mul(sky.mul(2.3)))).mul(glow) : albedo.mul(color('#ffb866')).mul(lamps.mul(1.3))
        m.aoNode = inside ? bake.x.mul(m.metalness > 0.6 ? 0.5 : 0.22) : bake.x
    }

    map(name, kind, srgb = false)
    {
        const t = this.loadTexture(`${name}_${kind}`, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = /^st_atlas/.test(name) || /^st_dirt/.test(name) ? false : t.flipY; if(srgb) t.colorSpace = THREE.SRGBColorSpace; return t
    }

    // muebles escaneados (los mismos de las casas), cada uno con la luz que le toca en su sitio
    furnish(library)
    {
        library.updateMatrixWorld(true)
        const items = new Map(), holder = this.furniture = new THREE.Group(); this.group.add(holder)
        for(const piece of library.children)
        {
            const parts = [], box = new THREE.Box3()
            piece.traverse(o => { if(!o.isMesh) return; o.geometry.computeBoundingBox(); parts.push({ geometry: o.geometry, material: o.material, matrix: o.matrixWorld.clone() }); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)) })
            const c = box.getCenter(new THREE.Vector3()); items.set(piece.name, { parts, shift: new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z) })
        }
        for(const p of this.data.props)
        {
            const it = items.get(p.n); if(!it) { console.warn('estación: falta el mueble', p.n); continue }
            const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.ry; g.scale.setScalar(p.s); holder.add(g)
            for(const part of it.parts)
            {
                const s = part.material, m = new THREE.MeshStandardNodeMaterial()
                for(const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'side']) if(s[k] !== undefined && s[k] !== null) m[k] = s[k]
                m.color.copy(s.color); if(s.transparent || s.alphaTest) m.alphaTest = 0.4
                this.lit(m, uniform(new THREE.Vector3(...(p.l ?? [0.8, 0.5, 0.4]).map(v => Math.min(1, v * 1.3)))), true, false)
                const mesh = new THREE.Mesh(part.geometry, m); mesh.matrixAutoUpdate = false; mesh.matrix.multiplyMatrices(it.shift, part.matrix); mesh.receiveShadow = true; g.add(mesh)
            }
        }
    }

    floorAt(x, z)
    {
        if(!this.data) return null
        const lx = x - this.x, lz = z - this.z
        for(const [x0, x1, z0, z1, a, b] of this.data.floors) if(lx >= x0 && lx <= x1 && lz >= z0 && lz <= z1) return a === b ? a : a + (b - a) * (lx - x0) / (x1 - x0)
        return null
    }

    update(dt, player, { night = 0 } = {})
    {
        if(!this.data) return
        const p = player.position, lx = p.x - this.x, lz = p.z - this.z, far = Math.hypot(Math.max(0, Math.abs(lx) - 13), Math.max(0, Math.abs(lz + 3) - 6))
        this.dark.value = night; this.lampsOut.value = night; this.lampsIn.value = 0.55 + night * 0.45; this.daylight.value = 1 - night * 0.93
        const close = far < this.interiorAt
        if(close && !this.asked) { this.asked = true; this.loadInterior().catch(e => { this.asked = false; console.warn('interior de la estación', e) }) }
        const show = close && !!this.inside; if(this.inside) this.inside.visible = show; if(this.furniture) this.furniture.visible = far < this.furnitureAt
        this.near.value += ((show ? THREE.MathUtils.smoothstep(this.interiorAt - far, 0, 12) : 0) - this.near.value) * Math.min(1, dt * 4)
        const simple = far > this.simpleAt
        if(this.detail && simple !== this.simple) { this.simple = simple; for(const e of this.detail) e.o.geometry = simple ? e.low : e.high }

        for(const d of this.doors)
        {
            if(!d.nodes.length) continue
            // en los ejes de la puerta: u a lo largo de la hoja, v hacia un lado u otro
            const dx = lx - d.x, dz = lz - d.z, c = Math.cos(d.rot), s = Math.sin(d.rot), u = dx * c - dz * s, v = dx * s + dz * c
            const reach = Math.hypot(Math.max(0, Math.abs(u) - d.w / 2), v), level = p.y > 0.1 && p.y < 2.2, want = level && reach < (d.want ? AWAY : NEAR)
            if(want !== d.want) { if(want && d.open < 0.05) d.side = Math.sign(v) || 1; d.want = want; this.onDoor?.(d, want) }
            if(!want && d.open < 0.001) { d.box.off = false; continue }
            // muelle suave: arranca despacio, acompaña y se asienta
            d.speed = (d.speed ?? 0) + (((want ? 1 : 0) - d.open) * 34 - (d.speed ?? 0) * 9.5) * Math.min(dt, 0.04); d.open = THREE.MathUtils.clamp(d.open + d.speed * Math.min(dt, 0.04), 0, 1.04)
            for(const l of d.nodes) l.node.rotation.y = d.side * l.dir * SWING * d.open
            d.box.off = d.open > 0.35 || (d.open > 0.02 && reach < 0.45)
        }
        for(const f of this.fans) f.rotation.y += dt * 2.4
        const r = this.data.rooms.find(q => lx > q.x0 && lx < q.x1 && lz > q.z0 && lz < q.z1)
        // mismo formato que las casas de Interiors.js, para CameraRig.room
        if(r?.id !== this.roomId) { this.roomId = r?.id; this.room = r ? { id: r.id, x: this.x + (r.x0 + r.x1) / 2, z: this.z + (r.z0 + r.z1) / 2, rot: 0, hx: (r.x1 - r.x0) / 2 - 0.12, hz: (r.z1 - r.z0) / 2 - 0.12, y0: r.y0 + 0.12, y1: r.y1 - 0.15 } : null }
    }
}
