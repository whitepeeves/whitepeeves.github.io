"""La mina por dentro: el volumen excavado como campo de distancias, con el relieve de la roca escaneada, sacado a malla con marching cubes.
python3 cueva.py <rock_disp.jpg> <salida.npz> <carpeta models>
Ejes del juego: la boca está en z = 0 y mira a +z; el suelo en y = 0. Deja mina.bin (el campo cada 15 cm, un byte por punto, en gzip: el juego lo
excava y saca la malla en vivo, ver world/Excavar.js) y mina.json (medidas y vetas). La malla fina de aquí solo se usa en la boca."""
import sys, json, numpy as np
from scipy import ndimage as nd
from skimage import measure
from PIL import Image
disp, OUT, JS = sys.argv[1:4]; S = .11
x = np.arange(-10.5, 10.6, S); y = np.arange(-.45, 7.4, S); z = np.arange(-26.2, 2.4, S); X, Y, Z = np.meshgrid(x, y, z, indexing='ij'); X, Y, Z = (a.astype('f4') for a in (X, Y, Z))
rng = np.random.default_rng(1899)
def fbm(scale, octaves=3, seed=0):           # ruido suave en el volumen; scale en metros
    out = np.zeros(X.shape, 'f4'); amp = 1
    for o in range(octaves):
        c = scale/2**o; n = [int(a[-1]-a[0])/c for a in (x, y, z)]; g = np.random.default_rng(seed*31+o).standard_normal([int(k)+4 for k in n]).astype('f4')
        co = [np.linspace(1, k+1, len(a)) for k, a in zip(n, (x, y, z))]
        for ax, q in enumerate(co): g = nd.zoom(g, 1, order=1) if False else g
        out += amp*nd.map_coordinates(g, np.meshgrid(*co, indexing='ij'), order=3, mode='nearest').astype('f4'); amp *= .5
    return out/1.6
D = np.asarray(Image.open(disp).convert('L').resize((1024, 1024)), 'f4')/255; D = nd.gaussian_filter(D, 1.2, mode='wrap'); D = (D-D.mean())/D.std()
def tile(u, v, k): return nd.map_coordinates(D, [((v*k) % 1)*1024, ((u*k) % 1)*1024], order=1, mode='wrap').astype('f4')
smin = lambda a, b, k: np.minimum(a, b)-np.maximum(k-np.abs(a-b), 0)**2/(4*k)
def gallery(p0, p1, half, spring):           # pasillo de paredes rectas y techo en arco, de p0 a p1 en planta
    d = np.array(p1, 'f4')-np.array(p0, 'f4'); L = np.hypot(*d); d /= L; a, b = X-p0[0], Z-p0[1]; s = a*d[0]+b*d[1]; t = np.abs(-a*d[1]+b*d[0]); h = np.clip(Y-spring, 0, None)*1.45
    return np.maximum(np.hypot(t, h)-half, np.abs(s-L/2)-L/2)
