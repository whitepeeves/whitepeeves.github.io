"""Coche de viajeros de 17 m con bojes e interior, y dos vagones de mercancías, a tamaño real. y = 0 en la cabeza del carril.
   python3 build_coches.py [--draft]  → out/coche.glb, out/mercancias.glb, out/estacion_{coche,mercancias}_luz.png"""
import os, sys
_d = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(_d, 'build_estacion.py')).read(); exec(compile(_s[:_s.index('# ───────────── Huecos')], 'build_estacion.py', 'exec')); exec(compile(open(os.path.join(_d, 'horneado.py')).read(), 'horneado.py', 'exec'))
exec(compile(open(os.path.join(_d, 'estacion_piezas.py')).read(), 'estacion_piezas.py', 'exec'))
random.seed(3); SANS_ = '/home/claude/fonts/oswald-500.ttf'; SERIF_ = '/home/claude/fonts/limelight-400.ttf'
T_.update({'maroon': ('pwood', '#6d2420'), 'crema': ('paint', '#d9c593'), 'olive': ('paint', '#4a5238'), 'rojoP': ('pwood', '#7d3a2a'), 'gris': ('paint', '#5d5f5e')}); UV.update({k: UV[T_[k][0]] for k in ('maroon', 'crema', 'olive', 'rojoP', 'gris')}); GR = GR + ('maroon', 'rojoP')
PARTS = {}
def new(n): k = Kit(n, M, UV, GR, T_); PARTS[n] = (k, (0, 0, 0)); return k
FL, HWD, EV, LB = 1.2, 1.45, 3.36, 7.35       # piso, media anchura, alero, media longitud de caja

def wheelset(name, x, r):
    K = Kit(name, M, UV, GR, T_); PARTS[name] = (K, (x, r, 0)); K.cyl(x, r, 0, .07, 2.05, 'iron', 'Z', 12)
    for s in (-1, 1):
        z = s * .834; K.lathe([(r - .1, -.066), (r + .028, -.066), (r + .028, -.036), (r, -.03), (r - .006, .062), (r - .055, .062), (r - .06, .02), (.12, .03), (.115, .075), (0, .075)] if s > 0 else [(0, -.075), (.115, -.075), (.12, -.03), (r - .06, -.02), (r - .055, -.062), (r - .006, -.062), (r, .03), (r + .028, .036), (r + .028, .066), (r - .1, .066)], 'iron', 30, 'Z', (x, r, z), crease=30); K.lathe([(r - .02, -.045), (r + .001, -.045), (r + .001, .045), (r - .02, .045)], 'steel', 30, 'Z', (x, r, z + s * .012))
        K.lathe([(0, -.0), (.12, 0), (r - .09, .006), (r - .09, -.012), (0, -.02)][::-1 if s > 0 else 1], 'iron', 24, 'Z', (x, r, z - s * .06)) if 0 else None
