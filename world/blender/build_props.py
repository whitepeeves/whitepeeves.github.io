"""Barcas de madera, muelle, faro y aperos de granja, con atlas de oclusión propio (props.glb)."""
import sys, math, random
src = open('/home/claude/assets/build_village.py').read()
exec(src[:src.index('# ═════════ 1.')])
random.seed(19)

def textured(n): MATS.append(pbr_material(n, n)); return len(MATS) - 1
def flat(n, c, rough=0.8, metal=0.0): MATS.append(pbr_material(n, color=hexc(c), rough=rough, metal=metal)); return len(MATS) - 1
DRIFT, NAVY, CRIMSON, MOSS, CREAM, STRAW, MUD, RUST, LHW, LHR = [textured(n) for n in ('drift', 'paint_navy', 'paint_crimson', 'paint_moss', 'paint_cream', 'straw', 'mud', 'rust', 'lh_white', 'lh_red')]
ALGAE = flat('algae', '#2c3a24', 0.5)
ROPE = flat('rope', '#a8906a', 0.95)
WATER = flat('water', '#2a3f3a', 0.05, 0.3)
LAMPGLASS = flat('lamp_glow', '#ffe4a8', 0.2)
MANURE = flat('manure', '#2e2014', 0.9)
NET = flat('net', '#5d6b60', 0.95)
FEATHER = flat('feather', '#e8e2d2', 0.85)
FEATHER2 = flat('feather_brown', '#8a4f26', 0.85)
BEAK = flat('beak', '#e0a020', 0.6)

V = Vector
def grid(h, rows, mat, uvs=None, flip=False, smooth=True, uvscale=0.6):
    """Superficie por filas de puntos (coordenadas de juego)."""
    vs = [[h.B.bm.verts.new(h.P(*p)) for p in row] for row in rows]
    if uvs is None:
        uvs = []
        along = 0.0
        for i, row in enumerate(rows):
            if i: along += (V(row[0]) - V(rows[i - 1][0])).length
            across, line = 0.0, []
            for j, p in enumerate(row):
                if j: across += (V(p) - V(row[j - 1])).length
                line.append((along * uvscale, across * uvscale))
            uvs.append(line)
    for i in range(len(rows) - 1):
        for j in range(len(rows[0]) - 1):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if flip: q.reverse()
            try: f = h.B.bm.faces.new([vs[a][b] for a, b in q])
            except ValueError: continue
            f.material_index = mat; f.smooth = smooth
            for l, (a, b) in zip(f.loops, q): l[h.B.uv0].uv = uvs[a][b]

def tube(h, pts, r, mat, segs=8, uvscale=1.0):
    """Cuerda, cuaderna o borda: tubo a lo largo de una polilínea."""
    P = [V(p) for p in pts]
    rows, side = [], None
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        side = d.orthogonal().normalized() if side is None else (side - d * side.dot(d)).normalized()
        other = d.cross(side)
        rr = r(i / (len(P) - 1)) if callable(r) else r
        rows.append([tuple(p + (side * math.cos(k / segs * 6.2832) + other * math.sin(k / segs * 6.2832)) * rr) for k in range(segs + 1)])
    grid(h, rows, mat, uvscale=uvscale)

def coil(h, x, y, z, R=0.22, r=0.022, turns=4):
    pts = []
    for i in range(turns * 24 + 1):
        a = i / 24 * 6.2832; k = R - (i / (turns * 24)) * R * 0.35
        pts.append((x + math.cos(a) * k, y + (i / (turns * 24)) * r * 3 + math.sin(a * 3) * 0.004, z + math.sin(a) * k))
    pts += [(x + R, y, z + 0.1), (x + R + 0.18, y - 0.01, z + 0.38)]
    tube(h, pts, r, ROPE, segs=6)

def strand(h, x, y, z, length, mat=HAY, spread=1.0):
    h.box(x, y, z, 0.012, 0.009, length, mat, bevel=0, ry=random.uniform(0, 3.14), rx=random.uniform(-.25, .25) * spread, rz=random.uniform(-.25, .25) * spread)

# ═════════ barcas de tablas solapadas ═════════
LEN, BEAM = 4.2, 1.6
def half_beam(t):
    if t < 0.45: return BEAM / 2 * (0.66 + 0.34 * math.sin(t / 0.45 * math.pi / 2))
    return BEAM / 2 * max(0.035, math.cos((t - 0.45) / 0.55 * math.pi / 2)) ** 0.75
def keel(t): return 0.03 + 0.38 * max(0, (t - 0.74) / 0.26) ** 2.2 + 0.05 * max(0, (0.2 - t) / 0.2)
def sheer(t): return 0.62 + 0.3 * max(0, t - 0.45) ** 2 * 3 + 0.08 * max(0, 0.45 - t)
def hull_point(t, v, side, out=0.0):
    """t: popa→proa, v: quilla→borda."""
    a = max(0.0, v) * math.pi / 2
    x = half_beam(t) * math.sin(a) ** 0.62
    y = keel(t) + (sheer(t) - keel(t)) * (1 - math.cos(a)) ** 0.82
    z = -LEN / 2 + LEN * t + 0.22 * v * max(0, t - 0.8) / 0.2
    n = math.hypot(math.cos(a), math.sin(a)) or 1
    return (side * (x + out * math.sin(a)), y - out * math.cos(a), z)

