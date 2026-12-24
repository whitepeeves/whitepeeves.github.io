"""Árboles del juego: roble, abedul, cerezo y pino. python3 arboles.py [especie…]
Ramas por colonización del espacio (cada rama crece hacia la luz que le queda libre), follaje con ramitas fotográficas de ez-tree
(MIT, hojas/LICENSE-ez-tree), sombra propia calculada en una rejilla y, al final, las siluetas lejanas (public/tex/treeline*.webp).
Escribe out/tree_*.glb; se empaquetan con tool/arboles.mjs."""
import sys, os, math, json, struct, io, ctypes, subprocess
import numpy as np, cv2
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/out'; PUB = f'{HERE}/../public'; os.makedirs(OUT, exist_ok=True)
norm = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
UP = np.array([0., 1, 0])

# ── hojas: cuatro ramilletes por textura, de ramitas superpuestas ─────────────────────────────────────────
def load(n): return np.array(Image.open(f'{HERE}/hojas/{n}.webp').convert('RGBA')).astype(np.float32) / 255
def turn(img, ang, scale=1., flip=False, base=(.5, .99), at=(.5, .99), size=512):
    h, w = img.shape[:2]; k = size / h * scale; a = math.radians(ang); c, s = math.cos(a) * k, math.sin(a) * k; bx, by = base[0] * w, base[1] * h; f = -1 if flip else 1
    M = np.float32([[c * f, -s, at[0] * size - c * f * bx + s * by], [s * f, c, at[1] * size - s * f * bx - c * by]])
    pm = img.copy(); pm[..., :3] *= pm[..., 3:]; return cv2.warpAffine(pm, M, (size, size), flags=cv2.INTER_AREA if k < .7 else cv2.INTER_LINEAR)
def over(dst, src, tone=1.):
    s = src.copy(); s[..., :3] *= tone; return s + dst * (1 - src[..., 3:])
def grade(img, tint, sat, gain, gamma=1.):
    c = img[..., :3]; L = (c * [.3, .59, .11]).sum(-1, keepdims=True); c = np.clip(L + (c - L) * sat, 0, 1) ** gamma * np.array(tint) * gain; o = img.copy(); o[..., :3] = np.clip(c, 0, 1); return o
def blossom(S=1024, seed=0):
    """ramita de cerezo en flor: racimos de flores de cinco pétalos, capullos y alguna hoja nueva"""
    r = np.random.default_rng(seed); K = 2; img = np.zeros((S * K, S * K, 4), np.float32); sh = 4
    def poly(p, col, a=1.):
        m = np.zeros(img.shape[:2], np.uint8); p = np.asarray(p, np.float32); x0, y0 = np.maximum(p.min(0).astype(int) - 3, 0); x1, y1 = p.max(0).astype(int) + 4
        if x1 <= x0 or y1 <= y0 or x0 >= S * K or y0 >= S * K: return
        m = np.zeros((y1 - y0, x1 - x0), np.uint8); cv2.fillPoly(m, [((p - [x0, y0]) * 16).astype(np.int32)], 255, cv2.LINE_AA, sh); v = img[y0:y1, x0:x1]; m = m[:v.shape[0], :v.shape[1], None].astype(np.float32) / 255 * a
        v[..., :3] = v[..., :3] * (1 - m) + np.array(col) * m; v[..., 3:] = v[..., 3:] * (1 - m) + m
    def limb(p, q, w0, w1, col): d = norm(np.subtract(q, p)); n = np.array([-d[1], d[0]]); poly([p + n * w0, q + n * w1, q - n * w1, p - n * w0], col)
    twigs = []; root = np.array([S * K * .5, S * K * .995])
    for b in range(8):
        a = -math.pi / 2 + (b - 3.5) * .27 + r.normal(0, .08); L = S * K * r.uniform(.62, .95) * (1 - abs(b - 3.5) * .06); bend = r.uniform(-.5, .5); p = root.copy(); pts = [p]
        for i in range(12): aa = a + bend * i / 11; p = p + np.array([math.cos(aa), math.sin(aa)]) * L / 12; pts.append(p)
        twigs.append(pts); [limb(pts[i], pts[i + 1], 13 - i, 12 - i, (.24 + r.uniform(0, .04), .16, .14)) for i in range(12)]
    spots = [(t[i] + r.normal(0, 16, 2), i) for t in twigs for i in range(3, 13) for _ in range(2 if i < 6 else 3)]; r.shuffle(spots)
    for n, (c, i) in enumerate(spots):
        c = np.array(c); depth = n / len(spots)
        if r.random() < .16:
            a = r.uniform(-2.6, -.5); l = r.uniform(60, 110); d = np.array([math.cos(a), math.sin(a)]); q = np.array([-d[1], d[0]]); poly([c, c + d * l * .35 + q * l * .2, c + d * l * .7 + q * l * .15, c + d * l, c + d * l * .7 - q * l * .15, c + d * l * .35 - q * l * .2], np.array([.42, .40, .16]) * r.uniform(.7, 1.1))
        for _ in range(4):
            f = c + r.normal(0, 46, 2); R = r.uniform(34, 52); rot = r.uniform(0, 6.28); sq = r.uniform(.55, 1); sa = r.uniform(0, 3.14); k = (.66 + .34 * depth) * r.uniform(.9, 1.05); pinkish = r.uniform(0, 1)
            col = (np.array([.98, .90, .925]) * (1 - pinkish * .5) + np.array([.95, .74, .81]) * pinkish * .5) * k
            tr = lambda P: f + np.array([[math.cos(sa), -math.sin(sa)], [math.sin(sa), math.cos(sa)]]).dot(np.diag([1, sq])).dot(np.asarray(P).T).T
            for j in range(5):
                a = rot + j * 1.2566; u = np.linspace(-1, 1, 11); rr = R * (1 - .13 * np.maximum(0, 1 - np.abs(u) * 3.5)) * np.cos(u * .9) ** .35; P = np.stack([rr * np.cos(a + u * .56), rr * np.sin(a + u * .56)], 1); shade = col * (1 - .10 * (j % 2)) * r.uniform(.96, 1.03)
                poly(tr(np.vstack([[0, 0], P])), shade); poly(tr(np.vstack([[0, 0], P * .55])), shade * [.97, .84, .89])
            poly(tr([[math.cos(t) * R * .15, math.sin(t) * R * .15] for t in np.linspace(0, 6.28, 9)]), np.array([.72, .36, .42]) * k)
            for t in np.linspace(0, 6.28, 9)[:-1]: e = np.array([math.cos(t + rot), math.sin(t + rot)]) * R * r.uniform(.25, .42); poly(tr([e + [2.5, 0], e + [0, 2.5], e - [2.5, 0], e - [0, 2.5]]), (.88 * k, .70 * k, .32 * k))
    img[..., :3] /= np.maximum(img[..., 3:], 1e-3) if False else 1; return cv2.resize(img, (S, S), interpolation=cv2.INTER_AREA)
