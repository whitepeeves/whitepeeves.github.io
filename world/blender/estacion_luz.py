# Horneado: oclusión (R), lámparas (G) y claridad de las ventanas (B) en un mapa por edificio; por vértice en las piezas pequeñas.
from scipy.spatial import cKDTree
BIG = (.4, .05)
def wear(name, q, n, ao, r):
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (x - a) / (b - a)))); inside = CUR == 'int'
    nz = noise(q, 1.1, 3); fn = noise(q, 5, 4); run = noise((q.x * 3, q.y * .3, q.z * 3), 1, 5); v = .84 + .22 * nz; cav = ss(0, .5, ao); low = 1 - ss(0, .7, q.y - (F if q.y > F - .02 else 0)); c = [v, v, v]
    if inside:
        g = .7 + .3 * cav; t = 1 - .1 + .2 * r if name in ('mwood', 'dwood', 'lwood', 'beam', 'plank', 'cwood') else 1; c = [v * g * t, v * g * t * .985, v * g * t * .95]
        if name in ('bwall', 'gwall', 'rwall', 'wall'): s = .16 * max(0, min(1, (q.y - 1.5) / 4.5)); c = [.94 * (1 - .6 * s), .925 * (1 - .8 * s), .89 * (1 - 1.1 * s)]       # sin ruido: el mapa ya da la sombra
        return c
    if name in ('granite', 'dstone', 'clay', 'teja', 'brick'): t = .82 + .3 * r; h = ((r * 7.13) % 1 - .5) * (.1 if name != 'teja' else .24); c = [v * t * (1 + h * .6), v * t, v * t * (1 - h * .6)]
    if name == 'teja': c = [c[0] * .86, c[1] * 1.02, c[2] * 1.08]
    if name == 'teja': m = ss(.52, .74, noise(q, .7, 8)) * .55; c = [c[0] * (1 - .5 * m), c[1] * (1 - .2 * m), c[2] * (1 - .4 * m)]
    if name in ('cream', 'ochre'): d = .38 * ss(.48, .78, run) + .45 * low * (.3 + .7 * fn) + .25 * ss(.5, .7, noise(q, .6, 12)); c = [c[0] * (1 - .55 * d), c[1] * (1 - .62 * d), c[2] * (1 - .75 * d)]
    if name in ('granite', 'dstone', 'brick', 'pavers') and low > 0: m = low * ss(.42, .7, nz) * .5; c = [c[0] * (1 - .5 * m), c[1] * (1 - .26 * m), c[2] * (1 - .6 * m)]
    if name in ('ig', 'black', 'zinc', 'red', 'yellow', 'white'): m = ss(.56, .74, fn) * .4 + low * .3; c = [c[0] * (1 - .15 * m), c[1] * (1 - .45 * m), c[2] * (1 - .65 * m)]
    if name == 'cwood': d = .3 * ss(.5, .8, run); c = [c[0] * (1 - d * .7), c[1] * (1 - d * .8), c[2] * (1 - d)]
    k = .55 + .45 * cav; return [x * k for x in c]
def prepare(o):
    """UV1: caras grandes desplegadas en el mapa; el resto, a la franja blanca."""
    me = o.data; co = [v.co for v in me.vertices]; big = [p.area > BIG[1] and max((co[a] - co[b]).length for a, b in p.edge_keys) > BIG[0] for p in me.polygons]
    par = list(range(len(co)))       # toda la pieza va junta: un vértice no puede llevar a la vez luz de mapa y luz propia
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for p in me.polygons:
        r = root(p.vertices[0])
        for v in p.vertices[1:]: par[root(v)] = r
    keep = {root(p.vertices[0]) for p, b in zip(me.polygons, big) if b}; big = [root(p.vertices[0]) in keep for p in me.polygons]
    me.uv_layers.active = me.uv_layers['UV1']; me.edges.foreach_set('select', [False] * len(me.edges)); me.vertices.foreach_set('select', [False] * len(me.vertices)); me.polygons.foreach_set('select', big)
    for p in me.polygons:
        if p.select:
            for v in p.vertices: me.vertices[v].select = True
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.context.scene.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=.0025, area_weight=.3, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, np.float32); lay = me.uv_layers['UV1']; lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); tot = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', tot); lb = np.repeat(np.array(big), tot)
    uv[lb, 1] = .02 + uv[lb, 1] * .98; uv[~lb] = (.5, .008); lay.data.foreach_set('uv', uv.ravel()); return lb
