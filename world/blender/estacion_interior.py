# Interiores: vestíbulo, sala de espera, cantina y despacho. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
HX_ = CX - .3; HALL = (-HX_, HX_, CB + T, CF - T); WAIT = (-WX + T, -CX, -4.3, WF - T); OFF = (-WX + T, -CX, WB + T, -4.45); CAN = (CX, WX - T, WB + T, WF - T); CON = (-QX + T, -WX - .15, CB + T, CF - T); COR = (WX + .15, QX - T, CB + T, CF - T)
ROOMS = [{'id': n, 'x0': r[0], 'x1': r[1], 'z0': round(r[2], 3), 'z1': round(r[3], 3), 'y0': F, 'y1': round(h, 3)} for n, r, h in (('vestibulo', HALL, HC), ('espera', WAIT, WC), ('despacho', OFF, WC), ('cantina', CAN, WC), ('consigna', CON, QC), ('correos', COR, QC))]
mir = lambda ops: [(-c, w, a, b, r) for c, w, a, b, r in ops]
TK = [(-5.55, .85, F + 1.08, F + 1.72, .3), (-6.75, .85, F + 1.08, F + 1.72, .3)]; opW = (-2.45, 1.4, F, F + 2.2, .45); opC2 = (-4.1, 1.8, F, F + 2.25, .55); opO = (-4.75 - D_, .95, F, F + 2.15, 0)
def faces(r, front=(), back=(), left=(), right=()):
    """Las cuatro paredes vistas desde dentro: (x, z, giro, u0, u1, huecos en u)."""
    x0, x1, z0, z1 = r; return [(0, z1, pi, -x1, -x0, mir(front)), (0, z0, 0, x0, x1, list(back)), (x0, 0, pi / 2, -z1, -z0, mir(left)), (x1, 0, -pi / 2, z0, z1, list(right))]
inn = lambda ops: [o for o in ops if True]
HW = faces(HALL, opC['track'], mir(opC['street']), [opW] + TK, [opC2]); WW = faces(WAIT, WD(-1), [opO], [], [opW]); OW = faces(OFF, [opO], mir(W3(1)), [], TK); CW = faces(CAN, WD(1), mir(W3(-1)), [opC2], []); NW = faces(CON, Q3(-1, 1.6), mir(BLOCKS[1][4]), endL, []); PW = faces(COR, Q3(1, 1.6), mir(BLOCKS[2][4]), [], [(-c, w, a, b, q) for c, w, a, b, q in endR])
def skin(w, y1, mat, depth=0):
    x, z, ry, a, b, ops = w
    with I.at(x, 0, z, ry=ry): I.prism(notch(a, b, F - .02, [(b, y1), (a, y1)], [o for o in ops if o[2] <= F]), depth or .01, mat, holes=[arch(c, ww, y0, ys, r) for c, ww, y0, ys, r in ops if y0 > F], z0=-(depth or .01), back=False, sides=bool(depth))
for i, w in enumerate(HW): skin(w, HC, 'bwall', .3 if i > 1 else 0)
for w in WW: skin(w, WC, 'gwall')
for i, w in enumerate(OW): skin(w, WC, 'wall', .15 if i == 0 else 0)
for w in CW: skin(w, WC, 'rwall')
for w in NW: skin(w, QC, 'wall')
for w in PW: skin(w, QC, 'gwall')
def floor(r, mat, k=0):
    x0, x1, z0, z1 = r; I.box((x0 + x1) / 2, F - .02, (z0 + z1) / 2, x1 - x0, .04, z1 - z0, mat, bevel=0, off=(k, k), grain=None)
floor(HALL, 'hydro'); floor(WAIT, 'parquet'); floor(OFF, 'plank'); floor(CAN, 'checker'); floor(CON, 'cemento'); floor(COR, 'parquet')
for x, z, w, d in ((0, CF - T / 2, 1.9, T + .06), (0, CB + T / 2, 2.1, T + .06), (-8.85, WF - T / 2, 1.35, T + .06), (8.85, WF - T / 2, 1.35, T + .06), (-HX_ - .15, -2.45, .32, 1.4), (HX_ + .15, -4.1, .32, 1.8), (-4.75 - D_, -4.375, .95, .17), (-QM, CF - T / 2, 1.6, T + .06), (QM, CF - T / 2, 1.6, T + .06), (QM, CB + T / 2, 1.8, T + .06)): I.box(x, F - .018, z, w, .05, d, 'marble', bevel=.004)
def wains(w, h, mat, cap='dwood', base='dwood', panel=False, d=.02):
    x, z, ry, a, b, ops = w
    with I.at(x, 0, z, ry=ry):
        for p, q in spans(a, b, ops, F + h + .05, .1):
            low = [o for o in ops if False]; L = q - p; I.box((p + q) / 2, F + h / 2, d / 2, L, h, d, mat, bevel=0); I.box((p + q) / 2, F + h + .02, d / 2 + .02, L, .06, d + .04, cap, bevel=.012); I.box((p + q) / 2, F + .08, d / 2 + .008, L, .16, d + .02, base, bevel=.008)
            if panel:
                n = max(1, round(L / .55))
                for i in range(n): u = p + (i + .5) * L / n; I.box(u, F + .16 + (h - .22) / 2, d + .004, L / n - .13, h - .34, .02, 'mwood', bevel=.012)
        for o in ops:      # bajo las ventanas
            if F < o[2] < F + h + .05 and o[2] - F > .3 and o[0] - o[1] / 2 > a and o[0] + o[1] / 2 < b:
                hh = min(h, o[2] - F - .14); I.box(o[0], F + hh / 2, d / 2, o[1] + .2, hh, d, mat, bevel=0); I.box(o[0], F + .08, d / 2 + .008, o[1] + .2, .16, d + .02, base, bevel=.008)
for w in HW: wains(w, 1.25, 'tgreen', 'dwood', 'marble', d=.018)
for w in WW: wains(w, 1.05, 'dwood', 'dwood', 'dwood', True)
for w in OW: wains(w, .9, 'green', 'dwood', 'dwood')
for w in CW: wains(w, 1.35, 'twhite', 'red', 'dwood', d=.018)
for w in NW: wains(w, 1.2, 'green', 'dwood', 'dwood')
for w in PW: wains(w, 1.1, 'dwood', 'dwood', 'dwood', True)
for ws, m, pr in ((HW, 'dwood', 1), (WW, 'dwood', 1), (OW, 'dwood', 1), (CW, 'dwood', 1), (NW, 'dwood', 1), (PW, 'dwood', 1)):
    for x, z, ry, a, b, ops in ws:
        with I.at(x, 0, z, ry=ry):
            for o in ops:
                if o in mir(TK) or o in TK: continue
                casing(I, o, .0, .1, m, sill=o[2] > F)
for ws, y, mats in ((HW, HC, ('cwood', 'cwood')), (WW, WC, ('cwood', 'dwood')), (OW, WC, ('cwood', 'dwood')), (CW, WC, ('cwood', 'dwood')), (NW, QC, ('cwood', 'dwood')), (PW, QC, ('cwood', 'dwood'))):       # molduras de techo y riel de cuadros
    for x, z, ry, a, b, ops in ws:
        with I.at(x, 0, z, ry=ry):
            I.box((a + b) / 2, y - .07, .06, b - a, .14, .12, mats[0], bevel=.03); I.box((a + b) / 2, y - .19, .03, b - a, .1, .06, mats[0], bevel=.02)
            if y == HC: I.box((a + b) / 2, F + 3.95, .02, b - a, .07, .05, 'cwood', bevel=.015); [I.box(a + (i + .5) * (b - a) / 24, y - .17, .1, .09, .08, .1, 'cwood', bevel=.012) for i in range(24)]
# techos
x0, x1, z0, z1 = HALL; I.box(0, HC + .03, (z0 + z1) / 2, x1 - x0, .06, z1 - z0, 'cwood', bevel=0); nx, nz = 7, 5
for i in range(1, nx): x = x0 + (x1 - x0) * i / nx; I.box(x, HC - .09, (z0 + z1) / 2, .17, .2, z1 - z0, 'mwood', bevel=.015)
for j in range(1, nz): z = z0 + (z1 - z0) * j / nz; I.box(0, HC - .075, z, x1 - x0, .17, .15, 'mwood', bevel=.015)
for i in range(nx):
    for j in range(nz): cx, cz = x0 + (i + .5) * (x1 - x0) / nx, z0 + (j + .5) * (z1 - z0) / nz; I.box(cx, HC - .01, cz, 1.12, .03, 1.05, 'cwood', bevel=.012); I.lathe([(0, -.05), (.05, -.045), (.09, -.02), (.14, 0)][::-1][::-1], 'gold', 12, 'Y', (cx, HC - .02, cz))
