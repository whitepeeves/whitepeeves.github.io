// Página de prueba de la estación: se anda por ella en primera persona. No forma parte del juego.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Estacion } from './Estacion.js'
import { Via } from './Via.js'

const q = new URLSearchParams(location.search), base = window.BASE ?? '../public/', $ = id => document.getElementById(id)
// colisiones: las mismas reglas que src/game/Colliders.js
class Colliders
{
    circles = []; boxes = []
    resolve(p, radius)
    {
        for(const c of this.circles) { const dx = p.x - c.x, dz = p.z - c.z, m = c.r + radius, d = Math.hypot(dx, dz) || 1e-4; if(d < m) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m } }
        for(const b of this.boxes)
        {
            if(b.off) continue
            const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = p.x - b.x, dz = p.z - b.z; let lx = dx * c - dz * s, lz = dx * s + dz * c
            const cx = Math.max(-b.hw, Math.min(b.hw, lx)), cz = Math.max(-b.hd, Math.min(b.hd, lz)), nx = lx - cx, nz = lz - cz, d2 = nx * nx + nz * nz
            if(d2 >= radius * radius) continue
            if(d2 > 1e-8) { const d = Math.sqrt(d2); lx = cx + nx / d * radius; lz = cz + nz / d * radius }
            else if(b.hw - Math.abs(lx) < b.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (b.hw + radius); else lz = Math.sign(lz || 1) * (b.hd + radius)
            p.x = b.x + lx * c + lz * s; p.z = b.z - lx * s + lz * c
        }
    }
}
const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL: q.has('webgl') })
renderer.setPixelRatio(q.has('foto') ? 1 : Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.25 : 1.75)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
document.body.prepend(renderer.domElement); await renderer.init()
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 400); scene.fog = new THREE.Fog('#c9d3d8', 60, 220)
const sun = new THREE.DirectionalLight('#ffe0b4', 3.6), hemi = new THREE.HemisphereLight('#a9bff0', '#6a6438', 0.45); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 1, far: 130 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target, hemi)

// Todo puede venir en un solo archivo (paquete.glb: índice en el JSON, bytes en el bloque binario) o suelto en public/
let pack = null; const bytes = async path => { if(!pack) return (await fetch(base + path)).arrayBuffer(); const [a, n] = pack.index[path]; return pack.data.slice(pack.start + a, pack.start + a + n) }
const link = async path => pack ? URL.createObjectURL(new Blob([await bytes(path)], { type: 'image/webp' })) : base + path
if(window.PAQUETE)
{
    self.createImageBitmap = undefined
    const r = await fetch(window.PAQUETE), size = window.PAQUETE_BYTES, reader = r.body.getReader(), data = new Uint8Array(size); let at = 0
    for(;;) { const { done: end, value } = await reader.read(); if(end) break; data.set(value, at); at += value.length; document.querySelector('#barra i').style.width = Math.round(at / size * 80) + '%'; $('aviso').textContent = `Descargando ${(at / 1e6).toFixed(0)} de ${(size / 1e6).toFixed(0)} MB…` }
    const view = new DataView(data.buffer), n = view.getUint32(12, true); pack = { data: data.buffer, start: 28 + n, index: JSON.parse(new TextDecoder().decode(new Uint8Array(data.buffer, 20, n))).extras.index }; $('aviso').textContent = 'Abriendo la estación…'
}
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader(), cache = new Map(); let total = 0, done = 0
const step = p => { total++; return p.finally(() => { done++; document.querySelector('#barra i').style.width = (pack ? 80 + done / total * 20 : done / total * 100) + '%' }) }
async function loadModel(name) { let d = await bytes(`models/${name}.glz`); if(new Uint8Array(d, 0, 1)[0] === 0x1f) d = await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return gltf.parseAsync(d, '') }
const pending = [], clones = new Map()
function loadTexture(name, shared)
{
    if(!shared) return link(`tex/${name}.webp`).then(u => textures.loadAsync(u))
    if(!cache.has(name)) { let ok; pending.push(step(new Promise(r => { ok = r }))); const t = new THREE.Texture(), im = new Image(); im.onload = () => { t.image = im; t.needsUpdate = true; for(const c of clones.get(name) ?? []) { c.image = im; c.needsUpdate = true } ok() }; im.onerror = ok; link(`tex/m/${name}.webp`).then(u => { im.src = u }); cache.set(name, t) }
    return cache.get(name)
}
const loadJson = name => bytes(`models/${name}.json`).then(b => JSON.parse(new TextDecoder().decode(b)))
const colliders = new Colliders(), estacion = new Estacion({ scene, colliders, x: 0, z: 0, loadModel, loadTexture, loadJson })

