import { OFICIO } from './vecinos.js'

// Lo que dice la gente. Cada vecino contesta según cómo es, cuánto te conoce, la hora, el tiempo y su oficio.
const pick = (l) => l[Math.floor(Math.random() * l.length)]
const o = (p, m, f) => p.sexo === 'f' ? f : m
export const NIVELES = [[0, 'Sin conocerse'], [10, 'Conocidos'], [30, 'Amigos'], [60, 'Buenos amigos'], [85, 'Amigos del alma']]
export const nivel = (a) => { let k = 0; NIVELES.forEach(([v], i) => { if(a >= v) k = i }); return k }
export const oficio = (p) => OFICIO[p.oficio] ?? ''
const parte = (h) => h < 6 ? 'noche' : h < 13 ? 'día' : h < 20.5 ? 'tarde' : 'noche'
export const buenas = (h) => ({ día: '¡Buenos días!', tarde: '¡Buenas tardes!', noche: '¡Buenas noches!' })[parte(h)]

const PRIMERA = {
    amable: (p, c) => [`${buenas(c.h)} No te había visto por aquí. Soy ${p.nombre}, ${oficio(p)}.`, `¡Anda, cara nueva! Me llamo ${p.nombre}. Bienvenida sea la gente que viene andando.`],
    timida: (p, c) => [`Ah… hola. Soy ${p.nombre}. Perdona, no esperaba a nadie.`, `H-hola. ${p.nombre}, para servirte. O bueno… para saludarte.`],
    gruñona: (p, c) => [`¿Sí? ${p.nombre}. ¿Querías algo?`, `Hmm. Otra persona de paseo. Yo soy ${p.nombre}, y estoy trabajando.`],
    bromista: (p, c) => [`¡Hombre, por fin alguien que no me debe dinero! Soy ${p.nombre}.`, `${buenas(c.h)} ${p.nombre}, a tu servicio. Las bromas son gratis; las buenas, no.`],
    soñadora: (p, c) => [`Hola… estaba mirando las nubes y no te he oído llegar. Soy ${p.nombre}.`, `Qué luz hay a esta hora, ¿verdad? Me llamo ${p.nombre}.`],
    orgullosa: (p, c) => [`${buenas(c.h)} ${p.nombre}, ${oficio(p)}. ${o(p, 'El mejor', 'La mejor')} de estos valles, dicen.`, `Soy ${p.nombre}. Seguro que ya te han hablado de mí.`],
}
const VUELVE = {
    amable: (p, c) => [`¡Hola otra vez! Me alegro de verte.`, `${buenas(c.h)} ¿Qué tal el paseo?`, `¡Mira quién viene! ¿Cómo estás?`],
    timida: (p, c) => [`Hola… qué bien que hayas vuelto.`, `Ah, eres tú. Menos mal.`, `${buenas(c.h)} Me… me acordaba de ti.`],
    gruñona: (p, c) => [`Tú otra vez. Bueno, podría ser peor.`, `Hmm. ${buenas(c.h)}`, `¿Qué, sigues sin nada que hacer?`],
    bromista: (p, c) => [`¡Mi visita favorita! Bueno, la única que viene andando.`, `¡Alerta, que llega la alegría de la huerta!`, `¿Tú por aquí? ¡Escondan el pan!`],
    soñadora: (p, c) => [`Justo pensaba en gente que va y viene, como los trenes. Y apareces.`, `Hola. Hoy el valle huele distinto, ¿lo notas?`],
    orgullosa: (p, c) => [`Has hecho bien en volver.`, `${buenas(c.h)} Llegas a tiempo de ver cómo se hacen las cosas.`],
}
const AMIGO = {
    amable: (p) => [`¡Qué alegría! Ven, cuéntame.`, `Contigo da gusto parar un rato.`], timida: (p) => [`¡Hola! Contigo ya no me pongo ${o(p, 'nervioso', 'nerviosa')}.`, `Tenía ganas de verte. Ya está, ya lo he dicho.`],
    gruñona: (p) => [`Anda, pasa. Contigo hago una excepción.`, `Si no fueras tú, seguiría trabajando.`], bromista: (p) => [`¡Mi persona favorita del valle! Y mira que hay competencia: cuatro ovejas.`, `Te guardaba un chiste malísimo. Bueno, luego.`],
    soñadora: (p) => [`Hoy el día estaba a medias, y mira, ya está entero.`, `Siéntate un momento en esta conversación, que se está bien.`], orgullosa: (p) => [`Mi gran amistad del valle. Tengo buen gusto, no lo niegues.`, `A ti sí te enseño mis trucos.`],
}
export const TIEMPO = {
    nieve: ['Con esta nieve se oye hasta crujir el silencio.', 'Ten cuidado, que debajo de la nieve hay de todo menos suelo.', 'Se me ha helado hasta el apellido.'],
    ventisca: ['¿Pero qué haces fuera con esta ventisca? ¡Busca techo!', 'No veo ni mis botas. ¡Métete en alguna casa!'],
    noche: ['De noche el valle parece otro. Más grande, ¿no?', 'Mira cuántas estrellas. Y ninguna cobra.', 'Las luciérnagas salen cuando dejas de buscarlas.'],
    claro: ['Vaya día. Así da gusto.', 'Hoy se ve la montaña entera, hasta la punta.', 'Con este sol, el trabajo pesa la mitad.'],
}
export const OFICIOS = {
    campo: ['La tierra habla, pero hay que agacharse para oírla.', 'Si pisas los surcos, por el borde, por favor. Bueno, un pie no pasa nada.', 'El trigo no se cansa de crecer. Yo, de segarlo, sí.', 'Llevo aquí desde que salió el sol, y el sol tampoco ayuda mucho.', 'Lo bueno del campo es que siempre queda algo que hacer. Lo malo también.'],
    ganado: ['Cada oveja tiene su cara, aunque te miren todas igual.', 'Si las ves echadas a mediodía, es que están rumiando. Eso es comer dos veces lo mismo.', 'Los ciervos, ni caso les hagas de golpe: si corres, se van todos.'],
    casera: ['La puerta se barre sola, dicen. Pues la mía no.', 'Aquí nos enteramos de todo. Y lo que no, lo preguntamos.', 'Tengo una olla puesta que se huele desde la estación.'],
    lena: ['El truco no es la fuerza, es dejar caer el hacha.', 'Un tronco seco canta; uno verde, se queja.', 'No te pongas detrás de mí, que el hacha no mira.'],
    pesca: ['Llevo tres horas y ha picado una ramita. Preciosa, eso sí.', 'El río es como una conversación: si gritas, se acaba.', 'Hoy no pican. Ayer tampoco. Pero mañana…'],
    obra: ['Primero los cimientos, luego el armazón y al final las tejas. Al revés se moja uno.', 'Vuelve dentro de un rato y verás cuánto ha subido.', 'Cada casa nueva es un vecino más. Eso es lo que construimos.', 'Pásame ese clavo… no, el otro. Déjalo, ya voy yo.'],
    panadera: ['El pan de hoy lleva una vuelta más de amasado, que estaba enfadada con el horno.', 'Si hueles algo quemado, no es mío. Es de Tomás.', 'La masa se sabe cuándo tienes prisa.'],
    posadero: ['Tengo cama, sopa y conversación. La sopa se acaba pronto.', 'Los del tren de las ocho se bebieron hasta el agua de las flores.', 'Una posada es como un andén, pero con manteles.'],
    cartera: ['Llevo una carta para alguien que se mudó hace dos años. Ya la llevo por cariño.', 'Tú no tienes correo. Todavía.', 'Doce puertas, tres perros y una cuesta: eso es mi mañana.'],
    musico: ['Esta la aprendí de un maquinista que silbaba en el túnel.', 'Si se te mueven los pies, no te aguantes.', 'Toco mejor cuando no miro. Hoy, por ejemplo, te estoy mirando.'],
    jefe: ['Aquí los trenes salen en punto. Lo del punto, ya lo decido yo.', 'Coyote Junction lleva cuarenta años sin perder una maleta. Una se perdió sola.', 'Si subes, entra sin prisa: las puertas esperan a la gente educada.'],
    viaje: ['Vine a pasar una noche y llevo tres semanas.', 'El tren da la vuelta entera, desierto y todo. Hay que hacerlo una vez.', 'Tengo billete para mañana. Siempre es para mañana.'],
    camino: ['Ando porque desde el tren no se oyen los pájaros.', 'De un pueblo a otro hay una hora de pensar. Se agradece.', 'He gastado tres pares de botas y ninguno era feo.', 'Si ves venir una carreta, apártate a tu derecha y saluda. Es la costumbre.', 'Voy sin prisa: el pueblo no se va a mover.'],
    carro: ['Este caballo se sabe el camino mejor que yo. Yo solo miro.', 'Llevo toneles a un sitio y me traigo sacos del otro. Así no me aburro.', 'Con nieve las ruedas cantan distinto. Y los caballos resoplan más.', 'En los pasos a nivel se para y se mira. El tren no se aparta.', 'Hoy vamos ligeros. Los toneles van vacíos… casi todos.'],
    billete: ['Me bajo dentro de un par de paradas. O de tres, si el paisaje sigue así.', 'Vendo botones. No te rías: todo el mundo lleva botones.', 'Siempre pido ventanilla. Y si no hay, miro la de enfrente.', 'En este tren he hecho más amigos que en mi pueblo.', 'El revisor me conoce tanto que ya no me pide el billete.'],
    jardin: ['Las flores no hacen ruido al abrirse. O eso creía.', 'Las amapolas salen donde quieren. Yo solo les hago sitio.'], pintura: ['El azul de esa puerta me ha costado cuatro intentos.', 'Un pueblo cambia mucho según de qué color lo mires.'],
    farolero: ['Al caer la tarde salgo a encender las farolas. Es como poner estrellas a mano.', 'De noche conozco el pueblo mejor que de día.'], molino: ['Mientras haya viento, hay harina. Y si no, hay siesta.', 'El molino se queja por las noches. Ya le contesto y todo.'],
    vina: ['La uva se recoge mirándola a los ojos. A los granos, vaya.', 'Este año el vino va a salir con carácter. Como yo.'], paseo: ['Yo hoy no tengo nada que hacer, y lo estoy haciendo muy bien.', 'He dado tres vueltas al pueblo y las tres han sido distintas.'],
}
export const TEMA = { granjera: 'campo', granjero: 'campo', pastor: 'ganado', pastora: 'ganado', casera: 'casera', lenador: 'lena', pescador: 'pesca', pescadora: 'pesca', obrero: 'obra', obrera: 'obra', capataz: 'obra', panadera: 'panadera', posadero: 'posadero', cartera: 'cartera', musico: 'musico', jefe: 'jefe', viajero: 'viaje', viajera: 'viaje', caminante: 'camino', arriero: 'carro', viajante: 'billete', jardinero: 'jardin', florista: 'jardin', pintora: 'pintura', farolero: 'farolero', molinera: 'molino', molinero: 'molino', vinatera: 'vina', vinatero: 'vina', paseante: 'paseo' }
export const climaDe = (c) => c.tormenta ? 'ventisca' : c.nieve ? 'nieve' : c.h < 6 || c.h > 20.5 ? 'noche' : 'claro'
export const COTILLEO = [(q) => `${q.nombre} y yo no nos hablamos desde el martes. No sé por qué. Ni ${q.sexo === 'f' ? 'ella' : 'él'} tampoco. Pero ninguno quiere preguntar.`, (q) => `Si necesitas algo de verdad, ve a ver a ${q.nombre}. Pondrá pegas y luego lo hará.`, (q) => `A ${q.nombre} le han regalado un gato. Ahora ${q.nombre} es del gato.`, (q) => `Le conté un secreto a ${q.nombre} y me lo contaron a mí tres días después, mejorado.`, (q) => `${q.nombre} canta cuando cree que no hay nadie. Lo hace bien. Que no se entere de que se oye.`, (q) => `El otro día ${q.nombre} me ganó a las cartas. Con trampas. Con trampas buenas, eso sí.`, (q) => `¿Te has fijado en cómo anda ${q.nombre}? Va siempre como si llegara tarde a algo que le hace ilusión.`,
    (q) => `¿Conoces a ${q.nombre}? ${q.sexo === 'f' ? 'Es' : 'Es'} ${oficio(q)}. ${{ amable: 'Más buena gente no la hay.', timida: 'Habla bajito, pero dice cosas que valen la pena.', gruñona: 'Gruñe mucho, pero si te caes, es quien te levanta.', bromista: 'No le creas ni la mitad. La otra mitad, tampoco.', soñadora: 'Se queda mirando al cielo y se le quema la cena.', orgullosa: 'Si le dices que algo le ha salido bien, te adopta.' }[q.voz]}`, (q) => `Ayer vi a ${q.nombre} bailando ${q.sexo === 'f' ? 'sola' : 'solo'} junto al violín. No digas que te lo he dicho.`, (q) => `${q.nombre} me debe un favor. O yo a ${q.sexo === 'f' ? 'ella' : 'él'}, ya no me acuerdo.`]
