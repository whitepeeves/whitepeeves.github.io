import * as THREE from 'three/webgpu'
import { loadModel } from '../world/glb.js'
import { valley } from '../world/wild.js'
import { rumbo } from './Vida.js'

// Cazar: el rifle (apuntar, disparar, recargar con la palanca), lo que cae y lo que se saca de ello, las huellas que llevan hasta los ciervos y
// las hogueras que enciende el jugador. Lobos y osos están en world/Fieras.js.
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, V = THREE.Vector3
// alto del cuerpo, medio largo y grueso de cada uno, y lo que da
const PIEZA = { stag: [1.0, 0.62, 0.27, 'Ciervo', { piel: 1, carne: 3 }], doe: [0.9, 0.5, 0.23, 'Cierva', { piel: 1, carne: 2 }], rabbit: [0.12, 0.13, 0.1, 'Conejo', { piel_conejo: 1, carne: 1 }], wolf: [0.62, 0.5, 0.21, 'Lobo', { piel_lobo: 1 }], bear: [0.72, 0.72, 0.36, 'Oso', { piel_oso: 1, carne: 4 }] }
const DIA = 24 * 46 // segundos de un día de juego

export class Caza
{
    constructor({ scene, player, camera, cameraRig, animals, vida, vapour, sound, ui, gente, colliders, trabajos, paneles, snow, manos })
    {
        Object.assign(this, { scene, player, camera, cameraRig, animals, vida, vapour, sound, ui, gente, colliders, trabajos, paneles, snow }); this.manos_ = manos; this.alza = false; this.carga = 0; this.golpe = 0; this.caidos = []; this.fogatas = trabajos.fogatas = []; this.t = 0; player.rifle = this; paneles.caza = this
        this.mira = document.getElementById('mira'); this.cuenta = this.mira.querySelector('b'); this.dolor = document.getElementById('dolor'); this.S = new V(); this.D = new V(); this.blancos = [] // otros blancos: (origen, dirección) → { d, da }
    }
    async load()
    {
        const g = (await loadModel('rifle')).scene; this.arma = new THREE.Group(); g.updateMatrixWorld(true); g.traverse(o => { if(o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.live = true; o.material.userData.live = true } }); this.arma.add(g); this.arma.visible = false; this.arma.userData.live = true; this.scene.add(this.arma)
        this.huellas()
    }
    get tiene() { return !!this.vida.bolsa.rifle }

