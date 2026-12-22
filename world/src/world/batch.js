import * as THREE from 'three/webgpu'
import { cull } from './Chunks.js'

// Funde las mallas pequeñas y quietas de un grupo en una por material (y por zona): muchas menos llamadas de dibujo.
// No toca instancias, personajes ni lo que ya gestiona cull() por su cuenta.
export function batch(root, { cell = 0, distance = 170 } = {})
{
    root.updateMatrixWorld(true)
    const inverse = root.matrixWorld.clone().invert(), groups = new Map(), gone = []
    const visit = (o) =>
    {
        if(o !== root && (o.userData.managed || o.userData.live)) return
        for(const c of [...o.children]) visit(c)
        if(!o.isMesh || o === root || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible || o.children.length) return
        const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)
        if(!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
        at.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld)
        const zone = cell ? Math.floor(at.x / cell) + ',' + Math.floor(at.z / cell) : ''
        const key = [o.material.uuid, o.castShadow, o.receiveShadow, !!o.geometry.attributes.color, o.renderOrder, zone].join('|')
        if(!groups.has(key)) groups.set(key, []); groups.get(key).push({ o, at }); gone.push(o)
    }
    visit(root)
    const v = new THREE.Vector3(), m = new THREE.Matrix4(), nm = new THREE.Matrix3()
    for(const list of groups.values())
    {
        if(list.length < 2) { const i = gone.indexOf(list[0].o); gone.splice(i, 1); if(cell) cull([list[0].at], [list[0].o], distance); continue }
        let vertices = 0, indices = 0
        for(const { o } of list) { vertices += o.geometry.attributes.position.count; indices += o.geometry.index?.count ?? o.geometry.attributes.position.count }
        const color = !!list[0].o.geometry.attributes.color, p = new Float32Array(vertices * 3), n = new Float32Array(vertices * 3), u = new Float32Array(vertices * 2), c = color ? new Float32Array(vertices * 3) : null, ix = new Uint32Array(indices)
        let a = 0, b = 0
        for(const { o } of list)
        {
            const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color
            m.multiplyMatrices(inverse, o.matrixWorld); nm.getNormalMatrix(m); const flip = m.determinant() < 0
            for(let i = 0; i < P.count; i++)
            {
                v.fromBufferAttribute(P, i).applyMatrix4(m); p[(a + i) * 3] = v.x; p[(a + i) * 3 + 1] = v.y; p[(a + i) * 3 + 2] = v.z
                if(N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); n[(a + i) * 3] = v.x; n[(a + i) * 3 + 1] = v.y; n[(a + i) * 3 + 2] = v.z }
                if(U) { u[(a + i) * 2] = U.getX(i); u[(a + i) * 2 + 1] = U.getY(i) }
                if(c) { c[(a + i) * 3] = K.getX(i); c[(a + i) * 3 + 1] = K.getY(i); c[(a + i) * 3 + 2] = K.getZ(i) }
            }
            const count = g.index?.count ?? P.count
            for(let i = 0; i < count; i++) { const k = flip ? i - i % 3 + (2 - i % 3) : i; ix[b + i] = a + (g.index ? g.index.getX(k) : k) }
            a += P.count; b += count
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if(c) g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1))
        g.computeBoundingSphere()
        const first = list[0].o, mesh = new THREE.Mesh(g, first.material)
        mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder
        root.add(mesh)
        if(cell) cull(list.map(e => e.at), [mesh], distance)
    }
    for(const o of gone) o.removeFromParent()
}