for r, n, WC_ in ((WAIT, 6, WC), (OFF, 6, WC), (CAN, 6, WC), (CON, 7, QC), (COR, 7, QC)):
    x0, x1, z0, z1 = r; I.box((x0 + x1) / 2, WC_ + .03, (z0 + z1) / 2, x1 - x0, .06, z1 - z0, 'cwood', bevel=0); [I.box(x0 + (x1 - x0) * (i + .5) / n, WC_ - .08, (z0 + z1) / 2, .14, .17, z1 - z0, 'dwood', bevel=.012) for i in range(n)]
    m = round((z1 - z0) / .3); [I.box((x0 + x1) / 2, WC_ - .002, z0 + (z1 - z0) * i / m, x1 - x0, .008, .012, 'dwood', bevel=0) for i in range(1, m)]

# ───────────── Muebles de la biblioteca (Poly Haven): el juego ya los tiene; aquí solo se colocan y dan sombra ─────────────
bpy.ops.import_scene.gltf(filepath=FURN); ITEMS = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in [k.name for k, _ in LEAF]]:
    t = o
    while t.parent: t = t.parent
    ITEMS.setdefault(t.name, []).append((o.data, o.matrix_world.copy()))
SIZE = {}
for n, l in ITEMS.items():
    p = [C3.inverted() @ (m @ v.co) for d, m in l for v in d.vertices]; lo = [min(q[i] for q in p) for i in range(3)]; hi = [max(q[i] for q in p) for i in range(3)]; SIZE[n] = (lo, hi)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
def prop(n, x, z, ry=0, y=F, s=1, block=None, d2=None):
    lo, hi = SIZE[n]; PROPS.append({'n': n, 'x': round(x + OX, 3), 'y': round(y, 3), 'z': round(z, 3), 'ry': round(ry, 3), 's': s})
    if block is None: block = y < F + .05
    if block: w, d = (hi[0] - lo[0]) * s, (hi[2] - lo[2]) * s; BOX.append([round(x + OX, 3), round(z, 3), round(w / 2, 3), round(d / 2, 3), round(ry, 3), 0])
    return y + (hi[1] - lo[1]) * s

# ───────────── Vestíbulo ─────────────
def plinth_text(x, z, ry, cell, u, y, w, h, v=.0):
    with I.at(x, 0, z, ry=ry): I.box(u, y, v + .015, w + .05, h + .05, .03, 'dwood', bevel=.006); pic(I, cell, u, y, w, h, v + .032)
L_, B_, R_x = -HX_, HALL[2], HX_
plinth_text(L_, 0, pi / 2, 'espera', 2.45, F + 3.12, 1.5, .28); plinth_text(R_x, 0, -pi / 2, 'cantina', -4.1, F + 3.3, 1.3, .47); plinth_text(0, HALL[3], pi, 'andenes', 0, F + 4.0, 2.2, .415, .07); plinth_text(0, HALL[2], 0, 'salida', 0, F + 4.1, 1.7, .32)
def clock(K, x, y, z, ry, r=.42):
    with K.at(x, y, z, ry=ry):
        K.lathe([(r * .94, 0), (r * 1.18, 0), (r * 1.18, .05), (r * 1.08, .1), (r * .98, .1), (r * .95, .05)], 'dwood', 28, 'Z'); pic(K, 'reloj', 0, 0, r * 2, r * 2, .035); K.ring(0, 0, .055, r * .95, .012, 'brass', 'Z', 28, 5)
        dial(K, 0, 0, .05, r * .92, True)
clock(I, R_x, F + 4.75, -4.1, -pi / 2, .6); clock(I, L_, F + 4.75, -4.25, pi / 2, .6)
# mostrador de billetes
x0 = L_; xc = x0 + .48; za, zb = -7.75, -4.72; zm = (za + zb) / 2; LL2 = zb - za
I.box(xc - .12, F + .5, zm, .5, 1.0, LL2, 'dwood', bevel=.01); I.box(xc - .09, F + 1.03, zm, .66, .06, LL2 + .08, 'marble', bevel=.015); I.box(xc - .1, F + .06, zm, .52, .12, LL2 + .02, 'black', bevel=.01)
for i in range(6): z = za + (i + .5) * LL2 / 6; I.box(xc + .135, F + .52, z, .025, .66, LL2 / 6 - .12, 'mwood', bevel=.012); I.box(xc + .15, F + .52, z, .015, .5, LL2 / 6 - .26, 'dwood', bevel=.008)
for z in (za + .02, zm, zb - .02): I.box(xc + .15, F + .5, z, .05, .98, .09, 'mwood', bevel=.012)
I.tube([(xc + .26, F + .18, za + .1), (xc + .26, F + .18, zb - .1)], .018, 'brass', 8); [I.tube([(xc + .12, F + .12, z), (xc + .26, F + .18, z)], .012, 'brass', 5) for z in (za + .3, zm, zb - .3)]
with I.at(x0, 0, 0, ry=pi / 2):
    for c, w, y0, ys, r in mir(TK):
        casing(I, (c, w, y0, ys, r), .01, .13, 'mwood', sill=False); I.box(c, y0 - .02, .08, w + .3, .04, .3, 'marble', bevel=.01)
        for k in range(9): u = c - w / 2 + (k + .5) * w / 9; I.tube([(u, y0 + (.14 if 2 < k < 6 else 0), -.04), (u, ys + r * math.sqrt(max(0, 1 - ((u - c) / (w / 2)) ** 2)) - .01, -.04)], .0085, 'brass', 6, caps=False)
        I.box(c, ys - .02, -.04, w, .02, .02, 'brass', bevel=0); I.tube([(c - w * .17, y0 + .14, -.04), (c, y0 + .19, -.04), (c + w * .17, y0 + .14, -.04)], .01, 'brass', 6, smooth=3); I.box(c, y0 + .012, .16, .26, .02, .16, 'brass', bevel=.004)
    c = 6.15; I.box(c, F + 2.62, .06, 2.6, .5, .1, 'dwood', bevel=.015); pic(I, 'billetes', c, F + 2.62, 2.2, .415, .113); I.box(c, F + 2.92, .08, 2.8, .09, .2, 'mwood', bevel=.025)
    for q in (-1, 1): I.box(c + q * 1.32, F + 1.8, .05, .14, 1.5, .1, 'mwood', bevel=.015)
    I.box(c, F + 1.6, .02, .3, .5, .025, 'dwood', bevel=.006); pic(I, 'tarifas', c, F + 1.6, .32, .457, .036)
solid(xc - .1, zm, .72, LL2 + .1)
for z in (-5.05, -7.3): I.lathe([(.0, 0), (.05, 0), (.05, .02), (.012, .035), (.012, .2)], 'brass', 12, 'Y', (xc, F + 1.06, z)); globe(I, LI, xc, F + 1.33, z, .06, True, .25, 0); 
# horario, equipajes, mapa y quiosco (pared derecha)
with I.at(R_x, 0, 0, ry=-pi / 2):
    I.box(-6.5, F + 2.45, .04, 2.42, 1.5, .08, 'dwood', bevel=.012); pic(I, 'horario', -6.5, F + 2.45, 2.25, 1.372, .083); [I.box(-6.5 + s * 1.17, F + 2.45, .06, .09, 1.56, .12, 'mwood', bevel=.02) for s in (-1, 1)]; I.box(-6.5, F + 3.27, .07, 2.6, .12, .16, 'mwood', bevel=.03); I.box(-6.5, F + 1.65, .06, 2.5, .09, .12, 'mwood', bevel=.02); [I.tube([(-6.5 + s * .7, F + 3.33, .02), (-6.5 + s * .7, F + 3.5, .2), (-6.5 + s * .7, F + 3.42, .36)], .012, 'brass', 6, smooth=2) for s in (-1, 1)]; [I.lathe([(.03, .06), (.1, -.02)], 'green', 12, 'Y', (-6.5 + s * .7, F + 3.36, .38)) for s in (-1, 1)]
    framed(I, 'mapa', -1.85, F + 2.45, 1.2, 1.0, .0, 'mwood', .07)
