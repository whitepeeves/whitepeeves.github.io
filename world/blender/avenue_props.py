"""Mobiliario y vegetación de la avenida. Cada pieza se modela una vez en el origen y se instancia."""
from avenue_kit import *

def flower(k, x, y, z, h, col, r=.034):
    a0, lean = R(0, 6), R(-.06, .06); tx, tz = x + lean, z + R(-.05, .05); ty = y + h
    k.poly([(x - .005, y, z), (x + .005, y, z), (tx + .004, ty, tz), (tx - .004, ty, tz)], [(0, 1, 2, 3)], 'leaf')
    for i in range(5):
        a = a0 + i * 1.2566; c, s = math.cos(a), math.sin(a); u = r * .55
        k.poly([(tx, ty, tz), (tx + (c * .6 - s * .5) * r, ty + .008, tz + (s * .6 + c * .5) * r), (tx + c * r * 1.35, ty + .014, tz + s * r * 1.35), (tx + (c * .6 + s * .5) * r, ty + .008, tz + (s * .6 - c * .5) * r)], [(0, 1, 2, 3)], col)
    q = r * .3; k.poly([(tx - q, ty + .012, tz), (tx, ty + .012, tz + q), (tx + q, ty + .012, tz), (tx, ty + .012, tz - q), (tx, ty + .02, tz)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], 'yellow' if col != 'yellow' else 'soil')

def blades(k, x, y, z, n, sx, sz, h):
    for i in range(n):
        px, pz, a = x + R(-sx, sx), z + R(-sz, sz), R(0, 6.28); c, s = math.cos(a), math.sin(a); H, w, b = h * R(.6, 1.15), R(.014, .028), R(.03, .12)
        m = random.choice(('leaf', 'leaf', 'leaf2'))
        k.poly([(px - s * w * .5, y, pz + c * w * .5), (px + s * w * .5, y, pz - c * w * .5), (px + s * w + c * b * .4, y + H * .6, pz - c * w + s * b * .4), (px - s * w + c * b * .4, y + H * .6, pz + c * w + s * b * .4), (px + c * b, y + H, pz + s * b)], [(0, 1, 2, 3), (3, 2, 4)], m, True)

def planter(k):
    k.box(0, 0, .1, 1.2, .2, .022, 'timber'); k.box(0, 0, -.1, 1.2, .2, .022, 'timber')
    for s in (-1, 1): k.box(s * .59, 0, 0, .022, .2, .2, 'timber'); k.box(s * .4, -.02, .118, .05, .24, .014, 'timber_dark'); k.beam((s * .4, -.1, .0), (s * .4, -.3, -.14), .04, .04, 'timber_dark')
    k.box(0, .06, 0, 1.16, .02, .18, 'soil', bevel=0); blades(k, 0, .07, 0, 38, .55, .08, .17); blades(k, 0, .06, .08, 10, .55, .03, .1)
    for i in range(17): flower(k, R(-.55, .55), .07, R(-.07, .1), R(.09, .22), random.choice(('pink', 'yellow', 'white', 'red')), .05)

def flowerbed(cols):
    def f(k):
        k.stone(0, -.02, 0, .72, .1, .34, 'soil', noise=.08, subdiv=2)
        for i in range(12):
            a = i / 12 * 2 * PI; k.box(math.cos(a) * .74 + R(-.02, .02), .04, math.sin(a) * .38, .24, .14, .16, 'masonry', ry=-a + PI / 2 + R(-.3, .3), rz=R(-.12, .12), bevel=.045, show='top')
        blades(k, 0, .05, 0, 66, .6, .25, .26)
        for i in range(28): flower(k, R(-.58, .58), .05, R(-.25, .25), R(.16, .4), random.choice(cols), .055)
    return f

