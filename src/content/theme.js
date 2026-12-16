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
export const sectionTones = ['#3a78b0', '#2f9a86', '#c08a3e', '#7a5aa8', '#a04a86', '#2f7fa0', '#3a9a6a'];
/* Color del vidrio de cada tarjeta: saturado y distinto en cada una (el detalle sigue usando sectionTones). */
// Apagados, como vidrio ahumado: malva, verde petróleo, mostaza, lavanda, granate, azul acero y verde salvia.
export const cardTints = ['#96647e', '#3f8588', '#a07c42', '#6c64a0', '#96505a', '#4a7aa4', '#4f8e72'];
/* Segundo color de la preview animada de cada tarjeta. */
export const sectionAccents = ['#5a4aa8', '#3a78b0', '#b0603a', '#4a6ab0', '#6a3aa0', '#4aa0a0', '#2f8a8a'];

export const params = {
  browseFov: 54,           // tarjetas: gran angular y cámara muy cerca, para dar profundidad
  spineHeight: 10,
  // Columna: 'dark' (cuerpo oscuro con reflejos irisados) o 'crystal' (cristal azul, la anterior). ?columna=cristal|oscura la cambia.
  spineLook: 'dark',
  // Gama de los reflejos de la columna oscura: película de aceite (turquesa → lima → rosa → lila).
  // Hielo, la anterior: ['#9fe3ff', '#e4eeff', '#b4acf2', '#7fa6dc'].
  spinePearl: ['#38d6e8', '#5f8cff', '#ff5fae', '#a77cf5'],   // cian → azul → rosa → lila (antes con lima: '#4fd6c0', '#cfe86a', '#ff7ab8', '#9d7cf0')
  spineScale: 1.6,         // zoom de la columna: se agranda y las tarjetas se reparten en la misma proporción
  takeoff: 0.1,            // tramo de scroll en el que la portada se retira (al principio) y vuelve (al final)
  // Tarjetas juntas y centradas en la columna (0…spineHeight): sobra columna por arriba y por abajo, nunca se le ve el principio ni el final.
  // lead: el recorrido empieza «lead» tarjetas por encima de la primera: al retirarse la portada se ve la columna sola
  // y la primera tarjeta llega después, con el scroll.
  helix: { dTheta: (Math.PI * 2) / 5, y0: 6.5, dY: -0.45, radius: 2.6, yaw: -0.12, lead: 1.9 },   // yaw < 0: la tarjeta activa queda algo a la derecha del centro   // la primera tarjeta arriba; se baja por la columna
  card: { width: 2.4, height: 1.5 },
  bloom: { intensity: 0.75, threshold: 0.32, smoothing: 0.3, radius: 0.7 },
  spin: 0.05,              // giro de la columna en reposo, rad/s
  // Portada: la superficie del agua, con la escena debajo (desenfocada y a media luz) y el texto flotando encima.
  // Con el scroll la línea del agua sube por la pantalla (zambullida); al final del recorrido vuelve desde abajo.
  // tilt: inclinación de la línea (fracción del alto entre el borde izquierdo y el derecho) · pad: margen fuera de pantalla
  // drift: lo que se desplaza la escena de debajo mientras se destapa · rise: lo que sube el texto al irse (fracción del alto)
  // dim: cuánta luz de la escena llega a través del agua (más bajo = el texto se lee mejor)
  // peek: cuánto asoma la punta de la columna por abajo en la portada (unidades de escena); con el scroll sube entera.
  hero: { tilt: 0.05, pad: 0.07, drift: 0.55, rise: 0.3, dim: 0.5, peek: 0.2 },
};
