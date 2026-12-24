"""Muebles y máquinas de Iron Bay: central eléctrica, hilatura, banco, café, imprenta, relojería… python3 build_oficios.py <salida.glb>
Ejes del juego; cada pieza apoya en y = 0 y su espalda mira a −z"""
import sys, os, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
OUTF = sys.argv[1]; random.seed(1893); IR = 'iron#5a6068'; VD = 'iron#4c7a64'; RO = 'iron#a8463a'; BR = 'st_brass'; NG = 'madera#6a4428'; CA = 'madera#9a6a3c'; COB = 'st_brass#c86a3a'
def dinamo():
    """Máquina de vapor tándem con volante y, al otro lado de la correa, la dínamo. 5,2 × 2,6 m"""
    k = P('dinamo'); k.box(0, .12, 0, 5.4, .24, 2.6, 'ladrillo_viejo', bevel=.02); k.box(0, .27, 0, 5.3, .06, 2.5, 'losa', bevel=.01)
    # cilindro, bastidor, cruceta, biela
    k.cyl(-1.9, 1.05, .55, .42, 1.1, VD, 'X', 26, bevel=.03); k.cyl(-1.9, 1.05, .55, .35, 1.3, IR, 'X', 22, bevel=.02); [k.ring(x, 1.05, .55, .43, .025, BR, 'X', 26, 6) for x in (-2.35, -1.45)]; k.box(-1.9, .5, .55, .9, .45, .6, VD, bevel=.03); k.box(-1.9, 1.62, .55, .8, .3, .4, VD, bevel=.04); k.cyl(-1.9, 1.95, .55, .09, .5, IR, segs=12); k.handwheel(-1.9, 2.25, .55, .17, BR, 'Y')
    k.box(-.6, .6, .55, 1.9, .5, .44, VD, bevel=.05); [k.box(-.75, y, .55, 1.1, .07, .3, IR, bevel=.01) for y in (.92, 1.2)]; k.cyl(-1.0, 1.05, .55, .035, 1.1, 'iron#c8ccd0', 'X', 10); k.box(-.55, 1.05, .55, .26, .24, .26, 'iron#c8ccd0', bevel=.02); k.tube([(-.5, 1.05, .55), (.62, 1.28, .55)], .055, 'iron#c8ccd0', 10)
    # cigüeñal y volante
    k.cyl(.7, 1.05, 0, .09, 2.3, 'iron#c8ccd0', 'Z', 16); [k.box(.7, .66, z, .42, .8, .26, VD, bevel=.04) for z in (.95, -.95)]; [k.cyl(.7, 1.1, z, .17, .3, VD, 'Z', 16, bevel=.02) for z in (.95, -.95)]; k.cyl(.7, 1.05, .55, .26, .14, 'iron#c8ccd0', 'Z', 20)
    k.lathe([(1.12, -.17), (1.28, -.17), (1.28, .17), (1.12, .17), (1.12, -.17)], RO, 44, 'Z', at=(.7, 1.36, -.35)); k.cyl(.7, 1.36, -.35, .2, .4, RO, 'Z', 18); [k.tube([(.7 + .18 * cos(a), 1.36 + .18 * sin(a), -.35), (.7 + 1.15 * cos(a), 1.36 + 1.15 * sin(a), -.35)], .05, RO, 8) for a in [i * PI / 4 for i in range(8)]]
    # regulador de bolas
    k.cyl(-.6, 1.55, .55, .03, .8, BR, segs=10); [k.tube([(-.6, 1.95, .55), (-.6 + s * .2, 1.68, .55)], .012, BR, 6) for s in (-1, 1)]; [k.ball(-.6 + s * .2, 1.66, .55, .06, BR, 12, 8) for s in (-1, 1)]
    # dínamo
    k.lathe([(.78, -.42), (.92, -.42), (.92, .42), (.78, .42), (.78, -.42)], VD, 36, 'Z', at=(2.0, 1.2, -.35)); k.cyl(2.0, 1.2, -.35, .5, .9, 'st_brass#b0623a', 'Z', 30); k.cyl(2.0, 1.2, .25, .3, .3, 'st_brass#d08050', 'Z', 28); [k.box(2.0 + .64 * cos(a), 1.2 + .64 * sin(a), -.35, .3, .26, .7, 'canvas#8a3a28', rot=(0, 0, a), bevel=.03) for a in [i * PI / 3 for i in range(6)]]; k.box(2.0, .42, -.35, 1.3, .3, 1.0, VD, bevel=.04); k.cyl(2.0, 1.2, .5, .06, .9, 'iron#c8ccd0', 'Z', 12); k.box(2.0, .72, .72, .34, .9, .2, VD, bevel=.03); [k.box(2.0 + s * .33, 1.2, .25, .12, .16, .16, BR, bevel=.01) for s in (-1, 1)]; k.lathe([(.06, 0), (.13, .02), (.13, .1), (.05, .12)], BR, 14, at=(2.0, 2.12, -.35)); k.ring(2.0, 2.24, -.35, .07, .015, IR, 'Z', 14, 5)
    # correa
    for y0, y1 in ((2.6, 1.72), (.16, .72)): k.sheet([[(.7, y0, z), (2.0, y1, z)] for z in (-.23, -.47)], 'cuero#7a5236', both=True)
    # baranda de latón
    for a, b in (((-2.6, 1.22), (2.6, 1.22)), ((2.6, 1.22), (2.6, -1.22)), ((-2.6, -1.22), (-2.6, 1.22)), ((-2.6, -1.22), (2.6, -1.22))):
        for y in (1.15, .75): k.tube([(a[0], y, a[1]), (b[0], y, b[1])], .02, BR, 7)
        n = 5 if a[0] != b[0] else 3
        for i in range(n): x, z = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n; k.lathe([(.05, 0), (.03, .05), (.022, .4), (.035, .44), (.022, .48), (.022, .8), (.04, .86), (0, .92)], BR, 9, at=(x, .3, z))
