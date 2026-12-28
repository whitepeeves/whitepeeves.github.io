import { enValle } from '../config.js'
// El ropero: qué prendas hay, cómo se llaman, en qué telas y colores vienen y dónde aparecen.
// Las mallas salen de blender/build_ropa.py; cada una reparte sus vértices en cinco tonos:
// 0 tela principal · 1 segunda tela o cuero · 2 botones o suela · 3 metal · 4 cuerda.

// Tejidos que sabe dibujar el material (Ropa.js)
export const T = { algodon: 0, rayas: 1, diplomatica: 2, cuadros: 3, espiga: 4, topos: 5, pana: 6, paja: 7, borrego: 8, cuero: 9, fieltro: 10, metal: 11, vaquero: 12, tweed: 13, pano: 14, punto: 15, ante: 16, sarape: 17, franjas: 18 }

const LATON = ['#b98d45', T.metal], ACERO = ['#a9adb0', T.metal], HUESO = ['#d8ccb2', T.algodon], CUERNO = ['#3a2a1e', T.cuero], SUELA = ['#2a1c14', T.cuero]
// un tono: [color, tejido, segundo color]
const c = (nombre, a, b = a, boton = HUESO, metal = LATON, cuerda = ['#b39a6a', T.algodon]) => ({ nombre, tonos: [a, b, boton, metal, cuerda] })

export const SITIOS = [
    { id: 'cabeza', nombre: 'Cabeza', vista: 'cabeza', libre: true },
    { id: 'cuello', nombre: 'Cuello', vista: 'cabeza', libre: true },
    { id: 'camisa', nombre: 'Camisa', vista: 'torso' },
    { id: 'chaleco', nombre: 'Chaleco', vista: 'torso', libre: true },
    { id: 'abrigo', nombre: 'Abrigo', vista: 'cuerpo', libre: true },
    { id: 'manos', nombre: 'Manos', vista: 'torso', libre: true },
    { id: 'cinto', nombre: 'Cinto', vista: 'cadera', libre: true },
    { id: 'pantalon', nombre: 'Pantalón', vista: 'piernas' },
    { id: 'zahones', nombre: 'Zahones', vista: 'piernas', libre: true },
    { id: 'botas', nombre: 'Botas', vista: 'pies' },
    { id: 'mochila', nombre: 'Mochila', vista: 'espalda', libre: true },
]

