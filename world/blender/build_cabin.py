import sys, math, random
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import *

random.seed(12)
reset()

MATS = [
    pbr_material('log_side', 'log_side'), pbr_material('log_end', 'log_end'),
    pbr_material('shingles', 'shingles'), pbr_material('stone', 'stone'),
    pbr_material('stone_chimney', 'stone_chimney'), pbr_material('planks', 'planks'),
    pbr_material('planks_dark', 'planks_dark'), pbr_material('door', 'door'),
    pbr_material('iron', color=hexc('#2a2a2a'), rough=0.45, metal=0.8),
    pbr_material('brass', color=hexc('#c8963c'), rough=0.3, metal=0.9),
    pbr_material('clay', color=hexc('#a8957a'), rough=1.0),
    pbr_material('petal_pink', color=hexc('#f2688c'), rough=0.6),
    pbr_material('petal_yellow', color=hexc('#f7c93a'), rough=0.6),
    pbr_material('petal_white', color=hexc('#f4eee0'), rough=0.6),
    pbr_material('leaf', color=hexc('#3d7a2a'), rough=0.75),
    pbr_material('terracotta', color=hexc('#b05c38'), rough=0.9),
]
(LOG, END, SHG, STONE, CHIM, PLK, DARK, DOOR, IRON, BRASS, CLAY, PINK, YEL, WHITE, LEAF, POT) = range(len(MATS))

B = Builder('cabin_body', MATS)

# Coordenadas "de juego": x derecha, y arriba, zf hacia el frente. En Blender: (x, -zf, y)
def P(x, y, zf): return (x, -zf, y)
def box(x, y, zf, sx, sy, sz, mat, **kw): B.box(P(x, y, zf), (sx, sz, sy), mat, **kw)

W, D, BASE = 7.2, 5.6, 0.38
R, S, ROWS = 0.19, 0.335, 9
TOP = BASE + 2 * R + (ROWS - 1) * S          # 3.44
ROOF_Y = TOP + 0.04
HD, HW = D / 2, W / 2

# ── Huecos: (centro, ancho, y0, y1) por pared
front_open = [(0.0, 1.24, 0.0, BASE + 2.34), (-2.35, 1.46, BASE + 1.08, BASE + 2.42), (2.35, 1.46, BASE + 1.08, BASE + 2.42)]
back_open = [(0.0, 1.3, BASE + 1.1, BASE + 2.35)]
side_open = [(0.1, 1.2, BASE + 1.1, BASE + 2.35)]

def segments(a, b, openings, y0, y1):
    cuts = sorted((c - w / 2, c + w / 2) for c, w, oy0, oy1 in openings if y1 > oy0 + 0.04 and y0 < oy1 - 0.04)
    out, cur = [], a
    for l, r in cuts:
        if l - cur > 0.12: out.append((cur, l))
        cur = max(cur, r)
    if b - cur > 0.12: out.append((cur, b))
    return out

def log_x(x0, x1, y, zf):
    r = R * random.uniform(0.95, 1.05)
    B.cylinder(P((x0 + x1) / 2, y, zf), r, x1 - x0, LOG, axis='X', segs=18, uv_wrap=(1, 1.25), cap_mat=END)

def log_z(z0, z1, y, x):
    r = R * random.uniform(0.95, 1.05)
    B.cylinder(P(x, y, (z0 + z1) / 2), r, z1 - z0, LOG, axis='Y', segs=18, uv_wrap=(1, 1.25), cap_mat=END)

for i in range(ROWS):
    yc = BASE + R + i * S
    even = i % 2 == 0
    for zf, ops in ((HD, front_open), (-HD, back_open)):
        ext = random.uniform(0.3, 0.42)
        a, b = (-HW - ext, HW + ext) if even else (-HW + R * 0.8, HW - R * 0.8)
        for s0, s1 in segments(a, b, ops, yc - R, yc + R): log_x(s0, s1, yc, zf)
    for x in (-HW, HW):
        ext = random.uniform(0.3, 0.42)
        a, b = (-HD + R * 0.8, HD - R * 0.8) if even else (-HD - ext, HD + ext)
        for s0, s1 in segments(a, b, side_open, yc - R, yc + R): log_z(s0, s1, yc, x)

