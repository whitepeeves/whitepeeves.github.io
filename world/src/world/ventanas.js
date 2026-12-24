import * as THREE from 'three/webgpu'
import { attribute, color, exp, float, floor, fract, hash, mix, modelWorldMatrix, oneMinus, positionWorld, sin, smoothstep, step, varying, vec2, vec3 } from 'three/tsl'
import { day } from './daylight.js'

// Ventanas y faroles que saben la hora que es. De día, el cristal es oscuro y refleja el cielo, con la penumbra de la habitación detrás; al
// caer la tarde se van encendiendo casa por casa, cada una con su tono de luz, y alguna se queda a oscuras.
const house = () => { const c = floor(positionWorld.xz.div(7.3)); return hash(c.x.mul(57.1).add(c.y.mul(131.7)).add(900)) }
export function windowPane(m)
{
    if(m.userData.pane) return m; m.userData.pane = true
    const who = house(), late = smoothstep(who.mul(0.35).add(0.05), who.mul(0.35).add(0.3), day.night).mul(step(0.12, who)), lit = late.max(step(0.9, who).mul(0.22)), rise = positionWorld.y.mul(0.9).fract()
    m.colorNode = mix(mix(color('#12181c'), color('#27323a'), who), color('#e8b872'), lit.mul(0.6)); m.roughnessNode = float(0.07); m.metalnessNode = float(0); m.map = null
    m.emissiveNode = mix(color('#ffa64a'), color('#ffd08a'), who).mul(lit).mul(rise.mul(0.3).add(0.95)).add(vec3(0.02, 0.026, 0.032).mul(day.ambient))
    return m
}
export function lanternGlass(m, strength = 2.4)
{
    if(m.userData.pane) return m; m.userData.pane = true
    const on = smoothstep(0.03, 0.4, day.night); m.colorNode = mix(color('#a9a691'), color('#ffe2a8'), on); m.roughnessNode = float(0.2)
    m.emissiveNode = color('#ffb04a').mul(on.mul(strength).add(0.05)); return m
}

// Cada cristal de una fachada, por separado: a sus vértices se les apunta un número propio y por dónde caen dentro del hueco (0..1), para que
// una ventana se encienda entera y no a trozos. atributo vano: [azar, a lo ancho, a lo alto]
export function vanos(geometry)
{
    if(geometry.attributes.vano || !geometry.index) return
    const p = geometry.attributes.position, ix = geometry.index.array, up = Int32Array.from({ length: p.count }, (_, i) => i), find = i => { while(up[i] !== i) i = up[i] = up[up[i]]; return i }
    for(let t = 0; t < ix.length; t += 3) { up[find(ix[t + 1])] = find(ix[t]); up[find(ix[t + 2])] = find(ix[t]) }
    const boxes = new Map(); for(let i = 0; i < p.count; i++) { const r = find(i); let b = boxes.get(r); if(!b) boxes.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for(let k = 0; k < 3; k++) { const v = p.getComponent(i, k); b[k] = Math.min(b[k], v); b[k + 3] = Math.max(b[k + 3], v) } }
    const out = new Float32Array(p.count * 3)
    for(let i = 0; i < p.count; i++)
    {
        const b = boxes.get(find(i)), k = b[3] - b[0] > b[5] - b[2] ? 0 : 2, h = Math.sin((b[0] + b[3]) * 12.9898 + (b[1] + b[4]) * 78.233 + (b[2] + b[5]) * 37.719) * 43758.5453
        out[i * 3] = h - Math.floor(h); out[i * 3 + 1] = (p.getComponent(i, k) - b[k]) / (b[k + 3] - b[k] || 1); out[i * 3 + 2] = (p.getY(i) - b[1]) / (b[4] - b[1] || 1)
    }
    geometry.setAttribute('vano', new THREE.BufferAttribute(out, 3))
}
// cristal de la ciudad: de día, oscuro con visillos en penumbra; de noche se van encendiendo, con cortinas a los lados y la lámpara más arriba del centro
export function townGlass(m)
{
    const v = attribute('vano', 'vec3'), site = floor(modelWorldMatrix.element(3).xz.mul(0.31)), who = varying(fract(v.x.add(hash(site.x.mul(31.7).add(site.y.mul(17.3)).add(500))))), tone = fract(who.mul(7.31))
    const drawn = mix(0.06, 0.3, fract(who.mul(13.7))), side = v.y.sub(0.5).abs().mul(2), cloth = smoothstep(oneMinus(drawn), oneMinus(drawn).add(0.05), side.add(v.z.mul(-0.1))), fold = sin(v.y.mul(95).add(who.mul(20))).mul(0.18).add(0.72)
    const lit = smoothstep(who.mul(0.35).add(0.05), who.mul(0.35).add(0.3), day.night).mul(step(0.36, tone)), lamp = exp(vec2(v.y.sub(0.5), v.z.sub(0.62)).length().mul(-2.1))
    const linen = mix(color('#c8b48e'), color('#a8543a'), step(0.72, fract(who.mul(3.9)))).mul(fold), room = mix(color('#ff9d3c'), color('#ffc98a'), fract(who.mul(5.3))).mul(lamp.mul(1.25).add(0.22))
    m.colorNode = mix(color('#171e24'), linen.mul(0.3), cloth.mul(0.85)); m.roughnessNode = float(0.09); m.metalnessNode = float(0)
    m.emissiveNode = mix(room, room.mul(linen).mul(1.1), cloth).mul(lit).mul(1.15).add(vec3(0.018, 0.023, 0.028).mul(day.ambient))
    return m
}
