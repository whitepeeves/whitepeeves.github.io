import * as THREE from 'three/webgpu'
import { Fn, attribute, positionGeometry, normalGeometry, normalLocal, vec3, vec4, float, int, ivec2, mix, textureLoad, materialColor, instanceIndex, varying, mat3 } from 'three/tsl'
import { farGeometry } from '../lod.js'

// Malla con huesos para muchos animales a la vez: las matrices de cada hueso de cada ejemplar viajan en una textura (una fila por
// animal) y la tarjeta gráfica deforma la piel. Así un rebaño entero sigue siendo un solo dibujo, y cada vaca va a lo suyo.
export class Rebano
{
    constructor(scene, model, rig, capacity, { shadow = true, tone = [0.86, 1.1], dress = null } = {})
    {
        this.rig = rig; this.capacity = capacity; this.width = rig.n * 3 + 1; this.data = new Float32Array(this.width * capacity * 4)
        this.texture = new THREE.DataTexture(this.data, this.width, capacity, THREE.RGBAFormat, THREE.FloatType); this.texture.needsUpdate = true
        this.meshes = model.parts.map(({ geometry, source }) =>
        {
            const material = this.material(source, tone, dress), low = farGeometry(geometry, 0.3) ?? geometry
            const mesh = new THREE.InstancedMesh(geometry, material, capacity), one = new THREE.Matrix4(); for(let i = 0; i < capacity; i++) mesh.setMatrixAt(i, one)
            mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.noShelter = true; scene.add(mesh)
            return { mesh, high: geometry, low }
        })
        this.shown = 0
    }

    material(source, tone, dress)
    {
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 }); m.userData.live = true // los huesos cambian en cada fotograma (engine/Still.js)
        m.map = source.map; m.normalMap = source.normalMap; m.color.copy(source.color); m.side = source.side
        if(m.map) m.map.anisotropy = 4
        if(source.alphaTest || source.transparent) { m.alphaTest = 0.4; m.side = THREE.DoubleSide }
        const bones = this.texture, row = int(instanceIndex), at = (x) => textureLoad(bones, ivec2(x, row), int(0))
        m.positionNode = Fn(() =>
        {
            const j = attribute('huesos', 'vec4'), w = attribute('pesos', 'vec4'), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar()
            for(const k of ['x', 'y', 'z', 'w']) { const o = int(j[k].add(0.5)).mul(3).toVar(); a.addAssign(at(o).mul(w[k])); b.addAssign(at(o.add(1)).mul(w[k])); c.addAssign(at(o.add(2)).mul(w[k])) }
            const p = vec4(positionGeometry, 1), n = normalGeometry
            normalLocal.assign(vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)).normalize())
            return vec3(a.dot(p), b.dot(p), c.dot(p))
        })()
        const seed = varying(at(int(this.rig.n * 3)).x)
        m.colorNode = dress ? dress(m, seed) : materialColor.mul(mix(float(tone[0]), float(tone[1]), seed)) // pelaje algo distinto en cada ejemplar
        return m
    }

    begin() { this.shown = 0 }
    add(pose, a, y) { if(this.shown >= this.capacity) return; const row = this.shown++ * this.width * 4; pose.write(this.data, row, a.x, y, a.z, a.yaw, a.size, a.gx, a.gz); this.data[row + this.rig.n * 12] = a.seed }
    end(simple)
    {
        for(const { mesh, high, low } of this.meshes) { mesh.visible = this.shown > 0; if(this.shown) { mesh.count = this.shown; const g = simple ? low : high; if(mesh.geometry !== g) mesh.geometry = g } }
        if(this.shown) this.texture.needsUpdate = true
    }
}
