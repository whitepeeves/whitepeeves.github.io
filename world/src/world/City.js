import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { texture } from 'three/tsl'
import { CITY } from '../config.js'
import { QUAY } from './island.js'
import { PLANS } from './houses.js'
import { cull } from './Chunks.js'
import { sheer } from './lod.js'
import { loadModel } from './glb.js'
import { dress, fromLibrary } from './materials.js'
import { placeLamps } from './Farolas.js'
import { signTexture } from './textures.js'
import { mulberry32 } from './shapes.js'
import { day } from './daylight.js'
import { Tranvia } from './Tranvia.js'
import { Puerto } from './Puerto.js'
import { townGlass, vanos } from './ventanas.js'
import { worn } from './desgaste.js'

// Iron Bay: la ciudad industrial del este (modelos en blender/build_ciudad.py). Una vuelta de calles adoquinadas por la que da
// vueltas el tranvía; dentro, la plaza, el mercado y las casas de pisos; al norte, la gran estación, donde se cruzan las dos
// líneas de tren; al este, las fábricas, y al sur, los almacenes y el muelle.
// La vuelta del tranvía: rectángulo de esquinas redondas. La calzada ocupa de 3 m hacia fuera a 5,6 m hacia dentro
export const LOOP = { x0: 702, x1: 848, z0: 16, z1: 80, r: 12 }
const OUT = 3, IN = 5.6, WALK = 3, KERB = 0.14, ISLA = !!globalThis.__ISLA
// en la isla enorme la gran estación se levanta sobre las vías del Ramal, al norte; de ella baja una avenida hasta la plaza
export const S = { x: CITY.x, tracks: ISLA ? -84.95 : -20.2, z: ISLA ? -62.15 : 2.6, floor: 0.56 }
const PI = Math.PI

// punto de la vuelta a s metros, con su tangente (en el sentido de las agujas del reloj visto en el mapa)
export function loopAt(s, o = 0)
{
    const { x0, x1, z0, z1, r } = LOOP, a = x1 - x0 - 2 * r, b = z1 - z0 - 2 * r, c = r * PI / 2, L = 2 * (a + b) + 4 * c
    let t = ((s % L) + L) % L
    const legs = [[x0 + r, z0, 1, 0, a], [x1 - r, z0 + r, -PI / 2, 0, c], [x1, z0 + r, 0, 1, b], [x1 - r, z1 - r, 0, 0, c], [x1 - r, z1, -1, 0, a], [x0 + r, z1 - r, PI / 2, 0, c], [x0, z1 - r, 0, -1, b], [x0 + r, z0 + r, PI, 0, c]]
    for(let k = 0; k < 8; k++)
    {
        const [x, z, p, q, l] = legs[k]; if(t > l) { t -= l; continue }
        if(k % 2) { const an = p + t / r, nx = Math.cos(an), nz = Math.sin(an); return { x: x + nx * (r + o), z: z + nz * (r + o), tx: -nz, tz: nx } }
        return { x: x + p * t + q * o, z: z + q * t - p * o, tx: p, tz: q }
    }
    return loopAt(0, o)
}
export const LAP = 2 * (LOOP.x1 - LOOP.x0 + LOOP.z1 - LOOP.z0 - 4 * LOOP.r) + 2 * PI * LOOP.r

// solares: [modelo, x, z, giro, oficio de abajo, el de arriba, rótulo, colores del rótulo]
const HOMES = ['alcoba_noble', 'salon_piso', 'alcoba', 'despacho_piso', 'alcoba_ninos', 'estudio', 'taller_costura']
export const LOTS = [
    // frente a la estación, al este de la plaza
    ['piso_piedra', 789, 29.6, PI, 'joyeria', 'salon_piso', 'RELOJERÍA'], ['piso_ladrillo', 799, 29.6, PI, 'botica', 'alcoba_noble', 'BOTICA'], ['piso_crema', 809, 29.6, PI, 'cafe', 'salon_piso', 'GRAN CAFÉ'], ['piso_alto', 819, 29.6, PI, 'libreria', 'estudio', 'LIBRERÍA'], ['piso_mirador', 829, 29.6, PI, 'sastreria', 'taller_costura', 'SASTRERÍA'],
    // calle de levante, frente a las fábricas
    ['piso_escalon', 834.4, 44.6, PI / 2, 'taberna', 'habitaciones', 'TABERNA DEL FOGONERO'], ['piso_alto', 834.4, 54.6, PI / 2, 'ferreteria', 'alcoba_ninos', 'FERRETERÍA'],
    // calle del puerto
    ['piso_mirador', 716, 66.4, 0, 'barberia', 'alcoba', 'BARBERÍA'], ['piso_ladrillo', 726, 66.4, 0, 'colmado', 'alcoba_ninos', 'ULTRAMARINOS'], ['piso_piedra', 736, 66.4, 0, 'oficina', 'despacho_piso', 'NAVIERA DE LEVANTE'], ['piso_escalon', 746, 66.4, 0, 'pescaderia', 'alcoba', 'PESCADERÍA'], ['piso_crema', 756, 66.4, 0, 'cafe', 'salon_piso', 'CASA DE COMIDAS'],
    ['piso_alto', 766, 66.4, 0, 'imprenta', 'estudio', 'EL ECO DE IRON BAY'], ['piso_ladrillo', 776, 66.4, 0, 'sombrereria', 'taller_costura', 'SOMBRERERÍA'], ['piso_mirador', 786, 66.4, 0, 'panaderia', 'alcoba_ninos', 'HORNO DE PAN'], ['piso_piedra', 796, 66.4, 0, 'musica_tienda', 'salon_piso', 'PIANOS Y MÚSICA'], ['piso_escalon', 806, 66.4, 0, 'colmado', 'alcoba', 'COLONIALES'], ['piso_crema', 816, 66.4, 0, 'telas', 'alcoba_noble', 'TEJIDOS'], ['piso_ladrillo', 826, 66.4, 0, 'taberna', 'habitaciones', 'LA SIRENA'],
    // poniente
    ['piso_alto', 715.6, 52, -PI / 2, 'medico', 'alcoba', 'CONSULTA'],
    ['hotel', 716.1, 36.4, PI / 2, 'vestibulo', 'suites', 'GRAN HOTEL'], ['banco', 777.4, 41, -PI / 2, 'banca', 'despacho', 'BANCO DE LA ISLA'],
    // el muelle
    ['almacen', 722, 92, PI, 'almacen_puerto', 'almacen_alto', 'TINGLADO Nº 1'], ['almacen', 744, 92, PI, 'almacen_puerto', 'almacen_alto', 'TINGLADO Nº 2'], ['almacen', 766, 92, PI, 'almacen_puerto', 'almacen_alto', 'TINGLADO Nº 3'], ['almacen', 806, 92, PI, 'almacen_puerto', 'almacen_alto', 'ADUANA'],
    // las fábricas
    ['fabrica', 861, 45, -PI / 2, 'hilatura', 'telares', 'HILATURAS IRON BAY'], ['central', 860.5, 73.6, -PI / 2, 'dinamos', null, null],
]

