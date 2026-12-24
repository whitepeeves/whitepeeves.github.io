// Planta de cada casa, tal como se levantó en Blender: medidas, suelo, techo, puerta y ventanas de la planta baja.
// up: el piso de arriba. full: planta entera { W, D, ceil }; si no, bajo cubierta: axis (hacia dónde corre la cumbrera) y pts, el perfil
// del tejado [distancia a la cumbrera, altura]. stairs: { wall: pared a la que se arriman, from: de dónde arrancan (−1 o 1), run }.
// Ventanas por fachada: [centro, ancho, desde, hasta]. En «front» el eje va hacia +x; en «back», hacia -x; en «left», hacia +z; en «right», hacia -z.
const win = (x, w, y, h) => [x, w, y, y + h]

export const PLANS = {
    house_timber: { W: 7, D: 5.2, floor: 0.35, ceil: 2.66, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster', up: { full: true, W: 7.5, D: 5.8, floor: 2.98, ceil: 5.12, windows: { front: [[-2.35, 0.9, 3.55, 4.6], [0, 0.9, 3.55, 4.6], [2.35, 0.9, 3.55, 4.6]], back: [[-2.35, 0.9, 3.55, 4.6], [0, 0.9, 3.55, 4.6], [2.35, 0.9, 3.55, 4.6]], left: [[0, 0.9, 3.55, 4.6]], right: [[0, 0.9, 3.55, 4.6]] } }, stairs: { wall: 'right', from: -1, run: 2.75 }, theme: 'salon',
        windows: { front: [[-2.2, 1, 1.05, 2.15], [2.2, 1, 1.05, 2.15]], back: [[-1.6, 1, 1.05, 2.15], [1.6, 1, 1.05, 2.15]], left: [[0, 1, 1.05, 2.15]], right: [[0, 1, 1.05, 2.15]] } },
    house_stone: { W: 8, D: 5.2, floor: 0.32, ceil: 2.62, door: { u: -1.2, w: 1.2, h: 2.05, arch: 0.35 }, wall: 'plaster_white', up: { axis: 'x', pts: [[2.6, 3.35], [0, 5.7]], windows: { left: [[0, 0.55, 3.86, 4.44]], right: [[0, 0.55, 3.86, 4.44]] } }, stairs: { wall: 'right', from: -1, run: 2.6 }, theme: 'dormitorio',
        windows: { front: [[1.7, 1.2, 1.075, 2.325], [-3, 0.8, 1.1, 2.3]], back: [[-2, 1, 1.15, 2.25], [2, 1, 1.15, 2.25]], left: [[0, 1, 1.15, 2.25]], right: [[0, 1, 1.15, 2.25]] } },
    house_mill: { round: 2.42, top: 2.12, W: 4.84, D: 4.84, front: 2.566, floor: 0.18, ceil: 3.52, door: { u: 0, w: 1.15, h: 1.95, arch: 0.34 }, wall: 'plaster', up: { round: 2.1, top: 1.86, floor: 3.72, ceil: 6.7, windows: { front: [[0, 0.75, 3.9, 4.52]], back: [[0, 0.75, 4.32, 5.28]] } }, stairs: { chord: 1.42, w: 0.78, from: -1, run: 2.5 }, theme: 'molino', windows: { side: [2.4, 3.4, 0.75] } },
    house_brick: { W: 7.6, D: 5, floor: 0.42, ceil: 2.74, door: { u: 0, w: 1.1, h: 2.2 }, wall: 'plaster_ochre', up: { axis: 'x', pts: [[2.5, 3.43], [0, 5.73]], windows: { left: [[0, 0.6, 3.96, 4.54]], right: [[0, 0.6, 3.96, 4.54]] } }, stairs: { wall: 'right', from: -1, run: 2.6 }, theme: 'comedor', porch: [-3.8, 3.8, 2.2, 0.4],
        windows: { front: [[-2.4, 1.15, 1.195, 2.545], [2.4, 1.15, 1.195, 2.545]], back: [[-1.8, 1, 1.195, 2.545], [1.8, 1, 1.195, 2.545]], left: [[0, 1.1, 1.195, 2.545]], right: [[0, 1.1, 1.195, 2.545]] } },
    house_barn: { W: 9, D: 6.4, floor: 0.4, ceil: 3.36, door: { u: 0, w: 3.0, h: 2.72, double: true }, wall: 'timber_grey', up: { axis: 'x', pts: [[3.2, 3.5], [1.98, 5.3], [0, 6.25]], windows: {} }, stairs: { wall: 'right', from: -1, run: 3.0 }, theme: 'granero', cut: 0.049, ground: 'farm',
        windows: { front: [[-3.2, 0.9, 1.45, 2.35], [3.2, 0.9, 1.45, 2.35]], back: [[-2.2, 0.9, 1.45, 2.35], [2.2, 0.9, 1.45, 2.35]], left: [[0, 0.9, 1.45, 2.35]], right: [] } },
    cabin: { W: 7.2, D: 5.6, floor: 0.38, ceil: 2.86, inset: 0.32, door: { u: 0, w: 1.2, h: 2.3 }, wall: 'floor_wood', up: { axis: 'x', pts: [[2.8, 4.0], [0, 5.85]], windows: {} }, stairs: { wall: 'left', from: -1, run: 2.7 }, theme: 'refugio', porch: [-2.7, 2.7, 2.45, 0.07],
        windows: { front: [[-2.35, 1.3, 1.55, 2.71], [2.35, 1.3, 1.55, 2.71]], back: [[0, 1.2, 1.5, 2.7]], left: [[0.1, 1.15, 1.5, 2.7]], right: [[-0.1, 1.15, 1.5, 2.7]] } },
    // Calle Mayor (blender/build_avenue.py)
    casa_troncos: { W: 7.6, D: 6, floor: 0.42, ceil: 2.66, inset: 0.3, door: { u: 0, w: 1.05, h: 2.1 }, wall: 'floor_wood', up: { axis: 'x', pts: [[3, 3.05], [0, 5.4]], windows: {} }, stairs: { wall: 'right', from: -1, run: 2.6 }, theme: 'dormitorio', porch: [-3.3, 3.3, 1.98, 0.42],
        windows: { front: [win(-2.4, 1.25, 1.25, 1.15), win(2.4, 1.25, 1.25, 1.15)], back: [win(0, 1.3, 1.25, 1.1)], left: [win(0.9, 1.1, 1.25, 1.1)], right: [win(0, 1.1, 1.25, 1.1)] } },
    casa_piedra: { W: 6.6, D: 7.4, floor: 0.32, ceil: 2.7, door: { u: -1.35, w: 1.1, h: 2.15 }, wall: 'plaster_white', up: { axis: 'z', pts: [[3.3, 3.15], [0, 6.3]], windows: { front: [win(0, 1, 3.75, 1.15)] } }, stairs: { wall: 'back', from: 1, run: 2.6 }, theme: 'salon',
        windows: { front: [win(1.35, 1.35, 1.2, 1.3)], right: [win(1.7, 1.1, 1.2, 1.2), win(-1.7, 1.1, 1.2, 1.2)], left: [win(1.5, 1.1, 1.2, 1.2)], back: [win(0, 1.2, 1.2, 1.2)] } },
    posada: { W: 7.8, D: 6.6, floor: 0.3, ceil: 2.7, door: { u: 0, w: 1.25, h: 2.1 }, wall: 'plaster', up: { full: true, W: 8.3, D: 7.1, floor: 2.96, ceil: 5.26, windows: { front: [win(-2.7, 1.05, 3.65, 1.25), win(0, 1.05, 3.65, 1.25), win(2.7, 1.05, 3.65, 1.25)], right: [win(0, 1.1, 3.65, 1.2)], left: [win(0, 1.1, 3.65, 1.2)], back: [win(-1.6, 1, 3.65, 1.2), win(1.6, 1, 3.65, 1.2)] } }, stairs: { wall: 'right', from: -1, run: 2.8 }, theme: 'posada',
        windows: { front: [win(-2.35, 1.5, 1.1, 1.25), win(2.35, 1.5, 1.1, 1.25)], right: [win(0, 1.2, 1.1, 1.2)], left: [win(0, 1.2, 1.1, 1.2)], back: [win(0, 1.2, 1.1, 1.2)] } },
    granero: { W: 7, D: 7.6, floor: 0.4, ceil: 2.7, door: { u: 1.3, w: 1.15, h: 2.15 }, wall: 'timber_grey', up: { axis: 'z', pts: [[3.5, 3.1], [0, 5.85]], windows: { front: [win(0, 1.1, 3.6, 1.2)] } }, stairs: { wall: 'back', from: 1, run: 2.7 }, theme: 'taller',
        windows: { front: [win(-1.4, 1.5, 1.25, 1.2)], right: [win(-1.8, 1.1, 1.3, 1.15), win(1.8, 1.1, 1.3, 1.15)], left: [win(0, 1.2, 1.3, 1.15)], back: [win(0, 1.2, 1.3, 1.1)] } },
    casa_ocre: { W: 8.2, D: 6.2, floor: 0.3, ceil: 2.72, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster_ochre', up: { axis: 'x', pts: [[3.1, 3.2], [0, 5.8]], windows: {} }, stairs: { wall: 'right', from: -1, run: 2.7 }, theme: 'comedor',
        windows: { front: [win(-2.6, 1.3, 1.15, 1.35), win(2.6, 1.3, 1.15, 1.35)], right: [win(0, 1.2, 1.2, 1.25)], left: [win(0, 1.2, 1.2, 1.25)], back: [win(-1.8, 1.2, 1.2, 1.2), win(1.8, 1.2, 1.2, 1.2)] } },
    panaderia: { W: 6.6, D: 7.2, floor: 0.36, ceil: 2.76, door: { u: -2, w: 1.1, h: 2.2 }, wall: 'plaster_cream', up: { axis: 'z', pts: [[3.3, 3.35], [0, 5.85]], windows: { front: [win(0, 1.1, 3.85, 1.05)] } }, stairs: { wall: 'back', from: 1, run: 2.7 }, theme: 'panaderia',
        windows: { front: [win(1, 3, 1, 1.55)], right: [win(-1.8, 1.1, 1.3, 1.2), win(1.8, 1.1, 1.3, 1.2)], left: [win(0, 1.1, 1.3, 1.2)], back: [win(0, 1.2, 1.3, 1.1)] } },
    casa_blanca: { W: 7.4, D: 6.4, floor: 0.45, ceil: 2.72, door: { u: -1.2, w: 1.1, h: 2.1 }, wall: 'plaster', up: { axis: 'x', pts: [[3.2, 3.2], [0, 6.3]], windows: {} }, stairs: { wall: 'left', from: -1, run: 2.7 }, theme: 'dormitorio', porch: [-2.8, 0.4, 1.68, 0.45],
        windows: { front: [win(2.1, 1.7, 1.3, 1.2)], right: [win(0, 1.3, 1.3, 1.2)], left: [win(0, 1.3, 1.3, 1.2)], back: [win(-1.6, 1.1, 1.3, 1.1), win(1.6, 1.1, 1.3, 1.1)] } },
    correos: { W: 6.8, D: 6.6, floor: 0.3, ceil: 2.76, door: { u: 0, w: 1.15, h: 2.2 }, wall: 'plaster_cream', up: { axis: 'z', pts: [[3.4, 3.2], [0, 5.65]], windows: { front: [win(0, 1, 3.7, 1.05)] } }, stairs: { wall: 'back', from: 1, run: 2.7 }, theme: 'correos',
        windows: { front: [win(-2.15, 1.2, 1.3, 1.25), win(2.15, 1.2, 1.3, 1.25)], right: [win(-1.5, 1.1, 1.35, 1.15), win(1.5, 1.1, 1.35, 1.15)], left: [win(0, 1.2, 1.35, 1.15)], back: [win(0, 1.2, 1.35, 1.1)] } },
}

