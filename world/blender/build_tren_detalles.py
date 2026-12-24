"""Piezas sueltas que visten la Mikado y su ténder, en metros reales (y = 0 en la cabeza del carril, x hacia delante) con los materiales de la estación.
   python3 build_tren_detalles.py [--draft]  → out/tren_detalles.glb (nodos extra_locomotive y extra_tender, luz por vértice)"""
import os, sys
_d = os.path.dirname(os.path.abspath(__file__)); _s = open(os.path.join(_d, 'build_estacion.py')).read(); exec(compile(_s[:_s.index('# ───────────── Huecos')], 'build_estacion.py', 'exec')); exec(compile(open(os.path.join(_d, 'horneado.py')).read(), 'horneado.py', 'exec'))
exec(compile(open(os.path.join(_d, 'estacion_piezas.py')).read(), 'estacion_piezas.py', 'exec'))
random.seed(5); SANS_ = '/home/claude/fonts/oswald-500.ttf'; BRUSH_ = '/home/claude/fonts/caveat-brush-400.ttf'
A, B, G1, G2 = kit('extra_locomotive'), kit('extra_tender'), kit('luces_locomotive'), kit('luces_tender')
def oilcan(K, x, y, z, s=1.0, mat='copper'): K.lathe([(0, 0), (.075 * s, 0), (.08 * s, .02 * s), (.06 * s, .1 * s), (.02 * s, .15 * s), (.018 * s, .17 * s), (0, .17 * s)], mat, 12, 'Y', (x, y, z)); K.tube([(x + .05 * s, y + .06 * s, z), (x + .16 * s, y + .2 * s, z), (x + .24 * s, y + .24 * s, z)], .008 * s, mat, 5); K.tube([(x - .06 * s, y + .04 * s, z), (x - .12 * s, y + .1 * s, z), (x - .03 * s, y + .15 * s, z)], .006 * s, mat, 4, smooth=2)
def handlamp(K, G, x, y, z, mat='black', s=1.0): K.lathe([(0, 0), (.055 * s, 0), (.06 * s, .03 * s), (.045 * s, .05 * s)], mat, 12, 'Y', (x, y, z)); G.M = K.M; G.lathe([(.04 * s, .05 * s), (.047 * s, .1 * s), (.038 * s, .16 * s)], 'glow', 12, 'Y', (x, y, z)); K.lathe([(.05 * s, .16 * s), (.03 * s, .2 * s), (.02 * s, .24 * s), (0, .25 * s)], mat, 12, 'Y', (x, y, z)); [K.tube([(x + q * .055 * s, y + .03 * s, z), (x + q * .06 * s, y + .17 * s, z)], .004, mat, 4) for q in (-1, 1)]; K.tube([(x - .05 * s, y + .18 * s, z), (x, y + .33 * s, z), (x + .05 * s, y + .18 * s, z)], .004, 'iron', 4, smooth=3)