// árboles de la plaza, de los patios y de las aceras; los planta Vegetation con los del resto del mundo
export const CITY_TREES = [[727, 33, 'cherry'], [765, 33, 'cherry'], [727, 41, 'oak'], [765, 41, 'oak'], [800, 46, 'oak'], [812, 50, 'cherry'], [795, 54, 'oak'], [822, 47, 'cherry'], [789, 47, 'cherry'], [690.5, 22, 'oak'], [690.5, 40, 'oak'], [690.5, 58, 'cherry'], [690.5, 76, 'oak'], [792, 5, 'cherry'], [804, 4.4, 'oak'], [818, 5, 'cherry'], [832, 4.8, 'oak']].map(([x, z, kind], i) => ({ x, z, kind, rand: (i * 0.37) % 1 }))

export class City
{
    constructor({ scene, colliders, assets, interiors, vapour, railway })
    {
        Object.assign(this, { scene, colliders, assets, interiors, vapour, railway }); this.rand = mulberry32(1893); this.R = (a, b) => a + this.rand() * (b - a)
        this.lamps = []; this.ready = false
        if(!ISLA) { this.ground(); this.wharf(); this.lights() }
    }

    // ── calles ──
    ground()
    {
        const { scene, colliders } = this, adoquin = fromLibrary('adoquin'), losa = fromLibrary('losa'), kerb = fromLibrary('sillar', { color: '#d8cfbe' }), steel = new THREE.MeshStandardNodeMaterial({ color: '#a7a6a2', metalness: 0.85, roughness: 0.34 }), dark = new THREE.MeshStandardNodeMaterial({ color: '#17161a', roughness: 1 })
        this.pavers = adoquin; const group = this.streets = new THREE.Group(); scene.add(group)
        // cinta entre dos distancias al eje de la vía; y puede variar de un borde a otro
        const strip = (a, b, ya, yb, scale, step = 2) =>
        {
            const n = Math.round(LAP / step), pos = [], uv = [], ix = [], nor = []; let run = 0
            for(let i = 0; i <= n; i++)
            {
                const p = loopAt(i / n * LAP, a), q = loopAt(i / n * LAP, b); pos.push(p.x, ya, p.z, q.x, yb, q.z)
                const flat = Math.abs(b - a) > 1e-3; uv.push(flat ? p.x * scale : run, flat ? p.z * scale : 0, flat ? q.x * scale : run, flat ? q.z * scale : Math.abs(yb - ya) * scale); run += LAP / n * scale
                const v = flat ? [0, 1, 0] : [p.tz * Math.sign(yb - ya) * (a > 0 ? 1 : -1), 0, -p.tx * Math.sign(yb - ya) * (a > 0 ? 1 : -1)]; nor.push(...v, ...v)
                if(i) { const k = i * 2; b > a ? ix.push(k - 2, k, k - 1, k - 1, k, k + 1) : ix.push(k - 2, k - 1, k, k - 1, k + 1, k) }
            }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g
        }
        const rect = (x0, x1, z0, z1, y, scale) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) / 6), Math.ceil((z1 - z0) / 1.5)).rotateX(-PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const p = g.attributes.position, u = g.attributes.uv; for(let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * scale, p.getZ(i) * scale); return g }
        const add = (geometries, material) => { for(const m of [material]) m.side = THREE.DoubleSide; const mesh = new THREE.Mesh(mergeGeometries(geometries), material); mesh.receiveShadow = true; group.add(mesh); return mesh }
        const I = -IN, O = OUT, wi = -IN - WALK, wo = OUT + WALK
        // calzada con el centro algo abombado, calles que salen y explanadas
        add([strip(O, 0.95, 0.02, 0.045, 0.42), strip(0.95, -0.95, 0.045, 0.045, 0.42), strip(-0.95, I, 0.045, 0.02, 0.42),
            rect(690, 700, 27, 33, 0.018, 0.42), rect(LOOP.x1 + O, 900, 25.8, 28.4, 0.018, 0.42), rect(LOOP.x1 + O, 892, 61.6, 63, 0.018, 0.42), rect(LOOP.x1 + O - 1, 890, 8, 25.8, 0.016, 0.42), rect(777, 795, 84, QUAY.z - 1, 0.018, 0.42), rect(QUAY.x0 + 4, 850, 98.6, QUAY.z - 1, 0.02, 0.42), rect(696, 712, 86, 98.8, 0.018, 0.42), rect(815, 850, 86, 98.8, 0.018, 0.42), ...ISLA ? [rect(744.6, 756.4, -47, 10, 0.018, 0.42), rect(722, 780, -55.9, -47, 0.018, 0.42)] : []], adoquin)
        // aceras
        const inner = [LOOP.x0 - I, LOOP.x1 + I, LOOP.z0 - I, LOOP.z1 + I]
        add([strip(I, wi, KERB, KERB, 0.36), strip(O, wo, KERB, KERB, 0.36), rect(721.6, 771.8, LOOP.z0 - wi - 0.05, 61.2, KERB - 0.004, 0.36), rect(708, 784, 8.6, LOOP.z0 - wo + 0.02, KERB - 0.004, 0.36), rect(783, 846, 4, LOOP.z0 - wo + 0.02, KERB - 0.004, 0.36)], losa)
        add([strip(I, I, 0, KERB, 0.5), strip(I, I - 0.24, KERB + 0.006, KERB + 0.006, 0.5), strip(O, O, KERB, 0, 0.5), strip(O, O + 0.24, KERB + 0.006, KERB + 0.006, 0.5), strip(wo, wo, 0, KERB, 0.5)], kerb)
        // carriles de garganta, a ras de adoquín
        add([-0.75, 0.75].flatMap(x => [strip(x + 0.035, x - 0.035, 0.052, 0.052, 1)]), steel).receiveShadow = true
        add([-0.75, 0.75].flatMap(x => [strip(x - 0.035 * Math.sign(x), x - 0.085 * Math.sign(x), 0.05, 0.05, 1)]), dark)
        // patios de tierra apisonada: el propio terreno. Lo que se pisa:
        const pad = (x0, x1, z0, z1, top = KERB) => colliders.boxes.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2, hd: (z1 - z0) / 2, rot: 0, h: 0, top })
        const [a, b, c, d] = inner; pad(a, b, c + 4, d - 4); pad(a + 4, b - 4, c, c + 4); pad(a + 4, b - 4, d - 4, d); this.block = inner
        pad(LOOP.x0 + 6, LOOP.x1 - 6, 8.6, LOOP.z0 - O); pad(LOOP.x0 + 6, LOOP.x1 - 6, LOOP.z1 + O, LOOP.z1 + wo); pad(LOOP.x0 - wo, LOOP.x0 - O, LOOP.z0 + 6, LOOP.z1 - 6); pad(LOOP.x1 + O, LOOP.x1 + wo, LOOP.z0 + 6, LOOP.z1 - 6)
        for(let k = 0; k < 4; k++) for(let i = 0; i < 6; i++)
        {
            // esquinas de la acera de fuera, a trozos
            const s = [LOOP.x1 - LOOP.x0 - 2 * LOOP.r, 0, 0, 0], t = (i + 0.5) / 6 * LOOP.r * PI / 2, at = [s[0], s[0] + LOOP.r * PI / 2 + LOOP.z1 - LOOP.z0 - 2 * LOOP.r, 2 * s[0] + LOOP.r * PI + LOOP.z1 - LOOP.z0 - 2 * LOOP.r, 2 * s[0] + LOOP.r * PI * 1.5 + 2 * (LOOP.z1 - LOOP.z0 - 2 * LOOP.r)][k] + t
            const p = loopAt(at, O + WALK / 2); colliders.boxes.push({ x: p.x, z: p.z, hw: 2.6, hd: WALK / 2, rot: Math.atan2(-p.tz, p.tx), h: 0, top: KERB })
        }
        cull([{ x: 720, z: 40 }, { x: 860, z: 40 }], [group], 380)
    }

    // ── muelle: muro de sillería con su coronación, norays, defensas y escalas ──
    wharf()
    {
        const { scene, colliders } = this, wall = fromLibrary('sillar', { color: '#b9b2a6' }), cope = fromLibrary('losa', { color: '#d9d2c4' }), g = new THREE.Group(), L = QUAY.x1 - QUAY.x0, x = (QUAY.x0 + QUAY.x1) / 2; scene.add(g)
        const box = (m, w, h, d, X, Y, Z, k = 0.4) => { const q = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 1.5), 1, Math.ceil(d / 3)), u = q.attributes.uv, n = q.attributes.normal, p = q.attributes.position; for(let i = 0; i < u.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5, ay = Math.abs(n.getY(i)) > 0.5; u.setXY(i, (ax ? p.getZ(i) : p.getX(i)) * k, (ay ? p.getZ(i) : p.getY(i)) * k) } const o = new THREE.Mesh(q, m); o.position.set(X, Y, Z); o.castShadow = o.receiveShadow = true; g.add(o); return o }
        box(wall, L + 1, 5.6, 2.6, x, -2.62, QUAY.z + 0.1); box(cope, L + 1.3, 0.24, 1.5, x, 0.16, QUAY.z + 0.75)
        box(wall, 2.4, 5.6, 26, QUAY.x1 + 0.4, -2.62, QUAY.z + 12); box(cope, 2.8, 0.24, 26.4, QUAY.x1 + 0.4, 0.16, QUAY.z + 12) // espigón
        colliders.boxes.push({ x, z: QUAY.z + 0.1, hw: L / 2 + 0.6, hd: 1.4, rot: 0, h: 0, top: 0.28 }, { x: QUAY.x1 + 0.4, z: QUAY.z + 12, hw: 1.4, hd: 13.2, rot: 0, h: 0, top: 0.28 })
        const wood = fromLibrary('beam'); for(let i = 0; i < 22; i++) box(wood, 0.34, 3.4, 0.3, QUAY.x0 + 3 + i * (L - 6) / 21, -1.35, QUAY.z + 1.52, 0.8)
        cull([{ x: QUAY.x0, z: QUAY.z }, { x: QUAY.x1, z: QUAY.z }], [g], 380); this.quay = g
    }

    // farolas de la vuelta, de la plaza y del muelle
    lights(toca = () => true)
    {
        const posts = [], n = 20
        for(let i = 0; i < n; i++) { const p = loopAt((i + 0.5) / n * LAP, -IN - 0.55); posts.push({ x: p.x, z: p.z, y: KERB, turn: Math.atan2(p.tx, p.tz) }) }
        for(const [x, z] of [[734, 30], [758, 30], [734, 39], [758, 39], [715, 104], [745, 104], [775, 104], [805, 104], [833, 104], [854, 27], [880, 27], [790, 8.2], [815, 8.2], [838, 8.2]]) posts.push({ x, z, y: z < 60 && x < 800 ? KERB : 0 })
        const mios = posts.filter(toca); this.lamps.push(...placeLamps(this.scene, mios)); this.posted = this.lamps.length; for(const p of mios) this.colliders.circles.push({ x: p.x, z: p.z, r: 0.2 })
    }

    // ── los edificios, cuando llega el modelo ──
    // los modelos, y con qué se colocan
    prepara() { return this.modelos ??= this.trae() }
    async trae()
    {
        const { scene: pieces } = await loadModel('ciudad')
        pieces.updateMatrixWorld(true); this.materials(pieces); this.pieces = pieces
        const get = name => { const o = pieces.getObjectByName(name); if(!o) throw new Error('ciudad: falta ' + name); const c = o.clone(true); c.updateMatrix(); return c }
        this.get = get
        this.place = (name, x, z, ry = 0, { y = 0, distance = 300, s = 1, solid = null } = {}) =>
        {
            const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); g.add(get(name)); this.scene.add(g); g.updateMatrixWorld(true)
            if(solid) this.solid(g, 0, 0, ...solid); if(distance) cull([{ x, z }], [g], distance); return g
        }
    }
    async load()
    {
        await this.prepara(); const { scene } = this
        const pause = () => new Promise(r => setTimeout(r, 0))
        for(const lot of LOTS) { this.build(lot); await pause() }
        this.station(); await pause(); this.square(); this.works(); this.catenary(); await pause()
        this.daylight.spots.push(...this.lamps.slice(this.posted)); this.tram = new Tranvia({ city: this, scene, colliders: this.colliders }); await pause(); this.fromLibrary = fromLibrary; this.merge = mergeGeometries; const port = new Puerto(this); await port.load().catch(e => console.warn('puerto', e)); this.port = port; this.animals?.tether(port.horses ?? []); scene.traverse(o => { if(o.isMesh && o.material === this.swap.window_glow) vanos(o.geometry) }); this.ready = true
    }

    materials(root)
    {
        // cristales: de día, oscuros y con reflejo; de noche se encienden unas ventanas sí y otras no
        if(this.swap) return this.dress(root)
        const glass = townGlass(new THREE.MeshStandardNodeMaterial({ name: 'window_glow' }))
        const pane = new THREE.MeshStandardNodeMaterial({ color: '#cfdadb', roughness: 0.08, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide, name: 'vidrio' })
        const flame = new THREE.MeshStandardNodeMaterial({ color: '#fff0cc', emissive: new THREE.Color('#ffb45a'), emissiveIntensity: 0.4, name: 'llama' }); this.daylight.glow(flame, 0.35, 3.2)
        const loza = new THREE.MeshStandardNodeMaterial({ color: '#f3efe4', roughness: 0.25, vertexColors: true, name: 'loza' }); this.swap = { window_glow: glass, vidrio: pane, llama: flame, loza }; this.seen = new Map(); this.dress(root)
    }
    dress(root)
    {
        const { swap, seen } = this
        const owner = o => { while(o.parent && o.parent !== root) o = o.parent; return o.name }
        root.traverse(o =>
        {
            if(!o.isMesh) return; if(o.material.name.startsWith('window_glow')) vanos(o.geometry)
            if(/piso|hotel|banco|almacen|fabrica|central|estacion|mercado|cochera|nave|pasarela|tranvia$/.test(owner(o)) && o.geometry.index && !/brass/.test(o.material.name)) sheer(o.geometry, 0.42, o.matrixWorld.getMaxScaleOnAxis()); const name = o.material.name.replace(/\.\d+$/, '')
            if(!seen.has(name))
            {
                if(swap[name]) seen.set(name, swap[name])
                else { const m = dress(o.material); m.name = name; m.vertexColors = true; if(/sillar|losa|ladrillo|sheet|canvas|chapa|pizarra|rooftile/.test(name)) m.side = THREE.DoubleSide; if(name === 'st_brass') { m.metalness = 0.8; m.roughness = 0.6 } seen.set(name, m) }
            }
            o.material = seen.get(name); o.castShadow = !swap[name] || name === 'loza'; o.receiveShadow = name !== 'llama'; if(name === 'vidrio') o.renderOrder = 4
        })
    }

    // el mismo material de un mueble, pero al aire libre
    outdoor(m) { const name = m.name; if(this.swap[name]) return this.swap[name]; if(!this.seen.has(name)) { const o = fromLibrary(name); o.name = name; o.vertexColors = true; this.seen.set(name, o) } return this.seen.get(name) }

    solid(g, x, z, hw, hd, extra = {}) { const v = new THREE.Vector3(x, 0, z).applyMatrix4(g.matrixWorld), b = { x: v.x, z: v.z, hw, hd, rot: g.rotation.y, h: 12, ...extra }; this.colliders.boxes.push(b); return b }

    build([id, x, z, rot, below, above, sign])
    {
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.add(this.get(id)); this.scene.add(g); g.updateMatrixWorld(true)
        const plan = PLANS[id], vida = above ? [below, above] : [below]
        // el nombre de la clave es el del modelo: las casas iguales comparten el recorte
        this.interiors.adopt('ciudad:' + id, g, g.children[0], [{ plan, toHouse: g.children[0].matrix.clone(), x, y: 0, z, rot, vida }])
        if(id === 'fabrica') { this.solid(g, 0, -17, 16, 10); this.solid(g, -10, 7.8, 2.1, 0.55, { h: 0, top: 0.2 }) }
        if(id === 'banco') { for(const [u, v, a, b, t] of [[0, 6.5, 4.3, 1.5, 0.16], [0, 6.42, 4.05, 1.34, 0.32], [0, 6.34, 3.8, 1.18, 0.48]]) this.solid(g, u, v, a, b, { h: 0, top: t }); for(const u of [-3.3, -1.35, 1.35, 3.3]) { const p = new THREE.Vector3(u, 0, 7.15).applyMatrix4(g.matrixWorld); this.colliders.circles.push({ x: p.x, z: p.z, r: 0.42 }) } }
        if(id === 'hotel') for(const u of [-1.65, 1.65]) { const p = new THREE.Vector3(u, 0, 7.25).applyMatrix4(g.matrixWorld); this.colliders.circles.push({ x: p.x, z: p.z, r: 0.16 }) }
        // humo de las chimeneas
        const smoke = { piso_ladrillo: [-4.65, 13.7, -1], piso_crema: [3.4, 14, -2], piso_alto: [-3.4, 14.9, -2], piso_mirador: [-3.2, 14.6, -1.6], piso_escalon: [2.6, 14.2, -1.5], piso_piedra: [-4.65, 14.4, -1], hotel: [-7.6, 16.4, -1.5] }[id]; if(smoke) this.vapour.chimney(g, ...smoke, { far: 150 })
        if(sign) this.sign(g, id, sign)
        cull([{ x, z }], [g], 420)
    }

    sign(g, id, text)
    {
        const spot = { hotel: [0, 3.28, 5.94 + 1.93, 3.2, 0.5], banco: [0, 7.5, 7.71, 6.6, 0.42], almacen: [0, 4.36, 6.13, 6, 0.46], fabrica: [2, 12.95, 7.02, 14, 0.62] }[id] ?? [0, 2.98, 5.17, Math.min(7.6, 1.6 + text.length * 0.42), 0.44], [x, y, z, w, h] = spot
        const tones = id === 'banco' ? ['#e9dfc9', '#3a2c20'] : [['#1f3d33', '#f0d9a0'], ['#3a1c1a', '#f3dfb0'], ['#22303f', '#f0dcae'], ['#2c2218', '#e8c878']][Math.floor(this.rand() * 4)]
        const map = signTexture(text, { width: 1024, height: Math.max(48, Math.round(1024 * h / w)), bg: tones[0], fg: tones[1], font: `${Math.round(1024 * h / w * 0.66)}px Rye, Georgia, serif` }), m = new THREE.MeshStandardNodeMaterial({ map, roughness: 0.6 }); m.colorNode = worn(texture(map).rgb, 'pwood', 1.2)
        m.emissiveMap = map; m.emissive = new THREE.Color('#ffd9a0'); m.emissiveIntensity = 0; this.daylight.glow(m, 0, 0.42)
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), [this.edge ??= fromLibrary('beam'), this.edge, this.edge, this.edge, m, this.edge]); o.position.set(x, y, z); o.castShadow = true; g.add(o)
    }

    // ── la gran estación: edificio, tres andenes bajo la nave, pasarela ──
    station()
    {
        const { colliders, place } = this, x = S.x, T = S.tracks, F = S.floor
        const g = place('estacion', x, S.z, 0, { distance: 700 })
        const entry = (id, u) => ({ plan: PLANS[id], toHouse: new THREE.Matrix4().makeTranslation(-u, 0, 0).multiply(g.children[0].matrix), x: x + u, y: 0, z: S.z, rot: 0, vida: [id] })
        this.interiors.adopt('ciudad:estacion', g, g.children[0], [entry('cantina', -24.5), entry('espera', 22)])
        // pilares del vestíbulo, taquillas y tablón
        for(const s of [-1, 1]) { for(const u of [-8.7, -2.8, 2.8, 8.7]) this.solid(g, u, s * 5.8, Math.abs(u) > 5 ? 1.3 : 1.0, 0.72, { h: 12 }); this.solid(g, s * 9.8, 0, 0.3, 5.8) }
        for(const v of [-3.1, 0, 3.1]) this.solid(g, -8.98, v, 0.62, 1.42, { h: 0, top: 1.74 })
        this.solid(g, -12.6, 3.55, 2.55, 2.55, { h: 26 })
        const clock = (gx, y, gz, ry, r) => { const h = new THREE.Group(); h.position.set(gx, y, gz); h.rotation.y = ry; const ink = this.ink ??= new THREE.MeshStandardNodeMaterial({ color: '#15110d', roughness: 0.5 }), hand = (w, l) => { const b = new THREE.BoxGeometry(w, l * 1.18, 0.02); b.translate(0, l * 0.41, 0); return new THREE.Mesh(b, ink) }, a = hand(r * 0.09, r * 0.52), b = hand(r * 0.055, r * 0.82); b.position.z = 0.025; h.add(a, b); this.scene.add(h); (this.clocks ??= []).push({ h, a, b, x: gx, z: gz }) }
        for(let i = 0; i < 4; i++) { const a = i * PI / 2; clock(x - 12.6 + Math.sin(a) * 2.63, 22.1, S.z + 3.55 + Math.cos(a) * 2.63, a, 1.5) }
        for(const s of [-1, 1]) { clock(x, 16.3, S.z + s * 6.32, s > 0 ? 0 : PI, 0.62); clock(x + 5.5 + s * 44.18, 10.9, T, s * PI / 2, 1.05) }

        const N = x + 5.5; place('nave', N, T, 0, { distance: 700 }).traverse(o => { if(o.isMesh) o.userData.shelter = true }); place('andenes', x, T, 0, { distance: 260 }); const bridge = place('pasarela', x + 33, T, 0, { distance: 330 })
        for(let i = 0; i < 9; i++) for(const s of [-1, 1]) colliders.boxes.push({ x: N - 44 + i * 11, z: T + s * 17.2, hw: 0.5, hd: 0.5, rot: 0, h: 7 })
        colliders.boxes.push({ x, z: T - 17.4, hw: 44, hd: 0.12, rot: 0, h: 0, base: 0 }) // valla del fondo
        // pasarela: peldaños, tablero y barandillas
        const Y = 5.6, n = 24, run = 6.6, steps = [14.2, 2.2, -13.6]
        for(const v of steps)
        {
            for(let i = 0; i < n; i++) this.solid(bridge, -1.1 - run + (i + 0.5) * run / n, v, run / n / 2 + 0.01, 0.8, { h: 0, top: F + (i + 1) * (Y - F) / n, stair: true, base: F + (i + 1) * (Y - F) / n - 0.3, head: 1.5 })
            for(const s of [-1, 1]) for(let i = 0; i < 6; i++) this.solid(bridge, -1.1 - run + (i + 0.5) * run / 6, v + s * 0.86, run / 12, 0.05, { h: 0, base: F + i * (Y - F) / 6 - 0.1, top: F + (i + 1) * (Y - F) / 6 + 1.1, stair: true })
            for(const u of [-0.95, 0.95]) { const p = new THREE.Vector3(u, 0, v + (v < 14 ? 1.05 : -1.1)).applyMatrix4(bridge.matrixWorld); colliders.circles.push({ x: p.x, z: p.z, r: 0.2 }) }
        }
        this.solid(bridge, 0, 0.6, 1.12, 15.6, { h: 0, top: Y, base: Y - 0.4, stair: true }); this.solid(bridge, 1.14, 0.6, 0.05, 15.6, { h: 0, base: Y - 0.1, top: Y + 1.1, stair: true }); for(const v of [-15, 16.2]) this.solid(bridge, 0, v, 1.1, 0.05, { h: 0, base: Y - 0.1, top: Y + 1.1, stair: true })
        let last = -15; for(const v of [...steps].sort((a, b) => a - b).concat(17.05)) { const a = last, b = v - 0.85; if(b - a > 0.1) this.solid(bridge, -1.14, (a + b) / 2, 0.05, (b - a) / 2, { h: 0, base: Y - 0.1, top: Y + 1.1, stair: true }); last = v + 0.85 }

        // mobiliario de los andenes
        const spots = [[13.7, [-30, -14, 14]], [2.2, [-34, -18, 0, 14]], [-13.6, [-30, -12, 8, 20]]], lamp = [], P = this.pieces
        for(const [v, list] of spots) for(const u of list) for(const s of v === 2.2 ? [-1, 1] : [1]) { const turn = v > 10 ? PI : v < -10 ? 0 : s > 0 ? 0 : PI, dz = v === 2.2 ? s * 0.36 : 0; this.bench(x + u, T + v + dz, turn, F) }
        for(let i = 0; i < 8; i++) for(const v of [13.7, 2.2, -13.6]) lamp.push([x - 38.5 + i * 11, v])
        for(const [X, v] of lamp) { const o = place('lampara_colgante', X, T + v, 0, { y: this.arch(v) - 4.2, distance: 150 }); const rod = new THREE.Mesh(this.rod ??= new THREE.CylinderGeometry(0.012, 0.012, 4.3, 5).translate(0, 2.1, 0), this.ink); o.add(rod); this.lamps.push({ x: X, y: this.arch(v) - 5.3, z: T + v }) }
        for(const [u, v] of [[-22, 13.4], [22, 13.4], [-26, 2.2], [8, 2.2], [-20, -13.6], [14, -13.6]]) { const y = 5.4; place('reloj_colgante', x + u, T + v, PI / 2, { y, distance: 110 }); const rod = new THREE.Mesh(this.rod2 ??= new THREE.CylinderGeometry(0.016, 0.016, 8, 5).translate(0, 4, 0), this.ink); rod.position.set(x + u, y, T + v); rod.scale.y = (this.arch(v) - 0.9 - y) / 8; this.scene.add(rod); for(const s of [-1, 1]) clock(x + u + s * 0.142, y - 1.65, T + v, s * PI / 2, 0.36) }
        // rótulos de andén
        const board = signTexture('IRON BAY', { width: 768, height: 192, font: '100px Rye, Georgia, serif', bg: '#1f3d33', fg: '#f3e2b4' }), face = new THREE.MeshStandardNodeMaterial({ map: board, roughness: 0.7 }), edge = this.edge ??= fromLibrary('beam')
        for(const [v, s] of [[16.6, -1], [2.2, 1], [2.2, -1], [-16.3, 1]]) for(const u of [-24, 5, 27].map(q => q + (v === 2.2 ? 4 : 0))) { const o = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.62, 0.07), [edge, edge, edge, edge, face, edge]); o.position.set(x + u, F + 2.3, T + v + s * 0.05); o.rotation.y = s > 0 ? 0 : PI; o.castShadow = true; this.scene.add(o); for(const q of [-1.1, 1.1]) { const l = new THREE.Mesh(this.post2 ??= new THREE.CylinderGeometry(0.04, 0.05, 2.7, 8), this.ink); l.position.set(x + u + q, F + 1.3, T + v); this.scene.add(l); colliders.circles.push({ x: x + u + q, z: T + v, r: 0.08 }) } cull([{ x: x + u, z: T + v }], [o], 120) }
        void P
    }
    arch(v) { return 6 + 8.55 * Math.sqrt(Math.max(0, 1 - (v / 16.35) ** 2)) }
    bench(x, z, turn, y = 0) { const g = this.place('asiento', x, z, turn, { y, distance: 90 }); this.solid(g, 0, -0.02, 0.95, 0.3, { h: 0, top: y + 0.48 }); for(const u of [-0.5, 0.5]) { const p = new THREE.Vector3(u, 0, 0.05).applyMatrix4(g.matrixWorld); this.colliders.seats.push({ x: p.x, y: y + 0.485, z: p.z, rot: turn, ahead: 0.6 }) } return g }

    // andenes, vestíbulo y escalinatas
    floorAt(x, z)
    {
        if(ISLA && !this.nave) return null; const u = x - S.x, v = z - S.tracks, w = z - S.z, F = S.floor
        if(Math.abs(u) > 48 || v < -17.4 || w > 9) return null
        if(Math.abs(u) < 42.7 && ((v > 10.2 && v < 17.4) || (v > -1.8 && v < 6.2) || (v > -16.9 && v < -10.3))) return Math.abs(u) < 42 ? F : F - (Math.abs(u) - 42) / 0.7 * 0.24
        if(Math.abs(u) < 9.6)
        {
            if(w > -6.4 && w < 6.3) return F
            // cuatro peldaños a la calle
            if(w >= 6.3 && w < 7.1) return Math.max(KERB, F - Math.ceil((w - 6.3) / 0.2) * 0.14)
        }
        if(Math.abs(Math.abs(u) - 22) < 14.2 && w > -6 && w < -5.7) return F
        return null
    }

    // ── la plaza: fuente, quiosco, bancos y árboles; el mercado cierra el lado sur ──
    square()
    {
        const { place, colliders } = this
        place('fuente', 746, 33.5, 0, { y: KERB }); colliders.circles.push({ x: 746, z: 33.5, r: 3.65, top: KERB + 0.98 }, { x: 746, z: 33.5, r: 4.4, top: KERB + 0.16 }, { x: 746, z: 33.5, r: 0.8 }); this.fountain = { x: 746, y: KERB + 3.5, z: 33.5 }
        for(const [x, z] of [[731, 26.6], [761, 26.6]]) { place('quiosco', x, z, 0, { y: KERB }); colliders.circles.push({ x, z, r: 1.45 }) }
        for(const [x, z, t] of [[740, 33.5, -PI / 2], [752, 33.5, PI / 2], [746, 39.4, 0], [738, 27.5, PI], [754, 27.5, PI], [736, 40, 0], [756, 40, 0]]) this.bench(x, z, t + (z > 38 ? PI : 0) * 0, KERB)
        const g = place('mercado', 746, 51.4, 0, { y: KERB, distance: 380 })
        for(let i = 0; i < 7; i++) for(const s of [-1, 1]) this.solid(g, -12.6 + i * 25.2 / 6, s * 7.1, 0.27, 0.27, { h: 5 })
        for(let i = 0; i < 6; i++) for(const s of [-1, 1]) this.solid(g, -10 + i * 4, s * 3.5, 1.35, 0.72, { h: 0, top: KERB + 1.15 })
        if(!ISLA) for(const { x, z } of CITY_TREES) colliders.circles.push({ x, z, r: 0.3 })
    }

    // ── fábricas, gas, cocheras y muelle ──
    works(parte = null)
    {
        const { place, colliders, vapour } = this, toca = (k) => !parte || parte === k
        for(const [x, z, k] of [[892, 28.5, 1], [879, 68, 0.86], [879, 79, 0.86]].filter(q => toca(q[1] < 40 ? 'fabrica' : 'central'))) { const g = place('chimenea_fabrica', x, z, 0, { s: k, distance: 900 }); colliders.boxes.push({ x, z, hw: 2 * k, hd: 2 * k, rot: 0, h: 20 }); vapour.chimney(g, 0, 31.6, 0, { big: 2.6, far: 420 }) }
        if(toca('fabrica')) { place('gasometro', 897, 53, 0, { distance: 500 }); colliders.circles.push({ x: 897, z: 53, r: 7.5 }) }
        if(toca('tranvia')) { const depot = place('cochera', 866.4, 17, -PI / 2, { distance: 420 }); for(const u of [-8.3, 0, 8.3]) this.solid(depot, u, 9.85, u ? 0.7 : 2.6, 0.18, { h: 8 }); for(const s of [-1, 1]) this.solid(depot, s * 8.85, 0, 0.2, 10, { h: 8 }); this.solid(depot, 0, -9.85, 9, 0.2, { h: 8 }); this.depot = depot }
        if(toca('muelle')) for(const [x, t] of [[733.5, 0], [785.5, 0]]) { const g = place('grua', x, 104.6, t, { distance: 420 }); colliders.boxes.push({ x, z: 104.6, hw: 1.75, hd: 1.75, rot: 0, h: 6 }); void g }
        if(toca('muelle')) for(let i = 0; i < 9; i++) { const x = QUAY.x0 + 8 + i * 15; place('noray', x, QUAY.z + 0.5, 0, { y: 0.27, distance: 120 }); colliders.circles.push({ x, z: QUAY.z + 0.5, r: 0.24, top: 0.94 }) }
        if(!toca('central')) return
        // carbón junto a la central y bultos por el muelle
        const coal = fromLibrary('rock', { color: '#2a2a2e' }), heap = (x, z, r, h) => { const g = new THREE.ConeGeometry(r, h, 26, 7), p = g.attributes.position; for(let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i), c = p.getY(i); if(c > -h / 2 + 0.01) p.setXYZ(i, a * (1 + Math.sin(b * 5 + c * 9) * 0.05), c + Math.sin(a * 7 + b * 6) * 0.12, b * (1 + Math.cos(a * 6) * 0.05)) } g.computeVertexNormals(); const u = g.attributes.uv; for(let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) * 0.5, p.getZ(i) * 0.5); const m = new THREE.Mesh(g, coal); m.position.set(x, h / 2 - 0.05, z); m.castShadow = m.receiveShadow = true; this.scene.add(m); cull([{ x, z }], [m], 200); colliders.circles.push({ x, z, r: r * 0.8, top: h * 0.4 }) }
        heap(888, 72, 3.4, 2.3); heap(893, 77, 2.8, 1.9); heap(889, 82, 3, 2)
    }

    // ── postes y línea aérea ──
    catenary()
    {
        const n = 20, wire = [], Y = 5.64, ink = this.ink
        for(let i = 0; i < n; i++)
        {
            const s = i / n * LAP, p = loopAt(s, OUT + 0.42), turn = Math.atan2(-p.tz * -1, -p.tx * 1) // la ménsula mira a la vía
            const q = loopAt(s, 0), ry = Math.atan2(q.x - p.x, q.z - p.z); void turn
            const g = this.place('poste', p.x, p.z, ry, { y: KERB, distance: 260 }); g.scale.z = Math.hypot(q.x - p.x, q.z - p.z) / 3.05; this.colliders.circles.push({ x: p.x, z: p.z, r: 0.22 })
        }
        const m = 160; for(let i = 0; i <= m; i++) { const s = i / m * LAP, p = loopAt(s), t = (i / m * n) % 1; wire.push(new THREE.Vector3(p.x, Y + KERB - Math.sin(t * PI) * 0.07, p.z)) }
        const curve = new THREE.CatmullRomCurve3(wire.slice(0, -1), true), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 480, 0.011, 5, true), new THREE.MeshStandardNodeMaterial({ color: '#7a5236', metalness: 0.7, roughness: 0.45 })); this.scene.add(tube); cull([{ x: LOOP.x0, z: LOOP.z0 }, { x: LOOP.x1, z: LOOP.z1 }], [tube], 260)
        this.wire = s => { const t = (((s / LAP * n) % 1) + 1) % 1; return Y + KERB - Math.sin(t * PI) * 0.07 }
        // cables de la central a la línea: tres hilos que cuelgan de la fachada al primer poste
        const line = []; for(const z of [-8, -7.2, -6.4]) { const a = new THREE.Vector3(854.3, 9.2, 73.6 - z), b = new THREE.Vector3(851.4, 6.4, 62 + z * 0.1); for(let i = 0; i < 12; i++) for(const t of [i / 12, (i + 1) / 12]) line.push(new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - Math.sin(t * PI) * 0.6)) }
        this.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(line), new THREE.LineBasicNodeMaterial({ color: '#1b1a1c' }))); void ink
    }

    update(dt, elapsed, player)
    {
        if(!this.ready) return
        const p = player.position, near = Math.abs(p.x - 790) < 330 && Math.abs(p.z - 40) < 330
        if(near) for(const c of this.clocks ?? []) { const h = this.hour ?? 12, on = Math.hypot(c.x - p.x, c.z - p.z) < 220; c.h.visible = on; if(on) { const m = h % 1; c.b.rotation.z = -Math.floor(m * 60) / 60 * PI * 2; c.a.rotation.z = -(h % 12) / 12 * PI * 2 } }
        else for(const c of this.clocks ?? []) c.h.visible = false
        this.tram?.update(dt, elapsed, player, near); this.port?.update(elapsed, near)
        // la fuente
        if(!this.fountain) return; const f = this.fountain, d = Math.hypot(p.x - f.x, p.z - f.z)
        if(d < 60 && (this.drip = (this.drip ?? 0) - dt) < 0) { this.drip = 0.07; const a = Math.random() * 6.28; this.vapour.emit(f.x, f.y + 0.5, f.z, Math.cos(a) * 0.8, 1.5, Math.sin(a) * 0.8, { life: 0.9, size: 0.09, grow: 1.6, alpha: 0.5, tone: 1.1, drag: 0.2, rise: -5.5, fade: 0.6 }) }
    }
}