// ── Iron Bay (blender/build_ciudad.py): bajo con tienda y primer piso; de ahí para arriba, ventanas encendidas
const fila = (n, W, y, w, h) => Array.from({ length: n }, (_, i) => [-W / 2 + (i + 0.5) * W / n, w, y, y + h])
const lunas = (at) => (at ? [[-4.62, at - 0.745], [at + 0.745, 4.62]] : [[-4.62, -0.745], [0.745, 4.62]]).filter(([a, b]) => b - a > 0.8).map(([a, b]) => [(a + b) / 2, b - a - 0.1, 0.8, 2.65])
const F1 = 3.62, piso = (id, at, front, back = [F1 + 0.7, 1.7]) => ({ id, W: 10, D: 10, floor: 0.18, ceil: 3.26, inset: 0.27, cut: -0.165, front: 5, door: { u: at, w: 1.05, h: 2 }, wall: 'plaster', theme: 'tienda', hoja: /madera|vidrio|brass/,
    windows: { front: lunas(at), back: fila(3, 10, 1, 1, 1.7) },
    up: { full: true, W: 10, D: 10, floor: 3.6, ceil: 6.45, windows: { front, back: fila(3, 10, back[0], 1, back[1]) } }, stairs: { wall: at > 0 ? 'left' : 'right', from: -1, run: 3.5 } })
