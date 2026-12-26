"""Esqueleto y pesos de los animales. 1) node tool/mallas_animales.mjs ../public/models/animals.glz mallas.json  2) python3 rig_animales.py  3) node tool/pesos_animales.mjs entrada.glz pesos.json salida.glz
Saca pesos.json (4 huesos por vértice) y esqueletos.js (va en src/world/animales/).
Cada articulación va en metros sobre el modelo centrado: y altura, z hacia delante. La x y la z de las patas salen de la propia malla, cortándola a cada altura."""
import json, sys, os, numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); M = json.load(open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'mallas.json')))
# cuerpo: puntos [y, z] de cadera, lomo, cruz, base del cuello, medio cuello, nuca y hocico; cola: puntos; patas: hombro/cadera y codo/rodilla en [y, z, x], y alturas de carpo o corvejón y de menudillo
C = {
 'cow':       dict(body=[(.88,-.60),(.86,-.05),(.86,.38),(.88,.58),(.90,.74),(.98,.88),(.76,1.20)], tail=[(1.02,-.84),(.84,-.90),(.62,-1.04),(.46,-1.20)], front=[(.74,.40,.17),(.52,.30,.17),.25,.07], hind=[(.82,-.60,.15),(.58,-.52,.19),.33,.08], r=.28, neckr=.17, leg=.075, ears=(.13,.27,1.07,.86,.10), xt=.05),
 'cow_black': dict(body=[(1.16,-.80),(1.12,-.10),(1.14,.32),(1.20,.52),(1.24,.68),(1.36,.84),(1.10,1.18)], tail=[(1.30,-1.02),(1.05,-1.12),(.75,-1.16),(.36,-1.20)], front=[(1.02,.38,.18),(.78,.22,.20),.42,.12], hind=[(1.12,-.80,.16),(.80,-.72,.22),.46,.12], r=.32, neckr=.17, leg=.08, ears=(.13,.26,1.50,.84,.09), xt=.05),
 'bull':      dict(body=[(1.20,-.78),(1.16,-.10),(1.20,.38),(1.26,.62),(1.28,.78),(1.38,.94),(1.02,1.24)], tail=[(1.38,-1.02),(1.15,-1.20),(.85,-1.24),(.45,-1.24)], front=[(1.06,.42,.20),(.82,.24,.22),.48,.14], hind=[(1.18,-.78,.18),(.86,-.68,.24),.54,.15], r=.38, neckr=.24, leg=.10, ears=(.16,.30,1.40,.92,.10), xt=.07),
 'horse':     dict(body=[(1.32,-.66),(1.24,-.10),(1.28,.38),(1.36,.56),(1.58,.74),(1.80,.90),(1.44,1.20)], tail=[(1.52,-.94),(1.20,-1.04),(.85,-1.06),(.40,-1.12)], front=[(1.16,.46,.16),(.92,.28,.17),.52,.18], hind=[(1.28,-.66,.16),(.98,-.54,.21),.60,.20], r=.36, neckr=.17, leg=.085, ears=(.04,.16,1.94,.92,.10), xt=.13),
 'stag':      dict(body=[(.94,-.56),(.88,-.08),(.94,.28),(1.04,.44),(1.30,.58),(1.58,.66),(1.50,.94)], tail=[(1.02,-.76),(.92,-.86),(.78,-.88),(.68,-.88)], front=[(.88,.34,.14),(.70,.22,.15),.38,.10], hind=[(.92,-.56,.13),(.70,-.48,.18),.44,.10], r=.28, neckr=.13, leg=.06, ears=(.10,.30,1.62,.62,.08), xt=.05),
 'doe':       dict(body=[(.92,-.46),(.86,-.08),(.90,.24),(1.00,.40),(1.20,.50),(1.42,.58),(1.36,.78)], tail=[(1.00,-.68),(.97,-.72),(.95,-.76),(.94,-.80)], front=[(.86,.32,.11),(.66,.20,.13),.36,.07], hind=[(.90,-.46,.11),(.68,-.40,.15),.43,.08], r=.24, neckr=.10, leg=.055, ears=(.08,.2,1.50,.45,.07), xt=.03),
 'sheep':     dict(body=[(.56,-.34),(.54,-.04),(.56,.18),(.60,.30),(.64,.38),(.74,.46),(.63,.65)], tail=[(.68,-.50),(.62,-.56),(.55,-.62),(.51,-.66)], front=[(.48,.24,.10),(.35,.16,.09),.20,.055], hind=[(.53,-.35,.09),(.37,-.32,.10),.23,.06], r=.19, neckr=.12, leg=.05, ears=(.09,.22,.77,.44,.06), xt=.05),
 'goat':      dict(body=[(.50,-.34),(.46,-.04),(.49,.18),(.52,.29),(.58,.38),(.70,.46),(.59,.60)], tail=[(.58,-.44),(.53,-.50),(.50,-.55),(.48,-.61)], front=[(.45,.23,.08),(.33,.15,.075),.185,.055], hind=[(.48,-.34,.075),(.34,-.30,.09),.215,.06], r=.16, neckr=.09, leg=.04, ears=(.07,.16,.72,.47,.05), xt=.04),
 'wolf':      dict(body=[(.67,-.32),(.62,-.03),(.62,.20),(.66,.34),(.73,.44),(.83,.53),(.70,.76)], tail=[(.68,-.46),(.58,-.57),(.42,-.66),(.21,-.74)], front=[(.56,.26,.085),(.39,.20,.10),.17,.05], hind=[(.62,-.30,.08),(.43,-.22,.10),.21,.055], r=.17, neckr=.12, leg=.045, ears=(.03,.09,.86,.52,.06), xt=.06, tr=.085),
 'bear':      dict(body=[(.72,-.60),(.70,-.06),(.74,.36),(.80,.56),(.86,.70),(.93,.80),(.92,1.0)], tail=[(.70,-.80),(.66,-.84),(.62,-.87),(.58,-.90)], front=[(.62,.36,.16),(.42,.25,.18),.14,.06], hind=[(.66,-.60,.16),(.42,-.50,.18),.2,.07], r=.30, neckr=.19, leg=.09, ears=(.06,.15,.98,.72,.08), xt=.04, tr=.05, mus=(2.3, 1.7), ing=(.12, -.36, .36),
              patas=dict(di=[(.17,.62,.34),(.18,.42,.21),(.17,.14,.065),(.155,.06,.10),(.15,0,.24)], dd=[(-.17,.62,.40),(-.18,.42,.31),(-.165,.14,.45),(-.16,.06,.52),(-.16,0,.70)],
                         ti=[(.16,.66,-.62),(.19,.44,-.56),(.175,.21,-.90),(.175,.075,-.92),(.18,0,-.80)], td=[(-.16,.66,-.58),(-.18,.44,-.44),(-.18,.21,-.62),(-.175,.075,-.63),(-.17,0,-.40)])),
 'dog':       dict(body=[(.55,-.30),(.53,-.04),(.52,.16),(.58,.25),(.66,.31),(.76,.36),(.72,.54)], tail=[(.60,-.42),(.52,-.46),(.42,-.49),(.30,-.53)], front=[(.48,.20,.08),(.36,.12,.085),.14,.05], hind=[(.53,-.32,.08),(.37,-.27,.10),.20,.06], r=.15, neckr=.10, leg=.042, ears=(.07,.12,.73,.32,.07), xt=.04,
              # modelado a medio paso: cada pata tiene su sitio
              patas=dict(di=[(.085,.48,.20),(.085,.36,.13),(.08,.14,.243),(.08,.085,.32),(.08,.068,.385)], dd=[(-.08,.48,.20),(-.085,.36,.10),(-.081,.14,-.012),(-.081,.05,-.022),(-.081,0,.046)],
                         ti=[(.075,.53,-.32),(.08,.37,-.27),(.073,.20,-.374),(.072,.07,-.32),(.072,.035,-.245)], td=[(-.075,.53,-.32),(-.08,.37,-.27),(-.07,.20,-.347),(-.071,.06,-.30),(-.071,.027,-.228)])),
}
WALK = ['pelvis','lomo','cruz','cuello1','cuello2','cabeza','oreja_i','oreja_d','cola1','cola2','cola3'] + [f'{l}_{p}' for l in ('ti','di','td','dd') for p in ('a','b','c','p')]   # t trasera, d delantera; i izquierda (+x), d derecha

