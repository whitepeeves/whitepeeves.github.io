"""Avenida del bosque: 8 casas distintas, calzada de adoquines, aceras, jardines, árboles y mobiliario.

    python3 texgen.py                   # texturas (una vez)
    python3 build_avenue.py --preview   # out/avenue.glb, out/avenue.blend, renders y lista de colisiones
    python3 build_avenue.py --fast      # sin oclusión, solo renders rápidos para iterar

Ejes del juego: x derecha, y arriba, z al frente. Origen en el centro de la calzada, a ras de suelo; la calle
corre a lo largo de z y las casas miran hacia x = 0. Piezas en avenue_kit.py y avenue_props.py.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bl_common
from PIL import Image

FAST, OUT = '--fast' in sys.argv, os.path.join(bl_common.HERE, 'out')
# Copia reducida de las texturas: el peso lo decide aquí cada material y la oclusión conserva su resolución
SMALL = os.path.join(bl_common.HERE, 'tex', 'avenue'); os.makedirs(SMALL, exist_ok=True)
from avenue_kit import TEXTURED
for n in TEXTURED + ['bark_oak', 'bark_birch', 'bark_cherry']:
    s = 1024 if n == 'setts' else 512 if n.startswith(('paint', 'bark', 'log_end')) else 768
    for suf, size in (('albedo', s), ('normal', s), ('mr', s // 2)):
        Image.open(f'{bl_common.HERE}/tex/{n}_{suf}.jpg').resize((size, size), Image.LANCZOS).save(f'{SMALL}/{n}_{suf}.jpg', quality=93)
for n in ('oak', 'birch', 'cherry'): Image.open(f'{bl_common.HERE}/tex/leaves_{n}.png').save(f'{SMALL}/leaves_{n}.png')
bl_common.TEX = SMALL
from avenue_props import *
import numpy as np

random.seed(26); reset()
HL, HR, CURB, SW = 30.0, 3.2, .24, 2.2
SO = HR + CURB + SW                     # 5.64: borde exterior de la acera
CH = .15                                # altura de la acera

GM = {'window_glow': pbr_material('window_glow', color=hexc('#ffcf85'), rough=.2, emissive=hexc('#ffa648'), emissive_strength=1.0)}
LM = {'lamp_glow': pbr_material('lamp_glow', color=hexc('#ffd796'), rough=.25, emissive=hexc('#ffb454'), emissive_strength=2.5)}
glass, lampg = Kit('windowGlass', GM), Kit('lampGlass', LM)
K = Kit('avenue_body', materials(), glass, lampg)
COL = []                                # colisiones: dicts en coordenadas de juego

def game(M):                            # matriz de Blender → (x, z, giro) de juego
    t = M.translation; return t.x, -t.y, math.atan2(M[1][0], M[0][0])
def cbox(name, x, z, hw, hd):
    gx, gz, r = game(K.M @ T(x, 0, z)); COL.append(dict(n=name, x=round(gx, 2), z=round(gz, 2), hw=round(hw, 2), hd=round(hd, 2), rot=round(r, 3)))
def ccirc(name, x, z, r):
    gx, gz, _ = game(K.M @ T(x, 0, z)); COL.append(dict(n=name, x=round(gx, 2), z=round(gz, 2), r=r))
SOLID = dict(lamp=.24, barrel=.33, crate=.36, crate_apples=.36, crate_pears=.36, mailbox=.2, pot=.24)
BOXED = dict(bench=(.88, .34), bicycle=(.85, .2), logpile=(.98, .42), cart=(1.2, .62))
def put(name, x, z, y=0, yaw=0, s=1.0, sx=None):
    K.place(name, x, y, z, yaw, s, sx)
    if name in SOLID: ccirc(name, x, z, round(SOLID[name] * s, 2))
    if name in BOXED:
        with K.at(x, 0, z, yaw): cbox(name, 0, 0, *BOXED[name])

# ═════════════ Casas (locales: fachada en z = D/2 mirando a +z) ═════════════
W_ = lambda x, w, y, h, **k: dict(x=x, w=w, y=y, h=h, kind='w', **k)
D_ = lambda x, w, y, h, **k: dict(x=x, w=w, y=y, h=h, kind='d', **k)

def faces(W, D): return dict(f=(W, (0, 0, D / 2, 0)), b=(W, (0, 0, -D / 2, PI)), r=(D, (W / 2, 0, 0, PI / 2)), l=(D, (-W / 2, 0, 0, -PI / 2)))
def walls(W, D, y0, y1, ops, fn, ridge=None, rise=0):
    """fn(k, ancho, y0, y1, huecos, hastial, cara) por fachada, y luego sus ventanas y puertas."""
    for f, (w, (x, y, z, yaw)) in faces(W, D).items():
        g = rise if ridge and ((f in 'fb') == (ridge == 'z')) else 0; o = ops.get(f, [])
        with K.at(x, y, z, yaw):
            fn(K, w, y0, y1, o, g, f)
            for q in o:
                if q['kind'] == 'x': continue
                if f in 'rl' and q['kind'] == 'w': q.setdefault('box', False)
                a = {k: v for k, v in q.items() if k not in 'xwyh' and k != 'kind'}
                (window if q['kind'] == 'w' else door)(K, q, **a)
def plinth(W, D, h, skip=0): walls(W + .16, D + .16, 0, h, {}, lambda k, w, a, b, o, g, f: rubble(k, w, a, b, o, big=1.2))
def zroof(W, D, *a, **kw):
    with K.at(yaw=PI / 2): return roof(K, D, W / 2, *a, **kw)

def casa_troncos():
    W, D = 7.6, 6.0; plinth(W, D, .42); dk = dict(shutter='paint_green')
    walls(W, D, .42, 3.05, dict(f=[D_(0, 1.05, .42, 2.1, mat='paint_red'), W_(-2.4, 1.25, 1.25, 1.15, **dk), W_(2.4, 1.25, 1.25, 1.15, **dk)], b=[W_(0, 1.3, 1.25, 1.1, box=False)],
          l=[W_(.9, 1.1, 1.25, 1.1, box=False)], r=[W_(0, 1.1, 1.25, 1.1)]), lambda k, w, a, b, o, g, f: logs(k, w, a, b, o, f in 'fb', g), 'x', 2.35)
    roof(K, W, D / 2, 3.05, 2.35, 'shingles', over=.55, side=.5); chimney(K, -W / 2 - .45, -.9, 0, 6.3, .95, .85); cbox('chimenea', -W / 2 - .45, -.9, .5, .45)
    with K.at(0, 0, D / 2 + .1):
        porch(K, 6.6, 1.9, .42, 2.95, 2.5, 'shingles'); steps(K, 0, 1.92, 1.3, .4, 2); put('bench', -2.1, .5, .42); put('barrel', 2.7, .55, .42); put('pot', 1.05, .4, .42); K.place('bush_pot', 1.05, .76, .4)
        for s in (-1, 1): cbox('barandilla', s * 1.95, 1.8, 1.3, .1)
    put('logpile', W / 2 + .75, -1.2, yaw=PI / 2); return W, D, 0

def casa_piedra():
    W, D = 6.6, 7.4; st = dict(lintel='flag', shutter='paint_blue')
    walls(W, D, 0, 3.15, dict(f=[D_(-1.35, 1.1, .32, 2.15, mat='paint_blue', lintel='flag', pane=True), W_(1.35, 1.35, 1.2, 1.3, rows=3, **st), W_(0, 1.0, 3.75, 1.15, **st)],
          r=[W_(1.7, 1.1, 1.2, 1.2, **st), W_(-1.7, 1.1, 1.2, 1.2, **st)], l=[W_(1.5, 1.1, 1.2, 1.2, **st)], b=[W_(0, 1.2, 1.2, 1.2, lintel='flag', box=False)]), lambda k, w, a, b, o, g, f: rubble(k, w, a, b, o, g), 'z', 3.15)
    zroof(W, D, 3.15, 3.15, 'slate', over=.35, side=.3); chimney(K, .9, -2.2, 4.6, 7.3, .95, .75, pots=2)
    with K.at(-1.35, 0, D / 2):
        steps(K, 0, .05, 1.5, .32, 2)
        for s in (-1, 1): K.beam((0, 0, 0), (0, .001, 0), .01, .01, 'iron'); K.box(s * .85, 2.72, .5, .1, .1, 1.0, 'timber_dark', bevel=.016); K.rod((s * .85, 2.2, .06), (s * .85, 2.68, .7), .045, 'timber_dark')
        with K.at(0, 0, .5, yaw=PI / 2): roof(K, 1.1, .95, 2.8, .6, 'slate', over=.12, side=.08, gut=False)
        with K.at(0, 0, 1.0): K.poly([(-.95, 2.8, 0), (.95, 2.8, 0), (0, 3.38, 0)], [(0, 1, 2)], 'timber')
    put('pot', .2, D / 2 + .4); K.place('bush_pot', .2, .36, D / 2 + .4); K.place('ivy', W / 2 - .5, 0, D / 2 + .1, s=1.15); return W, D, -1.35

def posada():
    W, D = 7.8, 6.6; st = dict(lintel='timber_dark', shutter='paint_red')
    walls(W, D, 0, 2.75, dict(f=[D_(0, 1.25, .3, 2.1, mat='timber', pane=True), W_(-2.35, 1.5, 1.1, 1.25, cols=3, **st), W_(2.35, 1.5, 1.1, 1.25, cols=3, **st)], r=[W_(0, 1.2, 1.1, 1.2, **st)], l=[W_(0, 1.2, 1.1, 1.2, **st)], b=[W_(0, 1.2, 1.1, 1.2, box=False)]),
          lambda k, w, a, b, o, g, f: rubble(k, w, a, b, o))
    for s in (-1, 1):
        for i in range(12): K.box(-W / 2 + .2 + i * (W - .4) / 11, 2.82, s * (D / 2 + .05), .16, .2, .62, 'timber_dark', bevel=.02)
    U = W + .5; V = D + .5
    walls(U, V, 2.92, 5.35, dict(f=[W_(x, 1.05, 3.65, 1.25, shutter=None) for x in (-2.7, 0, 2.7)], r=[W_(0, 1.1, 3.65, 1.2)], l=[W_(0, 1.1, 3.65, 1.2)], b=[W_(-1.6, 1.0, 3.65, 1.2, box=False), W_(1.6, 1.0, 3.65, 1.2, box=False)]),
          lambda k, w, a, b, o, g, f: framed(k, w, a, b, o, 'plaster_cream', g), 'x', 2.5)
    K.box(0, 2.9, 0, U - .1, .08, V - .1, 'timber_dark', bevel=0)
    roof(K, U, V / 2, 5.35, 2.5, 'clay', over=.5, side=.4); chimney(K, 2.4, -1.5, 6.6, 9.0, .9, .7, pots=2); hanging_sign(K, -1.2, 2.32, D / 2 + .02, 'POSADA', 'paint_green', 1.15)
    with K.at(0, 0, D / 2): steps(K, 0, .05, 1.8, .3, 2)
    put('barrel', 1.25, D / 2 + .5); put('barrel', -3.45, D / 2 + .5); put('bench', 2.5, D / 2 + .55); return W, D, 0

def granero():
    W, D = 7.0, 7.6; st = dict(shutter='paint_blue'); plinth(W, D, .4)
    walls(W, D, .4, 3.1, dict(f=[D_(1.3, 1.15, .4, 2.15, mat='paint_blue'), W_(-1.4, 1.5, 1.25, 1.2, cols=3, **st), W_(0, 1.1, 3.6, 1.2, **st)], r=[W_(-1.8, 1.1, 1.3, 1.15, **st), W_(1.8, 1.1, 1.3, 1.15, **st)], l=[W_(0, 1.2, 1.3, 1.15, **st)], b=[W_(0, 1.2, 1.3, 1.1, box=False)]),
          lambda k, w, a, b, o, g, f: boards_v(k, w, a, b, o, 'timber_grey', g, .21, 'timber_dark'), 'z', 2.75)
    zroof(W, D, 3.1, 2.75, 'shingles', over=.5, side=.55)
    with K.at(0, 0, D / 2): K.box(0, 5.3, .5, .15, .16, 1.0, 'timber_dark', bevel=.02); K.rod((0, 5.2, .85), (0, 4.85, .85), .012, 'iron'); K.ring(0, 4.78, .85, .06, .014, 'iron', segs=12, tube=5); steps(K, 1.3, .05, 1.5, .38, 2)
    with K.at(W / 2, 0, -.6, yaw=PI / 2): porch(K, 4.4, 1.8, .2, 2.75, 2.2, 'shingles', post='timber_grey', gap=2.0); put('crate', -1.6, .5, .2); put('barrel', 1.6, .55, .2)
    cbox('porche lateral', W / 2 + 1.75, -.6, .1, 2.2); put('crate', -.05, D / 2 + .5, yaw=.2); return W, D, 1.3

def plain(col):
    def f(k, w, a, b, o, g, face):
        core(k, w, a, b, o, col, 0, gable=g); rubble(k, w, a, a + .55, [q for q in o if q['y'] < a + .5], out=.09)
        for s in (-1, 1):
            y, i = a + .55, 0
            while y < b - .1:
                h = min(R(.26, .34), b - y); L = .46 if (i + (face in 'fb')) % 2 else .28; k.box(s * (w / 2 - L / 2 + .02), y + h / 2, -.06, L, h - .02, .2, 'masonry', bevel=.022, show='front'); y += h; i += 1
        if not g: k.box(0, b - .07, .03, w + .1, .14, .14, 'masonry', bevel=.03)
    return f

def casa_ocre():
    W, D = 8.2, 6.2; st = dict(lintel='masonry', shutter='paint_blue', trim='paint_cream')
    walls(W, D, 0, 3.2, dict(f=[D_(0, 1.15, .3, 2.2, mat='paint_blue', lintel='masonry'), W_(-2.6, 1.3, 1.15, 1.35, rows=3, **st), W_(2.6, 1.3, 1.15, 1.35, rows=3, **st)], r=[W_(0, 1.2, 1.2, 1.25, **st)], l=[W_(0, 1.2, 1.2, 1.25, **st)], b=[W_(-1.8, 1.2, 1.2, 1.2, lintel='masonry', box=False), W_(1.8, 1.2, 1.2, 1.2, lintel='masonry', box=False)]), plain('plaster_ochre'), 'x', 2.6)
    roof(K, W, D / 2, 3.2, 2.6, 'clay', over=.45, side=.35)
    for x in (-2.1, 2.1): dormer(K, x, 3.75, D / 2 - .55, 1.5, 1.15, 1.9, 'plaster_ochre', 'clay', .6)
    chimney(K, 0, -.9, 4.9, 6.9, .85, .7)
    with K.at(0, 0, D / 2):
        steps(K, 0, .05, 1.8, .3, 2)
        for s in (-1, 1): put('pot', s * 1.35, .55, s=1.15); K.place('bush_pot', s * 1.35, .42, .55, s=1.2)
    K.place('ivy', -W / 2 + .8, 0, D / 2 + .06, s=.95); return W, D, 0

def panaderia():
    W, D = 6.6, 7.2; st = dict(trim='paint_cream', shutter='paint_cream'); plinth(W, D, .36)
    walls(W, D, .36, 3.35, dict(f=[D_(-2.0, 1.1, .36, 2.2, mat='paint_red', trim='paint_cream', pane=True), W_(1.0, 3.0, 1.0, 1.55, cols=5, trim='paint_cream', box=False), W_(0, 1.1, 3.85, 1.05, box=False, **st)], r=[W_(-1.8, 1.1, 1.3, 1.2, **st), W_(1.8, 1.1, 1.3, 1.2, **st)], l=[W_(0, 1.1, 1.3, 1.2, **st)], b=[W_(0, 1.2, 1.3, 1.1, box=False)]),
          lambda k, w, a, b, o, g, f: boards_h(k, w, a, b, o, 'paint_green', g), 'z', 2.5)
    zroof(W, D, 3.35, 2.5, 'slate', over=.4, side=.4); chimney(K, -1.2, -1.6, 4.6, 6.9, .8, .7)
    with K.at(1.0, 0, D / 2):
        n = 11; w = 3.5 / n                                          # toldo de lona a rayas con faldón ondulado
        for i in range(n):
            x0 = -1.75 + i * w; v = []
            for j in range(5): t = j / 4; v += [(x0, 3.02 - .62 * t - .1 * math.sin(t * PI), .06 + 1.15 * t), (x0 + w, 3.02 - .62 * t - .1 * math.sin(t * PI), .06 + 1.15 * t)]
            K.poly(v, [(2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1) for j in range(4)], 'canvas_a' if i % 2 else 'canvas_b', True)
            K.poly([(x0, 2.4, 1.21), (x0 + w, 2.4, 1.21), (x0 + w, 2.22, 1.23), (x0 + w * .75, 2.17, 1.23), (x0 + w * .25, 2.17, 1.23), (x0, 2.22, 1.23)], [(0, 1, 2, 3, 4, 5)], 'canvas_a' if i % 2 else 'canvas_b')
        K.rod((-1.75, 2.4, 1.2), (1.75, 2.4, 1.2), .018, 'iron')
        for s in (-1.7, 1.7): K.rod((s, 2.2, .03), (s, 2.4, 1.2), .014, 'iron')
        put('crate_apples', -.7, .5); put('crate_pears', 0, .52, yaw=.08); put('crate', .75, .5); K.place('crate_apples', .75, .52, .5, yaw=.12)
    with K.at(0, 0, D / 2 + .05): K.box(.4, 3.32, .03, 3.4, .4, .05, 'timber_dark', bevel=.014); K.text(.4, 3.32, .058, 'PANADERÍA', .29, 'canvas_b'); steps(K, -2.0, .02, 1.5, .34, 2)
    return W, D, -2.0

def casa_blanca():
    W, D = 7.4, 6.4; st = dict(shutter='paint_red'); plinth(W, D, .45)
    walls(W, D, .45, 3.2, dict(f=[D_(-1.2, 1.1, .45, 2.1, mat='paint_red', pane=True), W_(2.1, 1.7, 1.3, 1.2, cols=3, **st)], r=[W_(0, 1.3, 1.3, 1.2, **st)], l=[W_(0, 1.3, 1.3, 1.2, **st)], b=[W_(-1.6, 1.1, 1.3, 1.1, box=False), W_(1.6, 1.1, 1.3, 1.1, box=False)]),
          lambda k, w, a, b, o, g, f: framed(k, w, a, b, o, 'plaster_white', g), 'x', 3.1)
    roof(K, W, D / 2, 3.2, 3.1, 'shingles', over=.5, side=.5); dormer(K, 1.9, 3.95, D / 2 - .5, 1.7, 1.3, 2.0, 'plaster_white', 'shingles', .8)
    chimney(K, W / 2 + .42, .4, 0, 7.4, .9, 1.1); cbox('chimenea', W / 2 + .42, .4, .48, .58)
    with K.at(-1.2, 0, D / 2 + .08): porch(K, 3.2, 1.6, .45, 2.95, 2.5, 'shingles', gap=1.3); steps(K, 0, 1.62, 1.35, .43, 2); put('pot', 1.2, .4, .45, s=.85); K.place('bush_pot', 1.2, .75, .4, s=.85)
    for s in (-1, 1): cbox('barandilla', -1.2 + s * 1.2, D / 2 + 1.58, .42, .1)
    return W, D, -1.2

def correos():
    W, D = 6.8, 6.6; st = dict(trim='paint_cream', shutter='timber_dark')
    walls(W + .1, D + .1, 0, 1.05, dict(f=[dict(x=0, w=1.35, y=0, h=1.1, kind='x')]), lambda k, w, a, b, o, g, f: rubble(k, w, a, b, o))
    walls(W, D, 1.0, 3.2, dict(f=[D_(0, 1.15, .3, 2.2, mat='paint_cream', trim='timber_dark', pane=True), W_(-2.15, 1.2, 1.3, 1.25, **st), W_(2.15, 1.2, 1.3, 1.25, **st), W_(0, 1.0, 3.7, 1.05, **st)], r=[W_(-1.5, 1.1, 1.35, 1.15, **st), W_(1.5, 1.1, 1.35, 1.15, **st)], l=[W_(0, 1.2, 1.35, 1.15, **st)], b=[W_(0, 1.2, 1.35, 1.1, box=False)]),
          lambda k, w, a, b, o, g, f: boards_h(k, w, a, b, o, 'paint_red', g, .19), 'z', 2.45)
    zroof(W, D, 3.2, 2.45, 'clay', over=.45, side=.45); chimney(K, 1.3, -1.8, 4.4, 6.9, .8, .7); hanging_sign(K, 1.15, 2.55, D / 2, 'CORREOS', 'paint_blue', 1.15)
    with K.at(0, 0, D / 2): steps(K, 0, .05, 1.8, .3, 2)
    put('mailbox', -1.15, D / 2 + .55); put('bench', 2.2, D / 2 + .5); return W, D, 0

#          función     lado  z     retranqueo  giro   valla
HOUSES = [(casa_troncos, -1, -22.0, 4.6, .03, 'fence'), (casa_piedra, -1, -7.4, 3.6, -.05, 'wall'), (posada, -1, 7.6, 2.3, .0, None), (granero, -1, 22.3, 4.0, .06, 'fence'),
          (casa_ocre, 1, -21.4, 3.8, -.03, 'hedge'), (panaderia, 1, -6.4, 2.0, .02, None), (casa_blanca, 1, 8.0, 4.4, -.04, 'fence_white'), (correos, 1, 22.4, 3.2, .04, 'wall')]
HEDGE = []
for i, (fn, s, zc, back, tw, kind) in enumerate(HOUSES):
    random.seed(100 + i); yaw = -s * PI / 2 + tw; half = {'casa_piedra': 3.7, 'posada': 3.55, 'granero': 3.8, 'panaderia': 3.6, 'correos': 3.3, 'casa_ocre': 3.1, 'casa_troncos': 3.0, 'casa_blanca': 3.2}[fn.__name__]
    with K.at(s * (SO + back + half), 0, zc, yaw):
        n0 = len(K.bm.faces); W, D, dx = fn(); cbox(fn.__name__, 0, 0, W / 2 + .08, D / 2 + .08)
        gx, gz, _ = game(K.M @ T(dx, 0, D / 2 + (2.7 if fn in (casa_troncos, casa_blanca) else .75)))
        # parterres y arbustos a pie de fachada, libres de puerta y porche
        if back > 3:
            for px in (-W / 2 + .9, W / 2 - .9):
                if abs(px - dx) > 1.4 and fn not in (casa_troncos,): put(random.choice(('bed_a', 'bed_b')), px, D / 2 + .62, s=R(.95, 1.1))
        for sx in (-1, 1): K.place(random.choice(('bush_a', 'bush_b')), sx * (W / 2 + (1.0 if fn is not granero or sx < 0 else 2.7)), 0, D / 2 - R(.2, .7), yaw=R(0, 6), s=R(.9, 1.3))
        K.place('bush_a', R(-2, 2), 0, -D / 2 - .8, yaw=R(0, 6), s=1.2)
        print(f'{fn.__name__:14s} caras {len(K.bm.faces) - n0}', flush=True)
    # camino de losas irregulares entre la acera y la puerta
    n = max(2, round((abs(gx) - SO) / .52))
    for j in range(n):
        t = (j + .5) / n; x = s * SO + (gx - s * SO) * t
        for q in (-.33, .33): K.box(x + R(-.03, .03), .012, zc + (gz - zc) * 1 + q + R(-.04, .04), R(.42, .5), .06, R(.52, .62), 'flag', ry=R(-.15, .15), bevel=.02, show='top')
    # cierre del jardín, con paso frente a la puerta
    fx = s * (SO + .22)
    for a, b in ((zc - 5.6, gz - .75), (gz + .75, zc + 5.6)):
        L = b - a
        if not kind or L < .8: continue
        with K.at(fx, 0, (a + b) / 2, yaw=-s * PI / 2):
            cbox('valla' if 'fence' in kind else 'muro' if kind == 'wall' else 'seto', 0, 0, L / 2, .1 if 'fence' in kind else .2 if kind == 'wall' else .32)
            if 'fence' in kind:
                m = max(1, round(L / 1.5))
                for j in range(m): K.place(kind, -L / 2 + (j + .5) * L / m, 0, 0, sx=L / m / 1.5)
                K.box(L / 2, .52, -.02, .11, 1.1, .11, 'timber_dark', bevel=.016)
            elif kind == 'wall':
                with K.at(0, 0, .18): rubble(K, L, 0, .62, [])
                with K.at(0, 0, -.18, yaw=PI): rubble(K, L, 0, .62, [], big=1.35)
                m = round(L / .6)
                for j in range(m): K.box(-L / 2 + (j + .5) * L / m, .67, 0, L / m - .015, .1, .48, 'flag', ry=R(-.03, .03), bevel=.022)
                for e in (-1, 1): K.box(e * L / 2, .45, 0, .46, .9, .46, 'masonry', bevel=.035); K.box(e * L / 2, .94, 0, .56, .1, .56, 'flag', bevel=.025)
            else:
                m = round(L / .62)
                for j in range(m): K.place('hedge', -L / 2 + (j + .5) * L / m, 0, 0, yaw=random.choice((0, PI)), s=R(.95, 1.06))

# ═════════════ Calle ═════════════
random.seed(77); n, m = 10, 80; vs, uv, fs = [], [], []
for j in range(m + 1):
    for i in range(n + 1):
        x = -HR + 2 * HR * i / n; z = HL - 2 * HL * j / m; vs.append((x, .05 * (1 - (x / HR) ** 2) + .006 * math.sin(z * 1.3 + x * 2) * (abs(x) < HR - .1), z)); uv.append((x * .83, z * .83))
for j in range(m):
    for i in range(n): a = j * (n + 1) + i; fs.append((a, a + 1, a + n + 2, a + n + 1))
K.poly(vs, fs, 'setts', True, uv)
for s in (-1, 1):
    K.box(s * (HR + CURB / 2 + SW / 2 + .04), -.09, 0, CURB + SW - .1, .34, 2 * HL - .1, 'soil', bevel=0)
    z = -HL
    while z < HL - .05:                                             # bordillo de sillares gastados
        l = min(R(.7, 1.15), HL - z); l = HL - z if HL - z - l < .4 else l
        K.box(s * (HR + CURB / 2) + R(-.012, .012), CH / 2 - .06 + R(-.012, .006), z + l / 2, CURB, CH + .12, l - .014, 'masonry', ry=R(-.012, .012), rz=R(-.03, .03), bevel=.032, show='top'); z += l
    z = -HL
    while z < HL - .05:                                             # rígola: hilera de adoquines en relieve
        l = min(R(.26, .42), HL - z); K.box(s * (HR - .11) + R(-.008, .008), -.03 + R(-.008, .008), z + l / 2, .2, .1, l - .018, 'masonry', bevel=.026, show='top'); z += l
    z = -HL
    while z < HL - .05:                                             # losas de acera, algunas hundidas o partidas
        l = min(R(.55, .95), HL - z); l = HL - z if HL - z - l < .4 else l; x = HR + CURB
        while x < SO - .02:
            w = R(.55, 1.0); w = SO - x if SO - x - w < .4 else w; y = CH - .05 + R(-.007, .005); y -= .014 * (random.random() < .1); kw = dict(rx=R(-.009, .009), rz=R(-.009, .009), bevel=.014, show='top')
            if random.random() < .13: c = w * R(.35, .65); K.box(s * (x + c / 2), y, z + l / 2, c - .02, .1, l - .016, 'flag', ry=.02, **kw); K.box(s * (x + (c + w) / 2), y - .008, z + l / 2, w - c - .016, .1, l - .016, 'flag', ry=-.015, **kw)
            else: K.box(s * (x + w / 2), y, z + l / 2, w - .016, .1, l - .016, 'flag', **kw)
            x += w
        z += l
for x, z in ((-.6, -14.5), (.7, 1.5), (-.4, 16)):                   # tapas de alcantarilla con anillo de piedra
    y = .05 * (1 - (x / HR) ** 2)
    for i in range(14): a = i / 14 * 2 * PI; K.box(x + math.cos(a) * .47, y, z - math.sin(a) * .47, .2, .05, .19, 'masonry', ry=a, bevel=.02)
    K.cyl(x, y + .008, z, .36, .05, 'iron', segs=32); K.ring(x, y + .035, z, .33, .012, 'iron', axis='y', segs=32, tube=4)
    for i in range(-3, 4):
        for j in range(-3, 4):
            if i * i + j * j < 9.5: K.box(x + i * .085, y + .037, z + j * .085, .05, .014, .05, 'iron', bevel=.003, ry=PI / 4)
for s, z in ((-1, -20), (1, -9), (-1, 4), (1, 15)):                 # sumideros junto al bordillo
    K.box(s * (HR - .2), .005, z, .4, .06, .66, 'iron', bevel=.006); K.box(s * (HR - .2), .034, z, .32, .01, .56, 'rubber', bevel=0)
    for i in range(7): K.box(s * (HR - .2), .042, z - .24 + i * .08, .34, .02, .03, 'iron', bevel=0)
for i, z in enumerate((-26, -14.5, -1.5, 13.5, 27)):                # farolas alternas
    for s in (-1, 1):
        zz = z + s * 1.2; put('lamp', s * (HR + CURB + .3), zz, CH, yaw=-s * PI / 2)
        with K.at(s * (HR + CURB + .3), CH, zz, yaw=-s * PI / 2): lampg.M = K.M; lampg.box(0, 2.72, .66, .085 * 1.45 * 1.8, .22 * 1.45, .085 * 1.45 * 1.8, 'lamp_glow', bevel=0)
for s, z in ((-1, -14.8), (1, 1.0), (1, -13.6), (-1, 15.2)): put('bench', s * (SO - .5), z, CH, yaw=-s * PI / 2)
for s, z in ((-1, -20.2), (-1, 24.8), (1, -19.8), (1, 5.4)): put('mailbox', s * (SO - .22), z, CH, yaw=-s * PI / 2)
put('cart', 4.75, 14.6, CH, yaw=PI / 2)
put('barrel', SO - .4, -11.0, CH)
with K.at(-(HR + CURB + .35), CH, 29.0, yaw=PI):                    # poste indicador de la calle
    K.box(0, 1.3, 0, .13, 2.6, .13, 'timber_dark', bevel=.024); K.cyl(0, 2.66, 0, .11, .12, 'timber_dark', segs=4, r2=.01, ry=PI / 4); ccirc('poste', 0, 0, .15)
    for y, t, a, b in ((2.3, 'AVENIDA DEL BOSQUE', .06, 'timber'), (1.93, 'POSADA', -.05, 'paint_green')):
        with K.at(.45, y, .09, yaw=a): K.box(0, 0, 0, 1.75, .3, .04, b, bevel=.01); K.text(0, 0, .021, t, .15 if len(t) > 10 else .19, 'canvas_b' if b != 'timber' else 'soil')

TREES = [(-1, -14.7, 9.2, 'oak', 1.0), (-1, .3, 9.6, 'birch', 1.0), (-1, 15.0, 9.3, 'cherry', 1.05), (-1, 29.3, 8.4, 'oak', .85), (-1, -29.4, 8.4, 'birch', .9), (1, -14.0, 9.6, 'cherry', 1.1), (1, 1.0, 9.8, 'oak', 1.05), (1, 15.4, 9.4, 'birch', 1.05), (1, -29.2, 8.6, 'oak', .9), (1, 29.3, 8.6, 'cherry', .95),
         (1, 15, 17, 'oak', 1.2)]
for n_, (s, z, x, kd, sc) in enumerate(TREES):
    for part in ('trunk', 'canopy'): K.place(f'{kd}_{part}', s * x, 0, z, yaw=(z * 7.3) % 6.28, s=sc)
    ccirc('árbol', s * x, z, round(.42 * sc, 2))
    for j in range(2): a = R(0, 6.28); j == 0 and n_ % 2 or K.place(('bush_a', 'bush_b')[n_ % 2] if j else random.choice(('bed_a', 'bed_b')), s * x + math.cos(a) * 1.5, 0, z + math.sin(a) * 1.5, yaw=R(0, 6), s=R(.7, 1.0))

# ═════════════ Prototipos e instancias ═════════════
random.seed(5); trees = nature_trees(); proto = {}
for kd, (tr, ca) in trees.items(): proto[f'{kd}_trunk'], proto[f'{kd}_canopy'] = tr, ca
LV = {kd: ca.data.materials[0] for kd, (_, ca) in trees.items()}
proto['bush_a'] = foliage('bush_a', LV['oak'], [((0, .4, 0), (.6, .48, .55)), ((.35, .3, .2), (.42, .34, .4)), ((-.3, .32, -.2), (.45, .36, .42))], 150, .46, 1)
proto['bush_b'] = foliage('bush_b', LV['cherry'], [((0, .45, 0), (.55, .52, .55)), ((-.3, .3, .25), (.4, .32, .4))], 130, .46, 2)
proto['hedge'] = foliage('hedge', LV['oak'], [((x, y, 0), (.3, .32, .27)) for x in (-.2, .2) for y in (.28, .68)], 120, .36, 3)
proto['bush_pot'] = foliage('bush_pot', LV['oak'], [((0, .28, 0), (.27, .32, .27))], 60, .3, 4)
proto['ivy'] = foliage('ivy', LV['birch'], [((R(-.5, .5) * (1 - y / 3.6), y, .02), (.4, .4, .07)) for y in [i * .28 + .2 for i in range(10)]], 260, .34, 5, droop=.05)

PM = materials('p_'); kits = {}; dummy = Kit('d', LM); dummyg = Kit('d2', GM); used = {n for n, _ in K.placed}
for i, (n, f) in enumerate(PROPS.items()):
    if n not in used: continue
    k = Kit(n, PM, dummyg, dummy); random.seed(40 + i); f(k); kits[n] = k

def join(obs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; return obs[0]
def tris(me): return sum(len(p.vertices) - 2 for p in me.polygons)
def trim(ob):                           # quita ranuras de material sin usar
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.material_slot_remove_unused()

body, gl, lg = K.to_object(), glass.to_object(), lampg.to_object()
pobs = {}
for i, (n, k) in enumerate(kits.items()): pobs[n] = k.to_object(); pobs[n].location = (i * 6 - 45, 90, 0)
for o in [body, gl, lg, *pobs.values()]: trim(o); o.data.uv_layers.remove(o.data.uv_layers['UV1'])

def vertex_ao(obs, dist, samples, floor=.5):
    """Oclusión de Cycles horneada en los vértices (COLOR_0). Con miles de piezas pequeñas da más detalle que un atlas."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.render.bake.target = 'VERTEX_COLORS'
    w = bpy.data.worlds.new('ao'); w.light_settings.distance = dist; sc.world = w
    for o in obs:
        me = o.data; c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = c
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='AO')
        c = me.color_attributes['Col']; nl = len(me.loops); v = np.empty(nl * 4, np.float32); c.data.foreach_get('color', v); v = v.reshape(-1, 4)[:, 0]
        vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi); np_ = len(me.polygons); tot = np.empty(np_, np.int32); sm = np.empty(np_, bool)
        me.polygons.foreach_get('loop_total', tot); me.polygons.foreach_get('use_smooth', sm); sm = np.repeat(sm, tot)
        cnt_ = np.bincount(vi, sm, len(me.vertices)); avg = np.bincount(vi, v * sm, len(me.vertices)) / np.maximum(cnt_, 1); v = np.where(sm, avg[vi], v)
        print(f'  {o.name}: oclusión media {v.mean():.2f}', flush=True)
        v = np.round((floor + (1 - floor) * np.clip(v, 0, 1) ** .75) * 48) / 48; out = np.ones((nl, 4), np.float32); out[:, :3] = v[:, None]; c.data.foreach_set('color', out.ravel())
