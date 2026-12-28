import { Ciudad } from './Ciudad.js'
import { Desbroce } from './Desbroce.js'
import { Plano } from './Plano.js'
import * as THREE from 'three/webgpu'
import { UI } from '../game/UI.js'
import { Charla } from '../game/Charla.js'
import { Ropa } from '../game/Ropa.js'
import { Armario } from '../game/Armario.js'
import { Vida, COSA } from '../game/Vida.js'
import { Paneles } from '../game/Paneles.js'
import { Manos } from '../game/Manos.js'
import { gestos } from '../game/gestos.js'
import { Montura } from '../game/Montura.js'
import { Caza } from '../game/Caza.js'
import { Encargos } from '../game/Encargos.js'
import { Portfolio } from '../game/Portfolio.js'
import { Sound } from '../game/Sound.js'
import { PRESETS, saveQuality } from '../game/Quality.js'
import { Weather } from '../world/Weather.js'
import { Animals } from '../world/Animals.js'
import { Baules } from '../world/Baules.js'
import { Trabajos } from '../world/Trabajos.js'
import { Talleres } from '../world/Talleres.js'
import { Tierras } from '../world/Tierras.js'
import { Minas, Panos } from '../world/Minas.js'
import { Fieras } from '../world/Fieras.js'
import { Figurantes } from '../world/Figurantes.js'
import { Sucesos } from '../world/Sucesos.js'
import { cuadroDelante } from '../world/CasaSanti.js'
import { loadModel } from '../world/glb.js'
import { dress } from '../world/materials.js'
import { day } from '../world/daylight.js'
import { Gente } from '../world/gente/Gente.js'
import { Viajes } from '../world/gente/Viajes.js'
import { Peones } from '../world/gente/Peones.js'
import * as dialogos from '../world/gente/dialogos.js'
import * as temas from '../world/gente/temas.js'
import * as historias from '../world/gente/historias.js'
import { Fauna } from './Fauna.js'
import { Mapa } from './Mapa.js'
import { Pueblos } from './Pueblos.js'
import { montaPaneles } from './PanelPueblos.js'
import { Railway } from '../world/Railway.js'
import { Train } from '../world/Train.js'
import { Ferrocarril } from '../world/Ferrocarril.js'
import { Tunel } from './Tunel.js'
import { Carros } from './Carros.js'
import { Metas } from './Metas.js'
import { Globos } from './Globos.js'
import { Caravanas } from './Caravanas.js'

// La partida en la isla enorme: los vecinos del valle, los animales, la mochila, los oficios y los talleres. Usa las mismas piezas que
// el juego de antes; lo que aquí todavía no existe (trenes, ciudad, obras lejanas) no se monta, y nadie habla de ello.
const SITIO = 'mundo3d.isla.sitio', nada = () => null
// frases que hablan de lo que aún no se ha construido
// (de trenes se empieza a hablar cuando ya corre alguno)
const HAY = (() => { try { return Object.values(JSON.parse(localStorage.getItem('mundo3d.isla.vida') ?? '{}').tramos ?? {}).some(q => q[0] >= 1) } catch { return false } })()
const AUN = HAY ? /Coyote|tranv[ií]a|Aldea Blanca|Secuoya|Prado Alto|Nevada Alta|Dos Torres|Alerce|Los Llanos/i : /\btren(es)?\b|\bv[ií]as?\b|\band[eé]n|estaci[oó]n\b|Iron Bay|Coyote|tranv[ií]a|vag[oó]n|locomotora|maquinista|ferrocarril|Aldea Blanca|Secuoya|Prado Alto|Nevada Alta|Dos Torres|Alerce|Los Llanos/i
const habla = (v) => typeof v === 'string' ? AUN.test(v) : Array.isArray(v) && v.some(habla)
const calla = (o, hondo = 0) => { if(!o || typeof o !== 'object' || hondo > 6) return; if(Array.isArray(o)) { const l = o.filter(v => !habla(v)); if(l.length && l.length < o.length && o.every(v => typeof v === 'string' || Array.isArray(v))) o.splice(0, o.length, ...l) } for(const v of Object.values(o)) calla(v, hondo + 1) }