dinamo()
def cuadro():
    k = P('cuadro_electrico'); k.box(0, 1.2, 0, 3.2, 2.0, .06, 'marmol', bevel=.01); [k.box(x, 1.2, -.05, .08, 2.4, .1, IR, bevel=0) for x in (-1.55, 1.55)]; k.box(0, 2.3, .02, 3.3, .14, .16, NG, bevel=.02); k.box(0, .12, 0, 3.3, .24, .2, 'marmol#9aa09a', bevel=.02)
    for i in range(5): x = -1.24 + i * .62; k.cyl(x, 1.95, .07, .17, .09, BR, 'Z', 22, bevel=.012); k.cyl(x, 1.95, .118, .145, .004, 'loza', 'Z', 22); k.box(x + .02, 1.97, .124, .008, .16, .004, 'iron', rot=(0, 0, -.5 + i * .3), bevel=0)
    for i in range(6): x = -1.3 + i * .52; [k.box(x, y, .05, .1, .06, .05, COB, bevel=.006) for y in (1.55, 1.2)]; k.box(x, 1.38, .1, .05, .42, .02, COB, rot=(.25 if i % 3 else -.5, 0, 0), bevel=0); k.cyl(x, 1.62, .17 if i % 3 else .02, .025, .16, 'madera#2a1a12', segs=10)
    for i in range(4): k.handwheel(-1.05 + i * .7, .85, .09, .13, 'madera#2a1a12', 'Z'); k.cyl(-1.05 + i * .7, .85, .05, .02, .1, BR, 'Z', 8)
    for x in (-1.2, 1.2): k.tube([(x, 2.35, .08), (x, 2.55, .2), (x, 2.5, .32)], .014, BR, 6, smooth=3); k.lathe([(0, 0), (.05, .03), (.06, .1), (.02, .16)], 'llama', 10, at=(x, 2.34, .32))
