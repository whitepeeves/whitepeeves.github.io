// Un hueco de verdad en el suelo: donde hay una caja cavada, el terreno deja de dibujarse y se ve lo que hay dentro (world/tajo.js).
// Los materiales del terreno se apuntan aquí; el recorte se les pone la primera vez que alguien cava, para que hasta entonces no cueste nada.
import * as THREE from 'three/webgpu'
import { Fn, If, Loop, int, bool, positionWorld, uniformArray, dot, vec2 } from 'three/tsl'
import { uniform } from '../engine/Still.js'

const MAX = 40, tierra = [], seg = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4())), fin = uniformArray(Array.from({ length: MAX }, () => new THREE.Vector4())) // x, z, rumbo · largo, medio ancho
const cuenta = uniform(0, 'int'), foco = uniform(new THREE.Vector3(1e6, 1e6, 0)); let abierta = false
export const esTierra = (m) => { tierra.push(m); if(abierta) corta(m); return m }
const entero = Fn(() =>
{
    const p = positionWorld.xz, keep = bool(true).toVar()
    If(p.sub(foco.xy).length().lessThan(foco.z), () => { Loop({ start: int(0), end: cuenta, type: 'int', condition: '<' }, ({ i }) =>
    {
        const a = seg.element(i), b = fin.element(i), d = p.sub(a.xy), t = dot(d, a.zw), l = dot(d, vec2(a.w.negate(), a.z)).abs()
        If(t.greaterThan(-0.012).and(t.lessThan(b.x.add(0.012))).and(l.lessThan(b.y)), () => { keep.assign(bool(false)) })
    }) })
    return keep
})
const corta = (m) => { m.maskNode = entero(); m.needsUpdate = true }
// trozos: [{ x, z, tx, tz, largo, ancho }]
export function abre(trozos)
{
    if(!trozos.length && !abierta) return; if(!abierta) { abierta = true; tierra.forEach(corta) } const n = Math.min(MAX, trozos.length); let x = 0, z = 0; cuenta.value = n; if(!n) { foco.value.set(1e6, 1e6, 0); return }
    for(let i = 0; i < n; i++) { const t = trozos[i]; seg.array[i].set(t.x, t.z, t.tx, t.tz); fin.array[i].set(t.largo, t.ancho, 0, 0); x += t.x / n; z += t.z / n }
    foco.value.set(x, z, Math.max(...trozos.slice(0, n).map(t => Math.hypot(t.x - x, t.z - z) + t.largo + t.ancho)))
}
