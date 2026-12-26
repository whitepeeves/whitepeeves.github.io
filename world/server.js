// Servidor del juego: sirve dist/ y guarda las cuentas (nombre, contraseña cifrada y el sitio donde se quedó cada uno).
// Los datos viven en una base SQLite dentro del volumen de Railway; sin volumen, en ./datos.
import { createServer } from 'node:http'
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const HERE = fileURLToPath(new URL('.', import.meta.url)), DIST = join(HERE, 'dist')
const DATA = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATOS || join(HERE, 'datos')
const PORT = Number(process.env.PORT) || 8080, DAY = 86400e3, LASTS = 180 * DAY
const SECURE = process.env.RAILWAY_ENVIRONMENT_NAME ? '; Secure' : ''

mkdirSync(DATA, { recursive: true })
const db = new DatabaseSync(join(DATA, 'cuentas.db'))
db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;
CREATE TABLE IF NOT EXISTS cuentas (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, llave TEXT NOT NULL UNIQUE, sal BLOB NOT NULL, clave BLOB NOT NULL, sitio TEXT, creada INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sesiones (ficha BLOB PRIMARY KEY, cuenta INTEGER NOT NULL REFERENCES cuentas(id) ON DELETE CASCADE, caduca INTEGER NOT NULL);`)
for(const k of ['gente', 'minas']) if(!db.prepare('SELECT 1 FROM pragma_table_info(\'cuentas\') WHERE name = ?').get(k)) db.exec(`ALTER TABLE cuentas ADD COLUMN ${k} TEXT`)
const Q = {
    find: db.prepare('SELECT * FROM cuentas WHERE llave = ?'),
    add: db.prepare('INSERT INTO cuentas (nombre, llave, sal, clave, creada) VALUES (?, ?, ?, ?, ?)'),
    drop: db.prepare('DELETE FROM cuentas WHERE id = ?'),
    place: db.prepare('UPDATE cuentas SET sitio = ? WHERE id = ?'),
    mines: db.prepare('UPDATE cuentas SET minas = ? WHERE id = ?'),
    people: db.prepare('UPDATE cuentas SET gente = ? WHERE id = ?'),
    open: db.prepare('INSERT INTO sesiones (ficha, cuenta, caduca) VALUES (?, ?, ?)'),
    who: db.prepare('SELECT c.*, s.caduca FROM sesiones s JOIN cuentas c ON c.id = s.cuenta WHERE s.ficha = ? AND s.caduca > ?'),
    extend: db.prepare('UPDATE sesiones SET caduca = ? WHERE ficha = ?'),
    close: db.prepare('DELETE FROM sesiones WHERE ficha = ?'),
    sweep: db.prepare('DELETE FROM sesiones WHERE caduca < ?'),
}

class Fail extends Error { constructor(status, message) { super(message); this.status = status } }

// ── contraseñas: scrypt con sal propia; nunca se guardan ni se escriben en el registro
let busy = 0
async function digest(password, salt)
{
    if(busy >= 6) throw new Fail(503, 'Hay mucha gente entrando. Prueba en unos segundos.')
    busy++
    try { return await new Promise((ok, no) => scrypt(password, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? no(e) : ok(k))) }
    finally { busy-- }
}
const DUMMY = randomBytes(16)

// ── límites por visitante
const tallies = new Map()
function spend(key, most, span)
{
    const now = Date.now(); let t = tallies.get(key)
    if(!t || t.until < now) tallies.set(key, t = { n: 0, until: now + span })
    if(++t.n > most) throw new Fail(429, 'Demasiados intentos. Espera unos minutos y vuelve a probar.')
}
setInterval(() => { const now = Date.now(); for(const [k, t] of tallies) if(t.until < now) tallies.delete(k); Q.sweep.run(now) }, 600e3).unref()

// ── sesión: ficha al azar en una galleta que el código de la página no puede leer; en la base solo va su huella
const mark = (token) => createHash('sha256').update(token).digest()
const tokenOf = (req) => /(?:^|;\s*)sesion=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1]
const cookie = (token, age) => `sesion=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${SECURE}`
function session(req, res)
{
    const token = tokenOf(req), row = token && Q.who.get(mark(token), Date.now()); if(!row) return null
    if(row.caduca < Date.now() + LASTS - 7 * DAY) { Q.extend.run(Date.now() + LASTS, mark(token)); res.setHeader('Set-Cookie', cookie(token, LASTS / 1000)) }
    return row
}
function open(res, id) { const token = randomBytes(32).toString('base64url'); Q.open.run(mark(token), id, Date.now() + LASTS); res.setHeader('Set-Cookie', cookie(token, LASTS / 1000)) }

async function body(req, most = 4096)
{
    if(!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Fail(415, 'Formato no válido.')
    // solo desde la propia página
    const from = req.headers.origin; if(from) { let host = null; try { host = new URL(from).host } catch { /* origen raro */ } if(host !== (req.headers['x-forwarded-host'] ?? req.headers.host)) throw new Fail(403, 'Petición rechazada.') }
    const parts = []; let size = 0
    for await (const c of req) { if((size += c.length) > most) throw new Fail(413, 'Demasiados datos.'); parts.push(c) }
    let data; try { data = JSON.parse(Buffer.concat(parts).toString() || '{}') } catch { throw new Fail(400, 'Formato no válido.') }
    if(!data || typeof data !== 'object' || Array.isArray(data)) throw new Fail(400, 'Formato no válido.')
    return data
}
function credentials({ nombre, clave })
{
    if(typeof nombre !== 'string' || typeof clave !== 'string') throw new Fail(400, 'Escribe un nombre y una contraseña.')
    nombre = nombre.normalize('NFKC').trim()
    if(!/^[\p{L}\p{N}_.-]{3,20}$/u.test(nombre)) throw new Fail(400, 'El nombre lleva de 3 a 20 letras o números, sin espacios.')
    if(clave.length < 8 || clave.length > 128) throw new Fail(400, 'La contraseña necesita al menos 8 caracteres.')
    return { nombre, llave: nombre.toLowerCase(), clave: clave.normalize('NFKC') }
}
// (los límites, con holgura: si el mapa crece y no caben, no se guarda nada)
// el sitio: posición, hacia dónde mira y, si va en el tren, en qué coche y por dónde va el tren
function place(d)
{
    const num = (v, lo, hi) => { if(typeof v !== 'number' || !(v >= lo && v <= hi)) throw new Fail(400, 'Posición no válida.'); return Math.round(v * 1000) / 1000 }
    const s = { x: num(d.x, -8000, 8000), y: num(d.y, -50, 900), z: num(d.z, -8000, 8000), giro: num(d.giro, -1e4, 1e4), camara: num(d.camara, -1e4, 1e4) }
    if(d.tren) s.tren = { s: num(d.tren.s, 0, 1e5), coche: Math.round(num(d.tren.coche, 2, 4)), x: num(d.tren.x, -12, 12), z: num(d.tren.z, -4, 4), giro: num(d.tren.giro, -1e4, 1e4) }; if(s.tren && d.tren.linea !== undefined) { if(!/^[a-z0-9_]{1,16}$/i.test(String(d.tren.linea))) throw new Fail(400, 'Posición no válida.'); s.tren.linea = d.tren.linea }
    if(d.ropa) s.ropa = clothes(d.ropa)
    if(d.vida) s.vida = living(d.vida)
    return JSON.stringify(s)
}
// lo que recuerda cada vecino: { v: { id: [amistad, chispa, veces, día, juntos, capítulos de su historia] }, yo, obra, t }
function people(d)
{
    const int = (v, hi) => { if(!Number.isInteger(v) || v < 0 || v > hi) throw new Fail(400, 'Datos no válidos.'); return v }, out = { v: {}, obra: 0, t: Date.now() }
    if(!d.v || typeof d.v !== 'object' || Array.isArray(d.v)) throw new Fail(400, 'Datos no válidos.'); const list = Object.entries(d.v); if(list.length > 200) throw new Fail(400, 'Datos no válidos.')
    for(const [id, r] of list) { if(!/^[\p{Ll}\d_]{1,24}$/u.test(id) || !Array.isArray(r) || r.length < 5 || r.length > 6) throw new Fail(400, 'Datos no válidos.'); out.v[id] = [int(r[0], 100), int(r[1], 100), int(r[2], 1e6), int(r[3], 1e6), int(r[4], 1), ...(r.length > 5 ? [int(r[5], 20)] : [])] }
    if(typeof d.obra !== 'number' || !(d.obra >= 0 && d.obra <= 50)) throw new Fail(400, 'Datos no válidos.'); out.obra = d.obra
    // lo que has contado de ti (pregunta: respuesta)
    if(d.yo) { if(typeof d.yo !== 'object') throw new Fail(400, 'Datos no válidos.'); out.yo = {}; for(const [k, v] of Object.entries(d.yo).slice(0, 30)) { if(!/^[a-z]{1,16}$/.test(k)) throw new Fail(400, 'Datos no válidos.'); out.yo[k] = int(v, 9) } }
    return JSON.stringify(out)
}
// cómo le va: dinero, barras, mochila, peones y campamentos
function living(d)
{
    const bad = () => new Fail(400, 'Datos no válidos.'), num = (v, hi) => { if(typeof v !== 'number' || !(v >= 0 && v <= hi)) throw bad(); return v }, word = (v) => { if(typeof v !== 'string' || !/^[a-z0-9_]{1,24}$/.test(v)) throw bad(); return v }
    if(!d || typeof d !== 'object' || (d.peones && !Array.isArray(d.peones))) throw bad()
    const out = { d: num(d.d, 1e7), s: num(d.s, 100), h: num(d.h, 100), e: num(d.e, 100), f: num(d.f, 100), c: num(d.c, 100), bolsa: {}, peones: (d.peones ?? []).slice(0, 999).map(word), campos: {} }
    const many = (o, most, hi) => Object.fromEntries(Object.entries(o).slice(0, most).map(([k, v]) => [word(k), num(v, hi)]))
    if(d.tajos) out.tajos = many(d.tajos, 60, 999)
    for(const [k, v] of Object.entries(d.bolsa ?? {}).slice(0, 30)) out.bolsa[word(k)] = num(v, 9999)
    for(const [k, v] of Object.entries(d.campos ?? {}).slice(0, 60)) out.campos[word(k)] = num(v, 1)
    // casas, campos propios y arcón
    if(d.parcelas) { out.parcelas = {}; for(const [k, v] of Object.entries(d.parcelas).slice(0, 40)) { if(!Array.isArray(v) || v.length !== 5) throw bad(); out.parcelas[word(k)] = [v[0] === -1 ? -1 : num(v[0], 9), num(v[1], 20), num(v[2], 1), num(v[3], 999), num(v[4], 1)] } }
    if(d.fincas) { out.fincas = {}; for(const [k, v] of Object.entries(d.fincas).slice(0, 60)) out.fincas[word(k)] = num(v, 9999) }
    if(d.arcon) { out.arcon = {}; for(const [k, v] of Object.entries(d.arcon).slice(0, 40)) out.arcon[word(k)] = num(v, 9999) }
    // el Gran Ferrocarril: obra de cada tramo, almacén y si los peones mandan allí lo que sacan
    if(d.tramos) { out.tramos = {}; for(const [k, v] of Object.entries(d.tramos).slice(0, 10)) { if(!/^\d$/.test(k) || !Array.isArray(v) || v.length !== 4) throw bad(); out.tramos[k] = [num(v[0], 1), num(v[1], 999), num(v[2], 3), num(v[3], 1)] } }
    if(d.acopio) out.acopio = many(d.acopio, 20, 999999)
    // caminos: el firme de cada trozo («12x3,40x0»), las obras en marcha, los talleres y sus oficiales
    if(d.caminos) { out.caminos = {}; for(const [k, v] of Object.entries(d.caminos).slice(0, 200)) { if(typeof v !== 'string' || v.length > 1500 || !/^\d{1,4}x[0-3](,\d{1,4}x[0-3])*$/.test(v)) throw bad(); out.caminos[word(k)] = v } }
    if(d.obras) { if(!Array.isArray(d.obras)) throw bad(); out.obras = d.obras.slice(0, 60).map(o => { if(!Array.isArray(o) || (o.length !== 6 && o.length !== 7)) throw bad(); return o.map(v => num(v, 999)) }) }
    if(d.talleres) { out.talleres = {}; for(const [k, v] of Object.entries(d.talleres).slice(0, 8)) { if(!Array.isArray(v) || v.length !== 2) throw bad(); out.talleres[word(k)] = [num(v[0], 1), num(v[1], 999)] } }
    if(d.oficiales) out.oficiales = many(d.oficiales, 16, 999)
    if(d.envio !== undefined) out.envio = num(d.envio, 1)
    if(d.porte !== undefined) out.porte = num(d.porte, 1)
    // campos propios, la despensa y si se da de comer a los obreros
    if(d.rancho !== undefined) out.rancho = num(d.rancho, 1)
    if(d.animo !== undefined) out.animo = num(d.animo, 1)
    if(d.crece) { out.crece = {}; for(const [k, v] of Object.entries(d.crece).slice(0, 12)) { if(!/^\d{1,2}$/.test(k)) throw bad(); out.crece[k] = num(v, 9) } }
    // encargos y secretos: contadores y el encargo en marcha [tipo, de quién, para quién, x, z, paso, premio, hora]
    if(d.aventura) { const a = d.aventura, o = out.aventura = {}; if(typeof a !== 'object') throw bad(); for(const k of ['hechos', 'cadena', 'fama', 'tesoros', 'leyendas']) o[k] = num(a[k] ?? 0, 1e6); if(a.activo) { if(!Array.isArray(a.activo) || a.activo.length !== 8 || !a.activo.slice(0, 3).every(t => typeof t === 'string' && /^[\p{Ll}\d_]{0,24}$/u.test(t)) || !a.activo.slice(3).every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5)) throw bad(); o.activo = a.activo } }
    // su caballo: nueve números (nombre, capa, talla, confianza, limpieza, hambre y dónde está)
    if(d.caballo) { if(!Array.isArray(d.caballo) || d.caballo.length !== 9 || !d.caballo.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e4)) throw bad(); out.caballo = d.caballo }
    if(d.despensa) out.despensa = many(d.despensa, 8, 99999)
    if(d.huertas) { if(!Array.isArray(d.huertas)) throw bad(); out.huertas = d.huertas.slice(0, 24).map(h => { if(!Array.isArray(h) || h.length !== 11 || !h.every(v => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e4)) throw bad(); return h }) }
    return out
}
// lo excavado en cada mina (tres bytes por golpe, en base64) y los faroles que ha dejado
function works(d)
{
    const bad = () => new Fail(400, 'Datos no válidos.'), out = { minas: {}, faroles: {} }, each = (o, f) => { if(o && (typeof o !== 'object' || Array.isArray(o))) throw bad(); for(const [k, v] of Object.entries(o ?? {}).slice(0, 8)) { if(!/^[a-z]{1,16}$/.test(k)) throw bad(); f(k, v) } }
    each(d.minas, (k, v) => { if(typeof v !== 'string' || v.length > 20400 || !/^[A-Za-z0-9+/]*={0,2}$/.test(v)) throw bad(); out.minas[k] = v })
    each(d.faroles, (k, v) => { if(!Array.isArray(v) || v.length > 24) throw bad(); out.faroles[k] = v.map(q => { if(!Array.isArray(q) || q.length !== 2 || !q.every(n => typeof n === 'number' && Math.abs(n) < 60)) throw bad(); return q.map(n => Math.round(n * 100) / 100) }) })
    return JSON.stringify(out)
}
const profile = (row) => ({ nombre: row.nombre, minas: row.minas ? JSON.parse(row.minas) : null, sitio: row.sitio ? JSON.parse(row.sitio) : null, gente: row.gente ? JSON.parse(row.gente) : null })
// la ropa: qué lleva en cada parte [prenda, tela] y qué ha encontrado
function clothes(d)
{
    const word = (v) => { if(typeof v !== 'string' || !/^[a-z_]{2,24}$/.test(v)) throw new Fail(400, 'Ropa no válida.'); return v }, out = { puesto: {}, tengo: [] }
    if(!d || typeof d !== 'object' || (d.tengo && !Array.isArray(d.tengo))) throw new Fail(400, 'Ropa no válida.')
    for(const [k, v] of Object.entries(d.puesto ?? {}).slice(0, 20)) out.puesto[word(k)] = v === null ? null : Array.isArray(v) && Number.isInteger(v[1]) && v[1] >= 0 && v[1] < 20 ? [word(v[0]), v[1]] : null
    out.tengo = [...new Set((d.tengo ?? []).slice(0, 60).map(word))]
    return out
}

const API = {
    'GET /api/salud': () => ({ bien: true }),
    'GET /api/yo': (req, res) => { const me = session(req, res); return me ? profile(me) : { nombre: null } },
    'POST /api/cuenta': async (req, res, ip) =>
    {
        const { nombre, llave, clave } = credentials(await body(req))
        spend('nuevas ' + ip, 10, 3600e3)
        if(Q.find.get(llave)) throw new Fail(409, 'Ese nombre ya está cogido. Prueba con otro.')
        const salt = randomBytes(16), key = await digest(clave, salt)
        let id; try { id = Q.add.run(nombre, llave, salt, key, Date.now()).lastInsertRowid } catch(e) { if(/UNIQUE/.test(e.message)) throw new Fail(409, 'Ese nombre ya está cogido. Prueba con otro.'); throw e }
        open(res, id); return { nombre, sitio: null, gente: null }
    },
    'POST /api/entrar': async (req, res, ip) =>
    {
        const { llave, clave } = credentials(await body(req))
        spend('entrar ' + ip, 30, 900e3); spend('entrar ' + ip + ' ' + llave, 10, 900e3)
        const row = Q.find.get(llave), key = await digest(clave, row ? row.sal : DUMMY)
        if(!row || !timingSafeEqual(key, row.clave)) throw new Fail(401, 'El nombre o la contraseña no coinciden.')
        tallies.delete('entrar ' + ip + ' ' + llave)
        open(res, row.id); return profile(row)
    },
    'POST /api/salir': async (req, res) => { await body(req); const t = tokenOf(req); if(t) Q.close.run(mark(t)); res.setHeader('Set-Cookie', cookie('', 0)); return { nombre: null } },
    'POST /api/sitio': async (req, res) =>
    {
        const data = await body(req, 32768), me = session(req, res); if(!me) throw new Fail(401, 'Vuelve a entrar en tu cuenta.')
        spend('sitio ' + me.id, 120, 60e3); Q.place.run(place(data), me.id); return { bien: true }
    },
    'POST /api/gente': async (req, res) =>
    {
        const data = await body(req, 16384), me = session(req, res); if(!me) throw new Fail(401, 'Vuelve a entrar en tu cuenta.')
        spend('gente ' + me.id, 60, 60e3); Q.people.run(people(data), me.id); return { bien: true }
    },
    'POST /api/minas': async (req, res) =>
    {
        const data = await body(req, 131072), me = session(req, res); if(!me) throw new Fail(401, 'Vuelve a entrar en tu cuenta.')
        spend('minas ' + me.id, 30, 60e3); Q.mines.run(works(data), me.id); return { bien: true }
    },
    'POST /api/borrar': async (req, res, ip) =>
    {
        const { clave } = await body(req), me = session(req, res); if(!me) throw new Fail(401, 'Vuelve a entrar en tu cuenta.')
        spend('borrar ' + ip, 10, 900e3)
        if(typeof clave !== 'string' || clave.length > 128 || !timingSafeEqual(await digest(clave.normalize('NFKC'), me.sal), me.clave)) throw new Fail(401, 'La contraseña no coincide.')
        Q.drop.run(me.id); res.setHeader('Set-Cookie', cookie('', 0)); return { nombre: null }
    },
}

// ── ficheros
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' }
const zipped = new Map() // los textos se comprimen una vez; los modelos (.glz) y las imágenes ya van comprimidos
function file(req, res, path)
{
    if(path.endsWith('/')) path += 'index.html'
    const full = normalize(join(DIST, path)), type = TYPES[extname(full)] ?? 'application/octet-stream'
    let info; try { info = full.startsWith(DIST + sep) && statSync(full) } catch { /* no está */ }
    if(!info || !info.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado') }
    const tag = `"${info.size.toString(36)}-${Math.round(info.mtimeMs).toString(36)}"`
    res.setHeader('ETag', tag); res.setHeader('Content-Type', type)
    res.setHeader('Cache-Control', path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
    if(req.headers['if-none-match']?.includes(tag)) { res.writeHead(304); return res.end() }
    if(/^text|json/.test(type))
    {
        res.setHeader('Vary', 'Accept-Encoding')
        if(/\bgzip\b/.test(req.headers['accept-encoding'] ?? ''))
        {
            let z = zipped.get(full + tag); if(!z) zipped.set(full + tag, z = gzipSync(readFileSync(full), { level: 9 }))
            res.writeHead(200, { 'Content-Encoding': 'gzip', 'Content-Length': z.length }); return res.end(req.method === 'HEAD' ? undefined : z)
        }
    }
    res.writeHead(200, { 'Content-Length': info.size })
    if(req.method === 'HEAD') return res.end()
    createReadStream(full).on('error', () => res.destroy()).pipe(res)
}

const server = createServer(async (req, res) =>
{
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin')
    try
    {
        let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { throw new Fail(400, 'Dirección no válida.') }
        if(path.startsWith('/api/'))
        {
            res.setHeader('Cache-Control', 'no-store')
            const run = API[`${req.method} ${path}`]; if(!run) throw new Fail(404, 'No encontrado.')
            const ip = String(req.headers['x-real-ip'] ?? req.socket.remoteAddress), out = JSON.stringify(await run(req, res, ip))
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(out)
        }
        if(req.method !== 'GET' && req.method !== 'HEAD') throw new Fail(405, 'No permitido.')
        if(path.includes('\0')) throw new Fail(400, 'Dirección no válida.')
        file(req, res, path)
    }
    catch(e)
    {
        if(!(e instanceof Fail)) console.error(req.method, req.url.split('?')[0], e)
        if(res.headersSent) return res.destroy()
        res.writeHead(e.status ?? 500, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: e instanceof Fail ? e.message : 'Algo ha fallado. Prueba otra vez.' }))
    }
})
if(!existsSync(DIST)) console.warn('Falta dist/: ejecuta antes «npm run build»')
server.listen(PORT, () => console.log(`El bosque de las luciérnagas en el puerto ${PORT} · datos en ${DATA}`))
for(const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { server.close(() => { db.close(); process.exit(0) }); server.closeIdleConnections(); setTimeout(() => process.exit(0), 4000).unref() })
