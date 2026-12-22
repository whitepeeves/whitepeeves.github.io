"""Biblioteca de materiales: escaneos CC0 de Poly Haven ajustados a la paleta del juego.
Salida: public/tex/m/<nombre>_{a,n,r}.webp  (color, normal y rugosidad). Necesita antes: fetch_ph.py tex <nombres>"""
import cv2, numpy as np, os, sys, json
PH='/home/claude/ph/tex'; OLD='/home/claude/assets/tex'; OUT='/home/claude/mundo-3d/public/tex/m'; os.makedirs(OUT,exist_ok=True)
def rd(p,g=False):
    im=cv2.imread(p,0 if g else 1); 
    if im is None: raise SystemExit('falta '+p)
    return im.astype(np.float32)/255
def hexb(h): return np.array([int(h[i:i+2],16) for i in (5,3,1)],np.float32)/255
def tint(a,target,keep=.35,contrast=1.0,gain=1.0):
    """lleva el color medio a `target`; keep = cuánta variación de tono original queda"""
    L=a@np.array([.114,.587,.299],np.float32); m=L.mean(); l=np.clip(1+(L/m-1)*contrast,0,None)
    chroma=a/(L[...,None]+1e-3); chroma/=chroma.mean((0,1)); t=hexb(target)
    return np.clip(l[...,None]*t*(1+(chroma-1)*keep)*gain,0,1)
def save(name,a,n,r,size=1024,qa=82,qn=80):
    f=lambda x:cv2.resize(x,(size,size),interpolation=cv2.INTER_AREA)
    w=lambda p,x,q:cv2.imwrite(p,np.clip(x*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,q])
    w(f'{OUT}/{name}_a.webp',f(a),qa); 
    if n is not None: w(f'{OUT}/{name}_n.webp',f(n),qn)
    if r is not None: w(f'{OUT}/{name}_r.webp',cv2.resize(r,(512,512),interpolation=cv2.INTER_AREA),75)
def rot(a,n,r):
    """gira 90° (la veta pasa a vertical); las normales giran con la imagen"""
    a=np.rot90(a).copy(); r=np.rot90(r).copy(); n=np.rot90(n).copy(); x,y=n[...,2].copy(),n[...,1].copy()
    n[...,2]=1-y; n[...,1]=x; return a,n,r
def src(n): return rd(f'{PH}/{n}_diff.jpg'),rd(f'{PH}/{n}_nor.jpg'),rd(f'{PH}/{n}_rough.jpg',True)
def ao(n,a,k=.6):
    p=f'{PH}/{n}_ao.jpg'
    return a*(1-k+k*rd(p,True))[...,None] if os.path.exists(p) else a
MAP={}
DONE={}
def simple(name,s,t=None,keep=.35,contrast=1,rough=(0,1),r90=False,size=1024,nk=1,aok=.6):
    a,n,r=src(s); a=ao(s,a,aok)
    if r90: a,n,r=rot(a,n,r)
    if t: a=tint(a,t,keep,contrast)
    if nk!=1: n=np.dstack([n[...,0],.5+(n[...,1]-.5)*nk,.5+(n[...,2]-.5)*nk])
    # los que salen del mismo escaneo comparten normal y rugosidad
    if s in DONE: MAP[name]=DONE[s]; save(name,a,None,None,size)
    else: DONE[s]=name; MAP[name]=name; save(name,a,n,np.clip(rough[0]+r*rough[1],0,1),size)
def painted(name,col,peel):
    """madera pintada y desconchada; peel 0..1 = cuánta madera asoma"""
    a,n,r=src('wood_peeling_paint_weathered'); a,n,r=rot(a,n,r)
    wood=np.clip((a[...,2]-a[...,0])*7+.25,0,1); wood=cv2.GaussianBlur(wood,(0,0),1.1)
    big=cv2.resize(np.random.default_rng(len(name)).random((9,9),np.float32),(a.shape[1],a.shape[0]),interpolation=cv2.INTER_CUBIC)
    m=np.clip((wood*(.5+big*.6)-(1.12-peel))*5+.5,0,1)[...,None]
    L=(a@np.array([.114,.587,.299],np.float32)); L=L/cv2.GaussianBlur(L,(0,0),40)
    p=hexb(col)*np.clip(.62+.3*L,0,1.1)[...,None]*(.9+.2*big[...,None])
    w=tint(a,'#7d6650',.12,.9)
    first='paint' not in DONE
    if first: DONE['paint']=name
    MAP[name]=DONE['paint']
    save(name,np.clip(p*(1-m)+w*m,0,1),n if first else None,np.clip(.5+.35*m[...,0]+r*.1,0,1) if first else None)
