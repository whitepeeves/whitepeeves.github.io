# Detalles de vida en andenes, fachadas y plaza. Va al final para no mover los índices de las colisiones. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
random.seed(77); EXT, E = E, N       # lo del andén va al objeto «nave»
def bicycle(K, x, y, z, ry=0, lean=.12, mat='black'):
    with K.at(x, y, z, ry=ry, rx=lean):
        r = .34; a, b = -.52, .52
        for u in (a, b): K.ring(u, r, 0, r, .017, 'black', 'Z', 26, 6); K.ring(u, r, 0, r - .022, .007, 'steel', 'Z', 26, 4); K.cyl(u, r, 0, .022, .1, 'steel', 'Z', 8); [K.tube([(u + .02 * math.cos(q + .6), r + .02 * math.sin(q + .6), .02 * (-1) ** k), (u + (r - .02) * math.cos(q), r + (r - .02) * math.sin(q), 0)], .0017, 'steel', 3, caps=False) for k, q in enumerate(2 * pi * i / 18 for i in range(18))]
        for p, q, w in (((-.06, .3), (-.2, .86), .015), ((-.06, .3), (.38, .8), .017), ((-.19, .8), (.36, .84), .015), ((a, r), (-.06, .3), .01), ((a, r), (-.185, .78), .009), ((.4, .74), (.36, .98), .017)): K.tube([(*p, 0), (*q, 0)], w, mat, 7)
        K.tube([(.39, .76, 0), (.42, .66, 0), (.5, .42, 0), (b, r, 0)], .013, mat, 6, smooth=2); K.tube([(.3, 1.02, -.26), (.36, 1.05, -.2), (.4, 1.0, 0), (.36, 1.05, .2), (.3, 1.02, .26)], .011, 'steel', 6, smooth=2); [K.tube([(.32, 1.03, s * .24), (.22, 1.0, s * .27)], .016, 'leather', 6) for s in (-1, 1)]
        K.lathe([(0, .0), (.05, .01), (.09, .045), (.07, .07), (0, .08)], 'leather', 12, 'Y', (-.21, .87, 0)); K.cyl(-.06, .3, 0, .09, .008, 'steel', 'Z', 18); K.tube([(-.06, .3, .03), (.04, .16, .06)], .009, 'steel', 5); K.tube([(-.06, .3, -.03), (-.16, .44, -.06)], .009, 'steel', 5); K.box(.04, .16, .1, .09, .02, .07, 'black', bevel=0); K.box(-.16, .44, -.1, .09, .02, .07, 'black', bevel=0)
        K.tube([(-.06, .385, .012), (a, r + .035, .012)], .004, 'iron', 3); K.tube([(-.06, .215, .012), (a, r - .035, .012)], .004, 'iron', 3)
        for u in (a, b): K.tube([(u + (r + .03) * math.cos(q), r + (r + .03) * math.sin(q), 0) for q in (pi * (.12 + .8 * i / 10) for i in range(11))], .014, mat, 5)
        K.lathe([(.03, 0), (.045, .03), (.05, .09), (.0, .09)], 'brass', 10, 'X', (.44, .88, 0)); K.box(-.56, .74, 0, .3, .012, .14, 'iron', bevel=0); K.box(-.56, .82, 0, .32, .16, .24, 'lwood', bevel=.02)
def basketplant(K, x, y, z, s=1.0):
    [K.tube([(x + .17 * s * math.cos(q), y, z + .17 * s * math.sin(q)), (x, y + .34 * s, z)], .004, 'ig', 4, caps=False) for q in (0, 2.09, 4.19)]; K.lathe([(0, -.17 * s), (.1 * s, -.14 * s), (.17 * s, -.04 * s), (.185 * s, .01), (.16 * s, .01), (0, 0)], 'soil', 12, 'Y', (x, y, z)); flower(K, x, y - .02, z, .95 * s, 26)
# cestas de flores colgadas de las columnas del andén 1
for i, x in enumerate(XS[1:-1]):
    for s in (-1, 1): E.tube([(x + s * .06, F + 2.62, ZA), (x + s * .26, F + 2.78, ZA), (x + s * .46, F + 2.74, ZA), (x + s * .48, F + 2.68, ZA)], .012, 'ig', 5, smooth=2); basketplant(E, x + s * .48, F + 2.34, ZA)