def soldar(ps):
    P = np.concatenate([np.array(q['p']).reshape(-1,3) for q in ps]); o = 0; F = []
    for q in ps: F.append(np.array(q['i']).reshape(-1,3)+o); o += len(q['p'])//3
    F = np.concatenate(F); lo, hi = P.min(0), P.max(0); P = P - [(lo[0]+hi[0])/2, lo[1], (lo[2]+hi[2])/2]
    k = np.unique(np.round(P,4), axis=0, return_inverse=True)[1].ravel(); m = k.max()+1; G = k[F]; Q = np.zeros((m,3)); Q[k] = P
    e = np.concatenate([G[:,[0,1]],G[:,[1,2]],G[:,[2,0]]]); A = coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(m,m)).tocsr(); A.data[:] = 1; A.setdiag(0)
    return P, F, k, Q, G, A, connected_components(A, directed=False)[1]

def corte(Q, G, y, cond):
    """centro (x, z) de la sección de la malla a la altura y, solo aristas que cumplan cond(punto)"""
    out = []
    for a, b in ((0,1),(1,2),(2,0)):
        p, q = Q[G[:,a]], Q[G[:,b]]; s = (p[:,1]-y)*(q[:,1]-y) < 0; t = ((y-p[s,1])/(q[s,1]-p[s,1]))[:,None]; c = p[s]+(q[s]-p[s])*t; out.append(c)
    c = np.concatenate(out); c = c[cond(c)]
    return ((c[:,0].min()+c[:,0].max())/2, (c[:,2].min()+c[:,2].max())/2) if len(c) else None

