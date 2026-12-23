"""Tren de vapor: Mikado RENFE 141F-2111 «Galicia» (North British, 1953), su ténder de fuel y un coche de viajeros.
   Ejes glTF: avanza hacia +X, centrado en Z = 0, origen a ras de suelo en el centro de cada vehículo.
   La Mikado se modela en metros reales (y = 0 en la cabeza del raíl) y se reduce por S = 1.2 / 1.668: el ancho ibérico cae justo en la vía del juego.
   python3 build_train.py [locomotive tender wagon] [--draft]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *

DRAFT = '--draft' in sys.argv
COMPANY = 'RENFE'
RAIL, GZ, S = .20, .60, 1.2 / 1.668
pi = math.pi; R = random.uniform
UV = dict(black=.42, grime=.5, red=.45, steel=1.0, brass=1.0, copper=1.0, wood=1.0, varnish=1.0, dark=1.0, cream=1.0, maroon=1.0, roof=.4, paint=.6, decal=1.0)
GRAIN = ('wood', 'varnish', 'cream', 'maroon', 'dark')
SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
# nombre → (material común, color por vértice)
TINTS = {
    'brass': ('steel', '#d6a552'), 'copper': ('steel', '#c9805a'), 'bright': ('steel', '#cfceca'), 'tire': ('steel', '#8f8a82'), 'rod': ('steel', '#cbc7c0'),
    'green': ('paint', '#2b5a38'), 'line': ('paint', '#d8b978'), 'gold': ('steel', '#e0b45c'), 'white': ('paint', '#efe9da'), 'blue': ('paint', '#3f9fce'), 'plate': ('paint', '#b02a1c'), 'ochre': ('paint', '#c98f34'),
    'roof': ('paint', '#7b7f7d'), 'leather': ('paint', '#5b3220'), 'glassy': ('paint', '#20262a'),
    'varnish': ('wood', '#b57c54'), 'dark': ('wood', '#7c5f4a'), 'maroon': ('cream', '#84282a'), 'ivory': ('cream', '#eadfc2'),
}
def materials():
    m = {'black': pbr_material('loco_black', 'loco_black'), 'grime': pbr_material('loco_grime', 'loco_grime'), 'red': pbr_material('loco_red', 'loco_red'), 'steel': pbr_material('loco_steel', 'loco_steel'),
         'paint': pbr_material('paint', 'paint'), 'wood': pbr_material('wood', 'wood'), 'cream': pbr_material('paintwood', 'paintwood'), 'decal': decal_material()}
    return m
K = G = D = MAT = None
def new(name, scale=1.0): return Kit(name, MAT, UV, GRAIN, TINTS, scale)
def glass(poly, z, d=.008): G.M = K.M; G.prism(poly, d, 'glow', z0=z)
def dirt(): D.M = K.M; return D
def disc(r, n=20, cx=0, cy=0): return [(cx + r * math.cos(2 * pi * i / n), cy + r * math.sin(2 * pi * i / n)) for i in range(n)]
def rrect(x0, y0, x1, y1, r=.05, n=4, top=True, bot=True):
    p = []
    for cx, cy, a, on in ((x1, y0, -pi / 2, bot), (x1, y1, 0, top), (x0, y1, pi / 2, top), (x0, y0, pi, bot)):
        if not on: p.append((cx, cy)); continue
        ox = cx - r if cx == x1 else cx + r; oy = cy - r if cy == y1 else cy + r
        p += [(ox + r * math.cos(a + pi / 2 * i / n), oy + r * math.sin(a + pi / 2 * i / n)) for i in range(n + 1)]
    return p
def lining(poly, w=.012, z=0, mat='line'):
    """Filete pintado: banda plana cerrada siguiendo el contorno, apenas por encima de la chapa."""
    c = [V((a, b)) for a, b in poly]; n = len(c); v, f = [], []
    for i in range(n):
        a, b = (c[i] - c[i - 1]).normalized(), (c[(i + 1) % n] - c[i]).normalized(); t = V((-(a.y + b.y), a.x + b.x)).normalized(); k = 1 / max(.5, t.dot(V((-a.y, a.x))))
        v += [(c[i].x, c[i].y, z), (c[i].x + t.x * w * k, c[i].y + t.y * w * k, z)]
    for i in range(n): j = (i + 1) % n; f.append([2 * i, 2 * j, 2 * j + 1, 2 * i + 1])
    K.emit(v, f, [[(0, 0)] * 4] * n, [[(0, 0, 1)] * 4] * n, mat)
SIDE = lambda s: dict(ry=0 if s > 0 else pi)      # plano XY mirando al costado ±Z


def pipe(pts, r, mat='black', segs=8, smooth=4, fl=()):
    """Tubo con bridas/uniones en los índices `fl`."""
    K.tube(pts, r, mat, segs, smooth=smooth)
    for i in fl: K.ball(*pts[i], r * 1.7, 'brass' if mat in ('copper', 'brass') else mat, 8, 5)
def plate(x, y, z, w, h, txt, size, side=1, bg='plate', fg='gold', font=SANS, ry=None):
    """Placa de fundición con letras en relieve."""
    with K.at(x, y, z, ry=(0 if side > 0 else pi) if ry is None else ry):
        K.box(0, 0, 0, w, h, .02, fg, bevel=.006); K.box(0, 0, .007, w - .03, h - .03, .012, bg, bevel=.002)
        with K.at(0, 0, .012): K.text(txt, size, .008, fg, font=font, res=1, width=w - .06)

# ───────────── Desgaste: tinte por vértice según zona, orientación, oclusión y azar de la pieza ─────────────
def grime_fn(kind, chimney=None, axle=.6):
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))
    def f(name, p, n, ao, r):
        nz = noise(p, 2.2, 1); fine = noise(p, 9, 2); cav = .42 + .58 * ss(0, .75, ao); v = cav * (.86 + .22 * r) * (.84 + .3 * nz)
        low = 1 - ss(.35, 1.35, p.y); c = [v, v, v]
        if name in ('decal', 'glow'): return (1, 1, 1)
        if chimney:       # hollín: cae hacia atrás desde la chimenea, sobre todo en lo que mira arriba
            d = chimney - p.x; soot = ss(-.6, .3, d) * (1 - .55 * ss(1.5, 8, d)) * ss(-.1, .8, n.y) * ss(1.9, 2.6, p.y); c = [q * (1 - .5 * soot) for q in c]
        if name == 'black': dust = low * (.5 + .7 * nz); c = [c[0] * (1.0 + .75 * dust), c[1] * (1.0 + .6 * dust), c[2] * (1.0 + .38 * dust)]
        elif name == 'grime': c = [q * (.62 + .75 * low * nz + .25 * fine) for q in c]
        elif name in ('steel', 'bright', 'brass', 'copper', 'gold', 'tire', 'rod'): o = ss(.45, .75, nz) * .5 + .3 * (1 - cav); c = [c[0] * (1 - .55 * o), c[1] * (1 - .66 * o), c[2] * (1 - .8 * o)]
        elif name == 'red': c = [c[0] * (1 - .3 * low * nz), c[1] * (1 - .1 * low), c[2]]
        else:             # pinturas claras y maderas: polvo abajo, mugre en rincones
            d = low * (.35 + .5 * nz) + .35 * (1 - ss(.2, .8, ao)); c = [c[0] * (1 - .42 * d), c[1] * (1 - .52 * d), c[2] * (1 - .64 * d)]
        return c
    return f

def wheelset_w(name, r, spokes, crank=0, color='red', inner=0.045):
    """crank = radio de la muñequilla. Lado derecho (+Z) a 0°, lado izquierdo (-Z) a 90°."""
    global K; q36 = 36 if crank else 28
    K = new(name); K.cyl(0, 0, 0, inner, 1.1, 'steel', 'Z', 14)
    for s, th in ((1, 0), (-1, pi / 2)):
        with K.at(0, 0, s * GZ, rz=th, s=(1, 1, s)):
            K.lathe([(r - .06, -.05), (r + .026, -.05), (r + .026, -.036), (r + .005, -.022), (r, -.01), (r - .003, .05), (r - .05, .055), (r - .06, .05), (r - .06, -.05)], 'steel', q36, 'Z', crease=30)
            K.lathe([(r - .095, -.035), (r - .059, -.035), (r - .059, .035), (r - .095, .035), (r - .095, -.035)], color, q36, 'Z', crease=30)
            for i in range(spokes):
                a = 2 * pi * (i + .5) / spokes; c, q = math.cos(a), math.sin(a); K.tube([(c * .05, q * .05, 0), (c * (r - .09), q * (r - .09), 0)], [.026, .017], color, 6, caps=False)
            K.lathe([(0, -.05), (.085, -.05), (.09, -.03), (.09, .04), (.075, .055), (.05, .055), (.05, .066), (0, .066)], color, 18, 'Z', crease=30)
            K.lathe([(.05, .066), (.05, .07), (0, .07)], 'steel', 14, 'Z')
            if crank:
                K.prism([(-.02, -.095), (crank, -.07)] + [(crank + .07 * math.cos(t), .07 * math.sin(t)) for t in (-pi / 3, -pi / 6, 0, pi / 6, pi / 3)] + [(crank, .07), (-.02, .095)], .05, color, z0=.015, bevel=.008)
                a0 = .62; ro = r - .085            # contrapeso
                arc = [(-ro * math.cos(t), -ro * math.sin(t)) for t in (a0 * (2 * i / 8 - 1) * 1.25 for i in range(9))]; K.prism(arc, .07, color, z0=-.03, bevel=.008)
                K.lathe([(.042, .06), (.042, .11), (0, .11)], 'steel', 14, 'Z', (crank, 0, 0))
    return K

def axlebox(x, y, z, s=1):
    K.box(x, y, z, .16, .18, .09, 'black', bevel=.014); K.box(x, y - .01, z + s * .05, .11, .11, .03, 'black', bevel=.012)
    for a in (-1, 1):
        K.box(x + a * .1, y + .02, z, .035, .3, .07, 'black', bevel=.006); K.bolt(x + a * .04, y + .055, z + s * .055, .011, 'steel', 'z' if s > 0 else '-z')
def buffers(x, d, y=.95, L=.38, z=GZ):
    """Topes; d = sentido (+1 / -1), L = saliente."""
    for s in (-1, 1):
        with K.at(x, y, s * z, ry=0 if d > 0 else pi):
            K.box(.01, 0, 0, .02, .26, .26, 'black', bevel=.006); K.lathe([(.11, .02), (.11, .04), (.075, .06), (.065, L * .55), (.075, L * .57), (.075, L * .62), (.05, L * .62)], 'black', 18, 'X', crease=30)
            K.cyl(L * .75, 0, 0, .042, L * .5, 'steel', 'X', 12); K.lathe([(.045, L - .055), (.15, L - .035), (.165, L - .022), (.165, L - .012), (.13, L - .003), (0, L)], 'steel', 24, 'X', crease=30)
            for a in (-1, 1):
                for b in (-1, 1): K.bolt(.02, a * .1, b * .1, .013, 'steel', 'x')
def lamp(x, y, z, s=1.0, d=1, post=True, r=.15):
    """Farol cilíndrico de latón con lente encendida (la lente va en windowGlass)."""
    with K.at(x, y, z, ry=0 if d > 0 else pi):
        q = r * s
        K.lathe([(0, -q * .95), (q * .7, -q * .95), (q * .86, -q * .8), (q * .86, q * .55), (q * 1.02, q * .62), (q * 1.06, q * .8), (q * .98, q * .92), (q * .88, q * .86)], 'black' if s > .8 else 'red', 24, 'X', crease=35)
        K.ring(q * .86, 0, 0, q * .97, q * .075, 'brass', 'X', 24, 6); K.lathe([(q * .3, q * .82), (q * .3, q * 1.1), (q * .42, q * 1.12), (q * .42, q * 1.2), (q * .2, q * 1.35), (0, q * 1.38)], 'brass', 14, at=(-q * .2, 0, 0))
        G.M = K.M; G.lathe([(q * .9, q * .8), (q * .6, q * .93), (0, q)], 'glow', 24, 'X', crease=80)
        if post: K.box(-q * .1, -q * 1.02, 0, q * 1.2, q * .3, q * .9, 'black', bevel=.01)
        K.tube([(-q * .6, q * .5, -q * .5), (-q * .3, q * 1.5, -q * .0), (-q * .6, q * .5, q * .5)], q * .05, 'brass', 5, smooth=4) if s < .8 else None
def rivets(p0, p1, n, r=.011, mat='black', d='z'):
    p0, p1 = V(p0), V(p1)
    for i in range(n): p = p0.lerp(p1, i / max(1, n - 1)); K.rivet(p.x, p.y, p.z, r, mat, d, 5)
def grab(p0, p1, off, r=.012, mat='steel'):
    """Asidero recto separado de la chapa por dos soportes."""
    p0, p1, o = V(p0), V(p1), V(off); d = (p1 - p0).normalized(); K.tube([p0 + o - d * .03, p1 + o + d * .03], r, mat, 8)
    for p in (p0, p1): K.tube([p, p + o], r * .8, mat, 6); K.ball(*(p + o), r * 1.6, mat, 8, 5)
def steps(x, z, ys, top, w=.34, s=1):
    for q in (-1, 1): K.box(x + q * (w / 2 - .02), (top + ys[0]) / 2, z, .03, top - ys[0] + .02, .035, 'black', bevel=.005)
    for y in ys: K.box(x, y, z + s * .05, w, .025, .2, 'dark', bevel=.006); K.box(x, y - .02, z + s * .15, w, .03, .012, 'black', bevel=.003)


# ═════════════ MIKADO 141F-2111 ═════════════
# Cotas reales (m) medidas sobre la foto lateral y las distancias publicadas: base total 10.85, rígida 5.12, ruedas de 1.56, altura 4.44
WX = (2.69, .983, -.723, -2.43); LEAD, TRAIL = 5.49, -5.36
WR, CRK, TG = .78, .355, .834          # radio de rodadura, manivela, semiancho de vía
ROD = 3.24                              # biela motriz
ECC, ECA, LINK, LFOOT = .28, math.radians(64), (1.09, 1.45), .66          # contramanivela y corredera Walschaerts
EROD = math.hypot(LINK[0] - WX[2], LINK[1] - LFOOT - WR)
VX, VY = 2.95, 1.47                     # cabeza de la palanca de avance
BY, BR = 3.05, .90                      # caldera: centro y radio
THETA = math.radians(205)               # posición inicial de la manivela derecha

def motion(th):
    """Cinemática del lado cuya manivela está a `th`: orígenes y giros (metros reales, y sobre el raíl)."""
    px, py = WX[2] + CRK * math.cos(th), WR + CRK * math.sin(th); phi = math.asin((WR - py) / ROD); hx = px + ROD * math.cos(phi)
    ex, ey = WX[2] + ECC * math.cos(th + ECA), WR + ECC * math.sin(th + ECA); dx, dy = LINK[0] - ex, LINK[1] - ey; q = math.hypot(dx, dy)
    a = math.acos((q * q + LFOOT ** 2 - EROD ** 2) / (2 * q * LFOOT)); fa = math.atan2(-dy, -dx) + a; fx, fy = LINK[0] + LFOOT * math.cos(fa), LINK[1] + LFOOT * math.sin(fa)
    lk = fa + pi / 2; v = .16 * math.sin(lk); cl = math.asin((hx + .45 - (VX + v)) / .97)
    return dict(pin=(px, py), rod=phi, head=hx, ecc=(ex, ey), erod=math.atan2(fy - ey, fx - ex), link=lk, valve=v, lever=cl)

def mk_wheel(r, spokes, crank=False, main=False, big=True):
    """Eje montado: llanta de acero, radios de sección ovalada, cubo, muñequilla y contrapeso. Lado +Z a 0°, lado -Z a 90°."""
    global K
    K = new('w', S); K.cyl(0, 0, 0, .095, 1.6, 'grime', 'Z', 14)
    n = 34 if big else 24
    for s, th in ((1, 0), (-1, pi / 2)):
        with K.at(0, 0, s * TG, rz=th, s=(1, 1, s)):
            K.lathe([(r - .075, -.07), (r + .03, -.07), (r + .032, -.052), (r + .012, -.036), (r + .002, -.024), (r - .006, .07)], 'tire', n, 'Z', crease=34)
            K.lathe([(r - .006, .07), (r - .068, .072), (r - .076, .05)], 'grime', n, 'Z', crease=30)
            K.lathe([(r - .074, .05), (r - .13, .05), (r - .13, -.05), (r - .074, -.05)], 'grime', n, 'Z', crease=30)
            hub = .16 if big else .13
            for i in range(spokes):
                a = 2 * pi * (i + .5) / spokes; c, q = math.cos(a), math.sin(a)
                with K.at(0, 0, 0, rz=a): K.prism([(hub * .8, -.038), (r - .12, -.024), (r - .12, .024), (hub * .8, .038)], .05, 'grime', z0=-.022, bevel=.016, smooth=70, back=False)
            K.lathe([(0, -.06), (hub, -.06), (hub + .012, -.04), (hub, .075), (.1, .09)], 'grime', 16, 'Z', crease=34); K.lathe([(.1, .088), (.1, .1), (.03, .1), (.02, .085), (0, .085)], 'rod', 14, 'Z')
            if crank:
                K.prism([(-.03, -.17), (CRK * .6, -.14)] + [(CRK + .115 * math.cos(t), .115 * math.sin(t)) for t in (-pi / 2.4, -pi / 4, 0, pi / 4, pi / 2.4)] + [(CRK * .6, .14), (-.03, .17)], .1, 'grime', z0=-.02, bevel=.016)
                a0 = .82 if main else .5; ro = r - .11; K.prism([(-ro * math.cos(t), -ro * math.sin(t)) for t in (a0 * (2 * i / 10 - 1) for i in range(11))], .12, 'grime', z0=-.05, bevel=.012)
                K.lathe([(.07, .07), (.07, .32 if main else .2), (0, .32 if main else .2)], 'rod', 14, 'Z', (CRK, 0, 0))
            if main:          # contramanivela: solidaria con el eje
                ex, ey = ECC * math.cos(ECA) - CRK, ECC * math.sin(ECA); a = math.atan2(ey, ex); L = math.hypot(ex, ey)
                with K.at(CRK, 0, 0, rz=a): K.prism([(0, -.085), (L, -.055), (L + .05, 0), (L, .055), (0, .085), (-.085, 0)], .05, 'rod', z0=.32, bevel=.01); K.lathe([(.04, .37), (.04, .45), (0, .45)], 'rod', 12, 'Z', (L, 0, 0)); K.bolt(0, 0, .37, .035, 'rod')
    return K

def mk_boss(x, y, r, z0, d, mat='rod', cup=True):
    K.lathe([(r, z0), (r, z0 + d - .008), (r - .008, z0 + d), (r * .58, z0 + d + .012), (0, z0 + d + .012)], mat, 14, 'Z', (x, y, 0))
    if cup: K.lathe([(.024, 0), (.032, .05), (0, .066)], 'brass', 8, at=(x, y + r * .96, z0 + d / 2))
def mk_bar(L, h0, h1, z0, d, red=True, a=.12, b=.12, x0=0):
    """Biela de sección en I: cantos de acero pulido y alma roja rehundida."""
    K.prism([(x0, -h0), (x0 + L, -h1), (x0 + L, h1), (x0, h0)], d, 'rod', z0=z0, bevel=.008)
    if red: K.prism([(x0 + a, -h0 * .55), (x0 + L - b, -h1 * .55), (x0 + L - b, h1 * .55), (x0 + a, h0 * .55)], .003, 'plate', z0=z0 + d - .001)

def mikado_motion(parts):
    """Bielas y distribución Walschaerts: cada pieza con origen en su articulación, sin girar; el giro inicial va en el nodo."""
    global K
    for s, sd, th in ((1, 'R', THETA), (-1, 'L', THETA + pi / 2)):
        m = motion(th); mir = dict(s=(1, 1, s)); w = lambda x, y: (x * S, RAIL + y * S, 0)
        def part(name, o, rot=0):
            global K
            K = new(f'{name}_{sd}', S); parts.append((K.name, K, w(*o), rot)); return K.at(0, 0, 0, **mir)
        with part('rod_coupling', m['pin']):
            X = [x - WX[2] for x in WX]
            for i in range(3): L = X[i] - X[i + 1]; mk_bar(L, .058, .058, .985, .05, red=False, x0=X[i + 1]); K.box(X[i + 1] + (.2 if i != 1 else L - .2), 0, 1.0, .1, .15, .07, 'rod', bevel=.012)
            for i, x in enumerate(X): mk_boss(x, 0, .12, .975, .075, cup=True); K.lathe([(.05, 1.06), (.05, 1.072), (0, 1.072)], 'plate', 12, 'Z', (x, 0, 0)) if i != 2 else None
        with part('rod_connecting', m['pin'], m['rod']):
            mk_bar(ROD, .10, .07, 1.075, .06, a=.26, b=.2); K.box(0, 0, 1.105, .3, .27, .085, 'rod', bevel=.018); mk_boss(0, 0, .13, 1.07, .09); mk_boss(ROD, 0, .085, 1.065, .08)
            for q in (-1, 1): K.box(.2, q * .1, 1.105, .12, .05, .075, 'rod', bevel=.008); K.bolt(.2, .125, 1.105 + q * .02, .018, 'rod', 'y')
        with part('rod_piston', (m['head'], WR)):       # cruceta, vástago, brazo y bieleta de unión: solo se mueve en X
            K.box(0, .1, 1.105, .3, .3, .16, 'rod', bevel=.016); K.box(0, .285, 1.105, .46, .1, .15, 'rod', bevel=.012); K.box(0, .285, 1.105, .47, .03, .17, 'brass', bevel=.004); K.cyl(0, 0, 1.12, .055, .17, 'rod', 'Z', 14, bevel=.01)
            K.cyl(.98, 0, 1.105, .048, 1.8, 'bright', 'X', 16); K.lathe([(.05, .13), (.085, .14), (.085, .24), (.05, .27)], 'rod', 16, 'X', (0, 0, 1.105)); K.lathe([(.03, 0), (.03, .05), (.04, .055), (.04, .1), (0, .11)], 'brass', 10, at=(-.05, .36, 1.1))
            K.prism([(-.06, .05), (.06, .05), (.05, -.3), (-.05, -.3)], .035, 'rod', z0=1.19, bevel=.006); mk_boss(0, -.28, .055, 1.2, .05, cup=False); 
            with K.at(0, -.28, 0): mk_bar(.45, .034, .03, 1.225, .03, red=False); mk_boss(.45, 0, .05, 1.215, .05, 'plate', cup=False); K.lathe([(.03, 1.25), (.03, 1.262), (0, 1.262)], 'plate', 10, 'Z')
        with part('rod_lever', (VX + m['valve'], VY), m['lever']):       # palanca de avance
            K.prism([(-.045, .1), (.045, .1), (.05, -.12), (.03, -.97), (-.03, -.97), (-.05, -.12)], .032, 'rod', z0=1.262, bevel=.007); mk_boss(0, 0, .055, 1.255, .045, cup=False); mk_boss(0, .08, .04, 1.255, .045, cup=False); mk_boss(0, -.97, .048, 1.255, .045, cup=False)
        with part('rod_radius', (VX + m['valve'], VY)):                    # barra de la corredera al vástago del distribuidor
            L = VX - LINK[0]; mk_bar(L + .12, .036, .04, 1.3, .034, a=.25, b=.12, x0=-L - .1); mk_boss(0, 0, .045, 1.295, .045, cup=True); K.cyl(.5, -.09, 1.14, .032, .9, 'bright', 'X', 12)
        with part('rod_link', LINK, m['link']):                            # corredera
            a = [(.055 + .02 * (1 - (t / 4) ** 2), t / 4 * .42) for t in range(-4, 5)]; K.prism([(x + .07 - .11 * (y / .42) ** 2, y) for x, y in a] + [(x - .07 - .11 * (y / .42) ** 2, y) for x, y in reversed(a)], .05, 'rod', z0=1.235, bevel=.008, holes=[[(x + .012 - .11 * (y / .42) ** 2, y * .78) for x, y in a] + [(x - .035 - .11 * (y / .42) ** 2, y * .78) for x, y in reversed(a)]])
            K.prism([(-.09, -.36), (.06, -.36), (.045, -LFOOT), (-.045, -LFOOT)], .045, 'rod', z0=1.24, bevel=.008); mk_boss(0, -LFOOT, .055, 1.232, .06, cup=False); mk_boss(0, 0, .07, 1.21, .1, cup=False)
        with part('rod_eccentric', m['ecc'], m['erod']):
            mk_bar(EROD, .05, .034, 1.215, .036, a=.14, b=.1); mk_boss(0, 0, .085, 1.205, .055, cup=True); mk_boss(EROD, 0, .05, 1.205, .05, 'plate', cup=False)

def mk_boiler():
    # virolas y calorifugado, con zunchos de latón
    K.lathe([(BR, -2.4), (BR, 3.18)], 'black', 44, 'X', (0, BY, 0), swap=True)
    for x in (3.2, 2.12, 1.02, -.1, -1.21, -2.31): K.lathe([(BR, x - .032), (BR + .012, x - .028), (BR + .012, x + .028), (BR, x + .032)], 'brass', 44, 'X', (0, BY, 0), crease=30)
    # caja de humos: chapa de 0.92 con costuras de roblones
    SR = .925; K.lathe([(BR, 3.24), (SR, 3.25), (SR, 5.44)], 'black', 44, 'X', (0, BY, 0), crease=30, swap=True)
    for x, n in ((3.29, 52), (5.3, 40)):
        for i in range(n):
            a = 2 * pi * i / n
            if abs(math.sin(a / 2)) > .12: K.rivet(x, BY + SR * math.cos(a), SR * math.sin(a), .017, 'black', (a, 0, 0), 5)
    K.lathe([(SR, 5.42), (SR + .012, 5.43), (SR + .012, 5.5), (.77, 5.52)], 'black', 44, 'X', (0, BY, 0), crease=30)
    # puerta abombada, garras, volante de latón de seis radios, estribos y asa
    K.lathe([(.79, 5.51), (.79, 5.545), (.765, 5.56), (.68, 5.6), (.5, 5.655), (.27, 5.69), (0, 5.7)], 'black', 40, 'X', (0, BY, 0), crease=45, planar=True)
    for i in range(12):
        a = 2 * pi * (i + .5) / 12
        with K.at(5.53, BY + .8 * math.cos(a), .8 * math.sin(a), rx=a): K.box(.03, 0, 0, .05, .15, .045, 'black', bevel=.01); K.cyl(.07, .02, 0, .02, .06, 'black', 'X', 8); K.bolt(.09, .02, 0, .026, 'grime', 'x')
    for y in (-.3, .3): K.box(5.6, BY + y, .7, .05, .08, .2, 'black', bevel=.012, rot=(0, .55, 0)); K.cyl(5.55, BY + y, .82, .03, .16, 'black', segs=10)
    hx = 5.86; K.cyl(5.76, BY + .02, 0, .028, .22, 'brass', 'X', 12); K.ring(hx, BY + .02, 0, .165, .017, 'brass', 'X', 28, 8)
    for i in range(6): a = i * pi / 3 + .26; K.tube([(hx, BY + .02, 0), (hx, BY + .02 + .16 * math.cos(a), .16 * math.sin(a))], .012, 'brass', 6, caps=False)
    K.lathe([(.04, -.02), (.04, .03), (.02, .05), (0, .05)], 'brass', 12, 'X', (hx, BY + .02, 0)); K.tube([(hx + .03, BY + .02, 0), (hx + .03, BY - .24, .015)], [.016, .011], 'brass', 7)
    for z in (-.33, .33): K.box(5.72, BY - .33, z, .16, .014, .22, 'black', bevel=.004); K.box(5.68, BY - .37, z, .08, .08, .03, 'black', bevel=.005)
    K.tube([(5.62, BY + .06, -.52), (5.72, BY + .05, -.53), (5.72, BY - .1, -.53), (5.62, BY - .11, -.52)], .014, 'black', 7, smooth=3)
    # chimenea corta con reborde, base acampanada
    cx = 4.26; prof = [(.4, BY + SR - .1), (.37, BY + SR - .02), (.29, BY + SR + .06), (.262, BY + SR + .13), (.262, 4.37), (.3, 4.385), (.31, 4.41), (.3, 4.44), (.25, 4.44), (.235, 4.4), (.22, 4.1), (0, 4.08)]
    K.lathe(prof, 'black', 32, at=(cx, 0, 0), crease=42)
    for i in range(14): a = 2 * pi * i / 14; z = .345 * math.sin(a); K.bolt(cx + .345 * math.cos(a), BY + math.sqrt(SR ** 2 - z * z) + .02, z, .018, 'black', 'y')
    # colector del recalentador delante de la chimenea, con tapa atornillada y dos tubos que bajan
    K.box(4.97, 3.95, 0, .44, .3, .94, 'black', bevel=.03); K.box(4.97, 4.11, 0, .5, .035, 1.0, 'black', bevel=.008)
    for i in range(9): [K.bolt(4.97 + q * .215, 4.125, -.44 + i * .11, .019, 'grime', 'y') for q in (-1, 1)]
    for i in range(3): [K.bolt(4.86 + i * .11, 4.125, q * .47, .019, 'grime', 'y') for q in (-1, 1)]
    for s in (-1, 1):
        for dx in (0, .17): pipe([(4.84 - dx, 4.02, s * .47), (4.8 - dx, 4.16, s * .53), (4.7 - dx, 4.17, s * .6), (4.62 - dx, 4.05, s * .68), (4.6 - dx, 3.7, s * .82), (4.6 - dx, 3.2, s * .97)], .035, 'black', 8, 4)
    # domo alargado (arenero + toma de vapor) bajo un solo carenado
    secs = []
    for i in range(17):
        t = -1 + 2 * i / 16; x = .42 + 1.17 * t; e = (1 - abs(t) ** 5) ** .42 if abs(t) < 1 else 0; hh = .52 * e; ww = .44 * (.35 + .65 * e) + .1 * (1 - e)
        row = []
        for j in range(15):
            a = pi * j / 14; z = ww * math.copysign(abs(math.cos(a)) ** .62, math.cos(a)) if j not in (7,) else 0; y0 = BY + math.sqrt(BR ** 2 - z * z) - .02; row.append((x, y0 + (BY + BR + hh - y0) * math.sin(a) ** .62 if 0 < j < 14 else y0, z * (1.12 if j in (0, 14) else 1)))
        secs.append(row)
    K.loft(secs, 'black', center=lambda i: (secs[i][0][0], BY + .4, 0), crease=60)
    for x in (.85, .3): K.box(x, 4.475, 0, .3, .03, .34, 'black', bevel=.01); K.tube([(x - .06, 4.49, 0), (x - .05, 4.53, 0), (x + .05, 4.53, 0), (x + .06, 4.49, 0)], .01, 'grime', 6)
    # hogar: techo redondo, costados que se abren sobre las ruedas traseras, frente inclinado, virotillos y tapones de lavado
    def sec(x, f):
        p = []
        for j in range(25):
            a = -pi * .62 + pi * 1.24 * j / 24; y, z = BY + BR * 1.012 * math.cos(a), BR * 1.012 * math.sin(a)
            if f and abs(a) > pi * .36: k = (abs(a) - pi * .36) / (pi * .26); y2 = 3.36 - 1.5 * k; z2 = math.copysign(.9 + .22 * min(1, k * 1.1), z); y, z = y + (y2 - y) * f, z + (z2 - z) * f
            p.append((x, y, z))
        return p
    FB = [sec(-2.38, 0), sec(-2.62, .12), sec(-2.95, .5), sec(-3.25, 1), sec(-3.9, 1), sec(-4.9, 1)]; K.loft(FB, 'black', swap=False, center=lambda i: (FB[i][0][0], BY, 0), crease=50)
    for s in (-1, 1):
        for x in (-2.95, -3.75, -4.45): [K.rivet(x, 3.36 - i * .1, s * (.905 + .022 * i), .014, 'black', (s * (pi / 2 - .22), 0, 0), 5) for i in range(10)]
        for i in range(24): K.rivet(-2.9 - i * .085, 3.4, s * .89, .014, 'black', (s * 1.25, 0, 0), 5)
        for x in (-3.33, -3.94, -4.5): a = 1.0; K.lathe([(.1, 0), (.1, .025), (.075, .035), (.03, .035), (.03, .07), (0, .07)], 'black', 16, at=(x, BY + .905 * math.cos(a), s * .905 * math.sin(a)), rot=(s * a, 0, 0)); [K.bolt(x + .078 * math.cos(q), BY + .93 * math.cos(a) + .078 * math.sin(q) * math.sin(a), s * (.93 * math.sin(a) - .078 * math.sin(q) * math.cos(a)), .013, 'grime', 'y') for q in (0, 1.57, 3.14, 4.71)]
        for x, y in ((-3.6, 2.62), (-4.35, 2.6), (-1.95, 3.42)): K.lathe([(.045, 0), (.045, .02), (.03, .03), (0, .03)], 'grime', 10, 'Z', (x, y, s * (1.07 if y < 3 else .82)), rot=(0, 0 if s > 0 else pi, 0))
    K.box(-2.95, 2.45, 0, 1.3, 1.0, 1.72, 'grime', bevel=.03)       # placa de garganta: cierra bajo la caldera
    # válvulas de seguridad (latón), silbato y toma de vapor auxiliar
    K.box(-3.72, BY + BR + .02, 0, .3, .06, .5, 'black', bevel=.015)
    for z in (-.13, .13): K.lathe([(.075, 3.96), (.075, 4.02), (.05, 4.04), (.055, 4.2), (.07, 4.22), (.07, 4.34), (.05, 4.36), (.05, 4.42), (0, 4.43)], 'brass', 16, at=(-3.72, 0, z), crease=30); [K.box(-3.72 + .072 * math.cos(a), 4.28, z + .072 * math.sin(a), .012, .1, .012, 'brass', bevel=0) for a in (0, 1.57, 3.14, 4.71)]
    K.cyl(-1.62, 4.12, 0, .085, .62, 'black', 'Z', 16, bevel=.015)
    for z in (-.34, .34): K.cyl(-1.62, 4.12, z, .13, .05, 'black', 'Z', 16); [K.bolt(-1.62 + .1 * math.cos(a), 4.12 + .1 * math.sin(a), z + (.025 if z > 0 else -.025), .015, 'grime', 'z' if z > 0 else '-z') for a in (2 * pi * i / 6 for i in range(6))]
    K.cyl(-1.62, 4.0, 0, .07, .2, 'black', segs=12)
    for i, z in enumerate((-.24, -.08, .08, .24)): K.cyl(-1.75, 4.14, z, .035, .22, 'brass', 'X', 10); K.handwheel(-1.88, 4.14, z, .05, 'grime', 'X', 4); K.bolt(-1.66, 4.2, z, .035, 'brass', 'y', .05)
    K.lathe([(.02, 4.2), (.02, 4.28), (.045, 4.3), (.045, 4.34), (.03, 4.345), (.03, 4.36), (.045, 4.365), (.045, 4.52), (.02, 4.56), (0, 4.58)], 'brass', 14, at=(-1.5, 0, -.2))
    # conductos y pasamanos a lo largo
    for s in (-1, 1):
        a = .56; y, z = BY + (BR + .06) * math.cos(a), s * (BR + .06) * math.sin(a); K.tube([(5.3, y - .05, z * 1.03), (4.6, y, z), (-1.4, y, z), (-1.55, y + .1, z * .7), (-1.6, 4.1, z * .55)], .02, 'black', 7, smooth=2); K.tube([(3.9, y - .06, z * 1.06), (-4.6, y - .06, z * 1.06)], .014, 'grime', 6)
        for x in (4.4, 3.0, 1.6, .2, -1.1, -2.4, -3.6): K.tube([(x, BY + BR * math.cos(a + .05), s * BR * math.sin(a + .05)), (x, y - .03, z * 1.03)], .012, 'black', 5); K.box(x, y - .03, z * 1.04, .035, .12, .03, 'black', bevel=.004)
        a = 1.93; y, z = BY + (BR + .035) * math.cos(a), s * (BR + .035) * math.sin(a); K.tube([(3.3, y, z), (1.5, y + .012, z), (-1.0, y - .01, z), (-2.3, y, z), (-2.7, y - .2, z * 1.16)], .011, 'grime', 5, smooth=2)
        pipe([(3.36, 3.56, s * .8), (3.12, 3.56, s * .82), (3.02, 3.48, s * .87), (3.0, 3.2, s * .97), (3.0, 2.44, s * .95)], .034, 'black', 8, 4)
    # válvulas de retención: dos en el lado izquierdo, una en el derecho
    for s, xs in ((-1, (2.32, 1.86)), (1, (2.3,))):
        for i, x in enumerate(xs):
            with K.at(x, 3.02, 0, s=(1, 1, s)):
                K.lathe([(.12, .885), (.12, .915), (.06, .925), (.05, 1.02), (.055, 1.04), (0, 1.05)], 'brass', 16, 'Z', crease=30); [K.bolt(.092 * math.cos(q), .092 * math.sin(q), .915, .016, 'brass') for q in (2 * pi * k / 6 for k in range(6))]
                K.lathe([(.05, -.12), (.06, -.1), (.06, .02), (.075, .03), (.075, .07), (.045, .09), (.045, .12), (0, .13)], 'brass', 12, at=(0, 0, 1.03)); K.cyl(.14, .02, 1.03, .028, .22, 'brass', 'X', 10); K.ball(.27, .02, 1.03, .035, 'brass', 8, 6); K.cyl(0, -.15, 1.03, .055, .05, 'brass', segs=6)
                pipe([(0, -.16, 1.03), (.0, -.3, 1.04), (-.08, -.42, 1.03), (-.13, -.55, 1.0), (-.13, -.75, .96)], .032, 'copper' if i == 0 else 'black', 9, 4)
    # placa «GALICIA» y escudo en los deflectores
    for s in (-1, 1):
        a = pi / 2; K.box(.43, 3.07, s * (BR + .015), .5, .18, .05, 'black', bevel=.006); plate(.43, 3.07, s * (BR + .045), .5, .18, 'GALICIA', .125, s, font=SERIF)

def mk_front():
    """Topera, delantal, plataforma, planchas estriadas, deflectores, faros."""
    BZ = 1.525
    # viga de topes: chapa roja con hileras de roblones y rótulo
    K.box(6.49, 1.005, 0, .06, .81, 2 * BZ, 'red', bevel=.008)
    for y in (1.36, 1.27): rivets((6.522, y, -BZ + .05), (6.522, y, BZ - .05), 30, .017, 'red', 'x')
    for q in (-1, 1):
        for y in (1.16, .86, .65): rivets((6.522, y, q * 1.48), (6.522, y, q * .95) if y != 1.16 else (6.522, y, q * 1.2), 5 if y != 1.16 else 3, .017, 'red', 'x')
        rivets((6.522, 1.27, q * .42), (6.522, .66, q * .42), 5, .017, 'red', 'x'); K.box(6.525, 1.27, q * .46, .012, .1, .22, 'red', bevel=.004)
        rivets((6.522, .64, -.4), (6.522, .64, .4), 7, .017, 'red', 'x') if q > 0 else None
        # costado rojo que sube con la plataforma (la línea roja característica)
        with K.at(0, 0, q * BZ, s=(1, 1, q)):
            K.prism([(6.52, .6), (6.52, 1.41), (5.97, 1.41), (5.18, 2.4), (-5.3, 2.4), (-5.3, 2.28), (5.1, 2.28), (5.86, 1.3), (6.4, 1.3), (6.4, .6)], .024, 'red', z0=-.024, bevel=.004)
            for i in range(40): x = 4.9 - i * .26; K.rivet(x, 2.31, 0, .009, 'red', 'z', 5) if i % 5 < 2 else None
        # topes de cilindro con plato rectangular, cadena y base
        with K.at(6.52, 1.0, q * .99):
            K.box(.02, 0, 0, .04, .4, .4, 'black', bevel=.012); K.lathe([(.17, .03), (.17, .07), (.135, .1), (.13, .4), (.142, .41), (.142, .45), (.11, .455)], 'black', 24, 'X', crease=30); K.cyl(.5, 0, 0, .085, .2, 'steel', 'X', 16)
            K.box(.605, 0, 0, .035, .36, .46, 'grime', bevel=.05); K.lathe([(.04, .622), (.03, .63), (0, .63)], 'steel', 12, 'X'); [K.bolt(.045, a * .165, b * .165, .024, 'grime', 'x') for a in (-1, 1) for b in (-1, 1)]
    # gancho, husillo, cadenas de seguridad, mangas de freno
    K.box(6.53, .98, 0, .05, .3, .42, 'red', bevel=.012); K.tube([(6.52, .98, 0), (6.72, .98, 0), (6.82, 1.01, 0), (6.87, 1.09, 0), (6.82, 1.16, 0), (6.76, 1.14, 0)], [.05, .05, .048, .042, .03, .02], 'grime', 10, smooth=4)
    for q in (-1, 1): K.tube([(6.76, .99, q * .06), (6.8, .85, q * .065), (6.81, .7, q * .055)], .018, 'steel', 7, smooth=3)
    K.cyl(6.81, .7, 0, .026, .17, 'steel', 'Z', 10); K.cyl(6.81, .56, 0, .026, .3, 'steel', 'Y', 8); K.ring(6.81, .4, 0, .07, .018, 'steel', 'X', 14, 6)
    for q in (-1, 1):       # cadena
        P = [V((6.6 + .12 * math.sin(pi * t), 1.0 - .34 * math.sin(pi * t), q * (.68 - .46 * t))) for t in (i / 9 for i in range(10))]
        for i in range(9): a, b = P[i], P[i + 1]; c = (a + b) / 2; d = (b - a).normalized(); u = V((1, 0, 0)) if i % 2 else d.cross(V((1, 0, 0))).normalized(); K.tube([c + d * .042 + u * .018, c + d * .042 - u * .018, c - d * .042 - u * .018, c - d * .042 + u * .018], .009, 'grime', 4, closed=True, smooth=1)
    pipe([(6.5, .86, -.42), (6.62, .86, -.42), (6.74, .82, -.4), (6.78, .62, -.36), (6.7, .48, -.33), (6.62, .5, -.32)], .035, 'leather', 9, 4); K.ring(6.6, .86, -.42, .035, .014, 'brass', 'X', 12, 5)
    pipe([(6.5, .8, .36), (6.6, .8, .36), (6.68, .76, .36), (6.7, .55, .33), (6.64, .44, .3)], .027, 'plate', 8, 4); K.box(6.6, .84, .36, .04, .08, .03, 'blue', bevel=.006)
    for z, t in ((.5, 'RENFE'), (-.5, '141F2111')):
        with K.at(6.523, 1.0, z, ry=pi / 2): K.text(t, .17, .008, 'line', font=SANS, res=1, width=.44)
    # limpiavías y estribos bajos
    for q in (-1, 1): K.prism([(6.42, .1), (6.5, .07), (6.56, .12), (6.5, .62), (6.3, .62)], .05, 'grime', z0=q * TG - .025, bevel=.008); K.box(6.3, .45, q * 1.36, .3, .03, .26, 'grime', bevel=.006); K.tube([(6.3, .45, q * 1.44), (6.3, .75, q * 1.44)], .02, 'grime', 6)
    # plataforma delantera estriada
    K.box(6.2, 1.395, 0, .62, .03, 2 * BZ - .03, 'grime', bevel=.004)
    # frente de la silla de la caja de humos, con cuello semicircular
    arc = [(.87 * math.cos(t), BY + .87 * math.sin(t)) for t in (-pi * .77 + i * (pi * .54) / 14 for i in range(15))]
    with K.at(5.36, 0, 0, ry=pi / 2): K.prism([(-.66, 1.4), (.66, 1.4)] + [(x, y) for x, y in reversed(arc)], .1, 'black', z0=0, bevel=.006)
    for q in (-1, 1): rivets((5.462, 1.48, q * .61), (5.462, 2.32, q * .61), 9, .016, 'black', 'x')
    rivets((5.462, 1.46, -.5), (5.462, 1.46, .5), 9, .016, 'black', 'x')
    K.box(4.5, 1.75, 0, 1.7, .9, 1.2, 'grime', bevel=.02)
    K.lathe([(.2, 1.41), (.2, 1.44), (.13, 1.46), (.13, 1.58), (.1, 1.64), (0, 1.67)], 'black', 16, at=(5.75, 0, 0)); K.cyl(5.75, 1.7, 0, .03, .08, 'brass', segs=8)
    for z in (-.17, .17): K.tube([(5.8, 1.42, z), (5.8, 1.66, z * 1.5)], .013, 'grime', 6); K.box(5.8, 1.67, z * 1.5, .05, .012, .07, 'grime', bevel=.003)
    for q in (-1, 1):
        # plancha estriada inclinada con peldaños antideslizantes y barandilla
        L = math.hypot(5.97 - 5.19, .99); a = math.atan2(.99, .78)
        with K.at(5.58, 1.9, q * 1.31, rz=-a): K.box(0, 0, 0, L, .02, .4, 'black', bevel=.003); [K.box(-L / 2 + .06 + i * .078, .013, 0, .016, .006, .36, 'black', bevel=0) for i in range(16)]
        with K.at(5.58, 1.9, q * .87, rz=-a): K.box(0, 0, 0, L, .02, .42, 'black', bevel=.003); [K.box(-L / 2 + .06 + i * .078, .013, 0, .016, .006, .38, 'black', bevel=0) for i in range(16)]; K.box(-.1, .1, 0, .1, .012, .2, 'grime', bevel=.004); K.box(-.1, .05, 0, .02, .1, .05, 'grime', bevel=.004)
        K.tube([(5.92, 1.5, q * 1.5), (5.9, 1.68, q * 1.5), (5.2, 2.58, q * 1.5), (5.12, 2.6, q * 1.5), (5.08, 2.42, q * 1.5)], .015, 'black', 7, smooth=3)
        # pasarela alta (en dos anchos) con escuadras
        K.box(-.05, 2.385, q * 1.23, 10.5, .025, .56, 'grime', bevel=.003)
        for i in range(9): x = 4.7 - i * 1.18; K.box(x, 2.3, q * 1.2, .035, .15, .5, 'black', bevel=.004)
        # deflector: chapa con canto redondeado, tirantes a la caja de humos y luz roja
        with K.at(0, 0, q * 1.12, s=(1, 1, q)):
            out = [(5.91, 1.5), (5.91, 3.09), (5.39, 3.58)] + [(3.6 + .15 * math.cos(t), 3.47 + .15 * math.sin(t)) for t in (pi / 2, pi * .625, pi * .75, pi * .875, pi)] + [(3.45, 2.4), (5.15, 2.4)]
            K.prism(out, .016, 'black', z0=-.008); K.tube([(5.91, 1.5, 0), (5.91, 3.09, 0), (5.39, 3.58, 0), (3.6, 3.62, 0), (3.494, 3.576, 0), (3.45, 3.47, 0), (3.45, 2.42, 0)], .016, 'black', 7)
            for x, y in ((5.82, 2.0), (5.82, 2.9), (5.3, 3.5), (4.4, 3.55), (3.6, 3.5)): K.rivet(x, y, .008, .012, 'black', 'z', 5)
            K.lathe([(.03, 0), (.03, .02), (0, .02)], 'black', 10, 'Z', (5.8, 2.22, .01)); K.lathe([(.035, 0), (.045, .03), (.04, .13), (0, .14)], 'plate', 12, at=(5.8, 2.02, .05)); K.tube([(5.8, 2.16, .05), (5.8, 2.22, .02)], .01, 'black', 5)
            # escudo de Galicia: corona, campo azul, cáliz y siete cruces
            with K.at(4.59, 3.12, .01):
                sh = [(-.105, .12), (.105, .12), (.105, -.04)] + [(.105 * math.cos(t), -.04 - .1 * math.sin(t)) for t in (pi * i / 8 for i in range(1, 8))] + [(-.105, -.04)]
                K.prism([(x * 1.13, y * 1.1) for x, y in sh], .012, 'gold', bevel=.003); K.prism(sh, .004, 'blue', z0=.012)
                K.prism([(-.03, .045), (.03, .045), (.026, .01), (.008, -.012), (.006, -.055), (.028, -.075), (-.028, -.075), (-.006, -.055), (-.008, -.012), (-.026, .01)], .005, 'gold', z0=.016); K.lathe([(.022, 0), (.022, .005), (0, .006)], 'white', 14, 'Z', (0, .062, .016))
                for x, y in ((-.07, .08), (.07, .08), (-.07, .02), (.07, .02), (-.066, -.04), (.066, -.04), (0, -.108)): K.box(x, y, .018, .026, .008, .005, 'white', bevel=0); K.box(x, y, .018, .008, .026, .005, 'white', bevel=0)
                K.prism([(-.09, .15), (.09, .15), (.115, .225), (.07, .205), (.04, .25), (0, .215), (-.04, .25), (-.07, .205), (-.115, .225)], .014, 'gold', bevel=.003); K.box(0, .15, .01, .19, .02, .02, 'gold', bevel=.003); K.prism([(-.07, .165), (.07, .165), (.06, .19), (-.06, .19)], .003, 'plate', z0=.014); K.ball(0, .262, .008, .014, 'gold', 8, 5)
        for x, y in ((5.6, 3.2), (3.7, 3.35), (4.6, 3.45)): z = math.sqrt(max(.01, .925 ** 2 - (y - BY) ** 2)); K.tube([(x if x < 5.45 else 5.3, y, q * z), (x, y, q * 1.12)], .016, 'black', 6)
        # faroles de topes sobre pedestal y varilla de gálibo
        with K.at(6.12, 1.6, q * .97):
            K.box(-.03, -.13, 0, .2, .12, .1, 'black', bevel=.01); K.lathe([(0, -.17), (.09, -.17), (.11, -.14), (.11, .1), (.12, .11), (.125, .13), (.11, .15)], 'black', 20, 'X', crease=35); K.ring(.13, 0, 0, .116, .014, 'bright', 'X', 24, 6); K.box(.14, .125, 0, .02, .05, .06, 'bright', bevel=.005); G.M = K.M; G.lathe([(.104, .125), (.07, .145), (0, .155)], 'glow', 20, 'X', crease=80)
        K.lathe([(.022, 1.4), (.022, 1.44), (.013, 1.46), (.009, 2.02), (.018, 2.03), (.018, 2.06), (0, 2.07)], 'brass', 10, at=(6.36, 0, q * 1.36))
    # ménsula del faro, faro grande con números «2111» a los lados y foco pequeño
    K.box(5.56, 3.93, 0, .56, .025, .4, 'black', bevel=.006); [K.prism([(5.32, 3.92), (5.82, 3.92), (5.42, 3.72), (5.32, 3.72)], .02, 'black', z0=z - .01) for z in (-.15, .15)]
    with K.at(5.72, 4.15, 0):
        K.box(-.02, -.2, 0, .26, .05, .2, 'black', bevel=.01); K.lathe([(0, -.24), (.15, -.24), (.19, -.2), (.19, .16), (.205, .17), (.212, .2), (.205, .23)], 'black', 28, 'X', crease=35); K.ring(.225, 0, 0, .195, .02, 'brass', 'X', 32, 7); G.M = K.M; G.lathe([(.18, .2), (.13, .235), (.06, .25), (0, .253)], 'glow', 28, 'X', crease=80)
        for q in (-1, 1): K.box(-.02, 0, q * .185, .32, .17, .05, 'black', bevel=.006); plate(-.02, 0, q * .212, .29, .145, '2111', .12, q, bg='glassy', fg='brass')
        K.lathe([(.06, 0), (.06, .02), (.03, .04), (0, .04)], 'black', 12, at=(-.1, .185, 0))
    with K.at(5.72, 3.68, 0): K.box(-.06, .1, 0, .06, .2, .05, 'black', bevel=.006); K.lathe([(0, -.1), (.07, -.1), (.085, -.07), (.085, .06), (.095, .08)], 'black', 18, 'X', crease=35); K.ring(.085, 0, 0, .088, .012, 'bright', 'X', 22, 6); G.M = K.M; G.lathe([(.08, .075), (.05, .095), (0, .1)], 'glow', 18, 'X', crease=80)
    K.tube([(5.66, 3.72, .05), (5.55, 3.8, .2), (5.5, 3.6, .3), (5.52, 3.5, .2)], .008, 'grime', 5, smooth=4); K.box(5.42, 3.98, .28, .08, .1, .06, 'plate', bevel=.01)

def mk_running():
    """Bastidor, cilindros, paralelas, soporte de la distribución, bomba Worthington, frenos, tuberías."""
    for s in (-1, 1):
        fr = [(6.3, .95), (6.2, .7), (4.9, .62), (4.6, .5)] + [p for x in WX for p in ((x + .24, .5), (x + .16, .38), (x - .16, .38), (x - .24, .5))] + [(-3.1, .5), (-3.4, .85), (-6.9, .85), (-6.9, 1.2), (-3.4, 1.35), (-3.1, 1.62), (6.3, 1.38)]
        K.prism(fr, .05, 'grime', z0=s * .6 - .025, bevel=.005, holes=[rrect(x - .3, .72, x + .3, 1.25, .1, 3) for x in (1.84, .13, -1.58)])
        for x in WX: K.box(x, .78, s * .63, .3, .46, .06, 'grime', bevel=.012); spring(x, 1.36, s * .68, .95, 6)
        # cilindro + distribuidor: envolvente de chapa con costuras
        z0 = 1.1; oval = [(z0 + .4 * math.cos(t), .76 + .4 * math.sin(t)) for t in (-pi * .5 + i * (pi * .5) / 5 for i in range(6))] + [(z0 + .4, 1.18)] + [(1.14 + .33 * math.cos(t), 1.36 + .27 * math.sin(t)) for t in (.1 + i * (pi - .3) / 8 for i in range(9))] + [(.62, 1.3), (.62, .42), (.9, .36)]
        with K.at(3.76, 0, 0, ry=pi / 2, s=(-s, 1, 1)): K.prism(oval, 1.0, 'black', z0=0, bevel=.012, smooth=42)
        for x in (3.8, 4.72):
            for i in range(9): K.rivet(x, .62 + i * .095, s * (z0 + .4), .012, 'black', 'z' if s > 0 else '-z', 5) if .76 <= .62 + i * .095 <= 1.2 else None
        K.ring(4.25, .86, s * 1.5, .16, .008, 'black', 'Z', 28, 5); K.box(4.25, .86, s * 1.503, .035, .28, .008, 'black', bevel=.002)
        with K.at(0, WR, s * z0):        # tapas del cilindro, contravástago
            K.lathe([(.37, 4.74), (.385, 4.75), (.385, 4.81), (.35, 4.82), (.33, 4.87), (.18, 4.93), (.12, 4.94), (.1, 5.06), (.075, 5.07)], 'black', 32, 'X', crease=34); K.lathe([(.075, 5.0), (.075, 5.78), (.055, 5.81), (0, 5.81)], 'black', 16, 'X', crease=34)
            for i in range(10): a = 2 * pi * i / 10; K.bolt(4.815, .345 * math.cos(a), .345 * math.sin(a), .022, 'grime', 'x')
            K.lathe([(.12, 3.5), (.12, 3.56), (.2, 3.6), (.36, 3.66), (.38, 3.68), (.38, 3.77)], 'black', 32, 'X', crease=34); K.lathe([(.06, 3.5), (.075, 3.42), (.075, 3.5)], 'brass', 14, 'X')
            for i in range(8): a = 2 * pi * i / 8; K.bolt(3.69, .345 * math.cos(a), .345 * math.sin(a), .02, 'grime', '-x')
            for x in (4.85, 3.72): K.cyl(x, -.4, 0, .03, .12, 'brass', segs=8); K.tube([(x, -.46, 0), (x + .02, -.52, 0), (x + .16, -.54, .04)], .02, 'copper', 7, smooth=3)
        with K.at(0, 1.38, s * 1.14):
            K.lathe([(.24, 4.75), (.255, 4.76), (.255, 4.82), (.22, 4.83), (.2, 4.87), (.1, 4.9), (.07, 4.91), (.07, 5.12), (.05, 5.14), (0, 5.14)], 'black', 26, 'X', crease=34); K.lathe([(0, 3.2), (.075, 3.2), (.1, 3.3), (.14, 3.45), (.22, 3.66), (.25, 3.68), (.25, 3.77)], 'black', 22, 'X', crease=34)
            for i in range(10): a = 2 * pi * i / 10; K.bolt(4.825, .225 * math.cos(a), .225 * math.sin(a), .02, 'grime', 'x')
        # tubo de vapor, válvula de aire de latón y bridas superiores
        K.tube([(4.25, 1.55, s * 1.08), (4.25, 1.85, s * 1.02), (4.25, 2.2, s * .88), (4.25, 2.45, s * .72)], [.17, .15, .15, .17], 'black', 16, smooth=4); K.ring(4.25, 1.66, s * 1.08, .165, .03, 'black', 'Y', 20, 6)
        K.lathe([(.06, 1.62), (.06, 1.7), (.085, 1.72), (.085, 1.86), (.1, 1.88), (.1, 1.93), (.06, 1.95), (.06, 2.03), (.08, 2.04), (.08, 2.08), (0, 2.09)], 'brass', 16, at=(4.34, 0, s * 1.3), crease=30)
        for x in (4.62, 3.9): K.box(x, 1.68, s * 1.14, .2, .12, .28, 'black', bevel=.015); K.box(x, 1.75, s * 1.14, .24, .03, .32, 'black', bevel=.006); [K.bolt(x + a * .09, 1.765, s * (1.14 + b * .12), .02, 'grime', 'y') for a in (-1, 1) for b in (-1, 1)]; K.tube([(x, 1.76, s * 1.14), (x, 1.86, s * 1.14), (x + .06, 1.92, s * 1.12), (x + .1, 2.1, s * 1.04)], .012, 'copper', 6, smooth=3)
        # paralelas dobles y su soporte
        for y in (1.185, .985): K.box(2.69, y - (.06 if y < 1 else -.02), s * 1.105, 1.88, .075, .13, 'steel', bevel=.01)
        K.box(1.76, 1.08, s * 1.1, .07, .42, .2, 'steel', bevel=.012); K.box(3.6, 1.07, s * 1.08, .08, .38, .16, 'grime', bevel=.012)
        for x in (2.2, 3.1): K.lathe([(.03, 0), (.03, .05), (.04, .055), (.04, .1), (0, .115)], 'brass', 10, at=(x, 1.245, s * 1.1))
        # viga de la distribución: cajón con escuadras, cojinete de la corredera, eje y palanca de cambio de marcha con su muelle
        K.box(1.0, 1.73, s * .95, 2.1, .24, .08, 'grime', bevel=.01); K.box(1.0, 1.84, s * 1.08, 2.1, .03, .36, 'grime', bevel=.006); K.box(1.72, 1.45, s * .86, .06, .7, .5, 'grime', bevel=.01)
        for x in (1.32, .84): K.box(x, 1.62, s * 1.22, .05, .42, .1, 'grime', bevel=.01); K.box(x, 1.45, s * 1.24, .11, .16, .12, 'grime', bevel=.015)
        rivets((.05, 1.79, s * .992), (1.95, 1.79, s * .992), 15, .014, 'grime', 'z' if s > 0 else '-z')
        with K.at(1.8, 1.98, s * 1.14, s=(1, 1, s)):
            K.lathe([(.11, -.05), (.11, .05), (.06, .055), (.06, .08), (0, .08)], 'steel', 18, 'Z'); a = [(-.02 - .5 * t, .12 * math.sin(pi * (t * .9 + .1))) for t in (i / 8 for i in range(9))]
            K.prism([(x, y + .06) for x, y in a] + [(x, y - .035) for x, y in reversed(a)], .05, 'bright', z0=-.025, bevel=.008); K.tube([(-.5, .02, 0), (-.5, -.3, .04), (-.62, -.42, .1)], .018, 'steel', 7)
            K.tube([(.05 - .0065 * t, -.13 + .036 * math.cos(t * .9), .036 * math.sin(t * .9)) for t in range(0, 64, 2)], .009, 'grime', 4)
        K.box(-1.2, 1.94, s * .98, 5.9, .06, .022, 'grime', bevel=.005); K.cyl(1.8, 1.98, 0, .055, 2.2, 'grime', 'Z', 12) if s > 0 else None
        # zapatas, timonería, areneros
        for i, x in enumerate(WX):
            xb = x - WR - .06 if i else x - WR - .07; K.tube([(xb + .02, 1.5, s * TG), (xb - .02, .85, s * TG)], .028, 'grime', 7); K.prism([(xb + .06 + .05 * abs(t) ** 2, .74 + t * .25) for t in (-1, -.5, 0, .5, 1)] + [(xb - .05, .99), (xb - .05, .49)], .1, 'grime', z0=s * TG - .05, bevel=.008)
        K.tube([(2.0, .4, s * .72), (-3.6, .42, s * .72)], .026, 'grime', 7)
        for x in (WX[1], WX[3]): pipe([(x + .3, 2.3, s * .9), (x + .55, 1.9, s * .86), (x + .72, 1.2, s * .84), (x + .74, .35, s * TG)], .022, 'grime', 7, 4)
        # eje delantero (bisel) y trasero: cajas y ballestas
        K.box(LEAD, .74, s * .66, .9, .16, .08, 'grime', bevel=.015); K.box(LEAD, .5, s * .67, .26, .3, .1, 'grime', bevel=.02); K.prism([(LEAD - .5, .62), (LEAD + .5, .62), (LEAD + .3, 1.35), (LEAD - .3, 1.35)], .04, 'grime', z0=s * .58 - .02, bevel=.004)
        K.box(TRAIL, .82, s * 1.13, 1.7, .12, .06, 'grime', bevel=.012); K.box(TRAIL, .56, s * 1.13, .34, .4, .14, 'grime', bevel=.02); K.box(TRAIL, .54, s * 1.215, .22, .22, .04, 'grime', bevel=.02); spring(TRAIL, .98, s * 1.16, 1.0, 7); [K.bolt(TRAIL + a * .08, .54 + b * .08, s * 1.235, .016, 'steel', 'z' if s > 0 else '-z') for a in (-1, 1) for b in (-1, 1)]
        for q in (-1, 1): K.tube([(TRAIL + q * .22, .4, s * 1.13), (TRAIL + q * .62, .78, s * 1.13)], .03, 'grime', 7)
        # cenicero / cámara de combustión y chapas del hogar
        K.prism([(-3.15, 1.95), (-3.0, 1.55), (-3.5, 1.0), (-4.75, 1.0), (-5.0, 1.95)], .03, 'grime', z0=s * 1.0 - .015, bevel=.004); rivets((-3.2, 1.9, s * 1.02), (-4.9, 1.9, s * 1.02), 18, .014, 'grime', 'z' if s > 0 else '-z')
        # tubería inclinada que baja al inyector, y tirante cruzado
        pipe([(-1.4, 2.2, s * 1.34), (-2.6, 2.2, s * 1.36), (-2.95, 2.1, s * 1.37), (-4.85, 1.2, s * 1.36), (-5.1, 1.14, s * 1.36), (-6.55, 1.2, s * 1.3)], .034, 'black', 8, 3, (3,)); K.tube([(-4.4, 2.02, s * 1.38), (-2.35, 1.12, s * 1.3)], .018, 'steel', 7)
        with K.at(-6.0, 1.02, s * 1.22): K.lathe([(.03, -.4), (.07, -.36), (.07, -.2), (.045, -.16), (.045, .1), (.08, .13), (.08, .28), (.03, .36)], 'brass', 14, 'X'); K.handwheel(-.1, .16, 0, .07, 'grime', 'Y', 4); K.cyl(-.1, .08, 0, .02, .14, 'brass', segs=8); pipe([(.3, 0, 0), (.5, .05, 0), (.62, .3, -.02), (.6, .7, -.04)], .035, 'copper', 8, 4)
        # tubería de cobre bajo la pasarela
        pipe([(2.0, 2.2, s * 1.0), (1.2, 2.12, s * 1.06), (.4, 2.1, s * 1.08), (-.2, 2.12, s * 1.06)] if s < 0 else [(3.4, 2.18, s * 1.05), (1.5, 2.14, s * 1.12), (-1.5, 2.14, s * 1.12), (-3.0, 2.16, s * 1.12)], .036, 'copper', 8, 3, (1,)); K.lathe([(.035, -.16), (.05, -.14), (.05, -.04), (.035, -.02), (.035, .02), (0, .03)], 'brass', 12, at=(1.9, 2.1, s * 1.08))
        K.tube([(3.4, 2.26, s * 1.28), (-4.9, 2.26, s * 1.28)], .013, 'grime', 5)
    for x in (4.9, 3.5, 1.7, 0, -1.7, -3.2, -5.0, -6.6): K.box(x, 1.05, 0, .06, .55, 1.18, 'grime', bevel=0)
    K.box(-.2, 1.7, 0, 6.8, .5, .95, 'grime', bevel=.03); K.lathe([(0, -.9), (.3, -.9), (.34, -.85), (.34, .85), (.3, .9), (0, .9)], 'grime', 20, 'X', (-1.6, .86, 0)); K.box(-4.1, 1.45, 0, 1.7, .9, 1.9, 'grime', bevel=.03)
    # ── bomba de agua Worthington (verde, lado izquierdo) sobre su bancada
    with K.at(0, 2.02, -1.12, s=(1, 1, -1)):
        K.box(-.1, -.24, 0, 1.3, .07, .4, 'black', bevel=.01); [K.box(x, -.13, .02, .1, .2, .3, 'black', bevel=.01) for x in (.3, -.5)]
        K.cyl(-.08, .02, .03, .19, .66, 'green', 'X', 28, bevel=.03); K.box(.42, .08, .03, .34, .42, .36, 'green', bevel=.035); K.lathe([(.12, -.44), (.15, -.46), (.15, -.72), (.17, -.73), (.17, -.77), (.1, -.79), (0, -.79)], 'green', 24, 'X', (0, .01, .03), crease=34)
        K.box(-.1, .24, .03, .56, .1, .3, 'green', bevel=.02); K.box(-.1, .205, .21, .54, .014, .05, 'green', bevel=.003)
        for x in (.1, -.3): K.box(x, .17, .195, .08, .025, .02, 'copper', bevel=.004)
        for x in (.15, -.33): K.lathe([(.022, 0), (.022, .02), (0, .02)], 'green', 8, at=(x, .29, .03)); K.ring(x, .33, .03, .035, .01, 'green', 'Z', 12, 5)
        for i in range(8): a = 2 * pi * i / 8; K.bolt(-.77, .01 + .135 * math.cos(a), .03 + .135 * math.sin(a), .016, 'green', '-x'); K.bolt(-.455, .01 + .165 * math.cos(a), .03 + .165 * math.sin(a), .014, 'green', '-x')
        K.box(.42, .15, .212, .27, .17, .012, 'gold', bevel=.003); K.box(.42, .15, .216, .25, .15, .012, 'plate', bevel=.002); [K.box(.42, .15 - i * .02, .2225, .19 - .03 * (i % 2), .007, .002, 'gold', bevel=0) for i in range(3)]
        for t, y, h in (('WORTHINGTON', .185, .036),):
            with K.at(.42, y, .222): K.text(t, h, .003, 'gold', font=SANS, res=1, width=.22)
        for x in (.55, .3): K.lathe([(.04, 0), (.045, .02), (.045, .07), (.02, .09), (0, .09)], 'brass', 10, 'Z', (x, -.06, .21)); K.tube([(x, -.06, .29), (x - .09, -.05, .3)], .01, 'copper', 6)
        pipe([(-.6, .16, .05), (-.6, .28, .05), (-.5, .33, .02), (-.3, .34, -.1)], .035, 'grime', 8, 4); pipe([(.45, -.12, .05), (.45, -.3, .05), (.6, -.36, .0), (1.1, -.36, -.1)], .05, 'copper', 10, 4, (1,))
    # ── lado derecho: engrasador mecánico y tubo del eyector a lo largo de la caldera
    with K.at(1.55, 2.0, 1.1):
        K.box(0, .06, .1, .42, .2, .22, 'black', bevel=.015); K.box(0, .17, .1, .45, .02, .25, 'brass', bevel=.004); [K.cyl(-.17 + i * .068, .2, .16, .013, .06, 'plate' if i % 2 else 'brass', segs=8) for i in range(6)]
        for i in range(6): K.tube([(-.17 + i * .068, .2, .08), (-.16 + i * .068, .3, .02), (.1 + i * .05, .33, -.04), (.5 + i * .1, .36, -.08)], .007, 'copper', 5, smooth=3)
    pipe([(-4.6, 2.74, .99), (-1.4, 2.7, .97), (1.6, 2.7, .97), (1.9, 2.74, .98), (2.05, 2.9, .96)], .045, 'black', 10, 3, (1, 2)); [K.box(x, 2.7, .95, .04, .13, .06, 'grime', bevel=.005) for x in (-3, -.6, .8)]
    for i in range(3): x = .9 - i * .28; K.tube([(x + .3, BY + .9 * math.cos(.35), .9 * math.sin(.35) + .02), (x + .1, BY + .925 * math.cos(.75), .925 * math.sin(.75)), (x - .15, BY + .925 * math.cos(1.2), .925 * math.sin(1.2)), (x - .3, BY + .925 * math.cos(1.65), .925 * math.sin(1.65)), (x - .35, 2.42, .93)], .02, 'black', 7, smooth=3)

def mk_cab():
    CB, CF, HW = -7.1, -5.31, 1.49; eave, top = 4.13, 4.44; yr = lambda z: top - .05 * (z / 1.0) ** 2 - .26 * max(0, abs(z) / 1.5) ** 6; xf = lambda z: -4.0 - .885 * abs(z)
    for s in (-1, 1):
        with K.at(0, 0, s * HW, s=(1, 1, s)):
            win = rrect(-6.24, 3.11, -5.58, 3.83, .07, 4); K.prism([(CF, 1.84), (CF, eave), (CB, eave), (CB, 3.84), (-6.39, 3.84), (-6.39, 3.09), (CB + .1, 3.09), (CB + .1, 1.84)], .022, 'black', holes=[win], z0=-.022, bevel=.004)
            K.prism(rrect(-6.27, 3.08, -5.55, 3.86, .09, 4), .02, 'black', holes=[win], z0=-.002, bevel=.005, back=False); K.prism(rrect(-6.28, 3.07, -5.54, 3.87, .07, 4), .02, 'varnish', holes=[rrect(-6.195, 3.155, -5.93, 3.785, .02, 2), rrect(-5.89, 3.155, -5.625, 3.785, .02, 2)], z0=-.045); glass(rrect(-6.22, 3.13, -5.6, 3.81, .05, 3), -.036, .004)
            K.tube([(-6.39, 3.84, 0), (-6.39, 3.09, 0), (CB + .1, 3.09, 0), (CB + .1, 1.84, 0)], .02, 'black', 7); K.box(-6.43, 3.46, -.06, .05, .72, .05, 'varnish', bevel=.008); K.box(-6.72, 3.075, -.02, .66, .05, .13, 'varnish', bevel=.012)
            # roblonado, asidero, matrícula y rombo de fábrica
            for a, b, n in (((CF - .04, 1.9, 0), (CF - .04, 4.05, 0), 27), ((-5.4, 3.02, 0), (-6.95, 3.02, 0), 20), ((CB + .14, 1.9, 0), (CB + .14, 3.0, 0), 14), ((CF - .05, 1.89, 0), (-6.95, 1.89, 0), 20), ((-5.42, 3.98, 0), (-7.0, 3.98, 0), 19), ((-5.42, 4.06, 0), (-7.0, 4.06, 0), 19)): rivets(a, b, n, .013, 'black', 'z')
            for i in range(3): rivets((-6.55, 2.4 + i * .1, 0), (-6.95, 2.4 + i * .1, 0), 5, .012, 'black', 'z')
            grab((-5.55, 2.9, 0), (-6.8, 2.9, 0), (0, 0, .05), .014, 'bright')
        plate(-6.19, 2.46, s * (HW + .006), .6, .2, '141F2111', .145, s)
        with K.at(-6.19, 2.17, s * (HW + .002), ry=0 if s > 0 else pi): K.prism([(-.18, 0), (0, -.09), (.18, 0), (0, .09)], .014, 'gold', bevel=.003); K.prism([(-.155, 0), (0, -.076), (.155, 0), (0, .076)], .003, 'plate', z0=.013); K.box(0, .012, .017, .17, .012, .004, 'gold', bevel=0); K.box(0, -.014, .017, .15, .01, .004, 'gold', bevel=0)
        # frente en cuña (cortaviento), con ventana de marco de latón
        ang = math.atan2(.885, 1); L = math.hypot(1, .885)
        with K.at(CF, 0, s * HW, s=(1, 1, s)), K.at(0, 0, 0, ry=pi / 2 - ang):     # x local: del costado hacia el eje; z local hacia fuera/adelante
            u = lambda z: (HW - abs(z)) * L; fb = [(u(z), y) for z, y in ((1.12, 1.84), (1.115, 2.3), (1.05, 2.75), (.95, 3.2), (.84, 3.42), (.62, 3.72), (.36, 3.9), (0, 3.97))]; ro = [(u(z), yr(z)) for z in (0, .3, .6, .9, 1.1, 1.25, 1.36, 1.44, 1.49)]
            w = rrect(.06, 3.08, .44, 3.84, .08, 4); K.prism([(0, 1.84)] + fb + ro, .02, 'black', holes=[w], z0=-.02, bevel=.003); K.prism(rrect(.03, 3.05, .47, 3.87, .1, 4), .018, 'brass', holes=[w], z0=0, bevel=.005, back=False); glass(rrect(.05, 3.07, .45, 3.85, .08, 4), -.014, .004)
            for i in range(13): z = 1.44 - i * .115; K.rivet(u(z), yr(z) - .05, 0, .013, 'black', 'z', 5)
            rivets((.03, 1.9, 0), (.03, 2.95, 0), 12, .013, 'black', 'z'); grab((.5, 3.1, 0), (.5, 3.8, 0), (0, 0, .045), .012, 'bright')
        # piso, estribera y escalones con canto ocre
        K.box(-6.0, 1.74, s * 1.42, 2.4, .035, .3, 'grime', bevel=.006); K.box(-5.3, 1.98, s * 1.42, .55, .03, .2, 'grime', bevel=.006)
        for x in (-6.78, -7.12): K.box(x, 1.02, s * 1.3, .03, 1.42, .1, 'black', bevel=.006)
        for y in (1.41, .9, .39): K.box(-6.95, y, s * 1.36, .36, .03, .28, 'grime', bevel=.006); K.box(-6.95, y, s * 1.507, .34, .045, .016, 'ochre', bevel=.004)
        K.tube([(CB, 1.9, s * 1.44), (CB, 3.8, s * 1.44)], .02, 'bright', 8)
    zs = [1.52 - 3.04 * i / 24 for i in range(25)]; rf = [[(xf(z) + .06 if e == 0 else CB - .14, yr(min(1.49, abs(z))) + .018 - (.05 if abs(z) > 1.49 else 0), z) for z in zs] for e in (0, 1)]; K.loft(rf, 'black', center=lambda i: (-6, 3, 0), crease=50); K.loft([[(x, y - .04, z) for x, y, z in q] for q in rf], 'dark', center=lambda i: (-6, 6, 0), crease=50)
    K.box(-6.05, 4.475, 0, 1.0, .05, 1.0, 'black', bevel=.012); K.box(-6.05, 4.505, 0, 1.08, .018, 1.08, 'black', bevel=.005)
    for x in (-5.0, -6.72): K.tube([(x, yr(z) + .022, z) for z in zs[1:-1] if x < xf(z)], .013, 'black', 5)
    for s in (-1, 1): K.tube([(-5.42, 4.2, s * 1.47), (-7.1, 4.2, s * 1.47)], .014, 'black', 6); K.tube([(-5.5, yr(1.25) + .06, s * 1.25), (-7.0, yr(1.25) + .06, s * 1.25)], .012, 'bright', 6)
    # interior
    for i in range(14): K.box(-6.1, 1.84, -1.35 + i * .2075, 1.9, .04, .198, 'dark', bevel=.004)
    with K.at(-4.92, 0, 0, ry=-pi / 2):          # placa trasera de la caldera, mirando al maquinista (x local = +Z)
        bh = [(-1.1, 1.86), (1.1, 1.86), (1.08, 2.4), (.97, 3.1), (.84, 3.42)] + [(.91 * math.sin(a), BY + .91 * math.cos(a)) for a in (1.0, .75, .5, .25, 0, -.25, -.5, -.75, -1.0)] + [(-.84, 3.42), (-.97, 3.1), (-1.08, 2.4)]
        K.prism(bh, .14, 'black', z0=0, bevel=.03, smooth=40); z = .14
        for i in range(5):
            for j in range(7): K.bolt(-.72 + j * .24, 2.75 + i * .2, z, .018, 'grime') if abs(-.72 + j * .24) < .95 - max(0, (i - 3)) * .3 else None
        # quemador de fuel: puerta con mirilla encendida
        K.box(0, 2.16, z + .08, .62, .44, .18, 'black', bevel=.03); K.lathe([(.12, z + .16), (.12, z + .2), (.07, z + .21)], 'grime', 20, 'Z', (0, 2.18, 0)); glass(disc(.072, 16, 0, 2.18), z + .185, .012); K.box(0, 2.42, z + .13, .9, .03, .26, 'steel', bevel=.006)
        for i, (x, y, r) in enumerate(((-.44, 3.05, .075), (-.2, 2.92, .075), (.2, 2.92, .075), (.44, 3.05, .075), (0, 3.2, .105))): K.lathe([(r, z), (r, z + .03), (r * .8, z + .05), (r * .35, z + .055), (r * .3, z + .08), (0, z + .085)], 'brass', 18, 'Z', (x, y, 0), crease=30)      # tapones de lavado de latón
        for x, y, r, ndl in ((-.62, 3.66, .13, .6), (-.3, 3.82, .13, -.9), (.62, 3.66, .13, 2.2), (.3, 3.82, .11, -.5)):       # manómetros
            K.lathe([(r * 1.02, z), (r * 1.05, z + .07), (r * .98, z + .085), (r * .92, z + .078)], 'brass', 26, 'Z', (x, y, 0), crease=40); K.lathe([(r * .93, z + .076), (0, z + .076)], 'white', 26, 'Z', (x, y, 0))
            for i in range(11): a = -2.2 + 4.4 * i / 10; K.box(x + r * .78 * math.sin(a), y + r * .78 * math.cos(a), z + .077, .004 if i % 5 else .007, r * (.12 if i % 5 else .2), .002, 'glassy', rot=(0, 0, -a), bevel=0)
            K.box(x + r * .28 * math.sin(ndl), y + r * .28 * math.cos(ndl), z + .08, .007, r * .8, .003, 'glassy', rot=(0, 0, -ndl), bevel=0); K.lathe([(r * .09, z + .076), (0, z + .086)], 'brass', 8, 'Z', (x, y, 0)); K.tube([(x, y - r, z + .04), (x * .96, y - r - .14, z + .05), (x * .7, y - r - .28, z + .03), (x * .6, 3.1, z + .02)], .009, 'copper', 6, smooth=3)
        # colector de grifos arriba, niveles, eyector de freno, inyectores
        K.cyl(0, 3.52, z + .09, .05, 1.0, 'brass', 'X', 12, bevel=.012); [(K.handwheel(x, 3.52, z + .24, .062, 'brass', 'Z', 5), K.cyl(x, 3.52, z + .17, .016, .14, 'brass', 'Z', 8), K.tube([(x, 3.48, z + .09), (x * 1.05, 3.3, z + .07), (x * 1.3, 3.1, z + .06), (x * 1.5, 2.5, z + .05), (x * 1.5, 2.0, z + .05)], .014, 'copper', 7, smooth=3)) for x in (-.42, -.21, 0, .21, .42)]
        for x in (-.3, .3): K.cyl(x, 3.32 - .04, z + .1, .016, .3, 'white', segs=8); [(K.cyl(x, y, z + .05, .03, .1, 'brass', 'Z', 10), K.bolt(x, y, z + .1, .03, 'brass')) for y in (3.12, 3.44)]
        with K.at(.66, 2.95, z + .2): K.cyl(0, 0, 0, .075, .3, 'brass', segs=14, bevel=.015); K.cyl(.12, .1, 0, .06, .34, 'brass', segs=14, bevel=.012); K.cyl(.06, .12, .1, .05, .2, 'brass', 'Z', 12); K.tube([(.06, .12, .2), (.2, .1, .3)], [.02, .028], 'varnish', 8); K.tube([(0, -.15, 0), (0, -.4, 0), (-.06, -.7, -.05), (-.06, -1.05, -.08)], .035, 'black', 9, smooth=3); K.tube([(.12, -.07, 0), (.14, -.3, .02), (.1, -.6, 0)], .012, 'copper', 6, smooth=3)
        K.tube([(-.05, 3.7, z + .05), (-.05, 3.7, z + .2), (.45, 3.5, z + .24)], [.03, .024, .022], 'bright', 8); K.ball(.47, 3.49, z + .24, .036, 'bright', 10, 6)
    # volante de cambio de marcha (acero, seis radios) a la derecha
    with K.at(-5.75, 2.72, 1.05, ry=0): K.ring(0, 0, 0, .3, .02, 'bright', 'X', 32, 8); [K.tube([(0, 0, 0), (0, .29 * math.cos(a), .29 * math.sin(a))], .014, 'bright', 7, caps=False) for a in (i * pi / 3 for i in range(6))]; K.cyl(.3, 0, 0, .025, .7, 'steel', 'X', 10); K.bolt(-.03, 0, 0, .05, 'bright', '-x'); K.cyl(-.07, .29, 0, .018, .14, 'bright', 'X', 8); K.box(.35, -.32, 0, .3, .6, .12, 'black', bevel=.015)
    for s in (-1, 1): K.cyl(-6.45, 2.62, s * 1.05, .2, .06, 'leather', segs=20, bevel=.02); K.cyl(-6.45, 2.24, s * 1.05, .035, .72, 'grime', segs=10); K.box(-6.05, 2.35, s * 1.36, 1.2, .9, .12, 'varnish', bevel=.012)
    K.box(-6.9, 1.35, 0, .3, .9, 1.7, 'grime', bevel=.02); K.box(-7.06, 1.0, 0, .2, .35, 2.5, 'grime', bevel=.02); K.box(-7.2, .95, 0, .3, .08, .2, 'steel', bevel=.01)

def mk_dirt():
    """Suciedad localizada: cal bajo tapones y válvulas, óxido bajo costuras, hollín, grasa y barro."""
    d = dirt(); w = d.wrap; p = d.patch
    for s in (-1, 1):
        for i, x in enumerate((-3.33, -3.94, -4.5)): w(1, x - .16, x + .16, BY, .915, 60, 100, s, 5, .008, i % 2)
        w(1, 2.0, 2.6, BY, BR, 88, 128, s, 6, .008); w(1, -1.95, -1.3, BY, BR, 14, 80, s, 9); w(1, -4.0, -3.4, BY, .915, 6, 52, s, 7, .01, True)
        for x0, x1, a0, a1, c in ((3.25, 3.75, 30, 95, 0), (4.4, 5.3, 20, 90, 0), (4.7, 5.42, 95, 135, 6), (3.4, 4.3, 100, 135, 0), (-.9, -.2, 40, 100, 0), (.9, 1.9, 35, 90, 1), (-2.35, -1.6, 70, 130, 0), (-.1, .9, 100, 135, 6)): w(c, x0, x1, BY, BR if x0 < 3.2 else .925, a0, a1, s, 8, .008, s > 0)
        for x0, x1 in ((3.3, 5.3), (.6, 2.8), (-1.8, .4)): w(2, x0, x1, BY, BR if x0 < 3 else .925, -8, 44, s, 6, .01)
        z = s * 1.131; u = lambda a: (s * a, 0, 0)
        p(0, (4.9, 3.2, z), u(.38), (0, .34, 0)); p(1, (3.85, 3.12, z), u(.3), (0, .42, 0), flip=True); p(6, (5.6, 1.95, z), u(.26), (0, .4, 0)); p(4, (5.55, 1.85, z), u(.32), (0, .32, 0)); p(2, (4.4, 3.45, z), u(.8), (0, .2, 0)); p(0, (4.2, 2.72, z), u(.5), (0, .3, 0), flip=True)
        z = s * 1.501; p(3, (4.4, 1.0, z), u(.3), (0, .34, 0)); p(4, (4.25, .72, z), u(.48), (0, .3, 0)); p(1, (4.0, 1.05, z), u(.2), (0, .2, 0)); p(6, (4.6, .8, z), u(.18), (0, .24, 0))
        z = s * 1.493; p(4, (-6.1, 2.1, z), u(.78), (0, .25, 0)); p(1, (-5.9, 2.85, z), u(.42), (0, .28, 0)); p(0, (-6.7, 2.7, z), u(.3), (0, .36, 0)); p(0, (-5.5, 3.4, z), u(.2), (0, .42, 0), flip=True); p(2, (-6.2, 4.02, z), u(.7), (0, .12, 0))
        z = s * 1.527; [p(c, (x, 2.33, z), u(.55), (0, .1, 0), .004, f) for c, x, f in ((2, 4.3, 0), (3, 1.4, 0), (2, -1.2, 1), (3, -3.6, 1))]
        p(6, (2.6, 2.4, s * 1.3), (.5, 0, 0), (0, 0, -.2)); p(3, (.4, 2.4, s * 1.3), (.6, 0, 0), (0, 0, -.2)); p(7, (-1.6, 2.4, s * 1.28), (.4, 0, 0), (0, 0, -.2)); p(3, (-3.4, 2.4, s * 1.3), (.6, 0, 0), (0, 0, -.2)); p(6, (6.2, 1.412, s * 1.0), (.28, 0, 0), (0, 0, -.4))
    x = 6.522; f = lambda z: (0, 0, -z)
    for z, y, a, b, c, fl in ((1.2, .85, .25, .24, 0, 0), (-1.2, .85, .25, .24, 0, 1), (.0, .82, .3, .2, 3, 0), (.7, .74, .34, .13, 4, 0), (-.7, .74, .34, .13, 4, 1), (1.2, .7, .3, .1, 4, 0), (-1.2, .7, .3, .1, 4, 0), (.4, 1.2, .3, .18, 0, 0), (-.5, 1.18, .3, .2, 0, 1)): p(c, (x, y, z), f(a), (0, b, 0), .02, fl)
    with K.at(0, 0, 0): p(3, (6.2, 1.413, 0), (.28, 0, 0), (0, 0, -.45)); p(2, (-5.9, 4.515, 0), (.7, 0, 0), (0, 0, -.6)); p(0, (5.665, BY - .32, .02), f(.4), (-.05, .3, 0), .03); p(0, (5.463, 1.95, 0), f(.5), (0, .3, 0), .01)

def locomotive():
    global K, G, D
    G = Kit('windowGlass', {'glow': glow_material('window_glow', .55)}, scale=S); D = new('dirt', S); parts = []
    w = mk_wheel(WR, 15, True); wm = mk_wheel(WR, 15, True, True); wl = mk_wheel(.43, 10, big=False); wt = mk_wheel(.48, 11, big=False)
    P = lambda x, r: (x * S, RAIL + r * S, 0)
    parts += [('wheel_1', w, P(WX[0], WR), THETA), ('wheel_2', w, P(WX[1], WR), THETA), ('wheel_3', wm, P(WX[2], WR), THETA), ('wheel_4', w, P(WX[3], WR), THETA), ('wheel_front', wl, P(LEAD, .43), 0), ('wheel_rear', wt, P(TRAIL, .48), 0)]
    mikado_motion(parts); K = body = new('locomotive', S)
    with K.at(0, RAIL / S, 0): mk_boiler(); mk_front(); mk_running(); mk_cab(); mk_dirt()
    return [('locomotive', body, (0, 0, 0), 0)] + parts

# ═════════════ TÉNDER DE FUEL ═════════════
TX = (3.4, 1.65, -.7, -2.45)            # dos bogies
def tender():
    global K, G, D
    G = Kit('windowGlass', {'glow': glow_material('window_glow', .55)}, scale=S); D = new('dirt', S); w = mk_wheel(.465, 10, big=False)
    parts = [(f'wheel_{i + 1}', w, (x * S, RAIL + .465 * S, 0), 0) for i, x in enumerate(TX)]; K = body = new('tender', S); HW = 1.48
    with K.at(0, RAIL / S, 0):
        top = 4.24; prof = [(4.03, 1.9), (4.03, 3.04), (3.8, 3.06), (3.7, 3.16), (3.7, 3.78), (3.8, 3.88), (4.05, 3.9), (4.05, top - .16), (-1.55, top - .16), (-1.95, 3.5), (-2.15, 3.2), (-2.4, 3.05), (-3.6, 3.0), (-3.6, 1.62), (3.2, 1.62), (3.3, 1.9)]
        for s in (-1, 1):
            d = 'z' if s > 0 else '-z'
            with K.at(0, 0, s * HW, s=(1, 1, s)):
                K.prism(prof, .025, 'black', z0=-.025, bevel=.004)
                # hileras dobles de roblones, costuras y pasamanos de media altura
                for y in (3.0 - .1, 3.0 - .16): rivets((3.0, y, 0), (-3.5, y, 0), 58, .013, 'black', 'z')
                for x in (2.95, 1.3, -.4, -2.2): rivets((x, 1.7, 0), (x, 2.8, 0), 12, .013, 'black', 'z')
                for x in (2.95, 1.3, -.4): rivets((x, 3.0, 0), (x, 4.0, 0), 11, .013, 'black', 'z')
                rivets((3.9, 1.98, 0), (3.9, 2.95, 0), 11, .013, 'black', 'z'); rivets((-3.52, 1.7, 0), (-3.52, 2.9, 0), 13, .013, 'black', 'z'); rivets((3.1, 1.68, 0), (-3.5, 1.68, 0), 56, .012, 'black', 'z')
                K.tube([(4.05, 1.9, 0), (4.03, 3.04, 0), (3.8, 3.06, 0), (3.7, 3.16, 0), (3.7, 3.78, 0), (3.8, 3.88, 0), (4.05, 3.9, 0)], .02, 'black', 7); K.tube([(3.0, 3.18, .05), (-1.8, 3.12, .05), (-3.4, 3.12, .05)], .015, 'black', 7); [K.tube([(x, 3.17 - .012 * (3 - x) if x > -1.8 else 3.12, 0), (x, 3.17 - .012 * (3 - x) if x > -1.8 else 3.12, .05)], .01, 'black', 5) for x in (3.0, 1.8, .6, -.6, -1.8, -3.4)]
                K.prism([(3.92, 1.9), (3.3, 1.9), (3.22, 1.86), (3.12, 1.64), (3.0, 1.58), (-3.62, 1.58), (-3.62, 1.48), (3.0, 1.48), (3.16, 1.53), (3.26, 1.64), (3.34, 1.78), (3.92, 1.78)], .03, 'red', z0=-.012, bevel=.004); K.box(3.98, 1.45, .0, .12, .92, .03, 'red', bevel=.005)
            plate(3.3, 2.5, s * (HW + .006), .34, .2, 'M.F.O.M.', .06, s); 
            with K.at(3.3, 2.2, s * (HW + .002), ry=0 if s > 0 else pi): K.prism([(.17 * math.cos(2 * pi * i / 24), .1 * math.sin(2 * pi * i / 24)) for i in range(24)], .014, 'gold', bevel=.003); K.prism([(.15 * math.cos(2 * pi * i / 24), .084 * math.sin(2 * pi * i / 24)) for i in range(24)], .003, 'plate', z0=.013); K.box(0, 0, .017, .18, .016, .004, 'gold', bevel=0)
            # hombros redondeados del depósito
            K.loft([[(x, top - .16 + .16 * math.sin(t), s * (HW - .16  + .16 * math.cos(t))) for t in (pi / 2 * i / 6 for i in range(7))] for x in (4.05, 1.2, -1.55)], 'black', center=lambda i: (0, 3.5, 0), crease=60)
            # panza: fondo redondeado
            K.loft([[(x, 1.62 - .22 * math.sin(t), s * (HW - .24 + .22 * math.cos(t))) for t in (pi / 2 * i / 5 for i in range(6))] for x in (3.0, -.3, -3.6)], 'grime', center=lambda i: (0, 2.2, 0), crease=60)
            # bogies: larguero de chapa roblonada, ballestas sobre las cajas
            for c in ((TX[0] + TX[1]) / 2, (TX[2] + TX[3]) / 2):
                K.prism([(c - 1.2, .62), (c - 1.05, .36), (c - .7, .36), (c - .55, .42), (c + .55, .42), (c + .7, .36), (c + 1.05, .36), (c + 1.2, .62), (c + 1.2, .76), (c + .5, .82), (c - .5, .82), (c - 1.2, .76)], .045, 'grime', z0=s * 1.05 - .022, bevel=.006)
                for y in (.5, .74): rivets((c - .42, y, s * 1.076), (c + .42, y, s * 1.076), 8, .018, 'grime', d)
                for x in (-.35, .35): rivets((c + x, .5, s * 1.076), (c + x, .74, s * 1.076), 4, .018, 'grime', d)
                for x in (c - .875, c + .875):
                    K.box(x, .5, s * 1.1, .34, .36, .12, 'grime', bevel=.02); K.lathe([(.17, 0), (.17, .05), (.14, .07), (.13, .1), (.06, .11), (.05, .13), (0, .13)], 'grime', 20, 'Z', (x, .465, s * 1.14), rot=(0, 0 if s > 0 else pi, 0), crease=34); [K.bolt(x + .14 * math.cos(q), .465 + .14 * math.sin(q), s * 1.2, .016, 'steel', d) for q in (.8, 2.35, 3.9, 5.5)]
                    spring(x, .9, s * 1.12, .95, 7); [K.box(x + q * .5, .72, s * 1.1, .06, .34, .07, 'grime', bevel=.01) for q in (-1, 1)]
                K.box(c, .7, 0, .4, .2, 2.1, 'grime', bevel=.02) if s > 0 else None; K.box(c, .95, s * .8, .3, .2, .3, 'grime', bevel=.02)
            for y in (1.35, .88, .4): K.box(3.62, y, s * 1.36, .36, .03, .28, 'grime', bevel=.006); K.box(3.62, y, s * 1.507, .34, .045, .016, 'ochre', bevel=.004)
            for x in (3.46, 3.79): K.box(x, 1.0, s * 1.3, .03, 1.35, .1, 'black', bevel=.006)
            K.box(-.2, 1.3, s * .85, 7.0, .22, .06, 'grime', bevel=.01)
        # techo, testero delantero, trasera en escalón
        K.box(1.25, top, 0, 5.6, .025, 2 * (HW - .16), 'black', bevel=0)
        with K.at(3.62, 0, 0, ry=pi / 2): K.prism([(-HW + .02, 1.9), (HW - .02, 1.9), (HW - .02, top - .16), (HW - .16, top - .02), (-HW + .16, top - .02), (-HW + .02, top - .16)], .03, 'black', bevel=.004, holes=[rrect(-.45, 2.6, .45, 3.7, .08, 3)])
        K.loft([[(x, y, z) for z in (HW - .02, 0, -HW + .02)] for x, y in ((-1.55, top - .02), (-1.75, 3.86), (-1.95, 3.5), (-2.15, 3.2), (-2.4, 3.05), (-3.6, 3.0))], 'black', center=lambda i: (0, 2.4, 0), crease=40); K.loft([[(-3.6, y, z) for z in (HW, 0, -HW)] for y in (3.0, 2.3, 1.6)], 'black', center=lambda i: (0, 2.3, 0)); K.box(-.2, 1.42, 0, 6.8, .05, 2.4, 'grime', bevel=0)
        for y in (2.92, 1.7): rivets((-3.602, y, -1.4), (-3.602, y, 1.4), 26, .013, 'black', '-x')
        for s in (-1, 1): rivets((-3.602, 1.75, s * 1.42), (-3.602, 2.88, s * 1.42), 12, .013, 'black', '-x')
        # depósito de fuel: arqueta inclinada, boca, respiradero en cuello de cisne, asas; boca de agua atrás
        K.box(1.6, top + .1, 0, 1.4, .2, 1.5, 'black', bevel=.03); K.box(1.6, top + .21, 0, 1.46, .03, 1.56, 'black', bevel=.008); [K.bolt(1.6 + a * .66, top + .225, b * .7 * k, .02, 'grime', 'y') for a in (-1, 1) for b in (-1, 1) for k in (1, .5, .05)]
        K.lathe([(.26, 0), (.26, .04), (.3, .05), (.3, .08), (.22, .1), (0, .11)], 'grime', 24, at=(1.35, top + .22, 0), crease=35); K.box(1.35, top + .335, 0, .6, .03, .07, 'steel', bevel=.006); K.tube([(2.05, top + .2, .3), (2.05, top + .3, .3), (2.0, top + .36, .3), (1.92, top + .34, .3), (1.9, top + .27, .3)], .035, 'black', 9, smooth=4)
        for x in (.4, -.2): K.tube([(x, top, .5), (x, top + .28, .5), (x - .08, top + .36, .5), (x - .3, top + .3, .5), (x - .34, top, .5)], .018, 'black', 7, smooth=3)
        K.lathe([(.28, 0), (.28, .1), (.31, .11), (.31, .15), (.2, .19), (0, .2)], 'black', 24, at=(-3.0, 3.02, 0), crease=35); K.box(-3.0, 3.24, 0, .66, .03, .07, 'steel', bevel=.006); K.handwheel(-2.68, 3.28, 0, .06, 'brass', 'Y', 4)
        for z in (-.8, -.4, .4, .8): rivets((3.9, top + .013, z), (-1.4, top + .013, z), 30, .012, 'black', 'y') if abs(z) > .5 else None
        # escalerilla trasera, faroles, topera, topes, enganche
        for z in (.85, 1.15): K.tube([(-3.66, 1.5, z), (-3.66, 3.05, z), (-3.62, 3.22, z), (-3.4, 3.22, z), (-3.36, 3.02, z)], .018, 'black', 7, smooth=3)
        for i in range(5): K.tube([(-3.66, 1.65 + i * .29, .85), (-3.66, 1.65 + i * .29, 1.15)], .015, 'black', 6)
        K.box(-3.7, 1.05, 0, .06, .66, 3.0, 'red', bevel=.008); [rivets((-3.732, y, -1.44), (-3.732, y, 1.44), 28, .017, 'red', '-x') for y in (1.32, .78)]; K.box(-3.45, 1.38, 0, .5, .04, 2.9, 'grime', bevel=.005)
        with K.at(-3.735, 1.05, .0, ry=-pi / 2):
            for x, t in ((-.45, 'RENFE'), (.47, '141F2111')):
                with K.at(x, 0, 0): K.text(t, .15, .008, 'line', font=SANS, res=1, width=.4)
        for q in (-1, 1):
            with K.at(-3.73, 1.0, q * .99, ry=pi): K.box(.02, 0, 0, .04, .4, .4, 'black', bevel=.012); K.lathe([(.17, .03), (.17, .07), (.135, .1), (.13, .4), (.142, .41), (.142, .45), (.11, .455)], 'black', 24, 'X', crease=30); K.cyl(.5, 0, 0, .085, .2, 'steel', 'X', 16); K.box(.58, 0, 0, .035, .36, .46, 'grime', bevel=.05); [K.bolt(.045, a * .165, b * .165, .024, 'grime', 'x') for a in (-1, 1) for b in (-1, 1)]
            with K.at(-3.56, 1.6, q * 1.15, ry=pi): K.lathe([(0, -.1), (.09, -.1), (.1, -.07), (.1, .1), (.115, .13)], 'plate', 18, 'X', crease=35); K.ring(.13, 0, 0, .1, .012, 'bright', 'X', 22, 6); G.M = K.M; G.lathe([(.092, .115), (.05, .135), (0, .14)], 'glow', 18, 'X', crease=80)
        K.box(-3.74, .98, 0, .05, .3, .42, 'red', bevel=.012); K.tube([(-3.7, .98, 0), (-3.92, .98, 0), (-4.02, 1.01, 0), (-4.07, 1.09, 0), (-4.02, 1.16, 0), (-3.96, 1.14, 0)], [.05, .05, .048, .042, .03, .02], 'grime', 10, smooth=4)
        pipe([(-3.72, .84, .42), (-3.84, .84, .42), (-3.95, .78, .4), (-3.98, .56, .36), (-3.9, .46, .33)], .035, 'leather', 9, 4); K.box(4.1, .95, 0, .5, .08, .2, 'steel', bevel=.01); K.box(3.9, 1.75, 0, .5, .05, 2.4, 'grime', bevel=.006)
        # suciedad
        p = dirt().patch
        for s in (-1, 1):
            z = s * (HW + .001); u = lambda a: (s * a, 0, 0)
            for x, y, a, b, c, f in ((2.3, 3.55, .55, .5, 3, 0), (1.7, 3.3, .5, .85, 0, 0), (.6, 3.5, .5, .5, 1, 0), (-.7, 3.45, .6, .55, 0, 1), (2.6, 2.35, .4, .5, 1, 1), (-.9, 2.3, .6, .55, 0, 0), (-2.9, 2.4, .5, .5, 0, 1), (-1.8, 2.45, .4, .4, 1, 0), (1.5, 2.3, .5, .5, 6, 0), (2.0, 1.95, 1.0, .34, 4, 0), (.05, 1.95, 1.0, .34, 4, 1), (-1.9, 1.95, 1.0, .34, 4, 0), (-3.0, 1.95, .55, .34, 4, 1), (1.2, 3.85, .8, .25, 2, 0), (3.6, 2.3, .28, .4, 4, 0), (3.35, 3.6, .3, .45, 0, 1), (-3.2, 2.0, .3, .3, 6, 0)): p(c, (x, y, z), u(a), (0, b, 0), .006, f)
            p(3, (1.0, top + .013, s * .9), (.9, 0, 0), (0, 0, -.5), .006); p(2, (3.0, top + .013, s * .7), (.9, 0, 0), (0, 0, -.6), .006); p(7, (-.8, top + .013, s * .8), (.5, 0, 0), (0, 0, -.45), .006); p(6, (-3.0, 3.02, s * 1.0), (.5, .02, 0), (0, 0, -.4), .015)
            p(0, (-3.602, 2.4, s * .6), (0, 0, .5), (0, .5, 0), .006, s > 0); p(4, (-3.602, 1.85, s * .7), (0, 0, .7), (0, .25, 0), .006); p(4, (-3.732, .85, s * .75), (0, 0, .7), (0, .13, 0), .02); p(0, (-3.732, 1.1, s * .75), (0, 0, .6), (0, .2, 0), .02, s > 0)
    return [('tender', body, (0, 0, 0), 0)] + parts


def spring(x, y, z, L=.6, n=5, s=1):
    """Ballesta con brida y tirantes."""
    for i in range(n):
        l = L * (1 - i * .8 / n) / 2; b = lambda t: .08 * L * (1 - (t / (L / 2)) ** 2); K.tube([(x + t * l, y - b(t * l) - i * L * .021 + .08 * L, z) for t in (-1, 0, 1)], L * .0135, 'grime', 4)
    K.box(x, y - L * .04, z, L * .1, L * .19, .09, 'grime', bevel=.006)
    for q in (-1, 1): K.cyl(x + q * L / 2, y - .03 * L, z, L * .02, L * .22, 'grime', segs=6)

# ───────────── COCHE DE VIAJEROS ─────────────
CR, CY, CX_ = .30, .50, (2.42, 1.38, -1.38, -2.42)
def wagon():
    global K, G
    globals()['D'] = new('dirt')
    G = Kit('windowGlass', {'glow': glow_material('window_glow', .3)}); w = wheelset_w('wheel_1', CR, 8, color='grime', inner=.04); body = K = new('wagon')
    parts = [('wagon', body, (0, 0, 0), 0)] + [(f'wheel_{i + 1}', w, (x, CY, 0), 0) for i, x in enumerate(CX_)]
    F0, HX, HW, W0, W1, CE = 1.04, 2.36, 1.0, 1.86, 2.62, 2.86
    # bogies
    for c in (1.9, -1.9):
        for s in (-1, 1):
            d = 'z' if s > 0 else '-z'
            K.prism([(c - .78, .6), (c - .7, .44), (c - .36, .44), (c - .24, .56), (c + .24, .56), (c + .36, .44), (c + .7, .44), (c + .78, .6), (c + .78, .68), (c + .3, .76), (c - .3, .76), (c - .78, .68)], .03, 'grime', holes=[rrect(c - .16, .61, c + .16, .71, .03, 2)], z0=s * .74 - .015, bevel=.004)
            for x in (c - .52, c + .52): axlebox(x, CY, s * .79, s)
            for q in (-.07, .07): K.tube([(c + q + .035 * math.cos(t), .57 + .012 * t * .8, s * .79 + .035 * math.sin(t)) for t in (i * 1.05 for i in range(11))], .008, 'steel', 5)
            K.box(c, .775, s * .77, .4, .03, .16, 'grime', bevel=.006); rivets((c - .68, .64, s * .756), (c + .68, .64, s * .756), 9, .011, 'grime', d)
        K.box(c, .7, 0, .3, .12, 1.5, 'grime', bevel=.012); K.cyl(c, .84, 0, .16, .2, 'grime', segs=16)
        for x in (c - .8, c + .8): K.box(x, .62, 0, .05, .07, 1.5, 'grime', bevel=.006)
    # bastidor, tirantes y equipo bajo el piso
    for s in (-1, 1):
        K.box(0, .95, s * .86, 6.0, .16, .05, 'grime', bevel=.008); K.tube([(-1.5, .9, s * .7), (-.55, .55, s * .7), (.55, .55, s * .7), (1.5, .9, s * .7)], .016, 'steel', 7); [K.cyl(x, .72, s * .7, .025, .34, 'grime', segs=8) for x in (-.55, .55)]; rivets((-2.9, .95, s * .886), (2.9, .95, s * .886), 36, .01, 'grime', 'z' if s > 0 else '-z')
    K.cyl(.1, .72, .25, .15, .7, 'grime', 'X', 16, bevel=.02); K.box(-.1, .72, -.4, .6, .28, .36, 'grime', bevel=.012); K.lathe([(.12, 0), (.14, .03), (.14, .25), (.1, .3), (0, .31)], 'grime', 14, at=(-.75, .6, .25))
    K.box(0, F0 - .02, 0, 6.0, .06, 2.0, 'dark', bevel=.006)
    for x, d in ((3.0, 1), (-3.0, -1)):
        K.box(x, .93, 0, .05, .26, 2.0, 'red', bevel=.008); rivets((x + d * .026, .85, -.95), (x + d * .026, .85, .95), 14, .011, 'red', 'x' if d > 0 else '-x'); buffers(x + d * .02, d, .93, .22)
        with K.at(x + d * .02, .93, 0, ry=0 if d > 0 else pi): K.tube([(0, 0, 0), (.1, 0, 0), (.16, .02, 0), (.185, .06, 0), (.15, .095, 0)], [.028, .028, .026, .02, .012], 'steel', 8, smooth=4); K.box(.012, 0, 0, .024, .18, .15, 'grime', bevel=.006); K.tube([(0, -.06, .27), (.06, -.06, .27), (.09, -.2, .26), (.08, -.3, .2), (.02, -.27, .14)], .018, 'leather', 8, smooth=4)
    # costados: contorno con seis ventanas reales
    P, WW = .755, .56; wins = [(i - 2.5) * P for i in range(6)]
    for s in (-1, 1):
        with K.at(0, 0, 0, **SIDE(s)):
            K.prism([(-HX, W0 - .06), (HX, W0 - .06), (HX, 3.09), (-HX, 3.09)], .04, 'ivory', holes=[rrect(x - WW / 2, W0, x + WW / 2, W1, .07, 2, bot=False) for x in wins], z0=HW - .04, back=False)
            n = 32
            for i in range(n): K.box(-HX + (i + .5) * 2 * HX / n, (F0 + W0 - .05) / 2, HW - .015, 2 * HX / n - .004, W0 - .05 - F0, .03, 'maroon', bevel=.006, hide=(2, -1))      # tablillas machihembradas
            K.box(0, W0 - .035, HW + .012, 2 * HX + .03, .045, .035, 'maroon', bevel=.008); K.box(0, F0 + .03, HW + .004, 2 * HX + .02, .06, .02, 'maroon', bevel=.006); K.box(0, W1 + .07, HW + .008, 2 * HX + .02, .025, .025, 'maroon', bevel=.006)
            lining([(-HX + .05, F0 + .085), (HX - .05, F0 + .085), (HX - .05, W0 - .085), (-HX + .05, W0 - .085)], .009, HW + .0025)
            for x in wins:
                fr = rrect(x - WW / 2, W0, x + WW / 2, W1, .07, 2, bot=False); inn = rrect(x - WW / 2 + .035, W0 + .035, x + WW / 2 - .035, W1 - .035, .05, 2, bot=False)
                K.prism(fr, .03, 'varnish', holes=[inn], z0=HW - .035, bevel=.006); K.box(x, W0 + .46, HW - .02, WW - .06, .028, .025, 'varnish', bevel=.005); glass(rrect(x - WW / 2 + .03, W0 + .03, x + WW / 2 - .03, W1 - .03, .05, 2, bot=False), HW - .028, .004)
                K.box(x, W0 + .012, HW + .02, WW + .03, .022, .04, 'brass', bevel=.004)
            for i in range(7): K.box((i - 3) * P, (W0 + W1 + .06) / 2, HW + .006, .05, W1 + .06 - W0, .014, 'ivory', bevel=.004) if 0 < i < 6 else None
            with K.at(0, W1 + .24, HW + .001): K.text(COMPANY, .2, .007, 'maroon', font=SANS, res=1)
            for q in (-1, 1):
                with K.at(q * 1.885, 1.44, HW + .001): K.text('2', .24, .006, 'line', font=SANS, res=1)
            K.box(0, (F0 + W0) / 2, HW - .055, 2 * HX - .1, W0 - F0, .02, 'varnish', bevel=0)
    # testeros con puerta y ventanillas; plataformas abiertas
    rfy = lambda z: CE + .02 + .52 * math.sqrt(max(0, 1 - (z / 1.12) ** 2)); zs = [1.08 - 2.16 * i / 22 for i in range(23)]
    for d in (1, -1):
        with K.at(d * HX, 0, 0, ry=d * pi / 2):
            top = [(z, rfy(z) - .02) for z in (HW * (1 - i / 8) for i in range(17))]
            K.prism([(-HW, F0), (HW, F0)] + top, .04, 'ivory', holes=[[(-.33, F0 + .01), (.33, F0 + .01), (.33, 2.76), (-.33, 2.76)]] + [rrect(q * .67 - .17, 1.9, q * .67 + .17, 2.6, .06, 2) for q in (-1, 1)], z0=-.02, bevel=.004)
            for q in (-1, 1):
                for i in range(6): K.box(q * (.33 + .1117 * (i + .5)), (F0 + 1.8) / 2, .03, .107, 1.8 - F0, .025, 'maroon', bevel=.006, hide=(2, -1))
                K.box(q * .665, 1.81, .036, .67, .04, .04, 'maroon', bevel=.008)
                K.prism(rrect(q * .67 - .19, 1.88, q * .67 + .19, 2.62, .07, 2), .02, 'varnish', holes=[rrect(q * .67 - .15, 1.92, q * .67 + .15, 2.58, .05, 2)], z0=.012, bevel=.005); glass(rrect(q * .67 - .16, 1.91, q * .67 + .16, 2.59, .05, 2), .0, .004)
                K.box(q * .35, (F0 + 2.76) / 2, .03, .05, 2.76 - F0, .05, 'varnish', bevel=.008)
                K.tube([(q * .42, 1.45, .09), (q * .42, 2.1, .09)], .014, 'brass', 8); [K.tube([(q * .42, y, .02), (q * .42, y, .09)], .01, 'brass', 5) for y in (1.5, 2.05)]
            K.box(0, 2.79, .03, .76, .07, .06, 'varnish', bevel=.01)
            K.prism([(-.32, F0 + .01), (.32, F0 + .01), (.32, 2.75), (-.32, 2.75)], .035, 'varnish', holes=[rrect(-.21, 1.9, .21, 2.62, .06, 2)], z0=-.02, bevel=.005); glass(rrect(-.215, 1.895, .215, 2.625, .06, 2), -.005, .004)
            K.box(0, 1.44, .018, .42, .6, .02, 'varnish', bevel=.012); K.box(.26, 1.8, .025, .04, .16, .012, 'brass', bevel=.004); K.tube([(.26, 1.8, .03), (.26, 1.8, .07), (.17, 1.8, .075)], .01, 'brass', 7, smooth=3)
            # barandilla de forja, portezuela, montantes, volante de freno
            D = 3.0 - HX - .05
            for i in range(9): K.box(-.89 + i * .2225, F0 + .02, D / 2 + .0, .21, .03, D + .06, 'dark', bevel=.005, grain=2)
            for q in (-1, 1):
                K.tube([(q * .94, F0, D), (q * .94, rfy(.94) + .01, D)], .022, 'black', 8); K.tube([(q * .94, F0 + .85, D), (q * .36, F0 + .85, D)], .018, 'brass', 8); K.tube([(q * .36, F0, D), (q * .36, F0 + .87, D)], .018, 'black', 8); K.tube([(q * .94, F0 + .1, D), (q * .36, F0 + .1, D)], .012, 'black', 6)
                for i in range(1, 5): x = q * (.36 + .116 * i); K.tube([(x, F0 + .1, D), (x, F0 + .85, D)], .009, 'black', 5); K.box(x, F0 + .5, D, .028, .028, .028, 'black', bevel=0, rot=(.78, .78, 0))
                K.ball(q * .36, F0 + .89, D, .026, 'brass', 10, 6); K.tube([(q * .94, 2.7, D), (q * .88, 3.0, D), (q * .66, rfy(.66), D)], .012, 'black', 6, smooth=4)
                # estribos de acceso a ambos lados
                for i, y in enumerate((.46, .74)): K.box(q * (1.0 - .06 * i) - q * .04, y, D / 2, .16, .028, .5, 'dark', bevel=.006, grain=2)
                for z in (D / 2 - .23, D / 2 + .23): K.box(q * .97, .72, z, .014, .56, .04, 'black', bevel=.003)
                K.tube([(q * .97, F0 + .2, .06), (q * .97, F0 + 1.15, .06)], .015, 'brass', 8); [K.tube([(q * .97, y, 0), (q * .97, y, .06)], .01, 'brass', 5) for y in (F0 + .25, F0 + 1.1)]
            for y in (.35, .8): K.tube([(-.34, F0 + y, D), (-.12, F0 + y - .07, D + .01), (.12, F0 + y - .07, D + .01), (.34, F0 + y, D)], .008, 'steel', 5, smooth=3)
            if d < 0: K.tube([(.62, F0, D - .14), (.62, F0 + 1.02, D - .14)], .018, 'black', 8); K.handwheel(.62, F0 + 1.03, D - .14, .15, 'red', 'Y', 5)
    # techo curvo, nervios, cornisa, respiraderos, tubo de estufa
    prof = [(z, rfy(z) + .03) for z in zs] + [(z, rfy(z)) for z in reversed(zs)]
    with K.at(-3.04, 0, 0, ry=pi / 2): K.prism(prof, 6.08, 'roof', smooth=30, uv=.4)
    for i in range(9): x = -3.02 + i * .755; K.tube([(x, rfy(z) + .033, z) for z in zs[::2]], .009, 'roof', 5)
    for s in (-1, 1): K.box(0, CE + .13, s * 1.075, 6.1, .05, .035, 'ivory', bevel=.01); K.box(0, 3.06, s * 1.015, 2 * HX + .04, .07, .05, 'ivory', bevel=.014); [K.box(-HX + .06 + i * (2 * HX - .12) / 20, 3.0, s * 1.012, .05, .05, .03, 'ivory', bevel=0) for i in range(21)]
    for x in (-1.7, -.57, .57, 1.7): K.lathe([(.05, 0), (.05, .06), (.09, .07), (.1, .1), (.06, .125), (0, .13)], 'roof', 14, at=(x, rfy(0) + .025, 0)) 
    K.lathe([(.06, 0), (.06, .02), (.04, .03), (.04, .12), (.075, .125), (.05, .15), (0, .155)], 'black', 14, at=(1.13, rfy(.5) + .02, .5))
    # interior: suelo, asientos de listones, rejillas, lámparas y techo de tablilla
    for i in range(12): K.box(0, F0 + .015, -.9 + i * .1636, 2 * HX - .08, .02, .155, 'wood', bevel=0)
    for i in range(12): z = -.93 + i * .169; K.box(0, rfy(z) - .015, z, 2 * HX - .06, .014, .16, 'ivory', bevel=0, rot=(-math.atan((rfy(z + .02) - rfy(z - .02)) / .04), 0, 0))
    for x in (-1.5, -.5, .5, 1.5):
        for s in (-1, 1):
            for q in (-1, 1):
                for i in range(4): K.box(x + q * (.1 + i * .085), F0 + .42, s * .62, .072, .022, .64, 'varnish', bevel=0)
                for i in range(5): K.box(x + q * (.045 - i * .006), F0 + .53 + i * .1, s * .62, .018, .082, .64, 'varnish', bevel=0)
                K.box(x + q * .2, F0 + .2, s * .34, .3, .4, .025, 'black', bevel=.006); K.tube([(x + q * .06, F0 + .44, s * .31), (x + q * .08, F0 + .62, s * .31), (x + q * .3, F0 + .62, s * .31), (x + q * .34, F0 + .42, s * .31)], .012, 'black', 6, smooth=3)
            K.box(x, F0 + .5, s * .31, .05, 1.0, .03, 'varnish', bevel=.008); K.ball(x, F0 + 1.02, s * .31, .025, 'brass', 8, 5)
    for s in (-1, 1):
        for q in (.0, .07, .14): K.tube([(-HX + .08, 2.72 + q * .15, s * (.93 - q)), (HX - .08, 2.72 + q * .15, s * (.93 - q))], .007, 'brass', 5)
    G.M = Matrix.Identity(4)
    for x in (-1.13, 0, 1.13): K.tube([(x, rfy(0) - .02, 0), (x, rfy(0) - .2, 0)], .01, 'brass', 6); K.lathe([(.11, -.24), (.05, -.19), (0, -.18)], 'brass', 14, at=(x, rfy(0), 0)); G.ball(x, rfy(0) - .28, 0, .055, 'glow', 12, 7)
    for q in (-1, 1): lamp(-3.0, F0 + .14, q * .82, .5, -1)
    # suciedad: barro abajo, regueros bajo ventanas y cornisa, hollín en el techo, hojas en las plataformas
    p = dirt().patch
    for s in (-1, 1):
        z = s * (HW + .004); u = lambda a: (s * a, 0, 0)
        for i in range(5): p(4, (-1.9 + i * .95, 1.3, z), u(.5), (0, .22, 0), .006, i % 2)
        for i, x in enumerate(wins): p((1, 0, 1, 1, 0, 1)[i], (x, 1.62, z), u(.26), (0, .2, 0), .02, i % 2); p((0, 1)[i % 2], (x + .37, 2.68, z), u(.2), (0, .28, 0), .012, i % 3 == 0)
        p(2, (.6, 2.95, z), u(1.0), (0, .12, 0), .01)
    for x, z, a, c in ((-2.0, .3, .8, 2), (.0, -.3, .9, 2), (1.9, .25, .8, 2), (1.0, .55, .5, 6), (-.9, -.55, .5, 6)):
        t = math.atan((rfy(z + .02) - rfy(z - .02)) / .04); p(c, (x, rfy(z) + .034, z), (a, 0, 0), (0, -math.sin(t) * .28, -math.cos(t) * .28), .03)
    for d in (1, -1): p(7, (d * 2.7, F0 + .036, .2), (.28, 0, 0), (0, 0, -.5), .004); p(3, (d * 2.7, F0 + .036, -.4), (.26, 0, 0), (0, 0, -.35), .004); p(4, (d * 3.026, .87, .5), (0, 0, -d * .45), (0, .08, 0), .018); p(4, (d * 3.026, .87, -.5), (0, 0, -d * .45), (0, .08, 0), .018)
    return parts

# ───────────── Montaje, AO, desgaste y exportación ─────────────
BUILD = {'locomotive': locomotive, 'tender': tender, 'wagon': wagon}
WEAR = {'locomotive': dict(chimney=4.26 * S), 'tender': {}, 'wagon': {}}
def make(name, seed):
    """Un objeto por pieza (los ejes iguales comparten malla). Devuelve [(objeto, kit)], cristales y calcas."""
    global MAT
    random.seed(seed); MAT = materials(); parts = BUILD[name](); cache, out = {}, []
    for i, (n, kit, o, rot) in enumerate(parts):
        if id(kit) in cache: ob = bpy.data.objects.new(n, cache[id(kit)].data); bpy.context.scene.collection.objects.link(ob)
        else: kit.name = n; (kit.refine(.75 if name != 'locomotive' else .55, slim=.2 if name == 'wagon' else .14) if i == 0 else None); ob = kit.to_object(); cache[id(kit)] = ob
        ob.location = C3 @ V(o); ob.rotation_euler = (0, -rot, 0); out.append((ob, kit))
    t = sum(k.tris() for _, k in out) + G.tris() + D.tris(); bb = [p for _, k in out[:1] for p in k.v]
    print(name, 'tris', t, '| calcas', D.tris(), '| min', [round(min(p[i] for p in bb), 3) for i in range(3)], 'max', [round(max(p[i] for p in bb), 3) for i in range(3)], flush=True)
    return out, G.to_object(), D.to_object()

if __name__ == '__main__':
    for i, n in enumerate([n for n in BUILD if n in sys.argv] or list(BUILD)):
        reset(); obs, gl, dt = make(n, 20 + i); uniq = list({o.data.name: (o, k) for o, k in reversed(obs)}.values())[::-1]; ao, vao = None, {}
        if not DRAFT:
            bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -.002)); ground = bpy.context.object; bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, .06)); bed = bpy.context.object; bed.scale = (16, 2.2, 1)
            mv = [o for o, _ in uniq if o is not obs[0][0]]; ao, vao = bake_atlas([(mv, [gl, dt]), ([obs[0][0]], [gl, dt])], n, 2048, 64, distance=.8); bpy.data.objects.remove(ground); bpy.data.objects.remove(bed)
        for o, k in uniq: weather(k, o, vao.get(o.name), grime_fn(n, **WEAR[n]) if o is obs[0][0] else grime_fn(n))
        export_with_ao(os.path.join(HERE, 'out', f'{n}.glb'), [o for o, _ in obs] + [gl, dt], ao)
