// Dónde hay firme puesto alrededor del jugador (world/Caminos.js lo pinta): ahí no sale hierba (engine/Grass.js) y la nieve está quitada (snowcover.js).
import * as THREE from 'three/webgpu'
import { texture, step } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { punto } from './calzada.js'

// un mapa de 1024 px a 25 cm que se repinta al andar o al avanzar una obra
const LADO = 1024, PASO = 0.25, MEDIO = LADO * PASO / 2, bits = new Uint8Array(LADO * LADO * 2), mapa = new THREE.DataTexture(bits, LADO, LADO, THREE.RGFormat); mapa.magFilter = mapa.minFilter = THREE.LinearFilter; mapa.needsUpdate = true
const centro = uniform(new THREE.Vector2(1e6, 1e6)); let vacio = true
// x: hay firme (con el borde en rampa) · y: zanja abierta o tablones de un paso a nivel, ahí no puede quedar ni una lámina de nieve
export const pelado = (p) => { const q = p.sub(centro).div(MEDIO * 2).add(0.5); return texture(mapa, q).level(0).rg.mul(step(q.x.sub(0.5).abs().max(q.y.sub(0.5).abs()), 0.499)) }
export const lejosDelMapa = (x, z) => Math.max(Math.abs(centro.value.x - x), Math.abs(centro.value.y - z)) > 24
// trozos: [{ r, a, b }] en metros
// la textura se sube a mano: los materiales quietos no miran si ha cambiado
export function pela(renderer, x, z, trozos, corros = [], tablas = () => false, cajas = [])
{
    centro.value.set(Math.round(x), Math.round(z)); const nada = !trozos.length && !corros.length && !cajas.length; if(nada && vacio) return; vacio = nada; bits.fill(0); const P = {}, x0 = centro.value.x - MEDIO, z0 = centro.value.y - MEDIO
    const pon = (x, z, k, c = 0) => { const i = Math.floor((x - x0) / PASO), j = Math.floor((z - z0) / PASO), o = (j * LADO + i) * 2 + c; if(i >= 0 && j >= 0 && i < LADO && j < LADO && bits[o] < k) bits[o] = k }
    // el borde va en rampa, y donde el firme se acaba también: la nieve apartada cae en talud y no a pico
    const TALUD = 0.85, puesto = new Set(trozos.map(t => t.r.k * 1e5 + t.i))
    for(const { r, i, a, b, W } of trozos)
    {
        const s0 = puesto.has(r.k * 1e5 + i - 1) ? a : Math.max(0, a - TALUD), s1 = puesto.has(r.k * 1e5 + i + 1) ? b : Math.min(r.largo, b + TALUD), w = r.ancho + 0.2 + TALUD
        for(let s = s0; s <= s1; s += PASO * 0.5) { punto(r, s, P); const e = Math.max(a - s, s - b, 0), paso = !e && !W && tablas(P.x, P.z) ? r.ancho + 0.3 : W; for(let v = -w; v <= w; v += PASO * 0.5) { const x = P.x - P.tz * v, z = P.z + P.tx * v; pon(x, z, Math.min(255, (1 - Math.hypot(e, Math.max(0, Math.abs(v) - w + TALUD)) / TALUD) * 255)); if(paso && !e && Math.abs(v) < paso) pon(x, z, 255, 1) } }
    }
    for(const c of corros) { const w = c.R + TALUD, top = 255 * (c.k ?? 1); for(let j = -w; j <= w; j += PASO * 0.5) for(let i = -w; i <= w; i += PASO * 0.5) { const a = c.k ? Math.atan2(j, i) : 0; pon(c.x + i, c.z + j, Math.min(top, Math.max(0, w - Math.hypot(i, j) + (c.k ? Math.sin(a * 3 + c.x) * 0.5 + Math.sin(a * 7 + c.z) * 0.25 : 0)) / TALUD * 255)) } }
    // campos labrados: rectángulos girados, hasta donde lleve el arado
    for(const q of cajas) { const c = Math.cos(q.r), s = Math.sin(q.r); for(let v = -q.d / 2; v <= -q.d / 2 + q.d * q.hasta; v += PASO * 0.5) for(let u = -q.w / 2; u <= q.w / 2; u += PASO * 0.5) pon(q.x + u * c + v * s, q.z - u * s + v * c, 225) }
    mapa.needsUpdate = true; renderer.initTexture(mapa)
}
