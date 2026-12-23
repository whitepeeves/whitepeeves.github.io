# Andén, marquesina, plaza, aguada y mobiliario exterior. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
PX, PZ = 15.0, 3.2       # andén: ±15 m y borde
# ───────────── Andén ─────────────
E.box(0, F - .05, (CF - .4 + PZ - .34) / 2, 2 * PX - .5, .1, PZ - .34 - CF + .4, 'pavers', bevel=0, off=(.1, .2), grain=None); E.box(0, .22, 3.08, 2 * PX - .1, .5, .1, 'brick', bevel=0); E.box(0, .05, 3.1, 2 * PX, .1, .17, 'dstone', bevel=.02)
def kerb(a, b, z, along='x', w=.36, y=F):
    n = max(1, round((b - a) / 1.0)); L = (b - a) / n
    for i in range(n):
        c = a + (i + .5) * L; h = .16; yy = y - h / 2 + R(0, .004); E.box(*((c, yy, z) if along == 'x' else (z, yy, c)), *((L - .01, h, w) if along == 'x' else (w, h, L - .01)), 'granite', bevel=.024)
kerb(-PX, PX, PZ - .18)
for s in (-1, 1):
    E.box(s * (WX + PX) / 2, .22, WF - .04, PX - WX, .5, .1, 'brick', bevel=0); kerb(*sorted((s * (WX + .1), s * PX)), WF - .02, w=.3)
    # rampa de acceso en cada cabecera
    x0, x1 = s * PX, s * (PX + 2.6); z0, z1 = .3, PZ; P = [(x0, F, z0), (x1, .02, z0), (x1, .02, z1), (x0, F, z1)]
    q = [V(p) for p in P]; fl = [0, 1, 2, 3][::(-1 if s > 0 else 1)]; E.emit(q, [fl], [[(P[i][0] * .42, P[i][2] * .42) for i in fl]], [[V((s * .2, .98, 0))] * 4], 'pavers')
    for z, nz in ((z0, -1), (z1, 1)):
        t = [V((x0, 0, z)), V((x1, 0, z)), V((x0, F, z))]; fl = [0, 1, 2] if s * nz > 0 else [2, 1, 0]; E.emit(t, [fl], [[(t[i].x * .55, t[i].y * .55) for i in fl]], [[V((0, 0, nz))] * 3], 'brick'); a = math.atan2(F, 2.6)
        for i in range(3): E.box(x0 + s * (i + .5) * 2.6 / 3, F - (i + .5) * F / 3 - .045, z - nz * .1, 2.62 / 3 - .01, .13, .26, 'granite', rot=(0, 0, -s * a), bevel=.02)
    E.box(s * PX, .22, (WF + z0) / 2, .1, .5, z0 - WF, 'brick', bevel=0)
    # verja de hierro tras el andén
    xa, xb = s * (WX + .25), s * (PX - .1); n = 30
    for y in (F + .16, F + .92): E.box((xa + xb) / 2, y, WF + .12, abs(xb - xa), .035, .02, 'ig', bevel=0)
    for i in range(n + 1): x = xa + (xb - xa) * i / n; E.box(x, F + .54, WF + .12, .016, .98, .016, 'ig', bevel=0); E.lathe([(.02, 0), (0, .08)], 'ig', 4, 'Y', (x, F + 1.03, WF + .12))
    for x in (xa, (xa + xb) / 2, xb): E.box(x, F + .55, WF + .12, .07, 1.1, .07, 'ig', bevel=.01); E.ball(x, F + 1.14, WF + .12, .05, 'ig', 8, 5)
    solid((xa + xb) / 2, WF + .1, abs(xb - xa), .12); solid(s * PX, (WF + z0) / 2 - .02, .14, z0 - WF)
    E.box(s * (PX - .08), F + .54, (WF + z0) / 2 + .1, .03, .035, z0 - WF, 'ig', bevel=0); E.box(s * (PX - .08), F + .92, (WF + z0) / 2 + .1, .03, .035, z0 - WF, 'ig', bevel=0); [E.box(s * (PX - .08), F + .54, WF + .2 + i * .13, .016, .98, .016, 'ig', bevel=0) for i in range(5)]
for x in range(-14, 15, 4): E.ring(x, .32, 3.15, .06, .011, 'iron', 'Z', 12, 5)

# ───────────── Marquesina ─────────────
MX, Z0, Z1, Y0, Y1 = 13.0, CF, 2.85, F + 3.52, F + 3.18; COL = 1.75; SL = math.atan2(Y0 - Y1, Z1 - Z0); XS = [-12.6, -9, -5.4, -1.8, 1.8, 5.4, 9, 12.6]
yat = lambda z: Y0 - (z - Z0) * math.tan(SL)
def column(x, z, h):
    E.box(x, F + .14, z, .34, .28, .34, 'ig', bevel=.02); E.box(x, F + .3, z, .28, .06, .28, 'ig', bevel=.015)
    E.lathe([(.12, .32), (.13, .36), (.09, .42), (.085, .9), (.105, .93), (.105, .97), (.07, 1.02), (.058, h - .42), (.075, h - .4), (.075, h - .36), (.06, h - .33), (.07, h - .2), (.13, h - .1), (.13, h - .06)], 'ig', 14, 'Y', (x, F, z), crease=35)
    for k in range(8): a = pi * k / 4; E.box(x + .088 * math.cos(a), F + .66, z + .088 * math.sin(a), .014, .44, .014, 'ig', bevel=0)
    E.box(x, F + h - .03, z, .26, .06, .26, 'ig', bevel=.012); round_(x, z, .17)
def bracket(x, z, y, dx, dz, L):
    P = lambda u, v: (x + dx * u, y + v, z + dz * u); E.tube([P(.06, -L), P(.1, -L * .55), P(L * .4, -.16), P(L, -.03)], .018, 'ig', 6, smooth=3)
    for u, v, r in ((L * .24, -L * .24, L * .17), (L * .52, -.09, .06)): E.tube([P(u + r * math.cos(a), v + r * math.sin(a)) for a in (2 * pi * i / 12 for i in range(12))], .011, 'ig', 5, closed=True)
