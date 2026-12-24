# Piezas repetidas: columnas, faroles, bancos, equipajes, plantas. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
def column(x, z, h):
    E.box(x, F + .14, z, .34, .28, .34, 'ig', bevel=.02); E.box(x, F + .3, z, .28, .06, .28, 'ig', bevel=.015)
    E.lathe([(.12, .32), (.13, .36), (.09, .42), (.085, .9), (.105, .93), (.105, .97), (.07, 1.02), (.058, h - .42), (.075, h - .4), (.075, h - .36), (.06, h - .33), (.07, h - .2), (.13, h - .1), (.13, h - .06)], 'ig', 14, 'Y', (x, F, z), crease=35)
    for k in range(8): a = pi * k / 4; E.box(x + .088 * math.cos(a), F + .66, z + .088 * math.sin(a), .014, .44, .014, 'ig', bevel=0)
    E.box(x, F + h - .03, z, .26, .06, .26, 'ig', bevel=.012); round_(x, z, .17)
def bracket(x, z, y, dx, dz, L):
    P = lambda u, v: (x + dx * u, y + v, z + dz * u); E.tube([P(.06, -L), P(.1, -L * .55), P(L * .4, -.16), P(L, -.03)], .018, 'ig', 6, smooth=3)
    for u, v, r in ((L * .24, -L * .24, L * .17), (L * .52, -.09, .06)): E.tube([P(u + r * math.cos(a), v + r * math.sin(a)) for a in (2 * pi * i / 12 for i in range(12))], .011, 'ig', 5, closed=True)
def scallop(x, y, z, w, h, ry, mat):
    with E.at(x, y, z, ry=ry): E.prism([(-w / 2, 0), (-w / 2, -h * .55), (-w * .2, -h * .72), (0, -h), (w * .2, -h * .72), (w / 2, -h * .55), (w / 2, 0)], .02, mat, z0=0)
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
def poster(f, d, u, y, w, cell, h=None): 
    with FACE[f](E, d): framed(E, cell, u, y, w, h or w * 600 / 410, .0, 'green')
def bench(K, x, z, ry, w=1.7, y=F, seat='lwood', iron='ig', solidy=True):
    with K.at(x, y, z, ry=ry):
        for i in range(5): K.box(0, .43 + (.012 if i in (0,) else 0), -.16 + i * .085, w, .026, .07, seat, bevel=.008)
        for i in range(4): K.box(0, .56 + i * .1, -.235 - i * .022, w, .07, .024, seat, rot=(-.22, 0, 0), bevel=.008)
        for s in (-1, 0, 1) if w > 1.9 else (-1, 1):
            u = s * (w / 2 - .12); K.tube([(u, 0, .22), (u, .1, .2), (u, .3, .22), (u, .41, .24)], .017, iron, 6, smooth=2); K.tube([(u, 0, -.3), (u, .2, -.22), (u, .42, -.2), (u, .92, -.32)], .017, iron, 6, smooth=2); K.box(u, .41, .02, .03, .02, .46, iron, bevel=0)
            if s: K.tube([(u, .62, -.24), (u, .66, 0), (u, .64, .2), (u, .52, .25), (u, .43, .22)], .015, iron, 6, smooth=2); K.ring(u, .53, .02, .07, .01, iron, 'X', 12, 5)
    solidy and solid(x, z, w * abs(math.cos(ry)) + .55 * abs(math.sin(ry)), .55 * abs(math.cos(ry)) + w * abs(math.sin(ry)))
