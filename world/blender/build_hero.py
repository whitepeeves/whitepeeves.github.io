"""Personaje: malla orgánica (remesh por vóxeles) + esqueleto. Las animaciones las hace el juego girando los huesos.
Mira hacia -Y en Blender (+Z en el juego). Todos los huesos apuntan a +Z para que sus ejes coincidan con los del juego."""
import os, sys, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
import numpy as np
from PIL import Image
import bpy, bmesh
from mathutils import Vector, Matrix, noise

random.seed(7)
TEX = os.path.join(HERE, 'tex'); OUT = os.path.join(HERE, 'out')
os.makedirs(TEX, exist_ok=True); os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)

# ── texturas de tela (mapas de normales de punto y sarga)
def normal_from(h, k, path):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray(((n * 0.5 + 0.5) * 255).astype(np.uint8)).save(path, quality=92)
rng = np.random.default_rng(3)
y, x = np.mgrid[0:512, 0:512] / 512.0 * 2 * np.pi
grain = rng.random((512, 512))
normal_from(np.abs(np.sin(x * 40 + np.sin(y * 80) * 0.9)) + grain * 0.35, 0.9, os.path.join(TEX, 'knit_n.jpg'))
normal_from(np.sin((x + y) * 64) * 0.6 + grain * 0.6, 0.9, os.path.join(TEX, 'denim_n.jpg'))
normal_from(grain + np.roll(grain, 1, 0) * 0.5, 0.25, os.path.join(TEX, 'skin_n.jpg'))

def lin(h):
    if not isinstance(h, str): return tuple(h)
    c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

def material(name, rough, normal=None, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    if normal:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(TEX, normal))
        t.image.colorspace_settings.name = 'Non-Color'
        n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = strength
        nt.links.new(t.outputs['Color'], n.inputs['Color']); nt.links.new(n.outputs['Normal'], b.inputs['Normal'])
    return m
MAT = {'skin': material('skin', 0.56, 'skin_n.jpg', 0.5), 'hoodie': material('hoodie', 0.92, 'knit_n.jpg'),
       'denim': material('denim', 0.85, 'denim_n.jpg'), 'hair': material('hair', 0.45), 'gloss': material('gloss', 0.18),
       'leather': material('leather', 0.6, 'skin_n.jpg', 1.0)}

# ── primitivas
def obj_from_bm(bm, name):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def tube(path, radii, segs=16, flat=(1, 1)):
    """tubo con radios variables y extremos redondeados"""
    pts = [Vector(p) for p in path]; rad = list(radii)
    d0 = (pts[0] - pts[1]).normalized(); d1 = (pts[-1] - pts[-2]).normalized()
    pre = [(pts[0] + d0 * rad[0] * s, rad[0] * c) for s, c in ((1, 0.05), (0.75, 0.66))]
    post = [(pts[-1] + d1 * rad[-1] * s, rad[-1] * c) for s, c in ((0.75, 0.66), (1, 0.05))]
    ring = pre + list(zip(pts, rad)) + post
    bm = bmesh.new(); rows = []
    for i, (p, r) in enumerate(ring):
        t = (ring[min(i + 1, len(ring) - 1)][0] - ring[max(i - 1, 0)][0]).normalized()
        ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
        a = t.cross(ref).normalized(); b = t.cross(a).normalized()
        rows.append([bm.verts.new(p + a * math.cos(k / segs * 6.2832) * r * flat[0] + b * math.sin(k / segs * 6.2832) * r * flat[1]) for k in range(segs)])
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(segs):
            bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, 'tube')

