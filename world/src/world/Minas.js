import * as THREE from 'three/webgpu'
import { Fn, attribute, positionWorld, normalWorldGeometry, texture, vec2, vec3, float, color, mix, smoothstep, exp, abs, lights, materialColor, cameraViewMatrix, normalize, uv, time } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { loadModel } from './glb.js'
import { albedo, normalOf, roughOf, fromLibrary } from './materials.js'
import { signTexture } from './textures.js'
import { cull } from './Chunks.js'
import { day } from './daylight.js'
import { sample } from './wild.js'
import { MINAS, alMundo, aLaMina, sueloMina } from './bocaminas.js'
import { Excavacion, cargarHueco, sinTocar, BOCADO, TOPE } from './Excavar.js'

// Las minas: la entrada entibada, la galería y la sala por dentro, con faroles, vía y vagonetas. La roca de dentro la lleva Excavar.js, y
// solo la de la mina que se tiene cerca. Dentro alumbran los faroles y nada más: sus luces no cuestan en el resto del mundo.
const LAMPS = [[1.12, 1.62, -2.72], [-1.12, 1.62, -8.12], [1.12, 1.62, -13.42], [1.2, 1.85, -20.36], [5, 1.85, -20.16], [4.7, 1.8, -16.36], [-4.9, 1.5, -20.05]]
const POSTS = [...[-0.2, -2.9, -5.6, -8.3, -11, -13.6].flatMap(z => [[1.34, z, 0.15], [-1.34, z, 0.15]]), [1.2, -20.6, 0.17], [5, -20.4, 0.17], [4.7, -16.6, 0.17], [-4.9, -19.98, 0.09]]
const NEAR = 75, BODY = [0.45, 0.95, 1.5], RING = Array.from({ length: 12 }, (_, k) => [Math.cos(k * Math.PI / 6), Math.sin(k * Math.PI / 6)])

// copia de una pieza con las medidas en metros, ya colocada (los modelos viajan con las cotas comprimidas)
export function enMetros(mesh, root)
{
    root.updateMatrixWorld(true); const g = new THREE.BufferGeometry(), src = mesh.geometry
    for(const k of ['position', 'normal', 'uv', 'color']) { const a = src.attributes[k]; if(!a) continue; const size = k === 'color' ? 3 : a.itemSize, out = new Float32Array(a.count * size); for(let i = 0; i < a.count; i++) for(let c = 0; c < size; c++) out[i * size + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(out, size)) }
    if(!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 3).fill(1), 3))
    if(src.index) g.setIndex(new THREE.BufferAttribute(Uint32Array.from(src.index.array), 1)); g.applyMatrix4(mesh.matrixWorld); return g
}
const PLAIN = { loza: [0.22, 0], liso: [0.62, 0], vidrio: [0.08, 0] }
// materiales de las piezas, por el nombre con el que vienen de Blender
export class Panos
{
    constructor() { this.list = new Map() }
    get(source, variant = '', change = null)
    {
        const name = source.name.replace(/\.\d+$/, ''), key = name + variant; if(this.list.has(key)) return this.list.get(key)
        let m
        if(name.startsWith('sc_')) { m = new THREE.MeshStandardNodeMaterial({ map: source.map, roughness: /pot/.test(name) ? 0.4 : 0.72, metalness: /pot/.test(name) ? 0.7 : 0 }) }
        else if(name === 'llama') m = new THREE.MeshBasicNodeMaterial({ color: '#ffd08a' })
        else if(name === 'vidrio') m = new THREE.MeshStandardNodeMaterial({ color: '#ffe9c4', roughness: 0.1, transparent: true, opacity: 0.32, depthWrite: false, emissive: '#ffb45a', emissiveIntensity: 0.5 })
        else if(PLAIN[name]) m = new THREE.MeshStandardNodeMaterial({ roughness: PLAIN[name][0] })
        else m = fromLibrary(name)
        if(name === 'st_brass') { m.metalness = 0.8; m.roughness = 0.6 } if(/iron|oxido/.test(name)) m.metalness = 0.5
        if(/canvas|tela|cuero/.test(name)) m.side = THREE.DoubleSide
        m.vertexColors = name !== 'llama' && !name.startsWith('sc_'); m.name = name; change?.(m, name); this.list.set(key, m); return m
    }
    // una pieza entera como grupo
    piece(root, name, variant = '', change = null)
    {
        const g = new THREE.Group(); g.name = name
        for(const part of [root.getObjectByName(name), root.getObjectByName('esc_' + name)]) part?.traverse(o => { if(!o.isMesh) return; const m = this.get(o.material, variant, change), q = new THREE.Mesh(o.geometry.userData.metros ??= enMetros(o, root), m); q.castShadow = !/vidrio|llama/.test(m.name); q.receiveShadow = m.name !== 'llama'; if(m.name === 'vidrio') q.renderOrder = 4; g.add(q) })
        return g
    }
}

