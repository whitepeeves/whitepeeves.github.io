// Lo siguiente que conviene hacer. Con tantas cosas entre manos, siempre hay una a la vista, con lo que falta y su premio; se puede ir a
// otra cosa cuando se quiera, y lo que se hace antes de tiempo también cuenta.
const lleno = (n, de) => `${Math.min(Math.floor(n), de)} de ${de}`
const obra = (D, t) => Math.max(0, ...D.mios.flatMap(s => D.de(s.id).casas.filter(c => c.t === t).map(c => c.p)))
const poco = (p) => p > 0 && p < 1 ? `Obra al ${Math.floor(p * 100)} %` : ''
export const METAS = [
    { id: 'pozo', t: 'Un pozo para El Refugio', como: 'P → Construir → Pozo. La gente vivirá mejor', $: 40, va: ({ D }) => obra(D, 'pozo'), dice: ({ D }) => poco(obra(D, 'pozo')) },
    { id: 'casa', t: 'Levanta una casa', como: 'P → Construir. Donde hay cama libre, llega gente', $: 60, va: ({ D }) => Math.max(obra(D, 'cabana'), obra(D, 'casa'), obra(D, 'casona')), dice: ({ D }) => poco(Math.max(obra(D, 'cabana'), obra(D, 'casa'), obra(D, 'casona'))) },
    { id: 'caballo', t: 'Hazte con un caballo', como: 'La isla es enorme. Acércate despacio a uno suelto y dómalo', $: 30, va: ({ J }) => J.vida.caballo ? 1 : 0 },
    { id: 'gente', t: 'Que El Refugio llegue a 50 vecinos', como: 'Casas, comida y buen ánimo', $: 80, va: ({ D }) => D.de('valle').gente / 50, dice: ({ D }) => lleno(D.de('valle').gente, 50) },
    { id: 'sitio', t: 'Descubre un sitio donde asentarte', como: 'Coge comida y sal del valle por la playa, hacia el este', $: 60, va: ({ D }) => D.d.vistos.some(v => v !== 'Iron Bay') ? 1 : 0 },
    { id: 'funda', t: 'Funda tu segundo pueblo', como: 'Ve hasta el cartel de «Tierra sin dueño» y pulsa E', $: 120, va: ({ D }) => D.mios.length - 1 },
    { id: 'manda', t: 'Pon a un pueblo a ayudar a otro', como: 'P → ‹ → Comercio: elige un pueblo y manda lo que le sobre', $: 80, va: ({ D }) => D.d.mandado ? 1 : 0 },
    { id: 'trato', t: 'Cierra tres tratos', como: 'P → ‹ → Comercio → Tratos. Pagan mejor que el mercado', $: 100, va: ({ D }) => (D.d.cerrados ?? 0) / 3, dice: ({ D }) => lleno(D.d.cerrados ?? 0, 3) },
    { id: 'telar', t: 'Lana y un telar', como: 'Pon pastores y construye el Telar: de ahí sale la tela', $: 100, va: ({ D }) => obra(D, 'telar'), dice: ({ D }) => poco(obra(D, 'telar')) },
    { id: 'tunel', t: 'Cala el túnel del norte', como: 'I → Obras → Túnel. Pica tú o contrata cuadrillas', $: 200, va: ({ J }) => J.tunel.ready ? J.tunel.abierto ? 1 : Math.min(0.999, J.tunel.avance) : 0, dice: ({ J }) => J.tunel.ready ? `${Math.floor(J.tunel.avance * 100)} % picado` : '' },
    { id: 'tren', t: 'Que llegue el tren a Iron Bay', como: 'I → Obras → Ferrocarril. Raíles, traviesas y grava', $: 300, va: ({ J }) => J.ferro.ready && J.ferro.isOpen(1) ? 1 : 0 },
    { id: 'iron', t: 'Acampa en Iron Bay', como: 'Junto al apeadero hay sitio para una ciudad entera', $: 150, va: ({ D }) => D.de('Iron Bay') ? 1 : 0 },
    { id: 'globo', t: 'Tu primera estación de globos', como: 'P → ‹ → Globos. Cuesta mucha tela', $: 250, va: ({ D }) => Math.max(0, ...(D.d.globos ?? []).map(g => g.p)), dice: ({ D }) => poco(Math.max(0, ...(D.d.globos ?? []).map(g => g.p))) },
    { id: 'cuatro', t: 'Cuatro pueblos a tu cargo', como: 'Busca sitios con lo que te falte: hierro, carbón, pastos…', $: 300, va: ({ D }) => D.mios.length / 4, dice: ({ D }) => lleno(D.mios.length, 4) },
    { id: 'ciudad', t: 'Iron Bay, una ciudad de verdad', como: 'Calles, muelle, casas de pisos… y 160 vecinos', $: 600, va: ({ D }) => (D.de('Iron Bay')?.gente ?? 0) / 160, dice: ({ D }) => lleno(D.de('Iron Bay')?.gente ?? 0, 160) },
    { id: 'gran', t: 'La gran estación', como: 'Tres andenes bajo hierro y cristal. Lo más grande de la isla', $: 1000, va: ({ D }) => obra(D, 'gran'), dice: ({ D }) => poco(obra(D, 'gran')) },
]