if not FAST or '--ao' in sys.argv:
    bpy.context.view_layer.update(); bpy.ops.mesh.primitive_plane_add(size=130, location=(0, 90, -.01)); gp = bpy.context.object
    vertex_ao(list(pobs.values()), .7, 96); bpy.data.objects.remove(gp)
    bpy.ops.mesh.primitive_plane_add(size=140, location=(0, 0, -.01)); gp = bpy.context.object   # el césped también ocluye
    vertex_ao([body], 1.4, 96); bpy.data.objects.remove(gp); AO = True
else: AO = False
proto.update(pobs); inst, cnt = [], {}
for n, M in K.placed:
    o = bpy.data.objects.new(f'{n}_{cnt.get(n, 0)}', proto[n].data); cnt[n] = cnt.get(n, 0) + 1; o.matrix_world = M; bpy.context.scene.collection.objects.link(o); inst.append(o)
for o in proto.values(): bpy.data.objects.remove(o)
bpy.context.view_layer.update()
total = tris(body.data) + tris(gl.data) + tris(lg.data); it = sum(tris(o.data) for o in inst)
mt = {}
for p in body.data.polygons: mt[p.material_index] = mt.get(p.material_index, 0) + len(p.vertices) - 2
print({body.data.materials[i].name: c for i, c in sorted(mt.items(), key=lambda q: -q[1])[:16]})
print(f'triángulos: cuerpo {total}, instancias {it} ({len(inst)} copias de {len(cnt)} piezas), visibles {total + it}', flush=True)
print({n: (c, tris(next(o for o in inst if o.name.startswith(n)).data)) for n, c in cnt.items()})
json.dump(COL, open(f'{OUT}/avenue_colliders.json', 'w'), ensure_ascii=False, indent=0)