cuadro()
def caldera():
    k = P('caldera'); k.box(0, 1.1, 0, 2.5, 2.2, 3.2, 'ladrillo_viejo', bevel=.03); k.cyl(0, 2.25, 0, .95, 3.3, IR, 'Z', 30, bevel=.05); k.cyl(0, 1.75, 1.6, .98, .14, 'iron#3a3e44', 'Z', 32, bevel=.02); [k.bolt(.88 * cos(a), 1.75 + .88 * sin(a), 1.68, .035, IR) for a in [i * PI / 9 for i in range(18)]]
    for x in (-.45, .45): k.box(x, .75, 1.63, .66, .62, .06, 'iron#3a3e44', bevel=.02); k.box(x, .75, 1.67, .5, .44, .05, IR, bevel=.02); k.box(x + .24, .75, 1.72, .05, .2, .04, BR, bevel=0); k.box(x, .22, 1.62, .6, .26, .04, 'iron#1a1c20', bevel=0)
    for x in (-.35, .35): k.cyl(x, 2.45, 1.7, .14, .06, BR, 'Z', 18); k.cyl(x, 2.45, 1.735, .12, .004, 'loza', 'Z', 18)
    k.cyl(0, 3.2, .4, .3, .5, IR, segs=20, bevel=.04); k.tube([(0, 3.4, .4), (0, 3.9, .4), (0, 4.1, 0), (0, 4.1, -1.7)], .12, IR, 12, smooth=4); k.cyl(.5, 3.25, -.6, .06, .5, BR, segs=10); k.handwheel(0, 3.75, .62, .16, RO, 'Z')
caldera()
def telar_mec():
    """Telar mecánico de lanzadera, 1,9 × 1,3 m"""
    k = P('telar_mecanico')
    for s in (-1, 1): k.box(s * .85, .55, 0, .07, 1.1, 1.0, VD, bevel=.02); k.box(s * .85, 1.35, -.1, .06, .6, .12, VD, bevel=.02); k.box(s * .85, .06, 0, .16, .12, 1.15, VD, bevel=.02)
    for y, z in ((1.62, -.1), (.3, .4), (.3, -.4), (.92, .5)): k.box(0, y, z, 1.7, .08, .08, VD, bevel=.01)
    k.cyl(0, .82, -.55, .17, 1.55, 'canvas#e8dcc4', 'X', 20); [k.cyl(s * .8, .82, -.55, .26, .02, IR, 'X', 22) for s in (-1, 1)]; k.cyl(0, .5, .42, .13, 1.5, 'tela#a84a3c', 'X', 18); k.cyl(0, .95, .52, .05, 1.6, CA, 'X', 12)
    k.sheet([[(x, .96, -.52), (x, .98, -.1), (x, .99, .1), (x, .99, .52)] for x in (-.72, .72)], 'canvas#f0e6d2', both=True, flip=True); k.sheet([[(x, 1.0, .1), (x, 1.0, .52)] for x in (-.72, .72)], 'tela#a84a3c', flip=True)
    for z in (-.14, -.06): k.box(0, 1.28, z, 1.5, .03, .02, CA, bevel=0); k.box(0, .74, z, 1.5, .03, .02, CA, bevel=0); [k.box(-.72 + i * .06, 1.01, z, .004, .52, .004, 'iron#b8bcc0', bevel=0) for i in range(25)]
    k.box(0, 1.02, .1, 1.75, .1, .09, CA, bevel=.02); k.box(0, 1.22, .06, 1.7, .05, .05, CA, bevel=.01); k.box(-.5, 1.09, .15, .3, .04, .05, NG, bevel=.018); k.cyl(1.02, .6, -.1, .28, .09, IR, 'X', 26); k.ring(1.02, .6, -.1, .27, .025, BR, 'X', 26, 6); k.tube([(1.02, .88, -.1), (1.02, 3.2, -.1)], .02, 'cuero#7a5236', 4)
