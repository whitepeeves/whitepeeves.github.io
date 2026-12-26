import * as THREE from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Aperos: lo que cada uno lleva en las manos según lo que hace. Van a lo largo del eje y; el origen es donde agarra la mano que manda.
const paint = (g, hex, metal = 0) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const c = new THREE.Color(hex), n = g.attributes.position.count, v = new Float32Array(n * 3); for(let i = 0; i < n; i++) { const k = 0.9 + 0.1 * Math.sin(g.attributes.position.getY(i) * 90 + i); v[i * 3] = c.r * k; v[i * 3 + 1] = c.g * k; v[i * 3 + 2] = c.b * k } g.setAttribute('color', new THREE.BufferAttribute(v, 3)); return g }
const cyl = (r0, r1, h, y, hex, n = 8) => paint(new THREE.CylinderGeometry(r1, r0, h, n).translate(0, y, 0), hex)
const box = (w, h, d, x, y, z, hex, rx = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return paint(g, hex) }
const lathe = (pts, hex, n = 14) => paint(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n), hex)
const shaped = (pts, depth, hex, place) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }); g.translate(0, 0, -depth / 2); place?.(g); return paint(g, hex) }
const WOOD = '#8a6238', PALE = '#b08a58', IRON = '#5c6066', EDGE = '#a9adb2', STRAW = '#c9a24e', LEATHER = '#5d3820'
const bent = (pts, r, hex, n = 14, k = 6) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, k), hex)

