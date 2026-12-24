"""Iron Bay: casas de pisos con tienda, hotel, banco, mercado, fábricas, central eléctrica, cocheras, estación con su nave de hierro y cristal,
tranvía de pantógrafo, postes de la línea aérea, grúa del muelle, gasómetro… Todo a tamaño real y de un tirón.
python3 build_ciudad.py <salida.glb> [solo,estas,piezas]    · ejes del juego; el frente mira a +z y el suelo está en y = 0"""
import sys, os, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
OUTF = sys.argv[1]; ONLY = sys.argv[2].split(',') if len(sys.argv) > 2 else None
UVM.update(ladrillo_rojo=.55, ladrillo_viejo=.5, sillar=.5, losa=.5, plaster=.45, plaster_cream=.45, plaster_white=.45, pizarra=.6, chapa=.5, adoquin=.5, marmol=.5, factoria=.5, wall_stone=.45, oxido=.8, baldosa=.6, azulejo=1.2, shingles=.6)
HECHAS = []
def pieza(fn):
    if not ONLY or fn.__name__ in ONLY: random.seed(fn.__name__); fn(P(fn.__name__))
    return fn
PD = 'plaster_white#f0e2c4'; G = 'window_glow'; IR = 'iron#30343a'; MAD = 'madera'

# ───────────── fachadas ─────────────
# hueco: u centro, y desde, w ancho, h alto, r flecha del arco (0 recto)
def O(u, y, w, h, r=0, **k): return dict(u=u, y=y, w=w, h=h, r=r, **k)
def contorno(o, m=0, n=10):
    a, b, y0, y1 = o['u'] - o['w'] / 2 + m, o['u'] + o['w'] / 2 - m, o['y'] + m, o['y'] + o['h'] - m
    if not o['r']: return [(a, y0), (b, y0), (b, y1), (a, y1)]
    r = o['r']; w = (b - a) / 2; ys = o['y'] + o['h'] - r; R = (w * w + (r - m) ** 2) / (2 * (r - m)) if r - m > .01 else 1e3; c = ys + (r - m) - R; t = math.asin(min(1, w / R)); t = t if r - m <= w + 1e-6 else PI - t
    return [(a, y0), (b, y0)] + [(o['u'] + R * sin(t - 2 * t * i / n), c + R * cos(t - 2 * t * i / n)) for i in range(n + 1)]
def pano(K, L, y0, y1, ops, mat, T=.26, top=None):
    """Paño de muro con sus huecos; los que llegan al suelo son mordiscos del contorno."""
    base = [(-L / 2, y0)]
    for o in sorted((o for o in ops if o['y'] <= y0 + .02), key=lambda o: o['u']): c = contorno({**o, 'y': y0, 'h': o['h'] + o['y'] - y0}); base += [c[0]] + c[2:][::-1] + [c[1]]
    K.prism(base + [(L / 2, y0)] + (top or [(L / 2, y1), (-L / 2, y1)]), T, mat, holes=[contorno(o) for o in ops if o['y'] > y0 + .02], z0=-T)
def moldura(K, L, y, z=0, mat=PD, perfil=((.05, .06), (.12, .1), (.2, .05)), ret=.0, x=0):
    """Cornisa por pasos: (vuelo, alto)"""
    e = random.uniform(0, .007); y += e                                             # que dos cornisas que se cruzan en la esquina no queden en el mismo plano
    for d, h in perfil: d += e; K.box(x, y + h / 2, z + d / 2 - ret / 2, L + d * 2, h, d + ret, mat, bevel=.008); y += h
    return y
def dentellon(K, L, y, z, mat=PD, paso=.24, s=(.11, .13, .1)):
    n = int(L / paso)
    for i in range(n): K.box(-L / 2 + (i + .5) * L / n, y, z + s[2] / 2, s[0], s[1], s[2], mat, bevel=0)
def marco(K, o, fr='madera#efe6d2', cols=2, rows=3, z=-.13, trans=None, vidrio=G, grueso=.055):
    """Carpintería y cristal"""
    K.prism(contorno(o, .02), .008, vidrio, z0=z - .012, back=False, sides=False)
    a, b, y0, y1 = o['u'] - o['w'] / 2, o['u'] + o['w'] / 2, o['y'], o['y'] + o['h']; g = grueso
    if o['r']:
        c = contorno(o); c2 = contorno(o, g); K.prism(c, .06, fr, holes=[c2], z0=z - .03, sides=True)
    else:
        for x in (a + g / 2, b - g / 2): K.box(x, (y0 + y1) / 2, z, g, y1 - y0, .06, fr, bevel=0)
        for y in (y0 + g / 2, y1 - g / 2): K.box(o['u'], y, z, o['w'], g, .06, fr, bevel=0)
    def alto(x):
        if not o['r']: return y1
        c = contorno(o)[2:]; return min(q[1] for q in c if abs(q[0] - x) < o['w'] / 9 + .02)
    for i in range(1, cols): x = a + (b - a) * i / cols; t = alto(x) - .02; K.box(x, (y0 + t) / 2, z, .05 if cols == 2 else .035, t - y0, .05, fr, bevel=0)
    ht = trans or 0; ym = y1 - o['r'] - .02 if o['r'] else y1
    for i in range(1, rows): y = y0 + (ym - y0) * i / rows; K.box(o['u'], y, z, o['w'] - g, .03, .045, fr, bevel=0)
    if o['r']: K.box(o['u'], ym, z, o['w'] - g, .05, .06, fr, bevel=0)
def cerco(K, o, mat=PD, b=.16, d=.07, clave=True, repisa=True, capelo=None):
    """Jambas, dintel o rosca, repisa y clave de piedra"""
    a, c, y0, y1 = o['u'] - o['w'] / 2, o['u'] + o['w'] / 2, o['y'], o['y'] + o['h']
    if b:
        ye = y1 - o['r']
        for x in (a - b / 2, c + b / 2): K.box(x, (y0 + ye) / 2, d / 2 - .02, b, ye - y0, d + .04, mat, bevel=.01)
        if o['r']:
            out = contorno({**o, 'w': o['w'] + 2 * b, 'h': o['h'] + b, 'r': o['r'] + b}, n=12)[2:]; inn = contorno(o, n=12)[2:]
            K.prism(out + inn[::-1], d + .02, mat, z0=-.02, bevel=.008)
        else: K.box(o['u'], y1 + b / 2, d / 2 - .02, o['w'] + 2 * b, b, d + .04, mat, bevel=.01)
        if clave: K.box(o['u'], y1 + b * .55, d * .7, .16, b * 1.35, d * 1.5, mat, bevel=.012)
    if repisa: K.box(o['u'], y0 - .05, .06, o['w'] + 2 * b + .1, .1, .2, mat, bevel=.015)
    if capelo:
        y = y1 + b; K.box(o['u'], y + .05, .1, o['w'] + 2 * b + .16, .1, .24, mat, bevel=.012)
        for q in (-1, 1): K.box(o['u'] + q * (o['w'] / 2 + b * .5), y - .12, .08, .09, .24, .12, mat, bevel=.012)
        if capelo == 'fronton': w = o['w'] / 2 + b + .08; K.prism([(o['u'] - w, y + .1), (o['u'] + w, y + .1), (o['u'], y + .1 + w * .42)], .2, mat, z0=0, bevel=.02)
def balcon(K, u, y, w, d=.62, mat=IR, losa=PD, h=.98):
    """Losa sobre ménsulas y barandilla de forja"""
    K.box(u, y - .07, d / 2, w, .14, d, losa, bevel=.02); K.box(u, y - .17, d / 2 - .06, w - .16, .07, d - .1, losa, bevel=.015)
    for q in (-1, 1): K.prism([(0, 0), (.42, 0), (.3, -.12), (.1, -.3), (0, -.42)], .13, losa, bevel=.012) if False else K.box(u + q * (w / 2 - .22), y - .34, .14, .13, .3, .28, losa, bevel=.03)
    x0, x1, z = u - w / 2 + .05, u + w / 2 - .05, d - .06
    for a, b in (((x0, z), (x1, z)), ((x0, .0), (x0, z)), ((x1, .0), (x1, z))):
        cx, cz, lx, lz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, abs(a[0] - b[0]), abs(a[1] - b[1])
        for yy, t in ((h, .045), (h - .13, .02), (.08, .025)): K.box(cx, y + yy, cz, lx + t, t if yy < h else .03, lz + t, mat, bevel=0)
        n = max(2, round((lx + lz) / .115))
        for i in range(n + 1): K.box(a[0] + (b[0] - a[0]) * i / n, y + .47, a[1] + (b[1] - a[1]) * i / n, .016, .8, .016, mat, bevel=0)
    n = max(1, round((x1 - x0) / .46))
    for i in range(n): K.ring(x0 + (i + .5) * (x1 - x0) / n, y + .46, z, .11, .008, mat, 'Z', 12, 4)
def cadenas(K, W, y0, y1, z=0, mat=PD, b=.34, h=.32, d=.05):
    """Sillares almohadillados en las esquinas"""
    n = int((y1 - y0) / h); h = (y1 - y0) / n
    for q in (-1, 1):
        for i in range(n): w = b if i % 2 else b * .68; K.box(q * (W / 2 - w / 2 + d * .6), y0 + (i + .5) * h, z + d / 2 - .02, w, h - .02, d + .04, mat, bevel=.014)
def balaustrada(K, L, y, z, mat=PD, h=.8, x=0):
    K.box(x, y + .07, z, L, .14, .24, mat, bevel=.015); K.box(x, y + h - .06, z, L, .12, .26, mat, bevel=.02); n = round(L / 2.6); m = max(1, n)
    for i in range(m + 1): K.box(x - L / 2 + L * i / m, y + h / 2, z, .3, h + .06, .3, mat, bevel=.02)
    k = int(L / .24)
    for i in range(k):
        u = -L / 2 + (i + .5) * L / k
        if min(abs(u + L / 2 - L * j / m) for j in range(m + 1)) > .22: K.lathe([(.045, 0), (.05, .04), (.03, .08), (.06, .22), (.028, .42), (.05, .5), (.05, .52)], mat, 7, at=(x + u, y + .14, z))
def chimenea(K, x, y, z, h=1.5, w=.9, d=.5, mat='ladrillo_rojo', pots=3):
    K.box(x, y + h / 2, z, w, h, d, mat, bevel=.01); K.box(x, y + h - .12, z, w + .12, .1, d + .12, 'sillar', bevel=.015); K.box(x, y + h, z, w + .06, .08, d + .06, 'sillar', bevel=.015)
    for i in range(pots): K.lathe([(.1, 0), (.12, .04), (.085, .1), (.1, .44), (.13, .46), (.12, .52), (.09, .52)], 'rooftile', 9, at=(x + (i - (pots - 1) / 2) * w / pots, y + h + .03, z))
def buhardilla(K, x, y, z, w=1.0, h=1.35, prof=1.3, mat=PD, tej='pizarra'):
    """Ventana de mansarda, con su frontón curvo"""
    o = O(x, y + .18, w - .34, h - .5, .22); pano(_At(K, z), w, y, y + h - .12, [{**o, 'u': 0}], mat, T=.16) if False else None
    with K.at(x, 0, z):
        q = O(0, y + .16, w - .36, h - .42, .2); pano(K, w, y, y + h - .1, [q], mat, T=.14); marco(K, q, rows=2, z=-.07); K.box(0, y + .08, .04, w + .1, .1, .16, mat, bevel=.012)
        out = [(w / 2 + .1, y + h - .1)] + [((w / 2 + .1) * cos(a * PI / 8), y + h - .1 + .3 * sin(a * PI / 8)) for a in range(1, 8)] + [(-w / 2 - .1, y + h - .1)]
        K.prism(out[::1], .22, mat, z0=-.12, bevel=.015)
        for q in (-1, 1): K.box(q * (w / 2 - .04), y + (h - .1) / 2, -prof / 2 - .1, .06, h - .1, prof, tej, bevel=0)
        G_ = [[((w / 2 + .06) * cos(a * PI / 8), y + h - .08 + .27 * sin(a * PI / 8), zz) for a in range(9)] for zz in (-.1, -prof - .3)]; K.sheet(G_, 'chapa#8d979c', flip=False, both=True)