# pizarra de llegadas en caballete y báscula de equipajes
def easel(x, z, ry):
    with E.at(x, F, z, ry=ry):
        for s in (-1, 1): E.box(s * .72, .98, .0, .055, 1.98, .055, 'dwood', rot=(-.1 * 0, 0, 0), bevel=.008); E.tube([(s * .72, 1.7, -.02), (s * .72, .02, -.5)], .02, 'dwood', 5)
        E.box(0, 1.98, 0, 1.6, .09, .08, 'dwood', bevel=.015); E.box(0, .62, .01, 1.5, .06, .07, 'dwood', bevel=.01); framed(E, 'horario', 0, 1.3, 1.36, .83, .028, 'dwood', .045); E.box(0, 1.3, -.005, 1.42, .92, .02, 'beam', bevel=0); E.tube([(-.72, .3, -.4), (.72, .3, -.4)], .012, 'dwood', 5)
    solid(x, z, 1.6, .5, ry)
easel(-14.2, 5.0, .35); easel(14.6, 5.1, -.3)
with E.at(-22.6, F, .45): E.box(0, .06, 0, .95, .12, .75, 'black', bevel=.02); E.box(0, .135, .02, .86, .03, .64, 'plank', bevel=0); E.lathe([(.11, .12), (.08, .2), (.06, .9), (.08, 1.1), (.05, 1.16)], 'ig', 12, 'Y', (0, 0, -.3)); E.box(.0, 1.2, -.28, .8, .05, .05, 'brass', bevel=.008); E.lathe([(.055, 0), (.055, .1)], 'brass', 12, 'X', (-.26, 1.13, -.28)); E.tube([(.36, 1.2, -.28), (.36, .95, -.28)], .006, 'iron', 4); E.lathe([(.06, 0), (.06, .025), (.02, .03)], 'black', 12, 'Y', (.36, .92, -.28)); E.lathe([(.06, 0), (.06, .025), (.02, .03)], 'black', 12, 'Y', (.36, .95, -.28))
solid(-22.6, .45, .95, .78); suitcase(E, -22.6, F + .15, .48, .62, .42, .2, .1); suitcase(E, -22.62, F + .57, .47, .5, .16, .34, -.12, 'bluec')
# puesto del limpiabotas, junto a la sala de espera
with E.at(-14.9, F, -.02):
    E.box(0, .2, .28, 1.0, .4, .95, 'mwood', bevel=.02); E.box(0, .42, .28, 1.08, .04, 1.02, 'dwood', bevel=.012); [E.box(q * .5, .2, .28, .02, .28, .7, 'dwood', bevel=.01) for q in (-1, 1)]; E.box(0, .85, .12, .66, .1, .56, 'redc', bevel=.03); E.box(0, .63, .12, .7, .38, .56, 'dwood', bevel=.015); E.box(0, 1.24, -.13, .7, .72, .09, 'redc', bevel=.03, rot=(-.08, 0, 0)); E.box(0, 1.63, -.17, .78, .07, .1, 'dwood', bevel=.02)
    for q in (-1, 1): E.box(q * .37, 1.08, .1, .07, .05, .52, 'dwood', bevel=.015); E.tube([(q * .37, .86, .33), (q * .37, 1.06, .33)], .02, 'dwood', 6); E.lathe([(.05, .0), (.03, .03), (.025, .16), (.05, .19)], 'brass', 10, 'Y', (q * .15, .44, .62)); E.box(q * .15, .645, .64, .09, .03, .27, 'brass', bevel=.01, rot=(.28, 0, 0))
    for i, c in enumerate(('black', 'mwood', 'red')): E.lathe([(0, 0), (.035, 0), (.035, .03), (0, .03)], c, 10, 'Y', (-.36 + i * .085, .44, .66))
    E.box(.36, .47, .62, .16, .05, .06, 'lwood', bevel=.01); E.box(.36, .44, .62, .15, .025, .05, 'black', bevel=0)
solid(-14.9, .28, 1.08, 1.05)
# palancas de agujas y señales, con sus cables, en la punta del andén
with E.at(26.4, F, 6.55):
    E.box(0, .1, 0, 1.9, .2, .62, 'black', bevel=.02); E.box(0, .215, 0, 1.94, .03, .66, 'iron', bevel=0)
    for i, c in enumerate(('red', 'red', 'blue', 'black', 'yellow', 'red', 'white')):
        u = -.75 + i * .25; t = (.32 if i in (1, 4) else -.3); E.box(u, .24, 0, .08, .05, .5, 'black', bevel=.01); E.tube([(u, .22, 0), (u, 1.28, t)], .016, c, 6); E.tube([(u, 1.28, t), (u, 1.46, t * 1.17)], .02, 'steel', 6); E.tube([(u + .03, 1.12, t * .88), (u + .035, 1.36, t * 1.12)], .006, 'steel', 4); E.box(u, .74, t * .5 + .02, .07, .1, .008, 'brass', bevel=0)
