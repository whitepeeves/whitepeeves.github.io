# Andenes y nave de hierro y cristal sobre las dos vías. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
EDIF, E = E, N               # aquí todo va al objeto «nave»
PX, PZ, TR1, TR2, P2, P3 = 31.0, 7.6, 9.4, 14.0, 15.8, 21.4        # andén 1: ±31 m hasta PZ; vías; andén 2 de P2 a P3
ZA, ZB, HS, SX = 3.0, 18.6, F + 4.7, 27.0; ZC, HALF, RISE = (ZA + ZB) / 2, (ZB - ZA) / 2, 4.0; RR = (HALF ** 2 + RISE ** 2) / (2 * RISE); YC = HS + RISE - RR; AM = math.asin(HALF / RR)
XS = [-27 + 6 * i for i in range(10)]
arc = lambda a, r=RR: (YC + r * math.cos(a), ZC + r * math.sin(a))
# ───────────── Andenes ─────────────
def kerb(a, b, z, w=.42, y=F, along='x'):
    n = max(1, round((b - a) / 1.15)); L = (b - a) / n
    for i in range(n): c = a + (i + .5) * L; h = .2; yy = y - h / 2 + R(-.002, .004); E.box(*((c, yy, z) if along == 'x' else (z, yy, c)), *((L - .012, h, w) if along == 'x' else (w, h, L - .012)), 'granite', bevel=.024)
def platform(x0, x1, z0, z1, edge):
    """edge: lista de cantos que dan a la vía (+1 = z1, −1 = z0)."""
    a, b = z0 + (.4 if -1 in edge else 0), z1 - (.4 if 1 in edge else 0); E.box((x0 + x1) / 2, F - .05, (a + b) / 2, x1 - x0, .1, b - a, 'pavers', bevel=0, off=(.1, .2), grain=None)
    for s in edge:
        z = z1 if s > 0 else z0; kerb(x0, x1, z - s * .2); E.box((x0 + x1) / 2, F / 2 - .06, z - s * .12, x1 - x0, F - .1, .1, 'brick', bevel=0, off=(0, 0)); E.box((x0 + x1) / 2, .06, z - s * .1, x1 - x0, .14, .16, 'dstone', bevel=.02)
        E.box((x0 + x1) / 2, F + .0012, z - s * .72, x1 - x0, .0016, .1, 'linea', bevel=0)
        for i in range(int((x1 - x0) / 4)): x = x0 + 2 + i * 4; E.ring(x, F - .36, z - s * .06, .07, .012, 'iron', 'Z', 12, 5); E.box(x + 2, F - .42, z - s * .065, .3, .12, .02, 'black', bevel=0)
def ramp(x0, L, z0, z1):
    P = [(x0, F, z0), (x0 + L, .02, z0), (x0 + L, .02, z1), (x0, F, z1)]; n = V((F, L, 0)).normalized()
    for i in range(3):
        a, b = i / 3, (i + 1) / 3; q = [V(P[0]).lerp(V(P[1]), a), V(P[0]).lerp(V(P[1]), b), V(P[3]).lerp(V(P[2]), b), V(P[3]).lerp(V(P[2]), a)]; fl = [3, 2, 1, 0]; E.emit(q, [fl], [[(q[k].x * .45, q[k].z * .45) for k in fl]], [[n] * 4], 'cemento')
    for z, nz in ((z0, -1), (z1, 1)):
        t = [V((x0, 0, z)), V((x0 + L, 0, z)), V((x0, F, z))]; fl = [0, 1, 2] if nz > 0 else [2, 1, 0]; E.emit(t, [fl], [[(t[k].x * .55, t[k].y * .55) for k in fl]], [[V((0, 0, nz))] * 3], 'brick'); a = math.atan2(F, L)
        for i in range(4): E.box(x0 + (i + .5) * L / 4, F - (i + .5) * F / 4 - .05, z - nz * .12, L / 4 - .01, .16, .28, 'granite', rot=(0, 0, -a), bevel=.02)
RL = 5.0; platform(-PX, PX, WF - .1, PZ, (1,)); platform(-PX, PX, P2, P3, (-1,)); ramp(PX, RL, 3.4, PZ); ramp(PX, RL, P2, 19.4)
E.box(0, F / 2 - .05, P3 - .05, 2 * PX, F - .1, .1, 'brick', bevel=0); kerb(-PX, PX, P3 - .15, .3)
for z0, z1 in ((WF - .1, PZ), (P2, P3)):
    for s in (-1, 1): E.box(s * (PX - .05), F / 2 - .05, (z0 + z1) / 2, .1, F - .1, z1 - z0, 'brick', bevel=0); kerb(z0, z1, s * (PX - .15), .3, along='z')
