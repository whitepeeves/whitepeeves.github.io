import { FIELDS, PENS, STATION, CABIN } from '../../config.js'
import { avenueWorld } from '../avenue.js'

// Qué hace cada uno a cada hora. Cada función devuelve la siguiente tarea: { x, z, rot?, clip | clips, tool?, time, walk?: { carry, tool }, seat?, talk?, in? }
const R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[Math.floor(Math.random() * l.length)]
const near = (box, list) => list.filter(f => f.x > box.x0 && f.x < box.x1 && f.z > box.z0 && f.z < box.z1)
const ahead = (h, d, side = 0) => ({ x: h.x + Math.sin(h.rot) * d + Math.cos(h.rot) * side, z: h.z + Math.cos(h.rot) * d - Math.sin(h.rot) * side })

const ROWS = { wheat: 0.5, corn: 0.95, sunflower: 1, lavender: 1.15, vine: 2.1 }
// una labor en el campo: se sigue el surco, un par de golpes y un paso
function campo(p, g)
{
    p.fields ??= near(g.box, FIELDS); if(!p.fields.length) return casera(p, g); const w = p.work ??= {}
    if(!w.f || w.left <= 0)
    {
        w.f = pick(p.fields); w.left = 7 + Math.floor(Math.random() * 6); w.dir = Math.random() < 0.5 ? 1 : -1; const tall = /corn|sunflower|vine|wheat/.test(w.f.crop), gap = ROWS[w.f.crop] ?? 1.25, side = Math.random() < 0.5 ? 1 : -1
        // en los cultivos altos se trabaja por los bordes, donde se ve y se cabe
        w.z = tall ? w.f.z + side * (w.f.d / 2 - gap * (w.f.crop === 'vine' ? 0.5 : 0) - (w.f.crop === 'vine' ? 1 : 0.2)) : w.f.z + (Math.floor(R(-0.4, 0.4) * w.f.d / gap) + 0.5) * gap; w.x = w.f.x - w.dir * R(0.1, 0.42) * w.f.w; w.face = tall ? (w.f.crop === 'vine' ? null : side > 0 ? Math.PI : 0) : null
        w.job = pick(w.f.crop === 'vine' || w.f.crop === 'lavender' ? ['coger', 'plantar', 'cavar'] : w.f.crop === 'garden' ? ['cavar', 'plantar', 'plantar', 'rastrillar', 'cajon'] : w.f.crop === 'orchard' ? ['cajon', 'rastrillar', 'cavar2'] : ['rastrillar', 'cavar', 'cavar2', 'cajon', 'horca'])
        if(w.job === 'cajon') { w.left = 0; const e = { x: w.f.x + 2.4, z: w.f.z + w.f.d / 2 + 2.4 }; p.haul = p.haul ? 0 : 1; const t = p.haul ? ahead(p.door, 3.2, 1.2) : e; return { ...t, clip: 'coger', time: 2, walk: { carry: 'cajon' } } }
    }
    w.left--; w.x += w.dir * R(0.7, 1.1); if(Math.abs(w.x - w.f.x) > w.f.w / 2 - 0.8) { w.left = 0; w.x -= w.dir }
    const rot = w.face ?? (w.dir > 0 ? Math.PI / 2 : -Math.PI / 2)
    return { x: w.x, z: w.z, rot, clip: { coger: 'plantar', plantar: 'plantar', cavar: 'cavar', cavar2: 'cavar2', rastrillar: 'rastrillar', horca: 'empujar' }[w.job], tool: { cavar: 'azada', cavar2: 'pala', rastrillar: 'rastrillo', horca: 'horca' }[w.job], time: R(5, 9), direct: true, sweat: 0.12 }
}
function ganado(p, g)
{
    p.pens ??= near(g.box, PENS); if(!p.pens.length) return campo(p, g); const c = pick(p.pens), s = Math.random() < 0.5 ? 1 : -1, x = c.x + R(-0.35, 0.35) * c.w, z = c.z + s * (c.d / 2 + 0.9), rot = s > 0 ? Math.PI : 0, k = Math.random()
    if(k < 0.3) return { x, z, rot, clip: 'empujar', tool: 'horca', time: R(9, 16) }; if(k < 0.55) return { x, z, rot, clips: ['pensar', 'quieto', 'mirar'], time: R(8, 16) }; if(k < 0.75) return { x, z, rot, clip: 'coger', time: 2, walk: { hang: 'cubo' } }; return Math.random() < 0.5 ? campo(p, g) : { x, z, rot, clip: 'saludar', time: 2.6 }
}
function casera(p, g)
{
    const h = p.door, k = Math.random()
    if(k < 0.32) return { ...ahead(h, R(1.6, 3.4), R(-2, 2)), rot: h.rot + R(-1.2, 1.2), clip: pick(['barrer', 'barrer2']), tool: 'escoba', time: R(9, 20) }
    if(k < 0.48) return { ...ahead(h, 1.05, pick([-2.2, 2.2])), rot: h.rot + Math.PI, clip: 'limpiar', tool: 'trapo', time: R(9, 16) }
    if(k < 0.62) return { ...ahead(h, R(3, 6), R(-3, 3)), clip: 'coger', time: 2, walk: { carry: 'cesta' } }
    if(k < 0.74) return { ...ahead(h, R(3, 5), R(-3, 3)), clip: 'coger', time: 2, walk: { hang: 'cubo' } }
    return k < 0.88 ? tertulia(p, g) : { ...ahead(h, 2.2, R(-1, 1)), rot: h.rot, clips: ['quieto', 'mirar', 'pensar'], time: R(6, 14) }
}
function lena(p, g)
{
    p.block ??= p.id === 'bruno' ? { x: CABIN.x + 7.6, z: CABIN.z + 4.6, rot: 0.6 } : { ...ahead(p.door, 5.5, -4.5), rot: p.door.rot + 1 }
    const b = p.block; return Math.random() < 0.72 ? { ...b, clip: 'cortar', tool: 'hacha', time: R(9, 17), block: true } : Math.random() < 0.6 ? { ...ahead(p.door, 2.6, 2.6), clip: 'coger', time: 2, walk: { carry: 'tablon' } } : { x: b.x + 1.6, z: b.z + 0.6, rot: b.rot, clips: ['estirarse', 'rascarse', 'pensar'], time: 6 }
}
function pesca(p, g)
{
    p.shore ??= g.shores(); if(!p.shore.length) return paseo(p, g); const s = p.spotW && Math.random() < 0.8 ? p.spotW : p.spotW = pick(p.shore); return Math.random() < 0.88 ? { ...s, clip: 'pescar', tool: 'caña', time: R(22, 50) } : { ...s, clips: ['estirarse', 'pensar'], time: 6 }
}
function banco(p, g)
{
    const s = g.seat(p); return s ? { x: s.stand.x, z: s.stand.z, rot: s.rot, seat: s, clips: ['sentado', 'sentado_mira', 'sentado_piensa'], time: R(25, 70) } : tertulia(p, g)
}
function tertulia(p, g)
{
    const t = g.circle(p); return t ? { ...t.at, rot: t.rot, talk: t.group, time: R(20, 45) } : paseo(p, g)
}
// se pasea por todas partes: por las calles y las casas, no solo por la plaza
function paseo(p, g) { const h = g.rincones?.length && Math.random() < 0.8 ? pick(g.rincones) : pick(g.sights); return { x: h.x + R(-2.5, 2.5), z: h.z + R(-2.5, 2.5), clips: ['mirar', 'quieto', 'pensar', 'esperar'], time: R(4, 11), slow: true } }
function obras(p, g)
{
    const o = g.obra, lot = o.active; if(!lot) { const k = Math.random(); return k < 0.15 ? tertulia(p, g) : k < 0.35 ? banco(p, g) : k < 0.7 ? casera(p, g) : paseo(p, g) }
    const s = o.site(o.index), at = (x, z, rot) => ({ ...s.world(x, z), rot: rot + lot.rot }), k = Math.random(), f = o.phase
    if(p.oficio === 'capataz') return k < 0.55 ? { ...at(R(-1.5, 2.5), 6.2, Math.PI), clip: 'anotar', tool: 'libreta', time: R(9, 18) } : k < 0.8 ? { ...at(3.4, 5.4, Math.PI + 0.5), clips: ['pensar', 'mirar', 'hablar'], time: R(6, 10) } : { ...at(-4, 5.6, Math.PI - 0.5), clip: 'saludar2', time: 4 }
    if(k < 0.2) return { ...at(4.9, 3.35, Math.PI), clip: 'serrar', tool: 'sierra', time: R(9, 16) }
    if(k < 0.38) return p.loaded ? (p.loaded = false, { ...at(-4.3, 0.6, -Math.PI / 2), clip: 'coger', time: 2.1 }) : (p.loaded = true, { ...at(R(-2.5, 2.5), D2, Math.PI), clip: 'coger', time: 2.1, walk: { carry: 'tablon' } })
    if(f === 0 && k < 0.75) return { ...at(R(-3, 3), pick([D2, -D2]), 0), fix: 1, clip: pick(['cavar2', 'cavar', 'plantar']), tool: 'auto', time: R(8, 14) }
    const [x, z, rot] = pick([[R(-3.2, 3.2), D2, Math.PI], [R(-3, 3), -D2, 0], [4.35, R(-1, 2), -Math.PI / 2], [-4.35, R(-2.6, -1.6), Math.PI / 2]]); return { ...at(x, z, rot), clip: pick(['clavar', 'clavar', 'clavar2', f >= 5 ? 'pintar' : 'clavar']), tool: 'auto', time: R(7, 13) }
}
const D2 = 3.75

