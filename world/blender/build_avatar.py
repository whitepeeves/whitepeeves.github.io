"""Personaje: avatar Male_Adult_06 de Microsoft Rocketbox (licencia MIT) con sus animaciones capturadas.
Uso: python3 build_avatar.py <carpeta del repositorio Microsoft-Rocketbox>"""
import os, sys, math
import bpy
from PIL import Image
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
RB = os.path.join(sys.argv[1], 'Assets'); AV = os.path.join(RB, 'Avatars/Adults/Male_Adult_06')
bpy.ops.wm.read_factory_settings(use_empty=True)

def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    return [o for o in bpy.data.objects if o not in before]

objs = import_fbx(os.path.join(AV, 'Export/Male_Adult_06.fbx'))
rig = next(o for o in objs if o.type == 'ARMATURE')
meshes = [o for o in objs if o.type == 'MESH']
print('MALLAS', [(m.name, len(m.data.polygons), [s.material.name for s in m.material_slots]) for m in meshes])

def image(name, size, colorspace='sRGB'):
    p = os.path.join(OUT, name.replace('.tga', '.png'))
    with Image.open(os.path.join(AV, 'Textures', name)) as src:
        if max(src.size) > size: src = src.resize((size, size), Image.LANCZOS)
        src.save(p)
    out = bpy.data.images.load(p); out.colorspace_settings.name = colorspace
    return out

for m in {s.material for o in meshes for s in o.material_slots}:
    n = m.name.lower()
    part = 'opacity' if 'opacity' in n else 'head' if 'head' in n else 'body'
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs[0])
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = image(f'm011_{part}_color.tga', 2048 if part != 'opacity' else 1024)
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = {'head': 0.55, 'body': 0.82, 'opacity': 0.6}[part]
    b.inputs['Specular IOR Level'].default_value = 0.3
    if part == 'opacity':
        nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
        m.blend_method = 'CLIP'; m.alpha_threshold = 0.4; m.use_backface_culling = False
    else:
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = image(f'm011_{part}_normal.tga', 1024, 'Non-Color')
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])

# Animaciones. Cada FBX de animación toma su primera postura como "reposo", así que no se pueden copiar
# las curvas tal cual: se traspasa, fotograma a fotograma, la orientación absoluta de cada hueso.
rig.animation_data_create()
order = []
def walk_bones(b):
    order.append(b.name)
    for c in b.children: walk_bones(c)
for b in rig.data.bones:
    if not b.parent: walk_bones(b)
rest = {n: rig.data.bones[n].matrix_local.to_quaternion() for n in order}
for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
sc = bpy.context.scene
for clip, rel in (('idle', 'static/m_idle_neutral_01'), ('walk', 'xy/m_walk_neutral_01'), ('run', 'xy/m_run_neutral'), ('sprint', 'xy/m_run_fast_01')):
    new = import_fbx(os.path.join(RB, f'Animations/all_animations_max_motextr_{rel}.max.fbx'))
    src = next(o for o in new if o.type == 'ARMATURE')
    a, b = (int(v) for v in src.animation_data.action.frame_range)
    frames = []
    for f in range(a, b + 1):
        sc.frame_set(f)
        frames.append(({n: src.pose.bones[n].matrix.to_quaternion() for n in order if n in src.pose.bones},
                       src.matrix_world.to_translation().copy(), src.matrix_world.to_quaternion().copy()))
    for o in new: bpy.data.objects.remove(o)
    act = bpy.data.actions.new(clip); rig.animation_data.action = act
    previous = {}
    for i, (world, loc, rot) in enumerate(frames):
        f = a + i
        rig.location = loc; rig.rotation_mode = 'QUATERNION'; rig.rotation_quaternion = rot
        rig.keyframe_insert('location', frame=f); rig.keyframe_insert('rotation_quaternion', frame=f)
        done = {}
        for n in order:
            bone = rig.data.bones[n]; p = bone.parent.name if bone.parent else None
            base = done[p] @ (rest[p].inverted() @ rest[n]) if p else rest[n]
            done[n] = world.get(n, base)
            q = base.inverted() @ done[n]
            if n in previous: q.make_compatible(previous[n])
            previous[n] = q
            rig.pose.bones[n].rotation_quaternion = q
            rig.pose.bones[n].keyframe_insert('rotation_quaternion', frame=f)
    print('CLIP', clip, a, b)
    slot = getattr(rig.animation_data, 'action_slot', None)
    rig.animation_data.action = None
    tr = rig.animation_data.nla_tracks.new(); tr.name = clip
    st = tr.strips.new(clip, a, act); st.name = clip
    if slot is not None: st.action_slot = slot
    for pb in rig.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0)

print('HUESOS', [b.name for b in rig.data.bones][:12], len(rig.data.bones))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'avatar.glb'), export_format='GLB', export_yup=True, export_skins=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True, export_tangents=False)
