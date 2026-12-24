import { color, float, floor, hash, mix, positionWorld, smoothstep, step, vec3 } from 'three/tsl'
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