def ball(c, r, scale=(1, 1, 1), sub=3, rot=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    M = Matrix.Translation(c) @ (rot or Matrix()) @ Matrix.Diagonal((*scale, 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
    return obj_from_bm(bm, 'ball')

def box(c, size, bevel=0.01):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, affect='EDGES', profile=0.5)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    return obj_from_bm(bm, 'box')

def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    return objs[0]

def apply_mod(o, kind, **kw):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)

def fuse(objs, voxel, target=None, smooth=4):
    o = join(objs)
    apply_mod(o, 'REMESH', mode='VOXEL', voxel_size=voxel)
    if smooth: apply_mod(o, 'SMOOTH', factor=0.5, iterations=smooth)
    if target and len(o.data.polygons) * 2 > target:
        apply_mod(o, 'DECIMATE', ratio=target / (len(o.data.polygons) * 2))
    return o

def displace(o, fn):
    me = o.data; me.update()
    normals = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, normals): v.co += n * fn(v.co)

PARTS = []
def finish(o, mat, color, bones, uv=14.0):
    """material, color por vértice, UV de caja y lista de huesos que la mueven"""
    me = o.data
    me.materials.clear(); me.materials.append(MAT[mat])
    for p in me.polygons: p.use_smooth = True
    col = me.color_attributes.get('Col') or me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for v in me.vertices:
        c = color(v.co) if callable(color) else lin(color)
        col.data[v.index].color = (*c, 1)
    me.color_attributes.active_color = col
    layer = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a, b = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
            layer.data[li].uv = (a * uv, b * uv)
    o['bones'] = bones
    PARTS.append(o); return o

def mixc(a, b, t):
    t = max(0, min(1, t)); return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))
def shade(base, co, amt=0.12, freq=18):
    f = 1 + noise.noise(co * freq) * amt
    return tuple(c * f for c in base)

S = (-1, 1)
# ───────── CABEZA ─────────
HC = Vector((0, -0.005, 1.665))
head = [ball(HC + Vector((0, 0.008, 0.012)), 0.108, (0.95, 1.04, 1.04), 4),
        ball(HC + Vector((0, -0.028, -0.045)), 0.074, (0.98, 1.0, 0.9)),
        ball(HC + Vector((0, -0.075, -0.082)), 0.028, (1.3, 0.9, 0.85)),
        tube([HC + Vector((0, -0.092, 0.012)), HC + Vector((0, -0.116, -0.022))], [0.009, 0.0125], 10),
        tube([(0, 0.012, 1.47), (0, 0.004, 1.59)], [0.056, 0.051], 16)]
for s in S:
    head.append(ball(HC + Vector((s * 0.043, -0.06, -0.018)), 0.03, (1, 0.85, 0.7)))
    head.append(tube([HC + Vector((s * 0.072, -0.01, -0.048)), HC + Vector((s * 0.018, -0.075, -0.088))], [0.022, 0.018], 10))
    head.append(ball(HC + Vector((s * 0.0125, -0.103, -0.026)), 0.0085))
    head.append(ball(HC + Vector((s * 0.036, -0.083, 0.034)), 0.018, (1.6, 0.7, 0.5)))
h = fuse(head, 0.0042, None, 3)
EYES = [HC + Vector((s * 0.0365, -0.0935, 0.012)) for s in S]
def carve(co):
    d = 0
    for e in EYES:
        q = co - e
        d -= 0.012 * math.exp(-((q.x / 0.017) ** 2 + (q.z / 0.0095) ** 2 + (q.y / 0.03) ** 2))
    q = co - (HC + Vector((0, -0.098, -0.052)))
    d -= 0.0028 * math.exp(-((q.x / 0.022) ** 2 + (q.z / 0.0022) ** 2 + (q.y / 0.03) ** 2))
    return d
