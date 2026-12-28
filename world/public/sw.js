// La isla se guarda sola en el navegador: primero se pide al servidor y, si está apagado, sale de la copia.
const COPIA = 'isla-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) =>
{
    const r = e.request, u = new URL(r.url)
    if(r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range') || u.pathname.includes('/api/')) return
    e.respondWith((async () =>
    {
        const c = await caches.open(COPIA)
        try
        {
            const res = await fetch(r)
            if(res.status === 200) e.waitUntil(c.put(r, res.clone()).catch(() => {}))
            return res
        }
        catch(error)
        {
            const h = await c.match(r, { ignoreSearch: true })
            if(h) return h
            throw error
        }
    })())
})
// lo que se cargó antes de que yo estuviera: la página manda la lista
self.addEventListener('message', (e) => e.waitUntil(caches.open(COPIA).then(async (c) =>
{
    for(const u of e.data) if(!await c.match(u)) await c.add(u).catch(() => {})
})))
