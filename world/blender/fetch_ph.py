# Descarga texturas y modelos CC0 de Poly Haven: fetch_ph.py tex nombre… | model nombre…
import json,subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor
D='/home/claude/ph'; kind,names=sys.argv[1],sys.argv[2:]; RES=os.environ.get('RES','1k')
def get(u,f):
    os.makedirs(os.path.dirname(f),exist_ok=True)
    if not os.path.exists(f) or os.path.getsize(f)<500: subprocess.run(['curl','-sL','--retry','3','-m','200','-o',f,u])
jobs=[]
def info(n):
    r=subprocess.run(['curl','-s','--retry','3','-m','60','https://api.polyhaven.com/files/'+n],capture_output=True).stdout
    try: return n,json.loads(r)
    except Exception: return n,None
with ThreadPoolExecutor(6) as ex:
    for n,j in ex.map(info,names):
        if not j: print('no',n); continue
        if kind=='tex':
            for key,short in (('Diffuse','diff'),('nor_gl','nor'),('Rough','rough'),('AO','ao'),('Displacement','disp')):
                if key in j and RES in j[key]: jobs.append((j[key][RES]['jpg']['url'],f'{D}/tex/{n}_{short}.jpg'))
        elif kind=='hdri': jobs.append((j['hdri'][RES]['hdr']['url'],f'{D}/hdri/{n}.hdr'))
        else:
            if 'gltf' not in j: print('sin gltf',n); continue
            g=j['gltf'][RES]['gltf']; jobs.append((g['url'],f'{D}/models/{n}/{n}.gltf'))
            for p,v in g['include'].items(): jobs.append((v['url'],f'{D}/models/{n}/{p}'))
    list(ex.map(lambda a:get(*a),jobs))
print(len(jobs),'archivos')
