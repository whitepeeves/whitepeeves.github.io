# Estación grande (a la escala de la Mikado 141F-2111)

Edificio de tres cuerpos con cuatro salas (vestíbulo con taquillas, sala de espera, cantina y despacho del jefe), marquesina de hierro, andén de 30 m con rampas, aguada, semáforo y depósito de agua. Origen a ras de suelo; vía en Z = +4,5 a lo largo de X; borde del andén en Z = +3,2 y a 0,55 de alto, como la estación pequeña. La plaza queda en −Z.

## Meterla en el juego

```
git apply world/estacion/integrar.patch     # desde la raíz del repo
```

El parche está hecho y probado sobre `mundo-juego` a0744e9. Cambia:

- `config.js`: `STATION.x` pasa de 0 a −6. El andén llega a ±17,6 m con las rampas y en x = 0 taparía el paso a nivel de la Calle Mayor.
- `shapes.js`: claro para el edificio y la plaza; los caminos llegan a la escalinata.
- `Train.js`: usa `Estacion.js` y la Mikado con su ténder y su vagón (`mikado*.glz`), con las siete barras de cada lado, los radios de rueda, los enganches y los vapores en su sitio.
- `main.js`: la cámara no atraviesa las paredes de la sala, farolas nuevas y sonido de puerta.
- `Estacion.js`: copia de `estacion/Estacion.js`.

## Archivos

| Archivo (`public/`) | Triángulos | Peso |
|---|---|---|
| `models/estacion.glz` (fachada, andén, 4 puertas dobles) | 176.000 | 1,8 MB |
| `models/estacion_interior.glz` (se carga al acercarse a 46 m) | 103.000 | 1,1 MB |
| `models/furniture.glz` (ya estaba): muebles colocados | 44.000 | — |
| `tex/estacion_ext.webp`, `tex/estacion_int.webp` (luz horneada) | — | 1,4 MB |
| `tex/m/st_*.webp` (texturas nuevas) | — | 2,2 MB |
| `models/estacion.json` (salas, puertas, colisiones, suelos, muebles, lámparas, humo) | — | 8 KB |

De lejos (75 m), `simplify` reduce la fachada.

## Puertas

Cada hoja es un nodo `door_*` con el origen en la bisagra. `Estacion.js` las abre a menos de 1,75 m, hacia el lado contrario al jugador, y las cierra a partir de 2,5 m. Cerradas son sólidas. `estacion.onDoor(puerta, abre)` avisa para el sonido.

## Luz

Un mapa por edificio con tres canales: R oclusión, G lámparas, B claridad de las ventanas. Las piezas pequeñas la llevan por vértice (`_LIGHT`). Así las lámparas no cuestan luces en tiempo real y el interior responde al ciclo de día y noche (`night`, de 0 a 1). El sol de verdad entra además por las ventanas.

## Rehacerla

```
cd world/blender
python3 fetch_ph.py tex wood_table_001 floor_tiles_06 herringbone_parquet leather_red_02 green_metal_rust floor_tiles_02 long_white_tiles painted_plaster_wall
python3 texgen_rail.py                       # atlas de suciedad
python3 tex_estacion.py                      # texturas, carteles, horario, mapa, rótulos
python3 build_estacion.py --draft            # sin luz, 20 segundos
python3 build_estacion.py                    # con luz horneada, unos 20 minutos en 2 núcleos
node tool/estacion.mjs out/estacion.glb ../public/models/estacion.glz
node tool/estacion.mjs out/estacion_interior.glb ../public/models/estacion_interior.glz
```

`out/estacion_*_luz.png` se guarda como `public/tex/estacion_*.webp` (calidad 90) y `out/estacion.json` en `public/models/`. `FURN` apunta a `furniture.glz` descomprimido y sin texturas (solo da sombra al hornear).

## Probarla sin el juego

`npx vite` en `world/` y abrir `/estacion/`. Es un paseo en primera persona, de día y de noche; con el dedo en el móvil.

Texturas escaneadas y muebles: Poly Haven (CC0). Carteles, horario, mapa y rótulos: dibujados en `tex_estacion.py`. Letras: Playfair Display, Oswald, Limelight, Special Elite, Abril Fatface y Caveat Brush (licencia OFL).
