"""Utilidades de Blender (bpy) para generar activos: materiales PBR, primitivas, UV, AO horneado, exportación glTF."""
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
TEX = os.path.join(HERE, 'tex')

def reset():
    os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    return sc

# ───────────── Materiales ─────────────
def _img(path, nc=False):
    img = bpy.data.images.load(path, check_existing=True)
    if nc: img.colorspace_settings.name = 'Non-Color'
    return img

def pbr_material(name, tex=None, color=None, rough=0.8, metal=0.0, emissive=None, emissive_strength=1.0, alpha_clip=False):
    """tex = nombre base en TEX (usa _albedo/_normal/_mr) o ruta PNG con alfa si alpha_clip."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (700, 0)
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); bsdf.location = (400, 0)
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    uv0 = nt.nodes.new('ShaderNodeUVMap'); uv0.uv_map = 'UV0'; uv0.location = (-900, 0)
    if tex and not alpha_clip:
        a = nt.nodes.new('ShaderNodeTexImage'); a.image = _img(f'{TEX}/{tex}_albedo.jpg'); a.location = (-600, 300)
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = _img(f'{TEX}/{tex}_normal.jpg', True); n.location = (-600, 0)
        r = nt.nodes.new('ShaderNodeTexImage'); r.image = _img(f'{TEX}/{tex}_mr.jpg', True); r.location = (-600, -300)
        for node in (a, n, r):
            node.extension = 'REPEAT'; nt.links.new(uv0.outputs['UV'], node.inputs['Vector'])
        nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color'])
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.location = (100, -200); nm.uv_map = 'UV0'
        nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        sep = nt.nodes.new('ShaderNodeSeparateColor'); sep.location = (-250, -300)
        nt.links.new(r.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness']); nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    elif alpha_clip:
        a = nt.nodes.new('ShaderNodeTexImage'); a.image = _img(tex); a.location = (-600, 200)
        nt.links.new(uv0.outputs['UV'], a.inputs['Vector'])
        nt.links.new(a.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(a.outputs['Alpha'], bsdf.inputs['Alpha'])
        bsdf.inputs['Roughness'].default_value = 0.85
        m.blend_method = 'CLIP' if hasattr(m, 'blend_method') else None
    else:
        bsdf.inputs['Base Color'].default_value = (*color, 1.0)
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
    if emissive:
        bsdf.inputs['Emission Color'].default_value = (*emissive, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emissive_strength
    return m

def hexc(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    # lineal
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)

# ───────────── Geometría acumulada ─────────────
class Builder:
    def __init__(self, name, materials):
        self.name = name
        self.mats = materials                      # lista de bpy materials (índice = slot)
        self.bm = bmesh.new()
        self.uv0 = self.bm.loops.layers.uv.new('UV0')
        self.uv1 = self.bm.loops.layers.uv.new('UV1')

    # --- fusiona un bmesh temporal
    def _merge(self, src, mat, smooth):
        su = src.loops.layers.uv['UV0']
        vmap = {}
        for v in src.verts: vmap[v.index] = self.bm.verts.new(v.co)
        for f in src.faces:
            try:
                nf = self.bm.faces.new([vmap[v.index] for v in f.verts])
            except ValueError:
                continue
            nf.material_index = mat; nf.smooth = smooth
            for ls, ld in zip(f.loops, nf.loops): ld[self.uv0].uv = ls[su].uv

    @staticmethod
    def _box_uv(bm, scale, offset=(0, 0)):
        uv = bm.loops.layers.uv['UV0']
        for f in bm.faces:
            n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
            for l in f.loops:
                c = l.vert.co
                if ax == 0: u, v = c.y, c.z
                elif ax == 1: u, v = c.x, c.z
                else: u, v = c.x, c.y
                l[uv].uv = (u * scale + offset[0], v * scale + offset[1])

    def _temp(self):
        b = bmesh.new(); b.loops.layers.uv.new('UV0'); return b

    def box(self, center, size, mat, uvscale=0.6, rot=(0, 0, 0), bevel=0.012, offset=None):
        b = self._temp()
        bmesh.ops.create_cube(b, size=1.0)
        bmesh.ops.scale(b, vec=Vector(size), verts=b.verts)
        if bevel > 0:
            bmesh.ops.bevel(b, geom=list(b.edges), offset=min(bevel, min(size) * 0.45), segments=2, affect='EDGES')
        m = Euler(rot).to_matrix().to_4x4()
        bmesh.ops.transform(b, matrix=Matrix.Translation(Vector(center)) @ m, verts=b.verts)
        b.normal_update()
        rnd = offset or (random.random(), random.random())
        self._box_uv(b, uvscale, rnd)
        self._merge(b, mat, False); b.free()

    def cylinder(self, center, radius, length, mat, axis='Z', segs=14, uvscale=None, cap_mat=None, radius2=None, rot=(0, 0, 0), smooth=True, bevel=0.0, uv_wrap=None):
        """Cilindro a lo largo de `axis`. uv_wrap=(tiles_around, tile_len): u = ángulo, v = longitud (para troncos)."""
        b = self._temp()
        r2 = radius if radius2 is None else radius2
        res = bmesh.ops.create_cone(b, cap_ends=True, cap_tris=False, segments=segs, radius1=radius, radius2=r2, depth=length)
        # alinear eje Z → axis
        if axis == 'X': mrot = Euler((0, math.pi / 2, 0)).to_matrix().to_4x4()
        elif axis == 'Y': mrot = Euler((-math.pi / 2, 0, 0)).to_matrix().to_4x4()
        else: mrot = Matrix.Identity(4)
        bmesh.ops.transform(b, matrix=mrot, verts=b.verts)
        b.normal_update()
        uv = b.loops.layers.uv['UV0']
        ai = {'X': 0, 'Y': 1, 'Z': 2}[axis]
        circ = 2 * math.pi * radius
        off_u, off_v = random.random(), random.random()
        side_faces, cap_faces = [], []
        for f in b.faces:
            n = f.normal
            (cap_faces if abs(n[ai]) > 0.95 else side_faces).append(f)
        for f in side_faces:
            for l in f.loops:
                c = l.vert.co
                o1, o2 = [i for i in range(3) if i != ai]
                ang = math.atan2(c[o2], c[o1]) / (2 * math.pi) + 0.5
                l[uv].uv = (ang * (uv_wrap[0] if uv_wrap else 1) + off_u, c[ai] / (uv_wrap[1] if uv_wrap else circ) + off_v)
        for f in cap_faces:
            for l in f.loops:
                c = l.vert.co; o1, o2 = [i for i in range(3) if i != ai]
                l[uv].uv = (0.5 + c[o1] / (2 * radius) * 0.96, 0.5 + c[o2] / (2 * radius) * 0.96)
        bmesh.ops.transform(b, matrix=Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4(), verts=b.verts)
        # fusiona: lados con mat, tapas con cap_mat
        if cap_mat is None or cap_mat == mat:
            self._merge(b, mat, smooth)
        else:
            self._merge_split(b, mat, cap_mat, smooth, ai, side_faces, cap_faces)
        b.free()

    def _merge_split(self, src, mat_side, mat_cap, smooth, ai, side_faces, cap_faces):
        su = src.loops.layers.uv['UV0']
        vmap = {v.index: self.bm.verts.new(v.co) for v in src.verts}
        cap_ids = {f.index for f in cap_faces}
        for f in src.faces:
            is_cap = f.index in cap_ids
            nf = self.bm.faces.new([vmap[v.index] for v in f.verts])
            nf.material_index = mat_cap if is_cap else mat_side
            nf.smooth = (smooth and not is_cap)
            for ls, ld in zip(f.loops, nf.loops): ld[self.uv0].uv = ls[su].uv

    def blob(self, center, radii, mat, uvscale=0.9, subdiv=2, noise=0.18, seed=0, rot=(0, 0, 0), flatten_bottom=None):
        """Piedra/arbusto: icoesfera deformada con ruido."""
        rng = random.Random(seed)
        b = self._temp()
        bmesh.ops.create_icosphere(b, subdivisions=subdiv, radius=1.0)
        ph = [rng.random() * 6.28 for _ in range(6)]
        for v in b.verts:
            p = v.co.copy()
            k = 1 + noise * (math.sin(p.x * 3.1 + ph[0]) * math.cos(p.y * 2.7 + ph[1]) + 0.5 * math.sin(p.z * 4.3 + ph[2]) * math.cos(p.x * 5 + ph[3]) + 0.25 * math.sin((p.x + p.y + p.z) * 8 + ph[4]))
            v.co = Vector((p.x * radii[0] * k, p.y * radii[1] * k, p.z * radii[2] * k))
            if flatten_bottom is not None and v.co.z < flatten_bottom: v.co.z = flatten_bottom
        bmesh.ops.transform(b, matrix=Matrix.Translation(Vector(center)) @ Euler(rot).to_matrix().to_4x4(), verts=b.verts)
        b.normal_update()
        self._box_uv(b, uvscale, (rng.random(), rng.random()))
        self._merge(b, mat, True); b.free()

    def to_object(self, collection=None):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        for m in self.mats: me.materials.append(m)
        ob = bpy.data.objects.new(self.name, me)
        (collection or bpy.context.scene.collection).objects.link(ob)
        return ob

# ───────────── UV1 + AO ─────────────
def unwrap_uv1(ob, margin=0.004):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    ob.data.uv_layers.active = ob.data.uv_layers['UV1']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

def bake_ao(ob, name, size=2048, samples=48, distance=1.6, extra_occluders=()):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); w.use_nodes = False; sc.world = w
    try: w.light_settings.distance = distance
    except Exception: pass
    img = bpy.data.images.new(f'{name}_ao', size, size, alpha=False); img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (1, 1, 1, 1)
    # nodo de imagen activo en cada material
    for m in ob.data.materials:
        nt = m.node_tree
        node = nt.nodes.new('ShaderNodeTexImage'); node.image = img; node.name = 'AO_IMG'; node.location = (-600, -700)
        nt.nodes.active = node
    ob.data.uv_layers.active = ob.data.uv_layers['UV1']
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    sc.render.bake.margin = 8; sc.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')
    path = os.path.join(HERE, 'out', f'{name}_ao.png')
    img.filepath_raw = path; img.file_format = 'PNG'; img.save()
    return path

def attach_ao(ob, ao_path):
    img = bpy.data.images.load(ao_path, check_existing=True); img.colorspace_settings.name = 'Non-Color'
    grp = bpy.data.node_groups.get('glTF Material Output')
    if grp is None:
        grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    for m in ob.data.materials:
        nt = m.node_tree
        node = nt.nodes.get('AO_IMG')
        if node is None:
            node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        uv1 = nt.nodes.new('ShaderNodeUVMap'); uv1.uv_map = 'UV1'; uv1.location = (-900, -700)
        nt.links.new(uv1.outputs['UV'], node.inputs['Vector'])
        sep = nt.nodes.new('ShaderNodeSeparateColor'); sep.location = (-300, -700)
        nt.links.new(node.outputs['Color'], sep.inputs['Color'])
        g = nt.nodes.new('ShaderNodeGroup'); g.node_tree = grp; g.location = (500, -700)
        nt.links.new(sep.outputs['Red'], g.inputs['Occlusion'])

def export_glb(path, objects):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_texcoords=True, export_normals=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_image_format='AUTO',
                              export_materials='EXPORT')
    print('exportado', path, round(os.path.getsize(path) / 1e6, 2), 'MB')

def preview(path, cam_loc, target, size=(960, 540), samples=24, sun_dir=(0.5, -0.6, 0.9)):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
    cam.location = cam_loc; cam.data.lens = 35
    d = Vector(target) - Vector(cam_loc); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sc.collection.objects.link(sun)
    sun.data.energy = 4.5; sun.rotation_euler = Vector((-sun_dir[0], -sun_dir[1], -sun_dir[2])).to_track_quat('-Z', 'Y').to_euler()
    w = bpy.data.worlds.new('pw'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0; sc.world = w
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
