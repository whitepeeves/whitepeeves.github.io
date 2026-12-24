// Los cuadros de la casa de Santi (la cabaña donde se empieza). Se cuelgan antes que los muebles, que respetan su sitio.
// Cada uno deja un punto delante: con E se abre su sección del portfolio.
import * as THREE from 'three/webgpu'
import { SANTI, SECCIONES } from '../game/santi.js'

export const cuadros = [] // { id, titulo, x, y, z, casa }

const SERIF = 'Georgia, "Times New Roman", serif'
function wrap(ctx, text, x, y, max, lh)
{
    let line = ''
    for(const word of text.split(' ')) { if(ctx.measureText(line + word).width > max && line) { ctx.fillText(line.trim(), x, y); line = ''; y += lh } line += word + ' ' }
    ctx.fillText(line.trim(), x, y); return y + lh
}
// lo que se ve en el cuadro: un resumen; lo entero se lee en la ventana
function lines(s)
{
    if(s.id === 'sobre') return [SANTI.completo, 'Desarrollador', 'Hacker ético · OSINT', 'Fundador de SeeYou', SANTI.lugar]
    if(s.id === 'seeyou') return ['Red social', 'App Store · Google Play', 'seeyouonline.net']
    if(s.id === 'proyectos') return s.enlaces.slice(0, 6).map(e => e[0])
    if(s.id === 'habilidades') return ['JavaScript · HTML · CSS', 'PHP · Java · Linux', 'Git · GitHub Actions', 'Ciberseguridad', 'Videojuegos 3D']
    if(s.id === 'osint') return ['Fuentes públicas', 'Confirmado', 'Probable', 'Descartado']
    return ['santicg@proton.me', 'in/santiicg', 'github.com/whitepeeves', '@soypeeves']
}
const textures = new Map()
function canvasFor(s, W, H)
{
    if(textures.has(s.id)) return textures.get(s.id)
    const c = document.createElement('canvas'); c.width = W; c.height = H
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; textures.set(s.id, t)
    const draw = (logo) =>
    {
        const ctx = c.getContext('2d'), g = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.1, W / 2, H / 2, H * 0.75)
        g.addColorStop(0, '#f4e9cd'); g.addColorStop(1, '#cbb386'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
        let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647
        for(let i = 0; i < 700; i++) { ctx.fillStyle = `rgba(110,75,35,${r() * 0.09})`; ctx.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2) }
        ctx.strokeStyle = 'rgba(80,50,25,0.55)'; ctx.lineWidth = 3; ctx.strokeRect(20, 20, W - 40, H - 40); ctx.lineWidth = 1; ctx.strokeRect(29, 29, W - 58, H - 58)
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3a2414'
        ctx.font = `${W * 0.125}px Rye, ${SERIF}`; ctx.fillText(s.titulo, W / 2, H * 0.14, W - 80)
        ctx.font = `italic ${W * 0.058}px ${SERIF}`; ctx.fillStyle = '#7a5a36'; ctx.fillText(s.lema, W / 2, H * 0.225)
        let y = H * 0.33
        if(s.logo)
        {
            if(logo) { ctx.save(); ctx.globalCompositeOperation = 'multiply'; const k = W * 0.64; ctx.drawImage(logo, (W - k) / 2, H * 0.24, k, k); ctx.restore() }
            y = H * 0.73
        }
        else if(s.id === 'sobre')
        {
            ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.42, W * 0.17, W * 0.19, 0, 0, 6.29); ctx.stroke()
            ctx.fillStyle = '#3a2414'; ctx.font = `${W * 0.15}px Rye, ${SERIF}`; ctx.fillText('SC', W / 2, H * 0.425); y = H * 0.62
        }
        ctx.fillStyle = '#3a2414'; ctx.font = `${W * 0.062}px ${SERIF}`
        for(const l of lines(s)) y = wrap(ctx, l, W / 2, y, W - 80, H * 0.064)
        ctx.font = `bold ${W * 0.048}px ${SERIF}`; ctx.fillStyle = '#8a3a22'; ctx.fillText('— pulsa E para verlo —', W / 2, H * 0.935)
        t.needsUpdate = true
    }
    draw(null); document.fonts?.load(`40px Rye`).then(() => { draw(null); if(s.logo) { const i = new Image(); i.onload = () => draw(i); i.src = import.meta.env.BASE_URL + 'tex/santi/seeyou.png' } })
    return t
}

const FACES = { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }
// dónde va cada uno: pared y posición a lo largo (-1..1 de la media pared)
const SITIOS = [['seeyou', 'back', -0.4], ['proyectos', 'back', 0.4], ['sobre', 'back', -0.67], ['contacto', 'back', 0.67], ['habilidades', 'front', -0.345], ['osint', 'front', 0.345]]

export function colgarCuadros(room)
{
    const { hx, hz, F } = room, house = room.h
    room.reserved = { back: [], right: [], left: [], front: [] }
    const frame = new THREE.MeshStandardNodeMaterial({ color: '#4a2f1b', roughness: 0.55 }), W = 0.6, H = 0.84, y = F + 1.22 + H / 2
    for(const [id, face, k] of SITIOS)
    {
        const s = SECCIONES.find(q => q.id === id), along = face === 'back' || face === 'front', half = along ? hx : hz, u = k * half
        const g = new THREE.Group(), rot = FACES[face]
        const x = face === 'left' ? -hx : face === 'right' ? hx : face === 'back' ? u : -u, z = face === 'back' ? -hz : face === 'front' ? hz : face === 'right' ? u : -u
        g.position.set(x, y, z); g.rotation.y = rot
        const map = canvasFor(s, 512, 716), paper = new THREE.MeshStandardNodeMaterial({ map, roughness: 0.85 }); paper.emissiveMap = map; paper.emissive = new THREE.Color('#ffffff'); paper.emissiveIntensity = 0.14
        const board = new THREE.Mesh(new THREE.BoxGeometry(W + 0.09, H + 0.09, 0.035), frame); board.position.z = 0.03; board.castShadow = board.receiveShadow = true
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H), paper); sheet.position.z = 0.0495
        g.add(board, sheet); room.group.add(g)
        const a = u - W / 2 - 0.1, b = u + W / 2 + 0.1
        room.hung[face].push([a, b, y - H / 2 - 0.08, y + H / 2 + 0.08]); room.reserved[face].push([a, b, y - H / 2 - 0.05])
        // el punto desde donde se mira, medio metro separado de la pared
        const p = house.world(x + Math.sin(rot) * 0.65, z + Math.cos(rot) * 0.65)
        cuadros.push({ id, titulo: s.titulo, x: p.x, z: p.z, y: room.base + F, rot: house.e.rot + rot + Math.PI, casa: house })
    }
}

// el cuadro que se tiene delante: cerca, en la misma planta y mirando hacia él
export function cuadroDelante(player)
{
    let best = null, d = 1.15
    for(const c of cuadros)
    {
        const p = player.position, q = Math.hypot(c.x - p.x, c.z - p.z)
        if(q < d && Math.abs(p.y - c.y) < 0.8 && Math.cos(player.heading - c.rot) > 0.35) { best = c; d = q }
    }
    return best
}
