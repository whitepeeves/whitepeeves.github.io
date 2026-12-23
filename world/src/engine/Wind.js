import { vec2, Fn, texture } from 'three/tsl'
import { uniform } from './Still.js'

// Sistema de viento del portfolio antiguo (Wind.js). La lógica de offsetNode es idéntica:
// dos capas de ruido Perlin que viajan en la dirección del viento y desplazan cada punto.
// Solo se quitó la dependencia del singleton Game (debug, weather, ticker).
export class Wind
{
    constructor(noises)
    {
        this.noises = noises

        this.angle = Math.PI * 0.6
        this.direction = uniform(vec2(
            Math.sin(this.angle),
            Math.cos(this.angle),
        ))
        this.positionFrequency = uniform(0.5)
        this.strength = uniform(0.5)
        this.travel = uniform(vec2(0, 0)) // lo recorrido por el viento: así puede cambiar de rumbo sin saltos
        this.time = 0
        this.gust = 0.5
        this.force = 1 // las ventiscas multiplican la velocidad del aire
        this.timeFrequency = 0.1

        this.offsetNode = Fn(([position]) =>
        {
            const remapedPosition = position.mul(this.positionFrequency)

            const noiseUv1 = remapedPosition.xy.mul(0.2).add(this.travel).xy
            const noise1 = texture(this.noises.perlin, noiseUv1).r.sub(0.5)

            const noiseUv2 = remapedPosition.xy.mul(0.1).add(this.travel.mul(0.2)).xy
            const noise2 = texture(this.noises.perlin, noiseUv2).r.sub(0.5)

            const intensity = noise2.add(noise1)

            return vec2(this.direction.mul(intensity).mul(this.strength))
        })
    }

    // amount 0..1 -> fuerza 0.1..1, igual que remapClamp(weather.wind, 0,1, 0.1,1) del original
    setAmount(amount)
    {
        const a = Math.min(1, Math.max(0, amount))
        this.strength.value = 0.1 + a * 0.9
    }

    // Rachas: el viento sube y baja, cambia despacio de rumbo y arrecia en la cumbre
    update(delta, storm = 0)
    {
        this.time += delta
        const t = this.time
        const swell = 0.5 + 0.5 * Math.sin(t * 0.09) * Math.sin(t * 0.041 + 1.3)
        const burst = Math.pow(Math.max(0, Math.sin(t * 0.37) * Math.sin(t * 0.23 + 2.1)), 2)
        this.gust = Math.min(1, 0.22 + swell * 0.38 + burst * 0.55 + storm * 0.6)
        this.setAmount(this.gust)
        this.strength.value *= 0.55 + this.force * 0.45
        this.angle = Math.PI * 0.6 + Math.sin(t * 0.021) * 0.5
        const x = Math.sin(this.angle), z = Math.cos(this.angle)
        this.direction.value.set(x, z)
        const step = delta * this.timeFrequency * (0.35 + this.gust)
        this.travel.value.x += x * step; this.travel.value.y += z * step
    }

    // Velocidad del aire (m/s) en un punto, para lo que se mueve con física: telas, hojas, humo, copos
    at(x, z, out = { x: 0, z: 0 })
    {
        const t = this.time, eddy = Math.sin(x * 0.23 + t * 1.9) * Math.cos(z * 0.19 - t * 1.4)
        const speed = this.gust * this.force * 7.5 * (1 + eddy * 0.35 + Math.sin(t * 3.1 + x * 0.11) * 0.12)
        const a = this.angle + eddy * 0.35
        out.x = Math.sin(a) * speed; out.z = Math.cos(a) * speed
        return out
    }
}
