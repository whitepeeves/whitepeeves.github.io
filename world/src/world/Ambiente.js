import * as THREE from 'three/webgpu'
import { attribute, uv, time, sin, cos, fract, vec2, vec3, vec4, float, mix, smoothstep, positionLocal, positionWorld, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, modelWorldMatrix, instanceIndex, hash, color, texture, max, abs } from 'three/tsl'
import { uniform } from '../engine/Still.js'

// El aire de la estación: haces de sol que entran por el cristal, polvo en suspensión que brilla al cruzarlos y palomas.
export class Ambiente
{
    constructor(estacion)
    {
        this.estacion = estacion; this.luz = estacion.luz; this.group = new THREE.Group(); estacion.group.add(this.group); this.clock = 0
        this.beams(); this.dust(); this.pigeons()
    }

    // cada luna del techo proyecta un prisma de luz en la dirección del sol: los vértices de abajo se desplazan en la GPU
    beams()
    {
        const position = [], depth = [], across = [], index = [], seed = []
        this.estacion.data.beams.forEach((q, k) =>
        {
            for(let i = 0; i < 4; i++)
            {
                const a = q[i], b = q[(i + 1) % 4], n = position.length / 3
                for(const [p, t, u] of [[a, 0, 0], [b, 0, 1], [b, 1, 1], [a, 1, 0]]) { position.push(...p); depth.push(t); across.push(u); seed.push(k * 0.37) }
                index.push(n, n + 1, n + 2, n, n + 2, n + 3)
            }
        })
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('hondo', new THREE.Float32BufferAttribute(depth, 1)); g.setAttribute('ancho', new THREE.Float32BufferAttribute(across, 1)); g.setAttribute('semilla', new THREE.Float32BufferAttribute(seed, 1)); g.setIndex(index)
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), t = attribute('hondo', 'float'), u = attribute('ancho', 'float'), L = this.luz
        const sun = L.sun.normalize(), reach = float(9.2).div(max(sun.y, 0.28))
        m.positionNode = positionLocal.sub(sun.mul(reach).mul(t))
        const swirl = texture(L.map('st_cemento', 'a'), vec2(positionWorld.x.mul(0.05).add(attribute('semilla', 'float')), positionWorld.y.mul(0.09).sub(time.mul(0.008)))).g
        const near = smoothstep(0.6, 4.5, cameraPosition.sub(positionWorld).length())
        m.colorNode = L.sunColor; m.opacityNode = smoothstep(1.0, 0.25, t).mul(smoothstep(0, 0.12, u)).mul(smoothstep(1, 0.88, u)).mul(swirl.mul(1.5).add(0.2)).mul(L.daylight).mul(smoothstep(0.12, 0.35, sun.y)).mul(near).mul(0.055)
        this.shafts = new THREE.Mesh(g, m); this.shafts.frustumCulled = false; this.shafts.renderOrder = 6; this.group.add(this.shafts)
    }

    // motas de polvo que siguen al jugador y se ven a contraluz
    dust()
    {
        const n = Math.round(700 * this.estacion.detail), g = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), L = this.luz
        this.at = uniform(new THREE.Vector3()); this.power = uniform(0)
        const box = vec3(9, 3.6, 9), h = vec3(hash(instanceIndex), hash(instanceIndex.add(7919)), hash(instanceIndex.add(104729))), drift = vec3(sin(time.mul(0.11).add(h.y.mul(40))).mul(0.5), time.mul(-0.02).mul(h.x.add(0.4)), cos(time.mul(0.09).add(h.z.mul(37))).mul(0.5))
        const cell = fract(h.add(drift.sub(this.at).div(box))).sub(0.5), centre = this.at.add(cell.mul(box)), view = cameraViewMatrix.mul(vec4(centre, 1)), size = h.x.mul(0.006).add(0.003)
        m.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionLocal.xy.mul(size), 0, 0)))
        const edge = smoothstep(0.5, 0.3, abs(cell.x)).mul(smoothstep(0.5, 0.3, abs(cell.z))).mul(smoothstep(0.3, 0.9, view.z.negate())), spark = sin(time.mul(h.y.mul(1.4).add(0.5)).add(h.z.mul(60))).mul(0.5).add(0.5)
        m.colorNode = mix(L.sunColor, color('#ffd49a'), L.dark); m.opacityNode = smoothstep(0.5, 0.05, uv().sub(0.5).length()).mul(edge).mul(spark.mul(0.75).add(0.1)).mul(this.power)
        this.motes = new THREE.InstancedMesh(g, m, n); this.motes.frustumCulled = false; this.motes.renderOrder = 7; const i4 = new THREE.Matrix4(); for(let i = 0; i < n; i++) this.motes.setMatrixAt(i, i4)
        this.estacion.scene.add(this.motes)
    }

    // palomas: picotean por el andén y se van a las cerchas si alguien se acerca
    pigeons()
    {
        const paint = c => new THREE.MeshStandardNodeMaterial({ color: c, roughness: 0.75 }), grey = paint('#7d858c'), dark = paint('#4a5157'), neck = paint('#3f6a5c'), pale = paint('#b9bfc2'), pink = paint('#b5604c')
        const body = new THREE.SphereGeometry(0.075, 12, 8); body.scale(1.55, 0.92, 0.92); const head = new THREE.SphereGeometry(0.031, 10, 7), throat = new THREE.CylinderGeometry(0.026, 0.052, 0.09, 9), beak = new THREE.ConeGeometry(0.008, 0.028, 6), tail = new THREE.BoxGeometry(0.1, 0.012, 0.06), leg = new THREE.CylinderGeometry(0.004, 0.004, 0.06, 5)
        const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0.07, 0, 0, -0.08, 0, 0, 0.05, 0.004, 0.15, -0.09, 0.004, 0.14, -0.02, 0, 0.29], 3)); wing.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 0, 2, 1, 1, 2, 3, 2, 4, 3]); wing.computeVertexNormals()
        const R = (a, b) => a + Math.random() * (b - a), [x0, x1, za, zb, y0, y1] = this.estacion.data.shed; this.birds = []
        for(let i = 0; i < 14; i++)
        {
            const g = new THREE.Group(), tint = i % 4 === 0 ? pale : grey, add = (geo, mat, x, y, z, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = true; g.add(o); return o }
            add(body, tint, 0, 0.115, 0, 0.18); add(throat, neck, 0.088, 0.165, 0, -0.45); const h = add(head, dark, 0.112, 0.212, 0); add(beak, dark, 0.146, 0.206, 0, -Math.PI / 2); add(tail, dark, -0.15, 0.098, 0, 0.15); add(leg, pink, 0.01, 0.03, 0.022); add(leg, pink, 0.01, 0.03, -0.022)
            const wings = [1, -1].map(s => { const w = new THREE.Mesh(wing, i % 4 === 0 ? pale : dark); w.position.set(0, 0.15, s * 0.035); w.scale.z = s; w.castShadow = true; g.add(w); return w })
            const second = i % 3 === 0, F = this.estacion.data.rooms[0].y0, b = { g, h, wings, F, x: R(-22, 22), z: second ? R(17, 20) : R(4.6, 6.9), y: F, yaw: R(0, 6), state: 'peck', wait: R(0, 3), phase: R(0, 6), to: null, second }
            this.birds.push(b); this.group.add(g)
        }
    }

    fly(b, to) { b.state = 'fly'; b.from = { x: b.x, y: b.y, z: b.z }; b.to = to; b.t = 0; b.time = Math.max(1.4, Math.hypot(to.x - b.x, to.y - b.y, to.z - b.z) / 6.5) }

    update(dt, p, far, night)
    {
        const e = this.estacion, lx = p.x - e.x, lz = p.z - e.z, R = (a, b) => a + Math.random() * (b - a), [x0, x1, za, zb, y0, y1] = e.data.shed; this.clock += dt
        const under = lx > x0 && lx < x1 && lz > za - 3 && lz < zb + 2
        this.group.visible = far < 70; this.shafts.visible = far < 45 && night < 0.6
        this.at.value.set(p.x, p.y + 1.5, p.z); const want = e.room ? 0.5 : under ? 0.62 : 0; this.power.value += (want * (1 - night * 0.6) - this.power.value) * Math.min(1, dt * 1.5); this.motes.visible = this.power.value > 0.02
        if(far > 55) return
        for(const b of this.birds)
        {
            const d = Math.hypot(lx - b.x, lz - b.z)
            if(b.state === 'fly')
            {
                b.t = Math.min(1, b.t + dt / b.time); const t = b.t, s = t * t * (3 - 2 * t), px = b.x, pz = b.z
                b.x = b.from.x + (b.to.x - b.from.x) * s; b.z = b.from.z + (b.to.z - b.from.z) * s; b.y = b.from.y + (b.to.y - b.from.y) * s + Math.sin(t * Math.PI) * 1.1
                if(Math.hypot(b.x - px, b.z - pz) > 1e-4) b.yaw = Math.atan2(-(b.z - pz), b.x - px)
                const flap = Math.sin(this.clock * 26 + b.phase) * (t < 0.85 ? 1 : 0.5); b.wings.forEach((w, i) => { w.rotation.x = (i ? 1 : -1) * flap * 0.95; w.rotation.y = 0 }); b.g.rotation.z = 0.25 * (1 - t)
                if(t >= 1) { b.state = b.to.perch ? 'perch' : 'peck'; b.wait = b.to.perch ? R(9, 26) : R(1, 3); b.g.rotation.z = 0 }
            }
            else
            {
                b.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * 1.25; w.rotation.y = (i ? -1 : 1) * 1.15 }); b.wait -= dt
                if(b.state === 'peck')
                {
                    if(d < 2.7) { const z = b.second ? zb : za; this.fly(b, { x: Math.max(x0 + 1, Math.min(x1 - 1, b.x + R(-7, 7))), y: y0 + 0.34, z: z + R(-0.03, 0.03), perch: true }); e.onWings?.() }
                    else if(b.wait < 0) { b.wait = R(1.2, 4); b.step = R(0.3, 1.1); b.yaw += R(-1.4, 1.4) }
                    if((b.step ?? 0) > 0) { b.step -= dt; const v = 0.32 * dt, nx = b.x + Math.cos(b.yaw) * v, nz = b.z - Math.sin(b.yaw) * v, lo = b.second ? 16.6 : 4.3, hi = b.second ? 20.4 : 7.0; if(nz > lo && nz < hi && Math.abs(nx) < 25) { b.x = nx; b.z = nz } else b.yaw += 2; b.h.position.x = 0.112 + Math.sin(this.clock * 13 + b.phase) * 0.012 }
                    b.h.position.y = 0.212 - Math.max(0, Math.sin(this.clock * 2.1 + b.phase * 3)) ** 8 * 0.15
                }
                else if(b.wait < 0) { const z = b.second ? R(17, 20) : R(4.6, 6.9), x = Math.max(-24, Math.min(24, b.x + R(-8, 8))); if(Math.hypot(lx - x, lz - z) > 4.5) this.fly(b, { x, y: b.F, z, perch: false }); else b.wait = 2 }
            }
            b.g.position.set(b.x, b.y, b.z); b.g.rotation.y = b.yaw
        }
    }
}
