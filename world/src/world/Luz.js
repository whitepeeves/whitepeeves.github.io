import * as THREE from 'three/webgpu'
import { texture, uv, attribute, vec2, vec3, float, mix, color, materialColor, materialRoughness, vertexColor, positionWorld, positionLocal, normalWorld, smoothstep } from 'three/tsl'
import { ivyLeaves } from './hiedra.js'
import { worn, dull } from './desgaste.js'
import { uniform } from '../engine/Still.js'

// Materiales y luz horneada de la estación, los coches y la vía. Los modelos solo traen el nombre del material:
// las texturas son las de la biblioteca (tex/m) y la luz va en un mapa por pieza: R oclusión, G lámparas, B claridad de las ventanas.
const TEX = { // material: [textura, metal, rugosidad, relieve sí/no, textura del relieve]
    plaster: ['plaster_white', 0, 1, 1, 'plaster'], wall: ['wall_plaster'], stone: ['flag', 0, 1, 1, 'stone'], brick: ['brick'], teja: ['rooftile', 0, 1, 1, 'plaster'], beam: ['planks_dark', 0, 1, 1, 'log_side'], wood: ['st_varnish'], pwood: ['paint_white', 0, 1, 1, 'barnwood'], paint: ['st_paint', 0.15],
    iron: ['iron', 0.55], brassm: ['st_brass', 0.85], pavers: ['st_pavers'], hydro: ['st_hydro'], parquet: ['st_parquet'], checker: ['st_checker'], plank: ['floor_wood'], tabla: ['planks', 0, 1, 1, 'log_side'], tile: ['st_tile'], marble: ['st_marble'], leather: ['st_leather'], cloth: ['canvas'], print: ['st_atlas', 0, 0.75, 0], plant: [null, 0, 0.85, 0], mirrorm: [null, 1, 0.07, 0],
    chapa: ['st_chapa', 0.35], rust: ['st_rust', 0.35], carbon: ['st_carbon'], cemento: ['st_cemento'], sleeper: ['st_sleeper'],
}

export class Luz
{
    constructor(loadTexture)
    {
        this.loadTexture = loadTexture; this.materials = new Map()
        this.top = { lamp: 2.4, day: 0.8 }
        this.lampsIn = uniform(0.6); this.lampsOut = uniform(0); this.daylight = uniform(1); this.near = uniform(0); this.dark = uniform(0)
        this.sun = uniform(new THREE.Vector3(-0.5, 0.62, 0.6)); this.sunColor = uniform(new THREE.Color('#ffd9a0')); this.beam = uniform(1)
    }

    night(n, near) { this.dark.value = n; this.lampsOut.value = n; this.lampsIn.value = 0.55 + n * 0.45; this.daylight.value = 1 - n * 0.93; if(near !== undefined) this.near.value = near }

    async bake(name) { const t = await this.loadTexture(name, false); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.name = name; return t }

    map(name, kind, srgb = false)
    {
        const t = this.loadTexture(`${name}_${kind}`, true); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8
        if(/^st_(atlas|dirt)/.test(name)) t.flipY = false
        if(srgb) t.colorSpace = THREE.SRGBColorSpace
        return t
    }

    dress(root, light, inside)
    {
        root.updateMatrixWorld(true)
        root.traverse(o =>
        {
            if(!o.isMesh) return
            let name = o.material.name.replace(/\.\d+$/, ''); if(name === 'plank' && !inside) name = 'tabla' // al aire libre son tablas sueltas: veta corrida, sin juntas dibujadas
            if(name === 'plant') o.geometry = ivyLeaves(o.geometry)
            const flat = /glass|glow|decal|luna/.test(name)
            o.material = this.material(name, light, inside)
            o.castShadow = !flat && (!inside || /door_/.test(o.parent?.name ?? '')); o.receiveShadow = !/glow/.test(name)
            if(/glass|luna/.test(name)) o.renderOrder = 5
            if(name === 'decal') o.renderOrder = 2
        })
        return root
    }

