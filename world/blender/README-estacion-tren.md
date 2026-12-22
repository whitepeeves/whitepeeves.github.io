# Estación y tren de vapor

| Archivo (`public/models/`) | Triángulos | Tamaño | Límites medidos en three.js (m) |
|---|---|---|---|
| `station.glb` | 147.941 | 4,5 MB | X ±7,00 · Y 0–6,54 · Z −2,00 a +3,20 |
| `locomotive.glb` | 63.661 | 1,5 MB | X −3,05 a +3,15 · Z ±1,11 · alto 3,42 |
| `tender.glb` | 33.149 | 1,1 MB | X −2,40 a +2,26 · Z ±1,09 · alto 2,34 |
| `wagon.glb` | 51.944 | 1,7 MB | X ±3,24 · Z ±1,09 · alto 3,56 |

Tren completo: 148.754 triángulos. Las pestañas de las ruedas bajan a Y = 0,174, por dentro del raíl (cabeza en Y = 0,20).

## Generar

```
pip install bpy numpy scipy pillow
python3 texgen.py brick limestone teja wood paintwood paint steel
python3 build_station.py            # --draft: sin AO · --preview: renders en out/
python3 build_train.py              # o solo: python3 build_train.py tender
for m in station locomotive tender wagon; do
npx @gltf-transform/cli optimize out/$m.glb ../public/models/$m.glb --compress meshopt --texture-compress webp --texture-size 2048 --simplify false --join false --flatten false --palette false --instance false
done
```

- `bl_kit.py`: piezas nuevas sobre `bl_common.py` (cajas biseladas, torneados, tubos, prismas con huecos, texto, remaches), en ejes del juego.
- El nombre de la estación está en `NAME` (`build_station.py`); número, nombre y compañía del tren, arriba de `build_train.py`.
- AO: un mapa por modelo en UV1. Las superficies grandes van horneadas en la textura; las piezas pequeñas llevan AO por vértice leído de la rampa de la franja inferior. **No recortar ni reordenar esa textura.**

## Colocar

Estación en `(x, 0, z)` sin girar: la vía va en `z + 4.5`, a lo largo de X. Con el tren en esa vía, distancias entre centros con los topes tocándose:

- locomotora → ténder: 5,31 m
- ténder → vagón: 5,64 m

Por ejemplo: locomotora en X = 5,60, ténder en 0,29 y vagón en −5,35.

## Colisiones de la estación

Coordenadas locales (sumar la posición de la estación), en el formato de `Colliders.js`: caja `{ x, z, hw, hd, rot }` (medias dimensiones) y círculo `{ x, z, r }`.

```js
const boxes = [
  { x: 0,     z: 0,     hw: 4.26, hd: 1.62, rot: 0 },   // edificio
  { x: -3.1,  z: 1.97,  hw: 0.78, hd: 0.30, rot: 0 },   // banco izquierdo
  { x: 2.5,   z: 1.97,  hw: 0.83, hd: 0.30, rot: 0 },   // banco derecho
  { x: -5.6,  z: -0.28, hw: 0.78, hd: 0.30, rot: 0 },   // banco del lateral
  { x: 5.95,  z: -0.42, hw: 0.95, hd: 0.16, rot: 0 },   // cartel con jardinera
  { x: -4.95, z: 1.35,  hw: 0.44, hd: 0.27, rot: 0.12 },// baúl y maleta
  { x: -4.67, z: 1.88,  hw: 0.26, hd: 0.10, rot: 0.35 },// maleta suelta
  { x: -5.75, z: 1.30,  hw: 0.30, hd: 0.25, rot: -0.15 },// cajas
  { x: -4.85, z: 2.06,  hw: 0.80, hd: 0.32, rot: 0.5 }, // carretilla
  { x: -6.15, z: -0.78, hw: 0.77, hd: 0.05, rot: 0 },   // vallas
  { x: 6.15,  z: -0.78, hw: 0.77, hd: 0.05, rot: 0 },
  { x: -6.88, z: 0.58,  hw: 0.05, hd: 1.37, rot: 0 },
  { x: 6.88,  z: 0.58,  hw: 0.05, hd: 1.37, rot: 0 },
  { x: -5.30, z: -1.22, hw: 0.05, hd: 0.30, rot: 0 },   // barandillas de las escaleras
  { x: 5.30,  z: -1.22, hw: 0.05, hd: 0.30, rot: 0 },
]
const circles = [
  { x: -4.3, z: 2.72, r: 0.17 }, { x: -1.45, z: 2.72, r: 0.17 },   // columnas
  { x: 1.45, z: 2.72, r: 0.17 }, { x: 4.3,  z: 2.72, r: 0.17 },
  { x: -6.35, z: 2.35, r: 0.19 }, { x: 6.35, z: 2.35, r: 0.19 },   // farolas
  { x: 4.85, z: 1.15, r: 0.25 },                                   // buzón
  { x: 5.75, z: 2.45, r: 0.18 },                                   // papelera
  { x: -6.35, z: 0.9, r: 0.30 }, { x: 6.45, z: 0.9, r: 0.30 },     // barriles con flores
  { x: -6.22, z: 1.33, r: 0.21 },                                  // lecheras
  { x: 0.98, z: 1.85, r: 0.18 }, { x: -0.95, z: 1.83, r: 0.16 },   // macetas
  { x: 4.02, z: 1.85, r: 0.19 }, { x: -4.0, z: 1.83, r: 0.17 },
  { x: 5.3, z: 1.35, r: 0.20 }, { x: 5.62, z: 1.12, r: 0.15 },
]
```

