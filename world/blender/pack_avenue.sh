#!/bin/sh
# Comprime out/avenue.glb para la web: meshopt + webp e instancias por GPU para el mobiliario repetido
cd "$(dirname "$0")" && mkdir -p ../public/models && npx --yes @gltf-transform/cli@4 optimize out/avenue.glb ../public/models/avenue.glb \
  --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --flatten false --palette false --instance true --instance-min 2