def boat(name, ox, paint, trim):
    h = House(name, ox)
    T = [i / 26 for i in range(27)]
    strakes = 7
    for side in (-1, 1):
        for s in range(strakes):
            v0, v1 = s / strakes, (s + 1) / strakes
            m = trim if s >= strakes - 1 else (paint if s >= 2 else DARK)
            off = random.uniform(0, 3)
            def rows(levels): return [[hull_point(t, v, side, o) for v, o in levels] for t in T]
            def uv(levels): return [[(t * LEN * 0.55 + off, v * 1.3 + off * 0.37) for v, _ in levels] for t in T]
            outer = [(v0 - 0.022, 0.030), (v0 + 0.01, 0.028), ((v0 + v1) / 2, 0.016), (v1, 0.008)]
            inner = [(v0, -0.010), ((v0 + v1) / 2, -0.012), (v1, -0.014)]
            grid(h, rows(outer), m, uv(outer), flip=side > 0, smooth=False)
            grid(h, rows(inner), DRIFT if s < strakes - 1 else paint, uv(inner), flip=side < 0, smooth=False)
            lip = [(v0 - 0.022, 0.030), (v0 - 0.022, -0.008)]
            grid(h, rows(lip), m, uv(lip), flip=side < 0, smooth=False)
            for t in (0.06, 0.16, 0.27, 0.38, 0.49, 0.6, 0.71, 0.82, 0.9):   # clavos de cobre
                h.blob(*hull_point(t, v0 + 0.03, side, 0.034), 0.012, 0.012, 0.012, RUST, subdiv=1, noise=0)
        # borda, galón y regala
        tube(h, [hull_point(t, 1.0, side, 0.025) for t in T], 0.038, DARK, segs=8)
        tube(h, [hull_point(t, 0.86, side, 0.045) for t in T], 0.016, trim, segs=6)
        # cuadernas
        for t in (0.09, 0.2, 0.31, 0.42, 0.53, 0.64, 0.75, 0.85):
            tube(h, [hull_point(t, v / 10, side, -0.035) for v in range(11)], 0.024, DRIFT, segs=6)
        # toletes y remos
        p = hull_point(0.42, 1.0, side, 0.01)
        h.box(p[0], p[1] + 0.035, p[2], 0.09, 0.06, 0.2, DARK)
        for dz in (-0.045, 0.045): h.cyl(p[0], p[1] + 0.11, p[2] + dz, 0.012, 0.12, IRON, segs=8)
        a, b = V((side * 0.22, 0.47, -1.45)), V((side * 0.3, 0.47, 1.15))
        tube(h, [tuple(a.lerp(b, i / 8)) for i in range(9)], 0.026, DRIFT, segs=8)
        d = (b - a).normalized()
        blade = [[tuple(b + d * (i / 6 * 0.62) + V((side * w * math.sin(0.25 + i / 6 * 2.4) * 0.11, 0, 0))) for w in (-1, 0, 1)] for i in range(7)]
        grid(h, blade, DRIFT, flip=False); grid(h, [[(p[0], p[1] - 0.014, p[2]) for p in r] for r in blade], paint, flip=True)
        tube(h, [tuple(a + d * -0.02), tuple(a - d * 0.16)], 0.019, DARK, segs=8)
    # quilla y roda
    tube(h, [hull_point(t, 0, 1, 0.025) for t in T], 0.045, DARK, segs=6)
    stem = [hull_point(1.0, v / 8, 1, 0.01) for v in range(9)]
    stem = [(0.0, p[1], p[2] + 0.02) for p in stem]
    tube(h, stem + [(0, stem[-1][1] + 0.13, stem[-1][2] + 0.01)], 0.045, DARK)
    h.blob(0, stem[-1][1] + 0.16, stem[-1][2] + 0.01, 0.055, 0.04, 0.055, DARK, subdiv=2, noise=0)
    # espejo de popa (tablas)
    for k in range(5):
        v0, v1 = k / 5, (k + 1) / 5
        rows = [[hull_point(0, v, s, 0.02) for s in (-1, 1)] for v in (v0 + 0.008, v1 - 0.004)]
        grid(h, rows, paint if k >= 2 else DARK, flip=False, smooth=False)
        grid(h, [[(p[0], p[1], p[2] + 0.05) for p in r] for r in rows], DRIFT, flip=True, smooth=False)
    tube(h, [hull_point(0, 1, -1, 0.03), (0, sheer(0) + 0.05, -LEN / 2), hull_point(0, 1, 1, 0.03)], 0.04, DARK)
    # bancadas, enjaretado del fondo
    for t, y in ((0.14, 0.4), (0.4, 0.4), (0.67, 0.43)):
        w = half_beam(t) * 1.9
        h.box(0, y, -LEN / 2 + LEN * t, w, 0.045, 0.24, DRIFT, uvscale=1.2)
        for s in (-1, 1): h.box(s * (w / 2 - 0.08), y - 0.05, -LEN / 2 + LEN * t, 0.09, 0.07, 0.24, DARK)
    for i in range(-3, 4):
        h.box(i * 0.125, 0.14 + abs(i) * 0.012, -0.25, 0.105, 0.025, 2.5 - abs(i) * 0.12, DRIFT, uvscale=1.1)
    for z in (-1.3, -0.5, 0.3, 0.95): h.box(0, 0.125, z, 0.95, 0.03, 0.08, DARK)
    coil(h, 0.02, 0.18, 1.3, 0.17)
    h.cyl(-0.25, 0.28, -1.05, 0.11, 0.22, RUST, segs=18, radius2=0.14)
    tube(h, [(-0.39, 0.38, -1.05), (-0.25, 0.53, -1.05), (-0.11, 0.38, -1.05)], 0.007, IRON, segs=5)
    # argolla y cabo de proa
    tip = stem[-1]
    tube(h, [(math.cos(a / 10 * 6.283) * 0.05, tip[1] - 0.12 + math.sin(a / 10 * 6.283) * 0.05, tip[2] + 0.07) for a in range(11)], 0.011, IRON, segs=5)
    tube(h, [(0, tip[1] - 0.17, tip[2] + 0.07), (0.1, tip[1] - 0.45, tip[2] + 0.2), (0.25, 0.03, tip[2] + 0.35), (0.5, 0.02, tip[2] + 0.5)], 0.016, ROPE, segs=6)
    return h

