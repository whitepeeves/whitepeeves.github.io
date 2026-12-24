"""Carteles de tabla pintados a mano: veta, juntas, clavos con óxido, pintura al aceite cuarteada y desconchada, y letras a pincel que no son todas iguales.
1) public/tex/m/carteles_{a,n}.webp: los seis apeaderos (rótulo de 2,1 × 0,52 m y tabla larga de la viga), en la cuadrícula de src/world/Apeaderos.js.
2) los rótulos de la estación dentro de st_atlas_a.webp, y su relieve en st_atlas_n.webp.
   python3 tex_carteles.py        (después de tex_estacion.py, que rehace el atlas liso; rye-400.ttf sale de src/fonts/rye.woff2)"""
import cv2, numpy as np, json, os, random, math
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', 'public', 'tex', 'm'); FD = os.environ.get('FONTS', '/home/claude/fonts')
WOOD = cv2.rotate(cv2.imread(f'{OUT}/planks_a.webp'), cv2.ROTATE_90_CLOCKWISE).astype(np.float32) / 255; WL = WOOD @ np.float32([.114, .587, .299])
hx = lambda h: np.float32([int(h[i:i + 2], 16) for i in (5, 3, 1)]) / 255
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(h, w, fx, fy, rng):       # ruido suave de fx × fy manchas
    return cv2.resize(rng.random((max(2, int(fy)), max(2, int(fx))), np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
def fbm(h, w, fx, fy, rng, o=4): return sum(noise(h, w, fx * 2 ** i, fy * 2 ** i, rng) / 2 ** i for i in range(o)) / sum(1 / 2 ** i for i in range(o))
def font(n, s): return ImageFont.truetype(f'{FD}/{n}.ttf', s)

def lettering(w, h, text, face, fill, r, spread=0.0, orn=True):
    """Máscara de letras a pincel: cada una con su altura, giro y grosor un poco distintos."""
    im = Image.new('L', (w, h), 0); probe = font(face, 200); lens = [probe.getlength(c) for c in text]; x0, y0, x1, y1 = probe.getbbox(text)
    maxw = w * (.74 if orn else .86); s = min(maxw / (sum(lens) / 200 * (1 + spread)), h * fill / ((y1 - y0) / 200)); f = font(face, int(s)); a, b = f.getbbox(text)[1], f.getbbox(text)[3]
    x = (w - sum(lens) / 200 * s * (1 + spread)) / 2; kern = lambda i: probe.getlength(text[i:i + 2]) - probe.getlength(text[i]) - probe.getlength(text[i + 1]) if i + 1 < len(text) else 0
    for i, c in enumerate(text):
        g = Image.new('L', (int(s * 2), int(s * 2)), 0); k = r.uniform(.975, 1.03); ImageDraw.Draw(g).text((s * .4, s * .4 - a * .0), c, font=font(face, max(8, int(s * k))), fill=255); g = g.rotate(r.uniform(-1.3, 1.3), resample=Image.BICUBIC, center=(s * .8, s * .9))
        im.paste(255, (int(x - s * .4), int(h / 2 - (a + b) / 2 - s * .4 + r.uniform(-.014, .014) * s)), g); x += (lens[i] + kern(i)) / 200 * s * (1 + spread)
    return np.array(im, np.float32) / 255, (w - sum(lens) / 200 * s) / 2
def ornament(w, h, edge, r, kind):
    """Volutas y rombos a los lados, trazados a mano."""
    im = np.zeros((h, w), np.uint8); t = max(2, int(h * .022)); cy = h / 2
    for s in (-1, 1):
        x0 = w / 2 + s * (w / 2 - edge + h * .1); x1 = w / 2 + s * (w / 2 - h * .34); L = abs(x1 - x0)
        if L < h * .25: continue
        P = lambda u, v: (int(x0 + (x1 - x0) * u), int(cy + v * h))
        if kind == 0:
            for q in (-1, 1):
                pts = [P(u, q * .13 * math.sin(u * math.pi) * (1 - .35 * u)) for u in np.linspace(0, 1, 40)]
                for i, (a, b) in enumerate(zip(pts, pts[1:])): cv2.line(im, a, b, 255, max(1, int(t * (.5 + 1.1 * math.sin(math.pi * i / 39)))), cv2.LINE_AA)
            cv2.fillPoly(im, [np.int32([P(.5 - .09 * h / L * 1.2, 0), P(.5, -.075), P(.5 + .09 * h / L * 1.2, 0), P(.5, .075)])], 255, cv2.LINE_AA)
        elif kind == 1:
            cv2.line(im, P(0, 0), P(.62, 0), 255, t, cv2.LINE_AA); c = P(.8, 0); R = int(min(h * .13, L * .2)); cv2.fillPoly(im, [np.int32([(c[0] + (R if k % 2 == 0 else R * .42) * math.sin(k * math.pi / 5), c[1] - (R if k % 2 == 0 else R * .42) * math.cos(k * math.pi / 5)) for k in range(10)])], 255, cv2.LINE_AA)
        else:
            for k in range(3): u = .16 + k * .3; e = (.1 - k * .022) ; cv2.fillPoly(im, [np.int32([P(u - e * h / L, 0), P(u, -e), P(u + e * h / L, 0), P(u, e)])], 255, cv2.LINE_AA)
    return im.astype(np.float32) / 255
def border(w, h, style):
    im = np.zeros((h, w), np.uint8); m, t = int(h * .085), max(2, int(h * .028)); R = int(h * .13)
    if style == 'ninguno': return im.astype(np.float32)
    pts = []
    for cx, cy, a0 in ((m, m, 0), (w - m, m, 90), (w - m, h - m, 180), (m, h - m, 270)): pts += [(cx + R * math.cos(math.radians(a)), cy + R * math.sin(math.radians(a))) for a in np.linspace(a0 + 90, a0, 10)]       # esquinas metidas hacia dentro
    cv2.polylines(im, [np.int32(np.array(pts) * 8)], True, 255, t, cv2.LINE_AA, 3)
    if style == 'doble': m2 = int(t * 2.4); cv2.polylines(im, [np.int32([(min(max(x + (m2 if x < w / 2 else -m2), 0), w), y + (m2 if y < h / 2 else -m2)) for x, y in pts])], True, 255, max(1, t // 3), cv2.LINE_AA)
    return im.astype(np.float32) / 255

def board(text, W, H, bg, fg, face='rye-400', planks=3, wear=.5, seed=1, shade=None, fill=.56, orn=0, style='simple', under=None, nails=2, q=2):
    """Devuelve color (BGR 0..1) y altura. wear: 0 recién pintado … 1 casi madera pelada."""
    w, h = W * q, H * q; rng = np.random.default_rng(seed); r = random.Random(seed); y, x = np.mgrid[0:h, 0:w].astype(np.float32); base = np.zeros((h, w, 3), np.float32); hgt = np.zeros((h, w), np.float32); gap = np.zeros((h, w), np.float32); ph = h / planks; k = h / 300
    # ── madera, tabla a tabla
    for i in range(planks):
        a, b = round(i * ph), round((i + 1) * ph); s = max(1.0, w / 1500); cw, ch = min(1023, int(w / s / 1.6)), min(1023, int((b - a) / s * 1.5)); ox, oy = r.randint(0, 1023 - cw), r.randint(0, 1023 - ch); T = cv2.resize(WOOD[oy:oy + ch, ox:ox + cw], (w, b - a), interpolation=cv2.INTER_CUBIC); T = T[:, ::-1] if r.random() < .5 else T; L = T @ np.float32([.114, .587, .299]); mu = cv2.GaussianBlur(L, (0, 0), 60 * k)
        g = np.clip(L / (mu + .01), .35, 1.5); grey = r.uniform(.5, .75); col = (T / (L[..., None] + .02) * (1 - grey) + np.float32([.90, .99, 1.06]) * grey); base[a:b] = np.clip(col * (g ** 1.25)[..., None] * r.uniform(.36, .46), 0, 1); hgt[a:b] = (g - 1) * .9
        if i: j = np.abs(y - a - (noise(1, w, 9, 1, rng) - .5) * 1.6 * k); gap = np.maximum(gap, ss(2.6 * k, .8 * k, j)); hgt -= ss(9 * k, 0, j) * .35
    edge = np.minimum(np.minimum(x, w - x), np.minimum(y, h - y)); grain = cv2.GaussianBlur(hgt, (0, 0), 1.2 * k); streak = fbm(h, w, 14, h / (3.2 * k), rng, 2)
    # ── dónde salta la pintura: por la veta, junto a las juntas, en los cantos y por rodales
    near = np.min([np.abs(y - round(i * ph)) for i in range(planks + 1)], 0); big = fbm(h, w, w / (h * .55), 2.6, rng, 4); fine = fbm(h, w, w / (22 * k), h / (5.5 * k), rng, 3)
    risk = big * .95 + fine * .55 + streak * .28 - grain * .55 + ss(16 * k, 0, near) * .22 + ss(26 * k, 0, edge) * .3 + (y / h) * .07; rk = np.sort(risk[::7, ::7].ravel()); cut = lambda f: rk[int(np.clip(1 - f, .001, .999) * (len(rk) - 1))]
    lost = ss(-.012, .012, risk - cut(.05 + .42 * wear)); thin = ss(-.2, .02, risk - cut(.05 + .42 * wear))
    # cuarteado de la pintura vieja: celdas alargadas con la veta
    n = int(w * h / (190 * k * k)); P = np.stack([rng.random(n) * w, rng.random(n) * h], 1); lab = np.full((h, w), 255, np.uint8); ys, xs = P[:, 1].astype(int), P[:, 0].astype(int); sq = 2.3; sh = np.full((h, int(w / sq)), 255, np.uint8); sh[ys, np.minimum((xs / sq).astype(int), sh.shape[1] - 1)] = 0; _, id_ = cv2.distanceTransformWithLabels(sh, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); id_ = cv2.resize(id_.astype(np.float32), (w, h), interpolation=cv2.INTER_NEAREST); cr = ((np.abs(np.roll(id_, 1, 0) - id_) > 0) | (np.abs(np.roll(id_, 1, 1) - id_) > 0)).astype(np.float32); crack = cv2.GaussianBlur(cr, (0, 0), .7 * q / 2) * ss(.5, .72, fbm(h, w, 7, 3, rng, 3)) * (.35 + .65 * wear)
    # ── mano de fondo, con otra más antigua asomando
    paint = np.ones((h, w, 1), np.float32) * hx(bg); lum_ = (.80 + .30 * fbm(h, w, 5, 2, rng, 4) + (streak - .5) * .20 + grain * .10)[..., None]; paint = paint * lum_; sun = ss(.0, 1, 1 - y / h)[..., None] * .16 * (.5 + wear); paint = paint * (1 - sun) + (paint * .55 + .33) * sun
    if under: old = np.ones((h, w, 1), np.float32) * hx(under) * lum_; m = ss(-.10, -.085, risk - cut(.05 + .42 * wear))[..., None] * ss(.42, .55, fbm(h, w, 8, 4, rng, 3))[..., None]; paint = paint * (1 - m) + old * m
    # ── letras, adornos y filete: primero la sombra pintada y luego la letra
    ink, free = lettering(w, h, text, face, fill, r, orn=orn is not None); trim = border(w, h, style); trim = np.maximum(trim, ornament(w, h, free, r, orn)) if orn is not None else trim
    dx, dy = [(noise(h, w, w / (60 * k), h / (60 * k), rng) - .5) * 3.4 * k + (noise(h, w, w / (9 * k), h / (9 * k), rng) - .5) * 1.5 * k for _ in range(2)]; warp = lambda m, ox=0, oy=0: cv2.remap(m, x + dx - ox, y + dy - oy, cv2.INTER_LINEAR)
    brush = lambda m, f: m * ss(f, f + .3, .55 * noise(h, w, w / (70 * k), h / (2.4 * k), rng) + .45 * noise(h, w, w / (30 * k), h / (5 * k), rng) + .33)       # cerdas del pincel
    l2 = ss(-.02, .02, risk + (fbm(h, w, w / (30 * k), h / (12 * k), rng, 2) - .5) * .25 - cut(.015 + .15 * wear)); I_, T_ = warp(ink), warp(trim); sd = 5.5 * k
    if shade: S = np.maximum.reduce([warp(ink, sd * f, sd * f) for f in (.35, .7, 1)]) * (1 - I_); a = (brush(S, .1) * .94)[..., None]; paint = paint * (1 - a) + hx(shade) * lum_ * a
    a = (np.maximum(brush(I_, .02), brush(T_, .1)) * (1 - .75 * l2))[..., None]; tone = (.90 + .16 * noise(h, w, w / (90 * k), h / (3 * k), rng) + .05 * grain)[..., None]; paint = paint * (1 - a) + hx(fg) * tone * a
    paint = paint * (1 - .62 * crack[..., None]); keep = (1 - lost * (1 - .82 * np.maximum(I_, T_ * .5) * (1 - l2)))[..., None]; raw = base * (1 - .22 * thin[..., None] * (1 - lost[..., None])); col = paint * keep + raw * (1 - keep)
    rim = np.clip(cv2.GaussianBlur(keep[..., 0], (0, 0), 1.1 * k) - keep[..., 0], 0, 1) * 1.5; col = col * (1 - np.clip(np.roll(rim, int(max(1, k)), 0), 0, .55)[..., None])        # sombra del canto de la pintura
    relief = hgt * (.45 + .55 * (1 - keep[..., 0])) + keep[..., 0] * .55 + a[..., 0] * .28 - crack * .45 - gap * 2.6
    # ── clavos y regueros de óxido
    for i in range(planks):
        for s in range(2):
            for m in range(1 if ph < h * .42 else nails):
                cx = (ph * .30 + r.uniform(-.05, .05) * ph + h * .05) if s == 0 else w - (ph * .30 + r.uniform(-.05, .05) * ph + h * .05); cy = (i + (.5 if ph < h * .42 else (.28 + .44 * m))) * ph + r.uniform(-.06, .06) * ph; R = 4.6 * k; d = np.hypot(x - cx, y - cy); L = r.uniform(26, 62) * k; run = np.exp(-((x - cx - (noise(h, 1, 1, 9, rng) - .5) * 5 * k) / (3.4 * k)) ** 2) * ss(-3 * k, 3 * k, y - cy) * ss(L, 0, y - cy) * .75 + np.exp(-(d / (9 * k)) ** 2) * .5
                col = col * (1 - .75 * run[..., None]) + hx('#5e2f17') * .75 * run[..., None]; head = ss(R, R * .78, d); col = col * (1 - head[..., None]) + hx('#4a4340') * (.75 + .5 * ss(R, -R, (x - cx) + (y - cy)))[..., None] * head[..., None]; relief += head * .9 - ss(R * 1.7, R, d) * (1 - head) * .5
    # ── mugre: churretes de lluvia, polvo abajo, cantos rozados y junta oscura
    drip = ss(.5, .95, .6 * noise(h, w, w / (9 * k), 2, rng) + .4 * noise(h, w, w / (34 * k), 3, rng)) * fbm(h, w, 5, 2, rng, 2) * ss(0, .35, y / h); col = col * (1 - .26 * drip[..., None]); dust = (ss(.55, 1, y / h) * .16 + ss(22 * k, 0, edge) * .22) * fbm(h, w, 12, 5, rng, 3); col = col * (1 - dust[..., None]) + hx('#6b5a45') * dust[..., None]; col = col * (1 - .88 * gap[..., None]); col = col * (.74 + .26 * ss(0, 14 * k, edge))[..., None]
    return cv2.resize(np.clip(col, 0, 1), (W, H), interpolation=cv2.INTER_AREA), cv2.resize(relief, (W, H), interpolation=cv2.INTER_AREA)
def normal(h, k=1.5):       # relieve → normales, convenio OpenGL
    gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / 4 * k; gy = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / 4 * k; v = np.dstack([-gx, gy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True); return (v * .5 + .5)[..., ::-1]
put8 = lambda p, a, q: cv2.imwrite(p, np.clip(a * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])

def sendas():
    """sendas_{a,n}.webp: los postes de dirección de la isla (Highlands.js). Nombres en src/world/sendas.json; cuatro columnas de celdas de 512 × 96."""
    names = json.load(open(os.path.join(HERE, '..', 'src', 'world', 'sendas.json'))); rows = -(-len(names) // 4); A = np.zeros((rows * 96, 2048, 3), np.float32); N = np.ones_like(A) * np.float32([1, .5, .5])
    P = [('#6e1f1a', '#f1dfb4'), ('#e6dfcb', '#3a2116'), ('#24463a', '#f0d890'), ('#c78f2f', '#3b1d10'), ('#1f3d5c', '#eee5cb'), ('#d8c9a0', '#1f4a5e'), ('#4f2412', '#f3dfa6')]
    for i, t in enumerate(names):
        bg, fg = P[(i * 3 + i // 7) % 7]; X, Y = i % 4 * 512, i // 4 * 96; c, r = board(t, 1024, 192, bg, fg, planks=1, wear=.24, seed=900 + i * 5, shade=None if bg[1] in 'cde' else '#1c120c', fill=.6, orn=None, style='ninguno')
        A[Y:Y + 96, X:X + 512] = cv2.resize(c, (512, 96), interpolation=cv2.INTER_AREA); N[Y:Y + 96, X:X + 512] = normal(cv2.resize(r, (512, 96), interpolation=cv2.INTER_AREA))
    put8(f'{OUT}/sendas_a.webp', A, 86); put8(f'{OUT}/sendas_n.webp', N, 78)

def desgaste(S=1024):
    """desgaste.webp, repetible y repartida de 0 a 1 (umbral = superficie): R desconchones, G churretes y mugre, B variación de tono y brochazos."""
    rng = np.random.default_rng(12); tn = lambda fx, fy: cv2.resize(np.tile(rng.random((fy, fx), np.float32), (3, 3)), (S * 3, S * 3), interpolation=cv2.INTER_CUBIC)[S:2 * S, S:2 * S]
    f = lambda fx, fy, o=5: sum(tn(fx * 2 ** i, fy * 2 ** i) / 1.75 ** i for i in range(o)); eq = lambda a: (np.argsort(np.argsort(a.ravel(), kind='stable'), kind='stable').reshape(a.shape) / a.size).astype(np.float32)
    big, fine = f(4, 4, 6), f(26, 22, 4); chips = eq(big * .75 + fine * .6); grime = eq(f(24, 2, 4) * .8 + f(5, 4, 5) * .7); tone = eq(f(3, 3, 5) * .7 + f(90, 5, 3) * .5 + f(60, 60, 2) * .2)
    put8(f'{OUT}/desgaste.webp', np.dstack([tone, grime, chips]), 90)

def isla():
    """apeaderos_{a,n}.webp: los once apeaderos de la línea de la isla, con el mismo reparto que carteles (seis filas)."""
    H = [('Seagull Beach', '#e6dfcb', '#1f4a5e', '#9aa7ab', .6, 2, 'doble', '#6f8fa3'), ('Golden Wheat', '#c78f2f', '#3b1d10', '#8a5a1c', .5, 1, 'simple', '#6e1f1a'), ('Old Harbor', '#1f3d5c', '#eee5cb', '#0f2031', .62, 0, 'simple', '#a9b5b4'),
         ('Sundown', '#a8481f', '#f3e0b0', '#35140a', .46, 0, 'doble', '#d8c9a0'), ('Red Maple', '#6e1f1a', '#f1dfb4', '#2a0f0c', .4, 1, 'doble', '#b9a37c'), ('Crimson Lake', '#4a1a22', '#ecd3a4', '#1d090d', .48, 2, 'simple', '#8d7a55'),
         ('White Hollow', '#d9dedb', '#24364a', '#93a0a6', .55, None, 'simple', '#6f8fa3'), ('Standing Stones', '#3b4238', '#e8ddb8', '#161a14', .5, 0, 'simple', '#a7b2a0'), ('Cinder Point', '#201a17', '#e0803c', '#5a1d10', .42, 1, 'simple', '#6d2a1c'),
         ('Olive Ridge', '#4d5a2c', '#f0e2b4', '#1c2210', .5, 2, 'doble', '#c9b892'), ('Blue Cove', '#24566e', '#f1ead2', '#0e2a38', .52, 0, 'doble', '#d8c9a0')]
    A = np.zeros((2400, 2048, 3), np.float32); N = np.ones_like(A) * np.float32([1, .5, .5])
    for i, (t, bg, fg, sh, wr, o, st, un) in enumerate(H):
        X, Y = i % 2 * 1024, i // 2 * 400
        for (w, h, dy, n, fl) in ((1024, 270, 0, 3, .6), (1024, 126, 272, 2, .74)): c, r = board(t, w, h, bg, fg, planks=n, wear=wr * (1 if n > 2 else .72), seed=340 + i * 7 + n, shade=sh, fill=fl, orn=o, style=st, under=un); A[Y + dy:Y + dy + h, X:X + w] = c; N[Y + dy:Y + dy + h, X:X + w] = normal(r)
    sm = lambda a: cv2.resize(a, (1536, 1800), interpolation=cv2.INTER_AREA)
    put8(f'{OUT}/apeaderos_a.webp', sm(A), 88); put8(f'{OUT}/apeaderos_n.webp', sm(N), 82)

if __name__ == '__main__':
    isla()
    # nombre: fondo, letra, sombra, desgaste, adorno, filete, mano anterior
    HALTS = [('Rancho Bravo', '#6e1f1a', '#f1dfb4', '#2a0f0c', .42, 1, 'simple', '#b9a37c'), ('Dry Gulch', '#c9b892', '#3a2116', None, .92, None, 'ninguno', None), ('Broken Wheel', '#24463a', '#f0d890', '#0f1f1a', .55, 0, 'doble', '#a7b2a0'),
             ('Silver Lake', '#e6dfcb', '#1f3f5e', '#9aa7ab', .5, 2, 'doble', '#6f8fa3'), ('Whiskey Creek', '#201a17', '#e0a63c', '#7a2a16', .38, 0, 'simple', '#6d2a1c'), ('Tumbleweed', '#c78f2f', '#3b1d10', '#8a5a1c', .62, 1, 'simple', '#4f6a5c'),
             ('Dust Devil', '#a8481f', '#f3e0b0', '#35140a', .5, 0, 'simple', '#d8c9a0'), ('Eagle Meadow', '#2f5236', '#f0e2b4', '#10201a', .45, 2, 'doble', '#8d7a55')]
    A = np.zeros((1600, 2048, 3), np.float32); N = np.ones_like(A) * np.float32([1, .5, .5])
    for i, (t, bg, fg, sh, wr, o, st, un) in enumerate(HALTS):
        X, Y = i % 2 * 1024, i // 2 * 400
        for (w, h, dy, n, fl) in ((1024, 270, 0, 3, .6), (1024, 126, 272, 2, .74)): c, r = board(t, w, h, bg, fg, planks=n, wear=wr * (1 if n > 2 else .72), seed=40 + i * 7 + n, shade=sh, fill=fl, orn=o, style=st, under=un); A[Y + dy:Y + dy + h, X:X + w] = c; N[Y + dy:Y + dy + h, X:X + w] = normal(r)
        print(t, flush=True)
    put8(f'{OUT}/carteles_a.webp', A, 88); put8(f'{OUT}/carteles_n.webp', N, 82)
    # flechas del poste de la plaza y rótulo del refugio: dos columnas de celdas de 1024 × 216 (Props.js, Cabin.js)
    FL = [('Refugio', '#6e1f1a', '#f1dfb4', 0.22), ('Granja del oeste', '#24463a', '#f0d890', 0.25), ('Aldea del este', '#1f3d5c', '#eee5cb', 0.22), ('Molino del norte', '#c78f2f', '#3b1d10', 0.28), ('Granja del sur', '#e6dfcb', '#3a2116', 0.28), ('Valle del Lago', '#2b5a6b', '#efe6cb', 0.23), ('Estación', '#4f2412', '#f3dfa6', 0.22), ('Playa', '#d8c9a0', '#1f4a5e', 0.30), ('Puerto y prado', '#e9e6dc', '#27405a', 0.25), ('Calle Mayor', '#7c2119', '#efdcab', 0.25), ('REFUGIO', '#5b2a16', '#f3dfa6', 0.25), ('¡Ojo al tren!', '#e8e0cc', '#3a1a12', 0.25)]
    A = np.zeros((1296, 2048, 3), np.float32); N = np.ones_like(A) * np.float32([1, .5, .5])
    for i, (t, bg, fg, wr) in enumerate(FL): X, Y = i % 2 * 1024, i // 2 * 216; c, r = board(t, 1024, 216, bg, fg, planks=1 if t != 'REFUGIO' else 2, wear=wr, seed=500 + i * 5, shade=None if bg[1] in 'cde' else '#1c120c', fill=.62, orn=1 if t == 'REFUGIO' else None, style='doble' if t == 'REFUGIO' else 'ninguno'); A[Y:Y + 216, X:X + 1024] = c; N[Y:Y + 216, X:X + 1024] = normal(r)
    put8(f'{OUT}/flechas_a.webp', A, 86); put8(f'{OUT}/flechas_n.webp', N, 80); desgaste(); sendas()
    # rótulos de la estación, en su sitio del atlas
    cells = json.load(open(os.path.join(HERE, 'tex', 'st_atlas.json'))); at = cv2.imread(f'{OUT}/st_atlas_a.webp').astype(np.float32) / 255; S = at.shape[0]; nr = np.ones((S, S, 3), np.float32) * np.float32([1, .5, .5]); OS_, LL_ = 'oswald-500', 'limelight-400'; Bl, Wh, Gr, Go, Re, Cr = '#1f3d5c', '#eee5cb', '#24473a', '#ecca7c', '#7c2119', '#efdcab'
    for i, (k, t, bg, fg, f, sh, wr, n, o, st, un, fl) in enumerate([('nombre', 'COYOTE JUNCTION', '#4f2412', '#f3dfa6', 'rye-400', '#1d0c06', .45, 2, 1, 'doble', '#9b8461', .58), ('estacion', 'ESTACIÓN', Gr, Go, LL_, '#0f211a', .42, 2, None, 'simple', '#b7a77f', .62), ('cantina', 'CANTINA', Re, Cr, LL_, '#33100c', .5, 2, None, 'simple', '#c49a4c', .5),
        ('espera', 'SALA DE ESPERA', Bl, Wh, OS_, '#0f2031', .4, 2, None, 'simple', '#a9b5b4', .66), ('billetes', 'DESPACHO DE BILLETES', Gr, Go, OS_, '#0f211a', .36, 2, None, 'simple', None, .66), ('jefe', 'JEFE DE ESTACIÓN', Bl, Wh, OS_, '#0f2031', .4, 2, None, 'simple', None, .68), ('salida', 'SALIDA', Bl, Wh, OS_, '#0f2031', .5, 2, 2, 'simple', '#a9b5b4', .66),
        ('andenes', 'A LOS ANDENES', Bl, Wh, OS_, '#0f2031', .4, 2, None, 'simple', '#a9b5b4', .66), ('privado', 'PRIVADO', '#e9dfc4', Re, OS_, None, .5, 2, 2, 'simple', None, .64), ('equipajes', 'EQUIPAJES', Gr, Go, OS_, '#0f211a', .5, 2, 2, 'simple', '#b7a77f', .64), ('prensa', 'PRENSA Y LIBROS', Re, Cr, OS_, '#33100c', .45, 2, None, 'simple', '#c49a4c', .66), ('correos', 'CORREOS Y TELÉGRAFOS', '#d99c1f', '#6e1b16', OS_, '#8f6414', .45, 2, None, 'simple', '#8c7f63', .64),
        ('peligro', 'PROHIBIDO CRUZAR LAS VÍAS', '#e9e0c8', '#7a1f18', OS_, None, .45, 1, None, 'simple', None, .62)]):
        a, b, c, d = cells[k]; x0, x1, y0, y1 = round(a * S), round(c * S), round((1 - d) * S), round((1 - b) * S); col, r = board(t, x1 - x0, y1 - y0, bg, fg, face=f, planks=n, wear=wr * .8, seed=200 + i * 3, shade=sh, fill=fl, orn=o, style=st, under=un); at[y0:y1, x0:x1] = col; nr[y0:y1, x0:x1] = normal(r); print(k, flush=True)
    put8(f'{OUT}/st_atlas_a.webp', at, 86); put8(f'{OUT}/st_atlas_n.webp', nr, 80)
    for f in ('carteles_a', 'carteles_n', 'st_atlas_a', 'st_atlas_n'): print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KB')
