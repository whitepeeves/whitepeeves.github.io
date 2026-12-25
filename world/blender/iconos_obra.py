"""Añade a la hoja del inventario los iconos de la obra del ferrocarril (madera, hierro y todo lo refinado): python3 iconos_obra.py <tex/m> <vida_iconos.webp>
Van detrás de los de iconos_vida.py, en el orden de ICONOS (src/game/Vida.js): huecos 19 a 29."""
import bpy, sys, os, math, random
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
def caja(loc, dim, m, rot=(0, 0, 0), bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = dim; bpy.ops.object.transform_apply(location=False, rotation=False); o.data.materials.append(m); b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; return o
def roca(loc, s, m, seed, flat=1):
    random.seed(seed); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1, location=loc, rotation=(random.uniform(0, 6), random.uniform(0, 6), random.uniform(0, 6))); o = bpy.context.object; cuts = [(Vector([random.gauss(0, 1) for _ in range(3)]).normalized(), random.uniform(.5, .82)) for _ in range(12)]
    for v in o.data.vertices:
        for n, d in cuts:
            q = v.co.dot(n)-d
            if q > 0: v.co -= n*q*.96
    o.scale = (s, s, s*flat); o.data.materials.append(m); return o
gris, granito, nueva, forja, negro, grana = mat('rock', (1.25, 1.2, 1.12, 1), 3), mat('ob_granito', (1.25, 1.22, 1.18, 1), 1.6), mat('ob_aserrada', (1.05, .98, .85, 1), 1.2, .7), mat('ob_forja', (1.6, 1.6, 1.65, 1), 2, .45, .85), mat('rock#c', (.12, .11, .11, 1), 5, .5), mat('ob_granito#r', (1.4, 1.12, 1.02, 1), 1.6)
random.seed(9); G = {}
G[21] = [roca((d*math.cos(a), d*math.sin(a)*.8, max(.02, .3*(1-d/.44))*q), random.uniform(.045, .08), gris, 50+i) for i in range(210) for a, d, q in [(random.uniform(0, 6.28), .44*math.sqrt(random.random()), random.uniform(.55, 1))]]
G[22] = [caja(((i-(2-y)/2)*.2+random.uniform(-.008, .008), (j-(1-y)/2)*.2, y*.17), (.185, .185, .16), grana if (i*3+j*5+y) % 4 == 0 else granito, (0, 0, random.uniform(-.06, .06)), .02) for y in range(3) for i in range(3-y) for j in range(max(1, 2-y))]
G[23] = [caja((0, (j-(1-y % 2*.0)/1)*.2, y*.19), (1.0+random.uniform(-.05, .05), .18, .18), nueva, (0, 0, random.uniform(-.02, .02)), .01) for y in range(2) for j in range(3)]
G[24] = [caja((random.uniform(-.02, .02), (j-1)*.24, y*.055), (1.0+random.uniform(-.05, .05), .225, .035), nueva, (0, 0, random.uniform(-.02, .02)), .004) for y in range(6) for j in range(3)]
G[25] = [roca((d*math.cos(a), d*math.sin(a)*.8, max(.05, .34*(1-d/.42))*q), random.uniform(.07, .12), negro, 150+i) for i in range(60) for a, d, q in [(random.uniform(0, 6.28), .4*math.sqrt(random.random()), random.uniform(.5, 1))]]
G[26] = [caja(((j-1)*.19 if y % 2 == 0 else 0, 0 if y % 2 == 0 else (j-1)*.19, y*.1), (.14, .6, .09) if y % 2 == 0 else (.6, .14, .09), forja, (0, 0, random.uniform(-.03, .03)), .03) for y in range(3) for j in range(3)]
G[27] = [o for k in range(3) for x, z in [((k-1)*.21, 0 if k != 1 else 0)] for o in (caja((x, 0, .012), (.17, 1.0, .022), forja, bevel=.004), caja((x, 0, .1), (.024, 1.0, .16), forja, bevel=.004), caja((x, 0, .195), (.085, 1.0, .05), forja, bevel=.014))]
random.seed(3); G[28] = []
for i in range(9):
    a, x, y, z = random.uniform(-.5, .5)+(i % 2)*1.2, random.uniform(-.14, .14), random.uniform(-.12, .12), .02+i*.022; G[28] += [caja((x, y, z), (.036, .42, .036), forja, (0, 0, a), .006), caja((x+math.sin(a)*-.21, y+math.cos(a)*.21, z), (.1, .035, .07), forja, (0, 0, a), .012)]