export const PRENDAS = [
    { id: 'sombrero_vaquero', sitio: 'cabeza', nombre: 'Sombrero de vaquero', texto: 'Fieltro de castor, copa hundida y ala levantada de tanto agarrarla.', telas: [
        c('Tabaco', ['#6b4a2e', T.fieltro], ['#33200f', T.cuero]), c('Carbón', ['#2b2826', T.fieltro], ['#6b4526', T.cuero]), c('Arena', ['#b69a6c', T.fieltro], ['#4a2f1a', T.cuero]), c('Hueso', ['#d6cbb2', T.fieltro], ['#231a14', T.cuero])] },
    { id: 'sombrero_llano', sitio: 'cabeza', nombre: 'Sombrero de ala plana', texto: 'Copa baja y ala recta. El de los predicadores, los tahúres y la gente seria.', telas: [
        c('Negro', ['#211f1f', T.fieltro], ['#3b3632', T.pano]), c('Gris perla', ['#8b877e', T.fieltro], ['#2c2a2a', T.pano]), c('Castaño', ['#54382a', T.fieltro], ['#2a1a12', T.pano])] },
    { id: 'bombin', sitio: 'cabeza', nombre: 'Bombín', texto: 'Duro como una olla. En la ciudad no se va a ningún sitio sin él.', telas: [
        c('Negro', ['#1f1d1e', T.fieltro], ['#0f0e0f', T.pano]), c('Pardo', ['#4c3524', T.fieltro], ['#24170f', T.pano]), c('Gris', ['#6e6c69', T.fieltro], ['#2a292a', T.pano])] },
    { id: 'sombrero_paja', sitio: 'cabeza', nombre: 'Sombrero de paja', texto: 'Para la siega. Pesa menos que una pluma y deja pasar el aire.', telas: [
        c('Cinta negra', ['#d9b872', T.paja, '#a87f3f'], ['#241d18', T.pano]), c('Cinta roja', ['#d2ad66', T.paja, '#9c7438'], ['#8c2f24', T.pano]), c('Vieja', ['#b39761', T.paja, '#7d6236'], ['#4c4a3d', T.pano])] },
    { id: 'gorra', sitio: 'cabeza', nombre: 'Gorra de paño', texto: 'De ferroviario, de repartidor, de cualquiera que madrugue.', telas: [
        c('Espiga gris', ['#77736a', T.espiga, '#4d4a45'], ['#4d4a45', T.pano]), c('Tweed pardo', ['#6d5438', T.tweed, '#b79b6a'], ['#4d3a27', T.pano]), c('Cuadros', ['#5b5d50', T.cuadros, '#8c3b2a'], ['#3f4038', T.pano])] },
    { id: 'panuelo', sitio: 'cuello', nombre: 'Pañuelo', texto: 'Contra el polvo, contra el sol y para secarse la frente.', telas: [
        c('Rojo de topos', ['#9c2a20', T.topos, '#efe3cc']), c('Azul de topos', ['#2c4368', T.topos, '#e8e0cf']), c('Mostaza', ['#b8852e', T.algodon]), c('Negro', ['#262424', T.topos, '#8d8678'])] },
    { id: 'corbatin', sitio: 'cuello', nombre: 'Corbatín de lazo', texto: 'Para bodas, bautizos y partidas de cartas.', telas: [
        c('Negro', ['#17161a', T.pano]), c('Granate', ['#651a22', T.pano]), c('Verde', ['#21452f', T.pano])] },
    { id: 'bufanda', sitio: 'cuello', nombre: 'Bufanda de punto', texto: 'Dos vueltas y al norte. Alguien la tejió con paciencia.', telas: [
        c('Musgo', ['#4e6143', T.punto, '#34442d']), c('Rayas', ['#8c3a2a', T.punto, '#cbb88f']), c('Crema', ['#d3c5a5', T.punto, '#a8966f'])] },
    { id: 'camisa_trabajo', sitio: 'camisa', nombre: 'Camisa de faena', texto: 'Algodón recio, dos bolsillos con tapeta y codos de sobra.', telas: [
        c('Verde', ['#46604a', T.algodon]), c('Cuadros rojos', ['#8f2f27', T.cuadros, '#2a1d1c']), c('Rayas azules', ['#d9d2c0', T.rayas, '#4c6488']), c('Azul lavado', ['#5c7694', T.vaquero, '#8fa4ba']), c('Blanca', ['#ddd6c6', T.algodon])] },
    { id: 'camisa_pechera', sitio: 'camisa', nombre: 'Camisa de pechera', texto: 'Con el peto abotonado a los lados, como las de los bomberos y los conductores de diligencia.', telas: [
        c('Roja', ['#8a2a22', T.pano], ['#93332a', T.pano]), c('Azul marino', ['#28344e', T.pano], ['#30405f', T.pano]), c('Crudo y negro', ['#cdbf9f', T.algodon], ['#2b2725', T.pano])] },
    { id: 'camiseta', sitio: 'camisa', nombre: 'Camiseta de felpa', texto: 'Ropa interior de cuerpo entero, sin cuello y con tres botones. En verano, de sobra.', telas: [
        c('Cruda', ['#d2c5a8', T.punto, '#b7a888']), c('Roja', ['#97382c', T.punto, '#75281f']), c('Gris', ['#8c8a84', T.punto, '#6e6c67']), c('Marinera', ['#ddd5c2', T.franjas, '#35425a'])] },
    { id: 'chaleco_lana', sitio: 'chaleco', nombre: 'Chaleco de lana', texto: 'Con solapa y dos bolsillos: uno para el reloj y otro para el dedo.', telas: [
        c('Canela', ['#8a6a48', T.tweed, '#c7a878'], undefined, CUERNO), c('Diplomática', ['#2b2b31', T.diplomatica, '#8b8d95'], undefined, CUERNO), c('Espiga', ['#6b6a60', T.espiga, '#44433d'], undefined, CUERNO), c('Granate', ['#5a1f24', T.pano], undefined, LATON), c('Cuadros', ['#7a6a45', T.cuadros, '#3c2f22'], undefined, CUERNO)] },
    { id: 'chaleco_cuero', sitio: 'chaleco', nombre: 'Chaleco de cuero', texto: 'Abierto, con conchos de plata y el canto ribeteado.', telas: [
        c('Pardo', ['#5e3a21', T.cuero], ['#3b2414', T.cuero], HUESO, ACERO), c('Negro', ['#262120', T.cuero], ['#141111', T.cuero], HUESO, ACERO), c('Ante', ['#9a7448', T.ante], ['#5d3d22', T.cuero], HUESO, LATON)] },
    { id: 'tirantes', sitio: 'chaleco', nombre: 'Tirantes', texto: 'El cinturón es una moda pasajera. Esto no falla.', telas: [
        c('Cuero', ['#4c2d18', T.cuero]), c('Rayas', ['#8d2f28', T.rayas, '#e3d5b4']), c('Negros', ['#201e1e', T.pano])] },
    { id: 'chaqueta', sitio: 'abrigo', nombre: 'Chaqueta de paño', texto: 'La de los domingos. Lana buena y corte de sastre.', telas: [
        c('Negra', ['#26252a', T.pano], undefined, CUERNO), c('Pana castaña', ['#6a4a2e', T.pana, '#46301d'], undefined, CUERNO), c('Espiga gris', ['#6f6d67', T.espiga, '#474641'], undefined, CUERNO), c('Tweed verde', ['#4f5a40', T.tweed, '#a39a62'], undefined, CUERNO)] },
    { id: 'guardapolvo', sitio: 'abrigo', nombre: 'Guardapolvo', texto: 'Lona hasta media pierna, para muchos días de camino.', telas: [
        c('Arena', ['#a08a64', T.algodon], undefined, CUERNO), c('Encerado', ['#4a3a29', T.cuero], undefined, CUERNO), c('Gris', ['#6a6862', T.algodon], undefined, CUERNO), c('Negro', ['#242223', T.pano], undefined, CUERNO)] },
    { id: 'zamarra', sitio: 'abrigo', nombre: 'Zamarra de borreguito', texto: 'Piel por fuera y lana por dentro. En la Costa Fría no hay otra.', telas: [
        c('Miel', ['#8e6036', T.ante], ['#d9cbab', T.borrego], CUERNO), c('Chocolate', ['#4b2f1f', T.ante], ['#c2b08c', T.borrego], CUERNO), c('Ceniza', ['#5d5650', T.ante], ['#dcd6ca', T.borrego], CUERNO)] },
    { id: 'poncho', sitio: 'abrigo', nombre: 'Poncho', texto: 'Una manta con un agujero, y el mejor invento del desierto.', telas: [
        c('Teja', ['#9a4a30', T.sarape, '#e0c793'], ['#e0cfa6', T.algodon]), c('Oliva', ['#6b6440', T.sarape, '#d9cba2'], ['#d9cba2', T.algodon]), c('Añil', ['#30486a', T.sarape, '#d8c9a8'], ['#d8c9a8', T.algodon]), c('Lana cruda', ['#b8a684', T.sarape, '#57412c'], ['#57412c', T.algodon])] },
    { id: 'guantes', sitio: 'manos', nombre: 'Guantes de montar', texto: 'Piel vuelta, con el puño ancho.', telas: [
        c('Ante', ['#a07c4e', T.ante], ['#8a673d', T.ante]), c('Pardos', ['#4e311d', T.cuero], ['#3c2515', T.cuero]), c('Negros', ['#211d1c', T.cuero], ['#191615', T.cuero])] },
    { id: 'cinturon', sitio: 'cinto', nombre: 'Cinturón', texto: 'Cuero de cuatro dedos y hebilla de latón.', telas: [
        c('Pardo', ['#5a3820', T.cuero]), c('Negro', ['#211c1a', T.cuero], undefined, HUESO, ACERO), c('Miel', ['#8d5e30', T.cuero])] },
    { id: 'canana', sitio: 'cinto', nombre: 'Canana', texto: 'Cinto de cartuchos de cuando esto era tierra sin ley. Hoy es puro adorno.', telas: [
        c('Parda', ['#4f301b', T.cuero], undefined, ['#9a5a38', T.metal]), c('Negra', ['#1f1a19', T.cuero], undefined, ['#9a5a38', T.metal])] },
    { id: 'pantalon', sitio: 'pantalon', nombre: 'Pantalón', texto: 'Talle alto y remaches en los bolsillos, que es donde se rompen.', telas: [
        c('Lona parda', ['#5b4a36', T.algodon]), c('Vaquero', ['#34435e', T.vaquero, '#71839d']), c('Raya fina', ['#3a393d', T.diplomatica, '#8a8a90']), c('Pana', ['#6b4f30', T.pana, '#473219']), c('Tweed', ['#77705e', T.tweed, '#c0b592']), c('Crudo', ['#b3a688', T.algodon])] },
    { id: 'zahones', sitio: 'zahones', nombre: 'Zahones', texto: 'Cuero sobre el pantalón, contra la espina y el alambre. Los flecos escurren el agua.', telas: [
        c('Pardos', ['#6a4226', T.cuero], ['#4a2d18', T.ante], HUESO, ACERO), c('Ante', ['#a07a4c', T.ante], ['#7d5b34', T.ante], HUESO, ACERO), c('Negros', ['#262120', T.cuero], ['#181413', T.ante], HUESO, ACERO)] },
    { id: 'botas_trabajo', sitio: 'botas', nombre: 'Botas de faena', texto: 'De cordones, con suela doble. Duran más que el dueño.', telas: [
        c('Pardas', ['#6a4426', T.cuero], ['#2b1c12', T.cuero], SUELA), c('Negras', ['#262121', T.cuero], ['#0f0d0d', T.cuero], SUELA), c('Ante', ['#93704a', T.ante], ['#4a3422', T.cuero], ['#c0a67c', T.cuero])] },
    { id: 'botas_vaqueras', sitio: 'botas', alta: true, nombre: 'Botas vaqueras', texto: 'Punta fina, tacón alto, caña bordada y espuelas que se oyen llegar.', telas: [
        c('Coñac', ['#7a4724', T.cuero], ['#4a2914', T.cuero], SUELA, ACERO), c('Negras', ['#221d1d', T.cuero], ['#100d0d', T.cuero], SUELA, ACERO), c('Granate', ['#5a2119', T.cuero], ['#2f110c', T.cuero], SUELA, LATON)] },
    { id: 'botas_montar', sitio: 'botas', alta: true, nombre: 'Botas de montar', texto: 'Hasta la rodilla, lisas y bien lustradas.', telas: [
        c('Negras', ['#1f1b1b', T.cuero], ['#4d2f1a', T.cuero], SUELA), c('Castañas', ['#5c3820', T.cuero], ['#38200f', T.cuero], SUELA)] },
    { id: 'mochila', sitio: 'mochila', nombre: 'Mochila', texto: 'Lona, cuero, una cuerda y la manta enrollada. Todo lo que hace falta.', telas: [
        c('Oliva', ['#5f5c3e', T.algodon], ['#5a3520', T.cuero], ['#7e3127', T.sarape, '#c9ab78']), c('Arena', ['#9a8660', T.algodon], ['#5a3520', T.cuero], ['#35506e', T.sarape, '#d0bf97']), c('Gris', ['#5a5b5c', T.algodon], ['#2a211d', T.cuero], ['#6a6444', T.sarape, '#cabd92'])] },
]
export const prenda = (id) => PRENDAS.find(p => p.id === id)

