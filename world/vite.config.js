import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
const proxy = { '/api': 'http://127.0.0.1:8080' } // las cuentas las lleva server.js (npm start)
// isla.html usa los mismos paneles que index.html (mochila, mapa, armario, charla…): se copian de allí para no tenerlos dos veces
const paneles = { name: 'paneles', transformIndexHtml: { order: 'pre', handler: (html) =>
{
    if(!html.includes('<!--JUEGO-->')) return html
    const t = readFileSync(new URL('./index.html', import.meta.url), 'utf8'), a = t.indexOf('<div id="bocadillos"'), b = t.indexOf('<script type="module" src="/src/main.js">')
    return html.replace('<!--JUEGO-->', () => t.slice(a, b).replace('<div id="cuenta-menu"></div>', '<div class="row"><span class="label">Viajar a</span><nav id="sitios"></nav></div>').replace(/<div class="row"><span class="label">Tiempo<\/span>(.*?)<\/div><\/div>/, '<div hidden><div id="weather"></div></div>'))
} } }
export default defineConfig({ base: './', plugins: [paneles], build: { rollupOptions: { input: ['index.html', 'isla.html'] }, target: 'es2022', chunkSizeWarningLimit: 2500 }, server: { proxy }, preview: { proxy } })