def lamp(k):
    k.box(0, .16, 0, .42, .32, .42, 'masonry', bevel=.03); k.box(0, .36, 0, .3, .1, .3, 'masonry', bevel=.025)
    k.box(0, 1.85, 0, .14, 2.95, .14, 'timber_dark', bevel=.026); k.box(0, 3.36, 0, .2, .08, .2, 'timber_dark', bevel=.014)
    k.box(0, 3.12, .36, .1, .11, .86, 'timber_dark', bevel=.018)
    with k.at(yaw=-PI / 2): k.beam((.05, 2.62, 0), (.52, 3.08, 0), .09, .08, 'timber_dark')
    for y in (.52, 2.5): k.box(0, y, 0, .16, .05, .16, 'iron', bevel=.006)
    k.ring(0, 3.03, .66, .03, .008, 'iron', segs=10, tube=4); lantern(k, 0, 2.72, .66, 1.45, arm=False); k.rod((0, 2.96, .66), (0, 3.02, .66), .009, 'iron')

def bench(k):
    for z in (-.17, 0, .17): k.box(0, .46 + R(-.003, .003), z, 1.7, .055, .155, 'timber', bevel=.012)
    for y in (.66, .84): k.box(0, y, -.27 - (y - .66) * .25, 1.7, .135, .045, 'timber', rx=-.2, bevel=.012)
    for s in (-.68, .68):
        k.box(s, .22, .17, .09, .44, .09, 'timber_dark'); k.box(s, .47, -.25, .09, .95, .08, 'timber_dark', rx=-.12); k.box(s, .4, -.03, .08, .08, .5, 'timber_dark')
        k.box(s, .68, .0, .08, .05, .5, 'timber_dark', bevel=.012); k.box(s, .56, .2, .07, .22, .07, 'timber_dark')
    k.box(0, .2, 0, 1.3, .06, .05, 'timber_dark')

def barrel(k):
    n, pr = 16, ((0, .245), (.16, .285), (.42, .31), (.68, .285), (.84, .245))
    for i in range(n):
        a0, a1 = (i + .03) / n * 2 * PI, (i + .97) / n * 2 * PI; o = random.random(); vs, uv = [], []
        for y, r in pr:
            for a in (a0, a1): vs.append((math.cos(a) * r, y, -math.sin(a) * r)); uv.append((o + (a - a0) * .2, y * .7 + o))
        k.poly(vs, [(2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2) for j in range(4)], 'timber', False, uv)
    for y, r in ((.07, .262), (.24, .3), (.6, .3), (.77, .262)): k.cyl(0, y, 0, r + .004, .045, 'iron', segs=24)
    k.cyl(0, .8, 0, .245, .03, 'timber_dark', segs=20)
    for i in range(5): k.box((i - 2) * .09, .82, 0, .084, .02, 2 * math.sqrt(max(.01, .235 ** 2 - ((i - 2) * .09) ** 2)), 'timber', bevel=.004)

def crate(k, s=.55, fruit=None):
    k.box(0, .03, 0, s, .03, s, 'timber', bevel=0)
    for yaw in range(4):
        with k.at(yaw=yaw * PI / 2):
            for i in range(3): k.box(0, .1 + i * .145, s / 2, s, .125, .02, 'timber', rz=R(-.008, .008))
            k.box(s / 2 - .03, .25, s / 2 + .018, .055, .48, .018, 'timber_grey')
            k.box(-s / 2 + .03, .25, s / 2 + .018, .055, .48, .018, 'timber_grey')
    if fruit:
        k.box(0, .3, 0, s - .05, .02, s - .05, 'timber_dark', bevel=0)
        for i in range(5):
            for j in range(5): k.stone((i - 2) * .098 + R(-.01, .01), .37 + R(0, .03), (j - 2) * .098, .054, .05, .054, fruit, noise=.03, seed=i * 5 + j, subdiv=1)
    else:
        for i in range(4): k.box((i - 1.5) * s / 4, .5, 0, s / 4 - .012, .022, s, 'timber')

def mailbox(k):
    k.box(0, .55, 0, .1, 1.1, .1, 'timber_dark', bevel=.018); k.box(0, 1.12, 0, .26, .035, .5, 'timber')
    k.box(0, 1.22, 0, .22, .16, .44, 'paint_red', bevel=.006)
    with k.at(0, 1.3, 0): k.shell(0, .112, .112, .225, -.225, 'paint_red', segs=8, y=0); k.cyl(0, 0, 0, .1, .44, 'paint_red', axis='z', segs=18)
    k.box(0, 1.29, .228, .19, .17, .012, 'paint_cream'); k.stone(0, 1.36, .24, .014, .014, .014, 'brass', noise=0, subdiv=1); k.box(.122, 1.37, .1, .01, .16, .025, 'brass', bevel=0); k.box(.122, 1.42, .06, .01, .06, .09, 'brass', bevel=0)

