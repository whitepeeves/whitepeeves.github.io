"""Texturas de interiores y de la ciudad para public/tex/m, a partir de escaneos CC0 de Poly Haven (fetch_ph.py tex …) y dibujos propios.
python3 texturas_casa.py <carpeta con las _diff/_nor/_rough> <public/tex/m>"""
import sys, os, math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
SRC, OUT = sys.argv[1:3]; rng = np.random.default_rng(7)
def load(n, s, size): im = Image.open(f'{SRC}/{n}_{s}.jpg').convert('RGB' if s != 'rough' else 'L'); return np.asarray(im.resize((size, size), Image.LANCZOS)).astype('f4') / 255
def save(a, name, q=84): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{name}.webp', quality=q, method=6)
def grey(a, mean, k=1.): L = a @ np.array([.3, .59, .11], 'f4'); L = (L / L.mean() - 1) * k + 1; return np.repeat((L * mean)[..., None], 3, -1)
# neutras: el color lo pone cada pieza
for name, src, mean, k, size in (('madera', 'fine_grained_wood', .62, .75, 512), ('tela', 'rough_linen', .82, 1.6, 512), ('terciopelo', 'velour_velvet', .72, .8, 512), ('cuero', 'brown_leather', .6, .8, 512)):
    save(grey(load(src, 'diff', size), mean, k), name + '_a'); save(load(src, 'nor', size), name + '_n', 88); save(load(src, 'rough', size // 2), name + '_r', 80)
for name, src, size, tint, sat in (('ladrillo_rojo', 'brick_wall_006', 1024, (1, 1, 1), .82), ('ladrillo_viejo', 'brick_wall_09', 1024, (1.05, .98, .95), 1), ('sillar', 'sandstone_blocks_05', 1024, (1, 1, 1), .85), ('chapa', 'worn_corrugated_iron', 1024, (1, 1, 1), .8), ('pizarra', 'grey_roof_tiles_02', 1024, (.92, .95, 1), 1),
    ('adoquin', 'cobblestone_floor_08', 1024, (.9, .9, .9), .7), ('baldosa', 'floor_tiles_06', 1024, (1, 1, 1), .9), ('hidraulico', 'patterned_terracotta_tiling', 1024, (1, 1, 1), .9), ('espiga', 'herringbone_parquet', 1024, (.92, .88, .84), .9), ('azulejo', 'long_white_tiles', 512, (1, 1, 1), 1), ('oxido', 'rusty_metal_sheet', 512, (1, 1, 1), .8), ('marmol', 'marble_01', 1024, (1, 1, 1), .5), ('factoria', 'factory_brick', 1024, (1, 1, 1), 1), ('losa', 'hexagonal_concrete_paving', 1024, (1, 1, 1), .7)):
    a = load(src, 'diff', size); L = (a @ np.array([.3, .59, .11], 'f4'))[..., None]; save((L + (a - L) * sat) * np.array(tint, 'f4'), name + '_a', 80); save(load(src, 'nor', size), name + '_n', 82); save(load(src, 'rough', size // 2), name + '_r', 78)
# papeles pintados, en grises: el tono lo da la casa
S = 512
def paper(name, draw, base=.86, ink=.62, blur=.6):
    im = Image.new('L', (S * 2, S * 2), 0); d = ImageDraw.Draw(im)
    for ox in (-S * 2, 0, S * 2):
        for oy in (-S * 2, 0, S * 2): draw(d, ox, oy)
    m = np.asarray(im.filter(ImageFilter.GaussianBlur(blur)).resize((S, S), Image.LANCZOS)).astype('f4') / 255; n = np.asarray(Image.fromarray((rng.random((S, S)) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1.2))).astype('f4') / 255 - .5; big = np.asarray(Image.fromarray((rng.random((8, 8)) * 255).astype('u1')).resize((S, S), Image.BICUBIC)).astype('f4') / 255 - .5
    save(np.repeat((base + (ink - base) * m + n * .05 + big * .035)[..., None], 3, -1), name + '_a', 82)
def leaf(d, x, y, a, l, w, f=255): c, s = math.cos(a), math.sin(a); P = [(x + c * l * t - s * w * math.sin(math.pi * t) * e, y + s * l * t + c * w * math.sin(math.pi * t) * e) for e in (1, -1) for t in (np.linspace(0, 1, 9) if e > 0 else np.linspace(1, 0, 9))]; d.polygon(P, fill=f)
def flower(d, x, y, r, a0=0):
    for k in range(5): leaf(d, x, y, a0 + k * 1.2566, r, r * .34)
    d.ellipse([x - r * .22, y - r * .22, x + r * .22, y + r * .22], fill=0)
def damask(d, ox, oy):
    for x, y in ((256, 256), (768, 768)):
        x += ox; y += oy
        for s in (-1, 1):
            for k in range(5): leaf(d, x, y + 150 - k * 62, -math.pi / 2 + s * (1.15 - k * .17), 150 - k * 20, 26 - k * 2)
            leaf(d, x + s * 26, y + 215, math.pi / 2 - s * .7, 90, 18); d.arc([x + s * 95 - 60, y - 40, x + s * 95 + 60, y + 80], 0, 360, fill=255, width=9)
        leaf(d, x, y - 80, -math.pi / 2, 150, 34); flower(d, x, y - 10, 54, .3); leaf(d, x, y + 190, math.pi / 2, 80, 20)
def sprigs(d, ox, oy):
    for i in range(4):
        for j in range(4): x, y = ox + 128 + i * 256 + (j % 2) * 128, oy + 128 + j * 256; flower(d, x, y, 36, i + j); d.line([(x, y + 30), (x + 10, y + 78)], fill=255, width=6); leaf(d, x + 6, y + 62, .5, 40, 10); leaf(d, x + 6, y + 58, 2.7, 38, 10)
def stripes(d, ox, oy):
    for i in range(4):
        x = ox + i * 256; d.rectangle([x + 20, oy, x + 92, oy + 1024], fill=150); d.rectangle([x + 4, oy, x + 9, oy + 1024], fill=255); d.rectangle([x + 103, oy, x + 108, oy + 1024], fill=255)
        for j in range(8): flower(d, x + 182, oy + 64 + j * 128 + (i % 2) * 64, 22, j)
def trellis(d, ox, oy):
    for i in range(5):
        for j in range(5): x, y = ox + i * 256, oy + j * 256; d.line([(x, y), (x + 128, y + 128), (x + 256, y)], fill=190, width=7); d.line([(x, y + 256), (x + 128, y + 128), (x + 256, y + 256)], fill=190, width=7); flower(d, x + 128, y + 128, 34, .2); flower(d, x, y, 30, .8)
for n, f in (('papel_damasco', damask), ('papel_ramitas', sprigs), ('papel_rayas', stripes), ('papel_celosia', trellis)): paper(n, f)
# colcha de retales
pal = [(.72, .28, .22), (.86, .8, .66), (.28, .38, .5), (.79, .62, .34), (.42, .5, .36), (.62, .44, .4), (.9, .86, .76), (.34, .26, .3)]; im = Image.new('RGB', (S, S)); d = ImageDraw.Draw(im); n = 8; c = S // n; col = lambda t: tuple(int(v * 255) for v in t)
for i in range(n):
    for j in range(n):
        a, b = pal[rng.integers(8)], pal[rng.integers(8)]; x, y = i * c, j * c; d.rectangle([x, y, x + c, y + c], fill=col(a)); k = (i + j) % 3
        if k == 0: d.polygon([(x, y), (x + c, y), (x, y + c)], fill=col(b))
        elif k == 1: d.polygon([(x + c // 2, y + 6), (x + c - 6, y + c // 2), (x + c // 2, y + c - 6), (x + 6, y + c // 2)], fill=col(b))
        else:
            for q in range(1, 4): d.line([(x, y + q * c // 4), (x + c, y + q * c // 4)], fill=col(b), width=5)
q = np.asarray(im).astype('f4') / 255; w = load('rough_linen', 'diff', S); w = (w @ np.array([.3, .59, .11], 'f4')); q = q * (w / w.mean())[..., None]; u = np.abs((np.arange(S) % c) - .0) / c; e = np.minimum(u, 1 - u); H = np.minimum(np.minimum(e[None], e[:, None]) * 9, 1) ** .5; save(q * (.72 + .28 * H)[..., None], 'colcha_a', 86)
gx, gy = np.gradient(H, axis=1) * 5, -np.gradient(H, axis=0) * 5; nn = np.stack([-gx, -gy, np.ones_like(H)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); save(nn * .5 + .5, 'colcha_n', 86); save(np.full((64, 64), .9), 'colcha_r')
# cuadros de mantel
g = load('gingham_check', 'diff', 512); L = g @ np.array([.3, .59, .11], 'f4'); L = (L - L.min()) / (L.max() - L.min()); save(np.array([.62, .12, .1], 'f4') * (1 - L[..., None]) + np.array([.93, .9, .83], 'f4') * L[..., None], 'mantel_a', 84)
