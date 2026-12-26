import * as THREE from 'three/webgpu'
import { Fn, attribute, positionGeometry, normalGeometry, vec2, vec3, float, mix, smoothstep, fract, floor, sin, dot, length, abs, max, clamp, texture, uv, color, varying, instanceIndex, uniform, positionViewDirection, normalView } from 'three/tsl'

// Pelaje de los animales. El color de ciervos y conejos no sale de una foto sino de su anatomía (lomo, vientre, crin, escudo de la grupa,
// morro, pezuñas…), así no hay costuras ni aspecto de plástico; y de cerca todos llevan pelo de verdad: varias capas finas sobre la piel.
export const pelo = { on: uniform(1), snow: uniform(0) }

// largo del pelo en metros y cuánto se peina hacia atrás y hacia abajo; dens: pelos por metro; rizo: lana
const PELO = {
    horse: { body: 0.004, neck: 0.005, legs: 0.004, face: 0.003, dens: 340 },
    stag: { body: 0.016, neck: 0.05, legs: 0.004, face: 0.004, dens: 230 }, doe: { body: 0.013, neck: 0.016, legs: 0.004, face: 0.004, dens: 250 },
    rabbit: { body: 0.011, neck: 0.013, legs: 0.006, face: 0.005, dens: 420 }, sheep: { body: 0.03, neck: 0.024, legs: 0.003, face: 0.003, dens: 130, rizo: 1 },
    goat: { body: 0.02, neck: 0.024, legs: 0.006, face: 0.005, dens: 230 }, cow: { body: 0.008, neck: 0.012, legs: 0.005, face: 0.006, dens: 260 },
    cow_black: { body: 0.008, neck: 0.012, legs: 0.005, face: 0.006, dens: 260 }, bull: { body: 0.01, neck: 0.024, legs: 0.006, face: 0.014, dens: 240 },
    wolf: { body: 0.024, neck: 0.036, legs: 0.007, face: 0.007, dens: 250 }, bear: { body: 0.034, neck: 0.038, legs: 0.016, face: 0.008, dens: 190 },
    dog: { body: 0.009, neck: 0.013, legs: 0.006, face: 0.004, dens: 330 }, cat: { body: 0.009, neck: 0.011, legs: 0.005, face: 0.004, dens: 420 },
}
export const LAYERS = 11, FUR_FAR = 9.5

const h3 = Fn(([p]) => { const q = fract(p.mul(vec3(0.1031, 0.103, 0.0973))).toVar(); q.addAssign(dot(q, q.yzx.add(33.33))); return fract(vec3(q.x.add(q.y).mul(q.z), q.x.add(q.z).mul(q.y), q.y.add(q.z).mul(q.x))) })
const vnoise = Fn(([x]) =>
{
    const i = floor(x).toVar(), f = fract(x).toVar(); f.assign(f.mul(f).mul(f.mul(-2).add(3)))
    const n = (a, b, c) => h3(i.add(vec3(a, b, c)).add(200)).x
    return mix(mix(mix(n(0, 0, 0), n(1, 0, 0), f.x), mix(n(0, 1, 0), n(1, 1, 0), f.x), f.y), mix(mix(n(0, 0, 1), n(1, 0, 1), f.x), mix(n(0, 1, 1), n(1, 1, 1), f.x), f.y), f.z)
})

const islands = (g) =>
{
    const p = g.attributes.position, key = new Map(), par = [], id = []; for(let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; if(!key.has(k)) { key.set(k, par.length); par.push(par.length) } id.push(key.get(k)) }
    const f = (i) => { while(par[i] !== i) i = par[i] = par[par[i]]; return i }, I = g.index; for(let i = 0; i < I.count; i += 3) { const a = f(id[I.getX(i)]); for(const k of [1, 2]) par[f(id[I.getX(i + k)])] = a }
    const box = new Map(), of = id.map(i => f(i)), v = new THREE.Vector3(); of.forEach((r, i) => { if(!box.has(r)) box.set(r, new THREE.Box3()); box.get(r).expandByPoint(v.fromBufferAttribute(p, i)) })
    return { of, box }
}