haft = bpy.data.objects.new('h', None); G[29] = [caja((0, 0, 0), (.035, .9, .028), nueva, (0, 0, 0), .012)]; pts = [(-.05, .33), (.06, .345), (.15, .30), (.235, .235), (.25, .38), (.235, .52), (.15, .46), (.06, .43), (-.05, .445)]; n = len(pts); th = lambda x: .004 if x > .2 else .032 if x < .08 else .018
me = bpy.data.meshes.new('hacha'); me.from_pydata([(x, y, th(x)) for x, y in pts]+[(x, y, -th(x)) for x, y in pts], [], [tuple(range(n)), tuple(range(2*n-1, n-1, -1))]+[(i, n+i, n+(i+1) % n, (i+1) % n) for i in range(n)]); o = bpy.data.objects.new('hacha', me); sc.collection.objects.link(o)
o.data.materials.append(forja); G[29].append(o)
ocre = mat('sand', (1.1, 1.0, .82, 1), 3)
bpy.ops.mesh.primitive_cone_add(vertices=90, radius1=.5, radius2=0, depth=.34, end_fill_type='NOTHING', location=(0, 0, .17)); o = bpy.context.object; su = o.modifiers.new('s', 'SUBSURF'); su.subdivision_type = 'SIMPLE'; su.levels = 5; bpy.ops.object.modifier_apply(modifier='s')
for v in o.data.vertices:
    d = math.hypot(v.co.x, v.co.y); v.co.z = .2*math.exp(-(d/.27)**2)*1.7-.17+noise.noise(v.co*9)*.012+noise.noise(v.co*60)*.004; v.co.x *= 1.05+noise.noise(v.co*4)*.12
for q in o.data.polygons: q.use_smooth = True
o.data.materials.append(ocre); G[30] = [o]+[roca((random.uniform(-.5, .5), random.uniform(-.4, .4), .005), random.uniform(.008, .018), ocre, 900+i) for i in range(26)]
import gzip; open('/tmp/obra.glb', 'wb').write(gzip.decompress(open('public/models/obra.glz', 'rb').read())); antes = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath='/tmp/obra.glb'); yute = mat('canvas', (1.0, .86, .62, 1), 2.4, .95); G[31] = []
for o in set(bpy.data.objects)-antes:
    if o.name.startswith('saco'): o.data.materials.clear(); o.data.materials.append(yute); k = int(o.name[4]); o.rotation_mode = 'XYZ'; o.location = (0, 0, .08+k*.165); o.rotation_euler = (0, 0, .12-k*.35); G[31].append(o)
    else: bpy.data.objects.remove(o)
wood_all, ore_all = wood, ore; G[19], G[20] = wood, ore
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = S*2; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
for e, rot, col in ((4.2, (.85, .15, -.6), (1, .93, .82)), (1.6, (1.1, -.2, 2.4), (.7, .82, 1))): l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = e; l.data.color = col; l.rotation_euler = rot; sc.collection.objects.link(l)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam; old = Image.open(OUT).convert('RGBA'); sheet = Image.new('RGBA', (S*6, S*6), (0, 0, 0, 0)); sheet.paste(old, (0, 0)); SOLO = [int(q) for q in os.environ.get('SOLO', '').split()]
ALL = [o for l in G.values() for o in l]
for i, mine in sorted(G.items()):
    if SOLO and i not in SOLO: continue
    for o in ALL: o.hide_render = o not in mine
    bpy.context.view_layer.update(); d = Vector((.25, -.35, 1) if i == 29 else (.5, -1, .5)).normalized(); rot = (-d).to_track_quat('-Z', 'Y').to_matrix(); inv = rot.inverted(); P = [inv @ (o.matrix_world @ v.co) for o in mine for v in o.data.vertices]; lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]
    c = rot @ Vector([(a+b)/2 for a, b in zip(lo, hi)]); cam.data.ortho_scale = max(hi[0]-lo[0], hi[1]-lo[1])*1.1; cam.rotation_euler = rot.to_euler(); cam.location = c+rot @ Vector((0, 0, 6)); sc.render.filepath = f'/tmp/ico_{i}.png'; bpy.ops.render.render(write_still=True)
    sheet.paste(Image.open(sc.render.filepath).resize((S, S), Image.LANCZOS), (i % 6*S, i//6*S))
sheet.save(OUT, quality=88, method=6); bg = Image.new('RGB', sheet.size, '#e8dcc0'); bg.paste(sheet, (0, 0), sheet); bg.save('/tmp/ico.jpg')
