// node tools/gente.mjs <carpeta de gente_mallas.py> public/gente — empaqueta cada persona: malla, versión lejana y las dos texturas
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { MeshoptSimplifier } from 'meshoptimizer/simplifier'
const [,, from, to] = process.argv; await MeshoptSimplifier.ready; let total = 0
for(const f of fs.readdirSync(from).filter(f => f.endsWith('.json')))
{
    const name = f.slice(0, -5), d = JSON.parse(fs.readFileSync(path.join(from, f))), n = d.pos.length / 3, all = new Uint32Array(d.idx), pos = new Float32Array(d.pos), extra = new Float32Array(n * 5); for(let i = 0; i < n; i++) { extra.set(d.nor.slice(i * 3, i * 3 + 3), i * 5); extra.set(d.uv.slice(i * 2, i * 2 + 2), i * 5 + 3) }
    const simple = (ids, target, err) => { if(ids.length <= target) return ids; const [r] = MeshoptSimplifier.simplifyWithAttributes(ids, pos, 3, extra, 5, [0.4, 0.4, 0.4, 0.8, 0.8], null, Math.floor(target / 3) * 3, err, []); return r }
    const pick = (k) => Uint32Array.from(all.filter((_, i) => d.mat[Math.floor(i / 3)] === k)), far = [simple(pick('body'), 1100 * 3, 0.06), simple(pick('head'), 420 * 3, 0.06), simple(pick('opacity'), 260 * 3, 0.2)], low = new Uint32Array(far.reduce((s, a) => s + a.length, 0)); let o = 0; for(const a of far) { low.set(a, o); o += a.length }
    const blocks = [], head = { n, idx: all.length, low: low.length, R: d.R, P: d.P, F: d.F, alto: d.alto, b: {} }; let at = 0; const put = (k, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = Buffer.alloc((4 - b.length % 4) % 4); head.b[k] = [at, b.length]; blocks.push(b, pad); at += b.length + pad.length }
    put('pos', Int16Array.from(pos, v => Math.round(v * 14000))); put('nor', Int8Array.from(d.nor, v => Math.round(v * 127))); put('uv', Uint16Array.from(d.uv, v => Math.round(Math.min(1, Math.max(0, v)) * 65535))); put('bi', Uint8Array.from(d.bi)); put('bw', Uint8Array.from(d.bw)); put('i', Uint16Array.from(all)); put('l', Uint16Array.from(low))
    put('c', new Uint8Array(fs.readFileSync(path.join(from, name + '.webp')))); put('m', new Uint8Array(fs.readFileSync(path.join(from, name + '_n.webp'))))
    let h = Buffer.from(JSON.stringify(head)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const len = Buffer.alloc(4); len.writeUInt32LE(h.length); const z = gzipSync(Buffer.concat([len, h, ...blocks]), { level: 9 }); fs.writeFileSync(path.join(to, name + '.glz'), z); total += z.length; console.log(name, n, all.length / 3, '→', low.length / 3, Math.round(z.length / 1000) + ' KB')
}
console.log('total', (total / 1e6).toFixed(1), 'MB')
