# Fachadas, plaza y depósito de agua. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
def tilepanel(f, d, u, y, w, h):
    with FACE[f](E, d): pic(E, 'nombre', u, y, w, h, .062); E.box(u, y, .03, w, h, .06, 'blue', bevel=0); [E.box(u, y + s * (h / 2 + .04), .035, w + .16, .08, .08, 'granite', bevel=.012) for s in (-1, 1)]; [E.box(u + s * (w / 2 + .04), y, .035, .08, h, .08, 'granite', bevel=.012) for s in (-1, 1)]
tilepanel('right', QX, -WM, F + 3.6, 3.8, .57); tilepanel('left', -QX, WM, F + 3.6, 3.8, .57); tilepanel('street', CB, 0, CE - .5, 3.6, .54)
with FACE['street'](E, CB): E.box(0, F + 4.62, .16, 3.3, .7, .06, 'green', bevel=.012); pic(E, 'estacion', 0, F + 4.62, 2.8, .63, .192)
def sign(f, d, u, y, c, w, h):
    with FACE[f](E, d): E.box(u, y, .1, w + .08, h + .07, .03, 'dwood', bevel=.006); pic(E, c, u, y, w, h, .118)
sign('track', WF, 8.85, F + 3.18, 'cantina', 1.15, .41); sign('track', WF, -8.85, F + 3.18, 'espera', 1.5, .283); sign('track', CF, -QM, F + 3.55, 'equipajes', 1.9, .359); sign('track', CF, QM, F + 3.55, 'correos', 1.9, .359); sign('street', CB, QM, F + 3.6, 'equipajes', 2.1, .397); sign('street', CB, -QM, F + 3.6, 'correos', 2.1, .397); sign('track', CF, 0, F + 3.86, 'salida', 1.4, .265)
for u, c in ((-9.9 + .05, 'cartel_mar'), (9.9, 'cartel_galicia'), (-7.88, 'cartel_sierra'), (7.88, 'cartel_bosque')): poster('track', WF, u, F + 1.72, .6, c)
for u, c in ((-12.95, 'cartel_bosque'), (12.95, 'cartel_mar'), (-19.8, 'cartel_galicia'), (19.8, 'cartel_sierra')): poster('track', CF, u, F + 1.72, .62, c)
with FACE['track'](E, CF): E.box(3.3, F + 1.75, .03, .66, .92, .04, 'dwood', bevel=.008); pic(E, 'tarifas', 3.3, F + 1.75, .6, .857, .052); E.box(-3.3, F + 1.75, .03, .66, .92, .04, 'dwood', bevel=.008); pic(E, 'mapa', -3.3, F + 1.75, .62, .517, .052)
for u, c in ((9.9, 'cartel_bosque'), (-7.88, 'cartel_mar'), (7.88, 'cartel_sierra'), (-9.9, 'cartel_galicia')): poster('street', WB, u, F + 1.72, .6, c)
# ───────────── Depósito de agua ─────────────
x, z = 25.0, -6.2; hb = 4.2; E.box(x, .2, z, 2.6, .4, 2.6, 'dstone', bevel=.03); E.box(x, .4 + (hb - .4) / 2, z, 2.3, hb - .4, 2.3, 'brick', bevel=0, off=(0, 0)); solid(x, z, 2.6, 2.6, 0, 6.2)
for sx in (-1, 1):
    for sz in (-1, 1): [E.box(x + sx * (1.17 - (.0 if i % 2 else .06)), .4 + (i + .5) * .29, z + sz * (1.17 - (.06 if i % 2 else 0)), .36 if i % 2 else .26, .28, .26 if i % 2 else .36, 'granite', bevel=.014) for i in range(13)]
