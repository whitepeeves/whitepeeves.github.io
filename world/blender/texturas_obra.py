"""Texturas de la obra pública, a partir de escaneos CC0 (2K): python3 texturas_obra.py <poly haven/tex> <ambientCG> <salida tex/m>
De cada suelo salen _a (color, con algo de oclusión), _n (normal) y _p (R oclusión · G aspereza · B relieve); de los demás, _a, _n y _r."""
import sys
import numpy as np
from PIL import Image, ImageFilter
PH, CG, OUT = sys.argv[1:4]
op = lambda f, m, s: np.asarray(Image.open(f).convert(m).resize((s, s), Image.LANCZOS), 'f4')/255
sv = lambda a, f, q: Image.fromarray((np.clip(a, 0, 1)*255+.5).astype('u1')).save(f, quality=q, method=6)
def level(h):  # el relieve, de 0 a 1 entre la junta más honda y la cara más alta
    lo, hi = np.percentile(h, 1), np.percentile(h, 99); return np.clip((h-lo)/(hi-lo), 0, 1)
def suelo(name, d, n, ao, r, h, tint=(1, 1, 1), sat=1, gain=1, size=2048):
    c = op(d, 'RGB', size); o = op(ao, 'L', size); g = c.mean(2, keepdims=True); c = (g+(c-g)*sat)*np.array(tint)*gain*(.55+.45*o[..., None]); sv(c, f'{OUT}/{name}_a.webp', 86); sv(op(n, 'RGB', size), f'{OUT}/{name}_n.webp', 88)
    q = size//2; sv(np.dstack([op(ao, 'L', q), op(r, 'L', q), level(op(h, 'L', q))]), f'{OUT}/{name}_p.webp', 90)
def pieza(name, d, n, r, tint=(1, 1, 1), sat=1, gain=1, size=1024):
    c = op(d, 'RGB', size); g = c.mean(2, keepdims=True); sv((g+(c-g)*sat)*np.array(tint)*gain, f'{OUT}/{name}_a.webp', 86); sv(op(n, 'RGB', size), f'{OUT}/{name}_n.webp', 86); sv(op(r, 'L', size), f'{OUT}/{name}_r.webp', 84)
P = lambda n: [f'{PH}/{n}_{k}.jpg' for k in ('diff', 'nor', 'ao', 'rough', 'disp')]
C = lambda n: [f'{CG}/{n}/{n}_2K-JPG_{k}.jpg' for k in ('Color', 'NormalGL', 'AmbientOcclusion', 'Roughness', 'Displacement')]
suelo('ob_empedrado', *P('cobblestone_floor_08'), sat=.85, gain=.92)
suelo('ob_adoquin', *P('cobblestone_square'), sat=.8, gain=1.05)
suelo('ob_macadan', *C('Gravel040'), tint=(1.1, 1.04, .95), sat=.9, gain=1.12)
suelo('ob_quemado', *P('burned_ground_01'), sat=.55, gain=.7, size=1024)
suelo('ob_serrin', *P('wood_chips'), tint=(1.5, 1.32, 1.0), sat=.75, gain=1.35, size=1024)
w = C('Wood095'); pieza('ob_aserrada', w[0], w[1], w[3], tint=(1, .97, .9), sat=.92, gain=.96)
m = C('Metal046B'); pieza('ob_forja', m[0], m[1], m[3], gain=1.25)
# granito a pico: el grano del granito pulido sobre el relieve de una roca partida. Y caliza de cantera, la misma roca más cálida
g = op(C('Granite005B')[0], 'RGB', 1024); b = op(P('rock_boulder_dry')[0], 'RGB', 1024); l = b.mean(2, keepdims=True); y = g.mean(2, keepdims=True); m = g.mean()
c = (m+(y+(g-y)*.3-m)*1.15)*np.array([1, .985, .95])*(.45+.55*l/l.mean()); sv(c*.8, f'{OUT}/ob_granito_a.webp', 88); sv(b*np.array([1.08, 1, .87])*.98, f'{OUT}/ob_caliza_a.webp', 87)
for n in ('granito', 'caliza'): sv(op(P('rock_boulder_dry')[1], 'RGB', 1024), f'{OUT}/ob_{n}_n.webp', 88); sv(op(P('rock_boulder_dry')[3], 'L', 1024), f'{OUT}/ob_{n}_r.webp', 84)