for s in (-1, 1): E.box(s * (QX + PX) / 2, F / 2 - .05, WF - .06, PX - QX, F - .1, .1, 'brick', bevel=0); kerb(*sorted((s * (QX + .1), s * PX)), WF, .3)
def fence(xa, xb, z, y=F):
    n = round(abs(xb - xa) / .15); m = max(1, round(abs(xb - xa) / 2.4))
    for yy in (y + .16, y + .95): E.box((xa + xb) / 2, yy, z, abs(xb - xa), .035, .02, 'ig', bevel=0)
    for i in range(n + 1): x = xa + (xb - xa) * i / n; E.box(x, y + .56, z, .016, 1.0, .016, 'ig', bevel=0); E.lathe([(.02, 0), (0, .08)], 'ig', 4, 'Y', (x, y + 1.06, z))
    for i in range(m + 1): x = xa + (xb - xa) * i / m; E.box(x, y + .57, z, .08, 1.14, .08, 'ig', bevel=.01); E.ball(x, y + 1.19, z, .055, 'ig', 8, 5)
    solid((xa + xb) / 2, z, abs(xb - xa), .12)
for s in (-1, 1): fence(s * (QX + .2), s * (PX - .1), WF + .12)
fence(-PX + .1, PX - .1, P3 - .16)
def fence_z(x, za, zb, y=F):
    n = round((zb - za) / .15)
    for yy in (y + .16, y + .95): E.box(x, yy, (za + zb) / 2, .02, .035, zb - za, 'ig', bevel=0)
    for i in range(n + 1): E.box(x, y + .56, za + (zb - za) * i / n, .016, 1.0, .016, 'ig', bevel=0)
    for z in (za, zb): E.box(x, y + .57, z, .08, 1.14, .08, 'ig', bevel=.01); E.ball(x, y + 1.19, z, .055, 'ig', 8, 5)
    solid(x, (za + zb) / 2, .12, zb - za)
fence_z(-PX + .1, WF + .2, PZ - .5); fence_z(-PX + .1, P2 + .5, P3 - .2); fence_z(PX - .1, WF + .2, 3.3); fence_z(PX - .1, 19.5, P3 - .2)
# paso entablado entre las dos rampas
for z, w in ((TR1 - 1.32, .74), (TR1, 1.4), (TR1 + 1.32, .74), (TR2 - 1.32, .74), (TR2, 1.4), (TR2 + 1.32, .74), ((TR1 + TR2) / 2, .9)):
    k = max(2, round(w / .235)); [E.box(PX + RL - 1.1 + R(-.01, .01), .255 + R(-.004, .004), z - w / 2 + (i + .5) * w / k, 2.6, .07, w / k - .014, 'plank', bevel=.008, grain=0) for i in range(k)]

# ───────────── Columnas, vigas y cerchas ─────────────
def bigcolumn(x, z):
    h = HS - F; E.box(x, F + .08, z, .62, .16, .62, 'granite', bevel=.03); E.box(x, F + .32, z, .42, .34, .42, 'ig', bevel=.025); E.box(x, F + .51, z, .34, .06, .34, 'ig', bevel=.015)
    E.lathe([(.15, .53), (.165, .57), (.12, .64), (.112, 1.25), (.14, 1.28), (.14, 1.34), (.1, 1.4), (.082, h - .75), (.105, h - .72), (.105, h - .66), (.086, h - .62), (.1, h - .44), (.19, h - .3), (.19, h - .25)], 'ig', 16, 'Y', (x, F, z), crease=35)
    for k in range(8): a = pi * k / 4; E.box(x + .116 * math.cos(a), F + .94, z + .116 * math.sin(a), .017, .56, .017, 'ig', bevel=0)
    E.box(x, F + h - .2, z, .4, .1, .4, 'ig', bevel=.015); round_(x, z, .3)
def lattice(x0, x1, z, y0, y1, n):
    for y in (y0, y1): E.box((x0 + x1) / 2, y, z, x1 - x0, .035, .17, 'ig', bevel=0); E.box((x0 + x1) / 2, y + (.04 if y == y0 else -.04), z, x1 - x0, .08, .018, 'ig', bevel=0)
    L = (x1 - x0) / n
    for i in range(n):
        for a, b, dz in ((y0, y1, .012), (y1, y0, -.012)): E.tube([(x0 + i * L, a, z + dz), (x0 + (i + 1) * L, b, z + dz)], .021, 'ig', 4, caps=False)
        E.lathe([(.05, -.02), (.05, .02)], 'ig', 8, 'Z', (x0 + (i + .5) * L, (y0 + y1) / 2, z)); E.box(x0 + i * L, (y0 + y1) / 2, z, .03, y1 - y0, .05, 'ig', bevel=0)
for z in (ZA, ZB):
    for x in XS: bigcolumn(x, z); [bracket(x, z, HS - .3, dx, 0, 1.25) for dx in ((1,) if x < -26 else (-1,) if x > 26 else (-1, 1))]; bracket(x, z, HS - .3, 0, 1 if z == ZA else -1, .8)
    lattice(-SX, SX, z, HS - .22, HS + .28, 72)
