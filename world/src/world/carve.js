import * as THREE from 'three/webgpu'

// Recorta de una malla lo que cae dentro de unas cajas (huecos de puertas y ventanas, interior de la habitación).
// groups: [{ toHouse: Matrix4 (de la malla al espacio de la casa), boxes: [{ min, max, keep }] }]
// Con keep, lo recortado se devuelve aparte: así sale la hoja de la puerta con sus herrajes.
export function carve(source, groups)
{
    const names = Object.keys(source.attributes), size = {}, data = {}, count = source.attributes.position.count
    let n = count, capacity = count + 4096
    for(const k of names)
    {
        const a = source.attributes[k], s = size[k] = a.itemSize, out = data[k] = new Float32Array(capacity * s)
        const plain = !a.isInterleavedBufferAttribute && a.array instanceof Float32Array
        if(plain) out.set(a.array.subarray(0, count * s)); else for(let i = 0; i < count; i++) for(let c = 0; c < s; c++) out[i * s + c] = a.getComponent(i, c)
    }
    let place = new Float32Array(capacity * 3)
    const grow = () =>
    {
        capacity = Math.ceil(capacity * 1.6)
        for(const k of names) { const b = new Float32Array(capacity * size[k]); b.set(data[k]); data[k] = b }
        const b = new Float32Array(capacity * 3); b.set(place); place = b
    }
    const mixed = (a, b, t) =>
    {
        if(n >= capacity) grow()
        for(const k of names) { const s = size[k], d = data[k]; for(let c = 0; c < s; c++) d[n * s + c] = d[a * s + c] + (d[b * s + c] - d[a * s + c]) * t }
        for(let c = 0; c < 3; c++) place[n * 3 + c] = place[a * 3 + c] + (place[b * 3 + c] - place[a * 3 + c]) * t
        return n++
    }
    const split = (poly, k, value, sign) =>
    {
        const inside = [], outside = []
        for(let i = 0; i < poly.length; i++)
        {
            const a = poly[i], b = poly[(i + 1) % poly.length]
            const da = (place[a * 3 + k] - value) * sign, db = (place[b * 3 + k] - value) * sign
            if(da <= 0) inside.push(a)
            if(da >= 0) outside.push(a)
            if(da * db < 0) { const m = mixed(a, b, da / (da - db)); inside.push(m); outside.push(m) }
        }
        return [inside, outside]
    }
    const fan = (poly, list) => { for(let i = 1; i < poly.length - 1; i++) list.push(poly[0], poly[i], poly[i + 1]) }

    let ids = source.index ? Array.from(source.index.array) : Array.from({ length: count }, (_, i) => i)
    const parts = []
    const v = new THREE.Vector3()
    for(const { toHouse, boxes } of groups)
    {
        const P = data.position
        for(let i = 0; i < n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(toHouse); place[i * 3] = v.x; place[i * 3 + 1] = v.y; place[i * 3 + 2] = v.z }
        const lo = [0, 1, 2].map(k => Math.min(...boxes.map(b => b.min[k]))), hi = [0, 1, 2].map(k => Math.max(...boxes.map(b => b.max[k])))
        const out = [], kept = boxes.map(() => [])
        const apart = (poly, min, max) =>
        {
            for(let k = 0; k < 3; k++)
            {
                let a = Infinity, b = -Infinity
                for(const i of poly) { const p = place[i * 3 + k]; if(p < a) a = p; if(p > b) b = p }
                if(b <= min[k] + 1e-5 || a >= max[k] - 1e-5) return true
            }
            return false
        }
        for(let t = 0; t < ids.length; t += 3)
        {
            const tri = [ids[t], ids[t + 1], ids[t + 2]]
            if(apart(tri, lo, hi)) { out.push(tri[0], tri[1], tri[2]); continue }
            let pieces = [tri]
            boxes.forEach((box, b) =>
            {
                const next = []
                for(const poly of pieces)
                {
                    if(apart(poly, box.min, box.max)) { next.push(poly); continue }
                    let rest = poly
                    for(let k = 0; k < 3 && rest.length > 2; k++) for(const [value, sign] of [[box.min[k], -1], [box.max[k], 1]])
                    {
                        if(rest.length < 3) break
                        const [inside, outside] = split(rest, k, value, sign)
                        if(outside.length > 2) next.push(outside)
                        rest = inside
                    }
                    if(rest.length > 2 && box.keep) fan(rest, kept[b])
                }
                pieces = next
            })
            for(const poly of pieces) fan(poly, out)
        }
        parts.push(kept); ids = out
    }
    const make = (index) =>
    {
        const map = new Int32Array(n).fill(-1); let used = 0
        const ix = new Uint32Array(index.length)
        for(let i = 0; i < index.length; i++) { const id = index[i]; if(map[id] < 0) map[id] = used++; ix[i] = map[id] }
        const g = new THREE.BufferGeometry()
        for(const k of names)
        {
            const s = size[k], a = new Float32Array(used * s), d = data[k]
            for(let i = 0; i < n; i++) { const to = map[i]; if(to >= 0) for(let c = 0; c < s; c++) a[to * s + c] = d[i * s + c] }
            g.setAttribute(k, new THREE.BufferAttribute(a, s))
        }
        g.setIndex(new THREE.BufferAttribute(ix, 1))
        return g
    }
    return { body: ids.length ? make(ids) : null, parts: parts.map(kept => kept.map(list => list.length ? make(list) : null)) }
}
