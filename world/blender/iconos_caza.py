"""Iconos de caza, cartas y tesoros: python3 iconos_caza.py <rifle.glb> <hoja actual .webp> <salida.webp>. Se añaden a la hoja de iconos_vida.py, en el orden de ICONOS (src/game/Vida.js)."""
import bpy, sys, math, random
from mathutils import Vector, Matrix, noise
from PIL import Image, ImageDraw, ImageFilter
RIFLE, OLD, OUT = sys.argv[1:4]; S = 176; N0 = 32
ICONOS = 'rifle balas piel piel_conejo piel_lobo piel_oso carne asado mapa carta cuerda medallon'.split()
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; random.seed(4)
def mat(name, col, rough=.6, metal=0, img=None, bump=0, scale=30):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if img: t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if bump: n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6; bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; nt.links.new(n.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    return m
def obj(icon, me, m=None): o = bpy.data.objects.new(icon, me); o['i'] = icon; sc.collection.objects.link(o); m and me.materials.append(m); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
def last(icon, m): o = bpy.context.object; o['i'] = icon; o.data.materials.append(m); [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
bpy.ops.import_scene.gltf(filepath=RIFLE)
for o in bpy.data.objects:
    if o.type == 'MESH': o['i'] = 'rifle'
brass, lead = mat('laton', (.72, .42, .12), .25, 1), mat('cobre', (.55, .2, .09), .3, 1)
for i, (x, y, a) in enumerate(((0, 0, 0), (.021, .004, .1), (-.02, .006, -.08), (.01, .024, .05), (-.011, .026, 0))):
    bpy.ops.mesh.primitive_cylinder_add(radius=.009, depth=.04, location=(x, y, .02), vertices=28); last('balas', brass); bpy.ops.mesh.primitive_cylinder_add(radius=.0103, depth=.003, location=(x, y, .0015), vertices=28); last('balas', brass)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.0082, location=(x, y, .04)); q = last('balas', lead); q.scale.z = 1.5
# pieles: el contorno de un cuero abierto, con pelo de verdad
def piel(icon, size, col, root, length, tail=False, n=9000):
    pts = [(0, .52), (.1, .5), (.13, .36), (.42, .46), (.47, .38), (.27, .2), (.26, -.12), (.44, -.36), (.39, -.45), (.17, -.33), (.06, -.42), (.035, -.72 if tail else -.5), (0, -.74 if tail else -.52)]; ring = pts+[(-x, y) for x, y in pts[-2:0:-1]]
    c = bpy.data.curves.new(icon, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; sp = c.splines.new('BEZIER'); sp.bezier_points.add(len(ring)-1)
    for p, (x, y) in zip(sp.bezier_points, ring): p.co = (x*size, y*size, 0); p.handle_left_type = p.handle_right_type = 'AUTO'
    sp.use_cyclic_u = True; sp.resolution_u = 8; o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); md = o.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'
    o.modifiers.clear(); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02*size; r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .014*size; bpy.ops.object.modifier_apply(modifier='s'); bpy.ops.object.modifier_apply(modifier='r')
    for v in o.data.vertices: v.co.z += (noise.noise(v.co*5/size)*.05+abs(v.co.x/size)**2*-.25)*size
    o['i'] = icon; o.data.materials.append(mat(icon, root, .9)); h = mat(icon+'h', col, .6); o.data.materials.append(h); ps = o.modifiers.new('p', 'PARTICLE_SYSTEM').particle_system.settings; ps.type = 'HAIR'; ps.count = n; ps.hair_length = length; ps.hair_step = 4; ps.render_step = 4
    ps.material = 2; ps.brownian_factor = .012; ps.normal_factor = .012; ps.tangent_factor = .0; ps.object_align_factor = (0, -.03, 0); ps.child_type = 'INTERPOLATED'; ps.rendered_child_count = 6; ps.root_radius = .0025*size*100/100; ps.tip_radius = .0004; ps.radius_scale = .6*size; o.select_set(False)
piel('piel', 1, (.42, .22, .1), (.3, .17, .09), .035); piel('piel_conejo', .5, (.42, .34, .26), (.35, .27, .2), .03); piel('piel_lobo', .9, (.33, .31, .29), (.2, .18, .16), .075, True); piel('piel_oso', 1.2, (.1, .05, .025), (.06, .03, .02), .1)
# chuletón: crudo y asado
def filete(icon, m1, m2, m3):
    ring = [(math.cos(a)*(.1+.02*math.sin(a*2+1)+.012*math.sin(a*3)), math.sin(a)*(.075+.012*math.cos(a*3))) for a in [i/60*math.tau for i in range(60)]]
    for k, (m, z0, z1) in enumerate(((m2, 0, .03), (m1, -.002, .033))):
        f = 1 if k == 0 else .9; v = [(x*f, y*f, z) for z in (z0, z1) for x, y in ring]; me = bpy.data.meshes.new(icon); me.from_pydata(v, [], [tuple(range(60, 120)), tuple(range(59, -1, -1))]+[(i, (i+1) % 60, 60+(i+1) % 60, 60+i) for i in range(60)]); o = obj(icon, me, m); b = o.modifiers.new('b', 'BEVEL'); b.width = .007; b.segments = 4; b.limit_method = 'ANGLE'
    bpy.ops.mesh.primitive_cylinder_add(radius=.016, depth=.037, location=(-.05, .012, .0165), vertices=30); last(icon, m3)
filete('carne', mat('roja', (.42, .025, .02), .35, 0, None, .25, 40), mat('grasa', (.85, .68, .55), .45), mat('hueso', (.9, .82, .68), .5)); filete('asado', mat('hecha', (.13, .045, .017), .38, 0, None, .6, 70), mat('dorada', (.36, .16, .05), .4, 0, None, .3, 60), mat('hueso2', (.75, .6, .42), .5))
# mapa y carta
I = Image.new('RGB', (512, 512), '#c9a86c'); d = ImageDraw.Draw(I)
for _ in range(2600): x, y, r = random.random()*512, random.random()*512, random.random()*9; c = random.randint(-14, 14); d.ellipse((x-r, y-r, x+r, y+r), fill=(200+c, 167+c, 108+c))
I = I.filter(ImageFilter.GaussianBlur(5)); d = ImageDraw.Draw(I)
for e in range(26): d.rectangle((e, e, 511-e, 511-e), outline=(110+e*3, 78+e*3, 38+e*2))
P = [(70, 420), (120, 330), (210, 350), (250, 260), (330, 250), (380, 150)]
for a, b in zip(P, P[1:]):
    for k in range(0, 10, 2): d.line((a[0]+(b[0]-a[0])*k/10, a[1]+(b[1]-a[1])*k/10, a[0]+(b[0]-a[0])*(k+1)/10, a[1]+(b[1]-a[1])*(k+1)/10), fill='#3a2412', width=8)
d.line((350, 110, 415, 185), fill='#a01e12', width=17); d.line((415, 110, 350, 185), fill='#a01e12', width=17)
for x, y in ((130, 170), (185, 140), (240, 180)): d.line((x-34, y+40, x, y-22, x+34, y+40), fill='#4a3018', width=7)
d.line((40, 270, 130, 250, 180, 280, 170, 470), fill='#5a6d78', width=8); I.save('/tmp/mapa.png')
def hoja(icon, img, w, h, curl, rough=.9):
    n = 40; v = [((i/n-.5)*w, (j/n-.5)*h, curl*(abs(i/n-.5)*2)**3+.01*math.sin(j/n*9+i/n*3)*w) for j in range(n+1) for i in range(n+1)]; f = [(j*(n+1)+i, j*(n+1)+i+1, (j+1)*(n+1)+i+1, (j+1)*(n+1)+i) for j in range(n) for i in range(n)]
    me = bpy.data.meshes.new(icon); me.from_pydata(v, [], f); u = me.uv_layers.new(); [setattr(u.data[l], 'uv', ((v[me.loops[l].vertex_index][0]/w+.5), v[me.loops[l].vertex_index][1]/h+.5)) for l in range(len(me.loops))]; m = mat(icon, (1, 1, 1), rough, 0, bpy.data.images.load(img)); o = obj(icon, me, m); o.modifiers.new('s', 'SOLIDIFY').thickness = .004
hoja('mapa', '/tmp/mapa.png', .3, .3, .045)
I = Image.new('RGB', (512, 330), '#e9dcbc'); d = ImageDraw.Draw(I); d.line((0, 0, 256, 190, 512, 0), fill='#a8946a', width=6); d.line((0, 330, 215, 160), fill='#c9b78e', width=4); d.line((512, 330, 297, 160), fill='#c9b78e', width=4); d.rectangle((0, 0, 511, 329), outline='#b7a37a', width=6); I.save('/tmp/carta.png'); hoja('carta', '/tmp/carta.png', .3, .193, .006)
bpy.ops.mesh.primitive_uv_sphere_add(radius=.022, location=(0, -.012, .006)); q = last('carta', mat('lacre', (.42, .015, .012), .3, 0, None, .3, 90)); q.scale.z = .35
# cuerda enrollada y medallón
hemp = mat('canamo', (.5, .35, .17), .95)
for k in range(5):
    v = []; R = .1+.004*math.sin(k*2); [v.append((math.cos(a)*(R+.012*(k % 2)), math.sin(a)*(R+.012*((k+1) % 2)), k*.013+.004*math.sin(a*2+k))) for a in [i/90*math.tau for i in range(90)]]
    for ph in range(3):
        c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .0048; s = c.splines.new('NURBS'); m = 360; s.points.add(m-1); s.use_cyclic_u = True
        for i in range(m): p = Vector(v[i*90//m]); w = Vector(v[(i*90//m+1) % 90]); p = p.lerp(w, (i*90/m) % 1); a = i/m*math.tau; t = a*34+ph*math.tau/3; rad = Vector((math.cos(a), math.sin(a), 0)); p += rad*math.cos(t)*.0048+Vector((0, 0, 1))*math.sin(t)*.0048; s.points[i].co = (*p, 1)
        o = bpy.data.objects.new('c', c); o['i'] = 'cuerda'; c.materials.append(hemp); sc.collection.objects.link(o)
gold = mat('oro', (1, .5, .1), .28, 1, None, .12, 60); bpy.ops.mesh.primitive_cylinder_add(radius=.035, depth=.006, vertices=64, rotation=(math.pi/2, 0, 0)); q = last('medallon', gold); q.modifiers.new('b', 'BEVEL').width = .002
bpy.ops.mesh.primitive_torus_add(major_radius=.035, minor_radius=.0032, rotation=(math.pi/2, 0, 0), major_segments=64); last('medallon', gold); bpy.ops.mesh.primitive_uv_sphere_add(radius=.012, location=(0, -.003, 0)); q = last('medallon', mat('rubi', (.5, .005, .02), .05)); q.scale.y = .5
for i in range(8): a = i*math.tau/8; bpy.ops.mesh.primitive_uv_sphere_add(radius=.0032, location=(math.cos(a)*.022, -.0035, math.sin(a)*.022)); last('medallon', gold)
for i in range(26):
    for s in (-1, 1): t = i/25; bpy.ops.mesh.primitive_torus_add(major_radius=.0042, minor_radius=.0011, location=(s*(t*.05*(1.25-t*.5)), 0, .04+t*.075), rotation=(math.pi/2 if i % 2 else 0, s*.6, 0), major_segments=14, minor_segments=6); last('medallon', gold)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = S*2; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
for e, rot, col in ((4.2, (.85, .15, -.6), (1, .93, .82)), (1.6, (1.1, -.2, 2.4), (.7, .82, 1))): l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = e; l.data.color = col; l.rotation_euler = rot; sc.collection.objects.link(l)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_start = .001
VIEW = dict(rifle=(1, .12, .15), balas=(.4, -1, .5), piel=(0, -.35, 1), piel_conejo=(0, -.35, 1), piel_lobo=(0, -.35, 1), piel_oso=(0, -.35, 1), carne=(.2, -.8, 1), asado=(.2, -.8, 1), mapa=(.15, -.5, 1), carta=(.15, -.45, 1), cuerda=(.2, -.8, 1), medallon=(.15, -1, .1)); TURN = dict(rifle=-.62)
old = Image.open(OLD).convert('RGBA').crop((0, 0, S*6, S*6)); sheet = Image.new('RGBA', (S*6, S*8), (0, 0, 0, 0)); sheet.paste(old, (0, 0))
for i, n in enumerate(ICONOS):
    mine = [o for o in bpy.data.objects if o.get('i') == n]
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVE'): o.hide_render = o not in mine
    bpy.context.view_layer.update(); v = Vector(VIEW[n]).normalized(); rot = (-v).to_track_quat('-Z', 'Y').to_matrix() @ Matrix.Rotation(TURN.get(n, 0), 3, 'Z'); inv = rot.inverted(); P = [inv @ (o.matrix_world @ Vector(c)) for o in mine for c in o.bound_box]
    lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]; c = rot @ Vector([(x+y)/2 for x, y in zip(lo, hi)]); cam.data.ortho_scale = max(hi[0]-lo[0], hi[1]-lo[1])*(1.1 if n[:4] != 'piel' else 1.2); cam.rotation_euler = rot.to_euler(); cam.location = c+v*5; cam.data.clip_end = 20
    sc.render.filepath = f'/tmp/ico_{n}.png'; bpy.ops.render.render(write_still=True); k = N0+i; sheet.paste(Image.open(sc.render.filepath).resize((S, S), Image.LANCZOS), (k % 6*S, k//6*S))
sheet.save(OUT, quality=88, method=6); bg = Image.new('RGB', sheet.size, '#e8dcc0'); bg.paste(sheet, (0, 0), sheet); bg.save('/tmp/s/ico.jpg')
