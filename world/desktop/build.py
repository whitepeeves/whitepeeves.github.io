# Monta la carpeta del programa: motor NW.js de Windows + juego compilado.
# uso: python3 -I build.py <nwjs-win-x64.zip> <dist> <carpeta_salida_nueva>
import shutil, sys, zipfile, pathlib
nwzip, dist, out = map(pathlib.Path, sys.argv[1:4])
here = pathlib.Path(__file__).resolve().parent
name = 'El bosque de las luciernagas'
tmp = out / '_nw'; zipfile.ZipFile(nwzip).extractall(tmp)
app = out / name; next(tmp.iterdir()).rename(app); tmp.rmdir()
(app / 'nw.exe').rename(app / f'{name}.exe')
for f in (app / 'locales').glob('*'):
    if not f.name.startswith(('es', 'en-US')):
        shutil.rmtree(f) if f.is_dir() else f.unlink()
pkg = app / 'package.nw'; pkg.mkdir()
for f in ('package.json', 'start.html', 'local.cjs', 'icono.png'):
    shutil.copy(here / f, pkg / f)
shutil.copytree(dist, pkg / 'web')
shutil.copy(here / 'LEEME.txt', app / 'LEEME.txt')
