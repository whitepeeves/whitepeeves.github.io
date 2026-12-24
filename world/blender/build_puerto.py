"""El puerto y las calles de Iron Bay: vapor de carga, goleta, coches de caballos, carros y mercancías. python3 build_puerto.py <salida.glb>
Ejes del juego. Los barcos: proa a +x y la línea de flotación en y = 0; lo demás apoya en y = 0. Los carros miran a +z."""
import sys, os, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
OUTF = sys.argv[1]; random.seed(1899); NE = 'lh_white#2c3036'; RO = 'lh_white#9a3a2a'; BL = 'lh_white#f2ecdc'; IR = 'iron#565c64'; CU = 'planks#c9a878'; NG = 'madera#5a3a24'; MA = 'madera#8a5c36'; BR = 'st_brass'; CABO = 'canvas#a88a58'; LONA = 'canvas#d8ccb0'; NEG = 'iron#1c1d20'

class Casco:
    """Casco por fórmula: eslora, manga, calado, puntal y arrufo; `lleno` = lo llena que es la cuaderna maestra"""
    def __init__(s, L, B, T, D, lleno=.16, arrufo=.9, proa=2.2, popa=2.6, lanza=.0): s.L, s.B, s.T, s.D, s.p, s.a, s.np, s.ns, s.lz = L, B, T, D, lleno, arrufo, proa, popa, lanza
    def borda(s, u): return s.D + s.a * (u * u) * (1.15 if u > 0 else .75)
    def manga(s, u): # semimanga en cubierta
        return s.B / 2 * (max(0, 1 - abs(u) ** (s.np if u > 0 else s.ns * 1.25)) ** (.62 if u > 0 else .5))
    def punto(s, u, y, o=0):
        top = s.borda(u); k = -s.T * (1 - max(0, abs(u) - .86) * (0 if u > 0 else 5.4)); t = max(0, min(1, (y - k) / (top - k))); fino = max(0, abs(u) - .3) / .7
        w = s.manga(u) * t ** (s.p + (.62 if u > 0 else .95) * fino ** 1.7) + o; x = u * s.L / 2 + (s.lz * max(0, u) ** 3 * (t - .45) if u > 0 else -.9 * (-u) ** 4 * max(0, t - .5))
        return x, max(y, k), max(0, w)
    def us(s, n): return [math.copysign(1 - (1 - abs(q)) ** 1.5, q) for q in (-1 + 2 * i / n for i in range(n + 1))]
    def tira(s, k, ya, yb, mat, n=44, m=4, o=0): # banda entre dos alturas (números o funciones de u)
        fa = ya if callable(ya) else lambda u: ya; fb = yb if callable(yb) else lambda u: yb
        for sg in (1, -1):
            G = [[(lambda q: (q[0], q[1], q[2] * sg))(s.punto(u, fa(u) + (fb(u) - fa(u)) * j / m, o)) for j in range(m + 1)] for u in s.us(n)]; k.sheet(G, mat, flip=sg < 0)
    def cubierta(s, k, mat, dy=0, u0=-1, u1=1, n=30, inset=.03):
        us = [u0 + (u1 - u0) * i / n for i in range(n + 1)]; k.sheet([[(s.punto(u, s.borda(u))[0], s.borda(u) + dy + .06 * (1 - q * q), max(0, s.manga(u) - inset) * q) for q in (1, .5, 0, -.5, -1)] for u in us], mat, flip=True)
    def canto(s, k, u0, u1, dy, r, mat, n=26, o=0): # tubo o regala por la borda
        for sg in (1, -1): k.tube([(lambda q: (q[0], s.borda(u) + dy, (q[2] + o) * sg))(s.punto(u, s.borda(u))) for u in (u0 + (u1 - u0) * i / n for i in range(n + 1))], r, mat, 6)

def jarcia(k, x, y0, y1, z, dx, mat=CABO, n=3, flechastes=True): # obenques con sus flechastes, a las dos bandas
    for sg in (1, -1):
        pies = [(x + dx * (i / (n - 1) - .5) * 2 - .35, y0, z * sg) for i in range(n)]
        for q in pies: k.tube([q, (x, y1, .06 * sg)], .018, mat, 4); k.box(q[0], y0 + .12, q[2], .07, .24, .05, NG, bevel=.01)
        if flechastes:
            for j in range(1, int((y1 - y0) / .42)): t = j * .42 / (y1 - y0); k.tube([tuple(a + (b - a) * t for a, b in zip(q, (x, y1, .06 * sg))) for q in pies], .009, mat, 4)
def salvavidas(k, x, y, z, ry=0):
    with k.at(x, y, z, ry=ry): k.ring(0, 0, 0, .3, .07, 'loza', 'Z', 22, 8); [k.ring(.3 * cos(a), .3 * sin(a), 0, .074, .012, 'tela#a83a2c', 'X' if abs(cos(a)) < .5 else 'Y', 10, 5) for a in (0, PI / 2, PI, 3 * PI / 2)]
def bote(k, x, y, z): # bote en sus pescantes, 5,2 m
    with k.at(x, y, z):
        c = Casco(5.2, 1.7, .5, .45, .34, .22, 2.4, 2.4); c.tira(k, -.5, c.borda, BL, 18, 5); c.cubierta(k, LONA, .05, n=14, inset=0); c.canto(k, -1, 1, .03, .035, NG, 16)
        for u in (-.6, 0, .6): k.tube([(u * 2.6, .52, .8 * (1 - .4 * abs(u))), (u * 2.6, .62, 0), (u * 2.6, .52, -.8 * (1 - .4 * abs(u)))], .014, CABO, 4)
        for q in (-1.7, 1.7): k.tube([(q, -1.2, -.25), (q, .9, -.35), (q, 1.55, .0), (q, 1.6, .35)], .06, IR, 8, smooth=4); k.tube([(q, 1.55, .1), (q, .5, .0)], .014, CABO, 4)
def manguera(k, x, y, z, r=.24, h=1.5, a=0): # manguerote de ventilación
    with k.at(x, y, z, ry=a): k.cyl(0, h / 2, 0, r * .62, h, BL, segs=16); k.tube([(0, h * .9, 0), (0, h * 1.12, .02), (0, h * 1.26, r * .9)], [r * .62, r * .8, r * 1.25], 'lh_white#efe8d8', 14, smooth=3); k.cyl(0, h * 1.262, r * .93, r * 1.12, .02, RO, 'Z', 16)