// zonas del cuerpo por vértice, sacadas de los huesos: [oreja, cola, caña y pezuña, asta u ojo] y [largo del pelo, cuello, cabeza, ojo]
function zones(g, rig, name, fur)
{
    const p = g.attributes.position, H = g.attributes.huesos, W = g.attributes.pesos, n = p.count, z = new Float32Array(n * 4), l = new Float32Array(n * 4), isl = islands(g), J = rig.joints
    for(let i = 0; i < n; i++)
    {
        const w = {}; for(let k = 0; k < 4; k++) { const b = rig.bones[H.getComponent(i, k)]; w[b] = (w[b] ?? 0) + W.getComponent(i, k) }
        const sum = (...r) => r.reduce((a, b) => a + (w[b] ?? 0), 0), legs = Object.keys(w).reduce((a, b) => a + (/^(ti|di|td|dd|i|d)_[bcp]$/.test(b) ? w[b] : /_a$/.test(b) ? w[b] * 0.35 : 0), 0)
        const b = isl.box.get(isl.of[i]), horn = name === 'stag' && b.max.y > 1.9 ? 1 : 0, eye = (name === 'stag' || name === 'bull' || name === 'rabbit') && b.max.y - b.min.y < 0.09 && b.max.x - b.min.x < 0.1 && b.min.z > J.cabeza[2] * 0.95 && Math.abs(b.min.x + b.max.x) > 0.04 ? 1 : 0
        const ear = sum('oreja_i', 'oreja_d'), tail = sum('cola1', 'cola2', 'cola3'), neck = sum('cuello1', 'cuello2'), head = sum('cabeza'), y = p.getY(i)
        z.set([ear, tail, legs, horn], i * 4); const hoof = y < J._hoof ? 0 : 1
        let len = fur ? fur.body * (1 - Math.min(1, neck + head + legs)) + fur.neck * neck + fur.legs * legs + fur.face * (head + ear * 0.6) + (tail > 0.4 && name !== 'bull' && name !== 'cow' && name !== 'cow_black' ? fur.body * 0.6 : 0) : 0
        // la crin del ciervo cuelga por debajo del cuello
        if(name === 'stag') { const under = g.attributes.normal.getY(i) < 0.1 && neck > 0.3 ? 1 : 0.55; len *= neck > 0.2 ? under : 1 }
        // ojos y morro sin pelo
        const m = Math.hypot(p.getX(i), y - J.hocico[1], p.getZ(i) - J.hocico[2]); len *= Math.min(1, Math.max(0, m / (J.size * 0.07) - 0.6))
        l.set([(horn || eye || !hoof) ? 0 : len, neck, head, eye], i * 4)
    }
    g.setAttribute('zonas', new THREE.BufferAttribute(z, 4)); g.setAttribute('pelo', new THREE.BufferAttribute(l, 4))
}

const drop = (g, test) => { const isl = islands(g), I = g.index, keep = []; for(let i = 0; i < I.count; i += 3) if(!test(isl.box.get(isl.of[I.getX(i)]))) keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); g.setIndex(keep) }

// ojos: esferas pegadas a la cabeza, donde la malla no los trae
function addEyes(g, rig, y, z, r)
{
    const p = g.attributes.position, mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(new THREE.Vector3(1, y, z), new THREE.Vector3(-1, 0, 0)), hit = ray.intersectObject(mesh)[0]; if(!hit) return g
    const parts = [g], x = hit.point.x, bone = rig.at.cabeza, out = {}
    for(const s of [1, -1]) { const e = new THREE.SphereGeometry(r, 14, 10); e.scale(0.72, 1, 1.12); e.translate(s * (x - r * 0.22), y, z); parts.push(e) }
    for(const [n, a] of Object.entries(g.attributes))
    {
        const size = a.itemSize, total = parts.reduce((t, q) => t + q.attributes.position.count, 0), v = new a.array.constructor(total * size); v.set(a.array); let o = a.array.length
        for(const e of parts.slice(1)) for(let i = 0; i < e.attributes.position.count; i++, o += size) for(let c = 0; c < size; c++) v[o + c] = n === 'huesos' ? (c ? 0 : bone) : n === 'pesos' ? (c ? 0 : 255) : e.attributes[n]?.getComponent(i, c) ?? 0
        out[n] = new THREE.BufferAttribute(v, size, a.normalized)
    }
    const idx = Array.from(g.index.array); let base = p.count; for(const e of parts.slice(1)) { for(const i of e.index.array) idx.push(i + base); base += e.attributes.position.count }
    const r2 = new THREE.BufferGeometry(); for(const n in out) r2.setAttribute(n, out[n]); r2.setIndex(idx); r2.computeBoundingBox(); r2.userData.eyes = base; return r2
}

