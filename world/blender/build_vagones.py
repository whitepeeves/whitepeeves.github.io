"""Interiores de los coches del tren: salón de primera, restaurante y forro nuevo del de segunda. python3 build_vagones.py <salida.glb>
Mismos ejes y medidas que build_coches.py (y = 0 en la cabeza del carril, piso a 1,2 m): van dentro de la caja de «coche.glz»."""
import sys, os, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pieza import *
OUTF = sys.argv[1]; random.seed(1887); BR = 'st_brass'; CAO = 'madera#7a4224'; NOG = 'madera#5a3420'; CLA = 'madera#a8703c'; IR = 'iron#3a3d42'
FL, LB, WI, EV, PASO = 1.206, 7.27, 1.365, 3.36, 12.8 / 9; WX = [(i - 4) * PASO for i in range(9)]; Y0, Y1, WW = 2.12, 2.98, .86
techo = lambda z: EV + .58 * (1 - (abs(z) / 1.55) ** 2.4) - .03

def forro(k, bajo, alto, junta, cielo, friso=True):
    """Paredes, testeros y cielo. bajo/alto: materiales del zócalo y del paño entre ventanas"""
    for s in (-1, 1):
        with k.at(0, 0, s * WI, ry=PI if s > 0 else 0):
            hs = [[(x - WW / 2, Y0), (x + WW / 2, Y0), (x + WW / 2, Y1), (x - WW / 2, Y1)] for x in WX]; k.prism([(-LB, 2.0), (LB, 2.0), (LB, techo(WI) + .03), (-LB, techo(WI) + .03)], .02, alto, holes=hs, z0=-.02, back=False)
            k.box(0, (FL + 2.0) / 2, -.01, 2 * LB, 2.0 - FL, .02, bajo, bevel=0); k.box(0, 2.03, .012, 2 * LB, .05, .05, junta, bevel=.014); k.box(0, FL + .06, .006, 2 * LB, .12, .03, junta, bevel=.008); k.box(0, 3.3, .01, 2 * LB, .05, .035, junta, bevel=.012)
            for x in WX: # tablero moldurado bajo cada ventana y cerco de la ventana
                k.panel(x, (FL + 2.0) / 2 + .05, .012, 1.16, .56, junta, bajo, t=.02, fr=.05)
                for q in (-1, 1): k.box(x + q * (WW / 2 + .03), (Y0 + Y1) / 2, .012, .06, Y1 - Y0 + .12, .035, junta, bevel=.01)
                k.box(x, Y1 + .03, .012, WW + .16, .06, .04, junta, bevel=.012); k.box(x, Y0 - .02, .03, WW + .16, .035, .08, junta, bevel=.012)
            for i in range(10): # pilastras con su remate dorado
                x = (i - 4.5) * PASO; k.box(x, (2.05 + 3.28) / 2, .008, .17, 1.2, .025, junta, bevel=.008); k.box(x, (2.05 + 3.28) / 2, .022, .1, 1.04, .01, bajo, bevel=.004); friso and k.lathe([(0, 0), (.035, 0), (.045, .012), (.03, .024), (0, .03)], BR, 12, 'Z', at=(x, 3.17, .02))
    for s in (-1, 1): # testeros
        for q in (-1, 1): k.box(s * LB, (FL + 2.0) / 2, q * .89, .02, 2.0 - FL, .95, bajo, bevel=0); k.box(s * LB, 2.62, q * .89, .02, 1.24, .95, alto, bevel=0); k.box(s * (LB - .015), 2.03, q * .89, .05, .05, .95, junta, bevel=.012); k.box(s * (LB - .015), 2.2, q * .44, .05, 2.0, .08, junta, bevel=.012)
        k.box(s * (LB - .015), 3.2, 0, .05, .1, .98, junta, bevel=.012); k.box(s * LB, 3.37, 0, .02, .28, 2.7, alto, bevel=0)
    n = 16; zz = [WI * (2 * j / n - 1) for j in range(n + 1)]; k.sheet([[(x, techo(z), z) for z in zz] for x in (-LB, -LB / 2, 0, LB / 2, LB)], cielo, flip=False); 
    for i in range(10): x = (i - 4.5) * PASO; k.tube([(x, techo(z) - .012, z) for z in zz[1:-1:2] + [zz[-2]]], .022, junta, 6); 
    for z in (-.62, .62): k.tube([(-LB, techo(z) - .008, z), (LB, techo(z) - .008, z)], .012, BR if friso else junta, 5)