def bleed(img):
    a = img[..., 3:]; c = np.where(a > 1e-3, img[..., :3] / np.maximum(a, 1e-3), 0); mean = (c * a).sum((0, 1)) / a.sum(); f = c.copy(); w = a.copy()
    for s in (3, 9, 27): pc = cv2.GaussianBlur(c * a, (0, 0), s); pa = cv2.GaussianBlur(a, (0, 0), s)[..., None]; g = pa > .01; f = np.where((w < .02) & g, pc / np.maximum(pa, 1e-4), f); w = np.where((w < .02) & g, 1, w)
    return np.concatenate([np.where(w > 0, f, mean), a], -1)
def leaves(kind):
    r = np.random.default_rng(5); A = np.zeros((1024, 1024, 4), np.float32)
    if kind == 'cherry': cells = [turn(blossom(1024, 40 + i), 0) for i in range(4)]
    else:
        src = {'oak': load('oak'), 'birch': load('aspen'), 'pine': load('pine')}[kind]; base = {'oak': (.31, .985), 'birch': (.525, .985), 'pine': (.47, .985)}[kind]
        if kind == 'oak': src = grade(src, (.98, .96, .66), .70, 1.0, 1.12)
        if kind == 'pine': src = grade(src, (.80, .92, .70), .62, .84, 1.12)
        if kind == 'birch':
            hsv = cv2.cvtColor(src[..., :3], cv2.COLOR_RGB2HSV); leaf = (hsv[..., 1] > .35) & (hsv[..., 0] > 22); hsv[..., 0] = np.where(leaf, hsv[..., 0] * .55 + 52, hsv[..., 0]); hsv[..., 1] *= np.where(leaf, .72, .8); hsv[..., 2] *= np.where(leaf, .68, .7); src[..., :3] = cv2.cvtColor(hsv, cv2.COLOR_HSV2RGB)
        cells = []
        for i in range(4):
            c = np.zeros((512, 512, 4), np.float32); n = {'oak': 5, 'birch': 5, 'pine': 3}[kind]; fan = {'oak': 62, 'birch': 66, 'pine': 40}[kind]
            for j in r.permutation(n): a = (j / (n - 1) - .5) * fan + r.normal(0, 5); c = over(c, turn(src, a, r.uniform(.80, .97) * (1 - abs(j / (n - 1) - .5) * .18), r.random() < .5, base, (.5 + r.normal(0, .02), .995)), r.uniform(.74, 1.1))
            cells.append(c)
    for i, c in enumerate(cells): y, x = i // 2 * 512, i % 2 * 512; c[:5] = 0; c[:, :5] = 0; c[:, -5:] = 0; A[y:y + 512, x:x + 512] = c
    return np.clip(bleed(A), 0, 1)

