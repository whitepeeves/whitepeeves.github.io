import { sample } from '../world/wild.js'

// Lo que tapan los montes no se dibuja. Alrededor de la cámara se mira, en 180 direcciones, cuánto sube el horizonte según la distancia;
// un cuadro de terreno, un lago o un bosque que queda entero por debajo de esa línea no se ve desde aquí.
const N = 180, D = []; for(let d = 70; d < 17000; d *= 1.13) D.push(d)
const K = D.length, TAU = Math.PI * 2
export class Horizonte
{
    constructor() { this.tan = new Float32Array(N * K).fill(-9); this.obra = new Float32Array(N * K); this.n = N; this.eye = { x: 1e9, y: 0, z: 0 }; this.nueva = null; this.version = 0; this.cosas = [] }
    // un objeto quieto: centro, radio y lo más alto que llega
    pon(mesh, top = null) { const s = mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere); this.cosas.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius, top: top ?? s.center.y + 2 }) }
    // rehace unas cuantas direcciones por fotograma; todas de golpe si se ha saltado lejos
    update(eye, todo = false)
    {
        const lejos = Math.hypot(eye.x - this.eye.x, eye.z - this.eye.z); if(lejos > 120) todo = true
        if(this.n >= N && (lejos > 9 || Math.abs(eye.y - this.eye.y) > 3 || todo)) { this.nueva = { x: eye.x, y: eye.y + 2.5, z: eye.z }; this.n = 0 } else if(todo && this.n < N) { this.nueva = { x: eye.x, y: eye.y + 2.5, z: eye.z }; this.n = 0 }
        if(this.n >= N) return false; const e = this.nueva, hasta = todo ? N : Math.min(N, this.n + 12)
        for(; this.n < hasta; this.n++) { const a = this.n / N * TAU, s = Math.sin(a), c = Math.cos(a); let m = -9; for(let k = 0; k < K; k++) { const d = D[k], t = (sample(e.x + s * d, e.z + c * d) - 1.5 - e.y) / d; if(t > m) m = t; this.obra[this.n * K + k] = m } }
        if(this.n < N) return false; [this.tan, this.obra] = [this.obra, this.tan]; this.eye = e; this.version++
        for(const q of this.cosas) q.mesh.visible = this.ve(q.x, q.z, q.r, q.top); return true
    }
    ve(x, z, r, top)
    {
        const e = this.eye, dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), cerca = d - r; if(cerca < 90) return true
        let k = K - 1; while(k >= 0 && D[k] > cerca * 0.97) k--; if(k < 0) return true; const alto = top + 3 - e.y, t = alto > 0 ? alto / cerca : alto / (d + r), a = Math.atan2(dx, dz), w = Math.asin(Math.min(1, r / d)) + TAU / N * 1.5
        for(let i = Math.floor((a - w) / TAU * N); i <= Math.ceil((a + w) / TAU * N); i++) if(this.tan[((i % N) + N) % N * K + k] < t) return true; return false
    }
}
