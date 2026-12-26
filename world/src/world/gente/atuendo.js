import * as THREE from 'three/webgpu'
import { attribute, float, fract, mix, normalMap, positionGeometry, step, texture, uv, vec2, vec3 } from 'three/tsl'
import { loadModel } from '../glb.js'
import { tex } from '../materials.js'
import { prenda, T } from '../../game/ropero.js'

// La gente viste de su época. Los avatares vienen con ropa de calle de ahora: aquí se les pone encima lo del ropero del jugador
// (sombreros, chalecos, chaquetas, pañuelos), ajustado al cuerpo de cada uno, y a ellas una falda larga con su delantal.
const V = THREE.Vector3
const ORDEN = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap(s => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'].map(b => s + '_' + b))]
const hueso = (n) => { n = n.replace(/^Bip01[_ ]?/, '').replace(/ /g, '_'); const i = ORDEN.indexOf(n); return i >= 0 ? i : /^L_Finger/.test(n) ? 9 : /^R_Finger/.test(n) ? 17 : n ? 5 : 0 }
// avatar: prendas y con qué tela
const LLEVA = {
    Male_Adult_02: [['sombrero_vaquero', 2], ['chaleco_lana', 0], ['panuelo', 0]], Male_Adult_04: [['sombrero_vaquero', 1], ['chaqueta', 0]], Male_Adult_05: [['sombrero_llano', 2]], Male_Adult_08: [['bombin', 1], ['chaqueta', 1]],
    Male_Adult_10: [['gorra', 1], ['chaqueta', 2]], Male_Adult_12: [['gorra', 0], ['chaleco_lana', 2]], Male_Adult_13: [['bombin', 0], ['chaleco_lana', 1]], Male_Adult_14: [['sombrero_vaquero', 0], ['chaleco_cuero', 1], ['panuelo', 1]], Male_Adult_16: [['sombrero_paja', 0], ['chaleco_lana', 4]],
    Business_Male_04: [['bombin', 0], ['corbatin', 0]], Wood_Male_01: [['sombrero_paja', 2], ['chaleco_cuero', 0], ['panuelo', 0]], Delivery_Male_01: [['gorra', 1], ['chaleco_cuero', 1]], Gardener_Male_01: [['sombrero_llano', 2], ['panuelo', 2]],
    Construction_Male_02: [['gorra', 0], ['chaleco_lana', 0]], Construction_Male_03: [['sombrero_paja', 1], ['chaleco_cuero', 0]], Construction_Male_04: [['sombrero_vaquero', 0], ['chaleco_lana', 2], ['panuelo', 0]], Construction_Male_06: [['sombrero_llano', 1], ['chaleco_cuero', 1]],
}
// falda, delantal (o nada) y sombrero
const FALDA = { Female_Adult_01: ['#4a3a4c', '#d9cdb4'], Female_Adult_02: ['#3b3a40', '#cfc4ad'], Female_Adult_04: ['#5a4630', '#c9b48c'], Female_Adult_07: ['#2f3d52', null], Female_Adult_08: ['#6a3b34', '#dccfb6'], Female_Adult_09: ['#40392f', null], Female_Adult_11: ['#5b2f35', '#d5c8ae'], Female_Adult_13: ['#37463c', '#cdbf9f', 0], Female_Adult_15: ['#33343f', null], Female_Adult_17: ['#58503a', '#dad0ba', 0], Chef_Female_01: ['#4b4a50', '#e6dfd0'] }

// ropa de abajo teñida de paño liso, para que no se vean vaqueros gastados ni camisetas con dibujos: [pantalón, camisa]
export const LISO = {
    Male_Adult_02: ['#40382d', '#a89878'], Male_Adult_04: ['#3c3a38', '#a59c8a'], Male_Adult_12: ['#4a3d2e', '#5a5c60'], Male_Adult_13: ['#37342f', '#8f8a7c'], Male_Adult_16: ['#4d4538', '#a39a84'], Wood_Male_01: ['#4b3f31', '#b8ad98'], Delivery_Male_01: ['#3d3a36', null],
    Construction_Male_02: ['#46402f', '#6d7278'], Construction_Male_03: ['#3f3a35', '#9a8d74'], Construction_Male_04: ['#54483a', '#7a6a52'], Construction_Male_06: ['#3a3d42', '#8c8676'],
    Female_Adult_01: [null, '#9c7f80'], Female_Adult_08: [null, '#a79f8f'], Female_Adult_13: [null, '#4c4a4c'], Female_Adult_17: [null, '#8b7f68'],
}

let taller = null
// las prendas en reposo, en metros, con los huesos de la gente
const prendas = () => taller ??= loadModel('ropa').then(({ scene }) =>
{
    scene.updateMatrixWorld(true); const all = new Map(), v = new V(), P = {}
    scene.traverse(o =>
    {
        if(!o.isSkinnedMesh) return
        const g = o.geometry, a = g.attributes, n = a.position.count, p = { n, pos: new Float32Array(n * 3), uv: new Float32Array(n * 2), tone: new Uint8Array(n), bone: new Uint8Array(n * 4), w: new Float32Array(n * 4), index: g.index.array }, map = o.skeleton.bones.map(b => hueso(b.name))
        for(const b of o.skeleton.bones) { const i = hueso(b.name); if(ORDEN[i] === b.name.replace(/^Bip01[_ ]?/, '').replace(/ /g, '_')) P[i] ??= b.getWorldPosition(new V()) }
        for(let i = 0; i < n; i++)
        {
            v.fromBufferAttribute(a.position, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).toArray(p.pos, i * 3); p.uv[i * 2] = a.uv.getX(i); p.uv[i * 2 + 1] = a.uv.getY(i); p.tone[i] = Math.round(a.color.getX(i) * 4)
            let sum = 0; for(let q = 0; q < 4; q++) sum += a.skinWeight.getComponent(i, q); for(let q = 0; q < 4; q++) { p.bone[i * 4 + q] = map[a.skinIndex.getComponent(i, q)]; p.w[i * 4 + q] = a.skinWeight.getComponent(i, q) / (sum || 1) }
        }
        all.set(o.name, p)
    })
    return { all, P }
})

const lin = (hex) => new THREE.Color(hex).toArray()
export async function vestir(model, prisa = () => false)
{
    const name = model.name, list = LLEVA[name], skirt = FALDA[name]; quitar(model); if(!list && !skirt) return null
    const { all, P } = await prendas(), J = model.P, at = (i) => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]], g = model.geometry, body = g.attributes.position.array, bn = g.attributes.normal.array, count = body.length / 3, H = g.attributes.huesos.array, scale = J[1] / P[0].y
    const pos = [], st = [], col = [], bones = [], weights = [], index = [], push = (x, y, z, u, v, c, k, b, w) => { pos.push(x, y, z); st.push(u, v); col.push(c[0], c[1], c[2], k); bones.push(...b); weights.push(...w) }
    // El sombrero, a la medida de cada cabeza: la copa ciñe el cráneo, el ala queda a media frente y el pelo se recoge dentro.
    // La horma del jugador es más ancha que la de los vecinos, y tal cual les bailaba.
    const encaja = (Q, id) =>
    {
        const hx = J[15], hy = J[16], hz = J[17], gorra = id === 'gorra', skull = (y0, y1) => { let w = 0, a = 9, b = -9; for(let i = 0; i < count; i++) { if(H[i * 4] !== 5) continue; const y = body[i * 3 + 1] - hy; if(y < y0 || y > y1) continue; w = Math.max(w, Math.abs(body[i * 3] - hx)); a = Math.min(a, body[i * 3 + 2] - hz); b = Math.max(b, body[i * 3 + 2] - hz) } return [w, a, b] }
        const [w, back, front] = skull(0.125, 0.175); let top = 0; for(let i = 0; i < count; i++) if(H[i * 4] === 5) top = Math.max(top, body[i * 3 + 1] - hy)
        // con mucho pelo manda el cráneo: el resto queda bajo la copa
        const W = Math.min(0.094, Math.max(0.084, w)) + 0.004, F = Math.min(0.12, front) + 0.004, B = Math.max(-0.104, back) - 0.004, crown = Math.min(0.226, top) + (gorra ? 0.012 : 0.02), rim = gorra ? 0.142 : 0.138
        let high = 0, low = 9; for(let i = 0; i < Q.length; i += 3) { const y = Q[i + 1] - hy; high = Math.max(high, y); if(Math.hypot(Q[i] - hx, Q[i + 2] - hz) < 0.13) low = Math.min(low, y) }
        const sx = W / 0.114, sz = (F - B) / 0.244, cz = (F + B) / 2, sy = (crown - rim) / (high - low)
        for(let i = 0; i < Q.length; i += 3) { const z = (Q[i + 2] - hz - 0.002) * sz; Q[i] = hx + (Q[i] - hx) * sx; Q[i + 2] = hz + cz + z; Q[i + 1] = hy + rim + (Q[i + 1] - hy - low) * sy + z * 0.07 } // un poco caído hacia atrás
        for(let i = 0; i < count; i++)
        {
            if(H[i * 4] !== 5) continue; const y = body[i * 3 + 1] - hy, x = body[i * 3] - hx, z = body[i * 3 + 2] - hz - cz, line = rim + z * 0.07 + 0.006; if(y < line) continue
            const t = Math.min(1, (y - line) / (crown - line)), in_ = 0.93 - 0.3 * t * t * t, r = Math.hypot(x / W, z / ((F - B) / 2)); if(r > in_) { body[i * 3] = hx + x * in_ / r; body[i * 3 + 2] = hz + cz + z * in_ / r } body[i * 3 + 1] = Math.min(body[i * 3 + 1], hy + crown - 0.016 + z * 0.07)
        }
    }
    const wear = async (id, tela) =>
    {
        const p = all.get(id), look = prenda(id)?.telas; if(!p || !look) return; const tones = (look[tela] ?? look[0]).tonos.map(([a, kind, b]) => { const c = lin(a), d = lin(b ?? a), k = [T.algodon, T.pano, T.fieltro].includes(kind) ? 0 : 0.28; return c.map((x, i) => x * (1 - k) + d[i] * k) }), first = pos.length / 3, hat = /sombrero|bombin|gorra/.test(id), q = [0, 0, 0]
        const Q = new Float32Array(p.n * 3), N = new Float32Array(p.n * 3), need = new Float32Array(p.n), limb = (b) => b >= 7 && b <= 9 || b >= 15 && b <= 17 || b > 21
        const chaleco = /chaleco/.test(id); let since = performance.now()
        for(let i = 0; i < p.n; i++)
        {
            if((i & 15) === 0 && performance.now() - since > (prisa() ? 14 : 3)) { await new Promise(r => setTimeout(r, prisa() ? 0 : 12)); since = performance.now() } // a ratos, sin parar el juego
            q[0] = q[1] = q[2] = 0; for(let k = 0; k < 4; k++) { const w = p.w[i * 4 + k]; if(!w) continue; const b = p.bone[i * 4 + k], o = P[b], t = at(b); if(!o) continue; q[0] += w * ((p.pos[i * 3] - o.x) * scale * (hat ? 1.03 : 1.02) + t[0]); q[1] += w * ((p.pos[i * 3 + 1] - o.y) * scale + t[1]); q[2] += w * ((p.pos[i * 3 + 2] - o.z) * scale * (hat ? 1.03 : 1.02) + t[2]) }
            if(chaleco && q[1] > J[4 * 3 + 1] - 0.26 && Math.abs(q[0]) > 0.1) q[0] -= Math.sign(q[0]) * (Math.abs(q[0]) - 0.1) * 0.14 // las sisas, en el hombro y no por fuera
            Q.set(q, i * 3); if(hat) continue
            // que no asome lo de debajo. En el tronco se empuja hacia fuera del eje; en mangas, hombros y cuello, según la piel
            const arm = limb(p.bone[i * 4]); let best = 1e9, k = 0; for(let j = 0; j < count; j++) { if(limb(H[j * 4]) !== arm) continue; const dx = body[j * 3] - q[0], dy = body[j * 3 + 1] - q[1], dz = body[j * 3 + 2] - q[2], d = dx * dx + dy * dy + dz * dz; if(d < best) { best = d; k = j * 3 } }
            const l = Math.hypot(q[0], q[2] * 1.2) || 1, high = arm || Math.abs(q[0]) > 0.15 || q[1] > J[4 * 3 + 1] - 0.13, n = high ? [bn[k], bn[k + 1], bn[k + 2]] : [q[0] / l, 0, q[2] * 1.2 / l]; N.set(n, i * 3); let deep = -(q[0] - body[k]) * n[0] - (q[1] - body[k + 1]) * n[1] - (q[2] - body[k + 2]) * n[2]
            if(!high) for(let j = 0; j < count; j++) { const dx = body[j * 3] - q[0], dy = body[j * 3 + 1] - q[1], dz = body[j * 3 + 2] - q[2]; if(Math.abs(dy) > 0.05 || Math.abs(dx) > 0.08 || Math.abs(dz) > 0.08 || H[j * 4] === 5 || limb(H[j * 4])) continue; const d = dx * n[0] + dy * n[1] + dz * n[2]; if(d < 0.055 && d > deep && dx * dx + dy * dy + dz * dz - d * d < 0.0009) deep = d }
            need[i] = Math.min(0.06, Math.max(0, deep + (chaleco && high ? 0.019 : 0.012)))
        }
        if(hat) encaja(Q, id)
        // el empuje se reparte por la tela: sin picos
        if(!hat) for(let r = 0; r < 5; r++) { const sum = new Float32Array(p.n), c = new Float32Array(p.n), I = p.index; for(let i = 0; i < I.length; i += 3) for(let k = 0; k < 3; k++) { const a = I[i + k], e = I[i + (k + 1) % 3]; sum[a] += need[e]; sum[e] += need[a]; c[a]++; c[e]++ } for(let i = 0; i < p.n; i++) if(c[i]) need[i] = Math.max(need[i], sum[i] / c[i] * 0.96) }
        for(let i = 0; i < p.n; i++) push(...[0, 1, 2].map(c => Q[i * 3 + c] + N[i * 3 + c] * need[i]), p.uv[i * 2], p.uv[i * 2 + 1], tones[p.tone[i]] ?? tones[0], hat ? 2 : 1, [0, 1, 2, 3].map(k => p.bone[i * 4 + k]), [0, 1, 2, 3].map(k => p.w[i * 4 + k]))
        for(const i of p.index) index.push(i + first)
    }
    for(const [id, tela] of list ?? []) await wear(id, tela)
    if(skirt)
    {
        const over = pos.length / 3
        if(skirt[2] !== undefined) await wear('sombrero_paja', skirt[2])
        // falda: de la cintura al tobillo, por fuera de la cadera, con pliegues que se abren hacia el bajo
        const hip = J[1], top = hip + 0.13, low = 0.085, A = 56, R = 22, first = pos.length / 3, colour = lin(skirt[0]), apron = skirt[1] && lin(skirt[1]), wide = (y) => { const r = new Float32Array(A); for(let j = 0; j < count; j++) { if(Math.abs(body[j * 3 + 1] - y) > 0.03) continue; const b = H[j * 4]; if((b >= 6 && b <= 9) || (b >= 14 && b <= 17) || b > 21) continue; const x = body[j * 3], z = body[j * 3 + 2], a = Math.round((Math.atan2(x, z) / (Math.PI * 2) + 1) * A) % A, d = Math.hypot(x, z); for(let k = -2; k <= 2; k++) { const q = (a + k + A) % A; r[q] = Math.max(r[q], d) } } for(let j = 0; j < over; j++) { if(Math.abs(pos[j * 3 + 1] - y) > 0.03 || bones[j * 4] >= 6) continue; const x = pos[j * 3], z = pos[j * 3 + 2], a = Math.round((Math.atan2(x, z) / (Math.PI * 2) + 1) * A) % A, d = Math.hypot(x, z); if(y > hip + 0.02) for(let k = -1; k <= 1; k++) { const q = (a + k + A) % A; r[q] = Math.max(r[q], d) } } return r }
        let last = null; const tela = []
        for(let i = 0; i <= R; i++)
        {
            const t = i / R, y = top + (low - top) * t, r = wide(y), flare = Math.pow(t, 0.8)
            for(let q = 0; q < 3; q++) { const s = r.slice(); for(let k = 0; k < A; k++) s[k] = Math.max(r[k], (r[(k + 1) % A] + r[(k + A - 1) % A]) / 2); r.set(s) }
            const ring = []
            for(let j = 0; j <= A; j++)
            {
                const a = j / A * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), form = Math.hypot(s * (0.13 + flare * 0.2), c * (0.105 + flare * (c < 0 ? 0.34 : 0.26)))
                let d = Math.max(r[j % A] + 0.012, form, last ? last[j] + 0.0015 : 0); ring.push(d); d += Math.sin(a * 15 + Math.sin(a * 3) * 1.4) * 0.014 * Math.min(1, t * 2.2) * (c > 0.6 ? 0.45 : 1)
                const x = s * d, side = Math.min(1, Math.max(0, x / 0.13 * 0.5 + 0.5)), leg = Math.min(1, Math.max(0, (hip + 0.02 - y) / 0.2)), knee = Math.min(1, Math.max(0, (J[11 * 3 + 1] + 0.1 - y) / 0.24)), low4 = knee > 0
                const band = t < 0.05, put = (out, c2) => push(s * (d + out), y, c * (d + out), 0, 0, c2, 0, low4 ? [26, 27, 28, 29] : [0, 26, 27, 0], low4 ? [side * (1 - knee), (1 - side) * (1 - knee), side * knee, (1 - side) * knee] : [1 - leg, leg * side, leg * (1 - side), 0]); put(0, colour.map(v => v * (band ? 0.6 : 1))); if(apron) tela.push(() => put(c > 0.46 && t < 0.8 || t < 0.1 ? 0.011 : -0.006, apron))
                if(i && j && !(apron && c > 0.56 && Math.cos((j - 1) / A * Math.PI * 2) > 0.56 && t > 0.1 && t < 0.76)) { const o = first + i * (A + 1) + j; index.push(o - A - 2, o - 1, o - A - 1, o - A - 1, o - 1, o) }
            }
            last = ring
        }
        // delantal: otra tela por encima, con su cinta a la cintura
        if(apron) { const one = pos.length / 3; for(const f of tela) f(); for(let i = 1; i <= R; i++) for(let j = 1; j <= A; j++) { const c = Math.cos((j - 0.5) / A * Math.PI * 2); if((c > 0.5 && i / R <= 0.8) || i === 1) { const o = one + i * (A + 1) + j; index.push(o - A - 2, o - 1, o - A - 1, o - A - 1, o - 1, o) } } }
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2)); out.setAttribute('tono', new THREE.Float32BufferAttribute(col, 4)); out.setAttribute('huesos', new THREE.Float32BufferAttribute(bones, 4)); out.setAttribute('pesos', new THREE.Float32BufferAttribute(weights, 4)); out.setIndex(index); out.computeVertexNormals()
    out.boundingSphere = new THREE.Sphere(new V(0, 0.9, 0), 1.6); return out
}