displace(h, carve)
apply_mod(h, 'DECIMATE', ratio=min(1, 14000 / (len(h.data.polygons) * 2)))
skin = lin('#d9a27c')
def skin_color(co):
    c = shade(skin, co, 0.07, 90)
    for s in S:
        q = co - (HC + Vector((s * 0.05, -0.08, -0.025)))
        c = mixc(c, lin('#d4796a'), 0.45 * math.exp(-(q.length / 0.026) ** 2))
    q = co - (HC + Vector((0, -0.1, -0.052)))
    c = mixc(c, lin('#a8564e'), 0.9 * math.exp(-((q.x / 0.02) ** 4 + (q.z / 0.0075) ** 4 + (q.y / 0.03) ** 2)))
    q = co - (HC + Vector((0, -0.115, -0.022)))
    c = mixc(c, lin('#cf8270'), 0.35 * math.exp(-(q.length / 0.02) ** 2))
    return c
finish(h, 'skin', skin_color, ['neck', 'head'], 22)
for s, e in zip(S, EYES):
    c = e + Vector((0, 0.0075, 0))
    ic = c + Vector((0, -0.0118, 0))
    def eye_col(co, ic=ic):
        d = math.hypot(co.x - ic.x, co.z - ic.z)
        if co.y < ic.y + 0.004:
            if d < 0.0022: return lin('#0c0a09')
            if d < 0.0056: return mixc(lin('#6a4426'), lin('#2e1c10'), (d - 0.0022) / 0.0034)
        return lin('#e6dfd6')
    finish(ball(c, 0.0122, sub=4), 'gloss', eye_col, ['head'])
    for dz, r, col in ((0.0075, 0.0028, '#b07a5e'), (-0.0078, 0.0022, '#c08a6c')):   # párpados
        pts = [c + Vector((s * u * 0.016, -0.0112 + u * u * 0.006, dz * (1 - 0.7 * u * u))) for u in (-1, -0.5, 0, 0.5, 1)]
        finish(tube(pts, [r * 0.5, r, r, r, r * 0.5], 8), 'skin', col, ['head'])
    pts = [HC + Vector((s * x, y, z)) for x, y, z in ((0.015, -0.1035, 0.031), (0.036, -0.1035, 0.035), (0.057, -0.0945, 0.031))]
    finish(tube(pts, [0.0032, 0.003, 0.0012], 8, (1, 0.5)), 'hair', '#3a2618', ['head'])
    ear = [ball(HC + Vector((s * 0.103, 0.012, -0.006)), 0.028, (0.42, 0.75, 1.1))]
    finish(ear[0], 'skin', lambda co: shade(lin('#d18f70'), co, 0.08, 60), ['head'])
    finish(tube([HC + Vector((s * 0.112, 0.006, 0.012)), HC + Vector((s * 0.115, 0.022, 0.0)), HC + Vector((s * 0.11, 0.008, -0.022))], [0.004, 0.0045, 0.004], 8), 'skin', '#c98466', ['head'])

for dz, r, col, dy in ((-0.0475, 0.0036, '#b8685c', -0.102), (-0.0565, 0.0044, '#c27666', -0.0995)):
    pts = [HC + Vector((u * 0.0195, dy + u * u * 0.011, dz + (0.0014 * (1 - abs(u)) if dz > -0.05 else 0.0022 * u * u))) for u in (-1, -0.55, 0, 0.55, 1)]
    finish(tube(pts, [r * 0.25, r * 0.85, r, r * 0.85, r * 0.25], 10, (0.75, 1.0)), 'skin', col, ['head'])

# pelo: casquete + cientos de mechones
def hairline(co):
    q = co - HC
    front = 0.072 if q.y < -0.03 else (0.0 if q.y < 0.04 else -0.05)
    return q.z > front - 0.35 * max(0, q.y) + (0.012 if abs(q.x) > 0.085 and q.y < 0.02 else 0)
