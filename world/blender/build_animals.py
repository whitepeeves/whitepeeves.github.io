"""Animales para el juego a partir de modelos CC-BY de Sketchfab (vía Objaverse): orienta, escala a tamaño real, reduce y encoge texturas."""
import bpy, math, json, numpy as np
from mathutils import Vector, Matrix
# id: (nombre, hacia dónde mira, largo real en m, triángulos, textura)
A={'99d333':('cow','-Y',2.45,2600,1024),'dfa314':('cow_black','+Y',2.45,2600,512),'509829':('bull','-Y',2.6,2200,512),'67abff':('sheep','-Y',1.35,2200,512),'34d4e9':('horse','-X',2.5,2600,1024),
 '2624ac':('goat','-Y',1.25,2000,512),'01f339':('stag','-Y',1.95,2600,512),'43431f':('doe','-Y',1.6,1530,512),'98830a':('hen','+X',.42,1500,512),
 'c93633':('rooster','-Y',.55,1700,512),'7d6d8c':('dog','+X',1.1,2600,1024),'4a6230':('cat','-X',.55,1900,512),'dd79fd':('gull','-Y',.5,1300,512),'379ec1':('duck','-Y',.42,554,512),'caba07':('rabbit','-Y',.42,1420,512),
 '8fb150':('eagle','-Y',.95,2200,512),'30203b':('gull_fly','?',.62,1600,512)}
bpy.ops.wm.read_factory_settings(use_empty=True); done=[]
for n,(name,face,length,target,size) in A.items():
    before=set(bpy.data.objects); imgs=set(bpy.data.images); bpy.ops.import_scene.gltf(filepath=f'/home/claude/obj/glb/{n}.glb')
    if bpy.context.scene.frame_current!=1: bpy.context.scene.frame_set(1)
    new=[o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); parts=[]
    for o in new:
        if o.type!='MESH' or 'Icosphere' in o.name: continue
        e=o.evaluated_get(dg); m=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg); m.transform(o.matrix_world); q=bpy.data.objects.new(name,m); bpy.context.collection.objects.link(q); parts.append(q)
    for o in new: bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for q in parts: q.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    if len(parts)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=name; o.data.name=name
    ang={'-Y':0,'+Y':math.pi,'-X':math.pi/2,'+X':-math.pi/2,'?':0}[face]
    if n=='30203b': ang=-math.pi/2
    o.data.transform(Matrix.Rotation(ang,4,'Z'))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=max(o.dimensions)*2e-5); bpy.ops.object.mode_set(mode='OBJECT')
    t=sum(len(p.vertices)-2 for p in o.data.polygons)
    if t>target:
        md=o.modifiers.new('d','DECIMATE'); md.ratio=target/t; bpy.ops.object.modifier_apply(modifier='d')
    co=np.array([v.co for v in o.data.vertices]); mn,mx=co.min(0),co.max(0); s=length/(mx[1]-mn[1]); c=(mn+mx)/2
    o.data.transform(Matrix.Scale(s,4)@Matrix.Translation((-c[0],-c[1],-mn[2])))
    for p in o.data.polygons: p.use_smooth=True
    while len(o.data.uv_layers)>1: o.data.uv_layers.remove(o.data.uv_layers[-1])
    for im in set(bpy.data.images)-imgs:
        if im.size[0]>size: im.scale(size,max(1,int(size*im.size[1]/im.size[0])))
        try: im.pack()
        except Exception as e: print('img',e)
    done.append(o); print(name,t,'->',sum(len(p.vertices)-2 for p in o.data.polygons),[round(float(v)*s,2) for v in mx-mn],[m.name for m in o.data.materials],flush=True)
bpy.ops.object.select_all(action='DESELECT')
for i,o in enumerate(done): o.select_set(True)
bpy.ops.export_scene.gltf(filepath='/home/claude/assets/out/animals.glb',export_format='GLB',use_selection=True,export_yup=True,export_animations=False)
# hoja de comprobación: todos miran hacia la cámara
for i,o in enumerate(done): o.location=((i%6)*3,-(i//6)*3.4,0); o.scale=[1.9/max(o.dimensions)]*3
sc=bpy.context.scene; cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=19; cam.location=(7.5+14,-3.5-24,13); d=Vector((7.5,-3.5,.8))-cam.location; cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1)
sc.render.engine='CYCLES'; sc.cycles.samples=8; sc.view_settings.view_transform='Standard'; sc.render.resolution_x=1400; sc.render.resolution_y=800; sc.render.filepath='/home/claude/an.png'; bpy.ops.render.render(write_still=True)
