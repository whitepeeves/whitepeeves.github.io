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


# ───────────────────────── Pintura de locomotora con uso (colores absolutos, no se tiñen) ─────────────────────────
def mix(a, b, m): return a * (1 - m[..., None]) + b * m[..., None]
def flat(h): return np.broadcast_to(hexrgb(h), (N, N, 3)).astype(np.float32)
def runs(seed, k=30, lo=.6, hi=.86, beta=1.7):
    """Chorretones: ruido muy alargado en vertical (V), con zonas donde aparecen y desaparecen."""
    return smoothstep(lo, hi, fbm(N, beta, seed, stretch=(1, k))) * smoothstep(.32, .68, fbm(N, 2.8, seed + 1, stretch=(1, 2.5)))
def chips(seed, lo=.76, hi=.79):
    """Desconchones de borde vivo + halo de óxido alrededor y hacia abajo."""
    n = fbm(N, 1.75, seed); c = smoothstep(lo, hi, n) * smoothstep(.45, .6, fbm(N, 3.0, seed + 1)); h = ndimage.gaussian_filter(c, (16, 4), mode='wrap')
    return c, np.clip(h / (h.max() + 1e-6) * 1.6, 0, 1)

def loco_black():
    """Negro de caldera: esmalte viejo, hollín mate, película de polvo, regueros de agua y puntos de óxido."""
    big = fbm(N, 3.2, 501); mid = fbm(N, 2.2, 502); fine = fbm(N, 1.2, 503)
    alb = ramp(.5 + .9 * (big - .5) + .3 * (mid - .5), [(0, '#1b1b1d'), (.5, '#262627'), (1, '#343332')])
    dust = smoothstep(.42, .9, fbm(N, 2.7, 504, stretch=(1, 2))) * (.55 + .45 * fine); alb = mix(alb, flat('#6d6457'), .34 * dust)
    wet = runs(505, 34); alb = mix(alb, flat('#131313'), .6 * wet); lime = runs(507, 40, .7, .9); alb = mix(alb, flat('#8f897c'), .3 * lime)
    c, halo = chips(509); alb = mix(alb, flat('#5a331c'), .42 * halo * (.5 + .5 * mid)); alb = mix(alb, ramp(fine, [(0, '#4b2714'), (1, '#8d5327')]), .9 * c)
    h = .3 * big + .05 * mid + .02 * fine - .14 * c + .03 * lime
    save('loco_black', alb, h, .34 + .3 * dust + .16 * mid + .25 * c + .2 * lime - .14 * wet, nstrength=2.6)

def loco_grime():
    """Bajos y mecanismos: grasa negra con polvo pegado, óxido y polvo de freno."""
    big = fbm(N, 2.8, 521); mid = fbm(N, 1.9, 522); fine = fbm(N, 1.1, 523)
    alb = ramp(.45 + .9 * (big - .5) + .5 * (mid - .5), [(0, '#15130f'), (.35, '#2b2620'), (.65, '#4a4033'), (1, '#75664f')])
    rust = smoothstep(.55, .75, fbm(N, 2.1, 524)); alb = mix(alb, ramp(.5 * mid + .5 * fine, [(0, '#3f2011'), (.5, '#6b3b1d'), (1, '#96602f')]), .72 * rust)
    oil = smoothstep(.56, .7, fbm(N, 2.6, 526, stretch=(1, 3))); alb = mix(alb, flat('#0e0d0c'), .75 * oil)
    save('loco_grime', alb, .25 * big + .22 * mid + .1 * fine + .06 * rust - .1 * oil, .84 + .12 * rust - .3 * oil + .1 * (fine - .5), nstrength=2.6)

