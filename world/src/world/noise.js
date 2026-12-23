// Ruido de valor y sus sumas, para repartir bosques y levantar montañas.
export function valueNoise(seed)
{
    const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n) }
    return (x, y) =>
    {
        const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy
        const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy)
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
    }
}
export function fbm(noise, x, y, octaves = 4)
{
    let sum = 0, amp = 0.5, total = 0
    for(let i = 0; i < octaves; i++)
    {
        sum += noise(x, y) * amp; total += amp
        x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5
    }
    return sum / total
}
