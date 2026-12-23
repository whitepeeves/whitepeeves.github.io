# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Encuentra las 20 luciérnagas y suéltalas en el farol de la cabaña lo antes posible.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar, pasar vallas y trepar; mantenido se salta más), ratón (cámara), V (primera / tercera persona), E (sentarse, coger y lanzar objetos, soltar las luciérnagas), T (pasar las horas), H (cambiar el tiempo: nevada, ventisca…), G (mapa), N (sonido), M o Esc (pausa), R (volver a la entrada). En el móvil salen un joystick y botones.

Se publica solo: cada push a `mundo-juego` se despliega en Railway (carpeta `world`).

## Cómo está hecho

- `src/engine/`: césped, viento y ruido del portfolio antiguo.
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles y la hondonada; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/world/Snow.js`, `snowcover.js` y `Weather.js`: la nieve (ver abajo).
- `src/game/`: jugador, cámara, controles, luciérnagas, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- Movimiento: `Player.js` (salto, inercia, vallas, trepar, escalar, sentarse) y `Character.js` (mezcla de animaciones, pies y manos apoyados). `Colliders.js` guarda los obstáculos con su altura: uno con `top` se puede saltar o pisar, sin `top` es una pared.
- Estación grande, vía ibérica y coches de 17 m a tamaño real: `Estacion.js`, `Luz.js` (luz horneada), `Via.js` y `Ambiente.js`; medidas en `estacion/README.md`. `estacion/integrar.patch` ya está aplicado. `estacionMedidas.js` guarda alturas y bancos.
- Tren: se sube andando cuando para (`Train.js`, `confine` y `floorAt` en coordenadas del coche). Faro visitable: `Lighthouse.js`.
- Objetos sueltos: `Toys.js`, con el motor de física [Rapier](https://rapier.rs), que se carga después de entrar.
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

## La isla

El mundo es una isla de unos 1,9 × 1,4 km. No hay barreras: se anda por donde la cuesta lo permita y solo para el agua honda.

- `src/world/island.js` es el plano: costa, sierras (`RANGES`, `PASSES`), biomas, charcas, cumbres y por dónde pasan las sendas (`HAND`, a mano; `FOUND`, buscadas solas).
- `tools/bake-island.mjs` hornea el relieve: levanta las sierras, las gasta con erosión fluvial y lluvia, y busca los senderos con A* para que suban con poca cuesta. **Si cambias el plano, o mueves casas, campos o la vía, ejecuta `npm run isla`** (medio minuto): reescribe `public/terrain/isla.bin`.
- `src/world/wild.js` lee ese archivo y responde al resto del juego: `sample(x, z)` (altura), `shore(x, z)` (metros a la orilla), `waterAt`, `deep`, `clear`, `slope`, `trailGap`.
- `wildnodes.js` repite para los sombreadores los biomas y la línea de nieve de `island.js`: si cambias unos, cambia los otros. También lleva la luz de los túneles.
- `Mountains.js`: malla en teselas de 2, 4 y 8 m que se construyen al acercarse, y el material de toda la isla (unas 13 texturas de las 16 que admite WebGPU).
- `Highlands.js` (bosques, refugio, mirador, ermita, postes), `Prairie.js` (hierba, flores, charcas), `Desert.js`, `Tunnels.js` y `Lands.js` (granjas, molinos, puertos, faro, volcán, globos, veleros).
- Las casas y los campos de fuera de los valles van en `config.js` y siempre a cota 0; el horneado allana el sitio.
- `mason.js`: taller de sillares, maderos y piedras; todo lo de un mismo material acaba en una sola malla.
- En el desierto y el volcán no cuaja la nieve; en la costa del norte no se va nunca.

## Nieve

- **Tiempo** (`Weather.js`): un guion que se repite (copos, nevada, nevada intensa, ventisca, deshielo). `STORY` son sus duraciones, `PER_SECOND` lo rápido que cuaja, `MELT` lo que se derrite y `DEEPEST` el máximo.
- **Mapa cenital**: una cámara oculta mide desde arriba el suelo y los tejados en 96 m. Bajo techo no cuaja, y contra las paredes se amontona. Lo que se mueve lleva `userData.noShelter = true`.
- **Simulación**: una textura que sigue al jugador guarda lo hundido, el borde levantado y lo apretado. Pisan los huesos de los pies, los animales y el tren; las paredes empinadas se desmoronan, y la nevada y el viento tapan las huellas.
- **Manto**: malla en anillos que toma su altura de lo anterior. Fuera de él, los materiales se blanquean.
- **Materiales**: `snowcover.js` añade la nieve a todos los `MeshStandardNodeMaterial`. Para que uno no se nieve: `material.userData.snow = false`.
- Ojo: WebGPU admite 16 texturas por material y el suelo ya las usa todas.
- `snow.at(x, z, y)` da el espesor en un punto; `snow.drag()` y `snow.gust()`, el freno y el empuje del viento.
- La finura de la malla y las huellas (`snow` en `Quality.js`) se fija al cargar: al cambiar de calidad hay que recargar.

## Créditos

Personaje y animaciones: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox),
licencia MIT (copia en `public/models/avatar-LICENSE.md`). Saltos, valla, voltereta, escalada y sentarse: captura de movimiento de la
[CMU Graphics Lab](http://mocap.cs.cmu.edu), adaptada al esqueleto con `blender/build_avatar.py`.
El resto de modelos, animales y texturas, con sus autores y licencias, en `CREDITS.md`.

Lejanía: `blender/build_billboards.py` genera `public/tex/treeline.png` a partir de los árboles.
En calidad baja se desactivan el resplandor y la viñeta.
