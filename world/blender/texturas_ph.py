# Texturas de Poly Haven (CC0) para las superficies que antes eran recoloreadas de un mismo escaneo.
#   python3 texturas_ph.py [nombre…]
# De cada escaneo se toman el color, el relieve y la aspereza. El color se lleva al tono que ya tenía esa superficie en el juego, sin sus manchas
# grandes: las piezas (tejas, tablas, sillares) cogen cada una un trozo, y una mancha que las cruza parece camuflaje.
import json, os, subprocess, sys
import numpy as np, cv2
OUT = os.path.join(os.path.dirname(__file__), '../public/tex/m/'); SRC = '/tmp/ph/src/'
# nombre: (escaneo, lado, tono al que se lleva, cuánto se aplana, contraste)
T = {
 'slate': ('rock_face_03', 1024, '#565d66', .85, .8), 'rooftile': ('rock_08', 1024, '#a4563a', .85, .7),
 'stone': ('worn_rock_natural_01', 1024, '#8b8a82', .75, .9), 'stone_chimney': ('rock_pitted_mossy', 1024, '#8d7c69', .7, .8),
 'plaster': ('grey_plaster_02', 1024, '#d6c8a8', .92, .5), 'plaster_cream': ('white_plaster_02', 1024, '#dccdaa', .6, .9), 'plaster_ochre': ('yellow_plaster', 1024, '#c79a57', .5, 1), 'plaster_white': ('white_plaster_02', 1024, '#dcd6c9', .5, .9),
}
def baja(n):
    f = json.loads(subprocess.run(['curl', '-s', '-m', '40', 'https://api.polyhaven.com/files/' + n], capture_output=True).stdout); out = []
    for k in ('Diffuse', 'nor_gl', 'Rough'):
        p = SRC + n + '_' + k + '.jpg'
        if not os.path.exists(p): subprocess.run(['curl', '-s', '-m', '90', '-o', p, f[k]['2k']['jpg']['url']], check=True)
        out.append(cv2.imread(p))
    return out
if __name__ == '__main__':
    os.makedirs(SRC, exist_ok=True)
    for name in sys.argv[1:] or T:
        scan, S, tono, plano, con = T[name]; a, n, r = [cv2.resize(i, (S, S), interpolation=cv2.INTER_AREA) for i in baja(scan)]
        lab = cv2.cvtColor(a, cv2.COLOR_BGR2LAB).astype(np.float32); big = cv2.GaussianBlur(np.tile(lab, (3, 3, 1)), (0, 0), S / 14)[S:2 * S, S:2 * S]; m = lab.mean((0, 1)); lab -= (big - m) * plano
        t = cv2.cvtColor(np.uint8([[[int(tono[i:i + 2], 16) for i in (5, 3, 1)]]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32); d = (lab - m) * con; d[..., 1:] *= .7
        a = cv2.cvtColor(np.clip(t + d, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)
        cv2.imwrite(OUT + name + '_a.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(OUT + name + '_n.webp', n, [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(OUT + name + '_r.webp', r, [cv2.IMWRITE_WEBP_QUALITY, 80]); print(name, scan)