def bogie(name, px, wb=2.3, r=.47):
    K = Kit(name, M, UV, GR, T_); PARTS[name] = (K, (px, 0, 0))
    for s in (-1, 1):
        z = s * 1.0; K.prism([(px - wb / 2 - .42, .62), (px - wb / 2 + .28, .62), (px - .5, .44), (px + .5, .44), (px + wb / 2 - .28, .62), (px + wb / 2 + .42, .62), (px + wb / 2 + .42, .74), (px - wb / 2 - .42, .74)], .05, 'black', z0=z - .025, bevel=.008)
        for q in (-1, 1):
            x = px + q * wb / 2; K.box(x, r, z + s * .1, .24, .28, .2, 'black', bevel=.03); K.lathe([(0, .03), (.075, .03), (.085, 0)][::-1], 'iron', 12, 'Z', (x, r, z + s * .2), rot=(0, 0 if s > 0 else pi, 0)); [K.box(x + e * .17, .5, z + s * .04, .05, .34, .1, 'black', bevel=.006) for e in (-1, 1)]
            for i in range(6): K.box(x, .655 + i * .017, z + s * .1, .86 - i * .12, .014, .09, 'iron', bevel=0)
            [K.tube([(x + e * .43, .66, z + s * .1), (x + e * .45, .8, z + s * .08)], .016, 'iron', 6) for e in (-1, 1)]
        [K.lathe([(.07, .5), (.07, .78)], 'iron', 10, 'Y', (px + e * .16, 0, z + s * .02)) for e in (-1, 1)]; K.box(px, .8, z, .62, .05, .2, 'black', bevel=.01)
        for q in (-1, 1): x = px + q * (wb / 2 - r - .07); K.box(x, .43, s * .834, .07, .34, .1, 'iron', bevel=.012); K.tube([(x, .6, s * .834), (x - q * .02, .92, s * .7)], .017, 'iron', 6)
    K.box(px, .76, 0, .36, .12, 2.1, 'black', bevel=.015); [K.box(px + q * (wb / 2 + .36), .68, 0, .07, .1, 2.0, 'black', bevel=.01) for q in (-1, 1)]
def buffers(K, x, s, y=1.02, w=.99):
    for z in (-w, w): K.box(x, y, z, .06, .4, .4, 'black', bevel=.012); K.lathe([(.12, 0), (.12, .06), (.085, .09), (.085, .34)], 'black', 14, 'X', (x, y, z), rot=(0, 0, 0 if s > 0 else pi)); K.lathe([(.05, .3), (.05, .5), (.2, .52), (.215, .54), (.19, .565), (0, .575)], 'iron', 18, 'X', (x, y, z), rot=(0, 0, 0 if s > 0 else pi)); [K.bolt(x + s * .03, y + a * .15, z + b * .15, .022, 'iron', 'x' if s > 0 else '-x') for a in (-1, 1) for b in (-1, 1)]
    K.tube([(x, y, 0), (x + s * .2, y, 0), (x + s * .26, y + .05, 0), (x + s * .22, y + .11, 0)], .03, 'iron', 8, smooth=2); K.tube([(x + s * .2, y, -.05), (x + s * .24, y - .24, -.045), (x + s * .24, y - .24, .045), (x + s * .2, y, .05)], .016, 'iron', 6); K.tube([(x + s * .24, y - .24, 0), (x + s * .22, y - .48, 0)], .02, 'iron', 6)
    for z in (-.45, .45): K.tube([(x, y - .14, z), (x + s * .13, y - .2, z), (x + s * .18, y - .45, z * .9), (x + s * .1, y - .55, z * .8)], .022, 'red' if z > 0 else 'black', 7, smooth=2)