telar_mec()
def continua():
    """Continua de hilar: dos filas de husos, 3 m"""
    k = P('continua'); [k.box(s * 1.45, .75, 0, .14, 1.5, .8, VD, bevel=.03) for s in (-1, 1)]; k.box(0, .4, 0, 2.8, .1, .5, VD, bevel=.01); k.box(0, .72, 0, 2.8, .06, .7, CA, bevel=.01); k.box(0, 1.42, 0, 2.8, .06, .3, CA, bevel=.01)
    for s in (-1, 1):
        for i in range(20): x = -1.3 + i * .137; k.cyl(x, .9, s * .27, .02, .3, CA, segs=7); k.lathe([(.03, 0), (.042, .05), (.036, .18), (.02, .24)], 'canvas#f2ead8', 8, at=(x, .76, s * .27)); k.tube([(x, 1.05, s * .27), (x, 1.3, s * .18)], .003, 'canvas#f2ead8', 3); k.lathe([(.05, 0), (.06, .03), (.06, .15), (.05, .18)], 'canvas#e8d8c0', 8, at=(x, 1.46, s * .1))
        k.cyl(0, 1.28, s * .17, .03, 2.76, 'iron#c8ccd0', 'X', 10); k.cyl(0, .5, s * .2, .07, 2.76, IR, 'X', 12)
    k.cyl(1.62, .7, 0, .3, .1, IR, 'X', 26); k.tube([(1.62, 1.0, 0), (1.62, 3.2, 0)], .02, 'cuero#7a5236', 4)
continua()
def transmision():
    """Eje de transmisión con poleas, para colgar del techo: 4 m; cuelga hacia abajo desde y = 0"""
    k = P('transmision'); k.cyl(0, -.5, 0, .035, 4, 'iron#c8ccd0', 'X', 12)
    for x in (-1.6, 0, 1.6): k.box(x, -.25, 0, .08, .5, .1, IR, bevel=.01); k.box(x, -.02, 0, .24, .05, .3, IR, bevel=.01); k.cyl(x, -.5, 0, .08, .14, IR, 'X', 14)
    for x, r in ((-.9, .24), (.75, .3), (1.25, .18)): k.lathe([(r - .02, -.07), (r, -.07), (r, .07), (r - .02, .07), (r - .02, -.07)], IR, 24, 'X', at=(x, -.5, 0)); [k.box(x, -.5, 0, .03, r * 1.96, .05, IR, rot=(i * PI / 3, 0, 0), bevel=0) for i in range(3)]
transmision()
def caja_fuerte():
    k = P('caja_fuerte'); k.box(0, .82, 0, 1.0, 1.5, .8, 'iron#4a5a52', bevel=.03); k.box(0, .82, .41, .84, 1.3, .06, 'iron#56685e', bevel=.03); [k.box(0, .82 + s * .55, .445, .7, .02, .01, BR, bevel=0) for s in (-1, 1)]; [k.box(s * .35, .82, .445, .02, 1.1, .01, BR, bevel=0) for s in (-1, 1)]; k.handwheel(0, .78, .5, .13, BR, 'Z', spokes=5); k.cyl(0, 1.08, .46, .06, .05, BR, 'Z', 18); k.cyl(.2, .78, .45, .025, .03, BR, 'Z', 10); [k.cyl(-.47, y, .42, .035, .2, IR, segs=10) for y in (.4, 1.24)]; [k.box(x, .035, z, .16, .07, .16, IR, bevel=.01) for x in (-.4, .4) for z in (-.3, .3)]; k.box(0, 1.62, 0, 1.06, .06, .86, 'iron#4a5a52', bevel=.02)
