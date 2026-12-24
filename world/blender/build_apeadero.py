"""Apeadero de madera del Viejo Oeste, igual en las seis paradas (el nombre lo pinta el juego). Origen en el borde de la vía, a ras de suelo:
+Z se aleja de la vía, andén a 0,54 m de z = 1,4 a 3,2 y refugio hasta 4,65.
   python3 build_apeadero.py [--draft]  → out/apeadero.glb, out/estacion_apeadero_luz.png"""
import os, sys
_d = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(_d, 'build_estacion.py')).read(); exec(compile(_s[:_s.index('# ───────────── Huecos')], 'build_estacion.py', 'exec')); exec(compile(open(os.path.join(_d, 'horneado.py')).read(), 'horneado.py', 'exec'))
exec(compile(open(os.path.join(_d, 'estacion_piezas.py')).read(), 'estacion_piezas.py', 'exec'))
random.seed(21); T_.update({'mostaza': ('pwood', '#c79a52'), 'teja2': ('beam', '#a08a74'), 'pardo': ('pwood', '#5b3423'), 'marfil': ('pwood', '#efe3c6')}); UV.update({k: UV[T_[k][0]] for k in ('mostaza', 'teja2', 'pardo', 'marfil')}); GR = GR + ('mostaza', 'teja2', 'pardo', 'marfil')
E = kit('apeadero'); GL, LG = kit('lunas'), kit('lamparas'); I = N = E; Y = .54

# ── andén: muro de piedra, bordillo, tablas y peldaños
for i in range(20): x = -7 + (i + .5) * .7; E.box(x, .1, 1.62, .69, .2, .4, 'dstone', bevel=.02); E.box(x + R(-.02, .02), .3, 1.6, .68, .2, .36, 'granite', bevel=.022)
for i in range(12): x = -7 + (i + .5) * 14 / 12; E.box(x, Y - .06, 1.56, 14 / 12 - .012, .15, .36, 'granite', bevel=.022)
E.box(0, Y + .0165, 1.66, 13.9, .002, .07, 'linea', bevel=0)
n = 78
for i in range(n): w = 14 / n; x = -7 + (i + .5) * w; deep = 4.62 if abs(x) < 3.12 else 3.22; E.box(x, Y - .02 + R(-.003, .003), (1.75 + deep) / 2 + R(-.008, .008), w - .012, .045, deep - 1.75, 'plank', bevel=.006, rot=(0, 0, R(-.006, .006)), grain=2)
for z in (1.9, 2.6, 3.1): E.box(0, Y - .12, z, 13.9, .14, .1, 'beam', bevel=0)
for z in (3.8, 4.5): E.box(0, Y - .12, z, 6.2, .14, .1, 'beam', bevel=0)
for i in range(11): x = -6.8 + i * 1.36; E.box(x, Y / 2 - .1, 3.14, .16, Y - .1, .16, 'beam', bevel=.012); E.box(x, .03, 3.14, .3, .1, .3, 'dstone', bevel=.02)
for x in (-3, -1, 1, 3): E.box(x, Y / 2 - .1, 4.52, .16, Y - .1, .16, 'beam', bevel=.012); E.box(x, .03, 4.52, .3, .1, .3, 'dstone', bevel=.02)
for s in (-1, 1):
    for x, y in ((7.2, .36), (7.57, .18)): [E.box(s * (x + q * .09), y - .02, 2.35, .17, .035, 1.62, 'plank', bevel=.006, grain=2) for q in (-1, 1)]; [E.box(s * x, (y - .04) / 2, z, .36, y - .04, .05, 'beam', bevel=0) for z in (1.62, 2.35, 3.08)]
    for k, (z, y) in enumerate(((3.4, .36), (3.68, .18))): [E.box(s * 3.58, y - .02, z + q * .07, 1.0, .035, .13, 'plank', bevel=.006) for q in (-1, 1)]
    for q in (-1, 1): E.prism([(-3.2, .0), (-3.2, .5), (-3.32, .5), (-3.85, .1), (-3.85, 0)], .04, 'beam', z0=0) if 0 else [E.box(s * 3.58 + q * .46, (y - .04) / 2, z, .05, y - .04, .28, 'beam', bevel=0) for z, y in ((3.4, .36), (3.68, .18))]

