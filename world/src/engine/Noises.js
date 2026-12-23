import * as THREE from 'three/webgpu'
import { vec4, uv } from 'three/tsl'
import { perlinNode } from './noiseNodes.js'

// Textura Perlin de 128 px generada en GPU. Misma receta que el proyecto antiguo
// (perlinNode con 6 celdas y periodo 6, remapeado a 0..1). La usan el viento y el césped.
export class Noises
{
    constructor(renderer)
    {
        this.resolution = 128

        const renderTarget = new THREE.RenderTarget(this.resolution, this.resolution, {
            depthBuffer: false,
            format: THREE.RedFormat,
            type: THREE.HalfFloatType
        })
        this.perlin = renderTarget.texture
        this.perlin.wrapS = THREE.RepeatWrapping
        this.perlin.wrapT = THREE.RepeatWrapping

        // con mipmaps: a lo lejos el ruido se funde en vez de llenar las laderas de puntos
        this.perlin.generateMipmaps = true
        this.perlin.minFilter = THREE.LinearMipmapLinearFilter
        this.perlin.anisotropy = 4

        const material = new THREE.MeshBasicNodeMaterial()
        material.outputNode = vec4(perlinNode(uv(), 6.0, 6.0).remap(0.1, 0.9, 0.0, 1.0), 0, 0, 1)

        const quad = new THREE.QuadMesh(material)
        const state = THREE.RendererUtils.resetRendererState(renderer)
        renderer.setPixelRatio(1)
        renderer.setRenderTarget(renderTarget)
        quad.render(renderer)
        renderer.setRenderTarget(null)
        THREE.RendererUtils.restoreRendererState(renderer, state)
    }
}
