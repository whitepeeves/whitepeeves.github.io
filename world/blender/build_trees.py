"""Árboles (roble, abedul, cerezo, pino): tronco, ramas y copa de ramitas con hojas."""
import sys, math, random
sys.path.insert(0, '/home/claude/assets')
from bl_common import *
import numpy as np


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

def card(bm, uv, base, axis, side, size, width, bend, cols, shade):
    """Ramita: nace en `base`, crece según `axis`; doblada en dos tramos."""
    n = axis.cross(side).normalized()
    rows = []
    for i, t in enumerate((0.0, 0.55, 1.0)):
        c = base + axis * size * t - n * bend * size * t * t
        rows.append((bm.verts.new(c - side * width / 2), bm.verts.new(c + side * width / 2), t))
    for (l0, r0, t0), (l1, r1, t1) in zip(rows, rows[1:]):
        f = bm.faces.new((l0, r0, r1, l1)); f.smooth = True
        for l, q in zip(f.loops, ((0, t0), (1, t0), (1, t1), (0, t1))): l[uv].uv = q
    for l, r, _ in rows: shade[l] = shade[r] = cols

def build_tree(kind, seed, height, crown_r, crown_h, trunk_r, clumps, cards, card_size, clump_r, bark_uv):
    rng = random.Random(seed)
    bark = pbr_material(f'bark_{kind}', f'bark_{kind if kind != "pine" else "oak"}')
    leaves = pbr_material(f'leaves_{kind}', tex=f'{TEX}/leaves_{kind}.png', alpha_clip=True)
    wood = bmesh.new(); wuv = wood.loops.layers.uv.new('UV0')
    leaf = bmesh.new(); luv = leaf.loops.layers.uv.new('UV0')
    shade = {}
    UP = Vector((0, 0, 1))
    pine = kind == 'pine'
    top = Vector((rng.uniform(-.25, .25), rng.uniform(-.25, .25), height if not pine else height + crown_h))
    mid = Vector((rng.uniform(-.3, .3), rng.uniform(-.3, .3), height * 0.5)) if not pine else top * 0.5
    trunk = bez(Vector((0, 0, -0.1)), mid, top, 14)
    tube(wood, wuv, trunk, [trunk_r * (1 - (0.62 if not pine else 0.95) * i / 13) for i in range(14)], 10, 0, bark_uv)
    cc = Vector((0, 0, height + crown_h * 0.25))

    if pine:
        levels = 24
        for lv in range(levels):
            t = lv / (levels - 1)
            z = 1.9 + t * (top.z - 2.1)
            L = (1 - t) ** 0.85 * crown_r + 0.45
            n = 9 if t < 0.6 else 7
            for k in range(n):
                a = k / n * 6.283 + lv * 0.8 + rng.uniform(-.2, .2)
                d = Vector((math.cos(a), math.sin(a), rng.uniform(-.12, .12) + t * 0.35)).normalized()
                base = Vector((0, 0, z + rng.uniform(-.15, .15)))
                side = d.cross(UP).normalized()
                side = (side + UP * rng.uniform(-.35, .35)).normalized()
                ln = L * rng.uniform(.8, 1.15)
                # en esta textura el eje va en horizontal: se intercambian las coordenadas
                rows = []
                for u in (0.0, 0.5, 1.0):
                    c = base + d * ln * u + UP * (0.05 - 0.34 * u * u) * ln * (1 - t * .5)
                    w = ln * 0.7
                    rows.append((leaf.verts.new(c - side * w / 2), leaf.verts.new(c + side * w / 2), u))
                k_ = 0.55 + 0.45 * t + rng.uniform(-.06, .06)
                for (l0, r0, u0), (l1, r1, u1) in zip(rows, rows[1:]):
                    f = leaf.faces.new((l0, r0, r1, l1)); f.smooth = True
                    for l, q in zip(f.loops, ((u0, 0), (u0, 1), (u1, 1), (u1, 0))): l[luv].uv = q
                for i, (l, r, u) in enumerate(rows):
                    v = min(1, k_ * (0.7 + 0.45 * u)); shade[l] = shade[r] = v
                if lv % 2 == 0 and k % 2 == 0:
                    tube(wood, wuv, [base, base + d * ln * .6 + UP * -.08], [0.05 * (1 - t) + .015, .008], 5, 0, bark_uv, u_tiles=1)
        # la punta
        for k in range(5):
            a = k / 5 * 6.283
            side = Vector((math.cos(a), math.sin(a), 0))
            rows = []
            for u in (0.0, 1.0):
                c = Vector((0, 0, top.z - 1.0 + u * 1.5)); w = 0.55
                rows.append((leaf.verts.new(c - side * 0), leaf.verts.new(c + side * w * (1 - u * .5)), u))
            (l0, r0, u0), (l1, r1, u1) = rows
            f = leaf.faces.new((l0, r0, r1, l1))
            for l, q in zip(f.loops, ((0, .5), (0, 1), (1, 1), (1, .5))): l[luv].uv = q
            for v in (l0, r0, l1, r1): shade[v] = 0.95
    else:
        centers = []
        tries = 0
        while len(centers) < clumps and tries < 4000:
            tries += 1
            z = rng.uniform(-0.75, 1.0); a = rng.random() * 6.283
            rr = math.sqrt(max(0, 1 - z * z)) * rng.uniform(.5, .95)
            c = cc + Vector((math.cos(a) * rr * crown_r, math.sin(a) * rr * crown_r, z * crown_h * 0.62))
            if all((c - o).length > clump_r * (1.15 if tries < 2500 else 0.7) for o in centers): centers.append(c)
        for bi, c in enumerate(centers):
            t = max(0.42, min(0.98, (c.z - 0.9 - rng.uniform(0, 1.0)) / height))
            start = trunk[int(t * 13)]
            ctrl = start.lerp(c, 0.45) + Vector((0, 0, 0.5 if kind != 'birch' else 1.0))
            pts = bez(start, ctrl, c, 8)
            r0 = trunk_r * (0.42 - 0.2 * t)
            tube(wood, wuv, pts, [r0 * (1 - 0.85 * i / 7) for i in range(8)], 5, 0, bark_uv, u_tiles=1)
            for k in range(3):
                s0 = pts[rng.randrange(4, 7)]
                e = c + Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, .7))).normalized() * clump_r * .8
                tube(wood, wuv, [s0, s0.lerp(e, .5) + Vector((0, 0, .12)), e], [r0 * .22, r0 * .12, 0.006], 3, 0, bark_uv, u_tiles=1)
            for k in range(cards):
                d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized()
                rad = rng.uniform(.25, 1.0) ** 0.5
                p = c + Vector((d.x, d.y, d.z * 0.75)) * clump_r * rad
                grow = (d * 0.8 + (p - cc).normalized() * 0.5)
                if kind == 'birch': grow = grow * 0.6 + Vector((0, 0, -0.9))      # ramillas colgantes
                else: grow += Vector((0, 0, rng.uniform(-.35, .25)))
                grow.normalize()
                side = grow.cross(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1)))).normalized()
                sz = card_size * rng.uniform(.75, 1.2)
                depth = ((p - cc).x / crown_r) ** 2 + ((p - cc).y / crown_r) ** 2 + ((p - cc).z / (crown_h * .7)) ** 2
                k_ = min(1.0, 0.38 + 0.6 * math.sqrt(depth)) * min(1.0, max(.6, 0.88 + (p.z - c.z) / clump_r * 0.22))
                card(leaf, luv, p - grow * sz * 0.5, grow, side, sz, sz, rng.uniform(.05, .28), k_, shade)

    me = bpy.data.meshes.new(f'trunk_{kind}'); wood.to_mesh(me); wood.free(); me.materials.append(bark)
    trunk_ob = bpy.data.objects.new('trunk', me); bpy.context.scene.collection.objects.link(trunk_ob)
    leaf.verts.index_update(); leaf.verts.ensure_lookup_table()
    cols = [shade[v] for v in leaf.verts]
    me = bpy.data.meshes.new(f'canopy_{kind}'); leaf.to_mesh(me); leaf.free(); me.materials.append(leaves)
    # normales del volumen de la copa: se ilumina como una masa y no como planos sueltos
    if pine:
        me.normals_split_custom_set_from_vertices([(Vector((v.co.x, v.co.y, 0)).normalized() + Vector((0, 0, .75))).normalized() for v in me.vertices])
    else:
        c0 = cc + Vector((0, 0, -crown_h * 0.25))
        me.normals_split_custom_set_from_vertices([((v.co - c0).normalized() + Vector((0, 0, .3))).normalized() for v in me.vertices])
    col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, k in enumerate(cols): col.data[i].color = (k, k, k, 1)
    canopy_ob = bpy.data.objects.new('canopy', me); bpy.context.scene.collection.objects.link(canopy_ob)
    nt = leaves.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1.0
    nt.links.new(tex.outputs['Color'], mix.inputs['A']); nt.links.new(attr.outputs['Color'], mix.inputs['B']); nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    cut = nt.nodes.new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = 0.5
    nt.links.new(tex.outputs['Alpha'], cut.inputs[0]); nt.links.new(cut.outputs[0], bsdf.inputs['Alpha'])
    return trunk_ob, canopy_ob

out = '/home/claude/assets/out'
os.makedirs(out, exist_ok=True)
specs = [
    #  tipo     semilla alto  radio copa  alto copa  r tronco  matas tarjetas  tam  r mata  uv
    ('oak',    3,  3.7, 3.1, 3.2, 0.36, 22, 30, 1.05, 0.85, 0.55),
    ('birch',  8,  5.2, 2.0, 3.8, 0.21, 20, 26, 0.95, 0.65, 0.6),
    ('cherry', 15, 3.0, 2.8, 2.4, 0.26, 18, 30, 0.95, 0.75, 0.7),
    ('pine',   21, 2.0, 2.7, 7.0, 0.30, 0, 0, 0, 0, 0.55),
]
for kind, *a in specs:
    reset()
    tr, ca = build_tree(kind, *a)
    export_glb(f'{out}/tree_{kind}.glb', [tr, ca])
    print(kind, 'triángulos', sum(len(p.vertices) - 2 for p in ca.data.polygons), sum(len(p.vertices) - 2 for p in tr.data.polygons))