def seg(P, a, b):
    a, b = np.array(a,float), np.array(b,float); d = b-a; t = np.clip(((P-a)@d)/max(1e-9,d@d),0,1); return np.linalg.norm(P-(a+t[:,None]*d),axis=1), t

def alisar(W, A, n, fijo=None):
    D = np.asarray(A.sum(1)).ravel(); T = diags(1/np.maximum(D,1))@A
    for _ in range(n): X = .45*W+.55*(T@W); W = X if fijo is None else np.where(fijo[:,None], W, X)
    return W

def cuadrupedo(name):
    c = C[name]; P, F, k, Q, G, A, isl = soldar(M[name]); sz = np.bincount(isl); main = isl == np.argmax(sz); H = Q[:,1].max()
    hip, lom, cru, nb, nm, poll, muz = [np.array([0,y,z]) for y,z in c['body']]; tail = [np.array([0,y,z]) for y,z in c['tail']]
    J = {'pelvis':hip,'lomo':lom,'cruz':cru,'cuello1':nb,'cuello2':nm,'cabeza':poll,'hocico':muz,'cola1':tail[0],'cola2':tail[1],'cola3':tail[2],'cola_fin':tail[3]}
    zmid = (c['front'][0][1]+c['hind'][0][1])/2; legs = {}
    for l, fr, s in (('ti',0,1),('di',1,1),('td',0,-1),('dd',1,-1)):
        if 'patas' in c:
            legs[l] = [np.array(q,float) for q in c['patas'][l]]
            for q_, q in zip(('a','b','c','p','fin'), legs[l]): J[f'{l}_{q_}'] = q
            continue
        top, kn, yc, yf = c['front'] if fr else c['hind']; cond = lambda q: (np.sign(q[:,0])==s)&((q[:,2]>zmid) if fr else (q[:,2]<zmid))&((np.abs(q[:,0])>c['xt']) if not fr else True)
        cc = corte(Q[:],G,yc,cond); cf = corte(Q,G,yf,cond); low = Q[(Q[:,1]<H*.02+Q[main&(np.sign(Q[:,0])==s)&((Q[:,2]>zmid)==bool(fr))&(Q[:,1]<H*.3)][:,1].min())&(np.sign(Q[:,0])==s)&((Q[:,2]>zmid)==bool(fr))]
        a = np.array([s*top[2],top[0],top[1]]); b = np.array([s*kn[2],kn[0],kn[1]]); d = np.array([cc[0],yc,cc[1]]); f = np.array([cf[0],yf,cf[1]]); p = np.array([(low[:,0].min()+low[:,0].max())/2,low[:,1].min(),low[:,2].max()])
        legs[l] = [a,b,d,f,p]
        for n, q in zip('abcp', (a,b,d,f)): J[f'{l}_{n}'] = q
        J[f'{l}_fin'] = p
    ex0, ex1, ey, ez, er = c['ears']; J['oreja_i'] = np.array([ex0,ey,ez]); J['oreja_d'] = np.array([-ex0,ey,ez])
    # etiqueta de cada vértice: el hueso más cercano en proporción a su grosor
    n = len(Q); D = np.full((n,len(WALK)), 9e9); I = {b:i for i,b in enumerate(WALK)}; r = c['r']; nr = c['neckr']; lr = c['leg']
    def pon(b, a, e, rad, cond=None): d,_ = seg(Q,a,e); d = d/rad; D[:,I[b]] = np.where(cond, np.minimum(D[:,I[b]],d), D[:,I[b]]) if cond is not None else np.minimum(D[:,I[b]],d)
    pon('pelvis', hip, tail[0]*[0,1,.86], r); pon('pelvis', hip, hip+(lom-hip)*.45, r); pon('lomo', hip+(lom-hip)*.55, lom+(cru-lom)*.45, r); pon('cruz', lom+(cru-lom)*.55, nb, r*1.02)
    pon('cuello1', nb+(nm-nb)*.25, nm, nr*1.15); pon('cuello2', nm, nm+(poll-nm)*.8, nr); pon('cabeza', poll, muz, nr*.95); zh = nm[2]+(poll[2]-nm[2])*.75
    onhead = (Q[:,2] > zh)
    far = np.abs(Q[:,0]) < c['xt']*1.5
    for i,b in enumerate(('cola1','cola2','cola3')): pon(b, tail[i], tail[i+1], c.get('tr', lr*.75), far & (Q[:,2] < tail[0][2]+.02*H) & (Q[:,1] < tail[0][1]+.08*H))
    bel = {}
    for l,(a,b,d,f,p) in legs.items():
        s = 1 if l[1]=='i' else -1; fr = l[0]=='d'; side = (np.sign(Q[:,0])==s); z = (Q[:,2]>zmid) if fr else (Q[:,2]<zmid); ok = side & z & (Q[:,1] < a[1]+.05*H)
        wide = ok & (np.abs(Q[:,0]) > abs(b[0])*(.5 if fr else .45))
        pon(f'{l}_a', a, b, lr*c.get('mus', (2.7, 1.9))[fr], wide & (((Q[:,2] > c['ing'][0]) if fr else (Q[:,2] < c['ing'][1])) | (Q[:,1] < c['ing'][2]) if 'ing' in c else True)); pon(f'{l}_b', b, d, lr*(1.15 if fr else 1.35), ok & (Q[:,1] < b[1]+.06*H) & ((np.abs(Q[:,0])>c['xt']))); pon(f'{l}_c', d, f, lr, ok & (Q[:,1] < d[1]+.08*H)); pon(f'{l}_p', f, (f+p)/2, lr*1.15, ok & (Q[:,1] < f[1]*1.7))
    lab = D.argmin(1)
    # la cabeza, con sus cuernos, es de una pieza
    W = np.eye(len(WALK))[lab]
    # por debajo del corvejón o del carpo no hay más que pata
    W[~main] = 0; Am = A
    W = alisar(W, Am, 5 if n > 900 else 4); hoofs = np.zeros(n,bool)
    # orejas: giran desde su raíz
    for b,s in (('oreja_i',1),('oreja_d',-1)):
        w = np.clip((s*Q[:,0]-ex0)/(ex1-ex0)*2.2,0,1)*(np.hypot(Q[:,1]-ey,Q[:,2]-ez) < er*1.35) if ex1-ex0 > .05 and name not in ('horse', 'wolf', 'bear') else np.clip((Q[:,1]-ey+.03)/.06,0,1)*(s*Q[:,0]>0)*(np.hypot(Q[:,0]-s*(ex0+ex1)/2,Q[:,2]-ez) < er)
        if name == 'dog': w = np.clip((s*Q[:,0]-ex0)/.02,0,1)*np.clip((ey+.07-Q[:,1])/.05,0,1)*(np.hypot(Q[:,1]-ey,Q[:,2]-ez) < er*1.4)
        W *= (1-w)[:,None]; W[:,I[b]] += w
    # piezas sueltas (ojos, cuernos, crin, pelo de la cola)
    t = cKDTree(Q[main])
    for i in np.unique(isl[~main]):
        v = isl == i
        if name == 'horse' and Q[v][:,2].max() < tail[0][2]+.15:
            for q in np.where(v)[0]: d = [seg(Q[q:q+1],tail[j],tail[j+1])[0][0] for j in range(3)]; w = 1/np.maximum(d,.01)**4; W[q] = 0; W[q,[I['cola1'],I['cola2'],I['cola3']]] = w/w.sum()
        elif Q[v][:,2].mean() > poll[2]-.12*H: W[v] = 0; W[v,I['cabeza']] = 1
        else: W[v] = W[main][t.query(Q[v])[1]]
    W /= W.sum(1,keepdims=True); lb = W.argmax(1); J['_suelo'] = np.array([min(Q[(lb==I[b])&(np.abs(Q[:,0])<c['xt']*1.6+.03)][:,1].min() for b in g) for g in (('cruz',),('lomo',),('pelvis',))])
    return P, k, W, J, WALK, Q, G