def escotilla(k, x, y, z, w, d): k.box(x, y + .3, z, w, .6, d, IR, bevel=.02); k.box(x, y + .64, z, w + .08, .1, d + .08, LONA, bevel=.04); [k.box(x + (i / 4 - .5) * w, y + .7, z, .07, .03, d + .1, MA, bevel=.006) for i in range(5)]; [k.box(x + s * (w / 2 + .05), y + .45, z, .05, .1, d, MA, bevel=.01) for s in (-1, 1)]
def baranda(k, pts, h=1.0, mat='lh_white#efe8d8', n=3):
    for i in range(1, n + 1): k.tube([(x, y + h * i / n, z) for x, y, z in pts], .022 if i == n else .013, NG if i == n else mat, 6)
    for (x, y, z), q in zip(pts, pts[1:]):
        L = math.dist((x, z), (q[0], q[2])); m = max(1, round(L / 1.3))
        for i in range(m): t = i / m; k.cyl(x + (q[0] - x) * t, y + (q[1] - y) * t + h / 2, z + (q[2] - z) * t, .02, h, mat, segs=6)
def ventana(k, x, y, z, w, h, ax, sg): # con marco de madera barnizada
    a = (w, h, .05) if ax == 'z' else (.05, h, w); g = (w - .16, h - .16, .06) if ax == 'z' else (.06, h - .16, w - .16); k.box(x, y, z, *a, NG, bevel=.012); k.box(x + (sg * .01 if ax == 'x' else 0), y, z + (sg * .01 if ax == 'z' else 0), *g, 'window_glow', bevel=0)