# ── ramas ─────────────────────────────────────────────────────────────────────────────────────────────────
class Mesh:
    def __init__(s): s.p, s.n, s.uv, s.c, s.i, s.k = [], [], [], [], [], 0
    def add(s, p, n, uv, i, c=None): s.p.append(np.asarray(p)); s.n.append(np.asarray(n)); s.uv.append(np.asarray(uv)); s.i.append(np.asarray(i) + s.k); s.k += len(p); c is not None and s.c.append(np.asarray(c))
    def done(s): return dict(p=np.vstack(s.p).astype('f4'), n=norm(np.vstack(s.n)).astype('f4'), uv=np.vstack(s.uv).astype('f4'), i=np.concatenate(s.i).astype('u4').ravel(), **({'c': np.vstack(s.c).astype('f4')} if s.c else {}))
def tube(m, pts, rad, segs, uvk=.55, tiles=1, flare=0., knots=0., seed=0, v0=0.):
    pts = np.asarray(pts, float); T = norm(np.gradient(pts, axis=0)); side = norm(np.cross(T[0], [.3, .1, 1.])); P, N, U = [], [], []; L = v0; r = np.random.default_rng(seed); ph = r.uniform(0, 6.28, 3)
    for k, (p, t) in enumerate(zip(pts, T)):
        side = norm(side - t * side.dot(t)); oth = np.cross(t, side); L += 0 if k == 0 else np.linalg.norm(p - pts[k - 1]); a = np.linspace(0, 2 * math.pi, segs + 1); e = 1 + flare * max(0, 1 - p[1] / .9) ** 2 * (.55 + .75 * np.maximum(0, np.sin(a * 4 + ph[0]) * .6 + np.sin(a * 3 + ph[1]) * .5)) + knots * np.sin(a * 3 + p[1] * 2.3 + ph[2]) * .5 + knots * np.sin(a * 5 - p[1] * 3.7) * .35
        d = np.cos(a)[:, None] * side + np.sin(a)[:, None] * oth; P.append(p + d * (rad[k] * e)[:, None]); N.append(d); U.append(np.stack([a / 6.28318 * tiles, np.full(segs + 1, L * uvk)], 1))
    n = segs + 1; I = [[k * n + s, k * n + s + 1, (k + 1) * n + s + 1, k * n + s, (k + 1) * n + s + 1, (k + 1) * n + s] for k in range(len(pts) - 1) for s in range(segs)]; I = np.array(I).reshape(-1, 3)[:, ::-1] if False else np.array(I); m.add(np.vstack(P), np.vstack(N), np.vstack(U), I)
def colonise(r, trunk, targets, step=.24, reach=2.6, kill=.42, rise=.10, steps=170, wander=.12):
    P = [np.array(p, float) for p in trunk]; par = [-1] + list(range(len(trunk) - 1)); A = np.array(targets)
    for _ in range(steps):
        if len(A) < 4: break
        Q = np.array(P); d = np.linalg.norm(A[:, None] - Q[None], axis=2); near = d.argmin(1); dm = d[np.arange(len(A)), near]; ok = dm < reach
        if not ok.any(): reach *= 1.3; continue
        grown = 0
        for i in np.unique(near[ok]):
            sel = (near == i) & ok; g = norm(A[sel] - Q[i]).mean(0); g = norm(g + UP * rise + r.normal(0, wander, 3)); q = Q[i] + g * step
            if np.linalg.norm(np.array(P) - q, axis=1).min() > step * .45: P.append(q); par.append(i); grown += 1
        Q = np.array(P); A = A[np.linalg.norm(A[:, None] - Q[None], axis=2).min(1) > kill]
        if not grown: break
    return np.array(P), np.array(par)
def pipes(P, par, tip, e, r0):
    n = len(P); kids = [[] for _ in range(n)]; [kids[par[i]].append(i) for i in range(1, n)]; R = np.zeros(n)
    for i in range(n - 1, -1, -1): R[i] = max(tip, sum(R[k] ** e for k in kids[i]) ** (1 / e)) if kids[i] else tip
    return kids, tip + (R - tip) * (r0 - tip) / max(R[0] - tip, 1e-6)