Object.assign(PLANS, {
    piso_ladrillo: piso('piso_ladrillo', 0, fila(3, 10, F1 + 0.62, 1.15, 1.95)), piso_crema: piso('piso_crema', -3.6, fila(3, 10, F1 + 0.1, 1.15, 2.45)), piso_alto: piso('piso_alto', 3.6, fila(4, 9.1, F1 + 0.6, 0.98, 1.85)),
    piso_mirador: piso('piso_mirador', 0, [[-3.45, 1.1, F1 + 0.1, F1 + 2.5], [3.45, 1.1, F1 + 0.1, F1 + 2.5]]), piso_escalon: piso('piso_escalon', -3.6, fila(4, 9.4, F1 + 0.6, 1, 1.95)), piso_piedra: piso('piso_piedra', 0, fila(3, 10, F1 + 0.2, 1.25, 2.35)),
    hotel: { id: 'hotel', W: 16, D: 11, floor: 0.18, ceil: 3.26, inset: 0.27, cut: -0.165, front: 5.5, door: { u: 0, w: 1.5, h: 2.34, double: true }, wall: 'plaster', theme: 'hotel', hoja: /madera|vidrio|brass/, windows: { front: [-6, -3.1, 3.1, 6].map(x => [x, 2, 0.7, 2.9]), back: fila(4, 16, 1, 1, 1.7) },
        up: { full: true, W: 16, D: 11, floor: 3.6, ceil: 6.45, windows: { front: fila(5, 16, F1 + 0.1, 1.15, 2.45), back: fila(4, 16, F1 + 0.7, 1, 1.7) } }, stairs: { wall: 'right', from: -1, run: 3.6 } },
    banco: { id: 'banco', W: 14, D: 11, floor: 0.5, ceil: 4.12, inset: 0.27, cut: -0.165, front: 5.5, door: { u: 0, w: 1.7, h: 2.94, double: true }, wall: 'plaster_cream', theme: 'banca', hoja: /madera|brass/, windows: { front: [-4.6, 4.6].map(x => [x, 1.3, 1.4, 4]), back: fila(3, 14, 1.4, 1, 1.8), left: fila(3, 11, 1.6, 1.1, 1.9), right: fila(3, 11, 1.6, 1.1, 1.9) },
        up: { full: true, W: 14, D: 11, floor: 4.4, ceil: 7.7, windows: { front: [-4.6, -1.6, 1.6, 4.6].map(x => [x, 1.25, 5.2, 7.1]), back: fila(3, 14, 5.2, 1, 1.8), left: fila(3, 11, 5.2, 1.1, 1.9), right: fila(3, 11, 5.2, 1.1, 1.9) } }, stairs: { wall: 'right', from: -1, run: 4.2 } },
    almacen: { id: 'almacen', W: 16, D: 12, floor: 0.2, ceil: 4.0, inset: 0.27, cut: -0.165, front: 6, door: { u: 0, w: 2.9, h: 2.8, double: true }, wall: 'ladrillo_viejo', theme: 'almacen', hoja: /paint|iron/, windows: { front: [-5.6, 5.6].map(x => [x, 1.5, 1.3, 2.85]), back: fila(4, 16, 1.4, 1.2, 1.3), left: fila(3, 12, 1.4, 1.2, 1.3), right: fila(3, 12, 1.4, 1.2, 1.3) },
        up: { full: true, W: 16, D: 12, floor: 4.25, ceil: 7.1, windows: { front: [-5.6, 5.6].map(x => [x, 1.4, 5, 6.55]), back: fila(4, 16, 5.1, 1.2, 1.3), left: fila(3, 12, 5.1, 1.2, 1.3), right: fila(3, 12, 5.1, 1.2, 1.3) } }, stairs: { wall: 'right', from: -1, run: 4 } },
    fabrica: { id: 'fabrica', W: 32, D: 14, floor: 0.2, ceil: 3.95, inset: 0.35, cut: -0.165, front: 7, door: { u: -10, w: 2.6, h: 2.8, double: true }, wall: 'ladrillo_viejo', theme: 'hilatura', hoja: /paint|iron/, windows: { front: Array.from({ length: 9 }, (_, i) => -14.1 + i * 3.525).filter(x => Math.abs(x + 10) > 2.6).map(x => [x, 2.3, 1.1, 3.4]), right: fila(3, 14, 1.1, 2.2, 2.2), left: fila(3, 14, 1.1, 2.2, 2.2) },
        up: { full: true, W: 32, D: 14, floor: 4.2, ceil: 7.95, windows: { front: Array.from({ length: 9 }, (_, i) => [-14.1 + i * 3.525, 2.3, 5.1, 7.4]), left: fila(3, 14, 5.1, 2.2, 2.2), right: fila(3, 14, 5.1, 2.2, 2.2) } }, stairs: { wall: 'left', from: -1, run: 4.2 } },
    central: { id: 'central', W: 20, D: 13, floor: 0.2, ceil: 7.2, inset: 0.35, cut: -0.165, front: 6.5, door: { u: 0, w: 2.9, h: 2.9, double: true }, wall: 'azulejo', theme: 'dinamos', hoja: /paint|iron/, windows: { front: [-7.6, -4.2, 4.2, 7.6].map(x => [x, 2.4, 1.6, 5.6]), back: [-7.6, -4.2, 0, 4.2, 7.6].map(x => [x, 2.4, 1.6, 5.6]), left: [-3.6, 0, 3.6].map(x => [x, 2.4, 1.6, 5.6]), right: [-3.6, 0, 3.6].map(x => [x, 2.4, 1.6, 5.6]) } },
    cantina: { id: 'cantina', W: 19, D: 11.5, floor: 0.56, ceil: 4.6, inset: 0.31, cut: -0.165, front: 5.75, door: { u: 2.5, w: 1.5, h: 2.4, double: true }, wall: 'plaster_cream', theme: 'cantina', hoja: /madera|vidrio|brass/, windows: { front: [-7.1, -4.1, -0.9, 5.9].map(x => [x, 1.7, 1.31, 3.7]), back: [-5.9, 0.9, 4.1, 7.1].map(x => [x, 1.7, 1.31, 3.7]), left: [-3, 0, 3].map(x => [x, 1.3, 1.5, 3.65]) } },
})
PLANS.espera = { ...PLANS.cantina, id: 'espera', theme: 'espera', W: 24, door: { u: 0, w: 1.5, h: 2.4, double: true }, windows: { front: [-9.6, -6.6, -3.4, 3.4, 6.6, 9.6].map(x => [x, 1.7, 1.31, 3.7]), back: [-9.6, -6.6, -3.4, 3.4, 6.6, 9.6].map(x => [x, 1.7, 1.31, 3.7]), left: [], right: [-3, 0, 3].map(x => [x, 1.3, 1.5, 3.65]) } }