def vapor():
    """Vapor de cabotaje «Levante», 46 m"""
    k = P('vapor'); c = Casco(46, 7.6, 2.6, 2.1, .1, 1.15, 3.4, 3.0, .7)
    c.tira(k, -2.6, .3, RO, 48, 6); c.tira(k, .3, .42, 'lh_white#d8d0bc', 48, 1, .004)
    for i in range(4): c.tira(k, lambda u, i=i: .42 + (c.borda(u) - .42) * i / 4, lambda u, i=i: .42 + (c.borda(u) - .42) * (i + 1) / 4 + .03, NE, 48, 1, .018 if i % 2 else 0)
    amura = lambda u: c.borda(u) + (1.05 if u < .62 else 2.15); 
    def alta(u0, u1, h, mat, n=20): # amurada: por fuera y por dentro
        for sg in (1, -1):
            us = [u0 + (u1 - u0) * i / n for i in range(n + 1)]
            for o, fl in ((0, sg < 0), (-.09, sg > 0)): k.sheet([[(c.punto(u, c.borda(u))[0] + .28 * max(0, u - .6) * q, c.borda(u) + h * q, max(0, c.manga(u) + o + .1 * q * max(0, u - .5)) * sg) for q in (0, .5, 1)] for u in us], mat if o == 0 else 'lh_white#c8c0ac', flip=fl)
            k.tube([(c.punto(u, c.borda(u))[0] + .28 * max(0, u - .6), c.borda(u) + h, max(0, c.manga(u) - .04 + .1 * max(0, u - .5)) * sg) for u in us], .07, NG, 6)
    alta(-.62, .62, 1.0, NE, 26); alta(.62, .998, 2.2, NE, 18); alta(-.995, -.62, 2.0, NE, 18); c.tira(k, lambda u: c.borda(u) - .02, lambda u: c.borda(u) + .05, 'lh_white#d8d0bc', 48, 1, .03)
    c.cubierta(k, CU, 0, -.99, .99, 34); 
    # castillo y toldilla
    for u0, u1, h in ((.62, .985, 2.1), (-.985, -.62, 1.9)):
        c.cubierta(k, CU, h, u0, u1, 14, -.02); u = u0 if u0 > 0 else u1; x, y, w = c.punto(u, c.borda(u)); k.box(x, y + h / 2, 0, .1, h, w * 2, 'lh_white#efe8d8', bevel=0); s = -1 if u0 > 0 else 1
        for z in (-1.6, 1.6): k.panel_x = None; k.box(x + s * .07, y + .98, z, .06, 1.85, .8, NG, bevel=.02); k.box(x + s * .1, y + 1.35, z, .04, .5, .4, 'window_glow', bevel=0)
        for z in (-.55, .55): k.cyl(x + s * .07, y + 1.3, z, .17, .05, BR, 'X', 16); k.cyl(x + s * .09, y + 1.3, z, .12, .05, 'window_glow', 'X', 16)
        for z in (-2.9, 2.9):
            for i in range(8): k.box(x + s * (.15 + (7 - i) * .17), y + (i + 1) * h / 8 - .03, z, .2, .04, .7, MA, bevel=.006)
            for q in (-.38, .38): k.tube([(x + s * 1.45, y + .1, z + q), (x + s * .1, y + h, z + q)], .03, IR, 6); k.tube([(x + s * 1.45, y + 1.0, z + q), (x + s * .1, y + h + .9, z + q)], .02, NG, 6)
    ub = [.63 + .35 * i / 9 for i in range(10)]; pr = [(c.punto(u, c.borda(u))[0], c.borda(u) + 2.1, max(.02, c.manga(u) - .1)) for u in ub]; ua = [-.63 - .34 * i / 9 for i in range(10)]; pp = [(c.punto(u, c.borda(u))[0], c.borda(u) + 1.95, max(.02, c.manga(u) - .1)) for u in ua]
    for q in (pp,): [baranda(k, [(x, y, z * s) for x, y, z in q]) for s in (1, -1)]
    # ojos de buey del casco
    for u in [-.9 + .075 * i for i in range(5)] + [.62 + .075 * i for i in range(4)] + [-.2 + .07 * i for i in range(7)]:
        for sg in (1, -1): x, y, w = c.punto(u, c.borda(u) - .75, .02); k.cyl(x, y, w * sg, .19, .06, BR, 'Z', 16); k.cyl(x, y, (w + .012) * sg, .14, .06, 'window_glow', 'Z', 16)
    # ancla, escobén y cadena
    for sg in (1, -1):
        x, y, w = c.punto(.9, 2.2, .06)
        with k.at(x, y, w * sg, ry=-.55 * sg): k.cyl(0, .1, 0, .16, .12, IR, 'Z', 16); k.box(0, -.35, .06 * sg, .1, 1.1, .1, NEG, bevel=.02); k.tube([(-.45, -.55, .06 * sg), (-.25, -.88, .06 * sg), (0, -.95, .06 * sg), (.25, -.88, .06 * sg), (.45, -.55, .06 * sg)], .055, NEG, 8, smooth=3)
    # caserío central, puente y chimenea
    y = c.D; k.box(-1.5, y + 1.2, 0, 11, 2.4, 4.9, BL, bevel=.03); k.box(-1.5, y + 2.46, 0, 12, .12, 6.4, CU, bevel=.02); k.box(-1.5, y + .1, 0, 11.05, .2, 4.95, NG, bevel=.02)
    for i in range(6):
        for s in (-1, 1): X = -6.1 + i * 1.84; (ventana(k, X, y + 1.45, 2.46 * s, .7, .8, 'z', s) if i not in (1, 4) else (k.box(X, y + 1.05, 2.46 * s, .85, 2.0, .06, NG, bevel=.02), k.box(X, y + 1.5, 2.48 * s, .5, .6, .06, 'window_glow', bevel=0)))
    for s in (-1, 1): [k.cyl(-7.3 + i * 2.32, y + 1.2, 3.1 * s, .035, 2.4, IR, segs=8) for i in range(6)]; baranda(k, [(-7.4, y + 2.5, 3.12 * s), (4.4, y + 2.5, 3.12 * s)])
    for X in (-7.45, 4.45): baranda(k, [(X, y + 2.5, -3.12), (X, y + 2.5, 3.12)])
    Y = y + 2.52; k.box(2.3, Y + 1.2, 0, 3, 2.4, 3.9, BL, bevel=.03); k.box(2.4, Y + 2.46, 0, 3.7, .1, 4.7, 'canvas#c8b890', bevel=.03); [ventana(k, 3.82, Y + 1.55, -1.45 + i * .725, .6, .85, 'x', 1) for i in range(5)]; [ventana(k, 2.0 + q, Y + 1.55, 1.97 * s, .7, .85, 'z', s) for s in (-1, 1) for q in (-.5, .6)]
    k.box(2.6, Y + .06, 0, 3.4, .12, 7.4, CU, bevel=.02); [baranda(k, [(1.0, Y + .1, 3.6 * s), (4.25, Y + .1, 3.6 * s), (4.25, Y + .1, 2.1 * s)]) for s in (-1, 1)]; k.cyl(2.4, Y + 2.9, 0, .08, .8, BR, segs=12); k.cyl(2.4, Y + 3.32, 0, .16, .16, BR, segs=16)
    for s, col in ((1, '#3a7a4a'), (-1, '#a83428')): k.box(3.6, Y + .9, 3.68 * s, .5, .36, .06, 'lh_white' + col, bevel=.01); k.cyl(3.62, Y + .9, 3.8 * s, .09, .24, BR, segs=12); k.cyl(3.62, Y + .9, 3.8 * s, .092, .13, 'llama', segs=12)
    k.lathe([(1.0, 0), (1.0, .25), (.88, .3), (.88, 4.1)], RO, 30, at=(-2.6, Y, 0)); k.lathe([(.885, 3.0), (.89, 3.05), (.89, 3.75), (.885, 3.8)], 'lh_white#efe8d8', 30, at=(-2.6, Y, 0)); k.lathe([(.88, 4.1), (.9, 4.15), (.96, 4.9), (.92, 4.96), (.8, 4.9), (.78, 3.6), (0, 3.6)], NEG, 30, at=(-2.6, Y, 0)); [k.ring(-2.6, Y + h, 0, .89, .025, IR, segs=30, sides=6) for h in (1.0, 2.0, 3.0, 3.8)]
    k.tube([(-1.62, Y, 0), (-1.62, Y + 4.4, 0), (-1.66, Y + 4.7, 0)], .06, BR, 8); k.cyl(-1.62, Y + 4.85, 0, .1, .3, BR, segs=12); [k.tube([(-2.6 + .85 * a, Y + 4.0, .85 * b), (-2.6 + 2.6 * a, Y + .1, 2.6 * b)], .012, IR, 4) for a, b in ((1, 1), (1, -1), (-1, 1), (-1, -1))]
    for X, Z, a in ((-.2, 1.6, .5), (-.2, -1.6, -.5), (-5.0, 1.5, 2.6), (-5.0, -1.5, -2.6)): manguera(k, X, Y, Z, .3, 1.7, PI / 2 + a * .3)
    k.box(-5.9, Y + .35, 0, 2.0, .7, 1.6, NG, bevel=.03); [k.prism([(-1.0, 0), (1.0, 0), (1, .02), (-1, .02)], .01, NG)] if False else None; [k.box(-5.9 + q * .47, Y + .74, 0, .4, .05, 1.4, 'window_glow', bevel=0) for q in (-1.5, -.5, .5, 1.5)]
    for s in (-1, 1): bote(k, -4.6, Y + 1.0, 3.0 * s); salvavidas(k, 1.0, y + 1.6 + 1.45, 3.17 * s); salvavidas(k, -7.2, y + 3.05, 3.17 * s)
    # palos con sus plumas y maquinillas
    for X, sg in ((11.4, 1), (-13.2, -1)):
        yb = y + .15; k.cyl(X, yb + 7.4, 0, .24, 14.8, 'madera#b8844c', segs=16, r2=.12); k.ring(X, yb + 9.4, 0, .22, .05, IR, segs=16, sides=6); k.box(X, yb + 9.7, 0, .5, .12, 2.2, IR, bevel=.02); k.ball(X, yb + 14.9, 0, .17, BR, 12, 8)
        for q, e in ((1, .5), (-1, -.32), (1, -.55), (-1, .3)): k.tube([(X + q * .3, yb + 1.4, e * .8), (X + q * 6.2, yb + 6.6, e * 2.6)], [.12, .07], 'madera#b8844c', 10); k.tube([(X + q * 6.2, yb + 6.6, e * 2.6), (X, yb + 9.7, e * 1.6)], .016, CABO, 4); k.tube([(X + q * 6.2, yb + 6.55, e * 2.6), (X + q * 6.2, yb + 3.4, e * 2.6)], .014, CABO, 4); k.box(X + q * 6.2, yb + 3.3, e * 2.6, .14, .26, .1, IR, bevel=.02); k.tube([(X + q * 6.2, yb + 3.2, e * 2.6), (X + q * 6.24, yb + 3.0, e * 2.6), (X + q * 6.14, yb + 2.94, e * 2.6)], .02, IR, 6)
        jarcia(k, X, y + .95, yb + 11.8, c.manga(X / 23) - .05, .7, 'iron#6a6458', 4); k.box(X, yb + .7, 0, 1.0, 1.3, 2.2, IR, bevel=.05)
        for z in (-.75, .75): k.cyl(X + 1.1 * sg, yb + .62, z, .26, .5, RO, 'Z', 20); [k.cyl(X + 1.1 * sg, yb + .62, z + q, .38, .05, IR, 'Z', 20) for q in (-.26, .26)]; k.box(X + 1.1 * sg, yb + .2, z, .8, .4, .8, IR, bevel=.03)
        escotilla(k, X + 3.0, yb - .1, 0, 3.0, 3.6) if sg > 0 else escotilla(k, X - .2 + 3.6, yb - .1, 0, 3.0, 3.6); escotilla(k, X - 3.6, yb - .1, 0, 3.0, 3.6) if sg > 0 else None
    xm, xp = 11.4, -13.2; top = y + 14.9; k.tube([(xm, top, 0), (xp, top, 0)], .014, 'iron#6a6458', 4); k.tube([(xm, top, 0), (22.6, c.borda(.98) + 2.2, 0)], .02, 'iron#6a6458', 4); k.tube([(xp, top, 0), (-22.9, c.borda(-.98) + 2, 0)], .02, 'iron#6a6458', 4)
    # molinete, bitas, rueda de respeto, bandera
    yc = c.borda(.8) + 2.1; k.cyl(18.2, yc + .42, 0, .22, 1.9, IR, 'Z', 18); [k.cyl(18.2, yc + .42, z, .34, .12, NEG, 'Z', 18) for z in (-1, -.35, .35, 1)]; k.box(18.2, yc + .15, 0, .7, .3, 1.7, IR, bevel=.03); [k.cyl(16.4 + dx, yc + .25, z, .11, .5, NEG, segs=14, bevel=.03) for dx in (0, .5) for z in (-1.7, 1.7)]; k.tube([(18.4, yc + .7, .35), (20, yc + .1, .5), (20.8, yc + .02, .9)], .04, NEG, 6, smooth=3)
    yp = c.borda(-.84) + 1.95; k.handwheel(-19.6, yp + .95, 0, .7, NG, 'X', 8); k.box(-19.9, yp + .5, 0, .4, 1.0, .5, NG, bevel=.03); k.cyl(-22.6, yp + 1.6, 0, .04, 3.2, 'madera#b8844c', segs=8, rot=(0, 0, .22)); G = [[(-22.95 - i * .2, yp + 3.05 - j * .24 - i * .05, .1 * sin(i * 1.1) * i / 7) for j in range(5)] for i in range(9)]; k.sheet(G, 'tela#2a4a7a', both=True)
    [k.cyl(-20.6 + dx, yp + .25, z, .11, .5, NEG, segs=14, bevel=.03) for dx in (0, .5) for z in (-1.7, 1.7)]
    for sg in (1, -1): # nombre en la amura y en la popa
        x, yy, w = c.punto(.72, c.borda(.72) + .1, .1); xb = c.punto(.86, c.borda(.86))[0]; an = math.atan2(c.manga(.66) - c.manga(.8), .14 * 23)
        with k.at(x, c.borda(.72) + 1.25, (c.manga(.72) + .1) * sg, ry=(0 if sg > 0 else PI) + an * sg): k.text('LEVANTE', .5, .03, 'loza')
    # timón y hélice
    k.box(-22.4, -.9, 0, .9, 2.6, .12, RO, bevel=.03)