caja_fuerte()
def ventanilla():
    """Mostrador de banco con reja de latón: 2 m por módulo"""
    k = P('ventanilla'); k.box(0, .55, 0, 2.0, 1.1, .6, NG, bevel=.01); [k.panel(x, .56, .31, .9, .86, NG, NG, t=.03, fr=.09) for x in (-.5, .5)]; k.box(0, .07, .02, 2.0, .14, .66, 'marmol#8a8a86', bevel=.01); k.box(0, 1.13, .05, 2.02, .05, .82, 'marmol', bevel=.012)
    for x in (-.97, .97): k.box(x, 1.75, -.05, .09, 1.24, .09, NG, bevel=.01)
    k.box(0, 2.4, -.05, 2.02, .12, .16, NG, bevel=.02); k.box(0, 2.28, -.05, 1.86, .03, .03, BR, bevel=0); k.box(0, 1.52, -.05, 1.86, .025, .025, BR, bevel=0)
    for i in range(19):
        x = -.9 + i * .1
        if abs(x) < .24: k.box(x, 1.98, -.05, .012, .58, .012, BR, bevel=0)
        else: k.box(x, 1.72, -.05, .012, 1.14, .012, BR, bevel=0)
    k.tube([(-.25, 1.16, -.05), (-.25, 1.6, -.05), (0, 1.72, -.05), (.25, 1.6, -.05), (.25, 1.16, -.05)], .012, BR, 6, smooth=3); [k.ring(x, 2.08, -.05, .07, .007, BR, 'Z', 14, 4) for x in (-.65, .65)]
    k.lathe([(.05, 0), (.05, .02), (.012, .04), (.012, .3)], BR, 10, at=(.7, 1.155, .1)); k.lathe([(.04, .28), (.12, .34), (.1, .42), (.03, .46)], 'tela#3f7a56', 14, at=(.7, 1.155, .1))
ventanilla()
def cafe():
    k = P('mesa_cafe'); k.cyl(0, .74, 0, .36, .035, 'marmol', segs=28, bevel=.01); k.lathe([(.06, 0), (.045, .04), (.03, .2), (.05, .32), (.028, .42), (.05, .58), (.16, .62)], IR, 14, at=(0, .1, 0)); [k.tube([(0, .16, 0), (.16 * cos(a), .13, .16 * sin(a)), (.27 * cos(a), .015, .27 * sin(a))], .02, IR, 7, smooth=4) for a in [i * PI / 2 + .4 for i in range(4)]]
    k = P('silla_thonet'); k.ring(0, .45, 0, .2, .016, CA, segs=24, sides=8); k.cyl(0, .455, 0, .19, .012, 'canvas#c9a66a', segs=24)
    for s in (-1, 1): k.tube([(s * .16, 0, .17), (s * .14, .45, .13)], .015, CA, 8); k.tube([(s * .15, 0, -.22), (s * .16, .45, -.15), (s * .15, .8, -.22), (s * .06, .92, -.25), (0, .93, -.255)], .014, CA, 8, smooth=4)
    k.tube([(-.11, .46, -.17), (-.09, .7, -.2), (0, .82, -.23), (.09, .7, -.2), (.11, .46, -.17)], .011, CA, 8, smooth=4); k.ring(0, .22, -.01, .165, .009, CA, segs=20, sides=6)
cafe()
def vitrina():
    k = P('vitrina'); k.box(0, .42, 0, 1.6, .84, .6, NG, bevel=.01); [k.panel(x, .44, .31, .74, .66, NG, NG, t=.025, fr=.08) for x in (-.4, .4)]; k.box(0, .05, .01, 1.62, .1, .64, NG, bevel=.01)
    for x in (-.78, .78): [k.box(x, 1.03, z, .035, .36, .035, BR, bevel=0) for z in (-.28, .28)]
    for z in (-.28, .28): k.box(0, 1.2, z, 1.6, .03, .035, BR, bevel=0)
    for x in (-.78, .78): k.box(x, 1.2, 0, .035, .03, .56, BR, bevel=0)
    k.box(0, 1.2, 0, 1.56, .012, .54, 'vidrio', bevel=0); k.box(0, 1.03, .28, 1.54, .34, .008, 'vidrio', bevel=0); k.box(0, .855, 0, 1.54, .02, .56, 'terciopelo#5a1f2a', bevel=0)
    for i in range(7): x = -.66 + i * .22; k.cyl(x, .875, .1, .04, .012, BR if i % 2 else 'st_brass#e8e8ea', segs=14); k.ring(x, .88, -.08, .035, .005, BR, segs=14, sides=4); k.box(x, .875, -.2, .07, .02, .05, 'cuero#3a2018', bevel=.004)
