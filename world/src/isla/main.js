import { Character } from '../game/Character.js'
import * as THREE from 'three/webgpu'
import { float, smoothstep } from 'three/tsl'
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js'
import { Noises } from '../engine/Noises.js'
import { Wind } from '../engine/Wind.js'
import { Grass } from '../engine/Grass.js'
import { createGrassMask } from '../engine/GrassMask.js'
import { fitTextures } from '../engine/Texturas.js'
import { keepStill, placeVisible, refreshAll } from '../engine/Still.js'
import { tread } from '../engine/Tread.js'
import { Sky } from '../world/Sky.js'
import { loadAssets } from '../world/Assets.js'
import { updateChunks, reach } from '../world/Chunks.js'
import { lodReady } from '../world/lod.js'
import { installSnowCover } from '../world/snowcover.js'
import { mountainMaterial } from '../world/Mountains.js'
import { mapaBiomas } from '../world/wildnodes.js'
import { Highlands } from '../world/Highlands.js'
import { Prairie } from '../world/Prairie.js'
import { Desert } from '../world/Desert.js'
import { Bosque, alcance } from '../world/Bosque.js'
import { Sea } from '../world/Sea.js'
import { Daylight, day } from '../world/daylight.js'
import { installAir, updateAir } from '../world/Aire.js'
import { mirror } from '../world/reflejos.js'
import { Revelado } from '../world/Revelado.js'
import { buildShapes } from '../world/shapes.js'
import { Valle } from './Valle.js'
import { BIO } from '../world/island.js'
import { loadIsland, sendasDelValle, sample, waterAt, MAPA } from '../world/wild.js'
import { Colliders } from '../game/Colliders.js'
import { Player } from '../game/Player.js'
import { CameraRig } from '../game/CameraRig.js'
import { Controls } from '../game/Controls.js'
import { detectQuality, PRESETS } from '../game/Quality.js'
import { Relieve } from './Relieve.js'
import { Pradera } from './Pradera.js'
import { Aguas } from './Aguas.js'
import { Juego } from './Juego.js'
import { Horizonte } from './Horizonte.js'
import { PARCELAS, TALLERES, PATIO_TALLERES } from '../config.js'

// La isla enorme, por dentro: de momento terreno, agua, bosques y hierba para recorrerla. Pueblos, caminos con obra y trenes, después.
const params = new URLSearchParams(location.search), canvas = document.getElementById('scene'), quality = PRESETS[params.get('q')] ?? detectQuality()
const barra = document.querySelector('#carga b'), letrero = document.querySelector('#carga span'), paso = async (v, t) => { barra.style.width = v * 100 + '%'; letrero.textContent = t; await new Promise(r => setTimeout(r, 0)) }

