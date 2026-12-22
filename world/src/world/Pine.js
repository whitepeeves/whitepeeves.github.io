import * as THREE from 'three/webgpu'
import { mulberry32 } from './shapes.js'

// Pino: tronco afilado y pisos de ramas caídas con el borde dentado.
export function pineGeometry()
{
    const rand = mulberry32(61)
    const R = (a, b) => a + rand() * (b - a)
    const position = [], colors = [], index = []
    const deep = new THREE.Color('#14301a'), tip = new THREE.Color('#4d7a34'), c = new THREE.Color()
    const vertex = (x, y, z, col) => { position.push(x, y, z); colors.push(col.r, col.g, col.b); return position.length / 3 - 1 }
    const LEVELS = 17
    for(let level = 0; level < LEVELS; level++)
    {
        const t = level / (LEVELS - 1)
        const y = 2.0 + t * 7.0, length = (1 - t) * 2.5 + 0.35, n = Math.round(11 - t * 5)
        for(let k = 0; k < n; k++)
        {
            const a = k / n * Math.PI * 2 + level * 0.7 + R(-0.18, 0.18), L = length * R(0.75, 1.15)
            const dx = Math.cos(a), dz = Math.sin(a), sx = -dz, sz = dx
            const lift = R(-0.05, 0.3), droop = R(0.45, 0.75)
            let previous = null
            const SEG = 4
            for(let s = 0; s <= SEG; s++)
            {
                const u = s / SEG, d = L * u
                const py = y + lift * u - droop * u * u * (1 - t * 0.6)
                const w = (s === SEG ? 0.02 : L * 0.27 * (1 - u * 0.65)) * (s % 2 ? 1.25 : 0.75)
                c.copy(deep).lerp(tip, Math.min(1, u * 0.85 + t * 0.25 + R(-0.08, 0.08)))
                const mid = vertex(dx * d, py + 0.07, dz * d, c)
                c.multiplyScalar(0.85)
                const left = vertex(dx * d + sx * w, py - 0.09, dz * d + sz * w, c)
                const right = vertex(dx * d - sx * w, py - 0.09, dz * d - sz * w, c)
                if(previous) index.push(previous[0], previous[1], left, previous[0], left, mid, previous[0], mid, right, previous[0], right, previous[2])
                previous = [mid, left, right]
            }
        }
    }
    const canopy = new THREE.BufferGeometry()
    canopy.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    canopy.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    canopy.setIndex(index)
    canopy.computeVertexNormals()

    const trunk = new THREE.CylinderGeometry(0.04, 0.3, 8.8, 10, 4)
    trunk.translate(0, 4.4, 0)
    const uvs = trunk.attributes.uv
    for(let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 2, uvs.getY(i) * 5)
    return { trunk, canopy }
}
