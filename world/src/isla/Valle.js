import { Ground } from '../world/Ground.js'
import { River } from '../world/River.js'
import { Interiors } from '../world/Interiors.js'
import { Vapour } from '../world/Vapour.js'
import { Street } from '../world/Street.js'
import { Vegetation } from '../world/Vegetation.js'
import { Flora } from '../world/Flora.js'
import { Cabin } from '../world/Cabin.js'
import { Village } from '../world/Village.js'
import { Farm } from '../world/Farm.js'
import { Fields, orchard } from '../world/Fields.js'
import { Castle } from '../world/Castle.js'
import { Lighthouse } from '../world/Lighthouse.js'
import { Cloths } from '../world/Cloth.js'
import { buildLamps, buildSignpost } from '../world/Props.js'
import { lampMaterials } from '../world/Farolas.js'
import { fromLibrary } from '../world/materials.js'
import { CABIN } from '../config.js'
import { TRAZA, ESTACIONES } from '../world/gran.js'

// por donde irá el ferrocarril no se planta nada: es el pasillo que marcaron los topógrafos
const pasillo = () => { const l = []; for(let i = 0; i + 8 < TRAZA.length; i += 8) if(TRAZA[i].x < 680) l.push({ type: 'path', ax: TRAZA[i].x, az: TRAZA[i].z, bx: TRAZA[i + 8].x, bz: TRAZA[i + 8].z, r: ESTACIONES.some(e => Math.abs(e.s - i) < 52) ? 6 : 3 }); return l }

// El valle de siempre dentro de la isla enorme: el único pueblo que existe al empezar. Todo sale de los mismos ficheros que en el
// juego de antes; config.js deja fuera lo que quedaba al otro lado de los montes.
export class Valle
{
    constructor({ scene, noises, mask, shapes, wind, colliders, assets, quality, sun, sunDirection })
    {
        Object.assign(this, { colliders }); const libres = [...shapes, ...pasillo()]; new Ground({ scene, noises, mask })
        const interiors = this.interiors = new Interiors({ scene, colliders, assets, sun, noises }), vapour = this.vapour = new Vapour({ scene, noises, count: quality.vapour })
        this.street = new Street({ scene, colliders, assets, interiors, vapour })
        this.vegetation = new Vegetation({ scene, wind, shapes: libres, colliders, quality, assets, planted: [...this.street.trees, ...orchard()] }); this.flora = new Flora({ scene, wind, shapes: libres, quality, colliders, bark: fromLibrary('bark_oak') })
        this.cabin = new Cabin({ scene, x: CABIN.x, z: CABIN.z, colliders, assets, interiors, vapour }); this.river = new River({ scene, colliders, assets, noises, sunDirection, wind, mask, detail: quality.vapour })
        new Farm({ scene, colliders, assets }); new Fields({ scene, colliders, wind, assets }); this.village = new Village({ scene, colliders, assets, interiors, vapour }); this.castle = new Castle({ scene, colliders, assets, noises, interiors }); this.lighthouse = new Lighthouse({ scene, colliders, assets })
        const posts = buildLamps({ scene, colliders }); buildSignpost({ scene, colliders }); this.cloths = new Cloths({ scene, colliders }); this.lamps = [...posts, ...this.castle.lamps]
        this.vegetation.applyQuality(quality); this.flora.applyQuality(quality); if(this.cabin.lanternLight) this.cabin.lanternLight.visible = quality.lights; this.quality = quality
    }
    // lo que el jugador necesita saber para andar por aquí
    vive(player, daylight)
    {
        this.player = player; player.river = this.river; player.interiors = this.interiors; player.lighthouse = this.lighthouse
        const L = lampMaterials(); daylight.glow(L.flame, 0.8, 3); daylight.glow(L.glass, 0.02, 0.4); daylight.glow(this.castle.glow, 0.15, 1.6); daylight.glow(this.castle.flame, 1.2, 4)
    }
    load() { return this.interiors.load() }
    // la habitación en la que está el jugador, para la cámara
    get room() { return this.player.train?.room(this.player.position) ?? this.lighthouse.room(this.player.position) ?? this.interiors.current?.room ?? this.player.city?.tram?.room(this.player.position) ?? this.player.train?.station?.room ?? null }
    update(dt, elapsed, wind, camera)
    {
        this.wind = wind;         const p = this.player.position; if(Math.hypot(p.x - 190, p.z + 20) > 1600 && Math.hypot(camera.position.x - 190, camera.position.z + 20) > 1600) return
        this.vegetation.update(p); this.vegetation.motes.visible = this.quality.motes && p.y < 5; this.cabin.update(dt, elapsed, wind); this.village.update(dt, elapsed, wind); this.street.update(elapsed); this.lighthouse.update(dt, elapsed, this.player)
        this.cloths.update(dt, wind, p); this.river.update(dt, this.player); this.river.fallsRig.update(dt, camera, this.vapour, elapsed); this.interiors.update(dt, elapsed, this.player); this.vapour.update(dt, camera, wind)
    }
}