# ── refugio: pies derechos, tablazón con tapajuntas, ventana, tejado a dos aguas de tablilla
ZR, YR, ZF, YF_, ZK = 3.3, 4.02, 1.72, 3.2, 4.96; XR = 3.55; aF = math.atan2(YR - YF_, ZR - ZF); aB = math.atan2(YR - 3.13, ZK - ZR)
def post(x, z, h, mat='pardo'):
    E.box(x, Y + .14, z, .17, .28, .17, mat, bevel=.012); E.box(x, Y + .3, z, .2, .04, .2, 'marfil', bevel=.008); E.box(x, Y + .3 + (h - .62) / 2, z, .12, h - .62, .12, mat, bevel=.022); E.box(x, Y + h - .3, z, .17, .035, .17, 'marfil', bevel=.008); E.box(x, Y + h - .14, z, .14, .3, .14, mat, bevel=.012)
for x in (-3.02, -1.0, 1.0, 3.02): post(x, 2.92, 2.62)
E.box(0, Y + 2.68, 2.92, 6.5, .17, .15, 'pardo', bevel=.014)
for x in (-3.02, -1.0, 1.0, 3.02):       # ménsulas recortadas
    E.tube([(x, Y + 1.98, 2.85), (x, Y + 2.1, 2.6), (x, Y + 2.42, 2.12), (x, Y + 2.58, 1.86)], .035, 'pardo', 6, smooth=3); E.box(x, Y + 2.63, 2.3, .09, .1, 1.24, 'pardo', bevel=.01)
    for d in (-1, 1):
        if abs(x + d * .4) < 3.1: E.tube([(x + d * .06, Y + 2.2, 2.92), (x + d * .16, Y + 2.42, 2.92), (x + d * .42, Y + 2.6, 2.92)], .028, 'pardo', 6, smooth=2)
hb = 3.32 - Y       # altura del muro de atrás
win = (0, 1.3, Y + .95, Y + 1.85, 0)
def boards(K, u0, u1, y0, top, z, mat, hole=None, w=.21):
    n = round((u1 - u0) / w); w = (u1 - u0) / n
    for i in range(n):
        u = u0 + (i + .5) * w; t = top(u); parts = [(y0, t)]
        if hole and abs(u - hole[0]) < hole[1] / 2 + .01: parts = [(y0, hole[2]), (hole[3], t)]
        for a, b in parts: K.box(u, (a + b) / 2, z, w - .004, b - a, .028, mat, bevel=0)
        if i:
            for a, b in ([(y0, hole[2]), (hole[3], top(u - w / 2))] if hole and abs(u - w / 2 - hole[0]) < hole[1] / 2 - .02 else [(y0, top(u - w / 2))]):
                for s in (-1, 1): K.box(u - w / 2, (a + b) / 2, z + s * .02, .045, b - a, .016, mat, bevel=.004)