solid(26.4, 6.55, 1.95, .7)
# extintores de época: cubos, pala y manguera
with FACE['track'](E, WF):
    E.box(-5.92, F + 1.62, .05, .56, .56, .1, 'red', bevel=.012); E.ring(-5.92, F + 1.62, .12, .2, .035, 'cloth', 'Z', 24, 7); E.ring(-5.92, F + 1.62, .135, .135, .032, 'cloth', 'Z', 20, 7); E.cyl(-5.92, F + 1.62, .13, .05, .08, 'brass', 'Z', 10); E.tube([(-5.76, F + 1.47, .14), (-5.72, F + 1.28, .13), (-5.73, F + 1.2, .12)], .024, 'brass', 6, smooth=2)
    E.box(-11.88, F + 1.86, .03, .5, .05, .03, 'dwood', bevel=0); [E.tube([(-12.06 + k * .17, F + 1.83, .05), (-12.06 + k * .17, F + .55, .06)], .013, 'lwood', 6) for k in range(3)]; E.prism([(-12.15, F + .55), (-11.97, F + .55), (-11.98, F + .28), (-12.06, F + .22), (-12.14, F + .28)], .012, 'iron', z0=.055); E.box(-11.89, F + .5, .06, .3, .05, .06, 'dwood', bevel=0); [E.box(-12.01 + k * .03, F + .42, .06, .02, .13, .05, 'yellow', bevel=0) for k in range(9)]; E.lathe([(.02, .32), (.03, .2), (.11, .02), (.12, 0)], 'lwood', 10, 'Y', (-11.72, F + .25, .09))
# bajantes con cazoleta en las esquinas del andén
for s in (-1, 1):
    x, z = s * (WX + .22), CF + .07; E.lathe([(.05, 0), (.11, .06), (.11, .2), (.07, .22)], 'zinc', 4, 'Y', (x, F + 3.5, z), rot=(0, pi / 4, 0)); E.tube([(x, F + 3.52, z), (x, F + .3, z), (x, F + .12, z + .1)], .042, 'zinc', 8); [E.box(x, F + y, z - .03, .13, .035, .1, 'black', bevel=0) for y in (.9, 2.1, 3.2)]
# equipaje de gente que ha ido a tomar algo, paraguas y una jaula con su canario
suitcase(E, 10.6, F, 2.48, .66, .46, .2, .1); suitcase(E, 10.6, F + .46, 2.48, .5, .15, .34, -.1, 'redc'); E.lathe([(0, 0), (.16, 0), (.165, .02), (.165, .17), (.17, .17), (.17, .2), (0, .2)], 'cwood', 18, 'Y', (11.2, F, 2.55)); E.ring(11.2, F + .17, 2.55, .168, .006, 'redc', 'Y', 18, 4)
E.tube([(10.24, F + .01, 2.42), (10.2, F + .78, 2.36)], .012, 'dwood', 5); E.lathe([(.01, 0), (.03, .1), (.036, .4), (.016, .56)], 'black', 8, 'Y', (10.24, F + .05, 2.42), rot=(.07, 0, .05)); E.tube([(10.2, F + .78, 2.36), (10.2, F + .86, 2.35), (10.25, F + .88, 2.35), (10.27, F + .83, 2.35)], .011, 'dwood', 6, smooth=2); solid(10.75, 2.5, 1.25, .4)
def cage(K, x, y, z):
    K.lathe([(0, 0), (.17, 0), (.17, .03), (.16, .035)], 'brass', 18, 'Y', (x, y, z)); K.ring(x, y + .24, z, .16, .005, 'brass', 'Y', 18, 4); K.ring(x, y + .13, z, .16, .004, 'brass', 'Y', 18, 4)
    for i in range(18): q = 2 * pi * i / 18; K.tube([(x + .16 * math.cos(q), y + .03, z + .16 * math.sin(q)), (x + .16 * math.cos(q), y + .26, z + .16 * math.sin(q)), (x + .11 * math.cos(q), y + .36, z + .11 * math.sin(q)), (x, y + .41, z)], .0028, 'brass', 3, caps=False)
    K.ring(x, y + .45, z, .035, .005, 'brass', 'X', 12, 4); K.tube([(x - .15, y + .16, z), (x + .15, y + .16, z)], .005, 'lwood', 4); K.ball(x + .02, y + .195, z, .032, 'yellow', 10, 6, sy=1.05); K.ball(x + .035, y + .235, z, .02, 'yellow', 8, 5); K.lathe([(.005, 0), (0, .012)], 'red', 5, 'X', (x + .053, y + .234, z)); K.tube([(x - .005, y + .185, z), (x - .06, y + .165, z)], .008, 'yellow', 4)
