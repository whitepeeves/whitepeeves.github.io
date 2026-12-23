import * as THREE from 'three/webgpu'
import { step, sin, cos, smoothstep, mix, float, mod, texture, transformNormalToView, varying, rotateUV, cameraPosition, positionWorld, vec3, vec2, modelWorldMatrix, Fn, attribute, uniform, atan, length, color, normalize, dot, max, pow } from 'three/tsl'
import { day } from '../world/daylight.js'
import { tread } from './Tread.js'

// Césped del portfolio antiguo (World/Grass.js).
// Se conserva sin cambios: campo de briznas que se reciclan alrededor del jugador (mod sobre el tamaño),
// forma de triángulo, altura con ruido, rotación hacia la cámara y desplazamiento por viento (wind.offsetNode).
// Cambios respecto al original:
//  - sin singleton Game: recibe noises, wind, mask y radio por parámetro
//  - material estándar de three en lugar de MeshDefaultMaterial (que dependía del sistema de luz del mapa de Bruno)
//  - la hierba se encoge en el borde del campo para que no se vea el corte
// Cambios para el juego (el viento es el mismo): tres briznas finas por punto en vez de una ancha,
// cada una con su caída y su tono. Cada brizna es curva (5 vértices), con nervio, contraluz y alguna espiga.
const BLADES = 3
// [lado, altura] de cada vértice: base, medio y punta
const SHAPE = [[-1, 0], [1, 0], [-0.72, 0.55], [0.72, 0.55], [0, 1]]

export class Grass
{
    constructor({ scene, noises, wind, mask, snow = null, radius = 24, subdivisions = 220 })
    {
        this.scene = scene
        this.noises = noises
        this.wind = wind
        this.mask = mask
        this.snow = snow

        this.subdivisions = subdivisions
        this.radius = radius
        this.size = radius * 2
        this.surfaceIdeal = 2000
        this.surfaceOverflow = Math.max(0, this.size * this.size - this.surfaceIdeal) / this.surfaceIdeal

        this.setMaterial()
        this.setGeometry()
        this.setMesh()
    }

    get count() { return this.subdivisions * this.subdivisions * BLADES }
    get fragmentSize() { return this.size / this.subdivisions }

