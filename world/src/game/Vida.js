// La vida del jugador: dinero, mochila, salud, hambre, energía, frío y calor. Aquí van las reglas y los números;
// lo que se ve está en Paneles.js y los sitios del mundo en world/Trabajos.js.
import { RUTAS, FAENAS, traza, escribe, lee } from '../world/calzada.js'

export const GENERO = {
    piedra: { nombre: 'Piedra', precio: 1, peso: 1, clase: 'mineral', texto: 'Buena para muros y caminos. Pesa lo suyo.' }, cuarzo: { nombre: 'Cuarzo', precio: 3, peso: 0.6, clase: 'mineral', texto: 'Cristales lechosos. Donde hay cuarzo suele haber oro.' }, oro: { nombre: 'Pepita de oro', precio: 9, peso: 0.2, clase: 'mineral', texto: 'Brilla hasta en lo oscuro.' },
    hierro: { nombre: 'Mineral de hierro', precio: 2, peso: 1, clase: 'mineral', texto: 'Hematites roja. Fundida, da carril para el ferrocarril.' }, madera: { nombre: 'Madera', precio: 1, peso: 1.2, clase: 'mineral', texto: 'Troncos rajados. De aquí salen las traviesas.' },
    arena: { nombre: 'Arena', precio: 1, peso: 1, clase: 'mineral', texto: 'De la playa o de piedra molida. Para el mortero y para asentar cantos.' },
    trigo: { nombre: 'Trigo', precio: 2, peso: 0.4, clase: 'campo', texto: 'Una gavilla atada con su propia paja.' }, maiz: { nombre: 'Maíz', precio: 2, peso: 0.3, clase: 'campo', texto: 'Mazorcas recién cortadas.' }, pipas: { nombre: 'Girasol', precio: 2, peso: 0.3, clase: 'campo', texto: 'La cabeza entera, cargada de pipas.' }, lavanda: { nombre: 'Lavanda', precio: 3, peso: 0.1, clase: 'campo', texto: 'Un manojo que perfuma toda la mochila.' },
    pescado: { nombre: 'Pescado', precio: 5, peso: 0.7, come: 22, clase: 'comida', texto: 'Del día. Mejor no guardarlo mucho.' }, hortaliza: { nombre: 'Hortalizas', precio: 2, peso: 0.5, come: 12, clase: 'comida', texto: 'Zanahorias, cebolla y boniato.' }, uvas: { nombre: 'Uvas', precio: 3, peso: 0.3, come: 10, clase: 'comida', texto: 'Un racimo de la viña.' }, manzana: { nombre: 'Manzana', precio: 2, peso: 0.2, come: 12, clase: 'comida', texto: 'Roja y crujiente.' },
}
// lo que da el monte: pieles para vender o para que el sastre las cosa, y carne
Object.assign(GENERO, {
    carne: { nombre: 'Carne', precio: 4, peso: 0.8, come: 14, clase: 'comida', texto: 'Cruda alimenta poco. En una hoguera es otra cosa.' }, piel: { nombre: 'Piel de ciervo', precio: 14, peso: 2.4, clase: 'caza', texto: 'Suave y fuerte. El sastre hace chaquetas con ella.' }, piel_conejo: { nombre: 'Piel de conejo', precio: 4, peso: 0.3, clase: 'caza', texto: 'Pequeña y muy suave. Para forros y guantes.' },
    piel_lobo: { nombre: 'Piel de lobo', precio: 20, peso: 2, clase: 'caza', texto: 'Tupida. Los pastores pagan bien por ellas.' }, piel_oso: { nombre: 'Piel de oso', precio: 55, peso: 6, clase: 'caza', texto: 'Pesa como un colchón y abriga como tres.' }, medallon: { nombre: 'Joya antigua', precio: 60, peso: 0.2, clase: 'caza', texto: 'Oro viejo con una piedra roja. Alguien la enterró por algo.' },
})
export const COMIDA = {
    pan: { nombre: 'Pan', precio: 4, peso: 0.5, come: 28, clase: 'comida', texto: 'Hogaza de corteza dura.' }, queso: { nombre: 'Queso', precio: 7, peso: 0.8, come: 40, clase: 'comida', texto: 'Curado. Aguanta semanas.' }, estofado: { nombre: 'Estofado caliente', precio: 14, peso: 0.7, come: 75, calienta: 40, clase: 'comida', texto: 'Llena la tripa y quita el frío.' },
    cantimplora: { nombre: 'Cantimplora', precio: 2, peso: 0.6, come: 0, refresca: 50, clase: 'comida', texto: 'Agua fresca para el calor.' },
}
export const UTIL = { rifle: { nombre: 'Rifle de repetición', precio: 65, peso: 3.6, clase: 'util', texto: 'Palanca, quince tiros y buena madera. Botón derecho para apuntar.' }, balas: { nombre: 'Balas', precio: 1, peso: 0.02, clase: 'util', texto: 'Del 44. Se gastan de una en una.' }, cuerda: { nombre: 'Cuerda', precio: 3, peso: 1, clase: 'util', texto: 'De cáñamo. Para traerse a una vaca, por ejemplo.' }, farol: { nombre: 'Farol', precio: 8, peso: 0.8, clase: 'util', texto: 'Llevándolo encima ves más en la mina. Con G lo dejas puesto en el suelo.' }, ...globalThis.__ISLA ? { dinamita: { nombre: 'Cartucho de dinamita', precio: 14, peso: 0.6, clase: 'util', texto: 'Para el frente del túnel: tres metros de golpe. Enciende la mecha y corre.' } } : {} }
export const APEROS = { pico: { nombre: 'Pico', texto: 'Acero forjado y mango de fresno. Para las minas.' }, hacha: { nombre: 'Hacha', texto: 'Para tumbar pinos en las talas.' }, azada: { nombre: 'Azada', texto: 'Para el campo.' }, cana: { nombre: 'Caña de pescar', texto: 'De bambú, con carrete de latón.' } }
// lo que sale de los talleres. No se lleva encima: va del taller al almacén de la obra y de ahí al tajo
export const REFINADO = {
    grava: { nombre: 'Grava', precio: 1, clase: 'refinado', texto: 'Piedra machacada: balasto para la vía y macadán para los caminos.' }, labrada: { nombre: 'Piedra labrada', precio: 3, clase: 'refinado', texto: 'Adoquines y sillares cortados a cincel.' },
    viga: { nombre: 'Vigas', precio: 3, clase: 'refinado', texto: 'Madera escuadrada: traviesas y armazón de casas.' }, tabla: { nombre: 'Tablas', precio: 1, clase: 'refinado', texto: 'Tablones de sierra para suelos, paredes y tejados.' }, carbon: { nombre: 'Carbón vegetal', precio: 1, clase: 'refinado', texto: 'Madera cocida bajo tierra. Alimenta el horno y la fragua.' },
    cemento: { nombre: 'Cemento', precio: 2, clase: 'refinado', texto: 'Caliza cocida y molida. Con arena y agua se hace el mortero.' }, lingote: { nombre: 'Lingotes', precio: 8, clase: 'refinado', texto: 'Hierro colado en lecho de arena.' }, carril: { nombre: 'Carriles', precio: 10, clase: 'refinado', texto: 'Hierro estirado al rojo, a martillo.' }, clavos: { nombre: 'Clavos y escarpias', precio: 0.5, clase: 'refinado', texto: 'Forjados de uno en uno.' },
}
// lo que no se compra ni se vende
export const RAREZA = { lana: { nombre: 'Lana', precio: 1, clase: 'refinado', texto: 'De las ovejas de tus pastores. En el telar se hace tela.' }, tela: { nombre: 'Tela', precio: 4, clase: 'refinado', texto: 'Tejida en el telar. Para ropa y, sobre todo, para globos.' }, escombro: { nombre: 'Escombro', precio: 0, peso: 1, clase: 'refinado', texto: 'Cascotes y tierra del túnel. Cribado, da balasto para la vía.' }, asado: { nombre: 'Carne asada', precio: 8, peso: 0.6, come: 62, calienta: 14, clase: 'comida', texto: 'Hecha a la brasa, con el borde crujiente.' }, mapa: { nombre: 'Mapa del tesoro', precio: 0, peso: 0.05, clase: 'util', texto: 'Una cruz roja y cuatro garabatos. Míralo en Diario.' }, carta: { nombre: 'Carta', precio: 0, peso: 0.05, clase: 'util', texto: 'Lacrada. No es para ti.' } }
export const COSA = { ...RAREZA, ...GENERO, ...COMIDA, ...UTIL, ...REFINADO }
// el almacén de la obra, en el orden en que se enseña, y a cuánto sale comprarlo hecho
export const CRUDO = ['piedra', 'madera', 'hierro', 'arena'], ALMACEN = [...CRUDO, ...Object.keys(REFINADO), ...globalThis.__ISLA ? ['escombro', 'lana', 'tela'] : []], PRECIO = { ...Object.fromEntries(Object.entries(REFINADO).map(([k, c]) => [k, c.precio])), piedra: 1, madera: 1, hierro: 3, arena: 1, ...(globalThis.__ISLA ? { escombro: 1, lana: 1.2, tela: 4.4 } : {}) }
// los talleres que levanta el jugador, y lo que se hace en cada uno. golpe: lo que sale de cada golpe a mano · turno: lo que hace un oficial en un turno
export const TALLER = {
    canteria: { nombre: 'Cantería', texto: 'Un tejadillo con bancos de piedra, para machacar grava, moler arena y labrar adoquines.', material: { madera: 30, piedra: 20 }, dinero: 0, turnos: 7 }, aserradero: { nombre: 'Aserradero', texto: 'Sierra circular movida por una locomóvil de vapor. Hace vigas y tablas.', material: { madera: 50, piedra: 15 }, dinero: 150, turnos: 11 },
    horno: { nombre: 'Horno de hierro', texto: 'Un horno alto de piedra y su carbonera: de la madera, carbón; del mineral, lingotes; de la caliza, cemento.', material: { piedra: 90, madera: 25 }, dinero: 0, turnos: 13 }, fragua: { nombre: 'Fragua', texto: 'Hogar, fuelle y yunque. Aquí se forjan carriles y clavos.', material: { labrada: 40, viga: 12, tabla: 30 }, dinero: 40, turnos: 11 },
}
export const RECETA = {
    arena: { taller: 'canteria', de: { piedra: 1 }, da: 2, golpe: 2, turno: 24, hacer: 'Moler arena' }, cemento: { taller: 'horno', de: { piedra: 2, carbon: 1 }, da: 3, golpe: 3, turno: 21, hacer: 'Cocer cemento' },
    grava: { taller: 'canteria', de: { piedra: 1 }, da: 2, golpe: 2, turno: 24, hacer: 'Machacar grava' }, labrada: { taller: 'canteria', de: { piedra: 1 }, da: 1, golpe: 1, turno: 9, hacer: 'Labrar piedra' }, viga: { taller: 'aserradero', de: { madera: 1 }, da: 1, golpe: 1, turno: 9, hacer: 'Serrar vigas' }, tabla: { taller: 'aserradero', de: { madera: 1 }, da: 3, golpe: 3, turno: 27, hacer: 'Serrar tablas' },
    carbon: { taller: 'horno', de: { madera: 2 }, da: 3, golpe: 3, turno: 27, hacer: 'Hacer carbón' }, lingote: { taller: 'horno', de: { hierro: 2, carbon: 2 }, da: 1, golpe: 1, turno: 5, hacer: 'Fundir lingotes' }, carril: { taller: 'fragua', de: { lingote: 1, carbon: 1 }, da: 1, golpe: 1, turno: 5, hacer: 'Forjar carril' }, clavos: { taller: 'fragua', de: { lingote: 1, carbon: 1 }, da: 24, golpe: 12, turno: 72, hacer: 'Forjar clavos' },
}
// una cuadrilla rinde según sus manos hasta ocho; de ahí en adelante se estorban y cada uno rinde menos (pero cobra igual)
// (y comidos, una cuarta parte más: `animo` lo pone el rancho del día)
const animo = { k: 0 }
export const rinde = (n) => (n <= 8 ? n : 8 + (n - 8) * 0.65) * (1 + animo.k * 0.25)
// campos propios donde uno quiera (world/Cultivos.js). dias: lo que tarda en crecer · da: por metro cuadrado · semilla: $ el metro · racion: lo que alimenta cada uno
export const CULTIVOS = {
    trigo: { nombre: 'Trigo', dias: 2, da: 0.28, semilla: 0.05, racion: 2 }, maiz: { nombre: 'Maíz', dias: 2.5, da: 0.33, semilla: 0.05, racion: 2 }, hortaliza: { nombre: 'Hortalizas', dias: 1.5, da: 0.24, semilla: 0.07, racion: 2.5 },
    pipas: { nombre: 'Girasol', dias: 2.2, da: 0.32, semilla: 0.05, racion: 0.8 }, lavanda: { nombre: 'Lavanda', dias: 3, da: 0.27, semilla: 0.08, racion: 0 },
}
export const TAMANOS = { huerto: [9, 9], mediano: [18, 13], grande: [28, 20] }
// turnos por metro (de cerca, la primera; cuadrado, las demás). Crecer va solo
export const FAENA_CAMPO = [{ nombre: 'Cercando', hacer: 'Clavar la cerca', turnos: 0.03, clip: 'clavar', tool: 'martillo', sound: 'martillo' }, { nombre: 'Arando', hacer: 'Cavar la tierra', turnos: 0.008, clip: 'cavar', tool: 'azada', sound: 'campo' }, { nombre: 'Sembrando', hacer: 'Sembrar', turnos: 0.004, clip: 'plantar', tool: null, sound: 'campo' }, { nombre: 'Creciendo', turnos: 0 }, { nombre: 'Segando', hacer: 'Segar', turnos: 0.008, clip: 'rastrillar', tool: 'guadana', sound: 'campo' }]
export const cosechaDe = (c, m2) => Math.round(m2 * CULTIVOS[c].da), semilla = (c, m2) => m2 * CULTIVOS[c].semilla
// gasta `need` × k de material y `wage` de dinero, o devuelve el nombre de lo que falta
export function gastar(v, need, k = 1, wage = 0)
{
    if(v.dinero < wage) return 'dinero para los jornales'; for(const [m, q] of Object.entries(need)) if((v.acopio[m] ?? 0) < q * k - 1e-9) return COSA[m].nombre.toLowerCase()
    v.dinero -= wage; for(const [m, q] of Object.entries(need)) v.acopio[m] = Math.max(0, v.acopio[m] - q * k); return null
}
// orden de los dibujos en tex/vida_iconos.webp (blender/iconos_vida.py)
export const ICONOS = 'piedra cuarzo oro trigo maiz pipas lavanda pescado hortaliza uvas manzana pan queso estofado cantimplora farol pico azada cana madera hierro grava labrada viga tabla carbon lingote carril clavos hacha arena cemento rifle balas piel piel_conejo piel_lobo piel_oso carne asado mapa carta cuerda medallon lana tela'.split(' ')
export const AGUANTE = 40 // kilos que caben en la mochila
export const PRECIO_ROPA = { cabeza: 25, cuello: 10, camisa: 20, chaleco: 30, abrigo: 70, manos: 18, cinto: 25, pantalon: 30, zahones: 45, botas: 40, mochila: 50 }
// peones: cobran JORNAL por cada turno de trabajo (TURNO horas de juego) y lo que sacan vale siempre algo más
export const JORNAL = 10, TURNO = 2, COSTE_CAMPO = 60, TOPE = 999 // sin límite de gente: el tope es solo para que nadie escriba un número imposible

