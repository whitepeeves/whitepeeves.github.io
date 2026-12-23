# monta el atlas 4x2 (512 px por árbol) de color y normales; rellena los huecos para que los mips no saquen bordes oscuros
import numpy as np,cv2
from scipy import ndimage as nd
S=512; C=np.zeros((2*S,4*S,4),'f4'); N=np.zeros((2*S,4*S,3),'f4')
for i,k in enumerate(['oak','birch','cherry','pine']):
    for v in (0,1):
        c=np.load(f'imp-{k}-{v}-color.npy').copy(); n=np.load(f'imp-{k}-{v}-normal.npy').copy(); a=(c[...,3]>.01).astype('f4')
        if a.mean()>.98: a=(n[...,:3].sum(-1)>.05).astype('f4')
        w=a.reshape(S,2,S,2).sum((1,3)); f=lambda q:(q*a[...,None]).reshape(S,2,S,2,-1).sum((1,3))/np.maximum(w,1e-6)[...,None]
        col,nor,al=f(c[...,:3]),f(n[...,:3]),w/4
        ix=nd.distance_transform_edt(al<=0,return_distances=False,return_indices=True); col=col[ix[0],ix[1]]; nor=nor[ix[0],ix[1]]
        far=nd.distance_transform_edt(al<=0)[...,None]; mean=(col*al[...,None]).sum((0,1))/al.sum(); t=np.clip(far/40,0,1); col=col*(1-t)+mean*t
        print(k,v,'cobertura',al.mean().round(3),'media',mean.round(3))
        y=(1-v)*S  # filas de abajo arriba (flipY)
        C[y:y+S,i*S:(i+1)*S,:3]=col; C[y:y+S,i*S:(i+1)*S,3]=al; N[y:y+S,i*S:(i+1)*S]=nor
flip=FLIP
srgb=lambda x:np.where(x<=.0031308,x*12.92,1.055*np.maximum(x,1e-8)**(1/2.4)-.055)
C[...,:3]=srgb(np.clip(C[...,:3],0,1)); 
if flip: C=np.concatenate([C[:S][::-1],C[S:][::-1]]); N=np.concatenate([N[:S][::-1],N[S:][::-1]])
c8=(np.clip(C,0,1)*255+.5).astype('u1'); n8=(np.clip(N,0,1)*255+.5).astype('u1')
from PIL import Image
out='/home/claude/whitepeeves.github.io/world/public/tex/'
Image.fromarray(c8).save(out+'treeline.webp',quality=88,exact=True,method=6); Image.fromarray(n8).save(out+'treeline_n.webp',quality=86,method=6)
im=np.concatenate([c8[...,:3]*(c8[...,3:]/255.)+np.array([200,180,170])*(1-c8[...,3:]/255.),n8]).astype('u1'); Image.fromarray(im).resize((1024,1024)).save('/tmp/s/atlas.jpg')
