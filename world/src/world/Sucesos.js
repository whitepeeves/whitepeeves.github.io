// Lo que uno se encuentra por el camino: una carreta con la rueda rota, un viajero en apuros, un campamento abandonado, un forastero con un
// trato… o unos bandidos. Aparecen de uno en uno, por delante y fuera de la vista, y se van cuando quedan lejos.
import * as THREE from 'three/webgpu'
import { Carreta } from './gente/Carreta.js'
import { Figurantes } from './Figurantes.js'
import { COSA } from '../game/Vida.js'
import { stuff } from './mason.js'
import { ESTACIONES, aparta } from './gran.js'

const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)], wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const HOMBRES = ['Male_Adult_05', 'Male_Adult_10', 'Male_Adult_13', 'Male_Adult_14', 'Wood_Male_01', 'Male_Adult_08', 'Gardener_Male_01'], MUJERES = ['Female_Adult_04', 'Female_Adult_07', 'Female_Adult_08', 'Female_Adult_09'], NEGROS = ['Male_Adult_13', 'Male_Adult_05', 'Male_Adult_14', 'Wood_Male_01']
const NOTAS = [
    ['A quien pase', 'Si lees esto, es que no hemos vuelto. Salimos al amanecer detrás de unas huellas demasiado grandes para ser de oso. Coge lo que te haga falta: a nosotros ya no nos pesa.', 'E. y los demás'],
    ['Día 41', 'Se ha acabado el café y Ramiro ya no me habla. Dice que el oro estaba bajo el otro árbol. Yo digo que no había otro árbol. Mañana cavo yo, y si sale, me voy sin despedirme.', ''],
    ['Querida Matilde', 'Aquí la nieve no hace ruido al caer, pero se oye igual. He enterrado lo nuestro donde me dijiste, a la vista de todos, que es donde nadie mira. Te dejo el dibujo.', 'Tuyo, S.'],
    ['AVISO', 'No enciendas fuego de noche. No por los lobos. Por los que cuentan las hogueras.', ''],
]

export class Sucesos
{
    constructor({ scene, colliders, player, gente, viajes, figurantes, charla, caza, montura, vida, ui, sound, trabajos, paneles, animals, port, vapour, fieras, interiors, bosque }) { Object.assign(this, { bosque, scene, colliders, player, gente, viajes, figurantes, charla, caza, montura, vida, ui, sound, trabajos, paneles, animals, port, vapour, fieras, interiors }); this.now = null; this.reloj = 70; this.relojTren = R(110, 240); this.last = ''; this.hechos = 0; caza.blancos.push((o, f, far) => this.blanco(o, f, far)); const old = caza.onTiro; caza.onTiro = (p) => { old?.(p); this.oyeTiro() } }

