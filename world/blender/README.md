# Modelos en Blender (sin interfaz, con `bpy`)

```
pip install bpy numpy scipy pillow      # Python 3.13
python3 texgen.py                       # texturas PBR en tex/
python3 build_cabin.py --preview        # out/cabin.glb, out/cabin.blend y render
python3 build_nature.py --preview       # árboles y rocas
python3 texgen.py asphalt paving curb   # texturas de la avenida
python3 build_avenue.py --preview       # avenida: exporta ../public/models/avenue.glb (sin comprimir)
# comprimir para la web (desde esta carpeta):
npx @gltf-transform/cli optimize out/cabin.glb ../public/models/cabin.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false --instance false
npx @gltf-transform/cli optimize out/avenue_raw.glb ../public/models/avenue.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false --instance false
```

- `bl_common.py`: materiales, primitivas con biseles (`Builder`), UV, oclusión horneada y exportación. Usar esto para activos nuevos.
- Ejes: el juego usa x derecha, y arriba, z hacia el frente; en Blender es `(x, -z, y)` (función `P` de `build_cabin.py`).

## Avenida (`build_avenue.py`)

Calzada de asfalto, aceras de losas, bordillos, paso de cebra y farolas. Usa las texturas `asphalt`, `paving` y `curb` de `texgen.py`.

Para comprimir, copia antes el resultado sin comprimir: `cp ../public/models/avenue.glb out/avenue_raw.glb` y ejecuta el segundo comando de arriba (la compresión es de un solo paso, así que la entrada no puede ser el mismo archivo que la salida).

### Tamaño y origen

- Origen: centro exacto de la avenida, a nivel del suelo (`y = 0`). El asfalto queda en `y = 0`.
- Tamaño: **14,44 m de ancho** (x de −7,22 a 7,22), **40 m de largo** (z de −20 a 20), **4,3 m de alto** máximo (farolas).
- Calzada de 8 m (x de −4 a 4). Bordillo de 0,22 m y 0,15 m de alto. Aceras de 3 m a cada lado con la superficie a 0,15 m.
- Las losas de acera bajan 0,2 m bajo el suelo para tapar la unión con el césped.
- Farolas en x = ±4,77, z = −15, −5, 5 y 15.
- El eje +z de la avenida es la dirección de la calzada. Para que la avenida siga otra dirección, gira en `y`.
- El GLB tiene dos nodos: `avenue_body` (suelo, marcas, bordillos, postes) y `avenue_lamp_glass` (luminarias emisivas, para animarlas como en la cabaña).

### Cómo colocarla

Igual que la cabaña (`world/src/world/Cabin.js`): un grupo en `(X, 0, Z)` con el origen de la avenida dentro del mundo.

```js
// Ejemplo, no integrado en main.js
const gltf = await loader.loadAsync('/models/avenue.glb')   // requiere MeshoptDecoder
const avenue = gltf.scene
avenue.position.set(X, 0, Z)
scene.add(avenue)
```

- El GLB está comprimido con `EXT_meshopt_compression`. El `GLTFLoader` necesita `setMeshoptDecoder(MeshoptDecoder)` (de `three/addons/libs/meshopt_decoder.module.js`).
- Césped: `src/main.js` crea la máscara de hierba a partir de `buildShapes()`. Para que no crezca hierba sobre la calzada, añade una forma `path` de la avenida, por ejemplo `{ type: 'path', ax: X, az: Z - 20, bx: X, bz: Z + 20, r: 7.5 }`, o mantén el espacio libre en `shapes.js`. No se ha modificado el motor.

### Colisiones

Las colisiones son 2D sobre XZ, como en `Colliders.js`. Coordenadas relativas al origen de la avenida, que se suman a `(X, Z)` al colocarla:

- Bordillos (si el personaje no puede subir 15 cm): dos cajas `{ x: ±4.11, z: 0, hw: 0.11, hd: 20, rot: 0 }`.
- Postes de farola: círculos `{ x: ±4.77, z: −15 | −5 | 5 | 15, r: 0.1 }`.
- La luminaria y el brazo están a más de 3,8 m de altura, por encima de la cabeza del personaje: no colisionan.

Si el personaje no puede subir un escalón de 15 cm, añade las cajas de bordillo; si puede subirlo, omítelas.
