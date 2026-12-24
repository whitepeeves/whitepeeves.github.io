import * as THREE from 'three/webgpu'
import { Fn, vec2, vec3, float, normalize, positionLocal, positionWorld, dot, max, pow, mix, smoothstep, texture, time, floor, hash, fract, length, sin } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'
import { valueNoise } from './noise.js'

// Cielo con degradado, sol y dos capas de nubes: cúmulos con volumen (su sombra sale de mirar la densidad
// un poco más hacia el sol) y cirros altos.

// Textura de nube que se repite sin costuras: R forma general, G borlas (celdas), B detalle fino
function cloudTexture(size = 512)
{
    const data = new Uint8Array(size * size * 4)
    const noise = valueNoise(12)
    const tiled = (x, y, period) =>
    {
        // mezcla de las cuatro copias para que el borde encaje
        const fx = x / period, fy = y / period
        return noise(x, y) * (1 - fx) * (1 - fy) + noise(x - period, y) * fx * (1 - fy) + noise(x, y - period) * (1 - fx) * fy + noise(x - period, y - period) * fx * fy
    }
    const fractal = (u, v, base, octaves) =>
    {
        let sum = 0, amp = 0.5, total = 0, f = base
        for(let i = 0; i < octaves; i++) { sum += tiled(u * f, v * f, f) * amp; total += amp; amp *= 0.55; f *= 2 }
        return sum / total
    }
    const rand = (x, y, s) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 19.19) * 43758.5453; return n - Math.floor(n) }
    const cells = (u, v, count) =>
    {
        const x = u * count, y = v * count, ix = Math.floor(x), iy = Math.floor(y)
        let best = 9
        for(let j = -1; j <= 1; j++) for(let i = -1; i <= 1; i++)
        {
            const cx = ix + i, cy = iy + j, wx = (cx + count) % count, wy = (cy + count) % count
            best = Math.min(best, Math.hypot(cx + rand(wx, wy, 1) - x, cy + rand(wx, wy, 2) - y))
        }
        return Math.max(0, 1 - best)
    }
    const channel = (f) =>
    {
        const out = new Float32Array(size * size)
        let lo = Infinity, hi = -Infinity
        for(let j = 0; j < size; j++) for(let i = 0; i < size; i++)
        {
            const v = f(i / size, j / size)
            out[j * size + i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v)
        }
        return out.map(v => (v - lo) / (hi - lo))
    }
    const r = channel((u, v) => fractal(u, v, 4, 6))
    const g = channel((u, v) => cells(u, v, 6) * 0.6 + cells(u, v, 13) * 0.28 + cells(u, v, 27) * 0.12)
    const b = channel((u, v) => fractal(u, v, 24, 4))
    for(let k = 0; k < size * size; k++) { data[k * 4] = r[k] * 255; data[k * 4 + 1] = g[k] * 255; data[k * 4 + 2] = b[k] * 255; data[k * 4 + 3] = 255 }
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.needsUpdate = true
    return map
}

