"""Ropa de hacia 1899 para el personaje: sombreros, camisas, chalecos, abrigos, pantalones, botas y complementos.
Todo se modela aquí sobre el esqueleto del avatar; mangas y perneras parten de la malla original (Rocketbox, MIT) para
conservar sus pliegues. Sale un .glb con una malla por prenda (se visten y se funden en el juego: src/game/Ropa.js) y un atlas
con el relieve (ropa_n) y el sombreado de pliegues y costuras (ropa_d).
Uso: python3 build_ropa.py <avatar.glb sin comprimir> <m009_body_color.png> <m009_body_normal.png> <carpeta de salida>"""
import bpy, sys, math, os, numpy as np
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy import ndimage as nd
AV, COL, NOR, OUT = sys.argv[1:5]; os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(1899)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=AV)
AVA = next(o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 9000); RIG = AVA.parent
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o is not AVA]: bpy.data.objects.remove(o)
RIG.animation_data_clear(); RIG.data.pose_position = 'REST'
WM = AVA.matrix_world.copy(); ME = AVA.data; CO = np.array([(WM @ v.co)[:] for v in ME.vertices]); UVL = ME.uv_layers[0].data
VG = {g.index: g.name for g in AVA.vertex_groups}; W0 = [{VG[g.group]: g.weight for g in v.groups if g.weight > 1e-3} for v in ME.vertices]
MATN = [s.material.name for s in AVA.material_slots]; BODY = [p for p in ME.polygons if MATN[p.material_index] == 'avatar_body']
B = lambda n: np.array((RIG.matrix_world @ RIG.data.bones['Bip01 ' + n].head_local)[:])
lerp = lambda a, b, t: a + (b - a) * t
def step(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ── islas de la malla original que se aprovechan (lado izquierdo; el derecho es su reflejo)
par = {}
def find(a):
    while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
    return a
key = lambda l: (round(UVL[l].uv[0], 4), round(UVL[l].uv[1], 4))
for p in BODY:
    k = [key(l) for l in p.loop_indices]
    for q in k[1:]: par[find(k[0])] = find(q)
isl = {}
for p in BODY: isl.setdefault(find(key(p.loop_indices[0])), []).append(p)
def island(u0, u1, v0, v1):
    for ps in isl.values():
        c = np.mean([UVL[l].uv[:] for p in ps for l in p.loop_indices], 0)
        if u0 < c[0] < u1 and v0 < c[1] < v1 and len(ps) > 100: return ps
LEG, SLEEVE, HAND = island(.73, .99, .6, .96), island(.73, .99, .2, .54), island(.78, .99, .02, .14)
cloth = [i for p in BODY for i in p.vertices if CO[i][2] > .06 and (abs(CO[i][0]) < .6)]; cloth = sorted(set(cloth) - {i for p in HAND for i in p.vertices})
KD = KDTree(len(cloth)); [KD.insert(Vector(CO[i]), i) for i in cloth]; KD.balance()
def copyw(p, n=5):
    acc = {}
    for _, i, d in KD.find_n(Vector(p), n):
        for b, w in W0[i].items(): acc[b] = acc.get(b, 0) + w / (d + .012)
    return acc

# ── atlas ──
S = 2048; NH = np.full((S, S, 3), .5, 'f4'); NH[..., 2] = 1; DT = np.zeros((S, S, 3), 'f4'); DT[..., 0] = .5
RECT = {'leg': (0, 0, 576, 820), 'sleeve': (0, 820, 576, 786), 'misc': (0, 1606, 576, 442), 'shirt': (576, 0, 1472, 344), 'vest': (576, 344, 1472, 340), 'coat': (576, 684, 1472, 360), 'skirt': (576, 1044, 1472, 340), 'hat': (576, 1384, 1472, 220), 'boot': (576, 1604, 1472, 300), 'waist': (576, 1904, 1472, 144)}
PAD = 4
def uvr(name, u, v):  # u, v en 0..1 dentro del recuadro (v hacia arriba) → uv del atlas
    x, y, w, h = RECT[name]; return np.stack([(x + PAD + np.asarray(u, float) * (w - 2 * PAD)) / S, 1 - (y + h - PAD - np.asarray(v, float) * (h - 2 * PAD)) / S], -1)
def paint(name, fn, size, wrap=True):
    """fn(u, v) → (altura en metros, puntadas 0..1); size: metros que abarca el recuadro"""
    x, y, w, h = RECT[name]; u, v = np.meshgrid((np.arange(w) - PAD + .5) / (w - 2 * PAD), 1 - (np.arange(h) - PAD + .5) / (h - 2 * PAD)); H, st = fn(u, v); mx, my = size[0] / (w - 2 * PAD), size[1] / (h - 2 * PAD)
    gx = np.gradient(H, axis=1) / mx; gy = -np.gradient(H, axis=0) / my; n = np.stack([-gx, -gy, np.ones_like(H)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    NH[y:y + h, x:x + w] = n * .5 + .5; soft = nd.gaussian_filter(H, (10, 10)); wide = nd.gaussian_filter(H, (26, 26)); ao = np.clip(.5 + (H - soft) * 34 + (H - wide) * 6, .2, .74); DT[y:y + h, x:x + w] = np.stack([ao, np.clip(st, 0, 1), np.zeros_like(ao)], -1)
def noise(u, v, fu, fv, seed, wrap=True):
    r = np.random.default_rng(seed); nu, nv = max(2, int(fu)), max(2, int(fv) + 2); g = r.random((nv + 1, nu + (0 if wrap else 1))); g = np.concatenate([g, g[:, :1]], 1) if wrap else g
    x = np.clip(u, 0, .99999) * (g.shape[1] - 1); yy = np.clip(v, 0, .99999) * nv; i, j = x.astype(int), yy.astype(int); a, b = x - i, yy - j; a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b); return (g[j, i] * (1 - a) + g[j, i + 1] * a) * (1 - b) + (g[j + 1, i] * (1 - a) + g[j + 1, i + 1] * a) * b - .5
line = lambda d, w: np.exp(-(d / w) ** 2)
def seam(d, m, stitch_u, st, depth=.0012, off=.007, both=False):
    """costura: surco en d=0 (metros) y pespunte a un lado"""
    H = -depth * line(d, .0022) + depth * .7 * line(d - off * .55, .005); dash = (np.sin(stitch_u * 2 * np.pi / .0065) > -.25).astype('f4'); st[...] = np.maximum(st, line(d - off, .0014) * dash * m)
    if both: st[...] = np.maximum(st, line(d + off, .0014) * dash * m)
    return H * m
# original: relieve tal cual, y del color solo el claroscuro
def crop(name, uv0, uv1, src, chan):
    x, y, w, h = RECT[name]; L = src.shape[0]; X0, X1, Y0, Y1 = uv0[0] * L, uv1[0] * L, (1 - uv1[1]) * L, (1 - uv0[1]) * L
    yy, xx = np.meshgrid(lerp(Y0, Y1, (np.arange(h) - PAD + .5) / (h - 2 * PAD)), lerp(X0, X1, (np.arange(w) - PAD + .5) / (w - 2 * PAD)), indexing='ij'); return np.stack([nd.map_coordinates(src[..., c], [yy, xx], order=1, mode='nearest') for c in range(chan)], -1)
def box(ps): u = np.array([UVL[l].uv[:] for p in ps for l in p.loop_indices]); return u.min(0), u.max(0)
imc = np.asarray(Image.open(COL).convert('RGB')).astype('f4') / 255; imn = np.asarray(Image.open(NOR).convert('RGB')).astype('f4') / 255
for name, ps in (('leg', LEG), ('sleeve', SLEEVE)):
    a, b = box(ps); n = crop(name, a, b, imn, 3); c = crop(name, a, b, imc, 3); L = c @ np.array([.3, .59, .11]); L = np.log(L + .02); L -= nd.gaussian_filter(L, 90, mode='nearest'); x, y, w, h = RECT[name]
    NH[y:y + h, x:x + w] = n; DT[y:y + h, x:x + w, 0] = np.clip(.5 + L * .42, .16, .86); print(name, 'uv', a.round(3), b.round(3))

# ── piezas ──
class Part:
    """malla suelta con uv de atlas, uv en metros (dibujo de la tela), tono 0..3 y pesos"""
    def __init__(s): s.v, s.f, s.uv, s.um, s.tone, s.w, s.nrm = [], [], [], [], [], [], []
    def add(s, v, f, uv, um, tone, w):
        k = len(s.v); s.v += [tuple(q) for q in v]; s.f += [tuple(i + k for i in q) for q in f]; s.uv += [tuple(q) for q in uv]; s.um += [tuple(q) for q in um]; s.tone += [tone] * len(v) if np.isscalar(tone) else list(tone); s.w += w; return s
    def merge(s, o): return s.add(o.v, o.f, o.uv, o.um, o.tone, o.w)
    def mirror(s):
        o = Part(); sw = lambda n: n.replace(' L ', ' # ').replace(' R ', ' L ').replace(' # ', ' R ')
        o.add([(-x, y, z) for x, y, z in s.v], [q[::-1] for q in s.f], s.uv, [(-a, b) for a, b in s.um], s.tone, [{sw(n): w for n, w in d.items()} for d in s.w]); return o
    def both(s): return Part().merge(s).merge(s.mirror())
def grid(P, rect, tone=0, w=None, closed=False, flip=False, um=None, u=None, v=None, blur=3, rot=0):
    """P[i, j]: i a lo largo (v), j alrededor (u)"""
    P = np.asarray(P, float); n, m = P.shape[:2]; d1 = np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0); d0 = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1); U = np.concatenate([[0], np.cumsum(d1)]); V = np.concatenate([[0], np.cumsum(d0)])
    uu = np.linspace(0, 1, m) if u is None else np.asarray(u); vv = np.linspace(0, 1, n) if v is None else np.asarray(v); J, I = np.meshgrid(uu, vv); A = uvr(rect, J, I).reshape(-1, 2); M = np.stack(np.meshgrid(U - U[-1] / 2, V), -1).reshape(-1, 2) if um is None else um.reshape(-1, 2)
    if rot: M = M[:, ::-1]
    f = [(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)]; f = [q[::-1] for q in f] if flip else f; X = P.reshape(-1, 3)
    if callable(w): W = [w(p) for p in X]
    elif isinstance(w, str): W = [{'Bip01 ' + w: 1}] * len(X)
    elif w is None: W = blurw([copyw(p) for p in X], n, m, blur, closed)
    else: W = w
    return Part().add(X, f, A, M, tone, W)
