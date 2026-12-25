"""Añade a la hoja del inventario los iconos de la obra del ferrocarril (madera y hierro): python3 iconos_obra.py <tex/m> <vida_iconos.webp>
Van detrás de los de iconos_vida.py, en el orden de ICONOS (src/game/Vida.js): huecos 19 y 20."""
import bpy, sys, math, random
from mathutils import Vector, noise
from PIL import Image
T, OUT = sys.argv[1:3]; S = 176; random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mat(name, tint=(1, 1, 1, 1), scale=1, rough=.85, metal=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    c = nt.nodes.new('ShaderNodeTexCoord'); k = nt.nodes.new('ShaderNodeMapping'); k.inputs['Scale'].default_value = (scale,)*3; nt.links.new(c.outputs['UV' if name.startswith('log') else 'Object'], k.inputs[0])
    for suf, sock in (('a', 'Base Color'), ('n', 'Normal')):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{T}/{name.split("#")[0]}_{suf}.webp'); t.projection = 'FLAT' if name.startswith('log') else 'BOX'; nt.links.new(k.outputs[0], t.inputs[0])
        if suf == 'a': x = nt.nodes.new('ShaderNodeMixRGB'); x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[2].default_value = tint; nt.links.new(t.outputs[0], x.inputs[1]); nt.links.new(x.outputs[0], b.inputs[sock])
        else: t.image.colorspace_settings.name = 'Non-Color'; n = nt.nodes.new('ShaderNodeNormalMap'); n.inputs[0].default_value = 1.4; nt.links.new(t.outputs[0], n.inputs[1]); nt.links.new(n.outputs[0], b.inputs[sock])
    return m
bark, end = mat('log_side', (1.25, 1.1, .95, 1)), mat('log_end', (1.2, 1.1, .95, 1)); wood, ore = [], []
for i, (x, z) in enumerate([(-.21, 0), (.02, 0), (.24, .01), (-.1, .195), (.14, .2), (.02, .385)]):
    r = random.uniform(.1, .115); bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=random.uniform(.78, .86), location=(x, random.uniform(-.02, .02), z), rotation=(math.pi/2, random.uniform(0, 6), 0)); o = bpy.context.object; o.data.materials.append(bark); o.data.materials.append(end); wood.append(o)
    uv = o.data.uv_layers.active.data
    for p in o.data.polygons:
        flat = abs(p.normal.z) > .9; p.material_index = 1 if flat else 0; p.use_smooth = not flat
        if flat:
            for l in p.loop_indices: v = o.data.vertices[o.data.loops[l].vertex_index].co; uv[l].uv = (.5+v.x/r*.46, .5+v.y/r*.46)
rock = mat('st_rust', (1.5, .62, .5, 1), 2.2, .62, .25)
for i, (x, y, s) in enumerate([(-.12, 0, .25), (.2, -.09, .17), (.12, .2, .15)]):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1, location=(x, y, 0)); o = bpy.context.object; cuts = [(Vector([random.gauss(0, 1) for _ in range(3)]).normalized(), random.uniform(.6, .86)) for _ in range(13)]
    for v in o.data.vertices:
        for n, d in cuts:
            q = v.co.dot(n)-d
            if q > 0: v.co -= n*q*.95
        v.co *= 1+noise.noise(v.co*4+Vector((i*9, 0, 0)))*.07
    lo = min(v.co.z for v in o.data.vertices); o.scale = (s,)*3; o.location.z = -lo*s; o.data.materials.append(rock); ore.append(o)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = S*2; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
for e, rot, col in ((4.2, (.85, .15, -.6), (1, .93, .82)), (1.6, (1.1, -.2, 2.4), (.7, .82, 1))): l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = e; l.data.color = col; l.rotation_euler = rot; sc.collection.objects.link(l)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam; sheet = Image.open(OUT).convert('RGBA')
for i, mine in ((19, wood), (20, ore)):
    for o in wood+ore: o.hide_render = o not in mine
    bpy.context.view_layer.update(); d = Vector((.5, -1, .5)).normalized(); rot = (-d).to_track_quat('-Z', 'Y').to_matrix(); inv = rot.inverted(); P = [inv @ (o.matrix_world @ v.co) for o in mine for v in o.data.vertices]; lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]
    c = rot @ Vector([(a+b)/2 for a, b in zip(lo, hi)]); cam.data.ortho_scale = max(hi[0]-lo[0], hi[1]-lo[1])*1.1; cam.rotation_euler = rot.to_euler(); cam.location = c+rot @ Vector((0, 0, 6)); sc.render.filepath = f'/tmp/ico_{i}.png'; bpy.ops.render.render(write_still=True)
    sheet.paste(Image.open(sc.render.filepath).resize((S, S), Image.LANCZOS), (i % 6*S, i//6*S))
sheet.save(OUT, quality=88, method=6); bg = Image.new('RGB', sheet.size, '#e8dcc0'); bg.paste(sheet, (0, 0), sheet); bg.save('/tmp/ico.jpg')