export class Juego
{
    constructor({ scene, camera, rig, player, daylight, colliders, valle, assets, noises, bosque, quality, canvas, shapes, relieve, pradera, mask })
    {
        Object.assign(this, { camera, rig, player, daylight, valle, quality, bosque }); for(const m of [dialogos, temas, historias]) for(const v of Object.values(m)) calla(v)
        const { interiors, vapour, lighthouse } = valle, ui = this.ui = new UI({ quality, onEnter: nada, onQuality: (id) => { saveQuality(id); this.guarda(); const u = new URL(location.href); u.search = '?q=' + id; location.href = u } })
        const weather = this.weather = new Weather(); weather.set('clear'); const railway = this.railway = new Railway({ scene, colliders, assets }), train = this.train = player.train = interiors.train = new Train({ scene, colliders, vapour, railway }), port = this.port = {}
        train.interiors = interiors; const animals = this.animals = new Animals({ scene, colliders, player }), gente = this.gente = new Gente({ scene, colliders, player, interiors, train, vapour, lamps: valle.lamps }); gente.weather = weather
        const viajes = this.viajes = gente.viajes = new Viajes({ gente, train, animals, colliders, player, scene, port: () => port })
        const ropa = this.ropa = new Ropa({ character: player.character, model: assets.ropa }), baules = this.baules = new Baules({ scene, colliders, player }), armario = this.armario = new Armario({ ropa, player, cameraRig: rig, ui, canvas })
        armario.onRestore = () => baules.settle(armario.tengo); armario.onRestore(); ui.onCloset = () => armario.close(); const portfolio = new Portfolio({ ui }); ui.onPortfolio = () => portfolio.close()
        const vida = this.vida = new Vida(), panos = new Panos(), manos = this.manos = new Manos({ scene, character: player.character }), minas = this.minas = new Minas({ scene, colliders, player, vapour, noises, daylight, vida, panos })
        const trabajos = this.trabajos = new Trabajos({ scene, colliders, player, vida, vapour, minas, panos, manos, noises }), peones = this.peones = gente.hired = new Peones({ gente, trabajos, vida, player }); trabajos.gente = gente
        const said = new Map(), aviso = this.aviso = (t) => { const now = performance.now(); if(now - (said.get(t) ?? -1e9) < 120000) return; said.set(t, now); if(said.size > 60) said.delete(said.keys().next().value); ui.toast(t) }
        const tierras = this.tierras = peones.tierras = trabajos.tierras = new Tierras({ scene, colliders, player, vida, trabajos, gente, baules }), talleres = this.talleres = peones.talleres = trabajos.talleres = new Talleres({ scene, colliders, player, vida, gente, trabajos, tierras, vapour })
        const ferro = this.ferro = train.gran = peones.ferro = trabajos.ferro = tierras.ferro = new Ferrocarril({ scene, colliders, player, vida, railway, gente, trabajos, tierras, noise: noises.perlin }); this.valle.railway = railway
        const paneles = this.paneles = new Paneles({ vida, ui, armario, peones, tierras }); Object.assign(paneles, { talleres, ferroc: ferro }); ui.onPanel = () => paneles.close(); vida.changed = () => { if(paneles.isOpen) paneles.draw() }
        const sound = this.sound = new Sound({ shapes }); player.sound = (k) => sound.body(k); this.abre = { shop: (shop) => paneles.open({ kind: 'tienda', shop }), view: (v) => { if(v.kind === 'casa') sound.chest(); paneles.open(v) } }
        const montura = this.montura = new Montura({ animals, player, vida, colliders, vapour, sound, ui, gente }); montura.onCuidar = () => paneles.open({ kind: 'caballo' }); montura.onNews = () => this.guarda(); paneles.montura = montura
        const caza = this.caza = new Caza({ scene, player, camera, cameraRig: rig, animals, vida, vapour, sound, ui, gente, colliders, trabajos, paneles, snow: null, manos }), fieras = this.fieras = new Fieras({ animals, player, gente, caza, montura, trabajos, ui, sound, vida, interiors })
        const charla = this.charla = new Charla({ gente, player, camera, cameraRig: rig, weather, ui }); charla.world = { vida, armario, tierras, trabajos, baules }; charla.onClose = () => ui.closeTalk(); charla.onSay = (t, p) => sound.murmur(t, p.sexo); ui.onHush = () => charla.close()
        const figurantes = new Figurantes({ gente, player, colliders }), sucesos = this.sucesos = new Sucesos({ scene, colliders, player, gente, viajes, figurantes, charla, caza, montura, vida, ui, sound, trabajos, paneles, animals, port: () => port, vapour, fieras, interiors, bosque })
        const encargos = this.encargos = new Encargos({ gente, player, vida, charla, sucesos, figurantes, montura, animals, trabajos, viajes, ui, paneles, sound, caza, fieras, secretos: null }); this.fauna = new Fauna({ animals, player, bosque })
        const mapa = this.mapa = new Mapa({ ui }); ui.onMap = () => mapa.toggle()
        const desbroce = new Desbroce({ valle, assets, colliders }), pueblos = this.pueblos = trabajos.pueblos = new Pueblos({ scene, colliders, player, vida, gente, trabajos, tierras, talleres, bosque, relieve, pradera, mask, ui, sound, paneles, desbroce }); const ciudad = this.ciudad = pueblos.ciudad = new Ciudad({ scene, colliders, assets, interiors, vapour, railway, daylight, train, player, animals, ui, sound, rig }); Object.assign(ciudad, { ferro, bosque, relieve, pradera }); pueblos.ferro = ferro; ciudad.onHecho = () => { gente.obra.changed = (gente.obra.changed ?? 0) + 1 }; montaPaneles(paneles, pueblos); this.plano = paneles.plano3 = new Plano({ scene, camera, rig, canvas, ui, player, paneles, bosque, desbroce })
        const tunel = this.tunel = trabajos.tunel = peones.tunel = ferro.tunel = new Tunel({ scene, colliders, player, vida, minas, gente, relieve, bosque, pradera, mask, ui, sound, vapour, daylight, trabajos }), carros = this.carros = peones.carros = new Carros({ scene, colliders, vida, tunel, gente, viajes, animals, trabajos, player, port: () => port, mask, ui }); Object.assign(paneles, { tunel, carros }); this.globos = paneles.globos_ = pueblos.globos = new Globos({ scene, colliders, player, rig, vida, pueblos, bosque, relieve, pradera, desbroce, mask, mapa, ui, sound, vapour, trabajos, gente, viajes, paneles }); this.globos.aviso = aviso; this.caravanas = pueblos.caravanas = new Caravanas({ scene, colliders, player, gente, viajes, animals, port: () => port, pueblos }); tunel.onPico = (d) => sound.knock('metal', 0.4 / (1 + d * 0.2)); tunel.onPay = aviso
        this.metas = paneles.metas_ = new Metas(this); ferro.onBeat = (d) => sound.knock('metal', 0.55 / (1 + d * 0.12)); ferro.onNews = (k) => { if(k === 'tramo') sound.whistle(); this.guarda() }; train.onDoor = () => { if(sound.ready) sound.door() }
        train.onArrive = (n) => { if(train.rider) ui.toast(`Parada: ${n}`); sound.whistle(); train.whistle() }; train.onDepart = (n) => { sound.whistle(); train.whistle(); if(train.rider) ui.toast(`Próxima parada: ${n}`) }
        for(const o of [peones, tierras, talleres, pueblos, ferro]) o.onPay = aviso; trabajos.onFind = (t) => ui.toast(t); trabajos.onGain = (id, n) => { paneles.gain(id, n); if(id === 'oro') sound.gleam() }; trabajos.onStrike = (kind, at, vein) => sound.strike(kind, vein); paneles.onPlant = () => minas.plant()
        vida.onEat = (id) => trabajos.consume(id, 'cafe'); rig.blocks = [p => lighthouse.blocks(p), p => minas.blocks(p, player.position)]; peones.onPico = (d) => sound.knock('metal', 0.4 / (1 + d * 0.2)); talleres.onBeat = (d) => sound.knock('metal', 0.5 / (1 + d * 0.12))
        baules.onOpen = (b) => { sound.chest(); armario.find(b.da); this.guarda() }; for(const o of [armario]) o.onChange = () => this.guarda(); talleres.onNews = encargos.onGuarda = sucesos.onHecho = () => this.guarda(); encargos.onPremio = (id) => armario.find(id); lighthouse.onDoor = () => { if(sound.ready) sound.door() }
        player.onLand = (impact, at) => { if(impact < 3.5 || interiors.current || at.y > 200) return; for(let k = 0, n = Math.min(12, 3 + impact); k < n; k++) { const a = k / n * 6.28 + Math.random(), v = 0.5 + impact * 0.09; vapour.emit(at.x + Math.cos(a) * 0.14, at.y + 0.06, at.z + Math.sin(a) * 0.14, Math.cos(a) * v, 0.35 + Math.random() * 0.3, Math.sin(a) * v, { life: 0.9, size: 0.14, grow: 3.2, alpha: Math.min(0.3, 0.05 + impact * 0.022), tone: 0.62, drag: 2.6, rise: 0.12, fade: 1.6, soft: true }) } }
        ui.setSound(sound.on); ui.onSound = () => ui.setSound(sound.toggle()); for(const e of ['keydown', 'pointerdown']) addEventListener(e, () => { if(sound.on && !sound.ready) sound.start(); sound.ctx?.resume?.() }, { once: true })
        ui.onOverlay = (open) => { if(!this.controls) return; this.controls.enabled = !open; if(open) { this.controls.releasePointer(); ui.showPrompt(null); this.guarda() } }
        addEventListener('keydown', (e) => { if(!e.repeat && paneles.isOpen && (e.code === 'KeyI' || e.code === 'Tab')) { e.preventDefault(); e.stopImmediatePropagation(); paneles.close() }
            if(!e.repeat && e.code === 'KeyP' && this.dentro && !/INPUT|SELECT/.test(e.target.tagName)) { if(paneles.isOpen) paneles.close(); else paneles.open({ kind: 'pueblo', id: this.pueblos.cercano().id }) } }, true)
        player.onRise = () => { if(this.desnudo) { ropa.wear(this.desnudo); this.desnudo = null } document.getElementById('sueno').classList.remove('on'); if(!armario.isOpen) rig.focus = null }
        addEventListener('pagehide', () => this.guarda()); this.reloj = { pista: 0, guarda: 0 }; this.portfolio = portfolio; this.t = 0
    }