# ── Relleno entre troncos (arcilla), con los mismos huecos
def core(axis, pos, a, b, openings):
    ys = sorted({BASE, TOP - 0.06} | {o[2] for o in openings if o[2] > BASE} | {o[3] for o in openings})
    ys = [y for y in ys if BASE <= y <= TOP - 0.06]
    for y0, y1 in zip(ys, ys[1:]):
        for s0, s1 in segments(a, b, openings, y0, y1):
            if axis == 'x': box((s0 + s1) / 2, (y0 + y1) / 2, pos, s1 - s0, y1 - y0, 0.16, CLAY, bevel=0)
            else: box(pos, (y0 + y1) / 2, (s0 + s1) / 2, 0.16, y1 - y0, s1 - s0, CLAY, bevel=0)
core('x', HD - 0.03, -HW, HW, front_open); core('x', -HD + 0.03, -HW, HW, back_open)
core('z', -HW + 0.03, -HD, HD, side_open); core('z', HW - 0.03, -HD, HD, side_open)

# ── Cimientos de piedra real
box(0, BASE / 2 - 0.02, 0, W + 0.2, BASE - 0.04, D + 0.2, STONE, uvscale=0.5, bevel=0.02)
def stone_row(n, x0, z0, x1, z1, y, h, seed):
    for k in range(n):
        t = (k + 0.5) / n
        x = x0 + (x1 - x0) * t; z = z0 + (z1 - z0) * t
        along = math.hypot(x1 - x0, z1 - z0) / n * 0.62
        rx, ry = (along, 0.17) if abs(x1 - x0) > abs(z1 - z0) else (0.17, along)
        B.blob(P(x + random.uniform(-.02, .02), y + random.uniform(-.02, .02), z), (rx, ry, h * random.uniform(.9, 1.15)), STONE, uvscale=1.1, noise=0.16, seed=seed + k)
fx, fz = HW + 0.22, HD + 0.22
for row, (y, off) in enumerate(((0.11, 0), (0.29, 1))):
    stone_row(15 + off, -fx, fz, fx, fz, y, 0.12, 100 * row)
    stone_row(15 + off, -fx, -fz, fx, -fz, y, 0.12, 100 * row + 30)
    stone_row(11 + off, -fx, -fz, -fx, fz, y, 0.12, 100 * row + 60)
    stone_row(11 + off, fx, -fz, fx, fz, y, 0.12, 100 * row + 80)

# ── Puerta
zd = HD + 0.02
for sx in (-1, 1): box(sx * 0.68, BASE + 1.17, zd + 0.08, 0.16, 2.34, 0.34, DARK, uvscale=0.8)
box(0, BASE + 2.42, zd + 0.1, 1.72, 0.18, 0.4, DARK, uvscale=0.8, bevel=0.025)
for k in range(5):     # tablas individuales
    box(-0.48 + k * 0.24, BASE + 1.15, zd + 0.02, 0.232, 2.28, 0.09, DOOR, uvscale=0.55, bevel=0.012)
for y in (0.45, 1.75):
    box(-0.05, BASE + y, zd + 0.085, 1.02, 0.09, 0.025, IRON, bevel=0.006)
    for k in range(6): B.blob(P(-0.48 + k * 0.17, BASE + y, zd + 0.102), (0.018, 0.012, 0.018), IRON, noise=0, subdiv=1)
B.cylinder(P(0.4, BASE + 1.12, zd + 0.11), 0.03, 0.08, BRASS, axis='Y', segs=12)
B.blob(P(0.4, BASE + 1.12, zd + 0.17), (0.055, 0.045, 0.055), BRASS, noise=0, subdiv=3)
box(0, BASE - 0.04, zd + 0.22, 1.5, 0.08, 0.42, STONE, uvscale=0.9, bevel=0.02)