for x in XS:
    h = yat(COL) - F - .1; column(x, COL, h); y = F + h
    for dx in (-1, 1): bracket(x, COL, y, dx, 0, .75)
    bracket(x, COL, y - .04, 0, 1, .95); bracket(x, COL, y + .04, 0, -1, .8)
    L = (Z1 - Z0 + .0) / math.cos(SL); zb = Z0 if abs(x) < CX else WF
    with E.at(x, yat(zb) - .07, zb, rx=SL): l = (Z1 - zb) / math.cos(SL); E.box(0, 0, l / 2, .07, .13, l, 'ig', bevel=.01); E.box(0, -.07, l / 2, .11, .014, l, 'ig', bevel=0)
for z, hh in ((COL, .16), (Z1 - .04, .12), (.55, .1)): E.box(0, yat(z) - .06, z, 2 * MX, hh, .07, 'ig', bevel=.008)
def slope(x0, x1, za, zb, mat, y, th, K=E, **o):
    l = (zb - za) / math.cos(SL)
    with K.at((x0 + x1) / 2, yat(za) + y, za, rx=SL): K.box(0, 0, l / 2, x1 - x0, th, l, mat, bevel=0, **o)
bays = [-MX] + XS[1:-1] + [MX]
SKY = (3,)      # vano central acristalado
for i, (a, b) in enumerate(zip(bays, bays[1:])):
    zb = CF if (abs(a) < CX or abs(b) < CX) else WF
    if i == 3:
        slope(a, b, .55, Z1, 'glass', .03, .012, GL); slope(a, b, CF, .55, 'zinc', .03, .03)
        for k in range(8):
            x = a + (b - a) * k / 7; l = (Z1 - .55) / math.cos(SL)
            with E.at(x, yat(.55) + .035, .55, rx=SL): E.box(0, 0, l / 2, .028, .05, l, 'ig', bevel=0)
        E.box((a + b) / 2, yat(1.7) + .03, 1.7, b - a, .04, .028, 'ig', bevel=0); continue
    for (p, q) in ([(a, b)] if zb == WF or abs(a) < CX and abs(b) < CX else [(a, max(a, min(b, math.copysign(CX, a or b)))), (max(a, min(b, math.copysign(CX, a or b))), b)]):
        if q - p < .02: continue
        z_ = CF if max(abs(p), abs(q)) <= CX + .01 else WF; slope(p, q, z_, Z1 + .06, 'zinc', .055, .03); nb = round((q - p) / .16)
        slope(p, q, z_, Z1, 'cwood', .02, .03)
        for k in range(1, nb): slope(p + (q - p) * k / nb - .006, p + (q - p) * k / nb + .006, z_, Z1, 'dwood', .001, .008)
        for k in range(round((q - p) / .6) + 1): x = p + (q - p) * k / round((q - p) / .6); slope(x - .012, x + .012, z_, Z1 + .06, 'zinc', .085, .035)
# guardamalleta recortada
def scallop(x, y, z, w, h, ry, mat):
    with E.at(x, y, z, ry=ry): E.prism([(-w / 2, 0), (-w / 2, -h * .55), (-w * .2, -h * .72), (0, -h), (w * .2, -h * .72), (w / 2, -h * .55), (w / 2, 0)], .02, mat, z0=0)
n = 136
for i in range(n): scallop(-MX + (i + .5) * 2 * MX / n, Y1 + .06, Z1 + .02, 2 * MX / n - .006, .27, 0, 'cwood' if i % 2 else 'green')
E.box(0, Y1 + .08, Z1 + .045, 2 * MX + .06, .05, .07, 'green', bevel=.01)
for s in (-1, 1):
    m = 14
    for i in range(m): z = WF + .1 + (i + .5) * (Z1 - WF - .1) / m; scallop(s * MX, yat(z) + .06, z, (Z1 - WF - .1) / m - .006, .27, s * pi / 2, 'cwood' if i % 2 else 'green')
E.lathe([(.055, -MX), (.055, MX)], 'zinc', 8, 'X', (0, Y1 + .03, Z1 + .12)); [E.tube([(s * 12.6, Y1, Z1 + .12), (s * 12.6, Y1 - .2, Z1 + .05), (s * 12.6, Y1 - .45, COL + .12), (s * 12.6, F + .1, COL + .12)], .032, 'zinc', 6) for s in (-1, 1)]

# ───────────── Luces y relojes ─────────────
def globe(K, G, x, y, z, r=.13, inside=False, w=1, drop=.35, cap='brass'):
    K.tube([(x, y + drop + r, z), (x, y + r, z)], .009, cap, 5, caps=False); K.lathe([(0, r + .07), (.03, r + .06), (.05, r + .01), (.075, r * .82), (.06, r * .8)][::-1], cap, 12, 'Y', (x, y, z)); K.cyl(x, y + drop + r - .015, z, .05, .03, cap, 'Y', 10); G.M = K.M; G.ball(x, y, z, r, 'glow', 14, 8); lamp(x, y, z, w, inside, r * .9)
def lantern(x, y, z, s=1.0, w=1, col='ig'):
    """Farol de cuatro caras, con su lámpara."""
    t, b, h = .15 * s, .1 * s, .32 * s; p = lambda r, yy: [(x - r, yy, z - r), (x + r, yy, z - r), (x + r, yy, z + r), (x - r, yy, z + r)]; lo, hi = p(b, y), p(t, y + h)
    for i in range(4): E.tube([lo[i], hi[i]], .011 * s, col, 4); E.tube([hi[i], hi[(i + 1) % 4]], .013 * s, col, 4); E.tube([lo[i], lo[(i + 1) % 4]], .013 * s, col, 4)
    LG.M = E.M; o = random.random()
    for i in range(4):
        j = (i + 1) % 4; q = [V(lo[i]), V(lo[j]), V(hi[j]), V(hi[i])]; n = (q[1] - q[0]).cross(q[3] - q[0]).normalized(); c = V((x, y + h / 2, z)); mid = sum(q, V((0, 0, 0))) / 4
        if n.dot(mid - c) < 0: q.reverse(); n = -n
        LG.emit(q, [[0, 1, 2, 3]], [[(0, 0)] * 4], [[n] * 4], 'glow')
    E.lathe([(t * 1.5, h), (t * .55, h + .13 * s), (t * .55, h + .17 * s), (t * .7, h + .19 * s), (0, h + .26 * s)], col, 4, 'Y', (x, y, z), crease=20, rot=(0, pi / 4, 0)); E.ball(x, y + h + .29 * s, z, .025 * s, 'brass', 8, 5); E.cyl(x, y - .02, z, b * 1.1, .03, col, 'Y', 8); lamp(x, y + h / 2, z, w, False, .1 * s)
