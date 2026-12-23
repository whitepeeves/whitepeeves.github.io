# Consigna de equipajes (pabellón oeste) y Correos y Telégrafos (pabellón este). Lo ejecuta estacion_interior.py.
# ───────────── Consigna ─────────────
x0, x1, z0, z1 = CON
def shelving(x, z, ry, L, H=2.35, D=.55, rows=4, fill=True):
    """Estantería de tablones con equipajes. La espalda en (x, z); mira hacia +v."""
    with I.at(x, F, z, ry=ry):
        n = max(1, round(L / 1.5)); st = L / n
        for i in range(n + 1): [I.box(-L / 2 + i * st, H / 2, v, .07, H, .07, 'dwood', bevel=.008) for v in (.05, D - .05)]
        for k in range(rows):
            y = .14 + k * (H - .1) / rows; [I.box(0, y, .1 + j * .175, L, .03, .165, 'plank', bevel=.004, grain=0) for j in range(3)]; [I.box(-L / 2 + i * st, y - .035, D / 2, .05, .05, D - .1, 'dwood', bevel=0) for i in range(n + 1)]
            u = -L / 2 + .1; hmax = (H - .1) / rows - .12
            while fill and u < L / 2 - .3:
                w = R(.38, .72); h = min(hmax, R(.2, .5)); t = R(0, 1); c = u + w / 2
                if u + w > L / 2 - .05: break
                if t < .62: suitcase(I, c, y + .016, D / 2 + R(-.04, .04), w, h * .85, R(.18, .42), R(-.12, .12), random.choice(('leather', 'leather', 'bluec', 'redc', 'dwood', 'ham')))
                elif t < .76: trunk(I, c, y + .016, D / 2, w, min(.38, h), .42, R(-.05, .05), random.choice(('leather', 'ig', 'bluec')))
                elif t < .86: I.lathe([(0, 0), (.17, 0), (.17, .15), (.178, .15), (.178, .19), (0, .2)], random.choice(('redc', 'cloth', 'bluec')), 16, 'Y', (c, y + .016, D / 2))
                elif t < .94: I.box(c, y + .016 + h * .35, D / 2, w * .8, h * .7, .34, 'cloth', bevel=.03); I.box(c, y + .016 + h * .35, D / 2, .02, h * .7 + .008, .35, 'beam', bevel=0); I.box(c, y + .016 + h * .35, D / 2, w * .8 + .008, .02, .35, 'beam', bevel=0)
                u += w + R(.03, .14)
    solid(x + math.sin(ry) * D / 2, z + math.cos(ry) * D / 2, L, D, ry)
shelving(x1 - .02, -4.6, -pi / 2, 6.0); shelving(-18.6 + .3, z0 + .02, 0, 1.9, rows=4); shelving(-14.35 + .1, z0 + .02, 0, 1.6)
# mostrador de recogida, con libro de registro y etiquetas
cx, cz = -17.55, -3.35; I.box(cx, F + .5, cz, 3.4, 1.0, .5, 'dwood', bevel=.012); I.box(cx, F + 1.03, cz, 3.55, .055, .66, 'mwood', bevel=.014); I.box(cx, F + .06, cz, 3.44, .12, .54, 'black', bevel=.01); [I.box(cx - 1.7 + (i + .5) * 3.4 / 6, F + .54, cz + s * .26, .44, .68, .025, 'mwood', bevel=.012) for i in range(6) for s in (-1, 1)]; solid(cx, cz, 3.5, .62)
for i, (dx, c) in enumerate(((-.9, 'papel'), (-.62, 'papel'), (.4, 'periodico'))):
    with I.at(cx + dx, F + 1.075 + .012 * (i < 2), cz + .02, ry=R(-.15, .15), rx=-pi / 2): pic(I, c, 0, 0, .26, .35)
