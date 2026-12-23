# Reúne la estación, la hornea y la exporta. Lo ejecuta build_estacion.py en su mismo espacio de nombres.
exec(compile(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'horneado.py')).read(), 'horneado.py', 'exec'))
O = {k.name: k.to_object() for k in (E, N, I, GL, RG, LG, LI, DE, DN, DI)}; O['fan_blades'] = FANK.to_object(FANO); KITS = {'exterior': E, 'nave': N, 'interior': I, 'fan_blades': FANK}
for k, org in LEAF: O[k.name] = k.to_object(org); KITS[k.name] = k
print('tris', {k.name: k.tris() for k in (E, N, I, GL, RG, LG, LI, DE, DN, DI)}, 'puertas', sum(k.tris() for k, _ in LEAF), 'muebles', sum(sum(len(p.vertices) - 2 for d, _ in ITEMS[q['n']] for p in d.polygons) for q in PROPS), 'cajas', len(BOX), 'lámparas', len(LAMPS), flush=True)
if '--perfil' in sys.argv:
    from collections import Counter
    for k in (E, N, I):
        c = Counter()
        for f in k.f: c[k.vn[f[0]]] += len(f) - 2
        print(k.name, c.most_common(14))
if not DRAFT:
    gm = pbr_material('gris', color=(.35, .3, .25), rough=.9); PO = []
    for i, q in enumerate(PROPS):
        lo, hi = SIZE[q['n']]; B = Matrix.Translation((q['x'], q['y'], q['z'])) @ Matrix.Rotation(q['ry'], 4, 'Y') @ Matrix.Scale(q['s'], 4) @ Matrix.Translation((-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2))
        for d, m in ITEMS[q['n']]:
            d = d.copy(); d.transform(m); d.transform(C @ B @ C.inverted()); d.materials.clear(); d.materials.append(gm); o = bpy.data.objects.new(f'P{i}_{len(PO)}', d); bpy.context.scene.collection.objects.link(o); PO.append((i, o))
    LIGHT = bake_all({'ext': ['exterior'], 'nave': ['nave'], 'int': ['interior']}, [n for n in KITS if n not in ('exterior', 'nave', 'interior')], ('windowGlass', 'techoCristal', 'lampGlow', 'lampGlowIn', 'dirt', 'dirtNave', 'dirtIn'), [o for _, o in PO]); acc = {}
    for n in LIGHT:       # hojas de puerta: se mueven, así que llevan casi toda su luz pareja
        if n.startswith('door_'): q = np.percentile(LIGHT[n], 65, axis=0); LIGHT[n] = .4 * LIGHT[n] + .6 * q
    for i, o in PO: acc.setdefault(i, []).append(LIGHT[o.name])
    for i, v in acc.items(): v = np.concatenate(v); PROPS[i]['l'] = [round(float(x), 3) for x in np.percentile(v, 60, axis=0)]
    for _, o in PO: bpy.data.objects.remove(o)
    np.savez_compressed(os.path.join(HERE, 'out', 'estacion_luz.npz'), **LIGHT)
for n, k in KITS.items():
    CUR = 'ext' if n in ('exterior', 'nave') or 'anden' in n or 'calle' in n else 'int'; color_and_light(n, k, LIGHT[n] if not DRAFT else None)
export(os.path.join(HERE, 'out', 'estacion.glb'), ['exterior', 'nave', 'windowGlass', 'techoCristal', 'lampGlow', 'dirt', 'dirtNave'] + [k.name for k, _ in LEAF if any(t in k.name for t in ('calle', 'anden'))])
export(os.path.join(HERE, 'out', 'estacion_interior.glb'), ['interior', 'lampGlowIn', 'dirtIn', 'fan_blades'] + [k.name for k, _ in LEAF if not any(t in k.name for t in ('calle', 'anden'))])
json.dump({'rooms': ROOMS, 'doors': DOORS, 'boxes': BOX, 'circles': CIR, 'floors': FLOORS, 'props': PROPS, 'smoke': STEAM, 'clocks': CLOCKS, 'beams': BEAMS, 'tracks': [TR1, TR2], 'shed': [-SX, SX, ZA, ZB, round(HS, 2), round(HS + RISE, 2)], 'lamps': [[round(q, 2) for q in l[:4]] for l in LAMPS if not l[4]], 'top': TOP}, open(os.path.join(HERE, 'out', 'estacion.json'), 'w'), ensure_ascii=False)
b = lambda k: ([round(min(v[i] for v in k.v), 2) for i in range(3)], [round(max(v[i] for v in k.v), 2) for i in range(3)]); print('límites ext', b(E), 'nave', b(N), 'int', b(I)); print('FIN')
