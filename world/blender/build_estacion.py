"""Estación grande, a la escala de la Mikado 141F: edificio de tres cuerpos con interiores, puertas con bisagra, marquesina
de hierro, andén de 30 m, aguada y depósito. Ejes del juego: vía a lo largo de X en Z = +4.5, andén hasta Z = +3.2 a 0.55 de alto.
   python3 build_estacion.py [--draft]      → out/estacion.glb, out/estacion_interior.glb, out/estacion_{ext,int}_luz.png, out/estacion.json"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *
from contextlib import contextmanager
import numpy as np
DRAFT = '--draft' in sys.argv; FURN = os.environ.get('FURN', '/home/claude/furn_plain.glb')
random.seed(11); reset(); R = random.uniform; pi = math.pi
CELL = json.load(open(os.path.join(TEX, 'st_atlas.json')))

# ───────────── Materiales: solo el nombre de la textura (public/tex/m); el juego los viste ─────────────
#        nombre: (textura, color medio para el rebote de luz, rugosidad, repeticiones por metro)
MAT = {'plaster': ('plaster_white', '#d8d2c2', .95, .5), 'wall': ('wall_plaster', '#ddd2bb', .95, .5), 'stone': ('flag', '#8f8a82', .9, .7), 'brick': ('brick', '#8c5540', .9, .55), 'teja': ('rooftile', '#a05434', .9, 1.2),
       'beam': ('planks_dark', '#553a24', .85, .6), 'wood': ('st_varnish', '#6b4028', .45, .8), 'pwood': ('paint_white', '#cfcabb', .7, .7), 'paint': ('st_paint', '#c8c8c4', .5, .8), 'iron': ('iron', '#4a4846', .6, 1.0),
       'brassm': ('st_brass', '#c89a4a', .3, 1.5), 'pavers': ('st_pavers', '#7d7870', .85, .42), 'hydro': ('st_hydro', '#a89c86', .4, .625), 'parquet': ('st_parquet', '#8a5c34', .45, .55), 'checker': ('st_checker', '#6a605a', .4, .5),
       'plank': ('floor_wood', '#7a5638', .8, .5), 'tile': ('st_tile', '#d9d4c6', .3, .8), 'marble': ('st_marble', '#e2ded6', .25, .8), 'leather': ('st_leather', '#6f3420', .55, 1.2), 'cloth': ('canvas', '#bfae8c', .95, 1.0),
       'mirrorm': (None, '#c4cccc', .08, 1.0), 'print': ('st_atlas', '#b7a888', .7, 1.0), 'plant': (None, '#5a7f3a', .85, 1.0), 'glass': (None, '#cfdcdc', .1, 1.0), 'luna': (None, '#cfdcdc', .1, 1.0), 'glassroof': (None, '#9aa6a2', .3, 1.0), 'chapa': ('st_chapa', '#7a8084', .6, .8), 'rust': ('st_rust', '#6a3c26', .8, .8), 'cemento': ('st_cemento', '#8a857c', .9, .45), 'carbon': ('st_carbon', '#1c1b1a', .7, 1.0), 'glow': (None, '#ffdf9e', .3, 1.0), 'decal': ('st_dirt', '#6a5a48', .95, 1.0)}
def material(n):
    t, c, r, _ = MAT[n]; m = pbr_material(n, color=hexc(c), rough=r); m['tex'] = t or ''; return m
M = {n: material(n) for n in MAT}; UV = {n: v[3] for n, v in MAT.items()}
T_ = {'cream': ('plaster', '#fff8ea'), 'ochre': ('plaster', '#e9c48c'), 'granite': ('stone', '#f4f0ea'), 'dstone': ('stone', '#9a948c'), 'green': ('pwood', '#3f6f5c'), 'cwood': ('pwood', '#f1e6cc'), 'gwall': ('wall', '#c9d6c0'), 'bwall': ('wall', '#efe0bd'), 'rwall': ('wall', '#e3c9a4'),
      'lcream': ('paint', '#d9c593'), 'dwood': ('wood', '#80604a'), 'mwood': ('wood', '#b88a66'), 'lwood': ('wood', '#e0b688'), 'linea': ('paint', '#cfc7b0'), 'ig': ('paint', '#2c4d40'), 'black': ('paint', '#2a2a2b'), 'zinc': ('paint', '#9fa8ab'), 'red': ('paint', '#a3261c'), 'white': ('paint', '#f4efe0'), 'yellow': ('paint', '#e8ac20'), 'blue': ('paint', '#234a78'), 'steel': ('paint', '#b9bcbd'), 'grey': ('paint', '#77797a'), 'tgreen': ('tile', '#5f8f78'), 'twhite': ('tile', '#ffffff'), 'tred': ('tile', '#a8483a'),
      'brass': ('brassm', '#ffffff'), 'copper': ('brassm', '#d8a090'), 'gold': ('brassm', '#f1d9a0'), 'redc': ('cloth', '#b0402e'), 'bluec': ('cloth', '#3d5570'), 'ham': ('paint', '#7d3f30'), 'mirror': ('mirrorm', '#ffffff'), 'clay': ('teja', '#f0d8c8'), 'soil': ('stone', '#4b3a2c'), 'leaf': ('plant', '#4f8a34'), 'leaf2': ('plant', '#7ba844'), 'ivy': ('plant', '#38682b'), 'pink': ('plant', '#ff5a6e'), 'lila': ('plant', '#b487ea'), 'petal': ('plant', '#fff8e4'), 'bg': ('plant', '#2f5a34'), 'ba': ('plant', '#6e4a1c'), 'bw': ('plant', '#cfe0d0'), 'br': ('plant', '#7a231c')}
GR = ('beam', 'wood', 'pwood', 'dwood', 'mwood', 'lwood', 'green', 'cwood', 'plank')
for k, (b, _) in T_.items(): UV[k] = UV[b]
kit = lambda n: Kit(n, M, UV, GR, T_)
N, RG, DN = kit('nave'), kit('techoCristal'), kit('dirtNave')
E, I, GL, LG, LI, DI, DE = kit('exterior'), kit('interior'), kit('windowGlass'), kit('lampGlow'), kit('lampGlowIn'), kit('dirtIn'), kit('dirt')
DOORS, LEAF, LAMPS, BOX, CIR, PROPS, STEAM, CLOCKS, BEAMS = [], [], [], [], [], [], [], [], []
OX = 0.0        # desplazamiento de la sección en curso (ver shift)
F, T = .9, .35; D_ = 1.75; CX, WX, QX, CF, CB, WF, WB = 5.5, 12.35, 20.35, -.2, -8.3, -.5, -8.0; CE, WE, QE = F + 7.4, F + 4.35, F + 5.9; HC, WC, QC = F + 6.8, F + 4.0, F + 4.7      # medias anchuras, aleros y techos
def solid(x, z, w, d, rot=0, h=0, room=None): BOX.append([round(q, 3) for q in (x + OX, z, w / 2, d / 2, rot, h)])
def round_(x, z, r): CIR.append([round(q, 3) for q in (x + OX, z, r)])
def lamp(x, y, z, w, inside, r=.1, col=(1, .72, .42)): LAMPS.append((x + OX, y, z, w, inside, r, col))
@contextmanager
def shift(dx):
    """Todo lo que se coloque dentro (piezas, luces, colisiones, muebles) se desplaza dx en X."""
    global OX
    old = OX, [k.M for k in (E, I, N)]; OX += dx
    for k in (E, I, N): k.M = k.M @ Matrix.Translation((dx, 0, 0))
    try: yield
    finally: OX = old[0]; E.M, I.M, N.M = old[1]
loc = lambda r: (r[0] - OX, r[1] - OX, r[2], r[3])
def dial(K, x, y, z, r, inside):
    """Esfera en el plano local; las agujas las mueve el juego con la hora."""
    p = K.M @ V((x, y, z)); n = (K.M.to_3x3() @ V((0, 0, 1))).normalized(); CLOCKS.append([round(q, 3) for q in (*p, math.atan2(n.x, n.z), r)] + [int(inside)])
def pic(K, cell, cx, cy, w, h, z=0):
    a, b, c, d = CELL[cell]
    if cell == 'reloj':       # la esfera es redonda: un disco, no el recorte cuadrado de la lámina
        n = 48; P = [(math.cos(2 * pi * i / n), math.sin(2 * pi * i / n)) for i in range(n)]; K.emit([(cx + p * w / 2, cy + q * h / 2, z) for p, q in P], [list(range(n))], [[((a + c) / 2 + p * (c - a) * .492, (b + d) / 2 + q * (d - b) * .492) for p, q in P]], [[V((0, 0, 1))] * n], 'print'); return
    K.emit([(cx - w / 2, cy - h / 2, z), (cx + w / 2, cy - h / 2, z), (cx + w / 2, cy + h / 2, z), (cx - w / 2, cy + h / 2, z)], [[0, 1, 2, 3]], [[(a, b), (c, b), (c, d), (a, d)]], [[V((0, 0, 1))] * 4], 'print')
def framed(K, cell, cx, cy, w, h, z=0, mat='dwood', b=.05):
    """Lámina con marco y paspartú."""
    K.box(cx, cy, z + .008, w, h, .016, 'cwood', bevel=0); pic(K, cell, cx, cy, w, h, z + .018)
    for s in (-1, 1): K.box(cx + s * (w + b) / 2, cy, z + .02, b, h + 2 * b, .04, mat, bevel=.008); K.box(cx, cy + s * (h + b) / 2, z + .02, w, b, .04, mat, bevel=.008)
def arch(cx, w, y0, ys, rise, n=9):
    p = [(cx - w / 2, y0), (cx + w / 2, y0)]
    if rise < .01: return p + [(cx + w / 2, ys), (cx - w / 2, ys)]
    r = (w * w / 4 + rise * rise) / (2 * rise); cy = ys + rise - r; a = math.asin(min(1, w / 2 / r)); a = pi - a if rise > w / 2 + 1e-6 else a
    return p + [(cx + r * math.sin(a - 2 * a * i / n), cy + r * math.cos(a - 2 * a * i / n)) for i in range(n + 1)]
rect = lambda x0, y0, x1, y1: [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
# Caras: contexto con u a lo largo, v hacia fuera del muro
FACE = {'track': lambda K, d: K.at(0, 0, d, ry=0), 'street': lambda K, d: K.at(0, 0, d, ry=pi), 'right': lambda K, d: K.at(d, 0, 0, ry=pi / 2), 'left': lambda K, d: K.at(d, 0, 0, ry=-pi / 2)}
def spans(u0, u1, ops, y, pad=0):
    """Tramos de [u0, u1] sin huecos que lleguen por debajo de y."""
    out, a = [], u0
    for c, w, y0, ys, r in sorted(ops):
        if y0 < y - .001: b = c - w / 2 - pad; out.append((a, b)); a = c + w / 2 + pad
    return [(p, q) for p, q in out + [(a, u1)] if q - p > .04]

# ───────────── Carpintería ─────────────
def fan(K, cx, w, ys, rise, z, mat, b=.05, spokes=3):
    """Montante en abanico."""
    o = arch(cx, w, ys, ys, rise)[2:]; i = arch(cx, w - 2 * b, ys + b, ys + b, max(.02, rise - b * 1.6))[2:]
    K.prism([(cx - w / 2, ys), (cx + w / 2, ys)] + o[1:-1] if rise > .02 else o, .06, mat, holes=[[(cx - w / 2 + b, ys + b), (cx + w / 2 - b, ys + b)] + i[1:-1]], bevel=.008, z0=z - .03)
    for k in range(spokes):
        a = pi * (k + 1) / (spokes + 1); c, s = math.cos(a), math.sin(a); L = 1 / math.sqrt((c / (w / 2 - b)) ** 2 + (s / max(.05, rise - b)) ** 2); K.tube([(cx + c * .12 * min(1, rise * 2), ys + b + s * .1 * min(1, rise * 2), z), (cx + c * L, ys + s * L, z)], .012, mat, 4, caps=False)
    if rise > .4: K.lathe([(.13, -.012), (.155, -.012), (.155, .012), (.13, .012)], mat, 14, 'Z', (cx, ys + b, z), arc=(pi, 2 * pi))
def window(K, op, z=-.17, mat='green', rows=3, cols=2, glass=True, sill=True, casement=True):
    c, w, y0, ys, r = op; b = .055; h = ys - y0
    fan(K, c, w, ys, r, z, mat, spokes=3) if r > .15 else None
    K.prism(rect(c - w / 2, y0, c + w / 2, ys), .07, mat, holes=[rect(c - w / 2 + b, y0 + b, c - .03, ys - b * .6), rect(c + .03, y0 + b, c + w / 2 - b, ys - b * .6)] if casement else [rect(c - w / 2 + b, y0 + b, c + w / 2 - b, ys - b)], bevel=.008, z0=z - .035)
    for i in range(1, rows): K.box(c, y0 + h * i / rows, z, w - b, .024, .03, mat, bevel=0)
    if glass:
        p = arch(c, w - .04, y0 + .02, ys, max(0, r - .02)); GL.M = K.M
        GL.prism(p, .008, 'glass', z0=z - .004, back=False, sides=False)
def surround(K, op, b=.17, d=.07, mat='granite', key=True, sill=True, ext=.09):
    """Recercado de sillería: jambas a hiladas, dovelas y clave."""
    c, w, y0, ys, r = op; n = max(3, round((ys - y0) / .34)); hh = (ys - y0) / n
    for s in (-1, 1):
        for i in range(n): q = b + (ext if i % 2 else 0); K.box(c + s * (w / 2 + q / 2), y0 + (i + .5) * hh, d / 2 - .02, q, hh - .01, d + .04, mat, bevel=.014, hide=(2, -1))
    if r > .02:
        R_ = (w * w / 4 + r * r) / (2 * r); cy = ys + r - R_; a = math.asin(min(1, w / 2 / R_)); m = max(5, round(2 * a * R_ / .24)) | 1
        for i in range(m):
            a0, a1 = -a + 2 * a * i / m + .004 / R_, -a + 2 * a * (i + 1) / m - .004 / R_; k = i == m // 2; o = R_ + b + (.09 if k and key else 0)
            K.prism([(c + R_ * math.sin(a0), cy + R_ * math.cos(a0)), (c + o * math.sin(a0), cy + o * math.cos(a0)), (c + o * math.sin(a1), cy + o * math.cos(a1)), (c + R_ * math.sin(a1), cy + R_ * math.cos(a1))], d + (.05 if k and key else 0) + .02, mat, bevel=.012, z0=-.02, back=False)
    else: K.box(c, ys + b / 2, d / 2 - .02, w + 2 * b, b, d + .04, mat, bevel=.014)
    if sill: K.box(c, y0 - .05, .05, w + 2 * b + .1, .1, .22, mat, bevel=.015)
def casing(K, op, z=0, b=.1, mat='dwood', sill=True, head=True):
    """Tapajuntas interior."""
    c, w, y0, ys, r = op; o = arch(c, w + 2 * b, y0, ys, r + (b if r > .02 else 0)); 
    if r < .02: o = rect(c - w / 2 - b, y0, c + w / 2 + b, ys + b)
    i = arch(c, w, y0, ys, r) if r > .02 else rect(c - w / 2, y0, c + w / 2, ys); m = len(i)
    for k in range(1, m):       # banda entre contornos, tramo a tramo
        a, e, f, g = i[k], i[(k + 1) % m], o[(k + 1) % m], o[k]
        K.prism([a, g, f, e], .035, mat, bevel=0, z0=z, back=False)
    if sill: K.box(c, y0 - .03, z + .05, w + .3, .05, .16, mat, bevel=.01); K.box(c, y0 - .1, z + .02, w + .16, .09, .03, mat, bevel=.006)
def leaf(name, hx, hz, ry, w, sg, y0, h, mat='green', glassy=.55, half=False):
    """Hoja de puerta con origen en la bisagra (hx, hz); se extiende sg·w en la u local."""
    K = kit(name); K.M = Matrix.Identity(4); t = .05; X = lambda u: sg * u
    with K.at(hx, 0, hz, ry=ry):
        b = .1; g = w - .006; yb, yt = y0 + .012, y0 + h - .006; kick = yb + .22; mid = yb + (h * (1 - glassy))
        for u in (b / 2, g - b / 2): K.box(X(u), (yb + yt) / 2, 0, b, yt - yb, t, mat, bevel=.008)
        for y, hh in ((yb + .1, .2), (mid, .13), (yt - .055, .11)): K.box(X(g / 2), y, 0, g - 2 * b, hh, t, mat, bevel=.008)
        ph = mid - .065 - (yb + .2); K.box(X(g / 2), yb + .2 + ph / 2, 0, g - 2 * b, ph, .022, mat, bevel=0); K.box(X(g / 2), yb + .2 + ph / 2, 0, g - 2 * b - .12, ph - .12, .044, mat, bevel=.016)
        gh = yt - .11 - (mid + .065); gy = mid + .065 + gh / 2; K.prism(rect(X(g / 2) - g / 2 + b, gy - gh / 2, X(g / 2) + g / 2 - b, gy + gh / 2), .008, 'glass', z0=-.004)
        K.box(X(g / 2), gy, 0, .024, gh, .034, mat, bevel=0); K.box(X(g / 2), gy + gh * .12, 0, g - 2 * b, .024, .034, mat, bevel=0)
        for s in (-1, 1):
            K.box(X(g / 2), yb + .1, s * .027, g - .06, .16, .004, 'brass', bevel=0)
            u = X(g - b / 2); K.box(u, y0 + 1.05, s * .028, .045, .24, .006, 'brass', bevel=0); K.tube([(u, y0 + 1.1, s * .03), (u, y0 + 1.1, s * .075), (u - sg * .11, y0 + 1.095, s * .078)], .009, 'brass', 6); K.cyl(u, y0 + .99, s * .032, .009, .006, 'black', 'Z', 8)
        for y in (y0 + .25, y0 + h / 2, y0 + h - .25): K.cyl(0, y, .02, .012, .1, 'brass', 'Y', 8)
    ob = (K, (hx, 0, hz)); LEAF.append(ob); return name
def door(id, fx, fz, ry, w, y0, h, double=True, label=None, room=None, **o):
    """Puerta en el plano del muro (fx, fz) con giro ry."""
    c, s = math.cos(ry), math.sin(ry); P = lambda u: (fx + u * c, fz - u * s); hw = w / 2
    if double: L = [leaf(f'door_{id}_L', *P(-hw), ry, hw, 1, y0, h, **o), leaf(f'door_{id}_R', *P(hw), ry, hw, -1, y0, h, **o)]; sg = [1, -1]
    else: L = [leaf(f'door_{id}', *P(-hw), ry, w, 1, y0, h, **o)]; sg = [1]
    DOORS.append({'id': id, 'x': round(fx, 3), 'z': round(fz, 3), 'rot': round(ry, 4), 'w': w, 'leaves': [{'node': n, 'dir': d} for n, d in zip(L, sg)], 'label': label})

# ───────────── Huecos ─────────────
def lowC(w): return [(0, w, F, F + 2.6, w / 2 if w < 1.95 else .95)] + [(q, 1.15, F + .85, F + 2.6, .575) for q in (-4.15, -2.4, 2.4, 4.15)]
UP = [(q, 1.0 if not q else .85, F + 5.1, F + 5.85 - .08 * bool(q), .5 if not q else .425) for q in (0, -1.6, 1.6, -3.2, 3.2)]
opC = {'track': lowC(1.9) + UP, 'street': lowC(2.1) + UP}
W3 = lambda s: [(s * q, 1.2, F + .85, F + 2.4, .42) for q in (6.95, 8.85, 10.85)]
WD = lambda s: [(s * 6.95, 1.2, F + .85, F + 2.4, .42), (s * 8.85, 1.35, F, F + 2.4, .45), (s * 10.85, 1.2, F + .85, F + 2.4, .42)]
QM = (WX + QX) / 2
Q3 = lambda s, w: [(s * QM, w, F, F + 2.6, .6), (s * (QM - 2.4), 1.15, F + .85, F + 2.5, .5), (s * (QM + 2.4), 1.15, F + .85, F + 2.5, .5)]
endL, endR = [(-2.45, 1.15, F + .85, F + 2.5, .5), (-6.0, 1.15, F + .85, F + 2.5, .5)], [(2.45, 1.15, F + .85, F + 2.5, .5), (6.0, 1.15, F + .85, F + 2.5, .5)]
wall_out = lambda K, poly, ops, mat, holes=(): K.prism(poly, T, mat, holes=[arch(c, w, y0 + (.001 if y0 > F else -.0), ys, r) for c, w, y0, ys, r in ops if y0 > F] + list(holes), z0=-T, back=False)
def notch(u0, u1, y0, top, ops):
    """Contorno de fachada con los huecos de puerta abiertos por abajo. top = puntos superiores de derecha a izquierda."""
    p = [(u0, y0)]
    for c, w, b, ys, r in sorted(q for q in ops if q[2] <= F): a = arch(c, w, F, ys, r); p += [(c - w / 2, y0)] + ([(c - w / 2, F)] if y0 < F - .01 else []) + a[2:][::-1] + ([(c + w / 2, F)] if y0 < F - .01 else []) + [(c + w / 2, y0)]
    p += [(u1, y0)] + top; out = [p[0]]
    for q in p[1:]:
        if math.hypot(q[0] - out[-1][0], q[1] - out[-1][1]) > 1e-4: out.append(q)
    return out
TC, TW = .5, .5; WM = (WF + WB) / 2; WHD = (WF - WB) / 2; RW = WE + WHD * TW
# cuerpos con frontón: centro, media anchura, alero, huecos por cara, radio del reloj u óculo
BLOCKS = [(0, CX, CE, opC['track'], opC['street'], .55), (-QM, 4.0, QE, Q3(-1, 1.6), [(QM, 1.3, F + .85, F + 2.5, .55)] + Q3(1, 1.8)[1:], 0), (QM, 4.0, QE, Q3(1, 1.6), Q3(-1, 1.8), 0)]

# ───────────── Muros exteriores ─────────────
for bx, hw, ce, ot, os_, rc in BLOCKS:
    rr = ce + hw * TC
    for f, d, ops, sg in (('track', CF, ot, 1), ('street', CB, os_, -1)):
        u = bx * sg; hole = [] if rc else [[(u + .42 * math.cos(2 * pi * i / 18), ce + .62 + .42 * math.sin(2 * pi * i / 18)) for i in range(18)]]
        with FACE[f](E, d): wall_out(E, notch(u - hw, u + hw, F - .02, [(u + hw, ce + .15), (u + hw - .3, ce + .15), (u, rr + .35), (u - hw + .3, ce + .15), (u - hw, ce + .15)], ops), ops, 'cream', hole)
for s in (-1, 1):
    for f, d, ops in (('track', WF, WD(s)), ('street', WB, W3(-s))):
        u = sorted((CX, WX)); q = 1 if f == 'track' else -1; a, b = (u if s * q > 0 else (-u[1], -u[0]))
        with FACE[f](E, d): wall_out(E, notch(a, b, F - .02, [(b, WE), (a, WE)], ops), ops, 'cream')
    f, g = ('right', 'left') if s > 0 else ('left', 'right')
    # costado exterior del pabellón, y muros de los cuerpos altos por encima de las alas
    lo, hi = (-CF, -CB) if s > 0 else (CB, CF); ops = endR if s > 0 else endL
    with FACE[f](E, s * QX): wall_out(E, rect(lo, F - .02, hi, QE), ops, 'cream')
    with FACE[f](E, s * CX): E.prism(rect(lo, WE - .1, hi, CE), .1, 'cream', z0=-.1, back=False)
    with FACE[g](E, s * WX): E.prism(rect(-hi, WE - .1, -lo, QE), .1, 'cream', z0=-.1, back=False)
    for z0, z1 in ((WF, CF), (CB, WB)):
        for ff, dd in ((f, s * CX), (g, s * WX)):
            with FACE[ff](E, dd): E.prism(rect(*((-z1, F - .02, -z0, WE) if ff == 'right' else (z0, F - .02, z1, WE))), .1, 'cream', z0=-.1, back=False)
def course(f, d, u0, u1, y, h, dep, mat='granite', ops=(), step=.82, bevel=.018, pad=.0, z0=-.04):
    with FACE[f](E, d):
        for a, b in spans(u0, u1, ops, y + h, pad):
            n = max(1, round((b - a) / step))
            for i in range(n): L = (b - a) / n; E.box(a + (i + .5) * L, y + h / 2, (dep + z0) / 2, L - .008, h - .004, dep - z0, mat, bevel=bevel, hide=(2, -1))
wings = [(f, d, *(((CX, WX) if s * q > 0 else (-WX, -CX))), (WD(s) if f == 'track' else W3(-s)), WE) for s in (-1, 1) for f, d, q in (('track', WF, 1), ('street', WB, -1))]
walls = [(f, d, bx * sg - hw, bx * sg + hw, ops, ce) for bx, hw, ce, ot, os_, rc in BLOCKS for f, d, ops, sg in (('track', CF, ot, 1), ('street', CB, os_, -1))] + wings + [('right', QX, -CF, -CB, endR, QE), ('left', -QX, CB, CF, endL, QE)]
for f, d, a, b, ops, top in walls:
    g = [o for o in ops if o[2] <= F]
    if f != 'track': course(f, d, a - .06, b + .06, 0, .46, .13, 'dstone', step=.95); course(f, d, a - .05, b + .05, .46, F - .44, .1, 'dstone', step=.8)
    course(f, d, a - .04, b + .04, F, .34, .07, 'granite', g, pad=.2); course(f, d, a - .04, b + .04, F + .34, .34, .055, 'granite', g, pad=.29); course(f, d, a - .04, b + .04, F + .68, .07, .09, 'granite', g, 1.6, pad=.2)
    for o in ops:
        with FACE[f](E, d): surround(E, o, sill=o[2] > F, b=.18 if o[1] > .9 else .14, ext=.117 if abs(o[0]) in (2.4, 4.15) else .09)
        if o[2] > F:
            with FACE[f](E, d): window(E, o, rows=3 if o[3] - o[2] > 1 else 2)
    if top == WE: course(f, d, a - .1, b + .1, WE - .34, .1, .06, 'granite', step=1.6); course(f, d, a - .1, b + .1, WE - .24, .1, .11, 'granite', step=1.4); course(f, d, a - .1, b + .1, WE - .14, .14, .2, 'granite', step=1.2)
    else: course(f, d, a - .05, b + .05, top - .12, .12, .09, 'granite', step=1.3); course(f, d, a - .1, b + .1, top, .14, .18, 'granite', step=1.1)
    if top != WE and f in ('street', 'left', 'right') or top == CE: y = F + 4.28; course(f, d, a, b, y, .09, .07, 'granite', step=1.3); course(f, d, a, b, y + .09, .13, .12, 'granite', step=1.1)
for bx, hw, ce, ot, os_, rc in BLOCKS:
    rr = ce + hw * TC
    for f, d, sg in (('track', CF, 1), ('street', CB, -1)):
        with FACE[f](E, d), E.at(bx * sg, 0, 0):
            for s in (-1, 1):       # albardilla del frontón
                L = math.hypot(hw + .1, rr + .2 - ce); a = math.atan2(rr + .2 - ce, hw - .3); n = max(5, round(L))
                for i in range(n):
                    with E.at(s * (hw + .12), ce + .16, 0, rz=-s * a): E.box(-s * (i + .5) * L / n, .02, -.1, L / n - .008, .15, .56, 'granite', bevel=.02); E.box(-s * (i + .5) * L / n, -.09, .05, L / n, .09, .12, 'granite', bevel=.012)
            E.box(0, rr + .42, -.1, .5, .34, .6, 'granite', bevel=.03); E.lathe([(0, 0), (.13, 0), (.15, .05), (.08, .1), (.17, .25), (.16, .36), (.05, .47), (0, .5)], 'granite', 14, 'Y', (0, rr + .58, -.1))
            if rc: yc = ce + 1.2; E.lathe([(.52, -.1), (.68, -.1), (.68, .06), (.64, .11), (.56, .11), (.53, .05), (.52, .05)], 'granite', 28, 'Z', (0, yc, 0)); pic(E, 'reloj', 0, yc, 1.06, 1.06, .035); E.ring(0, yc, .05, .51, .022, 'brass', 'Z', 28, 6); dial(E, 0, yc, .06, .5, False)
            else: yc = ce + .62; E.ring(0, yc, .02, .48, .065, 'granite', 'Z', 22, 6); GL.M = E.M; GL.cyl(0, yc, -.15, .43, .01, 'glass', 'Z', 18); [E.box(0, yc, -.13, .84 if k else .035, .035 if k else .84, .03, 'green', bevel=0) for k in (0, 1)]; E.cyl(0, yc, -.3, .5, .02, 'black', 'Z', 14)
def quoin(x, z, y1, sx, sz, inner=False):
    n = round((y1 - F - .8) / .33); hh = (y1 - F - .8 - (.12 if y1 > WE else .34)) / n
    for i in range(n): a, b = (.5, .3) if i % 2 else (.3, .3 if inner else .5); E.box(x + sx * .035 - sx * a / 2, F + .76 + (i + .5) * hh, z + sz * .035 - sz * b / 2, a, hh - .012, b, 'granite', bevel=.018)
for z, sz in ((CF, 1), (CB, -1)):
    for s in (-1, 1): quoin(s * CX, z, CE, s, sz); quoin(s * QX, z, QE, s, sz); quoin(s * WX, z, QE, -s, sz, True)

# ───────────── Tejados ─────────────
def tiles(w, L, p=.215, step=.4):
    """Faldón de teja curva: x a lo ancho, sube hacia −z local, arranque en el alero (origen)."""
    n = round(w / p); p = w / n; m = round(L / step); st = L / m; sg = 3
    for i in range(n):
        for j in range(m):
            x = (i + .5) * p - w / 2 + R(-.006, .006); z0 = -j * st + .05; z1 = -(j + 1) * st; y0, y1 = .065 + R(0, .012), .03; r0, r1 = p * .47, p * .4; dx = R(-.008, .008); v, nn = [], []
            for z, r, y, o in ((z0, r0, y0, 0), (z1, r1, y1, dx)):
                for k in range(sg + 1): a = pi * k / sg; v.append((x + o + r * math.cos(a), y + r * .8 * math.sin(a), z)); nn.append(V((math.cos(a), math.sin(a), 0)))
            f, u, ns = [], [], []; o = (R(0, 1), R(0, 1))
            for k in range(sg): q = [k, sg + 1 + k, sg + 2 + k, k + 1][::-1]; f.append(q); u.append([(o[0] + (c % (sg + 1)) * .12, o[1] + (.4 if c > sg else 0)) for c in q]); ns.append([nn[c] for c in q])
            f.append(list(range(sg + 1))); u.append([(o[0] + v[c][0], o[1] + v[c][1]) for c in range(sg + 1)]); ns.append([V((0, 0, 1))] * (sg + 1)); E.emit(v, f, u, ns, 'teja')
    E.box(0, -.03, -L / 2, w, .06, L, 'beam', bevel=0); E.box(0, .012, -L / 2, w - .02, .03, L, 'clay', bevel=0)
ov = .42; AC, AW = math.atan(TC), math.atan(TW)
for bx, hw, ce, *_ in BLOCKS:
    for s in (-1, 1):
        L = (hw + ov) / math.cos(AC)
        with E.at(bx + s * (hw + ov), ce - ov * TC + .08, (CF + CB) / 2, ry=s * pi / 2), E.at(rx=AC): tiles(CF - CB - .5, L)
        for i in range(12): z = CB + .5 + i * (CF - CB - 1) / 11; E.box(bx + s * (hw + .2), ce - .06, z, .5, .11, .08, 'beam', rot=(0, 0, -s * AC), bevel=.01)
    for i in range(21): E.lathe([(.12, -.2), (.1, .2)], 'teja', 6, 'Z', (bx, ce + hw * TC + .22, CB + .5 + i * .37))
for s in (-1, 1):
    for q in (-1, 1):
        L = (WHD + ov) / math.cos(AW)
        with E.at(s * (CX + WX) / 2, WE - ov * TW + .1, WM + q * (WHD + ov), ry=0 if q > 0 else pi), E.at(rx=AW): tiles(WX - CX - .02, L)
        if q < 0:
            for i in range(10): E.box(s * (CX + .3 + i * (WX - CX - .6) / 9), WE, WM + q * (WHD + .22), .08, .1, .44, 'beam', rot=(q * AW, 0, 0), bevel=.01)
            zz = WM + q * (WHD + ov + .09); y = WE - ov * TW + .07; E.lathe([(.065, -(WX - CX) / 2), (.065, (WX - CX) / 2)], 'zinc', 8, 'X', (s * (CX + WX) / 2, y, zz)); x = s * (WX - .5); E.tube([(x, y - .05, zz), (x, y - .22, zz), (x, y - .5, WB - .16), (x, .5, WB - .16), (x, .12, WB - .34)], .045, 'zinc', 8); [E.box(x, yy, WB - .1, .13, .03, .2, 'black', bevel=0) for yy in (1.6, 3.4)]
    for i in range(18): E.lathe([(.12, -.2), (.1, .2)], 'teja', 6, 'X', (s * (CX + .25 + i * .37), RW + .22, WM))
for cx, cz in ((-9.4 - D_, WM + .7), (8.6 + D_, WM - .7)):       # chimeneas
    E.box(cx, RW + .6, cz, .66, 2.4, .54, 'brick', bevel=.012); E.box(cx, RW + 1.8, cz, .8, .1, .68, 'granite', bevel=.02); E.box(cx, RW + 1.92, cz, .7, .14, .58, 'brick', bevel=.012); E.box(cx, RW + 2.04, cz, .84, .09, .72, 'granite', bevel=.02); E.box(cx, RW - .25, cz, .78, .1, .66, 'zinc', bevel=0)
    for q in (-.17, .17): E.lathe([(.1, 0), (.085, .3), (.11, .33), (.11, .37), (.07, .37), (.07, .1)], 'clay', 12, 'Y', (cx + q, RW + 2.08, cz)); STEAM.append([round(cx + q, 2), round(RW + 2.5, 2), round(cz, 2)])
RC = CE + CX * TC; E.tube([(0, RC + .3, WM), (0, RC + 1.6, WM)], .02, 'black', 6); E.ball(0, RC + 1.1, WM, .05, 'brass', 10, 6); [E.tube([(-.3 * c, RC + 1.25, WM - .3 * q), (.3 * c, RC + 1.25, WM + .3 * q)], .01, 'black', 5) for c, q in ((1, 0), (0, 1))]
with E.at(0, RC + 1.62, WM, ry=.5): E.prism([(-.5, -.05), (.1, -.05), (.1, -.13), (.42, 0), (.1, .13), (.1, .05), (-.5, .05), (-.38, 0)], .012, 'black', z0=-.006)

for part in ('piezas', 'nave', 'exterior', 'interior', 'detalles', 'luz'): exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'estacion_{part}.py')).read(), f'estacion_{part}.py', 'exec'))