cap = ball(HC + Vector((0, 0.01, 0.018)), 0.113, (0.97, 1.05, 1.02), 5)
bm = bmesh.new(); bm.from_mesh(cap.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not hairline(v.co)], context='VERTS')
bm.to_mesh(cap.data); bm.free(); cap.data.update()
haircol = lin('#2e1d12')
finish(cap, 'hair', lambda co: shade(haircol, co, 0.3, 60), ['head'])
roots = [v.co.copy() for v in cap.data.vertices]
random.shuffle(roots)
strands = []
for i, p in enumerate(roots[:1300]):
    n = (p - (HC + Vector((0, 0.01, 0.018)))).normalized()
    comb = Vector((0.55, -0.75 if p.y < HC.y else 0.35, -0.35 if p.z < HC.z + 0.09 else 0.05))
    t = (comb - n * comb.dot(n)).normalized()
    t = (t + Vector((random.uniform(-.25, .25), random.uniform(-.25, .25), random.uniform(-.2, .2)))).normalized()
    L = random.uniform(0.038, 0.062)
    top = max(0, n.z)
    mid = p + n * (0.006 + 0.01 * top) + t * L * 0.5
    end = p + t * L + n * (-0.002 + 0.008 * top)
    if end.y < HC.y - 0.09 and end.z < HC.z + 0.065: end.z = HC.z + 0.065
    strands.append(tube([p, mid, end], [0.0046, 0.0038, 0.0014], 4, (1.8, 0.5)))
st = join(strands)
finish(st, 'hair', lambda co: shade(lin('#5a3a22'), co, 0.4, 75), ['head'])

# ───────── SUDADERA ─────────
def folds(co, centers, amp):
    d = noise.noise(co * 26) * 0.0022
    for cz, cx in centers:
        w = math.exp(-((co.z - cz) / 0.045) ** 2 - ((abs(co.x) - cx) / 0.09) ** 2)
        d += amp * w * math.sin(co.z * 190 + noise.noise(co * 14) * 5)
    return d
hood_col = lin('#c4512c')
torso = [tube([(0, 0.008, 0.965), (0, 0.004, 1.05), (0, 0, 1.16), (0, 0.004, 1.30), (0, 0.012, 1.40)], [0.150, 0.138, 0.148, 0.165, 0.128], 24, (1.04, 0.74)),
         tube([(-0.155, 0.01, 1.405), (0, 0.016, 1.425), (0.155, 0.01, 1.405)], [0.066, 0.072, 0.066], 16)]
for s in S:
    torso.append(tube([(s * 0.172, 0.01, 1.40), (s * 0.228, 0.01, 1.27), (s * 0.246, 0.012, 1.14)], [0.068, 0.054, 0.047], 16))
    torso.append(tube([(s * 0.246, 0.012, 1.14), (s * 0.262, -0.002, 1.00), (s * 0.270, -0.008, 0.905)], [0.048, 0.046, 0.034], 16))
tb = fuse(torso, 0.0065, 15000, 6)
displace(tb, lambda co: folds(co, [(1.14, 0.245), (1.04, 0.09), (1.0, 0.265)], 0.0035))
finish(tb, 'hoodie', lambda co: shade(hood_col, co, 0.1, 30), ['hips', 'torso', 'shL', 'shR', 'elL', 'elR'])
rib = lin('#9c3c20')
def ring(c, rx, ry, r, segs=40):
    pts = [(c[0] + math.cos(a) * rx, c[1] + math.sin(a) * ry, c[2]) for a in [i / segs * 6.2832 for i in range(segs + 1)]]
    return tube(pts, [r] * len(pts), 8)
finish(ring((0, 0.006, 0.975), 0.153, 0.113, 0.02), 'hoodie', lambda co: shade(rib, co, 0.12, 120), ['hips', 'torso'])
for s, el, sh in ((-1, 'elL', 'shL'), (1, 'elR', 'shR')):
    finish(ring((s * 0.270, -0.008, 0.905), 0.032, 0.032, 0.012, 24), 'hoodie', lambda co: shade(rib, co, 0.12, 120), [el])
# capucha caída y cuello
hd = fuse([ball((0, 0.105, 1.43), 0.10, (1.25, 0.62, 0.95)), ball((0, 0.118, 1.36), 0.07, (1.2, 0.55, 1.1)),
           ring((0, 0.014, 1.472), 0.082, 0.08, 0.028, 30)], 0.007, 3500, 5)
