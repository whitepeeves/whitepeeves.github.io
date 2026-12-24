"""Personas: python3 gente_mallas.py <rb> <salida> [nombres…]. Cada avatar de Rocketbox queda en una malla con un solo atlas (cuerpo | cabeza + pelo) y 26 huesos.
Los cuatro dedos se reducen a dos huesos por mano. Después, tools/gente.mjs simplifica y empaqueta."""
import os, sys, json, numpy as np, bpy, cv2
from PIL import Image
sys.argv_ = sys.argv; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
RB, OUT = sys.argv[1:3]; sys.argv = [sys.argv[0], RB, RB, OUT] + sys.argv[3:]
AX = np.array([[1,0,0],[0,0,1],[0,-1,0]], float)
B = ['Pelvis','Spine','Spine1','Spine2','Neck','Head'] + [f'{s} {p}' for s in 'LR' for p in ('Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0')]; NAMES = ['Bip01 ' + b for b in B]; AT = {n: i for i, n in enumerate(NAMES)}
os.makedirs(OUT, exist_ok=True)
def rodr(a, t): a = a/np.linalg.norm(a); K = np.array([[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]]); return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
for name in sys.argv[4:] or sorted(os.listdir(RB)):
    d = f'{RB}/{name}'
    if not os.path.isdir(d): continue
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{d}/{name}.fbx'); arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); mesh = max((o for o in bpy.data.objects if o.type == 'MESH'), key=lambda o: len(o.data.polygons)); me = mesh.data; W = np.array(mesh.matrix_world); WA = np.array(arm.matrix_world)
    J = {b.name: (AX @ (WA @ np.array([*b.head_local, 1]))[:3], AX @ np.array((arm.matrix_world @ b.matrix_local).to_quaternion().normalized().to_matrix()), b.parent.name if b.parent else None) for b in arm.data.bones}
    n = len(me.vertices); co = np.zeros(n*3); me.vertices.foreach_get('co', co); co = (np.c_[co.reshape(-1,3), np.ones(n)] @ W.T)[:, :3] @ AX.T
    me.calc_loop_triangles(); nt = len(me.loop_triangles); tl = np.zeros(nt*3, int); me.loop_triangles.foreach_get('loops', tl); tm = np.zeros(nt, int); me.loop_triangles.foreach_get('material_index', tm); lv = np.zeros(len(me.loops), int); me.loops.foreach_get('vertex_index', lv)
    ln = np.zeros(len(me.loops)*3); me.corner_normals.foreach_get('vector', ln); N3 = np.linalg.inv(W[:3,:3]).T; ln = ln.reshape(-1,3) @ N3.T @ AX.T; ln /= np.linalg.norm(ln, axis=1)[:,None]+1e-9; uv = np.zeros(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1,2)
    parts = ['body' if 'body' in s.material.name.lower() else 'head' if 'head' in s.material.name.lower() else 'helmet' if 'helmet' in s.material.name.lower() else 'tools' if 'tools' in s.material.name.lower() else 'opacity' for s in mesh.material_slots]
    keep = np.array([parts[m] != 'helmet' for m in tm]); tm = tm[keep]; tl = tl.reshape(-1,3)[keep].ravel(); nt = len(tm) # sin casco de plástico
    # pesos originales, y dedos cerrados sobre la palma
    G = [g.name for g in mesh.vertex_groups]; wt = [{G[e.group]: e.weight for e in v.groups if e.weight > .001 and G[e.group] in J} for v in me.vertices]; T = {}; F = []; bone = dict(AT)
    # dedos: dos huesos por mano (nudillos y falanges) que el juego cierra a su gusto; el pulgar, algo recogido, va con la mano
    for k, s in enumerate('LR'):
        h = f'Bip01 {s} Hand'; f = lambda q: f'Bip01 {s} Finger{q}'; four = [q for q in '1234' if f(q) in J]; hp = J[h][0]; across = J[f(four[0])][0]-J[f(four[-1])][0]; mid = lambda e: np.mean([J[f(q+e)][0] for q in four if f(q+e) in J], 0)
        A0, B0 = mid(''), mid('1'); along = B0-A0; palm = np.cross(along, across); palm *= -np.sign(palm[1]) or 1; ax = np.cross(along, palm); ax /= np.linalg.norm(ax); F.append([A0.tolist(), B0.tolist(), ax.tolist()])
        for q in four: bone[f(q)] = 22+k*2; bone[f(q+'1')] = bone[f(q+'2')] = 23+k*2
        M = np.eye(4)
        for i, b in enumerate(c for c in (f('0'), f('01'), f('02')) if c in J):
            p0 = J[b][0]; nx = J[f('0'+str(i+1))][0] if f('0'+str(i+1)) in J else None; dr = nx-p0 if nx is not None else dr
            ang = np.radians([10,14,12][i]); R = rodr(np.cross(dr, palm+along/np.linalg.norm(along)*.3), ang); A = np.eye(4); A[:3,:3] = R; A[:3,3] = p0-R@p0; M = M@A; T[b] = M.copy()
    hom = np.c_[co, np.ones(n)]; bent = co.copy(); turn = {}
    for i, w in enumerate(wt):
        k = [(b, v) for b, v in w.items() if b in T]
        if not k: continue
        tot = sum(w.values()); R = np.eye(4)*(tot-sum(v for _, v in k)); R += sum(T[b]*v for b, v in k); R /= tot; bent[i] = (R@hom[i])[:3]; turn[i] = R[:3,:3]
    for l, v in enumerate(lv):
        if v in turn: ln[l] = turn[v]@ln[l]; ln[l] /= np.linalg.norm(ln[l])
    def up(b):
        while b not in bone and J[b][2]: b = J[b][2]
        return bone.get(b, 0)
    BW = np.zeros((n, 26))
    for i, w in enumerate(wt):
        for b, v in w.items(): BW[i, up(b)] += v
    ok = BW.sum(1) > 1e-6
    for i in np.where(~ok)[0]: BW[i] = BW[ok][np.linalg.norm(co[ok]-co[i], axis=1).argmin()]
    BW /= BW.sum(1, keepdims=True)+1e-9; bi = np.argsort(-BW, 1)[:, :4]; bw = np.take_along_axis(BW, bi, 1); bw /= bw.sum(1, keepdims=True); bq = np.floor(bw*255).astype(int); bq[:,0] += 255-bq.sum(1)
    # atlas 2048×1024: cuerpo a la izquierda; a la derecha, cabeza (arriba, 640) y pelo (abajo, 384)
    img = lambda k, c: next((f'{d}/{f}' for f in os.listdir(d) if f.lower().endswith(f'_{k}_{c}.tga') or (k == 'head' and f.lower().endswith(f'_head_white_{c}.tga'))), None)
    def tex(k, c, w, h):
        p = img(k, c); a = np.array(Image.open(p).convert('RGBA')) if p else np.zeros((8,8,4),'u1'); return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    C = np.zeros((1024,2048,4),'u1'); C[:, :1024] = tex('body','color',1024,1024); C[:640, 1024:] = tex('head','color',1024,640); C[640:, 1024:] = tex('tools' if 'tools' in parts else 'opacity','color',1024,384)
    # alfa del cuerpo: 255 ropa, 170 piel (para poder teñir la ropa de cada persona)
    hsv = cv2.cvtColor(C[:, :1024, :3], cv2.COLOR_RGB2HSV); face = C[150:330, 1400:1660, :3].reshape(-1,3); fh = np.median(cv2.cvtColor(face[None], cv2.COLOR_RGB2HSV)[0], 0); H, Sx, V = [hsv[...,i].astype(int) for i in range(3)]; skin = ((np.abs(H-fh[0]) < 7)|(H > 172)&(fh[0] < 6)) & (np.abs(Sx-fh[1]) < 55) & (np.abs(V-fh[2]) < 80); skin = cv2.morphologyEx(skin.astype('u1'), cv2.MORPH_OPEN, np.ones((7,7),'u1')); skin = cv2.dilate(skin, np.ones((5,5),'u1')); C[:, :1024, 3] = np.where(skin > 0, 170, 255); C[:640, 1024:, 3] = 170
    Nn = np.zeros((512,1024,3),'u1'); Nn[:] = (128,128,255); Nn[:, :512] = tex('body','normal',512,512)[...,:3]; Nn[:320, 512:] = tex('head','normal',512,320)[...,:3]
    Image.fromarray(C).save(f'{OUT}/{name}.webp', quality=84, alpha_quality=90, method=6); Image.fromarray(Nn).save(f'{OUT}/{name}_n.webp', quality=82, method=6)
    box = {'body': (0,0,.5,1), 'head': (.5,0,.5,.625), 'opacity': (.5,.625,.5,.375), 'tools': (.5,.625,.5,.375), 'helmet': (0,0,1,1)}; L = tl; u = uv[L] % 1.0000001; v = 1-u[:,1]; pm = np.repeat(tm, 3); q = np.array([box[parts[m]] for m in range(len(parts))])[pm]; UV = np.c_[q[:,0]+u[:,0]*q[:,2], q[:,1]+v*q[:,3]]
    rows = np.c_[np.round(bent[lv[L]], 5), np.round(ln[L], 2), np.round(UV, 5), lv[L]*0+pm]; _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); src = lv[L][first]
    base = min(co[:,1].min(), 0) if abs(co[:,1].min()) < .1 else co[:,1].min()
    np.savez(f'{OUT}/{name}.npz', x=0); out = dict(pos=(bent[src]-[0,base,0]).round(5).ravel().tolist(), nor=ln[L][first].round(3).ravel().tolist(), uv=UV[first].round(5).ravel().tolist(), bi=bi[src].ravel().tolist(), bw=bq[src].ravel().tolist(), idx=inv.tolist(), mat=['opacity' if parts[m] == 'tools' else parts[m] for m in tm], R=[J[b][1].round(6).ravel().tolist() for b in NAMES], F=[[(np.array(f[0])-[0,base,0]).round(5).tolist(), (np.array(f[1])-[0,base,0]).round(5).tolist(), f[2]] for f in F], P=[(J[b][0]-[0,base,0]).round(5).tolist() for b in NAMES], alto=float(co[:,1].max()-base))
    json.dump(out, open(f'{OUT}/{name}.json','w')); os.remove(f'{OUT}/{name}.npz'); print(name, 'tri', nt, 'vert', len(src), 'alto', round(out['alto'],2), 'piel', round(float(skin.mean()),2), parts, flush=True)
