"""Texturas de suelo (sendero y bosque): tierra, grava, hojas caídas, musgo y briznas secas. Repetibles sin costuras."""
import os, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'tex'); os.makedirs(OUT, exist_ok=True)
N = 1024
rng = np.random.default_rng(11)

def fbm(beta, seed):
    r = np.random.default_rng(seed)
    f = np.fft.fftfreq(N); k = np.sqrt(f[None, :] ** 2 + f[:, None] ** 2); k[0, 0] = 1
    s = np.fft.ifft2(np.fft.fft2(r.standard_normal((N, N))) / k ** (beta / 2)).real
    return ((s - s.min()) / (s.max() - s.min())).astype(np.float32)
def bgr(h): return np.array([int(h[i:i+2], 16) for i in (5, 3, 1)], np.float32) / 255
def ramp(t, cols):
    x = np.linspace(0, 1, len(cols)); c = np.array([bgr(v) for v in cols])
    return np.dstack([np.interp(t, x, c[:, i]) for i in range(3)]).astype(np.float32)

def stamp(alb, h, pts, color, height, shadow=0.35):
    """dibuja un polígono con sombra de contacto, repetido en los bordes"""
    ox0, oy0 = pts.min(0); ox1, oy1 = pts.max(0)
    for dx in ((0, N) if ox0 < 0 else (0, -N) if ox1 >= N else (0,)):
        for dy in ((0, N) if oy0 < 0 else (0, -N) if oy1 >= N else (0,)):
            p = pts + (dx, dy)
            x0, y0 = np.maximum(p.min(0).astype(int) - 8, 0); x1, y1 = np.minimum(p.max(0).astype(int) + 9, N)
            if x1 <= x0 or y1 <= y0: continue
            q = ((p - (x0, y0)) * 16).astype(np.int32)
            m = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillPoly(m, [q], 255, cv2.LINE_AA, 4)
            m = m.astype(np.float32) / 255
            sh = cv2.GaussianBlur(np.roll(m, (3, 3), (0, 1)), (0, 0), 2.2) * (1 - m)
            a = alb[y0:y1, x0:x1]; a *= (1 - shadow * sh)[..., None]
            a += m[..., None] * (color - a)
            dome = cv2.distanceTransform((m > 0.5).astype(np.uint8), cv2.DIST_L2, 3)
            dome = np.sqrt(np.clip(dome / max(dome.max(), 1), 0, 1))
            hh = h[y0:y1, x0:x1]; hh += m * (hh * 0.3 + height * (0.35 + 0.65 * dome) - hh)

def poly(cx, cy, rx, ry, ang, n=11, jit=0.18):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False); r = 1 + rng.uniform(-jit, jit, n)
    p = np.stack([np.cos(a) * rx * r, np.sin(a) * ry * r], 1)
    c, s = np.cos(ang), np.sin(ang)
    return p @ np.array([[c, s], [-s, c]]) + (cx, cy)
def leaf(cx, cy, L, ang):
    t = np.linspace(0, 1, 9); w = np.sin(t * np.pi) ** 0.8 * (1 - 0.3 * t) * L * 0.33
    p = np.concatenate([np.stack([t * L, w], 1), np.stack([t[::-1] * L, -w[::-1]], 1)]) - (L / 2, 0)
    c, s = np.cos(ang), np.sin(ang)
    return p @ np.array([[c, s], [-s, c]]) + (cx, cy), np.array([(cx - c * L / 2, cy - s * L / 2), (cx + c * L / 2, cy + s * L / 2)])
def pick(cols, v=0.15): return np.clip(bgr(cols[rng.integers(len(cols))]) * (1 + rng.uniform(-v, v)), 0, 1)
def xy(): return rng.uniform(0, N, 2)

def litter(alb, h, n, cols, size):
    for _ in range(n):
        cx, cy = xy(); col = pick(cols)
        pts, vein = leaf(cx, cy, rng.uniform(*size), rng.uniform(0, 6.3))
        stamp(alb, h, pts, col, rng.uniform(0.55, 0.75))
        if vein.min() > 1 and vein.max() < N - 2:
            cv2.line(alb, tuple(vein[0].astype(int)), tuple(vein[1].astype(int)), (col * 0.68).tolist(), 1, cv2.LINE_AA)