NP = 16
for x in XS:       # cerchas de doble cordón con celosía
    for r0, r1, w in ((RR - .07, RR, .15), (RR - .62, RR - .56, .12)): E.loft([[(x + dx, *arc(-AM + 2 * AM * i / 20, r)) for dx, r in ((-w / 2, r0), (w / 2, r0), (w / 2, r1), (-w / 2, r1))] for i in range(21)], 'ig', closed=True, center=lambda i, r0=r0, r1=r1: (x, *arc(-AM + 2 * AM * i / 20, (r0 + r1) / 2)), crease=40)
    for i in range(NP):
        a0, a1 = -AM + 2 * AM * i / NP, -AM + 2 * AM * (i + 1) / NP; q0, q1 = (RR - .59, RR - .03) if i % 2 else (RR - .03, RR - .59); E.tube([(x, *arc(a0, q0)), (x, *arc(a1, q1))], .024, 'ig', 5, caps=False); E.tube([(x, *arc(a0, RR - .59)), (x, *arc(a0, RR - .03))], .02, 'ig', 4, caps=False)
        for q in (RR - .59,): [E.rivet(x + s * .062, *arc(a0 + d, q), .014, 'ig', 'x' if s > 0 else '-x', 4) for s in (-1, 1) for d in (-.008, .008)]
    E.tube([(x, HS + .1, ZA + .1), (x, HS + .1, ZB - .1)], .02, 'ig', 6); E.tube([(x, HS + .1, ZC), (x, HS + RISE - .6, ZC)], .014, 'ig', 5); E.ball(x, HS + .1, ZC, .05, 'ig', 8, 5); [E.tube([(x, HS + .1, ZC + s * 3.9), (x, *arc(s * .42, RR - .59))], .012, 'ig', 5) for s in (-1, 1)]
AZ, AG = .64, .24       # chapa | cristal | linterna
for a in [s * q for s in (-1, 1) for q in (AM - .01, .8, AZ, .44, AG)]:
    y, z = arc(a, RR + .05); E.box(0, y, z, 2 * SX + .5, .13, .06, 'ig', rot=(a, 0, 0), bevel=0)
E.box(0, HS + RISE + .05, ZC, 2 * SX + .4, .16, .1, 'ig', bevel=0)
# cubierta: chapa ondulada en los riñones, por dentro y por fuera; vidrio armado arriba
def skin_arc(a0, a1, x0, x1, mat, r, K=None, both=True, n=4):
    K = K or E; secs = lambda q: [[(x, *arc(a0 + (a1 - a0) * i / n, q)) for x in (x0, x1)] for i in range(n + 1)]
    K.loft(secs(r), mat, center=lambda i: ((x0 + x1) / 2, YC, ZC), swap=False)
    if both: K.loft(secs(r - .02), mat, center=lambda i: ((x0 + x1) / 2, YC + 40 * math.cos((a0 + a1) / 2), ZC + 40 * math.sin((a0 + a1) / 2)), swap=False)
for x0 in XS[:-1]:
    for s in (-1, 1):
        for h0, h1 in ((0, 3), (3, 6)): skin_arc(s * (AM + .035), s * (AZ - .012), x0 + h0 - (.3 if x0 == XS[0] and h0 == 0 else 0), x0 + h1 + (.3 if x0 == XS[-2] and h1 == 6 else 0), 'chapa', RR + .125 + R(0, .006))
        RG.M = E.M; skin_arc(s * AZ, s * AG, x0, x0 + 6, 'glassroof', RR + .13, RG, both=False, n=3)
        BEAMS.append([[round(q, 2) for q in (x0 + dx, *arc(s * a, RR))] for dx, a in ((.3, AZ), (5.7, AZ), (5.7, AG), (.3, AG))])
for i in range(int(2 * SX / .6) + 1):
    x = -SX + i * .6
    for s in (-1, 1): E.loft([[(x + dx, *arc(s * (AG + (AZ - AG) * k / 3), RR + r)) for dx, r in ((-.014, .1), (.014, .1), (.014, .17), (-.014, .17))] for k in range(4)], 'ig', closed=True, center=lambda k, s=s: (x, *arc(s * (AG + (AZ - AG) * k / 3), RR + .135)))
# linterna de ventilación con lamas
yl, zl = arc(AG, RR); wl = zl - ZC; top = HS + RISE + 1.15
for s in (-1, 1):
    for k in range(4): E.box(0, yl + .22 + k * .16, ZC + s * wl, 2 * SX, .02, .19, 'zinc', rot=(s * .7, 0, 0), bevel=0)
    for x in np.arange(-SX, SX + .1, 2): E.box(float(x), (yl + top - .25) / 2, ZC + s * wl, .06, top - .25 - yl, .06, 'ig', bevel=0)
    L = math.hypot(wl + .35, .55); a = math.atan2(.55, wl + .35)
    for x0 in XS[:-1]:
        with E.at(x0 + 3, top + .38, ZC, ry=0 if s > 0 else pi), E.at(rx=a): E.box(0, 0, L / 2, 6.0, .03, L, 'chapa', bevel=0, grain=None); E.box(0, .03, L / 2, .06, .04, L, 'zinc', bevel=0)
