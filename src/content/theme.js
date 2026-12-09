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
export const sectionTones = ['#1e5df6', '#12b8c4', '#7a3cff', '#e0892b', '#d400f0', '#c63fd6', '#2fd08a'];
/* Segundo color de la preview animada de cada tarjeta. */
export const sectionAccents = ['#7a3cff', '#1e5df6', '#e0458f', '#c63fd6', '#7c00c4', '#409efc', '#12b8c4'];

export const params = {
  fov: 35,                 // portada: teleobjetivo, encuadre limpio
  browseFov: 54,           // tarjetas: gran angular y cámara muy cerca, para dar profundidad
  spineHeight: 10,
  heroFill: 0.84,          // parte del alto de pantalla que ocupa la columna en el hero
  takeoff: 0.12,           // tramo de scroll entre el hero y la primera tarjeta
  helix: { dTheta: (Math.PI * 2) / 5, y0: 8.7, dY: -1.25, radius: 2.6, yaw: -0.12 },   // yaw < 0: la tarjeta activa queda algo a la derecha del centro   // la primera tarjeta arriba; se baja por la columna
  card: { width: 2.4, height: 1.5 },
  bloom: { intensity: 1.35, threshold: 0.16, smoothing: 0.3, radius: 0.78 },
  spin: 0.05,              // giro de la columna en reposo, rad/s
};
