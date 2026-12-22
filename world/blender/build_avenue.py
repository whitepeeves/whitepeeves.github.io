"""Avenida: calzada de asfalto, aceras de losas, bordillos, paso de cebra y farolas.

Mismo flujo que build_cabin.py: materiales PBR de texgen.py, primitivas de bl_common.py,
UV1 + oclusión horneada (AO) y exportación glTF.

Coordenadas de juego: x derecha, y arriba, z hacia el frente. En Blender: (x, -z, y).
El origen es el centro de la avenida a nivel del suelo (y = 0). Ver README.md.

Uso (desde esta carpeta):
    python3 texgen.py asphalt paving curb    # texturas de la avenida
    python3 build_avenue.py --preview        # ../public/models/avenue.glb + render
"""
import sys, math, random, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bl_common import *

random.seed(7)
reset()

# ── Dimensiones (metros) ──
L = 40.0                  # largo, a lo largo de z: de -20 a +20
RW = 8.0                  # calzada, a lo largo de x: de -4 a +4
HR = RW / 2
CURB_W, CURB_H = 0.22, 0.15
SW_W = 3.0                # ancho de cada acera
HL = L / 2
HS = HR + CURB_W + SW_W   # borde exterior de la acera: 7.22
LAMP_X = HR + CURB_W + 0.55   # farolas sobre la acera interior
LAMP_H = 4.3
LAMP_Z = (-15, -5, 5, 15)

# ── Materiales ──
MATS = [
    pbr_material('asphalt', 'asphalt'),
    pbr_material('paving', 'paving'),
    pbr_material('curb', 'curb'),
    pbr_material('paint', color=hexc('#e9e6dc'), rough=0.5),
    pbr_material('iron', color=hexc('#2a2a2a'), rough=0.45, metal=0.8),
]
(ASPH, PAVE, CURB, PAINT, IRON) = range(len(MATS))
LAMP_MAT = pbr_material('lamp_glow', color=hexc('#ffe2a8'), rough=0.2, emissive=hexc('#ffc46b'), emissive_strength=2.0)

B = Builder('avenue_body', MATS)

def P(x, y, zf): return (x, -zf, y)
def box(x, y, zf, sx, sy, sz, mat, **kw):
    """Caja con centro (x, y, zf) y tamaño (ancho x, alto y, fondo z) en coordenadas de juego."""
    B.box(P(x, y, zf), (sx, sz, sy), mat, **kw)

# ── Calzada: losa de asfalto de 0.2 m que se entierra; la superficie queda en y = 0 ──
box(0, -0.1, 0, RW, 0.2, L, ASPH, uvscale=0.25, bevel=0)

# ── Aceras y bordillos ──
SW_TOP = CURB_H
for sx in (-1, 1):
    # acera: la superficie queda en y = CURB_H, la base 0.2 m bajo el suelo
    box(sx * (HR + CURB_W + SW_W / 2), (SW_TOP - 0.2) / 2, 0, SW_W, SW_TOP + 0.2, L, PAVE, uvscale=0.5, bevel=0)
    # bordillo entre calzada y acera
    box(sx * (HR + CURB_W / 2), CURB_H / 2, 0, CURB_W, CURB_H, L, CURB, uvscale=0.8, bevel=0.01)

# ── Marcas viales (pintura 1 cm por encima del asfalto) ──
PAINT_Y, PAINT_T = 0.005, 0.01
# línea central discontinua
z = -HL + 1.0
while z < HL - 1.0:
    if abs(z + 1.5) > 2.5:                 # no pintar encima del paso de cebra
        box(0, PAINT_Y, z + 1.5, 0.15, PAINT_T, 3.0, PAINT, bevel=0)
    z += 6.0
# líneas de borde continuas
for sx in (-1, 1):
    box(sx * (HR - 0.35), PAINT_Y, 0, 0.12, PAINT_T, L - 2.0, PAINT, bevel=0)
# paso de cebra en z = 0: barras paralelas al tráfico, separadas 1 m
for k in range(7):
    box(-3.0 + k * 1.0, PAINT_Y, 0, 0.5, PAINT_T, 3.0, PAINT, bevel=0)

# ── Farolas: poste y brazo de hierro (cuerpo) + luminaria emisiva (objeto aparte) ──
LB = Builder('avenue_lamp_glass', [LAMP_MAT])
def lbox(x, y, zf, sx, sy, sz):
    LB.box(P(x, y, zf), (sx, sz, sy), 0, bevel=0.01)

for sx in (-1, 1):
    for zf in LAMP_Z:
        # poste (eje Blender Z = altura de juego)
        B.cylinder(P(sx * LAMP_X, LAMP_H / 2, zf), 0.07, LAMP_H, IRON, axis='Z', segs=12, bevel=0)
        # brazo hacia la calzada
        B.cylinder(P(sx * (LAMP_X - 0.45), LAMP_H - 0.1, zf), 0.035, 0.9, IRON, axis='X', segs=10)
        # luminaria
        lbox(sx * (LAMP_X - 0.9), LAMP_H - 0.2, zf, 0.36, 0.14, 0.22)

body = B.to_object()     # tras esto el bmesh de B ya no es válido
lamps = LB.to_object()

# ── Oclusión horneada sobre UV1 (solo la geometría de la avenida) ──
print('tris', sum(len(p.vertices) - 2 for p in body.data.polygons), flush=True)
unwrap_uv1(body)
print('uv1 listo', flush=True)
ao = bake_ao(body, 'avenue', size=2048, samples=32, distance=1.2)
print('ao listo', flush=True)
from PIL import Image
Image.open(ao).convert('L').save(os.path.join(HERE, 'out', 'avenue_ao.jpg'), quality=90)
attach_ao(body, os.path.join(HERE, 'out', 'avenue_ao.jpg'))

# glTF exige UV0 como primera capa activa de render
body.data.uv_layers.active = body.data.uv_layers['UV0']

# ── Exportación directa a la carpeta pública de Vite ──
PUBLIC_MODELS = os.path.abspath(os.path.join(HERE, '..', 'public', 'models'))
os.makedirs(PUBLIC_MODELS, exist_ok=True)
export_glb(os.path.join(PUBLIC_MODELS, 'avenue.glb'), [body, lamps])
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'out', 'avenue.blend'), compress=True)

if '--preview' in sys.argv:
    bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, -0.21))
    bpy.context.object.data.materials.append(pbr_material('g', color=hexc('#5d7a35'), rough=1))
    preview(os.path.join(HERE, 'out', 'blender-avenue.png'), (7.0, -24.0, 3.2), (0, 0, 1.0), samples=32)