# ═════════ muelle ═════════
def jetty(ox):
    h = House('jetty', ox)
    L, HW, TOPY = 22.0, 1.3, 0.34
    z = 0.0
    while z < L:
        w = random.uniform(0.2, 0.34)
        broken = random.random() < 0.05
        wid = HW * 2 + random.uniform(-.08, .12) - (0.35 if broken else 0)
        x = random.uniform(-.05, .05) + (0.17 if broken else 0)
        h.box(x, TOPY - 0.035 + random.uniform(-.012, .006), z + w / 2, wid, 0.065, w - 0.022, DRIFT, uvscale=0.8, ry=random.uniform(-.015, .015), rz=random.uniform(-.008, .008), bevel=0.012)
        for s in (-1.05, 1.05):
            for dz in (-w * 0.2, w * 0.2): h.cyl(s + random.uniform(-.03, .03), TOPY + 0.001, z + w / 2 + dz, 0.011, 0.01, RUST, segs=6)
        z += w
    for x in (-1.05, 0, 1.05): h.box(x, TOPY - 0.16, L / 2, 0.16, 0.18, L - 0.1, DARK, uvscale=0.8)
    zs = [1.2 + i * 2.9 for i in range(8)]
    for i, pz in enumerate(zs):
        h.box(0, TOPY - 0.33, pz, HW * 2 + 0.3, 0.16, 0.2, DARK)
        for s in (-1, 1):
            px = s * (HW + 0.09)
            top = TOPY + (0.72 if i % 1 == 0 and i > 1 else 0.1) + random.uniform(-.06, .1)
            h.cyl(px, (top - 1.6) / 2, pz, 0.125, top + 1.6, LOG, segs=18, uv_wrap=(1, 1.1), cap_mat=END)
            h.cyl(px, -0.55, pz, 0.14, 1.05, ALGAE, segs=18)
            for k in range(26):                                      # percebes
                a = random.random() * 6.28
                h.blob(px + math.cos(a) * 0.142, random.uniform(-.3, .1), pz + math.sin(a) * 0.142, 0.022, 0.016, 0.022, CLAY, subdiv=1, noise=0.3, seed=k)
            if top > TOPY + 0.4:
                h.cyl(px, top + 0.012, pz, 0.138, 0.03, IRON, segs=18)
                for k in range(5): tube(h, [(px + math.cos(a / 14 * 6.283) * 0.137, top - 0.16 - k * 0.032 + a * 0.0022, pz + math.sin(a / 14 * 6.283) * 0.137) for a in range(15)], 0.016, ROPE, segs=5)
            if i < len(zs) - 1:
                tube(h, [(px - s * 0.12, -0.55, pz), (px - s * 0.12, TOPY - 0.3, zs[i + 1])], 0.05, DARK, segs=6)
        if 1 < i < len(zs) - 1:        # maroma colgando entre postes
            for s in (-1, 1):
                if (i + s) % 3 == 0: continue
                px = s * (HW + 0.09); y = TOPY + 0.55
                tube(h, [(px, y - 0.2 * math.sin(k / 10 * math.pi), pz + (zs[i + 1] - pz) * k / 10) for k in range(11)], 0.022, ROPE, segs=6)
    for s, pz in ((-1, 6.5), (1, 12.3), (-1, 18.1)):             # cornamusas
        h.box(s * 1.12, TOPY + 0.05, pz, 0.09, 0.09, 0.09, IRON)
        tube(h, [(s * 1.12, TOPY + 0.1, pz - 0.17), (s * 1.12, TOPY + 0.11, pz + 0.17)], 0.028, IRON)
        coil(h, s * 0.82, TOPY + 0.025, pz + 0.55, 0.2)
    h.crate(-0.82, TOPY, 15.0, 0.48, 0.3); h.crate(-0.78, TOPY + 0.48, 15.05, 0.34, -0.2)
    h.barrel_at = None
    for k in range(14):                                          # nasa de pesca
        a = k / 14 * 6.283
        tube(h, [(0.85 + math.cos(a) * 0.27, TOPY + 0.27 + math.sin(a) * 0.26, 9.0), (0.85 + math.cos(a) * 0.27, TOPY + 0.27 + math.sin(a) * 0.26, 9.7)], 0.008, DRIFT, segs=4)
    for zz in (9.0, 9.23, 9.47, 9.7): tube(h, [(0.85 + math.cos(a / 16 * 6.283) * 0.27, TOPY + 0.27 + math.sin(a / 16 * 6.283) * 0.26, zz) for a in range(17)], 0.012, DARK, segs=5)
    for k in range(17):                                          # red tendida a secar
        u = k / 16
        tube(h, [(HW + 0.12, TOPY + 0.6 - 0.5 * math.sin(v / 8 * math.pi) * 0.3 - v * 0.1, 3.0 + u * 2.8 + 0.05 * math.sin(v + k)) for v in range(9)], 0.006, NET, segs=3)
    for v in range(9):
        tube(h, [(HW + 0.12, TOPY + 0.6 - 0.5 * math.sin(v / 8 * math.pi) * 0.3 - v * 0.1 - 0.04 * math.sin(k / 16 * 9) ** 2, 3.0 + k / 16 * 2.8) for k in range(17)], 0.006, NET, segs=3)
    # escalera y flotadores
    for s in (-0.26, 0.26): tube(h, [(s, -0.8, L + 0.12), (s, TOPY + 0.55, L + 0.05), (s, TOPY + 0.62, L - 0.2)], 0.03, RUST, segs=8)
    for k in range(5): tube(h, [(-0.26, -0.6 + k * 0.21, L + 0.115), (0.26, -0.6 + k * 0.21, L + 0.115)], 0.02, RUST, segs=6)
    for k in range(20):
        a = k / 20 * 6.283
        h.box(-1.5, 0.05 + math.sin(a) * 0.2, 20.3 + math.cos(a) * 0.2, 0.09, 0.11, 0.08, CRIMSON if (k // 5) % 2 else CREAM, rx=-a, bevel=0.03)
    # farol de la punta
    h.cyl(1.12, TOPY + 1.0, L - 0.35, 0.055, 2.0, DARK, segs=10)
    tube(h, [(1.12, TOPY + 1.95, L - 0.35), (0.85, TOPY + 2.08, L - 0.35), (0.72, TOPY + 1.98, L - 0.35)], 0.02, IRON)
    h.box(0.72, TOPY + 1.78, L - 0.35, 0.15, 0.2, 0.15, LAMPGLASS)
    h.cyl(0.72, TOPY + 1.93, L - 0.35, 0.13, 0.09, IRON, segs=4, radius2=0.01)
    for dx in (-.08, .08):
        for dz in (-.08, .08): h.box(0.72 + dx, TOPY + 1.78, L - 0.35 + dz, 0.016, 0.22, 0.016, IRON, bevel=0)
    return h

# ═════════ faro ═════════
def lathe(h, profile, mat, segs=48, uvscale=0.45, smooth=True):
    rows = [[(math.cos(k / segs * 6.2832) * r, y, math.sin(k / segs * 6.2832) * r) for k in range(segs + 1)] for r, y in profile]
    uvs = [[(k / segs * 6.2832 * profile[0][0] * uvscale, y * uvscale) for k in range(segs + 1)] for r, y in profile]
    grid(h, rows, mat, uvs, flip=False, smooth=smooth)

def lighthouse(ox):
    h = House('lighthouse', ox)
    R = lambda y: 2.75 - (y - 1.6) / 15.0 * 1.15
    # zócalo de sillares
    lathe(h, [(4.3, -0.4), (4.3, -0.1)], STONE)
    for row in range(5):
        y = 0.05 + row * 0.33; r = 4.25 - row * 0.09; n = 34
        for k in range(n):
            a = (k + (row % 2) * 0.5) / n * 6.2832
            h.box(math.cos(a) * r, y, math.sin(a) * r, 0.42 + random.uniform(-.03, .03), 0.3, 6.2832 * r / n - 0.035, STONE, ry=-a, bevel=0.035, uvscale=0.9)
    lathe(h, [(4.0, 1.66), (2.7, 1.72), (0.2, 1.75)], CHIM)
    # fuste a franjas, con molduras de piedra
    for i in range(6):
        y0, y1 = 1.7 + i * 2.5, 1.7 + (i + 1) * 2.5
        lathe(h, [(R(y0 + (y1 - y0) * k / 4), y0 + (y1 - y0) * k / 4) for k in range(5)], LHR if i % 2 else LHW, segs=56)
        rr = R(y1)
        lathe(h, [(rr, y1 - 0.06), (rr + 0.07, y1 - 0.03), (rr + 0.07, y1 + 0.05), (rr, y1 + 0.08)], CHIM, smooth=False)
    # puerta con arco, escalones y farol
    z = R(2.6)
    h.box(0, 2.75, z - 0.02, 1.05, 2.0, 0.14, DOOR, uvscale=0.9)
    for k in range(13):
        a = math.pi * k / 12
        h.box(math.cos(a) * 0.68, 3.75 + math.sin(a) * 0.55, z - 0.06, 0.26, 0.2, 0.34, STONE, rz=a, bevel=0.025)
    for s in (-0.68, 0.68):
        for k in range(6): h.box(s, 1.9 + k * 0.32, z - 0.03, 0.26 + (k % 2) * 0.08, 0.3, 0.34, STONE, bevel=0.025)
    for k in range(5): h.box(0, 1.62 - k * 0.34, 4.0 + k * 0.34, 1.9, 0.2, 0.42, CHIM, bevel=0.02)
    h.cyl(0.25, 2.8, z + 0.1, 0.035, 0.1, BRASS, axis='z', segs=10)
    # ventanas
    for i, y in enumerate((5.3, 7.8, 10.3, 12.8, 15.0)):
        a = math.pi / 2 + (i % 3 - 1) * 0.9
        r = R(y); cx, cz = math.cos(a) * r, math.sin(a) * r; ry = -a
        def at(d, du): return (math.cos(a) * (r + d) - math.sin(a) * du, 0, math.sin(a) * (r + d) + math.cos(a) * du)
        def bx(d, du, dy, sx, sy, sz, m): p = at(d, du); h.box(p[0], y + dy, p[2], sx, sy, sz, m, ry=ry, bevel=0.012)
        bx(-0.03, 0, 0, 0.1, 0.82, 0.55, IRON)
        bx(0.035, 0, 0, 0.03, 0.8, 0.04, PWHITE); bx(0.035, 0, 0.08, 0.03, 0.04, 0.52, PWHITE)
        for s in (-0.33, 0.33): bx(0.02, s, 0, 0.14, 0.92, 0.11, CHIM)
        bx(0.07, 0, 0.51, 0.22, 0.14, 0.85, CHIM); bx(0.08, 0, -0.49, 0.26, 0.1, 0.85, CHIM)
    # balcón sobre ménsulas
    top = 16.7
    for k in range(20):
        a = k / 20 * 6.2832
        for j, (d, yy) in enumerate(((0.12, -0.45), (0.3, -0.22))):
            h.box(math.cos(a) * (R(top) + d), top + yy, math.sin(a) * (R(top) + d), 0.22 + j * 0.3, 0.2, 0.17, CHIM, ry=-a)
    lathe(h, [(1.6, top - 0.1), (2.45, top - 0.02), (2.45, top + 0.16), (1.2, top + 0.18)], SLATE, smooth=False)
    for k in range(36):
        a = k / 36 * 6.2832; x, z_ = math.cos(a) * 2.3, math.sin(a) * 2.3
        h.cyl(x, top + 0.68, z_, 0.022, 1.0, IRON, segs=8)
        h.blob(x, top + 0.55, z_, 0.04, 0.05, 0.04, IRON, subdiv=1, noise=0)
    for yy, rr in ((1.2, 0.038), (0.78, 0.018), (0.26, 0.018)):
        tube(h, [(math.cos(k / 48 * 6.2832) * 2.3, top + yy, math.sin(k / 48 * 6.2832) * 2.3) for k in range(49)], rr, IRON, segs=6)
    # linterna acristalada, cúpula y veleta
    lathe(h, [(1.38, top + 0.16), (1.38, top + 0.75)], LHR)
    lathe(h, [(0.55, top + 0.8), (0.75, top + 1.15), (0.75, top + 1.85), (0.3, top + 2.15)], LAMPGLASS, segs=16, smooth=False)
    for k in range(14):
        a = k / 14 * 6.2832
        h.box(math.cos(a) * 1.34, top + 1.55, math.sin(a) * 1.34, 0.06, 1.65, 0.06, IRON, ry=-a)
    for yy in (0.77, 1.55, 2.35): tube(h, [(math.cos(k / 42 * 6.2832) * 1.34, top + yy, math.sin(k / 42 * 6.2832) * 1.34) for k in range(43)], 0.045, IRON, segs=6)
    dome = [(1.62, top + 2.35), (1.58, top + 2.55), (1.35, top + 2.95), (0.95, top + 3.28), (0.45, top + 3.48), (0.12, top + 3.56)]
    lathe(h, dome, CRIMSON, segs=28, smooth=False)
    for k in range(14):
        a = k / 14 * 6.2832
        tube(h, [(math.cos(a) * r, y + 0.015, math.sin(a) * r) for r, y in dome], 0.028, IRON, segs=5)
    h.blob(0, top + 3.72, 0, 0.2, 0.2, 0.2, BRASS, subdiv=3, noise=0)
    h.cyl(0, top + 4.35, 0, 0.022, 1.2, IRON, segs=8)
    h.box(0.18, top + 4.6, 0, 0.55, 0.035, 0.035, IRON); h.box(0.5, top + 4.6, 0, 0.18, 0.2, 0.02, BRASS)
    # casa del farero adosada
    W, D, E = 3.6, 3.2, 2.5
    bx0 = -3.6
    for f in (0,):
        h.box(bx0, E / 2 + 0.2, -0.6, W, E, D, PLASTER, uvscale=0.6)
    for s in (-1, 1):
        slab = math.hypot(D / 2 + 0.3, 1.2); ang = math.atan2(1.2, D / 2 + 0.3)
        for row in range(8):
            t = (row + 0.5) / 8
            for k in range(13):
                h.box(bx0 - W / 2 - 0.1 + k * 0.31 + (row % 2) * 0.1, E + 0.2 + 1.2 * t + 0.03, -0.6 + s * (D / 2 + 0.3) * (1 - t), 0.29, 0.035, slab / 8 * 1.35, SLATE, rx=s * (ang - 0.07), bevel=0.008)
    h.box(bx0, E + 1.45, -0.6, W + 0.2, 0.09, 0.12, IRON)
    for s in (-1, 1):
        h.poly([(bx0 - s * W / 2, E + 0.2, -0.6 + s * D / 2), (bx0 - s * W / 2, E + 0.2, -0.6 - s * D / 2), (bx0 - s * W / 2, E + 1.4, -0.6)], PLASTER)
    for x in (bx0 - 0.8, bx0 + 0.8):
        h.box(x, 1.55, -0.6 + D / 2 + 0.02, 0.7, 0.8, 0.08, LAMPGLASS)
        h.box(x, 1.55, -0.6 + D / 2 + 0.07, 0.04, 0.8, 0.03, PWHITE); h.box(x, 1.55, -0.6 + D / 2 + 0.07, 0.7, 0.04, 0.03, PWHITE)
        for yy in (1.08, 2.02): h.box(x, yy, -0.6 + D / 2 + 0.08, 0.92, 0.1, 0.16, CHIM)
        for s in (-0.5, 0.5): h.box(x + s, 1.55, -0.6 + D / 2 + 0.05, 0.22, 0.85, 0.06, NAVY)
    h.chimney(bx0 - 1.0, -0.6, E + 0.3, E + 2.2)
    h.barrel(bx0 - 2.2, 0.4); h.crate(bx0 - 2.3, 0, -0.6, 0.6, 0.4)
    coil(h, bx0 + 0.2, 0.22, 1.35, 0.3, 0.03)
    return h

# ═════════ granja ═════════
def haystack(ox):
    h = House('haystack', ox)
    def radius(t): return 1.55 * (1 + 0.16 * math.sin(t * 3.1)) * max(0.02, 1 - t ** 2.1)
    rows = [[(math.cos(k / 40 * 6.2832) * radius(i / 16) * (1 + 0.05 * math.sin(k * 2.7 + i)), i / 16 * 2.9, math.sin(k / 40 * 6.2832) * radius(i / 16) * (1 + 0.05 * math.cos(k * 1.9 + i * 2))) for k in range(41)] for i in range(17)]
    grid(h, rows, STRAW, uvscale=0.55)
    for i in range(3000):
        t = random.random() ** 0.9; a = random.random() * 6.2832
        r = radius(t) * random.uniform(0.97, 1.07)
        h.box(math.cos(a) * r, t * 2.9 + random.uniform(-.05, .05), math.sin(a) * r, 0.014, random.uniform(.18, .5), 0.008, HAY, bevel=0, rz=math.cos(a) * random.uniform(.3, .9), rx=-math.sin(a) * random.uniform(.3, .9))
    h.cyl(0, 3.05, 0, 0.06, 0.8, DARK, segs=8)
    for i in range(500):
        a, r = random.random() * 6.2832, 1.4 + random.random() ** 2 * 1.1
        strand(h, math.cos(a) * r, 0.015 + random.random() * 0.03, math.sin(a) * r, random.uniform(.15, .45))
    return h

def bale(ox):
    h = House('bale', ox)
    R, L = 0.72, 1.15
    prof = [(0.02, -L / 2), (R - 0.12, -L / 2 - 0.02), (R - 0.02, -L / 2 + 0.06), (R, 0), (R - 0.02, L / 2 - 0.06), (R - 0.12, L / 2 + 0.02), (0.02, L / 2)]
    rows = [[(x, R + math.sin(k / 36 * 6.2832) * r, math.cos(k / 36 * 6.2832) * r) for k in range(37)] for r, x in prof]
    grid(h, rows, STRAW, uvscale=0.8)
    for i in range(1100):
        a = random.random() * 6.2832
        if i % 2:
            x = random.uniform(-L / 2, L / 2)
            h.box(x, R + math.sin(a) * R * 1.01, math.cos(a) * R * 1.01, random.uniform(.1, .3), 0.012, 0.012, HAY, bevel=0, rx=a, ry=random.uniform(-.3, .3))
        else:
            r = R * math.sqrt(random.random()); s = random.choice((-1, 1))
            h.box(s * (L / 2 + 0.035), R + math.sin(a) * r, math.cos(a) * r, random.uniform(.03, .12), 0.01, 0.01, HAY, bevel=0, ry=random.uniform(-.5, .5), rz=random.uniform(-.5, .5))
    for x in (-0.3, 0.05, 0.4):
        tube(h, [(x, R + math.sin(k / 40 * 6.2832) * (R + 0.012), math.cos(k / 40 * 6.2832) * (R + 0.012)) for k in range(41)], 0.012, ROPE, segs=4)
    return h

def cart(ox):
    h = House('hay_cart', ox)
    for k in range(7): h.box(0, 0.72, -0.57 + k * 0.19, 2.5, 0.06, 0.175, DRIFT, uvscale=1.1)
    for x in (-1.0, 0, 1.0): h.box(x, 0.65, 0, 0.1, 0.1, 1.45, DARK)
    for s in (-1, 1):
        for x in (-1.2, -0.6, 0, 0.6, 1.2): h.box(x, 1.02, s * 0.7, 0.07, 0.56, 0.06, DARK, rx=s * 0.14)
        for yy in (0.96, 1.22): h.box(0, yy, s * (0.66 + (yy - 0.75) * 0.14), 2.55, 0.11, 0.04, DRIFT, uvscale=1.0)
        h.wheel(-0.25, 0.62, s * 0.88, 0.62, 'z')
        h.box(1.95, 0.5, s * 0.42, 1.6, 0.075, 0.085, DARK, rz=-0.27)
    h.cyl(-0.25, 0.62, 0, 0.05, 1.8, IRON, axis='z', segs=8)
    h.blob(0, 1.18, 0, 1.15, 0.45, 0.6, STRAW, subdiv=4, noise=0.14, uvscale=0.8, seed=4)
    for i in range(1300):
        a, b = random.random() * 6.283, random.random()
        x, z, y = math.cos(a) * b ** 0.4 * 1.22, math.sin(a) * b ** 0.4 * 0.66, 1.18 + 0.45 * math.sqrt(max(0, 1 - b ** 0.8))
        strand(h, x, y + random.uniform(-.06, .08), z, random.uniform(.18, .46), spread=2.2)
    return h

def trough(ox):
    h = House('trough', ox)
    for s in (-1, 1):
        h.box(0, 0.34, s * 0.3, 1.9, 0.42, 0.07, DRIFT, uvscale=1.0, rx=s * 0.16)
        h.box(s * 0.95, 0.34, 0, 0.07, 0.46, 0.68, DRIFT)
        for dz in (-0.2, 0.2): h.box(s * 0.75, 0.09, dz * 1.3, 0.1, 0.2, 0.1, DARK)
        h.box(s * 0.6, 0.34, 0, 0.05, 0.47, 0.72, RUST, bevel=0.004)
    h.box(0, 0.14, 0, 1.85, 0.06, 0.52, DARK)
    h.box(0, 0.47, 0, 1.82, 0.02, 0.56, WATER, bevel=0)
    h.cyl(-1.2, 0.55, 0, 0.055, 1.1, RUST, segs=10)
    tube(h, [(-1.2, 1.05, 0), (-1.0, 1.1, 0), (-0.85, 0.98, 0)], 0.035, RUST)
    tube(h, [(-1.22, 1.1, 0), (-1.35, 1.25, 0), (-1.55, 1.18, 0)], 0.022, IRON)
    for dz in (-0.55, 0.62):                                            # cántaras de leche
        x = 1.3 if dz < 0 else 1.45
        h.cyl(x, 0.3, dz, 0.19, 0.55, RUST, segs=20)
        h.cyl(x, 0.64, dz, 0.19, 0.14, RUST, segs=20, radius2=0.11)
        h.cyl(x, 0.77, dz, 0.11, 0.12, RUST, segs=20); h.cyl(x, 0.85, dz, 0.14, 0.04, IRON, segs=20)
        for s in (-1, 1): tube(h, [(x + s * 0.18, 0.5, dz), (x + s * 0.25, 0.62, dz), (x + s * 0.12, 0.7, dz)], 0.015, IRON, segs=5)
    return h

def tool(h, x, z, kind, lean=0.22):
    a, b = V((x, 0.04, z + 0.45)), V((x, 1.55, z))
    tube(h, [tuple(a.lerp(b, i / 4)) for i in range(5)], 0.022, DRIFT, segs=8)
    d = (b - a).normalized()
    if kind == 'fork':
        h.box(a.x, 0.3, a.z - 0.075, 0.24, 0.03, 0.03, RUST)
        for dx in (-0.1, -0.033, 0.033, 0.1): tube(h, [(x + dx, 0.3, z + 0.37), (x + dx, 0.15, z + 0.43), (x + dx, 0.01, z + 0.5)], 0.01, RUST, segs=5)
    elif kind == 'shovel':
        rows = [[(x + dx * 0.13, 0.3 - v * 0.28 - abs(dx) * 0.0, z + 0.37 + v * 0.1 + dx * dx * 0.045) for dx in (-1, -0.5, 0, 0.5, 1)] for v in (0, 0.33, 0.66, 1)]
        grid(h, rows, RUST); grid(h, [[(p[0], p[1], p[2] - 0.012) for p in r] for r in rows], IRON, flip=True)
    else:
        h.box(x, 0.08, z + 0.45, 0.52, 0.05, 0.05, DARK)
        for k in range(10): h.box(x - 0.23 + k * 0.051, 0.035, z + 0.45, 0.014, 0.08, 0.014, IRON)

def muck(ox):
    """Barro pisado, paja suelta, carretilla con estiércol y herramientas apoyadas."""
    h = House('barn_yard', ox)
    for k, (cx, cz, r) in enumerate(((0, 0, 3.4), (2.6, 1.2, 2.1), (-2.4, 0.7, 2.3))):
        rows = []
        for i in range(7):
            rr = r * i / 6
            rows.append([(cx + math.cos(a / 40 * 6.2832) * rr * (1 + 0.18 * math.sin(a / 40 * 6.2832 * 5 + k)), 0.014 + k * 0.006 - (i / 6) ** 3 * 0.035, cz + math.sin(a / 40 * 6.2832) * rr * 0.6 * (1 + 0.14 * math.cos(a / 40 * 6.2832 * 7))) for a in range(41)])
        grid(h, rows, MUD, [[(p[0] * 0.45, p[2] * 0.45) for p in row] for row in rows], flip=True)
    for i in range(900):
        cx, cz = random.gauss(0, 2.0), random.gauss(0.3, 0.9)
        strand(h, cx, 0.025 + random.random() * 0.03, cz, random.uniform(.12, .4))
    for i in range(70):
        h.blob(random.gauss(0, 2.2), 0.02, random.gauss(0.4, 0.9), random.uniform(.02, .06), 0.02, random.uniform(.02, .06), MANURE if i % 2 else STONE, subdiv=1, noise=0.4, seed=i)
    # carretilla
    wx, wz = 2.7, 0.9
    for s in (-1, 1):
        h.box(wx, 0.55, wz + s * 0.3, 0.95, 0.36, 0.04, RUST, rx=s * 0.3)
        tube(h, [(wx - 1.0, 0.62, wz + s * 0.3), (wx - 0.3, 0.38, wz + s * 0.27), (wx + 0.65, 0.22, wz + s * 0.06)], 0.026, DARK, segs=8)
        h.box(wx - 0.3, 0.18, wz + s * 0.28, 0.05, 0.38, 0.05, IRON, rz=0.2)
    h.box(wx, 0.37, wz, 0.9, 0.04, 0.5, RUST)
    for s in (-1, 1): h.box(wx + s * 0.49, 0.55, wz, 0.04, 0.36, 0.62, RUST, rz=-s * 0.3)
    h.blob(wx, 0.66, wz, 0.46, 0.17, 0.3, MANURE, subdiv=4, noise=0.3, seed=9)
    for i in range(160): strand(h, wx + random.gauss(0, .22), 0.8 + random.uniform(-.03, .04), wz + random.gauss(0, .13), random.uniform(.1, .28), spread=2)
    h.wheel(wx + 0.68, 0.2, wz, 0.2, 'z')
    for k, kind in enumerate(('fork', 'shovel', 'rake')): tool(h, -3.0 + k * 0.45, -0.9, kind)
    h.sack(-1.7, -0.8, 3); h.sack(-1.25, -0.95, 4); h.crate(-3.6, 0, 0.1, 0.55, 0.25)
    return h

def chicken(ox, name, body):
    h = House(name, ox)
    h.blob(0, 0.27, 0, 0.11, 0.115, 0.17, body, subdiv=3, noise=0.06, seed=1)
    h.blob(0, 0.37, 0.14, 0.055, 0.09, 0.06, body, subdiv=3, noise=0.04, seed=2, rot=(0.5, 0, 0))
    h.blob(0, 0.46, 0.18, 0.055, 0.055, 0.062, body, subdiv=3, noise=0.03, seed=3)
    h.box(0, 0.455, 0.255, 0.028, 0.024, 0.055, BEAK, bevel=0.008)
    h.blob(0, 0.52, 0.175, 0.012, 0.032, 0.04, CRIMSON, subdiv=2, noise=0.4, seed=4)
    h.blob(0, 0.42, 0.235, 0.012, 0.025, 0.012, CRIMSON, subdiv=1, noise=0.1)
    for s in (-1, 1):
        h.blob(s * 0.048, 0.47, 0.205, 0.01, 0.01, 0.01, IRON, subdiv=1, noise=0)
        h.blob(s * 0.1, 0.29, -0.02, 0.028, 0.075, 0.13, body, subdiv=3, noise=0.12, seed=7 + s, rot=(-0.2, 0, 0))
        h.cyl(s * 0.045, 0.1, 0, 0.009, 0.2, BEAK, segs=6)
        for a in (-0.5, 0, 0.5): h.box(s * 0.045 + math.sin(a) * 0.03, 0.008, 0.03, 0.012, 0.012, 0.075, BEAK, ry=a, bevel=0)
    for k in range(7): h.box((k - 3) * 0.018, 0.37 - abs(k - 3) * 0.008, -0.18, 0.024, 0.012, 0.15, body, rx=0.85 + random.uniform(-.1, .1), ry=(k - 3) * 0.12, bevel=0.005)
    return h

houses = [boat('boat_blue', 0, NAVY, CREAM), boat('boat_red', 8, CRIMSON, CREAM), boat('boat_green', 16, MOSS, CREAM), jetty(28), lighthouse(48),
          haystack(66), bale(74), cart(82), trough(90), muck(102), chicken(112, 'hen_white', FEATHER), chicken(116, 'hen_brown', FEATHER2)]
XS = (0, 8, 16, 28, 48, 66, 74, 82, 90, 102, 112, 116)

solids = []
for h in houses:
    a, g = h.finish(); solids.append(a)
    bpy.data.objects.remove(g)
for o in solids: print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', flush=True)
if '--preview' in sys.argv:
    for i, (cam, at) in enumerate((((4.5, -4.5, 3.0), (0, 0, 0.3)), ((34, -30, 6), (28, -11, 0)), ((62, -30, 14), (47, 0, 9)), ((84, -8, 4), (82, 0, 0.8)), ((104, -8, 4), (102, 0, 0.3)))):
        preview(f'/home/claude/shots/props_{i}.png', cam, at, size=(640, 480), samples=10, sun_dir=(0.5, -0.7, 0.8))
else:
    bpy.ops.object.select_all(action='DESELECT')
    for o in solids: o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['UV1']
    bpy.context.view_layer.objects.active = solids[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0004)
    bpy.ops.object.mode_set(mode='OBJECT'); print('uv ok', flush=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 0.8
    img = bpy.data.images.new('props_ao', 2048, 2048, alpha=False); img.colorspace_settings.name = 'Non-Color'
    for m in MATS:
        node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = img; node.name = 'AO_IMG'; m.node_tree.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT')
    for o in solids: o.select_set(True)
    bpy.context.view_layer.objects.active = solids[0]
    sc.render.bake.margin = 4; sc.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')
    path = '/home/claude/assets/props_ao.png'
    img.filepath_raw = path; img.file_format = 'PNG'; img.save(); print('ao ok', flush=True)
    attach_ao(solids[0], path)
    for o, x in zip(solids, XS): o.data.transform(Matrix.Translation((-x, 0, 0)))
    export_glb('/home/claude/assets/out/props.glb', solids)