def loco_red():
    """Rojo de topera: descolorido, con regueros de hollín, desconchones hasta la imprimación y la chapa."""
    big = fbm(N, 3.1, 541); mid = fbm(N, 2.1, 542); fine = fbm(N, 1.2, 543)
    alb = ramp(.5 + .8 * (big - .5) + .3 * (mid - .5), [(0, '#7d1a12'), (.5, '#a82a1c'), (1, '#bf4430')])
    d = smoothstep(.45, .85, fbm(N, 2.6, 544, stretch=(1, 3))); alb = mix(alb, flat('#33241d'), .42 * d); w = runs(545, 30, .58, .84); alb = mix(alb, flat('#1d1512'), .55 * w)
    c, halo = chips(547, .73, .755); alb = mix(alb, flat('#6a3a20'), .4 * halo); alb = mix(alb, ramp(fine, [(0, '#2a1a12'), (1, '#7a4726')]), .95 * c)
    save('loco_red', alb, .2 * big + .05 * mid - .2 * c, .42 + .28 * d + .15 * mid + .25 * c, nstrength=2.6)

def loco_steel():
    """Bielas y herrajes: acero bruñido (metal) con película de aceite sucio y manchas de óxido (no metal)."""
    big = fbm(N, 2.8, 561); mid = fbm(N, 1.9, 562); br = fbm(N, 1.3, 563, stretch=(1, 30))
    rust = smoothstep(.6, .74, fbm(N, 2.0, 564)) * (.5 + .5 * mid); oil = smoothstep(.5, .75, fbm(N, 2.5, 565))
    v = .86 - .16 * mid - .08 * br; alb = np.stack([v, v * .985, v * .955], -1)
    alb = mix(alb, flat('#6a5c48'), .5 * oil); alb = mix(alb, ramp(mid, [(0, '#5a3018'), (1, '#a2683a')]), .7 * rust)
    save_metal('loco_steel', alb, .1 * mid + .04 * br + .05 * rust, .26 + .2 * mid + .14 * br + .5 * rust + .16 * oil, 1 - .85 * rust - .12 * oil, 2.2)

