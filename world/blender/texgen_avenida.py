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

# ───────────────────────── Avenida ─────────────────────────
def setts(name='setts', rows=8, cols=6, seed=501):
    """Adoquines a rompejuntas, con cantos redondeados, tono por piedra y musgo en las juntas. Tileable."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    X = (xx + (fbm(N, 3.0, seed + 1) - 0.5) * 34) % N
    Y = (yy + (fbm(N, 3.0, seed + 2) - 0.5) * 34) % N
    rh = N / rows; row = np.minimum((Y // rh).astype(int), rows - 1); ly = Y - row * rh
    dx = np.zeros((N, N), np.float32); sid = np.zeros((N, N), int)
    for r in range(rows):
        w = rng.uniform(0.75, 1.3, cols); e = np.concatenate([[0], np.cumsum(w / w.sum() * N)])
        m = row == r; x = (X[m] + rng.uniform(0, N)) % N
        k = np.clip(np.searchsorted(e, x, side='right') - 1, 0, cols - 1)
        dx[m] = np.minimum(x - e[k], e[k + 1] - x); sid[m] = r * cols + k
    dy = np.minimum(ly, rh - ly)
    R, g = 30.0, 5.0                                    # radio de canto y media junta (px)
    qx = np.maximum(R - (dx - g), 0); qy = np.maximum(R - (dy - g), 0)
    d = R - np.sqrt(qx ** 2 + qy ** 2)                  # distancia interior al borde redondeado
    stone = smoothstep(-1.5, 4, d); dome = np.sqrt(np.clip(d / R, 0, 1))
    rnd = rng.random(rows * cols)[sid]; warm = rng.random(rows * cols)[sid][..., None]
    n1 = fbm(N, 2.2, seed + 3); n2 = fbm(N, 1.4, seed + 4)
    alb = ramp(0.18 + 0.5 * rnd + 0.3 * (n1 - 0.5) + 0.25 * (n2 - 0.5), [(0, '#4b4741'), (0.4, '#77716a'), (0.75, '#9c9488'), (1, '#bdb4a4')])
    alb *= 1 + (warm - 0.5) * np.array([0.22, 0.04, -0.2], np.float32)
    alb *= (0.72 + 0.28 * dome)[..., None]
    joint = ramp(n2, [(0, '#241f18'), (1, '#4d4332')])
    moss = (smoothstep(0.5, 0.68, fbm(N, 2.4, seed + 5)) * (1 - 0.75 * dome))[..., None]
    alb = alb * stone[..., None] + joint * (1 - stone[..., None])
    alb = alb * (1 - 0.7 * moss) + hexrgb('#4c5a26') * (0.7 + 0.6 * n2[..., None]) * 0.7 * moss
    h = dome * (0.8 + 0.2 * rnd) * stone + 0.10 * n1 + 0.05 * n2
    save(name, alb, h, np.clip(0.92 - 0.26 * dome * stone + 0.12 * n2, 0, 1), nstrength=5)

def mottled(name, palette, seed, moss=0.0, cracks=0.0, layers=0.0, rough=0.88, nstrength=4.0):
    """Material mineral continuo (sillar, pizarra, barro cocido). La variación lenta da un tono distinto a cada
    pieza cuando se le asigna un desplazamiento UV aleatorio."""
    big = fbm(N, 3.4, seed); mid = fbm(N, 2.1, seed + 1); fine = fbm(N, 1.3, seed + 2)
    t = 0.5 + 1.1 * (big - 0.5) + 0.35 * (mid - 0.5) + 0.3 * (fine - 0.5)
    h = 0.35 * mid + 0.12 * fine
    if layers:
        s = fbm(N, 2.2, seed + 3, stretch=(1, 5)); h = h + layers * s; t = t + 0.3 * layers * (s - 0.5)
    alb = ramp(t, palette) * (0.86 + 0.28 * fine)[..., None]
    if cracks:
        c = smoothstep(0.955, 0.995, ridged(fbm(N, 2.6, seed + 4))) * cracks
        alb *= (1 - 0.55 * c)[..., None]; h = h - 0.3 * c
    if moss:
        m = (smoothstep(0.56, 0.74, fbm(N, 2.3, seed + 5)) * moss)[..., None]
        alb = alb * (1 - m) + hexrgb('#56632d') * (0.7 + 0.6 * fine[..., None]) * m
    save(name, alb, h, np.clip(rough + 0.16 * (fine - 0.5), 0, 1), nstrength=nstrength)

def plaster(name, palette, seed):
    """Revoco a la cal: llana, humedad y fisuras finas."""
    big = fbm(N, 3.2, seed); trowel = fbm(N, 2.6, seed + 1, stretch=(3, 1)); fine = fbm(N, 1.6, seed + 2)
    crack = smoothstep(0.975, 0.998, ridged(fbm(N, 2.9, seed + 3))) * smoothstep(0.45, 0.6, big)
    alb = ramp(0.5 + 0.9 * (big - 0.5) + 0.5 * (trowel - 0.5) + 0.12 * (fine - 0.5), palette)
    alb *= (1 - 0.4 * crack)[..., None]
    save(name, alb, 0.5 * trowel + 0.05 * fine - 0.12 * crack, np.clip(0.9 + 0.1 * (fine - 0.5), 0, 1), nstrength=3.5)

def timber(name, tone, seed, paint=None, worn=0.5):
    """Madera maciza sin juntas (veta a lo largo de V): vigas, tablas sueltas. `paint` = pintura desconchada."""
    g = fbm(N, 2.4, seed, stretch=(1, 16)); f = fbm(N, 1.5, seed + 1, stretch=(1, 9)); warp = fbm(N, 3.3, seed + 2, stretch=(1, 3))
    big = fbm(N, 3.2, seed + 3, stretch=(1, 2))
    rings = 0.5 + 0.5 * np.sin((np.arange(N)[None, :] / N * 9 + warp * 5 + g) * 2 * np.pi)
    split = smoothstep(0.95, 0.99, ridged(fbm(N, 2.5, seed + 4, stretch=(1, 24))))
    t = 0.5 + 0.8 * (big - 0.5) + 0.7 * (g - 0.5) + 0.22 * (rings - 0.5) + 0.25 * (f - 0.5)
    alb = ramp(t, [(0, tone[0]), (0.5, tone[1]), (1, tone[2])]) * (1 - 0.6 * split)[..., None]
    h = 0.4 * g + 0.12 * rings + 0.12 * f - 0.35 * split; rough = 0.82 + 0.14 * (f - 0.5)
    if paint:
        chip = fbm(N, 2.0, seed + 5, stretch=(1, 5)) * 0.65 + g * 0.35
        lo = np.quantile(chip, 1 - 0.16 * worn * 2)
        p = 1 - smoothstep(lo, lo + 0.02, chip); p = p * (1 - 0.8 * split)
        col = hexrgb(paint) * (0.82 + 0.3 * big + 0.12 * (g - 0.5))[..., None]
        alb = alb * (1 - p[..., None]) + col * p[..., None]
        h = h * (1 - 0.6 * p) + 0.22 * p; rough = rough * (1 - p) + 0.62 * p
    save(name, alb, h, np.clip(rough, 0, 1), nstrength=4.5)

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
        # avenida
        'setts': setts,
        'flag': lambda: mottled('flag', [(0, '#5f5a50'), (0.5, '#8f887a'), (1, '#b9b09d')], 511, moss=0.35, cracks=0.8),
        'masonry': lambda: mottled('masonry', [(0, '#5c5348'), (0.35, '#887c6b'), (0.65, '#a99a83'), (1, '#c9bba2')], 521, moss=0.25, cracks=0.4, nstrength=6),
        'slate': lambda: mottled('slate', [(0, '#2f343b'), (0.4, '#4a525b'), (0.7, '#66707a'), (1, '#8a8f90')], 531, moss=0.25, layers=0.5, rough=0.7),
        'clay': lambda: mottled('clay', [(0, '#6b2f1c'), (0.35, '#9c4a2b'), (0.65, '#bd6a40'), (1, '#d79a6a')], 541, moss=0.22),
        'plaster_cream': lambda: plaster('plaster_cream', [(0, '#b8a27a'), (0.5, '#dcc9a0'), (1, '#eee0bf')], 551),
        'plaster_ochre': lambda: plaster('plaster_ochre', [(0, '#9a6430'), (0.5, '#c98f4e'), (1, '#dfae70')], 561),
        'plaster_white': lambda: plaster('plaster_white', [(0, '#b9b09f'), (0.5, '#ddd6c6'), (1, '#f0ebde')], 571),
        'timber': lambda: timber('timber', ('#5a3819', '#94643a', '#c59a66'), 581),
        'timber_dark': lambda: timber('timber_dark', ('#22140b', '#46301f', '#6f5138'), 591),
        'timber_grey': lambda: timber('timber_grey', ('#56504a', '#8b8478', '#b9b1a2'), 601),
        'paint_blue': lambda: timber('paint_blue', ('#5a4a3a', '#8a755c', '#b09a7c'), 611, '#3f6b86'),
        'paint_green': lambda: timber('paint_green', ('#5a4a3a', '#8a755c', '#b09a7c'), 621, '#4f7050'),
        'paint_red': lambda: timber('paint_red', ('#5a4a3a', '#8a755c', '#b09a7c'), 631, '#8e3528'),
        'paint_cream': lambda: timber('paint_cream', ('#5a4a3a', '#8a755c', '#b09a7c'), 641, '#e0d2b0'),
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