def baggage(x, z, ry):
    cart(I, x, F, z, ry)
baggage(R_x - .73, -6.75, pi / 2 + .06); solid(R_x - .73, -6.75, 1.65, .75, pi / 2 + .06)
x, z = R_x - .35, -1.85; I.box(x, F + .42, z, .56, .84, 1.7, 'red', bevel=.015); I.box(x - .02, F + .86, z, .68, .05, 1.8, 'dwood', bevel=.012); solid(x, z, .66, 1.75)
with I.at(x - .285, 0, z, ry=-pi / 2): pic(I, 'prensa', 0, F + .45, 1.45, .274, .003); [I.box(q * .82, F + .42, .005, .05, .78, .02, 'gold', bevel=0) for q in (-1, 1)]
for i in range(4):
    for j in range(2):
        with I.at(x - .17 + j * .3, F + .885, z - .62 + i * .41, ry=-pi / 2 + R(-.08, .08)): n = random.randint(1, 5); I.box(0, n * .006, 0, .26, n * .012, .35, 'cwood', bevel=0); 
        with I.at(x - .17 + j * .3, F + .887 + n * .012, z - .62 + i * .41, ry=-pi / 2 + R(-.06, .06), rx=-pi / 2): pic(I, 'periodico' if (i + j) % 3 else ('cartel_mar', 'cartel_sierra', 'cartel_galicia')[i % 3], 0, 0, .25, .34)
for y in (F + 1.3, F + 1.62): pass
# diván circular con palmera
x, z = 0, -4.25; I.lathe([(0, 0), (.95, 0), (.95, .06), (.9, .08), (.9, .3), (0, .3)], 'dwood', 36, 'Y', (x, F, z)); I.lathe([(.4, .3), (.96, .3), (1.0, .35), (.99, .42), (.92, .46), (.45, .47)], 'leather', 40, 'Y', (x, F, z), crease=60); I.lathe([(.56, .44), (.5, .9), (.46, .98), (.38, 1.0), (.36, .95)], 'leather', 36, 'Y', (x, F, z), crease=60); I.lathe([(.36, .4), (.36, 1.02), (.33, 1.03), (.3, .98), (0, .98)], 'mwood', 24, 'Y', (x, F, z))
for r, y in ((.99, .39), (.535, .62), (.5, .8)):
    for k in range(24 if r > .9 else 14): a = 2 * pi * k / (24 if r > .9 else 14); I.ball(x + r * math.cos(a), F + y, z + r * math.sin(a), .013, 'brass', 6, 3)
for k in range(16): a = 2 * pi * k / 16; I.box(x + .72 * math.cos(a), F + .468, z + .72 * math.sin(a), .46, .006, .008, 'dwood', rot=(0, -a, 0), bevel=0)
round_(x, z, 1.0)
def palm(K, x, y, z, s=1.0, n=13):
    K.tube([(x, y, z), (x + .02, y + .3 * s, z), (x - .01, y + .55 * s, z + .01)], [.05 * s, .042 * s, .05 * s], 'beam', 8, smooth=2)
    for i in range(n):
        a = 2.4 * i + R(-.2, .2); L = R(.75, 1.1) * s; up = R(.45, 1.1); c, q = math.cos(a), math.sin(a); P = [V((x + c * L * t, y + .55 * s + L * (up * t - 1.05 * t * t), z + q * L * t)) for t in (k / 7 for k in range(8))]; K.tube(P, [.01 * s * (1 - k / 9) for k in range(8)], 'leaf', 4)
        for k in range(1, 8):
            for sd in (-1, 1):
                for h in (0, .5):
                    p = P[k - 1].lerp(P[k], h); d = (P[k] - P[k - 1]).normalized(); sdv = V((-q, 0, c)) * sd; l = .36 * s * math.sin(pi * min(1, (k + h) / 8.6)) + .05; e = p + (sdv * .8 + d * .55 + V((0, -.32, 0))) * l; t = d * .02 * s; nn = V((0, .9, 0)) + sdv * .3; nn.normalize(); f = [0, 1, 2]
                    if ((p + t) - (p - t)).cross(e - (p - t)).y < 0: f = f[::-1]
                    K.emit([p - t, p + t, e], [f], [[(0, 0), (.1, 0), (.1, .1)]], [[nn] * 3], 'leaf' if i % 3 else 'leaf2'); K.emit([p - t, p + t, e], [f[::-1]], [[(0, 0), (.1, 0), (.1, .1)]], [[nn] * 3], 'leaf')
I.cyl(x, F + .99, z, .3, .03, 'soil', 'Y', 16); palm(I, x, F + .98, z, 1.25, 15)
# araña de latón
LI.M = I.M; x, z, y = 0, -4.25, F + 4.55; I.tube([(x, HC - .05, z), (x, y + .5, z)], .012, 'brass', 6); I.lathe([(0, 0), (.05, .03), (.09, .1), (.05, .18), (.03, .3), (.07, .38), (.03, .46), (.02, .55)], 'brass', 16, 'Y', (x, y, z)); I.lathe([(.09, -.12), (.05, -.06), (0, -.05)][::-1], 'gold', 14, 'Y', (x, HC, z)); I.ring(x, y + .1, z, .52, .012, 'brass', 'Y', 32, 5)
for k in range(8):
    a = 2 * pi * k / 8 + .2; c, q = math.cos(a), math.sin(a); I.tube([(x + c * .07, y + .12, z + q * .07), (x + c * .3, y - .04, z + q * .3), (x + c * .56, y + .06, z + q * .56), (x + c * .62, y + .2, z + q * .62)], .011, 'brass', 6, smooth=3); I.lathe([(.02, .18), (.05, .2), (.055, .23)], 'brass', 10, 'Y', (x + c * .62, y, z + q * .62)); LI.ball(x + c * .62, y + .3, z + q * .62, .075, 'glow', 12, 7)
lamp(x, y + .3, z, 13, True, .5); [I.tube([(x + .52 * math.cos(a), y + .1, z + .52 * math.sin(a)), (x + .02 * math.cos(a), y + .5, z + .02 * math.sin(a))], .004, 'brass', 4) for a in (pi / 2 * k for k in range(4))]
# apliques, carteles, radiadores, plantas
def sconce(x, y, z, ry, w=1.0):
    with I.at(x, y, z, ry=ry): I.lathe([(0, .025), (.05, .02), (.06, 0)][::-1], 'brass', 12, 'Z'); I.tube([(0, 0, .02), (0, -.06, .1), (0, -.02, .19), (0, .04, .2)], .009, 'brass', 6, smooth=2); I.lathe([(.02, .04), (.045, .06), (.045, .07)], 'brass', 10, 'Y', (0, 0, .2)); LI.M = I.M; LI.lathe([(.04, .06), (.075, .12), (.08, .18), (.06, .22)], 'glow', 12, 'Y', (0, 0, .2), crease=70); p = I.M @ V((0, .13, .2)); lamp(p.x - OX, p.y, p.z, w, True, .07)
for z in (-1.25, -3.75): sconce(L_, F + 2.3, z, pi / 2)
for z in (-2.95 + .12, -5.2): sconce(R_x, F + 2.3 + (.55 if z > -3 else 0), z, -pi / 2)
for q in (-1, 1): sconce(q * 1.52, F + 2.35, HALL[2], 0); sconce(q * 1.52, F + 2.35, HALL[3], pi); sconce(q * 3.27, F + 2.35, HALL[2], 0); sconce(q * 3.27, F + 2.35, HALL[3], pi)
with I.at(L_, 0, 0, ry=pi / 2): framed(I, 'cartel_bosque', 4.15, F + 2.05, .52, .76, 0, 'mwood')
def radiator(x, z, ry, w=.9):
    with I.at(x, F, z, ry=ry): n = round(w / .075); [I.box(-w / 2 + (i + .5) * w / n, .38, .1, .05, .58, .13, 'cwood', bevel=.02) for i in range(n)]; [I.tube([(-w / 2 - .03, y, .1), (w / 2 + .03, y, .1)], .02, 'cwood', 6) for y in (.14, .6)]; I.handwheel(w / 2 + .06, .14, .1, .03, 'black', 'X', 4); [I.box(s * w * .4, .05, .1, .04, .1, .1, 'cwood', bevel=0) for s in (-1, 1)]