def suelo(k, mat, franja, borde): k.box(0, FL + .006, 0, 2 * LB, .012, 2 * WI, mat, bevel=0); k.box(0, FL + .016, 0, 2 * LB - .1, .012, .8, franja, bevel=.004); [k.box(0, FL + .02, s * .37, 2 * LB - .1, .008, .035, borde, bevel=0) for s in (-1, 1)]
def cortinas(k, mat, galon=BR):
    for x in WX:
        for s in (-1, 1):
            k.tube([(x - .56, 3.09, s * (WI - .075)), (x + .56, 3.09, s * (WI - .075))], .011, BR, 6); [k.ball(x + q * .57, 3.09, s * (WI - .075), .02, BR, 8, 6) for q in (-1, 1)]
            for q in (-1, 1): # paño recogido con su alzapaños
                G = []
                for yy, w0, c in ((3.09, .2, .42), (2.8, .19, .43), (2.5, .13, .47), (2.32, .07, .5), (2.2, .1, .49), (2.0, .13, .485)): G.append([(x + q * (c + w0 * (j / 12 - .5)), yy, s * (WI - .065 - .022 * sin(j * 1.9))) for j in range(13)])
                k.sheet(G, mat, both=True); k.box(x + q * .5, 2.33, s * (WI - .07), .1, .03, .07, galon, bevel=.012)
            G = [[(x - .5 + j / 24, 3.12 - i * .055 - (i == 2) * .03 * abs(sin(j * PI / 4)), s * (WI - .095 - .012 * sin(j * 1.6))) for j in range(25)] for i in range(3)]; k.sheet(G, mat, both=True)
def lampara_mesa(k, x, y, z, col='#d8604a'): k.lathe([(0, 0), (.055, 0), (.05, .015), (.015, .03), (.011, .12), (.02, .14), (.01, .16), (0, .2)], BR, 14, at=(x, y, z)); k.lathe([(.085, .13), (.09, .135), (.045, .235), (.04, .235)], 'tela' + col, 16, at=(x, y, z)); k.lathe([(0, .14), (.045, .15), (.045, .2), (0, .215)], 'llama', 10, at=(x, y, z)); k.ring(x, y + .13, z, .088, .004, BR, segs=16, sides=5)
def globo(k, x, z=0): y = techo(z); k.lathe([(0, 0), (.13, 0), (.11, -.03), (.03, -.05), (.018, -.06), (.018, -.16), (.05, -.18), (0, -.2)][::-1], BR, 18, at=(x, y, z)); [k.tube([(x, y - .15, z), (x + .12 * cos(a), y - .22, z + .12 * sin(a)), (x + .2 * cos(a), y - .16, z + .2 * sin(a))], .009, BR, 6, smooth=3) for a in (0, PI / 2, PI, 3 * PI / 2)]; [(k.lathe([(0, 0), (.04, .01), (.055, .05), (.05, .09), (.035, .1)], 'llama', 12, at=(x + .2 * cos(a), y - .16, z + .2 * sin(a)))) for a in (0, PI / 2, PI, 3 * PI / 2)]
def rejilla(k, x0, x1, s): # portaequipajes de latón y red
    y = 3.27; z0, z1 = WI - .04, WI - .32
    for z in (z0, z1): k.tube([(x0, y, s * z), (x1, y, s * z)], .012, BR, 6)
    for i in range(int((x1 - x0) / .06) + 1): k.tube([(x0 + i * .06, y, s * z0), (x0 + i * .06, y - .03, s * (z0 + z1) / 2), (x0 + i * .06, y, s * z1)], .0035, 'canvas#c8b088', 4)
    for i in range(int((x1 - x0) / 1.4) + 1): x = min(x1, x0 + i * 1.42); k.tube([(x, y - .16, s * z0), (x, y - .06, s * (z1 + .1)), (x, y, s * z1), (x, y + .05, s * (z1 - .015))], .01, BR, 6, smooth=3)