vitrina()
def relojes():
    k = P('panel_relojes'); k.box(0, .75, 0, 2.2, 1.5, .03, 'terciopelo#28463a', bevel=0); [k.box(0, .75 + s * .76, .01, 2.28, .06, .06, NG, bevel=.01) for s in (-1, 1)]; [k.box(s * 1.12, .75, .01, .06, 1.56, .06, NG, bevel=.01) for s in (-1, 1)]
    for i in range(5):
        for j in range(2):
            x, y = -.86 + i * .43, .42 + j * .7; f = (i + j) % 3
            if f == 0: k.cyl(x, y, .05, .15, .07, NG, 'Z', 24, bevel=.01); k.cyl(x, y, .09, .125, .005, 'loza', 'Z', 24)
            elif f == 1: k.box(x, y - .06, .06, .22, .5, .1, CA, bevel=.01); k.cyl(x, y + .06, .115, .085, .006, 'loza', 'Z', 22); k.cyl(x, y - .2, .115, .035, .01, BR, 'Z', 16); k.box(x, y - .1, .113, .008, .18, .006, BR, bevel=0); k.prism([(x - .13, y + .19), (x + .13, y + .19), (x, y + .29)], .1, CA, z0=.01)
            else: k.box(x, y, .05, .3, .3, .07, 'madera#c9a24a', rot=(0, 0, PI / 4), bevel=.02); k.cyl(x, y, .09, .12, .006, 'loza', 'Z', 24)
            for a, l in ((1 + i * .9, .06), (3 + j + i * 1.7, .09)): k.box(x + sin(a) * l * .5, y + (.06 if f == 1 else 0) + cos(a) * l * .5, .125, .006, l, .003, 'iron#101010', rot=(0, 0, -a), bevel=0)
