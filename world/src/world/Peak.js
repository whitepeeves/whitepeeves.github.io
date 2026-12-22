import * as THREE from 'three/webgpu'
import { attribute, positionWorld, positionLocal, positionView, normalWorldGeometry, transformNormalToView, normalize, texture, color, mix, smoothstep, float, vec2, vec3, time, sin, uniform, uv, materialColor, cameraPosition, floor, hash, length, fract, step, cos, varying } from 'three/tsl'
import { day } from './daylight.js'
import { mulberry32 } from './shapes.js'
import { PLANS } from './houses.js'
import { batch } from './batch.js'
import { cull } from './Chunks.js'
import { albedo, normalOf } from './materials.js'
import { PEAK, peakHeight, pathPoint, peakDistance } from './terrain.js'

const SNOW = '#eef2f8'
const WHITEOUT = new THREE.Color('#d3dbe8')

// cuatro copos distintos en una textura: cúmulos de cristales, no discos
function flakeTexture()
{
    const c = document.createElement('canvas'); c.width = c.height = 128
    const g = c.getContext('2d'), rand = mulberry32(12); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter'
    for(let q = 0; q < 4; q++)
    {
        const cx = 32 + (q % 2) * 64, cy = 32 + (q >> 1) * 64
        for(let k = 0; k < 26; k++)
        {
            const a = rand() * 6.283, d = Math.pow(rand(), 0.8) * 17, r = 4 + rand() * 7, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * (0.6 + rand() * 0.4)
            const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, `rgba(255,255,255,${0.25 + rand() * 0.3})`); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill()
        }
    }
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter
    return t
}

// El monte nevado: ladera con senda, casa de la cumbre, carámbanos, pinos nevados, huellas y nevadas.
export class Peak
{
    constructor({ scene, noises, colliders, assets, interiors })
    {
        this.interiors = interiors
        this.scene = scene
        this.statics = new THREE.Group(); scene.add(this.statics)
        this.colliders = colliders
        this.noises = noises
        this.rand = mulberry32(909)
        this.smoke = []
        this.mountain()
        this.rails()
        this.summit(assets)
        this.pines(assets)
        this.boulders(assets)
        this.footprints()
        this.snowfall()
        for(const q of this.lateBatches ?? []) batch(q)
        batch(this.statics, { cell: 60, distance: 150 })
    }

    add(geometry, material, x, y, z, parent = this.statics)
    {
        const m = new THREE.Mesh(geometry, material)
        m.position.set(x, y, z); m.castShadow = m.receiveShadow = true
        parent.add(m)
        return m
    }