vapor()

def goleta():
    """Goleta pesquera de dos palos, 22 m de casco"""
    k = P('goleta'); c = Casco(21, 5.4, 2.0, 1.15, .3, .85, 2.3, 2.6, 1.3); VE = 'lh_white#3a6a5a'; c.tira(k, -2.0, .12, 'lh_white#8a3e30', 36, 7); c.tira(k, .12, .22, BL, 36, 1, .006)
    c.tira(k, .22, lambda u: c.borda(u) + .02, VE, 36, 4); c.tira(k, lambda u: c.borda(u) - .06, lambda u: c.borda(u) + .06, BL, 36, 1, .035); c.cubierta(k, CU, 0, -.985, .985, 28)
    for sg in (1, -1):
        us = [-.98 + 1.96 * i / 30 for i in range(31)]
        for o, fl in ((0, sg < 0), (-.08, sg > 0)): k.sheet([[(c.punto(u, c.borda(u))[0], c.borda(u) + .62 * q, max(.0, c.manga(u) + o) * sg) for q in (0, 1)] for u in us], VE if o == 0 else BL, flip=fl)
        k.tube([(c.punto(u, c.borda(u))[0], c.borda(u) + .64, max(0, c.manga(u) - .04) * sg) for u in us], .06, NG, 6)
    xb = c.punto(.98, c.borda(.98))[0]; yb = c.borda(1); k.tube([(xb - 1.6, yb + .35, 0), (xb + 4.4, yb + 1.45, 0)], [.15, .08], 'madera#b8844c', 12)
    ms = [(3.4, 14.2), (-3.4, 15.6)]
    for i, (X, H) in enumerate(ms):
        y = c.borda(X / 10.5); k.cyl(X, y + H / 2, 0, .2, H, 'madera#b8844c', segs=16, r2=.1); k.ball(X, y + H + .05, 0, .13, BR, 10, 6); jarcia(k, X, y + .6, y + H * .74, c.manga(X / 10.5) + .02, .55, CABO, 4); [k.ring(X, y + q, 0, .22, .035, IR, segs=14, sides=6) for q in (1.5, H * .74)]
        L = 5.6 if i == 0 else 7.6; k.tube([(X - .25, y + 1.75, 0), (X - L, y + 2.05, 0)], [.11, .08], 'madera#b8844c', 10); k.tube([(X - .25, y + 2.35, .02), (X - L * .86, y + 2.85, .02)], [.09, .06], 'madera#b8844c', 10)
        # vela aferrada: rollo de lona con sus tomadores
        n = 22; G = []
        for a in range(n + 1): t = a / n; q = X - .3 - (L * .86 - .4) * t; r = (.27 + .05 * sin(a * 2.1)) * (1 - .45 * t) * min(1, .4 + t * 8); G.append([(q, y + 2.1 + .42 * t + r * (1.25 if sin(b * 2 * PI / 14) > 0 else .8) * sin(b * 2 * PI / 14), r * .95 * cos(b * 2 * PI / 14)) for b in range(15)])
        k.sheet(G, LONA, closed=True, both=True); [k.ring(X - .6 - (L * .86 - .8) * j / 7, y + 2.1 + .42 * j / 7, 0, .31 - .15 * j / 7, .016, CABO, 'X', 14, 5) for j in range(8)]; [k.tube([(X - L * q, y + 2.0, 0), (X, y + H * .84, 0)], .012, CABO, 4) for q in (.95, .6)]; [k.tube([(X - L * .8, y + 1.95, .05 * s), (X - L * .8 + .3, y + .5, .7 * s)], .012, CABO, 4) for s in (-1, 1)]
    (xf, hf), (xg, hg) = ms; yf = c.borda(.3); tip = (xb + 4.3, yb + 1.45, 0); [k.tube([a, b], .014, CABO, 4) for a, b in (((xf, yf + hf, 0), tip), ((xf, yf + hf * .74, 0), (xb + 2.2, yb + 1.05, 0)), ((xf, yf + hf, 0), (xg, yf + hg * .95, 0)), ((xg, yf + hg, 0), (-10.2, c.borda(-1) + .6, 1.1)), ((xg, yf + hg, 0), (-10.2, c.borda(-1) + .6, -1.1)), (tip, (xb - .1, .2, 0)))]
    # foque aferrado en el bauprés
    k.sheet([[(xb + .5 + t * 3.2, yb + .85 + t * .62 + .17 * (1 - t * .5) * sin(a), .16 * (1 - t * .5) * cos(a)) for a in (j * 2 * PI / 10 for j in range(11))] for t in (0, .2, .4, .6, .8, 1)], LONA, closed=True, both=True)
    yd = c.D; k.box(-6.2, yd + .55, 0, 2.7, 1.1, 2.1, BL, bevel=.03); k.box(-6.2, yd + 1.13, 0, 2.95, .09, 2.35, 'planks_dark', bevel=.02); [ventana(k, -6.2 + q, yd + .7, 1.06 * s, .42, .36, 'z', s) for q in (-.75, 0, .75) for s in (-1, 1)]; k.box(-4.83, yd + .52, .0, .05, .95, .7, NG, bevel=.02)
    k.handwheel(-8.5, yd + 1.15, 0, .52, NG, 'X', 8); k.box(-8.75, yd + .6, 0, .3, .9, .4, NG, bevel=.03); escotilla(k, 0.1, yd - .05, 0, 1.7, 1.7); escotilla(k, 6.0, yd + .1, 0, 1.0, 1.0); k.cyl(7.7, yd + .75, 0, .18, 1.3, NG, 'Z', 14); [k.box(7.7, yd + .55, z, .2, .9, .14, NG, bevel=.02) for z in (-.7, .7)]
    for q in (-1.4, 1.4): # dos doris apilados en cubierta
        with k.at(.2, yd + .42, q * 1.15): d = Casco(3.4, 1.0, .25, .32, .5, .16, 2.4, 2.4); d.tira(k, -.25, d.borda, 'lh_white#e0a840', 14, 4); d.canto(k, -1, 1, .02, .025, NG, 14); d.cubierta(k, MA, -.12, n=10)
    [k.ring(3.3 + a, yd + .12 + b * .06, 1.35, .3 - b * .02, .035, CABO, segs=20, sides=6) for a, b in ((0, 0), (0, 1), (.02, 2))]; [k.cyl(-1.6 + q * .62, yd + .4, -1.75, .26, .72, 'planks#b08050', segs=16) for q in range(3)]
    x, yy, w = c.punto(-.6, .9, .03)
    for sg in (1, -1):
        with k.at(6.6, 1.15, (c.punto(.63, 1.0)[2] + .1) * sg, ry=(0 if sg > 0 else PI) + .5 * sg): k.text('GAVIOTA', .28, .025, 'loza')