    // ── apuntar
    apunta(on)
    {
        const p = this.player; if(on && (!this.tiene || p.busy || p.swimming || p.aboard || !p.grounded || this.ui.isOpen || this.trabajos.work)) { if(!this.tiene && !this.dicho) { this.dicho = true; this.ui.toast('No llevas rifle. Lo venden en las tiendas') } return false }
        this.alza = !!on; this.cameraRig.apunta = !!on; this.mira.hidden = !on; if(on) { this.arma.visible = true; this.sube = 0; this.pinta(); this.manos_.hold(this.arma, 'rifle'); this.manos_.rifle = this } else { this.manos_.drop(); this.scene.add(this.arma); this.arma.visible = false } return true
    }
    pinta() { this.cuenta.textContent = this.vida.bolsa.balas ?? 0 }
    // dónde van las manos: la culata al hombro derecho y el cañón hacia donde mira la cámara
    manos(state)
    {
        const p = this.player.position, h = this.cameraRig.yaw + Math.PI, c = Math.cos(h), s = Math.sin(h), pitch = this.cameraRig.pitch - 0.02 - this.golpe * 0.12, k = this.sube; this.player.heading = h; const D = this.D.set(s * Math.cos(pitch), -Math.sin(pitch), c * Math.cos(pitch)).normalize()
        if(k < 1) D.lerp(new V(s, -0.9, c).normalize(), 1 - k).normalize(); const S = this.S.set(p.x - c * 0.17 + s * 0.03, p.y + lerp(1.2, 1.38, k), p.z + s * 0.17 + c * 0.03).addScaledVector(D, -this.golpe * 0.05)
        const lever = Math.sin(clamp((this.carga - 0.25) / 0.45, 0, 1) * Math.PI), R = this.R ??= new V(), U = this.U ??= new V(); R.set(-c, 0, s); U.crossVectors(R, D); if(U.y < 0) U.negate(); state.bank = 0
        // la izquierda, por debajo del guardamanos con la palma hacia arriba; la derecha, en la garganta de la culata. Los puños se giran en Manos.js
        const G = this.palma ??= [{ along: new V(), across: new V(), at: new V() }, { along: new V(), across: new V(), at: new V() }]; G[0].along.copy(D).multiplyScalar(0.72).addScaledVector(R, 0.6).addScaledVector(U, 0.34).normalize(); G[0].across.copy(R).multiplyScalar(-0.75).addScaledVector(D, 0.62); G[0].at.copy(S).addScaledVector(D, 0.6).addScaledVector(U, -0.03)
        G[1].along.copy(D).multiplyScalar(0.78).addScaledVector(R, -0.42).addScaledVector(U, -0.34).normalize(); G[1].across.copy(U).addScaledVector(D, 0.35); G[1].at.copy(S).addScaledVector(D, 0.29).addScaledVector(U, -0.02 - lever * 0.09)
        return G.map(g => ({ at: g.at.clone().addScaledVector(g.along, -0.085), w: 1 }))
    }
    // la malla sigue a las manos; el cañón apunta a D
    coloca() { const R = this.S.clone().addScaledVector(this.D, 0.29), m = this.arma, q = m.quaternion, z = this.D, x = new V(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); m.position.copy(R).addScaledVector(z, 0.33).addScaledVector(y, -0.165) }

