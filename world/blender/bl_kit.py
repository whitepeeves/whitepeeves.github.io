"""Kit de piezas para la estación y el tren, encima de bl_common.

Todo se escribe en ejes del juego / glTF: x derecha, y arriba, z hacia el frente. La conversión a Blender
(x, -z, y) se hace al crear el objeto. Las normales se calculan pieza a pieza (biseles suaves con pocos triángulos)."""
import bpy, math, os, random
from mathutils import noise as _noise
from contextlib import contextmanager
from mathutils import Vector, Matrix, Euler
from mathutils.geometry import tessellate_polygon
from bl_common import *

V = Vector
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))      # juego → Blender
C3 = C.to_3x3()
SERIF = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'

# ───────────── Materiales ─────────────
def tinted(name, tex, tint=None):
    """Material PBR con textura multiplicada por un color (en glTF: baseColorFactor). Comparte texturas entre colores."""
    m = pbr_material(name, tex)
    if tint:
        nt = m.node_tree; b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        src = b.inputs['Base Color'].links[0].from_socket
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
        mix.inputs[0].default_value = 1.0
        A = [s for s in mix.inputs if s.name == 'A' and s.type == 'RGBA'][0]; Bs = [s for s in mix.inputs if s.name == 'B' and s.type == 'RGBA'][0]
        out = [s for s in mix.outputs if s.type == 'RGBA'][0]
        nt.links.new(src, A); Bs.default_value = (*hexc(tint), 1); nt.links.new(out, b.inputs['Base Color'])
    return m

def glow_material(name='window_glow', alpha=1.0):
    m = pbr_material(name, color=hexc('#ffcf85'), rough=0.2, emissive=hexc('#ffa648'), emissive_strength=1.0)
    if alpha < 1:
        next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Alpha'].default_value = alpha
        if hasattr(m, 'surface_render_method'): m.surface_render_method = 'BLENDED'
    return m

