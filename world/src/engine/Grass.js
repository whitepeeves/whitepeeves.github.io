import * as THREE from 'three/webgpu'
import { step, sin, smoothstep, mix, float, mod, texture, transformNormalToView, varying, vertexIndex, rotateUV, cameraPosition, vec3, vec2, modelWorldMatrix, Fn, attribute, uniform, uniformArray, atan, length, color } from 'three/tsl'

// Césped del portfolio antiguo (World/Grass.js).
// Se conserva sin cambios: campo de briznas que se reciclan alrededor del jugador (mod sobre el tamaño),
// forma de triángulo, altura con ruido, rotación hacia la cámara y desplazamiento por viento (wind.offsetNode).
// Cambios respecto al original:
//  - sin singleton Game: recibe noises, wind, mask y radio por parámetro
//  - material estándar de three en lugar de MeshDefaultMaterial (que dependía del sistema de luz del mapa de Bruno)
//  - la hierba se encoge en el borde del campo para que no se vea el corte
// Cambios para el juego (el viento es el mismo): tres briznas finas por punto en vez de una ancha,
// cada una con su caída y su tono.
const BLADES = 3

export class Grass
{
    constructor({ scene, noises, wind, mask, radius = 24, subdivisions = 220 })
    {
        this.scene = scene
        this.noises = noises
        this.wind = wind
        this.mask = mask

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
        const count = this.count
        const position = new Float32Array(count * 3 * 2)
        const heightRandomness = new Float32Array(count * 3)

        for(let iX = 0; iX < this.subdivisions; iX++)
        {
            const fragmentX = (iX / this.subdivisions - 0.5) * this.size + this.fragmentSize * 0.5

            for(let iZ = 0; iZ < this.subdivisions; iZ++)
            {
                const fragmentZ = (iZ / this.subdivisions - 0.5) * this.size + this.fragmentSize * 0.5

                for(let k = 0; k < BLADES; k++)
                {
                const i = (iX * this.subdivisions + iZ) * BLADES + k
                const i3 = i * 3
                const i6 = i * 6

                const positionX = fragmentX + (Math.random() - 0.5) * this.fragmentSize * 1.3
                const positionZ = fragmentZ + (Math.random() - 0.5) * this.fragmentSize * 1.3

                position[i6    ] = positionX
                position[i6 + 1] = positionZ
                position[i6 + 2] = positionX
                position[i6 + 3] = positionZ
                position[i6 + 4] = positionX
                position[i6 + 5] = positionZ

                heightRandomness[i3    ] = Math.random()
                heightRandomness[i3 + 1] = Math.random()
                heightRandomness[i3 + 2] = Math.random()
                // el mismo azar en los tres vértices: la brizna entera comparte altura, caída y tono
                heightRandomness[i3 + 1] = heightRandomness[i3 + 2] = heightRandomness[i3]
                }
            }
        }

        const geometry = new THREE.BufferGeometry()
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1)
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 2))
        geometry.setAttribute('heightRandomness', new THREE.Float32BufferAttribute(heightRandomness, 1))
        this.geometry = geometry
    }

    setMaterial()
    {
        this.center = uniform(new THREE.Vector2())

        const vertexLoopIndex = varying(vertexIndex.toFloat().mod(3))
        const tipness = varying(step(vertexLoopIndex, 0.5))
        const wind = varying(vec2())
        const bladePosition = varying(vec2())

        this.bladeWidth = uniform(0.036 * (1 + this.surfaceOverflow * 0.5))
        this.bladeHeight = uniform(0.6 * (1 + this.surfaceOverflow * 0.5))
        this.bladeHeightRandomness = uniform(0.6)
        this.sizeUniform = uniform(this.size)
        this.radiusUniform = uniform(this.radius)

        const bladeShape = uniformArray([
            // Tip
            0, 1,
            // Left side
            1, 0,
            // Right side
            - 1, 0,
        ])

        const hiddenThreshold = 0.1
        const terrainDataGrass = this.mask(bladePosition)
        const hidden = step(terrainDataGrass.sub(0.4), hiddenThreshold)

        // Color: variación suave por zonas, base oscura y punta clara (equivale al shadowNode del original)
        this.colorA = uniform(color('#4f7d2a'))
        this.colorB = uniform(color('#92ae3a'))
        const patch = texture(this.noises.perlin, bladePosition.mul(0.021)).r
        const baseColor = mix(this.colorA, this.colorB, patch.mul(1.2).sub(0.1).clamp(0, 1))
        const tipLight = mix(float(0.52), float(1.12), tipness.mul(terrainDataGrass.mul(0.5).add(0.5)))

        this.material = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0 })
        const seed = varying(attribute('heightRandomness'))
        // tono propio de cada brizna, con alguna seca
        const dry = smoothstep(0.86, 1.0, seed)
        this.material.colorNode = mix(baseColor.mul(seed.mul(0.45).add(0.78)), color('#b3a256'), dry.mul(0.7)).mul(tipLight)
        this.material.normalNode = transformNormalToView(vec3(0, 1, 0))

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
            const heightVariation = texture(this.noises.perlin, bladePosition.mul(0.0321)).r.add(0.5)
            const edgeFade = smoothstep(this.radiusUniform, this.radiusUniform.mul(0.72), length(loopPosition))
            const height = this.bladeHeight
                .mul(this.bladeHeightRandomness.mul(attribute('heightRandomness')).add(this.bladeHeightRandomness.oneMinus()))
                .mul(heightVariation)
                .mul(terrainDataGrass)
                .mul(edgeFade)

            // Shape
            const shape = vec3(
                bladeShape.element(vertexLoopIndex.mod(3).mul(2)).mul(this.bladeWidth).mul(terrainDataGrass),
                bladeShape.element(vertexLoopIndex.mod(3).mul(2).add(1)).mul(height),
                0
            )

            // Vertex positioning
            const vertexPosition = position3.add(shape)
            // caída natural de la punta, distinta en cada brizna
            const lean = attribute('heightRandomness').mul(37)
            vertexPosition.addAssign(vec3(sin(lean), 0, sin(lean.mul(1.7).add(2))).mul(tipness).mul(height).mul(0.42))

            // Vertex rotation
            const angleToCamera = atan(worldPosition.z.sub(cameraPosition.z), worldPosition.x.sub(cameraPosition.x)).add(- Math.PI * 0.5)
            vertexPosition.xz.assign(rotateUV(vertexPosition.xz, angleToCamera, worldPosition.xz))

            // Wind
            wind.assign(this.wind.offsetNode(worldPosition.xz).mul(tipness).mul(height).mul(2))
            vertexPosition.addAssign(vec3(wind.x, 0, wind.y))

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