export const INTIMO = [(p) => 'A veces pienso en coger el tren y no bajarme. Luego huelo el pan y se me pasa.', (p) => 'Contigo me sale contar cosas. No sé si es bueno o malo.', (p) => `Cuando llegué aquí no conocía a nadie. Y fíjate ahora: hablando contigo.`, (p) => 'Si algún día te vas lejos, avisa. Que uno se acostumbra a la gente.']

export function saludo(p, c)
{
    if(c.vista && c.dias >= 1 && c.amistad >= 10) return pick([`¡Cuánto tiempo! ${c.dias === 1 ? 'Un día entero' : c.dias + ' días'} sin verte. Ya preguntaba por ti.`, `¡Has vuelto! ${c.dias === 1 ? 'Ayer' : 'Estos días'} te echamos de menos por aquí.`])
    return pick((c.amistad >= 30 ? AMIGO : c.vista ? VUELVE : PRIMERA)[p.voz](p, c))
}
export const deLejos = (p, c) => pick(c.guiño?.length && Math.random() < 0.4 ? c.guiño : c.amistad >= 30 ? ['¡Eh, hola!', '¡Mira quién viene!', '¡Ven a contarme algo!', '¡Hola, hola!'] : [buenas(c.h), '¡Hola!', '¡Buenas!'])
export function charla(p, c)
{
    const k = Math.random(), clima = c.tormenta ? 'ventisca' : c.nieve ? 'nieve' : c.h < 6 || c.h > 20.5 ? 'noche' : 'claro'
    if(c.tormenta) return pick(TIEMPO.ventisca); if(c.amistad >= 45 && k < 0.25) return pick(INTIMO)(p); if(k < 0.55) return pick(OFICIOS[TEMA[p.oficio]] ?? OFICIOS.paseo); if(k < 0.8 && c.otro) return pick(COTILLEO)(c.otro); return pick(TIEMPO[clima])
}
export const despedida = (p, c) => pick(c.amistad >= 30 ? ['Vuelve pronto, ¿eh?', 'Cuídate. Y pasa a verme.', '¡Hasta la próxima!'] : ['Hasta luego.', 'Que vaya bien.', 'Con Dios.', 'Ve con cuidado.', { amable: 'Me ha gustado hablar contigo.', timida: 'Bueno… adiós. Gracias por pararte.', gruñona: 'Hala, hala. A lo tuyo.', bromista: '¡No vuelvas! Es broma. Vuelve.', soñadora: 'Que el camino te sea corto.', orgullosa: 'Ha sido un placer. Para ti, sobre todo.' }[p.voz]])
export const ignorada = (p) => pick({ amable: ['Bueno… otra vez será.'], timida: ['Ah… vale.'], gruñona: ['Pues nada. Mejor.'], bromista: ['¡Se me ha roto el encanto!'], soñadora: ['Se ha ido, como las nubes.'], orgullosa: ['Hmpf. Qué modales.'] }[p.voz])

