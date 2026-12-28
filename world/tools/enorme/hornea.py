# Hornea la isla enorme a 4 m (el juego pone el detalle de 2 m, ver alto() en wild.js) sobre el plano (plano.py y caminos.py): erosión fina, ríos con cauce, lagos, costa, explanadas y trazados.
# Uso, en la carpeta de trabajo: python3 hornea.py <ero.so> <isla.bin de antes> <salida.bin>
import numpy as np,cv2,ctypes,json,sys,gzip,struct,time,math
from scipy.ndimage import gaussian_filter1d as g1
from sitios import P as SITIOS
t0=time.time();log=lambda *a:print('%5.1fs'%(time.time()-t0),*a,flush=True)
ero=ctypes.CDLL(sys.argv[1]);p=lambda a:a.ctypes.data_as(ctypes.c_void_p);I,F=ctypes.c_int,ctypes.c_float
X0,Z0,C,W,H=-11180,-15776,4,4921,4681;C2,C4=C*2,C*4
from escala import ESC,OX,OZ  # cuántas veces más grande que el plano
PL,KM=10*ESC,1000*ESC
Q=np.load('isla.npz');rng=np.random.default_rng(3)
def lee(a,c=C,w=W,h=H,i=cv2.INTER_CUBIC):  # del plano (10 m) a la rejilla del juego
    mx=((X0+np.arange(w)*c+OX)/PL).astype(np.float32);my=((Z0+np.arange(h)*c+OZ)/PL).astype(np.float32)
    return cv2.remap(a.astype(np.float32),np.broadcast_to(mx,(h,w)).copy(),np.broadcast_to(my[:,None],(h,w)).copy(),i,borderMode=cv2.BORDER_REPLICATE)
