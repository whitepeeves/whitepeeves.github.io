// Planta de cada casa, tal como se levantó en Blender: medidas, suelo, techo, puerta y ventanas de la planta baja.
// Ventanas por fachada: [centro, ancho, desde, hasta]. En «front» el eje va hacia +x; en «back», hacia -x; en «left», hacia +z; en «right», hacia -z.
const win = (x, w, y, h) => [x, w, y, y + h]

export const PLANS = {
    house_timber: { W: 7, D: 5.2, floor: 0.35, ceil: 2.68, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster', theme: 'salon',
        windows: { front: [[-2.2, 1, 1.05, 2.15], [2.2, 1, 1.05, 2.15]], back: [[-1.6, 1, 1.05, 2.15], [1.6, 1, 1.05, 2.15]], left: [[0, 1, 1.05, 2.15]], right: [[0, 1, 1.05, 2.15]] } },
    house_stone: { W: 8, D: 5.2, floor: 0.32, ceil: 3.2, door: { u: -1.2, w: 1.2, h: 2.05, arch: 0.35 }, wall: 'plaster_white', theme: 'dormitorio',
        windows: { front: [[1.7, 1.2, 1.075, 2.325], [-3, 0.8, 1.1, 2.3]], back: [[-2, 1, 1.15, 2.25], [2, 1, 1.15, 2.25]], left: [[0, 1, 1.15, 2.25]], right: [[0, 1, 1.15, 2.25]] } },
    house_mill: { round: 2.42, top: 2.12, W: 4.84, D: 4.84, front: 2.566, floor: 0.18, ceil: 3.62, door: { u: 0, w: 1.15, h: 1.95, arch: 0.34 }, wall: 'plaster', theme: 'molino', windows: { side: [2.4, 3.4, 0.75] } },
    house_brick: { W: 7.6, D: 5, floor: 0.42, ceil: 3.2, door: { u: 0, w: 1.1, h: 2.2 }, wall: 'plaster_ochre', theme: 'comedor', porch: [-3.8, 3.8, 2.2, 0.4],
        windows: { front: [[-2.4, 1.15, 1.195, 2.545], [2.4, 1.15, 1.195, 2.545]], back: [[-1.8, 1, 1.195, 2.545], [1.8, 1, 1.195, 2.545]], left: [[0, 1.1, 1.195, 2.545]], right: [[0, 1.1, 1.195, 2.545]] } },
    house_barn: { W: 9, D: 6.4, floor: 0.4, ceil: 3.4, door: { u: 0, w: 3.0, h: 2.72, double: true }, wall: 'timber_grey', theme: 'granero', cut: 0.049, ground: 'farm',
        windows: { front: [[-3.2, 0.9, 1.45, 2.35], [3.2, 0.9, 1.45, 2.35]], back: [[-2.2, 0.9, 1.45, 2.35], [2.2, 0.9, 1.45, 2.35]], left: [[0, 0.9, 1.45, 2.35]], right: [] } },
    cabin: { W: 7.2, D: 5.6, floor: 0.38, ceil: 3.36, inset: 0.32, door: { u: 0, w: 1.2, h: 2.3 }, wall: 'floor_wood', theme: 'refugio', porch: [-2.7, 2.7, 2.45, 0.07],
        windows: { front: [[-2.35, 1.3, 1.55, 2.71], [2.35, 1.3, 1.55, 2.71]], back: [[0, 1.2, 1.5, 2.7]], left: [[0.1, 1.15, 1.5, 2.7]], right: [[-0.1, 1.15, 1.5, 2.7]] } },
    // Calle Mayor (blender/build_avenue.py)
    casa_troncos: { W: 7.6, D: 6, floor: 0.42, ceil: 2.98, inset: 0.3, door: { u: 0, w: 1.05, h: 2.1 }, wall: 'floor_wood', theme: 'dormitorio', porch: [-3.3, 3.3, 1.98, 0.42],
        windows: { front: [win(-2.4, 1.25, 1.25, 1.15), win(2.4, 1.25, 1.25, 1.15)], back: [win(0, 1.3, 1.25, 1.1)], left: [win(0.9, 1.1, 1.25, 1.1)], right: [win(0, 1.1, 1.25, 1.1)] } },
    casa_piedra: { W: 6.6, D: 7.4, floor: 0.32, ceil: 3.05, door: { u: -1.35, w: 1.1, h: 2.15 }, wall: 'plaster_white', theme: 'salon',
        windows: { front: [win(1.35, 1.35, 1.2, 1.3)], right: [win(1.7, 1.1, 1.2, 1.2), win(-1.7, 1.1, 1.2, 1.2)], left: [win(1.5, 1.1, 1.2, 1.2)], back: [win(0, 1.2, 1.2, 1.2)] } },
    posada: { W: 7.8, D: 6.6, floor: 0.3, ceil: 2.72, door: { u: 0, w: 1.25, h: 2.1 }, wall: 'plaster', theme: 'posada',
        windows: { front: [win(-2.35, 1.5, 1.1, 1.25), win(2.35, 1.5, 1.1, 1.25)], right: [win(0, 1.2, 1.1, 1.2)], left: [win(0, 1.2, 1.1, 1.2)], back: [win(0, 1.2, 1.1, 1.2)] } },
    granero: { W: 7, D: 7.6, floor: 0.4, ceil: 3.05, door: { u: 1.3, w: 1.15, h: 2.15 }, wall: 'timber_grey', theme: 'taller',
        windows: { front: [win(-1.4, 1.5, 1.25, 1.2)], right: [win(-1.8, 1.1, 1.3, 1.15), win(1.8, 1.1, 1.3, 1.15)], left: [win(0, 1.2, 1.3, 1.15)], back: [win(0, 1.2, 1.3, 1.1)] } },
    casa_ocre: { W: 8.2, D: 6.2, floor: 0.3, ceil: 3.1, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster_ochre', theme: 'comedor',
        windows: { front: [win(-2.6, 1.3, 1.15, 1.35), win(2.6, 1.3, 1.15, 1.35)], right: [win(0, 1.2, 1.2, 1.25)], left: [win(0, 1.2, 1.2, 1.25)], back: [win(-1.8, 1.2, 1.2, 1.2), win(1.8, 1.2, 1.2, 1.2)] } },
    panaderia: { W: 6.6, D: 7.2, floor: 0.36, ceil: 3.28, door: { u: -2, w: 1.1, h: 2.2 }, wall: 'plaster_cream', theme: 'panaderia',
        windows: { front: [win(1, 3, 1, 1.55)], right: [win(-1.8, 1.1, 1.3, 1.2), win(1.8, 1.1, 1.3, 1.2)], left: [win(0, 1.1, 1.3, 1.2)], back: [win(0, 1.2, 1.3, 1.1)] } },
    casa_blanca: { W: 7.4, D: 6.4, floor: 0.45, ceil: 3.1, door: { u: -1.2, w: 1.1, h: 2.1 }, wall: 'plaster', theme: 'dormitorio', porch: [-2.8, 0.4, 1.68, 0.45],
        windows: { front: [win(2.1, 1.7, 1.3, 1.2)], right: [win(0, 1.3, 1.3, 1.2)], left: [win(0, 1.3, 1.3, 1.2)], back: [win(-1.6, 1.1, 1.3, 1.1), win(1.6, 1.1, 1.3, 1.1)] } },
    correos: { W: 6.8, D: 6.6, floor: 0.3, ceil: 3.12, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster_cream', theme: 'correos',
        windows: { front: [win(-2.15, 1.2, 1.3, 1.25), win(2.15, 1.2, 1.3, 1.25)], right: [win(-1.5, 1.1, 1.35, 1.15), win(1.5, 1.1, 1.35, 1.15)], left: [win(0, 1.2, 1.35, 1.15)], back: [win(0, 1.2, 1.35, 1.1)] } },
}

// Punto de una fachada: u a lo largo, d hacia fuera
export function onFace(plan, f, u, d)
{
    const { W, D } = plan
    return f === 'front' ? [u, D / 2 + d] : f === 'back' ? [-u, -D / 2 - d] : f === 'left' ? [-W / 2 - d, u] : [W / 2 + d, -u]
}