// ── piropos: amables y con respeto. No siempre sientan igual
export const PIROPOS = [
    { t: 'Tienes una sonrisa que alegra el valle.', v: { timida: 1, soñadora: 1, amable: 1 } }, { t: 'Se nota que haces las cosas con cariño.', v: { orgullosa: 1, gruñona: 1, amable: 1 }, trabajo: true }, { t: 'Contigo se me pasa el tiempo volando.', v: { soñadora: 1, amable: 1, bromista: 1 } },
    { t: '¿Siempre brillas así o es que ha salido el sol?', v: { bromista: 1, orgullosa: 1 } }, { t: 'Me encanta cómo miras las cosas.', v: { soñadora: 1, timida: 1 } }, { t: 'Eres de lo mejor que tiene este sitio.', v: { orgullosa: 1, gruñona: 1, bromista: 1 } }, { t: 'Qué bien te sienta ese color.', v: { orgullosa: 1, bromista: 1, amable: 1 } },
]
const BIEN = { amable: ['¡Ay, qué cosas dices! Gracias, de verdad.', 'Me has alegrado la mañana entera.'], timida: ['Yo… eh… gracias. No sé dónde mirar.', '*se pone como un tomate* Gracias…'], gruñona: ['Hmm. Bueno. Gracias. No se lo cuentes a nadie.', 'Tonterías. …¿Tú crees?'], bromista: ['¡Sigue, sigue, que apunto!', 'Eso se lo dirás a todas las ovejas.'], soñadora: ['Eso ha sonado como un verso. Me lo guardo.', 'Qué bonito. Dilo otra vez, más despacio.'], orgullosa: ['Lo sé. Pero me gusta oírlo.', 'Por fin alguien con buen ojo.'] }
const REGULAR = { amable: ['Uy, gracias… aunque casi no nos conocemos.'], timida: ['Eh… gracias. Creo.'], gruñona: ['¿Vienes a trabajar o a decir cosas?'], bromista: ['Ese ya me lo sabía. Busca otro, anda.'], soñadora: ['Gracias. Aunque prefiero que me cuentes algo tuyo.'], orgullosa: ['Eso se lo dices a cualquiera.'] }
const PAREJA = { amable: ['¡Gracias! En casa me lo dicen menos, a ver si aprenden.'], timida: ['Gracias… tengo pareja, pero qué amable.'], gruñona: ['Gracias. Llevo treinta años de matrimonio, pero gracias.'], bromista: ['¡Que te oye mi media naranja y nos quedamos sin cena!'], soñadora: ['Qué bonito. Mi corazón ya tiene dueño, pero lo agradece.'], orgullosa: ['Eso mismo me dijo quien se casó conmigo.'] }
const PESADO = ['Oye, ya está bien por hoy, ¿vale?', 'Prefiero que hablemos de otra cosa.', 'Uno está bien. Tres ya cansan.']
// devuelve { texto, amistad, chispa, gesto }
export function piropo(p, c, linea)
{
    const gusta = !!linea.v[p.voz]; if(c.seguidos >= 2) return { texto: pick(PESADO), amistad: -4, chispa: -4, gesto: 'negar' }
    if(!p.libre) return { texto: pick(PAREJA[p.voz]), amistad: gusta ? 2 : 1, chispa: 0, gesto: 'reir' }
    if(c.amistad < 10 && !gusta) return { texto: pick(REGULAR[p.voz]), amistad: -1, chispa: 0, gesto: 'hombros' }
    if(!gusta && Math.random() < 0.5) return { texto: pick(REGULAR[p.voz]), amistad: 0, chispa: 1, gesto: 'hombros' }
    return { texto: pick(BIEN[p.voz]), amistad: 2, chispa: c.amistad >= 30 ? 9 : 5, gesto: pick(['reir', 'cara', 'reir2']) }
}
export const paseoSi = (p, c) => pick(c.chispa >= 40 ? ['Contigo, hasta el faro si hace falta.', 'Creía que no me lo ibas a pedir nunca.'] : ['¡Venga, vamos! Tú marcas el paso.', 'Me viene bien estirar las piernas.'])
export const paseoNo = (p, c) => pick(['Ahora no puedo, pero en cuanto nos conozcamos mejor, voy.', 'Quizá otro día. Aún no te conozco tanto.'])
export const deCamino = (p, c) => pick(['¿Te has fijado en esos árboles?', 'Hacía mucho que no pasaba por aquí.', 'Si corres, avisa, que yo voy a mi ritmo.', c.chispa >= 40 ? 'Me gusta pasear contigo.' : 'Se está bien así, andando.', 'Un día tenemos que ir al faro.', 'De peque venía aquí a esconderme. Nunca me buscó nadie, por cierto.', '¿Oyes eso? Yo tampoco. Qué gusto.', 'Cuéntame algo. O no. Así también está bien.', 'Mira, una nube con forma de nube.', c.h > 19 ? 'A esta hora empiezan a salir las luciérnagas.' : 'Queda día de sobra. Qué lujo.', c.tu?.casas ? 'Tu casa ha quedado muy bien. Se ve desde el camino.' : 'Tendrías que buscarte una casa por aquí.',  'Mira, por ahí pasa el tren.', c.nieve ? 'Me encanta cómo cruje la nieve.' : 'Qué bien huele el campo.'])
export const citaSi = (p) => pick([`Sí. Me gustas, ya está dicho. ¿Vamos a ver atardecer?`, `Llevo días esperando que me lo preguntaras. Claro que sí.`])
export const citaNo = (p) => pick(['Me caes muy bien, pero vayamos despacio, ¿vale?', 'Ay… todavía no. Pero no dejes de venir.'])