def blurw(W, n, m, it, closed):
    names = sorted({b for d in W for b in d}); ix = {b: i for i, b in enumerate(names)}; A = np.zeros((n, m, len(names)))
    for k, d in enumerate(W):
        t = sum(d.values()) or 1
        for b, w in d.items(): A[k // m, k % m, ix[b]] = w / t
    for _ in range(it): A = nd.uniform_filter(A, (3, 3, 1), mode=('nearest', 'wrap' if closed else 'nearest', 'nearest'))
    if closed: A[:, -1] = A[:, 0]
    out = []
    for q in A.reshape(-1, len(names)):
        top = np.argsort(q)[-4:]; t = q[top].sum(); out.append({names[i]: q[i] / t for i in top if q[i] / t > .01})
    return out
# el tronco, por alturas: medio ancho, delante, detrás y centro en y
TOR = np.array([(.80, .186, .150, .150, .012), (.88, .188, .156, .138, .014), (.95, .188, .160, .130, .016), (1.02, .182, .160, .122, .019), (1.08, .179, .158, .117, .02), (1.16, .184, .159, .114, .02), (1.24, .192, .158, .117, .02), (1.31, .198, .153, .119, .02), (1.37, .202, .143, .117, .02), (1.42, .203, .126, .113, .019), (1.455, .202, .113, .109, .016), (1.482, .193, .099, .101, .011), (1.504, .164, .087, .091, .005), (1.522, .122, .077, .080, -.002), (1.534, .094, .070, .070, -.006), (1.545, .078, .064, .064, -.009)])
def torso(z, th, off=0, p=2.35):
    """punto del tronco a una altura (puede ser matriz) y ángulo (0 delante, + hacia su izquierda)"""
    from scipy.interpolate import PchipInterpolator as I
    global _T
    try: _T
    except NameError: _T = [I(TOR[:, 0], TOR[:, k]) for k in range(1, 5)]
    z, th = np.broadcast_arrays(np.asarray(z, float), np.asarray(th, float)); a, f, b, c = (q(z) for q in _T); s, k = np.sin(th), np.cos(th); r = np.where(k > 0, f, b); up = step(1.44, 1.52, z)
    rr = (np.abs(s / (a + off)) ** p + np.abs(k / (r + off)) ** p) ** (-1 / p); return np.stack([s * rr, c - k * rr, z + off * up * .9], -1)
def rows(z0, z1, n): t = np.linspace(0, 1, n); return z0 + (z1 - z0) * t
def shoulders(z0, n=22): return np.concatenate([np.linspace(z0, 1.40, n - 11, endpoint=False), [1.40, 1.425, 1.45, 1.468, 1.482, 1.494, 1.505, 1.515, 1.524, 1.532, 1.538]])
TH = lambda n, a=-math.pi, b=math.pi: np.linspace(a, b, n)
def wrapuv(th): return (np.asarray(th) + math.pi) / (2 * math.pi)
def body_tube(z, off, rect, tone=0, n=57, a=-math.pi, b=math.pi, extra=None, zr=(.9, 1.54), blur=3, w=None):
    """tubo del tronco; a y b pueden depender de la altura (delantera abierta)"""
    z = np.asarray(z); A = a(z) if callable(a) else np.full(len(z), a); Bb = b(z) if callable(b) else np.full(len(z), b); t = np.linspace(0, 1, n); th = A[:, None] + (Bb - A)[:, None] * t[None]; o = off(z[:, None], th) if callable(off) else off; P = torso(z[:, None], th, o)
    if extra: P = extra(P, z[:, None], th)
    uv = uvr(rect, wrapuv(th), (z[:, None] - zr[0]) / (zr[1] - zr[0]) * np.ones_like(th)); um = np.stack([th * .19, np.broadcast_to(z[:, None], th.shape)], -1)
    g = grid(P, rect, tone, closed=not callable(a) and abs(b - a) > 6.2, um=um, blur=blur, w=w); g.uv = [tuple(q) for q in uv.reshape(-1, 2)]; return g
def ribbon(pts, nor, width, thick, tone, w=None, rect='misc', uv=(.05, .05), taper=None):
    """cinta con canto: solapas, tapetas, correas"""
    P = np.asarray(pts, float); N = np.asarray(nor, float); N /= np.linalg.norm(N, axis=1, keepdims=True); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; X = np.cross(T, N); wd = np.full(len(P), width) if np.isscalar(width) else np.asarray(width)
    if taper is not None: wd = wd * taper
    prof = [(-.5, -.2), (-.5, .75), (-.44, 1), (0, 1.12), (.44, 1), (.5, .75), (.5, -.2)]; G = np.stack([P + X * (k * wd)[:, None] + N * thick * h for k, h in prof], 1); g = grid(G, rect, tone, w=w, blur=1); g.uv = [tuple(q) for q in np.repeat([uvr(rect, *uv)], len(g.v), 0)]; return g
def disc(c, n, r, t, tone, w, rect='misc', uv=(.05, .05), sides=12, dome=.4):
    n = Vector(n).normalized(); a = n.orthogonal().normalized(); b = n.cross(a); c = Vector(c); v = []; f = []
    for h, k in ((0, 1), (t * .75, 1), (t, .82), (t * (1 - dome * .5), .55)): v += [c + n * h + (a * math.cos(i / sides * 6.2832) + b * math.sin(i / sides * 6.2832)) * r * k for i in range(sides)]
    v.append(c + n * t * (1 - dome * .5)); 
    for q in range(3): f += [(q * sides + i, q * sides + (i + 1) % sides, (q + 1) * sides + (i + 1) % sides, (q + 1) * sides + i) for i in range(sides)]
    f += [(3 * sides + i, 3 * sides + (i + 1) % sides, 4 * sides) for i in range(sides)]; W = copyw(c) if w is None else {'Bip01 ' + w: 1} if isinstance(w, str) else w; return Part().add(v, f, [uvr(rect, *uv)] * len(v), [(0, 0)] * len(v), tone, [W] * len(v))
def wire(pts, r, tone, w=None, sides=6, uv=(.05, .05)):
    P = [Vector(p) for p in pts]; v = []; prev = None
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); a = t.orthogonal().normalized() if prev is None else (prev - t * prev.dot(t)).normalized(); prev = a; b = t.cross(a); rr = r if np.isscalar(r) else r[i]; v += [p + (a * math.cos(k / sides * 6.2832) + b * math.sin(k / sides * 6.2832)) * rr for k in range(sides)]
    f = [(i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k) for i in range(len(P) - 1) for k in range(sides)]; f += [tuple(range(sides))[::-1], tuple(range(len(v) - sides, len(v)))]; ln = np.concatenate([[0], np.cumsum([(P[i + 1] - P[i]).length for i in range(len(P) - 1)])])
    W = [copyw(p) for p in v] if w is None else [{'Bip01 ' + w: 1}] * len(v) if isinstance(w, str) else [w] * len(v); return Part().add(v, f, [uvr('misc', *uv)] * len(v), [(k / sides * 6.28 * (r if np.isscalar(r) else max(r)), ln[i]) for i in range(len(P)) for k in range(sides)], tone, W)
def original(ps, rect, off=0, scale=(1.6, 1.6), tone=0, sel=None, shape=None, fine=True, tuck_=None):
    """trozo de la malla de Rocketbox: su topología, sus pliegues y sus pesos"""
    a, b = box(ps); ids = {}; o = Part(); vs, uvs, ums, ws, fs = [], [], [], [], []; N = {}
    for p in ps:
        n = (WM.to_3x3() @ p.normal).normalized()
        for i in p.vertices: N[i] = N.get(i, Vector()) + n * p.area
    N2 = {}
    for i, n in N.items(): k = tuple(np.round(CO[i], 4)); N2[k] = N2.get(k, Vector()) + n
    for p in ps:
        if sel and not sel(np.mean([CO[i] for i in p.vertices], 0), (WM.to_3x3() @ p.normal).normalized()): continue
        q = []
        for i, l in zip(p.vertices, p.loop_indices):
            uv = UVL[l].uv; k = (i, round(uv[0], 4), round(uv[1], 4))
            if k not in ids:
                ids[k] = len(vs); n = np.array(N2[tuple(np.round(CO[i], 4))].normalized()[:]); c = CO[i] + n * (off(CO[i]) if callable(off) else off); c = shape(c) if shape else c; vs.append(c); t = (np.array(uv[:]) - a) / (b - a); uvs.append(uvr(rect, *t)); ums.append((uv[0] * scale[0], uv[1] * scale[1])); ws.append(W0[i])
            q.append(ids[k])
        if len(set(q)) > 2: fs.append(q)
    if fine:
        vs, fs, uvs, ums = curve(vs, fs, uvs, ums, ws, fine)
        if tuck_: vs, fs, uvs, ums = curve(vs, fs, uvs, ums, ws, fine); vs = [tuck_(c) for c in vs]; fs = [q for q in fs if max(vs[i][2] for i in q) > .362]
        return o.add(vs, fs, uvs, ums, tone, ws)
    return o.add(vs, fs, uvs, ums, tone, ws)
def curve(vs, fs, uvs, ums, ws, n):
    """parte cada cara en cuatro siguiendo la curvatura (Phong): adiós a las siluetas de polígono"""
    vs = [np.asarray(v, float) for v in vs]; k3 = lambda v: tuple(np.round(v, 5)); N = {}
    for q in fs:
        P = [vs[i] for i in q]; m = np.cross(P[1] - P[0], P[2] - P[0]) + (np.cross(P[2] - P[0], P[3] - P[0]) if len(q) > 3 else 0)
        for i in q: N[k3(vs[i])] = N.get(k3(vs[i]), 0) + m
    nn = [N[k3(v)] / (np.linalg.norm(N[k3(v)]) + 1e-12) if k3(v) in N else np.zeros(3) for v in vs]; mid = {}; out = []
    def add(ix):
        key_ = tuple(sorted(ix))
        if key_ not in mid:
            m = np.mean([vs[i] for i in ix], 0); proj = np.mean([m - nn[i] * float((m - vs[i]) @ nn[i]) for i in ix], 0); mid[key_] = len(vs); vs.append(m + (proj - m) * .7); uvs.append(np.mean([uvs[i] for i in ix], 0)); ums.append(np.mean([ums[i] for i in ix], 0)); d = {}
            for i in ix:
                for b, w in ws[i].items(): d[b] = d.get(b, 0) + w / len(ix)
            ws.append(d)
        return mid[key_]
    for q in fs:
        e = [add((q[i], q[(i + 1) % len(q)])) for i in range(len(q))]
        if len(q) == 3: out += [(q[0], e[0], e[2]), (q[1], e[1], e[0]), (q[2], e[2], e[1]), tuple(e)]
        else: c = add(tuple(q)); out += [(q[i], e[i], c, e[i - 1]) for i in range(len(q))]
    return vs, out, uvs, ums