for q in (-1, 1): radiator(q * 2.4, HALL[2], 0); solid(q * 2.4, HALL[2] + .1, .95, .2); radiator(q * 4.15, HALL[3], pi); solid(q * 4.15, HALL[3] - .1, .95, .2)
planter(I, L_ + .45, -1.0, F, .24, .4, 'clay', n=1, s=.1); palm(I, L_ + .45, F + .36, -1.0, .85, 11); planter(I, R_x - .4, -5.35, F, .2, .34, 'clay', n=1, s=.1); palm(I, R_x - .4, F + .3, -5.35, .62, 9)
# báscula de equipajes
x, z = 2.95, -.98 - 2.3; 
for u in (-.95, .95): I.lathe([(.14, 0), (.14, .02), (.03, .05), (.022, .9), (.045, .93), (.03, .97), (0, .99)], 'brass', 14, 'Y', (L_ + 1.45, F, zm + u)); round_(L_ + 1.45, zm + u, .1)
I.tube([(L_ + 1.45, F + .88, zm - .95), (L_ + 1.45, F + .7, zm - .45), (L_ + 1.45, F + .66, zm), (L_ + 1.45, F + .7, zm + .45), (L_ + 1.45, F + .88, zm + .95)], .017, 'redc', 8, smooth=3)
I.box(0, F + .008, HALL[2] + .7, 2.0, .016, .9, 'beam', bevel=0); I.box(0, F + .008, HALL[3] - .65, 1.5, .016, .8, 'beam', bevel=0)
prop('vintage_suitcase', 2.6, -.95, pi, s=.75)
for x in (-2.75, 2.75):       # columnas de fundición del vestíbulo, con sus vigas, y bancos dobles entre ellas
    for z in (-2.2, -6.3): I.box(x, F + .06, z, .46, .12, .46, 'marble', bevel=.02); I.lathe([(.19, .12), (.2, .18), (.14, .26), (.13, 1.1), (.16, 1.14), (.16, 1.2), (.12, 1.26), (.1, 5.9), (.13, 5.95), (.13, 6.02), (.11, 6.08), (.2, 6.32), (.24, 6.36), (.24, 6.42)], 'ig', 18, 'Y', (x, F, z), crease=35); [I.ring(x, F + y, z, r, .014, 'gold', 'Y', 18, 5) for y, r in ((1.17, .17), (5.98, .14), (6.39, .25))]; round_(x, z, .22); [I.tube([(x + dx * .1, F + 5.6, z + dz * .1), (x + dx * .3, F + 6.1, z + dz * .3), (x + dx * .75, F + 6.42, z + dz * .75)], .022, 'ig', 6, smooth=3) for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1))]
for s_ in (-1, 1): LI.M = I.M; [globe(I, LI, s_ * 2.75, F + 3.5, z, .15, True, 3.2, HC - F - 3.72) for z in (-4.25,)]

with shift(-D_):
    # ───────────── Sala de espera ─────────────
    x0, x1, z0, z1 = loc(WAIT)
    def settle(x, z, ry, w=2.0):
        """Banco de respaldo alto, de listones barnizados."""
        with I.at(x, F, z, ry=ry):
            for i in range(6): I.box(0, .43 - (.012 * i if i < 3 else .02), .52 - i * .082, w, .024, .07, 'mwood', bevel=.007)
            for i in range(8): I.box(0, .52 + i * .09, .075 - i * .008, w, .075, .02, 'mwood', bevel=.007)
            for s in (-1, 0, 1) if w > 2.1 else (-1, 1): u = s * (w / 2 - .03); I.box(u, .62, .05, .06, 1.24, .07, 'dwood', bevel=.012); I.box(u, .21, .5, .06, .42, .06, 'dwood', bevel=.012); I.box(u, .4, .28, .05, .05, .46, 'dwood', bevel=0); I.box(u, .66, .27, .06, .04, .5, 'dwood', bevel=.012); I.box(u, .54, .5, .05, .24, .05, 'dwood', bevel=.01)
            I.box(0, 1.27, .03, w + .1, .06, .12, 'dwood', bevel=.02)
        solid(x + math.sin(ry) * .28, z + math.cos(ry) * .28, w + .05, .56, ry)
    settle(-6.55, z0 + .02, 0, 2.1); settle(-8.85, z0 + .02, 0, 1.8); settle(x0 + .02, -1.45 - .1, pi / 2, 1.2)
    with I.at(0, 0, z0): framed(I, 'cartel_galicia', -7.7, F + 2.05, .6, .88, 0, 'mwood'); framed(I, 'cuadro0', -6.45, F + 2.2, .95, .65, 0, 'gold', .08); framed(I, 'cartel_sierra', -9.0, F + 2.05, .6, .88, 0, 'mwood'); I.box(-6.45, F + 1.75, .012, .3, .05, .02, 'brass', bevel=0)
    with I.at(x1, 0, 0, ry=-pi / 2): framed(I, 'cuadro1', -1.25, F + 2.05, .55, .38, 0, 'gold', .06)
    def stovepipe(x, z, y0, y1, r=.065): I.lathe([(r, y0), (r, y1)], 'black', 12, 'Y', (x, 0, z)); [I.ring(x, y, z, r + .004, .009, 'iron', 'Y', 12, 4) for y in (y0 + .4, y0 + 1.1, y0 + 1.8)]; I.lathe([(.16, 0), (.14, -.02), (r, -.03)][::-1], 'black', 14, 'Y', (x, y1, z)); I.handwheel(x + r + .03, y0 + .7, z, .03, 'brass', 'X', 3)
    sx, sz = -9.55, -3.55
    if 1:       # estufa de hierro fundido
        I.box(sx, F + .012, sz, .95, .024, .95, 'zinc', bevel=.004); [I.box(sx + a * .17, F + .08, sz + b * .17, .05, .16, .05, 'black', bevel=.008) for a in (-1, 1) for b in (-1, 1)]; I.lathe([(0, .14), (.24, .14), (.27, .18), (.27, .24), (.22, .28), (.25, .5), (.25, .72), (.2, .92), (.24, .96), (.24, 1.0), (.14, 1.06), (.08, 1.1), (.08, 1.16)], 'black', 22, 'Y', (sx, F, sz)); I.ring(sx, F + .24, sz, .275, .012, 'brass', 'Y', 22, 5); I.ring(sx, F + .97, sz, .245, .011, 'brass', 'Y', 22, 5)
        with I.at(sx, F, sz, ry=.7): I.box(0, .5, .25, .24, .26, .03, 'black', bevel=.02); LI.M = I.M; [LI.box(-.07 + i * .035, .5, .268, .018, .15, .004, 'glow', bevel=0) for i in range(5)]; I.tube([(.1, .56, .27), (.1, .5, .3), (.1, .44, .27)], .008, 'brass', 5); p = I.M @ V((0, .5, .36)); lamp(p.x - OX, p.y, p.z, .9, True, .08, (1, .42, .14))
        stovepipe(sx, sz, F + 1.12, WC); round_(sx, sz, .36); solid(sx, sz, .95, .95) if 0 else None
        I.lathe([(0, 0), (.13, 0), (.17, .3), (.18, .3), (.15, .02)], 'black', 14, 'Y', (sx + .55, F, sz - .42)); [I.ball(sx + .55 + R(-.09, .09), F + R(.2, .3), sz - .42 + R(-.09, .09), R(.03, .05), 'black', 5, 3) for _ in range(16)]
    prop('ArmChair_01', -8.35, -1.55, -2.0 + pi / 2 + .3); prop('ArmChair_01', -8.0, -2.9 + .02, 0, s=.0001) if 0 else None
    prop('small_wooden_table_01', -8.75, -2.45 + .15, .1, s=.7) ; prop('tea_set_01', -8.75, -2.3, .4, y=F + .372, s=.5)
    prop('vintage_grandfather_clock_01', x1 - .28, -3.95, -pi / 2); prop('potted_plant_02', -4.25, -1.18, 0, s=.95); 
    prop('book_encyclopedia_set_01', -5.1 - .9, WF - T - .09 - .02, pi, y=F + .86, s=.55, block=False)
    I.lathe([(.26, 0), (.26, .03), (.05, .07), (.03, .3), (.025, 1.6), (.04, 1.63), (.02, 1.75), (0, 1.8)], 'dwood', 14, 'Y', (-9.95, F, -1.08 + .0)); round_(-9.95, -1.08, .2)      # perchero
    for k in range(6): a = pi * k / 3; I.tube([(-9.95, F + 1.55, -1.08), (-9.95 + .16 * math.cos(a), F + 1.6, -1.08 + .16 * math.sin(a)), (-9.95 + .22 * math.cos(a), F + 1.74, -1.08 + .22 * math.sin(a))], .012, 'dwood', 6, smooth=2)
    I.lathe([(0, .13), (.07, .12), (.1, .07), (.1, .02), (.17, .0), (.17, -.012), (0, -.01)][::-1], 'beam', 16, 'Y', (-9.75, F + 1.72, -1.08)); I.loft([[(-9.95 + dx, y, -1.28 - .03 * math.cos(q * 3) + dz) for q, dx, dz in ((0, -.15, 0), (1, -.08, -.05), (2, 0, .02), (3, .08, -.05), (4, .15, 0))] for y in (F + 1.62, F + 1.2, F + .72)], 'bluec', center=lambda i: (-9.95, F + 1.2, -1.0))
    I.box(-7.1, F + .008, -2.35, 2.3, .012, 1.5, 'redc', bevel=0); I.box(-7.1, F + .0135, -2.35, 2.05, .006, 1.25, 'cloth', bevel=0); I.box(-7.1, F + .0165, -2.35, 1.9, .005, 1.1, 'redc', bevel=0)
    def pendant(x, z, y, w=3.5, mat='green', top=WC, r=.22):
        LI.M = I.M
        I.tube([(x, top, z), (x, y + .2, z)], .007, 'black', 5, caps=False); I.lathe([(.05, .0), (.03, -.04), (0, -.04)][::-1], 'brass', 12, 'Y', (x, top, z)); I.lathe([(.035, .2), (.045, .13), (r * .6, .1), (r, 0), (r * 1.02, -.012)][::-1], mat, 20, 'Y', (x, y, z), crease=50); I.lathe([(.03, .19), (.04, .12), (r * .58, .09), (r * .98, -.005)], 'white', 20, 'Y', (x, y, z), crease=50); LI.ball(x, y + .035, z, .055, 'glow', 10, 6); lamp(x, y - .04, z, w, True, .07)
    pendant(-5.5, -2.5, F + 2.45); pendant(-8.6, -2.5, F + 2.45)
    sconce(-5.45, F + 1.95, z0, 0, .8)

