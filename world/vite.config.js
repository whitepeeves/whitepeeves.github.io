import { defineConfig } from 'vite'
const proxy = { '/api': 'http://127.0.0.1:8080' } // las cuentas las lleva server.js (npm start)
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 2500 }, server: { proxy }, preview: { proxy } })
