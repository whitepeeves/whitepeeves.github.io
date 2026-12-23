# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Encuentra las 20 luciérnagas y suéltalas en el farol de la cabaña lo antes posible.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar, pasar vallas y trepar; mantenido se salta más), ratón (cámara), V (primera / tercera persona), E (sentarse, coger y lanzar objetos, soltar las luciérnagas), T (pasar las horas), G (mapa), N (sonido), M o Esc (pausa), R (volver a la entrada). En el móvil salen un joystick y botones.

Se publica solo: cada push a `mundo-juego` se despliega en Railway (carpeta `world`).

## Cómo está hecho

- `src/engine/`: césped, viento y ruido del portfolio antiguo.
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, cumbre, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/game/`: jugador, cámara, controles, luciérnagas, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- Movimiento: `Player.js` (salto, inercia, vallas, trepar, escalar, sentarse) y `Character.js` (mezcla de animaciones, pies y manos apoyados). `Colliders.js` guarda los obstáculos con su altura: uno con `top` se puede saltar o pisar, sin `top` es una pared.
- Tren: se sube andando cuando para (`Train.js`, `confine` y `floorAt` en coordenadas del coche). Faro visitable: `Lighthouse.js`.
- Objetos sueltos: `Toys.js`, con el motor de física [Rapier](https://rapier.rs), que se carga después de entrar.
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

## Créditos

Personaje y animaciones: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox),
licencia MIT (copia en `public/models/avatar-LICENSE.md`). Saltos, valla, voltereta, escalada y sentarse: captura de movimiento de la
[CMU Graphics Lab](http://mocap.cs.cmu.edu), adaptada al esqueleto con `blender/build_avatar.py`.
El resto de modelos, animales y texturas, con sus autores y licencias, en `CREDITS.md`.

Lejanía: `blender/build_billboards.py` genera `public/tex/treeline.png` a partir de los árboles.
En calidad baja se desactivan el resplandor y la viñeta.
