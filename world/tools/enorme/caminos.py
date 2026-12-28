# Caminos entre los sitios (árbol mínimo y algún atajo), buscados sobre el relieve del plano. Escribe caminos.json.
import numpy as np,json,math,cv2
from PIL import Image,ImageDraw,ImageFont
from skimage.graph import MCP_Geometric
from scipy.ndimage import distance_transform_edt as edt,gaussian_filter as G,gaussian_filter1d as g1
from sitios import P
Z=np.load('isla.npz');H,land,lake,A,rec=Z['H'],Z['land'],Z['lake'],Z['A'],Z['rec'];h,w=H.shape;vias=[np.array(v) for v in json.load(open('vias.json'))]
base=Image.open('base.png').convert('RGB')
FB='/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf';FS='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';FG='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';F=lambda s,f=FB:ImageFont.truetype(f,s)
river=(A/1e6>.42)&land&~lake;wd=np.clip(1+2.3*np.sqrt(A/1e6),2,11)*1.6   # metros de medio ancho aprox.
dw=edt(land&~lake)*10
gy,gx=np.gradient(G(H,1.5),10);sl=np.hypot(gx,gy)
cost=np.where(land&~lake,1+(sl*8)**2+river*6,400.);cost=cost+np.clip(1-dw/60,0,1)*3
D={p[0]:p for p in P};ic=lambda x,y:(min(h-1,int(y*100)),min(w-1,int(x*100)))
# caminos: árbol mínimo más atajos
N=[p for p in P];C=np.zeros((len(N),len(N)));tr={}
for i,p in enumerate(N):
    M=MCP_Geometric(cost);cc,_=M.find_costs([ic(p[1],p[2])])
    for j,q in enumerate(N):
        C[i,j]=cc[ic(q[1],q[2])]
        if j>i and math.hypot(p[1]-q[1],p[2]-q[2])<3.4: tr[i,j]=M.traceback(ic(q[1],q[2]))
ed=[];inn={0}
while len(inn)<len(N):
    a,b=min(((i,j) for i in inn for j in range(len(N)) if j not in inn),key=lambda e:C[e]);inn.add(b);ed.append((min(a,b),max(a,b)))
def gdist(a,b):
    import heapq;g={}
    for i,j in ed:g.setdefault(i,[]).append(j);g.setdefault(j,[]).append(i)
    q=[(0,a)];s={}
    while q:
        d,i=heapq.heappop(q)
        if i in s:continue
        s[i]=d
        if i==b:return d
        for j in g.get(i,[]):heapq.heappush(q,(d+C[i,j],j))
for (i,j) in sorted(tr,key=lambda e:C[e]):
    if (i,j) not in ed and N[i][3] in(0,1,2) and N[j][3] in(0,1,2) and gdist(i,j)>1.9*C[i,j]: ed.append((i,j))
roads=[]
for i,j in ed:
    t=tr.get((i,j))
    if t is None: M=MCP_Geometric(cost);M.find_costs([ic(N[i][1],N[i][2])]);t=M.traceback(ic(N[j][1],N[j][2]))
    t=np.array(t,float)[:,::-1]/100;t=np.stack([g1(t[:,k],4,mode='nearest') for k in(0,1)],1);t[0]=N[i][1:3];t[-1]=N[j][1:3];roads.append(t)
json.dump([r.tolist() for r in roads],open('caminos.json','w'))
print('caminos km',sum(np.hypot(*np.diff(r,axis=0).T).sum() for r in roads),len(roads))
