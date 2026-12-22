import { Fn, vec2, float, length, dot, clamp, smoothstep, texture, mix } from 'three/tsl'

// Mapa de dónde crece la hierba, calculado en la GPU a partir de formas (claros y senderos).
// Sustituye a la textura de terreno del proyecto antiguo, que estaba pintada para su mapa.
// Devuelve 1 donde hay hierba y 0 donde hay tierra/camino. Los bordes se rompen con ruido Perlin.
//
// shapes: { type:'circle', x, z, r, soft?, strength? }
//         { type:'path', ax, az, bx, bz, r, soft?, strength? }
export function createGrassMask(noises, shapes)
{
    return Fn(([p]) =>
    {
        const m = float(1).toVar()
        const wobble = texture(noises.perlin, p.mul(0.045)).r.sub(0.5).mul(1.6)
        const fine = texture(noises.perlin, p.mul(0.31)).r.sub(0.5).mul(0.5)

        for(const s of shapes)
        {
            let d
            if(s.type === 'circle')
            {
                d = length(p.sub(vec2(s.x, s.z))).sub(s.r)
            }
            else
            {
                const a = vec2(s.ax, s.az)
                const ba = vec2(s.bx - s.ax, s.bz - s.az)
                const pa = p.sub(a)
                const h = clamp(dot(pa, ba).div(dot(ba, ba)), 0, 1)
                d = length(pa.sub(ba.mul(h))).sub(s.r)
            }

            const soft = s.soft ?? 0.9
            const strength = s.strength ?? 1
            const edge = smoothstep(0, soft, d.add(wobble).add(fine))
            m.mulAssign(mix(float(1 - strength), float(1), edge))
        }

        return m
    })
}
