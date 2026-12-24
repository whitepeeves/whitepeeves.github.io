# Modelos en Blender (sin interfaz, con `bpy`)

```
pip install bpy numpy scipy pillow      # Python 3.13
python3 texgen.py                       # texturas PBR en tex/
python3 build_cabin.py --preview        # out/cabin.glb, out/cabin.blend y render
python3 build_nature.py --preview       # árboles y rocas
python3 texgen.py village               # texturas del pueblo
python3 build_village.py                # out/village.glb (cuatro casas)
python3 texgen_avenida.py               # texturas de la avenida (el juego usa el modelo ya reducido, avenue.glz)
python3 build_avenue.py --preview       # avenida: out/avenue.glb, renders y colisiones (unos 40 min con 2 núcleos)
# comprimir para la web (desde esta carpeta):
npx @gltf-transform/cli optimize out/cabin.glb ../public/models/cabin.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false --instance false
./pack_avenue.sh                        # avenida: comprime a ../public/models/avenue.glb
```

- `bl_common.py`: materiales, primitivas con biseles (`Builder`), UV, oclusión horneada y exportación. Usar esto para activos nuevos.
- Ejes: el juego usa x derecha, y arriba, z hacia el frente; en Blender es `(x, -z, y)` (función `P` de `build_cabin.py`).

## Árboles, barcas, muelle, faro y granja

```
python3 leaftex.py            # ramitas con hojas (tex/leaves_*.png)
python3 build_trees.py        # tree_oak/birch/cherry/pine.glb
python3 build_billboards.py   # siluetas lejanas
python3 tex_props.py          # madera vieja, pintura, paja, barro, óxido, enlucido
python3 build_props.py        # props.glb (añadir --preview para ver renders)
```
Las rocas se simplifican con `gltf-transform weld` + `simplify --ratio 0.08`.

## Texturas, muebles, rocas y animales (diciembre de 2026)

```
python3 fetch_ph.py tex <nombres…>      # escaneos CC0 de Poly Haven
python3 matlib.py                       # biblioteca de materiales: public/tex/m y src/world/materials.json
python3 fetch_ph.py model <nombres…>    # modelos CC0 de Poly Haven
python3 build_ph.py rocas | muebles     # los reduce y junta en out/*.glb
python3 build_animals.py                # animales CC BY (créditos en public/creditos.txt)
node tool/slim.mjs entrada.glb salida.glb [tamaño]   # quita texturas repetidas, orienta la veta y comprime
./gz.sh                                 # .glb → public/models/*.glz (gzip)
```

## Avenida (`build_avenue.py`)

Ocho casas distintas, calzada de adoquines, aceras, jardines, árboles y mobiliario. `avenue_kit.py` tiene los muros,
tejados, ventanas, puertas y porches; `avenue_props.py`, el mobiliario y las plantas. Los árboles salen de `build_nature.py`.
`python3 build_avenue.py --fast --views=calle,posada` da renders en un par de minutos para iterar.
Vistas previas a 1,65 m del suelo en `previews/`.

### Medidas, origen y orientación

| | |
|---|---|
| Origen | centro de la calzada, a ras de césped (`y = 0`) |
| Orientación | la calle corre a lo largo de **z**; las casas del lado `x < 0` miran a `+x` y las de `x > 0` a `-x` |
| Largo | 60 m de calle (`z` de -30 a 30); con copas de árboles, unos 65 m |
| Ancho | 41 m en total (`x` de -19,2 a 21,8) |
| Alto máximo | 9,8 m (chimenea de la posada) |
| Calzada | `x` de -3,2 a 3,2, con bombeo: `y = 0,05 · (1 - (x / 3,2)²)` |
| Aceras | `x` de ±3,2 a ±5,64, a **`y = 0,15`** |
| Jardines y casas | a partir de `x = ±5,64`, a `y = 0` |

El personaje debe subir a 0,15 en las aceras o se le hundirán los pies:

```js
const groundY = (x, z) => Math.abs(z) > 30 || Math.abs(x) > 5.64 ? 0 : Math.abs(x) > 3.2 ? 0.15 : 0.05 * (1 - (x / 3.2) ** 2)
```

