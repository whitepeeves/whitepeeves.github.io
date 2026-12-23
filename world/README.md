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
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, cumbre, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/world/Snow.js`, `snowcover.js` y `Weather.js`: la nieve (ver abajo).
- `src/game/`: jugador, cámara, controles, luciérnagas, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- Movimiento: `Player.js` (salto, inercia, vallas, trepar, escalar, sentarse) y `Character.js` (mezcla de animaciones, pies y manos apoyados). `Colliders.js` guarda los obstáculos con su altura: uno con `top` se puede saltar o pisar, sin `top` es una pared.
- Estación grande, vía ibérica y coches de 17 m a tamaño real: `Estacion.js`, `Luz.js` (luz horneada), `Via.js` y `Ambiente.js`; medidas en `estacion/README.md`. `estacion/integrar.patch` ya está aplicado. `estacionMedidas.js` guarda alturas y bancos.
- Tren: se sube andando cuando para (`Train.js`, `confine` y `floorAt` en coordenadas del coche). Faro visitable: `Lighthouse.js`.
- Objetos sueltos: `Toys.js`, con el motor de física [Rapier](https://rapier.rs), que se carga después de entrar.
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

## Montes, túneles y el otro lado

Al norte de los valles se puede andar por la cordillera y cruzarla: por el puerto se llega al **prado**, y por la Cañada (o en tren) al **desierto**.

- `src/world/wild.js`: todo el relieve, en cálculo puro. Hornea las alturas en una rejilla de 2 m de la que leen la malla, el jugador, los árboles, los animales y la hierba. Ahí están las sendas (`TRAILS`), charcas (`PONDS`), mesetas (`MESAS`), el barranco, la garganta y los rellanos (`PADS`). `sample(x, z)` da la altura; `aridity(x, z)`, cuánto hay de desierto; `open(x, z)`, por dónde se deja andar.
- `src/world/wildnodes.js`: lo mismo para los sombreadores, y la luz de los túneles. Si cambias `aridity` o `snowline`, cambia también aquí.
- `Mountains.js`: la malla (teselas finas cerca, bastas lejos) y su material, que es el de toda la cordillera. Lleva unas 13 texturas de las 16 que admite WebGPU.
- `Tunnels.js`: bóveda, faroles, portadas y el puente de caballetes. Los túneles están en `TUNNELS` (`config.js`), rectos y paralelos al eje z; la vía (`TRACK_POINTS`) tiene que pasar por su centro.
- `Highlands.js` (bosque, refugio, mirador, ermita, acampada, postes), `Prairie.js` (hierba en cuesta, flores, agua quieta) y `Desert.js` (cactus, arco, oasis, poblado de adobe).
- `mason.js`: taller de sillares, maderos y piedras; todo lo de un mismo material acaba en una sola malla.
- En el desierto no cuaja la nieve.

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