const TRABAJO = {
    granjera: campo, granjero: campo, vinatera: campo, vinatero: campo, pastor: ganado, pastora: ganado, casera, lenador: lena, pescador: pesca, pescadora: pesca, paseante: (p, g) => pick([paseo, banco, casera, casera, paseo])(p, g), obrero: obras, obrera: obras, capataz: obras,
    molinera: (p, g) => Math.random() < 0.5 ? { ...ahead(p.door, pick([2.4, 7]), R(-2.5, 2.5)), clip: 'coger', time: 2.1, walk: { carry: Math.random() < 0.5 ? 'cesta' : 'paja' } } : casera(p, g), molinero: (p, g) => TRABAJO.molinera(p, g),
    panadera: (p, g) => { const h = p.door, k = Math.random(); return k < 0.55 ? { ...ahead(h, 1.5, 3.1), rot: h.rot, clip: pick(['amasar', 'amasar', 'picar']), tool: 'auto', time: R(10, 20), table: true } : k < 0.72 ? { ...ahead(h, 2, 0.4), rot: h.rot, clip: 'barrer2', tool: 'escoba', time: R(8, 14) } : k < 0.86 ? { ...ahead(g.door(2), 1.8, 0.8), clip: 'coger', time: 2.1, walk: { carry: 'cesta' } } : { ...ahead(h, 1.6, 1), rot: h.rot, clips: ['quieto', 'saludar', 'mirar'], time: 6 } },
    posadero: (p, g) => { const h = p.door, k = Math.random(); return k < 0.35 ? { ...ahead(h, 1.9, R(-1.5, 1.5)), rot: h.rot, clip: 'barrer', tool: 'escoba', time: R(8, 15) } : k < 0.7 ? { ...ahead(h, 1.6, -1.4), rot: h.rot, clip: 'cafe', tool: 'taza', time: R(10, 20) } : k < 0.85 ? { ...ahead(h, 1.05, 2.3), rot: h.rot + Math.PI, clip: 'limpiar', tool: 'trapo', time: R(8, 14) } : tertulia(p, g) },
    // la cartera va de puerta en puerta: llama, espera y sigue
    cartera: (p, g) => { const list = [1, 2, 3, 4, 0, 6, 5, 9, 12, 8, 10, 7]; p.round = ((p.round ?? -1) + 1) % list.length; const h = g.door(list[p.round]); return { ...ahead(h, 0.95), rot: h.rot + Math.PI, clips: ['llamar', 'esperar'], tool: 'carta', time: 7, walk: { tool: 'carta' } } },
    musico: (p, g) => { p.stage ??= 0; p.turns = (p.turns ?? 0) + 1; if(p.turns % 9 === 0) { p.stage = (p.stage + 1) % 2; } const s = [{ x: 45, z: 68.6, rot: Math.PI * 0 }, { x: 3.4, z: 3.4, rot: 0.5 }][p.stage]; return p.turns % 9 === 8 ? { ...s, clips: ['aplaudir', 'saludar'], time: 5 } : { ...s, clip: 'violin', tool: 'violin+arco', time: R(18, 34), music: true } },
    jefe: (p, g) => { const k = Math.random(), x = STATION.x + R(-9, 9); return k < 0.4 ? { x, z: 28.4, rot: Math.PI, clip: 'anotar', tool: 'libreta', time: R(9, 16) } : k < 0.7 ? { x, z: 27.2, rot: R(-0.5, 0.5) + Math.PI, clips: ['mirar', 'esperar', 'saludar'], time: R(8, 14) } : paseo(p, g) },
    viajero: (p, g) => pick([banco, tertulia, paseo, (q, w) => ({ x: STATION.x + R(-7, 7), z: 26.8, rot: Math.PI + R(-0.4, 0.4), clips: ['esperar', 'mirar', 'quieto2'], time: R(9, 20) })])(p, g), viajera: (p, g) => TRABAJO.viajero(p, g),
    jardinero: (p, g) => { const s = p.id === 'jacinto' ? [[-4.5, 4], [5.5, -4.5], [-19, 24], [-6, 24.4], [8, 9]] : [[0, 0]].map(() => { const a = ahead(p.door, 4, R(-3, 3)); return [a.x, a.z] }), [x, z] = pick(s), c = pick(['plantar', 'rastrillar', 'cavar2']); return { x: x + R(-1, 1), z: z + R(-1, 1), clip: c, tool: 'auto', time: R(9, 17) } },
    florista: (p, g) => { const k = Math.random(), h = p.door; return k < 0.4 ? { ...ahead(h, 1.7, 2.4), rot: h.rot, clip: 'plantar', time: R(8, 15) } : k < 0.7 ? { ...pick(g.sights), clip: 'saludar', time: 3, walk: { carry: 'cesta' } } : tertulia(p, g) },
    pintora: (p, g) => { p.house ??= pick([0, 4, 6]); if(Math.random() < 0.15) p.house = pick([0, 4, 6]); const h = typeof p.casa === 'string' ? p.door : g.door(p.house); return Math.random() < 0.8 ? { ...ahead(h, 0.95, pick([-2.6, 2.6, 1.6])), rot: h.rot + Math.PI, clip: 'pintar', tool: 'brocha', time: R(12, 24) } : { ...ahead(h, 3.2, 1), rot: h.rot + Math.PI, clips: ['pensar', 'mirar'], time: 7 } },
    // de noche recorre las farolas con su farol
    farolero: (p, g) => { if(g.hour > 18.5 || g.hour < 6.5) { p.lamp = ((p.lamp ?? -1) + 1) % g.lamps.length; const l = g.lamps[p.lamp]; return { x: l.x + 0.7, z: l.z + 0.5, clip: 'pizarra', tool: 'farol', time: 4.5, walk: { hang: 'farol' }, face: l } } return pick([paseo, banco, tertulia])(p, g) },
}