E.lathe([(.09, -SX), (.09, SX)], 'zinc', 8, 'X', (0, top + .4, ZC))
# canalones y bajantes
for s, z in ((-1, ZA), (1, ZB)): E.lathe([(.085, -SX - .3), (.085, SX + .3)], 'zinc', 8, 'X', (0, HS + .33, z + s * .16)); [E.tube([(x + .14, HS + .28, z + s * .14), (x + .14, F + .05, z + s * .14)], .04, 'zinc', 6) for x in XS[1::3]]

# ───────────── Testeros acristalados en abanico ─────────────
for sx in (-1, 1):
    x = sx * (SX + .02); y0 = HS + .28
    with E.at(x, 0, ZC, ry=sx * pi / 2):       # u local: hacia −z si sx > 0
        b0 = math.sqrt(max(0, (RR - .06) ** 2 - (y0 - YC) ** 2)); a0 = math.asin(b0 / (RR - .06)); P = [((RR - .06) * math.sin(a0 - 2 * a0 * i / 28), YC + (RR - .06) * math.cos(a0 - 2 * a0 * i / 28)) for i in range(29)]
        RG.M = E.M; RG.prism(P, .01, 'glassroof', z0=-.005, sides=False)
        E.box(0, y0 - .02, 0, 2 * HALF, .3, .2, 'ig', bevel=.015); [E.box(0, y0 + dy, .11, 2 * HALF, .03, .03, 'gold', bevel=0) for dy in (-.13, .09)]
        for i in range(1, 16):       # radios
            a = -pi / 2 + pi * i / 16; d = V((math.sin(a), math.cos(a))); lo, hi = 1.18, 12.0
            for _ in range(30): m = (lo + hi) / 2; p = V((d.x * m, y0 + .15 + d.y * m)); lo, hi = (m, hi) if math.hypot(p.x, p.y - YC) < RR - .1 else (lo, m)
            E.tube([(d.x * 1.15, y0 + .15 + d.y * 1.15, 0), (d.x * lo, y0 + .15 + d.y * lo, 0)], .026, 'ig', 5, caps=False)
        for r in (1.95, 2.9): E.tube([(r * math.cos(pi * i / 24), y0 + .15 + r * math.sin(pi * i / 24), 0) for i in range(25)], .024, 'ig', 5, caps=False)
        yc = y0 + 1.2; [E.lathe([(.88, -.13), (1.06, -.13), (1.06, .1), (1.0, .16), (.92, .15), (.88, .06)], 'ig', 36, 'Z', (0, yc, 0))]; E.cyl(0, yc, 0, .92, .14, 'black', 'Z', 36)
        for q in (0, pi):
            with E.at(0, yc, 0, ry=q): pic(E, 'reloj', 0, 0, 1.76, 1.76, .075); E.ring(0, 0, .09, .87, .03, 'gold', 'Z', 36, 6); dial(E, 0, 0, .1, .84, False)
        for q in (0, pi):
            with E.at(0, y0 - .42, 0, ry=q): E.box(0, 0, .03, 4.6, .72, .05, 'blue', bevel=.01); pic(E, 'nombre', 0, 0, 4.5, .675, .058); [E.tube([(k * 1.9, .36, .03), (k * 1.9, .6, .03)], .015, 'ig', 5) for k in (-1, 1)]

# ───────────── Marquesina de enlace con el edificio y vuelo del andén 2 ─────────────
def slope(x0, x1, za, ya, zb, yb, mat, off, th, K=None):
    K = K or E; L = math.hypot(zb - za, yb - ya); a = math.atan2(ya - yb, zb - za)
    with K.at((x0 + x1) / 2, ya, za, rx=a): K.box(0, off, L / 2, x1 - x0, th, L, mat, bevel=0)
YW, YA = F + 3.98, HS - .3; MX = 21.0
for x0, x1, zw in ((-MX, -WX, CF), (-WX, -CX, WF), (-CX, CX, CF), (CX, WX, WF), (WX, MX, CF)):
    yw = YW + (zw - CF) * (YA - YW) / (ZA - CF); n = max(1, round((x1 - x0) / 3)); L = (x1 - x0) / n
    for i in range(n):
        a, b = x0 + i * L, x0 + (i + 1) * L
        if x0 == -CX and i in (1, 2): RG.M = E.M; slope(a, b, zw, yw, ZA, YA, 'glassroof', .06, .012, RG); [slope(a + (b - a) * k / 5 - .015, a + (b - a) * k / 5 + .015, zw, yw, ZA, YA, 'ig', .05, .06) for k in range(6)]
        else: slope(a, b, zw, yw, ZA + .1, YA + .012, 'chapa', .085, .02); slope(a, b, zw, yw, ZA, YA, 'cwood', .05, .025); [slope(a + (b - a) * k / 15 - .006, a + (b - a) * k / 15 + .006, zw, yw, ZA, YA, 'dwood', .034, .008) for k in range(1, 15)]
        slope(a - .045, a + .045, zw, yw, ZA, YA, 'ig', -.03, .15)
    E.box((x0 + x1) / 2, yw - .12, zw + .05, x1 - x0, .2, .1, 'dwood', bevel=.01)