# ── Ventanas (marco, parteluces, alféizar, contraventanas y jardinera)
def window(cx, cy, w, h, zf, shutters=True, planter=True):
    for sx in (-1, 1): box(cx + sx * (w / 2 + 0.04), cy, zf + 0.12, 0.13, h + 0.14, 0.24, DARK, uvscale=0.9)
    box(cx, cy + h / 2 + 0.06, zf + 0.14, w + 0.34, 0.13, 0.3, DARK, uvscale=0.9, bevel=0.02)
    box(cx, cy - h / 2 - 0.05, zf + 0.18, w + 0.4, 0.09, 0.38, PLK, uvscale=0.9, bevel=0.02)
    box(cx, cy, zf + 0.12, 0.055, h, 0.06, DARK, bevel=0.008)
    box(cx, cy, zf + 0.12, w, 0.055, 0.06, DARK, bevel=0.008)
    if shutters:
        for sx in (-1, 1):
            x0 = cx + sx * (w / 2 + 0.29)
            for k in range(3): box(x0 + (k - 1) * 0.12, cy, zf + 0.23, 0.114, h + 0.02, 0.05, DOOR, uvscale=0.7, bevel=0.008)
            for dy in (-h * 0.32, h * 0.32): box(x0, cy + dy, zf + 0.265, 0.37, 0.08, 0.025, DARK, bevel=0.006)
    if planter:
        py = cy - h / 2 - 0.25
        box(cx, py, zf + 0.34, w, 0.24, 0.26, PLK, uvscale=1.0, bevel=0.015)
        for i in range(int(w * 26)):
            x = cx + random.uniform(-w / 2 + .06, w / 2 - .06); z = zf + 0.34 + random.uniform(-.09, .09)
            B.blob(P(x, py + 0.13 + random.uniform(0, .05), z), (0.07, 0.05, 0.035), LEAF, noise=0.3, subdiv=1, seed=i, rot=(random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(0, 3)))
        petals = (PINK, YEL, WHITE)
        for i in range(int(w * 9)):
            x = cx + random.uniform(-w / 2 + .08, w / 2 - .08); z = zf + 0.36 + random.uniform(-.07, .1); y = py + 0.2 + random.uniform(0, .09)
            m = petals[random.randrange(3)]
            for k in range(5):
                a = k * 1.2566
                B.blob(P(x + math.cos(a) * .033, y, z + math.sin(a) * .033), (0.03, 0.03, 0.014), m, noise=0, subdiv=1)
            B.blob(P(x, y + .012, z), (0.018, 0.018, 0.016), YEL, noise=0, subdiv=1)

for cx in (-2.35, 2.35): window(cx, BASE + 1.75, 1.3, 1.16, HD)

# ventanas laterales y trasera (marco sencillo)
def side_window(x, sx):
    cy = BASE + 1.72
    for dz in (-0.62, 0.62): box(x + sx * 0.14, cy, 0.1 + dz, 0.22, 1.36, 0.13, DARK)
    for dy, mm in ((-0.66, PLK), (0.66, DARK)): box(x + sx * 0.16, cy + dy, 0.1, 0.3, 0.11, 1.5, mm)
    box(x + sx * 0.12, cy, 0.1, 0.06, 1.25, 0.055, DARK); box(x + sx * 0.12, cy, 0.1, 0.06, 0.055, 1.2, DARK)
side_window(-HW, -1); side_window(HW, 1)
for dx in (-0.66, 0.66): box(dx, BASE + 1.72, -HD - 0.14, 0.13, 1.36, 0.22, DARK)
for dy in (-0.66, 0.66): box(0, BASE + 1.72 + dy, -HD - 0.16, 1.56, 0.11, 0.3, DARK)
box(0, BASE + 1.72, -HD - 0.12, 0.055, 1.25, 0.06, DARK); box(0, BASE + 1.72, -HD - 0.12, 1.25, 0.055, 0.06, DARK)

# ── Tejado
RISE, HALF = 2.42, HD + 0.8
ANG = math.atan2(RISE, HALF); SLAB = math.hypot(RISE, HALF) + 0.12
RW = W + 1.3
def roof_pt(t, s):   # t: 0 alero → 1 cumbrera
    return (s * HALF * (1 - t), ROOF_Y + RISE * t)