def lamppost(x, z, y0, h=3.1, w=1.6):
    E.lathe([(.19, 0), (.19, .1), (.14, .16), (.13, .42), (.09, .5), (.075, .95), (.09, .98), (.09, 1.03), (.055, 1.08), (.042, h - .25), (.06, h - .22), (.05, h - .14), (.03, h - .1), (.03, h)], 'ig', 14, 'Y', (x, y0, z)); E.box(x, y0 + .03, z, .46, .06, .46, 'granite', bevel=.012); [E.tube([(x, y0 + h - .32, z), (x + s * .24, y0 + h - .3, z)], .013, 'ig', 5) for s in (-1, 1)]; [E.ball(x + s * .25, y0 + h - .3, z, .024, 'ig', 6, 4) for s in (-1, 1)]; lantern(x, y0 + h, z, 1.15, w); round_(x, z, .19)
for x in (-10.8, -7.2, -3.6, 3.6, 7.2, 10.8): globe(E, LG, x, yat(.9) - .75, .9, .14, w=1.5, drop=.5)
for s in (-1, 1): lamppost(s * 14.1, .55, F, w=2.0)
def wallclock2(x, y, z):       # reloj de andén de dos caras, colgado
    E.tube([(x, yat(z) - .1, z), (x, y + .3, z)], .02, 'ig', 6); E.lathe([(.0, -.09), (.3, -.09), (.33, -.05), (.33, .05), (.3, .09), (0, .09)], 'ig', 24, 'X', (x, y, z)); E.ring(x, y, z, .31, .02, 'brass', 'X', 24, 5)
    for s in (-1, 1):
        with E.at(x + s * .092, y, z, ry=s * pi / 2):
            pic(E, 'reloj', 0, 0, .52, .52, .002)
            for a, L, w in ((-pi / 3 * .97, .13, .02), (-pi / 3 * 2, .2, .014)):
                with E.at(rz=a): E.box(0, L / 2 - .02, .01, w, L + .04, .005, 'black', bevel=0)
wallclock2(1.8, yat(COL) - .78, 1.15)

# ───────────── Rótulos ─────────────
def tilepanel(f, d, u, y, w, h):
    with FACE[f](E, d): pic(E, 'nombre', u, y, w, h, .062); E.box(u, y, .03, w, h, .06, 'blue', bevel=0); [E.box(u, y + s * (h / 2 + .04), .035, w + .16, .08, .08, 'granite', bevel=.012) for s in (-1, 1)]; [E.box(u + s * (w / 2 + .04), y, .035, .08, h, .08, 'granite', bevel=.012) for s in (-1, 1)]
tilepanel('right', WX, -WM, F + 2.5, 3.6, .54); tilepanel('left', -WX, WM, F + 2.72, 1.9, .285); tilepanel('track', CF, 0, CE - .42, 2.9, .435)
with FACE['street'](E, CB): E.box(0, F + 3.92, .16, 3.1, .74, .06, 'green', bevel=.012); pic(E, 'estacion', 0, F + 3.92, 2.95, .66, .192)
for f, d, u, c, w in (('track', WF, 7.1, 'cantina', 1.1), ('track', WF, -7.1, 'espera', 1.3), ('street', CB, 0, None, 0)):
    if c:
        with FACE[f](E, d): E.box(u, F + 2.92, .1, w + .06, w * (.36 if c == 'cantina' else .19) + .05, .03, 'dwood', bevel=.006); pic(E, c, u, F + 2.92, w, w * (.36 if c == 'cantina' else .19), .118)
for s in (-1, 1):       # cartel de estación sobre postes
    x = s * 12.6; z = .02; [E.box(x + q * 1.02, F + .95, z, .09, 1.9, .09, 'green', bevel=.012) for q in (-1, 1)]; [E.ball(x + q * 1.02, F + 1.95, z, .06, 'green', 8, 5) for q in (-1, 1)]; E.box(x, F + 1.55, z, 2.0, .4, .05, 'green', bevel=.008); pic(E, 'nombre', x, F + 1.55, 1.95, .31, z + .028)
    with E.at(ry=pi): pic(E, 'nombre', -x, F + 1.55, 1.95, .31, -z + .028)
    solid(x, z, 2.2, .14)
def poster(f, d, u, y, w, cell, h=None): 
    with FACE[f](E, d): framed(E, cell, u, y, w, h or w * 600 / 410, .0, 'green')
