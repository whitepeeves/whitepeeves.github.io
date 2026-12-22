// Curva suave (Catmull-Rom) por una lista de puntos; interpola todos los componentes de cada punto
export function spline(points, step = 2.2)
{
    const out = []
    for(let i = 0; i < points.length - 1; i++)
    {
        const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)]
        const n = Math.max(1, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
        for(let k = 0; k < n; k++)
        {
            const t = k / n, t2 = t * t, t3 = t2 * t
            out.push(p1.map((_, c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3)))
        }
    }
    out.push(points[points.length - 1])
    return out
}
