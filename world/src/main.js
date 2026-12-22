import * as THREE from 'three/webgpu'
import { Fn, vec3, float, mix, smoothstep, texture, positionWorld, color, transformNormalToView, normalize } from 'three/tsl'

import { Noises } from './engine/Noises.js'
import { Wind } from './engine/Wind.js'
import { Grass } from './engine/Grass.js'
import { createGrassMask } from './engine/GrassMask.js'
import { Sky } from './world/Sky.js'
import { loadAssets } from './world/Assets.js'
import { Vegetation } from './world/Vegetation.js'
import { Cabin } from './world/Cabin.js'
import { buildShapes } from './world/shapes.js'
import { buildSignpost, buildLamps } from './world/Props.js'
import { Colliders } from './game/Colliders.js'
import { Player } from './game/Player.js'
import { CameraRig } from './game/CameraRig.js'
import { Controls } from './game/Controls.js'
import { UI } from './game/UI.js'
import { detectQuality, saveQuality, PRESETS } from './game/Quality.js'
import { SPAWN, ZONES } from './config.js'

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
        onTeleport: (id) => teleportToZone(id),
        onReset: () => resetToStart(),
        onPanelClose: () => leaveFocus(),
    })

    // ── Renderer (WebGPU con respaldo automático a WebGL2)
    setProgress(0.05, 'Iniciando gráficos…')
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: params.has('webgl') })
    await renderer.init()
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio))
    renderer.setSize(innerWidth, innerHeight)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 700)
    const horizon = new THREE.Color('#cfe3e8')
    scene.fog = new THREE.Fog(horizon, 38, 150)

    // ── Ruido y viento: los del portfolio antiguo
    setProgress(0.15, 'Generando viento…')
    const noises = new Noises(renderer)
    const wind = new Wind(noises)

    // ── Luz
    const sunDirection = new THREE.Vector3(-0.55, 0.78, 0.42)
    const hemi = new THREE.HemisphereLight('#bcd9ff', '#6b7a3a', 1.15)
    scene.add(hemi)
    const sun = new THREE.DirectionalLight('#fff0d2', 3.4)
    sun.castShadow = quality.shadows
    sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap)
    const sc = sun.shadow.camera
    sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.05
    scene.add(sun, sun.target)

    // ── Mapa: claros y senderos → máscara de hierba → suelo y césped
    setProgress(0.3, 'Plantando el césped…')
    const shapes = buildShapes()
    const mask = createGrassMask(noises, shapes)

    setProgress(0.35, 'Cargando modelos…')
    const assets = await loadAssets(v => setProgress(0.35 + v * 0.2, 'Cargando modelos…'))

    const groundMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0 })
    groundMat.colorNode = Fn(() =>
    {
        const p = positionWorld.xz
        const g = mask(p)
        const patch = texture(noises.perlin, p.mul(0.021)).r
        const grassGround = mix(color('#4a7627'), color('#7f9e35'), patch)
        // tierra con piedrecitas, con variación a gran escala para que no se note la repetición
        const tone = texture(noises.perlin, p.mul(0.09)).r
        const dirt = texture(assets.dirtColor, p.mul(0.27)).rgb.mul(float(0.86).add(tone.mul(0.3)))
        return mix(dirt, grassGround, smoothstep(0.3, 0.8, g))
    })()
    // relieve de la tierra (la UV va en metros sobre el plano XZ)
    groundMat.normalNode = Fn(() =>
    {
        const p = positionWorld.xz
        const n = texture(assets.dirtNormal, p.mul(0.27)).rgb.mul(2).sub(1)
        const bump = float(1).sub(smoothstep(0.3, 0.8, mask(p)))
        // el plano está girado -90° en X: en su espacio local, +Z es arriba
        return transformNormalToView(normalize(vec3(n.x.mul(bump), n.y.mul(bump).negate(), 1)))
    })()
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    scene.add(ground)

    const grass = new Grass({ scene, noises, wind, mask, radius: quality.radius, subdivisions: quality.grass })

    const sky = new Sky({ scene, noises, sunDirection })

    // ── Objetos del mundo
    setProgress(0.6, 'Creando árboles y flores…')
    const colliders = new Colliders()
    const vegetation = new Vegetation({ scene, wind, shapes, colliders, quality, assets })

    setProgress(0.65, 'Construyendo la cabaña…')
    const zone = ZONES.find(z => z.built)
    const cabin = new Cabin({ scene, x: zone.x, z: zone.z, colliders, assets })
    buildSignpost({ scene, colliders })
    buildLamps({ scene, colliders, quality })

    // ── Personaje, cámara, controles
    setProgress(0.78, 'Despertando al personaje…')
    const player = new Player({ scene, colliders })
    player.teleport(SPAWN.x, SPAWN.z, Math.PI)
    const cameraRig = new CameraRig(camera)

    const state = { mode: 'welcome', focusZone: null }

    const interactTarget = () =>
    {
        const d = player.position.distanceTo(cabin.interactPoint)
        return d < 2.7 ? { id: 'identidad', label: 'Entrar en la cabaña · Sobre mí' } : null
    }

    const controls = new Controls({
        canvas, cameraRig,
        onInteract: () =>
        {
            if(ui.overlay === 'panel') { ui.closePanel(); return }
            if(ui.isOpen || state.mode !== 'play') return
            const t = interactTarget()
            if(t) openZone(t.id)
        },
        onMenu: () => ui.toggleMenu(),
        onReset: () => resetToStart(),
        onEscape: () => { if(state.mode === 'play') ui.escape() },
    })

    ui.onOverlay = (open) =>
    {
        controls.enabled = !open && state.mode === 'play'
        if(open) controls.releasePointer()
    }

    function openZone(id)
    {
        state.focusZone = id
        cameraRig.focus = {
            position: new THREE.Vector3(zone.x - 0.6, 3.1, zone.z + 15.5),
            lookAt: new THREE.Vector3(zone.x + 2.6, 2.3, zone.z + 1.0),
            fov: 46,
        }
        ui.showPrompt(null)
        ui.openZone(id)
    }
    function leaveFocus()
    {
        state.focusZone = null
        cameraRig.focus = null
    }
    function resetToStart()
    {
        if(ui.overlay === 'panel') ui.closePanel()
        player.teleport(SPAWN.x, SPAWN.z, Math.PI)
        cameraRig.yaw = 0; cameraRig.pitch = 0.3; cameraRig.snap = true
    }
    function teleportToZone(id)
    {
        const z = ZONES.find(zn => zn.id === id)
        if(!z) return
        player.teleport(z.x + 0.2, z.z + 9.5, Math.PI)
        cameraRig.yaw = 0; cameraRig.pitch = 0.28; cameraRig.snap = true
    }

    function applyQuality(q)
    {
        quality = q
        saveQuality(q.id)
        renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixelRatio))
        renderer.setSize(innerWidth, innerHeight)
        sun.castShadow = q.shadows
        if(sun.shadow.mapSize.x !== q.shadowMap)
        {
            sun.shadow.mapSize.set(q.shadowMap, q.shadowMap)
            sun.shadow.map?.dispose()
            sun.shadow.map = null
        }
        grass.setSubdivisions(q.grass)
        vegetation.applyQuality(q)
        if(cabin.lanternLight) cabin.lanternLight.visible = q.lights
        document.querySelectorAll('.quality button').forEach(b => b.classList.toggle('on', b.dataset.q === q.id))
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

    renderer.setAnimationLoop(() =>
    {
        const now = performance.now()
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

            const t = (state.mode === 'play' && !ui.isOpen) ? interactTarget() : null
            ui.showPrompt(t ? t.label : null)
        }

        wind.update(dt)
        cabin.update(dt, elapsed)

        // el sol y su sombra siguen al jugador
        const focus = state.mode === 'welcome' ? new THREE.Vector3(zone.x, 0, zone.z) : player.position
        sun.position.copy(focus).add(sunOffset)
        sun.target.position.copy(focus)
        sky.update(camera.position)

        renderer.render(scene, camera)
    })

    window.__mundo = { renderer, scene, camera, player, cameraRig, grass, wind, state, controls, ui, enter, colliders }
}

main().catch((err) =>
{
    console.error(err)
    const box = document.getElementById('error')
    box.hidden = false
    box.textContent = 'No se pudo iniciar el mundo 3D en este navegador. Prueba con una versión reciente de Chrome, Edge o Firefox y con la aceleración por hardware activada. (' + (err?.message ?? err) + ')'
    document.getElementById('enter').textContent = 'No disponible'
})
