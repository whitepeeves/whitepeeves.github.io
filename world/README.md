# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Encuentra las 15 luciérnagas y suéltalas en el farol de la cabaña lo antes posible.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar), ratón (cámara), E (soltar en la cabaña), M o Esc (pausa), R (volver a la entrada).

Modelos y texturas: `blender/` (`build_avatar.py`, `build_cabin.py`, `build_nature.py`, `texgen.py`, `ground_tex.py`).
La versión portfolio está en la rama `mundo-3d`.

## Créditos

Personaje y animaciones: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox),
licencia MIT (copia en `public/models/avatar-LICENSE.md`).

Lejanía: `blender/build_billboards.py` genera `public/tex/treeline.png` a partir de los árboles.
En calidad baja se desactivan el resplandor y la viñeta.