AVES = ['cuerpo','cuello1','cuello2','cabeza','cola','ala_i','ala_d'] + [f'{l}_{p}' for l in 'id' for p in 'abp']
B = {   # cuerpo, base del cuello, medio, nuca, pico; cola; pata: rodilla escondida, tobillo, pie
 'hen':     dict(body=(.18,.0), neck=[(.24,.09),(.31,.12),(.375,.145)], beak=(.365,.205), tail=(.25,-.08), leg=[(.115,.0),(.075,.0)], legx=.045, r=.085, neckr=.035, lr=.013),
 'rooster': dict(body=(.12,.18), neck=[(.17,.20),(.21,.22),(.25,.24)], beak=(.255,.275), tail=(.16,.10), leg=[(.07,.165),(.052,.16)], legx=.025, r=.06, neckr=.03, lr=.012),
 'gull':    dict(body=(.25,.02), neck=[(.35,.12),(.41,.14),(.46,.145)], beak=(.455,.24), tail=(.19,-.12), leg=[(.18,.05),(.15,.045)], legx=.04, r=.10, neckr=.045, lr=.014),
 'duck':    dict(body=(.06,.0), neck=[(.10,.115),(.13,.115),(.175,.125)], beak=(.16,.20), tail=(.10,-.15), leg=None, legx=.03, r=.075, neckr=.032, lr=.01),
}
def ave(name):
    c = B[name]; P,F,k,Q,G,A,isl = soldar(M[name]); n = len(Q); I = {b:i for i,b in enumerate(AVES)}; D = np.full((n,len(AVES)),9e9); v3 = lambda q: np.array([0,q[0],q[1]])
    xc = 0 if name != 'duck' else -.0; body = v3(c['body']); nk = [v3(q) for q in c['neck']]; bk = v3(c['beak']); tl = v3(c['tail']); J = {'cuerpo':body,'cuello1':nk[0],'cuello2':nk[1],'cabeza':nk[2],'hocico':bk,'cola':tl,'cola_fin':np.array([0,Q[Q[:,2].argmin()][1],Q[:,2].min()])}
    def pon(b,a,e,rad,cond=None): d,_ = seg(Q,a,e); d = d/rad; D[:,I[b]] = np.where(cond,np.minimum(D[:,I[b]],d),D[:,I[b]]) if cond is not None else np.minimum(D[:,I[b]],d)
    r,nr,lr = c['r'],c['neckr'],c['lr']; top = nk[0][1]
    pon('cuerpo',body,nk[0]*[1,.95,.7],r); pon('cuerpo',body,tl,r); pon('cuello1',nk[0],nk[1],nr*1.2,Q[:,1]>top-.02); pon('cuello2',nk[1],nk[2],nr,Q[:,1]>nk[1][1]-.04); pon('cabeza',nk[2],bk,nr*1.1,Q[:,1]>nk[1][1]); pon('cola',tl+(J['cola_fin']-tl)*.2,J['cola_fin'],r*.5,Q[:,2]<tl[2])
    J['ala_i'] = np.array([r*.75,body[1]+r*.6,nk[0][2]*.6]); J['ala_d'] = J['ala_i']*[-1,1,1]
    for l,s in (('i',1),('d',-1)):
        for p in 'abp': J[f'{l}_{p}'] = np.array([s*c['legx'],.05,0])
        J[f'{l}_fin'] = np.array([s*c['legx'],0,.03])
        if not c['leg']: continue
        kn, an = c['leg']; side = np.sign(Q[:,0]-xc)==s; foot = Q[side&(Q[:,1]<.02)]; ax = corte(Q,G,(an[0]+.02)/2,lambda q:(np.sign(q[:,0])==s)); x = ax[0]; J[f'{l}_a'] = np.array([x*.9,kn[0],kn[1]]); J[f'{l}_b'] = np.array([x,an[0],ax[1] if name=='hen' else an[1]])
        ft = corte(Q,G,.022,lambda q:(np.sign(q[:,0])==s)); J[f'{l}_p'] = np.array([ft[0],.018,ft[1] if name!='gull' else ft[1]-.012]); J[f'{l}_fin'] = np.array([foot[:,0].mean(),0,foot[:,2].max()])
        low = side&(Q[:,1]<an[0]+.012); pon(f'{l}_b',J[f'{l}_b'],J[f'{l}_p'],lr,low); pon(f'{l}_p',J[f'{l}_p'],J[f'{l}_fin'],lr*1.6,side&(Q[:,1]<.03)); pon(f'{l}_a',J[f'{l}_a'],J[f'{l}_b'],lr*1.5,side&(Q[:,1]<an[0]+.02))
    W = np.eye(len(AVES))[D.argmin(1)]; W = alisar(W,A,2)
    big = np.argmax(np.bincount(isl)); main = isl==big; t = cKDTree(Q[main])
    for i in np.unique(isl[~main]):
        v = isl==i; m = Q[v].mean(0)
        if m[1] < .06 and c['leg']: continue        # uñas y patas sueltas: ya tienen su hueso
        if name=='gull' and Q[v][:,1].min()<.02: continue
        if name=='rooster' and v.sum()==48 and abs(m[0])>.02 and m[2]>.1: W[v]=0; W[v,I['ala_i' if m[0]>0 else 'ala_d']] = 1; continue
        if m[2] < tl[2] and name!='duck': W[v]=0; w=np.clip((tl[2]-Q[v][:,2])/.03,0,1); W[v,I['cola']]=w; W[v,I['cuerpo']]+=1-w; continue
        W[v] = W[main][t.query(m[None])[1][0]] if v.sum()<60 else W[main][t.query(Q[v])[1]]
    W /= W.sum(1,keepdims=True); return P,k,W,J,AVES,Q,G