def maleta(k, x, y, z, w, h, d, c, ry=0):
    with k.at(x, y, z, ry=ry): k.box(0, h / 2, 0, w, h, d, 'cuero' + c, bevel=.025); [k.box(q * w * .3, h / 2, 0, .03, h + .008, d + .008, 'cuero#3a2416', bevel=.004) for q in (-1, 1)]; [k.box(q * w / 2, yy, b * d / 2, .045, .045, .045, BR, bevel=.012) for q in (-1, 1) for b in (-1, 1) for yy in (.03, h - .03)]

def butaca(k, x, z, d, mat): # sillón de orejas; d = +1 mira a +x
    with k.at(x, FL, z, ry=0 if d > 0 else PI):
        k.soft(.03, .36, 0, .54, .2, .54, mat, .3, 18, 8); k.box(-.02, .25, 0, .56, .1, .6, NOG, bevel=.02)
        k.sheet([[(-.2 - .13 * t - .05 * cos(a) * (1 - .3 * t), .34 + .82 * t, .3 * sin(a) * (1 + .06 * t)) for a in (-1.35 + 2.7 * j / 12 for j in range(13))] for t in (i / 8 for i in range(9))], mat, both=False); k.sheet([[(-.3 - .13 * t - .02 * cos(a), .3 + .9 * t, .33 * sin(a) * (1 + .06 * t)) for a in (-1.45 + 2.9 * j / 12 for j in range(13))] for t in (i / 6 for i in range(7))], mat, flip=True)
        k.tube([(-.3 - .13 - .01, 1.19, .33 * sin(a) * 1.06) for a in (-1.45 + 2.9 * j / 12 for j in range(13))], .035, NOG, 8)
        for j in range(3):
            for i in range(4): q = .5 + i * .17; k.ball(-.225 - .13 * (q - .34) / .82, q, (j - 1) * .15 + (i % 2) * .05 - .025, .011, BR, 7, 5)
        for s in (-1, 1): k.soft(.0, .55, s * .31, .52, .11, .1, mat, .5, 14, 7); k.box(-.02, .42, s * .315, .46, .2, .05, mat, bevel=.02); k.tube([(.25, .52, s * .31), (.27, .4, s * .31), (.24, .28, s * .3)], .024, NOG, 8, smooth=3); [k.leg(u, s * .24, .2, .035, NOG) for u in (.2, -.22)]
