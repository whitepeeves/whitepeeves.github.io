import * as THREE from 'three/webgpu'
import { waterAt, shore, valley } from '../world/wild.js'
import { capaDe } from '../world/animales/Rebano.js'
import { lejos, rumbo } from './Vida.js'

// El caballo del jugador: acercarse despacio a uno salvaje, aguantar sus botes hasta que se deja, y desde entonces es tuyo. Coge confianza
// montándolo, dándole de comer y cepillándolo; con ella corre más, viene de más lejos y no se asusta. Cómo mueve las patas está en
// world/animales/Cuadrupedo.js; aquí, por dónde va, quién lo lleva y cómo se sienta el jinete.
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const PASO = 1.8, TROTE = 4.1, SEAT = 0.475, ANCHO = 0.44
export const NOMBRES = ['Trueno', 'Canela', 'Lucero', 'Bravo', 'Niebla', 'Relámpago', 'Azabache', 'Moro', 'Centella', 'Romero', 'Tizón', 'Duque', 'Estrella', 'Vendaval', 'Galán', 'Paloma', 'Zarco', 'Fandango', 'Lince', 'Sultán']
export const LAZO = [[0, 'Desconfiado'], [25, 'Se deja llevar'], [55, 'Buen compañero'], [85, 'Inseparables']]
export const lazo = (fe) => LAZO.reduce((n, [k], i) => fe >= k ? i : n, 0)
export const PIENSO = { manzana: 9, hortaliza: 7, maiz: 5, trigo: 4 } // lo que le gusta, y cuánta confianza da

export class Montura
{
    constructor({ animals, player, vida, colliders, vapour, sound, ui, gente })
    {
        Object.assign(this, { animals, player, vida, colliders, vapour, sound, ui, gente }); this.aire = 1; this.V = [0, 0, 0]; this.modo = null; this.mio = null; this.t = 0
        this.hud = document.getElementById('montura'); this.barra = this.hud.querySelector('.aire i'); this.nombreHud = this.hud.querySelector('b'); this.doma = document.getElementById('doma'); this.aguja = this.doma.querySelector('.aguja'); this.avance = this.doma.querySelector('.avance i')
    }
    // la malla con silla se prepara al cargar, aunque aún no haya caballo
    prepara() { const a = this.animals.ensillar({ x: 0, z: 0, size: 1, propio: true, fuera: true, area: { x: 0, z: 0, r: 7 } }); a.group = null; a.fe = 1; a.pisa = { x: 0, z: 0, r: 0.6, moving: true, off: true }; this.colliders.circles.push(a.pisa); this.mio = a; a.rig.onStep = (l) => this.casco(a, l); this.trae() }
    // de lo guardado al mundo
    trae()
    {
        const a = this.mio, c = this.vida.caballo; if(!a) return; if(this.player.montura) this.baja(true); if(!c) { a.fuera = true; a.pisa.off = true; return }
        Object.assign(a, { x: c.x, z: c.z, yaw: c.yaw, seed: c.seed, size: c.size, fuera: false, mando: null, speed: 0, awake: false }); this.planta(a, true); this.para(a)
    }
    get nombre() { return NOMBRES[this.vida.caballo?.n ?? 0] }
    // lo que da de sí: según salió, y según se fía de ti
    tope(a) { const c = a === this.mio ? this.vida.caballo : null; return (8.6 + (a.seed * 7.31 % 1) * 2.6) * (c ? 0.84 + c.fe / 100 * 0.2 : 0.8) }

    // ── el suelo bajo sus cascos: altura y cuesta
    piso(x, z, y) { return this.player.groundAt(x, z, y, 0.5) }
    planta(a, now = false, dt = 0.016)
    {
        const y0 = (a.base ?? this.player.terrain(a.x, a.z, 50)), s = Math.sin(a.yaw), c = Math.cos(a.yaw), y = this.piso(a.x, a.z, now ? this.player.terrain(a.x, a.z, 50) + 0.1 : y0), agua = this.agua(a.x, a.z), hondo = agua !== null && agua - y > 1.15
        const f = this.piso(a.x + s * 0.8, a.z + c * 0.8, y0), b = this.piso(a.x - s * 0.8, a.z - c * 0.8, y0), k = hondo ? 0 : clamp((f - b) / 1.6, -0.55, 0.55), want = hondo ? agua - 1.2 + Math.sin(this.t * 2.2) * 0.03 : Math.max(y, (f + b) / 2 - 0.12)
        a.nada = hondo; a.base = now ? want : damp(a.base ?? want, want, want > a.base ? 14 : 11, dt); a.cuesta = now ? k : damp(a.cuesta ?? 0, k, 8, dt)
        const tip = a.cuesta + (a.bote ?? 0); a.gx = tip * s; a.gz = tip * c; a.y = 0; a.g = a.base + (a.alto ?? 0)
    }
    agua(x, z) { return this.player.water(x, z) }