def limbs(m, P, par, kids, R, least, uvk, trunk_segs, flare, knots):
    """cada tubo sigue al hijo más grueso; los demás salen como ramas nuevas"""
    todo = [(0, None)]; count = 0
    while todo:
        i, frm = todo.pop(); path = [i] if frm is None else [frm, i]
        while kids[path[-1]]: ks = sorted(kids[path[-1]], key=lambda k: -R[k]); [todo.append((k, path[-1])) for k in ks[1:] if R[k] > least]; path.append(ks[0]);
        pts = P[path].copy(); rad = R[path].copy()
        if frm is not None: rad[0] = min(rad[0], rad[1] * 1.25)
        if len(path) < 2: continue
        # suaviza el zigzag y quita tramos en las ramas finas
        for _ in range(9): pts[1:-1] = pts[1:-1] * .5 + (pts[:-2] + pts[2:]) * .25
        big = rad[min(1, len(rad) - 1)]; hop = 1 if big > .12 else 2 if big > .035 else 3; idx = sorted(set(list(range(0, len(pts), hop)) + [len(pts) - 1])); segs = trunk_segs if frm is None else 7 if big > .1 else 5 if big > .035 else 3
        # se repasa con una curva: los codos quedan redondos
        Q, W = pts[idx], rad[idx]
        if len(Q) > 2 and big > .02:
            t = np.arange(len(Q)); f = np.linspace(0, len(Q) - 1, int((len(Q) - 1) * (1.5 if big > .05 else 1)) + 1); from scipy.interpolate import CubicSpline; Q, W = CubicSpline(t, Q)(f), np.interp(f, t, W)
        W[-1] *= .4; tube(m, Q, W, segs, uvk, 2 if frm is None else 1, flare if frm is None else 0, knots if big > .1 else 0, count); count += 1
def cards(m, B, D, Nn, S, soft, tone, r, wide=.92):
    """B pie, D hacia dónde crece, Nn cara, S tamaño; soft: normal de iluminación; tone rgb por ramita"""
    side = norm(np.cross(D, Nn)); n = len(B); w = (S * wide / 2)[:, None]; h = S[:, None]; q = np.stack([B - side * w, B + side * w, B + side * w + D * h, B - side * w + D * h], 1); cell = r.integers(0, 4, n); cx, cy = cell % 2 * .5, cell // 2 * .5; mir = r.random(n) < .5
    u0, u1 = np.where(mir, cx + .496, cx + .004), np.where(mir, cx + .004, cx + .496); U = np.stack([np.stack([u0, cy + .498], 1), np.stack([u1, cy + .498], 1), np.stack([u1, cy + .004], 1), np.stack([u0, cy + .004], 1)], 1)
    I = (np.arange(n)[:, None] * 4 + [0, 1, 2, 0, 2, 3]); t = np.repeat(tone[:, None], 4, 1).copy(); t[:, :2] *= .80; nn = np.repeat(soft[:, None], 4, 1) + side[:, None] * np.array([-.28, .28, .28, -.28])[None, :, None]; m.add(q.reshape(-1, 3), nn.reshape(-1, 3), U.reshape(-1, 2), I.ravel(), t.reshape(-1, 3))
def shading(C, S, cell=.34, k=.10):
    """cuánta luz de cielo llega a cada ramita: se cuenta el follaje que hay hacia arriba y hacia los lados"""
    lo = C.min(0) - 1; G = np.zeros(np.ceil((C.max(0) + 1 - lo) / cell).astype(int) + 1, np.float32); ix = ((C - lo) / cell).astype(int); np.add.at(G, tuple(ix.T), S ** 2); G = cv2.GaussianBlur(G.reshape(G.shape[0], -1), (3, 1), 0).reshape(G.shape); tot = np.zeros(len(C)); W = 0
    for d, w in [((0, 1, 0), 2.), *(((math.cos(a) * .8, .6, math.sin(a) * .8), 1.) for a in np.arange(6) * 1.047), *(((math.cos(a), .1, math.sin(a)), .55) for a in np.arange(6) * 1.047 + .5)]:
        s = np.zeros(len(C))
        for q in range(1, 11): j = ((C + np.array(d) * q * cell - lo) / cell).astype(int); ok = ((j >= 0) & (j < G.shape)).all(1); s[ok] += G[tuple(j[ok].T)]
        tot += w * np.exp(-k * s); W += w
    return tot / W
def lobes(r, n, balls, floor=-9):
    """puntos dentro de una copa irregular hecha de varias masas"""
    out = []; w = np.array([b[3] * b[4] * b[3] for b in balls]); w /= w.sum()
    while len(out) < n:
        b = balls[r.choice(len(balls), p=w)]; v = r.normal(0, 1, 3); v = v / np.linalg.norm(v) * r.random() ** (1 / 4.2); q = np.array(b[:3]) + v * [b[3], b[4], b[3]]
        if q[1] > floor: out.append(q)
    return out