for u, c in ((-4.25, 'cartel_mar'), (8.1, 'cartel_galicia'), (-8.1, 'cartel_sierra'), (-6.1, 'cartel_bosque')): poster('track', WF, u, F + 1.62, .56, c)
poster('right', WX, -WM + 1.9, F + 1.45, .72, 'cartel_bosque'); poster('right', WX, -WM, F + 1.45, .72, 'cartel_galicia'); poster('right', WX, -WM - 1.9, F + 1.45, .72, 'cartel_mar'); poster('street', CB, 1.62, F + 1.5, .0001, 'cartel_mar') if 0 else None
with FACE['track'](E, WF): E.box(6.1, F + 1.55, .03, .62, .86, .04, 'dwood', bevel=.008); pic(E, 'horario', 6.1, F + 1.55, .56, .8, .052) if 0 else pic(E, 'tarifas', 6.1, F + 1.55, .56, .8, .052)
with FACE['track'](E, CF): E.box(-1.36, F + 1.75, .03, .5, .11, .02, 'white', bevel=0); pic(E, 'salida', -1.36, F + 1.75, .5, .095, .042)
with FACE['track'](E, 3.13): [pic(E, 'peligro', u, .3, .95, .15, .004) for u in (-8, 0, 8)]
# campana
with FACE['track'](E, CF): E.tube([(1.36, F + 2.35, 0), (1.36, F + 2.35, .26), (1.36, F + 2.28, .28)], .016, 'ig', 6); E.tube([(1.36, F + 2.0, 0), (1.36, F + 2.3, .2)], .012, 'ig', 5); E.lathe([(.115, 0), (.1, .02), (.075, .08), (.06, .16), (.035, .2), (0, .21)], 'brass', 16, 'Y', (1.36, F + 2.05, .28)); E.ball(1.36, F + 2.05, .28, .022, 'black', 8, 5); E.tube([(1.36, F + 2.05, .28), (1.36, F + 1.72, .28)], .006, 'redc', 5)

# ───────────── Mobiliario de andén ─────────────
def bench(K, x, z, ry, w=1.7, y=F, seat='lwood', iron='ig', solidy=True):
    with K.at(x, y, z, ry=ry):
        for i in range(5): K.box(0, .43 + (.012 if i in (0,) else 0), -.16 + i * .085, w, .026, .07, seat, bevel=.008)
        for i in range(4): K.box(0, .56 + i * .1, -.235 - i * .022, w, .07, .024, seat, rot=(-.22, 0, 0), bevel=.008)
        for s in (-1, 0, 1) if w > 1.9 else (-1, 1):
            u = s * (w / 2 - .12); K.tube([(u, 0, .22), (u, .1, .2), (u, .3, .22), (u, .41, .24)], .017, iron, 6, smooth=2); K.tube([(u, 0, -.3), (u, .2, -.22), (u, .42, -.2), (u, .92, -.32)], .017, iron, 6, smooth=2); K.box(u, .41, .02, .03, .02, .46, iron, bevel=0)
            if s: K.tube([(u, .62, -.24), (u, .66, 0), (u, .64, .2), (u, .52, .25), (u, .43, .22)], .015, iron, 6, smooth=2); K.ring(u, .53, .02, .07, .01, iron, 'X', 12, 5)
    solidy and solid(x, z, w * abs(math.cos(ry)) + .55 * abs(math.sin(ry)), .55 * abs(math.cos(ry)) + w * abs(math.sin(ry)))
for x in (-9.1, -5.1, 5.1, 9.1): bench(E, x, -.05, 0, 1.7)
def flower(K, x, y, z, s=1.0, n=26, cols=('pink', 'lila', 'petal')):
    for i in range(n):
        a, r = R(0, 6.28), R(.02, .2) * s; h = R(.08, .24) * s; l = R(.09, .16) * s; c, q = math.cos(a), math.sin(a); p0 = V((x + r * c * .5, y, z + r * q * .5)); p1 = V((x + r * c, y + h, z + r * q)); p2 = p1 + V((c * l, -.02 * s, q * l)); t = V((-q, 0, c)) * l * .28; m = (p1 + p2) / 2 + V((0, .02 * s, 0)); nn = (p2 - p1).cross(t).normalized(); nn = nn if nn.y > 0 else -nn
        for g in (0, 1): K.emit([p1, m + t, p2, m - t], [[0, 1, 2, 3][::(1 if g else -1)]], [[(0, 0), (.1, 0), (.1, .1), (0, .1)]], [[nn] * 4], random.choice(('leaf', 'leaf2')))
        if i % 2 == 0:
            f = V((x + r * c * 1.2, y + h + .06 * s, z + r * q * 1.2)); e = .036 * s; col = random.choice(cols); K.emit([f + V((e * math.cos(k * pi / 3), .012 if k % 2 else 0, e * math.sin(k * pi / 3))) for k in range(6)], [list(range(6))[::-1]], [[(0, 0)] * 6], [[V((0, 1, 0))] * 6], col); K.rivet(*(f + V((0, .006, 0))), .013 * s, 'yellow', 'y', 4)
def planter(K, x, z, y, r=.26, h=.42, mat='granite', s=1.3, n=34, col=True):
    K.lathe([(0, 0), (r * .7, 0), (r * .72, .04), (r * .5, .09), (r * .55, .14), (r * .95, h * .72), (r, h * .9), (r * 1.1, h * .94), (r * 1.1, h), (r * .92, h), (r * .9, h - .05), (0, h - .05)], mat, 18, 'Y', (x, y, z)); K.cyl(x, y + h - .05, z, r * .9, .03, 'soil', 'Y', 12); flower(K, x, y + h - .03, z, s, n); col and round_(x, z, r + .02)
for x in (-13.3, -3.15, 3.15, 13.3): planter(E, x, .1 if abs(x) > 5 else .22, F)
def crate(K, x, y, z, w, h, d, ry=0, mat='plank'):
    with K.at(x, y, z, ry=ry):
        K.box(0, h / 2, 0, w - .03, h - .02, d - .03, 'beam', bevel=0)
        for s in (-1, 1):
            for i in range(4): K.box(0, h * (i + .5) / 4, s * d / 2, w, h / 4 - .012, .018, mat, bevel=0); K.box(s * w / 2, h * (i + .5) / 4, 0, .018, h / 4 - .012, d, mat, bevel=0)
            for q in (-1, 1): K.box(s * (w / 2 - .03), h / 2, q * (d / 2 + .014), .06, h, .016, mat, bevel=0)
        for i in range(4): K.box(-w / 2 + (i + .5) * w / 4, h, 0, w / 4 - .01, .018, d, mat, bevel=0)
