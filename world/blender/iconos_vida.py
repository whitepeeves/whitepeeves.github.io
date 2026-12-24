"""Iconos del inventario, dibujados con los propios modelos: python3 iconos_vida.py <mercado.blend> <modelos Poly Haven> <oro ambientCG> <tex/m> <materials.json> <salida.webp>
Una hoja de 6 columnas en el orden de ICONOS (src/game/Vida.js)."""
import bpy, sys, os, math, json, random
from mathutils import Vector, noise
from PIL import Image
B, PH, AU, T, SHJ, OUT = sys.argv[1:7]; S = 176
ICONOS = 'piedra cuarzo oro trigo maiz pipas lavanda pescado hortaliza uvas manzana pan queso estofado cantimplora farol pico azada cana'.split()
bpy.ops.wm.open_mainfile(filepath=B); SH = json.load(open(SHJ)); sc = bpy.context.scene
PLAIN = {'loza': .25, 'liso': .6, 'llama': .5, 'vidrio': .05}
for m in bpy.data.materials:
    n = m.name.split('.')[0]; nt = m.node_tree; b = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None) if nt else None
    if not b or n.startswith('sc_'): continue
    c = nt.nodes.new('ShaderNodeVertexColor'); c.layer_name = 'Color'; 
    if n in PLAIN: b.inputs['Roughness'].default_value = PLAIN[n]; n not in ('llama', 'vidrio') and nt.links.new(c.outputs[0], b.inputs['Base Color']); 
    if n == 'vidrio': b.inputs['Transmission Weight'].default_value = 1; b.inputs['Alpha'].default_value = 1
    if not os.path.exists(f'{T}/{n}_a.webp'): continue
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{T}/{n}_a.webp'); x = nt.nodes.new('ShaderNodeMixRGB'); x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(t.outputs[0], x.inputs[1]); nt.links.new(c.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], b.inputs['Base Color'])
    q = f'{T}/{SH.get(n, n)}_n.webp'
    if os.path.exists(q): tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(q); tn.image.colorspace_settings.name = 'Non-Color'; nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])
def mat(name, **k): m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; [setattr(b.inputs[q.replace('_', ' ')], 'default_value', v) for q, v in k.items()]; return m
# piedra escaneada, cristales de cuarzo y pepita de oro
before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{PH}/moon_rock_03/moon_rock_03.gltf'); r = next(o for o in bpy.data.objects if o not in before and o.type == 'MESH'); r.name = 'piedra'; 
q = mat('q', Base_Color=(.93, .9, .92, 1), Roughness=.12, Transmission_Weight=.45, IOR=1.5); vs, fs = [], []; random.seed(5)
for i in range(11):
    a = i*2.4; tilt = .16+.09*math.sqrt(i)*1.6; h = .16*(1-.045*i)*random.uniform(.75, 1.1); w = .026*random.uniform(.7, 1.15); d = Vector((math.cos(a)*math.sin(tilt), math.sin(a)*math.sin(tilt), math.cos(tilt))); u = d.orthogonal().normalized(); v = d.cross(u); o = Vector((math.cos(a), math.sin(a), 0))*.016*math.sqrt(i); n = len(vs)
    for t, k in ((0, 1), (h*.76, .92)): vs += [tuple(o+d*t+(u*math.cos(j*math.pi/3)+v*math.sin(j*math.pi/3))*w*k) for j in range(6)]
    vs.append(tuple(o+d*h)); fs += [(n+j, n+(j+1) % 6, n+6+(j+1) % 6, n+6+j) for j in range(6)]+[(n+6+j, n+6+(j+1) % 6, n+12) for j in range(6)]
me = bpy.data.meshes.new('cuarzo'); me.from_pydata(vs, [], fs); me.materials.append(q); o = bpy.data.objects.new('cuarzo', me); sc.collection.objects.link(o)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=.05); g = bpy.context.object; g.name = 'oro'; gm = mat('au', Base_Color=(1, .47, .05, 1), Metallic=1, Roughness=.34); g.data.materials.append(gm)
for v in g.data.vertices: p = v.co*22; k = noise.noise(p*.9)*.55+noise.noise(p*2.3)*.22+abs(noise.noise(p*5))*-.09; v.co *= 1+k; v.co.z *= .72
for p in g.data.polygons: p.use_smooth = True
sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = S*2; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
for l in [o for o in bpy.data.objects if o.type in ('LIGHT', 'CAMERA')]: bpy.data.objects.remove(l)
for e, rot, col in ((4.2, (.85, .15, -.6), (1, .93, .82)), (1.6, (1.1, -.2, 2.4), (.7, .82, 1))): l = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); l.data.energy = e; l.data.color = col; l.rotation_euler = rot; sc.collection.objects.link(l)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam
VIEW = dict(pico=(-1, -.25, .1), azada=(-1, -.55, .15), cana=(-1, -.3, .1), farol=(.2, -1, .18), trigo=(.2, -1, .15), lavanda=(.2, -1, .15), cantimplora=(.35, -1, .15), pipas=(.25, -1, .2), pescado=(.12, -1, .35), estofado=(.3, -1, .75), pan=(.5, -1, .7), oro=(.4, -1, .35)); TURN = dict(pico=-.75, azada=-.7, cana=.75, trigo=.35, lavanda=.35)
sheet = Image.new('RGBA', (S*6, S*math.ceil(len(ICONOS)/6)), (0, 0, 0, 0))
for i, n in enumerate(ICONOS):
    mine = [o for o in bpy.data.objects if o.name in (n, 'esc_'+n) and o.type == 'MESH']
    for o in bpy.data.objects:
        if o.type == 'MESH': o.hide_render = o not in mine
    bpy.context.view_layer.update(); d = Vector(VIEW.get(n, (.45, -1, .55))).normalized(); rot = (-d).to_track_quat('-Z', 'Y').to_matrix(); a = TURN.get(n, 0); from mathutils import Matrix; rot = rot @ Matrix.Rotation(a, 3, 'Z'); inv = rot.inverted(); P = [inv @ (o.matrix_world @ v.co) for o in mine for v in o.data.vertices]
    lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]; c = rot @ Vector([(x+y)/2 for x, y in zip(lo, hi)]); cam.data.ortho_scale = max(hi[0]-lo[0], hi[1]-lo[1])*1.1; cam.rotation_euler = rot.to_euler(); cam.location = c+rot @ Vector((0, 0, 6)); cam.data.clip_end = 20
    sc.render.filepath = f'/tmp/ico_{n}.png'; bpy.ops.render.render(write_still=True); sheet.paste(Image.open(sc.render.filepath).resize((S, S), Image.LANCZOS), (i % 6*S, i//6*S))
sheet.save(OUT, quality=88, method=6); bg = Image.new('RGB', sheet.size, '#e8dcc0'); bg.paste(sheet, (0, 0), sheet); bg.save('/tmp/ico.jpg')
