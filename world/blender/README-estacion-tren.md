# Estación y Mikado 141F-2111

> Novedades: `estacion_detalles.py` (vida en andenes y plaza, siempre lo último para no mover los índices de colisión), `build_apeadero.py` (las seis paradas pequeñas; `src/world/Apeaderos.js`), `build_tren_detalles.py` (piezas que visten la Mikado y el ténder; `MAQUINA` apunta a la carpeta con locomotive.glb y tender.glb, que dan la sombra). En `build_coches.py` las puertas y cadenas ya salen como nodos propios: `tool/coche_puertas.mjs` no hace falta. Los modelos se comprimen con `tool/estacion.mjs`.

> La estación grande, la vía y los coches de 17 m a tamaño real están en [`estacion/README.md`](../estacion/README.md). Lo de aquí es la locomotora, el ténder y la estación pequeña anterior, a vía de 1,20 m.

| Archivo (`public/models/`) | Triángulos | Tamaño | Medidas (m) |
|---|---|---|---|
| `station.glb` | 149.004 | 5,9 MB | X ±7,00 · Y hasta 6,54 · Z −2,00 a +3,20 |
| `locomotive.glb` | 85.567 | 3,9 MB | largo 10,43 (X −5,29 a +5,14) · alto 3,50 |
| `tender.glb` | 25.373 | 2,2 MB | largo 6,24 (X −3,12 a +3,13) · alto 3,54 |
| `wagon.glb` | 38.624 | 3,1 MB | largo 6,48 · alto 3,56 |

Tren completo: 149.564 triángulos. Ancho de vía 1,20 entre centros de raíl; cabeza del raíl en Y = 0,20.

**La locomotora mide más de 6,5 m a propósito.** Es la RENFE 141F-2111 «Galicia» a su proporción real: se modela en metros reales y se reduce por `S = 1.2 / 1.668`, el factor que lleva el ancho ibérico a la vía del juego. Con 6,5 m de largo las ruedas no asentarían en los raíles o saldría achatada.

## Generar

```
pip install bpy numpy scipy pillow
python3 texgen_rail.py              # texturas PBR y atlas de suciedad en tex/
python3 build_station.py            # --draft: sin AO, en segundos
python3 build_train.py              # o solo: python3 build_train.py locomotive
for m in station locomotive tender wagon; do
npx @gltf-transform/cli optimize out/$m.glb ../public/models/$m.glb --compress meshopt --texture-compress webp --texture-size 2048 --simplify false --join false --flatten false --palette false --instance false
done
```

## Cómo se ensucia

- **Color por vértice** (`COLOR_0`): tinte de cada pieza por el desgaste. Cada piedra, teja y losa tiene su tono; hollín detrás de la chimenea, polvo y barro abajo, mugre donde hay oclusión.
- **Texturas con uso**: `loco_black`, `loco_grime`, `loco_red`, `loco_steel` llevan regueros, desconchones, óxido y grasa.
- **Calcas** (objeto `dirt`, material `dirt`): chorretones de óxido y cal, hollín, grasa, barro, musgo y hojas secas.
- **AO** en UV1: superficies grandes horneadas en la textura; piezas pequeñas, por vértice sobre la rampa de la franja inferior. No recortar ni reordenar esa textura.

Al cargarlos, `dirt` y `windowGlass` no deben proyectar sombra, y a las calcas les conviene un desplazamiento para que no parpadeen de lejos:

```js
scene.traverse(o => {
  if (!o.isMesh) return
  const plano = /glow|dirt/.test(o.material.name)
  o.castShadow = !plano; o.receiveShadow = true
  if (o.material.name === 'dirt') Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
})
```

## Colocar

Estación en `(x, 0, z)` sin girar: la vía va en `z + 4.5`, a lo largo de X. Distancia entre centros con los vehículos enganchados: locomotora → ténder 8,27 m; ténder → vagón 6,36 m.

En curva, orientar cada vehículo con dos puntos de la vía, no con la tangente del centro: ±1,85 m en la locomotora (sus ejes motores extremos), ±2,1 m en el ténder y ±1,9 m en el vagón.

## Animar

`d` = metros recorridos hacia +X. `R` = lado +Z, `L` = lado −Z, desfasado 90°. Todos los giros son absolutos.