GARMENTS = {}
def garment(name, *parts): p = Part(); [p.merge(q) for q in parts if q]; GARMENTS[name] = p; print(name, len(p.v), 'v', sum(len(f) - 2 for f in p.f), 't')

# ══ pliegues y costuras ══
def folds_shirt(u, v):
    th = (u - .5) * 2 * np.pi; z = .9 + v * .64; st = np.zeros_like(u); x = th * .19; low = step(1.22, 1.0, z)
    H = noise(u, v, 26, 4, 1) * .009 * low + noise(u, v, 44, 5, 2) * .0045 * low + noise(u, v, 12, 9, 3) * .006 + noise(u, v, 24, 20, 4) * .0025
    for s in (-1, 1): # tiran desde la axila
        d = np.hypot((th - s * 1.45) * .2, z - 1.38); a = np.arctan2(z - 1.38, (th - s * 1.45) * .2 * s); H += np.sin(a * 9 + s) * .0035 * np.exp(-((d - .1) / .06) ** 2)
        H += seam(th * .19 - s * .19 * 1.57, step(1.36, 1.3, z), z, st)
    H += seam(np.where(np.abs(th) > 1.9, z - 1.435, 9), 1, x, st); return H, st
paint('shirt', folds_shirt, (1.2, .64))
def folds_vest(u, v):
    th = (u - .5) * 2 * np.pi; z = .9 + v * .64; x = th * .2; st = np.zeros_like(u); H = noise(u, v, 14, 8, 11) * .004 + noise(u, v, 30, 16, 12) * .0014
    for s in (-1, 1):
        H += seam(x - s * .3, 1, z, st) + seam((np.abs(th) - 2.45) * .2, .5, z, st)
        for zz, w in ((1.085, .055), (1.27, .042)): # bolsillos de ribete
            dx = (x - s * .115 - (0 if zz < 1.2 else 0)); m = (np.abs(dx) < w); q = z - zz - dx * s * .12; H += np.where(m, .0022 * line(q - .006, .006) - .003 * line(q, .0022), 0); st[...] = np.maximum(st, m * line(np.abs(q - .006) - .008, .0013) * .8)
    H += seam(th * .19 - 3.1 * .19, 1, z, st) + seam(th * .19 + 3.1 * .19, 1, z, st, both=False); return H, st
paint('vest', folds_vest, (1.26, .64))
def folds_coat(u, v):
    th = (u - .5) * 2 * np.pi; z = .9 + v * .64; x = th * .21; st = np.zeros_like(u); H = noise(u, v, 12, 6, 21) * .007 + noise(u, v, 26, 12, 22) * .0028 + noise(u, v, 30, 3, 23) * .004 * step(1.15, .95, z)
    for s in (-1, 1):
        H += seam(x - s * .32, 1, z, st) + seam(x - s * .52, .8, z, st); dx = x - s * .15; m = np.abs(dx) < .07; q = z - 1.03; H += np.where(m & (q < 0) & (q > -.055), .0028, 0); st[...] = np.maximum(st, (np.abs(dx) < .066) * line(q + .049, .0014) * .8)
        d = np.hypot((th - s * 1.45) * .21, z - 1.38); a = np.arctan2(z - 1.38, (th - s * 1.45) * .21 * s); H += np.sin(a * 7 + s) * .004 * np.exp(-((d - .11) / .06) ** 2)
    H = nd.gaussian_filter(H, .7); H += seam(np.where(np.abs(th) > 3.0, 0 * th + (np.pi - np.abs(th)) * .21, 9), 1, z, st); return H, st
paint('coat', folds_coat, (1.32, .64))
def folds_skirt(u, v):
    st = np.zeros_like(u); H = noise(u, v, 13, 1, 31) * .022 * step(1, .2, v) + noise(u, v, 25, 2, 32) * .008 * step(1, .4, v) + noise(u, v, 22, 10, 33) * .003; H += seam(v * .62 - .03, 1, u * 1.5, st) ; H += seam((u - .27) * 1.5, 1, v * .6, st) + seam((u - .73) * 1.5, 1, v * .6, st); return H, st
paint('skirt', folds_skirt, (1.5, .62))
def folds_hat(u, v): return noise(u, v, 18, 5, 41) * .0035 + noise(u, v, 40, 9, 42) * .0014, np.zeros_like(u)
paint('hat', folds_hat, (.75, .3))
def folds_boot(u, v): # u alrededor (0 delante), v: 0 puntera … .45 tobillo … 1 boca
    st = np.zeros_like(u); th = (u - .5) * 2 * np.pi; H = noise(u, v, 14, 14, 51) * .0026 + noise(u, v, 34, 30, 52) * .0008; a = step(.36, .46, v) * step(.68, .54, v); H += np.sin(v * 118 + np.cos(th * 2) * 3 + noise(u, v, 8, 5, 53) * 9) * .0021 * a; a2 = step(.13, .19, v) * step(.33, .25, v) * step(1.4, .5, np.abs(th)); H += np.sin(v * 170 + np.abs(th) * 4) * .0015 * a2
    for s in (-1, 1): H += seam((th - s * 1.57) * .055, step(.42, .5, v), v * .5, st, both=True)
    for k in range(3): # pespunte de adorno de la caña
        c = .80 + k * .026 + .055 * np.cos(np.abs(((th / np.pi) % 1) - .5) * 2 * np.pi * 1.0); m = step(.6, .66, v); st = np.maximum(st, line((v - c) * .5, .0014) * m * .9); H += -.0008 * line((v - c) * .5, .002) * m
    st = np.maximum(st, line((v - (.175 + .03 * np.cos(th))) * .5, .0014) * (np.abs(th) < 1.7) * .8); return H, st
paint('boot', folds_boot, (.36, .5))
def folds_waist(u, v):
    th = (u - .5) * 2 * np.pi; x = th * .19; z = v * .16; st = np.zeros_like(u); H = noise(u, v, 24, 2, 61) * .0045 * step(.12, .04, z) + noise(u, v, 50, 5, 62) * .001; H += seam(z - .118, 1, x, st) + seam(np.abs(x) - .30, 1, z, st) + seam(np.where(np.abs(x) < .1, x - .018, 9), step(.12, .1, z), z, st)
    for s in (-1, 1): H += seam(np.where((np.abs(x - s * .17) < .06), (z - .1) - (x - s * .17) * s * .75, 9), 1, x, st)
    return H, st
paint('waist', folds_waist, (1.2, .16))
def folds_misc(u, v): return noise(u, v, 22, 14, 71, False) * .002 + noise(u, v, 44, 30, 72, False) * .0007, np.zeros_like(u)
paint('misc', folds_misc, (.45, .34))