### Alturas pisables

`Colliders.js` es 2D y no sabe de alturas: para andar por el andén hay que sumar la altura del suelo según la posición.

| Zona | X | Z | Y |
|---|---|---|---|
| Andén delantero | −7,00 a 7,00 | 1,55 a 3,20 | 0,55 |
| Laterales (los dos) | ±4,20 a ±7,00 | −0,90 a 1,55 | 0,55 |
| Escalera lateral, 2.º peldaño | ±4,33 a ±5,23 | −1,22 a −0,90 | 0,367 |
| Escalera lateral, 1.er peldaño | ±4,33 a ±5,23 | −1,55 a −1,22 | 0,183 |
| Puerta trasera, 2.º peldaño | −0,68 a 0,68 | −1,76 a −1,55 | 0,367 |
| Puerta trasera, 1.er peldaño | −0,83 a 0,83 | −1,99 a −1,76 | 0,183 |

Si no se va a subir al andén, bastan dos cajas: `{ x: 0, z: 1.15, hw: 7, hd: 2.05, rot: 0 }` y el edificio.

## Animar el tren

`d` = metros recorridos hacia +X. Los nombres se buscan con `getObjectByName`. `wheel_*` y `rod_*` son grupos con la malla dentro, para que su origen quede exacto en el eje tras comprimir.

```js
// locomotora: radio 0.40 · ténder: 0.33 (wheel_1..3) · vagón: 0.30 (wheel_1..4)
wheel.rotation.z = -d / radio

// bielas de la locomotora. R = lado +Z (0°), L = lado -Z (90°)
const R = 0.17, L = 1.13, X2 = 0.05, Y = 0.60          // manivela, biela, eje 2
for (const [s, fase] of [['R', 0], ['L', Math.PI / 2]]) {
  const t = -d / 0.40 + fase
  const px = X2 + R * Math.cos(t), py = Y + R * Math.sin(t)
  const phi = Math.asin((Y - py) / L), phi0 = Math.asin(-R * Math.sin(fase) / L)
  loco.getObjectByName('rod_coupling_' + s).position.set(px, py, 0)      // se traslada, no gira
  const biela = loco.getObjectByName('rod_connecting_' + s)
  biela.position.set(px, py, 0); biela.rotation.z = phi - phi0
  loco.getObjectByName('rod_piston_' + s).position.x = px + L * Math.cos(phi)
}
```

Humo: boca de la chimenea de la locomotora en (1,85 · 3,41 · 0); chimeneas de la estación en (2,33 y 2,67 · 6,54 · −0,55).
Luces: farolas de la estación en (±6,35 · 3,20 · 2,35); faroles de la marquesina en (−2,88, 0 y 2,88 · 2,95 · 2,30); faro de la locomotora en (2,30 · 2,74 · 0).
`windowGlass` lleva los cristales y lentes que brillan (material `window_glow`); en el vagón es translúcido para que se vea el interior.

## Referencias

Solo para mirar proporciones y detalles; no se ha copiado ningún archivo.

- Oahu Railway n.º 12, 0-6-0 con ténder: https://commons.wikimedia.org/wiki/File:Hawaiian_Railway_Society_(215793872).jpg
- «Samoborček», Museo Técnico de Zagreb: https://commons.wikimedia.org/wiki/File:Samobor%C4%8Dek_Lokomotiva_Tehni%C4%8Dki_muzej_Zagreb.JPG
- SAR T251 con coches de madera: https://commons.wikimedia.org/wiki/File:South_Australian_Railways_T_class_T251_at_the_Bellarine_Railway_-_May_2014_-_09.jpg
- Marquesina de la estación de Hawthorn: https://commons.wikimedia.org/wiki/File:Platforms_1_and_2_at_Hawthorn_Station_with_heritage_buildings_and_canopy.jpg

## Capturas

Hechas en three.js 0.187 con los `.glb` comprimidos (la vía y el suelo son solo de la prueba). Están en `capturas/`.