slope(MX - .045, MX + .045, CF, YW, ZA, YA, 'ig', -.03, .15); E.box(0, (YW + YA) / 2 + .0, (CF + ZA) / 2, 2 * MX, .08, .06, 'ig', bevel=0)
ZE, YE = 21.0, HS - .62
for i in range(18): a = -SX + i * 3; slope(a, a + 3, ZB, HS - .3, ZE, YE, 'chapa', .085, .02); slope(a, a + 3, ZB, HS - .3, ZE, YE, 'cwood', .05, .025); [slope(a + k / 5 - .006, a + k / 5 + .006, ZB, HS - .3, ZE, YE, 'dwood', .034, .008) for k in range(1, 15)]; slope(a - .035, a + .035, ZB, HS - .3, ZE, YE, 'ig', -.03, .13)
E.box(0, YE - .02, ZE, 2 * SX, .14, .06, 'ig', bevel=0); n = 200
for i in range(n): scallop(-SX + (i + .5) * 2 * SX / n, YE - .06, ZE + .03, 2 * SX / n - .008, .3, 0, 'cwood' if i % 2 else 'green')
for s in (-1, 1): [scallop(s * MX, YW + (YA - YW) * (i + .5) / 13 - .06, CF + (ZA - CF) * (i + .5) / 13, (ZA - CF) / 13 - .008, .3, s * pi / 2, 'cwood' if i % 2 else 'green') for i in range(13)]

# ───────────── Luces de la nave ─────────────
for x in XS[:-1]:
    globe(E, LG, x + 3, F + 3.35, ZA + .0, .17, w=2.2, drop=.95); globe(E, LG, x + 3, F + 3.35, ZB, .17, w=1.8, drop=.95)
    if abs(x + 3) < 20.5: globe(E, LG, x + 3, F + 2.95, 1.2, .14, w=1.4, drop=.85)
for x in XS[1:-1:2]:       # lámparas industriales sobre los andenes, colgadas de las cerchas
    for z in (5.4, 16.6): y = YC + math.sqrt((RR - .6) ** 2 - (z - ZC) ** 2); E.tube([(x, y, z), (x, F + 4.1, z)], .009, 'black', 5, caps=False); E.lathe([(.05, .3), (.07, .2), (.18, .16), (.36, 0), (.37, -.015)][::-1], 'ig', 20, 'Y', (x, F + 3.8, z), crease=50); E.lathe([(.06, .19), (.17, .15), (.35, -.005)], 'white', 20, 'Y', (x, F + 3.8, z), crease=50); LG.M = E.M; LG.ball(x, F + 3.84, z, .085, 'glow', 10, 6); lamp(x, F + 3.74, z, 3.2, False, .1)
for x in (-29.6, 29.6): lamppost(x, 4.6, F, w=2.0); lamppost(x, 18.9, F, w=1.8)
def wallclock2(x, y, z):       # reloj de andén de dos caras, colgado
    E.tube([(x, YC + math.sqrt((RR - .6) ** 2 - (z - ZC) ** 2) if z > ZA else y + 1.4, z), (x, y + .42, z)], .02, 'ig', 6); E.lathe([(.0, -.1), (.42, -.1), (.46, -.05), (.46, .05), (.42, .1), (0, .1)], 'ig', 26, 'X', (x, y, z)); E.ring(x, y, z, .43, .024, 'brass', 'X', 26, 5)
    for s in (-1, 1):
        with E.at(x + s * .102, y, z, ry=s * pi / 2): E.lathe([(.365, 0), (.44, 0), (.445, .02), (.425, .045), (.395, .05), (.37, .03)], 'brass', 36, 'Z', crease=30); pic(E, 'reloj', 0, 0, .75, .75, .004); dial(E, 0, 0, .014, .35, False)
    # herrajes: collarín, volutas y remate
    E.lathe([(.03, .4), (.075, .42), (.075, .46), (.035, .5), (.05, .54), (.02, .57)], 'ig', 12, 'Y', (x, y, z)); E.lathe([(0, -.58), (.03, -.55), (.015, -.52), (.05, -.48), (.06, -.44)], 'brass', 12, 'Y', (x, y, z))
    for q in (-1, 1): E.tube([(x, y + .5, z + q * .05), (x, y + .62, z + q * .2), (x, y + .5, z + q * .36), (x, y + .4, z + q * .28), (x, y + .44, z + q * .2)], .013, 'ig', 6, smooth=3)
wallclock2(-3.0 - 6, F + 3.45, 5.4); wallclock2(9.0, F + 3.45, 5.4); wallclock2(3, F + 3.45, 17.0)

