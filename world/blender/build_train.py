"""Tren de vapor: locomotora 0-6-0, ténder y coche de viajeros. Ejes glTF: avanza hacia +X, centrado en Z = 0,
   origen a ras de suelo en el centro de cada vehículo. Vía de 1.2 m entre centros de raíl, cabeza del raíl en Y = 0.20.
   python3 build_train.py [locomotive tender wagon] [--draft] [--preview]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *

DRAFT = '--draft' in sys.argv
NUMBER, NAME, COMPANY = '7', 'LUCIÉRNAGA', 'F. C. DEL BOSQUE'
RAIL, GZ = .20, .60            # cabeza del raíl y semiancho de vía
pi = math.pi; R = random.uniform
UV = dict(black=.5, green=.45, red=.6, cream=1.0, maroon=1.0, steel=1.2, brass=1.5, copper=1.5, wood=1.0, varnish=1.0, roof=.4, white=1.0, leather=1.2, dark=1.0)
GRAIN = ('wood', 'varnish', 'cream', 'maroon', 'dark')
SETS = {
    'black': ('paint', '#303133'), 'green': ('paint', '#2c6148'), 'red': ('paint', '#b8281d'), 'line': ('paint', '#ecc777'), 'roof': ('paint', '#7d8380'), 'white': ('paint', '#f7f2e4'),
    'steel': ('steel', '#a9adb2'), 'brass': ('steel', '#e3ae4e'), 'copper': ('steel', '#d98660'), 'leather': ('paint', '#6d3a22'),
    'wood': ('wood', None), 'varnish': ('wood', '#c98d62'), 'dark': ('wood', '#8a6a52'), 'cream': ('paintwood', '#f1e5c6'), 'maroon': ('paintwood', '#8d2a2c'),
}
def materials():
    m = {k: tinted(k, t, c) for k, (t, c) in SETS.items()}
    m['coal'] = pbr_material('coal', color=hexc('#17171a'), rough=.42)
    return m
K = G = MAT = None
def new(name): return Kit(name, MAT, UV, GRAIN)
def glass(poly, z, d=.008): G.M = K.M; G.prism(poly, d, 'glow', z0=z)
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

# ───────────── Ruedas: un objeto por eje, origen en el eje ─────────────
def wheelset(name, r, spokes, crank=0, color='red', inner=0.045):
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

def spring(x, y, z, L=.6, n=5, s=1):
    """Ballesta con brida y tirantes."""
    for i in range(n):
        l = L * (1 - i * .16) / 2; b = lambda t: .05 * (1 - (t / (L / 2)) ** 2)
        K.tube([(x + t * l, y - b(t * l) - i * .013 + .05, z) for t in (-1, -.5, 0, .5, 1)], .0095, 'black', 4)
    K.box(x, y - .025, z, .06, .1, .075, 'steel', bevel=.006)
    for q in (-1, 1): K.cyl(x + q * L / 2, y + .02, z, .012, .12, 'steel', segs=7); K.bolt(x + q * L / 2, y + .08, z, .016, 'steel', 'y')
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
def coupling(x, d, y=.93, hose=True, L=.3):
    """Gancho de tracción, husillo con eslabones y manga de freno."""
    with K.at(x, y, 0, ry=0 if d > 0 else pi):
        K.box(.012, 0, 0, .024, .2, .16, 'black', bevel=.006); K.tube([(0, 0, 0), (.12, 0, 0), (.2, .02, 0), (.235, .07, 0), (.2, .115, 0), (.16, .1, 0)], [.03, .03, .03, .026, .02, .012], 'steel', 8, smooth=4)
        for s in (-1, 1): K.tube([(.13, 0, s * .035), (.16, -.1, s * .04), (.17, -.2, s * .035)], .011, 'steel', 6, smooth=3)
        K.cyl(.17, -.2, 0, .016, .12, 'steel', 'Z', 8); K.cyl(.175, -.28, 0, .016, .2, 'steel', 'Y', 8); K.tube([(.175, -.28, -.08), (.175, -.28, .02)], .008, 'steel', 6); K.ball(.175, -.28, -.09, .02, 'steel', 8, 5); K.ring(.18, -.37, 0, .045, .01, 'steel', 'X', 12, 5)
        if hose:
            K.tube([(.01, -.03, .27), (.06, -.03, .27), (.06, .1, .27)], .02, 'black', 8, smooth=3); K.ring(.06, .1, .27, .02, .009, 'brass', 'Y', 10, 5)
            K.tube([(.06, .1, .27), (.075, .19, .26), (.13, .2, .25), (.16, .05, .235), (.15, -.12, .22), (.1, -.19, .2), (.04, -.12, .19)], .019, 'leather', 8, smooth=4)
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

# ───────────── LOCOMOTORA ─────────────
LR, LY = .40, .60                       # radio de rodadura y altura del eje
AX = (1.0, .05, -.9); CR = .17          # ejes motores y radio de manivela
ROD = 1.13                              # biela motriz: muñequilla → cruceta
BY, BR, FP = 1.88, .53, 1.10            # caldera (centro, radio) y plataforma
def locomotive():
    global K, G
    G = Kit('windowGlass', {'glow': glow_material()}); body = new('locomotive'); parts = []
    w = wheelset('wheel_1', LR, 12, CR)
    parts += [('wheel_1', w, (AX[0], LY, 0)), ('wheel_2', w, (AX[1], LY, 0)), ('wheel_3', w, (AX[2], LY, 0))]
    for s, sd, th in ((1, 'R', 0), (-1, 'L', pi / 2)):
        pin = V((AX[1] + CR * math.cos(th), LY + CR * math.sin(th), 0)); eye = lambda x, y, r, z0, d, m='steel': K.lathe([(r, z0), (r, z0 + d), (r * .55, z0 + d), (r * .55, z0 + d + .012), (0, z0 + d + .012)], m, 18, 'Z', (x, y, 0))
        # biela de acoplamiento (une las tres ruedas; se traslada en círculo sin girar)
        K = new(f'rod_coupling_{sd}')
        with K.at(pin.x, pin.y, 0, s=(1, 1, s)):
            for a, b in ((AX[0] - AX[1], 0), (0, AX[2] - AX[1])):
                a, b = max(a, b), min(a, b); L = a - b; K.prism([(b, -.032), (b + L * .5, -.026), (a, -.032), (a, .032), (b + L * .5, .026), (b, .032)], .034, 'steel', z0=.722, bevel=.006)
                K.prism([(b + .1, -.012), (a - .1, -.012), (a - .1, .012), (b + .1, .012)], .003, 'red', z0=.755)
            for x in (AX[0] - AX[1], 0, AX[2] - AX[1]):
                eye(x, 0, .066, .714, .046); K.lathe([(.03, .76), (.03, .776), (0, .776)], 'brass', 12, 'Z', (x, 0, 0)); K.lathe([(.018, 0), (.018, .03), (.024, .034), (.024, .045), (0, .05)], 'brass', 8, at=(x, .062, .738))
        parts.append((f'rod_coupling_{sd}', K, tuple(pin)))
        # biela motriz: gira en la muñequilla del eje 2, el otro extremo va en la cruceta
        dy = -pin.y + LY; phi = math.asin(dy / ROD); cx = pin.x + ROD * math.cos(phi)
        K = new(f'rod_connecting_{sd}')
        with K.at(pin.x, pin.y, 0, rz=phi), K.at(0, 0, 0, s=(1, 1, s)):
            K.cyl(0, 0, .80, .036, .09, 'steel', 'Z', 12)
            K.prism([(0, -.04), (ROD, -.026), (ROD, .026), (0, .04)], .036, 'steel', z0=.80, bevel=.007); K.prism([(.13, -.016), (ROD - .1, -.01), (ROD - .1, .01), (.13, .016)], .003, 'red', z0=.8355)
            K.box(0, 0, .818, .17, .15, .054, 'steel', bevel=.012); eye(0, 0, .055, .845, .012, 'brass'); eye(ROD, 0, .048, .794, .05)
            for q in (-1, 1): K.bolt(.055 * q, .073, .818, .012, 'steel', 'y')
            K.lathe([(.018, 0), (.018, .03), (.024, .034), (.024, .045), (0, .05)], 'brass', 8, at=(0, .075, .818))
        parts.append((f'rod_connecting_{sd}', K, tuple(pin)))
        K = new(f'rod_piston_{sd}')     # cruceta + vástago: solo se desplaza en X
        with K.at(cx, LY, 0, s=(1, 1, s)):
            K.box(0, 0, .895, .17, .13, .07, 'steel', bevel=.01); K.cyl(0, 0, .86, .03, .13, 'steel', 'Z', 12)
            for q in (-1, 1): K.box(0, q * .072, .895, .2, .02, .09, 'brass', bevel=.004)
            K.cyl(.32, 0, .895, .022, .6, 'steel', 'X', 12); K.lathe([(.022, .08), (.036, .085), (.036, .13), (.022, .14)], 'steel', 12, 'X', (0, 0, .895))
        parts.append((f'rod_piston_{sd}', K, (cx, LY, 0)))

    K = body
    # ── bastidor
    for s in (-1, 1):
        fr = [(-2.7, .72), (-2.45, .5), (-1.4, .5), (-1.25, .42), (1.35, .42), (1.5, .5), (2.3, .5), (2.7, .72), (2.7, 1.08), (-2.7, 1.08)]
        K.prism(fr, .035, 'black', holes=[rrect(a - .16, .62, a + .16, .84, .05, 2) for a in (-1.85, -.42, .52)], z0=s * .47 - .0175, bevel=.004)
        rivets((-2.6, 1.02, s * .49), (2.6, 1.02, s * .49), 30, .012, 'black', 'z' if s > 0 else '-z')
        for a in AX: K.box(a, .62, s * .49, .2, .26, .035, 'black', bevel=.01); spring(a, .98 - .02, s * .53, .5, 4)
        for a in (.525, -.425, -1.38):       # zapatas de freno
            K.tube([(a, 1.02, s * .6), (a + .02, .62, s * .6)], .016, 'black', 6); K.box(a + .035, .62, s * .6, .05, .22, .07, 'black', bevel=.012)
        K.tube([(-1.45, .45, s * .52), (.6, .45, s * .52)], .012, 'steel', 6)
    for x in (-2.2, -1.42, -.42, .52, 1.45): K.box(x, .78, 0, .05, .4, .93, 'black', bevel=0)
    K.lathe([(0, -.42), (.17, -.42), (.19, -.38), (.19, .38), (.17, .42), (0, .42)], 'black', 16, 'Z', (-1.95, .72, 0))      # calderín de aire bajo la cabina
    # ── plataforma con faldón remachado y filete
    K.box(.72, FP, 0, 4.0, .03, 2.0, 'black', bevel=.006)
    for s in (-1, 1):
        K.box(.72, FP - .06, s * .985, 4.0, .1, .022, 'red', bevel=.004); rivets((-1.2, FP - .055, s * .997), (2.64, FP - .055, s * .997), 34, .01, 'red', 'z' if s > 0 else '-z')
    for i in range(9): K.box(-1.0 + i * .45, FP + .017, .84, .02, .006, .28, 'steel', bevel=0); K.box(-1.0 + i * .45, FP + .017, -.84, .02, .006, .28, 'steel', bevel=0)
    # ── toperas, topes, enganches, quitapiedras
    for x, d in ((2.72, 1), (-2.72, -1)):
        K.box(x, .93, 0, .06, .34, 2.06, 'red', bevel=.008)
        for y in (.79, 1.07): rivets((x + d * .031, y, -.98), (x + d * .031, y, .98), 18, .011, 'red', 'x' if d > 0 else '-x')
        with K.at(x + d * .032, .93, 0, ry=d * pi / 2): lining(rrect(-.99, -.125, .99, .125, .02, 2), .01, 0)
    buffers(2.75, 1, .93, .4); coupling(2.75, 1); buffers(-2.75, -1, .93, .3); coupling(-2.75, -1)
    for q in (-1, 1):
        K.prism([(2.5, .28), (2.62, .24), (2.68, .3), (2.66, .78), (2.52, .78)], .03, 'black', z0=q * GZ - .015, bevel=.004)
        grab((2.6, 1.1, q * .92), (2.6, 1.45, q * .92), (0, 0, 0), .012)
    for a, b in ((-.32, 'N.º'), (.33, NUMBER)):
        with K.at(2.753, .945, -a, ry=pi / 2): K.text(b, .2 if b == NUMBER else .14, .008, 'line', res=2)
    # ── caldera, virolas de latón y caja de humos
    K.lathe([(BR, -.8), (BR, 1.36)], 'green', 40, 'X', (0, BY, 0), uv=.45)
    for x in (-.62, 0, .62, 1.27): K.lathe([(BR, x - .025), (BR + .011, x - .022), (BR + .011, x + .022), (BR, x + .025)], 'brass', 40, 'X', (0, BY, 0), crease=30)
    for x in (-.62, 0, .62, 1.27):
        for e in (-.034, .034): K.lathe([(BR + .003, x + e - .005), (BR + .003, x + e + .005)], 'line', 40, 'X', (0, BY, 0))
    SB = BR + .035; K.lathe([(BR, 1.32), (SB, 1.34), (SB, 2.24), (SB - .02, 2.27), (0, 2.27)], 'black', 40, 'X', (0, BY, 0), crease=30, uv=.6)
    for x in (1.37, 2.2):
        for i in range(36): a = 2 * pi * i / 36; K.rivet(x, BY + SB * math.cos(a), SB * math.sin(a), .013, 'black', (a, 0, 0), 5)
    for i in range(28): a = 2 * pi * i / 28; K.rivet(2.27, BY + (SB - .05) * math.cos(a), (SB - .05) * math.sin(a), .012, 'black', 'x', 5)
    # puerta de la caja de humos: abombada, bisagras, mariposas y volante doble
    K.lathe([(.43, 2.265), (.43, 2.29), (.4, 2.31), (.25, 2.35), (0, 2.37)], 'black', 36, 'X', (0, BY, 0), crease=40); K.ring(2.29, BY, 0, .425, .012, 'steel', 'X', 36, 6)
    for y in (-.17, .17):
        K.box(2.335, BY + y, -.13, .022, .05, .56, 'steel', bevel=.006, rot=(0, .11, 0)); K.cyl(2.3, BY + y, -.44, .022, .09, 'steel', segs=10); [K.bolt(2.35 - abs(z) * .06, BY + y, z, .011, 'black', 'x') for z in (-.32, -.16, 0, .1)]
    for i in range(10):
        a = 2 * pi * (i + .5) / 10
        with K.at(2.285, BY + .46 * math.cos(a), .46 * math.sin(a), rx=a): K.box(.012, -.02, 0, .022, .085, .03, 'steel', bevel=.005); K.bolt(.02, .0, 0, .013, 'steel', 'x')
    K.lathe([(.05, 2.365), (.05, 2.39), (.02, 2.4), (.02, 2.46), (0, 2.46)], 'steel', 14, 'X', (0, BY, 0))
    for a, x in ((.5, 2.41), (2.3, 2.44)): K.tube([(x, BY, 0), (x + .01, BY + .15 * math.cos(a), .15 * math.sin(a))], [.012, .009], 'steel', 7); K.ball(x + .01, BY + .16 * math.cos(a), .16 * math.sin(a), .018, 'steel', 8, 5)
    # silla de la caja de humos
    with K.at(1.42, FP + .015, 0, ry=pi / 2): K.prism([(-.6, 0), (.6, 0), (.6, .03), (.46, .1), (.44, .5), (-.44, .5), (-.46, .1), (-.6, .03)], .76, 'black', z0=0, bevel=.01)
    for s in (-1, 1): rivets((1.5, FP + .035, s * .55), (2.1, FP + .035, s * .55), 7, .013, 'steel', 'y')
    # ── chimenea con corona de cobre
    K.lathe([(.27, SB - .06), (.25, SB - .0), (.18, SB + .07), (.155, SB + .16), (.165, SB + .78), (.19, SB + .8), (.19, SB + .83)], 'black', 28, at=(1.85, BY, 0), crease=40)
    K.lathe([(.19, SB + .8), (.215, SB + .83), (.235, SB + .9), (.225, SB + .95), (.2, SB + .97), (.16, SB + .96), (.15, SB + .9), (.14, SB + .4), (0, SB + .4)], 'copper', 28, at=(1.85, BY, 0), crease=50)
    K.lathe([(.158, SB + .2), (.17, SB + .205), (.17, SB + .235), (.159, SB + .24)], 'brass', 28, at=(1.85, BY, 0)); 
    for i in range(12): a = 2 * pi * i / 12; K.rivet(1.85 + .235 * math.cos(a), BY + math.sqrt(max(0, SB ** 2 - (.235 * math.sin(a)) ** 2)) + .02, .235 * math.sin(a), .013, 'black', 'y', 5)
    # ── cúpulas: arenero (verde con filetes) y domo de vapor (latón)
    def dome(x, r, h, mat, cap):
        K.lathe([(r * 1.32, BR - .1), (r * 1.26, BR - .01), (r * 1.06, BR + .06), (r, BR + .12), (r, BR + h * .55), (r * .93, BR + h * .75), (r * .72, BR + h * .91), (r * .4, BR + h * .985), (0, BR + h)], mat, 28, at=(x, BY, 0), crease=50)
        for y in (.13, h * .52): K.lathe([(r, BR + y - .012), (r + .012, BR + y - .008), (r + .012, BR + y + .008), (r, BR + y + .012)], cap, 28, at=(x, BY, 0))
    dome(1.0, .19, .46, 'green', 'brass'); K.lathe([(.07, BR + .44), (.07, BR + .48), (.03, BR + .5), (0, BR + .5)], 'brass', 14, at=(1.0, BY, 0))
    dome(.3, .22, .56, 'brass', 'copper')
    for s in (-1, 1):       # tubos de arena
        K.tube([(1.0, BY + BR + .1, s * .18), (1.0, BY + .42, s * .42), (1.08, BY, s * .57), (1.2, 1.35, s * .6), (1.35, 1.12, s * .68)], .014, 'black', 7, smooth=4); K.tube([(1.38, 1.08, s * .64), (1.4, .6, s * .62), (1.36, .3, s * GZ)], .014, 'black', 7, smooth=3)
    # campana
    K.tube([(-.25, BY + BR - .01, -.12), (-.25, BY + BR + .2, -.12), (-.25, BY + BR + .28, 0), (-.25, BY + BR + .2, .12), (-.25, BY + BR - .01, .12)], .014, 'black', 7, smooth=4)
    K.lathe([(.0, .0), (.03, -.005), (.05, -.03), (.058, -.1), (.09, -.16), (.085, -.165), (.0, -.06)][::-1], 'brass', 20, at=(-.25, BY + BR + .25, 0), crease=45); K.ball(-.25, BY + BR + .07, 0, .02, 'steel', 8, 5)
    # válvulas de seguridad y silbato
    K.box(-.95, BY + .61, 0, .3, .05, .2, 'brass', bevel=.01)
    for x in (-1.03, -.87): K.lathe([(.045, .62), (.045, .68), (.032, .7), (.032, .84), (.042, .86), (.042, .9), (.015, .91), (.015, .95), (0, .96)], 'brass', 14, at=(x, BY, 0))
    K.tube([(-1.12, BY + .58, .22), (-1.12, BY + .75, .22)], .013, 'brass', 7); K.lathe([(.013, .74), (.034, .76), (.034, .79), (.026, .79), (.026, .8), (.034, .8), (.034, .96), (.02, .985), (0, .99)], 'brass', 14, at=(-1.12, BY, .22))
    # ── hogar (envolvente) con virotillos
    fb = [(-.56, FP + .01)] + [(.56, FP + .01)] + [(.56 * math.cos(t), BY + .06 + .56 * math.sin(t)) for t in (pi * i / 16 for i in range(17))]
    with K.at(-1.3, 0, 0, ry=pi / 2): K.prism(fb, .56, 'green', z0=0, bevel=.02, smooth=40); lining([(x * .9, (y - 1.6) * .9 + 1.6) for x, y in fb], .012, .561)
    for x in (-1.24, -.79): K.tube([(x, FP + .02, .565), (x, BY + .06, .565)] + [(x, BY + .06 + .565 * math.sin(t), .565 * math.cos(t)) for t in (pi * i / 14 for i in range(1, 14))] + [(x, BY + .06, -.565), (x, FP + .02, -.565)], .011, 'brass', 5)
    for s in (-1, 1):
        for i in range(5):
            for j in range(4): K.rivet(-1.17 + j * .1, 1.24 + i * .13, s * .56, .01, 'green', 'z' if s > 0 else '-z', 5)
    # ── pasamanos, conducciones de cobre, inyectores, bomba de aire
    for s in (-1, 1):
        a = .62; y, z = BY + (BR + .06) * math.sin(a), s * (BR + .06) * math.cos(a)
        K.tube([(-1.25, y, z), (2.0, y, z), (2.2, y, z), (2.32, y - .02, z * .93)], .014, 'steel', 8)
        for x in (-.95, -.3, .32, .95, 1.6, 2.15): q = 1 if x < 1.35 else (BR + .035) / BR; K.tube([(x, BY + BR * q * math.sin(a), s * BR * q * math.cos(a)), (x, y, z)], .009, 'steel', 6); K.ball(x, y, z, .022, 'steel', 8, 5)
        # tubería de alimentación con válvula de retención
        K.tube([(-1.3, 1.3, s * .72), (-.9, 1.3, s * .68), (.35, 1.34, s * .66), (.6, 1.42, s * .66), (.68, 1.6, s * .64), (.68, 1.78, s * .6)], .022, 'copper', 9, smooth=4)
        K.lathe([(.045, 0), (.045, .03), (.03, .04), (.03, .12), (.04, .13), (.04, .16), (.02, .18), (0, .19)], 'brass', 12, at=(.68, 1.76, s * .6)); K.cyl(.68, 1.83, s * .55, .028, .12, 'brass', 'Z', 10); K.lathe([(.06, -.012), (.06, .012), (0, .012)], 'brass', 14, 'Z', (.68, 1.83, s * (BR - .005)))
        for x in (-.8, -.1): K.box(x, 1.2, s * .67, .02, .2, .03, 'black', bevel=.004)
        K.tube([(-1.3, 1.52, s * .62), (-.2, 1.52, s * .585), (.9, 1.5, s * .59), (1.3, 1.44, s * .62), (1.6, 1.25, s * .74), (1.72, 1.12, s * .82)], .011, 'copper', 7, smooth=4)
        # inyector bajo la cabina
        K.lathe([(.02, -.2), (.045, -.18), (.045, -.1), (.03, -.08), (.03, .06), (.05, .08), (.05, .16), (.02, .2)], 'brass', 12, 'X', (-1.6, .82, s * .8)); K.tube([(-1.4, .82, s * .8), (-1.3, .84, s * .8), (-1.26, 1.0, s * .76), (-1.3, 1.3, s * .72)], .02, 'copper', 8, smooth=4); K.handwheel(-1.6, .92, s * .8, .04, 'red', 'Y', 3)
    with K.at(-.38, FP + .015, .83):        # bomba de aire de dos cilindros (derecha)
        for y, r, h in ((.02, .115, .24), (.36, .1, .22)):
            K.lathe([(0, y), (r + .02, y), (r + .02, y + .025), (r, y + .03), (r, y + h - .03), (r + .02, y + h - .025), (r + .02, y + h), (0, y + h)], 'black', 18, crease=30); [K.bolt((r + .008) * math.cos(a), y + h, (r + .008) * math.sin(a), .01, 'steel', 'y') for a in (2 * pi * i / 8 for i in range(8))]
            for i in range(4): K.lathe([(r, y + .055 + i * .04), (r + .013, y + .06 + i * .04), (r, y + .065 + i * .04)], 'black', 18) if y < .1 else None
        K.cyl(0, .31, 0, .025, .12, 'steel', segs=10)
        for a in (-1, 1): K.cyl(a * .075, .31, 0, .012, .12, 'steel', segs=7)
        K.tube([(0, .58, 0), (0, .66, 0), (-.05, .7, -.08), (-.1, .72, -.28)], .016, 'copper', 8, smooth=4); K.tube([(.1, .15, 0), (.19, .15, 0), (.21, .05, 0), (.21, -.08, 0)], .016, 'copper', 8, smooth=3)
    with K.at(-.35, FP + .015, -.82): K.box(0, .16, 0, .5, .3, .26, 'green', bevel=.015); K.box(0, .325, 0, .54, .03, .3, 'black', bevel=.008); K.box(0, .2, -.135, .06, .08, .015, 'brass', bevel=.004); [K.box(q, .29, -.13, .04, .08, .012, 'black', bevel=.003) for q in (-.17, .17)]      # caja de herramientas
    with K.at(.35, FP + .015, -.84): K.box(0, .1, 0, .16, .16, .14, 'black', bevel=.012); K.box(0, .19, 0, .18, .02, .16, 'brass', bevel=.005); K.handwheel(0, .1, -.09, .05, 'brass', 'Z', 4); [K.tube([(-.05 + i * .035, .1, .07), (-.05 + i * .035, .2, .14), (-.02 + i * .05, .4, .24)], .006, 'copper', 5, smooth=3) for i in range(4)]    # engrasador
    # barra de marcha
    K.box(-.2, 1.24, .72, 2.2, .045, .016, 'steel', bevel=.004); K.tube([(.9, 1.24, .72), (.98, 1.08, .7), (.98, .9, .55)], .016, 'steel', 7)
    # placa con el nombre a cada lado
    for s in (-1, 1):
        with K.at(.12, BY - .06, 0, **SIDE(s)), K.at(0, 0, BR + .012):
            K.box(0, 0, 0, .92, .13, .02, 'brass', bevel=.006); K.box(0, 0, .008, .88, .095, .008, 'red', bevel=.002)
            with K.at(0, 0, .012): K.text(NAME, .085, .007, 'brass', res=2, width=.82)
    # ── cilindros
    for s in (-1, 1):
        with K.at(1.85, LY, s * .87, s=(1, 1, s)):
            K.lathe([(0, -.31), (.05, -.31), (.05, -.36), (.075, -.36), (.075, -.3), (.19, -.3), (.215, -.285), (.215, -.245), (.2, -.24), (.2, .24), (.215, .245), (.215, .285), (.19, .3), (.12, .315), (0, .32)], 'black', 28, 'X', crease=30)
            K.lathe([(.201, -.2), (.204, -.2), (.204, .2), (.201, .2)], 'green', 28, 'X', crease=30)
            for x in (-.17, .17): K.lathe([(.203, x - .012), (.21, x - .012), (.21, x + .012), (.203, x + .012)], 'brass', 28, 'X')
            for i in range(12):
                a = 2 * pi * i / 12
                for x, d in ((.29, 'x'), (-.29, '-x')): K.bolt(x, .165 * math.cos(a), .165 * math.sin(a), .013, 'steel', d)
            K.box(0, .28, -.08, .5, .22, .3, 'black', bevel=.012); K.box(0, .4, -.08, .54, .03, .33, 'black', bevel=.006); K.box(0, .1, -.25, .5, .5, .24, 'black', bevel=.01)
            for x in (-.22, -.07, .07, .22): K.bolt(x, .415, .055, .013, 'steel', 'y')
            K.tube([(.0, .42, -.12), (0, .62, -.16), (0, .85, -.27), (0, 1.0, -.36)], .06, 'black', 12, smooth=4); K.ring(0, .44, -.12, .065, .014, 'steel', 'Y', 16, 5)
            for x in (-.24, .24): K.tube([(x, -.18, 0), (x, -.25, .02), (x + .09, -.27, .06)], .01, 'copper', 6, smooth=3); K.box(x, -.22, 0, .035, .035, .035, 'brass', bevel=.006)
            for q in (-1, 1): K.box(-.61, q * .095, .025, .62, .026, .06, 'steel', bevel=.005)           # paralelas de la cruceta
            K.box(-.93, .3, .02, .035, .36, .1, 'black', bevel=.006)
            K.box(-.93, -.13, .025, .035, .05, .1, 'black', bevel=.006); K.box(-.93, 0, .08, .035, .3, .016, 'black', bevel=.003)
    # ── cabina
    CX0, CX1, CW, CE = -2.62, -1.3, .98, 2.62           # trasera, frontal, semiancho, alero
    roofy = lambda z: CE + .62 * math.sqrt(max(0, 1 - (z / 1.09) ** 2)) * .62 + .17
    for s in (-1, 1):
        with K.at(0, 0, 0, **SIDE(s)):
            f = (lambda x: x) if s > 0 else (lambda x: -x)
            out = [(f(x), y) for x, y in ((CX1, FP - .16), (CX1, CE + .2), (-2.55, CE + .2), (-2.55, 2.42), (-2.42, 2.3), (-2.16, 2.2), (-2.08, 2.05), (-2.08, FP - .16))]
            a, b = sorted((f(-1.98), f(-1.42))); win = rrect(a, 1.98, b, 2.52, .1, 5)
            K.prism(out, .022, 'green', holes=[win], z0=CW - .022, bevel=.004)
            K.prism(rrect(a - .03, 1.95, b + .03, 2.55, .12, 5), .014, 'brass', holes=[rrect(a + .004, 1.984, b - .004, 2.516, .097, 5)], z0=CW, bevel=.004, back=False)
            K.box((a + b) / 2, 1.955, CW + .02, .62, .035, .09, 'varnish', bevel=.01)             # apoyabrazos
            pa, pb = sorted((f(-2.02), f(-1.36))); lining(rrect(pa, FP - .1, pb, 1.88, .05, 3), .012, CW + .0015)
            with K.at((pa + pb) / 2, 1.5, CW): 
                K.lathe([(.17, 0), (.17, .012), (.155, .018), (.145, .012), (0, .012)], 'brass', 28, 'Z'); K.lathe([(.145, .0125), (0, .0125)], 'red', 28, 'Z')
                with K.at(0, 0, .013): K.text(NUMBER, .24, .009, 'brass', res=3)
            rivets((f(CX1 - .03), FP - .1, CW), (f(CX1 - .03), 2.7, CW), 18, .009, 'green', 'z'); rivets((f(-2.05), FP - .1, CW), (f(-2.05), 2.0, CW), 11, .009, 'green', 'z')
            K.tube([(f(-2.57), FP, CW - .02), (f(-2.57), CE + .25, CW - .02)], .018, 'brass', 8); K.tube([(f(-2.13), 1.3, CW + .02), (f(-2.13), 2.05, CW + .02)], .015, 'brass', 8)
            K.box(f(-2.6), FP + .22, .72, .03, .46, .5, 'green', bevel=.006)                             # antepecho trasero
        steps(-2.33, s * .93, (.42, .72), 1.08, .36, s)
    with K.at(CX1, 0, 0, ry=pi / 2):          # frontal con ventanas redondas acristaladas
        top = [(z, roofy(z)) for z in (CW * (1 - i / 9) for i in range(19))]
        hole = [(.555 * math.cos(t), BY + .06 + .555 * math.sin(t)) for t in (pi * i / 14 for i in range(15))]
        out = [(-CW, FP - .02), (-.555, FP - .02)] + hole[::-1] + [(.555, FP - .02), (CW, FP - .02)] + top[:-1] + [(-CW, roofy(CW))]
        eyes = [disc(.13, 20, q * .76, 2.42) for q in (-1, 1)]
        K.prism(out, .022, 'green', holes=eyes, z0=-.0, bevel=.003, smooth=30)
        for q in (-1, 1): K.prism(disc(.155, 20, q * .76, 2.42), .014, 'brass', holes=[disc(.128, 20, q * .76, 2.42)], z0=.022, bevel=.004); glass(disc(.133, 20, q * .76, 2.42), .006)
    # techo curvo de chapa con nervios, canalón, respiradero
    zs = [1.1 - 2.2 * i / 20 for i in range(21)]; rf = lambda z: roofy(z) if abs(z) < 1.09 else CE + .155
    prof = [(z, rf(z) + .03) for z in zs] + [(z, rf(z)) for z in reversed(zs)]
    with K.at(CX0 - .16, 0, 0, ry=pi / 2): K.prism(prof, CX1 - CX0 + .3, 'black', smooth=30)
    for x in (CX0 - .14, CX0 + .33, CX0 + .8, CX1 + .12): K.tube([(x, rf(z) + .034, z) for z in zs], .011, 'black', 5)
    for x in (CX0 + .1, CX0 + .57, CX0 + 1.04): [K.rivet(x, rf(z) + .03, z, .01, 'black', 'y', 5) for z in zs[2:-2:2]]
    for z in (-.86 + i * .172 for i in range(11)): K.box((CX0 + CX1) / 2, rf(z) - .02, z, CX1 - CX0, .014, .15, 'varnish', bevel=0, rot=(-math.atan((rf(z + .02) - rf(z - .02)) / .04), 0, 0))
    K.box(-1.95, rf(0) + .06, 0, .42, .07, .5, 'black', bevel=.012); K.box(-1.95, rf(0) + .105, 0, .5, .02, .58, 'black', bevel=.006)
    # interior: suelo de tablas, frente de la caldera, mandos
    for i in range(10): K.box(-1.97, FP + .02, -.88 + i * .195, 1.3, .035, .185, 'dark', bevel=.005)
    K.box(-2.0, FP - .03, 0, 1.4, .05, 1.9, 'black', bevel=.005)
    with K.at(-1.3, 0, 0, ry=-pi / 2):         # cara hacia la cabina (-X); x local = +Z
        K.prism([(x * .985, y) for x, y in fb], .1, 'black', z0=0, bevel=.02, smooth=40); z0 = .1
        for i in range(17): t = pi * i / 16; K.rivet(.5 * math.cos(t), BY + .06 + .5 * math.sin(t), z0, .012, 'steel', 'z', 5)
        # puerta del hogar entreabierta con el fuego vivo
        K.prism(rrect(-.2, 1.24, .2, 1.52, .06, 4), .03, 'black', holes=[rrect(-.15, 1.28, .15, 1.48, .05, 4)], z0=z0, bevel=.006); glass(rrect(-.155, 1.275, .155, 1.485, .05, 4), z0 + .004)
        K.box(.27, 1.38, z0 + .06, .17, .22, .02, 'black', bevel=.006, rot=(0, -.5, 0)); K.box(-.27, 1.38, z0 + .06, .17, .22, .02, 'black', bevel=.006, rot=(0, .5, 0)); K.box(0, 1.23, z0 + .06, .5, .02, .12, 'steel', bevel=.005)
        # manómetros
        for x, y, r in ((0, 2.32, .085), (-.2, 2.27, .06), (.2, 2.27, .06)):
            K.lathe([(r, z0), (r * 1.05, z0 + .03), (r * 1.05, z0 + .045), (r * .9, z0 + .05), (r * .88, z0 + .042)], 'brass', 20, 'Z', (x, y, 0)); K.lathe([(r * .9, z0 + .042), (0, z0 + .042)], 'white', 20, 'Z', (x, y, 0))
            for i in range(9): a = -2.2 + 4.4 * i / 8; K.box(x + r * .72 * math.sin(a), y + r * .72 * math.cos(a), z0 + .043, .004, r * .2, .002, 'black', rot=(0, 0, -a), bevel=0)
            K.box(x + r * .22, y + r * .2, z0 + .046, .005, r * .75, .002, 'red', rot=(0, 0, -.8), bevel=0); K.tube([(x, y - r, z0 + .02), (x * .9, y - r - .08, z0 + .03), (x * .5, y - r - .14, z0)], .007, 'copper', 6, smooth=3)
        # regulador, niveles de agua, volantes, tubos
        K.lathe([(.05, z0), (.05, z0 + .04), (.03, z0 + .05), (.03, z0 + .09), (0, z0 + .09)], 'brass', 16, 'Z', (0, 1.98, 0)); K.tube([(-.04, 1.94, z0 + .08), (.14, 2.06, z0 + .1), (.34, 2.14, z0 + .12)], [.016, .013, .013], 'steel', 8, smooth=3); K.ball(.36, 2.15, z0 + .12, .025, 'red', 10, 6)
        for q in (-1, 1):
            K.cyl(q * .33, 1.86, z0 + .05, .014, .24, 'white', segs=8)
            for y in (1.73, 1.99): K.cyl(q * .33, y, z0 + .03, .022, .08, 'brass', 'Z', 8); K.ball(q * .33, y, z0 + .05, .024, 'brass', 8, 5); K.tube([(q * .33, y, z0 + .05), (q * .4, y - .02, z0 + .07)], .007, 'brass', 5)
            K.handwheel(q * .14, 1.74, z0 + .09, .05, 'red', 'Z', 4); K.cyl(q * .14, 1.74, z0 + .04, .014, .1, 'brass', 'Z', 8); K.handwheel(q * .42, 2.16, z0 + .08, .04, 'brass', 'Z', 4); K.cyl(q * .42, 2.16, z0 + .03, .012, .08, 'brass', 'Z', 8)
            K.tube([(q * .14, 1.74, z0 + .03), (q * .18, 1.62, z0 + .04), (q * .4, 1.58, z0 + .04), (q * .5, 1.4, z0 + .03), (q * .5, 1.14, z0 + .03)], .013, 'copper', 7, smooth=4)
    K.box(-1.62, 1.42, .78, .1, .5, .05, 'black', bevel=.008); K.tube([(-1.62, 1.2, .72), (-1.72, 1.85, .72)], .016, 'steel', 7); K.tube([(-1.69, 1.7, .74), (-1.75, 1.88, .74)], .008, 'steel', 5); K.ball(-1.72, 1.87, .72, .022, 'steel', 8, 5)       # palanca de marcha
    K.tube([(-1.55, FP + .03, -.72), (-1.55, 1.95, -.72)], .02, 'black', 8); K.tube([(-1.55, 1.95, -.72), (-1.55, 1.98, -.56)], .014, 'steel', 7); K.tube([(-1.55, 1.98, -.56), (-1.55, 2.08, -.56)], .016, 'varnish', 7)                             # freno de mano
    for s in (-1, 1):                                                                                                      # asientos
        K.box(-1.82, 1.62, s * .8, .36, .05, .3, 'leather', bevel=.02); K.box(-1.82, 1.36, s * .84, .3, .48, .2, 'varnish', bevel=.01)
    K.tube([(-2.3, 1.2, -.3), (-2.42, 1.85, -.42)], .014, 'wood', 7); K.box(-2.26, 1.18, -.27, .03, .22, .18, 'steel', bevel=.008, rot=(0, .3, -.3))                                                    # pala
    K.lathe([(0, 0), (.06, 0), (.06, .1), (.02, .16), (.012, .2), (0, .2)], 'copper', 12, at=(-1.42, 1.16, .62)); K.tube([(-1.38, 1.24, .62), (-1.28, 1.36, .6)], .006, 'copper', 5)                                                    # aceitera
    # ── faro
    [K.tube([(2.1, BY + SB - .03, q * .1), (2.16, BY + SB + .1, q * .09)], .014, 'black', 6) for q in (-1, 1)]
    K.box(2.16, BY + SB + .1, 0, .28, .025, .26, 'black', bevel=.006); lamp(2.17, BY + SB + .29, 0, 1.0, 1)
    for q in (-1, 1): lamp(2.62, 1.24, q * .74, .55, 1)
    parts.insert(0, ('locomotive', body, (0, 0, 0))); return parts

# ───────────── TÉNDER ─────────────
TR, TY, TX = .33, .53, (1.15, 0, -1.15)
def tender():
    global K, G
    G = Kit('windowGlass', {'glow': glow_material()}); w = wheelset('wheel_1', TR, 9); body = K = new('tender')
    parts = [('tender', body, (0, 0, 0))] + [(f'wheel_{i + 1}', w, (x, TY, 0)) for i, x in enumerate(TX)]
    HX, HW, F0, T = 1.95, .97, 1.02, 1.92
    for s in (-1, 1):       # bastidor exterior con cajas de grasa y ballestas
        d = 'z' if s > 0 else '-z'
        fr = [(-2.0, .74)] + [p for x in reversed(TX) for p in ((x - .38, .62), (x - .2, .44), (x + .2, .44), (x + .38, .62))] + [(2.0, .74), (2.0, 1.0), (-2.0, 1.0)]
        K.prism(fr, .03, 'black', holes=[rrect(x + .57 - .13, .7, x + .57 + .13, .88, .05, 3) for x in TX[1:]], z0=s * .76 - .015, bevel=.004)
        for x in TX: axlebox(x, TY, s * .8, s); spring(x, .82, s * .83, .62, 5)
        rivets((-1.94, .965, s * .776), (1.94, .965, s * .776), 28, .011, 'black', d)
        K.tube([(-1.5, .42, s * .5), (1.5, .42, s * .5)], .012, 'steel', 6)
        for x in TX: K.box(x + .39, TY, s * GZ, .05, .2, .07, 'black', bevel=.01); K.tube([(x + .39, .98, s * GZ), (x + .39, TY, s * GZ)], .014, 'black', 6)
    for x in (-1.8, -.6, .6, 1.8): K.box(x, .84, 0, .05, .26, 1.5, 'black', bevel=0)
    K.box(0, F0 - .01, 0, 4.0, .05, 2.02, 'black', bevel=.006)
    for s in (-1, 1): K.box(0, F0 - .05, s * 1.0, 4.0, .08, .02, 'red', bevel=.004)
    for x, d in ((2.0, 1), (-2.0, -1)):
        K.box(x, .9, 0, .05, .3, 2.0, 'red', bevel=.008); [rivets((x + d * .026, y, -.95), (x + d * .026, y, .95), 16, .011, 'red', 'x' if d > 0 else '-x') for y in (.78, 1.02)]
    with K.at(-2.027, .9, 0, ry=-pi / 2): lining(rrect(-.96, -.11, .96, .11, .02, 2), .01, 0)
    buffers(-2.02, -1, .93, .38); coupling(-2.02, -1); buffers(2.02, 1, .93, .24); K.box(2.12, .84, 0, .26, .05, .12, 'steel', bevel=.008); K.cyl(2.2, .84, 0, .035, .14, 'steel', segs=10)
    # tanque en U: costados con filetes, remaches y borde vuelto
    cs = [(-HW, F0 + .015), (HW, F0 + .015), (HW, T - .02), (HW + .06, T + .07), (HW + .06, T + .1), (HW + .035, T + .1), (HW - .03, T), (HW - .03, T - .06), (-HW + .03, T - .06), (-HW + .03, T), (-HW - .035, T + .1), (-HW - .06, T + .1), (-HW - .06, T + .07), (-HW, T - .02)]
    with K.at(-HX, 0, 0, ry=pi / 2): K.prism(cs, 3.2, 'green', bevel=.004, smooth=20)
    for s in (-1, 1):
        with K.at(0, 0, 0, **SIDE(s)):
            f = 1 if s > 0 else -1
            a, b = sorted((f * 1.25, f * 1.95)); K.prism([(f * x, y) for x, y in ((1.25, F0 + .015), (1.95, F0 + .015), (1.95, 1.4), (1.85, 1.55), (1.6, 1.68), (1.45, 1.85), (1.25, T))], .025, 'green', z0=HW - .025, bevel=.004)
            a, b = sorted((f * -1.86, f * 1.16)); lining(rrect(a, F0 + .1, b, T - .1, .06, 3), .014, HW + .0015); lining(rrect(a + .035, F0 + .135, b - .035, T - .135, .05, 3), .005, HW + .0015)
            for y in (F0 + .05, T - .05): rivets((-1.9 * f, y, HW), (1.2 * f, y, HW), 36, .009, 'green', 'z')
            for x in (-1.91, 1.21): rivets((f * x, F0 + .1, HW), (f * x, T - .1, HW), 11, .009, 'green', 'z')
            with K.at(f * -.35, 1.5, HW): K.text(COMPANY, .19, .006, 'line', res=2, width=2.2)
            K.tube([(f * 1.92, 1.05, HW + .03), (f * 1.92, 1.95, HW + .03)], .015, 'brass', 8); K.ball(f * 1.92, 1.97, HW + .03, .022, 'brass', 8, 5); K.tube([(f * 1.3, 1.25, HW + .03), (f * 1.3, 1.8, HW + .03)], .014, 'brass', 8)
            for y in (1.25, 1.8): K.tube([(f * 1.3, y, HW), (f * 1.3, y, HW + .03)], .01, 'brass', 5)
        steps(1.68, s * .93, (.4, .7), 1.0, .36, s)
    # trasera: filete, escalerilla, caja de herramientas y faroles
    with K.at(-HX, 0, 0, ry=-pi / 2):
        lining(rrect(-.88, F0 + .1, .88, T - .1, .06, 3), .012, .0015); [rivets((-.92, y, 0), (.92, y, 0), 18, .009, 'green', 'z') for y in (F0 + .05, T - .05)]
        for q in (-1, 1): K.tube([(.55 + q * .15, F0 + .05, .05), (.55 + q * .15, T + .1, .05), (.55 + q * .15, T + .18, 0), (.55 + q * .15, T + .12, -.1)], .013, 'black', 7, smooth=3)
        for i in range(4): K.tube([(.4, F0 + .16 + i * .22, .05), (.7, F0 + .16 + i * .22, .05)], .012, 'black', 6)
        with K.at(-.2, 1.5, .003): K.text(NUMBER, .34, .007, 'line', res=3)
    for q in (-1, 1): lamp(-1.99, F0 + .13, q * .8, .55, -1)
    # techo del tanque, boca de agua, mamparo y carbón
    K.box(-1.5, T - .05, 0, .9, .03, 1.88, 'black', bevel=0); K.lathe([(.2, 0), (.2, .12), (.215, .13), (.215, .16), (.16, .19), (0, .2)], 'black', 24, at=(-1.52, T - .04, 0), crease=35); K.box(-1.52, T + .165, 0, .46, .02, .05, 'steel', bevel=.004); K.cyl(-1.75, T + .12, 0, .015, .08, 'steel', 'Z', 8); K.handwheel(-1.3, T + .2, 0, .05, 'brass', 'Y', 4)
    rivets((-1.9, T - .03, -.85), (-1.9, T - .03, .85), 14, .01, 'black', 'y')
    K.box(-1.07, T + .06, 0, .03, .28, 1.9, 'green', bevel=.006); K.box(-1.07, T + .205, 0, .05, .02, 1.92, 'steel', bevel=.004)
    K.box(1.24, 1.4, 0, .03, .8, 1.9, 'green', bevel=.004); K.box(1.262, 1.22, 0, .02, .36, .5, 'black', bevel=.004)
    for q in (-.62, .62): K.box(1.275, 1.42, q, .05, .5, .44, 'green', bevel=.01); K.box(1.305, 1.42, q, .012, .06, .03, 'brass', bevel=.003); [K.box(1.302, 1.42 + e, q * 1.0 - .17, .012, .05, .06, 'black', bevel=.002) for e in (-.17, .17)]
    for i in range(9): K.box(1.6, F0 + .03, -.87 + i * .2175, .68, .03, .205, 'dark', bevel=.005)
    K.tube([(1.55, F0, -.72), (1.55, 1.72, -.72)], .018, 'black', 8); K.tube([(1.55, 1.72, -.72), (1.55, 1.74, -.55)], .013, 'steel', 7); K.tube([(1.55, 1.74, -.55), (1.55, 1.84, -.55)], .016, 'varnish', 7)
    # carbón: trozos facetados sobre un montón con forma
    hgt = lambda x, z: T + .02 + .3 * max(0, 1 - ((x - .0) / 1.25) ** 2) * max(0, 1 - (z / 1.05) ** 2)
    nx, nz = 14, 11; P = [[(-1.05 + 2.27 * i / nx, hgt(-1.05 + 2.27 * i / nx, -.94 + 1.88 * j / nz) - .06, -.94 + 1.88 * j / nz) for j in range(nz + 1)] for i in range(nx + 1)]
    for i in range(nx):
        for j in range(nz): K.emit([P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]], [[0, 1, 2, 3]], [[(0, 0)] * 4], [[(0, 1, 0)] * 4], 'coal')
    def lump(x, y, z, r):
        e = Euler((R(0, 6), R(0, 6), R(0, 6))).to_matrix(); c = V((x, y, z)); q = [V((a, b, d)) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]
        p = [c + e @ V((k.x * R(.55, 1), k.y * R(.45, .85), k.z * R(.4, .8))) * r * .72 for k in q]; fs, ns = [], []
        for a, b, d, g in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            for f in ([a, b, d], [a, d, g]):
                n = (p[f[1]] - p[f[0]]).cross(p[f[2]] - p[f[0]]).normalized()
                if n.dot(sum((p[i] for i in f), V((0, 0, 0))) / 3 - c) < 0: f = f[::-1]; n = -n
                fs.append(f); ns.append([n] * 3)
        K.emit(p, fs, [[(0, 0)] * 3] * 12, ns, 'coal')
    for i in range(440): x, z = R(-1.0, 1.17), R(-.9, .9); lump(x, hgt(x, z) - .02 + R(0, .03), z, R(.055, .105))
    K.tube([(.2, hgt(.2, .3) + .12, .3), (1.05, hgt(1.0, .5) + .12, .52)], .014, 'wood', 7); K.box(.1, hgt(.1, .28) + .08, .27, .26, .025, .2, 'steel', bevel=.008, rot=(0, -.25, -.2))
    for q in (-1, 1): K.tube([(-1.0, T + .17, q * .93), (1.15, T + .17, q * .93)], .012, 'black', 6); [K.tube([(x, T + .0, q * .95), (x, T + .17, q * .93)], .01, 'black', 5) for x in (-1.0, -.28, .44, 1.15)]
    return parts

# ───────────── COCHE DE VIAJEROS ─────────────
WR, WY, WX = .30, .50, (2.42, 1.38, -1.38, -2.42)
def wagon():
    global K, G
    G = Kit('windowGlass', {'glow': glow_material('window_glow', .34)}); w = wheelset('wheel_1', WR, 8, color='black', inner=.04); body = K = new('wagon')
    parts = [('wagon', body, (0, 0, 0))] + [(f'wheel_{i + 1}', w, (x, WY, 0)) for i, x in enumerate(WX)]
    F0, HX, HW, W0, W1, CE = 1.04, 2.36, 1.0, 1.86, 2.62, 2.86
    # bogies
    for c in (1.9, -1.9):
        for s in (-1, 1):
            d = 'z' if s > 0 else '-z'
            K.prism([(c - .78, .6), (c - .7, .44), (c - .36, .44), (c - .24, .56), (c + .24, .56), (c + .36, .44), (c + .7, .44), (c + .78, .6), (c + .78, .68), (c + .3, .76), (c - .3, .76), (c - .78, .68)], .03, 'black', holes=[rrect(c - .16, .61, c + .16, .71, .03, 2)], z0=s * .74 - .015, bevel=.004)
            for x in (c - .52, c + .52): axlebox(x, WY, s * .79, s)
            for q in (-.07, .07): K.tube([(c + q + .035 * math.cos(t), .57 + .012 * t * .8, s * .79 + .035 * math.sin(t)) for t in (i * .9 for i in range(17))], .008, 'steel', 5)
            K.box(c, .775, s * .77, .4, .03, .16, 'black', bevel=.006); rivets((c - .68, .64, s * .756), (c + .68, .64, s * .756), 9, .011, 'black', d)
        K.box(c, .7, 0, .3, .12, 1.5, 'black', bevel=.012); K.cyl(c, .84, 0, .16, .2, 'black', segs=16)
        for x in (c - .8, c + .8): K.box(x, .62, 0, .05, .07, 1.5, 'black', bevel=.006)
    # bastidor, tirantes y equipo bajo el piso
    for s in (-1, 1):
        K.box(0, .95, s * .86, 6.0, .16, .05, 'black', bevel=.008); K.tube([(-1.5, .9, s * .7), (-.55, .55, s * .7), (.55, .55, s * .7), (1.5, .9, s * .7)], .016, 'steel', 7); [K.cyl(x, .72, s * .7, .025, .34, 'black', segs=8) for x in (-.55, .55)]; rivets((-2.9, .95, s * .886), (2.9, .95, s * .886), 36, .01, 'black', 'z' if s > 0 else '-z')
    K.cyl(.1, .72, .25, .15, .7, 'black', 'X', 16, bevel=.02); K.box(-.1, .72, -.4, .6, .28, .36, 'black', bevel=.012); K.lathe([(.12, 0), (.14, .03), (.14, .25), (.1, .3), (0, .31)], 'black', 14, at=(-.75, .6, .25))
    K.box(0, F0 - .02, 0, 6.0, .06, 2.0, 'dark', bevel=.006)
    for x, d in ((3.0, 1), (-3.0, -1)):
        K.box(x, .93, 0, .05, .26, 2.0, 'red', bevel=.008); rivets((x + d * .026, .85, -.95), (x + d * .026, .85, .95), 14, .011, 'red', 'x' if d > 0 else '-x'); buffers(x + d * .02, d, .93, .22)
        with K.at(x + d * .02, .93, 0, ry=0 if d > 0 else pi): K.tube([(0, 0, 0), (.1, 0, 0), (.16, .02, 0), (.185, .06, 0), (.15, .095, 0)], [.028, .028, .026, .02, .012], 'steel', 8, smooth=4); K.box(.012, 0, 0, .024, .18, .15, 'black', bevel=.006); K.tube([(0, -.06, .27), (.06, -.06, .27), (.09, -.2, .26), (.08, -.3, .2), (.02, -.27, .14)], .018, 'leather', 8, smooth=4)
    # costados: contorno con seis ventanas reales
    P, WW = .755, .56; wins = [(i - 2.5) * P for i in range(6)]
    for s in (-1, 1):
        with K.at(0, 0, 0, **SIDE(s)):
            K.prism([(-HX, W0 - .06), (HX, W0 - .06), (HX, 3.09), (-HX, 3.09)], .04, 'cream', holes=[rrect(x - WW / 2, W0, x + WW / 2, W1, .07, 4, bot=False) for x in wins], z0=HW - .04, back=False)
            n = 42
            for i in range(n): K.box(-HX + (i + .5) * 2 * HX / n, (F0 + W0 - .05) / 2, HW - .015, 2 * HX / n - .004, W0 - .05 - F0, .03, 'maroon', bevel=.006, hide=(2, -1))      # tablillas machihembradas
            K.box(0, W0 - .035, HW + .012, 2 * HX + .03, .045, .035, 'maroon', bevel=.008); K.box(0, F0 + .03, HW + .004, 2 * HX + .02, .06, .02, 'maroon', bevel=.006); K.box(0, W1 + .07, HW + .008, 2 * HX + .02, .025, .025, 'maroon', bevel=.006)
            lining([(-HX + .05, F0 + .085), (HX - .05, F0 + .085), (HX - .05, W0 - .085), (-HX + .05, W0 - .085)], .009, HW + .0025)
            for x in wins:
                fr = rrect(x - WW / 2, W0, x + WW / 2, W1, .07, 4, bot=False); inn = rrect(x - WW / 2 + .035, W0 + .035, x + WW / 2 - .035, W1 - .035, .05, 4, bot=False)
                K.prism(fr, .03, 'varnish', holes=[inn], z0=HW - .035, bevel=.006); K.box(x, W0 + .46, HW - .02, WW - .06, .028, .025, 'varnish', bevel=.005); glass(rrect(x - WW / 2 + .03, W0 + .03, x + WW / 2 - .03, W1 - .03, .05, 4, bot=False), HW - .028, .004)
                K.box(x, W0 + .012, HW + .02, WW + .03, .022, .04, 'brass', bevel=.004)
            for i in range(7): K.box((i - 3) * P, (W0 + W1 + .06) / 2, HW + .006, .05, W1 + .06 - W0, .014, 'cream', bevel=.004) if 0 < i < 6 else None
            with K.at(0, W1 + .24, HW + .001): K.text(COMPANY, .19, .007, 'maroon', res=1, width=3.2)
            for q in (-1, 1):
                with K.at(q * 1.885, 1.44, HW + .001): K.text('2.ª', .2, .006, 'line', res=2)
            K.box(0, (F0 + W0) / 2, HW - .055, 2 * HX - .1, W0 - F0, .02, 'varnish', bevel=0)
    # testeros con puerta y ventanillas; plataformas abiertas
    rfy = lambda z: CE + .02 + .52 * math.sqrt(max(0, 1 - (z / 1.12) ** 2)); zs = [1.08 - 2.16 * i / 22 for i in range(23)]
    for d in (1, -1):
        with K.at(d * HX, 0, 0, ry=d * pi / 2):
            top = [(z, rfy(z) - .02) for z in (HW * (1 - i / 8) for i in range(17))]
            K.prism([(-HW, F0), (HW, F0)] + top, .04, 'cream', holes=[[(-.33, F0 + .01), (.33, F0 + .01), (.33, 2.76), (-.33, 2.76)]] + [rrect(q * .67 - .17, 1.9, q * .67 + .17, 2.6, .06, 4) for q in (-1, 1)], z0=-.02, bevel=.004)
            for q in (-1, 1):
                for i in range(6): K.box(q * (.33 + .1117 * (i + .5)), (F0 + 1.8) / 2, .03, .107, 1.8 - F0, .025, 'maroon', bevel=.006, hide=(2, -1))
                K.box(q * .665, 1.81, .036, .67, .04, .04, 'maroon', bevel=.008)
                K.prism(rrect(q * .67 - .19, 1.88, q * .67 + .19, 2.62, .07, 4), .02, 'varnish', holes=[rrect(q * .67 - .15, 1.92, q * .67 + .15, 2.58, .05, 4)], z0=.012, bevel=.005); glass(rrect(q * .67 - .16, 1.91, q * .67 + .16, 2.59, .05, 4), .0, .004)
                K.box(q * .35, (F0 + 2.76) / 2, .03, .05, 2.76 - F0, .05, 'varnish', bevel=.008)
                K.tube([(q * .42, 1.45, .09), (q * .42, 2.1, .09)], .014, 'brass', 8); [K.tube([(q * .42, y, .02), (q * .42, y, .09)], .01, 'brass', 5) for y in (1.5, 2.05)]
            K.box(0, 2.79, .03, .76, .07, .06, 'varnish', bevel=.01)
            K.prism([(-.32, F0 + .01), (.32, F0 + .01), (.32, 2.75), (-.32, 2.75)], .035, 'varnish', holes=[rrect(-.21, 1.9, .21, 2.62, .06, 4)], z0=-.02, bevel=.005); glass(rrect(-.215, 1.895, .215, 2.625, .06, 4), -.005, .004)
            K.box(0, 1.44, .018, .42, .6, .02, 'varnish', bevel=.012); K.box(.26, 1.8, .025, .04, .16, .012, 'brass', bevel=.004); K.tube([(.26, 1.8, .03), (.26, 1.8, .07), (.17, 1.8, .075)], .01, 'brass', 7, smooth=3)
            # barandilla de forja, portezuela, montantes, volante de freno
            D = 3.0 - HX - .05
            for i in range(9): K.box(-.89 + i * .2225, F0 + .02, D / 2 + .0, .21, .03, D + .06, 'dark', bevel=.005, grain=2)
            for q in (-1, 1):
                K.tube([(q * .94, F0, D), (q * .94, rfy(.94) + .01, D)], .022, 'black', 8); K.tube([(q * .94, F0 + .85, D), (q * .36, F0 + .85, D)], .018, 'brass', 8); K.tube([(q * .36, F0, D), (q * .36, F0 + .87, D)], .018, 'black', 8); K.tube([(q * .94, F0 + .1, D), (q * .36, F0 + .1, D)], .012, 'black', 6)
                for i in range(1, 5): x = q * (.36 + .116 * i); K.tube([(x, F0 + .1, D), (x, F0 + .85, D)], .008, 'black', 5); K.ring(x, F0 + .5, D, .03, .006, 'black', 'Z', 10, 4)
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
    for i in range(9): x = -3.02 + i * .755; K.tube([(x, rfy(z) + .033, z) for z in zs], .009, 'roof', 5)
    for s in (-1, 1): K.box(0, CE + .13, s * 1.075, 6.1, .05, .035, 'cream', bevel=.01); K.box(0, 3.06, s * 1.015, 2 * HX + .04, .07, .05, 'cream', bevel=.014); [K.box(-HX + .06 + i * (2 * HX - .12) / 30, 3.0, s * 1.012, .05, .05, .03, 'cream', bevel=.006) for i in range(31)]
    for x in (-1.7, -.57, .57, 1.7): K.lathe([(.05, 0), (.05, .06), (.09, .07), (.1, .1), (.06, .125), (0, .13)], 'roof', 14, at=(x, rfy(0) + .025, 0)) 
    K.lathe([(.06, 0), (.06, .02), (.04, .03), (.04, .12), (.075, .125), (.05, .15), (0, .155)], 'black', 14, at=(1.13, rfy(.5) + .02, .5))
    # interior: suelo, asientos de listones, rejillas, lámparas y techo de tablilla
    for i in range(12): K.box(0, F0 + .015, -.9 + i * .1636, 2 * HX - .08, .02, .155, 'wood', bevel=0)
    for i in range(12): z = -.93 + i * .169; K.box(0, rfy(z) - .015, z, 2 * HX - .06, .014, .16, 'cream', bevel=0, rot=(-math.atan((rfy(z + .02) - rfy(z - .02)) / .04), 0, 0))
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
    return parts

# ───────────── Montaje, AO y exportación ─────────────
BUILD = {'locomotive': locomotive, 'tender': tender, 'wagon': wagon}
def objects(parts):
    """Un objeto por pieza; los ejes iguales comparten malla."""
    cache, obs = {}, []
    for name, kit, o in parts:
        if id(kit) in cache: ob = bpy.data.objects.new(name, cache[id(kit)].data); ob.location = C3 @ V(o); bpy.context.scene.collection.objects.link(ob)
        else:
            kit.name = name; wheel = name.startswith('wheel'); ob = kit.to_object((0, 0, 0) if wheel else o); cache[id(kit)] = ob
            if wheel: ob.location = C3 @ V(o)
        obs.append(ob)
    gl = G.to_object(); return obs, gl
def make(name, seed):
    global MAT
    random.seed(seed); MAT = materials(); parts = BUILD[name](); t = sum(k.tris() for _, k, _ in parts) + G.tris()
    pts = [p + (V(o) if n.startswith('wheel') else V((0, 0, 0))) for n, k, o in parts for p in k.v] + G.v
    print(name, 'tris', t, 'min', [round(min(p[i] for p in pts), 3) for i in range(3)], 'max', [round(max(p[i] for p in pts), 3) for i in range(3)], flush=True); return objects(parts)

if __name__ == '__main__':
    which = [n for n in BUILD if n in sys.argv] or list(BUILD)
    if not DRAFT:
        for i, n in enumerate(which):
            reset(); obs, gl = make(n, 20 + i)
            bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -.002)); ground = bpy.context.object
            uniq = list({o.data.name: o for o in reversed(obs)}.values())[::-1]      # los ejes comparten malla: se hornea uno
            moving = [o for o in uniq if o.name.startswith(('wheel', 'rod'))]
            ao = bake_atlas([(moving, [obs[0], gl]), ([obs[0]], [gl])], n, 2048, 48); print('ao listo', flush=True)
            bpy.data.objects.remove(ground); export_with_ao(os.path.join(HERE, 'out', f'{n}.glb'), obs + [gl], ao)
    if '--preview' in sys.argv:
        reset(); off = {'locomotive': 5.6, 'tender': 0.28, 'wagon': -5.35}; o = os.path.join(HERE, 'out')
        for i, n in enumerate(which):
            obs, gl = make(n, 20 + i)
            for b in obs + [gl]: b.location.x += off[n]
        g = Kit('via', {'r': pbr_material('r', color=hexc('#6b6460'), rough=.5, metal=.6), 't': pbr_material('t', color=hexc('#4b3a2c'), rough=.9), 'g': pbr_material('g', color=hexc('#8b857a'), rough=1)})
        for s in (-1, 1): g.box(0, .16, s * GZ, 24, .08, .07, 'r', bevel=.01)
        for i in range(40): g.box(-11.7 + i * .6, .08, 0, .22, .1, 1.9, 't')
        g.box(0, -.02, 0, 60, .06, 60, 'g', bevel=0); g.to_object()
        shots = {'locomotive': [((11.5, 2.6, 5.2), (5.6, 1.5, 0), 38), ((.9, 3.1, 3.6), (4.3, 1.75, 0), 34), ((5.5, 1.2, 4.6), (5.6, .95, 0), 34)], 'tender': [((-3.4, 3.6, 4.6), (.3, 1.3, 0), 36)], 'wagon': [((-10.8, 2.7, 5.6), (-5.5, 1.75, 0), 34), ((-6.6, 2.35, 3.4), (-5.2, 2.0, 0), 34)]}
        for n in which:
            for i, (c, t, l) in enumerate(shots[n]): shot(f'{o}/{n}_{i + 1}.png', c, t, l, samples=24)