boards(E, -3.04, 3.04, Y, lambda u: 3.3, 4.58, 'mostaza', (0, 1.3, Y + .95, Y + 1.85))
for s in (-1, 1):
    with E.at(s * 3.02, 0, 0, ry=pi / 2): boards(E, -4.56, -2.98, Y, lambda u: min(YF_ + (-u - ZF) * math.tan(aF), 3.13 + (ZK + u) * math.tan(aB)) - .12, 0, 'mostaza')
    E.box(s * 3.02, Y + .1, 3.76, .07, .2, 1.6, 'pardo', bevel=.01); E.box(s * 3.02, Y + .98, 3.76, .09, .06, 1.62, 'pardo', bevel=.01); [E.box(s * 3.02, (Y + 3.3) / 2, z, .12, 3.3 - Y, .12, 'pardo', bevel=.014) for z in (4.56,)]
    # frontón: triángulo de tabla sobre la viga, guardamalletas recortadas y remate
    with E.at(s * (XR - .3), 0, 0, ry=s * pi / 2):
        P = lambda z: -s * z * 1.0
        E.prism([(P(1.95), 3.26), (P(4.72), 3.2), (P(ZR), YR - .1)][::1 if s < 0 else -1], .03, 'mostaza', z0=0)
        E.lathe([(.17, -.02), (.21, -.02), (.21, .05), (.17, .05)], 'marfil', 20, 'Z', (P(ZR), 3.58, .02)); E.cyl(P(ZR), 3.58, .02, .17, .03, 'black', 'Z', 20); [E.box(P(ZR) , 3.58, .05, .34, .022, .02, 'marfil', rot=(0, 0, a), bevel=0) for a in (pi / 4, -pi / 4)]
    for z0, y0, a in ((ZF, YF_, aF), (ZK, 3.13, aB)):
        d = 1 if z0 < ZR else -1; L = math.hypot(ZR - z0, YR - y0); m = 9
        for i in range(m):
            t = (i + .5) / m; z, y = z0 + (ZR - z0) * t, y0 + (YR - y0) * t
            E.box(s * XR, y - .05, z, .035, .15, L / m + .004, 'marfil', rot=(-d * a, 0, 0), bevel=0)
            E.lathe([(0, -.018), (.062, -.018), (.062, .018), (0, .018)], 'marfil', 12, 'X', (s * XR, y - .135, z + d * .02))
    E.lathe([(.03, -.34), (.045, -.3), (.02, -.22), (.045, -.12), (.05, 0), (.05, .12), (.02, .18), (.055, .27), (.02, .36), (0, .42)], 'marfil', 10, 'Y', (s * XR, YR, ZR))
# tablillas del tejado, hilada a hilada
for z0, y0, a, d in ((ZF, YF_, aF, 1), (ZK, 3.13, aB, -1)):
    L = math.hypot(ZR - z0, YR - y0); rows = round(L / .235); st = L / rows
    with E.at(0, y0, z0, ry=0 if d < 0 else pi), E.at(rx=a):       # sube hacia −z local
        E.box(0, .0, -L / 2, 2 * XR - .04, .03, L, 'plank', bevel=0)
        for j in range(rows):
            x = -XR - R(0, .08)
            while x < XR:
                w = R(.13, .24); x1 = min(x + w, XR + .02); x0 = max(x, -XR - .02)
                if x1 - x0 > .04: E.box((x0 + x1) / 2, .042 + R(0, .008), -(j + .5) * st + R(0, .02), x1 - x0 - .006, .018, st * 1.35, 'teja2', rot=(.055, R(-.012, .012), 0), bevel=0, hide=(1, -1))
                x += w
    for x in (-3.0, -2, -1.0, 0, 1.0, 2, 3.0): t = .5; E.box(x, y0 + (YR - y0) / 2 - .075, z0 + (ZR - z0) / 2, .07, .1, L - .06, 'pardo', rot=(-d * a, 0, 0), bevel=0)
E.box(0, YR + .035, ZR, 2 * XR + .06, .05, .2, 'pardo', bevel=.012); E.box(0, YR + .075, ZR, 2 * XR + .02, .04, .07, 'pardo', bevel=.012)
# guardamalleta del alero: tabla corrida con recortes redondos y calados, como la hacían con la sierra de cinta
def picket(x, y, z, w, h, mat):
    n = 7; P = [(x - w / 2, y), (x - w / 2, y - h + w / 2)] + [(x - w / 2 * math.cos(pi * i / n), y - h + w / 2 - w / 2 * math.sin(pi * i / n)) for i in range(1, n)] + [(x + w / 2, y - h + w / 2), (x + w / 2, y)]; hc = [(x + .022 * math.cos(2 * pi * i / 8), y - h * .56 + .022 * math.sin(2 * pi * i / 8)) for i in range(8)]
    E.prism(P, .022, mat, holes=[hc], z0=z - .011)
