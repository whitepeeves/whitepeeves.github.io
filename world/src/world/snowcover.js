import * as THREE from 'three/webgpu'
import { If, uv, texture, vec2, vec3, float, mix, smoothstep, positionWorld, modelWorldMatrix, normalWorldGeometry, faceDirection, sin, step, diffuseContribution, roughness, metalness } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { SAND } from './coast.js'
import { pelado } from './pelado.js'
import { NUEVA } from './island.js'
import { aridNode, ashNode, snowlineNode, eternalNode, tunnelShade } from './wildnodes.js'

// Lo que comparten el manto de nieve, los copos y todos los materiales del mundo:
// cuánta nieve hay y el mapa cenital que dice dónde puede caer (nada bajo un tejado, un porche o un puente).
export const MAP = 96            // metros que cubre el mapa cenital
const blank = (r, g, b, a) => { const t = new THREE.DataTexture(new Float32Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t }

export const snow = {
    depth: uniform(0),           // nieve cuajada en campo abierto, en metros
    dust: uniform(0),            // 0..1: lo blanco que está lo que mira hacia arriba
    body: uniform(0),            // nieve sobre el personaje
    plaster: uniform(0),         // nieve pegada a las paredes por la ventisca
    wind: uniform(new THREE.Vector2(1, 0)),
    murk: uniform(0), air: uniform(new THREE.Color('#d3dbe8')), // cuánto tapa la nevada lo lejano, y de qué color
    eye: uniform(new THREE.Vector3()),
    center: uniform(new THREE.Vector2()), ref: uniform(0),
    // r: suelo, g: lo más alto, b: cielo abierto 0..1, a: abrigo de paredes 0..1 (alturas respecto a ref)
    map: texture(blank(0, 0, 1, 0)),
    // vía del tren: r distancia al eje más uno (0: no hay vía), g nieve caída desde el último tren, b cordón a los lados, a ola delante de la cuña
    rail: texture(blank(0, 0, 0, 0)), railOn: uniform(0),
    noise: null,
    coaches: Array.from({ length: 12 }).map(() => uniform(new THREE.Vector4(0, -999, 1, 0))), // x, z y rumbo (cos, sen) de cada coche de los trenes que se ven
}

export const mapUV = (p) => p.sub(snow.center).div(MAP).add(0.5)
export const insideMap = (p) => { const d = p.sub(snow.center).abs(); return smoothstep(MAP * 0.5, MAP * 0.5 - 5, d.x.max(d.y)) }

// 0 bajo el techo de un coche del tren, 1 fuera
export const outsideCoach = (p, y) => snow.coaches.reduce((k, q) =>
{
    const d = p.sub(q.xy), lx = d.x.mul(q.z).sub(d.y.mul(q.w)).abs(), lz = d.x.mul(q.w).add(d.y.mul(q.z)).abs()
    return k.mul(step(8.27, lx).max(step(1.44, lz)).max(step(3.62, y)))
}, float(1))
// lo mismo para la nieve posada en el propio coche: el viento mete un poco por los bordes del techo, sin corte recto
const drifted = (p, y, ragged) => snow.coaches.reduce((k, q) =>
{
    const d = p.sub(q.xy), lx = d.x.mul(q.z).sub(d.y.mul(q.w)).abs().add(ragged), lz = d.x.mul(q.w).add(d.y.mul(q.z)).abs().add(ragged.mul(0.35))
    return k.mul(smoothstep(8.2, 8.62, lx).max(smoothstep(1.4, 1.52, lz)).max(step(3.62, y)))
}, float(1))

// Espesor de la nieve sin pisar en un punto del suelo; m = muestra del mapa cenital
export const lying = (p, m) =>
{
    const n = texture(snow.noise, p.mul(0.043)).level(0).r, f = texture(snow.noise, p.mul(0.31)).level(0).r
    const y = m.r.add(snow.ref)
    // en la cumbre hay nieve siempre
    const line = snowlineNode(p), high = smoothstep(line, line.add(7), y.add(n.sub(0.5).mul(5))).mul(0.24)
    // el viento la reparte: ventisqueros al abrigo de las paredes, menos en lo expuesto
    const drifts = n.mul(0.62).add(0.66).add(f.sub(0.5).mul(0.16)).add(m.a.mul(0.75))
    const coast = float(152).add(sin(p.x.mul(0.035)).mul(6)).add(sin(p.x.mul(0.11).add(1)).mul(2.5))
    const dry = smoothstep(-0.44, -0.3, y).mul(smoothstep(1.2, 4, coast.sub(p.y))) // ni en el agua ni donde rompen las olas
    const bare = aridNode(p).oneMinus().mul(ashNode(p).oneMinus()), base = snow.depth.max(high).mul(drifts).mul(m.b).mul(dry).mul(bare)
    // por la vía pasa la cuña: corredor limpio en medio y lo apartado en cordones, a terrones y desiguales
    const r = snow.rail.sample(mapUV(p)).level(0), on = snow.railOn.mul(insideMap(p)).mul(step(0.5, r.r)), lat = mix(float(9), r.r.sub(1), step(0.5, on))
    const lump = texture(snow.noise, p.mul(0.83)).level(0).r, crumb = texture(snow.noise, p.mul(2.9)).level(0).r
    const edge = lat.add(f.sub(0.5).mul(0.5)).add(crumb.sub(0.5).mul(0.1)), lane = smoothstep(2.0, 1.72, edge)
    const crest = smoothstep(1.7, 2.45, edge).mul(smoothstep(5.0, 2.25, lat.add(lump.sub(0.5).mul(1.5)))), free = smoothstep(0.5, 0.3, m.g.sub(m.r)).mul(m.b).mul(dry).mul(bare)
    const pile = r.b.mul(crest).mul(lump.mul(0.95).add(crumb.mul(0.14)).add(0.4)), wave = r.a.mul(lump.mul(0.5).add(crumb.mul(0.25)).add(0.62))
    const left = mix(base, base.mul(r.g.div(snow.depth.max(0.004)).clamp(0, 1)), lane.mul(on))
    // la nieve entera alisa carriles, traviesas y balasto: rellena hasta la cabeza del carril
    const fill = float(0.31).sub(y).max(0).mul(smoothstep(2.9, 1.5, lat)).mul(smoothstep(0.03, 0.2, left)).mul(free).mul(on)
    // los caminos con firme se palean: queda una capa fina y desigual, más baja que el empedrado, que tapa la tierra de alrededor
    const all = left.add(fill).add(pile.max(wave).mul(free).mul(on)), clean = pelado(p), thin = all.min(lump.mul(0.03).add(crumb.mul(0.014)).add(0.008))
    return mix(all, thin, smoothstep(0, 0.95, clean.x)).mul(clean.y.oneMinus())
}

export const snowTint = (p) => mix(vec3(0.70, 0.78, 0.90), vec3(0.93, 0.95, 0.98), texture(snow.noise, p.mul(0.13)).r.mul(0.6).add(texture(snow.noise, p.mul(1.7)).r.mul(0.4)))

// Nieve posada en cualquier material: se añade en el sombreador estándar, así que vale para casas, árboles, vías, animales…
// material.userData.snow: false (nunca), 'body' (personaje), 'ground' (deja paso al manto cerca de la cámara), 'grass',
// 'rides' (vehículos: el dibujo de la nieve va con ellos) o 'coach' (además, bajo el techo de los coches no nieva)
const rides = (mode) => mode === 'rides' || mode === 'coach'
// el punto en metros y en los ejes de la propia pieza, para que la nieve no se quede atrás cuando se mueve
const carried = () => { const o = modelWorldMatrix, d = positionWorld.sub(o.element(3).xyz), axis = (i) => o.element(i).xyz.normalize(); return vec3(d.dot(axis(0)), d.dot(axis(1)), d.dot(axis(2))) }
// el suelo lejano blanquea a la vez que el manto de cerca, que con tres centímetros ya lo tapa todo
export const groundDust = () => snow.dust.max(snow.depth.div(0.028).clamp(0, 1).mul(0.92))
// en la isla enorme los biomas son una textura más, y el suelo del valle ya va justo de las 16 de WebGPU: allí ni hay desierto ni nieves perpetuas, así que no pregunta
const llano = (mode) => NUEVA && mode === 'ground'
const lies = (mode) => llano(mode) ? groundDust() : mode === 'body' ? snow.body : mode === 'relief' ? groundDust() : (mode === 'ground' ? groundDust() : snow.dust).max(eternalNode(positionWorld.xz, positionWorld.y).mul(0.78)) // el monte pinta la suya
function cover(mode, double)
{
    const p = positionWorld, flat = p.xz, own = rides(mode) ? carried().toVar() : p, print = own.xz
    // sobre el personaje, el dibujo va pegado a la ropa y no al mundo
    const n = mode === 'body' ? texture(snow.noise, uv().mul(3)).r : texture(snow.noise, print.mul(0.83).add(own.y.mul(0.37))).r, fine = mode === 'body' ? texture(snow.noise, uv().mul(11)).r : texture(snow.noise, print.mul(3.1).add(own.y.mul(1.3))).r
    const up = mode === 'grass' ? float(0.75) : double ? normalWorldGeometry.y.mul(faceDirection) : normalWorldGeometry.y // tejas de dos caras: cuenta la que se ve
    const amount = lies(mode)
    // primero cuaja lo llano y luego va subiendo por las pendientes
    const edge = mix(float(1.25), float(0.38), amount)
    let c = smoothstep(edge.sub(0.12), edge.add(0.14), up.add(n.sub(0.5).mul(0.5)).add(fine.sub(0.5).mul(0.22))).mul(smoothstep(0, 0.12, amount))
    // la ventisca la pega también a las paredes que le dan la cara
    if(mode !== 'ground' && mode !== 'grass' && mode !== 'leaf')
    {
        const side = mode === 'body' ? uv().mul(5) : vec2(own.x.add(own.z), own.y), blot = texture(snow.noise, side.mul(0.9)).r.mul(0.5).add(texture(snow.noise, side.mul(3.7)).r.mul(0.5))
        c = c.max(smoothstep(0.35, 0.95, normalWorldGeometry.xz.dot(snow.wind).negate()).mul(snow.plaster).mul(smoothstep(0.42, 0.62, blot)).mul(mode === 'body' ? 0.55 : 0.75))
    }
    // en el desierto no cuaja
    if(mode !== 'body' && !llano(mode)) c = c.mul(aridNode(flat).oneMinus()).mul(ashNode(flat).oneMinus())
    // el suelo ya usa las 16 texturas que admite WebGPU, así que no consulta el mapa: de cerca lo tapa el manto, que sí lo hace
    if(mode === 'ground') return c.mul(smoothstep(17, 21, flat.sub(snow.eye.xz).length())).clamp(0, 1)
    // los coches se mueven y no salen en el mapa cenital: su techo se tiene en cuenta aquí
    if(mode === 'coach') c = c.mul(drifted(flat, p.y, n.sub(0.5).mul(0.5).add(fine.sub(0.5).mul(0.3))))
    const at = flat.add(vec2(n, fine).sub(0.5).mul(0.5)), m = snow.map.sample(mapUV(at)).level(0)
    c = c.mul(mix(float(1), smoothstep(0.75, 0.35, m.g.add(snow.ref).sub(p.y)), insideMap(flat)))
    // en las copas se queda a puñados, con huecos verdes
    if(mode === 'leaf')
    {
        // grano menudo entre las hojas, para que de cerca no salgan lunares
        const grit = texture(snow.noise, vec2(p.x.add(p.y.mul(0.6)), p.z.sub(p.y.mul(0.8))).mul(8.7)).r, load = fine.mul(0.28).add(n.mul(0.32)).add(grit.mul(0.4))
        c = c.max(smoothstep(0.42, 0.62, load).mul(smoothstep(-0.7, 0.4, up)).mul(amount).mul(0.8)).mul(smoothstep(0.34, 0.56, load).mul(0.8).add(0.1))
    }
    if(mode === 'grass') c = c.mul(smoothstep(-0.05, 0.5, p.y.sub(m.r).sub(snow.ref)).mul(0.42).add(0.3))
    if(mode === 'camino') c = c.mul(smoothstep(0.4, 0.75, n.mul(0.6).add(fine.mul(0.4)))).mul(0.6)
    return c.clamp(0, 1)
}

let installed = false
export function installSnowCover(noises)
{
    snow.noise = noises.perlin
    if(installed) return
    installed = true
    const proto = THREE.MeshStandardNodeMaterial.prototype, variants = proto.setupVariants, key = THREE.NodeMaterial.prototype.customProgramCacheKey
    const mode = (m) => m.userData.snow ?? (m.transparent || m.fog === false ? false : m.alphaTest > 0 ? 'leaf' : true)
    proto.setupVariants = function(builder)
    {
        variants.call(this, builder)
        const kind = mode(this)
        // dentro de los túneles no llega más luz que la de los faroles
        if(this.fog !== false) diffuseContribution.mulAssign(tunnelShade(positionWorld))
        if(kind === false) return
        // sin nieve no cuesta nada
        If(lies(kind).greaterThan(0.001), () =>
        {
            const c = cover(kind, this.side === THREE.DoubleSide && kind === true).toVar()
            roughness.assign(mix(roughness, float(0.78), c))
            metalness.assign(metalness.mul(c.oneMinus()))
            diffuseContribution.assign(mix(diffuseContribution, snowTint(rides(kind) ? carried().xz : positionWorld.xz), c))
        })
    }
    proto.customProgramCacheKey = function() { return key.call(this) + '|snow:' + mode(this) }
}

// Lo que se mueve (tranvía, carretas) comparte material con cosas quietas: se le da una copia con la nieve pegada a él
const copies = new WeakMap()
export function snowRides(root)
{
    const own = (m) => { if(!m || m.transparent || m.fog === false || (m.userData.snow ?? true) !== true) return m; let c = copies.get(m); if(!c) { const data = m.userData; m.userData = {}; c = m.clone(); m.userData = data; c.userData = { ...data, snow: 'rides' }; copies.set(m, c) } return c }
    root.traverse(o => { if(o.isMesh && !o.isInstancedMesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material) }); return root
}
