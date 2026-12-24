// La vida del jugador: dinero, mochila, salud, hambre, energía, frío y calor. Aquí van las reglas y los números;
// lo que se ve está en Paneles.js y los sitios del mundo en world/Trabajos.js.
export const GENERO = {
    piedra: { nombre: 'Piedra', precio: 1 }, cuarzo: { nombre: 'Cuarzo', precio: 3 }, oro: { nombre: 'Pepita de oro', precio: 7 },
    trigo: { nombre: 'Trigo', precio: 2 }, maiz: { nombre: 'Maíz', precio: 2 }, pipas: { nombre: 'Girasol', precio: 2 }, lavanda: { nombre: 'Lavanda', precio: 3 },
    pescado: { nombre: 'Pescado', precio: 5, come: 22 }, hortaliza: { nombre: 'Hortalizas', precio: 2, come: 12 }, uvas: { nombre: 'Uvas', precio: 3, come: 10 }, manzana: { nombre: 'Manzana', precio: 2, come: 12 },
}
export const COMIDA = {
    pan: { nombre: 'Pan', precio: 4, come: 28 }, queso: { nombre: 'Queso', precio: 7, come: 40 }, estofado: { nombre: 'Estofado caliente', precio: 14, come: 75, calienta: 40 },
    cantimplora: { nombre: 'Agua fresca', precio: 2, come: 0, refresca: 50 },
}
export const COSA = { ...GENERO, ...COMIDA }
export const PRECIO_ROPA = { cabeza: 25, cuello: 10, camisa: 20, chaleco: 30, abrigo: 70, manos: 18, cinto: 25, pantalon: 30, zahones: 45, botas: 40, mochila: 50 }
// peones: cobran JORNAL por cada turno de trabajo (TURNO horas de juego) y lo que sacan vale siempre algo más
export const JORNAL = 10, TURNO = 2, MAX_POR_SITIO = 4, MAX_PEONES = 12, COSTE_CAMPO = 60

const clamp = (v, a = 0, b = 100) => v < a ? a : v > b ? b : v
const KEY = 'mundo3d.vida'

export class Vida
{
    constructor()
    {
        this.reset()
        try { this.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { /* sin almacenamiento */ }
    }
    reset()
    {
        this.dinero = 20; this.salud = 100; this.comida = 80; this.energia = 100; this.frio = 0; this.calor = 0
        this.bolsa = { pan: 2 }; this.peones = []; this.campos = {}; this.aviso = {}
    }
    data()
    {
        const r = (v) => Math.round(v)
        return { d: r(this.dinero), s: r(this.salud), h: r(this.comida), e: r(this.energia), f: r(this.frio), c: r(this.calor), bolsa: { ...this.bolsa }, peones: [...this.peones], campos: Object.fromEntries(Object.entries(this.campos).map(([k, v]) => [k, Math.round(v * 100) / 100])) }
    }
    restore(d)
    {
        if(!d || typeof d !== 'object') return
        const n = (v, b) => Number.isFinite(v) ? v : b
        this.dinero = clamp(n(d.d, this.dinero), 0, 1e7); this.salud = clamp(n(d.s, this.salud), 5); this.comida = clamp(n(d.h, this.comida)); this.energia = clamp(n(d.e, this.energia)); this.frio = clamp(n(d.f, 0)); this.calor = clamp(n(d.c, 0))
        if(d.bolsa) { this.bolsa = {}; for(const [k, v] of Object.entries(d.bolsa)) if(COSA[k] && v > 0) this.bolsa[k] = Math.min(9999, v | 0) }
        if(Array.isArray(d.peones)) this.peones = d.peones.filter(k => typeof k === 'string').slice(0, MAX_PEONES)
        if(d.campos) { this.campos = {}; for(const [k, v] of Object.entries(d.campos)) this.campos[k] = clamp(+v || 0, 0, 1) }
        this.changed?.()
    }
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data())) } catch { /* sin almacenamiento */ } }

    // ── mochila y dinero
    add(id, n = 1) { this.bolsa[id] = Math.min(9999, (this.bolsa[id] ?? 0) + n); this.changed?.() }
    take(id, n = 1) { if((this.bolsa[id] ?? 0) < n) return false; this.bolsa[id] -= n; if(!this.bolsa[id]) delete this.bolsa[id]; this.changed?.(); return true }
    pay(n) { if(this.dinero < n) return false; this.dinero -= n; this.changed?.(); return true }
    buy(id) { if(!this.pay(COSA[id].precio)) return false; this.add(id); return true }
    sell(id, n = this.bolsa[id] ?? 0) { if(!GENERO[id] || !n || !this.take(id, n)) return 0; const got = GENERO[id].precio * n; this.dinero += got; this.changed?.(); return got }
    // vende todo lo que no sirve para comer
    sellAll() { let got = 0; for(const id of Object.keys(this.bolsa)) if(GENERO[id] && !GENERO[id].come) got += this.sell(id); return got }
    eat(id)
    {
        const c = COSA[id]; if(!c || c.come === undefined || !this.take(id)) return false
        this.comida = clamp(this.comida + c.come); this.salud = clamp(this.salud + c.come * 0.12); if(c.calienta) this.frio = clamp(this.frio - c.calienta); if(c.refresca) this.calor = clamp(this.calor - c.refresca); this.changed?.(); return true
    }
    // lo mejor que llevas encima para lo que te pasa
    bite()
    {
        const food = Object.keys(this.bolsa).filter(id => COSA[id].come !== undefined)
        if(!food.length) return null
        const want = this.calor > 45 && food.includes('cantimplora') ? 'cantimplora' : food.filter(id => id !== 'cantimplora').sort((a, b) => COSA[a].precio - COSA[b].precio)[0] ?? food[0]
        return this.eat(want) ? COSA[want].nombre : null
    }

    // ── el paso del tiempo. env: { frio, calor } a lo que tiende el cuerpo · rest: 'sentado' | 'fuego' | null
    tick(dt, env, { rest, running } = {})
    {
        this.comida = clamp(this.comida - dt * 0.085 - (running ? dt * 0.05 : 0))
        this.energia = clamp(this.energia + dt * (rest === 'fuego' ? 1.4 : rest === 'sentado' ? 0.9 : running ? -0.22 : -0.035))
        const k = Math.min(1, dt / 28); this.frio += (clamp(env.frio) - this.frio) * (env.frio < this.frio ? k * 3 : k); this.calor += (clamp(env.calor) - this.calor) * (env.calor < this.calor ? k * 3 : k)
        const ills = (this.frio > 72) + (this.calor > 72) + (this.comida <= 1) + (this.energia <= 1)
        this.salud = clamp(this.salud + dt * (ills ? -0.3 * ills : this.comida > 25 ? (rest ? 0.8 : 0.22) : 0))
    }
    // qué avisar ahora (cada cosa, como mucho una vez cada minuto y medio)
    warning(now)
    {
        const list = [['frio', this.frio > 65, 'Tienes mucho frío: abrígate, métete bajo techo o acércate a un fuego'], ['calor', this.calor > 65, 'Te estás asando: quítate el abrigo, ponte sombrero o bebe agua'],
            ['hambre', this.comida < 18, 'Tienes hambre: pulsa Q para comer o compra en una tienda'], ['sueno', this.energia < 15, 'No puedes con tu alma: siéntate o duerme']]
        for(const [id, bad, text] of list) if(bad && now - (this.aviso[id] ?? -999) > 90) { this.aviso[id] = now; return text }
        return null
    }
    get floja() { return this.energia < 8 || this.salud < 25 ? 0.72 : 1 }
}