    setGeometry()
    {
        const count = this.count, V = SHAPE.length
        const position = new Float32Array(count * V * 2)
        const heightRandomness = new Float32Array(count * V)
        const corner = new Float32Array(count * V * 2)
        const index = new Uint32Array(count * 9)

        for(let iX = 0; iX < this.subdivisions; iX++)
        {
            const fragmentX = (iX / this.subdivisions - 0.5) * this.size + this.fragmentSize * 0.5

            for(let iZ = 0; iZ < this.subdivisions; iZ++)
            {
                const fragmentZ = (iZ / this.subdivisions - 0.5) * this.size + this.fragmentSize * 0.5

                for(let k = 0; k < BLADES; k++)
                {
                    const i = (iX * this.subdivisions + iZ) * BLADES + k
                    const positionX = fragmentX + (Math.random() - 0.5) * this.fragmentSize * 1.3
                    const positionZ = fragmentZ + (Math.random() - 0.5) * this.fragmentSize * 1.3
                    // el mismo azar en todos los vértices: la brizna entera comparte altura, caída y tono
                    const seed = Math.random()
                    for(let v = 0; v < V; v++)
                    {
                        const n = i * V + v
                        position[n * 2] = positionX; position[n * 2 + 1] = positionZ
                        heightRandomness[n] = seed
                        corner[n * 2] = SHAPE[v][0]; corner[n * 2 + 1] = SHAPE[v][1]
                    }
                    const o = i * V
                    index.set([o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4], i * 9)
                }
            }
        }

        const geometry = new THREE.BufferGeometry()
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1)
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 2))
        geometry.setAttribute('heightRandomness', new THREE.Float32BufferAttribute(heightRandomness, 1))
        geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2))
        geometry.setIndex(new THREE.BufferAttribute(index, 1))
        this.geometry = geometry
    }

    setMaterial()
    {
        this.center = uniform(new THREE.Vector2())
        this.sunDirection = day.sun

        const corner = attribute('corner', 'vec2')
        // acotados: en briznas de canto, el suavizado de bordes los extrapola y salían píxeles cegadores
        const tipness = varying(corner.y).clamp(0, 1)
        const across = varying(corner.x).clamp(-1, 1)
        const bladeFacing = varying(vec3())
        const bladePosition = varying(vec2())

        this.bladeWidth = uniform(0.0205 * (1 + this.surfaceOverflow * 0.5))
        this.bladeHeight = uniform(0.6 * (1 + this.surfaceOverflow * 0.5))
        this.bladeHeightRandomness = uniform(0.6)
        this.sizeUniform = uniform(this.size)
        this.radiusUniform = uniform(this.radius)

        const hiddenThreshold = 0.1
        const terrainDataGrass = this.mask(bladePosition)
        const hidden = step(terrainDataGrass.sub(0.4), hiddenThreshold)

        // Color: manchas grandes y matas pequeñas, base oscura, centro vivo y punta amarillenta
        this.colorA = uniform(color('#3f6b22'))
        this.colorB = uniform(color('#85a634'))
        const patch = texture(this.noises.perlin, bladePosition.mul(0.021)).r
        const tuft = texture(this.noises.perlin, bladePosition.mul(0.19)).r
        const baseColor = mix(this.colorA, this.colorB, patch.mul(1.2).add(tuft.sub(0.5).mul(0.9)).sub(0.1).clamp(0, 1))
        const seed = varying(attribute('heightRandomness'))
        const spike = step(0.972, seed)          // alguna espiga seca, más alta
        const dry = smoothstep(0.84, 1.0, seed).max(spike)
        const blade = mix(baseColor.mul(seed.mul(0.45).add(0.78)), color('#b9a65c'), dry.mul(0.75))
        const tip = mix(blade, color('#c4c862'), smoothstep(0.6, 1.0, tipness).mul(0.45))
        // nervio central y sombra entre las bases
        const rib = float(1).add(smoothstep(0.35, 0.0, across.abs()).mul(0.16)).sub(across.abs().mul(0.08))
        const occlusion = mix(float(0.34), float(1.12), smoothstep(0.0, 0.8, tipness).mul(terrainDataGrass.mul(0.5).add(0.5)))

        this.material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.78, metalness: 0 })
        this.material.userData.snow = 'grass'
        this.material.colorNode = tip.mul(occlusion).mul(rib)
        this.material.normalNode = transformNormalToView(normalize(vec3(0, 1, 0).add(bladeFacing.mul(across).mul(0.45))))
        // luz que atraviesa la hoja al mirar hacia el sol
        const view = normalize(positionWorld.sub(cameraPosition))
        const back = pow(max(dot(view, this.sunDirection), 0), 3)
        this.material.emissiveNode = tip.mul(back.mul(tipness.mul(tipness)).mul(0.55)).mul(day.shine)

        this.material.positionNode = Fn(() =>
        {
            // Blade position
            const position = attribute('position')

            const loopPosition = position.sub(this.center)
            const halfSize = this.sizeUniform.mul(0.5)
            loopPosition.x.assign(mod(loopPosition.x.add(halfSize), this.sizeUniform).sub(halfSize))
            loopPosition.y.assign(mod(loopPosition.y.add(halfSize), this.sizeUniform).sub(halfSize))

            const position3 = vec3(loopPosition.x, 0, loopPosition.y).add(vec3(this.center.x, 0, this.center.y))
            const worldPosition = modelWorldMatrix.mul(position3)
            bladePosition.assign(worldPosition.xz)

            // Height
            const random = attribute('heightRandomness')
            const heightVariation = texture(this.noises.perlin, bladePosition.mul(0.0321)).r.add(0.5)
            const clump = texture(this.noises.perlin, bladePosition.mul(0.19)).r.mul(0.9).add(0.55)
            const edgeFade = smoothstep(this.radiusUniform, this.radiusUniform.mul(0.72), length(loopPosition))
            const height = this.bladeHeight
                .mul(this.bladeHeightRandomness.mul(random).add(this.bladeHeightRandomness.oneMinus()))
                .mul(heightVariation)
                .mul(clump)
                .mul(step(0.972, random).mul(0.45).add(1))
                .mul(terrainDataGrass)
                .mul(edgeFade)
                .mul(this.snow ? this.snow(bladePosition) : 1)

            // Shape
            const up = corner.y
            const vertexPosition = position3.add(vec3(corner.x.mul(this.bladeWidth).mul(terrainDataGrass), up.mul(height).mul(up.mul(up).mul(-0.1).add(1)), 0))
            // caída natural, distinta en cada brizna: se curva más cuanto más arriba
            const lean = random.mul(37)
            vertexPosition.addAssign(vec3(sin(lean), 0, sin(lean.mul(1.7).add(2))).mul(up.mul(up)).mul(height).mul(0.5))

            // Vertex rotation
            const angleToCamera = atan(worldPosition.z.sub(cameraPosition.z), worldPosition.x.sub(cameraPosition.x)).add(- Math.PI * 0.5)
            vertexPosition.xz.assign(rotateUV(vertexPosition.xz, angleToCamera, worldPosition.xz))
            bladeFacing.assign(vec3(cos(angleToCamera), 0, sin(angleToCamera)))

            // Wind (el del portfolio antiguo, aplicado a lo largo de la curva de la brizna)
            const wind = this.wind.offsetNode(worldPosition.xz).mul(up.mul(up)).mul(height).mul(2)
            vertexPosition.addAssign(vec3(wind.x, 0, wind.y))

            // y se aparta al pisarla
            const push = tread.pushNode(worldPosition.xz)
            vertexPosition.addAssign(vec3(push.x, push.y.mul(-0.55), push.z).mul(up).mul(height).mul(vec3(1.15, 1, 1.15)))

            // Hide (far above)
            vertexPosition.y.addAssign(hidden.mul(100))

            return vertexPosition
        })()
    }

    setMesh()
    {
        this.mesh = new THREE.Mesh(this.geometry, this.material)
        this.mesh.frustumCulled = false
        this.mesh.receiveShadow = true
        this.scene.add(this.mesh)
    }

    // Cambia la densidad (calidad gráfica) reconstruyendo solo la geometría
    setSubdivisions(subdivisions)
    {
        if(subdivisions === this.subdivisions) return
        this.subdivisions = subdivisions
        this.geometry.dispose()
        this.setGeometry()
        this.mesh.geometry = this.geometry
    }

    update(focus)
    {
        this.center.value.set(focus.x, focus.z)
    }
}
