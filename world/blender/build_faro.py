"""Faro visitable: basamento de sillería, torre hueca con escalera de caracol, balcón, linterna y casa del farero (faro.glb).
Medidas que usa el juego (src/world/Lighthouse.js): suelo 1,12 · balcón 16,72 · 80 peldaños en dos vueltas."""
src2 = open('/home/claude/assets/build_props.py').read()
exec(src2[:src2.index("def lighthouse(ox)")])
random.seed(5)
WGLASS = flat('faro_glass', '#cfe6ea', 0.05); IN_WALL = textured('plaster'); MATS[IN_WALL].name = 'faro_plaster'
IN_STONE = textured('stone_chimney'); MATS[IN_STONE].name = 'faro_stone'
IN_WOOD = textured('planks_dark'); MATS[IN_WOOD].name = 'faro_wood'
TAU = math.tau
BASE, TOP, APRON = 1.12, 16.72, 0.32
A0 = math.pi / 2 + 0.75; N = 80; RISE = (TOP - BASE) / N; DA = TAU / 40
R = lambda y: 3.0 - (y - BASE) / (TOP - BASE) * 0.9
T = 0.34
pol = lambda a, r, y: (math.cos(a) * r, y, math.sin(a) * r)

def quad(h, pts, uvs, mat, n, smooth=False):
    vs = [h.B.bm.verts.new(h.P(*p)) for p in pts]
    q = [V(p) for p in pts]; nn = (q[1] - q[0]).cross(q[2] - q[0])
    # P() cambia de mano: (x, -z, y)
    order = [0, 1, 2, 3] if nn.dot(V(n)) > 0 else [3, 2, 1, 0]
    f = h.B.bm.faces.new([vs[i] for i in order]); f.material_index = mat; f.smooth = smooth
    for l, i in zip(f.loops, order): l[h.B.uv0].uv = uvs[i]

def shell(h, r, y0, y1, openings, mat, inward, step=0.5, ub=0.45):
    """Pared cilíndrica (o cónica) con huecos de verdad: openings = [(ángulo, medio ancho en rad, y0, y1)]"""
    A = sorted({k / 60 * TAU for k in range(61)} | {(a + s * w) % TAU for a, w, _, _ in openings for s in (-1, 1)})
    Y = sorted({y0, y1} | {y0 + (y1 - y0) * k / max(1, round((y1 - y0) / step)) for k in range(round((y1 - y0) / step) + 1)} | {v for o in openings for v in o[2:] if y0 < v < y1})
    hole = lambda a, y: any(abs((a - c + math.pi) % TAU - math.pi) < w and p < y < q for c, w, p, q in openings)
    for a, b in zip(A, A[1:]):
        if b - a < 1e-6: continue
        for p, q in zip(Y, Y[1:]):
            if q - p < 1e-6 or hole((a + b) / 2, (p + q) / 2): continue
            m = (a + b) / 2; s = -1 if inward else 1
            quad(h, [pol(a, r(p), p), pol(a, r(q), q), pol(b, r(q), q), pol(b, r(p), p)], [(a * 2.6 * ub, p * ub), (a * 2.6 * ub, q * ub), (b * 2.6 * ub, q * ub), (b * 2.6 * ub, p * ub)], mat, (math.cos(m) * s, 0, math.sin(m) * s), True)

def jambs(h, openings, mat):
    for c, w, p, q in openings:
        for y, up in ((p, 1), (q, -1)):
            for k in range(4):
                a, b = c - w + 2 * w * k / 4, c - w + 2 * w * (k + 1) / 4
                quad(h, [pol(a, R(y), y), pol(b, R(y), y), pol(b, R(y) - T, y), pol(a, R(y) - T, y)], [(0, a), (0, b), (.2, b), (.2, a)], mat, (0, up, 0))
        for s in (-1, 1):
            a = c + s * w; t = (math.sin(a) * s, 0, -math.cos(a) * s)
            quad(h, [pol(a, R(p), p), pol(a, R(q), q), pol(a, R(q) - T, q), pol(a, R(p) - T, p)], [(0, p * .45), (0, q * .45), (.15, q * .45), (.15, p * .45)], mat, t)

