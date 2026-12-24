import * as THREE from 'three/webgpu'
import { Fn, positionWorld, positionView, cameraPosition, vec4, float, mix, smoothstep, exp, dot, max, pow, output } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'

// El aire entre la cámara y las cosas. Tres capas:
//  · la niebla de siempre (scene.fog), que Snow.js acerca cuando nieva
//  · la bruma del día: azulea y aclara lo lejano, más espesa abajo que en las cumbres
//  · la neblina del amanecer y del anochecer, pegada al suelo de los valles y al agua
// y todo ello se tiñe de la luz del sol al mirar hacia él.
const near = uniform(120), far = uniform(900), tint = uniform(new THREE.Color('#cdc6cc')), haze = uniform(0.00085), mist = uniform(0), clear = uniform(1)

// cuánto aire se atraviesa entre dos alturas, si se enrarece a razón de 1/e cada `scale` metros
const path = (y0, y1, scale) => { const a = y0.max(-2).div(scale), b = y1.max(-2).div(scale), d = b.sub(a); return mix(exp(a.negate()).sub(exp(b.negate())).div(d.abs().max(1e-3).mul(d.sign().add(1e-6).sign())), exp(a.negate()), smoothstep(0.02, 0.002, d.abs())) }

// la misma cuenta para quien no usa la niebla de la escena (montes y arboledas lejanas)
export const air = (rgb) => Fn(() =>
{
    const ray = positionWorld.sub(cameraPosition), d = ray.length().toVar(), v = ray.div(d.max(1e-3)), y0 = cameraPosition.y, y1 = positionWorld.y
    const storm = smoothstep(near, far, positionView.z.negate())
    const thin = exp(d.mul(haze).mul(path(y0, y1, float(140))).negate()), low = exp(max(d.sub(18), 0).mul(mist).mul(path(y0, y1, float(5.5))).negate())
    const cover = float(1).sub(storm.oneMinus().mul(thin).mul(low))
    // hacia el sol, el aire se enciende; a su espalda, azulea
    const s = max(dot(v, day.sun), 0), warm = pow(s, 7).mul(0.62).add(pow(s, 40).mul(0.5)).mul(clear).mul(day.night.oneMinus())
    const tone = mix(mix(day.haze, tint, smoothstep(60, 700, d).mul(0.75).add(0.25)), day.shine.mul(1.05), warm.min(0.85))
    return mix(rgb, tone, cover)
})()
export function installAir(scene) { scene.fogNode = vec4(air(output.rgb), output.a) }

// se llama cada fotograma, después de Snow.atmosphere
export function updateAir(scene, hour, cloud)
{
    const f = scene.fog, S = THREE.MathUtils.smoothstep; near.value = f.near; far.value = f.far; tint.value.copy(f.color)
    const h = hour % 24, dawn = S(h, 4.6, 6.2) * (1 - S(h, 7.4, 9.6)), dusk = S(h, 17.4, 18.8) * (1 - S(h, 21, 23.5) * 0.6)
    clear.value = 1 - cloud; mist.value = dawn * 0.011 + dusk * 0.0035; haze.value = 0.00085 + dawn * 0.0005 + dusk * 0.0003
}