E.box(x, hb + .06, z, 2.66, .14, 2.66, 'granite', bevel=.025); [E.box(x + (-1 + i * .4), hb + .2, z, .14, .16, 2.7, 'beam', bevel=.01) for i in range(6)]; E.box(x, hb + .3, z, 2.9, .05, 2.9, 'plank', bevel=0)
with E.at(x, 0, z + 1.15): surround(E, (0, .9, .02, 1.9, .3), sill=False); E.box(0, 1.0, .03, .9, 2.0, .05, 'green', bevel=0); [E.box(-.36 + i * .18, 1.1, .06, .165, 2.0, .02, 'green', bevel=0) for i in range(5)]; [E.box(-.05, y, .075, .75, .05, .012, 'black', bevel=0) for y in (.5, 1.7)]; E.prism(arch(0, .9, 1.9, 1.9, .3)[2:], .05, 'green')
with E.at(x, 0, z, ry=-pi / 2), E.at(0, 0, 1.15): o = (0, .7, 1.5, 2.3, .25); surround(E, o); E.prism(arch(*o), .02, 'black', z0=-.01); window(E, o, z=.02, glass=False)
y0 = hb + .33; E.lathe([(0, 0), (1.3, 0), (1.3, 1.75), (1.35, 1.75), (1.35, 1.82), (1.3, 1.82)], 'ig', 32, 'Y', (x, y0, z), crease=30); [E.ring(x, y0 + q, z, 1.31, .018, 'ig', 'Y', 32, 4) for q in (.05, .6, 1.18)]
for q in (.12, .54, .66, 1.12, 1.24, 1.7): [E.rivet(x + 1.3 * math.cos(a), y0 + q, z + 1.3 * math.sin(a), .013, 'ig', (0, -a, -pi / 2), 4) for a in (2 * pi * k / 36 for k in range(36))]
E.lathe([(1.48, 1.8), (0, 2.42)], 'zinc', 20, 'Y', (x, y0, z), crease=5); E.lathe([(.06, 0), (.08, .1), (0, .26)], 'zinc', 10, 'Y', (x, y0 + 2.4, z)); E.box(x - .55, y0 + .95, z + 1.21, .16, 1.5, .03, 'white', bevel=0); [E.box(x - .55, y0 + .3 + i * .13, z + 1.232, .1 if i % 5 else .15, .012, .01, 'black', bevel=0) for i in range(11)]; E.box(x - .42, y0 + 1.1, z + 1.25, .06, .1, .03, 'red', bevel=0)
E.tube([(x + .2, y0, z + .9), (x + .2, y0 - .25, z + 1.32), (x + .2, 1.2, z + 1.32), (x + .2, .1, z + 1.4)], .07, 'ig', 10); [E.ring(x + .2, y, z + 1.32, .08, .02, 'iron', 'Y', 12, 5) for y in (1.3, 2.5)]
for s in (-1, 1): E.tube([(x - 1.42, .3, z + s * .2), (x - 1.42, y0 + 1.95, z + s * .2), (x - 1.15, y0 + 2.05, z + s * .2)], .016, 'iron', 5)
[E.tube([(x - 1.42, .6 + i * .3, z - .2), (x - 1.42, .6 + i * .3, z + .2)], .01, 'iron', 4, caps=False) for i in range(20)]

# ───────────── Plaza: escalinatas, marquesina de cristal, faroles ─────────────
def stairs(x, w, land, k=5, tread=.34):
    """Rellano a la altura F y k-1 peldaños hasta la calle. Devuelve la z final."""
    z = CB
    for i in range(k):
        y = F * (k - i) / k; z1 = CB - land - i * tread; ww = w + i * .5; n = max(2, round(ww / .8))
        for q in range(n): E.box(x - ww / 2 + (q + .5) * ww / n, y / 2, (z1 + CB) / 2, ww / n - .008, y, CB - z1, 'granite', bevel=.022)
        STEPS.append([x - ww / 2, x + ww / 2, z1, z, round(y, 3), round(y, 3)]); z = z1
    return z
