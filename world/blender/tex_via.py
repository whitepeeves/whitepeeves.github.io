"""Texturas de la vía, la nave y los coches: escaneos CC0 de Poly Haven → public/tex/m/st_*.
   python3 fetch_ph.py tex rocks_ground_01 rough_wood rust_coarse_01 rusty_metal_05 corrugated_iron_03 gravel_stones dirty_concrete"""
import cv2, numpy as np, os
HERE = os.path.dirname(os.path.abspath(__file__)); PH = os.environ.get('PH', '/home/claude/ph/tex'); OUT = os.path.join(HERE, '..', 'public', 'tex', 'm')
def rd(p, g=False): return cv2.imread(f'{PH}/{p}.jpg', 0 if g else 1).astype(np.float32) / 255
def save(name, a, n, r, size=1024, qa=82):
    for k, x, s, q in (('a', a, size, qa), ('n', n, size, 80), ('r', r, 512, 75)): cv2.imwrite(f'{OUT}/st_{name}_{k}.webp', np.clip(cv2.resize(x, (s, s), interpolation=cv2.INTER_AREA) * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, q])
lum = lambda a: a @ np.array([.114, .587, .299], np.float32)
src = lambda n: (rd(n + '_diff'), rd(n + '_nor'), rd(n + '_rough', 1), rd(n + '_ao', 1))
H = lambda h: np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32) / 255
# balasto: granito gris con polvo pardo de freno; se oscurece en los huecos
a, n, r, o = src('rocks_ground_01'); L = lum(a); d = np.clip((L / L.mean() - .55) * .8 + .3, .04, 1.1)[..., None]; save('ballast', d * (H('#8d857b') * .75 + a / (L[..., None] + .02) * .16) * (.3 + .7 * o)[..., None], n, np.clip(r * .5 + .5, 0, 1), qa=78)
# traviesa creosotada, con grietas hondas
a, n, r, o = src('rough_wood'); L = lum(a); d = np.clip(L / L.mean(), 0, 1.7)[..., None]; save('sleeper', H('#5f5248') * d ** 1.25 * (.25 + .75 * o)[..., None] + H('#8a7d6c') * np.clip(d - 1.05, 0, 1) * .6, n, np.clip(r * .4 + .6, 0, 1))
a, n, r, o = src('rust_coarse_01'); L = lum(a); save('rust', a * .8 * np.float32([.8, .92, 1.0]) * (.5 + .5 * o)[..., None], n, np.clip(r * .5 + .5, 0, 1), 512)
a, n, r, o = src('corrugated_iron_03'); q = rd('rusty_metal_05_diff'); m = np.clip((q[..., 2] - q[..., 0]) * 2.6 - .35, 0, .8)[..., None]; L = lum(a); d = np.clip(L / L.mean(), .4, 1.6)[..., None]; save('chapa', (H('#8f979a') * d * .9) * (1 - m) + q * 1.0 * m, n, np.clip(.42 + m[..., 0] * .5, 0, 1))
a, n, r, o = src('dirty_concrete'); L = lum(a)[..., None]; save('cemento', (a * .4 + L * .6) * 1.05 * (.6 + .4 * o)[..., None], n, np.clip(r * .5 + .45, 0, 1))
a, n, r, o = src('gravel_stones'); L = lum(a); save('carbon', np.clip(a * .55, 0, 1), n, np.clip(r * .6, .1, 1), 512)