    // ── un paso de su camino: quiere ir a `want` m/s hacia `aim`. Gira según la velocidad, no atraviesa nada y no se tira por un cortado
    anda(a, dt, want, aim, { salta = false, ligero = 1 } = {})
    {
        const turn = wrap(aim - a.yaw), t = Math.abs(turn); if(t > 1.9 && a.speed > 3) want = 0.8; else if(t > 0.6) want *= lerp(1, 0.45, clamp((t - 0.6) / 1.4, 0, 1)); if(a.nada) want = Math.min(want, 1.9)
        const up = a.cuesta ?? 0; want *= 1 - clamp(up, -0.2, 0.55) * 0.9; const nieve = this.player.snow && !a.nada ? this.player.snow.drag(a.x, a.z, a.base) : 1; want *= lerp(1, nieve, 0.55)
        a.speed += clamp(want - a.speed, -dt * (want < 0.1 ? 6.5 : 4.5), dt * (a.speed < 3 ? 3.8 : 3.2)); if(want < 0.05 && a.speed < 0.08) a.speed = 0
        const most = (a.speed > 0.15 || want > 0.1 ? lerp(2.1, 1.05, clamp(a.speed / 10, 0, 1)) : 0) * ligero; a.spin = damp(a.spin ?? 0, clamp(turn * 3.4, -most, most), 7, dt); a.yaw += a.spin * dt
        const s = Math.sin(a.yaw), c = Math.cos(a.yaw), v = a.speed * dt, C = this.colliders, feet = a.base + (a.alto ?? 0), from = { x: a.x, z: a.z }; if(v <= 0) return true
        // una valla o un tronco por delante, a buen paso: salta
        if(!a.alto && !a.vy && a.speed > 3.6 && !a.nada)
        {
            const d = 0.9 + a.speed * 0.26, top = Math.max(C.column(a.x + s * d, a.z + c * d, 0.02, feet), C.column(a.x + s * (d - 0.35), a.z + c * (d - 0.35), 0.02, feet)) - a.base; if(top > 0.42 && top < 1.45 || salta) { a.vy = Math.sqrt(2 * 13 * Math.max(0.75, Math.min(1.5, top) + 0.42)); a.alto = 0.001; this.sound?.body('jump') }
        }
        else if(salta && !a.alto && !a.vy && a.speed > 1.5 && !a.nada) { a.vy = 4.6; a.alto = 0.001 }
        a.x += s * v; a.z += c * v; const own = a.pisa, was = own?.off; if(own) own.off = true
        const L = a.largo ?? 1; for(const o of [0.85 * L, 0.1, -0.6 * L]) { const p = { x: a.x + s * o, z: a.z + c * o }, q = { ...p }; C.resolve(p, a.ancho ?? ANCHO, feet, 0.46); a.x += p.x - q.x; a.z += p.z - q.z } if(own) own.off = was
        const no = (x, z) =>
        {
            const g = this.piso(x + s * 0.9, z + c * 0.9, a.base), here = this.piso(x, z, a.base); if(g - here > 1.05 || g - a.base > 1.5 || (!a.alto && here - a.base > 0.9) || (!a.alto && a.base - g > 2.4 && this.agua(x + s, z + c) === null)) return true
            if(this.player.interiors?.floorAt(x + s * 0.7, z + c * 0.7, a.base) != null || this.player.minas?.floorAt(x, z, a.base) != null && this.player.minas.tunel?.floorAt(x, z, a.base) == null) return true
            return !valley(x, z) && shore(x, z) < -45 && shore(x, z) < shore(from.x, from.z)
        }
        if(no(a.x, a.z)) { if(!no(a.x, from.z)) a.z = from.z; else if(!no(from.x, a.z)) a.x = from.x; else { a.x = from.x; a.z = from.z } }
        const went = Math.hypot(a.x - from.x, a.z - from.z), ok = went > v * 0.55; if(!ok) a.speed = Math.max(went / Math.max(dt, 1e-3), a.speed * (1 - Math.min(1, dt * 7)))
        return ok
    }
    vuela(a, dt) { if(!a.alto && !a.vy) return; a.vy -= 13 * dt; a.alto = Math.max(0, a.alto + a.vy * dt); if(a.alto <= 0) { a.alto = 0; a.vy = 0; this.polvo(a, 7); this.sound?.body('hop') } }
    polvo(a, n) { if(a.nada) return; for(let i = 0; i < n; i++) { const q = Math.random() * 6.28; this.vapour.emit(a.x + Math.cos(q) * 0.4, a.base + 0.08, a.z + Math.sin(q) * 0.4, Math.cos(q) * 0.7, 0.3 + Math.random() * 0.3, Math.sin(q) * 0.7, { life: 0.9, size: 0.18, grow: 3, alpha: 0.13, tone: 0.62, drag: 2.4, rise: 0.12, fade: 1.6, soft: true }) } }
    // cascos: sonido, y tierra que saltan al galope
    casco(a, l)
    {
        const p = this.player.position, d = Math.hypot(a.x - p.x, a.z - p.z); if(d > 40 || a.nada || a.alto > 0.05) return; const S = this.sound, soft = this.player.snow?.at(a.x, a.z, a.base) > 0.04 ? 0.4 : 1, duro = this.player.caminos?.at(a.x, a.z) > 1, r = 0.9 + Math.random() * 0.2, g = (0.13 + Math.min(1, a.speed / 9) * 0.17) / (1 + d * 0.12) * soft
        if(S?.ready) { S.puff({ f: (duro ? 1500 : 640) * r, q: duro ? 2.6 : 1.5, gain: g * (duro ? 1.1 : 0.8), decay: duro ? 0.045 : 0.06, pan: 0 }); S.puff({ f: 125 * r, q: 1.3, gain: g * 1.5, decay: 0.09, pan: 0 }) }
        if(a.speed > 5.5 && l && soft === 1 && Math.random() < 0.7) this.vapour.emit(l.x, a.base + 0.05, l.z, -Math.sin(a.yaw) * 0.8, 0.5, -Math.cos(a.yaw) * 0.8, { life: 0.8, size: 0.13, grow: 4, alpha: 0.12, tone: 0.6, drag: 2.6, rise: 0.1, fade: 1.6, soft: true })
    }

