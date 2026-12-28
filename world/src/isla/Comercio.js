import { COSA, PRECIO } from '../game/Vida.js'
import { HAMLETS } from '../config.js'

// Las cuentas entre pueblos: lo que saca y gasta cada uno, qué se hace con lo que sobra (guardarlo, venderlo o mandarlo a otro), el
// mercado y los tratos. Un pueblo al que no le falta de nada vive mejor, y atrae a más gente.
const R = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = (l) => l[Math.floor(Math.random() * l.length)]
export const GENEROS = ['comida', 'madera', 'piedra', 'hierro', 'carbon', 'lana', 'tela']
export const nombreDe = (m) => m === 'comida' ? 'Comida' : COSA[m].nombre
// a cuánto se vende en un día normal, y a cuánto se compra
const VENTA = { comida: 0.9, madera: 0.5, piedra: 0.55, hierro: 1.6, carbon: 0.75, lana: 0.7, tela: 2.6 }, COMPRA = (m) => m === 'comida' ? 2 : Math.max(PRECIO[m] ?? 1, VENTA[m] * 1.7)
// lo que piden, por vecino y día, desde que son tantos; y lo que se nota
export const PIDEN = { madera: { n: 0.12, desde: 6, animo: 5, bien: 'Hay leña en todas las casas' }, piedra: { n: 0.06, desde: 14, animo: 4, bien: 'Calles y tapias arregladas' }, carbon: { n: 0.08, desde: 25, animo: 5, bien: 'Carbón para las estufas' }, hierro: { n: 0.04, desde: 45, animo: 5, bien: 'Herramientas nuevas' }, tela: { n: 0.03, desde: 35, animo: 5, bien: 'Ropa nueva para todos' } }
const CARRO = 100, TREN = 300

export class Comercio
{
    constructor(pueblos) { this.P = pueblos; const D = pueblos.d; D.mercado ??= { comida: 1, madera: 1, piedra: 1, hierro: 1, carbon: 1 }; for(const m of GENEROS) D.mercado[m] ??= 1; D.tratos ??= []; D.nt ??= 0; if(!D.tratos.length) for(let i = 0; i < 3; i++) this.ofrece() }
    get D() { return this.P.d } get v() { return this.P.vida }
    // ── cuentas de un pueblo
    ruta(s, p) { return p.ruta ??= s.hogar || !p.manda ? {} : { madera: 'valle', piedra: 'valle', hierro: 'valle', carbon: 'valle' } }
    hay(s, p, m) { return m === 'comida' ? p.comida : s.hogar ? this.v.acopio[m] ?? 0 : p.cuenta[m] ?? 0 }
    suma(s, p, m, n) { if(m === 'comida') { const cabe = Math.max(0, this.P.despensa(s, p) - p.comida), q = Math.min(cabe, n); p.comida = Math.max(0, p.comida + q); return n - q } if(s.hogar) this.v.acopio[m] = Math.max(0, (this.v.acopio[m] ?? 0) + n); else p.cuenta[m] = Math.max(0, (p.cuenta[m] ?? 0) + n); return 0 }
    saca(s, p, m, o = this.P.dia(s, p)) { return m === 'comida' ? o.comida + p.gente : o[m] }
    pide(p, m) { return m === 'comida' ? p.gente : p.gente >= (PIDEN[m]?.desde ?? 1e9) ? p.gente * PIDEN[m].n : 0 }
    // en tu primer pueblo el almacén es el de las obras: solo se reparte si lo dices
    reparte(s, p) { return p.surte ?? !s.hogar }
    gasta(s, p, m) { return m === 'comida' || this.reparte(s, p) ? this.pide(p, m) : 0 }
    neto(s, p, m, o) { return this.saca(s, p, m, o) - this.gasta(s, p, m) }
    // lo que se queda antes de que salga nada
    queda(s, p, m) { return p.queda?.[m] ?? (m === 'comida' ? Math.ceil(p.gente * 3) : s.hogar ? 200 : Math.ceil(this.pide(p, m) * 4)) }
    guarda(s, p, m, n) { (p.queda ??= {})[m] = Math.max(0, Math.round((this.queda(s, p, m) + n) / 10) * 10); this.P.guarda() }
    falta(s, p, m) { if(m !== 'comida' && !this.reparte(s, p)) return false; return this.pide(p, m) > 0 && (m === 'comida' ? p.comida < p.gente : !((p.surtido?.[m] ?? 0) > 0.5)) }