# ───────────── Rótulos y mobiliario ─────────────
def hanging(x, z, cell, w, h, y=F + 3.1):       # placa esmaltada atravesada al andén
    for s in (-1, 1):
        with E.at(x, y, z, ry=s * pi / 2): E.box(0, 0, 0, w + .06, h + .06, .04, 'ig', bevel=.008) if s > 0 else None; pic(E, cell, 0, 0, w, h, .022)
    [E.tube([(x, y + h / 2, z + q * w * .4), (x, y + h / 2 + .9, z + q * w * .4)], .01, 'ig', 5) for q in (-1, 1)]
hanging(-1.9, 1.5, 'salida', 1.5, .283); hanging(12.0, 1.5, 'cantina', 1.25, .449); hanging(-12.0, 1.5, 'espera', 1.6, .302); hanging(-19.5, 1.5, 'equipajes', 1.6, .302); hanging(3.0, 5.2, 'nombre', 2.6, .39, F + 3.3); hanging(-18.0, 5.2, 'nombre', 2.6, .39, F + 3.3); hanging(21, 5.2, 'nombre', 2.6, .39, F + 3.3)
def nameboard(x, z, w=3.4):
    h = w * .15; [E.box(x + q * (w / 2 + .1), F + 1.15, z, .11, 2.3, .11, 'green', bevel=.014) for q in (-1, 1)]; [E.ball(x + q * (w / 2 + .1), F + 2.36, z, .075, 'green', 8, 5) for q in (-1, 1)]; E.box(x, F + 1.85, z, w + .1, h + .12, .06, 'green', bevel=.01)
    pic(E, 'nombre', x, F + 1.85, w, h, z + .033)
    with E.at(ry=pi): pic(E, 'nombre', -x, F + 1.85, w, h, -z + .033)
    solid(x, z, w + .3, .16)
nameboard(-25.5, .55); nameboard(25.5, .55); nameboard(-13, 20.7); nameboard(13, 20.7)
for x in (-24, -18, -12, 12, 18, 24): bench(E, x, ZA + .42, 0, 2.0); bench(E, x, ZA - .42, pi, 2.0) if abs(x) > 12 else None
for x in (-21, -9, 9, 21): bench(E, x + 3, ZB - .42, pi, 2.0)
for x in (-10.0, -7.2, 7.2, 10.0): bench(E, x + (.25 if x < 0 else -.25), .06, 0, 1.5)
for x in (-15, -9, 9, 15, 21, -21): planter(E, x + 1.2, ZA, F, .34, .52, s=1.6, n=44)
for x in (-14.6, 14.6): planter(E, x, .32, F, .3, .46, s=1.4)
cart(E, -21.8, F, 1.4, .2); solid(-21.8, 1.4, 1.7, .8, .2); cart(E, -24.3, F, 5.4, 1.45); solid(-24.3, 5.4, 1.7, .8, 1.45); cart(E, 22.3, F, 1.5, -.25, False); solid(22.3, 1.5, 1.7, .8, -.25)
def pile(x, z, a=0):
    with E.at(x, 0, z, ry=a): crate(E, 0, F, 0, .85, .55, .6, .08); crate(E, .9, F, .05, .7, .5, .6, -.1); crate(E, .3, F + .56, 0, .62, .42, .5, -.18); crate(E, .05, F, .72, .6, .42, .5, .25)
    solid(x + .4 * math.cos(a), z + .3 - .4 * math.sin(a), 1.9, 1.4, a)
pile(22.9, 3.9 - .2, .1) if 0 else None; pile(-28.4, 1.2); pile(27.6, 1.5, .3); pile(-24.5, 19.6, .1); pile(24.3, 20.0, -.1)
def barrel(x, y, z, s=1.0): E.lathe([(0, 0), (.25, 0), (.27, .03), (.32, .28), (.335, .45), (.32, .62), (.27, .87), (.25, .9), (.235, .9), (.235, .87), (0, .87)], 'plank', 18, 'Y', (x, y, z)); [E.ring(x, y + q, z, r, .012, 'iron', 'Y', 18, 4) for q, r in ((.08, .285), (.25, .318), (.65, .318), (.82, .285))]
for x, z in ((26.6, 3.6 + .4), (27.3, 4.2), (26.8, 4.75)): barrel(x, F, z); round_(x, z, .34)
trunk(E, -20.1, F, 2.6, .95, .6, .55, .3); trunk(E, -20.3, F, 3.4, .8, .5, .5, -.2, 'bluec'); suitcase(E, -19.4, F, 2.95, .6, .42, .18, .5); suitcase(E, -20.1, F + .72, 2.6, .55, .17, .36, .1, 'redc'); solid(-20.0, 3.0, 1.4, 1.5)
suitcase(E, 13.2, F, ZA - .5, .62, .44, .19, .25); suitcase(E, 13.65, F, ZA - .62, .5, .34, .17, -.1, 'bluec')       # equipaje olvidado junto a un banco
for x, z in ((-15.6, .15), (-15.95, .35), (-15.6, .52)): churn(E, x, F, z)
round_(-15.7, .32, .34)
def sack(x, y, z, a=0, s=1.0, mat='cloth'):
    with E.at(x, y, z, ry=a, s=(s, s, s)): E.lathe([(0, 0), (.2, .02), (.26, .14), (.25, .34), (.19, .52), (.07, .6), (.05, .64), (.09, .72), (.03, .74), (0, .73)], mat, 14, 'Y', crease=80); E.ring(0, .62, 0, .055, .012, 'beam', 'Y', 10, 4)