STEPS = []; zf = stairs(0, 4.4, 1.6); stairs(QM, 2.6, 1.0, tread=.3)
for s in (-1, 1): E.box(s * 2.42, .6, -9.35, .36, 1.2, 1.9, 'dstone', bevel=.025); E.box(s * 2.42, 1.25, -9.35, .48, .12, 2.02, 'granite', bevel=.02); planter(E, s * 2.42, -10.0, 1.31, .22, .36, s=1.2, col=False); solid(s * 2.42, -9.35, .46, 2.0)
with FACE['street'](E, CB):
    y1, y0_, d, h_ = F + 4.12, F + 3.78, 1.7, 2.2; n_ = 9
    for k in range(n_): u = -h_ + k * 2 * h_ / (n_ - 1); E.tube([(u, y1, 0), (u, y0_, d)], .017, 'ig', 5)
    for v, y in ((0, y1), (d, y0_), (d * .5, (y1 + y0_) / 2)): E.box(0, y, v, 2 * h_ + .04, .06, .045, 'ig', bevel=0)
    GL.M = E.M; q = [V((-h_, y1 + .014, 0)), V((h_, y1 + .014, 0)), V((h_, y0_ + .014, d)), V((-h_, y0_ + .014, d))]; nn = V((0, d, y1 - y0_)).normalized(); GL.emit(q, [[0, 3, 2, 1]], [[(0, 0)] * 4], [[nn] * 4], 'glass')
    for s in (-1, 1): E.tube([(s * 2.1, F + 2.7, .05), (s * 2.1, F + 3.0, .1), (s * 2.1, F + 3.5, .6), (s * 2.1, y0_ - .02, d)], .024, 'ig', 6, smooth=3); E.tube([(s * 2.1, F + 3.45 + .15 * math.cos(b), .28 + .15 * math.sin(b)) for b in (2 * pi * i / 14 for i in range(14))], .013, 'ig', 5, closed=True)
    for i in range(28): sx_ = -h_ + (i + .5) * 2 * h_ / 28; E.prism([(sx_ - .076, y0_), (sx_ - .076, y0_ - .08), (sx_, y0_ - .17), (sx_ + .076, y0_ - .08), (sx_ + .076, y0_)], .012, 'ig', z0=d)
def walllamp(x, z, y): E.tube([(x, y + .38, z - .02), (x, y + .53, z - .2), (x, y + .43, z - .34), (x, y + .38, z - .36)], .016, 'ig', 6, smooth=2); lantern(x, y, z - .36, .95, 1.4)
for s in (-1, 1):
    walllamp(s * 3.27, CB, F + 2.75); lamppost(s * 5.4, -11.6, 0, 3.4, 1.8); bench(E, s * 7.9, -8.85, pi, 1.8, 0); bench(E, s * 9.9, -8.85, pi, 1.8, 0); planter(E, s * 6.4, -8.75, 0, .36, .56, s=1.7); planter(E, s * 11.5, -8.75, 0, .36, .56, s=1.7)
walllamp(QM - 1.5, CB, F + 2.6); walllamp(QM + 1.5, CB, F + 2.6); lamppost(14.2, -11.8, 0, 3.4, 1.8)
globe(E, LG, 0, F + 3.1, CB - .85, .14, w=1.4, drop=.5)
vine(E, (12.0, 0, WB - .13), 0, (0, 0, -1), (1, 0, 0), 4.2, 7, 420, 1.0); vine(E, (QX + .13, 0, -7.6), 0, (1, 0, 0), (0, 0, 1), 4.2, 7, 380, 1.1); vine(E, (26.17, .3, -5.8), 0, (1, 0, 0), (0, 0, 1), 3.8, 6, 320, 1.4); vine(E, (-11.9, 0, WB - .13), 0, (0, 0, -1), (1, 0, 0), 3.2, 5, 240, .8); vine(E, (-QX - .13, 0, -1.2), 0, (-1, 0, 0), (0, 0, -1), 3.6, 6, 300, 1.0)
for _ in range(110): x = R(2.9, 20.2) * random.choice((-1, 1)); weed(x, 0, (WB if CX < abs(x) < WX else CB) - .2, R(.08, .24))
for s in (-1, 1): [weed(s * (QX + .2), 0, R(CB, CF), R(.08, .22)) for _ in range(26)]; [weed(s * R(21, 31), 0, WF - .16, R(.08, .24)) for _ in range(26)]
for f, d, a, b, ops, top in walls:
    for i in range(int((b - a) / .8)): u = a + .4 + i * .8 + R(-.2, .2); onwall(f, d, random.choice((1, 0, 1, 0)), u, top - .55 - R(0, .15), R(.35, .7), R(.5, .95), i % 2, .006)
    for i in range(int((b - a) / 1.1)): u = a + .5 + i * 1.1 + R(-.2, .2); all(abs(u - o[0]) > o[1] / 2 + .35 for o in ops if o[2] <= F) and onwall(f, d, random.choice((4, 5, 6, 4)), u, F + .5 if f == 'track' else .55, R(.5, .9), R(.4, .9), i % 2, .08 if f == 'track' else .11)
    for o in ops:
        if o[2] > F: [onwall(f, d, 1 if q > 0 else 0, o[0] + q * o[1] * .42, o[2] - .42, .22, .6, q > 0, .006 if o[2] > F + 2 else .012) for q in (-1, 1)]
E.refine(1.0, .07, .2)
