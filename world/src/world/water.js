import * as THREE from 'three/webgpu'
import { positionWorld, cameraPosition, vec2, vec3, float, mix, smoothstep, texture, time, pow, max, dot, normalize, reflect, refract, exp, pmremTexture, color, sin } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { landscape, mirror } from './reflejos.js'

// Óptica del agua, común al río y al mar: fondo refractado con cáusticas, absorción según el grosor,
// reflejo del cielo con Fresnel, brillo del sol y espuma. No lee la pantalla: va igual de bien en cualquier equipo.

// mapa de rizos que se repite sin costuras: suma de ondas con un número entero de crestas por lado
let ripples = null
export function rippleNormals(size = 512)
{
    if(ripples) return ripples
    const rand = mulberry32(64)
    const waves = Array.from({ length: 46 }, () =>
    {
        const kx = Math.round((rand() - 0.5) * 34), ky = Math.round((rand() - 0.5) * 34) || 3
        return { kx, ky, phase: rand() * 6.283, amp: 1 / Math.pow(Math.hypot(kx, ky), 1.45) }
    })
    const slope = new Float32Array(size * size * 2), height = new Float32Array(size * size)
    let peak = 0, top = 0
    for(let j = 0; j < size; j++)
        for(let i = 0; i < size; i++)
        {
            let sx = 0, sy = 0, h = 0
            for(const w of waves)
            {
                const a = (w.kx * i + w.ky * j) / size * 6.283 + w.phase
                const c = Math.cos(a) * w.amp
                sx += c * w.kx; sy += c * w.ky; h += Math.sin(a) * w.amp
            }
            const k = j * size + i
            slope[k * 2] = sx; slope[k * 2 + 1] = sy; height[k] = h
            peak = Math.max(peak, Math.abs(sx), Math.abs(sy)); top = Math.max(top, Math.abs(h))
        }
    const data = new Uint8Array(size * size * 4)
    for(let k = 0; k < size * size; k++)
    {
        data[k * 4] = 127.5 + slope[k * 2] / peak * 127
        data[k * 4 + 1] = 127.5 + slope[k * 2 + 1] / peak * 127
        // red de luz de las cáusticas: crestas finas donde la altura cruza cero
        data[k * 4 + 2] = 255 * Math.pow(1 - Math.min(1, Math.abs(height[k]) / top * 3.2), 3)
        data[k * 4 + 3] = 127.5 + height[k] / top * 127
    }
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.magFilter = THREE.LinearFilter
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.generateMipmaps = true
    map.anisotropy = 8
    map.needsUpdate = true
    return ripples = map
}

// Encaje de espuma: burbujas grandes que dejan hilos entre ellas (r), otra malla más fina (g) y manchas (b)
let lace = null
export function foamLace(size = 256)
{
    if(lace) return lace
    const rand = mulberry32(91), data = new Uint8Array(size * size * 4)
    const cells = (n) =>
    {
        const p = Array.from({ length: n * n }, () => [rand(), rand(), 0.75 + rand() * 0.5])
        return (u, v) =>
        {
            const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); let a = 9, b = 9
            for(let j = -2; j <= 2; j++) for(let i = -2; i <= 2; i++)
            {
                const q = p[((iy + j + n) % n) * n + (ix + i + n) % n], d = Math.hypot(ix + i + q[0] - x, iy + j + q[1] - y) * q[2]
                if(d < a) { b = a; a = d } else if(d < b) b = d
            }
            return [b - a, a]
        }
    }
    const big = cells(9), small = cells(26)
    for(let j = 0; j < size; j++) for(let i = 0; i < size; i++)
    {
        const u = i / size, v = j / size, w = Math.sin(u * 12.566 + Math.sin(v * 6.283) * 1.4) * 0.012, h = Math.sin(v * 12.566 + Math.sin(u * 6.283 + 1) * 1.4) * 0.012
        const A = big((u + h + 1) % 1, (v + w + 1) % 1), B = small((u - w + 1) % 1, (v + h + 1) % 1), o = (j * size + i) * 4
        data[o] = 255 * Math.pow(Math.max(0, 1 - A[0] * 1.75), 1.6); data[o + 1] = 255 * Math.pow(Math.max(0, 1 - B[0] * 1.5), 1.4); data[o + 2] = 255 * Math.max(0, 1 - A[1] * 1.1); data[o + 3] = 255
    }
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat)
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
    return lace = t
}

// normal: vector unitario de la superficie · depth: metros de agua bajo el punto · bed(p): color del fondo
// absorb: cuánto se pierde de rojo, verde y azul por metro · scatter: color del agua honda
// banks: 0..1, cuánto tapan el cielo los árboles y la orilla en el reflejo rasante
export function shadeWater({ normal, depth, bed, absorb, scatter, foam, sunDirection, environment, banks = float(0), causticScale = 0.22 })
{
    const map = rippleNormals()
    const view = normalize(cameraPosition.sub(positionWorld))
    const facing = max(dot(normal, view), 0.001)
    const fresnel = pow(float(1).sub(facing), 5).mul(0.96).add(0.022)

    // fondo: el rayo se dobla al entrar y llega desplazado
    const bent = refract(view.negate(), normal, float(1 / 1.33))
    const down = max(bent.y.negate(), 0.25)
    const p = positionWorld.xz.add(bent.xz.mul(depth.div(down)))
    const c1 = texture(map, p.mul(causticScale).add(vec2(time.mul(0.021), time.mul(0.013)))).b
    const c2 = texture(map, p.mul(causticScale * 1.37).add(vec2(time.mul(-0.017), time.mul(0.019))).add(0.31)).b
    const caustics = c1.min(c2).mul(2.4).mul(smoothstep(0.02, 0.35, depth)).mul(exp(depth.mul(-0.55)))
    const light = day.ambient.mul(0.62).add(day.shine.mul(caustics).mul(1.5))
    const path = depth.mul(float(1).div(down).add(0.9))
    const through = vec3(exp(path.mul(-absorb[0])), exp(path.mul(-absorb[1])), exp(path.mul(-absorb[2])))
    const body = mix(vec3(scatter).mul(day.ambient), bed(p).mul(light), through)

    // reflejo: el cielo del entorno, tapado por la vegetación de la orilla en los ángulos rasantes
    const bounced = reflect(view.negate(), normal)
    const up = vec3(bounced.x, max(bounced.y, 0.03), bounced.z)
    const sky = pmremTexture(environment, normalize(up), float(0.08)).rgb.mul(day.ambient)
    const leaves = texture(map, vec2(bounced.x.mul(2.1), bounced.z.mul(2.3))).a
    const trees = mix(color('#1d2b16'), color('#3f5426'), leaves).mul(day.ambient)
    // donde el equipo da para ello, el paisaje de verdad; si no, una mancha de follaje a ras de orilla
    const scene = mirror.on ? landscape(positionWorld, normalize(vec3(bounced.x, max(bounced.y, 0.015), bounced.z)), leaves) : null
    const mirrored = scene ? sky.mul(scene.a.oneMinus()).add(scene.rgb) : mix(sky, trees, smoothstep(0.42, 0.16, bounced.y.add(leaves.sub(0.5).mul(0.22))).mul(banks))
    const s = max(dot(bounced, sunDirection), 0)
    const glitter = day.shine.mul(pow(s, 1600).mul(16).add(pow(s, 220).mul(0.28))).mul(float(1).sub(banks.mul(0.5)))

    const water = mix(body, mirrored, fresnel).add(glitter)
    return mix(water, vec3(0.92, 0.94, 0.93).mul(0.9).mul(day.ambient), foam.clamp(0, 1))
}
