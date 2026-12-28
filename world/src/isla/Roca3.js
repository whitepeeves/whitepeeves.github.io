// La roca de un túnel como volumen: un byte cada 20 cm con los centímetros que hay hasta la pared (negativo, hueco). Ejes propios: b, de lado a
// lado; y, hacia arriba; a, a lo largo, con 0 en la boca del oeste y L en la del este. Aquí solo hay cuentas.
export const C = 0.2, SIZE = 24, TROZO = C * SIZE, NB = 49, NY = 49, B0 = -4.8, Y0 = -0.2, A0 = -2.4
export const MEDIO = 3.02, ARRANQUE = 3.3, RONDA = 0.9, TECHO = 8.3 // medio ancho y arranque de la bóveda en bruto; lo que avanza cada vuelta de golpes; hasta dónde llega la roca de la boca
const clamp = (v, a, b) => v < a ? a : v > b ? b : v
// los golpes de una vuelta: del techo al suelo, que es como se ataca un frente
export const GOLPES = [[5.45, [0, -1.05, 1.05]], [4.55, [-1.9, -0.95, 0, 0.95, 1.9]], [3.5, [-2.3, -1.15, 0, 1.15, 2.3]], [2.45, [-2.3, -1.15, 0, 1.15, 2.3]], [1.4, [-2.3, -1.15, 0, 1.15, 2.3]], [0.45, [-2.3, -1.15, 0, 1.15, 2.3]]].flatMap(([y, l]) => l.map(b => [b, y])), N = GOLPES.length, TODO = 2 ** N - 1