    // ── cómo va de un sitio a otro
    enTren(a, b) { const F = this.P.ferro, T = ['valle', 'Iron Bay']; return a !== b && T.includes(a) && T.includes(b) && !!F?.isOpen(0) && !!F.isOpen(1) }
    lejos(a, b) { return this.P.caravanas?.camino(a, b).d ?? Math.hypot(a.x - b.x, a.z - b.z) * 1.3 }
    horas(a, b) { return this.enTren(a.id, b.id) ? 1 : 2 + this.lejos(a, b) / 1500 }
    // por el camino puede haber bandidos: cuanto más largo, peor. Con guardia en el pueblo del que sale, menos; en tren, ninguno
    riesgo(a, b) { if(this.enTren(a.id, b.id)) return 0; const p = this.P.de(a.id), g = (p?.tareas.guardia ?? 0) * (p && this.P.tiene(p, 'cuartel') ? 2 : 1); return clamp((this.lejos(a, b) / 1000 - 0.8) * 0.014, 0, 0.16) * (g >= 3 ? 0.35 : 1) }
    cabe(p) { return CARRO + (p.tareas.arriero ?? 0) * 80 }
    sale(a, b, c) { const h = this.horas(a, b); this.D.viajes.push({ a: b.id, de: a.nombre, o: a.id, c, h, t: h, ...(this.enTren(a.id, b.id) ? { tren: 1 } : { riesgo: Math.round(this.riesgo(a, b) * 1000) / 1000 }) }) }
    // un envío suelto: el arriero cobra
    manda(ida, idb, m, n) { const P = this.P, a = P.sitio(ida), b = P.sitio(idb), p = P.de(ida); if(!b || a === b) return 'Elige a qué pueblo va'; n = Math.min(n, Math.floor(this.hay(a, p, m))); if(n <= 0) return 'De eso no hay'; const c = this.porte(n); if(!this.v.pay(c)) return `El arriero cobra ${c} $`; this.suma(a, p, m, -n); this.sale(a, b, { [m]: n }); this.D.mandado = 1; P.guarda(); return `Salen ${n} de ${nombreDe(m).toLowerCase()} hacia ${b.nombre}${this.enTren(ida, idb) ? ', en tren' : ''}` }
    porte(n) { return 4 + Math.ceil(n / 20) }

    // ── el mercado: cambia cada día, y baja si se vende mucho de golpe
    precio(m) { return VENTA[m] * this.D.mercado[m] } compra(m) { return COMPRA(m) }
    vende(m, n) { const M = this.D.mercado, a = M[m], b = Math.max(0.45, a - n / 1500), $ = n * VENTA[m] * (a + b) / 2; M[m] = b; this.v.dinero += $; return $ }
    trae(id, m, n) { const s = this.P.sitio(id), c = Math.ceil(n * this.compra(m)); if(!this.v.pay(c)) return 'No te llega'; this.D.viajes.push({ a: id, de: 'el mercado', c: { [m]: n }, h: 2 + Math.hypot(s.x, s.z) / 3200 }); this.P.guarda(); return `${n} de ${nombreDe(m).toLowerCase()}, de camino a ${s.nombre}` }