for s in (-1, 1):
    # tablero inferior
    zf, y = roof_pt(0.5, s)
    B.box(P(0, y, zf), (RW, SLAB, 0.1), DARK, uvscale=0.5, rot=(s * ANG, 0, 0), bevel=0.01)
    # hileras de tejas solapadas (relieve real)
    ny, nz = math.cos(ANG), s * math.sin(ANG)
    rows = 13
    for r in range(rows):
        t = (r + 0.55) / rows
        zf, y = roof_pt(t, s)
        x = -RW / 2
        while x < RW / 2 - 0.02:
            wdt = min(random.uniform(0.36, 0.56), RW / 2 - x)
            lift = 0.085 + random.uniform(0, 0.012)
            B.box(P(x + wdt / 2, y + ny * lift, zf + nz * lift), (wdt - 0.014, SLAB / rows * 1.34, 0.035), SHG,
                  uvscale=0.42, rot=(s * (ANG - 0.07), 0, random.uniform(-.012, .012)), bevel=0.01)
            x += wdt
    # vigas de borde (hastiales) y canecillos
    for sx in (-1, 1):
        zf, y = roof_pt(0.5, s)
        B.box(P(sx * (RW / 2 + 0.02), y + 0.04, zf), (0.14, SLAB + 0.05, 0.24), DARK, uvscale=0.9, rot=(s * ANG, 0, 0), bevel=0.025)
    for k in range(11):
        x = -HW + 0.15 + k * (W - 0.3) / 10
        zf, y = roof_pt(0.09, s)
        B.box(P(x, y - 0.1, zf), (0.12, 0.62, 0.13), DARK, uvscale=1.2, rot=(s * ANG, 0, 0), bevel=0.015)
# cumbrera
for k in range(14):
    x = -RW / 2 + (k + 0.5) * RW / 14
    B.cylinder(P(x, ROOF_Y + RISE + 0.13, 0), 0.14, RW / 14 + 0.02, DARK, axis='X', segs=12)
# hastiales de tablas verticales
for sx in (-1, 1):
    n = 24
    for k in range(n):
        zf = -HD + (k + 0.5) * D / n
        h = RISE * (1 - abs(zf) / HALF) - 0.03
        box(sx * (HW - 0.02) + sx * random.uniform(0, .012), ROOF_Y - 0.06 + h / 2, zf, 0.1, h, D / n - 0.012, PLK, uvscale=0.55, bevel=0.008)
    box(sx * (HW + 0.05), ROOF_Y + 0.02, 0, 0.22, 0.2, D + 0.5, DARK, uvscale=0.8, bevel=0.025)
    # ventanuco redondo
    B.cylinder(P(sx * (HW + 0.05), ROOF_Y + 1.0, 0), 0.34, 0.08, DARK, axis='X', segs=24)
    B.cylinder(P(sx * (HW + 0.085), ROOF_Y + 1.0, 0), 0.25, 0.05, IRON, axis='X', segs=24)
    box(sx * (HW + 0.12), ROOF_Y + 1.0, 0, 0.03, 0.55, 0.04, DARK); box(sx * (HW + 0.12), ROOF_Y + 1.0, 0, 0.03, 0.04, 0.55, DARK)

# ── Chimenea de sillares
cx, cz = 2.3, -1.1
y = ROOF_Y + 0.4; course = 0
while y < ROOF_Y + 3.05:
    h = random.uniform(0.17, 0.23)
    off = 0.14 if course % 2 else -0.14
    for face in range(4):
        for k, (u, wdt) in enumerate(((-0.25 + off / 2, 0.45 + off), (0.25 + off / 2, 0.45 - off))):
            d = 0.4 + random.uniform(-.012, .02)
            if face == 0: box(cx + u, y + h / 2, cz + d, wdt - .02, h - .02, 0.17, CHIM, uvscale=1.1, bevel=0.03)
            if face == 1: box(cx - u, y + h / 2, cz - d, wdt - .02, h - .02, 0.17, CHIM, uvscale=1.1, bevel=0.03)
            if face == 2: box(cx + d, y + h / 2, cz - u, 0.17, h - .02, wdt - .02, CHIM, uvscale=1.1, bevel=0.03)
            if face == 3: box(cx - d, y + h / 2, cz + u, 0.17, h - .02, wdt - .02, CHIM, uvscale=1.1, bevel=0.03)
    y += h; course += 1
