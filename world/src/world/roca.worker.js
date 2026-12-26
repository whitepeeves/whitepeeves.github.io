// Talla una mina en su propio hilo: primero devuelve el hueco con todo lo picado, y luego la malla, trozo a trozo, desde la entrada.
import { Roca } from './roca.js'

self.onmessage = ({ data: { base, id, digs, trozos } }) =>
{
    const r = new Roca({ base, id, digs }); self.postMessage({ field: r.field.slice() })
    for(const key of trozos) { const malla = r.talla(...key); if(malla) self.postMessage({ key, malla }, [malla.pos.buffer, malla.nor.buffer, malla.col.buffer, malla.index.buffer]) }
    self.postMessage({ fin: true })
}
