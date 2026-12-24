"""Piezas con los materiales de public/tex/m: el nombre del material es el de la textura; tras «#» va el tinte, que viaja en el color de los vértices.
Lo usan build_ajuar.py y build_ciudad.py."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_kit import *
from mathutils.bvhtree import BVHTree
reset(); PI = math.pi; sin, cos = math.sin, math.cos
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

# ── luz de rincón por vértice y exportación ──
def exporta(OUTF, lejos=.45, dirs_n=12, fuerza=1.5):
    obs = []; total = 0
    for k in PIECES:
        bvh = BVHTree.FromPolygons([tuple(q) for q in k.v], k.f); N = [V((0, 0, 0)) for _ in k.v]
        for f, n in zip(k.f, k.n):
            for i, q in zip(f, n): N[i] += q
        dirs = [V((cos(a * 2.4) * math.sqrt(1 - ((a + .5) / dirs_n) ** 2), sin(a * 2.4) * math.sqrt(1 - ((a + .5) / dirs_n) ** 2), (a + .5) / dirs_n)) for a in range(dirs_n)]; seen = {}
        for i, (p, n) in enumerate(zip(k.v, N)):
            if n.length < 1e-6: continue
            n = n.normalized(); key = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key not in seen:
                q = n.to_track_quat('Z', 'Y'); h = 0
                for d in dirs: w = q @ d; _, m, _, hit = bvh.ray_cast(p + n * .02, w, lejos); h += (1 - hit / lejos) if hit is not None and m.dot(w) < 0 else 0      # si sale por dentro de otra pieza, no cuenta
                seen[key] = 1 - .72 * min(1, h / dirs_n * fuerza)
            a = seen[key]; c = k.vt[i]; k.vt[i] = (c[0] * a, c[1] * a, c[2] * a)
        total += k.tris(); obs.append(k.to_object())
    print(total, 'triángulos')
    for o in obs:
        o.data.uv_layers.remove(o.data.uv_layers['UV1'])
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]
    bpy.ops.export_scene.gltf(filepath=OUTF, export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print(round(os.path.getsize(OUTF) / 1e6, 2), 'MB')

