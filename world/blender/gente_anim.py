"""Animaciones de la gente: capturas de Rocketbox (gestos, charlas, andar) y de CMU (cavar, serrar, martillear, rastrillar, pescar…).
python3 gente_anim.py <carpeta con los .fbx de Rocketbox> <carpeta con los .bvh y bvh.py> <salida>  → anim.npz: giros globales de 23 huesos y cadera, a 15 fotogramas/s, en bucle"""
import os, sys, math, glob, numpy as np, bpy
from mathutils import Matrix, Quaternion, Vector
RB, CMU, OUT = sys.argv[1:4]; sys.path.insert(0, CMU); from bvh import load as load_bvh
B = ['Pelvis','Spine','Spine1','Spine2','Neck','Head'] + [f'{s} {p}' for s in 'LR' for p in ('Clavicle','UpperArm','Forearm','Hand','Thigh','Calf','Foot','Toe0')]; NAMES = ['Bip01 ' + b for b in B]
PARENT = [-1,0,1,2,3,4] + [q for s in (0,8) for q in (3,6+s,7+s,8+s,0,10+s,11+s,12+s)]
AX = np.array([[1,0,0],[0,0,1],[0,-1,0]], float)      # Blender (Z arriba, mira a -Y) → juego (Y arriba, mira a +Z)
def fbx(p):
    before = set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=p); return [o for o in bpy.data.objects if o not in before]
def m3(m): return np.array(m.to_quaternion().normalized().to_matrix())
def rest(a): W = a.matrix_world; return np.array([AX @ m3(W @ a.data.bones[n].matrix_local) for n in NAMES]), np.array([AX @ np.array((W @ a.data.bones[n].matrix_local).to_translation()) for n in NAMES])
if __name__ == '__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    ref = {}
    for g, n in (('m','Male_Adult_05'),('f','Female_Adult_01')):
        o = fbx(f'{RB}/{n}/{n}.fbx'); a = next(q for q in o if q.type == 'ARMATURE'); ref[g] = rest(a) + ({b.name: np.array(AX @ np.array((a.matrix_world @ b.matrix_local).to_translation())) for b in a.data.bones},)
        for q in o: bpy.data.objects.remove(q)
    clips = {}
    for p in sorted(glob.glob(RB + '/*.fbx')):
        n = os.path.basename(p)[:-8]; g = n[0]; sc.render.fps = 30; o = fbx(p); a = next(q for q in o if q.type == 'ARMATURE'); f0, f1 = (int(v) for v in a.animation_data.action.frame_range); R = []; P = []
        for f in range(f0, f1 + 1, 2):
            sc.frame_set(f); W = a.matrix_world; R.append([AX @ m3(W @ a.pose.bones[b].matrix) for b in NAMES]); P.append(AX @ np.array((W @ a.pose.bones['Bip01 Pelvis'].matrix).to_translation()))
        for q in o: bpy.data.objects.remove(q)
        for q in list(bpy.data.actions): bpy.data.actions.remove(q)
        R, P = np.array(R), np.array(P); clips[n] = (R, P / ref[g][1][0][1]); print(n, len(P), 'avance', (P[-1] - P[0]).round(2), flush=True)
    # ── CMU sobre el esqueleto de referencia
    MAP = {'Pelvis':'Hips','Spine':'LowerBack','Spine1':'Spine','Spine2':'Spine1','Neck':'Neck','Head':'Head'}
    for s, S in (('L','Left'),('R','Right')): MAP.update({f'{s} Clavicle':S+'Shoulder',f'{s} UpperArm':S+'Arm',f'{s} Forearm':S+'ForeArm',f'{s} Hand':S+'Hand',f'{s} Thigh':S+'UpLeg',f'{s} Calf':S+'Leg',f'{s} Foot':S+'Foot',f'{s} Toe0':S+'ToeBase'})
    NEXT = {f'{s} {a}': f'{s} {b}' for s in 'LR' for a, b in (('UpperArm','Forearm'),('Forearm','Hand'),('Hand','Finger2'),('Thigh','Calf'),('Calf','Foot'))}; WR, WP, ALL = ref['m']
    def between(a, b): a = a/np.linalg.norm(a); b = b/np.linalg.norm(b); return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
    for p in sorted(glob.glob(CMU + '/*.bvh')):
        n = os.path.basename(p)[:-4]
        if n in ('127_21','127_24','127_25','14_34','16_03','81_14','82_02'): continue
        J, G, X, dt = load_bvh(p); ids = {j['n']: i for i, j in enumerate(J)}; S = 2.54/.45*.01; off = [None]*len(J)
        for i, j in enumerate(J): off[i] = j['o'] + (off[j['p']] if j['p'] >= 0 else 0)
        st = max(1, round(1/15/dt)); G = G[:, ::st]; X = X[:, ::st]; X = X[:, 2:]; G = G[:, 2:]
        L, Rr = X[ids['LeftUpLeg']][0], X[ids['RightUpLeg']][0]; s = L - Rr; t = np.array([-s[2],0,s[0]]); yaw = -math.atan2(t[0], t[2]); Y = np.array([[math.cos(yaw),0,math.sin(yaw)],[0,1,0],[-math.sin(yaw),0,math.cos(yaw)]])
        nf = G.shape[1]; R = np.zeros((nf, 22, 3, 3))
        for b, name in enumerate(B):
            i = ids[MAP[name]]; al = np.eye(3)
            if name in NEXT:
                kid = next((k for k, j in enumerate(J) if j['p'] == i and np.linalg.norm(j['o']) > 1e-3), None); d = off[kid]-off[i] if kid is not None else off[i]-off[J[i]['p']]; al = between(ALL['Bip01 '+NEXT[name]]-ALL['Bip01 '+name], d)
            R[:, b] = np.einsum('ij,njk,kl->nil', Y, G[i], al @ WR[b])
        hips = X[0]*S @ Y.T; feet = [i for i, j in enumerate(J) if 'Foot' in j['n'] or 'Toe' in j['n']]; low = np.array([X[i][:,1] for i in feet]).min(0)*S; leg = np.linalg.norm(off[ids['LeftFoot']]-off[ids['LeftUpLeg']])*S
        k = np.linalg.norm(WP[NAMES.index('Bip01 L Foot')]-WP[NAMES.index('Bip01 L Thigh')])/leg/WP[0][1]; P = hips - hips[0]; P[:,1] = hips[:,1]-np.percentile(low, 8); clips['c'+n] = (R, P*k); print('c'+n, nf, flush=True)
    np.savez_compressed(OUT, **{k+'_R': v[0].astype('f4') for k, v in clips.items()}, **{k+'_P': v[1].astype('f4') for k, v in clips.items()}, ref_m=ref['m'][0], ref_f=ref['f'][0], pos_m=ref['m'][1], pos_f=ref['f'][1])
