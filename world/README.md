# Mundo 3D · Santi Cabrera

Portfolio como mundo 3D en tercera persona (three.js, WebGPU con respaldo WebGL).

```
npm install
npm run dev      # desarrollo
npm run build    # genera dist/
```

- `src/content.js`: todo el texto visible. Los bloques marcados EDITAR son un borrador.
- `src/config.js`: posición de las zonas.
- `src/engine/`: viento (`Wind.js`), ruido (`Noises.js`) y césped (`Grass.js`) del portfolio antiguo.
- `legacy/`: copias sin tocar de `Wind.js` y `Grass.js` originales, como referencia.
- Parámetro `?webgl` en la URL fuerza el modo WebGL.

Licencia del motor de césped y viento original: MIT, © Bruno Simon (ver `LICENSE.md` en la raíz del repo).
