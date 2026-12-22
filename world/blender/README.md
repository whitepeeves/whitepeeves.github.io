# Modelos en Blender (sin interfaz, con `bpy`)

```
pip install bpy numpy scipy pillow      # Python 3.13
python3 texgen.py                       # texturas PBR en tex/
python3 build_cabin.py --preview        # out/cabin.glb, out/cabin.blend y render
python3 build_nature.py --preview       # árboles y rocas
python3 texgen.py village               # texturas del pueblo
python3 build_village.py                # out/village.glb (cuatro casas)
# comprimir para la web (desde esta carpeta):
npx @gltf-transform/cli optimize out/cabin.glb ../public/models/cabin.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false --instance false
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