# ───────────── Coche ─────────────
C_ = new('coche'); G_ = new('lunas'); L_ = new('lamparas'); NW_ = 9; WX_ = [(-LB + .95) + (i + .5) * (2 * LB - 1.9) / NW_ for i in range(NW_)]; WWD, WY0, WY1 = .86, 2.12, 2.98
holes = [[(x - WWD / 2, WY0), (x + WWD / 2, WY0), (x + WWD / 2, WY1 - .06), (x + WWD / 2 - .06, WY1), (x - WWD / 2 + .06, WY1), (x - WWD / 2, WY1 - .06)] for x in WX_]
for s in (-1, 1):
    with C_.at(0, 0, s * HWD, ry=0 if s > 0 else pi):
        C_.prism(rect(-LB, 2.04, LB, EV), .05, 'crema', holes=holes, z0=-.05, back=False); C_.prism(rect(-LB, 2.04, LB, EV), .01, 'mwood', holes=holes, z0=-.075, back=False, sides=False) if 0 else None
        n = 84      # tablas machihembradas
        for i in range(n): w = 2 * LB / n; C_.box(-LB + (i + .5) * w, 1.62, -.02, w - .008, .86, .045, 'maroon', bevel=.006)
        C_.box(0, 1.165, -.005, 2 * LB, .09, .08, 'maroon', bevel=.01); C_.box(0, 2.06, .012, 2 * LB + .02, .05, .06, 'maroon', bevel=.012); C_.box(0, EV - .02, .012, 2 * LB + .02, .07, .06, 'maroon', bevel=.012); [C_.box(0, y, .006, 2 * LB - .2, .012, .004, 'gold', bevel=0) for y in (1.27, 1.97)]; [C_.box(e * (LB - .1), 1.62, .006, .012, .7, .004, 'gold', bevel=0) for e in (-1, 1)]
        for h, x in zip(holes, WX_):       # marcos, travesaño, correa
            C_.prism([(x + (p - x) * 1.11, (WY0 + WY1) / 2 + (q - (WY0 + WY1) / 2) * 1.11) for p, q in h], .028, 'wood', holes=[h], z0=0, bevel=.007); C_.prism(h, .035, 'dwood', holes=[[(x + (p - x) * .9, (WY0 + WY1) / 2 + (q - (WY0 + WY1) / 2) * .9) for p, q in h]], z0=-.055); C_.box(x, WY0 + .5, -.035, WWD - .08, .028, .03, 'dwood', bevel=0); C_.box(x, WY0 - .04, .035, WWD + .14, .035, .07, 'wood', bevel=.008)
            G_.M = C_.M; G_.prism(h, .006, 'luna', z0=-.04, sides=False)
        for x in [(a + b) / 2 for a, b in zip(WX_, WX_[1:])]: C_.box(x, (2.08 + EV) / 2, .008, .05, EV - 2.12, .02, 'crema', bevel=.004)
        for t, x, y, h in (('RENFE', 0, 3.175, .15), ('2', -LB + .5, 1.62, .3), ('2', LB - .5, 1.62, .3), ('BB-2342', 3.9, 1.36, .1), ('LAS LUCIÉRNAGAS', -3.4, 1.36, .1)):
            with C_.at(x, y, .008 if y < 2 else .003): C_.text(t, h, .004, 'gold', font=SANS_ if y != 3.175 else SERIF_, res=1)
        C_.box(0, .98, -.06, 2 * LB + 1.4, .28, .07, 'black', bevel=.012); C_.box(0, .985, -.02, 2 * LB + 1.3, .02, .03, 'red', bevel=0)
        # tirantes, cajas de baterías, estribo corrido
        C_.tube([(-4.3, .9, -.35), (-1.5, .5, -.35), (1.5, .5, -.35), (4.3, .9, -.35)], .025, 'iron', 6); [C_.tube([(q, .9, -.35), (q, .5, -.35)], .025, 'iron', 6) for q in (-1.5, 1.5)]
        for e in (-1, 1): C_.box(e * .85, .62, -.34, 1.2, .5, .5, 'black', bevel=.03); [C_.box(e * .85 + q * .3, .62, -.08, .5, .4, .02, 'gris', bevel=.01) for q in (-1, 1)]; C_.box(e * .85, .74, -.065, .06, .04, .03, 'iron', bevel=0)
        # techo: cañonera lateral
    C_.box(s * (LB + .42), FL - .05, 0, .84, .09, 2 * HWD - .05, 'plank', bevel=.01, grain=2)