def blades(alb, h, n, cols, L):
    for _ in range(n):
        p = xy(); a = rng.uniform(0, 6.3); l = rng.uniform(*L); d = np.array((np.cos(a), np.sin(a)))
        mid = p + d * l / 2 + rng.uniform(-5, 5, 2)
        pts = np.array([p, mid, p + d * l], np.int32)
        col = pick(cols)
        cv2.polylines(alb, [pts + 2], False, (col * 0.45).tolist(), 2, cv2.LINE_AA)
        cv2.polylines(alb, [pts], False, col.tolist(), int(rng.integers(1, 3)), cv2.LINE_AA)
        cv2.polylines(h, [pts], False, 0.62, 2)
def pebbles(alb, h, n, size, cols):
    for _ in range(n):
        cx, cy = xy(); r = rng.uniform(*size) * (1 if rng.random() < 0.93 else 2.2)
        col = pick(cols, 0.2)
        stamp(alb, h, poly(cx, cy, r, r * rng.uniform(0.6, 0.95), rng.uniform(0, 3.1)), col, 0.5 + min(r, 18) / 40, 0.45)
        for _ in range(int(r / 2)):
            q = (cx + rng.uniform(-r, r) * 0.6, cy + rng.uniform(-r, r) * 0.45)
            cv2.circle(alb, (int(q[0]), int(q[1])), 1, (col * rng.uniform(0.7, 1.25)).tolist(), -1)

def save(name, alb, h, strength):
    detail = fbm(0.6, 99) - 0.5
    alb = np.clip(alb * (1 + detail[..., None] * 0.28), 0, 1)
    h = cv2.GaussianBlur(h, (0, 0), 0.8) + detail * 0.08
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    cv2.imwrite(os.path.join(OUT, f'{name}_albedo.jpg'), (alb * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88])
    cv2.imwrite(os.path.join(OUT, f'{name}_normal.jpg'), (n[..., ::-1] * 127.5 + 127.5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])

def soil(cols, seed):
    big, mid = fbm(2.6, seed), fbm(1.5, seed + 1)
    t = np.clip(big * 0.55 + mid * 0.6 - 0.08, 0, 1)
    return ramp(t, cols), (mid * 0.35).astype(np.float32)

# sendero: tierra compacta con grava, ramitas y alguna hoja
alb, h = soil(['#4a3626', '#6e5238', '#8b6c4a', '#a58662'], 1)
pebbles(alb, h, 2600, (1.5, 5), ['#8c8275', '#a89c88', '#6f665c', '#b3a085', '#7d6a55'])
pebbles(alb, h, 110, (8, 15), ['#8c8578', '#9d9280', '#726a60'])
blades(alb, h, 240, ['#6b5232', '#9a7d4c', '#4d3a24'], (18, 55))
litter(alb, h, 90, ['#8a5a24', '#a8742c', '#6d4320', '#7c6a2a'], (20, 38))
save('path', alb, h, 3.2)

# bosque: mantillo con musgo, briznas y hojas
alb, h = soil(['#261c10', '#3b2c18', '#52401f', '#655329'], 7)
moss = np.clip((fbm(2.4, 21) - 0.45) * 4, 0, 1)
mc = ramp(fbm(0.9, 22), ['#263a10', '#42601c', '#627f28', '#86983a'])
alb += moss[..., None] * (mc - alb); h += moss * (fbm(0.8, 23) * 0.4)
blades(alb, h, 2600, ['#7c8f34', '#a69a4a', '#5a7426', '#b39a5c', '#46601e'], (14, 46))
litter(alb, h, 420, ['#7a4a1e', '#96692a', '#5d3a1a', '#857030', '#4f6a22', '#6d8a2c'], (20, 46))
for _ in range(900):     # tréboles diminutos
    c = xy(); col = pick(['#4f8a2a', '#6aa036', '#3f7424'])
    a0 = rng.uniform(0, 6.3); r = rng.uniform(3.5, 6.5)
    for k in range(3):
        a = a0 + k * 2.094
        stamp(alb, h, poly(c[0] + np.cos(a) * r, c[1] + np.sin(a) * r, r, r * 0.85, a, 8, 0.08), col, 0.7, 0.25)
save('forest', alb, h, 3.0)
