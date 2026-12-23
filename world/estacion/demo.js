// Página de prueba de la estación: se anda por ella en primera persona. No forma parte del juego.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Estacion } from './Estacion.js'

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
const sun = new THREE.DirectionalLight('#ffe0b4', 3.6), hemi = new THREE.HemisphereLight('#a9bff0', '#6a6438', 0.45); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 90 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target, hemi)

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

// suelo, vía y tren parado
const map = (n, r) => { const t = loadTexture(n, true).clone(); clones.set(n, [...(clones.get(n) ?? []), t]); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(r, r); return t }
const lib = (n, r) => { const m = new THREE.MeshStandardMaterial({ map: map(n + '_a', r), normalMap: map(n + '_n', r), roughnessMap: map(n + '_r', r) }); m.map.colorSpace = THREE.SRGBColorSpace; return m }
const flat = (w, d, x, y, z, m) => { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); g.rotation.x = -Math.PI / 2; g.position.set(x, y, z); g.receiveShadow = true; scene.add(g); return g }
flat(400, 400, 0, -0.01, 0, lib('ground_grass', 130)); const plaza = lib('setts', 1); for(const k of ['map', 'normalMap', 'roughnessMap']) plaza[k].repeat.set(12, 5); flat(24, 10, 0, 0.004, -13.2, plaza); const bed = lib('ground_gravel', 1); for(const k of ['map', 'normalMap', 'roughnessMap']) bed[k].repeat.set(60, 1.6); flat(120, 3.2, 0, 0.05, 4.85, bed)
const steel = new THREE.MeshStandardMaterial({ color: '#8d8a88', metalness: 0.8, roughness: 0.4 }), tie = lib('planks_dark'.replace('planks_dark', 'floor_wood'), 1), ties = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.1, 2.05), tie, 190), mt = new THREE.Matrix4(); for(let i = 0; i < 190; i++) ties.setMatrixAt(i, mt.makeTranslation(-59 + i * 0.62, 0.07, 4.5)); ties.receiveShadow = true; scene.add(ties)
for(const s of [-0.6, 0.6]) { const r = new THREE.Mesh(new THREE.BoxGeometry(120, 0.08, 0.07), steel); r.position.set(0, 0.16, 4.5 + s); r.castShadow = r.receiveShadow = true; scene.add(r) }
const cars = Promise.all([['mikado', 7.4], ['mikado_tender', -0.87], ['mikado_wagon', -7.23]].map(async ([n, x]) => { const { scene: g } = await step(loadModel(n)); g.position.set(x, 0, 4.5); g.traverse(o => { if(o.isMesh) { const p = /glow|dirt/.test(o.material.name); o.castShadow = !p; o.receiveShadow = true; if(o.material.name === 'dirt') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) } }); scene.add(g) })).catch(e => console.warn('tren', e))
colliders.boxes.push({ x: 7.4, z: 4.5, hw: 5.2, hd: 1.15, rot: 0 }, { x: -0.87, z: 4.5, hw: 3.1, hd: 1.15, rot: 0 }, { x: -7.23, z: 4.5, hw: 3.25, hd: 1.15, rot: 0 })

