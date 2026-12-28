import * as THREE from 'three/webgpu'
import { Fn, Loop, float, int, vec2, vec3, vec4, mix, smoothstep, texture, exp } from 'three/tsl'
import { GRID, height } from './wild.js'
import { day } from './daylight.js'
import { air } from './Aire.js'

// Lo que se ve reflejado en el agua: montes y árboles de verdad, no una mancha. Una textura guarda, cada 4 m, la altura del
// terreno (r), la de la copa que haya encima (g) y si es un cerezo (b) o un árbol de otoño (a); el rayo reflejado
// la recorre a zancadas cada vez más largas. Cuesta dieciséis lecturas por píxel de agua, y ningún dibujo de más.
const GRID_GRANDE = GRID.w > 4000; let subida = false
export const mirror = { on: true }
const W = (GRID.w - 1) / 2 + 1, H = (GRID.h - 1) / 2 + 1, CELL = GRID.cell * 2
let map = null, data = null
const half = THREE.DataUtils.toHalfFloat
function relief()
{
    if(map) return map
    data = new Uint16Array(W * H * 4)
    for(let j = 0; j < H; j++) for(let i = 0; i < W; i++) data[(j * W + i) * 4] = half(height[Math.min(GRID.h - 1, j * 2) * GRID.w + Math.min(GRID.w - 1, i * 2)])
    map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true
    return map
}
// cada árbol del mundo se apunta aquí (Horizon.billboards los ve pasar a todos)
export function standsHere(items)
{
    relief(); const from = THREE.DataUtils.fromHalfFloat
    for(const it of items)
    {
        const k = (Math.round((it.z - GRID.z0) / CELL) * W + Math.round((it.x - GRID.x0) / CELL)) * 4; if(!(k >= 0 && k < data.length)) continue
        const top = it.size * 0.82; if(top <= from(data[k + 1])) continue
        const c = it.tint, warm = c ? Math.min(1, Math.max(0, (c[0] - c[1]) * 1.4)) : 0
        data[k + 1] = half(top); data[k + 2] = half(it.tile === 2 ? 1 : 0); data[k + 3] = half(warm)
    }
    if(!GRID_GRANDE || !subida) map.needsUpdate = true; subida = true
}

// devuelve color (rgb) y cuánto tapa el cielo (a)
export const landscape = (origin, ray, speck) => Fn(() =>
{
    const t = float(4).toVar(), open = float(1).toVar(), sum = vec3(0).toVar(), size = vec2((W - 1) * CELL, (H - 1) * CELL), texel = vec2(W, H)
    Loop({ start: int(0), end: int(16), type: 'int', condition: '<' }, () =>
    {
        const p = origin.add(ray.mul(t)), at = p.xz.sub(vec2(GRID.x0, GRID.z0)).div(size).mul(texel.sub(1)).add(0.5).div(texel), r = texture(relief(), at).level(0)
        const ground = r.x, crown = r.y.mul(speck.mul(0.7).add(0.62)), soft = t.mul(0.022).add(0.12)
        const land = smoothstep(soft.negate(), soft, ground.sub(p.y)), tree = smoothstep(soft.negate(), soft.mul(3), ground.max(-0.3).add(crown).sub(p.y)).mul(smoothstep(0.6, 2.5, r.y))
        const rock = smoothstep(14, 34, ground.add(speck.mul(14))), snowy = smoothstep(84, 100, ground.add(speck.mul(10)))
        const hill = mix(mix(vec3(0.085, 0.13, 0.035), vec3(0.17, 0.155, 0.135), rock), vec3(0.5, 0.54, 0.62), snowy)
        const leaf = mix(mix(vec3(0.028, 0.062, 0.02), vec3(0.5, 0.25, 0.32), r.z), vec3(0.3, 0.13, 0.03), r.w)
        const body = mix(hill, leaf, tree.mul(land.oneMinus().mul(0.35).add(0.65))).mul(day.ambient.mul(0.7).add(day.shine.mul(0.55)))
        const hit = land.max(tree).mul(open), far = exp(t.mul(-0.0013)); sum.addAssign(mix(day.haze, body, far).mul(hit)); open.mulAssign(hit.div(open.max(1e-4)).oneMinus())
        t.mulAssign(1.37)
    })
    return vec4(sum, open.oneMinus())
})()