    // ── carga
    async load(paso)
    {
        const { gente, trabajos, player } = this, etapa = async (t, f) => { await paso(t); try { return await f() } catch(e) { console.warn(t, e) } }
        await etapa('Soltando a los animales…', async () => { await this.animals.load(); this.montura.prepara(); this.fieras.prepara(); this.encargos.prepara(); this.fauna.prepara(); await this.caza.load() })
        await etapa('Trayendo las carretas…', async () => { const { scene: root } = await loadModel('puerto'); root.updateMatrixWorld(true); root.traverse(o => { if(o.isMesh) dress(o.material) }); this.port.get = (n) => { const o = root.getObjectByName(n); if(!o) return null; const c = o.clone(true); c.updateMatrix(); return c } })
        await etapa('Repartiendo herramientas…', async () => { await trabajos.build(); await gestos(player.character) })
        await etapa('Enganchando los trenes…', () => this.train.load())
        await etapa('Despertando a los vecinos…', async () => { gente.prisa = true; await gente.load(); for(const [n, q] of [['pico', 'pico'], ['azada', 'azada'], ['caña', 'cana']]) gente.tools.adopt(n, trabajos.piece(q)); this.tierras.build(); this.peones.sync(); this.charla.resume() })
        await etapa('Vistiendo a los vecinos…', () => gente.prepara()); await etapa('Preparando los talleres…', async () => { await this.talleres.load(trabajos.flame, this.minas.noise); await this.viajes.prepara() }); await etapa('Poniendo en pie tus pueblos…', () => this.pueblos.prepara())
        await etapa('Estudiando los planos de la vía…', () => this.ferro.load())
        await etapa('Mirando por dónde va el túnel…', async () => { await this.tunel.load(); this.carros.load() })
        await etapa('Hinchando los globos…', async () => { this.caravanas.load(); await this.globos.load() })
        if(this.ciudad.quedan) await etapa('Levantando Iron Bay…', () => this.ciudad.cola)
        gente.crowd.fino = 11 + this.quality.lod * 0.16; gente.crowd.detail = this.quality.textures && this.quality.lod > 50 ? 2048 : 1024; gente.most = { low: 16, medium: 24, high: 40, ultra: 52 }[this.quality.id] ?? 24; gente.prisa = gente.crowd.prisa = false
    }

