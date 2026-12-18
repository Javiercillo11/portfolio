/* Paleta y parámetros de la escena. Los valores se calibran con el panel de desarrollo (?gui). */
export const palette = {
  void: '#000008',
  deep: '#00051d',
  nebula: '#02023b',
  blue900: '#0920b4',
  blue600: '#0136e3',
  blue500: '#1e5df6',
  cyan400: '#409efc',
  cyan300: '#55dfff',
  core: '#bfe3ff',
  indigo: '#2214d3',
  violet: '#7a3cff',
  magenta: '#b04cff',
};

/* Tono al que vira la escena en el detalle de cada sección (cLoak Studios: magenta → violeta de la C de su logo). */
export const sectionTones = ['#3a78b0', '#c08a3e', '#7a5aa8', '#a04a86', '#2f9a86', '#2f7fa0', '#3a9a6a'];
/* Color del vidrio de cada tarjeta: saturado y distinto en cada una (el detalle sigue usando sectionTones). */
// Apagados, como vidrio ahumado: malva, mostaza, lavanda, granate, verde petróleo, azul acero y verde salvia.
// Orden de las secciones: sobre mí, experiencia, proyectos, cLoak Studios, skills, formación, contacto.
export const cardTints = ['#96647e', '#a07c42', '#6c64a0', '#96505a', '#3f8588', '#4a7aa4', '#4f8e72'];
/* Segundo color de la preview animada de cada tarjeta. */
export const sectionAccents = ['#5a4aa8', '#b0603a', '#4a6ab0', '#6a3aa0', '#3a78b0', '#4aa0a0', '#2f8a8a'];

export const params = {
  browseFov: 54,           // tarjetas: gran angular y cámara muy cerca, para dar profundidad
  spineHeight: 10,
  // Columna: 'dark' (metal oscuro erosionado que refleja el entorno) o 'crystal' (cristal azul, la anterior). ?columna=cristal|oscura la cambia.
  spineLook: 'dark',
  // Película irisada de la columna oscura: turquesa, azul grisáceo, magenta y violeta, apagados.
  // Película de aceite, la anterior: ['#38d6e8', '#5f8cff', '#ff5fae', '#a77cf5'].
  spinePearl: ['#3fb6c4', '#4a6fb0', '#b0608f', '#7d62b8'],
  // bump: altura del relieve · key: brillo de la luz principal
  spineMineral: { bump: 0.07, key: 1.6 },
  // Reflejo: env = cuánto refleja el entorno · film = película irisada encima (0 = sin ella)
  // section = luz ambiental de las esquinas y de la sección activa · blur = desenfoque de los reflejos (0 nítido, 2 muy borroso)
  spineMirror: { env: 2.1, film: 0.4, section: 0.6, blur: 1 },
  spineFloat: 1,           // cuánto flota cada vértebra por su cuenta (0 = quietas; el scroll las agita más)
  spineScale: 1.6,         // zoom de la columna: se agranda y las tarjetas se reparten en la misma proporción
  takeoff: 0.1,            // tramo de scroll en el que la portada se retira (al principio) y vuelve (al final)
  // Tarjetas juntas y centradas en la columna (0…spineHeight): sobra columna por arriba y por abajo, nunca se le ve el principio ni el final.
  // lead: el recorrido empieza «lead» tarjetas por encima de la primera: al retirarse la portada se ve la columna sola
  // y la primera tarjeta llega después, con el scroll.
  helix: { dTheta: (Math.PI * 2) / 5, y0: 6.5, dY: -0.45, radius: 2.6, yaw: -0.12, lead: 1.9 },   // yaw < 0: la tarjeta activa queda algo a la derecha del centro   // la primera tarjeta arriba; se baja por la columna
  card: { width: 2.4, height: 1.5 },
  bloom: { intensity: 0.3, threshold: 0.55, smoothing: 0.25, radius: 0.6 },
  spin: 0.05,              // giro de la columna en reposo, rad/s
  // Portada: la superficie del agua, con la escena debajo (desenfocada y a media luz) y el texto flotando encima.
  // Con el scroll la línea del agua sube por la pantalla (zambullida); al final del recorrido vuelve desde abajo.
  // tilt: inclinación de la línea (fracción del alto entre el borde izquierdo y el derecho) · pad: margen fuera de pantalla
  // drift: lo que se desplaza la escena de debajo mientras se destapa · rise: lo que sube el texto al irse (fracción del alto)
  // dim: cuánta luz de la escena llega a través del agua (más bajo = el texto se lee mejor)
  // peek: cuánto asoma la punta de la columna por abajo en la portada (unidades de escena); con el scroll sube entera.
  hero: { tilt: 0.05, pad: 0.07, drift: 0.55, rise: 0.3, dim: 0.5, peek: 0.2 },
  // Portada nueva: las vértebras flotan sueltas alrededor de un rótulo de bienvenida y, con el scroll, se encajan
  // una a una hasta formar la columna mientras la cámara entra en la escena. on: false vuelve a la portada de agua de arriba.
  // back, side, rise: cuánto más atrás, a la izquierda y arriba está la cámara en la portada respecto a la de las tarjetas
  // text: distancia de la cámara al rótulo (va sujeto a ella: no se mueve en pantalla) · float: cuánto flota (fracción del alto de letra)
  // orbit: cuánto más orbita la cámara con el ratón
  // radius: a qué distancia del centro flotan las vértebras (mínima, máxima; unidades de la columna) · squash: achatado vertical de la nube
  // stagger: escalonado del encaje (0 todas a la vez, 0.8 muy de una en una) · swirl: giro en espiral al acudir a su sitio
  // tumble: velocidad a la que voltean sueltas · repel: cuánto las aparta el ratón · flash: destello al encajar
  cover: {
    on: true, back: 5.2, side: 1.6, rise: 0.7, text: 3.4, float: 0.03, orbit: 1.5,
    radius: [2.4, 5.2], squash: 0.55, stagger: 0.55, swirl: 0.9, tumble: 1, repel: 0.5, flash: 0.6,
  },
  // Entrada: mientras carga, una vértebra gira delante de la cámara; al llegar a 100 caemos con ella mirando al agua,
  // la cámara se frena y las demás nos adelantan desde detrás y rompen la superficie salpicando (world/Plunge.js).
  // dist: desde cuánto más atrás cae la cámara · stop: cuándo se frena (s) · hold: a qué distancia va la primera vértebra
  // sink: a qué distancia de la cámara acaba la primera, que cae recta por el centro de la pantalla
  // surface: distancia de la cámara a la superficie del agua · speed: velocidad de caída en el aire (unidades/s)
  // drag: freno del agua (más alto, antes se paran) · spread: tramo en el que van saliendo las demás (s)
  // drops: gotas de la corona de cada impacto · gravity: gravedad de las gotas · force: fuerza de la onda de cada impacto
  // lead: qué vértebra es la primera (0 = sacro) · text: cuándo aparece el rótulo (s) · total: duración de todo (s)
  // blur: desenfoque radial por la velocidad · streaks: brillo de las estelas · skip: cuánto se acelera si se pulsa algo
  intro: {
    dist: 26, stop: 2.3, hold: 4.6, sink: 11.5, surface: 8.5, speed: 10, drag: 3, spread: 2, drops: 10, gravity: 14, force: 0.6,
    lead: 6, text: 5.6, total: 9.6, blur: 0.05, streaks: 0.3, skip: 4,
  },
};
