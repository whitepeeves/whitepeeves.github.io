# El bosque de las luciérnagas

Juego 3D en el navegador (three.js). Mundo abierto para explorar a pie y en tren, con ropa de hacia 1899 escondida en baúles por toda la isla.
El césped y el viento vienen del portfolio antiguo.

```
npm install
npm run dev
```

Controles: WASD o flechas, Shift (correr), Espacio (saltar, pasar vallas y trepar; mantenido se salta más), ratón (cámara), V (primera / tercera persona), E (sentarse, coger y lanzar objetos, abrir baúles), B (armario), T (pasar las horas), H (cambiar el tiempo: nevada, ventisca…), G (mapa), N (sonido), M o Esc (pausa), R (volver a la entrada). En el móvil salen un joystick y botones.

Se publica solo: cada push a `mundo-juego` se despliega en Railway (carpeta `world`).

## Cómo está hecho

- `src/engine/`: césped, viento y ruido del portfolio antiguo.
- `src/config.js`: dónde está cada cosa (casas, aldeas, vía, campos). `src/world/bounds.js`: contorno de los dos valles y la hondonada; `river.js`: río y lago.
- `src/world/`: terreno, río, mar, casas e interiores, tren, animales, cultivos. `Chunks.js` y `lod.js` bajan el detalle de lo lejano; `daylight.js` lleva la hora del día.
- `src/world/Snow.js`, `snowcover.js` y `Weather.js`: la nieve (ver abajo).
- `src/game/`: jugador, cámara, controles, cuenta, sonido (`Sound.js`, sintetizado, sin archivos) y calidades (`Quality.js`).
- Movimiento: `Player.js` (salto, inercia, vallas, trepar, escalar, sentarse) y `Character.js` (mezcla de animaciones, pies y manos apoyados). `Colliders.js` guarda los obstáculos con su altura: uno con `top` se puede saltar o pisar, sin `top` es una pared.
- Estación grande, vía ibérica y coches de 17 m a tamaño real: `Estacion.js`, `Luz.js` (luz horneada), `Via.js` y `Ambiente.js`; medidas en `estacion/README.md`. `estacion/integrar.patch` ya está aplicado. `estacionMedidas.js` guarda alturas y bancos.
- Tren: se sube andando cuando para (`Train.js`, `confine` y `floorAt` en coordenadas del coche). Faro visitable: `Lighthouse.js`.
- Objetos sueltos: `Toys.js`, con el motor de física [Rapier](https://rapier.rs), que se carga después de entrar.
- `public/models/*.glz`: modelos glTF comprimidos. `public/tex/m/`: texturas compartidas.
- `blender/`: scripts con los que se generaron los modelos. El tren (Mikado RENFE 141F-2111) y la estación, en `blender/README-estacion-tren.md`.
- La versión portfolio está en la rama `mundo-3d`.

## La isla

El mundo mide unos 6,2 × 3 km: la isla de siempre (1,9 × 1,4 km); alrededor, las tierras nuevas, unidas por tres istmos, y más al oeste, el Lejano Oeste (la Tierra Colorada y los Montes de Ámbar), con otros tres. No hay barreras: se anda por donde la cuesta lo permita y solo para el agua honda.

- `src/world/island.js` es el plano: costa, sierras (`RANGES`, `PASSES`), biomas, charcas, cumbres y por dónde pasan las sendas (`HAND`, a mano; `FOUND`, buscadas solas).
- `tools/bake-island.mjs` hornea el relieve: levanta las sierras, las gasta con erosión fluvial y lluvia, y busca los senderos con A* para que suban con poca cuesta. **Si cambias el plano, o mueves casas, campos o la vía, ejecuta `npm run isla`** (unos seis minutos; al final lanza solo `npm run tierras`): el primero hornea la isla de siempre en `tools/terrain/nucleo.bin` y el segundo la copia tal cual, le añade lo de alrededor (`tools/terrain/medio.bin`) y lanza `npm run oeste`, que le cose el Lejano Oeste sin tocar lo demás y escribe `public/terrain/isla.bin`. Para cambiar solo el Oeste (`OESTE*` y `TORRES` en `island.js`) basta con `npm run oeste`, un minuto. Una ampliación nueva se hace igual: otro trozo encima del último mapa.
- `src/world/wild.js` lee ese archivo y responde al resto del juego: `sample(x, z)` (altura), `shore(x, z)` (metros a la orilla), `waterAt`, `deep`, `clear`, `slope`, `trailGap`.
- **Las tierras nuevas** (`LANDS`, `RIAS`, `TOWNS`, `NEW_*` en `island.js`): ciénaga, secuoyas, Sierra Blanca, Gran Cañón y los llanos. Con pocas cosas, a propósito, y sin más trenes que los del Gran Ferrocarril, que construye el jugador. `fresh(x, z)` dice si un punto es de ellas.
- `Bosque.js` las llena: de lejos los árboles son siluetas y, cerca de la cámara, árboles de verdad; matas, flores, juncos, cactus y peñas brotan de una semilla por celda, sin cargar nada. Para ampliar más el mapa basta con añadir tierras al plano.
- `Puentes.js`: los puentes (`BRIDGES` en `island.js`), con su tablero, pilotes y baranda. Las sendas acaban justo en sus puntas.
- **Nadar** (`dive`, `swim` y `stroke` en `Player.js`): donde cubre se nada, en ríos, lagos y mar; Mayúsculas, más deprisa; saltar junto a un muelle, para subirse.
- **El Gran Ferrocarril**, la meta del juego: 7,7 km de vía por todas las tierras nuevas, en diez tramos que el jugador encarga y paga con material (piedra, madera y hierro) y jornales. `src/world/gran.js`: trazado, estaciones y cuentas (lo usa también el horneado, que corta los desmontes: si lo cambias, `npm run tierras`). `Ferrocarril.js`: la obra, la cuadrilla, los puentes, las estaciones, los pasos a nivel y el telégrafo; la vía solo existe cerca del jugador. `Lanzaderas.js`: sus trenes, en vía única, con cruces en las estaciones. Se avanza desde las dos puntas (Eastgate y Westgate). El material sale de las minas (piedra y hierro), de las talas (`TALAS`, en `Trabajos.js`) o comprándolo, y se lleva todo en Mochila → Ferrocarril. Cada estación abierta deja billetes y pone a la venta sus parcelas (`tren` en `PARCELAS`).
- **La obra pública**: todo se construye a mano (E) o con cuadrillas sin límite de gente, y todo gasta material del almacén.
  - *Caminos* (`calzada.js`: trazado, faenas y cuentas · `Caminos.js`: encargos, cuadrillas y lo que se ve · `tajo.js`: el trozo abierto · `firme.js`: suelos acabados). Los 30 km de sendas y calles van en trozos de 8 m, y cada uno se levanta por faenas (`FAENAS`): cavar la caja, base de grava, apisonar, bordillos, mortero, adoquines de uno en uno y rejuntar. La grava y el empedrado tienen las suyas. La caja es un hueco de verdad: `zanja.js` recorta el terreno, y solo se activa cuando alguien cava.
  - `pelado.js` guarda dónde hay firme alrededor del jugador: ahí no sale hierba y la nieve se aparta.
  - *Talleres* (`Talleres.js`): cantería (grava, arena, piedra labrada), aserradero (vigas, tablas), horno (carbón, lingotes, cemento) y fragua (carriles, clavos). Recetas y precios, en `Vida.js`.
  - *Campamentos de obra* (`Campamentos.js`): donde trabaja una cuadrilla de camino o de vía se plantan tiendas, fragua de campaña y banco de cantero, y van carromatos desde el pueblo más cercano (o desde la mina, si los mineros mandan la piedra). `vida.porte`: el arriero compra lo que vaya a faltar. No se guarda: sale de las obras.
  - *Galerías* (`Galerias.js`): los mineros abren galerías de verdad en la roca (`roca.js`, tallada en `roca.worker.js` para no dar tirones), las entiban y andan por dentro sin atravesar paredes.
  - *Tender vía* (`Tendido.js`): en el trozo en obras cada traviesa, carril y escarpia es una pieza suelta que pone la cuadrilla. `piezas.js` separa una malla en sus tablas y piedras para levantar estaciones y puentes poco a poco.
  - *Campos propios* (`Cultivos.js`): se marcan donde uno quiera, se cercan, aran, siembran y siegan, a mano o con braceros; la cosecha se vende o va a la despensa, y los obreros que comen rinden una cuarta parte más.
  - Texturas: `blender/texturas_obra.py`. Adoquines, cantos, ripio y sacos: `blender/piedras_obra.py` → `models/obra.glz`. Iconos: `blender/iconos_obra.py`.
- **Nieve** (`Snow.js`): huellas y espesor también en las tierras frías a ras de mar. En lo empinado no se sostiene.
- `Sea.js` cubre cualquier costa con una malla que se afina en la orilla; en los ríos (`river(x, z)`) no hay olas.
- `wildnodes.js` repite para los sombreadores los biomas y la línea de nieve de `island.js`: si cambias unos, cambia los otros. También lleva la luz de los túneles.
- `Mountains.js`: malla en teselas de 2, 4 y 8 m que se construyen al acercarse, y el material de toda la isla (unas 13 texturas de las 16 que admite WebGPU).
- `Highlands.js` (bosques, refugio, mirador, ermita, postes), `Prairie.js` (hierba, flores, charcas), `Desert.js`, `Tunnels.js` y `Lands.js` (granjas, molinos, puertos, faro, volcán, globos, veleros).
- Las casas y los campos de fuera de los valles van en `config.js` y siempre a cota 0; el horneado allana el sitio.
- `mason.js`: taller de sillares, maderos y piedras; todo lo de un mismo material acaba en una sola malla.
- En el desierto y el volcán no cuaja la nieve; en la costa del norte no se va nunca.

## Aventura

- **Tu caballo** (`Montura.js`): acercarse despacio a una manada, hablarle (E), subirse de un salto y aguantar los botes con A y D. Ya domado, E para montar, Mayúsculas para galopar, Espacio para saltar, X para silbarle y F para cepillarlo y darle de comer. La silla sale de `animales/arreos.js`. Se guarda en `vida.caballo`.
- **Caza** (`Caza.js`): rifle (clic derecho apunta, izquierdo dispara), huellas que llevan a los ciervos, pieles para vender o para el sastre, hogueras propias (madera en la mochila) y cocina.
- **Fieras** (`Fieras.js`): lobos de noche lejos de los pueblos; el fuego, los gritos y los tiros los echan. Osos en `OSERAS`: avisan antes de cargar.
- **Encargos** (`Encargos.js`): cartas, medicinas con prisa, animales perdidos, mineros, carretas y pieles; salen del nombre del vecino y del día. La herencia de Casimiro va por capítulos (`capitulo`). El que está en marcha va en `vida.aventura.activo`.
- **Sorpresas y bandidos** (`Sucesos.js`): aparecen de uno en uno, por delante y fuera de la vista. Uno de ellos es el asalto al tren (`asalta`, `asalto`, `enVia`): corta la vía con troncos (`corte` en `Train.js`), en campo abierto, y los demás trenes de la línea esperan hasta que se despeja. La gente de paso son `Figurantes.js`, y hablan con `charla.escena`.
- **Secretos** (`Secretos.js`): seis tesoros con su mapa, tres animales de leyenda, un caballo único y la Mina del Diablo de noche.
- **Pueblos que crecen** (`Crecer.js`): donde llega el Gran Ferrocarril se levantan una taberna y casas, y las tiendas pagan hasta un 40 % más.

## Interiores, trenes e Iron Bay

- **Interiores**: todas las casas, granjas, talleres, molinos, adobes y casetas se visitan (191 plantas). `houses.js` dice cómo es cada planta, `Interiors.js` recorta la puerta, levanta paredes y escaleras y reparte la luz, y `amueblar.js` y `oficios.js` colocan los muebles con una receta por oficio. Una planta se amuebla la primera vez que alguien se acerca; `clearPockets` quita de en medio lo que deje un rincón encerrado.
- **Dormir**: sentarse en una cama (E) y F para dormir hasta las 7:30 o echar la siesta.
- **Líneas de tren** (`LINES` en `config.js`): la del Valle y la de la Isla, con ocho trenes cada una y un horario calculado al arrancar (`Linea.book`). Solo los cuatro trenes más cercanos tienen modelo (`Convoy`); los demás avanzan como números. En cualquier parada pasa uno antes de dos minutos, y el cartel del andén dice cuánto falta. Cada tren lleva coche de segunda, restaurante y salón de primera (`SALONS` en `Train.js`, modelos en `blender/build_vagones.py`).
- **Iron Bay**: `City.js` (calles, solares, estación, plaza, fábricas), `Puerto.js` (barcos a los que se sube, coches de caballos, mercancía, carteles) y `Tranvia.js` (dos tranvías con pantógrafo sobre `LOOP`). Modelos en `blender/build_ciudad.py`, `ciudad_estacion.py`, `build_puerto.py` y `build_oficios.py`, todos con las piezas de `pieza.py`. Para rehacer uno: `python3 blender/build_puerto.py salida.glb` y empaquetar con `blender/empaqueta.mjs`.
- Al tocar `LINES`, `CITY` o los senderos hay que rehacer el relieve: `npm run isla`.

## Luz, aire y acabados

- `Revelado.js`: el acabado de la imagen en calidad media y alta (sombra de contacto, rayos de sol, resplandor, color y un diafragma que se abre y se cierra según la luz). En baja no se usa.
- `Aire.js`: bruma con la altura y neblina al amanecer y al anochecer. `Sky.shade()`: sombras de nubes que cruzan el terreno.
- `reflejos.js`: el agua refleja los montes y los árboles de verdad (media y alta).
- `ventanas.js`: de día el cristal es oscuro y refleja; al anochecer se encienden casa por casa. En la ciudad, ventana por ventana (`vanos`).
- `madera.js` y `desgaste.js`: maderas, pintura y hierro usados, para que nada salga pulido. Los rótulos pintados salen de `blender/tex_carteles.py`; si añades una parada, dale ahí su tabla y su nombre en `Apeaderos.js`.
- Árboles: `blender/arboles.py`. Hiedra: `hiedra.js`.
- `Quitanieves.js` lleva la nieve de las dos líneas, metro a metro; también limpian los trenes lejanos que no se dibujan.
- `Texturas.js`: en calidad baja encoge las texturas a la mitad para gastar menos memoria.

## Ropa

- `src/game/ropero.js`: el catálogo. Prendas, textos, telas y colores, con qué se empieza (`DE_SERIE`) y dónde está cada baúl (`BAULES`). Para un color nuevo basta con añadirlo a `telas`.
- `src/game/Ropa.js` viste al personaje: funde lo que lleva puesto en una sola malla con su esqueleto y dibuja los tejidos (rayas, cuadros, espiga, pana…) en el material, sin texturas.
- `src/game/Armario.js`: la pantalla para cambiarse. Se guarda en el navegador y, con cuenta, también en el servidor (dentro del sitio). `src/world/Baules.js`: los baúles y sus luciérnagas.
- Las prendas se modelan con `blender/build_ropa.py` sobre el avatar (instrucciones dentro), se comprimen con `blender/empaqueta.mjs` y las miniaturas salen de `blender/iconos_ropa.py`.

## Nieve

- **Tiempo** (`Weather.js`): un guion que se repite (copos, nevada, nevada intensa, ventisca, deshielo). `STORY` son sus duraciones, `PER_SECOND` lo rápido que cuaja, `MELT` lo que se derrite y `DEEPEST` el máximo.
- **Mapa cenital**: una cámara oculta mide desde arriba el suelo y los tejados en 96 m. Bajo techo no cuaja, y contra las paredes se amontona. Lo que se mueve lleva `userData.noShelter = true`.
- **Simulación**: una textura que sigue al jugador guarda lo hundido, el borde levantado y lo apretado. Pisan los huesos de los pies, los animales y el tren; las paredes empinadas se desmoronan, y la nevada y el viento tapan las huellas.
- **Manto**: malla en anillos que toma su altura de lo anterior. Fuera de él, los materiales se blanquean.
- **Materiales**: `snowcover.js` añade la nieve a todos los `MeshStandardNodeMaterial`. Para que uno no se nieve: `material.userData.snow = false`.
- Ojo: WebGPU admite 16 texturas por material y el suelo ya las usa todas.
- `snow.at(x, z, y)` da el espesor en un punto; `snow.drag()` y `snow.gust()`, el freno y el empuje del viento.
- La finura de la malla y las huellas (`snow` en `Quality.js`) se fija al cargar: al cambiar de calidad hay que recargar.

## Créditos

Personaje y animaciones: [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox),
licencia MIT (copia en `public/models/avatar-LICENSE.md`). Saltos, valla, voltereta, escalada y sentarse: captura de movimiento de la
[CMU Graphics Lab](http://mocap.cs.cmu.edu), adaptada al esqueleto con `blender/build_avatar.py`.
El resto de modelos, animales y texturas, con sus autores y licencias, en `CREDITS.md`.

Lejanía: `public/tex/treeline.webp` (color) y `treeline_n.webp` (relieve) salen de los propios árboles del juego con `tools/impostores` (primero `impo.py`, luego `atlas.py`).
En calidad baja se desactivan el resplandor y la viñeta.

Hierba (`src/engine/Grass.js`): tres campos de briznas alrededor de la cámara (cerca, medio y lejos). La altura sale de
`GrassMask.wear`, los metros que hay hasta lo pisado más cercano: a ras en el camino, corta en la linde, crecida a partir de unos
3,5 m. `prairie()` decide zonas altas, bajas y secas, y la usa también el suelo para que coincidan. Se tumba al paso del jugador (`Tread.js`) y la nieve la entierra.


Cuentas (`server.js`, `src/game/Cuenta.js`): `npm start` sirve `dist/` y guarda, en una base SQLite, el nombre, la contraseña cifrada (scrypt) y el
sitio donde está cada jugador (con el tren, si va dentro). En Railway la base vive en el volumen montado en `/data`: sin volumen se perdería en cada
despliegue. Se construye con `Dockerfile`. En desarrollo, `npm start` y `npm run dev` a la vez.

Personaje al saltar y trepar (`src/game/Player.js`, `Character.js`): cada gesto (`vault`, `hop`, `pull`) dice por dónde pasa cada bota
(`path`), dónde agarra la mano y a qué altura va la cadera; `Character.plant` coloca el cuerpo ahí con cinemática inversa. Las rutas se
calculan con la altura y el fondo reales del obstáculo. `Character.stand` apoya cada pie en lo que tiene debajo, con su inclinación, y
`Player.balance` lleva el peso hacia dentro del apoyo. En los huesos solo se usan los nombres `Bip01_*`.

Trenes (`src/world/Train.js`): `Convoy` lleva cuatro (tres si la vuelta baja de 2,2 km), repartidos a distancias iguales; hacia fuera se comporta como el más
cercano al jugador, y si el de delante está cerca se espera en la parada. `Bajos.js` son bastidores, bojes, frenos y depósitos. De lejos se usa `solidFar`
(lod.js), que no abre agujeros. `Quitanieves.js`: la cuña, la nieve que queda en cada metro de vía y los cordones de los lados; `snowcover.lying` los suma al manto.

La hierba (`engine/Grass.js`) cubre los valles con `GrassMask` y el resto de la isla con `world/meadow.js`, que le da la altura del suelo, cuánta hay, lo lejos que queda lo pisado y lo seca que está. Si cambia el relieve no hay que tocar nada: se calcula al cargar.

### Rendimiento

`src/engine/Still.js` evita trabajo repetido: los valores comunes (viento, sol, nieve) se comparten entre todos los objetos y lo que no cambia no se vuelve a preparar en cada fotograma. Para que siga funcionando, los `uniform` se crean con esa función, y un material que alterne texturas por su cuenta lleva `userData.live = true`. Las sendas de la isla se dibujan con la distancia exacta a su centro (`src/world/ways.js`).

## La gente

Cada vecino tiene nombre, casa, oficio, horario y carácter (`src/world/gente/vecinos.js`); todos son adultos. Lo que hace a cada hora sale de `oficios.js`; lo que dice, de `dialogos.js`; y el cuadro de conversación y lo que recuerda de ti, de `src/game/Charla.js`.

- `cuerpo.js`: animación de 22 huesos (más 4 de dedos) sobre `public/gente/anim.glz`, con fundidos, mirada y gestos encima del andar.
- `Multitud.js`: un dibujo por avatar, con los huesos en una textura. Los avatares se cargan al acercarse y se sueltan a los 45 s de no usarse.
- `herramientas.js`: azada, pala, hacha, sierra, violín… sujetos a las manos.
- `Camino.js`: rejilla por comarca y búsqueda de caminos (se rehace al terminar una casa).
- `obra.js`: las casas nuevas se levantan pieza a pieza en los `SOLARES` de `config.js`; al acabar una, se muda alguien (`NUEVOS`).
- La amistad se guarda en el navegador y, con cuenta, en el servidor (`POST /api/gente`).

Para rehacer los modelos: `blender/gente_mallas.py` → `tools/gente.mjs` (personas) y `blender/gente_anim.py` → `blender/gente_pack.py` (animaciones).

## Pelaje

`src/world/animales/pelaje.js` pinta ciervos y conejos según su anatomía y pone capas de pelo a los animales que están a menos de 10 m.

## Calidad y detalle

- `src/game/Quality.js`: cuatro calidades (Baja, Media, Alta y Ultra). `trees` y `wide` mandan hasta dónde hay árboles, matas y peñas de verdad; `crisp`, el realce de nitidez del revelado.
- `src/world/animales/arreos.js`: arreos del caballo de tiro, medidos sobre su cuerpo y movidos por sus huesos.
- `src/world/gente/atuendo.js`: viste a los vecinos con las prendas del ropero y faldas largas, ajustadas a cada avatar.
- `src/world/gente/Carreta.js` (`avios`): toldo, barrica, cubo, farol y freno de los carromatos.
- `Character.express`: parpadeo, mirada y mandíbula del jugador.
- `blender/texturas_ph.py`: baja y prepara las texturas de Poly Haven.
- `src/engine/Preparar.js`: en la pantalla de carga dibuja una pieza de cada clase por tandas para que la gráfica lo tenga todo listo al entrar, y suelta las texturas de lo que está lejos.