    // un punto del caballo (hueso y sitio en reposo) en el mundo
    punto(a, bone, x, y, z)
    {
        const V = a.rig.pose.point(a.rig.rig.at[bone], x, y, z, this.V), c = Math.cos(a.yaw) * a.size, s = Math.sin(a.yaw) * a.size, px = a.x + c * V[0] + s * V[2], pz = a.z + c * V[2] - s * V[0]
        return { x: px, y: a.g + V[1] * a.size + a.gx * (px - a.x) + a.gz * (pz - a.z), z: pz }
    }

    // ── montar y bajar
    sube(a)
    {
        const p = this.player; if(p.busy || !p.grounded) return; const side = Math.sin(a.yaw) * (p.position.z - a.z) - Math.cos(a.yaw) * (p.position.x - a.x) > 0 ? -1 : 1
        this.a = a; this.modo = 'sube'; this.k = 0; this.lado = side; this.de = { ...p.position }; this.giro = p.heading; a.mando = 'montado'; a.speed = 0; a.w = {}; if(a.rig.lie) a.rig.lie = 0; if(a.pisa) a.pisa.off = true; a.base ??= this.player.terrain(a.x, a.z, p.position.y + 0.5); p.montura = this; p.velocity.set(0, 0, 0); this.salvaje = a !== this.mio; this.sound?.body('hop')
    }
    baja(now = false)
    {
        const a = this.a, p = this.player; if(!a) return; if(now || this.modo === 'sube') { this.suelta(); p.montura = null; return }
        this.modo = 'baja'; this.k = 0; const at = (e) => ({ x: a.x + Math.cos(a.yaw) * e * 0.95, z: a.z - Math.sin(a.yaw) * e * 0.95 }), l = at(1), r = at(-1); this.lado = p.clear(l.x, l.z, a.base) && Math.abs(this.piso(l.x, l.z, a.base) - a.base) < 0.8 ? 1 : -1; const q = this.lado > 0 ? l : r; this.a_ = { ...q, y: this.piso(q.x, q.z, a.base) }
    }
    // ya no lo lleva nadie: se queda por aquí
    suelta() { const a = this.a; this.modo = null; this.a = null; this.doma.hidden = true; if(!a) return; a.bote = 0; if(a === this.mio) this.para(a); else { a.mando = null; if(a.body) { a.body.x = a.x; a.body.z = a.z } } }
    // dónde quedaría el jinete si se guardara ahora
    junto() { const a = this.a, x = a.x + Math.cos(a.yaw) * 1.3, z = a.z - Math.sin(a.yaw) * 1.3; this.apunta(); return { x, y: this.piso(x, z, a.base), z } }
    para(a) { a.mando = null; a.area = { x: a.x, z: a.z, r: 6 }; a.pisa.x = a.x; a.pisa.z = a.z; a.pisa.off = false; this.animals.choose(a, 'look'); this.apunta() }
    apunta() { const a = this.mio, c = this.vida.caballo; if(!a || !c) return; c.x = a.x; c.z = a.z; c.yaw = wrap(a.yaw) }