I.box(cx - .76, F + 1.066, cz + .02, .58, .02, .38, 'leather', bevel=.004); prop('Lantern_01', cx + 1.35, cz, .4, y=F + 1.06, s=1.1); suitcase(I, cx + .95, F + 1.06, cz, .5, .32, .17, .2); I.lathe([(.08, 0), (.08, .02), (.012, .035), (.012, .1), (.025, .12), (0, .13)], 'brass', 14, 'Y', (cx - .2, F + 1.06, cz + .12))
# báscula de plataforma con columna y esfera
bx, bz = -14.7, -1.75; I.box(bx, F + .09, bz, 1.15, .18, .95, 'ig', bevel=.02); I.box(bx, F + .19, bz, 1.02, .025, .82, 'iron', bevel=.004); I.box(bx + .5, F + .75, bz - .36, .2, 1.3, .2, 'ig', bevel=.02); solid(bx, bz, 1.2, 1.0)
with I.at(bx + .5, F + 1.7, bz - .36, ry=-.5): I.lathe([(0, -.08), (.3, -.08), (.34, -.04), (.34, .05), (.3, .08), (0, .07)], 'ig', 28, 'Z'); I.cyl(0, 0, .072, .29, .012, 'white', 'Z', 28); I.ring(0, 0, .08, .29, .016, 'brass', 'Z', 28, 5); [I.box(.25 * math.sin(a), .25 * math.cos(a), .08, .008, .035 if i % 5 else .06, .004, 'black', rot=(0, 0, -a), bevel=0) for i, a in enumerate(2 * pi * k / 40 for k in range(40))]; I.box(.05, .07, .086, .012, .22, .006, 'red', rot=(0, 0, -.6), bevel=0)
trunk(I, bx - .1, F + .2, bz + .05, .72, .45, .45, .2)
cart(I, -18.7, F, -1.35, .1); solid(-18.7, -1.35, 1.7, .8, .1); cart(I, -15.6, F, -5.6, 1.35, False); solid(-15.6, -5.6, 1.7, .8, 1.35)
for x, z, w, h, d, a, m in ((-19.2, -5.0, 1.0, .62, .58, .25, 'leather'), (-19.35, -5.85, .9, .55, .55, -.15, 'ig'), (-18.45, -5.3, .8, .42, .5, .5, 'bluec')): trunk(I, x, F, z, w, h, d, a, m); solid(x, z, w, d, a)
trunk(I, -19.25, F + .75, -5.0, .7, .36, .45, .4, 'dwood') if 0 else suitcase(I, -18.45, F + .43, -5.3, .6, .18, .4, .35)
crate(I, -17.0, F, -7.35, .8, .6, .6, .1); crate(I, -17.05, F + .61, -7.35, .6, .42, .5, -.12); solid(-17.0, -7.35, .9, .7); prop('wine_barrel_01', -16.05, -7.4, 0, s=.95); prop('wooden_ladder', x1 - .95, -7.45 + .3, -.4, s=1.35); prop('cardboard_box_01', cx - 1.4, cz, .3, y=F + 1.06, s=.7, block=False)
with I.at(0, 0, z0): framed(I, 'horario', -16.35 + .0, F + 3.45, 1.3, .79, 0, 'mwood', .05); framed(I, 'tarifas', -15.35, F + 1.9, .42, .6, 0, 'mwood')
with I.at(x1, 0, 0, ry=-pi / 2): plinth_text(0, 0, 0, 'equipajes', 0, 0, .001, .001) if 0 else None; I.box(-4.6, F + 3.0, .015, 2.7, .55, .03, 'dwood', bevel=.006); pic(I, 'equipajes', -4.6, F + 3.0, 2.6, .491, .032); framed(I, 'cartel_sierra', -1.05, F + 2.2, .62, .9, 0, 'mwood')
clock(I, -16.35, F + 4.0, z1, pi, .36); pendant(-17.6, -3.2, F + 2.6, 3.6, 'green', QC); pendant(-14.6, -3.2, F + 2.6, 3.0, 'green', QC); pendant(-16.4, -6.2, F + 2.6, 3.0, 'green', QC); pendant(-18.8, -5.6, F + 2.6, 2.0, 'green', QC); radiator(-18.75, z1, pi)
for i in range(3): bucket(I, x0 + .28, F + 1.35, -3.75 - i * .32); I.tube([(x0, F + 1.68, -3.75 - i * .32), (x0 + .28, F + 1.66, -3.75 - i * .32)], .01, 'black', 5)

