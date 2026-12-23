import * as THREE from 'three/webgpu'
import { step, sin, cos, smoothstep, mix, float, mod, texture, transformNormalToView, varying, cameraPosition, positionWorld, vec3, vec2, Fn, attribute, uniform, uniformArray, length, color, normalize, dot, max, min, pow, fract, floor, cross, sign, abs, select } from 'three/tsl'
import { day } from '../world/daylight.js'

// La hierba. Tres campos de briznas que se reciclan alrededor del jugador (mod sobre el tamaño):
//   cerca   briznas finas de verdad (1 a 2 cm), curvas, con nervio, espiga y matas que se abren desde su centro
//   medio   menos briznas y algo más anchas, hasta donde ya no se distinguen
//   lejos   haces sueltos que se funden con el color del suelo: el prado no se corta a la vista
// La altura la manda lo pisado que está el sitio (GrassMask.wear): a ras en los caminos, corta y aplastada en la
// orilla, y crece poco a poco hasta la pradera, con zonas altas, bajas y secas. Se aparta al paso del jugador y
// tarda unos segundos en levantarse.
const FULL = 280 // «subdivisions» de la calidad alta: el resto escala con ella
// alturas de los vértices de cada brizna y su anchura (la punta cierra en un solo vértice)
const FIELDS = [
    { name: 'near', radius: 9.5, density: 290, power: 1.8, levels: [0, 0.3, 0.6, 0.84, 1], wide: 1, from: 0 },
    { name: 'mid', radius: 23, density: 42, power: 1.8, levels: [0, 0.5, 1], wide: 1.9, from: 9.5 },
    { name: 'far', radius: 52, density: 6.5, power: 1.5, levels: [0, 1], wide: 4.6, from: 23 },
]
const TRAIL = 8

// cómo es el prado en cada punto (lo comparten las briznas y el suelo que tienen debajo):
// verdor, sequedad, altura media de la pradera y cuánto ha crecido al alejarse de lo pisado
export function prairie(perlin, mask, p)
{
    const warp = texture(perlin, p.mul(0.31)).r.toVar(), wide = texture(perlin, p.mul(0.017)).r.toVar(), patch = texture(perlin, p.mul(0.071).add(0.21)).r.toVar()
    const dry = smoothstep(0.46, 0.86, wide.mul(0.62).add(patch.mul(0.38))).toVar()
    const meadow = mix(float(0.2), float(0.6), smoothstep(0.24, 0.72, patch.mul(0.65).add(wide.mul(0.35)))).toVar()
    const grown = smoothstep(0.05, 3.6, mask.wear(p).add(warp.sub(0.5).mul(1.3))).toVar()
    return { warp, wide, patch, dry, meadow, grown }
}
export const CANOPY = ['#4a6324', '#76793a'] // color del prado visto de lejos: verde y seco

const hash = p => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))

export class Grass
{
    constructor({ scene, noises, wind, mask, subdivisions = FULL })
    {
        Object.assign(this, { scene, noises, wind, mask, subdivisions })
        this.sunDirection = day.sun
        this.eye = uniform(new THREE.Vector2())           // dónde está quien mira
        // huellas: [x, z, fuerza]; la primera es el jugador
        this.steps = Array.from({ length: TRAIL }, () => new THREE.Vector3(0, 0, 0)); this.trail = uniformArray(this.steps, 'vec3')
        this.stout = uniform(this.girth)                  // con menos briznas, algo más anchas
        this.group = new THREE.Group(); scene.add(this.group)
        this.fields = FIELDS.map(spec => this.field(spec))
    }

    get girth() { return Math.pow(FULL / this.subdivisions, 0.75) }
    count(spec) { const k = Math.pow(this.subdivisions / FULL, spec.power); return Math.round(2 * spec.radius * Math.sqrt(spec.density * k)) }

