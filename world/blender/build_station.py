"""Estación de pueblo. Ejes glTF: vía en Z = +4.5 a lo largo de X; andén hasta Z = +3.2, 14 m, 0.55 de alto.
   python3 build_station.py [--draft]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *

NAME = 'LAS LUCIÉRNAGAS'          # rótulo de la estación
DRAFT = '--draft' in sys.argv
SANS = '/usr/share/fonts/truetype/dejavu/DejaVuSansCondensed-Bold.ttf'
random.seed(7); reset(); R = random.uniform

M = {'brick': pbr_material('brick', 'rail_brick'), 'stone': pbr_material('limestone', 'limestone'), 'teja': pbr_material('teja', 'teja'), 'wood': pbr_material('wood', 'wood'),
     'cream_': pbr_material('paintwood', 'paintwood'), 'paint': pbr_material('paint', 'paint'), 'metal': pbr_material('loco_steel', 'loco_steel'), 'plant': pbr_material('plant', color=(1, 1, 1), rough=.88), 'decal': decal_material()}
TINTS = {
    'slab': ('stone', '#bdb8b0'), 'joint': ('stone', '#6a6256'), 'canvas': ('stone', '#b9b48a'), 'rowlock': ('teja', '#dcb39d'), 'pot': ('teja', '#f3c9b0'), 'dark': ('wood', '#8a6a52'),
    'green': ('cream_', '#3c7461'), 'cream': ('cream_', '#f0e6cc'), 'iron': ('paint', '#26443b'), 'black': ('paint', '#2b2b2c'), 'zinc': ('paint', '#98a2a6'), 'brass': ('metal', '#e0ab4c'), 'steel': ('metal', '#b5b1aa'),
    'red': ('paint', '#b3261c'), 'yellow': ('paint', '#f2b51f'), 'white': ('paint', '#f7f2e4'), 'blue': ('paint', '#1d3f74'), 'leather': ('paint', '#8a4f2a'), 'soil': ('stone', '#3c2c20'),
    'leaf': ('plant', '#3f7a2c'), 'leaf2': ('plant', '#6f9f3a'), 'ivy': ('plant', '#2f5a26'), 'straw': ('plant', '#a8904e'), 'pink': ('plant', '#e23b4e'), 'lila': ('plant', '#9a6bd0'), 'petalw': ('plant', '#fbf3dc'), 'poster1': ('paint', '#d9c79a'), 'poster2': ('paint', '#2d5f73'), 'poster3': ('paint', '#c4562e'),
}
UV = dict(brick=1.0417, stone=.55, slab=.5, joint=.5, teja=1.5, wood=1.0, dark=1.0, green=1.0, cream=1.0, iron=.6, black=.8, zinc=.4, brass=1.5, red=.8, yellow=.8, white=.8, blue=.6, leather=1.2, canvas=1.0, pot=2.0, rowlock=1.3, decal=1.0)
K = Kit('station', M, UV, ('wood', 'dark', 'green', 'cream'), TINTS)
D = Kit('dirt', M)
G = Kit('windowGlass', {'glow': glow_material()})
def glass(poly, z, d=.012): G.M = K.M; G.prism(poly, d, 'glow', z0=z, back=False)

F = 0.55                       # suelo del andén
HX, HZ = 4.2, 1.55             # medias dimensiones de los muros
WT, TAN = 3.95, 0.8            # alto de muros, pendiente del tejado
A = math.atan(TAN); RY = WT + HZ * TAN + .10      # plano superior del tablero en la cumbrera
EZ, EX = 1.88, 4.46            # alero y vuelo lateral
SILL = 1.5
pi = math.pi

# ───────────── Andén ─────────────
def slab_field(x0, x1, z0, z1):
    z = z0
    while z < z1 - .05:
        d = min(R(.5, .62), z1 - z); d = z1 - z if z1 - z - d < .25 else d; x = x0
        while x < x1 - .05:
            w = min(R(.55, .95), x1 - x); w = x1 - x if x1 - x - w < .3 else w
            K.box(x + w / 2, F - .035 + R(-.004, .003), z + d / 2, w - .014, .07, d - .014, 'slab', bevel=.009, rot=(R(-.003, .003), 0, R(-.003, .003)), grain=2 if random.random() < .5 else 0)
            x += w
        z += d
# núcleo (junta oscura visible entre losas) y muros de contención de ladrillo
K.box(0, .25, 2.31, 13.8, .5, 1.5, 'joint', bevel=0)
for s in (-1, 1): K.box(s * 5.55, .25, .37, 2.6, .5, 2.36, 'joint', bevel=0)
K.box(0, .24, 3.07, 13.86, .40, .1, 'brick', bevel=0, off=(0, 0)); K.box(0, .05, 3.09, 13.9, .1, .16, 'stone', bevel=.02)
for s in (-1, 1):
    K.box(s * 6.9, .24, 1.1, .1, .40, 4.0, 'brick', bevel=0, off=(0, 0)); K.box(s * 5.6, .24, -.82, 2.7, .40, .1, 'brick', bevel=0, off=(0, 0))
    K.box(s * 6.91, .05, 1.1, .16, .1, 4.0, 'stone', bevel=.02); K.box(s * 5.6, .05, -.83, 2.75, .1, .16, 'stone', bevel=.02)
# bordillo: piezas de piedra con canto romo, y vuelta por los lados
def kerb(x0, x1, z, along='x', w=.36):
    n = max(1, round((x1 - x0) / .95)); L = (x1 - x0) / n
    for i in range(n):
        c = x0 + (i + .5) * L; h = .15; y = F - h / 2 + R(.0, .004)
        K.box(c, y, z, L - .012, h, w, 'stone', bevel=.022) if along == 'x' else K.box(z, y, c, w, h, L - .012, 'stone', bevel=.022)
kerb(-7, 7, 3.02)
for s in (-1, 1): kerb(-.9, 2.84, s * 6.85, 'z', .3); kerb(4.22, 6.7, -.75, 'x', .3) if s > 0 else kerb(-6.7, -4.22, -.75, 'x', .3)
slab_field(-6.7, 6.7, HZ + .06, 2.84)
for s in (-1, 1): slab_field(min(s * 4.28, s * 6.7), max(s * 4.28, s * 6.7), -.6, HZ + .06)
# canaleta de desagüe y argollas en el frente
for x in range(-6, 7, 3): K.ring(x + .4, .3, 3.14, .05, .009, 'black', 'Z', 12, 5); K.bolt(x + .4, .35, 3.12, .016, 'black')
# escalones traseros
for s in (-1, 1):
    for i, (h, z) in enumerate(((.367, -1.06), (.183, -1.38))):
        for k in (-1, 1): K.box(s * 4.78 + k * .225, h / 2, z + .0, .44, h, .33, 'stone', bevel=.018)
    for k in (-1, 1):        # zancas y barandilla
        K.box(s * 4.78 + k * .52, .22, -1.2, .14, .44, .7, 'stone', bevel=.02)
    K.tube([(s * 4.78 + s * .52, .4, -1.5), (s * 4.78 + s * .52, 1.12, -1.5), (s * 4.78 + s * .52, 1.42, -.95), (s * 4.78 + s * .52, .55, -.95)], .018, 'iron', 8)
    K.ball(s * 5.3, 1.15, -1.5, .032, 'brass', 10, 6)

# ───────────── Muros ─────────────
def arch(cx, w, y0, y1, rise, n=10):
    """Hueco con arco rebajado: contorno antihorario."""
    p = [(cx - w / 2, y0), (cx + w / 2, y0)]
    if rise <= 0: return p + [(cx + w / 2, y1), (cx - w / 2, y1)]
    r = (w * w / 4 + rise * rise) / (2 * rise); a = math.asin(w / 2 / r)
    return p + [(cx + r * math.sin(a - 2 * a * i / n), y1 - r + r * math.cos(a - 2 * a * i / n) + rise) for i in range(n + 1)]

def surround(cx, w, y0, y1, rise, z=0, keystone=True, jamb=True):
    """Arco de dovelas de ladrillo, clave de piedra y jambas de sillería dentada."""
    r = (w * w / 4 + rise * rise) / (2 * rise); a = math.asin(w / 2 / r); n = max(7, int(2 * a * r / .078)) | 1
    for i in range(n):
        t = -a + 2 * a * (i + .5) / n; rr = r + .125
        if keystone and i == n // 2: K.box(cx, y1 - r + rise + rr + .01, z + .03, .15, .31, .1, 'stone', bevel=.016); continue
        if keystone and abs(i - n // 2) == 1: t += math.copysign(.035 / r, t)
        K.box(cx + rr * math.sin(t), y1 - r + rise + rr * math.cos(t), z + .012, 2 * a * r / n - .006, .24, .06, 'rowlock', rot=(0, 0, -t), bevel=.007, hide=(2, -1))
    if jamb:
        y = y0; k = 0
        while y < y1 - .02:
            h = min(.24, y1 - y); h = y1 - y if y1 - y - h < .1 else h
            for s in (-1, 1): L = .2 if k % 2 else .12; K.box(cx + s * (w / 2 + L / 2 - .01), y + h / 2, z + .008, L, h - .008, .07, 'stone', bevel=.012, hide=(2, -1))
            y += h; k += 1

def window(cx, w=.92, y0=SILL, y1=2.72, rise=.14, shutters=False, planter=False):
    out = arch(cx, w, y0, y1, rise); t = .06
    inn = arch(cx, w - 2 * t, y0 + t, y1 - .01, rise * .82)
    K.prism(out, .07, 'cream', holes=[inn], z0=-.17, bevel=.01, back=False)
    ym = y0 + (y1 - y0) * .55
    K.box(cx, ym, -.115, w - .1, .06, .06, 'cream', bevel=.008); K.box(cx, (y0 + y1 + rise) / 2, -.13, .045, y1 - y0 + rise - .06, .045, 'cream', bevel=.006)
    for s in (-1, 1):
        K.box(cx + s * w * .235, (y0 + ym) / 2, -.135, .02, ym - y0 - .08, .025, 'cream', bevel=0)
        K.box(cx + s * w * .235, (ym + y1) / 2 + .03, -.135, .02, y1 - ym + .02, .025, 'cream', bevel=0)
    for yy in ((y0 + ym) / 2, (ym + y1) / 2 + .02): K.box(cx, yy, -.135, w - .1, .02, .025, 'cream', bevel=0)
    K.box(cx + .05, ym + .045, -.075, .05, .03, .03, 'brass', bevel=.005)
    glass(out, -.155)
    K.box(cx, y0 - .045, .05, w + .3, .09, .26, 'stone', bevel=.02); K.box(cx, y0 - .1, .035, w + .16, .03, .14, 'stone', bevel=.01)
    surround(cx, w, y0 + .01, y1, rise)
    if shutters:
        for s in (-1, 1):
            x = cx + s * (w / 2 + .235); W = w / 2 - .02; H = y1 - y0 + .04; yc = (y0 + y1) / 2 + .02
            for q in (-1, 1): K.box(x + q * (W / 2 - .03), yc, .075, .06, H, .04, 'green', bevel=.006)
            for q in (-1, 0, 1): K.box(x, yc + q * (H / 2 - .035), .075, W - .12, .07, .038, 'green', bevel=.005)
            for q in range(22):
                yy = yc - H / 2 + .1 + q * (H - .2) / 21
                if abs(yy - yc) > .045: K.box(x, yy, .073, W - .12, .042, .008, 'green', rot=(-.6, 0, 0), bevel=0, grain=0)
            for q in (-1, 1): K.box(cx + s * (w / 2 + .1), yc + q * H * .34, .1, .2, .03, .012, 'black', bevel=.003); K.cyl(cx + s * (w / 2 + .02), yc + q * H * .34, .09, .014, .07, 'black', segs=8)
    if planter: flowerbox(cx, y0 - .02, .19, w - .04)

# ───── Plantas
def leaf(x, y, z, L, w, yaw, pitch, mat):
    c, s = math.cos(yaw), math.sin(yaw); cp, sp = math.cos(pitch), math.sin(pitch)
    d = V((c * cp, sp, s * cp)); sd = V((-s, 0, c)); up = sd.cross(d); up = -up if up.y < 0 else up; p = V((x, y, z)); m = p + d * L * .5
    q = [p, m + sd * w - up * w * .3, p + d * L - up * L * .16, m - sd * w - up * w * .3, m]
    f = [[0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]]; nn = (up + V((0, .5, 0))).normalized()
    f = [t if (q[t[1]] - q[t[0]]).cross(q[t[2]] - q[t[0]]).dot(up) > 0 else t[::-1] for t in f]
    q = [V((max(-7, min(7, a.x)), max(.004, a.y), min(3.2, a.z))) for a in q]; K.emit(q, f, [[(0, 0)] * 3] * 4, [[nn] * 3] * 4, mat)
def bloom(x, y, z, r, mat):
    a0 = R(0, 6)
    for k in range(5): a = a0 + k * 1.2566; leaf(x, y, z, r, r * .42, a, .35, mat)
    K.rivet(x, y + r * .05, z, r * .3, 'yellow', 'y', 5)
def bush(x, y, z, r, n, flowers=6, petals=('pink', 'petalw', 'lila'), sx=1.0):
    for i in range(n):
        a = R(0, 6.28); e = R(-.1, 1.4); q = r * R(.25, .9)
        leaf(x + math.cos(a) * q * math.cos(e) * sx, y + q * max(0, math.sin(e)) * .9, z + math.sin(a) * q * math.cos(e), r * R(.35, .6), r * R(.1, .17), a + R(-.5, .5), e * .6 + R(-.4, .3), 'leaf' if random.random() < .6 else 'leaf2')
    for i in range(flowers):
        a = R(0, 6.28); q = r * math.sqrt(R(0, 1)) * .9; bloom(x + math.cos(a) * q * sx, y + r * (.95 - .55 * (q / r) ** 2) + R(0, .04), z + math.sin(a) * q, r * R(.2, .27), random.choice(petals))
def pot(x, z, r=.17, y=F, n=60, fl=9, petals=('pink', 'petalw', 'lila')):
    K.lathe([(0, 0), (r * .68, 0), (r * .92, r * 1.45), (r * 1.08, r * 1.45), (r * 1.1, r * 1.78), (r * .95, r * 1.78), (r * .92, r * 1.6), (0, r * 1.6)], 'pot', 18, at=(x, y + .02, z)); K.lathe([(0, 0), (r * .95, 0), (r * 1.05, .03), (r * .9, .03)], 'pot', 18, at=(x, y, z))
    bush(x, y + r * 1.7, z, r * 1.35, n, fl, petals)
def flowerbox(cx, y, z, w):
    K.box(cx, y - .13, z, w, .2, .2, 'green', bevel=.012); K.box(cx, y - .025, z, w + .03, .025, .23, 'green', bevel=.006); K.box(cx, y - .02, z, w - .06, .02, .16, 'soil', bevel=0)
    for s in (-1, 1): K.tube([(cx + s * w * .36, y - .3, z - .12), (cx + s * w * .36, y - .25, z + .02), (cx + s * w * .36, y - .22, z + .1)], .009, 'black', 6)
    n = max(2, round(w / .22))
    for i in range(n): bush(cx - w / 2 + (i + .5) * w / n, y - .01, z, .14, 26, 4)

# ───── Muros propiamente dichos: contorno con huecos reales, sillares abajo, ladrillo arriba
GW = 1.25                       # media anchura del piñón del reloj
def ashlar(x0, x1, y0, y1, gaps=(), course=.235, z=.035):
    n = round((y1 - y0) / course); h = (y1 - y0) / n
    for c in range(n):
        y = y0 + (c + .5) * h; segs = [(x0, x1)]
        for a, b, ya, yb in gaps:
            if y + h / 2 > ya + .02 and y - h / 2 < yb - .02: segs = [q for l, r in segs for q in ((l, min(r, a)), (max(l, b), r)) if q[1] - q[0] > .05]
        for l, r in segs:
            x = l; first = True
            while x < r - .02:
                w = R(.36, .62) * (.55 if first and c % 2 else 1); w = r - x if r - x - w < .2 else w; first = False
                K.box(x + w / 2, y, z - .05 + R(-.006, .008), w - .012, h - .012, .1, 'stone', bevel=.018, hide=(2, -1)); x += w
def wall(length, holes, gable=None, y0=.0):
    H = length / 2; p = [(-H, y0), (H, y0), (H, WT)]
    if gable: p += [(gable, WT), (0, WT + gable * TAN), (-gable, WT)]
    p.append((-H, WT)); K.prism(p, .3, 'brick', holes=holes, z0=-.3, off=(.13, .02), back=False)

FW = [(-3.1, .92), (1.78, .92), (3.2, .92)]; TQ = (-1.52, .86, 1.55, 2.5)
with K.at(0, 0, HZ):          # fachada al andén
    wall(2 * HX - .012, [arch(x, w, SILL, 2.72, .14) for x, w in FW] + [arch(0, 1.3, F - .02, 2.72, .2), arch(TQ[0], TQ[1], TQ[2], TQ[3], .1)], GW)
    ashlar(-HX - .03, HX + .03, F - .02, 1.4, [(-.76, .76, 0, 9)])
    for x, w in FW: window(x, w)
with K.at(0, 0, -HZ, ry=pi):  # calle
    wall(2 * HX - .012, [arch(x, .92, SILL, 2.72, .14) for x in (-2.7, 2.7)] + [arch(0, 1.05, F - .02, 2.72, .16)])
    ashlar(-HX - .03, HX + .03, 0, 1.4, [(-.63, .63, .5, 9)])
    for x in (-2.7, 2.7): window(x, shutters=True, planter=True)
for s in (-1, 1):
    with K.at(s * HX, 0, 0, ry=s * pi / 2):
        wall(2 * HZ - .012, [arch(0, .92, SILL, 2.72, .14)]); ashlar(-HZ - .03, HZ + .03, F - .1, 1.4)
        window(0, shutters=True)
        # hastial de tablas solapadas verticales con tapajuntas y óculo
        n = 20; w = 2 * HZ / n
        for i in range(n):
            x = -HZ + (i + .5) * w; ha = (HZ - abs(x - w / 2)) * TAN; hb = (HZ - abs(x + w / 2)) * TAN
            K.prism([(x - w / 2 + .004, WT), (x + w / 2 - .004, WT), (x + w / 2 - .004, WT + max(.01, hb)), (x - w / 2 + .004, WT + max(.01, ha))], .05, 'green', z0=-.03 + R(0, .006), bevel=.005, swap=True, back=False)
            if 0 < i: K.box(x - w / 2, WT + min((HZ - abs(x - w / 2)) * TAN / 2, 9), .032, .032, (HZ - abs(x - w / 2)) * TAN, .018, 'green', bevel=.004)
        K.box(0, WT + .01, .03, 2 * HZ + .1, .13, .1, 'cream', bevel=.015)
        circ = lambda r, k=24: [(r * math.cos(2 * pi * i / k), WT + .52 + r * math.sin(2 * pi * i / k)) for i in range(k)]
        K.prism(circ(.27), .05, 'cream', holes=[circ(.2)], z0=.03, bevel=.012, back=False); glass(circ(.21), .032)
        K.box(0, WT + .52, .055, .02, .4, .02, 'cream', bevel=0); K.box(0, WT + .52, .055, .4, .02, .02, 'cream', bevel=0)
# imposta, esquinas de sillería, dentículos y cornisa
def band(y, h, out, mat='stone', skip=(), n=9):
    for zs in (1, -1):
        L = 2 * HX + 2 * out
        for i in range(n):
            x = -L / 2 + (i + .5) * L / n
            segs = [(x - L / n / 2, x + L / n / 2)]
            if zs > 0:
                for a, b in skip: segs = [q for l, r in segs for q in ((l, min(r, a)), (max(l, b), r)) if q[1] - q[0] > .03]
            if zs < 0 and skip: segs = [q for l, r in segs for q in ((l, min(r, -.63)), (max(l, .63), r)) if q[1] - q[0] > .03]
            for l, r in segs: K.box((l + r) / 2, y, zs * (HZ + out / 2 - .05), r - l - .008, h, out + .1, mat, bevel=.014)
    for xs in (1, -1):
        for i in range(3): K.box(xs * (HX + out / 2 - .05), y, -HZ + (i + .5) * 2 * HZ / 3, out + .1, h, 2 * HZ / 3 - .008, mat, bevel=.014)
band(1.435, .075, .06, skip=[(-.76, .76)])
for xs in (-1, 1):
    for zs in (-1, 1):
        y = 1.475; k = 0
        while y < 3.72:
            a, b = (.4, .24) if k % 2 else (.24, .4)
            K.box(xs * (HX + .025 - a / 2), y + .117, zs * (HZ + .025 - b / 2), a, .226, b, 'stone', bevel=.016); y += .2345; k += 1
band(3.80, .1, .07)
for i in range(58):
    x = -HX + .1 + i * (2 * HX - .2) / 57
    for zs in (1, -1): K.box(x, 3.71, zs * (HZ + .025), .075, .075, .06, 'rowlock', bevel=0)

# ───────────── Puertas ─────────────
def door(w, y1, rise, col='green'):
    z = -.15; fr = .07
    K.prism(arch(0, w, F, y1, rise), .09, 'cream', holes=[arch(0, w - 2 * fr, F + .001, y1 - .02, rise * .8)], z0=z - .02, bevel=.012, back=False)
    top = 2.52; lw = (w - 2 * fr) / 2 - .004; H = top - F - .03
    K.box(0, top + .02, z + .03, w - .1, .07, .1, 'cream', bevel=.01)
    glass(arch(0, w - .08, top, y1, rise), z)
    for q in (-.25, 0, .25): K.box(q * w * .9, (top + y1 + rise) / 2, z + .03, .025, y1 + rise - top - .02, .03, 'cream', bevel=0)
    for s in (-1, 1):
        cx = s * (lw / 2 + .002); yc = F + .02 + H / 2
        for q in (-1, 1): K.box(cx + q * (lw / 2 - .045), yc, z, .09, H, .05, col, bevel=.008)
        for y, h in ((F + .1, .16), (F + .82, .12), (top - .06, .1)): K.box(cx, y, z, lw - .18, h, .048, col, bevel=.006)
        K.box(cx, F + .46, z - .01, lw - .17, .62, .02, col, bevel=0); K.box(cx, F + .46, z + .004, lw - .26, .46, .03, col, bevel=.02)      # cuarterón
        glass([(cx - lw / 2 + .08, F + .86), (cx + lw / 2 - .08, F + .86), (cx + lw / 2 - .08, top - .1), (cx - lw / 2 + .08, top - .1)], z - .005)
        K.box(cx, F + 1.4, z + .012, .018, 1.0, .02, col, bevel=0)
        for q in (1.2, 1.55): K.box(cx, F + q, z + .012, lw - .18, .018, .02, col, bevel=0)
        K.box(cx, F + .13, z + .028, lw - .06, .16, .006, 'brass', bevel=.002)                                                               # rodapié
        for y in (F + .3, F + 1.75): K.cyl(s * (lw + .01), y, z + .03, .014, .11, 'brass', segs=8)
    K.box(.075, F + .98, z + .03, .05, .2, .01, 'brass', bevel=.004); K.tube([(.075, F + 1.0, z + .035), (.075, F + 1.0, z + .09), (.17, F + 1.0, z + .09)], .011, 'brass', 7, smooth=3); K.box(-.03, yc, z + .03, .05, H, .02, col, bevel=.006)
    K.box(-.075, F + .98, z + .03, .05, .2, .01, 'brass', bevel=.004); K.ball(-.075, F + 1.0, z + .07, .026, 'brass', 10, 6)
with K.at(0, 0, HZ):
    door(1.3, 2.72, .2); surround(0, 1.3, F, 2.72, .2); K.box(0, F + .012, -.02, 1.3, .06, .34, 'stone', bevel=.015)
    K.box(0, F + .012, .42, 1.0, .02, .5, 'leather', bevel=.006)
    # placa SALA DE ESPERA
    K.box(.98, 2.1, .03, .34, .2, .02, 'blue', bevel=.005)
    for t, y, z_ in (('SALA DE', 2.135, .06), ('ESPERA', 2.065, .06)):
        with K.at(.98, y, .04): K.text(t, z_, .004, 'white', res=1, width=.29)
with K.at(0, 0, -HZ, ry=pi):
    door(1.05, 2.72, .16); surround(0, 1.05, F, 2.72, .16)
    K.box(0, F - .05, -.03, 1.05, .1, .34, 'stone', bevel=.015)
    for i in range(2): h = .367 - .183 * i; K.box(0, h / 2, .11 + .115 * i, 1.35 + .3 * i, h, .2 + .23 * i, 'stone', bevel=.018)
    # tejadillo de la puerta trasera con ménsulas
    for s in (-1, 1): K.tube([(s * .75, 2.95, .02), (s * .75, 3.0, .2), (s * .75, 3.2, .36)], .022, 'iron', 8, smooth=4)
    K.box(0, 3.28, .205, 1.8, .04, .43, 'zinc', rot=(.25, 0, 0), bevel=.008)
    for i in range(7): K.box(-.86 + i * .287, 3.305, .205, .018, .03, .43, 'zinc', rot=(.25, 0, 0), bevel=0)

# ───────────── Taquilla ─────────────
with K.at(TQ[0], 0, HZ):
    w = TQ[1]; y0, y1 = TQ[2], TQ[3]
    K.prism(arch(0, w, y0, y1, .1), .1, 'dark', holes=[arch(0, w - .12, y0 + .05, y1 - .02, .08)], z0=-.13, bevel=.012, back=False); glass(arch(0, w, y0, y1, .1), -.15)
    surround(0, w, y0, y1, .1)
    K.box(0, y0 - .02, .11, w + .34, .05, .42, 'dark', bevel=.014); K.box(0, y0 - .06, .06, w + .2, .04, .25, 'dark', bevel=.01)
    for s in (-1, 1):
        with K.at(s * .42, y0 - .33, .02, ry=-pi / 2):
            K.prism([(0, 0), (.05, .02), (.09, .1), (.2, .2), (.25, .25), (.25, .27), (0, .27)], .055, 'dark', z0=-.027, bevel=.008)
    for i in range(9): x = -.32 + i * .08; K.cyl(x, y0 + .56, -.05, .008, .84, 'brass', segs=7) if abs(x) > .17 else K.cyl(x, y0 + .7, -.05, .008, .56, 'brass', segs=7)
    for y in (y0 + .42, y0 + .72): K.tube([(-.36, y, -.05), (.36, y, -.05)], .01, 'brass', 7)
    K.tube([(-.17, y0 + .03, -.05), (-.17, y0 + .28, -.05), (-.1, y0 + .37, -.05), (0, y0 + .4, -.05), (.1, y0 + .37, -.05), (.17, y0 + .28, -.05), (.17, y0 + .03, -.05)], .011, 'brass', 7, smooth=3)
    K.lathe([(0, 0), (.09, 0), (.11, .018), (.1, .022), (.05, .01), (0, .01)], 'brass', 18, at=(0, y0 + .006, .06))          # platillo del cambio
    K.lathe([(0, 0), (.035, 0), (.035, .02), (.03, .045), (0, .055)], 'brass', 12, at=(.3, y0 + .006, .1)); K.ball(.3, y0 + .066, .1, .008, 'brass', 6, 4)     # timbre
    K.box(0, 3.03, .035, .98, .2, .03, 'dark', bevel=.01); K.box(0, 3.03, .05, .92, .145, .012, 'cream', bevel=.004)
    with K.at(0, 3.03, .056): K.text('BILLETES', .13, .008, 'red', res=2, width=.84)
# tablón de horarios
with K.at(-2.3, 2.05, HZ):
    K.box(0, 0, .03, .5, .86, .04, 'dark', bevel=.012); K.box(0, -.02, .052, .42, .7, .01, 'white', bevel=.003); K.box(0, .4, .055, .5, .09, .05, 'dark', bevel=.012)
    with K.at(0, .27, .057): K.text('HORARIOS', .065, .003, 'black', res=1, width=.36)
    for i, (h, d) in enumerate((('7:15', 'VALLE'), ('9:40', 'PUERTO'), ('12:05', 'MOLINO'), ('16:30', 'BOSQUE'), ('19:50', 'VALLE'), ('22:10', 'LUNA'))):
        with K.at(-.12, .17 - i * .085, .057): K.text(h, .05, .002, 'red', font=SANS, res=1)
        with K.at(.08, .17 - i * .085, .057): K.text(d, .045, .002, 'black', font=SANS, res=1)
        K.box(0, .13 - i * .085, .058, .36, .003, .001, 'black', bevel=0)

# ───────────── Tejado de teja árabe, pieza a pieza ─────────────
def barrel(p0, p1, up, r0, r1, a0=8, a1=172, segs=5, th=.013, mat='teja', mouth=True):
    """Teja curva de p0 (boca, borde visto) a p1. Ángulos sobre `side→up`; a>180 = canal."""
    p0, p1, up = V(p0), V(p1), V(up); d = (p1 - p0).normalized(); sd = d.cross(up).normalized(); up = sd.cross(d); o = (R(0, 1), R(0, 1)); k = UV['teja']; L = (p1 - p0).length
    an = [math.radians(a0 + (a1 - a0) * i / segs) for i in range(segs + 1)]; dr = [sd * math.cos(a) + up * math.sin(a) for a in an]; ch = a0 > 180; rin = (lambda r: r - th) if not ch else (lambda r: r)
    out = [p0 + q * (r0 if not ch else r0 - th) for q in dr]; bk = [p1 + q * (r1 if not ch else r1 - th) for q in dr]; lip = [p0 + q * ((r0 - th) if not ch else r0) for q in dr]
    v = out + bk + lip; n = segs + 1; f, u, nn = [], [], []; sg = -1 if ch else 1
    for i in range(segs):
        q = [i, i + 1, n + i + 1, n + i]; ns = [dr[i] * sg, dr[i + 1] * sg, dr[i + 1] * sg, dr[i] * sg]; uu = [(an[i] * r0 * k + o[0], o[1]), (an[i + 1] * r0 * k + o[0], o[1]), (an[i + 1] * r0 * k + o[0], L * k + o[1]), (an[i] * r0 * k + o[0], L * k + o[1])]
        if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(ns[0]) < 0: q.reverse(); ns.reverse(); uu.reverse()
        f.append(q); nn.append(ns); u.append(uu)
        if not mouth: continue
        q = [i, i + 1, 2 * n + i + 1, 2 * n + i]; uu = [(an[i] * r0 * k + o[0], o[1]), (an[i + 1] * r0 * k + o[0], o[1]), (an[i + 1] * r0 * k + o[0], .02 + o[1]), (an[i] * r0 * k + o[0], .02 + o[1])]
        if (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]).dot(-d) < 0: q.reverse(); uu.reverse()
        f.append(q); nn.append([-d] * 4); u.append(uu)
    K.emit(v, f, u, nn, mat)

PX, EXPO, TL = .182, .262, .36
def tile_slope(x0, x1, length, keep):
    """Faldón en coordenadas locales: x a lo ancho, y normal, -z hacia la cumbrera. keep(x, d) decide qué teja se pone."""
    n = round((x1 - x0) / PX); px = (x1 - x0) / n; rows = math.ceil((length - .04) / EXPO)
    for r in range(rows):
        d = r * EXPO - .03; L = min(TL, length - d)
        for i in range(n + 1):
            j = lambda: R(-.005, .005)
            if i < n:
                x = x0 + (i + .5) * px
                if keep(x, d): barrel((x + j(), .098, -d - .02 + j()), (x + j(), .078, -d - L), (0, 1, 0), .088, .078, 205, 335, 3, mouth=r == 0)
            x = x0 + i * px
            if keep(x, d): barrel((x + j(), .062 + R(0, .004), -d + j()), (x + j(), .036, -d - L), (0, 1, 0), .083, .07)
SL = EZ / math.cos(A); GH = GW + .2; GRY = WT + GW * TAN + .10; GSL = GH / math.cos(A); GZ = 1.86
for s in (1, -1):
    with K.at(0, 0, 0, ry=0 if s > 0 else pi), K.at(0, RY - EZ * TAN, EZ, rx=A):
        # tablero, cabios vistos con talla y tabla de alero
        if s > 0:
            for q in (-1, 1): K.box(q * (GH + EX) / 2, -.02, -SL / 2, EX - GH, .035, SL, 'wood', bevel=0)
            K.box(0, -.02, -SL * .75, 2 * GH, .035, SL * .5, 'wood', bevel=0)
        else: K.box(0, -.02, -SL / 2, 2 * EX, .035, SL, 'wood', bevel=0)
        for i in range(21):
            x = -EX + .12 + i * (2 * EX - .24) / 20
            if s < 0 or abs(x) > GH - .02:
                with K.at(x, -.04, 0, ry=pi / 2): K.prism([(.03, 0), (.03, -.05), (.07, -.08), (.13, -.115), (.52, -.115), (.52, 0)], .07, 'dark', z0=-.035, bevel=.006)
        tile_slope(-EX + .09, EX - .09, SL, (lambda x, d: True) if s < 0 else (lambda x, d: abs(x) > (EZ - d * math.cos(A)) - (RY - GRY) / TAN - .16))
    # canalón, palomillas y bajante
    with K.at(0, 0, 0, ry=0 if s > 0 else pi):
        gy, gz = RY - EZ * TAN - .02, EZ + .05
        for a, b in (((-EX, -GH - .02), (GH + .02, EX)) if s > 0 else ((-EX, EX),)):
            K.lathe([(.058, a), (.058, b)], 'zinc', 9, 'X', (0, gy, gz), arc=(-pi / 2, pi / 2)); K.tube([(a, gy, gz + .058), (b, gy, gz + .058)], .008, 'zinc', 6)
            for e in (a, b): K.lathe([(0, 0), (.058, 0)], 'zinc', 12, 'X', (e, gy - .0, gz), arc=(-pi / 2, pi / 2))
            m = int((b - a) / .75)
            for i in range(m + 1):
                x = a + .06 + i * (b - a - .12) / m; K.tube([(x, gy + .004, gz + .062), (x, gy - .045, gz + .046), (x, gy - .066, gz), (x, gy - .045, gz - .046), (x, gy + .02, gz - .07)], .006, 'black', 5)
        for q in (-1, 1):
            x = q * (HX - .13) if s < 0 else q * (HX + .06); w = HZ + .075
            K.tube([(x, gy - .05, gz), (x, gy - .16, gz), (x, gy - .34, w), (x, gy - .5, w), (x, (F if s > 0 else 0) + .22, w), (x, (F if s > 0 else 0) + .08, w + .02), (x, (F if s > 0 else 0) + .05, w + .12)], .036, 'zinc', 10)
            K.lathe([(.036, 0), (.06, .06), (.06, .08)], 'zinc', 12, at=(x, gy - .14, gz))
            for y in (1.3, 2.2, 3.0): K.lathe([(.036, -.02), (.045, -.02), (.045, .02), (.036, .02)], 'black', 12, at=(x, y, w)); K.box(x, y, w - .05, .02, .03, .05, 'black', bevel=0)
# piñón del reloj
for s in (-1, 1):
    with K.at(0, 0, 0, ry=s * pi / 2), K.at(0, GRY - GH * TAN, GH, rx=A):
        # local x = -s·Z del juego
        zc = (GZ + .35) / 2; K.box(-s * zc, -.02, -GSL / 2, GZ - .35, .03, GSL, 'wood', bevel=0)
        def keep(x, d, s=s):
            z = -s * x; y = GRY - GH * TAN + d * math.sin(A); return z > (RY - y) / TAN - .1
        a, b = sorted((-s * .1, -s * (GZ - .07))); tile_slope(a, b, GSL, keep)
def ridge(p0, p1, r=.115, L=.34):
    p0, p1 = V(p0), V(p1); n = round((p1 - p0).length / L); d = (p1 - p0) / n
    for i in range(n): a = p0 + d * i; barrel(a - d * .06, a + d * 1.02 - V((0, .014, 0)), (0, 1, 0), r + .006, r - .006, 2, 178, 7, .016)
ridge((-EX - .0, RY + .035, 0), (EX, RY + .035, 0)); ridge((0, GRY + .035, GZ), (0, GRY + .035, .28))
for s in (-1, 1): K.box(0, RY + .0, s * .1, 2 * EX - .04, .05, .1, 'joint', rot=(s * A, 0, 0), bevel=0)
# tabicas caladas en los hastiales
def barge(half, rise_y, z, mat='cream'):
    for s in (-1, 1):
        with K.at(0, rise_y, z, s=(s, 1, 1)), K.at(0, 0, 0, rz=-A):
            L = half / math.cos(A); n = int(L / .15); p = [(0, 0), (0, -.13)]
            for i in range(n):
                a = i * L / n; w = L / n; p += [(a + w * .15, -.15), (a + w * .35, -.19), (a + w * .5, -.2), (a + w * .65, -.19), (a + w * .85, -.15)]
            p += [(L, -.13), (L, 0)]; K.prism(p, .035, mat, bevel=.006, swap=False)
    K.box(0, rise_y - .09, z + .03, .1, .22, .06, mat, bevel=.012); K.ball(0, rise_y - .22, z + .03, .04, mat, 10, 6); 
for s in (-1, 1):
    with K.at(0, 0, 0, ry=s * pi / 2): barge(EZ - .02, RY + .02, EX - .045)
barge(GH - .02, GRY + .02, GZ - .045)
K.tube([(0, GRY + .1, GZ - .03), (0, GRY + .62, GZ - .03)], [.02, .008], 'black', 8); K.ball(0, GRY + .25, GZ - .03, .04, 'brass', 12, 8); K.ball(0, GRY + .63, GZ - .03, .018, 'brass', 8, 6)
with K.at(0, GRY + .46, GZ - .03, ry=.5):       # veleta: flecha y locomotora mínima
    K.tube([(-.24, 0, 0), (.24, 0, 0)], .007, 'black', 6); K.prism([(.24, -.035), (.33, 0), (.24, .035)], .008, 'black', z0=-.004); K.prism([(-.3, .05), (-.22, 0), (-.3, -.05), (-.25, 0)], .008, 'black', z0=-.004)
    K.prism([(-.13, .01), (.13, .01), (.13, .07), (.1, .07), (.1, .12), (.07, .12), (.07, .07), (-.03, .07), (-.03, .13), (-.13, .13)], .008, 'black', z0=-.004)

# ───────────── Reloj ─────────────
with K.at(0, 4.27, HZ):
    K.lathe([(.47, -.02), (.47, .05), (.43, .085), (.39, .085), (.37, .06)], 'stone', 40, 'Z', crease=30)
    K.lathe([(.375, .0), (.375, .11), (.355, .125), (.335, .11), (.335, .07)], 'brass', 40, 'Z'); K.lathe([(.34, .075), (0, .075)], 'white', 40, 'Z')
    for i in range(60):
        a = i * pi / 30; r = .312; K.box(r * math.sin(a), r * math.cos(a), .077, .012 if i % 5 == 0 else .005, .028 if i % 5 == 0 else .018, .004, 'black', rot=(0, 0, -a), bevel=0)
    for i, t in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
        a = i * pi / 6
        with K.at(.25 * math.sin(a), .25 * math.cos(a), .075, rz=-a): K.text(t, .072, .003, 'black', res=1, width=.085)
    for a, L, w in ((-(10 + 9 / 60) * pi / 6, .17, .02), (-9 * pi / 30, .26, .014)):
        with K.at(0, 0, .083 + (L > .2) * .008, rz=a): K.prism([(-w * .6, -.06), (w * .6, -.06), (w, L * .72), (0, L), (-w, L * .72)], .005, 'black')
    K.lathe([(.022, .07), (.022, .1), (0, .105)], 'brass', 12, 'Z')

# ───────────── Chimenea ─────────────
cx, cz = 2.5, -.55
K.box(cx, 5.1, cz, .66, 1.75, .5, 'brick', bevel=0, off=(.1, .02))
for y, e in ((5.86, .04), (5.94, .08), (6.02, .12)):
    K.box(cx, y, cz, .66 + 2 * e, .078, .5 + 2 * e, 'brick', bevel=.008, off=(.1, .021))
K.box(cx, 6.1, cz, .98, .08, .82, 'stone', bevel=.02); K.box(cx, 6.16, cz, .7, .06, .55, 'joint', bevel=.025)
for s in (-1, 1): K.lathe([(.11, 0), (.12, .03), (.095, .07), (.085, .3), (.11, .33), (.11, .37), (.075, .37), (.07, .1)], 'pot', 16, at=(cx + s * .17, 6.17, cz))
for i in range(4): K.box(cx + (.35 if i % 2 else -.35), RY - abs(cz) * TAN + .07 - (i // 2) * .22 + .12, cz + .14 - (i // 2) * .27, .02, .2, .28, 'zinc', bevel=.003)
K.box(cx, RY - .28 * TAN + .08, cz + .27, .74, .2, .03, 'zinc', bevel=.004)

# ───────────── Marquesina ─────────────
CX, CZ0, CZ1 = 4.72, HZ, 3.14; CY0, CY1 = 3.4, 3.12; CA = math.atan((CY0 - CY1) / (CZ1 - CZ0)); CL = (CZ1 - CZ0) / math.cos(CA); CM = ((CY0 + CY1) / 2, (CZ0 + CZ1) / 2)
COLS, CPZ = (-4.3, -1.45, 1.45, 4.3), 2.72
with K.at(0, CM[0], CM[1], rx=CA):
    nb = 12
    for i in range(nb): K.box(0, .0, -CL / 2 + (i + .5) * CL / nb, 2 * CX, .022, CL / nb - .006, 'cream', bevel=.004)
    K.box(0, .026, 0, 2 * CX + .06, .02, CL + .04, 'zinc', bevel=.004)
    for i in range(20): K.box(-CX + .02 + i * (2 * CX - .04) / 19, .05, 0, .018, .04, CL + .03, 'zinc', bevel=.004)
    for i in range(15): K.box(-CX + .06 + i * (2 * CX - .12) / 14, -.055, 0, .06, .09, CL - .02, 'green', bevel=.008)
K.box(0, CY0 - .1, HZ + .04, 2 * CX - .02, .14, .09, 'green', bevel=.012)
yb = CY0 - (CPZ - CZ0) * math.tan(CA) - .17; K.box(0, yb, CPZ, 2 * CX - .1, .14, .11, 'green', bevel=.014)
K.box(0, CY1 - .02, CZ1 + .0, 2 * CX + .06, .1, .035, 'green', bevel=.008)
for s in (-1, 1): K.box(s * (CX + .012), CM[0] - .02, CM[1], .035, .1, CL, 'green', rot=(CA, 0, 0), bevel=.008)
pick = lambda w, h: [(-w / 2, 0), (-w / 2, -h + .06), (-w * .2, -h + .03), (0, -h), (w * .2, -h + .03), (w / 2, -h + .06), (w / 2, 0)]      # cenefa recortada
def valance(L, mats=('cream', 'green')):
    n = round(L / .1)
    for i in range(n):
        with K.at(-L / 2 + (i + .5) * L / n, 0, 0): K.prism(pick(L / n - .006, .23 if i % 2 else .19), .018, mats[i % 2], z0=-.009, swap=True)
with K.at(0, CY1 - .05, CZ1 + .0): valance(2 * CX)
for s in (-1, 1):
    with K.at(s * (CX + .01), 0, 0, ry=s * pi / 2):
        n = 15
        for i in range(n):
            x = -CZ1 + (i + .5) * (CZ1 - CZ0) / n if s > 0 else CZ0 + (i + .5) * (CZ1 - CZ0) / n
            with K.at(x, CY0 - (abs(x) - CZ0) * math.tan(CA) - .05, 0): K.prism(pick(.1, .23 if i % 2 else .19), .018, 'green' if i % 2 else 'cream', z0=-.009, swap=True)
def scroll(w, h, r=.013):
    """Ménsula de forja en el plano XY: sale de (0,-h) en la columna hasta (w,0) bajo la viga."""
    K.tube([(0, -h, 0), (w * .1, -h * .55, 0), (w * .4, -h * .2, 0), (w, -.01, 0)], r * 1.4, 'iron', 6, smooth=5); K.tube([(.0, -.012, 0), (w, -.012, 0)], r, 'iron', 6)
    c = V((w * .3, -h * .27 + .015, 0)) * .8; q = min(w, h) * .16
    K.tube([(c.x + q * (1 - t / 16 * .8) * math.cos(t * .75 + 2.4), c.y + q * (1 - t / 16 * .8) * math.sin(t * .75 + 2.4), 0) for t in range(17)], r * .8, 'iron', 5)
    c2 = V((w * .62, -h * .125, 0)); K.ring(c2.x, c2.y + .005, 0, q * .42, r * .7, 'iron', 'Z', 8, 4); K.ring(w * .1, -h * .3, 0, q * .5, r * .7, 'iron', 'Z', 8, 4)
for x in COLS:
    top = yb - .07
    K.box(x, F + .06, CPZ, .3, .12, .3, 'stone', bevel=.02)
    K.lathe([(.12, .12), (.12, .17), (.095, .2), (.095, .3), (.11, .32), (.11, .35), (.07, .4), (.062, .9), (.075, .92), (.075, .96), (.058, .98), (.046, top - F - .3), (.06, top - F - .28), (.06, top - F - .25), (.048, top - F - .22), (.075, top - F - .1), (.09, top - F - .06), (.09, top - F - .04)], 'iron', 16, at=(x, F, CPZ))
    for i in range(8): a = i * pi / 4; K.tube([(x + .064 * math.cos(a), F + .42, CPZ + .064 * math.sin(a)), (x + .056 * math.cos(a), F + .9, CPZ + .056 * math.sin(a))], .009, 'iron', 5)
    K.box(x, top - .02, CPZ, .22, .04, .22, 'iron', bevel=.008)
    for a in range(4): K.bolt(x + (.085 if a % 2 else -.085), F + .12, CPZ + (.085 if a // 2 else -.085), .014, 'black', 'y')
    for ry, w in ((0, .62), (pi, .62), (-pi / 2, .36), (pi / 2, .8)):
        if abs(x) > 4 and ((ry == 0 and x > 0) or (ry == pi and x < 0)): w = .36
        with K.at(x, top, CPZ, ry=ry), K.at(.05, 0, 0): scroll(w, w * .9 if w < .7 else .62)
for x in (-3.95, -2.3, -.9, .9, 2.49, 3.95):     # ménsulas del muro
    with K.at(x, CY0 - .17, HZ + .02, ry=-pi / 2): scroll(.5, .42) if abs(x) > 3 else scroll(.42, .3)
# canalón fino delantero de la marquesina
K.tube([(-CX, CY1 + .03, CZ1 + .03), (CX, CY1 + .03, CZ1 + .03)], .02, 'zinc', 8)

# ───────────── Rótulos ─────────────
def nameboard(w, h, size):
    K.box(0, 0, 0, w, h, .05, 'green', bevel=.012); K.box(0, 0, .022, w - .07, h - .07, .02, 'white', bevel=.006); K.box(0, 0, .03, w - .12, h - .12, .012, 'blue', bevel=.004)
    with K.at(0, 0, .036): K.text(NAME, size, .012, 'white', res=1, width=w - .24)
    for a in (-1, 1):
        for b in (-1, 1): K.rivet(a * (w / 2 - .05), b * (h / 2 - .05), .032, .011, 'brass')
with K.at(0, CY1 + .16, CZ1 - .06, rx=-.06):
    nameboard(2.7, .36, .24)
    for s in (-1, 1): K.tube([(s * 1.1, .1, -.02), (s * 1.1, .02, -.42)], .012, 'iron', 6); K.box(s * 1.1, -.17, -.02, .04, .16, .03, 'iron', bevel=.004)
with K.at(5.95, F, -.42):       # cartel de andén con dos postes
    for s in (-1, 1):
        K.box(s * .82, .8, 0, .1, 1.6, .1, 'cream', bevel=.014); K.lathe([(.075, 0), (.075, .02), (.03, .05), (.045, .09), (.03, .13), (0, .14)], 'green', 12, at=(s * .82, 1.6, 0))
        K.box(s * .82, .05, 0, .15, .1, .15, 'stone', bevel=.015)
    with K.at(0, 1.28, .06): nameboard(1.86, .38, .2)
    K.box(0, .3, .02, 1.56, .22, .24, 'dark', bevel=.012); K.box(0, .4, .02, 1.5, .02, .19, 'soil', bevel=0)
    for i in range(7): bush(-.66 + i * .22, .4, .02, .15, 24, 4)

# ───────────── Mobiliario ─────────────
def bench(x, z, L=1.5, ry=0):
    with K.at(x, F, z, ry=ry):
        for i in range(5): K.box(0, .43 + (.012 if i in (0, 4) else 0), .17 - i * .085, L, .028, .072, 'wood', bevel=.008)
        for i in range(4): K.box(0, .55 + i * .095, -.225 - i * .022, L, .075, .024, 'wood', rot=(-.23, 0, 0), bevel=.008)
        for s in (-1, 0, 1):
            q = s * (L / 2 - .12)
            K.tube([(q, 0, .22), (q, .1, .16), (q, .25, .19), (q, .4, .2)], .017, 'iron', 7, smooth=4); K.tube([(q, 0, -.27), (q, .15, -.2), (q, .4, -.2), (q, .62, -.24), (q, .9, -.31)], .017, 'iron', 7, smooth=4)
            K.tube([(q, .405, .21), (q, .405, -.2)], .015, 'iron', 6); K.tube([(q, .12, .16), (q, .25, 0), (q, .14, -.2)], .011, 'iron', 6, smooth=4)
            if s: K.tube([(q, .4, .2), (q, .6, .22), (q, .66, .15), (q, .65, -.05), (q, .64, -.24)], .015, 'iron', 7, smooth=4); K.ring(q, .54, .03, .07, .008, 'iron', 'X', 12, 5)
bench(-3.1, HZ + .42); bench(2.5, HZ + .42, 1.6); bench(-5.6, -.28, 1.5)

def lantern(y, s=1.0):
    """Farol cuadrado de forja con cristal; base en y."""
    a, b, h = .085 * s, .135 * s, .3 * s; sq = lambda r, yy: [(r, yy, r), (-r, yy, r), (-r, yy, -r), (r, yy, -r)]
    K.lathe([(.03 * s, -.05 * s), (.05 * s, -.02 * s), (a * 1.3, 0), (a * 1.3, .012)], 'iron', 12, at=(0, y, 0))
    lo, hi = sq(a, y + .012), sq(b, y + h)
    for p, q in zip(lo, hi): K.tube([p, q], .009 * s, 'iron', 5)
    for r, yy in ((a, y + .015), (b, y + h)): K.tube(sq(r, yy), .01 * s, 'iron', 5, closed=True)
    k = .93; G.M = K.M; v = [(p[0] * k, p[1], p[2] * k) for p in lo + hi]; f = [[i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4] for i in range(4)]; ns = []
    for i, q in enumerate(f):
        n = (V(v[q[1]]) - V(v[q[0]])).cross(V(v[q[2]]) - V(v[q[0]])).normalized()
        if n.dot(V((v[q[0]][0] + v[q[3]][0], 0, v[q[0]][2] + v[q[3]][2]))) < 0: f[i] = q[::-1]; n = -n
        ns.append([n] * 4)
    G.emit(v, f, [[(0, 0)] * 4] * 4, ns, 'glow')
    K.lathe([(b * 1.42 * 1.1, y + h), (b * 1.5, y + h + .015 * s), (b * .8, y + h + .1 * s), (b * .42, y + h + .13 * s), (b * .42, y + h + .17 * s), (b * .6, y + h + .18 * s), (b * .2, y + h + .22 * s), (0, y + h + .27 * s)], 'iron', 4, at=(0, 0, 0), rot=(0, pi / 4, 0), crease=5)
def lamppost(x, z):
    with K.at(x, F, z):
        K.box(0, .05, 0, .34, .1, .34, 'stone', bevel=.02)
        K.lathe([(.13, .1), (.13, .16), (.1, .2), (.085, .42), (.1, .45), (.1, .49), (.06, .55), (.05, 1.0), (.064, 1.02), (.064, 1.06), (.044, 1.09), (.034, 2.3), (.05, 2.32), (.05, 2.36), (.03, 2.42)], 'iron', 16)
        for i in range(8): a = i * pi / 4; K.tube([(.094 * math.cos(a), .2, .094 * math.sin(a)), (.08 * math.cos(a), .42, .08 * math.sin(a))], .011, 'iron', 5)
        K.tube([(-.22, 2.18, 0), (.22, 2.18, 0)], .012, 'iron', 7)
        for s in (-1, 1): K.ball(s * .23, 2.18, 0, .022, 'brass', 8, 6)
        for s in (-1, 1): K.tube([(s * .035, 2.05, 0), (s * .12, 2.0, 0), (s * .14, 2.1, 0), (s * .08, 2.13, 0)], .008, 'iron', 5, smooth=4)
        lantern(2.46, 1.15)
lamppost(-6.35, 2.35); lamppost(6.35, 2.35)
for x in (-2.88, 0, 2.88):       # faroles colgados de la marquesina
    with K.at(x, 0, 2.3):
        yt = CY0 - (2.3 - CZ0) * math.tan(CA) - .1; K.tube([(0, yt, 0), (0, yt - .13, 0)], .008, 'iron', 6); K.ring(0, yt - .14, 0, .02, .005, 'iron', 'X', 10, 5); lantern(yt - .44, .8)
with K.at(-.95, 0, -HZ - .23):    # farol trasero de pared
    K.tube([(0, 2.55, .21), (0, 2.75, .15), (0, 2.8, 0), (0, 2.72, 0)], .012, 'iron', 7, smooth=4); lantern(2.4, .85); K.box(0, 2.6, .22, .1, .26, .02, 'iron', bevel=.006)

# campana con ménsula y cordel
with K.at(-.98, 0, HZ):
    K.box(0, 2.42, .015, .1, .34, .025, 'iron', bevel=.006); K.tube([(0, 2.55, .02), (0, 2.6, .16), (0, 2.56, .3)], .014, 'iron', 7, smooth=4); K.tube([(0, 2.3, .02), (0, 2.36, .14), (0, 2.56, .22)], .01, 'iron', 6, smooth=4)
    K.box(0, 2.53, .3, .03, .05, .05, 'black', bevel=.006)
    K.lathe([(.0, .0), (.03, 0), (.055, -.025), (.065, -.1), (.075, -.15), (.105, -.2), (.108, -.215), (.095, -.212), (.066, -.16), (.055, -.1), (0, -.03)][::-1], 'brass', 22, at=(0, 2.51, .3), crease=45); K.ring(0, 2.51 - .185, .3, .098, .004, 'brass', 'Y', 22, 5)
    K.tube([(0, 2.45, .3), (0, 2.31, .3)], .006, 'black', 5); K.ball(0, 2.29, .3, .022, 'black', 8, 6); K.tube([(0, 2.27, .3), (.01, 2.1, .3), (0, 1.9, .3)], .006, 'canvas', 5, smooth=3); K.lathe([(0, 0), (.018, .01), (.012, .06), (0, .07)], 'canvas', 8, at=(0, 1.84, .3))

# buzón de columna
with K.at(4.85, F, 1.15, ry=.0):
    K.lathe([(0, 0), (.24, 0), (.24, .1), (.205, .13), (.2, .16), (.2, 1.08), (.215, 1.1), (.24, 1.12), (.24, 1.17), (.2, 1.22), (.1, 1.28), (0, 1.3)], 'yellow', 28)
    K.lathe([(.243, .0), (.243, .09), (.21, .115)], 'black', 28)
    K.lathe([(.203, .16), (.207, .16), (.207, .2), (.203, .2)], 'red', 28); K.lathe([(.203, 1.03), (.207, 1.03), (.207, 1.07), (.203, 1.07)], 'red', 28)
    K.box(0, .93, .195, .24, .045, .03, 'black', bevel=.006); K.box(0, .965, .215, .28, .02, .06, 'yellow', rot=(.4, 0, 0), bevel=.005)
    with K.at(0, .81, .2): K.box(0, 0, 0, .3, .085, .014, 'white', bevel=.004)
    with K.at(0, .81, .208): K.text('CORREOS', .062, .004, 'blue', res=1, width=.27)
    K.box(0, .47, .196, .22, .42, .014, 'yellow', bevel=.006); K.lathe([(.016, 0), (.016, .012), (0, .012)], 'brass', 10, 'Z', (.07, .5, .203))
    for y in (.32, .62): K.cyl(-.115, y, .195, .01, .06, 'black', segs=7)

# equipajes
def case(x, y, z, w, h, d, ry=0, mat='leather', strap='dark', rot=(0, 0, 0)):
    with K.at(x, y + h / 2, z, ry=ry, rx=rot[0], rz=rot[2]):
        K.box(0, 0, 0, w, h, d, mat, bevel=.022); K.box(0, .0, 0, w + .004, .012, d + .004, 'black', bevel=.001) if d > h else K.box(0, 0, 0, w + .004, h + .004, .012, 'black', bevel=.001)
        for s in (-1, 1): K.box(s * w * .3, 0, 0, .035, h + .012, d + .012, strap, bevel=.005); K.box(s * w * .3, h * .1, d / 2 + .009, .048, .04, .008, 'brass', bevel=.002)
        for a in (-1, 1):
            for b in (-1, 1):
                for c in (-1, 1): K.box(a * (w / 2 - .02), b * (h / 2 - .02), c * (d / 2 - .02), .05, .05, .05, 'brass', bevel=.008)
        K.tube([(-.07, h / 2, 0), (-.06, h / 2 + .045, 0), (.06, h / 2 + .045, 0), (.07, h / 2, 0)], .011, strap, 6, smooth=3)
def crate(x, y, z, w, h, d, ry=0):
    with K.at(x, y, z, ry=ry):
        K.box(0, h / 2, 0, w - .05, h - .04, d - .05, 'dark', bevel=0); n = 4
        for i in range(n):
            yy = (i + .5) * h / n
            for s in (-1, 1): K.box(0, yy, s * (d / 2 - .012), w, h / n - .012, .02, 'wood', bevel=.004); K.box(s * (w / 2 - .012), yy, 0, .02, h / n - .012, d - .04, 'wood', bevel=.004)
        for i in range(5): K.box(-w / 2 + (i + .5) * w / 5, h - .01, 0, w / 5 - .008, .02, d, 'wood', bevel=.004)
        for a in (-1, 1):
            for b in (-1, 1): K.box(a * (w / 2 - .03), h / 2, b * (d / 2 + .004), .055, h, .016, 'wood', bevel=.004)
def trunk(x, y, z, ry=0):
    with K.at(x, y, z, ry=ry):
        K.box(0, .17, 0, .74, .34, .42, 'green', bevel=.012); K.lathe([(.21, -.37), (.21, .37)], 'green', 10, 'X', (0, .34, 0), arc=(pi / 2, 3 * pi / 2)); K.lathe([(0, -.37), (.21, -.37)], 'green', 10, 'X', (0, .34, 0), arc=(pi / 2, 3 * pi / 2)); K.lathe([(.21, .37), (0, .37)], 'green', 10, 'X', (0, .34, 0), arc=(pi / 2, 3 * pi / 2))
        for q in (-.3, 0, .3): K.lathe([(.21, q - .025), (.218, q - .025), (.218, q + .025), (.21, q + .025)], 'wood', 10, 'X', (0, .34, 0), arc=(pi / 2, 3 * pi / 2)); [K.box(q, .17, s * .213, .05, .33, .014, 'wood', bevel=.003) for s in (-1, 1)]
        for yy in (.03, .33): [K.box(0, yy, s * .215, .75, .035, .012, 'brass', bevel=.003) for s in (-1, 1)]
        K.box(0, .3, .225, .09, .12, .014, 'brass', bevel=.004)
        for s in (-1, 1): K.tube([(s * .37, .24, -.07), (s * .42, .2, -.06), (s * .42, .2, .06), (s * .37, .24, .07)], .011, 'leather', 6, smooth=3)
trunk(-4.95, F, 1.35, .12); case(-4.9, F + .555, 1.36, .5, .15, .34, .3); case(-4.35 - .32, F, 1.88, .5, .36, .15, .35, 'canvas', 'leather')
crate(-5.75, F, 1.3, .55, .42, .45, -.15); crate(-5.72, F + .42, 1.3, .42, .3, .36, .25)
K.lathe([(0, 0), (.075, 0), (.08, .02), (.085, .22), (.05, .29), (.045, .33), (.055, .34), (.055, .37), (0, .38)], 'zinc', 16, at=(-6.2, F, 1.45)); K.lathe([(0, 0), (.075, 0), (.08, .02), (.085, .22), (.05, .29), (.045, .33), (.055, .34), (.055, .37), (0, .38)], 'zinc', 16, at=(-6.24, F, 1.22))      # lecheras

# carretilla de mozo con maletas
with K.at(-5.2, F, 2.25, ry=.5):
    T = .42; wy = .17
    with K.at(0, wy, 0, rx=0, rz=T):
        for s in (-1, 1):
            K.tube([(-.3, 0, s * .2), (.95, 0, s * .2), (1.12, .03, s * .2), (1.24, .1, s * .2)], .02, 'wood', 7, smooth=4); K.cyl(1.21, .085, s * .2, .025, .12, 'black', 'X', 8, rot=(0, 0, .5))
        for i in range(5): K.box(-.18 + i * .24, .0, 0, .05, .024, .4, 'wood', bevel=.005)
        K.box(-.3, .1, 0, .02, .26, .44, 'black', bevel=.006)
        case(.02, .03, 0, .36, .28, .42, 0, 'leather'); case(.4, .03, 0, .3, .2, .4, 0, 'canvas', 'leather')
        for s in (-1, 1): K.tube([(.55, 0, s * .17), (.5, -.44, s * .17)], .014, 'black', 6)
    K.tube([(0, wy, -.27), (0, wy, .27)], .015, 'black', 7)
    for s in (-1, 1):
        K.lathe([(.15, -.02), (.17, -.02), (.17, .02), (.15, .02), (.15, -.02)], 'black', 20, 'Z', (0, wy, s * .26)); K.cyl(0, wy, s * .26, .035, .06, 'red', 'Z', 10)
        for i in range(6): a = i * pi / 3; K.tube([(.02 * math.cos(a), wy + .02 * math.sin(a), s * .26), (.152 * math.cos(a), wy + .152 * math.sin(a), s * .26)], .009, 'red', 5, caps=False)

# macetas, barril-jardinera, papelera, cubos de incendio
pot(.98, HZ + .3, .15); pot(-.95, HZ + .28, .13); pot(4.02, HZ + .3, .16); pot(-4.0, HZ + .28, .14)
pot(5.3, 1.35, .17, petals=('lila', 'petalw')); pot(5.62, 1.12, .12, n=40, fl=6)
for x in (-6.35, 6.45):
    with K.at(x, F, .9):
        for i in range(16): a = i * pi / 8; K.box(.24 * math.cos(a), .17, .24 * math.sin(a), .03, .34, .092, 'wood', rot=(0, -a, 0), bevel=.005, grain=1)
        for y in (.07, .27): K.lathe([(.256, y - .02), (.262, y - .02), (.262, y + .02), (.256, y + .02)], 'black', 24)
        K.lathe([(.235, .3), (0, .3)], 'soil', 16); bush(0, .3, 0, .3, 120, 16)
with K.at(5.75, F, 2.45):       # papelera de forja
    for i in range(14): a = i * pi / 7; K.tube([(.11 * math.cos(a), .05, .11 * math.sin(a)), (.125 * math.cos(a), .3, .125 * math.sin(a)), (.16 * math.cos(a), .56, .16 * math.sin(a))], .007, 'iron', 5)
    for r, y in ((.11, .06), (.128, .3), (.16, .56)): K.ring(0, y, 0, r, .009, 'iron', 'Y', 18, 5)
    K.lathe([(0, .07), (.1, .07), (.12, .5)], 'zinc', 14)
for i in range(3):
    with K.at(-1.0 - i * .28, 1.95, -HZ - .14):
        K.lathe([(0, -.12), (.07, -.12), (.1, .1), (.108, .105), (.1, .11), (.09, .1), (.065, -.1)], 'red', 14); K.tube([(0, .1, -.1), (0, .22, 0), (0, .1, .1)], .006, 'black', 5, smooth=4)
K.box(-1.28, 2.17, -HZ - .04, .8, .06, .05, 'dark', bevel=.01)

# valla de estacas en los laterales
def fence(p0, p1):
    p0, p1 = V(p0), V(p1); L = (p1 - p0).length; ry = -math.atan2(p1.z - p0.z, p1.x - p0.x)
    with K.at(p0.x, F, p0.z, ry=ry):
        n = round(L / .13)
        for i in range(n + 1):
            x = i * L / n
            if i in (0, n) or i % 8 == 0: K.box(x, .42, 0, .08, .84, .08, 'cream', bevel=.01); K.lathe([(.06, 0), (.0, .07)], 'cream', 4, at=(x, .84, 0), rot=(0, pi / 4, 0), crease=5)
            else:
                with K.at(x, 0, .028): K.prism([(-.033, .06), (.033, .06), (.033, .7), (0, .75), (-.033, .7)], .02, 'cream', swap=True)
        for y in (.2, .55): K.box(L / 2, y, 0, L, .06, .03, 'cream', bevel=.006)
for s in (-1, 1): fence((s * 5.42, 0, -.78), (s * 6.88, 0, -.78)); fence((s * 6.88, 0, -.78), (s * 6.88, 0, 1.95))

# ───────────── Detalles de uso ─────────────
# escoba, regadera, pala y farol de mano junto a la taquilla
with K.at(-2.52, F, HZ + .12, rx=-.13): K.tube([(0, .28, 0), (0, 1.42, 0)], .013, 'wood', 7); K.lathe([(.02, .3), (.045, .26), (.085, .02), (.06, 0)], 'straw', 10, crease=60); K.ring(0, .235, 0, .047, .007, 'black', 'Y', 12, 5)
with K.at(1.32, F, HZ + .22, ry=.6): K.lathe([(0, 0), (.095, 0), (.1, .02), (.085, .2), (.07, .22)], 'zinc', 16); K.tube([(.08, .05, 0), (.2, .14, 0), (.27, .26, 0)], [.02, .014, .012], 'zinc', 7); K.lathe([(.012, 0), (.035, .04), (0, .045)], 'zinc', 10, at=(.27, .25, 0), rot=(0, 0, -.6)); K.tube([(-.08, .18, 0), (-.16, .16, 0), (-.13, .04, 0), (-.09, .04, 0)], .009, 'zinc', 6, smooth=3); K.tube([(-.06, .21, 0), (0, .31, 0), (.06, .21, 0)], .009, 'zinc', 6, smooth=3)
# carteles esmaltados y anuncios de época
def poster(x, y, z, ry, w, h, bg, bands, title, col):
    with K.at(x, y, z, ry=ry):
        K.box(0, 0, 0, w + .05, h + .05, .025, 'dark', bevel=.004); K.box(0, 0, .012, w, h, .006, bg, bevel=0)
        for yy, hh, ww, c in bands: K.box(0, yy * h, .017, ww * w, hh * h, .004, c, bevel=0)
        with K.at(0, h * .36, .018): K.text(title, .075, .003, col, res=1, width=w * .84)
poster(2.49, 2.02, HZ + .02, 0, .3, .62, 'poster1', [(-.1, .34, .8, 'poster3'), (-.2, .1, .8, 'poster2'), (-.4, .03, .7, 'black'), (-.45, .015, .5, 'black')], 'GALICIA', 'poster3')
with K.at(2.49, 1.98, HZ + .042): K.prism([(-.09, -.02), (.02, .07), (.05, .04), (.1, .09), (.12, -.02)], .003, 'poster1'); K.lathe([(.035, 0), (0, .003)], 'yellow', 14, 'Z', (-.06, .09, 0))
poster(1.4, 2.12, -HZ - .02, pi, .5, .68, 'poster2', [(-.12, .3, .84, 'poster1'), (-.38, .06, .8, 'yellow')], 'AL MAR', 'yellow')
# instalación eléctrica vista: aisladores de porcelana y cable trenzado
def cable(pts, sag=.03):
    out = []
    for a, b in zip(pts, pts[1:]): a, b = V(a), V(b); out += [a + (b - a) * t - V((0, sag * 4 * t * (1 - t), 0)) for t in (0, .33, .66)]
    K.tube(out + [V(pts[-1])], .006, 'black', 4)
    for p in pts: K.lathe([(.012, -.03), (.022, -.02), (.014, 0), (.022, .02), (0, .03)], 'white', 8, at=p)
cable([(-4.1 + i * 1.02, 3.6, HZ + .055) for i in range(9)]); cable([(4.24, 3.6, HZ - .1), (4.25, 3.6, .5), (4.25, 3.6, -.5), (4.24, 3.6, -HZ + .1)]); cable([(-4.1 + i * 1.02, 3.58, -HZ - .055) for i in range(9)])
# hierbajos en juntas y zócalos
def weed(x, y, z, h, n=6):
    for _ in range(n): a = R(0, 6.28); leaf(x + R(-.03, .03), y, z + R(-.03, .03), h * R(.6, 1.2), h * .07, a, R(.7, 1.35), random.choice(('leaf', 'leaf2', 'straw')))
for _ in range(34): weed(R(-6.9, 6.9), 0, 3.16, R(.06, .15))
for _ in range(26): x = R(-4.3, 4.3); weed(x, 0, -HZ - .08 - R(0, .05), R(.08, .22)) if abs(x) > .85 else None
for s in (-1, 1): [weed(s * 6.96, 0, R(-.8, 3.0), R(.06, .15)) for _ in range(12)]; [weed(s * R(4.3, 6.8), F - .01, R(-.55, -.5) if random.random() < .5 else HZ + .05, R(.04, .09), 4) for _ in range(9)]
for _ in range(16): weed(random.choice((-6.68, 6.68, R(-6.5, 6.5))), F - .01, random.choice((2.84, 2.84, R(1.7, 2.8))), R(.03, .07), 4)
# hiedra que sube por la esquina trasera derecha
stems = []
for k in range(7):
    x0 = 4.23 - R(0, .75) if k < 4 else 4.25; z0 = -HZ - .06 if k < 4 else -HZ + R(.1, .8); p = [V((x0, 0, z0))]; H = R(1.4, 3.5)
    while p[-1].y < H: q = p[-1] + V((R(-.1, .1), R(.12, .22), 0)) if k < 4 else p[-1] + V((0, R(.12, .22), R(-.1, .1))); q.x = min(q.x, 4.23) if k < 4 else q.x; p.append(q)
    K.tube(p, [.013 - .009 * i / (len(p) - 1) for i in range(len(p))], 'dark', 4); stems += [(q, k < 4) for q in p]
for _ in range(460):
    q, back = random.choice(stems); o = V((R(-.13, .13), R(-.1, .12), 0)) if back else V((0, R(-.1, .12), R(-.13, .13))); c = q + o + (V((0, 0, -R(.01, .06))) if back else V((R(.01, .06), 0, 0)))
    leaf(c.x, c.y, c.z, R(.075, .135), R(.032, .055), (-pi / 2 if back else 0) + R(-.9, .9), R(-.9, .1), 'ivy' if random.random() < .7 else 'leaf')

# ───────────── Suciedad: calcas ─────────────
p = D.patch
def onwall(c, side, a, y, w, h, flip=0, lift=.012):
    """Calca vertical: side = 'f' andén, 'b' calle, 'l'/'r' laterales; a = posición a lo largo."""
    P = {'f': ((a, y, HZ), (w, 0, 0)), 'b': ((a, y, -HZ), (-w, 0, 0)), 'r': ((HX, y, a), (0, 0, -w)), 'l': ((-HX, y, a), (0, 0, w))}[side]; p(c, P[0], P[1], (0, h, 0), lift, flip)
for side, xs in (('f', [q for q, _ in FW]), ('b', (-2.7, 2.7)), ('l', (0,)), ('r', (0,))):
    for i, x in enumerate(xs):
        for q in (-1, 1): onwall(1 if (i + q) % 2 else 0, side, x + q * .5, 1.12, .16, .3, q > 0, .05)
        onwall(1, side, x, 1.1, .42, .32, i % 2, .05)
for side, xs in (('b', (-4.0, -3.4, -1.6, -.9, 1.2, 1.7, 3.6, 4.0)), ('f', (-4.0, -2.3, -.95, .95, 2.5, 4.0)), ('l', (-1.2, 1.2)), ('r', (-1.2, 1.2))):
    for i, x in enumerate(xs): onwall((1, 0, 1, 1)[i % 4], side, x, 3.3 if side != 'f' else 3.5, .34, .42 if side != 'f' else .2, i % 2, .012)
    for i, x in enumerate(xs): onwall((5, 6, 1)[i % 3], side, x * .97, .8 + .2 * (i % 3), .34, .34, i % 2, .05)
for i in range(8): x = -3.7 + i * 1.06; onwall(4, 'b', x, .3, .54, .3, i % 2, .05) if abs(x) > 1.2 else None
for i in range(14):       # muro del andén: salpicadura, musgo y regueros
    x = -6.5 + i; p(4, (x, .24, 3.122), (.52, 0, 0), (0, .2, 0), .006, i % 2); p((1, 0, 5)[i % 3], (x + .35, .28, 3.122), (.24, 0, 0), (0, .15, 0), .01, i % 2)
for s in (-1, 1): [p(4, (s * 6.952, .24, z), (0, 0, -s * .52), (0, .2, 0), .006) for z in (-.3, .7, 1.7, 2.6)]
flat = lambda c, x, z, w, a=0, lift=.006, y=F: p(c, (x, y, z), (w * math.cos(a), 0, -w * math.sin(a)), (-w * math.sin(a), 0, -w * math.cos(a)), lift)
for c, x, z, w, a in ((3, -5.1, 2.4, .5, .4), (3, 1.9, 2.55, .38, 1), (3, -2.2, 2.9, .33, 2), (3, 5.5, 2.0, .4, 3), (2, 0, 2.3, .9, .2), (2, -3.4, 2.3, .9, 2), (2, 3.4, 2.4, .9, 1), (7, -6.3, 1.7, .55, .3), (7, 6.2, 1.9, .6, 1.2), (7, -3.9, 1.95, .4, 2.2), (7, 3.7, 1.95, .42, 0), (7, 6.0, .3, .6, 2), (7, -5.9, .4, .6, 1), (7, 1.0, 2.8, .4, .5), (5, -6.4, 2.6, .4, 0), (5, 6.5, 2.7, .42, 1), (5, 4.55, -.2, .35, 0), (5, -4.5, .4, .35, 2), (5, -4.45, 1.5, .25, 2), (5, -1.0, 3.02, .3, 1), (5, 4.9, 3.0, .3, 2), (6, 5.75, 2.45, .24, 0), (2, 0, 1.95, .55, 0), (4, 6.4, 1.2, .3, 0)): flat(c, x, z, w, a)
with D.at(0, CM[0], CM[1], rx=CA):       # cubierta de la marquesina
    for c, x, w, h in ((6, -3.6, .7, .5), (1, -1.2, .8, .6), (7, .8, .7, .55), (6, 1.9, .6, .5), (1, 3.2, .7, .6), (7, -4.2, .5, .5), (6, .1, .5, .4), (0, 3.9, .5, .7), (0, -2.4, .5, .7)): p(c, (x, .037, 0), (w, 0, 0), (0, 0, -h), .004)
for s in (1, -1):           # tejado: musgo y hollín sobre las tejas
    with D.at(0, 0, 0, ry=0 if s > 0 else pi), D.at(0, RY - EZ * TAN, EZ, rx=A):
        for c, x, d, w in ((5, -3.4, .7, .6), (5, 3.3, .5, .6), (5, 3.8, 1.5, .45)) + (((5, -.6, .8, .6), (5, 1.4, .5, .5)) if s < 0 else ()): p(c, (x, .13, -d), (w, 0, 0), (0, 0, -w * .8), .012)
for ry in range(4):           # hollín de la chimenea
    with D.at(cx, 0, cz, ry=ry * pi / 2): d = .25 if ry % 2 == 0 else .33; p(2, (0, 5.55, d), (.33 if ry % 2 == 0 else .25, 0, 0), (0, .3, 0), .006); p(1, (0, 5.35, d), (.24, 0, 0), (0, .35, 0), .009)
p(2, (cx, 6.14, cz), (.48, 0, 0), (0, 0, -.4), .006); p(0, (0, 3.72, HZ), (.4, 0, 0), (0, .16, 0), .015)

# ───────────── Desgaste por vértice: cada piedra, teja y losa con su tono ─────────────
def wear(name, q, n, ao, r):
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a))))
    nz = noise(q, 1.3, 3); fn = noise(q, 6, 4); run = noise((q.x * 4, q.y * .35, q.z * 4), 1, 5); cav = .4 + .6 * ss(0, .72, ao); v = cav * (.86 + .26 * nz)
    out = abs(q.x) < 4.5 and q.z < -1.4; g = 0.0 if out or q.y < .5 else F; low = 1 - ss(0, .55, q.y - g); c = [v, v, v]
    if name in ('stone', 'slab', 'rowlock', 'teja', 'wood', 'dark', 'joint'):
        k = {'teja': .52, 'stone': .34, 'slab': .3, 'rowlock': .4}.get(name, .22); t = 1 - k / 2 + k * r; h = ((r * 7.13) % 1 - .5) * (.16 if name != 'teja' else .24); c = [v * t * (1 + h * .5), v * t, v * t * (1 - h)]
    if name == 'teja': m = ss(.5, .72, noise(q, .9, 8)) * .55 * ss(3.8, 4.2, q.y); c = [c[0] * (1 - .5 * m), c[1] * (1 - .2 * m), c[2] * (1 - .35 * m)]
    if name in ('brick', 'stone', 'cream', 'green', 'white'): d = .3 * ss(.5, .75, run) * ss(.6, 1.6, q.y) + .5 * low * (.4 + .6 * fn); c = [c[0] * (1 - .8 * d), c[1] * (1 - .86 * d), c[2] * (1 - d)]
    if name in ('stone', 'brick', 'slab') and low > 0: m = low * ss(.45, .7, nz) * .5; c = [c[0] * (1 - .5 * m), c[1] * (1 - .22 * m), c[2] * (1 - .55 * m)]
    if name in ('iron', 'black', 'zinc', 'red', 'yellow'): m = ss(.55, .72, fn) * .4 + low * .3; c = [c[0] * (1 - .2 * m), c[1] * (1 - .5 * m), c[2] * (1 - .7 * m)]
    if name == 'white' and q.y > 3.8: t = .82 + .16 * nz; c = [t, t * .97, t * .9]          # esfera del reloj: solo amarillea
    if name in ('leaf', 'leaf2', 'ivy', 'straw'): t = .6 + .65 * r; c = [t * cav * (1 + .25 * (fn - .5)), t * cav, t * cav * .9]
    d = math.hypot(q.x - cx, q.z - cz)
    if q.y > 4.6 and d < 1.6: c = [x * (.5 + .5 * ss(.2, 1.6, d)) for x in c]
    return c

# ───────────── Objetos, AO y exportación ─────────────
K.refine(.95, .06, .25); print('tris: estación', K.tris(), '+ cristales', G.tris(), '+ calcas', D.tris(), flush=True)
body, gl, dt = K.to_object(), G.to_object(), D.to_object()
import bmesh      # las manchas no pueden asomar fuera del andén: se recortan por su borde
bm = bmesh.new(); bm.from_mesh(dt.data)
for co, no in (((6.96, 0, 0), (1, 0, 0)), ((-6.96, 0, 0), (-1, 0, 0)), ((0, -3.19, 0), (0, -1, 0))):       # ejes de Blender: Y = -Z del juego
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)
bmesh.ops.triangulate(bm, faces=bm.faces[:]); print('calcas recortadas:', len(bm.faces), flush=True); bm.to_mesh(dt.data); bm.free()
print('límites', [round(min(v[i] for v in K.v), 3) for i in range(3)], [round(max(v[i] for v in K.v), 3) for i in range(3)])
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -.002)); ground = bpy.context.object; ao, vao = None, {}
if not DRAFT: ao, vao = bake_atlas([([body], [gl, dt])], 'station', 2048, 64, distance=1.1)
weather(K, body, vao.get('station'), wear)
export_with_ao(os.path.join(HERE, 'out', 'station.glb'), [body, gl, dt], ao)
