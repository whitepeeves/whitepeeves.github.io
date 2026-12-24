"""Prepara modelos CC0 de Poly Haven para el juego: une piezas, reduce triángulos, encoge texturas y los junta en un .glb.
python3 build_ph.py rocas | muebles"""
import bpy, sys, os, math, numpy as np
from mathutils import Matrix, Vector
SRC='/home/claude/ph/models'; OUT='/home/claude/assets/out'
which=sys.argv[-1]
# nombre: (triángulos, tamaño de textura, saturación, por piezas)
ROCAS={'boulder_01':(1100,1024,.55,0),'namaqualand_boulder_04':(1000,1024,.35,0),'namaqualand_boulder_06':(900,512,.35,0),'rock_moss_set_01':(700,1024,.8,1),'rock_moss_set_02':(600,1024,.8,1),
 'rock_face_02':(3600,1024,.6,0),'mountainside':(6000,1024,.5,0),'namaqualand_cliff_02':(7000,1024,.4,0),'coast_rocks_05':(3000,1024,.7,0),'tree_stump_01':(1300,512,.9,0),'dead_tree_trunk_02':(2200,512,.8,0),'fern_02':(1500,512,1,1),'stone_fire_pit':(1400,512,.6,0)}
M=2200
MUEBLES={k:(M,512,1,0) for k in '''ArmChair_01 GothicBed_01 Rockingchair_01 WoodenTable_01 bar_chair_round_01 barrel_stove book_encyclopedia_set_01 cardboard_box_01 fancy_picture_frame_01 gallinera_chair gallinera_table
 lantern_chandelier_01 old_bed_frame ornate_mirror_01 painted_wooden_bench painted_wooden_cabinet painted_wooden_chair_01 painted_wooden_nightstand painted_wooden_shelves painted_wooden_table
 potted_plant_02 round_wooden_table_01 scandinavian_masonry_heater small_wooden_table_01 spinning_wheel_01 throw_pillows_01 treasure_chest vintage_cabinet_01 vintage_day_bed vintage_grandfather_clock_01
 vintage_wooden_drawer_01 wine_barrel_01 wooden_bookshelf_worn wooden_crate_01 wooden_crate_02 wooden_ladder wooden_stool_01 wooden_table_02 CashRegister_01 vintage_suitcase'''.split()}
MUEBLES.update({k:(900,256,1,0) for k in '''Lantern_01 brass_candleholders brass_pan_01 brass_pot_01 brass_pot_02 carrot_cake croissant food_apple_01 jug_01 lifebuoy mantel_clock_01 rubber_boots rusted_spade_01 seadogs_compass tea_set_01
 vintage_telephone_wall_clock watering_can_metal_01 wicker_basket_01 wicker_basket_02 wine_bottles_01 wooden_axe wooden_bowl_01 wooden_cutting_board wooden_lantern_01 wooden_stool_02 bench_vice_01'''.split()})
# segunda tanda: más estancias (alcobas, despachos, escuela, tienda)
OTROS={k:(2000,512,1,0) for k in '''ClassicConsole_01 GothicCabinet_01 GothicCommode_01 GreenChair_01 Ottoman_01 SchoolDesk_01 Sofa_01 WoodenTable_02 WoodenTable_03 chinese_screen_panels dining_chair_02 dining_table drawer_cabinet painted_wooden_cabinet_02 painted_wooden_sofa round_wooden_table_02 standing_chalkboard_01 wooden_display_shelves_01 BarberShopChair_01 old_drill_press'''.split()}
OTROS.update({k:(1100,256,1,0) for k in '''ClassicNightstand_01 CoffeeTable_01 SchoolChair_01 Ukulele_01 painted_wooden_chair_02 painted_wooden_stool side_table_01 side_table_tall_01 folding_wooden_stool dutch_ship_large_01 horse_statue_01 marble_bust_01 fishermans_hat bull_head chess_set hand_truck wooden_barrels_01 potted_plant_01 potted_plant_04 planter_box_01 Chandelier_02'''.split()})
OTROS.update({k:(600,256,1,0) for k in '''CheeseBox_01 antique_ceramic_vase_01 brass_goblets brass_vase_01 brass_vase_03 ceramic_vase_01 ceramic_vase_03 dartboard fancy_picture_frame_02 food_pears_asian_01 hand_plane_no4 hanging_picture_frame_01 hanging_picture_frame_02 hanging_picture_frame_03 metal_jug pot_enamel_01 standing_picture_frame_01 strawberry_chocolate_cake sweet_potato vintage_oil_lamp vintage_microscope wooden_broom wooden_bucket_01 wooden_bucket_02 wooden_candlestick wooden_bowl_02 yellow_onion binoculars round_spectacles metal_toolbox lemon'''.split()})
JOB={'rocas':ROCAS,'otros':OTROS}.get(which,MUEBLES)
bpy.ops.wm.read_factory_settings(use_empty=True)
done=[]
def tris(o): return sum(len(p.vertices)-2 for p in o.data.polygons)
for name,(target,size,sat,pieces) in JOB.items():
    before=set(bpy.data.objects); imgs=set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=f'{SRC}/{name}/{name}.gltf')
    new=[o for o in bpy.data.objects if o not in before]; meshes=[o for o in new if o.type=='MESH']
    for o in meshes:
        w=o.matrix_world.copy(); o.parent=None; o.matrix_world=w
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        if o.data.users>1: o.data=o.data.copy()
        if o.data.shape_keys: o.shape_key_clear()
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for o in new:
        if o.type!='MESH': bpy.data.objects.remove(o)
    if name=='wooden_stool_02': pass
    if not pieces and len(meshes)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in meshes: o.select_set(True)
        bpy.context.view_layer.objects.active=meshes[0]; bpy.ops.object.join(); meshes=[meshes[0]]
    for i,o in enumerate(meshes):
        o.name=name+(f'_{i}' if pieces else ''); o.data.name=o.name
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
        # soldar para que la reducción no abra costuras
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
        n=tris(o)
        if n>target:
            md=o.modifiers.new('d','DECIMATE'); md.ratio=target/n; md.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
        # centrar en planta y apoyar en el suelo
        co=np.array([v.co for v in o.data.vertices]); mn,mx=co.min(0),co.max(0); c=(mn+mx)/2
        o.data.transform(Matrix.Translation((-c[0],-c[1],-mn[2])))
        while len(o.data.uv_layers)>1: o.data.uv_layers.remove(o.data.uv_layers[-1])
        for p in o.data.polygons: p.use_smooth=True
        done.append(o); print(o.name,n,'->',tris(o),[round(float(v),2) for v in mx-mn],flush=True)
    for im in set(bpy.data.images)-imgs:
        if im.size[0]>size: im.scale(size,size)
        if sat!=1 and im.colorspace_settings.name=='sRGB':
            px=np.array(im.pixels[:],np.float32).reshape(-1,4); L=(px[:,:3]@np.array([.3,.59,.11],np.float32))[:,None]; px[:,:3]=L+(px[:,:3]-L)*sat
            im.pixels.foreach_set(px.ravel()); im.update()
        im.pack()
bpy.ops.object.select_all(action='DESELECT')
for o in done: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/{which}.glb',export_format='GLB',use_selection=True,export_yup=True,export_apply=False)
print(len(done),'piezas')