def bicycle(k):
    """Bicicleta clásica a lo largo de x, con radios, cesta y portabultos."""
    for wx in (-.53, .53):
        k.ring(wx, .34, 0, .325, .018, 'rubber', segs=30, tube=6); k.ring(wx, .34, 0, .303, .01, 'brass', segs=30, tube=4); k.cyl(wx, .34, 0, .025, .09, 'iron', axis='z', segs=8)
        for i in range(14):
            a = i / 14 * 2 * PI; k.rod((wx, .34, .02 * (-1) ** i), (wx + math.cos(a) * .3, .34 + math.sin(a) * .3, 0), .0025, 'white', segs=3)
        vs, uv = [], []                                            # guardabarros
        for i in range(13):
            a = PI * (.05 + .8 * i / 12) if wx < 0 else PI * (.2 + .7 * i / 12)
            for s in (-1, 1): vs.append((wx - math.cos(a) * .37, .34 + math.sin(a) * .37, s * .026)); uv.append((s * .05, i * .05))
        k.poly(vs, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(12)], 'paint_green', True, uv)
    bb, seat, head, hl = (-.08, .3, 0), (-.22, .78, 0), (.36, .8, 0), (.38, .7, 0)
    for p, q in ((bb, seat), (seat, head), (bb, hl)): k.rod(p, q, .017, 'paint_green', segs=8)
    for s in (-.035, .035): k.rod((bb[0], bb[1], s), (-.53, .34, s), .009, 'paint_green'); k.rod((seat[0], seat[1] - .04, s), (-.53, .34, s), .008, 'paint_green'); k.rod((.4, .64, s), (.53, .34, s), .011, 'paint_green')
    k.rod((.4, .62, 0), (.33, .98, 0), .015, 'iron', segs=8); k.rod((-.22, .76, 0), (-.255, .9, 0), .012, 'iron')
    k.stone(-.27, .93, 0, .13, .035, .075, 'soil', noise=.05, subdiv=2)
    for s in (-1, 1): k.rod((.33, .98, 0), (.3, 1.03, s * .16), .01, 'iron'); k.rod((.3, 1.03, s * .16), (.16, 1.0, s * .27), .01, 'iron'); k.rod((.2, 1.01, s * .245), (.09, .985, s * .3), .016, 'soil', segs=8)
    k.ring(bb[0], bb[1], .05, .09, .006, 'iron', segs=20, tube=4)
    for s in (-1, 1): k.rod((bb[0], bb[1], s * .06), (bb[0] + s * .12, bb[1] - s * .1, s * .07), .009, 'iron'); k.box(bb[0] + s * .12, bb[1] - s * .1, s * .12, .09, .02, .07, 'rubber')
    k.box(-.52, .73, 0, .36, .014, .14, 'iron', bevel=0); k.rod((-.6, .73, .06), (-.53, .34, .05), .006, 'iron', segs=4); k.rod((-.6, .73, -.06), (-.53, .34, -.05), .006, 'iron', segs=4)
    for i in range(5):
        y = .74 + i * .05; w = .13 + i * .008
        for yaw in range(4):
            with k.at(.55, y, 0, yaw=yaw * PI / 2): k.box(0, 0, w, w * 2, .036, .012, 'timber', bevel=.004)
    k.box(.55, .73, 0, .24, .015, .24, 'timber', bevel=0)
    for i in range(10): flower(k, .55 + R(-.08, .08), .84, R(-.08, .08), R(.12, .24), random.choice(('pink', 'white', 'violet')), .04)
    k.rod((-.1, .3, .04), (-.18, .0, .2), .01, 'iron')

def pot(k):
    k.cyl(0, .18, 0, .15, .36, 'clay', segs=20, r2=.21); k.ring(0, .36, 0, .205, .028, 'clay', axis='y', segs=20); k.cyl(0, .35, 0, .19, .02, 'soil', segs=16)