# ───────────── Constructor ─────────────
class Kit:
    """mats: {nombre: material}. uv: {nombre: repeticiones por metro}. grain: materiales con veta a lo largo de la pieza."""
    def __init__(self, name, mats, uv=None, grain=(), tints=None, scale=1.0):
        """tints: {nombre: (material base, '#color')}: colores por vértice sobre un material común (menos llamadas de dibujo)."""
        self.name, self.mats, self.uvs, self.grain = name, mats, uv or {}, set(grain)
        self.slots = list(mats); self.tints = tints or {}; self.ws = scale      # ws: metros del mundo por unidad local (para el nivel de detalle automático)
        self.vt, self.vr, self.vn, self.vb = [], [], [], []       # por vértice: tinte, azar de la pieza, nombre, cara grande
        self.v, self.f, self.uv, self.n, self.m = [], [], [], [], []
        self.M = Matrix.Scale(scale, 4)

    @contextmanager
    def at(self, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=(1, 1, 1)):
        """Sistema de coordenadas local. Escala negativa = espejo."""
        old = self.M
        self.M = old @ Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz)).to_matrix().to_4x4() @ Matrix.Diagonal((*s, 1))
        try: yield self
        finally: self.M = old

    def tris(self): return sum(len(f) - 2 for f in self.f)

    def emit(self, verts, faces, uvs, norms, mat):
        """uvs y norms: por esquina de cara."""
        M = self.M; N3 = M.to_3x3().inverted_safe().transposed(); flip = M.determinant() < 0
        b = len(self.v); self.v += [M @ V(p) for p in verts]; base, tint = self.tints.get(mat, (mat, None)); mi = self.slots.index(base)
        k = len(verts); self.vt += [hexc(tint) if tint else (1.0, 1.0, 1.0)] * k; self.vr += [random.random()] * k; self.vn += [mat] * k
        for f, u, n in zip(faces, uvs, norms):
            f = [i + b for i in f]; n = [(N3 @ V(q)).normalized() for q in n]; u = list(u)
            if flip: f.reverse(); n.reverse(); u.reverse()
            self.f.append(f); self.uv.append(u); self.n.append(n); self.m.append(mi)

    # --- cajas
    def box(self, x, y, z, sx, sy, sz, mat, rot=(0, 0, 0), bevel=0.01, uv=None, off=None, grain=None, hide=None):
        """Caja biselada: 24 vértices, normales de cara en el bisel (parece redondeado) = 44 triángulos; 12 sin bisel.
        hide=(eje, signo): no genera la cara empotrada ni sus biseles."""
        k = uv or self.uvs.get(mat, 1.0); o = off or (random.random(), random.random())
        if max(sx, sy, sz) * self.ws < .105 or min(sx, sy, sz) * self.ws < .0165: bevel = 0        # demasiado pequeña para que se vea el bisel
        h = (sx / 2, sy / 2, sz / 2); c = min(bevel, min(h) * 0.6)
        g = grain if grain is not None else (max(range(3), key=lambda i: h[i]) if mat in self.grain else None)
        R = Matrix.Translation((x, y, z)) @ Euler(rot).to_matrix().to_4x4()
        verts, idx, vn = [], {}, []
        for ax in range(3):
            for sg in (-1, 1):
                for a in (-1, 1):
                    for b in (-1, 1):
                        p = [0, 0, 0]; i, j = (ax + 1) % 3, (ax + 2) % 3
                        p[ax] = sg * h[ax]; p[i] = a * (h[i] - c); p[j] = b * (h[j] - c)
                        idx[(ax, sg, a, b)] = len(verts); verts.append(V(p)); n = [0, 0, 0]; n[ax] = sg; vn.append(V(n))
        def corner(ax, s3):       # vértice de la cara `ax` en la esquina de signos s3
            return idx[(ax, s3[ax], s3[(ax + 1) % 3], s3[(ax + 2) % 3])]
        faces, dom = [], []
        for ax in range(3):
            for sg in (-1, 1):
                q = [idx[(ax, sg, a, b)] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                faces.append(q if sg > 0 else q[::-1]); dom.append(ax)
        if c > 1e-5:
            for ax in range(3):       # aristas paralelas a ax
                i, j = (ax + 1) % 3, (ax + 2) % 3
                for a in (-1, 1):
                    for b in (-1, 1):
                        s0 = [0, 0, 0]; s0[ax] = -1; s0[i] = a; s0[j] = b; s1 = list(s0); s1[ax] = 1
                        q = [corner(i, s0), corner(i, s1), corner(j, s1), corner(j, s0)]
                        faces.append(q); dom.append(i)
            for sx_ in (-1, 1):
                for sy_ in (-1, 1):
                    for sz_ in (-1, 1): faces.append([corner(a, (sx_, sy_, sz_)) for a in range(3)]); dom.append(1)
        out_f, uvs, ns = [], [], []
        for f, ax in zip(faces, dom):
            if hide and any(verts[i][hide[0]] * hide[1] > h[hide[0]] - 1e-7 for i in f): continue
            nn = (verts[f[1]] - verts[f[0]]).cross(verts[f[2]] - verts[f[0]])
            if nn.dot(sum((verts[i] for i in f), V((0, 0, 0)))) < 0: f = f[::-1]
            i, j = [q for q in range(3) if q != ax]
            if g is not None: vi = g if g != ax else j; ui = i if vi == j else j
            else: vi = 1 if ax != 1 else 2; ui = 0 if ax != 0 else 2
            out_f.append(f); uvs.append([(verts[q][ui] * k + o[0], verts[q][vi] * k + o[1]) for q in f]); ns.append([R.to_3x3() @ vn[q] for q in f])
        self.emit([R @ p for p in verts], out_f, uvs, ns, mat)

    # --- superficies de revolución
    def lathe(self, prof, mat, segs=16, axis='Y', at=(0, 0, 0), crease=38, uv=None, arc=(0, 2 * math.pi), rot=(0, 0, 0), swap=False, planar=False):
        """prof = [(radio, altura)] recorrido con el exterior a la derecha del avance (de abajo arriba = cara exterior)."""
        k = uv or self.uvs.get(mat, 1.0); P = [V((r, h)) for r, h in prof]
        if segs > 6: segs = min(segs, max(6, int(7 + 95 * max(r for r, _ in prof) * self.ws)))
        P = [p for i, p in enumerate(P) if i == 0 or (p - P[i - 1]).length > 1e-6]
        A = {'Y': Matrix.Identity(3), 'X': Matrix(((0, 1, 0), (-1, 0, 0), (0, 0, 1))), 'Z': Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))}[axis]
        T = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ A.to_4x4(); T3 = T.to_3x3()
        full = abs(arc[1] - arc[0] - 2 * math.pi) < 1e-6; cols = segs if full else segs + 1
        ang = [arc[0] + (arc[1] - arc[0]) * i / segs for i in range(segs + 1)]
        sn = []
        for a, b in zip(P, P[1:]): d = (b - a).normalized(); sn.append(V((d.y, -d.x)))
        cc = math.cos(math.radians(crease)); n = len(sn); closed = (P[0] - P[-1]).length < 1e-6
        def nrm(i, end):            # normal del segmento i en su extremo
            j = i + 1 if end else i - 1
            if closed: j %= n
            return (sn[i] + sn[j]).normalized() if 0 <= j < n and sn[i].dot(sn[j]) > cc else sn[i]
        verts = [T @ V((p.x * math.cos(a), p.y, -p.x * math.sin(a))) for p in P for a in ang[:cols]]
        L = [0]
        for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
        rm = max(p.x for p in P); ou, ov = random.random(), random.random()
        faces, uvs, ns = [], [], []
        w = lambda q, a: T3 @ V((q.x * math.cos(a), q.y, -q.x * math.sin(a)))
        for i in range(n):
            a0, a1 = nrm(i, False), nrm(i, True)
            for s in range(segs):
                t = (s + 1) % cols; u0, u1 = ang[s] * rm * k + ou, ang[s + 1] * rm * k + ou; v0, v1 = L[i] * k + ov, L[i + 1] * k + ov
                q = [(i * cols + s, (u0, v0), w(a0, ang[s])), (i * cols + t, (u1, v0), w(a0, ang[s + 1])),
                     ((i + 1) * cols + t, (u1, v1), w(a1, ang[s + 1])), ((i + 1) * cols + s, (u0, v1), w(a1, ang[s]))]
                if P[i].x < 1e-6: q.pop(1)
                elif P[i + 1].x < 1e-6: q.pop(2)
                faces.append([c[0] for c in q]); uvs.append([c[1] for c in q]); ns.append([c[2] for c in q])
        if planar: Q = [T.inverted() @ V(p) for p in verts]; uvs = [[(Q[i].z * k + ou, (-Q[i].x if axis == 'X' else Q[i].x) * k + ov) for i in f] for f in faces]      # proyección frontal, sin dibujo radial
        if swap: uvs = [[(c, a) for a, c in q] for q in uvs]        # V alrededor: chorretones que bajan por los costados
        self.emit(verts, faces, uvs, ns, mat)

    def cyl(self, x, y, z, r, L, mat, axis='Y', segs=16, bevel=0.0, r2=None, rot=(0, 0, 0), caps=True, uv=None):
        r2 = r if r2 is None else r2; h = L / 2; b = min(bevel, r * .5, L * .4)
        p = [(r, -h + b), (r2, h - b)] if b else [(r, -h), (r2, h)]
        if caps: p = [(0, -h)] + ([(r - b, -h)] if b else []) + p + ([(r2 - b, h)] if b else []) + [(0, h)]
        self.lathe(p, mat, segs, axis, (x, y, z), uv=uv, rot=rot, crease=50 if b else 30)

    def ring(self, x, y, z, R, r, mat, axis='Y', segs=24, sides=8, rot=(0, 0, 0)):
        if r * self.ws < .012: sides = min(sides, 5)
        self.lathe([(R + r * math.cos(a), r * math.sin(a)) for a in (2 * math.pi * i / sides for i in range(sides + 1))], mat, segs, axis, (x, y, z), crease=80, rot=rot)

    def ball(self, x, y, z, r, mat, segs=12, rings=6, sy=1.0):
        self.lathe([(r * math.sin(math.pi * i / rings), -r * sy * math.cos(math.pi * i / rings)) for i in range(rings + 1)], mat, segs, 'Y', (x, y, z), crease=80)

    # --- tubos
    def tube(self, pts, r, mat, segs=8, smooth=0, caps=True, closed=False, uv=None):
        """Tubo por una polilínea. smooth = subdivisiones Catmull-Rom por tramo. r puede ser lista (cónico)."""
        k = uv or self.uvs.get(mat, 1.0); p = [V(q) for q in pts]
        rr = list(r) if isinstance(r, (list, tuple)) else [r] * len(p); w = max(rr) * self.ws; segs = min(segs, 4 if w < .0065 else 5 if w < .012 else 6 if w < .02 else 8 if w < .03 else 12)
        if smooth and w < .03: smooth = max(1, round(smooth * .7))
        if smooth:
            o, ro = [], []
            for i in range(len(p) - (0 if closed else 1)):
                g = (lambda j: p[j % len(p)]) if closed else (lambda j: p[max(0, min(len(p) - 1, j))])
                a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
                for s in range(smooth):
                    t = s / smooth
                    o.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)); ro.append(rr[i] + (rr[(i + 1) % len(rr)] - rr[i]) * t)
            if not closed: o.append(p[-1]); ro.append(rr[-1])
            p, rr = o, ro
        n = len(p); tan = []
        for i in range(n):
            a = p[(i - 1) % n] if closed or i else p[0]; b = p[(i + 1) % n] if closed or i < n - 1 else p[-1]; tan.append((b - a).normalized())
        ref = V((0, 1, 0)) if abs(tan[0].y) < .9 else V((1, 0, 0)); u = tan[0].cross(ref).normalized()
        verts, nn, L = [], [], [0]
        for i in range(n):
            if i: u = (tan[i - 1].rotation_difference(tan[i]) @ u).normalized(); L.append(L[-1] + (p[i] - p[i - 1]).length)
            w = tan[i].cross(u)
            for s in range(segs):
                a = 2 * math.pi * s / segs; d = u * math.cos(a) + w * math.sin(a); verts.append(p[i] + d * rr[i]); nn.append(d)
        faces, uvs, ns = [], [], []; circ = 2 * math.pi * max(rr)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n; l1 = L[i + 1] if i + 1 < n else L[i] + (p[0] - p[i]).length
            for s in range(segs):
                t = (s + 1) % segs; q = [i * segs + s, i * segs + t, j * segs + t, j * segs + s]
                faces.append(q); ns.append([nn[c] for c in q])
                uvs.append([(s / segs * circ * k, L[i] * k), ((s + 1) / segs * circ * k, L[i] * k), ((s + 1) / segs * circ * k, l1 * k), (s / segs * circ * k, l1 * k)])
        if caps and not closed:
            for i, sg in ((0, -1), (n - 1, 1)):
                q = [i * segs + s for s in range(segs)]; q = q if sg > 0 else q[::-1]
                faces.append(q); ns.append([tan[i] * sg] * segs); uvs.append([(verts[c].x * k, verts[c].z * k) for c in q])
        self.emit(verts, faces, uvs, ns, mat)

    # --- prismas (contorno en XY, grosor en Z)
    def prism(self, poly, depth, mat, holes=(), bevel=0.0, z0=0.0, uv=None, smooth=35, back=True, off=None, swap=False, sides=True):
        """Extruye un contorno XY de z0 a z0+depth (cara vista en +Z), con agujeros y bisel frontal opcional."""
        k = uv or self.uvs.get(mat, 1.0); o = off or (random.random(), random.random())
        U = (lambda x, y: (y * k + o[0], x * k + o[1])) if swap else (lambda x, y: (x * k + o[0], y * k + o[1]))
        area = lambda q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))
        loops = []
        for i, q in enumerate([list(poly)] + [list(h) for h in holes]):
            if (area(q) > 0) != (i == 0): q.reverse()
            loops.append([V((a[0], a[1])) for a in q])
        verts, faces, uvs, ns = [], [], [], []; z1 = z0 + depth; insets = []
        cs = math.cos(math.radians(smooth))
        for q in loops:
            m = len(q); en = []
            for i in range(m): d = (q[(i + 1) % m] - q[i]).normalized(); en.append(V((d.y, -d.x)))
            ins = []
            for i in range(m):
                a, b = en[i - 1], en[i]; s = (a + b); s = s.normalized() if s.length > 1e-4 else b
                ins.append(q[i] - s * (bevel / max(.35, s.dot(b))))
            insets.append(ins)
            if not sides: continue
            lv = 0
            for i in range(m):
                j = (i + 1) % m; n0 = (en[i - 1] + en[i]).normalized() if en[i - 1].dot(en[i]) > cs else en[i]; n1 = (en[i] + en[j]).normalized() if en[j].dot(en[i]) > cs else en[i]
                n0, n1 = V((*n0, 0)), V((*n1, 0)); l = (q[j] - q[i]).length; b = len(verts); zt = z1 - bevel
                verts += [V((*q[i], z0)), V((*q[j], z0)), V((*q[j], zt)), V((*q[i], zt))]
                faces.append([b, b + 1, b + 2, b + 3]); ns.append([n0, n1, n1, n0])
                sw = (lambda a, c: (c * k + o[0], a * k + o[1])) if not swap else (lambda a, c: (a * k + o[0], c * k + o[1]))
                uvs.append([sw(lv, z0), sw(lv + l, z0), sw(lv + l, zt), sw(lv, zt)]); lv += l
                if bevel:
                    b = len(verts); verts += [V((*q[i], zt)), V((*q[j], zt)), V((*ins[j], z1)), V((*ins[i], z1))]
                    f = V((0, 0, 1)); faces.append([b, b + 1, b + 2, b + 3]); ns.append([n0, n1, f, f]); uvs.append([U(*q[i]), U(*q[j]), U(*ins[j]), U(*ins[i])])
        def cap(ls, z, sg):
            b = len(verts); flat = [p for l in ls for p in l]; verts.extend(V((p.x, p.y, z)) for p in flat)
            tr = [list(range(len(flat)))] if len(ls) == 1 and len(flat) == 4 else tessellate_polygon([[V((p.x, p.y, 0)) for p in l] for l in ls])
            for t in tr:
                t = list(t)
                ar = sum(flat[t[i]].x * flat[t[(i + 1) % len(t)]].y - flat[t[(i + 1) % len(t)]].x * flat[t[i]].y for i in range(len(t)))
                if abs(ar) < 1e-10: continue
                if (ar > 0) != (sg > 0): t.reverse()
                faces.append([b + i for i in t]); ns.append([V((0, 0, sg))] * len(t)); uvs.append([U(flat[i].x, flat[i].y) for i in t])
        cap(insets if bevel else loops, z1, 1)
        if back: cap(loops, z0, -1)
        self.emit(verts, faces, uvs, ns, mat)

    # --- detalles
    def rivet(self, x, y, z, r, mat, n='z', segs=6):
        rot = {'z': (math.pi / 2, 0, 0), '-z': (-math.pi / 2, 0, 0), 'x': (0, 0, -math.pi / 2), '-x': (0, 0, math.pi / 2), 'y': (0, 0, 0), '-y': (math.pi, 0, 0)}[n] if isinstance(n, str) else n
        q = Matrix.Translation((x, y, z)) @ Euler(rot).to_matrix().to_4x4(); v = [q @ V((r * math.cos(2 * math.pi * i / segs), 0, -r * math.sin(2 * math.pi * i / segs))) for i in range(segs)] + [q @ V((0, r * .72, 0))]
        q3 = q.to_3x3(); up = q3 @ V((0, 1, 0)); n = [(q3 @ V((math.cos(2 * math.pi * i / segs), .45, -math.sin(2 * math.pi * i / segs)))).normalized() for i in range(segs)]; k = self.uvs.get(mat, 1.0); o = (random.random(), random.random())
        self.emit(v, [[i, (i + 1) % segs, segs] for i in range(segs)], [[(o[0], o[1]), (o[0] + r * k, o[1]), (o[0], o[1] + r * k)]] * segs, [[n[i], n[(i + 1) % segs], up] for i in range(segs)], mat)       # cono con normales de cúpula: 5 triángulos

    def bolt(self, x, y, z, r, mat, n='z', h=None):
        """Tuerca hexagonal."""
        rot = {'z': (math.pi / 2, 0, 0), '-z': (-math.pi / 2, 0, 0), 'x': (0, 0, -math.pi / 2), '-x': (0, 0, math.pi / 2), 'y': (0, 0, 0)}[n]; h = h or r * .9
        self.lathe([(r, 0), (r, h), (0, h * 1.3)], mat, 6, 'Y', (x, y, z), crease=10, rot=rot)

    def handwheel(self, x, y, z, R, mat, axis='Z', spokes=4, r=None):
        r = r or R * .11
        self.ring(x, y, z, R, r, mat, axis, segs=18, sides=6)
        for i in range(spokes):
            a = 2 * math.pi * i / spokes + .4; c, s = math.cos(a) * R, math.sin(a) * R
            e = {'Z': (x + c, y + s, z), 'Y': (x + c, y, z + s), 'X': (x, y + c, z + s)}[axis]
            self.tube([(x, y, z), e], r * .7, mat, 5, caps=False)
        self.cyl(x, y, z, r * 2, r * 3, mat, axis, 8)

    def text(self, s, size, depth, mat, font=SERIF, res=3, align='CENTER', width=None):
        """Texto en relieve en el plano XY local, centrado en el origen, cara hacia +Z."""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.resolution_u = res; cu.align_x = align; cu.align_y = 'CENTER'
        if os.path.exists(font): cu.font = bpy.data.fonts.load(font, check_existing=True)
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        vs = [v.co.copy() for v in me.vertices]; fs = [list(p.vertices) for p in me.polygons]
        ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        if align == 'CENTER':         # centrado real por contorno (en vertical solo números o textos muy cortos)
            mx = (max(v.x for v in vs) + min(v.x for v in vs)) / 2; my = (max(v.y for v in vs) + min(v.y for v in vs)) / 2 if len(s) <= 2 else 0
            for v in vs: v.x -= mx; v.y -= my
        sx = 1.0
        if width:
            w = max(v.x for v in vs) - min(v.x for v in vs); sx = min(1.0, width / w)
        k = self.uvs.get(mat, 1.0); edges = {}
        for f in fs:
            for a, b in zip(f, f[1:] + f[:1]): edges[(a, b)] = edges.get((a, b), 0) + 1
        P = [V((v.x * sx, v.y * sx, depth)) for v in vs]; Q = [V((v.x * sx, v.y * sx, 0)) for v in vs]; n = len(P)
        faces, ns = [], []
        for f in fs:
            if (P[f[1]] - P[f[0]]).cross(P[f[2]] - P[f[0]]).z < 0: f = f[::-1]
            faces.append(f); ns.append([V((0, 0, 1))] * len(f))
        for f in list(faces):
            for a, b in zip(f, f[1:] + f[:1]):
                if (b, a) not in edges or (a, b) not in edges and (b, a) not in edges:
                    d = P[b] - P[a]; nn = V((d.y, -d.x, 0)); nn = nn.normalized() if nn.length else V((0, 0, 1))
                    if edges.get((a, b), 0) + edges.get((b, a), 0) == 1: faces.append([a + n, b + n, b, a]); ns.append([nn] * 4)
        A = P + Q; self.emit(A, faces, [[(A[i].x * k, A[i].y * k) for i in f] for f in faces], ns, mat)

    def loft(self, secs, mat, closed=False, center=None, swap=False, uv=None, crease=40):
        """Piel entre secciones (listas de puntos con el mismo número). Exterior = lado opuesto a `center(i)`."""
        k = uv or self.uvs.get(mat, 1.0); P = [[V(q) for q in s] for s in secs]; m, n = len(P), len(P[0]); nj = n if closed else n - 1
        ctr = [V(center(i)) if center else sum(P[i], V((0, 0, 0))) / n for i in range(m)]; fn = {}
        for i in range(m - 1):
            for j in range(nj):
                a, b, c, d = P[i][j], P[i][(j + 1) % n], P[i + 1][(j + 1) % n], P[i + 1][j]; q = (c - a).cross(d - b)
                q = q.normalized() if q.length > 1e-9 else V((0, 0, 0)); o = (a + b + c + d) / 4 - (ctr[i] + ctr[i + 1]) / 2; fn[(i, j)] = q if q.dot(o) >= 0 else -q
        cc = math.cos(math.radians(crease))
        def nv(i, j, f):
            t = V((0, 0, 0))
            for a in (i - 1, i):
                for b in (j - 1, j):
                    g = fn.get((a, b % n if closed else b))
                    if g is not None and g.dot(f) > cc: t += g
            return t.normalized() if t.length > 1e-6 else f
        U = [[0] for _ in range(m)]
        for i in range(m):
            for j in range(nj): U[i].append(U[i][-1] + (P[i][(j + 1) % n] - P[i][j]).length)
        W = [0]
        for i in range(m - 1): W.append(W[-1] + max((P[i + 1][j] - P[i][j]).length for j in range(n)))
        vs = [p for s in P for p in s]; F, T, NN = [], [], []; o = random.random()
        for (i, j), f in fn.items():
            q = [(i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j)]
            pts = [P[a][b % n] for a, b in q]
            if (pts[2] - pts[0]).cross(pts[3] - pts[1]).dot(f) < 0: q.reverse()
            F.append([a * n + b % n for a, b in q]); NN.append([nv(a, b % n if closed else b, f) for a, b in q])
            T.append([(W[a] * k + o, U[a][b] * k) if swap else (U[a][b] * k + o, W[a] * k) for a, b in q])
        self.emit(vs, F, T, NN, mat)

    def patch(self, cell, c, u, v, lift=.005, flip=False):
        """Calca plana de suciedad: celda del atlas, centro, semiejes u (derecha) y v (arriba)."""
        c, u, v = V(c), V(u), V(v); n = u.cross(v).normalized(); c = c + n * lift
        a, b = (cell % 4) / 4, 1 - (cell // 4) / 2; e = .004; q = [(a + e, b - .5 + e), (a + .25 - e, b - .5 + e), (a + .25 - e, b - e), (a + e, b - e)]
        if flip: q = [q[1], q[0], q[3], q[2]]
        self.emit([c - u - v, c + u - v, c + u + v, c - u + v], [[0, 1, 2, 3]], [q], [[n] * 4], 'decal')

    def wrap(self, cell, x0, x1, cy, R, a0, a1, side=1, segs=6, lift=.006, flip=False):
        """Calca sobre un cilindro de eje X (centro y=cy, z=0), de a0 (arriba) a a1 grados desde la vertical, lado ±Z."""
        a, b = (cell % 4) / 4, 1 - (cell // 4) / 2; e = .004; P, F, T, NN = [], [], [], []
        for i in range(segs + 1):
            t = math.radians(a0 + (a1 - a0) * i / segs); n = V((0, math.cos(t), side * math.sin(t)))
            for x in (x0, x1): P.append(V((x, cy, 0)) + n * (R + lift)); NN.append(n)
        for i in range(segs):
            q = [2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2]
            if (P[q[1]] - P[q[0]]).cross(P[q[2]] - P[q[0]]).dot(NN[q[0]]) < 0: q.reverse()
            F.append(q); T.append([(a + e + (.25 - 2 * e) * ((j % 2) ^ flip), b - e - (.5 - 2 * e) * (j // 2) / segs) for j in q])
        self.emit(P, F, T, [[NN[j] for j in q] for q in F], 'decal')

    def refine(self, T=.5, Amin=.02, slim=.12):
        """Subdivide las caras grandes (aristas > T) para que el desgaste por vértice tenga dónde apoyarse."""
        mid = {}; out = [[], [], [], []]
        for f, u, n, m in zip(self.f, self.uv, self.n, self.m):
            P = [self.v[i] for i in f]; L = max((a - b).length for a, b in zip(P, P[1:] + P[:1])); A = sum(((P[i] - P[0]).cross(P[i + 1] - P[0]) for i in range(1, len(P) - 1)), V((0, 0, 0))).length / 2
            if L <= T or A < Amin * 2 or A / L < slim:
                for o, x in zip(out, (f, u, n, m)): o.append(x)
                continue
            st = [([f[0], f[i], f[i + 1]], [u[0], u[i], u[i + 1]], [n[0], n[i], n[i + 1]]) for i in range(1, len(f) - 1)]
            while st:
                t, tu, tn = st.pop(); e = [(self.v[t[i]] - self.v[t[(i + 1) % 3]]).length for i in range(3)]; i = max(range(3), key=lambda q: e[q])
                if e[i] <= T:
                    for o, x in zip(out, (t, tu, tn, m)): o.append(x)
                    continue
                j, k = (i + 1) % 3, (i + 2) % 3; key = (min(t[i], t[j]), max(t[i], t[j]))
                if key not in mid:
                    mid[key] = len(self.v); self.v.append((self.v[t[i]] + self.v[t[j]]) / 2)
                    for L_ in (self.vt, self.vr, self.vn): L_.append(L_[t[i]])
                c = mid[key]; cu = tuple((a + b) / 2 for a, b in zip(tu[i], tu[j])); cn = (tn[i] + tn[j]).normalized() if (tn[i] + tn[j]).length > 1e-6 else tn[i]
                st += [([t[i], c, t[k]], [tu[i], cu, tu[k]], [tn[i], cn, tn[k]]), ([c, t[j], t[k]], [cu, tu[j], tu[k]], [cn, tn[j], tn[k]])]
        self.f, self.uv, self.n, self.m = out

    # --- a objeto de Blender
    def to_object(self, origin=(0, 0, 0)):
        o = V(origin); me = bpy.data.meshes.new(self.name)
        me.from_pydata([C3 @ (p - o) for p in self.v], [], self.f)
        used = sorted(set(self.m)); remap = {a: i for i, a in enumerate(used)}
        for a in used: me.materials.append(self.mats[self.slots[a]])
        me.polygons.foreach_set('material_index', [remap[a] for a in self.m]); me.polygons.foreach_set('use_smooth', [True] * len(self.f))
        me.uv_layers.new(name='UV0'); me.uv_layers.new(name='UV1')
        me.uv_layers['UV0'].data.foreach_set('uv', [c for f in self.uv for u in f for c in u])
        me.update(); me.normals_split_custom_set([tuple(C3 @ n) for f in self.n for n in f])
        ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [c for t in self.vt for c in (*t, 1.0)]); me.color_attributes.active_color = ca
        ob = bpy.data.objects.new(self.name, me); ob.location = C3 @ o; bpy.context.scene.collection.objects.link(ob)
        return ob

# ───────────── AO en un solo mapa para varios objetos ─────────────
# Con miles de piezas pequeñas un atlas clásico deja islas de 2-3 píxeles. Aquí el mapa tiene dos zonas:
#  · superficies grandes: desplegadas y horneadas en la textura, con texels de sobra;
#  · piezas pequeñas: AO horneado por vértice y codificado en UV1.u sobre una rampa de grises (franja inferior del mapa).
STRIP = 0.03                                     # alto de la franja de la rampa (v)

def bake_atlas(passes, name, size=2048, samples=48, distance=1.0, big=(0.34, 0.03)):
    """passes = [(objetos a hornear, objetos ocultos)]. big = (arista mínima, área mínima) para ir a la textura. Devuelve la ruta del JPG."""
    import numpy as np
    from PIL import Image, ImageFilter
    vao = {}; sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = distance
    img = bpy.data.images.new(f'{name}_ao', size, size, alpha=False); img.colorspace_settings.name = 'Non-Color'; img.generated_color = (1, 1, 1, 1)
    all_obs = [o for obs, _ in passes for o in obs]
    def only(obs):
        bpy.ops.object.select_all(action='DESELECT')
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active = obs[0]
    # caras grandes → atlas
    for o in all_obs:
        me = o.data; me.uv_layers.active = me.uv_layers['UV1']; co = [v.co for v in me.vertices]
        me.polygons.foreach_set('select', [p.area > big[1] and max((co[a] - co[b]).length for a, b in p.edge_keys) > big[0] for p in me.polygons])
        me.edges.foreach_set('select', [False] * len(me.edges)); me.vertices.foreach_set('select', [False] * len(me.vertices))
        for p in me.polygons:
            if p.select:
                for v in p.vertices: me.vertices[v].select = True
    big_sets = [np.array([p.select for p in o.data.polygons]) for o in all_obs]
    print('caras grandes', [int(b.sum()) for b in big_sets], 'de', [len(b) for b in big_sets], flush=True)
    only(all_obs); sc.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=0.003, area_weight=0.3, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    loops = []
    for o, bs in zip(all_obs, big_sets):
        me = o.data; uv = np.empty(len(me.loops) * 2, np.float32); lay = me.uv_layers['UV1']; lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        tot = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', tot); lb = np.repeat(bs, tot); loops.append(lb)
        uv[lb, 1] = STRIP * 1.4 + uv[lb, 1] * (1 - STRIP * 1.4); uv[~lb] = (0.5, STRIP / 2); lay.data.foreach_set('uv', uv.ravel())
    mats = {m.name: m for o in all_obs for m in o.data.materials}
    for m in mats.values():
        nt = m.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; node.name = 'AO_IMG'; nt.nodes.active = node
    sc.render.bake.margin = 8
    for k, (obs, hidden) in enumerate(passes):
        for h in hidden: h.hide_render = True
        only(obs); sc.render.bake.target = 'IMAGE_TEXTURES'; sc.render.bake.use_clear = k == 0; bpy.ops.object.bake(type='AO')
        for o in obs:
            c = o.data.color_attributes.new('ao', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c
        sc.render.bake.target = 'VERTEX_COLORS'; only(obs); bpy.ops.object.bake(type='AO')
        for h in hidden: h.hide_render = False
    for o, lb in zip(all_obs, loops):
        me = o.data; c = np.empty(len(me.vertices) * 4, np.float32); me.color_attributes['ao'].data.foreach_get('color', c); c = c.reshape(-1, 4)[:, 0].copy()
        # vértices empotrados en otra pieza (AO ≈ 0): toman el valor de sus vecinos vistos, algo oscurecido
        ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = np.concatenate([ed.reshape(-1, 2), ed.reshape(-1, 2)[:, ::-1]])
        for _ in range(3):
            hid = c < .1; q = ed[hid[ed[:, 0]] & ~hid[ed[:, 1]]]; sm = np.bincount(q[:, 0], c[q[:, 1]], len(c)); ct = np.bincount(q[:, 0], minlength=len(c)); ok = ct > 0; c[ok] = .72 * sm[ok] / ct[ok]
        if o.name.startswith(('rod', 'wheel')): c = .42 + .58 * c           # piezas móviles: la oclusión solo vale para una postura, se suaviza
        vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); lay = me.uv_layers['UV1']; uv = np.empty(len(me.loops) * 2, np.float32); lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        uv[~lb, 0] = 0.02 + 0.96 * np.clip(c[vi[~lb]], 0, 1); lay.data.foreach_set('uv', uv.ravel()); me.color_attributes.remove(me.color_attributes['ao'])
        vao[o.name] = c; print(o.name, 'AO medio por vértice', round(float(c.mean()), 3), flush=True)
        me.uv_layers.active = me.uv_layers['UV0']; me.uv_layers['UV0'].active_render = True
    px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); g = px.reshape(size, size, 4)[..., 0]      # fila 0 = abajo
    g = np.asarray(Image.fromarray((np.clip(g, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 255
    g[:int(size * STRIP * 1.2)] = np.clip(((np.arange(size) + .5) / size - .02) / .96, 0, 1)[None, :]
    jpg = os.path.join(HERE, 'out', f'{name}_ao.jpg'); Image.fromarray(((0.16 + 0.84 * g[::-1]) * 255).astype(np.uint8)).save(jpg, quality=94)
    return jpg, vao

def weather(kit, ob, ao, fn):
    """Color final por vértice = tinte · fn(nombre, posición, normal, ao, azar de la pieza)."""
    n = [V((0, 1, 0))] * len(kit.v)
    for f, q in zip(kit.f, kit.n):
        for i, k in zip(f, q): n[i] = k
    out = []
    for i, p in enumerate(kit.v):
        m = fn(kit.vn[i], p, n[i], float(ao[i]) if ao is not None else .8, kit.vr[i]); out += [min(1.0, max(0.0, a * b)) for a, b in zip(kit.vt[i], m)] + [1.0]
    ob.data.color_attributes['Color'].data.foreach_set('color', out)

def noise(p, f=1.0, s=0): return _noise.noise(V((p[0] * f + s * 7.3, p[1] * f + s * 3.1, p[2] * f - s * 5.7))) * .5 + .5

def decal_material(name='dirt', tex='rail_decals.png'):
    """Calcas de suciedad: mezcla alfa, mate."""
    m = pbr_material(name, os.path.join(TEX, tex), alpha_clip=True); next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Roughness'].default_value = .92
    if hasattr(m, 'surface_render_method'): m.surface_render_method = 'BLENDED'
    return m

def export_with_ao(path, objects, ao_jpg, skip=('window_glow', 'dirt')):
    """Exporta y añade el AO al .glb como UNA textura común (el exportador la repetiría dentro del mapa ORM de cada material)."""
    import json, struct
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True, export_yup=True,
                              export_image_format='AUTO', export_materials='EXPORT', export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    print('exportado', path, round(os.path.getsize(path) / 1e6, 2), 'MB')
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
    bn += b'\0' * (-len(bn) % 4); ao = open(ao_jpg, 'rb').read() if ao_jpg else b''
    if ao:
        j['bufferViews'].append({'buffer': 0, 'byteOffset': len(bn), 'byteLength': len(ao)}); bn += ao; bn += b'\0' * (-len(bn) % 4)
        j.setdefault('images', []).append({'name': 'ao', 'mimeType': 'image/jpeg', 'bufferView': len(j['bufferViews']) - 1})
        j.setdefault('textures', []).append({'source': len(j['images']) - 1})
        for m in j['materials']:
            if m['name'] not in skip: m['occlusionTexture'] = {'index': len(j['textures']) - 1, 'texCoord': 1}
            if m['name'] == 'dirt': m['alphaMode'] = 'BLEND'; m['doubleSided'] = False
    # La cuantización de gltf-transform altera la matriz del nodo que lleva la malla. En ruedas y bielas la malla
    # pasa a un hijo, para que wheel_* y rod_* conserven su origen exacto en el eje.
    for i, nd in enumerate(list(j['nodes'])):
        if nd.get('name', '').startswith(('wheel_', 'rod_')) and 'mesh' in nd:
            j['nodes'].append({'name': nd['name'].replace('_', '-') + '-mesh', 'mesh': nd.pop('mesh')}); nd['children'] = [len(j['nodes']) - 1]
    j['buffers'][0]['byteLength'] = len(bn); t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(t) + len(bn)) + struct.pack('<II', len(t), 0x4E4F534A) + t + struct.pack('<II', len(bn), 0x004E4942) + bn)

def shot(path, cam, target, lens=35, size=(1280, 720), samples=40, sun=(0.45, 0.8, 0.75), energy=4.2, sky=(0.55, 0.7, 0.9), sky_k=0.9):
    """Render de revisión en ejes del juego."""
    sc = bpy.context.scene
    for o in [o for o in bpy.data.objects if o.type in ('CAMERA', 'LIGHT') and o.name.startswith('shot')]: bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: sc.cycles.use_denoising = False
    c = bpy.data.objects.new('shotcam', bpy.data.cameras.new('shotcam')); sc.collection.objects.link(c); c.location = C3 @ V(cam); c.data.lens = lens
    c.rotation_euler = (C3 @ (V(target) - V(cam))).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c
    s = bpy.data.objects.new('shotsun', bpy.data.lights.new('shotsun', 'SUN')); sc.collection.objects.link(s); s.data.energy = energy; s.data.angle = .02
    s.rotation_euler = (C3 @ -V(sun)).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('pw'); w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (*sky, 1); bg.inputs[1].default_value = sky_k; sc.world = w
    sc.view_settings.view_transform = 'AgX'
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
