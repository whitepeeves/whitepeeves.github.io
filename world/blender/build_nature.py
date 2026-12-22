"""Rocas. (Los árboles se hacen en build_trees.py.)"""
import sys, math, random
sys.path.insert(0, '/home/claude/assets')
from bl_common import *
import numpy as np

reset()

out = '/home/claude/assets/out'
os.makedirs(out, exist_ok=True)
all_obs = []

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
    preview('/home/claude/shots/blender-nature.png', (0, -26, 7.5), (0, 0, 3.0), samples=24)