def pullman():
    """Coche salón de primera: caoba, damasco, butacas de terciopelo, sofá, escritorio y biblioteca"""
    k = P('primera'); VT = 'terciopelo#8a2834'; forro(k, CAO, 'papel_damasco#e0b890', NOG, 'plaster_cream#ffdcb8'); suelo(k, 'tela#3c4a3c', 'terciopelo#6a2430', BR); cortinas(k, 'terciopelo#7a2430')
    for g in (1, 3, 5):
        for s in (-1, 1):
            x = WX[g]; [butaca(k, x + d * .74, s * .93, -d, VT if g != 3 else 'terciopelo#2f5247') for d in (-1, 1)]
            k.box(x, FL + .7, s * 1.06, .62, .03, .56, CAO, bevel=.01); k.box(x, FL + .69, s * 1.06, .56, .03, .5, NOG, bevel=.01); k.lathe([(.14, 0), (.12, .03), (.03, .06), (.026, .3), (.045, .36), (.026, .42), (.03, .62), (.08, .67)], NOG, 16, at=(x, FL + .01, s * 1.0)); lampara_mesa(k, x, FL + .715, s * 1.25)
            if (g + s) % 4 == 0: k.box(x - .12, FL + .722, s * .98, .24, .006, .3, 'canvas#e8e0cc', rot=(0, .3, 0), bevel=0); k.cup(x + .16, FL + .715, s * .95, .032); k.plate(x + .16, FL + .712, s * .95, .06)
            else: k.books(x - .2, x - .02, FL + .715, s * 1.02, .13, .2); k.lathe([(0, 0), (.03, 0), (.034, .005), (.006, .012), (.005, .07), (.03, .1), (.034, .15), (.03, .15), (0, .1)], 'loza#c8d8d0', 12, at=(x + .14, FL + .715, s * .92))
    # sofá corrido y, enfrente, escritorio y biblioteca
    x = WX[7]; s = -1; k.box(x, FL + .2, s * 1.02, 2.0, .26, .62, NOG, bevel=.02); [k.soft(x + q * .63, FL + .42, s * 1.0, .64, .2, .6, VT, .3, 18, 7) for q in (-1, 0, 1)]; [k.soft(x + q * .63, FL + .72, s * 1.27, .64, .5, .16, VT, .35, 16, 8) for q in (-1, 0, 1)]; [k.soft(x + q * 1.02, FL + .55, s * 1.0, .16, .34, .62, VT, .5, 14, 8) for q in (-1, 1)]; k.soft(x - .8, FL + .62, s * 1.02, .36, .32, .14, 'tela#d8b060', .5, 14, 7); k.soft(x + .78, FL + .62, s * 1.04, .36, .32, .14, 'tela#5a7a6a', .5, 14, 7)
    s = 1; k.box(x - .5, FL + .74, 1.03, 1.0, .035, .62, CAO, bevel=.01); k.box(x - .5, FL + .745, 1.0, .8, .034, .44, 'cuero#2f4a3c', bevel=.004); [k.drawer(x - .5 + q * .32, FL + .64, .735, .3, .12, NOG) for q in ()]; [k.box(x - .5 + q * .36, FL + .36, 1.05, .26, .72, .54, CAO, bevel=.015) for q in (-1, 1)]
    for q in (-1, 1):
        for j in range(3): k.box(x - .5 + q * .36, FL + .16 + j * .21, .775, .22, .17, .02, NOG, bevel=.006); k.ball(x - .5 + q * .36, FL + .16 + j * .21, .76, .012, BR, 8, 5)
    lampara_mesa(k, x - .85, FL + .76, 1.2, '#4a7a5a'); k.lathe([(0, 0), (.03, 0), (.034, .03), (.02, .045), (0, .045)], 'loza#2a3a5a', 12, at=(x - .3, FL + .76, 1.16)); k.tube([(x - .3, FL + .79, 1.16), (x - .24, FL + .98, 1.2)], [.003, .009], 'canvas#f0ece0', 5); k.box(x - .52, FL + .766, .98, .22, .004, .3, 'canvas#f0e8d4', bevel=0)
    butaca(k, x - .5, .62, 1, 'cuero#6a3a24') if False else None
    k.box(x + .72, FL + 1.0, 1.2, .95, 2.0 - .06, .3, CAO, bevel=.012); k.cornice(x + .72, FL + 1.97, 1.2, .95, .3, NOG)
    for j in range(5): k.box(x + .72, FL + .25 + j * .36, 1.045, .86, .32, .012, 'madera#2a1810', bevel=0); k.books(x + .3, x + 1.12, FL + .1 + j * .36, 1.06, .1, .27); k.box(x + .72, FL + .09 + j * .36, 1.04, .88, .022, .1, NOG, bevel=.004)
    for g in (0, 2, 4, 6, 8): globo(k, WX[g])
    for sx in (-1, 1): # espejo y aplique en los testeros
        for q in (-1, 1): k.box(sx * (LB - .02), 2.66, q * .92, .02, .7, .5, BR, bevel=.01); k.box(sx * (LB - .034), 2.66, q * .92, .012, .62, .42, 'loza#8a969a', bevel=0)
    for s in (-1, 1): rejilla(k, WX[0] - .6, WX[6] + .6, s)
    maleta(k, WX[1], 3.27, 1.2, .56, .2, .27, '#7a4a2a'); maleta(k, WX[4] + .3, 3.27, -1.2, .5, .18, .26, '#3a4a44'); k.lathe([(0, 0), (.15, 0), (.155, .16), (.16, .16), (.16, .2), (0, .21)], 'terciopelo#5a6a8a', 18, at=(WX[5], 3.27, 1.18))