// suelo, vías y tren parado
const map = (n, r) => { const t = loadTexture(n, true).clone(); clones.set(n, [...(clones.get(n) ?? []), t]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); return t }
const lib = (n, r) => { const m = new THREE.MeshStandardMaterial({ map: map(n + '_a', r), normalMap: map(n + '_n', r), roughnessMap: map(n + '_r', r) }); m.map.colorSpace = THREE.SRGBColorSpace; return m }
const flat = (w, d, x, y, z, m) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); g.rotation.x = -Math.PI / 2; g.position.set(x, y, z); g.receiveShadow = true; scene.add(g); return g }
flat(500, 500, 0, -0.02, 0, lib('ground_grass', 160)); const plaza = lib('setts', 1); for(const k of ['map', 'normalMap', 'roughnessMap']) plaza[k].repeat.set(24, 5); flat(48, 10, 0, 0.004, -13.2, plaza)
const quality = matchMedia('(pointer:coarse)').matches ? 0.35 : 1; let via
const RAIL = 0.30, K = 1.668 / 1.2, Z1 = 9.4       // la Mikado y el ténder vienen a escala de vía de 1,2 m: aquí, a tamaño real
async function railway()
{
    const pieces = await loadModel('via'); via = new Via({ scene, luz: estacion.luz, pieces: pieces.scene, detail: quality })
    via.lay(s => ({ x: s - 108, z: Z1, tx: 1, tz: 0 }), 216, { skip: null }); await estacion.yard(via)
    const put = (g, x, y, k = 1) => { g.position.set(x, y, Z1); g.scale.setScalar(k); scene.add(g); return g }
    for(const [n, x] of [['locomotive', 23.5], ['tender', 12]])
    {
        const { scene: g } = await loadModel(n); put(g, x, RAIL - 0.2 * K, K)
        g.traverse(o => { if(!o.isMesh) return; const p = /glow|dirt/.test(o.material.name); o.castShadow = !p; o.receiveShadow = true; if(o.material.name === 'dirt') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) })
    }
    const [coach, light] = await Promise.all([loadModel('coche'), estacion.luz.bake('estacion_coche')]); estacion.luz.dress(coach.scene, light, false)
    for(const x of [-1, -18.35, -35.7]) put(x === -1 ? coach.scene : coach.scene.clone(true), x, RAIL)
    colliders.boxes.push({ x: 23.5, z: Z1, hw: 7.3, hd: 1.55, rot: 0 }, { x: 12, z: Z1, hw: 4.3, hd: 1.55, rot: 0 }, { x: -18.35, z: Z1, hw: 25.7, hd: 1.5, rot: 0 })
}

