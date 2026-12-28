# Plano de la isla enorme: costa, sierras, biomas, lagos y vías. Escribe isla.npz, vias.json y plano.jpg en la carpeta de trabajo.
# Coordenadas en km sobre el plano; en el juego, x = km·1000·ESC − OX y z = km·1000·ESC − OZ (escala.py).
import numpy as np,cv2,ctypes,math,json,sys
from scipy.ndimage import distance_transform_edt as edt,gaussian_filter as G
from skimage.graph import MCP_Geometric
from PIL import Image,ImageDraw,ImageFont
c=10;w,h=1040,1010;rng=np.random.default_rng(int(sys.argv[1]) if len(sys.argv)>1 else 11)
XX,YY=np.meshgrid(np.arange(w)*c/1000,np.arange(h)*c/1000)
def fbm(L,o=6,r=.5):
    t=np.zeros((h,w),np.float32);a=1;s=0;L*=1000
    for k in range(o):
        n=max(3,int(h*c/L)+3),max(3,int(w*c/L)+3);t+=a*cv2.resize(rng.normal(size=n).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC);s+=a*a;a*=r;L/=2
    return t/math.sqrt(s)
def spl(P,cl):
    P=np.array(P,float);n=len(P);o=[]
    for i in range(n if cl else n-1):
        g=lambda k:P[k%n] if cl else P[min(n-1,max(0,k))]
        a,b,d,e=g(i-1),g(i),g(i+1),g(i+2)
        for t in np.linspace(0,1,16,endpoint=False):o.append(.5*(2*b+(d-a)*t+(2*a-5*b+4*d-e)*t*t+(3*b-a-3*d+e)*t**3))
    return np.array(o+([] if cl else [P[-1]]))
px=lambda P:np.round(np.asarray(P)*1000/c).astype(np.int32)
def dist(P,cl=0):
    t=np.ones((h,w),np.uint8);cv2.polylines(t,[px(spl(P,cl))],bool(cl),0);return edt(t)*c/1000
costa=[(1.0,1.2),(1.7,1.0),(2.5,.7),(2.9,1.05),(3.6,.95),(4.3,.6),(4.8,.95),(5.5,.75),(6.3,.45),(6.9,.8),(7.6,.7),(8.2,1.0),(8.9,.8),(9.5,1.1),(9.4,1.8),(9.75,2.5),(9.6,3.2),(9.85,3.9),(9.45,4.5),(9.6,5.2),(9.9,5.9),(9.6,6.5),(9.75,7.3),(9.55,8.1),(9.75,8.7),(9.1,9.25),(8.3,9.1),(7.6,9.4),(7.1,9.0),(6.9,8.45),(6.4,8.15),(5.8,8.2),(5.5,8.75),(5.0,9.2),(4.3,9.1),(3.6,9.45),(2.9,9.2),(2.2,9.4),(1.5,9.1),(.85,9.2),(.75,8.4),(1.0,7.7),(.65,7.0),(.85,6.3),(.6,5.6),(1.0,5.1),(.85,4.4),(.5,3.7),(.8,3.0),(.65,2.3),(.95,1.7)]
m=np.zeros((h,w),np.uint8);cv2.fillPoly(m,[px(spl(costa,1))],1)
D=(edt(m)-edt(1-m))*c/1000+fbm(1.3,8,.6)*.15
from escala import ESC,OX,OZ
gx_,gz_=XX*1000*ESC-OX,YY*1000*ESC-OZ
rs_=rng;rng=np.random.default_rng(77);nk_=fbm(.5,5)*70;rng=rs_;kv=np.clip((gx_+590+nk_)/260,0,1)*np.clip((1080+nk_-gx_)/260,0,1);kv=kv*kv*(3-2*kv)*np.clip((gz_+500)/200,0,1);cz_=np.where(gx_<660,154.,112.);D=D*(1-kv)+(cz_-gz_)/1000/ESC*kv
land=D>0;_,lab,st,_=cv2.connectedComponentsWithStats(land.astype(np.uint8));big=lab==1+np.argmax(st[1:,4])
isl=[(10.15,8.2,.1),(.3,3.0,.09),(5.1,.42,.09),(6.5,9.25,.1),(.4,7.9,.1)]
land=big.copy()
for x,y,r in isl: land|=(kv<.01)&(np.hypot(XX-x,YY-y)+fbm(.3,4)*.03<r)&(~big)
warp=fbm(.7,5)*.13,fbm(.7,5)*.13
# sierras: [línea, altura, anchura km]
S=[([(4.6,1.9),(5.4,2.25),(6.2,2.0),(6.9,2.45),(7.3,3.1)],1.0,.55),([(5.6,2.2),(5.8,2.9),(5.5,3.4)],.65,.4),([(2.9,1.7),(3.2,2.6),(3.0,3.5),(3.45,4.3),(3.3,5.1)],.7,.38),([(1.5,1.9),(2.1,1.6)],.4,.3),([(1.3,3.7),(2.0,3.95)],.4,.28),([(7.4,4.6),(7.7,5.4),(7.35,6.1)],.45,.33),([(1.4,6.0),(1.7,6.7),(1.5,7.5)],.42,.3),([(4.3,6.2),(4.6,6.9)],.25,.28)]
U=np.full((h,w),.03);
for P,a,r in S:
    q=dist(P)+warp[0]*.8;U+=a*np.exp(-np.clip(q,0,None)**2/(2*(r*.62)**2))*(1+.25*fbm(.5,4))