def dome(c, r): q = np.sqrt(((X-c[0])/r[0])**2+((Y-c[1])/r[1])**2+((Z-c[2])/r[2])**2); return (q-1)*min(r)*.92
cave = gallery((0, 2.6), (0, -15.5), 1.62, 1.6)
cave = smin(cave, dome((3.1, .9, -18.6), (5.5, 4.1, 5.2)), 1.1)
cave = smin(cave, dome((6.4, .7, -15.2), (3.2, 2.7, 2.9)), .9)
cave = smin(cave, gallery((0, -20), (-8.2, -21.6), 1.45, 1.35), .8)
big = fbm(2.6, 3, 1); cave += big*.17
# relieve de la piedra según la cara
g = np.gradient(cave, S); l = np.sqrt(sum(a*a for a in g))+1e-6; w = [np.abs(a/l)**3 for a in g]; ws = sum(w); k = .34
rel = (w[0]*tile(Z, Y, k)+w[1]*tile(X, Z, k)+w[2]*tile(X, Y, k))/ws; cave += rel*.085*np.clip((Y-.05)/.35, 0, 1)
# la ladera de fuera: el mismo perfil que excava el juego (bocaminas.js), abultado junto a la boca para tapar el corte
hill = np.where(Z >= 0, Y, np.where(Z > -2, (Y+Z*2.6)*.36, (Y-5.2)*.36+0*Z))
wild = fbm(1.9, 4, 5); ragged = fbm(2.4, 3, 9); puff = np.clip((6.9-np.abs(X)+ragged*.9)/3.4, 0, 1); puff = puff*puff*(3-2*puff)
face = (Y+(Z-.62)*2.6)*.36; lump = np.maximum(face+.95*(1-puff)+wild*.17+tile(X, Y, .22)*.075, Y-5.15-.3*ragged+np.clip(-Z-1.5, 0, None)*.6+(1-puff)*.9); hill = np.minimum(hill, lump); hill = np.maximum(hill, -1)
floor = Y-.012*big-.02*np.clip(tile(X, Z, .5), -1, 1.5)-.006
rock = np.minimum(np.maximum(hill, -cave), floor)          # < 0 dentro de la piedra
v, f, n, _ = measure.marching_cubes(rock, 0, spacing=(S, S, S), gradient_direction='ascent'); v += [x[0], y[0], z[0]]
at = lambda F, p: nd.map_coordinates(F, [(p[:, 0]-x[0])/S, (p[:, 1]-y[0])/S, (p[:, 2]-z[0])/S], order=1, mode='nearest')
c = v[f].mean(1); inside = at(cave, c) < .35; brow = (np.abs(c[:, 0]) < 7) & (c[:, 2] > -2.9) & (c[:, 1] > .05) & (c[:, 1] < 7.2) & (at(hill, c) < .25); edge = (c[:, 0] < x[0]+.3) | (c[:, 0] > x[-1]-.3) | (c[:, 2] < z[0]+.3) | (c[:, 1] > y[-1]-.2) | (c[:, 1] < y[0]+.15)
keep = ((inside & (c[:, 2] < .75)) | brow) & ~edge
base = np.where(c[:, 2] >= 0, c[:, 1], np.where(c[:, 2] > -2, c[:, 1]+c[:, 2]*2.6, c[:, 1]-5.2)); keep &= inside | (base > -.1) | (np.abs(c[:, 0]) < 2.4); f = f[keep]; u, inv = np.unique(f, return_inverse=True); v = v[u]; f = inv.reshape(-1, 3)
# trozos sueltos fuera
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
e = np.concatenate([f[:, :2], f[:, 1:]]); _, cc = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v))), False); m = cc == np.bincount(cc).argmax(); f = f[m[f[:, 0]]]; u, inv = np.unique(f, return_inverse=True); v = v[u]; f = inv.reshape(-1, 3)
nn = np.stack([at(a, v) for a in np.gradient(rock, S)], 1); nn /= np.linalg.norm(nn, axis=1)[:, None]+1e-6
# sombra de rincón: cuánto hueco hay por delante de cada punto
ao = np.ones(len(v))
for d in (.12, .3, .6, 1.1, 1.8): ao -= np.clip(d-at(rock, v+nn*d), 0, None)/d*[.12, .3, .6, 1.1, 1.8].index(d).__class__(1)*.17
ao = np.clip(ao, .12, 1)
# vetas: planos inclinados de cuarzo con oro en las paredes de la sala, del recodo y del fondo de la galería ciega
air = np.maximum(cave, -hill*0-9); vetas = []; vein = np.zeros(len(v))
for i, (o, ang) in enumerate([((3.1, -18.6), .35), ((3.1, -18.6), 2.75), ((3.1, -18.6), 3.7), ((6.2, -15.4), 1.35), ((-6.6, -21.3), -1.7), ((-4.4, -20.9), 3.05)]):
    d = np.array([np.sin(ang), 0, np.cos(ang)]); t = 0.; 
    while at(cave, np.array([[o[0]+d[0]*t, 1.15, o[1]+d[2]*t]]))[0] < 0 and t < 9: t += .04
    p = np.array([o[0]+d[0]*t, 1.15, o[1]+d[2]*t]); g = np.array([nd.map_coordinates(a, [[(p[0]-x[0])/S], [(p[1]-y[0])/S], [(p[2]-z[0])/S]], order=1)[0] for a in np.gradient(nd.gaussian_filter(cave, 5), S)]); g[1] = 0; g /= np.linalg.norm(g); 
    tilt = rng.uniform(.5, 1.0)*(1 if i % 2 else -1); side = np.array([g[2], 0, -g[0]]); q = v-p; band = np.abs(q[:, 1]*np.cos(tilt)+(q@side)*np.sin(tilt)+at(big, v)*.16)
    m = np.clip((.34-band)/.24, 0, 1)*np.clip((1.9-np.linalg.norm(q, axis=1))/.7, 0, 1); vein = np.maximum(vein, m*(at(cave, v) > -.4)); vetas.append(dict(x=round(float(p[0]), 2), z=round(float(p[2]), 2), rot=round(float(np.arctan2(g[0], g[2])), 3)))