box(cx, (ROOF_Y + y) / 2, cz, 0.78, y - ROOF_Y - 0.1, 0.78, CLAY, bevel=0)
box(cx, y + 0.06, cz, 1.2, 0.12, 1.2, STONE, uvscale=1.0, bevel=0.035)
B.cylinder(P(cx, y + 0.3, cz), 0.19, 0.38, POT, segs=18, radius2=0.15)

# ── Porche: tarima de tablas, postes con jabalcones, barandilla y tejadillo
n = 26
for k in range(n):
    x = -2.7 + (k + 0.5) * 5.4 / n
    box(x, 0.035 + random.uniform(0, .006), HD + 1.42, 5.4 / n - 0.018, 0.07, 2.04 + random.uniform(-.02, .03), PLK, uvscale=0.6, bevel=0.01)
box(0, 0.03, HD + 2.46, 5.5, 0.09, 0.1, DARK)
PZ = HD + 2.25
for sx in (-1, 1):
    B.blob(P(sx * 2.45, 0.07, PZ), (0.27, 0.27, 0.13), STONE, noise=0.14, seed=int(sx) + 7, uvscale=1.2, subdiv=3)
    box(sx * 2.45, 1.67, PZ, 0.2, 3.0, 0.2, DARK, uvscale=1.0, bevel=0.035)
    box(sx * 2.45, 2.98, PZ, 0.3, 0.09, 0.3, PLK)
    # jabalcones
    B.box(P(sx * 2.17, 2.74, PZ), (0.66, 0.1, 0.1), DARK, rot=(0, sx * 0.72, 0), bevel=0.015)
    # barandilla lateral
    for yy, th in ((0.95, 0.09), (0.3, 0.06)): box(sx * 2.45, yy, HD + 1.3, 0.09, th, 1.75, PLK, uvscale=1.0)
    for k in range(7): B.cylinder(P(sx * 2.45, 0.62, HD + 0.6 + k * 0.23), 0.028, 0.62, DARK, segs=10)
box(0, 3.12, PZ, 5.5, 0.2, 0.2, DARK, uvscale=0.8, bevel=0.03)
PA = 0.13
for k in range(9):
    x = -2.7 + k * 0.675
    B.box(P(x, 3.24, HD + 1.2), (0.1, 2.5, 0.12), DARK, rot=(PA, 0, 0), bevel=0.012)
B.box(P(0, 3.33, HD + 1.2), (5.9, 2.65, 0.06), PLK, uvscale=0.6, rot=(PA, 0, 0), bevel=0.008)
for r in range(6):
    zf = HD + 0.12 + r * 0.43 + 0.14
    x = -3.0
    while x < 2.98:
        wdt = min(random.uniform(0.36, 0.56), 3.0 - x)
        yy = 3.39 - (zf - (HD + 1.2)) * math.tan(PA) + 0.018 * (r % 2)
        B.box(P(x + wdt / 2, yy, zf), (wdt - .014, 0.53, 0.032), SHG, uvscale=0.42, rot=(PA - 0.04, 0, 0), bevel=0.008)
        x += wdt

# ── Banco
for k, dz in enumerate((-0.16, 0, 0.16)): box(-1.55, 0.5, HD + 0.6 + dz, 1.5, 0.06, 0.15, PLK, uvscale=1.0)
for dy in (0.72, 0.9): box(-1.55, dy, HD + 0.34, 1.5, 0.13, 0.05, PLK, uvscale=1.0)
for sx in (-0.68, 0.68):
    box(-1.55 + sx, 0.26, HD + 0.78, 0.09, 0.47, 0.09, DARK); box(-1.55 + sx, 0.5, HD + 0.34, 0.09, 0.95, 0.09, DARK)
    box(-1.55 + sx, 0.66, HD + 0.58, 0.09, 0.06, 0.55, DARK)