def mansarda(K, W, D, y, h=2.5, mete=1.0, tej='pizarra', lados=(1, 1), corona=True, medianera='ladrillo_viejo'):
    """Faldón empinado delante y detrás (y a los lados que se vean) y azotea casi plana"""
    a, b = W / 2 + .1, D / 2 + .1; ia = [a - (mete if s else -.0) for s in lados]; ib = b - mete; f = .3
    def curva(t): return (1 - t) ** 1.6                    # se va poniendo de pie
    N = 5
    for sz in (1, -1): K.sheet([[(-a + (a - ia[0]) * (1 - curva(i / N)), y + h * i / N, sz * (b - mete * (1 - curva(i / N)))), (a - (a - ia[1]) * (1 - curva(i / N)), y + h * i / N, sz * (b - mete * (1 - curva(i / N))))] for i in range(N + 1)], tej, flip=sz < 0)
    for s, l in ((-1, lados[0]), (1, lados[1])):
        i_ = ia[0 if s < 0 else 1]; K.sheet([[(s * (a - (a - i_) * (1 - curva(i / N))), y + h * i / N, z * (b - mete * (1 - curva(i / N)))) for z in (-1, 1)] for i in range(N + 1)], tej, flip=s > 0) if l else K.prism([(-D / 2, y - .4), (D / 2, y - .4)] + [(min(D / 2, b - mete * (1 - curva(i / N))), y + h * i / N) for i in range(N + 1)] + [(0, y + h + .4)] + [(-min(D / 2, b - mete * (1 - curva(i / N))), y + h * i / N) for i in range(N, -1, -1)], .22, medianera, z0=-.22) if False else hastial(K, s, W, D, y, h, b, mete, curva, N, medianera)
    x0, x1 = -ia[0], ia[1]; K.sheet([[(x0, y + h, ib), (x1, y + h, ib)], [(x0, y + h + .35, 0), (x1, y + h + .35, 0)], [(x0, y + h, -ib), (x1, y + h, -ib)]], 'chapa#7e8a90')
    if corona:
        for sz in (1, -1): K.box((x0 + x1) / 2, y + h + .02, sz * ib, x1 - x0 + .1, .14, .16, 'chapa#7e8a90', bevel=.03)
        n = int((x1 - x0) / .34)
        for i in range(n): K.box(x0 + (i + .5) * (x1 - x0) / n, y + h + .19, ib + .02, .02, .22, .02, IR, bevel=0)
        K.box((x0 + x1) / 2, y + h + .26, ib + .02, x1 - x0, .02, .02, IR, bevel=0)
def hastial(K, s, W, D, y, h, b, mete, curva, N, mat):
    L = lambda i: min(D / 2, b - mete * (1 - curva(i / N)))
    with K.at(s * W / 2, 0, 0, ry=s * PI / 2): K.prism([(-D / 2 + .1, y - .5), (D / 2 - .1, y - .5)] + [(L(i), y + h * i / N) for i in range(N + 1)] + [(0, y + h + .4)] + [(-L(i), y + h * i / N) for i in range(N, -1, -1)], .22, mat, z0=-.22)
def azotea(K, W, D, y, mat='losa'): K.box(0, y - .05, 0, W - .2, .1, D - .2, mat, bevel=0)
def tienda(K, W, y1, col, D=10, puerta=0, toldo=None, zoc='sillar', T=.26):
    """Escaparate de madera de lado a lado: pilastras, vitrinas con zócalo, puerta de cristal, friso para el rótulo y cornisa. Devuelve los huecos."""
    dw = 1.05; lunas = []; fr = 'madera' + col; z = D / 2; lim = W / 2 - .38
    if puerta == 0: tramos = [(-lim, -dw / 2 - .22), (dw / 2 + .22, lim)]
    else: tramos = [(-lim, puerta - dw / 2 - .22), (puerta + dw / 2 + .22, lim)]
    tramos = [t for t in tramos if t[1] - t[0] > .8]
    for a, b in tramos: lunas.append(O((a + b) / 2, .8, b - a - .1, y1 - 1.55))
    pu = O(puerta, .18, dw, y1 - .95 - .18 + .25)
    with K.at(0, 0, z):
        pano(K, W, 0, y1, lunas + [pu], fr, T=T)
        for o in lunas:
            marco(K, o, fr=fr, cols=max(1, round(o['w'] / 1.3)), rows=1, z=-.1); K.box(o['u'], o['y'] + o['h'] - .42, -.1, o['w'], .045, .06, fr, bevel=0); K.box(o['u'], o['y'] - .03, .05, o['w'] + .12, .07, .16, fr, bevel=.012)
            n = max(1, round(o['w'] / 1.0))
            for i in range(n): w = o['w'] / n - .12; K.box(o['u'] - o['w'] / 2 + (i + .5) * o['w'] / n, .46, .015, w, .4, .03, fr, bevel=.012); K.box(o['u'] - o['w'] / 2 + (i + .5) * o['w'] / n, .46, .03, w - .16, .24, .025, fr, bevel=.01)
        xs = sorted({-W / 2 + .19, W / 2 - .19, puerta - dw / 2 - .13, puerta + dw / 2 + .13})
        for x in xs:
            w = .3 if abs(x) > W / 2 - .3 else .16; K.box(x, (y1 - .75) / 2 + .1, .05, w, y1 - .95, .1, fr, bevel=.01); K.box(x, .13, .07, w + .06, .26, .15, zoc, bevel=.012); K.box(x, y1 - .82, .08, w + .05, .16, .15, fr, bevel=.02); K.box(x, y1 - .42, .1, w * .8, .5, .2, fr, bevel=.03)
        K.box(0, y1 - .42, .06, W - .5, .5, .06, fr, bevel=.01); K.box(0, y1 - .1, .12, W, .09, .28, fr, bevel=.014); K.box(0, y1 - .02, .16, W + .06, .07, .36, fr, bevel=.014); K.box(0, .1, -.1, W, .2, .25, zoc, bevel=.01)
        K.box(puerta, .1, .16, dw + .5, .16, .5, zoc, bevel=.02)
        # hoja: montantes, luna alta y tablero bajo, tirador
        h = pu['h'] - .55; y0 = .19; zz = -.07
        for q in (-1, 1): K.box(puerta + q * (dw / 2 - .07), y0 + h / 2, zz, .12, h, .05, fr, bevel=0)
        for y, t in ((y0 + .11, .22), (y0 + .85, .14), (y0 + h - .07, .13)): K.box(puerta, y, zz, dw - .2, t, .05, fr, bevel=0)
        K.box(puerta, y0 + .5, zz, dw - .26, .58, .025, fr, bevel=0); K.box(puerta, y0 + h * .68, zz, dw - .26, h * .56, .012, 'vidrio', bevel=0); K.box(puerta + dw / 2 - .1, y0 + 1.0, zz + .07, .03, .3, .03, 'st_brass', bevel=0)
        K.box(puerta, y0 + h + .05, -.08, dw, .08, .1, fr, bevel=0); marco(K, O(puerta, y0 + h + .09, dw, pu['y'] + pu['h'] - y0 - h - .09), fr=fr, cols=1, rows=1, z=-.09)
        if toldo:
            for i, (a, b) in enumerate([(-W / 2 + .3, W / 2 - .3)]):
                n = round((b - a) / .3); yy = y1 - .72; dz = 1.35
                for j in range(n): x0, x1 = a + (b - a) * j / n, a + (b - a) * (j + 1) / n; c = toldo if j % 2 else '#efe6d2'; K.sheet([[(x0, yy, .12), (x1, yy, .12)], [(x0, yy - .3, .72), (x1, yy - .3, .72)], [(x0, yy - .52, dz), (x1, yy - .52, dz)], [(x0, yy - .74, dz + .01), (x1, yy - .74, dz + .01)]], 'canvas' + c, both=True)
                for x in (a + .02, b - .02): K.tube([(x, yy - .95, .06), (x, yy - .52, dz)], .014, IR, 6)
                K.tube([(a, yy - .52, dz), (b, yy - .52, dz)], .018, IR, 6)
    return dict(lunas=lunas, puerta=pu)
def caja(K, W, D, y0, y1, mat, front, back=None, left=None, right=None, T=.26, fmat=None, dibuja=True):
    """Las cuatro paredes de un piso. front…: huecos"""
    for ops, L, t in ((front, W, (0, 0, D / 2, 0)), (back or [], W, (0, 0, -D / 2, PI)), (left or [], D - 2 * T, (-W / 2, 0, 0, -PI / 2)), (right or [], D - 2 * T, (W / 2, 0, 0, PI / 2))):
        if ops is None: continue
        with K.at(t[0], t[1], t[2], ry=t[3]): pano(K, L, y0, y1, ops, (fmat if fmat and t[3] == 0 else mat), T=T)
def ventanas(K, ops, D, W=None, cara='f', **k):
    t = dict(f=(0, 0, D / 2, 0), b=(0, 0, -D / 2, PI), l=(-(W or 0) / 2, 0, 0, -PI / 2), r=((W or 0) / 2, 0, 0, PI / 2))[cara]
    m = {a: k[a] for a in ('fr', 'cols', 'rows', 'z') if a in k}; c = {a: k[a] for a in ('b', 'd', 'clave', 'repisa', 'capelo') if a in k}; mat = k.get('mat', PD)
    with K.at(t[0], t[1], t[2], ry=t[3]):
        for o in ops:
            marco(K, o, **m)
            if not k.get('liso'): cerco(K, o, mat=mat, **c)
            else: K.box(o['u'], o['y'] - .04, .05, o['w'] + .16, .08, .16, mat, bevel=.01); K.box(o['u'], o['y'] + o['h'] + .09, .015, o['w'] + .3, .18, .06, mat, bevel=.01) if not o['r'] else cerco(K, o, mat=mat, b=.12, d=.03, clave=False, repisa=False)
def contras(K, o, col, z=0):
    for q in (-1, 1):
        x = o['u'] + q * (o['w'] / 2 + o['w'] / 4 + .02); w = o['w'] / 2 - .02
        for a in (-1, 1): K.box(x + a * (w / 2 - .035), o['y'] + o['h'] / 2, z + .05, .07, o['h'], .04, col, bevel=0)
        for y in (.05, .5, .95): K.box(x, o['y'] + o['h'] * y, z + .05, w - .1, .08, .04, col, bevel=0)
        n = int(o['h'] / .085)
        for i in range(n): K.box(x, o['y'] + (i + .5) * o['h'] / n, z + .048, w - .12, .055, .012, col, rot=(.5, 0, 0), bevel=0)
def bajante(K, x, z, y1): K.tube([(x, .05, z + .09), (x, y1, z + .09)], .05, 'chapa#5d676c', 8); [K.box(x, y, z + .06, .16, .04, .14, IR, bevel=0) for y in (1.2, 3.6, 6)]
fila = lambda n, W, y, w, h, r=0, m=0: [O(-W / 2 + (i + .5) * W / n, y, w, h, r) for i in range(n)]

# ───────────── casas de pisos ───────────── (planta baja de 3,3 m; primero desde 3,6; segundo desde 6,7)
B, F1, F2, F3 = 3.4, 3.62, 6.72, 9.7
@pieza
def piso_ladrillo(K, W=10, D=10):
    t = tienda(K, W, B, '#4c7a5e', D, puerta=0, toldo='#3f6b50'); M = 'ladrillo_rojo'
    a, b = fila(3, W, F1 + .62, 1.15, 1.95, .16), fila(3, W, F2 + .55, 1.1, 1.75, .16)
    caja(K, W, D, 0, B, M, None or [O(0, 0, .01, .01)][:0] if False else [], fila(3, W, .95, 1, 1.7), dibuja=False) if False else None
    for ry, z, L, ops in ((PI, -D / 2, W, fila(3, W, 1, 1, 1.7)), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    bk = fila(3, W, F1 + .7, 1, 1.7); bk2 = fila(3, W, F2 + .6, 1, 1.6)
    caja(K, W, D, B, F2 - .08, M, a, bk); caja(K, W, D, F2 - .08, 9.35, M, b, bk2)
    ventanas(K, a, D, capelo='recto', rows=3); ventanas(K, b, D, rows=3, clave=True); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in (fila(3, W, 1, 1, 1.7), bk, bk2)]
    for y in (F2 - .1, F1 - .02): moldura(K, W, y, D / 2, perfil=((.05, .08), (.09, .08)))
    with K.at(0, 0, D / 2): cadenas(K, W, F1 + .16, 9.0)
    dentellon(K, W, 9.12, D / 2); y = moldura(K, W, 9.2, D / 2, perfil=((.14, .08), (.3, .12), (.4, .08))); mansarda(K, W, D, y - .02, lados=(0, 0))
    for x in (-3.2, 0, 3.2): buhardilla(K, x, y + .1, D / 2 - .28)
    for x in (-W / 2 + .35, W / 2 - .35): chimenea(K, x, y + 1.4, -1, 2.2, w=.6, d=1.3)
    bajante(K, W / 2 - .2, D / 2, 9.1)
