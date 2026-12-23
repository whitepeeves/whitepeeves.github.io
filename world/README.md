# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Encuentra las 15 luciérnagas y suéltalas en el farol de la cabaña lo antes posible.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar), ratón (cámara), V (primera / tercera persona), E (soltar las luciérnagas, subir al tren), T (pasar las horas), G (mapa), N (sonido), M o Esc (pausa), R (volver a la entrada). En el móvil salen un joystick y botones.

Se publica solo: cada push a `mundo-juego` se despliega en Railway (carpeta `world`).

## Cómo está hecho

- `src/engine/`: césped, viento y ruido del portfolio antiguo.
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, cumbre, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/game/`: jugador, cámara, controles, luciérnagas, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

## Créditos

Personaje y animaciones: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox),
licencia MIT (copia en `public/models/avatar-LICENSE.md`).
El resto de modelos, animales y texturas, con sus autores y licencias, en `CREDITS.md`.

Lejanía: `blender/build_billboards.py` genera `public/tex/treeline.png` a partir de los árboles.
En calidad baja se desactivan el resplandor y la viñeta.

Hierba (`src/engine/Grass.js`): tres campos de briznas alrededor de la cámara (cerca, medio y lejos). La altura sale de
`GrassMask.wear`, los metros que hay hasta lo pisado más cercano: a ras en el camino, corta en la linde, crecida a partir de unos
3,5 m. `prairie()` decide zonas altas, bajas y secas, y la usa también el suelo para que coincidan. Se tumba al paso del jugador.