// Casas que se levantan en el propio juego (adobes, cabañas, molinos blancos, casetas…)
export const adobe = (w, d, h, door, windows, side, up) => ({ id: 'adobe', W: w, D: d, floor: 0.1, ceil: h - 0.34, inset: 0.34, cut: 0.14, front: d / 2 + 0.02, door: { u: door, w: 0.95, h: 1.88 }, wall: 'plaster', theme: 'adobe', hoja: /paint|barnwood|iron/, windows: { front: windows.map(x => [x, 0.62, 1.15, 1.87]), right: side.map(z => [-z, 0.62, 1.15, 1.87]) }, ...(up ? { up: { full: true, W: up[0], D: up[1], floor: h - 0.02, ceil: h + up[2] - 0.42, windows: {} }, stairs: { chord: up[0] / 2 - 0.34 - 0.5, w: 0.84, from: -1, start: up[1] / 2 - 0.4, run: 2.2 } } : {}) })
export const LENADOR = { id: 'lenador', hoja: /barnwood/, W: 5.66, D: 4.66, floor: 0.08, ceil: 2.6, inset: 0.3, cut: 0.1, door: { u: -0.85, w: 0.95, h: 1.87 }, wall: 'floor_wood', theme: 'refugio', windows: { front: [[1.15, 0.82, 1.12, 1.88]] } }
export const PUERTO = { id: 'puerto', hoja: /barnwood|iron/, W: 5.62, D: 4.42, floor: 0.06, ceil: 2.16, inset: 0.44, cut: 0.1, door: { u: -1.0, w: 0.96, h: 1.92 }, wall: 'stone', theme: 'refugio', windows: { front: [[1.1, 0.8, 0.85, 1.7]] } }
export const CASETA = { id: 'caseta', hoja: /barnwood|white/, W: 3, D: 3.2, floor: 0.05, ceil: 2.12, inset: 0.1, cut: 0.1, front: 1.68, door: { u: -0.5, w: 0.8, h: 1.7 }, wall: 'planks', theme: 'caseta', windows: { front: [[0.75, 0.56, 1.02, 1.58]] } }
export const MOLINO = { id: 'molino_blanco', hoja: /paint|dark/, round: 2.42, top: 2.26, W: 5.4, D: 5.4, front: 2.72, floor: 0.38, ceil: 3.24, door: { u: 0, w: 1, h: 1.96 }, wall: 'plaster', theme: 'molino', windows: {}, up: { round: 2.2, top: 2.06, floor: 3.46, ceil: 6.1, windows: {} }, stairs: { chord: 1.5, w: 0.8, from: -1, run: 2.45 } }
export const ERMITA = { id: 'ermita', W: 5.3, D: 7.5, floor: 0.12, ceil: 3.15, inset: 0.52, cut: 0.1, front: 3.8, door: { u: 0, w: 1.5, h: 2.34, double: true }, wall: 'plaster_white', theme: 'ermita', hoja: /barnwood|iron/, windows: { left: [[-1.8, 0.54, 1.5, 2.6], [1.2, 0.54, 1.5, 2.6]], right: [[1.8, 0.54, 1.5, 2.6], [-1.2, 0.54, 1.5, 2.6]] } }
export const TORRE = { id: 'torre', W: 8.6, D: 7.4, floor: 0.16, ceil: 4.3, inset: 0.7, cut: 0.12, front: 4.15, door: { u: 0, w: 1.3, h: 2.24 }, wall: 'stone', theme: 'torre', hoja: /planks_dark|iron/, windows: {}, up: { full: true, W: 8.6, D: 7.4, floor: 4.5, ceil: 8.3, windows: { front: [[-2, 0.62, 4.72, 6.08], [2, 0.62, 4.72, 6.08]] } }, stairs: { wall: 'right', from: -1, run: 4.2 } }