# ───────────── Ténder: chapa de los costados en z = ±1,49, techo a 4,25; cola en x = −3,6 con plataforma a 3,0 ─────────────
K = B
for s in (-1, 1):
    with K.at(0, 0, s * 1.492, ry=0 if s > 0 else pi):
        for u, top in ((-3.05, 2.98), (-1.35, 4.2), (.0, 4.2), (1.35, 4.2), (2.7, 4.2)):
            u = u if s > 0 else -u; K.box(u, (1.4 + top) / 2, .008, .075, top - 1.4, .018, 'black', bevel=.004); K.box(u, (1.4 + top) / 2, .026, .016, top - 1.42, .03, 'black', bevel=0); [K.rivet(u + q * .027, 1.48 + i * .13, .018, .009, 'black', 'z', 5) for q in (-1, 1) for i in range(int((top - 1.5) / .13))]
        f = 1 if s > 0 else -1; K.box(f * 1.2, 4.215, .014, 5.45, .035, .03, 'black', bevel=.008); K.box(f * .1, 1.405, .014, 7.4, .04, .03, 'black', bevel=.008)
        with K.at(f * -.68, 2.62, .012): K.text('RENFE', .4, .004, 'gold', font=SANS_, res=2)
        with K.at(f * 2.03, 1.72, .012): K.text('141F-2111', .13, .003, 'white', font=SANS_, res=1)
        with K.at(f * .68, 1.62, .012): K.text('FUEL 11 m³   AGUA 23 m³', .075, .003, 'white', font=SANS_, res=1)
        with K.at(f * -2.2, 1.66, .012, rz=.04): K.text('lavado 23-XII', .14, .002, 'white', font=BRUSH_, res=1)
        # pasamanos del techo
        K.tube([(f * -1.2, 4.27, -.06), (f * -1.18, 4.48, -.05), (f * -1.0, 4.52, -.05), (f * 3.7, 4.52, -.05), (f * 3.82, 4.48, -.05), (f * 3.84, 4.27, -.06)], .014, 'iron', 6); [K.tube([(f * q, 4.25, -.05), (f * q, 4.52, -.05)], .011, 'iron', 5) for q in (0, 1.2, 2.4)]
        K.tube([(f * -3.52, 1.55, .03), (f * -3.52, 1.6, .07), (f * -3.52, 2.75, .07), (f * -3.52, 2.8, .03)], .014, 'brass', 6)
for s in (-1, 1):       # barandilla de la plataforma trasera y escala
    K.tube([(-3.55, 3.02, s * 1.42), (-3.55, 3.5, s * 1.42), (-3.4, 3.58, s * 1.42), (-2.2, 3.58, s * 1.42), (-2.1, 3.5, s * 1.42), (-2.1, 3.1, s * 1.42)], .015, 'iron', 6); K.tube([(-2.85, 3.02, s * 1.42), (-2.85, 3.58, s * 1.42)], .012, 'iron', 5)
for q in (-.16, .16): K.tube([(-3.7, 1.45, .95 + q), (-3.7, 3.05, .95 + q), (-3.6, 3.45, .95 + q), (-3.38, 3.5, .95 + q), (-3.3, 3.02, .95 + q)], .014, 'iron', 6, smooth=1)
[K.tube([(-3.7, 1.6 + i * .28, .79), (-3.7, 1.6 + i * .28, 1.11)], .012, 'iron', 5) for i in range(6)]
with K.at(-3.612, 0, 0, ry=-pi / 2):
    with K.at(-.35, 2.5, 0): K.text('141F-2111', .2, .003, 'white', font=SANS_, res=1)
    for u in (-1.18, 1.18): K.box(u, 2.62, .03, .1, .16, .06, 'black', bevel=0); K.lathe([(0, 0), (.09, 0), (.1, .03), (.1, .15), (.115, .17), (.115, .19), (.085, .19)], 'red', 16, 'Z', (u, 2.62, .05)); G2.M = K.M; G2.cyl(u, 2.62, .225, .083, .012, 'glow', 'Z', 16); K.lathe([(.03, 0), (.035, .05), (.02, .08)], 'red', 8, 'Y', (u, 2.72, .13))
