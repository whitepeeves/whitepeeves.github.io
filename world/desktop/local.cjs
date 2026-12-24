// Servidor local del programa de escritorio: sirve el juego desde web/ y pasa /api a la web,
// para que las cuentas y el sitio guardado sean los mismos que en el navegador.
const http = require('node:http'), https = require('node:https'), fs = require('node:fs'), path = require('node:path')
const PORT = 47821, HOST = '127.0.0.1:' + PORT, REMOTE = 'whitepeevesgithubio-production.up.railway.app'
const WEB = path.join(__dirname, 'web')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' }
const FULL = "<script>addEventListener('keydown',e=>{if(e.code==='F11'){e.preventDefault();document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}},true)</script>"

function api(req, res)
{
    // solo la propia ventana del juego puede usar las cuentas
    if(req.headers.origin && req.headers.origin !== 'http://' + HOST) { res.writeHead(403); return res.end() }
    const headers = { host: REMOTE }
    for(const h of ['content-type', 'content-length', 'cookie', 'accept']) if(req.headers[h]) headers[h] = req.headers[h]
    const out = https.request({ host: REMOTE, path: req.url, method: req.method, headers, timeout: 15000 }, (r) =>
    {
        const back = { ...r.headers }
        if(back['set-cookie']) back['set-cookie'] = back['set-cookie'].map(c => c.replace(/;\s*Secure/i, ''))
        res.writeHead(r.statusCode, back); r.pipe(res)
    })
    out.on('timeout', () => out.destroy(new Error('timeout')))
    out.on('error', () => { if(!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' }); res.end() })
    req.pipe(out)
}

http.createServer((req, res) =>
{
    if(req.headers.host !== HOST) { res.writeHead(403); return res.end() }
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { res.writeHead(400); return res.end() }
    if(p.startsWith('/api/')) return api(req, res)
    if(p === '/listo') { res.writeHead(204); return res.end() }
    if(p.endsWith('/')) p += 'index.html'
    const file = path.normalize(path.join(WEB, p))
    if(!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('No encontrado') }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream')
    res.setHeader('Cache-Control', 'no-cache')
    if(p === '/index.html') return res.end(fs.readFileSync(file, 'utf8').replace('</body>', FULL + '</body>'))
    res.setHeader('Content-Length', fs.statSync(file).size)
    fs.createReadStream(file).pipe(res)
}).listen(PORT, '127.0.0.1')
