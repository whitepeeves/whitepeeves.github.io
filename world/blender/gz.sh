#!/bin/bash
# empaqueta los .glb como .glz para la web
for f in /home/claude/models_glb/*.glb; do gzip -9 -n -c $f > /home/claude/mundo-3d/public/models/$(basename $f .glb).glz; done
du -ch /home/claude/mundo-3d/public/models/*.glz | tail -1