U*=np.clip(1+.35*fbm(1.2,4),.3,2);U=np.clip(U,.012,None)
bio={'nieve':(6.0,2.2,1.35),'otono':(2.0,2.2,1.5),'secuoya':(4.0,3.6,1.2),'secuoya2':(3.9,1.5,.9),'pino':(8.2,1.7,1.1),'desierto':(2.2,7.1,1.75),'rojo':(8.6,3.7,1.05),'pradera':(8.4,7.2,1.9),'valle':(5.6,5.7,1.5),'cienaga':(4.3,8.4,1.0),'costaO':(1.6,4.9,.8)}
W={}
for k,(x,y,r) in bio.items(): W[k]=np.exp(-((XX+warp[0]*1.6-x)**2+(YY+warp[1]*1.6-y)**2)/(2*(r*.55)**2))+1e-9
T=sum(W.values());W={k:(v/T) for k,v in W.items()}
W={k:v**2.2 for k,v in W.items()};T=sum(W.values());W={k:v/T for k,v in W.items()}
W['otono']+=W['costaO']*.0
flat=W['pradera']*.8+W['cienaga']*.95+W['desierto']*.45+W['valle']*.5
U*=1-.75*np.clip(flat,0,1)*(U<.25)
qv=np.maximum(np.hypot(np.maximum(np.abs(gx_-230)-430,0),np.maximum(np.abs(gz_+30)-190,0))-60,0);U+=1.1*np.exp(-(qv/230)**2)
U+=.16*W['rojo'];Er=np.full((h,w),1.0)-.55*W['rojo'];rnd=rng.random((h,w));H=(rnd*4+np.clip(D,0,1)*30).astype(np.float64)
A=np.zeros((h,w));rec=np.zeros((h,w),np.int32)
L=ctypes.CDLL('/tmp/s/gi/er.so');p=lambda a:a.ctypes.data_as(ctypes.c_void_p)
land8=np.ascontiguousarray(land.astype(np.uint8));U=np.ascontiguousarray(U,np.float64);Er=np.ascontiguousarray(Er*.0042*(1+.35*np.clip(fbm(.25,5),-1.5,1.5)),np.float64)
L.run(p(H),p(U),p(Er),p(land8),p(rnd),p(A),p(rec),w,h,ctypes.c_double(c),70,ctypes.c_double(14),ctypes.c_double(50))
print('altura max',H.max(),'km2',land.sum()*c*c/1e6)

def desprende(H,n,tan):
    H=H.astype(np.float32)
    for _ in range(n):
        gy,gx=np.gradient(H,c);g=np.hypot(gx,gy)+1e-6;f=np.maximum(0,g-tan)/g;fx,fy=gx*f,gy*f
        dv=np.gradient(fx,c,axis=1)+np.gradient(fy,c,axis=0);H=H+np.clip(dv*c*c*.42,-6,6);H=H+.02*cv2.Laplacian(H,cv2.CV_32F);H[~land]=0
    return H
