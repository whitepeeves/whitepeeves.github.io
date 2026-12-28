import * as THREE from 'three/webgpu'
import { texture, Fn, vec2, vec3, float, mix, smoothstep, sin, exp, abs, max, min, mod, color } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { TUNNELS } from '../config.js'
import { VOLCANO, NUEVA, BIO, GRID } from './island.js'
import { day } from './daylight.js'

// Lo mismo que calcula island.js, para los sombreadores.
// en la isla enorme, los biomas se leen de su mapa
export const mapaBiomas = NUEVA ? new THREE.DataTexture(new Uint8Array(BIO.w * BIO.h * 4), BIO.w, BIO.h, THREE.RGBAFormat) : null
if(mapaBiomas) { mapaBiomas.minFilter = mapaBiomas.magFilter = THREE.LinearFilter; mapaBiomas.needsUpdate = true }
const pinta = (p) => texture(mapaBiomas, p.sub(vec2(GRID.x0, GRID.z0)).div(BIO.cell).add(0.5).div(vec2(BIO.w, BIO.h))).level(0), alza = (v) => v.mul(2).sub(1).max(0), baja = (v) => v.mul(-2).add(1).max(0)
const wave = (x, k, o = 0) => sin(x.mul(k).add(o))
const ocasoNode = (p) => smoothstep(-1870, -1935, p.x)
const coloradaNode = (p) => smoothstep(-1945, -2030, p.x.add(wave(p.y, 0.021).mul(20))).mul(smoothstep(-1470, -1390, p.y.add(wave(p.x, 0.017).mul(18))))
const ambarNode = (p) => ocasoNode(p).mul(smoothstep(-1400, -1490, p.y.add(wave(p.x, 0.017).mul(18))))
export const aridNode = (p) => NUEVA ? pinta(p).r : max(coloradaNode(p), smoothstep(1130, 1240, p.x.add(wave(p.y, 0.021).mul(20))).mul(smoothstep(-1080, -1190, p.y.add(wave(p.x, 0.017).mul(18)))), smoothstep(158, 236, p.x.add(wave(p.y, 0.021).mul(20))).mul(smoothstep(-300, -372, p.y)).mul(smoothstep(626, 566, p.x.add(wave(p.y, 0.03).mul(12)))).mul(smoothstep(-830, -775, p.y)))
export const coldNode = (p) =>
{
    if(NUEVA) return pinta(p).g
    const old = smoothstep(-800, -884, p.y.add(wave(p.x, 0.013).mul(20))).mul(smoothstep(-340, -260, p.x)).mul(smoothstep(650, 560, p.x))
    const d = vec2(p.x.sub(150).mul(0.86), p.y.add(1960)).length().add(sin(p.x.mul(0.011).add(p.y.mul(0.006))).mul(44)).add(sin(p.y.mul(0.019).sub(p.x.mul(0.008))).mul(26)).add(sin(p.x.mul(0.047).add(p.y.mul(0.039))).mul(9))
    return mix(old, smoothstep(640, 470, d), smoothstep(-1230, -1330, p.y))
}
export const ashNode = (p) => smoothstep(285, 175, p.sub(vec2(VOLCANO.x, VOLCANO.z)).length().mul(NUEVA ? 0.5 : 1).add(sin(p.x.mul(0.027).add(p.y.mul(0.019))).mul(22)))
export const autumnNode = (p) => NUEVA ? alza(pinta(p).b) : max(ambarNode(p), smoothstep(-236, -300, p.x).mul(smoothstep(-860, -780, p.x)).mul(smoothstep(-448, -500, p.y.add(wave(p.x, 0.03).mul(16)))).mul(smoothstep(-1330, -1230, p.y)).mul(coldNode(p).oneMinus()))
export const marshNode = (p) => NUEVA ? baja(pinta(p).b) : ocasoNode(p).oneMinus().mul(smoothstep(-860, -930, p.x.add(wave(p.y, 0.017).mul(24))).mul(smoothstep(-1010, -870, p.y.add(wave(p.x, 0.013).mul(46)).add(wave(p.x, 0.037).mul(18)))).mul(smoothstep(-290, -360, p.y.add(wave(p.x, 0.014).mul(20)))))
export const redwoodNode = (p) => NUEVA ? alza(pinta(p).a) : ocasoNode(p).oneMinus().mul(smoothstep(-420, -520, p.x)).mul(smoothstep(-1420, -1500, p.y))
export const goldenNode = (p) => NUEVA ? baja(pinta(p).a) : smoothstep(584, 640, p.x).mul(smoothstep(-540, -470, p.y))
export const snowlineNode = (p) => NUEVA ? float(345).sub(coldNode(p).mul(375)) : float(96).sub(coldNode(p).mul(128))
// nieves perpetuas a una altura: 0 por debajo de la línea, 1 siete metros más arriba
export const eternalNode = (p, y) => { const line = snowlineNode(p); return smoothstep(line, line.add(7), y) }

