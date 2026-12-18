/* Estado compartido y eventos. Los módulos de world/ leen de aquí; ninguno llama a otro. */
export const State = Object.freeze({
  LOADING: 'LOADING',
  INTRO: 'INTRO',
  BROWSE: 'BROWSE',
  OPENING: 'OPENING',
  DETAIL: 'DETAIL',
  CLOSING: 'CLOSING',
});

export class Store {
  constructor() {
    this.state = State.LOADING;
    this.progress = 0;       // scroll 0–1
    this.velocity = 0;       // velocidad de scroll normalizada y suavizada, −1…1
    this.browse = 0;         // 0 con la portada tapándolo todo, 1 con la escena destapada del todo
    this.heroSide = 0;       // 0: la portada se retira hacia arriba (inicio) · 1: vuelve desde abajo (final del recorrido)
    this.cardPos = 0;        // posición continua en la hélice, 0…N−1
    this.active = 0;         // tarjeta más cercana
    this.detail = 0;         // 0 hélice, 1 detalle abierto (lo anima GSAP)
    this.detailIndex = -1;
    this.detailPlain = false;   // el detalle abierto no usa la tarjeta como pantalla
    this.detailCalm = false;    // la tarjeta-pantalla se atenúa: lleva partículas encima (Skills, Contacto)
    this.detailCenter = false;  // el detalle abierto deja la tarjeta grande y centrada (Sobre mí, Skills, Experiencia, Contacto)
    this.detailLift = 0;        // en pantallas estrechas, cuánto sube la tarjeta centrada (fracción de media altura)
    this.sweep = -0.2;       // banda de luz que recorre la columna al cerrar
    // hud: sube el nombre de la portada · sub: llega la frase de debajo, después · focus: la portada pasa de oscura y turbia a nítida.
    // Entrada (params.intro): falling: la cámara va clavada, sin suavizado · dist: cuánto más atrás del rótulo está
    // roll: alabeo · light: 0 solo se ve lo que está cerca de la cámara (la vértebra de la carga), 1 la escena entera
    // speed: velocidad de la caída 0…1 · travel: camino recorrido (mueve las estelas) · flash: destello
    // shake: temblor de la imagen (fracción de pantalla).
    this.intro = {
      stars: 0, reveal: 0, draw: 0, hud: 0, sub: 0, focus: 0,
      falling: false, dist: 0, roll: 0, light: 1, speed: 0, travel: 0, flash: 0, shake: 0,
    };
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.listeners = new Map();
  }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.listeners.get(event).delete(fn);
  }

  emit(event, payload) {
    this.listeners.get(event)?.forEach((fn) => fn(payload));
  }

  set(state) {
    if (state === this.state) return;
    const previous = this.state;
    this.state = state;
    this.emit('state', { state, previous });
  }
}
