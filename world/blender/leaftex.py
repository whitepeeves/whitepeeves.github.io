"""Atlas de ramitas con hojas, una textura por especie (con transparencia)."""
import math, random, os
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); TEX = os.path.join(HERE, 'tex')
S = 1024

def outline(kind, rng, n=40):
    """Contorno de una hoja de largo 1 a lo largo de +x (semiancho arriba)."""
    top, bot = [], []
    for i in range(n + 1):
        t = i / n
        if kind == 'oak':
            w = 0.30 * math.sin(math.pi * t ** 0.8) * (1 + 0.34 * math.sin(t * math.pi * 7.5 - 0.6))
        elif kind == 'birch':
            w = 0.40 * math.sin(math.pi * t ** 0.55) * (1 - t * 0.25) * (1 + 0.07 * ((i % 3) - 1))
        else:
            w = 0.27 * math.sin(math.pi * t ** 0.75) * (1 + 0.035 * ((i % 2) * 2 - 1))
        w = max(0, w) * rng.uniform(0.96, 1.04)
        top.append((t, w)); bot.append((t, -w * rng.uniform(0.9, 1.0)))
    return top, bot

def place(pts, x, y, a, L, curl):
    c, s = math.cos(a), math.sin(a)
    out = []
    for t, w in pts:
        px, py = t * L, (w + curl * t * t) * L
        out.append((x + px * c - py * s, y + px * s + py * c))
    return np.array(out, np.float32)

def fill(img, poly, color):
    cv2.fillPoly(img, [np.round(poly * 16).astype(np.int32)], (*[int(v) for v in color], 255), cv2.LINE_AA, 4)

def line(img, a, b, color, w):
    cv2.line(img, (int(a[0] * 16), int(a[1] * 16)), (int(b[0] * 16), int(b[1] * 16)), (*[int(v) for v in color], 255), max(1, int(w)), cv2.LINE_AA, 4)

BASE = {'oak': (38, 108, 70), 'birch': (48, 138, 112), 'cherry': (178, 160, 236)}   # BGR

def leaf(img, kind, rng, x, y, a, L, depth):
    top, bot = outline(kind, rng)
    curl = rng.uniform(-0.12, 0.12)
    base = np.array(BASE[kind], float)
    k = (0.55 + 0.5 * depth) * rng.uniform(0.85, 1.15)
    warm = rng.random()
    base = base * k + np.array((-8, 8, 22)) * max(0, warm - 0.55) * 1.6
    base = np.clip(base, 0, 255)
    pt, pb = place(top, x, y, a, L, curl), place(bot, x, y, a, L, curl)
    mid = place([(i / 20, 0) for i in range(21)], x, y, a, L, curl)
    fill(img, np.vstack([pt, pb[::-1]]), np.clip(base * 0.86, 0, 255))
    fill(img, np.vstack([pt, mid[::-1]]), np.clip(base * 1.08, 0, 255))
    vein = np.clip(base * 1.35 + 14, 0, 255)
    for i in range(len(mid) - 1): line(img, mid[i], mid[i + 1], vein, 2.6 - 2 * i / len(mid))
    for i in range(3, 17, 3):
        for side in (top, bot):
            j = min(len(side) - 1, int((i / 20 + 0.14) * (len(side) - 1)))
            tip = place([(side[j][0], side[j][1] * 0.82)], x, y, a, L, curl)[0]
            line(img, mid[i], tip, np.clip(base * 1.18 + 6, 0, 255), 1)

def blossom(img, rng, x, y, r, depth):
    k = 0.72 + 0.3 * depth
    rot = rng.random() * 6.28
    tone = np.array(rng.choice([(206, 190, 250), (224, 214, 255), (186, 160, 240)])) * k
    for p in range(5):
        a = rot + p * 2 * math.pi / 5 + rng.uniform(-0.08, 0.08)
        pts = [(0, 0)]
        for i in range(13):
            u = -1 + i / 6
            rr = 1.0 - 0.16 * max(0, 1 - abs(u) * 4)
            pts.append((r * rr * math.cos(u * 0.62), r * rr * math.sin(u * 0.62)))
        c, s = math.cos(a), math.sin(a)
        poly = np.array([(x + px * c - py * s, y + px * s + py * c) for px, py in pts], np.float32)
        fill(img, poly, np.clip(tone * rng.uniform(0.95, 1.05), 0, 255))
        line(img, (x, y), (x + c * r * 0.6, y + s * r * 0.6), np.clip(tone * 0.86, 0, 255), 1)
    cv2.circle(img, (int(x), int(y)), max(2, int(r * 0.2)), (int(90 * k), int(110 * k), int(205 * k), 255), -1, cv2.LINE_AA)
    for i in range(6):
        a = rng.random() * 6.28; d = r * rng.uniform(0.2, 0.45)
        cv2.circle(img, (int(x + math.cos(a) * d), int(y + math.sin(a) * d)), 2, (60, 190, 240, 255), -1, cv2.LINE_AA)

