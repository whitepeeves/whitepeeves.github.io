import * as THREE from 'three/webgpu'
import { Fn, If, attribute, texture, varying, vec2, vec3, float, mix, smoothstep, fract, floor, abs, sin, uv, normalMap, normalWorld, diffuseColor, mod } from 'three/tsl'
import { normalOf, tex } from '../world/materials.js'
import { snow } from '../world/snowcover.js'
import { loadModel } from '../world/glb.js'
import { prenda, PUESTO, SITIOS, T } from './ropero.js'

// La ropa que se ve. Lo puesto se funde en una sola malla con el esqueleto del personaje, así que cuesta lo mismo
// llevar una camisa que ir cargado: un único dibujo. El color y el tejido van en los vértices, y el material
// dibuja las rayas, los cuadros, la espiga o la pana en metros, sin texturas.
export const cargarRopa = () => loadModel('ropa')

const HANDS = /Hand|Finger|Thumb/

export class Ropa
{
    constructor({ character, model })
    {
        this.character = character
        const skins = []; character.model.traverse(o => { if(o.isSkinnedMesh) skins.push(o) })
        this.body = skins.find(o => o.material.name === 'avatar_body'); this.bags = skins.filter(o => o.material.name.startsWith('bag'))
        for(const b of this.bags) b.visible = false
        this.trim()
        this.pieces = new Map(); model.scene.updateMatrixWorld(true)
        model.scene.traverse(o => { if(o.isSkinnedMesh) this.pieces.set(o.name, o) })
        this.material = this.dye(character.warmth)
        this.mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), this.material); this.mesh.name = 'ropa'
        this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false
        this.body.parent.add(this.mesh); this.mesh.position.copy(this.body.position); this.mesh.quaternion.copy(this.body.quaternion); this.mesh.scale.copy(this.body.scale)
        this.mesh.bind(this.body.skeleton, this.body.bindMatrix)
        this.puesto = structuredClone(PUESTO); this.wear()
    }

    // del cuerpo original solo quedan las manos: lo demás es ropa vieja
    trim()
    {
        const g = this.body.geometry, bones = this.body.skeleton.bones, J = g.attributes.skinIndex, W = g.attributes.skinWeight, hand = new Uint8Array(J.count), keep = []
        for(let i = 0; i < J.count; i++) { let w = 0; for(let k = 0; k < 4; k++) if(HANDS.test(bones[J.getComponent(i, k)].name)) w += W.getComponent(i, k); hand[i] = w > 0.35 ? 1 : 0 }
        const ix = g.index.array; for(let i = 0; i < ix.length; i += 3) if(hand[ix[i]] && hand[ix[i + 1]] && hand[ix[i + 2]]) keep.push(ix[i], ix[i + 1], ix[i + 2])
        g.setIndex(keep)
    }

    // la malla de una prenda en el espacio del personaje, con sus huesos
    piece(name)
    {
        let p = this.pieces.get(name); if(!p?.isSkinnedMesh) return p
        const g = p.geometry, n = g.attributes.position.count, mine = this.body.skeleton, theirs = p.skeleton, map = theirs.bones.map(b => mine.bones.findIndex(q => q.name === b.name)), k = map.findIndex((v, i) => v >= 0 && /Spine|Pelvis|Head|Thigh|Foot|Hand/.test(theirs.bones[i].name))
        const m = mine.boneInverses[map[k]].clone().invert().multiply(theirs.boneInverses[k]).multiply(p.bindMatrix), normal = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3()
        const out = { n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), metros: new Float32Array(n * 2), tone: new Uint8Array(n), joint: new Uint16Array(n * 4), weight: new Float32Array(n * 4), index: Array.from(g.index.array) }
        const a = g.attributes, um = a.uv1 ?? a.uv, col = a.color
        for(let i = 0; i < n; i++)
        {
            v.fromBufferAttribute(a.position, i).applyMatrix4(m).toArray(out.position, i * 3); v.fromBufferAttribute(a.normal, i).applyMatrix3(normal).normalize().toArray(out.normal, i * 3)
            out.uv[i * 2] = a.uv.getX(i); out.uv[i * 2 + 1] = a.uv.getY(i); out.metros[i * 2] = um.getX(i); out.metros[i * 2 + 1] = 1 - um.getY(i)
            out.tone[i] = Math.round(col.getX(i) * 4)
            let sum = 0; for(let q = 0; q < 4; q++) sum += a.skinWeight.getComponent(i, q)
            for(let q = 0; q < 4; q++) { out.joint[i * 4 + q] = Math.max(0, map[a.skinIndex.getComponent(i, q)]); out.weight[i * 4 + q] = a.skinWeight.getComponent(i, q) / (sum || 1) }
        }
        // cuántas unidades de la malla son un metro (viaja comprimida)
        if(!this.unit) { const w = new THREE.Vector3(), low = this.body.skeleton.bones.find(b => b.name === 'Bip01_Pelvis'); this.unit = 1 / w.setFromMatrixScale(low.matrixWorld.clone().multiply(mine.boneInverses[mine.bones.indexOf(low)])).x }
        this.pieces.set(name, out); return out
    }

    // qué mallas tocan según lo que se combina: el pantalón se mete en la bota alta, las correas pasan por encima del abrigo…
    list(puesto = this.puesto)
    {
        const out = [], on = (s) => puesto[s] && prenda(puesto[s][0]), coat = on('abrigo')?.id, tall = on('botas')?.alta
        for(const s of SITIOS)
        {
            const g = on(s.id); if(!g) continue
            let mesh = g.id
            if(s.id === 'pantalon' && tall) mesh = 'pantalon_metido'
            if(s.id === 'mochila') { if(coat === 'poncho') continue; if(coat) mesh = 'mochila_abrigo' }
            if(g.id === 'cinturon' && ['chaleco_lana', 'chaleco_cuero'].includes(on('chaleco')?.id)) continue // lo tapa el chaleco
            if(s.id === 'cinto' && coat && coat !== 'poncho') continue
            if(g.id === 'tirantes' && coat && coat !== 'poncho') continue
            out.push([mesh, g.telas[puesto[s.id][1]] ?? g.telas[0], s.id])
        }
        return out
    }

    wear(puesto = this.puesto)
    {
        this.puesto = puesto
        const parts = this.list().map(([mesh, tela]) => [this.piece(mesh), tela]).filter(([p]) => p), n = parts.reduce((s, [p]) => s + p.n, 0), index = new Uint32Array(parts.reduce((s, [p]) => s + p.index.length, 0))
        const position = new Float32Array(n * 3), normal = new Float32Array(n * 3), uvs = new Float32Array(n * 2), metros = new Float32Array(n * 2), joint = new Uint16Array(n * 4), weight = new Float32Array(n * 4), tela = new Float32Array(n * 4), dibujo = new Float32Array(n * 3), color = new THREE.Color()
        let at = 0, ai = 0
        const legs = this.pieces.get(puesto.botas && prenda(puesto.botas[0]).alta ? 'pantalon_metido' : 'pantalon')
        for(const [p, look] of parts)
        {
            position.set(p.position, at * 3);
            // bajo los zahones, el pantalón se ciñe un poco para no asomar
            if(puesto.zahones && p === legs) for(let i = 0; i < p.n * 3; i++) position[at * 3 + i] -= p.normal[i] * 0.011 * this.unit
            normal.set(p.normal, at * 3); uvs.set(p.uv, at * 2); metros.set(p.metros, at * 2); joint.set(p.joint, at * 4); weight.set(p.weight, at * 4)
            const tones = look.tonos.map(([a, kind, b]) => [...color.set(a).toArray(), kind, ...color.set(b ?? a).toArray()])
            for(let i = 0; i < p.n; i++) { const t = tones[p.tone[i]], q = at + i; tela.set(t.slice(0, 4), q * 4); dibujo[q * 3] = t[4]; dibujo[q * 3 + 1] = t[5]; dibujo[q * 3 + 2] = t[6] }
            for(let i = 0; i < p.index.length; i++) index[ai + i] = p.index[i] + at
            at += p.n; ai += p.index.length
        }
        const g = new THREE.BufferGeometry(), put = (name, data, size) => g.setAttribute(name, new THREE.BufferAttribute(data, size))
        put('position', position, 3); put('normal', normal, 3); put('uv', uvs, 2); put('metros', metros, 2); put('skinIndex', joint, 4); put('skinWeight', weight, 4); put('tela', tela, 4); put('dibujo', dibujo, 3)
        g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)
        const old = this.mesh.geometry; this.mesh.geometry = g; old.dispose()
        this.body.visible = !puesto.manos
    }

    dye(warmth)
    {
        const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }); m.name = 'ropa'; m.userData.snow = 'body'
        const relief = tex('ropa_n.webp'), shade = tex('ropa_d.webp'); relief.flipY = shade.flipY = false; const scans = tex('ropa_t.webp'), weave = normalOf('canvas'), grain = normalOf('st_leather')
        const cloth = attribute('tela', 'vec4'), second = attribute('dibujo', 'vec3'), kind = varying(cloth.w).setInterpolation(THREE.InterpolationSamplingType.FLAT, THREE.InterpolationSamplingMode.EITHER), at = attribute('metros', 'vec2')
        const is = (t) => abs(kind.sub(t)).lessThan(0.5)
        // arrugas del uso: pliegues atravesados, más marcados donde la prenda se dobla
        const crease = (q) => texture(snow.noise, q.mul(vec2(1.9, 3.7)).add(texture(snow.noise, q.mul(1.1)).r.mul(0.5))).r.mul(0.7).add(texture(snow.noise, q.mul(vec2(4.1, 8.7))).r.mul(0.3))
        // el color de la tela con su dibujo. El hilo es de paños escaneados: r lana, g algodón, b mezclilla
        const look = Fn(() =>
        {
            const px = at.fwidth().length().max(1e-5).toVar(), p = at.toVar(), base = cloth.rgb.toVar(), other = second, k = float(0).toVar()
            // franja suave: 0..1 con el borde a un píxel, y a lo lejos su media para que no centellee
            const band = (x, per, duty) => { const w = px.div(per).mul(1.6), f = abs(fract(x.div(per)).sub(0.5)).mul(2); return mix(smoothstep(duty.add(w), duty.sub(w), f), duty, smoothstep(0.35, 0.95, w)) }
            const far = (size) => smoothstep(size * 0.55, size * 0.16, px)
            const n = texture(snow.noise, p.mul(9)).r.toVar(), scan = texture(scans, p.div(0.27)).rgb.toVar(), wool = is(T.tweed).or(is(T.pano)).or(is(T.espiga)).or(is(T.diplomatica)).or(is(T.fieltro)).or(is(T.punto)).or(is(T.sarape)).or(is(T.borrego)), fine = wool.select(scan.r, is(T.vaquero).select(scan.b, scan.g)).toVar(), slub = texture(scans, p.mul(vec2(1, 0.35)).div(0.27)).b.toVar()
            If(is(T.rayas), () => { k.assign(band(p.x, float(0.0125), float(0.26))) })
            .ElseIf(is(T.diplomatica), () => { k.assign(band(p.x, float(0.021), float(0.09)).mul(0.8)) })
            .ElseIf(is(T.cuadros), () => { const a = band(p.x, float(0.058), float(0.42)), b = band(p.y, float(0.058), float(0.42)), c = band(p.x.add(0.029), float(0.058), float(0.07)), d = band(p.y.add(0.029), float(0.058), float(0.07)); k.assign(a.mul(0.5).add(b.mul(0.5)).max(c.max(d).mul(0.55))) })
            .ElseIf(is(T.espiga), () => { const col = p.x.div(0.011), side = mod(floor(col), 2).mul(2).sub(1), f = p.y.add(fract(col).sub(0.5).mul(side).mul(0.011)); k.assign(band(f, float(0.0042), float(0.5)).mul(0.85)) })
            .ElseIf(is(T.topos), () => { const q = p.div(0.021), g = vec2(q.x.add(mod(floor(q.y), 2).mul(0.5)), q.y), d = fract(g).sub(0.5).length(), w = px.div(0.021); k.assign(mix(smoothstep(w.add(0.16), float(0.16).sub(w), d), float(0.08), smoothstep(0.35, 0.95, w))) })
            .ElseIf(is(T.pana), () => { const f = p.x.div(0.0052).mul(6.2832); k.assign(sin(f).mul(-0.5).add(0.5).mul(far(0.0052)).add(far(0.0052).oneMinus().mul(0.35))) })
            .ElseIf(is(T.paja), () => { const q = p.div(vec2(0.012, 0.0065)), odd = mod(floor(q.x).add(floor(q.y)), 2), f = fract(q).sub(0.5); k.assign(mix(float(0.4), odd.mul(0.55).add(abs(f.y).mul(0.9)).add(fine.sub(0.5).mul(0.5)), far(0.0065))) })
            .ElseIf(is(T.vaquero), () => { k.assign(band(p.x.add(p.y.mul(1.7)), float(0.0026), float(0.42)).mul(0.4).add(slub.sub(0.4).mul(0.55)).add(n.sub(0.5).mul(0.12)).clamp(0, 1)) })
            .ElseIf(is(T.tweed), () => { k.assign(smoothstep(0.42, 0.85, fine).mul(0.5).add(slub.sub(0.5).mul(0.3)).clamp(0, 1)) })
            .ElseIf(is(T.punto), () => { const q = p.div(vec2(0.0055, 0.0042)), f = fract(q.x).sub(0.5), v = fract(q.y.add(abs(f).mul(1.4))).sub(0.5); k.assign(mix(float(0.35), abs(v).mul(1.4).add(abs(f).mul(0.5)), far(0.0042)).mul(0.85)) })
            .ElseIf(is(T.sarape), () => // manta tejida a franjas
            {
                const y = p.y.div(0.17), a = band(p.y, float(0.17), float(0.22)), b = band(p.y.add(0.085), float(0.17), float(0.05)), c = band(p.y.add(0.055), float(0.17), float(0.035)), zig = abs(fract(p.x.div(0.03)).sub(0.5)).mul(0.012), d = band(p.y.add(0.03).add(zig), float(0.17), float(0.04))
                k.assign(a.max(b).max(c).max(d).mul(slub.mul(0.35).add(0.72)).clamp(0, 1))
            })
            .ElseIf(is(T.franjas), () => { k.assign(band(p.y, float(0.034), float(0.42))) })
            .ElseIf(is(T.borrego), () => { const a = texture(snow.noise, p.mul(17)).r, e = texture(snow.noise, p.mul(17).add(vec2(0.021, 0))).r, h = texture(snow.noise, p.mul(17).add(vec2(0, 0.021))).r; k.assign(0); base.mulAssign(a.mul(0.75).add(0.6)) })
            base.assign(mix(base, other, k))
            // ninguna tela es de un solo color: aguas grandes y grano menudo
            const plain = is(T.metal).or(is(T.cuero)).or(is(T.ante)).or(is(T.paja)); base.mulAssign(n.sub(0.5).mul(0.2).add(fine.sub(0.5).mul(plain.select(0, wool.select(0.95, 0.75)))).add(1)); base.mulAssign(plain.select(1, crease(p).sub(0.5).mul(0.16).add(1)))
            return base
        })
        const s = texture(shade, uv())
        // sombreado de pliegues y pespuntes en hilo más claro
        m.colorNode = Fn(() => { const base = look().toVar(); return mix(base.mul(s.r.mul(2)), base.mul(1.55).add(0.05), s.g.mul(0.75)) })()
        const leather = is(T.cuero), suede = is(T.ante), metal = is(T.metal), felt = is(T.fieltro)
        m.roughnessNode = metal.select(0.34, leather.select(s.r.mul(-0.3).add(0.68), felt.select(0.97, 0.9)))
        m.metalnessNode = metal.select(0.9, 0)
        m.normalNode = Fn(() =>
        {
            const px = at.fwidth().length(), near = smoothstep(0.004, 0.0008, px)
            const r = texture(relief, uv()).xyz, w = texture(weave, at.mul(5.5)).xy.sub(0.5), l = texture(grain, at.mul(3.2)).xy.sub(0.5)
            const micro = metal.select(vec2(0), leather.select(l.mul(0.9), suede.select(w.mul(0.5), felt.select(w.mul(0.35), w.mul(0.75)))))
            const pana = is(T.pana).select(sin(at.x.div(0.0052).mul(6.2832).add(1.57)).mul(0.22), 0), punto = is(T.punto).select(fract(at.x.div(0.0055)).sub(0.5).mul(0.5), 0), paja = is(T.paja).select(fract(at.y.div(0.0065)).sub(0.5).mul(0.6), 0)
            const soft = metal.or(is(T.paja)).or(felt).select(0, leather.select(0.35, 1)), e = 0.006, h0 = crease(at), fold = vec2(h0.sub(crease(at.add(vec2(e, 0)))), h0.sub(crease(at.add(vec2(0, e))))).mul(soft).mul(2)
            const curl = is(T.borrego).select(vec2(texture(snow.noise, at.mul(17)).r.sub(texture(snow.noise, at.mul(17).add(vec2(0.021, 0))).r), texture(snow.noise, at.mul(17)).r.sub(texture(snow.noise, at.mul(17).add(vec2(0, 0.021))).r)).mul(3), vec2(0))
            return normalMap(vec3(r.xy.add(micro.add(vec2(pana.add(punto), paja)).add(curl).mul(near)).add(fold), r.z), vec2(1, -1))
        })()
        m.emissiveNode = diffuseColor.rgb.mul(vec3(1, 0.7, 0.4)).mul(warmth).mul(normalWorld.y.mul(0.35).add(0.65))
        return m
    }
}