VUELO = ['cuerpo','cabeza','cola'] + [f'ala_{l}{i}' for l in 'id' for i in (1,2,3)]
V = { 'eagle': dict(body=(.10,.10), head=(.14,.33), tail=(.14,-.13), wing=[(.05,.17,.20),(.17,.32,.22),(.36,.58,.26)], tip=(.67,.95,.36)),
      'gull_fly': dict(body=(.09,.05), head=(.12,.17), tail=(.055,-.17), wing=[(.05,.135,.08),(.24,.16,.14),(.34,.215,.10)], tip=(.44,.42,.18)) }
def volador(name):
    c = V[name]; P,F,k,Q,G,A,isl = soldar(M[name]); n = len(Q); I = {b:i for i,b in enumerate(VUELO)}; J = {'cuerpo':np.array([0,*c['body']]),'cabeza':np.array([0,*c['head']]),'cola':np.array([0,*c['tail']])}; W = np.zeros((n,len(VUELO)))
    S = lambda t: np.clip(t,0,1)**2*(3-2*np.clip(t,0,1)); x = np.abs(Q[:,0]); w1,w2,w3 = c['wing']; J['cola_fin'] = np.array([0,c['tail'][0],Q[:,2].min()]); J['hocico'] = np.array([0,c['head'][0]-.03,Q[Q[:,1]<.25][:,2].max()])
    for l,s in (('i',1),('d',-1)):
        for i,w in enumerate(c['wing']): J[f'ala_{l}{i+1}'] = np.array([s*w[0],w[1],w[2]])
        J[f'ala_{l}_fin'] = np.array([s*c['tip'][0],c['tip'][1],c['tip'][2]])
    up = Q[:,1] > c['body'][0]-.01; a = S((x-w1[0]*.8)/(w1[0]*1.3))*up; b = S((x-w2[0]*.82)/(w2[0]*.4)); d = S((x-w3[0]*.86)/(w3[0]*.3))
    if name=='gull_fly': a = np.where((isl!=np.argmax(np.bincount(isl)))&(x<.1)&(Q[:,1]<.06),0,a)
    for l,s in (('i',1),('d',-1)): m = Q[:,0]*s>0; W[m,I[f'ala_{l}1']] = (a*(1-b))[m]; W[m,I[f'ala_{l}2']] = (a*b*(1-d))[m]; W[m,I[f'ala_{l}3']] = (a*b*d)[m]
    rest = 1-W.sum(1); h = S((Q[:,2]-c['head'][1]+.03)/.06)*(Q[:,1]<.26); t = S((c['tail'][1]+.02-Q[:,2])/.05)*(Q[:,1]>.04); W[:,0] = rest*(1-h)*(1-t); W[:,1] = rest*h; W[:,2] = rest*(1-h)*t; W /= W.sum(1,keepdims=True); return P,k,W,J,VUELO,Q,G