simple('log_side','rough_wood','#94683c',.25,.85,aok=.9)
simple('planks','rough_wood','#8f683f',.3,.7,nk=.8)
simple('planks_dark','rough_wood','#553a24',.3,.75,nk=.8)
simple('timber_grey','rough_wood','#8c8478',.5,.9)
simple('shingles','rough_wood','#6b4434',.3,.85)
painted('barnwood','#8e2a1f',.42); painted('door','#8c241c',.2); painted('paint_green','#3d5f3c',.18); painted('paint_blue','#33586f',.18); painted('paint_red','#8a2a22',.2)
painted('paint_navy','#24476e',.36); painted('paint_crimson','#9a2a22',.36); painted('paint_moss','#3f6b4c',.38); painted('paint_cream','#d9d2bd',.2); painted('paint_white','#dedbd0',.14)
simple('brick','red_brick_03','#94523c',.7,1.0)
for n,c in (('plaster','#dccba6'),('plaster_cream','#dccba6'),('plaster_ochre','#c08a45'),('plaster_white','#ddd8cb')): simple(n,'grey_plaster_02',c,.35,.55)
simple('stone','rock_boulder_dry','#8b867b',.55,.8); simple('stone_chimney','rock_boulder_dry','#8a7560',.5,.8); simple('flag','rock_boulder_dry','#918c84',.4,.65)
simple('slate','rock_boulder_dry','#566170',.3,.6); simple('rooftile','grey_plaster_02','#a9512f',.5,1.0,nk=1.4)
simple('setts','cobblestone_floor_08','#8a857c',.6,1.0)
simple('iron','metal_plate_02','#3c3a39',.3,.8,(.1,.7)); simple('rust','rusty_metal_04',None)
simple('mud','brown_mud_03','#5a452f',.4,.9); simple('soil','farm_soil','#5b4028',.4,1)
simple('canvas','hessian_230','#c9b994',.3,.8)
simple('lh_white','white_plaster_02','#dcdad2',.5,.9); simple('lh_red','white_plaster_02','#a5322a',.25,.9)
simple('drift','rough_wood','#94897a',.5,1.0)
for n,s,c in (('bark_oak','bark_brown_02','#6e6250'),('bark_cherry','sakura_bark','#6b4a40'),('bark_pine','pine_bark','#6b5140')): simple(n,s,c,.6,1)
# suelo, nieve, roca, arena
simple('ground_grass','forrest_ground_01','#6b7038',.8,1.0); simple('ground_leaf','leafy_grass','#66703a',.8,1.0)
simple('ground_path','rock_path','#7c6850',.5,1.05); simple('ground_gravel','rock_ground_02','#82745f',.5,1)
simple('sand','coast_sand_01','#d8bf92',.4,.8); simple('snow','snow_02','#e9eef5',.3,.35); simple('rock','rock_face_03','#7f7d79',.35,1.0)
simple('pebbles','ganges_river_pebbles',None); simple('farm','raked_dirt','#6a4a30',.4,1)
# interiores
simple('floor_wood','weathered_brown_planks','#7a5638',.5,.9); simple('floor_oak','wood_floor_worn','#a8763f',.5,1); simple('floor_stone','monastery_stone_floor','#8a7a68',.5,1)
simple('wall_stone','stone_wall','#a89a80',.6,1); simple('wall_plaster','beige_wall_001','#e2d6bd',.4,1); simple('beam','fine_grained_wood','#5a3d26',.4,1); simple('rug','wool_boucle',None)
for f in os.listdir(OUT):
    if f.endswith('.webp') and f[-6] in 'nr' and MAP.get(f[:-7])!=f[:-7]: os.remove(f'{OUT}/{f}')
json.dump({k:v for k,v in MAP.items() if k!=v},open('/home/claude/mundo-3d/src/world/materials.json','w'),indent=0)
tot=sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)); print(len(os.listdir(OUT)),'archivos',round(tot/1e6,1),'MB')