    material(name, light, inside)
    {
        const key = name + '/' + (light?.name ?? '') + (inside ? '/in' : '')
        if(this.materials.has(key)) return this.materials.get(key)
        const m = new THREE.MeshStandardNodeMaterial(); this.materials.set(key, m); m.name = name
        if(name === 'glow') { m.color.set('#fff1d0'); m.roughness = 0.4; m.emissiveNode = color('#ffc676').mul(inside ? this.lampsIn.mul(2.6) : this.lampsOut.mul(3.2).add(0.12)); return m }
        if(name === 'glass')
        {
            // de cerca, cristal; de lejos, reflejo oscuro de día y ventana encendida de noche
            m.transparent = true; m.depthWrite = false; m.roughness = 0.08; m.side = THREE.DoubleSide
            m.colorNode = mix(color('#2b3438'), color('#cfdcdc'), this.near); m.opacityNode = mix(float(0.93), float(0.16), this.near)
            m.emissiveNode = color('#ffb45e').mul(this.dark).mul(mix(float(0.75), float(0.03), this.near)); return m
        }
        if(name === 'luna') { m.name = 'glass'; m.transparent = true; m.depthWrite = false; m.roughness = 0.1; m.side = THREE.DoubleSide; m.color.set('#b9c7c5'); m.opacity = 0.24; m.emissiveNode = color('#ffb45e').mul(this.dark).mul(0.06); return m }
        if(name === 'glassroof')
        {
            // lunas de la nave: hollín y polvo acumulados junto a los hierros, que dejan pasar luz lechosa
            m.name = 'glass'; m.transparent = true; m.depthWrite = false; m.roughness = 0.35; m.side = THREE.DoubleSide
            const dust = texture(this.map('st_cemento', 'a'), positionWorld.xz.mul(0.23)).g, streak = texture(this.map('st_rust', 'a'), vec2(positionWorld.x.mul(1.7), positionWorld.z.mul(0.12))).g
            m.colorNode = mix(color('#a9b4b0'), color('#6d6656'), smoothstep(0.35, 0.05, streak)); m.opacityNode = float(0.3).add(dust.mul(0.34)).add(smoothstep(0.3, 0.05, streak).mul(0.25))
            m.emissiveNode = color('#dfe9ee').mul(this.daylight).mul(0.1).add(color('#ffb866').mul(this.lampsOut).mul(0.02)); return m
        }
        if(name === 'decal')
        {
            m.map = this.map('st_dirt', 'a', true); m.transparent = true; m.depthWrite = false; m.roughness = 0.95; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.opacity = 0.8
            if(inside) m.aoNode = float(0.3)
            return m
        }
        const [tex, metal = 0, rough = 1, bump = 1, relief] = TEX[name] ?? [null]
        m.vertexColors = true; m.metalness = metal; m.roughness = rough
        if(tex) { m.map = this.map(tex, 'a', true); if(bump) { m.normalMap = this.map(relief ?? tex, 'n'); m.roughnessMap = this.map(relief ?? tex, 'r') } }
        if(name === 'print') m.normalMap = this.map('st_atlas', 'n') // veta, desconchones y clavos de los rótulos de madera (tex_carteles.py)
        if(name === 'mirrorm') m.color.set('#b9c2c2')
        if(name === 'plant') m.side = THREE.DoubleSide
        if(name === 'tabla') m.color.set('#b89c84')
        // pintura, hierro y latón gastados por el uso (desgaste.js); dentro, bastante menos
        if(name === 'cemento' && !inside) m.color.set('#a39a8c') // las rampas, al sol, salían blancas
        const tint = materialColor.rgb.mul(vertexColor().rgb), old = /^(paint|iron|pwood|brassm|chapa)$/.test(name) || name === 'cemento' && !inside, base = old ? worn(tint, { chapa: 'paint', cemento: 'stone' }[name] ?? name, inside || /coche/.test(light?.name ?? '') ? 0.3 : name === 'paint' ? 0.75 : 0.8) : tint
        if(old) { if(!inside) m.roughnessNode = dull(materialRoughness); m.colorNode = base; m.vertexColors = false }
        this.lit(m, light ? texture(light, uv(1)).rgb.mul(attribute('_light', 'vec4').rgb) : attribute('_light', 'vec4').rgb, inside, true, base)
        // polvo posado: las caras que miran al cielo se cubren, más en los rincones que nadie pisa
        if(!/glass|print|plant|hydro|parquet|checker|pavers|marble|tile/.test(name) && tex && (name !== 'cemento' || inside))
        {
            const grain = texture(this.map('st_cemento', 'a'), positionWorld.xz.mul(0.9)).g, up = smoothstep(0.72, 0.98, normalWorld.y), k = up.mul(grain.mul(0.9).add(0.1)).mul(inside ? 0.3 : 0.42)
            m.colorNode = mix(base, color('#a3937c'), k); m.vertexColors = false
        }
        return m
    }

    // suma la luz horneada al material. bake = (oclusión, lámparas, ventanas)
    lit(m, bake, inside, tinted, base)
    {
        const albedo = base ?? (tinted ? materialColor.rgb.mul(vertexColor().rgb) : materialColor.rgb), top = this.top
        const lamps = bake.y.mul(bake.y).mul(top.lamp).mul(inside ? this.lampsIn : this.lampsOut), sky = bake.z.mul(bake.z).mul(top.day).mul(this.daylight)
        const glow = m.metalness > 0.6 ? 0.75 : 1
        m.emissiveNode = inside ? albedo.mul(color('#ffc98a').mul(lamps.mul(1.3)).add(vec3(0.86, 0.95, 1.08).mul(sky.mul(2.3)))).mul(glow) : albedo.mul(color('#ffb866').mul(lamps.mul(1.3)).add(vec3(0.9, 0.97, 1.06).mul(sky.mul(0.32))))
        m.aoNode = inside ? bake.x.mul(m.metalness > 0.6 ? 0.5 : 0.22) : bake.x
    }
}
