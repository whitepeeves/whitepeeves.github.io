import * as THREE from 'three/webgpu'
import { Fn, attribute, positionGeometry, normalGeometry, normalLocal, vec2, vec3, vec4, float, int, ivec2, mix, textureLoad, texture, uv, instanceIndex, varying, step, normalMap, luminance, smoothstep } from 'three/tsl'
import { unpack, BONES } from './cuerpo.js'
import { vestir, pano, LISO } from './atuendo.js'
import { farGeometry } from '../lod.js'
import { tex } from '../materials.js'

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
        if(s.state === 'idle' && this.loading < (this.prisa ? 5 : 2)) { s.state = 'loading'; this.loading++; load(name, this.detail ?? 1024).then(async m => { m.ropa = await vestir(m, () => this.prisa).catch(e => { console.warn('atuendo', name, e); return null }); this.build(s, m); s.state = 'ready' }).catch(e => { s.state = 'failed'; console.warn('persona', name, e) }).finally(() => this.loading--) }
        return null
    }

    build(s, model)
    {
        s.model = model; s.data = new Float32Array(WIDTH * ROWS * 4); s.texture = new THREE.DataTexture(s.data, WIDTH, ROWS, THREE.RGBAFormat, THREE.FloatType); s.texture.needsUpdate = true
        const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), row = int(instanceIndex), at = (x) => textureLoad(s.texture, ivec2(x, row), int(0)); m.name = 'persona'; m.userData.snow = 'body'; m.userData.live = true
        const skin = (hat) => Fn(() =>
        {
            const j = attribute('huesos', 'vec4'), w = attribute('pesos', 'vec4'), a = vec4(0).toVar(), b = vec4(0).toVar(), c = vec4(0).toVar()
            for(const k of ['x', 'y', 'z', 'w']) { const o = int(j[k].add(0.5)).mul(3).toVar(); a.addAssign(at(o).mul(w[k])); b.addAssign(at(o.add(1)).mul(w[k])); c.addAssign(at(o.add(2)).mul(w[k])) }
            const p = vec4(positionGeometry, 1), n = normalGeometry
            normalLocal.assign(vec3(a.xyz.dot(n), b.xyz.dot(n), c.xyz.dot(n)).normalize())
            const out = vec3(a.dot(p), b.dot(p), c.dot(p)); if(!hat) return out
            // echado a dormir, el sombrero no se lleva
            const up = at(int(16)).y, pin = vec3(at(int(0)).w, at(int(1)).w, at(int(2)).w); return mix(out, pin, step(1.5, attribute('tono', 'vec4').w).mul(step(up, float(0.35))))
        })()
        m.positionNode = skin(false)
        const t = texture(model.map, uv()), right = step(0.5, uv().x), hair = right.mul(step(0.625, uv().y)), cloth = right.oneMinus().mul(smoothstep(0.72, 0.9, t.a)), dye = varying(at(int(BONES * 3)))
        // la ropa de cada uno, de su color
        const dyed = dye.rgb.mul(luminance(t.rgb)).mul(2.6).add(t.rgb.mul(0.12))
        // el hilo del paño (el mismo escaneo que viste al jugador), que de cerca se ve y de lejos se promedia solo
        const q = positionGeometry, thread = texture(tex('ropa_t.webp'), vec2(q.x.add(q.z.mul(0.8)), q.y).div(0.27)), weave = mix(thread.g, thread.r, step(1.05, q.y)).sub(0.5).mul(cloth).mul(0.85).add(1)
        // paño liso: del dibujo original quedan solo las costuras y las arrugas
        const plain = LISO[model.name], old = mix(luminance(t.rgb).mul(vec3(1.06, 0.98, 0.86)), t.rgb.mul(vec3(1, 0.95, 0.84)), 0.42), folds = plain ? luminance(t.rgb).sub(luminance(texture(model.map, uv()).level(model.map.image.width > 1500 ? 5 : 4).rgb)).mul(2.2).clamp(-0.4, 0.3).add(1) : null
        const hue = (hex, amount) => hex ? vec3(...new THREE.Color(hex).toArray()).mul(folds.sub(1).mul(amount).add(1)) : old, stuff = plain ? mix(hue(plain[0], 1), hue(plain[1], 0.6), smoothstep(-0.01, 0.01, q.y.sub(model.P[1] + 0.06))) : old
        const shoe = cloth.mul(smoothstep(0.15, 0.12, q.y)) // nada de zapatillas blancas: cuero
        m.colorNode = vec4(mix(mix(t.rgb, stuff, cloth).mul(cloth.mul(dye.a).oneMinus()).add(dyed.mul(cloth.mul(dye.a))).mul(weave), vec3(0.13, 0.075, 0.042).mul(luminance(t.rgb).mul(1.2).add(0.55)), shoe), mix(float(1), t.a, hair)); m.alphaTest = 0.5; m.side = THREE.DoubleSide
        m.normalNode = normalMap(texture(model.bump, uv())); m.roughnessNode = mix(mix(float(0.58), float(0.92), cloth), float(0.75), hair); m.metalnessNode = hair.mul(0.85) // el pelo refleja con su color, no con el del cielo
        const mesh = s.mesh = new THREE.InstancedMesh(model.geometry, m, ROWS), one = new THREE.Matrix4(); for(let i = 0; i < ROWS; i++) mesh.setMatrixAt(i, one)
        mesh.castShadow = this.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = false; mesh.count = 0; mesh.userData.noShelter = true; this.scene.add(mesh)
        if(model.ropa)
        {
            const r = s.ropa = new THREE.InstancedMesh(model.ropa, pano(skin(true), dye), ROWS); for(let i = 0; i < ROWS; i++) r.setMatrixAt(i, one)
            r.castShadow = this.shadow; r.receiveShadow = true; r.frustumCulled = false; r.visible = false; r.count = 0; r.userData.noShelter = true; model.ropaLejos = farGeometry(model.ropa, 0.4) ?? model.ropa; this.scene.add(r)
        }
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
            const m = s.mesh; m.visible = s.count > 0; if(s.ropa) s.ropa.visible = m.visible; if(s.count) { m.count = s.count; const g = s.near > (this.fino ?? 15) ? s.model.far : s.model.geometry; if(m.geometry !== g) m.geometry = g; if(s.ropa) { s.ropa.count = s.count; const w = g === s.model.far ? s.model.ropaLejos : s.model.ropa; if(s.ropa.geometry !== w) s.ropa.geometry = w } s.texture.needsUpdate = true }
            else if(now - s.used > 240000) this.drop(s)
        }
    }
    drop(s) { if(s.ropa) { this.scene.remove(s.ropa); s.ropa.material.dispose(); s.ropa.dispose?.(); s.model.ropa.dispose(); s.model.ropaLejos.dispose() } this.scene.remove(s.mesh); s.mesh.material.dispose(); s.mesh.dispose?.(); s.model.geometry.dispose(); s.model.far.dispose(); s.model.map.image?.close?.(); s.model.map.dispose(); s.model.bump.dispose(); s.texture.dispose(); this.sets.delete(s.name) }
}
