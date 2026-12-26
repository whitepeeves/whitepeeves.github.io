import * as THREE from 'three/webgpu'
import { Fn, pass, rtt, uv, vec2, vec3, vec4, float, mix, smoothstep, max, pow, screenUV, exp, abs, perspectiveDepthToViewZ } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { radialBlur } from 'three/addons/tsl/display/radialBlur.js'
import { uniform } from '../engine/Still.js'
import { day } from './daylight.js'

// El revelado de cada fotograma: sombras de contacto, rayos de sol entre las copas, resplandor, color y viñeta.
export class Revelado
{
    constructor({ renderer, scene, camera, quality })
    {
        this.camera = camera; this.renderer = renderer; this.v = new THREE.Vector3(); this.f = new THREE.Vector3()
        const post = this.post = new THREE.RenderPipeline(renderer), scenePass = pass(scene, camera, { samples: 4 }), beauty = scenePass.getTextureNode('output'), depth = scenePass.getTextureNode('depth')
        const luma = c => c.dot(vec3(0.2126, 0.7152, 0.0722))

        // ── oclusión: rincones, bajo los aleros, entre las hierbas y donde las cosas pisan el suelo
        // tope de brillo: en triángulos más finos que un píxel el suavizado puede inventar valores enormes, y el resplandor los volvía destellos rojos
        const safe = beauty.rgb.max(0).min(12); let colour = safe
        if(quality.ao)
        {
            const gtao = this.gtao = ao(depth, null, camera); gtao.resolutionScale = quality.ao.scale; gtao.samples.value = quality.ao.samples; gtao.radius.value = 0.9; gtao.scale.value = 1.25; gtao.thickness.value = 1.4; gtao.distanceExponent.value = 1.4
            const raw = gtao.getTextureNode(), near = uniform(camera.near), far = uniform(camera.far), z = p => perspectiveDepthToViewZ(depth.sample(p).r, near, far)
            this.texel = uniform(new THREE.Vector2(1 / 960, 1 / 540))
            // se alisa el grano sin cruzar los bordes: nueve muestras que solo cuentan si están a la misma distancia
            const smooth = Fn(() =>
            {
                const p = uv(), z0 = z(p).toVar(), sum = float(0).toVar(), w = float(1e-4).toVar()
                for(const [x, y] of [[0, 0], [-1.5, -0.5], [1.5, 0.5], [-0.5, 1.5], [0.5, -1.5], [-3, 1], [3, -1], [1, 3], [-1, -3]]) { const q = p.add(vec2(x, y).mul(this.texel)), k = exp(abs(z(q).sub(z0)).div(z0.negate().mul(0.02).add(0.05)).negate()); sum.addAssign(raw.sample(q).r.mul(k)); w.addAssign(k) }
                // lejos deja de notarse: la bruma se la come
                return mix(sum.div(w), 1, smoothstep(45, 130, z0.negate()))
            })()
            // a pleno sol pesa menos: lo que se tapa es la luz del cielo, no la del sol
            const shade = mix(smooth, 1, smoothstep(0.35, 1.3, luma(colour)).mul(0.55)); colour = colour.mul(mix(vec3(0.16, 0.18, 0.24), vec3(1), shade).toVar())
        }

        // ── nitidez: se realza lo que ya contrasta con sus vecinos, con tope para no sacar halos ni grano
        this.crisp = uniform(quality.crisp ?? 0.4); this.dot = uniform(new THREE.Vector2(1 / 960, 1 / 540))
        const edges = Fn(() =>
        {
            const at = (x, y) => luma(beauty.sample(uv().add(vec2(x, y).mul(this.dot))).rgb.max(0).min(12)), a = at(1, 0), b = at(-1, 0), c = at(0, 1), d = at(0, -1), o = luma(safe)
            const hi = max(max(a, b), max(c, d)).max(o), lo = a.min(b).min(c.min(d)).min(o), calm = float(1).sub(hi.sub(lo).div(hi.add(0.02))).clamp(0, 1).sqrt() // donde ya hay un borde fuerte, menos
            return o.sub(a.add(b).add(c).add(d).mul(0.25)).div(o.add(0.02)).mul(calm).mul(this.crisp).clamp(-0.16, 0.16).add(1)
        })()
        colour = colour.mul(edges)

        // ── rayos: el cielo que se ve entre las ramas, estirado desde el sol
        if(quality.rays)
        {
            this.sunAt = uniform(new THREE.Vector2(0.5, 0.5)); this.rays = uniform(0)
            const open = rtt(Fn(() => { const p = uv(), away = p.sub(this.sunAt).length(); return vec4(vec3(depth.sample(p).r.greaterThan(0.99999).select(luma(beauty.sample(p).rgb).min(2.5).mul(smoothstep(0.75, 0.0, away)), 0)), 1) })(), null, null, { resolutionScale: 0.25 })
            const shafts = rtt(radialBlur(open, { center: this.sunAt, count: 28, decay: 0.95, weight: 0.075, exposure: 1 }), null, null, { resolutionScale: 0.25 })
            colour = colour.add(shafts.sample(uv()).r.mul(this.rays).mul(mix(vec3(1, 0.8, 0.55), day.shine, 0.6)))
        }

        const glowing = this.bloom = bloom(vec4(safe, 1), 0.22, 0.4, 0.95) // el umbral sube con la nieve al sol: no resplandece todo el suelo
        colour = colour.add(glowing.rgb)

        // ── diafragma: se mide la luz media de la escena en un solo píxel, y la vista se acostumbra poco a poco (ver render)
        this.meter = rtt(Fn(() =>
        {
            const sum = float(0).toVar(); for(let i = 0; i < 40; i++) { const a = i * 2.39996, r = Math.sqrt((i + 0.5) / 40) * 0.46; sum.addAssign(luma(beauty.sample(vec2(0.5 + Math.cos(a) * r, 0.52 + Math.sin(a) * r)).rgb).min(6).add(0.003).log()) }
            return vec4(vec3(sum.div(40).exp()), 1)
        })(), 1, 1)
        this.iris = uniform(1); colour = colour.mul(this.iris).add(this.meter.sample(vec2(0.5)).rgb.mul(0))

        // ── color: sombras un punto frías, luces cálidas, verdes menos chillones y contraste de película
        const L = luma(colour).toVar(), c = colour.toVar()
        const green = max(c.g.sub(max(c.r, c.b)), 0).div(c.g.add(1e-3)), olive = mix(c, vec3(c.g.mul(0.82).add(c.r.mul(0.2)), c.g.mul(0.93), c.b), green.mul(0.4))
        const toned = olive.mul(mix(vec3(0.93, 0.985, 1.09), vec3(1.035, 1.0, 0.95), smoothstep(0.02, 0.6, L)))
        const punch = pow(toned.div(0.18).max(1e-4), vec3(1.045)).mul(0.18), rich = mix(vec3(luma(punch)), punch, 1.1)
        const vignette = smoothstep(0.35, 0.95, screenUV.sub(0.5).length()).mul(0.36)
        post.outputNode = vec4(rich.max(0).mul(float(1).sub(vignette)), 1)
    }