export function prepare(name, model)
{
    const fur = PELO[name], rig = model.rig, J = rig.joints; if(!fur) return null; J.size = model.box.max.z - model.box.min.z; J._hoof = name === 'stag' || name === 'doe' ? 0.075 : name === 'rabbit' || /^(cat|dog|wolf|bear)$/.test(name) ? 0 : 0.05
    if(name === 'doe') { drop(model.parts[0].geometry, b => b.max.y > 1.8); model.parts[0].geometry = addEyes(model.parts[0].geometry, rig, 1.445, 0.615, 0.019) }
    for(const p of model.parts) if(!p.geometry.attributes.zonas) zones(p.geometry, rig, name, fur)
    return fur
}

// ── color por anatomía ────────────────────────────────────────────────────────────────────────────────
const c = (hex) => color(hex)
// Fn aparte: dentro se van pintando zonas una encima de otra
export function coat(name, rig, m)
{
    if(!/^(stag|doe|rabbit)$/.test(name)) return null
    const J = rig.joints, q = attribute('pelo', 'vec4'), z = attribute('zonas', 'vec4'), nose = length(positionGeometry.sub(vec3(0, J.hocico[1] + 0.012, J.hocico[2] + 0.02))), e = length(vec3(abs(positionGeometry.x), positionGeometry.yz).sub(vec3(0.058, 1.445, 0.615)))
    const eyes = clamp(q.w.add(name === 'doe' ? smoothstep(0.0195, 0.0205, e).oneMinus() : 0))
    m.roughnessNode = mix(float(0.92).sub(smoothstep(0.05, 0.062, nose).oneMinus().mul(name === 'rabbit' ? 0 : 0.45)).sub(z.w.mul(0.3)), float(0.08), eyes)
    return Fn(() => paint(name, rig))()
}
function paint(name, rig)
{
    const J = rig.joints, p = positionGeometry, n = normalGeometry, z = attribute('zonas', 'vec4'), q = attribute('pelo', 'vec4')
    const big = vnoise(p.mul(name === 'rabbit' ? 26 : 7)), mid = vnoise(p.mul(name === 'rabbit' ? 90 : 26)), fine = vnoise(p.mul(name === 'rabbit' ? vec3(520, 420, 160) : vec3(260, 200, 60)))
    const nose = length(p.sub(vec3(0, J.hocico[1], J.hocico[2]))), away = (a, b) => smoothstep(a, b, nose), D = J.size
    if(name === 'stag' || name === 'doe')
    {
        const male = name === 'stag', H = J.cruz[1], body = male ? c('#97704e') : c('#b07c4a'), back = male ? c('#6e5139') : c('#8c5c36'), belly = male ? c('#b8a488') : c('#cdb492'), leg = male ? c('#7d6450') : c('#9a7148'), mane = c('#5e4a3a'), rump = male ? c('#cdb384') : c('#ece0c8')
        const col = mix(body, back, smoothstep(0.35, 0.95, n.y.add(big.sub(0.5).mul(0.5)))).toVar()
        col.assign(mix(col, belly, smoothstep(0.25, 0.9, n.y.negate().add(mid.sub(0.5).mul(0.3))).mul(smoothstep(H * 0.45, H * 0.62, p.y)).mul(q.y.oneMinus())))
        // moteado suave de la cierva en los flancos
        if(!male) { const s = p.mul(vec3(1, 15, 13)), i = floor(s), r = h3(vec3(3, i.y.add(60), i.z.add(60))), d = length(fract(s).yz.sub(0.5).sub(r.xy.sub(0.5).mul(0.5))); col.assign(mix(col, c('#e6d3b0'), smoothstep(0.12, 0.24, d).oneMinus().mul(step01(r.z, 0.35)).mul(smoothstep(0.2, 0.55, abs(n.y.sub(0.3))).oneMinus()).mul(smoothstep(0.1, 0.3, p.z).oneMinus()).mul(z.z.oneMinus()).mul(smoothstep(H * 0.78, H * 0.86, p.y)).mul(0.55))) }
        col.assign(mix(col, leg, smoothstep(0.2, 0.9, z.z)))
        // cara interna de las patas, más clara
        col.assign(mix(col, belly, z.z.mul(smoothstep(0.2, 0.9, n.x.mul(p.x.sign()).negate())).mul(0.5)))
        if(male) col.assign(mix(col, mane, smoothstep(0.3, 0.9, q.y).mul(mix(0.55, 0.95, smoothstep(-0.5, 0.3, n.y).oneMinus()))))
        else col.assign(mix(col, c('#e3d3b8'), smoothstep(0.3, 0.9, q.y.add(q.z.mul(0.8))).mul(smoothstep(0.35, 0.9, n.z.mul(0.6).sub(n.y))).mul(0.9)))
        // escudo claro de la grupa, con su borde oscuro, y cola
        const r = length(vec2(p.x.mul(1.1), p.y.sub(J.cola1[1] - 0.05).mul(0.85))), behind = smoothstep(0.1, 0.55, n.z.negate()).mul(smoothstep(J.pelvis[2] - 0.12, J.pelvis[2], p.z).oneMinus()).mul(z.z.oneMinus().max(0.35))
        col.assign(mix(col, back, smoothstep(0.19, 0.24, r).oneMinus().mul(behind).mul(0.6))); col.assign(mix(col, rump, smoothstep(0.14, 0.19, r).oneMinus().mul(behind))); col.assign(mix(col, mix(rump, back, smoothstep(0, 0.6, n.y)), smoothstep(0.4, 0.8, z.y)))
        // cara: frente oscura, mejillas grises, contorno del ojo y morro
        const face = q.z.mul(z.w.oneMinus()), eye = male ? vec3(0.09, 1.62, 0.74) : vec3(0.058, 1.445, 0.615), e = length(vec3(abs(p.x), p.y, p.z).sub(eye))
        col.assign(mix(col, mix(body, c('#a08a70'), smoothstep(-0.6, 0.3, n.y).oneMinus().mul(0.8)), face.mul(0.75))); col.assign(mix(col, back, face.mul(smoothstep(0.5, 0.95, n.y)).mul(0.6)))
        col.assign(mix(col, c('#d9c6a6'), face.mul(smoothstep(0.034, 0.05, e).oneMinus()).mul(0.3))); col.assign(mix(col, c('#15100d'), face.mul(smoothstep(0.021, 0.031, e).oneMinus())))
        col.assign(mix(col, c('#d8cbb8'), smoothstep(0.06, 0.11, nose).oneMinus().mul(face).mul(0.7))); col.assign(mix(col, c('#171210'), smoothstep(0.05, 0.062, length(p.sub(vec3(0, J.hocico[1] + 0.012, J.hocico[2] + 0.02)))).oneMinus().mul(face)))
        // orejas: por dentro claras, borde oscuro
        col.assign(mix(col, mix(back, c('#cbb59b'), smoothstep(0.1, 0.7, n.z.mul(0.8).sub(n.y.mul(0.3)))), smoothstep(0.35, 0.8, z.x)))
        // pezuñas
        col.assign(mix(col, c('#17120f'), smoothstep(0.055, 0.075, p.y).oneMinus()))
        col.mulAssign(mix(0.88, 1.12, fine)); col.mulAssign(mix(0.88, 1.12, big))
        if(male)
        {
            // cuerna: rugosa y parda en la base, marfil en las puntas
            const h = smoothstep(1.62, 2.2, p.y), ridge = vnoise(p.mul(vec3(130, 22, 130))), tip = smoothstep(0.35, 0.5, abs(p.x)).max(smoothstep(2.05, 2.27, p.y))
            col.assign(mix(col, mix(mix(c('#4b3826'), c('#8a7050'), h.mul(0.8).add(ridge.mul(0.35))), c('#d8c8a4'), tip.mul(0.8)).mul(mix(0.6, 1.1, ridge)), smoothstep(0.5, 0.51, z.w)))
        }
        const eyes = q.w.add(male ? 0 : smoothstep(0.0195, 0.0205, e).oneMinus()); col.assign(mix(col, c('#0b0705'), clamp(eyes)))
        return col
    }
    if(name === 'rabbit')
    {
        const col = mix(c('#ab8d6b'), c('#7d644a'), smoothstep(0.2, 0.95, n.y.add(big.sub(0.5).mul(0.5)))).toVar(), eye = length(vec3(abs(p.x), p.y, p.z).sub(vec3(0.036, 0.23, 0.155)))
        col.assign(mix(col, c('#a88c6b'), smoothstep(0.15, 0.6, p.z.sub(0.02).mul(-6).add(0.9)).mul(0.25))); col.assign(mix(col, c('#a5764c'), smoothstep(0.015, 0.045, length(p.sub(vec3(0, 0.21, 0.055)))).oneMinus().mul(0.8)))     // nuca canela
        col.assign(mix(col, c('#e9e0d2'), smoothstep(0.25, 0.8, n.y.negate().add(n.z.mul(0.25)).add(mid.sub(0.5).mul(0.4))).mul(smoothstep(0.10, 0.14, p.y).oneMinus().max(smoothstep(0.15, 0.19, p.z).mul(smoothstep(0.2, 0.215, p.y).oneMinus()))))); col.assign(mix(col, c('#f1ebe0'), smoothstep(-0.182, -0.172, p.z).oneMinus().mul(smoothstep(0.085, 0.1, p.y).oneMinus())))
        col.assign(mix(col, c('#d8c5a6'), smoothstep(0.013, 0.02, eye).oneMinus().mul(0.45)))
        col.assign(mix(col, mix(c('#6d5640'), c('#d9a79a'), smoothstep(0.1, 0.6, n.z)), smoothstep(0.4, 0.8, z.x))); col.assign(mix(col, c('#1d1612'), smoothstep(0.335, 0.348, p.y).mul(z.x)))
        col.assign(mix(col, c('#c4837a'), smoothstep(0.007, 0.012, length(p.sub(vec3(0, 0.2135, 0.209)))).oneMinus()))
        col.mulAssign(mix(0.7, 1.3, fine)); col.mulAssign(mix(0.86, 1.14, mid)); col.assign(mix(col, c('#0c0806'), q.w))
        return col
    }
    return null
}
const step01 = (x, a) => smoothstep(a - 0.02, a, x).oneMinus()