    // ── qué hay en la línea de tiro
    tiro()
    {
        const o = this.camera.position, f = this.camera.getWorldDirection(new V()), out = []; let far = 150
        // el terreno, las casas y los troncos paran la bala
        for(let d = 2.2; d < far; d += d < 40 ? 0.8 : 2) { const x = o.x + f.x * d, y = o.y + f.y * d, z = o.z + f.z * d; if(this.player.terrain(x, z, y) > y || d > 3 && this.colliders.column(x, z, 0.02, y - 1) > y) { far = d; break } }
        for(const h of this.animals.herds) { const q = PIEZA[h.name]; if(!q) continue; for(const a of h.items) { if(a.fuera || !a.awake || a.mando === 'muerto') continue; const d = this.roza(o, f, a, q, far); if(d) out.push({ d, a, q }) } }
        for(const b of this.blancos) { const r = b(o, f, far); if(r) out.push(r) } out.sort((a, b) => a.d - b.d); return out[0] ?? { d: far, suelo: true }
    }
    roza(o, f, a, [h, L, r], far)
    {
        const s = a.size, y = (a.g ?? 0) + (a.y ?? 0) + h * s; for(const k of [0, 0.5, -0.5, 1, -1]) { const x = a.x + Math.sin(a.yaw) * L * s * k - o.x, z = a.z + Math.cos(a.yaw) * L * s * k - o.z, Y = y - o.y, t = x * f.x + Y * f.y + z * f.z; if(t < 0.5 || t > far + 0.6) continue; const e = Math.hypot(x - f.x * t, Y - f.y * t, z - f.z * t); if(e < r * s + t * 0.0025) return t } return 0
    }
    dispara()
    {
        if(!this.alza) return false; if(this.carga > 0 || this.sube < 0.8) return true; if(!this.vida.take('balas')) { this.sound.knock?.('metal', 0.2); this.ui.toast('No te quedan balas. Se compran en las tiendas'); this.carga = 0.3; return true }
        const hit = this.tiro(), p = this.player.position, D = this.D, M = this.S.clone().addScaledVector(D, 1.24); this.carga = 0.95; this.golpe = 1; this.cameraRig.pitch -= 0.022; this.pinta(); this.estampido()
        for(let i = 0; i < 9; i++) this.vapour.emit(M.x, M.y, M.z, D.x * (1 + i * 0.5) + (Math.random() - 0.5) * 0.5, D.y * 2 + 0.25, D.z * (1 + i * 0.5) + (Math.random() - 0.5) * 0.5, { life: 1.5, size: 0.09, grow: 5, alpha: 0.22, tone: 0.85, drag: 3, rise: 0.25, fade: 1.6, soft: true })
        if(hit.suelo) { const o = this.camera.position, f = this.camera.getWorldDirection(new V()); for(let i = 0; i < 5; i++) this.vapour.emit(o.x + f.x * hit.d, o.y + f.y * hit.d, o.z + f.z * hit.d, (Math.random() - 0.5) * 0.8, 0.8, (Math.random() - 0.5) * 0.8, { life: 0.9, size: 0.12, grow: 4, alpha: 0.2, tone: 0.6, drag: 2.6, rise: 0.1, fade: 1.6, soft: true }) }
        else if(hit.da) hit.da(); else this.abate(hit.a, hit.q)
        // todo lo que hay cerca se asusta
        for(const h of this.animals.herds) if(/^(stag|doe|rabbit|horse|sheep|goat|cow|gull|duck)$/.test(h.name)) for(const a of h.items) if(a.awake && !a.fuera && !a.led && !a.propio && !a.mando && !a.fly && Math.hypot(a.x - p.x, a.z - p.z) < 75) this.animals.scare(a, h.kind)
        this.onTiro?.(p); for(const q of this.gente.people) if(q.shown && q.d < 18 && !q.inside && Math.random() < 0.6) { this.gente.say(q, ['¡Eh! ¡Baja eso!', '¡Que hay gente!', '¡Virgen santa, qué susto!'][Math.floor(Math.random() * 3)], 2.6) } return true
    }
    estampido() { const S = this.sound; if(!S?.ready) return; S.puff({ f: 900, q: 0.35, gain: 0.9, attack: 0.001, decay: 0.12, sweep: 160 }); S.puff({ f: 120, q: 0.8, gain: 0.8, attack: 0.002, decay: 0.28 }); for(const [d, g] of [[0.28, 0.16], [0.55, 0.09], [0.95, 0.05]]) S.puff({ f: 340, q: 0.5, gain: g, attack: 0.05, decay: 0.5, delay: d }); S.puff({ f: 2400, q: 2, gain: 0.07, decay: 0.03, delay: 0.38 }); S.puff({ f: 1700, q: 2, gain: 0.08, decay: 0.03, delay: 0.6 }) }

    // ── lo que cae
    abate(a, q)
    {
        a.vida = (a.vida ?? (a.name === 'bear' ? 4 : a.leyenda ? 3 : a.name === 'wolf' ? 1 : 1)) - 1; if(a.vida > 0) { a.duele?.(); if(!a.fiera) this.animals.scare(a, { shy: 13, run: 8 }); return }
        a.mando = 'muerto'; a.speed = 0; a.w = { lie: 1, flat: 1, sleep: 1 }; a.bote = 0; if(a.group) a.group.fear = 3; if(a.body) a.body.off = true; const c = { a, q, t: 0, x: a.x, z: a.z }; this.caidos.push(c); this.onCae?.(a)
    }
    cerca() { const p = this.player.position; return this.caidos.find(c => !c.hecho && c.t > 1.4 && Math.hypot(c.x - p.x, c.z - p.z) < 1.9) }
    despieza(c)
    {
        const P = this.player; P.heading = Math.atan2(c.x - P.position.x, c.z - P.position.z); this.faena = { c, t: 0, time: 3.2, clip: P.character.clips.plantar ? 'plantar' : 'cavar' }
    }
    saca(c) { c.hecho = true; const all = { ...c.q[4], ...(c.a.leyenda?.da ?? {}) }, no = []; for(const [id, n] of Object.entries(all)) { let k = 0; while(k < n && this.vida.add(id)) k++; if(k) this.paneles.gain(id, k); if(k < n) no.push(id) } if(no.length) this.ui.toast('No te cabe todo en la mochila'); c.a.fuera = true; c.a.vuelve = this.t + (c.a.leyenda ? 1e9 : DIA * (0.7 + Math.random() * 0.6)); this.onSaca?.(c.a); this.sound.body('dress') }