trunk(K, -2.75, 3.02, -.95, .8, .3, .5, 0, 'dwood', 'iron'); K.lathe([(0, 0), (.15, 0), (.155, .03), (.15, .22), (.155, .25), (.15, .42), (.06, .43), (0, .43)], 'green', 14, 'Y', (-2.35, 3.02, .2)); handlamp(K, G2, -2.95, 3.35, -.95, 'red', 1.1)
[K.ring(-2.9, 3.05 + i * .035, .35, .2 - .012 * i, .018, 'cloth', 'Y', 22, 6) for i in range(4)]; bucket_ = K.lathe([(.1, 0), (.14, .26), (.145, .27), (.13, .27), (.09, .02), (0, .02)], 'iron', 14, 'Y', (-3.3, 3.02, -.4))
for i, (dy, dz) in enumerate(((0, 0), (.035, .06), (.0, .12))): K.tube([(-.9, 4.33 + dy, .95 + dz), (3.3, 4.33 + dy, .95 + dz)], .013, 'iron', 6); K.tube([(3.3, 4.33 + dy, .95 + dz), (3.42, 4.36 + dy, .95 + dz), (3.42, 4.42 + dy, 1.0 + dz), (3.32, 4.42 + dy, 1.02 + dz)], .011, 'iron', 5, smooth=2)       # atizadores
[K.box(x, 4.29, 1.02, .05, .07, .28, 'black', bevel=0) for x in (-.6, 1.2, 3.0)]
for s in (-1, 1): K.tube([(-3.5, 1.16, s * 1.36), (3.6, 1.16, s * 1.36), (3.8, 1.08, s * 1.3)], .02, 'iron', 6); [K.box(x, 1.2, s * 1.36, .05, .12, .06, 'black', bevel=0) for x in (-3, -1.5, 0, 1.5, 3)]
K.box(3.98, 2.4, 1.0, .05, .8, .1, 'brass', bevel=.01); K.box(4.01, 2.4, 1.0, .01, .7, .04, 'white', bevel=0)

# ───────────── Locomotora: caldera de eje y = 3,05 y radio 0,92; plataforma lateral a 2,41; cabina de x = −7,3 a −4,6 en z = ±1,5 ─────────────
K = A; CY, RB = 3.03, .945; ring_ = lambda x, a, r=RB: (x, CY + r * math.cos(a), r * math.sin(a))
for s in (-1, 1):
    for i, (x, xe) in enumerate(((.55, 1.95), (.1, .45), (-.35, -1.05))):       # bajantes de arena del domo a las ruedas
        K.tube([ring_(x, s * a) for a in (.42, .7, 1.0, 1.3)] + [(x, 2.46, s * .97), (x, 2.3, s * .97), (xe, 1.72, s * .93), (xe - .02, .62, s * .86), (xe + .1, .2, s * .84)], .02, 'iron', 7); [K.box(*(ring_(x, s * a)[0], ring_(x, s * a, RB + .005)[1], ring_(x, s * a, RB + .005)[2]), .07, .035, .05, 'brass', rot=(s * a, 0, 0), bevel=0) for a in (.62, 1.15)]
    # engrasador con su haz de tubos
    z = s * 1.12; x = 2.35; K.box(x, 2.56, z, .4, .26, .24, 'black', bevel=.015); K.box(x, 2.7, z, .43, .03, .27, 'brass', bevel=.006); [K.lathe([(.016, 0), (.016, .06), (.024, .065), (.024, .085), (0, .09)], 'brass', 8, 'Y', (x - .15 + k * .06, 2.71, z)) for k in range(6)]; K.handwheel(x + .24, 2.58, z, .08, 'red', 'X', 4)
    [K.tube([(x - .15 + k * .06, 2.44, z - s * .12), (x - .1 + k * .05, 2.44 + .008 * k, z - s * (.17 + k * .012)), (x + 1.3 + k * .05, 2.44 + .006 * k, z - s * (.17 + k * .012)), (x + 1.55 + k * .06, 2.36, z - s * .05 * (k - 3))], .0065, 'copper', 4) for k in range(6)]
    # cajón, cantimploras y farol sobre la plataforma
    x = -1.25; K.box(x, 2.56, z + s * .08, .85, .27, .3, 'black', bevel=.012); K.box(x, 2.705, z + s * .08, .89, .025, .33, 'black', bevel=.006); [K.box(x + q * .27, 2.68, z + s * .24, .05, .09, .015, 'brass', bevel=0) for q in (-1, 1)]; oilcan(K, -2.05, 2.42, z, 1.15); oilcan(K, -2.32, 2.42, z + s * .08, .9, 'brass'); oilcan(K, -2.5, 2.42, z - s * .02, 1.3, 'black')
    if s > 0: handlamp(K, G1, -.55, 2.42, z + .1, 'red'); K.ring(-2.95, 2.45, z, .13, .02, 'cloth', 'Y', 18, 6); K.ring(-2.95, 2.48, z, .12, .02, 'cloth', 'Y', 18, 6)
    # conducto eléctrico con cajas de empalme a lo largo de la plataforma
    K.tube([(-4.4, 2.5, s * .95), (5.2, 2.5, s * .95)], .011, 'iron', 5); [K.box(x, 2.5, s * .955, .1, .08, .05, 'iron', bevel=.006) for x in (-3.2, 1.2, 4.2)]
    with K.at(0, 0, s * 1.505, ry=0 if s > 0 else pi):       # costado de la cabina
        f = 1 if s > 0 else -1; K.box(f * -5.35, 3.0, .05, .95, .05, .13, 'dwood', bevel=.012); K.box(f * -5.35, 3.045, .06, .8, .05, .12, 'leather', bevel=.02)
        [K.tube([(f * u, 1.75, .02), (f * u, 1.8, .07), (f * u, 2.85, .07), (f * u, 2.9, .02)], .014, 'brass', 6) for u in (-6.53, -7.22)]
        K.lathe([(.0, -.42), (.055, -.42), (.06, 0), (.055, .42), (0, .42)], 'cloth', 10, 'X', (f * -6.7, 3.98, .03)); [K.ring(f * -6.7 + q * .25, 3.98, .03, .062, .008, 'leather', 'X', 12, 4) for q in (-1, 1)]       # toldo enrollado
        K.tube([(f * -4.72, 3.5, .01), (f * -4.66, 3.5, .16)], .008, 'iron', 5); K.box(f * -4.64, 3.5, .23, .02, .22, .15, 'black', bevel=.004); K.box(f * -4.652 , 3.5, .23, .004, .19, .125, 'mirror', bevel=0)
        with K.at(f * 4.65, 1.12, .012, rz=.05): K.text('Coyote', .17, .002, 'white', font=BRUSH_, res=1) if s > 0 else None

