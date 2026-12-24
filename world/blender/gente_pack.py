"""Recorta los bucles de anim.npz y los empaqueta: python3 gente_pack.py anim.npz ../public/gente/anim.glz"""
import sys, json, gzip, numpy as np
from scipy.spatial.transform import Rotation as Rot, Slerp
Z = np.load(sys.argv[1]); PAR = [-1,0,1,2,3,4]+[q for s in (0,8) for q in (3,6+s,7+s,8+s,0,10+s,11+s,12+s)]
def fk(R, P, g):
    pos, rr = Z['pos_'+g], Z['ref_'+g]; X = np.zeros((len(P),22,3)); X[:,0] = P*pos[0][1]
    for b in range(1,22): p = PAR[b]; X[:,b] = X[:,p]+R[:,p]@(rr[p].T@(pos[b]-pos[p]))
    return X
# nombre: (toma, desde, hasta, largo mínimo del bucle | 0 = entera, sin bucle)
C = dict(cortar=('c79_01',5,46,14), cavar=('c79_04',18,100,40), cavar2=('c80_05',24,130,40), plantar=('c80_09',72,176,50), rastrillar=('c79_87',18,84,30), empujar=('c80_19',95,200,40), barrer=('c79_55',22,68,18), barrer2=('c80_61',10,95,30), clavar=('c62_07',36,102,24), clavar2=('c62_10',22,225,60), serrar=('c62_03',48,148,30),
    pintar=('c79_43',18,112,40), limpiar=('c79_44',36,96,26), pescar=('c80_12',50,185,50), picar=('c79_10',14,76,24), amasar=('c80_17',30,165,50), cafe=('c79_41',22,122,40), pizarra=('c79_31',16,58,16), violin=('c79_17',18,84,24), lavar=('c79_90',14,138,50), pagar=('c79_16',16,80,0), coger=('c115_06',6,34,0), saludo_mano=('c79_06',4,68,0))
S = ['idle_neutral_01','idle_neutral_04','idle_look_around_01','idle_scratch_head_01','idle_touch_face_01','idle_stretch_arms_01','idle_dust_01','idle_waiting_01','gestic_talk_neutral_01','gestic_talk_neutral_02','gestic_talk_relaxed_01','gestic_talk_excited_01','gestic_listen_neutral_01','gestic_listen_accept_01','gestic_listen_accept_03','gestic_listen_deny_01','gestic_shrug_01','gestic_laugh_low','gestic_laugh_loud','gestic_thoughtful_01','wave_01','wave_02','claphands_01','cheer_01','dancing_neutral','knock_door','sit_chair_idle_neutral_01','sit_chair_idle_look_around','sit_chair_gestic_thoughtful','documents_note']
E = ['quieto','quieto2','mirar','rascarse','cara','estirarse','sacudirse','esperar','hablar','hablar2','hablar3','hablar4','escuchar','asentir','asentir2','negar','hombros','reir','reir2','pensar','saludar','saludar2','aplaudir','celebrar','bailar','llamar','sentado','sentado_mira','sentado_piensa','anotar']
for g in 'mf':
    for s, e in zip(S, E): C[f'{g}_{e}'] = (f'{g}_{s}', 0, 10**6, -1)
    for s, e in (('walk_neutral','andar'),('walk_stroll_01','pasear'),('walk_cool_01','andar2'),('run_neutral','correr')): C[f'{g}_{e}'] = (f'{g}_{s}', 0, 10**6, -2)
