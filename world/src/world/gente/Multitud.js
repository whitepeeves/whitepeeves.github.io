import * as THREE from 'three/webgpu'
import { Fn, attribute, positionGeometry, normalGeometry, normalLocal, vec3, vec4, float, int, ivec2, mix, textureLoad, texture, uv, instanceIndex, varying, step, normalMap, luminance, smoothstep } from 'three/tsl'
import { unpack, BONES } from './cuerpo.js'

// Dibuja a la gente. Cada avatar es una malla repetida: los huesos de cada persona van en una textura y la tarjeta gráfica deforma
// la piel, así diez vecinos con el mismo avatar son un solo dibujo. Los avatares se cargan al acercarse a donde vive alguien que lo
// usa y se sueltan al alejarse, para no llenar la memoria de la gráfica.
const WIDTH = BONES * 3 + 1, ROWS = 6

const bitmap = async (bytes, type, w) => createImageBitmap(new Blob([bytes], { type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(w ? { resizeWidth: w, resizeHeight: w / 2, resizeQuality: 'high' } : {}) })

async function load(name, size)
{
    const { head, data, at } = await unpack(`gente/${name}.glz`), b = head.b, of = (k, T) => new T(data, at + b[k][0], b[k][1] / T.BYTES_PER_ELEMENT), n = head.n, g = new THREE.BufferGeometry()
    const pos = new Float32Array(n * 3), src = of('pos', Int16Array); for(let i = 0; i < pos.length; i++) pos[i] = src[i] / 14000
    const nor = new Float32Array(n * 3), sn = of('nor', Int8Array); for(let i = 0; i < nor.length; i++) nor[i] = sn[i] / 127
    const st = new Float32Array(n * 2), su = of('uv', Uint16Array); for(let i = 0; i < st.length; i++) st[i] = su[i] / 65535
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(st, 2))
    g.setAttribute('huesos', new THREE.BufferAttribute(Float32Array.from(of('bi', Uint8Array)), 4)); g.setAttribute('pesos', new THREE.BufferAttribute(of('bw', Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(of('i', Uint16Array), 1))
    const far = new THREE.BufferGeometry(); for(const k in g.attributes) far.setAttribute(k, g.attributes[k]); far.setIndex(new THREE.BufferAttribute(of('l', Uint16Array), 1))
    g.boundingSphere = far.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.4)
    const make = async (k, srgb) => { const t = new THREE.Texture(await bitmap(of(k, Uint8Array), 'image/webp', srgb ? size : Math.min(1024, size / 2))); t.flipY = false; t.premultiplyAlpha = false; if(srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t }
    const [map, bump] = await Promise.all([make('c', true), make('m', false)]), R = new Float32Array(head.R.flat()), P = new Float32Array(head.P.flat())
    // hueco y ejes de cada mano, para lo que lleven en ella
    const grip = [], axes = []; // el puño se cierra bajo los nudillos
    for(const h of [9, 17])
    {
        const f = h - 1, d = [0, 1, 2].map(c => P[h * 3 + c] - P[f * 3 + c]), l = Math.hypot(...d), along = d.map(v => v / l), out = h === 9 ? 1 : -1, palm = [0, -1, 0], k = palm[1] * along[1]; let q = palm.map((v, c) => v - along[c] * k); const ql = Math.hypot(...q); q = q.map(v => v / ql)
        const up = [along[1] * q[2] - along[2] * q[1], along[2] * q[0] - along[0] * q[2], along[0] * q[1] - along[1] * q[0]].map(v => v * -out)
        grip.push([0, 1, 2].map(c => P[h * 3 + c] + along[c] * 0.085 + q[c] * 0.035)); axes.push([along, up, q])
    }
    return { name, F: head.F, geometry: g, far, map, bump, R, P, grip, axes, height: head.alto }
}

export class Multitud
{
    constructor(scene, { shadow = true } = {}) { this.scene = scene; this.shadow = shadow; this.sets = new Map(); this.loading = 0 }

    // devuelve el avatar si ya está; si no, lo pide
    model(name)
    {
        let s = this.sets.get(name); if(!s) { this.sets.set(name, s = { name, state: 'idle', used: 0, count: 0 }) }
        s.used = performance.now(); if(s.state === 'ready') return s.model
        if(s.state === 'idle' && this.loading < 2) { s.state = 'loading'; this.loading++; load(name, this.detail ?? 1024).then(m => { this.build(s, m); s.state = 'ready' }).catch(e => { s.state = 'failed'; console.warn('persona', name, e) }).finally(() => this.loading--) }
        return null
    }

    build(s, model)
    {
        s.model = model; s.data = new Float32Array(WIDTH * ROWS * 4); s.texture = new THREE.DataTexture(s.data, WIDTH, ROWS, THREE.RGBAFormat, THREE.FloatType); s.texture.needsUpdate = true
        const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), row = int(instanceIndex), at = (x) => textureLoad(s.texture, ivec2(x, row), int(0)); m.name = 'persona'; m.userData.snow = 'body'; m.userData.live = true
        m.positionNode = Fn(() =>
        {
            const j = attribute('huesos', 'vec4'), w = attribute('pesos', 'vec4'), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar()
            for(const k of ['x', 'y', 'z', 'w']) { const o = int(j[k].add(0.5)).mul(3).toVar(); a.addAssign(at(o).mul(w[k])); b.addAssign(at(o.add(1)).mul(w[k])); c.addAssign(at(o.add(2)).mul(w[k])) }
            const p = vec4(positionGeometry, 1), n = normalGeometry
            normalLocal.assign(vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)).normalize())
            return vec3(a.dot(p), b.dot(p), c.dot(p))
        })()
        const t = texture(model.map, uv()), right = step(0.5, uv().x), hair = right.mul(step(0.625, uv().y)), cloth = right.oneMinus().mul(smoothstep(0.72, 0.9, t.a)), dye = varying(at(int(BONES * 3)))
        // la ropa de cada uno, de su color
        const dyed = dye.rgb.mul(luminance(t.rgb)).mul(2.6).add(t.rgb.mul(0.12))
        m.colorNode = vec4(mix(t.rgb, dyed, cloth.mul(dye.a)), mix(float(1), t.a, hair)); m.alphaTest = 0.5; m.side = THREE.DoubleSide
        m.normalNode = normalMap(texture(model.bump, uv())); m.roughnessNode = mix(mix(float(0.58), float(0.9), cloth), float(0.62), hair)
        const mesh = s.mesh = new THREE.InstancedMesh(model.geometry, m, ROWS), one = new THREE.Matrix4(); for(let i = 0; i < ROWS; i++) mesh.setMatrixAt(i, one)
        mesh.castShadow = this.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.count = 0; mesh.userData.noShelter = true; this.scene.add(mesh)
    }

    begin() { for(const s of this.sets.values()) { s.count = 0; s.near = 99 } }
    add(name, body, x, y, z, yaw, size, dye, d)
    {
        const s = this.sets.get(name); if(!s || s.state !== 'ready' || s.count >= ROWS) return; const o = s.count++ * WIDTH * 4
        body.write(s.data, o, x, y, z, yaw, size); s.data.set(dye, o + BONES * 12); s.near = Math.min(s.near, d)
    }
    end()
    {
        const now = performance.now()
        for(const s of this.sets.values())
        {
            if(s.state !== 'ready') continue
            const m = s.mesh; m.visible = s.count > 0; if(s.count) { m.count = s.count; const g = s.near > 13 ? s.model.far : s.model.geometry; if(m.geometry !== g) m.geometry = g; s.texture.needsUpdate = true }
            else if(now - s.used > 45000) this.drop(s)
        }
    }
    drop(s) { this.scene.remove(s.mesh); s.mesh.material.dispose(); s.mesh.dispose?.(); s.model.geometry.dispose(); s.model.far.dispose(); s.model.map.image?.close?.(); s.model.map.dispose(); s.model.bump.dispose(); s.texture.dispose(); this.sets.delete(s.name) }
}