const AYUDA = {
    campo: ['Echar una mano en el campo', 'Con cuatro manos los surcos se acaban antes. ¡Gracias!', 'plantar'], ganado: ['Ayudar con el ganado', 'Ya te conocen hasta las ovejas. Gracias.', 'coger'], obra: ['Ayudar en la obra', 'Buen golpe de martillo. ¡Mira cómo sube la casa!', 'clavar'], lena: ['Apilar leña', 'Esto pesa, ¿eh? Con esto hay para toda la semana.', 'coger'],
    casera: ['Ayudar a barrer', 'Así da gusto. Te guardo un plato de lo que haya.', 'barrer'], pesca: ['Sujetar la caña', '¡Ha picado! Bueno, se ha ido. Pero ha picado.', 'pescar'], panadera: ['Amasar un rato', 'Tienes buenas manos para la masa. Toma, el primero del horno.', 'amasar'], cartera: ['Llevar unas cartas', 'Me has ahorrado media cuesta. ¡Te debo una!', 'llamar'], jardin: ['Plantar unas flores', 'En primavera, esas serán las tuyas.', 'plantar'],
    molino: ['Cargar un saco', 'Uf, gracias. El molino te lo agradece crujiendo.', 'coger'], vina: ['Recoger uvas', 'Una para la cesta, otra para ti. Así se aprende.', 'plantar'], musico: ['Pedirle una canción', 'Esta va por ti. Escucha.', 'violin'], posadero: ['Recoger las mesas', 'Tienes una sopa pagada cuando quieras.', 'limpiar'], pintura: ['Dar unos brochazos', 'Te ha quedado mejor que a mí. No lo repitas.', 'pintar'], farolero: ['Acompañar la ronda', 'Con compañía, las farolas se encienden antes.', 'pizarra'],
}
export const ayuda = (p) => { const a = AYUDA[TEMA[p.oficio]]; return a ? { opcion: a[0], gracias: a[1], clip: a[2] } : null }