# ── Barril de duelas con aros
bx, bz = 1.7, HD + 0.7
for k in range(18):
    a = k / 18 * 2 * math.pi
    for j, (y0, rr, tilt) in enumerate(((0.19, 0.3, 0.12), (0.43, 0.325, 0.0), (0.67, 0.3, -0.12))):
        B.box(P(bx + math.cos(a) * rr, y0 + 0.07, bz - math.sin(a) * rr), (0.045, 0.115, 0.255), PLK, uvscale=1.4,
              rot=(0, tilt, a), bevel=0.008)
for y0, rr in ((0.17, 0.318), (0.33, 0.342), (0.66, 0.342), (0.82, 0.318)):
    for k in range(36):
        a = k / 36 * 2 * math.pi
        B.box(P(bx + math.cos(a) * rr, y0, bz - math.sin(a) * rr), (0.014, 0.062, 0.045), IRON, rot=(0, 0, a), bevel=0)
B.cylinder(P(bx, 0.8, bz), 0.29, 0.04, DARK, segs=24)

# ── Leñera
for row in range(5):
    for i in range(6 - row):
        B.cylinder(P(-HW - 0.58 + random.uniform(-.04, .04), 0.13 + row * 0.215, -1.25 + i * 0.26 + row * 0.13), random.uniform(0.11, 0.132), 0.72, LOG, axis='X', segs=14, uv_wrap=(1, 0.8), cap_mat=END)

# ── Macetas con arbusto
for sx in (-1, 1):
    B.cylinder(P(sx * 3.05, 0.17, HD + 0.65), 0.16, 0.34, POT, segs=24, radius2=0.23)
    B.cylinder(P(sx * 3.05, 0.35, HD + 0.65), 0.245, 0.05, POT, segs=24)
    for i in range(90):
        u, v = random.random() * 6.283, random.random()
        rr = 0.26 * random.random() ** 0.4
        B.blob(P(sx * 3.05 + math.cos(u) * rr * math.sqrt(1 - v * v), 0.42 + v * rr * 1.5, HD + 0.65 + math.sin(u) * rr * math.sqrt(1 - v * v)), (0.085, 0.055, 0.02), LEAF,
               noise=0.1, subdiv=1, seed=i, rot=(random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(0, 6)))

body = B.to_object()

# ── Cristales (objeto aparte: emiten luz y el juego los anima)
glass_mat = pbr_material('window_glow', color=hexc('#ffcf85'), rough=0.2, emissive=hexc('#ffa648'), emissive_strength=1.0)
G = Builder('windowGlass', [glass_mat])
for cx_ in (-2.35, 2.35): G.box(P(cx_, BASE + 1.75, HD + 0.05), (1.34, 0.04, 1.2), 0, bevel=0)
for sx in (-1, 1): G.box(P(sx * (HW + 0.02), BASE + 1.72, 0.1), (0.04, 1.2, 1.25), 0, bevel=0)
G.box(P(0, BASE + 1.72, -HD - 0.02), (1.3, 0.04, 1.25), 0, bevel=0)
glass = G.to_object()

# suelo solo para la oclusión
bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, -0.01)); ground = bpy.context.object

print('tris', sum(len(p.vertices) - 2 for p in body.data.polygons), flush=True)
unwrap_uv1(body)
print('uv1 listo', flush=True)
ao = bake_ao(body, 'cabin', size=2048, samples=40, distance=1.4)
print('ao listo', flush=True)
from PIL import Image
Image.open(ao).convert('L').save(os.path.join(HERE, 'out', 'cabin_ao.jpg'), quality=90)
attach_ao(body, os.path.join(HERE, 'out', 'cabin_ao.jpg'))
bpy.data.objects.remove(ground)

# glTF exige UV0 como primera capa activa de render
body.data.uv_layers.active = body.data.uv_layers['UV0']
import os
os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
export_glb(os.path.join(HERE, 'out', 'cabin.glb'), [body, glass])
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'out', 'cabin.blend'), compress=True)
if '--preview' in sys.argv:
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -0.01))
    gm = pbr_material('g', color=hexc('#5d7a35'), rough=1); bpy.context.object.data.materials.append(gm)
    preview(os.path.join(HERE, 'out', 'blender-cabin.png'), (6.5, -12.5, 4.2), (0, 0, 2.3), samples=32)