np.savez(OUT, v=v.astype('f4'), f=f, vein=vein, ao=ao)
# por dónde se anda: distancia a la pared a la altura del cuerpo, cada 20 cm, y altura del techo
c = .2; gx = np.arange(-10.4, 10.4, c); gz = np.arange(-26, 2, c); GX, GZ = np.meshgrid(gx, gz); free = np.ones(GX.shape, bool)
for h in (.35, .8, 1.3, 1.7): free &= at(cave, np.stack([GX.ravel(), np.full(GX.size, h), GZ.ravel()], 1)).reshape(GX.shape) < -.02
top = np.zeros(GX.shape)
for h in np.arange(.3, 6, .1): a = at(cave, np.stack([GX.ravel(), np.full(GX.size, h), GZ.ravel()], 1)).reshape(GX.shape) < 0; top = np.where(a, h, top)
for px, pz in [(s*1.32, q) for s in (-1, 1) for q in (-.2, -2.9, -5.6, -8.3, -11, -13.6)]+[(1.2, -20.6), (5.0, -20.4), (4.7, -16.6)]: free &= np.hypot(GX-px, GZ-pz) > .17
free |= (GZ > .3) & (np.abs(GX) < 1.3); free &= ~((np.abs(GX) > 1.18) & (GZ > -14)&(GX<2.4)&(GX>-2.4)&(GZ>-13.8))
d = (nd.distance_transform_edt(free)-.5*(free))*c-(nd.distance_transform_edt(~free)-.5*(~free))*c
import gzip, os
s2 = .15; ax = [np.arange(-10.5, 10.51, s2), np.arange(-.15, 7.2, s2), np.arange(-26.1, 2.11, s2)]; Q = np.stack([a.ravel() for a in np.meshgrid(*ax, indexing='ij')], 1); F = at(cave, Q)
F = np.maximum(F, np.where(Q[:, 1] < .0, 1, -9)*.0-9) if False else F
shape = [len(a) for a in ax]; open(f'{JS}/mina.bin', 'wb').write(gzip.compress(np.clip(F*100, -127, 127).round().astype('i1').tobytes(), 9))
json.dump(dict(cell=s2, x0=-10.5, y0=-.15, z0=-26.1, n=shape, vetas=vetas), open(f'{JS}/mina.json', 'w'), separators=(',', ':'))
np.savez(OUT, v=v.astype('f4'), f=f, vein=vein, ao=ao, hueco=at(cave, v), dist=d, info=np.array([-10.4, -26, c]))
print(len(v), len(f), vetas, shape, os.path.getsize(f'{JS}/mina.bin')//1000, 'KB')
