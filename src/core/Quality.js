/* Calidad de la escena. Cuatro niveles; el de partida sale de la gráfica que de verdad pinta (no de lo que cuesta el
   ordenador: un navegador sin aceleración pinta con la CPU aunque haya una gráfica cara al lado) y, ya en marcha,
   Governor baja escalones mientras los fotogramas no lleguen. Nunca sube solo: evita vaivenes.
     maxPR: tope de píxeles de lienzo por píxel CSS · maxPixels: tope de píxeles totales del lienzo
     msaa: muestras de antialiasing · dof: resolución de la profundidad de campo (0 = sin ella)
     envSize: lado del cubemap de reflejos · envEvery: cada cuántos fotogramas se pinta una de sus seis caras
     glassDiv: divisor de resolución de la escena que se ve tras el vidrio de las tarjetas
     ?calidad=alta|media|baja|minima fuerza un nivel (para probar). */
export const LEVELS = [
  { name: 'alta', maxPR: 1.75, maxPixels: Infinity, msaa: 4, dof: 0.75, envSize: 128, envEvery: 1, glassDiv: 4 },
  { name: 'media', maxPR: 1.25, maxPixels: 3.4e6, msaa: 0, dof: 0.5, envSize: 64, envEvery: 2, glassDiv: 4 },
  { name: 'baja', maxPR: 1, maxPixels: 2.1e6, msaa: 0, dof: 0, envSize: 64, envEvery: 5, glassDiv: 5 },
  { name: 'minima', maxPR: 0.75, maxPixels: 0.75e6, msaa: 0, dof: 0, envSize: 32, envEvery: 20, glassDiv: 6 },
];
const KEY = 'calidad';

/* Nombre de la gráfica que pinta, tal como lo da el navegador ('' si no lo dice). */
export function rendererName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch { return ''; }
}

function detect(name) {
  // Sin aceleración: pinta la CPU (SwiftShader en Chrome y Edge, llvmpipe en Linux, WARP en Windows).
  if (/swiftshader|llvmpipe|softpipe|software|basic render|warp/i.test(name)) return 3;
  if (matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4) return 2;
  // Integradas de Intel anteriores a Iris Xe y Arc.
  if (/intel/i.test(name) && /(hd|uhd) graphics/i.test(name)) return 1;
  return 0;
}

export function createQuality(gl) {
  const name = rendererName(gl);
  let index = detect(name);
  const software = index === 3;
  try {
    const saved = Number(sessionStorage.getItem(KEY));
    if (saved > index && saved < LEVELS.length) index = saved;
  } catch { /* sin almacenamiento: se detecta cada vez */ }
  const forced = LEVELS.findIndex((l) => l.name === new URLSearchParams(location.search).get('calidad'));
  if (forced >= 0) index = forced;

  const quality = {
    renderer: name,
    software,
    forced: forced >= 0,
    index,
    // Lo que se decide al construir la escena y no cambia después: número de partículas y muestras de los desenfoques.
    low: index >= 2,
    get level() { return LEVELS[this.index]; },
    get floor() { return this.index >= LEVELS.length - 1; },
    /* Baja un escalón. Devuelve false si ya está en el último. */
    lower() {
      if (this.floor) return false;
      this.index += 1;
      try { sessionStorage.setItem(KEY, String(this.index)); } catch { /* da igual */ }
      document.documentElement.dataset.quality = this.level.name;
      return true;
    },
    /* Píxeles de lienzo por píxel CSS para una ventana de w × h. */
    pixelRatio(w, h) {
      const l = this.level;
      return Math.min(devicePixelRatio, l.maxPR, Math.sqrt(l.maxPixels / Math.max(w * h, 1)));
    },
  };
  document.documentElement.dataset.quality = quality.level.name;
  return quality;
}

/* Mide los fotogramas reales en ventanas de WINDOW segundos. Dos ventanas seguidas por debajo de MIN_FPS → se pide a
   probe() lo que tarda de verdad un fotograma (esperando a la gráfica) y, si pasa de 1000 / MIN_FPS ms, se baja un
   escalón. La comprobación hace falta porque ir despacio no siempre es culpa de la escena: el navegador frena a
   propósito las ventanas tapadas o en segundo plano, y eso no se arregla quitando calidad.
   Los equipos en los que la escena no se mueve ni al mínimo se descartan antes, en la carga (benchmark en Experience). */
const WINDOW = 1.5;
const MIN_FPS = 20;

export class Governor {
  constructor(quality, { probe, onLower }) {
    this.quality = quality;
    this.probe = probe;
    this.onLower = onLower;
    this.fps = 0;
    this.slow = 0;
    this.reset();
  }

  reset() { this.time = 0; this.frames = 0; }

  /* dt: segundos reales desde el fotograma anterior, sin recortar. active: false mientras no toca medir (entrada). */
  tick(dt, active) {
    // Un salto largo es la pestaña volviendo de segundo plano o un tirón de carga, no el ritmo de la escena.
    if (!active || dt > 1.5) { this.reset(); return; }
    this.time += dt;
    this.frames += 1;
    if (this.time < WINDOW) return;
    this.fps = this.frames / this.time;
    this.reset();
    const q = this.quality;
    if (q.forced || q.floor) return;
    this.slow = this.fps < MIN_FPS ? this.slow + 1 : 0;
    if (this.slow < 2) return;
    this.slow = 0;
    if (this.probe() > 1000 / MIN_FPS && q.lower()) this.onLower();
  }
}