def trunk(K, x, y, z, w, h, d, ry=0, mat='leather', strap='dwood'):
    with K.at(x, y, z, ry=ry):
        K.box(0, h * .36, 0, w, h * .7, d, mat, bevel=.02); K.lathe([(d / 2, -w / 2), (d / 2, w / 2)], mat, 12, 'X', (0, h * .7, 0), arc=(0, 2 * pi)) if h > .4 else K.box(0, h * .85, 0, w, h * .28, d, mat, bevel=.03)
        for u in (-w * .3, w * .3): K.box(u, h * .36, 0, .045, h * .72, d + .014, strap, bevel=0); (K.ring(u, h * .7, 0, d / 2 + .004, .012, strap, 'X', 16, 4) if h > .4 else K.box(u, h * .85, 0, .045, h * .3, d + .014, strap, bevel=0))
        K.box(0, h * .66, d / 2 + .012, .08, .1, .014, 'brass', bevel=0); [K.tube([(s * (w / 2 + .005), h * .5, -.07), (s * (w / 2 + .05), h * .46, 0), (s * (w / 2 + .005), h * .5, .07)], .011, strap, 5) for s in (-1, 1)]; [K.box(s * (w / 2 - .02), .03, q * (d / 2 - .02), .05, .06, .05, 'brass', bevel=0) for s in (-1, 1) for q in (-1, 1)]
def suitcase(K, x, y, z, w, h, d, ry=0, mat='leather', rx=0):
    with K.at(x, y, z, ry=ry, rx=rx): K.box(0, h / 2, 0, w, h, d, mat, bevel=.025); [K.box(s * w * .3, h / 2, 0, .03, h + .008, d + .008, 'dwood', bevel=0) for s in (-1, 1)]; K.tube([(-.07, h, 0), (-.06, h + .045, 0), (.06, h + .045, 0), (.07, h, 0)], .011, 'dwood', 5); [K.box(s * w * .3, h * .8, d / 2 + .008, .035, .045, .01, 'brass', bevel=0) for s in (-1, 1)]; [K.box(s * (w / 2 - .02), q, 0, .05, .05, d + .012, 'dwood', bevel=0) for s in (-1, 1) for q in (.025, h - .025)]
def cart(K, x, y, z, ry=0, load=True):
    """Carretón de equipajes de cuatro ruedas."""
    with K.at(x, y, z, ry=ry):
        for i in range(6): K.box(0, .42, -.3 + i * .12, 1.6, .035, .11, 'plank', bevel=.006)
        for s in (-1, 1): K.box(0, .37, s * .27, 1.62, .07, .05, 'green', bevel=.008); K.box(s * .78, .7, 0, .04, .05, .66, 'green', bevel=.008); [K.box(s * .78, .56, q, .035, .3, .035, 'green', bevel=0) for q in (-.3, -.1, .1, .3)]
        for u in (-.52, .52):
            K.cyl(u, .2, 0, .02, .74, 'black', 'Z', 8)
            for q in (-.36, .36): K.lathe([(.2, -.022), (.2, .022), (.165, .022), (.165, -.022), (.2, -.022)], 'red', 18, 'Z', (u, .2, q)); K.cyl(u, .2, q, .045, .06, 'red', 'Z', 10); [K.box(u + .1 * math.cos(a), .2 + .1 * math.sin(a), q, .2, .024, .02, 'red', rot=(0, 0, a), bevel=0) for a in (pi * k / 4 for k in range(8))]
        K.tube([(-.8, .36, 0), (-1.15, .5, 0), (-1.35, .85, 0)], .018, 'black', 6); K.tube([(-1.35, .85, -.16), (-1.35, .85, .16)], .016, 'dwood', 6)
        if load: trunk(K, -.35, .44, 0, .7, .46, .42, .04); suitcase(K, .35, .44, -.08, .55, .17, .38, .1, 'leather'); suitcase(K, .33, .62, -.05, .46, .15, .34, -.12, 'leather'); suitcase(K, .3, .44, .22, .5, .34, .15, .05, 'bluec'); K.lathe([(0, 0), (.17, 0), (.17, .14), (.175, .14), (.175, .18), (0, .19)], 'redc', 16, 'Y', (.32, .78, -.04))
cart(E, -11.3, F, 1.35, .25); solid(-11.3, 1.35, 1.7, .8, .25)
crate(E, 11.0, F, -.05, .75, .5, .55, .08); crate(E, 11.1, F + .51, -.03, .55, .4, .45, -.15); crate(E, 11.75, F, .0, .6, .42, .5, -.1); solid(11.35, -.02, 1.5, .62)
def churn(K, x, y, z): K.lathe([(0, 0), (.13, 0), (.14, .02), (.14, .34), (.085, .44), (.08, .5), (.1, .52), (.1, .56), (0, .58)], 'zinc', 14, 'Y', (x, y, z)); [K.tube([(x + s * .13, y + .36, z), (x + s * .18, y + .4, z), (x + s * .1, y + .47, z)], .01, 'zinc', 5) for s in (-1, 1)]
for x, z in ((10.35, .1), (10.35, .42), (10.62, .32)): churn(E, x, F, z)
round_(10.44, .28, .28)
def bucket(K, x, y, z): K.lathe([(0, 0), (.085, 0), (.12, .2), (.128, .2), (.128, .21), (.11, .2), (.08, .02)], 'red', 12, 'Y', (x, y, z)); K.tube([(x - .12, y + .2, z), (x, y + .3, z), (x + .12, y + .2, z)], .005, 'black', 4, smooth=3)
with FACE['track'](E, WF): E.box(3.98 + .25, F + 1.32, .06, .8, .06, .1, 'red', bevel=.01) if 0 else None
for i in range(3): bucket(E, 9.95 + i * .0, F + 3, -20) if 0 else None
# fuente de hierro, buzón, papelera, báscula
x, z = -10.25, .12; E.box(x, F + .05, z, .5, .1, .44, 'granite', bevel=.02); E.lathe([(.15, .1), (.17, .16), (.1, .24), (.1, .82), (.14, .88), (.14, .94), (.08, 1.0), (.05, 1.1), (0, 1.16)], 'ig', 14, 'Y', (x, F, z)); E.tube([(x, F + .74, z + .09), (x, F + .76, z + .2), (x, F + .7, z + .22)], .014, 'brass', 6); E.ball(x, F + .84, z + .1, .025, 'brass', 8, 5); E.lathe([(0, .12), (.14, .12), (.17, .22), (.18, .22), (.18, .24), (.15, .23), (.12, .15), (0, .14)], 'ig', 14, 'Y', (x, F, z + .28)); round_(x, z + .08, .3)
x, z = 4.12, .02; E.lathe([(0, 0), (.21, 0), (.21, .12), (.18, .14), (.18, 1.12), (.23, 1.15), (.23, 1.21), (.17, 1.3), (.06, 1.36), (0, 1.37)], 'yellow', 20, 'Y', (x, F, z)); E.box(x, F + 1.0, z + .175, .24, .035, .02, 'black', bevel=0); E.ring(x, F + .85, z, .182, .008, 'red', 'Y', 20, 4); E.ring(x, F + .3, z, .182, .008, 'red', 'Y', 20, 4); round_(x, z, .24)
for x, z in ((-3.75, .5), (6.35, .02)): E.lathe([(.12, .03), (.17, .52), (.18, .54), (.16, .54), (.11, .05), (0, .05)], 'ig', 14, 'Y', (x, F, z)); E.ring(x, F + .5, z, .175, .012, 'ig', 'Y', 14, 5); round_(x, z, .18)