// casas que se pueden levantar: el material sale del almacén según avanza la obra, y los jornales igual (turnos: los que hacen falta en total)
export const CASAS = [{ nombre: 'Cabaña', texto: 'De tablas, con lumbre y cama. Para empezar.', material: { piedra: 20, viga: 24, tabla: 60, clavos: 60 }, turnos: 12, alquiler: 8 }, { nombre: 'Casa', texto: 'Más ancha, con ventanas a los cuatro lados.', material: { piedra: 35, viga: 45, tabla: 130, clavos: 140 }, turnos: 24, alquiler: 16 }, { nombre: 'Casona', texto: 'De piedra, con piso arriba y escalera.', material: { labrada: 160, viga: 60, tabla: 110, clavos: 160 }, turnos: 48, alquiler: 34 }]
export const ARCON = 300 // kilos que caben en el arcón de cada casa (es el mismo para todas)
const VALOR = { wheat: 2, corn: 2, sunflower: 2, lavender: 3, vine: 3, orchard: 2, garden: 2 }
export const granero = (f) => Math.round(f.w * f.d / 18) // lo que da un campo propio cada día
export const precioFinca = (s) => s.tipo === 'mina' ? 700 + Math.round((s.mina.oro ?? 0.25) * 2000 / 10) * 10 : 60 + Math.round(granero(s) * (VALOR[s.crop] ?? 2) * 2.4 / 10) * 10