export class Minas
{
    constructor({ scene, colliders, player, vapour, noises, daylight, vida, panos })
    {
        Object.assign(this, { scene, colliders, player, vapour, daylight, vida, panos }); this.noise = noises.perlin; this.active = null; this.clock = 0; this.deep = 0; this.list = MINAS; player.minas = this
        this.lamps = Array.from({ length: 6 }, (_, i) => { const l = new THREE.PointLight('#ffb264', 0, 13, 1.6); l.position.set(0, -80, 0); return l }); this.torch = new THREE.PointLight('#ffc98a', 0, 9, 1.5); this.lit = lights([...this.lamps, this.torch])
        this.mouth = uniform(new THREE.Vector3()); this.way = uniform(new THREE.Vector2(0, 1))
    }

    // ── la roca: escaneada, proyectada por los tres ejes; donde hay veta, cuarzo lechoso con oro
    rock(tone, outside)
    {
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0 }), p = positionWorld, n = normalWorldGeometry, w = n.abs().pow(vec3(4)).toVar(), k = 0.36, sum = w.x.add(w.y).add(w.z), info = attribute('color', 'vec3')
        const tri = (map, s) => texture(map, p.zy.mul(s)).mul(w.x).add(texture(map, p.xz.mul(s)).mul(w.y)).add(texture(map, p.xy.mul(s)).mul(w.z)).div(sum)
        const A = albedo('mina'), N = normalOf('mina'), G = albedo('mina_suelo'), GN = normalOf('mina_suelo'), noise = this.noise, low = p.y.sub(this.mouth.y), ground = smoothstep(0.75, 0.95, n.y).mul(smoothstep(0.35, 0.12, low))
        const big = tri(noise, 0.11).r, fine = tri(noise, 0.9).r, grit = tri(noise, 3.7).r
        const seam = smoothstep(0.18, 0.62, info.x.add(fine.sub(0.5).mul(0.7))), gold = smoothstep(0.6, 0.68, grit.mul(0.6).add(fine.mul(0.4)).add(info.x.mul(0.07))).mul(seam), wet = smoothstep(0.56, 0.7, tri(noise, 0.23).r).mul(ground.oneMinus())
        m.colorNode = Fn(() =>
        {
            const stone = outside ? mix(tri(albedo('rock'), 0.115).rgb, tri(albedo('rock'), 0.36).rgb, 0.4).mul(2.1).mul(big.mul(0.7).add(0.68)).mul(color(tone)) : mix(tri(A, k).rgb, tri(A, k * 0.31).rgb, 0.35).mul(big.mul(0.7).add(0.72)), dirt = texture(G, p.xz.mul(0.55)).rgb.mul(0.85)
            const quartz = mix(vec3(0.62, 0.57, 0.5), vec3(0.88, 0.85, 0.8), fine).mul(tri(A, 0.8).g.mul(0.9).add(0.55))
            const body = mix(mix(mix(stone, quartz, seam), dirt, ground), vec3(1, 0.68, 0.2), gold).mul(wet.mul(0.38).oneMinus()); const v = body.mul(outside ? 1 : info.y)
            return outside ? v.mul(mix(float(1), smoothstep(-2, 0.7, p.xz.sub(this.mouth.xz).dot(this.way)).mul(0.88).add(0.12), info.z)).mul(info.y.mul(0.4).add(0.6)).mul(1.12) : v
        })()
        const a = texture(N, p.zy.mul(k)).xy.mul(2).sub(1), b = mix(texture(N, p.xz.mul(k)).xy, texture(GN, p.xz.mul(0.55)).xy, ground).mul(2).sub(1), c = texture(N, p.xy.mul(k)).xy.mul(2).sub(1)
        m.normalNode = normalize(n.add(vec3(0, a.y, a.x).mul(w.x).add(vec3(b.x, 0, b.y.negate()).mul(w.y)).add(vec3(c.x, c.y, 0).mul(w.z)).div(sum).mul(1.15))).transformDirection(cameraViewMatrix) // ya está en el mundo: las minas van giradas
        m.roughnessNode = mix(mix(float(0.95), float(0.42), wet), float(0.34), max2(gold, seam.mul(0.45))); m.metalnessNode = gold.mul(0.85)
        m.userData.snow = outside ? 'relief' : false; m.name = 'roca'; if(!outside) this.dark(m, info.y); return m
    }
    // lo de dentro no ve el cielo: faroles, el día que entra por la boca y un resto de luz rebotada
    dark(m, ao = null)
    {
        const deep = positionWorld.xz.sub(this.mouth.xz).dot(this.way).negate().max(0), sky = day.ambient.mul(exp(deep.mul(-0.3)).mul(0.75).add(exp(deep.mul(-0.09)).mul(0.05))).add(vec3(0.03, 0.022, 0.015))
        const base = m.colorNode ?? (m.vertexColors ? materialColor.rgb.mul(attribute('color', 'vec3')) : materialColor.rgb)
        m.emissiveNode = base.mul(sky).add(m.emissiveIntensity > 0 && m.emissive.getHex() ? vec3(m.emissive.r, m.emissive.g, m.emissive.b).mul(m.emissiveIntensity) : 0)
        m.lightsNode = this.lit; m.envNode = vec3(0); m.userData.snow = false; m.userData.live = true; void ao
    }

    async load()
    {
        const base = import.meta.env.BASE_URL, [{ scene: root }, hollow] = await Promise.all([loadModel('mina'), cargarHueco(base)]); this.root = root; this.hollow = hollow; const free = sinTocar(hollow); for(const m of MINAS) m.at = free
        const inner = (m, name) => { if(name !== 'llama') this.dark(m) }; this.inner = inner
        this.stone = this.rock('#ffffff', false); const find = (n) => { const o = root.getObjectByName(n); let q = null; o.traverse(c => { if(c.isMesh) q ??= c }); return enMetros(q, root) }
        const boca = find('boca'), heap = find('escombrera'), bin = find('mineral_tolva'), load = find('carga'); this.debris = find('cascotes')
        this.bulk = fromLibrary('escombro'); this.bulk.vertexColors = true; this.bulk.side = THREE.DoubleSide
        for(const m of MINAS)
        {
            const g = m.group = new THREE.Group(); g.position.set(m.x, m.y, m.z); g.rotation.y = m.rot; this.scene.add(g)
            const own = this.siteRock(m), add = (geo, mat, cast = true) => { const q = new THREE.Mesh(geo, mat); q.castShadow = cast; q.receiveShadow = true; g.add(q); return q }
            add(boca, own); add(bin, own); m.heap = add(heap, this.bulk); heap.computeBoundingBox(); m.heapAt = heap.boundingBox.getCenter(new THREE.Vector3()); this.galerias?.monton(m, (this.vida.minas[m.id]?.length ?? 0) / 4); g.add(this.panos.piece(root, 'fuera'))
            const cart = this.panos.piece(root, 'vagoneta'); cart.position.set(0, 0.155, 6.2); cart.add(new THREE.Mesh(load, own)); g.add(cart)
            const plate = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.36), new THREE.MeshStandardNodeMaterial({ map: signTexture(m.nombre.toUpperCase(), { width: 1024, height: 168, bg: '#4a3220', fg: '#f0d9a4', font: `${m.nombre.length > 17 ? 74 : 88}px Rye, Georgia, serif` }), roughness: 0.8 })); plate.position.set(0, 3.02, 0.757); plate.receiveShadow = true; g.add(plate)
            cull([{ x: m.x, z: m.z }], [g], 260); this.solids(m)
            m.lamps = LAMPS.map(([x, y, z]) => ({ ...alMundo(m, x, z), y: m.y + y })); this.daylight.spots.push(...[-1.28, 1.28].map(x => ({ ...alMundo(m, x, 0.95), y: m.y + 2.1 })))
        }
        this.chips(); this.ready = true
    }
    siteRock(m)
    {
        // la de fuera sabe dónde está su boca, para oscurecerse hacia dentro
        const keep = [this.mouth, this.way]; this.mouth = uniform(new THREE.Vector3(m.x, m.y, m.z)); this.way = uniform(new THREE.Vector2(m.s, m.c)); const r = this.rock(m.tono, true); [this.mouth, this.way] = keep; return r
    }
    solids(m)
    {
        const C = this.colliders, ring = (x, z, r, top) => C.circles.push({ ...alMundo(m, x, z), r, ...(top ? { top: m.y + top } : {}) }), box = (x, z, hw, hd, rot, top, extra = {}) => C.boxes.push({ ...alMundo(m, x, z), hw, hd, rot: m.rot + rot, ...(top ? { top: m.y + top } : {}), ...extra })
        for(const s of [-1, 1]) { ring(s * 1.66, 0.62, 0.2); ring(s * 2.02, 0.7, 0.16); box(s * 2.2, 1.45, 0.17, 0.95, 0, 1.75); box(s * 2.3, 3, 0.17, 0.75, 0, 0.8); ring(s * 0.38, 9.35, 0.13, 0.85) }
        for(const [x, z, r] of POSTS) ring(x, z, r)
        // cobertizo, tolva, troncos, vagoneta
        const at = (cx, cz, a, x, z) => [cx + x * Math.cos(a) + z * Math.sin(a), cz - x * Math.sin(a) + z * Math.cos(a)]
        for(const x of [-1.5, 1.5]) for(const z of [0.95, -0.95]) ring(...at(5.2, 3.4, -0.55, x, z), 0.1); box(...at(5.2, 3.4, -0.55, 0, -0.98), 1.6, 0.06, -0.55); box(...at(5.2, 3.4, -0.55, 0, -0.62), 1.25, 0.28, -0.55, 0.85); ring(...at(5.2, 3.4, -0.55, -1.05, 0.35), 0.3, 0.84); box(...at(5.2, 3.4, -0.55, 1.1, 0.45), 0.35, 0.25, -0.35, 0.52)
        box(-3.9, 7.4, 0.95, 0.8, 0.35); box(4.27, 7.3, 0.42, 1.35, 0, 0.7); box(0, 6.2, 0.42, 0.68, 0, 1.0)
        box(3.35, -18.55, 0.42, 0.66, 1.15, 1.0); box(7.65, -13.6, 0.33, 0.25, -0.8, 0.6); box(7.3, -18.25, 0.4, 1.05, 0.17, 0.35); box(0.1, -21.6, 0.3, 0.22, 0.5, 0.38)
        const c = alMundo(m, 0, 6.2), d = alMundo(m, 3.35, -18.55); m.carts = [c, d]
    }

    // ── entrar en una mina: se prepara su roca. Se suelta al alejarse
    choose(eye)
    {
        let best = null, near = NEAR; for(const m of MINAS) { const d = Math.hypot(m.x - eye.x, m.z - eye.z); if(d < near) { near = d; best = m } } if(best === this.active) return
        if(this.active) { this.active.at = sinTocar(this.hollow); this.active.dig.dispose(); this.active.dig = null; this.inside.removeFromParent() } this.active = best; if(!best) return this.galerias?.mira(null)
        const m = best; this.mouth.value.set(m.x, m.y, m.z); this.way.value.set(m.s, m.c)
        m.dig = new Excavacion({ base: this.hollow, mine: m, material: this.stone, digs: Excavacion.unpack(this.vida.minas[m.id] ?? ''), aparte: near > 32 }); m.dig.onLista = () => { if(this.active === m) { this.galerias?.monton(m, m.dig.digs.length); this.galerias?.mira(m) } }; m.at = (x, y, z) => m.dig.at(x, y, z)
        const g = this.inside ??= this.furnish(); g.position.set(m.x, m.y, m.z); g.rotation.y = m.rot; g.add(m.dig.group); this.scene.add(g); this.stand(); this.galerias?.monton(m, m.dig.digs.length); this.galerias?.mira(m)
    }
    reload() { const p = this.player.position, m = this.active; if(!m) return; this.choose({ x: 1e5, z: 1e5 }); this.choose(p) }
    furnish()
    {
        const g = new THREE.Group(); g.userData.live = true; g.add(this.panos.piece(this.root, 'dentro', '·', this.inner)); const add = (geo) => { const q = new THREE.Mesh(geo, this.stone); g.add(q); return q }; add(this.debris)
        const cart = this.panos.piece(this.root, 'vagoneta', '·', this.inner), load = new THREE.Mesh((() => { let q = null; this.root.getObjectByName('carga').traverse(c => { if(c.isMesh) q ??= c }); return enMetros(q, this.root) })(), this.stone); cart.add(load); cart.position.set(3.35, 0.155, -18.55); cart.rotation.y = 1.15; g.add(cart); g.traverse(o => { o.castShadow = false; if(o.isMesh) o.userData.live = true }); return g
    }
    // los faroles que ha puesto el jugador
    stand()
    {
        const m = this.active; if(!m || !this.lantern) return; this.placed?.removeFromParent(); this.placed = new THREE.Group(); this.placed.userData.live = true; this.inside.add(this.placed)
        m.own = (this.vida.faroles[m.id] ?? []).map(([x, z]) => { const q = this.lantern(this.inner); q.position.set(x, 0.365, z); this.placed.add(q); return { ...alMundo(m, x, z), y: m.y + 0.45 } })
    }
    plant()
    {
        const m = this.active, p = this.player.position; if(!this.enMina(p)) return 'Los faroles se ponen dentro de una mina'; const list = this.vida.faroles[m.id] ??= []; if(list.length >= 24) return 'Ya hay faroles de sobra aquí'
        const h = this.player.heading, [x, z] = aLaMina(m, p.x + Math.sin(h) * 0.6, p.z + Math.cos(h) * 0.6); if(m.at(x, 0.4, z) > -0.12) return 'Ahí no cabe'; if(!this.vida.take('farol')) return 'No te quedan faroles: se compran en las tiendas'
        list.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]); this.vida.dug = true; this.stand(); return null
    }

    // ── suelo, paredes y cámara
    // (el túnel del ferrocarril de la isla, si lo hay, pregunta por aquí: isla/Tunel.js)
    floorAt(x, z, y) { return sueloMina(x, z, y) ?? this.tunel?.floorAt(x, z, y) ?? null }
    // dentro de la galería (de la activa)
    within(p) { if(this.tunel?.within(p)) return true; return this.enMina(p) }
    enMina(p) { const m = this.active; if(!m || p.y > m.y + 4.2 || p.y < m.y - 1) return false; const [x, z] = aLaMina(m, p.x, p.z); return z < -0.1 && m.at(x, p.y - m.y + 1, z) < 0.05 }
    confine(p, from, radius)
    {
        if(this.tunel?.confine(p, from, radius)) return
        const m = this.active; if(!m || p.y > m.y + 4 || p.y < m.y - 1) return; let [x, z] = aLaMina(m, p.x, p.z); if(z > 0 || z < -36) return; const [fx, fz] = aLaMina(m, from.x, from.z), y = p.y - m.y; if(fz < 0 && m.at(fx, y + 0.95, fz) > 0.1) return // viene por fuera
        // se tantea alrededor del cuerpo: lo que toca roca empuja hacia el lado contrario (la distancia guardada no vale en lo excavado: se queda corta)
        const rub = (a, b) => { let px = 0, pz = 0, n = 0; for(let k = 0; k < 12; k++) { const c = RING[k][0], d = RING[k][1]; for(const h of BODY) if(m.at(a + c * radius, y + h, b + d * radius) > 0) { px -= c; pz -= d; n++; break } } return n ? [px, pz, n] : null }
        let hit = rub(x, z); if(!hit) return
        for(let k = 0; k < 7 && hit; k++) { const l = Math.hypot(hit[0], hit[1]); if(l < 1e-3 || hit[2] > 9) break; x += hit[0] / l * 0.045; z += hit[1] / l * 0.045; hit = rub(x, z) }
        if(hit && !(rub(fx, fz)?.[2] > hit[2])) { p.x = from.x; p.z = from.z; return } const q = alMundo(m, x, z); p.x = q.x; p.z = q.z
    }
    blocks(p, at) { if(this.tunel?.blocks(p, at)) return true; const m = this.active; if(!m || !this.enMina(at)) return false; const [x, z] = aLaMina(m, p.x, p.z); const y = p.y - m.y, timber = z > -13.9 && Math.abs(x) < 2.3 && m.at(x, 0.9, z) > -1.7; return z < 0.4 && (y < 0.12 || m.at(x, y, z) > -0.17 || timber && (y > 2.12 || Math.abs(x) > 1.16)) }

    // ── picar: el golpe va a la roca que más sobresale delante de uno
    aim(p, heading, reach = 1.5)
    {
        const m = this.active; if(!m || !this.enMina(p)) return null; const dx = Math.sin(heading - m.rot), dz = Math.cos(heading - m.rot), [x, z] = aLaMina(m, p.x, p.z), y = p.y - m.y; let best = null
        for(const h of [0.3, 0.55, 0.8, 1.05, 1.3, 1.55, 1.8, 2.05]) for(const s of [-0.42, -0.21, 0, 0.21, 0.42]) { const t = m.at(x, y + 1, z) > 0 ? null : m.dig.ray(x + dz * s, y + h, z - dx * s, dx, dz, reach); if(t === null) continue; const cost = t + Math.abs(h - 1.2) * 0.12 + Math.random() * 0.12; if(!best || cost < best.cost) best = { cost, t, h, x: x + dz * s + dx * t, y: y + h, z: z - dx * s + dz * t } }
        return best
    }
    dig(p, heading)
    {
        if(this.active && !this.active.dig.lista) return null; const m = this.active, a = this.aim(p, heading); if(!a) return null; const dx = Math.sin(heading - m.rot), dz = Math.cos(heading - m.rot), at = { x: a.x + dx * 0.1, y: Math.max(0.15, a.y), z: a.z + dz * 0.1 }, w = alMundo(m, a.x, a.z), over = sample(w.x, w.z) - m.y; let stop = null
        if(at.z > -2.9) stop = 'Aquí no: se vendría abajo la entrada'; else if(at.z < -35 || Math.abs(at.x) > 15.6) stop = 'La roca es demasiado dura para seguir por aquí'; else if(over < at.y + 1.5) stop = 'Por aquí saldrías al monte'; else if(m.dig.digs.length >= TOPE) stop = 'Esta mina ya no da más de sí'
        const vein = Math.max(m.dig.vein(at.x, at.y, at.z), m.dig.vein(a.x, a.y, a.z)); if(!stop) { m.dig.bite(at.x, at.y, at.z); this.vida.minas[m.id] = Excavacion.pack(m.dig.digs); this.vida.dug = true; this.galerias?.mira(m) }
        this.burst(w.x, m.y + a.y, w.z, heading, vein); return { stop, vein, mine: m, x: w.x, y: m.y + a.y, z: w.z }
    }

    // ── lascas que saltan
    chips()
    {
        const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position; for(let i = 0; i < p.count; i++) { const s = 0.75 + 0.35 * Math.sin(p.getX(i) * 7 + p.getY(i) * 5 + p.getZ(i) * 9); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s * 0.6, p.getZ(i) * s) } g.computeVertexNormals(); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.9).map((v, i) => i % 3 ? v : 0), 3))
        const rich = g.clone(); rich.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); this.bits = []
        this.flying = [g, rich].map(q => { const m = new THREE.InstancedMesh(q, this.stone, 40); m.frustumCulled = false; m.count = 0; m.visible = false; m.userData.live = true; this.scene.add(m); return m })
    }
    burst(x, y, z, heading, vein)
    {
        for(let i = 0; i < 11; i++) { const a = heading + Math.PI + (Math.random() - 0.5) * 2.2, v = 0.8 + Math.random() * 2; if(this.bits.length > 38) this.bits.shift(); this.bits.push({ x, y, z, vx: Math.sin(a) * v, vy: Math.random() * 2.2, vz: Math.cos(a) * v, s: 0.018 + Math.random() ** 2 * 0.06, t: 0, r: Math.random() * 9, rich: Math.random() < vein * 0.9, floor: this.active.y + 0.02 }) }
    }
    fly(dt)
    {
        const M = this.tmp ??= new THREE.Matrix4(), Q = this.tq ??= new THREE.Quaternion(), E = this.te ??= new THREE.Euler(), n = [0, 0]
        for(const b of this.bits) { b.t += dt; if(b.y > b.floor || b.vy > 0) { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.r += dt * 9; if(b.y < b.floor) { b.y = b.floor; b.vy = b.vy < -1 ? -b.vy * 0.25 : 0; b.vx *= 0.4; b.vz *= 0.4 } } const k = b.rich ? 1 : 0, s = b.s * Math.min(1, (5 - b.t) * 2); if(s > 0) this.flying[k].setMatrixAt(n[k]++, M.compose(V.set(b.x, b.y, b.z), Q.setFromEuler(E.set(b.r, b.r * 0.7, 0)), S.setScalar(s))) }
        this.bits = this.bits.filter(b => b.t < 5); this.flying.forEach((m, k) => { m.count = n[k]; m.visible = n[k] > 0; if(n[k]) m.instanceMatrix.needsUpdate = true })
    }

    update(dt, elapsed)
    {
        if(!this.ready) return; const p = this.player.position; if((this.clock -= dt) < 0) { this.clock = 0.4; this.choose(p) } const m = this.active
        m?.dig.work(this.within(p) || Math.hypot(m.x - p.x, m.z - p.z) < 25 ? 24 : 5); if(this.bits.length || this.flying.some(f => f.visible)) this.fly(dt)
        const inside = this.within(p), mina = this.enMina(p), z = m ? aLaMina(m, p.x, p.z)[1] : 0, want = mina ? THREE.MathUtils.smoothstep(-z, 1.5, 9) : this.tunel?.hondo(p) ?? 0, T = this.tunel?.lamps; this.deep += (want - this.deep) * Math.min(1, dt * 3); if(this.deep < 0.004) this.deep = 0; this.daylight.cave = this.deep; this.daylight.caveSpots = T ?? (m ? [...m.lamps, ...(m.own ?? []), ...(m.crew ?? [])] : [])
        if(!m && !T) return
        // las seis luces van a los faroles más cercanos, sin saltos: se apagan antes de mudarse
        const near = this.daylight.caveSpots.map(q => ({ q, d: (q.x - p.x) ** 2 + (q.z - p.z) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 6).map(o => o.q), taken = new Set(); for(const l of this.lamps) if(near.includes(l.spot)) taken.add(l.spot)
        this.lamps.forEach((l, i) => { if(!near.includes(l.spot)) { l.fade = Math.max(0, (l.fade ?? 0) - dt * 4); if(l.fade === 0) { const q = near.find(s => !taken.has(s)); l.spot = q; if(q) { taken.add(q); l.position.set(q.x, q.y, q.z) } } } else l.fade = Math.min(1, (l.fade ?? 0) + dt * 3); l.intensity = l.spot ? l.fade * 7.5 * (1 + Math.sin(elapsed * 9 + i * 2.1) * 0.035 + Math.sin(elapsed * 23 + i) * 0.03) : 0; l.updateMatrixWorld() })
        const h = this.player.heading; this.torch.position.set(p.x + Math.sin(h) * 0.3, p.y + 1.75, p.z + Math.cos(h) * 0.3); this.torch.intensity = inside ? (this.vida.bolsa.farol ? 3.4 : 1.1) : 0; this.torch.updateMatrixWorld()
    }
}
const V = new THREE.Vector3(), S = new THREE.Vector3(), max2 = (a, b) => a.max(b)
void vec2; void abs; void roughOf; void uv; void time; void BOCADO