    // cada fotograma, montado (lo llama Player.update en vez de andar)
    lleva(dt, input, wish, state)
    {
        const a = this.a, p = this.player, busy = this.modo !== 'monta'; this.t += dt; let bow = 0.05, botes = 0
        if(this.modo === 'monta')
        {
            // al paso, al trote y, con Mayúsculas, al galope mientras le quede aire
            this.sigue = wish.mag > 0.3 ? (this.sigue ?? 0) + dt : 0; const run = input.run && wish.mag > 0.3, tope = this.tope(a), fondo = 1 + (this.vida.caballo?.fe ?? 0) / 100; if(this.sueltaPronto) wish = { x: 0, z: 0, mag: 0 }
            this.aire = clamp(this.aire + dt * (a.speed > 5 ? -0.036 / fondo : a.speed > 2.4 ? 0.03 : 0.085), 0, 1); if(this.aire <= 0.01) this.cansado = true; else if(this.aire > 0.25) this.cansado = false
            const want = wish.mag < 0.1 ? 0 : (run ? this.cansado ? 5 : tope : this.sigue > 1.1 ? TROTE : PASO) * wish.mag; const miedo = (this.susto = Math.max(0, (this.susto ?? 0) - dt)) > 0; this.anda(a, dt, miedo ? tope : want, miedo ? this.huir : wish.mag > 0.1 ? Math.atan2(wish.x, wish.z) : a.yaw, { salta: input.jump, ligero: miedo ? 2 : 1 })
            a.w = { neck: a.speed > 5 ? -0.16 : wish.mag > 0.1 ? -0.04 : 0, alert: 0.3, lookYaw: clamp((a.spin ?? 0) * 0.35, -0.5, 0.5), pant: this.aire < 0.4 ? 1 : 0 }
            bow = lerp(0.04, 0.34, smooth(4.5, 9, a.speed)) - (a.vy > 0 ? -0.2 : 0) + clamp(a.cuesta ?? 0, -0.4, 0.4) * 0.5; if(this.sueltaPronto && a.speed < 0.5) { this.sueltaPronto = false; this.baja() }
            if(a === this.mio) { const c = this.vida.caballo; this.lejos = (this.lejos ?? 0) + a.speed * dt; if(this.lejos > 260) { this.lejos = 0; this.confia(1); c.li = Math.max(0, c.li - 3); c.ha = Math.max(0, c.ha - 2) } }
        }
        else if(this.modo === 'doma') { botes = this.bota(dt, input, wish); if(!this.a) return p.move(dt, input, wish, state) }
        if(this.modo !== 'doma') this.vuela(a, dt); this.planta(a, false, dt); a.rig.update(dt, a.w)

        // el jinete: cadera en la silla, pies en los estribos y manos en las riendas (a pelo, en las crines)
        const sv = this.salvaje, seat = this.punto(a, 'lomo', 0, sv ? 1.45 : 1.49, sv ? 0.06 : -0.03), foot = (e) => sv ? this.punto(a, 'lomo', e * 0.37, 0.86, 0.12) : this.punto(a, 'lomo', e * 0.392, 0.905, 0.17), hand = (e) => sv ? this.punto(a, 'cruz', e * 0.09, 1.66, 0.42) : this.punto(a, 'cruz', e * 0.05 , 1.7, 0.3 - (e < 0 ? 0.05 : 0)); let legs = [1, -1].map(e => ({ at: foot(e), w: 1, out: 0.62, pitch: 0.12 })), hands = [1, -1].map(e => ({ at: hand(e), w: 1 })), body = { x: seat.x, y: seat.y - SEAT, z: seat.z }, yaw = a.yaw
        if(this.modo === 'sube' || this.modo === 'baja')
        {
            // se sube por un lado: un pie en el estribo, el otro pasa por encima de la grupa
            this.k += dt / (this.modo === 'sube' ? 1.05 : 0.9); const k = clamp(this.modo === 'sube' ? this.k : 1 - this.k, 0, 1), e = this.lado, g = this.modo === 'sube' ? this.de : this.a_, by = { x: a.x + Math.cos(a.yaw) * e * 0.62, z: a.z - Math.sin(a.yaw) * e * 0.62 }, u1 = smooth(0, 0.3, k), u2 = smooth(0.22, 0.68, k), u3 = smooth(0.52, 0.95, k)
            const x1 = lerp(g.x, by.x, u1), z1 = lerp(g.z, by.z, u1); body = { x: lerp(x1, body.x, u3), z: lerp(z1, body.z, u3), y: lerp(g.y, body.y + lerp(0.12, 0, u3), u2) }
            const near = foot(e), far = foot(-e), rump = this.punto(a, 'pelvis', e * 0.05, 1.86, -0.5), t = smooth(0.4, 0.95, k), sw = t < 0.5 ? [body, rump, t * 2] : [rump, far, t * 2 - 1], ground = { x: body.x - Math.sin(a.yaw) * 0.12, y: Math.max(g.y, body.y - 0.02), z: body.z - Math.cos(a.yaw) * 0.12 }, A = sw[0] === body ? ground : sw[0], swing = { x: lerp(A.x, sw[1].x, sw[2]), y: lerp(A.y, sw[1].y, sw[2]), z: lerp(A.z, sw[1].z, sw[2]) }
            const up = { at: near, w: smooth(0.02, 0.2, k), out: 0.3, pitch: 0.1 }, over = { at: swing, w: smooth(0.2, 0.4, k), out: 0.5, pitch: -0.3 }; legs = e > 0 ? [up, over] : [over, up]; const horn = this.punto(a, 'lomo', 0, 1.7, 0.2), cant = this.punto(a, 'lomo', 0, 1.66, -0.28), w = smooth(0, 0.15, k), l = smooth(0.7, 1, k)
            hands = [0, 1].map(i => { const h = (e > 0) === (i === 0) ? horn : cant, q = hands[i].at; return { at: { x: lerp(h.x, q.x, l), y: lerp(h.y, q.y, l), z: lerp(h.z, q.z, l) }, w } }); yaw = lerp(0, 1, u3); const facing = a.yaw - e * Math.PI / 2; yaw = facing + wrap(a.yaw - facing) * u3; const start = this.modo === 'sube' ? this.giro : facing; yaw = start + wrap(yaw - start) * smooth(0, 0.25, k)
            if(this.k >= 1) { if(this.modo === 'sube') { this.modo = sv ? 'doma' : 'monta'; if(sv) this.empieza() } else { p.position.set(this.a_.x, this.a_.y, this.a_.z); p.heading = a.yaw - e * Math.PI / 2; this.suelta(); p.montura = null; p.grounded = true; p.fallFrom = p.position.y; p.air = 0; p.speed = 0; return } }
        }
        p.position.set(body.x, body.y, body.z); p.heading = yaw; p.velocity.set(Math.sin(a.yaw) * a.speed, 0, Math.cos(a.yaw) * a.speed); p.speed = a.speed; p.grounded = true; p.fallFrom = p.position.y; p.air = 0
        state.pose = !busy || this.modo === 'doma' || (this.modo === 'sube' ? this.k > 0.55 : this.k < 0.45) ? { name: 'sit', time: 1.2, fade: 9 } : null; state.legs = legs; state.hands = hands; state.bow = bow + botes; state.bank = clamp(-(a.spin ?? 0) * a.speed * 0.02, -0.16, 0.16); state.sitting = this.modo === 'monta' || this.modo === 'doma'
    }