def broadleaf(kind):
    r = np.random.default_rng({'oak': 11, 'birch': 27, 'cherry': 33}[kind]); wood, leaf = Mesh(), Mesh()
    if kind == 'oak':
        H = 2.0; trunk = [(math.sin(y * .7) * .10, y, math.sin(y * .9 + 1) * .08 - .067) for y in np.arange(-.12, H, .2)]; T = lobes(r, 620, [(0, 5.7, 0, 2.5, 2.0), (1.9, 4.6, .6, 1.8, 1.35), (-2.0, 4.9, -.4, 1.8, 1.4), (.3, 4.4, 2.0, 1.7, 1.25), (-.4, 4.7, -2.1, 1.7, 1.3), (.6, 7.0, -.3, 1.6, 1.25)], 2.9); r0, tip, e, cut = .30, .0085, 2.2, .0125; size, per, arg = 1.02, 1.9, dict(rise=.05, wander=.16)
    if kind == 'birch':
        H = 3.0; trunk = [(math.sin(y * .5) * .13, y, math.sin(y * .43 + 2) * .11 - .1) for y in np.arange(-.12, 7.6, .24)]; T = lobes(r, 520, [(0, 5.2, 0, 1.75, 1.7), (.2, 7.0, .1, 1.5, 1.9), (-.1, 8.6, 0, .95, 1.4), (.9, 4.6, -.7, 1.2, 1.0), (-1.0, 5.4, .6, 1.2, 1.2)], 2.9); r0, tip, e, cut = .165, .006, 2.3, .0085; size, per, arg = .92, 2.0, dict(rise=.28, wander=.12, kill=.4)
    if kind == 'cherry':
        H = 1.25; trunk = [(math.sin(y * 1.3) * .10, y, math.sin(y * 1.1 + 1) * .1 - .084) for y in np.arange(-.12, H, .18)]; T = lobes(r, 560, [(0, 4.2, 0, 2.2, 1.35), (1.8, 3.5, .5, 1.6, 1.0), (-1.7, 3.7, .7, 1.6, 1.0), (.2, 3.5, -1.8, 1.6, 1.0), (.1, 3.3, 1.8, 1.5, .95), (-.5, 5.0, -.3, 1.4, .95)], 1.9); r0, tip, e, cut = .215, .0085, 2.25, .0125; size, per, arg = .92, 2.1, dict(rise=.10, wander=.2)
    P, par = colonise(r, trunk, T, **arg); kids, R = pipes(P, par, tip, e, r0)
    if kind == 'birch': # la guía se afina hacia la punta
        R = np.minimum(R, .165 * np.clip(1 - P[:, 1] / 10.6, .03, 1) ** .9)
    limbs(wood, P, par, kids, R, cut, .55, {'oak': 14, 'birch': 10, 'cherry': 12}[kind], {'oak': 1.15, 'birch': .5, 'cherry': .8}[kind], {'oak': .10, 'birch': .02, 'cherry': .12}[kind])
    # ramitas en las puntas y en los tallos finos
    thin = np.array([i for i in range(len(P)) if R[i] < tip * 3.0 and P[i][1] > H + .5]); C0 = np.array(T).mean(0); B, D, F = [], [], []
    for i in thin:
        g = norm(P[i] - P[par[i]]); m = r.poisson(per if not kids[i] else per * .55)
        for _ in range(m):
            out = norm(P[i] - C0); d = g * .55 + out * .45 + r.normal(0, .55, 3) + (UP * .12 if kind != 'birch' else -UP * r.uniform(.1, 1.0)); B.append(P[i] + r.normal(0, .07, 3)); D.append(norm(d)); F.append(norm(np.cross(D[-1], r.normal(0, 1, 3)) + UP * .25))
    B, D, F = map(np.array, (B, D, F)); D = norm(D); F = norm(F - D * (F * D).sum(1, keepdims=True)); S = size * r.uniform(.72, 1.18, len(B)); C = B + D * S[:, None] * .5
    A = shading(C, S); A = (A - np.percentile(A, 2)) / (np.percentile(A, 97) - np.percentile(A, 2)); A = np.clip(A, 0, 1.08); lit = .26 + .82 * A ** 1.05
    hue = r.normal(0, 1, len(B))[:, None]; tone = lit[:, None] * (1 + hue * ([.07, .035, .01] if kind != 'cherry' else [.012, .035, .025])) * (1 + r.normal(0, .06, len(B)))[:, None]
    # la normal sale de la masa de hojas que rodea a cada ramita, no de la tarjeta: la copa toma la luz en volúmenes
    sm = np.stack([norm((c - C[np.linalg.norm(C - c, axis=1) < 1.15]).sum(0) * .10 + norm(c - C0) * .75 + UP * .32) for c in C]); cards(leaf, B, D, F, S, sm, np.clip(tone, .1, 1.2), r)
    return wood.done(), leaf.done()