for i, (x, z) in enumerate(((20.9, .1), (21.35, .2), (21.1, .6), (21.6, .65))): sack(x, F, z, i, R(.9, 1.1))
round_(21.25, .4, .55)
x, z = -5.9, .28; E.box(x, F + .05, z, .5, .1, .44, 'granite', bevel=.02); E.lathe([(.15, .1), (.17, .16), (.1, .24), (.1, .82), (.14, .88), (.14, .94), (.08, 1.0), (.05, 1.1), (0, 1.16)], 'ig', 14, 'Y', (x, F, z)); E.tube([(x, F + .74, z + .09), (x, F + .76, z + .2), (x, F + .7, z + .22)], .014, 'brass', 6); E.ball(x, F + .84, z + .1, .025, 'brass', 8, 5); E.lathe([(0, .12), (.14, .12), (.17, .22), (.18, .22), (.18, .24), (.15, .23), (.12, .15), (0, .14)], 'ig', 14, 'Y', (x, F, z + .28)); round_(x, z + .08, .3)
x, z = 19.0, .22; E.lathe([(0, 0), (.21, 0), (.21, .12), (.18, .14), (.18, 1.12), (.23, 1.15), (.23, 1.21), (.17, 1.3), (.06, 1.36), (0, 1.37)], 'yellow', 20, 'Y', (x, F, z)); E.box(x, F + 1.0, z + .175, .24, .035, .02, 'black', bevel=0); E.ring(x, F + .85, z, .182, .008, 'red', 'Y', 20, 4); round_(x, z, .24)
for x, z in ((-16.5 - .3, ZA - .1), (5.9, .1), (16.8, ZA), (-3.0 - 9 + 3.4, 18.6)): E.lathe([(.12, .03), (.17, .52), (.18, .54), (.16, .54), (.11, .05), (0, .05)], 'ig', 14, 'Y', (x, F, z)); E.ring(x, F + .5, z, .175, .012, 'ig', 'Y', 14, 5); round_(x, z, .19)
# quiosco de prensa de madera en el andén
x, z = 5.6 + .0, ZA; 
with E.at(x - 11.2, 0, ZA):
    E.box(0, F + .55, 0, 1.9, 1.1, 1.25, 'green', bevel=.02); [E.box(q * .62, F + .55, s * .63, .55, .8, .02, 'lcream', bevel=.012) for q in (-1, 0, 1) for s in (-1, 1)]; E.box(0, F + 1.13, 0, 2.15, .05, 1.5, 'dwood', bevel=.012); [E.box(a * .9, F + 1.8, b * .57, .08, 1.35, .08, 'green', bevel=.01) for a in (-1, 1) for b in (-1, 1)]; E.box(0, F + 1.85, -.02, 1.75, 1.2, .04, 'dwood', bevel=0)
    for s in (1, -1):
        with E.at(ry=0 if s > 0 else pi): E.box(0, F + 2.62, .66, 1.9, .34, .05, 'red', bevel=.01); pic(E, 'prensa', 0, F + 2.62, 1.6, .302, .688); [pic(E, c, -.62 + i * .42, F + 1.85, .36, .5, .03) for i, c in enumerate(('periodico', 'cartel_mar', 'periodico', 'cartel_sierra'))]; [E.box(-.7 + i * .35, F + 1.17, .55, .28, .05 + .02 * (i % 3), .36, 'white', bevel=0) for i in range(5)]
        for i in range(5):
            with E.at(-.7 + i * .35, F + 1.197 + .02 * (i % 3), .55, rx=-pi / 2) if s > 0 else E.at(-.7 + i * .35, F + 1.197 + .02 * (i % 3), -.55, ry=pi, rx=0), E.at(): pic(E, 'periodico', 0, 0, .26, .34, .003) if s > 0 else None
    E.prism([(-1.15, F + 2.8), (1.15, F + 2.8), (.75, F + 3.2), (-.75, F + 3.2)], 1.6, 'chapa', z0=-.8, bevel=0); E.box(0, F + 2.8, 0, 2.35, .06, 1.7, 'green', bevel=.01); solid(0 + x - 11.2, ZA, 2.1, 1.5); LG.M = E.M; LG.ball(0, F + 2.3, .35, .06, 'glow', 8, 5); lamp(x - 11.2, F + 2.3, ZA + .4, .8, False, .06)