// Con lo que se empieza
export const PUESTO = { cabeza: null, cuello: null, camisa: ['camisa_trabajo', 0], chaleco: ['chaleco_lana', 0], abrigo: null, manos: null, cinto: ['cinturon', 0], pantalon: ['pantalon', 0], zahones: null, botas: ['botas_trabajo', 0], mochila: ['mochila', 0] }
export const DE_SERIE = ['camisa_trabajo', 'camiseta', 'chaleco_lana', 'tirantes', 'pantalon', 'botas_trabajo', 'cinturon', 'panuelo', 'gorra', 'mochila']

// Baúles repartidos por la isla: cada uno guarda una prenda. pista: lo que se lee en el armario mientras no aparece.
export const BAULES = enValle([
    { da: 'sombrero_paja', x: 4.9, z: -15.4, pista: 'Muy cerca de la cabaña' },
    { da: 'bombin', x: 27.5, z: 73.4, pista: 'A un extremo de la Calle Mayor' },
    { da: 'chaleco_cuero', x: -121, z: 73, pista: 'En la granja del oeste' },
    { da: 'camisa_pechera', x: 438, z: 14, pista: 'En La Bodega, entre viñas' },
    { da: 'corbatin', x: 254, z: -59, pista: 'En el patio del castillo' },
    { da: 'chaqueta', x: 416, z: -87, pista: 'En Los Molinos' },
    { da: 'sombrero_llano', x: 20.5, z: -287, pista: 'En el Refugio del Puerto, en lo alto del paso' },
    { da: 'sombrero_vaquero', x: 352, z: -521, pista: 'Cerca del apeadero de Dust Devil, en el desierto' },
    { da: 'poncho', x: 374, z: -545, pista: 'A la orilla del Oasis' },
    { da: 'canana', x: 267, z: -668, pista: 'Donde acaba el sendero del Barranco' },
    { da: 'zahones', x: -2, z: -517, pista: 'En Prado Alto, al otro lado de la cordillera' },
    { da: 'botas_vaqueras', x: -492, z: -574, pista: 'En Granja Calabaza, en el Bosque Rojo' },
    { da: 'guantes', x: -392, z: -683, pista: 'En la casa del leñador, junto al Lago Carmín' },
    { da: 'zamarra', x: 141, z: -926, pista: 'En Aldea Blanca, en la Costa Fría' },
    { da: 'bufanda', x: 421, z: -954, pista: 'Entre los Menhires del norte' },
    { da: 'botas_montar', x: 751, z: -103, pista: 'En el Cortijo del Olivar' },
    { da: 'guardapolvo', x: 727, z: -664, pista: 'En el Puerto de Ceniza, al pie del volcán' },
])