m = 48; w = 2 * XR / m
for i in range(m): picket(-XR + (i + .5) * w, YF_ - .02, ZF - .015, w - .003, .235 if i % 2 else .19, 'marfil')
E.box(0, YF_ - .005, ZF - .03, 2 * XR + .02, .085, .03, 'pardo', bevel=.008); m = 40
# canalón y bajante a un tonel
E.lathe([(.055, -XR), (.055, XR)], 'zinc', 8, 'X', (0, 3.06, ZK + .05), arc=(pi, 2 * pi)); E.lathe([(.048, XR), (.048, -XR)], 'zinc', 8, 'X', (0, 3.06, ZK + .05), arc=(pi, 2 * pi)) if 0 else None; [E.box(x, 3.04, ZK + .02, .03, .13, .1, 'black', bevel=0) for x in (-3, -1, 1, 3)]
E.tube([(3.3, 3.02, ZK + .05), (3.3, 2.86, ZK + .02), (3.36, 2.6, 4.74), (3.36, 1.15, 4.74), (3.36, 1.02, 4.86)], .035, 'zinc', 8, smooth=1)
E.lathe([(0, 0), (.25, 0), (.27, .03), (.32, .28), (.335, .45), (.32, .62), (.27, .87), (.25, .9), (.235, .9), (.235, .8), (0, .8)], 'plank', 18, 'Y', (3.4, 0, 4.98)); [E.ring(3.4, q, 4.98, r, .012, 'iron', 'Y', 18, 4) for q, r in ((.08, .285), (.25, .318), (.65, .318), (.82, .285))]
# ventana de atrás
E.prism(rect(-.7, Y + .9, .7, Y + 1.9), .06, 'marfil', holes=[rect(-.6, Y + 1.0, .6, Y + 1.8)], z0=4.55, bevel=.008); E.box(0, Y + 1.4, 4.58, .045, .8, .04, 'marfil', bevel=0); [E.box(q * .3, Y + 1.4, 4.58, .02, .8, .03, 'marfil', bevel=0) for q in (-1, 1)]; E.box(0, Y + 1.4, 4.58, 1.2, .022, .03, 'marfil', bevel=0); E.box(0, Y + .88, 4.52, 1.5, .04, .16, 'pardo', bevel=.01); GL.box(0, Y + 1.4, 4.58, 1.2, .8, .006, 'luna', bevel=0)
# bancos, horario, carteles, reloj, farol
for s in (-1, 1): bench(E, s * 1.62, 4.2, pi, 1.7, Y, 'lwood', 'black', False)
with E.at(0, 0, 4.545, ry=pi): framed(E, 'horario', 1.72, Y + 1.72, 1.15, .7, 0, 'dwood', .045); framed(E, 'cartel_sierra', -1.25, Y + 1.72, .5, .73, 0, 'dwood', .04); framed(E, 'cartel_mar', -2.1, Y + 1.72, .5, .73, 0, 'dwood', .04); framed(E, 'tarifas', 2.68, Y + 1.7, .38, .54, 0, 'dwood', .035)
with E.at(0, Y + 2.3, 4.55, ry=pi): E.lathe([(.2, 0), (.27, 0), (.27, .04), (.24, .075), (.21, .07), (.2, .03)], 'dwood', 32, 'Z', crease=30); pic(E, 'reloj', 0, 0, .42, .42, .028); E.ring(0, 0, .045, .205, .009, 'brass', 'Z', 32, 5); E.prism([(-.09, -.24), (.09, -.24), (.05, -.38), (0, -.42), (-.05, -.38)], .05, 'dwood', z0=0, bevel=.008)
E.tube([(0, 3.86, 3.3), (0, 3.42, 3.3)], .007, 'black', 5); lantern(0, 3.02, 3.3, .8, 1.1, 'black')
for x in (-6.72, 6.72): lamppost(x, 2.95, Y, 2.7, 1.5); E.box(x, Y - .01, 2.95, .4, .03, .4, 'dstone', bevel=.01)
# rótulos del nombre: dos en postes y uno largo en la viga (la tabla la pone el juego)
for s in (-1, 1):
    x = s * 5.25; [(E.box(x + q * 1.1, Y + 1.12, 3.0, .11, 2.24, .11, 'pardo', bevel=.014), E.prism([(-.08, 0), (.08, 0), (0, .09)], .16, 'marfil', z0=2.92) if 0 else E.lathe([(.09, 0), (.09, .03), (.03, .06), (.05, .11), (0, .15)], 'marfil', 10, 'Y', (x + q * 1.1, Y + 2.24, 3.0))) for q in (-1, 1)]
    E.box(x, Y + 1.74, 3.0, 2.1, .6, .05, 'dwood', bevel=.01); [E.box(x, Y + 1.74 + q * .29, 3.0, 2.12, .05, .09, 'marfil', bevel=.01) for q in (-1, 1)]; [E.box(x + q * 1.02, Y + 1.74, 3.0, .05, .6, .09, 'marfil', bevel=.01) for q in (-1, 1)]
    # jardinera al pie del rótulo
    E.box(x, Y + .17, 3.0, 1.85, .3, .3, 'pardo', bevel=.012); E.box(x, Y + .3, 3.0, 1.78, .02, .24, 'soil', bevel=0); [flower(E, x + q, Y + .3, 3.0, .9, 18) for q in (-.7, -.35, 0, .35, .7)]
    # valla de estacas
    [E.box(s * (5.0 + i * .14), Y + .4, 3.27, .075, .92, .02, 'marfil', bevel=.004) for i in range(15)]; [E.prism([(s * (5.0 + i * .14) - .0375, Y + .86), (s * (5.0 + i * .14) + .0375, Y + .86), (s * (5.0 + i * .14), Y + .92)], .02, 'marfil', z0=3.26) for i in range(15)]; [E.box(s * 5.98, Y + q, 3.29, 2.1, .06, .03, 'marfil', bevel=0) for q in (.18, .66)]
