import * as THREE from 'three/webgpu'
import { Fn, positionGeometry, vec3, float, mix, smoothstep, normalize, max, sin, texture, uv, vec2, materialColor, materialRoughness } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CASTLE, FIELDS, HOUSES, LAKE_JETTY, STATION, CABIN } from '../config.js'
import { AVENUE } from './avenue.js'
import { coastZ } from './coast.js'
import { LIGHTHOUSE } from './Lighthouse.js'
import { fromLibrary } from './materials.js'
import { snow } from './snowcover.js'
import { worn, dull } from './desgaste.js'
import { boxGeometry } from './Interiors.js'
import { riverAt } from './river.js'
import { mulberry32, halts } from './shapes.js'

// Objetos sueltos con física de verdad (Rapier): se empujan, ruedan, se apilan, flotan, y los ligeros se cogen y se lanzan.
// El suelo y los obstáculos se le van dando al motor por parcelas, según hacen falta.
const TILE = 12, CELLS = 16, STEP = 1 / 60
const KINDS = {
    crate:   { mass: 14, half: [0.29, 0.29, 0.29], rough: 0.7, sound: 'wood' },
    barrel:  { mass: 32, cyl: [0.45, 0.31], rough: 0.6, sound: 'wood' },
    bale:    { mass: 13, half: [0.46, 0.21, 0.24], rough: 0.95, sound: 'grass' },
    churn:   { mass: 10, cyl: [0.31, 0.17], rough: 0.4, sound: 'metal' },
    log:     { mass: 15, cyl: [0.55, 0.13], rough: 0.8, sound: 'wood', side: true },
    pumpkin: { mass: 4, ball: 0.2, rough: 0.8, light: true, sound: 'wood', damp: 0.9 },
    bucket:  { mass: 1.6, cyl: [0.15, 0.145], rough: 0.5, light: true, sound: 'metal' },
    buoy:    { mass: 2.4, ball: 0.23, rough: 0.6, light: true, sound: 'wood', damp: 0.6 },
    ball:    { mass: 0.45, ball: 0.125, rough: 0.7, light: true, sound: 'ball', bounce: 0.66, damp: 0.55 },
}

export class Toys
{
    constructor({ scene, colliders, assets, player })
    {
        this.scene = scene; this.colliders = colliders; this.player = player; this.items = []; this.tiles = new Set(); this.used = new Set(); this.left = 0
        this.layout()
        this.build(assets)
    }