# ───────────── Aguada para la locomotora y semáforo ─────────────
x, z = 14.25, 2.2; E.box(x, F + .06, z, .7, .12, .7, 'granite', bevel=.02); E.lathe([(.26, .12), (.26, .2), (.17, .28), (.15, .5), (.13, .55), (.12, 2.6), (.16, 2.64), (.16, 2.74), (.12, 2.78), (.12, 3.15), (.17, 3.2), (.17, 3.28), (.06, 3.42), (0, 3.44)], 'ig', 18, 'Y', (x, F, z)); [E.bolt(x + .22 * math.cos(a), F + .2, z + .22 * math.sin(a), .022, 'iron', 'y') for a in (pi * k / 4 for k in range(8))]
E.tube([(x, F + 2.98, z), (x - .5, F + 3.0, z + .02), (x - 1.9, F + 3.02, z + .1), (x - 2.12, F + 2.98, z + .11), (x - 2.2, F + 2.8, z + .115)], .085, 'ig', 12, smooth=2); E.ring(x - .55, F + 3.0, z + .02, .1, .02, 'iron', 'X', 14, 5); E.lathe([(.07, 0), (.085, -.02), (.08, -.3), (.095, -.6), (.075, -.85), (.08, -.95), (.06, -.95), (.06, 0)][::-1], 'leather', 12, 'Y', (x - 2.2, F + 2.8, z + .115)); [E.ring(x - 2.2, F + 2.8 - q, z + .115, .087, .009, 'black', 'Y', 14, 4) for q in (.06, .3, .55, .88)]
E.tube([(x, F + 3.36, z), (x - 1.4, F + 3.1, z + .07)], .012, 'iron', 5); E.handwheel(x + .02, F + 1.25, z - .24, .17, 'red', 'Z', 5); E.cyl(x + .02, F + 1.25, z - .16, .03, .16, 'iron', 'Z', 8); E.tube([(x - 1.2, F + 3.0, z + .06), (x - 1.2, F + 1.9, z + .06)], .005, 'black', 4); E.ring(x - 1.2, F + 1.86, z + .06, .035, .006, 'black', 'Z', 10, 4); round_(x, z, .3); lantern(x, F + 3.44, z, .7, .7)
x, z = -14.25, 2.45; E.box(x, F + .05, z, .5, .1, .5, 'granite', bevel=.015); [E.box(x + a * .11, F + 2.6, z + b * .11, .028, 5.1, .028, 'white', bevel=0) for a in (-1, 1) for b in (-1, 1)]
for k in range(16): y = F + .25 + k * .3; g = k % 2; [E.tube([(x + a * .11, y, z - .11 if g else z + .11), (x + a * .11, y + .3, z + .11 if g else z - .11)], .007, 'white', 4, caps=False) for a in (-1, 1)]; [E.tube([(x - .11 if g else x + .11, y, z + b * .11), (x + .11 if g else x - .11, y + .3, z + b * .11)], .007, 'white', 4, caps=False) for b in (-1, 1)]
E.box(x, F + 5.2, z, .3, .06, .3, 'black', bevel=0); E.lathe([(.08, 0), (0, .28)], 'red', 8, 'Y', (x, F + 5.22, z)); E.box(x, F + .75, z, .0001, .0001, .0001, 'black', bevel=0) if 0 else None
with E.at(x, F + 4.65, z + .16, rz=.0): E.prism([(-.12, -.1), (-1.25, -.13), (-1.25, .13), (-.12, .1)], .025, 'red'); E.box(-1.08, 0, .014, .1, .25, .028, 'white', bevel=0); E.cyl(0, 0, .03, .07, .08, 'black', 'Z', 10); E.box(.2, .0, .015, .22, .3, .02, 'black', bevel=0); LG.M = E.M; LG.M = E.M; LG.cyl(.2, .06, .03, .05, .012, 'glow', 'Z', 12)
round_(x, z, .24); [E.box(x + .19, F + .4 + i * .32, z, .03, .02, .24, 'iron', bevel=0) for i in range(14)]

# ───────────── Depósito de agua ─────────────
x, z = 14.0, -5.6; hb = 3.3; E.box(x, .2, z, 2.6, .4, 2.6, 'dstone', bevel=.03); E.box(x, .4 + (hb - .4) / 2, z, 2.3, hb - .4, 2.3, 'brick', bevel=0, off=(0, 0)); solid(x, z, 2.6, 2.6, 0, 6.2)
for sx in (-1, 1):
    for sz in (-1, 1): [E.box(x + sx * (1.17 - (.0 if i % 2 else .06)), .4 + (i + .5) * .29, z + sz * (1.17 - (.06 if i % 2 else 0)), .36 if i % 2 else .26, .28, .26 if i % 2 else .36, 'granite', bevel=.014) for i in range(10)]
