// Cuerpo de una persona: animaciones de captura (public/gente/anim.glz) sobre 22 huesos, con fundidos, la mirada que sigue
// a quien habla y lo que lleve en las manos. El resultado son matrices que dibuja Multitud.
const BASE = import.meta.env.BASE_URL
export async function unpack(url)
{
    const r = await fetch(BASE + url); if(!r.ok) throw new Error(`No se pudo descargar ${url} (${r.status})`)
    let data = await r.arrayBuffer(); if(new Uint8Array(data, 0, 2)[0] === 0x1f) data = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    const n = new DataView(data).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, n))), data, at: 4 + n }
}

// las capturas mueven 22 huesos; los otros 4 son los dedos (nudillos y falanges de cada mano), que se cierran al coger algo
// y cuatro más para la falda: a cada lado, la tela del muslo y la que cuelga de la rodilla
const BODY = 22, STRIDE = BODY * 4 + 3
export const BONES = 30, TELA = 26
const HEAD = 5, NECK = 4, CHEST = 3, HAND_L = 9, HAND_R = 17, FOOT_L = 12, FOOT_R = 20
let pack = null
export const loadClips = async () =>
{
    if(pack) return pack
    const { head, data, at } = await unpack('gente/anim.glz'), base = new Int16Array(data, at), clips = {}; let all = base
    for(const c of head.clips) clips[c.n] = { name: c.n, frames: c.f, loop: !!c.l, speed: c.v, at: c.o, time: c.l ? c.f / head.fps : (c.f - 1) / head.fps }
    rodillas(clips, all); all = apisonar(clips, all, head.fps)
    return pack = { clips, all, fps: head.fps, parents: head.padres }
}

// Apisonar no está capturado: es el tramo de «cortar» en que las dos manos suben juntas, despacio hacia arriba y de golpe hacia abajo
function apisonar(clips, all, fps)
{
    const extra = []; let at = all.length
    for(const n of ['cortar', 'm_cortar', 'f_cortar'])
    {
        const c = clips[n]; if(!c) continue; const a = c.frames * 5 / 24, b = c.frames * 10.6 / 24, up = Math.round(fps * 0.85), hold = Math.round(fps * 0.08), down = Math.round(fps * 0.2), rest = Math.round(fps * 0.17), n2 = up + hold + down + rest, out = new Int16Array(n2 * STRIDE)
        for(let i = 0; i < n2; i++) { const t = i < up ? 0.5 - Math.cos(i / up * Math.PI) / 2 : i < up + hold ? 1 : i < up + hold + down ? 1 - ((i - up - hold) / down) ** 2 : 0, f = a + (b - a) * t, k = Math.floor(f), w = f - k, p = c.at + k * STRIDE, q = c.at + Math.min(c.frames - 1, k + 1) * STRIDE; for(let j = 0; j < STRIDE; j += j < BODY * 4 ? 4 : 1) { if(j >= BODY * 4) { out[i * STRIDE + j] = all[p + j] * (1 - w) + all[q + j] * w; continue } const s = all[p + j] * all[q + j] + all[p + j + 1] * all[q + j + 1] + all[p + j + 2] * all[q + j + 2] + all[p + j + 3] * all[q + j + 3] < 0 ? -w : w; for(let e = 0; e < 4; e++) out[i * STRIDE + j + e] = Math.round(all[p + j + e] * (1 - w) + all[q + j + e] * s) } }
        const name = n.replace('cortar', 'apisonar'); clips[name] = { ...c, name, frames: n2, loop: true, at, time: n2 / fps }; at += out.length; extra.push(out)
    }
    const whole = new Int16Array(at); whole.set(all); let o = all.length; for(const e of extra) { whole.set(e, o); o += e.length } return whole
}

