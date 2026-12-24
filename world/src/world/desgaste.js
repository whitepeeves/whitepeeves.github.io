import { vec2, vec4, color, mix, smoothstep, texture, positionLocal, normalWorld, modelWorldMatrix } from 'three/tsl'
import { tex } from './materials.js'

// Desgaste común: nada sale pulido. Una sola textura repetible (R desconchones, G churretes, B tono) decide dónde ha saltado la pintura,
// dónde hay óxido y por dónde ha corrido el agua. Se mide sobre la propia pieza, en metros, así que en el tren viaja con ella.
const KINDS = { // superficie desconchada, color de debajo, cuánto varía el tono, cuánta mugre
    paint: [0.13, 'oxido', 0.4, 0.42], iron: [0.2, 'oxido', 0.3, 0.3], pwood: [0.1, 'madera', 0.24, 0.3], brassm: [0.24, 'patina', 0.34, 0.25], stone: [0, null, 0.3, 0.3], wood: [0.07, 'madera', 0.22, 0.2],
}
// posición sobre la pieza, en metros (los modelos comprimidos vienen a otra escala)
const onPiece = () => positionLocal.mul(modelWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz.length())
export function worn(albedo, kind, k = 1, on = null) // on: coordenadas propias, para lo que se mueve
{
    const [cover, under, tone, dirt] = KINDS[kind] ?? KINDS.paint, map = texture(tex('m/desgaste.webp')), p = onPiece(), flat = smoothstep(0.6, 0.85, normalWorld.y.abs())
    const side = vec2(p.x.add(p.z.mul(0.86)), p.y), q = on ?? mix(side, p.xz, flat), a = map.sample(q.mul(0.62)), b = map.sample(q.mul(2.7).add(0.37))
    // tono desigual, como dado a brocha y tostado por el sol
    let c = albedo.mul(a.b.mul(0.65).add(b.b.mul(0.35)).sub(0.5).mul(tone * 2 * k).add(1))
    c = c.mul(smoothstep(0.5, 1, a.g).mul(dirt * k).oneMinus())
    if(cover)
    {
        // el dibujo grande dice el rodal y el pequeño le recorta el borde
        const hit = a.r.mul(0.72).add(b.r.mul(0.28)), edge = 1 - cover * k * 1.15, bare = smoothstep(edge - 0.018, edge + 0.018, hit), rim = smoothstep(edge - 0.07, edge - 0.01, hit).mul(bare.oneMinus())
        const below = under === 'oxido' ? mix(color('#3d2216'), color('#7d4524'), b.b) : under === 'madera' ? mix(color('#5a4a3b'), color('#8b7a66'), b.b) : mix(color('#4a3a1e'), color('#5d6a4c'), b.b)
        c = mix(c.mul(rim.mul(0.35).oneMinus()), under === 'patina' ? mix(albedo, below, 0.7) : below, bare)
    }
    return c
}

// brillo a corros: lo sobado reluce un poco, lo sucio y lo oxidado queda mate
export function dull(rough, k = 1, on = null)
{
    const map = texture(tex('m/desgaste.webp')), p = onPiece(), a = map.sample((on ?? vec2(p.x.add(p.z.mul(0.86)), p.y)).mul(1.3))
    return rough.add(a.g.mul(0.3).add(a.r.mul(0.28)).mul(k)).clamp(0, 1)
}
