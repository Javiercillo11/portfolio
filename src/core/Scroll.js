import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { MathUtils } from 'three';
import { State } from './Store.js';
import { params } from '../content/theme.js';

const easeOutExpo = (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));

/* Pantallas verticales: entre dos tarjetas la activa sale por un lado y la siguiente entra por el otro, y con tan
   poco ancho durante buena parte del giro no se ve ninguna. Cada tarjeta se queda quieta en el centro un tramo
   (DWELL a cada lado) y el giro se hace en el resto, suavizado. Solo desde la primera tarjeta: lo anterior (la
   entrada desde la portada) no cambia, y el recorrido sigue sumando vueltas enteras. */
const DWELL = 0.28;
function dwell(pos) {
  if (pos <= 0) return pos;
  const base = Math.floor(pos);
  const u = MathUtils.clamp((pos - base - DWELL) / (1 - 2 * DWELL), 0, 1);
  return base + u * u * (3 - 2 * u);
}

/* Scroll real del documento suavizado con Lenis → progress y velocidad. Sin snap: el scroll se queda donde se suelta.
   El recorrido es un bucle: portada → tarjetas → portada. Al llegar al final la portada ya lo tapa todo,
   igual que al principio, y el scroll salta a 0 sin que se note. */
export class Scroll {
  constructor(store, count) {
    this.store = store;
    this.count = count;
    this.lenis = new Lenis({
      autoRaf: false,
      lerp: store.reducedMotion ? 1 : 0.09,
      wheelMultiplier: 0.9,
    });
    this.lenis.on('scroll', (e) => { this.raw = e.velocity; });
    this.raw = 0;
    this.onLoop = null;   // el recorrido ha dado la vuelta: Experience recoloca hélice y cámara de golpe
    addEventListener('keydown', (e) => this.onKey(e));
  }

  get limit() { return this.lenis.limit || 1; }

  cardProgress(i) {
    const T = params.takeoff;
    const lead = params.helix.lead;
    return T + ((i + lead) * (1 - 2 * T)) / (this.count - 1 + lead);
  }

  /* i = −1 vuelve a la portada. */
  toCard(i, immediate = false) {
    const target = i < 0 ? 0 : this.cardProgress(MathUtils.clamp(i, 0, this.count - 1)) * this.limit;
    this.scrollTo(target, immediate);
  }

  scrollTo(target, immediate = false) {
    this.lenis.scrollTo(target, {
      immediate,
      force: true,
      duration: this.store.reducedMotion ? 0.3 : 0.9,
      easing: easeOutExpo,
    });
  }

  step(dir) {
    const s = this.store;
    const current = s.browse < 0.5 ? (s.heroSide ? this.count : -1) : s.active;
    const next = current + dir;
    // Más allá de la última tarjeta: hasta el final, donde vuelve la portada.
    if (next >= this.count) this.scrollTo(this.limit);
    else this.toCard(Math.max(next, -1));
  }

  onKey(e) {
    if (this.store.state !== State.BROWSE || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select')) return;
    const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    this.step(dir);
  }

  stop() { this.lenis.stop(); }
  start() { this.lenis.start(); }

  update(time, dt) {
    const s = this.store;
    this.lenis.raf(time * 1000);
    let p = MathUtils.clamp(this.lenis.animatedScroll / this.limit, 0, 1);
    if (p > 0.999 && s.state === State.BROWSE) {
      // Fin del recorrido: mismo fotograma que el principio (la portada lo cubre todo).
      this.lenis.scrollTo(0, { immediate: true, force: true });
      this.raw = 0;
      s.velocity = 0;
      p = 0;
      this.onLoop?.();
    }
    s.progress = p;
    const v = MathUtils.clamp(this.raw / 70, -1, 1);
    s.velocity = MathUtils.damp(s.velocity, v, 8, dt);
    this.raw *= 0.85;

    const T = params.takeoff;
    s.heroSide = p > 0.5 ? 1 : 0;
    // Lineal: el corte sigue al scroll como una página, sin acelerones.
    s.browse = s.heroSide
      ? 1 - MathUtils.clamp((p - (1 - T)) / (T * 0.985), 0, 1)
      : MathUtils.clamp(p / T, 0, 1);
    // Empieza «lead» tarjetas antes de la primera (valores negativos): columna sola, sin tarjeta en el centro.
    const lead = params.helix.lead;
    const span = this.count - 1 + lead;
    s.cardPos = MathUtils.clamp((p - T) / (1 - 2 * T), 0, 1) * span - lead;
    if (innerWidth < innerHeight * 0.9) s.cardPos = dwell(s.cardPos);   // el mismo corte que Experience.fitCards
    // Pasada la última tarjeta (vuelve la portada) la hélice no se para: sigue girando hasta completar vueltas enteras
    // desde el principio del recorrido. Así, al saltar al inicio, columna y racimos están girados exactamente igual.
    const turn = (Math.PI * 2) / params.helix.dTheta;
    let extra = (turn - (span % turn)) % turn;
    if (extra < 1) extra += turn;
    s.cardPos += MathUtils.clamp((p - (1 - T)) / (T * 0.985), 0, 1) * extra;
    s.active = MathUtils.clamp(Math.round(s.cardPos), 0, this.count - 1);
  }
}
