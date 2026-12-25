// El firme de los caminos, por dentro: los materiales de cada suelo (escaneos en tex/m/ob_*, blender/texturas_obra.py) y las mallas de cada
// trozo. De cerca la malla es fina y el relieve del escaneo la levanta de verdad, piedra a piedra; de lejos basta una cinta.
import * as THREE from 'three/webgpu'
import { texture, uv, attribute, positionLocal, normalLocal, positionWorld, cameraPosition, float, vec3, color, mix, smoothstep, step, exp, varying } from 'three/tsl'
import { tex } from './materials.js'
import { Mason, stuff } from './mason.js'
import { punto } from './calzada.js'

const NAMES = [null, 'ob_macadan', 'ob_empedrado', 'ob_adoquin'], TILE = [1, 1.7, 2, 1.25], AMP = [0, 0.03, 0.045, 0.026]
let noise = null
export const setNoise = (t) => { noise = t }

// v: metros desde el eje · lat: 0 en el eje, 1 en el borde
function material(level, fine)
{
    const n = NAMES[level], at = uv().div(TILE[level]), lat = attribute('lat', 'float'), side = lat.abs(), m = new THREE.MeshStandardNodeMaterial({ roughness: 1 })
    const map = texture(tex(`m/${n}_a.webp`, true), at), pack = texture(tex(`m/${n}_p.webp`), at), p = positionWorld.xz, big = texture(noise, p.mul(0.045)).r, mid = texture(noise, p.mul(0.31)).r, rim = side.add(mid.sub(0.5).mul(level === 1 ? 0.34 : 0.16))
    // dos rodadas bruñidas por las carretas y tierra que entra por los bordes
    const track = exp(uv().x.abs().sub(0.72).div(0.2).pow(2).negate()).mul(mid.mul(0.7).add(0.45)).clamp(0, 1), dust = smoothstep(level === 3 ? 0.86 : 0.62, 1.02, rim).mul(level === 3 ? 0.55 : 0.8)
    const face = smoothstep(0.35, 0.8, pack.b), tone = big.mul(0.42).add(0.8)
    const base = level === 1 ? map.rgb.mul(mix(color('#ffe9c8'), color('#e8c79a'), track)).mul(mix(float(1.5), float(1.72), track)) : map.rgb // el macadán es piedra caliza y polvo, no asfalto
    m.colorNode = mix(base.mul(tone).mul(mix(float(1), mix(float(0.92), float(1.14), face), track)), color('#6a523a').mul(mid.mul(0.5).add(0.7)), dust.mul(mix(float(1), float(0.45), face)))
    m.roughnessNode = pack.g.mul(mix(float(1), float(0.74), track.mul(face))).clamp(0.3, 1); m.normalMap = tex(`m/${n}_n.webp`); m.normalScale.set(1.1, 1.1); m.userData.snow = 'camino'
    if(level < 3) { m.alphaTest = 0.5; m.opacityNode = step(rim.sub(pack.b.mul(level === 2 ? 0.14 : 0.1)), 0.93) } // el borde se deshace en piedras sueltas
    // de lejos el monte se dibuja con menos detalle: la cinta sube un poco para no quedar enterrada
    const far = positionWorld.distance(cameraPosition), up = smoothstep(45, 170, far).mul(0.32); let pos = positionLocal.add(vec3(0, 1, 0).mul(up))
    if(fine) pos = positionLocal.add(normalLocal.mul(texture(tex(`m/${n}_p.webp`), at).level(1.5).b.sub(0.62).mul(AMP[level]).mul(smoothstep(13, 8, varying(far)).max(0).mul(smoothstep(1.0, 0.9, side)))))
    m.positionNode = pos; m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; return m
}
const mats = new Map()
export const firme = (level, fine) => { const k = level + (fine ? 'f' : ''); if(!mats.has(k)) mats.set(k, material(level, fine)); return mats.get(k) }
// la caja de arena donde se asientan las piedras, por delante de la obra
let bed = null; export function lecho() { if(bed) return bed; bed = new THREE.MeshStandardNodeMaterial({ roughness: 1, alphaTest: 0.5 }); const at = uv().mul(0.6), side = attribute('lat', 'float').abs(); bed.map = null; bed.colorNode = texture(tex('m/sand_a.webp', true), at).rgb.mul(0.72); bed.normalMap = tex('m/sand_n.webp'); bed.opacityNode = step(side.add(texture(noise, positionWorld.xz.mul(0.4)).r.sub(0.5).mul(0.3)), 0.95); bed.polygonOffset = true; bed.polygonOffsetFactor = -1; bed.polygonOffsetUnits = -1; return bed }
// un montón o un suelo suelto con cualquiera de estas texturas (la malla trae uv en metros)
const loose = new Map()
export function suelto(name, { tint = '#ffffff', scale = 1, metal = 0, gain = 1 } = {})
{
    const k = name + tint + scale + gain; if(loose.has(k)) return loose.get(k); const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: metal }), at = uv().mul(scale)
    if(!name.startsWith('ob_')) { m.colorNode = texture(tex(`m/${name}_a.webp`, true), at).rgb.mul(color(tint)); m.roughnessNode = texture(tex(`m/${name}_r.webp`), at).g; m.normalMap = null; loose.set(k, m); return m }
    const pack = texture(tex(`m/${name}_p.webp`), at); m.colorNode = texture(tex(`m/${name}_a.webp`, true), at).rgb.mul(color(tint)).mul(gain).mul(pack.r.mul(0.5).add(0.5)); m.roughnessNode = pack.g; m.normalMap = tex(`m/${name}_n.webp`); loose.set(k, m); return m
}