// ── Luz de los túneles: el día que entra por las bocas, un farol cada 16 m a lados alternos y el foco del tren
export const LAMP = { gap: 16, height: 3.45 }
export const beam = uniform(new THREE.Vector4(0, 0, 0, 0)) // x, z, sentido (±1 en z) y potencia del foco
// luz que llega a un punto p de la bóveda, con su normal n (vector unitario) hacia dentro; t es el túnel
export const boreLight = (p, n, t) =>
{
    const deep = max(min(float(t.z0).sub(p.z), p.z.sub(t.z1)), 0)
    // el día se apaga según se entra
    const sky = exp(deep.mul(-0.16)).mul(0.62).add(exp(deep.mul(-0.05)).mul(0.14)).mul(day.ambient).add(vec3(0.035, 0.028, 0.02))
    let sum = vec3(sky)
    // los faroles de cada lado van cada 32 m
    for(const side of [-1, 1])
    {
        const s = float(t.z0).sub(p.z).add(side > 0 ? 8 : 24), dz = mod(s, 32).sub(16), l = vec3(float(t.x + side * 2.25).sub(p.x), float(LAMP.height).sub(p.y), dz)
        const d2 = l.dot(l), lit = max(n.dot(l.div(d2.sqrt().max(0.001))), 0).mul(0.85).add(0.15)
        sum = sum.add(color('#ffb560').mul(lit.mul(4.6).div(d2.mul(0.62).add(0.55))))
    }
    const ahead = p.z.sub(beam.y).mul(beam.z), near = smoothstep(4, 1.5, abs(float(t.x).sub(beam.x)))
    return sum.add(color('#ffe9bf').mul(beam.w).mul(near).mul(smoothstep(-1, 5, ahead)).mul(exp(ahead.max(0).mul(-0.045))).mul(1.1))
}

// lo que queda de la luz de fuera sobre cualquier cosa que esté en un túnel
export const tunnelShade = Fn(([p]) =>
{
    let k = float(0), z = float(0)
    for(const t of TUNNELS)
    {
        const inside = smoothstep(4.6, 3.6, abs(p.x.sub(t.x))).mul(smoothstep(8, 6.5, p.y)), deep = min(float(t.z0).sub(p.z), p.z.sub(t.z1))
        k = max(k, inside.mul(float(1).sub(exp(max(deep.add(1), 0).mul(-0.13)))).mul(smoothstep(-1, 1, deep)))
        z = z.add(inside.mul(float(t.z0).sub(p.z)))
    }
    // junto a cada farol, algo de luz cálida
    const dz = mod(z.add(8), LAMP.gap).sub(LAMP.gap / 2), warm = color('#ffb971').mul(exp(dz.mul(dz).mul(-0.05)).mul(0.42).add(0.07))
    return mix(vec3(1), warm, k)
})
