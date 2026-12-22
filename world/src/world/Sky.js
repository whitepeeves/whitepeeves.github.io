import * as THREE from 'three/webgpu'
import { Fn, vec2, vec3, float, uniform, normalize, positionLocal, dot, max, pow, mix, smoothstep, texture, time, color } from 'three/tsl'

// Cielo con degradado, sol y nubes. Las nubes salen de la misma textura Perlin que usa el viento.
export class Sky
{
    constructor({ scene, noises, sunDirection })
    {
        this.horizon = new THREE.Color('#d6e8ee')
        this.zenith = new THREE.Color('#4a8bd4')

        const sunDir = uniform(sunDirection.clone().normalize())
        const horizonU = uniform(this.horizon)
        const zenithU = uniform(this.zenith)

        const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
        material.colorNode = Fn(() =>
        {
            const dir = normalize(positionLocal)
            const h = dir.y.max(0)

            const sky = mix(horizonU, zenithU, pow(h, 0.5))

            const s = max(dot(dir, sunDir), 0)
            const glow = pow(s, 18).mul(0.35).add(pow(s, 220).mul(2.2))
            const sunColor = vec3(1.0, 0.86, 0.62)

            const cloudUv = dir.xz.div(dir.y.add(0.32)).mul(0.28)
            const drift = vec2(time.mul(0.0035), time.mul(0.0012))
            const warp = texture(noises.perlin, cloudUv.mul(1.3)).r.sub(0.5).mul(0.22)
            const n1 = texture(noises.perlin, cloudUv.add(drift).add(warp)).r
            const n2 = texture(noises.perlin, cloudUv.mul(2.7).add(drift.mul(1.6))).r
            const n3 = texture(noises.perlin, cloudUv.mul(7.3).add(warp).add(drift.mul(2.4))).r
            const density = n1.mul(0.6).add(n2.mul(0.27)).add(n3.mul(0.13))
            const cloud = smoothstep(0.5, 0.78, density).mul(smoothstep(0.015, 0.22, dir.y))
            // panzas en sombra y bordes encendidos hacia el sol
            const body = mix(vec3(1.0, 0.9, 0.8), vec3(0.6, 0.57, 0.72), smoothstep(0.56, 0.82, density))
            const rim = pow(s, 4).mul(float(1).sub(smoothstep(0.5, 0.72, density)))
            const cloudShade = body.add(vec3(1.0, 0.62, 0.34).mul(rim.mul(0.9)))

            const base = sky.add(sunColor.mul(glow))
            return mix(base, cloudShade, cloud.mul(0.92))
        })()

        this.mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = -1
        scene.add(this.mesh)
    }

    update(cameraPosition)
    {
        this.mesh.position.copy(cameraPosition)
    }
}