def curve(w, y0, y1, n=14, k=2.4): return [(y0 + (y1 - y0) * (1 - abs(2 * i / n - 1) ** k), w * (2 * i / n - 1)) for i in range(n + 1)]
RL_ = LB + .92; P = curve(HWD + .12, EV + .02, 3.98); C_.loft([[(x, y, z) for y, z in P] for x in (-RL_, -LB, 0, LB, RL_)], 'gris', center=lambda i: (0, 2, 0), crease=60); Pi = curve(HWD + .1, EV - .01, 3.94); C_.loft([[(x, y, z) for y, z in Pi] for x in (-RL_, -LB, 0, LB, RL_)], 'crema', center=lambda i: (0, 9, 0), crease=60)
for s in (-1, 1): C_.loft([[(s * (RL_ + d), y + dy, z) for y, z in P] for d, dy in ((0, .012), (0, -.07))], 'maroon', center=lambda i, s=s: (s * -50, 2, 0), crease=70); C_.box(0, EV + .03, s * (HWD + .13), 2 * RL_, .05, .04, 'gris', bevel=0)
lw = .62       # linterna central con ventanillas
for s in (-1, 1): C_.box(0, 4.08, s * lw, 2 * LB - .8, .3, .035, 'crema', bevel=0); [C_.box(-LB + .9 + i * (2 * LB - 1.8) / 17, 4.09, s * (lw + .02), .5, .15, .02, 'dwood', bevel=.004) for i in range(18)]
Q_ = curve(lw + .1, 4.22, 4.36, 6, 2); C_.loft([[(x, y, z) for y, z in Q_] for x in (-LB + .3, LB - .3)], 'gris', center=lambda i: (0, 2, 0), crease=60)
for s in (-1, 1): C_.loft([[(s * (LB - .3), y, z) for y, z in Q_], [(s * (LB - .3), 3.86, z) for y, z in Q_]], 'crema', center=lambda i, s=s: (s * -50, 4, 0))
for i in range(5): C_.lathe([(.05, 0), (.05, .09), (.11, .11), (.12, .15), (.08, .2), (0, .21)], 'gris', 12, 'Y', (-5.4 + i * 2.7, 4.33, 0))
for i in range(13): x = -LB + i * 2 * LB / 12; C_.loft([[(x + d, y + h, z) for y, z in P] for d, h in ((-.02, .003), (-.012, .014), (.012, .014), (.02, .003))], 'gris', center=lambda i: (0, 2, 0), crease=60)
# interior: piso, mamparas, asientos enfrentados con pasillo, redes, lámparas
C_.box(0, FL - .02, 0, 2 * LB, .05, 2 * HWD - .1, 'plank', bevel=0, grain=0); C_.box(0, .98, 0, 2 * LB + 1.5, .1, 1.7, 'black', bevel=.01)
for s in (-1, 1):
    C_.box(0, 1.63, s * (HWD - .06), 2 * LB, .84, .02, 'mwood', bevel=0); C_.box(0, 2.07, s * (HWD - .075), 2 * LB, .05, .05, 'dwood', bevel=.008); C_.prism([(a, b) for a, b in rect(-LB, 2.09, LB, EV)], .008, 'cwood', holes=holes, z0=0, back=True, sides=False) if 0 else None
    with C_.at(0, 0, s * (HWD - .052), ry=pi if s > 0 else 0): C_.prism(rect(-LB, 2.06, LB, EV), .008, 'cwood', holes=[[(-p, q) for p, q in h] for h in holes], z0=0, back=False, sides=False)
    C_.box(0, 3.04, s * (HWD - .22), 2 * LB - .6, .02, .02, 'brass', bevel=0); [C_.tube([(x, 3.1, s * (HWD - .07)), (x, 3.05, s * (HWD - .22)), (x, 2.98, s * (HWD - .3))], .009, 'brass', 5) for x in [-LB + .4 + i * 1.6 for i in range(10)]]; [C_.box(0, 3.03, s * (HWD - .1 - i * .05), 2 * LB - .6, .006, .006, 'cloth', bevel=0) for i in range(4)]
    for x in WX_:
        for d in (-1, 1):       # respaldo entre ventanas
            xb = x + d * (2 * LB - 1.9) / NW_ / 2; cz = s * (HWD - .1 - .5); C_.box(xb - d * .26, FL + .43, cz, .44, .035, .98, 'mwood', bevel=.012); C_.box(xb - d * .035, FL + .78, cz, .03, .62, .98, 'mwood', bevel=.01, rot=(0, 0, d * -.08)); C_.box(xb - d * .28, FL + .2, cz + s * -.44, .4, .4, .035, 'dwood', bevel=.008)
        C_.box(x + (2 * LB - 1.9) / NW_ / 2, FL + .62, s * (HWD - .1 - 1.0), .06, 1.24, .05, 'dwood', bevel=.012) if x < WX_[-1] else None