    // ── partida guardada: el sitio y la hora aquí; lo demás lo guarda cada cual
    get guardado() { try { const d = JSON.parse(localStorage.getItem(SITIO) ?? 'null'); return d && ['x', 'y', 'z', 'giro', 'camara', 'hora'].every(k => Number.isFinite(d[k])) ? d : null } catch { return null } }
    guarda()
    {
        if(!this.dentro) return; this.vida.save(); this.mapa.guarda(); this.pueblos.guarda(); this.tunel.guarda(); this.carros.guarda(); const P = this.player; if(P.action || P.wall || P.montura?.salvaje || P.lying || !P.seat && !P.grounded && !P.swimming) return
        const s = P.seat, k = s?.ahead ?? 0.5, p = P.montura ? P.montura.junto() : s ? s.exit ?? { x: s.x + Math.sin(s.rot) * k, z: s.z + Math.cos(s.rot) * k } : P.position
        try { localStorage.setItem(SITIO, JSON.stringify({ x: p.x, y: P.position.y, z: p.z, giro: P.heading % 6.2832, camara: this.rig.yaw % 6.2832, hora: this.daylight.hour })) } catch { /* sin almacenamiento */ }
    }
    entra(controls) { this.controls = controls; this.dentro = true; this.montura.trae(); document.getElementById('hud').hidden = false; if(matchMedia('(pointer: coarse)').matches) document.getElementById('touch-ui').hidden = false }

