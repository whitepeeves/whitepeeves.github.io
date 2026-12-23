import * as THREE from 'three/webgpu'
import { vec3, vec2, smoothstep, length } from 'three/tsl'
import { uniform } from './Still.js'

// Lo que pisa el jugador se aparta y tarda un momento en levantarse: un rastro de puntos con fuerza decreciente,
// que leen el césped, las mieses, las flores, los juncos y los arbustos.
const N = 6
class Tread
{
    constructor()
    {
        this.points = Array.from({ length: N }, () => uniform(new THREE.Vector4(0, 0, 0, 0.7))) // x, z, fuerza, radio
        this.last = { x: 1e9, z: 0 }; this.next = 1
    }

    // empuje en un punto del suelo: x, z hacia fuera; y, cuánto se aplasta
    pushNode(xz)
    {
        let sum = vec3(0)
        for(const p of this.points)
        {
            const d = xz.sub(vec2(p.x, p.y)), l = length(d).max(0.001), k = smoothstep(p.w, p.w.mul(0.12), l).mul(p.z)
            sum = sum.add(vec3(d.x.div(l).mul(k), k, d.y.div(l).mul(k)))
        }
        return sum
    }

    update(dt, position, ground, speed)
    {
        const [now, ...trail] = this.points, near = Math.max(0, 1 - Math.max(0, position.y - ground) * 1.6)
        now.value.set(position.x, position.z, near, 0.62)
        for(const p of trail) p.value.z *= Math.exp(-dt * 0.9)
        if(near > 0.4 && Math.hypot(position.x - this.last.x, position.z - this.last.z) > 0.5)
        {
            this.last = { x: position.x, z: position.z }
            this.points[this.next].value.set(position.x, position.z, 0.85, 0.5 + Math.min(0.2, speed * 0.03)); this.next = this.next % (N - 1) + 1
        }
    }
}
export const tread = new Tread()
