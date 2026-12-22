"""Kit de arquitectura rústica sobre bl_common.Builder: muros, tejados pieza a pieza, ventanas, puertas, porches.

Todo se escribe en coordenadas de juego (x derecha, y arriba, z hacia el frente) y `Kit.at(...)` apila giros y
desplazamientos, de modo que cada casa se diseña mirando a +z y se coloca después donde toque.
"""
import math, random
from contextlib import contextmanager
import bl_common
from bl_common import *

R = random.uniform
PI = math.pi

def P(x, y, z): return Vector((x, -z, y))
def T(x=0, y=0, z=0, yaw=0): return Matrix.Translation(P(x, y, z)) @ Matrix.Rotation(yaw, 4, 'Z')

# escala UV por material (repeticiones por metro)
UVS = dict(setts=0.83, flag=0.45, masonry=0.55, slate=0.6, clay=0.55, plaster_cream=0.33, plaster_ochre=0.33, plaster_white=0.33, shingles=0.42)
TEXTURED = ['setts', 'flag', 'masonry', 'slate', 'clay', 'shingles', 'log_side', 'log_end', 'plaster_cream', 'plaster_ochre',
            'plaster_white', 'timber', 'timber_dark', 'timber_grey', 'paint_blue', 'paint_green', 'paint_red', 'paint_cream']
FLAT = dict(iron=('#2b2927', 0.5, 0.75), brass=('#c8963c', 0.3, 0.9), fill=('#8a7759', 1.0, 0), soil=('#3a291b', 1.0, 0), rubber=('#1c1b1a', 0.85, 0),
            leaf=('#47752c', 0.75, 0), leaf2=('#6d8f3a', 0.75, 0), pink=('#ea6a8e', 0.6, 0), yellow=('#f4c238', 0.6, 0), white=('#f3ecdc', 0.6, 0),
            violet=('#8b63b8', 0.6, 0), red=('#cf3b2e', 0.6, 0), canvas_a=('#a83f30', 0.95, 0), canvas_b=('#e8dcc0', 0.95, 0))

def materials(prefix=''):
    m = {n: pbr_material(prefix + n, n) for n in TEXTURED}
    m.update({n: pbr_material(prefix + n, color=hexc(c), rough=r, metal=mt) for n, (c, r, mt) in FLAT.items()})
    return m

def dice(b, cell, axes=(0, 1, 2)):
    """Corta la malla en una rejilla para que la oclusión por vértice tenga dónde apoyarse."""
    for ax in axes:
        lo, hi = min(v.co[ax] for v in b.verts), max(v.co[ax] for v in b.verts); n = math.ceil((hi - lo) / cell - .01); no = [0, 0, 0]; no[ax] = 1
        for i in range(1, n):
            co = [0, 0, 0]; co[ax] = lo + (hi - lo) * i / n
            bmesh.ops.bisect_plane(b, geom=list(b.verts) + list(b.edges) + list(b.faces), plane_co=co, plane_no=no, dist=1e-5)