    // ── teclas
    hacer() { return this.globos.action() ?? this.fieras.action() ?? this.sucesos.action() ?? this.encargos.action() ?? this.caza.action() ?? this.montura.action() }
    teclas()
    {
        const { ui, player, trabajos, gente, charla, paneles, vida, montura, daylight } = this, libre = () => !ui.isOpen
        return {
            onInteract: () =>
            {
                if(!libre()) return; if(trabajos.work) return trabajos.stop(); const cuadro = !player.seat && !player.busy ? cuadroDelante(player) : null; if(cuadro) return this.portfolio.open(cuadro.id)
                { const g = this.globos.action(); if(g) return g.run() } if(!player.seat && gente.near && !player.busy) { if(gente.near.figurante) { gente.near.habla?.(); return } if(ui.openTalk()) charla.open(gente.near); return }
                if(this.baules.interact()) return; const algo = this.hacer(); if(algo) return algo.run(); const act = !player.seat && !player.busy ? trabajos.action(this.abre) : null; if(act) return act.run(); player.interact()
            },
            onMenu: () => ui.toggleMenu(), onTime: () => { daylight.skip(3); ui.toast('Pasan las horas…') }, onSound: () => ui.onSound(), onMap: () => this.mapa.toggle(), onBag: () => paneles.toggle({ kind: 'mochila' }),
            onEat: () => { if(!libre()) return; const q = vida.bite(); ui.toast(q ? `${COSA[q].nombre}: mucho mejor` : 'No llevas nada de comer') }, onLantern: () => { if(libre()) { const w = this.minas.plant(); if(w) ui.toast(w) } },
            onAim: (on) => on && !libre() ? false : this.caza.apunta(on), onFire: () => this.caza.dispara(), onWhistle: () => { if(libre()) montura.silba() }, onCloset: () => { if(!player.lying) this.armario.toggle() },
            onSleep: () => { if(!libre()) return; if(player.seat?.bed) return this.duerme(); const barreno = trabajos.work ? null : this.tunel.otro(player.position); if(barreno) return barreno.run(); const c = montura.action()?.otro; if(c) return c.run(); if(trabajos.fireAt(player.position)) return this.descansa(); const t = this.talleres.here(player.position); if(t) { trabajos.stop(); return paneles.open({ kind: 'taller', taller: t }) } const s = trabajos.siteAt(player.position); if(s) { trabajos.stop(); paneles.open({ kind: 'tajo', site: s }) } },
            onWeather: nada, onEscape: () => ui.escape(), onReset: nada,
        }
    }

