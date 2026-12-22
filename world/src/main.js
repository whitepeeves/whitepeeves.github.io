import * as THREE from 'three/webgpu'
import { Fn, sin, vec3, float, mix, smoothstep, texture, positionWorld, positionView, color, transformNormalToView, normalize } from 'three/tsl'

import { Noises } from './engine/Noises.js'
import { Wind } from './engine/Wind.js'
import { Grass } from './engine/Grass.js'
import { createGrassMask } from './engine/GrassMask.js'
import { Sky } from './world/Sky.js'
import { loadAssets } from './world/Assets.js'
import { Vegetation } from './world/Vegetation.js'
import { Cabin } from './world/Cabin.js'
import { buildShapes } from './world/shapes.js'
import { Village } from './world/Village.js'
import { Fields } from './world/Fields.js'
import { updateChunks, reach } from './world/Chunks.js'
import { lodReady } from './world/lod.js'
import { Railway } from './world/Railway.js'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { buildLamps, buildSignpost } from './world/Props.js'
import { Flora } from './world/Flora.js'
import { Horizon } from './world/Horizon.js'
import { Sea } from './world/Sea.js'
import { Peak } from './world/Peak.js'
import { Farm } from './world/Farm.js'
import { Street } from './world/Street.js'
import { SAND } from './world/coast.js'
import { Ambient } from './world/Ambient.js'
import { pass, screenUV } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { Fireflies, TOTAL } from './game/Fireflies.js'
import { Colliders } from './game/Colliders.js'
import { Player } from './game/Player.js'
import { CameraRig } from './game/CameraRig.js'
import { Controls } from './game/Controls.js'
import { UI } from './game/UI.js'
import { detectQuality, saveQuality, PRESETS } from './game/Quality.js'
import { SPAWN, CABIN } from './config.js'

const params = new URLSearchParams(location.search)
const canvas = document.getElementById('scene')
let quality = detectQuality()
let ui