# ══ camisas ══
def cuff(off=.004, z=1, tone=0, l0=.845, l1=1.0, flare=0):
    """puño: tubo al final del antebrazo"""
    a, b = B('L Forearm'), B('L Hand'); t = (b - a) / np.linalg.norm(b - a); u = np.cross(t, [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(t, u); th = np.linspace(0, 2 * np.pi, 21); R = []
    for k, (l, r) in enumerate(((l0 - .004, .040 + off), (l0, .0465 + off), (l0 + .02, .0465 + off), (l1 - .012, .0435 + off + flare), (l1, .0415 + off + flare), (l1 + .003, .038 + off + flare), (l1 - .02, .034 + off + flare))): c = lerp(a, b, l) + np.array([0, -.002, 0]); R.append([c + (u * math.cos(q) * .92 + w * math.sin(q)) * r for q in th])
    return grid(R, 'misc', tone, w=lambda p: {'Bip01 L Forearm': .85, 'Bip01 L Hand': .15}, u=np.linspace(.1, .9, 21), v=np.linspace(.1, .4, 7), flip=True)
def sleeves(off=0, tone=0, cuffs=True, ctone=None, big=0): # hacia el hombro se mete bajo la sisa
    ax = B('L UpperArm'); f = lambda c: off - .011 * step(.255, .19, c[0]) * step(1.38, 1.46, c[2]) - .003 * step(.23, .18, c[0]); s = original(SLEEVE, 'sleeve', f, (1.62, 1.62), tone); p = Part().merge(s)
    if cuffs: p.merge(cuff(off + big, tone=tone if ctone is None else ctone))
    return p.both()
def placket(z0, z1, off, width=.032, tone=0, thick=.0022, x=0): z = np.linspace(z0, z1, 16); P = torso(z, x / .16, off); N = np.stack([0 * z, -np.ones_like(z), step(1.38, 1.5, z) * .9], -1); return ribbon(P, N, width, thick, tone)
def buttons(zs, off, tone=2, r=.0058, x=0, t=.0032): return [disc(torso(z, x / .16, off), (0, -1, .25 * float(step(1.36, 1.46, z))), r, t, tone, None) for z in zs]
def collar(off=.002, h=.036, gap=.10, tone=0, turn=.042, points=.05, open_=0.):
    """tirilla y cuello vuelto con sus picos"""
    th = np.linspace(-math.pi + gap * 0, math.pi, 49); th = np.linspace(gap + open_, 2 * math.pi - gap - open_, 45); front = np.exp(-((np.minimum(th, 2 * math.pi - th) - gap) / .55) ** 2); base = torso(1.532, th, off); c = np.array([0, -.008, 0]); rad = base - c; rad[:, 2] = 0; ru = rad / np.linalg.norm(rad, axis=1, keepdims=True); z0 = 1.520 - .030 * np.cos(th / 1) * .7 - .012
    lo = c + ru * (np.linalg.norm(rad, axis=1) + .003)[:, None]; lo[:, 2] = z0; hi = c + ru * (np.linalg.norm(rad, axis=1) - .004)[:, None]; hi[:, 2] = z0 + h; mid = (lo + hi) / 2 + ru * .003; W = lambda p: {'Bip01 Neck': .55, 'Bip01 Spine2': .45}
    out = grid([lo, mid, hi], 'misc', tone, w=W, u=np.linspace(.05, .95, 45), v=[.5, .55, .6])
    if turn: # la vuelta: baja por fuera y acaba en picos delante
        drop = turn + points * front; e1 = hi + ru * .005 + [0, 0, .003]; e2 = lo + ru * .012; e2[:, 2] = hi[:, 2] - drop * .55; e3 = lo + ru * (.020 + .012 * front)[:, None]; e3[:, 2] = hi[:, 2] - drop; side = np.sign(np.sin(th)) * front; e3[:, 0] += side * .016; e2[:, 0] += side * .007; e4 = e3 - ru * .003; e4[:, 2] += .004; out.merge(grid([hi, e1, e2, e3, e4], 'misc', tone, w=lambda p: {'Bip01 Neck': .4, 'Bip01 Spine2': .6}, u=np.linspace(.05, .95, 45), v=[.6, .62, .75, .9, .92], flip=True))
    return out
base = lambda off=0, tone=0, z0=1.004: body_tube(shoulders(z0), off, 'shirt', tone)
pocket = lambda x, z, off, w=.085, h=.1, tone=0, flap=False: patch(x, z, off, w, h, tone, flap)
def patch(x, z, off, w, h, tone, flap):
    """bolsillo de parche con sus bordes"""
    a = np.linspace(-1, 1, 9); b = np.linspace(-1, 1, 8); X, Z = np.meshgrid(a, b); lift = np.minimum(np.minimum(1 - np.abs(X), 1 - np.abs(Z)) * 10, 1); zz = z + Z * h / 2 + np.where(Z < -.6, -(1 - np.abs(X)) * .012, 0); P = torso(zz, (x + X * w / 2) / .17, off - .002 + lift * .0036); g = grid(P, 'misc', tone, u=np.linspace(.1, .4, 9), v=np.linspace(.1, .4, 8), blur=0); 
    if flap: zf = np.linspace(-1, 1, 5)[:, None] * np.ones((1, 9)); P = torso(z + h / 2 - .012 - (1 - zf) * .014 - (1 - np.abs(a))[None] * (1 - zf) * .006, (x + a[None] * (w / 2 + .003)) / .17, off + .0035 + .0015 * (zf < 1)); g.merge(grid(P, 'misc', tone, u=np.linspace(.1, .4, 9), v=np.linspace(.5, .7, 5), blur=0)); g.merge(disc(torso(z + h / 2 - .03, x / .17, off + .005), (.3 * np.sign(x), -1, 0), .0055, .003, 2, None))
    return g
BT = [1.09, 1.165, 1.24, 1.315, 1.39, 1.455]
garment('camisa_trabajo', base(), sleeves(), placket(1.01, 1.49, .001), collar(), *buttons(BT, .0035), patch(.095, 1.30, .001, .088, .1, 0, True), patch(-.095, 1.30, .001, .088, .1, 0, True))
def bib(off=.004): # pechera abotonada a los lados
    a = np.linspace(-1, 1, 21); z = np.linspace(1.03, 1.475, 18); X, Z = np.meshgrid(a, z); half = .062 + .050 * step(1.05, 1.30, Z); lift = np.minimum((1 - np.abs(X)) * 12, 1) * np.minimum(np.minimum(Z - 1.03, 1.475 - Z) * 120, 1); return grid(torso(Z, X * half / .165, off - .003 + lift * .004), 'misc', 1, u=np.linspace(.1, .6, 21), v=np.linspace(.05, .95, 18), blur=0)
garment('camisa_pechera', base(), sleeves(ctone=1), bib(), collar(tone=1, points=.03, turn=.034), *[b for z in (1.10, 1.18, 1.26, 1.34, 1.42) for s in (-1, 1) for b in [disc(torso(z, s * (.054 + .046 * float(step(1.05, 1.3, z))) / .165, .005), (.35 * s, -1, .1), .0062, .003, 2, None)]])
garment('camiseta', base(-.003), sleeves(-.003), placket(1.30, 1.495, -.001, .03), *buttons([1.33, 1.385, 1.44], .0015, r=.005), collar(off=-.002, h=.026, turn=0, gap=.03))

# ══ chalecos y tirantes ══
Vn = lambda deep, wide=.62: (lambda z: .03 + wide * step(deep, 1.50, z) ** .8)
def open_front(off, rect, deep, z0, tone=0, n=61, hem=None, zr=(.9, 1.54), wide=.62, lip=.006, extra=None):
    z = shoulders(z0, 24); g = Vn(deep, wide); a = lambda q: g(q); b = lambda q: 2 * math.pi - g(q); r = body_tube(z, off, rect, tone, n, a, b, zr=zr, extra=extra)
    # uv: el recuadro va de −π a π
    th = np.array([[gg + (2 * math.pi - 2 * gg) * t for t in np.linspace(0, 1, n)] for gg in g(z)]); thw = np.where(th > math.pi, th - 2 * math.pi, th); m = n // 2; uv = uvr(rect, np.clip(wrapuv(thw), 0, 1), np.clip((z[:, None] - zr[0]) / (zr[1] - zr[0]), 0, 1) * np.ones_like(th)); uv[:, m] = uvr(rect, np.ones(len(z)), (z - zr[0]) / (zr[1] - zr[0])); return cut(r, uv, len(z), n, m, rect, z, zr)
def cut(r, uv, nz, n, m, rect, z, zr): # separa la espalda por el centro para que el atlas no se estire
    k = len(r.v); row = [i * n + m for i in range(nz)]; r.uv = [tuple(q) for q in uv.reshape(-1, 2)]; new = {q: k + i for i, q in enumerate(row)}
    for i, q in enumerate(row): r.v.append(r.v[q]); r.uv.append(tuple(uvr(rect, 0, np.clip((z[i] - zr[0]) / (zr[1] - zr[0]), 0, 1)))); r.um.append(r.um[q]); r.tone.append(r.tone[q]); r.w.append(r.w[q])
    r.f = [tuple(new.get(i, i) if any((j % n) > m for j in f if j < k) else i for i in f) for f in r.f]; return r
def edge(off, deep, z0, tone, wide=.62, w=.012, th=.003, zmax=1.50): # canto cosido de la delantera
    z = np.linspace(z0, zmax, 26); o = Part()
    for s in (-1, 1): P = torso(z, s * Vn(deep, wide)(z), off); N = P - np.array([0, .02, 0]); N[:, 2] = 0; o.merge(ribbon(P, N, w, th, tone))
    return o
def lapel(off, deep, width, tone, wide=.62, notch=True, top=1.518):
    """solapa: vuelve hacia fuera desde el escote"""
    o = Part()
    for s in (-1, 1):
        z = np.linspace(deep - .02, top - .02, 20); t = np.linspace(0, 1, 20); g = Vn(deep, wide)(z); wd = width * np.minimum(t * 3.2, 1) * (1 - .25 * t) * (1 - .55 * step(.86, 1, t)); 
        if notch: wd = wd * (1 - .45 * np.exp(-((t - .74) / .035) ** 2))
        R = []
        for k, h in ((0, .001), (.12, .007), (.5, .0085), (1, .0045), (1.0, .0015)): R.append(torso(z, s * (g + wd * k / .17), off + h))
        o.merge(grid(np.array(R), 'misc', tone, u=np.linspace(.05, .95, 20), v=[.05, .1, .3, .5, .52], blur=1, flip=s < 0))
    return o
def back_collar(off, tone, h=.03, wide=.75, thick=.008):
    g0 = float(Vn(1.3, wide)(1.5)) + .02; th = np.linspace(g0, 2 * math.pi - g0, 41); fr = np.exp(-((np.minimum(th, 2 * math.pi - th) - g0) / .5) ** 2); a = torso(1.526 - .024 * fr, th, off * .55 + .001); c = np.array([0, -.006, 0]); ru = a - c; ru[:, 2] = 0; ru /= np.linalg.norm(ru, axis=1, keepdims=True); hh = (h * (1 - .45 * fr))[:, None] * [0, 0, 1]; up = a - ru * .006 + hh; md = up + ru * (thick + .002) - hh * .25; dn = a + ru * (.012 + thick + off * .35) - hh * .25 - [0, 0, .004]
    return grid([a - ru * .002, up, up + ru * thick * .7 + [0, 0, .002], md, dn, dn - ru * .004], 'misc', tone, w=lambda p: {'Bip01 Neck': .3, 'Bip01 Spine2': .7}, u=np.linspace(.05, .95, 41), v=[.6, .7, .73, .8, .93, .95])
VO = .0115
def points(P, z, th): t = np.minimum(np.abs(th), 2 * np.pi - np.abs(th)); P = P.copy(); P[..., 2] -= step(1.02, .985, z) * .035 * np.exp(-((t - .28) / .2) ** 2); return P # picos del chaleco
garment('chaleco_lana', open_front(VO, 'vest', 1.27, .985, extra=points), edge(VO, 1.27, .97, 0), lapel(VO, 1.27, .042, 0), back_collar(VO, 0, .02), *buttons([1.02, 1.075, 1.13, 1.185, 1.24], VO + .003, r=.0068, x=.006))
garment('chaleco_cuero', open_front(VO + .001, 'vest', 1.16, .965, wide=.70), edge(VO + .001, 1.16, .965, 1, .70, .016, .0035), *[disc(torso(z, .055 / .16, VO + .003), (.2, -1, 0), .0065, .004, 3, None) for z in (1.0, 1.05, 1.10, 1.15)], *[patch(s * .115, 1.06, VO + .0045, .095, .085, 1, False) for s in (-1, 1)])
def suspenders():
    o = Part()
    for s in (-1, 1):
        z = np.linspace(1.03, 1.50, 22); x = s * lerp(.085, .095, step(1.03, 1.4, z)); F = torso(z, s * np.interp(z, [1.03, 1.35, 1.45, 1.50], [.50, .56, .60, .66]), .0035); top = torso(np.array([1.517, 1.529, 1.531, 1.529, 1.517]), s * np.array([.80, 1.20, 1.57, 1.94, 2.34]), .004); zb = np.linspace(1.495, 1.03, 22); xb = s * (np.pi - np.interp(zb, [1.03, 1.12, 1.45, 1.495], [.24, .26, .62, .74])); K = torso(zb, xb, .0035); P = np.concatenate([F, top, K])
        for _ in range(2): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        c = np.array([0, .015, 1.36]); N = P - c; N[:, 2] *= np.where(P[:, 2] > 1.44, 2.2, .1); o.merge(ribbon(P + N / np.linalg.norm(N, axis=1, keepdims=True) * .002, N, .031, .0022, 0)); bz = torso(1.10, x[3] / .165, .007); o.merge(ribbon([bz + [0, 0, -.011], bz, bz + [0, 0, .011]], [(0, -1, 0)] * 3, .036, .002, 3)) 
        for zz in (1.045,): 
            for q in (-.012, .012): o.merge(disc(torso(zz - .008, (x[0] + q) / .165, .006), (0, -1, 0), .006, .003, 3, None))
    return o
garment('tirantes', suspenders())

# ══ abrigos ══
CO_ = .0235
def skirt(z1, z0, off, flare, vent=True, tone=0, front=.05, n=65, hem=0):
    """faldones: de la cadera hacia abajo, abiertos delante; siguen a los muslos"""
    z = np.linspace(z0, z1, 18); t = (z1 - z) / (z1 - z0) if z1 != z0 else 0 * z; th = np.linspace(front, 2 * math.pi - front, n); T_, Z = np.meshgrid(t, th, indexing='ij'); P = torso(np.maximum(z1, .955) * np.ones_like(Z), Z, off + flare * T_ ** 1.1); P[..., 2] = z[:, None] - .012 * np.cos(Z) * T_; wav = np.sin(Z * 7 + .7) * .012 * T_ + np.sin(Z * 12) * .005 * T_; c = np.array([0, .016]); d = P[..., :2] - c; d /= np.linalg.norm(d, axis=-1, keepdims=True); P[..., :2] += d * wav[..., None]
    def w(p):
        top_ = float(step(.90, .966, p[2]))
        if top_ > .01: near = copyw(p); t_ = sum(near.values()); low_ = sw(p); return {k: near.get(k, 0) / t_ * top_ + low_.get(k, 0) * (1 - top_) for k in {*near, *low_}}
        return sw(p)
    def sw(p):
        a = float(step(.93, .62, p[2])) * .82; l = float(step(-.07, .07, p[0])); c = float(step(.42, .22, p[2])) * .25 if z0 < .5 else 0; return {k: v for k, v in {'Bip01 Pelvis': 1 - a, 'Bip01 L Thigh': a * l * (1 - c), 'Bip01 R Thigh': a * (1 - l) * (1 - c), 'Bip01 L Calf': a * l * c, 'Bip01 R Calf': a * (1 - l) * c}.items() if v > .01}
    um = np.stack([Z * .22, np.broadcast_to(z[:, None], Z.shape)], -1); g = grid(P, 'skirt', tone, w=w, um=um)
    if hem: # vuelta de borreguito
        ix = np.linspace(0, hem * 17, 7); rows_ = [np.stack([[np.interp(i, np.arange(18), P[:, j, k]) for k in range(3)] for j in range(n)]) for i in ix]; puff = .002 + .012 * np.sin(np.linspace(0, 1, 7) * np.pi) ** .5; H = np.array([q + np.concatenate([d[0] * h, np.zeros((n, 1))], 1) for q, h in zip(rows_, puff)]); H[0] -= [0, 0, .004]; g.merge(grid(H, 'misc', 1, w=w))
    return g
def coat(name, z0, flare, deep, lap, extra=(), tone_l=0, buttons_=(), wide=.55, bo=0, fleece=False):
    zc = .965; b = open_front(CO_ + bo, 'coat', deep, zc, wide=wide); parts = [b, skirt(zc + .004, z0, CO_ + bo + .001, flare, hem=.42 if fleece else 0), sleeves(.010 + bo * .6, big=.0045, cuffs=not fleece), edge(CO_ + bo, deep, zc, tone_l, wide, .014, .004), lapel(CO_ + bo, deep, lap, tone_l, wide, notch=not fleece), back_collar(CO_ + bo, tone_l, .040, wide * 1.15, .016 if fleece else .009), *buttons(buttons_, CO_ + bo + .004, r=.0095, x=.010, t=.0045)]; garment(name, *parts, *extra)
coat('chaqueta', .80, .022, 1.24, .058, buttons_=(1.02, 1.10, 1.18))
coat('guardapolvo', .30, .125, 1.33, .062, buttons_=(1.0, 1.10, 1.20, 1.29), extra=[capelet() for capelet in ()])
coat('zamarra', .84, .012, 1.20, .066, tone_l=1, wide=.62, bo=.006, fleece=True, buttons_=(1.0, 1.08, 1.16), extra=[cuff(.020, tone=1, l0=.88, l1=1.035).both()])
# poncho: paño grande con abertura; cae por los hombros y acompaña a los brazos
def poncho():
    n, m = 24, 73; t = np.linspace(0, 1, n); th = np.linspace(-math.pi, math.pi, m); T_, H = np.meshgrid(t, th, indexing='ij'); s, c = np.sin(H), np.cos(H); drop = np.where(c > 0, .60, .58) - .20 * np.abs(s) ** 2.2; neck = torso(1.528 - .03 * np.maximum(c, 0), H, .014); a = lerp(.09, .36, step(0, .55, T_)); shoulder = 1.522 - .035 * step(.1, .5, T_)
    k = T_ ** .85; rx = lerp(.10, .315, step(0, .62, k)) + .03 * k; ry = lerp(.085, .185, step(0, .5, k)) + .03 * k; P = np.zeros((n, m, 3)); e = 2.3; rr = (np.abs(s / rx) ** e + np.abs(c / ry) ** e) ** (-1 / e); P[..., 0] = s * rr; P[..., 1] = .008 + .012 * step(0, .4, k) - c * rr; fall = drop * np.maximum(k - .12, 0) / .88; hang = np.abs(s) ** 1.6; P[..., 2] = 1.535 - .035 * np.maximum(c, 0) * (1 - k) - fall - hang * .05 * step(.1, .6, k); wv = np.sin(H * 9 + 1) * .014 + np.sin(H * 5) * .010; P[..., :2] += np.stack([s, -c], -1) * (wv * step(.35, 1, k))[..., None]; P[0] = neck[0]
    arm = BVHTree.FromPolygons([Vector(c) for c in CO], [p.vertices[:] for p in BODY]); top = np.full((n, m), -9.)
    P[..., 0] += np.sign(s) * np.abs(s) ** 3 * .085 * step(.45, 1, k)
    for i in range(n):
        for j in range(m):
            h = arm.ray_cast(Vector((P[i, j, 0], P[i, j, 1], 2)), Vector((0, 0, -1)), 1.4)[0]; top[i, j] = h[2] if h and i > 0 and abs(P[i, j, 0]) > .13 else -9
    top = np.where(top > -5, top, P[..., 2] - .3); up = np.maximum(top + .024, P[..., 2]) * step(.0, .12, T_) + P[..., 2] * (1 - step(.0, .12, T_))
    for _ in range(6): up[:, :-1] = nd.uniform_filter1d(up[:, :-1], 3, axis=1, mode='wrap'); up[:, -1] = up[:, 0]; up = np.maximum(up, np.where(top > P[..., 2] - .2, top + .02, -9)); up[0] = P[0, :, 2]
    P[..., 2] = up; lift = .017 * np.exp(-((T_ - .16) / .13) ** 2) * (T_ > 0); P[..., 2] += lift; P[..., :2] += np.stack([s, -c], -1) * (lift * .8)[..., None]
    def w(p):
        x, y, z = p; side = float(step(.22, .72, math.atan2(max(abs(x) - .165, 0), max(1.475 - z, .02)))) * float(step(.03, .12, math.hypot(max(abs(x) - .165, 0), 1.475 - z))) * .85; S = 'L' if x > 0 else 'R'; low = float(step(1.25, 1.0, z)) * .35 * (1 - side); return {k_: v for k_, v in {f'Bip01 {S} UpperArm': side, f'Bip01 {S} Clavicle': float(step(.10, .2, abs(x))) * .3 * (1 - side), 'Bip01 Spine1': low, 'Bip01 Spine2': max(0, 1 - side - low - float(step(.10, .2, abs(x))) * .3 * (1 - side))}.items() if v > .01}
    g = grid(P, 'skirt', 0, w=w, um=np.stack([H * .3, 1.54 - T_ * .62], -1)); lo = P[-1]; fr = Part() # flecos
    for j in range(0, m - 1): 
        for q in (.25, .75): a_ = lerp(lo[j], lo[j + 1], q); fr.merge(wire([a_ + [0, 0, .004], a_ + [rng.normal(0, .003), rng.normal(0, .003), -.022], a_ + [rng.normal(0, .005), rng.normal(0, .005), -.042]], [.0022, .0018, .0007], 1, w=w(a_), sides=3))
    ne = torso(np.full(41, 1.53), np.linspace(-math.pi, math.pi, 41), .013); ne[:, 2] = 1.533 - .03 * np.maximum(np.cos(np.linspace(-math.pi, math.pi, 41)), 0); N = ne - np.array([0, -.005, 1.4]); return g.merge(fr).merge(ribbon(ne, N, .02, .003, 1, w=lambda p: {'Bip01 Spine2': 1}))
garment('poncho', poncho())

# ══ pantalones ══
def tuck(c): # metido en la caña: se ciñe a la pantorrilla y abolsa por encima
    a = lerp(B('L Foot'), B('L Calf'), np.clip((c[2] - .102) / .395, 0, 1)); d = np.array(c) - [a[0], a[1] - .004, c[2]]; r = np.linalg.norm(d[:2]); k = float(step(.475, .405, c[2])); bag = (.013 + .004 * math.sin(math.atan2(d[1], d[0]) * 5)) * math.exp(-((c[2] - .49) / .035) ** 2); rr = lerp(r + bag, min(r, .053), k); return np.array([a[0] + d[0] / r * rr, a[1] - .004 + d[1] / r * rr, max(c[2], .13)])
_L = [p.vertices[:] for p in BODY if np.mean([CO[i][2] for i in p.vertices]) < .97 and any(q is p for q in LEG)]; _L += [tuple(range(len(CO), len(CO)))] * 0
_V = [Vector(c) for c in CO] + [Vector((-c[0], c[1], c[2])) for c in CO]; HIPS = BVHTree.FromPolygons(_V, _L + [tuple(i + len(CO) for i in q)[::-1] for q in _L])
def hiprow(z, n=57):
    out = []
    for t in np.linspace(-math.pi, math.pi, n):
        d = Vector((math.sin(t), -math.cos(t), 0)); o = Vector((0, .014, z)); h = HIPS.ray_cast(o + d * .5, -d, .5); out.append((h[0] - o).length if h[0] else np.nan)
    a = np.array(out); k = np.isnan(a); a[k] = np.interp(np.flatnonzero(k), np.flatnonzero(~k), a[~k]); a[:-1] = nd.gaussian_filter1d(a[:-1], 1.5, mode='wrap'); a[-1] = a[0]; return a
def fit(P, z, th): # abajo sigue a la pernera y se mete debajo; arriba, la cintura
    row = hiprow(.93); k = step(1.0, .935, z); t = th; d = np.stack([np.sin(t), -np.cos(t)], -1); c = np.array([0, .014]); have = np.linalg.norm(P[..., :2] - c, axis=-1); want = row[None] + .0015 - .006 * step(.93, .905, z); P = P.copy(); P[..., :2] = c + d * (have * (1 - k) + want * k)[..., None]; return P
waist = lambda off=0, tone=0, top=1.045: body_tube(np.concatenate([np.linspace(.905, 1.02, 9), np.linspace(1.03, top, 3), [top + .002, top - .01]]), lambda z, t: off + np.where(np.arange(len(z))[:, None] == len(z) - 1, -.007, .0035 - .012 * step(.945, .905, z)), 'waist', tone, zr=(.89, 1.05), blur=2, extra=fit)
def loops(off=.004): return [ribbon([torso(z, th, off + h) for z, h in ((.998, 0), (1.004, .0025), (1.022, .0035), (1.040, .0025), (1.046, 0))], [(math.sin(th), -math.cos(th), 0)] * 5, .012, .002, 0) for th in (.42, -.42, 1.5, -1.5, 2.6, -2.6)]
fly = lambda: [disc(torso(1.033, 0, .004), (0, -1, 0), .0085, .004, 3, None)]
rivets = lambda: [disc(torso(z, s * x / .17, .0045), (.4 * s, -1, 0), .0035, .002, 3, None) for s in (-1, 1) for x, z in ((.105, 1.012), (.165, .965))]
for suf, sh in (('', None), ('_metido', tuck)): garment('pantalon' + suf, original(LEG, 'leg', (lambda c: .001 + .008 * float(step(.24, .09, c[2]))), (1.9, 2.28), 0, tuck_=sh).both(), waist(), *loops(), *fly(), *rivets())
def chaps():
    out = lambda c, n: c[2] < .90 and not (n.x < -.35 and c[2] > .55) and not (n.y > .75 and c[2] > .62)
    g = original(LEG, 'leg', lambda c: .021 + .010 * step(.5, .1, c[2]) + .016 * math.exp(-((c[2] - .385) / .075) ** 2), (1.9, 2.28), 0, out).both(); fr = Part(); a, h, k = B('L Thigh'), B('L Calf'), B('L Foot')
    for z in np.arange(.13, .86, .011): # flecos del costado
        c = lerp(k, h, (z - .102) / .395) if z < .497 else lerp(h, a, (z - .497) / .398); r = lerp(.086, .124, step(.45, .85, z)) + .014 * float(step(.5, .1, z)); p = np.array([c[0] + r, c[1] + .012, z]); l = .055 + rng.random() * .02; w = {'Bip01 L Calf': 1} if z < .48 else {'Bip01 L Thigh': 1} if z > .52 else {'Bip01 L Calf': .5, 'Bip01 L Thigh': .5}; fr.merge(wire([p, p + [.012, .012, -l * .45], p + [.012 + rng.normal(0, .003), .016, -l]], [.0026, .0022, .0009], 1, w=w, sides=3))
    yoke = body_tube(np.linspace(.90, .985, 6), lambda z, t: .010 + .004 * step(.95, .9, z), 'misc', 0, 57, .16, 2 * math.pi - .16, zr=(.8, 1.0)); lace = [wire([torso(.965, s * .16, .013), torso(.95, 0, .016)], .0022, 1) for s in (-1, 1)]; return [g, fr.both(), yoke, *lace, *[disc(torso(.94, s * .75, .014), (.6 * s, -1, 0), .016, .004, 3, None, sides=14) for s in (-1, 1)]]
garment('zahones', *chaps())

# ══ botas ══
F0, F1 = B('L Foot'), B('L Toe0'); FD = np.array([F1[0] - F0[0], F1[1] - F0[1], 0]); FD /= np.linalg.norm(FD); FX = np.array([-FD[1], FD[0], 0]); HEEL = np.array([F0[0], F0[1], 0]) # FD: hacia la punta; FX: hacia fuera
foot = lambda f, x, z: HEEL + FD * f + FX * x + np.array([0, 0, z])
def fw(p):
    f = float((np.asarray(p) - HEEL) @ FD); z = p[2]; c = float(step(.085, .165, z)) * float(step(.11, .06, f)); t = float(step(.105, .15, f)); return {k: v for k, v in {'Bip01 L Calf': c, 'Bip01 L Foot': (1 - c) * (1 - t), 'Bip01 L Toe0': (1 - c) * t}.items() if v > .01}
def boot(top, r_top, tone=0, toe=1.0, scallop=0., ankle=.050, sole=.012, heel=.034, tonesole=2, pointed=.0, shaft_tone=None, lace=False, slim=0):
    """horma: anillos que bajan por la caña, giran en el empeine y avanzan hasta la puntera"""
    m = 29; th = np.linspace(-math.pi, math.pi, m); R = []; lift = heel; vv = []; hz = lambda f: sole + (heel - sole) * float(step(.055, -.02, f)) + (heel - sole) * .75 * float(step(.10, .03, f)) * float(step(-.03, .05, f)) # altura de la planta: tacón y puente
    ax = lambda z: lerp(F0, B('L Calf'), np.clip((z - .102) / .395, 0, 1))
    for z in np.linspace(top, .155, 11 if top > .25 else 4): # caña
        k = (z - .155) / (max(top, .2) - .155); r = lerp(ankle, r_top, step(0, .75, k)) + .004 * math.sin(k * 3.1) * (top > .25); c = ax(z); zz = z + scallop * np.cos(th * 2) * float(step(.7, 1, k)); R.append(np.stack([c[0] + (FX[0] * np.sin(th) * .90 + FD[0] * np.cos(th) * 1.03) * r, c[1] - .004 + (FX[1] * np.sin(th) * .90 + FD[1] * np.cos(th) * 1.03) * r, zz], -1)); vv.append(.56 + .44 * k)
    pv = (.052, .135) # empeine: eje del giro
    for i, al in enumerate(np.linspace(0, 90, 13)[1:]):
        q = math.radians(al); L = ((abs(math.cos(q)) / (.121 - .015 * math.cos(q) ** 6)) ** 9 + (abs(math.sin(q)) / (pv[1] - heel + .004)) ** 9) ** (-1 / 9); fa, fz = pv[0] - math.cos(q) * L, pv[1] - math.sin(q) * L; w = lerp(ankle * .86, .040, step(0, 60, al)); cx, cz = (pv[0] + fa) / 2, (pv[1] + fz) / 2; hx, hzz = (pv[0] - fa) / 2, (pv[1] - fz) / 2; cs, sn = np.cos(th), np.sin(th); e = np.sign(cs) * np.abs(cs) ** .85; R.append(np.array([foot(cx + hx * a, w * b * (1 + .12 * (a < 0)), cz + hzz * a) for a, b in zip(e, np.sign(sn) * np.abs(sn) ** .85)])); vv.append(lerp(.56, .42, al / 90))
    for f in np.linspace(.065, .205 + pointed * .012, 12): # pala y puntera
        t = (f - .065) / (.14 + pointed * .012); h = lerp(.132, .058 * toe, step(0, .72, t)) * 1.0; wd = lerp(.041, .0515 - slim, step(0, .5, t)); end = math.sqrt(max(0, 1 - max(0, (t - (.52 - pointed * .12)) / (.48 + pointed * .12)) ** (2.3 - pointed * .7))); zb = hz(f) - .003; h = lerp(zb + .010, h, end ** .6 if t > .6 else 1); wd *= max(end, .03); cs, sn = np.cos(th), np.sin(th); sq = np.where(cs > 0, 1, .55); y = np.where(cs > 0, np.abs(cs) ** .95, -np.abs(cs) ** .5); R.append(np.array([foot(f, wd * np.sign(b) * abs(b) ** (.8 if a > 0 else .6) - .004 * t, zb + (h - zb) * (.34 + .66 * a if a > 0 else .34 + .34 * a)) for a, b in zip(y, sn)])); vv.append(lerp(.42, 0, t))
    R.append(np.repeat(R[-1].mean(0)[None] + FD * .001, m, 0)); vv.append(0)
    t_ = tone if shaft_tone is None else [shaft_tone if v > .57 else tone for v in vv for _ in range(m)]
    up = grid(np.array(R), 'boot', t_, w=fw, v=vv, u=np.linspace(0, 1, m), flip=True)
    # suela y tacón
    fs = np.concatenate([-.067 + .02 * (1 - np.cos(np.linspace(0, math.pi / 2, 5))), np.linspace(-.035, .13, 8), .13 + (.082 + pointed * .012) * np.sin(np.linspace(.15, math.pi / 2, 9))]); hw = []
    for f in fs:
        if f < -.04: hw.append(.036 * math.sqrt(max(0, 1 - ((f + .04) / -.0275) ** 2)))
        elif f < .13: hw.append(lerp(.036, .053 - slim, float(step(.0, .11, f))))
        else: hw.append((.053 - slim) * max(0, 1 - ((f - .13) / (.0835 + pointed * .012)) ** (2.4 - pointed * .8)) ** .5)
    o = Part(); hw = np.array(hw) + .0028
    hw[0] = hw[-1] = 0; mid = -.004 * step(.06, .2, fs); n = len(fs); loop = [(a, m_ + b) for a, b, m_ in zip(fs, hw, mid)] + [(a, m_ - b) for a, b, m_ in list(zip(fs, hw, mid))[::-1][1:]]; C0 = .06
    G = np.array([[foot(C0 + (a - C0) * k, x * k, hz(a) + h) for a, x in loop] for k, h in ((.9, .003), (.985, .002), (1, -.001), (1, -sole + .001), (.98, -sole), (.86, -sole))]); o.merge(grid(G, 'misc', tonesole, w=fw)); base_ = G[-1]; q_ = len(loop) - 1
    o.merge(grid(np.array([[base_[i], base_[q_ - i]] for i in range(n)]), 'misc', tonesole, w=fw, flip=True))
    if heel > sole + .004:
        H = [[foot(-.066 + (.058 + q * .004) * (1 - math.cos(a)) / 2 + q * .006, .034 * (1 - q * .16) * math.sin(a) * (1.05 if math.cos(a) < 0 else 1) , lerp(heel - sole + .002, 0, q)) for a in np.linspace(0, 2 * math.pi, 25)] for q in (0, .33, .66, 1)]; H.append([np.mean(H[-1], 0)] * 25); o.merge(grid(np.array(H), 'misc', tonesole, w='L Foot'))
    if lace:
        for i in range(5): f = .125 - i * .014; z = lerp(.078, .128, i / 4) + .004; o.merge(wire([foot(f, -.017, z - .004), foot(f - .004, 0, z + .004), foot(f - .002, .017, z - .004)], .0016, 1, w=fw(foot(f, 0, z)))); [o.merge(disc(foot(f, s * .019, z - .005), foot(0, 0, 1) - HEEL + FD * .6, .003, .0015, 3, fw(foot(f, 0, z)), sides=8)) for s in (-1, 1)]
    return up.merge(o)
def pulls(top, r): c = lerp(F0, B('L Calf'), (top - .102) / .395); return [ribbon([c + FX * s * (r * .9 + d) + [0, -.004, z - .102 - (c[2] - .102)] for d, z in ((.0015, top - .035), (.004, top + .004), (.003, top + .022), (-.003, top + .022), (-.004, top - .02))], [FX * s] * 2 + [(0, 0, 1)] + [-FX * s] * 2, .02, .002, 1, w='L Calf') for s in (-1, 1)]
def spur(): # espuela con su correa y su rodaja
    o = Part(); a = np.linspace(-1.9, 1.9, 15); o.merge(wire([foot(-.028 - .044 * math.cos(q * .83), .046 * math.sin(q * .83) * 1.0, .052) for q in a], .0032, 3, w='L Foot')); o.merge(wire([foot(-.070, 0, .052), foot(-.092, 0, .056), foot(-.104, 0, .050)], .003, 3, w='L Foot')); c = foot(-.108, 0, .047)
    for k in range(8): q = k / 8 * 2 * math.pi; d = FD * math.cos(q) + np.array([0, 0, 1]) * math.sin(q); o.merge(wire([c, c + d * .017], [.0024, .0007], 3, w='L Foot', sides=4))
    o.merge(ribbon([foot(f, x, z) for f, x, z in ((.012, -.045, .055), (.042, -.040, .085), (.066, -.02, .118), (.071, 0, .126), (.066, .02, .118), (.042, .040, .085), (.012, .045, .055))], [FD * .6 + FX * k + np.array([0, 0, .7]) for k in (-1.2, -1, -.4, 0, .4, 1, 1.2)], .016, .002, 1, w='L Foot')); return o
def pair(name, *p): q = Part(); [q.merge(x) for x in p]; garment(name, q.both())
pair('botas_vaqueras', boot(.375, .066, scallop=.016, pointed=1, heel=.044, toe=.95, slim=.003), *pulls(.375, .066), spur())
pair('botas_montar', boot(.415, .064, scallop=0, heel=.032, shaft_tone=0, pointed=.35), ribbon([lerp(F0, B('L Calf'), .77) + (FX * math.sin(q) * .90 + FD * math.cos(q) * 1.03) * .0665 + [0, -.004, 0] for q in np.linspace(0, 2 * math.pi, 25)], [FX * math.sin(q) + FD * math.cos(q) for q in np.linspace(0, 2 * math.pi, 25)], .05, .0025, 1, w='L Calf'))
pair('botas_trabajo', boot(.175, .042, heel=.026, toe=1.08, lace=True, ankle=.041))

# ══ sombreros ══
HC = np.array([0, -.006, 1.727]); TILT = math.radians(-4)
def onhead(p): p = np.asarray(p, float); y, z = p[..., 1] * math.cos(TILT) - p[..., 2] * math.sin(TILT), p[..., 1] * math.sin(TILT) + p[..., 2] * math.cos(TILT); return np.stack([p[..., 0], y, z], -1) + HC
def hat(name, crown, brim, band=(1, .022), shape=None, curl=None, m=65, oval=(.112, .124, .116), extra=(), thick=.0035, edge_tone=0):
    """crown: [(radio relativo, altura)] de abajo arriba; brim(th) → ancho; curl(th, t) → subida del ala"""
    th = np.linspace(-math.pi, math.pi, m); ox = lambda r, d=0: np.stack([np.sin(th) * (oval[0] * r + d), -np.cos(th) * (np.where(np.cos(th) > 0, oval[1], oval[2]) * r + d), 0 * th], -1); R = []
    for r, z in crown: P = ox(r); P[:, 2] = z; R.append(shape(P, th, r, z) if shape else P)
    C = grid(onhead(np.array(R)), 'hat', 0, w='Head', v=np.linspace(.35, 1, len(crown)), flip=False); o = Part().merge(C)
    if brim:
        t = np.concatenate([np.linspace(0, 1, 11), [1.0, .97], np.linspace(.9, 0, 5)]); G = []
        for i, k in enumerate(t): low = i > 11; P = ox(1.0 if not low else .985, 0) + np.stack([np.sin(th), -np.cos(th), 0 * th], -1) * (brim(th) * k)[:, None]; P[:, 2] = curl(th, k) - (thick if low else thick * .5 if i == 11 else 0) + crown[0][1]; G.append(P)
        o.merge(grid(onhead(np.array(G)), 'hat', [edge_tone if .93 < k else 0 for k in t for _ in range(m)], w='Head', v=np.linspace(0, .33, len(t)), flip=True))
    if band:
        G = [shape(q, th, r0, z0) if shape else q for r0, z0 in [(np.interp(z, [c[1] for c in crown], [c[0] for c in crown]), z) for z in (.001, .003, band[1], band[1] + .001)] for q in [np.concatenate([ox(r0, .0032 if .001 < z0 < band[1] + .0005 else .0005)[:, :2], np.full((m, 1), z0)], 1)]]; o.merge(grid(onhead(np.array(G)), 'misc', 1, w='Head')); 
        for k in range(2): a = np.array([oval[0] + .006, 0, band[1] * .5]); o.merge(ribbon([onhead(a + [0, -.018, 0]), onhead(a + [.004, 0, .003 * (1 - 2 * k)]), onhead(a + [0, .018, 0])], [(1, 0, 0)] * 3, band[1] * .7, .002, 1, w='Head')) if k == 0 else None
    for e in extra: o.merge(e)
    garment(name, o)
def pinch(top, dent=.028, crease=.013, front=.7): # copa hundida por el centro y pellizcada delante
    def f(P, th, r, z):
        k = float(step(top * .45, top, z)); x, y = P[:, 0].copy(), P[:, 1].copy(); P[:, 0] = x * (1 - .20 * k * step(.01, -.09, y) * front - .04 * k); P[:, 2] = z - dent * k * np.exp(-(x / .034) ** 2) * (r < .85) - crease * k * np.exp(-((np.abs(x) - .052) / .02) ** 2) * step(-.02, -.08, y) * (r < .97) * front + .012 * k * step(.05, -.08, y); return P
    return f
CR = [(1, 0), (.995, .025), (.985, .06), (.965, .09), (.93, .108), (.85, .119), (.70, .124), (.5, .124), (.3, .123), (.12, .122), (.001, .122)]
hat('sombrero_vaquero', CR, lambda t: .082 + .004 * np.cos(2 * t), (1, .02), pinch(.124), lambda t, k: .050 * np.abs(np.sin(t)) ** 2.4 * k ** 1.7 - .012 * np.abs(np.cos(t)) ** 3 * k)
hat('sombrero_llano', [(1, 0), (.995, .035), (.985, .072), (.97, .092), (.94, .102), (.86, .105), (.6, .104), (.3, .104), (.001, .104)], lambda t: .092 + 0 * t, (1, .026), None, lambda t, k: .004 * k + .004 * np.sin(t * 3) * k, edge_tone=1)
hat('bombin', [(1, 0), (1.0, .03), (.99, .055), (.96, .078), (.90, .097), (.80, .111), (.66, .121), (.48, .128), (.28, .132), (.1, .133), (.001, .133)], lambda t: .045 + 0 * t, (1, .024), None, lambda t, k: (.028 * np.abs(np.sin(t)) ** 1.5 + .004) * k ** 1.5 - .008 * np.abs(np.cos(t)) ** 2 * k, edge_tone=1)
hat('sombrero_paja', [(1, 0), (.99, .04), (.97, .07), (.93, .09), (.83, .101), (.65, .105), (.4, .106), (.2, .106), (.001, .106)], lambda t: .098 + .006 * np.sin(5 * t + 1), (1, .018), None, lambda t, k: -.022 * k + .016 * np.sin(2 * t + .6) * k ** 1.5 + .006 * np.sin(5 * t) * k)
def capshape(P, th, r, z): k = float(step(0, .03, z)); P[:, 1] = P[:, 1] * (1 + .10 * k) - .010 * k; P[:, 0] *= 1 + .07 * k; P[:, 2] = z + .020 * step(-.05, .11, P[:, 1]) * k - .010 * step(-.03, -.13, P[:, 1]) * k; return P
def visor(): a = np.linspace(-1.12, 1.12, 21); G = []; [G.append(np.stack([np.sin(a) * (.113 + .0 * k), -np.cos(a) * .124 - np.cos(a * 1.35).clip(0) * .056 * k, .004 - .020 * k * np.cos(a) - .012 * k * k + d], -1)) for k, d in ((0, 0), (.35, 0), (.7, 0), (1, 0), (1, -.004), (.5, -.004), (0, -.004))]; return grid(onhead(np.array(G)), 'misc', 0, w='Head', flip=True)
hat('gorra', [(1, 0), (1.01, .008), (1.07, .022), (1.12, .042), (1.10, .062), (.99, .080), (.78, .092), (.5, .099), (.2, .101), (.001, .101)], None, None, capshape, None, extra=[visor(), disc(onhead([0, .002, .106]), (0, .1, 1), .009, .005, 0, 'Head')])

# ══ cuello, cinturones, guantes ══
def bandana():
    th = np.linspace(-math.pi, math.pi, 57); fr = np.cos(th); R = []
    for k, (dr, dz, tri) in enumerate(((.002, .052, 0), (.010, .045, 0), (.014, .028, .0), (.013, .010, .25), (.016, -.006, .55), (.014, -.010, .8), (.009, -.012, 1))):
        P = torso(np.full(57, 1.528), th, dr); c = np.array([0, -.008]); P[:, 2] = 1.497 - .022 * fr + dz + .003 * np.sin(th * 9 + k * 2); d = np.maximum(0, 1 - np.abs(th) / .78) * tri; z = P[:, 2] - d * .125; Q = torso(np.minimum(z, 1.50), th * (1 - .15 * d), .013 + .004 * np.sin(th * 8 + k)); m = step(0, .25, d)[:, None]; P = P * (1 - m) + np.stack([Q[:, 0], Q[:, 1], z], -1) * m; R.append(P)
    g = grid(np.array(R), 'misc', 0, w=lambda p: {'Bip01 Neck': .5 * float(step(1.46, 1.52, p[2])), 'Bip01 Spine2': 1 - .5 * float(step(1.46, 1.52, p[2]))}, um=None, flip=True); kn = Part(); c = np.array([0, .078, 1.518]); kn.merge(disc(c, (0, 1, -.2), .014, .016, 0, 'Spine2', dome=1)); [kn.merge(ribbon([c + [s * .004, .006, -.004], c + [s * .02, .012, -.03], c + [s * .03, .008, -.062]], [(0, 1, 0)] * 3, [.012, .024, .012], .002, 0, w='Spine2')) for s in (-1, 1)]; return g.merge(kn)
garment('panuelo', bandana())
def bow(): c = torso(1.478, 0, .010) + [0, -.004, .006]; o = Part().merge(disc(c, (0, -1, .3), .0085, .010, 0, 'Spine2', dome=1)); [o.merge(ribbon([c + [s * .004, -.004, 0], c + [s * .022, -.008, .008], c + [s * .040, -.002, -.002], c + [s * .024, .001, -.010], c + [s * .004, -.001, -.002]], [(0, -1, .2)] * 5, .017, .002, 0, w='Spine2')) for s in (-1, 1)]; [o.merge(ribbon([c + [s * .002, -.003, -.003], c + [s * .012, -.006, -.03], torso(1.40, s * .10, .010), torso(1.345, s * .13, .010)], [(0, -1, 0)] * 4, [.007, .009, .011, .012], .0018, 0, w='Spine2')) for s in (-1, 1)]; th = np.linspace(.12, 2 * math.pi - .12, 33); P = torso(np.full(33, 1.530), th, .005); P[:, 2] = 1.502 - .02 * np.cos(th); return o.merge(ribbon(P, P - np.array([0, -.008, 1.5]), .013, .002, 0, w=lambda p: {'Bip01 Neck': .5, 'Bip01 Spine2': .5}))
garment('corbatin', bow())
def scarf(): th = np.linspace(0, 2 * math.pi, 41); P = torso(np.full(41, 1.528), th, .012); P[:, 2] = 1.512 - .022 * np.cos(th); o = wire(P, .021, 0, w=None, sides=10); o.w = [{'Bip01 Neck': .45, 'Bip01 Spine2': .55}] * len(o.v); Q = P + [0, 0, -.026]; Q[:, :2] = P[:, :2] * 1.1; o2 = wire(Q, .017, 0, sides=10); o2.w = [{'Bip01 Neck': .25, 'Bip01 Spine2': .75}] * len(o2.v); o.merge(o2); z = np.linspace(1.475, 1.12, 14); o.merge(ribbon(torso(z, .045 / .16 + .02 * np.sin(z * 30), .014), [(0, -1, 0)] * 14, .075, .006, 0)); z = np.linspace(1.47, 1.22, 11); o.merge(ribbon(torso(z, -.05 / .16, .016), [(-.1, -1, 0)] * 11, .072, .006, 0)); [o.merge(wire([torso(zz, (x0 + q) / .16, .016), torso(zz - .035, (x0 + q * 1.1) / .16, .016)], .0022, 0, sides=3)) for zz, x0 in ((1.12, .045), (1.22, -.05)) for q in np.linspace(-.033, .033, 9)]; return o
garment('bufanda', scarf())
def belt(name, h, extra=(), zc=1.018, of=.0055): th = np.linspace(-math.pi, math.pi, 65); P = torso(np.full(65, zc), th, of); N = P - np.array([0, .018, zc]); c = torso(zc, 0, of + .003); garment(name, ribbon(P, N, h, .0035, 0), ribbon([c + [-.024, 0, 0], c + [-.012, -.003, 0], c + [.012, -.003, 0], c + [.024, 0, 0]], [(0, -1, 0)] * 4, h * 1.25, .0035, 3), ribbon([c + [-.013, -.0065, 0], c + [.013, -.0065, 0]], [(0, -1, 0)] * 2, h * .7, .001, 0), ribbon(torso(np.full(6, zc), np.linspace(.2, .5, 6), of + .004), [(math.sin(q), -math.cos(q), 0) for q in np.linspace(.2, .5, 6)], h * .86, .003, 0), *extra)
belt('cinturon', .034)
belt('canana', .050, of=.0145, zc=1.0, extra=[q for a in np.concatenate([np.arange(.62, 2.7, .115), -np.arange(.35, 2.7, .115)]) for d in [np.array([math.sin(a), -math.cos(a), 0])] for c in [torso(1.0, a, .0205)] for q in (wire([c - [0, 0, .017], c + [0, 0, .016]], .0052, 3, sides=7), wire([c + [0, 0, .016], c + [0, 0, .025], c + [0, 0, .029]], [.0042, .0036, .0014], 2, sides=7), ribbon([c + d * .003 - [0, 0, .006], c + d * .003 + [0, 0, .008]], [d] * 2, .0125, .0028, 0))])
garment('guantes', original(HAND, 'misc', .0022, (1, 1), 0).both(), cuff(.010, tone=1, l0=.80, l1=.985, flare=-.004).both())
for q in ('guantes',): # el cuero no usa el dibujo de la piel
    p = GARMENTS[q]; p.uv = [tuple(uvr('misc', .1 + .8 * (abs(x) % .1) * 10 % 1 * .9, .1 + .8 * ((z % .1) * 10 % 1) * .9)) for x, y, z in p.v]

# mochila del avatar, en una pieza, con sus correas separadas del cuerpo cuando se lleva abrigo
bag = Part(); names = {'bag_canvas': 0, 'bag_leather': 1, 'bag_brass': 3, 'bag_blanket': 2, 'bag_rope': 4}; ids = {}
for p in ME.polygons:
    n = MATN[p.material_index]
    if n not in names: continue
    q = []
    for i in p.vertices:
        if (i, n) not in ids: ids[i, n] = len(bag.v); bag.v.append(tuple(CO[i])); bag.uv.append(tuple(uvr('misc', .1 + .8 * abs(math.sin(CO[i][0] * 9)), .1 + .8 * abs(math.sin(CO[i][2] * 9))))); bag.um.append((CO[i][0] + CO[i][1], CO[i][2])); bag.tone.append(names[n]); bag.w.append(W0[i])
        q.append(ids[i, n])
    bag.f.append(tuple(q))
GARMENTS['mochila'] = bag
wide = Part().merge(bag)
def push(p):
    x, y, z = p; c = np.array([0, .015, min(z, 1.40)]); d = np.array(p) - c; strap = float(step(.115, .06, y)); d[1] = min(d[1], 0) if y < .1 else d[1]; n = d / (np.linalg.norm(d) + 1e-6); return tuple(np.array(p) + n * .018 * strap + np.array([0, .016, 0]) * (1 - strap) + np.array([0, 0, .012]) * float(step(1.42, 1.5, z)) * strap)
wide.v = [push(p) for p in wide.v]; GARMENTS['mochila_abrigo'] = wide

# ── exportar ──
from collections import Counter
mat = bpy.data.materials.new('ropa'); inv = WM.inverted()
for name, p in GARMENTS.items():
    me = bpy.data.meshes.new(name); me.from_pydata([inv @ Vector(v) for v in p.v], [], [f for f in p.f if len(set(f)) > 2]); me.materials.append(mat); me.validate(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    for ln, src in (('UVMap', p.uv), ('metros', p.um)):
        l = me.uv_layers.new(name=ln); d = np.array(src, 'f4')[[lp.vertex_index for lp in me.loops]]; l.data.foreach_set('uv', d.ravel())
    # luz continua en las costuras de la malla: se promedian las normales de los puntos que coinciden
    me.update(); vn = np.array([v.normal[:] for v in me.vertices]); pos = np.round(np.array(p.v), 5); _, inv_ = np.unique(pos, axis=0, return_inverse=True); inv_ = inv_.ravel(); tot = np.zeros((inv_.max() + 1, 3)); np.add.at(tot, inv_, vn); av = tot[inv_]; ln_ = np.linalg.norm(av, axis=1, keepdims=True); av = av / np.maximum(ln_, 1e-9); ok = (np.sum(av * vn, 1) > .45)[:, None]; me.normals_split_custom_set_from_vertices(np.where(ok, av, vn).tolist())
    c = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); t = np.array(p.tone, 'f4'); c.data.foreach_set('color', np.stack([t / 4, 0 * t, 0 * t, 0 * t + 1], -1).ravel()); me.color_attributes.active_color = c; me.color_attributes.render_color_index = 0
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = RIG; o.matrix_world = WM; g = {}
    for i, d in enumerate(p.w):
        top = sorted(d.items(), key=lambda e: -e[1])[:4]; s = sum(w for _, w in top) or 1
        for b, w in top:
            if b not in g: g[b] = o.vertex_groups.new(name=b)
            g[b].add([i], w / s, 'REPLACE')
    md = o.modifiers.new('esqueleto', 'ARMATURE'); md.object = RIG
bpy.data.objects.remove(AVA)
Image.fromarray((np.clip(NH, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(OUT, 'ropa_n.png')); Image.fromarray((np.clip(DT, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(OUT, 'ropa_d.png'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'ropa.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'ropa.glb'), export_format='GLB', export_yup=True, export_skins=True, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='PLACEHOLDER')
print('LISTO', len(GARMENTS), 'prendas', sum(len(p.v) for p in GARMENTS.values()), 'vértices', os.path.getsize(os.path.join(OUT, 'ropa.glb')) // 1000, 'KB')
