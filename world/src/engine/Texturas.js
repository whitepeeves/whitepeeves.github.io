// Texturas a medida del equipo: en calidad baja, las de 1024 px o más se suben a la gráfica reducidas (a la mitad, la cuarta parte de memoria).
// Se hace justo antes de la primera subida, así que vale para todo: biblioteca, modelos, luz horneada y carteles.
// Las que llevan transparencia (hojas, hierba) se quedan como están: al reducirlas en un lienzo saldrían con el borde oscuro.
const done = new WeakSet()
let probe = null
function opaque(image)
{
    probe ??= Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d', { willReadFrequently: true })
    probe.clearRect(0, 0, 32, 32); probe.drawImage(image, 0, 0, 32, 32)
    const d = probe.getImageData(0, 0, 32, 32).data; for(let i = 3; i < d.length; i += 4) if(d[i] < 250) return false
    return true
}
export function fitTextures(renderer, scale)
{
    const all = renderer._textures; if(!(scale < 1) || !all?.updateTexture) return
    const update = all.updateTexture.bind(all)
    all.updateTexture = (texture, options) =>
    {
        const source = texture.source, image = source?.data
        if(image && !done.has(source) && !texture.isRenderTargetTexture && !texture.isCompressedTexture)
        {
            const bitmap = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap
            if(bitmap || image instanceof HTMLImageElement && image.complete && image.naturalWidth)
            {
                done.add(source); const w = image.width, h = image.height
                if(Math.max(w, h) >= 1024 && opaque(image))
                {
                    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale))
                    const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, c.width, c.height)
                    source.data = c; if(bitmap) image.close()
                }
            }
        }
        return update(texture, options)
    }
}
