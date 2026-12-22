"""Atlas de siluetas de árboles lejanos (roble, abedul, cerezo, pino) renderizadas con Cycles."""
import os, math, random
import numpy as np, cv2, bpy
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
N = 512

def render(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f'tree_{kind}.glb'))
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in bpy.context.scene.objects if o.type == 'MESH' for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)]); hi = Vector([max(p[i] for p in pts) for i in range(3)])
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = N
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.55, 0.65, 0.85, 1); bg.inputs[1].default_value = 0.9
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3.2; sun.data.color = (1, 0.85, 0.65)
    sun.rotation_euler = (math.radians(55), 0, math.radians(-50)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; size = max(hi.z - lo.z, hi.x - lo.x) * 1.02
    cam.data.ortho_scale = size
    cam.location = ((lo.x + hi.x) / 2, lo.y - 30, lo.z + size / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
    p = os.path.join(OUT, f'bill_{kind}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True)
    return cv2.imread(p, cv2.IMREAD_UNCHANGED)

def pine():
    random.seed(5)
    im = np.zeros((N, N, 4), np.uint8)
    cv2.rectangle(im, (N//2 - 9, int(N*0.75)), (N//2 + 9, N - 1), (30, 45, 62, 255), -1)
    for i in range(2600):
        t = random.random() ** 0.8
        y = 14 + t * (N * 0.86); half = 8 + t * N * 0.23 * (0.75 + 0.25 * math.sin(t * 60))
        x = N / 2 + random.uniform(-half, half)
        side = 1 if x > N / 2 else -1
        L = random.uniform(10, 26)
        light = max(0, min(1, 0.5 - (x - N / 2) / (half * 2))) * random.uniform(0.6, 1.2)
        col = (int(28 + 22 * light), int(48 + 60 * light), int(24 + 42 * light), 255)
        cv2.line(im, (int(x), int(y)), (int(x + side * L), int(y + L * 0.45)), col, random.randint(3, 6), cv2.LINE_AA)
    return im

tiles = [render('oak'), render('birch'), render('cherry'), pine()]
atlas = np.hstack(tiles)
# se extiende el color bajo la transparencia para que no salga un halo oscuro al reducir
a = atlas[..., 3:].astype(np.float32) / 255; c = atlas[..., :3].astype(np.float32)
pc = cv2.GaussianBlur(c * a, (0, 0), 6); pa = cv2.GaussianBlur(a, (0, 0), 6)[..., None]
fill = pc / np.maximum(pa, 1e-4)
atlas[..., :3] = np.where(a > 0.3, c, fill).astype(np.uint8)
cv2.imwrite(os.path.join(HERE, 'tex', 'treeline.png'), atlas)