goleta()

# ── carros ──
def rueda(k, x, y, z, r, mat, n=12, w=.07, eje=.2): # en el plano YZ
    k.lathe([(r - .075, -w / 2), (r - .005, -w / 2), (r - .005, w / 2), (r - .075, w / 2), (r - .075, -w / 2)], mat, 32, 'X', at=(x, y, z)); k.lathe([(r - .008, -w / 2 - .003), (r + .012, -w / 2 - .003), (r + .012, w / 2 + .003), (r - .008, w / 2 + .003), (r - .008, -w / 2 - .003)], IR, 32, 'X', at=(x, y, z)); k.lathe([(0, -.13), (.055, -.13), (.09, -.05), (.1, 0), (.09, .05), (.055, .13), (0, .13)], mat, 14, 'X', at=(x, y, z)); [k.cyl(x + s * .12, y, z, .05, .05, BR, 'X', 10) for s in (-1, 1)]
    for i in range(n): a = i / n * 2 * PI + .1; k.tube([(x, y + .08 * sin(a), z + .08 * cos(a)), (x, y + (r - .06) * sin(a), z + (r - .06) * cos(a))], [.028, .02], mat, 6)
def ballesta(k, x, y, z, L=.95): [k.tube([(x, y - .02 * i + .0, z - L / 2 * (1 - i * .18)), (x, y - .1 - .02 * i, z), (x, y - .02 * i, z + L / 2 * (1 - i * .18))], .018, IR, 5, smooth=3) for i in range(3)]
def varas(k, z, y0, y1, w0=.42, L=2.2, mat=NG): [k.tube([(s * w0, y0, z), (s * w0 * 1.05, y0 + (y1 - y0) * .6, z + L * .4), (s * .34, y1, z + L)], [.045, .03, .025], mat, 8, smooth=4) for s in (-1, 1)]; k.tube([(-w0, y0, z + .05), (w0, y0, z + .05)], .035, mat, 8)
def tonel(k, x, y, z, r, h, mat='planks#b08050', eje='Y', rot=(0, 0, 0)):
    k.lathe([(0, -h / 2 + .03), (r * .78, -h / 2 + .03), (r * .8, -h / 2), (r * .84, -h / 2), (r * .95, -h * .28), (r, 0), (r * .95, h * .28), (r * .84, h / 2), (r * .8, h / 2), (r * .78, h / 2 - .03), (0, h / 2 - .03)], mat, 20, eje, at=(x, y, z), rot=rot)
    for q, f in ((-.42, .885), (-.24, .965), (.24, .965), (.42, .885)): k.lathe([(r * f, h * q - .022), (r * f + .012, h * q - .022), (r * (f + (.0 if abs(q) < .3 else .0)) + .012, h * q + .022), (r * f, h * q + .022)], IR, 20, eje, at=(x, y, z), rot=rot)
def cajon(k, x, y, z, w, h, d, ry=0, mat='planks#b98d5c', txt=None):
    with k.at(x, y, z, ry=ry):
        n = max(3, round(h / .16)); [k.box(0, h * (i + .5) / n, 0, w - .03, h / n - .006, d - .03, mat, bevel=.004) for i in range(n)]
        for a in (-1, 1):
            for b in (-1, 1): k.box(a * (w / 2 - .04), h / 2, b * (d / 2), .08, h, .03, mat, bevel=.005); k.box(a * (w / 2), h / 2, b * (d / 2 - .04), .03, h, .08, mat, bevel=.005)
            k.box(0, h - .04, a * d / 2, w - .16, .08, .026, mat, bevel=.004); k.box(0, .04, a * d / 2, w - .16, .08, .026, mat, bevel=.004)
        if txt: 
            with k.at(0, h * .5, d / 2 - .012): k.text(txt, min(.17, h * .26), .004, 'iron#2a2420')
def saco(k, x, y, z, ry=0, s=1, col='#c8b080', pie=False):
    with k.at(x, y, z, ry=ry): 
        if pie: k.soft(0, .38 * s, 0, .46 * s, .76 * s, .4 * s, 'canvas' + col, .5, 14, 8, .05); k.lathe([(.09, 0), (.05, .06), (.1, .13), (.02, .12)], 'canvas' + col, 10, at=(0, .72 * s, 0)); k.ring(0, .78 * s, 0, .055, .012, CABO, segs=10, sides=5)
        else: k.soft(0, .13 * s, 0, .8 * s, .27 * s, .46 * s, 'canvas' + col, .42, 16, 7, .05); [k.lathe([(.02, 0), (.06, .05), (.02, .1)], 'canvas' + col, 6, 'X', at=(q * .4 * s - .03, .14 * s, b * .17 * s)) for q in (-1, 1) for b in (-1, 1)]
