"""Texturas de la estación grande. Escaneos CC0 de Poly Haven (fetch_ph.py tex …) adaptados y gráfica de época dibujada aquí.
Salida: public/tex/m/st_*_{a,n,r}.webp y tex/st_atlas.json (recortes del atlas de papeles y rótulos).
   python3 fetch_ph.py tex wood_table_001 floor_tiles_06 herringbone_parquet leather_red_02 green_metal_rust floor_tiles_02 long_white_tiles painted_plaster_wall
   python3 tex_estacion.py        (fuentes .ttf de @fontsource en $FONTS)"""
import cv2, numpy as np, os, json, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); PH = os.environ.get('PH', '/home/claude/ph/tex'); FD = os.environ.get('FONTS', '/home/claude/fonts')
OUT = os.path.join(HERE, '..', 'public', 'tex', 'm'); rng = np.random.default_rng(4); random.seed(4)
def rd(p, g=False): return cv2.imread(f'{PH}/{p}.jpg', 0 if g else 1).astype(np.float32) / 255
def hexb(h): return np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32) / 255
def save(name, a, n, r, size=1024, qa=82):
    w = lambda k, x, s, q: cv2.imwrite(f'{OUT}/st_{name}_{k}.webp', np.clip(cv2.resize(x, (s, s), interpolation=cv2.INTER_AREA) * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
    w('a', a, size, qa); w('n', n, size, 80); w('r', r, 512, 75)
def lum(a): return a @ np.array([.114, .587, .299], np.float32)
def noise(n, s=1024, k=0):      # periódico: la textura se repite sin costuras
    r = np.random.default_rng(k).random((n, n), np.float32); return cv2.resize(np.tile(r, (3, 3)), (s * 3, s * 3), interpolation=cv2.INTER_CUBIC)[s:2 * s, s:2 * s]
def normal(h, k=2.0):       # relieve → mapa de normales (convenio OpenGL)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-gx, gy, np.ones_like(h)]); v /= np.linalg.norm(v, axis=2, keepdims=True); return (v * .5 + .5)[..., ::-1]
S = 1024
def surfaces():
    a, n, r, o = rd('wood_table_001_diff'), rd('wood_table_001_nor'), rd('wood_table_001_rough', 1), rd('wood_table_001_ao', 1)
    L = lum(a); g = np.clip(.4 + L / L.mean() * .55, 0, 1.35)[..., None]; save('varnish', np.clip(hexb('#c09a78') * g * (.9 + .1 * a / (a.mean((0, 1)) + .01)), 0, 1), n, np.clip(.22 + r * .45, 0, 1))
    a, n, r, o = rd('floor_tiles_06_diff'), rd('floor_tiles_06_nor'), rd('floor_tiles_06_rough', 1), rd('floor_tiles_06_ao', 1)
    L = lum(a); save('checker', np.clip((a - .32) * 1.5 + .34, .03, 1) * np.float32([.95, 1, 1.03]) * (.5 + .5 * o)[..., None], n, np.clip(r * .75, 0, 1))
    a, n, r = rd('herringbone_parquet_diff'), rd('herringbone_parquet_nor'), rd('herringbone_parquet_rough', 1); save('parquet', np.clip(a * np.float32([.8, .9, .98]), 0, 1), n, np.clip(r * .9 + .05, 0, 1))
    a, n, r, o = rd('floor_tiles_02_diff'), rd('floor_tiles_02_nor'), rd('floor_tiles_02_rough', 1), rd('floor_tiles_02_ao', 1)
    L = lum(a)[..., None]; save('pavers', np.clip((a * .55 + L * .45) * np.float32([1.0, 1.0, 1.02]) * (.45 + .55 * o)[..., None], 0, 1), n, np.clip(r * .5 + .45, 0, 1))
    a, n, r, o = rd('long_white_tiles_diff'), rd('long_white_tiles_nor'), rd('long_white_tiles_rough', 1), rd('long_white_tiles_ao', 1); save('tile', np.clip(a * 1.12 * (.5 + .5 * o)[..., None], 0, 1), n, np.clip(r * .55, 0, 1))
    # pintura sobre metal, casi blanca para teñirla por vértice; con el mismo relieve se hace el latón
    a, n, r = rd('green_metal_rust_diff'), rd('green_metal_rust_nor'), rd('green_metal_rust_rough', 1); L = lum(a); L = L / cv2.GaussianBlur(L, (0, 0), 60); sat = np.clip((a[..., 2] - a[..., 1]) * 6, 0, 1)[..., None]
    save('paint', np.clip(np.clip(.62 + .26 * L, 0, 1)[..., None] * (1 - sat) + hexb('#8a5a3c') * sat * .9, 0, 1), n, np.clip(r * .7 + .18, 0, 1), 512)
    n1, n2 = noise(6, k=2), noise(40, k=3); t = np.clip((n1 * .6 + n2 * .4 - .3) * .9, 0, .55)[..., None]
    save('brass', hexb('#e8b85c') * (1 - t) + hexb('#8f6528') * t, n, np.clip(.2 + .4 * t[..., 0] + r * .12, 0, 1), 512)
    d = rd('leather_red_02_disp', 1); d = d / d.mean(); o = rd('leather_red_02_ao', 1); w = noise(7, k=9)[..., None]
    save('leather', np.clip(hexb('#6a3826') * (.6 + .4 * d[..., None]) * (.6 + .4 * o)[..., None] * (.8 + .45 * w), 0, 1), rd('leather_red_02_nor'), np.clip(rd('leather_red_02_rough', 1) * .85, 0, 1), 512)
    # mármol blanco: vetas por ruido plegado
    f = sum(noise(4 * 2 ** i, k=20 + i) / 2 ** i for i in range(6)); y, x = np.mgrid[0:S, 0:S] / S; v = 1 - np.abs(np.sin((x * 2 + y * 3) * math.pi + f * 7)); v2 = 1 - np.abs(np.sin((x * 3 - y * 2) * math.pi + f * 11))
    m = np.clip(v ** 9 * .55 + v2 ** 16 * .4, 0, 1)[..., None] * (.4 + .8 * noise(5, k=31)[..., None]); base = hexb('#ece8e0') * (.9 + .1 * noise(3, k=30))[..., None]
    save('marble', base * (1 - m) + hexb('#6f7278') * m, np.full((S, S, 3), .5, np.float32) + np.float32([.5, 0, 0]), .16 + .12 * noise(20, k=33), 512)
    hydraulic()

def hydraulic():
    """Baldosa hidráulica de 20 cm, dibujo de cuatro piezas; la textura cubre 1.6 m con piezas algo distintas y gastadas."""
    q = 256; im = Image.new('RGB', (q * 4, q * 4), '#d9cdb4'); d = ImageDraw.Draw(im); c = q * 2     # motivo de 2×2 a 4x
    G, O, T, B = '#4d6a5e', '#b0683c', '#e4dac2', '#2f3a3f'
    def star(cx, cy, r0, r1, n, col, rot=0): d.polygon([(cx + (r0 if i % 2 == 0 else r1) * math.sin(i * math.pi / n + rot), cy - (r0 if i % 2 == 0 else r1) * math.cos(i * math.pi / n + rot)) for i in range(2 * n)], fill=col)
    for cx, cy in ((0, 0), (0, 4 * q), (4 * q, 0), (4 * q, 4 * q)): d.ellipse([cx - 420, cy - 420, cx + 420, cy + 420], fill=B); d.ellipse([cx - 380, cy - 380, cx + 380, cy + 380], fill=T); star(cx, cy, 350, 150, 8, O); d.ellipse([cx - 120, cy - 120, cx + 120, cy + 120], fill=B); star(cx, cy, 105, 45, 4, T)
    star(c, c, 500, 170, 4, G); star(c, c, 330, 140, 8, T, math.pi / 8); star(c, c, 280, 110, 4, O, math.pi / 4); d.ellipse([c - 95, c - 95, c + 95, c + 95], fill=B); star(c, c, 85, 34, 4, T)
    for k in range(4):
        a = k * math.pi / 2; X = lambda u, v: (c + u * math.cos(a) - v * math.sin(a), c + u * math.sin(a) + v * math.cos(a))
        d.polygon([X(-60, -512), X(60, -512), X(24, -455), X(-24, -455)], fill=B)
    m = cv2.cvtColor(np.array(im.resize((256, 256), Image.LANCZOS)), cv2.COLOR_RGB2BGR).astype(np.float32) / 255; a = np.tile(m, (4, 4, 1)); h = np.ones((S, S), np.float32); p = 128
    for i in range(8):
        for j in range(8):
            s = np.s_[i * p:(i + 1) * p, j * p:(j + 1) * p]; a[s] = np.clip(a[s] * rng.uniform(.86, 1.06) * (1 + rng.uniform(-.03, .03, 3)), 0, 1); h[s] *= rng.uniform(.97, 1)
    joint = np.zeros((S, S), np.float32)
    for i in range(0, S, p): joint[max(0, i - 1):i + 1] = 1; joint[:, max(0, i - 1):i + 1] = 1
    joint = cv2.GaussianBlur(joint, (0, 0), .8); src = rd('painted_plaster_wall_diff'); L = lum(src); L /= L.mean(); w = np.clip((noise(6, k=41) * .55 + noise(30, k=42) * .45 - .52) * 3.2, 0, 1)
    a = a * (.62 + .38 * L)[..., None]; g = (lum(a) * .4 + .42)[..., None] * np.float32([.86, .96, 1.0]); a = a * (1 - .32 * w[..., None]) + g * .32 * w[..., None]; a = a * (1 - .6 * joint[..., None])
    save('hydro', a, normal(h * 6 - joint * 1.6 + L * .35, 1.0), np.clip(.28 + .35 * w + .35 * joint, 0, 1))

# ───────────── Papeles, rótulos y relojes ─────────────
A = 2048; atlas = Image.new('RGB', (A, A), '#cdbf9d'); cells = {}
F = lambda n, s: ImageFont.truetype(f'{FD}/{n}.ttf', s)
PF, OS, LL, TY, AB, CH, RY = 'playfair-display-700', 'oswald-500', 'limelight-400', 'special-elite-400', 'abril-fatface-400', 'caveat-brush-400', 'rye-400'
def put(name, im, x, y, w, h):
    im = im.resize((w, h), Image.LANCZOS); atlas.paste(im, (x, y)); cells[name] = [x + 1, y + 1, x + w - 1, y + h - 1]
def fit(d, box, text, font, col, anchor='mm', maxs=400):
    x0, y0, x1, y1 = box; s = maxs
    while s > 6:
        f = F(font, s); b = d.textbbox((0, 0), text, font=f)
        if b[2] - b[0] <= x1 - x0 and b[3] - b[1] <= y1 - y0: break
        s = int(s * .94)
    d.text(((x0 + x1) / 2, (y0 + y1) / 2), text, font=f, fill=col, anchor='mm'); return s
def age(im, k=.5, seed=0, warm=(1, .95, .82)):
    a = np.array(im.convert('RGB')).astype(np.float32) / 255; h, w = a.shape[:2]; r = np.random.default_rng(seed); n = lambda q: cv2.resize(r.random((q, q), np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
    e = np.minimum(np.minimum(*np.mgrid[0:h, 0:w][::-1]), np.minimum(w - 1 - np.mgrid[0:h, 0:w][1], h - 1 - np.mgrid[0:h, 0:w][0])) / min(w, h); v = np.clip(1 - e * 9, 0, 1) ** 1.5
    s = np.clip(n(5) * .6 + n(17) * .4 - .55, 0, 1) * 1.4 + v * .45; a = a * (1 - k * s[..., None] * np.float32([.3, .5, .8])) * np.float32(warm); a = a * (1 - k * .06 + k * .12 * r.random((h, w, 1), np.float32)); return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
def plate(text, w, h, bg, fg, font=OS, border=True, seed=1, sub=None):
    im = Image.new('RGB', (w * 2, h * 2), bg); d = ImageDraw.Draw(im); m = int(h * .14)
    if border: d.rounded_rectangle([m, m, w * 2 - m, h * 2 - m], h // 5, outline=fg, width=max(3, h // 18))
    b = (m * 3, m * 2, w * 2 - m * 3, h * 2 - m * 2)
    if sub: fit(d, (b[0], b[1], b[2], b[1] + (b[3] - b[1]) * .62), text, font, fg); fit(d, (b[0], b[1] + (b[3] - b[1]) * .68, b[2], b[3]), sub, OS, fg)
    else: fit(d, b, text, font, fg)
    return age(im, .28, seed, (1, 1, .97))
def grad(w, h, stops):
    t = np.linspace(0, 1, h)[:, None]; c = np.stack([np.interp(t[:, 0], [s for s, _ in stops], [int(q[i:i + 2], 16) for _, q in stops]) for i in (1, 3, 5)], 1); return Image.fromarray(np.repeat(c[:, None], w, 1).astype(np.uint8))
def hills(d, w, y, amp, col, seed, h, step=7):
    r = random.Random(seed); ph = [r.uniform(0, 6) for _ in range(4)]; pts = [(x, y + amp * (math.sin(x / w * 5 + ph[0]) * .6 + math.sin(x / w * 11 + ph[1]) * .3 + math.sin(x / w * 23 + ph[2]) * .1)) for x in range(0, w + step, step)]; d.polygon(pts + [(w, h), (0, h)], fill=col); return pts
def loco(d, x, y, s, col, light=None):
    """Silueta de la Mikado con ténder y coches; (x, y) = morro sobre el raíl, hacia la derecha."""
    X = lambda u, v: (x - u * s, y - v * s)
    d.polygon([X(0, .2), X(0, .5), X(.3, .9), X(.55, 1.55), X(1.2, 1.55), X(1.2, 1.7), X(4.6, 1.7), X(4.6, 1.95), X(6.1, 1.95), X(6.1, .45), X(.4, .35)], fill=col); d.rectangle([*X(1.15, 1.95), *X(.85, 1.5)], fill=col); d.rounded_rectangle([*X(3.1, 1.92), *X(2.0, 1.6)], int(s * .1), fill=col)
    d.polygon([X(6.3, .45), X(6.3, 1.75), X(8.6, 1.75), X(9, 1.3), X(9.6, 1.3), X(9.6, .45)], fill=col)
    for u in (.55, 1.5, 2.3, 3.1, 3.9, 4.9): r = .19 if u in (.55, 4.9) else .34; d.ellipse([*X(u + r, 2 * r), *X(u - r, 0)], fill=col)
    for u in (6.7, 7.3, 8.5, 9.1): d.ellipse([*X(u + .2, .4), *X(u - .2, 0)], fill=col)
    for k in range(3):
        b = 9.9 + k * 6.3; d.rounded_rectangle([*X(b + 6, 1.85), *X(b, .4)], int(s * .12), fill=col)
        for u in (.8, 1.4, 4.6, 5.2): d.ellipse([*X(b + u + .2, .4), *X(b + u - .2, 0)], fill=col)
        if light: [d.rectangle([*X(b + u + .5, 1.5), *X(b + u, 1.0)], fill=light) for u in (.4, 1.2, 2.0, 2.8, 3.6, 4.4, 5.2)]
def smoke(im, pts, col, r0, r1, al=150):
    l = Image.new('RGBA', im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(l); rr = random.Random(3)
    for i, (x, y) in enumerate(pts): r = r0 + (r1 - r0) * i / len(pts); [d.ellipse([x + a * r - r * .7, y + b * r - r * .7, x + a * r + r * .7, y + b * r + r * .7], fill=(*col, al)) for a, b in ((rr.uniform(-.6, .6), rr.uniform(-.5, .5)) for _ in range(4))]
    im.paste(l, (0, 0), l.filter(ImageFilter.GaussianBlur(3)))
W, H = 820, 1200
def frame(im, title, sub, bg, fg, tf=LL):
    d = ImageDraw.Draw(im); d.rectangle([0, H - 210, W, H], fill=bg); fit(d, (40, H - 195, W - 40, H - 85), title, tf, fg); fit(d, (60, H - 72, W - 60, H - 32), sub, OS, fg); d.rectangle([16, 16, W - 16, H - 16], outline=fg, width=5); return im
def posters():
    im = grad(W, H, [(0, '#f2b25a'), (.45, '#f6dca0'), (1, '#e9c98a')]); d = ImageDraw.Draw(im); d.ellipse([520, 170, 690, 340], fill='#fbf0cf')
    hills(d, W, 470, 90, '#7d9a86', 1, H); hills(d, W, 590, 70, '#4f7a62', 2, H); d.rectangle([0, 800, W, H], fill='#2f6f86'); [d.line([(x, y), (x + 60, y)], fill='#79aeb8', width=3) for x, y in ((random.randint(0, W), random.randint(815, 980)) for _ in range(60))]
    d.rectangle([0, 640, W, 668], fill='#6e5a48')
    for k in range(6): x = 20 + k * 150; d.rectangle([x, 660, x + 34, 860], fill='#8a7158'); d.pieslice([x + 34, 668, x + 150, 800], 180, 360, fill='#8a7158'); d.pieslice([x + 46, 684, x + 138, 800], 180, 360, fill='#4f7a62' if k % 2 else '#477058')
    smoke(im, [(560 - i * 38, 560 - i * 13 - 20 * math.sin(i)) for i in range(16)], (250, 240, 222), 22, 80); loco(ImageDraw.Draw(im), 640, 640, 32, '#25302f'); put('cartel_galicia', age(frame(im, 'GALICIA', 'DE LA SIERRA A LA RÍA · EN TREN', '#25302f', '#f3e3bd'), .5, 1), 0, 0, 410, 600)
    im = grad(W, H, [(0, '#5fb3c4'), (.5, '#bfe3dc'), (1, '#f3e2b4')]); d = ImageDraw.Draw(im); d.rectangle([0, 470, W, 760], fill='#1f7f99'); [d.line([(x, y), (x + random.randint(30, 110), y)], fill='#8fd0d4', width=4) for x, y in ((random.randint(0, W), random.randint(480, 750)) for _ in range(70))]
    d.polygon([(0, 760), (300, 720), (W, 780), (W, H), (0, H)], fill='#efd593'); d.polygon([(600, 470), (640, 380), (W, 350), (W, 500)], fill='#5e7b55'); d.polygon([(690, 372), (700, 180), (745, 180), (757, 372)], fill='#f6efe0'); [d.rectangle([698 - k * .3, 220 + k * 50, 748 + k, 243 + k * 50], fill='#c23a2b') for k in range(3)]; d.rectangle([698, 150, 748, 180], fill='#ffd86b'); d.polygon([(690, 150), (723, 120), (756, 150)], fill='#a2281f')
    cx, cy = 300, 640
    for k in range(8): d.pieslice([cx - 220, cy - 150, cx + 220, cy + 220], 180 + k * 22.5, 202.5 + k * 22.5, fill='#d6432f' if k % 2 else '#fbf2df')
    d.line([(cx, cy), (cx + 34, cy + 300)], fill='#6b4a2e', width=12); d.polygon([(150, 930), (420, 900), (470, 960), (180, 990)], fill='#2d5f8a'); d.ellipse([500, 850, 590, 940], fill='#d6432f'); d.pieslice([500, 850, 590, 940], 20, 110, fill='#fbf2df'); put('cartel_mar', age(frame(im, 'AL MAR', 'BILLETES DE BAÑOS · IDA Y VUELTA', '#1b4a63', '#fbeecb', AB), .5, 2), 410, 0, 410, 600)
    im = grad(W, H, [(0, '#0d1c33'), (.6, '#1f4a52'), (1, '#12302f')]); d = ImageDraw.Draw(im); [d.ellipse([x, y, x + 3, y + 3], fill='#dfe8d8') for x, y in ((random.randint(0, W), random.randint(0, 450)) for _ in range(110))]; d.ellipse([110, 110, 250, 250], fill='#f3ecc8'); d.ellipse([145, 95, 275, 225], fill='#12253a')
    for lay, col in ((0, '#1b4548'), (1, '#12332f'), (2, '#0a201d')):
        for k in range(12): x = random.randint(-40, W + 40); h = random.randint(260, 480) - lay * 40; y = 760 + lay * 90; [d.polygon([(x - 62 + q * 11, y - h * q / 5), (x + 62 - q * 11, y - h * q / 5), (x, y - h * (q + 1.7) / 5)], fill=col) for q in range(4)]
        hills(d, W, 760 + lay * 90, 16, col, lay + 5, H)
    d.rectangle([0, 868, W, 876], fill='#c9a56a'); loco(d, 720, 868, 30, '#050d0d', '#ffd27a'); g = Image.new('RGB', im.size, 0); q = ImageDraw.Draw(g)
    for _ in range(75): x, y, r = random.randint(20, W - 20), random.randint(380, 980), random.choice((3, 4, 6)); q.ellipse([x - r, y - r, x + r, y + r], fill='#ffe88a')
    q.polygon([(722, 830), (W, 790), (W, 890)], fill='#6e5a2c'); from PIL import ImageChops; im = ImageChops.add(ImageChops.add(im, g.filter(ImageFilter.GaussianBlur(11))), g.filter(ImageFilter.GaussianBlur(2))); put('cartel_bosque', age(frame(im, 'COYOTE JUNCTION', 'EL BOSQUE DE NOCHE · TREN DE LAS NUEVE', '#0a201d', '#f5dd92', RY), .4, 3), 820, 0, 410, 600)
    im = grad(W, H, [(0, '#2f7fa8'), (.6, '#a9d3dc'), (1, '#e8eee2')]); d = ImageDraw.Draw(im); d.polygon([(-50, 800), (300, 210), (420, 390), (560, 150), (900, 800)], fill='#5d7d92'); d.polygon([(300, 210), (210, 362), (270, 340), (310, 400), (350, 350), (420, 390)], fill='#f7f7f2'); d.polygon([(560, 150), (430, 368), (500, 330), (545, 430), (600, 340), (660, 420), (705, 358)], fill='#f7f7f2'); hills(d, W, 760, 40, '#3e6b4b', 9, H); hills(d, W, 850, 30, '#2c5038', 10, H)
    smoke(im, [(610 - i * 42, 740 - i * 20) for i in range(13)], (255, 255, 255), 18, 80, 170); d = ImageDraw.Draw(im); d.rectangle([0, 850, W, 860], fill='#4a3526'); loco(d, 700, 850, 34, '#7e1f1a', '#f6e3ad'); put('cartel_sierra', age(frame(im, 'LA SIERRA', 'NIEVE Y SOL · TRENES DIARIOS', '#7e1f1a', '#f7ecd0', AB), .5, 4), 1230, 0, 410, 600)

def boards():
    # gran cuadro de trenes
    w, h = 1640, 1000; im = Image.new('RGB', (w, h), '#1d2321'); d = ImageDraw.Draw(im); fit(d, (0, 18, w, 100), 'HORARIO DE TRENES', LL, '#f0d58c'); d.line([(40, 112), (w - 40, 112)], fill='#c79b45', width=5)
    st = ['RANCHO BRAVO', 'DRY GULCH', 'BROKEN WHEEL', 'COYOTE JUNCTION']; cl = ['CORREO', 'ÓMNIBUS', 'MIXTO', 'RÁPIDO', 'EXPRESO']; r = random.Random(12)
    for side, t in ((0, 'SALIDAS'), (1, 'LLEGADAS')):
        X = 40 + side * 800; fit(d, (X, 122, X + 760, 176), t, OS, '#f0d58c')
        for i, q in enumerate(('HORA', 'TREN', 'DESTINO' if not side else 'PROCEDENCIA', 'VÍA')): d.text((X + (10, 130, 320, 690)[i], 184), q, font=F(OS, 26), fill='#b9ad8c')
        t0 = 6 * 60 + (12 if side else 25)
        for k in range(12):
            y = 226 + k * 61; d.rectangle([X, y, X + 760, y + 54], fill='#2a3230' if k % 2 else '#232a28'); t0 += r.randint(48, 105); hh = f'{t0 // 60 % 24:02d}.{t0 % 60 // 5 * 5:02d}'
            for q, x, c in ((hh, 10, '#f7efd6'), (cl[r.randrange(5)], 130, '#e6c36a'), (st[(k * 2 + side) % 3], 320, '#f7efd6'), (str(1 + (k % 5 == 3)), 706, '#e6c36a')): d.text((X + x, y + 4), q, font=F(OS, 34), fill=c)
    put('horario', age(im, .3, 5, (1, 1, .95)), 0, 600, 820, 500)
    # mapa de la línea
    im = Image.new('RGB', (1200, 1000), '#e9dcb9'); d = ImageDraw.Draw(im); d.rectangle([24, 24, 1176, 976], outline='#5b4630', width=6); d.polygon([(30, 790), (300, 760), (600, 800), (900, 770), (1170, 810), (1170, 970), (30, 970)], fill='#a9c6c4'); [hills(d, 1, 0, 0, '#000', 0, 0, 1) for _ in ()]
    for _ in range(110): x, y = random.randint(60, 1130), random.randint(130, 740); d.line([(x, y), (x + 9, y - 16), (x + 18, y)], fill='#8a9a6a', width=3)
    P = [(300 + 0, 640), (520, 650), (800, 620), (1010, 500), (1020, 330), (830, 210), (560, 200), (290, 230), (150, 400), (190, 560), (300, 640)]; pts = []
    for i in range(len(P) - 1):
        a, b, c, e = P[i - 1 if i else -2], P[i], P[i + 1], P[(i + 2) % (len(P) - 1)]
        for k in range(12): t = k / 12; pts.append(tuple(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3) for j in (0, 1)))
    pts.append(pts[0]); d.line(pts, fill='#2a211a', width=13); d.line(pts, fill='#e9dcb9', width=5); [d.line(pts[i:i + 2], fill='#2a211a', width=7) for i in range(0, len(pts) - 1, 4)]; d.line([(620, 60), (600, 330), (660, 520), (600, 800)], fill='#7fa9b0', width=10, joint='curve')
    for (x, y), t in (((520, 650), 'Coyote Junction'), ((1010, 500), 'Dry Gulch'), ((560, 200), 'Broken Wheel'), ((190, 560), 'Rancho Bravo')): d.ellipse([x - 16, y - 16, x + 16, y + 16], fill='#a3261c', outline='#2a211a', width=4); d.text((x + (24 if x < 900 else -24), y + 34), t, font=F(PF, 40), fill='#3a2a1a', anchor='lm' if x < 900 else 'rm')
    fit(d, (150, 40, 1050, 110), 'PLANO GENERAL DE LA LÍNEA', PF, '#5b2a1a'); d.text((600, 900), 'M A R', font=F(PF, 64), fill='#4e7f86', anchor='mm'); put('mapa', age(im, .75, 6), 820, 600, 480, 400)
    # precios
    im = Image.new('RGB', (700, 1000), '#f0e6cb'); d = ImageDraw.Draw(im); fit(d, (40, 30, 660, 110), 'TARIFAS', AB, '#7e1f1a'); d.line([(40, 122), (660, 122)], fill='#7e1f1a', width=4); [d.text((x, 140), t, font=F(OS, 30), fill='#7e1f1a', anchor='ma') for x, t in ((440, '1.ª'), (530, '2.ª'), (620, '3.ª'))]
    for k, (t, a) in enumerate((('Rancho Bravo', 14), ('Dry Gulch', 19), ('Broken Wheel', 23), ('Vuelta completa', 41), ('Ida y vuelta', 26), ('Niños', 7), ('Perros', 5), ('Equipaje, 10 kg', 3), ('Bultos', 6), ('Andén', 1))):
        y = 200 + k * 64; d.text((44, y), t, font=F('playfair-display-400', 36), fill='#2d2219'); [d.text((x, y), f'{a * m:.2f}'.replace('.', ','), font=F(TY, 31), fill='#2d2219', anchor='ma') for x, m in ((440, 1.6), (530, 1), (620, .65))]; d.line([(44, y + 52), (656, y + 52)], fill='#cbb98f', width=2)
    d.text((350, 930), 'Precios en pesetas. Conserve su billete.', font=F(TY, 25), fill='#6a5238', anchor='mm'); put('tarifas', age(im, .5, 7), 1300, 600, 280, 400)
    # pizarra de la cantina
    im = Image.new('RGB', (700, 1000), '#22302a'); a = np.array(im).astype(np.float32) + rng.normal(0, 5, (1000, 700, 1)) + cv2.resize(rng.random((9, 7), np.float32), (700, 1000), interpolation=cv2.INTER_CUBIC)[..., None] * 26; im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(im); fit(d, (60, 40, 640, 150), 'Cantina', CH, '#f4efdf'); d.line([(120, 165), (580, 158)], fill='#e6c36a', width=5)
    for k, (t, p) in enumerate((('Café solo', '1,50'), ('Café con leche', '2'), ('Chocolate', '3'), ('Caldo gallego', '5'), ('Empanada', '4'), ('Tortilla', '4'), ('Bocadillo jamón', '6'), ('Vino, el vaso', '1'), ('Orujo', '2'))): d.text((60, 200 + k * 78), t, font=F(CH, 58), fill='#efe9da'); d.text((645, 200 + k * 78), p, font=F(CH, 58), fill='#f0cf7c', anchor='ra')
    put('pizarra', im, 1580, 600, 280, 400)
    # periódico y calendario
    im = Image.new('RGB', (700, 960), '#e6dec8'); d = ImageDraw.Draw(im); fit(d, (30, 20, 670, 110), 'El Correo del Valle', PF, '#1d1a16'); d.line([(30, 122), (670, 122)], fill='#1d1a16', width=4); fit(d, (30, 135, 670, 205), 'LLEGA LA MIKADO', OS, '#1d1a16'); ph = grad(620, 260, [(0, '#b9b2a0'), (1, '#8f8878')]); smoke(ph, [(420 - i * 35, 110 - i * 5) for i in range(11)], (228, 222, 208), 14, 46); loco(ImageDraw.Draw(ph), 520, 225, 26, '#24211d'); im.paste(ph, (40, 220)); r = random.Random(8)
    for c in range(4):
        for y in range(500, 930, 13):
            if r.random() > .06: d.line([(40 + c * 158, y), (40 + c * 158 + r.randint(100, 142), y)], fill='#6b6456', width=5)
    put('periodico', age(im, .3, 8), 1640, 0, 204, 280); im = Image.new('RGB', (500, 700), '#f3ead2'); d = ImageDraw.Draw(im); d.rectangle([0, 0, 500, 170], fill='#7e1f1a'); fit(d, (30, 20, 470, 150), 'DICIEMBRE', OS, '#f3ead2'); fit(d, (80, 200, 420, 480), '23', AB, '#2b211a')
    for k in range(31): d.text((62 + (k + 1) % 7 * 63, 510 + (k + 1) // 7 * 38), str(k + 1), font=F(OS, 27), fill='#a3261c' if (k + 1) % 7 == 6 else '#2b211a', anchor='mm')
    put('calendario', age(im, .3, 9), 1844, 0, 204, 280)
    # esfera de reloj (agujas aparte, son geometría)
    s = 1000; im = Image.new('RGB', (s, s), '#f1e9d3'); d = ImageDraw.Draw(im); d.ellipse([14, 14, 986, 986], outline='#241c14', width=12); d.ellipse([60, 60, 940, 940], outline='#241c14', width=4)
    for k in range(60): a = k * math.pi / 30; r0 = 400 if k % 5 == 0 else 424; d.line([(500 + 440 * math.sin(a), 500 - 440 * math.cos(a)), (500 + r0 * math.sin(a), 500 - r0 * math.cos(a))], fill='#241c14', width=12 if k % 5 == 0 else 5)
    for k, t in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')): a = k * math.pi / 6; q = Image.new('L', (220, 140), 0); ImageDraw.Draw(q).text((110, 70), t, font=F(PF, 98), fill=255, anchor='mm'); q = q.rotate(-math.degrees(a), expand=True, resample=Image.BICUBIC); im.paste(Image.new('RGB', q.size, '#241c14'), (int(500 + 330 * math.sin(a) - q.width / 2), int(500 - 330 * math.cos(a) - q.height / 2)), q)
    fit(d, (390, 640, 610, 690), 'P. GARNIER', PF, '#5a4632') if 0 else fit(d, (380, 640, 620, 690), 'Coyote Junction', RY, '#5a4632'); put('reloj', age(im, .35, 10), 1640, 280, 320, 320)

def signs():
    y = 1104; B, W_, G, C, R_ = '#1c3b66', '#f5efdc', '#24493c', '#efe3c4', '#8c2018'
    put('nombre', plate('COYOTE JUNCTION', 1000, 150, '#5a3218', '#f6e2ae', RY), 0, y, 1000, 150); put('estacion', plate('ESTACIÓN', 620, 150, G, '#f0d58c', LL), 1004, y, 620, 150); put('cantina', plate('CANTINA', 400, 150, R_, '#f6e2ae', LL), 1628, y, 418, 150); y += 154
    for i, (n, t, bg, fg) in enumerate((('espera', 'SALA DE ESPERA', B, W_), ('billetes', 'DESPACHO DE BILLETES', G, '#f0d58c'), ('jefe', 'JEFE DE ESTACIÓN', B, W_), ('salida', 'SALIDA', B, W_))): put(n, plate(t, 508, 96, bg, fg, seed=20 + i), i * 512, y, 508, 96)
    y += 100
    for i, (n, t, bg, fg) in enumerate((('andenes', 'A LOS ANDENES', B, W_), ('privado', 'PRIVADO', W_, R_), ('equipajes', 'EQUIPAJES', G, '#f0d58c'), ('prensa', 'PRENSA Y LIBROS', R_, '#f6e2ae'))): put(n, plate(t, 508, 96, bg, fg, seed=30 + i), i * 512, y, 508, 96)
    y += 100
    for i, (n, t) in enumerate((('peligro', 'PROHIBIDO CRUZAR LAS VÍAS'), ('fumar', 'NO ESCUPIR EN EL SUELO'))): put(n, plate(t, 508, 80, W_, B, seed=40 + i), i * 512, y, 508, 80)
    for i, (t, bg, fg) in enumerate((('VINO TINTO', '#e9dcb8', '#6e1d1a'), ('ANÍS', '#d7e4dc', '#1c3b66'), ('ORUJO', '#efe3c4', '#24493c'), ('SIDRA', '#e7cf6d', '#3a2a1a'), ('COÑAC', '#2b1a12', '#e6c36a'), ('VERMÚ', '#8c2018', '#f6e2ae'))): put(f'etiqueta{i}', plate(t, 160, 80, bg, fg, AB, seed=50 + i), 1024 + i * 164, y, 160, 80)
    y += 84
    put('correos', plate('CORREOS Y TELÉGRAFOS', 508, 96, '#e8ac20', '#7e1f1a', OS, seed=80), 822, 1003, 508, 96); im = Image.new('RGB', (840, 288), '#2a1a10'); d = ImageDraw.Draw(im); r = random.Random(5)
    for i in range(12):
        for j in range(4):
            x0, y0_ = 6 + i * 70, 6 + j * 71; d.rectangle([x0, y0_, x0 + 62, y0_ + 63], fill='#150d08')
            for k in range(r.randint(0, 7)): c = r.choice(('#efe6cf', '#e2d3ae', '#cfd8dc', '#d9b48a', '#f4eede')); x = x0 + 3 + k * 8 + r.randint(0, 2); d.rectangle([x, y0_ + r.randint(6, 24), x + 6, y0_ + 62], fill=c)
    put('cartas', age(im, .3, 81), 1334, 1003, 280, 96)
    # cuadros al óleo sencillos, lomos de libros, bandera, billetes
    for i in range(3):
        im = grad(640, 440, [((0, '#d8b98a'), (1, '#8f8a6a')), ((0, '#7d9bb0'), (1, '#c9b48e')), ((0, '#3b3a52'), (1, '#b56a4a'))][i]); d = ImageDraw.Draw(im); [hills(d, 640, 220 + k * 55, 45 - k * 9, [('#6f7f68', '#4e5f45', '#39452f'), ('#66808a', '#5b6b45', '#6d5a34'), ('#4a3a4c', '#33293a', '#1f1a22')][i][k], 60 + i * 5 + k, 440) for k in range(3)]
        a = cv2.medianBlur(np.array(im), 9); a = np.clip(a + cv2.GaussianBlur(np.random.default_rng(i).normal(0, 60, a.shape).astype(np.float32), (0, 0), 3) * 1.2, 0, 255).astype(np.uint8); put(f'cuadro{i}', age(Image.fromarray(cv2.bilateralFilter(a, 9, 60, 9)), .55, 60 + i), i * 324, y, 320, 220)
    im = Image.new('RGB', (1000, 440), '#1a120c'); d = ImageDraw.Draw(im); x = 0; r = random.Random(77)
    while x < 1000:
        bw = r.randint(26, 58); c = r.choice(('#5a2418', '#24402f', '#1f3350', '#6b4a24', '#3a2a22', '#7a6a48', '#4a1f2c')); h0 = r.randint(0, 70); d.rectangle([x, h0, x + bw - 3, 440], fill=c); [d.rectangle([x + 2, q, x + bw - 5, q + 6], fill='#c79b45') for q in (h0 + 50, h0 + 70, 380)]; x += bw
    put('libros', age(im, .3, 70), 972, y, 500, 220); im = Image.new('RGB', (560, 440), '#3a2618'); d = ImageDraw.Draw(im)
    for i in range(8):
        for j in range(5): c = r.choice(('#e4c48a', '#c98a6a', '#9ab59a', '#d9d2b8', '#b8a0b0')); d.rectangle([8 + i * 69, 8 + j * 87, 70 + i * 69, 88 + j * 87], fill=c); [d.line([(14 + i * 69, 22 + j * 87 + q * 14), (64 + i * 69 - (q % 2) * 14, 22 + j * 87 + q * 14)], fill='#4a3a2a', width=4) for q in range(4)]
    put('billetero', age(im, .3, 71), 1476, y, 280, 220); im = Image.new('RGB', (560, 440), '#efe6cf'); d = ImageDraw.Draw(im); [d.line([(30, 60 + k * 26), (530 - r.randint(0, 160), 60 + k * 26)], fill='#4b5470', width=3) for k in range(14)]; d.line([(80, 0), (80, 440)], fill='#b5564a', width=3); put('papel', age(im, .4, 72), 1760, y, 280, 220); y += 224
    # azulejo de zócalo (cenefa) y piel de jamón no hacen falta: colores lisos teñibles
    put('blanco', Image.new('RGB', (64, 64), '#ffffff'), 0, y, 64, 64); print('altura usada', y + 64)

# SOLO="nombre horario …" rehace esos recortes sobre el atlas que ya hay, sin los escaneos
ONLY = os.environ.get('SOLO', '').split()
if not ONLY: surfaces()
posters(); boards(); signs()
if ONLY:
    base = Image.open(f'{OUT}/st_atlas_a.webp').convert('RGB')
    for k in ONLY: x0, y0, x1, y1 = cells[k]; base.paste(atlas.crop((x0 - 1, y0 - 1, x1 + 1, y1 + 1)), (x0 - 1, y0 - 1))
    cv2.imwrite(f'{OUT}/st_atlas_a.webp', cv2.cvtColor(np.array(base), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_WEBP_QUALITY, 90]); raise SystemExit
a = cv2.cvtColor(np.array(atlas), cv2.COLOR_RGB2BGR); cv2.imwrite(f'{OUT}/st_atlas_a.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 84]); os.makedirs(f'{HERE}/tex', exist_ok=True); json.dump({k: [v[0] / A, 1 - v[3] / A, v[2] / A, 1 - v[1] / A] for k, v in cells.items()}, open(f'{HERE}/tex/st_atlas.json', 'w'))
d = Image.open(f'{HERE}/tex/rail_decals.png'); d.save(f'{OUT}/st_dirt_a.webp', quality=80)
print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT) if f.startswith('st_')) / 1e6, 'MB')