def suelto(name):       # gato sentado y conejo: articulaciones a medida
    P,F,k,Q,G,A,isl = soldar(M[name]); n = len(Q); S = lambda t: np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
    if name=='cat':
        N = ['pelvis','lomo','cruz','cuello1','cabeza','oreja_i','oreja_d','cola1','cola2','cola3','di_a','di_b','di_p','dd_a','dd_b','dd_p']; J = dict(pelvis=(0,.08,-.10),lomo=(0,.16,-.04),cruz=(0,.23,.05),cuello1=(0,.28,.11),cabeza=(0,.31,.14),hocico=(0,.31,.27),oreja_i=(.035,.40,.19),oreja_d=(-.035,.40,.19),cola1=(0,.09,-.16),cola2=(0,.11,-.21),cola3=(0,.14,-.25),cola_fin=(0,.17,-.265))
        for l,s in (('di',1),('dd',-1)): J[f'{l}_a']=(s*.055,.20,.08); J[f'{l}_b']=(s*.06,.105,.09); J[f'{l}_p']=(s*.057,.03,.15); J[f'{l}_fin']=(s*.057,0,.19)
        I={b:i for i,b in enumerate(N)}; D=np.full((n,len(N)),9e9); q=lambda b:np.array(J[b],float)
        def pon(b,a,e,rad,cond=None): d,_=seg(Q,a,e); d=d/rad; D[:,I[b]]=np.where(cond,np.minimum(D[:,I[b]],d),D[:,I[b]]) if cond is not None else np.minimum(D[:,I[b]],d)
        pon('pelvis',q('pelvis'),q('pelvis')+[0,.02,.12],.10); pon('lomo',q('lomo'),(q('lomo')+q('cruz'))/2,.10); pon('cruz',(q('lomo')+q('cruz'))/2,q('cruz'),.08); pon('cuello1',q('cuello1')-[0,.02,.03],q('cuello1'),.07); pon('cabeza',q('cabeza')+[0,.03,.03],q('hocico'),.065,Q[:,1]>.25)
        for a,b in (('cola1','cola2'),('cola2','cola3'),('cola3','cola_fin')): pon(a,q(a),q(b),.02,Q[:,2]<-.15)
        for l,s in (('di',1),('dd',-1)):
            o=(np.sign(Q[:,0])==s)&(Q[:,2]>.06)&(np.abs(Q[:,0])>.022); pon(l+'_a',q(l+'_a'),q(l+'_b'),.035,o&(Q[:,1]<.17)); pon(l+'_b',q(l+'_b'),q(l+'_p'),.028,o&(Q[:,1]<.115)); pon(l+'_p',q(l+'_p'),q(l+'_fin'),.03,o&(Q[:,1]<.05)&(Q[:,2]>.11))
        W=alisar(np.eye(len(N))[D.argmin(1)],A,3)
        for b,s in (('oreja_i',1),('oreja_d',-1)): w=S((Q[:,1]-.385)/.03)*(np.sign(Q[:,0])==s)*(np.abs(Q[:,0])>.012); W*=(1-w)[:,None]; W[:,I[b]]+=w
    else:
        N=['pelvis','lomo','cruz','cuello1','cabeza','oreja_i','oreja_d','cola1']+[f'{l}_{p}' for l in ('ti','di','td','dd') for p in ('a','b','p')]; J=dict(pelvis=(0,.10,-.11),lomo=(0,.12,-.03),cruz=(0,.13,.05),cuello1=(0,.17,.09),cabeza=(0,.205,.115),hocico=(0,.21,.21),oreja_i=(.02,.262,.12),oreja_d=(-.02,.262,.12),cola1=(0,.08,-.165),cola_fin=(0,.075,-.21))
        for l,s in (('d',1),('d',-1)): e=l+('i' if s>0 else 'd'); J[e+'_a']=(s*.025,.09,.075); J[e+'_b']=(s*.027,.05,.055); J[e+'_p']=(s*.027,.012,.06); J[e+'_fin']=(s*.027,0,.085)
        for s in (1,-1): e='t'+('i' if s>0 else 'd'); J[e+'_a']=(s*.04,.095,-.11); J[e+'_b']=(s*.043,.075,-.0); J[e+'_p']=(s*.043,.022,-.10); J[e+'_fin']=(s*.043,.0,.035)
        I={b:i for i,b in enumerate(N)}; D=np.full((n,len(N)),9e9); q=lambda b:np.array(J[b],float); out=np.abs(Q[:,0])>.0385
        def pon(b,a,e,rad,cond=None): d,_=seg(Q,a,e); d=d/rad; D[:,I[b]]=np.where(cond,np.minimum(D[:,I[b]],d),D[:,I[b]]) if cond is not None else np.minimum(D[:,I[b]],d)
        pon('pelvis',q('pelvis')-[0,0,.03],q('pelvis')+[0,0,.03],.07); pon('lomo',q('lomo')-[0,0,.03],q('lomo')+[0,0,.03],.07); pon('cruz',q('cruz')-[0,0,.02],q('cruz')+[0,.01,.02],.065); pon('cuello1',q('cuello1'),q('cabeza'),.045,Q[:,1]>.13); pon('cabeza',q('cabeza'),q('hocico'),.045,Q[:,1]>.165); pon('cola1',q('cola1'),q('cola_fin'),.03,Q[:,2]<-.16)
        for s,e in ((1,'i'),(-1,'d')):
            o=np.sign(Q[:,0])==s; pon('d'+e+'_a',q('d'+e+'_a'),q('d'+e+'_b'),.02,o&(Q[:,1]<.075)&(Q[:,2]>.03)); pon('d'+e+'_b',q('d'+e+'_b'),q('d'+e+'_p'),.018,o&(Q[:,1]<.052)&(Q[:,2]>.03)); pon('d'+e+'_p',q('d'+e+'_p'),q('d'+e+'_fin'),.02,o&(Q[:,1]<.02)&(Q[:,2]>.045))
        W=alisar(np.eye(len(N))[D.argmin(1)],A,2)
        for i in np.unique(isl):       # muslo y pie traseros son una pieza aparte
            v=isl==i
            if v.sum()==93: e='ti' if Q[v][:,0].mean()>0 else 'td'; f=S((.052-Q[v][:,1])/.02)*S((Q[v][:,2]+.115)/.02); W[v]=0; W[v,I[e+'_p']]=f; W[v,I[e+'_a']]=(1-f)
            elif v.sum()==66: W[v]=0; W[v,I['cola1']]=1
            elif Q[v][:,1].min()>.2: W[v]=0; W[v,I['cabeza']]=1
        for b,s in (('oreja_i',1),('oreja_d',-1)): w=S((Q[:,1]-.262)/.015)*(np.sign(Q[:,0])==s); W*=(1-w)[:,None]; W[:,I[b]]+=w
    W/=W.sum(1,keepdims=True); return P,k,W,{a:np.array(b,float) for a,b in J.items()},N,Q,G

