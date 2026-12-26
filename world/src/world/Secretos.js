// Lo que no sale en los mapas de la gente: tesoros enterrados con su plano, la mina que canta por la noche y los animales de los que se habla
// en los caminos. Se guarda en vida.aventura: `tesoros` (los 6 primeros bits, desenterrados; los 6 siguientes, mapas que tienes) y `leyendas`.
import * as THREE from 'three/webgpu'
import { MINAS } from './bocaminas.js'
import { stuff } from './mason.js'

const R = (a, b) => a + Math.random() * (b - a)
export const TESOROS = [
    { x: 41, z: -521, pista: 'Prado Alto. Al este de las casas, donde acaba la hierba segada.', da: { dinero: 90, medallon: 1 } }, { x: 352, z: -532, pista: 'El Oasis. A doce pasos del agua, por el lado del sol.', da: { dinero: 70, oro: 6 } },
    { x: -905, z: -1735, pista: 'Las secuoyas viejas. Entre dos que caben tres hombres abrazándolas.', da: { dinero: 120, medallon: 1 } }, { x: 1655, z: -420, pista: 'Los Llanos. Lejos del pueblo, donde pastan los caballos sueltos.', da: { dinero: 140, oro: 5 } },
    { x: -1300, z: -330, pista: 'La Ciénaga. En lo seco, que es poco.', da: { dinero: 110, medallon: 1 } }, { x: 120, z: -1420, pista: 'Nieve hasta la rodilla. Detrás de Nevada Alta, mirando a la sierra.', da: { dinero: 220, medallon: 2 } },
]
export const LEYENDAS = [
    { id: 'blanco', especie: 'stag', nombre: 'El Ciervo Blanco', x: -330, z: -1500, r: 45, size: 1.32, seed: 2.2, horas: [[5, 10], [16, 20]], huella: 'pezuñas de un ciervo enorme', pista: 'Nieves al oeste de Nevada Alta. Solo sale con el alba y al caer la tarde.', da: { medallon: 1 }, premio: 150 },
    { id: 'sombra', especie: 'wolf', nombre: 'Sombra', x: -1130, z: -640, r: 55, size: 1.5, seed: 3.2, horas: [[20, 24], [0, 5.5]], huella: 'un lobo del tamaño de un ternero', pista: 'Praderas de Poniente, de noche. Un lobo negro que caza solo.', da: { medallon: 1 }, premio: 180 },
    { id: 'tuerto', especie: 'bear', nombre: 'El Viejo Tuerto', x: 1010, z: -1640, r: 45, size: 1.55, seed: 2.2, horas: [[7, 19]], huella: 'garras de oso, dos veces mi mano', pista: 'Al norte, cerca del istmo. Un oso gris que ha visto pasar tres generaciones de cazadores.', da: { medallon: 2 }, premio: 260 },
]
const MAX = 63