def fence(paint, pal='timber_dark'):
    def f(k, L=1.5):
        k.box(-L / 2, .52, -.02, .1, 1.08, .1, pal, bevel=.016); k.box(-L / 2, 1.07, -.02, .14, .045, .14, pal, bevel=.012)
        for y in (.3, .78): k.box(0, y, -.035, L, .075, .04, pal, rz=R(-.006, .006))
        n = 9
        for i in range(n):
            x = -L / 2 + .12 + (i + .5) * (L - .16) / n; w, h, y0 = .058, .9 + R(-.025, .025), .07; z0, z1 = -.012, .014; t = R(-.015, .015); o = random.random()
            pts = [(-w, y0), (w, y0), (w + t, h), (t, h + .09), (-w + t, h)]
            k.poly([(x + a, b, z1) for a, b in pts] + [(x + a, b, z0) for a, b in pts], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)] + [(i_, i_ + 5, (i_ + 1) % 5 + 5, (i_ + 1) % 5) for i_ in range(5)], paint, uvs=[(o + a, o + b * .7) for a, b in pts] * 2)
            for y in (.3, .78): k.box(x, y, .016, .012, .012, .006, 'iron', bevel=0)
    return f

def logpile(k):
    for r in range(5):
        for i in range(7 - r): k.cyl((i - (6 - r) / 2) * .235 + R(-.01, .01), .12 + r * .205, R(-.03, .03), R(.1, .122), .75, 'log_side', axis='z', segs=12, cap='log_end', uv_wrap=(1, .9))
    for s in (-1, 1): k.box(s * .92, .55, 0, .08, 1.1, .08, 'timber_dark', bevel=.014)

def cart(k):
    """Carretilla de feria con toldo y fruta."""
    for i in range(6): k.box((i - 2.5) * .28, .72, 0, .27, .035, .9, 'timber')
    for s in (-1, 1): k.box(0, .84, s * .45, 1.7, .22, .035, 'paint_green'); k.box(s * .85, .84, 0, .035, .22, .92, 'paint_green')
    for s in (-1, 1): k.box(0, .66, s * .34, 2.5, .08, .07, 'timber_dark', bevel=.014)
    for s in (-1, 1):
        z = s * .54; k.ring(-.3, .42, z, .39, .028, 'timber_dark', segs=26); k.ring(-.3, .42, z, .42, .012, 'iron', segs=26, tube=4); k.cyl(-.3, .42, z, .065, .12, 'timber', axis='z')
        for i in range(8): a = i / 8 * 2 * PI; k.rod((-.3, .42, z), (-.3 + math.cos(a) * .37, .42 + math.sin(a) * .37, z), .017, 'timber')
        k.box(.7, .32, s * .34, .07, .64, .07, 'timber_dark')
        for x in (-.8, .8): k.box(x, 1.35, s * .42, .05, 1.0, .05, 'timber_dark')
    k.rod((-.3, .42, -.55), (-.3, .42, .55), .022, 'iron', segs=8)
    n = 9
    for i in range(n):
        for s in (-1, 1):
            x0, x1 = -1 + i * 2 / n, -1 + (i + 1) * 2 / n; m = 'canvas_a' if i % 2 else 'canvas_b'
            k.poly([(x0, 1.86, s * .58), (x1, 1.86, s * .58), (x1, 2.14, 0), (x0, 2.14, 0), (x0, 1.7, s * .6), (x1, 1.7, s * .6), ((x0 + x1) / 2, 1.66, s * .6)], [(0, 1, 2, 3), (0, 1, 5, 6, 4)], m)
    for gx, m in ((-.55, 'red'), (0, 'yellow'), (.55, 'leaf2')):
        for i in range(5):
            for j in range(6): k.stone(gx + (i - 2) * .098, .8 + R(0, .05), (j - 2.5) * .13, .052, .05, .052, m, noise=.03, seed=i + j, subdiv=1)