for s in (-1, 1):       # testeros con puerta
    x = s * LB
    with C_.at(x, 0, 0, ry=s * pi / 2):
        E_top = [(z, y - .03) for y, z in P if abs(z) <= HWD]; C_.prism([(-HWD, FL), (-.4, FL), (-.4, 3.1), (.4, 3.1), (.4, FL), (HWD, FL), (HWD, EV)] + sorted([q for q in E_top], reverse=True) + [(-HWD, EV)], .06, 'crema', z0=-.06)
        [C_.box(e * (.4 + (i + .5) * 1.04 / 9), 1.63, .004, .11, .84, .02, 'maroon', bevel=.004) for e in (-1, 1) for i in range(9)]; [C_.box(e * .92, 2.05, .012, 1.05, .05, .03, 'maroon', bevel=.008) for e in (-1, 1)]
        C_.box(0, 1.65, -.02, .78, .9, .04, 'wood', bevel=.012); C_.box(0, 1.6, .005, .5, .56, .02, 'mwood', bevel=.012); [C_.box(q * .34, 2.58, -.02, .1, .98, .04, 'wood', bevel=.01) for q in (-1, 1)]; C_.box(0, 3.04, -.02, .78, .1, .04, 'wood', bevel=.01); G_.M = C_.M; G_.box(0, 2.55, -.02, .6, .9, .006, 'luna', bevel=0); C_.tube([(.3, 2.05, .01), (.3, 2.05, .06), (.2, 2.05, .065)], .01, 'brass', 6)
        for e in (-1, 1):       # barandillas del balconcillo, estribos y columnas del techo
            C_.box(e * (HWD - .06), 2.28, .8, .05, 2.14, .05, 'black', bevel=.008); C_.box(e * (HWD - .06), FL + .95, .4, .03, .035, .8, 'black', bevel=0) if 0 else None; [C_.box(e * (.5 + (i + .5) * .85 / 6), FL + .5, .82, .016, .98, .016, 'black', bevel=0) for i in range(6)]; C_.box(e * .93, FL + 1.0, .82, .9, .035, .035, 'brass', bevel=0); C_.box(e * .93, FL + .06, .82, .9, .03, .03, 'black', bevel=0); C_.box(e * .5, FL + .5, .82, .035, 1.02, .035, 'black', bevel=0)
            [C_.box(e * (HWD - .02 + i * .05), FL - .3 - i * .32, .42, .24, .035, .72, 'plank', bevel=.006) for i in range(3)]; [C_.box(e * (HWD - .0 + .04), FL - .5, .42 + q * .37, .28, .95, .03, 'black', bevel=0) for q in (-1, 1)]; C_.tube([(e * (HWD + .01), FL + .15, .08), (e * (HWD + .05), FL + .25, .08), (e * (HWD + .05), FL + 1.1, .08), (e * (HWD + .01), FL + 1.2, .08)], .013, 'brass', 6)
        C_.tube([(0, FL + .95, .82), (-.45, FL + .8, .84), (0, FL + .72, .85), (.45, FL + .8, .84)][:1] + [(-.48, FL + .95, .82), (-.2, FL + .78, .83), (.2, FL + .78, .83), (.48, FL + .95, .82)], .008, 'iron', 5) if 0 else C_.tube([(-.48, FL + .97, .82), (-.24, FL + .8, .82), (0, FL + .75, .82), (.24, FL + .8, .82), (.48, FL + .97, .82)], .009, 'iron', 5, smooth=2)
        C_.tube([(1.12, FL, .62), (1.12, FL + 1.1, .62)], .02, 'black', 8); C_.handwheel(1.12, FL + 1.12, .62, .17, 'red', 'Y', 4); [(C_.lathe([(0, 0), (.09, 0), (.1, .03), (.1, .16), (.08, .18), (0, .18)], 'red', 14, 'Z', (e * 1.18, EV - .18, .0)), setattr(L_, 'M', C_.M), L_.cyl(e * 1.18, EV - .18, .19, .075, .012, 'glow', 'Z', 14)) for e in (-1, 1)]
    buffers(C_, s * (LB + .74), s)