H=430*(H/np.percentile(H[land],99.97))**.62
H=np.where(H>400,400+(H-400)*.4,H);a_=fbm(.16,5,.55);H=desprende(H,70,1.15)
al_=np.clip((H-50)/120,0,1);H=H+al_*(1-np.abs(a_))*12+al_*fbm(.06,3)*2.5
q_=np.clip(H/90,0,1);H=H*(.38+.62*q_**.8)
# mesas y torres del desierto, volcán y cañón en terrazas
for x,y,r,a in[(2.5,6.5,.13,75),(2.85,6.75,.07,85),(2.2,6.9,.1,70),(2.95,7.3,.15,80),(2.45,7.55,.06,75),(1.95,7.35,.08,65),(3.2,6.95,.05,80),(2.7,7.95,.1,60),(3.35,7.65,.06,55)]:
    q=np.hypot(XX-x,(YY-y)*1.25)+fbm(.12,4)*.012;H+=a*(np.clip((r+.03-q)/.03,0,1)*.7+np.clip((r+.13-q)/.13,0,1)*.3)
q=np.hypot(XX-8.35,YY-1.75)+warp[0]*.12;H+=np.where(q>.13,190*np.exp(-(q-.13)/.3),190-(.13-q)*600)
t=W['rojo'];st=26;ter=np.floor(H/st)*st+st*np.clip((H/st%1-.62)/.38,0,1);H=H*(1-.85*t)+ter*.85*t
H=np.where(land,np.maximum(H,1),0)
lagos=[('Gran Lago',[(4.75,4.75),(5.2,4.5),(5.8,4.55),(6.25,4.75),(6.3,5.05),(5.85,5.2),(5.5,5.1),(5.15,5.3),(4.8,5.1)]),('Lago Ámbar',[(2.0,2.65),(2.3,2.55),(2.5,2.75),(2.35,2.95),(2.05,2.9)]),('',[(6.55,3.45),(6.75,3.4),(6.85,3.55),(6.65,3.65)]),('',[(8.6,6.4),(8.8,6.35),(8.9,6.5),(8.7,6.6)])]
lake=np.zeros((h,w),bool)
for nme,P in lagos:
    k=np.zeros((h,w),np.uint8);cv2.fillPoly(k,[px(spl(P,1))],1);q=(edt(k)-edt(1-k))*c/1000+fbm(.35,5,.6)*.035;k=(q>0)&land;lv=np.percentile(H[k],12);lake|=k;b=np.clip(-q/.45,0,1);b=b*b*(3-2*b);H=np.where(k,lv,lv+1+(np.maximum(H,lv+1)-lv-1)*b if nme!='' else np.where(q>-.1,np.maximum(H,lv+1),H)) if 0 else np.where(k,lv,np.where(q>-.45,lv*(1-b)+1+H*b,H))