def foliage(name, mat, blobs, cards, size, seed=0, droop=.15):
    """Volumen de tarjetas de hojas con normales esféricas y oclusión por profundidad en 'Col' (técnica de build_nature)."""
    rng = random.Random(seed); bm = bmesh.new(); uv = bm.loops.layers.uv.new('UV0'); bm.loops.layers.uv.new('UV1'); info = []
    vol = [a * b * c for _, (a, b, c) in blobs]
    for i in range(cards):
        c, rad = rng.choices(blobs, vol)[0]; d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(); q = rng.uniform(.45, 1) ** .6
        cen = P(*c); ra = Vector((rad[0], rad[2], rad[1])); p = cen + Vector([d[j] * ra[j] * q for j in range(3)])
        if p.z < .04: p.z = .04 + rng.random() * .1
        n = (d + Vector((rng.uniform(-.7, .7), rng.uniform(-.7, .7), rng.uniform(-.2, .8)))).normalized(); a = n.orthogonal().normalized(); b = n.cross(a); an = rng.random() * 6.28
        u, v = a * math.cos(an) + b * math.sin(an), b * math.cos(an) - a * math.sin(an); s = size * rng.uniform(.7, 1.2) / 2; vs = []
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            vs.append(bm.verts.new(p + u * su * s + v * sv * s - n * s * droop)); nn = Vector([(vs[-1].co - cen)[j] / ra[j] for j in range(3)])
            info.append(((nn.normalized() + Vector((0, 0, .3))).normalized(), min(1, .22 + .78 * min(1, nn.length) ** 1.8) * (.75 + .25 * max(-1, min(1, nn.z)))))
        vs.append(bm.verts.new(p + n * s * droop)); info.append(((d + Vector((0, 0, .3))).normalized(), .3 + .7 * q))
        for i0, i1, t0, t1 in ((0, 1, (0, 0), (1, 0)), (1, 2, (1, 0), (1, 1)), (2, 3, (1, 1), (0, 1)), (3, 0, (0, 1), (0, 0))):
            f = bm.faces.new((vs[i0], vs[i1], vs[4])); f.smooth = True
            for l, t in zip(f.loops, (t0, t1, (.5, .5))): l[uv].uv = t
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    me.normals_split_custom_set_from_vertices([n for n, _ in info]); col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, (_, c) in enumerate(info): col.data[i].color = (c, c, c, 1)
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob

def nature_trees():
    """Ejecuta el generador de árboles de build_nature.py (sin su reset ni sus exportaciones) y devuelve los tres tipos."""
    src = open(os.path.join(bl_common.HERE, 'build_nature.py'), encoding='utf-8').read().split("out = os.path.join(HERE, 'out')")[0].replace('\nreset()\n', '\n')
    ns = {'__file__': os.path.join(bl_common.HERE, 'build_nature.py'), '__name__': 'nature'}; exec(compile(src, 'build_nature.py', 'exec'), ns)
    ns['TEX'] = bl_common.TEX
    t = {'oak': ns['build_tree']('oak', 3, 3.9, 2.9, 2.9, .36, 330, 1.25, .55), 'birch': ns['build_tree']('birch', 8, 5.0, 2.0, 3.6, .22, 300, 1.0, .6),
            'cherry': ns['build_tree']('cherry', 15, 3.3, 2.6, 2.2, .27, 280, 1.1, .7)}
    for tr, _ in t.values():                                       # las ramillas no necesitan 3.000 triángulos por copia
        m = tr.modifiers.new('d', 'DECIMATE'); m.ratio = .5; bpy.ops.object.select_all(action='DESELECT'); tr.select_set(True); bpy.context.view_layer.objects.active = tr; bpy.ops.object.modifier_apply(modifier='d')
    return t

PROPS = dict(planter=planter, bed_a=flowerbed(('pink', 'white', 'violet')), bed_b=flowerbed(('red', 'yellow', 'white')), lamp=lamp, bench=bench, barrel=barrel, crate=crate,
             crate_apples=lambda k: crate(k, fruit='red'), crate_pears=lambda k: crate(k, fruit='leaf2'), mailbox=mailbox, bicycle=bicycle, pot=pot,
             fence=fence('timber'), fence_white=fence('paint_cream', 'timber_grey'), logpile=logpile, cart=cart)
