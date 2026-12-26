import { Quitanieves } from './Quitanieves.js'
import * as THREE from 'three/webgpu'
import { Fn, If, Loop, attribute, texture, uniformArray, uv, vec2, vec3, vec4, float, int, mix, smoothstep, step, max, min, sin, cos, floor, fract, hash, normalize, positionLocal, positionWorld, positionView, cameraPosition, transformNormalToView, varying } from 'three/tsl'
import { uniform, refreshAll } from '../engine/Still.js'
import { eternal, aridity, ashes, waterAt, valley, sample, slope } from './wild.js'
import { snow, MAP, mapUV, insideMap, lying, snowTint, outsideCoach } from './snowcover.js'
import { normalOf } from './materials.js'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { riverGround } from './river.js'
import { coastZ } from './coast.js'

// Nieve con física, en cuatro partes:
//  1. mapa cenital: una cámara oculta mide desde arriba el suelo y los tejados (dónde cuaja y dónde no)
//  2. simulación: una textura que sigue al jugador guarda lo hundido, los bordes levantados y lo apretado de cada palmo
//  3. manto: malla en anillos, fina junto al jugador, que toma su altura de los dos anteriores
//  4. copos: caen a su velocidad terminal, el viento los arrastra y se paran en los tejados
const STAMPS = 28
const FLOOR = 5, ROOF = 6     // capas de la cámara cenital

export class Snow
{
    constructor({ scene, renderer, noises, quality, weather, vapour, track })
    {
        Object.assign(this, { scene, renderer, noises, weather, vapour })
        this.size = quality.snow.window; this.pixels = quality.snow.pixels
        this.texel = this.size / this.pixels
        this.captured = null; this.stamps = []; this.packed = new Map(); this.ankles = null; this.breath = 2; this.powder = 0
        this.setupMap(); this.setupSimulation(); this.setupMantle(quality.snow); this.setupFlakes(quality.snow.flakes)
        this.rails = track ? new Quitanieves({ scene, renderer, track }) : null
    }