for i in range(4): x = -5.4 + i * 3.6; C_.lathe([(.09, 0), (.05, -.05), (0, -.05)][::-1], 'brass', 12, 'Y', (x, 3.92, 0)); C_.tube([(x, 3.88, 0), (x, 3.66, 0)], .01, 'brass', 5); L_.M = C_.M; L_.ball(x, 3.55, 0, .1, 'glow', 14, 8); lamp(x, 3.5, 0, 1.5, True, .1)
suitcase(C_, -4.4, 3.06, HWD - .24, .55, .2, .32, .05); suitcase(C_, 2.1, 3.06, -HWD + .24, .6, .22, .3, .05, 'bluec'); trunk(C_, 4.6, 3.06, HWD - .26, .6, .28, .34, 0, 'dwood')
BP = 5.35
for i, px in enumerate((BP, -BP)): bogie(f'bogie_{i + 1}', px); [wheelset(f'eje_{2 * i + 1 + j}', px + q * 1.15, .47) for j, q in enumerate((1, -1))]

# ───────────── Vagones de mercancías ─────────────
def under(K, L, tag, xs=(2.0, -2.0), r=.5):
    [K.box(0, 1.0, s * .95, L, .24, .1, 'black', bevel=.012) for s in (-1, 1)]; [K.box(s * (L / 2 - .04), 1.0, 0, .1, .26, 2.6, 'rojoP', bevel=.012) for s in (-1, 1)]; [buffers(K, s * L / 2, s) for s in (-1, 1)]
    for x in xs:
        for s in (-1, 1): z = s * 1.02; K.prism([(x - .32, .3), (x - .2, .3), (x - .12, .88), (x + .12, .88), (x + .2, .3), (x + .32, .3), (x + .24, .9), (x - .24, .9)], .03, 'black', z0=z - .015); K.box(x, r, z + s * .04, .24, .26, .2, 'black', bevel=.03); [K.box(x, .7 + i * .018, z + s * .04, 1.0 - i * .13, .015, .09, 'iron', bevel=0) for i in range(6)]
    for j, x in enumerate(xs): wheelset(f'{tag}_{j + 1}', x, r)
    K.tube([(-1.2, .5, 1.12), (1.3, .62, 1.12)], .02, 'iron', 6); K.box(1.3, .62, 1.13, .3, .05, .04, 'white', bevel=0)
