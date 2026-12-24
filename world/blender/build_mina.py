"""La mina: roca excavada (cueva.py), entibado de madera, vía estrecha, vagoneta y la entrada con su cobertizo.
python3 build_mina.py <cueva.npz> <modelos Poly Haven> <salida.glb> [previa.jpg…]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
import numpy as np
NPZ, PH, OUTF = sys.argv[1:4]; random.seed(1899); R = random.uniform
UVM.update(log_side=.9, beam=.9, oxido=1.3, rust=1.3, escombro=.5, chapa=.8)
LOG, VIG, TAB, HI, OX = 'log_side', 'beam', 'planks_dark', 'iron#6a6e74', 'oxido'
def scan(name, tris, unit=True):
    """piedra escaneada, reducida y centrada: vértices (ejes del juego) y triángulos"""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/{name}/{name}.gltf'); new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']; o = max(ms, key=lambda q: len(q.data.polygons)); out = []
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    n = sum(len(p.vertices)-2 for p in o.data.polygons); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris/n); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    v = np.array([(o.matrix_world @ q.co)[:] for q in o.data.vertices]); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); v -= (v.max(0)+v.min(0))/2; v /= np.abs(v).max() if unit else 1; f = np.array([p.vertices[:] for p in o.data.polygons]); [bpy.data.objects.remove(q) for q in new]; return v, f
ROCKS = [scan(n, t) for n, t in (('moon_rock_01', 110), ('moon_rock_03', 110), ('stone_01', 100), ('namaqualand_boulder_02', 120))]
def euler(a, b, c): return np.array(Euler((a, b, c)).to_matrix())
def lumps(items):             # (x, y, z, tamaño, veta)
    V_, F_, A = [], [], []; n = 0
    for x, y, z, s, vein in items: v, f = random.choice(ROCKS); q = (v*np.array([1, R(.7, 1), 1])) @ euler(R(0, 6), R(0, 6), R(0, 6)).T*s+np.array([x, y, z]); V_.append(q); F_.append(f+n); A.append(np.stack([np.full(len(q), vein), np.clip(.55+(q[:, 1]-y)/s*.45, .3, 1)], 1)); n += len(q)
    return np.concatenate(V_), np.concatenate(F_), np.concatenate(A)
def rock_object(name, v, f, a, tris=None, third=None):
    me = bpy.data.meshes.new(name); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], f.tolist()); me.materials.append(material('mineral')); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.concatenate([a, np.zeros((len(v), 1)) if third is None else third[:, None], np.ones((len(v), 1))], 1).ravel()); me.color_attributes.active_color = ca
    me.polygons.foreach_set('use_smooth', [True]*len(me.polygons)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if tris: bpy.context.view_layer.objects.active = o; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris/len(f); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.modifier_apply(modifier='d')
    return o
D = np.load(NPZ); cv, cf = D['v'], D['f']; import json
J = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/models/mina.json')))
free, (X0, Z0, CELL) = D['dist'], D['info']
def room(x, z): i, j = round((x-X0)/CELL), round((z-Z0)/CELL); return free[j, i] if 0 <= j < free.shape[0] and 0 <= i < free.shape[1] else -9
# la malla fina, solo en la boca: de ahí para dentro la saca el juego del campo
mid = cv[cf].mean(1); mouth = (mid[:, 2] > -1.4) | ((mid[:, 2] > -2.9) & (mid[:, 1] > 3.05)); cf = cf[mouth]; u, inv = np.unique(cf, return_inverse=True)
rock_object('boca', cv[u], inv.reshape(-1, 3)[:, ::-1], np.stack([np.zeros(len(u)), D['ao'][u]], 1), 9000, np.clip((.35-D['hueco'][u])/.3, 0, 1)*(cv[u][:, 2] < .7))
# cascotes al pie de las paredes, y más junto a las vetas
items = []
while len(items) < 95:
    x, z = R(-9, 10), R(-25, -1.5); d = room(x, z)
    if -.25 < d < .16 and not (abs(x) < .75 and z > -15): s = R(.05, .2) if random.random() < .8 else R(.2, .36); items.append((x, s*.3, z, s, 0))
for q in J['vetas']:
    for _ in range(9): a = q['rot']+R(-1.2, 1.2); r = R(.15, .75); items.append((q['x']+sin(a)*r, .03, q['z']+cos(a)*r, R(.05, .15), R(.35, 1)))
for _ in range(26): a = R(0, 6.3); r = R(2, 4.6); items.append((-5.4+cos(a)*r*.75, .02, 5.2+sin(a)*r*.6, R(.05, .22), 0))
rubble = rock_object('cascotes', *lumps(items))
# ── la vía: recta desde fuera y curva hacia la sala
PATH = [(0, 9.6), (0, 6), (0, 0), (0, -6), (0, -12), (.12, -14.2), (.75, -16.2), (1.9, -17.7), (3.4, -18.6), (4.6, -19.0)]
def spline(P, step=.05):
    Q = [V((a, 0, b)) for a, b in P]; out = []
    for i in range(len(Q)-1):
        a, b, c, d = Q[max(0, i-1)], Q[i], Q[i+1], Q[min(len(Q)-1, i+2)]; n = max(2, int((c-b).length/step))
        for k in range(n): t = k/n; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out+[Q[-1]]
LINE = spline(PATH); ACC = [0]
for a, b in zip(LINE, LINE[1:]): ACC.append(ACC[-1]+(b-a).length)
def rail(s): i = min(len(LINE)-2, max(0, int(np.searchsorted(ACC, s))-1)); t = (LINE[i+1]-LINE[i]).normalized(); return LINE[i]+t*(s-ACC[i]), t
def track(k, s0, s1):
    s = s0+.2
    while s < s1: p, t = rail(s); k.box(p.x+R(-.03, .03), .035, p.z, 1.05+R(-.08, .08), .09, .15, VIG+random.choice(['#8a7a68', '#75675a', '#998874']), rot=(0, math.atan2(t.x, t.z)+R(-.05, .05), R(-.012, .012)), bevel=.012); s += .52+R(-.03, .03)
    for e in (-1, 1):
        for prof, y, w, h in ((0, .087, .075, .012), (1, .115, .016, .05), (2, .145, .036, .022)):
            n = int((s1-s0)/.45); G = []
            for i in range(n+1): p, t = rail(s0+(s1-s0)*i/n); r = V((t.z, 0, -t.x)); c = p+r*e*.3; G.append([c+r*w/2*a+V((0, y+h/2*b, 0)) for a, b in ((1, -1), (1, 1), (-1, 1), (-1, -1), (1, -1))])
            k.sheet(G, 'oxido#b8a898' if prof < 2 else 'iron#a4a4a6', closed=False)
def post(k, x, z, y0, h, r, lean=0, mat=LOG): k.tube([(x, y0, z), (x+lean*.5+R(-.015, .015), y0+h*.5, z+R(-.02, .02)), (x+lean, y0+h, z)], [r*1.06, r, r*.95], mat, 12, smooth=2)
def beamlog(k, a, b, r, mat=LOG): a, b = V(a), V(b); m = (a+b)/2+V((0, -.012, 0)); k.tube([a, m, b], [r, r*1.03, r*.96], mat, 12, smooth=2)
def lantern(k, x, y, z):       # farol de minero colgado de un clavo
    k.tube([(x, y+.3, z), (x+.012, y+.24, z), (x, y+.2, z)], .004, HI, 5); k.tube([(x-.055, y+.05, z), (x-.062, y+.13, z), (x, y+.2, z), (x+.062, y+.13, z), (x+.055, y+.05, z)], .004, HI, 5, smooth=3)
    k.lathe([(0, -.115), (.062, -.115), (.066, -.1), (.066, -.055), (.05, -.045), (.045, -.035)], 'st_brass#8a6a42', 18, at=(x, y, z)); k.lathe([(.05, .04), (.058, .045), (.05, .07), (.028, .1), (.022, .125), (0, .13)], 'st_brass#8a6a42', 18, at=(x, y, z)); k.lathe([(.043, -.035), (.054, 0), (.045, .042)], 'vidrio', 16, at=(x, y, z)); k.lathe([(0, -.03), (.011, -.02), (.014, 0), (.006, .024), (0, .034)], 'llama', 8, at=(x, y, z)); [k.tube([(x+cos(a)*.052, y-.05, z+sin(a)*.052), (x+cos(a)*.062, y, z+sin(a)*.062), (x+cos(a)*.052, y+.048, z+sin(a)*.052)], .0028, HI, 4, smooth=2) for a in (.4, 1.97, 3.54, 5.1)]
# ── dentro: cuadros de entibación con su forro de tablas
k = P('dentro'); track(k, 9.4, ACC[-1]-.2)
for i, z in enumerate((-.2, -2.9, -5.6, -8.3, -11, -13.6)):
    for s in (-1, 1): post(k, s*1.36, z, -.05, 2.2, .125, -s*.1); k.box(s*1.25, 2.16, z, .16, .05, .2, VIG, rot=(0, 0, R(-.05, .05)), bevel=.01)
    beamlog(k, (-1.62, 2.31, z+R(-.03, .03)), (1.62, 2.31+R(-.03, .03), z), .135); [k.box(s*1.02, 2.02, z, .5, .07, .09, VIG, rot=(0, 0, s*.8), bevel=.01) for s in (-1, 1)]
    if i < 5:
        for q in range(7): x = -1.15+q*.38+R(-.05, .05); random.random() < .84 and k.box(x, 2.475+R(0, .03), z-1.35, .26+R(-.04, .05), .035, 2.9, TAB+random.choice(['', '#c0b4a4', '#a89c90']), rot=(R(-.012, .012), R(-.03, .03), R(-.04, .04)), bevel=.004)
        for s in (-1, 1):
            for y in (.5, .95, 1.4, 1.82): random.random() < .7 and k.box(s*(1.52-y*.035), y+R(-.06, .06), z-1.35, .035, .2+R(-.03, .05), 2.85, TAB+random.choice(['', '#b8ac9c']), rot=(R(-.015, .015), R(-.02, .02), s*.05), bevel=.004)
for x, z, h in ((1.2, -20.6, 3.9), (5.0, -20.4, 3.9), (4.7, -16.6, 3.5)): post(k, x, z, -.05, h, .15); k.box(x, h, z, .95, .16, .3, VIG, rot=(0, R(-.3, .3), 0), bevel=.02); k.box(x, h+.13, z, .7, .1, .26, VIG, bevel=.02); [k.box(x+s*.11, .09, z+.11, .1, .14, .16, VIG, rot=(0, s*.5, 0), bevel=.01) for s in (-1, 1)]
beamlog(k, (1.2, 4.12, -20.7), (5.1, 4.1, -20.4), .14); lamps = [(1.12, 1.62, -2.72), (-1.12, 1.62, -8.12), (1.12, 1.62, -13.42), (1.2, 1.85, -20.36), (5.0, 1.85, -20.16), (4.7, 1.8, -16.36), (-4.9, 1.5, -20.05)]
for x, y, z in lamps: lantern(k, x, y, z); k.tube([(x, y+.29, z), (x, y+.31, z-.14 if abs(x) < 6 else z)], .006, HI, 5)
post(k, -4.9, -19.98, 0, 1.95, .07)
# lo que hay por la sala: escalera, cubo, cuñas, caja de dinamita, puntales de repuesto, cuerda
for s in (-.2, .2): k.tube([(6.9+s*.9, 0, -20.6), (7.55+s*.9, 2.9, -21.1)], .03, VIG, 7)
for i in range(9): t = .08+i*.105; k.tube([(6.72+.65*t, 2.9*t, -20.6-.5*t), (7.08+.65*t, 2.9*t, -20.6-.5*t)], .017, VIG, 6)
for i in range(6): beamlog(k, (-.9+R(-.1, .1), .1+(i//3)*.18, -17.9-i%3*.2), (-.75+R(-.1, .1)+0, .1+(i//3)*.18, -20.1-i%3*.0), .085) if False else beamlog(k, (6.9+i%3*.2, .1+(i//3)*.17, -17.2), (7.3+i%3*.2, .1+(i//3)*.17, -19.3), .088)
def crate(k, x, y, z, w, h, d, ry, mat=TAB, lid=True, label=None):
    with k.at(x, y, z, ry=ry):
        n = max(2, round(h/.12)); [k.box(0, h*(i+.5)/n, s*d/2, w, h/n-.006, .018, mat, bevel=.003) for i in range(n) for s in (-1, 1)]; [k.box(s*w/2, h*(i+.5)/n, 0, .018, h/n-.006, d-.02, mat, bevel=.003) for i in range(n) for s in (-1, 1)]; k.box(0, .012, 0, w, .02, d, mat, bevel=0)
        for sx in (-1, 1): [k.box(sx*(w/2-.03), h/2, s*(d/2+.016), .05, h, .016, mat, bevel=.003) for s in (-1, 1)]
        if lid: m = max(2, round(d/.13)); [k.box(0, h+.01, -d/2+d*(i+.5)/m, w+.02, .018, d/m-.006, mat, bevel=.003) for i in range(m)]
        if label:
            with k.at(0, h*.52, d/2+.012): k.text(label, h*.2, .002, 'liso#7a1e16', res=2)
crate(k, 7.6, 0, -13.6, .62, .32, .42, -.9, label='DINAMITA'); crate(k, 7.75, .33, -13.65, .56, .3, .4, -.6, label='DINAMITA'); crate(k, .1, 0, -21.6, .55, .36, .4, .5, lid=False)
k.lathe([(0, 0), (.12, 0), (.155, .28), (.147, .28), (.112, .015), (0, .015)], 'chapa#9aa0a4', 18, at=(5.6, 0, -21.3)); k.tube([(5.45, .27, -21.3), (5.5, .38, -21.25), (5.6, .42, -21.22), (5.7, .38, -21.25), (5.75, .27, -21.3)], .006, HI, 5, smooth=3)
for q in range(5): k.ring(2.3, .03+q*.028, -23.1, .2-.006*(q%2), .015, 'canvas#a8895c', segs=22, sides=6)
# ── fuera: portada de troncos, muros de contención, cobertizo, tolva y tope
k = P('fuera'); track(k, 0, 9.4)
for s in (-1, 1):
    post(k, s*1.62, .62, -.1, 2.62, .185, -s*.14); post(k, s*2.02, .7, -.1, 2.3, .15, -s*.1)
    for i in range(6):            # troncos apilados que sujetan la ladera
        L = 3.4-i*.44; beamlog(k, (s*(2.15+R(-.02, .02)), .16+i*.3, .55), (s*(2.5+.04*i), .16+i*.3-.02, .55+L), .155)
    for z, h in ((1.7, 1.75), (2.9, 1.05)): post(k, s*2.12, z, -.1, h, .1, 0)
beamlog(k, (-2.35, 2.66, .64), (2.35, 2.7, .62), .2); beamlog(k, (-2.0, 3.0, .5), (2.05, 3.02, .5), .165); beamlog(k, (-1.75, 3.3, .32), (1.8, 3.29, .34), .15); beamlog(k, (-1.5, 3.55, .12), (1.45, 3.57, .12), .13)
for x in (-1.75, 1.75): k.ring(x, 2.68, .63, .205, .012, 'oxido', 'X', 18, 5)
with k.at(0, 3.02, .73): k.box(0, 0, 0, 2.3, .42, .045, TAB, bevel=.01); [k.box(0, s*.215, .01, 2.36, .045, .06, VIG, bevel=.008) for s in (-1, 1)]; [k.bolt(x, y, .025, .013, HI) for x in (-1.07, 1.07) for y in (-.13, .13)]
for x in (-1.28, 1.28): lantern(k, x, 2.12, .84); k.tube([(x, 2.41, .84), (x, 2.44, .7)], .006, HI, 5)
# tope de la vía
for s in (-1, 1): post(k, s*.38, 9.35, -.1, .85, .11); k.tube([(s*.38, .62, 9.35), (s*.38, .05, 8.75)], .06, LOG, 8)
beamlog(k, (-.65, .62, 9.27), (.65, .62, 9.27), .12)
# cobertizo de herramientas
with k.at(5.2, 0, 3.4, ry=-.55):
    for x in (-1.5, 1.5): post(k, x, .95, -.1, 2.35, .08); post(k, x, -.95, -.1, 1.95, .08)
    for x in (-1.5, 0, 1.5): beamlog(k, (x, 2.33, 1.25), (x, 1.88, -1.25), .055)
    for i in range(15): x = -1.75+i*.25; k.box(x, 2.17+R(-.006, .006), 0, .242, .022, 2.75+R(-.08, .08), TAB+random.choice(['', '#b0a494', '#9a9086', '#c4b6a2']), rot=(-.179, R(-.01, .01), R(-.02, .02)), bevel=.003)
    for i in range(12): x = -1.42+i*.258; k.box(x, .93, -1.0, .246, 1.92+R(-.05, .03), .022, TAB+random.choice(['', '#b0a494', '#9a9086']), rot=(0, 0, R(-.008, .008)), bevel=.003)
    k.box(0, .82, -.62, 2.5, .055, .55, 'planks', bevel=.008); [k.box(x, .4, z, .08, .8, .08, VIG, bevel=.008) for x in (-1.15, 1.15) for z in (-.82, -.42)]; k.box(0, .25, -.62, 2.3, .03, .45, 'planks', bevel=.004)
    crate(k, -.7, .27, -.62, .5, .26, .34, .1, lid=False); crate(k, .75, .27, -.6, .6, .3, .36, -.1, label='CLAVOS'); k.box(0, 1.35, -.96, 2.6, .07, .03, VIG, bevel=.006)
    k.lathe([(0, 0), (.1, 0), (.13, .22), (.123, .22), (.093, .012), (0, .012)], 'chapa#9aa0a4', 16, at=(.2, .85, -.6)); lantern(k, -1.0, .97, -.62)
    for q in range(4): k.ring(.95, 1.28-.0*q, -.93+q*.022, .15, .013, 'canvas#a8895c', 'Z', 20, 6)
    crate(k, 1.1, 0, .45, .7, .5, .5, .2); k.lathe([(0, 0), (.24, 0), (.29, .22), (.3, .42), (.29, .62), (.24, .84), (0, .82)], 'planks', 22, at=(-1.05, 0, .35)); [k.ring(-1.05, y, .35, r, .012, HI, segs=22, sides=5) for y, r in ((.12, .27), (.3, .3), (.54, .3), (.72, .27))]
# tolva sobre patas con mineral
with k.at(-3.9, 0, 7.4, ry=.35):
    for x in (-.8, .8):
        for z in (-.6, .6): post(k, x, z, -.1, 1.9, .08)
        beamlog(k, (x, .4, -.6), (x, 1.5, .6), .045)
    for y in (1.25, 1.85): [beamlog(k, (-.98, y, z), (.98, y, z), .06) for z in (-.68, .68)]
    for i in range(5):
        y = 1.35+i*.2; w = .62+i*.07
        for s in (-1, 1): k.box(0, y, s*w, 1.66, .19, .03, TAB, rot=(s*.33, 0, 0), bevel=.004); k.box(s*(.84), y, 0, .03, .19, w*2, TAB, bevel=.004)
    k.box(0, 1.24, 0, 1.6, .04, 1.25, TAB, bevel=0); k.box(0, 1.02, .78, .5, .04, .7, 'chapa#8a7a6a', rot=(.6, 0, 0), bevel=.004)
# troncos de repuesto
for i, (x, y) in enumerate(((0, .13), (.27, .13), (.54, .13), (.135, .36), (.4, .36), (.27, .59))): beamlog(k, (4.0+x, y, 6.0+R(-.1, .1)), (4.0+x, y, 8.6+R(-.1, .1)), .13)
exporta_piezas = list(PIECES)
# ── vagoneta: caja de chapa roblonada sobre bastidor de madera
k = P('vagoneta')
def tub(y, g=0): t = (y-.36)/.56; w, l = .27+.12*t+g, .44+.13*t+g; return [(-w, y, -l), (w, y, -l), (w, y, l), (-w, y, l)]
PL = 'oxido#c4b8b0'
for g, fl in ((0, False), (-.018, True)): lo, hi = tub(.36, g), tub(.92, g); [k.sheet([[lo[i], lo[(i+1) % 4]], [V(lo[i]).lerp(V(hi[i]), .5), V(lo[(i+1) % 4]).lerp(V(hi[(i+1) % 4]), .5)], [hi[i], hi[(i+1) % 4]]], PL, flip=not fl) for i in range(4)]
k.box(0, .355, 0, .56, .02, .9, PL, bevel=0); hi = tub(.93); lo = tub(.37)
for i in range(4): a, b = V(hi[i]), V(hi[(i+1) % 4]); k.tube([a, b], .017, 'iron#7a7470', 7); a2, b2 = V(lo[i]), V(lo[(i+1) % 4]); k.tube([a2, b2], .013, 'iron#7a7470', 6); k.tube([V(lo[i]), V(hi[i])], .015, 'iron#7a7470', 6)
for i in range(4):
    a, b, c, d = V(lo[i]), V(lo[(i+1) % 4]), V(hi[(i+1) % 4]), V(hi[i]); n = (b-a).cross(d-a).normalized()*(-1); m = 5 if i % 2 else 7
    e = Euler((0, 0, 0)); rot = n.to_track_quat('Y', 'Z').to_euler()
    for q in range(m+1):
        for t in (.06, .94): p = a.lerp(b, .05+.9*q/m).lerp(d.lerp(c, .05+.9*q/m), t); k.rivet(p.x, p.y, p.z, .011, 'iron#6a625c', rot)
    for q in (.33, .66) if i % 2 else (.5,): p0, p1 = a.lerp(b, q)+n*.004, d.lerp(c, q)+n*.004; k.tube([p0, p1], .012, 'iron#7a7470', 5)
for x in (-.2, .2): k.box(x, .285, 0, .08, .1, 1.22, VIG+'#7a6a58', bevel=.012)
for z in (-.55, .55): k.box(0, .285, z, .5, .1, .08, VIG+'#7a6a58', bevel=.012); k.tube([(-.05, .285, z+math.copysign(.05, z)), (-.05, .285, z+math.copysign(.12, z)), (.05, .285, z+math.copysign(.12, z)), (.05, .285, z+math.copysign(.05, z))], .011, HI, 6, smooth=2)
wheels = []
for z in (-.3, .3):
    k.cyl(0, .27-.095, z, .02, .72, HI, 'X', 10); [k.box(s*.2, .2, z, .07, .1, .13, HI, bevel=.012) for s in (-1, 1)]
    for s in (-1, 1):
        k.lathe([(.135, -.03), (.152, -.028), (.152, .018), (.178, .024), (.178, .034), (.135, .034), (.135, -.03)], 'iron#8a8a8c', 26, 'X', at=(s*.3, .175+.137-.137, z), rot=(0, 0, 0) if s < 0 else (0, PI, 0)); k.cyl(s*.3, .175, z, .038, .08, HI, 'X', 12, bevel=.008)
        for a in range(6): b = a*PI/3; k.tube([(s*.3, .175+.03*cos(b), z+.03*sin(b)), (s*.3, .175+.14*cos(b), z+.14*sin(b))], .012, HI, 6)
exporta(OUTF.replace('.glb', '_kit.glb'))
load = []
for i in range(46): x, z = R(-.27, .27), R(-.42, .42); load.append((x, .82+.16*(1-(abs(x)/.33)**2)*(1-(abs(z)/.5)**2)+R(-.03, .03), z, R(.07, .125), R(.2, 1) if random.random() < .55 else 0))
lv, lf, la = lumps(load); carga = rock_object('carga', lv, lf, la)
tol = [];
for i in range(60): x, z = R(-.7, .7), R(-.75, .75); tol.append((x, 2.05+.28*(1-(x/.8)**2)*(1-(z/.85)**2)+R(-.04, .04), z, R(.09, .17), R(.2, 1) if random.random() < .4 else 0))
tv, tf, ta = lumps(tol); c, s = cos(.35), sin(.35); tv = np.stack([tv[:, 0]*c+tv[:, 2]*s-3.9, tv[:, 1], -tv[:, 0]*s+tv[:, 2]*c+7.4], 1); rock_object('mineral_tolva', tv, tf, ta)
# montón de escombro
n, m = 56, 14; hv, hf = [], []
for j in range(m+1):
    for i in range(n): a = i/n*2*PI; r = j/m; w = 1+.13*sin(a*3+1)+.07*sin(a*7); y = 1.5*max(0, 1-r)**.8*(1+.12*sin(a*4+r*6))-.06+.05*math.sin(a*13+j*2.1)*(1-r); hv.append((-5.6+cos(a)*r*3.1*w, y, 4.4+sin(a)*r*2.5*w))
for j in range(m):
    for i in range(n): a, b = j*n+i, j*n+(i+1) % n; hf += [(a, b, a+n), (b, b+n, a+n)]
me = bpy.data.meshes.new('escombrera'); me.from_pydata([(p[0], -p[2], p[1]) for p in hv], [], hf); uv = me.uv_layers.new(name='UV0'); [setattr(uv.data[l.index], 'uv', (hv[l.vertex_index][0]*.42, hv[l.vertex_index][2]*.42)) for l in me.loops]; me.materials.append(material('escombro')); me.polygons.foreach_set('use_smooth', [True]*len(hf)); o = bpy.data.objects.new('escombrera', me); bpy.context.scene.collection.objects.link(o); ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [1.0]*4*len(hv))
bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUTF, export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
print({o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'}, round(os.path.getsize(OUTF)/1e6, 2), 'MB'); json.dump(lamps, open('/tmp/lamps.json', 'w')); bpy.ops.wm.save_as_mainfile(filepath='/tmp/mina.blend')