async function main()
{
    const setProgress = (v, label) => ui?.setProgress(v, label)

    // ── Interfaz (la bienvenida ya es visible mientras se carga el mundo)
    ui = new UI({
        quality,
        onEnter: () => enter(),
        onQuality: (id) => applyQuality(PRESETS[id]),
        onReset: () => resetToStart(),
        onRestart: () => restart(),
    })

    // ── Renderer (WebGPU con respaldo automático a WebGL2)
    setProgress(0.05, 'Iniciando gráficos…')
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: quality.id !== 'low', forceWebGL: params.has('webgl') })
    await renderer.init()
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio))
    renderer.setSize(innerWidth, innerHeight)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 1400)
    const horizon = new THREE.Color('#e8c9a6')
    scene.fog = new THREE.Fog(horizon, 90, 520)

    // ── Ruido y viento: los del portfolio antiguo
    setProgress(0.15, 'Generando viento…')
    const noises = new Noises(renderer)
    const wind = new Wind(noises)

    // ── Luz
    const sunDirection = new THREE.Vector3(-0.72, 0.46, 0.38).normalize()
    const hemi = new THREE.HemisphereLight('#a9bff0', '#6a6438', 1.1)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight('#ffc789', 3.6)
    sun.castShadow = quality.shadows
    sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap)
    sun.shadow.bias = -0.00025
    sun.shadow.normalBias = 0.045
    const sc = sun.shadow.camera
    sc.near = 1; sc.far = 220
    // en calidad media y alta, dos cascadas: nítidas junto al personaje y presentes también a lo lejos
    let cascades = null
    if(quality.cascades)
    {
        cascades = new CSMShadowNode(sun, { cascades: 2, maxFar: 90, mode: 'practical', lightMargin: 70 })
        cascades.fade = true
        sun.shadow.shadowNode = cascades
    }
    else
    {
        sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30
    }
    scene.add(sun, sun.target)
    // luz de relleno desde el lado contrario al sol, sin sombras: da volumen a lo que queda a contraluz
    const fill = new THREE.DirectionalLight('#b9c9ff', 0.8)
    fill.position.set(0.6, 0.5, -0.5)
    scene.add(fill)
    const front = new THREE.DirectionalLight('#ffe3c2', 0.55)
    front.position.set(0.2, 0.4, 1)
    scene.add(front)

    // ── Mapa: claros y senderos → máscara de hierba → suelo y césped
    setProgress(0.3, 'Plantando el césped…')
    const shapes = buildShapes()
    const mask = createGrassMask(shapes)

    setProgress(0.35, 'Cargando modelos…')
    await lodReady
    const assets = await loadAssets(v => setProgress(0.35 + v * 0.2, 'Cargando modelos…'))

    const groundMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 })
    // mezcla sendero (tierra y grava) ↔ mantillo del bosque (musgo, tréboles, hojas); lejos, el verde del césped
    groundMat.colorNode = Fn(() =>
    {
        const p = positionWorld.xz
        const g = mask(p)
        const big = texture(noises.perlin, p.mul(0.09)).r
        const patch = texture(noises.perlin, p.mul(0.021)).r
        // dos escalas de la misma textura para romper la repetición
        const dirt = mix(texture(assets.dirtColor, p.mul(0.33)).rgb, texture(assets.dirtColor, p.mul(0.079)).rgb, big.mul(0.5))
            .mul(float(0.82).add(big.mul(0.4)))
        const litter = texture(assets.forestColor, p.mul(0.36)).rgb.mul(float(0.9).add(patch.mul(0.45)))
        const far = smoothstep(14, 32, positionView.z.negate())
        const meadow = mix(litter, mix(color('#4a7627'), color('#7f9e35'), patch), far.mul(0.9).add(0.05))
        const soil = mix(dirt, meadow, smoothstep(0.22, 0.72, g.add(big.sub(0.5).mul(0.5))))
        // playa: la misma línea de costa que coast.js; mojada y más oscura junto al agua
        const coast = float(152).add(sin(p.x.mul(0.035)).mul(6)).add(sin(p.x.mul(0.11).add(1)).mul(2.5))
        const inland = coast.sub(p.y)
        const grain = texture(noises.perlin, p.mul(1.7)).r, ripple = sin(p.y.mul(2.6).add(big.mul(14)).add(p.x.mul(0.15))).mul(0.035)
        const dry = mix(color('#d9bd86'), color('#efd9a8'), patch).mul(grain.mul(0.3).add(0.85).add(ripple))
        const sand = mix(color('#8d7350'), dry, smoothstep(1.2, 4.5, inland.add(big.sub(0.5).mul(3))))
        return mix(soil, sand, smoothstep(float(SAND + 1.5), float(SAND - 3), inland.add(big.sub(0.5).mul(7)).add(grain.sub(0.5).mul(2))))
    })()
    // relieve (la UV va en metros sobre el plano XZ; en el espacio local del plano, +Z es arriba)
    groundMat.normalNode = Fn(() =>
    {
        const p = positionWorld.xz
        const g = smoothstep(0.22, 0.72, mask(p))
        const beach = smoothstep(float(152 - SAND - 6), float(152 - SAND + 4), p.y)
        const n = mix(mix(texture(assets.dirtNormal, p.mul(0.33)).rgb, texture(assets.forestNormal, p.mul(0.36)).rgb, g), vec3(0.5, 0.5, 1), beach.mul(0.85)).mul(2).sub(1)
        return transformNormalToView(normalize(vec3(n.x, n.y.negate(), n.z)))
    })()
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    const grass = new Grass({ scene, noises, wind, mask, radius: quality.radius, subdivisions: quality.grass })

    const sky = new Sky({ scene, noises, sunDirection })
    sky.horizon.set('#f0c49a'); sky.zenith.set('#4a6fb0')

    // ── Objetos del mundo
    setProgress(0.6, 'Creando árboles y flores…')
    const colliders = new Colliders()
    const street = new Street({ scene, colliders, assets })
    const vegetation = new Vegetation({ scene, wind, shapes, colliders, quality, assets, planted: street.trees })

    setProgress(0.65, 'Construyendo la cabaña…')
    const zone = CABIN
    const cabin = new Cabin({ scene, x: zone.x, z: zone.z, colliders, assets })
    const flora = new Flora({ scene, wind, shapes, quality, colliders, bark: assets.trees.oak.trunk.material })
    new Horizon({ scene, map: assets.treeline, noises })
    const sea = new Sea({ scene, noises, colliders, sunDirection, assets })
    const peak = new Peak({ scene, noises, colliders, assets })
    const farm = new Farm({ scene, colliders, assets })
    const ambient = new Ambient({ scene })

    // ── Revelado de imagen: resplandor, viñeta y color. En calidad baja se dibuja sin efectos.
    const post = new THREE.RenderPipeline(renderer)
    const scenePass = pass(scene, camera, { samples: 4 })
    const beauty = scenePass.getTextureNode('output')
    const lit = beauty.add(bloom(beauty, 0.22, 0.4, 0.95))
    const vignette = smoothstep(0.35, 0.95, screenUV.sub(0.5).length()).mul(0.38)
    const grey = lit.rgb.dot(vec3(0.299, 0.587, 0.114))
    post.outputNode = mix(vec3(grey), lit.rgb, float(1.12)).mul(float(1).sub(vignette))
    buildLamps({ scene, colliders, quality })
    buildSignpost({ scene, colliders })
    const village = new Village({ scene, colliders, assets })
    new Railway({ scene, colliders, assets })
    const fields = new Fields({ scene, colliders, wind, assets })

    // ── Personaje, cámara, controles
    setProgress(0.78, 'Despertando al personaje…')
    const player = new Player({ scene, colliders, model: assets.hero })
    player.teleport(SPAWN.x, SPAWN.z, Math.PI)
    const cameraRig = new CameraRig(camera)
    cameraRig.obstacles = colliders.boxes

    const fireflies = new Fireflies({ scene, colliders })
    const state = { mode: 'welcome', time: 0, done: false }
    const lantern = new THREE.Vector3(zone.x - 2, 2.55, zone.z + 5.3)

    const atCabin = () => !state.done && player.position.distanceTo(cabin.interactPoint) < 2.7

    const controls = new Controls({
        canvas, cameraRig,
        onInteract: () =>
        {
            if(ui.isOpen || state.mode !== 'play' || !atCabin()) return
            const left = TOTAL - fireflies.count
            if(left) ui.toast(`Todavía faltan ${left} ${left === 1 ? 'luciérnaga' : 'luciérnagas'}`)
            else win()
        },
        onMenu: () => ui.toggleMenu(),
        onReset: () => resetToStart(),
        onEscape: () => { if(state.mode === 'play') ui.escape() },
    })

    ui.onOverlay = (open) =>
    {
        controls.enabled = !open && state.mode === 'play'
        if(open) { controls.releasePointer(); ui.showPrompt(null) }
    }

    function win()
    {
        state.done = true
        fireflies.release(elapsed)
        ui.showPrompt(null)
        let best = null
        try { best = Number(localStorage.getItem('luciernagas.record')) || null } catch(e) { /* sin almacenamiento */ }
        const record = best === null || state.time < best
        if(record) try { localStorage.setItem('luciernagas.record', String(state.time)) } catch(e) { /* sin almacenamiento */ }
        setTimeout(() => ui.openWin(state.time, record ? state.time : best, record), 2600)
    }
    function resetToStart()
    {
        player.teleport(SPAWN.x, SPAWN.z, Math.PI)
        cameraRig.yaw = 0; cameraRig.pitch = 0.3; cameraRig.snap = true
    }
    function restart()
    {
        fireflies.reset()
        state.time = 0; state.done = false
        resetToStart()
    }

    // Resolución adaptable: si el equipo no llega, se dibuja con menos píxeles; si va sobrado, se recupera
    let resolution = quality.scale, frames = 0, spent = 0
    function applyResolution()
    {
        renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio) * resolution)
        renderer.setSize(innerWidth, innerHeight)
    }
    function adapt(dt)
    {
        frames++; spent += dt
        if(spent < 2) return
        const fps = frames / spent
        frames = 0; spent = 0
        const next = fps < 28 ? Math.max(0.6, resolution - 0.1) : fps > 50 ? Math.min(quality.scale, resolution + 0.1) : resolution
        if(Math.abs(next - resolution) > 0.01) { resolution = next; applyResolution() }
    }

    function applyQuality(q)
    {
        quality = q
        saveQuality(q.id)
        resolution = q.scale
        applyResolution()
        reach.near = q.near; reach.lod = q.lod; reach.shadow = q.reach; reach.shadows = q.shadows
        sun.castShadow = q.shadows
        if(sun.shadow.mapSize.x !== q.shadowMap)
        {
            sun.shadow.mapSize.set(q.shadowMap, q.shadowMap)
            sun.shadow.map?.dispose()
            sun.shadow.map = null
        }
        grass.setSubdivisions(q.grass)
        vegetation.applyQuality(q)
        flora.applyQuality(q)
        ui.setQuality(q.id)
        if(cabin.lanternLight) cabin.lanternLight.visible = q.lights
    }

    function enter()
    {
        state.mode = 'play'
        ui.hideWelcome()
        controls.enabled = true
        cameraRig.snap = false
        // el primer encuadre arranca desde la órbita de bienvenida y se suaviza hasta la cámara de juego
    }

    addEventListener('resize', () =>
    {
        camera.aspect = innerWidth / innerHeight
        camera.updateProjectionMatrix()
        renderer.setSize(innerWidth, innerHeight)
        if(cascades?.mainFrustum) cascades.updateFrustums()
    })

    applyQuality(quality)

    // ── Compilar shaders antes de dejar entrar
    setProgress(0.9, 'Compilando efectos…')
    cameraRig.update(1, player.position)
    await renderer.compileAsync(scene, camera)
    setProgress(1, 'Listo')
    ui.setReady()

    // ── Bucle principal
    let last = performance.now()
    let elapsed = 0
    const sunOffset = sunDirection.clone().multiplyScalar(80)
    const fromLight = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(sunDirection, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)))
    const toLight = fromLight.clone().invert()
    const shadowFocus = new THREE.Vector3()

    renderer.setAnimationLoop(() =>
    {
        const now = performance.now()
        if(state.mode === 'play' && !document.hidden) adapt(Math.min((now - last) / 1000, 0.25))
        const dt = Math.min((now - last) / 1000, 0.05)
        last = now
        elapsed += dt

        if(state.mode === 'welcome')
        {
            // Órbita cinematográfica alrededor de la cabaña mientras se lee la bienvenida
            const a = elapsed * 0.06 + 0.5
            camera.position.set(zone.x + Math.sin(a) * 15, 4.2 + Math.sin(elapsed * 0.2) * 0.4, zone.z + 6 + Math.cos(a) * 15)
            camera.lookAt(zone.x, 2.4, zone.z + 1)
            cameraRig.position.copy(camera.position)
            cameraRig.lookAt.set(zone.x, 2.4, zone.z + 1)
            grass.update({ x: zone.x, z: zone.z + 6 })
            vegetation.update({ x: zone.x, z: zone.z + 6 })
        }
        else
        {
            const input = controls.read()
            player.update(dt, ui.isOpen ? { x: 0, y: 0, run: false, jump: false } : input, cameraRig.yaw)
            cameraRig.update(dt, player.position, THREE.MathUtils.clamp((player.speed - 3.4) / 3, 0, 1))
            grass.update(player.position)
            vegetation.update(player.position)


            if(!ui.isOpen && !state.done)
            {
                state.time += dt
                if(fireflies.update(dt, elapsed, player.position, lantern))
                {
                    if(fireflies.count === TOTAL) ui.toast('¡Las tienes todas! Vuelve a la cabaña')
                    else ui.toast(`Luciérnaga ${fireflies.count} de ${TOTAL}`)
                }
            }
            ui.setScore(fireflies.count, TOTAL, state.time)

            const target = fireflies.nearest(player.position) ?? { position: cabin.interactPoint, distance: player.position.distanceTo(cabin.interactPoint), home: true }
            const dx = target.position.x - player.position.x, dz = target.position.z - player.position.z
            const yaw = cameraRig.yaw
            const angle = Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw))
            ui.setCompass(angle, `${target.home ? 'Cabaña' : target.high ? 'Arriba' : 'Cerca'} · ${Math.round(target.distance)} m`)

            ui.showPrompt(!ui.isOpen && atCabin() ? (fireflies.count === TOTAL ? 'Soltar las luciérnagas' : `Cabaña · faltan ${TOTAL - fireflies.count}`) : null)
        }
        if(state.mode === 'welcome' || state.done) fireflies.update(dt, elapsed, player.position, lantern)

        wind.update(dt)
        cabin.update(dt, elapsed)
        village.update(dt, elapsed)
        fields.update(elapsed)
        sea.update(elapsed)
        farm.update(dt, elapsed)
        street.update(elapsed)
        peak.update(dt, elapsed, camera, player)
        ambient.update(elapsed, state.mode === 'welcome' ? new THREE.Vector3(zone.x, 0, zone.z) : player.position)

        // el sol y su sombra siguen al jugador
        const focus = state.mode === 'welcome' ? new THREE.Vector3(zone.x, 0, zone.z) : player.position
        // (se mueve a saltos del tamaño de un píxel de sombra para que los bordes no tiemblen)
        shadowFocus.copy(focus)
        if(!cascades)
        {
            const texel = 60 / sun.shadow.mapSize.x
            shadowFocus.applyQuaternion(toLight)
            shadowFocus.x = Math.round(shadowFocus.x / texel) * texel
            shadowFocus.y = Math.round(shadowFocus.y / texel) * texel
            shadowFocus.applyQuaternion(fromLight)
        }
        sun.position.copy(shadowFocus).add(sunOffset)
        sun.target.position.copy(shadowFocus)
        sky.update(camera.position)
        updateChunks(camera.position)

        if(quality.effects) post.render()
        else renderer.render(scene, camera)
    })

    window.__mundo = { village, sun, renderer, scene, camera, player, cameraRig, grass, wind, state, controls, ui, enter, colliders, fireflies }
}

main().catch((err) =>
{
    console.error(err)
    const box = document.getElementById('error')
    box.hidden = false
    box.textContent = 'No se pudo iniciar el mundo 3D en este navegador. Prueba con una versión reciente de Chrome, Edge o Firefox y con la aceleración por hardware activada. (' + (err?.message ?? err) + ')'
    document.getElementById('enter').textContent = 'No disponible'
})
