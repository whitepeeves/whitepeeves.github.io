# Funciones comunes de horneado: oclusión (R), lámparas (G) y claridad de las ventanas (B) en un mapa por edificio; por vértice en las piezas pequeñas.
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
    if name in ('chapa', 'cwood', 'ig', 'white') and q.y > 4.6: s = .62 * math.exp(-((q.z - 9.6) / 3.4) ** 2) * (.6 + .5 * nz); c = [x * (1 - s) for x in c]       # hollín de las locomotoras sobre la vía
    if name == 'chapa': m = ss(.5, .74, noise((q.x * .5, q.y, q.z), 1.3, 14)) * .5; c = [c[0] * (1 - .1 * m), c[1] * (1 - .38 * m), c[2] * (1 - .55 * m)]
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
def bake_all(groups, vertex_only=(), hidden=(), extra=(), size=2048, samples=(40, 48, 48)):
    """groups = {imagen: [objetos con mapa]}. Devuelve la luz por vértice de cada objeto y guarda out/estacion_<imagen>_luz.png."""
    global GROUPS
    import cv2
    GROUPS = groups; sizes = size if isinstance(size, dict) else {k: size for k in groups}
    for n in [q for g in groups.values() for q in g]: UVD[n] = prepare(O[n])
    imgs = {k: bpy.data.images.new(k, sizes[k], sizes[k], alpha=False, float_buffer=True) for k in groups}
    for n in hidden: O[n].hide_render = True
    for m in M.values():
        if m.name.startswith('glass') or m.name == 'luna': t = m.node_tree.nodes.new('ShaderNodeBsdfTransparent'); m.node_tree.links.new(t.outputs[0], next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])
    q = float(os.environ.get('Q', 1)); vl, px = bake([O[n] for g in groups.values() for n in g] + [O[n] for n in vertex_only] + list(extra), imgs, dict(zip(('ao', 'lamp', 'day'), (int(v * q) for v in samples))))
    for k in groups:
        a, l, d = [cv2.GaussianBlur(x, (0, 0), s) for x, s in zip(px[k], (.8, 1.6, 1.6))]; im8 = (np.clip(np.dstack([.12 + .88 * np.clip(a, 0, 1), enc(l, TOP['lamp']), enc(d, TOP['day'])]), 0, 1) * 255).astype(np.uint8)
        im8 = np.dstack([im8[..., 0], cv2.fastNlMeansDenoising(im8[..., 1], None, 6, 5, 13), cv2.fastNlMeansDenoising(im8[..., 2], None, 6, 5, 13)]); im8[:max(4, sizes[k] // 64)] = 255; cv2.imwrite(os.path.join(HERE, 'out', f'estacion_{k}_luz.png'), im8[::-1, :, ::-1])
    return {n: np.stack([.12 + .88 * np.clip(v[0], 0, 1), enc(v[1], TOP['lamp']), enc(v[2], TOP['day'])], 1) for n, v in vl.items()}
def color_and_light(n, k, L):
    """Escribe el desgaste (COLOR_0) y la luz por vértice (_LIGHT)."""
    me = O[n].data; nv = len(me.vertices); L = L if L is not None else np.full((nv, 3), .7); weather(k, O[n], L[:, 0], wear); vb = np.zeros(nv, bool)
    if n in UVD: vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); vb[vi[UVD[n]]] = True      # los de caras grandes llevan 1: su luz está en el mapa
    a = np.ones((nv, 4), np.float32); a[:, :3] = np.where(vb[:, None], 1, L); at = me.attributes.new('_LIGHT', 'FLOAT_COLOR', 'POINT'); at.data.foreach_set('color', a.ravel())
def export(path, names):
    bpy.ops.object.select_all(action='DESELECT'); [O[n].select_set(True) for n in names]
    for n in names: ca = O[n].data.color_attributes; ca.active_color = ca['Color']
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_texcoords=True, export_normals=True, export_yup=True, export_image_format='NONE', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_attributes=True, export_extras=True); print('exportado', path, round(os.path.getsize(path) / 1e6, 1), 'MB', flush=True)