displace(hd, lambda co: noise.noise(co * 30) * 0.004)
finish(hd, 'hoodie', lambda co: shade(hood_col, co, 0.14, 28), ['torso'])
for s in S:
    a = [(s * 0.028, -0.078, 1.46), (s * 0.033, -0.118, 1.38), (s * 0.04, -0.126, 1.27)]
    finish(tube(a, [0.0042] * 3, 8), 'leather', '#e8e0cf', ['torso'])
    finish(ball((s * 0.0405, -0.127, 1.262), 0.007, (1, 1, 1.8)), 'gloss', '#8a8a86', ['torso'])
    finish(tube([(s * 0.05, -0.106, 1.135), (s * 0.108, -0.092, 1.05)], [0.0045, 0.0045], 8), 'hoodie', rib, ['torso', 'hips'])
finish(tube([(-0.05, -0.108, 1.138), (0.05, -0.108, 1.138)], [0.004, 0.004], 8), 'hoodie', rib, ['torso'])

# ───────── MOCHILA ─────────
pack = lin('#3d6478')
bp = join([box((0, 0.178, 1.20), (0.25, 0.13, 0.33), 0.052), box((0, 0.247, 1.13), (0.18, 0.05, 0.14), 0.022)])
finish(bp, 'leather', lambda co: shade(pack, co, 0.16, 22), ['torso'])
finish(tube([(-0.11, 0.245, 1.24), (-0.05, 0.26, 1.30), (0.05, 0.26, 1.30), (0.11, 0.245, 1.24)], [0.004] * 4, 8), 'gloss', '#20242a', ['torso'])
finish(tube([(-0.04, 0.17, 1.365), (-0.025, 0.17, 1.40), (0.025, 0.17, 1.40), (0.04, 0.17, 1.365)], [0.008] * 4, 8), 'leather', '#1f2b36', ['torso'])
for s in S:
    finish(tube([(s * 0.088, 0.13, 1.36), (s * 0.108, 0.03, 1.495), (s * 0.118, -0.07, 1.43), (s * 0.118, -0.122, 1.30), (s * 0.135, -0.104, 1.16), (s * 0.13, 0.03, 1.07), (s * 0.095, 0.14, 1.07)],
                [0.017] * 7, 10, (1.2, 0.42)), 'leather', '#233a47', ['torso'])

# ───────── PANTALÓN ─────────
jeans = lin('#34486b')
legs = [ball((0, 0.012, 0.915), 0.135, (1.04, 0.80, 0.72), 4)]
for s in S:
    legs.append(tube([(s * 0.082, 0.012, 0.92), (s * 0.095, 0.004, 0.72), (s * 0.098, -0.002, 0.50)], [0.088, 0.068, 0.054], 18))
    legs.append(tube([(s * 0.098, -0.002, 0.50), (s * 0.1, 0.01, 0.34), (s * 0.102, 0.012, 0.105)], [0.056, 0.055, 0.046], 18))
lg = fuse(legs, 0.0065, 11000, 5)
displace(lg, lambda co: folds(co, [(0.50, 0.098), (0.16, 0.10), (0.83, 0.09)], 0.0032))
def jeans_col(co):
    c = shade(jeans, co, 0.14, 38)
    worn = math.exp(-((co.z - 0.70) / 0.14) ** 2) + math.exp(-((co.z - 0.48) / 0.06) ** 2)
    if co.y < 0: c = mixc(c, lin('#7b93b4'), 0.45 * min(1, worn))
    return c
finish(lg, 'denim', jeans_col, ['hips', 'hipL', 'hipR', 'knL', 'knR'])
for s, kn in ((-1, 'knL'), (1, 'knR')):
    finish(ring((s * 0.102, 0.012, 0.118), 0.05, 0.05, 0.009, 24), 'denim', '#2a3a58', [kn])