E.box(x, hb + .06, z, 2.66, .14, 2.66, 'granite', bevel=.025); [E.box(x + (-1 + i * .4), hb + .2, z, .14, .16, 2.7, 'beam', bevel=.01) for i in range(6)]; E.box(x, hb + .3, z, 2.9, .05, 2.9, 'plank', bevel=0)
with E.at(x, 0, z + 1.15): surround(E, (0, .9, .02, 1.9, .3), sill=False); E.box(0, 1.0, .03, .9, 2.0, .05, 'green', bevel=0); [E.box(-.36 + i * .18, 1.1, .06, .165, 2.0, .02, 'green', bevel=0) for i in range(5)]; [E.box(-.05, y, .075, .75, .05, .012, 'black', bevel=0) for y in (.5, 1.7)]; E.prism(arch(0, .9, 1.9, 1.9, .3)[2:], .05, 'green')
with E.at(x, 0, z, ry=-pi / 2), E.at(0, 0, 1.15): o = (0, .7, 1.5, 2.3, .25); surround(E, o); E.prism(arch(*o), .02, 'black', z0=-.01); window(E, o, z=.02, glass=False)
y0 = hb + .33; E.lathe([(0, 0), (1.3, 0), (1.3, 1.75), (1.35, 1.75), (1.35, 1.82), (1.3, 1.82)], 'ig', 32, 'Y', (x, y0, z), crease=30); [E.ring(x, y0 + q, z, 1.31, .018, 'ig', 'Y', 32, 4) for q in (.05, .6, 1.18)]
for q in (.12, .54, .66, 1.12, 1.24, 1.7): [E.rivet(x + 1.3 * math.cos(a), y0 + q, z + 1.3 * math.sin(a), .013, 'ig', (0, -a, -pi / 2), 4) for a in (2 * pi * k / 36 for k in range(36))]
E.lathe([(1.48, 1.8), (0, 2.42)], 'zinc', 20, 'Y', (x, y0, z), crease=5); E.lathe([(.06, 0), (.08, .1), (0, .26)], 'zinc', 10, 'Y', (x, y0 + 2.4, z)); E.box(x - .55, y0 + .95, z + 1.21, .16, 1.5, .03, 'white', bevel=0); [E.box(x - .55, y0 + .3 + i * .13, z + 1.232, .1 if i % 5 else .15, .012, .01, 'black', bevel=0) for i in range(11)]; E.box(x - .42, y0 + 1.1, z + 1.25, .06, .1, .03, 'red', bevel=0)
E.tube([(x + .2, y0, z + .9), (x + .2, y0 - .25, z + 1.32), (x + .2, 1.2, z + 1.32), (x + .2, .1, z + 1.4)], .07, 'ig', 10); [E.ring(x + .2, y, z + 1.32, .08, .02, 'iron', 'Y', 12, 5) for y in (1.3, 2.5)]
for s in (-1, 1): E.tube([(x - 1.42, .3, z + s * .2), (x - 1.42, y0 + 1.95, z + s * .2), (x - 1.15, y0 + 2.05, z + s * .2)], .016, 'iron', 5)
[E.tube([(x - 1.42, .6 + i * .3, z - .2), (x - 1.42, .6 + i * .3, z + .2)], .01, 'iron', 4, caps=False) for i in range(17)]

# ───────────── Plaza: escalinata, marquesina de cristal, faroles ─────────────
for i, (y, z0, w) in enumerate(((F, -9.5, 3.6), (.367, -9.85, 4.2), (.183, -10.2, 4.8))):
    n = round(w / .8)
    for k in range(n): E.box(-w / 2 + (k + .5) * w / n, y / 2, (z0 + CB + .0) / 2, w / n - .008, y, CB - z0, 'granite', bevel=.02)
for s in (-1, 1): E.box(s * 2.02, .42, -9.1, .3, .84, 1.6, 'dstone', bevel=.025); E.box(s * 2.02, .88, -9.1, .4, .1, 1.7, 'granite', bevel=.02); planter(E, s * 2.02, -9.62, .93, .2, .34, s=1.1, col=False); solid(s * 2.02, -9.1, .4, 1.7); lantern_ = None
with FACE['street'](E, CB):       # marquesina de hierro y cristal sobre la puerta
    y1, y0_, d = F + 3.42, F + 3.12, 1.35; a = math.atan2(y1 - y0_, d)
    for k in range(8): u = -1.8 + k * 3.6 / 7; E.tube([(u, y1, 0), (u, y0_, d)], .015, 'ig', 5)
    for v, y in ((0, y1), (d, y0_), (d * .5, (y1 + y0_) / 2)): E.box(0, y, v, 3.64, .05, .04, 'ig', bevel=0)
    GL.M = E.M; q = [V((-1.8, y1 + .012, 0)), V((1.8, y1 + .012, 0)), V((1.8, y0_ + .012, d)), V((-1.8, y0_ + .012, d))]; nn = V((0, d, y1 - y0_)).normalized(); GL.emit(q, [[0, 3, 2, 1]], [[(0, 0)] * 4], [[nn] * 4], 'glass')
    for s in (-1, 1): E.tube([(s * 1.72, F + 2.35, .05), (s * 1.72, F + 2.6, .1), (s * 1.72, F + 2.95, .5), (s * 1.72, y0_ - .02, d)], .022, 'ig', 6, smooth=3); E.tube([(s * 1.72 + 0, F + 2.92 + .13 * math.cos(b), .24 + .13 * math.sin(b)) for b in (2 * pi * i / 14 for i in range(14))], .012, 'ig', 5, closed=True)
    for i in range(24): scallop_x = -1.8 + (i + .5) * .15; E.prism([(scallop_x - .072, y0_), (scallop_x - .072, y0_ - .07), (scallop_x, y0_ - .15), (scallop_x + .072, y0_ - .07), (scallop_x + .072, y0_)], .012, 'ig', z0=d)