def fbm(L,w,h,c,o=4,r=.5):
    t=np.zeros((h,w),np.float32);a=1;s=0
    for k in range(o): t+=a*cv2.resize(rng.normal(size=(int(h*c/L)+4,int(w*c/L)+4)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC);s+=a*a;a*=r;L/=2
    return t/math.sqrt(s)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# ── a 4 m: relieve del plano, con grano, y erosión de barrancos
w4,h4=(W-1)//2+1,(H-1)//2+1;D4=lee(Q['D'],C2,w4,h4)*KM;D4+=fbm(330,w4,h4,C2,4)*26*sm(700,250,np.abs(D4))+fbm(70,w4,h4,C2,4)*7*sm(400,120,np.abs(D4));lago=Q['lake'].astype(np.float32);L4=lee(cv2.GaussianBlur(lago,(0,0),1.6),C2,w4,h4)
isl=lee(cv2.dilate(Q['land'].astype(np.uint8),np.ones((9,9))),C2,w4,h4,cv2.INTER_NEAREST)>0;D4=np.where(isl,D4,np.minimum(D4,-30))
# las islitas no están en D
sat=(Q['land']&(Q['D']<=0)).astype(np.uint8);ds=(cv2.distanceTransform(sat,cv2.DIST_L2,5)-cv2.distanceTransform(1-sat,cv2.DIST_L2,5))*PL;D4=np.maximum(D4,lee(np.maximum(ds,-150),C2,w4,h4)+fbm(60,w4,h4,C2,3)*5)
h=lee(Q['H'],C2,w4,h4)*1.55;land=D4>0;rojo=lee(Q['w_rojo'],C2,w4,h4);llano=np.clip(lee(Q['w_pradera']+Q['w_cienaga']+Q['w_desierto']*.7,C2,w4,h4),0,1)
alto=sm(35,210,h)*(1-rojo*.75);cre=1-np.abs(fbm(420,w4,h4,C2,6,.55));h+=alto*(cre-.35)*62+fbm(180,w4,h4,C2,5)*(2.4+alto*9)*(1-.55*llano);h=np.where(land,np.maximum(h,.6),0).astype(np.float64)
h=np.ascontiguousarray(h);n4=w4*h4;U=np.zeros((h4,w4));E=np.full((h4,w4),1.)-.45*rojo;E*=np.clip(1+.4*fbm(140,w4,h4,C2,3),.3,2);E=np.ascontiguousarray(E,np.float64);A=np.zeros((h4,w4));rec=np.zeros((h4,w4),np.int32);rn=rng.random((h4,w4));l8=np.ascontiguousarray(land.astype(np.uint8))
log('erosión fluvial');ero.run(p(h),p(U),p(E),p(l8),p(rn),p(A),p(rec),w4,h4,ctypes.c_double(C2),8,ctypes.c_double(.0032),ctypes.c_double(60.));h=h.astype(np.float32);del U,E,A,rec,rn
# ── a 2 m
up=lambda a:cv2.resize(a.astype(np.float32),(W*2//2+1-1,H),interpolation=cv2.INTER_CUBIC) if 0 else cv2.warpAffine(a.astype(np.float32),np.float32([[.5,0,0],[0,.5,0]]),(W,H),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE)
Y=up(h);D=up(D4)+fbm(16,W,H,C,2)*1.3;al=sm(20,120,Y);Y+=al*fbm(40,W,H,C,3)*2.4+fbm(60,W,H,C,3)*.35;Y=np.ascontiguousarray(Y,np.float32);ok=np.ascontiguousarray(((D>4)&(Y>1)).astype(np.uint8))
log('gotas');Y*=.5;ero.gotas(p(Y),p(ok),W,H,6000000,F(.9));Y*=2
# estratos del cañón y mesetas del desierto: repisas anchas y cortados, con el borde comido por barrancos
Yb=cv2.GaussianBlur(Y,(0,0),7);rj=up(rojo);des=lee(Q['w_desierto']);k_=np.maximum(sm(.3,.6,rj),sm(.4,.7,des)*sm(40,74,Yb));q=Y+fbm(420,W,H,C,3)*9+fbm(70,W,H,C,4)*2.4;st=31*(1+.0*q);f=q/st-np.floor(q/st);ter=(np.floor(q/st)+.16*f+.84*sm(.66,.93,f))*st+(Y-q)*.55;k_=k_*sm(9,22,Yb)*.93;Y=Y*(1-k_)+ter*k_
rojiza=k_;Y=np.ascontiguousarray(Y,np.float32)
log('laderas');o1=np.ascontiguousarray(ok*(rojiza<.3)).astype(np.uint8);o2=np.ascontiguousarray(ok*(rojiza>=.3)).astype(np.uint8);ero.derrumbe(p(Y),p(o1),W,H,F(C),F(1.45),5);ero.derrumbe(p(Y),p(o2),W,H,F(C),F(3.0),2)
k_=np.clip(rojiza*2,0,1);Y=cv2.GaussianBlur(Y,(0,0),.7)*(1-k_)+Y*k_
# ── costa: playas anchas y calas, con algún acantilado; y el fondo del mar
an=np.clip(38+fbm(420,W,H,C,3)*26,10,90);t=sm(2,1,D/an*2);Y=np.where(D>0,np.minimum(Y,D*.05+.02)*(1-sm(.5,1.6,D/an))+Y*sm(.5,1.6,D/an),0);Y=np.where(D<=0,np.maximum(-19,D*.07-.03*np.minimum(-D,6)),Y)
# ── ríos: del árbol de drenaje del plano, con nivel que solo baja
w0=Q['H'].shape[1];Ar=Q['A']/1e6;R=Q['rec'];lnd=Q['land'];lk=Q['lake'];riv=(Ar>.42)&lnd&~lk;idx=np.flatnonzero(riv);don=np.zeros(Ar.size,np.int32);np.add.at(don,R.flat[idx],1);heads=[i for i in idx if don[i]==0]
def larg(i):
    n=0
    while riv.flat[i] and R.flat[i]!=i: i=R.flat[i];n+=1
    return n
heads.sort(key=lambda i:-larg(i));seen={};rios=[]
at=lambda x,z:Y[np.clip(np.round((z-Z0)/C).astype(int),0,H-1),np.clip(np.round((x-X0)/C).astype(int),0,W-1)]
bajo=cv2.erode(Y,np.ones((7,7)))
for hd in heads:
    c=[];i=hd
    while True:
        c.append(i)
        if i in seen or not riv.flat[i] or R.flat[i]==i: break
        i=R.flat[i]
    while len(c)>1 and math.hypot(c[0]%w0*PL-OX-4920,c[0]//w0*PL-OZ+12836)<1050: c=c[1:]  # ninguno nace en el volcán
    if len(c)<12: continue
    a=np.array([(j%w0*PL-OX,j//w0*PL-OZ) for j in c],float);wd=np.clip(2.4+2.0*np.sqrt(Ar.flat[c]*ESC*ESC),4,19);wd[-1]=wd[-2]
    s0,s1=a[0].copy(),a[-1].copy();a=np.stack([g1(a[:,k],2.6,mode='nearest') for k in(0,1)],1);u=np.linspace(0,len(a)-1,len(a)*3);b=np.stack([np.interp(u,np.arange(len(a)),a[:,k]) for k in(0,1)],1);b+=np.stack([g1(rng.normal(size=len(b)),5)*22,g1(rng.normal(size=len(b)),5)*22],1)*np.minimum(1,np.minimum(np.arange(len(b)),np.arange(len(b))[::-1])/8)[:,None];b[0],b[-1]=s0,s1
    if c[-1] in seen: r_,k_=seen[c[-1]];b[-1]=rios[r_]['p'][k_][:2];fin=rios[r_]['p'][k_][2]
    else: fin=None
    wd=g1(np.interp(u,np.arange(len(a)),wd),6)
    y=np.array([bajo[np.clip(int((q[1]-Z0)/C),0,H-1),np.clip(int((q[0]-X0)/C),0,W-1)] for q in b])-.5;end=.03 if fin is None else fin
    if fin is None and lk.flat[c[-1]]: end=None
    y=np.minimum.accumulate(y);
    if end is not None: y=np.maximum(y,end)
    y=g1(y,7,mode='nearest');y=np.minimum.accumulate(y)
    if fin is not None: y=np.maximum(y,fin);n=min(14,len(y));y[-n:]=np.minimum(y[-n:],np.linspace(y[-n],fin,n))
    rios.append({'p':np.c_[b,y,wd],'lago':lk.flat[c[-1]],'c':c});q=len(rios)-1
    for m,j in enumerate(c[:-1]): seen.setdefault(j,(q,min(len(b)-1,m*3)))
log('ríos',len(rios))
# lagos: cada uno a su nivel
n,lab=cv2.connectedComponents(lk.astype(np.uint8));LG=[];niv=np.full((H,W),-99,np.float32)
ld=lee(cv2.distanceTransform(lk.astype(np.uint8),cv2.DIST_L2,5)-cv2.distanceTransform(1-lk.astype(np.uint8),cv2.DIST_L2,5))*PL+fbm(60,W,H,C,3)*4
LI=lee(cv2.dilate(lab.astype(np.uint8),np.ones((13,13))),i=cv2.INTER_NEAREST).astype(np.uint8)
for k in range(1,n):
    m=(LI==k)&(ld>0);lv=float(np.percentile(Y[m],8));y=lv
    for r in rios:  # los que salen o entran mandan: el lago no puede estar por debajo del que sale
        a=r['p'][0]
        if lab.flat[r['c'][0]]==k or np.hypot(a[0]-(np.argwhere(lab==k)*PL-[OZ,OX])[:,::-1][:,0],a[1]-(np.argwhere(lab==k)*PL-[OZ,OX])[:,::-1][:,1]).min()<50: y=min(y,a[2]) if a[2]>lv-6 else y
    lv=y;z=(LI==k)&(ld>-46);t=sm(-46,-4,ld);orilla=np.maximum(lv+.22+np.maximum(0,-ld)*.03,Y*(1-t)+(lv+.3)*t);Y=np.where(z&(ld<=0),orilla,Y);Y=np.where(m,lv-np.minimum(16,.05+ld*.1),Y);niv[(LI==k)&(ld>-6)]=lv;zz=np.argwhere(m);LG.append({'x':float(X0+zz[:,1].mean()*C),'z':float(Z0+zz[:,0].mean()*C),'nivel':round(lv,2),'r':float(max(np.ptp(zz[:,0]),np.ptp(zz[:,1]))*C/2)})
    for r in rios:
        a=r['p']
        for e in(0,-1):
            g_,h_=int((a[e][1]-Z0)/C),int((a[e][0]-X0)/C)
            if LI[g_,h_]==k and ld[g_,h_]>-30:
                if e==0: a[:,2]=np.minimum(a[:,2],lv)
                else: a[:,2]=np.maximum(a[:,2],lv)
log('lagos',[(l['nivel'],round(l['r'])) for l in LG])
# el volcán: un cono limpio con barrancos y su cráter
xx,zz=np.meshgrid(np.arange(W)*float(C)+X0-4920,np.arange(H)*float(C)+Z0+12836);q=np.hypot(xx,zz)/1.65*(1+fbm(420,W,H,C,3)*.07);an_=np.arctan2(zz,xx);bar=np.abs(np.sin(an_*9.5+fbm(180,W,H,C,3)*1.4))**.7
con=np.where(q>62,372*np.exp(-(q-62)/185)-bar*np.clip((q-62)/90,0,1)*np.exp(-(q-62)/190)*26,372-np.clip(62-q,0,46)*2.1);t=sm(560,300,q);Y=np.where(q<560,np.maximum(Y*(1-t)+(14+Y*.15)*t,con*sm(560,430,q)+Y*(1-sm(560,430,q))),Y)
del xx,zz,an_,bar,con
# ── el valle de siempre e Iron Bay, tal cual
f=gzip.open(sys.argv[2]).read();n=struct.unpack('<I',f[:4])[0];cab=json.loads(f[4:4+n]);o=4+n;ow,oh=3105,1521;N=ow*oh;b=np.frombuffer(f,np.uint8)
def plano(k): return b[o+k*N:o+(k+1)*N].reshape(oh,ow)
z=plano(0).astype(np.int64)<<8|plano(1);vieja=((np.cumsum(np.cumsum(np.where(z&1,~(z>>1),z>>1),0),1)&65535)/240-24).astype(np.float32)
j0,i0=(-520-Z0)//C,(-760-X0)//C;j1,i1=(200-Z0)//C,(1240-X0)//C;vj,vi=(-520+2830)//2,(-760+3908)//2;hh,ww=j1-j0,i1-i0;V=vieja[vj:vj+hh*2:2,vi:vi+ww*2:2]
gx,gz=np.meshgrid(-760+C*np.arange(ww),-520+C*np.arange(hh));a=np.hypot(gx,gz)-200;t=np.clip((gx-235)/150,0,1);e=np.hypot(gx-235-150*t,gz+20)-178;k=np.maximum(70-np.abs(a-e),0)/70;bd=np.minimum(a,e)-k*k*17.5
cd=np.hypot(np.maximum(np.abs(gx-775)-190,0),np.maximum(np.abs(gz-0)-150,0))-10;mk=np.minimum(bd-45,cd);mk=np.where(gz>95,np.minimum(mk,np.maximum(np.abs(gx-300)-640,0)),mk);mk=mk+fbm(90,W,H,C,3)[j0:j1,i0:i1]*16*sm(20,70,mk);t=sm(125,0,mk)
Y[j0:j1,i0:i1]=Y[j0:j1,i0:i1]*(1-t)+V*t
prot=np.zeros((H,W),np.uint8);prot[j0:j1,i0:i1]=(mk<30)
log('valle cosido')
# ── corredores: ríos, caminos y vías
def corr(P,reach,D_=None):
    D_=np.full((H,W),999,np.float32) if D_ is None else D_;V=np.zeros((H,W),np.float32);B_=np.zeros((H,W),np.float32)
    for q in P: q=np.ascontiguousarray(q,np.float32);ero.corredor(p(q),len(q),p(D_),p(V),p(B_),W,H,F(X0),F(Z0),F(C),F(reach))
    return D_,V,B_
d,v,bw=corr([r['p'] for r in rios],60);z=(d<60)&(D>-8)&(niv<-90)&(prot==0);cau=v-np.clip(.7+bw*.12,1.0,2.6)*np.clip(1-(d/bw)**2,0,1)
g=(1.15*rj*(1-0)+.5);rib=np.minimum(Y,v+.3+np.maximum(0,d-bw)*g);rib=np.maximum(rib,np.where(d<bw+10,v+.22,-99));t=sm(60,38,d);Y=np.where(z,np.where(d<bw,cau,rib*t+Y*(1-t)),Y);m=(d<bw+5)&(D>-8)&(prot==0);niv=np.where(m&(niv<-90),v,niv);rd=d;rb=bw
log('cauces')
def perfil(P,s,tope):  # rasante suave con pendiente limitada
    P=np.asarray(P)*KM-[OX,OZ];L=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))];n=max(3,int(L[-1]/6));u=np.linspace(0,L[-1],n);a=np.stack([np.interp(u,L,P[:,k]) for k in(0,1)],1);y=np.maximum(at(a[:,0],a[:,1]),.6);nv=np.array([niv[np.clip(int((q[1]-Z0)/C),0,H-1),np.clip(int((q[0]-X0)/C),0,W-1)] for q in a]);y=np.where(nv>-90,np.maximum(y,nv+(3.4 if tope<.05 else 1.6)),y);y=g1(y,s/6,mode='nearest')
    for _ in range(3):
        y=np.minimum.reduce([y+0,np.r_[y[0],y[:-1]+tope*6*1.0]]) if 0 else y
        for i in range(1,n): y[i]=min(y[i],y[i-1]+tope*6)
        for i in range(n-2,-1,-1): y[i]=min(y[i],y[i+1]+tope*6)
    return np.c_[a,g1(y,3,mode='nearest'),np.zeros(n)]
# explanadas de los sitios
PAD=[]
for nm,x,yk,k in SITIOS:
    if nm in('Iron Bay',): continue
    x,zz=x*KM-OX,yk*KM-OZ;r=[0,130,62,42,24,18,30][k];i,j=int((x-X0)/C),int((zz-Z0)/C);R_=int(r*1.9/C);a_=slice(max(0,j-R_),j+R_+1),slice(max(0,i-R_),i+R_+1);S=Y[a_];yy,xx=np.mgrid[a_[0],a_[1]];dd=np.hypot(xx-i,yy-j)*C;y=float(max(1.6,np.median(S[dd<r*.6])))
    G_=cv2.GaussianBlur(S,(0,0),r*.7/C);obj=y+np.clip(G_-y,-3,3)*.35;t=sm(r*1.8,r*.85,dd)*(niv[a_]<-90)*sm(0,14,rd[a_]-rb[a_]-3);Y[a_]=S*(1-t)+np.maximum(obj,1.2)*t;PAD.append({'name':nm,'x':round(x),'z':round(zz),'y':round(y,2),'r':r,'k':k})
vias=[perfil(q,150,.035) for q in json.load(open('vias.json'))];cam=[perfil(q,26,.24) for q in json.load(open('caminos.json'))]
libre=(prot==0)&(niv<-90)&(D>2)
dv=np.full((H,W),99,np.float32)  # las vías las excavará cada tramo al construirse: de momento, campo virgen
dc,vc,_=corr(cam,34);z=(dc<34)&libre&(dv>5.5);s=np.maximum(0,dc-3.2);t=sm(34,22,dc);Y=np.where(z,np.clip(Y,vc-s*.6,vc+s*.9)*t+Y*(1-t),Y)
trail=(255*np.clip(1-sm(1.1,3.0,dc),0,1)*(D>2)*(prot==0)).astype(np.uint8);riel=np.minimum(255,dv*8).astype(np.uint8)
log('trazados')
# ── biomas a 8 m: árido, frío, otoño(+)/ciénaga(−), secuoya(+)/pradera(−)
w8,h8=(W-1)//4+1,(H-1)//4+1;B=lambda k:lee(Q['w_'+k],C4,w8,h8);nz=fbm(220,w8,h8,C4,3)*.07;q=lambda a:sm(.34,.66,a+nz)
ari=np.maximum(q(B('desierto')),q(B('rojo')));bio=np.stack([ari,q(B('nieve')),.5+.5*q(B('otono'))-.5*q(B('cienaga')),.5+.5*q(B('secuoya')+B('secuoya2')*.9)-.5*q(B('pradera'))],-1);rojo8=q(B('rojo'))
# el valle no cambia de color
gx,gz=np.meshgrid(X0+C4*np.arange(w8),Z0+C4*np.arange(h8));t=sm(520,300,np.maximum(np.abs(gx-300)-520,0)+np.maximum(np.abs(gz+20)-160,0)+260)[...,None];bio=bio*(1-t)+np.array([0,0,.5,.5])*t
bio=np.round(np.clip(bio,0,1)*255).astype(np.uint8)
# ── distancia a la costa a 4 m, con la tierra que ha quedado
mar=((Y<.0)&(D<30)&(niv<-90)).astype(np.uint8);n,la,stt,_=cv2.connectedComponentsWithStats(mar);mar=(la==la[2,2]).astype(np.uint8);m4=mar[::2,::2];co=(cv2.distanceTransform(1-m4,cv2.DIST_L2,5)-cv2.distanceTransform(m4,cv2.DIST_L2,5))*C2;co-=np.sign(co)*C2/2
ab=np.abs(co);c8=np.clip(np.sign(co)*np.where(ab<16,ab*4,64+(ab-16)*.5676),-127,127).round().astype(np.int8)
# nivel de ríos y lagos a 4 m, en cuartos de decímetro (0 = no hay)
n4=niv[::2,::2];ag=np.where(n4>-90,np.clip(np.round((n4+2)*40),1,65535),0).astype(np.uint16)
Y=np.clip(Y,-19,1000);q=np.round((Y+24)*60).astype(np.int64)
d2=q.copy();d2[:,1:]-=q[:,:-1];d2[1:]-=q[:-1];d2[1:,1:]+=q[:-1,:-1];zz=np.where(d2<0,~(d2<<1),d2<<1).astype(np.uint16)
f2=lambda a:[[round(float(x),1) for x in r] for r in a]
cab={'grid':[X0,Z0,C,W,H],'paso':60,'rios':[f2(np.c_[r['p'][:,:2],r['p'][:,2],r['p'][:,3]]) for r in rios],'lagos':LG,'sitios':PAD,'vias':[f2(v[:,:3]) for v in vias],'caminos':[f2(v[:,:3]) for v in cam]}
js=json.dumps(cab,separators=(',',':'),ensure_ascii=False).encode();js+=b' '*((-len(js))%4)
out=gzip.compress(struct.pack('<I',len(js))+js+(zz>>8).astype(np.uint8).tobytes()+(zz&255).astype(np.uint8).tobytes()+trail.tobytes()+riel.tobytes()+c8.tobytes()+(ag>>8).astype(np.uint8).tobytes()+(ag&255).astype(np.uint8).tobytes()+bio.tobytes(),9);open(sys.argv[3],'wb').write(out)
log('escrito %.1f MB'%(len(out)/1e6),'cumbre %.0f m'%Y.max());np.savez('final.npz',Y=Y.astype(np.float32),niv=niv.astype(np.float32),D=D.astype(np.float32),bio=bio,dc=dc,dv=dv)
