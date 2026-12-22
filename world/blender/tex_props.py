"""Texturas de madera vieja, pintura desconchada, paja, barro, óxido y enlucido sucio."""
import numpy as np, cv2, random, os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'texgen.py')).read()
exec(src[:src.index('def log_side')])

def wood(seed, planks_n=5):
    """Tablas a lo largo de u (horizontal): vetas, nudos, grietas y juntas."""
    g = fbm(beta=2.3, seed=seed, stretch=(14.0, 1.0))
    g2 = fbm(beta=1.6, seed=seed + 1, stretch=(30.0, 1.0))
    y = (np.arange(N)[:, None] / N) * planks_n
    idx = np.floor(y).astype(int) % planks_n
    rng = np.random.default_rng(seed)
    shade = rng.uniform(0.78, 1.12, planks_n)[idx]
    joint = smoothstep(0.0, 0.035, np.minimum(y % 1, 1 - y % 1)) * np.ones((1, N))
    cracks = smoothstep(0.80, 0.93, ridged(fbm(beta=2.0, seed=seed + 2, stretch=(22.0, 1.0)))) * smoothstep(0.5, 0.75, fbm(beta=2.4, seed=seed + 3))
    t = np.clip(g * 0.75 + g2 * 0.35, 0, 1)
    height = joint * (0.6 + g2 * 0.3) - cracks * 0.35
    return t, shade * np.ones((1, N)), joint, cracks, height

t, shade, joint, cracks, h = wood(11)
base = ramp(t, [(0.2, '#4d4236'), (0.5, '#877764'), (0.8, '#b4a58d')])
grime = fbm(beta=2.6, seed=15)[..., None]
drift = base * shade[..., None] * (0.55 + 0.45 * joint[..., None]) * (1 - cracks[..., None] * 0.6) * (0.75 + grime * 0.45)
save('drift', drift, h, np.clip(0.8 + t * 0.15, 0, 1), 4.0)

for name, paint, seed, amount in (('paint_navy', '#2a4f73', 21, 0.55), ('paint_crimson', '#8e2b21', 31, 0.55), ('paint_moss', '#3b6650', 41, 0.55), ('paint_cream', '#d9d2bd', 51, 0.58), ('barnwood', '#7e2b1f', 61, 0.6)):
    t, shade, joint, cracks, h = wood(seed)
    bare = ramp(t, [(0.2, '#43372b'), (0.5, '#7a6852'), (0.8, '#a89478')])
    n = fbm(beta=2.2, seed=seed + 7, stretch=(4.0, 1.0)) * 0.7 + fbm(beta=1.2, seed=seed + 8) * 0.3
    coat = smoothstep(amount + 0.09, amount + 0.02, n) * (1 - cracks)
    fade = fbm(beta=2.8, seed=seed + 9)[..., None]
    col = hexrgb(paint)[None, None, :] * (0.72 + fade * 0.5) * (0.9 + t[..., None] * 0.2)
    out = (bare * (1 - coat[..., None]) + col * coat[..., None]) * shade[..., None] * (0.55 + 0.45 * joint[..., None])
    save(name, out, h + coat * 0.12, np.clip(0.9 - coat * 0.3, 0, 1), 4.0)
    if name == 'barnwood':
        # las mismas tablas en vertical
        for part in ('albedo', 'normal', 'mr'):
            im = cv2.imread(f'{OUT}/barnwood_{part}.jpg')
            r = cv2.rotate(im, cv2.ROTATE_90_CLOCKWISE)
            if part == 'normal':
                x, y_ = r[..., 2].copy(), r[..., 1].copy()
                r[..., 2] = y_; r[..., 1] = 255 - x
            cv2.imwrite(f'{OUT}/barnwood_{part}.jpg', r)

