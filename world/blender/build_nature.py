"""Árboles (roble, abedul, cerezo) con tronco ramificado y copa de tarjetas de hojas, y rocas."""
import sys, math, random
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import *
import numpy as np

reset()

def tube(bm, uv, pts, radii, segs, mat, v_scale=1.0, u_tiles=2):
    """Tubo suave a lo largo de una polilínea (tronco/rama) con UV cilíndrica."""
    rings, length = [], 0.0
    prev_side = None
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = d.orthogonal().normalized() if prev_side is None else (prev_side - d * prev_side.dot(d)).normalized()
        prev_side = side
        other = d.cross(side).normalized()
        if i: length += (p - pts[i - 1]).length
        ring = []
        for s in range(segs):
            a = s / segs * 2 * math.pi
            # raíces/estrías: el radio varía alrededor, más en la base
            flare = 1 + (0.45 * max(0, 1 - p.z / 0.7)) * max(0, math.sin(a * 5 + 1.3)) + 0.05 * math.sin(a * 7 + i)
            ring.append(bm.verts.new(p + (side * math.cos(a) + other * math.sin(a)) * radii[i] * flare))
        rings.append((ring, length))
    for (r0, l0), (r1, l1) in zip(rings, rings[1:]):
        for s in range(segs):
            f = bm.faces.new((r0[s], r0[(s + 1) % segs], r1[(s + 1) % segs], r1[s]))
            f.material_index = mat; f.smooth = True
            for l, (u, v) in zip(f.loops, ((s, l0), (s + 1, l0), (s + 1, l1), (s, l1))):
                l[uv].uv = (u / segs * u_tiles, v * v_scale)

def bez(p0, p1, p2, n):
    return [p0.lerp(p1, t).lerp(p1.lerp(p2, t), t) for t in (i / (n - 1) for i in range(n))]

def build_tree(kind, seed, height, crown_r, crown_h, trunk_r, cards, card_size, bark_uv):
    rng = random.Random(seed)
    bark = pbr_material(f'bark_{kind}', f'bark_{kind}')
    leaves = pbr_material(f'leaves_{kind}', tex=f'{TEX}/leaves_{kind}.png', alpha_clip=True)

    # ── tronco y ramas
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UV0')
    top = Vector((rng.uniform(-.25, .25), rng.uniform(-.25, .25), height))
    mid = Vector((rng.uniform(-.35, .35), rng.uniform(-.35, .35), height * 0.5))
    trunk = bez(Vector((0, 0, -0.1)), mid, top, 14)
    tube(bm, uv, trunk, [trunk_r * (1 - 0.62 * i / 13) for i in range(14)], 18, 0, bark_uv)
    tips = []
    crown_c = Vector((0, 0, height + crown_h * 0.25))
    nb = 9
    for b in range(nb):
        t = 0.45 + 0.55 * (b / nb)
        start = trunk[int(t * 13)]
        a = b * 2.39996 + rng.random()
        end = crown_c + Vector((math.cos(a) * crown_r * rng.uniform(.5, .9), math.sin(a) * crown_r * rng.uniform(.5, .9), rng.uniform(-.35, .5) * crown_h))
        ctrl = start.lerp(end, 0.45) + Vector((0, 0, 0.55))
        pts = bez(start, ctrl, end, 9)
        r0 = trunk_r * (0.46 - 0.16 * t)
        tube(bm, uv, pts, [r0 * (1 - 0.82 * i / 8) for i in range(9)], 9, 0, bark_uv, u_tiles=1)
        tips.append(end)
        for k in range(3):    # ramillas
            s = pts[rng.randrange(4, 8)]
            e = s + Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.2, .9))).normalized() * rng.uniform(.6, 1.2)
            tube(bm, uv, bez(s, s.lerp(e, .5) + Vector((0, 0, .2)), e, 5), [r0 * 0.3, r0 * .24, r0 * .18, r0 * .12, 0.008], 6, 0, bark_uv, u_tiles=1)
            tips.append(e)
    me = bpy.data.meshes.new(f'trunk_{kind}'); bm.to_mesh(me); bm.free(); me.materials.append(bark)
    trunk_ob = bpy.data.objects.new(f'trunk', me); bpy.context.scene.collection.objects.link(trunk_ob)

    # ── copa: tarjetas de hojas curvadas, repartidas en la superficie y alrededor de las puntas
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UV0')
    centers = []
    for t in tips:
        for k in range(3):
            centers.append(t + Vector((rng.gauss(0, .3), rng.gauss(0, .3), rng.gauss(0, .25))))
    while len(centers) < cards:
        z = rng.uniform(-0.7, 1.0); a = rng.random() * 6.283
        rr = math.sqrt(max(0, 1 - z * z)) * rng.uniform(.55, 1.0)
        centers.append(crown_c + Vector((math.cos(a) * rr * crown_r, math.sin(a) * rr * crown_r, z * crown_h * 0.72)))
    normals = []
    for c in centers[:cards]:
        out = (c - crown_c); out = out.normalized() if out.length > 0.01 else Vector((0, 0, 1))
        n = (out + Vector((rng.uniform(-.6, .6), rng.uniform(-.6, .6), rng.uniform(-.2, .8)))).normalized()
        t1 = n.orthogonal().normalized(); t2 = n.cross(t1)
        rot = rng.random() * 6.283
        ax = t1 * math.cos(rot) + t2 * math.sin(rot); ay = n.cross(ax)
        s = card_size * rng.uniform(.75, 1.25) / 2
        grid = {}
        for i in range(3):
            for j in range(3):
                u, v = i / 2, j / 2
                p = c + ax * (u - .5) * 2 * s + ay * (v - .5) * 2 * s - n * (((u - .5) ** 2 + (v - .5) ** 2) * s * 0.9)
                grid[(i, j)] = bm.verts.new(p)
        for i in range(2):
            for j in range(2):
                f = bm.faces.new((grid[(i, j)], grid[(i + 1, j)], grid[(i + 1, j + 1)], grid[(i, j + 1)]))
                f.smooth = True
                for l, (a_, b_) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    l[uv].uv = (a_ / 2, b_ / 2)
    me = bpy.data.meshes.new(f'canopy_{kind}'); bm.to_mesh(me); bm.free(); me.materials.append(leaves)
    # normales esféricas: la copa se ilumina como un volumen y no como planos sueltos
    cc = crown_c + Vector((0, 0, -crown_h * 0.25))
    me.normals_split_custom_set_from_vertices([((v.co - cc).normalized() + Vector((0, 0, .25))).normalized() for v in me.vertices])
    # oclusión por profundidad en color de vértice (interior de la copa más oscuro)
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, v in enumerate(me.vertices):
        d = v.co - crown_c
        depth = math.sqrt((d.x / crown_r) ** 2 + (d.y / crown_r) ** 2 + (d.z / (crown_h * .8)) ** 2)
        k = min(1.0, max(0.0, 0.28 + 0.72 * depth ** 1.5)) * min(1.0, max(.55, 0.85 + d.z / crown_h * 0.4))
        col.data[i].color = (k, k, k, 1)
    canopy_ob = bpy.data.objects.new('canopy', me); bpy.context.scene.collection.objects.link(canopy_ob)
    # conectar el color de vértice para que el exportador lo incluya
    nt = leaves.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mix.inputs['A']); nt.links.new(attr.outputs['Color'], mix.inputs['B']); nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    cut = nt.nodes.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = 0.5
    nt.links.new(tex.outputs['Alpha'], cut.inputs[0]); nt.links.new(cut.outputs[0], bsdf.inputs['Alpha'])
    return trunk_ob, canopy_ob