finish(ring((0, 0.012, 0.952), 0.138, 0.104, 0.012), 'leather', '#3b2718', ['hips'])
finish(box((0, -0.103, 0.952), (0.04, 0.012, 0.03), 0.004), 'gloss', '#b9a67a', ['hips'])

# ───────── MANOS ─────────
for s, el in ((-1, 'elL'), (1, 'elR')):
    w = Vector((s * 0.272, -0.01, 0.885))
    parts = [tube([w + Vector((0, 0, 0.02)), w + Vector((s * 0.002, -0.002, -0.015)), w + Vector((s * 0.003, -0.002, -0.045))], [0.026, 0.031, 0.029], 14, (0.62, 1.12))]
    for i, (dy, L) in enumerate(((-0.025, 0.052), (-0.008, 0.06), (0.010, 0.056), (0.027, 0.043))):
        b = w + Vector((s * 0.003, dy, -0.052))
        parts.append(tube([b, b + Vector((-s * 0.002, dy * 0.12, -L * 0.55)), b + Vector((-s * 0.012, dy * 0.18, -L))], [0.0102, 0.0092, 0.0078], 10))
    tb0 = w + Vector((-s * 0.008, -0.03, -0.012))
    parts.append(tube([tb0, tb0 + Vector((-s * 0.01, -0.016, -0.025)), tb0 + Vector((-s * 0.014, -0.02, -0.05))], [0.0135, 0.011, 0.009], 10))
    hand = fuse(parts, 0.0032, 2600, 2)
    finish(hand, 'skin', lambda co: shade(skin, co, 0.09, 70), [el], 22)

# ───────── ZAPATILLAS ─────────
for s, ft in ((-1, 'ftL'), (1, 'ftR')):
    x = s * 0.102
    up = fuse([tube([(x, 0.035, 0.065), (x, -0.045, 0.06), (x, -0.125, 0.048)], [0.058, 0.056, 0.043], 18, (1, 0.85)),
               tube([(x, 0.02, 0.07), (x, 0.014, 0.12)], [0.057, 0.05], 16)], 0.0045, 2200, 4)
    finish(up, 'leather', lambda co: shade(lin('#e9e6dd') if co.y > -0.105 else lin('#b9b4a8'), co, 0.07, 40), [ft])
    sole = fuse([tube([(x, 0.05, 0.024), (x, -0.05, 0.022), (x, -0.135, 0.025)], [0.058, 0.063, 0.05], 20, (1.0, 1.0))], 0.005, 1400, 3)
    for v in sole.data.vertices: v.co.z = max(0.001, min(0.04, v.co.z))
    finish(sole, 'leather', lambda co: lin('#8d6a45') if co.z < 0.012 else lin('#f2f0ea'), [ft])
    for i in range(4):
        y = -0.03 - i * 0.022; z = 0.118 - i * 0.009
        finish(tube([(x - 0.026, y, z - 0.012), (x, y - 0.006, z), (x + 0.026, y, z - 0.012)], [0.004] * 3, 6), 'leather', '#2c2c30', [ft])
    finish(ring((x, 0.016, 0.122), 0.049, 0.05, 0.009, 24), 'leather', '#d8532f', [ft])