# render
Z=2.5;WW,HH=int(w*Z),int(h*Z);up=lambda a,i=cv2.INTER_CUBIC:cv2.resize(a.astype(np.float32),(WW,HH),interpolation=i)
Y=up(H)
g2=np.zeros((HH,WW),np.float32)
for k_,am in((36,7.),(17,3.4),(8,1.4)):
    n_=cv2.resize(rng.normal(size=(HH//k_+3,WW//k_+3)).astype(np.float32),(WW,HH),interpolation=cv2.INTER_CUBIC);yy=cv2.GaussianBlur(Y,(0,0),k_*.5);uy,ux=np.gradient(yy);u_=np.hypot(ux,uy)+1e-3;mx,my=np.meshgrid(np.arange(WW,dtype=np.float32),np.arange(HH,dtype=np.float32))
    ac=np.zeros_like(Y)
    for t_ in np.linspace(-1.6,1.6,11): ac+=cv2.remap(n_,(mx+ux/u_*t_*k_).astype(np.float32),(my+uy/u_*t_*k_).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
    g2-=np.abs(ac/11)*am*2
Y+=g2*np.clip((Y-35)/90,0,1)*np.clip(up(np.hypot(*np.gradient(H,c)))*2,0,1)
det=cv2.resize(rng.normal(size=(HH//3,WW//3)).astype(np.float32),(WW,HH),interpolation=cv2.INTER_CUBIC);Y+=det*np.clip(Y/80,.1,1)*.6
gy,gx=np.gradient(Y,c/Z);sh=np.clip(1+np.tanh((gx+gy)*.8)*.6,.42,1.5);sl=np.hypot(gx,gy)
C={'nieve':(232,236,238),'otono':(203,150,72),'secuoya':(104,136,74),'secuoya2':(118,146,82),'pino':(120,148,90),'desierto':(226,196,140),'rojo':(204,116,74),'pradera':(196,192,112),'valle':(146,176,96),'cienaga':(128,146,92),'costaO':(158,166,92)}
B=sum(up(W[k])[...,None]*np.float32(v) for k,v in C.items())
mo=up(fbm(.35,5))[...,None];B*=1+.045*mo
rk=np.clip((sl-.6)/.5,0,1)[...,None]*.55*(1-up(W['rojo']+W['desierto'])[...,None]*.8);B=B*(1-rk)+np.float32([140,126,112])*rk
al=np.clip((cv2.GaussianBlur(Y,(0,0),4)-255)/70,0,1)[...,None]*(1-up(W['rojo']+W['desierto'])[...,None]);B=B*(1-al*.95)+np.float32([246,248,250])*al*.95
vq=np.clip(1-np.hypot(up(XX)-8.35,up(YY)-1.75)/.5,0,1)[...,None]**.6;B=B*(1-vq*.8)+np.float32([84,78,74])*vq*.8
# bosque: moteado
fo=up(W['otono']+W['secuoya']*1.3+W['secuoya2']+W['pino']+W['valle']*.4)*np.clip(1.2-sl,0,1)*np.clip((170-Y)/50,0,1);dots=cv2.GaussianBlur(rng.normal(size=(HH,WW)).astype(np.float32),(0,0),1.4)*3.2;dots*=np.clip(up(fbm(.4,4))+.5,0,1.2);B*=(1-.20*np.clip(fo,0,1)*np.clip(dots,0,1.3))[...,None]
B*=sh[...,None]
def mix(B,a,col): return B*(1-a[...,None])+np.float32(col)*a[...,None]
la=cv2.GaussianBlur(up(land),(0,0),1.6);wat=(la<.5)
ins=cv2.distanceTransform((~wat).astype(np.uint8),cv2.DIST_L2,5)/Z*c;out=cv2.distanceTransform(wat.astype(np.uint8),cv2.DIST_L2,5)/Z*c
B=mix(B,np.clip(1-ins/45,0,1)*.8*np.clip(1.3-sl,0.1,1),(236,214,170))
tt=(np.clip(out/330,0,1)**.55)[...,None];sea=np.float32([134,184,186])*(1-tt)+np.float32([72,118,132])*tt;B=np.where(wat[...,None],sea,B)
ov=np.zeros((HH,WW),np.uint8);Ar=A/1e6;
for i in np.flatnonzero((Ar>.42)&land&~lake):
    r=rec.flat[i];a=((i%w)*Z,(i//w)*Z);b=((r%w)*Z,(r//w)*Z);cv2.line(ov,tuple(int(v*8) for v in a),tuple(int(v*8) for v in b),255,int(np.clip(1+2.3*math.sqrt(Ar.flat[i]),2,11)),cv2.LINE_AA,3)
ov=cv2.GaussianBlur(ov,(0,0),1.8).astype(np.float32)/255;ov=np.clip((ov-.3)*3,0,1);B=mix(B,ov,(96,150,164))
lk=np.clip((cv2.GaussianBlur(up(lake),(0,0),2)-.4)*5,0,1);B=mix(B,lk,(92,146,162))
im=Image.fromarray(np.clip(B,0,255).astype(np.uint8));im.save('base.png');
np.savez_compressed('isla.npz',D=D.astype(np.float32),H=H.astype(np.float32),land=land,lake=lake,A=A.astype(np.float32),rec=rec,**{'w_'+k:v.astype(np.float32) for k,v in W.items()});R_=[];d=ImageDraw.Draw(im);Tt=lambda q:(q[0]*1000/c*Z,q[1]*1000/c*Z)
# trenes
sm=G(H,2);gy,gx=np.gradient(sm,c);s0=np.hypot(gx,gy);dl=edt(land&~lake)*c
import sitios as pueblos_;pueblos=[(q[0],q[1],q[2]) for q in pueblos_.P if q[3]<3 or q[3]==6]
E=dict((n,(x,y)) for n,x,y in pueblos)
from scipy.ndimage import gaussian_filter1d as g1
usada=np.zeros((h,w),bool)
def ruta(P,costa,col):  # vuelta cerrada por los puntos P: huye de las cuestas, del agua y de las vías ya puestas, para no ir ni volver por el mismo sitio
    global usada
    base=1+(s0*8)**2;base=base+(np.abs(np.clip(dl,0,520)-230)/100 if costa else np.clip(1-dl/200,0,1)*3)
    P=[tuple(int(v*1000/c) for v in E[q][::-1]) if isinstance(q,str) else tuple(int(v*1000/c) for v in q[::-1]) for q in P];o=[]
    for a,e in zip(P,P[1:]+P[:1]):
        otra=edt(~usada)*c if usada.any() else np.full((h,w),1e4);b=base+np.clip(1-otra/160,0,1)*7;b=np.where(land&~lake,b,60)
        M=MCP_Geometric(b);M.find_costs([a],[e]);t=M.traceback(e);o+=t[:-1]
        for q in t: usada[q]=1
    o=np.array(o,float)[:,::-1]*c/1000;o=np.stack([g1(o[:,k],9,mode='wrap') for k in(0,1)],1);o=np.r_[o,o[:1]];R_.append(o.tolist())
    q=[Tt(v) for v in o];d.line(q,fill='white',width=11,joint='curve');d.line(q,fill=col,width=6,joint='curve');return round(np.hypot(*np.diff(o,axis=0).T).sum(),1)
LIN=[('Línea de la Costa',(190,40,35),True,2,['Timber Bay','Aldea Blanca',(7.6,1.15),'Eastgate',(9.35,4.0),(9.35,6.2),'Puerto Sur','Iron Bay','La Ciénaga','Costa Roja','Westwind',(1.0,3.2)]),
('Vuelta al Lago',(30,85,190),False,2,['Iron Bay',(6.75,6.7),'Prado Alto','Nevada Alta','Secuoya','Redwood','Villa del Lago',(5.75,6.6)]),
('Línea del Desierto',(215,115,0),False,2,['Iron Bay',(5.3,7.0),'Redwood','Dos Torres','La Ciénaga']),
('Vuelta de Ámbar',(125,50,150),False,1,['Westwind','Alerce','Timber Bay','Secuoya','Redwood']),
('Vuelta del Cañón',(20,130,95),False,1,['Prado Alto','Nevada Alta','Canyon Rim','Los Llanos'])]
km=[ruta(q[4],q[2],q[1]) for q in LIN]
json.dump([{'n':q[0],'c':q[1],'vias':q[3],'km':k,'p':r} for q,k,r in zip(LIN,km,R_)],open('lineas.json','w'))
json.dump(R_,open('vias.json','w'));print('vías km',dict(zip([q[0] for q in LIN],km)),sum(km))
F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf',s)
for n,x,y in pueblos:
    q=Tt((x,y));d.ellipse([q[0]-9,q[1]-9,q[0]+9,q[1]+9],fill='white',outline=(40,30,25),width=4);d.text((q[0],q[1]-27),n,font=F(27),fill=(45,30,20),anchor='mm',stroke_width=4,stroke_fill=(245,235,210))
for n,x,y in[('Gran Lago',5.55,4.85),('Sierra Blanca',6.0,2.35),('Bosques de Ámbar',2.0,2.05),('Las Secuoyas',4.1,2.9),('Tierra Colorada',2.3,6.2),('Gran Cañón',8.75,3.55),('Las Praderas',8.5,7.75),('El Volcán',8.35,1.45)]:
    d.text(Tt((x,y)),n,font=F(32),fill=(250,245,230),anchor='mm',stroke_width=3,stroke_fill=(60,45,35))
d.line([(70,HH-50),(70+1000/c*Z,HH-50)],fill='white',width=7);d.text((70+500/c*Z,HH-76),'1 km',font=F(26),fill='white',anchor='mm')
im.save('plano.jpg',quality=91);print(im.size)
