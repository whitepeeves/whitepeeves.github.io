import * as THREE from 'three/webgpu'

// Lo que el jugador lleva en las manos mientras trabaja: herramientas agarradas con las dos, o un alimento en una. Se coloca con las manos
// ya puestas por la animación, y los dedos se cierran alrededor.
const A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), K = new THREE.Vector3(), F = new THREE.Vector3()
export class Manos
{
    constructor({ scene, character })
    {
        this.scene = scene; this.character = character; this.tool = null; this.axis = new THREE.Vector3(0, 1, 0); this.fist = 0; const get = n => character.model.getObjectByName('Bip01_' + n)
        this.side = ['L', 'R'].map(s => ({ hand: get(s + '_Hand'), arm: get(s + '_Forearm'), knuckle: get(s + '_Finger2'), little: get(s + '_Finger4') ?? get(s + '_Finger3'), index: get(s + '_Finger1'), fingers: ['1', '2', '3', '4'].flatMap(f => ['', '1', '2'].map(k => get(`${s}_Finger${f}${k}`))).filter(Boolean) }))
    }
    // hueco del puño, en el mundo
    grip(i, out) { const s = this.side[i]; s.hand.getWorldPosition(A); s.knuckle.getWorldPosition(B); s.index.getWorldPosition(X); s.little.getWorldPosition(Y); Y.subVectors(X, Y).normalize(); Z.subVectors(B, A).normalize(); X.crossVectors(Z, Y).normalize().multiplyScalar(i ? -1 : 1); out.lerpVectors(A, B, 0.86).addScaledVector(X, -0.035); return out }
    hold(mesh, how) { if(this.tool === mesh) return; this.drop(); this.tool = mesh; this.how = how; this.fresh = true; if(mesh) { mesh.visible = false; this.scene.add(mesh) } }
    drop() { if(this.tool) this.tool.removeFromParent(); this.tool = null }

    height() { return (this.side[0].hand.getWorldPosition(A).y + this.side[1].hand.getWorldPosition(B).y) / 2 - this.character.group.position.y }

    update(dt)
    {
        // el rifle: cada muñeca se gira hasta que la palma abraza la madera
        if(this.how === 'rifle' && this.tool && this.rifle?.palma) for(const i of [0, 1])
        {
            const s = this.side[i], g = this.rifle.palma[i], basis = (a, b) => { X.copy(a).normalize(); Y.copy(b).addScaledVector(X, -b.dot(X)).normalize(); Z.crossVectors(X, Y); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(X, Y, Z)) }
            s.hand.getWorldPosition(A); s.knuckle.getWorldPosition(B); K.subVectors(B, A); s.index.getWorldPosition(A); s.little.getWorldPosition(B); F.subVectors(A, B); const now = basis(K, F), goal = basis(g.along, g.across), turn = goal.multiply(now.invert()), w = s.hand.getWorldQuaternion(new THREE.Quaternion()), up = s.hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
            s.hand.quaternion.copy(up.multiply(turn).multiply(w)); s.hand.updateMatrixWorld(true)
        }
        const want = this.tool ? 1 : 0; this.fist += (want - this.fist) * Math.min(1, dt * 9)
        if(this.fist > 0.02) for(const i of this.how === 'mano' || this.how === 'puño' ? [1] : [0, 1]) this.side[i].fingers.forEach((f, k) => { const u = f.userData; if(u.curl && u.curl.equals(f.quaternion)) f.quaternion.copy(u.flat); (u.flat ??= new THREE.Quaternion()).copy(f.quaternion); f.quaternion.multiply(Q.setFromAxisAngle(K.set(0, 0, 1), -(k % 3 ? 1.15 : 0.95) * this.fist)); (u.curl ??= new THREE.Quaternion()).copy(f.quaternion); f.updateMatrixWorld(true) })
        const t = this.tool; if(!t) return; const L = this.grip(0, new THREE.Vector3()), R = this.grip(1, new THREE.Vector3()), g = this.character.group; F.set(0, 0, 1).applyQuaternion(g.quaternion); t.visible = true
        if(this.how === 'rifle') return this.rifle.coloca()
        if(this.how === 'mano') { t.position.copy(R); t.quaternion.copy(g.quaternion); return }
        // el pisón, siempre a plomo: sube con las manos y cae hasta el suelo
        if(this.how === 'pisón') { t.position.addVectors(L, R).multiplyScalar(0.5); t.position.y = Math.max(t.position.y + 0.12, g.position.y + 1.13); X.subVectors(L, R).setY(0); if(X.lengthSq() < 0.004) X.set(1, 0, 0).applyQuaternion(g.quaternion); X.normalize(); Y.set(0, 1, 0); Z.crossVectors(X, Y); t.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); return }
        // el martillo o la sierra, en el puño derecho: el mango sale por el lado del pulgar
        if(this.how === 'puño') { const s = this.side[1]; s.index.getWorldPosition(Y); s.little.getWorldPosition(A); Y.sub(A).normalize(); s.knuckle.getWorldPosition(Z); s.hand.getWorldPosition(A); Z.sub(A).normalize(); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y); t.position.copy(R); t.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); return }
        // el mango pasa por las dos manos; `cabeza`: la mano que queda del lado del hierro
        const head = this.how === 'caña' ? null : this.lead ?? 1, near = head === 1 ? R : L, end = head === 1 ? L : R
        if(this.how === 'caña') { Y.set(0, 0.42, 0).addScaledVector(F, 1).normalize(); t.position.copy(R) } else { Y.subVectors(end, near); if(Y.length() < 0.07) Y.copy(this.axis); Y.normalize(); t.position.copy(end) }
        if(this.fresh) { this.axis.copy(Y); this.fresh = false } else this.axis.lerp(Y, Math.min(1, dt * 26)).normalize(); Y.copy(this.axis)
        // el filo mira hacia delante y hacia abajo
        Z.copy(F).multiplyScalar(0.8).setY(-0.6).addScaledVector(Y, -Y.dot(Z)); if(this.how === 'caña') Z.set(0, 1, 0).addScaledVector(Y, -Y.y); Z.normalize(); X.crossVectors(Y, Z).normalize(); t.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z))
    }
}
