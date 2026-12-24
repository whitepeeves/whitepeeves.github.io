"""Herramientas, alimentos, puesto de tienda y campamento de los peones. Panes de ambientCG y fruta de Poly Haven (escaneados, CC0); lo demás, modelado aquí.
python3 build_mercado.py <modelos Poly Haven> <carpeta panes ambientCG> <salida.glb>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
import numpy as np
PH, AC, OUTF = sys.argv[1:4]; random.seed(77); R = random.uniform
UVM.update(log_side=.9, beam=.9, oxido=1.3); HI, VIG, TAB, LOG = 'iron#6a6e74', 'beam', 'planks', 'log_side'
SC = {}
def scan(name, tris, size=None, tex=512, src=None):
    """escaneo reducido, apoyado en el suelo y con su propia textura (sin mapas que no se notan a este tamaño)"""
    before, ib = set(bpy.data.objects), set(bpy.data.images)
    if src: bpy.ops.wm.obj_import(filepath=src+'.obj')
    else: bpy.ops.import_scene.gltf(filepath=f'{PH}/{name}/{name}.gltf')
    new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']; rest = [q for q in new if q.type != 'MESH']; bpy.ops.object.select_all(action='DESELECT')
    if name in ('wooden_crate_02',): ms = ms[:1]
    for o in ms: w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w; o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); len(ms) > 1 and bpy.ops.object.join(); o = ms[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    n = sum(len(p.vertices)-2 for p in o.data.polygons)
    if n > tris: d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris/n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    co = np.array([v.co for v in o.data.vertices]); mn, mx = co.min(0), co.max(0); k = size/max(mx-mn) if size else 1; o.data.transform(Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation((-(mn[0]+mx[0])/2, -(mn[1]+mx[1])/2, -mn[2])))
    for p in o.data.polygons: p.use_smooth = True
    m = pbr_material('sc_'+name, rough=.62, metal=0, color=(1, 1, 1)); nt = m.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); t = nt.nodes.new('ShaderNodeTexImage')
    import glob; t.image = bpy.data.images.load(src+'_Color.jpg' if src else sorted(glob.glob(f'{PH}/{name}/textures/*diff*'))[0]); t.image.scale(tex, tex); t.image.pack(); nt.links.new(t.outputs[0], b.inputs['Base Color'])
    o.data.materials.clear(); o.data.materials.append(m); [setattr(p, 'material_index', 0) for p in o.data.polygons]
    if o.data.color_attributes: [o.data.color_attributes.remove(a) for a in list(o.data.color_attributes)]
    while len(o.data.uv_layers) > 1: o.data.uv_layers.remove(o.data.uv_layers[-1])
    o.name = o.data.name = 'sc_'+name; SC[name] = o; [bpy.data.objects.remove(q) for q in rest]; return o
for i, s in (('003', .24), ('006', .16), ('007', .17), ('011', .42)): scan('pan'+i, 420, s, 512, f'{AC}/B{i}/3DBread{i}_LQ-1K-JPG')
for n, t, s in (('food_apple_01', 130, .078), ('sweet_potato', 130, .15), ('yellow_onion', 130, .08), ('food_pears_asian_01', 110, .08)): scan(n, t, s, 256)
scan('wicker_basket_01', 1500, .42); scan('wooden_crate_02', 700, .62); scan('wooden_bucket_02', 1500, .34); scan('wooden_axe_02', 700); scan('brass_pot_01', 1400, .3); scan('wooden_lantern_01', 1500, .3)
def put(name, x, y, z, ry=0, s=1, tilt=(0, 0)):       # copia de un escaneo para la pieza de ahora (se une al exportar)
    o = SC[name]; q = bpy.data.objects.new('c', o.data); q.matrix_world = C3.to_4x4() @ Matrix.Translation((x, y, z)) @ Euler((tilt[0], ry, tilt[1])).to_matrix().to_4x4() @ C3.to_4x4().inverted() @ Matrix.Scale(s, 4); COPIES.append((PIECES[-1].name, q))
COPIES = []
# ───────── herramientas (el origen, donde agarra la mano de arriba; la cabeza hacia −y)
def handle(k, y0, y1, r0, r1, mat, bow=0, flare=0):
    n = 14; G = []
    for i in range(n+1):
        t = i/n; y = y0+(y1-y0)*t; r = r0+(r1-r0)*t+flare*max(0, t-.86)*3; z = bow*sin(t*PI); G.append([(cos(-a/12*2*PI)*r*.78, y, z+sin(-a/12*2*PI)*r*1.12) for a in range(13)])
    k.sheet(G, mat, closed=True, flip=y1 < y0); [k.lathe([(0, 0), (r*.95, 0)], mat, 12, at=(0, y, 0), rot=(0 if up else PI, 0, 0)) for y, r, up in ((y0, r0, y0 > y1), (y1, r1+flare*.42, y1 > y0))]
k = P('pico'); handle(k, .3, -.96, .0165, .0195, 'madera#a87a4c', flare=.018)
secs = []
for i in range(29):              # acero forjado: punta por un lado y corte plano por el otro
    t = -1+i/14; a = abs(t); z = t*.31; y = -.905-.0-.012+.085*a**2.1*(1); w = .017*(1-a*.55) if t < 0 else .017*(1-a)+.027*a; h = .026*(1-a)**.6+.0045 if t < 0 else .026*(1-a)**.7+.003
    if t == -1: w, h = .003, .003
    secs.append([(w*c, y+h*d, z) for c, d in ((-1, -.55), (-.55, -1), (.55, -1), (1, -.55), (1, .55), (.55, 1), (-.55, 1), (-1, .55), (-1, -.55))])
k.sheet(secs, 'oxido#8f8a88', closed=True); k.box(0, -.917, 0, .052, .068, .062, 'oxido#8f8a88', bevel=.012); k.box(0, -.958, 0, .03, .02, .04, 'oxido#8f8a88', bevel=.006); k.box(0, -.972, 0, .008, .012, .032, 'iron#c4c8cc', bevel=0)
[k.sheet([[(q[j][0]*1.03, q[j][1]*1.0+(q[j][1]+.917-.085*abs(-1+i/14)**2.1)*.03, q[j][2]) for j in range(9)] for i, q in list(enumerate(secs))[a:b]], 'iron#c8ccd0', closed=True) for a, b in ((0, 5), (24, 29))]
k = P('azada'); handle(k, .32, -1.1, .015, .018, 'madera#b48a5a', flare=.006); k.lathe([(.021, -.05), (.027, -.045), (.027, .03), (.02, .035), (.021, -.05)], 'oxido#8f8a88', 14, at=(0, -1.08, 0)); k.tube([(0, -1.085, .02), (0, -1.09, .06), (0, -1.1, .09)], [.016, .013, .012], 'oxido#8f8a88', 8, smooth=3)
G = [[((-.085-.012*t)*(1-2*j/6), -1.1-.018*sin(PI*j/6)-.0-.2*t, .085+.03*sin(t*1.7)+.008*cos((j-3)*.5)) for j in range(7)] for t in np.linspace(0, 1, 7)]; k.sheet(G, 'oxido#9a9490', both=False); k.sheet([[(x, y, z-.005) for x, y, z in r] for r in G], 'oxido#9a9490', flip=True); k.box(0, -1.307, .118, .19, .012, .004, 'iron#c8ccd0', bevel=0)
k = P('cana'); k.tube([(0, -.32, 0), (0, .3, 0), (0, 1.2, .01), (0, 2.1, .035), (0, 2.85, .085)], [.0155, .0135, .0095, .006, .003], 'madera#d0a860', 9, smooth=3); [k.ring(0, y, 0 if y < 1 else .02*(y-1), r, .0022, 'madera#8a6432', segs=9, sides=4) for y, r in ((-.05, .0145), (.22, .0138), (.5, .0125), (.8, .0112), (1.1, .0098), (1.42, .0085))]
k.cyl(0, -.2, 0, .0185, .24, 'cuero#6a4024', segs=12, bevel=.004); [k.ring(0, y, 0, .0175, .003, 'st_brass', segs=12, sides=4) for y in (-.08, -.32)]; k.cyl(0, .02, .045, .036, .026, 'st_brass', 'X', 18, bevel=.003); k.cyl(0, .02, .045, .03, .03, 'canvas#e8e0cc', 'X', 16); k.tube([(.015, .02, .045), (.034, .02, .045), (.034, .045, .06), (.048, .045, .06)], .003, 'st_brass', 5); k.box(0, .02, .022, .012, .09, .012, 'st_brass', bevel=.002)
[k.ring(0, y, z+.011, .007, .0014, 'iron', 'Y', 9, 4) for y, z in ((.75, .008), (1.35, .014), (1.95, .03), (2.45, .055), (2.83, .083))]; k.tube([(0, .04, .05), (0, .75, .019), (0, 1.35, .025), (0, 1.95, .041), (0, 2.45, .066), (0, 2.84, .094)], .0009, 'canvas#f4f0e4', 4)
def lantern(k, x, y, z, s=1):
    with k.at(x, y, z, s=(s, s, s)):
        k.tube([(-.07, .06, 0), (-.078, .15, 0), (0, .235, 0), (.078, .15, 0), (.07, .06, 0)], .004, HI, 5, smooth=3); k.lathe([(0, -.13), (.075, -.13), (.08, -.115), (.078, -.06), (.06, -.05), (.052, -.038)], 'st_brass#8a6a42', 20); k.lathe([(.058, .045), (.068, .05), (.058, .08), (.034, .112), (.028, .14), (0, .146)], 'st_brass#8a6a42', 20); k.lathe([(.05, -.038), (.063, 0), (.053, .048)], 'vidrio', 18); k.lathe([(0, -.032), (.013, -.02), (.016, 0), (.007, .028), (0, .04)], 'llama', 8); [k.tube([(cos(a)*.06, -.055, sin(a)*.06), (cos(a)*.074, 0, sin(a)*.074), (cos(a)*.06, .053, sin(a)*.06)], .003, HI, 4, smooth=2) for a in (0, PI/2, PI, 3*PI/2)]
k = P('farol'); lantern(k, 0, -.235, 0)
# ───────── género y comida suelta (para la mano, los iconos y los cajones)
P('pan'); put('pan003', 0, 0, 0)
def cheese(k, x, y, z, s=1, cut=True):
    with k.at(x, y, z, s=(s, s, s)):
        arc = (0, 2*PI*(.84 if cut else 1)); k.lathe([(0, 0), (.115, 0), (.126, .014), (.128, .045), (.124, .07), (.113, .082), (0, .084)], 'liso#d9a03c', 34, arc=arc)
        if cut:
            for a, q in ((0, 1), (arc[1], -1)):
                with k.at(0, 0, 0, ry=a): k.box(.061, .0415, q*.0005, .122, .077, .003, 'liso#f0cf7a', bevel=0); [k.ball(R(.02, .11), R(.015, .065), -q*.0012, R(.004, .009), 'liso#c99a44', 7, 5, sy=1) for _ in range(5)]
k = P('queso'); cheese(k, 0, 0, 0)
k = P('estofado'); k.lathe([(0, .004), (.05, 0), (.055, .008), (.092, .045), (.102, .072), (.094, .074), (.083, .048), (0, .04)], 'madera#8a5c34', 26); k.lathe([(0, .06), (.05, .061), (.09, .058)], 'liso#7a3c1a', 26)
for i in range(16): a = i*2.4; r = .018*math.sqrt(i); k.ball(cos(a)*r, .06, sin(a)*r, R(.009, .015), random.choice(('liso#c9702c', 'liso#d8b46a', 'liso#5a2c16', 'liso#6a7a34')), 7, 5, sy=.7)
k.tube([(.05, .066, .0), (.11, .1, .02), (.17, .125, .035)], .005, 'madera#6a4426', 6, smooth=2)
k = P('cantimplora'); k.lathe([(0, -.036), (.05, -.035), (.092, -.022), (.1, 0), (.092, .022), (.05, .035), (0, .036)], 'cuero#8a5a34', 30, 'Z', at=(0, .11, 0)); k.ring(0, .11, 0, .1, .006, 'cuero#4a2c18', 'Z', 30, 6); k.lathe([(.016, 0), (.016, .03), (.02, .032), (.02, .04), (.013, .042), (.013, .06), (0, .062)], 'st_brass', 14, at=(0, .205, 0)); k.tube([(-.1, .13, 0), (-.13, .22, 0), (-.07, .32, 0), (.07, .32, 0), (.13, .22, 0), (.1, .13, 0)], .006, 'cuero#4a2c18', 6, smooth=4); [k.ring(0, .11, s*.0345, .045, .003, 'cuero#4a2c18', 'Z', 24, 5) for s in (-1, 1)]
def sheaf(k, head, n, h, r, stem='canvas#c9b46a', tie='canvas#7a5a34'):
    for i in range(n):
        a = i*2.4; q = r*math.sqrt((i+.5)/n); x0, z0 = cos(a)*q*1.5, sin(a)*q*1.5; x1, z1 = cos(a)*q*2.6+R(-.01, .01), sin(a)*q*2.6+R(-.01, .01); hh = h*R(.86, 1.06); k.tube([(x0, 0, z0), (x0*.5, h*.42, z0*.5), (x1, hh, z1)], .0022, stem, 4, smooth=2); head(x1, hh, z1, x1*1.6, z1*1.6)
    k.lathe([(r*1.02, -.016), (r*1.1, 0), (r*1.02, .016)], tie, 14, at=(0, h*.42, 0))
k = P('trigo'); sheaf(k, lambda x, y, z, dx, dz: [k.lathe([(0, 0), (.0065, .012), (.007, .03), (.004, .05), (0, .062)], 'canvas#e0b850', 5, at=(x, y, z), rot=(dz*5, 0, -dx*5)), [k.tube([(x, y+.03, z), (x+cos(b)*.012+dx*.3, y+.1, z+sin(b)*.012+dz*.3)], .0005, 'canvas#e8cc78', 3, caps=False) for b in (0, 2.1, 4.2)]], 40, .5, .022)
k = P('lavanda'); sheaf(k, lambda x, y, z, dx, dz: [k.ball(x+dx*q*.05, y+q*.012, z+dz*q*.05, .0075-.0006*q, random.choice(('liso#7a62b8', 'liso#8a72c4', 'liso#6a52a4')), 6, 4) for q in range(6)], 34, .34, .018, 'canvas#7a8a52', 'canvas#d8c8a0')
k = P('maiz')
with k.at(0, .03, 0, rz=-PI/2):
    k.lathe([(0, -.1), (.021, -.095), (.024, -.04), (.022, .03), (.015, .08), (0, .1)], 'liso#d8a030', 14)
    for j in range(17):
        y = -.092+j*.011; rr = .0235*math.sqrt(max(.05, 1-max(0, (y+.02)/.125)**2)); [k.ball(cos((i+.5*(j % 2))/13*2*PI)*rr, y, sin((i+.5*(j % 2))/13*2*PI)*rr, .0056, random.choice(('liso#f0bc3c', 'liso#e8ac2c', 'liso#f4c850')), 5, 3) for i in range(13)]
    for i in range(6): a = i*PI/3; k.sheet([[(cos(a+w*.35)*(.02+.012*sin(t*3)), -.115+t*.13, sin(a+w*.35)*(.02+.012*sin(t*3))+0*w) if t < .7 else (cos(a+w*.35*(1.6-t))*(.03+.05*(t-.7)*3), -.115+t*.13, sin(a+w*.35*(1.6-t))*(.03+.05*(t-.7)*3)) for w in (-1, 0, 1)] for t in np.linspace(0, 1, 6)], 'canvas#a8b060', both=True)
k = P('pipas'); k.lathe([(0, .012), (.03, .013), (.052, .008), (.056, 0), (.03, -.012), (0, -.016)], 'liso#5a3a1c', 24, 'Z', at=(0, .11, 0))
for i in range(150): a = i*2.39996; r = .0042*math.sqrt(i); k.ball(cos(a)*r, .11+sin(a)*r, .0125-r*r*1.6, .0026, 'liso#2c1c10' if r > .022 else 'liso#7a6a2c', 4, 3)
for i in range(34): a = i*2*PI/34+R(-.04, .04); L = R(.045, .06); c, s = cos(a), sin(a); k.sheet([[(c*(.05+L*t)-s*w*.009*sin(PI*min(1, t*.85+.12)), .11+s*(.05+L*t)+c*w*.009*sin(PI*min(1, t*.85+.12)), .003+(i % 2)*.004-.008*t*t) for w in (-1, 0, 1)] for t in (0, .3, .6, .85, 1)], 'liso#f0b41e' if i % 3 else 'liso#e8a010', both=True)
def fish(k, x, y, z, s=1, ry=0):
    with k.at(x, y, z, ry=ry, s=(s, s, s)):
        G = []; col = 'loza#8a9aa0'
        for i in range(17): t = i/16; b = .036*sin(PI*min(1, t**.72*1.02))**.8*(1-.25*t)+.0055; w = b*.46; G.append([(-.15+t*.27, b*sin(-a/14*2*PI)*(1.05 if sin(-a/14*2*PI) < 0 else .95), w*cos(-a/14*2*PI)) for a in range(15)])
        k.sheet([[(p[0], p[1], p[2]) for p in r] for r in G], 'loza#aab4b4', closed=True); k.sheet([[(p[0], p[1]*1.004, p[2]*1.01) for p in r[8:14]] for r in G], 'loza#5c6e6c'); 
        for u in (-1, 1): k.sheet([[(.112, .004*u, 0), (.112, 0, .001)], [(.165, .045*u, 0), (.145, .008*u, .001)]], 'loza#6c7c78', both=True); k.ball(-.122, .008, u*.0095, .0052, 'loza#e8d890', 8, 5); k.ball(-.1225, .008, u*.0125, .003, 'liso#101010', 6, 4); k.sheet([[(-.07, -.006, u*.0155), (-.066, -.016, u*.015)], [(-.03, -.016, u*.024), (-.035, -.03, u*.02)]], 'loza#8c9a94', both=True)
        k.prism([(-.035, .028), (-.012, .056), (.022, .046), (.05, .02)], .003, 'loza#6c7c78', z0=-.0015)
k = P('pescado'); fish(k, 0, .018, 0, 1.15)
P('manzana'); put('food_apple_01', 0, 0, 0)
def carrot(k, x, y, z, ry=0): 
    with k.at(x, y, z, ry=ry, rz=PI/2): k.lathe([(0, -.075), (.004, -.07), (.0125, .02), (.016, .06), (.013, .072), (0, .074)], 'liso#d9702a', 11); [k.tube([(0, .07, 0), (cos(a)*.012, .11, sin(a)*.012), (cos(a)*.035, .15, sin(a)*.03)], .002, 'liso#5c8a34', 4, smooth=2) for a in (0, 1.3, 2.6, 3.9, 5.2)]
k = P('hortaliza'); put('yellow_onion', -.05, 0, .02); put('sweet_potato', .035, 0, -.035, .6); carrot(k, .01, .014, .06, .2); carrot(k, .0, .013, .095, -.1)
def grapes(k, x, y, z, s=1, c=('liso#4a2350', 'liso#5a2c60', 'liso#3c1c48')):
    with k.at(x, y, z, s=(s, s, s)):
        for i in range(44): t = i/44; a = i*2.4; r = .042*(1-t)**.7+.004; k.ball(cos(a)*r, .025+.0*t+(1-t)*.0+.1-.1*t if False else .115-.1*t, sin(a)*r*.8, .0118, random.choice(c), 8, 6)
        k.tube([(0, .11, 0), (.004, .14, 0), (.012, .16, .003)], .0028, 'madera#6a5a2c', 5, smooth=2)
k = P('uvas'); grapes(k, 0, 0, 0)
# ───────── el puesto: 2,8 × 2,2 m. La cara al público, hacia +z
k = P('puesto')
for x in (-1.38, 1.38):
    k.box(x, 1.12, .92, .1, 2.24, .1, VIG, bevel=.012); k.box(x, 1.32, -.92, .1, 2.64, .1, VIG, bevel=.012); k.box(x, 2.38, 0, .08, .1, 2.35, VIG, rot=(-.2, 0, 0) if False else (.205, 0, 0), bevel=.01); k.box(x, .42, 0, .07, .09, 1.8, VIG, bevel=.01); [k.box(x-math.copysign(.2, x), y, z, .5, .06, .06, VIG, rot=(0, 0, math.copysign(.8, x)), bevel=.008) for y, z in ((2.02, .92), (2.42, -.92))]
k.box(0, 2.19, .92, 2.95, .1, .09, VIG, bevel=.012); k.box(0, 2.59, -.92, 2.95, .1, .09, VIG, bevel=.012); [k.box(0, y, -.93, 2.8, .16, .03, TAB+c, bevel=.004) for y, c in zip([.2+i*.17 for i in range(9)], ['', '#d8ccbc', '#c8b8a4']*3)]
# toldo de lona a franjas, con su comba y la faldilla ondulada
def roof(x, t): return 2.68-.44*t-.035*sin(PI*((x+1.55)/3.1*4 % 1))*sin(PI*t)-.05*sin(PI*(x+1.55)/3.1)*sin(PI*t)
for i in range(10):
    c = 'canvas#a8443a' if i % 2 else 'canvas#efe4cc'; xs = [-1.55+.31*(i+j/3) for j in range(4)]; k.sheet([[(x, roof(x, t), -1.08+2.3*t) for x in xs] for t in np.linspace(0, 1, 9)], c, both=True, flip=True); k.sheet([[(x, 2.24-q*(.2+(.05*sin(PI*(j/3)))), 1.22+.03*sin(q*2.2)+.012*sin(x*9)) for j, x in enumerate(xs)] for q in (0, .5, 1)], c, both=True, flip=True)
# mostrador con cajones inclinados
k.box(0, .86, .5, 2.72, .05, .82, TAB, bevel=.01); k.box(0, .45, .88, 2.62, .74, .03, TAB+'#c8b8a4', bevel=.004); [k.box(-1.3+i*.29, .45, .9, .27, .76, .02, TAB+random.choice(('', '#d8ccbc', '#b8a894')), bevel=.004) for i in range(10)]; k.box(0, .8, .9, 2.7, .07, .05, VIG, bevel=.008)
def tray(k, x, w, fill, z=.62, y=.93):
    with k.at(x, y, z, rx=.3): [k.box(0, .05, s*.23, w, .1, .016, TAB+'#d8c8b0', bevel=.003) for s in (-1, 1)]; [k.box(s*(w/2-.008), .05, 0, .016, .1, .46, TAB+'#d8c8b0', bevel=.003) for s in (-1, 1)]; k.box(0, .006, 0, w, .012, .46, TAB, bevel=0)
    for px, pz, h in fill[1](w): c, s = cos(.3), sin(.3); yy = .015+h; put(fill[0], x+px, y+yy*c-pz*s, z+yy*s+pz*c, R(0, 6), R(.92, 1.08), (.3+R(-.3, .3), R(-.3, .3)))
def grid(d, hh, n=2): return lambda w: [((i+.5+(.5 if q % 2 else 0))*d-w/2+.02+R(-.006, .006), (j+.5+(.5 if q % 2 else 0))*d-.21+R(-.006, .006), q*hh) for q in range(n) for i in range(int((w-.04)/d)-(q % 2)) for j in range(int(.42/d)-(q % 2))]
tray(k, -1.08, .46, ('food_apple_01', grid(.082, .058))); tray(k, -.58, .46, ('yellow_onion', grid(.086, .06))); tray(k, .92, .42, ('food_pears_asian_01', grid(.085, .06))); tray(k, .46, .42, ('sweet_potato', lambda w: [(R(-.14, .14), R(-.16, .16), .02+q*.012) for q in range(12)]))
for i, (n, x, z) in enumerate((('pan003', -.2, .42), ('pan003', .04, .36), ('pan006', -.18, .66), ('pan007', .02, .62), ('pan007', .1, .74), ('pan006', -.06, .78))): put(n, x, .885, z, R(0, 6))
put('wicker_basket_01', 1.16, .885, .28, .2, .72); [put('pan011', 1.1+q*.045, .93, .27+R(-.04, .04), 1.2+R(-.3, .3), .95, (-1.1+R(-.1, .1), R(-.2, .2))) for q in range(4)]
# balda de atrás: quesos, tarros, botellas y ropa doblada
for y in (1.0, 1.45): k.box(0, y, -.76, 2.6, .035, .3, TAB, bevel=.006)
[cheese(k, -1.0+i*.3, 1.02+j*.086, -.76, 1, cut=(i == 1 and j == 1)) for i in range(2) for j in range(2 if i else 3)]; [k.jar(-.35+i*.13, 1.018, -.77, .05, .15, random.choice(('loza', 'loza#c9a878', 'loza#7a9aa8'))) for i in range(5)]; [k.bottle(.42+i*.1, 1.018, -.77+R(-.02, .02), .036, .28, random.choice(('loza#3a5a34', 'loza#5a3a24', 'loza#2c4c44'))) for i in range(6)]; [k.box(-.95+i*.42, 1.5+j*.05, -.76, .34, .046, .24, random.choice(('tela#7a3a2c', 'tela#3c5068', 'tela#8a7a52', 'tela#c8b898', 'tela#4c5a3c')), bevel=.018, rot=(0, R(-.05, .05), 0)) for i in range(3) for j in range(3)]
put('brass_pot_01', .55, 1.468, -.76); put('wooden_lantern_01', .95, 1.468, -.76, .3, .9)
for i in range(5): x = -.6+i*.12; k.tube([(x, 2.14, .9), (x+.004, 2.02, .9)], .002, 'canvas#c8b48c', 4); k.lathe([(0, -.17), (.018, -.15), (.022, -.08), (.018, -.01), (0, 0)], 'cuero#a0502c', 9, at=(x, 2.02, .9))
lantern(k, 1.15, 1.86, .9); k.tube([(1.15, 2.09, .9), (1.15, 2.15, .9)], .004, HI, 5)
# sacos, barril y cajas a los lados
for x, z, c, m in ((-1.75, .55, '#c8b48c', 'liso#e0c078'), (-1.8, -.05, '#bca880', 'liso#6a4a28')): k.soft(x, .26, z, .46, .52, .42, 'canvas'+c, e=.55, wob=.03); k.lathe([(.15, .02), (.19, .06), (.2, .02), (.165, -.03)], 'canvas'+c, 18, at=(x, .5, z)); k.lathe([(0, .055), (.08, .045), (.16, .01)], m, 16, at=(x, .5, z))
put('wooden_crate_02', 1.85, 0, .4, .25); put('wooden_crate_02', 1.88, .36, .38, -.2, .82); put('wooden_bucket_02', 1.72, 0, .98); fish(k, 1.72, .26, .98, 1.1, .4); fish(k, 1.74, .285, .96, 1.05, -.5); fish(k, 1.7, .3, 1.0, 1, 1.2)
k.box(0, 2.44, 1.0, 1.9, .3, .04, VIG+'#6a5644', bevel=.012); [k.box(x, 2.42, .97, .05, .5, .03, HI, bevel=.004) for x in (-.8, .8)]
# ───────── el campamento por fases
def stakes(k, x, z, dx, dz, h): k.tube([(x, h, z), (x+dx, .06, z+dz)], .006, 'canvas#c8b48c', 5); k.tube([(x+dx, -.05, z+dz), (x+dx*1.05, .16, z+dz*1.05)], .016, VIG, 6)
def tent(k, x, z, ry, tone='#e6dcc2'):   # tienda de lona de pared baja: 2,4 × 3 m
    with k.at(x, 0, z, ry=ry):
        for s in (-1, 1): k.tube([(0, 0, s*1.52), (0, 2.1, s*1.52)], .035, VIG, 8)
        k.tube([(0, 2.1, -1.7), (0, 2.1, 1.7)], .032, VIG, 8); C = 'canvas'+tone
        for s in (-1, 1):
            k.sheet([[(s*(.02+1.18*t), 2.12-1.42*t-.07*sin(PI*t)*(1-.35*cos(q*2*PI*2)), -1.5+3*q) for t in np.linspace(0, 1, 8)] for q in np.linspace(0, 1, 13)], C, both=True, flip=s < 0); k.sheet([[(s*(1.2+.03*sin(q*17)*t+.05*t), .7-.7*t, -1.5+3*q) for t in (0, .5, 1)] for q in np.linspace(0, 1, 13)], C, both=True, flip=s < 0); [stakes(k, s*1.2, q, s*.75, 0, .72) for q in (-1.4, 0, 1.4)]
            k.sheet([[(s*(.02+1.18*t), h, 1.5+.05*sin(t*9)*(1-h/2.2)) for h in np.linspace(0, 1, 2)*(2.1-1.42*t if t else 2.1)] for t in np.linspace(.42, 1, 7)], C, both=True, flip=s > 0); k.sheet([[(s*(.42*1.18-.02+.05*sin(a*2.5)+.06*sin(PI*h2)), h2*(2.1-1.42*.42), 1.5+a*.09+.03) for h2 in np.linspace(0, 1, 7)] for a in np.linspace(0, 3, 6)], C, both=True, flip=s > 0)
        k.sheet([[(x2, h, -1.5) for h in np.linspace(0, 1, 2)*(2.1-abs(x2)/1.18*1.42)] for x2 in np.linspace(-1.18, 1.18, 9)], C, both=True); [stakes(k, 0, s*1.7, 0, s*1.1, 2.08) for s in (-1, 1)]
        for s in (-1, 1): k.box(s*.72, .2, -.3, .75, .05, 1.9, TAB, bevel=.01); [k.box(s*.72+a*.33, .1, b, .05, .2, .05, VIG, bevel=.004) for a in (-1, 1) for b in (-1.15, .55)]; k.soft(s*.72, .28, -.3, .74, .13, 1.86, 'canvas#cdbf9c', e=.3); k.sheet([[(s*.72+(a-.5)*.82, .36-(abs(a-.5) > .42)*.14+.012*sin(a*12+q*9), -.85+q*1.45) for a in np.linspace(0, 1, 9)] for q in np.linspace(0, 1, 9)], 'tela#7a3a30' if s > 0 else 'tela#3c5068', both=True, flip=True); k.soft(s*.72, .37, -1.03, .5, .12, .26, 'canvas#e8e0cc', e=.5)
k = P('camp_0')
for i in range(12): k.box(-3.1+R(-.04, .04), .08+(i//4)*.09, 1.5+(i % 4)*.21, 2.1, .075, .18, TAB+random.choice(('', '#d8ccbc', '#c0b09c')), rot=(0, R(-.02, .02), 0), bevel=.006)
for i in range(4): k.tube([(-3.0+R(-.1, .1), .42+(i//3)*.12, 1.55+(i % 3)*.16), (-1.2, .42+(i//3)*.12, 1.55+(i % 3)*.16)], .045, LOG, 8)
put('wooden_crate_02', 2.9, 0, 2.2, .4, 1.1); put('wooden_crate_02', 3.45, 0, 2.5, -.2); k.soft(3.1, .52, 2.25, .55, .22, .45, 'canvas#d8ccac', e=.5)
k = P('camp_1'); tent(k, -2.9, -1.7, .75)
k = P('camp_2')
for i in range(11): a = i/11*2*PI; k.soft(cos(a)*.56, .1, sin(a)*.56, R(.2, .3), R(.18, .27), R(.18, .26), 'stone', e=.75, nu=9, nv=6, wob=.12)
k.lathe([(0, .035), (.3, .03), (.5, .0)], 'liso#2a2624', 18)
for i in range(6): a = i*PI/3+.2; k.tube([(cos(a)*.4, .05, sin(a)*.4), (cos(a)*.03, .3, sin(a)*.03)], [.05, .035], LOG+'#4a3c34', 8)
for a in (0, 2.1, 4.2): k.tube([(cos(a)*.95, 0, sin(a)*.95), (-cos(a)*.05, 1.62, -sin(a)*.05)], .026, VIG, 7)
k.tube([(0, 1.5, 0), (0, .92, 0)], .006, HI, 5); k.lathe([(0, 0), (.1, .004), (.155, .06), (.165, .13), (.15, .19), (.162, .2), (.162, .212), (.145, .212), (.145, .19), (.15, .13), (0, .1)], 'iron#3a3c40', 22, at=(0, .55, 0)); k.tube([(-.15, .74, 0), (-.13, .88, 0), (0, .93, 0), (.13, .88, 0), (.15, .74, 0)], .007, HI, 5, smooth=3); k.lathe([(0, .16), (.14, .158)], 'liso#6a3416', 18, at=(0, .55, 0))
for a, r in ((.3, 1.75), (2.4, 1.8), (4.4, 1.8)): x, z = cos(a)*r, sin(a)*r; k.tube([(x-sin(a)*.75, .19, z+cos(a)*.75), (x+sin(a)*.75, .19, z-cos(a)*.75)], .19, LOG, 14)
k = P('camp_3'); tent(k, 2.9, -1.7, -.75, '#dccfae')
k = P('camp_4'); tent(k, 0, -4.4, 0, '#e2d6b8'); k.box(3.3, .72, .6, 1.5, .05, .75, TAB, bevel=.008); [k.box(3.3+a*.65, .36, .6+b*.3, .06, .72, .06, VIG, bevel=.006) for a in (-1, 1) for b in (-1, 1)]; put('brass_pot_01', 3.6, .745, .5); put('pan003', 3.1, .745, .7, 1); put('pan006', 3.0, .745, .45, 2); [k.plate(3.35, .745+i*.008, .75, .1, 'loza') for i in range(3)]; k.cup(3.6, .745, .82); lantern(k, 2.85, .9, .42)
for x in (-4.6, -1.9): k.tube([(x, -.1, 3.6), (x, 1.9, 3.6)], .035, VIG, 7)
k.tube([(-4.6, 1.8, 3.6), (-3.25, 1.7, 3.6), (-1.9, 1.8, 3.6)], .004, 'canvas#c8b48c', 5, smooth=4)
for x, w, h, c in ((-4.1, .5, .75, 'tela#9a4a3a'), (-3.4, .45, .6, 'canvas#e8e0cc'), (-2.7, .55, .85, 'tela#4a6078')): k.sheet([[(x+(a-.5)*w, 1.72-h*q+.0, 3.6+.03*sin(a*9+q*3)*q) for a in np.linspace(0, 1, 7)] for q in np.linspace(0, 1, 7)], c, both=True, flip=True)
k.tube([(1.3, -.1, 3.4), (1.3, 1.5, 3.4)], .05, VIG, 8); k.box(1.3, 1.35, 3.46, 1.3, .32, .04, TAB+'#c8b8a4', bevel=.01)
# ───────── a exportar: cada pieza con sus escaneos dentro
import pieza; tmp = '/tmp/mercado_kit.glb'; pieza.exporta(tmp)
keep = []
for p in PIECES:
    base = bpy.data.objects.get(p.name); mine = [q for n, q in COPIES if n == p.name]
    if base and not base.data.polygons: bpy.data.objects.remove(base); base = None
    keep += [base] if base else []
    if mine:
        for q in mine: bpy.context.scene.collection.objects.link(q)
        bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in mine]; bpy.context.view_layer.objects.active = mine[0]; bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)
        bpy.context.view_layer.update(); len(mine) > 1 and bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); o.name = 'esc_'+p.name; keep.append(o)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in keep]
bpy.ops.export_scene.gltf(filepath=OUTF, export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_image_format='WEBP', export_image_quality=80)
print({o.name: sum(len(p.vertices)-2 for p in o.data.polygons) for o in keep}, round(os.path.getsize(OUTF)/1e6, 2), 'MB')
for n, o in SC.items(): bpy.data.objects.remove(o)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/mercado.blend')