// la cinta de un camino entre a y b metros. ground(x, z): el suelo · du, dv: finura a lo largo y a lo ancho
export function cinta(r, a, b, ground, lift, { du = 0.5, dv = 0.42, wide = 1 } = {})
{
    const nu = Math.max(1, Math.ceil((b - a) / du)), W = r.ancho * wide, nv = Math.max(4, Math.ceil(W * 2 / dv)), N = (nu + 1) * (nv + 3), pos = new Float32Array(N * 3), at = new Float32Array(N * 2), lat = new Float32Array(N), index = new Uint32Array(nu * (nv + 2) * 6), P = {}; let n = 0, q = 0
    // el suelo se mira cada 40 cm y en medio se interpola: es una malla de 2 m
    const cu = Math.max(1, Math.ceil((b - a) / 0.4)), cv = Math.max(2, Math.ceil(W * 2 / 0.4)), H = new Float32Array((cu + 1) * (cv + 1)); for(let i = 0; i <= cu; i++) { punto(r, a + (b - a) * i / cu, P); for(let j = 0; j <= cv; j++) { const v = -W + 2 * W * j / cv; H[i * (cv + 1) + j] = ground(P.x - P.tz * v, P.z + P.tx * v) } }
    const high = (i, v) => { const x = i / nu * cu, y = (v + W) / (2 * W) * cv, i0 = Math.min(cu - 1, Math.floor(x)), j0 = Math.min(cv - 1, Math.max(0, Math.floor(y))), u = x - i0, w = Math.min(1, Math.max(0, y - j0)), k = i0 * (cv + 1) + j0; return (H[k] * (1 - w) + H[k + 1] * w) * (1 - u) + (H[k + cv + 1] * (1 - w) + H[k + cv + 2] * w) * u }
    for(let i = 0; i <= nu; i++)
    {
        const s = a + (b - a) * i / nu; punto(r, s, P)
        for(let j = -1; j <= nv + 1; j++) { const out = j < 0 || j > nv, v = -W + 2 * W * Math.min(nv, Math.max(0, j)) / nv, e = v / W; pos[n * 3] = P.x - P.tz * v; pos[n * 3 + 1] = high(i, v) + (out ? -0.08 : lift * (0.45 + 0.55 * (1 - e * e))); pos[n * 3 + 2] = P.z + P.tx * v; at[n * 2] = v; at[n * 2 + 1] = s; lat[n] = out ? Math.sign(v) * 1.02 : e; n++ }
        if(i) for(let j = 0; j < nv + 2; j++) { const k = i * (nv + 3) + j, o = k - nv - 3; index[q++] = o; index[q++] = o + 1; index[q++] = k; index[q++] = k; index[q++] = o + 1; index[q++] = k + 1 }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(at, 2)); g.setAttribute('lat', new THREE.BufferAttribute(lat, 1)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeVertexNormals(); return g
}

// el corro de piedra de un cruce, por debajo de las calles que llegan a él
export function corro(x, z, R, ground, lift)
{
    const na = 40, nr = 9, N = na * nr + 1, pos = new Float32Array(N * 3), at = new Float32Array(N * 2), lat = new Float32Array(N), index = []; const put = (n, a, e) => { const w = R * (1 + Math.sin(a * 3 + x) * 0.05 + Math.sin(a * 5 + z) * 0.04) * Math.min(1, e), px = x + Math.cos(a) * w, pz = z + Math.sin(a) * w; pos[n * 3] = px; pos[n * 3 + 1] = ground(px, pz) + (e > 1 ? -0.08 : lift * (0.5 + 0.5 * (1 - e * e * e))); pos[n * 3 + 2] = pz; at[n * 2] = px - x + 40; at[n * 2 + 1] = pz - z; lat[n] = e }
    put(0, 0, 0); for(let j = 0; j < nr; j++) for(let i = 0; i < na; i++) { const n = 1 + j * na + i, q = 1 + j * na + (i + 1) % na; put(n, i / na * Math.PI * 2, j === nr - 1 ? 1.02 : (j + 1) / (nr - 1)); if(!j) index.push(0, q, n); else index.push(n - na, q - na, n, n, q - na, q) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(at, 2)); g.setAttribute('lat', new THREE.BufferAttribute(lat, 1)); g.setIndex(index); g.computeVertexNormals(); return g
}

// bordillos de piedra labrada: cuatro modelos, repetidos a los dos lados
let curbs = null
export function bordillos()
{
    return curbs ??= [0, 1, 2, 3].map(i => { const k = new Mason(70 + i), g = new THREE.Group(); k.box(stuff('ob_granito'), 0.17, 0.3, 0.93 + i * 0.012, 0, -0.06, 0, { bevel: 0.022, rough: 0.004, shade: 0.92 + i * 0.05 }); const [m] = k.build(g, { distance: 0 }); return m })
}
