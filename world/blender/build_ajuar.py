"""Ajuar de las casas: cocinas de hierro, camas vestidas, alacenas, lavabos, pianos, cortinas, estantes llenos, útiles de cada oficio…
Las texturas son las de public/tex/m (el nombre del material es el de la textura; tras «#» va el tinte, que viaja en el color de los vértices).
python3 build_ajuar.py <salida.glb> [hoja.jpg]   · ejes del juego: x derecha, y arriba, z hacia el frente; cada pieza apoya en y = 0 y su espalda mira a −z"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *
from mathutils.bvhtree import BVHTree
OUTF = sys.argv[1]; random.seed(1899); reset(); PI = math.pi; sin, cos = math.sin, math.cos
WOOD = {'madera', 'planks', 'planks_dark', 'barnwood', 'beam', 'door'}
UVM = dict(madera=1.1, tela=2.2, terciopelo=2, cuero=2.5, colcha=.62, mantel=1.6, iron=1.4, st_brass=1.5, stone=.9, planks=.8, planks_dark=.8, barnwood=.8, canvas=1.3, hidraulico=1, log_side=1.2, log_end=3, rug=.8, liso=1, loza=1, vidrio=1, farm=1, oxido=1.2, azulejo=1.4)
base_ = lambda m: m.split('#')[0]
class Grain:
    def __contains__(s, m): return base_(m) in WOOD
class UVs(dict):
    def get(s, m, d=1.0): return UVM.get(base_(m), 1.0)
MATS = {}
def material(n):
    if n not in MATS:
        g = {'vidrio': dict(rough=.05, color=(.8, .9, .9)), 'loza': dict(rough=.18, color=(.95, .94, .9)), 'llama': dict(color=(1, .7, .3), emissive=(1, .62, .22), emissive_strength=3)}.get(n, dict(rough=.4 if n in ('st_brass', 'iron') else .85, metal=.8 if n == 'st_brass' else 0, color=(.55, .55, .55)))
        m = pbr_material(n, **g); m['lib'] = n; MATS[n] = m
    return MATS[n]
PIECES = []
class P(Kit):
    def __init__(s, name): super().__init__(name, {}); s.uvs = UVs(); s.grain = Grain(); PIECES.append(s)
    def emit(s, v, f, u, n, mat):
        b, _, t = mat.partition('#')
        if b not in s.mats: s.mats[b] = material(b); s.slots.append(b)
        s.tints[mat] = (b, '#' + t if t else None); super().emit(v, f, u, n, mat)
    # superficie de una rejilla P[i][j]
    def sheet(s, G, mat, closed=False, flip=False, uv=None, both=False):
        k = uv or s.uvs.get(mat); m, n = len(G), len(G[0]); G = [[V(q) for q in r] for r in G]; du = [0]; dv = [0]
        for j in range(1, n): du.append(du[-1] + max((r[j] - r[j - 1]).length for r in G))
        for i in range(1, m): dv.append(dv[-1] + max((G[i][j] - G[i - 1][j]).length for j in range(n)))
        N = [[V((0, 0, 0)) for _ in range(n)] for _ in range(m)]
        for i in range(m):
            for j in range(n):
                a = G[i][min(j + 1, n - 1)] - G[i][max(j - 1, 0)]; b = G[min(i + 1, m - 1)][j] - G[max(i - 1, 0)][j]
                if closed and j in (0, n - 1): a = G[i][1] - G[i][n - 2]
                q = a.cross(b); N[i][j] = (q.normalized() if q.length > 1e-9 else V((0, 1, 0))) * (-1 if flip else 1)
        F, U, W = [], [], []; o = random.random()
        for i in range(m - 1):
            for j in range(n - 1):
                q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]; q = q[::-1] if flip else q; F.append([a * n + b for a, b in q]); U.append([(du[b] * k + o, dv[a] * k) for a, b in q]); W.append([N[a][b] for a, b in q])
        vs = [q for r in G for q in r]; s.emit(vs, F, U, W, mat)
        if both: s.emit(vs, [f[::-1] for f in F], [u[::-1] for u in U], [[-w for w in ww][::-1] for ww in W], mat)
    # cojín, colchón, saco: superelipsoide
    def soft(s, x, y, z, sx, sy, sz, mat, e=.35, nu=20, nv=10, wob=.0, uv=None):
        pw = lambda c, p: math.copysign(abs(c) ** p, c); G = []; r0 = random.random() * 9
        for i in range(nv + 1):
            t = -PI / 2 + PI * i / nv; row = []
            for j in range(nu + 1):
                a = 2 * PI * (j % nu) / nu; w = 1 + wob * sin(a * 3 + r0) * cos(t * 2); row.append((x + sx / 2 * pw(cos(t), e) * pw(cos(a), e) * w, y + sy / 2 * pw(sin(t), .8), z - sz / 2 * pw(cos(t), e) * pw(sin(a), e) * w))
            G.append(row)
        s.sheet(G, mat, closed=True, uv=uv)
    def leg(s, x, z, h, r, mat, y=0): p = [(.55, 0), (.7, .03), (.5, .08), (.62, .16), (.95, .34), (.8, .52), (.6, .62), (1, .68), (1, .72), (.62, .75), (1, .8), (1, 1)]; s.lathe([(r * a, h * b) for a, b in p], mat, 10, at=(x, y, z))
    def knob(s, x, y, z, r=.014, mat='st_brass'): s.cyl(x, y, z + r * .7, r * .45, r * 1.4, mat, 'Z', 8); s.ball(x, y, z + r * 1.8, r, mat, 8, 5)
    def panel(s, x, y, z, w, h, mat, inner=None, t=.02, fr=.055, arch=False): # puerta con bastidor y tablero
        for q in (-1, 1): s.box(x + q * (w / 2 - fr / 2), y, z, fr, h, t, mat, bevel=.004); s.box(x, y + q * (h / 2 - fr / 2), z, w - 2 * fr, fr, t, mat, bevel=.004, grain=0)
        s.box(x, y, z - t * .3, w - 2 * fr + .004, h - 2 * fr + .004, t * .5, inner or mat, bevel=0); s.box(x, y, z - t * .02, w - 2 * fr - .05, h - 2 * fr - .05, t * .5, inner or mat, bevel=.008)
    def drawer(s, x, y, z, w, h, mat, n=1): s.box(x, y, z, w, h, .02, mat, bevel=.006, grain=0); [s.knob(x + (q - (n - 1) / 2) * w * .5, y, z + .01) for q in range(n)]
    def cornice(s, x, y, z, w, d, mat, h=.06, o=.04): [s.box(x, y + h * (k + .5) / 3, z + o * (k + 1) / 6, w + o * 2 * (k + 1) / 3, h / 3, d + o * (k + 1) / 3, mat, bevel=.004, grain=0) for k in range(3)]
    def jar(s, x, y, z, r, h, mat, lid='canvas#c9b58b'): s.lathe([(0, 0), (r * .9, 0), (r, h * .08), (r, h * .72), (r * .72, h * .86), (r * .74, h * .94)], mat, 12, at=(x, y, z)); s.lathe([(r * .82, h * .9), (r * .84, h * .97), (0, h * 1.02)], lid, 12, at=(x, y, z))
    def bottle(s, x, y, z, r, h, mat): s.lathe([(0, 0), (r, 0), (r, h * .55), (r * .85, h * .66), (r * .3, h * .76), (r * .3, h * .95), (r * .38, h * .96), (r * .36, h), (0, h)], mat, 10, at=(x, y, z))
    def plate(s, x, y, z, r, mat='loza', up=False): pr = [(0, 0), (r * .55, 0), (r * .7, r * .08), (r, r * .16), (r * .99, r * .2), (r * .68, r * .12), (r * .5, r * .06), (0, r * .05)]; s.lathe(pr, mat, 18, at=(x, y, z), rot=(1.35, 0, 0) if up else (0, 0, 0))
    def cup(s, x, y, z, r=.04, mat='loza'): s.lathe([(0, 0), (r * .5, 0), (r * .55, r * .2), (r * .9, r * .9), (r, r * 1.7), (r * .92, r * 1.7), (r * .8, r * .9), (0, r * .3)], mat, 12, at=(x, y, z)); s.tube([(x + r * .85, y + r * 1.45, z), (x + r * 1.5, y + r * 1.3, z), (x + r * 1.45, y + r * .7, z), (x + r * .8, y + r * .6, z)], r * .1, mat, 5, smooth=2)
    def books(s, x0, x1, y, z, d=.16, h=.24, lean=True):
        cols = ('#6b2a22', '#2c3f58', '#37503a', '#7a5a2e', '#3c2a22', '#8a7a58', '#54304a', '#23303a'); x = x0
        while x < x1 - .02:
            w = random.uniform(.022, .05); hh = h * random.uniform(.72, 1); 
            if x + w > x1: break
            c = random.choice(cols); s.box(x + w / 2, y + hh / 2, z, w - .002, hh, d * random.uniform(.85, 1), 'cuero' + c, bevel=.004); [s.box(x + w / 2, y + hh * q, z + d / 2, w - .001, .008, .006, 'st_brass', bevel=0) for q in (.2, .8)]; x += w
    def basket(s, x, y, z, r, h, mat='canvas#a8824f', r2=None):
        r2 = r2 or r * 1.18; n = 22; G = [[((x + (r + (r2 - r) * t) * (1 + .022 * (-1) ** (j + i)) * cos(-j / n * 2 * PI)), y + h * t, z + (r + (r2 - r) * t) * (1 + .022 * (-1) ** (j + i)) * sin(-j / n * 2 * PI)) for j in range(n + 1)] for i, t in enumerate([q / 9 for q in range(10)])]
        s.sheet(G, mat, closed=True, both=True); s.ring(x, y + h, z, r2, .012, mat, segs=22, sides=6); s.cyl(x, y + .01, z, r, .015, mat)
    def frame(s, x, y, z, w, h, mat='st_brass', art=None, b=.035):
        for q in (-1, 1): s.box(x + q * (w / 2 + b / 2), y, z, b, h + 2 * b, .028, mat, bevel=.009); s.box(x, y + q * (h / 2 + b / 2), z, w, b, .028, mat, bevel=.009)
        s.box(x, y, z - .006, w, h, .006, art or 'canvas#e8dcc0', bevel=0)
IR = 'iron#3a3a3c'; BR = 'st_brass'; OK_ = 'madera#8a5a34'; NG = 'madera#5a3620'; CE = 'madera#a8703f'; CR = 'madera#d9cdb0'; VE = 'madera#5f7058'; AZ = 'madera#5a7286'; CO = 'st_brass#d98a5c'; LN = 'tela#efe6d2'

# ── cocina ──
def range_():
    k = P('cocina_hierro'); k.box(0, .47, 0, 1.12, .56, .62, IR, bevel=.02); k.box(0, .17, 0, 1.06, .06, .58, IR)
    for x in (-.5, .5):
        for z in (-.24, .24): k.tube([(x, .2, z), (x + .05 * (1 if x > 0 else -1), .1, z + .03), (x + .02 * (1 if x > 0 else -1), .012, z + .05)], [.03, .022, .03], IR, 7, smooth=2)
    k.box(0, .765, .01, 1.2, .035, .7, IR, bevel=.012); k.box(0, .74, .36, 1.2, .02, .012, BR)
    for x, z, r in ((-.32, .12, .115), (.05, .12, .115), (-.32, -.16, .09), (.05, -.16, .09), (.4, .02, .14)): k.ring(x, .785, z, r, .008, IR, segs=20, sides=5); k.cyl(x, .784, z, r - .01, .008, 'iron#2a2a2c', segs=18); k.cyl(x, .79, z, .012, .012, IR, segs=8)
    for x, w, y, h in ((-.33, .36, .47, .34), (.1, .4, .47, .4), (.43, .16, .58, .16), (.43, .16, .38, .16)):
        k.box(x, y, .318, w, h, .025, IR, bevel=.012); k.box(x, y, .333, w * .7, h * .62, .01, 'iron#48484a', bevel=.008); k.tube([(x - w * .32, y + h * .4, .34), (x - w * .32, y + h * .4, .375), (x + w * .32, y + h * .4, .375), (x + w * .32, y + h * .4, .34)], .009, BR, 7); [k.cyl(x - w / 2 + .01, y + q * h * .3, .335, .012, .05, BR, segs=8) for q in (-1, 1)]
    k.tube([(-.56, .7, .3), (-.56, .7, .41), (.56, .7, .41), (.56, .7, .3)], .012, BR, 8, smooth=0); k.box(0, 1.02, -.29, 1.16, .5, .03, IR); k.box(0, 1.29, -.2, 1.2, .025, .24, IR, bevel=.01); [k.tube([(x, 1.05, -.27), (x, 1.2, -.2), (x, 1.28, -.1)], .012, IR, 6, smooth=2) for x in (-.5, .5)]
    for x in (-.2, 0, .2): k.ring(x, 1.02, -.27, .06, .006, BR, 'Z', 14, 5)
    k.cyl(.36, 1.55, -.22, .075, .55, IR, segs=14); k.ring(.36, 1.32, -.22, .082, .012, IR); k.ring(.36, 1.8, -.22, .082, .012, IR)
    k.lathe([(0, 0), (.1, 0), (.12, .02), (.125, .13), (.13, .14), (.1, .145), (.03, .17), (.02, .19), (0, .195)], CO, 18, at=(-.32, .79, .12)); [k.tube([(-.32 + q * .12, .9, .12), (-.32 + q * .17, .92, .12), (-.32 + q * .12, .88, .12)], .008, BR, 5, smooth=2) for q in (-1, 1)]
    k.lathe([(0, 0), (.08, 0), (.095, .05), (.085, .12), (.045, .15), (.05, .16), (.012, .175), (.012, .19), (0, .195)], 'loza#5f7f9a', 16, at=(.05, .79, .12)); k.tube([(.13, .85, .12), (.19, .9, .12), (.215, .955, .12)], [.018, .013, .01], 'loza#5f7f9a', 7, smooth=2); k.tube([(-.02, .92, .12), (.0, 1.04, .12), (.1, 1.04, .12), (.12, .92, .12)], .006, IR, 6, smooth=3)
range_()
def pipe_(): k = P('tubo_estufa'); k.cyl(0, .5, 0, .075, 1, IR, segs=14); k.ring(0, .02, 0, .084, .012, IR); k.ring(0, .98, 0, .084, .012, IR)
pipe_()
def sink():
    k = P('fregadero'); [k.box(x, .4, 0, .09, .8, .5, CR, bevel=.012) for x in (-.55, .55)]; k.box(0, .12, 0, 1.1, .03, .46, CR); [k.panel(x, .42, .24, .5, .6, CR) for x in (-.26, .26)]; [k.knob(x, .45, .255) for x in (-.05, .05)]
    W = .62; [k.box(x, .87, 0, .06, .2, .52, 'stone', bevel=.02) for x in (-W / 2, W / 2)]; [k.box(0, .87, z, W, .2, .06, 'stone', bevel=.02) for z in (-.23, .23)]; k.box(0, .8, 0, W, .05, .46, 'stone#8a8a86'); [k.box(x, .95, 0, .3, .04, .54, OK_, bevel=.01) for x in (-.47, .47)]
    k.box(0, 1.2, -.275, 1.3, .46, .02, 'azulejo', bevel=0); k.box(0, 1.44, -.265, 1.34, .03, .04, OK_)
    k.cyl(.4, 1.13, -.12, .04, .34, IR, segs=12); k.lathe([(.055, 0), (.06, .02), (.045, .05), (.02, .07), (0, .072)], IR, 12, at=(.4, 1.3, -.12)); k.tube([(.4, 1.2, -.12), (.28, 1.22, -.08), (.2, 1.18, -.05), (.18, 1.12, -.04)], [.02, .018, .017, .02], IR, 8, smooth=3); k.tube([(.4, 1.34, -.12), (.48, 1.42, -.12), (.62, 1.36, -.1), (.68, 1.2, -.08)], [.012, .013, .012, .014], IR, 7, smooth=3)
    [k.plate(-.5 + q * .035, .99, -.05, .11, 'loza', True) for q in range(4)]; k.cup(-.5, .97, .14); k.cup(-.4, .97, .17); k.tube([(-.62, 1.4, -.24), (-.62, 1.36, -.2), (-.3, 1.36, -.2), (-.3, 1.4, -.24)], .006, BR, 6)
    G = [[(-.58 + .24 * j / 8, 1.365 - .34 * i / 8 , -.19 + .012 * sin(j * 1.9) * (i / 8)) for j in range(9)] for i in range(9)]; k.sheet(G, 'tela#d8c7a0', both=True); k.sheet([[(x, y, z + .001) for x, y, z in r] for r in G[6:8]], 'tela#a03a2c', both=True)
sink()
def hutch(name, body, back, full=True):
    k = P(name); W, D = 1.3, .46; k.box(0, .46, 0, W, .84, D, body, bevel=.008); k.box(0, .04, 0, W + .04, .08, D + .03, body); k.box(0, .9, .01, W + .07, .035, D + .07, OK_, bevel=.012, grain=0)
    for x in (-.41, 0, .41): k.drawer(x, .78, D / 2 + .006, .38, .13, body); k.panel(x, .4, D / 2 + .006, .39, .56, body); k.knob(x + .14, .42, D / 2 + .015)
    [k.box(x, 1.5, -.1, .035, 1.18, .24, body, bevel=.006) for x in (-W / 2 + .02, W / 2 - .02)]; k.box(0, 1.5, -.21, W, 1.18, .02, back, bevel=0); k.cornice(0, 2.09, -.1, W, .26, body)
    for i, y in enumerate((1.18, 1.5, 1.82)):
        k.box(0, y, -.09, W - .04, .022, .22, body, bevel=.004, grain=0); k.box(0, y + .05, .01, W - .04, .012, .008, body, bevel=0)
        if i < 2: [k.plate(-.5 + q * .2, y + .125, -.17, .095, ('loza', 'loza#a9bccb', 'loza#d9c9a4')[(q + i) % 3], True) for q in range(6)]; [k.cyl(-.5 + q * .2, y - .03, .0, .003, .03, BR) for q in range(6)]; [k.cup(-.5 + q * .2, y - .115, .0, .036, 'loza' if i else 'loza#a9bccb') for q in range(6)]
        else: [k.jar(-.52 + q * .15, y + .011, -.09, .05, .15 - .02 * (q % 3), ('loza#c9b48a', 'loza#8a4a32', 'vidrio#c9d8c0', 'loza')[q % 4]) for q in range(8)]
    k.basket(-.4, .92, .02, .13, .1); [k.ball(-.4 + dx, 1.02, .02 + dz, .038, ('loza#a83a26', 'loza#c9a23a')[q % 2], 8, 6) for q, (dx, dz) in enumerate(((0, 0), (.07, .03), (-.06, .04), (.02, -.07), (-.03, .08)))]; k.jar(.1, .92, 0, .07, .2, 'loza#d8cbb0'); k.jar(.28, .92, .03, .055, .16, 'loza#8a5a3a'); k.box(.48, .99, 0, .16, .15, .2, 'madera#a8703f', bevel=.01)
hutch('alacena', VE, CR); hutch('alacena_roble', OK_, NG); hutch('alacena_azul', AZ, CR)
def shelf(name, n, fill, W=.95, mat=OK_):
    k = P(name)
    for i in range(n): y = .03 + i * .32; k.box(0, y, 0, W, .025, .2, mat, bevel=.006, grain=0); fill(k, y + .013, W, i)
    for x in (-W / 2 + .08, W / 2 - .08): k.tube([(x, .03, .08), (x, -.04, .03), (x, -.12, -.09)], .008, IR, 6, smooth=2); k.box(x, .03 + (n - 1) * .16 - .04, -.092, .035, (n - 1) * .32 + .2, .014, mat)
def jars(k, y, W, i): x = -W / 2 + .07; c = ('loza#c9b48a', 'loza#8a4a32', 'vidrio#c0d0c4', 'loza', 'loza#5c7a6a', 'vidrio#b98a4a'); [k.jar(-W / 2 + .08 + q * .13, y, 0, .048 + .006 * (q % 2), .13 + .035 * ((q * 7 + i) % 3), c[(q * 5 + i * 2) % 6]) for q in range(int((W - .1) / .13))]
def pots(k, y, W, i): [k.lathe([(0, 0), (r, 0), (r * 1.06, h), (r * .98, h), (r * .94, .01), (0, .01)], CO if q % 2 else 'iron#4a4a4c', 16, at=(-W / 2 + .13 + q * .22, y, 0)) or k.tube([(-W / 2 + .13 + q * .22, y + h * .9, r), (-W / 2 + .13 + q * .22, y + h, r + .16)], .009, IR, 6) for q, (r, h) in enumerate(((.1, .11), (.085, .1), (.075, .09), (.065, .08)))]
shelf('repisa_tarros', 2, jars); shelf('repisa_libros', 2, lambda k, y, W, i: (k.books(-W / 2 + .03, W / 2 - .18 - .1 * i, y, 0), k.jar(W / 2 - .1, y, 0, .05, .16, 'loza#7a94a6'))); shelf('repisa_cazos', 1, pots)
def rack(): # barra con cazos colgados
    k = P('colgador_cazos'); k.box(0, .3, -.02, 1.1, .07, .025, OK_, bevel=.008)
    for q, (r, d) in enumerate(((.13, .05), (.11, .08), (.09, .07), (.14, .035), (.07, .06))):
        x = -.44 + q * .22; k.tube([(x, .29, 0), (x, .28, .035), (x, .25, .03)], .005, IR, 5, smooth=2); k.tube([(x, .26, .02), (x, .05, .015)], .008, IR, 6); k.lathe([(0, 0), (r * .9, 0), (r, d * .9), (r * 1.02, d), (r * .93, d), (r * .85, .008), (0, .008)], CO if q % 2 == 0 else 'iron#4a4a4c', 18, at=(x, .05 - r, .0), rot=(PI / 2, 0, 0))
rack()
def herbs():
    k = P('manojos'); k.tube([(-.6, 0, 0), (.6, 0, 0)], .014, OK_, 7)
    for q in range(5):
        x = -.48 + q * .24
        if q in (1, 3): # ristra de ajos o guindillas
            for i in range(11): a = i * 2.4; y = -.1 - i * .045; (k.ball(x + .03 * cos(a), y, .03 * sin(a), .026, 'loza#e8dcc4', 7, 5, .9) if q == 1 else k.tube([(x + .012 * cos(a), y, .012 * sin(a)), (x + .05 * cos(a), y - .03, .05 * sin(a)), (x + .06 * cos(a), y - .075, .06 * sin(a))], [.011, .01, .002], 'loza#a82a1c', 6, smooth=1))
            k.tube([(x, 0, 0), (x, -.58, 0)], .006, 'canvas#9a8452', 5)
        else:
            for i in range(26): a = random.uniform(0, 6.28); r = random.uniform(.02, .1); l = random.uniform(.25, .42); k.tube([(x, -.05, 0), (x + r * .5 * cos(a), -l * .55, r * .5 * sin(a)), (x + r * cos(a), -l, r * sin(a))], [.003, .006, .0025], ('farm#8a9a58', 'farm#9a7a4a', 'farm#a88ab8')[q % 3], 4, smooth=1)
            k.ring(x, -.07, 0, .016, .006, 'canvas#9a8452', segs=8, sides=5)
herbs()
def ham(): k = P('jamon'); k.tube([(0, 0, 0), (0, -.12, 0)], .004, 'canvas', 5); k.lathe([(0, -.72), (.09, -.7), (.13, -.6), (.125, -.48), (.085, -.34), (.04, -.24), (.03, -.14), (.036, -.12), (0, -.11)], 'cuero#8a4a2c', 16); k.lathe([(0, -.725), (.085, -.705), (.12, -.62)], 'loza#c98a6a', 14)
ham()

# ── dormir ──
def quilt(k, W, L, y, top, mat, z0, fold=True, puff=.025): # colcha que cae por los lados
    G = []
    for i in range(19):
        t = i / 18; z = z0 + (L / 2 - z0 + .02) * min(t / .84, 1); dn = max(0, t - .84) / .16 * .3; row = []
        for j in range(25):
            u = -1 + 2 * j / 24; a = abs(u); side = max(0, a - .74) / .26; x = math.copysign(min(a / .74, 1), u) * (W / 2 + .015) + math.copysign(.02 * side + .018 * side * sin(z * 17 + j), u) if a > 1e-6 else 0; yy = top + puff * (1 - (min(a / .74, 1)) ** 4) + .006 * sin(x * 11 + z * 7); row.append((x, yy - side * .34 - dn * (1 - side * .4), z + (.03 + .012 * sin(x * 16)) * min(1, dn * 5)))
        G.append(row)
    k.sheet(G, mat, flip=True, both=True)
    if fold: k.soft(0, top + .035, z0 + .02, W + .05, .06, .22, LN, .25, 18, 6)
def iron_bed(name, W, quiltmat, L=2.0):
    k = P(name)
    for z, h in ((-L / 2, 1.25), (L / 2, .85)):
        for x in (-W / 2, W / 2): k.cyl(x, h / 2, z, .02, h, IR, segs=10); k.ball(x, h + .02, z, .034, BR); k.ring(x, h - .02, z, .022, .008, BR)
        k.tube([(-W / 2, h - .12, z), (-W / 4, h - .02, z), (0, h + .04, z), (W / 4, h - .02, z), (W / 2, h - .12, z)], .015, IR, 8, smooth=4); k.tube([(-W / 2, .38, z), (W / 2, .38, z)], .014, IR, 8); n = 7
        for q in range(1, n): x = -W / 2 + W * q / n; k.cyl(x, (.38 + h - .1 + .1 * sin(PI * q / n)) / 2, z, .008, h - .48 + .1 * sin(PI * q / n), IR, segs=6); k.ball(x, .38 + (h - .5) * .5, z, .018, BR, 8, 5)
        k.ring(0, .38 + (h - .5) * .52, z, .1, .009, BR, 'Z', 18, 5)
    [k.box(x, .34, 0, .035, .08, L, IR, bevel=.005) for x in (-W / 2, W / 2)]; k.soft(0, .47, 0, W - .03, .24, L - .05, 'tela#e3d6ba', .16, 24, 8); quilt(k, W - .02, L - .04, 0, .6, quiltmat, -L * .18)
    n = 2 if W > 1.2 else 1; [k.soft((q - (n - 1) / 2) * W * .47, .655, -L / 2 + .24, W * .86 / n, .15, .4, LN, .42, 20, 8, .02) for q in range(n)]
iron_bed('cama_hierro', 1.45, 'colcha'); iron_bed('cama_hierro_azul', 1.45, 'terciopelo#3f5a74')
iron_bed('cama_sencilla', .95, 'colcha'); iron_bed('cama_sencilla_roja', .95, 'terciopelo#8a3a30')
def wood_bed(name, W, mat, quiltmat, L=2.0):
    k = P(name)
    for z, h in ((-L / 2, 1.3), (L / 2, .72)):
        [k.box(x, h / 2, z, .085, h, .085, mat, bevel=.014) for x in (-W / 2, W / 2)]; [k.ball(x, h + .05, z, .055, mat) for x in (-W / 2, W / 2)]; k.panel(0, .35 + (h - .42) / 2, z, W - .08, h - .42, mat, t=.035, fr=.09); pts = [(-W / 2 + .04, h - .08), (W / 2 - .04, h - .08), (W / 2 - .04, h - .02)] + [(W / 2 * cos(a) * .96, h - .02 + .15 * sin(a)) for a in [PI * q / 12 for q in range(1, 12)]] + [(-W / 2 + .04, h - .02)]
        with k.at(0, 0, z - .02): k.prism(pts, .04, mat, bevel=.008)
    [k.box(x, .34, 0, .035, .18, L, mat, bevel=.008) for x in (-W / 2, W / 2)]; k.soft(0, .47, 0, W - .05, .26, L - .08, 'tela#e3d6ba', .16, 24, 8); quilt(k, W - .03, L - .06, 0, .61, quiltmat, -L * .18); n = 2 if W > 1.2 else 1; [k.soft((q - (n - 1) / 2) * W * .47, .67, -L / 2 + .26, W * .86 / n, .15, .4, LN, .42, 20, 8, .02) for q in range(n)]
wood_bed('cama_nogal', 1.5, NG, 'terciopelo#6a2a30'); wood_bed('cama_pino', 1.45, CE, 'colcha'); wood_bed('cama_nina', .92, CR, 'colcha', 1.85)
def canopy(): # cama con dosel
    wood_bed('cama_dosel', 1.6, NG, 'terciopelo#7a2430', 2.1); k = PIECES[-1]; W, L = 1.6, 2.1
    [k.leg(x, z, 1.35 if z < 0 else 1.7, .045, NG, 1.0 if z < 0 else .7) or 0 for x in (-W / 2, W / 2) for z in (-L / 2, L / 2)]; [k.box(0, 2.36, z, W + .16, .1, .09, NG, bevel=.012) for z in (-L / 2, L / 2)]; [k.box(x, 2.36, 0, .09, .1, L + .1, NG, bevel=.012) for x in (-W / 2, W / 2)]; k.box(0, 2.41, 0, W, .015, L, 'terciopelo#5a1a24', bevel=0)
    def curtain(x0, z0, x1, z1): k.sheet([[(x0 + (x1 - x0) * j / 24 + .022 * sin(j * 1.7) * (z1 != z0) , 2.32 - 2.2 * i / 10, z0 + (z1 - z0) * j / 24 + .022 * sin(j * 1.7) * (x1 != x0)) for j in range(25)] for i in range(11)], 'terciopelo#7a2430', both=True)
    for x in (-W / 2, W / 2): s_ = 1 if x > 0 else -1; curtain(x, -L / 2, x, -L / 2 + .42); curtain(x, L / 2 - .3, x, L / 2)
    k.sheet([[(-W / 2 - .06 + (W + .12) * j / 48, 2.34 - (.2 + .05 * abs(sin(j / 48 * PI * 6))) * i / 3, L / 2 + .05 + .012 * sin(j * 1.6)) for j in range(49)] for i in range(4)], 'terciopelo#7a2430', both=True)
canopy()
def cradle():
    k = P('cuna'); [k.tube([(-.34, .1, z), (-.2, .025, z), (0, .0, z), (.2, .025, z), (.34, .1, z)], .02, CE, 7, smooth=3) for z in (-.36, .36)]
    for s_ in (-1, 1): k.box(s_ * .235, .33, 0, .022, .3, .86, CE, rot=(0, 0, -s_ * .22), bevel=.006)
    for z, h in ((-.42, .5), (.42, .36)): 
        with k.at(0, .1, z - .012): k.prism([(-.17, 0), (.17, 0), (.27, h * .8), (.14, h * .95), (0, h), (-.14, h * .95), (-.27, h * .8)], .024, CE, bevel=.005)
    k.box(0, .14, 0, .36, .02, .84, CE); k.soft(0, .25, 0, .42, .16, .8, LN, .25, 18, 6); k.soft(0, .33, .1, .46, .1, .5, 'colcha', .3, 18, 6); k.soft(0, .35, -.29, .28, .08, .18, LN, .45, 14, 6)
cradle()
def wardrobe(name, m, mirror):
    k = P(name); W, D = 1.25, .55; k.box(0, 1.06, 0, W, 1.86, D, m, bevel=.01); k.box(0, .07, 0, W + .05, .14, D + .05, m, bevel=.01); k.cornice(0, 1.99, 0, W, D, m, .08, .06)
    for x in (-.31, .31): k.panel(x, 1.2, D / 2 + .008, .57, 1.5, m, 'vidrio#b9c4c6' if mirror and x > 0 else None, fr=.08); k.knob(x * .13, 1.15, D / 2 + .02, .016)
    k.drawer(0, .29, D / 2 + .006, W - .08, .2, m, 2); pts = [(-W / 2 + .1, 0), (W / 2 - .1, 0)] + [((W / 2 - .1) * cos(a), .2 * sin(a) ** .8) for a in [PI * q / 14 for q in range(1, 14)]]
    with k.at(0, 2.07, .2): k.prism(pts, .04, m, bevel=.01)
    k.box(-.25, 2.17, -.08, .5, .2, .34, 'cuero#7a4a2a', bevel=.02); [k.box(-.25 + q * .15, 2.17, -.08, .03, .206, .346, 'cuero#3a2214') for q in (-1, 1)]; k.lathe([(.17, 0), (.17, .14), (.18, .145), (.18, .17), (0, .175)], 'terciopelo#8a7a5a', 20, at=(.32, 2.07, -.08))
wardrobe('armario_nogal', NG, True); wardrobe('armario_pino', CE, False); wardrobe('armario_crema', CR, False)
def washstand():
    k = P('lavabo'); W, D = .8, .46; [k.leg(x, z, .74, .026, OK_) for x in (-W / 2 + .05, W / 2 - .05) for z in (-D / 2 + .05, D / 2 - .05)]; k.box(0, .67, 0, W - .04, .13, D - .04, OK_); k.drawer(0, .67, D / 2 - .016, .4, .09, OK_); k.box(0, .2, 0, W - .08, .02, D - .1, OK_); k.box(0, .76, 0, W + .04, .028, D + .03, 'marmol', bevel=.008); k.box(0, .87, -D / 2 + .01, W, .2, .02, 'azulejo', bevel=0)
    k.lathe([(0, .0), (.07, 0), (.08, .02), (.17, .09), (.2, .12), (.195, .125), (.155, .09), (.06, .025), (0, .022)], 'loza', 24, at=(-.08, .775, .02)); k.lathe([(0, 0), (.05, 0), (.085, .08), (.08, .16), (.045, .22), (.05, .27), (.06, .29), (.052, .285), (.036, .22), (0, .2)], 'loza#a9bccb', 18, at=(.27, .775, -.03)); k.tube([(.32, 1.03, -.03), (.39, 1.0, -.03), (.38, .9, -.03), (.35, .86, -.03)], .009, 'loza#a9bccb', 6, smooth=3)
    [k.box(x, 1.24, -.19, .035, .72, .03, OK_) for x in (-.24, .24)]; k.box(0, 1.6, -.19, .52, .04, .035, OK_, bevel=.01); k.frame(0, 1.33, -.18, .38, .44, OK_, 'vidrio#c4ced0'); k.tube([(-.42, .66, .1), (-.47, .66, .1), (-.47, .66, -.1), (-.42, .66, -.1)], .008, BR, 6); k.sheet([[(-.478 + .008 * sin(j * 2), .665 - .34 * i / 6, -.09 + .18 * j / 8) for j in range(9)] for i in range(7)], LN, both=True); k.box(.2, .795, .14, .08, .025, .055, 'loza#c9b48a', bevel=.01)
    k.lathe([(0, 0), (.13, 0), (.15, .02), (.15, .18), (.16, .2), (.14, .2), (.13, .02), (0, .015)], 'loza#8aa0b0', 20, at=(.1, .21, 0))
washstand()
def tub():
    k = P('banera'); G = []; prof = [(.3, .13, .6), (.62, .15, .66), (.78, .24, .74), (.86, .42, .8), (.9, .56, .84), (.94, .58, .87), (.93, .6, .86), (.87, .57, .81), (.82, .42, .77), (.73, .25, .7), (.5, .19, .6), (.01, .185, .01)]
    for a, y, b in prof: G.append([(a * .92 * cos(q / 32 * 2 * PI), y + .1 * max(0, cos(q / 32 * 2 * PI)) ** 3 * (y > .4), -b * .42 * sin(q / 32 * 2 * PI)) for q in range(33)])
    k.sheet(G[:6], 'loza#5f7a72', closed=True); k.sheet(G[5:], 'loza', closed=True)
    for x in (-.55, .55):
        for z in (-.2, .2): k.tube([(x, .2, z), (x * 1.08, .12, z * 1.35), (x * 1.05, .05, z * 1.2), (x * 1.12, .015, z * 1.4)], [.03, .03, .02, .035], BR, 7, smooth=2)
    k.tube([(-.95, 0, 0), (-.95, .75, 0), (-.95, .85, 0), (-.84, .86, 0), (-.8, .78, 0)], .014, BR, 8, smooth=3); [k.handwheel(-.95, .7, z, .035, BR, 'Z') for z in (-.05, .05)]; k.sheet([[(.2 + .34 * j / 10, .605 + (.012 if 2 < i < 4 else 0) - max(0, abs(i - 3) - .6) * .11, .3 + (.03 * (i - 3) if i > 3 else .05 * (i - 3) * .6)) for j in range(11)] for i in range(7)], 'tela#e8dcc4', both=True)
tub()
def screen_(): # biombo de tela
    k = P('biombo')
    for q in range(3):
        with k.at(-.52 + q * .5, 0, .06 * (-1) ** q, ry=.28 * (-1) ** q): [k.box(x, .87, 0, .035, 1.7, .028, NG, bevel=.006) for x in (-.235, .235)]; [k.box(0, y, 0, .46, .045, .026, NG, bevel=.006, grain=0) for y in (.12, .7, 1.69)]; k.box(0, 1.2, 0, .44, .96, .008, 'papel_ramitas#c9a88a', bevel=0); k.box(0, .41, 0, .44, .54, .008, 'papel_ramitas#8a9a84', bevel=0)
screen_()

# ── estar ──
def piano():
    k = P('piano'); m = 'madera#4a2c1c'; k.box(0, .62, -.12, 1.45, 1.2, .3, m, bevel=.012); k.box(0, 1.25, -.1, 1.52, .035, .37, m, bevel=.012); k.box(0, .66, .16, 1.45, .1, .32, m, bevel=.01); k.box(0, .725, .2, 1.3, .02, .2, 'loza#f0e8d6', bevel=0)
    x = -.648
    for q in range(52):
        k.box(x + .0125, .742, .215, .0235, .016, .17, 'loza#f2ead8', bevel=0)
        if q % 7 not in (1, 4): k.box(x + .0002, .757, .18, .012, .018, .1, 'loza#1a1614', bevel=0)
        x += .025
    [k.box(x, .7, .17, .08, .16, .34, m, bevel=.014) for x in (-.7, .7)]; k.box(0, .84, .05, 1.3, .2, .03, m, rot=(-.15, 0, 0)); [k.panel(x, 1.07, .04, .42, .3, m) for x in (-.46, 0, .46)]; [k.leg(x, .27, .6, .045, m) for x in (-.66, .66)]; k.box(0, .05, 0, 1.46, .1, .3, m); k.panel(0, .34, .035, 1.2, .42, m)
    [k.tube([(x, .1, .1), (x, .05, .2), (x, .05, .26)], .012, BR, 7, smooth=2) for x in (-.08, .08)]; k.box(0, .97, .11, .5, .012, .05, m); [k.box(x, 1.08, .09, .2, .26, .004, 'canvas#efe6cf', rot=(-.12, 0, 0), bevel=0) for x in (-.105, .105)]; [k.box(x, 1.0 + r * .028, .1 - r * .0035, .16, .003, .003, 'liso#3a332c', rot=(-.12, 0, 0), bevel=0) for x in (-.105, .105) for r in range(7)]
    for x in (-.6, .6): k.tube([(x, 1.05, .04), (x, 1.03, .12), (x, 1.08, .14)], .008, BR, 6, smooth=3); k.cyl(x, 1.13, .14, .011, .1, 'loza#efe6cf', segs=8); k.lathe([(.0, 0), (.03, .005), (.034, .015)], BR, 12, at=(x, 1.075, .14))
    k.lathe([(0, 0), (.06, 0), (.1, .1), (.07, .2), (.05, .24), (.065, .26)], 'loza#6a8a94', 16, at=(-.45, 1.268, -.1)); [k.tube([(-.45, 1.5, -.1), (-.45 + .1 * cos(a), 1.66, -.1 + .1 * sin(a)), (-.45 + .16 * cos(a), 1.7 + .05 * sin(a * 3), -.1 + .16 * sin(a))], [.004, .004, .003], 'farm#5a7040', 4, smooth=2) or k.ball(-.45 + .16 * cos(a), 1.71 + .05 * sin(a * 3), -.1 + .16 * sin(a), .032, ('loza#c96a6a', 'loza#e8d4a0', 'loza#d9a0a8')[q % 3], 8, 5, .7) for q, a in enumerate((0, 1.1, 2.2, 3.4, 4.4, 5.5))]
    k.frame(.3, 1.37, -.08, .14, .17, BR)
piano()
def stool_(): k = P('taburete_piano'); k.cyl(0, .5, 0, .17, .05, 'terciopelo#7a2a30', bevel=.02, segs=22); k.cyl(0, .46, 0, .175, .03, 'madera#4a2c1c', segs=22); k.leg(0, 0, .28, .05, 'madera#4a2c1c', .18); [k.tube([(0, .22, 0), (.13 * cos(a), .2, .13 * sin(a)), (.2 * cos(a), .02, .2 * sin(a))], .02, 'madera#4a2c1c', 7, smooth=3) for a in (0, 2.094, 4.189)]
stool_()
def sewing():
    k = P('maquina_coser'); k.box(0, .74, 0, .95, .035, .45, OK_, bevel=.01); [k.box(x, .66, .02, .2, .13, .4, OK_, bevel=.008) for x in (-.36, .36)]; [k.knob(x, .66, .22) for x in (-.36, .36)]
    for x in (-.34, .34): k.tube([(x, .6, -.17), (x, .3, -.05), (x, .03, -.2)], .014, IR, 7, smooth=3); k.tube([(x, .6, .17), (x, .3, .05), (x, .03, .2)], .014, IR, 7, smooth=3); k.ring(x, .32, 0, .1, .01, IR, 'X', 18, 5); k.tube([(x, .03, -.22), (x, .03, .22)], .016, IR, 7)
    k.tube([(-.34, .12, 0), (.34, .12, 0)], .012, IR, 7); k.box(0, .1, .02, .36, .015, .26, IR, rot=(.12, 0, 0)); [k.box(-.15 + q * .06, .112, .02, .012, .01, .24, 'iron#5a5a5c', rot=(.12, 0, 0), bevel=0) for q in range(6)]; k.ring(.28, .38, -.08, .16, .013, IR, 'X', 26, 6); [k.tube([(.28, .38, -.08), (.28, .38 + .16 * sin(a), -.08 + .16 * cos(a))], .006, IR, 5) for a in (.3, 1.55, 2.8, 4.05, 5.3)]
    N = 'loza#1c1a1c'; k.box(0, .775, 0, .38, .04, .17, N, bevel=.012); k.tube([(.14, .79, 0), (.14, .93, 0), (.1, 1.0, 0), (0, 1.01, 0), (-.12, 1.0, 0), (-.15, .95, 0)], [.035, .03, .032, .026, .03, .034], N, 12, smooth=4); k.cyl(-.15, .87, 0, .005, .14, 'iron#9a9a9c', segs=6); k.ring(.2, .97, 0, .06, .012, 'iron#8a8a8c', 'X', 20, 6); k.cyl(.17, .97, 0, .02, .08, 'iron#8a8a8c', 'X'); k.cyl(.02, 1.05, 0, .014, .05, 'tela#a83a2c', segs=10); [k.box(q, .985, .031, .05, .012, .001, BR, bevel=0) for q in (-.06, 0, .06)]
    k.sheet([[(-.44 + .34 * j / 12, .762 + .012 * sin(j) * (i < 5) - max(0, i - 5) * .07, .02 + .045 * min(i, 5) + .012 * sin(j * 1.3) * (i > 5)) for j in range(13)] for i in range(10)], 'tela#6a84a0', both=True)
sewing()
def mannequin(name, c, c2):
    k = P(name); k.lathe([(0, .9), (.13, .92), (.17, 1.0), (.15, 1.1), (.125, 1.18), (.15, 1.3), (.165, 1.4), (.14, 1.47), (.06, 1.52), (.045, 1.58), (.05, 1.6), (0, 1.62)], 'tela' + c, 22); k.cyl(0, .5, 0, .018, .85, NG, segs=10); [k.tube([(0, .16, 0), (.14 * cos(a), .1, .14 * sin(a)), (.22 * cos(a), .01, .22 * sin(a))], .015, NG, 6, smooth=2) for a in (0, 2.09, 4.19)]
    G = [[((.13 + (.3) * t ** .8 + .02 * t * sin(j * 1.57)) * cos(-j / 40 * 2 * PI), 1.17 - 1.08 * t, (.13 + (.3) * t ** .8 + .02 * t * sin(j * 1.57)) * sin(-j / 40 * 2 * PI)) for j in range(41)] for t in [q / 12 for q in range(13)]]; k.sheet(G, 'terciopelo' + c2, closed=True, both=True, flip=True); k.ring(0, 1.18, 0, .128, .014, 'terciopelo' + c, segs=24, sides=6); [k.ball(0, 1.24 + q * .045, .135 + .006 * q, .007, BR, 6, 4) for q in range(5)]
mannequin('maniqui', '#c9b08a', '#5a3a4a'); mannequin('maniqui_azul', '#d8cbb0', '#3a5068')
def fabric():
    k = P('estante_telas'); W = 1.3; [k.box(x, .95, 0, .04, 1.9, .42, OK_, bevel=.008) for x in (-W / 2, W / 2)]; k.box(0, .95, -.2, W, 1.9, .02, OK_, bevel=0); cs = ('#8a3a30', '#3f5a74', '#5f7058', '#c9a24a', '#7a5a7a', '#d8cbb0', '#a86a4a', '#33303a')
    for i in range(5):
        y = .1 + i * .44; k.box(0, y, 0, W, .028, .4, OK_, bevel=.006, grain=0)
        if i < 4:
            for q in range(6): r = random.uniform(.055, .075); x = -W / 2 + .13 + q * .205; k.cyl(x, y + .014 + r, .0, r, .38, ('terciopelo', 'tela', 'papel_ramitas')[(q + i) % 3] + cs[(q * 3 + i) % 8], 'Z', 14, bevel=.01); (q % 2 == 0) and k.cyl(x + .1, y + .014 + r * 2.72, .01, r, .36, 'tela' + cs[(q * 5 + i + 2) % 8], 'Z', 14, bevel=.01)
fabric()
def rack_(): # percha de pared con ropa
    k = P('perchero'); k.box(0, .62, -.015, 1.15, .11, .025, OK_, bevel=.008)
    for q in range(6): x = -.48 + q * .19; k.tube([(x, .62, 0), (x, .615, .06), (x, .645, .085)], .009, BR, 6, smooth=2); k.ball(x, .65, .087, .014, BR, 8, 5)
    def coat(x, c, h): G = [[((x + (.09 + .1 * min(1, t * 2.4) + .02 * t) * cos(-j / 28 * 2 * PI) * (1 + .1 * sin(j * 1.35) * t)), .62 - h * t, .075 + (.045 + .02 * t) * sin(-j / 28 * 2 * PI) * (1 + .25 * sin(j * 1.35) * t)) for j in range(29)] for t in [q / 10 for q in range(11)]]; k.sheet(G, 'terciopelo' + c, closed=True, both=True, flip=True); [k.tube([(x + s_ * .17, .47, .08), (x + s_ * .2, .25, .09), (x + s_ * .19, .02, .1)], [.045, .042, .035], 'terciopelo' + c, 8, smooth=2) for s_ in (-1, 1)]
    coat(-.38, '#4a3a2c', .95); coat(.08, '#3a4a44', .7)
    x = .48; k.lathe([(0, .11), (.06, .115), (.085, .09), (.095, .0), (.17, -.008), (.17, .002), (.1, .012)], 'terciopelo#5a4430', 22, at=(x - .02, .6, .09), rot=(1.25, 0, 0)); k.sheet([[(.29 + .012 * sin(i) + .05 * (j / 4 - .5), .62 - .62 * i / 9, .07 + .015 * j / 4) for j in range(5)] for i in range(10)], 'mantel', both=True)
rack_()
def hats(): # sombrerera
    k = P('sombrerero'); k.cyl(0, .02, 0, .2, .04, NG, bevel=.01, segs=20); k.leg(0, 0, 1.75, .035, NG, .03)
    for q in range(5): a = q * 1.2566; k.tube([(0, 1.68, 0), (.1 * cos(a), 1.74, .1 * sin(a)), (.17 * cos(a), 1.7, .17 * sin(a)), (.21 * cos(a), 1.77, .21 * sin(a))], .013, NG, 7, smooth=3)
    k.lathe([(0, .12), (.07, .12), (.095, .1), (.1, .01), (.17, 0), (.172, .008), (.105, .016)], 'terciopelo#6b4a2e', 22, at=(.17, 1.74, 0)); k.lathe([(0, .13), (.06, .125), (.098, .08), (.1, .01), (.145, .0), (.15, .012), (.104, .02)], 'terciopelo#232022', 22, at=(-.14, 1.74, .1)); k.tube([(-.13, .5, .1), (-.14, .05, .13)], .012, NG, 6); k.ring(0, .45, 0, .16, .012, NG, segs=20); G = [[((.05 + .05 * t) * cos(-j / 16 * 6.283) + .13, 1.62 - .8 * t, (.05 + .05 * t) * sin(-j / 16 * 6.283) - .13) for j in range(17)] for t in [q / 6 for q in range(7)]]; k.sheet(G, 'terciopelo#33424e', closed=True, both=True, flip=True)
hats()
def curtains(name, c, tie):
    k = P(name); k.tube([(-.72, 0, .06), (.72, 0, .06)], .012, BR if tie else OK_, 8); [k.ball(x, 0, .06, .026, BR if tie else OK_) for x in (-.73, .73)]; [k.tube([(x, 0, -.0), (x, 0, .06)], .008, BR, 6) for x in (-.62, .62)]
    for s_ in (-1, 1):
        G = []
        for i in range(15):
            t = i / 14; y = -.0 - 1.42 * t; w = .4 * (1 - (.62 * math.exp(-((t - .62) / .2) ** 2) if tie else .12 * sin(t * 3))); x0 = s_ * .7; row = []
            for j in range(22): u = j / 21; row.append((x0 - s_ * u * w, y + (.03 * u if tie and t > .6 else 0), .06 + .028 * sin(u * 21 + s_) * (.5 + .5 * w / .4)))
            G.append(row)
        k.sheet(G, c, both=True, flip=s_ > 0)
        if tie: k.ring(s_ * .62, -.88, .06, .085, .014, 'terciopelo#c9a24a', segs=16, sides=6)
        [k.ring(s_ * (.68 - q * .075), 0, .06, .02, .004, BR, 'X', 10, 5) for q in range(5)]
    if tie: k.sheet([[(-.7 + 1.4 * j / 56, -(.16 + .05 * abs(sin(j / 56 * PI * 5))) * i / 3 + .02, .1 + .014 * sin(j * 1.5)) for j in range(57)] for i in range(4)], c, both=True, flip=True)
curtains('cortina_encaje', 'tela#efe8d8', False); curtains('cortina_roja', 'terciopelo#8a2f2c', True); curtains('cortina_verde', 'terciopelo#4c6148', True); curtains('cortina_azul', 'terciopelo#46607c', True); curtains('cortina_cuadros', 'mantel', False)
def sconce(): k = P('aplique'); k.cyl(0, 0, .008, .05, .016, BR, 'Z', 16, .005); k.tube([(0, 0, .01), (0, -.05, .07), (0, -.02, .13), (0, .02, .135)], .009, BR, 7, smooth=3); k.lathe([(0, 0), (.035, .005), (.05, .03), (.045, .06), (.02, .075), (.022, .09)], 'loza#6a8a7a', 14, at=(0, .02, .135)); k.lathe([(.022, .09), (.04, .13), (.034, .18), (.02, .22), (.018, .27)], 'vidrio', 14, at=(0, .02, .135)); k.lathe([(0, .1), (.01, .12), (.007, .145), (0, .17)], 'llama', 8, at=(0, .02, .135)); k.lathe([(.09, .1), (.075, .0), (0, -.002)], BR, 16, at=(0, .17, .02), rot=(PI / 2, 0, 0))
sconce()
def lamp_(name, shade): # quinqué
    k = P(name); k.lathe([(0, 0), (.065, 0), (.07, .012), (.03, .03), (.02, .08), (.03, .1), (.065, .13), (.07, .17), (.05, .2), (.025, .21), (.028, .235)], BR if shade == 'loza' else 'loza#8a3a3a', 18); k.lathe([(.025, .235), (.045, .28), (.036, .33), (.022, .37), (.02, .45)], 'vidrio', 14); k.lathe([(0, .24), (.011, .262), (.008, .29), (0, .32)], 'llama', 8); k.lathe([(.13, .27), (.125, .29), (.07, .39), (.04, .42)], shade, 20); k.lathe([(.04, .418), (.068, .388), (.122, .288), (.128, .27)], shade, 20)
lamp_('quinque', 'loza'); lamp_('quinque_verde', 'loza#5f8a6a')
def hang_(): # lámpara colgante sobre la mesa
    k = P('lampara_mesa'); [k.tube([(.14 * cos(a), 0, .14 * sin(a)), (.0, .55, 0)], .004, BR, 5) for a in (0, 2.09, 4.19)]; k.tube([(0, .55, 0), (0, .95, 0)], .005, BR, 5); k.lathe([(.27, -.02), (.26, .02), (.13, .15), (.06, .19)], 'loza#efe6d0', 26); k.lathe([(.06, .188), (.128, .148), (.255, .018), (.265, -.02)], 'loza#fff6e0', 26); k.ring(0, -.02, 0, .27, .009, BR, segs=26); k.lathe([(0, -.17), (.05, -.16), (.08, -.1), (.06, -.05), (.03, -.03)], BR, 16); k.lathe([(.028, -.03), (.045, .02), (.03, .1), (.026, .2)], 'vidrio', 12); k.lathe([(0, -.03), (.014, 0), (.01, .03), (0, .06)], 'llama', 8)
hang_()
def wood_basket(): k = P('cesta_lena'); k.basket(0, 0, 0, .2, .24, r2=.26); [k.cyl(random.uniform(-.1, .1), .2 + q * .035, random.uniform(-.1, .1), random.uniform(.03, .045), .46, 'log_side', 'X', 9, rot=(0, random.uniform(-.7, .7), random.uniform(-.25, .25))) for q in range(8)]
wood_basket()
def irons(): k = P('hierros_chimenea'); k.cyl(0, .015, 0, .1, .03, BR, segs=16, bevel=.008); k.cyl(0, .35, 0, .01, .66, BR, segs=8); k.ball(0, .7, 0, .024, BR); k.ring(0, .6, 0, .07, .006, BR); [(k.cyl(.07 * cos(a), .36, .07 * sin(a), .006, .5, IR, segs=6), k.ball(.07 * cos(a), .63, .07 * sin(a), .014, BR, 8, 5), (k.box(.07 * cos(a), .09, .07 * sin(a), .08, .1, .012, IR) if q == 0 else k.soft(.07 * cos(a), .1, .07 * sin(a), .07, .13, .04, 'farm#6a5230') if q == 1 else k.box(.07 * cos(a), .1, .07 * sin(a), .012, .05, .012, IR))) for q, a in enumerate((.3, 2.4, 4.5))]
irons()
def embroid(): k = P('bordado'); k.frame(0, 0, 0, .34, .26, OK_, LN, .03); [k.box(-.12 + (q % 9) * .03, .08 - (q // 9) * .032, .0, .014, .014, .002, 'liso' + ('#8a3a30', '#3f5a74', '#5f7058')[(q * 7 // 3) % 3], bevel=0) for q in range(45) if (q * 5) % 7 != 0]
embroid()
def prints():
    for name, bg, fn in (('estampa_monte', '#c9b890', 'm'), ('estampa_barco', '#a8b8b8', 'b'), ('retrato_oval', '#4a3a2c', 'r')):
        k = P(name)
        if fn == 'r':
            k.lathe([(.2, 0), (.215, .012), (.205, .026), (.18, .02), (.175, .006)], BR, 32, 'Z'); k.lathe([(0, .008), (.178, .008)][::-1], 'liso' + bg, 28, 'Z'); k.soft(0, -.085, .012, .2, .16, .012, 'liso#241c18', .8, 16, 6); k.soft(0, .03, .014, .085, .115, .014, 'liso#c9a48a', .9, 16, 6); k.soft(0, .07, .013, .1, .07, .014, 'liso#3a281c', .8, 14, 6); k.box(0, -.035, .018, .05, .03, .004, 'liso#e8dcc8', bevel=0)
        else:
            k.frame(0, 0, 0, .52, .36, NG, 'liso' + bg); 
            with k.at(0, 0, -.001):
                if fn == 'm': k.prism([(-.26, -.18), (.26, -.18), (.26, -.02), (.14, .07), (.05, -.0), (-.08, .12), (-.18, .03), (-.26, .06)], .003, 'liso#7a8a94'); k.prism([(-.26, -.18), (.26, -.18), (.26, -.09), (.1, -.04), (-.06, -.09), (-.26, -.04)], .005, 'liso#5f7048'); [k.prism([(x, -.12), (x + .04, -.12), (x + .02, -.02)], .007, 'liso#33442c') for x in (-.2, -.15, .12, .17)]
                else: k.prism([(-.26, -.18), (.26, -.18), (.26, -.05), (0, -.06), (-.26, -.05)], .003, 'liso#4a6a74'); k.prism([(-.11, -.08), (.09, -.08), (.13, -.03), (-.14, -.035)], .005, 'liso#4a2c1c'); [k.prism([(x, -.02), (x + .06, -.02), (x + .075, h), (x + .01, h)], .006, 'liso#e8dcc0') for x, h in ((-.11, .08), (-.03, .11), (.05, .07))]
prints()
def rugs():
    for name, m, c in (('alfombra_oval', 'terciopelo', ('#7a3a30', '#d8c49a', '#3a4a5a', '#8a6a4a', '#7a3a30', '#d8c49a')),):
        k = P(name); rr = [1, .86, .7, .54, .38, .2, 0]; [k.sheet([[(r * .95 * cos(-q / 40 * 2 * PI), .012 + .004 * (i % 2), r * .62 * sin(-q / 40 * 2 * PI)) for q in range(41)] for r in (rr[i + 1], rr[i])], m + c[i], closed=True, flip=True) for i in range(6)]
rugs()

# ── tienda, escuela, oficios ──
def counter():
    k = P('mostrador'); W = 2.0; k.box(0, .46, 0, W, .92, .56, OK_, bevel=.01); k.box(0, .95, .02, W + .1, .045, .7, NG, bevel=.014, grain=0); k.box(0, .06, .01, W + .04, .12, .6, NG); [k.panel(-W / 2 + .25 + q * .5, .5, .29, .44, .66, OK_) for q in range(4)]
counter()
def shop_shelf(name, kind):
    k = P(name); W, H = 1.8, 2.25; [k.box(x, H / 2, 0, .045, H, .36, OK_, bevel=.008) for x in (-W / 2, 0, W / 2)]; k.box(0, H / 2, -.17, W, H, .02, NG, bevel=0); k.cornice(0, H, 0, W, .36, OK_, .07, .05); cs = ('#a83a2c', '#2f5a4a', '#c9a24a', '#33485e', '#8a5a34', '#d8cbb0')
    for r in range(3): [k.drawer(-W / 2 + .165 + q * .285 + (.02 if q > 2 else 0), .12 + r * .18, .185, .26, .16, OK_) for q in range(6)]
    for i in range(5):
        y = .64 + i * .32; k.box(0, y, 0, W, .024, .34, OK_, bevel=.005, grain=0)
        for side in (-1, 1):
            x = side * W / 4 - W / 4 + .07; x1 = side * W / 4 + W / 4 - .06
            while x < x1 - .05:
                t = random.choice(kind); 
                if t == 'lata': r = .045; h = random.choice((.12, .16)); c = random.choice(cs); n = random.choice((1, 1, 2)) if h < .13 else 1; [(k.cyl(x + r, y + .012 + h * (q + .5), 0, r, h - .004, 'liso' + c, segs=12, bevel=.004), k.cyl(x + r, y + .012 + h * (q + .5), 0, r + .001, h * .45, 'liso#e8dcc0', segs=12)) for q in range(n)]; x += .1
                elif t == 'botella': k.bottle(x + .035, y + .012, .02, .032, random.uniform(.2, .25), random.choice(('vidrio#3a5a3a', 'vidrio#6a3a1c', 'vidrio#c0d0d0', 'vidrio#2f4a6a'))); x += .078
                elif t == 'tarro': k.jar(x + .055, y + .012, 0, .05, random.uniform(.15, .22), random.choice(('vidrio#d08a4a', 'vidrio#c96a6a', 'loza#c9b48a', 'loza')), random.choice(('madera#8a5a34', BR))); x += .12
                elif t == 'caja': w = random.uniform(.12, .2); h = random.uniform(.08, .2); k.box(x + w / 2, y + .012 + h / 2, 0, w - .008, h, .22, 'liso' + random.choice(cs), bevel=.006); k.box(x + w / 2, y + .012 + h / 2, .111, w * .6, h * .5, .002, 'liso#efe2c4', bevel=0); x += w
                elif t == 'libros': w = min(.3, x1 - x); k.books(x, x + w, y + .012, 0, .18, .25); x += w + .02
                elif t == 'frasco': k.bottle(x + .03, y + .012, .04, .026, .13, random.choice(('vidrio#6a3a1c', 'vidrio#c0d0d0', 'vidrio#2f5a6a'))); k.bottle(x + .03, y + .012, -.05, .026, .16, 'vidrio#6a3a1c'); x += .066
shop_shelf('estanteria_colmado', ('lata', 'lata', 'botella', 'tarro', 'caja', 'caja')); shop_shelf('estanteria_botica', ('frasco', 'frasco', 'frasco', 'tarro')); shop_shelf('estanteria_libros', ('libros',)); shop_shelf('estanteria_licores', ('botella', 'botella', 'botella', 'tarro'))
def scale_(): k = P('balanza'); k.box(0, .03, 0, .34, .05, .18, NG, bevel=.01); k.cyl(0, .22, 0, .012, .34, BR, segs=10); k.tube([(-.2, .4, 0), (0, .385, 0), (.2, .4, 0)], .009, BR, 7, smooth=2); [(k.tube([(x, .4, 0), (x - .06, .16, 0)], .002, BR, 4), k.tube([(x, .4, 0), (x + .06, .16, 0)], .002, BR, 4), k.lathe([(0, .14), (.05, .145), (.085, .165), (.082, .168), (.045, .15), (0, .146)], BR, 18, at=(x, 0, 0))) for x in (-.2, .2)]; k.ball(0, .41, 0, .018, BR); [k.cyl(.1 + q * .045, .075 + .01 * q, .05, .014 + q * .003, .035 + .012 * q, BR, segs=10) for q in range(3)]
scale_()
def sacks(): k = P('sacos'); [k.soft(x, y, z, .44, h, .34, 'canvas#c9b58b', .4, 20, 10, .05) or k.soft(x, y + h * .5, z, .12, .12, .12, 'canvas#c9b58b', .8, 10, 6) for x, y, z, h in ((-.24, .3, 0, .6), (.22, .28, .02, .56))]; k.soft(0, .68, -.02, .62, .26, .36, 'canvas#bfa878', .5, 18, 8, .05); k.soft(.05, .15, .4, .6, .3, .4, 'canvas#d0bd92', .5, 18, 8, .05)
sacks()
def vat(): # cuba grande tumbada
    k = P('cuba'); k.lathe([(0, -.62), (.6, -.62), (.62, -.68), (.66, -.68), (.74, -.3), (.76, 0), (.74, .3), (.66, .68), (.62, .68), (.6, .62), (0, .62)], 'planks_dark#a8764a', 30, 'Z', at=(0, .95, 0)); [k.lathe([(r, z - .03), (r + .008, z - .03), (r + .008, z + .03), (r, z + .03)], IR, 30, 'Z', at=(0, .95, 0)) for r, z in ((.668, -.6), (.735, -.33), (.735, .33), (.668, .6))]; [k.box(0, .12, z, 1.3, .24, .16, 'beam', bevel=.02) for z in (-.4, .4)]; [k.box(s_ * .5, .3, z, .2, .22, .15, 'beam', rot=(0, 0, s_ * .6), bevel=.02) for s_ in (-1, 1) for z in (-.4, .4)]; k.cyl(0, .5, .68, .022, .1, BR, 'Z'); k.tube([(0, .5, .73), (0, .44, .75)], .014, BR, 7); k.box(0, .545, .7, .06, .012, .012, BR); [k.box(0, .95 + q * .2, .63, .9, .06, .03, 'planks_dark#8a5a34') for q in (-1, 1)]
vat()
def press(): # prensa de uva
    k = P('prensa'); k.cyl(0, .22, 0, .55, .1, 'planks_dark', segs=26, bevel=.01); [k.box(.36 * cos(a), .1, .36 * sin(a), .12, .2, .12, 'beam') for a in (.8, 2.4, 3.9, 5.5)]; [k.box(.4 * cos(a), .58, .4 * sin(a), .075, .62, .03, 'planks#9a6a44', rot=(0, PI / 2 - a, 0), bevel=.006) for a in [q / 26 * 2 * PI for q in range(26)]]; [k.ring(0, y, 0, .425, .014, IR, segs=30) for y in (.38, .78)]; k.cyl(0, .9, 0, .035, 1.4, IR, segs=12); [k.ring(0, 1.0 + q * .03, 0, .037, .006, IR, segs=12, sides=4) for q in range(18)]; k.cyl(0, .86, 0, .36, .06, 'planks_dark', segs=22); [k.box(0, .92 + q * .09, 0, .6 if q % 2 else .14, .08, .14 if q % 2 else .6, 'beam') for q in range(2)]; k.box(0, 1.14, 0, .2, .1, .2, IR, bevel=.02); k.tube([(-.7, 1.2, 0), (.7, 1.2, 0)], .022, 'planks', 8); k.tube([(0, .24, .5), (0, .22, .66)], .04, 'planks_dark', 8); k.lathe([(0, 0), (.13, 0), (.16, .2), (.15, .2), (.12, .02), (0, .02)], 'planks', 16, at=(0, 0, .75))
press()
def stall(): # separación de cuadra con pesebre
    k = P('cuadra'); [k.box(0, .85, z, .13, 1.7, .13, 'beam', bevel=.02) for z in (-1.0, 1.0)]; [k.box(0, .2 + q * .2, 0, .05, .185, 1.95, 'planks#b08058', bevel=.012) for q in range(6)]; k.box(0, 1.42, 0, .12, .09, 2.1, 'beam', bevel=.02); [k.ball(0, 1.74, z, .08, 'beam') for z in (-1, 1)]; k.tube([(.1, 1.3, .5), (.13, 1.1, .5), (.14, .8, .48), (.1, .62, .5), (.09, .8, .56), (.1, 1.1, .54), (.09, 1.3, .52)], .014, 'cuero#4a2a18', 7, smooth=3); k.ring(.13, .72, .5, .06, .008, IR, 'X')
    with k.at(0, 1.52, -.45): G = [[((.32 - .1 * abs(u)) * math.copysign(min(1, abs(v) * 1.35), v) if abs(v) > 1e-6 else 0, -.02 + .1 * u * u + (.1 if u < -.6 else 0) - .34 * max(0, abs(v) - .3) ** 1.1, u * .3) for v in [q / 10 - 1 for q in range(21)]] for u in [q / 6 - 1 for q in range(13)]]; k.sheet(G, 'cuero#7a4522', both=True, flip=True); k.cyl(0, .1, .24, .025, .1, 'cuero#4a2a18'); k.ball(0, .17, .24, .04, 'cuero#4a2a18'); [k.tube([(x, -.2, 0), (x * 1.05, -.5, 0)], .014, 'cuero#4a2a18', 6) or k.ring(x * 1.05, -.57, 0, .06, .012, IR, 'X', 16) for x in (-.29, .29)]
stall()
def manger(): k = P('pesebre'); [k.box(x, .35, 0, .08, .7, .45, 'beam') for x in (-.75, .75)]; k.box(0, .4, .2, 1.5, .28, .035, 'planks#b08058', rot=(.2, 0, 0)); k.box(0, .4, -.18, 1.5, .28, .035, 'planks#b08058', rot=(-.2, 0, 0)); k.box(0, .27, 0, 1.5, .035, .34, 'planks'); [k.tube([(-.72 + q * .12, 1.15, -.2), (-.72 + q * .12, 1.75, .12)], .012, 'planks', 6) for q in range(13)]; [k.tube([(-.76, y, z), (.76, y, z)], .02, 'planks', 7) for y, z in ((1.15, -.2), (1.75, .12))]; [k.tube([(x, y, z), (x + random.uniform(-.2, .2), y + random.uniform(-.1, .14), z + random.uniform(-.05, .1))], .004, 'farm#d0ae5a', 3) for q in range(190) for x, y, z in [(random.uniform(-.68, .68), *random.choice(((random.uniform(.36, .56), random.uniform(-.14, .14)), (random.uniform(1.25, 1.75), random.uniform(-.2, .0))))) ]]
manger()
def loom():
    k = P('telar'); m = OK_; [k.box(x, .85, z, .09, 1.7, .09, m, bevel=.012) for x in (-.7, .7) for z in (-.55, .55)]; [k.box(x, y, 0, .08, .1, 1.15, m) for x in (-.7, .7) for y in (.3, .82, 1.66)]; [k.box(0, y, z, 1.4, .09, .08, m) for y, z in ((1.66, -.55), (1.66, .55), (.3, -.55))]; [k.cyl(0, y, z, .06, 1.36, m, 'X', 14) for y, z in ((.72, .6), (.86, -.6))]
    k.sheet([[(-.5 + 1.0 * j / 10, .79 + .1 * i / 6, .6 - .5 * i / 6) for j in range(11)] for i in range(7)], 'rug', both=True, flip=True); [k.tube([(-.5 + q * .025, .9, .1), (-.5 + q * .025, .92, -.6)], .0016, 'canvas#e8dcc0', 3) for q in range(41)]; [(k.box(0, 1.2, z, 1.1, .03, .02, m), k.box(0, .72, z, 1.1, .03, .02, m), [k.tube([(-.5 + q * .05, 1.2, z), (-.5 + q * .05, .72, z)], .002, 'canvas', 3) for q in range(21)]) for z in (-.05, -.15)]; k.box(0, 1.02, .1, 1.12, .05, .03, m); k.box(0, .82, .1, 1.12, .04, .03, m); [k.box(x, 1.2, .1, .04, .95, .03, m) for x in (-.58, .58)]; k.box(0, .5, 1.0, 1.0, .04, .28, m, bevel=.01); [k.box(x, .25, 1.0, .05, .5, .26, m) for x in (-.42, .42)]; [k.box(x, .1, .2, .08, .02, .7, m) for x in (-.15, .05, .25)]
loom()
def anvil(): k = P('yunque'); k.cyl(0, .26, 0, .24, .52, 'log_side', segs=16, r2=.22); k.cyl(0, .521, 0, .215, .004, 'log_end', segs=16); k.box(0, .56, 0, .24, .06, .2, IR, bevel=.015); k.box(0, .64, 0, .12, .12, .11, IR, bevel=.02); k.box(.02, .73, 0, .36, .09, .13, 'iron#5a5a5c', bevel=.012); k.lathe([(.055, 0), (.045, .1), (.02, .2), (0, .22)], 'iron#5a5a5c', 12, 'X', at=(.2, .735, 0), rot=(0, 0, 0)); k.box(-.05, .79, .02, .3, .02, .03, 'planks', rot=(0, .4, 0)); k.box(.08, .8, -.03, .06, .06, .1, IR, rot=(0, .4, 0), bevel=.01)
anvil()
def forge():
    k = P('fragua'); k.box(0, .4, 0, 1.4, .8, .9, 'stone', bevel=.03); [k.box(x, .86, 0, .16, .14, .9, 'stone', bevel=.03) for x in (-.62, .62)]; k.box(0, .86, -.38, 1.1, .14, .14, 'stone', bevel=.03); [k.soft(random.uniform(-.4, .4), .84, random.uniform(-.25, .35), .1, .08, .1, 'liso#1c1816', .7, 8, 5) for q in range(40)]; [k.soft(random.uniform(-.16, .16), .88, random.uniform(-.12, .16), .08, .06, .08, 'llama#ff7a3a', .7, 8, 5) for q in range(14)]
    G = [[(sx * w, y, -.45 + d * dz) for sx, dz in ((-1, 0), (-1, 1), (1, 1), (1, 0), (-1, 0))] for y, w, d in ((1.5, .66, .9), (1.95, .3, .42), (2.6, .2, .3))]; k.sheet(G, IR, both=True); G2 = [[((.02 + .3 * t) * cos(-j / 14 * 6.283) * 1.0, 0, 0) for j in range(15)] for t in (0, 1)]
    k.box(1.05, .75, -.1, .5, .05, .34, 'planks_dark', rot=(0, 0, .15)); k.box(1.05, 1.0, -.1, .5, .05, .34, 'planks_dark', rot=(0, 0, -.1)); [k.box(1.06, .8 + q * .045, -.1, .4 + .03 * (q % 2), .035, .28 + .03 * (q % 2), 'cuero#4a2a18', bevel=.01) for q in range(4)]; k.tube([(.82, .82, -.1), (.68, .82, -.1)], .03, IR, 8)
forge()
def desk():
    k = P('escritorio_persiana'); W, D = 1.25, .72; m = OK_
    for x in (-.42, .42): k.box(x, .37, 0, .4, .7, D - .06, m, bevel=.008); [k.drawer(x, .15 + q * .18, D / 2 - .025, .36, .16, m) for q in range(4)]
    k.box(0, .74, 0, W, .035, D, m, bevel=.01, grain=0); pr = [(-.36, 0), (.3, 0), (.3, .06), (.2, .22), (.02, .36), (-.12, .4), (-.36, .4)]
    for x in (-W / 2 + .015, W / 2 - .015):
        with k.at(x - .012, .755, 0, ry=-PI / 2): k.prism([(-a, b) for a, b in pr][::-1], .024, m, bevel=.004)
    k.box(0, 1.165, -.24, W, .024, .24, m, bevel=.006); k.box(0, .95, -.35, W, .4, .02, m, bevel=0); [k.box(0, 1.16 - .012 * q - .0016 * q * q, -.1 + q * .022, W - .05, .02, .024, m, rot=(.12 * q * .5, 0, 0), bevel=.005) for q in range(7)]; [k.box(-.5 + q * .2, .92, -.24, .012, .24, .18, m, bevel=0) for q in range(6)]; [k.box(0, y, -.24, 1.02, .012, .18, m, bevel=0) for y in (.86, .98)]; [k.box(-.4 + q * .2, .9 + (q % 2) * .1, -.2, .12, .05, .12, 'canvas#e8dcc0', bevel=0) for q in range(5)]
    k.box(-.08, .762, .1, .3, .004, .22, 'canvas#efe6cf', rot=(0, .15, 0), bevel=0); k.lathe([(0, 0), (.03, 0), (.032, .03), (.018, .045), (.014, .04), (0, .02)], 'vidrio#2a3448', 12, at=(.2, .758, -.02)); k.tube([(.2, .78, -.02), (.26, .92, -.06), (.3, 1.0, -.1)], [.002, .008, .001], 'canvas#f2ecdc', 5, smooth=2); k.books(.32, .5, .758, .02, .16, .2)
desk()
def bell(): k = P('campana'); k.lathe([(0, .16), (.03, .155), (.06, .1), (.085, .02), (.1, 0), (.092, 0), (.07, .04), (.04, .11), (0, .13)], BR, 18); k.ball(0, .02, 0, .018, IR); k.tube([(0, .16, 0), (0, .24, 0)], .006, IR, 6)
bell()
def tools(): # tablero de herramientas
    k = P('tablero_herramientas'); k.box(0, .4, -.012, 1.2, .8, .02, 'planks#c09a70', bevel=.004)
    def ham_(x, y, s_): k.box(x, y, .02, .024, .3 * s_, .024, 'planks'); k.box(x, y + .15 * s_, .025, .13 * s_, .045 * s_, .04, IR, bevel=.006)
    ham_(-.48, .5, 1); ham_(-.32, .54, .8); k.prism([(-.18, .32), (.18, .4), (.18, .52), (-.18, .52)], .004, 'iron#8a8a8c'); k.box(-.2, .42, .012, .08, .2, .022, OK_, bevel=.01); [k.cyl(.28 + q * .06, .5, .02, .012, .1, OK_, segs=8) or k.box(.28 + q * .06, .38, .02, .012 + .003 * q, .16, .006, 'iron#8a8a8c', bevel=0) for q in range(4)]; k.ring(-.4, .2, .02, .1, .012, 'canvas#a8906a', 'Z', 18); k.ring(-.4, .2, .035, .085, .012, 'canvas#a8906a', 'Z', 18); [k.tube([(x, .3, .02), (x + .02, .12, .02)], .009, IR, 6) for x in (0, .05)]; k.box(.36, .16, .02, .3, .07, .05, OK_, bevel=.01); [k.box(-.55 + q * .28, .74, .01, .012, .02, .03, IR, bevel=0) for q in range(5)]
tools()
def pupitre():
    k = P('pupitre'); [k.box(x, .36, .02, .035, .7, .42, OK_, bevel=.008) for x in (-.48, .48)]; k.box(0, .735, .0, 1.06, .028, .42, OK_, rot=(.14, 0, 0), bevel=.008, grain=0); k.box(0, .775, -.2, 1.06, .024, .1, OK_, bevel=.006, grain=0); k.box(0, .6, -.02, 1.0, .02, .36, OK_); [k.box(x, .2, .5, .035, .4, .3, OK_, bevel=.008) for x in (-.48, .48)]; k.box(0, .42, .5, 1.06, .03, .3, OK_, bevel=.01, grain=0); k.box(0, .72, .64, 1.06, .16, .022, OK_, rot=(-.12, 0, 0), bevel=.008); [k.box(x, .56, .63, .03, .34, .024, OK_) for x in (-.48, .48)]; [k.box(x, .03, .25, .04, .05, .85, OK_) for x in (-.48, .48)]
    for x in (-.25, .27): k.lathe([(0, 0), (.026, 0), (.028, .03), (.02, .035), (0, .02)], 'loza', 10, at=(x + .16, .787, -.2)); k.box(x, .757, .04, .2, .012, .26, 'liso#23282a', rot=(.14, random.uniform(-.2, .2), 0), bevel=0); k.box(x, .757, .04, .23, .009, .29, 'madera#8a5a34', rot=(.14, 0, 0), bevel=0)
pupitre()
def parcels():
    k = P('paquetes')
    for x, y, z, w, h, d, r in ((-.16, 0, 0, .34, .2, .28, .1), (.2, 0, .02, .28, .26, .24, -.12), (-.13, .2, .01, .26, .13, .2, -.2), (.19, .26, .0, .2, .1, .17, .3)):
        with k.at(x, y + h / 2, z, ry=r): k.box(0, 0, 0, w, h, d, 'canvas#c4a070', bevel=.012); k.box(0, 0, 0, w + .004, h + .004, .008, 'canvas#efe6cf', bevel=0); k.box(0, 0, 0, .008, h + .004, d + .004, 'canvas#efe6cf', bevel=0); k.ball(0, h / 2 + .006, 0, .014, 'canvas#efe6cf', 7, 5); k.box(w * .25, h / 2 + .002, d * .22, .07, .002, .05, 'liso#efe2c4', bevel=0)
parcels()
def map_(): k = P('mapa_isla'); k.box(0, .02, .01, 1.3, .03, .03, NG, bevel=.008); k.box(0, .92, .01, 1.3, .03, .03, NG, bevel=.008); k.box(0, .47, 0, 1.22, .88, .006, 'canvas#e8d8b0', bevel=0); isl = [(.5 * cos(a) * (1 + .12 * sin(a * 3 + 1) + .07 * sin(a * 7)), .47 + .3 * sin(a) * (1 + .1 * sin(a * 4))) for a in [q / 48 * 2 * PI for q in range(48)]]; k.prism(isl, .003, 'liso#a8b088', z0=.003); k.prism([(x * .5 + .1, (y - .47) * .4 + .5) for x, y in isl], .002, 'liso#c9a878', z0=.006); [k.prism([(x - .035, y), (x + .035, y), (x, y + .06)], .002, 'liso#7a6a54', z0=.007) for x, y in ((-.25, .55), (-.18, .58), (-.3, .5), (.2, .4), (.26, .44))]
map_()
print(len(PIECES), 'piezas')
# ── luz de rincón por vértice y exportación ──
obs = []; total = 0
for k in PIECES:
    bvh = BVHTree.FromPolygons([tuple(q) for q in k.v], k.f); N = [V((0, 0, 0)) for _ in k.v]
    for f, n in zip(k.f, k.n):
        for i, q in zip(f, n): N[i] += q
    dirs = [V((cos(a * 2.4) * math.sqrt(1 - ((a + .5) / 12) ** 2), sin(a * 2.4) * math.sqrt(1 - ((a + .5) / 12) ** 2), (a + .5) / 12)) for a in range(12)]; seen = {}
    for i, (p, n) in enumerate(zip(k.v, N)):
        if n.length < 1e-6: continue
        n = n.normalized(); key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if key not in seen:
            q = n.to_track_quat('Z', 'Y'); h = 0
            for d in dirs: w = q @ d; hit = bvh.ray_cast(p + n * .02, w, .45)[3]; h += (1 - hit / .45) if hit is not None else 0
            seen[key] = 1 - .72 * min(1, h / 12 * 1.5)
        a = seen[key]; c = k.vt[i]; k.vt[i] = (c[0] * a, c[1] * a, c[2] * a)
    total += k.tris(); obs.append(k.to_object())
print(total, 'triángulos')
for o in obs:
    o.data.uv_layers.remove(o.data.uv_layers['UV1'])
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
bpy.ops.export_scene.gltf(filepath=OUTF, export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print(round(os.path.getsize(OUTF) / 1e6, 2), 'MB')