def flower(K, x, y, z, s=1.0, n=26, cols=('pink', 'lila', 'petal')):
    for i in range(n):
        a, r = R(0, 6.28), R(.02, .2) * s; h = R(.06, .22) * s; l = R(.07, .13) * s; c, q = math.cos(a), math.sin(a); p1 = V((x + r * c, y + h, z + r * q)); p2 = p1 + V((c * l, R(-.05, .02) * s, q * l)); t = V((-q, 0, c)) * l * .3; m = p1.lerp(p2, .45); col = random.choice(('leaf', 'leaf2', 'leaf'))
        for g in (-1, 1):       # hoja doblada por el nervio
            e = m + t * g + V((0, .022 * s, 0)); w = [p1, e, p2] if g < 0 else [p1, p2, e]; nn = (w[1] - w[0]).cross(w[2] - w[0]).normalized(); K.emit(w, [[0, 1, 2]], [[(0, 0), (.1, 0), (.1, .1)]], [[nn] * 3], col)
        if i % 2 == 0:       # flor de cinco pétalos, ladeada
            f = V((x + r * c * 1.15, y + h + R(.03, .09) * s, z + r * q * 1.15)); up = V((c * R(.1, .7), 1, q * R(.1, .7))).normalized(); u = up.cross(V((q, 0, -c))).normalized(); w = up.cross(u); e = R(.026, .038) * s; col = random.choice(cols); o = R(0, 1.2)
            for k in range(5):
                P = lambda b, d, hh: f + (u * math.cos(o + b) + w * math.sin(o + b)) * e * d + up * e * hh
                b = 2 * pi * k / 5; K.emit([f, P(b - .42, .72, .22), P(b, 1.1, .3), P(b + .42, .72, .22)], [[0, 1, 2, 3]], [[(0, 0)] * 4], [[(up + (u * math.cos(o + b) + w * math.sin(o + b)) * .35).normalized()] * 4], col)
            K.lathe([(e * .24, 0), (e * .16, e * .3), (0, e * .36)], 'yellow', 5, 'Y', tuple(f + up * e * .05), crease=80); K.tube([tuple(p1), tuple(f)], .0025 * s, 'leaf', 3, caps=False)
def planter(K, x, z, y, r=.26, h=.42, mat='granite', s=1.3, n=34, col=True):
    K.lathe([(0, 0), (r * .7, 0), (r * .72, .04), (r * .5, .09), (r * .55, .14), (r * .95, h * .72), (r, h * .9), (r * 1.1, h * .94), (r * 1.1, h), (r * .92, h), (r * .9, h - .05), (0, h - .05)], mat, 18, 'Y', (x, y, z)); K.cyl(x, y + h - .05, z, r * .9, .03, 'soil', 'Y', 12); flower(K, x, y + h - .03, z, s, n); col and round_(x, z, r + .02)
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
def churn(K, x, y, z): K.lathe([(0, 0), (.13, 0), (.14, .02), (.14, .34), (.085, .44), (.08, .5), (.1, .52), (.1, .56), (0, .58)], 'zinc', 14, 'Y', (x, y, z)); [K.tube([(x + s * .13, y + .36, z), (x + s * .18, y + .4, z), (x + s * .1, y + .47, z)], .01, 'zinc', 5) for s in (-1, 1)]
def bucket(K, x, y, z): K.lathe([(0, 0), (.085, 0), (.12, .2), (.128, .2), (.128, .21), (.11, .2), (.08, .02)], 'red', 12, 'Y', (x, y, z)); K.tube([(x - .12, y + .2, z), (x, y + .3, z), (x + .12, y + .2, z)], .005, 'black', 4, smooth=3)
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
def weed(x, y, z, h, n=5):
    for _ in range(n): a = R(0, 6.28); l = h * R(.6, 1.2); c, q = math.cos(a), math.sin(a); b = V((x + R(-.03, .03), y, z + R(-.03, .03))); t = V((-q, 0, c)) * h * .06; e = b + V((c * l * .4, l, q * l * .4)); nn = V((c, .6, q)).normalized(); [E.emit([b - t, b + t, e], [[0, 1, 2][::g]], [[(0, 0)] * 3], [[nn] * 3], random.choice(('leaf', 'leaf2'))) for g in (1, -1)]
def onwall(f, d, c, u, y, w, h, flip=0, lift=.02):
    with FACE[f](DE, d): DE.patch(c, (u, y, 0), (w / 2, 0, 0), (0, h / 2, 0), lift, flip)