    // ── domar: bota y se revuelve; hay que echar el cuerpo al lado contrario hasta que se rinde
    empieza() { this.eq = 0; this.tira = Math.random() < 0.5 ? 1 : -1; this.tiempo = 0; this.cambio = 1.4; this.rinde = 0; this.doma.hidden = false; this.rumbo = this.a.yaw; this.ui.toast('¡Agárrate! Con A y D, mantén la aguja en el centro') }
    bota(dt, input, wish)
    {
        const a = this.a, dur = 9 + (a.seed * 5 % 1) * 5; this.tiempo += dt; if((this.cambio -= dt) < 0) { this.cambio = 0.7 + Math.random() * 1.3; if(Math.random() < 0.7) this.tira *= -1; this.rumbo += this.tira * (0.8 + Math.random()) }
        const cansa = 1 - this.rinde * 0.45, side = input.x || 0; this.eq += dt * (this.tira * (0.85 + 0.5 * Math.min(1, this.tiempo / 5)) * cansa + this.eq * 0.55 + side * 1.75); this.rinde = clamp(this.rinde + dt / dur * (Math.abs(this.eq) < 0.45 ? 1.25 : 0.55), 0, 1)
        const T = this.tiempo * 7.2, buck = Math.sin(T) * cansa; a.bote = buck * 0.5; a.alto = Math.max(0, Math.sin(T * 1 + 0.6)) * 0.42 * cansa; this.anda(a, dt, 2.6 * cansa, this.rumbo, { ligero: 1.6 }); a.w = { neck: -0.1 + buck * 0.4, tail: 0.9, alert: 1 }
        if(Math.sin(T + 0.6) < -0.92 && !this.golpe) { this.golpe = true; this.polvo(a, 4); this.casco(a) } else if(Math.sin(T + 0.6) > 0) this.golpe = false
        this.aguja.style.left = clamp(50 + this.eq * 50, 0, 100) + '%'; this.doma.classList.toggle('mal', Math.abs(this.eq) > 0.6); this.avance.style.width = this.rinde * 100 + '%'
        if(Math.abs(this.eq) >= 1) { this.tirado(); return 0 }
        if(this.rinde >= 1) { this.doma.hidden = true; a.bote = 0; a.alto = 0; this.quedatelo(a); this.modo = 'monta' }
        return -buck * 0.35 - 0.08
    }
    tirado()
    {
        const a = this.a, p = this.player, e = Math.sign(this.eq); this.suelta(); p.montura = null; a.alto = 0; a.vy = 0; a.fe = 0.4; a.awake = true; this.animals.scare(a, { shy: 4, run: 6 })
        const x = a.x + Math.cos(a.yaw) * e * -1.3, z = a.z - Math.sin(a.yaw) * e * -1.3; p.position.set(x, this.piso(x, z, a.base) + 0.9, z); p.velocity.set(Math.cos(a.yaw) * -e * 3, 1.5, Math.sin(a.yaw) * e * 3); p.grounded = false; p.fallFrom = p.position.y + 1.6; p.air = 0; p.rose = 0
        this.vida.salud = Math.max(5, this.vida.salud - 7); this.vida.changed?.(); this.ui.toast('¡Al suelo! Acércate otra vez cuando se calme')
    }
    // el salvaje deja su manada y pasa a ser el tuyo, ya ensillado
    quedatelo(w)
    {
        const a = this.mio, old = this.vida.caballo; Object.assign(a, { x: w.x, z: w.z, yaw: w.yaw, seed: w.seed, size: w.size, base: w.base, cuesta: w.cuesta, speed: w.speed, spin: w.spin, bote: 0, alto: 0, vy: 0, fuera: false, mando: 'montado', awake: true }); a.rig.reset(); a.pisa.off = true
        w.fuera = true; w.mando = null; if(w.body) w.body.off = true; if(w.group) w.group.items = w.group.items.filter(q => q !== w); this.a = a; this.salvaje = false; this.aire = 0.7
        let n = Math.floor(Math.random() * NOMBRES.length); if(old && n === old.n) n = (n + 1) % NOMBRES.length; this.vida.caballo = { n, seed: w.seed, size: w.size, fe: 10, li: 45, ha: 60, x: a.x, z: a.z, yaw: a.yaw }; this.vida.changed?.()
        this.ui.toast(`¡Es tuyo! Se llama ${this.nombre}, un ${capaDe(a.seed)}. Con X lo llamas`); this.sound?.gleam(); this.onNews?.('caballo')
    }