// Algunas capturas (cortar leña, lavar…) traen las rodillas dobladas al revés. Donde pasa, muslo y pantorrilla se cambian el sitio:
// la rodilla queda por delante, y la cadera y el pie no se mueven de donde estaban.
function rodillas(clips, all)
{
    const k = 1 / 32767, mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
    for(const c of Object.values(clips)) for(let f = 0; f < c.frames; f++) for(const thigh of [10, 18])
    {
        const at = c.at + f * STRIDE + thigh * 4, get = (i) => { const q = [0, 1, 2, 3].map(n => all[at + i * 4 + n] * k), l = Math.hypot(...q) || 1; return q.map(n => n / l) }, put = (i, q) => q.forEach((n, j) => { all[at + i * 4 + j] = Math.round(clamp(n, -1, 1) * 32767) })
        const calf = get(1); if(calf[2] * Math.sign(calf[3] || 1) <= 0) continue   // el eje de la rodilla es -Z: en positivo, va del revés
        put(0, mul(get(0), calf)); put(2, mul(calf, get(2))); put(1, [-calf[0], -calf[1], -calf[2], calf[3]])
    }
}

const clamp = (x, a, b) => x < a ? a : x > b ? b : x
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))

function sample(clip, time, out)
{
    const { all, fps } = pack; let f = time * fps, i = Math.floor(f); const t = f - i
    let j = i + 1; if(clip.loop) { i = ((i % clip.frames) + clip.frames) % clip.frames; j = (i + 1) % clip.frames } else { i = clamp(i, 0, clip.frames - 1); j = Math.min(clip.frames - 1, i + 1) }
    let a = clip.at + i * STRIDE, b = clip.at + j * STRIDE; const k = 1 / 32767
    for(let q = 0; q < BODY * 4; q += 4)
    {
        const x = all[a + q], y = all[a + q + 1], z = all[a + q + 2], w = all[a + q + 3], X = all[b + q], Y = all[b + q + 1], Z = all[b + q + 2], W = all[b + q + 3], s = x * X + y * Y + z * Z + w * W < 0 ? -t : t, r = 1 - t
        out[q] = (x * r + X * s) * k; out[q + 1] = (y * r + Y * s) * k; out[q + 2] = (z * r + Z * s) * k; out[q + 3] = (w * r + W * s) * k
    }
    for(let q = BODY * 4; q < STRIDE; q++) out[q] = (all[a + q] * (1 - t) + all[b + q] * t) * k * 4
}
function mix(out, other, w, from = 0, to = BODY)   // out hacia other
{
    for(let b = from; b < to; b++)
    {
        const q = b * 4, s = out[q] * other[q] + out[q + 1] * other[q + 1] + out[q + 2] * other[q + 2] + out[q + 3] * other[q + 3] < 0 ? -w : w, r = 1 - w
        out[q] = out[q] * r + other[q] * s; out[q + 1] = out[q + 1] * r + other[q + 1] * s; out[q + 2] = out[q + 2] * r + other[q + 2] * s; out[q + 3] = out[q + 3] * r + other[q + 3] * s
    }
}
const UPPER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17]   // tronco, cabeza y brazos
const tmp = new Float32Array(STRIDE), over = new Float32Array(STRIDE), G = new Float32Array(BODY * 4), C = new Float32Array(BODY * 3)
const LEGS = [[10, 11, 12], [18, 19, 20]], fixed = new Uint8Array(BODY), F = new Float32Array(BODY * 4), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
// giro más corto que lleva la dirección u a la v, puesto delante del que ya tenía el hueso
function arc(b, u, v)
{
    let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0], w = 1 + u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; const l = 1 / (Math.hypot(x, y, z, w) || 1); x *= l; y *= l; z *= l; w *= l
    const q = b * 4, X = G[q], Y = G[q + 1], Z = G[q + 2], W = G[q + 3]; F[q] = w * X + x * W + y * Z - z * Y; F[q + 1] = w * Y - x * Z + y * W + z * X; F[q + 2] = w * Z + x * Y - y * X + z * W; F[q + 3] = w * W - x * X - y * Y - z * Z; fixed[b] = 1
}