export class Secretos
{
    constructor({ scene, player, vida, animals, caza, fieras, montura, ui, sound, paneles, minas, vapour, sucesos, colliders, trabajos }) { Object.assign(this, { scene, player, vida, animals, caza, fieras, montura, ui, sound, paneles, minas, vapour, sucesos, colliders, trabajos }); this.diablo = MINAS.find(m => m.id === 'diablo'); this.t = 0; this.canta = 4; this.luces = []; paneles.secretos = this; this.LEYENDAS = LEYENDAS; sucesos.onMapa = () => this.daMapa(); caza.leyendas = () => (this.vivas ?? []).map(v => v.a); const old = caza.onSaca; caza.onSaca = (a) => { old?.(a); if(a.leyenda) this.cobrada(a) } }
    prepara()
    {
        this.vivas = []; for(const l of LEYENDAS) { this.animals.herd(l.especie, [{ x: l.x, z: l.z, size: l.size, seed: l.seed, fuera: true, mando: 'solo', largo: l.especie === 'stag' ? 0.8 : 0.6, ancho: 0.35, area: { x: l.x, z: l.z, r: l.r }, leyenda: l, vida: undefined }], { distance: 170 }); const a = this.animals.herds[this.animals.herds.length - 1].items[0]; a.group = null; if(a.body) a.body.off = true; l.a = a; if(l.especie !== 'stag') { a.fiera = true; a.duele = () => { a.modo = 'carga'; a.furia = 14 } } }
        // el caballo que nadie ha montado: blanco, grande y el más rápido de la isla
        this.animals.herd('horse', [{ x: 1905, z: -470, size: 1.1, seed: 0.6838, area: { x: 1905, z: -470, r: 26 } }], { distance: 150 })
        this.sitios = TESOROS.map(t => { const P = this.player, q = { x: t.x, z: t.z }; for(let k = 0; k < 120; k++) { const x = t.x + Math.cos(k * 2.4) * k * 0.25, z = t.z + Math.sin(k * 2.4) * k * 0.25, y = P.terrain(x, z, 90); if(P.water(x, z) === null && !this.sucesos.arbol(x, z, 2.6) && P.clear(x, z, y) && Math.abs(P.terrain(x + 1, z, 90) - y) < 0.3) { q.x = x; q.z = z; break } } return { ...t, ...q } })
    }
    tiene(i) { return !!(this.vida.aventura.tesoros >> (6 + i) & 1) } sacado(i) { return !!(this.vida.aventura.tesoros >> i & 1) } cazada(i) { return !!(this.vida.aventura.leyendas >> i & 1) }
    daMapa()
    {
        const l = TESOROS.map((_, i) => i).filter(i => !this.tiene(i) && !this.sacado(i)); if(!l.length) return null; const p = this.player.position; l.sort((a, b) => Math.hypot(TESOROS[a].x - p.x, TESOROS[a].z - p.z) - Math.hypot(TESOROS[b].x - p.x, TESOROS[b].z - p.z)); const i = l[Math.min(l.length - 1, Math.floor(Math.random() * 2))]
        this.vida.aventura.tesoros |= 1 << 6 + i; if(!this.vida.bolsa.mapa) this.vida.add('mapa'); this.paneles.gain('mapa'); this.vida.changed?.(); return 'Es un mapa del tesoro: lo tienes en la mochila, en Diario.'
    }
    // el plano: un trozo del mapa de la isla, viejo y con la cruz
    plano(i, sheet, X0, Z0, K)
    {
        const t = this.sitios[i], c = document.createElement('canvas'), S = 300, W = 210; c.width = c.height = S; c.className = 'plano'; const g = c.getContext('2d'), seed = (n) => { const v = Math.sin(n * 91.7 + i * 17.3) * 43758.5; return v - Math.floor(v) }, ox = (seed(1) - 0.5) * 90, oz = (seed(2) - 0.5) * 90; g.save(); g.filter = 'sepia(1) contrast(.8) brightness(1.08) saturate(.75)'; g.imageSmoothingEnabled = true; g.drawImage(sheet, (t.x + ox - W / 2 - X0) * K, (t.z + oz - W / 2 - Z0) * K, W * K, W * K, 0, 0, S, S); g.restore()
        g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ecd2a0'; g.fillRect(0, 0, S, S); for(let k = 0; k < 26; k++) { g.fillStyle = `rgba(120,80,35,${0.03 + seed(k + 5) * 0.06})`; g.beginPath(); g.arc(seed(k * 3) * S, seed(k * 7) * S, 8 + seed(k) * 38, 0, 7); g.fill() } g.globalCompositeOperation = 'source-over'; const e = g.createRadialGradient(S / 2, S / 2, S * 0.35, S / 2, S / 2, S * 0.72); e.addColorStop(0, 'rgba(70,40,10,0)'); e.addColorStop(1, 'rgba(60,34,8,.75)'); g.fillStyle = e; g.fillRect(0, 0, S, S)
        const x = S / 2 - ox / W * S, y = S / 2 - oz / W * S; g.strokeStyle = '#8f1d12'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 13, y - 11); g.lineTo(x + 12, y + 13); g.moveTo(x + 12, y - 12); g.lineTo(x - 12, y + 11); g.stroke(); g.strokeStyle = 'rgba(60,35,12,.8)'; g.lineWidth = 2.5; g.setLineDash([9, 8]); g.beginPath(); g.moveTo(seed(8) * S, S - 8); g.quadraticCurveTo(S * seed(9), S * 0.6, x - 4, y + 20); g.stroke(); return c
    }
    // cavar en la cruz
    cava(i)
    {
        const t = this.sitios[i], P = this.player, y = P.terrain(t.x, t.z) + (P.snow?.at(t.x, t.z, P.position.y) ?? 0) * 0.7; this.sucesos.faena(t, 'cavar', 'pala', 6.5, 'La tierra está removida…', () =>
        {
            const g = new THREE.SphereGeometry(0.75, 34, 18, 0, 6.29, 0, 1.45), q = g.attributes.position; for(let k = 0; k < q.count; k++) { const a = q.getX(k), b = q.getZ(k), n = 1 + 0.13 * Math.sin(a * 11 + b * 7) + 0.09 * Math.sin(b * 23 - a * 17); q.setXYZ(k, a * (0.9 + n * 0.1), q.getY(k) * 0.36 * n, b * 0.8 * (0.9 + n * 0.1)) } g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(q.count * 3).fill(0.75), 3)); const heap = new THREE.Mesh(g, stuff('soil')); heap.position.set(t.x + 0.9, y - 0.03, t.z + 0.3); heap.receiveShadow = heap.castShadow = true; this.scene.add(heap); const { group, lid } = this.trabajos.tierras.baules.chest(); group.position.set(t.x, y - 0.12, t.z); group.rotation.set(0.05, 1 + i, 0.08); lid.rotation.x = -1.6; this.scene.add(group); this.sound.chest()
            this.vida.aventura.tesoros |= 1 << i; for(const [id, n] of Object.entries(t.da)) if(id === 'dinero') this.vida.dinero += n; else if(this.vida.add(id, n)) this.paneles.gain(id, n); this.vida.aventura.fama += 5; if(!TESOROS.some((_, k) => this.tiene(k) && !this.sacado(k))) this.vida.take('mapa'); this.vida.changed?.(); this.ui.toast(`¡El tesoro! ${t.da.dinero} $ y algo que brilla`); this.onGuarda?.()
        })
        const dig = setInterval(() => { if(!this.sucesos.obra) return clearInterval(dig); for(let k = 0; k < 6; k++) this.vapour.emit(t.x + R(-0.3, 0.3), y + 0.1, t.z + R(-0.3, 0.3), R(-0.7, 0.7), R(0.6, 1.4), R(-0.7, 0.7), { life: 0.7, size: 0.09, grow: 2.4, alpha: 0.24, tone: 0.42, drag: 2, rise: -1.4, fade: 1.4, soft: true }) }, 850)
    }
    action()
    {
        if(this.player.busy || this.sucesos.obra) return null; const p = this.player.position; for(const [i, t] of (this.sitios ?? []).entries()) if(this.tiene(i) && !this.sacado(i) && Math.hypot(t.x - p.x, t.z - p.z) < 2.6) return { label: 'Cavar aquí', run: () => this.cava(i) }; return null
    }
    cobrada(a) { const l = a.leyenda, i = LEYENDAS.indexOf(l); this.vida.aventura.leyendas |= 1 << i; this.vida.aventura.fama += 12; this.vida.dinero += l.premio; this.vida.changed?.(); this.ui.toast(`${l.nombre} ya es historia. El Club de Caza de Iron Bay paga ${l.premio} $`); this.sound.gleam(); this.onGuarda?.() }

    // ── animales de leyenda: cada uno en su monte y a sus horas
    leyenda(l, i, dt, hour)
    {
        const a = l.a, p = this.player.position, d0 = Math.hypot(l.x - p.x, l.z - p.z), now = l.horas.some(([b, e]) => hour >= b && hour < e); if(a.mando === 'muerto' || this.cazada(i)) return
        if(a.fuera) { if(now && d0 < 260 && d0 > 95) { const P = this.player; for(let k = 0; k < 20; k++) { const x = l.x + R(-1, 1) * l.r * 0.7, z = l.z + R(-1, 1) * l.r * 0.7, y = P.terrain(x, z, 90); if(P.water(x, z) !== null || !P.clear(x, z, y) || Math.hypot(x - p.x, z - p.z) < 80) continue; Object.assign(a, { x, z, yaw: R(0, 6), base: undefined, fuera: false, mando: 'solo', speed: 0, vida: l.especie === 'stag' ? 2 : 5, modo: 'pasea', turno: 2, rum: 0, awake: false, furia: 0 }); this.montura.planta(a, true); break } } return }
        const dx = p.x - a.x, dz = p.z - a.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz), go = (v, h, lig) => { this.montura.anda(a, dt, v, h, { ligero: lig ?? 1.6 }); this.montura.vuela(a, dt); this.montura.planta(a, false, dt) }; if(d > 290 || !now && d > 120) { a.fuera = true; return } a.turno -= dt; const ruido = this.player.speed
        if(a.modo === 'pasea')
        {
            if(a.turno < 0) { a.turno = R(5, 12); a.come = Math.random() < 0.55; a.rum = Math.hypot(a.x - l.x, a.z - l.z) > l.r ? Math.atan2(l.x - a.x, l.z - a.z) : a.yaw + R(-1, 1) } go(a.come ? 0 : 1, a.rum); a.w = { graze: a.come ? 1 : 0 }
            if(l.especie === 'stag' ? d < (ruido > 3 ? 48 : ruido > 0.4 ? 26 : 13) : d < 24) { a.modo = l.especie === 'stag' ? 'huye' : 'mira'; a.turno = 3; if(l.especie !== 'stag') { this.fieras.grunie(d * 0.5, l.especie === 'bear'); this.ui.toast(`Es él: ${l.nombre}`) } }
        }
        else if(a.modo === 'mira') { go(0, to); a.yaw += Math.max(-dt * 2, Math.min(dt * 2, Math.atan2(Math.sin(to - a.yaw), Math.cos(to - a.yaw)))); a.w = { alert: 1, neck: -0.1 }; if(a.turno < 0 || d < 9) { a.modo = 'carga'; a.furia = 11; this.fieras.grunie(3, l.especie === 'bear') } }
        else if(a.modo === 'carga') { a.furia -= dt; go(l.especie === 'bear' ? 7.2 : 8, to, 2.2); a.w = { neck: 0.06, alert: 1 }; if(d < 1.9 && this.t > (a.zarpa ?? 0)) { a.zarpa = this.t + 1.5; this.caza.hiere(l.especie === 'bear' ? 26 : 15, `${l.nombre} se te echa encima`); a.modo = 'aparta'; a.turno = 2.4 } if(a.furia < 0 || this.fieras.resguardo() || d > 70 || this.vida.salud < 12) { a.modo = 'pasea'; a.turno = 6; a.rum = to + Math.PI; a.come = false } }
        else if(a.modo === 'aparta') { go(5, to + Math.PI + 0.7, 2); a.w = {}; if(a.turno < 0) { a.modo = 'carga'; a.furia = Math.max(a.furia, 6) } }
        else { go(9.5, to + Math.PI + Math.sin(this.t * 0.7) * 0.4, 1.8); a.w = { neck: -0.1, tail: 1 }; if(d > 105) { a.modo = 'pasea'; a.turno = 0 } }
    }

    // ── la Mina del Diablo, de noche o mientras dura la historia: luces que se apagan al acercarse y un lamento
    encanta(on) { this.maldita = on }
    dentro() { const m = this.minas.active; if(m?.id !== 'diablo' || !this.minas.within(this.player.position)) return false; const p = this.player.position; return Math.hypot(p.x - m.x, p.z - m.z) > 7 }
    fondo() { const s = this.trabajos.sites.find(q => q.id === 'diablo'), p = this.player.position, q = [...(s?.puestos ?? [])].sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))[0] ?? { x: s.x, z: s.z }; return { x: Math.round(q.x * 10) / 10, z: Math.round(q.z * 10) / 10, y: this.player.terrain(q.x, q.z, this.diablo.y + 1) } }
    mina(dt, hour)
    {
        const m = this.diablo, p = this.player.position, d = Math.hypot(m.x - p.x, m.z - p.z), on = d < 90 && (this.maldita || hour > 20.5 || hour < 5); if(!on) { for(const l of this.luces) l.visible = false; return } if(!this.luces.length) this.farolillos(); const s = this.trabajos.sites.find(q => q.id === 'diablo'), T = this.t, inside = this.minas.within(p)
        for(const [i, l] of this.luces.entries()) { const q = s?.puestos?.[i % (s.puestos.length || 1)]; const out = i < 2, x = out ? m.x + Math.sin(T * 0.23 + i * 3) * 4 + m.s * 5 : q?.x ?? m.x, z = out ? m.z + Math.cos(T * 0.19 + i * 2) * 4 + m.c * 5 : q?.z ?? m.z, e = Math.hypot(x - p.x, z - p.z), k = Math.max(0, Math.min(1, (e - 3.2) / 3)) * (0.6 + 0.4 * Math.sin(T * 1.7 + i)); l.visible = k > 0.03 && (out || inside); l.position.set(x + Math.sin(T * 0.9 + i) * 0.2, (out ? this.player.terrain(x, z, 90) : m.y) + 1.35 + Math.sin(T * 1.3 + i * 2) * 0.22, z); l.scale.setScalar(0.32 * k + 0.02); l.material.opacity = k * 0.9 }
        if((this.canta -= dt) < 0) { this.canta = R(5, 11); const S = this.sound, g = 0.05 / (1 + Math.max(0, d - 12) * 0.05); if(S?.ready) { const f = R(150, 210); S.tone({ f, to: f * 1.35, gain: g, attack: 0.9, decay: 1.6, vibrato: 6, rate: 4 }); S.tone({ f: f * 1.35, to: f * 0.8, gain: g, attack: 0.6, decay: 2.4, delay: 1.5, vibrato: 9, rate: 3.5 }); S.puff({ f: 420, q: 5, gain: g * 1.6, attack: 1, decay: 2, sweep: 300 }) } }
        if(!this.avisa && d < 40) { this.avisa = true; this.ui.toast('De la mina sale un lamento. Los mineros la dejaron por algo') }
    }
    farolillos()
    {
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(235,255,250,1)'); r.addColorStop(0.18, 'rgba(150,235,220,.75)'); r.addColorStop(1, 'rgba(60,160,170,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
        for(let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.material.userData.live = true; s.userData.live = true; s.visible = false; this.scene.add(s); this.luces.push(s) }
    }
    update(dt, hour) { this.t += dt; if(!this.vivas) return; this.vivas = LEYENDAS.filter(l => !l.a.fuera && l.a.mando !== 'muerto'); for(const [i, l] of LEYENDAS.entries()) this.leyenda(l, i, dt, hour); this.mina(dt, hour); void MAX }
}
