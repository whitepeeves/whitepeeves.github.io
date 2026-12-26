import * as THREE from 'three/webgpu'
import { Fn, attribute, positionGeometry, normalGeometry, normalLocal, vec3, vec4, float, int, ivec2, mix, textureLoad, materialColor, instanceIndex, varying, uniform, smoothstep, step } from 'three/tsl'
import { farGeometry } from '../lod.js'
import { arreos, cuero } from './arreos.js'
import { prepare, coat, strands, pelo, LAYERS, FUR_FAR } from './pelaje.js'

// Malla con huesos para muchos animales a la vez: las matrices de cada hueso de cada ejemplar viajan en una textura (una fila por
// animal) y la tarjeta gráfica deforma la piel. Así un rebaño entero sigue siendo un solo dibujo, y cada vaca va a lo suyo.
const NEAR = 4

// capas de caballo según el ejemplar: castaño, negro, tordo y palomino. De la textura se guarda el claroscuro
export const CAPAS = [[0, 'castaño'], [0.4, 'negro'], [0.6, 'tordo'], [0.8, 'palomino']]
export const capaDe = (seed) => CAPAS.reduce((n, [k, name]) => seed >= k ? name : n, '')
const capa = (name, seed, base, map) =>
{
    // los de leyenda llevan una semilla mayor que uno: blancos (2) o negros (3)
    if(/^(stag|wolf|bear)$/.test(name)) { const c = base.rgb, l = c.dot(vec3(0.3, 0.59, 0.11)), w = step(1.5, seed).mul(step(seed, 2.6)), b = step(2.6, seed); return vec4(mix(mix(c, name === 'bear' ? vec3(0.95, 0.9, 0.84).mul(l.mul(2.2).add(0.06)) : vec3(1, 0.99, 0.95).mul(l.mul(0.8).add(0.42)), w), vec3(0.8, 0.85, 1).mul(l.mul(0.09)), b), map ? base.a : 1) }
    if(name !== 'horse') return base
    const c = base.rgb, l = c.dot(vec3(0.3, 0.59, 0.11)), is = (a, b) => step(a, seed).mul(step(seed, b))
    return vec4(mix(mix(mix(c, vec3(0.92, 0.95, 1.08).mul(l.mul(0.26)), is(0.4, 0.5999)), vec3(1, 0.99, 0.96).mul(l.mul(1.5).add(0.12)), is(0.6, 0.7999)), vec3(1.55, 1.02, 0.5).mul(l.mul(1.75).add(0.02)), is(0.8, 1)), map ? base.a : 1)
}

export class Rebano
{
    constructor(scene, model, rig, capacity, { shadow = true, tone = [0.86, 1.1], dress = null, tiro = false, silla = false } = {})
    {
        this.rig = rig; this.capacity = capacity; this.width = rig.n * 3 + 1; this.data = new Float32Array(this.width * capacity * 4); this.name = rig.name; const fur = prepare(rig.name, model)
        this.texture = new THREE.DataTexture(this.data, this.width, capacity, THREE.RGBAFormat, THREE.FloatType); this.texture.needsUpdate = true
        this.meshes = model.parts.map(({ geometry, source }) =>
        {
            const material = this.material(source, tone, dress), low = farGeometry(geometry, 0.3) ?? geometry
            const mesh = new THREE.InstancedMesh(geometry, material, capacity), one = new THREE.Matrix4(); for(let i = 0; i < capacity; i++) mesh.setMatrixAt(i, one)
            mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noShelter = true; scene.add(mesh)
            return { mesh, high: geometry, low }
        })
        if(tiro || silla)
        {
            const g = silla ? model.silla ??= arreos(model, true) : model.arreos ??= arreos(model), mesh = new THREE.InstancedMesh(g, cuero(this.skin(int(instanceIndex))), capacity), one = new THREE.Matrix4(); for(let i = 0; i < capacity; i++) mesh.setMatrixAt(i, one)
            mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noShelter = true; scene.add(mesh); this.meshes.push({ mesh, high: g, low: g })
        }
        this.shown = 0; this.close = 0
        // de cerca, pelo: los más próximos (hasta NEAR) se dibujan otra vez en capas
        this.shells = fur ? model.parts.map(({ geometry, source }) =>
        {
            const mesh = new THREE.InstancedMesh(geometry, this.furMaterial(source, tone, geometry), NEAR * LAYERS), one = new THREE.Matrix4(); for(let i = 0; i < NEAR * LAYERS; i++) mesh.setMatrixAt(i, one)
            mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noShelter = true; scene.add(mesh); return mesh
        }) : []
    }