export class Roca3
{
    constructor(L, seed) { this.L = L; this.seed = seed; this.NA = Math.round((L + 4.8) / C) + 1; this.field = new Int8Array(NB * NY * this.NA); this.fin = [0, 0]; this.hechos = [0, 0]; this.rehaz(0, this.NA - 1) }
    ruido(b, y, a) { const s = this.seed; return Math.sin(b * 1.9 + a * 0.83 + s) * 0.09 + Math.sin(y * 2.3 - a * 1.37 + s * 2) * 0.08 + Math.sin(a * 2.9 + b * 3.1 + y * 1.7) * 0.05 }
    // lo que falta para salir al aire por la cara de la boca, a `d` metros de ella hacia dentro
    cara(b, y, d) { const e = clamp((Math.abs(b) - 3.3) / 1.5, 0, 1); return d - 0.35 - y * 0.13 - e * e * 2.6 - this.ruido(b * 1.3, y, d + 3) * 1.6 }
    hueco(b, y) { return y < ARRANQUE ? Math.abs(b) - MEDIO : Math.hypot(b, y - ARRANQUE) - MEDIO }
    // el centro de un golpe de la vuelta en curso
    golpe(e, n) { const [b, y] = GOLPES[n], f = this.fin[e], k = Math.sin((n * 7.3 + f * 3.1 + this.seed + e) * 12.9) * 0.5; return { b: b + k * 0.22, y: Math.max(0.35, y + k * 0.18), d: f + 0.3 + k * 0.16 } }
    muerde(v, b, y, d, g) { const x = b - g.b, z = y - g.y, w = d - g.d, q = Math.max(Math.abs(x * 0.81 + w * 0.58), Math.abs(x * 0.58 - w * 0.81), Math.abs(z), Math.hypot(x, z, w) * 0.86) - 0.8 + 0.06 * Math.sin(b * 9.1 + g.b * 5) * Math.sin(y * 8.3 + d * 7.7); return Math.min(v, q) }
    // vuelve a llenar el volumen entre dos rebanadas, según hasta dónde se ha llegado por cada lado
    rehaz(k0, k1)
    {
        const { L, field: F, NA, fin, hechos } = this, vivos = [0, 1].map(e => GOLPES.map((_, n) => hechos[e] >> n & 1 ? this.golpe(e, n) : null).filter(Boolean)), abierto = this.abierto
        for(let i = 0; i < NB; i++) for(let j = 0; j < NY; j++)
        {
            const b = B0 + i * C, y = Y0 + j * C, h = this.hueco(b, y), row = (i * NY + j) * NA
            for(let k = Math.max(0, k0); k <= Math.min(NA - 1, k1); k++)
            {
                const a = A0 + k * C; let v = Math.min(this.cara(b, y, a), this.cara(-b, y, L - a), TECHO - y); const r = h + this.ruido(b, y, a)
                if(abierto) v = Math.min(v, r); else for(let e = 0; e < 2; e++) { const d = e ? L - a : a; if(fin[e] > 0 && d < fin[e] + 1.3) v = Math.min(v, Math.max(r, d - fin[e] + this.ruido(y, b, fin[e]) * 1.2)); if(d > fin[e] - 1.6 && d < fin[e] + 2) for(const g of vivos[e]) v = this.muerde(v, b, y, d, g) }
                F[row + k] = Math.round(clamp(v, -1.27, 1.27) * 100)
            }
        }
    }
    get abierto() { return this.fin[0] + this.fin[1] >= this.L - 0.05 }
    // de qué rebanada a qué rebanada cambia algo alrededor del frente e
    banda(e, de = 1.8, a = 2.4) { const f = this.fin[e], x = e ? this.L - f - a : f - de, z = e ? this.L - f + de : f + a; return [Math.floor((x - A0) / C), Math.ceil((z - A0) / C)] }
    // metros hasta la pared
    at(b, y, a)
    {
        const u = (b - B0) / C, v = (y - Y0) / C, w = (a - A0) / C, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), NA = this.NA; if(k < 0 || k >= NA - 1) return -1.27; if(i < 0 || j < 0 || i >= NB - 1 || j >= NY - 1) return 1.27
        const p = u - i, q = v - j, r = w - k, F = this.field, o = (i * NY + j) * NA + k, Q = NY * NA, mix = (s) => { const m = F[s] * (1 - r) + F[s + 1] * r, n = F[s + NA] * (1 - r) + F[s + NA + 1] * r; return m * (1 - q) + n * q }
        return (mix(o) * (1 - p) + mix(o + Q) * p) / 100
    }
    suelo(b, a) { return (a < 0 || a > this.L ? -0.035 : 0) + 0.012 * Math.sin(b * 5.1 + a * 2.3) * Math.sin(a * 4.3 - b * 1.7) }
    open(b, y, a) { return Math.max(this.at(b, y, a), this.suelo(b, a) - y) }
    // la malla de un trozo de 24 × 24 × 24: listas de números
    talla(p0, q0, r0)
    {
        const M = SIZE + 1, F = this.field, NA = this.NA, i0 = p0 * SIZE - 1, j0 = q0 * SIZE - 1, k0 = r0 * SIZE - 1, ids = (this.ids ??= new Int32Array(M * M * M)).fill(-1), pos = [], index = []
        const g = (i, j, k) => { if(k < 0 || k >= NA) return -127; if(i < 0 || j < 0 || i >= NB || j >= NY) return 127; const y = Y0 + j * C; return Math.max(F[(i * NY + j) * NA + k], y < 0.3 ? (this.suelo(B0 + i * C, A0 + k * C) - y) * 100 : -127) }
        const v = new Float32Array(8)
        for(let p = 0; p < M; p++) for(let q = 0; q < M; q++) for(let r = 0; r < M; r++)
        {
            const i = i0 + p, j = j0 + q, k = k0 + r; if(k < 0 || k >= NA - 1) continue
            let n = 0; for(let e = 0; e < 8; e++) { v[e] = g(i + (e & 1), j + (e >> 1 & 1), k + (e >> 2)); if(v[e] < 0) n++ } if(!n || n === 8) continue
            let x = 0, y = 0, z = 0, m = 0
            for(let e = 0; e < 8; e++) for(const d of [1, 2, 4]) { if(e & d) continue; const s = v[e], t = v[e | d]; if((s < 0) === (t < 0)) continue; const f = s / (s - t); x += (e & 1) + (d === 1 ? f : 0); y += (e >> 1 & 1) + (d === 2 ? f : 0); z += (e >> 2) + (d === 4 ? f : 0); m++ }
            ids[(p * M + q) * M + r] = pos.length / 3; pos.push(B0 + (i + x / m) * C, Y0 + (j + y / m) * C, A0 + (k + z / m) * C)
        }
        const id = (p, q, r) => ids[(p * M + q) * M + r]
        for(let p = 1; p < M; p++) for(let q = 1; q < M; q++) for(let r = 1; r < M; r++)
        {
            const i = i0 + p, j = j0 + q, k = k0 + r, s = g(i, j, k) < 0
            for(let d = 0; d < 3; d++)
            {
                const t = g(i + (d === 0), j + (d === 1), k + (d === 2)) < 0; if(s === t) continue
                const l = d === 0 ? [id(p, q, r), id(p, q - 1, r), id(p, q - 1, r - 1), id(p, q, r - 1)] : d === 1 ? [id(p, q, r), id(p, q, r - 1), id(p - 1, q, r - 1), id(p - 1, q, r)] : [id(p, q, r), id(p - 1, q, r), id(p - 1, q - 1, r), id(p, q - 1, r)]
                if(l.some(n => n < 0)) continue; if(s) index.push(l[0], l[2], l[1], l[0], l[3], l[2]); else index.push(l[0], l[1], l[2], l[0], l[2], l[3])
            }
        }
        if(!index.length) return null
        // el suelo de fuera lo pone el terreno: aquí solo cuenta lo que queda a cubierto
        const count = pos.length / 3, nor = new Float32Array(count * 3), col = new Float32Array(count * 3), e = 0.14
        for(let n = 0; n < count; n++)
        {
            const x = pos[n * 3], y = pos[n * 3 + 1], z = pos[n * 3 + 2]; let gx = this.open(x - e, y, z) - this.open(x + e, y, z), gy = this.open(x, y - e, z) - this.open(x, y + e, z), gz = this.open(x, y, z - e) - this.open(x, y, z + e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l
            nor[n * 3] = gx; nor[n * 3 + 1] = gy; nor[n * 3 + 2] = gz; let ao = 1; for(const d of [0.25, 0.6, 1.1]) ao -= Math.max(0, d + this.open(x + gx * d, y + gy * d, z + gz * d)) / d * 0.27
            col[n * 3 + 1] = clamp(ao, 0.2, 1); col[n * 3 + 2] = 1
        }
        return { pos: new Float32Array(pos), nor, col, index: new Uint32Array(index) }
    }
}