def carretero():
    """Carro de reparto de cuatro ruedas cargado de toneles y sacos"""
    k = P('carretero'); PI_ = 'planks#8a6a42'; RJ = 'lh_white#a04a34'
    for i in range(7): k.box(-.72 + i * .24, 1.06, 0, .23, .05, 3.3, PI_, bevel=.006)
    for s in (-1, 1): k.box(s * .42, .97, 0, .1, .12, 3.4, NG, bevel=.012); rueda(k, s * .98, .62, -1.05, .62, RJ, 14); rueda(k, s * .94, .46, 1.15, .46, RJ, 12); ballesta(k, s * .72, .86, -1.05); ballesta(k, s * .7, .82, 1.15); [k.box(s * .83, 1.08 + .17 * j, 0, .03, .14, 3.3, PI_, bevel=.006) for j in (1, 2)]; [k.box(s * .85, 1.25, z, .06, .5, .07, NG, bevel=.01) for z in (-1.55, -.55, .5, 1.5)]
    for z in (-1.05, 1.15): k.box(0, .62 if z < 0 else .5, z, 1.7, .1, .1, NG, bevel=.015)
    k.ring(0, .86, 1.15, .34, .03, IR, segs=26, sides=6); k.box(0, 1.62, 1.35, 1.5, .06, .42, NG, bevel=.015); k.box(0, 1.85, 1.16, 1.5, .34, .05, NG, bevel=.015); [k.box(s * .68, 1.34, 1.35, .06, .56, .36, NG, bevel=.012) for s in (-1, 1)]; k.box(0, 1.2, 1.78, 1.5, .05, .4, PI_, rot=(-.45, 0, 0), bevel=.01); varas(k, 1.55, .72, .98, .44, 2.3)
    for z in (-1.2, -.5): [tonel(k, x, 1.52, z, .32, .86) for x in (-.4, .36)]
    tonel(k, 0, 1.4, .22, .3, .84, eje='X'); saco(k, -.1, 1.68, .22, .2); saco(k, .3, 1.09, .75, 1.5); saco(k, -.35, 1.09, .8, 1.4, col='#d8c8a0')
carretero()
def simon():
    """Coche de punto cerrado, con faroles y pescante"""
    k = P('simon'); LA = 'lh_white#20303a'; VI = 'lh_white#7a2430'; TA = 'cuero#7a3028'
    # caja: perfil lateral con fondo curvo
    per = [(-.72, .92), (-.55, .62), (.42, .62), (.62, .9), (.62, 1.95), (.5, 2.08), (-.6, 2.08), (-.74, 1.95)]
    with k.at(0, 0, 0, ry=-PI / 2): k.prism([(z, y) for z, y in per], 1.24, LA, z0=-.62, bevel=.025)
    k.box(0, 2.11, -.06, 1.34, .06, 1.5, 'cuero#26221e', bevel=.03)
    for s in (-1, 1):
        k.box(s * .63, 1.02, -.05, .02, .74, .74, VI, bevel=.008); k.box(s * .635, 1.66, -.05, .025, .56, .72, NG, bevel=.01); k.box(s * .64, 1.66, -.05, .03, .46, .62, 'window_glow', bevel=0); k.box(s * .65, 1.3, .26, .03, .04, .14, BR, bevel=.01); k.box(s * .64, 1.02, -.05, .012, .6, .6, LA, bevel=.004)
        k.box(s * .7, .42, .02, .32, .03, .3, IR, bevel=.008); k.tube([(s * .6, .62, .02), (s * .7, .44, .02)], .02, IR, 6)
        rueda(k, s * .8, .58, -.72, .58, VI, 14, .05); rueda(k, s * .74, .44, 1.0, .44, VI, 12, .05); ballesta(k, s * .55, .82, -.72); ballesta(k, s * .52, .72, 1.0, .8)
        k.box(s * .74, 1.62, .62, .16, .26, .16, BR, bevel=.02); k.box(s * .74, 1.62, .62, .165, .18, .1, 'llama', bevel=0); k.box(s * .74, 1.62, .62, .1, .18, .165, 'llama', bevel=0); k.lathe([(.1, 0), (.05, .08), (.03, .12), (.045, .16), (0, .17)], BR, 10, at=(s * .74, 1.75, .62))
        k.tube([(s * .72, 1.05, -1.02), (s * .72, 1.24, -.72), (s * .72, 1.08, -.3)], .022, LA, 6, smooth=4)
    k.box(0, 1.66, .63, .8, .5, .03, 'window_glow', bevel=0); k.box(0, 1.66, -.75, .5, .34, .03, 'window_glow', bevel=0)
    for z in (-.72, 1.0): k.box(0, .58 if z < 0 else .44, z, 1.45, .07, .07, IR, bevel=.01)
    k.tube([(0, .72, -.8), (0, .62, .2), (0, .84, .8), (0, .84, 1.15)], .05, IR, 8, smooth=4); k.ring(0, .74, 1.0, .28, .025, IR, segs=24, sides=6)
    k.box(0, 1.2, 1.0, 1.0, .5, .5, LA, bevel=.03); k.soft(0, 1.52, 1.0, 1.04, .16, .5, TA, .3, 18, 7); k.box(0, 1.7, .76, 1.0, .3, .05, TA, bevel=.02); k.box(0, .92, 1.42, 1.0, .04, .5, NG, bevel=.01); k.box(0, 1.12, 1.7, 1.0, .42, .04, 'cuero#26221e', rot=(-.3, 0, 0), bevel=.01); varas(k, 1.45, .66, .98, .44, 2.2, LA); k.tube([(.42, 1.3, 1.3), (.5, 2.1, 1.36), (.52, 2.75, 1.7)], [.014, .01, .005], NG, 5, smooth=3)
simon()
def carretilla():
    k = P('carretilla'); rueda(k, 0, .24, .62, .24, NG, 8, .05); [k.tube([(s * .1, .3, .62), (s * .22, .42, 0), (s * .3, .52, -.85)], .026, MA, 6) for s in (-1, 1)]; k.box(0, .42, -.05, .56, .03, .7, 'planks#8a6a42', bevel=.006); k.box(0, .58, .3, .56, .32, .03, 'planks#8a6a42', rot=(.35, 0, 0), bevel=.006); [k.box(s * .29, .55, -.05, .03, .24, .7, 'planks#8a6a42', rot=(0, 0, -s * .2), bevel=.006) for s in (-1, 1)]; [k.box(s * .24, .2, -.42, .05, .42, .05, MA, bevel=.008) for s in (-1, 1)]; saco(k, 0, .44, -.08, 1.57, .85)