    skin(row, grow = null, down = null)
    {
        const bones = this.texture, at = (x) => textureLoad(bones, ivec2(x, row), int(0))
        return Fn(() =>
        {
            const j = attribute('huesos', 'vec4'), w = attribute('pesos', 'vec4'), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar()
            for(const k of ['x', 'y', 'z', 'w']) { const o = int(j[k].add(0.5)).mul(3).toVar(); a.addAssign(at(o).mul(w[k])); b.addAssign(at(o.add(1)).mul(w[k])); c.addAssign(at(o.add(2)).mul(w[k])) }
            const n = normalGeometry, p = vec4(grow ? positionGeometry.add(n.mul(grow)).add(down) : positionGeometry, 1)
            normalLocal.assign(vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)).normalize())
            return vec3(a.dot(p), b.dot(p), c.dot(p))
        })()
    }

    // la fila de cada ejemplar cercano va apuntada en el último téxel: y = fila, z = cuánto pelo se ve (se acorta al alejarse)
    furMaterial(source, tone, geometry)
    {
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 }), last = int(this.rig.n * 3), k = int(instanceIndex).mod(int(NEAR)), info = textureLoad(this.texture, ivec2(last, k), int(0)), row = int(info.y.add(0.5))
        const h = varying(float(int(instanceIndex).div(int(NEAR))).add(1).div(LAYERS)), s = strands(this.name, h), len = attribute('pelo', 'vec4').x
        m.userData.live = true; m.map = source.map; m.color.copy(source.color)
        const hv = float(int(instanceIndex).div(int(NEAR))).add(1).div(LAYERS)
        m.positionNode = this.skin(row, hv.mul(len).mul(info.z), vec3(0, -0.45, -0.5).mul(len).mul(hv).mul(hv).mul(info.z))
        const seed = varying(textureLoad(this.texture, ivec2(last, row), int(0)).x), base = capa(this.name, seed, coat(this.name, this.rig, m) ?? materialColor, source.map)
        m.colorNode = vec4(base.rgb.mul(mix(float(tone[0]), float(tone[1]), seed.min(1))).mul(s.shade), s.alpha); m.roughnessNode = float(0.95); m.alphaTest = 0.45; m.userData.snow = geometry.attributes.uv ? 'body' : false
        return m
    }

    material(source, tone, dress)
    {
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 }); m.userData.live = true // los huesos cambian en cada fotograma (engine/Still.js)
        m.map = source.map; m.normalMap = this.name === 'doe' || this.name === 'stag' ? null : source.normalMap; m.color.copy(source.color); m.side = source.side
        if(m.map) m.map.anisotropy = 4
        if(source.alphaTest || source.transparent) { m.alphaTest = 0.4; m.side = THREE.DoubleSide }
        const bones = this.texture, row = int(instanceIndex), at = (x) => textureLoad(bones, ivec2(x, row), int(0)); m.positionNode = this.skin(row)
        const seed = varying(at(int(this.rig.n * 3)).x)
        m.colorNode = dress ? dress(m, seed) : capa(this.name, seed, coat(this.name, this.rig, m) ?? materialColor, source.map).mul(mix(float(tone[0]), float(tone[1]), seed.min(1))) // pelaje algo distinto en cada ejemplar
        return m
    }

    begin() { this.shown = 0; this.close = 0 }
    add(pose, a, y, d = 99)
    {
        if(this.shown >= this.capacity) return; const n = this.shown++, row = n * this.width * 4, o = this.rig.n * 12; pose.write(this.data, row, a.x, y, a.z, a.yaw, a.size, a.gx, a.gz); this.data[row + o] = a.seed
        if(this.shells.length && d < FUR_FAR && pelo.on.value > 0 && this.close < Math.min(NEAR, this.capacity)) { const k = this.close++ * this.width * 4 + o; this.data[k + 1] = n; this.data[k + 2] = Math.min(1, (FUR_FAR - d) / 4) }
    }
    end(simple)
    {
        for(const { mesh, high, low } of this.meshes) { mesh.visible = this.shown > 0; if(this.shown) { mesh.count = this.shown; const g = simple ? low : high; if(mesh.geometry !== g) mesh.geometry = g } }
        for(let k = this.close; k < NEAR && k < this.capacity; k++) this.data[k * this.width * 4 + this.rig.n * 12 + 2] = 0
        for(const s of this.shells) { s.visible = this.close > 0; s.count = this.close ? (LAYERS - 1) * NEAR + this.close : 0 }
        if(this.shown) this.texture.needsUpdate = true
    }
}
