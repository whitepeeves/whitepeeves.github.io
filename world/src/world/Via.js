import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture, attribute, uv, vec2, float, mix, color, positionWorld, normalWorld, smoothstep, vertexColor, materialColor, abs, fwidth } from 'three/tsl'

// Vía ibérica a tamaño real (piezas: blender/build_via.py). Tiende carril, traviesas y balasto por cualquier trazado.
//   const via = new Via({ scene, luz, pieces })                    pieces: la escena de via.glz
//   via.lay(frame, length, { closed })                            frame(s) → { x, z, tx, tz }: punto y tangente a s metros
//   via.update(posición)                                           detalle según la distancia
export const GAUGE = 1.668, RAIL_TOP = 0.30, SLEEPER = 0.6
const CHUNK = 14.4, JOINT = 12
const HEAD = 0.034
// perfil Vignole de 45 kg: [lado, altura, ¿superficie pulida?]
const PROFILE = [[0.062, 0.152, 0], [0.062, 0.163, 0], [0.012, 0.178, 0], [0.009, 0.2, 0], [0.009, 0.245, 0], [HEAD, 0.262, 0], [HEAD + 0.001, 0.288, 0.35], [0.026, RAIL_TOP - 0.002, 0.9], [0.012, RAIL_TOP, 1], [-0.012, RAIL_TOP, 1], [-0.026, RAIL_TOP - 0.002, 0.9], [-HEAD - 0.001, 0.288, 0.35], [-HEAD, 0.262, 0], [-0.009, 0.245, 0], [-0.009, 0.2, 0], [-0.012, 0.178, 0], [-0.062, 0.163, 0], [-0.062, 0.152, 0]]

const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

export class Via
{
    constructor({ scene, luz, pieces, detail = 1 })
    {
        this.luz = luz; this.detail = detail; this.chunks = []; this.group = new THREE.Group(); scene.add(this.group); this.group.name = 'via'
        pieces.updateMatrixWorld(true); this.pieces = {}
        pieces.traverse(o => { if(o.isMesh) (this.pieces[(o.parent && o.parent !== pieces && !/^Scene/.test(o.parent.name) ? o.parent : o).name.replace(/_\d+$/, '')] ??= []).push(o) })
        this.rand = random(77)
        this.shine = new THREE.Color()
        this.materials()
    }