def pine():
    r = np.random.default_rng(8); wood, leaf = Mesh(), Mesh(); H = 11.2; ys = np.arange(-.12, H + .01, .4); trunk = np.stack([np.sin(ys * .35) * .10, ys, np.sin(ys * .3 + 1.3) * .08 - .077], 1); tube(wood, trunk, .235 * np.clip(1 - ys / (H + .25), .02, 1) ** .85, 11, .55, 2, .4, .04); B, D, F, S, inner = [], [], [], [], []
    y, a = 1.25, 0.
    while y < H - .25:
        t = (y - 1.25) / (H - 1.5); a += 2.39996 + r.normal(0, .25); L = (3.15 * (1 - t) ** .82 * (.72 + .28 * min(1, t * 7 + .25)) + .28) * r.uniform(.70, 1.14); d = np.array([math.cos(a), 0, math.sin(a)]); lift = -.30 + t * .95 + r.normal(0, .07); n = max(3, int(L / .34)); p0 = np.array([np.interp(y, ys, trunk[:, 0]), y, np.interp(y, ys, trunk[:, 2])]); sag = r.uniform(.10, .20) * (1 - t * .6); side = np.cross(d, UP)
        q = [p0 + d * L * u + UP * (lift * L * u * .55 - sag * L * math.sin(u * 2.4) + .10 * L * u ** 3) + side * math.sin(u * 3 + a) * .05 * L for u in np.linspace(0, 1, n + 1)]; q = np.array(q)
        if L > .55: tube(wood, q[::2] if len(q) > 4 else q, np.linspace(.012 + L * .0125, .006, len(q[::2] if len(q) > 4 else q)), 4, .55, 1, 0, 0, int(y * 100))
        dirs = norm(np.gradient(q, axis=0)); up = norm(np.cross(side, d)) * -1
        for k in range(1, n + 1):
            u = k / n; g = dirs[k]; span = 1.12 * (.62 + .38 * math.sin(math.pi * min(1, u * .85 + .15))) * (.60 + .40 * min(1, L / 1.9))
            for s in ((-1, 1) if k < n else (0,)):
                if u < .16 and L > 1.2: continue
                w = norm(g * (.85 + .3 * u) + side * s * r.uniform(.75, 1.15) * (1.15 - .4 * u) - UP * r.uniform(.05, .36) * (1 - t * .8)); f = norm(UP + side * s * r.uniform(-.1, .7) + r.normal(0, .22, 3)); B.append(q[k] - w * .06); D.append(w); F.append(f); S.append(span * r.uniform(.8, 1.15)); inner.append(u)
            if k % 2 == 0 and L > 1.0 and u > .25: w = norm(g * .7 - UP * r.uniform(.5, 1.1) + side * r.normal(0, .5)); B.append(q[k]); D.append(w); F.append(norm(side + r.normal(0, .3, 3))); S.append(span * .72); inner.append(u * .8)
        y += (.098 + .045 * (1 - t)) * r.uniform(.6, 1.4)
    for k in range(7): a = k * .9; w = norm(np.array([math.cos(a) * .22, 1, math.sin(a) * .22])); B.append(trunk[-1] - UP * (.55 - .05 * k)); D.append(w); F.append(np.array([math.cos(a), 0, math.sin(a)])); S.append(.72); inner.append(1.)
    B, D, F, S, inner = map(np.array, (B, D, F, S, inner)); F = norm(F - D * (F * D).sum(1, keepdims=True)); C = B + D * S[:, None] * .5; A = shading(C, S, .4, .075); A = np.clip((A - np.percentile(A, 2)) / (np.percentile(A, 97) - np.percentile(A, 2)), 0, 1.05); lit = (.26 + .80 * A) * (.66 + .38 * inner)
    hue = r.normal(0, 1, len(B))[:, None]; tone = lit[:, None] * (1 + hue * [.05, .03, .0]) * (1 + r.normal(0, .06, len(B)))[:, None] * (1 + (inner[:, None] > .85) * [.16, .13, .02])
    ax = np.stack([np.interp(C[:, 1], ys, trunk[:, 0]), C[:, 1], np.interp(C[:, 1], ys, trunk[:, 2])], 1); soft = norm(norm(C - ax + 1e-6) * .8 + UP * .62 + F * np.sign(F[:, 1:2]) * .25); cards(leaf, B, D, F, S, soft, np.clip(tone, .08, 1.25), r, .98); return wood.done(), leaf.done()