    // ── el cuerpo: dormir, descansar y desmayarse
    noche() { return this.daylight.hour > 18.5 || this.daylight.hour < 6 }
    async duerme()
    {
        const { ui, player, vida, daylight, rig, ropa } = this; if(ui.isOpen || !player.seat?.bed || player.lying) return; const mia = this.tierras.home(player.position); if(mia && vida.parcelas[mia.id][4]) return ui.toast('La tienes alquilada: aquí duerme otra persona')
        const tarde = this.noche(), velo = document.getElementById('sueno'), espera = ms => new Promise(r => setTimeout(r, ms)), was = ropa.puesto; player.lie(); this.desnudo = was; ropa.wear({ ...was, cabeza: null, cuello: null, abrigo: null, mochila: null, zahones: null }); const cama = player.lying
        { const { x, y, z, rot } = cama.bed, side = Math.sign(Math.sin(cama.yaw - rot)) || 1, c = Math.cos(rot), n = Math.sin(rot), look = new THREE.Vector3(x - n * 0.25, y + 0.15, z - c * 0.25), at = new THREE.Vector3(x + n * 1.7 + c * side * 1.5, y + 1.25, z + c * 1.7 - n * side * 1.5); if(rig.room) rig.confine(look.clone().setY(y + 0.9), at); rig.focus = { position: at, lookAt: look, fov: 56, pace: 2.4 } }
        await espera(2400); if(player.lying !== cama) return; velo.classList.add('on'); await espera(1900); if(player.lying !== cama) return
        daylight.target = null; daylight.hour = tarde ? 7.5 : (daylight.hour + 2.5) % 24; daylight.apply(); player.steady = 0; vida.energia = Math.min(100, vida.energia + (tarde ? 100 : 45)); vida.salud = mia ? 100 : Math.min(100, vida.salud + (tarde ? 50 : 15)); vida.comida = Math.max(10, vida.comida - (tarde ? 18 : 6)); if(tarde) vida.frio = vida.calor = 0
        await espera(900); velo.classList.remove('on'); ui.toast(mia ? tarde ? 'En casa se duerme mejor que en ningún sitio' : 'Una siesta en tu cama' : tarde ? 'Buenos días' : 'Una siesta de las buenas'); this.vida.save()
    }
    descansa() { const v = this.vida; this.daylight.skip(2); v.energia = Math.min(100, v.energia + 55); v.salud = Math.min(100, v.salud + 20); v.frio = 0; this.ui.toast('Descansas junto al fuego') }
    async desmayo()
    {
        const { vida, ui } = this, velo = document.getElementById('sueno'), pierde = Math.floor(vida.dinero * 0.2); this.caido = true; this.trabajos.stop(); this.paneles.close(); this.charla.close(); this.controls.enabled = false; velo.classList.add('on'); await new Promise(r => setTimeout(r, 2200))
        this.daylight.skip(5); vida.dinero -= pierde; vida.salud = 45; vida.energia = 55; vida.comida = Math.max(vida.comida, 35); vida.frio = vida.calor = 20; await new Promise(r => setTimeout(r, 1800)); velo.classList.remove('on'); this.controls.enabled = !ui.isOpen; this.caido = false; ui.toast(pierde ? `Te desmayaste. Te han desaparecido ${pierde} $` : 'Te desmayaste')
    }