# campana, avisos en el muro del andén
with FACE['track'](E, CF): E.tube([(1.62, F + 2.55, 0), (1.62, F + 2.55, .28), (1.62, F + 2.46, .3)], .018, 'ig', 6); E.tube([(1.62, F + 2.1, 0), (1.62, F + 2.5, .22)], .013, 'ig', 5); E.lathe([(.14, 0), (.12, .025), (.09, .1), (.07, .19), (.042, .24), (0, .25)], 'brass', 16, 'Y', (1.62, F + 2.2, .3)); E.ball(1.62, F + 2.2, .3, .026, 'black', 8, 5); E.tube([(1.62, F + 2.2, .3), (1.62, F + 1.8, .3)], .007, 'redc', 5)
with FACE['track'](E, PZ + .0): [pic(E, 'peligro', u, F - .42, 1.2, .19, -.055) for u in (-20, -7, 7, 20)]
for i in range(4): bucket(E, 13.35 + i * .0, -9, 0) if 0 else None
with FACE['track'](E, CF): E.box(-1.95 - .0, F + 1.62, .05, .06, .06, .06, 'black', bevel=0) if 0 else None
# aguada entre las dos vías
x, z = 9.4, (TR1 + TR2) / 2; E.box(x, .2, z, .8, .3, .8, 'granite', bevel=.02); E.lathe([(.28, .34), (.28, .44), (.19, .52), (.17, .8), (.15, .85), (.135, 3.3), (.18, 3.35), (.18, 3.47), (.135, 3.52), (.135, 4.35), (.19, 4.4), (.19, 4.5), (.07, 4.66), (0, 4.68)], 'ig', 18, 'Y', (x, 0, z)); [E.bolt(x + .23 * math.cos(a), .43, z + .23 * math.sin(a), .024, 'iron', 'y') for a in (pi * k / 4 for k in range(8))]
E.tube([(x, 4.1, z), (x - .5, 4.12, z), (x - 1.9, 4.14, z), (x - 2.15, 4.1, z), (x - 2.24, 3.9, z)], .1, 'ig', 12, smooth=2); E.lathe([(.08, 0), (.1, -.02), (.09, -.35), (.11, -.7), (.085, -1.0), (.09, -1.15), (.07, -1.15), (.07, 0)][::-1], 'leather', 12, 'Y', (x - 2.24, 3.9, z)); [E.ring(x - 2.24, 3.9 - q, z, .1, .01, 'black', 'Y', 14, 4) for q in (.06, .35, .68, 1.08)]
E.tube([(x, 4.58, z), (x - 1.4, 4.24, z)], .013, 'iron', 5); E.handwheel(x + .02, 1.6, z - .28, .2, 'red', 'Z', 5); E.cyl(x + .02, 1.6, z - .18, .03, .18, 'iron', 'Z', 8); round_(x, z, .42)
# señal de salida al final del andén
x, z = 33.2, 8.0 - .9; 
x, z = 29.9, 6.9; [E.box(x + a * .13, F + 2.9, z + b * .13, .032, 5.8, .032, 'white', bevel=0) for a in (-1, 1) for b in (-1, 1)]
for k in range(18): y = F + .2 + k * .31; g = k % 2; [E.tube([(x + a * .13, y, z - .13 if g else z + .13), (x + a * .13, y + .31, z + .13 if g else z - .13)], .008, 'white', 4, caps=False) for a in (-1, 1)]; [E.tube([(x - .13 if g else x + .13, y, z + b * .13), (x + .13 if g else x - .13, y + .31, z + b * .13)], .008, 'white', 4, caps=False) for b in (-1, 1)]
E.box(x, F + 5.85, z, .34, .06, .34, 'black', bevel=0); E.lathe([(.09, 0), (0, .32)], 'red', 8, 'Y', (x, F + 5.88, z))
with E.at(x - .02, F + 5.3, z, ry=pi / 2): E.prism([(-.12, -.11), (-1.3, -.15), (-1.3, .15), (-.12, .11)], .03, 'red', z0=.18); E.box(-1.1, 0, .2, .11, .29, .036, 'white', bevel=0); E.cyl(0, 0, .2, .08, .1, 'black', 'Z', 10); E.box(.24, 0, .19, .25, .34, .02, 'black', bevel=0); LG.M = E.M; LG.cyl(.24, .07, .21, .06, .012, 'glow', 'Z', 12)
round_(x, z, .28)

# ───────────── Suciedad ─────────────
flat = lambda c, x, z, w, a=0, y=F, lift=.004: DN.patch(c, (x, y, z), (w / 2 * math.cos(a), 0, -w / 2 * math.sin(a)), (-w / 2 * math.sin(a), 0, -w / 2 * math.cos(a)), lift)
for i in range(70): w = R(.6, 1.7); flat(random.choice((3, 4, 4, 2, 7, 7)), R(-29.5, 29.5), R(.6, PZ - .5 - w * .5), w, R(0, 6))
for i in range(34): w = R(.6, 1.6); flat(random.choice((3, 4, 7, 2)), R(-29.5, 29.5), R(P2 + .5 + w * .5, P3 - .8), w, R(0, 6))
for i in range(60): u = R(-30, 30); DN.patch(random.choice((0, 1, 4, 5)), (u, F - .5, PZ - .06), (R(.2, .5), 0, 0), (0, .3, 0), .012, i % 2)
E = EDIF