def ring(h, r0, r1, y, a0, a1, mat, up=1, seg=0.1, ub=0.45):
    n = max(1, round((a1 - a0) / seg))
    for k in range(n):
        a, b = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n
        P = [pol(a, r0, y), pol(a, r1, y), pol(b, r1, y), pol(b, r0, y)]
        quad(h, P, [(p[0] * ub, p[2] * ub) for p in P], mat, (0, up, 0))

def rim(h, r, y0, y1, a0, a1, mat, out=1, seg=0.1, ub=0.45):
    n = max(1, round((a1 - a0) / seg))
    for k in range(n):
        a, b = a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n; m = (a + b) / 2
        quad(h, [pol(a, r, y0), pol(a, r, y1), pol(b, r, y1), pol(b, r, y0)], [(a * r * ub, y0 * ub), (a * r * ub, y1 * ub), (b * r * ub, y1 * ub), (b * r * ub, y0 * ub)], mat, (math.cos(m) * out, 0, math.sin(m) * out), True)

def pbox(h, a, r, y, sr, sy, st, mat, **kw):
    h.box(math.cos(a) * r, y, math.sin(a) * r, sr, sy, st, mat, ry=-a, **kw)

def courses(h, r, y0, y1, rows, wide, mat, skip=None):
    hh = (y1 - y0) / rows
    for row in range(rows):
        y = y0 + (row + 0.5) * hh; a = (row % 2) * wide / r / 2
        end = a + TAU
        while a < end - 1e-3:
            w = min(random.uniform(.8, 1.2) * wide / r, end - a)
            if end - a - w < .4 * wide / r: w = end - a
            if not (skip and skip(a + w / 2, y)): pbox(h, a + w / 2, r - 0.17 + random.uniform(-.015, .02), y, 0.4, hh - 0.025, w * r - 0.03, mat, bevel=0.03, uvscale=0.9)
            a += w

