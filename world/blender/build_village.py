"""Pueblo: cuatro casas distintas (entramado, piedra, molino, ladrillo) en un solo village.glb con atlas de AO."""
import sys, math, random
sys.path.insert(0, '/home/claude/assets')
from bl_common import *

random.seed(7)
reset()

MATS = [pbr_material(n, n) for n in ('stone', 'stone_chimney', 'planks', 'planks_dark', 'door', 'brick', 'plaster', 'rooftile', 'slate', 'shingles', 'log_side', 'log_end')]
MATS += [pbr_material('iron', color=hexc('#2a2a2a'), rough=0.45, metal=0.8),
         pbr_material('brass', color=hexc('#c8963c'), rough=0.3, metal=0.9),
         pbr_material('clay', color=hexc('#b9a98c'), rough=1.0),
         pbr_material('petal_pink', color=hexc('#f2688c'), rough=0.6),
         pbr_material('petal_yellow', color=hexc('#f7c93a'), rough=0.6),
         pbr_material('petal_white', color=hexc('#f4eee0'), rough=0.6),
         pbr_material('leaf', color=hexc('#3d7a2a'), rough=0.75),
         pbr_material('ivy', color=hexc('#4c8630'), rough=0.7),
         pbr_material('terracotta', color=hexc('#b05c38'), rough=0.9),
         pbr_material('paint_green', color=hexc('#3f6b52'), rough=0.65),
         pbr_material('paint_blue', color=hexc('#41657f'), rough=0.65),
         pbr_material('paint_white', color=hexc('#e9e3d4'), rough=0.7),
         pbr_material('canvas', color=hexc('#d8ccae'), rough=0.9),
         pbr_material('barn_red', color=hexc('#8c2f22'), rough=0.82),
         pbr_material('hay', color=hexc('#c9a640'), rough=1.0)]
(STONE, CHIM, PLK, DARK, DOOR, BRICK, PLASTER, TILE, SLATE, SHG, LOG, END, IRON, BRASS, CLAY, PINK, YEL, WHITE, LEAF, IVY, POT, GREEN, BLUE, PWHITE, CANVAS, BARN, HAY) = range(len(MATS))

