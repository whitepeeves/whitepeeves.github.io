// Dónde están las minas y cómo encajan en el monte. Se llama al cargar el relieve, antes de construir nada: cada bocamina recorta su ladera
// (explanada llana delante y roca por encima de la galería). Ejes de cada mina: la boca en z = 0 mirando a +z, el suelo en y = 0.
export const MINAS = (globalThis.__ISLA ? [
    // la única de la isla enorme al empezar: al pie de la sierra, detrás del Molino del norte. Un hilo de oro y hierro para ir tirando
    { id: 'penas', nombre: 'Mina de las Peñas', x: 40, z: -202, y: 1.2, giro: 0, oro: 0.12, tono: '#8b8c8a' },
] : [
    { id: 'penas', nombre: 'Mina de las Peñas', x: -248, z: 104, y: 9.6, giro: 0, oro: 0.2, tono: '#8b8c8a' },
    { id: 'molinos', nombre: 'Mina de los Molinos', x: 318, z: -256, y: 5.1, giro: 1, oro: 0.24, tono: '#8b8c8a' },
    { id: 'diablo', nombre: 'Mina del Diablo', x: 318, z: -632, y: 0.9, giro: 0, oro: 0.36, tono: '#b27a58' },
    { id: 'olivar', nombre: 'Mina del Olivar', x: 886, z: -332, y: 14.1, giro: 3, oro: 0.28, tono: '#8e8b82' },
    { id: 'rojo', nombre: 'Mina del Bosque Rojo', x: -516, z: -526, y: 1.3, giro: 2, oro: 0.32, tono: '#8c8680' },
]).map(m => ({ ...m, rot: m.giro * Math.PI / 2, s: [0, 1, 0, -1][m.giro], c: [1, 0, -1, 0][m.giro], at: () => 9 })) // at: metros hasta la roca (< 0, hueco); lo pone Minas.js
export const alMundo = (m, x, z) => ({ x: m.x + x * m.c + z * m.s, z: m.z - x * m.s + z * m.c })
export const aLaMina = (m, x, z) => { const dx = x - m.x, dz = z - m.z; return [dx * m.c - dz * m.s, dx * m.s + dz * m.c] }
export const LADERA = 5.2 // cota de la roca a dos metros de la boca (la misma que supone blender/cueva.py)

const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function esculpir(height, { x0, z0, cell, w, h }, home, minas = MINAS)
{
    for(const m of minas) for(let j = Math.round((m.z - 50 - z0) / cell); j <= (m.z + 50 - z0) / cell; j++) for(let i = Math.round((m.x - 50 - x0) / cell); i <= (m.x + 50 - x0) / cell; i++)
    {
        if(i < 0 || j < 0 || i >= w || j >= h) continue
        const x = x0 + i * cell, z = z0 + j * cell; if(home(x, z)) continue
        const [u, v] = aLaMina(m, x, z), k = j * w + i; let y = height[k]
        if(v > -1)
        {
            const d = Math.hypot(Math.max(0, Math.abs(u) - 8), Math.max(0, v - 11)); y += (m.y - y) * (1 - step(0, 11, d))
        }
        else
        {
            // la pared de la boca y, encima de la galería, monte de sobra; hacia los lados se funde con lo que hay
            const side = Math.max(0, Math.abs(u) - 11), back = Math.max(0, -v - 28), need = m.y + LADERA + Math.min(1.6, (-v - 2) * 0.4) - Math.hypot(side, back) * 0.85
            y = Math.max(y, need); if(v > -3) y += (m.y + LADERA - y) * (1 - step(8.5, 16, Math.abs(u))); else if(v > -9) y = Math.min(y, m.y + LADERA + (-v - 2) * 1.5 + step(10, 18, Math.abs(u)) * 30)
        }
        height[k] = y
    }
}
// celdas del terreno que se quitan para dejar pasar
export const hueco = (x, z) => MINAS.some(m => { const [u, v] = aLaMina(m, x, z); return Math.abs(u) < 2 && v < 0 && v > -2 })
// suelo de la galería en ese punto, viniendo de la altura y; null si ahí no hay mina
export function sueloMina(x, z, y)
{
    for(const m of MINAS)
    {
        if(y < m.y - 1.2 || y > m.y + 4.3 || Math.abs(x - m.x) > 40 || Math.abs(z - m.z) > 40) continue
        const [u, v] = aLaMina(m, x, z); if(v < 0.4 && v > -36 && m.at(u, 1, v) < 0.16) return m.y + (v > -0.3 ? 0.012 : 0)
    }
    return null
}
export const explanadas = () => MINAS.flatMap(m => [{ ...alMundo(m, 0, 5), r: 11.5 }, { ...alMundo(m, 0, -3), r: 7 }])