// hueso `to` = hueso `from` girado un ángulo alrededor de un eje que pasa por p (todo en reposo)
function bendAt(M, from, to, p, a, t)
{
    const c = Math.cos(t), s = Math.sin(t), k = 1 - c, [x, y, z] = a, f = from * 12, m = to * 12
    const r = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k], d = [0, 1, 2].map(i => p[i] - r[i * 3] * p[0] - r[i * 3 + 1] * p[1] - r[i * 3 + 2] * p[2])
    for(let i = 0; i < 3; i++) { const u = M[f + i * 4], v = M[f + i * 4 + 1], w = M[f + i * 4 + 2]; for(let j = 0; j < 3; j++) M[m + i * 4 + j] = u * r[j] + v * r[3 + j] + w * r[6 + j]; M[m + i * 4 + 3] = u * d[0] + v * d[1] + w * d[2] + M[f + i * 4 + 3] }
}

export class Cuerpo
{
    // model: datos del avatar (reposo de cada hueso); sex: 'm' | 'f', para elegir su versión del gesto
    constructor(sex)
    {
        this.sex = sex; this.model = null; this.pose = new Float32Array(STRIDE); this.from = new Float32Array(STRIDE); this.blend = 1; this.fade = 0.3; this.time = 0; this.clip = null; this.rate = 1
        this.top = null; this.topW = 0; this.topTime = 0                    // gesto solo del tronco, mientras anda
        this.look = { yaw: 0, pitch: 0, want: null }; this.M = new Float32Array(BONES * 12); this.hands = [new Float32Array(16), new Float32Array(16)]; this.head = [0, 1.6, 0]; this.done = false; this.fist = [0.3, 0.3]; this.want = [0.3, 0.3]
    }
    get(name) { return pack.clips[`${this.sex}_${name}`] ?? pack.clips[name] }
    has(name) { return !!this.get(name) }

    play(name, { fade = 0.35, rate = 1, at = null, again = false } = {})
    {
        const c = this.get(name); if(!c) return false
        if(this.clip === c && !again) { this.rate = rate; return true }
        this.from.set(this.pose); this.blend = this.clip ? 0 : 1; this.fade = fade; this.clip = c; this.name = name; this.rate = rate; this.time = at ?? (c.loop ? Math.random() * c.time : 0); this.done = false; return true
    }
    gesture(name, fade = 0.25) { const c = this.get(name); if(c) { this.top = c; this.topTime = 0; this.topFade = fade; this.topEnd = false } }
    // peso: cuánto mandan los brazos de la carga; a medias, la llevan a la altura de la cadera
    carry(name, frame, peso = 1) { this.holdPeso = peso; const c = name && this.get(name); this.hold = c ? { c, t: frame / pack.fps } : null }