V1 = new('cerrado'); L1 = 7.6; under(V1, L1, 'ejeA')
V1.box(0, 1.17, 0, L1 - .1, .08, 2.6, 'plank', bevel=0, grain=0)
for s in (-1, 1):
    with V1.at(0, 0, s * 1.3, ry=0 if s > 0 else pi):
        for i in range(15): V1.box(0, 1.29 + i * .147, 0, L1 - .16, .14, .05, 'rojoP', bevel=.006)
        [V1.box(x, 2.33, .04, .09, 2.24, .05, 'black', bevel=.008) for x in (-L1 / 2 + .13, -2.35, -1.05, 1.05, 2.35, L1 / 2 - .13)]; [V1.tube([(a, 1.28, .045), (b, 3.36, .045)], .028, 'black', 4) for a, b in ((-3.6, -2.4), (3.6, 2.4), (-2.3, -1.1), (2.3, 1.1))]
        V1.box(0, 2.3, .075, 1.85, 2.1, .045, 'rojoP', bevel=.01); [V1.box(-.86 + i * .191, 2.3, .1, .182, 2.05, .012, 'rojoP', bevel=.004) for i in range(10)]; [V1.box(0, y, .115, 1.8, .07, .014, 'black', bevel=0) for y in (1.5, 2.3, 3.1)]; V1.box(.2, 3.4, .11, 4.2, .05, .07, 'iron', bevel=0); V1.box(.8, 2.2, .13, .05, .3, .04, 'iron', bevel=0)
        for t, x, y, h in (('RENFE', -2.95 + .05, 2.62, .17), ('J-300.417', -2.9, 2.36, .12), ('TARA 9.850 kg', -2.9, 1.5, .075), ('CARGA 20 t', 2.95, 1.5, .075)):
            with V1.at(x, y, .07): V1.text(t, h, .003, 'white', font=SANS_, res=1)
for s in (-1, 1):
    with V1.at(s * (L1 / 2 - .06), 0, 0, ry=s * pi / 2): [V1.box(-1.3 + (i + .5) * .2, 2.36, 0, .19, 2.3 + .34 * (1 - (abs(-1.3 + (i + .5) * .2) / 1.3) ** 2.2), .05, 'rojoP', bevel=.005) for i in range(13)]; [V1.box(x, 2.3, .04, .08, 2.2, .05, 'black', bevel=.006) for x in (-.62, .62)]
P1 = curve(1.45, 3.45, 3.88); V1.loft([[(x, y, z) for y, z in P1] for x in (-L1 / 2 - .1, 0, L1 / 2 + .1)], 'chapa', center=lambda i: (0, 2, 0), crease=60); V1.loft([[(x, y - .03, z) for y, z in P1] for x in (-L1 / 2 - .1, L1 / 2 + .1)], 'beam', center=lambda i: (0, 9, 0), crease=60); [V1.loft([[(s * (L1 / 2 + .1), y + dy, z) for y, z in P1] for dy in (.01, -.05)], 'black', center=lambda i, s=s: (s * -50, 2, 0)) for s in (-1, 1)]
V2 = new('abierto'); L2 = 7.2; under(V2, L2, 'ejeB'); V2.box(0, 1.17, 0, L2 - .1, .08, 2.6, 'plank', bevel=0, grain=0)
for s in (-1, 1):
    with V2.at(0, 0, s * 1.3, ry=0 if s > 0 else pi):
        for i in range(7): V2.box(0, 1.31 + i * .175, 0, L2 - .12, .168, .06, 'beam', bevel=.008)
        [V2.box(x, 1.86, .05, .1, 1.28, .06, 'iron', bevel=.01) for x in (-3.5, -1.95, -.65, .65, 1.95, 3.5)]; V2.box(0, 2.53, .0, L2 - .06, .05, .12, 'iron', bevel=.008); [V2.rivet(x + e * .03, 1.4 + j * .175, .082, .012, 'iron', 'z', 4) for x in (-3.5, -1.95, -.65, .65, 1.95, 3.5) for j in range(6) for e in (-1, 1)]
        for t, x, y, h in (('RENFE', -1.55, 2.2, .15), ('X-71.208', -1.55, 1.98, .1), ('CARBÓN', 1.55, 2.1, .13)):
            with V2.at(x, y, .032): V2.text(t, h, .003, 'white', font=SANS_, res=1)
    with V2.at(s * (L2 / 2 - .06), 0, 0, ry=s * pi / 2): [V2.box(0, 1.31 + i * .175, 0, 2.56, .168, .06, 'beam', bevel=.008) for i in range(7)]; [V2.box(x, 1.86, .05, .1, 1.28, .06, 'iron', bevel=.01) for x in (-1.15, -.4, .4, 1.15)]