# ── salida: glb sencillo ──────────────────────────────────────────────────────────────────────────────────
def glb(path, parts, tex):
    buf = b''; views, acc, meshes, nodes = [], [], [], []
    def put(a, t, ct, target, mm=False):
        nonlocal buf; b = a.tobytes(); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b), target=target)); buf += b + b'\0' * (-len(b) % 4); o = dict(bufferView=len(views) - 1, componentType=ct, count=len(a) if t != 'SCALAR' else a.size, type=t)
        if mm: o.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        acc.append(o); return len(acc) - 1
    for k, (name, g) in enumerate(parts):
        at = dict(POSITION=put(g['p'], 'VEC3', 5126, 34962, True), NORMAL=put(g['n'], 'VEC3', 5126, 34962), TEXCOORD_0=put(g['uv'], 'VEC2', 5126, 34962))
        if 'c' in g: at['COLOR_0'] = put(g['c'], 'VEC3', 5126, 34962)
        meshes.append(dict(name=name, primitives=[dict(attributes=at, indices=put(g['i'], 'SCALAR', 5125, 34963), material=k)])); nodes.append(dict(name=name, mesh=k))
    b = io.BytesIO(); Image.fromarray((tex * 255 + .5).astype('u1')).save(b, 'WEBP', quality=88, exact=True, method=6); b = b.getvalue(); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b))); buf += b + b'\0' * (-len(b) % 4)
    J = dict(asset=dict(version='2.0'), extensionsUsed=['EXT_texture_webp'], scene=0, scenes=[dict(nodes=[0, 1])], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))], images=[dict(bufferView=len(views) - 1, mimeType='image/webp', name='hojas')], samplers=[dict(magFilter=9729, minFilter=9987)], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=0)))],
        materials=[dict(name='bark', pbrMetallicRoughness=dict(metallicFactor=0)), dict(name='leaves', doubleSided=True, alphaMode='MASK', alphaCutoff=.4, pbrMetallicRoughness=dict(metallicFactor=0, baseColorTexture=dict(index=0)))]); j = json.dumps(J).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(buf)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(buf), 0x004E4942) + buf)

