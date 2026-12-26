import * as THREE from 'three/webgpu'
import { attribute, float, mix, sin, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl'
import { albedo, normalOf } from '../materials.js'

// Los arreos del caballo de tiro: collera con sus costillas de hierro, sillín, cincha, lomera, retranca, tiros hasta el balancín,
// portavaras y cabezada con anteojeras. Cada correa se mide sobre el cuerpo del propio animal (se corta la malla con un plano y se
// sigue su contorno) y cada vértice toma los huesos del punto de piel que tiene debajo, así que se mueve con él sin atravesarlo.
const V = THREE.Vector3, HIDE = [0.105, 0.05, 0.026], DARK = [0.05, 0.028, 0.018], PAD = [0.34, 0.2, 0.1], BRASS = [0.72, 0.5, 0.19], IRON = [0.16, 0.155, 0.15]

export function arreos({ parts, rig })
{
    const g = parts[0].geometry, P = g.attributes.position, I = g.index, H = g.attributes.huesos, W = g.attributes.pesos, tri = []
    for(let i = 0; i < I.count; i++) tri.push(new V().fromBufferAttribute(P, I.getX(i)))
    const pos = [], nor = [], tex = [], tone = [], index = []
    const put = (p, n, u, v, c, metal) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); tex.push(u, v); tone.push(c[0], c[1], c[2], metal); return pos.length / 3 - 1 }

    // contorno del cuerpo donde lo corta un plano, visto desde un centro: un punto cada pocos grados, el más salido
    const cut = (centre, normal, up, keep = () => true, steps = 40) =>
    {
        const n = new V(...normal).normalize(), c = new V(...centre), y = new V(...up).addScaledVector(n, -new V(...up).dot(n)).normalize(), x = new V().crossVectors(y, n), far = new Float32Array(steps).fill(-1), hits = []
        for(let i = 0; i < tri.length; i += 3)
        {
            const t = [tri[i], tri[i + 1], tri[i + 2]]; if(!t.every(keep)) continue; const d = t.map(p => p.clone().sub(c).dot(n)); const e = []
            for(const [a, b] of [[0, 1], [1, 2], [2, 0]]) if(d[a] * d[b] < 0) e.push(t[a].clone().lerp(t[b], d[a] / (d[a] - d[b])))
            if(e.length === 2) for(let k = 0; k <= 6; k++) { const p = e[0].clone().lerp(e[1], k / 6).sub(c); hits.push([Math.atan2(p.dot(x), p.dot(y)), Math.hypot(p.dot(x), p.dot(y))]) }
        }
        for(const [a, r] of hits) { const k = Math.round((a / (Math.PI * 2) + 1) * steps) % steps; far[k] = Math.max(far[k], r) }
        for(let k = 0; k < steps; k++) if(far[k] < 0) { let a = 1, b = 1; while(a < steps && far[(k - a + steps) % steps] < 0) a++; while(b < steps && far[(k + b) % steps] < 0) b++; const p = far[(k - a + steps) % steps], q = far[(k + b) % steps]; if(p > 0 && q > 0) far[k] = -(p + (q - p) * a / (a + b)) }
        const r = far.map(Math.abs), soft = r.map((v, k) => (r[(k + steps - 1) % steps] + v * 2 + r[(k + 1) % steps]) / 4).map((v, k) => Math.max(v, r[k] - 0.004))
        const at = (k) => { const a = k / steps * Math.PI * 2, i = ((Math.floor(k) % steps) + steps) % steps, f = k - Math.floor(k), rr = soft[i] * (1 - f) + soft[(i + 1) % steps] * f, dir = x.clone().multiplyScalar(Math.sin(a)).addScaledVector(y, Math.cos(a)); return { p: c.clone().addScaledVector(dir, rr), n: dir } }
        return { at, steps, n }
    }
    // correa: una cinta con canto que sigue los puntos; `side` es su ancho
    const strap = (points, wide, thick, colour = HIDE, { closed = false, lift = 0.006, metal = 0, across = null } = {}) =>
    {
        const N = points.length, rows = []; let u = 0
        for(let i = 0; i < N + (closed ? 1 : 0); i++)
        {
            const a = points[(i - 1 + N) % N], o = points[i % N], b = points[(i + 1) % N], T = (closed || i > 0 ? (closed || i < N - 1 ? b.p.clone().sub(a.p) : o.p.clone().sub(a.p)) : b.p.clone().sub(o.p)).normalize()
            let S = across ? new V(...across) : new V().crossVectors(T, o.n); S.addScaledVector(T, -S.dot(T)).normalize(); const out = new V().crossVectors(S, T); if(out.dot(o.n) < 0) out.negate(); const w = (o.w ?? wide) / 2
            if(i) u += points[i % N].p.distanceTo(points[(i - 1 + N) % N].p)
            const base = o.p.clone().addScaledVector(out, lift), top = base.clone().addScaledVector(out, thick), L = S.clone().multiplyScalar(-w), R = S.clone().multiplyScalar(w), l = S.clone().negate()
            rows.push([put(base.clone().add(L), l, u, 0, colour, metal), put(top.clone().add(L.clone().multiplyScalar(0.94)), l, u, 0, colour, metal), put(top.clone().add(L.clone().multiplyScalar(0.94)), out, u, 0.02, colour, metal), put(top.clone().addScaledVector(out, thick * 0.25), out, u, 0.5, colour, metal), put(top.clone().add(R.clone().multiplyScalar(0.94)), out, u, 0.98, colour, metal), put(top.clone().add(R.clone().multiplyScalar(0.94)), S, u, 1, colour, metal), put(base.clone().add(R), S, u, 1, colour, metal)])
        }
        for(let i = 0; i < rows.length - 1; i++) for(const [a, b] of [[0, 1], [2, 3], [3, 4], [5, 6]]) index.push(rows[i][a], rows[i][b], rows[i + 1][a], rows[i][b], rows[i + 1][b], rows[i + 1][a])
    }
    const merge = (geo, colour, metal = 0, k = 1) => { const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv, first = pos.length / 3; for(let i = 0; i < p.count; i++) put(new V().fromBufferAttribute(p, i), new V().fromBufferAttribute(n, i), t.getX(i) * k, 0.3 + t.getY(i) * 0.4, colour, metal); for(let i = 0; i < geo.index.count; i++) index.push(geo.index.getX(i) + first) }
    const rope = (points, r, colour, metal = 0, closed = false, sides = 8, squash = null) => { const c = new THREE.CatmullRomCurve3(points, closed, 'centripetal'), geo = new THREE.TubeGeometry(c, Math.max(8, points.length * (squash ? 2 : 3)), r, sides, closed); if(squash) geo.scale(...squash); merge(geo, colour, metal, c.getLength()) }
    const ring = (p, r, t, colour = BRASS, face = [1, 0, 0]) => { const geo = new THREE.TorusGeometry(r, t, 6, 14); geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), new V(...face).normalize())); geo.translate(p.x, p.y, p.z); merge(geo, colour, 1, 0.1) }
    const torso = (p) => p.y > 0.72 && p.z < 1, bulge = (list, d) => list.map(({ p, n }) => p.clone().addScaledVector(n, d)), J = rig.joints

    // collera: rodete relleno en la base del cuello, más ancho abajo, con dos costillas por encima
    const neck = cut([0, 1.3, 0.56], [0, 0.42, 1], [0, 1, -0.4], (p) => p.y > 0.86 && p.z < 0.95), around = Array.from({ length: neck.steps }, (_, k) => neck.at(k))
    rope(bulge(around.filter((_, k) => k % 2 === 0), 0.03), 0.058, HIDE, 0, true, 10); rope(bulge(around.filter((_, k) => k % 2 === 0), 0.02).map(p => p.addScaledVector(neck.n, -0.05)), 0.048, PAD, 0, true, 10)
    for(const s of [-1, 1]) { const side = Array.from({ length: 15 }, (_, i) => neck.at(s * (1.2 + i * 1.22))); rope(bulge(side, 0.086).map(p => p.addScaledVector(neck.n, 0.012)), 0.013, IRON, 1); const knob = side[0].p.clone().addScaledVector(side[0].n, 0.13), ball = new THREE.SphereGeometry(0.02, 10, 8); ball.translate(knob.x, knob.y, knob.z); merge(ball, BRASS, 1, 0.1) }

    // sillín y cincha
    const girth = cut([0, 1.2, 0.14], [0, 0, 1], [0, 1, 0], torso, 48), body = Array.from({ length: 48 }, (_, k) => girth.at(k)); strap(body, 0.062, 0.006, HIDE, { closed: true, across: [0, 0, 1] })
    strap(Array.from({ length: 13 }, (_, i) => { const q = girth.at((i - 6) * 1.05); q.w = 0.2 - Math.abs(i - 6) * 0.008; return q }), 0.17, 0.03, DARK, { across: [0, 0, 1], lift: 0.008 }); strap(Array.from({ length: 11 }, (_, i) => girth.at((i - 5) * 1.1)), 0.075, 0.008, HIDE, { across: [0, 0, 1], lift: 0.046 })
    for(const s of [-1, 1]) { const q = girth.at(s * 3.2); ring(q.p.clone().addScaledVector(q.n, 0.085), 0.026, 0.005, BRASS, [0, 0.2, 1]) }

    // lomera hasta la baticola
    const spine = cut([0, 1.2, -0.3], [1, 0, 0], [0, 1, 0], torso, 90), back = []; for(let k = -40; k <= 40; k++) { const q = spine.at(k * 0.9); if(q.p.z < 0.06 && q.p.z > -0.86 && q.p.y > 1.3) back.push(q) } back.sort((a, b) => b.p.z - a.p.z); strap(back, 0.044, 0.006, HIDE, { across: [1, 0, 0] })

    // retranca: rodea los cuartos traseros y va a las varas; dos caídas la sujetan desde la grupa
    const rump = cut([0, 1.06, -0.45], [0, 1, 0], [0, 0, -1], (p) => p.y > 0.7 && p.z < 0.3), half = Array.from({ length: 23 }, (_, i) => rump.at((i - 11) * 0.98)); strap(half, 0.075, 0.009, HIDE, { across: [0, 1, 0] })
    for(const s of [-1, 1]) { const e = half[s < 0 ? 0 : 22].p, hook = new V(Math.sign(e.x) * 0.45, 0.89, -0.2); ring(e.clone().add(new V(Math.sign(e.x) * 0.02, 0, 0)), 0.028, 0.005); strap([{ p: e, n: new V(Math.sign(e.x), 0, 0) }, { p: hook, n: new V(Math.sign(e.x), 0, 0) }], 0.036, 0.005, HIDE) }
    for(const z of [-0.42, -0.68]) { const hip = cut([0, 1.2, z], [0, 0, 1], [0, 1, 0], torso, 48); for(const s of [-1, 1]) { const list = []; for(let i = 0; i < 16; i++) { const q = hip.at(s * i * 0.9); if(q.p.y > 1.04) list.push(q) } strap(list, 0.032, 0.005, HIDE, { across: [0, 0, 1] }) } }

    // tiros: de la collera al balancín, por fuera del costado; y portavaras colgados del sillín
    for(const s of [-1, 1])
    {
        const from = neck.at(s * 12.6), line = [[from.p.x + s * 0.09, from.p.y, from.p.z - 0.02], [s * 0.385, 1.0, 0.3], [s * 0.4, 0.94, -0.1], [s * 0.4, 0.85, -0.7], [s * 0.36, 0.72, -1.32]].map(p => ({ p: new V(...p), n: new V(s, 0, 0) })); strap(new THREE.CatmullRomCurve3(line.map(q => q.p)).getPoints(14).map(p => ({ p, n: new V(s, 0, 0) })), 0.05, 0.009, DARK)
        ring(line[0].p, 0.03, 0.006, IRON); const drop = girth.at(s * 9); strap([{ p: drop.p, n: drop.n }, { p: new V(s * 0.455, 0.985, 0.14), n: new V(s, 0, 0) }], 0.05, 0.008, HIDE, { across: [0, 0, 1] })
        const loop = new THREE.TorusGeometry(0.05, 0.011, 6, 16); loop.scale(1, 1, 2.4); loop.translate(s * 0.425, 0.935, 0.14); merge(loop, HIDE, 0, 0.3)
    }

    // cabezada: muserola, frontalera, carrilleras con anteojeras, ahogadero y bocado
    const c0 = new V(...J.cabeza), c1 = new V(...J.hocico), axis = c1.clone().sub(c0).normalize(), skull = (p) => p.y > 1.2 && p.z > 0.72, on = (t, tilt = 0) => { const c = c0.clone().lerp(c1, t), n = axis.clone().add(new V(0, tilt, 0)); return cut(c.toArray(), n.toArray(), [0, 0.6, 0.8], skull, 28) }
    const nose = on(0.62), brow = on(0.12), poll = on(-0.12, -0.5); strap(Array.from({ length: 28 }, (_, k) => nose.at(k)), 0.026, 0.004, HIDE, { closed: true, across: axis.toArray(), lift: 0.004 }); strap(Array.from({ length: 15 }, (_, k) => brow.at(k - 7)), 0.026, 0.004, HIDE, { across: axis.toArray(), lift: 0.004 }); strap(Array.from({ length: 28 }, (_, k) => poll.at(k)), 0.022, 0.004, HIDE, { closed: true, lift: 0.004 })
    for(const s of [-1, 1])
    {
        const line = [-0.02, 0.12, 0.25, 0.4, 0.55, 0.68, 0.8].map(t => { const q = on(t).at(s * 7); return { p: q.p, n: new V(s, 0, 0).lerp(q.n, 0.4).normalize() } }); strap(line, 0.024, 0.004, HIDE, { lift: 0.005 })
        const eye = on(0.24).at(s * 6), flap = new THREE.BoxGeometry(0.006, 0.105, 0.1, 1, 1, 1); flap.rotateX(0.7); flap.rotateY(s * 0.32); flap.translate(eye.p.x + s * 0.03, eye.p.y, eye.p.z + 0.015); merge(flap, HIDE, 0, 0.1)
        ring(line[6].p.clone().add(new V(s * 0.012, 0, 0)), 0.03, 0.005); ring(line[1].p.clone().add(new V(s * 0.012, 0, 0)), 0.014, 0.006)
    }

    // cada vértice, con los huesos de la piel que tiene más cerca
    const n = pos.length / 3, bones = new Float32Array(n * 4), weights = new Uint8Array(n * 4)
    for(let i = 0; i < n; i++)
    {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; let best = 1e9, k = 0
        // los tiros y las varas no siguen a las patas
        for(let j = 0; j < P.count; j++) { const dx = P.getX(j) - x, dy = P.getY(j) - Math.max(y, 0.98), dz = P.getZ(j) - z, d = dx * dx + dy * dy + dz * dz; if(d < best) { best = d; k = j } }
        for(let q = 0; q < 4; q++) { bones[i * 4 + q] = H.getComponent(k, q); weights[i * 4 + q] = Math.round(W.getComponent(k, q) * 255) }
        // en el tronco mandan los huesos del tronco: las correas no se retuercen con el paso
        if(z < 0.75) { const legs = rig.bones, near = z > 0.28 ? rig.at.cruz : z > -0.35 ? rig.at.lomo : rig.at.pelvis; for(let q = 0; q < 4; q++) if(/^(ti|di|td|dd|cola)/.test(legs[bones[i * 4 + q]])) bones[i * 4 + q] = near }
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); out.setAttribute('tono', new THREE.Float32BufferAttribute(tone, 4))
    out.setAttribute('huesos', new THREE.BufferAttribute(bones, 4)); out.setAttribute('pesos', new THREE.BufferAttribute(weights, 4, true)); out.setIndex(index); out.boundingSphere = new THREE.Sphere(new V(0, 1, 0), 2.4); return out
}

// cuero engrasado con su costura, y herrajes
export function cuero(positionNode)
{
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), t = attribute('tono', 'vec4'), at = uv(), metal = t.w, grain = texture(albedo('cuero'), at.mul(vec2(3, 0.4))).r
    const edge = at.y.sub(0.5).abs(), thread = smoothstep(0.03, 0.012, edge.sub(0.37).abs()).mul(smoothstep(-0.2, 0.4, sin(at.x.mul(520)))).mul(metal.oneMinus())
    m.positionNode = positionNode; m.userData.live = true; m.userData.snow = 'rides'
    m.colorNode = mix(t.rgb.mul(mix(grain.mul(1.3).add(0.3), float(1), metal)).mul(mix(float(1), float(1.5), smoothstep(0.4, 0.5, edge).mul(metal.oneMinus()))), vec3(0.42, 0.33, 0.2), thread.mul(0.6))
    m.roughnessNode = mix(float(0.52), float(0.32), metal); m.metalnessNode = metal.mul(0.9); m.normalMap = normalOf('cuero'); return m
}
