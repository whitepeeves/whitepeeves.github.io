"""Personaje: cuerpo del avatar Male_Adult_05 y cabeza y pelo del Male_Adult_06 de Microsoft Rocketbox (MIT), con mochila
modelada aquí. Animaciones: capturas de Rocketbox (andar, correr, quieto, sentado) y de la base de CMU (saltos, valla,
voltereta, escalera y subirse a un saliente; mocap.cs.cmu.edu, uso libre).
Uso: python3 build_avatar.py <carpeta Rocketbox> <carpeta con los .bvh de CMU>"""
import os, sys, math, random
import bpy, bmesh
import numpy as np
from PIL import Image
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
RB = os.path.join(sys.argv[1], 'Assets'); CMU = sys.argv[2]; sys.path.insert(0, CMU)
from bvh import load as load_bvh
AD = lambda n: os.path.join(RB, f'Avatars/Adults/Male_Adult_{n}')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = 30

def import_fbx(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]
def pair(n):
    objs = import_fbx(os.path.join(AD(n), f'Export/Male_Adult_{n}.fbx'))
    return next(o for o in objs if o.type == 'ARMATURE'), next(o for o in objs if o.type == 'MESH')
rig, body = pair('05'); rig6, head = pair('06')

# ── del 05 se queda la ropa; del 06, cabeza y pelo, llevados al hueso de la cabeza del 05
def keep(o, parts):
    idx = {i for i, s in enumerate(o.material_slots) if any(p in s.material.name.lower() for p in parts)}
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in idx], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(o.data); bm.free()
keep(body, ['body']); keep(head, ['head', 'opacity'])
world_rest = lambda r, b: r.matrix_world @ r.data.bones[b].matrix_local
move = world_rest(rig, 'Bip01 Neck') @ world_rest(rig6, 'Bip01 Neck').inverted()
print('cuello 05', world_rest(rig, 'Bip01 Neck').to_translation()[:], '06', world_rest(rig6, 'Bip01 Neck').to_translation()[:])
shift = Matrix.Translation(move.to_translation() if False else world_rest(rig, 'Bip01 Head').to_translation() - world_rest(rig6, 'Bip01 Head').to_translation())
head.data.transform(body.matrix_world.inverted() @ shift @ head.matrix_world)
head.parent = None; head.matrix_world = body.matrix_world.copy()
for m in list(head.modifiers): head.modifiers.remove(m)

def image(folder, name, size, space='sRGB'):
    p = os.path.join(OUT, name.replace('.tga', '.png'))
    with Image.open(os.path.join(folder, 'Textures', name)) as src:
        if max(src.size) > size: src = src.resize((size, size), Image.LANCZOS)
        src.save(p)
    out = bpy.data.images.load(p); out.colorspace_settings.name = space
    return out
def material(m, folder, code, part, size):
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], out.inputs[0])
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = image(folder, f'{code}_{part}_color.tga', size); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = {'head': 0.52, 'body': 0.86, 'opacity': 0.6}[part]
    m.name = 'avatar_' + part
    if part == 'opacity': nt.links.new(t.outputs['Alpha'], b.inputs['Alpha']); m.use_backface_culling = False
    else:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = image(folder, f'{code}_{part}_normal.tga', size, 'Non-Color')
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
for s in body.material_slots:
    if 'body' in s.material.name.lower(): material(s.material, AD('05'), 'm009', 'body', 2048)
for s in head.material_slots:
    n = s.material.name.lower()
    if 'head' in n: material(s.material, AD('06'), 'm011', 'head', 1024)
    elif 'opacity' in n: material(s.material, AD('06'), 'm011', 'opacity', 1024)