    // ── dónde hay cosas
    layout()
    {
        const rand = mulberry32(77), P = this.player, put = (kind, x, z, y = 0, turn = rand() * 6.28) =>
        {
            const k = KINDS[kind], r = k.ball ?? k.cyl?.[1] ?? Math.max(k.half[0], k.half[2]), rise = k.ball ?? (k.side ? k.cyl[1] : k.cyl?.[0] ?? k.half[1])
            // si el sitio está ocupado, se busca al lado
            const p = { x, z }; for(let n = 0; n < 5; n++) this.colliders.resolve(p, r + 0.08)
            if(Math.hypot(p.x - x, p.z - z) > 2.2) return
            const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(k.side ? Math.PI / 2 : 0, turn, 0, 'YXZ'))
            const ground = Math.max(P.terrain(p.x, p.z, -1), P.terrain(p.x, p.z, 0.3))
            this.items.push({ kind, k, r, rise, x: p.x, z: p.z, y: ground + rise + y + 0.01, q, home: null, body: null })
        }
        const rel = (o, x, z) => { const c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0); return [o.x + x * c + z * s, o.z - x * s + z * c] }
        put('ball', 2.4, -3.4); put('ball', CABIN.x - 4.6, CABIN.z + 8.5); put('ball', AVENUE.x + 1, AVENUE.z - 3)
        // cabaña: cajas apiladas, barril, cubo, calabazas y troncos
        put('crate', CABIN.x + 6.1, CABIN.z + 3.6, 0, 0.2); put('crate', CABIN.x + 6.75, CABIN.z + 3.7, 0, 0.1); put('crate', CABIN.x + 6.4, CABIN.z + 3.6, 0.59, 0.5); put('barrel', CABIN.x + 7.3, CABIN.z + 4.7); put('bucket', CABIN.x + 5.2, CABIN.z + 5.4)
        for(let i = 0; i < 4; i++) put('pumpkin', CABIN.x - 5.4 + i * 0.55, CABIN.z + 5.2 + (i % 2) * 0.5)
        for(let i = 0; i < 3; i++) put('log', CABIN.x - 8 + i * 0.29, CABIN.z + 1.6, 0, 0); for(let i = 0; i < 2; i++) put('log', CABIN.x - 7.85 + i * 0.29, CABIN.z + 1.6, 0.235, 0)
        // granjas
        for(const b of HOUSES.filter(h => h.id === 'house_barn'))
        {
            for(const [i, x, z, y] of [[0, 3.2, 8.4, 0], [1, 4.25, 8.4, 0], [2, 3.7, 8.4, 0.43]]) put('bale', ...rel(b, x, z), y, b.rot + (i - 1) * 0.06)
            put('churn', ...rel(b, -1.4, 6.9)); put('churn', ...rel(b, -0.9, 7.2)); put('bucket', ...rel(b, 1.2, 7.5)); put('barrel', ...rel(b, -2.6, 8.2)); put('pumpkin', ...rel(b, 0.2, 8.6))
        }
        // estación y apeaderos
        for(const [k, x, z, y] of [['churn', -14.4, 5.4, 0], ['churn', -13.9, 5.7, 0], ['crate', 13.6, 5.2, 0], ['crate', 14.3, 5.3, 0], ['crate', 13.95, 5.25, 0.59], ['barrel', 20.2, 5.6, 0], ['bucket', 1.6, 1.4, 0], ['ball', 8, -13.5, -0.9]]) put(k, STATION.x + x, STATION.z + z, 0.9 + y) // andén a 0,90
        for(const h of halts()) if(!h.own) { const o = { x: h.x, z: h.z, rot: h.yaw }; put('crate', ...rel(o, -3.6, 3.1)); put('churn', ...rel(o, 3.0, 2.95)); put('barrel', ...rel(o, 5.0, 3.05)) }
        // castillo: pirámide de barriles y cajas en el patio
        for(const [x, y] of [[0, 0], [0.66, 0], [1.32, 0], [0.33, 0.92], [0.99, 0.92]]) put('barrel', CASTLE.x - 9 + x, CASTLE.z + 5.5, y, 0)
        for(const [x, z, y] of [[4, -3, 0], [4.7, -3.1, 0], [4.3, -3, 0.59]]) put('crate', CASTLE.x + x, CASTLE.z + z, y, 0.1); put('ball', CASTLE.x + 1, CASTLE.z + 7); put('bucket', CASTLE.x + 5.6, CASTLE.z + 3.6)
        // playa, faro y embarcadero del lago
        for(const [k, x, d] of [['crate', 14, 11], ['barrel', 17, 9.5], ['buoy', 19, 11], ['ball', 6, 13], ['crate', -48, 11], ['buoy', -46, 12], ['barrel', -51, 13]]) put(k, x, coastZ(x) - d)
        for(const [k, x, z] of [['buoy', 3.4, 5.0], ['buoy', 3.9, 4.6], ['crate', -3.2, 4.6], ['bucket', -2.4, 5.2], ['barrel', 5.6, -0.6]]) put(k, ...rel(LIGHTHOUSE, x, z))
        put('barrel', LAKE_JETTY.x - 2.4, LAKE_JETTY.z + 2.4); put('buoy', LAKE_JETTY.x - 1.6, LAKE_JETTY.z - 2.6); put('crate', LAKE_JETTY.x - 3.2, LAKE_JETTY.z + 1.8)
        // calabazas y cajas a la entrada de los huertos
        for(const f of FIELDS) if(f.crop === 'garden' || f.crop === 'orchard' || f.crop === 'vine') { put('crate', f.x + 2.4, f.z + f.d / 2 + 1.6); for(let i = 0; i < 4; i++) put(f.crop === 'garden' ? 'pumpkin' : 'bucket', f.x - 1.6 - i * 0.6, f.z + f.d / 2 + 1.3 + (i % 2) * 0.5) }
        // calle Mayor
        for(const [k, x, z] of [['barrel', 4.6, -9], ['crate', 4.9, -8.2], ['crate', -4.9, 7.4], ['churn', -4.7, 6.7], ['bucket', 4.8, 11.5]]) put(k, AVENUE.x + z, AVENUE.z - x)
    }

    // ── cómo son
    build(assets)
    {
        const lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n)
        const hoop = (r, y, t = 0.014) => { const g = new THREE.CylinderGeometry(r, r, t * 2.6, 22, 1, true); g.translate(0, y, 0); return g }
        const wood = fromLibrary('planks_dark'), plank = fromLibrary('planks', { vertexColors: true }), iron = fromLibrary('iron'), bark = fromLibrary('log_side')
        const steel = new THREE.MeshStandardNodeMaterial({ color: '#b9bec2', metalness: 0.85, roughness: 0.36, side: THREE.DoubleSide }), cut = new THREE.MeshStandardNodeMaterial({ color: '#b98d5b', roughness: 0.9 })
        steel.color.set('#a3a59f'); steel.metalness = 0.55; steel.colorNode = worn(materialColor.rgb, 'paint', 0.35, uv().mul(vec2(1.6, 1))); steel.roughnessNode = dull(materialRoughness, 0.8, uv()) // hojalata abollada por el uso, con algo de óxido
        let straw = null; assets.props.getObjectByName('bale').traverse(o => { if(o.isMesh && /straw|hay/.test(o.material.name)) straw ??= o.material })
        const scaleUV = (g, u, v) => { const a = g.attributes.uv; for(let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g }
        // caja de tablas con listones
        const s = 0.29, parts = []
        for(const y of [-0.21, -0.07, 0.07, 0.21]) for(const e of [-1, 1]) { parts.push({ x: 0, y, z: e * (s - 0.02), sx: 0.56, sy: 0.125, sz: 0.022 }, { x: e * (s - 0.02), y, z: 0, sx: 0.022, sy: 0.125, sz: 0.54 }) }
        for(const x of [-0.21, -0.07, 0.07, 0.21]) for(const y of [-0.27, 0.27]) parts.push({ x, y, z: 0, sx: 0.125, sy: 0.022, sz: 0.56 })
        for(const x of [-1, 1]) for(const z of [-1, 1]) parts.push({ x: x * 0.262, y: 0, z: z * 0.285, sx: 0.055, sy: 0.57, sz: 0.018 }, { x: x * 0.285, y: 0, z: z * 0.262, sx: 0.018, sy: 0.57, sz: 0.055 })
        const crate = boxGeometry(parts, (x, y) => 0.72 + (y + 0.3) * 0.5)
        const barrel = scaleUV(lathe([[0, 0.42], [0.245, 0.42], [0.25, 0.45], [0.275, 0.45], [0.3, 0.2], [0.31, 0], [0.3, -0.2], [0.275, -0.45], [0, -0.45]].reverse(), 24), 3, 1), hoops = mergeGeometries([[0.281, 0.41], [0.302, 0.2], [0.302, -0.2], [0.281, -0.41]].map(([r, y]) => hoop(r, y)))
        const pumpkin = new THREE.SphereGeometry(0.2, 40, 20), v = pumpkin.attributes.position
        for(let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i), z = v.getZ(i), a = Math.atan2(z, x), rib = 1 - Math.pow(Math.abs(Math.sin(a * 5)), 0.35) * 0.0 - Math.pow(1 - Math.abs(Math.sin(a * 5)), 3) * 0.13, h = Math.hypot(x, z) / 0.2, dip = Math.pow(1 - h, 3) * 0.06; v.setXYZ(i, x * rib * 1.04, y * 0.86 - Math.sign(y) * dip, z * rib * 1.04) } pumpkin.computeVertexNormals()
        const stem = new THREE.CylinderGeometry(0.016, 0.03, 0.09, 7); stem.rotateZ(0.25); stem.translate(0.008, 0.155, 0)
        const orange = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 }); orange.colorNode = mix(vec3(0.62, 0.17, 0.02), vec3(0.85, 0.33, 0.04), smoothstep(0.13, 0.2, positionGeometry.xz.length()))
        const bucket = lathe([[0, -0.13], [0.105, -0.13], [0.11, -0.15], [0.145, 0.15], [0.152, 0.152], [0.14, 0.145], [0.105, -0.12], [0, -0.12]], 22), handle = new THREE.TorusGeometry(0.147, 0.006, 6, 20, Math.PI); handle.rotateX(-1.15); handle.translate(0, 0.14, 0)
        const churn = mergeGeometries([lathe([[0, -0.31], [0.15, -0.31], [0.168, -0.29], [0.168, 0.07], [0.105, 0.17], [0.1, 0.24], [0.118, 0.255], [0.118, 0.29], [0.05, 0.31], [0, 0.31]], 24), ...[-1, 1].map(e => { const h = new THREE.TorusGeometry(0.045, 0.01, 6, 12); h.translate(e * 0.15, 0.13, 0); return h })])
        const log = scaleUV(new THREE.CylinderGeometry(0.128, 0.132, 1.1, 18, 1, true), 1, 1.2), ends = mergeGeometries([-1, 1].map(e => { const c = new THREE.CircleGeometry(0.129, 18); c.rotateX(-e * Math.PI / 2); c.translate(0, e * 0.55, 0); return c }))
        const buoy = new THREE.SphereGeometry(0.23, 26, 18), paint = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 }); paint.colorNode = mix(vec3(0.62, 0.05, 0.03), vec3(0.88, 0.85, 0.78), smoothstep(0.075, 0.08, positionGeometry.y.sub(0.02).abs()).oneMinus())
        const eye = new THREE.TorusGeometry(0.035, 0.01, 6, 14); eye.translate(0, 0.255, 0)
        // balón de cuero de los de entonces: seis caras de tres tiras cosidas a mano, engrasado y gastado
        const ball = new THREE.IcosahedronGeometry(0.125, 6), leather = new THREE.MeshStandardNodeMaterial({ roughness: 0.62 })
        leather.colorNode = Fn(() =>
        {
            const n = normalize(positionGeometry), w = n.abs().toVar(), top = max(w.x, max(w.y, w.z)).toVar()
            // en cada cara, (a lo largo, a lo ancho) de sus tiras
            const q = w.x.equal(top).select(vec2(n.y, n.z), w.y.equal(top).select(vec2(n.z, n.x), vec2(n.x, n.y))).div(top).toVar(), side = max(q.x.abs(), q.y.abs()).oneMinus(), strip = q.y.abs().sub(0.36).abs()
            const seam = smoothstep(0.012, 0.045, side.min(strip)), stitch = smoothstep(0.02, 0.05, strip.min(side)).mul(smoothstep(0.1, 0.07, strip.min(side))).mul(smoothstep(0.1, 0.5, sin(q.x.add(q.y.mul(0.2)).mul(46)))).mul(0.5)
            const worn = texture(snow.noise, q.mul(0.33).add(n.xy)).r, hide = mix(vec3(0.19, 0.085, 0.035), vec3(0.36, 0.19, 0.09), worn)
            return mix(hide.mul(mix(float(0.25), float(1), seam)), vec3(0.62, 0.5, 0.33), stitch)
        })()
        const looks = {
            crate: [[crate, plank]], barrel: [[barrel, wood], [hoops, iron]], bale: [[scaleUV(new RoundedBoxGeometry(0.92, 0.42, 0.48, 2, 0.05), 1, 0.6), straw ?? wood], [mergeGeometries([-0.2, 0.2].map(x => { const g = new THREE.BoxGeometry(0.014, 0.428, 0.488); g.translate(x, 0, 0); return g })), cut]],
            churn: [[churn, steel]], log: [[log, bark], [ends, cut]], pumpkin: [[pumpkin, orange], [stem, new THREE.MeshStandardNodeMaterial({ color: '#5b6b2c', roughness: 0.9 })]], bucket: [[bucket, steel], [handle, steel]], buoy: [[buoy, paint], [eye, iron]], ball: [[ball, leather]],
        }
        this.meshes = {}
        for(const kind in looks)
        {
            const list = this.items.filter(i => i.kind === kind); if(!list.length) continue
            this.meshes[kind] = looks[kind].map(([g, m]) => { const mesh = new THREE.InstancedMesh(g, m, list.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noShelter = true; this.scene.add(mesh); return mesh })
            list.forEach((it, i) => { it.index = -1; it.home = { x: it.x, y: it.y, z: it.z, q: it.q.clone() } })
        }
        this.visible(this.player.position)
    }
    draw(it)
    {
        const m = Toys.m ??= new THREE.Matrix4(), one = Toys.one ??= new THREE.Vector3(1, 1, 1), p = Toys.p ??= new THREE.Vector3()
        m.compose(p.set(it.x, it.y, it.z), it.q, one)
        if(it.index >= 0) for(const mesh of this.meshes[it.kind]) { mesh.setMatrixAt(it.index, m); mesh.instanceMatrix.needsUpdate = true }
    }

    // solo se dibuja lo que hay cerca
    visible(p)
    {
        for(const kind in this.meshes)
        {
            let n = 0
            for(const it of this.items) if(it.kind === kind) { const near = Math.hypot(it.x - p.x, it.z - p.z) < 65, was = it.index; it.index = near ? n++ : -1; if(near && was !== it.index) this.draw(it) }
            for(const mesh of this.meshes[kind]) { mesh.count = n; mesh.visible = n > 0 }
        }
    }

    async load()
    {
        const R = this.R = (await import('@dimforge/rapier3d-compat')).default
        await R.init()
        const world = this.world = new R.World({ x: 0, y: -9.81, z: 0 }); world.timestep = STEP
        // el jugador y los cinco vehículos del tren empujan, pero nada los empuja a ellos
        this.capsule = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -80, 0))
        world.createCollider(R.ColliderDesc.capsule(0.52, 0.33).setFriction(0.3), this.capsule)
        this.cars = [7.1, 4.3, 8.3, 8.3, 8.3].map(hw => { const b = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -90, 0)); world.createCollider(R.ColliderDesc.cuboid(hw, 1.8, 1.42), b); return b })
    }

    // parcela de suelo con sus obstáculos
    tile(i, j)
    {
        const key = i + ',' + j; if(this.tiles.has(key)) return
        this.tiles.add(key)
        const R = this.R, cx = (i + 0.5) * TILE, cz = (j + 0.5) * TILE, h = new Float32Array((CELLS + 1) * (CELLS + 1)), C = this.colliders, near = C.near(cx, cz).concat(C.near(cx - 5, cz - 5), C.near(cx + 5, cz - 5), C.near(cx - 5, cz + 5), C.near(cx + 5, cz + 5)), rocks = [...new Set(near.filter(o => o.relief))]
        for(let a = 0; a <= CELLS; a++) for(let b = 0; b <= CELLS; b++)
        {
            const x = cx + (a / CELLS - 0.5) * TILE, z = cz + (b / CELLS - 0.5) * TILE
            let y = this.player.terrain(x, z, -1); if(z > coastZ(x)) y = Math.min(y, -Math.min(2.5, (z - coastZ(x)) * 0.14))
            for(const r of rocks) y = Math.max(y, C.rockHeight(r, x, z))
            h[b + a * (CELLS + 1)] = y
        }
        const ground = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(cx, 0, cz))
        this.world.createCollider(R.ColliderDesc.heightfield(CELLS, CELLS, h, { x: TILE, y: 1, z: TILE }).setFriction(0.9), ground)
        for(const o of near)
        {
            if(o.relief || o.soft || o.ghost || o.moving || 'off' in o || this.used.has(o)) continue
            this.used.add(o)
            const low = (o.base ?? -1), top = Math.min(o.top ?? 4, 6), hh = Math.max(0.05, (top - low) / 2), body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(o.x, low + hh, o.z).setRotation({ x: 0, y: Math.sin((o.rot ?? 0) / 2), z: 0, w: Math.cos((o.rot ?? 0) / 2) }))
            this.world.createCollider(o.hw === undefined ? R.ColliderDesc.cylinder(hh, o.r) : R.ColliderDesc.cuboid(o.hw, hh, o.hd), body)
        }
    }

    wake(it)
    {
        const R = this.R, k = it.k, d = R.RigidBodyDesc.dynamic().setTranslation(it.x, it.y, it.z).setRotation(it.q).setLinearDamping(0.12).setAngularDamping(k.damp ?? 0.7).setCcdEnabled(!!k.light)
        it.body = this.world.createRigidBody(d)
        const shape = k.ball ? R.ColliderDesc.ball(k.ball) : k.cyl ? R.ColliderDesc.roundCylinder(k.cyl[0] - 0.02, k.cyl[1] - 0.02, 0.02) : R.ColliderDesc.roundCuboid(...k.half.map(v => v - 0.015), 0.015)
        this.world.createCollider(shape.setMass(k.mass).setFriction(k.rough).setRestitution(k.bounce ?? 0.12), it.body)
        // lo pesado se puede pisar y frena al que lo empuja
        if(!k.light) { it.proxy = { x: it.x, z: it.z, r: it.r - 0.05, top: it.y + it.rise, base: it.y - it.rise, moving: true }; this.colliders.circles.push(it.proxy) }
        it.v = { x: 0, y: 0, z: 0 }
    }

    // el objeto ligero que hay a mano
    reachable()
    {
        const p = this.player.position, h = this.player.heading, held = this.held
        if(held || this.player.busy || this.player.swimming || !this.world) return null
        let best = null, bd = 1.15
        for(const it of this.items)
        {
            if(!it.k.light || !it.body || Math.abs(it.x - p.x) > 1.5 || Math.abs(it.z - p.z) > 1.5 || Math.abs(it.y - p.y - 0.2) > 0.9) continue
            const dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz) - (dx * Math.sin(h) + dz * Math.cos(h)) * 0.3
            if(d < bd) { bd = d; best = it }
        }
        return best
    }
    interact()
    {
        if(this.held) { this.release(true); return true }
        const it = this.reachable(); if(!it) return false
        this.held = it; it.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true); it.lift = 0; for(let i = 0; i < it.body.numColliders(); i++) it.body.collider(i).setSensor(true)
        return true
    }
    release(thrown)
    {
        const it = this.held, P = this.player, h = P.heading, v = P.velocity; this.held = null
        for(let i = 0; i < it.body.numColliders(); i++) it.body.collider(i).setSensor(false)
        it.body.setBodyType(this.R.RigidBodyType.Dynamic, true)
        const power = thrown ? 7.5 / Math.sqrt(1 + it.k.mass * 0.35) + 1.2 : 0
        it.body.setLinvel({ x: v.x + Math.sin(h) * power, y: thrown ? 1.6 + power * 0.4 : 0, z: v.z + Math.cos(h) * power }, true); it.body.setAngvel({ x: Math.cos(h) * power * 0.8, y: 0, z: -Math.sin(h) * power * 0.8 }, true)
        P.holding = null; it.free = 0.4
    }

    update(dt, player, train)
    {
        player.load = 1; player.pushing = null
        if((this.clock = (this.clock ?? 0) - dt) < 0) { this.clock = 0.4; this.visible(player.position) }
        if(!this.world) return
        const p = player.position, v = player.velocity, now = Math.hypot(v.x, v.z)
        // se despiertan al acercarse, cada cosa con el suelo que tiene debajo
        let active = false
        for(const it of this.items)
        {
            const d = Math.hypot(it.x - p.x, it.z - p.z)
            if(d > 34) { if(it.body && !it.body.isSleeping() && d > 60) it.body.sleep(); continue }
            active = true
            for(const a of [-1, 1]) for(const b of [-1, 1]) this.tile(Math.floor((it.x + a * 2) / TILE), Math.floor((it.z + b * 2) / TILE))
            if(!it.body) this.wake(it)
        }
        if(!active) { this.left = 0; return }

        const up = player.busy && player.seat ? -80 : p.y + 0.87
        // lo que se lleva en las manos va delante del pecho
        const it = this.held
        if(it)
        {
            if(player.busy || player.swimming) this.release(false) // nadando hacen falta las dos manos
            else
            {
                it.lift = Math.min(1, it.lift + dt * 4); const h = player.heading, ahead = 0.3 + it.r * 0.75, y = p.y + 1.02 - (1 - it.lift) * 0.5, x = p.x + Math.sin(h) * ahead, z = p.z + Math.cos(h) * ahead
                it.body.setNextKinematicTranslation({ x: x + v.x * dt, y, z: z + v.z * dt })
                const side = it.r * 0.92 + 0.03, c = Math.cos(h), s = Math.sin(h); player.holding = [1, -1].map(e => ({ at: { x: x + c * side * e, y: y - 0.02, z: z - s * side * e }, w: it.lift }))
            }
        }
        this.left = Math.min(0.1, this.left + dt)
        while(this.left >= STEP)
        {
            this.left -= STEP
            this.capsule.setNextKinematicTranslation({ x: p.x + (now > 0.2 ? v.x / now * 0.05 : 0), y: up, z: p.z + (now > 0.2 ? v.z / now * 0.05 : 0) })
            train?.boxes.forEach((b, i) => { if(Math.hypot(b.x - p.x, b.z - p.z) < 60) { this.cars[i].setNextKinematicTranslation({ x: b.x, y: 2.3, z: b.z }); this.cars[i].setNextKinematicRotation({ x: 0, y: Math.sin(b.rot / 2), z: 0, w: Math.cos(b.rot / 2) }) } })
            this.world.step()
        }
        for(const it of this.items)
        {
            const b = it.body; if(!b) continue
            it.free = Math.max(0, (it.free ?? 0) - dt)
            const dx = it.x - p.x, dz = it.z - p.z, d = Math.hypot(dx, dz)
            if(!b.isSleeping() || it === this.held)
            {
                const t = b.translation(), q = b.rotation(); it.x = t.x; it.y = t.y; it.z = t.z; it.q.set(q.x, q.y, q.z, q.w); this.draw(it)
                const w = b.linvel(), hit = Math.hypot(w.x - it.v.x, w.y - it.v.y + 9.81 * dt, w.z - it.v.z); if(hit > 1.1 && it !== this.held && d < 30) this.onKnock?.(it.k.sound, Math.min(1, hit / 6) / (1 + d * 0.12)); it.v = w
                if(it.proxy)
                {
                    // de pie, tumbado o de canto: su huella y su altura cambian
                    const up = Math.abs(1 - 2 * (q.x * q.x + q.z * q.z)), k = it.k, tall = k.cyl ? k.cyl[0] * up + k.cyl[1] * Math.sqrt(1 - up * up) : it.rise * (1 + Math.min(up, 1 - up) * 0.5)
                    Object.assign(it.proxy, { x: t.x, z: t.z, top: t.y + tall, base: t.y - tall })
                }
                this.float(it, b, w, dt)
                if(t.y < -14 || Math.hypot(t.x - it.home.x, t.z - it.home.z) > 160) { b.setTranslation(it.home, true); b.setRotation(it.home.q, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true) }
            }
            if(d > 1.4 || Math.abs(it.y - p.y - 0.5) > 1.1 || it === this.held) continue
            const toward = now > 0.3 ? (dx * v.x + dz * v.z) / (d * now || 1) : 0
            if(it.kind === 'ball' && it.free === 0 && d < 0.48 && toward > 0.2 && it.y - p.y < 0.6)
            {
                // patada: más fuerte cuanto más se corre
                it.free = 0.35; const f = 1.8 + now * 1.35; b.setLinvel({ x: v.x / now * f + v.x * 0.2, y: 0.8 + now * 0.45, z: v.z / now * f + v.z * 0.2 }, true); b.setAngvel({ x: v.z * 2.5, y: 0, z: -v.x * 2.5 }, true); this.onKnock?.('ball', 0.5 + now * 0.08)
            }
            else if(it.proxy && d < it.r + 0.52 && toward > 0.5 && it.proxy.top > p.y + 0.3)
            {
                b.wakeUp(); player.load = Math.min(player.load, 1 / (1 + it.k.mass / 20)); player.pushing = { x: it.x, z: it.z, r: it.r, y: Math.min(it.proxy.top - 0.06, p.y + 1.05), high: it.proxy.top - p.y }
            }
        }
    }

    // la madera y las boyas flotan, y la corriente se las lleva
    float(it, b, w, dt)
    {
        const sea = it.z > coastZ(it.x) - 1, r = sea ? null : riverAt(it.x, it.z, 14); if(!sea && !(r && r.d < r.w + 0.2)) return
        const level = sea ? -0.1 : r.level, deep = THREE.MathUtils.clamp((level - it.y + it.rise * 0.6) / (it.rise * 1.6), 0, 1); if(deep <= 0) return
        const k = Math.min(1, dt * 2.2 * deep), flow = sea ? 0 : 1.1 * (1 - r.still)
        const fx = sea ? 0 : r.tx * flow, fz = sea ? -0.5 : r.tz * flow
        b.setLinvel({ x: w.x + (fx - w.x) * k, y: w.y + 9.81 * 1.7 * deep * dt - w.y * k * 1.4, z: w.z + (fz - w.z) * k }, true)
    }
}