for s in (-1, 1):
    x = s * 1.36; E.tube([(s * 3.2, F + 2.9, CB - .02), (s * 3.2, F + 3.05, CB - .2), (s * 3.2, F + 2.95, CB - .34), (s * 3.2, F + 2.9, CB - .36)], .016, 'ig', 6, smooth=2); lantern(s * 3.2, F + 2.52, CB - .36, .95, 1.4)
    lamppost(s * 4.6, -10.9, 0, 3.0, 1.6); bench(E, s * 6.1, -8.75, pi, 1.7, 0); planter(E, s * 7.7, -8.6, 0, .32, .5, s=1.5); planter(E, s * 4.45, -8.65, 0, .32, .5, s=1.5)
globe(E, LG, 0, F + 2.62, CB - .75, .12, w=1.2, drop=.42)
poster('street', WB, 8.1, F + 1.62, .56, 'cartel_bosque'); poster('street', WB, -6.1, F + 1.62, .56, 'cartel_mar'); poster('street', WB, 6.1, F + 1.62, .56, 'cartel_sierra'); poster('street', WB, -8.1, F + 1.62, .56, 'cartel_galicia')
# hiedra en la esquina derecha de la plaza y trepadora en el depósito
def vine(K, base, up, n_out, lat, H, nst=6, nl=260, w=.8):
    st = []; b, no, la = V(base), V(n_out), V(lat)
    for k in range(nst):
        p = [b + la * R(-w, w) * .5]; h = R(H * .5, H)
        while p[-1].y - b.y < h: p.append(p[-1] + V((0, R(.12, .22), 0)) + la * R(-.12, .12))
        K.tube(p, [.014 - .01 * i / (len(p) - 1) for i in range(len(p))], 'beam', 4); st += p
    for _ in range(int(nl * 1.5)):
        c = random.choice(st) + la * R(-.16, .16) + V((0, R(-.12, .14), 0)) + no * R(.01, .07); l = R(.07, .12); d = (la * R(-1, 1) + V((0, R(-1.2, .2), 0)) + no * R(0, .35)).normalized(); t = d.cross(no).normalized() * l * .42; nn = (no + V((0, .3, 0)) + la * R(-.4, .4)).normalized(); q = [c, c + d * l * .45 + t, c + d * l, c + d * l * .45 - t]
        if (q[1] - q[0]).cross(q[3] - q[0]).dot(no) < 0: q.reverse()
        K.emit(q, [[0, 1, 2, 3]], [[(0, 0), (.1, 0), (.1, .1), (0, .1)]], [[nn] * 4], random.choice(('ivy', 'ivy', 'leaf')))
vine(E, (10.0, 0, WB - .1), 0, (0, 0, -1), (1, 0, 0), 4.0, 7, 420, 1.1); vine(E, (WX + .1, 0, -7.5), 0, (1, 0, 0), (0, 0, 1), 3.4, 6, 300, .9); vine(E, (15.17, .3, -5.2), 0, (1, 0, 0), (0, 0, 1), 3.2, 5, 260, 1.2); vine(E, (-10.2, 0, WB - .1), 0, (0, 0, -1), (1, 0, 0), 2.6, 4, 170, .7)
def weed(x, y, z, h, n=5):
    for _ in range(n): a = R(0, 6.28); l = h * R(.6, 1.2); c, q = math.cos(a), math.sin(a); b = V((x + R(-.03, .03), y, z + R(-.03, .03))); t = V((-q, 0, c)) * h * .06; e = b + V((c * l * .4, l, q * l * .4)); nn = V((c, .6, q)).normalized(); [E.emit([b - t, b + t, e], [[0, 1, 2][::g]], [[(0, 0)] * 3], [[nn] * 3], random.choice(('leaf', 'leaf2'))) for g in (1, -1)]


for _ in range(60): x = R(2.6, 10.5) * random.choice((-1, 1)); weed(x, 0, (WB if abs(x) > CX else CB) - .16, R(.08, .22))
for _ in range(60): weed(R(-15, 15), 0, 3.24, R(.06, .16))
for s in (-1, 1): [weed(s * (WX + .16), 0, R(WB, WF), R(.08, .2)) for _ in range(20)]; [weed(s * R(11, 15), 0, WF - .12, R(.06, .18)) for _ in range(12)]

# ───────────── Suciedad ─────────────
def onwall(f, d, c, u, y, w, h, flip=0, lift=.02):
    with FACE[f](DE, d): DE.patch(c, (u, y, 0), (w / 2, 0, 0), (0, h / 2, 0), lift, flip)
for f, d, a, b, ops in walls:
    top = CE if abs(a) <= CX + .01 and abs(b) <= CX + .01 else WE
    for i in range(int((b - a) / .8)): u = a + .4 + i * .8 + R(-.2, .2); onwall(f, d, random.choice((1, 0, 1, 0)), u, top - .55 - R(0, .15), R(.35, .7), R(.5, .95), i % 2, .006)
    for i in range(int((b - a) / 1.1)): u = a + .5 + i * 1.1 + R(-.2, .2); all(abs(u - o[0]) > o[1] / 2 + .35 for o in ops if o[2] <= F) and onwall(f, d, random.choice((4, 5, 6, 4)), u, F + .5, R(.5, .9), R(.4, .8), i % 2, .08)
    for o in ops:
        if o[2] > F: [onwall(f, d, 1 if q > 0 else 0, o[0] + q * o[1] * .42, o[2] - .42, .22, .6, q > 0, .006 if o[2] > F + 2 else .012) for q in (-1, 1)]
flat = lambda c, x, z, w, a=0, y=F, lift=.004: DE.patch(c, (x, y, z), (w / 2 * math.cos(a), 0, -w / 2 * math.sin(a)), (-w / 2 * math.sin(a), 0, -w / 2 * math.cos(a)), lift)
for i in range(34): w = R(.5, 1.3); flat(random.choice((3, 4, 7, 2, 7)), R(-14, 14), R(.3, 2.75 - w * .5) if 1 else 0, w, R(0, 6))
E.refine(.9, .06, .2); DE.refine(9)