export class Metas
{
    constructor(J)
    {
        this.J = J; this.D = J.pueblos; this.reloj = 2; const h = this.hud = document.createElement('button'); h.id = 'meta'; h.type = 'button'; h.hidden = true; h.title = 'Ver todas'; this.b = document.createElement('b'); this.p = document.createElement('small'); this.i = document.createElement('i'); h.append(this.b, this.p, this.i); document.getElementById('hud').append(h)
        h.addEventListener('click', () => { h.blur(); J.paneles.open({ kind: 'metas' }) })
    }
    get d() { return this.D.d } va(m) { try { return Math.min(1, m.va(this) || 0) } catch { return 0 } } dice(m) { try { return m.dice?.(this) ?? '' } catch { return '' } }
    get ahora() { return METAS.find(m => !this.d.metas.includes(m.id)) ?? null }
    // las que faltan, con lo que se lleva
    mira()
    {
        // en una partida que ya venía empezada, lo hecho se da por hecho y sin premio
        if(!this.d.metas) { this.d.metas = METAS.filter(m => this.va(m) >= 1).map(m => m.id); this.D.guarda() }
        for(const m of METAS) if(!this.d.metas.includes(m.id) && this.va(m) >= 1) { this.d.metas.push(m.id); this.J.vida.dinero += m.$; this.J.vida.changed?.(); this.J.sound.gleam?.(); this.J.ui.toast(`Conseguido: ${m.t} · +${m.$} $`); this.D.guarda(); break }
        const m = this.ahora; if(!m) { this.hud.hidden = true; return } const t = this.dice(m), v = this.va(m), k = m.id + t; if(this.k !== k) { this.k = k; this.b.textContent = m.t; this.p.textContent = t ? `${t} · ${m.como}` : m.como; this.i.style.width = `${v * 100}%` }
    }
    update(dt) { if((this.reloj -= dt) < 0) { this.reloj = 1; this.mira() } const no = !this.d.metas || !this.ahora || this.J.ui.isOpen || !!this.J.encargos.a || this.d.sinMetas; if(this.hud.hidden !== !!no) this.hud.hidden = !!no }
    panel(P)
    {
        P.title.textContent = 'Lo siguiente'; if(!this.d.metas) this.mira(); P.tabs([['v', '‹ Pueblos'], ['m', 'Lo siguiente']], 'm', k => { if(k === 'v') P.view = { kind: 'pueblos' } }); const l = METAS.filter(m => !this.d.metas.includes(m.id)), y = METAS.length - l.length; P.note(`${y} de ${METAS.length} conseguidas. Puedes hacerlas en el orden que quieras: todas cuentan.`)
        for(const m of l) { const v = this.va(m), t = this.dice(m); P.row(m.t, `${m.como}${t ? `. ${t}` : ''}`, [`+${m.$} $`, () => {}, true]); void v } if(y) { P.head('Conseguido'); P.note(METAS.filter(m => this.d.metas.includes(m.id)).map(m => m.t).join(' · ')) }
        P.row('Verlo en pantalla', this.d.sinMetas ? 'Ahora está escondido' : 'La siguiente meta se ve arriba a la izquierda', [this.d.sinMetas ? 'Mostrar' : 'Esconder', () => { this.d.sinMetas = this.d.sinMetas ? 0 : 1; this.D.guarda() }])
    }
}