carretilla()
# ── mercancía ──
def cajas():
    k = P('pila_cajas'); cajon(k, -.6, 0, 0, 1.0, .72, .8, .06, txt='IRON BAY'); cajon(k, .55, 0, .06, .95, .8, .85, -.05, 'planks#a87c4c', 'FRÁGIL'); cajon(k, -.45, .72, .02, .8, .6, .66, .2, 'planks#c09a68', 'TÉ'); cajon(k, .5, .8, 0, .7, .5, .6, -.18, txt='Nº 7'); cajon(k, 1.5, 0, .1, .7, .5, .6, .35, 'planks#c09a68', 'CAFÉ'); cajon(k, -.1, 0, .95, .62, .42, .5, .4, txt='CLAVOS')
    k.tube([(-1.06, 1.1, .3), (-1.02, 1.3, .1), (-.5, 1.34, .0), (0, 1.32, .1)], .014, CABO, 5, smooth=3)
cajas()
def sacos():
    k = P('pila_sacos'); 
    for j, n in enumerate((4, 3, 2)):
        for i in range(n): [saco(k, (i - (n - 1) / 2) * .5 + random.uniform(-.03, .03), j * .235, z + random.uniform(-.04, .04), PI / 2 + random.uniform(-.1, .1), 1, random.choice(('#c8b080', '#bfa676', '#d4c194'))) for z in ((-.42, .42) if j < 2 else (0,))]
    saco(k, 1.35, 0, .2, .3, 1, '#d4c194', True); saco(k, 1.5, 0, -.35, 1.3, .95, '#c8b080', True)
sacos()
def barriles():
    k = P('pila_barriles'); [tonel(k, x, .3, 0, .3, .88, eje='Z') for x in (-.62, 0, .62)]; [tonel(k, x, .82, 0, .3, .88, eje='Z', mat='planks#c09468') for x in (-.31, .31)]; [k.box(s * .98, .06, z, .14, .12, .2, MA, bevel=.01) for s in (-1, 1) for z in (-.3, .3)]; tonel(k, 1.55, .44, .1, .32, .88); tonel(k, -1.6, .44, -.12, .32, .88, 'planks#d0a478')
barriles()
def cabos():
    k = P('rollo_cabo'); [k.ring(0, .045 + j * .085, 0, .48 - (j % 2) * .015, .046, CABO, segs=30, sides=8) for j in range(5)]; [k.ring(0, .045, 0, .38 - j * .09, .046, CABO, segs=24, sides=8) for j in range(3)]; k.tube([(.47, .05, .1), (.8, .045, .4), (.7, .045, .9), (1.2, .045, 1.1)], .045, CABO, 8, smooth=5)
    [k.ring(1.0, .035 + j * .06, -.35, .26, .033, 'canvas#c8b48a', segs=22, sides=7) for j in range(4)]
cabos()
def nasas():
    k = P('nasas')
    def nasa(x, y, z, ry):
        with k.at(x, y, z, ry=ry):
            [k.box(0, .03, q, .8, .04, .05, MA, bevel=.006) for q in (-.2, 0, .2)]
            for u in (-.38, 0, .38): k.tube([(u, .04, -.24), (u, .3, -.2), (u, .42, 0), (u, .3, .2), (u, .04, .24)], .014, MA, 6, smooth=4)
            for a in range(9): t = PI * a / 8; k.tube([(-.4, .05 + .36 * sin(t), .24 * cos(t)), (.4, .05 + .36 * sin(t), .24 * cos(t))], .009, MA, 5)
            for s in (-1, 1): k.ring(s * .38, .2, 0, .09, .01, CABO, 'X', 12, 5); [k.tube([(s * .38, .2 + .09 * sin(a), .09 * cos(a)), (s * .38, .2 + .2 * sin(a), .2 * cos(a))], .005, CABO, 4) for a in (j * PI / 4 for j in range(8))]
    for p in ((-.5, 0, 0, .05), (.42, 0, .02, -.08), (-.05, 0, .6, .1), (-.45, .42, .05, -.1), (.4, .42, 0, .1), (0, .84, .02, .02)): nasa(*p)
    [k.lathe([(0, -.13), (.08, -.09), (.12, 0), (.08, .09), (0, .13)], m, 12, at=(x, .12, z)) for x, z, m in ((.95, .4, 'loza#d84a30'), (1.1, .15, 'loza#e8dcb8'), (.9, .7, 'loza#d84a30'))]
    # red extendida en su caballete
    [k.tube([(-1.9 + q, 0, .3), (-1.9 + q, 1.2, 0), (-1.9 + q, 0, -.3)], .03, MA, 6) for q in (-.8, .8)]; k.tube([(-2.85, 1.2, 0), (-.95, 1.2, 0)], .032, MA, 7)
    for i in range(16): x = -2.75 + i * .113; k.tube([(x, .15 + .1 * sin(i), .17 + .05 * sin(i * 2)), (x + .02, .7, .1), (x, 1.24, 0), (x - .02, .6, -.1), (x, .2 + .1 * cos(i * 1.7), -.16)], .006, 'canvas#7a6a4a', 4)
    for j in range(1, 11): y = 1.2 - j * .1; k.tube([(-2.78 + i * .228, y + .015 * sin(i + j), (1.2 - y) * .17 + .01) for i in range(8)], .006, 'canvas#7a6a4a', 4); k.tube([(-2.78 + i * .228, y + .015 * cos(i + j), -(1.2 - y) * .17 - .01) for i in range(8)], .006, 'canvas#7a6a4a', 4)
nasas()
def equipaje():
    """Carretilla de andén con baúles y maletas"""
    k = P('equipaje'); [k.box(-.36 + i * .24, .5, 0, .23, .04, 1.7, 'planks#7a5a38', bevel=.005) for i in range(4)]; [k.box(s * .4, .44, 0, .06, .08, 1.7, NG, bevel=.01) for s in (-1, 1)]; [rueda(k, s * .52, .3, -.3, .3, 'iron#4a3a30', 10, .05) for s in (-1, 1)]; k.cyl(0, .3, -.3, .025, 1.0, IR, 'X', 8); [k.box(s * .36, .22, .72, .05, .44, .05, NG, bevel=.01) for s in (-1, 1)]; [k.tube([(s * .36, .5, -.84), (s * .36, 1.1, -.95)], .02, IR, 6) for s in (-1, 1)]; k.tube([(-.36, 1.1, -.95), (.36, 1.1, -.95)], .022, NG, 7)
    def baul(x, y, z, w, h, d, mat, ry=0):
        with k.at(x, y, z, ry=ry):
            k.box(0, h * .36, 0, w, h * .72, d, mat, bevel=.015); k.box(0, h * .86, 0, w, h * .27, d, mat, bevel=.05)
            for q in (-.42, 0, .42): k.box(q * w, h * .5, 0, .04, h + .012, d + .014, MA, bevel=.008)
            for a in (-1, 1):
                for b in (-1, 1): [k.box(a * w / 2, yy, b * d / 2, .06, .06, .06, BR, bevel=.014) for yy in (.03, h * .7, h - .04)]
            k.box(0, h * .7, d / 2 + .01, .08, .12, .02, BR, bevel=.006); [k.tube([(a * (w / 2), h * .45, -.08), (a * (w / 2 + .05), h * .4, 0), (a * (w / 2), h * .45, .08)], .012, 'cuero#5a3420', 6, smooth=3) for a in (-1, 1)]
    baul(0, .52, -.42, .86, .5, .52, 'cuero#6a4a30'); baul(.02, .52, .25, .8, .42, .5, 'cuero#3a4a44', .06); baul(-.05, 1.02, -.42, .66, .3, .4, 'cuero#8a5a34', -.1)
    k.box(.1, 1.07, .22, .5, .26, .18, 'cuero#7a4a2a', rot=(0, .3, 0), bevel=.03); k.tube([(.02, 1.2, .25), (.05, 1.26, .23), (.16, 1.26, .2), (.19, 1.2, .19)], .012, 'cuero#4a2a18', 6, smooth=3); k.lathe([(0, 0), (.17, 0), (.175, .02), (.175, .2), (.18, .2), (.18, .26), (0, .275)], 'terciopelo#7a3a4a', 20, at=(-.2, 1.32, -.42)); saco(k, .1, .5, .78, 0, .5)