    // ── cada fotograma: antes de mover al jugador, y después
    // si algo falla, se apunta una vez y el juego sigue
    cuida(f) { try { return f() } catch(e) { const k = String(e?.stack ?? e).slice(0, 300); if(!(this.fallos ??= new Set()).has(k)) { this.fallos.add(k); console.error(e) } } }
    antes(dt, input) { this.trabajos.update(dt, Math.hypot(input.x, input.y) > 0.2 || input.jump); this.cuida(() => { this.train.hour = this.daylight.hour; this.train.update(dt, this.t, this.player, this.valle.wind, this.rig) }); return this.ui.isOpen ? { x: 0, y: 0, run: false, jump: false, hold: false } : input }
    dudas(key, text) { this.dichas ??= new Set(); if(!this.dichas.has(key)) { this.dichas.add(key); this.ui.toast(text) } }
    update(dt, elapsed, input) { this.cuida(() => this.vive(dt, elapsed, input)); this.cuida(() => this.suena(dt)) }
    suena(dt)
    {
        const { player, ui, gente, viajes, sound, weather } = this
        sound.update(dt, { player, camera: this.camera, wind: this.valle.wind, train: this.train, interiors: this.valle.interiors, river: this.valle.river, night: day.night.value, paused: ui.isOpen, playing: true, snow: this.seco ??= { weather, at: () => 0 } }); sound.people(dt, gente); sound.carts(dt, viajes.carts, false)
    }
    vive(dt, elapsed, input)
    {
        const { player, ui, vida, trabajos, daylight, rig, armario, animals, gente, viajes, montura, charla, weather } = this, p = player.position, r = this.reloj, quieto = ui.isOpen ? 0 : dt; this.t += dt; this.manos.update(dt)
        { const w = player.character.warmth; w.value += ((rig.room ? 0.12 + day.night.value * 0.5 : armario.isOpen ? day.night.value * 0.45 : 0) - w.value) * Math.min(1, dt * 4) }
        this.baules.update(dt, elapsed); armario.update(dt, this.camera); charla.frame(dt)
        if(!ui.isOpen && !document.hidden && !this.caido)
        {
            vida.tick(dt, trabajos.climate({ weather, hour: daylight.hour, indoors: !!rig.room, puesto: armario.puesto }), { rest: trabajos.fireAt(p) ? 'fuego' : player.seat ? 'sentado' : null, running: input.run && player.speed > 4 && !player.montura }); this.peones.clockTo(daylight.hour); this.pueblos.clockTo(daylight.hour); player.weary = vida.floja
            const w = vida.warning(elapsed); if(w) ui.toast(w); if(vida.salud <= 0) this.desmayo()
        }
        this.plano.update(dt); this.ciudad.update(dt, elapsed); this.globos.update(dt); this.caravanas.update(dt); this.metas.update(dt); this.paneles.draw(); charla.update(dt); viajes.roll(dt, p); montura.update(dt); this.fieras.update(quieto, daylight.hour); this.caza.update(dt); this.sucesos.update(quieto); this.encargos.update(quieto); gente.hour = animals.hour = daylight.hour; this.fauna.update(dt); this.pueblos.update(dt); animals.update(dt, elapsed, player); gente.update(dt, player); this.minas.update(dt, elapsed)
        this.mapa.update(dt, this)
        // en el andén, lo que falta para el próximo tren
        if((r.anden = (r.anden ?? 0) + dt) > 0.5) { r.anden = 0; const T = this.train, l = !ui.isOpen && !T.aboard(p) && T.ready && T.platform(p.x, p.z) != null ? T.arrivals(p) : []; ui.board(l.length ? l : null) }
        if((r.guarda += dt) > 6) { r.guarda = 0; this.guarda() }
        if((r.pista += dt) > 0.12)
        {
            r.pista = 0; const suelto = !player.seat && !player.busy, algo = trabajos.work ? null : this.hacer(), job = suelto ? trabajos.action(this.abre) : null, cuadro = suelto ? cuadroDelante(player) : null
            const uno = cuadro ? 'Ver ' + cuadro.titulo : player.seat ? 'Levantarse' : trabajos.work ? 'Dejar de trabajar' : this.globos.vuelo || this.globos.aqui() ? this.globos.action()?.label ?? null : gente.near && !player.busy ? 'Hablar' : this.baules.near() ? 'Abrir el baúl' : algo ? algo.label : job ? job.label : player.seatNear() ? 'Sentarse' : null
            const dos = player.seat?.bed && !player.lying && !player.action ? this.noche() ? 'Dormir hasta mañana' : 'Echar la siesta' : (algo?.otro?.label ?? (trabajos.work ? null : this.tunel.otro(p)?.label)) ?? (trabajos.fireAt(p) ? 'Descansar junto al fuego' : this.talleres.here(p) ? 'Poner oficiales' : trabajos.siteAt(p) ? 'Contratar peones' : null); ui.showPrompt(ui.isOpen ? null : uno, ui.isOpen ? null : dos)
            if(!ui.isOpen && this.t > 6) { if(this.t < 60) this.dudas('teclas', 'I mochila · P tu pueblo · M mapa · E hacer · Esc ajustes'); if(this.baules.list.some(b => !b.done && Math.hypot(b.x - p.x, b.z - p.z) < 26)) this.dudas('baul', 'Donde hay luciérnagas dando vueltas hay un baúl con ropa'); if(player.swimming) this.dudas('nadar', 'Mayúsculas: nadar más deprisa') }
        }
    }
}
