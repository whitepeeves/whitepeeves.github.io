import * as THREE from 'three/webgpu'
import { attribute, uv, time, sin, cos, fract, vec2, vec3, vec4, float, mix, smoothstep, positionLocal, positionWorld, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, modelWorldMatrix, instanceIndex, hash, color, texture, max, abs } from 'three/tsl'
import { uniform } from '../engine/Still.js'
import { Palomas } from './animales/Palomas.js'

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

    // palomas de verdad (ver animales/Palomas.js): picotean por el andén y se van a las cerchas si alguien se acerca
    pigeons()
    {
        const e = this.estacion, [x0, x1, za, zb, y0, y1] = e.data.shed, F = e.data.rooms[0].y0, perches = [za, zb].map(z => ({ x0: x0 + 1, x1: x1 - 1, z, y: y0 + 0.34 }))
        this.flock = new Palomas(e.scene, { x: e.x, z: e.z, floor: F, zones: [{ x0: -23, x1: 23, z0: 4.5, z1: 6.9 }, { x0: -23, x1: 23, z0: 16.8, z1: 20.2 }], perches, inside: { x0: x0 + 1, x1: x1 - 1, z0: za - 0.2, z1: zb + 0.2, top: y0 + 1.4 } })
    }

    update(dt, p, far, night)
    {
        const e = this.estacion, lx = p.x - e.x, lz = p.z - e.z, [x0, x1, za, zb, y0, y1] = e.data.shed; this.clock += dt
        const under = lx > x0 && lx < x1 && lz > za - 3 && lz < zb + 2
        this.group.visible = far < 70; this.shafts.visible = far < 45 && night < 0.6
        this.at.value.set(p.x, p.y + 1.5, p.z); const want = e.room ? 0.5 : under ? 0.62 : 0; this.power.value += (want * (1 - night * 0.6) - this.power.value) * Math.min(1, dt * 1.5); this.motes.visible = this.power.value > 0.02
        this.flock.fast = this.last ? Math.hypot(p.x - this.last.x, p.z - this.last.z) / Math.max(dt, 1e-3) > 3 : false; this.last = { x: p.x, z: p.z }
        if(this.flock.update(dt, p, far)) e.onWings?.()
    }
}