# ── siluetas lejanas: el árbol de verdad visto de frente, color y relieve ─────────────────────────────────
C_SRC = r'''
#include <math.h>
void raster(int nt,const float*P,const float*N,const float*U,const float*K,const unsigned*I,const float*T,int tw,int th,int ch,float cut,int W,int H,float*Z,float*C,float*M){
for(int t=0;t<nt;t++){const unsigned*i=I+t*3;const float*a=P+i[0]*3,*b=P+i[1]*3,*c=P+i[2]*3;float d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(fabsf(d)<1e-9f)continue;
float x0=fminf(a[0],fminf(b[0],c[0])),x1=fmaxf(a[0],fmaxf(b[0],c[0])),y0=fminf(a[1],fminf(b[1],c[1])),y1=fmaxf(a[1],fmaxf(b[1],c[1]));
for(int y=(int)fmaxf(0,floorf(y0));y<=y1&&y<H;y++)for(int x=(int)fmaxf(0,floorf(x0));x<=x1&&x<W;x++){float px=x+.5f,py=y+.5f,v=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d,w=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d,u=1-v-w;if(u<0||v<0||w<0)continue;
float z=u*a[2]+v*b[2]+w*c[2];int o=y*W+x;if(z<=Z[o])continue;float s=u*U[i[0]*2]+v*U[i[1]*2]+w*U[i[2]*2],r=u*U[i[0]*2+1]+v*U[i[1]*2+1]+w*U[i[2]*2+1];s-=floorf(s);r-=floorf(r);
int tx=(int)(s*tw),ty=(int)(r*th);if(tx>=tw)tx=tw-1;if(ty>=th)ty=th-1;const float*q=T+(ty*tw+tx)*ch;if(ch==4&&q[3]<cut)continue;Z[o]=z;for(int k=0;k<3;k++){C[o*3+k]=q[k]*(u*K[i[0]*3+k]+v*K[i[1]*3+k]+w*K[i[2]*3+k]);M[o*3+k]=u*N[i[0]*3+k]+v*N[i[1]*3+k]+w*N[i[2]*3+k];}}}}'''
def impostors(trees):
    open('/tmp/ras.c', 'w').write(C_SRC); subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '/tmp/ras.c', '-o', '/tmp/ras.so', '-lm']); lib = ctypes.CDLL('/tmp/ras.so'); f = lambda a: a.ctypes.data_as(ctypes.c_void_p); lin = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4).astype('f4')
    Q, S = 3, 512; W = Q * S; CC = np.zeros((2 * S, 4 * S, 4), 'f4'); NN = np.zeros((2 * S, 4 * S, 3), 'f4')
    for i, kind in enumerate(('oak', 'birch', 'cherry', 'pine')):
        wood, leaf, tex = trees[kind]; lp = leaf['p']; lo, hi = lp.min(0), lp.max(0); size = max(hi[1], hi[0] - lo[0]) * 1.02; bark = np.array(Image.open(f'{PUB}/tex/m/bark_{kind}_a.webp').convert('RGB')).astype('f4') / 255 if os.path.exists(f'{PUB}/tex/m/bark_{kind}_a.webp') else birchbark()
        for v, yaw in enumerate((.6, 2.5)):
            Z = np.full((W, W), -1e9, 'f4'); C = np.zeros((W, W, 3), 'f4'); M = np.zeros((W, W, 3), 'f4'); c, s = math.cos(yaw), math.sin(yaw); rot = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], 'f4')
            for g, t, isleaf in ((wood, lin(bark), False), (leaf, np.concatenate([lin(tex[..., :3]), tex[..., 3:].astype('f4')], -1), True)):
                p = g['p'] @ rot.T; n = g['n'] @ rot.T; scr = np.stack([(p[:, 0] / size + .5) * W, (.99 - p[:, 1] / size) * W, p[:, 2]], 1).astype('f4'); k = np.ones_like(p, 'f4')
                if isleaf: rise = np.clip((g['p'][:, 1] - lo[1]) / (hi[1] - lo[1]), 0, 1); rise = rise * rise * (3 - 2 * rise); q = np.clip((np.hypot(g['p'][:, 0], g['p'][:, 2]) / ((hi[0] - lo[0]) / 2) - .1) / .65, 0, 1); q = q * q * (3 - 2 * q); k = (g['c'] * (.62 + .5 * (rise * .65 + q * .35))[:, None]).astype('f4')
                n = n.astype('f4'); t = np.ascontiguousarray(t.astype('f4')); uv = g['uv'].copy(); lib.raster(len(g['i']) // 3, f(np.ascontiguousarray(scr)), f(np.ascontiguousarray(n)), f(uv), f(np.ascontiguousarray(k)), f(g['i']), f(t), t.shape[1], t.shape[0], t.shape[2], ctypes.c_float(.4), W, W, f(Z), f(C), f(M))
            a = (Z > -1e8).astype('f4'); M = norm(M) * .5 + .5; dn = lambda x: x.reshape(S, Q, S, Q, -1).sum((1, 3)); w = dn(a); col = dn(C * a[..., None]) / np.maximum(w, 1e-6); nor = dn(M * a[..., None]) / np.maximum(w, 1e-6); al = w[..., 0] / Q ** 2
            from scipy import ndimage as nd
            dist, ix = nd.distance_transform_edt(al <= 0, return_indices=True); col = col[ix[0], ix[1]]; nor = nor[ix[0], ix[1]]; mean = (col * al[..., None]).sum((0, 1)) / al.sum(); t = np.clip(dist / 40, 0, 1)[..., None]; col = col * (1 - t) + mean * t; y = v * S; YY = S - y if False else y
            CC[(1 - v) * S:(2 - v) * S, i * S:(i + 1) * S, :3] = col; CC[(1 - v) * S:(2 - v) * S, i * S:(i + 1) * S, 3] = al; NN[(1 - v) * S:(2 - v) * S, i * S:(i + 1) * S] = nor; print(kind, v, 'tamaño %.2f cobertura %.3f' % (size, al.mean()), 'media', mean.round(3))
    srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-8) ** (1 / 2.4) - .055); CC[..., :3] = srgb(np.clip(CC[..., :3], 0, 1)); Image.fromarray((np.clip(CC, 0, 1) * 255 + .5).astype('u1')).save(f'{PUB}/tex/treeline.webp', quality=88, exact=True, method=6); Image.fromarray((np.clip(NN, 0, 1) * 255 + .5).astype('u1')).save(f'{PUB}/tex/treeline_n.webp', quality=86, method=6)
def birchbark(): return np.full((8, 8, 3), .72, 'f4') * np.array([1, .985, .95], 'f4')

if __name__ == '__main__':
    trees = {}
    for k in ('oak', 'birch', 'cherry', 'pine'):
        tex = leaves(k); wood, leaf = pine() if k == 'pine' else broadleaf(k); trees[k] = (wood, leaf, tex); glb(f'{OUT}/tree_{k}.glb', [('trunk', wood), ('canopy', leaf)], tex)
        a = tex[..., 3:]; print(k, 'tronco', len(wood['i']) // 3, 'copa', len(leaf['i']) // 3, 'caja', leaf['p'].min(0).round(2), leaf['p'].max(0).round(2), 'cubre %.2f' % a.mean(), 'color', ((tex[..., :3] * a).sum((0, 1)) / a.sum() * 255).astype(int), flush=True)
    impostors(trees)