    // ── dónde: un punto del camino por delante, lejos de los pueblos y sin nadie mirando
    sitio(from = 85, to = 135)
    {
        const P = this.player, p = P.position, N = this.gente.roads; if(!N) return null; const h = P.speed > 0.5 ? Math.atan2(P.velocity.x, P.velocity.z) : P.heading, L = []
        for(let k = 0; k < N.n; k++) { const dx = N.x[k] - p.x, dz = N.z[k] - p.z, d = Math.hypot(dx, dz); if(d < from || d > to || N.wide[k] < 1) continue; const a = Math.abs(wrap(Math.atan2(dx, dz) - h)); if(a < 1.1) L.push([a + Math.random() * 0.8, k]) } L.sort((a, b) => a[0] - b[0])
        for(const [, k] of L.slice(0, 70)) { const q = N.links[k][0]; if(q === undefined) continue; const x = N.x[k], z = N.z[k], l = Math.hypot(N.x[q] - x, N.z[q] - z) || 1, ux = (N.x[q] - x) / l, uz = (N.z[q] - z) / l; if(this.fieras.poblado({ x, z }) < (globalThis.__ISLA ? 14 : 38)) continue; for(const s of [1, -1]) { const X = x - uz * s * 4.4, Z = z + ux * s * 4.4, y = P.terrain(X, Z, 90); if(Math.abs(y - N.y[k]) > 0.9 || !this.llano(X, Z, y, 2.4) || P.water(X, Z) !== null) continue; return { x: X, z: Z, y, rot: Math.atan2(ux, uz), al: { x, z }, s } } } return null
    }
    // ¿hay algún árbol encima? (los de lejos aún no están en los choques)
    arbol(x, z, r) { for(let i = Math.floor((x - r - 1) / 32); i <= Math.floor((x + r + 1) / 32); i++) for(let j = Math.floor((z - r - 1) / 32); j <= Math.floor((z + r + 1) / 32); j++) for(const t of this.bosque?.trees.get(i * 4096 + j) ?? []) if(Math.hypot(t.x - x, t.z - z) < r + t.scale * 0.4) return true; return false }
    llano(x, z, y, r) { if(this.arbol(x, z, r)) return false; for(let a = 0; a < 6.28; a += 0.785) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if(Math.abs(this.player.terrain(X, Z, 90) - y) > 0.55 || this.colliders.column(X, Z, 0.35, y) > y + 0.5) return false } return this.colliders.column(x, z, 0.8, y) < y + 0.5 }
    abre(tipo, s, extra = {}) { this.now = { tipo, ...s, gente: [], cosas: [], solidos: [], t: 0, ...extra }; return this.now }
    actor(d) { const p = this.figurantes.pon(d); this.now.gente.push(p); return p }
    cierra() { const n = this.now; if(!n) return; for(const p of n.gente) this.figurantes.quita(p); for(const o of n.cosas) o.removeFromParent(); this.colliders.remove(n.solidos); n.fin?.(); this.now = null }
    gana(n) { this.vida.dinero += n; this.vida.changed?.() }
    cuenta(n = 1) { this.vida.aventura.fama += n; this.hechos++; this.onHecho?.() }

    // ── habla: un cuadro de conversación con lo que se puede contestar. Cada opción devuelve lo siguiente [texto, opciones] o nada para acabar
    escena(p, texto, opciones, clip) { this.charla.escena(p, texto, opciones, clip) }

    surge(tipo = null)
    {
        if((tipo === 'asalto' || !tipo && this.last !== 'asalto' && Math.random() < 0.3) && this.asalta()) { this.last = 'asalto'; return 'asalto' } if(tipo === 'asalto') return false
        const s = this.sitio(); if(!s) return false; const list = ['rueda', 'apuros', 'campamento', 'trato', 'bandidos'].filter(t => t !== this.last); tipo ??= pick(list); this.last = tipo; this[tipo](s); return tipo
    }
    // carreta con una rueda en el suelo
    rueda(s)
    {
        const n = this.abre('rueda', s); if(!this.carro) { const m = this.port()?.get?.('carretero'); if(!m) return this.cierra(); this.carro = new Carreta({ scene: this.scene, colliders: this.colliders, trazador: null, name: 'carretero', model: m, horse: {}, pace: 1, toldo: true }); this.carro.reins && (this.carro.reins.visible = false) }
        const c = this.carro, g = c.group, w = c.axles[1][0]; this.scene.add(g); g.visible = true; g.position.set(s.x, s.y - 0.1, s.z); g.rotation.set(0, s.rot, 0); g.rotateZ(w.position.x > 0 ? -0.13 : 0.13); w.visible = false; const suelta = w.clone(); suelta.visible = true; suelta.rotation.set(0, 0, Math.PI / 2 - 0.05); const e = Math.sign(w.position.x), cs = Math.cos(s.rot), sn = Math.sin(s.rot), at = (x, z) => ({ x: s.x + x * cs + z * sn, z: s.z - x * sn + z * cs }), q = at(e * 2.2, -1.1); suelta.position.set(q.x, this.player.terrain(q.x, q.z, 90) + 0.07, q.z); this.scene.add(suelta); n.cosas.push(suelta)
        const box = { x: s.x, z: s.z, hw: 1.02, hd: 2.6, rot: s.rot, h: s.y + 2.2, lid: s.y + 2.6 }; this.colliders.boxes.push(box); n.solidos.push(box); n.fin = () => { g.visible = false; w.visible = true }
        const pq = at(e * 2.7, 0.3), p = this.actor({ nombre: pick(['Eusebio', 'Matías', 'Hilario']), avatar: pick(HOMBRES), rotulo: 'carretero en apuros', x: pq.x, z: pq.z, clip: 'pensar' })
        const arregla = () => { this.charla.close(); this.faena(p, 'clavar', 'martillo', 7, 'Encajáis la rueda…', () => { g.rotation.set(0, s.rot, 0); g.position.y = s.y; suelta.visible = false; w.visible = true; n.hecho = true; const pay = 12 + Math.floor(Math.random() * 10); this.gana(pay); this.cuenta(2); p.clip = 'saludar'; this.gente.say(p, `¡Como nueva! Ten, ${pay} dólares y mi palabra.`, 5) }) }
        p.habla = () => n.hecho ? this.escena(p, 'Ya rueda. En cuanto vuelva el chico con el caballo, seguimos. ¡Gracias otra vez!', [['Buen viaje', null]], 'saludar') : this.escena(p, '¡Un alma! Se me ha salido la rueda y con mis brazos no levanto ni la mitad del carro. ¿Me ayudas a encajarla?', [
            [`Claro, vamos allá${this.vida.bolsa.madera ? '' : ' (hace falta una madera para calzarla)'}`, () => this.vida.take('madera') ? arregla() : ['Sin una madera para calzar el eje no hay manera. Si encuentras una, aquí estaré: no puedo ir muy lejos.', [['Vuelvo enseguida', null]]]],
            ['¿Y qué llevas ahí?', () => ['Harina, dos sillas y a mi suegra en un retrato. Todo muy frágil, menos la suegra.', [['Venga, te ayudo', () => this.vida.take('madera') ? arregla() : ['Falta una madera para calzar el eje.', [['Voy a por ella', null]]]], ['Suerte con eso', null]]]],
            ['No puedo pararme', null]], 'hablar2')
        n.aviso = ['¡Eh! ¡Aquí! ¡Una mano, por favor!', p]
    }
    // un viajero sentado en un tronco, con hambre, sed o un pie torcido
    apuros(s)
    {
        const n = this.abre('apuros', s), log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 1.7, 14), stuff('log_side')); log.rotation.set(Math.PI / 2, 0, s.rot); log.rotation.order = 'YXZ'; log.rotation.set(0, s.rot + Math.PI / 2, Math.PI / 2); log.position.set(s.x, s.y + 0.18, s.z); log.castShadow = log.receiveShadow = true; this.scene.add(log); n.cosas.push(log); const box = { x: s.x, z: s.z, hw: 0.85, hd: 0.2, rot: s.rot + Math.PI / 2, top: s.y + 0.38 }; this.colliders.boxes.push(box); n.solidos.push(box)
        const face = Math.atan2(s.al.x - s.x, s.al.z - s.z), f = Math.random() < 0.5, mal = pick(['hambre', 'sed', 'pie']), p = this.actor({ nombre: f ? pick(['Rosaura', 'Consuelo']) : pick(['Abel', 'Severino']), sexo: f ? 'f' : 'm', avatar: pick(f ? MUJERES : HOMBRES), rotulo: 'viajer' + (f ? 'a' : 'o') + ' sin fuerzas', x: s.x, z: s.z, clip: 'sentado_piensa', sit: { x: s.x + Math.sin(face) * 0.05, y: s.y + 0.36, z: s.z + Math.cos(face) * 0.05, rot: face } })
        const premio = () => { this.cuenta(2); n.hecho = true; const m = Math.random() < 0.55 ? this.onMapa?.() : null; if(m) return [`No tengo dinero, pero sí esto: me lo dio un viejo en la cárcel de Iron Bay y nunca me atreví a cavar. ${m}`, [['Lo miraré. Cuídate', null]]]; const pay = 8 + Math.floor(Math.random() * 12); this.gana(pay); return [`Dios te lo pague. Yo, de momento, puedo pagarte ${pay} dólares.`, [['Que te mejores', null]]] }
        const T = { hambre: ['Llevo dos días comiendo raíces. ¿No tendrás algo que echarme a la boca?', 'Darle de comer', () => { const id = Object.keys(this.vida.bolsa).filter(k => COSA[k].come > 0).sort((a, b) => COSA[a].precio - COSA[b].precio)[0]; if(!id) return ['Vaya. Tú tampoco andas sobrado, por lo que veo.', [['Buscaré algo', null]]]; this.vida.take(id); return premio() }], sed: ['Se me rompió la cantimplora en las piedras. Agua… un trago nada más.', 'Darle de beber', () => this.vida.take('cantimplora') ? premio() : ['¿Tampoco llevas agua? Pues estamos buenos los dos.', [['Volveré con agua', null]]]], pie: ['Me he torcido el pie y no llego a ninguna parte. Con dos tablas y un trapo me apañaba.', 'Entablillarle el pie', () => this.vida.take('madera') ? premio() : ['Hace falta una madera, aunque sea un palo recto.', [['A ver qué encuentro', null]]]] }[mal]
        p.habla = () => n.hecho ? this.escena(p, 'Ya me siento otra persona. Un rato más y echo a andar.', [['Ánimo', null]]) : this.escena(p, T[0], [[T[1], T[2]], ['No puedo hacer nada', null]], 'hablar'); n.aviso = ['Por favor… ¿hay alguien?', p]
    }
    // tiendas, cenizas frías y una nota
    campamento(s)
    {
        const n = this.abre('campamento', s), dx = s.x - s.al.x, dz = s.z - s.al.z, l = Math.hypot(dx, dz); let c = null; for(const k of [13, 9, 17, -12, -16, 22, 6, -21, 27]) { const x = s.al.x + dx / l * k, z = s.al.z + dz / l * k, y = this.player.terrain(x, z, 90); if(this.llano(x, z, y, 5) && this.llano(x, z, y, 3)) { c = { x, z, y }; break } } if(!c) { this.cierra(); return this.apuros(s) } Object.assign(n, { x: c.x, z: c.z })
        const m = this.trabajos.monta(c, Math.atan2(s.al.x - c.x, s.al.z - c.z)); n.cosas.push(m.group); m.stages.forEach((q, i) => { q.h.visible = i < 4; if(i === 2) q.h.traverse(o => { if(o.material === this.trabajos.flame) o.visible = false }) })
        const tent = (x, z, r) => { for(const q of [-1, 1]) { const b = { ...m.at(x + Math.cos(r) * 0.95 * q, z - Math.sin(r) * 0.95 * q), hw: 0.32, hd: 1.55, rot: m.rot + r, h: c.y + 1.4 }; this.colliders.boxes.push(b); n.solidos.push(b) } }; tent(-2.9, -1.7, 0.75); tent(2.9, -1.7, -0.75); const f = { ...m.at(0, 0), r: 0.62, top: c.y + 0.25 }; this.colliders.circles.push(f); n.solidos.push(f)
        const { group, lid } = this.cofre(); const q = m.at(-0.6, -2.6); group.position.set(q.x, this.player.terrain(q.x, q.z, 90), q.z); group.rotation.y = m.rot; this.scene.add(group); n.cosas.push(group); const b = { x: q.x, z: q.z, hw: 0.46, hd: 0.26, rot: m.rot, top: c.y + 0.52 }; this.colliders.boxes.push(b); n.solidos.push(b); const nota = pick(NOTAS); let leida = false
        n.accion = () => { const p = this.player.position; if(!leida && Math.hypot(c.x - p.x, c.z - p.z) < 2.3) return { label: 'Leer la nota junto a las cenizas', run: () => { leida = true; const m2 = Math.random() < 0.6 ? this.onMapa?.() : null; this.paneles.open({ kind: 'nota', titulo: nota[0], texto: nota[1], firma: nota[2], pie: m2 ? 'Detrás hay un dibujo: un mapa. Lo tienes en Diario (mochila).' : null }) } }; if(!n.hecho && Math.hypot(q.x - p.x, q.z - p.z) < 1.7) return { label: 'Abrir el baúl', run: () => { n.hecho = true; lid.rotation.x = -1.7; this.sound.chest(); for(const [id, k] of [['balas', 6], [pick(['queso', 'pan', 'cantimplora']), 1], [pick(['oro', 'cuerda', 'piel_conejo', 'cuarzo']), 2]]) if(this.vida.add(id, k)) this.paneles.gain(id, k); this.gana(4 + Math.floor(Math.random() * 9)); this.cuenta(0) } }; return null }
        n.pista = 'Un campamento, y nadie alrededor'
    }
    cofre() { return this.trabajos.tierras.baules.chest() }
    // un forastero que vende, apuesta o cuenta
    trato(s)
    {
        const n = this.abre('trato', s), p = this.actor({ nombre: pick(['El Portugués', 'Don Nadie', 'Fortunato']), avatar: pick(['Business_Male_04', 'Male_Adult_10', 'Male_Adult_16']), rotulo: 'forastero', x: s.x, z: s.z, clip: 'esperar' }), v = this.vida, caro = 25 + Math.floor(Math.random() * 15)
        const fin = [['Otro día', null]], apuesta = (k) => () => { if(!v.pay(k)) return ['Con los bolsillos vacíos no se apuesta, amigo.', fin]; const mano = Math.random() < 0.5; return ['Aquí está la moneda. Un truco viejo: ¿izquierda o derecha?', ['Izquierda', 'Derecha'].map((t, i) => [t, () => { if((i === 0) === mano) { this.gana(k * 2); return [`¡Por mis barbas! Ahí la tienes. ${k * 2} dólares, contados.`, [['¿Otra?', apuesta(k)], ['Me planto', null]]] } return ['Vacía. No te lo tomes a mal: la mano es más rápida que la fe.', [['La revancha', apuesta(k)], ['Se acabó', null]]] }])] }
        const menu = () => ['Buenas. Viajo ligero y vendo raro. ¿Mapas, suerte o conversación?', [[`Un mapa del tesoro, ${caro} $`, () => { if(n.vendido) return ['Solo tenía uno. Si tuviera dos, sería una estafa.', fin]; if(v.dinero < caro) return ['Eso no son dólares, son ganas.', fin]; const m = this.onMapa?.(); if(!m) return ['Míralo bien… No, éste ya lo has cavado tú. Me retiro.', fin]; v.pay(caro); n.vendido = true; this.cuenta(0); return [`Tuyo. ${m} Si no sale nada, no me conoces.`, fin] }], ['Jugarme 5 $', apuesta(5)], ['Jugarme 20 $', apuesta(20)], ['¿Qué se dice por los caminos?', () => [pick(['Que hay un ciervo blanco en las nieves de Nevada Alta. Sale con el alba, y no todos vuelven para contarlo.', 'Que en la Mina del Diablo hay luces por la noche. Y ningún farol.', 'Que en Los Llanos corre un caballo blanco que nadie ha montado. Ni con dinero ni con maña.', 'Que los lobos no se acercan al fuego. El resto de la gente sí, así que ojo.']), [['¿Y qué más vendes?', menu], ['Hasta otra', null]]]], ['Sigue tu camino', null]]]
        p.habla = () => { const [t, o] = menu(); this.escena(p, t, o, 'hablar3') }; n.aviso = ['Pst… Tú, el de la mochila.', p]
    }

    // ── bandidos: te cortan el paso, o están desvalijando una carreta
    bandidos(s, extra = {})
    {
        const n = this.abre('bandidos', s, { fase: 'acecho', ...extra }), k = extra.cuantos ?? 2 + (Math.random() < 0.5 ? 1 : 0); n.malos = []
        for(let i = 0; i < k; i++) { const a = i / k * 6.28, p = this.actor({ nombre: ['El Zurdo', 'Mellado', 'Cuervo', 'El Nene'][i], avatar: NEGROS[i % NEGROS.length], rotulo: 'bandido', x: s.x + Math.cos(a) * 1.7, z: s.z + Math.sin(a) * 1.7, clip: 'esperar', malo: true, tool: 'revolver', vida: 1, tiro: R(1.5, 3) }); p.piensa = (q, dt) => this.bandido(n, q, dt); p.habla = () => n.fase === 'acecho' && this.alto(n); n.malos.push(p) }
        if(extra.victima) { const v = extra.victima; n.aviso = ['¡Socorro! ¡Que me roban!', v] }
    }
    alto(n)
    {
        if(n.fase !== 'acecho') return; n.fase = 'habla'; const p = n.malos[0], v = this.vida, parte = Math.max(5, Math.min(400, Math.round(v.dinero * 0.25))); this.sound.body('hop')
        const pelea = () => { n.fase = 'pelea'; this.ui.toast(v.bolsa.rifle ? 'Clic derecho para apuntar. ¡Muévete, que tiran!' : 'Sin rifle, lo mejor es correr') }
        this.escena(p, n.victima ? 'Esto no va contigo, forastero. Da media vuelta y aquí no has visto nada.' : `¡Alto ahí! Los bolsillos, del revés. ${parte} dólares y cada uno por su lado.`, [
            ...(n.victima ? [['Me voy', () => { n.fase = 'acecho'; n.calma = 20 }]] : [[`Pagar ${parte} $`, () => { if(!v.pay(parte)) { pelea(); return } n.fase = 'huida'; this.gente.say(p, 'Un placer hacer negocios.', 3) }]]),
            ['No tengo nada para vosotros', () => { if(Math.random() < 0.35 + Math.min(0.35, v.aventura.fama * 0.01)) { n.fase = 'huida'; return ['… Espera, yo a éste lo conozco. Dejadlo. No merece la pena.', [['Eso pensaba', null]]] } pelea() }],
            [v.bolsa.rifle ? 'Echar mano al rifle' : 'Plantarles cara', () => { pelea() }], ['Salir corriendo', () => { pelea() }]], 'negar'); this.charla.alCerrar = () => { if(n.fase === 'habla') pelea() }
    }
    bandido(n, p, dt)
    {
        if(n.fase !== 'acecho' && n.fase !== 'habla') p.habla = null
        const e = this.player.position, P = this.player, d = p.d
        if(p.rendido) { p.tool = null; if((p.rendido -= dt) > 0) { p.ve = null; p.clip = 'celebrar'; p.mira = null } else { p.pace = 5.2; p.clip = 'quieto'; if(!p.ve) { const a = Math.atan2(p.x - e.x, p.z - e.z) + R(-0.4, 0.4); p.ve = { x: p.x + Math.sin(a) * 60, z: p.z + Math.cos(a) * 60 } } if(d > 70) { p.ido = true; this.figurantes.quita(p) } } return }
        if(n.fase === 'acecho')
        {
            if(n.calma > 0) n.calma -= dt / n.malos.length; if(d < 24 && !(n.calma > 0)) { p.mira = e; if(!n.victima && d > 4 && !P.busy) { p.pace = 1.6; p.ve = { x: e.x + Math.cos(p.seed * 9) * 2.6, z: e.z + Math.sin(p.seed * 9) * 2.6 } } if(p === n.malos[0] && d < (n.victima ? 9 : 6.5) && !P.montura && !this.ui.isOpen && !P.swimming && !P.action) this.alto(n); else if(P.montura && P.speed > 4.5 && d < 17) { n.fase = 'pelea'; this.gente.say(p, '¡Que se escapa! ¡Tirad!', 2.5) } }
        }
        else if(n.fase === 'pelea')
        {
            p.mira = e; if(d > 11) { p.pace = 3.4; p.ve = { x: e.x + Math.cos(p.seed * 9 + n.t * 0.1) * 8, z: e.z + Math.sin(p.seed * 9 + n.t * 0.1) * 8 } } else if(!p.ve && Math.random() < dt * 0.35) { const a = p.seed * 9 + n.t; p.pace = 3; p.ve = { x: e.x + Math.cos(a) * 8.5, z: e.z + Math.sin(a) * 8.5 } }
            if((p.tiro -= dt) < 0 && d < 34 && !this.ui.isOpen) { p.tiro = R(2, 3.6); this.disparo(p); if(Math.random() < clampf(0.52 - d * 0.012 - P.speed * 0.045, 0.06, 0.5) * (P.aboard ? 0.3 : 1)) this.caza.hiere(7, null) } if(d > 62 && P.speed > 0) n.lejos = (n.lejos ?? 0) + dt
            if(this.vida.salud < 14) { n.fase = 'huida'; const k = Math.round(this.vida.dinero * 0.3); this.vida.dinero -= k; this.vida.changed?.(); this.ui.toast(`Te dejan tirado y se llevan ${k} $`) }
        }
        else if(n.fase === 'huida') { p.tool = null; p.pace = 3.2; p.mira = null; if(!p.ve) { const a = Math.atan2(p.x - e.x, p.z - e.z) + (p.seed - 0.5); p.ve = { x: p.x + Math.sin(a) * 40, z: p.z + Math.cos(a) * 40 } } if(d > 60) { p.ido = true; this.figurantes.quita(p) } }
    }
    disparo(p) { const S = this.sound, a = p.yaw, x = p.x + Math.sin(a) * 0.7 - Math.cos(a) * 0.2, z = p.z + Math.cos(a) * 0.7 + Math.sin(a) * 0.2, y = p.y + 1.25; for(let i = 0; i < 5; i++) this.vapour.emit(x, y, z, Math.sin(a) * (1 + i * 0.4), 0.25, Math.cos(a) * (1 + i * 0.4), { life: 1.1, size: 0.07, grow: 5, alpha: 0.2, tone: 0.85, drag: 3, rise: 0.2, fade: 1.6, soft: true }); p.body.play('pagar', { fade: 0.1 }); if(S?.ready) { const g = 0.7 / (1 + p.d * 0.06); S.puff({ f: 1300, q: 0.4, gain: g, attack: 0.001, decay: 0.09, sweep: 220 }); S.puff({ f: 170, q: 0.8, gain: g * 0.6, attack: 0.002, decay: 0.2 }); S.puff({ f: 5200, q: 6, gain: 0.05, attack: 0.001, decay: 0.12, delay: 0.05, sweep: 2600 }) } }
    blanco(o, f, far) { const n = this.now; if(!n?.malos) return null; let out = null; for(const p of n.malos) { if(p.rendido || p.ido) continue; const d = Figurantes.roza(o, f, p, far); if(d && (!out || d < out.d)) out = { d, da: () => this.cae(n, p) } } return out }
    cae(n, p) { if(n.fase !== 'huida') n.fase = 'pelea'; p.rendido = 1.6; p.ve = null; this.gente.say(p, pick(['¡Me rindo! ¡Me rindo!', '¡Ay, mi brazo! ¡Quieto, quieto!', '¡No tires más, que me voy!']), 2.6); const left = n.malos.filter(q => !q.rendido && !q.ido); if(left.length === 1 && Math.random() < 0.5) { left[0].rendido = 1; this.gente.say(left[0], '¡Yo tampoco quiero líos!', 2.5) } }
    oyeTiro() { const n = this.now; if(n?.malos && n.fase === 'acecho' && n.malos.some(p => p.d < 60)) n.fase = 'pelea' }
    // se acabó: lo que dejan en el suelo
    botin(n)
    {
        n.hecho = true; const l = n.malos.find(p => !p.ido) ?? n.malos[0]; n.saco = { x: l.x, z: l.z }; const g = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12).scale(1, 0.75, 0.9), stuff('canvas')); g.position.set(l.x, this.player.terrain(l.x, l.z, 90) + 0.12, l.z); g.castShadow = true; this.scene.add(g); n.cosas.push(g)
        n.accion = () => { const p = this.player.position; return n.saco && Math.hypot(n.saco.x - p.x, n.saco.z - p.z) < 1.8 ? { label: 'Recoger lo que han dejado', run: () => { n.saco = null; g.visible = false; const k = 15 + Math.floor(Math.random() * 30); this.gana(k); if(this.vida.add('balas', 8)) this.paneles.gain('balas', 8); const m = Math.random() < 0.3 ? this.onMapa?.() : null; this.ui.toast(`Encuentras ${k} $${m ? '. ' + m : ''}`); this.onBotin?.(n) } } : null }; this.cuenta(4); this.ui.toast('Los bandidos ponen pies en polvorosa')
        if(n.victima) this.salvada?.(n)
    }

    // ── Asalto al tren: unos troncos en la vía, el maquinista con las manos en alto y los bandidos a lo suyo. Te puede pillar a bordo o verlo desde fuera
    // ¿se puede parar aquí? campo abierto, sin puente ni túnel, lejos de andenes y con sitio llano a un lado
    via(L, s, dir = 1)
    {
        const P = this.player, n = L.length, at = (d) => L.at(s + d * dir); if(L.id === 'gran' ? s < 160 || s > n - 160 || ESTACIONES.some(e => Math.abs(e.s - s) < 240) || aparta(s - 80 * dir) > 0.001 || aparta(s + 14 * dir) > 0.001 : L.stops.some(q => { const d = Math.abs(((q.s - s) % n + n * 1.5) % n - n / 2); return d < 150 })) return null
        const c = at(0); if(this.fieras.poblado(c) < 45) return null
        for(let d = -75; d <= 12; d += 6) { const q = at(d), y = P.terrain(q.x, q.z, 90); if(y > 1.2 || y < -0.8 || P.water(q.x, q.z) !== null || this.train.platform(q.x, q.z) != null) return null }
        for(const lado of Math.random() < 0.5 ? [1, -1] : [-1, 1])
        {
            let ok = true; const side = (d, w) => { const a = at(d - 1), b = at(d + 1), l = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / l, uz = (b.z - a.z) / l; return { x: (a.x + b.x) / 2 - uz * w * lado, z: (a.z + b.z) / 2 + ux * w * lado, nx: -uz * lado, nz: ux * lado, ux, uz } }
            for(let d = -72; d <= 6 && ok; d += 6) for(const w of [3.2, 5.6]) { const q = side(d, w), y = P.terrain(q.x, q.z, 90); if(Math.abs(y) > 0.75 || P.water(q.x, q.z) !== null || w > 5 && d > -30 && this.arbol(q.x, q.z, 1.2) || this.train.lines.some(l => l !== L && l.track.some(t => Math.abs(t.x - q.x) < 2.6 && Math.abs(t.z - q.z) < 2.6))) { ok = false; break } }
            if(ok) return { s, side }
        }
        return null
    }
    asalta()
    {
        const T = this.train, P = this.player, p = P.position; if(!T?.ready) return false; const dentro = !!P.aboard, tries = [], parte = (m) => m.dir === undefined || m.sentido === m.dir // en el Gran Ferrocarril, solo si la máquina va por delante
        if(dentro) { const m = T.aboard(p) && T.cur.m; if(!m || !parte(m) || m.wait > 0 || m.speed < 6) return false; for(let d = 130; d < 230; d += 12) tries.push([m, d]) }
        else for(const m of [...T.trains, ...(T.gran?.trains ?? [])]) { if(m.wait > 0 || !parte(m)) continue; for(let d = 90; d < 330; d += 24) { const q = m.line.at(m.s + d * (m.dir ?? 1)), k = Math.hypot(q.x - p.x, q.z - p.z); if(k > 80 && k < 150) tries.push([m, d]) } }
        for(const [m, d] of tries.sort(() => dentro ? 0 : Math.random() - 0.5).slice(0, 24))
        {
            const L = m.line, n = L.length, dir = m.dir; if(L.corte || (dir ? d > (m.stop.s - m.c) * dir - 60 : d > ((m.stop.s - m.s) % n + n) % n - 60 || L.trains.some(q => q !== m && ((q.s - m.s) % n + n) % n < d + 110))) continue
            const v = this.via(L, dir ? m.s + d * dir : (m.s + d) % n, dir); if(v) { this.asalto(m, v, dentro); return true }
        }
        return false
    }
    asalto(m, { s, side }, dentro)
    {
        const L = m.line, c = L.at(s), f = side(0, 0), yaw = Math.atan2(f.ux, f.uz), y = 0.42, n = this.abre('asalto', { x: c.x, z: c.z, y: 0, rot: yaw }, { tren: m, fijo: true, fase: 'acecho', espera: 0, malos: [] })
        const bark = stuff('log_side'), cut = stuff('log_end'), trunk = (r, l) => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r, l, 18, 1, true), bark), rot = Math.PI / 2; b.rotation.z = rot; g.add(b); for(const e of [1, -1]) { const t = new THREE.Mesh(new THREE.CircleGeometry(e > 0 ? r : r * 0.88, 18), cut); t.position.x = e * l / 2; t.rotation.y = e * Math.PI / 2; g.add(t) } g.traverse(o => { if(o.isMesh) o.castShadow = o.receiveShadow = true }); return g }
        n.troncos = [[0.27, 4.3, 0, 0, 0.12], [0.22, 3.6, 0.52, 0, -0.1], [0.2, 3.3, 0.24, 0.4, 0.26]].map(([r, l, d, up, tw]) => { const g = trunk(r, l); g.position.set(c.x + f.ux * d, y + r + up - 0.05, c.z + f.uz * d); g.rotation.y = yaw + tw; this.scene.add(g); n.cosas.push(g); return g })
        const box = { x: c.x + f.ux * 0.3, z: c.z + f.uz * 0.3, hw: 2, hd: 0.55, rot: yaw, h: 0.95, lid: 1.4 }; this.colliders.boxes.push(box); n.solidos.push(box)
        m.corte = L.corte = { m, s: m.dir ? s - 12.1 * m.dir : (s - 12.1 + L.length) % L.length, nx: f.nx, nz: f.nz, parado: false, sale: null }
        const q = side(-12, 3.1), man = this.actor({ nombre: pick(['Baldomero', 'Anselmo', 'Fermín']), avatar: 'Male_Adult_10', rotulo: 'maquinista', x: q.x, z: q.z, yaw: yaw, clip: 'esperar' }); n.victima = man; n.man = man; man.habla = () => this.maquinista(n)
        for(const [i, [d, w]] of [[-9.5, 4.6], [-4, 5.4], [-20, 5]].slice(0, 2 + (Math.random() < 0.5 ? 1 : 0)).entries()) { const a = side(d, w), p = this.actor({ nombre: ['El Zurdo', 'Mellado', 'Cuervo'][i], avatar: NEGROS[i % NEGROS.length], rotulo: 'bandido', x: a.x, z: a.z, yaw: Math.atan2(-a.nx, -a.nz), clip: 'esperar', malo: true, tool: 'revolver', vida: 1, tiro: R(1.5, 3) }); p.piensa = (o, dt) => this.bandido(n, o, dt); p.habla = () => n.fase === 'acecho' && this.alto(n); n.malos.push(p) }
        n.fin = () => { if(m.corte) { m.corte = null; L.corte = null } }; n.fuera = (d, w) => side(d, w); n.dentro = dentro; if(dentro) { this.train.whistle(); this.ui.toast('¡El tren frena de golpe! Hay troncos en la vía') } else n.pista = 'Han cortado la vía con troncos. ¡Están asaltando el tren!'
    }
    maquinista(n)
    {
        if(!n.hecho) return this.escena(n.man, 'Haz como que no me conoces, que esos no se andan con bromas. Si tienes con qué, échame una mano.', [['Déjamelo a mí', null], ['Yo no he visto nada', null]], 'negar')
        if(n.tren?.corte && n.tren.corte.sale === null) return this.escena(n.man, 'Se acabó el susto. Ahora hay que quitar esos troncos de la vía, que venimos con retraso.', [['Los aparto yo', null], ['Apáñate tú', () => { n.auto = Math.min(n.auto, 3) }]], 'hablar')
        return this.escena(n.man, n.ayuda ? 'En mi tren ya no pagas billete en la vida. Bueno, nadie lo paga, pero tú menos.' : '¡Al tren, que salimos!', [['Buen viaje', null]], 'saludar')
    }
    // aparta los troncos y el tren sigue
    despeja(n, ayuda)
    {
        if(n.quita) return; n.quita = 0.001; this.colliders.remove(n.solidos); n.solidos = []; n.ayuda = ayuda; n.tren.corte.sale = 20; const m = n.man; m.clip = 'saludar'; if(ayuda) { const k = 35 + Math.floor(Math.random() * 35); this.gana(k); this.cuenta(3); this.gente.say(m, `¡Así se hace! Ten, ${k} dólares de parte de la compañía. ¡Al tren!`, 6) } else this.gente.say(m, '¡Vía libre! ¡Al tren, que salimos!', 5)
        this.ui.toast('El tren sale en unos segundos')
    }
    enVia(n, dt)
    {
        const c = n.tren.corte, P = this.player, m = n.man; if(!c) { n.tren = null; n.fijo = false; return }
        if(!c.parado) { if(n.t > 90) this.cierra(); return }
        // banquetas para bajar de los coches, que aquí no hay andén
        const v = n.tren.convoy, open = !!v?.cars && v.open && (c.sale ?? 9) > 2.2; if(open !== !!n.bancos) { if(open) { n.bancos = new THREE.Group(); const wood = stuff('barnwood'), put = (g, x, y, z) => { const o = new THREE.Mesh(g, wood); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o }, top = new THREE.BoxGeometry(0.74, 0.045, 0.42), leg = new THREE.BoxGeometry(0.05, 0.42, 0.34), bar = new THREE.BoxGeometry(0.6, 0.06, 0.03); for(const k of [2, 3, 4]) for(const e of [-1, 1]) { const w = v.world(k, e * 7.77, v.side * 2.24), g = new THREE.Group(); g.add(put(top, 0, 0.268, 0), put(leg, -0.3, 0.04, 0), put(leg, 0.3, 0.04, 0), put(bar, 0, 0.16, 0)); g.position.set(w.x, 0, w.z); g.rotation.y = v.boxes[k].rot; n.bancos.add(g) } this.scene.add(n.bancos); n.cosas.push(n.bancos) } else { n.bancos.removeFromParent(); n.bancos = null } }
        if(!n.visto) { n.visto = true; n.fijo = false; if(n.dentro) this.ui.toast(this.vida.bolsa.rifle ? 'Bandidos junto a la máquina. Puedes bajar del tren' : 'Bandidos junto a la máquina. Vienen a por los viajeros') }
        if(!n.hecho)
        {
            if(m.clip !== 'celebrar' && n.fase === 'acecho') m.clip = 'celebrar'; if(n.fase === 'acecho') n.espera += dt; if(n.fase === 'pelea' && !m.huye) { m.huye = true; const a = n.fuera(-17, 2.7); m.pace = 3; m.ve = { x: a.x, z: a.z }; m.clip = 'esperar' }
            if(n.fase === 'acecho' && (n.espera > 40 && P.aboard || n.espera > 150)) { n.fase = 'huida'; n.hecho = true; if(P.aboard) { const k = Math.min(150, Math.round(this.vida.dinero * 0.15)); this.vida.dinero -= k; this.vida.changed?.(); this.ui.toast(k ? `Los bandidos recorren los coches y te quitan ${k} $` : 'Los bandidos recorren los coches. No llevas nada que robar') } }
            return
        }
        if(c.sale === null)
        {
            if(n.auto === undefined) { n.auto = 45; m.clip = 'saludar'; const a = n.fuera(-6, 2.9); m.pace = 1.5; m.ve = { x: a.x, z: a.z }; this.gente.say(m, '¡Se han ido! ¿Quién me ayuda con los troncos?', 5); const bag = n.accion; n.accion = () => bag?.() ?? (!n.quita && c.sale === null && !this.obra && !P.aboard && Math.hypot(n.x - P.position.x, n.z - P.position.z) < 3.4 ? { label: 'Apartar los troncos', run: () => { P.heading = Math.atan2(n.x - P.position.x, n.z - P.position.z); this.faena(null, 'empujar', null, 4.5, 'Empujas con todas tus fuerzas…', () => { if(n === this.now && n.tren) this.despeja(n, true) }) } } : null) }
            if(!this.obra && (n.auto -= dt) < 0) this.despeja(n, false)
        }
        else
        {
            const b = n.fuera(0, -1); n.quita = Math.min(1, n.quita + dt / 1.8); n.troncos.forEach((g, i) => { const k = Math.max(0, Math.min(1, n.quita * 1.6 - i * 0.3)), e = k * k * (3 - 2 * k); g.userData.at ??= g.position.clone(); const w = 3.4 + i * 0.62, x = g.userData.at.x + b.nx * -w * e, z = g.userData.at.z + b.nz * -w * e, low = this.player.terrain(x, z, 0.4) + 0.2; g.position.set(x, g.userData.at.y + (low - g.userData.at.y) * Math.max(0, e * 1.5 - 0.5), z); g.rotation.y = n.rot + e * (Math.PI / 2 + i * 0.08) + (1 - e) * 0.1 })
            const v = this.train.cur, k = v.m === n.tren && v.aboard(P.position), q = k ? v.local(k, P.position.x, P.position.z) : null; if(q && Math.abs(q[1]) > 1.2 && Math.abs(q[0]) > 7.3) c.sale = Math.max(c.sale, 2.6) // nadie en el estribo
            c.sale -= dt; if(c.sale < 0) { this.train.whistle(); n.tren.corte = null; n.tren.line.corte = null; n.tren = null; this.figurantes.quita(m); n.gente = n.gente.filter(q => q !== m) }
        }
    }

    // te pones con algo unos segundos, al lado de alguien
    faena(p, clip, tool, time, text, end) { const P = this.player; this.obra = { clip, time, t: 0, end }; this.ui.toast(text); if(p) P.heading = Math.atan2(p.x - P.position.x, p.z - P.position.z); void tool }

    update(dt)
    {
        const P = this.player, p = P.position, g = this.obra; if(g) { g.t += dt; const c = P.character.clips[g.clip]; if(g.t >= g.time || P.speed > 0.7 && g.t > 0.5 || P.busy || !c) { this.obra = null; P.working = null; if(g.t >= g.time) g.end() } else P.working = { pose: { name: g.clip, time: g.t % c.duration, fade: 8 } } }
        const n = this.now; if(!n)
        {
            if(P.aboard && this.train?.cur.rider && this.train.cur.speed > 6 && !this.encargo?.() && (this.relojTren -= dt) < 0) { this.relojTren = this.asalta() ? R(480, 900) : 4; return }
            const quiet = P.aboard || this.interiors.current || P.swimming || this.fieras.on || this.gente.shut || this.fieras.poblado(p) < 40 || this.encargo?.(); if(!quiet) this.reloj -= dt * (P.speed > 0.5 ? 1 : 0.15); if(this.reloj < 0) { this.reloj = this.surge() ? R(110, 210) : 9 } return
        }
        n.t += dt; const d = Math.hypot(n.x - p.x, n.z - p.z), near = n.gente.some(q => !q.fuera && q.d < 26)
        if(n.aviso && d < 22) { this.gente.say(n.aviso[1], n.aviso[0], 3.5); n.aviso = null } if(n.pista && d < 24) { this.ui.toast(n.pista); n.pista = null }
        if(n.tren) { this.enVia(n, dt); if(this.now !== n) return }
        if(n.malos && !n.hecho && n.fase !== 'habla') { const left = n.malos.filter(q => !q.rendido && !q.ido); if(!left.length) { if(n.malos.some(q => q.rendido)) this.botin(n); else { n.hecho = true } } else if(n.lejos > 6) { n.hecho = true; n.fase = 'huida' } }
        if(!n.fijo && (d > 175 || n.hecho && d > 70 && !near && n.t > 20)) this.cierra()
    }
    action() { return this.now?.accion && !this.player.busy ? this.now.accion() : null }
}
const clampf = (v, a, b) => Math.max(a, Math.min(b, v))