export function siguiente(p, g)
{
    const h = g.hour, late = { musico: 23.2, posadero: 23.6, farolero: 30, viajero: 22.8 }[p.oficio] ?? 21.6 + p.seed * 1.4, early = 6.2 + p.seed * 1.2
    if(g.storm || (p.oficio === 'farolero' ? h > 7 && h < 12 : h > late || h < early)) return { ...ahead(p.door, 0.75), rot: p.door.rot + Math.PI, clip: 'quieto', time: 1.2, in: true }
    const meal = h > 13.2 + p.seed * 0.5 && h < 14.6 + p.seed * 0.5, rest = h > 18.4 + p.seed * 0.8
    if((meal || rest) && !/musico|farolero|posadero/.test(p.oficio))
    {
        const k = Math.random(); if(k < 0.4) return { ...ahead(p.door, 0.75), rot: p.door.rot + Math.PI, clip: 'quieto', time: 1.2, in: true, dentro: R(60, 150) } // a comer a casa
        if(k < 0.52) return tertulia(p, g); if(k < 0.68) return banco(p, g)
        if(k < 0.8 && rest && g.music) { const a = R(-1.2, 1.2), m = g.music; return { x: m.x + Math.sin(m.yaw + a) * R(2.6, 4.2), z: m.z + Math.cos(m.yaw + a) * R(2.6, 4.2), face: m, clips: ['bailar', 'aplaudir', 'bailar'], time: R(12, 24) } }
        return k < 0.9 ? { ...ahead(p.door, 2, R(-1.5, 1.5)), rot: p.door.rot, clip: 'cafe', tool: 'taza', time: R(12, 24) } : paseo(p, g)
    }
    // de visita en un pueblo que no es el suyo: pasear, sentarse y charlar
    const r = Math.random(); if(r < 0.07) return tertulia(p, g); if(p.visit || !TRABAJO[p.oficio] || globalThis.__ISLA && /^viajer/.test(p.oficio)) return pick([paseo, tertulia, banco, paseo])(p, g)
    return TRABAJO[p.oficio](p, g)
}