equipaje()
def anuncios():
    """Columna de anuncios"""
    k = P('columna_anuncios'); VE = 'lh_white#2f5a48'; k.lathe([(.78, 0), (.78, .12), (.7, .16), (.66, .42), (.6, .46)], VE, 28); k.cyl(0, 1.75, 0, .57, 2.6, 'canvas#d8c8a4', segs=28, caps=False); k.lathe([(.58, 3.0), (.7, 3.05), (.78, 3.14), (.78, 3.24), (.66, 3.3), (.64, 3.42), (.5, 3.62), (.3, 3.74), (.2, 3.8), (.16, 3.9), (.05, 4.0), (.07, 4.08), (0, 4.24)], VE, 28); [k.box(.79 * cos(a), 3.27, .79 * sin(a), .1, .2, .1, BR, rot=(0, -a, 0), bevel=.03) for a in (i * PI / 4 for i in range(8))]
anuncios()
def fuente_pared():
    """Surtidor de hierro con pila para las caballerías"""
    k = P('surtidor'); k.box(0, .3, .5, 1.7, .6, .9, 'sillar', bevel=.03); k.box(0, .56, .5, 1.4, .1, .62, 'losa#5a5850', bevel=0); k.box(0, .585, .5, 1.38, .02, .6, 'vidrio', bevel=0); k.lathe([(.3, 0), (.3, .12), (.2, .18), (.16, .3), (.15, 1.5), (.2, 1.56), (.22, 1.66), (.14, 1.8), (.05, 1.86), (.07, 1.94), (0, 2.02)], 'lh_white#2f5a48', 18, at=(0, 0, -.1)); k.tube([(0, 1.25, 0), (0, 1.3, .3), (0, 1.12, .36)], .035, BR, 8, smooth=3); k.tube([(.14, 1.5, -.1), (.42, 1.62, -.1), (.5, .95, -.02)], .022, IR, 6, smooth=3)
    for s in (-1, 1): k.box(s * .78, .3, .5, .16, .66, .96, 'sillar', bevel=.03)
fuente_pared()
def flores():
    """Puesto de flores con toldo"""
    k = P('puesto_flores'); [k.box(x, (2.3 if z < 0 else 2.02) / 2, z, .06, 2.3 if z < 0 else 2.02, .06, MA, bevel=.01) for x in (-.95, .95) for z in (-.5, .5)]
    for i in range(10):
        x = -1.08 + i * .24; c = 'tela#b8483a' if i % 2 else 'tela#efe6d2'; k.sheet([[(x + q * .24, 2.42 - .05 * 0, -.62), (x + q * .24, 2.2, 0), (x + q * .24, 1.95, .85), (x + q * .24, 1.76, .87)] for q in (0, 1)], c, both=True, flip=True)
    for j, (y, z) in enumerate(((.35, .5), (.68, .12), (1.0, -.28))): k.box(0, y, z, 1.9, .04, .42, 'planks#7a5a38', bevel=.006); k.box(0, y - .1, z + .2, 1.9, .16, .025, 'paint_green', bevel=.006)
    col = ('#d84a4a', '#f0c040', '#e88ab0', '#f4f0e8', '#a060c0', '#e87838')
    for j, (y, z) in enumerate(((.37, .5), (.7, .12), (1.02, -.28))):
        for i in range(7):
            x = -.8 + i * .267; k.lathe([(0, 0), (.075, 0), (.1, .2), (.085, .2), (0, .16)], random.choice(('iron#8a9094', 'rooftile', 'iron#5a7a6a')), 12, at=(x, y, z)); c = random.choice(col)
            for q in range(15): a = q * 2.4; r = .1 * math.sqrt(q / 15) * 1.25; X, Z, Y = x + r * cos(a), z + r * sin(a), y + .3 + .06 * cos(r * 14) + random.uniform(-.02, .03); k.tube([(x + r * .4 * cos(a), y + .16, z + r * .4 * sin(a)), (X, Y, Z)], .004, 'tela#4a7a3a', 4); k.lathe([(0, -.012), (.022, 0), (.032, .018), (.018, .024), (0, .016)], 'tela' + c, 7, at=(X, Y, Z)); q % 3 or k.lathe([(.0, 0), (.05, .02), (0, .05)], 'tela#4a7a3a', 5, at=(X * .7 + x * .3, Y - .07, Z * .7 + z * .3))
flores()
def buzon(): k = P('buzon'); k.lathe([(.26, 0), (.26, .1), (.2, .14), (.2, 1.15), (.25, 1.18), (.25, 1.26), (.17, 1.36), (.05, 1.42), (0, 1.46)], 'lh_white#a83428', 24); k.box(0, 1.02, .2, .22, .035, .04, NEG, bevel=.01); k.box(0, 1.07, .205, .26, .03, .05, BR, bevel=.008); k.box(0, .62, .195, .26, .42, .03, 'lh_white#8c2a20', bevel=.01); k.box(0, .84, .212, .16, .08, .01, 'loza', bevel=0)
buzon()
def atraque(): # raíles de bulto: traviesa de amarre para los caballos
    k = P('amarradero'); [k.cyl(x, .55, 0, .06, 1.1, IR, segs=12, bevel=.01) for x in (-1.2, 1.2)]; [k.ball(x, 1.16, 0, .085, IR, 12, 8) for x in (-1.2, 1.2)]; k.cyl(0, .92, 0, .035, 2.4, IR, 'X', 10); [k.ring(x, .84, 0, .06, .01, IR, 'Z', 14, 5) for x in (-.6, 0, .6)]
atraque()
print(len(PIECES), 'piezas', {k.name: k.tris() for k in PIECES}); exporta(OUTF, .5, 10)