const MAKE = {
    // de dos manos: el mango pasa por las dos; la cabeza queda hacia -y
    pico: () => [cyl(0.02, 0.017, 1.3, -0.3, WOOD), box(0.055, 0.075, 0.09, 0, -0.93, 0, IRON), bent([[0, -0.86, -0.3], [0, -0.94, -0.14], [0, -0.955, 0], [0, -0.94, 0.14], [0, -0.86, 0.3]], 0.022, IRON, 16, 6), box(0.02, 0.02, 0.06, 0, -0.865, 0.315, EDGE, -0.6), box(0.02, 0.02, 0.06, 0, -0.865, -0.315, EDGE, 0.6)],
    guadana: () => [cyl(0.018, 0.016, 1.5, -0.4, WOOD), box(0.02, 0.02, 0.14, 0, -0.1, 0.06, WOOD), bent([[0, -1.13, 0.02], [0, -1.17, 0.2], [0, -1.17, 0.42], [0, -1.12, 0.66]], 0.014, EDGE, 14, 4), box(0.03, 0.06, 0.05, 0, -1.12, 0.01, IRON)],
    marro: () => [cyl(0.018, 0.016, 0.92, -0.28, WOOD), box(0.055, 0.06, 0.24, 0, -0.76, 0, IRON), box(0.04, 0.045, 0.02, 0, -0.76, 0.128, EDGE), box(0.04, 0.045, 0.02, 0, -0.76, -0.128, EDGE)],
    azada: () => [cyl(0.017, 0.014, 1.45, -0.35, WOOD), box(0.17, 0.2, 0.012, 0, -1.1, 0.1, IRON, 1.15), box(0.03, 0.06, 0.09, 0, -1.05, 0.03, IRON)],
    pala: () => [cyl(0.018, 0.016, 1.15, -0.3, WOOD), shaped([[-0.1, 0.13], [0.1, 0.13], [0.105, -0.08], [0, -0.2], [-0.105, -0.08]], 0.006, IRON, g => { g.rotateX(-0.12); g.translate(0, -0.98, 0) }), box(0.12, 0.025, 0.03, 0, 0.28, 0, WOOD), cyl(0.012, 0.012, 0.1, 0.24, WOOD)],
    hacha: () => [cyl(0.016, 0.019, 0.82, -0.28, WOOD), shaped([[-0.03, 0.045], [0.05, 0.05], [0.15, 0.1], [0.165, 0], [0.15, -0.1], [0.05, -0.04], [-0.03, -0.045]], 0.02, IRON, g => { g.rotateY(-Math.PI / 2); g.translate(0, -0.64, 0) }), box(0.024, 0.2, 0.008, 0, -0.64, 0.158, EDGE)],
    rastrillo: () => [cyl(0.015, 0.013, 1.55, -0.42, PALE), box(0.46, 0.03, 0.03, 0, -1.2, 0, WOOD), ...Array.from({ length: 11 }, (_, i) => box(0.01, 0.1, 0.01, -0.21 + i * 0.042, -1.25, 0.012, WOOD, 0.25)), box(0.012, 0.32, 0.012, 0.09, -1.06, 0, PALE, 0, 0.6), box(0.012, 0.32, 0.012, -0.09, -1.06, 0, PALE, 0, -0.6)],
    escoba: () => [cyl(0.013, 0.013, 1.25, -0.25, PALE), lathe([[0.02, 0], [0.045, -0.05], [0.075, -0.28], [0.1, -0.42], [0, -0.43]].map(([r, y]) => [r, y - 0.8]), STRAW, 12), cyl(0.047, 0.032, 0.05, -0.86, '#7a2f22'), cyl(0.066, 0.06, 0.02, -0.98, '#7a2f22')],
    horca: () => [cyl(0.016, 0.014, 1.35, -0.3, WOOD), ...[-1, 0, 1].map(s => bent([[0, -0.95, 0], [s * 0.09, -1.0, 0.01], [s * 0.1, -1.2, 0.03], [s * 0.095, -1.36, 0.0]], 0.006, IRON, 10, 5))],
    caña: () => [cyl(0.016, 0.004, 3.1, 1.25, '#a07a3c', 7), cyl(0.02, 0.02, 0.24, -0.02, '#4b2e18'), box(0.05, 0.05, 0.03, 0, 0.12, 0.03, IRON)],
    pison: () => [cyl(0.019, 0.017, 1.2, -0.28, WOOD), box(0.44, 0.032, 0.032, 0, 0.26, 0, WOOD), lathe([[0, -1.13], [0.115, -1.13], [0.122, -1.115], [0.122, -1.0], [0.11, -0.985], [0.045, -0.955], [0.03, -0.86], [0, -0.86]], IRON, 20), cyl(0.024, 0.024, 0.05, -0.85, EDGE)],
    // de una mano: mango por el puño, la cabeza hacia +y
    martillo: () => [cyl(0.013, 0.015, 0.32, 0.07, WOOD), box(0.028, 0.03, 0.12, 0, 0.23, 0.005, IRON), box(0.034, 0.034, 0.03, 0, 0.23, 0.07, EDGE)],
    maceta: () => [cyl(0.015, 0.018, 0.3, 0.06, WOOD), cyl(0.05, 0.056, 0.15, 0, '#6d4a28', 14).rotateX(Math.PI / 2).translate(0, 0.22, 0), cyl(0.058, 0.058, 0.018, 0, IRON, 14).rotateX(Math.PI / 2).translate(0, 0.22, 0.052), cyl(0.053, 0.053, 0.018, 0, IRON, 14).rotateX(Math.PI / 2).translate(0, 0.22, -0.052)],
    sierra: () => [box(0.03, 0.12, 0.035, 0, 0, 0, LEATHER), shaped([[0, 0.06], [0.52, 0.035], [0.52, -0.03], [0, -0.075]], 0.002, EDGE, g => { g.rotateY(Math.PI / 2); g.rotateX(0); g.translate(0, 0, -0.02); g.rotateY(Math.PI) })],
    brocha: () => [cyl(0.011, 0.014, 0.17, 0.03, WOOD), box(0.075, 0.035, 0.022, 0, 0.135, 0, IRON), box(0.075, 0.07, 0.02, 0, 0.185, 0, '#e8e2d0')],
    revolver: () => [box(0.022, 0.1, 0.035, 0, -0.035, -0.012, '#4a2a16', 0.35), box(0.02, 0.045, 0.1, 0, 0.022, 0.045, '#33353a'), cyl(0.021, 0.021, 0.045, 0, '#4a4d52', 12).rotateX(Math.PI / 2).translate(0, 0.024, 0.05), cyl(0.0085, 0.0085, 0.16, 0, '#2c2e33', 10).rotateX(Math.PI / 2).translate(0, 0.034, 0.16), box(0.006, 0.02, 0.014, 0, 0.055, -0.004, '#33353a')],
    trapo: () => [box(0.13, 0.03, 0.12, 0, 0.03, 0.04, '#d9d2c0', 0.3), box(0.1, 0.03, 0.1, 0.02, 0.01, 0.05, '#cfc6b0', -0.2)],
    cuchillo: () => [box(0.018, 0.028, 0.11, 0, 0, 0, LEATHER), box(0.003, 0.04, 0.2, 0, -0.004, 0.15, EDGE)],
    taza: () => [lathe([[0, 0], [0.034, 0], [0.04, 0.02], [0.042, 0.09], [0.038, 0.09], [0.036, 0.025], [0, 0.02]].map(([r, y]) => [r, y - 0.03]), '#e9e2d2'), cyl(0.036, 0.036, 0.004, 0.05, '#3a2114'), bent([[0.04, 0.045, 0], [0.068, 0.04, 0], [0.066, -0.005, 0], [0.038, -0.008, 0]], 0.005, '#e9e2d2', 10, 5)],
    tiza: () => [cyl(0.006, 0.006, 0.07, 0.05, '#f4f1e8')],
    carta: () => [box(0.17, 0.11, 0.004, 0, 0.05, 0.03, '#efe6cc'), box(0.02, 0.02, 0.006, 0, 0.05, 0.032, '#9b2c22')],
    libreta: () => [box(0.15, 0.21, 0.016, 0, 0.05, 0.03, '#5a2f1e'), box(0.14, 0.2, 0.012, 0, 0.05, 0.038, '#efe8d4')],
    farol: () => [cyl(0.055, 0.06, 0.02, -0.24, '#2a2a2c', 10), cyl(0.045, 0.045, 0.12, -0.16, '#ffd98a', 10), cyl(0.06, 0.03, 0.045, -0.08, '#2a2a2c', 10), bent([[-0.05, -0.08, 0], [-0.045, 0, 0], [0.045, 0, 0], [0.05, -0.08, 0]], 0.004, '#2a2a2c', 10, 5)],
    violin: () => [shaped([[0, 0.17], [0.055, 0.165], [0.08, 0.12], [0.052, 0.05], [0.06, 0.01], [0.1, -0.05], [0.095, -0.13], [0.05, -0.17], [0, -0.175], [-0.05, -0.17], [-0.095, -0.13], [-0.1, -0.05], [-0.06, 0.01], [-0.052, 0.05], [-0.08, 0.12], [-0.055, 0.165]], 0.035, '#8c4a1c', g => g.translate(0, -0.3, 0)), box(0.026, 0.27, 0.02, 0, -0.02, 0.018, '#1c1410'), box(0.032, 0.06, 0.03, 0, 0.13, 0.01, '#6d3714'), box(0.04, 0.03, 0.02, 0, -0.33, 0.035, '#d9b98a')],
    arco: () => [cyl(0.005, 0.004, 0.72, 0.24, '#5a2f16', 6), box(0.004, 0.66, 0.008, 0, 0.25, 0.018, '#efe9da')],
    cubo: () => [lathe([[0, 0], [0.11, 0], [0.145, 0.26], [0.135, 0.26], [0.105, 0.015], [0, 0.015]].map(([r, y]) => [r, y - 0.52]), '#8f7a55', 16), cyl(0.121, 0.124, 0.022, -0.45, IRON, 16), cyl(0.138, 0.14, 0.022, -0.31, IRON, 16), bent([[-0.142, -0.27, 0], [-0.1, -0.08, 0], [0, -0.01, 0], [0.1, -0.08, 0], [0.142, -0.27, 0]], 0.005, IRON, 14, 5)],
    // en brazos
    cajon: () => { const L = []; for(const s of [-1, 1]) { for(let i = 0; i < 3; i++) { L.push(box(0.46, 0.075, 0.014, 0, -0.1 + i * 0.09, s * 0.16, i % 2 ? PALE : '#a37b4a')); L.push(box(0.014, 0.075, 0.32, s * 0.23, -0.1 + i * 0.09, 0, i % 2 ? '#a37b4a' : PALE)) } } L.push(box(0.46, 0.014, 0.32, 0, -0.14, 0, WOOD)); const c = ['#b8402a', '#c9562c', '#a8341f', '#d07a2e']; for(let i = 0; i < 15; i++) { const g = new THREE.IcosahedronGeometry(0.05, 1); g.translate(-0.17 + (i % 5) * 0.085, 0.08 + (i * 7 % 3) * 0.012, -0.1 + Math.floor(i / 5) * 0.1); L.push(paint(g, c[i % 4])) } return L },
    // espuerta de esparto con dos asas, llena de piedra
    espuerta: () => [lathe([[0, -0.14], [0.15, -0.14], [0.215, 0.02], [0.225, 0.07], [0.205, 0.07], [0.14, -0.12], [0, -0.12]], '#9a7a45', 18), cyl(0.227, 0.227, 0.02, 0.065, '#6f5228', 18), cyl(0.196, 0.202, 0.012, -0.03, '#7d5f33', 18), ...[-1, 1].map(s => bent([[s * 0.215, 0.06, -0.06], [s * 0.255, 0.13, -0.03], [s * 0.255, 0.13, 0.03], [s * 0.215, 0.06, 0.06]], 0.011, '#6f5228', 10, 5)), ...Array.from({ length: 17 }, (_, i) => { const r = i < 11 ? 0.125 : 0.05, a = i * 2.4, k = 0.05 + (i * 7 % 5) * 0.007, g = new THREE.IcosahedronGeometry(k, 1); g.scale(1.25, 0.8, 1); g.rotateY(i * 1.7); g.translate(Math.cos(a) * r, i < 11 ? 0.06 : 0.105, Math.sin(a) * r); return paint(g, ['#8d8a84', '#a39e94', '#77746f', '#b3aa9b'][i % 4]) })],
    tablon: () => [box(2.3, 0.035, 0.18, 0, 0, 0, PALE), box(2.25, 0.035, 0.17, 0.02, 0.037, 0.005, '#a88250')],
    paja: () => [paint(new THREE.IcosahedronGeometry(0.27, 2).scale(1.15, 0.7, 0.85), STRAW), ...Array.from({ length: 26 }, (_, i) => box(0.008, 0.3, 0.008, Math.cos(i * 2.4) * 0.22, 0.05 + Math.sin(i * 1.7) * 0.1, Math.sin(i * 2.4) * 0.17, i % 2 ? STRAW : '#dbb965', Math.sin(i) * 1.2, Math.cos(i * 1.3) * 1.2))],
    cesta: () => [lathe([[0, -0.12], [0.15, -0.12], [0.2, 0.05], [0.185, 0.05], [0.14, -0.1], [0, -0.1]], '#a8803f', 16), cyl(0.205, 0.205, 0.025, 0.05, '#8a642c', 16), ...Array.from({ length: 9 }, (_, i) => { const g = new THREE.IcosahedronGeometry(0.055, 1); g.translate(Math.cos(i * 2.4) * 0.11 * (i ? 1 : 0), 0.035, Math.sin(i * 2.4) * 0.11 * (i ? 1 : 0)); return paint(g, ['#e8dcc0', '#d9a441', '#c9702c'][i % 3]) })],
}
// cómo se cologe: two = mango por las dos manos (lead: la mano de arriba); hand = en un puño (along: hacia dónde apunta); arms = entre las dos manos
const HOW = {
    pico: { two: 0 }, marro: { two: 0 }, guadana: { two: 0 }, azada: { two: 0 }, pala: { two: 0 }, hacha: { two: 0 }, rastrillo: { two: 0 }, escoba: { two: 0 }, horca: { two: 0 }, caña: { rod: 1 },
    pison: { plumb: 1 }, maceta: { hand: 1 }, martillo: { hand: 1 }, sierra: { blade: 1 }, brocha: { hand: 1 }, trapo: { palm: 1 }, cuchillo: { blade: 1 }, revolver: { blade: 1 }, taza: { level: 1 }, tiza: { hand: 1 }, carta: { hand: 1 }, libreta: { hand: 0 }, farol: { hang: 1 }, cubo: { hang: 1 },
    violin: { chin: 0 }, arco: { bow: 1 }, cajon: { arms: 1 }, espuerta: { arms: 1 }, tablon: { arms: 1 }, paja: { arms: 1 }, cesta: { arms: 1 },
}
// un apero suelto, como malla, para ponérselo en las manos al jugador
export function apero(name, material)
{
    const g = mergeGeometries(MAKE[name]().map(q => { for(const a of Object.keys(q.attributes)) if(!/^(position|normal|color)$/.test(a)) q.deleteAttribute(a); return q })), m = new THREE.Mesh(g, material)
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.userData.noShelter = true; m.userData.live = true; return m
}
const CAP = 40, A = new THREE.Vector3(), B = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), t0 = [0, 0, 0], t1 = [0, 0, 0]

