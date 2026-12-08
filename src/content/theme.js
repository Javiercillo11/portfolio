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

/* Tono al que vira la escena en el detalle de cada sección. */
export const sectionTones = ['#1e5df6', '#409efc', '#3a2cf0', '#7a3cff', '#0136e3', '#409efc'];

export const params = {
  fov: 35,
  spineHeight: 10,
  heroFill: 0.79,          // parte del alto de pantalla que ocupa la columna en el hero
  takeoff: 0.12,           // tramo de scroll entre el hero y la primera tarjeta
  helix: { dTheta: (Math.PI * 2) / 3, y0: 8.7, dY: -1.4, radius: 2.6 },   // la primera tarjeta arriba; se baja por la columna
  card: { width: 2.4, height: 1.5 },
  bloom: { intensity: 1.35, threshold: 0.16, smoothing: 0.3, radius: 0.78 },
  spin: 0.05,              // giro de la columna en reposo, rad/s
};