pullman()

def silla_r(k, x, z, d):
    with k.at(x, FL, z, ry=0 if d > 0 else PI):
        k.soft(.0, .45, 0, .42, .09, .44, 'cuero#7a3424', .3, 16, 6); k.box(0, .4, 0, .42, .05, .44, NOG, bevel=.012); [k.tube([(u, .4, s * .19), (u * 1.08, 0, s * .2)], [.022, .015], NOG, 7) for u in (.18, -.18) for s in (-1, 1)]
        [k.tube([(-.18, .4, s * .19), (-.22, .75, s * .2), (-.27, .98, s * .18)], .02, NOG, 7, smooth=3) for s in (-1, 1)]; k.box(-.262, .95, 0, .035, .09, .42, NOG, bevel=.015); k.box(-.232, .72, 0, .035, .28, .3, 'cuero#7a3424', rot=(0, 0, .12), bevel=.014)
def comedor():
    """Coche restaurante: siete mesas a cada lado con su lamparita, y la barra al fondo"""
    k = P('restaurante'); forro(k, CLA, 'papel_rayas#d8d0a8', NOG, 'plaster_cream#ffdcb8'); suelo(k, 'st_parquet', 'terciopelo#2f4a3c', 'terciopelo#c8a860'); cortinas(k, 'terciopelo#3a5a48')
    for g in range(7):
        for s in (-1, 1):
            x = WX[g]; z = s * .97; y = FL + .74; k.box(x, y - .02, z, .6, .03, .76, NOG, bevel=.006); k.box(x, y - .37, s * 1.3, .5, .7, .04, NOG, bevel=.01); k.tube([(x, y - .04, s * .7), (x, FL + .01, s * .7)], .022, BR, 8); k.lathe([(.09, 0), (.08, .015), (.02, .03)], BR, 12, at=(x, FL + .01, s * .7))
            k.box(x, y + .001, z, .62, .008, .78, 'tela#f6f1e4', bevel=0); per = [(-.31, -.39), (.31, -.39), (.31, .39), (-.31, .39), (-.31, -.39)]; G = []
            for yy, o in ((0, 0), (-.1, .008), (-.22, .016)):
                row = []
                for (a, b), (c, d) in zip(per, per[1:]):
                    for i in range(6): t = i / 6; X, Z = a + (c - a) * t, b + (d - b) * t; w = o * (1 + sin(i * 2.2 + a * 9)); row.append((x + X * (1 + w), y + .004 + yy, z + Z * (1 + w * .8)))
                row.append(row[0]); G.append(row)
            k.sheet(G, 'tela#f6f1e4', both=True, closed=True); lampara_mesa(k, x, y + .005, s * 1.25, random.choice(('#d8604a', '#c87838')))
            for d in (-1, 1):
                silla_r(k, x + d * .5, s * .95, -d); k.plate(x + d * .17, y + .006, s * .93, .105); k.plate(x + d * .17, y + .02, s * .93, .075); k.box(x + d * .17, y + .035, s * .93, .07, .03, .08, 'tela#e8dfc8', rot=(0, .7, 0), bevel=.01)
                for e, l in ((-.14, .17), (.14, .19), (.16, .19)): k.box(x + d * .17, y + .009, s * .93 + e, l, .004, .012, 'iron#d8d8d8', bevel=0)
                k.lathe([(0, 0), (.028, 0), (.026, .004), (.004, .01), (.004, .07), (.026, .09), (.032, .13), (.028, .15), (.026, .15), (.028, .13), (0, .085)], 'vidrio', 12, at=(x + d * .06, y + .006, s * .72 + d * .03))
            if g % 2: k.bottle(x - .03, y + .006, s * 1.1, .036, .29, 'loza#24402c')
            else: k.lathe([(0, 0), (.03, 0), (.04, .05), (.02, .1), (.026, .12), (0, .1)], 'loza#c8d8e0', 12, at=(x, y + .006, s * 1.1)); [(k.tube([(x, y + .1, s * 1.1), (x + .05 * cos(a), y + .2 + .02 * sin(a * 2), s * 1.1 + .05 * sin(a))], .003, 'tela#4a7a3a', 4), k.ball(x + .05 * cos(a), y + .21 + .02 * sin(a * 2), s * 1.1 + .05 * sin(a), .018, 'tela' + random.choice(('#d84a4a', '#f0c040', '#f0e8e0')), 7, 5)) for a in (i * 1.05 for i in range(6))]
    # barra con su estantería
    x0, x1 = 3.65, 6.75; xm = (x0 + x1) / 2; L = x1 - x0; k.box(xm, FL + .5, .84, L, 1.0, .1, CLA, bevel=.01); k.box(xm, FL + 1.04, .82, L + .06, .05, .34, 'marmol', bevel=.012); k.box(x0 + .03, FL + .5, 1.08, .06, 1.0, .5, CLA, bevel=.01); [k.panel(x0 + (i + .5) * L / 5, FL + .52, .785, L / 5 - .08, .74, NOG, CLA, t=.02) if False else k.box(x0 + (i + .5) * L / 5, FL + .55, .782, L / 5 - .1, .7, .02, NOG, bevel=.01) for i in range(5)]; k.tube([(x0, FL + .16, .72), (x1, FL + .16, .72)], .022, BR, 8); [k.tube([(x0 + .1 + i * (L - .2) / 4, FL + .16, .72), (x0 + .1 + i * (L - .2) / 4, FL + .16, .8)], .014, BR, 6) for i in range(5)]
    for j in range(3): yy = 2.08 + j * .0; 
    for g in (7, 8): pass
    for xc in ((WX[7] + WX[6]) / 2, (WX[7] + WX[8]) / 2):
        for j in range(3):
            yy = 2.1 + j * .34; k.box(xc, yy, 1.27, .5, .022, .17, NOG, bevel=.005)
            for i in range(5): k.bottle(xc - .19 + i * .095, yy + .011, 1.27, .032, random.uniform(.22, .3), random.choice(('loza#24402c', 'loza#6a3a1c', 'loza#c8a050', 'loza#3a2a4a', 'vidrio')))
    k.box(xm, FL + .45, 1.26, L, .9, .16, NOG, bevel=.01); k.box(xm, FL + .91, 1.24, L, .03, .24, 'marmol', bevel=.006); k.lathe([(0, 0), (.13, 0), (.14, .03), (.12, .06), (.13, .3), (.1, .42), (.04, .48), (.05, .54), (0, .58)], 'st_brass#d8884a', 20, at=(5.9, FL + .93, 1.22)); k.tube([(5.9, FL + 1.05, 1.1), (5.9, FL + 1.03, 1.04), (5.9, FL + 1.0, 1.04)], .01, BR, 6)
    for i in range(4): k.lathe([(0, 0), (.03, 0), (.034, .1), (.03, .1), (0, .01)], 'vidrio', 10, at=(4.0 + i * .1, FL + 1.066, .84))
    k.lathe([(0, 0), (.1, 0), (.02, .02), (.02, .08), (.15, .1), (.16, .115), (0, .11)], 'loza', 18, at=(5.0, FL + 1.066, .82)); [k.ball(5.0 + .07 * cos(a), FL + 1.21, .82 + .07 * sin(a), .036, 'cuero#c88a4a', 9, 6) for a in (i * PI / 3 for i in range(6))]; k.ball(5.0, FL + 1.25, .82, .036, 'cuero#b87838', 9, 6); k.lathe([(.18, .1), (.18, .2), (.1, .3), (0, .33)], 'vidrio', 18, at=(5.0, FL + 1.066, .82)); k.ball(5.0, FL + 1.41, .82, .018, BR, 8, 5)
    # enfrente, aparador y taburetes
    k.box(5.9, FL + .46, -1.14, 1.5, .92, .42, CLA, bevel=.012); k.box(5.9, FL + .94, -1.13, 1.58, .04, .48, 'marmol', bevel=.012); [k.panel(5.9 + (i - 1) * .49, FL + .46, -.925, .44, .78, NOG, CLA, t=.02) for i in range(3)]
    for i in range(7): k.plate(5.45, FL + .965 + i * .012, -1.12, .12)
    [k.cup(5.75 + (i % 3) * .1, FL + .962, -1.2 + (i // 3) * .12, .034) for i in range(6)]; k.basket(6.4, FL + .962, -1.13, .15, .12); [k.soft(6.4 + .07 * cos(a), FL + 1.08, -1.13 + .06 * sin(a), .16, .07, .08, 'cuero#c08040', .7, 12, 6) for a in (0, 2, 4)]
    for x in (3.95, 4.5): k.lathe([(.16, 0), (.15, .02), (.03, .04), (.026, .6)], IR, 14, at=(x, FL + .01, -.95)); k.lathe([(0, .6), (.17, .6), (.185, .63), (.17, .68), (0, .69)], 'cuero#7a3424', 18, at=(x, FL + .01, -.95)); k.ring(x, FL + .22, -.95, .13, .01, BR, segs=18, sides=5)
    k.box(4.22, FL + .98, -1.22, 1.3, .035, .26, 'marmol', bevel=.01); [k.tube([(x, FL + .96, -1.2), (x, FL + .8, -1.33)], .014, BR, 6) for x in (3.75, 4.7)]
    for g in (0, 2, 4, 6, 8): globo(k, WX[g])
comedor()
def segunda():
    """Forro de tabla del coche de segunda: los bancos ya van en la caja"""
    k = P('segunda'); forro(k, 'madera#8a5a34', 'madera#b08050', 'madera#5f3c24', 'plaster_cream#ffdcb8', False)
    for g in range(9):
        for s in (-1, 1):
            for d in (-1, 1): k.box(WX[g] + d * .28, FL + .475, s * .86, .4, .05, .9, 'cuero#5a3424', bevel=.022)      # colchonetas
            k.box(WX[g], 2.985, s * (WI - .05), .8, .14 if (g + s) % 3 else .32, .012, 'canvas#a89868', bevel=.003); k.ball(WX[g], 2.9 if (g + s) % 3 else 2.81, s * (WI - .06), .016, NOG, 8, 5)       # estores
    maleta(k, WX[0], 3.07, -1.2, .6, .2, .27, '#6a4a30'); maleta(k, WX[2] + .2, 3.07, 1.2, .52, .22, .28, '#8a5a34'); maleta(k, WX[7], 3.07, -1.2, .62, .19, .28, '#3a4a44'); k.basket(WX[3], 3.07, -1.18, .14, .16); k.soft(WX[8], 3.15, 1.18, .5, .18, .26, 'canvas#b8a478', .5, 16, 7); k.lathe([(0, 0), (.15, 0), (.155, .17), (.16, .17), (.16, .2), (0, .21)], 'cuero#4a3a30', 18, at=(WX[5], 3.07, 1.18))
segunda()
print(len(PIECES), 'piezas', {k.name: k.tris() for k in PIECES}); exporta(OUTF, .4, 10, 1.3)