export class Herramientas
{
    constructor(scene, shadow = true)
    {
        this.scene = scene; this.shadow = shadow; this.kinds = new Map(); this.material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }); this.material.name = 'aperos'
    }
    kind(name)
    {
        let k = this.kinds.get(name); if(k) return k
        const g = mergeGeometries(MAKE[name]().map(q => { for(const a of Object.keys(q.attributes)) if(!/^(position|normal|color)$/.test(a)) q.deleteAttribute(a); return q })), mesh = new THREE.InstancedMesh(g, this.material, CAP)
        mesh.castShadow = this.shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.userData.noShelter = true; this.scene.add(mesh); this.kinds.set(name, k = { mesh, n: 0 }); return k
    }
    // cambia un apero por su modelo bueno (una malla por material)
    adopt(name, group)
    {
        const old = this.kinds.get(name); old?.all?.forEach(m => m.removeFromParent()) ?? old?.mesh.removeFromParent(); const all = group.children.filter(o => o.isMesh).map(o => { const m = new THREE.InstancedMesh(o.geometry, o.material, CAP); m.castShadow = this.shadow; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; m.userData.noShelter = true; this.scene.add(m); return m })
        this.kinds.set(name, { mesh: all[0], all, n: 0 })
    }
    begin() { for(const k of this.kinds.values()) k.n = 0 }
    end() { for(const k of this.kinds.values()) for(const m of k.all ?? [k.mesh]) { m.visible = k.n > 0; if(k.n) { m.count = k.n; m.instanceMatrix.needsUpdate = true } } }

    // body: el Cuerpo ya movido; las cotas van en su espacio y se llevan al mundo con (x, y, z, yaw, size)
    add(name, body, x, y, z, yaw, size)
    {
        const how = HOW[name], k = this.kind(name); if(!how || k.n >= CAP) return
        const L = A.fromArray(body.grip(0, t0)).clone(), R = B.fromArray(body.grip(1, t1)).clone(), ax = (s, q) => new THREE.Vector3().fromArray(body.axis(s, q, t0))
        let at
        if('two' in how) { at = (how.two ? L : R).clone(); const lead = L.y > R.y ? L : R, low = lead === L ? R : L; at = lead.clone(); Y.subVectors(lead, low); if(Y.lengthSq() < 0.01) Y.set(0, 1, 0.3); Y.normalize(); Z.set(0, 0, 1); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y) }
        else if('arms' in how) { at = L.clone().add(R).multiplyScalar(0.5); X.subVectors(L, R).setY((L.y - R.y) * 0.5).normalize(); Y.set(0, 1, 0); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); at.y += 0.05; at.addScaledVector(Z, 0.06) }
        else
        {
            const s = Object.values(how)[0], g = s ? R : L; at = g.clone(); const along = ax(s, 0), up = ax(s, 1), out = ax(s, 2)
            if('plumb' in how) { at.copy(L).add(R).multiplyScalar(0.5); at.y = Math.max(at.y, 0.92 + 0.06) + 0.12; X.subVectors(L, R).setY(0); if(X.lengthSq() < 0.004) X.set(1, 0, 0); X.normalize(); Y.set(0, 1, 0); Z.crossVectors(X, Y) }
            else if('hang' in how || 'level' in how) { Y.set(0, 1, 0); Z.copy(along).setY(0).normalize(); X.crossVectors(Y, Z) }
            else if('palm' in how) { Y.copy(out).negate(); Z.copy(along); X.crossVectors(Y, Z).normalize() }
            else if('blade' in how) { Z.copy(along); Y.copy(up); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X) }
            else if('rod' in how) { Y.set(0, 0.55, 0.83).applyAxisAngle(X.set(1, 0, 0), 0); Z.set(0, -0.83, 0.55); X.set(1, 0, 0) }
            else if('chin' in how) { Y.subVectors(L, B.set(0.06, body.head[1] - 0.02, body.head[2] + 0.07)).normalize(); X.set(-1, 0, 0.3); Z.crossVectors(X, Y).normalize(); if(Z.y < 0) Z.negate(); X.crossVectors(Y, Z).normalize(); at.addScaledVector(Y, -0.05).addScaledVector(Z, 0.02) }
            else if('bow' in how) { Y.subVectors(L, R).setY(0.05).normalize(); Z.set(0, -1, 0); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y) }
            else { Y.copy(up); Z.copy(along); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y) }
        }
        M.makeBasis(X, Y, Z).setPosition(at); N.makeRotationY(yaw).scale(S.setScalar(size)).setPosition(x, y, z); N.multiply(M); for(const m of k.all ?? [k.mesh]) m.setMatrixAt(k.n, N); k.n++
    }
}
