# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Mundo abierto para explorar a pie y en tren, sin objetivos ni marcadores.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar, pasar vallas y trepar; mantenido se salta más), ratón (cámara), V (primera / tercera persona), E (sentarse, coger y lanzar objetos), T (pasar las horas), H (cambiar el tiempo: nevada, ventisca…), G (mapa), N (sonido), M o Esc (pausa), R (volver a la entrada). En el móvil salen un joystick y botones.

Se publica solo: cada push a `mundo-juego` se despliega en Railway (carpeta `world`).

## Cómo está hecho

- `src/engine/`: césped, viento y ruido del portfolio antiguo.
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, cumbre, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/world/Snow.js`, `snowcover.js` y `Weather.js`: la nieve (ver abajo).
- `src/game/`: jugador, cámara, controles, cuenta, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- Movimiento: `Player.js` (salto, inercia, vallas, trepar, escalar, sentarse) y `Character.js` (mezcla de animaciones, pies y manos apoyados). `Colliders.js` guarda los obstáculos con su altura: uno con `top` se puede saltar o pisar, sin `top` es una pared.
- Estación grande, vía ibérica y coches de 17 m a tamaño real: `Estacion.js`, `Luz.js` (luz horneada), `Via.js` y `Ambiente.js`; medidas en `estacion/README.md`. `estacion/integrar.patch` ya está aplicado. `estacionMedidas.js` guarda alturas y bancos.
- Tren: se sube andando cuando para (`Train.js`, `confine` y `floorAt` en coordenadas del coche). Faro visitable: `Lighthouse.js`.
- Objetos sueltos: `Toys.js`, con el motor de física [Rapier](https://rapier.rs), que se carga después de entrar.
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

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

Hierba (`src/engine/Grass.js`): tres campos de briznas alrededor de la cámara (cerca, medio y lejos). La altura sale de
`GrassMask.wear`, los metros que hay hasta lo pisado más cercano: a ras en el camino, corta en la linde, crecida a partir de unos
3,5 m. `prairie()` decide zonas altas, bajas y secas, y la usa también el suelo para que coincidan. Se tumba al paso del jugador (`Tread.js`) y la nieve la entierra.


Cuentas (`server.js`, `src/game/Cuenta.js`): `npm start` sirve `dist/` y guarda, en una base SQLite, el nombre, la contraseña cifrada (scrypt) y el
sitio donde está cada jugador (con el tren, si va dentro). En Railway la base vive en el volumen montado en `/data`: sin volumen se perdería en cada
despliegue. Se construye con `Dockerfile`. En desarrollo, `npm start` y `npm run dev` a la vez.

Personaje al saltar y trepar (`src/game/Player.js`, `Character.js`): cada gesto (`vault`, `hop`, `pull`) dice por dónde pasa cada bota
(`path`), dónde agarra la mano y a qué altura va la cadera; `Character.plant` coloca el cuerpo ahí con cinemática inversa. Las rutas se
calculan con la altura y el fondo reales del obstáculo. `Character.stand` apoya cada pie en lo que tiene debajo, con su inclinación, y
`Player.balance` lleva el peso hacia dentro del apoyo. En los huesos solo se usan los nombres `Bip01_*`.

Trenes (`src/world/Train.js`): `Convoy` lleva tres (cuatro si la vuelta pasa de 2,2 km), repartidos a distancias iguales; hacia fuera se comporta como el más
cercano al jugador, y si el de delante está cerca se espera en la parada. `Bajos.js` son bastidores, bojes, frenos y depósitos. De lejos se usa `solidFar`
(lod.js), que no abre agujeros. `Quitanieves.js`: la cuña, la nieve que queda en cada metro de vía y los cordones de los lados; `snowcover.lying` los suma al manto.
