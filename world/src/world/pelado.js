// Dónde hay firme puesto alrededor del jugador (world/Caminos.js lo pinta): ahí no sale hierba (engine/Grass.js) y la nieve está quitada (snowcover.js).
import * as THREE from 'three/webgpu'
import { texture, step } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { punto } from './calzada.js'

// un mapa de 1024 px a 25 cm que se repinta al andar o al avanzar una obra
const LADO = 1024, PASO = 0.25, MEDIO = LADO * PASO / 2, bits = new Uint8Array(LADO * LADO), mapa = new THREE.DataTexture(bits, LADO, LADO, THREE.RedFormat); mapa.magFilter = mapa.minFilter = THREE.LinearFilter; mapa.needsUpdate = true
const centro = uniform(new THREE.Vector2(1e6, 1e6)); let vacio = true
export const pelado = (p) => { const q = p.sub(centro).div(MEDIO * 2).add(0.5); return texture(mapa, q).level(0).r.mul(step(q.x.sub(0.5).abs().max(q.y.sub(0.5).abs()), 0.499)) }
export const lejosDelMapa = (x, z) => Math.max(Math.abs(centro.value.x - x), Math.abs(centro.value.y - z)) > 24
// trozos: [{ r, a, b }] en metros
// la textura se sube a mano: los materiales quietos no miran si ha cambiado
export function pela(renderer, x, z, trozos, corros = [])
{
    centro.value.set(Math.round(x), Math.round(z)); if(!trozos.length && vacio) return; vacio = !trozos.length; bits.fill(0); const P = {}, x0 = centro.value.x - MEDIO, z0 = centro.value.y - MEDIO
    const pon = (x, z, k) => { const i = Math.floor((x - x0) / PASO), j = Math.floor((z - z0) / PASO); if(i >= 0 && j >= 0 && i < LADO && j < LADO && bits[j * LADO + i] < k) bits[j * LADO + i] = k }
    // el borde va en degradado, para que la nieve apartada no salga a ondas
    for(const { r, a, b } of trozos) for(let s = a; s <= b; s += PASO * 0.5) { punto(r, s, P); const w = r.ancho + 0.55; for(let v = -w; v <= w; v += PASO * 0.5) pon(P.x - P.tz * v, P.z + P.tx * v, Math.min(255, (w - Math.abs(v)) / 0.6 * 255)) }
    for(const c of corros) { const w = c.R + 0.35; for(let j = -w; j <= w; j += PASO * 0.5) for(let i = -w; i <= w; i += PASO * 0.5) pon(c.x + i, c.z + j, Math.min(255, Math.max(0, w - Math.hypot(i, j)) / 0.6 * 255)) }
    mapa.needsUpdate = true; renderer.initTexture(mapa)
}