# ───────────────────────── Atlas de suciedad (calcas con alfa, 4 x 2 celdas) ─────────────────────────
def decals():
    """0 óxido chorreado · 1 cal/agua · 2 hollín · 3 grasa · 4 salpicadura de barro · 5 musgo · 6 óxido en placa · 7 hojas secas"""
    S = 512; rng = np.random.default_rng(600); yy, xx = (np.mgrid[0:S, 0:S] + .5) / S; atlas = np.zeros((2 * S, 4 * S, 4), np.float32)
    nz = lambda b, s, st=(1, 1): norm01(fbm(S, b, s, stretch=st))
    edge = smoothstep(0, .09, np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)))
    def streaks(n, seed, wmax):
        r = np.random.default_rng(seed); a = np.zeros((S, S), np.float32); wob = (nz(3, seed) - .5) * .05
        for _ in range(n):
            x = r.uniform(.1, .9); w = r.uniform(.15, 1) ** 2 * wmax + .003; L = r.uniform(.25, .92); y0 = r.uniform(.02, .1)
            t = np.clip((yy - y0) / L, 0, 1); a = np.maximum(a, np.exp(-((xx - x + wob) / (w * (1 + .5 * t))) ** 2) * (1 - t) ** 1.2 * smoothstep(0, .02, yy - y0) * r.uniform(.45, 1))
        return a
    blob = lambda s, r=.42: smoothstep(r, .12, np.hypot(xx - .5, yy - .5) + (nz(2.6, s) - .5) * .34)
    def put(i, rgb, a): atlas[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S] = np.concatenate([np.clip(rgb, 0, 1), np.clip(a, 0, 1)[..., None]], -1)
    n1, n2 = nz(1.8, 601), nz(1.2, 602)
    put(0, ramp(.6 * n1 + .4 * n2, [(0, '#2e170c'), (.5, '#55301a'), (1, '#8a5a34')]), edge * streaks(22, 603, .02) * (.25 + .75 * n1) * (.5 + .5 * n2))
    put(1, ramp(n1, [(0, '#8d877b'), (1, '#d2ccbd')]), edge * streaks(30, 604, .022) * (.45 + .5 * n2) * .8)
    put(2, ramp(n1, [(0, '#0b0a09'), (1, '#1d1a17')]), edge * blob(605, .5) * (.7 + .3 * n2) * .86)
    put(3, ramp(n1, [(0, '#0c0a08'), (1, '#2a2118')]), edge * np.clip(blob(606, .36) * 1.3 + .8 * smoothstep(.74, .8, nz(1.7, 607)) * blob(608, .5), 0, 1) * .8)
    m = smoothstep(.05, .95, yy + (nz(2.2, 609) - .5) * .5) ** 1.6; sp = smoothstep(.76, .82, nz(1.5, 610)) * smoothstep(.1, .7, yy)
    put(4, ramp(n1, [(0, '#4b3c29'), (1, '#8a7452')]), smoothstep(0, .06, np.minimum(xx, 1 - xx)) * smoothstep(1, .985, yy) * np.clip(m * (.5 + .5 * n1) + .7 * sp, 0, 1) * .85)
    mo = smoothstep(.45, .62, nz(2.1, 611)); put(5, ramp(.5 * n1 + .5 * n2, [(0, '#23291a'), (.5, '#434a2a'), (1, '#77774c')]), edge * mo * blob(612, .5) * .92)
    put(6, ramp(.5 * n1 + .5 * n2, [(0, '#2f180d'), (.5, '#5f381f'), (1, '#946238')]), edge * smoothstep(.42, .66, nz(1.9, 613)) * blob(614, .48) * .9)
    im = Image.new('RGBA', (S, S), (70, 48, 24, 0)); d = ImageDraw.Draw(im)
    for _ in range(46):
        x, y = rng.uniform(.1, .9, 2) * S; L = rng.uniform(16, 32); a = rng.uniform(0, 6.28); w = L * rng.uniform(.3, .48); t = np.linspace(0, 1, 12); hw = np.sin(np.pi * t) ** .8 * w / 2 * (1 + .22 * np.sin(t * 26)); c, s_ = np.cos(a), np.sin(a)
        p = [(x + (q - .5) * L * c - h * s_, y + (q - .5) * L * s_ + h * c) for q, h in list(zip(t, hw)) + list(zip(t[::-1], -hw[::-1]))]
        col = (np.array([[134, 84, 34], [160, 112, 46], [98, 58, 26], [120, 96, 44]])[rng.integers(4)] * rng.uniform(.7, 1.1)).astype(int); d.polygon(p, fill=(*map(int, col), 255)); d.line([(x - L * .5 * c, y - L * .5 * s_), (x + L * .55 * c, y + L * .55 * s_)], fill=(66, 42, 20, 255), width=2)
    lf = np.asarray(im).astype(np.float32) / 255; put(7, lf[..., :3], lf[..., 3])
    # el color se extiende bajo lo transparente: sin halos al filtrar
    a = atlas[..., 3:]; rgb = atlas[..., :3]; b = ndimage.gaussian_filter(rgb * a, (6, 6, 0)) / (ndimage.gaussian_filter(a, (6, 6, 0)) + 1e-3); rgb = np.where(a > .02, rgb, np.where(ndimage.gaussian_filter(a, (6, 6, 0)) > 1e-3, b, rgb))
    Image.fromarray((np.concatenate([np.clip(rgb, 0, 1), a], -1) * 255).astype(np.uint8), 'RGBA').save(f'{OUT}/rail_decals.png'); print('ok rail_decals', flush=True)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    jobs = {'rail_brick': brick, 'limestone': limestone, 'teja': teja, 'wood': wood, 'paintwood': lambda: wood('paintwood', True, 441), 'paint': paint, 'steel': steel,
            'loco_black': loco_black, 'loco_grime': loco_grime, 'loco_red': loco_red, 'loco_steel': loco_steel, 'rail_decals': decals}
    for k, f in jobs.items():
        if len(sys.argv) == 1 or k in sys.argv: f()