out, js = {}, {}; DEST = sys.argv[2] if len(sys.argv) > 2 else HERE
for name in M:
    P,k,W,J,N,Q,G = (cuadrupedo if name in C else ave if name in B else volador if name in V else suelto)(name)
    W = W[k]; top = np.argsort(-W,axis=1)[:,:4]; w = np.take_along_axis(W,top,1); w /= w.sum(1,keepdims=True); q = np.round(w*255).astype(int); q[:,0] += 255-q.sum(1)
    out[name] = dict(j=top.ravel().tolist(), w=q.ravel().tolist()); js[name] = dict(bones=N, joints={a:[round(float(x),4) for x in b] for a,b in J.items()})
    use = np.bincount(W.argmax(1),minlength=len(N)); print(name, len(P), ' '.join(f'{b}:{u}' for b,u in zip(N,use)))
json.dump(out, open(os.path.join(DEST,'pesos.json'),'w'))
open(os.path.join(DEST,'esqueletos.js'),'w').write('// Generado por blender/rig_animales.py: huesos de cada especie y sus articulaciones en reposo [x, y, z], en metros sobre el modelo centrado (z hacia delante).\nexport const RIGS = {\n' + ',\n'.join(f"    {n}: {json.dumps(v,separators=(',',':'))}" for n,v in js.items()) + '\n}\n')