nx, nz = 30, 12; H_ = [[2.28 + .42 * (1 - abs(2 * i / nx - 1) ** 2.5) * (1 - abs(2 * j / nz - 1) ** 2.2) + (noise((i * .55, 0, j * .6), 1, 5) - .5) * .3 for j in range(nz + 1)] for i in range(nx + 1)]
V2.loft([[(-L2 / 2 + .1 + (L2 - .2) * i / nx, H_[i][j], -1.24 + 2.48 * j / nz) for j in range(nz + 1)] for i in range(nx + 1)], 'carbon', center=lambda i: (0, -20, 0), crease=70)
for _ in range(330): i, j = random.randint(1, nx - 1), random.randint(1, nz - 1); V2.ball(-L2 / 2 + .1 + (L2 - .2) * i / nx + R(-.12, .12), H_[i][j] + R(0, .04), -1.24 + 2.48 * j / nz + R(-.1, .1), R(.04, .1), 'carbon', 5, 3, sy=.7)

CUR = 'ext'; TOP = {'lamp': 2.4, 'day': .8}
for k, _ in PARTS.values(): k.refine(1.2, .12, .2)
print('tris', {n: k.tris() for n, (k, _) in PARTS.items()}, flush=True); O = {n: k.to_object(o) for n, (k, o) in PARTS.items()}
A = ['coche'] + [n for n in PARTS if n.startswith(('bogie', 'eje_'))]; B = ['cerrado', 'abierto'] + [n for n in PARTS if n.startswith(('ejeA', 'ejeB'))]
def wear2(name, q, n, ao, r):
    nz = noise(q, 1.1, 3); fn = noise(q, 5, 4); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a)))); v = (.8 + .28 * nz) * (.5 + .5 * ss(0, .55, ao)) * (.92 + .14 * r); low = 1 - ss(.9, 2.3, q.y); d = .55 * low * (.4 + .6 * fn); top = ss(3.4, 3.9, q.y) * ss(.5, .72, nz) * .35; c = [v * (1 - .45 * d) * (1 - top), v * (1 - .52 * d) * (1 - 1.06 * top), v * (1 - .62 * d) * (1 - 1.1 * top)]
    if name in ('black', 'iron', 'gris', 'rojoP', 'maroon', 'chapa'): m = ss(.58, .76, fn) * .4 + low * .2; c = [c[0] * (1 - .05 * m), c[1] * (1 - .35 * m), c[2] * (1 - .5 * m)]
    return c
wear = wear2
SOLO = [a for a in sys.argv[1:] if a in ('coche', 'mercancias')]        # para rehacer solo uno
for names, tag, hide in ((A, 'coche', B), (B, 'mercancias', A)):
    if SOLO and tag not in SOLO: continue
    [setattr(O[n], 'hide_render', True) for n in hide]; [setattr(O[n], 'hide_render', False) for n in names]; HID.clear(); UVD.clear(); LL = None
    for n in names: O[n].location.x += 20 * n.startswith(('abierto', 'ejeB'))        # separados mientras se hornean: comparten origen
    if not DRAFT: LAMPS = LAMPS if tag == 'coche' else []; big = [n for n in names if n in ('coche', 'cerrado', 'abierto')]; LL = bake_all({tag: big}, [n for n in names if n not in big], ('lunas', 'lamparas'), (), 1024, (48, 48, 40))
    for n in names: O[n].location.x -= 20 * n.startswith(('abierto', 'ejeB'))
    for n in names: color_and_light(n, PARTS[n][0], LL[n] if LL else None)
if not SOLO or 'coche' in SOLO: export(os.path.join(HERE, 'out', 'coche.glb'), A + ['lunas', 'lamparas'])
if not SOLO or 'mercancias' in SOLO: export(os.path.join(HERE, 'out', 'mercancias.glb'), B)
print('FIN')