    // ── 1. Mapa cenital
    setupMap()
    {
        const target = (n, options = {}) => new THREE.RenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: false, ...options })
        const N = 1024
        this.floorTarget = target(N); this.roofTarget = target(N); this.mapTarget = target(N, { depthBuffer: false })
        this.overhead = new THREE.OrthographicCamera(-MAP / 2, MAP / 2, MAP / 2, -MAP / 2, 1, 190)
        this.overhead.up.set(0, 0, -1)
        this.heights = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false, blending: THREE.NoBlending })
        this.heights.fragmentNode = vec4(positionWorld.y.sub(snow.ref), 0, 0, 1) // no en colorNode: allí se recortan los negativos y lo que queda por debajo subiría hasta la referencia
        const ground = texture(this.floorTarget.texture), roof = texture(this.roofTarget.texture), px = 1 / N
        const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending })
        m.fragmentNode = Fn(() =>
        {
            const c = uv(), at = (o) => { const r = roof.sample(c.add(o)).level(0); return mix(float(-60), r.r, step(0.5, r.a)) }
            const g = ground.sample(c).level(0), bare = mix(float(0), g.r, step(0.5, g.a)).toVar(), top = max(at(vec2(0)), bare).toVar()
            // lo que levanta menos de una cuarta (bordillos, balasto, losas) es suelo: la nieve lo tapa
            const low = mix(bare, top, step(top.sub(bare), 0.42))
            // pendiente del suelo: en lo empinado la nieve no se sostiene, y la ladera que sube no es una pared que dé abrigo
            const dirt = (x, y) => { const s = ground.sample(c.add(vec2(x / MAP, y / MAP))).level(0); return mix(bare, s.r, step(0.5, s.a)) }
            const lean = vec2(dirt(0.6, 0).sub(dirt(-0.6, 0)), dirt(0, 0.6).sub(dirt(0, -0.6))).div(1.2).toVar(), hold = smoothstep(1.5, 0.85, lean.length())
            const sky = float(0).toVar(), wall = float(0).toVar()
            for(let i = 0; i < 12; i++)
            {
                const a = i * 2.39996, near = Math.sqrt((i + 0.5) / 12) * 0.42, far = 0.5 + (i % 4) * 0.32
                sky.addAssign(step(at(vec2(Math.cos(a) * near / MAP, Math.sin(a) * near / MAP)).sub(bare).sub(lean.dot(vec2(Math.cos(a) * near, Math.sin(a) * near))), 0.9))
                wall.addAssign(smoothstep(0.7, 1.6, at(vec2(Math.cos(a) * far / MAP, Math.sin(a) * far / MAP)).sub(bare).sub(lean.dot(vec2(Math.cos(a) * far, Math.sin(a) * far)))))
            }
            return vec4(low, top, smoothstep(0.3, 1, sky.div(12)).mul(hold), wall.div(12).mul(1.6).min(1))
        })()
        this.composeMap = new THREE.QuadMesh(m)
    }

    // qué se ve desde arriba: lo mismo que da sombra, menos lo que se mueve y las copas
    survey()
    {
        const visit = (o, skip) =>
        {
            skip ||= o.userData.noShelter === true
            if(o.isMesh && !skip && !o.isSkinnedMesh && (o.userData.shelter || o.castShadow && !o.material.transparent && !(o.material.alphaTest > 0))) o.layers.enable(ROOF)
            for(const c of o.children) visit(c, skip)
        }
        visit(this.scene, false)
    }

    capture(focus, y)
    {
        const step_ = MAP / 1024 * 8, x = Math.round(focus.x / step_) * step_, z = Math.round(focus.z / step_) * step_
        this.captured = { x, z, y }
        this.survey()
        snow.center.value.set(x, z); snow.ref.value = Math.round(y)
        const cam = this.overhead, r = this.renderer, s = this.scene
        cam.position.set(x, snow.ref.value + 95, z); cam.lookAt(x, snow.ref.value, z); cam.updateMatrixWorld()
        const state = THREE.RendererUtils.resetRendererState(r), old = s.overrideMaterial, bg = s.background, auto = r.shadowMap.enabled
        s.overrideMaterial = this.heights; s.background = null; r.shadowMap.enabled = false
        r.setClearColor(0x000000, 0)
        for(const [target, layer] of [[this.floorTarget, FLOOR], [this.roofTarget, ROOF]]) { cam.layers.set(layer); r.setRenderTarget(target); r.clear(); r.render(s, cam) }
        s.overrideMaterial = old; s.background = bg; r.shadowMap.enabled = auto
        r.setRenderTarget(this.mapTarget); this.composeMap.render(r)
        THREE.RendererUtils.restoreRendererState(r, state)
        if(snow.map.value !== this.mapTarget.texture) { snow.map.value = this.mapTarget.texture; refreshAll() }
    }

    // ── 2. Simulación: r lo hundido (m), g el borde levantado (m), b lo apretada que está
    setupSimulation()
    {
        const target = () => { const t = new THREE.RenderTarget(this.pixels, this.pixels, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false }); return t }
        this.front = target(); this.back = target()
        this.state = texture(this.front.texture)
        this.origin = uniform(new THREE.Vector2()); this.shift = uniform(new THREE.Vector2()); this.fill = uniform(0); this.fresh = uniform(1); this.pace = uniform(1)
        this.stampA = uniformArray(Array.from({ length: STAMPS }, () => new THREE.Vector4())) // x, z y medio eje (dx, dz)
        this.stampB = uniformArray(Array.from({ length: STAMPS }, () => new THREE.Vector4())) // radio, altura de la suela sobre el suelo, fuerza del borde
        this.count = uniform(0, 'int')
        const px = 1 / this.pixels, size = this.size, texel = this.texel
        const m = new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, blending: THREE.NoBlending })
        m.fragmentNode = Fn(() =>
        {
            const c = uv(), before = c.add(this.shift), p = c.sub(0.5).mul(size).add(this.origin)
            const inside = step(0, before.x).mul(step(before.x, 1)).mul(step(0, before.y)).mul(step(before.y, 1)).mul(this.fresh.oneMinus())
            const take = (x, y) => this.state.sample(before.add(vec2(x * px, y * px))).level(0)
            const s = take(0, 0).mul(inside).toVar()
            const sunk = s.r.toVar(), rim = s.g.toVar(), pack = s.b.toVar()
            // las paredes demasiado empinadas se desmoronan hacia dentro (la nieve aguanta unos 63°)
            // y la pisada, apretada, bastante más: la huella conserva su forma en vez de cerrarse sola
            const limit = texel * 2
            const slide = float(0).toVar()
            for(const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = take(x, y), d = sunk.sub(rim).sub(o.r.sub(o.g)), hold = s.b.max(o.b).mul(0.6).add(1).mul(limit); slide.addAssign(d.sub(hold).max(0).sub(d.negate().sub(hold).max(0))) }
            sunk.subAssign(slide.mul(0.12).mul(this.pace).mul(inside))
            const base = lying(p, snow.map.sample(mapUV(p)).level(0)).toVar()
            const grit = texture(this.noises.perlin, p.mul(2.3)).level(0).r
            Loop({ start: int(0), end: this.count, type: 'int', condition: '<' }, ({ i }) =>
            {
                const a = this.stampA.element(i), b = this.stampB.element(i)
                const q = p.sub(a.xy), l = a.zw.dot(a.zw).max(1e-6), t = q.dot(a.zw).div(l).clamp(-1, 1)
                const d = q.sub(a.zw.mul(t)).length().add(grit.sub(0.5).mul(b.x).mul(0.22))
                const press = base.add(rim).sub(sunk).sub(b.y).max(0), under = smoothstep(b.x, b.x.mul(0.78), d)
                // la suela hunde hasta donde llega…
                sunk.assign(max(sunk, base.sub(b.y).max(0).mul(under)))
                // …y la nieve apartada sube alrededor
                const ring = smoothstep(b.x.mul(0.8), b.x.mul(1.2), d).mul(smoothstep(b.x.mul(1.2).add(0.13), b.x.mul(1.2), d))
                const heap = base.sub(b.y).max(0).mul(0.24).min(0.1).mul(ring).mul(b.z).mul(grit.mul(1.1).add(0.45))
                rim.assign(max(rim, heap.mul(sunk.div(base.max(0.01)).mul(1.6).oneMinus().clamp(0, 1))).mul(under.oneMinus()))
                pack.assign(max(pack, under.mul(step(0.004, press.add(sunk)))))
            })
            // la nevada y la nieve que arrastra el viento van tapando las huellas
            sunk.assign(min(sunk.sub(this.fill), base).max(0)); rim.assign(rim.mul(this.fill.mul(6).oneMinus().max(0))); pack.assign(pack.sub(this.fill.mul(7)).max(0))
            return vec4(sunk, rim, pack, 1)
        })()
        this.simulate = new THREE.QuadMesh(m)
    }

    stateUV(p) { return p.sub(this.origin).div(this.size).add(0.5) }
    stateAt(p) { const q = this.stateUV(p), e = q.sub(0.5).abs(); return this.state.sample(q).level(0).mul(smoothstep(0.5, 0.46, max(e.x, e.y))) }

    // ── 3. Manto
    setupMantle({ cell, grid, rings })
    {
        const position = [], ring = [], index = [], n = grid
        for(let k = 0; k < rings; k++)
        {
            const start = position.length / 3
            for(let j = 0; j <= n; j++) for(let i = 0; i <= n; i++) { position.push(i - n / 2, 0, j - n / 2); ring.push(k) }
            for(let j = 0; j < n; j++) for(let i = 0; i < n; i++)
            {
                // el hueco del centro lo ocupa el anillo anterior (se deja un margen y se recorta por píxel)
                if(k && i >= n / 4 + 2 && i < n * 3 / 4 - 2 && j >= n / 4 + 2 && j < n * 3 / 4 - 2) continue
                const a = start + j * (n + 1) + i, b = a + n + 1
                index.push(a, b, a + 1, a + 1, b, b + 1)
            }
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('ring', new THREE.Float32BufferAttribute(ring, 1)); g.setIndex(index)
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4)

        const level = attribute('ring', 'float'), S = level.exp2().mul(cell), focus = snow.eye.xz
        const centerOf = (s) => floor(focus.div(s.mul(2)).add(0.5)).mul(s.mul(2))
        const surface = (p) => { const m = snow.map.sample(mapUV(p)).level(0), s = this.stateAt(p), base = lying(p, m); return { m, s, base, top: base.sub(s.r).max(base.mul(0.1).min(0.03)).add(s.g).mul(insideMap(p)) } } // hacia el borde del mapa adelgaza: sin escalón
        const material = this.material = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); material.userData.live = true // alterna de textura en cada paso de la simulación
        material.userData.snow = false; material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -3 // recién cuajada va casi a ras: que no se pelee con el suelo
        const thick = varying(float()), here = varying(vec2()), own = varying(float())
        material.positionNode = Fn(() =>
        {
            const local = positionLocal.xz, edge = local.abs().x.max(local.abs().y).div(n / 2)
            // en el borde, los vértices se funden con la rejilla del anillo siguiente: sin grietas
            const coarse = floor(local.div(2).add(0.5)).mul(2), blend = smoothstep(0.78, 0.94, edge)
            const p = mix(local, coarse, blend).mul(S).add(centerOf(S)).toVar()
            const { m, top } = surface(p)
            thick.assign(top); here.assign(p); own.assign(level)
            // donde casi no hay, la malla se esconde bajo el suelo
            return vec3(p.x, m.r.add(snow.ref).add(top).add(smoothstep(0, 0.005, top).mul(0.034).sub(0.022)), p.y)
        })()
        material.maskNode = Fn(() =>
        {
            const s = own.add(0.5).floor().exp2().mul(cell), inner = here.sub(centerOf(s.div(2))).abs(), reach = s.mul(n / 4 - 0.6) // se solapan un poco: sin rendijas
            const hole = own.greaterThan(0.5).and(inner.x.lessThan(reach)).and(inner.y.lessThan(reach))
            // motas menudas solo de cerca; de lejos saldrían rayas, así que mandan corros cada vez más grandes
            const far = here.sub(focus).length(), fleck = (k) => texture(this.noises.perlin, here.mul(k)).r
            const patchy = mix(mix(fleck(1.9).mul(0.5).add(fleck(7.3).mul(0.5)), fleck(0.9), smoothstep(1.5, 6, far)), fleck(0.21), smoothstep(7, 20, far))
            return hole.not().and(thick.greaterThan(patchy.mul(0.034).add(0.001))).and(insideMap(here).greaterThan(0.02)).and(far.lessThan(this.reach = cell * 2 ** (rings - 1) * n / 2 * 0.97))
        })()
        // relieve por píxel, a partir de las mismas alturas
        const bump = normalOf('snow')
        const near = smoothstep(26, 8, positionView.length())
        const e = max(float(this.texel * 0.9), positionView.length().mul(0.004))
        // el suelo de los montes son triángulos de 2 m: su pendiente se mide a lo ancho para que la nieve no salga a facetas; la de las huellas, al detalle
        const land = (p) => snow.map.sample(mapUV(p)).level(0).r, G = 1.05, tall = (p) => surface(p).top
        const slope = Fn(() =>
        {
            const fall = (r) => vec2(land(here.sub(vec2(r, 0))).sub(land(here.add(vec2(r, 0)))), land(here.sub(vec2(0, r))).sub(land(here.add(vec2(0, r))))).div(r * 2)
            const fine = vec2(tall(here.sub(vec2(e, 0))).sub(tall(here.add(vec2(e, 0)))), tall(here.sub(vec2(0, e))).sub(tall(here.add(vec2(0, e))))).div(e.mul(2))
            const wide = fall(G).add(fall(G / 2)).mul(0.5)
            return wide.add(fine)
        })().toVar()
        const st = this.stateAt(here)
        // rizos que labra el viento, atravesados a su rumbo
        const along = here.dot(snow.wind), sway = texture(this.noises.perlin, here.mul(0.11)).r
        const ripples = cos(along.mul(9).add(sway.mul(26))).mul(0.085).mul(st.b.oneMinus()).mul(smoothstep(0.05, 0.2, thick)).mul(sway)
        const grain = texture(bump, here.mul(0.8)).xy.sub(0.5).mul(mix(float(0.55), float(1.3), st.b)).add(texture(bump, here.mul(3.7)).xy.sub(0.5).mul(near).mul(0.5))
        const normal = normalize(vec3(slope.x.add(grain.x).add(snow.wind.x.mul(ripples)), 1, slope.y.sub(grain.y).add(snow.wind.y.mul(ripples))))
        material.normalNode = transformNormalToView(normal)
        // dentro de las huellas llega menos cielo y la luz se vuelve azul
        const pit = st.r.sub(st.g).max(0), shade = smoothstep(0, 0.32, pit).mul(0.42).add(st.b.mul(0.08))
        const white = mix(snowTint(here).mul(1.03), vec3(0.46, 0.60, 0.82), shade)
        // nieve en polvo que corre a ras de suelo cuando sopla: lenguas que se deslizan con el viento
        this.creep = uniform(new THREE.Vector2()); this.blow = uniform(0)
        const across = vec2(along, here.dot(vec2(snow.wind.y.negate(), snow.wind.x)))
        const run = this.creep.dot(snow.wind), snake = texture(this.noises.perlin, vec2(across.x.sub(run).mul(0.05), across.y.mul(0.32).add(sin(across.x.mul(0.22).sub(run.mul(0.1))).mul(0.12)))).r
        const spin = smoothstep(0.52, 0.8, snake).mul(this.blow)
        material.colorNode = mix(white, vec3(1), spin.mul(0.55))
        material.roughnessNode = mix(float(0.72), float(0.5), st.b)
        // destellos de los cristales y algo de luz que atraviesa la nieve
        const view = normalize(cameraPosition.sub(positionWorld)), cell_ = here.mul(26), id = floor(cell_), chance = hash(id.x.add(9000).mul(1713).add(id.y.add(9000)))
        const spark = step(0.985, chance).mul(smoothstep(0.45, 0.1, fract(cell_).sub(0.5).length())).mul(step(0.62, fract(chance.mul(911).add(view.x.mul(13)).add(view.z.mul(11)))))
        material.emissiveNode = vec3(1).mul(spark.mul(near).mul(1.5)).mul(day.shine).add(vec3(0.05, 0.075, 0.12).mul(day.ambient).mul(shade.mul(0.8).add(0.35)))
        this.mantle = new THREE.Mesh(g, material)
        this.mantle.frustumCulled = false; this.mantle.receiveShadow = true
        this.scene.add(this.mantle)
    }

    // ── 4. Copos
    setupFlakes(counts)
    {
        this.fallen = uniform(0); this.blown = uniform(new THREE.Vector2()); this.speed = uniform(new THREE.Vector3(0, -1, 0)); this.gale = uniform(0); this.amount = uniform(0); this.clock = uniform(0)
        const rand = mulberry32(77), eye = snow.eye
        this.layers = []
        const layer = (count, span, tall, size, opacity, { ground = false, stretch = 1 } = {}) =>
        {
            const g = new THREE.PlaneGeometry(1, 1), seeds = new Float32Array(count * 4)
            for(let i = 0; i < seeds.length; i++) seeds[i] = rand()
            g.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
            const seed = attribute('seed', 'vec4'), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
            const wrap = (v, c, s) => v.sub(c).mod(s).sub(s / 2).add(c), t = this.clock.add(seed.w.mul(60))
            const alpha = varying(float())
            m.positionNode = Fn(() =>
            {
                // los ligeros planean en espiral; con viento fuerte van rectos
                const curl = vec2(sin(t.mul(seed.y.mul(1.4).add(0.9))), sin(t.mul(seed.x.mul(1.3).add(0.8)).add(2))).mul(mix(float(0.5), float(0.12), this.gale))
                const carried = this.blown.mul(ground ? seed.w.mul(0.5).add(1) : seed.w.mul(0.45).add(0.78))
                const x = wrap(seed.x.mul(span).add(carried.x).add(curl.x), eye.x, span), z = wrap(seed.z.mul(span).add(carried.y).add(curl.y), eye.z, span)
                const map = snow.map.sample(mapUV(vec2(x, z))).level(0), hold = insideMap(vec2(x, z))
                const y = ground ? map.r.add(snow.ref).add(snow.depth).add(seed.y.mul(seed.y).mul(0.7).add(0.02)).add(sin(t.mul(4)).mul(0.04))
                    : wrap(seed.y.mul(tall).sub(this.fallen.mul(seed.x.mul(0.5).add(0.75))), eye.y.add(tall * 0.12), tall)
                const at = vec3(x, y, z).toVar(), to = cameraPosition.sub(at), away = to.length()
                // ni dentro de las casas ni bajo un tejado: ahí ya se ha posado
                const clear = mix(float(1), step(map.g.add(snow.ref), y.add(ground ? 0.9 : 0)), hold).mul(outsideCoach(vec2(x, z), y))
                const v = normalize(ground ? vec3(this.speed.x, 0, this.speed.z) : this.speed), side = normalize(to.div(away).cross(v).add(vec3(1e-4, 0, 0)))
                const s = seed.w.mul(0.9).add(0.55).mul(size), long = float(1).add(this.gale.mul(ground ? 9 : 5 * stretch))
                alpha.assign(smoothstep(0.3, 1.5, away).mul(smoothstep(span * 0.5, span * 0.36, away)).mul(clear))
                return at.add(side.mul(positionLocal.x.mul(s))).add(v.mul(positionLocal.y.mul(s).mul(long)))
            })()
            const c = uv().sub(0.5).length(), soft = smoothstep(0.5, 0.05, c)
            m.colorNode = mix(vec3(0.84, 0.89, 0.96), vec3(1), varying(seed.y)).mul(day.ambient.mul(0.8).add(day.shine.mul(0.12)).add(0.06))
            m.opacityNode = soft.mul(alpha).mul(opacity).mul(ground ? this.blow : 1)
            const mesh = new THREE.InstancedMesh(g, m, count), one = new THREE.Matrix4()
            for(let i = 0; i < count; i++) mesh.setMatrixAt(i, one)
            mesh.frustumCulled = false; mesh.renderOrder = 8; this.scene.add(mesh); this.layers.push({ mesh, count, ground })
        }
        layer(counts, 40, 22, 0.085, 0.95)
        layer(Math.round(counts * 0.12), 9, 7, 0.032, 0.8, { stretch: 0.7 })
        layer(Math.round(counts * 0.5), 90, 46, 0.17, 0.6)
        layer(Math.round(counts * 0.3), 40, 1, 0.13, 0.2, { ground: true })
    }

    // ── Para el juego: cuánta nieve hay en un punto y cuánto cede
    at(x, z, y = 0, any = false)
    {
        if(this.sheltered && !any || this.weather.depth < 0.001 && eternal(x, z, y) <= 0 || this.covered(x, z, y)) return 0
        const flat = (this.caminos?.at(x, z) ? 0.08 : 1) * Math.max(this.weather.depth * (1 - aridity(x, z)) * (1 - ashes(x, z)), eternal(x, z, y) * 0.24) * (y > 0.3 && !valley(x, z) ? 1 - THREE.MathUtils.smoothstep(slope(x, z, 0.8), 0.85, 1.5) : 1) // en lo empinado no se sostiene
        return y < 2 && this.rails ? this.rails.extra(x, z, flat) : flat
    }
    // casas, porches, tren, puentes, agua y orilla del mar
    covered(x, z, y = 0)
    {
        const c = this.lastCover ??= { x: 1e9, z: 0, value: false }
        if(Math.abs(c.x - x) + Math.abs(c.z - z) < 0.05) return c.value
        c.x = x; c.z = z
        return c.value = this.interiors?.floorAt(x, z, y) != null || this.train?.floorAt?.(x, z, y) != null || this.lighthouse?.floorAt(x, z, y) != null || this.railway?.floorAt?.(x, z, y) != null || this.river?.deck(x, z) != null || this.puentes?.floorAt(x, z, y) != null || riverGround(x, z) < -0.3 || !valley(x, z) && (waterAt(x, z) ?? -99) > sample(x, z) - 0.05 || z > coastZ(x) - 2
    }
    cell(x, z) { return Math.round(x / 0.45) * 100003 + Math.round(z / 0.45) }
    // 0 = sin pisar, 1 = ya hay camino abierto
    // (la huella que se está haciendo ahora mismo no cuenta: si no, el paso iría a tirones)
    trodden(x, z) { const t = this.packed.get(this.cell(x, z)); return t === undefined || this.walked - t.at < 2.5 ? 0 : Math.max(0, 1 - (this.filled - t.filled) / 0.2) }
    // la nieve apretada bajo la suela aguanta algo de peso
    footing(x, z, y) { const d = this.at(x, z, y); return d < 0.02 ? 0 : d * 0.16 }
    // freno al andar: abrirse paso cuesta, volver por la propia huella mucho menos
    drag(x, z, y) { const d = this.at(x, z, y); return 1 / (1 + d * 2.6 * (1 - this.trodden(x, z) * 0.7)) }

    // empuje del aire sobre el jugador, 0..1 (en ventisca llega a oleadas)
    gust() { const g = this.push ??= { x: 0, z: 0 }, k = this.sheltered || !this.velocity ? 0 : this.weather.storm * (0.45 + this.weather.surge * 0.55) / 15; g.x = (this.velocity?.x ?? 0) * k; g.z = (this.velocity?.y ?? 0) * k; return g }

    // niebla, cielo y luz de la nevada
    atmosphere(dt, { daylight, sky, camera, wind, indoors })
    {
        const w = this.weather, fog = this.scene.fog, clear = this.clearFog ??= { near: fog.near, far: fog.far }, L = THREE.MathUtils.lerp
        const high = THREE.MathUtils.smoothstep(camera.position.y, 12, 36) * (this.peakFall ?? 0), thick = Math.max(w.fall * 0.62, high * 0.9, w.storm * (0.8 + w.surge * 0.2))
        this.veil = (this.veil ?? 0) + (thick - (this.veil ?? 0)) * Math.min(1, dt * 1.5)
        const v = this.veil, white = Math.max(high, w.storm * (0.55 + w.surge * 0.45))
        // visibilidad: unos 150 m nevando, 40 en la cumbre y de 14 a 30 en lo peor de la ventisca
        // desde lo alto se ve más lejos: los valles no se quedan en blanco vistos desde las cumbres
        const lift = Math.max(0, camera.position.y - 10), seeNear = clear.near + lift * 4, seeFar = clear.far + lift * 14
        const far = L(L(seeFar, 170, Math.min(1, v * 1.6)), L(30, 12, w.surge) + (1 - w.storm) * 34, Math.min(1, white))
        fog.near = L(L(seeNear, 12, Math.min(1, v * 1.6)), 0.5, Math.min(1, white)); fog.far = far
        fog.color.copy(daylight.fogClear)
        this.pale ??= new THREE.Color(); this.pale.set('#d3dbe8').multiply(day.ambient.value); fog.color.lerp(this.pale, Math.min(1, v * 1.3))
        sky.overcast.value = w.cloud; sky.fog.value.copy(fog.color); sky.veil.value = snow.murk.value = Math.min(1, Math.max(0, white * 1.15 + v * 0.45)); snow.air.value.copy(fog.color)
        this.glare = (this.glare ?? 1) + ((indoors ? 0 : 1) - (this.glare ?? 1)) * (1 - Math.exp(-dt * 2)); daylight.outside = this.glare; daylight.snowy = snow.dust.value
        if(Math.abs((daylight.overcast ?? 0) - w.cloud) > 0.01) { daylight.overcast = w.cloud; daylight.apply() }
    }

    // lo que no cabe en este fotograma espera al siguiente: ninguna pisada se pierde
    stamp(x, z, dx, dz, radius, clearance, rim = 1)
    {
        const e = [x, z, dx, dz, radius, clearance, rim, this.laid ??= 0], w = this.seen; if(!w || this.within(w, x, z)) { if(this.stamps.length < 400) this.stamps.push(e) }
        // la simulación solo cubre unos metros alrededor; el rastro de toda la gente se apunta aparte y se vuelve a marcar cuando ese trozo entra otra vez
        const m = this.marks ??= new Map(), l = this.order ??= [], k = Math.floor(x / 4) * 4096 + Math.floor(z / 4); (m.get(k) ?? m.set(k, []).get(k)).push(e); l.push(k); if(l.length > 14000) for(const q of l.splice(0, 1000)) { const c = m.get(q); c.shift(); if(!c.length) m.delete(q) }
    }
    within(w, x, z) { return Math.abs(x - w.x) < w.h && Math.abs(z - w.z) < w.h }
    // huellas apuntadas que acaban de entrar en la ventana; from: la ventana de antes (null: todas)
    recall(x, z, from)
    {
        const w = this.seen = { x, z, h: this.size / 2 - 0.4 }; if(!this.marks) return; const late = this.late ??= []; if(!from) late.length = 0
        for(let i = Math.floor((x - w.h) / 4); i <= Math.floor((x + w.h) / 4); i++) for(let j = Math.floor((z - w.h) / 4); j <= Math.floor((z + w.h) / 4); j++) for(const e of this.marks.get(i * 4096 + j) ?? []) if(this.within(w, e[0], e[1]) && !(from && this.within(from, e[0], e[1]))) late.push(e)
    }

    // rastro de quien anda: cada pocos palmos, la huella de un pie, y con nieve honda el surco que abren las piernas, sin cortes.
    // who: cualquier objeto (guarda por dónde iba); r: grosor de la pierna; gauge: separación de cada pata al centro
    trace(who, x, z, y, r = 0.075, gauge = 0.1, stride = 0.3)
    {
        const t = who.trace ??= { x, z, side: 1 }, dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if(d > 3) { t.x = x; t.z = z; return } if(d < stride) return
        const mx = (x + t.x) / 2, mz = (z + t.z) / 2, ux = dx / d, uz = dz / d; t.x = x; t.z = z; t.side *= -1; const depth = this.at(mx, mz, y, true); if(depth < 0.006) return
        const s = t.side * gauge; this.stamp(mx + uz * s, mz - ux * s, ux * r * 1.35, uz * r * 1.35, r * 1.05, depth * 0.08)
        // hasta media caña se levanta el pie; de ahí en adelante, se arrastra
        const plough = THREE.MathUtils.smoothstep(depth, 0.05, 0.22) * (0.56 + Math.random() * 0.06), sway = (Math.random() - 0.5) * r * 0.25; if(plough > 0.02) for(const k of [-1, 1]) this.stamp(mx + uz * (gauge * k + sway), mz - ux * (gauge * k + sway), dx * 0.56, dz * 0.56, r * (1.05 + Math.random() * 0.12), depth * (1 - plough), 0.9)
    }
    // rodada de una rueda: una línea seguida
    rut(who, x, z, y, r = 0.055)
    {
        const t = who.rut ??= { x, z }, dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if(d > 3) { t.x = x; t.z = z; return } if(d < 0.3) return
        const mx = (x + t.x) / 2, mz = (z + t.z) / 2, depth = this.at(mx, mz, y, true); t.x = x; t.z = z; if(depth >= 0.006) this.stamp(mx, mz, dx * 0.55, dz * 0.55, r, depth * 0.18, 0.8)
    }

    // las botas: se siguen los huesos de los pies, así que las huellas caen justo donde pisa
    feet(player, dt)
    {
        const bones = this.feetBones ??= ['L', 'R'].map(s => ({ foot: player.character.model.getObjectByName(`Bip01_${s}_Foot`), toe: player.character.model.getObjectByName(`Bip01_${s}_Toe0`), at: new THREE.Vector3(), tip: new THREE.Vector3(), down: false }))
        this.walked = (this.walked ?? 0) + dt; const p = player.position, depth = this.at(p.x, p.z, p.y), c = Math.cos(player.heading), s = Math.sin(player.heading)
        if(!bones[0].foot) return
        for(const b of bones) { b.foot.getWorldPosition(b.at); if(b.toe) b.toe.getWorldPosition(b.tip); else b.tip.set(b.at.x + s * 0.14, b.at.y - 0.06, b.at.z + c * 0.14) }
        if(player.grounded && !player.riding) { const low = Math.min(...bones.map(b => b.at.y - (b.ground = player.groundAt(b.at.x, b.at.z)))); this.ankles = THREE.MathUtils.clamp(this.ankles === null ? low : Math.min(this.ankles + dt * 0.02, low), 0.06, 0.14) } // al sentarse, trepar o saltar el tobillo baja mucho: que no se quede con esa medida
        if(player.grounded && !player.riding && !player.seat) this.trace(this.mine ??= {}, p.x, p.z, p.y, 0.07, 0.095, 0.16)
        if(depth < 0.006 || player.riding) return
        for(const b of bones)
        {
            // cada bota, sobre el suelo que tiene debajo: en cuesta no es el mismo que el del cuerpo
            const ground = b.ground = player.groundAt(b.at.x, b.at.z), lift = Math.max(0, b.at.y - (this.ankles ?? 0.1) - ground) + this.footing(p.x, p.z, p.y), dx = b.tip.x - b.at.x, dz = b.tip.z - b.at.z, l = Math.hypot(dx, dz) || 1
            const sole = 0.095, ux = dx / l * sole, uz = dz / l * sole, touching = lift < depth
            // pie hundido: media suela por cada lado del centro de la bota
            if(touching) this.stamp(b.at.x + ux * 0.6, b.at.z + uz * 0.6, ux, uz, 0.062 + Math.min(0.035, depth * 0.1), lift)
            const landed = touching && !b.down
            if(landed || touching && player.speed > 0.5) { const c = this.cell(b.at.x, b.at.z), o = this.packed.get(c); this.packed.set(c, { filled: this.filled, at: o && this.walked - o.at > 2.5 ? o.at : o?.at ?? this.walked }) }
            // al sacar o meter el pie saltan terrones y polvo de nieve
            if((landed || b.down && !touching) && player.speed > 0.6) this.puff(b.at.x, ground + depth, b.at.z, player, depth)
            b.down = touching
        }
        // caer de un salto abre un hoyo
        if(player.grounded && this.airborne > 0.25) { this.stamp(p.x, p.z, 0.02, 0, 0.24, depth * 0.45, 1.6); for(let i = 0; i < 5; i++) this.puff(p.x, p.y + depth, p.z, player, depth * 1.6) }
        this.airborne = player.grounded ? 0 : (this.airborne ?? 0) + dt
        if(this.packed.size > 6000) for(const k of [...this.packed.keys()].slice(0, 2000)) this.packed.delete(k)
    }

    puff(x, y, z, player, depth)
    {
        const k = Math.min(1, depth * 3), run = player.speed / 5
        for(let i = 0; i < 2; i++) this.vapour.emit(x + (Math.random() - 0.5) * 0.12, y, z + (Math.random() - 0.5) * 0.12, player.velocity.x * 0.35 + (Math.random() - 0.5), 0.5 + run * 0.9, player.velocity.z * 0.35 + (Math.random() - 0.5), { life: 0.7, size: 0.1 + k * 0.12, grow: 1.8, alpha: 0.2 + k * 0.3, tone: 1.25, drag: 2.2, rise: -0.7, fade: 1.4, soft: true })
    }

    clear(target) { const r = this.renderer; r.setRenderTarget(target); r.setClearColor(0, 0); r.clear() }

    update(dt, { camera, player, focus, wind, train, animals, gente, indoors, elapsed })
    {
        const w = this.weather, p = focus, ground = focus.y ?? 0
        // nieve perpetua aquí o a unos pasos: cumbres y también las tierras frías a ras de mar
        let high = 0; for(const [a, b] of [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]]) high = Math.max(high, eternal(p.x + a, p.z + b, valley(p.x + a, p.z + b) ? 0 : sample(p.x + a, p.z + b)))
        this.sheltered = !!indoors || player.riding
        this.filled = (this.filled ?? 0) + (w.fall * 0.0042 + Math.max(0, wind.gust * wind.force - 0.9) * 0.0022) * dt
        const depth = Math.max(w.depth, high * 0.24)
        snow.depth.value = w.depth
        // copas y tejados cuajan casi a la vez que el suelo: con tres dedos ya se ve blanco a lo lejos
        snow.dust.value = Math.pow(Math.min(1, w.depth / 0.085), 0.6) * 0.82 + Math.min(1, w.depth / DEEP) * 0.18
        snow.body.value += ((this.sheltered ? 0 : Math.min(0.9, w.fall * 0.7 + w.storm * 0.4)) - snow.body.value) * (1 - Math.exp(-dt / (w.fall > 0.05 ? 16 : 7)))
        snow.plaster.value += ((w.storm > 0.5 ? 1 : 0) * Math.min(1, w.depth * 6) - snow.plaster.value) * (1 - Math.exp(-dt / (w.storm > 0.5 ? 22 : 60)))
        snow.wind.value.copy(wind.direction.value)
        snow.eye.value.set(p.x, camera.position.y, p.z)

        // el mapa se rehace al alejarse de donde se tomó
        const on = depth > 0.0005 || w.fall > 0
        const c = this.captured
        // tras un salto (al cargar o teletransportarse) el terreno de alrededor aún no está puesto: se vuelve a mirar enseguida
        const jumped_ = !c || Math.hypot(c.x - p.x, c.z - p.z) > 30
        if(on && jumped_) this.again = 12
        const settle = this.again > 0 && --this.again % 5 === 0
        if(on && (!c || settle || Math.hypot(c.x - p.x, c.z - p.z) > 13 || Math.abs(c.y - ground) > 6 || (this.age = (this.age ?? 0) + dt) > 25)) { this.age = 0; this.capture(p, ground) }

        this.rails?.update(dt, { depth: w.depth, trains: train.gran?.trains.length ? [...train.trains, ...train.gran.trains] : train.trains, focus: p, vapour: this.vapour, captured: this.captured, wind })
        if(depth > 0.004)
        {
            this.feet(player, dt)
            // los animales, la gente y los carros también dejan rastro
            const close = (a) => Math.abs(a.x - p.x) < 75 && Math.abs(a.z - p.z) < 75
            for(const h of animals.herds) if(h.kind.gait === 'walk' || h.kind.gait === 'hop' || h.kind.gait === 'bird') for(const a of h.items) if(a.speed > 0.05 && close(a)) { const r = Math.max(0.035, h.kind.r * 0.1); this.trace(a, a.x, a.z, a.y || ground, r, r * 1.5, Math.max(0.12, h.kind.r * 0.42)) }
            for(const q of gente?.walkers ?? []) if(close(q)) this.trace(q, q.x, q.z, q.y)
            for(const q of gente?.wheels ?? []) if(close(q)) this.rut(q, q.x, q.z, q.y)
            const now = this.stamps.splice(0, STAMPS)
            // con lo que sobra, las que vuelven a la vista, menos la nieve que haya caído desde entonces
            while(now.length < STAMPS && this.late?.length) { const e = this.late.shift(), c = e[5] + this.laid - e[7]; if(c < Math.max(w.depth, high * 0.24) * 0.9) now.push([e[0], e[1], e[2], e[3], e[4], c, e[6]]) }
            now.forEach(([x, z, dx, dz, r, y, k], i) => { this.stampA.array[i].set(x, z, dx, dz); this.stampB.array[i].set(r, y, k, 0) })
            this.count.value = now.length

            const t = this.texel * 4, ox = Math.round(p.x / t) * t, oz = Math.round(p.z / t) * t, o = this.origin.value
            this.shift.value.set((ox - o.x) / this.size, (oz - o.y) / this.size)
            const jumped = Math.abs(ox - o.x) > this.size || Math.abs(oz - o.y) > this.size
            this.fresh.value = !this.running || jumped ? 1 : 0; if(this.fresh.value || !this.seen) this.recall(ox, oz, null); else if(Math.hypot(ox - this.seen.x, oz - this.seen.z) > 1.2) this.recall(ox, oz, this.seen); this.running = true
            o.set(ox, oz)
            this.fill.value = Math.min(0.02, (Math.max(w.fall, high * (this.peakFall ?? 0)) * 0.0026 + Math.max(0, wind.gust * wind.force - 0.9) * 0.0034) * dt); this.laid = (this.laid ?? 0) + this.fill.value; this.pace.value = Math.min(2, dt * 60) // se desmorona igual de deprisa a 30 que a 144 fotogramas
            const r = this.renderer, saved = THREE.RendererUtils.resetRendererState(r)
            r.setRenderTarget(this.back); this.simulate.render(r)
            THREE.RendererUtils.restoreRendererState(r, saved)
            ;[this.front, this.back] = [this.back, this.front]; this.state.value = this.front.texture
        }
        else { this.running = false; this.stamps.length = 0; if(this.marks) this.marks = this.order = this.late = this.seen = null }
        this.mantle.visible = depth > 0.004 || snow.railOn.value > 0

        // copos: velocidad terminal de un copo (~1 m/s) más el arrastre del aire
        const fall = Math.max(w.fall, this.peakFall ?? 0), air = wind.at(p.x, p.z, this.air ??= { x: 0, z: 0 }), V = this.velocity ??= new THREE.Vector2()
        V.x += (air.x - V.x) * Math.min(1, dt * 1.6); V.y += (air.z - V.y) * Math.min(1, dt * 1.6)
        const gale = THREE.MathUtils.smoothstep(V.length(), 5, 16), drop = 1.15 + gale * 1.6
        this.fallen.value += drop * dt; this.blown.value.x += V.x * dt; this.blown.value.y += V.y * dt; this.clock.value = elapsed
        this.speed.value.set(V.x, -drop, V.y); this.gale.value = gale; this.creep.value.set(this.blown.value.x, this.blown.value.y)
        this.blow.value = THREE.MathUtils.smoothstep(V.length(), 5.5, 13) * Math.min(1, depth * 9)
        for(const l of this.layers)
        {
            l.mesh.visible = l.ground ? this.blow.value > 0.02 : fall > 0.01
            l.mesh.count = l.ground ? l.count : Math.max(1, Math.round(l.count * Math.min(1, fall * (0.7 + w.storm * 0.3))))
        }
        // cortinas de nieve que cruzan en las rachas
        this.powder -= dt
        if(w.storm > 0.35 && !indoors && this.powder < 0)
        {
            this.powder = 0.16; const a = Math.random() * 6.28, d = 5 + Math.random() * 16
            this.vapour.emit(p.x + Math.cos(a) * d - V.x * 0.7, ground + 0.5 + Math.random() * 2.5, p.z + Math.sin(a) * d - V.y * 0.7, V.x, 0, V.y, { life: 2.4, size: 4.5, grow: 0.9, alpha: 0.2 * w.storm * (0.4 + w.surge), tone: 1.15, drag: 3, rise: 0.1, fade: 0.9, soft: true })
        }
        // el vaho de la respiración
        if(depth > 0.05 || w.cloud > 0.6) if((this.breath -= dt) < 0 && !player.riding)
        {
            this.breath = player.speed > 3.5 ? 1.1 : 2.6; const s = Math.sin(player.heading), k = Math.cos(player.heading)
            this.vapour.emit(p.x + s * 0.2, ground + 1.62, p.z + k * 0.2, s * 0.6 + player.velocity.x, 0.05, k * 0.6 + player.velocity.z, { life: 1, size: 0.09, grow: 2.6, alpha: 0.24, tone: 1.1, drag: 3, rise: 0.15, fade: 1.5, soft: true })
        }
    }
}
const DEEP = 0.4
export const floorLayer = (mesh) => mesh.layers.enable(FLOOR)
