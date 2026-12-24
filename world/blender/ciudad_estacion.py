# Segunda parte de build_ciudad.py (se ejecuta desde él, con sus mismas funciones): la gran estación, su nave, los andenes y la pasarela.
# Origen de «estacion»: centro del edificio, con el piso a la altura de los andenes. El de las demás: el centro de las vías (z = −20,2 en el mundo).
FA = .56
@pieza
def estacion(K, D=11.5):
    M, X = 'ladrillo_rojo#e6c8b4', 'plaster_white#f2e6cc'; fr = 'madera#2f4f42'; W1 = 24; WC = 20; vuelta = lambda l: [O(-o['u'], o['y'], o['w'], o['h'], o['r']) for o in l]
    # alas: cantina a un lado y sala de espera al otro
    for q in (-1, 1):
        with K.at(q * 22, 0, 0):
            xs = (-9.6, -6.6, -3.4, 3.4, 6.6, 9.6); pu = O(0, FA, 1.5, 3.1, .6); lo = [O(x, FA + .75, 1.7, 2.7, .7) for x in xs]; al = [O(x, 5.6, 1.3, 1.9, .5) for x in (*xs[:3], 0, *xs[3:])]; ab = vuelta(lo); lat = [O(x, 1.5, 1.3, 2.4, .5) for x in (-3, 0, 3)]; lat2 = [O(x, 5.6, 1.2, 1.9, .5) for x in (-3, 0, 3)]
            caja(K, W1, D, 0, 4.9, M, [pu] + lo, ab, lat if q < 0 else [], lat if q > 0 else [], T=.3); caja(K, W1, D, 4.9, 8.4, M, al, vuelta(al), lat2 if q < 0 else [], lat2 if q > 0 else [], T=.3)
            for o, c in ((lo, 'f'), (ab, 'b')): ventanas(K, o, D, cara=c, mat=X, b=.2, rows=3, fr=fr)
            for c in 'fb': ventanas(K, al, D, cara=c, mat=X, b=.16, rows=2, fr=fr)
            for o in (lat, lat2): ventanas(K, o, D, W=W1, cara='l' if q < 0 else 'r', mat=X, b=.16, rows=3, fr=fr)
            for ry in (0, PI):
                with K.at(0, 0, D / 2 if not ry else -D / 2, ry=ry):
                    for u0, u1 in (((-W1 / 2, -.95), (.95, W1 / 2)) if not ry else ((-W1 / 2, W1 / 2),)): K.box((u0 + u1) / 2, .5, .06, u1 - u0, 1.0, .16, 'sillar', bevel=.02); K.box((u0 + u1) / 2, 1.04, .08, u1 - u0, .1, .22, X, bevel=.015)
                    for x in (-W1 / 2 + .35, -8.1, -5.0, 5.0, 8.1, W1 / 2 - .35): K.box(x, 4.7, .06, .5, 7.4, .16, X, bevel=.015)
                    moldura(K, W1, 4.75, 0, mat=X, perfil=((.1, .12), (.2, .1))); dentellon(K, W1, 8.2, 0, mat=X, paso=.3); moldura(K, W1, 8.3, 0, mat=X, perfil=((.16, .12), (.34, .14), (.46, .08)))
            with K.at(0, 0, D / 2):
                for h in (-1, 1):
                    for x in (.06, .69): K.box(h * x, FA + 1.2, -.08, .12, 2.36, .06, fr, bevel=0)
                    for y, t in ((.12, .22), (.95, .14), (2.3, .12)): K.box(h * .375, FA + y, -.08, .6, t, .06, fr, bevel=0)
                    K.box(h * .375, FA + .55, -.08, .56, .7, .03, fr, bevel=0); K.box(h * .375, FA + 1.62, -.08, .56, 1.26, .012, 'vidrio', bevel=0); K.box(h * .1, FA + 1.1, -.01, .035, .34, .035, 'st_brass', bevel=0)
                marco(K, O(0, FA + 2.42, 1.5, .66, .58), fr=fr, cols=3, rows=1, z=-.08); cerco(K, pu, mat=X, b=.24, d=.1, repisa=False)
                for i in range(4): K.box(0, .07 + i * .14, .25 + (3 - i) * .17, 2.6, .14, .5 + (3 - i) * .34, 'sillar', bevel=.012)
                K.box(0, 4.28, .13, 6.4, .62, .08, 'madera#1f3d33', bevel=.02)
                with K.at(0, 4.28, .18): K.text('CANTINA' if q < 0 else 'SALA DE ESPERA', .42, .03, 'st_brass', width=5.8)
            mansarda(K, W1, D, 8.6, h=3.0, mete=1.3, lados=(q < 0, q > 0), medianera=M)
            for x in (-8, -4, 0, 4, 8): buhardilla(K, x, 8.72, D / 2 - .34, w=1.2, h=1.6, mat=X)
            for x in (-6, 6): chimenea(K, x, 11.2, -1, 2.2, w=.8, d=1.2, mat=M)
    # vestíbulo central: tres arcos a la calle y tres al andén, con un gran ventanal encima
    arc = [O(x, 0, 3.6, 6.0 + FA, 1.8) for x in (-5.6, 0, 5.6)]; H = 13.2; gr = O(0, 8.3, 11.5, 3.9, 3.4); F = D / 2 + .5
    for ry in (0, PI):
        with K.at(0, 0, F if not ry else -F, ry=ry):
            P0 = [(-WC / 2, 0)]
            for o in arc: P0 += [(o['u'] - o['w'] / 2, 0)] + contorno(o, n=16)[2:][::-1] + [(o['u'] + o['w'] / 2, 0)]
            K.prism(P0 + [(WC / 2, 0), (WC / 2, H), (-WC / 2, H)], .9, M, holes=[contorno(gr, n=24)], z0=-.9)
            for o in arc: cerco(K, o, mat=X, b=.42, d=.14, repisa=False)
            marco(K, gr, fr=fr, cols=12, rows=3, z=-.3, grueso=.12); cerco(K, gr, mat=X, b=.45, d=.12)
            for x in (-WC / 2 + .5, -2.8, 2.8, WC / 2 - .5):
                K.box(x, 1.06, .22, .95, 2.12, .5, 'sillar', bevel=.02); K.lathe([(.38, 0), (.4, .08), (.33, .16), (.34, .3), (.27, 5.2), (.31, 5.25), (.3, 5.35), (.42, 5.8), (.42, 5.9)], X, 20, at=(x, 2.12, .24)); K.box(x, 8.05, .22, .95, .16, .6, X, bevel=.02); K.box(x, 10.6, .12, .8, 5.0, .3, X, bevel=.02)
            moldura(K, WC, 7.72, 0, mat=X, perfil=((.3, .16), (.46, .14))); dentellon(K, WC, 12.95, 0, mat=X, paso=.36, s=(.18, .2, .2)); moldura(K, WC, 13.1, 0, mat=X, perfil=((.24, .16), (.5, .18), (.68, .1)))
            K.box(0, 14.3, -.3, WC, 1.8, .6, M, bevel=.02); K.box(0, 15.25, -.3, WC + .2, .16, .8, X, bevel=.03); K.prism([(-5, 15.3), (5, 15.3), (3.6, 16.6), (0, 17.6), (-3.6, 16.6)], .5, M, z0=-.55, bevel=.03); K.box(0, 14.3, .04, 12, 1.2, .1, X, bevel=.02)
            with K.at(0, 14.3, .1): K.text('ESTACIÓN DE IRON BAY', .85, .05, 'st_brass#8a6a3a', width=11)
            K.cyl(0, 16.3, 0, .72, .12, 'loza', 'Z', 28); K.ring(0, 16.3, .05, .76, .08, X, 'Z', 28, 8)
    for q in (-1, 1):
        with K.at(q * WC / 2, 0, 0, ry=q * PI / 2): pano(K, 2 * F - 1.8, 0, H + 2, [], M, T=.5); moldura(K, 2 * F, 13.1, 0, mat=X, perfil=((.24, .16), (.5, .18), (.68, .1)))
        with K.at(q * (WC / 2 - .5), 0, 0, ry=-q * PI / 2):                          # por dentro: zócalo de azulejo, enlucido, pilastras y friso
            K.box(0, FA + .8, .03, 2 * F - 1.8, 1.6, .06, 'azulejo#cfe0d2', bevel=0); K.box(0, FA + 1.64, .06, 2 * F - 1.8, .1, .12, X, bevel=.01); K.box(0, 6.9, .012, 2 * F - 1.8, 9.4, .024, 'plaster_cream', bevel=0)
            for x in (-4.6, -1.6, 1.6, 4.6): K.box(x, 6.4, .08, .5, 11.6, .14, X, bevel=.015)
            moldura(K, 2 * F - 1.8, 11.6, .02, mat=X, perfil=((.1, .12), (.24, .14), (.34, .1)))
    K.box(0, 13.3, 0, WC - .9, .1, 2 * F - 1.2, 'chapa#7e8a90', bevel=0)
    K.box(0, FA - .3, 0, WC - .9, .6, 2 * F - .3, 'baldosa', bevel=0); K.box(0, 12.2, 0, WC - .9, .16, D - .2, 'madera#c9a878', bevel=0)
    for i in range(6): K.box(-7.9 + i * 3.16, 12.0, 0, .28, .34, D - .4, 'madera#a07a4e', bevel=.02)
    for z in (-4, -1.3, 1.3, 4): K.box(0, 12.04, z, WC - 1, .26, .22, 'madera#a07a4e', bevel=.02)
    for i in range(4): K.box(0, .07 + i * .14, F + .1 + (3 - i) * .17, WC - .4, .14, .5 + (3 - i) * .34, 'sillar', bevel=.012)
    # taquillas y tablón de salidas
    with K.at(-WC / 2 + .62, FA, 0, ry=PI / 2):
        w = 'madera#6a4428'
        for x in (-3.1, 0, 3.1):
            K.box(x, .55, .3, 2.7, 1.1, .6, w, bevel=.02); K.box(x, 1.13, .42, 2.8, .06, .95, 'marmol', bevel=.012); K.box(x, .55, .62, 2.2, .7, .03, w, bevel=.02)
            for u in (-1.3, 1.3): K.box(x + u, 1.75, .45, .12, 1.2, .12, w, bevel=.01)
            for i in range(17):
                if abs(i - 8) > 2: K.box(x - 1.15 + i * 2.3 / 16, 1.72, .45, .018, 1.1, .018, 'st_brass', bevel=0)
            for y in (1.6, 2.28): K.box(x, y, .45, 2.4, .035, .03, 'st_brass', bevel=0)
            K.box(x, 2.5, .42, 2.8, .4, .2, w, bevel=.02)
            with K.at(x, 2.5, .53): K.text('BILLETES' if x else 'TAQUILLA', .22, .015, 'st_brass', width=2.2)
        K.box(0, 2.76, .36, 9.4, .14, .5, w, bevel=.03)
    with K.at(WC / 2 - .62, FA, 0, ry=-PI / 2):
        K.box(0, 3.1, .06, 6.0, 2.9, .12, 'madera#5a3a22', bevel=.03); K.box(0, 2.95, .13, 5.6, 2.3, .02, 'pizarra#5a5a58', bevel=0)
        with K.at(0, 4.3, .14): K.text('SALIDAS', .26, .02, 'st_brass')
        for i, l in enumerate(('Vía 1    Isla     Seagull Beach, Golden Wheat, Old Harbor', 'Vía 1    Isla     White Hollow, Cinder Point, Blue Cove', 'Vía 2    Valle    Tumbleweed, Dust Devil, Eagle Meadow', 'Vía 3    Valle    Broken Wheel, Rancho Bravo, Coyote Junction', 'Plaza    Tranvía circular, cada minuto y medio')):
            with K.at(0, 3.78 - i * .4, .145): K.text(l, .17, .006, 'canvas#f0e8d4', width=5.3)
    # torre del reloj
    with K.at(-WC / 2 - 2.6, 0, D / 2 - 2.2):
        a = 4.8; K.box(0, 12.6, 0, a, 25.2, a, M, bevel=.03); K.box(0, .6, 0, a + .3, 1.2, a + .3, 'sillar', bevel=.03)
        for y in (4.8, 8.4, 13.4, 19.2, 24.9): K.box(0, y, 0, a + .5, .26, a + .5, X, bevel=.05)
        for i in range(4):
            with K.at(0, 0, 0, ry=i * PI / 2):
                with K.at(0, 0, a / 2):
                    cadenas(K, a, 1.3, 24.7, mat=X, b=.5, h=.4)
                    if i != 1:
                        for y in (9.6, 15): o = O(0, y, 1.0, 2.6, .5); marco(K, o, z=.03, rows=3, fr=fr); cerco(K, o, mat=X, b=.18)
                    K.cyl(0, 22.1, .1, 1.75, .16, 'loza', 'Z', 36); K.ring(0, 22.1, .16, 1.82, .16, X, 'Z', 36, 8)
                    for j in range(12): K.box(1.42 * sin(j * PI / 6), 22.1 + 1.42 * cos(j * PI / 6), .19, .09, .3, .02, IR, rot=(0, 0, -j * PI / 6), bevel=0)
                K.box(0, 28.75, 1.85, 3.2, .4, .6, X, bevel=.03); balaustrada(K, 3.1, 25.6, 1.95, mat=X, h=.8)
        K.box(0, 25.4, 0, a + 1.1, .4, a + 1.1, X, bevel=.08)
        for x in (-1, 1):
            for z in (-1, 1): K.box(x * 1.85, 27.2, z * 1.85, .7, 3.4, .7, X, bevel=.03)
        K.lathe([(.05, 1.5), (.14, 1.45), (.3, 1.2), (.36, .7), (.5, .15), (.62, 0), (.56, 0), (.42, .2), (.28, .8)][::-1], 'st_brass', 20, at=(0, 26.7, 0)); K.box(0, 28.35, 0, 3.6, .16, .16, 'beam', bevel=.01)
        K.box(0, 29.1, 0, a + .7, .3, a + .7, X, bevel=.06); K.lathe([(3.55, 0), (2.4, 1.0), (1.5, 3.2), (.5, 6.2), (.12, 7.2), (.06, 9.4), (0, 9.4)], 'pizarra', 4, at=(0, 29.25, 0), rot=(0, PI / 4, 0), crease=20); K.ball(0, 37.2, 0, .22, 'st_brass', 12, 7)
