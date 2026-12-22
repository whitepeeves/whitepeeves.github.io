import * as THREE from 'three/webgpu'
import { mulberry32 } from './shapes.js'

function makeCanvas(w, h, draw, { repeat = [1, 1], srgb = true } = {})
{
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    draw(canvas.getContext('2d'), w, h)
    const tex = new THREE.CanvasTexture(canvas)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(repeat[0], repeat[1])
    tex.anisotropy = 8
    if(srgb) tex.colorSpace = THREE.SRGBColorSpace
    return tex
}

// Troncos horizontales de cabaña
export function logWallTexture(repeat = [3, 1.2])
{
    return makeCanvas(512, 512, (ctx, w, h) =>
    {
        const rand = mulberry32(4)
        const rows = 8, rh = h / rows
        for(let r = 0; r < rows; r++)
        {
            const base = 118 + rand() * 26
            const g = ctx.createLinearGradient(0, r * rh, 0, (r + 1) * rh)
            g.addColorStop(0, `rgb(${base + 34},${base * 0.62 + 22},${base * 0.36 + 10})`)
            g.addColorStop(0.45, `rgb(${base + 6},${base * 0.5 + 8},${base * 0.28})`)
            g.addColorStop(1, `rgb(${base - 50},${base * 0.3},${base * 0.16})`)
            ctx.fillStyle = g
            ctx.fillRect(0, r * rh, w, rh)
            for(let i = 0; i < 26; i++)
            {
                ctx.strokeStyle = `rgba(40,20,8,${0.05 + rand() * 0.13})`
                ctx.lineWidth = 0.6 + rand() * 1.4
                const y = r * rh + rh * (0.15 + rand() * 0.7)
                ctx.beginPath(); ctx.moveTo(rand() * w * 0.4, y)
                ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 6, w * 0.6, y + (rand() - 0.5) * 6, w * (0.6 + rand() * 0.4), y)
                ctx.stroke()
            }
            ctx.fillStyle = 'rgba(0,0,0,0.38)'
            ctx.fillRect(0, (r + 1) * rh - 2, w, 2)
            if(rand() > 0.5) { ctx.fillStyle = 'rgba(30,14,6,0.55)'; ctx.beginPath(); ctx.ellipse(rand() * w, r * rh + rh / 2, 5 + rand() * 4, 3 + rand() * 2, 0, 0, 7); ctx.fill() }
        }
    }, { repeat })
}

export function plankTexture(repeat = [1, 1], tone = [150, 104, 64])
{
    return makeCanvas(512, 512, (ctx, w, h) =>
    {
        const rand = mulberry32(8)
        const cols = 6, cw = w / cols
        for(let c = 0; c < cols; c++)
        {
            const k = 0.82 + rand() * 0.3
            ctx.fillStyle = `rgb(${tone[0] * k},${tone[1] * k},${tone[2] * k})`
            ctx.fillRect(c * cw, 0, cw, h)
            for(let i = 0; i < 40; i++)
            {
                ctx.strokeStyle = `rgba(50,28,12,${0.05 + rand() * 0.14})`
                ctx.lineWidth = 0.5 + rand() * 1.2
                const x = c * cw + rand() * cw
                ctx.beginPath(); ctx.moveTo(x, 0)
                ctx.bezierCurveTo(x + (rand() - 0.5) * 8, h * 0.3, x + (rand() - 0.5) * 8, h * 0.7, x + (rand() - 0.5) * 4, h)
                ctx.stroke()
            }
            ctx.fillStyle = 'rgba(0,0,0,0.45)'
            ctx.fillRect(c * cw, 0, 2, h)
        }
    }, { repeat })
}

export function shingleTexture(repeat = [4, 3])
{
    return makeCanvas(512, 512, (ctx, w, h) =>
    {
        const rand = mulberry32(21)
        ctx.fillStyle = '#4a3a30'; ctx.fillRect(0, 0, w, h)
        const rows = 8, rh = h / rows, cols = 8, cw = w / cols
        for(let r = 0; r < rows; r++)
            for(let c = -1; c < cols; c++)
            {
                const x = c * cw + (r % 2 ? cw / 2 : 0), y = r * rh
                const k = 0.7 + rand() * 0.5
                const g = ctx.createLinearGradient(0, y, 0, y + rh * 1.15)
                g.addColorStop(0, `rgb(${116 * k},${74 * k},${58 * k})`)
                g.addColorStop(1, `rgb(${70 * k},${44 * k},${36 * k})`)
                ctx.fillStyle = g
                ctx.beginPath()
                ctx.roundRect(x + 1.5, y + 1, cw - 3, rh * 1.15, [2, 2, cw * 0.28, cw * 0.28])
                ctx.fill()
                ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.3; ctx.stroke()
            }
    }, { repeat })
}

export function stoneTexture(repeat = [3, 1])
{
    return makeCanvas(512, 256, (ctx, w, h) =>
    {
        const rand = mulberry32(31)
        ctx.fillStyle = '#4b4a46'; ctx.fillRect(0, 0, w, h)
        for(let i = 0; i < 70; i++)
        {
            const x = rand() * w, y = rand() * h, rw = 38 + rand() * 50, rh = 24 + rand() * 26
            const v = 108 + rand() * 60
            const g = ctx.createRadialGradient(x - 8, y - 6, 2, x, y, rw)
            g.addColorStop(0, `rgb(${v + 22},${v + 18},${v + 8})`)
            g.addColorStop(1, `rgb(${v - 30},${v - 32},${v - 38})`)
            ctx.fillStyle = g
            ctx.beginPath(); ctx.ellipse(x, y, rw / 2, rh / 2, rand() * 0.6, 0, 7); ctx.fill()
            ctx.strokeStyle = 'rgba(20,20,18,0.55)'; ctx.lineWidth = 2; ctx.stroke()
        }
    }, { repeat })
}

export function windowGlowTexture()
{
    return makeCanvas(128, 128, (ctx, w, h) =>
    {
        const g = ctx.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, '#ffe3a0'); g.addColorStop(1, '#ff9d4a')
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
        const v = ctx.createRadialGradient(w / 2, h * 0.55, 4, w / 2, h / 2, w * 0.75)
        v.addColorStop(0, 'rgba(255,255,255,0.35)'); v.addColorStop(1, 'rgba(120,40,0,0.35)')
        ctx.fillStyle = v; ctx.fillRect(0, 0, w, h)
    })
}

// Rótulo de madera con texto
export function signTexture(lines, { width = 512, height = 128, bg = '#7a5232', fg = '#f6e7c4', font = 'bold 60px Georgia, serif', sub = null, dim = false } = {})
{
    const tex = makeCanvas(width, height, (ctx, w, h) =>
    {
        const rand = mulberry32(2)
        const g = ctx.createLinearGradient(0, 0, 0, h)
        g.addColorStop(0, bg); g.addColorStop(1, '#4e331d')
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
        for(let i = 0; i < 26; i++)
        {
            ctx.strokeStyle = `rgba(30,16,6,${0.08 + rand() * 0.12})`; ctx.lineWidth = 1 + rand() * 1.5
            const y = rand() * h
            ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 8, w * 0.7, y + (rand() - 0.5) * 8, w, y); ctx.stroke()
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6)
        ctx.globalAlpha = dim ? 0.55 : 1
        ctx.fillStyle = fg; ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 3
        ctx.fillText(lines, w / 2, sub ? h * 0.38 : h / 2)
        if(sub) { ctx.font = '600 28px Georgia, serif'; ctx.globalAlpha = dim ? 0.5 : 0.8; ctx.fillText(sub, w / 2, h * 0.76) }
    })
    return tex
}