E.box(0, Y + 2.68, 2.83, 3.1, .42, .04, 'dwood', bevel=.008); [E.box(0, Y + 2.68 + q * .205, 2.82, 3.14, .04, .06, 'marfil', bevel=.008) for q in (-1, 1)]; [E.box(q * 1.55, Y + 2.68, 2.82, .04, .42, .06, 'marfil', bevel=.008) for q in (-1, 1)]
# equipaje que espera, escoba, cubo de incendios, saca de correo
trunk(E, 4.22, Y, 2.55, .72, .5, .44, .08, 'bluec'); suitcase(E, 4.22, Y + .5, 2.55, .52, .17, .34, -.12); suitcase(E, 2.55, Y, 4.2, .5, .38, .18, .2, 'redc') if 0 else None
E.tube([(2.9, Y + 1.35, 4.5), (2.82, Y + .3, 4.42)], .012, 'lwood', 5); E.lathe([(.02, .3), (.03, .2), (.1, .02), (.11, 0)], 'yellow', 8, 'Y', (2.81, Y, 4.4))
E.box(-2.93, Y + 1.5, 3.3, .04, .05, .3, 'pardo', bevel=0); E.tube([(-2.9, Y + 1.46, 3.3), (-2.87, Y + 1.42, 3.3)], .008, 'iron', 4); E.lathe([(.075, 0), (.11, .22), (.115, .23), (.105, .23), (.07, .02), (0, .02)], 'red', 12, 'Y', (-2.86, Y + 1.08, 3.3)); E.tube([(-2.86, Y + 1.31, 3.2), (-2.86, Y + 1.42, 3.3), (-2.86, Y + 1.31, 3.4)], .005, 'iron', 4, smooth=2)
with E.at(-2.75, Y, 4.2, s=(.8, .8, .8)): E.lathe([(0, 0), (.2, .02), (.26, .14), (.25, .34), (.19, .52), (.07, .6), (.05, .64), (.09, .72), (.03, .74), (0, .73)], 'cloth', 14, 'Y', crease=80); E.ring(0, .62, 0, .055, .012, 'beam', 'Y', 10, 4)
# campana de aviso en el pie derecho y leñera al costado
E.tube([(1.0, Y + 2.0, 2.86), (1.0, Y + 2.08, 2.6), (1.0, Y + 2.0, 2.58)], .014, 'black', 5); E.lathe([(.1, 0), (.09, .02), (.065, .07), (.05, .14), (.03, .18), (0, .185)], 'brass', 14, 'Y', (1.0, Y + 1.8, 2.58)); E.ball(1.0, Y + 1.8, 2.58, .02, 'black', 8, 5); E.tube([(1.0, Y + 1.8, 2.58), (1.0, Y + 1.5, 2.58)], .005, 'cloth', 4)
for j in range(5):
    for i in range(7 - j % 2): E.cyl(-3.42, .1 + j * .145, 4.0 + (i + .5 * (j % 2)) * .16, .075, .55, 'beam', 'X', 7)