// «300 m» y «nordeste», para decir dónde queda algo
export const lejos = (d) => d < 950 ? Math.max(10, Math.round(d / 10) * 10) + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'
export const rumbo = (dx, dz) => ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'sudoeste', 'oeste', 'noroeste'][Math.round(Math.atan2(dx, -dz) / (Math.PI / 4) + 8) % 8]

const clamp = (v, a = 0, b = 100) => v < a ? a : v > b ? b : v
const KEY = globalThis.__ISLA ? 'mundo3d.isla.vida' : 'mundo3d.vida'

export class Vida
{
    constructor()
    {
        traza(); this.reset()
        try { this.restore(JSON.parse(localStorage.getItem(KEY) ?? 'null')); this.mine(JSON.parse(localStorage.getItem(KEY + '.minas') ?? 'null')) } catch { /* sin almacenamiento */ }
    }
    reset()
    {
        this.dinero = 20; this.salud = 100; this.comida = 80; this.energia = 100; this.frio = 0; this.calor = 0
        this.bolsa = { pan: 2, farol: 1 }; this.peones = []; this.campos = {}; this.aviso = {}; this.minas = {}; this.faroles = {}
        this.tramos = {}; this.acopio = Object.fromEntries(ALMACEN.map(k => [k, 0])); this.caminos = {}; this.obras = []; this.talleres = {}; this.oficiales = {}; this.porte = false; this.huertas = []; this.despensa = {}; this.rancho = false; animo.k = 0; this.envio = false // el Gran Ferrocarril (world/Ferrocarril.js): obra de cada tramo, almacén, y si los peones mandan allí lo que sacan
        this.aventura = { hechos: 0, cadena: 0, fama: 0, tesoros: 0, leyendas: 0, activo: null } // encargos, mapas del tesoro y animales legendarios (game/Encargos.js, world/Secretos.js)
        this.crece = {}; this.mercado = 1 // los pueblos de las estaciones (world/Crecer.js), y a cuánto se vende en la tienda en la que estás
        this.caballo = null // el tuyo: { n: nombre, seed, size, fe: confianza, li: limpio, ha: comido, x, z, yaw } (game/Montura.js)
        this.parcelas = {}; this.fincas = {}; this.arcon = {} // { parcela: [modelo (−1, solo tierra), colores, obra 0..1, albañiles, alquilada] }, { campo: cosecha lista }
    }
    data()
    {
        const r = (v) => Math.round(v)
        return { d: r(this.dinero), s: r(this.salud), h: r(this.comida), e: r(this.energia), f: r(this.frio), c: r(this.calor), bolsa: { ...this.bolsa }, peones: [], tajos: this.peones.reduce((o, k) => { o[k] = (o[k] ?? 0) + 1; return o }, {}), campos: Object.fromEntries(Object.entries(this.campos).map(([k, v]) => [k, Math.round(v * 100) / 100])),
            parcelas: Object.fromEntries(Object.entries(this.parcelas).map(([k, p]) => [k, p.map((v, i) => i === 2 ? Math.round(v * 1e4) / 1e4 : v)])), fincas: Object.fromEntries(Object.entries(this.fincas).map(([k, v]) => [k, Math.round(v * 10) / 10])), arcon: { ...this.arcon },
            tramos: Object.fromEntries(Object.entries(this.tramos).map(([k, p]) => [k, [Math.round(p[0] * 1e4) / 1e4, p[1], p[2], p[3]]])), acopio: Object.fromEntries(Object.entries(this.acopio).map(([k, v]) => [k, Math.round(v * 100) / 100])), envio: this.envio ? 1 : 0, porte: this.porte ? 1 : 0, rancho: this.rancho ? 1 : 0, animo: Math.round(animo.k * 100) / 100, despensa: { ...this.despensa }, huertas: this.huertas.map(h => [h.x, h.z, Math.round(h.r * 1e3) / 1e3, h.w, h.d, Object.keys(CULTIVOS).indexOf(h.c), h.f, Math.round(h.p * 1e4) / 1e4, h.n, h.v, h.e]),
            caminos: Object.fromEntries(Object.entries(this.caminos).filter(([, l]) => l.some(v => v)).map(([k, l]) => [k, escribe(l)])), obras: this.obras.map(o => [o.k, o.i, Math.round(o.p * 100) / 100, o.to, o.dir > 0 ? 1 : 0, o.n, o.f]), talleres: Object.fromEntries(Object.entries(this.talleres).map(([k, p]) => [k, [Math.round(p[0] * 1e4) / 1e4, p[1]]])), oficiales: { ...this.oficiales }, crece: Object.fromEntries(Object.entries(this.crece).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), aventura: { ...this.aventura, activo: this.aventura.activo ? [...this.aventura.activo] : null }, ...(this.caballo ? { caballo: ['n', 'seed', 'size', 'fe', 'li', 'ha', 'x', 'z', 'yaw'].map(k => Math.round(this.caballo[k] * 1000) / 1000) } : {}) }
    }
    restore(d)
    {
        if(!d || typeof d !== 'object') return
        const n = (v, b) => Number.isFinite(v) ? v : b
        this.dinero = clamp(n(d.d, this.dinero), 0, 1e7); this.salud = clamp(n(d.s, this.salud), 5); this.comida = clamp(n(d.h, this.comida)); this.energia = clamp(n(d.e, this.energia)); this.frio = clamp(n(d.f, 0)); this.calor = clamp(n(d.c, 0))
        if(d.bolsa) { this.bolsa = {}; for(const [k, v] of Object.entries(d.bolsa)) if(COSA[k] && v > 0) this.bolsa[k] = Math.min(9999, v | 0) }
        if(Array.isArray(d.peones)) this.peones = d.peones.filter(k => typeof k === 'string').slice(0, TOPE)
        if(d.tajos) this.peones = Object.entries(d.tajos).flatMap(([k, n]) => Array(clamp(n | 0, 0, TOPE)).fill(k)).slice(0, TOPE)
        if(d.campos) { this.campos = {}; for(const [k, v] of Object.entries(d.campos)) this.campos[k] = clamp(+v || 0, 0, 1) }
        if(d.parcelas) { this.parcelas = {}; for(const [k, p] of Object.entries(d.parcelas)) if(Array.isArray(p) && p.length === 5 && p.every(Number.isFinite)) this.parcelas[k] = [clamp(p[0] | 0, -1, 2), clamp(p[1] | 0, 0, 5), clamp(p[2], 0, 1), clamp(p[3] | 0, 0, TOPE), p[4] ? 1 : 0] }
        if(d.fincas) { this.fincas = {}; for(const [k, v] of Object.entries(d.fincas)) this.fincas[k] = clamp(+v || 0, 0, 999) }
        if(d.arcon) { this.arcon = {}; for(const [k, v] of Object.entries(d.arcon)) if(COSA[k] && v > 0) this.arcon[k] = Math.min(9999, v | 0) }
        if(d.tramos) { this.tramos = {}; for(const [k, p] of Object.entries(d.tramos)) if(/^\d$/.test(k) && Array.isArray(p) && p.length === 4 && p.every(Number.isFinite)) this.tramos[k] = [clamp(p[0], 0, 1), clamp(p[1] | 0, 0, TOPE), clamp(p[2] | 0, 0, 3), p[3] ? 1 : 0] }
        if(d.acopio) for(const k of Object.keys(this.acopio)) this.acopio[k] = clamp(+d.acopio[k] || 0, 0, 999999)
        if(d.envio !== undefined) this.envio = !!d.envio; if(d.porte !== undefined) this.porte = !!d.porte; this.rancho = !!d.rancho; animo.k = clamp(+d.animo || 0, 0, 1)
        if(d.despensa) { this.despensa = {}; for(const [k, v] of Object.entries(d.despensa)) if(CULTIVOS[k] && v > 0) this.despensa[k] = Math.min(99999, +v) }
        if(Array.isArray(d.huertas)) this.huertas = d.huertas.filter(h => Array.isArray(h) && h.length === 11 && h.every(Number.isFinite) && h[3] > 3 && h[3] < 40 && h[4] > 3 && h[4] < 40 && Object.keys(CULTIVOS)[h[5]]).slice(0, 24).map(([x, z, r, w, D, c, f, p, n, v, e]) => ({ x, z, r, w, d: D, c: Object.keys(CULTIVOS)[c], f: clamp(f | 0, 0, 4), p: clamp(p, 0, 0.9999), n: clamp(n | 0, 0, TOPE), v: v ? 1 : 0, e: clamp(e | 0, 0, 2) }))
        if(d.caminos) { this.caminos = {}; for(const r of RUTAS) { const l = d.caminos[r.id] && lee(d.caminos[r.id], r.trozos); if(l) this.caminos[r.id] = l } }
        if(Array.isArray(d.obras)) this.obras = d.obras.filter(o => Array.isArray(o) && (o.length === 6 || o.length === 7) && o.every(Number.isFinite) && o[3] > (this.caminos[RUTAS[o[0]]?.id]?.[o[1]] ?? 0) && RUTAS[o[0]] && o[1] >= 0 && o[1] < RUTAS[o[0]].trozos && (this.caminos[RUTAS[o[0]].id]?.[o[1]] ?? 0) < 3).map(([k, i, p, to, dir, n, f = 0]) => ({ f: clamp(f | 0, 0, FAENAS[clamp(to | 0, 1, 3)].length - 1), k, i: i | 0, p: clamp(p, 0, 9), to: clamp(to | 0, 1, 3), dir: dir ? 1 : -1, n: clamp(n | 0, 0, TOPE) }))
        if(d.talleres) { this.talleres = {}; for(const [k, p] of Object.entries(d.talleres)) if(TALLER[k] && Array.isArray(p)) this.talleres[k] = [clamp(+p[0] || 0, 0, 1), clamp(p[1] | 0, 0, TOPE)] }
        if(d.oficiales) { this.oficiales = {}; for(const [k, n] of Object.entries(d.oficiales)) if(RECETA[k] && n > 0) this.oficiales[k] = clamp(n | 0, 0, TOPE) }
        if(d.crece) { this.crece = {}; for(const [k, v] of Object.entries(d.crece)) if(/^\d{1,2}$/.test(k)) this.crece[k] = clamp(+v || 0, 0, 9) }
        if(d.aventura && typeof d.aventura === 'object') { const a = this.aventura; for(const k of ['hechos', 'cadena', 'fama', 'tesoros', 'leyendas']) a[k] = clamp(d.aventura[k] | 0, 0, 1e6); const q = d.aventura.activo; a.activo = Array.isArray(q) && q.length === 8 && q.slice(0, 3).every(t => typeof t === 'string') && q.slice(3).every(Number.isFinite) ? q : null }
        if(Array.isArray(d.caballo) && d.caballo.length === 9 && d.caballo.every(Number.isFinite)) { const [n, seed, size, fe, li, ha, x, z, yaw] = d.caballo; this.caballo = { n: clamp(n | 0, 0, 19), seed: clamp(seed, 0, 1), size: clamp(size, 0.8, 1.2), fe: clamp(fe), li: clamp(li), ha: clamp(ha), x, z, yaw } } else if(d.d !== undefined) this.caballo = null
        this.changed?.()
    }
    // lo excavado va aparte: ocupa más y cambia menos
    works() { return { minas: { ...this.minas }, faroles: { ...this.faroles } } }
    mine(d) { if(!d || typeof d !== 'object') return; for(const [k, v] of Object.entries(d.minas ?? {})) if(typeof v === 'string' && v.length >= (this.minas[k]?.length ?? 0)) this.minas[k] = v; for(const [k, v] of Object.entries(d.faroles ?? {})) if(Array.isArray(v) && v.length >= (this.faroles[k]?.length ?? 0)) this.faroles[k] = v.filter(q => Array.isArray(q) && q.every(Number.isFinite)).slice(0, 24) }
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data())); if(this.dug !== false) { localStorage.setItem(KEY + '.minas', JSON.stringify(this.works())); this.unsent ||= this.dug; this.dug = false } } catch { /* sin almacenamiento */ } }

    // ── la despensa de los obreros
    get raciones() { let r = 0; for(const [k, n] of Object.entries(this.despensa)) r += n * (CULTIVOS[k]?.racion ?? 0); return Math.floor(r) }
    come(r) { for(const k of ['hortaliza', 'trigo', 'maiz', 'pipas']) { const q = CULTIVOS[k].racion, n = Math.min(this.despensa[k] ?? 0, r / q); if(n > 0) { this.despensa[k] -= n; r -= n * q } if(this.despensa[k] < 0.01) delete this.despensa[k] } this.changed?.() }
    harto(k) { animo.k = k } get animo() { return animo.k }
    guarda(id) { const n = this.bolsa[id] ?? 0; if(n && this.take(id, n)) this.despensa[id] = (this.despensa[id] ?? 0) + n; return n }

    // ── mochila y dinero
    get peso() { let k = 0; for(const [id, n] of Object.entries(this.bolsa)) k += COSA[id].peso * n; return k }
    // vaciar el mineral en una vagoneta: se vende solo, un poco más barato
    cart() { this.mercado = 1; if(this.envio) this.send(); let got = 0; for(const id of ['piedra', 'cuarzo', 'oro', 'hierro']) got += this.sell(id); const fee = Math.floor(got * 0.1); this.dinero -= fee; this.changed?.(); return got - fee }
    // piedra, madera y hierro de la mochila, al almacén del ferrocarril
    send() { let all = 0; for(const id of CRUDO) { const n = this.bolsa[id] ?? 0; if(n && this.take(id, n)) { this.acopio[id] += n; all += n } } if(all) this.changed?.(); return all }
    add(id, n = 1) { if(this.peso + COSA[id].peso * n > AGUANTE) return false; this.bolsa[id] = Math.min(9999, (this.bolsa[id] ?? 0) + n); this.changed?.(); return true }
    take(id, n = 1) { if((this.bolsa[id] ?? 0) < n) return false; this.bolsa[id] -= n; if(!this.bolsa[id]) delete this.bolsa[id]; this.changed?.(); return true }
    // el arcón de casa
    get guardado() { let k = 0; for(const [id, n] of Object.entries(this.arcon)) k += COSA[id].peso * n; return k }
    stow(id, n = 1) { n = Math.min(n, this.bolsa[id] ?? 0, Math.floor((ARCON - this.guardado) / COSA[id].peso)); if(n <= 0 || !this.take(id, n)) return 0; this.arcon[id] = (this.arcon[id] ?? 0) + n; this.changed?.(); return n }
    fetch(id, n = 1) { n = Math.min(n, this.arcon[id] ?? 0, Math.floor((AGUANTE - this.peso) / COSA[id].peso)); if(n <= 0 || !this.add(id, n)) return 0; this.arcon[id] -= n; if(!this.arcon[id]) delete this.arcon[id]; return n }
    // la cosecha de un campo propio: a la mochila, o al arriero, que se queda la décima parte
    reap(site, id) { const n = Math.min(Math.floor(this.fincas[site] ?? 0), Math.floor((AGUANTE - this.peso) / COSA[id].peso)); if(n <= 0 || !this.add(id, n)) return 0; this.fincas[site] -= n; return n }
    haul(site, id) { const n = Math.floor(this.fincas[site] ?? 0), got = Math.floor(n * GENERO[id].precio * 0.9); if(!n) return 0; this.fincas[site] -= n; this.dinero += got; this.changed?.(); return got }
    pay(n) { if(this.dinero < n) return false; this.dinero -= n; this.changed?.(); return true }
    buy(id) { if(this.dinero < COSA[id].precio || !this.add(id)) return false; return this.pay(COSA[id].precio) }
    sell(id, n = this.bolsa[id] ?? 0) { if(!GENERO[id] || !n || !this.take(id, n)) return 0; const got = Math.round(GENERO[id].precio * n * this.mercado); this.dinero += got; this.changed?.(); return got }
    // vende todo lo que no sirve para comer
    sellAll() { let got = 0; for(const id of Object.keys(this.bolsa)) if(GENERO[id] && !GENERO[id].come) got += this.sell(id); return got }
    eat(id)
    {
        const c = COSA[id]; if(!c || c.come === undefined || !this.take(id)) return false; this.onEat?.(id)
        this.comida = clamp(this.comida + c.come); this.salud = clamp(this.salud + c.come * 0.12); if(c.calienta) this.frio = clamp(this.frio - c.calienta); if(c.refresca) this.calor = clamp(this.calor - c.refresca); this.changed?.(); return true
    }
    // lo mejor que llevas encima para lo que te pasa
    bite()
    {
        const food = Object.keys(this.bolsa).filter(id => COSA[id].come !== undefined)
        if(!food.length) return null
        const want = this.calor > 45 && food.includes('cantimplora') ? 'cantimplora' : food.filter(id => id !== 'cantimplora').sort((a, b) => COSA[a].precio - COSA[b].precio)[0] ?? food[0]
        return this.eat(want) ? want : null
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