    confia(n) { const c = this.vida.caballo; if(!c) return; const was = lazo(c.fe); c.fe = clamp(c.fe + n * (c.li < 25 || c.ha < 15 ? 0.5 : 1), 0, 100); if(lazo(c.fe) > was) this.ui.toast(`${this.nombre}: ${LAZO[lazo(c.fe)][1].toLowerCase()}. ${['', 'Corre más y aguanta más', 'Viene desde donde esté', 'No le asusta nada'][lazo(c.fe)]}`); this.vida.changed?.() }

    // una fiera cerca: si aún no se fía del todo, se desboca un momento
    asusta(x, z) { const c = this.vida.caballo; if(this.modo !== 'monta' || !c || c.fe >= 85 || this.susto > 0 || this.t < (this.calma ?? 0)) return; this.calma = this.t + 14; this.susto = 1.9; this.huir = Math.atan2(this.a.x - x, this.a.z - z); this.a.bote = 0; this.ui.toast(`${this.nombre} se desboca. ¡Agárrate!`) }

    // ── cuidarlo a pie
    come(id) { const c = this.vida.caballo; if(c.ha > 96) return 'No tiene más hambre'; if(!this.vida.take(id)) return null; c.ha = clamp(c.ha + 18, 0, 100); this.confia(PIENSO[id] * 0.6); const a = this.mio; this.animals.choose(a, 'chew'); a.until = 5; return `${this.nombre} se lo come de tu mano` }
    cepilla() { this.gesto('rastrillar', 5, () => { const c = this.vida.caballo; this.confia((100 - c.li) * 0.09); c.li = 100; this.ui.toast(`${this.nombre} queda reluciente`) }) }
    caricia() { this.gesto('coger', 1.8, () => { const now = performance.now(); if(now - (this.mimo ?? -1e9) > 60000) { this.mimo = now; this.confia(2) } this.ui.toast(`«Buen chico, ${this.nombre}»`) }) }
    gesto(clip, time, end) { const p = this.player, a = this.mio; if(p.busy || !p.character.clips[clip]) return; p.heading = Math.atan2(a.x - p.position.x, a.z - p.position.z); this.haciendo = { clip, time, t: 0, end }; this.animals.choose(a, 'doze'); a.until = time + 1 }
    libera() { const a = this.mio, n = this.nombre; this.vida.caballo = null; a.mando = 'solo'; this.adios = 14; this.ui.toast(`${n} se aleja al galope`); this.vida.changed?.() }

