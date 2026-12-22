"""Texturas PBR de la estación y el tren. Usa las funciones de texgen.py.
   python3 texgen_rail.py [nombres]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texgen import *

# ───────────────────────── Estación y tren ─────────────────────────
def save_metal(name, albedo, height, rough, metal, nstrength):
    """Como save(), pero con canal metálico (B) en el mapa _mr."""
    save(name, albedo, height, rough, nstrength)
    mr = np.stack([np.ones_like(rough), np.clip(rough, 0, 1), np.clip(metal, 0, 1)], -1)
    Image.fromarray((mr * 255).astype(np.uint8)).resize((N // 2, N // 2), Image.LANCZOS).save(f'{OUT}/{name}_mr.jpg', quality=90)

def norm01(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)

def brick():
    """Ladrillo macizo hecho a mano: 4 x 12 piezas por baldosa (0,96 m), cantos irregulares y junta de cal."""
    rows, cols = 12, 4
    bh, bw = N / rows, N / cols
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    wx = (fbm(N, 3.2, 401) - .5) * 9; wy = (fbm(N, 3.2, 402) - .5) * 9
    Y = (yy + wy) % N; row = (Y // bh).astype(int) % rows
    X = (xx + wx + (row % 2) * bw / 2) % N; col = (X // bw).astype(int) % cols
    lx = X % bw; ly = Y % bh
    rng = np.random.default_rng(403)
    tone = rng.random((rows, cols))[row, col].astype(np.float32); lift = rng.random((rows, cols))[row, col].astype(np.float32)
    hue = rng.random((rows, cols))[row, col].astype(np.float32)
    ex = np.minimum(lx, bw - lx); ey = np.minimum(ly, bh - ly)
    r = 9.0; qx = np.clip(r + 5 - ex, 0, None); qy = np.clip(r + 5 - ey, 0, None)
    d = r - np.sqrt(qx ** 2 + qy ** 2) + (fbm(N, 2.2, 404) - .5) * 7
    ev = smoothstep(-1.0, 6.0, d)
    grain = fbm(N, 1.4, 405); mid = fbm(N, 2.6, 406); pits = smoothstep(0.7, 0.82, fbm(N, 1.7, 407))
    t = 0.12 + 0.62 * tone + 0.34 * (mid - .5) + 0.16 * (grain - .5)
    alb = ramp(t, [(0, '#5d2a20'), (.3, '#84402c'), (.6, '#a35a3e'), (.85, '#b87552'), (1, '#c99470')])
    alb = alb * (1 - 0.14 * (hue > .82)[..., None]) * (1 - .3 * pits)[..., None]
    m = hexrgb('#a89d89') * (0.72 + 0.5 * fbm(N, 1.6, 408))[..., None]
    soot = smoothstep(.5, .85, fbm(N, 3.2, 409))[..., None] * .22
    alb = (alb * ev[..., None] + m * (1 - ev)[..., None]) * (1 - soot)
    h = ev * (0.62 + 0.16 * lift) + (1 - ev) * 0.14 * grain + 0.09 * mid + 0.035 * grain - 0.1 * pits * ev
    save('rail_brick', alb, ndimage.gaussian_filter(h, .7, mode='wrap'), 0.86 + 0.1 * grain, nstrength=5)

def limestone():
    """Caliza labrada, sin juntas (cada sillar o losa es geometría): grano, poros, marcas de cincel."""
    big = fbm(N, 3.4, 411); mid = fbm(N, 2.4, 412); fine = fbm(N, 1.2, 413)
    chis = fbm(N, 1.9, 414, stretch=(1, 7))
    pores = smoothstep(.72, .84, fbm(N, 1.9, 415))
    t = .5 + .75 * (big - .5) + .3 * (mid - .5) + .16 * (fine - .5) - .3 * pores
    alb = ramp(t, [(0, '#6d6555'), (.35, '#978d79'), (.65, '#b7ad97'), (1, '#d2c9b4')])
    lichen = smoothstep(.62, .78, fbm(N, 2.7, 416))[..., None] * .3
    alb = alb * (1 - lichen) + np.array([.42, .43, .3], np.float32) * lichen
    h = .35 * mid + .16 * chis + .05 * fine - .22 * pores
    save('limestone', alb, h, .84 + .12 * fine, nstrength=4)

def teja():
    """Barro cocido de teja árabe: manchas de cocción, chorretones y liquen."""
    big = fbm(N, 3.0, 421); mid = fbm(N, 2.3, 422); fine = fbm(N, 1.2, 423); run = fbm(N, 2.2, 424, stretch=(1, 9))
    t = .5 + 1.05 * (big - .5) + .3 * (mid - .5) + .25 * (run - .5) + .1 * (fine - .5)
    alb = ramp(t, [(0, '#5b2f22'), (.25, '#8a4830'), (.5, '#ad6342'), (.75, '#c58358'), (1, '#d9a77b')])
    dark = smoothstep(.56, .8, fbm(N, 2.6, 425))[..., None] * .5
    alb = alb * (1 - dark) + np.array([.17, .15, .13], np.float32) * dark
    li = smoothstep(.64, .74, fbm(N, 2.2, 426))[..., None] * .55
    alb = alb * (1 - li) + np.array([.55, .55, .38], np.float32) * li
    save('teja', alb, .3 * mid + .1 * run + .06 * fine + .12 * li[..., 0], .85 + .1 * fine, nstrength=4)

def wood(name='wood', painted=False, seed=431):
    """Madera sin juntas, veta a lo largo de V. painted=True: gris claro casi blanco, para teñir con el color del material."""
    warp = fbm(N, 3.6, seed); grain = fbm(N, 2.0, seed + 1, stretch=(1, 22)); fine = fbm(N, 1.3, seed + 2, stretch=(1, 30))
    x = np.arange(N)[None, :] / N
    rings = .5 + .5 * np.sin((x * 11 + warp * 5 + grain * .8) * 2 * np.pi)
    if painted:
        chips = smoothstep(.74, .8, fbm(N, 2.0, seed + 3, stretch=(1, 4)))
        dirt = fbm(N, 2.8, seed + 4)
        v = .93 - .12 * (1 - grain) - .1 * dirt
        alb = np.stack([v, v * .99, v * .965], -1) * (1 - .45 * chips)[..., None]
        save(name, alb, .22 * grain + .08 * rings + .06 * fine - .12 * chips, .5 + .18 * dirt + .25 * chips, nstrength=3)
        return
    t = .46 + .5 * (grain - .5) + .2 * (rings - .5) + .22 * (fine - .5) + .25 * (warp - .5)
    alb = ramp(t, [(0, '#3f2614'), (.35, '#7a5232'), (.65, '#a87a4e'), (1, '#cfa574')])
    save(name, alb, .3 * grain + .12 * rings + .12 * fine, .62 + .25 * fine, nstrength=3)

def paint():
    """Chapa pintada, casi blanca para teñir: ondulación leve, hollín suave y roces."""
    big = fbm(N, 3.4, 451); mid = fbm(N, 2.4, 452); fine = fbm(N, 1.1, 453); run = fbm(N, 2.6, 454, stretch=(1, 12))
    v = .97 - .1 * smoothstep(.4, .95, big) - .1 * run - .04 * fine
    alb = np.stack([v, v * .985, v * .96], -1)
    save('paint', alb, .22 * big + .035 * mid, .3 + .26 * mid + .12 * run, nstrength=1.6)

def steel():
    """Metal desnudo (metal = 1), casi blanco para teñir: acero, latón o cobre."""
    big = fbm(N, 3.0, 461); mid = fbm(N, 2.0, 462); br = fbm(N, 1.3, 463, stretch=(1, 26))
    v = .95 - .13 * smoothstep(.4, .95, big) - .1 * mid
    alb = np.stack([v, v * .98, v * .95], -1)
    save_metal('steel', alb, .12 * mid + .05 * br, .2 + .3 * mid + .16 * br, np.ones((N, N), np.float32), 1.6)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = {'rail_brick': brick, 'limestone': limestone, 'teja': teja, 'wood': wood, 'paintwood': lambda: wood('paintwood', True, 441), 'paint': paint, 'steel': steel}
    for k, f in jobs.items():
        if len(sys.argv) == 1 or k in sys.argv: f()