def strands(seed, count, lengths, colors, ground, widths=(2, 5)):
    rng = random.Random(seed)
    img = np.zeros((N, N, 3), np.uint8); img[:] = ground
    hgt = np.zeros((N, N), np.uint8)
    for i in range(count):
        x, y = rng.uniform(0, N), rng.uniform(0, N)
        a = rng.gauss(0.25, 0.75); L = rng.uniform(*lengths)
        x2, y2 = x + np.cos(a) * L, y + np.sin(a) * L
        c = np.array(rng.choice(colors), float) * rng.uniform(0.7, 1.15) * (0.6 + 0.5 * i / count)
        c = [int(v) for v in np.clip(c, 0, 255)]
        w = rng.randint(*widths)
        for dx in (-N, 0, N):
            for dy in (-N, 0, N):
                p, q = (int(x + dx), int(y + dy)), (int(x2 + dx), int(y2 + dy))
                if max(p[0], q[0]) < 0 or min(p[0], q[0]) >= N or max(p[1], q[1]) < 0 or min(p[1], q[1]) >= N: continue
                cv2.line(img, p, q, c, w, cv2.LINE_AA)
                cv2.line(hgt, p, q, int(80 + 175 * i / count), w, cv2.LINE_AA)
    return img[..., ::-1].astype(np.float32) / 255, hgt.astype(np.float32) / 255

alb, h = strands(3, 9000, (50, 190), [(86, 180, 214), (70, 150, 190), (110, 200, 228), (50, 110, 140)], (30, 70, 100))
save('straw', alb, h, np.full((N, N), 0.85, np.float32), 2.5)

clods = fbm(beta=2.0, seed=71); fine = fbm(beta=1.1, seed=72); wet = smoothstep(0.55, 0.4, fbm(beta=2.8, seed=73))
alb = ramp(clods * 0.7 + fine * 0.3, [(0.25, '#241a10'), (0.55, '#4f3a22'), (0.8, '#72573a')]) * (1 - wet[..., None] * 0.35)
s_alb, s_h = strands(5, 700, (25, 90), [(70, 150, 185), (50, 100, 130)], (0, 0, 0), (1, 3))
m = (s_h > 0.2)[..., None]
alb = np.where(m, s_alb, alb)
save('mud', alb.astype(np.float32), np.maximum(clods * (1 - wet * 0.8), s_h * 0.7), np.clip(0.95 - wet * 0.65, 0, 1).astype(np.float32), 4.5)

n = fbm(beta=2.0, seed=81); f = fbm(beta=0.9, seed=82)
rust = smoothstep(0.45, 0.65, n)
alb = ramp(f, [(0.2, '#17181a'), (0.8, '#383b3f')]) * (1 - rust[..., None]) + ramp(f, [(0.2, '#4a2010'), (0.6, '#8a4520'), (0.9, '#b06a30')]) * rust[..., None]
save('rust', alb.astype(np.float32), f * 0.5 + rust * 0.3, (0.45 + rust * 0.45).astype(np.float32), 2.0, size=512)

# enlucido del faro: blanco y rojo con chorretones de sal y desconchones
for name, paint, seed in (('lh_white', '#e6e1d4', 91), ('lh_red', '#9e3428', 93)):
    big = fbm(beta=2.6, seed=seed); grain = fbm(beta=1.0, seed=seed + 1)
    streak = smoothstep(0.45, 0.85, fbm(beta=2.0, seed=seed + 2, stretch=(1.0, 12.0)))
    chip = smoothstep(0.70, 0.73, fbm(beta=2.2, seed=seed + 3))
    col = hexrgb(paint)[None, None, :] * (0.82 + big[..., None] * 0.28) * (0.93 + grain[..., None] * 0.12) * (1 - streak[..., None] * 0.22)
    stone = ramp(grain, [(0.2, '#6d6557'), (0.8, '#a89e8b')])
    out = col * (1 - chip[..., None]) + stone * chip[..., None]
    save(name, out.astype(np.float32), (grain * 0.25 + (1 - chip) * 0.5).astype(np.float32), (0.75 + chip * 0.2).astype(np.float32), 3.0)