    // speed: metros por segundo que avanza de verdad, para que los pies no patinen
    update(dt, speed = 0)
    {
        const c = this.clip; if(!c || !this.model) return
        const hip = this.model.P[1]; let rate = this.rate; if(c.speed) rate = clamp(speed / (c.speed * hip * (this.size ?? 1)), 0.3, 1.8)
        this.time += dt * rate; if(c.loop) this.time %= c.time; else if(this.time >= c.time) { this.time = c.time; this.done = true }
        sample(c, this.time, tmp); const p = this.pose; p.set(tmp)
        if(this.blend < 1) { this.blend = Math.min(1, this.blend + dt / this.fade); const w = 1 - this.blend * this.blend * (3 - 2 * this.blend); mix(p, this.from, w); for(let q = BODY * 4; q < STRIDE; q++) p[q] += (this.from[q] - p[q]) * w }
        // lo que lleva en brazos manda sobre el vaivén de los brazos
        this.holdW = (this.holdW ?? 0) + ((this.hold ? this.holdPeso ?? 1 : 0) - (this.holdW ?? 0)) * (1 - Math.exp(-dt * 6)); if(this.hold) this.held = this.hold
        if(this.held && this.holdW > 0.01) { sample(this.held.c, this.held.t, over); for(const b of [6, 7, 8, 9, 14, 15, 16, 17]) mix(p, over, this.holdW, b, b + 1) }
        if(this.top)
        {
            this.topTime += dt; const end = this.topTime > this.top.time - 0.3 || this.topEnd; this.topW = clamp(this.topW + (end ? -dt : dt) / this.topFade, 0, 1)
            if(end && this.topW <= 0) this.top = null; else { sample(this.top, this.topTime, over); const w = this.topW * this.topW * (3 - 2 * this.topW); for(const b of UPPER) mix(p, over, b < 3 ? w * 0.5 : w, b, b + 1) }
        }
        for(let q = 0; q < BODY * 4; q += 4) { const l = 1 / (Math.hypot(p[q], p[q + 1], p[q + 2], p[q + 3]) || 1); p[q] *= l; p[q + 1] *= l; p[q + 2] *= l; p[q + 3] *= l }
        const L = this.look, k = 1 - Math.exp(-dt * 4.5); L.yaw += ((L.want ? clamp(L.want.yaw, -1.25, 1.25) : 0) - L.yaw) * k; L.pitch += ((L.want ? clamp(L.want.pitch, -0.5, 0.5) : 0) - L.pitch) * k
        for(const s of [0, 1]) this.fist[s] += (this.want[s] - this.fist[s]) * (1 - Math.exp(-dt * 7))
        this.solve()
        // el golpe: la mano bajaba deprisa y se para. Para el sonido de cada oficio
        const y = C[HAND_R * 3 + 1], z = C[HAND_R * 3 + 2], vy = (y - (this.hy ?? y)) / Math.max(dt, 1e-3), vz = (z - (this.hz ?? z)) / Math.max(dt, 1e-3); this.hit = this.vy < -0.7 && vy > this.vy * 0.25 ? Math.min(1, -this.vy / 3) : 0; this.rub = Math.sign(vz) !== Math.sign(this.vz) && Math.abs(vz) + Math.abs(this.vz) > 0.25; this.hy = y; this.hz = z; this.vy = vy; this.vz = vz
    }

    // de giros locales a matrices
    solve() { this.chain(); if(this.agacha() || this.apoya()) this.chain(); fixed.fill(0); this.rest() }

    // Las capturas de cavar, plantar o clavar doblan la espalda con las piernas tiesas. Aquí se reparte: cuanto más se inclina el tronco,
    // más bajan las caderas y se doblan las rodillas, con los pies clavados en su sitio y los hombros y los brazos a la misma altura.
    agacha()
    {
        if(this.clip?.speed || /sentad|coger/.test(this.name ?? '')) return false
        const hip = this.model.P[1], y = C[NECK * 3 + 1] - C[1], z = C[NECK * 3 + 2] - C[2], r = Math.hypot(y, z), room = r - y; if(z < 0 || room < 0.035) return false
        const seg = LEGS.map(([a, b, c]) => { const d = (i, j) => Math.hypot(C[i * 3] - C[j * 3], C[i * 3 + 1] - C[j * 3 + 1], C[i * 3 + 2] - C[j * 3 + 2]); return [d(a, b), d(b, c), d(a, c)] })
        const drop = Math.min(0.2, 0.46 * (room - 0.035)) * smooth(0.8, 0.95, Math.min(...seg.map(([a, b, c]) => c / (a + b)))) * (this.blend < 1 ? this.blend : 1); if(drop < 0.004) return false
        const turn = Math.acos(Math.min(1, (y + drop) / r)) - Math.atan2(z, y), c = Math.cos(turn), s = Math.sin(turn), back = drop * 0.3, sx = Math.sin(turn / 2), cx = Math.cos(turn / 2), P0 = [C[0], C[1] - drop, C[2] - back]
        for(const [i, [a, , f]] of LEGS.entries())
        {
            const dy = C[a * 3 + 1] - C[1], dz = C[a * 3 + 2] - C[2]; this.pierna(i, [C[a * 3], P0[1] + dy * c - dz * s, P0[2] + dy * s + dz * c], [C[f * 3], C[f * 3 + 1], C[f * 3 + 2]], seg[i], 0)
        }
        for(const b of [HEAD, 7, 8, 9, 12, 15, 16, 17, 20]) { F.set(G.subarray(b * 4, b * 4 + 4), b * 4); fixed[b] = 1 }
        const X = G[0], Y = G[1], Z = G[2], W = G[3]; F[0] = cx * X + sx * W; F[1] = cx * Y - sx * Z; F[2] = cx * Z + sx * Y; F[3] = cx * W - sx * X; fixed[0] = 1; this.baja = [drop / hip, back / hip]; return true
    }