// ── capas de pelo ─────────────────────────────────────────────────────────────────────────────────────
// h: 0 en la piel, 1 en la punta. Cada celda del espacio en reposo es un mechón; al subir se desplaza hacia atrás, así queda peinado.
export const strands = (name, h) => { const v = Fn(() => hair(name, h))(); return { alpha: v.x, shade: v.y } }
function hair(name, h)
{
    const f = PELO[name], q = attribute('pelo', 'vec4'), n = normalGeometry, comb = vec3(0, f.rizo ? 0 : -0.55, f.rizo ? 0 : -0.9), flat = comb.sub(n.mul(dot(comb, n)))
    const p = positionGeometry.sub(flat.mul(h.mul(h)).mul(q.x).mul(1.5)).toVar(); if(f.rizo) { const a = h.mul(5), w = vnoise(positionGeometry.mul(40)).mul(6.28); p.addAssign(vec3(sin(a.add(w)), sin(a.add(w).add(1.57)), sin(a.add(w).add(3))).mul(0.0045)) }
    const g = p.mul(f.dens), i = floor(g), r = h3(i.add(500)), d = length(fract(g).sub(0.5).sub(r.sub(0.5).mul(0.35))), clump = vnoise(p.mul(f.dens * 0.16))
    // cada pelo tiene su largo y se afina hacia la punta
    const tall = r.x.mul(0.5).add(clump.mul(0.5)).add(0.18), thick = h.div(tall).oneMinus().mul(0.72)
    return vec2(smoothstep(-0.02, 0.05, thick.sub(d)).mul(smoothstep(0.0008, 0.002, q.x)), mix(0.84, 1.2, h.pow(0.8)).mul(mix(0.82, 1.18, r.y)))
}