def needles(img, rng, p, q, depth, length):
    d = np.subtract(q, p); n = int(np.hypot(*d) / 3.2) + 2
    ang = math.atan2(d[1], d[0])
    for i in range(n):
        t = i / n
        o = (p[0] + d[0] * t, p[1] + d[1] * t)
        for side in (-1, 1):
            a = ang + side * rng.uniform(0.45, 1.05)
            L = length * rng.uniform(0.7, 1.1) * (1 - 0.35 * t)
            k = (0.55 + 0.55 * depth) * rng.uniform(0.75, 1.3)
            line(img, o, (o[0] + math.cos(a) * L, o[1] + math.sin(a) * L), np.clip(np.array((46, 92, 46)) * k, 0, 255), rng.choice([2, 2, 3]))

def sprig(kind, seed):
    rng = random.Random(seed)
    img = np.zeros((S, S, 4), np.uint8)
    wood = (34, 52, 72)
    if kind == 'pine':
        # rama plana: eje de izquierda a derecha con ramillas a los lados
        axis = [(20 + 940 * i / 12, S / 2 + 40 * math.sin(i * 0.5) * i / 12 + (i / 12) ** 2 * 30) for i in range(13)]
        for layer in range(3):
            depth = layer / 2
            for i in range(1, 12):
                p = axis[i]; t = i / 12
                for side in (-1, 1):
                    L = 420 * (1 - t * 0.72) * rng.uniform(0.75, 1.05)
                    a = side * rng.uniform(0.65, 1.0)
                    q = (p[0] + math.cos(a) * L * 0.8, p[1] + math.sin(a) * L)
                    if layer == 2: line(img, p, q, wood, 5)
                    needles(img, rng, p, q, depth, 46)
        for i in range(12):
            line(img, axis[i], axis[i + 1], wood, 14 - i)
            needles(img, rng, axis[i], axis[i + 1], 0.9, 52)
        return img
    size = {'oak': (78, 122), 'birch': (60, 96), 'cherry': (64, 100)}[kind]
    twigs = []
    root = (S / 2, S * 0.97)
    for b in range(9):
        a = -math.pi / 2 + (b - 4) * 0.34 + rng.uniform(-0.15, 0.15)
        L = S * rng.uniform(0.45, 0.82) * (1 - abs(b - 4) * 0.045)
        bend = rng.uniform(-0.35, 0.35)
        pts = []
        for i in range(8):
            t = i / 7
            aa = a + bend * t
            pts.append((root[0] + math.cos(aa) * L * t, root[1] + math.sin(aa) * L * t))
        twigs.append(pts)
    for pts in twigs:
        for i in range(7): line(img, pts[i], pts[i + 1], wood, 9 - i)
    count = {'oak': 230, 'birch': 280, 'cherry': 95}[kind]
    spots = []
    for k in range(count):
        pts = rng.choice(twigs); i = rng.randint(1, 7)
        t = rng.random()
        p = (pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t)
        spots.append((p, math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])))
    for k, (p, ang) in enumerate(spots):
        depth = k / count
        a = ang + rng.choice([-1, 1]) * rng.uniform(0.3, 1.4)
        stem = rng.uniform(10, 34)
        q = (p[0] + math.cos(a) * stem, p[1] + math.sin(a) * stem)
        line(img, p, q, (40, 80, 70), 3)
        L = rng.uniform(*size)
        if q[0] + math.cos(a) * L < 8 or q[0] + math.cos(a) * L > S - 8 or q[1] + math.sin(a) * L < 8: L *= 0.55
        if kind == 'cherry':
            leaf(img, 'birch', rng, q[0], q[1], a, L * 0.6, depth * 0.35) if rng.random() < 0.3 else None
            for j in range(3):
                blossom(img, rng, q[0] + rng.uniform(-42, 42), q[1] + rng.uniform(-42, 42), rng.uniform(22, 34), depth)
        else:
            leaf(img, kind, rng, q[0], q[1], a + rng.uniform(-0.2, 0.2), L, depth)
    return img

def bleed(img):
    # el color se extiende bajo la transparencia: sin halos oscuros al reducir
    a = img[..., 3:].astype(np.float32) / 255; c = img[..., :3].astype(np.float32)
    mean = (c * a).sum((0, 1)) / a.sum()
    pc = cv2.GaussianBlur(c * a, (0, 0), 9); pa = cv2.GaussianBlur(a, (0, 0), 9)[..., None]
    fillc = np.where(pa > 0.02, pc / np.maximum(pa, 1e-4), mean)
    img[..., :3] = np.where(a > 0.5, c, fillc).astype(np.uint8)
    return img

for i, kind in enumerate(['oak', 'birch', 'cherry', 'pine']):
    cv2.imwrite(f'{TEX}/leaves_{kind}.png', bleed(sprig(kind, 100 + i)))
    print(kind)