```js
const S = 1.2 / 1.668, AX = -0.723, WR = 0.78, CR = 0.355, ROD = 3.24     // metros reales
const EC = 0.28, EA = 1.11701, LX = 1.09, LY = 1.45, LF = 0.66, LE = Math.hypot(LX - AX, LY - LF - WR)

function motion(t) {                      // t = ángulo de la manivela
  const px = AX + CR * Math.cos(t), py = WR + CR * Math.sin(t)
  const phi = Math.asin((WR - py) / ROD), hx = px + ROD * Math.cos(phi)
  const ex = AX + EC * Math.cos(t + EA), ey = WR + EC * Math.sin(t + EA)
  const dx = LX - ex, dy = LY - ey, q = Math.hypot(dx, dy)
  const f = Math.atan2(-dy, -dx) + Math.acos((q * q + LF * LF - LE * LE) / (2 * q * LF))
  const er = Math.atan2(LY + LF * Math.sin(f) - ey, LX + LF * Math.cos(f) - ex)
  const lk = f + Math.PI / 2, v = 0.16 * Math.sin(lk)
  return { px, py, phi, hx, ex, ey, er, lk, v, lv: Math.asin((hx + 0.45 - 2.95 - v) / 0.97) }
}

function drive(loco, d) {
  const a = -d / (WR * S)
  const put = (name, x, y, r) => { const o = loco.getObjectByName(name); o.position.set(x * S, 0.2 + y * S, 0); o.rotation.z = r }
  for (const i of [1, 2, 3, 4]) loco.getObjectByName('wheel_' + i).rotation.z = a
  loco.getObjectByName('wheel_front').rotation.z = -d / (0.43 * S)
  loco.getObjectByName('wheel_rear').rotation.z = -d / (0.48 * S)
  for (const [s, fase] of [['R', 0], ['L', Math.PI / 2]]) {
    const m = motion(a + fase)
    put('rod_coupling_' + s, m.px, m.py, 0);      put('rod_connecting_' + s, m.px, m.py, m.phi)
    put('rod_piston_' + s, m.hx, WR, 0);          put('rod_eccentric_' + s, m.ex, m.ey, m.er)
    put('rod_link_' + s, LX, LY, m.lk);           put('rod_radius_' + s, 2.95 + m.v, 1.47, 0)
    put('rod_lever_' + s, 2.95 + m.v, 1.47, m.lv)
  }
}
// ténder: wheel_1..4, rotation.z = -d / (0.465 * S) · vagón: wheel_1..4, rotation.z = -d / 0.30
```

Humo: chimenea de la locomotora en (3,06 · 3,40 · 0); válvulas de seguridad en (−2,68 · 3,39 · 0); purgas de cilindros en (3,55 · 0,40 · ±0,82); chimeneas de la estación en (2,33 y 2,67 · 6,54 · −0,55).
Luces: faro en (4,30 · 3,19 · 0); faroles de topes en (4,50 · 1,35 · ±0,70); farolas de la estación en (±6,35 · 3,20 · 2,35); marquesina en (−2,88, 0 y 2,88 · 2,95 · 2,30).
`windowGlass` (material `window_glow`) reúne cristales y lentes; en el tren es translúcido.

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

## Referencias de la 141F-2111

Cotas calibradas con la foto lateral y las distancias entre ejes publicadas (total 10,85; rígida 5,12; con ténder 19,57), ruedas de 1,56 m y altura de 4,44 m. Las fotos solo se han usado para mirar.

- Vista lateral de la 2111: https://commons.wikimedia.org/wiki/File:Locomotora_de_vapor_Mikado_%22Galicia%22_141F_2111_-_29835862265.jpg
- Todas las fotos de la 2111 en Commons: https://commons.wikimedia.org/wiki/Category:RENFE_141F-2111
- Museo del Ferrocarril de Galicia: https://muferga.es/?page_id=341
- Detalles, mandos y placa: https://analisismaquinas.blogspot.com/2017/05/locomotora-mikado-141f2111.html
- Ténder de la 141F-2416: https://commons.wikimedia.org/wiki/File:Tender-Dampflok.JPG
- Distancias entre ejes: https://www.loco-info.com/view.aspx?id=17910

Aproximado por falta de fotos claras: la trasera y el techo del ténder, los bajos entre bastidores y parte de los mandos de la cabina.

## Capturas

En `capturas/`, hechas en three.js 0.187 con los `.glb` comprimidos. La vía, el suelo y las luces son de la prueba.