relojes()
def imprenta():
    """Prensa plana de volante"""
    k = P('imprenta'); [k.box(s * .5, .8, 0, .12, 1.6, .5, 'iron#33383c', bevel=.03) for s in (-1, 1)]; k.box(0, 1.6, 0, 1.2, .2, .46, 'iron#33383c', bevel=.05); k.prism([(-.4, 1.7), (.4, 1.7), (.2, 1.95), (-.2, 1.95)], .1, BR, z0=-.05, bevel=.02); k.box(0, .75, .25, .8, .08, 2.0, IR, bevel=.02); k.box(0, .82, .5, .7, .06, .9, 'marmol#9a9a98', bevel=.01); k.box(0, 1.1, 0, .72, .1, .6, IR, bevel=.02); k.cyl(0, 1.35, 0, .09, .45, IR, segs=16)
    k.box(0, .86, .5, .5, .015, .66, 'canvas#f2ead6', bevel=0); [k.box(-.13 + (i % 2) * .26, .87, .25 + (i // 2) * .1, .2, .004, .05, 'iron#1a1a1a', bevel=0) for i in range(10)]; k.lathe([(.44, -.03), (.52, -.03), (.52, .03), (.44, .03), (.44, -.03)], 'iron#33383c', 30, 'X', at=(.72, .8, .2)); [k.tube([(.72, .8, .2), (.72, .8 + .48 * cos(a), .2 + .48 * sin(a))], .018, 'iron#33383c', 6) for a in [i * PI / 3 for i in range(6)]]; k.cyl(.65, .8, .2, .04, .3, IR, 'X', 10); k.tube([(-.1, 1.42, .2), (-.6, 1.4, .7)], .025, CA, 8); [k.box(x, .06, z, .2, .12, .14, 'iron#33383c', bevel=.02) for x in (-.5, .5) for z in (-.2, .2)]
    k = P('chibalete'); [k.box(s * .6, .5, 0, .05, 1.0, .5, CA, bevel=.01) for s in (-1, 1)]; [k.drawer(0, .16 + i * .13, .26, 1.14, .115, CA, 2) for i in range(6)]; k.box(0, .5, -.24, 1.2, 1.0, .02, CA, bevel=0)
    with k.at(0, 1.06, .02, rx=.45):
        k.box(0, 0, 0, 1.3, .05, .7, CA, bevel=.01); [k.box(-.6 + i * .15, .05, 0, .012, .05, .66, CA, bevel=0) for i in range(9)]; [k.box(0, .05, -.32 + i * .16, 1.22, .05, .012, CA, bevel=0) for i in range(5)]
        for i in range(8):
            for j in range(4): k.box(-.525 + i * .15, .035, -.24 + j * .16, .11, .02, .12, 'iron#9a9ca0', bevel=0)
imprenta()
def sombreros():
    k = P('estante_sombreros'); [k.box(s * .95, 1.05, 0, .05, 2.1, .36, NG, bevel=.01) for s in (-1, 1)]; [k.box(0, y, 0, 1.9, .035, .36, NG, bevel=.006) for y in (.1, .55, 1.0, 1.45, 1.9)]; k.cornice(0, 2.1, 0, 1.9, .36, NG); k.box(0, 1.05, -.17, 1.9, 2.1, .02, NG, bevel=0); cols = ('#2a2624', '#6a5236', '#8a7a64', '#3a4048', '#d8c49a', '#4a2a22')
    for r in range(4):
        for i in range(4):
            x, y, c = -.69 + i * .46, .12 + r * .45, 'tela' + random.choice(cols); t = random.random(); ala = .15 if t < .5 else .19
            k.lathe([(0, .004), (ala - .02, .004), (ala, .02), (ala - .01, .028), (.1, .02), (.096, .1 if t < .35 else .13), (.08, .12 if t < .35 else .15), (0, .125 if t < .35 else .14)], c, 18, at=(x, y, .02)); k.lathe([(.101, .024), (.1, .05)], 'cuero#1a1412', 18, at=(x, y, .02))
sombreros()
def espera():
    k = P('banco_espera'); 
    for s in (-1, 1): k.sheet([[(x, .44, s * .5), (x, .42, s * .1)] for x in (-1.2, 1.2)], CA, both=True); 
    k.box(0, .43, .27, 2.4, .035, .44, CA, bevel=.01); k.box(0, .43, -.27, 2.4, .035, .44, CA, bevel=.01); k.box(0, .74, 0, 2.4, .62, .06, CA, bevel=.01); k.box(0, 1.07, 0, 2.46, .06, .12, NG, bevel=.02); [k.panel(-.8 + i * .8, .76, s * .035, .74, .48, NG, CA, t=.02, fr=.07) for i in range(3) for s in (-1, 1)]
    for x in (-1.2, 1.2): k.box(x, .33, 0, .07, .66, 1.0, NG, bevel=.015); k.box(x, .67, 0, .09, .05, 1.02, NG, bevel=.015)
espera()
def billar():
    k = P('billar'); k.box(0, .72, 0, 2.6, .2, 1.45, NG, bevel=.02); k.box(0, .83, 0, 2.3, .02, 1.15, 'tela#2f7a4c', bevel=0); 
    for s in (-1, 1): k.box(0, .86, s * .645, 2.6, .07, .16, NG, bevel=.025); k.box(s * 1.22, .86, 0, .16, .07, 1.45, NG, bevel=.025); k.box(0, .855, s * .56, 2.28, .05, .04, 'tela#2f7a4c', bevel=.015); k.box(s * 1.125, .855, 0, .04, .05, 1.1, 'tela#2f7a4c', bevel=.015)
    for x in (-1.1, 1.1):
        for z in (-.55, .55): k.leg(x, z, .62, .085, NG)
    for x, z, c in ((-.5, .1, '#f4efe0'), (.4, -.15, '#b0301f'), (.62, .22, '#f4efe0')): k.ball(x, .87, z, .031, 'loza' + ('' if c == '#f4efe0' else c), 12, 8)
    k.tube([(-.2, .9, .3), (1.1, .93, .45)], [.007, .014], CA, 7)
billar()
print(len(PIECES), 'piezas'); exporta(OUTF)
