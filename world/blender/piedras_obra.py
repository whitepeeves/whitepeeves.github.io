# Piedras y sacos para las obras de los caminos: adoquines labrados a cincel, cantos de río, ripio machacado y sacos de cemento.
# python3 blender/piedras_obra.py public/models/obra.glz
import bpy, sys, math, random, gzip, os
from mathutils import Vector, noise
bpy.ops.wm.read_factory_settings(use_empty=True)
def nueva(name, size, seg):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.name = o.data.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    m = o.modifiers.new('s', 'SUBSURF'); m.subdivision_type = 'SIMPLE'; m.levels = seg; bpy.ops.object.modifier_apply(modifier='s'); return o
def acaba(o, caras, uv=1.0):
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, caras / max(1, sum(len(p.vertices) - 2 for p in o.data.polygons))); bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth = True
    me = o.data; l = me.uv_layers.new(name='uv')
    for p in me.polygons:
        n = p.normal; k = max(range(3), key=lambda i: abs(n[i])); a, b = [(1, 2), (0, 2), (0, 1)][k]
        for i in p.loop_indices: c = me.vertices[me.loops[i].vertex_index].co; l.data[i].uv = (c[a] * uv, c[b] * uv)
def redondea(p, h, r):
    # caja de semiejes h con la arista gastada de radio r
    q = Vector([max(-h[i] + r, min(h[i] - r, p[i])) for i in range(3)]); d = p - q
    return q + d.normalized() * r if d.length > r else p
R = random.Random(1899)
# adoquín: 20 × 13 × 13 cm (x a lo ancho del camino, y a lo largo, z hacia arriba). Cabeza algo bombeada y pulida, costados a pico
for k in range(8):
    h = Vector((0.1, 0.066, 0.065)); o = nueva(f'adoquin{k}', h * 2, 4); s = Vector((k * 7.3, 3.1, 1.7)); tilt = (R.uniform(-.03, .03), R.uniform(-.03, .03)); taper = R.uniform(.07, .14)
    corte = [(Vector((sx, sy, .6)).normalized(), R.uniform(.105, .122)) for sx in (-1, 1) for sy in (-1, 1)]
    for v in o.data.vertices:
        p = redondea(v.co.copy(), h, .016); top = max(0, p.z / h.z)
        f = 1 - taper * (1 - (p.z / h.z + 1) / 2); p.x *= f; p.y *= f
        p.z += .006 * top * (1 - (p.x / h.x) ** 2) * (1 - (p.y / h.y) ** 2) + (p.x * tilt[0] + p.y * tilt[1]) * top
        for n, d in corte:
            e = p.dot(n) - d
            if e > 0: p -= n * e * .8
        rough = .0022 + .0045 * (1 - top)
        p += p.normalized() * (noise.noise(p * 26 + s) * rough * 1.3 + noise.noise(p * 70 + s) * rough * .7); p.x += noise.noise(p * 11 + s) * .004; p.y += noise.noise(p * 11 - s) * .004; v.co = p
    acaba(o, 210, 1.6)
# canto rodado para el empedrado, puesto de canto
for k in range(8):
    h = Vector((R.uniform(.078, .092), R.uniform(.066, .078), .075)); o = nueva(f'canto{k}', Vector((2, 2, 2)), 4); s = Vector((k * 5.1, 9.2, 2.2)); e = R.uniform(2.3, 3.2)
    for v in o.data.vertices:
        d = v.co.normalized(); r = (sum(abs(c) ** e for c in d)) ** (-1 / e); p = Vector([d[i] * r * h[i] for i in range(3)]); p *= 1 + noise.noise(d * 1.6 + s) * .16 + noise.noise(d * 4 + s) * .035
        if p.z > h.z * .72: p.z = h.z * .72 + (p.z - h.z * .72) * .45
        v.co = p
    acaba(o, 190, 1.6)
# ripio: piedra machacada, de aristas vivas
for k in range(6):
    o = nueva(f'ripio{k}', Vector((2, 2, 2)), 4); s = Vector((k * 3.7, 1.2, 8.8)); cuts = [(Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(), R.uniform(.028, .05)) for _ in range(13)]
    for v in o.data.vertices:
        d = v.co.normalized(); t = .062
        for n, q in cuts:
            c = d.dot(n)
            if c > .05: t = min(t, q / c)
        v.co = d * t * (1 + noise.noise(d * 5 + s) * .05)
    acaba(o, 84, 1.6)
# saco de cemento: lleno, tumbado, con las orejas de la costura
for k in range(2):
    h = Vector((.32, .21, .075)); o = nueva(f'saco{k}', h * 2, 5); s = Vector((k * 9.1, 4.4, 6.6))
    for v in o.data.vertices:
        p = v.co.copy(); a, b = abs(p.x) / h.x, abs(p.y) / h.y; fat = (1 - a ** 5) ** .6 * (1 - b ** 4) ** .5 if a < 1 and b < 1 else 0
        z = math.copysign((.012 + (h.z + .02) * fat), p.z) if abs(p.z) > 1e-6 else 0
        z = p.z / h.z * (.012 + (h.z + .02) * fat); p.x *= 1 - .05 * (1 - b) * 0 - .04 * b ** 2; p.y *= 1 - .1 * a ** 3
        q = Vector((p.x * 6, p.y * 6, z * 5)); z += (noise.noise(q + s) * .02 + abs(noise.noise(q * 2.4 + s)) * -.012) * (1 if p.z > 0 else .25)
        for sx in (-1, 1):
            for sy in (-1, 1):
                e = Vector((p.x - sx * h.x, p.y - sy * h.y)).length
                if e < .07: p.x += sx * (.07 - e) * .35; p.y += sy * (.07 - e) * .35
        v.co = Vector((p.x, p.y, max(z, -h.z)))
    acaba(o, 1100, 1.5)
out = sys.argv[-1]; tmp = '/tmp/obra.glb'
bpy.ops.export_scene.gltf(filepath=tmp, export_format='GLB', export_materials='NONE', export_yup=True)
open(out, 'wb').write(gzip.compress(open(tmp, 'rb').read(), 9)); print(os.path.getsize(out), {o.name: len(o.data.polygons) for o in bpy.data.objects})
# lámina de muestra
import math
sc = bpy.context.scene
for i, o in enumerate(bpy.data.objects): o.location = ((i % 8) * .26 if not o.name.startswith('saco') else 2.4 + (i % 2) * .75, -(i // 8) * .26, .08); mat = bpy.data.materials.new('m'); mat.use_nodes = True; mat.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.35, .33, .3, 1); mat.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8; o.data.materials.append(mat)
bpy.ops.object.light_add(type='SUN', rotation=(.9, .3, .5)); bpy.context.object.data.energy = 3.5; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .75, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
bpy.ops.object.camera_add(location=(1.6, -2.3, 2.2)); c = bpy.context.object; c.rotation_euler = (Vector((1.6, -.4, 0)) - c.location).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = 34; sc.camera = c
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.render.resolution_x = 1300; sc.render.resolution_y = 640; sc.render.filepath = '/tmp/piedras.png'; bpy.ops.render.render(write_still=True)
