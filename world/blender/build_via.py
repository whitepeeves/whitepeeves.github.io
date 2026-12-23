"""Piezas de la vía ibérica a tamaño real: balasto, traviesas, sujeciones, bridas, topera, cambio y hierbas. y = 0 en el suelo; cabeza del carril a TOP.
   python3 build_via.py → out/via.glb   (después: node tool/estacion.mjs out/via.glb ../public/models/via.glz)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *
import bmesh
random.seed(21); reset(); R = random.uniform; pi = math.pi
GAUGE, TOP = 1.668, .30; ST, BT = .152, .125        # cara alta de la traviesa y del balasto
MAT = {'stone': 'st_ballast', 'sleeper': 'st_sleeper', 'rust': 'st_rust', 'plant': '', 'paint': 'st_paint', 'steel': 'st_rust'}
M = {}
for k, t in MAT.items(): m = pbr_material(k, color=(.5, .5, .5)); m['tex'] = t; M[k] = m
UV = dict(stone=.9, sleeper=.62, rust=1.2, paint=.8)
T = {'red': ('paint', '#a3261c'), 'white': ('paint', '#efe8d8'), 'black': ('paint', '#2a2a2b'), 'leaf': ('plant', '#5d8038'), 'leaf2': ('plant', '#8a9a4a'), 'dry': ('plant', '#b39a5c'), 'flower': ('plant', '#f2d24a')}
OUT = []
def kit(n): k = Kit(n, M, UV, ('sleeper',), T); OUT.append(k); return k
def paint(k, f): COLOR[k.name] = f
COLOR = {}
# ───────────── Piedras: cáscaras convexas de puntos al azar, como machaca de cantera ─────────────
def hull(n=9):
    bm = bmesh.new(); [bm.verts.new(V((R(-1, 1), R(-1, 1), R(-1, 1))).normalized() * R(.75, 1.1)) for _ in range(n)]; bmesh.ops.convex_hull(bm, input=bm.verts[:]); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); r = ([v.co.copy() for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], [f.normal.copy() for f in bm.faces]); bm.free(); return r
SHAPES = [hull(random.choice((8, 9, 10))) for _ in range(26)]
def stone(K, x, y, z, s, tone=1.0):
    v, f, n = random.choice(SHAPES); E_ = Euler((R(0, 6), R(0, 6), R(0, 6))).to_matrix(); S = V((s * R(.8, 1.25), s * R(.6, .85), s * R(.8, 1.2))); w = [E_ @ V((p.x, p.y, p.z)) for p in v]; w = [V((x + p.x * S.x, y + p.y * S.y, z + p.z * S.z)) for p in w]; o = (R(0, 1), R(0, 1)); F_, U_, N_, W_ = [], [], [], []
    for t in f:      # caras vivas: vértices propios por cara
        nn = (w[t[1]] - w[t[0]]).cross(w[t[2]] - w[t[0]]); nn = nn.normalized() if nn.length > 1e-12 else V((0, 1, 0)); c = (w[t[0]] + w[t[1]] + w[t[2]]) / 3
        if nn.y < -.55: continue
        a, b = (0, 2) if abs(nn.y) > .6 else ((0, 1) if abs(nn.z) > abs(nn.x) else (2, 1)); i = len(W_); W_ += [w[q] for q in t]; F_.append([i, i + 1, i + 2]); U_.append([(w[q][a] * .9 + o[0], w[q][b] * .9 + o[1]) for q in t]); N_.append([nn] * 3)
    K.emit(W_, F_, U_, N_, 'stone')
bed = lambda z: BT if abs(z) < 1.55 else max(.0, BT * (1 - (abs(z) - 1.55) / .75))
def tile(name, seed, n):
    random.seed(seed); K = kit(name); L = 1.2; items = []
    while len(items) < n:
        x, z = R(-L / 2, L / 2), R(-2.35, 2.35); s = R(.02, .042) if random.random() < .8 else R(.04, .056)
        if any(abs(x - q) < .12 + s * .55 for q in (-.3, .3)) and abs(z) < 1.31 + s * .5 and random.random() > .03: continue       # libre sobre las traviesas
        if any(abs(abs(z) - GAUGE / 2) < .085 for _ in (0,)): continue
        items.append((x, z, s))
    for x, z, s in items: stone(K, x, bed(z) + s * R(-.25, .35), z, s)
    paint(K, lambda q, n_, r: (lambda k: (k * (1.02 + .1 * ((r * 13) % 1)), k, k * (.97 - .08 * ((r * 7) % 1))))((.45 + .62 * min(1, max(0, (q.y - bed(q.z) + .035) / .06))) * (.62 + .5 * r) * (1 - .3 * math.exp(-((abs(q.z) - GAUGE / 2) / .22) ** 2))))
for i, s in enumerate((3, 14, 25)): tile(f'balasto{i}', s, 560)
# ───────────── Traviesas ─────────────
def sleeper(name, seed):
    random.seed(seed); K = kit(name); L, W, H = 2.6 + R(-.05, .05), .24, .15; nx, seg = 6, 16; rows = []
    prof = lambda t: [(-W / 2, -H), (-W / 2, -.022), (-W / 2 + .016, 0), (-W * .2, .004), (W * .18, .004), (W / 2 - .016, 0), (W / 2, -.022), (W / 2, -H)]
    for j in range(seg + 1):
        t = j / seg; z = -L / 2 + L * t; e = min(t, 1 - t) * L; wear = -.014 * math.exp(-((abs(z) - GAUGE / 2) / .13) ** 2); row = []
        for i, (x, y) in enumerate(prof(t)): j_ = noise((x * 9 + seed, z * 2.2, i), 1, seed) - .5; row.append((x + j_ * .02, ST + y + (0 if y < -.1 else j_ * .018 + wear - .014 * max(0, 1 - e / .1)), z))
        rows.append(row)
    K.loft(rows, 'sleeper', center=lambda i: (0, ST - .08, -L / 2 + L * i / seg), swap=False, crease=50)
    for s, row in ((-1, rows[0]), (1, rows[-1])): v = [V(p) for p in row]; f = list(range(len(v)))[::(1 if s < 0 else -1)]; K.emit(v, [f], [[(v[i].x * .6 + .3, v[i].y * .6) for i in f]], [[V((0, 0, s))] * len(f)], 'sleeper')
    for _ in range(random.choice((2, 3, 4))):       # grietas abiertas a lo largo
        x = R(-.08, .08); z0 = R(-L / 2, L / 2 - .5); l = R(.35, .95); w = R(.003, .009); p = [(x + R(-.012, .012), z0 + l * k / 4, w * math.sin(pi * (k + .3) / 4.6)) for k in range(5)]; vs = []
        for a, z, ww in p: y = ST + .0075 - .014 * math.exp(-((abs(z) - GAUGE / 2) / .13) ** 2); vs += [V((a - ww, y, z)), V((a + ww, y, z))]
        K.emit(vs, [[2 * k + 2, 2 * k + 3, 2 * k + 1, 2 * k] for k in range(4)], [[(0, 0)] * 4] * 4, [[V((0, 1, 0))] * 4] * 4, 'black')
    if seed % 2: K.box(0, ST + .003, (L / 2 - .1) * (1 if seed % 4 == 1 else -1), .1, .004, .02, 'rust', bevel=0)       # fleje antirraja
    dust = seed * .17 % 1
    paint(K, lambda q, n_, r, d=dust: (lambda k, o: (k * (1 - .45 * o), k * (1 - .5 * o), k * (1 - .5 * o)))((.55 + .45 * min(1, max(0, (q.y - ST + .1) / .09))) * (.8 + .3 * noise(q, 3, int(d * 9))), math.exp(-((abs(q.z) - GAUGE / 2) / .2) ** 2) * .7 + .35 * math.exp(-(q.z / .35) ** 2)))
for i in range(5): sleeper(f'traviesa{i}', 31 + i)
# ───────────── Sujeciones de una traviesa: dos placas de asiento con cuatro tirafondos cada una ─────────────
random.seed(5); K = kit('sujecion')
for s in (-1, 1):
    c = s * GAUGE / 2; K.box(0, ST + .006, c, .17, .016, .3, 'rust', bevel=.003)
    for z in (-.09, .09): K.box(0, ST + .02, c + z, .15, .016, .026, 'rust', bevel=0)
    for x in (-.052, .052):
        for z in (-.118, .118): K.lathe([(.021, 0), (.021, .005), (.0125, .009), (.0125, .021), (0, .022)], 'steel', 6, 'Y', (x, ST + .014, c + z), crease=20)
paint(K, lambda q, n_, r: (lambda k: (k, k * .93, k * .88))(.62 + .4 * r))
# brida de junta: 60 cm con seis bulones, por las dos caras del carril (centrada en x = 0, z = 0)
K = kit('brida'); y = TOP - .075
for s in (-1, 1):
    K.prism([(-.3, -.036), (.3, -.036), (.3, .03), (-.3, .03)], .016, 'rust', z0=.0) if 0 else K.box(0, y, s * .021, .6, .072, .016, 'rust', bevel=.004); K.box(0, y - .03, s * .034, .6, .012, .022, 'rust', bevel=0)
    for x in (-.24, -.145, -.05, .05, .145, .24): K.bolt(x, y, s * .029, .017, 'steel', 'z' if s > 0 else '-z', .014); K.cyl(x, y, s * .048, .009, .02, 'steel', 'Z', 6)
K.box(0, TOP - .075, 0, .009, .155, .07, 'black', bevel=0)
paint(K, lambda q, n_, r: (lambda k: (k, k * .92, k * .86))(.6 + .45 * r))
# ───────────── Topera de carriles ─────────────
K = kit('topera')
def rail_bar(p, q, w=.06): K.tube([p, q], w * .62, 'rust', 8)
for s in (-1, 1):
    z = s * GAUGE / 2; rail_bar((-.05, TOP - .05, z), (.0, 1.32, z)); rail_bar((1.5, TOP - .05, z), (.05, 1.18, z)); rail_bar((.75, TOP - .05, z), (.03, .62, z)); K.box(.72, TOP - .1, z, 1.7, .05, .16, 'rust', bevel=.006)
    K.box(-.2, 1.08, s * .95, .06, .42, .42, 'black', bevel=.01); K.lathe([(0, 0), (.22, 0), (.225, .015), (.2, .035), (0, .045)], 'steel', 20, 'X', (-.52, 1.08, s * .95), rot=(0, 0, pi)); K.cyl(-.36, 1.08, s * .95, .06, .3, 'black', 'X', 12); K.cyl(-.27, 1.08, s * .95, .095, .1, 'black', 'X', 14)
K.box(-.06, 1.08, 0, .2, .3, 2.5, 'sleeper', bevel=.02); K.box(-.165, 1.08, 0, .012, .24, 1.3, 'red', bevel=0); [K.box(-.173, 1.08, -.52 + i * .26, .006, .24, .12, 'white', bevel=0) for i in range(5)]; [K.bolt(-.17, 1.08 + a * .09, b * 1.16, .022, 'steel', '-x') for a in (-1, 1) for b in (-1, 1)]
for i in range(60): random.seed(i); stone(K, R(.2, 1.6), BT + R(-.01, .03), R(-1.5, 1.5), R(.02, .05))
paint(K, lambda q, n_, r: (lambda k: (k, k * .95, k * .9))(.62 + .42 * r))
# palanca de cambio con su contrapeso
K = kit('cambio'); K.box(0, .16, 0, .5, .1, .34, 'sleeper', bevel=.012); K.box(0, .27, 0, .3, .12, .2, 'black', bevel=.02); K.tube([(0, .3, 0), (.16, .75, 0), (.2, 1.05, 0)], [.024, .018, .016], 'steel', 8); K.tube([(.2, 1.05, 0), (.22, 1.17, 0)], .021, 'red', 8); K.ball(.36, .42, 0, .13, 'white', 14, 9); K.tube([(.02, .32, 0), (.36, .42, 0)], .017, 'steel', 6); K.box(-.05, .13, -1.0, .03, .03, 2.0, 'rust', bevel=0); K.box(0, .62, -.13, .2, .2, .02, 'white', bevel=.003); K.tube([(0, .3, -.12), (0, .62, -.12)], .01, 'black', 5)
paint(K, lambda q, n_, r: (.8, .77, .73))
# ───────────── Hierbas de vía ─────────────
def tuft(name, seed, n, h, mats, flowers=0):
    random.seed(seed); K = kit(name)
    for _ in range(n):
        a = R(0, 6.28); l = h * R(.45, 1.1); lean = R(.15, .75); c, q = math.cos(a), math.sin(a); b = V((R(-.07, .07), -.01, R(-.07, .07))); t = V((-q, 0, c)) * R(.0035, .007); p = [b + V((c * l * lean * u * u, l * (u - .25 * lean * u * u), q * l * lean * u * u)) for u in (0, .4, .75, 1)]; nn = V((c * .4, .8, q * .4)).normalized(); m = random.choice(mats)
        for g in (1, -1): f = [[0, 1, 3, 2], [2, 3, 5, 4], [4, 5, 6]]; K.emit([p[0] - t, p[0] + t, p[1] - t * .9, p[1] + t * .9, p[2] - t * .6, p[2] + t * .6, p[3]], [x[::g] for x in f], [[(0, 0)] * len(x) for x in f], [[nn] * len(x) for x in f], m)
    for _ in range(flowers): x, z, y = R(-.09, .09), R(-.09, .09), h * R(.7, 1.05); K.tube([(x * .4, 0, z * .4), (x, y, z)], .002, 'leaf', 3, caps=False); K.lathe([(.014, 0), (0, .006)], 'flower', 6, 'Y', (x, y, z))
    paint(K, lambda q, n_, r: (lambda k: (k, k, k))((.45 + .6 * min(1, max(0, q.y / h))) * (.75 + .4 * r)))
tuft('hierba0', 1, 26, .22, ('leaf', 'leaf2', 'leaf2')); tuft('hierba1', 2, 22, .16, ('leaf', 'leaf'), 4); tuft('hierba2', 3, 30, .28, ('dry', 'dry', 'leaf2'))
print({k.name: k.tris() for k in OUT})
obs = []
for k in OUT:
    o = k.to_object(); f = COLOR[k.name]; ca = o.data.color_attributes['Color'].data; ns = [V((0, 1, 0))] * len(k.v); c = []
    for i, p in enumerate(k.v): m = f(p, ns[i], k.vr[i]); c += [min(1, max(0, a * b)) for a, b in zip(k.vt[i], m)] + [1.0]
    ca.foreach_set('color', c); obs.append(o)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
bpy.ops.export_scene.gltf(filepath=os.path.join(HERE, 'out', 'via.glb'), export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True, export_yup=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_extras=True); print('FIN')
