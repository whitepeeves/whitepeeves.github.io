// El mapa es grande: lo que está lejos de la cámara no se dibuja (o se cambia por una silueta).
export function cells(items, size)
{
    const map = new Map()
    for(const it of items)
    {
        const key = Math.floor(it.x / size) + ',' + Math.floor(it.z / size)
        if(!map.has(key)) map.set(key, [])
        map.get(key).push(it)
    }
    return [...map.values()]
}

const chunks = []
// objects visibles hasta `distance` metros; `far` (opcional) se muestra a partir de ahí
export function cull(items, objects, distance, far = null)
{
    const x = items.reduce((s, i) => s + i.x, 0) / items.length
    const z = items.reduce((s, i) => s + i.z, 0) / items.length
    const radius = Math.max(...items.map(i => Math.hypot(i.x - x, i.z - z)))
    chunks.push({ x, z, limit: distance + radius, objects, far })
}
export function updateChunks(position)
{
    for(const c of chunks)
    {
        const near = Math.hypot(position.x - c.x, position.z - c.z) < c.limit
        for(const o of c.objects) o.visible = near
        if(c.far) c.far.visible = !near
    }
}