LOOP = {'quieto','quieto2','mirar','esperar','hablar','hablar2','hablar3','hablar4','escuchar','bailar','sentado','sentado_mira','sentado_piensa','pensar','anotar','aplaudir'}
def blend(R, P, n):       # el final se funde con el principio
    N = len(P)-n; out = R.copy(); Q = P.copy()
    for i in range(n):
        t = (i+1)/(n+1); t = t*t*(3-2*t); a, b = Rot.from_matrix(R[N+i]), Rot.from_matrix(R[i]); d = (b*a.inv()).as_rotvec(); out[N+i] = (Rot.from_rotvec(d*(1-0*t))*a).as_matrix() if False else (Rot.from_rotvec(d*t)*a).as_matrix(); Q[N+i] = P[N+i]*(1-t)+P[i]*t
    return np.concatenate([out[N:N+n], R[n:N]]), np.concatenate([Q[N:N+n], P[n:N]])
data = b''; head = []
for name, (src, a, b, k) in C.items():
    R, P = Z[src+'_R'][a:b].astype(float), Z[src+'_P'][a:b].astype(float); g = src[0] if src[0] in 'mf' else 'm'; loop = 1; speed = 0; one = name.split('_')[-1] if name[1] == '_' else name
    if k > 0:
        X = fk(R, P, g); rel = X - X[:, :1]*[1,0,1]; V = np.gradient(rel, axis=0); w = np.array([2,1,1,1,1,1]+[1,1,1.5,2,1,1,1,1]*2); N = len(P); best = (9e9,)
        for i in range(N-k):
            j = np.arange(i+k, N); e = (np.linalg.norm(rel[j]-rel[i], axis=2)*w).sum(1) + 1.6*(np.linalg.norm(V[j]-V[i], axis=2)*w).sum(1) - (j-i)*0.006
            q = e.argmin()
            if e[q] < best[0]: best = (e[q], i, j[q])
        _, i, j = best; n = min(5, (j-i)//4); lo = max(0, i-n//2); R, P = R[lo:j+n-(i-lo)], P[lo:j+n-(i-lo)]
        d = P[-1]-P[0]; P = P - np.linspace(0,1,len(P))[:,None]*[d[0],0,d[2]]; P[:, [0,2]] -= P[:, [0,2]].mean(0); m = len(P)-(j-i); R, P = blend(R, P, m) if m > 0 else (R, P); print(f'{name:10s} {src} {i+a}-{j+a} largo {len(P)/15:.1f}s error {best[0]:.2f}')
    elif k == -2: # andar: se quita el avance
        d = P[-1]-P[0]; speed = float(np.hypot(d[0], d[2])/((len(P)-1)/15)); P = P - np.linspace(0,1,len(P))[:,None]*[d[0],0,d[2]]; R, P = R[:-1], P[:-1]; P[:, [0,2]] -= P[:, [0,2]].mean(0)
    elif k == -1:
        loop = int(one in LOOP)
        if loop and len(P) > 170: # largo de más: se corta donde encaja
            X = fk(R, P, g); j = 110+np.linalg.norm(X[110:170]-X[0], axis=2).sum(1).argmin(); R, P = blend(R[:j+8], P[:j+8], 8)
        elif loop: R, P = blend(R, P, 5)
    if not loop: P[:, [0,2]] -= P[0, [0,2]]*1
    n = len(P); q = np.zeros((n, 22, 4))
    for x in range(22):
        L = R[:, x] if x == 0 else np.einsum('nji,njk->nik', R[:, PAR[x]], R[:, x]); q[:, x] = Rot.from_matrix(L).as_quat()
        for f in range(1, n):
            if (q[f, x]*q[f-1, x]).sum() < 0: q[f, x] *= -1
    head.append(dict(n=name, f=n, l=loop, v=round(speed, 4), o=len(data)//2)); data += np.round(np.concatenate([q.reshape(n, -1), P*0.25], 1)*32767).astype('<i2').tobytes()
h = json.dumps(dict(fps=15, padres=PAR, clips=head), separators=(',',':')).encode(); h += b' '*(-len(h) % 4); blob = np.array([len(h)], '<u4').tobytes()+h+data
open(sys.argv[2], 'wb').write(gzip.compress(blob, 9)); print(len(head), 'clips', len(blob)//1000, 'KB →', len(gzip.compress(blob, 9))//1000)