out = os.path.join(HERE, 'out')
os.makedirs(out, exist_ok=True)
specs = [
    #  tipo     semilla alto  radio copa  alto copa  r tronco  tarjetas  tam   uv
    ('oak',    3,  3.9, 2.9, 2.9, 0.36, 330, 1.25, 0.55),
    ('birch',  8,  5.0, 2.0, 3.6, 0.22, 300, 1.0, 0.6),
    ('cherry', 15, 3.3, 2.6, 2.2, 0.27, 280, 1.1, 0.7),
]
all_obs = []
for i, (kind, *a) in enumerate(specs):
    tr, ca = build_tree(kind, *a)
    export_glb(f'{out}/tree_{kind}.glb', [tr, ca])
    tr.location.x = ca.location.x = (i - 1) * 7.5
    all_obs += [tr, ca]

# ── rocas
rock_mat = pbr_material('rock', 'rock')
rocks = []
for k in range(3):
    b = bmesh.new(); uv = b.loops.layers.uv.new('UV0')
    bmesh.ops.create_icosphere(b, subdivisions=5, radius=1.0)
    rng = random.Random(40 + k)
    from mathutils import noise as mn
    off = Vector((rng.random() * 9, rng.random() * 9, rng.random() * 9))
    planes = [(Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-.3, 1))).normalized(), rng.uniform(.62, .9)) for _ in range(11)]
    for v in b.verts:
        p = v.co.copy()
        for n, d in planes:           # cortes planos: facetas de roca
            e = p.dot(n) - d
            if e > 0: p -= n * e * 0.93
        p *= 1 + 0.22 * mn.fractal(p * 1.4 + off, 0.9, 2.0, 5) + 0.05 * mn.fractal(p * 6 + off, 0.8, 2.0, 4)
        p = Vector((p.x * (0.75 + 0.12 * k), p.y * (0.62 + 0.05 * k), p.z * 0.48))
        if p.z < -0.1: p.z = -0.1 + (p.z + 0.1) * 0.1
        v.co = p
    b.normal_update()
    Builder._box_uv(b, 0.75)
    for f in b.faces: f.smooth = True
    me = bpy.data.meshes.new(f'rock{k}'); b.to_mesh(me); b.free(); me.materials.append(rock_mat)
    me.set_sharp_from_angle(angle=math.radians(38))
    ob = bpy.data.objects.new(f'rock{k}', me); bpy.context.scene.collection.objects.link(ob); rocks.append(ob)
export_glb(f'{out}/rocks.glb', rocks)
for k, o in enumerate(rocks): o.location = ((k - 1) * 2.6, -5.5, 0)

bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=f'{out}/naturaleza.blend', compress=True)
if '--preview' in sys.argv:
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.1))
    bpy.context.object.data.materials.append(pbr_material('g', color=hexc('#5d7a35'), rough=1))
    preview(os.path.join(HERE, 'out', 'blender-nature.png'), (0, -26, 7.5), (0, 0, 3.0), samples=24)
