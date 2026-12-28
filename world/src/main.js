import { Character } from './game/Character.js'
import { cargaPiedras } from './world/tajo.js'
import * as THREE from 'three/webgpu'
import { Fn, sin, vec3, float, mix, smoothstep, texture, positionWorld, positionView, color, transformNormalToView, normalize } from 'three/tsl'

import { Noises } from './engine/Noises.js'
import { Wind } from './engine/Wind.js'
import { Grass } from './engine/Grass.js'
import { createGrassMask } from './engine/GrassMask.js'
import { meadowData, meadowNode } from './world/meadow.js'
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
import { lampMaterials } from './world/Farolas.js'
import { buildLamps, buildSignpost } from './world/Props.js'
import { Flora } from './world/Flora.js'
import { Tunnels } from './world/Tunnels.js'
import { Highlands } from './world/Highlands.js'
import { Lands } from './world/Lands.js'
import { Prairie } from './world/Prairie.js'
import { Desert } from './world/Desert.js'
import { aridity, coldness, tunnelOf, TRAILS, PADS, sendasDelValle, loadIsland, clear } from './world/wild.js'
import { Mountains } from './world/Mountains.js'
import { prepara } from './engine/Preparar.js'
import { Bosque, alcance } from './world/Bosque.js'
import { Puentes } from './world/Puentes.js'
import { Horizon } from './world/Horizon.js'
import { Sea } from './world/Sea.js'
import { Lighthouse } from './world/Lighthouse.js'
import { orchard } from './world/Fields.js'
import { Castle } from './world/Castle.js'
import { MiniMap } from './game/MiniMap.js'
import { Vapour } from './world/Vapour.js'
import { Snow } from './world/Snow.js'
import { Weather } from './world/Weather.js'
import { installSnowCover, snow as snowfield, mapUV, lying } from './world/snowcover.js'
import { Sound } from './game/Sound.js'
import { Daylight, day } from './world/daylight.js'
import { AVENUE_CIRCLES, avenueWorld } from './world/avenue.js'
import { Train } from './world/Train.js'
import { Animals } from './world/Animals.js'
import { Toys } from './world/Toys.js'
import { Gente } from './world/gente/Gente.js'
import { Viajes } from './world/gente/Viajes.js'
import { fitTextures } from './engine/Texturas.js'
import { tread } from './engine/Tread.js'
import { keepStill, placeVisible, refreshAll } from './engine/Still.js'
import { Cloths } from './world/Cloth.js'
import { installAir, updateAir } from './world/Aire.js'
import { mirror } from './world/reflejos.js'
import { fromLibrary } from './world/materials.js'
import { Revelado } from './world/Revelado.js'
import { Farm } from './world/Farm.js'
import { Interiors } from './world/Interiors.js'
import { Street } from './world/Street.js'
import { Ground } from './world/Ground.js'
import { River } from './world/River.js'
import { SAND } from './world/coast.js'
import { Ambient } from './world/Ambient.js'
import { pass, screenUV } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { Colliders } from './game/Colliders.js'
import { Player } from './game/Player.js'
import { CameraRig } from './game/CameraRig.js'
import { Controls } from './game/Controls.js'
import { UI } from './game/UI.js'
import { Cuenta } from './game/Cuenta.js'
import { Charla } from './game/Charla.js'
import { Ropa } from './game/Ropa.js'
import { Armario } from './game/Armario.js'
import { Crecer } from './world/Crecer.js'
import { Figurantes } from './world/Figurantes.js'
import { Sucesos } from './world/Sucesos.js'
import { Secretos } from './world/Secretos.js'
import { Encargos } from './game/Encargos.js'
import { Caza } from './game/Caza.js'
import { Fieras } from './world/Fieras.js'
import { Montura } from './game/Montura.js'
import { Vida } from './game/Vida.js'
import { Paneles } from './game/Paneles.js'
import { Trabajos } from './world/Trabajos.js'
import { Peones } from './world/gente/Peones.js'
import { Ferrocarril } from './world/Ferrocarril.js'
import { Caminos } from './world/Caminos.js'
import { Cultivos } from './world/Cultivos.js'
import { Campamentos } from './world/Campamentos.js'
import { Talleres } from './world/Talleres.js'
import { PISTAS } from './world/gran.js'
import { Minas, Panos } from './world/Minas.js'
import { Manos } from './game/Manos.js'
import { gestos } from './game/gestos.js'
import { COSA } from './game/Vida.js'
import { Baules } from './world/Baules.js'
import { detectQuality, saveQuality, PRESETS } from './game/Quality.js'
import { Rescate, alivio, sinAlivio } from './game/Rescate.js'
import { SPAWN, CABIN, STATION, PARCELAS, TALLERES, PATIO_TALLERES } from './config.js'
import { Tierras } from './world/Tierras.js'
import { Portfolio } from './game/Portfolio.js'
import { cuadroDelante } from './world/CasaSanti.js'
import { City, CITY_TREES } from './world/City.js'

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
        onQuality: (id) => { sinAlivio(); applyQuality(PRESETS[id]) },
    })

    // ── Renderer (WebGPU con respaldo automático a WebGL2)
    setProgress(0.05, 'Iniciando gráficos…')
    Character.suave = quality.effects
    const renderer = new THREE.WebGPURenderer({ canvas, antialias: quality.id !== 'low', forceWebGL: params.has('webgl') })
    await renderer.init()
    const rescate = new Rescate(); rescate.watch(renderer, { onTired: () => saveQuality('low') }); fitTextures(renderer, +(params.get('tex') ?? quality.textures * alivio())) // antes de subir ninguna
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.pixelRatio))
    renderer.setSize(innerWidth, innerHeight)

    const scene = new THREE.Scene(); mirror.on = quality.effects
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3600)
    const horizon = new THREE.Color('#e8c9a6')
    scene.fog = new THREE.Fog(horizon, 240, 1500); installAir(scene)

    // ── Ruido y viento: los del portfolio antiguo
    setProgress(0.15, 'Generando viento…')
    const noises = new Noises(renderer)
    const wind = new Wind(noises)
    installSnowCover(noises) // antes de crear ningún material
    const weather = new Weather()

    // ── Luz
    const sunDirection = new THREE.Vector3(-0.72, 0.46, 0.38).normalize()
    const hemi = new THREE.HemisphereLight('#a9bff0', '#6a6438', 0.45)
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
    await loadIsland(`${import.meta.env.BASE_URL}terrain/isla.bin`)
    const shapes = buildShapes(sendasDelValle())
    const lotShapes = PARCELAS.map(p => ({ type: 'circle', x: p.x, z: p.z, r: 6.4, soft: 1.6, strength: 0.94 })) // parcelas en venta: tierra pelada
    for(const p of TALLERES) lotShapes.push({ type: 'circle', x: p.x, z: p.z, r: 8.6, soft: 2.2, strength: 0.94 }); lotShapes.push({ type: 'circle', ...PATIO_TALLERES, r: 9, soft: 2.5, strength: 0.94 })
    const mask = createGrassMask([...shapes, ...lotShapes])

    await document.fonts.load('84px Rye').catch(() => {}) // la letra de los carteles del tren
    setProgress(0.35, 'Cargando modelos…')
    await lodReady
    const assets = await loadAssets(v => setProgress(0.35 + v * 0.2, 'Cargando modelos…'))

    scene.environment = assets.environment
    scene.environmentIntensity = 0.55
    new Ground({ scene, noises, mask })

    // la hierba asoma por la nieve hasta que queda enterrada
    const buried = (p) => float(1).sub(smoothstep(0.02, 0.5, lying(p, snowfield.map.sample(mapUV(p)).level(0))).mul(0.62))
    const meadow = meadowData()
    const grass = new Grass({ scene, noises, wind, mask, snow: buried, land: meadowNode(meadow), subdivisions: quality.grass })

    const sky = new Sky({ scene, noises, sunDirection })
    sun.colorNode = day.shine.mul(3.6).mul(sky.shade()) // day.shine es el color del sol por su fuerza
    sky.horizon.set('#f0c49a'); sky.zenith.set('#4a6fb0')

    // ── Objetos del mundo
    setProgress(0.6, 'Creando árboles y flores…')
    const colliders = new Colliders()
    const interiors = new Interiors({ scene, colliders, assets, sun, noises })
    const vapour = new Vapour({ scene, noises, count: quality.vapour })
    const street = new Street({ scene, colliders, assets, interiors, vapour })
    const vegetation = new Vegetation({ scene, wind, shapes, colliders, quality, assets, planted: [...street.trees, ...CITY_TREES, ...orchard()] })

    setProgress(0.65, 'Construyendo la cabaña…')
    const zone = CABIN
    const cabin = new Cabin({ scene, x: zone.x, z: zone.z, colliders, assets, interiors, vapour })
    const flora = new Flora({ scene, wind, shapes: [...shapes, ...lotShapes], quality, colliders, bark: fromLibrary('bark_oak') })
    const horizonte = new Horizon({ scene, map: assets.treeline, noises }), mountains = new Mountains({ scene, material: horizonte.material, cover: meadow.cover })
    const sea = new Sea({ scene, noises, colliders, sunDirection, assets })
    const lighthouse = new Lighthouse({ scene, colliders, assets })
    const river = new River({ scene, colliders, assets, noises, sunDirection, wind, mask, detail: quality.vapour })
    new Farm({ scene, colliders, assets })
    const ambient = new Ambient({ scene })

    // ── Revelado de imagen: resplandor, viñeta y color. En calidad baja se dibuja sin efectos.
    const revelado = new Revelado({ renderer, scene, camera, quality: quality.effects ? quality : PRESETS.medium }), post = revelado.post
    const lampPosts = buildLamps({ scene, colliders })
    buildSignpost({ scene, colliders })
    const village = new Village({ scene, colliders, assets, interiors, vapour })
    const railway = new Railway({ scene, colliders, assets })
    const tunnels = new Tunnels({ scene, colliders, assets, noises }), highlands = new Highlands({ scene, colliders, assets, vegetation, vapour, interiors })
    const prairie = new Prairie({ scene, wind, quality, sunDirection, environment: assets.environment }), desert = new Desert({ scene, colliders, assets, wind, vapour, interiors, skin: horizonte.material })
    const puentes = new Puentes({ scene, colliders })
    const bosque = new Bosque({ scene, colliders, assets, vegetation, highlands, prairie, desert })
    new Fields({ scene, colliders, wind, assets })
    const lands = new Lands({ scene, colliders, assets, vapour, vegetation, noises, interiors })
    const castle = new Castle({ scene, colliders, assets, noises, interiors })

    // ── Personaje, cámara, controles
    setProgress(0.78, 'Despertando al personaje…')
    const player = new Player({ scene, colliders, model: assets.hero })
    player.river = river; player.puentes = puentes
    player.interiors = interiors; player.lighthouse = lighthouse; player.railway = railway
    player.teleport(SPAWN.x, SPAWN.z, Math.PI)
    const cameraRig = new CameraRig(camera)
    cameraRig.obstacles = colliders.boxes; cameraRig.blocks = [p => lighthouse.blocks(p), p => tunnels.blocks(p, player.position)]

    const animals = new Animals({ scene, colliders, player }), cloths = new Cloths({ scene, colliders })
    const train = new Train({ scene, colliders, vapour, railway })
    const snow = new Snow({ scene, renderer, noises, quality, weather, vapour, track: [...train.lines.map(l => l.track), ...PISTAS] })
    player.snow = snow; animals.snow = snow; train.interiors = interiors; interiors.train = train; Object.assign(snow, { puentes, interiors, river, train, lighthouse, railway })
    player.lands = lands; player.onDeep = () => { if(elapsed - (state.deep ?? -99) > 25) { state.deep = elapsed; ui.toast('Mar abierto: mejor volver hacia la costa') } }
    player.train = train; player.camera = camera
    const toys = new Toys({ scene, colliders, assets, player })
    const gente = new Gente({ scene, colliders, player, interiors, train, vapour, lamps: lampPosts }); gente.weather = weather
    train.onArrive = (name) => { if(train.rider) ui.toast(`Parada: ${name}`); sound.whistle(); train.whistle() }
    train.station.onDoor = () => sound.door()
    train.onDepart = (name) => { sound.whistle(); train.whistle(); if(train.rider) ui.toast(`Próxima parada: ${name}`) }
    // Iron Bay, la ciudad
    const city = new City({ scene, colliders, assets, interiors, vapour, railway }); city.animals = animals
    const viajes = gente.viajes = new Viajes({ gente, train, animals, colliders, player, scene, port: () => city.port })
    // farolas del pueblo, de la Calle Mayor y de la estación
    const lampSpots = [...tunnels.lamps, ...highlands.lamps, ...desert.lamps, ...lands.lamps, ...lampPosts, ...railway.stops.lamps(), ...castle.lamps, ...city.lamps, ...AVENUE_CIRCLES.filter(([x, , r]) => r === 0.24 && Math.abs(Math.abs(x) - 3.74) < 0.01).map(([x, z]) => ({ ...avenueWorld(x - Math.sign(x) * 0.6, z), y: 2.75 })), ...[[-24, 3], [-12, 3], [0, 3], [12, 3], [24, 3], [-18, 18.6], [0, 18.6], [18, 18.6], [-5.4, -11.6], [5.4, -11.6]].map(([x, z]) => ({ x: STATION.x + x, y: 4.2, z: STATION.z + z }))]
    const daylight = new Daylight({ scene, renderer, sun, hemi, fill, front, sky, lamps: lampSpots, count: quality.lamps })
    Object.assign(city, { daylight, rig: cameraRig, onStop: name => ui.toast(`Tranvía: ${name}`), onBell: d => sound.tram(d) }); player.city = city; train.central = city
    daylight.glow(lampMaterials().flame, 0.8, 3); daylight.glow(lampMaterials().glass, 0.02, 0.4)
    daylight.glow(castle.glow, 0.15, 1.6); daylight.glow(castle.flame, 1.2, 4)
    // ropa: lo que lleva puesto, el armario para cambiarse y los baúles donde aparece
    const ropa = new Ropa({ character: player.character, model: assets.ropa }), baules = new Baules({ scene, colliders, player })
    const armario = new Armario({ ropa, player, cameraRig, ui, canvas })
    armario.onRestore = () => baules.settle(armario.tengo); armario.onRestore(); ui.onCloset = () => armario.close()
    const portfolio = new Portfolio({ ui }); ui.onMap = () => map.toggle(); ui.onPortfolio = () => portfolio.close()
    const map = new MiniMap({ ui })
    // ganarse la vida: trabajos, tiendas, peones y el cuerpo (hambre, cansancio, frío y calor)
    const vida = new Vida(), panos = new Panos(), manos = new Manos({ scene, character: player.character }), minas = new Minas({ scene, colliders, player, vapour, noises, daylight, vida, panos }), trabajos = new Trabajos({ scene, colliders, player, vida, vapour, minas, panos, manos, noises }), peones = gente.hired = new Peones({ gente, trabajos, vida, player })
    // si a una obra le llega el material con cuentagotas, el mismo aviso no se repite a cada rato
    const said = new Map(), notice = (text) => { const now = performance.now(); if(now - (said.get(text) ?? -1e9) < 120000) return; said.set(text, now); if(said.size > 60) said.delete(said.keys().next().value); ui.toast(text) }
    const tierras = peones.tierras = trabajos.tierras = new Tierras({ scene, colliders, player, vida, trabajos, gente, baules }); tierras.onPay = notice
    const ferro = train.gran = peones.ferro = trabajos.ferro = tierras.ferro = new Ferrocarril({ scene, colliders, player, vida, railway, gente, trabajos, tierras, noise: noises.perlin }); ferro.onPay = notice; trabajos.gente = gente; if(snow.rails) snow.rails.gran = ferro
    const caminos = player.caminos = peones.caminos = trabajos.caminos = new Caminos({ renderer, scene, colliders, player, vida, railway, ferro, river, puentes, lands, gente, noise: noises.perlin }); snow.caminos = caminos; caminos.highlands = highlands; caminos.onPay = notice; caminos.dense = quality.id !== 'low'
    const talleres = peones.talleres = trabajos.talleres = new Talleres({ scene, colliders, player, vida, gente, trabajos, tierras, vapour }); talleres.onPay = notice
    const campamentos = peones.campamentos = trabajos.campamentos = caminos.campamentos = ferro.campamentos = new Campamentos({ scene, colliders, player, vida, gente, viajes, animals, port: () => city.port, trabajos, caminos, ferro, tierras, vapour, bosque, noise: noises.perlin, camera }); campamentos.onPay = notice
    const cultivos = peones.cultivos = trabajos.cultivos = caminos.cultivos = new Cultivos({ scene, colliders, player, vida, gente, viajes, animals, trabajos, tierras, ferro, bosque, wind, noise: noises.perlin, camera }); cultivos.onPay = notice
    const paneles = new Paneles({ vida, ui, armario, peones, tierras }); paneles.cultivos = cultivos; Object.assign(paneles, { ferroc: ferro, caminos, talleres }); ui.onPanel = () => paneles.close(); vida.changed = () => { if(paneles.isOpen) paneles.draw() }
    const jobs = { shop: (shop) => paneles.open({ kind: 'tienda', shop }), view: (v) => { if(v.kind === 'casa') sound.chest(); paneles.open(v) } }
    peones.onPay = notice; trabajos.onFind = (text) => ui.toast(text); trabajos.onGain = (id, n) => { paneles.gain(id, n); if(id === 'oro') sound.gleam() }; trabajos.onStrike = (kind, at, vein) => sound.strike(kind, vein); paneles.onPlant = () => minas.plant()
    vida.onEat = (id) => trabajos.consume(id, 'cafe'); cameraRig.blocks.push(p => minas.blocks(p, player.position))
    const sound = new Sound({ shapes })
    player.sound = (kind) => sound.body(kind)
    const montura = new Montura({ animals, player, vida, colliders, vapour, sound, ui, gente }); montura.onCuidar = () => paneles.open({ kind: 'caballo' }); montura.onNews = () => account.save(); paneles.montura = montura
    const caza = new Caza({ scene, player, camera, cameraRig, animals, vida, vapour, sound, ui, gente, colliders, trabajos, paneles, snow, manos }), fieras = new Fieras({ animals, player, gente, caza, montura, trabajos, ui, sound, vida, interiors })
    baules.onOpen = (b) => { sound.chest(); armario.find(b.da); account.save() }; armario.onChange = () => account.save()
    toys.onKnock = (kind, force) => sound.knock(kind, force)
    peones.onPico = (d) => sound.knock('metal', 0.4 / (1 + d * 0.2)); campamentos.onBeat = caminos.onBeat = talleres.onBeat = (d) => sound.knock('metal', 0.5 / (1 + d * 0.12)); talleres.onNews = () => account.save()
    ferro.onBeat = (d) => sound.knock('metal', 0.55 / (1 + d * 0.12)); ferro.onNews = (kind) => { if(kind === 'tramo') { sound.whistle(); account.save() } }; ferro.onEnd = () => setTimeout(() => paneles.open({ kind: 'ferro' }), 2500)
    train.onDoor = lighthouse.onDoor = () => { if(sound.ready) sound.door() }
    // al caer se levanta polvo (en el agua ya salpica el río)
    player.onLand = (impact, at) =>
    {
        if(impact < 3.5 || river.wading(at) > 0.05 || interiors.current || player.aboard || at.y > 26) return
        for(let k = 0, n = Math.min(12, 3 + impact); k < n; k++) { const a = k / n * 6.28 + Math.random(), v = 0.5 + impact * 0.09; vapour.emit(at.x + Math.cos(a) * 0.14, at.y + 0.06, at.z + Math.sin(a) * 0.14, Math.cos(a) * v, 0.35 + Math.random() * 0.3, Math.sin(a) * v, { life: 0.9, size: 0.14, grow: 3.2, alpha: Math.min(0.3, 0.05 + impact * 0.022), tone: 0.62, drag: 2.6, rise: 0.12, fade: 1.6, soft: true }) }
    }
    // la primera vez que se está ante algo saltable o escalable, se dice cómo
    const hints = new Set(), hint = (key, text) => { if(!hints.has(key)) { hints.add(key); ui.toast(text) } }
    ui.setSound(sound.on)
    ui.onSound = () => ui.setSound(sound.toggle())
    const state = { mode: 'welcome' }

    const controls = new Controls({
        canvas, cameraRig,
        onInteract: () =>
        {
            if(ui.isOpen || state.mode !== 'play') return
            if(trabajos.work) return trabajos.stop()
            const cuadro = !player.seat && !toys.held && !player.busy ? cuadroDelante(player) : null; if(cuadro) return portfolio.open(cuadro.id)
            if(!toys.held && !player.seat && gente.near && !player.busy) { if(gente.near.figurante) { gente.near.habla?.(); return } if(ui.openTalk()) charla.open(gente.near); return }
            if(!toys.held && baules.interact()) return
            const jaco = !toys.held ? hacer() : null; if(jaco) return jaco.run()
            const act = !toys.held && !player.seat && !player.busy ? trabajos.action(jobs) : null; if(act) return act.run()
            if(!toys.held && player.interact()) return
            toys.interact()
        },
        onMenu: () => ui.toggleMenu(),
        onTime: () => { daylight.skip(3); ui.toast('Pasan las horas…') },
        onSound: () => ui.onSound(),
        onMap: () => map.toggle(),
        onBag: () => { if(state.mode === 'play') paneles.toggle({ kind: 'mochila' }) },
        onEat: () => { if(state.mode !== 'play' || ui.isOpen) return; const what = vida.bite(); ui.toast(what ? `${COSA[what].nombre}: mucho mejor` : 'No llevas nada de comer') },
        onLantern: () => { if(state.mode === 'play' && !ui.isOpen) { const why = minas.plant(); if(why) ui.toast(why) } },
        onAim: (on) => { if(on && (state.mode !== 'play' || ui.isOpen)) return false; return caza.apunta(on) },
        onFire: () => caza.dispara(),
        onWhistle: () => { if(state.mode === 'play' && !ui.isOpen) montura.silba() },
        onCloset: () => { if(state.mode === 'play' && !player.lying) armario.toggle() },
        onSleep: () =>
        {
            if(state.mode !== 'play' || ui.isOpen) return
            if(cultivos.marca) return cultivos.deja()
            if(player.seat?.bed) return sleep()
            const cuida = montura.action()?.otro; if(cuida) return cuida.run()
            if(trabajos.fireAt(player.position)) return rest()
            const shop = talleres.here(player.position); if(shop) { trabajos.stop(); return paneles.open({ kind: 'taller', taller: shop }) }
            const site = trabajos.siteAt(player.position); if(site) { trabajos.stop(); paneles.open({ kind: 'tajo', site }) }
        },
        onWeather: () => { ui.toast(weather.next()); ui.setWeather(weather.kind) },
        onEscape: () => { if(state.mode === 'play') ui.escape() },
    })

    addEventListener('keydown', (e) => { if(!e.repeat && paneles.isOpen && (e.code === 'KeyI' || e.code === 'Tab')) { e.preventDefault(); e.stopImmediatePropagation(); paneles.close() } }, true)
    ui.onWeather = (id) => { weather.set(id); ui.setWeather(id) }
    ui.onOverlay = (open) =>
    {
        controls.enabled = !open && state.mode === 'play'
        if(open) { controls.releasePointer(); ui.showPrompt(null); account.save() }
    }

    // ── Dormir: se tumba, se cierran los ojos y pasan las horas; de noche, hasta las siete y media; de día, una siesta
    const night = () => daylight.hour > 18.5 || daylight.hour < 6
    let undressed = null
    player.onRise = () => { if(undressed) { ropa.wear(undressed); undressed = null } document.getElementById('sueno').classList.remove('on'); if(!armario.isOpen) cameraRig.focus = null }
    async function sleep()
    {
        if(ui.isOpen || state.mode !== 'play' || !player.seat?.bed || player.lying) return
        const own = tierras.home(player.position), rented = own && vida.parcelas[own.id][4]; if(rented) return ui.toast('La tienes alquilada: aquí duerme otra persona')
        const late = night(), veil = document.getElementById('sueno'), rest = ms => new Promise(r => setTimeout(r, ms)), was = ropa.puesto
        player.lie(); undressed = was; ropa.wear({ ...was, cabeza: null, cuello: null, abrigo: null, mochila: null, zahones: null })
        const bed = player.lying
        {
            // la cámara mira a la cama desde los pies, sin salirse del cuarto
            const { x, y, z, rot } = bed.bed, side = Math.sign(Math.sin(bed.yaw - rot)) || 1, c = Math.cos(rot), n = Math.sin(rot), look = new THREE.Vector3(x - n * 0.25, y + 0.15, z - c * 0.25), from = look.clone().setY(y + 0.9), at = new THREE.Vector3(x + n * 1.7 + c * side * 1.5, y + 1.25, z + c * 1.7 - n * side * 1.5)
            if(cameraRig.room) cameraRig.confine(from, at); cameraRig.focus = { position: at, lookAt: look, fov: 56, pace: 2.4 }
        }
        await rest(2400); if(player.lying !== bed) return
        veil.classList.add('on'); await rest(1900); if(player.lying !== bed) return
        daylight.target = null; daylight.hour = late ? 7.5 : (daylight.hour + 2.5) % 24; daylight.apply(); player.steady = 0
        vida.energia = Math.min(100, vida.energia + (late ? 100 : 45)); vida.salud = Math.min(100, vida.salud + (late ? 50 : 15)); vida.comida = Math.max(10, vida.comida - (late ? 18 : 6)); if(late) vida.frio = vida.calor = 0
        await rest(900); veil.classList.remove('on'); if(own) vida.salud = 100; ui.toast(own ? late ? 'En casa se duerme mejor que en ningún sitio' : 'Una siesta en tu cama' : late ? 'Buenos días' : 'Una siesta de las buenas'); account.save()
    }

    // junto al fuego del campamento: un rato de descanso
    function rest()
    {
        daylight.skip(2); vida.energia = Math.min(100, vida.energia + 55); vida.salud = Math.min(100, vida.salud + 20); vida.frio = 0
        ui.toast('Descansas junto al fuego')
    }
    // sin salud se cae redondo, allí mismo: duerme unas horas y pierde algo de dinero
    let fainted = false
    async function faint()
    {
        fainted = true; trabajos.stop(); paneles.close(); charla.close(); const veil = document.getElementById('sueno'), lost = Math.floor(vida.dinero * 0.2)
        controls.enabled = false; veil.classList.add('on'); await new Promise(r => setTimeout(r, 2200))
        daylight.skip(5); vida.dinero -= lost; vida.salud = 45; vida.energia = 55; vida.comida = Math.max(vida.comida, 35); vida.frio = vida.calor = 20
        await new Promise(r => setTimeout(r, 1800)); veil.classList.remove('on'); controls.enabled = !ui.isOpen; fainted = false
        ui.toast(lost ? `Te desmayaste. Te han desaparecido ${lost} $` : 'Te desmayaste'); account.save()
    }
    // ── Cuenta: guarda el sitio donde está el jugador para seguir ahí la próxima vez
    let world = null // se cumple cuando hay casas y tren: sin ellos no hay suelo en el que dejarlo
    const placeNow = () =>
    {
        if(state.mode !== 'play' || player.action || player.wall || player.montura?.salvaje || !player.seat && !player.grounded && !player.swimming) return null
        // sentado, se guarda el hueco de delante del asiento
        const seat = player.seat && (train.follow(player.seat) ?? player.seat), k = seat ? seat.ahead ?? 0.5 : 0
        const p = player.montura ? { ...player.montura.junto() } : seat ? { ...(seat.exit ?? { x: seat.x + Math.sin(seat.rot) * k, z: seat.z + Math.cos(seat.rot) * k }), y: player.position.y } : player.position, c = train.aboard(player.position)
        const place = { x: p.x, y: p.y, z: p.z, giro: player.heading % (Math.PI * 2), camara: cameraRig.yaw % (Math.PI * 2) }
        if(c) { const [x, z] = train.local(c, p.x, p.z); place.tren = { linea: train.line.id, s: train.s, coche: c, x, z, giro: (player.heading - train.boxes[c].rot) % (Math.PI * 2) } }
        place.ropa = armario.data(); place.vida = vida.data(); return place
    }
    function goTo({ x, y, z, giro, camara, tren, ropa: worn, vida: how })
    {
        armario.restore(worn); vida.restore(how); montura.trae(); encargos.listo = null; crecer.rehaz(); peones.sync(); if(train.ready && !train.cur.m) train.assign(player.position) // el tren que se tenía delante puede ser de una vía que en esta partida no está
        if(minas.active) minas.reload()
        if(tren)
        {
            // el tren vuelve a donde iba y el jugador, a su coche
            train.resume(tren.s, tren.linea)
            const w = train.world(tren.coche, THREE.MathUtils.clamp(tren.x, -8, 8), THREE.MathUtils.clamp(tren.z, -1.1, 1.1)), turn = train.boxes[tren.coche].rot + tren.giro
            camara += turn - giro; giro = turn; x = w.x; z = w.z; y = 1.5
        }
        player.teleport(x, z, giro, y)
        cameraRig.yaw = camara; cameraRig.pitch = 0.3; cameraRig.snap = true
    }
    const charla = new Charla({ gente, player, camera, cameraRig, weather, ui }); charla.world = { vida, armario, tierras, trabajos, baules }; charla.onClose = () => ui.closeTalk(); charla.onSay = (t, p) => sound.murmur(t, p.sexo); ui.onHush = () => charla.close()
    // lo que pasa en el mundo aparte de los vecinos: encargos, sorpresas por el camino, bandidos y secretos
    const figurantes = new Figurantes({ gente, player, colliders }), sucesos = new Sucesos({ scene, colliders, player, gente, viajes, figurantes, charla, caza, montura, vida, ui, sound, trabajos, paneles, animals, port: () => city.port, vapour, fieras, interiors, bosque }), secretos = new Secretos({ scene, player, vida, animals, caza, fieras, montura, ui, sound, paneles, minas, vapour, sucesos, colliders, trabajos }), encargos = new Encargos({ gente, player, vida, charla, sucesos, figurantes, montura, animals, trabajos, viajes, ui, paneles, sound, caza, fieras, secretos })
    sucesos.train = train
    const crecer = paneles.crecer = new Crecer({ scene, player, vida, gente, ferro, trabajos, tierras, figurantes, charla, colliders, ui, sucesos }); crecer.onNews = notice
    paneles.plano = (i) => map.tesoro(secretos, i); encargos.onGuarda = secretos.onGuarda = sucesos.onHecho = () => account.save(); encargos.onPremio = (id) => armario.find(id); const hacer = () => fieras.action() ?? sucesos.action() ?? secretos.action() ?? encargos.action() ?? caza.action() ?? montura.action()
    const account = new Cuenta({ where: placeNow, onMines: (d) => { vida.mine(d); if(minas.active) minas.reload() }, onPeople: (d) => { charla.merge(d); if(gente.ready) charla.resume() }, onEnter: async (place) => { await world; goTo(place); ui.closeMenu(); ui.toast('Sigues donde lo dejaste') }, onLost: () => ui.toast('Vuelve a entrar en tu cuenta para guardar tu sitio') })

    // Resolución adaptable: si el equipo no llega, se dibuja con menos píxeles; si va sobrado, se recupera
    let resolution = quality.scale, frames = 0, spent = 0, lowered = -99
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
        // tras bajar se espera un rato antes de volver a subir: cambiar de tamaño a cada momento gasta memoria de la gráfica
        if(fps < 28) lowered = elapsed
        const next = fps < 28 ? Math.max(0.6, resolution - 0.1) : fps > 50 && elapsed - lowered > 30 ? Math.min(quality.scale, resolution + 0.1) : resolution
        if(Math.abs(next - resolution) > 0.01) { resolution = next; applyResolution() }
    }

    function applyQuality(q)
    {
        quality = q
        saveQuality(q.id)
        resolution = q.scale
        applyResolution(); refreshAll()
        alcance(q); bosque.at = null; revelado.crisp.value = q.crisp ?? 0.4
        reach.near = q.near; reach.lod = q.lod; reach.rooms = q.rooms; reach.shadow = q.reach; reach.shadows = q.shadows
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
        gente.crowd.fino = 11 + q.lod * 0.16; gente.crowd.detail = q.textures && q.lod > 50 ? 2048 : 1024; gente.most = { low: 22, medium: 32, high: 44, ultra: 52 }[q.id] ?? 32
        ui.setQuality(q.id)
        if(cabin.lanternLight) cabin.lanternLight.visible = q.lights
    }

    async function enter()
    {
        if(sound.on) sound.start()
        const back = rescate.back, place = back?.sitio ?? account.place
        if(place) { ui.setWaiting('Volviendo a tu sitio…'); await world; goTo(place) }
        // detrás de la bienvenida se monta lo que rodea al jugador: gente, muebles, hierba
        ui.setWaiting('Entrando…'); state.mode = 'play'; dentro = elapsed; gente.prisa = gente.crowd.prisa = true
        const since = performance.now(); while(performance.now() - since < 6000) { await new Promise(r => setTimeout(r, 100)); if(performance.now() - since > 1200 && gente.asentada()) break }
        gente.prisa = gente.crowd.prisa = false; dentro = elapsed
        account.play()
        ui.hideWelcome()
        controls.enabled = true
        cameraRig.snap = !!place
        if(back)
        {
            daylight.hour = back.hora ?? daylight.hour; cameraRig.pitch = back.alto ?? 0.3; if(back.ojos) cameraRig.toggle(true); rescate.done()
            // tras recargar, el sonido espera a que se toque algo
            for(const e of ['keydown', 'pointerdown']) addEventListener(e, () => sound.ctx?.resume(), { once: true })
        }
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

    snow.capture(player.position, 0) // deja compilada la cámara cenital para que la primera nevada no dé un tirón
    rescate.save = () =>
    {
        if(state.mode !== 'play') return null
        vida.save(); account.save(); const p = player.position
        const sitio = placeNow() ?? { x: p.x, y: p.y, z: p.z, giro: player.heading, camara: cameraRig.yaw, ropa: armario.data(), vida: vida.data() }
        return { sitio, hora: daylight.hour, alto: cameraRig.pitch, ojos: cameraRig.first }
    }
    // ── Se carga el mundo entero antes de dejar entrar, y luego se dibuja una pieza de cada clase para que nada dé tirones al aparecer
    const etapas = 9; let etapa = 0
    const step = (label, job) => async () => { setProgress(0.55 + 0.25 * etapa++ / etapas, label); await new Promise(r => setTimeout(r, 0)); try { return await job() } catch(e) { console.warn(label, e); if(job === muebles) interiors.failed = true } }
    const muebles = () => interiors.load()
    world = step('Amueblando las casas…', muebles)().then(step('Enganchando los trenes…', () => train.load())).then(step('Levantando la ciudad…', () => city.load()))
    const resto = world.then(step('Soltando a los animales…', () => animals.load().then(() => { montura.prepara(); fieras.prepara(); encargos.prepara(); secretos.prepara(); return caza.load() }))).then(step('Repartiendo herramientas…', async () => { await toys.load(); await trabajos.build(); await gestos(player.character) }))
        .then(step('Despertando a los vecinos…', async () =>
        {
            gente.prisa = true; await gente.load(); for(const [name, piece] of [['pico', 'pico'], ['azada', 'azada'], ['caña', 'cana']]) gente.tools.adopt(name, trabajos.piece(piece)); tierras.build(); peones.sync()
            charla.resume(); charla.onSave = (d) => account.people(d)
        }))
        .then(step('Vistiendo a los vecinos…', () => gente.prepara())).then(step('Preparando las obras…', async () => { await ferro.load().catch(e => console.warn('ferrocarril', e)); await cargaPiedras().catch(() => {}); await talleres.load(trabajos.flame, noises.perlin); caminos.sync(); await viajes.prepara() }))
    const dibuja = () => { if(quality.effects) revelado.render(renderer.domElement.width, renderer.domElement.height); else renderer.render(scene, camera) }
    let cargado = false, dentro = -99
    const preparado = resto.then(async () =>
    {
        cameraRig.update(1, player.position); camera.updateMatrixWorld()
        const r = await prepara({ renderer, scene, cerca: account.place ?? player.position, draw: () => { const list = cascades?.lights?.length ? cascades.lights : [sun]; for(const l of list) if(l.shadow) l.shadow.needsUpdate = true; dibuja() }, paso: v => setProgress(0.8 + v * 0.2, 'Afinando los gráficos…') })
        refreshAll(); return r
    }).catch(e => console.warn('preparar', e)).then(r => { cargado = true; last = performance.now(); setProgress(1, 'Listo'); ui.setReady(); if(rescate.back) enter(); return r })

    // ── Bucle principal
    let last = performance.now()
    let saveClock = 0, elapsed = 0, hintClock = 0, boardClock = 0, tick = 0
    const sunOffset = new THREE.Vector3(), fromLight = new THREE.Quaternion(), toLight = new THREE.Quaternion(), aim = new THREE.Matrix4(), origin = new THREE.Vector3(), upward = new THREE.Vector3(0, 1, 0)
    let aimed = -1
    const aimSun = () =>
    {
        if(aimed === daylight.version) return
        aimed = daylight.version
        sunOffset.copy(day.sun.value).multiplyScalar(80)
        fromLight.setFromRotationMatrix(aim.lookAt(day.sun.value, origin, upward)); toLight.copy(fromLight).invert()
    }
    const shadowFocus = new THREE.Vector3()

    const frame = () =>
    {
        if(!cargado) return // mientras carga no se dibuja: así acaba antes
        const now = performance.now()
        if(state.mode === 'play' && !document.hidden && elapsed - dentro > 15) adapt(Math.min((now - last) / 1000, 0.25))
        const dt = Math.max(0, Math.min((now - last) / 1000, 0.05))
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
            grass.update({ x: zone.x, z: zone.z + 6 }, camera)
            vegetation.update({ x: zone.x, z: zone.z + 6 })
        }
        else
        {
            const input = controls.read()
            trabajos.update(dt, Math.hypot(input.x, input.y) > 0.2 || input.jump)
            train.update(dt, elapsed, player, wind, cameraRig)
            player.update(dt, ui.isOpen ? { x: 0, y: 0, run: false, jump: false, hold: false } : input, cameraRig.yaw, cameraRig.pitch)
            manos.update(dt); toys.update(dt, player, train)
            if((hintClock += dt) > 0.4 && !ui.isOpen && !player.busy)
            {
                hintClock = 0
                const jump = controls.isTouch ? 'Saltar' : 'Espacio', ahead = player.speed < 2.5 && player.grounded && !player.aboard ? player.probe(Math.sin(player.heading), Math.cos(player.heading), 0.8) : null
                if(ahead && ahead.top < Infinity && ahead.top - player.position.y > 0.75) { if(ahead.top - player.position.y < 1.4) hint('valla', `${jump}: pasar por encima · corriendo se salta sola`); else hint('muro', `${jump}: trepar`) }
                if(baules.list.some(b => !b.done && Math.hypot(b.x - player.position.x, b.z - player.position.z) < 26)) hint('baul', 'Donde hay luciérnagas dando vueltas hay un baúl con ropa')
                if(player.swimming) hint('nadar', `${controls.isTouch ? 'Correr' : 'Mayúsculas'}: nadar más deprisa · ${jump} junto a un muelle: subir`)
                if(ferro.ready && !ferro.units.length && (vida.dinero >= 250 || ferro.boards.some(b => Math.hypot(b.x - player.position.x, b.z - player.position.z) < 40))) hint('ferro', 'Puedes construir el Gran Ferrocarril: abre la mochila (I) y mira en Obras')
                if(train.aboard(player.position)) hint('tren', 'Estás a bordo: pasea por los coches o siéntate')
            }
            tread.update(dt, player.position, player.terrain(player.position.x, player.position.z), player.speed)
            cameraRig.room = train.room(player.position) ?? city.tram?.room(player.position) ?? lighthouse.room(player.position) ?? interiors.current?.room ?? train.station.room
            { const w = player.character.warmth; w.value += ((cameraRig.room ? 0.12 + day.night.value * 0.5 : armario.isOpen ? day.night.value * 0.45 : 0) - w.value) * Math.min(1, dt * 4) }
            baules.update(dt, elapsed); armario.update(dt, camera)
            cameraRig.update(dt, player.position, THREE.MathUtils.clamp((player.speed - 3.4) / 3, 0, 1), player.grounded ? player.speed : 0, player.character.eye)
            charla.frame(dt)
            player.character.ghost(cameraRig.blend > 0.55 || (!cameraRig.focus && cameraRig.close < 0.52))
            if(cameraRig.first) player.face(cameraRig.yaw + Math.PI)
            grass.update(player.position, camera)
            vegetation.update(player.position); desert.update(dt, elapsed, wind, player); lands.update(dt, elapsed, wind)
            vegetation.motes.visible = quality.motes && player.position.y < 5


            // en el andén, lo que falta para el próximo tren
            if((boardClock += dt) > 0.5)
            {
                boardClock = 0; const p = player.position, list = !ui.isOpen && !train.aboard(p) && train.ready && train.platform(p.x, p.z) != null ? train.arrivals(p) : []
                ui.board(list.length ? list : null)
            }
            account.update(dt)
            if(!ui.isOpen && !document.hidden && !fainted)
            {
                const seat = player.seat, indoors = !!cameraRig.room || !!interiors.current
                vida.tick(dt, trabajos.climate({ weather, hour: daylight.hour, indoors, puesto: armario.puesto }), { rest: trabajos.fireAt(player.position) ? 'fuego' : seat ? 'sentado' : null, running: input.run && player.speed > 4 && !player.montura })
                peones.clockTo(daylight.hour); player.weary = vida.floja
                const warn = vida.warning(elapsed); if(warn) ui.toast(warn)
                if(vida.salud <= 0) faint()
            }
            paneles.draw()
            if((saveClock += dt) > 5) { saveClock = 0; vida.save(); if(vida.unsent && elapsed - (state.mined ?? -99) > 20) { state.mined = elapsed; vida.unsent = false; account.mines(vida.works()).then(ok => { if(!ok) vida.unsent = true }) } }
            charla.update(dt)
            const nap = player.seat?.bed && !player.lying && !player.action ? night() ? 'Dormir hasta mañana' : 'Echar la siesta' : null, jaco = toys.held || trabajos.work ? null : hacer(), job = player.seat || toys.held || player.busy ? null : trabajos.action(jobs), cuadro = player.seat || toys.held || player.busy ? null : cuadroDelante(player), rest = cuadro ? 'Ver ' + cuadro.titulo : player.seat ? 'Levantarse' : toys.held ? 'Lanzar' : trabajos.work ? job?.label : gente.near && !player.busy ? 'Hablar' : baules.near() ? 'Abrir el baúl' : jaco ? jaco.label : job ? job.label : player.seatNear() ? 'Sentarse' : toys.reachable() ? 'Coger' : null
            const other = nap ?? jaco?.otro?.label ?? (cultivos.marca ? 'Dejarlo' : trabajos.fireAt(player.position) ? 'Descansar junto al fuego' : talleres.here(player.position) ? 'Poner oficiales' : trabajos.siteAt(player.position) ? 'Contratar peones' : null)
            ui.showPrompt(ui.isOpen ? null : rest, ui.isOpen ? null : other)
        }

        // en la cumbre el viento arrecia, y más si nieva
        const high = THREE.MathUtils.smoothstep(player.position.y, 14, 40) * (aridity(player.position.x, player.position.z) > 0.5 ? 0.4 : 1)
        weather.update(dt, state.mode === 'welcome' ? 0 : 1 - day.night.value)
        wind.force = 1 + weather.storm * (0.9 + weather.surge * 0.7)
        wind.update(dt, Math.max(high * 0.55, weather.storm))
        cabin.update(dt, elapsed, wind)
        village.update(dt, elapsed, wind)
        sea.update(elapsed)
        viajes.roll(dt, player.position); montura.update(dt); if(state.mode === 'play') { const fdt = ui.isOpen ? 0 : dt; fieras.update(fdt, daylight.hour); caza.update(dt); sucesos.update(fdt); secretos.update(fdt, daylight.hour); encargos.update(fdt); crecer.update(fdt, daylight.hour) } animals.update(dt, elapsed, player); gente.update(dt, player)
        gente.hour = train.hour = city.hour = animals.hour = daylight.hour
        city.update(dt, elapsed, player)
        if(state.mode === 'welcome') train.update(dt, elapsed, player, wind)
        lighthouse.update(dt, elapsed, player)
        cloths.update(dt, wind, player.position)
        street.update(elapsed)
        river.update(dt, player)
        river.fallsRig.update(dt, camera, vapour, elapsed)
        interiors.update(dt, elapsed, player)
        // en la costa del norte siempre cae algún copo
        snow.peakFall = coldness(player.position.x, player.position.z) * 0.3
        ambient.update(elapsed, state.mode === 'welcome' ? new THREE.Vector3(zone.x, 0, zone.z) : player.position, dt, wind, (x, z) => player.groundAt(x, z))

        // el sol y su sombra siguen al jugador
        const focus = state.mode === 'welcome' ? new THREE.Vector3(zone.x, 0, zone.z) : player.position
        // (se mueve a saltos del tamaño de un píxel de sombra para que los bordes no tiemblen)
        minas.update(dt, elapsed); daylight.update(state.mode === 'welcome' ? 0 : dt, focus)
        const indoors = cameraRig.room != null || interiors.current != null || minas.within(player.position) || tunnelOf(player.position.x, player.position.z, player.position.y) != null
        snow.atmosphere(dt, { daylight, sky, camera, wind, indoors }); updateAir(scene, daylight.hour, weather.cloud); revelado.clear = 1 - weather.cloud; aimSun()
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
        sound.update(dt, { player, camera, wind, train, interiors, river, night: day.night.value, paused: ui.isOpen, playing: state.mode === 'play', snow }); if(state.mode === 'play') { sound.people(dt, gente); sound.carts(dt, viajes.carts, weather.depth > 0.05) }
        camera.updateMatrixWorld(); snow.update(dt, { camera, player, focus, wind, train, animals, gente, indoors, elapsed }); vapour.update(dt, camera, wind)
        map.update({ player, montura, encargos, train, baules, trabajos, vida, tierras, ferro, caminos, talleres, yaw: cameraRig.yaw, night: day.night.value })
        sky.update(camera.position)
        updateChunks(camera.position); mountains.update(camera.position); bosque.update(camera.position); tunnels.update(train)
        place()
        // las sombras, un fotograma sí y otro no salvo en calidad alta (la cascada lejana, uno de cada cuatro)
        if(sun.castShadow)
        {
            tick++; const every = quality.lod > 50 ? 1 : 2, list = cascades?.lights?.length ? cascades.lights : [sun]
            list.forEach((l, i) => { const s = l.shadow; if(!s) return; s.autoUpdate = false; if((tick + i) % (every << i) === 0 || tick < 8) s.needsUpdate = true })
        }

        dibuja()
    }
    const place = placeVisible(scene); keepStill(renderer, scene)
    renderer.setAnimationLoop(frame)

    window.__mundo = { crecer, sucesos, encargos, secretos, figurantes, caza, fieras, THREE, montura, preparado, campamentos, cultivos, ferro, caminos, talleres, clearAt: clear, bosque, puentes, minas, tierras, manos, vida, trabajos, peones, paneles, city, gente, charla, account, revelado, ropa, armario, baules, lands, pads: PADS, trails: TRAILS, prairie, desert, tunnels, highlands, mountains, snow, snowfield, weather, sky, vegetation, frame, post, toys, tread, lighthouse, railway, map, vapour, river, sound, daylight, train, animals, cloths, village, river, interiors, reach, sun, renderer, scene, camera, player, cameraRig, grass, wind, state, controls, ui, enter, colliders }
}

main().catch((err) =>
{
    console.error(err)
    const box = document.getElementById('error')
    box.hidden = false
    box.textContent = 'No se pudo iniciar el mundo 3D en este navegador. Prueba con una versión reciente de Chrome, Edge o Firefox y con la aceleración por hardware activada. (' + (err?.message ?? err) + ')'
    document.getElementById('enter').textContent = 'No disponible'
})
