"""Texturas PBR procedurales y tileables: albedo + normal + rugosidad (+ atlas de hojas con alfa)."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy import ndimage
import sys, os

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tex')
N = 1024

def hexrgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], dtype=np.float32) / 255.0

def ramp(t, stops):
    """t en 0..1 -> color interpolando entre [(pos, '#hex'), ...]"""
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    pos = [s[0] for s in stops]; cols = [hexrgb(s[1]) for s in stops]
    for c in range(3):
        out[..., c] = np.interp(t, pos, [col[c] for col in cols])
    return out

def fbm(size=N, beta=2.0, seed=0, stretch=(1.0, 1.0), kmin=1.0):
    """Ruido tileable por filtrado en frecuencia. stretch>1 en un eje lo alarga (veta). Devuelve 0..1."""
    rng = np.random.default_rng(seed)
    w = rng.standard_normal((size, size))
    F = np.fft.fft2(w)
    fy = np.fft.fftfreq(size)[:, None] * size / stretch[0]
    fx = np.fft.fftfreq(size)[None, :] * size / stretch[1]
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    amp = 1.0 / np.maximum(f, kmin) ** (beta / 2)
    amp[0, 0] = 0
    n = np.real(np.fft.ifft2(F * amp))
    n = (n - n.min()) / (n.max() - n.min() + 1e-9)
    return n.astype(np.float32)

def ridged(n):
    return 1.0 - np.abs(n * 2 - 1)

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def normal_map(h, strength=4.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
    n = np.stack([-gx * strength * N / 256, gy * strength * N / 256, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5

def save(name, albedo, height, rough, nstrength=4.0, size=N):
    def to_img(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
    a = to_img(albedo); n = to_img(normal_map(height, nstrength))
    # glTF: G = rugosidad, B = metal. R = oclusión (1 = sin oclusión aquí; el AO real se hornea en Blender)
    mr = np.stack([np.ones_like(rough), rough, np.zeros_like(rough)], -1)
    m = to_img(mr)
    if size != N:
        a = a.resize((size, size), Image.LANCZOS); n = n.resize((size, size), Image.LANCZOS); m = m.resize((size, size), Image.LANCZOS)
    a.save(f'{OUT}/{name}_albedo.jpg', quality=90, subsampling=0)
    n.save(f'{OUT}/{name}_normal.jpg', quality=93, subsampling=0)
    m.resize((size // 2, size // 2), Image.LANCZOS).save(f'{OUT}/{name}_mr.jpg', quality=88)
    print('ok', name, flush=True)

def voronoi_cells(npts, seed, size=N):
    """Celdas de Voronoi tileables. Devuelve (dist al centro más cercano, dist al segundo, id) normalizados al tamaño."""
    rng = np.random.default_rng(seed)
    g_ = max(2, int(round(np.sqrt(npts))))
    gx_, gy_ = np.meshgrid(np.arange(g_), np.arange(g_))
    pts = (np.stack([gx_.ravel(), gy_.ravel()], -1) + 0.5 + rng.uniform(-0.36, 0.36, (g_ * g_, 2))) / g_
    npts = g_ * g_
    # replicar 3x3 para que sea periódico
    shifts = [(dx, dy) for dx in (-1, 0, 1) for dy in (-1, 0, 1)]
    allp = np.concatenate([pts + s for s in shifts]); ids = np.tile(np.arange(npts), 9)
    tree = cKDTree(allp)
    g = (np.arange(size) + 0.5) / size
    X, Y = np.meshgrid(g, g)
    q = np.stack([X.ravel(), Y.ravel()], -1)
    d, i = tree.query(q, k=2)
    return d[:, 0].reshape(size, size), d[:, 1].reshape(size, size), ids[i[:, 0]].reshape(size, size)

# ───────────────────────── Troncos de cabaña (lado del tronco) ─────────────────────────
def log_side():
    # horizontal = alrededor del tronco (u), vertical = a lo largo (v); la veta corre en vertical
    grain = fbm(N, 2.6, 1, stretch=(14, 1))
    fine = fbm(N, 1.6, 2, stretch=(10, 1))
    warp = fbm(N, 3.0, 3)
    x = np.arange(N)[None, :] / N
    rings = 0.5 + 0.5 * np.sin((x * 9 + warp * 2.2 + grain * 1.4) * 2 * np.pi)
    cracks = smoothstep(0.82, 0.97, ridged(fbm(N, 2.2, 4, stretch=(18, 1.2)))) * smoothstep(0.35, 0.7, fbm(N, 3, 5))
    knot = np.zeros((N, N), np.float32)
    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:N, 0:N] / N
    for _ in range(5):
        cx, cy, r = rng.random(), rng.random(), 0.02 + rng.random() * 0.03
        d = np.sqrt((((xx - cx + .5) % 1 - .5) * 1.0) ** 2 + (((yy - cy + .5) % 1 - .5) * 0.6) ** 2)
        knot = np.maximum(knot, np.clip(1 - d / (r * 1.8), 0, 1) ** 1.5 * (0.6 + 0.4 * np.sin(d / r * 14)))
    t = 0.35 + 0.35 * grain + 0.18 * rings + 0.12 * fine - 0.25 * cracks - 0.3 * knot
    alb = ramp(t, [(0.0, '#2e1809'), (0.3, '#5f3820'), (0.55, '#8f5d34'), (0.8, '#b98350'), (1.0, '#d3a06a')])
    # liquen/gris por intemperie en lo alto del relieve
    weather = smoothstep(0.6, 0.95, fbm(N, 2.4, 6))[..., None] * 0.12
    alb = alb * (1 - weather) + np.array([0.5, 0.48, 0.42], np.float32) * weather
    h = 0.45 * grain + 0.25 * rings + 0.2 * fine - 0.8 * cracks - 0.4 * knot
    rough = np.clip(0.78 + 0.18 * fine + 0.1 * cracks, 0, 1)
    save('log_side', alb, h, rough, nstrength=5)

def log_end():
    # anillos de crecimiento (extremo cortado), centrado en el cuadro
    yy, xx = np.mgrid[0:N, 0:N] / N
    cx, cy = 0.5 + 0.03, 0.5 - 0.02
    wob = fbm(N, 3.2, 11)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) + (wob - 0.5) * 0.05
    rings = 0.5 + 0.5 * np.sin(d * 150 + wob * 6)
    fine = fbm(N, 1.4, 12)
    radial = np.zeros_like(d)
    ang = np.arctan2(yy - cy, xx - cx)
    cracks = smoothstep(0.9, 0.99, np.abs(np.sin(ang * 9 + wob * 4))) * smoothstep(0.1, 0.45, d) * smoothstep(0.3, 0.6, fbm(N, 2.8, 13))
    t = 0.45 + 0.28 * rings + 0.12 * fine - 0.3 * cracks - 0.15 * smoothstep(0.38, 0.5, d)
    alb = ramp(t, [(0.0, '#4a2a14'), (0.4, '#a87444'), (0.7, '#d7ad78'), (1.0, '#ecc791')])
    h = 0.35 * rings + 0.1 * fine - 0.7 * cracks
    rough = np.clip(0.85 - 0.15 * rings, 0, 1)
    save('log_end', alb, h, rough, nstrength=3)

# ───────────────────────── Tejas ─────────────────────────
def shingles():
    rows, cols = 10, 7
    rh, cw = N / rows, N / cols
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    row = (yy // rh).astype(int)
    off = (row % 2) * cw / 2
    cx = ((xx + off) % N)
    col = (cx // cw).astype(int)
    lx = (cx % cw) / cw           # 0..1 dentro de la teja
    ly = (yy % rh) / rh           # 0..1 hacia abajo
    seed = (row * 31 + col * 17) % 97
    rnd = (np.sin(seed * 12.9898) * 43758.5453) % 1
    rnd = np.abs(rnd)
    # forma: esquinas inferiores redondeadas; cada teja cubre 1.55 filas (solape)
    cover = 1.0
    edge_x = np.minimum(lx, 1 - lx)
    bottom = ly
    rr = 0.22
    inside = np.ones_like(lx)
    corner = (edge_x < rr) & (bottom > 1 - rr * (cw / rh) * 0.8)
    dx = (rr - edge_x) / rr
    dy = (bottom - (1 - rr * (cw / rh) * 0.8)) / (rr * (cw / rh) * 0.8)
    inside = np.where(corner, (dx ** 2 + dy ** 2 < 1).astype(np.float32), 1.0)
    # relieve: la teja se levanta hacia la parte baja (escalonado) y tiene bisel en los bordes
    slope = 0.35 + 0.65 * ly
    bevel = smoothstep(0.0, 0.07, edge_x) * smoothstep(0.0, 0.12, 1 - bottom + 0.02)
    grain = fbm(N, 2.6, 21, stretch=(1, 8))
    var = fbm(N, 3.0, 22)
    h = (slope * bevel * 0.6 + grain * 0.12 + rnd * 0.1) * inside
    h = ndimage.gaussian_filter(h, 0.8, mode='wrap')
    base = 0.28 + 0.38 * rnd + 0.25 * (var - 0.5)
    alb = ramp(base, [(0.0, '#3a2a28'), (0.35, '#6a4b40'), (0.65, '#8d6552'), (1.0, '#a97d64')])
    # sombra bajo el borde de cada teja y suciedad
    shade = 0.55 + 0.45 * smoothstep(0.0, 0.5, 1 - ly) * 0 + 0.45 * bevel
    alb *= (0.62 + 0.38 * bevel)[..., None] * (0.9 + 0.2 * grain)[..., None]
    moss = smoothstep(0.62, 0.8, fbm(N, 2.8, 23))[..., None] * 0.55 * (ly[..., None] > 0.3)
    alb = alb * (1 - moss) + np.array([0.22, 0.32, 0.12], np.float32) * moss
    rough = np.clip(0.85 + 0.1 * grain - 0.15 * moss[..., 0] * 0, 0, 1)
    save('shingles', alb, h, rough, nstrength=6)

# ───────────────────────── Piedra (cimientos, chimenea) ─────────────────────────
def cobblestone(name='stone', npts=36, seed=5, palette=None, mortar='#2f2d29'):
    d1, d2, cid = voronoi_cells(npts, seed)
    edge = (d2 - d1)                                  # 0 en el borde entre piedras
    ev = smoothstep(0.0, 0.035, edge)
    dome = np.sqrt(np.clip(ev, 0, 1))
    n1 = fbm(N, 2.8, 31); n2 = fbm(N, 1.7, 32)
    rnd = np.abs((np.sin(cid * 91.7) * 43758.5453) % 1)
    h = dome * (0.7 + 0.3 * rnd) + 0.1 * n1 + 0.04 * n2
    pal = palette or [(0.0, '#4a463f'), (0.35, '#716c62'), (0.65, '#9a9486'), (1.0, '#bdb6a4')]
    base = 0.1 + 0.6 * rnd + 0.25 * (n1 - 0.5)
    alb = ramp(base, pal)
    alb *= (0.85 + 0.3 * n2)[..., None]
    alb *= (0.78 + 0.22 * dome)[..., None]
    alb = alb * ev[..., None] + hexrgb(mortar) * (1 - ev)[..., None] * (0.8 + 0.4 * n2)[..., None]
    moss = smoothstep(0.6, 0.78, fbm(N, 2.6, 33)) * (1 - dome * 0.4)
    alb = alb * (1 - 0.45 * moss[..., None]) + np.array([0.18, 0.28, 0.1], np.float32) * 0.45 * moss[..., None]
    rough = np.clip(0.88 - 0.18 * dome + 0.1 * n2, 0, 1)
    save(name, alb, h, rough, nstrength=7)

# ───────────────────────── Tablones (porche, puerta, banco) ─────────────────────────
def planks(name='planks', tone=('#4a2e17', '#8e5e35', '#c79761'), n=6, seed=41, worn=0.0):
    pw = N / n
    xx = np.arange(N)[None, :].astype(np.float32); yy = np.arange(N)[:, None].astype(np.float32)
    idx = (xx // pw).astype(int) * np.ones((N, 1), int)
    lx = (xx % pw) / pw
    rnd = np.abs((np.sin(idx * 12.9898 + seed) * 43758.5453) % 1)
    grain = fbm(N, 2.5, seed, stretch=(1, 14))
    # veta ondulada distinta por tablón
    warp = fbm(N, 3.2, seed + 1)
    rings = 0.5 + 0.5 * np.sin(((lx + rnd) * 5 + warp * 3 + grain * 1.5) * 2 * np.pi)
    fine = fbm(N, 1.5, seed + 2, stretch=(1, 6))
    gap = smoothstep(0.0, 0.03, lx) * smoothstep(0.0, 0.03, 1 - lx)
    # juntas transversales alternas
    cutY = ((yy / N * 2 + rnd * 1.7) % 1)
    cut = smoothstep(0.0, 0.012, cutY) * smoothstep(0.0, 0.012, 1 - cutY)
    t = 0.3 + 0.3 * grain + 0.22 * rings + 0.12 * fine + 0.25 * (rnd - 0.5)
    alb = ramp(t, [(0.0, tone[0]), (0.5, tone[1]), (1.0, tone[2])])
    alb *= (0.25 + 0.75 * gap * cut)[..., None]
    if worn:
        w = smoothstep(0.5, 0.85, fbm(N, 2.3, seed + 3))[..., None] * worn
        alb = alb * (1 - w) + np.array([0.55, 0.53, 0.5], np.float32) * w
    h = (0.3 * grain + 0.15 * rings + 0.1 * fine) * gap * cut - 0.5 * (1 - gap * cut)
    rough = np.clip(0.8 + 0.15 * fine, 0, 1)
    save(name, alb, h, rough, nstrength=5)

# ───────────────────────── Cortezas ─────────────────────────
def bark_oak():
    n1 = fbm(N, 2.3, 51, stretch=(1, 7)); n2 = fbm(N, 2.0, 52, stretch=(1, 3))
    ridge = ridged(fbm(N, 2.2, 53, stretch=(1, 9))) ** 1.4
    plates = smoothstep(0.25, 0.8, ridge * 0.8 + n2 * 0.3)
    h = plates * 0.8 + 0.2 * n1
    alb = ramp(0.2 + 0.55 * plates + 0.2 * n1, [(0, '#1c1510'), (0.4, '#3d2e22'), (0.75, '#6b5642'), (1, '#8a7560')])
    lichen = smoothstep(0.66, 0.8, fbm(N, 2.7, 54))[..., None] * 0.35
    alb = alb * (1 - lichen) + np.array([0.45, 0.5, 0.3], np.float32) * lichen
    save('bark_oak', alb, h, np.clip(0.9 - 0.1 * plates, 0, 1), nstrength=9)

def bark_birch():
    n = fbm(N, 2.4, 61, stretch=(1, 4))
    base = 0.82 + 0.1 * n
    alb = np.stack([base, base * 0.985, base * 0.95], -1)
    # lenticelas: rayas oscuras horizontales, y placas de corteza que se despegan
    rng = np.random.default_rng(62)
    mark = np.zeros((N, N), np.float32)
    for _ in range(170):
        x, y = rng.integers(0, N), rng.integers(0, N)
        w, hh = rng.integers(40, 260), rng.integers(3, 12)
        m = np.zeros((N, N), np.float32); m[y:y + hh, x:x + w] = 1
        mark = np.maximum(mark, np.roll(np.roll(m, 0, 0), 0, 1))
    mark = ndimage.gaussian_filter(mark, 1.6, mode='wrap')
    mark = np.clip(mark * 1.6 * (0.5 + fbm(N, 2.4, 63)), 0, 1)
    alb = alb * (1 - 0.88 * mark[..., None]) + np.array([0.05, 0.045, 0.04], np.float32) * 0.88 * mark[..., None]
    patches = smoothstep(0.7, 0.8, fbm(N, 2.8, 64, stretch=(2, 1)))[..., None] * 0.4
    alb = alb * (1 - patches) + np.array([0.52, 0.42, 0.33], np.float32) * patches
    h = 0.15 * n + 0.6 * mark + 0.2 * patches[..., 0]
    save('bark_birch', alb, h, np.clip(0.7 + 0.2 * n, 0, 1), nstrength=6)

def bark_cherry():
    n1 = fbm(N, 2.2, 71, stretch=(1, 6)); n2 = fbm(N, 2.6, 72)
    rng = np.random.default_rng(73)
    len_ = np.zeros((N, N), np.float32)
    for _ in range(120):
        x, y = rng.integers(0, N), rng.integers(0, N)
        w, hh = rng.integers(60, 300), rng.integers(4, 10)
        len_[y:y + hh, x:x + w] = 1
    len_ = ndimage.gaussian_filter(len_, 1.5, mode='wrap')
    alb = ramp(0.25 + 0.45 * n1 + 0.2 * n2, [(0, '#2a1612'), (0.4, '#5a3226'), (0.75, '#7d4b3a'), (1, '#9a6850')])
    alb = alb * (1 - 0.5 * len_[..., None]) + np.array([0.7, 0.62, 0.55], np.float32) * 0.5 * len_[..., None] * 0.7
    h = 0.4 * n1 + 0.1 * n2 + 0.5 * len_
    save('bark_cherry', alb, h, np.clip(0.55 + 0.2 * n1, 0, 1), nstrength=6)

# ───────────────────────── Roca ─────────────────────────
def rock():
    s = fbm(N, 2.1, 81, stretch=(4, 1))
    strata = 0.5 + 0.5 * np.sin((np.arange(N)[:, None] / N * 14 + s * 3) * 2 * np.pi)
    cr = ridged(fbm(N, 2.4, 82))
    cracks = smoothstep(0.9, 0.985, cr)
    n = fbm(N, 1.9, 83); n2 = fbm(N, 1.3, 84)
    h = 0.5 * s + 0.2 * strata + 0.2 * n + 0.1 * n2 - 0.6 * cracks
    base = 0.25 + 0.4 * n + 0.15 * strata + 0.1 * n2 - 0.25 * cracks
    alb = ramp(base, [(0, '#2b2a28'), (0.4, '#5e5b55'), (0.7, '#8b867b'), (1, '#b3ad9f')])
    ochre = smoothstep(0.55, 0.8, fbm(N, 2.7, 85))[..., None] * 0.25
    alb = alb * (1 - ochre) + np.array([0.55, 0.42, 0.25], np.float32) * ochre
    moss = smoothstep(0.6, 0.78, fbm(N, 2.5, 86))[..., None] * 0.5
    alb = alb * (1 - moss) + np.array([0.2, 0.3, 0.1], np.float32) * moss
    save('rock', alb, h, np.clip(0.85 + 0.12 * n2 - 0.15 * cracks, 0, 1), nstrength=7)

# ───────────────────────── Hojas (atlas RGBA con alfa) ─────────────────────────
def leaf_atlas(name, seed, colors, shape='oval', blossom=None, count=520, size=1024):
    SS = 2
    S = size * SS
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    rng = np.random.default_rng(seed)
    def leaf(cx, cy, L, W, ang, col, hl):
        t = np.linspace(0, 1, 18)
        if shape == 'oval':
            half = np.sin(np.pi * t) ** 0.75 * W / 2
        elif shape == 'heart':
            half = (np.sin(np.pi * t ** 0.8)) * W / 2 * (1 - 0.35 * t)
        else:
            half = np.sin(np.pi * t) ** 0.6 * W / 2 * (1 + 0.18 * np.sin(t * 12))
        pts_l = [(t_ * L, -h) for t_, h in zip(t, half)]
        pts_r = [(t_ * L, h) for t_, h in zip(t[::-1], half[::-1])]
        pts = pts_l + pts_r
        ca, sa = np.cos(ang), np.sin(ang)
        poly = [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]
        d = ImageDraw.Draw(img)
        d.polygon(poly, fill=tuple(col) + (255,))
        # nervio central y reflejo
        x0, y0 = cx, cy; x1, y1 = cx + L * ca, cy + L * sa
        d.line([(x0, y0), (x1, y1)], fill=tuple(hl) + (255,), width=max(1, int(L * 0.045)))
    cols = [np.array(hexrgb(c) * 255, int) for c in colors]
    for i in range(count):
        # los últimos se dibujan más arriba: variar tonos de fondo a frente
        depth = i / count
        base = cols[rng.integers(0, len(cols))]
        shade = 0.6 + 0.55 * depth + rng.normal(0, 0.05)
        col = np.clip(base * shade, 0, 255).astype(int)
        hl = np.clip(col * 1.25 + 14, 0, 255).astype(int)
        L = (0.075 + rng.random() * 0.05) * S
        W = L * (0.42 + rng.random() * 0.12)
        # concentrar hojas dentro de una elipse suave
        r = np.sqrt(rng.random()) * 0.47
        a = rng.random() * 2 * np.pi
        cx = S / 2 + np.cos(a) * r * S; cy = S / 2 + np.sin(a) * r * S * 0.95
        leaf(cx, cy, L, W, rng.random() * 2 * np.pi, col, hl)
    if blossom:
        bc = [np.array(hexrgb(c) * 255, int) for c in blossom]
        d = ImageDraw.Draw(img)
        for i in range(int(count * 0.55)):
            r = np.sqrt(rng.random()) * 0.46; a = rng.random() * 2 * np.pi
            cx = S / 2 + np.cos(a) * r * S; cy = S / 2 + np.sin(a) * r * S * 0.95
            R = (0.022 + rng.random() * 0.012) * S
            col = tuple(np.clip(bc[rng.integers(0, len(bc))] * (0.85 + rng.random() * 0.25), 0, 255).astype(int))
            for k in range(5):
                aa = k * 2 * np.pi / 5 + rng.random()
                px, py = cx + np.cos(aa) * R * 0.7, cy + np.sin(aa) * R * 0.7
                d.ellipse([px - R * 0.62, py - R * 0.62, px + R * 0.62, py + R * 0.62], fill=col + (255,))
            d.ellipse([cx - R * 0.28, cy - R * 0.28, cx + R * 0.28, cy + R * 0.28], fill=(240, 205, 90, 255))
    img = img.resize((size, size), Image.LANCZOS)
    # sombreado: oscurecer hacia el borde del racimo para dar volumen
    arr = np.asarray(img).astype(np.float32) / 255
    yy, xx = np.mgrid[0:size, 0:size] / size
    rad = np.sqrt((xx - .5) ** 2 + (yy - .5) ** 2) * 2
    arr[..., :3] *= (1.0 - 0.28 * smoothstep(0.35, 1.0, rad))[..., None]
    # el color de los píxeles transparentes se extiende para evitar halos al filtrar
    rgb = arr[..., :3].copy(); a = arr[..., 3]
    for _ in range(6):
        blurred = ndimage.uniform_filter(rgb * a[..., None], size=(5, 5, 1)) / (ndimage.uniform_filter(a, size=5)[..., None] + 1e-4)
        rgb = np.where(a[..., None] > 0.01, rgb, blurred)
        a = np.maximum(a, (ndimage.uniform_filter(a, size=5) > 0.01).astype(np.float32) * 0.0)
    out = np.concatenate([np.clip(rgb, 0, 1), arr[..., 3:4]], -1)
    Image.fromarray((out * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.png', optimize=False)
    print('ok', name, flush=True)

# ───────────────────────── Estación y tren ─────────────────────────
def save_metal(name, albedo, height, rough, metal, nstrength):
    """Como save(), pero con canal metálico (B) en el mapa _mr."""
    save(name, albedo, height, rough, nstrength)
    mr = np.stack([np.ones_like(rough), np.clip(rough, 0, 1), np.clip(metal, 0, 1)], -1)
    Image.fromarray((mr * 255).astype(np.uint8)).resize((N // 2, N // 2), Image.LANCZOS).save(f'{OUT}/{name}_mr.jpg', quality=90)

def norm01(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)

def brick():
    """Ladrillo macizo hecho a mano: 4 x 12 piezas por baldosa (0,96 m), cantos irregulares y junta de cal."""
    rows, cols = 12, 4
    bh, bw = N / rows, N / cols
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    wx = (fbm(N, 3.2, 401) - .5) * 9; wy = (fbm(N, 3.2, 402) - .5) * 9
    Y = (yy + wy) % N; row = (Y // bh).astype(int) % rows
    X = (xx + wx + (row % 2) * bw / 2) % N; col = (X // bw).astype(int) % cols
    lx = X % bw; ly = Y % bh
    rng = np.random.default_rng(403)
    tone = rng.random((rows, cols))[row, col].astype(np.float32); lift = rng.random((rows, cols))[row, col].astype(np.float32)
    hue = rng.random((rows, cols))[row, col].astype(np.float32)
    ex = np.minimum(lx, bw - lx); ey = np.minimum(ly, bh - ly)
    r = 9.0; qx = np.clip(r + 5 - ex, 0, None); qy = np.clip(r + 5 - ey, 0, None)
    d = r - np.sqrt(qx ** 2 + qy ** 2) + (fbm(N, 2.2, 404) - .5) * 7
    ev = smoothstep(-1.0, 6.0, d)
    grain = fbm(N, 1.4, 405); mid = fbm(N, 2.6, 406); pits = smoothstep(0.7, 0.82, fbm(N, 1.7, 407))
    t = 0.12 + 0.62 * tone + 0.34 * (mid - .5) + 0.16 * (grain - .5)
    alb = ramp(t, [(0, '#5d2a20'), (.3, '#84402c'), (.6, '#a35a3e'), (.85, '#b87552'), (1, '#c99470')])
    alb = alb * (1 - 0.14 * (hue > .82)[..., None]) * (1 - .3 * pits)[..., None]
    m = hexrgb('#a89d89') * (0.72 + 0.5 * fbm(N, 1.6, 408))[..., None]
    soot = smoothstep(.5, .85, fbm(N, 3.2, 409))[..., None] * .22
    alb = (alb * ev[..., None] + m * (1 - ev)[..., None]) * (1 - soot)
    h = ev * (0.62 + 0.16 * lift) + (1 - ev) * 0.14 * grain + 0.09 * mid + 0.035 * grain - 0.1 * pits * ev
    save('brick', alb, ndimage.gaussian_filter(h, .7, mode='wrap'), 0.86 + 0.1 * grain, nstrength=5)

def limestone():
    """Caliza labrada, sin juntas (cada sillar o losa es geometría): grano, poros, marcas de cincel."""
    big = fbm(N, 3.4, 411); mid = fbm(N, 2.4, 412); fine = fbm(N, 1.2, 413)
    chis = fbm(N, 1.9, 414, stretch=(1, 7))
    pores = smoothstep(.72, .84, fbm(N, 1.9, 415))
    t = .5 + .75 * (big - .5) + .3 * (mid - .5) + .16 * (fine - .5) - .3 * pores
    alb = ramp(t, [(0, '#6d6555'), (.35, '#978d79'), (.65, '#b7ad97'), (1, '#d2c9b4')])
    lichen = smoothstep(.62, .78, fbm(N, 2.7, 416))[..., None] * .3
    alb = alb * (1 - lichen) + np.array([.42, .43, .3], np.float32) * lichen
    h = .35 * mid + .16 * chis + .05 * fine - .22 * pores
    save('limestone', alb, h, .84 + .12 * fine, nstrength=4)

def teja():
    """Barro cocido de teja árabe: manchas de cocción, chorretones y liquen."""
    big = fbm(N, 3.0, 421); mid = fbm(N, 2.3, 422); fine = fbm(N, 1.2, 423); run = fbm(N, 2.2, 424, stretch=(1, 9))
    t = .5 + 1.05 * (big - .5) + .3 * (mid - .5) + .25 * (run - .5) + .1 * (fine - .5)
    alb = ramp(t, [(0, '#5b2f22'), (.25, '#8a4830'), (.5, '#ad6342'), (.75, '#c58358'), (1, '#d9a77b')])
    dark = smoothstep(.56, .8, fbm(N, 2.6, 425))[..., None] * .5
    alb = alb * (1 - dark) + np.array([.17, .15, .13], np.float32) * dark
    li = smoothstep(.64, .74, fbm(N, 2.2, 426))[..., None] * .55
    alb = alb * (1 - li) + np.array([.55, .55, .38], np.float32) * li
    save('teja', alb, .3 * mid + .1 * run + .06 * fine + .12 * li[..., 0], .85 + .1 * fine, nstrength=4)

def wood(name='wood', painted=False, seed=431):
    """Madera sin juntas, veta a lo largo de V. painted=True: gris claro casi blanco, para teñir con el color del material."""
    warp = fbm(N, 3.6, seed); grain = fbm(N, 2.0, seed + 1, stretch=(1, 22)); fine = fbm(N, 1.3, seed + 2, stretch=(1, 30))
    x = np.arange(N)[None, :] / N
    rings = .5 + .5 * np.sin((x * 11 + warp * 5 + grain * .8) * 2 * np.pi)
    if painted:
        chips = smoothstep(.74, .8, fbm(N, 2.0, seed + 3, stretch=(1, 4)))
        dirt = fbm(N, 2.8, seed + 4)
        v = .93 - .12 * (1 - grain) - .1 * dirt
        alb = np.stack([v, v * .99, v * .965], -1) * (1 - .45 * chips)[..., None]
        save(name, alb, .22 * grain + .08 * rings + .06 * fine - .12 * chips, .5 + .18 * dirt + .25 * chips, nstrength=3)
        return
    t = .46 + .5 * (grain - .5) + .2 * (rings - .5) + .22 * (fine - .5) + .25 * (warp - .5)
    alb = ramp(t, [(0, '#3f2614'), (.35, '#7a5232'), (.65, '#a87a4e'), (1, '#cfa574')])
    save(name, alb, .3 * grain + .12 * rings + .12 * fine, .62 + .25 * fine, nstrength=3)

def paint():
    """Chapa pintada, casi blanca para teñir: ondulación leve, hollín suave y roces."""
    big = fbm(N, 3.4, 451); mid = fbm(N, 2.4, 452); fine = fbm(N, 1.1, 453); run = fbm(N, 2.6, 454, stretch=(1, 12))
    v = .97 - .1 * smoothstep(.4, .95, big) - .1 * run - .04 * fine
    alb = np.stack([v, v * .985, v * .96], -1)
    save('paint', alb, .22 * big + .035 * mid, .3 + .26 * mid + .12 * run, nstrength=1.6)

def steel():
    """Metal desnudo (metal = 1), casi blanco para teñir: acero, latón o cobre."""
    big = fbm(N, 3.0, 461); mid = fbm(N, 2.0, 462); br = fbm(N, 1.3, 463, stretch=(1, 26))
    v = .95 - .13 * smoothstep(.4, .95, big) - .1 * mid
    alb = np.stack([v, v * .98, v * .95], -1)
    save_metal('steel', alb, .12 * mid + .05 * br, .2 + .3 * mid + .16 * br, np.ones((N, N), np.float32), 1.6)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    which = sys.argv[1:] or ['all']
    jobs = {
        'log_side': log_side, 'log_end': log_end, 'shingles': shingles,
        'stone': lambda: cobblestone('stone'),
        'stone_chimney': lambda: cobblestone('stone_chimney', npts=20, seed=9, palette=[(0.0, '#5a4a3e'), (0.4, '#86705e'), (0.7, '#a89480'), (1.0, '#c9b9a2')]),
        'planks': planks, 'planks_dark': lambda: planks('planks_dark', ('#24150b', '#4a2f1b', '#6d4a2e'), 5, 55, 0.2),
        'door': lambda: planks('door', ('#3a0f0b', '#6e2018', '#9a3a2a'), 4, 66),
        'bark_oak': bark_oak, 'bark_birch': bark_birch, 'bark_cherry': bark_cherry, 'rock': rock,
        'brick': brick, 'limestone': limestone, 'teja': teja, 'wood': wood,
        'paintwood': lambda: wood('paintwood', True, 441), 'paint': paint, 'steel': steel,
        'leaves_oak': lambda: leaf_atlas('leaves_oak', 91, ['#2f5a1e', '#3f7424', '#59892d', '#7da23a'], 'lobed'),
        'leaves_birch': lambda: leaf_atlas('leaves_birch', 92, ['#5f8a27', '#7aa233', '#9dbb44', '#b6cc55'], 'heart', count=640),
        'leaves_cherry': lambda: leaf_atlas('leaves_cherry', 93, ['#4c7d2b', '#5f9333'], 'oval', blossom=['#f7b6c8', '#ee8fae', '#fbd0dc', '#e777a0'], count=300),
    }
    for k, f in jobs.items():
        if 'all' in which or k in which: f()

def dirt():
    n1 = fbm(N, 2.6, 201); n2 = fbm(N, 1.5, 202); n3 = fbm(N, 3.2, 203)
    base = 0.45 + 0.3 * (n1 - 0.5) + 0.25 * (n2 - 0.5) + 0.3 * (n3 - 0.5)
    alb = ramp(base, [(0, '#5c4630'), (0.4, '#8a6f4e'), (0.6, '#a68a64'), (1, '#c4ab83')])
    h = 0.25 * n1 + 0.12 * n2
    rng = np.random.default_rng(204)
    yy, xx = np.mgrid[0:N, 0:N]
    for _ in range(520):
        cx, cy = rng.integers(0, N), rng.integers(0, N)
        rx = rng.uniform(4, 17) if rng.random() > 0.05 else rng.uniform(18, 34); ry = rx * rng.uniform(0.6, 1.0)
        R = int(rx * 1.6) + 2
        ys = np.arange(cy - R, cy + R); xs = np.arange(cx - R, cx + R)
        gy, gx = np.meshgrid(ys - cy, xs - cx, indexing='ij')
        d = (gx / rx) ** 2 + (gy / ry) ** 2
        iy, ix = np.meshgrid(ys % N, xs % N, indexing='ij')
        inside = d < 1
        shade = rng.uniform(0.35, 0.85)
        col = ramp(np.array(shade), [(0, '#4e4438'), (0.5, '#8d8170'), (1, '#c2b8a4')])
        dome = np.sqrt(np.clip(1 - d, 0, 1))
        # sombra de contacto alrededor de la piedra
        halo = (d >= 1) & (d < 2.0)
        alb[iy[halo], ix[halo]] *= 0.9
        alb[iy[inside], ix[inside]] = col * (0.75 + 0.35 * dome[inside])[:, None]
        h[iy[inside], ix[inside]] = 0.3 + 0.45 * dome[inside]
    save('dirt', alb, h, np.clip(0.92 - 0.1 * n2, 0, 1), nstrength=4)

if __name__ == '__main__' and (len(sys.argv) == 1 or 'dirt' in sys.argv):
    dirt()