with shift(D_):
    # ───────────── Cantina ─────────────
    x0, x1, z0, z1 = loc(CAN); bx, ba, bb = 8.85, -6.9, -2.1; bm, bl = (ba + bb) / 2, bb - ba
    I.box(bx, F + .52, bm, .46, 1.04, bl, 'dwood', bevel=.01); I.box(bx - .06, F + 1.07, bm, .7, .06, bl + .1, 'marble', bevel=.02); I.box(bx, F + .06, bm, .5, .12, bl + .02, 'black', bevel=.01); I.box(bx - .02, F + 1.0, bm, .56, .07, bl + .04, 'mwood', bevel=.02)
    for i in range(8): z = ba + (i + .5) * bl / 8; I.box(bx - .24, F + .54, z, .025, .7, bl / 8 - .12, 'mwood', bevel=.012); I.box(bx - .255, F + .54, z, .014, .54, bl / 8 - .26, 'dwood', bevel=.008)
    for i in range(9): I.box(bx - .25, F + .53, ba + i * bl / 8, .05, .88, .075, 'mwood', bevel=.012)
    I.tube([(bx - .42, F + .2, ba + .05), (bx - .42, F + .2, bb - .05)], .021, 'brass', 8); [I.tube([(bx - .24, F + .13, ba + .3 + i * 1.05), (bx - .42, F + .2, ba + .3 + i * 1.05)], .012, 'brass', 5) for i in range(5)]
    I.box((bx + x1) / 2 + .1, F + 1.03, ba + .0 - .02, x1 - bx - .2, .05, .5, 'marble', bevel=.012) if 0 else None
    solid(bx - .03, bm, .62, bl + .06); solid((bx + x1) / 2, ba - .1, x1 - bx, .3); I.box((bx + x1) / 2, F + .5, ba - .06, x1 - bx, 1.0, .06, 'dwood', bevel=.01); solid((bx + x1) / 2, bb, x1 - bx, .16); I.box((bx + x1) / 2 + .1, F + .5, bb + .0, x1 - bx - .3, .95, .05, 'dwood', bevel=.01)
    # botellería con espejo
    sx = x1 - .17; I.box(sx, F + .46, bm, .36, .92, 4.5, 'dwood', bevel=.01); I.box(sx - .02, F + .94, bm, .42, .05, 4.6, 'marble', bevel=.012); [I.box(sx - .185, F + .46, bm - 2.25 + (i + .5) * .5, .02, .74, .43, 'mwood', bevel=.012) for i in range(9)]; [I.ball(sx - .205, F + .5, bm - 2.25 + (i + .5) * .5 + .16, .014, 'brass', 6, 4) for i in range(9)]
    I.box(x1 - .03, F + 1.85, bm, .06, 1.75, 4.4, 'dwood', bevel=0); I.box(x1 - .055, F + 1.78, bm, .03, 1.3, 1.35, 'mirror', bevel=0); [I.box(x1 - .06, F + 1.78 + q * .67, bm, .05, .05, 1.4, 'gold', bevel=0) for q in (-1, 1)]; [I.box(x1 - .15, F + 1.85, bm + q, .28, 1.75, .06, 'mwood', bevel=.012) for q in (-2.2, -.74, .74, 2.2)]; I.box(x1 - .17, F + 2.78, bm, .36, .14, 4.7, 'mwood', bevel=.035); I.box(x1 - .15, F + 2.67, bm, .3, .06, 4.5, 'dwood', bevel=.012)
    def bottle(K, x, y, z, s=1.0, mat='bg', lab=None):
        K.lathe([(0, 0), (.036, 0), (.037, .17), (.03, .2), (.013, .235), (.012, .29), (.015, .292), (.015, .305), (0, .306)] if s > .5 else [(0, 0)], mat, 8, 'Y', (x, y, z)); K.cyl(x, y + .298, z, .0125, .02, random.choice(('red', 'gold', 'black', 'dwood')), 'Y', 6)
        if lab is not None:
            with K.at(x - .0375, y + .1, z, ry=-pi / 2): pic(K, f'etiqueta{lab}', 0, 0, .062, .075, .001)
    for sh in (F + 1.32, F + 1.74, F + 2.16):
        for q in (-1, 1):
            I.box(x1 - .14, sh, bm + q * 1.47, .24, .025, 1.42, 'mwood', bevel=.005); k = 0
            for i in range(12):
                if R(0, 1) < .9: bottle(I, x1 - .15 + R(-.02, .02), sh + .013, bm + q * 1.47 - .62 + i * .113, 1, random.choice(('bg', 'bg', 'ba', 'ba', 'bw', 'br')), random.randrange(6) if i % 2 == 0 or R(0, 1) < .5 else None)
    def glasscup(x, y, z): I.lathe([(0, .004), (.026, .004), (.033, .1), (.031, .1), (.024, .01)], 'bw', 7, 'Y', (x, y, z))
    for i in range(12): glasscup(sx - .1 + (i % 2) * .1, F + .965, bm + 1.15 + (i // 2) * .09)
    # cafetera de columna
    cx, cz, cy = bx + .08, -5.95, F + 1.1; I.box(cx, cy + .06, cz, .42, .12, .62, 'black', bevel=.02); I.lathe([(.17, .12), (.19, .15), (.19, .2), (.16, .23), (.16, .66), (.19, .69), (.19, .74), (.15, .8), (.08, .88), (.03, .92), (.03, .95), (0, .96)], 'copper', 24, 'Y', (cx, cy, cz)); [I.ring(cx, cy + y, cz, .165, .012, 'brass', 'Y', 24, 5) for y in (.3, .6)]; I.ball(cx, cy + 1.0, cz, .035, 'gold', 8, 5); I.prism([(-.13, .0), (-.02, .03), (0, .1), (.02, .03), (.13, 0), (.1, .1), (.03, .13), (0, .17), (-.03, .13), (-.1, .1)], .015, 'gold', z0=-.007) if 0 else None
    for q in (-.13, .13): I.cyl(cx - .19, cy + .4, cz + q, .035, .06, 'brass', 'Y', 10); I.tube([(cx - .15, cy + .42, cz + q), (cx - .19, cy + .42, cz + q)], .02, 'brass', 6); I.tube([(cx - .19, cy + .36, cz + q), (cx - .33, cy + .345, cz + q)], .012, 'dwood', 6); I.tube([(cx - .19, cy + .43, cz + q), (cx - .22, cy + .6, cz + q)], .009, 'brass', 5); I.ball(cx - .22, cy + .61, cz + q, .018, 'black', 6, 4)
    I.lathe([(0, 0), (.045, 0), (.045, .02), (0, .02)], 'white', 14, 'X', (cx - .165, cy + .5, cz)); I.tube([(cx, cy + .3, cz + .16), (cx, cy + .3, cz + .24), (cx - .06, cy + .14, cz + .26)], .009, 'brass', 5)
    for i in range(8): I.lathe([(0, 0), (.055, .006), (.058, .012), (0, .01)], 'white', 10, 'Y', (bx - .05 + (i % 2) * .13, F + 1.1, -5.45 + (i // 2) * .13)); I.lathe([(.018, .012), (.034, .055), (.03, .055), (.014, .016)], 'white', 9, 'Y', (bx - .05 + (i % 2) * .13, F + 1.1, -5.45 + (i // 2) * .13))
    prop('CashRegister_01', sx - .02, -3.6, -pi / 2, y=F + .965, s=.6); [bottle(I, bx + .1 + (i % 2) * .05, F + 1.1, -3.35 + i * .11, 1, ('bg', 'ba', 'bw', 'br')[i], i) for i in range(4)]; prop('croissant', bx - .08, -4.42, .4, y=F + 1.15, s=1.2); prop('croissant', bx + .04, -4.33, 2, y=F + 1.15, s=1.2); prop('croissant', bx - .05, -4.25, 4, y=F + 1.15, s=1.2); prop('carrot_cake', bx - .02, -4.85, .4, y=F + 1.15, s=1.1); prop('jug_01', bx + .1, -3.95, -1, y=F + 1.1, s=.8); prop('wine_barrel_01', x1 - .42, -1.35, 0, s=.95); prop('wooden_crate_02', x0 + .4, -7.0, 0, s=.8)
    for z in (-4.33, -4.85): I.lathe([(0, 0), (.09, 0), (.03, .02), (.03, .035), (.17, .045), (.17, .052), (0, .05)], 'white', 18, 'Y', (bx - .02, F + 1.1, z))
    GL_ = kit('x'); 
    def ham(x, y, z, a): 
        with I.at(x, y, z, ry=a): I.lathe([(0, -.62), (.06, -.6), (.105, -.5), (.12, -.38), (.1, -.25), (.055, -.12), (.03, -.04), (.028, .02), (.035, .06), (0, .07)], 'ham', 12, 'Y', (0, 0, 0), crease=70); I.tube([(0, .05, 0), (0, .24, 0)], .004, 'cloth', 4); I.box(.03, -.08, 0, .05, .08, .004, 'cwood', bevel=0)
    I.tube([(bx + .1, WC - .42, ba + .2), (bx + .1, WC - .42, bb - .1)], .014, 'black', 6); [I.tube([(bx + .1, WC - .42, z), (bx + .1, WC, z)], .008, 'black', 5) for z in (ba + .4, bm, bb - .3)]; [ham(bx + .1, WC - .66, ba + .75 + i * .42, R(0, 6)) for i in range(5)]
    [I.tube([(bx + .1 + .0, WC - .42 - .25 * math.sin(pi * t), bb - 1.6 + t * .5) for t in (k / 6 for k in range(7))], .018, 'ham', 7) for _ in (0,)]
    for i in range(5):       # ristra de chorizos
        for k in range(3): I.ball(bx + .1, WC - .5 - k * .085, bb - .95 + i * .07, .024, 'red' if (i + k) % 2 else 'ham', 7, 5, sy=1.7)
    def table(x, z, r=.36, items=True):
        I.lathe([(0, .7), (r, .7), (r + .012, .712), (r + .012, .728), (r, .74), (0, .74)], 'marble', 26, 'Y', (x, F, z)); I.ring(x, F + .705, z, r - .01, .012, 'brass', 'Y', 26, 5); I.lathe([(.05, .02), (.06, .1), (.03, .2), (.028, .55), (.05, .62), (.12, .69), (0, .7)], 'black', 12, 'Y', (x, F, z)); round_(x, z, r - .04)
        for k in range(3): a = 2 * pi * k / 3 + .4; c, q = math.cos(a), math.sin(a); I.tube([(x + c * .03, F + .2, z + q * .03), (x + c * .16, F + .14, z + q * .16), (x + c * .27, F + .02, z + q * .27)], .016, 'black', 6, smooth=2)
    def chair(x, z, a):
        """Silla de madera curvada, tipo Viena."""
        with I.at(x, F, z, ry=a):
            I.lathe([(0, .44), (.19, .44), (.205, .455), (.2, .475), (0, .47)], 'mwood', 20, 'Y'); I.ring(0, .26, 0, .165, .009, 'dwood', 'Y', 16, 5)
            for sx_, sz_ in ((-1, 1), (1, 1)): I.tube([(sx_ * .14, .44, sz_ * .14), (sx_ * .19, 0, sz_ * .19)], [.016, .011], 'dwood', 7)
            I.tube([(-.2, 0, -.22), (-.165, .44, -.15), (-.175, .72, -.2), (-.12, .88, -.24), (0, .92, -.25), (.12, .88, -.24), (.175, .72, -.2), (.165, .44, -.15), (.2, 0, -.22)], .0145, 'dwood', 7, smooth=2); I.tube([(-.1, .47, -.16), (-.1, .7, -.205), (0, .82, -.23), (.1, .7, -.205), (.1, .47, -.16)], .01, 'dwood', 6, smooth=3)
        round_(x, z, .17) if 0 else None
    for x, z, t0 in ((5.0, -6.2, .3), (6.75, -6.75, 1.2), (5.05, -1.85, .8), (7.75 - .6, -3.0, 2.0) if 0 else (6.4, -4.95 + .0, 2.2)):
        table(x, z); [chair(x + .58 * math.sin(t0 + k * 2 * pi / 3), z + .58 * math.cos(t0 + k * 2 * pi / 3), t0 + k * 2 * pi / 3 + pi + R(-.25, .25)) for k in range(3 if z < -2.5 and x != 6.4 else 2)]
        I.lathe([(0, .74), (.045, .746), (.048, .752), (0, .75)], 'white', 10, 'Y', (x + .14, F, z + .08)); I.lathe([(.016, .75), (.03, .79), (.027, .79), (.012, .755)], 'white', 9, 'Y', (x + .14, F, z + .08)); bottle(I, x - .12, F + .74, z - .05, 1, 'bg', 0); glasscup(x - .02, F + .74, z + .15)
    with I.at(4.95 + .1, F + .745, -1.98, ry=.5, rx=-pi / 2): pic(I, 'periodico', 0, 0, .22, .3)
    for z in (-5.9, -4.9, -3.9, -2.9): prop('bar_chair_round_01', bx - .72, z, R(0, 3), s=.98, block=False); round_(bx - .72, z, .17)
    with I.at(0, 0, z0): framed(I, 'pizarra', 4.35 - .05, F + 1.95, .62, .886, 0, 'mwood') if 0 else None
    with I.at(x0, 0, 0, ry=pi / 2): framed(I, 'pizarra', 6.55, F + 2.05, .7, 1.0, 0, 'mwood', .06); framed(I, 'cartel_mar', 1.75, F + 2.15, .62, .9, 0, 'mwood'); framed(I, 'cuadro2', 2.62, F + 2.2, .5, .345, 0, 'gold', .05); framed(I, 'cartel_galicia', 5.6, F + 2.15, .62, .9, 0, 'mwood')
    for z in (-6.0, -4.5, -3.0): pendant(bx - .25, z, F + 2.2, 1.7, 'red')
    pendant(5.4, -5.9, F + 2.35, 2.2, 'red'); pendant(5.4, -2.3, F + 2.35, 2.2, 'red')
    fx, fz = 6.6, -4.1; I.tube([(fx, WC, fz), (fx, WC - .5, fz)], .018, 'brass', 6); I.lathe([(0, -.1), (.08, -.08), (.11, 0), (.08, .06), (.03, .1)], 'brass', 16, 'Y', (fx, WC - .52, fz))
    FANK = kit('fan_blades'); FANK.M = I.M; FANO = (fx + OX, WC - .52, fz); [FANK.box(fx + .5 * math.cos(a), WC - .52, fz + .5 * math.sin(a), .8, .014, .16, 'mwood', rot=(.2, -a, 0), bevel=0) for a in (pi / 2 * k for k in range(4))]; [FANK.box(fx + .14 * math.cos(a), WC - .515, fz + .14 * math.sin(a), .16, .012, .05, 'brass', rot=(0, -a, 0), bevel=0) for a in (pi / 2 * k for k in range(4))]

with shift(-D_):
    # ───────────── Despacho del jefe de estación ─────────────
    x0, x1, z0, z1 = loc(OFF); zm = -6.15
    I.box(x1 - .3, F + 1.0, zm, .56, .05, 2.9, 'mwood', bevel=.012); I.box(x1 - .28, F + .5, zm, .5, .96, 2.8, 'dwood', bevel=.01); solid(x1 - .28, zm, .56, 2.9)
    for i in range(6): I.box(x1 - .54, F + .82, zm - 1.4 + (i + .5) * 2.8 / 6, .02, .22, .4, 'mwood', bevel=.012); I.ball(x1 - .56, F + .82, zm - 1.4 + (i + .5) * 2.8 / 6, .016, 'brass', 6, 4)
    with I.at(x1, 0, 0, ry=-pi / 2): I.box(zm, F + 2.32 - .0, .12, .0001, .0001, .0001, 'dwood', bevel=0) if 0 else None; I.box(zm, F + 1.52, .1, .34, .78, .2, 'dwood', bevel=.008); pic(I, 'billetero', zm, F + 1.52, .3, .72, .202); I.box(zm, F + 2.45, .1, 1.5, .62, .2, 'dwood', bevel=.01); pic(I, 'billetero', zm - .36, F + 2.45, .7, .55, .202); pic(I, 'billetero', zm + .36, F + 2.45, .7, .55, .202)
    I.lathe([(0, 0), (.09, 0), (.09, .03), (.03, .05), (.03, .15), (0, .15)], 'black', 12, 'Y', (x1 - .32, F + 1.025, -5.15)); I.box(x1 - .32, F + 1.2, -5.15, .07, .1, .14, 'black', bevel=.012); I.tube([(x1 - .32, F + 1.24, -5.15), (x1 - .45, F + 1.32, -5.15)], .01, 'brass', 6)       # fechador
    prop('wooden_stool_01', x1 - .85, -5.95, .3, s=1.1); prop('wooden_stool_01', x1 - .85, -7.0, 1.3, s=1.1)
    # mesa con telégrafo
    tx, tz = -7.15, z0 + .5; I.box(tx, F + .75, tz, 1.75, .05, .82, 'mwood', bevel=.012); I.box(tx, F + .752, tz + .02, 1.5, .052, .6, 'green', bevel=0); [I.box(tx + s * .62, F + .38, tz, .42, .7, .74, 'dwood', bevel=.012) for s in (-1, 1)]; [I.box(tx + s * .62, F + .16 + i * .22, tz + .375, .36, .19, .02, 'mwood', bevel=.01) for s in (-1, 1) for i in range(3)]; [I.ball(tx + s * .62, F + .16 + i * .22, tz + .395, .014, 'brass', 6, 4) for s in (-1, 1) for i in range(3)]; solid(tx, tz, 1.75, .82)
    y = F + .778; bx_ = tx - .35; I.box(bx_, y + .035, tz - .05, .46, .07, .24, 'dwood', bevel=.01); I.box(bx_ - .02, y + .13, tz - .06, .16, .12, .12, 'brass', bevel=.008); [I.cyl(bx_ + .13, y + .12, tz - .06 + q, .025, .09, 'copper', 'Y', 10) for q in (-.035, .035)]; I.lathe([(.012, -.012), (.1, -.012), (.1, .012), (.012, .012)], 'cwood', 18, 'X', (bx_ - .17, y + .2, tz - .06)); I.box(bx_ - .17, y + .13, tz - .06, .012, .14, .02, 'brass', bevel=0); I.box(bx_ + .03, y + .1, tz + .085, .012, .001, .5, 'cwood', bevel=0); I.box(bx_ + .3, y + .015, tz + .06, .1, .03, .18, 'dwood', bevel=.006); I.tube([(bx_ + .3, y + .045, tz - .01), (bx_ + .3, y + .05, tz + .13)], .008, 'brass', 6); I.cyl(bx_ + .3, y + .06, tz + .13, .02, .015, 'black', 'Y', 10); I.tube([(bx_ + .0, y + .19, tz - .06), (bx_ + .2, y + .05, tz - .2), (bx_ + .3, y + .03, tz - .03)], .004, 'black', 4, smooth=2)
    for (dx, dz, a, c) in ((.2, .1, .2, 'papel'), (.24, .08, -.1, 'papel'), (.52, -.12, .4, 'periodico')):
        with I.at(tx + dx, y + .003 + dx * .004, tz + dz, ry=a, rx=-pi / 2): pic(I, c, 0, 0, .22, .3)
    I.lathe([(0, 0), (.035, 0), (.035, .03), (.015, .045), (.012, .05)], 'blue', 10, 'Y', (tx + .42, y, tz - .22)); I.tube([(tx + .42, y + .04, tz - .22), (tx + .47, y + .2, tz - .26)], .003, 'white', 4)
    I.lathe([(0, 0), (.08, 0), (.08, .015), (.012, .03), (.012, .3)], 'brass', 14, 'Y', (tx + .7, y, tz - .2)); I.lathe([(.03, .37), (.06, .35), (.13, .26)][::-1], 'green', 16, 'Y', (tx + .7, y, tz - .2), crease=60); I.lathe([(.03, .365), (.058, .345), (.127, .26)], 'white', 16, 'Y', (tx + .7, y, tz - .2), crease=60); LI.M = I.M; LI.ball(tx + .7, y + .29, tz - .2, .035, 'glow', 8, 5); lamp(tx + .7, y + .22, tz - .2, .7, True, .05)
    chair(tx - .1, tz + .75, pi); prop('wooden_bookshelf_worn', -9.5, z1 - .3, pi, s=1.0); prop('cardboard_box_01', -9.6, z1 - .3, .3, y=F + 2.06, s=.8)
    prop('vintage_wooden_drawer_01', x0 + 1.05 + 1.3, z1 - .35, pi, s=.62) if 0 else None
    for r_ in range(5):       # libros y legajos en la estantería
        u = -10.08
        while u < -8.95:
            w_ = R(.03, .06); h_ = R(.2, .28); (R(0, 1) < .85 and I.box(u + w_ / 2, F + .285 + r_ * .345 + h_ / 2, z1 - .3, w_ - .004, h_, .2, random.choice(('leather', 'ig', 'blue', 'dwood', 'cloth', 'red', 'cwood')), rot=(0, 0, R(-.06, .06)), bevel=0)); u += w_
    # caja fuerte, palancas de enclavamiento, tablero de llaves, teléfono, banderines
    x, z = x0 + .4, -7.22; I.box(x, F + .5, z, .66, 1.0, .7, 'ig', bevel=.03); I.box(x + .335, F + .52, z, .03, .82, .54, 'ig', bevel=.015); I.handwheel(x + .4, F + .56, z - .08, .07, 'brass', 'X', 4); I.cyl(x + .36, F + .56, z + .13, .035, .03, 'brass', 'X', 12); [I.cyl(x + .34, y_, z + .28, .02, .12, 'brass', 'Y', 8) for y_ in (F + .25, F + .8)]; solid(x, z, .7, .72); prop('mantel_clock_01', x, z, pi / 2, y=F + 1.0, s=.9)
    x, z = -7.05, z1 - .32; I.box(x, F + .06, z, 1.5, .12, .5, 'black', bevel=.012); I.box(x, F + .2, z, 1.4, .18, .34, 'ig', bevel=.02); solid(x, z, 1.5, .5)
    for i in range(7): u = x - .57 + i * .19; t = .16 if i in (1, 4) else -.1; c = ('red', 'red', 'blue', 'white', 'red', 'black', 'blue')[i]; I.box(u, F + .62, z - .05 - t * .5, .035, .85, .02, c, rot=(t, 0, 0), bevel=0); I.cyl(u, F + 1.12, z - .05 - t * 1.05, .014, .22, 'steel', 'Y', 8, rot=(t, 0, 0)); I.tube([(u, F + .85, z - .11 - t * .8), (u, F + 1.08, z - .1 - t * 1.0)], .006, 'steel', 4); I.box(u, F + .32, z - .175, .09, .06, .008, 'brass', bevel=0)
    with I.at(0, 0, z1, ry=pi):
        framed(I, 'mapa', 7.05, F + 1.95, 1.3, 1.083, 0, 'mwood', .06); plinth_text(0, 0, 0, 'jefe', 0, 0, .0001, .0001) if 0 else None; I.box(8.3, F + 1.7, .03, .8, .6, .05, 'dwood', bevel=.01)
        for i in range(18): u, v = 8.3 - .32 + (i % 6) * .128, F + 1.88 - (i // 6) * .2; I.tube([(u, v, .05), (u, v + .012, .075)], .004, 'brass', 4); (I.ring(u, v - .025, .07, .018, .004, 'brass', 'Z', 8, 4), I.box(u, v - .08, .07, .008, .08, .006, 'brass' if i % 3 else 'steel', bevel=0)) if R(0, 1) < .8 else None
        for q, c in ((0, 'red'), (.12, 'green')): I.tube([(5.95 + q, F + 1.35, .05), (6.0 + q, F + 1.95, .06)], .009, 'lwood', 5); I.lathe([(.012, 0), (.032, .06), (.028, .26), (.012, .33)], c, 8, 'Y', (5.983 + q, F + 1.55, .06))
    prop('vintage_telephone_wall_clock', x0 + .1, -5.2, pi / 2, y=F + 1.35, s=1.0, block=False)
    with I.at(0, 0, z0): I.box(-6.1, F + 1.75, .012, .32, .44, .012, 'dwood', bevel=0); pic(I, 'calendario', -6.1, F + 1.75, .3, .42, .02); framed(I, 'tarifas', -8.1, F + 1.8, .42, .6, 0, 'mwood')
    with I.at(-4.75, 0, -4.3): I.box(0, F + 2.42, .012, .62, .15, .02, 'white', bevel=0); pic(I, 'privado', 0, F + 2.42, .6, .113, .024)
    pendant(-6.6, -6.1, F + 2.4, 2.8); pendant(-9.0, -6.1, F + 2.4, 1.8)
    I.box(-7.0, F + .008, -6.0, 2.2, .012, 1.3, 'bluec', bevel=0)
exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'estacion_pabellones.py')).read(), 'estacion_pabellones.py', 'exec'))
flat_i = lambda c, x, z, w, a: DI.patch(c, (x, F + .002, z), (w / 2 * math.cos(a), 0, -w / 2 * math.sin(a)), (-w / 2 * math.sin(a), 0, -w / 2 * math.cos(a)), .003)
for x, z, w in ((0, -7.2, 1.3), (0, -1.2, 1.2), (-4.1, -2.5, .9), (4.2, -4.1, 1.0), (8.85, -1.4, 1.0), (-8.85, -1.4, .9), (9.3, -4.5, .8), (7.3, -4.6, .7), (-11.0, -3.0, .7), (-7.3, -6.3, .9), (-16.3, -1.6, 1.3), (-15, -4, 1.4), (-17.5, -5.5, 1.2), (16.3, -1.6, 1.0)): flat_i(random.choice((3, 4, 4)), x, z, w, R(0, 6))

# ───────────── Puertas ─────────────
door('calle', 0, CB + .17, 0, 2.1, F, 2.6, glassy=.52); door('andenes', 0, CF - .17, 0, 1.9, F, 2.6, glassy=.55)
for id, x, z, w, h in (('espera_anden', -8.85, WF - .17, 1.35, 2.4), ('cantina_anden', 8.85, WF - .17, 1.35, 2.4), ('consigna_anden', -QM, CF - .17, 1.6, 2.6), ('correos_anden', QM, CF - .17, 1.6, 2.6), ('correos_calle', QM, CB + .17, 1.8, 2.6)): door(id, x, z, 0, w, F, h, glassy=.55)
door('espera', -HX_ - .15, -2.45, pi / 2, 1.4, F, 2.2, mat='mwood', glassy=.55); door('cantina', HX_ + .15, -4.1, pi / 2, 1.8, F, 2.25, mat='mwood', glassy=.55); door('despacho', -4.75 - D_, -4.375, 0, .95, F, 2.15, False, mat='mwood', glassy=.42)
for f, d, o in (('street', CB, opC['street'][0]), ('track', CF, opC['track'][0]), ('track', WF, WD(-1)[1]), ('track', WF, WD(1)[1]), ('track', CF, Q3(-1, 1.6)[0]), ('track', CF, Q3(1, 1.6)[0]), ('street', CB, Q3(-1, 1.8)[0])):       # montantes fijos sobre las hojas
    with FACE[f](E, d): fan(E, o[0], o[1], o[3], o[4], -.17, 'green', spokes=5); GL.M = E.M; GL.prism([(o[0] - o[1] / 2 + .03, o[3]), (o[0] + o[1] / 2 - .03, o[3])] + arch(*o)[3:-1], .008, 'glass', z0=-.174, back=False, sides=False)
for x, z, o in ((-HX_ - .15, 0, opW), (HX_ + .15, 0, opC2)):
    with I.at(x, 0, z, ry=pi / 2): fan(I, -o[0], o[1], o[3], o[4], 0, 'mwood', spokes=5); GL.M = I.M; GL.prism([(-o[0] - o[1] / 2 + .03, o[3]), (-o[0] + o[1] / 2 - .03, o[3])] + arch(-o[0], *o[1:])[3:-1], .008, 'glass', z0=-.004, sides=False)
I.refine(.8, .05, .2)

# ───────────── Colisiones de muros y suelos ─────────────
def wallbox(x, z, ry, a, b, th, gaps, h=0):
    """Muro en el plano (x, z) con giro ry, de u=a a u=b, abierto en `gaps` (centro, ancho)."""
    e = a
    for c, w in sorted(gaps) + [(b + 5, 10)]:
        f = min(b, c - w / 2)
        if f - e > .02: m = (e + f) / 2; BOX.append([round(x + m * math.cos(ry), 3), round(z - m * math.sin(ry), 3), round((f - e) / 2, 3), round(th / 2, 3), round(ry, 4), h])
        e = c + w / 2
wallbox(0, CF - T / 2, 0, -CX, CX, T, [(0, 1.9)], 9.5); wallbox(0, CB + T / 2, 0, -CX, CX, T, [(0, 2.1)], 9.5)
for s in (-1, 1):
    wallbox(0, WF - T / 2, 0, *sorted((s * CX, s * WX)), T, [(s * 8.85, 1.35)], 6); wallbox(0, WB + T / 2, 0, *sorted((s * CX, s * WX)), T, [], 6)
    wallbox(0, CF - T / 2, 0, *sorted((s * WX, s * QX)), T, [(s * QM, 1.6)], 8); wallbox(0, CB + T / 2, 0, *sorted((s * WX, s * QX)), T, [(s * QM, 1.8)] if s > 0 else [], 8); wallbox(s * (QX - T / 2), 0, pi / 2, -CF, -CB, T, [], 8); wallbox(s * (WX + .07), 0, pi / 2, -CF, -CB, .5, [], 8)
wallbox(-HX_ - .15, 0, pi / 2, -CF, -CB, .3, [(2.45, 1.4)], 9.5); wallbox(HX_ + .15, 0, pi / 2, -CF, -CB, .3, [(4.1, 1.8)], 9.5); wallbox(0, -4.375, 0, -WX, -CX, .15, [(-4.75 - D_, .95)], 0)
FLOORS = [[-QX, QX, CB, CF, F, F], [-PX, PX, WF, PZ, F, F], [PX, PX + RL, 3.4, PZ, F, 0], [-PX, PX, P2, P3, F, F], [PX, PX + RL, P2, 19.4, F, 0]] + STEPS       # x0, x1, z0, z1, altura en x0 y en x1