@pieza
def nave(K):
    """Cubierta de hierro y cristal sobre las tres vías: 34 m de luz y 88 de largo"""
    g = 'iron#5d7f72'; A, BB, Y0, L = 17.2, 9.4, 6.0, 88; nf = 9; ar = lambda t, o=0: ((A + o) * cos(t), Y0 + (BB + o) * sin(t))
    for f in range(nf):
        X = -L / 2 + f * L / (nf - 1)
        with K.at(X, 0, 0, ry=PI / 2):
            N = 28; out = [(*ar(PI * i / N), 0) for i in range(N + 1)]; inn = [(*ar(PI * i / N, -.85), 0) for i in range(N + 1)]
            K.tube(out, .1, g, 6); K.tube(inn, .075, g, 6)
            for i in range(N): K.tube([out[i] if i % 2 else inn[i], inn[i + 1] if i % 2 else out[i + 1]], .03, g, 4); K.tube([out[i], inn[i]], .026, g, 4)
            K.tube([(-A + .9, Y0 + .1, 0), (0, Y0 + 1.7, 0), (A - .9, Y0 + .1, 0)], .028, g, 5)
            for x in (-10, -5, 0, 5, 10): K.tube([(x, Y0 + .1 + 1.6 * (1 - abs(x) / A), 0), (x, Y0 + (BB - .85) * math.sqrt(max(0, 1 - (x / (A - .85)) ** 2)), 0)], .018, g, 4)
        for q in (-1, 1):
            z = q * A; K.box(X, .5, z, .9, 1.0, .9, 'sillar', bevel=.03); K.lathe([(.32, 0), (.34, .1), (.24, .25), (.22, .8), (.18, .95), (.165, 4.2), (.24, 4.3), (.2, 4.42), (.36, 4.8), (.36, 4.95)], g, 16, at=(X, 1.0, z)); K.box(X, 6.0, z, .55, .16, .55, g, bevel=.02)
            for s in (-1, 1):
                if abs(X + s * .1) < L / 2: K.tube([(X, 4.6, z), (X + s * .8, 5.1, z), (X + s * 1.5, 5.95, z)], .04, g, 6, smooth=4); K.ring(X + s * .55, 5.55, z, .3, .022, g, 'Z', 16, 5)
    for q in (-1, 1):
        K.box(0, 6.0, q * A, L, .34, .16, g, bevel=.01); K.box(0, 6.6, q * (A - .15), L, .9, .04, g, bevel=0)
        for i in range(88): K.ring(-L / 2 + (i + .5) * L / 88, 6.6, q * (A - .12), .3, .022, g, 'Z', 12, 4)
    # correas, faldones de chapa y lucernarios de cristal
    for i in range(1, 16): z, y = ar(PI * i / 16, .1); K.tube([(-L / 2, y, z), (L / 2, y, z)], .045, g, 5)
    faja = lambda a0, a1, n, o, xs: [[(x, ar(PI * (a0 + (a1 - a0) * i / n), o)[1], ar(PI * (a0 + (a1 - a0) * i / n), o)[0]) for x in xs] for i in range(n + 1)]
    for a0, a1 in ((.02, .2), (.8, .98), (.46, .54)): K.sheet(faja(a0, a1, 5, .2, (-L / 2 - .4, 0, L / 2 + .4)), 'chapa#77848a', both=True)
    for a0, a1 in ((.2, .46), (.54, .8)):
        K.sheet(faja(a0, a1, 7, .18, (-L / 2 - .2, 0, L / 2 + .2)), 'vidrio')
        for j in range(89): x = -L / 2 + j * L / 88; K.tube([r[0] for r in faja(a0, a1, 5, .2, (x,))], .014, g, 3, caps=False)
    # hastiales en abanico, con reloj y rótulo
    for q in (-1, 1):
        with K.at(q * L / 2, 0, 0, ry=q * PI / 2):
            K.prism([ar(PI * i / 28) for i in range(29)], .02, 'vidrio', z0=-.01, sides=False); K.box(0, Y0 + .02, 0, A * 2, .3, .22, g, bevel=.01); K.box(0, Y0 + 2.6, 0, 2 * A * math.sqrt(1 - (2.6 / BB) ** 2), .14, .14, g, bevel=0)
            for i in range(-15, 16): x = i * 1.1; y = Y0 + BB * math.sqrt(1 - (x / A) ** 2); K.box(x, (Y0 + y) / 2, 0, .07 if i % 3 else .13, y - Y0, .1, g, bevel=0)
            K.cyl(0, Y0 + 4.9, .1, 1.2, .1, 'loza', 'Z', 30); K.ring(0, Y0 + 4.9, .14, 1.25, .1, g, 'Z', 30, 8)
            for j in range(12): K.box(.98 * sin(j * PI / 6), Y0 + 4.9 + .98 * cos(j * PI / 6), .16, .06, .2, .02, IR, rot=(0, 0, -j * PI / 6), bevel=0)
            K.box(0, Y0 + .9, .12, 8, .9, .08, 'madera#1f3d33', bevel=.02)
            with K.at(0, Y0 + .9, .17): K.text('IRON BAY', .66, .03, 'st_brass')