| Casa | Centro (x, z) | Mira a |
|---|---|---|
| Cabaña de troncos | -13.2, -22 | +x |
| Casa de piedra | -12.9, -7.4 | +x |
| Posada (dos plantas) | -11.5, 7.6 | +x |
| Granero gris | -13.4, 22.3 | +x |
| Casa ocre | 12.5, -21.4 | -x |
| Panadería | 11.2, -6.4 | -x |
| Casa blanca de entramado | 13.2, 8 | -x |
| Correos | 12.1, 22.4 | -x |

### Al integrarla

- Necesita `GLTFLoader` con `MeshoptDecoder`, como ya hace `Assets.js`. **No** hay que pasarla por `bake()`: contiene `InstancedMesh`.
- **`windowGlass`**: cristales de todas las casas, material `window_glow`. Se anima con `material.emissiveIntensity`.
  `lampGlass` (material `lamp_glow`) son las farolas y los faroles de pared. Ninguno de los dos debería proyectar sombra.
- `avenue_body` es todo lo que no se repite. El mobiliario, las plantas y los árboles repetidos son instancias (`EXT_mesh_gpu_instancing`).
- La oclusión se hornea con Cycles **en los vértices** (`COLOR_0`), no en una textura como en la cabaña: con miles de tejas, sillares y tablas
  un atlas no tiene resolución útil. `GLTFLoader` la aplica solo; si se sustituye un material, hay que activar `vertexColors`.
- Césped: deja libre la calle con `{ type: 'path', ax: X, az: Z - 27, bx: X, bz: Z + 27, r: 5.6 }` en las formas de la máscara, y un círculo por casa.
- Coste: 393859 triángulos en total y unas 105 llamadas de dibujo sin sombras. Las sombras lo duplican.

### Colisiones

Relativas al origen de la avenida y en el formato de `Colliders.js`. Válidas si se coloca sin girar, con el origen en `(X, Z)`:

```js
const circles = [   // x, z, r
    [-9.67, -24.81, 0.33],  // barrel
    [-9.77, -23.15, 0.24],  // pot
    [-8.84, -7.39, 0.24],  // pot
    [-7.69, 6.35, 0.33],  // barrel
    [-7.69, 11.05, 0.33],  // barrel
    [-12.68, 18.25, 0.36],  // crate
    [-15.88, 18.39, 0.33],  // barrel
    [-9.14, 22.09, 0.36],  // crate
    [8.93, -22.86, 0.28],  // pot
    [8.85, -20.16, 0.28],  // pot
    [7.15, -6.02, 0.36],  // crate_apples
    [7.14, -5.32, 0.36],  // crate_pears
    [7.18, -4.57, 0.36],  // crate
    [9.56, 7.85, 0.2],  // pot
    [8.25, 21.4, 0.2],  // mailbox
    [-3.74, -27.2, 0.24],  // lamp
    [3.74, -24.8, 0.24],  // lamp
    [-3.74, -15.7, 0.24],  // lamp
    [3.74, -13.3, 0.24],  // lamp
    [-3.74, -2.7, 0.24],  // lamp
    [3.74, -0.3, 0.24],  // lamp
    [-3.74, 12.3, 0.24],  // lamp
    [3.74, 14.7, 0.24],  // lamp
    [-3.74, 25.8, 0.24],  // lamp
    [3.74, 28.2, 0.24],  // lamp
    [-5.42, -20.2, 0.2],  // mailbox
    [-5.42, 24.8, 0.2],  // mailbox
    [5.42, -19.8, 0.2],  // mailbox
    [5.42, 5.4, 0.2],  // mailbox
    [5.24, -11, 0.33],  // barrel
    [-3.79, 29, 0.15],  // poste
    [-9.2, -14.7, 0.42],  // árbol
    [-9.6, 0.3, 0.42],  // árbol
    [-9.3, 15, 0.44],  // árbol
    [-8.4, 29.3, 0.36],  // árbol
    [-8.4, -29.4, 0.38],  // árbol
    [9.6, -14, 0.46],  // árbol
    [9.8, 1, 0.44],  // árbol
    [9.4, 15.4, 0.44],  // árbol
    [8.6, -29.2, 0.38],  // árbol
    [8.6, 29.3, 0.4],  // árbol
    [17, 15, 0.5],  // árbol
]
const boxes = [     // x, z, hw, hd, rot
    [-14.01, -17.72, 0.5, 0.45, 1.601],  // chimenea
    [-9.58, -20.01, 0.88, 0.34, 1.601],  // bench
    [-8.28, -20.2, 1.3, 0.1, 1.601],  // barandilla
    [-8.4, -24.1, 1.3, 0.1, 1.601],  // barandilla
    [-14.58, -26.51, 0.98, 0.42, -3.112],  // logpile
    [-13.24, -22, 3.88, 3.08, 1.601],  // casa_troncos
    [-5.86, -25.26, 2.34, 0.1, 1.571],  // valla
    [-5.86, -18.91, 2.51, 0.1, 1.571],  // valla
    [-12.94, -7.4, 3.38, 3.78, 1.521],  // casa_piedra
    [-5.86, -9.79, 3.21, 0.2, 1.571],  // muro
    [-5.86, -3.44, 1.64, 0.2, 1.571],  // muro
    [-7.64, 5.1, 0.88, 0.34, 1.571],  // bench
    [-11.49, 7.6, 3.98, 3.38, 1.571],  // posada
    [-14.35, 17.1, 0.1, 2.2, 1.631],  // porche lateral
    [-13.44, 22.3, 3.58, 3.88, 1.631],  // granero
    [-5.86, 18.34, 1.64, 0.1, 1.571],  // valla
    [-5.86, 24.69, 3.21, 0.1, 1.571],  // valla
    [12.54, -21.4, 4.18, 3.18, -1.601],  // casa_ocre
    [5.86, -24.63, 2.37, 0.32, -1.571],  // seto
    [5.86, -18.28, 2.48, 0.32, -1.571],  // seto
    [11.24, -6.4, 3.38, 3.68, -1.551],  // panaderia
    [12.68, 12.1, 0.48, 0.58, -1.611],  // chimenea
    [8.56, 5.41, 0.42, 0.1, -1.611],  // barandilla
    [8.46, 7.81, 0.42, 0.1, -1.611],  // barandilla
    [13.24, 8, 3.78, 3.28, -1.611],  // casa_blanca
    [5.86, 4.11, 1.71, 0.1, -1.571],  // valla
    [5.86, 10.46, 3.14, 0.1, -1.571],  // valla
    [8.43, 24.75, 0.88, 0.34, -1.531],  // bench
    [12.14, 22.4, 3.48, 3.38, -1.531],  // correos
    [5.86, 19.31, 2.51, 0.2, -1.571],  // muro
    [5.86, 25.66, 2.34, 0.2, -1.571],  // muro
    [-5.14, -14.8, 0.88, 0.34, 1.571],  // bench
    [5.14, 1, 0.88, 0.34, -1.571],  // bench
    [5.14, -13.6, 0.88, 0.34, -1.571],  // bench
    [-5.14, 15.2, 0.88, 0.34, 1.571],  // bench
    [4.75, 14.6, 1.2, 0.62, 1.571],  // cart
]
for(const [x, z, r] of circles) colliders.circles.push({ x: X + x, z: Z + z, r })
for(const [x, z, hw, hd, rot] of boxes) colliders.boxes.push({ x: X + x, z: Z + z, hw, hd, rot })
```

`build_avenue.py` vuelve a generar esta lista en `out/avenue_colliders.json`.

## Minas, mercado e inventario
1. `RES=2k python3 fetch_ph.py tex rock_face_03 dark_rock_02 rocks_ground_09 gray_rocks` y `tex_mina.py` → texturas `mina`, `mina_suelo` y `escombro`.
2. `cueva.py` excava el volumen (public/models/mina.bin y mina.json) y deja la malla fina de la boca; `build_mina.py` monta entibado, vía, vagoneta y entrada.
3. `build_mercado.py` hace herramientas, alimentos, puesto y campamento; `iconos_vida.py` dibuja con ellos los iconos del inventario.
4. `empaqueta.mjs entrada.glb salida.glz`.
