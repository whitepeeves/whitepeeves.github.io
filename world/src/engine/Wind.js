import { vec2, Fn, texture, uniform } from 'three/tsl'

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
        this.localTime = uniform(0)
        this.timeFrequency = 0.1

        this.offsetNode = Fn(([position]) =>
        {
            const remapedPosition = position.mul(this.positionFrequency)

            const noiseUv1 = remapedPosition.xy.mul(0.2).add(this.direction.mul(this.localTime)).xy
            const noise1 = texture(this.noises.perlin, noiseUv1).r.sub(0.5)

            const noiseUv2 = remapedPosition.xy.mul(0.1).add(this.direction.mul(this.localTime.mul(0.2))).xy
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

    update(delta)
    {
        this.localTime.value += delta * this.timeFrequency * this.strength.value
    }
}