// Punto de una fachada: u a lo largo, d hacia fuera
export function onFace(plan, f, u, d)
{
    const { W, D } = plan
    return f === 'front' ? [u, D / 2 + d] : f === 'back' ? [-u, -D / 2 - d] : f === 'left' ? [-W / 2 - d, u] : [W / 2 + d, -u]
}

// ── Niveles de una casa: [planta baja, piso de arriba], ya con sus alturas
const levels = new Map()
export function levelsOf(plan)
{
    if(levels.has(plan)) return levels.get(plan)
    const t = plan.inset ?? 0.24, base = { ...plan, level: 0, t, hx: plan.round ? 1.7 : plan.W / 2 - t, hz: plan.round ? 1.7 : plan.D / 2 - t }, out = [base]
    if(plan.up)
    {
        const u = plan.up, W = u.W ?? plan.W, D = u.D ?? plan.D, floor = u.floor ?? plan.ceil + 0.2, up = { ...plan, ...u, up: null, W, D, floor, level: 1, door: null, porch: null, t, hx: u.round ? 1.55 : W / 2 - t, hz: u.round ? 1.55 : D / 2 - t }
        if(u.pts)
        {
            // altura libre bajo el tejado a una distancia de la cumbrera
            up.under = (s) => { s = Math.abs(s); for(let k = 0; k < u.pts.length - 1; k++) { const [a, ya] = u.pts[k], [b, yb] = u.pts[k + 1]; if(s <= a + 1e-6 && s >= b - 1e-6 || k === 0 && s > a) return ya + (yb - ya) * (a - s) / (a - b) - 0.26 } return u.pts.at(-1)[1] - 0.26 }
            const span = u.axis === 'x' ? up.hz : up.hx, at = (h) => { let s = span; while(s > 0 && up.under(s) < floor + h) s -= 0.02; return s }
            up.knee = Math.min(span, at(0.7)); up.stand = at(1.62); up.ceil = Math.min(up.under(0) - 0.12, floor + 2.75); up.flat = at(up.ceil - floor)
        }
        // la escalera: arranque, dirección, largo, ancho y hueco en el techo
        const s = plan.stairs, w = s.w ?? 0.92, rise = floor - plan.floor, n = Math.ceil(rise / 0.215), along = s.wall === 'back' ? 'x' : 'z', L = along === 'x' ? base.hx : s.chord ? s.start ?? 1.32 : base.hz, off = s.chord ?? ((s.wall === 'back' ? base.hz : base.hx) - w / 2 - 0.015)
        const st = { n, w, run: s.run, rise, along, dir: -s.from, y0: plan.floor, y1: floor }
        if(along === 'x') { st.x = s.from * (L - 0.55); st.z = -off } else { st.x = (s.wall === 'left' ? -1 : 1) * off; st.z = s.from * (L - (s.chord ? 0 : 0.55)) }
        const e = [st.x + (along === 'x' ? st.dir * s.run : 0), st.z + (along === 'z' ? st.dir * s.run : 0)]; st.end = e
        st.rect = along === 'x' ? { x0: Math.min(st.x, e[0]), x1: Math.max(st.x, e[0]), z0: st.z - w / 2, z1: st.z + w / 2 } : { x0: st.x - w / 2, x1: st.x + w / 2, z0: Math.min(st.z, e[1]), z1: Math.max(st.z, e[1]) }
        base.st = up.st = st; out.push(up)
    }
    levels.set(plan, out); return out
}