class House:
    """Geometría en coordenadas de juego: x derecha, y arriba, z hacia el frente."""
    def __init__(self, name, ox):
        self.ox = ox; self.name = name
        self.B = Builder(name, MATS)
        self.G = Builder('glass_' + name, [glass])
    def P(self, x, y, z): return (x + self.ox, -z, y)
    def box(self, x, y, z, sx, sy, sz, mat, bevel=0.012, uvscale=0.6, rx=0, ry=0, rz=0, seg=1):
        # rx: cabeceo (eje x), ry: giro (eje vertical), rz: balanceo (eje z del juego)
        self.B.box(self.P(x, y, z), (sx, sz, sy), mat, uvscale=uvscale, rot=(rx, -rz, ry), bevel=bevel) if seg == 2 else self._box1(x, y, z, sx, sy, sz, mat, bevel, uvscale, (rx, -rz, ry))
    def _box1(self, x, y, z, sx, sy, sz, mat, bevel, uvscale, rot):
        b = self.B._temp(); bmesh.ops.create_cube(b, size=1.0)
        bmesh.ops.scale(b, vec=Vector((sx, sz, sy)), verts=b.verts)
        if bevel > 0: bmesh.ops.bevel(b, geom=list(b.edges), offset=min(bevel, min(sx, sy, sz) * 0.45), segments=1, affect='EDGES')
        bmesh.ops.transform(b, matrix=Matrix.Translation(Vector(self.P(x, y, z))) @ Euler(rot).to_matrix().to_4x4(), verts=b.verts)
        b.normal_update(); self.B._box_uv(b, uvscale, (random.random(), random.random())); self.B._merge(b, mat, False); b.free()
    def cyl(self, x, y, z, r, length, mat, axis='y', **kw):
        ax = {'x': 'X', 'y': 'Z', 'z': 'Y'}[axis]
        self.B.cylinder(self.P(x, y, z), r, length, mat, axis=ax, **kw)
    def blob(self, x, y, z, rx, ry, rz, mat, **kw):
        self.B.blob(self.P(x, y, z), (rx, rz, ry), mat, **kw)
    def poly(self, pts, mat, uvscale=0.6):
        """Cara plana por una lista de puntos (x, y, z)."""
        vs = [self.B.bm.verts.new(self.P(*p)) for p in pts]
        f = self.B.bm.faces.new(vs); f.material_index = mat; f.normal_update()
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            c = l.vert.co
            u, v = (c.y, c.z) if ax == 0 else ((c.x, c.z) if ax == 1 else (c.x, c.y))
            l[self.B.uv0].uv = (u * uvscale, v * uvscale)
    def beam(self, p0, p1, w, d, mat=None):
        """Viga entre dos puntos de un mismo plano x-y (fachada frontal/trasera)."""
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        self.box((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, p0[2], math.hypot(dx, dy), w, d, DARK if mat is None else mat, rz=math.atan2(dy, dx), uvscale=1.0)

    # --- coordenadas de fachada: u a lo largo, d hacia fuera
    def face(self, f, W, D, u, d):
        if f == 'front': return (u, D / 2 + d), False
        if f == 'back': return (-u, -D / 2 - d), False
        if f == 'left': return (-W / 2 - d, u), True
        return (W / 2 + d, -u), True
    def fbox(self, f, W, D, u, y, d, su, sy, sd, mat, **kw):
        (x, z), side = self.face(f, W, D, u, d)
        self.box(x, y, z, sd if side else su, sy, su if side else sd, mat, **kw)
    def fblob(self, f, W, D, u, y, d, ru, ry, rd, mat, **kw):
        (x, z), side = self.face(f, W, D, u, d)
        self.blob(x, y, z, rd if side else ru, ry, ru if side else rd, mat, **kw)

    def window(self, f, W, D, u, y, w=1.0, h=1.1, shutters=None, planter=False, frame=DARK, out=0.0, arch=False):
        fb = lambda du, dy, d, su, sy, sd, m, **kw: self.fbox(f, W, D, u + du, y + dy, d + out, su, sy, sd, m, **kw)
        (x, z), side = self.face(f, W, D, u, 0.03 + out)
        self.G.box(self.P(x, y, z), ((0.04, w, h) if side else (w, 0.04, h)), 0, bevel=0)
        for s in (-1, 1): fb(s * (w / 2 + 0.05), 0, 0.07, 0.1, h + 0.16, 0.16, frame)
        fb(0, h / 2 + 0.07, 0.09, w + 0.32, 0.13, 0.2, frame, bevel=0.02)
        fb(0, -h / 2 - 0.06, 0.12, w + 0.34, 0.09, 0.28, STONE if frame == PWHITE else PLK, bevel=0.02, uvscale=0.9)
        for k in (-1, 1): fb(k * w / 6, 0, 0.065, 0.035, h, 0.035, frame, bevel=0.005)
        for k in (-1, 0, 1): fb(0, k * h / 4, 0.065, w, 0.03, 0.035, frame, bevel=0.005)
        fb(0, 0, 0.075, 0.06, h, 0.045, frame, bevel=0.006)
        fb(0, h / 2 + 0.17, 0.11, w + 0.44, 0.05, 0.24, frame, bevel=0.01)       # goterón
        if shutters is not None:
            for s in (-1, 1):
                x0 = s * (w / 2 + 0.1 + w / 4)
                for k in range(4): fb(x0 + (k - 1.5) * w / 8, 0, 0.11, w / 8 - 0.008, h + 0.02, 0.045, shutters, bevel=0.006, uvscale=0.8)
                for dy in (-h * 0.34, h * 0.34):
                    fb(x0, dy, 0.145, w / 2, 0.07, 0.025, shutters, bevel=0.005)
                    fb(x0 - s * w * 0.12, dy, 0.163, w * 0.26, 0.03, 0.012, IRON, bevel=0.003)
        if planter:
            py = -h / 2 - 0.25
            fb(0, py, 0.24, w + 0.05, 0.2, 0.22, PLK, bevel=0.015, uvscale=1.0)
            for s in (-1, 1): fb(s * w * 0.35, py - 0.14, 0.14, 0.04, 0.12, 0.2, IRON, bevel=0.004)
            self.flowers(f, W, D, u, y + py + 0.12, 0.24 + out, w)
    def flowers(self, f, W, D, u, y, d, w):
        for i in range(int(w * 30)):
            self.fblob(f, W, D, u + random.uniform(-w / 2, w / 2), y + random.uniform(0, .07), d + random.uniform(-.09, .09), 0.065, 0.032, 0.05, LEAF, noise=0.3, subdiv=1, seed=i, rot=(random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(0, 3)))
        for i in range(int(w * 12)):
            uu = u + random.uniform(-w / 2 + .05, w / 2 - .05); dd = d + random.uniform(-.07, .1); yy = y + 0.07 + random.uniform(0, .08)
            m = (PINK, YEL, WHITE)[i % 3]
            for k in range(5):
                a = k * 1.2566
                self.fblob(f, W, D, uu + math.cos(a) * .03, yy, dd + math.sin(a) * .03, 0.028, 0.012, 0.028, m, noise=0, subdiv=1)
            self.fblob(f, W, D, uu, yy + .01, dd, 0.016, 0.014, 0.016, YEL, noise=0, subdiv=1)

    def door(self, f, W, D, u, base, w=1.15, h=2.2, mat=DOOR, frame=DARK, arch=False, out=0.0):
        fb = lambda du, dy, d, su, sy, sd, m, **kw: self.fbox(f, W, D, u + du, base + dy, d + out, su, sy, sd, m, **kw)
        for k in range(6): fb(-w / 2 + (k + 0.5) * w / 6, h / 2, 0.04, w / 6 - 0.008, h, 0.08, mat, bevel=0.01, uvscale=0.55)
        for s in (-1, 1): fb(s * (w / 2 + 0.07), h / 2, 0.1, 0.14, h, 0.24, frame, uvscale=0.8)
        if arch:
            R = w / 2 + 0.07
            for k in range(11):
                a = math.pi * (k + 0.5) / 11
                (x, z), side = self.face(f, W, D, u + math.cos(a) * R, 0.1 + out)
                self.box(x, base + h + math.sin(a) * R * 0.62, z, 0.27, 0.2, 0.26, STONE, rz=a - math.pi / 2, bevel=0.025, uvscale=1.0)
            for k in range(7):
                uu = -w / 2 + (k + 0.5) * w / 7
                hh = math.sqrt(max(0, 1 - (uu / (w / 2)) ** 2)) * w * 0.29
                if hh > 0.03: fb(uu, h + hh / 2, 0.04, w / 7 - 0.006, hh, 0.07, mat, bevel=0.005)
        else:
            fb(0, h + 0.09, 0.12, w + 0.5, 0.18, 0.28, frame, bevel=0.025)
        for yy in (0.4, h - 0.45):
            fb(-0.06, yy, 0.095, w * 0.82, 0.07, 0.022, IRON, bevel=0.005)
            for k in range(6): self.fblob(f, W, D, u - w * 0.42 + k * w * 0.15, base + yy, 0.112 + out, 0.017, 0.017, 0.012, IRON, noise=0, subdiv=1)
        fb(w * 0.3, 1.05, 0.11, 0.07, 0.16, 0.02, IRON, bevel=0.005)
        self.fblob(f, W, D, u + w * 0.3, base + 1.08, 0.16 + out, 0.045, 0.045, 0.045, BRASS, noise=0, subdiv=2)
        fb(0, -0.07, 0.34, w + 0.6, 0.14, 0.6, STONE, uvscale=0.9, bevel=0.025)
        fb(0, -0.2, 0.62, w + 0.9, 0.12, 0.6, STONE, uvscale=0.9, bevel=0.025)

    def lamp(self, f, W, D, u, y, out=0.0):
        fb = lambda dy, d, su, sy, sd, m: self.fbox(f, W, D, u, y + dy, d + out, su, sy, sd, m, bevel=0.005)
        fb(0.22, 0.14, 0.04, 0.04, 0.32, IRON); fb(0.14, 0.04, 0.09, 0.24, 0.03, IRON)
        (x, z), side = self.face(f, W, D, u, 0.27 + out)
        self.G.box(self.P(x, y, z), (0.13, 0.13, 0.2), 0, bevel=0)
        for s in (-1, 1):
            for t in (-1, 1): self.box(x + s * 0.075, y, z + t * 0.075, 0.015, 0.22, 0.015, IRON, bevel=0)
        self.cyl(x, y + 0.16, z, 0.13, 0.09, IRON, segs=4, radius2=0.02)
        self.box(x, y - 0.12, z, 0.18, 0.025, 0.18, IRON, bevel=0.003)

    def stones(self, W, D, h, rows):
        """Zócalo de piedras sueltas alrededor de la planta."""
        self.box(0, h / 2 - 0.03, 0, W + 0.12, h - 0.02, D + 0.12, STONE, uvscale=0.5, bevel=0.02)
        for r in range(rows):
            y = (r + 0.5) * h / rows
            for f, L in (('front', W), ('back', W), ('left', D), ('right', D)):
                u = -L / 2 - 0.1 + (r % 2) * 0.17
                while u < L / 2:
                    wdt = random.uniform(0.3, 0.55)
                    self.fblob(f, W, D, u + wdt / 2, y, 0.1, wdt / 2, h / rows * 0.55 * random.uniform(.9, 1.15), 0.11, STONE, uvscale=1.1, noise=0.16, seed=random.randrange(9999))
                    u += wdt

    def ashlar(self, f, W, D, y0, y1, openings, mat=STONE, ch=0.27, d=0.0):
        L = W if f in ('front', 'back') else D
        y = y0; row = 0
        while y < y1 - 0.05:
            h = min(random.uniform(ch * .85, ch * 1.15), y1 - y)
            cuts = sorted((c - ow / 2, c + ow / 2) for c, ow, oy0, oy1 in openings if y + h > oy0 + 0.03 and y < oy1 - 0.03)
            segs, cur = [], -L / 2 - (0.09 if row % 2 else -0.0)
            end = L / 2 + (0.0 if row % 2 else 0.09)
            for l, r in cuts:
                if l - cur > 0.08: segs.append((cur, l))
                cur = max(cur, r)
            if end - cur > 0.08: segs.append((cur, end))
            for a, b in segs:
                u = a
                while u < b - 0.04:
                    wdt = min(random.uniform(0.32, 0.7), b - u)
                    if b - u - wdt < 0.16: wdt = b - u
                    self.fbox(f, W, D, u + wdt / 2, y + h / 2, d + random.uniform(-.012, .025), wdt - 0.022, h - 0.022, 0.17, mat, bevel=0.028, uvscale=1.0, seg=1)
                    u += wdt
            y += h; row += 1

    def panels(self, f, W, D, y0, y1, openings, mat, d=0.0, uvscale=0.6, t=0.16):
        L = W if f in ('front', 'back') else D
        ys = sorted({y0, y1} | {min(y1, max(y0, v)) for o in openings for v in o[2:]})
        for a, b in zip(ys, ys[1:]):
            cuts = sorted((c - ow / 2, c + ow / 2) for c, ow, oy0, oy1 in openings if b > oy0 + 0.02 and a < oy1 - 0.02)
            segs, cur = [], -L / 2
            for l, r in cuts:
                if l > cur: segs.append((cur, l))
                cur = max(cur, r)
            if L / 2 > cur: segs.append((cur, L / 2))
            for s0, s1 in segs: self.fbox(f, W, D, (s0 + s1) / 2, (a + b) / 2, d - t / 2, s1 - s0, b - a, t, mat, bevel=0, uvscale=uvscale)

    def quoins(self, W, D, y0, y1, mat=STONE):
        y = y0; k = 0
        while y < y1 - 0.08:
            h = min(0.28, y1 - y)
            for sx in (-1, 1):
                for sz in (-1, 1):
                    lx, lz = (0.52, 0.3) if (k + (sx > 0)) % 2 else (0.3, 0.52)
                    self.box(sx * (W / 2 - lx / 2 + 0.07), y + h / 2, sz * (D / 2 - lz / 2 + 0.07), lx, h - 0.02, lz, mat, bevel=0.03, uvscale=1.0)
            y += h; k += 1

    def roof(self, W, D, eave, rise, mat, over=0.55, side=0.4, tw=0.27, rows=None, gable=PLASTER, boards=True):
        half = D / 2 + over; ang = math.atan2(rise, half); slab = math.hypot(rise, half) + 0.05; RW = W + side * 2
        rows = rows or int(slab / 0.27)
        for s in (-1, 1):
            self.box(0, eave + rise / 2, s * half / 2, RW, 0.09, slab, DARK, rx=s * ang, uvscale=0.5, bevel=0.01)
            ny, nz = math.cos(ang), s * math.sin(ang)
            for r in range(rows):
                t = (r + 0.55) / rows
                z, y = s * half * (1 - t), eave + rise * t
                x = -RW / 2 - (r % 2) * tw / 2
                while x < RW / 2 - 0.03:
                    a, b = max(x, -RW / 2), min(x + tw * random.uniform(.9, 1.1), RW / 2)
                    lift = 0.078 + random.uniform(0, 0.012)
                    if b - a > 0.05:
                        self.box((a + b) / 2, y + ny * lift, z + nz * lift, b - a - 0.014, 0.034, slab / rows * 1.32, mat, rx=s * (ang - 0.075), rz=random.uniform(-.015, .015), bevel=0.011, uvscale=0.9, seg=1)
                    x = b if b > x else x + tw
            for sx in (-1, 1):
                self.box(sx * (RW / 2 + 0.02), eave + rise / 2 + 0.05, s * half / 2, 0.1, 0.22, slab + 0.06, DARK, rx=s * ang, uvscale=0.9, bevel=0.02)
            # canalón y bajante
            zg = s * (half + 0.05)
            self.cyl(0, eave - 0.02, zg, 0.065, RW, IRON, axis='x', segs=10)
            for k in range(int(RW / 0.8) + 1): self.box(-RW / 2 + 0.15 + k * 0.8, eave + 0.02, zg - s * 0.06, 0.025, 0.11, 0.16, IRON, bevel=0)
            for k in range(int(W / 0.55) + 1):
                x = -W / 2 + 0.1 + k * 0.55
                self.box(x, eave + rise * 0.1 - 0.12, s * half * 0.9, 0.1, 0.11, 0.7, DARK, rx=s * ang, bevel=0.012, uvscale=1.2)
        x = -RW / 2
        while x < RW / 2 - 0.05:
            l = min(0.34, RW / 2 - x)
            self.cyl(x + l / 2, eave + rise + 0.09, 0, 0.12, l + 0.03, mat, axis='x', segs=10, radius2=0.105)
            x += l
        # hastiales
        for sx in (-1, 1):
            x = sx * (W / 2 - 0.01)
            pts = [(x, eave - 0.02, D / 2), (x, eave - 0.02, -D / 2), (x, eave + rise * (1 - (D / 2) / half) - 0.02, -D / 2), (x, eave + rise - 0.03, 0), (x, eave + rise * (1 - (D / 2) / half) - 0.02, D / 2)]
            if sx < 0: pts = pts[::-1]
            self.poly(pts, gable)

    def chimney(self, x, z, y0, y1, mat=CHIM):
        y = y0; k = 0
        while y < y1:
            h = 0.14 if mat == BRICK else random.uniform(0.17, 0.23)
            off = 0.1 if k % 2 else -0.1
            for u, wdt in ((-0.2 + off / 2, 0.4 + off), (0.2 + off / 2, 0.4 - off)):
                for s in (-1, 1):
                    self.box(x + s * u, y + h / 2, z + s * 0.31, wdt - .018, h - .018, 0.17, mat, bevel=0.022, uvscale=1.1, seg=1)
                    self.box(x + s * 0.31, y + h / 2, z - s * u, 0.17, h - .018, wdt - .018, mat, bevel=0.022, uvscale=1.1, seg=1)
            y += h; k += 1
        self.box(x, (y0 + y) / 2, z, 0.6, y - y0 - 0.05, 0.6, CLAY, bevel=0)
        self.box(x, y + 0.05, z, 0.98, 0.1, 0.98, STONE, bevel=0.03)
        for dx in (-0.18, 0.18):
            self.cyl(x + dx, y + 0.3, z, 0.13, 0.4, POT, segs=14, radius2=0.1)
            self.cyl(x + dx, y + 0.5, z, 0.13, 0.05, POT, segs=14)

    def barrel(self, x, z):
        for k in range(16):
            a = k / 16 * 2 * math.pi
            for y0, rr, tl in ((0.19, 0.29, 0.12), (0.43, 0.315, 0), (0.67, 0.29, -0.12)):
                self.B.box(self.P(x + math.cos(a) * rr, y0, z - math.sin(a) * rr), (0.045, 0.118, 0.255), PLK, uvscale=1.4, rot=(0, tl, a), bevel=0.008)
        for y0, rr in ((0.1, 0.305), (0.3, 0.33), (0.58, 0.33), (0.76, 0.305)):
            for k in range(32):
                a = k / 32 * 2 * math.pi
                self.B.box(self.P(x + math.cos(a) * rr, y0, z - math.sin(a) * rr), (0.014, 0.065, 0.045), IRON, rot=(0, 0, a), bevel=0)
        self.cyl(x, 0.76, z, 0.27, 0.03, DARK, segs=20)

    def crate(self, x, y, z, s=0.55, ry=0.0):
        c, sn = math.cos(ry), math.sin(ry)
        self.box(x, y + s / 2, z, s * .92, s * .92, s * .92, PLK, ry=ry, uvscale=1.2)
        for dx in (-1, 1):
            for dz in (-1, 1):
                px, pz = dx * s * .47, dz * s * .47
                self.box(x + px * c + pz * sn, y + s / 2, z - px * sn + pz * c, 0.07, s, 0.07, DARK, ry=ry, bevel=0.008)
        for yy in (0.04, s - 0.04):
            for k in (-1, 1):
                self.box(x + k * s * .47 * sn, y + yy, z + k * s * .47 * c, s, 0.07, 0.05, DARK, ry=ry, bevel=0.006)
                self.box(x + k * s * .47 * c, y + yy, z - k * s * .47 * sn, 0.05, 0.07, s, DARK, ry=ry, bevel=0.006)

    def sack(self, x, z, k=0):
        self.blob(x, 0.3, z, 0.27, 0.34, 0.23, CANVAS, noise=0.1, seed=k, subdiv=3)
        self.cyl(x, 0.64, z, 0.07, 0.1, CANVAS, segs=10, radius2=0.11)
        self.cyl(x, 0.62, z, 0.085, 0.025, DARK, segs=10)

    def wheel(self, x, y, z, R=0.55, axis='z'):
        pt = lambda a, r, off=0: (x + math.cos(a) * r, y + math.sin(a) * r, z + off) if axis == 'z' else (x + off, y + math.sin(a) * r, z + math.cos(a) * r)
        for k in range(24):
            a = k / 24 * 2 * math.pi
            for r, m, t in ((R, IRON, 0.05), (R - 0.05, DARK, 0.09)):
                p = pt(a, r)
                seg = 2 * math.pi * r / 24 + 0.012
                if axis == 'z': self.box(*p, seg, 0.05, t, m, rz=a + math.pi / 2, bevel=0.004)
                else: self.box(*p, t, 0.05, seg, m, rx=a - math.pi / 2, bevel=0.004)
        for k in range(10):
            a = k / 10 * 2 * math.pi
            p = pt(a, R / 2 - 0.02)
            if axis == 'z': self.box(*p, R - 0.08, 0.05, 0.045, PLK, rz=a, bevel=0.012)
            else: self.box(*p, 0.045, 0.05, R - 0.08, PLK, rx=-a, bevel=0.012)
        self.cyl(x, y, z, 0.1, 0.16, DARK, axis='z' if axis == 'z' else 'x', segs=14)

    def woodpile(self, x, z, n=6, rows=5):
        for row in range(rows):
            for i in range(n - row):
                self.cyl(x + random.uniform(-.04, .04), 0.13 + row * 0.215, z + i * 0.26 + row * 0.13, random.uniform(0.11, 0.132), 0.7, LOG, axis='x', segs=14, uv_wrap=(1, 0.8), cap_mat=END)

    def pot(self, x, z, r=0.2, n=70, flower=None):
        self.cyl(x, r, z, r * .75, r * 2, POT, segs=18, radius2=r * 1.1)
        self.cyl(x, r * 2, z, r * 1.18, 0.045, POT, segs=18)
        for i in range(n):
            a, v = random.random() * 6.283, random.random()
            rr = r * 1.25 * random.random() ** 0.4
            p = (x + math.cos(a) * rr * math.sqrt(1 - v * v), r * 2 + 0.05 + v * rr * 1.4, z + math.sin(a) * rr * math.sqrt(1 - v * v))
            self.blob(*p, 0.075, 0.02, 0.05, LEAF, noise=0.1, subdiv=1, seed=i, rot=(random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(0, 6)))
            if flower is not None and i % 5 == 0: self.blob(p[0], p[1] + 0.05, p[2], 0.035, 0.03, 0.035, flower, noise=0.2, subdiv=1, seed=i)

    def ivy(self, f, W, D, u0, height, width, n=500):
        for i in range(n):
            t = random.random() ** 0.8
            u = u0 + random.gauss(0, width * (1 - t * 0.6)) + math.sin(t * 7) * 0.12
            self.fblob(f, W, D, u, 0.1 + t * height, 0.1 + random.uniform(0, .07), 0.075, 0.06, 0.018, IVY if i % 3 else LEAF, noise=0.25, subdiv=1, seed=i, rot=(random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(-.5, .5)))

    def fence(self, x0, z0, x1, z1, mat=PWHITE):
        L = math.hypot(x1 - x0, z1 - z0); n = int(L / 0.19); ry = math.atan2(-(z1 - z0), x1 - x0)
        for k in range(n + 1):
            t = k / max(1, n); x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
            post = k % 8 == 0 or k == n
            h = 0.98 if post else 0.78 + random.uniform(-.02, .02)
            w = 0.13 if post else 0.085
            self.box(x, h / 2, z, w, h, 0.13 if post else 0.032, mat, ry=ry, bevel=0.012)
            self.cyl(x, h + 0.035, z, w * 0.62, 0.08, mat, segs=4, radius2=0.004)
        for y in (0.26, 0.62): self.box((x0 + x1) / 2, y, (z0 + z1) / 2, L, 0.07, 0.06, mat, ry=ry)

    def bench(self, x, z, mat=PLK):
        for dz in (-0.16, 0, 0.16): self.box(x, 0.48, z + dz, 1.4, 0.055, 0.14, mat, uvscale=1.0)
        for y in (0.68, 0.86): self.box(x, y, z - 0.27, 1.4, 0.12, 0.045, mat, uvscale=1.0)
        for s in (-0.62, 0.62):
            self.box(x + s, 0.23, z + 0.18, 0.08, 0.46, 0.08, IRON); self.box(x + s, 0.47, z - 0.26, 0.08, 0.94, 0.08, IRON); self.box(x + s, 0.64, z - 0.04, 0.06, 0.05, 0.5, IRON)

    def finish(self):
        a = self.B.to_object(); g = self.G.to_object()
        return a, g

glass = pbr_material('window_glow', color=hexc('#ffcf85'), rough=0.2, emissive=hexc('#ffa648'), emissive_strength=1.0)
houses = []

# ═════════ 1. Casa de entramado (dos plantas) ═════════
h = House('house_timber', 0)
W, D, Y1, Y2 = 7.0, 5.2, 2.75, 5.2
h.stones(W, D, 0.35, 2)
g_front = [(0.0, 1.3, 0.3, 2.6), (-2.2, 1.0, 1.0, 2.2), (2.2, 1.0, 1.0, 2.2)]
g_back = [(-1.6, 1.0, 1.0, 2.2), (1.6, 1.0, 1.0, 2.2)]
g_side = [(0.0, 1.0, 1.0, 2.2)]
for f, op in (('front', g_front), ('back', g_back), ('left', g_side), ('right', g_side)):
    h.ashlar(f, W, D, 0.35, Y1, op)
    h.panels(f, W, D, 0.35, Y1, op, CLAY, d=-0.02)
h.door('front', W, D, 0.0, 0.35, arch=False)
for u in (-2.2, 2.2): h.window('front', W, D, u, 1.6, shutters=GREEN, planter=True)
for u in (-1.6, 1.6): h.window('back', W, D, u, 1.6)
for f in ('left', 'right'): h.window(f, W, D, 0.0, 1.6, shutters=GREEN)
# planta alta volada
W2, D2 = W + 0.5, D + 0.6
for k in range(14):
    x = -W / 2 + 0.15 + k * (W - 0.3) / 13
    h.box(x, Y1 + 0.02, 0, 0.14, 0.17, D2 + 0.08, DARK, uvscale=1.0, bevel=0.02)
h.box(0, Y1 + 0.16, 0, W2, 0.12, D2, DARK, uvscale=0.6)
u_front = [(-2.35, 0.9, 3.55, 4.6), (0.0, 0.9, 3.55, 4.6), (2.35, 0.9, 3.55, 4.6)]
u_side = [(0.0, 0.9, 3.55, 4.6)]
for f, op in (('front', u_front), ('back', u_front), ('left', u_side), ('right', u_side)):
    L = W2 if f in ('front', 'back') else D2
    h.panels(f, W2, D2, Y1 + 0.2, Y2, op, PLASTER, uvscale=0.5)
    for c, ow, oy0, oy1 in op: h.window(f, W2, D2, c, (oy0 + oy1) / 2, ow, oy1 - oy0, planter=(f == 'front'), shutters=None)
    for y in (Y1 + 0.3, 3.42, Y2 - 0.07): h.fbox(f, W2, D2, 0, y, 0.025, L + 0.08, 0.14, 0.09, DARK, uvscale=0.9)
    posts = [-L / 2 + 0.07, L / 2 - 0.07] + [c + s * (ow / 2 + 0.16) for c, ow, a, b in op for s in (-1, 1)]
    for u in posts: h.fbox(f, W2, D2, u, (Y1 + Y2) / 2 + 0.1, 0.03, 0.13, Y2 - Y1 - 0.2, 0.09, DARK, uvscale=0.9)
    for u in posts:
        for y in (3.0, 4.95): h.fblob(f, W2, D2, u, y, 0.085, 0.022, 0.022, 0.014, IRON, noise=0, subdiv=1)
# riostras en aspa
for sx in (-1, 1):
    for zz in (D2 / 2 + 0.03, -D2 / 2 - 0.03):
        a, b = sx * 3.55, sx * 3.02
        h.beam((a, 3.5, zz), (b, 5.1, zz), 0.1, 0.07); h.beam((b, 3.5, zz), (a, 5.1, zz), 0.1, 0.07)
    for zz in (D2 / 2 + 0.03,):
        h.beam((sx * 0.72, 3.05, zz), (sx * 1.6, 3.38, zz), 0.09, 0.07)
h.roof(W2, D2, Y2, 2.7, TILE, over=0.6, side=0.4, gable=PLASTER)
for sx in (-1, 1):
    x = sx * (W2 / 2 + 0.03)
    h.box(x, Y2 + 0.07, 0, 0.09, 0.16, D2, DARK); h.box(x, Y2 + 1.2, 0, 0.09, 2.3, 0.13, DARK); h.box(x, Y2 + 1.05, 0, 0.09, 0.13, 2.9, DARK)
    for s in (-1, 1): h.box(x, Y2 + 0.55, s * 1.05, 0.09, 0.12, 1.25, DARK, rx=s * 0.8)
# buhardilla
dz, dy = 2.0, 6.2
h.box(0, dy + 0.35, dz - 0.6, 1.4, 1.0, 1.4, PLASTER, uvscale=0.5)
h.window('front', 1.4, 2 * (dz + 0.1), 0.0, dy + 0.38, 0.62, 0.62)
for s in (-1, 1):
    for r in range(5):
        t = (r + 0.5) / 5
        for k in range(6):
            h.box(s * 0.9 * (1 - t), dy + 0.82 + 0.6 * t, dz - 1.4 + k * 0.3 + (r % 2) * 0.05, 0.24, 0.035, 0.29, TILE, rz=-s * 0.6, bevel=0.008, seg=1)
    h.beam((s * 0.92, dy + 0.82, dz + 0.2), (0, dy + 1.44, dz + 0.2), 0.1, 0.09)
h.poly([(-0.7, dy + 0.85, dz + 0.1), (0.7, dy + 0.85, dz + 0.1), (0, dy + 1.35, dz + 0.1)], PLASTER)
h.chimney(2.5, -0.9, Y2 + 0.6, Y2 + 3.3, BRICK)
h.ivy('front', W, D, 3.2, 2.5, 0.3, 420); h.ivy('left', W, D, 1.8, 2.3, 0.3, 260)
h.lamp('front', W, D, 0.95, 2.1)
h.barrel(-3.9, 2.3); h.pot(-0.95, 3.0, flower=PINK); h.pot(0.95, 3.0, flower=YEL)
h.crate(3.95, 0, 0.5, 0.6, 0.3); h.crate(4.0, 0.6, 0.55, 0.45, -0.4); h.crate(3.95, 0, 1.25, 0.5, -0.2)
h.wheel(-3.75, 0.6, -0.8, 0.55, 'x')
houses.append(h)

# ═════════ 2. Casa de piedra con tejado de pizarra ═════════
h = House('house_stone', 40)
W, D, TOP = 8.0, 5.2, 3.3
h.stones(W, D, 0.32, 2)
s_front = [(-1.2, 1.35, 0.3, 2.95), (1.7, 1.2, 1.05, 2.35), (-3.0, 0.9, 1.05, 2.35)]
s_back = [(-2.0, 1.0, 1.05, 2.35), (2.0, 1.0, 1.05, 2.35)]
s_side = [(0.0, 1.0, 1.05, 2.35)]
for f, op in (('front', s_front), ('back', s_back), ('left', s_side), ('right', s_side)):
    h.ashlar(f, W, D, 0.32, TOP, op, ch=0.25)
    h.panels(f, W, D, 0.32, TOP, op, CLAY, d=-0.02)
h.quoins(W, D, 0.32, TOP)
h.door('front', W, D, -1.2, 0.32, w=1.2, h=2.05, mat=BLUE, arch=True)
h.window('front', W, D, 1.7, 1.7, 1.2, 1.25, shutters=BLUE, planter=True, frame=PWHITE)
h.window('front', W, D, -3.0, 1.7, 0.8, 1.2, planter=True, frame=PWHITE)
for u in (-2, 2): h.window('back', W, D, u, 1.7, frame=PWHITE, shutters=BLUE)
for f in ('left', 'right'): h.window(f, W, D, 0.0, 1.7, frame=PWHITE)
h.roof(W, D, TOP + 0.05, 2.35, SLATE, over=0.55, side=0.3, tw=0.3, gable=STONE)
for sx in (-1, 1):
    f = 'left' if sx < 0 else 'right'
    h.window(f, W, D, 0.0, TOP + 0.85, 0.55, 0.6, frame=PWHITE)
h.chimney(-3.0, -0.2, TOP + 1.2, TOP + 3.3, CHIM); h.chimney(3.0, -0.2, TOP + 1.2, TOP + 3.0, CHIM)
h.lamp('front', W, D, -0.2, 2.2)
h.bench(1.7, 3.35)
# pozo
wx, wz = 5.6, 1.6
for row in range(4):
    for k in range(14):
        a = (k + row * 0.5) / 14 * 2 * math.pi
        h.box(wx + math.cos(a) * 0.72, 0.11 + row * 0.2, wz + math.sin(a) * 0.72, 0.31, 0.19, 0.22, STONE, ry=math.pi / 2 - a, bevel=0.035, uvscale=1.1, seg=1)
for k in range(16):
    a = k / 16 * 2 * math.pi
    h.box(wx + math.cos(a) * 0.73, 0.87, wz + math.sin(a) * 0.73, 0.3, 0.09, 0.3, STONE, ry=math.pi / 2 - a, bevel=0.025)
h.cyl(wx, 0.3, wz, 0.62, 0.05, IRON, segs=24)
for s in (-1, 1): h.box(wx + s * 0.75, 1.25, wz, 0.12, 2.0, 0.14, DARK)
h.cyl(wx, 1.75, wz, 0.07, 1.5, PLK, axis='x', segs=12)
for k in range(9): h.cyl(wx - 0.18 + k * 0.045, 1.75, wz, 0.095, 0.035, CANVAS, axis='x', segs=10)
h.box(wx, 1.45, wz + 0.09, 0.012, 0.55, 0.012, CANVAS, bevel=0)
h.cyl(wx, 1.08, wz + 0.09, 0.13, 0.22, PLK, segs=14, radius2=0.16); h.cyl(wx, 1.17, wz + 0.09, 0.165, 0.03, IRON, segs=14)
h.box(wx + 0.86, 1.75, wz, 0.2, 0.04, 0.04, IRON); h.box(wx + 0.95, 1.63, wz, 0.04, 0.26, 0.04, IRON)
for s in (-1, 1):
    for r in range(4):
        for k in range(6):
            h.box(wx - 0.8 + k * 0.32 + (r % 2) * 0.04, 2.25 + r * 0.14, wz + s * (0.62 - r * 0.17), 0.3, 0.035, 0.24, SHG, rx=s * 0.66, bevel=0.008, seg=1)
h.cyl(wx, 2.82, wz, 0.06, 1.95, DARK, axis='x', segs=8)
h.woodpile(-4.6, -1.2)
h.barrel(3.6, 3.0)
h.ivy('front', W, D, 3.5, 3.0, 0.35, 520); h.ivy('right', W, D, -1.6, 2.6, 0.3, 300)
h.pot(-2.35, 3.0, 0.22, flower=WHITE); h.pot(-0.05, 3.0, 0.18, flower=PINK)
houses.append(h)

# ═════════ 3. Molino de viento ═════════
h = House('house_mill', 80)
H, R0, R1 = 7.2, 2.7, 1.95
rad = lambda y: R0 + (R1 - R0) * y / H
def ang_dist(a, b): return abs((a - b + math.pi) % (2 * math.pi) - math.pi)
FRONT = math.pi / 2
holes = [(FRONT, 1.35, 0.0, 2.55), (FRONT, 0.75, 3.55, 4.55), (0.0, 0.75, 2.4, 3.4), (math.pi, 0.75, 2.4, 3.4), (-FRONT, 0.75, 4.3, 5.3)]
y = 0.0; row = 0
while y < H - 0.02:
    ch = min(random.uniform(0.25, 0.32), H - y)
    n = int(2 * math.pi * rad(y) / 0.46)
    for k in range(n):
        a = (k + 0.5 * (row % 2) + random.uniform(-.06, .06)) / n * 2 * math.pi
        r = rad(y + ch / 2)
        if any(ang_dist(a, ha) * r < hw / 2 + 0.2 and y + ch > y0 and y < y1 for ha, hw, y0, y1 in holes): continue
        h.box(math.cos(a) * r, y + ch / 2, math.sin(a) * r, 2 * math.pi * r / n - 0.02, ch - 0.02, 0.22, STONE if row < 3 else PLASTER, ry=math.pi / 2 - a, bevel=0.028 if row < 3 else 0.012, uvscale=0.8, seg=1)
    y += ch; row += 1
h.cyl(0, H / 2, 0, R0 - 0.12, H, CLAY, segs=48, radius2=R1 - 0.12)
def radial_window(a, y0, y1, w):
    r = rad((y0 + y1) / 2); cx, cz = math.cos(a), math.sin(a); ry = math.pi / 2 - a
    def rb(du, dy, d, sx, sy, sz, m): h.box(cx * (r + d) - cz * du, (y0 + y1) / 2 + dy, cz * (r + d) + cx * du, sx, sy, sz, m, ry=ry, bevel=0.012)
    hh = y1 - y0
    h.G.box(h.P(cx * (r + 0.04), (y0 + y1) / 2, cz * (r + 0.04)), (w, 0.05, hh), 0, rot=(0, 0, ry), bevel=0)
    for s in (-1, 1): rb(s * (w / 2 + 0.05), 0, 0.1, 0.1, hh + 0.14, 0.2, DARK)
    rb(0, hh / 2 + 0.07, 0.11, w + 0.3, 0.12, 0.24, DARK); rb(0, -hh / 2 - 0.07, 0.15, w + 0.34, 0.1, 0.32, STONE)
    rb(0, 0, 0.09, 0.05, hh, 0.05, DARK); rb(0, 0, 0.09, w, 0.05, 0.05, DARK)
for a, w, y0, y1 in holes[1:]: radial_window(a, y0, y1, w)
h.box(0, 1.2, rad(1) - 0.3, 1.35, 2.5, 0.3, CLAY, bevel=0)
h.door('front', 2 * rad(1), 2 * (rad(1.0) - 0.03), 0.0, 0.18, w=1.15, h=1.95, arch=True)
h.lamp('front', 2, 2 * (rad(2.1) + 0.05), 1.05, 2.1)
# balconcillo
for k in range(30):
    a = k / 30 * 2 * math.pi; r = rad(H) + 0.22
    h.box(math.cos(a) * r, H + 0.02, math.sin(a) * r, 2 * math.pi * r / 30 - 0.015, 0.1, 0.55, PLK, ry=math.pi / 2 - a)
    h.box(math.cos(a) * (r + .22), H + 0.45, math.sin(a) * (r + .22), 0.07, 0.8, 0.07, DARK, ry=-a)
    h.box(math.cos(a) * (r + .22), H + 0.87, math.sin(a) * (r + .22), 2 * math.pi * (r + .22) / 30 + 0.01, 0.07, 0.1, DARK, ry=math.pi / 2 - a)
    if k % 3 == 0: h.box(math.cos(a) * (rad(H) + 0.14), H - 0.35, math.sin(a) * (rad(H) + 0.14), 0.12, 0.75, 0.14, DARK, ry=-a)
# cuerpo de la caperuza y tejado cónico de tablillas
h.cyl(0, H + 0.75, 0, R1 - 0.05, 1.4, PLK, segs=40, smooth=False)
for k in range(40):
    a = k / 40 * 2 * math.pi
    h.box(math.cos(a) * (R1 - 0.02), H + 0.75, math.sin(a) * (R1 - 0.02), 0.05, 1.4, 0.06, DARK, ry=-a, bevel=0.006)
CB, CH, CR = H + 1.4, 2.7, R1 + 0.4
for r in range(13):
    t = r / 13; rr = CR * (1 - t); n = max(7, int(2 * math.pi * rr / 0.27))
    tilt = math.atan2(CH, CR)
    for k in range(n):
        a = (k + 0.5 * (r % 2)) / n * 2 * math.pi
        rm = rr - CR / 26
        h.B.box(h.P(math.cos(a) * rm, CB + CH * (t + 0.5 / 13), math.sin(a) * rm), (0.34, 2 * math.pi * rr / n - 0.012, 0.035), SHG, uvscale=0.7, rot=(0, tilt - 0.07, -a), bevel=0.008)
h.cyl(0, CB + CH / 2 - 0.06, 0, CR - 0.12, CH - 0.1, DARK, segs=32, radius2=0.03)
h.cyl(0, CB + CH + 0.25, 0, 0.05, 0.6, IRON, segs=8); h.blob(0, CB + CH + 0.55, 0, 0.11, 0.11, 0.11, BRASS, noise=0)
# eje
HUB = (0.0, H + 0.75, R1 + 0.55)
h.cyl(0, HUB[1], R1 + 0.15, 0.2, 0.8, DARK, axis='z', segs=16)
h.sack(1.6, 2.9, 1); h.sack(2.15, 2.55, 2); h.sack(1.85, 2.75, 3)
h.wheel(-2.55, 0.62, 1.7, 0.6, 'z'); h.barrel(-1.8, 2.7); h.crate(2.75, 0, 1.6, 0.6, 0.5)
# piedra de molino
h.cyl(-3.3, 0.5, 0.4, 0.55, 0.2, CHIM, axis='x', segs=28); h.cyl(-3.3, 0.5, 0.4, 0.1, 0.24, IRON, axis='x', segs=12)
houses.append(h)
# aspas (objeto aparte, gira en el juego)
bl = House('mill_blades', 80)
hx, hy, hz = HUB
bl.cyl(hx, hy, hz + 0.05, 0.26, 0.3, IRON, axis='z', segs=16); bl.blob(hx, hy, hz + 0.24, 0.14, 0.14, 0.1, BRASS, noise=0)
for q in range(4):
    a = q * math.pi / 2 + 0.6
    ux, uy, vx, vy = math.cos(a), math.sin(a), -math.sin(a), math.cos(a)
    def at(r, s, dz=0.0): return (hx + ux * r + vx * s, hy + uy * r + vy * s, hz + 0.1 + dz)
    def bar(r, s, l, w, m, along=True, dz=0.0):
        bl.box(*at(r, s, dz), l, w, 0.07, m, rz=a if along else a + math.pi / 2, bevel=0.012, uvscale=1.0, seg=1)
    bar(2.55, 0, 4.9, 0.16, DARK, dz=0.03)
    for s in (0.3, 0.68, 1.06): bar(3.0, s, 3.9, 0.055, PLK)
    for k in range(14): bar(1.08 + k * 0.295, 0.55, 1.12, 0.05, PLK, along=False, dz=-0.02)
    bar(3.0, -0.3, 3.9, 0.07, PLK)
    for k in range(5): bar(1.2 + k * 0.9, -0.15, 0.36, 0.05, PLK, along=False)
    bl.box(*at(2.6, 0.55, -0.05), 2.4, 0.98, 0.012, CANVAS, rz=a, bevel=0)

# ═════════ 4. Casa de ladrillo con porche ═════════
h = House('house_brick', 120)
W, D, TOP = 7.6, 5.0, 3.35
h.stones(W, D, 0.42, 2)
b_front = [(0.0, 1.2, 0.4, 2.75), (-2.4, 1.15, 1.2, 2.55), (2.4, 1.15, 1.2, 2.55)]
b_back = [(-1.8, 1.0, 1.2, 2.55), (1.8, 1.0, 1.2, 2.55)]
b_side = [(0.0, 1.1, 1.2, 2.55)]
for f, op in (('front', b_front), ('back', b_back), ('left', b_side), ('right', b_side)):
    h.panels(f, W, D, 0.42, TOP, op, BRICK, uvscale=0.85)
    for c, ow, y0, y1 in op:           # arco plano de ladrillos sobre cada hueco
        n = int((ow + 0.3) / 0.1)
        for k in range(n):
            u = c - (ow + 0.3) / 2 + (k + 0.5) * (ow + 0.3) / n
            h.fbox(f, W, D, u, y1 + 0.24, 0.015, (ow + 0.3) / n - 0.012, 0.26, 0.07, BRICK, bevel=0.008, uvscale=1.6)
    L = W if f in ('front', 'back') else D
    for k in range(int(L / 0.2)):
        h.fbox(f, W, D, -L / 2 + 0.1 + k * 0.2, TOP - 0.1, 0.05, 0.12, 0.12, 0.14, BRICK, bevel=0.012, uvscale=1.5)
    h.fbox(f, W, D, 0, TOP + 0.01, 0.06, L + 0.3, 0.09, 0.2, PWHITE)
h.quoins(W, D, 0.42, TOP - 0.16)
h.door('front', W, D, 0.0, 0.42, w=1.1, h=2.2, mat=GREEN, frame=PWHITE)
for u in (-2.4, 2.4): h.window('front', W, D, u, 1.87, 1.15, 1.35, shutters=GREEN, frame=PWHITE, planter=True)
for u in (-1.8, 1.8): h.window('back', W, D, u, 1.87, 1.0, 1.35, frame=PWHITE)
for f in ('left', 'right'): h.window(f, W, D, 0.0, 1.87, 1.1, 1.35, frame=PWHITE, shutters=GREEN)
h.roof(W, D, TOP + 0.08, 2.3, TILE, over=0.5, side=0.3, gable=BRICK)
for f in ('left', 'right'): h.window(f, W, D, 0.0, TOP + 0.9, 0.6, 0.6, frame=PWHITE)
h.chimney(-2.6, -0.6, TOP + 0.9, TOP + 3.0, BRICK)
# porche
PZ = D / 2 + 2.1
for k in range(30):
    x = -W / 2 + (k + 0.5) * W / 30
    h.box(x, 0.36 + random.uniform(0, .005), D / 2 + 1.1, W / 30 - 0.014, 0.08, 2.2, PLK, bevel=0.01, uvscale=0.6)
h.box(0, 0.27, PZ + 0.1, W, 0.16, 0.08, DARK)
for k in range(12): h.box(-W / 2 + 0.2 + k * (W - 0.4) / 11, 0.14, PZ, 0.16, 0.28, 0.16, DARK)
for k, (y, z) in enumerate(((0.27, PZ + 0.35), (0.13, PZ + 0.67))): h.box(0, y, z, 1.7, 0.09, 0.36, PLK)
for x in (-3.65, -1.0, 1.0, 3.65):
    h.box(x, 0.55, PZ, 0.24, 0.32, 0.24, PWHITE); h.cyl(x, 1.75, PZ, 0.085, 2.1, PWHITE, segs=16); h.box(x, 2.86, PZ, 0.24, 0.14, 0.24, PWHITE)
    for s in (-1, 1): h.beam((x + s * 0.4, 2.9, PZ), (x, 2.5, PZ), 0.06, 0.06, PWHITE)
for a, b in ((-3.65, -1.0), (1.0, 3.65)):
    h.box((a + b) / 2, 1.3, PZ, b - a, 0.08, 0.1, PWHITE); h.box((a + b) / 2, 0.55, PZ, b - a, 0.06, 0.06, PWHITE)
    for k in range(1, 14): h.cyl(a + (b - a) * k / 14, 0.92, PZ, 0.028, 0.74, PWHITE, segs=8)
h.box(0, 3.0, PZ, W + 0.1, 0.18, 0.18, PWHITE)
PA = 0.17
h.box(0, 3.2, D / 2 + 1.15, W + 0.5, 0.06, 2.5, PLK, rx=PA, uvscale=0.6)
for r in range(8):
    z = D / 2 + 0.1 + r * 0.3
    x = -W / 2 - 0.25 - (r % 2) * 0.13
    while x < W / 2 + 0.22:
        h.box(x + 0.13, 3.27 - (z - (D / 2 + 1.15)) * math.tan(PA) + 0.02, z + 0.1, 0.25, 0.034, 0.37, TILE, rx=PA - 0.06, bevel=0.01, uvscale=0.9, seg=1)
        x += 0.265
h.bench(-2.4, D / 2 + 0.75, GREEN)
h.pot(-0.95, D / 2 + 0.55, 0.19, flower=PINK); h.pot(0.95, D / 2 + 0.55, 0.19, flower=PINK); h.pot(3.2, D / 2 + 0.6, 0.25, flower=YEL)
h.lamp('front', W, D, -0.95, 2.35)
h.barrel(4.25, 1.8); h.sack(4.3, 0.7, 5)
h.fence(-5.6, 6.6, -1.4, 6.6); h.fence(1.4, 6.6, 5.6, 6.6); h.fence(-5.6, -3.4, -5.6, 6.6); h.fence(5.6, -3.4, 5.6, 6.6)
# buzón
h.box(1.75, 0.55, 6.9, 0.1, 1.1, 0.1, DARK); h.box(1.75, 1.2, 6.9, 0.34, 0.26, 0.45, GREEN, bevel=0.06); h.box(1.75, 1.22, 7.13, 0.2, 0.025, 0.012, IRON, bevel=0)
houses.append(h)


# ═════════ 5. Granero ═════════
h = House('house_barn', 160)
W, D, TOP = 9.0, 6.4, 3.5
h.stones(W, D, 0.4, 2)
for f, L in (('front', W), ('back', W), ('left', D), ('right', D)):
    hole = [(0.0, 3.0, 0.4, 3.15)] if f == 'front' else []
    h.panels(f, W, D, 0.4, TOP, hole, DARK, d=-0.04)
    n = int(L / 0.26)
    for k in range(n):
        u = -L / 2 + (k + 0.5) * L / n
        if hole and abs(u) < 1.6: continue
        h.fbox(f, W, D, u, (0.4 + TOP) / 2, 0.02 + random.uniform(-.006, .008), L / n - 0.016, TOP - 0.4 - random.uniform(0, .02), 0.06, BARN, bevel=0.008)
        for y in (0.6, TOP - 0.25): h.fbox(f, W, D, u, y, 0.056, 0.022, 0.022, 0.012, IRON, bevel=0)
    for s_ in (-1, 1): h.fbox(f, W, D, s_ * (L / 2 - 0.04), (0.4 + TOP) / 2, 0.075, 0.16, TOP - 0.4, 0.07, PWHITE)
    h.fbox(f, W, D, 0, TOP - 0.02, 0.085, L + 0.1, 0.16, 0.08, PWHITE)
for leaf in (-1, 1):
    u = leaf * 0.75
    for k in range(6): h.fbox('front', W, D, u - 0.72 + (k + 0.5) * 0.24, 1.76, 0.07, 0.232, 2.68, 0.07, BARN)
    for du in (-0.7, 0.7): h.fbox('front', W, D, u + du, 1.76, 0.125, 0.13, 2.72, 0.035, PWHITE)
    for y in (0.48, 1.76, 3.04): h.fbox('front', W, D, u, y, 0.125, 1.5, 0.13, 0.035, PWHITE)
    for y0, y1 in ((0.48, 1.76), (1.76, 3.04)):
        for sg in (-1, 1): h.beam((u - sg * 0.68, y0, D / 2 + 0.135), (u + sg * 0.68, y1, D / 2 + 0.135), 0.11, 0.03, PWHITE)
    for y in (0.8, 2.7): h.fbox('front', W, D, leaf * 1.2, y, 0.155, 0.62, 0.07, 0.02, IRON)
h.fbox('front', W, D, 0, 3.24, 0.13, 3.5, 0.14, 0.14, DARK)
for u in (-3.2, 3.2): h.window('front', W, D, u, 1.9, 0.9, 0.9, frame=PWHITE)
for u in (-2.2, 2.2): h.window('back', W, D, u, 1.9, 0.9, 0.9, frame=PWHITE)
h.window('left', W, D, 0.0, 1.9, 0.9, 0.9, frame=PWHITE)
# tejado quebrado de tablillas
profile = [(D / 2 + 0.55, TOP - 0.1), (D / 2 * 0.62, TOP + 1.85), (0.0, TOP + 2.85)]
RW = W + 0.7
for s_ in (-1, 1):
    for (z0, y0), (z1, y1) in zip(profile, profile[1:]):
        slab = math.hypot(z0 - z1, y1 - y0); ang = math.atan2(y1 - y0, z0 - z1)
        h.box(0, (y0 + y1) / 2 - 0.02, s_ * (z0 + z1) / 2, RW, 0.09, slab, DARK, rx=s_ * ang)
        rows = int(slab / 0.27) + 1
        for r in range(rows):
            t = (r + 0.5) / rows
            x = -RW / 2 - (r % 2) * 0.15
            while x < RW / 2 - 0.05:
                a, b = max(x, -RW / 2), min(x + 0.3, RW / 2)
                if b - a > 0.05:
                    h.box((a + b) / 2, y0 + (y1 - y0) * t + math.cos(ang) * 0.075, s_ * (z0 + (z1 - z0) * t + math.sin(ang) * 0.075), b - a - 0.015, 0.034, slab / rows * 1.3, SHG, rx=s_ * (ang - 0.07), bevel=0.01)
                x += 0.3
        for sx in (-1, 1): h.box(sx * (RW / 2 + 0.02), (y0 + y1) / 2 + 0.06, s_ * (z0 + z1) / 2, 0.1, 0.2, slab + 0.08, PWHITE, rx=s_ * ang)
h.cyl(0, TOP + 2.95, 0, 0.11, RW, DARK, axis='x', segs=10)
for sx in (-1, 1):
    x = sx * (W / 2 - 0.01)
    pts = [(x, TOP - 0.02, D / 2), (x, TOP - 0.02, -D / 2), (x, TOP + 1.7, -D / 2 * 0.64), (x, TOP + 2.75, 0), (x, TOP + 1.7, D / 2 * 0.64)]
    h.poly(pts if sx > 0 else pts[::-1], BARN)
    for k in range(17):
        z = -D / 2 + 0.2 + k * (D - 0.4) / 16
        top = TOP + 1.7 + (D / 2 * 0.64 - abs(z)) * 0.52 if abs(z) < D / 2 * 0.64 else TOP + 1.7 * (D / 2 - abs(z)) / (D / 2 * 0.36)
        if top - TOP > 0.15: h.box(x + sx * 0.02, (TOP + top) / 2, z, 0.03, top - TOP, 0.04, DARK, bevel=0)
# puerta del pajar con heno y polea
h.box(W / 2 + 0.03, TOP + 0.85, 0, 0.08, 1.3, 1.25, IRON)
for dz in (-0.68, 0.68): h.box(W / 2 + 0.09, TOP + 0.85, dz, 0.1, 1.45, 0.12, PWHITE)
for yy in (0.16, 1.55): h.box(W / 2 + 0.09, TOP + yy, 0, 0.1, 0.12, 1.45, PWHITE)
h.box(W / 2 + 0.55, TOP + 2.15, 0, 1.2, 0.14, 0.14, DARK)
h.cyl(W / 2 + 1.05, TOP + 1.97, 0, 0.13, 0.07, IRON, axis='z', segs=14)
h.box(W / 2 + 1.05, TOP + 1.2, 0, 0.018, 1.5, 0.018, CANVAS, bevel=0)
for i in range(260):
    y = TOP + 0.25 + random.random() ** 2 * 0.55
    h.box(W / 2 + 0.1 + random.uniform(-.05, .14), y, random.uniform(-.55, .55), 0.018, 0.018, random.uniform(.2, .45), HAY, ry=random.uniform(0, 3), rz=random.uniform(-.5, .5), bevel=0)
# pacas, carro, aperos
for k, (x, y, z) in enumerate(((-5.3, 0, 1.6), (-5.3, 0, 2.5), (-5.3, 0.5, 2.05), (-5.4, 0, 0.6))):
    h.box(x, y + 0.26, z, 0.6, 0.5, 0.85, HAY, ry=random.uniform(-.12, .12), bevel=0.09)
    for dz in (-0.22, 0.22): h.box(x, y + 0.26, z + dz, 0.62, 0.52, 0.025, DARK, bevel=0)
h.box(3.6, 0.78, 4.9, 2.0, 0.09, 1.1, PLK)
for dz in (-0.55, 0.55):
    for yy in (0.95, 1.12): h.box(3.6, yy, 4.9 + dz, 2.0, 0.1, 0.05, PLK)
    h.wheel(3.2, 0.55, 4.9 + dz * 1.25, 0.55, 'z')
    h.box(5.1, 0.62, 4.9 + dz * 0.6, 1.3, 0.07, 0.08, DARK, rz=-0.28)
h.barrel(-2.3, 3.8); h.sack(2.0, 3.7, 9); h.sack(2.5, 3.6, 10); h.woodpile(5.1, -1.4)
h.lamp('front', W, D, 1.9, 2.6)
houses.append(h)

# ───── objetos, atlas de oclusión y exportación ─────
solids, glasses = [], []
for h in houses:
    a, g = h.finish(); solids.append(a); glasses.append(g)
blades = bl.B.to_object(); bl.G.bm.free(); solids.append(blades)

def unwrap_multi(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['UV1']
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0006)
    bpy.ops.object.mode_set(mode='OBJECT')

for o in solids: print(o.name, sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', flush=True)
if '--preview' in sys.argv:
    for i, x in enumerate((0, 40, 80, 120, 160)):
        cam_t = (x, 0, 3.6 if i == 2 else 2.8)
        preview(f'/home/claude/assets/out/village_{i}.png', (x + 11, -15, 6.5), cam_t, size=(640, 480), samples=10, sun_dir=(0.5, -0.7, 0.8))
else:
    unwrap_multi(solids); print('uv ok', flush=True)
    # suelo que oscurece la base durante el horneado
    bpy.ops.mesh.primitive_plane_add(size=600, location=(60, 0, -0.02)); floor = bpy.context.object
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16
    w = bpy.data.worlds.new('w'); sc.world = w
    w.light_settings.distance = 1.4
    img = bpy.data.images.new('village_ao', 2048, 2048, alpha=False); img.colorspace_settings.name = 'Non-Color'
    for m in MATS:
        node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = img; node.name = 'AO_IMG'; m.node_tree.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT')
    for o in solids: o.select_set(True)
    bpy.context.view_layer.objects.active = solids[0]
    sc.render.bake.margin = 4; sc.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')
    path = '/home/claude/assets/village_ao.png'
    img.filepath_raw = path; img.file_format = 'PNG'; img.save(); print('ao ok', flush=True)
    bpy.data.objects.remove(floor)
    attach_ao(solids[0], path)

    # cada casa, centrada en su origen; las aspas, con el origen en el eje
    for o, g, x in zip(solids[:5], glasses, (0, 40, 80, 120, 160)):
        for ob in (o, g): ob.data.transform(Matrix.Translation((-x, 0, 0)))
        g.parent = o
    blades.data.transform(Matrix.Translation((-80 - HUB[0], HUB[2], -HUB[1])))
    blades.location = (HUB[0], -HUB[2], HUB[1]); blades.parent = solids[2]
    export_glb('/home/claude/assets/out/village.glb', solids + glasses)