@pieza
def andenes(K):
    L = 84
    for z0, z1 in ((10.3, 17.2), (-1.7, 6.1), (-16.8, -10.4)):
        K.box(0, .24, (z0 + z1) / 2, L, .48, z1 - z0 - .16, 'sillar', bevel=0); K.box(0, .5, (z0 + z1) / 2, L, .12, z1 - z0 - .7, 'losa', bevel=0)
        for z in (z0, z1):
            s = 1 if z == z0 else -1
            for i in range(42): K.box(-L / 2 + 1 + i * 2, .49, z + s * .2, 1.985, .14, .5, 'plaster_white#efe6d4', bevel=.012)
        for q in (-1, 1): K.box(q * (L / 2 + .35), .16, (z0 + z1) / 2, .7, .32, z1 - z0 - .3, 'sillar', bevel=.02)
@pieza
def pasarela(K):
    """Puente de hierro entre andenes: tablero a 5,6 m y una escalera por andén, que baja hacia −x"""
    g = 'iron#5d7f72'; Y = 5.6; n = 24; rn = 6.6; z0, z1 = -15.0, 16.2; es = (14.2, 2.2, -13.6)
    K.box(0, Y - .05, (z0 + z1) / 2, 2.2, .1, z1 - z0, 'planks_dark', bevel=0)
    for q in (-1, 1): K.box(q * 1.12, Y - .2, (z0 + z1) / 2, .12, .4, z1 - z0, g, bevel=0)
    def reja(a, b, h=1.05):
        a, b = V(a), V(b); d = b - a; m = max(1, round(d.length / 1.1)); up = V((0, 1, 0)); K.tube([a + up * h, b + up * h], .032, g, 6); K.tube([a + up * .1, b + up * .1], .022, g, 5)
        for i in range(m + 1): p = a + d * i / m; K.box(p.x, p.y + h / 2, p.z, .045, h, .045, g, bevel=0)
        for i in range(m): p, r = a + d * i / m, a + d * (i + 1) / m; K.tube([p + up * .1, r + up * h], .014, g, 4); K.tube([p + up * h, r + up * .1], .014, g, 4)
    reja((1.1, Y, z0), (1.1, Y, z1)); reja((-1.1, Y, z1), (1.1, Y, z1)); reja((-1.1, Y, z0), (1.1, Y, z0)); cortes = [z0] + sum([[z - .85, z + .85] for z in sorted(es)], []) + [z1]
    for a, b in zip(cortes[::2], cortes[1::2]): reja((-1.1, Y, a), (-1.1, Y, b))
    for z in es:
        for i in range(n): x = -1.1 - rn + (i + .5) * rn / n; y = FA + (i + 1) * (Y - FA) / n; K.box(x, y - .03, z, rn / n + .03, .06, 1.6, 'planks', bevel=0); K.box(x - rn / n / 2, y - .12, z, .02, .16, 1.6, g, bevel=0)
        for s in (-1, 1): K.tube([(-1.1 - rn, FA + .02, z + s * .84), (-1.1, Y - .1, z + s * .84)], .09, g, 5); reja((-1.1 - rn, FA + .1, z + s * .84), (-1.1, Y, z + s * .84))
        for x in (-.95, .95): K.lathe([(.2, 0), (.2, .1), (.11, .25), (.1, 4.6), (.18, 4.75), (.18, 4.85)], g, 12, at=(x, FA - .04, z + (1.05 if z < 14 else -1.1)))
@pieza
def reloj_colgante(K):
    g = 'iron#2f4a40'; K.tube([(0, 0, 0), (0, -1.2, 0)], .03, g, 6); K.cyl(0, -1.65, 0, .46, .24, g, 'Z', 26); K.ring(0, -1.65, 0, .47, .05, g, 'Z', 26, 6)
    for q in (-1, 1):
        K.cyl(0, -1.65, q * .125, .4, .01, 'loza', 'Z', 26); K.ring(q * .3, -.95, 0, .14, .012, g, 'Z', 14, 5)
        for j in range(12): K.box(.32 * sin(j * PI / 6), -1.65 + .32 * cos(j * PI / 6), q * .134, .025, .08, .006, IR, rot=(0, 0, -j * PI / 6), bevel=0)
@pieza
def lampara_colgante(K): g = 'iron#2f4a40'; K.tube([(0, 0, 0), (0, -.9, 0)], .016, g, 6); K.lathe([(.05, .26), (.3, .24), (.28, .22), (.06, .1), (.04, 0)][::-1], g, 16, at=(0, -1.12, 0)); K.lathe([(0, 0), (.09, .03), (.14, .12), (.1, .22), (.05, .25)], 'llama', 12, at=(0, -1.14, 0))