    // ── hogueras propias
    hoguera()
    {
        const P = this.player, h = P.heading, x = P.position.x + Math.sin(h) * 1.7, z = P.position.z + Math.cos(h) * 1.7, y = P.terrain(x, z); if(Math.abs(y - P.position.y) > 0.5 || !P.clear(x, z, y) || P.interiors?.current || P.water(x, z) !== null || P.montura) return 'Aquí no se puede encender fuego'; if(!this.vida.take('madera', 2)) return 'Hacen falta dos de madera'
        const T = this.trabajos, g = new THREE.Group(), r = T.piece('camp_2'); g.add(r); for(const a of [0, 1.05, 2.1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.85), T.flame); q.position.y = 0.5; q.rotation.y = a; q.renderOrder = 6; g.add(q) } g.position.set(x, y, z); g.rotation.y = h; this.scene.add(g)
        const solid = { x, z, r: 0.55, top: y + 0.25 }; this.colliders.circles.push(solid); this.fogatas.push({ x, z, y, g, solid, t: DIA * 0.5 }); this.sound.puff?.({ f: 700, sweep: 1800, q: 0.6, gain: 0.2, attack: 0.1, decay: 0.7 }); return 'Arde bien. Aquí puedes cocinar y descansar, y los lobos no se acercan'
    }
    chisporrotea() { const S = this.sound; if(S?.ready) for(let i = 0; i < 14; i++) S.puff({ f: 2600 + Math.random() * 2600, q: 3, gain: 0.05, decay: 0.03, delay: i * 0.07 + Math.random() * 0.05 }) }

    // ── huellas: un rastro de pezuñas que lleva hasta donde está la manada
    huellas()
    {
        const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; for(const s of [-1, 1]) { g.beginPath(); g.ellipse(32 + s * 9, 33, 7.5, 21, s * 0.13, 0, 7); g.fill() } const map = new THREE.CanvasTexture(c), m = new THREE.MeshStandardNodeMaterial({ color: '#17110b', alphaMap: map, transparent: true, opacity: 0.62, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.userData.snow = false
        const q = new THREE.PlaneGeometry(0.1, 0.13); q.rotateX(-Math.PI / 2); this.rastro = new THREE.InstancedMesh(q, m, 420); this.rastro.count = 0; this.rastro.frustumCulled = false; this.rastro.renderOrder = 2; this.rastro.visible = false; this.rastro.userData.managed = true; this.scene.add(this.rastro)
    }
    traza(to, from, item = null)
    {
        const dx = to.x - from.x, dz = to.z - from.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), N = new V(), up = new V(0, 1, 0), P = this.player, w1 = Math.random() * 6, w2 = 6 + Math.random() * 8; let n = 0, px = from.x, pz = from.z; this.pista = []; const big = item?.leyenda ? 1.5 : 1, K = this.snow?.weather.depth ?? 0
        for(let d = 0; d < L && n < 420; d += 0.42)
        {
            const k = d / L, o = (Math.sin(d / 19 + w1) * w2 + Math.sin(d / 7.3) * 1.4) * Math.sin(k * Math.PI), x = from.x + ux * d - uz * o, z = from.z + uz * d + ux * o, yaw = Math.atan2(x - px, z - pz); px = x; pz = z; if(P.water(x, z) !== null) continue; const e = 0.1 * (n % 2 ? 1 : -1), X = x + Math.cos(yaw) * e, Z = z - Math.sin(yaw) * e, y = P.terrain(X, Z, 90); if(this.colliders.column(X, Z, 0.1, y) > y + 0.3) continue
            N.set(P.terrain(X - 0.3, Z, 90) - P.terrain(X + 0.3, Z, 90), 0.6, P.terrain(X, Z - 0.3, 90) - P.terrain(X, Z + 0.3, 90)).normalize(); Q.setFromUnitVectors(up, N).multiply(new THREE.Quaternion().setFromAxisAngle(up, yaw)); M.compose(new V(X, y + 0.012 + K * 0.75, Z), Q, new V(big, 1, big)); this.rastro.setMatrixAt(n++, M); if(n % 4 === 0) this.pista.push({ x: X, z: Z })
        }
        this.rastro.count = n; this.rastro.visible = n > 8; this.rastro.instanceMatrix.needsUpdate = true; this.sigue = { to, item, dicho: false }
    }
    busca()
    {
        const p = this.player.position, s = this.sigue; if(s) { const d = Math.hypot(s.to.x - p.x, s.to.z - p.z); if(d > 330 || d < 14) { this.sigue = null; this.rastro.visible = false } else return }
        let best = null, far = 210; const try_ = (x, z, item) => { const d = Math.hypot(x - p.x, z - p.z); if(d > 75 && d < far) { far = d; best = { x, z, item } } }
        for(const g of this.animals.groups.values()) { const a = g.items.find(q => (q.name === 'stag' || q.name === 'doe') && !q.fuera && q.mando !== 'muerto'); if(a) try_(a.x, a.z, null) } for(const l of this.leyendas?.() ?? []) try_(l.x, l.z, l); if(!best) return
        const k = 1 - Math.min(0.75, 34 / far), a = (Math.random() - 0.5) * 0.7, dx = p.x - best.x, dz = p.z - best.z, c = Math.cos(a), n = Math.sin(a); this.traza(best, { x: best.x + (dx * c - dz * n) * k, z: best.z + (dx * n + dz * c) * k }, best.item)
    }

    // una cuerda tendida entre dos puntos, con su comba
    soga() { const g = new THREE.CylinderGeometry(0.011, 0.011, 1, 6, 18, true), m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ color: '#a98a5c', roughness: 0.95 })); m.frustumCulled = false; m.castShadow = true; m.userData.live = true; m.material.userData.live = true; m.userData.y = Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getY(i) + 0.5); m.userData.xz = Array.from({ length: g.attributes.position.count }, (_, i) => [g.attributes.position.getX(i), g.attributes.position.getZ(i)]); return m }
    tiende(m, a, b) { const p = m.geometry.attributes.position, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, sag = Math.max(0.04, 0.5 - L * 0.07); for(let i = 0; i < p.count; i++) { const t = m.userData.y[i], [x, z] = m.userData.xz[i]; p.setXYZ(i, dx * t - dz / L * x, dy * t - Math.sin(t * Math.PI) * sag + z, dz * t + dx / L * x) } p.needsUpdate = true; m.position.set(a.x, a.y, a.z) }

    // ── recibir un golpe
    hiere(n, text) { const v = this.vida; v.salud = Math.max(0, v.salud - n); v.changed?.(); this.dolor.classList.add('on'); clearTimeout(this.td); this.td = setTimeout(() => this.dolor.classList.remove('on'), 120); this.cameraRig.pitch += (Math.random() - 0.5) * 0.12; this.cameraRig.yaw += (Math.random() - 0.5) * 0.14; if(text) this.ui.toast(text); const S = this.sound; if(S?.ready) { S.puff({ f: 180, q: 1, gain: 0.5, decay: 0.12 }); S.puff({ f: 900, q: 0.8, gain: 0.2, decay: 0.09 }) } }

    update(dt)
    {
        this.t += dt; const P = this.player, p = P.position; this.golpe = Math.max(0, this.golpe - dt * 6); this.carga = Math.max(0, this.carga - dt)
        if(this.alza) { if(P.busy || P.swimming || this.ui.isOpen || !P.grounded && P.air > 0.3) this.apunta(false); else { this.sube = Math.min(1, this.sube + dt * 5); this.mira.classList.toggle('carga', this.carga > 0); if((this.ve = (this.ve ?? 0) - dt) < 0) { this.ve = 0.12; this.mira.classList.toggle('blanco', !this.tiro().suelo) } } }
        const f = this.faena; if(f) { f.t += dt; if(f.t >= f.time || P.speed > 0.6 && f.t > 0.4 || P.busy) { this.faena = null; P.working = null; if(f.t >= f.time) this.saca(f.c) } else P.working = { pose: { name: f.clip, time: f.t % P.character.clips[f.clip].duration, fade: 8 } } }
        for(const c of [...this.caidos]) { c.t += dt; if(c.hecho || c.t > 240) { if(!c.hecho) { c.a.fuera = true; c.a.vuelve = this.t + DIA } this.caidos.splice(this.caidos.indexOf(c), 1) } }
        if((this.reloj = (this.reloj ?? 0) + dt) > 3)
        {
            this.reloj = 0; for(const h of this.animals.herds) if(PIEZA[h.name] && h.name !== 'wolf' && h.name !== 'bear') for(const a of h.items) if(a.fuera && a.vuelve && this.t > a.vuelve && Math.hypot(a.area.x - p.x, a.area.z - p.z) > 110) { a.vuelve = 0; a.vida = undefined; a.fuera = false; a.mando = null; a.awake = false; if('lie' in a.rig) a.rig.lie = 0; if(a.body) a.body.off = false; a.x = a.area.x + (Math.random() - 0.5) * 8; a.z = a.area.z + (Math.random() - 0.5) * 8 }
            for(const g of [...this.fogatas]) { g.t -= 3; if(g.t < 0 && Math.hypot(g.x - p.x, g.z - p.z) > 12) { g.g.removeFromParent(); this.colliders.remove([g.solid]); this.fogatas.splice(this.fogatas.indexOf(g), 1) } }
            if(this.rastro && !P.aboard) this.busca()
        }
        const s = this.sigue; if(s && !s.dicho && this.pista.some(q => Math.abs(q.x - p.x) < 2 && Math.abs(q.z - p.z) < 2)) { s.dicho = true; const d = this.pista[this.pista.length - 1]; this.ui.toast(`Huellas ${s.item ? `muy grandes: ${s.item.leyenda.huella}` : 'de ciervo, frescas'}. Van hacia el ${rumbo(d.x - p.x, d.z - p.z)}`) }
        for(const g of this.fogatas) if((g.h = (g.h ?? 0) - dt) < 0 && Math.hypot(g.x - p.x, g.z - p.z) < 60) { g.h = 0.22; this.vapour.emit(g.x, g.y + 0.7, g.z, (Math.random() - 0.5) * 0.1, 0.7, (Math.random() - 0.5) * 0.1, { life: 2.6, size: 0.12, grow: 3, alpha: 0.09, tone: 0.45, drag: 0.7, rise: 0.4, fade: 1.6, soft: true }) }
        void valley
    }

    action()
    {
        if(this.player.busy || this.player.swimming || this.faena) return null; const c = this.cerca(); if(c) return { label: `Aprovechar: ${c.q[3].toLowerCase()}`, run: () => this.despieza(c) }
        const p = this.player.position, b = this.vida.bolsa; if((b.carne || b.pescado) && this.trabajos.fireAt(p) && !this.player.seat) return { label: 'Cocinar', run: () => this.paneles.open({ kind: 'cocina' }) }; return null
    }
}