    // ── llamarlo: viene al galope, y si está lejísimos aparece por el camino
    silba()
    {
        const c = this.vida.caballo, a = this.mio, p = this.player.position; this.silbido(); if(this.player.montura) return; if(!c || !a) return this.ui.toast('Silbas, pero no tienes caballo. Busca una manada y doma uno'); if(this.player.minas?.within(p) || this.player.interiors?.current || this.player.aboard) return this.ui.toast('Aquí dentro no puede entrar')
        const d = Math.hypot(a.x - p.x, a.z - p.z), far = [140, 260, 1e9, 1e9][lazo(c.fe)]; if(d > far) return this.ui.toast(`${this.nombre} no te oye: está a ${lejos(d)} al ${rumbo(a.x - p.x, a.z - p.z)}`); if(d < 3) return
        if(d > 95) for(let i = 0; i < 40; i++) { const q = this.player.heading + Math.PI + (i % 2 ? 1 : -1) * i * 0.08, r = 60, x = p.x + Math.sin(q) * r, z = p.z + Math.cos(q) * r, y = this.player.terrain(x, z, p.y + 6), w = this.agua(x, z); if(w === null && Math.abs(y - p.y) < 14 && this.player.clear(x, z, y)) { a.x = x; a.z = z; a.yaw = Math.atan2(p.x - x, p.z - z); this.planta(a, true); a.awake = false; break } }
        a.mando = 'solo'; a.w = { neck: -0.05, alert: 1 }; a.pisa.off = true; this.atasco = 0; if(a.rig.lie) a.w.lie = 0
    }
    silbido() { const S = this.sound; if(!S?.ready) return; S.tone({ f: 1500, to: 2350, gain: 0.05, attack: 0.03, decay: 0.2 }); S.tone({ f: 2350, to: 1700, gain: 0.05, attack: 0.02, decay: 0.3, delay: 0.24 }) }
    viene(a, dt)
    {
        const p = this.player.position, go = this.adios > 0, tx = go ? a.x + Math.sin(this.fuga ??= Math.atan2(a.x - p.x, a.z - p.z)) * 30 : p.x, tz = go ? a.z + Math.cos(this.fuga) * 30 : p.z, d = Math.hypot(tx - a.x, tz - a.z)
        if(go && (this.adios -= dt) <= 0) { a.fuera = true; a.mando = null; this.fuga = null; return } if(!go && d < 2.7) { this.anda(a, dt, 0, a.yaw); if(a.speed < 0.2) { this.para(a); this.animals.choose(a, 'look') } return }
        // mira por dónde se puede: la primera dirección libre, empezando por la recta
        const aim = Math.atan2(tx - a.x, tz - a.z), C = this.colliders, open = (h) => { for(const r of [1.6, 3, 4.6]) { const x = a.x + Math.sin(h) * r, z = a.z + Math.cos(h) * r, top = C.column(x, z, 0.4, a.base) - a.base, g = this.piso(x, z, a.base) - a.base; if(top > 1.4 || top > 0.5 && a.speed < 3 || Math.abs(g) > 0.75 * r || this.player.interiors?.floorAt(x, z, a.base) != null) return false } return true }
        if((this.mira = (this.mira ?? 0) - dt) < 0) { this.mira = 0.18; this.via = aim; for(const o of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6]) { const s = o * (this.zurdo ? -1 : 1); if(open(aim + s)) { this.via = aim + s; break } } }
        const ok = this.anda(a, dt, go || d > 16 ? this.tope(a) * 0.85 : d > 6 ? TROTE : PASO, this.via ?? aim, { ligero: 1.5 }); this.atasco = ok ? Math.max(0, this.atasco - dt) : (this.atasco ?? 0) + dt; if(this.atasco > 1.2) { this.zurdo = !this.zurdo; this.atasco = 0.4; this.lio = (this.lio ?? 0) + 1; if(this.lio > 4) { this.lio = 0; this.para(a); this.ui.toast(`${this.nombre} no encuentra el paso hasta aquí`) } }
        a.w = { neck: -0.08, alert: 0.6, lookYaw: clamp(wrap(aim - a.yaw), -0.7, 0.7) }
    }

    // ── antes de mover los animales
    update(dt)
    {
        this.t += this.player.montura ? 0 : dt; const a = this.mio, p = this.player.position; if(!a) return
        const g = this.haciendo; if(g) { g.t += dt; if(g.t >= g.time || this.player.speed > 0.6 && g.t > 0.4 || this.player.busy) { this.haciendo = null; this.player.working = null; if(g.t >= g.time) g.end() } else this.player.working = { pose: { name: g.clip, time: g.t % this.player.character.clips[g.clip].duration, fade: 8 } } }
        if(!a.fuera && this.a !== a) { const near = Math.hypot(a.x - p.x, a.z - p.z) < 170; if(a.mando === 'solo') { this.viene(a, dt); if(!a.fuera) { this.vuela(a, dt); this.planta(a, false, dt) } } else if(near) { a.base ??= this.player.terrain(a.x, a.z, 50); this.planta(a, false, dt); a.pisa.x = a.x; a.pisa.z = a.z } }
        const c = this.vida.caballo; if(c) { c.ha = Math.max(0, c.ha - dt * 0.012); c.li = Math.max(0, c.li - dt * 0.006); if((this.nota = (this.nota ?? 0) + dt) > 4) { this.nota = 0; this.apunta() } }
        // los salvajes: despacio y hablándoles bajito se van fiando
        this.cerca = null; if(!this.player.montura) { let best = 9; for(const h of this.animals.herds) if(h.name === 'horse' && !h.silla) for(const w of h.items) { if(w.led || w.fuera || !w.awake) continue; const d = Math.hypot(w.x - p.x, w.z - p.z); if(d > 14) { w.fe = Math.max(0, (w.fe ?? 0) - dt * 0.05); continue } if(d < best) { best = d; this.cerca = w } } this.dist = best }
        const w = this.cerca; if(w && this.player.speed > 3 && this.dist < 7) w.fe = Math.max(0, (w.fe ?? 0) - dt * 0.8)
        this.pinta(dt)
    }
    pinta()
    {
        const on = !!this.player.montura && !this.player.montura.globo && this.modo !== 'doma' && !this.salvaje; if(this.hud.hidden === on) this.hud.hidden = !on; if(!on) return
        const c = this.vida.caballo, key = this.nombre + lazo(c?.fe ?? 0); if(this.key !== key) { this.key = key; this.nombreHud.textContent = this.nombre; this.hud.querySelector('small').textContent = LAZO[lazo(c?.fe ?? 0)][1] } const v = Math.round(this.aire * 100); if(v !== this.last) { this.last = v; this.barra.style.width = v + '%'; this.hud.classList.toggle('mal', v < 20) }
    }

    // ── lo que se puede hacer ahora con E y con F
    action()
    {
        if(this.player.montura) return this.modo === 'monta' ? { label: 'Desmontar', run: () => { this.sueltaPronto = true } } : null; if(this.player.busy || this.player.swimming) return null
        const a = this.mio, p = this.player.position; if(a && !a.fuera && a.mando !== 'montado' && this.vida.caballo && Math.hypot(a.x - p.x, a.z - p.z) < 1.9 && Math.abs(a.base - p.y) < 1.2) return { label: `Montar a ${this.nombre}`, run: () => this.sube(a), otro: { label: `Cuidar de ${this.nombre}`, run: () => this.onCuidar?.() } }
        const w = this.cerca; if(!w || this.dist > 8) return null; const fe = w.fe ?? 0
        if(fe >= 1) return this.dist < 2 ? { label: this.vida.caballo ? `Domarlo (y dejar libre a ${this.nombre})` : 'Saltar a su lomo', run: () => this.sube(w) } : null
        return { label: 'Hablarle bajito', run: () =>
        {
            const now = performance.now(), quick = now - (this.voz ?? -1e9) < 900; this.voz = now; const slow = this.player.speed < 2; w.fe = clamp(fe + (quick ? -0.12 : slow ? 0.26 : 0.05), 0, 1); this.animals.choose(w, 'alert'); w.w = { alert: 1, neck: -0.05 }; w.until = 5; w.speed = 0
            this.ui.toast(quick ? 'Más despacio, que se pone nervioso' : w.fe >= 1 ? 'Se fía de ti: acércate andando hasta su costado' : ['«So… tranquilo, bonito…»', '«Eso es, no pasa nada…»', '«Despacito, amigo…»'][Math.floor(Math.random() * 3)])
        } }
    }
}