    // ── pasa el tiempo
    pasa(s, p, h) { const k = h / 24, S = p.surtido ??= {}; for(const m in PIDEN) { const n = this.gasta(s, p, m) * k; if(!n) { S[m] = 0; continue } const ok = this.hay(s, p, m) >= n; if(ok) this.suma(s, p, m, -n); S[m] = clamp((S[m] ?? 0) + (ok ? h : -h) / 8, 0, 1) } }
    // por qué viven mejor, y cuánta gente de más atrae
    animo(p) { return Object.entries(PIDEN).filter(([m]) => this.pide(p, m) && (p.surtido?.[m] ?? 0) > 0.5).map(([, q]) => [q.bien, q.animo]) }
    tira(p) { const l = Object.keys(PIDEN).filter(m => this.pide(p, m)), n = l.filter(m => (p.surtido?.[m] ?? 0) > 0.5).length; return l.length ? Math.round(n / l.length * (1 + p.gente / 50)) : 0 }
    // por la mañana sale lo que sobra, cada cosa a su sitio
    amanece()
    {
        const P = this.P, D = this.D; let $ = 0; const ventas = {}
        for(const s of P.mios)
        {
            const p = P.de(s.id); if(!p.gente) continue; const r = this.ruta(s, p), a = new Map(); let carro = this.cabe(p), tren = TREN
            for(const m of GENEROS)
            {
                const q = r[m]; if(!q || q === s.id) continue; const b = q === 'venta' ? null : P.sitio(q); if(b && !P.de(q)) continue; const via = b && this.enTren(s.id, q), n = Math.min(Math.floor(this.hay(s, p, m) - this.queda(s, p, m)), via ? tren + carro : carro); if(n <= 0) continue
                if(via) { const t = Math.min(tren, n); tren -= t; carro -= n - t } else carro -= n; this.suma(s, p, m, -n); if(!b) { $ += this.vende(m, n); ventas[m] = (ventas[m] ?? 0) + n } else { const c = a.get(b) ?? {}; c[m] = n; a.set(b, c) }
            }
            for(const [b, c] of a) this.sale(s, b, c)
        }
        if($ >= 1) P.onPay?.(`Ventas de la mañana: ${Object.entries(ventas).map(([m, n]) => `${n} de ${nombreDe(m).toLowerCase()}`).join(', ')} · +${Math.round($)} $`)
        for(const m of GENEROS) D.mercado[m] = clamp(D.mercado[m] + (1 - D.mercado[m]) * 0.3 + R(-0.14, 0.14), 0.5, 1.5)
        D.tratos = D.tratos.filter(t => t.hasta >= D.dia); while(D.tratos.length < 3 || D.tratos.length < 5 && Math.random() < 0.35) this.ofrece()
    }
    // ── tratos: alguien pide o vende una partida, por unos días
    ofrece()
    {
        const P = this.P, D = this.D, G = P.mios.reduce((a, s) => a + P.de(s.id).gente, 0), bahia = P.de('Iron Bay'), casa = [...HAMLETS.map(h => h.name), 'Un tratante de paso', ...(bahia && P.tiene(bahia, 'muelle') ? ['La Naviera de Levante', 'El capitán del vapor'] : []), ...(bahia && P.tiene(bahia, 'fabrica') ? ['Hilaturas Iron Bay'] : [])], quien = pick(casa.filter(n => !D.tratos.some(t => t.quien === n)))
        const m = pick(GENEROS), pide = Math.random() < 0.7, n = Math.max(10, Math.round((24 + G * 0.9) * R(0.5, 1.5) * ({ hierro: 0.4, comida: 0.7, tela: 0.3 }[m] ?? 1) / 10) * 10), paga = Math.max(5, Math.round(n * (pide ? VENTA[m] * R(1.6, 2.3) : this.compra(m) * R(0.45, 0.7)))); D.tratos.push({ id: ++D.nt, quien, m, n, $: paga, pide: pide ? 1 : 0, hasta: D.dia + Math.floor(R(2, 6)) })
    }
    tengo(m) { return this.P.mios.reduce((a, s) => a + Math.floor(this.hay(s, this.P.de(s.id), m)), 0) }
    cierra(id, destino = 'valle')
    {
        const D = this.D, t = D.tratos.find(q => q.id === id); if(!t) return null
        if(t.pide) { if(this.tengo(t.m) < t.n) return 'No tienes bastante'; let n = t.n; for(const s of [...this.P.mios].sort((a, b) => this.hay(b, this.P.de(b.id), t.m) - this.hay(a, this.P.de(a.id), t.m))) { const p = this.P.de(s.id), q = Math.min(n, Math.floor(this.hay(s, p, t.m))); this.suma(s, p, t.m, -q); n -= q; if(!n) break } this.v.dinero += t.$ }
        else { if(!this.v.pay(t.$)) return 'No te llega'; const s = this.P.sitio(destino); D.viajes.push({ a: destino, de: t.quien, c: { [t.m]: t.n }, h: 2 + Math.hypot(s.x, s.z) / 3200 }) }
        D.tratos.splice(D.tratos.indexOf(t), 1); D.cerrados = (D.cerrados ?? 0) + 1; this.P.guarda(); this.v.changed?.(); this.P.sound?.gleam?.(); return t.pide ? `Trato hecho con ${t.quien}: +${t.$} $` : `Trato hecho: ${t.n} de ${nombreDe(t.m).toLowerCase()} van de camino`
    }
}