# ───────── ESQUELETO ─────────
BONES = {  # nombre: (cabeza, padre, segmento de influencia)
    'hips':  ((0, 0.008, 0.93), None,   [(0, 0, 0.88), (0, 0, 0.99)]),
    'torso': ((0, 0.008, 1.03), 'hips', [(0, 0, 1.10), (0, 0, 1.40)]),
    'neck':  ((0, 0.008, 1.47), 'torso', [(0, 0, 1.49), (0, 0, 1.54)]),
    'head':  ((0, 0.008, 1.57), 'neck', [(0, 0, 1.60), (0, 0, 1.78)]),
}
for s, L in ((-1, 'L'), (1, 'R')):
    BONES['sh' + L] = ((s * 0.19, 0.01, 1.39), 'torso', [(s * 0.205, 0.01, 1.35), (s * 0.245, 0.012, 1.17)])
    BONES['el' + L] = ((s * 0.246, 0.012, 1.14), 'sh' + L, [(s * 0.25, 0.01, 1.11), (s * 0.275, -0.01, 0.82)])
    BONES['hip' + L] = ((s * 0.092, 0.01, 0.90), 'hips', [(s * 0.092, 0.01, 0.82), (s * 0.098, 0, 0.53)])
    BONES['kn' + L] = ((s * 0.098, -0.002, 0.50), 'hip' + L, [(s * 0.098, 0, 0.47), (s * 0.102, 0.01, 0.13)])
    BONES['ft' + L] = ((s * 0.102, 0.012, 0.09), 'kn' + L, [(s * 0.102, 0.02, 0.06), (s * 0.102, -0.12, 0.04)])

def segdist(p, a, b):
    a, b = Vector(a), Vector(b); ab = b - a
    t = max(0, min(1, (p - a).dot(ab) / ab.length_squared))
    return (p - a - ab * t).length

for o in PARTS:
    names = list(o['bones'])
    groups = {n: o.vertex_groups.new(name=n) for n in names}
    for v in o.data.vertices:
        p = v.co
        cand = names
        if p.x < -0.02: cand = [n for n in names if not (n[-1] == 'R' and n != 'shR' or n == 'shR')] or names
        elif p.x > 0.02: cand = [n for n in names if not n.endswith('L')] or names
        ds = []
        for n in cand:
            d = segdist(p, *BONES[n][2])
            if n.startswith(('sh', 'el')) and abs(p.x) < 0.165 and p.z < 1.33 and len(names) > 1: d += 0.35   # el costado no sigue al brazo
            if n in ('torso', 'hips') and abs(p.x) > 0.215 and p.z < 1.33 and 'elL' in names: d += 0.35
            if n == 'torso' and 'elL' in names: d -= 0.07      # el tronco es ancho
            if n == 'hips' and len(names) > 1: d -= 0.06
            ds.append((max(d, 0.004), n))
        ds.sort()
        w = [(1 / d ** 7, n) for d, n in ds[:3]]
        tot = sum(k for k, _ in w)
        for k, n in w:
            if k / tot > 0.015: groups[n].add([v.index], k / tot, 'REPLACE')

body = join(PARTS)
body.name = 'hero'
arm = bpy.data.armatures.new('rig'); rig = bpy.data.objects.new('rig', arm)
bpy.context.scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig; bpy.ops.object.mode_set(mode='EDIT')
for n, (h0, parent, _) in BONES.items():
    e = arm.edit_bones.new(n); e.head = h0; e.tail = Vector(h0) + Vector((0, 0, 0.08)); e.roll = 0
    if parent: e.parent = arm.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
body.parent = rig
body.modifiers.new('rig', 'ARMATURE').object = rig
print('TRIS', sum(len(p.vertices) - 2 for p in body.data.polygons))

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'hero.glb'), export_format='GLB', export_yup=True,
                          export_skins=True, export_animations=False, export_tangents=False,
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'hero.blend'), compress=True)

# vista previa
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = 32; sc.cycles.device = 'CPU'
sc.render.resolution_x = 1000; sc.render.resolution_y = 800
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.45, 0.6, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.5; sun.rotation_euler = (math.radians(48), 0, math.radians(30)); sc.collection.objects.link(sun)
def shot(name, pos, target, lens):
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); c.data.lens = lens
    c.location = pos; c.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler(); sc.camera = c
    sc.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True)
shot('hero-full.png', (1.6, -3.6, 1.35), (0, 0, 0.93), 62)
shot('hero-face.png', (0.3, -0.9, 1.68), (0, 0, 1.63), 80)