    // sentado en algo bajo (un tronco, un escalón) o alto: los pies buscan el suelo en vez de hundirse o quedarse colgando. piso: cota del suelo, desde el origen del cuerpo
    apoya()
    {
        if(this.piso === undefined || !/sentad/.test(this.name ?? '') || this.blend < 0.4) return false
        const P = this.model.P; let hay = false
        for(const [i, [a, b, f]] of LEGS.entries())
        {
            const gap = C[f * 3 + 1] - P[f * 3 + 1] - this.piso; if(Math.abs(gap) < 0.008 || gap > 0.16 || gap < -0.4) continue
            const d = (i, j) => Math.hypot(C[i * 3] - C[j * 3], C[i * 3 + 1] - C[j * 3 + 1], C[i * 3 + 2] - C[j * 3 + 2]), A = [C[a * 3], C[a * 3 + 1], C[a * 3 + 2]]; hay = true
            this.pierna(i, A, [C[f * 3], C[f * 3 + 1] - gap, C[f * 3 + 2] - Math.min(0, gap) * 0.45], [d(a, b), d(b, f)], 1.4); F.set(G.subarray(f * 4, f * 4 + 4), f * 4); fixed[f] = 1
        }
        return hay
    }

    // lleva un pie a T con la cadera en A, doblando la rodilla hacia delante (y hacia arriba, sentado)
    pierna(i, A, T, [l1, l2], alza)
    {
        const [a, b, f] = LEGS[i], K = [C[b * 3], C[b * 3 + 1], C[b * 3 + 2]], O = [C[a * 3], C[a * 3 + 1], C[a * 3 + 2]], Q = [C[f * 3], C[f * 3 + 1], C[f * 3 + 2]]
        const v = T.map((q, k) => q - A[k]), d = Math.min(Math.hypot(...v), (l1 + l2) * 0.9995), n = v.map(q => q / Math.hypot(...v)), m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m))
        // la rodilla apunta hacia delante y un poco hacia fuera, según venía en la captura
        let pole = [(K[0] - (O[0] + Q[0]) / 2) * 3 + (i ? -0.16 : 0.16) * (alza ? 0.4 : 1), alza, 1]; const k = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2]; pole = pole.map((q, j) => q - n[j] * k); const l = 1 / Math.hypot(...pole), N = A.map((q, j) => q + n[j] * m + pole[j] * l * h), E = A.map((q, j) => q + n[j] * d)
        arc(a, K.map((q, j) => (q - O[j]) / l1), N.map((q, j) => (q - A[j]) / l1)); arc(b, K.map((q, j) => (Q[j] - q) / l2), N.map((q, j) => (E[j] - q) / l2))
    }

    chain()
    {
        const { R, P } = this.model, p = this.pose, par = pack.parents, hip = P[1], M = this.M, L = this.look
        for(let b = 0; b < BODY; b++)
        {
            const q = b * 4, a = par[b]; let x = p[q], y = p[q + 1], z = p[q + 2], w = p[q + 3]
            if(a < 0) { const d = fixed[0] ? this.baja : null; C[0] = p[BODY * 4] * hip; C[1] = (p[BODY * 4 + 1] - (d ? d[0] : 0)) * hip - (this.hunde ?? 0); C[2] = (p[BODY * 4 + 2] - (d ? d[1] : 0)) * hip }
            else
            {
                const g = a * 4, X = G[g], Y = G[g + 1], Z = G[g + 2], W = G[g + 3], nx = W * x + X * w + Y * z - Z * y, ny = W * y - X * z + Y * w + Z * x, nz = W * z + X * y - Y * x + Z * w, nw = W * w - X * x - Y * y - Z * z; x = nx; y = ny; z = nz; w = nw
                // tramo desde el hueso padre, tal como estaba en reposo y girado con él
                const m = a * 12, dx = P[b * 3] - P[a * 3], dy = P[b * 3 + 1] - P[a * 3 + 1], dz = P[b * 3 + 2] - P[a * 3 + 2]
                C[b * 3] = C[a * 3] + M[m] * dx + M[m + 1] * dy + M[m + 2] * dz; C[b * 3 + 1] = C[a * 3 + 1] + M[m + 4] * dx + M[m + 5] * dy + M[m + 6] * dz; C[b * 3 + 2] = C[a * 3 + 2] + M[m + 8] * dx + M[m + 9] * dy + M[m + 10] * dz
            }
            if(fixed[b]) { x = F[q]; y = F[q + 1]; z = F[q + 2]; w = F[q + 3] }
            const s = fixed[b] ? 0 : b === HEAD && fixed[0] ? 0 : b === HEAD ? 0.45 : b === NECK ? 0.35 : b === CHEST ? 0.2 : 0
            if(s && (Math.abs(L.yaw) > 1e-3 || Math.abs(L.pitch) > 1e-3))
            {
                const h = L.yaw * s / 2, v = L.pitch * s / 2, cy = Math.cos(h), sy = Math.sin(h), cx = Math.cos(v), sx = Math.sin(v), X = sx * cy, Y = cx * sy, Z = -sx * sy, W = cx * cy
                const nx = W * x + X * w + Y * z - Z * y, ny = W * y - X * z + Y * w + Z * x, nz = W * z + X * y - Y * x + Z * w, nw = W * w - X * x - Y * y - Z * z; x = nx; y = ny; z = nz; w = nw
            }
            G[q] = x; G[q + 1] = y; G[q + 2] = z; G[q + 3] = w
            const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w), r10 = 2 * (x * y + z * w), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - x * w), r20 = 2 * (x * z - y * w), r21 = 2 * (y * z + x * w), r22 = 1 - 2 * (x * x + y * y)
            // M = giro · reposo⁻¹
            const o = b * 9, m = b * 12, a0 = R[o], a1 = R[o + 1], a2 = R[o + 2], a3 = R[o + 3], a4 = R[o + 4], a5 = R[o + 5], a6 = R[o + 6], a7 = R[o + 7], a8 = R[o + 8]
            M[m] = r00 * a0 + r01 * a1 + r02 * a2; M[m + 1] = r00 * a3 + r01 * a4 + r02 * a5; M[m + 2] = r00 * a6 + r01 * a7 + r02 * a8
            M[m + 4] = r10 * a0 + r11 * a1 + r12 * a2; M[m + 5] = r10 * a3 + r11 * a4 + r12 * a5; M[m + 6] = r10 * a6 + r11 * a7 + r12 * a8
            M[m + 8] = r20 * a0 + r21 * a1 + r22 * a2; M[m + 9] = r20 * a3 + r21 * a4 + r22 * a5; M[m + 10] = r20 * a6 + r21 * a7 + r22 * a8
            const cx = C[b * 3], cy = C[b * 3 + 1], cz = C[b * 3 + 2], px = P[b * 3], py = P[b * 3 + 1], pz = P[b * 3 + 2]
            M[m + 3] = cx - M[m] * px - M[m + 1] * py - M[m + 2] * pz; M[m + 7] = cy - M[m + 4] * px - M[m + 5] * py - M[m + 6] * pz; M[m + 11] = cz - M[m + 8] * px - M[m + 9] * py - M[m + 10] * pz
        }
    }

    rest()
    {
        const { P } = this.model, M = this.M; this.tela(P, M); this.pisa(P)
        for(const s of [0, 1]) { const [A, B, ax] = this.model.F[s], h = s ? HAND_R : HAND_L, k = this.fist[s]; bendAt(M, h, BODY + s * 2, A, ax, 0.12 + k * 1.25); bendAt(M, BODY + s * 2, BODY + 1 + s * 2, B, ax, 0.15 + k * 1.75) }
        this.head[0] = C[HEAD * 3]; this.head[1] = C[HEAD * 3 + 1]; this.head[2] = C[HEAD * 3 + 2]
    }
    // Algunas capturas flotan unos centímetros (o se hunden): quien trabaja o espera de pie apoya la suela en el suelo
    pisa(P)
    {
        let low = 9; if(!this.clip?.speed && !/sentad|bailar|celebrar/.test(this.name ?? '')) for(const f of [FOOT_L, FOOT_R]) for(const z of [-0.05, 0.1]) low = Math.min(low, this.point(f, P[f * 3], 0, P[f * 3 + 2] + z, this.tp ??= [0, 0, 0])[1])
        this.hunde = clamp((this.hunde ?? 0) + (low === 9 || low > 0.25 ? -(this.hunde ?? 0) : low) * 0.12, -0.08, 0.16)
    }
    // La falda: de pie cae entre las dos piernas; sentada, la tela se posa sobre los muslos, dobla en las rodillas y cuelga
    tela(P, M)
    {
        const flat = LEGS.map(([a, b]) => { const y = C[a * 3 + 1] - C[b * 3 + 1], l = Math.hypot(C[a * 3] - C[b * 3], y, C[a * 3 + 2] - C[b * 3 + 2]) || 1; return 1 - y / l }), sit = smooth(0.3, 0.72, Math.min(flat[0], flat[1]))
        for(const [i, [a, b]] of LEGS.entries())
        {
            const put = (to, w0, w1, w2, k, zc) => { const m = to * 12, p = 0, q = a * 12, r = b * 12; for(let j = 0; j < 12; j++) M[m + j] = M[p + j] * w0 + M[q + j] * w1 + M[r + j] * w2; for(let j = 0; j < 12; j += 4) { M[m + j + 3] += M[m + j + 2] * zc * (1 - k); M[m + j + 2] *= k } }
            put(TELA + i, 0.14 * (1 - sit), 0.86 + 0.14 * sit, 0, 1 - 0.55 * sit, P[a * 3 + 2]); put(TELA + 2 + i, 0.14 * (1 - sit), 0.43 - 0.38 * sit, 0.43 + 0.52 * sit, 1 - 0.45 * sit, P[b * 3 + 2])
        }
    }
    // punto del cuerpo en reposo llevado por un hueso
    point(b, x, y, z, out) { const M = this.M, m = b * 12; for(let c = 0; c < 3; c++) out[c] = M[m + c * 4] * x + M[m + c * 4 + 1] * y + M[m + c * 4 + 2] * z + M[m + c * 4 + 3]; return out }
    // hueco del puño: entre los nudillos y la palma. side 0 izquierda, 1 derecha
    grip(side, out) { const g = this.model.grip[side]; return this.point(side ? HAND_R : HAND_L, g[0], g[1], g[2], out) }
    // ejes de la mano: [a lo largo del brazo, del meñique al índice, de la palma hacia fuera]
    axis(side, k, out) { const a = this.model.axes[side][k], M = this.M, m = (side ? HAND_R : HAND_L) * 12; for(let c = 0; c < 3; c++) out[c] = M[m + c * 4] * a[0] + M[m + c * 4 + 1] * a[1] + M[m + c * 4 + 2] * a[2]; return out }

    // al mundo: escribe las filas de la textura de huesos
    write(array, offset, x, y, z, yaw, size)
    {
        const M = this.M, c = Math.cos(yaw) * size, s = Math.sin(yaw) * size
        for(let m = 0; m < BONES * 12; m += 12)
        {
            for(let q = 0; q < 4; q++) { const u = M[m + q], v = M[m + 4 + q], w = M[m + 8 + q], t = q === 3; array[offset + q] = c * u + s * w + (t ? x : 0); array[offset + 4 + q] = size * v + (t ? y : 0); array[offset + 8 + q] = c * w - s * u + (t ? z : 0) }
            offset += 12
        }
    }
}