def bake(obs, imgs, samples):
    """Tres pasadas; devuelve por objeto sus canales por vértice."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 5; sc.cycles.diffuse_bounces = 4; sc.cycles.sample_clamp_indirect = 4; sc.render.bake.margin = 6
    w = bpy.data.worlds.new('w'); w.use_nodes = True; sc.world = w; bg = w.node_tree.nodes['Background']; out = {o.name: [] for o in obs}; px = {k: [] for k in imgs}
    lights = []
    for x, y, z, e, ins, r, col in LAMPS: l = bpy.data.lights.new('l', 'POINT'); l.energy = e * 14; l.shadow_soft_size = r; l.use_shadow = True; q = bpy.data.objects.new('l', l); q.location = C3 @ V((x, y, z)); sc.collection.objects.link(q); lights.append(q)
    for o in obs:
        for s in o.material_slots:
            nt = s.material.node_tree; nd = nt.nodes.get('AO_IMG') or nt.nodes.new('ShaderNodeTexImage'); nd.name = 'AO_IMG'; nt.nodes.active = nd
    def target(k):
        for o in obs:
            for s in o.material_slots: s.material.node_tree.nodes['AO_IMG'].image = imgs[k]
    for ps in ('ao', 'lamp', 'day'):
        sc.cycles.samples = samples[ps]; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0 if ps == 'day' else 0.0; w.light_settings.distance = 1.3
        for l in lights: l.hide_render = ps != 'lamp'
        kw = dict(type='AO') if ps == 'ao' else dict(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}); sc.render.bake.use_pass_color = False
        for k, grp in GROUPS.items():
            me_ = [o for o in obs if o.name in grp and o.name in UVD]
            if me_: target(k); bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in me_]; bpy.context.view_layer.objects.active = me_[0]; sc.render.bake.target = 'IMAGE_TEXTURES'; sc.render.bake.use_clear = True; bpy.ops.object.bake(**kw); a = np.empty(imgs[k].size[0] ** 2 * 4, np.float32); imgs[k].pixels.foreach_get(a); px[k].append(a.reshape(imgs[k].size[0], -1, 4)[..., :3] @ np.float32([.4, .4, .2]))
        for o in obs:
            c = o.data.color_attributes.new('bk', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; sc.render.bake.target = 'VERTEX_COLORS'; bpy.ops.object.bake(**kw)
        for o in obs:
            me = o.data; n = len(me.vertices); c = np.empty(n * 4, np.float32); me.color_attributes['bk'].data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3] @ np.float32([.4, .4, .2]); ed = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ed); ed = np.concatenate([ed.reshape(-1, 2), ed.reshape(-1, 2)[:, ::-1]])
            if ps == 'ao':
                hid = c < .08; HID[o.name] = hid
            hid = HID[o.name].copy()
            for _ in range(3): q = ed[hid[ed[:, 0]] & ~hid[ed[:, 1]]]; sm = np.bincount(q[:, 0], c[q[:, 1]], n); ct = np.bincount(q[:, 0], minlength=n); ok = ct > 0; c[ok] = .8 * sm[ok] / ct[ok]; hid[ok] = False
            if hid.any() and not hid.all():       # piezas empotradas por completo: la luz del vecino visto más cercano
                P_ = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', P_); P_ = P_.reshape(-1, 3); vis = ~HID[o.name]; c[hid] = .85 * c[vis][cKDTree(P_[vis]).query(P_[hid])[1]]
            out[o.name].append(c); me.color_attributes.remove(me.color_attributes['bk'])
        print('pasada', ps, flush=True)
    for l in lights: bpy.data.objects.remove(l)
    return out, px
HID, UVD = {}, {}; enc = lambda v, top: np.sqrt(np.clip(v / top, 0, 1)); TOP = {'lamp': 2.4, 'day': .8}
O = {k.name: k.to_object() for k in (E, I, GL, LG, LI, DE, DI)}; O['fan_blades'] = FANK.to_object((fx, WC - .52, fz)); KITS = {'exterior': E, 'interior': I, 'fan_blades': FANK}
for k, org in LEAF: O[k.name] = k.to_object(org); KITS[k.name] = k
print('tris', {k.name: k.tris() for k in (E, I, GL, LG, LI, DE, DI)}, 'puertas', sum(k.tris() for k, _ in LEAF), 'muebles', sum(sum(len(p.vertices) - 2 for d, _ in ITEMS[q['n']] for p in d.polygons) for q in PROPS), 'cajas', len(BOX), 'lámparas', len(LAMPS), flush=True)
if '--perfil' in sys.argv:
    from collections import Counter
    for k in (E, I):
        c = Counter()
        for f in k.f: c[k.vn[f[0]]] += len(f) - 2
        print(k.name, c.most_common(14))
GROUPS = {'ext': ['exterior'], 'int': ['interior']}
if not DRAFT:
    gm = pbr_material('gris', color=(.35, .3, .25), rough=.9); PO = []
    for i, q in enumerate(PROPS):
        lo, hi = SIZE[q['n']]; B = Matrix.Translation((q['x'], q['y'], q['z'])) @ Matrix.Rotation(q['ry'], 4, 'Y') @ Matrix.Scale(q['s'], 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2))
        for d, m in ITEMS[q['n']]:
            d = d.copy(); d.transform(m); d.transform(C @ B @ C.inverted()); d.materials.clear(); d.materials.append(gm); o = bpy.data.objects.new(f'P{i}_{len(PO)}', d); bpy.context.scene.collection.objects.link(o); PO.append((i, o))
    UVD['exterior'] = prepare(O['exterior']); UVD['interior'] = prepare(O['interior'])
    imgs = {k: bpy.data.images.new(k, 2048, 2048, alpha=False, float_buffer=True) for k in GROUPS}
    for n in ('windowGlass', 'lampGlow', 'lampGlowIn', 'dirt', 'dirtIn'): O[n].hide_render = True
    for m in M.values():       # los cristales de las puertas dejan pasar la luz
        if m.name == 'glass': b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); t = m.node_tree.nodes.new('ShaderNodeBsdfTransparent'); m.node_tree.links.new(t.outputs[0], next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
    obs = [O[n] for n in KITS] + [o for _, o in PO]; q_ = float(os.environ.get('Q', 1)); vl, px = bake(obs, imgs, {'ao': int(48 * q_), 'lamp': int(56 * q_), 'day': int(56 * q_)})
    import cv2
    for k in GROUPS:
        a, l, d = [cv2.GaussianBlur(x, (0, 0), s) for x, s in zip(px[k], (.8, 1.6, 1.6))]; im = np.dstack([.12 + .88 * np.clip(a, 0, 1), enc(l, TOP['lamp']), enc(d, TOP['day'])]); im8 = (np.clip(im, 0, 1) * 255).astype(np.uint8)
        im8 = np.dstack([im8[..., 0], cv2.fastNlMeansDenoising(im8[..., 1], None, 6, 5, 13), cv2.fastNlMeansDenoising(im8[..., 2], None, 6, 5, 13)]); im8[:32] = 255; cv2.imwrite(os.path.join(HERE, 'out', f'estacion_{k}_luz.png'), im8[::-1, :, ::-1])
    LIGHT = {n: np.stack([.12 + .88 * np.clip(v[0], 0, 1), enc(v[1], TOP['lamp']), enc(v[2], TOP['day'])], 1) for n, v in vl.items()}; acc = {}
    for n in LIGHT:       # hojas de puerta: se mueven, así que llevan casi toda su luz pareja
        if n.startswith('door_'): q = np.percentile(LIGHT[n], 65, axis=0); LIGHT[n] = .4 * LIGHT[n] + .6 * q
    for i, o in PO: acc.setdefault(i, []).append(LIGHT[o.name])
    for i, v in acc.items(): v = np.concatenate(v); PROPS[i]['l'] = [round(float(x), 3) for x in np.percentile(v, 60, axis=0)]
    for _, o in PO: bpy.data.objects.remove(o)
    np.savez_compressed(os.path.join(HERE, 'out', 'estacion_luz.npz'), **LIGHT)
for n, k in KITS.items():
    me = O[n].data; nv = len(me.vertices); CUR = 'ext' if n == 'exterior' or 'anden' in n or 'calle' in n else 'int'; L = LIGHT[n] if not DRAFT else np.full((nv, 3), .7); weather(k, O[n], L[:, 0], wear)
    # los vértices de caras grandes llevan 1 (su luz está en el mapa)
    vb = np.zeros(nv, bool)
    if n in UVD: vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); vb[vi[UVD[n]]] = True
    a = np.ones((nv, 4), np.float32); a[:, :3] = np.where(vb[:, None], 1, L); at = me.attributes.new('_LIGHT', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', a.ravel())
def export(path, names):
    bpy.ops.object.select_all(action='DESELECT'); [O[n].select_set(True) for n in names]
    for n in names: ca = O[n].data.color_attributes; ca.active_color = ca['Color']
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True, export_yup=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_attributes=True, export_extras=True); print('exportado', path, round(os.path.getsize(path) / 1e6, 1), 'MB', flush=True)
export(os.path.join(HERE, 'out', 'estacion.glb'), ['exterior', 'windowGlass', 'lampGlow', 'dirt'] + [k.name for k, _ in LEAF if any(t in k.name for t in ('calle', 'anden'))])
export(os.path.join(HERE, 'out', 'estacion_interior.glb'), ['interior', 'lampGlowIn', 'dirtIn', 'fan_blades'] + [k.name for k, _ in LEAF if not any(t in k.name for t in ('calle', 'anden'))])
json.dump({'rooms': ROOMS, 'doors': DOORS, 'boxes': BOX, 'circles': CIR, 'floors': FLOORS, 'props': PROPS, 'smoke': STEAM, 'lamps': [[round(q, 2) for q in l[:4]] for l in LAMPS if not l[4]], 'top': TOP}, open(os.path.join(HERE, 'out', 'estacion.json'), 'w'), ensure_ascii=False)
b = lambda k: ([round(min(v[i] for v in k.v), 2) for i in range(3)], [round(max(v[i] for v in k.v), 2) for i in range(3)]); print('límites ext', b(E), 'int', b(I)); print('FIN')