# ───────────── Correos y Telégrafos ─────────────
x0, x1, z0, z1 = COR; cz = -3.7
# mostrador con mampara de madera, cristal y rejillas de latón; se pasa por el hueco de la derecha
ca, cb = x0 + .02, x1 - 1.35; cm, cl = (ca + cb) / 2, cb - ca; I.box(cm, F + .5, cz, cl, 1.0, .5, 'dwood', bevel=.01); I.box(cm, F + 1.03, cz, cl + .06, .055, .68, 'marble', bevel=.014); I.box(cm, F + .06, cz, cl + .02, .12, .54, 'black', bevel=.01); [I.box(ca + (i + .5) * cl / 9, F + .54, cz + .262, cl / 9 - .14, .68, .025, 'mwood', bevel=.012) for i in range(9)]; solid(cm, cz, cl, .62)
n = 4
for i in range(n + 1): I.box(ca + .04 + i * (cl - .08) / n, F + 1.7, cz, .09, 1.3, .1, 'mwood', bevel=.012)
I.box(cm, F + 2.38, cz, cl + .1, .13, .2, 'mwood', bevel=.03); I.box(cm, F + 1.09, cz, cl, .06, .1, 'mwood', bevel=.008)
for i in range(n):
    u0, u1 = ca + .085 + i * (cl - .08) / n, ca - .005 + (i + 1) * (cl - .08) / n
    if i % 2: [I.tube([(u0 + (k + .5) * (u1 - u0) / 11, F + (1.34 if 3 < k < 7 else 1.12), cz), (u0 + (k + .5) * (u1 - u0) / 11, F + 2.32, cz)], .008, 'brass', 6, caps=False) for k in range(11)]; I.box((u0 + u1) / 2, F + 1.34, cz, (u1 - u0) * .37, .02, .02, 'brass', bevel=0)
    else: GL.M = I.M; GL.box((u0 + u1) / 2, F + 1.72, cz, u1 - u0, 1.2, .006, 'glass', bevel=0)
I.box(cm, F + 2.72, cz, 3.2, .62, .05, 'dwood', bevel=.012); 
with I.at(cm, F + 2.72, cz): pic(I, 'correos', 0, 0, 3.05, .575, .028)
# casillero de clasificación, sacas, mesa de telégrafos
with I.at(0, 0, z0):
    for u in (13.6, 19.05): pass
rx = 13.35 + .9
with I.at(x0, 0, 0, ry=pi / 2):
    I.box(6.0, F + 1.55, .16, 2.9, 2.0, .32, 'dwood', bevel=.012); [pic(I, 'cartas', 6.0 + a * .7, F + 1.55 + b * .48, 1.36, .93, .322) for a in (-1, 1) for b in (-1, 1)]; [I.box(6.0 + a * 1.42, F + 1.55, .2, .07, 2.05, .4, 'mwood', bevel=.012) for a in (-1, 0, 1)]; I.box(6.0, F + 2.6, .19, 3.05, .11, .44, 'mwood', bevel=.025); I.box(6.0, F + .52, .28, 2.9, .06, .56, 'mwood', bevel=.012); I.box(6.0, F + .25, .25, 2.8, .48, .46, 'dwood', bevel=.01)
solid(x0 + .28, -6.0, .56, 2.95)
def sackI(x, z, a=0, s=1.0):
    with I.at(x, F, z, ry=a, s=(s, s, s)): I.lathe([(0, 0), (.2, .02), (.27, .14), (.26, .36), (.2, .55), (.07, .63), (.05, .67), (.1, .76), (.03, .78), (0, .77)], 'cloth', 14, 'Y', crease=80); I.ring(0, .65, 0, .055, .012, 'beam', 'Y', 10, 4)