class Kit(Builder):
    def __init__(self, name, mats, glass=None, lamp=None):
        super().__init__(name, list(mats.values()))
        self.ix = {n: i for i, n in enumerate(mats)}
        self.M = Matrix.Identity(4); self.glass, self.lamp = glass, lamp
        self.placed = []                                   # (nombre de prop, matriz)

    @contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, rx=0):
        old = self.M; self.M = old @ T(x, y, z, yaw) @ Matrix.Rotation(rx, 4, 'X')
        try: yield self
        finally: self.M = old

    def place(self, name, x=0, y=0, z=0, yaw=0, s=1.0, sx=None):
        S = Matrix.Diagonal((s * (sx or 1), s, s, 1))
        self.placed.append((name, self.M @ T(x, y, z, yaw) @ S))

    # Builder fusiona aquí todas sus primitivas: basta con aplicar la matriz actual
    def _prep(self, src):
        src.verts.index_update(); src.faces.index_update()
        bmesh.ops.transform(src, matrix=self.M, verts=src.verts)
    def _merge(self, src, mat, smooth): self._prep(src); super()._merge(src, mat, smooth)
    def _merge_split(self, src, *a): self._prep(src); super()._merge_split(src, *a)

    def box(self, x, y, z, sx, sy, sz, mat, rx=0, ry=0, rz=0, bevel=None, uv=None, keep=None, show='all'):
        """Caja biselada (1 segmento). En madera la veta (V) sigue siempre la dimensión más larga.
        show: 'all'; 'front' (pieza pegada a un muro, sin trasera); 'top' (losa, sin base); 'tile' (teja: cara, canto y laterales)."""
        b = self._temp(); d = (sx, sz, sy)
        bmesh.ops.create_cube(b, size=1.0); bmesh.ops.scale(b, vec=Vector(d), verts=b.verts)
        if bevel is None: bevel = 0.008 if min(d) > .062 else 0
        up, fr = Vector((0, 0, 1)), Vector((0, -1, 0)); b.normal_update()
        drop = {'all': (), 'front': (-fr,), 'top': (-up,), 'tile': (-up, -fr)}[show]
        if drop: bmesh.ops.delete(b, geom=[f for f in b.faces if any(f.normal.dot(q) > .9 for q in drop)], context='FACES')
        L0 = max(range(3), key=lambda i: d[i])
        if show in ('front', 'top') and d[L0] > 1.6: dice(b, 1.1, (L0,))     # vértices intermedios para la oclusión
        ed = list(b.edges)
        if show != 'all':
            q = fr if show == 'front' else up; ed = [e for e in ed if len(e.link_faces) == 2 and any(f.normal.dot(q) > .9 for f in e.link_faces) and (show != 'tile' or any(f.normal.dot(fr) > .9 for f in e.link_faces))]
        if bevel > 0: bmesh.ops.bevel(b, geom=ed, offset=min(bevel, min(d) * 0.4), segments=1, affect='EDGES')
        b.normal_update()
        s = uv or UVS.get(mat, 0.65); wood = mat.startswith(('timber', 'paint'))
        o = keep or (random.random(), random.random()); L = max(range(3), key=lambda i: d[i]); lay = b.loops.layers.uv['UV0']
        for f in b.faces:
            n = max(range(3), key=lambda i: abs(f.normal[i])); ax = [i for i in range(3) if i != n]
            if wood and L in ax and ax[1] != L: ax.reverse()
            for l in f.loops: c = l.vert.co; l[lay].uv = (c[ax[0]] * s + o[0], c[ax[1]] * s + o[1])
        bmesh.ops.transform(b, matrix=Matrix.Translation(P(x, y, z)) @ Euler((rx, -rz, ry)).to_matrix().to_4x4(), verts=b.verts)
        self._merge(b, self.ix[mat], False); b.free()

    def cyl(self, x, y, z, r, length, mat, axis='y', segs=12, r2=None, cap=None, uv_wrap=None, rx=0, ry=0, rz=0):
        self.cylinder(P(x, y, z), r, length, self.ix[mat], axis={'y': 'Z', 'x': 'X', 'z': 'Y'}[axis], segs=segs, radius2=r2,
                      rot=(rx, -rz, ry), cap_mat=self.ix[cap or mat], uv_wrap=uv_wrap or (max(1, round(2 * PI * r * 0.8)), 1.4))

    def stone(self, x, y, z, rx, ry, rz, mat='masonry', seed=0, noise=0.16, subdiv=2):
        self.blob(P(x, y, z), (rx, rz, ry), self.ix[mat], uvscale=0.8, noise=noise, seed=seed, subdiv=subdiv)

    def poly(self, verts, faces, mat, smooth=False, uvs=None, scale=None, cell=None):
        """Malla libre en coordenadas de juego. Sin uvs usa proyección por caja."""
        b = self._temp(); vs = [b.verts.new(P(*v)) for v in verts]; lay = b.loops.layers.uv['UV0']
        for f in faces:
            nf = b.faces.new([vs[i] for i in f])
            if uvs:
                for l, i in zip(nf.loops, f): l[lay].uv = uvs[i]
        if cell: dice(b, cell, (0, 2))
        b.normal_update()
        if not uvs: self._box_uv(b, scale or UVS.get(mat, 0.65), (random.random(), random.random()))
        self._merge(b, self.ix[mat], smooth); b.free()

    def rod(self, p0, p1, r, mat, segs=6, r1=None):
        a, b_ = P(*p0), P(*p1); d = b_ - a
        q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); r1 = r if r1 is None else r1
        vs, uv = [], []
        for i, (rr, h) in enumerate(((r, 0), (r1, d.length))):
            for s in range(segs + 1):
                an = s / segs * 2 * PI; v = a + (q @ Vector((math.cos(an) * rr, math.sin(an) * rr, h)))
                vs.append((v.x, v.z, -v.y)); uv.append((s / segs * 0.3, h * 0.7))
        n = segs + 1
        self.poly(vs, [(s, s + 1, n + s + 1, n + s) for s in range(segs)], mat, True, uv)

    def beam(self, p0, p1, w, t, mat, bevel=0.01, show='all'):
        """Viga entre dos puntos de un plano z ≈ constante; w = canto en el plano, t = grosor en z."""
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        self.box((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2, math.hypot(dx, dy), w, t, mat, rz=math.atan2(dy, dx), bevel=bevel, show=show)

    def ring(self, x, y, z, rad, r, mat, axis='z', segs=24, tube=6):
        vs, uv = [], []
        for i in range(segs + 1):
            a = i / segs * 2 * PI
            for j in range(tube + 1):
                b = j / tube * 2 * PI; q = rad + r * math.cos(b); u, v, w = q * math.cos(a), q * math.sin(a), r * math.sin(b)
                vs.append({'z': (x + u, y + v, z + w), 'x': (x + w, y + v, z - u), 'y': (x + u, y + w, z - v)}[axis]); uv.append((j / tube * .2, i / segs * rad * 4))
        n = tube + 1
        self.poly(vs, [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(segs) for j in range(tube)], mat, True, uv)

    def shell(self, x, r0, r1, z0, z1, mat, segs=4, up=True, lip=0.018, y=0.0, edge=True):
        """Media caña (teja árabe, canalón) entre z0 (extremo bajo, radio r0) y z1 (radio r1)."""
        o = (random.random(), random.random()); s = 1 if up else -1; vs, uv = [], []
        up_lip = up and edge
        for rr, zz in ((r0, z0), (r1, z1)) + (((r0 - lip, z0),) if up_lip else ()):
            for i in range(segs + 1):
                a = PI * i / segs; vs.append((x + math.cos(a) * rr, y + s * math.sin(a) * rr * 0.85, zz)); uv.append((o[0] + a * r0 * .55, o[1] + zz * .55))
        n = segs + 1; f = [(i, i + 1, n + i + 1, n + i) for i in range(segs)]
        if up_lip: f += [(i, 2 * n + i, 2 * n + i + 1, i + 1) for i in range(segs)]
        self.poly(vs, f, mat, True, uv)

    def text(self, x, y, z, s, size, mat, depth=0.012):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth; cu.resolution_u = 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        self.poly([(x + v.co.x, y + v.co.y, z + v.co.z) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], mat)
        bpy.data.objects.remove(ob)

# ───────────── Tejados ─────────────
def slope(k, L, SL, kind, trim='timber_dark', tails=True, x_open=True):
    """Un faldón. Marco local: x a lo largo del alero, +y normal, −z pendiente arriba desde el alero."""
    k.box(0, -0.05, -SL / 2, L, 0.05, SL, 'timber_dark', bevel=0)
    if tails:
        for i in range(int(L / 0.8) + 1): k.box(-L / 2 + 0.12 + i * (L - 0.24) / int(L / 0.8), -0.14, -0.42, 0.085, 0.13, 0.84, trim)
    k.box(0, -0.07, 0.012, L, 0.13, 0.03, trim)
    if kind == 'clay':
        nx = round(L / 0.235); cw = L / nx; nr = max(2, round(SL / 0.36)); e = SL / nr
        for r in range(nr):
            z0 = 0.05 - r * e; z1 = z0 - e - 0.07
            for i in range(nx + 1):
                x = -L / 2 + i * cw
                k.shell(x + R(-.006, .006), 0.118 + R(-.004, .004), 0.092, z0 + R(-.015, .015), z1, 'clay', segs=3, y=0.02, edge=r == 0)
        return
    rows = round(SL / (0.28 if kind == 'slate' else 0.33)); e = SL / rows
    for r in range(rows):
        x = -L / 2 - (R(0, .15) if r % 2 else 0)
        while x < L / 2 - 0.03:
            w = R(.2, .3) if kind == 'slate' else R(.24, .46)
            a, b = max(x, -L / 2), min(x + w, L / 2); x += w
            if b - a < 0.04: continue
            if kind == 'slate':
                k.box((a + b) / 2, 0.02 + R(0, .006), -(r + .62) * e, b - a - .008, .014, e * 1.45 + R(0, .02), 'slate', rx=-.05, rz=R(-.01, .01), bevel=0, show='tile')
            else:
                k.box((a + b) / 2, 0.028 + R(0, .012), -(r + .6) * e, b - a - .012, .032, e * 1.35 + R(0, .04), 'shingles', rx=-.06, ry=R(-.012, .012), rz=R(-.012, .012), bevel=.008, show='tile')

def gutter(k, L, y, z, drops=(-1, 1), wall=0.4, ground=0.0):
    with k.at(0, y, z, yaw=PI / 2): k.shell(0, .065, .065, L / 2, -L / 2, 'iron', segs=6, up=False)
    for i in range(int(L / 1.1) + 1): k.box(-L / 2 + .1 + i * (L - .2) / int(L / 1.1), y - .03, z - .02, .025, .1, .15, 'iron', bevel=0)
    for s in drops:
        x = s * (L / 2 - 0.42)
        for p, q in (((x, y - .05, z), (x, y - .16, z)), ((x, y - .16, z), (x, y - .16 - wall * .8, z - wall)), ((x, y - .16 - wall * .8, z - wall), (x, ground + .22, z - wall)), ((x, ground + .22, z - wall), (x, ground + .1, z - wall + .16))):
            k.rod(p, q, .04, 'iron', segs=8)
        for yy in (ground + .7, (y + ground) / 2): k.ring(x, yy, z - wall, .042, .012, 'iron', axis='y', segs=8, tube=4)

def roof(k, L, half, y, rise, kind, over=0.5, side=0.42, trim='timber_dark', gut=True, drops=(-1, 1), ground=0.0):
    """Dos aguas con la cumbrera a lo largo de x. (half, y) = coronación del muro. Devuelve la altura de cumbrera."""
    ang = math.atan2(rise, half); RL = L + 2 * side
    ye, ze = y - over * math.tan(ang), half + over; SL = math.hypot(ze, rise + y - ye)
    for yaw in (0, PI):
        with k.at(yaw=yaw):
            with k.at(0, ye + .1, ze, rx=ang):
                slope(k, RL, SL, kind, trim)
                for s in (-1, 1): k.box(s * (RL / 2 + .03), -.06, -SL / 2, .06, .24, SL + .04, trim, bevel=.012)
            if gut: gutter(k, RL - .1, ye + .1, ze + .09, drops=drops if yaw == 0 else drops[:1], wall=over + .02, ground=ground)
    yr = y + rise + .1
    if kind == 'shingles':
        for s in (-1, 1):
            n = round(RL / .5)
            for i in range(n): k.box(-RL / 2 + (i + .5) * RL / n, yr + .035, s * .09, RL / n + .03, .035, .24, 'shingles', rx=s * ang)
    else:
        n = round(RL / .38); m = 'clay'
        for i in range(n):
            with k.at(-RL / 2 + (i + .5) * RL / n, yr - .02, 0, yaw=PI / 2): k.shell(0, .135, .115, RL / n / 2 + .04, -RL / n / 2, m, segs=6)
    return yr

# ───────────── Muros ─────────────
def spans(a, b, ops, y0, y1, tol=0.04):
    cur, out = a, []
    for l, r in sorted((o['x'] - o['w'] / 2, o['x'] + o['w'] / 2) for o in ops if y1 > o['y'] + tol and y0 < o['y'] + o['h'] - tol):
        if l - cur > .05: out.append((cur, l))
        cur = max(cur, r)
    if b - cur > .05: out.append((cur, b))
    return out

def core(k, W, y0, y1, ops, mat, z1, thick=0.22, gable=0):
    ys = sorted({y0, y1} | {y for o in ops for y in (o['y'], o['y'] + o['h']) if y0 < y < y1})
    off = (random.random(), random.random())
    pl = mat.startswith('plaster'); z1b = z1 - (.004 if pl else 0)
    for a, b in zip(ys, ys[1:]):
        for l, r in spans(-W / 2, W / 2, ops, a, b):
            if pl: k.poly([(l, a, z1), (r, a, z1), (r, b, z1), (l, b, z1)], [(0, 1, 2, 3)], mat, uvs=[(off[0] + x * UVS[mat], off[1] + y * UVS[mat]) for x, y in ((l, a), (r, a), (r, b), (l, b))], cell=.5)
            # misma proyección UV en todo el paño para que no se noten los cortes
            s = UVS.get(mat, .65); k.box((l + r) / 2, (a + b) / 2, z1b - thick / 2, r - l, b - a, thick, mat, bevel=0, keep=(off[0] + (l + r) / 2 * s, off[1] + (a + b) / 2 * s))
    if gable:
        # hastial en trapecios, dejando libres los huecos del desván
        hw = lambda y: W / 2 * max(0, 1 - (y - y1) / gable); s = UVS.get(mat, .65)
        ys = sorted({y1, y1 + gable} | {y for o in ops for y in (o['y'], o['y'] + o['h']) if y > y1})
        for a, b in zip(ys, ys[1:]):
            cut = [o for o in ops if o['y'] <= a + .01 and o['y'] + o['h'] >= b - .01]
            parts = [(-1, cut[0]['x'] - cut[0]['w'] / 2), (cut[0]['x'] + cut[0]['w'] / 2, 1)] if cut else [(-1, 1)]
            for l, r in parts:
                q = [(-hw(a) if l == -1 else l, a), (hw(a) if r == 1 else r, a), (hw(b) if r == 1 else r, b), (-hw(b) if l == -1 else l, b)]
                if b > y1 + gable - .01: q = q[:2] + [(0, b)]
                for z, f in ((z1, tuple(range(len(q)))), (z1 - thick, tuple(range(len(q)))[::-1])):
                    k.poly([(x, y, z) for x, y in q], [f], mat, uvs=[(off[0] + x * s, off[1] + y * s) for x, y in q], cell=.5 if z == z1 and mat.startswith('plaster') else None)

def rubble(k, W, y0, y1, ops, gable=0, mat='masonry', big=1.08, out=0.0):
    core(k, W, y0, y1, ops, 'fill', -.05 + out, gable=gable)
    y, top = y0, y1 + gable
    while y < top - .06:
        h = min(R(.2, .37) * big, top - y)
        ext = W / 2 if y + h <= y1 + .02 else W / 2 * max(0, 1 - (y + h * .7 - y1) / max(gable, .01))
        for a, b in spans(-ext, ext, ops, y, y + h, .07):
            x = a
            while x < b - .02:
                w = R(.3, .8) * big
                if b - x - w < .2: w = b - x
                cut = random.random(); bits = [(x + w / 2, y + h / 2, w, h)]
                if cut < .16 and h > .24: c = h * R(.4, .6); bits = [(x + w / 2, y + c / 2, w, c), (x + w / 2, y + (c + h) / 2, w, h - c)]
                for px, py, pw, ph in bits: k.box(px, py, -.09 + out + R(-.018, .026), pw - .022, ph - .022, .2, mat, rz=R(-.022, .022), ry=R(-.025, .025), bevel=.03, show='front')
                x += w
        y += h

def boards_v(k, W, y0, y1, ops, mat, gable=0, bw=0.2, batten=None):
    core(k, W, y0, y1, ops, 'timber_dark', -.05, .12, gable)
    n = round(W / bw); bw = W / n
    for i in range(n):
        x = -W / 2 + (i + .5) * bw; top = y1 + gable * max(0, 1 - (abs(x) + bw / 2) / (W / 2)); cur = y0
        for o in sorted((o for o in ops if abs(x - o['x']) < o['w'] / 2 + bw * .3), key=lambda o: o['y']):
            if o['y'] - cur > .08: k.box(x, (cur + o['y']) / 2, -.025 + R(-.005, .005), bw - .012, o['y'] - cur, .04, mat, bevel=.007, show='front')
            cur = o['y'] + o['h']
        if top - cur > .05: k.box(x, (cur + top) / 2, -.025 + R(-.006, .006), bw - .012, top - cur, .04, mat, bevel=.007, show='front')
        if batten and i and not [o for o in ops if abs(x - bw / 2 - o['x']) < o['w'] / 2 + .05]:
            tb = y1 + gable * max(0, 1 - abs(x - bw / 2) / (W / 2)); k.box(x - bw / 2, (y0 + tb) / 2, .012, .05, tb - y0, .028, batten)

def boards_h(k, W, y0, y1, ops, mat, gable=0, bh=0.17):
    core(k, W, y0, y1, ops, 'timber_dark', -.06, .12, gable)
    n = round((y1 - y0 + gable) / bh)
    for i in range(n):
        y = y0 + i * bh; ext = W / 2 if y + bh <= y1 + .03 else W / 2 * max(0, 1 - (y + bh * .6 - y1) / max(gable, .01))
        for a, b in spans(-ext, ext, ops, y, y + bh, .05):
            cuts = [a] + ([a + (b - a) * R(.3, .7)] if b - a > 2.6 else []) + [b]
            for l, r in zip(cuts, cuts[1:]): k.box((l + r) / 2, y + bh / 2, -.02, r - l - .006, bh + .03, .026, mat, rx=-.09 + R(-.01, .01), bevel=.005, show='front')
    for s in (-1, 1): k.box(s * (W / 2 - .05), (y0 + y1) / 2, .012, .13, y1 - y0, .06, mat)

def logs(k, W, y0, y1, ops, shift, gable=0):
    """Troncos con testas a la vista en las esquinas, alternando como en la cabaña."""
    core(k, W, y0, y1, ops, 'fill', -.1, .16, gable)
    n = round((y1 - y0) / .32); S = (y1 - y0) / n; rad = S * .57
    for i in range(n):
        y = y0 + (i + .5) * S + (0 if shift else 0)
        ext = W / 2 + R(.22, .34) if (i % 2 == 0) == shift else W / 2 - rad * .9
        for a, b in spans(-ext, ext, ops, y - S / 2, y + S / 2, .05):
            k.cyl((a + b) / 2, y, -rad * .75, rad * R(.95, 1.05), b - a, 'log_side', axis='x', segs=14, cap='log_end', uv_wrap=(1, 1.25))
    if gable:
        n = round(W / .2)
        for i in range(n):
            x = -W / 2 + (i + .5) * W / n; h = gable * max(0, 1 - (abs(x) + .1) / (W / 2))
            if h > .05: k.box(x, y1 + h / 2, -.06 + R(-.006, .006), W / n - .012, h, .05, 'timber', bevel=.007, show='front')
        k.box(0, y1, 0, W + .1, .2, .16, 'timber_dark', bevel=.02)

def framed(k, W, y0, y1, ops, plaster, gable=0, wood='timber_dark', brace=True):
    """Entramado: pies derechos, carreras, tornapuntas y (en hastial) pares, tirante y pendolón."""
    core(k, W, y0, y1, ops, plaster, 0, gable=gable); z, t = .015, .09
    k.box(0, y0 + .09, z, W + .04, .18, t, wood, bevel=.014, show='front'); k.box(0, y1 - .09, z, W + .04, .18, t, wood, bevel=.014, show='front')
    xs = {-W / 2 + .09, W / 2 - .09}
    for o in ops: xs |= {o['x'] - o['w'] / 2 - .13, o['x'] + o['w'] / 2 + .13}
    xs = sorted(xs); keep = [xs[0]]
    for x in xs[1:]:
        if x - keep[-1] > .2: keep.append(x)
    for x in keep: k.box(x, (y0 + y1) / 2, z, .15, y1 - y0 - .34, t, wood, rz=R(-.006, .006), bevel=.014, show='front')
    for a, b in zip(keep, keep[1:]):
        m = (a + b) / 2; hit = [o for o in ops if abs(m - o['x']) < o['w'] / 2]
        if hit:
            o = hit[0]
            if o['y'] > y0 + .5: k.box(m, (y0 + o['y']) / 2, z, .13, o['y'] - y0 - .2, t, wood, show='front')
        elif brace and b - a > .55:
            s = 1 if m < 0 else -1; p, q = (a + .07, b - .07) if s > 0 else (b - .07, a + .07)
            ym = y0 + (y1 - y0) * .5
            k.box(m, ym, z, b - a - .14, .13, t, wood, show='front')
            k.beam((p, y0 + .2, z - .012), (q, ym - .06, z - .012), .12, t - .02, wood, show='front'); k.beam((q, ym + .06, z - .012), (p, y1 - .2, z - .012), .12, t - .02, wood, show='front')
    if gable:
        for s in (-1, 1): k.beam((s * W / 2, y1 + .02, z), (0, y1 + gable - .06, z), .16, t, wood, show='front')
        yc = y1 + gable * .52; hw = W / 2 * .46; k.box(0, yc, z, hw * 2, .15, t, wood, show='front')
        k.box(0, (yc + y1 + gable) / 2, z, .14, gable * .42, t, wood, show='front')
        go = [o for o in ops if o['y'] > y1]
        for s in (-1, 1):
            x0 = s * (go[0]['w'] / 2 + .13 if go else .7); k.box(x0, (y1 + yc) / 2, z, .13, yc - y1 - .06, t, wood, show='front')
            k.beam((s * W * .36, y1 + .06, z - .01), (x0 + s * .06, yc - .1, z - .01), .12, t - .02, wood, show='front')

# ───────────── Huecos: ventanas y puertas (marco local: z = 0 en la cara exterior del muro) ─────────────
def window(k, o, trim='timber_dark', shutter=None, sash='paint_cream', box=True, lintel=None, cols=2, rows=2):
    x, w, y, h = o['x'], o['w'], o['y'], o['h']; cy = y + h / 2
    for s in (-1, 1):
        k.box(x + s * (w / 2 + .035), cy, -.03, .11, h + .02, .2, trim, bevel=.012)
        k.box(x + s * (w / 2 - .035), cy, -.07, .06, h, .06, sash)
        k.box(x, cy + s * (h / 2 - .035), -.07, w - .08, .06, .06, sash)
    if lintel: k.box(x, y + h + .1, -.02, w + .5, .22, .24, lintel, bevel=.025)
    else: k.box(x, y + h + .06, -.01, w + .3, .13, .24, trim, bevel=.016)
    k.box(x, y - .045, .05, w + .32, .085, .3, lintel or trim, bevel=.016)
    for i in range(1, cols): k.box(x - w / 2 + i * w / cols, cy, -.075, .032, h - .1, .04, sash, bevel=.005)
    for i in range(1, rows): k.box(x, y + i * h / rows, -.078, w - .1, .032, .036, sash, bevel=.005)
    k.glass.M = k.M; k.glass.box(x, cy, -.1, w - .06, h - .06, .02, 'window_glow', bevel=0)
    k.box(x, cy, -.16, w, h, .04, 'timber_dark', bevel=0)
    if shutter:
        sw = min(w / 2, .5)
        for s in (-1, 1):
            with k.at(x + s * (w / 2 + .1), cy, .06, yaw=-s * R(.04, .3)):
                for i in range(3): k.box(s * (i + .5) * sw / 3, R(-.006, .006), 0, sw / 3 - .008, h, .032, shutter)
                for yy in (-h * .33, h * .33):
                    k.box(s * sw / 2, yy, .026, sw - .04, .085, .024, shutter); k.box(s * sw * .3, yy, .042, sw * .55, .03, .008, 'iron', bevel=0)
                k.beam((s * .04, -h * .27, .026), (s * (sw - .05), h * .27, .026), .07, .022, shutter)
    if box: k.place('planter', x, y - .3, .2, sx=(w + .1) / 1.2)

def door(k, o, mat, trim='timber_dark', lintel=None, pane=False, lamp=True):
    x, w, y, h = o['x'], o['w'], o['y'], o['h']
    for s in (-1, 1): k.box(x + s * (w / 2 + .05), y + h / 2, -.02, .17, h, .26, trim, bevel=.018)
    k.box(x, y + h + .09, 0, w + .5, .2, .3, lintel or trim, bevel=.024)
    k.box(x, y + .02, .06, w + .3, .06, .4, 'flag', bevel=.015)
    n = 5
    for i in range(n):
        bx = x - w / 2 + (i + .5) * w / n
        if pane and 0 < i < n - 1: k.box(bx, y + h * .32, -.06, w / n - .008, h * .62, .06, mat); k.box(bx, y + h * .95, -.06, w / n - .008, h * .08, .06, mat)
        else: k.box(bx, y + h / 2 + .02, -.06 + R(-.004, .004), w / n - .008, h - .05, .06, mat, bevel=.008, show='front')
    if pane:
        k.glass.M = k.M; k.glass.box(x, y + h * .77, -.07, w * .6, h * .28, .02, 'window_glow', bevel=0)
        k.box(x, y + h * .77, -.045, .03, h * .28, .04, mat); k.box(x, y + h * .77, -.045, w * .6, .03, .04, mat); k.box(x, y + h * .77, -.1, w * .6, h * .3, .02, 'timber_dark', bevel=0)
    for yy in ((.3, .52) if pane else (.2, .78)):
        k.box(x - .06, y + h * yy, -.022, w * .84, .075, .014, 'iron', bevel=.004)
    k.ring(x + w * .36, y + h * .45, 0, .055, .011, 'brass', segs=14, tube=5); k.stone(x + w * .36, y + h * .45 + .055, -.012, .026, .026, .024, 'brass', noise=0)
    if lamp: lantern(k, x + w / 2 + .42, y + h * .86, .2)

def lantern(k, x, y, z, s=1.0, arm=True):
    """Farol de forja con cuatro cristales; el vidrio va al objeto lampGlass."""
    if arm:
        k.box(x, y + .1, z - .19, .09, .26, .025, 'iron'); k.rod((x, y + .2, z - .19), (x, y + .27, z), .012, 'iron'); k.rod((x, y + .02, z - .19), (x, y + .25, z - .03), .009, 'iron')
    w = .085 * s
    k.rod((x, y + .2 * s, z), (x, y + .27, z), .008, 'iron')
    for sx in (-1, 1):
        for sz in (-1, 1): k.box(x + sx * w, y, z + sz * w, .016 * s, .24 * s, .016 * s, 'iron', bevel=0)
    k.box(x, y - .125 * s, z, w * 2.5, .02 * s, w * 2.5, 'iron', bevel=.004)
    k.cyl(x, y + .16 * s, z, w * 1.75, .09 * s, 'iron', segs=4, r2=.02 * s, ry=PI / 4)
    k.lamp.M = k.M; k.lamp.box(x, y, z, w * 1.8, .22 * s, w * 1.8, 'lamp_glow', bevel=0)

# ───────────── Chimenea, porche, buhardilla, escalones, rótulo ─────────────
def chimney(k, x, z, y0, y1, w=.8, d=.7, mat='masonry', pots=1):
    y, c = y0, 0
    k.box(x, (y0 + y1) / 2, z, w - .1, y1 - y0, d - .1, 'fill', bevel=0)
    while y < y1:
        h = R(.24, .33); t = .2
        for s in (-1, 1):
            a = w if c % 2 else w - 2 * t; b = d - 2 * t if c % 2 else d
            for i in (-1, 1): k.box(x + i * a / 4, y + h / 2, z + s * (d - t) / 2 + R(-.012, .012), a / 2 - .015, h - .018, t, mat, bevel=.024, ry=0 if s > 0 else PI, show='front')
            for i in (-1, 1): k.box(x + s * (w - t) / 2 + R(-.012, .012), y + h / 2, z + i * b / 4, b / 2 - .015, h - .018, t, mat, bevel=.024, ry=s * PI / 2, show='front')
        y += h; c += 1
    k.box(x, y + .05, z, w + .22, .1, d + .22, 'flag', bevel=.022); k.box(x, y + .13, z, w + .06, .07, d + .06, 'flag', bevel=.018)
    for i in range(pots):
        px = x + (i - (pots - 1) / 2) * .34; k.cyl(px, y + .34, z, .13, .36, 'clay', segs=14, r2=.1); k.ring(px, y + .52, z, .11, .025, 'clay', axis='y', segs=14); k.cyl(px, y + .53, z, .09, .01, 'rubber', segs=12)

def steps(k, x, z, w, y, n, mat='flag'):
    for i in range(n):
        h = y / n; k.box(x + R(-.01, .01), y - (i + .5) * h, z + i * .3 + .15, w + i * .12, h, .34, mat, bevel=.025)

def railing(k, x0, z0, x1, z1, y, h=.85, mat='timber'):
    L = math.hypot(x1 - x0, z1 - z0)
    with k.at((x0 + x1) / 2, y, (z0 + z1) / 2, yaw=math.atan2(-(z1 - z0), x1 - x0)):
        k.box(0, h, 0, L, .07, .1, mat, bevel=.014); k.box(0, .14, 0, L, .06, .07, mat)
        n = max(1, round(L / .16))
        for i in range(n): k.box(-L / 2 + (i + .5) * L / n, h / 2 + .06, 0, .042, h - .16, .042, mat, bevel=0)

def porch(k, W, dep, y, y_hi, y_lo, kind, posts=(-1, 1), gap=1.2, deck='timber', post='timber_dark', x=0):
    """Porche frente a z = 0: tarima, postes con jabalcones, barandilla y faldón de tejas."""
    with k.at(x, 0, 0):
        n = round(W / .17)
        for i in range(n): k.box(-W / 2 + (i + .5) * W / n, y - .03 + R(-.004, .004), dep / 2, W / n - .012, .05, dep + R(-.015, .02), deck, bevel=.007, show='top')
        k.box(0, y - .15, dep - .06, W, .17, .08, post, bevel=.014)
        for s in (-1, 1): k.box(s * (W / 2 - .05), y - .15, dep / 2, .08, .17, dep, post)
        for i in range(4): k.stone(-W / 2 + .2 + i * (W - .4) / 3, y * .3, dep - .1, .2, max(.12, y * .5), .17, seed=i)
        xs = [p * (W / 2 - .1) for p in posts]
        for px in xs:
            k.box(px, (y + y_lo) / 2, dep - .1, .15, y_lo - y, .15, post, bevel=.024); k.box(px, y + .06, dep - .1, .22, .12, .22, post, bevel=.014)
            for s in (-1, 1):
                if abs(px + s * .5) < W / 2: k.beam((px + s * .05, y_lo - .62, dep - .1), (px + s * .5, y_lo - .1, dep - .1), .09, .08, post)
        k.box(0, y_lo - .02, dep - .1, W + .1, .17, .16, post, bevel=.02)
        for s in (-1, 1):
            railing(k, s * (W / 2 - .1), .08, s * (W / 2 - .1), dep - .18, y)
            if W / 2 - .2 - gap / 2 > .3: railing(k, s * gap / 2, dep - .1, s * (W / 2 - .18), dep - .1, y); k.box(s * gap / 2, y + .48, dep - .1, .1, .96, .1, post, bevel=.014)
        a = math.atan2(y_hi - y_lo, dep); SL = math.hypot(dep + .35, (dep + .35) * math.tan(a))
        with k.at(0, y_lo + .14 - .35 * math.tan(a), dep + .3, rx=a):
            slope(k, W + .4, SL, kind, post)
            for s in (-1, 1): k.box(s * (W / 2 + .22), -.05, -SL / 2, .05, .2, SL, post)

def dormer(k, x, y, zf, w, h, depth, wall, kind, rise=.75, shutter=None):
    """Buhardilla sobre el faldón delantero; el fondo queda enterrado en el tejado."""
    with k.at(x, y, zf):
        o = dict(x=0, w=w * .58, y=.22, h=h - .36)
        framed(k, w, 0, h, [o], wall, gable=rise, brace=False); window(k, o, box=False)
        for s in (-1, 1): k.box(s * (w / 2 - .06), h / 2, -depth / 2, .1, h, depth, wall, bevel=0)
        with k.at(0, 0, -depth / 2 + .1, yaw=PI / 2): roof(k, depth, w / 2, h, rise, kind, over=.22, side=.2, gut=False)

def hanging_sign(k, x, y, z, text, board='paint_green', w=1.1, icon=None):
    """Rótulo en banderola: perpendicular a la fachada, legible por las dos caras."""
    k.rod((x, y + .42, z), (x, y + .42, z + w + .25), .02, 'iron', segs=8); k.rod((x, y + .05, z), (x, y + .4, z + .55), .013, 'iron')
    k.box(x, y + .25, z + .01, .06, .5, .02, 'iron')
    for s in (.3, w): k.rod((x, y + .42, z + s), (x, y + .24, z + s), .008, 'iron')
    with k.at(x, y, z + .15 + w / 2, yaw=PI / 2):
        for i in range(3): k.box(0, (i - 1) * .155, 0, w, .15, .045, board)
        for s in (-1, 1): k.box(0, s * .235, 0, w + .06, .045, .07, 'timber_dark'); k.box(s * (w / 2 + .01), 0, 0, .045, .5, .07, 'timber_dark')
    for yaw in (PI / 2, -PI / 2):
        with k.at(x, y, z + .15 + w / 2, yaw=yaw): k.text(0, 0, .024, text, min(.24, w * 1.45 / len(text)), 'canvas_b')