if not FAST:
    bpy.ops.object.select_all(action='DESELECT')
    for o in [body, gl, lg] + inst:
        o.select_set(True)
        if 'Col' in o.data.color_attributes: o.data.color_attributes.active_color = o.data.color_attributes['Col']
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/avenue.glb', export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
                              export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
    print('exportado', round(os.path.getsize(f'{OUT}/avenue.glb') / 1e6, 1), 'MB', flush=True)
if AO:                                  # los renders multiplican la oclusión igual que hará three.js con COLOR_0
    for m in {m for o in [body] + inst if 'Col' in o.data.color_attributes for m in o.data.materials}:
        nt = m.node_tree
        if any(n.type == 'VERTEX_COLOR' for n in nt.nodes): continue
        bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); q = bs.inputs['Base Color']; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        A, B_ = [i for i in mx.inputs if i.type == 'RGBA'][:2]; vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
        if q.is_linked: nt.links.new(q.links[0].from_socket, A)
        else: A.default_value = q.default_value
        nt.links.new(vc.outputs['Color'], B_); nt.links.new([o for o in mx.outputs if o.type == 'RGBA'][0], q)
if not FAST: bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/avenue.blend', compress=True)

if FAST or '--preview' in sys.argv:     # luz de atardecer, cámara a 1,65 m
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12 if FAST else 48; sc.cycles.max_bounces = 5
    sc.cycles.use_denoising = True; sc.cycles.transparent_max_bounces = 24; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, -.015)); bpy.context.object.data.materials.append(pbr_material('g', color=hexc('#5b7434'), rough=1))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun); sun.data.energy = 4.2; sun.data.color = (1, .74, .48); sun.data.angle = .02
    sun.rotation_euler = Vector((-.55, -.62, -.42)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('pw'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.5, .56, .75, 1); bg.inputs[1].default_value = .75; sc.world = w
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = (960, 540) if FAST else (1600, 900); sc.render.image_settings.file_format = 'PNG'
    VIEWS = dict(calle=((1.2, 1.7, 29), (-.6, 1.9, 0), 26), calle_sur=((-1.5, 1.7, -27), (.8, 2.0, 0), 26), troncos=((-1.2, 1.65, -17.5), (-11, 2.3, -22.5), 26), piedra=((.6, 1.65, -3.6), (-10, 2.7, -7.6), 26), posada=((1.4, 1.65, 3.8), (-9, 3.2, 8), 24),
                 granero=((-.2, 1.65, 17.4), (-11, 2.5, 22.4), 26), ocre=((-.4, 1.65, -17), (11, 2.4, -21.6), 26), panaderia=((-1.6, 1.65, -3), (9, 2.4, -6.6), 26), blanca=((-.6, 1.65, 3.4), (11, 2.6, 8.2), 26), correos=((-1, 1.65, 17.6), (10, 2.5, 22.6), 26))
    only = [a.split('=')[1].split(',') for a in sys.argv if a.startswith('--views=')]
    for n, (c, t, lens) in VIEWS.items():
        if only and n not in only[0]: continue
        cam.location = P(*c); cam.data.lens = lens; cam.rotation_euler = (P(*t) - P(*c)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f'{OUT}/avenida-{n}.png'; bpy.ops.render.render(write_still=True)