for i, (x, z) in enumerate(((18.9, -7.45), (19.35, -7.0), (18.75, -6.85), (19.4, -7.55), (13.2, -4.35 + .0))): sackI(x, z, i, R(.9, 1.12))
round_(19.1, -7.25, .6)
tx, tz = 16.35 - 1.35 + .6, -6.35; I.box(tx, F + .75, tz, 1.7, .05, .85, 'mwood', bevel=.012); [I.box(tx + a * .78, F + .37, tz + b * .36, .07, .74, .07, 'dwood', bevel=.01) for a in (-1, 1) for b in (-1, 1)]; I.box(tx, F + .67, tz, 1.55, .12, .72, 'dwood', bevel=.008); solid(tx, tz, 1.7, .85); chair(tx + .1, tz + .75, pi)
y = F + .778
for q in (-.45, .15): bx_ = tx + q; I.box(bx_, y + .03, tz - .1, .4, .06, .22, 'dwood', bevel=.01); I.box(bx_ - .02, y + .12, tz - .1, .15, .11, .11, 'brass', bevel=.008); [I.cyl(bx_ + .12, y + .11, tz - .1 + e, .024, .085, 'copper', 'Y', 10) for e in (-.033, .033)]; I.lathe([(.012, -.011), (.09, -.011), (.09, .011), (.012, .011)], 'cwood', 18, 'X', (bx_ - .15, y + .18, tz - .1)); I.box(bx_ + .02, y + .09, tz + .08, .012, .001, .42, 'cwood', bevel=0)
for dx, dz, a, c in ((.55, .1, .2, 'papel'), (.6, .05, -.1, 'papel'), (-.2, .22, .05, 'papel')):
    with I.at(tx + dx, y + .003 + dx * .004, tz + dz, ry=a, rx=-pi / 2): pic(I, c, 0, 0, .2, .27)
prop('vintage_telephone_wall_clock', x1 - .1, -4.2, -pi / 2, y=F + 1.4, s=1.0, block=False); prop('cardboard_box_01', 15.9, -4.75 + .15, .2, s=1.1); prop('cardboard_box_01', 15.95, -4.62, .6, y=F + .37, s=.8); prop('wooden_crate_01', 14.7, -4.55, .1, s=1.0); prop('wicker_basket_02', ca + 1.0, cz - .05, .2, y=F + 1.06, s=.9)
prop('mantel_clock_01', x0 + .3, -6.0, pi / 2, y=F + 2.655, s=1.2)
# público: pupitre para escribir, banco, buzón de latón y carteles
px, pz = 13.7, -1.55; I.box(px, F + 1.02, pz, 1.3, .04, .62, 'mwood', rot=(.16, 0, 0), bevel=.01); [I.box(px + a * .58, F + .5, pz, .07, 1.0, .45, 'dwood', bevel=.012) for a in (-1, 1)]; I.box(px, F + .22, pz, 1.1, .05, .06, 'dwood', bevel=0); solid(px, pz, 1.35, .6); I.lathe([(0, 0), (.035, 0), (.035, .03), (.015, .045)], 'blue', 10, 'Y', (px + .4, F + 1.08, pz - .16)); I.tube([(px + .4, F + 1.12, pz - .16), (px + .46, F + 1.28, pz - .2)], .003, 'white', 4)
with I.at(px - .1, F + 1.045, pz, rx=-pi / 2 + .16): pic(I, 'papel', 0, 0, .22, .3)
settle(18.7, z1 - .02, pi, 1.5) if 0 else None
with I.at(x1, 0, 0, ry=-pi / 2): framed(I, 'mapa', -1.05 - .05, F + 2.0, .8, .667, 0, 'mwood', .05); I.box(-3.35, F + 1.25, .04, .5, .7, .08, 'brass', bevel=.015); I.box(-3.35, F + 1.38, .082, .34, .035, .004, 'black', bevel=0); framed(I, 'cartel_galicia', -4.35 + .1, F + 2.1, .5, .73, 0, 'mwood') if 0 else None
with I.at(x0, 0, 0, ry=pi / 2): framed(I, 'cartel_bosque', 1.35, F + 2.15, .66, .966, 0, 'mwood'); framed(I, 'cartel_mar', 2.55, F + 2.15, .66, .966, 0, 'mwood')
prop('painted_wooden_bench', 18.95, z1 - .4 + .0, pi, s=1.0) ; prop('potted_plant_02', x1 - .5, -2.9 + .0, 0, s=.95)
clock(I, QM, F + 4.0, z1, pi, .36); pendant(14.6, -1.9, F + 2.7, 3.2, 'white', QC); pendant(18.0, -1.9, F + 2.7, 3.2, 'white', QC); pendant(15.4, -6.0, F + 2.5, 3.2, 'green', QC); pendant(18.2, -6.0, F + 2.5, 2.6, 'green', QC); radiator(QM - 2.4, z0, 0); solid(QM - 2.4, z0 + .1, .95, .2)