async function main()
{
    const reloj = {}, t0 = performance.now(), marca = (n) => { reloj[n] = Math.round(performance.now() - t0) }
    await paso(0.03, 'Iniciando gráficos…')
    Character.suave = quality.effects
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: quality.id !== 'low', forceWebGL: params.has('webgl') }); await renderer.init(); fitTextures(renderer, quality.textures)
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio)); renderer.setSize(innerWidth, innerHeight)
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.15, 24000); mirror.on = quality.effects; scene.fog = new THREE.Fog('#e8c9a6', 2500, 16000); installAir(scene)
    const noises = new Noises(renderer), wind = new Wind(noises); installSnowCover(noises)
    const sunDirection = new THREE.Vector3(-0.72, 0.46, 0.38).normalize(), hemi = new THREE.HemisphereLight('#a9bff0', '#6a6438', 0.45), sun = new THREE.DirectionalLight('#ffc789', 3.6), fill = new THREE.DirectionalLight('#b9c9ff', 0.8), front = new THREE.DirectionalLight('#ffe3c2', 0.55)
    sun.castShadow = quality.shadows; sun.shadow.mapSize.set(quality.shadowMap, quality.shadowMap); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.045; const sc = sun.shadow.camera; sc.near = 1; sc.far = 260; sc.left = sc.bottom = -34; sc.right = sc.top = 34
    let cascades = null; if(quality.cascades) { cascades = new CSMShadowNode(sun, { cascades: 2, maxFar: 90, mode: 'practical', lightMargin: 70 }); cascades.fade = true; sun.shadow.shadowNode = cascades }
    fill.position.set(0.6, 0.5, -0.5); front.position.set(0.2, 0.4, 1); scene.add(hemi, sun, sun.target, fill, front)

    await paso(0.1, 'Leyendo el mapa…'); await loadIsland(`${import.meta.env.BASE_URL}terrain/enorme.bin`); mapaBiomas.image.data.set(BIO.data); mapaBiomas.needsUpdate = true; marca('mapa')
    await paso(0.25, 'Cargando modelos…'); await lodReady; const assets = await loadAssets(v => paso(0.25 + v * 0.25, 'Cargando modelos…')); scene.environment = assets.environment; scene.environmentIntensity = 0.55; marca('modelos')

    await paso(0.55, 'Levantando montañas…')
    const llanas = [...PARCELAS.map(p => ({ type: 'circle', x: p.x, z: p.z, r: 6.4, soft: 1.6, strength: 0.94 })), ...TALLERES.map(p => ({ type: 'circle', x: p.x, z: p.z, r: 8.6, soft: 2.2, strength: 0.94 })), { type: 'circle', ...PATIO_TALLERES, r: 9, soft: 2.5, strength: 0.94 }]
    await document.fonts.load('84px Rye').catch(() => {}); const shapes = [...buildShapes(sendasDelValle()), ...llanas], mask = createGrassMask(shapes), pradera = new Pradera(), grass = new Grass({ scene, noises, wind, mask, land: pradera.node(), subdivisions: quality.grass })
    const sky = new Sky({ scene, noises, sunDirection }); sun.colorNode = day.shine.mul(3.6).mul(sky.shade())
    const colliders = new Colliders(), valle = new Valle({ scene, noises, mask, shapes, wind, colliders, assets, quality, sun, sunDirection }), nada = new THREE.Group(), relieve = new Relieve({ scene, material: mountainMaterial(noises), detalle: { low: 1.1, medium: 1.5, high: 2, ultra: 2.5 }[quality.id] }); marca('terreno')
    await paso(0.65, 'Llenando los ríos…'); const sea = new Sea({ scene, noises, colliders, sunDirection, assets }); marca('mar')
    await paso(0.75, 'Plantando bosques…')
    const vegetation = valle.vegetation, highlands = new Highlands({ scene: nada, colliders: new Colliders(), assets, vegetation, solo: true })
    const prairie = new Prairie({ scene: nada, wind, sunDirection, environment: assets.environment, solo: true }), desert = new Desert({ scene: nada, colliders: new Colliders(), assets, wind, solo: true })
    const aguas = new Aguas({ scene, material: prairie.aguaSkin }), bosque = new Bosque({ scene, colliders, assets, vegetation, highlands, prairie, desert }); bosque.lejos = { low: 1500, medium: 2100, high: 2700, ultra: 3300 }[quality.id]; alcance({ ...quality, trees: { low: 46, medium: 56, high: 84, ultra: 120 }[quality.id] }); marca('bosque')

    const daylight = new Daylight({ scene, renderer, sun, hemi, fill, front, sky, lamps: valle.lamps, count: quality.lamps }); daylight.hour = +(params.get('h') ?? 10); daylight.apply()
    const player = new Player({ scene, colliders, model: assets.hero }), rig = new CameraRig(camera); rig.obstacles = colliders.boxes; player.camera = camera; valle.vive(player, daylight)
    const juego = new Juego({ scene, camera, rig, player, daylight, colliders, valle, assets, noises, bosque, quality, canvas, shapes, relieve, pradera, mask }), controls = new Controls({ canvas, cameraRig: rig, ...juego.teclas() }); marca('juego')
    reach.near = quality.near; reach.lod = quality.lod; reach.rooms = quality.rooms; reach.shadow = quality.reach; reach.shadows = quality.shadows
    const revelado = quality.effects ? new Revelado({ renderer, scene, camera, quality }) : null; if(revelado) revelado.crisp.value = quality.crisp ?? 0.4

    const horizonte = relieve.horizonte = new Horizonte(); for(const m of sea.sheets) horizonte.pon(m, 1.5); for(const m of aguas.meshes) horizonte.pon(m, (m.geometry.computeBoundingBox(), m.geometry.boundingBox.max.y))
    // ir a un sitio: monta de una vez lo que hay alrededor
    const ir = (x, z, giro = Math.PI) => { player.teleport(x, z, giro, sample(x, z)); rig.yaw = giro + Math.PI; rig.snap = true; relieve.last = null; pradera.centro = null; pradera.obra = null; pradera.update(player.position); bosque.siembra(player.position, true); bosque.at = null }
    const nav = document.getElementById('sitios'), sitios = [['Refugio', 0, 30], ...MAPA.sitios.filter(q => q.k < 3 || q.k === 5).map(q => [q.name, q.x, q.z]), ['Sierra Blanca', 620, -11300], ['El Volcán', 5300, -12500]]
    for(const [n, x, z] of sitios) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { juego.ui.closeMenu(); ir(x, z); b.blur() }; nav.append(b) }
    const hud = document.getElementById('datos')

    let desde = performance.now(), cuenta = 0, fps = 0, last = desde, elapsed = 0, foto = null, tick = 0, contados = -1; const offset = new THREE.Vector3(), look = new THREE.Vector3()
    // si el equipo no llega, menos píxeles; si va sobrado, se recuperan
    let nitidez = quality.scale, bajada = -99; const adapta = () => { if(foto || elapsed < 6) return; if(fps < 30) bajada = elapsed; const q = fps < 30 ? Math.max(0.6, nitidez - 0.1) : fps > 50 && elapsed - bajada > 20 ? Math.min(quality.scale, nitidez + 0.1) : nitidez; if(Math.abs(q - nitidez) > 0.01) { nitidez = q; renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio) * q); renderer.setSize(innerWidth, innerHeight) } }
    // la ventana puede cambiar mientras carga (pantalla completa…): se mira en cada fotograma, o la imagen quedaría achatada
    let ancho = 0, alto_ = 0; const encaja = () => { if(innerWidth === ancho && innerHeight === alto_ || !innerWidth || !innerHeight) return; ancho = innerWidth; alto_ = innerHeight; camera.aspect = ancho / alto_; camera.updateProjectionMatrix(); renderer.setSize(ancho, alto_); if(cascades?.mainFrustum) cascades.updateFrustums() }
    const frame = () =>
    {
        encaja()
        const now = performance.now(), dt = Math.max(0, Math.min((now - last) / 1000, 0.05)); last = now; elapsed += dt; tick++
        const mando = controls.read(); if(!foto) { player.update(dt, juego.antes(dt, mando), rig.yaw, rig.pitch); rig.room = valle.room; rig.update(dt, player.position, THREE.MathUtils.clamp((player.speed - 3.4) / 3, 0, 1), player.grounded ? player.speed : 0, player.character.eye)
            // en primera persona, o con la cámara pegada, el cuerpo no se dibuja: se vería la cara por dentro
            player.character.ghost(rig.blend > 0.02 || rig.first && !juego.plano.on || rig.close < 0.52); if(rig.first) player.face(rig.yaw + Math.PI) }
        else { camera.position.copy(foto.de); camera.fov = foto.fov; camera.updateProjectionMatrix(); camera.lookAt(foto.a) }
        const plano = juego.plano.on ? juego.plano : null, eye = foto ? foto.de : plano ? plano.eye : player.position; tread.update(dt, player.position, sample(player.position.x, player.position.z), player.speed)
        pradera.update(eye); grass.update(eye, camera); wind.update(dt, 0.25); sea.update(elapsed); valle.update(dt, elapsed, wind, camera)
        juego.update(foto ? 0 : dt, elapsed, mando); daylight.update(foto ? 0 : dt, player.position); scene.fog.color.copy(daylight.fogClear); updateAir(scene, daylight.hour, 0); offset.copy(day.sun.value).multiplyScalar(100); look.set(eye.x, sample(eye.x, eye.z), eye.z); if(foto) { const d = foto.a.clone().sub(foto.de).setY(0).normalize().multiplyScalar(22); look.add(d); look.y = sample(look.x, look.z) } if(juego.globos.vuelo) look.y = eye.y; sun.position.copy(look).add(offset); sun.target.position.copy(look)
        camera.updateMatrixWorld(); sky.update(camera.position); updateChunks(camera.position); { const nuevo = horizonte.update(camera.position); relieve.update(camera.position); bosque.update(camera.position); if(nuevo || bosque.sectores.size !== contados) { contados = bosque.sectores.size; for(const s of bosque.sectores.values()) if(s.mesh) s.mesh.visible = horizonte.ve(s.x, s.z, 190, s.techo) } } lugar()
        // las sombras, un fotograma sí y otro no; la cascada lejana, uno de cada cuatro
        if(sun.castShadow) { const every = quality.lod > 50 ? 1 : 2, list = cascades?.lights?.length ? cascades.lights : [sun]; list.forEach((l, i) => { const s = l.shadow; if(!s) return; s.autoUpdate = false; if(foto || tick < 8 || (tick + i) % (every << i) === 0) s.needsUpdate = true }) }
        if(revelado) revelado.render(renderer.domElement.width, renderer.domElement.height); else renderer.render(scene, camera)
        cuenta++; if(now - desde > 1000) { fps = Math.round(cuenta * 1000 / (now - desde)); adapta(); cuenta = 0; desde = now }
        if(tick % 30 === 0) hud.textContent = `${fps} fps · ${Math.round(player.position.x)}, ${Math.round(player.position.z)} · altura ${Math.round(player.position.y)} m · ${daylight.label}`
    }
    const lugar = placeVisible(scene); keepStill(renderer, scene); await paso(0.85, 'Amueblando las casas…'); await valle.load(); let v = 0.86; await juego.load(t => paso(v += 0.015, t)); marca('gente'); await paso(0.96, 'Afinando los gráficos…')
    const g = params.has('x') ? null : juego.guardado; ir(+(params.get('x') ?? g?.x ?? 0), +(params.get('z') ?? g?.z ?? 30), g?.giro); if(g) { player.teleport(g.x, g.z, g.giro, g.y); rig.yaw = g.camara; if(!params.has('h')) { daylight.hour = g.hora; daylight.apply() } } juego.globos.ir = ir; juego.entra(controls); marca('listo')
    // cámara de fotos: desde (x, z) a `alto` metros del suelo, mirando a (ax, az)
    const retrata = (x, z, alto, ax, az, aalto = 0, fov = 55) => { const y = Math.max(sample(x, z), waterAt(x, z) ?? -99) + alto; foto = { de: new THREE.Vector3(x, y, z), a: new THREE.Vector3(ax, Math.max(0, sample(ax, az)) + aalto, az), fov }; relieve.last = null; pradera.centro = null; pradera.obra = null; bosque.siembra(foto.de, true); bosque.at = null; refreshAll() }
    window.__isla = { THREE, renderer, scene, camera, player, rig, relieve, bosque, pradera, aguas, valle, juego, colliders, daylight, sample, waterAt, ir, retrata, suelta: () => { foto = null }, frame, MAPA, reloj, quality }
    document.getElementById('carga').remove(); controls.enabled = true
    if(!params.has('quieto')) renderer.setAnimationLoop(frame)
    window.__mundo = window.__isla
}
main().catch(e => { console.error(e); letrero.textContent = 'No se pudo abrir la isla: ' + (e?.message ?? e); window.__fallo = String(e?.stack ?? e) })