    geometry(spec)
    {
        const n = this.count(spec), size = spec.radius * 2, cell = size / n, levels = spec.levels, V = levels.length * 2 - 1, T = levels.length * 2 - 3
        const position = new Float32Array(n * n * V * 2), data = new Uint8Array(n * n * V * 4), index = new Uint32Array(n * n * T * 3)
        let b = 0
        for(let i = 0; i < n; i++) for(let j = 0; j < n; j++, b++)
        {
            const x = ((i + 0.5 + (Math.random() - 0.5) * 1.5) / n - 0.5) * size, z = ((j + 0.5 + (Math.random() - 0.5) * 1.5) / n - 0.5) * size
            const s = Math.random() * 255, r = Math.random() * 255
            for(let v = 0; v < V; v++)
            {
                const k = b * V + v, tip = v === V - 1, level = levels[v >> 1]
                position[k * 2] = x; position[k * 2 + 1] = z
                data[k * 4] = tip ? 128 : v & 1 ? 255 : 0; data[k * 4 + 1] = Math.round(level * 255); data[k * 4 + 2] = s; data[k * 4 + 3] = r
            }
            const o = b * V; let q = b * T * 3
            for(let l = 0; l < levels.length - 2; l++) { const a = o + l * 2; index[q++] = a; index[q++] = a + 1; index[q++] = a + 2; index[q++] = a + 1; index[q++] = a + 3; index[q++] = a + 2 }
            const a = o + (levels.length - 2) * 2; index[q++] = a; index[q++] = a + 1; index[q++] = a + 2
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(position, 2))
        g.setAttribute('blade', new THREE.BufferAttribute(data, 4, true)) // lado, altura, azar, azar
        g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5)
        return g
    }

    field(spec)
    {
        const center = uniform(new THREE.Vector2()), mesh = new THREE.Mesh(this.geometry(spec), this.material(spec, center))
        mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'cesped-' + spec.name; this.group.add(mesh)
        return { spec, center, mesh }
    }

    material(spec, center)
    {
        const near = spec.name === 'near', far = spec.name === 'far', perlin = this.noises.perlin, size = float(spec.radius * 2)
        const blade = attribute('blade', 'vec4'), side = blade.x.mul(2).sub(1), up = blade.y, seedA = blade.z, seedB = blade.w

        // al píxel: acotados, porque en briznas de canto el suavizado de bordes los extrapola
        const vUp = varying(float(0), 'vGrassUp'), vSide = varying(float(0), 'vGrassSide'), vNormal = varying(vec3(0, 1, 0), 'vGrassNormal')
        const vTint = varying(vec3(0), 'vGrassTint'), vData = varying(vec3(0), 'vGrassData') // [oclusión, sequedad, distancia]

        const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0 })
        m.positionNode = Fn(() =>
        {
            // sitio de la brizna: el campo se recicla alrededor de su centro
            const local = attribute('position', 'vec2').sub(center).toVar()
            local.assign(mod(local.add(size.mul(0.5)), size).sub(size.mul(0.5)))
            const p = local.add(center).toVar(), eyeTo = p.sub(this.eye).toVar(), away = length(eyeTo).toVar()
            const u1 = hash(p.mul(3.17)).toVar(), u2 = hash(p.mul(5.31).add(7)).toVar()

            // matas: rejilla deformada; todas las briznas de una mata comparten altura, tono y rumbo
            const { warp, patch, dry, meadow: field, grown } = prairie(perlin, this.mask, p), cellSize = float(0.62)
            const q = p.add(vec2(warp, texture(perlin, p.mul(0.29).add(0.4)).r).sub(0.5).mul(0.9)).div(cellSize).toVar(), id = floor(q).toVar()
            const clump = hash(id).toVar(), heart = id.add(vec2(hash(id.add(3.7)), hash(id.add(9.2))).mul(0.6).add(0.2)), out = q.sub(heart).toVar()

            const g = this.mask(p).toVar() // cubierta 0..1

            // altura: a ras donde se pisa, y de ahí a la pradera en unos metros
            const meadow = field.mul(clump.mul(0.75).add(0.62))
            const tall = mix(float(0.07), meadow, pow(grown, float(1.25))).mul(seedA.mul(0.65).add(0.6)).mul(mix(float(0.55), float(1), smoothstep(0.3, 0.85, g))).toVar()
            // espigas: solo en la hierba crecida
            const ear = step(0.955, seedB).mul(step(0.24, tall)).toVar()
            tall.mulAssign(ear.mul(0.5).add(1))

            // dónde sale: rala en lo pisado, tupida en el prado, y relevo sin corte entre un campo y el siguiente
            const reach = length(local), alive = smoothstep(0.1, 0.72, g.add(warp.sub(0.5).mul(0.3))).mul(mix(float(0.55), float(1), grown)).toVar()
            alive.mulAssign(smoothstep(float(spec.radius), float(spec.radius * 0.7), reach))
            if(spec.from) alive.mulAssign(smoothstep(float(spec.from * 0.62), float(spec.from * 0.95), away))
            const show = step(u1, alive).mul(step(0.012, tall)).toVar()

            // anchura: nunca menos de lo que ocupa medio píxel, para que no parpadee de lejos
            const profile = near ? mix(float(1).sub(up.mul(up).mul(0.72)), mix(float(0.34), float(0.95), smoothstep(0.5, 0.75, up)), ear) : float(1).sub(up.mul(0.6))
            const broad = u2.mul(0.0055).add(0.0042).mul(smoothstep(0.0, 0.2, tall).mul(0.45).add(0.55)).mul(spec.wide).mul(this.stout).add(away.mul(0.00042)).toVar()

            // rumbo y caída: se abren desde el centro de la mata, cada una a su aire
            const angle = u2.mul(6.2832), lean = normalize(vec2(cos(angle), sin(angle)).mul(0.75).add(out.mul(1.5)).add(0.001)).toVar()
            const bend = seedB.mul(0.55).add(0.2).add(length(out).mul(0.35)).mul(mix(float(0.75), float(1.15), dry)).mul(ear.mul(-0.6).add(1)).toVar()

            // pisadas: se tumba hacia fuera
            const push = vec2(0).toVar(), flat = float(0).toVar()
            if(near) for(let i = 0; i < TRAIL; i++)
            {
                const s = this.trail.element(i), to = p.sub(s.xy), k = smoothstep(i ? 0.42 : 0.62, 0.08, length(to)).mul(s.z)
                push.addAssign(normalize(to.add(0.0001)).mul(k)); flat.assign(max(flat, k))
            }

            const wind = this.wind.offsetNode(p).toVar(), flutter = near ? sin(seedA.mul(40).add(wind.x.mul(26)).add(wind.y.mul(19))).mul(length(wind)).mul(0.18) : float(0)
            const tipOffset = lean.mul(bend).add(wind.mul(1.7)).add(lean.yx.mul(vec2(-1, 1)).mul(flutter)).add(push.mul(1.1)).mul(tall).toVar()
            const drop = float(1).sub(min(dot(tipOffset, tipOffset).div(tall.mul(tall).add(0.0001)).mul(0.32), 0.6)).mul(flat.mul(-0.5).add(1))
            const y = up.mul(2).sub(up.mul(up)).mul(0.35).add(up.mul(0.65)).mul(tall).mul(drop), along = tipOffset.mul(up.mul(up))

            // cara de la hoja: su propio rumbo, girado lo justo para no quedar de canto
            const facing = normalize(eyeTo.add(0.001)), own = lean, across0 = vec2(own.y.negate(), own.x), acrossEye = vec2(facing.y.negate(), facing.x)
            const flip = select(dot(across0, acrossEye).lessThan(0), float(-1), float(1)), across = normalize(mix(across0.mul(flip), acrossEye, far ? 1 : near ? 0.45 : 0.7)).toVar()
            const at = vec3(p.x, 0, p.y).add(vec3(along.x, y, along.y)).add(vec3(across.x, 0, across.y).mul(side).mul(broad).mul(profile))

            // normal de la curva, redondeada a lo ancho y tirando a vertical: el prado se ilumina como un conjunto
            const rise = vec3(tipOffset.x.mul(up).mul(2), tall.mul(drop), tipOffset.y.mul(up).mul(2)), n = normalize(cross(vec3(across.x, 0, across.y), rise)).toVar()
            n.mulAssign(select(dot(n.xz, eyeTo).greaterThan(0), float(-1), float(1)))
            vNormal.assign(normalize(vec3(0, 1, 0).add(n.mul(far ? 0.25 : 0.75)).add(vec3(across.x, 0, across.y).mul(side).mul(near ? 0.4 : 0.2))))

            // tono: verdes que cambian por zonas, por matas y por brizna; lo seco amarillea y las bases son paja
            const lush = mix(color('#35521d'), color('#5f7d2a'), patch), olive = mix(color('#5c6a2c'), color('#7f8238'), clump)
            const green = mix(mix(lush, olive, clump.mul(0.55).add(dry.mul(0.35))), color('#4a7a2c'), smoothstep(0.75, 1.0, u2).mul(0.35)).toVar()
            const straw = max(ear, step(float(0.955).sub(dry.mul(0.3)), seedA)).toVar()
            const turf = mix(color('#6d7f35'), color('#8c8442'), dry).mul(u1.mul(0.35).add(0.85)) // la corta, más clara: le da el sol hasta el pie
            green.assign(mix(turf, green, smoothstep(0.06, 0.26, tall)))
            vTint.assign(mix(green, mix(color('#a8904f'), color('#8f7a44'), u2), straw.mul(0.82)).mul(seedB.mul(0.3).add(0.82)))
            vData.assign(vec3(smoothstep(0.0, 0.3, tall).mul(alive), dry, smoothstep(float(spec.radius * 0.35), float(spec.radius), reach)))
            vUp.assign(up); vSide.assign(side)
            // la que no sale se recoge en un punto bajo tierra
            return mix(vec3(p.x, -2, p.y), at, show)
        })()

        const t = vUp.clamp(0, 1), s = vSide.clamp(-1, 1), pos = positionWorld.xz, gust = this.wind.offsetNode(pos), fade = vData.z.clamp(0, 1)
        const tip = mix(vTint, vTint.mul(color('#f3e9a6')).mul(1.5).add(color('#0c0d04')), smoothstep(0.45, 1, t).mul(0.5))
        const base = mix(tip, color('#5e5230'), smoothstep(0.28, 0.0, t).mul(0.45).mul(vData.x.clamp(0, 1)))
        // entre las bases de la hierba tupida apenas entra luz
        const shade = mix(mix(float(0.95), float(0.42), vData.x.clamp(0, 1)), float(1.08), smoothstep(0.0, 0.75, t))
        const rib = near ? float(1).add(smoothstep(0.32, 0.0, abs(s)).mul(0.2)).sub(smoothstep(0.55, 1, abs(s)).mul(0.1)) : float(1)
        // al pasar la racha, las hojas enseñan el envés, más claro
        const silver = smoothstep(0.05, 0.42, length(gust)).mul(t).mul(0.22)
        const lit = base.mul(shade).mul(rib).mul(silver.add(1))
        m.colorNode = far ? mix(lit, mix(color(CANOPY[0]), color(CANOPY[1]), vData.y), fade.mul(0.75)) : lit
        m.normalNode = transformNormalToView(normalize(vNormal))
        m.roughnessNode = mix(float(0.88), float(0.58), t)
        // luz que atraviesa la hoja al mirar hacia el sol
        const view = normalize(positionWorld.sub(cameraPosition)), back = pow(max(dot(view, this.sunDirection), 0), 4)
        m.emissiveNode = tip.mul(color('#e6f08a')).mul(back.mul(t.mul(t)).mul(0.42)).mul(day.shine)
        return m
    }

    // Cambia la densidad (calidad gráfica) reconstruyendo solo la geometría
    setSubdivisions(subdivisions)
    {
        if(subdivisions === this.subdivisions) return
        this.subdivisions = subdivisions; this.stout.value = this.girth
        for(const f of this.fields) { f.mesh.geometry.dispose(); f.mesh.geometry = this.geometry(f.spec) }
    }

    // focus: el jugador (o el centro del encuadre). camera: los campos se adelantan hacia donde se mira
    update(focus, camera = null, dt = 0)
    {
        const eye = camera?.position ?? focus; this.eye.value.set(eye.x, eye.z)
        const look = this.look ??= new THREE.Vector3(); if(camera) camera.getWorldDirection(look).setY(0).normalize(); else look.set(0, 0, 0)
        for(const f of this.fields) f.center.value.set(eye.x + look.x * f.spec.radius * 0.5, eye.z + look.z * f.spec.radius * 0.5)
        if(focus.y === undefined || !dt) return
        // rastro de pisadas: una cada medio metro; se levanta en unos ocho segundos
        const [me, ...rest] = this.steps, low = focus.y < 0.35 ? 1 : 0; me.set(focus.x, focus.z, low)
        for(const q of rest) q.z = Math.max(0, q.z - dt / 8)
        const last = this.last ??= { x: 1e9, z: 0 }
        if(low && Math.hypot(focus.x - last.x, focus.z - last.z) > 0.5) { last.x = focus.x; last.z = focus.z; const old = rest.reduce((a, b) => a.z < b.z ? a : b); old.set(focus.x, focus.z, 0.85) }
    }
}