    render(width, height)
    {
        const cam = this.camera
        this.bloom.threshold.value = 0.95 + day.glare.value * 2.6; this.bloom.strength.value = 0.22 - day.glare.value * 0.1
        this.dot.value.set(1 / width, 1 / height)
        if(this.texel) this.texel.value.set(1 / width, 1 / height)
        if(this.rays)
        {
            const s = day.disc.value, ahead = cam.getWorldDirection(this.f).dot(s), p = this.v.copy(s).multiplyScalar(100).add(cam.position).project(cam), S = THREE.MathUtils.smoothstep
            this.sunAt.value.set(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5)
            const edge = Math.max(Math.abs(p.x), Math.abs(p.y)); this.rays.value = ahead > 0.1 ? S(ahead, 0.1, 0.5) * (1 - S(edge, 1.0, 1.9)) * S(s.y, -0.04, 0.05) * (1 - S(s.y, 0.3, 0.75) * 0.75) * 0.48 * (this.clear ?? 1) : 0
        }
        this.post.render()
        // cada poco se lee esa medida y se abre o se cierra: la nieve al sol no se quema y los interiores no se quedan a oscuras
        const now = performance.now(), dt = Math.min(0.2, (now - (this.last ?? now)) / 1000); this.last = now
        if(!this.reading && now - (this.asked ?? 0) > 160 && this.meter.renderTarget) { this.reading = true; this.asked = now; this.renderer.readRenderTargetPixelsAsync(this.meter.renderTarget, 0, 0, 1, 1).then(p => { const v = p instanceof Uint16Array ? THREE.DataUtils.fromHalfFloat(p[0]) : p[0]; if(v > 0 && isFinite(v)) this.level = v }).catch(() => {}).finally(() => { this.reading = false }) }
        if(this.level)
        {
            const lit = 1 - day.night.value, want = THREE.MathUtils.clamp(Math.pow(0.24 / this.level, 0.46), 0.5, 1 + 0.22 * lit); this.iris.value += (want - this.iris.value) * (1 - Math.exp(-dt * (want < this.iris.value ? 2.2 : 1.1)))
        }
    }
}
