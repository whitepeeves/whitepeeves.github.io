import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { attribute, positionLocal, vec3, color, mix, smoothstep, normalView, positionViewDirection, float } from 'three/tsl'
import { uniform } from '../engine/Still.js'

// Carámbanos: gotas de hielo irregulares, gruesas donde nacen y con anillos de cada deshielo. Salen a rachas (unos juntos y largos, otros
// apenas un botón) y crecen con la nieve: `growth` va de 0 (nada) a 1.
export const growth = uniform(0)
let ice = null
function material(fixed)
{
    const m = new THREE.MeshStandardNodeMaterial({ color: '#dfeefa', roughness: 0.07, metalness: 0, transparent: true, depthWrite: false })
    const rim = float(1).sub(normalView.dot(positionViewDirection).abs()).pow(1.6), k = fixed ? float(1) : growth
    // `raiz`: altura de la que cuelga cada uno; el hielo es claro en el centro y lechoso en el borde
    m.positionNode = vec3(positionLocal.x, attribute('raiz', 'float').add(positionLocal.y.sub(attribute('raiz', 'float')).mul(k)), positionLocal.z)
    m.opacityNode = mix(float(0.34), float(0.92), rim); m.emissiveNode = mix(color('#6d93b8'), color('#cfe6fa'), rim).mul(0.16)
    m.userData.snow = false; return m
}
// line: puntos { x, y, z, max } por donde corre el alero; devuelve una sola malla
export function icicles(spots, rand, fixed = false)
{
    const parts = []
    for(const p of spots)
    {
        const L = p.len, R = Math.min(0.03, 0.007 + L * 0.055) * (0.8 + rand() * 0.4), rings = 9, sides = 7, g = new THREE.CylinderGeometry(1, 1, 1, sides, rings, true), a = g.attributes.position, root = new Float32Array(a.count).fill(p.y), wob = rand() * 9, lean = (rand() - 0.5) * 0.05, turn = rand() * 6.28
        for(let i = 0; i < a.count; i++)
        {
            const t = 0.5 - a.getY(i), q = Math.atan2(a.getZ(i), a.getX(i)) + turn, ring = 1 + 0.12 * Math.sin(t * L * 95 + wob) + 0.07 * Math.sin(t * 9 + q * 2), r = R * Math.pow(1 - t, 0.72) * ring * (t < 0.08 ? 1.5 - t * 6 : 1)
            a.setXYZ(i, p.x + Math.cos(q) * r + lean * t * L, p.y - t * L, p.z + Math.sin(q) * r + lean * 0.6 * t * L)
        }
        g.computeVertexNormals(); g.setAttribute('raiz', new THREE.BufferAttribute(root, 1)); g.deleteAttribute('uv'); parts.push(g)
    }
    if(!parts.length) return null
    const mesh = new THREE.Mesh(mergeGeometries(parts), fixed ? material(true) : ice ??= material(false)); mesh.renderOrder = 4; mesh.castShadow = false; mesh.receiveShadow = true; return mesh
}
// reparte los nacimientos por un tramo recto, a rachas
export function along(ax, bx, y, z, rand, longest = 0.4)
{
    const out = []; for(let x = ax + rand() * 0.06, k = rand() * 40; x < bx; x += 0.03 + rand() * 0.085) { const w = Math.max(0, 0.5 + 0.5 * Math.sin(x * 2.3 + k) * Math.sin(x * 0.9 + k * 1.7)); if(rand() < 0.22 + w * 0.7) out.push({ x, y: y + (rand() - 0.5) * 0.008, z: z + (rand() - 0.5) * 0.02, len: 0.025 + Math.pow(rand(), 2.2) * longest * (0.25 + w) }) }
    return out
}
