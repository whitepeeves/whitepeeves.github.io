# Estación de Las Luciérnagas, vía y coches, a tamaño real

Todo está en metros reales, a la medida de la persona del juego (1,83 m), que no se toca. Lo que estaba fuera de escala era el tren: iba al 72 % (vía de 1,20 m en vez de 1,668).

| | Antes | Ahora |
|---|---|---|
| Ancho de vía | 1,20 m | 1,668 m (ibérico) |
| Locomotora y ténder | 14,4 m | 23 m de tope a tope |
| Coches | 6,5 m | 17 m, con bojes, balconcillos e interior |
| Andén 1 | 30 × 3 m | 62 × 8 m |
| Techo sobre el andén | marquesina a unos 3 m | nave de hierro y cristal de 54 m, 11 m en la cumbrera |
| Salas | 4 | 6 (vestíbulo, espera, cantina, despacho, consigna, correos) |

Origen a ras de suelo, en el eje del edificio. +Z hacia las vías: borde del andén 1 en 7,6; vía 1 en 9,4; vía 2 en 14,0; andén 2 de 15,8 a 21,4. Andenes a 0,90 m. Cabeza del carril a 0,30 m. La plaza queda en −Z.

## Meterla en el juego

```
git apply world/estacion/integrar.patch     # desde la raíz del repo
```

Hecho y probado sobre `mundo-juego` 971d1de. No toca el personaje, sus animaciones ni la cámara. Cambia:

- `config.js`: estación en (−15, 39,1), recta de la vía alargada hasta x = −52, curva de Los Molinos algo más abierta y la casa del molino del pueblo en (−39, 15), porque tocaba la plaza.
- `shapes.js`: claros para la estación. Los caminos a la Calle Mayor y a la granja del sur cruzan la vía por un solo paso a nivel, en x = 26.
- `Railway.js`: la vía la tiende `Via.js`; pasos a nivel con rampas, boca del túnel a la nueva altura y apeaderos separados para que quepan los coches.
- `River.js`: puentes del ferrocarril de 4,4 m de ancho.
- `Train.js`: locomotora y ténder a tamaño real, tres coches de 17 m con bojes que giran en las curvas, vapores en su sitio.
- `main.js`, `MiniMap.js`, `Sound.js`: cámara dentro de las salas, farolas, sonido de puertas y pasos, plano.
- `Estacion.js`, `Luz.js`, `Via.js`, `Ambiente.js`: copias de esta carpeta.

Con el parche puesto, `station.glz` y `wagon.glz` ya no se cargan.

## Piezas

| Archivo (`public/`) | Triángulos | Peso |
|---|---|---|
| `models/estacion.glz` (edificio, nave, andenes, 10 puertas) | 386.000 | 3,6 MB |
| `models/estacion_interior.glz` (se carga a 46 m) | 168.000 | 1,7 MB |
| `models/coche.glz` | 51.000 | 0,5 MB |
| `models/mercancias.glz` (cerrado y de carbón) | 34.000 | 0,3 MB |
| `models/via.glz` (balasto, traviesas, sujeciones, bridas, topera, cambio, hierba) | 20.000 | 0,6 MB |
| `tex/estacion_*.webp` (luz horneada) | — | 2,7 MB |

- `Via.js` tiende carril, traviesas y balasto por cualquier trazado: cinco traviesas distintas, tirafondos y placas, juntas cada 12 m, banda de rodadura pulida, grasa entre carriles y hierbas. El detalle depende de la distancia.
- `Luz.js`: materiales y luz horneada. Cada mapa lleva R oclusión, G lámparas, B claridad del cielo. `night` va de 0 a 1.
- `Ambiente.js`: rayos de sol en la nave, polvo en el aire y palomas que echan a volar al acercarse.
- `Estacion.js`: puertas (se abren a 1,75 m, hacia el lado contrario al jugador, y se cierran a 2,5 m; cerradas son sólidas), relojes en hora, colisiones, suelos y segunda vía (`yard`).

## Coste

En el andén, calidad alta, con sombras: 2.664 dibujos y 7,5 millones de triángulos. El juego sin el parche, desde el mismo punto: 1.909 y 7,4 millones. Medido sin tarjeta gráfica, así que los fotogramas por segundo están por comprobar en un equipo de verdad.

## Rehacerla

```
cd world/blender
python3 fetch_ph.py tex wood_table_001 floor_tiles_06 herringbone_parquet leather_red_02 green_metal_rust floor_tiles_02 long_white_tiles painted_plaster_wall
python3 texgen_rail.py && python3 tex_estacion.py && python3 tex_via.py
python3 build_via.py
python3 build_estacion.py          # --draft: sin luz, medio minuto; con luz, media hora en 2 núcleos
python3 build_coches.py            # --draft; o solo «coche» o «mercancias»
for m in estacion estacion_interior coche mercancias via; do node tool/estacion.mjs out/$m.glb ../public/models/$m.glz; done
```

`out/estacion_*_luz.png` se guarda como `public/tex/estacion_*.webp` (calidad 90) y `out/estacion.json` en `public/models/`. `FURN` apunta a `furniture.glz` descomprimido y sin texturas (solo da sombra al hornear).

## Probarla sin el juego

`npx vite` en `world/` y abrir `/estacion/`. Es un paseo en primera persona, de día y de noche; con el dedo en el móvil.

Texturas escaneadas y muebles: Poly Haven (CC0). Carteles, horario, mapa y rótulos: dibujados en `tex_estacion.py`. Letras: Playfair Display, Oswald, Limelight, Special Elite, Abril Fatface y Caveat Brush (licencia OFL).