CUR = 'ext'
for k in (A, B): k.refine(1.0, .1, .2)
print('tris', {k.name: k.tris() for k in (A, B, G1, G2)}, flush=True); O = {k.name: k.to_object() for k in (A, B, G1, G2)}
LL = None
if not DRAFT:       # la máquina y el ténder dan la sombra: se importan solo para hornear
    gm = pbr_material('gris', color=(.12, .12, .13), rough=.8); S_ = 1.2 / 1.668; ex = []
    LL = {}
    for n, K in (('locomotive', A), ('tender', B)):
        p = os.path.join(os.environ.get('MAQUINA', os.path.join(HERE, 'out')), n + '.glb'); had = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); new_ = [o for o in bpy.data.objects if o not in had and o.type == 'MESH']; keep = []
        for o in new_: d = o.data.copy(); d.transform(Matrix.Scale(1 / S_, 4) @ Matrix.Translation((0, 0, -.2)) @ o.matrix_world); d.materials.clear(); d.materials.append(gm); q = bpy.data.objects.new('sombra', d); bpy.context.scene.collection.objects.link(q); keep.append(q)
        for o in [o for o in bpy.data.objects if o not in had and o not in keep]: bpy.data.objects.remove(o)
        for k in (A, B, G1, G2): O[k.name].hide_render = k is not K
        HID.clear(); UVD.clear(); LAMPS.clear(); LL.update(bake_all({}, ['extra_' + n], (), (), 256, (48, 8, 48)))
        for q in keep: bpy.data.objects.remove(q)
for k in (A, B): color_and_light(k.name, k, LL[k.name] if LL else None)
export(os.path.join(HERE, 'out', 'tren_detalles.glb'), list(O)); print('FIN')
