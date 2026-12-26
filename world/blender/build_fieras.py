"""Lobo, oso y rifle a partir de modelos CC-BY de Sketchfab (vía Objaverse): orienta, escala a tamaño real, reduce y encoge texturas.
python3 build_fieras.py CARPETA_GLB SALIDA  → fieras.glb (lobo y oso) y rifle.glb. El oso venía blanco: aquí se tiñe de pardo sobre su propio claroscuro."""
import bpy, math, sys, numpy as np
from mathutils import Vector, Matrix
SRC, OUT = sys.argv[1:3]
A = {'1de9441c': ('wolf', 1.55, 4600, 1024), '8c12dafa': ('bear', 2.05, 5200, 1024), 'f1f57078': ('rifle', 1.24, 2788, 1024)}
bpy.ops.wm.read_factory_settings(use_empty=True); done = {}
for n, (name, length, target, size) in A.items():
    before = set(bpy.data.objects); imgs = set(bpy.data.images); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{n}.glb'); bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in before]; dg = bpy.context.evaluated_depsgraph_get(); parts = []
    for o in new:
        if o.type != 'MESH' or 'Icosphere' in o.name: continue
        m = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); m.transform(o.matrix_world); q = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(q); parts.append(q)
    for o in new: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; co = np.array([v.co for v in o.data.vertices]); d = co.max(0)-co.min(0)
    if name == 'rifle': o.data.transform(Matrix.Rotation(-math.pi/2, 4, 'Z'))
    # la cabeza (lo más alto) mira a -Y, que en glTF es +z
    co = np.array([v.co for v in o.data.vertices])
    if name != 'rifle':
        top = co[co[:, 2] > co[:, 2].min()+(co[:, 2].max()-co[:, 2].min())*.9]
        if top[:, 1].mean() > (co[:, 1].min()+co[:, 1].max())/2: o.data.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=max(o.dimensions)*2e-5); bpy.ops.object.mode_set(mode='OBJECT')
    t = sum(len(p.vertices)-2 for p in o.data.polygons)
    if t > target: md = o.modifiers.new('d', 'DECIMATE'); md.ratio = target/t; bpy.ops.object.modifier_apply(modifier='d')
    co = np.array([v.co for v in o.data.vertices]); mn, mx = co.min(0), co.max(0); s = length/(mx[1]-mn[1]); c = (mn+mx)/2
    o.data.transform(Matrix.Scale(s, 4) @ Matrix.Translation((-c[0], -c[1], -mn[2])))
    for p in o.data.polygons: p.use_smooth = True
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
    for im in set(bpy.data.images)-imgs:
        if im.size[0] > size: im.scale(size, max(1, int(size*im.size[1]/im.size[0])))
        base = any(l.to_socket.name == 'Base Color' for mt in o.data.materials for nd in mt.node_tree.nodes if nd.type == 'TEX_IMAGE' and nd.image == im for l in nd.outputs[0].links)
        if name == 'bear' and base:
            a = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4); l = a[:, :3]@[.3, .59, .11]; k = np.clip((l-.12)/.8, 0, 1)[:, None]; dark, mid, tip = np.array([.012, .009, .007]), np.array([.17, .092, .045]), np.array([.40, .255, .135])
            a[:, :3] = np.where(k < .5, dark+(mid-dark)*k*2, mid+(tip-mid)*(k*2-1)); im.pixels[:] = a.ravel()
        try: im.pack()
        except Exception as e: print('img', e)
    done[name] = o; print(name, t, '->', sum(len(p.vertices)-2 for p in o.data.polygons), [round(float(v)*s, 2) for v in mx-mn], [m.name for m in o.data.materials], [tuple(i.size) for i in set(bpy.data.images)-imgs], flush=True)
for f, names in (('fieras', ('wolf', 'bear')), ('rifle', ('rifle',))):
    bpy.ops.object.select_all(action='DESELECT')
    for q in names: done[q].select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{f}.glb', export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_image_format='WEBP', export_image_quality=86)
# comprobación: de lado y de frente
sc = bpy.context.scene
for i, (n, o) in enumerate(done.items()):
    o.location = (0, i*2.6, 0); o.rotation_euler = (0, 0, 0)
    if n == 'rifle': o.location.z = .5
    q = o.copy(); q.location.y = i*2.6; q.location.x = -3; q.rotation_euler = (0, 0, math.pi/2); sc.collection.objects.link(q)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = 8; cam.location = (20, 2.6, .6); cam.rotation_euler = (math.pi/2, 0, math.pi/2)
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = 1600; sc.render.resolution_y = 460; sc.render.filepath = f'{OUT}/fieras.png'; done['rifle'].hide_render = False
for o in list(sc.collection.objects):
    if o.location.x < -1: o.hide_render = True
bpy.ops.render.render(write_still=True)