const player = { position: new THREE.Vector3(0, 0, -14) }
// de noche, unas pocas luces reales de andén para el tren y lo que se mueve (en el juego lo hacen las farolas de daylight.js)
const platform = [-22, -8, 6, 20].map(x => { const l = new THREE.PointLight('#ffb765', 0, 13, 1.6); l.position.set(x, 4.3, 5.6); scene.add(l); return l })
// hora
let night = 0, wanted = 0; const dayFog = new THREE.Color('#c9d3d8'), nightFog = new THREE.Color('#0c1424'), warm = new THREE.Color('#ffe0b4'), moon = new THREE.Color('#9fb9ff')
const sunDir = new THREE.Vector3(), focus = new THREE.Vector3()
function aim() { focus.set(Math.round(player.position.x / 4) * 4, 0, Math.round(player.position.z / 4) * 4); sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sunDir, 62) }
function light()
{
    sun.color.copy(warm).lerp(moon, night); sun.intensity = 3.7 - night * 3.1; const d = night > 0.5 ? [0.45, 0.72, -0.42] : [-0.5, 0.62, 0.6]; sunDir.set(...d).normalize(); aim(); for(const l of platform) l.intensity = night * 14
    scene.environmentIntensity = 0.95 - night * 0.88; scene.backgroundIntensity = 0.9 - night * 0.87; hemi.intensity = 0.7 - night * 0.52; scene.fog.color.copy(dayFog).lerp(nightFog, night); renderer.toneMappingExposure = 1.0 + night * 0.25
}
// jugador
const SPOTS = { plaza: [2.5, -19, Math.PI + 0.12], vestibulo: [3.6, -7.3, 2.6], espera: [-6.4, -1.6, 1.25], cantina: [6.3, -3.0, -1.35], despacho: [-6.4, -5.0, 1.3], consigna: [-13.2, -6.4, 2.0], correos: [18.6, -1.4, 0.9], anden: [-26.5, 4.6, -1.5], anden2: [-24, 18, -1.35] }, NAMES = { vestibulo: 'Vestíbulo', espera: 'Sala de espera', cantina: 'Cantina', despacho: 'Despacho del jefe', consigna: 'Consigna', correos: 'Correos y Telégrafos' }
let yaw = Math.PI, pitch = 0, bob = 0, eye = 1.6; const keys = new Set(), stick = { x: 0, y: 0 }
const go = n => { const [x, z, a] = SPOTS[n]; player.position.set(x, estacion.floorAt(x, z) ?? 0, z); yaw = a; pitch = 0; eye = player.position.y + 1.62 }
document.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => go(b.dataset.ir)))
$('hora').addEventListener('click', () => { wanted = wanted ? 0 : 1; $('hora').textContent = wanted ? 'Hacer de día' : 'Hacer de noche' })
addEventListener('keydown', e => { keys.add(e.code); if(/Arrow|Space/.test(e.code)) e.preventDefault() }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear())
let drag = null; renderer.domElement.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY } }); addEventListener('pointermove', e => { if(drag?.id !== e.pointerId) return; const k = e.pointerType === 'touch' ? 0.0062 : 0.0042; yaw += (e.clientX - drag.x) * k * -1; pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - drag.y) * k)); drag.x = e.clientX; drag.y = e.clientY }); const drop = e => { if(drag?.id === e.pointerId) drag = null }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop)
const pad = $('palanca'), knob = pad.firstElementChild; let held = null; const move = e => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if(l > 1) { x /= l; y /= l } stick.x = x; stick.y = -y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)` }
pad.addEventListener('pointerdown', e => { held = e.pointerId; pad.setPointerCapture(e.pointerId); move(e) }); pad.addEventListener('pointermove', e => held === e.pointerId && move(e)); const let_ = () => { held = null; stick.x = stick.y = 0; knob.style.transform = '' }; pad.addEventListener('pointerup', let_); pad.addEventListener('pointercancel', let_)
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
const ground = (x, z) => estacion.floorAt(x, z) ?? (Math.min(Math.abs(z - Z1), Math.abs(z - 14)) < 1.7 ? 0.12 : 0)
function walk(dt)
{
    const k = c => keys.has(c) ? 1 : 0, f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + stick.y, s = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + stick.x, l = Math.hypot(f, s), v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5 : 2.9) * Math.min(1, l), p = player.position
    if(l > 0.02)
    {
        const n = Math.ceil(v * dt / 0.08), dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) / l * v * dt / n, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) / l * v * dt / n
        for(let i = 0; i < n; i++) { const ox = p.x, oz = p.z, y0 = ground(ox, oz); p.x += dx; p.z += dz; colliders.resolve(p, 0.34); if(Math.abs(ground(p.x, p.z) - y0) > 0.4) { p.x = ox; p.z = oz } }
        bob += v * dt * 2.1
    }
    p.x = Math.max(-70, Math.min(70, p.x)); p.z = Math.max(-40, Math.min(45, p.z)); p.y = ground(p.x, p.z); eye += (p.y + 1.62 - eye) * Math.min(1, dt * 12)
}
const look = () => { camera.position.set(player.position.x, eye + Math.sin(bob) * 0.018, player.position.z); camera.rotation.set(pitch, yaw, 0, 'YXZ') }
sun.shadow.mapSize.setScalar(quality < 1 ? 2048 : 4096)
const env = step(bytes('tex/sky.hdr')).then(b => { const h = new HDRLoader().parse(b), t = new THREE.DataTexture(h.data, h.width, h.height, THREE.RGBAFormat, h.type); t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true; t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = scene.background = t; scene.backgroundBlurriness = 0.03 })
try { await Promise.all([step(estacion.load()), env]); estacion.asked = true; await Promise.all([step(estacion.loadInterior()), step(railway())]); await Promise.all(pending) } catch(e) { $('aviso').textContent = 'No se ha podido cargar la estación. Recarga la página.'; throw e }
light(); go('plaza'); estacion.near.value = 1
const clock = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 }
window.demo = { THREE, scene, camera, renderer, estacion, player, colliders, set: n => { night = wanted = n; light() }, shot(p, t, fov = 60) { camera.position.set(...p); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...t); player.position.set(p[0], estacion.floorAt(p[0], p[2]) ?? 0, p[2]); aim(); via.update(player.position); for(let k = 0; k < 30; k++) estacion.air.update(0.05, player.position, 0, night); estacion.update(0.01, player, { night, hour: 10.17, sun: sunDir, sunColor: sun.color }); estacion.near.value = 1; renderer.render(scene, camera) } }
$('carga').style.opacity = 0; setTimeout(() => $('carga').remove(), 700)
if(!q.has('foto'))
{
    let last = performance.now()
    renderer.setAnimationLoop(now =>
    {
        const dt = Math.min(0.05, (now - last) / 1000); last = now
        if(Math.abs(wanted - night) > 0.001) { night += Math.sign(wanted - night) * Math.min(Math.abs(wanted - night), dt * 0.6); light() }
        walk(dt); aim(); estacion.update(dt, player, { night, hour: clock(), sun: sunDir, sunColor: sun.color }); via.update(player.position); look(); $('sala').textContent = NAMES[estacion.roomId] ?? (player.position.z > 15 ? 'Andén 2' : player.position.z > 7.6 ? 'Vías' : player.position.z > -0.6 ? 'Andén 1' : 'Plaza'); renderer.render(scene, camera)
    })
}
window.ready = true
