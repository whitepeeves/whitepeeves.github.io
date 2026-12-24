"""Texturas de la mina a partir de los escaneos de Poly Haven y ambientCG (CC0): python3 tex_mina.py <carpeta tex> <carpeta oro> <salida m/>"""
import sys, cv2, numpy as np
T, G, O = sys.argv[1:4]
def w(n, a, q): cv2.imwrite(f'{O}/{n}.webp', np.clip(a, 0, 255).astype('u1'), [cv2.IMWRITE_WEBP_QUALITY, q])
def rd(p, s): return cv2.resize(cv2.imread(p), (s, s), interpolation=cv2.INTER_AREA).astype('f4')
def sat(a, k, m): g = a@np.array([.11, .59, .3], 'f4'); return (g[..., None]+(a-g[..., None])*k)*np.array(m, 'f4')
a = rd(f'{T}/rock_face_03_diff.jpg', 1024); ao = rd(f'{T}/rock_face_03_ao.jpg', 1024)/255 if __import__('os').path.exists(f'{T}/rock_face_03_ao.jpg') else 1
w('mina_a', sat(a*(.45+.55*ao), .62, (1.03, 1.0, .98)), 84); w('mina_n', rd(f'{T}/rock_face_03_nor.jpg', 1024), 86); w('mina_r', rd(f'{T}/rock_face_03_rough.jpg', 512), 75)
b = rd(f'{T}/rocks_ground_09_diff.jpg', 1024); w('mina_suelo_a', sat(b, .8, (.92, .95, 1.0)), 82); w('mina_suelo_n', rd(f'{T}/rocks_ground_09_nor.jpg', 1024), 84); w('mina_suelo_r', rd(f'{T}/rocks_ground_09_rough.jpg', 512), 75)
c = rd(f'{T}/gray_rocks_diff.jpg', 1024); w('escombro_a', sat(c, .7, (.95, .97, 1.0)), 82); w('escombro_n', rd(f'{T}/gray_rocks_nor.jpg', 1024), 84); w('escombro_r', rd(f'{T}/gray_rocks_rough.jpg', 512), 75)
