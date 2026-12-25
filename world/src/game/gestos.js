import * as THREE from 'three/webgpu'
import REPOSO from './reposo.json'
import { loadClips } from '../world/gente/cuerpo.js'

// Los gestos de trabajo del jugador salen de las mismas capturas de movimiento que los de los vecinos (public/gente/anim.glz). Aquí se pasan
// a su esqueleto: cada fotograma trae el giro de 22 huesos, y se escribe como una animación normal.
const BONES = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...['L', 'R'].flatMap(s => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'].map(b => `${s}_${b}`))]
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 0, 10, 11, 12, 3, 14, 15, 16, 0, 18, 19, 20], STRIDE = 22 * 4 + 3
export const GESTOS = ['cortar', 'cavar', 'cavar2', 'plantar', 'pescar', 'cafe', 'coger', 'clavar', 'clavar2', 'serrar', 'rastrillar', 'empujar', 'apisonar']

export async function gestos(character)
{
    const { clips, all, fps } = await loadClips(), model = character.model, bone = BONES.map(b => model.getObjectByName('Bip01_' + b)), root = model.getObjectByName('Bip01')
    let high = 1
    // cómo está cada hueso en la postura de descanso, aquí y en la gente: la diferencia pasa los giros de un esqueleto al otro
    character.group.updateWorldMatrix(true, true); let skin = null; model.traverse(o => { if(o.isSkinnedMesh) skin ??= o }); const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), out = character.group.matrixWorld.clone().invert()
    const spots = []; const rest = bone.map((b, i) => { const k = skin.skeleton.bones.indexOf(b), Q = new THREE.Quaternion(); M.copy(skin.skeleton.boneInverses[k]).invert().premultiply(skin.bindMatrix.clone().invert()).premultiply(skin.matrixWorld).premultiply(out).decompose(P, Q, S); spots.push(P.clone()); if(i === 0) high = P.y; return Q })
    // en su descanso puede mirar hacia otro lado: se gira hasta que el muslo izquierdo quede a la izquierda
    const side = spots[10].clone().sub(spots[18]), turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(side.z, side.x)); rest.forEach((q, i) => { q.premultiply(turn).premultiply(new THREE.Quaternion(...REPOSO[i]).invert()) })
    const home = root.parent.matrixWorld.clone().premultiply(out), toRoot = home.clone().invert(), rootQ = root.quaternion.clone(), under = home.decompose(P, new THREE.Quaternion(), S) && new THREE.Quaternion().setFromRotationMatrix(M.extractRotation(home)).multiply(rootQ).invert()
    // de quién cuelga cada hueso aquí (los muslos, del espinazo; las clavículas, del cuello): los giros locales van respecto a él
    const hangs = bone.map(b => bone.indexOf(b.parent)), order = bone.map((_, i) => i)
    for(const name of GESTOS)
    {
        const c = clips[name]; if(!c) continue; const n = c.frames, times = Float32Array.from({ length: n }, (_, i) => i / fps), W = Array.from({ length: 22 }, () => new Float32Array(n * 4)), move = new Float32Array(n * 3), q = new THREE.Quaternion(), t = new THREE.Quaternion(), v = new THREE.Vector3(), G = W.map(() => new THREE.Quaternion()), H = W.map(() => new THREE.Quaternion())
        for(let f = 0; f < n; f++)
        {
            const at = c.at + f * STRIDE; for(let b = 0; b < 22; b++)
            {
                // del giro local al del mundo, a los huesos de aquí y otra vez a local
                q.set(all[at + b * 4], all[at + b * 4 + 1], all[at + b * 4 + 2], all[at + b * 4 + 3]).normalize(); if(b) q.premultiply(G[PARENT[b]]); G[b].copy(q); H[b].copy(q).multiply(rest[b])
            }
            for(const b of order)
            {
                q.copy(H[b]).premultiply(hangs[b] >= 0 ? t.copy(H[hangs[b]]).invert() : under); if(f && q.x * W[b][f * 4 - 4] + q.y * W[b][f * 4 - 3] + q.z * W[b][f * 4 - 2] + q.w * W[b][f * 4 - 1] < 0) q.set(-q.x, -q.y, -q.z, -q.w); q.toArray(W[b], f * 4)
            }
            // la cadera se mueve en alturas de cadera; va en el hueso raíz
            v.set(all[at + 88], all[at + 89], all[at + 90]).multiplyScalar(4 / 32767 * high).applyMatrix4(toRoot).toArray(move, f * 3)
        }
        const tracks = W.map((w, b) => new THREE.QuaternionKeyframeTrack(bone[b].name + '.quaternion', times, w)); tracks.push(new THREE.VectorKeyframeTrack('Bip01.position', times, move), new THREE.QuaternionKeyframeTrack('Bip01.quaternion', [0], rootQ.toArray()))
        const clip = new THREE.AnimationClip(name, n / fps, tracks), action = character.mixer.clipAction(clip); action.play(); action.setEffectiveWeight(0); action.timeScale = 0; character.clips[name] = { action, duration: (n - 1) / fps, speed: 0 }
    }
}
