// Si la gráfica se reinicia o se queda sin memoria, el lienzo queda vacío para siempre y solo se ve el fondo de la página.
// Aquí se apunta dónde estaba el jugador, se recarga y se vuelve al mismo sitio, con texturas algo más ligeras para que no se repita.
const KEY = 'mundo3d.rescate', LIGHT = 'mundo3d.texturas', MINUTES = 10 * 60e3
const read = (store, key) => { try { return JSON.parse(store.getItem(key)) } catch { return null } }
const write = (store, key, v) => { try { v == null ? store.removeItem(key) : store.setItem(key, JSON.stringify(v)) } catch { /* sin almacenamiento */ } }

// parte del tamaño normal a la que se suben las texturas grandes en este equipo (1, todo)
export const alivio = () => { const v = read(localStorage, LIGHT); return v > 0.2 && v <= 1 ? v : 1 }
export const sinAlivio = () => write(localStorage, LIGHT, null)

export class Rescate
{
    constructor()
    {
        const old = read(sessionStorage, KEY); this.times = (old?.times ?? []).filter(t => Date.now() - t < MINUTES)
        this.back = old?.back ?? null; this.gone = false; this.bad = []; if(this.back) this.veil('Recuperando la imagen…')
    }
    // save(), que se pone cuando el mundo está listo: guarda la partida y devuelve { sitio, … } o null si aún no se jugaba. onTired(): ya van varias seguidas
    watch(renderer, { onTired })
    {
        const lost = renderer.onDeviceLost.bind(renderer), error = renderer.onError.bind(renderer)
        this.onTired = onTired
        renderer.onDeviceLost = (info) => { lost(info); this.recover(info.message) }
        renderer.onError = (info) =>
        {
            error(info); if(/OutOfMemory/.test(info.type)) return this.recover(info.message)
            // una orden rechazada suelta no se nota; muchas seguidas dejan la pantalla vacía
            const now = Date.now(); this.bad = this.bad.filter(t => now - t < 4000); this.bad.push(now); if(this.bad.length > 60) this.recover(info.message)
        }
    }
    recover(why)
    {
        if(this.gone) return; this.gone = true; console.warn('Se recupera la gráfica:', why)
        let back = null; try { back = this.save?.() ?? null } catch(e) { console.warn(e) } back ??= this.back
        this.times.push(Date.now()); write(localStorage, LIGHT, Math.max(0.35, alivio() * 0.75)); if(this.times.length === 3) this.onTired?.()
        write(sessionStorage, KEY, { times: this.times, back }); this.veil('Recuperando la imagen…')
        if(this.times.length > 4) return this.veil('La tarjeta gráfica se ha parado varias veces. Cierra otros programas que la usen y vuelve a abrir el juego: tu partida está guardada.')
        setTimeout(() => location.reload(), 700)
    }
    veil(text) { this.root ??= document.body.appendChild(Object.assign(document.createElement('div'), { id: 'rescate' })); this.root.textContent = text; this.root.classList.remove('fuera') }
    done() { this.back = null; write(sessionStorage, KEY, { times: this.times }); this.root?.classList.add('fuera') }
}
