"""Miniaturas del armario: cada prenda sola, con los colores de su primera tela, en una tira de 6 columnas.
Uso: node -e "import('../src/game/ropero.js').then(m => console.log(JSON.stringify(m.PRENDAS)))" > prendas.json
     python3 iconos_ropa.py <carpeta de build_ropa.py> prendas.json ../public/tex/ropa_iconos.webp"""
import bpy, sys, json, math, os
from mathutils import Vector
from PIL import Image
DIR, LIST, OUT = sys.argv[1:4]; items = json.load(open(LIST)); PX = 176
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
with bpy.data.libraries.load(os.path.join(DIR, 'ropa.blend')) as (a, d): d.objects = [i['id'] for i in items]
s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = PX; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = .45
s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, .93, .82, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .8
l = bpy.data.lights.new('sol', 'SUN'); l.energy = 3.6; l.angle = .2; o = bpy.data.objects.new('sol', l); o.rotation_euler = (math.radians(48), math.radians(6), math.radians(-40)); s.collection.objects.link(o)
cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.clip_end = 1e5; cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam
lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)))
def mat(tones):
    m = bpy.data.materials.new('r'); m.use_nodes = True; n = m.node_tree; N = n.nodes; L = n.links; b = N['Principled BSDF']; a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; sp = N.new('ShaderNodeSeparateColor'); L.new(a.outputs[0], sp.inputs[0]); r = N.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'
    while len(r.color_ramp.elements) < 5: r.color_ramp.elements.new(.5)
    for i, e in enumerate(r.color_ramp.elements): e.position = max(0, i / 4 - .12); e.color = (*lin(tones[i][0]), 1)
    L.new(sp.outputs[0], r.inputs[0]); t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(DIR, 'ropa_d.png'), check_existing=True); t.image.colorspace_settings.name = 'Non-Color'; ds = N.new('ShaderNodeSeparateColor'); L.new(t.outputs[0], ds.inputs[0]); mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 2; L.new(ds.outputs[0], mu.inputs[0]); mx = N.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; L.new(r.outputs[0], mx.inputs[0]); L.new(mu.outputs[0], mx.inputs['Scale']); L.new(mx.outputs[0], b.inputs['Base Color'])
    q = N.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(os.path.join(DIR, 'ropa_n.png'), check_existing=True); q.image.colorspace_settings.name = 'Non-Color'; nm = N.new('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; L.new(q.outputs[0], nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal']); b.inputs['Roughness'].default_value = .5 if tones[0][1] == 9 else .9; return m
YAW = {'mochila': 205, 'botas_trabajo': 38, 'botas_vaqueras': 38, 'botas_montar': 38, 'sombrero_vaquero': 40, 'sombrero_llano': 35, 'sombrero_paja': 35, 'bombin': 35, 'gorra': 45, 'tirantes': 24, 'guantes': 0}
sheet = Image.new('RGBA', (PX * 6, PX * 5)); objs = {o.name: o for o in d.objects}
for o in objs.values():
    s.collection.objects.link(o); o.parent = None; o.modifiers.clear(); o.hide_render = True
bpy.context.view_layer.update()
for k, it in enumerate(items):
    o = objs[it['id']]; o.hide_render = False; o.data.materials.clear(); o.data.materials.append(mat(it['telas'][0]['tonos'])); y = math.radians(YAW.get(it['id'], 18)); dr = Vector((math.sin(y), -math.cos(y), .28 if it['sitio'] != 'cabeza' else .2)).normalized()
    cam.rotation_euler = (-dr).to_track_quat('-Z', 'Y').to_euler(); bpy.context.view_layer.update(); M = cam.matrix_world.to_3x3(); P = [o.matrix_world @ v.co for v in o.data.vertices]; X = [M.col[0].dot(p) for p in P]; Y = [M.col[1].dot(p) for p in P]; cx, cy = (min(X) + max(X)) / 2, (min(Y) + max(Y)) / 2; cd.ortho_scale = max(max(X) - min(X), max(Y) - min(Y)) * 1.08
    cam.location = M.col[0] * cx + M.col[1] * cy + dr * (max(dr.dot(p) for p in P) * 2 - min(dr.dot(p) for p in P) + 1); s.render.filepath = f'/tmp/_ico{k}.png'; bpy.ops.render.render(write_still=True); sheet.paste(Image.open(s.render.filepath).convert('RGBA'), (k % 6 * PX, k // 6 * PX)); o.hide_render = True
sheet.save(OUT, quality=86, method=6); print('iconos', os.path.getsize(OUT) // 1000, 'KB')