def faro(ox):
    h = House('faro', ox)
    # ── explanada de sillares que baja hasta bajo la arena, y zócalo de la torre
    courses(h, 6.7, -1.5, APRON, 5, 0.85, STONE)
    ring(h, 0, 6.55, APRON - 0.03, 0, TAU, STONE, ub=0.5)
    for r, wide in ((6.0, .9), (5.0, .85), (4.4, .8)):
        n = round(TAU * r / wide)
        for k in range(n):
            a = (k + .5 * (r == 5.0)) / n * TAU
            if math.cos(a) * r < -1.6 and -2.4 < math.sin(a) * r < 1.2: continue
            pbox(h, a, r, APRON - 0.05 + random.uniform(-.008, .008), 0.94 if r > 4.5 else .5, 0.12, TAU * r / n - 0.03, STONE, bevel=0.02, uvscale=0.8)
    stairs = lambda a, y: abs((a - math.pi / 2 + math.pi) % TAU - math.pi) < 0.27 and False
    courses(h, 4.2, APRON - 0.05, BASE - 0.1, 3, 0.6, STONE, stairs)
    ring(h, 2.6, 4.2, BASE - 0.02, 0, TAU, CHIM, ub=0.5)
    n = 30
    for k in range(n): pbox(h, (k + .5) / n * TAU, 3.98, BASE - 0.05, 0.62, 0.13, TAU * 4.2 / n - 0.012, CHIM, bevel=0.025, uvscale=0.8)
    # escalinata con pretiles
    for k in range(4):
        hh = 0.2 * (k + 1); z = 5.62 - k * 0.36
        h.box(0, APRON + hh / 2 - 0.02, (z + 3.9) / 2, 2.2, hh + 0.04, z - 3.9, CHIM, bevel=0.02, uvscale=0.7)
    for s in (-1, 1):
        h.box(s * 1.28, APRON + 0.42, 4.75, 0.34, 0.9, 1.75, STONE, bevel=0.03, uvscale=0.9)
        h.box(s * 1.28, APRON + 0.92, 4.75, 0.46, 0.12, 1.9, CHIM, bevel=0.03, uvscale=0.9)
        h.cyl(s * 1.28, APRON + 1.1, 5.45, 0.13, 0.26, CHIM, segs=14, radius2=0.09); h.blob(s * 1.28, APRON + 1.32, 5.45, .15, .15, .15, CHIM, subdiv=3, noise=0)
    # ── torre
    windows = []
    for i in (13, 26, 47, 56, 67):
        a = (A0 + i * DA) % TAU; y = BASE + i * RISE + 1.45; windows.append((a, 0.3 / (R(y) - T / 2), y - 0.45, y + 0.45))
    door = [(math.pi / 2, 0.56 / 2.86, BASE, BASE + 2.2)]
    holes = windows + door
    edges = [BASE + (TOP - BASE) * k / 6 for k in range(7)]
    for i in range(6): shell(h, R, edges[i], edges[i + 1], holes, LHR if i % 2 else LHW, False)
    shell(h, lambda y: R(y) - T, BASE, TOP - 0.16, holes, IN_WALL, True)
    jambs(h, holes, CHIM)
    for y in edges[1:-1]:
        rr = R(y)
        lathe(h, [(rr, y - 0.06), (rr + 0.07, y - 0.03), (rr + 0.07, y + 0.05), (rr, y + 0.08)], CHIM, smooth=False)
    lathe(h, [(3.02, BASE + 0.34), (3.12, BASE + 0.3), (3.14, BASE - .02)][::-1][:0] or [(3.14, BASE - .02), (3.14, BASE + .3), (3.0, BASE + .38)], CHIM, smooth=False) if False else None
    for k in range(26):
        a = (k + .5) / 26 * TAU
        if abs((a - math.pi / 2 + math.pi) % TAU - math.pi) < 0.33: continue
        pbox(h, a, 3.02, BASE + 0.16, 0.2, 0.36, TAU * 3.05 / 26 - 0.02, CHIM, bevel=0.03, uvscale=0.9)
    # marco de sillería y arco de la puerta
    for s in (-1, 1):
        for k in range(7): pbox(h, math.pi / 2 + s * (0.72 + (k % 2) * .03) / 3.0, 3.0, BASE + 0.16 + k * 0.315, 0.3, 0.3, 0.3 + (k % 2) * 0.08, STONE, bevel=0.025)
    for k in range(9):
        a = math.pi * (k + .5) / 9
        h.box(math.cos(a) * 0.74, BASE + 2.25 + math.sin(a) * 0.45, 3.02 - .1 * abs(math.cos(a)) - .02, 0.24, 0.3, 0.3, STONE, rz=a - math.pi / 2, bevel=0.025)
    for k in range(6):
        u = -0.5 + k * .2; hh = 0.36 * math.sqrt(max(0, 1 - (u / .66) ** 2)); h.box(u, BASE + 2.2 + hh / 2, 2.9, .2, hh + .04, .1, DOOR, bevel=0)
    # ventanas: cerco, cristal y alféizar
    for a, w, y0, y1 in windows:
        y = (y0 + y1) / 2; r = R(y)
        for s in (-1, 1): pbox(h, a + s * 0.36 / r, r + .02, y, 0.16, 1.02, 0.12, CHIM)
        pbox(h, a, r + .05, y1 + .08, 0.22, 0.15, 0.9, CHIM); pbox(h, a, r + .06, y0 - .06, 0.26, 0.11, 0.9, CHIM)
        pbox(h, a, r - .16, y, 0.012, 0.9, 0.6, WGLASS, bevel=0)
        pbox(h, a, r - .16, y, 0.045, 0.9, 0.045, PWHITE); pbox(h, a, r - .16, y + .1, 0.045, 0.045, 0.6, PWHITE)
        for s in (-1, 1): pbox(h, a + s * .28 / r, r - .16, y, .05, .9, .05, PWHITE)
        for yy in (y0 + .025, y1 - .025): pbox(h, a, r - .16, yy, .05, .05, .6, PWHITE)
    # ── interior: suelo, escalera volada, barandilla
    ring(h, 0, 2.75, BASE + 0.005, 0, TAU, IN_STONE, ub=0.6)
    rail = []
    for i in range(N):
        a = A0 + (i + .5) * DA; y = BASE + (i + 1) * RISE; ro = R(y) - T + .06; ri = R(y) - T - 0.98
        m = (ro + ri) / 2
        pbox(h, a, m, y - 0.1, ro - ri, 0.2, DA * ro + .03, IN_STONE, bevel=0.018, uvscale=0.8)
        if i % 2 == 0: h.cyl(*[(c if j != 1 else y + .48) for j, c in enumerate(pol(a, ri + .06, 0))], .014, .98, IRON, segs=6)
        rail.append(pol(a, ri + .06, y + .97))
    tube(h, rail, .026, BRASS, segs=8); tube(h, [(x, y - .5, z) for x, y, z in rail], .012, IRON, segs=6)
    h.cyl(*pol(A0 - .02, R(BASE) - T - .92, BASE + .6), .05, 1.2, IRON, segs=10); h.blob(*pol(A0 - .02, R(BASE) - T - .92, BASE + 1.25), .08, .08, .08, BRASS, subdiv=2, noise=0)
    # pesas del mecanismo de relojería que giraba la linterna: cadena por el ojo de la escalera
    h.cyl(0, (TOP + 3) / 2 + .3, 0, .012, TOP - 3.4, IRON, segs=6)
    h.cyl(0, 3.0, 0, .16, .7, BRASS, segs=18); h.cyl(0, 3.42, 0, .05, .14, IRON, segs=8)
    # faroles en la pared
    for i in (6, 20, 36, 53, 68):
        a = A0 + (i + .5) * DA; y = BASE + i * RISE + 2.05; r = R(y) - T
        pbox(h, a, r - .1, y + .16, .22, .03, .03, IRON); pbox(h, a, r - .19, y, .13, .2, .13, LAMPGLASS)
        h.cyl(*pol(a, r - .19, y + .15), .12, .09, IRON, segs=4, radius2=.02); pbox(h, a, r - .19, y - .12, .17, .025, .17, IRON)
    # enseres bajo la escalera: mesa con carta náutica, arcón, barriles, cabos, remos y salvavidas
    spot = lambda i, r: (math.cos(A0 + i * DA) * r, math.sin(A0 + i * DA) * r)
    def furniture(i, r, parts):
        x, z = spot(i, r); ry = -(A0 + i * DA); c, s = math.cos(-ry), math.sin(-ry)
        for (dx, y, dz, sx, sy, sz, m) in parts: h.box(x + dx * c - dz * s, BASE + y, z + dx * s + dz * c, sx, sy, sz, m, ry=ry, bevel=.01, uvscale=.8)
    furniture(24, 2.05, [(0, .76, 0, .72, .05, 1.3, IN_WOOD)] + [(sx * .29, .37, sz * .57, .07, .74, .07, IN_WOOD) for sx in (-1, 1) for sz in (-1, 1)] + [(0, .64, 0, .6, .12, 1.16, IN_WOOD), (-.05, .79, .1, .5, .006, .74, CANVAS), (.2, .82, -.45, .18, .07, .26, CRIMSON), (.2, .88, -.45, .16, .05, .24, NAVY)])
    x, z = spot(24.2, 1.95); h.cyl(x + .1, BASE + .84, z + .28, .06, .1, BRASS, segs=12); h.cyl(x + .1, BASE + .98, z + .28, .035, .18, LAMPGLASS, segs=10)
    furniture(15, 2.15, [(0, .24, 0, .55, .44, 1.0, IN_WOOD), (0, .5, 0, .58, .1, 1.04, IN_WOOD)] + [(0, .28, dz, .585, .5, .05, IRON) for dz in (-.34, .34)] + [(-.3, .42, 0, .03, .12, .1, BRASS)])
    def barrel(x, z, r=.29, H=.86):
        prof = [(r * .82, 0), (r * .95, .2 * H), (r, .5 * H), (r * .95, .8 * H), (r * .82, H)]
        lathe2 = [[(x + math.cos(k / 20 * TAU) * rr, BASE + y, z + math.sin(k / 20 * TAU) * rr) for k in range(21)] for rr, y in prof]
        grid(h, lathe2, IN_WOOD, uvscale=.8)
        for t in (.12, .34, .66, .88):
            rr = r * (1 - .18 * (2 * t - 1) ** 2) + .006; tube(h, [(x + math.cos(k / 24 * TAU) * rr, BASE + t * H, z + math.sin(k / 24 * TAU) * rr) for k in range(25)], .014, IRON, segs=5)
        h.cyl(x, BASE + H - .02, z, r * .8, .03, IN_WOOD, segs=20)
    barrel(*spot(31, 2.25)); barrel(*spot(34.2, 2.27))
    x, z = spot(19.5, 2.2); coil(h, x, BASE + .02, z, R=.26, r=.028, turns=5)
    for k, i in enumerate((10.6, 11.1)): a = A0 + i * DA; p, q = pol(a, 2.2, BASE), pol(a + .1, 2.58, BASE + 1.85); tube(h, [p, q], .022, PLK, segs=6); h.box(q[0], q[1] - .1, q[2], .03, .5, .14, PLK, ry=-a)
    a = A0 + 28 * DA; r = R(3) - T - .06; c = V(pol(a, r, BASE + 1.65)); t = V((-math.sin(a), 0, math.cos(a)))
    for k in range(4): tube(h, [tuple(c + t * math.cos(u) * .3 + V((0, 1, 0)) * math.sin(u) * .3) for u in [k * TAU / 4 + j / 8 * TAU / 4 * .98 for j in range(9)]], .062, LHR if k % 2 else LHW, segs=10)
    # ── balcón
    for k in range(22):
        a = k / 22 * TAU
        for j, (d, yy) in enumerate(((0.14, -0.62), (0.32, -0.36), )): pbox(h, a, R(TOP) + d, TOP + yy, 0.28 + j * .36, 0.26, 0.17, CHIM, bevel=.02)
    HA, HB = A0, A0 + TAU - 1.75     # el resto es el hueco de la escalera
    ring(h, 2.05, 3.05, TOP, 0, TAU, CHIM); ring(h, 1.6, 3.05, TOP - .2, 0, TAU, CHIM, up=-1); rim(h, 3.05, TOP - .2, TOP, 0, TAU, CHIM)
    for k in range(44):
        a = k / 44 * TAU; p = pol(a, 2.95, 0)
        h.cyl(p[0], TOP + .52, p[2], .018, 1.04, IRON, segs=6)
    for yy, rr in ((1.06, .034), (.72, .014), (.14, .014)): tube(h, [pol(k / 72 * TAU, 2.95, TOP + yy) for k in range(73)], rr, IRON, segs=6)
    # ── linterna: suelo de tablas con el hueco de la escalera, murete, montantes, cristales y puerta abierta
    RL = 1.86; HD = A0 + 1.55; HW = .42 / RL
    ring(h, .78, 2.05, TOP + .002, HA, HB, IN_WOOD, ub=.8); ring(h, 0, .78, TOP + .002, 0, TAU, IN_WOOD, ub=.8)
    ring(h, .78, 1.8, TOP - .2, HA, HB, IN_WALL, up=-1); ring(h, .03, .78, TOP - .2, 0, TAU, IN_WALL, up=-1); rim(h, .78, TOP - .2, TOP, HB, HA + TAU, IN_WOOD)
    for a in (HA, HB): quad(h, [pol(a, .78, TOP - .2), pol(a, .78, TOP), pol(a, 1.8, TOP), pol(a, 1.8, TOP - .2)], [(0, 0), (0, .2), (1, .2), (1, 0)], IN_WOOD, (math.sin(a), 0, -math.cos(a)) if a == HA else (-math.sin(a), 0, math.cos(a)))
    # barandilla del hueco
    pts = [pol(HB + (HA + TAU - HB) * k / 14, .82, TOP + .95) for k in range(15)]; pts = [pol(HB, 1.7, TOP + .95)] + pts
    tube(h, pts, .024, BRASS, segs=8)
    for p in pts[::2] + [pts[-1]]: h.cyl(p[0], TOP + .47, p[2], .014, .95, IRON, segs=6)
    gap = (HD, HW, TOP, TOP + 2.12)
    shell(h, lambda y: RL + .05, TOP, TOP + .8, [gap], LHR, False, step=.8); shell(h, lambda y: RL - .05, TOP, TOP + .8, [gap], LHR, True, step=.8)
    ring(h, RL - .07, RL + .07, TOP + .8, HD + HW, HD + TAU - HW, IRON); 
    shell(h, lambda y: RL, TOP + .8, TOP + 2.55, [gap], WGLASS, False, step=2)
    K = 14
    for k in range(K):
        a = HD + HW + k / (K - 1) * (TAU - 2 * HW); low = TOP if k in (0, K - 1) else TOP + .8
        pbox(h, a, RL, (low + TOP + 2.55) / 2, .07, TOP + 2.55 - low, .06, IRON)
    for yy in (1.68, 2.12, 2.55): tube(h, [pol(HD + HW + k / 48 * (TAU - 2 * HW), RL, TOP + yy) for k in range(49)], .03, IRON, segs=6)
    tube(h, [pol(HD - HW + k / 6 * 2 * HW, RL, TOP + 2.12) for k in range(7)], .03, IRON, segs=6)
    p = pol(HD - HW, RL, 0); d = HD - HW + .35; c = (p[0] + math.cos(d) * .42, 0, p[2] + math.sin(d) * .42)
    h.box(c[0], TOP + .42, c[2], .82, .8, .05, LHR, ry=-d); h.box(c[0], TOP + 1.46, c[2], .8, 1.26, .012, WGLASS, ry=-d, bevel=0)
    for u in (-.4, .4): h.box(c[0] + math.cos(d) * u, TOP + 1.06, c[2] + math.sin(d) * u, .05, 2.08, .06, IRON, ry=-d)
    for yy in (.84, 2.08): h.box(c[0], TOP + yy, c[2], .84, .05, .06, IRON, ry=-d)
    # óptica de Fresnel sobre su pedestal de bronce
    h.cyl(0, TOP + .35, 0, .42, .7, IRON, segs=20); h.cyl(0, TOP + .74, 0, .56, .1, BRASS, segs=28)
    lathe(h, [(.3, TOP + .8), (.4, TOP + 1.0), (.46, TOP + 1.35), (.46, TOP + 1.65), (.4, TOP + 2.0), (.3, TOP + 2.2)], LAMPGLASS, segs=20)
    for k in range(9):
        y = TOP + .86 + k * .16; rr = .5 + .07 * math.cos((k - 4) / 4 * 1.2); tube(h, [pol(j / 28 * TAU, rr, y) for j in range(29)], .04, WGLASS, segs=6)
    for k in range(8): pbox(h, k / 8 * TAU, .6, TOP + 1.5, .03, 1.5, .03, BRASS)
    h.cyl(0, TOP + 2.28, 0, .5, .08, BRASS, segs=28)
    # cúpula, bola y veleta
    dome = [(2.12, TOP + 2.55), (2.08, TOP + 2.75), (1.78, TOP + 3.2), (1.25, TOP + 3.6), (.6, TOP + 3.84), (.16, TOP + 3.94)]
    lathe(h, dome, CRIMSON, segs=28, smooth=False); lathe(h, [(r - .06, y - .03) for r, y in dome][::-1], IN_WALL, segs=28)
    for k in range(14): tube(h, [pol(k / 14 * TAU, r, y + .015) for r, y in dome], .03, IRON, segs=5)
    h.blob(0, TOP + 4.14, 0, .24, .24, .24, BRASS, subdiv=3, noise=0); h.cyl(0, TOP + 4.85, 0, .022, 1.3, IRON, segs=8)
    h.box(.18, TOP + 5.1, 0, .6, .035, .035, IRON); h.box(.52, TOP + 5.1, 0, .2, .22, .02, BRASS)
    # ── casa del farero, adosada sobre la explanada
    W, D, E = 3.6, 3.2, 2.45; bx, bz, by = -4.35, -0.6, APRON
    h.box(bx, by + E / 2, bz, W, E, D, PLASTER, uvscale=.6); h.box(bx, by + .2, bz, W + .12, .44, D + .12, STONE, uvscale=.7, bevel=.03)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for k in range(6): h.box(bx + sx * (W / 2 - .06 - (k % 2) * .05), by + .6 + k * .33, bz + sz * (D / 2 - .06 - ((k + 1) % 2) * .05), .32 + (k % 2) * .1, .3, .32 + ((k + 1) % 2) * .1, STONE, bevel=.03)
    for s in (-1, 1):
        slab = math.hypot(D / 2 + .3, 1.2); ang = math.atan2(1.2, D / 2 + .3)
        for row in range(8):
            t = (row + .5) / 8
            for k in range(13): h.box(bx - W / 2 - .1 + k * .31 + (row % 2) * .1, by + E + 1.2 * t + .03, bz + s * (D / 2 + .3) * (1 - t), .29, .035, slab / 8 * 1.35, SLATE, rx=s * (ang - .07), bevel=.008)
        h.poly([(bx - s * W / 2, by + E, bz + s * D / 2), (bx - s * W / 2, by + E, bz - s * D / 2), (bx - s * W / 2, by + E + 1.2, bz)], PLASTER)
        h.poly([(bx - s * (W / 2 + .2), by + E + .0, bz + s * (D / 2 + .3)), (bx + s * (W / 2 + .2), by + E, bz + s * (D / 2 + .3)), (bx + s * (W / 2 + .2), by + E + 1.2, bz), (bx - s * (W / 2 + .2), by + E + 1.2, bz)], DARK)
    h.box(bx, by + E + 1.25, bz, W + .2, .09, .12, IRON)
    h.box(bx - .9, by + E + 1.1, bz - .5, .5, 1.3, .5, CHIM, bevel=.02); h.box(bx - .9, by + E + 1.78, bz - .5, .62, .1, .62, CHIM)
    fz = bz + D / 2
    for k in range(5): h.box(bx - .42 + k * .2 - .5, by + 1.05, fz + .02, .19, 2.05, .07, DOOR)
    for s in (-1, 1): h.box(bx - .52 + s * .56, by + 1.05, fz + .03, .12, 2.1, .14, DARK)
    h.box(bx - .52, by + 2.14, fz + .04, 1.34, .14, .18, DARK); h.box(bx - .52, by + .06, fz + .3, 1.3, .13, .5, CHIM)
    for x in (bx + .85,):
        h.box(x, by + 1.4, fz + .02, .7, .85, .08, LAMPGLASS); h.box(x, by + 1.4, fz + .07, .04, .85, .03, PWHITE); h.box(x, by + 1.4, fz + .07, .7, .04, .03, PWHITE)
        for s in (-1, 1): h.box(x + s * .4, by + 1.4, fz + .05, .1, 1.0, .1, NAVY); 
        h.box(x, by + 1.88, fz + .05, .95, .1, .12, NAVY); h.box(x, by + .92, fz + .08, .95, .08, .2, CHIM)
    # banco mirando al mar, noray y ancla en la explanada
    for k in range(3): h.box(4.75, APRON + .46, 2.2 + k * .13, 1.5, .045, .115, PLK, ry=.6)
    for s in (-.55, .55): h.box(4.75 + math.cos(.6) * s, APRON + .22, 2.33 - math.sin(.6) * s, .1, .44, .36, STONE, ry=.6)
    for a in (-1.2, -.35, -2.0): p = pol(a, 6.15, 0); h.cyl(p[0], APRON + .28, p[2], .13, .56, IRON, segs=16, radius2=.1); h.cyl(p[0], APRON + .57, p[2], .18, .1, IRON, segs=16)
    return h