// herramientas eléctricas y viseras de plástico: fuera
function quitar(model)
{
    if(FALDA[model.name] && !model.limpio)
    {
        // bajo la falda no hacen falta piernas: así no asoman al andar
        model.limpio = true; for(const g of [model.geometry, model.far]) { const H = g.attributes.huesos, P = g.attributes.position, I = g.index, keep = [], leg = (i) => [10, 11, 18, 19].includes(H.getX(i)) && P.getY(i) > 0.17 && P.getY(i) < model.P[1] + 0.02; for(let i = 0; i < I.count; i += 3) if(![0, 1, 2].every(k => leg(I.getX(i + k)))) keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); g.setIndex(keep) }
        return
    }
    const test = /^Construction/.test(model.name) ? (u, v) => u > 0.5 && v > 0.69 : model.name === 'Wood_Male_01' ? (u, v) => u > 0.55 && v > 0.8 : null; if(!test || model.limpio) return; model.limpio = true
    for(const g of [model.geometry, model.far]) { const U = g.attributes.uv, I = g.index, keep = []; for(let i = 0; i < I.count; i += 3) if(![0, 1, 2].every(k => test(U.getX(I.getX(i + k)), U.getY(I.getX(i + k))))) keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2)); g.setIndex(keep) }
}

// paño escaneado con las costuras y pliegues de cada prenda. `head`: fila de la cabeza, para quitarse el sombrero al acostarse
export function pano(position, dye)
{
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 0.92 }), t = attribute('tono', 'vec4'), relief = tex('ropa_n.webp'), shade = tex('ropa_d.webp'), made = step(0.5, t.w), s = texture(shade, uv()), q = positionGeometry
    relief.flipY = shade.flipY = false; m.name = 'atuendo'; m.userData.snow = 'body'; m.userData.live = true; m.positionNode = position
    const thread = texture(tex('ropa_t.webp'), vec2(q.x.add(q.z.mul(0.8)), q.y).div(0.27)).r.sub(0.5).mul(0.9).add(1), own = fract(dye.x.mul(57).add(dye.z.mul(91))).mul(0.5).add(0.75), base = t.rgb.mul(thread).mul(own)
    m.colorNode = mix(base, mix(base.mul(s.r.mul(2)), base.mul(1.5).add(0.03), s.g.mul(0.7)), made); m.normalNode = normalMap(mix(vec3(0.5, 0.5, 1), texture(relief, uv()).xyz, made), vec2(1, -1)); m.roughnessNode = float(0.92); return m
}