# ── mochila de lona y cuero: cuerpo, tapa, bolsillos, hebillas, manta enrollada y tirantes que siguen el pecho
def plain(name, color, rough, metal=0, lib=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if lib: m['lib'] = lib
    return m
MATS = {'canvas': plain('bag_canvas', (0.21, 0.19, 0.10), 0.92), 'leather': plain('bag_leather', (0.115, 0.05, 0.022), 0.55), 'brass': plain('bag_brass', (0.62, 0.42, 0.16), 0.35, 0.9), 'blanket': plain('bag_blanket', (0.33, 0.075, 0.05), 0.97), 'rope': plain('bag_rope', (0.42, 0.32, 0.18), 0.95)}
wm = body.matrix_world; tree = BVHTree.FromPolygons([wm @ v.co for v in body.data.vertices], [p.vertices[:] for p in body.data.polygons])
def ray(o, d, dist=2.0):
    h = tree.ray_cast(Vector(o), Vector(d).normalized(), dist); return h[0], h[1]
z2 = world_rest(rig, 'Bip01 Spine2').to_translation().z; print('Spine2', z2, 'espalda', ray((0, 1, z2), (0, -1, 0))[0])
pieces = []
def add(bm, mat, bone=None):
    me = bpy.data.meshes.new('pieza'); bm.normal_update(); bm.to_mesh(me); bm.free(); me.materials.append(MATS[mat])
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('pieza', me); sc.collection.objects.link(o); pieces.append((o, bone)); return o
def soft(cx, cy, cz, sx, sy, sz, mat, puff=0.35, seed=0, rot=(0, 0, 0), cuts=9, crumple=0.0045, bevel=0.35, bone='Bip01 Spine2'):
    """bulto blando: caja muy redondeada con arrugas"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    M = Matrix.Translation((cx, cy, cz)) @ (Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z'))
    uv = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        a = max(range(3), key=lambda k: abs(f.calc_center_median()[k]))
        for l in f.loops: q = l.vert.co; l[uv].uv = [((q.y * sy, q.z * sz), (q.x * sx, q.z * sz), (q.x * sx, q.y * sy))[a][k] * 4 for k in (0, 1)]
    for v in bm.verts:
        q = v.co.copy(); n = q.normalized() * 1.18; p = 5.0
        r = (abs(q.x) ** p + abs(q.y) ** p + abs(q.z) ** p) ** (1 / p); q = q / r # superelipsoide
        q = q.lerp(q.normalized() * 1.1, puff * bevel)
        w = math.sin(q.x * 7 + q.z * 9 + seed) * math.sin(q.z * 13 - q.y * 5 + seed * 2) + 0.5 * math.sin(q.x * 19 + seed) * math.sin(q.z * 23 + q.y * 17)
        s = Vector((q.x * sx, q.y * sy, q.z * sz)); s += q.normalized() * w * crumple
        v.co = M @ s
    return add(bm, mat, bone)
def tube(points, r, mat, bone='Bip01 Spine2', sides=8):
    bm = bmesh.new(); rings = []; uv = bm.loops.layers.uv.new('UVMap'); pts = [Vector(p) for p in points]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = t.orthogonal().normalized(); b = t.cross(a)
        if rings and prev.dot(a) < 0.9: a = (prev - t * prev.dot(t)).normalized(); b = t.cross(a)
        prev = a; rings.append([bm.verts.new(p + (a * math.cos(k / sides * 6.2832) + b * math.sin(k / sides * 6.2832)) * r) for k in range(sides)])
    for i in range(len(rings) - 1):
        for k in range(sides): bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    for e in (rings[0][::-1], rings[-1]): bm.faces.new(e)
    return add(bm, mat, bone)
def ribbon(points, normals, width, thick, mat, bone=None):
    """correa: cinta con grosor que sigue una lista de puntos con su normal"""
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); rows = []; pts = [Vector(p) for p in points]; s = 0
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); n = Vector(normals[i]); n = (n - t * n.dot(t)).normalized(); b = t.cross(n) * width / 2
        rows.append([bm.verts.new(p + b * k + n * h) for k, h in ((-1, 0), (-0.92, thick), (0, thick * 1.25), (0.92, thick), (1, 0))])
    for i in range(len(rows) - 1):
        for k in range(4): bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]))
        bm.faces.new((rows[i][4], rows[i][0], rows[i + 1][0], rows[i + 1][4]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return add(bm, mat, bone)

BZ = z2 + 0.02; back = max(ray((x, 1, BZ + dz), (0, -1, 0))[0].y for x in (-0.08, 0, 0.08) for dz in (-0.12, 0, 0.1)); D = 0.078; CY = back + D * 0.86
soft(0, CY, BZ - 0.03, 0.15, D, 0.205, 'canvas', seed=1, cuts=13, crumple=0.0055)
soft(0, CY + 0.006, BZ + 0.165, 0.158, D + 0.012, 0.035, 'canvas', seed=4, puff=0.5)                       # tapa
soft(0, CY + D + 0.004, BZ + 0.10, 0.128, 0.012, 0.075, 'canvas', seed=6, crumple=0.0025)                  # caída de la tapa
soft(0, CY + D + 0.022, BZ - 0.125, 0.105, 0.030, 0.082, 'canvas', seed=8)                                 # bolsillo delantero
soft(0, CY + D + 0.047, BZ - 0.068, 0.108, 0.008, 0.032, 'leather', seed=9, crumple=0.001)                 # su solapa
for s in (-1, 1):
    soft(s * 0.163, CY + 0.004, BZ - 0.115, 0.026, 0.052, 0.088, 'canvas', seed=11 + s)
    soft(s * 0.187, CY + 0.004, BZ - 0.048, 0.006, 0.052, 0.02, 'leather', seed=3, crumple=0.0008)
    # correas de la tapa con hebilla
    x = s * 0.072; y = CY + D + 0.018
    ribbon([(x, CY - 0.01, BZ + 0.203), (x, CY + 0.05, BZ + 0.2), (x, CY + D + 0.008, BZ + 0.172), (x, y + 0.002, BZ + 0.10), (x, y + 0.004, BZ + 0.02), (x, y + 0.012, BZ - 0.035)], [(0, 0, 1), (0, 0.3, 1), (0, 1, 0.6), (0, 1, 0), (0, 1, 0), (0, 1, 0)], 0.022, 0.003, 'leather', 'Bip01 Spine2')
    hz = BZ + 0.035; tube([(x - 0.016, y + 0.009, hz - 0.013), (x + 0.016, y + 0.009, hz - 0.013), (x + 0.016, y + 0.009, hz + 0.013), (x - 0.016, y + 0.009, hz + 0.013), (x - 0.016, y + 0.009, hz - 0.013)], 0.0024, 'brass', sides=6)
# manta enrollada encima, con el dobladillo en espiral
RZ = BZ + 0.262; bm = bmesh.new(); L = 0.215; n = 40
rings = []
for i, x in enumerate(np.linspace(-L, L, 25)):
    r = 0.058 * (1 - 0.10 * math.exp(-((abs(x) - 0.105) / 0.016) ** 2)) + 0.002 * math.sin(x * 60)
    rings.append([bm.verts.new((x, CY + math.cos(k / n * 6.2832) * (r + 0.0025 * math.sin(k * 0.9 + x * 30)), RZ + math.sin(k / n * 6.2832) * (r + 0.0025 * math.sin(k * 0.9 + x * 30)))) for k in range(n)])
for i in range(24):
    for k in range(n): bm.faces.new((rings[i][k], rings[i + 1][k], rings[i + 1][(k + 1) % n], rings[i][(k + 1) % n]))
for e, sgn in ((rings[0], -1), (rings[-1], 1)):
    prevr = e
    for q in range(1, 9):
        rr = 0.058 * (1 - q / 9); ring = [bm.verts.new((sgn * (L - (0.006 if q % 2 else 0.0)), CY + math.cos(k / n * 6.2832) * rr, RZ + math.sin(k / n * 6.2832) * rr)) for k in range(n)]
        for k in range(n): bm.faces.new((prevr[k], prevr[(k + 1) % n], ring[(k + 1) % n], ring[k]))
        prevr = ring
bm.loops.layers.uv.new('UVMap'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); add(bm, 'blanket', 'Bip01 Spine2')
for x in (-0.105, 0.105): ribbon([(x, CY + math.cos(a) * 0.056, RZ + math.sin(a) * 0.056) for a in np.linspace(0, 6.2832, 26)], [(0, math.cos(a), math.sin(a)) for a in np.linspace(0, 6.2832, 26)], 0.02, 0.003, 'leather', 'Bip01 Spine2')
# cuerda recogida a un lado
for q in range(4): tube([(0.196 + 0.004 * q, CY + 0.01 + math.cos(a) * (0.036 + 0.002 * q), BZ + 0.075 + math.sin(a) * (0.062 + 0.003 * q)) for a in np.linspace(0, 6.2832, 26)], 0.0048, 'rope', sides=6)
# tirantes: por encima del hombro, pecho abajo y por debajo de la axila hasta la base
for s in (-1, 1):
    x0 = s * 0.105; pts = []; nor = []; cz = z2 + 0.03; cy = back - 0.12
    for a in np.linspace(math.radians(62), math.radians(203), 26):
        d = Vector((0, math.cos(a), math.sin(a))); x = x0 + s * 0.016 * math.sin((a - 1.08) * 1.25)
        h, nn = ray(Vector((x, cy, cz)) + d * 0.6, -d)
        if h: pts.append(h + nn * 0.004); nor.append(nn)
    y0 = pts[-1].z
    for k, a in enumerate(np.linspace(math.radians(-62), math.radians(62), 16)): # rodea el costado
        t = (k + 1) / 16; zz = y0 - 0.035 - t * 0.13; d = Vector((s * math.cos(a), math.sin(a) * 1.0, 0)); h, nn = ray(Vector((0, cy + 0.02, zz)) + d * 0.6, -d)
        if h and abs(h.x) < 0.24: pts.append(h + nn * 0.004); nor.append(nn)
    P = pts
    for _ in range(4): P = [P[0]] + [(P[i - 1] + P[i] * 2 + P[i + 1]) / 4 for i in range(1, len(P) - 1)] + [P[-1]]
    P = [p + n * 0.003 for p, n in zip(P, nor)]
    ribbon(P[:28], nor[:28], 0.05, 0.007, 'canvas'); ribbon(P[2:], nor[2:], 0.026, 0.0105, 'leather')
    ch = P[20]; tube([ch + Vector((-0.017, -0.012, -0.012)), ch + Vector((0.017, -0.012, -0.012)), ch + Vector((0.017, -0.012, 0.012)), ch + Vector((-0.017, -0.012, 0.012)), ch + Vector((-0.017, -0.012, -0.012))], 0.0024, 'brass', bone=None, sides=6)

# pesos: lo rígido va con la espalda; los tirantes copian los de la ropa que tienen debajo
from mathutils.kdtree import KDTree
kd = KDTree(len(body.data.vertices)); [kd.insert(wm @ v.co, v.index) for v in body.data.vertices]; kd.balance()
names = {g.index: g.name for g in body.vertex_groups}
for o, bone in pieces:
    if bone: g = o.vertex_groups.new(name=bone); g.add(range(len(o.data.vertices)), 1, 'REPLACE'); 
    else:
        for v in o.data.vertices:
            acc = {}
            for co, i, d in kd.find_n(v.co, 4):
                for e in body.data.vertices[i].groups: acc[names[e.group]] = acc.get(names[e.group], 0) + e.weight / (d + 0.005)
            t = sum(acc.values())
            for n, w in acc.items():
                g = o.vertex_groups.get(n) or o.vertex_groups.new(name=n); g.add([v.index], w / t, 'REPLACE')
    o.data.transform(wm.inverted()); o.matrix_world = wm.copy()
for o in bpy.context.selected_objects: o.select_set(False)
for o in [head] + [p[0] for p in pieces]:
    # mismas capas de UV que el cuerpo
    if o.data.uv_layers: o.data.uv_layers[0].name = body.data.uv_layers[0].name
    o.select_set(True)
body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.join(); body.name = 'avatar'
for o in [rig6]: bpy.data.objects.remove(o)
print('TRIANGULOS', sum(len(p.vertices) - 2 for p in body.data.polygons), [s.material.name for s in body.material_slots])

# ── animaciones ──
rig.animation_data_create(); order = []
def walk_bones(b):
    order.append(b.name)
    for c in b.children: walk_bones(c)
for b in rig.data.bones:
    if not b.parent: walk_bones(b)
rest = {n: rig.data.bones[n].matrix_local.to_quaternion() for n in order}
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
root0 = (rig.location.copy(), rig.matrix_world.to_quaternion().copy(), rig.scale.copy())
def write(clip, frames, step=1.0):
    act = bpy.data.actions.new(clip); rig.animation_data.action = act; previous = {}
    for i, (world, loc, rot) in enumerate(frames):
        rig.location = loc; rig.rotation_mode = 'QUATERNION'
        rot = rot.copy(); 
        if '_' in previous: rot.make_compatible(previous['_'])
        previous['_'] = rot; rig.rotation_quaternion = rot
        rig.keyframe_insert('location', frame=i); rig.keyframe_insert('rotation_quaternion', frame=i); done = {}
        for n in order:
            bone = rig.data.bones[n]; p = bone.parent.name if bone.parent else None
            base = done[p] @ (rest[p].inverted() @ rest[n]) if p else rest[n]
            done[n] = world.get(n, base); q = base.inverted() @ done[n]
            if n in previous: q.make_compatible(previous[n])
            previous[n] = q; rig.pose.bones[n].rotation_quaternion = q; rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=i)
    print('CLIP', clip, len(frames)); slot = getattr(rig.animation_data, 'action_slot', None); rig.animation_data.action = None
    tr = rig.animation_data.nla_tracks.new(); tr.name = clip; st = tr.strips.new(clip, 0, act); st.name = clip
    if slot is not None: st.action_slot = slot
    for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0)

for clip, rel, cut in (('idle', 'static/m_idle_neutral_01', None), ('idle_look', 'static/m_idle_look_around_01', None), ('idle_shift', 'static/m_idle_shake_leg_01', None), ('walk', 'xy/m_walk_neutral_01', None), ('run', 'xy/m_run_neutral', None), ('sprint', 'xy/m_run_fast_01', None),
                       ('sit', 'static/m_sit_chair_idle_neutral_01', 240), ('sit_look', 'static/m_sit_chair_idle_look_around', None)):
    new = import_fbx(os.path.join(RB, f'Animations/all_animations_max_motextr_{rel}.max.fbx')); src = next(o for o in new if o.type == 'ARMATURE')
    a, b = (int(v) for v in src.animation_data.action.frame_range); frames = []
    if cut: b = min(b, a + cut)
    for f in range(a, b + 1):
        sc.frame_set(f); frames.append(({n: src.pose.bones[n].matrix.to_quaternion() for n in order if n in src.pose.bones}, src.matrix_world.to_translation().copy(), src.matrix_world.to_quaternion().copy()))
    for o in new: bpy.data.objects.remove(o)
    write(clip, frames)

# CMU: giro de cada hueso respecto a su reposo, aplicado al reposo del avatar una vez alineados los miembros
MAP = {'Bip01 Pelvis': 'Hips', 'Bip01 Spine': 'LowerBack', 'Bip01 Spine1': 'Spine', 'Bip01 Spine2': 'Spine1', 'Bip01 Neck': 'Neck', 'Bip01 Head': 'Head'}
for s, S in (('L', 'Left'), ('R', 'Right')): MAP.update({f'Bip01 {s} Clavicle': S + 'Shoulder', f'Bip01 {s} UpperArm': S + 'Arm', f'Bip01 {s} Forearm': S + 'ForeArm', f'Bip01 {s} Hand': S + 'Hand', f'Bip01 {s} Thigh': S + 'UpLeg', f'Bip01 {s} Calf': S + 'Leg', f'Bip01 {s} Foot': S + 'Foot', f'Bip01 {s} Toe0': S + 'ToeBase'})
NEXT = {f'Bip01 {s} {a}': f'Bip01 {s} {b}' for s in 'LR' for a, b in (('UpperArm', 'Forearm'), ('Forearm', 'Hand'), ('Hand', 'Finger2'), ('Thigh', 'Calf'), ('Calf', 'Foot'))}
C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float) # CMU (Y arriba, mira a +Z) → Blender (Z arriba, mira a -Y)
rootQ = root0[1]; WR = {n: rootQ @ rest[n] for n in order}; WP = {n: rig.matrix_world @ rig.data.bones[n].head_local for n in order}
def cmu(clip, take, a, b, speed=1.0, reverse=False, turn=True, whole=False):
    J, R, P, dt = load_bvh(os.path.join(CMU, take + '.bvh')); ids = {j['n']: i for i, j in enumerate(J)}; S = 2.54 / 0.45 * 0.01
    off = [np.zeros(3)] * len(J)
    for i, j in enumerate(J): off[i] = j['o'] + (off[j['p']] if j['p'] >= 0 else 0)
    align = {}
    for n in MAP:
        align[n] = Quaternion()
        if n in NEXT:
            i = ids[MAP[n]]; kid = next((k for k, j in enumerate(J) if j['p'] == i and np.linalg.norm(j['o']) > 1e-3), None); d = Vector(C @ (off[kid] - off[i] if kid is not None else off[i] - off[J[i]['p']])).normalized(); e = (WP[NEXT[n]] - WP[n]).normalized()
            align[n] = e.rotation_difference(d)
    legC = np.linalg.norm(off[ids['LeftFoot']] - off[ids['LeftUpLeg']]) * S; legB = (WP['Bip01 L Foot'] - WP['Bip01 L Thigh']).length; k = legB / legC
    fs = np.arange(a, b, 1 / dt / 30 * speed); fs = fs[::-1] if reverse else fs; frames = []; hips = P[0] * S
    # rumbo: el desplazamiento (o las caderas) queda mirando a -Y
    f0 = int(fs[0]); travel = (hips[int(fs[-1])] - hips[f0]) * (1 if not reverse else 1); travel[1] = 0
    if np.linalg.norm(travel) < 0.5 or not turn: l, r = P[ids['LeftUpLeg']][f0], P[ids['RightUpLeg']][f0]; s = l - r; travel = np.array([-s[2], 0, s[0]])
    yaw = -math.atan2(travel[0], travel[2]); Y = np.array([[math.cos(yaw), 0, math.sin(yaw)], [0, 1, 0], [-math.sin(yaw), 0, math.cos(yaw)]])
    feet = [i for i, j in enumerate(J) if 'Foot' in j['n'] or 'Toe' in j['n']]
    for f in fs:
        f = int(f); q = {}
        for n, src in MAP.items():
            M = C @ Y @ R[ids[src]][f] @ C.T; q[n] = rootQ.inverted() @ (Matrix(M.tolist()).to_quaternion() @ align[n] @ WR[n])
        low = min(P[i][f][1] for i in (range(len(J)) if whole else feet)) * S; h = (hips[f][1] - low) * k # la altura la pone el juego: aquí el pie más bajo toca el suelo
        frames.append((q, Vector((0, 0, h + 0.035)) if True else None, rootQ))
    write(clip, frames)
cmu('jump', '16_03', 128, 268); cmu('leap', '127_21', 58, 142); cmu('vault', '127_25', 48, 158); cmu('roll', '127_24', 44, 236, whole=True); cmu('climb', '14_34', 395, 690); cmu('mantle', '81_14', 1405, 1880, 2.2, True, whole=True)
rig.location, rig.scale = root0[0], root0[2]; rig.rotation_quaternion = root0[1]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'avatar.glb'), export_format='GLB', export_yup=True, export_skins=True, export_extras=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_tangents=False)
print('LISTO', os.path.getsize(os.path.join(OUT, 'avatar.glb')) // 1000, 'KB')