    mountain()
    {
        const around = 420, out = 170
        const position = [], trail = [], index = []
        for(let j = 0; j <= out; j++)
        {
            const r = j / out * (PEAK.radius + 3)
            for(let i = 0; i <= around; i++)
            {
                const a = i / around * Math.PI * 2, x = PEAK.x + Math.cos(a) * r, z = PEAK.z + Math.sin(a) * r
                const h = peakHeight(x, z)
                position.push(x, h > 0.02 ? h : -0.05, z)
                // cuánto de este punto es senda (o explanada de la cumbre)
                const u = ((a - PEAK.start) / (Math.PI * 2) % 1 + 1) % 1
                let t = 0
                for(let k = 0; k < 2; k++)
                {
                    const s = (u + k) / PEAK.turns
                    if(s <= 1) t = Math.max(t, 1 - Math.min(1, Math.max(0, (Math.abs(r - (PEAK.radius - s * (PEAK.radius - PEAK.summit))) - 1.2) / 0.9)))
                }
                trail.push(t)
            }
        }
        for(let j = 0; j < out; j++)
            for(let i = 0; i < around; i++)
            {
                const a = j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1
                index.push(a, b, c, b, d, c)
            }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
        g.setAttribute('trail', new THREE.Float32BufferAttribute(trail, 1))
        g.setIndex(index)
        g.computeVertexNormals()

        const noise = this.noises.perlin
        const p = positionWorld, flat = p.xz
        const up = normalWorldGeometry.y
        // en las paredes el ruido se proyecta de lado, para que no se estire en chorretones
        const wall = smoothstep(0.86, 0.66, up)
        const tri = (k, offset = 0) => mix(texture(noise, flat.mul(k).add(offset)).r, mix(texture(noise, vec2(p.x, p.y).mul(k).add(offset)).r, texture(noise, vec2(p.z, p.y).mul(k).add(offset)).r, smoothstep(0.35, 0.65, normalWorldGeometry.x.abs())), wall)
        const big = texture(noise, flat.mul(0.03)).r, mid = tri(0.11)
        const fine = tri(0.47), grain = tri(1.15)
        const height = p.y.add(big.sub(0.5).mul(16)).add(mid.sub(0.5).mul(7)).add(fine.sub(0.5).mul(2))
        const snowLine = smoothstep(float(PEAK.height * 0.3), float(PEAK.height * 0.48), height)
        const steep = smoothstep(0.82, 0.62, up.add(fine.sub(0.5).mul(0.3)))
        const snowy = snowLine.mul(float(1).sub(steep.mul(float(1).sub(smoothstep(0.62, 0.78, mid.add(fine.mul(0.3)))))))

        // texturas escaneadas; en las paredes se proyectan de lado
        const rockMap = albedo('rock'), snowMap = albedo('snow'), grassMap = albedo('ground_grass'), pathMap = albedo('ground_path')
        const sideX = smoothstep(0.35, 0.65, normalWorldGeometry.x.abs())
        const around3 = (map, k) => mix(texture(map, flat.mul(k)).rgb, mix(texture(map, vec2(p.x, p.y).mul(k)).rgb, texture(map, vec2(p.z, p.y).mul(k)).rgb, sideX), wall)
        const meadow = mix(texture(grassMap, flat.mul(0.31)).rgb, texture(grassMap, flat.mul(0.05)).rgb, 0.45).mul(mix(color('#b9cf8a'), color('#f2e6a8'), big)).mul(grain.mul(0.3).add(0.85))
        const strata = texture(noise, vec2(p.x.add(p.z).mul(0.06), p.y.mul(0.16).add(big))).r
        const rock = mix(around3(rockMap, 0.13), around3(rockMap, 0.41), 0.4).mul(strata.mul(0.5).add(0.72)).mul(mix(color('#c9ccd4'), color('#ffffff'), fine))
        const dust = around3(snowMap, 0.21)
        // nieve: grano fino, ventisqueros azulados en las hondonadas y costra helada donde barre el viento
        const crust = smoothstep(0.55, 0.8, tri(0.06, 0.4))
        const snow = mix(color('#c3d1ea'), color('#f7faff'), smoothstep(0.25, 0.65, mid.add(fine.mul(0.2)))).mul(dust.g.mul(0.35).add(0.7)).mul(mix(color('#ffffff'), color('#dbe7f7'), crust))
        let ground = mix(meadow, rock, steep)
        // la nieve se posa en las repisas de la roca antes de cubrirla
        ground = mix(ground, snow, snowy.max(snowLine.mul(smoothstep(0.52, 0.7, up.add(fine.sub(0.5).mul(0.5))))))

        const onTrail = smoothstep(0.35, 0.8, attribute('trail', 'float').add(fine.sub(0.5).mul(0.5)))
        const dirt = texture(pathMap, flat.mul(0.34)).rgb.mul(mid.mul(0.4).add(0.85))
        // senda pisada: nieve gris con tierra que asoma y roderas
        const packed = mix(mix(color('#aeb9cc'), color('#dfe6f0'), fine).mul(dust.g.mul(0.3).add(0.72)), dirt.mul(1.15), smoothstep(0.62, 0.85, grain.mul(0.6).add(mid.mul(0.5))).mul(0.55))
        ground = mix(ground, mix(dirt, packed, snowLine), onTrail)

        const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0 })
        material.colorNode = ground
        material.roughnessNode = mix(float(0.92), mix(float(0.62), float(0.3), crust), snowy)
        // ventisqueros y rizos del viento en la nieve, grano en roca y tierra
        const rn = texture(normalOf('rock'), mix(flat, mix(vec2(p.x, p.y), vec2(p.z, p.y), step(0.5, sideX)), step(0.5, wall)).mul(0.27)).xy.sub(0.5), sn = texture(normalOf('snow'), flat.mul(0.36)).xy.sub(0.5), gn = texture(normalOf('ground_path'), flat.mul(0.34)).xy.sub(0.5)
        // sastrugi: crestas que labra el viento, atravesadas a su rumbo
        const ridge = sin(flat.x.mul(3.1).add(big.mul(30)).add(flat.y.mul(1.2))).mul(0.5).add(sin(flat.x.mul(7.3).add(mid.mul(18)).add(flat.y.mul(2.6))).mul(0.25)).mul(crust.mul(0.12).add(0.05))
        const detail = mix(mix(gn, rn.mul(1.7), steep), sn.mul(1.1), snowy)
        const bumpX = texture(noise, flat.mul(0.23)).r.sub(0.5).mul(0.4).add(ridge.mul(snowy)).add(detail.x)
        const bumpZ = texture(noise, flat.mul(0.23).add(0.37)).r.sub(0.5).mul(0.4).add(detail.y.negate())
        material.normalNode = transformNormalToView(normalize(normalWorldGeometry.add(vec3(bumpX, detail.y.mul(wall).mul(0.8), bumpZ).mul(float(0.7).add(steep.mul(0.6))))))
        // destellos de los cristales
        const view = normalize(cameraPosition.sub(p))
        // cada destello sale de una celda suelta al azar, para que no se repita en rejilla
        const cell = flat.sub(vec2(PEAK.x, PEAK.z)).mul(14)
        const id = floor(cell).add(2048)
        const chance = hash(id.y.mul(4096).add(id.x))
        const dot2 = smoothstep(0.42, 0.12, length(fract(cell).sub(0.5)))
        const twinkle = step(0.55, fract(chance.mul(137).add(view.x.mul(9)).add(view.z.mul(7))))
        const glint = step(0.975, chance).mul(dot2).mul(twinkle)
        material.emissiveNode = color('#ffffff').mul(glint.mul(snowy).mul(smoothstep(30, 6, positionView.length())).mul(1.4).mul(day.shine)).add(color('#8fa3c8').mul(snowy.mul(0.05)).mul(day.ambient))
        const mesh = new THREE.Mesh(g, material)
        mesh.receiveShadow = true
        mesh.castShadow = true
        this.scene.add(mesh)
    }

    // postes con cuerda por el borde de fuera de la senda, con faroles
    rails()
    {
        const wood = new THREE.MeshStandardNodeMaterial({ color: '#5a432e', roughness: 0.95 })
        const rope = new THREE.MeshStandardNodeMaterial({ color: '#b39a6b', roughness: 0.9 })
        const lamp = new THREE.MeshStandardNodeMaterial({ color: '#ffe2a0', emissive: new THREE.Color('#ffb648'), emissiveIntensity: 2.2 })
        const iron = new THREE.MeshStandardNodeMaterial({ color: '#24272b', roughness: 0.5, metalness: 0.7 })
        const snow = new THREE.MeshStandardNodeMaterial({ color: SNOW, roughness: 0.8 })
        const post = new THREE.CylinderGeometry(0.07, 0.095, 1.15, 9), cap = new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)
        const posts = []
        for(let s = 0.04, i = 0; s <= 0.95; i++)
        {
            const q = pathPoint(s, 2.75)
            const y = peakHeight(q.x, q.z)
            const v = new THREE.Vector3(q.x, y + 1.0, q.z)
            this.add(post, wood, q.x, y + 0.5, q.z).rotation.set((this.rand() - 0.5) * 0.12, 0, (this.rand() - 0.5) * 0.12)
            if(y > PEAK.height * 0.36) this.add(cap, snow, q.x, y + 1.07, q.z)
            if(i % 9 === 4)
            {
                this.add(new THREE.BoxGeometry(0.2, 0.26, 0.2), lamp, q.x, y + 1.3, q.z).castShadow = false
                this.add(new THREE.ConeGeometry(0.21, 0.15, 4), iron, q.x, y + 1.51, q.z).rotation.y = Math.PI / 4
            }
            posts.push(v)
            s += 4.4 / ((PEAK.radius - s * (PEAK.radius - PEAK.summit)) * PEAK.turns * Math.PI * 2)
        }
        for(let i = 1; i < posts.length; i++)
        {
            const a = posts[i - 1], b = posts[i], mid = a.clone().lerp(b, 0.5); mid.y -= 0.22
            this.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 10, 0.022, 5), rope, 0, 0, 0)
        }
    }

    // material con nieve posada en todo lo que mira hacia arriba
    snowed(source, amount = 0)
    {
        const m = new THREE.MeshStandardNodeMaterial()
        for(const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaTest', 'side', 'transparent', 'opacity', 'roughness', 'metalness', 'aoMapIntensity', 'emissiveIntensity', 'vertexColors'])
            if(source[key] !== undefined) m[key] = source[key]
        m.color.copy(source.color); m.emissive.copy(source.emissive)
        const p = positionWorld
        const n = texture(this.noises.perlin, p.xz.mul(0.9).add(p.y.mul(0.5))).r
        const cover = smoothstep(float(0.42 - amount), float(0.62 - amount), normalWorldGeometry.y.add(n.sub(0.5).mul(0.7)))
        m.colorNode = vec3(mix(materialColor.rgb, color(SNOW).mul(n.mul(0.18).add(0.9)), cover))
        return m
    }

    summit(assets)
    {
        const end = pathPoint(1)
        const dx = (end.x - PEAK.x) / PEAK.summit, dz = (end.z - PEAK.z) / PEAK.summit
        const x = PEAK.x - dx * 3.6, z = PEAK.z - dz * 3.6, y = PEAK.height, rot = Math.atan2(end.x - x, end.z - z)
        this.summitPoint = new THREE.Vector3(x, y, z)

        const house = assets.village.getObjectByName('house_stone').clone(true)
        house.position.set(0, 0, 0)
        const group = new THREE.Group()
        group.position.set(x, y, z); group.rotation.y = rot
        group.add(house); this.scene.add(group)
        const made = new Map()
        house.traverse(o =>
        {
            if(!o.isMesh || o.material.name.startsWith('window_glow')) return
            if(!made.has(o.material)) made.set(o.material, this.snowed(o.material))
            o.material = made.get(o.material)
        })
        const cos = Math.cos(rot), sin_ = Math.sin(rot)
        const world = (lx, lz) => ({ x: x + lx * cos + lz * sin_, z: z - lx * sin_ + lz * cos })
        house.updateMatrix()
        this.interiors.adopt('house_stone', group, house, [{ plan: PLANS.house_stone, toHouse: house.matrix.clone(), x, y, z, rot }])
        this.colliders.circles.push({ ...world(5.6, 1.6), r: 0.95 })

        // carámbanos en los aleros: se busca el borde bajo del tejado
        group.updateMatrixWorld(true)
        const inverse = group.matrixWorld.clone().invert(), v = new THREE.Vector3(), nv = new THREE.Vector3()
        const roof = []
        house.traverse(o =>
        {
            if(!o.isMesh) return
            const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal
            const m = inverse.clone().multiply(o.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(m)
            for(let i = 0; i < pos.count; i++)
            {
                nv.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize()
                v.fromBufferAttribute(pos, i).applyMatrix4(m)
                if(nv.y > 0.45 && nv.y < 0.92 && v.y > 2.4) roof.push(v.clone())
            }
        })
        if(roof.length)
        {
            const eave = Math.min(...roof.map(r => r.y))
            const low = roof.filter(r => r.y < eave + 0.35)
            const xs = low.map(r => r.x), zs = low.map(r => r.z)
            const ices = new THREE.Group(); group.add(ices); (this.lateBatches ??= []).push(ices)
            const ice = new THREE.MeshStandardNodeMaterial({ color: '#d8ecff', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.8, emissive: new THREE.Color('#5a7ea8'), emissiveIntensity: 0.25 })
            const cone = new THREE.ConeGeometry(0.035, 1, 6); cone.rotateX(Math.PI); cone.translate(0, -0.5, 0)
            for(const edge of [Math.min(...zs), Math.max(...zs)])
                for(let px = Math.min(...xs) + 0.1; px < Math.max(...xs) - 0.1; px += 0.09 + this.rand() * 0.16)
                {
                    const icicle = this.add(cone, ice, px, eave - 0.02, edge * 0.995, ices)
                    const len = 0.08 + Math.pow(this.rand(), 2.5) * 0.55
                    icicle.scale.set(0.5 + len, len, 0.5 + len); icicle.castShadow = false
                }
        }

        // humo de la chimenea
        const puffGeometry = new THREE.IcosahedronGeometry(0.22, 2)
        for(let i = 0; i < 8; i++)
        {
            const puff = new THREE.Mesh(puffGeometry, new THREE.MeshBasicNodeMaterial({ color: '#e4e6ea', transparent: true, depthWrite: false }))
            puff.userData.t = i / 8
            group.add(puff); this.smoke.push(puff)
        }

        const snow = new THREE.MeshStandardNodeMaterial({ color: SNOW, roughness: 0.82 })
        const coal = new THREE.MeshStandardNodeMaterial({ color: '#1c1a19', roughness: 0.9 })
        const carrot = new THREE.MeshStandardNodeMaterial({ color: '#e06a1c', roughness: 0.7 })
        const scarf = new THREE.MeshStandardNodeMaterial({ color: '#a52a2a', roughness: 0.95 })
        const stick = new THREE.MeshStandardNodeMaterial({ color: '#4a321f', roughness: 1 })

        // muñeco de nieve
        const s = world(-3.2, 5.6)
        const man = new THREE.Group(); man.position.set(s.x, y, s.z); man.rotation.y = rot; this.statics.add(man)
        const ball = new THREE.SphereGeometry(1, 28, 18)
        for(const [r, h] of [[0.55, 0.48], [0.38, 1.22], [0.27, 1.77]]) this.add(ball, snow, 0, h, 0, man).scale.setScalar(r)
        for(const ex of [-0.09, 0.09]) this.add(ball, coal, ex, 1.84, 0.25, man).scale.setScalar(0.033)
        for(let i = 0; i < 6; i++) this.add(ball, coal, -0.12 + i * 0.048, 1.68 - Math.sin(i / 5 * Math.PI) * 0.035, 0.255, man).scale.setScalar(0.018)
        for(const by of [1.05, 1.22, 1.39]) this.add(ball, coal, 0, by, 0.375, man).scale.setScalar(0.035)
        this.add(new THREE.ConeGeometry(0.05, 0.3, 10), carrot, 0, 1.77, 0.4, man).rotation.x = Math.PI / 2
        this.add(new THREE.TorusGeometry(0.24, 0.065, 10, 28), scarf, 0, 1.54, 0, man).rotation.x = Math.PI / 2
        this.add(new THREE.BoxGeometry(0.13, 0.45, 0.06), scarf, 0.14, 1.33, 0.29, man).rotation.z = 0.12
        this.add(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 24), coal, 0, 1.99, 0, man)
        this.add(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 24), coal, 0, 2.14, 0, man)
        for(const sx of [-1, 1])
        {
            this.add(new THREE.CylinderGeometry(0.018, 0.028, 0.75, 6), stick, sx * 0.66, 1.42, 0, man).rotation.z = -sx * 1.15
            this.add(new THREE.CylinderGeometry(0.012, 0.016, 0.22, 5), stick, sx * 0.9, 1.63, 0, man).rotation.z = -sx * 0.2
        }
        this.colliders.circles.push({ x: s.x, z: s.z, r: 0.55 })

        // leñera junto a la casa
        const pile = world(-5.3, -0.4)
        const logs = new THREE.Group(); logs.position.set(pile.x, y, pile.z); logs.rotation.y = rot; this.scene.add(logs); cull([{ x: pile.x, z: pile.z }], [logs], 70)
        const bark = this.snowed(assets.trees.oak.trunk.material, -0.05)
        const end_ = new THREE.MeshStandardNodeMaterial({ color: '#b88a55', roughness: 0.9 })
        const log = new THREE.CylinderGeometry(0.13, 0.13, 0.85, 12); log.rotateZ(Math.PI / 2)
        for(let row = 0; row < 5; row++)
            for(let k = 0; k < 8 - (row > 2 ? row - 2 : 0); k++)
                this.add(log, [bark, end_, end_], 0, 0.13 + row * 0.23, -1.0 + k * 0.265 + (row % 2) * 0.12, logs)
        this.add(new THREE.BoxGeometry(1.05, 0.1, 2.3), snow, 0, 1.32, -0.02, logs)
        this.colliders.circles.push({ x: pile.x, z: pile.z, r: 1.1 })

        // montones de nieve contra las paredes
        const drift = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
        for(let i = 0; i < 34; i++)
        {
            const side = i % 2 ? 1 : -1, lx = -4.1 + (i >> 1) * 0.5
            if(side > 0 && Math.abs(lx) < 1.2) continue // la puerta queda despejada
            const w = world(lx, side * 2.8)
            this.add(drift, snow, w.x, y - 0.05, w.z).scale.set(0.45 + this.rand() * 0.35, 0.18 + this.rand() * 0.28, 0.4 + this.rand() * 0.3)
        }

        // luz cálida junto a la puerta
        const door = world(0, 3.6)
        const light = new THREE.PointLight('#ffb867', 9, 12, 1.8); light.position.set(door.x, y + 2.3, door.z); this.scene.add(light)
    }

    pines(assets)
    {
        const trunkMat = this.snowed(assets.trees.pine.trunk.material, -0.1)
        const source = assets.trees.pine.canopy.material
        const canopyMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, side: THREE.DoubleSide })
        canopyMat.map = source.map; canopyMat.alphaTest = 0.38; canopyMat.vertexColors = true
        const p = positionWorld
        const n = texture(this.noises.perlin, p.xz.mul(0.8).add(p.y.mul(0.63))).r
        const frost = smoothstep(0.38, 0.66, n.add(texture(this.noises.perlin, p.xz.mul(3.1)).r.mul(0.2)).sub(0.1)).mul(0.78)
        canopyMat.colorNode = texture(source.map).mul(vec3(attribute('color').rgb)).rgb.mix(color(SNOW).mul(0.95), frost.mul(smoothstep(float(PEAK.height * 0.28), float(PEAK.height * 0.45), p.y)))
        canopyMat.opacityNode = texture(source.map).a

        const items = []
        for(let guard = 0; items.length < 150 && guard < 6000; guard++)
        {
            const a = this.rand() * Math.PI * 2, r = 16 + this.rand() * (PEAK.radius - 14)
            const x = PEAK.x + Math.cos(a) * r, z = PEAK.z + Math.sin(a) * r
            const u = ((a - PEAK.start) / (Math.PI * 2) % 1 + 1) % 1
            if([0, 1].some(k => { const s = (u + k) / PEAK.turns; return s <= 1 && Math.abs(r - (PEAK.radius - s * (PEAK.radius - PEAK.summit))) < 6 })) continue
            const h = peakHeight(x, z)
            if(h > PEAK.height * 0.86 || items.some(o => Math.hypot(o.x - x, o.z - z) < 4)) continue
            items.push({ x, z, h, s: 0.45 + this.rand() * 0.5 })
        }
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0)
        for(const [geometry, material] of [[assets.trees.pine.trunk.geometry, trunkMat], [assets.trees.pine.canopy.geometry, canopyMat]])
        {
            const mesh = new THREE.InstancedMesh(geometry.clone(), material, items.length)
            items.forEach((it, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(it.x, it.h - 0.3, it.z), q.setFromAxisAngle(up, i * 2.4), new THREE.Vector3(it.s, it.s, it.s))))
            mesh.computeBoundingSphere()
            mesh.castShadow = mesh.receiveShadow = true
            this.scene.add(mesh)
        }
    }

    // peñascos por la ladera y al borde de la senda, con su gorro de nieve
    boulders(assets)
    {
        const items = []
        for(let guard = 0; items.length < 260 && guard < 9000; guard++)
        {
            const a = this.rand() * Math.PI * 2, r = 14 + this.rand() * (PEAK.radius - 12)
            const x = PEAK.x + Math.cos(a) * r, z = PEAK.z + Math.sin(a) * r
            const u = ((a - PEAK.start) / (Math.PI * 2) % 1 + 1) % 1
            const size = 0.35 + Math.pow(this.rand(), 3) * 2.4
            if([0, 1].some(k => { const s = (u + k) / PEAK.turns; return s <= 1 && Math.abs(r - (PEAK.radius - s * (PEAK.radius - PEAK.summit))) < 3.3 + size })) continue
            items.push({ x, z, size })
        }
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler()
        assets.rocks.forEach((rock, k) =>
        {
            const sub = items.filter((_, i) => i % assets.rocks.length === k)
            const mesh = new THREE.InstancedMesh(rock.geometry.clone(), this.snowed(rock.material, -0.05), sub.length)
            sub.forEach((it, i) =>
            {
                e.set((this.rand() - 0.5) * 0.5, this.rand() * 6.3, (this.rand() - 0.5) * 0.5)
                mesh.setMatrixAt(i, m.compose(new THREE.Vector3(it.x, peakHeight(it.x, it.z) - it.size * 0.12, it.z), q.setFromEuler(e), new THREE.Vector3(it.size, it.size * 1.25, it.size)))
            })
            mesh.computeBoundingSphere()
            mesh.castShadow = mesh.receiveShadow = true
            this.scene.add(mesh)
        })
    }

    // huellas del personaje en la nieve
    footprints()
    {
        const geometry = new THREE.CircleGeometry(1, 16); geometry.rotateX(-Math.PI / 2); geometry.scale(0.085, 1, 0.16)
        const material = new THREE.MeshStandardNodeMaterial({ color: '#8d9ab5', roughness: 0.9, transparent: true, opacity: 0.6, depthWrite: false })
        this.steps = new THREE.InstancedMesh(geometry, material, 140)
        this.steps.receiveShadow = true
        this.steps.frustumCulled = false
        const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
        for(let i = 0; i < 140; i++) this.steps.setMatrixAt(i, hidden)
        this.stepIndex = 0
        this.lastStep = new THREE.Vector3()
        this.scene.add(this.steps)
    }

    step(player)
    {
        const p = player.position
        if(!player.grounded || p.y < PEAK.height * 0.42 || p.distanceTo(this.lastStep) < 0.62) return
        const dir = new THREE.Vector3(p.x - this.lastStep.x, 0, p.z - this.lastStep.z).normalize()
        this.lastStep.copy(p)
        const side = this.stepIndex % 2 ? 0.13 : -0.13
        const x = p.x + dir.z * side, z = p.z - dir.x * side
        const slope = peakHeight(x + dir.x * 0.2, z + dir.z * 0.2) - peakHeight(x - dir.x * 0.2, z - dir.z * 0.2)
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(slope / 0.4), Math.atan2(dir.x, dir.z), 0, 'YXZ'))
        this.steps.setMatrixAt(this.stepIndex++ % 140, new THREE.Matrix4().compose(new THREE.Vector3(x, peakHeight(x, z) + 0.035, z), q, new THREE.Vector3(1, 1, 1)))
        this.steps.instanceMatrix.needsUpdate = true
    }

    // Nevada en tres capas: copos cercanos grandes y desenfocados, la cortina principal y polvo de nieve a ras de suelo.
    // El viento los arrastra con la misma velocidad que al resto del mundo.
    snowfall()
    {
        this.center = uniform(new THREE.Vector3()); this.amount = uniform(0); this.blown = uniform(new THREE.Vector3()); this.gust = uniform(0.4)
        const flake = flakeTexture()
        this.layers = []
        const layer = (count, span, tall, size, speed, opacity, ground = false) =>
        {
            const geometry = new THREE.PlaneGeometry(1, 1), seeds = new Float32Array(count * 4)
            for(let i = 0; i < seeds.length; i++) seeds[i] = this.rand()
            geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4))
            const seed = attribute('seed', 'vec4'), material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
            const drop = seed.x.mul(0.7).add(0.65).mul(speed), t = time.add(seed.w.mul(60))
            // cada copo planea describiendo su propia espiral
            const curl = vec3(sin(t.mul(seed.y.mul(1.4).add(0.9))), 0, sin(t.mul(seed.x.mul(1.3).add(0.8)).add(2))).mul(ground ? 0.25 : 0.55)
            const wrap = (v, c) => v.sub(c).mod(span).sub(span / 2).add(c)
            const x = wrap(seed.x.mul(span).add(this.blown.x.mul(ground ? 1.5 : seed.z.mul(0.5).add(0.75))).add(curl.x), this.center.x)
            const z = wrap(seed.z.mul(span).add(this.blown.z.mul(ground ? 1.5 : seed.x.mul(0.5).add(0.75))).add(curl.z), this.center.z)
            const y = ground ? this.center.y.sub(1.6).add(seed.y.mul(seed.y).mul(1.1)).add(sin(t.mul(3)).mul(0.08)) : seed.y.mul(tall).sub(time.mul(drop)).mod(tall).add(this.center.y).sub(tall * 0.38)
            const at = vec3(x, y, z), toCam = cameraPosition.sub(at), away = toCam.length(), dir = toCam.div(away)
            const right = normalize(vec3(dir.z, 0, dir.x.negate())), upward = dir.cross(right)
            const spin = t.mul(seed.y.sub(0.5).mul(3)), c = cos(spin), n = sin(spin), s = seed.w.mul(0.8).add(0.6).mul(size)
            const px = positionLocal.x.mul(c).sub(positionLocal.y.mul(n)).mul(s), py = positionLocal.x.mul(n).add(positionLocal.y.mul(c)).mul(s)
            material.positionNode = at.add(right.mul(px)).add(upward.mul(py))
            const near = smoothstep(0.35, 1.6, varying(away)), far = smoothstep(span * 0.5, span * 0.32, varying(away))
            const shape = texture(flake, uv().mul(0.5).add(vec2(floor(varying(seed.x).mul(2)).mul(0.5), floor(varying(seed.z).mul(2)).mul(0.5)))).r
            material.colorNode = mix(color('#dfe8f6'), color('#ffffff'), varying(seed.y)).mul(day.ambient.mul(0.85).add(0.15))
            material.opacityNode = shape.mul(near).mul(far).mul(opacity).mul(ground ? this.amount.mul(0.6).add(smoothstep(0.55, 1, this.gust).mul(0.7)).clamp(0, 1) : this.amount)
            const mesh = new THREE.InstancedMesh(geometry, material, count); mesh.frustumCulled = false; mesh.renderOrder = 8
            const m = new THREE.Matrix4(); for(let i = 0; i < count; i++) mesh.setMatrixAt(i, m)
            this.scene.add(mesh); this.layers.push({ mesh, ground, count })
        }
        layer(4200, 42, 22, 0.085, 1.25, 0.95); layer(420, 9, 7, 0.05, 1.05, 0.7); layer(900, 34, 4, 0.16, 0, 0.28, true)
        this.snowing = 0
    }

    update(dt, elapsed, camera, player, wind)
    {
        this.step(player)
        for(const puff of this.smoke)
        {
            const t = puff.userData.t = (puff.userData.t + dt * 0.09) % 1
            const r = puff.parent.rotation.y, wx = Math.sin(wind.angle), wz = Math.cos(wind.angle), k = (0.5 + wind.gust * 5) * t * (0.4 + t)
            puff.position.set(-3.0 + (wx * Math.cos(r) - wz * Math.sin(r)) * k + Math.sin(t * 8 + puff.id) * 0.15, 7.0 + t * (4.4 - wind.gust * 2), -0.2 + (wx * Math.sin(r) + wz * Math.cos(r)) * k)
            puff.scale.setScalar(0.7 + t * 2.6)
            puff.material.opacity = Math.sin(Math.min(t * 1.4, 1) * Math.PI) * 0.3 * (1 - t * 0.5)
        }
        // nieva a ratos: 45 s nevando de cada 100
        const cycle = elapsed % 100
        const wanted = this.force ?? (cycle < 45 ? Math.min(1, cycle / 6, (45 - cycle) / 6) : 0)
        this.amount.value = wanted
        this.snowing = wanted
        const air = wind.at(player.position.x, player.position.z), up = THREE.MathUtils.smoothstep(camera.position.y, 12, 36)
        this.blown.value.x += air.x * dt * 0.55; this.blown.value.z += air.z * dt * 0.55; this.gust.value = wind.gust
        const close = peakDistance(camera.position.x, camera.position.z) < PEAK.radius + 45
        for(const l of this.layers) l.mesh.visible = close && !this.interiors.current && (l.ground ? up > 0.3 && (wanted > 0.01 || wind.gust > 0.55) : wanted > 0.01)
        // ventisca: la niebla blanca se cierra cuando nieva arriba
        const veil = wanted * up
        this.veil = (this.veil ?? 0) + (veil - (this.veil ?? 0)) * Math.min(1, dt * 1.5)
        const fog = this.scene.fog; this.clear ??= { near: fog.near, far: fog.far }; const plain = this.daylight?.fogClear ?? fog.color; fog.color.copy(plain); WHITEOUT.set('#d3dbe8').multiply(day.ambient.value)
        if(this.veil > 0.002 || this.fogged)
        {
            fog.near = THREE.MathUtils.lerp(this.clear.near, 6, this.veil); fog.far = THREE.MathUtils.lerp(this.clear.far, 85 - wind.gust * 30, this.veil)
            fog.color.lerp(WHITEOUT, this.veil); this.fogged = this.veil > 0.002
        }
        const near = peakDistance(camera.position.x, camera.position.z) < PEAK.radius + 12
        if(near) this.center.value.copy(camera.position)
        else this.center.value.set(PEAK.x, PEAK.height + 4, PEAK.z)
    }
}