@pieza
def piso_crema(K, W=10, D=10):
    M = 'plaster_cream'; tienda(K, W, B, '#8a3a34', D, puerta=-3.6)
    a, b, c = fila(3, W, F1 + .1, 1.15, 2.45), fila(3, W, F2 + .1, 1.1, 2.25), fila(3, W, F3 + .35, 1.0, 1.45)
    bk = [fila(3, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7, F3 + .4)]
    for ry, z, L, ops in ((PI, -D / 2, W, bk[0]), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    caja(K, W, D, B, F2 - .06, M, a, bk[1]); caja(K, W, D, F2 - .06, F3 - .02, M, b, bk[2]); caja(K, W, D, F3 - .02, 12.0, M, c, bk[3])
    ventanas(K, a, D, capelo='fronton', repisa=False, rows=4, fr='madera#5e7f72'); ventanas(K, b, D, capelo='recto', repisa=False, rows=4, fr='madera#5e7f72'); ventanas(K, c, D, rows=2, fr='madera#5e7f72'); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    with K.at(0, 0, D / 2):
        balcon(K, 0, F1 + .08, 9.2, .75)
        for o in b: balcon(K, o['u'], F2 + .08, 1.75, .55)
        for x in (-W / 2 + .22, W / 2 - .22): K.box(x, (F1 + 11.4) / 2, .03, .4, 11.4 - F1, .1, 'sillar', bevel=.015)
        for x in (-W / 6, W / 6): K.box(x, F1 + 4.9, .02, .3, 5.6, .06, 'sillar', bevel=.01)
    moldura(K, W, F1 - .2, D / 2, perfil=((.06, .1), (.1, .1))); moldura(K, W, F3 - .12, D / 2, perfil=((.05, .08), (.12, .07)))
    dentellon(K, W, 11.6, D / 2, paso=.3, s=(.14, .16, .14)); y = moldura(K, W, 11.7, D / 2, perfil=((.18, .1), (.36, .12), (.46, .08))); azotea(K, W, D, 12.0); balaustrada(K, W - .1, 12.02, D / 2 - .1)
    for ry, z, L in ((PI, -D / 2 + .13, W), (-PI / 2, -W / 2 + .13, D), (PI / 2, W / 2 - .13, D)):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): K.box(0, 12.35, 0, L, .7, .26, M, bevel=.01); K.box(0, 12.72, 0, L + .04, .06, .32, 'losa', bevel=.01)
    chimenea(K, 3.4, 12, -2, 1.7, mat='ladrillo_viejo'); chimenea(K, -3.6, 12, -3, 1.5, mat='ladrillo_viejo', pots=2); K.box(1.0, 13, -3.2, 2.2, 2.0, 2.4, 'chapa#8d979c', bevel=.02)
@pieza
def piso_alto(K, W=10, D=10):
    M = 'ladrillo_viejo'; tienda(K, W, B, '#2f4a66', D, puerta=3.6, toldo='#2f4a66')
    a, b, c = fila(4, W - .9, F1 + .6, .98, 2.0, .49), fila(4, W - .9, F2 + .55, .98, 1.85, .49), fila(5, W - .9, F3 + .45, .8, 1.55, .4)
    bk = [fila(3, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7, F3 + .4)]
    for ry, z, L, ops in ((PI, -D / 2, W, bk[0]), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    caja(K, W, D, B, F2 - .06, M, a, bk[1]); caja(K, W, D, F2 - .06, F3 - .02, M, b, bk[2]); caja(K, W, D, F3 - .02, 12.6, M, c, bk[3])
    for q in (a, b, c): ventanas(K, q, D, b=.13, d=.05, rows=3, fr='madera#d9cdb0')
    [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    with K.at(0, 0, D / 2):
        for i in range(5): x = -W / 2 + .24 + i * (W - .48) / 4; K.box(x, (F1 + 12.1) / 2, .05, .36, 12.1 - F1, .14, M, bevel=.01); K.box(x, 12.0, .08, .44, .2, .2, 'sillar', bevel=.02)
        for i in range(14): x = -W / 2 + .5 + i * (W - 1) / 13; K.box(x, 12.35, .06, .2, .42, .14, M, bevel=0)
    for y in (F1 - .1, F2 - .1, F3 - .08): moldura(K, W, y, D / 2, perfil=((.09, .09), (.14, .07)))
    y = moldura(K, W, 12.55, D / 2, perfil=((.16, .1), (.3, .12), (.42, .1))); azotea(K, W, D, 12.62)
    with K.at(0, 0, D / 2 - .2): K.box(0, 13.15, 0, W, .7, .3, M, bevel=.01); K.prism([(-1.7, 13.4), (1.7, 13.4), (1.7, 14.0), (.9, 14.35), (0, 14.55), (-.9, 14.35), (-1.7, 14.0)], .34, M, z0=-.17, bevel=.02); K.box(0, 13.52, .02, W + .08, .1, .4, 'sillar', bevel=.015); K.text('1887', .62, .05, 'sillar') if False else None
    with K.at(0, 13.95, D / 2 - .02): K.text('1887', .55, .05, 'sillar#fff4dc')
    for ry, z, L in ((PI, -D / 2 + .13, W), (-PI / 2, -W / 2 + .13, D), (PI / 2, W / 2 - .13, D)):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): K.box(0, 12.9, 0, L, .6, .26, M, bevel=.01); K.box(0, 13.23, 0, L + .04, .06, .32, 'losa', bevel=.01)
    chimenea(K, -3.4, 12.6, -2, 2, mat=M); chimenea(K, 3.6, 12.6, -3, 1.8, mat=M)
    # depósito de agua de duelas en la azotea
    for q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): K.box(.4 + q[0] * .7, 13.2, -2.6 + q[1] * .7, .12, 1.3, .12, 'beam', bevel=.01)
    K.cyl(.4, 14.75, -2.6, 1.05, 1.8, 'planks', segs=20); K.lathe([(1.2, 0), (0, .75)], 'chapa#7e8a90', 20, at=(.4, 15.65, -2.6)); [K.ring(.4, y, -2.6, 1.06, .02, IR, segs=20, sides=5) for y in (14.1, 14.75, 15.4)]