def leaf(ox):
    h = House('faro_door', ox)
    for k in range(5): h.box(.108 + k * .21, 1.09, 0, .205, 2.14, .06, DOOR, uvscale=.6)
    for y in (.4, 1.1, 1.8):
        h.box(.53, y, .04, .95, .07, .02, IRON); h.box(.53, y, -.045, .95, .12, .03, DARK)
    for s in (-1, 1): h.cyl(.95, 1.05, s * .07, .035, .1, BRASS, axis='z', segs=12); h.blob(.95, 1.05, s * .12, .045, .045, .045, BRASS, subdiv=2, noise=0)
    return h

houses = [faro(0), leaf(30)]
XS = [0, 30]
tail = src2[src2.index('for h in houses:\n    a, g = h.finish()'):].replace('props_ao', 'faro_ao').replace('out/props.glb', 'out/faro.glb').replace('2048, 2048', '1536, 1536')
import re
tail = re.sub(r"for i, \(cam, at\) in enumerate\(.*?\)\):\n", "for i, (cam, at) in enumerate((((13, -20, 9), (0, 0, 8)), ((3, -11, 3), (0, 0, 1.6)), ((-9, -13, 5), (-2, 0, 1.4)), ((.6, .4, 2.9), (-.6, 1.4, 2.6)), ((3.2, -6.0, 20), (0, 0, 18)), ((0.1, .3, 9), (0.1, 0, 1)))):\n", tail, count=1, flags=re.S)
solids = []
exec(tail)