cage(E, -20.0, F + .55 + .03, 2.62)
bicycle(E, 7.95, F, 3.02, .03, .13, 'green'); solid(7.95, 3.02, 1.7, .4)
# rejillas de desagüe, tapas de registro y farol de guardagujas
for x in (-26, -14, -2, 10, 22): E.box(x, F + .002, 6.1, .5, .006, .24, 'iron', bevel=0); [E.box(x - .21 + k * .06, F + .006, 6.1, .02, .004, .2, 'black', bevel=0) for k in range(8)]
for x, z in ((30.2, 6.9), (-30.2, 6.9)): E.lathe([(.09, 0), (.1, .02), (.09, .06), (.09, .26), (.1, .28), (.05, .34), (.05, .38), (0, .38)], 'red', 12, 'Y', (x, F, z)); LG.M = E.M; LG.cyl(x, F + .16, z + .09, .05, .02, 'glow', 'Z', 12); E.tube([(x - .08, F + .3, z), (x - .06, F + .48, z), (x + .06, F + .48, z), (x + .08, F + .3, z)], .006, 'iron', 4, smooth=2)
N.refine(1.3, .12, .2)
# ───────────── Plaza ─────────────
E = EXT
for s, x in ((1, 22.3), (-1, -17.6)):       # amarradero de caballos con su abrevadero
    z = -11.2
    if s > 0: pass
    for q in (-1.5, 0, 1.5): E.box(x + q, .55, z, .13, 1.1, .13, 'beam', bevel=.015); E.box(x + q, 1.12, z, .17, .05, .17, 'beam', bevel=.01); E.ring(x + q, .84, z + .09, .06, .009, 'iron', 'Z', 12, 5)
    E.cyl(x, .95, z, .055, 3.4, 'beam', 'X', 9); solid(x, z, 3.4, .22)
x, z = 22.3, -10.3; E.box(x, .1, z, 1.9, .1, .5, 'beam', bevel=.01); [E.box(x, .36, z + q * .3, 2.0, .44, .06, 'plank', bevel=.01) for q in (-1, 1)]; [E.box(x + q * .97, .36, z, .06, .44, .56, 'plank', bevel=.01) for q in (-1, 1)]; [E.box(x + q * .6, .36, z + p * .345, .05, .5, .03, 'iron', bevel=0) for q in (-1, 1) for p in (-1, 1)]; E.box(x, .5, z, 1.88, .01, .54, 'mirror', bevel=0)
E.lathe([(.09, 0), (.1, .04), (.055, .1), (.05, 1.0), (.075, 1.04), (.075, 1.12), (.03, 1.2), (0, 1.22)], 'ig', 12, 'Y', (x + 1.25, .0, z)); E.tube([(x + 1.25, .88, z), (x + 1.05, .9, z), (x + .92, .84, z), (x + .9, .72, z)], .025, 'ig', 7, smooth=2); E.tube([(x + 1.25, 1.12, z), (x + 1.5, 1.16, z), (x + 1.62, .82, z)], .014, 'ig', 6, smooth=2); solid(x + .15, z, 2.4, .66)
bicycle(E, -8.9, 0, -8.55, .04, .13, 'red') if 0 else bicycle(E, -13.6, 0, -8.42, pi + .03, .14, 'red'); solid(-13.6, -8.45, 1.7, .4)
for x, z in ((12.95, -8.62), (13.6, -8.66)): E.lathe([(0, 0), (.25, 0), (.27, .03), (.32, .28), (.335, .45), (.32, .62), (.27, .87), (.25, .9), (.235, .9), (.235, .87), (0, .87)], 'plank', 18, 'Y', (x, 0, z)); [E.ring(x, q, z, r, .012, 'iron', 'Y', 18, 4) for q, r in ((.08, .285), (.25, .318), (.65, .318), (.82, .285))]; round_(x, z, .34)
E = EXT