[E.box(-3.42, .42, z, .5, .84, .06, 'beam', bevel=0) for z in (3.88, 5.06)]
# semáforo de brazo con mástil de celosía y escala
x, z = 9.2, 1.9; [E.box(x + a * .12, 2.6, z + b * .12, .03, 5.2, .03, 'white', bevel=0) for a in (-1, 1) for b in (-1, 1)]; E.box(x, .1, z, .5, .24, .5, 'dstone', bevel=.02)
for k in range(16): y = .2 + k * .31; g = k % 2; [E.tube([(x + a * .12, y, z - .12 if g else z + .12), (x + a * .12, y + .31, z + .12 if g else z - .12)], .007, 'white', 4, caps=False) for a in (-1, 1)]; [E.tube([(x - .12 if g else x + .12, y, z + b * .12), (x + .12 if g else x - .12, y + .31, z + b * .12)], .007, 'white', 4, caps=False) for b in (-1, 1)]
E.box(x, 5.22, z, .32, .05, .32, 'black', bevel=0); E.lathe([(.05, 0), (.08, .06), (.02, .14), (0, .3)], 'red', 10, 'Y', (x, 5.24, z)); [E.tube([(x + q * .14, .3, z + .2), (x + q * .14, 5.0, z + .2)], .012, 'iron', 5) for q in (-1, 1)]; [E.tube([(x - .14, .5 + k * .3, z + .2), (x + .14, .5 + k * .3, z + .2)], .009, 'iron', 4, caps=False) for k in range(15)]
E.prism([(x + .1, 4.62), (x + 1.25, 4.68), (x + 1.25, 4.98), (x + .1, 4.84)], .028, 'red', z0=z - .2); E.box(x + 1.05, 4.81, z - .186, .11, .27, .034, 'white', bevel=0); E.cyl(x, 4.72, z - .19, .07, .1, 'black', 'Z', 10); E.box(x - .24, 4.72, z - .18, .24, .34, .02, 'black', bevel=0); LG.M = E.M; LG.cyl(x - .24, 4.8, z - .2, .055, .012, 'glow', 'Z', 12); E.tube([(x + .16, 4.68, z - .16), (x + .16, 1.1, z - .16)], .006, 'iron', 4)
for _ in range(46): xx = R(-7.4, 7.4); weed(xx, 0, 3.34 if abs(xx) > 3.3 else 4.78, R(.08, .24))

CUR = 'ext'; E.refine(.9, .07, .2); print('tris', E.tris(), GL.tris(), LG.tris(), flush=True); O = {k.name: k.to_object() for k in (E, GL, LG)}
LL = None if DRAFT else bake_all({'apeadero': ['apeadero']}, [], ('lunas', 'lamparas'), (), 1024, (48, 48, 40))
color_and_light('apeadero', E, LL['apeadero'] if LL else None); export(os.path.join(HERE, 'out', 'apeadero.glb'), list(O)); print('FIN')