export class Sky
{
    constructor({ scene, sunDirection })
    {
        this.horizon = new THREE.Color('#d6e8ee')
        this.zenith = new THREE.Color('#4a8bd4')

        const sunDir = day.disc, moonDir = vec3(0.45, 0.72, 0.42).normalize()
        const horizonU = uniform(this.horizon)
        const zenithU = uniform(this.zenith)
        const clouds = this.clouds = cloudTexture()
        this.overcast = uniform(0); this.veil = uniform(0); this.fog = uniform(new THREE.Color('#d3dbe8'))

        const material = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
        material.colorNode = Fn(() =>
        {
            const dir = normalize(positionLocal)
            const h = dir.y.max(0)
            const sky = mix(horizonU, zenithU, pow(h, 0.55))
            const s = max(dot(dir, sunDir), 0)
            const glow = pow(s, 18).mul(0.35).add(pow(s, 220).mul(2.2)).add(smoothstep(0.99955, 0.9997, s).mul(9)).mul(smoothstep(-0.12, 0.05, sunDir.y))
            const sunColor = vec3(1.0, 0.86, 0.62)
            // de noche: estrellas que titilan, Vía Láctea y luna llena
            const cell = dir.mul(210), id = floor(cell), rnd = hash(id.x.add(500).mul(1009).add(id.y.add(500).mul(9176)).add(id.z.add(500)))
            const star = smoothstep(0.42, 0.05, length(fract(cell).sub(0.5))).mul(smoothstep(0.984, 1.0, rnd)).mul(sin(time.mul(rnd.mul(5).add(1.5)).add(rnd.mul(90))).mul(0.3).add(0.7))
            const river = pow(max(float(1).sub(dot(dir, vec3(0.62, 0.35, -0.7).normalize()).abs().mul(3.2)), 0), 2).mul(texture(clouds, dir.xz.mul(0.35)).r)
            const mo = max(dot(dir, moonDir), 0), face = texture(clouds, dir.xz.mul(3.3)).r
            const moon = smoothstep(0.99962, 0.99972, mo).mul(face.mul(0.55).add(0.6)).mul(1.5).add(pow(mo, 900).mul(0.35)).add(pow(mo, 26).mul(0.07))
            const heavens = vec3(0.85, 0.92, 1.0).mul(star.mul(1.6).add(river.mul(0.055))).add(vec3(0.95, 0.97, 1.0).mul(moon)).mul(day.night).mul(smoothstep(0.0, 0.12, dir.y))
            const base = sky.add(sunColor.mul(glow)).add(heavens)

            const plane = dir.xz.div(dir.y.max(0).add(0.16))
            const drift = vec2(time.mul(0.0021), time.mul(0.0008))

            // cirros: jirones alargados, muy altos
            const c1 = texture(clouds, plane.mul(vec2(0.05, 0.19)).add(drift.mul(0.4))).r
            const c2 = texture(clouds, plane.mul(vec2(0.17, 0.62)).add(c1.mul(0.25))).b
            const cirrus = smoothstep(0.52, 0.86, c1.mul(0.7).add(c2.mul(0.3))).mul(0.5)
            const high = mix(base, vec3(1.0, 0.92, 0.86).mul(day.ambient), cirrus.mul(smoothstep(0.05, 0.3, dir.y)))

            // cúmulos
            const uv = plane.mul(0.13).add(drift)
            const warp = texture(clouds, uv.mul(2.1)).b.sub(0.5).mul(0.035)
            const density = (p) => texture(clouds, p.add(warp)).r.mul(0.62).add(texture(clouds, p.mul(2.7).add(warp)).g.mul(0.38))
            const raw = density(uv).sub(texture(clouds, uv.mul(8.3).add(drift)).b.mul(0.13)).sub(texture(clouds, uv.mul(21)).g.mul(0.05))
            const cover = smoothstep(0.41, 0.56, raw)
            const toSun = sunDir.xz.normalize()
            const ahead = density(uv.add(toSun.mul(0.028))).sub(0.1)
            const shadow = smoothstep(0.4, 0.68, ahead).mul(0.75).add(smoothstep(0.5, 0.76, raw).mul(0.3)).min(1)
            const lit = mix(vec3(1.08, 0.98, 0.9), vec3(1.05, 1.04, 1.02), smoothstep(0.5, 0.95, sunDir.y)).mul(day.ambient)
            const dark = mix(vec3(0.5, 0.52, 0.68).mul(day.ambient), horizonU, float(1).sub(h).mul(0.45))
            const rim = smoothstep(-0.1, 0.05, sunDir.y).mul(pow(s, 6)).mul(float(1).sub(smoothstep(0.45, 0.64, raw))).mul(1.3)
            const body = mix(lit, dark, shadow).add(vec3(1.0, 0.66, 0.36).mul(rim))
            // cerca del horizonte las nubes se funden con la bruma
            const fade = smoothstep(0.0, 0.16, dir.y)
            const open = mix(high, mix(horizonU, body, smoothstep(0.02, 0.3, dir.y).mul(0.6).add(0.4)), cover.mul(fade).mul(0.96))
            // cielo de nevada: un techo gris que se mueve despacio, y todo blanco en plena ventisca
            const lid = mix(this.fog, this.fog.mul(texture(clouds, plane.mul(0.09).add(drift.mul(3))).r.mul(0.5).add(0.5)), smoothstep(0.03, 0.4, dir.y))
            return mix(mix(open, lid, this.overcast), this.fog, this.veil)
        })()

        this.mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), material)
        this.mesh.frustumCulled = false
        this.mesh.renderOrder = -1
        scene.add(this.mesh)
    }

    // Las mismas nubes, proyectadas sobre el suelo desde el sol: manchas de sombra que cruzan los montes. Se calculan en los vértices, así que
    // no gastan ninguna de las 16 texturas que admite cada material.
    shade()
    {
        const H = 520, sun = day.sun, p = positionWorld.xz.add(sun.xz.div(sun.y.max(0.22)).mul(H).add(positionWorld.y.mul(-1))).div(H).mul(0.13).mul(2.2).add(vec2(time.mul(0.0021), time.mul(0.0008)).mul(2.2))
        const cover = texture(this.clouds, p).level(1).r.mul(0.7).add(texture(this.clouds, p.mul(2.7)).level(2).g.mul(0.3)), dark = smoothstep(0.5, 0.66, cover)
        return mix(float(1), float(0.45), dark.mul(this.overcast.oneMinus()).mul(day.night.oneMinus())).toVarying()
    }

    update(cameraPosition)
    {
        this.mesh.position.copy(cameraPosition)
    }
}