// hora
let night = 0, wanted = 0; const dayFog = new THREE.Color('#c9d3d8'), nightFog = new THREE.Color('#0c1424'), warm = new THREE.Color('#ffe0b4'), moon = new THREE.Color('#9fb9ff')
function light()
{
    sun.color.copy(warm).lerp(moon, night); sun.intensity = 3.7 - night * 3.1; const d = night > 0.5 ? [0.45, 0.72, -0.42] : [-0.5, 0.62, 0.6]; sun.position.set(d[0] * 45, d[1] * 45, d[2] * 45 - 2); sun.target.position.set(0, 0, -2)
    scene.environmentIntensity = 0.62 - night * 0.56; scene.backgroundIntensity = 0.9 - night * 0.87; hemi.intensity = 0.45 - night * 0.32; scene.fog.color.copy(dayFog).lerp(nightFog, night); renderer.toneMappingExposure = 1.0 + night * 0.25
}
// jugador
const player = { position: new THREE.Vector3(0, 0, -14) }, SPOTS = { plaza: [1.5, -16, Math.PI + 0.12], vestibulo: [1.9, -7.2, 2.75], espera: [-4.6, -1.6, 1.25], cantina: [4.5, -3.0, -1.35], despacho: [-4.6, -5.2, 1.3], anden: [-13.2, 1.4, -1.45] }, NAMES = { vestibulo: 'Vestíbulo', espera: 'Sala de espera', cantina: 'Cantina', despacho: 'Despacho del jefe' }
let yaw = Math.PI, pitch = 0, bob = 0, eye = 1.6; const keys = new Set(), stick = { x: 0, y: 0 }
const go = n => { const [x, z, a] = SPOTS[n]; player.position.set(x, estacion.floorAt(x, z) ?? 0, z); yaw = a; pitch = 0; eye = player.position.y + 1.62 }
document.querySelectorAll('[data-ir]').forEach(b => b.addEventListener('click', () => go(b.dataset.ir)))
$('hora').addEventListener('click', () => { wanted = wanted ? 0 : 1; $('hora').textContent = wanted ? 'Hacer de día' : 'Hacer de noche' })
addEventListener('keydown', e => { keys.add(e.code); if(/Arrow|Space/.test(e.code)) e.preventDefault() }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear())
let drag = null; renderer.domElement.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY } }); addEventListener('pointermove', e => { if(drag?.id !== e.pointerId) return; const k = e.pointerType === 'touch' ? 0.0062 : 0.0042; yaw += (e.clientX - drag.x) * k * -1; pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - drag.y) * k)); drag.x = e.clientX; drag.y = e.clientY }); const drop = e => { if(drag?.id === e.pointerId) drag = null }; addEventListener('pointerup', drop); addEventListener('pointercancel', drop)
const pad = $('palanca'), knob = pad.firstElementChild; let held = null; const move = e => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * 2 - 1, y = (e.clientY - r.top) / r.height * 2 - 1; const l = Math.hypot(x, y); if(l > 1) { x /= l; y /= l } stick.x = x; stick.y = -y; knob.style.transform = `translate(${x * 34}px,${y * 34}px)` }
pad.addEventListener('pointerdown', e => { held = e.pointerId; pad.setPointerCapture(e.pointerId); move(e) }); pad.addEventListener('pointermove', e => held === e.pointerId && move(e)); const let_ = () => { held = null; stick.x = stick.y = 0; knob.style.transform = '' }; pad.addEventListener('pointerup', let_); pad.addEventListener('pointercancel', let_)
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() })
function walk(dt)
{
    const k = c => keys.has(c) ? 1 : 0, f = k('KeyW') + k('ArrowUp') - k('KeyS') - k('ArrowDown') + stick.y, s = k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft') + stick.x, l = Math.hypot(f, s), v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5 : 2.9) * Math.min(1, l), p = player.position
    if(l > 0.02)
    {
        const n = Math.ceil(v * dt / 0.08), dx = (-Math.sin(yaw) * f + Math.cos(yaw) * s) / l * v * dt / n, dz = (-Math.cos(yaw) * f - Math.sin(yaw) * s) / l * v * dt / n
        for(let i = 0; i < n; i++) { const ox = p.x, oz = p.z, y0 = estacion.floorAt(ox, oz) ?? 0; p.x += dx; p.z += dz; colliders.resolve(p, 0.34); if(Math.abs((estacion.floorAt(p.x, p.z) ?? 0) - y0) > 0.4) { p.x = ox; p.z = oz } }
        bob += v * dt * 2.1
    }
    p.x = Math.max(-45, Math.min(45, p.x)); p.z = Math.max(-40, Math.min(30, p.z)); p.y = estacion.floorAt(p.x, p.z) ?? 0; eye += (p.y + 1.62 - eye) * Math.min(1, dt * 12)
}
const look = () => { camera.position.set(player.position.x, eye + Math.sin(bob) * 0.018, player.position.z); camera.rotation.set(pitch, yaw, 0, 'YXZ') }
const env = step(bytes('tex/sky.hdr')).then(b => { const h = new HDRLoader().parse(b), t = new THREE.DataTexture(h.data, h.width, h.height, THREE.RGBAFormat, h.type); t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.needsUpdate = true; t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = scene.background = t; scene.backgroundBlurriness = 0.03 })
try { await Promise.all([step(estacion.load()), env]); estacion.asked = true; await step(estacion.loadInterior()); await Promise.all([cars, ...pending]) } catch(e) { $('aviso').textContent = 'No se ha podido cargar la estación. Recarga la página.'; throw e }
light(); go('plaza'); estacion.near.value = 1
window.demo = { THREE, scene, camera, renderer, estacion, player, colliders, set: n => { night = wanted = n; light() }, shot(p, t, fov = 60) { camera.position.set(...p); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...t); player.position.set(p[0], 0.55, p[2]); return renderer.renderAsync(scene, camera) } }
$('carga').style.opacity = 0; setTimeout(() => $('carga').remove(), 700)
if(!q.has('foto'))
{
    let last = performance.now()
    renderer.setAnimationLoop(now =>
    {
        const dt = Math.min(0.05, (now - last) / 1000); last = now
        if(Math.abs(wanted - night) > 0.001) { night += Math.sign(wanted - night) * Math.min(Math.abs(wanted - night), dt * 0.6); light() }
        walk(dt); estacion.update(dt, player, { night }); look(); $('sala').textContent = NAMES[estacion.roomId] ?? (player.position.z > -0.6 ? 'Andén' : 'Plaza'); renderer.render(scene, camera)
    })
}
window.ready = true