    materials()
    {
        const L = this.luz, make = (tex, o = {}) => { const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, ...o }); if(tex) { m.map = L.map(tex, 'a', true); m.normalMap = L.map(tex, 'n'); m.roughnessMap = L.map(tex, 'r') } return m }
        const stain = texture(L.map('st_cemento', 'a'), positionWorld.xz.mul(0.11)).g, spot = texture(L.map('st_rust', 'a'), positionWorld.xz.mul(0.37)).g
        this.mat = { stone: make('st_ballast', { flatShading: false }), sleeper: make('st_sleeper'), rust: make('st_rust', { metalness: 0.3 }), steel: make('st_rust', { metalness: 0.4 }), paint: make('st_paint'), plant: make(null, { side: THREE.DoubleSide, roughness: 0.9 }) }
        this.mat.steel.color.set('#a59a92')
        // lecho de balasto: mancha de grasa y polvo de freno entre carriles; el borde se deshace en piedras sueltas
        const bed = this.mat.bed = new THREE.MeshStandardNodeMaterial({ alphaTest: 0.5 }), across = attribute('across', 'float'), at = uv()
        bed.map = null; const rock = texture(L.map('st_ballast', 'a', true), at), fine = texture(L.map('st_ballast', 'a', true), at.mul(2.3).add(0.37))
        const oil = smoothstep(0.75, 0.05, abs(across)).mul(smoothstep(0.62, 0.3, stain)).mul(0.62), brown = smoothstep(0.42, 0.05, abs(abs(across).sub(GAUGE / 2))).mul(0.42)
        bed.colorNode = mix(mix(rock.rgb.mul(0.86).add(fine.rgb.mul(0.14)), rock.rgb.mul(color('#c79a78')), brown), rock.rgb.mul(color('#3c342d')), oil)
        bed.normalMap = L.map('st_ballast', 'n'); bed.normalScale.set(1.5, 1.5); bed.roughnessNode = mix(float(0.97), float(0.55), oil)
        const edge = smoothstep(2.38, 1.95, abs(across)); bed.opacityNode = edge.mul(1.3).add(rock.g.mul(1.9).sub(0.55)).mul(edge.greaterThan(0.001).select(1, 0))
        // carril: banda de rodadura bruñida por las ruedas, flancos de óxido y polvo
        const rail = this.mat.rail = new THREE.MeshStandardNodeMaterial(), shine = attribute('shine', 'float'), rust = texture(L.map('st_rust', 'a', true), uv()), scratch = texture(L.map('st_rust', 'a'), uv().mul(vec2(6, 0.35))).g
        const bright = smoothstep(0.3, 0.95, shine).mul(smoothstep(0.02, 0.2, scratch).mul(0.25).add(0.75))
        rail.colorNode = mix(rust.rgb.mul(color('#b58f78')).mul(smoothstep(0.1, 0.5, spot).mul(0.35).add(0.75)), color('#c3c5c8').mul(scratch.mul(0.5).add(0.75)), bright)
        rail.metalnessNode = mix(float(0.25), float(0.95), bright); rail.roughnessNode = mix(float(0.85), scratch.mul(0.35).add(0.2), bright)
        rail.side = THREE.DoubleSide
    }

    part(name) { return (this.pieces[name] ?? []).map(o => ({ geometry: o.geometry, material: this.mat[o.material.name.replace(/\.\d+$/, '')] ?? this.mat.rust, matrix: o.matrixWorld })) }

    // tiende `length` metros. skip(s): tramos sin traviesas ni piedras propias. upto: hasta qué metro llegan ya el balasto, las traviesas y el carril (vía en obras).
    // Devuelve lo tendido, para poder levantarlo con lift()
    lay(frame, length, { closed = false, skip = null, weeds = 1, grime = 1, upto = null, seed = null, y = 0, suelta = null } = {})
    {
        // suelta: (metro) → metro de obra. Cada pieza queda apuntada en `items` para poder moverla (Tendido.js)
        if(seed !== null) this.rand = random(seed); const out = { chunks: [], lanes: [], items: [], rails: [], len: length }, reach = (kind, s0, size) => upto ? Math.min(size, Math.max(0, upto[kind] - s0)) : size
        const n = Math.max(1, Math.round(length / CHUNK)), size = length / n, rows = Math.round(size / SLEEPER), step = size / rows, R = (a, b) => a + this.rand() * (b - a)
        const q = new THREE.Quaternion(), m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler()
        const place = (f, off, y, turn, scale = one) => { q.setFromAxisAngle(up, Math.atan2(-f.tz, f.tx) + turn); return m.compose(v.set(f.x - f.tz * off, y, f.z + f.tx * off), q, scale).clone() }
        const lane = []; this.lanes ??= []
        for(let c = 0; c < n; c++)
        {
            const s0 = c * size, mid = frame(s0 + size / 2), g = new THREE.Group(), far = [], close = [], tiny = []; g.position.y = y; this.group.add(g)
            const put = (list, name, places, tint, kind = null) =>
            {
                if(!places.length) return; const mine = suelta && kind ? places.map(w => { const it = { kind, s: w.s, w, refs: [] }; out.items.push(it); return it }) : null
                for(const p of this.part(name))
                {
                    const mesh = new THREE.InstancedMesh(p.geometry, p.material, places.length)
                    places.forEach((w, i) => { mesh.setMatrixAt(i, m.multiplyMatrices(w, p.matrix)); if(tint) mesh.setColorAt(i, this.shine.setScalar(tint[i])) })
                    mesh.computeBoundingSphere(); mesh.receiveShadow = true; mesh.castShadow = false; g.add(mesh); list.push(mesh)
                    if(mine) { mesh.frustumCulled = false; mine.forEach((it, i) => it.refs.push([mesh, i, p.matrix])) }
                }
            }
            const pair = [Math.floor(this.rand() * 5), Math.floor(this.rand() * 5)] // dos modelos de traviesa por tramo: menos dibujos, y no se repiten seguidos
            const ties = [[], [], [], [], []], tones = [[], [], [], [], []], irons = [], rocks = [[], [], []], grass = [[], [], []], plates = []
            for(let k = 0; k < rows; k++)
            {
                const s = s0 + (k + 0.5) * step, f = frame(s); if(skip?.(s) || upto && s > upto.tie) { this.rand(); continue }
                const kind = pair[this.rand() < 0.5 ? 0 : 1], w = place(f, R(-0.025, 0.025), R(-0.008, 0.004), R(-0.014, 0.014) + (this.rand() < 0.5 ? Math.PI : 0))
                w.s = s; ties[kind].push(w); tones[kind].push(R(0.68, 1.12)); if(!upto || s < upto.rail) { const i = place(f, 0, 0, 0); i.s = s; irons.push(i) }
                if(this.rand() < 0.16 * weeds) { const side = this.rand() < 0.5 ? -1 : 1, off = this.rand() < 0.35 ? R(-0.6, 0.6) : side * R(1.45, 2.3), z = R(0.7, 1.35); const i = Math.floor(this.rand() * 3), w = place(frame(s + step / 2), off, Math.abs(off) > 1.7 ? 0.05 : 0.11, R(0, 6), new THREE.Vector3(z, z, z)); w.s = s; grass[i].push(w) }
            }
            // baldosas de piedra suelta: dos traviesas cada una, encajadas entre ellas
            for(let k = 0; k + 1 < rows; k += 2) { const s = s0 + (k + 1) * step; if(!skip?.(s) && (!upto || s < upto.rail)) { const i = Math.floor(this.rand() * 3), w = place(frame(s), 0, 0, this.rand() < 0.5 ? Math.PI : 0); w.s = s; rocks[i].push(w) } }
            for(let j = Math.ceil(s0 / JOINT); j * JOINT < s0 + size; j++) if(!upto || j * JOINT < upto.rail) if(!suelta || !j) for(const side of [-1, 1]) { const w = place(frame(j * JOINT), side * GAUGE / 2, 0, 0); w.s = j * JOINT; plates.push(w) }
            ties.forEach((l, i) => put(far, 'traviesa' + i, l, tones[i], 'tie')); put(close, 'sujecion', irons, null, 'iron'); put(close, 'brida', plates, null, 'plate'); rocks.forEach((l, i) => put(tiny, 'balasto' + i, l, null, 'rock')); grass.forEach((l, i) => put(close, 'hierba' + i, l, null, 'grass'))
            if(suelta) { this.loose(out, frame, s0, size, y, suelta, { x: mid.x, z: mid.z, group: g, far, close, tiny }); continue }
            const steel = reach('rail', s0, size), gravel = reach('bed', s0, size), rails = steel > 0.3 ? this.rails(frame, s0, steel) : null, bed = gravel > 0.3 ? this.bed(frame, s0, gravel) : null
            const chunk = { x: mid.x, z: mid.z, group: g, far, close, tiny }; this.chunks.push(chunk); out.chunks.push(chunk); lane.push({ x: mid.x, z: mid.z, rails, bed })
        }
        // carriles y balasto, de cuatro en cuatro tramos: son los que se ven de lejos
        for(let c = 0; c < lane.length; c += 4)
        {
            const list = lane.slice(c, c + 4), g = new THREE.Group(); g.position.y = y; this.group.add(g); const [rails] = ['rails', 'bed'].map(k => { const l = list.filter(q => q[k]); if(!l.length) return null; const mesh = new THREE.Mesh(mergeGeometries(l.map(q => q[k].geometry)), l[0][k].material); mesh.receiveShadow = true; g.add(mesh); return mesh })
            const lot = { list: list.map(q => ({ x: q.x, z: q.z })), group: g, rails }; this.lanes.push(lot); out.lanes.push(lot)
        }
        return out
    }
    // carriles y lecho de un trozo suelto: cada carril en su malla, y el lecho con el metro de obra en cada vértice
    loose(out, frame, s0, size, y, u, chunk)
    {
        this.chunks.push(chunk); out.chunks.push(chunk); const g = new THREE.Group(), f = frame(s0 + size / 2); g.position.y = y; this.group.add(g)
        for(const side of [-1, 1]) { const mesh = new THREE.Mesh(this.sweep(frame, s0, size, PROFILE.map(([a, b, t]) => [a + side * GAUGE / 2, b, t]), 1.2, 'shine'), this.mat.rail); mesh.receiveShadow = mesh.castShadow = true; mesh.frustumCulled = false; mesh.userData.live = true; g.add(mesh); out.rails.push({ mesh, s0, s1: s0 + size, x: f.x - f.tz * side * GAUGE / 2, z: f.z + f.tx * side * GAUGE / 2, rot: Math.atan2(f.tx, f.tz) }) }
        const bed = out.bed = this.bed(frame, s0, size), p = bed.geometry.attributes.position, at = new Float32Array(p.count), n = Math.max(1, Math.round(size / 1.2)); for(let i = 0; i < p.count; i++) at[i] = u(s0 + size * (Math.floor(i / 2) % (n + 1)) / n); bed.geometry.setAttribute('along', new THREE.BufferAttribute(at, 1)); g.add(bed)
        const lot = { list: [{ x: chunk.x, z: chunk.z }], group: g, rails: null }; this.lanes.push(lot); out.lanes.push(lot)
    }
    // levanta lo tendido por lay() y suelta su memoria (las piezas son compartidas)
    lift(laid)
    {
        for(const c of laid.chunks) { c.group.removeFromParent(); c.group.traverse(o => { if(o.isInstancedMesh) o.dispose() }) } for(const l of laid.lanes) { l.group.removeFromParent(); for(const o of l.group.children) o.geometry.dispose() }
        const a = new Set(laid.chunks), b = new Set(laid.lanes); this.chunks = this.chunks.filter(c => !a.has(c)); this.lanes = this.lanes.filter(l => !b.has(l))
    }

    sweep(frame, s0, size, points, every, extra)
    {
        const n = Math.max(1, Math.round(size / every)), position = [], normal = [], uvs = [], tag = [], index = []
        // cada tramo del perfil, con sus propias normales: aristas vivas
        for(let k = 0; k < points.length - 1; k++)
        {
            const a = points[k], b = points[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, base = position.length / 3
            for(let i = 0; i <= n; i++)
            {
                const s = s0 + size * i / n, f = frame(s)
                for(const p of [a, b]) { position.push(f.x - f.tz * p[0], p[1], f.z + f.tx * p[0]); normal.push(-f.tz * nx, ny, f.tx * nx); uvs.push((k + (p === b ? 1 : 0)) * 0.11, s * 0.7); tag.push(p[2]) }
                if(i) { const j = base + i * 2 - 2; index.push(j, j + 2, j + 1, j + 1, j + 2, j + 3) }
            }
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute(extra, new THREE.Float32BufferAttribute(tag, 1)); g.setIndex(index)
        return g
    }

    rails(frame, s0, size)
    {
        const g = mergeGeometries([-1, 1].map(side => this.sweep(frame, s0, size, PROFILE.map(([x, y, t]) => [x + side * GAUGE / 2, y, t]), 1.2, 'shine')))
        const mesh = new THREE.Mesh(g, this.mat.rail); mesh.receiveShadow = true; return mesh
    }

    bed(frame, s0, size)
    {
        const line = [[2.4, -0.03], [2.2, 0.018], [1.9, 0.07], [1.55, 0.118], [1.0, 0.124], [0.5, 0.122], [0, 0.118], [-0.5, 0.122], [-1.0, 0.124], [-1.55, 0.118], [-1.9, 0.07], [-2.2, 0.018], [-2.4, -0.03]].map(([x, y]) => [x, y, x])
        const mesh = new THREE.Mesh(this.sweep(frame, s0, size, line, 1.2, 'across'), this.mat.bed), p = mesh.geometry.attributes.position, t = mesh.geometry.attributes.uv; for(let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) * 0.62, p.getZ(i) * 0.62)
        mesh.receiveShadow = true; return mesh
    }

    // una pieza suelta (topera, palanca de cambio…)
    single(name, x, z, yaw, y = 0) { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; for(const p of this.part(name)) { const o = new THREE.Mesh(p.geometry, p.material); o.matrixAutoUpdate = false; o.matrix.copy(p.matrix); o.castShadow = o.receiveShadow = true; g.add(o) } this.group.add(g); return g }

    update(p)
    {
        for(const c of this.chunks)
        {
            const d = Math.hypot(p.x - c.x, p.z - c.z), near = d < 20 + 12 * this.detail, mid = d < 45 + 25 * this.detail
            if(c.group.visible !== (d < 170)) c.group.visible = d < 170
            if(c.near !== near) { c.near = near; for(const o of c.tiny) o.visible = near }
            if(c.mid !== mid) { c.mid = mid; for(const o of c.close) o.visible = mid }
            const ties = d < 90 + 80 * this.detail; if(c.ties !== ties) { c.ties = ties; for(const o of c.far) o.visible = ties }
        }
        for(const l of this.lanes ?? []) { let d = 1e9; for(const q of l.list) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z)); const seen = d < 330, cast = d < 45 + 25 * this.detail; if(l.group.visible !== seen) l.group.visible = seen; if(l.rails && l.rails.castShadow !== cast) l.rails.castShadow = cast }
    }
}