@pieza
def piso_mirador(K, W=10, D=10):
    M = 'plaster#d9a184'; tienda(K, W, B, '#efe2c4', D, puerta=0)
    a, b = [O(q * 3.45, F1 + .1, 1.1, 2.4) for q in (-1, 1)], [O(q * 3.45, F2 + .1, 1.1, 2.2) for q in (-1, 1)]; c = fila(3, W, F3 + .3, 1.0, 1.3)
    bk = [fila(3, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7, F3 + .35)]
    for ry, z, L, ops in ((PI, -D / 2, W, bk[0]), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    hueco = [O(0, F1 + .1, 2.6, 2.5)]; caja(K, W, D, B, F2 - .06, M, a + hueco, bk[1]); caja(K, W, D, F2 - .06, F3 - .02, M, b + [O(0, F2 + .1, 2.6, 2.4)], bk[2]); caja(K, W, D, F3 - .02, 11.7, M, c, bk[3])
    ventanas(K, a, D, repisa=False, rows=4, capelo='recto'); ventanas(K, b, D, repisa=False, rows=4); ventanas(K, c, D, rows=2); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    # mirador acristalado de dos alturas, madera blanca
    fr = 'madera#f6f1e4'
    with K.at(0, 0, D / 2):
        for o in a + b: balcon(K, o['u'], o['y'] - .02, 1.75, .5)
        w, d = 3.0, .95
        K.box(0, F1 - .02, d / 2, w + .1, .2, d + .05, 'sillar', bevel=.03)
        for q in (-1, 1): K.box(q * 1.1, F1 - .34, .3, .2, .5, .6, 'sillar', bevel=.05)
        for f0, f1 in ((F1 + .08, F2 - .02), (F2 - .02, F3 - .1)):
            for (L, x, z, ry, n) in ((w, 0, d, 0, 4), (d, -w / 2, d / 2, -PI / 2, 1), (d, w / 2, d / 2, PI / 2, 1)):
                with K.at(x, 0, z, ry=ry):
                    K.box(0, f0 + .42, -.03, L, .84, .06, fr, bevel=0); K.box(0, f1 - .16, 0, L + .08, .32, .1, fr, bevel=.02); K.box(0, f0 + .84, .02, L + .04, .07, .12, fr, bevel=.01)
                    for i in range(n): K.box(-L / 2 + (i + .5) * L / n, f0 + .44, .005, L / n - .14, .56, .03, fr, bevel=.01); o = O(-L / 2 + (i + .5) * L / n, f0 + .88, L / n - .06, f1 - f0 - 1.2, .14 if n > 1 else 0); marco(K, o, fr=fr, cols=1 if n > 1 else 2, rows=3, z=-.02, grueso=.04)
                    for i in range(n + 1): K.box(-L / 2 + i * L / n, (f0 + f1) / 2, .01, .1, f1 - f0, .1, fr, bevel=.01)
        K.box(0, F3 - .04, d / 2, w + .4, .14, d + .3, fr, bevel=.03); K.sheet([[(-w / 2 - .1, F3 + .02, d + .1), (w / 2 + .1, F3 + .02, d + .1)], [(-w / 2 + .3, F3 + .3, 0), (w / 2 - .3, F3 + .3, 0)]], 'chapa#8d979c', both=True)
    moldura(K, W, F1 - .2, D / 2, perfil=((.06, .1), (.1, .1))); 
    with K.at(0, 0, D / 2): cadenas(K, W, F1, 11.2, b=.42)
    y = moldura(K, W, 11.3, D / 2, perfil=((.1, .1), (.26, .12), (.4, .1), (.46, .06)))
    # tejado a dos aguas de teja, con alero
    r = 1.7; N = 6
    for s in (1, -1): K.sheet([[(-W / 2 - .02, 11.68, s * (D / 2 + .3)), (W / 2 + .02, 11.68, s * (D / 2 + .3))], [(-W / 2 - .02, 11.68 + r, 0), (W / 2 + .02, 11.68 + r, 0)]], 'rooftile', flip=s < 0)
    for q in (-1, 1): K.prism([(-D / 2, 11.6), (D / 2, 11.6), (0, 11.6 + r - .02)], .2, M) if False else None
    for q in (-1, 1):
        with K.at(q * W / 2, 0, 0, ry=q * PI / 2): K.prism([(-D / 2, 11.65), (D / 2, 11.65), (0, 11.65 + r)], .2, M, z0=-.2)
    K.tube([(-W / 2, 11.7 + r, 0), (W / 2, 11.7 + r, 0)], .12, 'rooftile', 8); chimenea(K, -3.2, 12.2, -1.6, 2.0, mat=M); chimenea(K, 3.4, 12.2, 1.4, 1.9, mat=M, pots=2)
@pieza
def piso_escalon(K, W=10, D=10):
    M = 'ladrillo_rojo#d8a48a'; tienda(K, W, B, '#6d5a34', D, puerta=-3.6, toldo='#a8762c')
    a, b, c = fila(4, W - .6, F1 + .6, 1.0, 1.95), fila(4, W - .6, F2 + .6, 1.0, 1.8), [O(x, F3 + .3, .95, 1.6, .47) for x in (-1.6, 0, 1.6)]
    bk = [fila(3, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7)]
    for ry, z, L, ops in ((PI, -D / 2, W, bk[0]), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    caja(K, W, D, B, F2 - .06, M, a, bk[1]); caja(K, W, D, F2 - .06, F3 - .1, M, b, bk[2])
    # hastial escalonado
    st = [(W / 2, F3 - .1), (W / 2, F3 + .6), (W / 2 - 1.1, F3 + .6), (W / 2 - 1.1, F3 + 1.6), (W / 2 - 2.2, F3 + 1.6), (W / 2 - 2.2, F3 + 2.6), (W / 2 - 3.3, F3 + 2.6), (W / 2 - 3.3, F3 + 3.6), (.75, F3 + 3.6), (.75, F3 + 4.3)]
    for q, s in ((D / 2, 0), (-D / 2, PI)):
        with K.at(0, 0, q, ry=s):
            K.prism([(-W / 2, F3 - .1)] + st + [(-x, y) for x, y in st[::-1]][:-1], .3, M, holes=[contorno(o) for o in c] if not s else [], z0=-.3)
            for (x0, y0), (x1, y1) in zip(st[1:], st[2:]):
                if y0 == y1:
                    for m in (-1, 1): K.box(m * (x0 + x1) / 2, y0 + .05, -.15, abs(x0 - x1) + .1, .1, .42, 'sillar', bevel=.015)
            K.box(0, F3 + 4.35, -.15, 1.6, .1, .42, 'sillar', bevel=.015); K.ball(0, F3 + 4.6, -.15, .2, 'sillar', 10, 7)
    ventanas(K, a, D, rows=3, b=.14, fr='madera#3d5c4c'); ventanas(K, b, D, rows=3, b=.14, fr='madera#3d5c4c'); ventanas(K, c, D, rows=2, b=.14, fr='madera#3d5c4c'); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    with K.at(0, 0, D / 2):
        for o in a + b: contras(K, o, 'madera#3d5c4c') if False else None
        K.ring(0, F3 + 2.95, .02, .42, .05, 'sillar', 'Z', 20, 6); K.cyl(0, F3 + 2.95, -.02, .4, .05, G, 'Z', 20); K.cyl(0, F3 + 3.95, .3, .035, .7, 'beam', 'Z', 8); K.box(0, F3 + 3.95, .3, .14, .14, .8, 'beam', bevel=.01)
        cadenas(K, W, F1, F3 + .5, b=.36)
    for y in (F1 - .15, F2 - .1, F3 - .1): moldura(K, W, y, D / 2, perfil=((.06, .08), (.1, .07)))
    r = 3.9
    for s in (1, -1): K.sheet([[(s * (W / 2 + .12), F3 - .02, D / 2 - .3), (s * (W / 2 + .12), F3 - .02, -D / 2 + .3)], [(0, F3 + r, D / 2 - .3), (0, F3 + r, -D / 2 + .3)]], 'rooftile', flip=False if s > 0 else True)
    chimenea(K, 2.6, F3 + 1.4, -1.5, 2.6, mat=M); chimenea(K, -2.6, F3 + 1.4, 1, 2.4, mat=M, pots=2)
@pieza
def piso_piedra(K, W=10, D=10):
    M = 'sillar'; tienda(K, W, B, '#3c2f2a', D, puerta=0); X = 'plaster_white#e2d3b8'
    a, b = fila(3, W, F1 + .2, 1.25, 2.35), fila(3, W, F2 + .5, 1.2, 1.85, .3)
    bk = [fila(3, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7)]
    for ry, z, L, ops in ((PI, -D / 2, W, bk[0]), (-PI / 2, -W / 2, D - .52, []), (PI / 2, W / 2, D - .52, [])):
        with K.at(z if ry != PI else 0, 0, z if ry == PI else 0, ry=ry): pano(K, L, 0, B, ops, M)
    caja(K, W, D, B, F2 - .06, M, a, bk[1]); caja(K, W, D, F2 - .06, 9.35, M, b, bk[2])
    ventanas(K, a, D, capelo='fronton', repisa=False, rows=3, mat=X, fr='madera#6a4a34'); ventanas(K, b, D, rows=3, mat=X, fr='madera#6a4a34'); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    with K.at(0, 0, D / 2):
        # columnas adosadas de orden gigante
        for x in (-W / 2 + .36, -W / 6, W / 6, W / 2 - .36): K.box(x, F1 + .22, .14, .52, .44, .34, X, bevel=.02); K.lathe([(.23, 0), (.25, .05), (.2, .1), (.19, 4.6), (.22, 4.66), (.2, 4.72), (.26, 4.9), (.26, 4.96)], X, 14, at=(x, F1 + .44, .12)); K.box(x, F1 + 5.5, .13, .56, .16, .4, X, bevel=.02)
        for o in a: balcon(K, o['u'], F1 + .16, 1.9, .5)
    moldura(K, W, F1 - .2, D / 2, mat=X, perfil=((.08, .1), (.14, .1))); K.box(0, 9.32, D / 2 + .08, W, .3, .3, X, bevel=.01); dentellon(K, W, 9.54, D / 2 + .16, mat=X); y = moldura(K, W, 9.6, D / 2 + .1, mat=X, perfil=((.2, .1), (.36, .12), (.46, .08)), ret=.3)
    mansarda(K, W, D, y - .06, h=2.8, lados=(0, 0))
    for x in (-3.2, 3.2): buhardilla(K, x, y + .1, D / 2 - .26, mat=X)
    # buhardillón del centro, con reloj ciego
    buhardilla(K, 0, y + .05, D / 2 - .22, w=1.7, h=1.9, mat=X)
    for x in (-W / 2 + .35, W / 2 - .35): chimenea(K, x, y + 1.6, -1, 2.3, w=.6, d=1.3, mat='ladrillo_viejo')


# ───────────── edificios grandes ─────────────
@pieza
def hotel(K, W=16, D=11):
    M, X = 'plaster#c9b487', 'plaster_white#f4ead4'; fr = 'madera#4a2e22'
    pu = O(0, .18, 1.5, 2.75, .5); lo = [O(x, .7, 2.0, 2.3, .4) for x in (-6, -3.1, 3.1, 6)]
    y1s = [(F1 + .1, 2.45, 0), (F2 + .1, 2.2, 0)]; fl = [fila(5, W, y, 1.15, h) for y, h, _ in y1s]; c = fila(5, W, F3 + .4, 1.0, 1.5, .5)
    bk = [fila(4, W, y, 1, 1.7) for y in (1, F1 + .7, F2 + .7, F3 + .4)]
    caja(K, W, D, 0, B, M, [pu] + lo, bk[0]); caja(K, W, D, B, F2 - .06, M, fl[0], bk[1]); caja(K, W, D, F2 - .06, F3 - .02, M, fl[1], bk[2]); caja(K, W, D, F3 - .02, 12.0, M, c, bk[3])
    ventanas(K, lo, D, mat=X, rows=2, fr=fr, b=.2); ventanas(K, fl[0], D, mat=X, capelo='recto', repisa=False, rows=4, fr=fr); ventanas(K, fl[1], D, mat=X, repisa=False, rows=4, fr=fr); ventanas(K, c, D, mat=X, rows=2, fr=fr); [ventanas(K, q, D, cara='b', liso=True, rows=3) for q in bk]
    with K.at(0, 0, D / 2):
        for i in range(9): y = .25 + i * .36; K.box(0, y, 0, .01, .01, .01, X, bevel=0)
        for y in (.95, 1.55, 2.15, 2.75): K.box(0, y, .012, .01, .01, .01, X, bevel=0)
        K.box(0, .3, .03, W, .6, .12, X, bevel=.02) if False else [K.box(x, .3, .04, w, .6, .12, X, bevel=.02) for x, w in ((-4.6, 6.8), (4.6, 6.8))]
        for o in fl[1]: balcon(K, o['u'], F2 + .08, 1.8, .55)
        for q in (-1, 1): balcon(K, q * 4.8, F1 + .08, 5.6, .7)
        # marquesina de hierro y cristal sobre la puerta
        K.box(0, 3.42, .95, 3.6, .16, 1.9, IR, bevel=.02); K.sheet([[(-1.8, 3.52, 1.95), (1.8, 3.52, 1.95)], [(-1.8, 3.95, .05), (1.8, 3.95, .05)]], 'vidrio', both=True); n = 24
        for i in range(n): K.box(-1.75 + i * 3.5 / (n - 1), 3.27, 1.92, .07, .16, .02, 'st_brass', bevel=0)
        for q in (-1, 1): K.cyl(q * 1.65, 1.75, 1.75, .06, 3.3, IR, segs=10, bevel=.01); K.lathe([(.14, 0), (.15, .1), (.08, .2), (.07, .5)], IR, 10, at=(q * 1.65, .08, 1.75)); K.tube([(q * 1.7, 3.95, .1), (q * 1.7, 4.3, .06)], .02, IR)
        for q in (-1, 1):                                                          # hojas de la puerta
            for x in (.06, .69): K.box(q * x, 1.33, -.07, .12, 2.3, .06, fr, bevel=0)
            for y, t in ((.3, .22), (1.1, .14), (2.42, .12)): K.box(q * .375, y, -.07, .6, t, .06, fr, bevel=0)
            K.box(q * .375, .72, -.07, .56, .66, .03, fr, bevel=0); K.box(q * .375, 1.76, -.07, .56, 1.24, .012, 'vidrio', bevel=0); K.box(q * .1, 1.25, .0, .035, .34, .035, 'st_brass', bevel=0)
        cerco(K, pu, mat=X, b=.22, repisa=False); K.box(0, .1, .5, 2.6, .16, 1.0, X, bevel=.02); marco(K, O(0, 2.5, 1.5, .43, .36), fr=fr, cols=3, rows=1, z=-.08)
        cadenas(K, W, F1, 11.4, mat=X, b=.45)
    moldura(K, W, F1 - .22, D / 2, mat=X, perfil=((.08, .1), (.14, .1))); moldura(K, W, F3 - .1, D / 2, mat=X, perfil=((.06, .08), (.12, .07)))
    dentellon(K, W, 11.62, D / 2, mat=X); y = moldura(K, W, 11.7, D / 2, mat=X, perfil=((.16, .1), (.34, .12), (.46, .08))); mansarda(K, W, D, y - .05, h=2.6, lados=(0, 0))
    for x in (-6.2, -3.1, 3.1, 6.2): buhardilla(K, x, y + .1, D / 2 - .28, mat=X)
    # torreón central con cúpula de pizarra
    with K.at(0, 0, D / 2 - 1.6):
        K.box(0, y + 1.5, 0, 3.6, 3.0, 3.4, M, bevel=.02); o = [O(x, y + .8, .9, 1.7, .45) for x in (-.75, .75)]
        with K.at(0, 0, 1.7): [marco(K, q, z=.02, rows=2, fr=fr) for q in o]; [cerco(K, q, mat=X, b=.12) for q in o]
        K.box(0, y + 3.08, 0, 4.1, .18, 3.9, X, bevel=.03); K.lathe([(2.45, 0), (2.4, .5), (2.0, 1.5), (1.3, 2.3), (.55, 2.7), (.45, 2.75)], 'pizarra', 16, at=(0, y + 3.15, 0), uv=.6); K.lathe([(.5, 0), (.5, .5), (.62, .55), (.4, .85), (.05, 1.1), (.04, 2.3), (0, 2.3)], 'chapa#8d979c', 12, at=(0, y + 5.85, 0)); K.ball(0, y + 7.4, 0, .13, 'st_brass', 10, 6)
    for x in (-W / 2 + .35, W / 2 - .35): chimenea(K, x, y + 1.6, -1.5, 2.2, w=.6, d=1.3)
@pieza
def banco(K, W=14, D=11):
    M, X = 'sillar#dcd6c8', 'plaster_white#f6efe2'; fr = 'madera#3a2a20'; pu = O(0, .5, 1.7, 3.0)
    lo = [O(x, 1.4, 1.3, 2.6) for x in (-4.6, 4.6)]; a = [O(x, 5.2, 1.25, 1.9) for x in (-4.6, -1.6, 1.6, 4.6)]; bk = [fila(3, W, y, 1, 1.8) for y in (1.4, 5.2)]; sd = [fila(3, D, y, 1.1, 1.9) for y in (1.6, 5.2)]
    caja(K, W, D, 0, 4.4, M, [pu] + lo, bk[0], sd[0], sd[0]); caja(K, W, D, 4.4, 8.0, M, a, bk[1], sd[1], sd[1])
    ventanas(K, lo, D, mat=X, capelo='fronton', rows=3, fr=fr); ventanas(K, a, D, mat=X, rows=2, fr=fr); [ventanas(K, q, D, cara='b', liso=True) for q in bk]; [ventanas(K, q, D, W=W, cara=c, liso=True, rows=3, fr=fr) for q in sd for c in 'lr']
    for z, ry, L in ((D / 2, 0, W), (-D / 2, PI, W)):
        with K.at(0, 0, z, ry=ry): K.box(-W / 4 - .5, .55, .05, W / 2 - 1, 1.1, .14, X, bevel=.02); K.box(W / 4 + .5, .55, .05, W / 2 - 1, 1.1, .14, X, bevel=.02)
    with K.at(0, 0, D / 2):
        # pórtico de cuatro columnas con frontón
        d = 2.0
        for i in range(3): K.box(0, .08 + i * .16, d / 2 + .75 - i * .32, 8.4, .17, d + 1.3 - i * .32 * 0, X, bevel=.015) if False else K.box(0, .08 + i * .16, d / 2 + .5 - i * .16, 8.6 - i * .5, .16, d + 1.0 - i * .32, X, bevel=.015)
        for x in (-3.3, -1.35, 1.35, 3.3): K.box(x, .6, d - .35, .82, .24, .82, X, bevel=.02); K.lathe([(.38, 0), (.4, .06), (.34, .12), (.36, .18), (.31, .26), (.33, 2.4), (.265, 6.05), (.3, 6.1), (.28, 6.16), (.38, 6.34)], X, 20, at=(x, .7, d - .35)); K.box(x, 7.12, d - .35, .8, .17, .8, X, bevel=.02)
        for x in (-3.3, 3.3): K.box(x, 3.9, .06, .6, 6.6, .16, X, bevel=.02)
        K.box(0, 7.5, d / 2 - .1, 7.7, .6, d + .5, X, bevel=.02); K.box(0, 7.88, d / 2 - .05, 8.1, .16, d + .9, X, bevel=.03); K.prism([(-4.1, 7.96), (4.1, 7.96), (0, 9.6)], d + .3, X, z0=0, bevel=.03); K.prism([(-3.3, 8.12), (3.3, 8.12), (0, 9.36)], .04, M, z0=d + .3)
        K.ring(0, 8.55, d + .36, .34, .05, X, 'Z', 20, 6)
        for q in (-1, 1):
            K.box(q * .43, 1.95, -.08, .84, 2.88, .07, fr, bevel=0)
            for j in range(4):
                for v in (-1, 1): K.box(q * .43 + v * .2, .9 + j * .7, -.03, .3, .54, .03, fr, bevel=.01)
            K.ring(q * .14, 1.55, .02, .07, .012, 'st_brass', 'Z', 14, 5)
        cerco(K, pu, mat=X, b=.24, d=.12, repisa=False, capelo='recto')
    moldura(K, W, 4.3, D / 2, mat=X, perfil=((.06, .1), (.12, .1)))
    for ry, z, L in ((0, D / 2, W), (PI, -D / 2, W), (-PI / 2, -W / 2, D), (PI / 2, W / 2, D)):
        with K.at(z if abs(ry) == PI / 2 else 0, 0, 0 if abs(ry) == PI / 2 else z, ry=ry): dentellon(K, L, 7.86, 0, mat=X); y = moldura(K, L, 7.95, 0, mat=X, perfil=((.14, .1), (.3, .12), (.42, .1))); balaustrada(K, L, y, -.1, mat=X)
    azotea(K, W, D, 8.28); K.lathe([(2.6, 0), (2.6, .9), (2.75, 1.0), (2.4, 1.3), (1.9, 2.3), (1.0, 3.0), (.3, 3.2), (.25, 4.2), (0, 4.4)], 'chapa#7fa08c', 28, at=(0, 8.3, -1), uv=.4)
@pieza
def mercado(K, W=26, D=15):
    # nave de hierro abierta por los costados, con lucernario y hastiales de cristal
    H = 4.6; r = 3.6; g = IR.replace('30343a', '35564a'); g = 'iron#3d6656'
    for x in range(7):
        X = -W / 2 + .4 + x * (W - .8) / 6
        for q in (-1, 1): K.box(X, .3, q * (D / 2 - .4), .5, .6, .5, 'sillar', bevel=.03); K.lathe([(.16, 0), (.17, .1), (.11, .2), (.1, .5), (.095, 3.5), (.13, 3.6), (.1, 3.7), (.19, 3.95)], g, 12, at=(X, .6, q * (D / 2 - .4))); K.box(X, H - .1, q * (D / 2 - .4), .34, .2, .34, g, bevel=0)
        for q in (-1, 1): K.tube([(X, H, q * (D / 2 - .4)), (X, H + r, q * 1.6)], .07, g, 6); K.tube([(X, H - 1, q * (D / 2 - .5)), (X, H - .3, q * (D / 2 - 1.2)), (X, H + .35, q * (D / 2 - 1.7))], .035, g, 6, smooth=3)
        K.tube([(X, H, -D / 2 + .4), (X, H, D / 2 - .4)], .03, g, 6); K.tube([(X, H + r, -1.6), (X, H + r, 1.6)], .05, g, 6); [K.tube([(X, H, q), (X, H + r * (D / 2 - .4 - abs(q)) / (D / 2 - 2.0), q)], .022, g, 5) for q in (-4, -2, 2, 4)]
    for q in (-1, 1):
        K.box(0, H, q * (D / 2 - .4), W, .28, .1, g, bevel=.01); n = int(W / .5)
        for i in range(n): K.ring(-W / 2 + (i + .5) * W / n, H - .32, q * (D / 2 - .4), .15, .012, g, 'Z', 10, 4)
        K.sheet([[(-W / 2 - .3, H + .05, q * (D / 2 + .5)), (W / 2 + .3, H + .05, q * (D / 2 + .5))], [(-W / 2 - .3, H + r + .12, q * 1.5), (W / 2 + .3, H + r + .12, q * 1.5)]], 'chapa#8a9498', both=True)
        K.box(0, H + r + .5, q * 1.5, W, .8, .04, 'vidrio', bevel=0); [K.box(-W / 2 + (i + .5) * W / 26, H + r + .5, q * 1.52, .04, .8, .05, g, bevel=0) for i in range(26)]
        K.sheet([[(-W / 2 - .3, H + r + .9, q * 2.1), (W / 2 + .3, H + r + .9, q * 2.1)], [(-W / 2 - .3, H + r + 1.7, 0), (W / 2 + .3, H + r + 1.7, 0)]], 'chapa#8a9498', both=True)
    for q in (-1, 1):
        with K.at(q * (W / 2 - .2), 0, 0, ry=q * PI / 2):
            P = [(-D / 2 + .5, H + .1), (D / 2 - .5, H + .1), (1.6, H + r), (-1.6, H + r)]; K.prism(P, .02, 'vidrio', z0=-.01)
            for i in range(-6, 7): x = i * 1.05; t = H + r if abs(x) < 1.6 else H + r * (D / 2 - .5 - abs(x)) / (D / 2 - 2.1); K.box(x, (H + t) / 2, 0, .05, t - H, .06, g, bevel=0)
            for y in (H + .1, H + 1.3, H + 2.5): w = 2 * (D / 2 - .5 - (y - H) / r * (D / 2 - 2.1)); K.box(0, y, 0, w, .07, .08, g, bevel=0)
            K.box(0, H + r + .2, .04, 7, .8, .08, 'madera#3d6656', bevel=.02)
            with K.at(0, H + r + .02, .09): K.text('MERCADO', .62, .03, 'st_brass', width=6)
    K.box(0, .06, 0, W + .8, .12, D + .8, 'losa', bevel=.02)
    # puestos: mostrador, toldillo y género
    cols = ('#a33c2e', '#3f6b50', '#c08a2e', '#2f4a66')
    for i in range(6):
        for q in (-1, 1):
            x = -W / 2 + 3 + i * (W - 6) / 5; z = q * 3.4
            with K.at(x, .12, z, ry=0 if q > 0 else PI):
                K.box(0, .45, 0, 2.6, .9, .8, 'planks#b89468', bevel=.01); K.box(0, .93, .25, 2.7, .05, 1.25, 'planks', rot=(.22, 0, 0), bevel=.01)
                for u in (-1.25, 1.25): K.box(u, 1.2, -.35, .07, 2.4, .07, 'beam', bevel=0); K.box(u, 1.1, .75, .05, 2.2, .05, 'beam', bevel=0)
                c = cols[(i + (q > 0)) % 4]
                for j in range(9): x0, x1 = -1.4 + j * 2.8 / 9, -1.4 + (j + 1) * 2.8 / 9; K.sheet([[(x0, 2.45, -.5), (x1, 2.45, -.5)], [(x0, 2.2, 1.0), (x1, 2.2, 1.0)], [(x0, 1.98, 1.02), (x1, 1.98, 1.02)]], 'canvas' + (c if j % 2 else '#efe6d2'), both=True)
                for j in range(4):                                                  # cajas de fruta
                    u = -1.0 + j * .67; K.box(u, 1.02, .3, .6, .12, .8, 'planks#caa878', rot=(.22, 0, 0), bevel=0); t = random.choice(('#b8372a', '#d98a2b', '#8fa33a', '#c9b23a', '#6b8f3a', '#7a3f5a'))
                    for a in range(4):
                        for b in range(5): K.ball(u - .2 + a * .135, 1.18 - b * .036, .0 + b * .15, .068, 'liso' + t, 6, 4)
@pieza
def almacen(K, W=16, D=12):
    M = 'ladrillo_viejo'; pu = O(0, .2, 3.0, 3.0, .5); lo = [O(x, 1.3, 1.5, 1.7, .3) for x in (-5.6, 5.6)]; a = [O(x, 5.0, 1.4, 1.7, .3) for x in (-5.6, 5.6)] + [O(0, 4.7, 2.2, 2.3, .3)]; bk = [fila(4, W, y, 1.2, 1.5, .25) for y in (1.4, 5.1)]; sd = [fila(3, D, y, 1.2, 1.5, .25) for y in (1.4, 5.1)]
    caja(K, W, D, 0, 4.3, M, [pu] + lo, bk[0], sd[0], sd[0]); caja(K, W, D, 4.3, 7.4, M, a, bk[1], sd[1], sd[1]); fr = 'iron#5a5f5c'
    for q in (lo, a[:2]): ventanas(K, q, D, mat=M, b=.2, d=.05, cols=3, rows=4, fr=fr)
    [ventanas(K, q, D, cara='b', mat=M, b=.2, d=.05, clave=False, cols=3, rows=3, fr=fr) for q in bk]; [ventanas(K, q, D, W=W, cara=c, mat=M, b=.2, d=.05, clave=False, cols=3, rows=3, fr=fr) for q in sd for c in 'lr']
    r = 3.0
    for q, s in ((D / 2, 0), (-D / 2, PI)):
        with K.at(0, 0, q, ry=s): K.prism([(-W / 2, 7.4), (W / 2, 7.4), (0, 7.4 + r)], .26, M, z0=-.26, holes=[contorno(O(0, 8.1, 1.3, 1.4, .65))] if not s else []); [K.prism([(0, 7.4 + r + .02), (m * (W / 2 + .3), 7.36), (m * (W / 2 + .3), 7.16), (0, 7.4 + r - .2)][::m], .34, 'sillar', z0=-.2, bevel=.015) for m in (1, -1)]
    with K.at(0, 0, D / 2):
        marco(K, O(0, 8.1, 1.3, 1.4, .65), fr=fr, cols=2, rows=2); cerco(K, pu, mat='sillar', b=.3, repisa=False); cerco(K, a[2], mat='sillar', b=.2)
        for i in range(8): K.box(-.96 + i * .275, 5.8, -.1, .262, 2.1, .05, 'planks_dark', bevel=0)
        for y in (5.0, 6.5): K.box(0, y, -.06, 2.1, .14, .04, IR, bevel=0)
        for q in (-1, 1):
            for i in range(5): K.box(q * (.16 + i * .29), 1.65, -.08, .28, 2.9, .06, 'paint_green', bevel=0)
            for y in (.5, 1.6, 2.7): K.box(q * .75, y, -.03, 1.4, .16, .04, IR, bevel=0)
        K.box(0, 9.85, 1.0, .28, .32, 2.6, 'beam', bevel=.02); K.cyl(0, 9.5, 2.0, .2, .1, IR, 'X', 14); K.tube([(0, 9.35, 2.0), (0, 7.0, 2.0)], .02, 'canvas#8a6d45', 6); K.ring(0, 6.86, 2.0, .1, .025, IR, 'Z', 12, 6)
        K.box(0, 4.35, .06, W - .4, .5, .1, 'sillar#e8dcc0', bevel=.015)
    for x in (-1, 1): K.sheet([[(x * (W / 2 + .35), 7.2, D / 2 + .1), (x * (W / 2 + .35), 7.2, -D / 2 - .1)], [(0, 7.4 + r + .06, D / 2 + .1), (0, 7.4 + r + .06, -D / 2 - .1)]], 'pizarra', flip=x < 0)
    K.box(0, .1, D / 2 + .5, 4.4, .16, 1.0, 'sillar', bevel=.02)
@pieza
def fabrica(K, W=32, D=14):
    # hilatura de tres pisos, ventanales de hierro, torre de escalera y naves en diente de sierra detrás
    M = 'ladrillo_rojo#e0c8b8'; X = 'ladrillo_viejo'; fr = 'iron#6a706c'; pu = O(-10, .2, 2.6, 3.0, .5); ys = (1.1, 5.1, 9.1); n = 9
    lo = [O(-W / 2 + 1.9 + i * (W - 3.8) / 8, 1.1, 2.3, 2.5, .4) for i in range(n)]; lo = [o for o in lo if abs(o['u'] + 10) > 2.6]; a = [[O(-W / 2 + 1.9 + i * (W - 3.8) / 8, y, 2.3, 2.5, .4) for i in range(n)] for y in ys[1:]]; sd = [fila(3, D, y, 2.2, 2.4, .4) for y in ys]
    caja(K, W, D, 0, 4.2, M, [pu] + lo, lo and [O(-o['u'], o['y'], o['w'], o['h'], o['r']) for o in lo], sd[0], sd[0], T=.34); caja(K, W, D, 4.2, 8.2, M, a[0], a[0], sd[1], sd[1], T=.34); caja(K, W, D, 8.2, 12.4, M, a[1], a[1], sd[2], sd[2], T=.34)
    for q in [lo] + a: ventanas(K, q, D, mat=X, b=.22, d=.05, clave=False, cols=4, rows=5, fr=fr)
    for q in ([O(-o['u'], o['y'], o['w'], o['h'], o['r']) for o in lo], a[0], a[1]): ventanas(K, q, D, cara='b', mat=X, b=.22, d=.05, clave=False, cols=3, rows=4, fr=fr)
    [ventanas(K, q, D, W=W, cara=c, mat=X, b=.22, d=.05, clave=False, cols=3, rows=4, fr=fr) for q in sd for c in 'lr']
    for z, ry, L, m in ((D / 2, 0, W, 10), (-D / 2, PI, W, 10), (-W / 2, -PI / 2, D, 4), (W / 2, PI / 2, D, 4)):
        with K.at(z if abs(ry) == PI / 2 else 0, 0, 0 if abs(ry) == PI / 2 else z, ry=ry):
            for i in range(m): x = -L / 2 + .3 + i * (L - .6) / (m - 1) if m == 4 else -L / 2 + .2 + i * (L - .4) / (m - 1); K.box(x, 6.1, .1, .6 if m == 10 else .5, 12.2, .26, M, bevel=.015) if not (ry == 0 and abs(x + 10) < 1.7) else K.box(x, 8.2, .1, .6, 8, .26, M, bevel=.015)
            for y in (4.1, 8.1): moldura(K, L, y, 0, mat=X, perfil=((.1, .1), (.16, .08)))
            for i in range(int(L / .45)): K.box(-L / 2 + (i + .5) * .45, 12.1, .12, .22, .34, .24, M, bevel=0)
            moldura(K, L, 12.3, 0, mat='sillar', perfil=((.26, .14), (.38, .12))); K.box(0, 12.95, -.15, L, .8, .3, M, bevel=.01); K.box(0, 13.38, -.15, L + .1, .1, .42, 'sillar', bevel=.015)
    K.box(0, 12.5, 0, W - .4, .1, D - .4, 'chapa#6f7a7f', bevel=0)
    with K.at(-10, 0, D / 2):                                                       # torre del reloj y del depósito
        K.box(0, 15.0, -1.8, 4.4, 5.6, 4.2, M, bevel=.02); K.box(0, 17.95, -1.8, 5.0, .3, 4.8, 'sillar', bevel=.03); K.lathe([(3.2, 0), (.2, 3.0), (0, 3.0)], 'pizarra', 4, at=(0, 18.1, -1.8), rot=(0, PI / 4, 0)); K.tube([(0, 21, -1.8), (0, 22.6, -1.8)], .04, IR); K.box(0, 22.2, -1.8, 1.0, .1, .04, IR, bevel=0)
        K.cyl(0, 15.6, .36, 1.05, .12, 'loza', 'Z', 28); K.ring(0, 15.6, .42, 1.08, .09, 'sillar', 'Z', 28, 8); [K.box(.82 * sin(i * PI / 6), 15.6 + .82 * cos(i * PI / 6), .44, .06, .18, .03, IR, rot=(0, 0, -i * PI / 6), bevel=0) for i in range(12)]; K.box(.2, 15.75, .46, .06, .62, .02, IR, rot=(0, 0, -.9), bevel=0); K.box(-.1, 15.9, .47, .045, .85, .02, IR, rot=(0, 0, .25), bevel=0)
        cerco(K, pu | dict(u=0), mat='sillar', b=.32, repisa=False)
        for q in (-1, 1):
            for i in range(5): K.box(q * (.14 + i * .25), 1.62, -.12, .24, 2.85, .06, 'paint_navy', bevel=0)
            for y in (.5, 1.6, 2.6): K.box(q * .64, y, -.07, 1.2, .14, .04, IR, bevel=0)
        K.box(0, .1, .5, 4, .16, 1.1, 'sillar', bevel=.02)
    # naves de tejado en sierra
    for i in range(4):
        z0, z1 = -D / 2 - i * 5.0, -D / 2 - (i + 1) * 5.0; K.sheet([[(-W / 2, 4.6, z1), (W / 2, 4.6, z1)], [(-W / 2, 7.0, z0 - 1.2), (W / 2, 7.0, z0 - 1.2)]], 'chapa#7a858a', flip=True); K.sheet([[(-W / 2, 4.7, z0), (W / 2, 4.7, z0)], [(-W / 2, 7.0, z0 - 1.2), (W / 2, 7.0, z0 - 1.2)]], G, flip=False)
        for j in range(17): x = -W / 2 + j * W / 16; K.tube([(x, 4.7, z0 + .02), (x, 7.02, z0 - 1.18)], .04, fr, 5)
        for q in (-1, 1):
            with K.at(q * W / 2, 0, 0, ry=q * PI / 2): e = -q; K.prism([(e * z0, 0), (e * z1, 0), (e * z1, 4.6), (e * (z0 - 1.2), 7.05), (e * z0, 4.7)][::1 if q > 0 else -1], .3, M, z0=-.3)
    with K.at(0, 0, -D / 2 - 20, ry=PI): pano(K, W, 0, 4.7, [O(x, 1.4, 2.0, 2.2, .3) for x in range(-12, 13, 4)], M, T=.3); [marco(K, O(x, 1.4, 2.0, 2.2, .3), cols=3, rows=4, fr=fr) for x in range(-12, 13, 4)]
@pieza
def chimenea_fabrica(K):
    M = 'ladrillo_rojo#d8b8a4'; K.box(0, 1.6, 0, 3.6, 3.2, 3.6, M, bevel=.03); K.box(0, 3.3, 0, 4.0, .3, 4.0, 'sillar', bevel=.04); K.box(0, .3, 0, 4.0, .6, 4.0, 'sillar', bevel=.04)
    K.lathe([(1.55, 0), (1.5, .4), (1.45, .5), (.92, 25.5), (1.0, 25.7), (1.0, 26.2), (1.22, 26.6), (1.25, 27.3), (1.1, 27.4), (1.12, 27.9), (.8, 27.9), (.78, 26.5)], M, 28, at=(0, 3.4, 0), uv=.5)
    for y in (9, 15, 21, 27): r = 1.45 - (y - 3.9) / 25 * .53; K.ring(0, y, 0, r + .02, .035, IR, segs=26, sides=5)
    for i in range(56): y = 3.8 + i * .45; r = 1.47 - (y - 3.9) / 25 * .53; K.box(0, y, r + .12, .36, .025, .025, IR, bevel=0)
    for q in (-1, 1): K.tube([(q * .19, 3.6, 1.62), (q * .19, 28.8, 1.12)], .016, IR, 5)
@pieza
def central(K, W=20, D=13):
    # casa de máquinas: ventanales de medio punto, linterna corrida y dentro la dínamo
    M = 'ladrillo_viejo#e8d8c8'; X = 'sillar'; fr = 'iron#4d6a5e'; pu = O(0, .2, 3.0, 3.6, 1.5); a = [O(x, 1.6, 2.4, 4.4, 1.2) for x in (-7.6, -4.2, 4.2, 7.6)]; bk = [O(x, 1.6, 2.4, 4.4, 1.2) for x in (-7.6, -4.2, 0, 4.2, 7.6)]; sd = [O(x, 1.6, 2.4, 4.4, 1.2) for x in (-3.6, 0, 3.6)]
    caja(K, W, D, 0, 7.6, M, [pu] + a, bk, sd, sd, T=.34); ventanas(K, a, D, mat=X, b=.24, cols=4, rows=6, fr=fr); ventanas(K, bk, D, cara='b', mat=X, b=.24, cols=4, rows=6, fr=fr); [ventanas(K, sd, D, W=W, cara=c, mat=X, b=.24, cols=4, rows=6, fr=fr) for c in 'lr']
    with K.at(0, 0, D / 2):
        cerco(K, pu, mat=X, b=.34, repisa=False)
        for q in (-1, 1):
            for i in range(5): x = .15 + i * .29; t = 2.3 + math.sqrt(max(0, 1.47 ** 2 - x * x)) - .02; K.box(q * x, .2 + t / 2, -.1, .28, t, .06, 'paint_green', bevel=0)
            for y in (.7, 2.0): K.box(q * .74, y, -.05, 1.4, .16, .04, IR, bevel=0)
        for x in (-9.7, -5.9, -2.3, 2.3, 5.9, 9.7): K.box(x, 3.7, .1, .6, 7.2, .26, M, bevel=.015); K.box(x, 7.3, .14, .7, .2, .34, X, bevel=.02)
        K.prism([(-3.4, 7.5), (3.4, 7.5), (3.4, 8.2), (0, 10.0), (-3.4, 8.2)], .4, M, z0=-.3, bevel=.02); [K.prism([(0, 10.15), (m * 3.6, 8.3), (m * 3.6, 8.08), (0, 9.9)][::m], .5, X, z0=-.34, bevel=.02) for m in (1, -1)]
        K.ring(0, 8.75, .1, .55, .07, X, 'Z', 24, 8); K.prism([(-.12, 9.2), (.16, 9.2), (.04, 8.85), (.22, 8.85), (-.1, 8.3), (.0, 8.68), (-.2, 8.68)][::-1], .06, 'st_brass', z0=.1)
    for ry, z, L in ((0, D / 2, W), (PI, -D / 2, W), (-PI / 2, -W / 2, D), (PI / 2, W / 2, D)):
        with K.at(z if abs(ry) == PI / 2 else 0, 0, 0 if abs(ry) == PI / 2 else z, ry=ry): moldura(K, L, 7.5, 0, mat=X, perfil=((.12, .1), (.26, .12), (.36, .1)))
    r = 2.8
    for s in (1, -1): K.sheet([[(-W / 2 - .2, 7.75, s * (D / 2 + .3)), (W / 2 + .2, 7.75, s * (D / 2 + .3))], [(-W / 2 - .2, 7.75 + r, s * 1.3), (W / 2 + .2, 7.75 + r, s * 1.3)]], 'pizarra', flip=s < 0); K.box(0, 7.75 + r + .5, s * 1.3, W - 3, .9, .05, G, bevel=0); [K.box(-W / 2 + 2 + i * (W - 4) / 16, 7.75 + r + .5, s * 1.33, .06, .9, .06, fr, bevel=0) for i in range(17)]; K.sheet([[(-W / 2 + 1, 7.75 + r + .95, s * 1.8), (W / 2 - 1, 7.75 + r + .95, s * 1.8)], [(-W / 2 + 1, 7.75 + r + 1.6, 0), (W / 2 - 1, 7.75 + r + 1.6, 0)]], 'chapa#7a858a', flip=s < 0)
    K.sheet([[(-W / 2 - .2, 7.75 + r, 1.3), (W / 2 + .2, 7.75 + r, 1.3)], [(-W / 2 - .2, 7.75 + r, -1.3), (W / 2 + .2, 7.75 + r, -1.3)]], 'chapa#7a858a')
    for q in (-1, 1):
        with K.at(q * W / 2, 0, 0, ry=q * PI / 2): K.prism([(-D / 2, 7.6), (D / 2, 7.6), (1.3, 7.72 + r), (-1.3, 7.72 + r)], .3, M, z0=-.3)
    # aisladores y salida de los cables
    for x in (-8, -7.2, -6.4): K.cyl(x, 8.6, D / 2 - .3, .07, 1.2, 'loza', segs=10); [K.cyl(x, 8.3 + i * .22, D / 2 - .3, .14, .05, 'loza', segs=12) for i in range(4)]
@pieza
def cochera(K, W=18, D=20):
    M = 'ladrillo_rojo'; fr = 'iron#4d6a5e'; pus = [O(x, .02, 4.0, 4.9, 1.0) for x in (-4.6, 4.6)]; sd = fila(5, D, 1.4, 2.0, 2.6, .4)
    for z, ry, L, ops in ((D / 2, 0, W, pus), (-D / 2, PI, W, [O(x, 1.4, 2, 2.6, .4) for x in (-5, 0, 5)]), (-W / 2, -PI / 2, D - .6, sd), (W / 2, PI / 2, D - .6, sd)):
        with K.at(z if abs(ry) == PI / 2 else 0, 0, 0 if abs(ry) == PI / 2 else z, ry=ry): pano(K, L, 0, 6.0, ops, M, T=.3); [(marco(K, o, cols=4, rows=5, fr=fr), cerco(K, o, mat='ladrillo_viejo', b=.2, d=.05, clave=False)) for o in ops if o['y'] > 1]; [cerco(K, o, mat='sillar', b=.34, repisa=False) for o in ops if o['y'] < 1]
    r = 2.6
    for q, s in ((D / 2, 0), (-D / 2, PI)):
        with K.at(0, 0, q, ry=s): st = [(W / 2, 6.0), (W / 2, 6.8), (W / 2 - 2.5, 6.8), (W / 2 - 2.5, 7.7), (W / 2 - 5, 7.7), (W / 2 - 5, 8.6), (2, 8.6), (2, 9.4)]; K.prism([(-W / 2, 6.0)] + st + [(-x, y) for x, y in st[::-1]][:-1], .3, M, z0=-.3); [K.box(m * (x0 + x1) / 2, y0 + .05, -.15, abs(x0 - x1) + .1, .1, .42, 'sillar', bevel=.015) for (x0, y0), (x1, y1) in zip(st[1:], st[2:]) if y0 == y1 for m in (-1, 1)]; K.box(0, 9.45, -.15, 4.1, .1, .42, 'sillar', bevel=.015)
    with K.at(0, 7.0, D / 2 + .02): K.box(0, 0, 0, 9, .8, .06, 'madera#1f3d33', bevel=.02); K.text('TRANVÍAS DE IRON BAY', .48, .05, 'st_brass', width=8.6)
    for x in (-1, 1): K.sheet([[(x * (W / 2 + .3), 5.95, D / 2 - .3), (x * (W / 2 + .3), 5.95, -D / 2 + .3)], [(0, 5.95 + r, D / 2 - .3), (0, 5.95 + r, -D / 2 + .3)]], 'pizarra', flip=x < 0, both=True)
    for i in range(6): z = -D / 2 + 1.7 + i * 3.3; [K.tube([(m * (W / 2 - .3), 5.8, z), (0, 5.8 + r - .2, z)], .07, IR, 6) for m in (-1, 1)]; K.tube([(-W / 2 + .3, 5.8, z), (W / 2 - .3, 5.8, z)], .035, IR, 5); K.tube([(0, 5.8, z), (0, 5.6 + r, z)], .03, IR, 5)
    K.box(0, .02, 0, W - .6, .04, D - .4, 'st_cemento', bevel=0)
    for x in (-4.6, 4.6): [K.box(x + q * .72, .045, .2, .07, .03, D, 'iron#a8a8a4', bevel=0) for q in (-1, 1)]
@pieza
def gasometro(K):
    R = 6.5; K.cyl(0, .7, 0, R + .5, 1.4, 'ladrillo_viejo', segs=44); K.ring(0, 1.42, 0, R + .4, .16, 'sillar', segs=44, sides=6); K.lathe([(R, 0), (R, 4.6), (R - .08, 4.7), (R * .6, 5.3), (0, 5.6)], 'oxido#b8a89a', 44, at=(0, 1.3, 0), uv=.35)
    for y in (2.2, 3.6, 5.0): K.ring(0, y, 0, R + .02, .05, 'oxido', segs=44, sides=5)
    n = 12; g = 'iron#4a5a58'
    for i in range(n):
        a = i * 2 * PI / n; x, z = (R + .75) * cos(a), (R + .75) * sin(a); x2, z2 = (R + .75) * cos(a + 2 * PI / n), (R + .75) * sin(a + 2 * PI / n); K.lathe([(.24, 0), (.24, .3), (.14, .5), (.12, 9.4), (.18, 9.5), (.2, 9.8), (.12, 10), (.05, 10.4)], g, 10, at=(x, 1.2, z))
        for y in (4.6, 7.8, 10.6): K.tube([(x, y, z), (x2, y, z2)], .06, g, 5)
        for y in (4.6, 7.8): K.tube([(x, y, z), (x2, y + (3.2 if y < 5 else 2.8), z2)], .02, g, 4); K.tube([(x2, y, z2), (x, y + (3.2 if y < 5 else 2.8), z)], .02, g, 4)
@pieza
def grua(K):
    # grúa de vapor del muelle, giratoria
    g = 'oxido#9aa8a0'; K.box(0, .5, 0, 3.4, .5, 3.4, IR, bevel=.03); [K.cyl(x, .38, z, .38, .2, IR, 'X', 18) for x in (-1.5, 1.5) for z in (-1.2, 1.2)]; K.cyl(0, 1.0, 0, 1.3, .5, IR, segs=24)
    K.box(0, 1.5, -.6, 2.6, .3, 4.6, g, bevel=.03); K.lathe([(.75, 0), (.8, .1), (.8, 2.1), (.6, 2.4), (.25, 2.5), (.22, 3.8), (.3, 3.9), (.28, 4.0), (0, 4.0)], IR, 18, at=(0, 1.6, -2.0)); K.box(0, 3.0, .1, 2.2, 2.7, 1.8, 'paint_green', bevel=.02); K.box(0, 4.45, .0, 2.7, .12, 2.4, 'chapa#6f7a7f', bevel=.02); K.box(0, 3.3, 1.02, 1.5, 1.0, .03, G, bevel=0)
    for q in (-1, 1): K.tube([(q * .9, 1.6, 1.4), (q * .22, 10.6, 9.0)], .11, g, 8); K.tube([(q * 1.0, 1.7, -1.0), (q * .5, 7.0, .6)], .08, g, 6); K.tube([(q * .5, 7.0, .6), (q * .22, 10.6, 9.0)], .035, IR, 5); K.tube([(q * .5, 7.0, .6), (q * 1.0, 1.7, -2.6)], .035, IR, 5)
    for i in range(9): t = (i + .5) / 9; w = .9 + (.22 - .9) * t; y = 1.6 + 9 * t; z = 1.4 + 7.6 * t; K.tube([(-w, y, z), (w, y, z)], .04, g, 5); K.tube([(-w, y, z), (w * .92, y + .95, z + .8)], .025, g, 4) if i < 8 else None
    K.cyl(0, 10.6, 9.0, .36, .14, IR, 'X', 18); K.tube([(0, 10.6, 9.36), (0, 4.2, 9.36)], .02, IR, 5); K.ball(0, 4.1, 9.36, .16, IR, 10, 6); K.ring(0, 3.82, 9.36, .13, .03, IR, 'X', 14, 6)
@pieza
def quiosco(K):
    g = 'madera#2f5a48'; K.cyl(0, .1, 0, 1.6, .2, 'sillar', segs=8); K.lathe([(1.25, 0), (1.25, 2.4)], g, 8, at=(0, .2, 0), crease=10); K.lathe([(1.95, 0), (1.95, .08), (1.2, .5), (.9, 1.1), (.3, 1.6), (.12, 1.75), (.05, 2.3), (0, 2.3)], 'chapa#5e8574', 8, at=(0, 2.62, 0), crease=20)
    for i in range(8):
        a = i * PI / 4 + PI / 8
        with K.at(1.17 * sin(a), 0, 1.17 * cos(a), ry=a): K.box(0, .65, .02, .8, .7, .04, g, bevel=.015); K.box(0, 1.75, .01, .78, 1.15, .02, G if i % 2 else 'canvas#e8d8b0', bevel=0); K.box(0, 1.12, .12, .95, .05, .28, g, bevel=.01); K.box(0, 2.46, .06, .95, .22, .06, 'madera#c9a24a', bevel=.01)
        if i % 2 == 0:
            with K.at(1.17 * sin(a), 0, 1.17 * cos(a), ry=a): [K.box(-.26 + (j % 3) * .26, 1.45 + (j // 3) * .4, .035, .22, .32, .01, 'canvas' + random.choice(('#f0e6cc', '#d8b48a', '#b8c4b0', '#e0a890')), bevel=0) for j in range(6)]
@pieza
def fuente(K):
    X = 'plaster_white#efe6d4'; K.lathe([(4.4, 0), (4.4, .16), (4.0, .16), (4.0, .32), (3.5, .32), (3.5, .85), (3.6, .9), (3.6, 1.0), (3.2, 1.0), (3.2, .45), (0, .45)], X, 40, uv=.5); K.cyl(0, .72, 0, 3.2, .03, 'agua' if False else 'vidrio', segs=40)
    K.lathe([(.7, .4), (.75, .6), (.5, .9), (.38, 1.6), (.5, 1.9), (1.0, 2.1), (1.55, 2.4), (1.6, 2.5), (1.5, 2.52), (.9, 2.3), (.3, 2.35), (.26, 3.0), (.35, 3.1), (.8, 3.4), (.82, 3.48), (.7, 3.45), (.15, 3.4)], X, 26); K.lathe([(.16, 0), (.2, .1), (.12, .3), (.2, .5), (.1, .75), (0, .9)], X, 12, at=(0, 3.4, 0))
@pieza
def asiento(K):
    # banco de fundición y listones
    for q in (-.75, .75): K.tube([(q, 0, .28), (q, .25, .2), (q, .43, .22)], .025, IR, 6, smooth=3); K.tube([(q, 0, -.25), (q, .3, -.16), (q, .5, -.2), (q, .9, -.32)], .025, IR, 6, smooth=3); K.tube([(q, .43, .22), (q, .41, -.18)], .022, IR, 6); K.tube([(q, .66, -.24), (q, .68, .1), (q, .43, .2)], .018, IR, 6, smooth=3)
    for i in range(6): K.box(0, .455, -.16 + i * .078, 1.9, .03, .062, 'madera#8a5a34', bevel=.006)
    for i in range(5): K.box(0, .56 + i * .078, -.19 - i * .026, 1.9, .062, .026, 'madera#8a5a34', rot=(-.32, 0, 0), bevel=.006)
@pieza
def noray(K): K.lathe([(.22, 0), (.24, .06), (.15, .14), (.13, .42), (.24, .5), (.25, .58), (.14, .66), (0, .68)], IR, 14)

# ───────────── tranvía ─────────────
@pieza
def poste(K):
    # columna de fundición con ménsula de volutas y la suspensión del hilo de trabajo a 5,6 m (sale hacia +z)
    g = 'iron#2f4a40'; K.lathe([(.26, 0), (.26, .14), (.2, .2), (.17, .9), (.2, .96), (.13, 1.06), (.1, 1.2), (.075, 5.9), (.11, 5.95), (.09, 6.05), (.06, 6.4), (.1, 6.5), (0, 6.68)], g, 14); [K.box(.17 * sin(a), .55, .17 * cos(a), .05, .5, .05, g, rot=(0, a, 0), bevel=.01) for a in (0, PI / 2, PI, 3 * PI / 2)]
    K.tube([(0, 5.95, 0), (0, 6.12, 3.3)], .035, g, 8); K.tube([(0, 6.5, 0), (0, 6.14, 2.9)], .014, g, 5)
    G_ = [(0, 5.0, .08)] + [(0, 5.0 + .85 * math.sin(t * PI / 2 / 8), .08 + 1.5 * (1 - math.cos(t * PI / 2 / 8))) for t in range(1, 9)]; K.tube(G_, .022, g, 6)
    for (y, z, r) in ((5.62, .34, .2), (5.78, .8, .13), (5.86, 1.15, .09)): K.ring(0, y, z, r, .013, g, 'X', 18, 5)
    K.ball(0, 6.13, 3.34, .05, g, 8, 5); K.tube([(0, 6.1, 3.05), (0, 5.86, 3.05)], .012, IR, 5); K.lathe([(.05, 0), (.07, .04), (.03, .08), (.05, .12), (.02, .16)], 'loza', 9, at=(0, 5.74, 3.05)); K.box(0, 5.67, 3.05, .3, .04, .03, 'st_brass', bevel=0)
@pieza
def tranvia(K):
    """Coche de dos ejes y plataformas abiertas, 8,4 m; mira a +x. El piso queda a 0,82 m. El pantógrafo va aparte."""
    V_, CR, W2 = 'madera#2f6a4c', 'madera#f0e4c4', 1.08; FL = .82; IRG = 'iron#3a3d40'
    # bastidor, ballestas y faldones
    for q in (-1, 1): K.box(0, .62, q * .8, 5.6, .16, .1, IRG, bevel=.01); K.box(0, .5, q * .98, 4.4, .06, .05, IRG, bevel=0); [K.box(x + s * .16, .42, q * .98, .1, .3, .08, IRG, bevel=.01) for x in (-1.1, 1.1) for s in (-1, 1)]; [K.tube([(x - .55, .66, q * .98), (x, .5, q * .98), (x + .55, .66, q * .98)], .03, IRG, 6, smooth=4) for x in (-1.1, 1.1)]
    K.box(0, .74, 0, 8.3, .12, 1.9, IRG, bevel=.01); K.box(0, FL - .02, 0, 8.4, .04, 2.06, 'planks#9a7a54', bevel=0)
    for q in (-1, 1):                                                               # quitapiedras y paragolpes
        K.tube([(q * 4.2, .74, -.8), (q * 4.45, .7, 0), (q * 4.2, .74, .8)], .05, IRG, 8, smooth=5); K.box(q * 4.52, .66, 0, .3, .1, .22, IRG, bevel=.02); K.box(q * 3.95, .28, 0, .04, .3, 1.9, 'planks_dark', bevel=.01); [K.box(q * 3.7, .5, z, .5, .06, .06, IRG, bevel=0) for z in (-.7, .7)]
        for s in (-1, 1): K.box(q * 3.55, .42, s * 1.12, 1.0, .05, .34, 'planks_dark', bevel=.01); [K.box(q * 3.55 + u, .6, s * 1.0, .04, .36, .04, IRG, bevel=0) for u in (-.45, .45)]
    # caja: zócalo, ventanas y testeros con puerta corredera
    L = 5.6
    for s in (-1, 1):
        with K.at(0, 0, s * W2, ry=0 if s > 0 else PI):
            K.box(0, FL + .4, -.03, L, .8, .06, V_, bevel=.01); K.box(0, FL + .4, .01, L - .3, .56, .02, V_, bevel=.01); K.box(0, FL + .4, .024, L - .5, .4, .008, 'madera#c9a24a', bevel=0); K.box(0, FL + .4, .027, L - .54, .36, .008, V_, bevel=0); K.box(0, FL + .83, .01, L + .02, .07, .1, CR, bevel=.01); K.box(0, FL + 1.86, -.02, L, .3, .08, CR, bevel=.01); K.box(0, FL + 2.03, .02, L + .1, .06, .16, V_, bevel=.01)
            for i in range(7): K.box(-L / 2 + .05 + i * (L - .1) / 6, FL + 1.28, -.02, .1, .9, .08, CR, bevel=.008)
            for i in range(6): x = -L / 2 + .05 + (i + .5) * (L - .1) / 6; K.box(x, FL + 1.28, -.03, .8, .86, .01, 'vidrio', bevel=0); K.box(x, FL + 1.6, -.025, .8, .03, .04, CR, bevel=0)
            # banco corrido de listones
            for j in range(5): K.box(0, FL + .44, -.2 - j * .085, L - .5, .03, .07, 'madera#a8703c', bevel=.005)
            for j in range(4): K.box(0, FL + .56 + j * .08, -.1 - .012 * (3 - j), L - .5, .06, .025, 'madera#a8703c', bevel=.005)
            for i in range(5): K.box(-L / 2 + .5 + i * (L - 1) / 4, FL + .21, -.38, .05, .42, .36, 'madera#7a4e2a', bevel=0)
            K.tube([(-L / 2 + .2, FL + 1.82, -.5), (L / 2 - .2, FL + 1.82, -.5)], .016, 'st_brass', 6); [(K.box(-L / 2 + .6 + i * .55, FL + 1.7, -.5, .03, .22, .01, 'cuero#6a4426', bevel=0), K.ring(-L / 2 + .6 + i * .55, FL + 1.53, -.5, .06, .011, 'loza', 'X', 12, 5)) for i in range(9)]
    for q in (-1, 1):
        with K.at(q * L / 2, 0, 0, ry=q * PI / 2):
            for s in (-1, 1): K.box(s * .73, FL + 1.0, 0, .66, 2.0, .06, CR, bevel=.01); K.box(s * .73, FL + 1.3, .005, .42, .8, .065, 'vidrio', bevel=0) if False else None; K.box(s * .4, FL + 1.0, .02, .06, 2.0, .1, V_, bevel=.01)
            K.box(0, FL + 1.93, 0, .9, .14, .06, CR, bevel=.01)
        # testero de la plataforma: chapa curva, faro, freno de manivela y controlador
        N = 7; P0 = [(q * (3.95 + .24 * cos(t * PI / 2 * .9 - 0)), .96 * (t)) for t in [(-1 + 2 * i / N) for i in range(N + 1)]]
        K.sheet([[(x, y, z) for x, z in P0] for y in (FL - .1, FL + .4, FL + .95)], V_, both=True); K.tube([(x, FL + .97, z) for x, z in P0], .03, 'st_brass', 7); K.sheet([[(x + q * .012, y, z * .7) for x, z in P0] for y in (FL + .25, FL + .33)], 'madera#c9a24a', both=True)
        for s in (-1, 1): K.tube([(q * 4.02, FL + .95, s * .94), (q * 4.02, FL + 2.02, s * .94)], .026, 'st_brass', 7); K.tube([(q * 2.98, FL, s * 1.04), (q * 2.98, FL + 2.02, s * 1.04)], .02, 'st_brass', 7); K.tube([(q * 4.0, FL, s * 1.0), (q * 4.0, FL + .95, s * 1.0)], .02, 'st_brass', 7)
        K.lathe([(.05, 0), (.15, .05), (.19, .16), (.2, .2), (.17, .2), (.05, .1)], 'st_brass', 18, 'X', at=(q * 4.18, FL + .62, 0), rot=(0, 0 if q > 0 else PI, 0)); K.cyl(q * 4.37, FL + .62, 0, .165, .01, 'llama', 'X', 18)
        K.box(q * 3.72, FL + .5, -.42, .34, 1.0, .34, IRG, bevel=.03); K.cyl(q * 3.72, FL + 1.03, -.42, .17, .06, 'st_brass', segs=16); K.box(q * 3.72, FL + 1.1, -.36, .04, .04, .3, 'st_brass', bevel=0); K.ball(q * 3.72, FL + 1.16, -.22, .035, 'madera#5a3420', 8, 5)
        K.cyl(q * 3.75, FL + .6, .45, .025, 1.2, IRG, segs=8); K.box(q * 3.75, FL + 1.2, .55, .03, .03, .3, 'st_brass', bevel=0); K.ball(q * 3.75, FL + 1.28, .68, .035, 'st_brass', 8, 5)
        K.box(q * 3.6, FL + 2.18, 0, .6, .24, 1.3, 'madera#1f3d33', bevel=.02)
        with K.at(q * 3.915, FL + 2.18, 0, ry=q * PI / 2): K.text('CIRCULAR', .15, .02, 'loza', width=1.1)
    # techo de lona pintada con linterna
    nx = 10; R_ = lambda x, z: FL + 2.08 + .16 * (1 - (z / 1.2) ** 2)
    K.sheet([[(x, R_(x, z), z) for x in (-4.3, -2.9, 2.9, 4.3)] for z in [1.22 - 2.44 * j / nx for j in range(nx + 1)]], 'canvas#8c9088', both=True); K.sheet([[(x, FL + 2.06, z) for x in (-4.26, 4.26)] for z in (1.18, 0, -1.18)], 'madera#f4ead0', flip=True)
    for s in (-1, 1): K.box(0, R_(0, 1.22) - .03, s * 1.21, 8.6, .1, .05, CR, bevel=.01); K.box(0, FL + 2.36, s * .52, 5.4, .26, .05, CR, bevel=.005); [K.box(-2.4 + i * .6, FL + 2.36, s * .55, .46, .15, .02, G, bevel=0) for i in range(9)]
    K.sheet([[(x, FL + 2.5 + .08 * (1 - (z / .62) ** 2), z) for x in (-2.85, 2.85)] for z in [.62 - 1.24 * j / 6 for j in range(7)]], 'canvas#8c9088', both=True); [K.box(q * 2.72, FL + 2.38, 0, .05, .28, 1.04, CR, bevel=0) for q in (-1, 1)]
    for x in (-1.6, 0, 1.6): K.lathe([(.0, 0), (.09, .02), (.1, .1), (.03, .16), (.03, .24)], 'llama', 10, at=(x, FL + 1.86, 0))
    for q in (-1, 1): K.lathe([(0, 0), (.07, .02), (.08, .08), (.02, .13)], 'llama', 9, at=(q * 3.4, FL + 1.92, 0))
    for z in (-.35, .35): K.box(0, FL + 2.64, z, 2.4, .06, .1, 'madera#5a3a24', bevel=.01)
    with K.at(0, FL + .4, W2 + .035): K.text('IRON BAY', .2, .006, 'st_brass', width=2)
    with K.at(0, FL + .4, -W2 - .035, ry=PI): K.text('IRON BAY', .2, .006, 'st_brass', width=2)
@pieza
def tranvia_rueda(K): K.lathe([(0, -.05), (.14, -.05), (.14, -.03), (.3, -.03), (.3, -.045), (.36, -.045), (.36, .03), (.39, .03), (.385, .055), (.3, .055), (.3, .02), (.1, .02), (.1, .06), (0, .06)], 'iron#6a6a68', 26, 'Z'); [K.box(0, 0, -.02, .62, .06, .03, 'iron#4a4a48', rot=(0, 0, i * PI / 3), bevel=0) for i in range(3)]
@pieza
def pantografo_base(K):
    K.box(0, .05, 0, 1.5, .05, .9, IR, bevel=0) if False else [K.box(0, .05, z, 1.7, .06, .06, IR, bevel=0) for z in (-.42, .42)]; [K.lathe([(.05, 0), (.075, .04), (.04, .08), (.07, .12), (.03, .16)], 'loza', 10, at=(x, -.12, z)) for x in (-.7, .7) for z in (-.42, .42)]
    for x in (-.55, .55): K.cyl(x, .12, 0, .035, .95, IR, 'Z', 10)
    for z in (-.2, .2): K.tube([(-.5, .13, z), (.5, .13, z)], .04, IR, 8)
    K.ring(.18, .13, .2, .055, .012, 'st_brass', 'X', 10, 5)
@pieza
def pantografo_brazo(K):    # un brazo de 1 m a lo largo de +y, en V: se escala y se gira en el juego
    for q in (-1, 1): K.tube([(0, 0, q * .4), (0, 1, q * .3)], .018, IR, 7)
    K.tube([(0, .5, -.35), (0, .5, .35)], .012, IR, 6); K.tube([(0, .08, -.39), (0, .92, .3)], .008, IR, 5); K.tube([(0, .08, .39), (0, .92, -.3)], .008, IR, 5)
@pieza
def pantografo_mesa(K):
    for x in (-.13, .13): K.tube([(x, -.12, -.86), (x, -.02, -.66), (x, 0, -.5), (x, 0, .5), (x, -.02, .66), (x, -.12, .86)], .018, 'st_brass', 8, smooth=4); K.box(x, .02, 0, .05, .02, 1.0, 'st_carbon', bevel=0)
    for z in (-.3, .3): K.box(0, -.02, z, .3, .02, .03, IR, bevel=0)

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'ciudad_estacion.py')).read())
print(len(PIECES), 'piezas', [(k.name, k.tris()) for k in PIECES]); exporta(OUTF, lejos=1.6, dirs_n=10, fuerza=1.2)
