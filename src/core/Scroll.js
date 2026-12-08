import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { MathUtils } from 'three';
import { State } from './Store.js';
import { params } from '../content/theme.js';

const easeOutExpo = (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));
const END_PULL = 80;      // scroll de más, en px, que hace falta en la última tarjeta para volver al inicio
const END_SETTLE = 0.3;  // s parado en el final antes de contar: la inercia con la que se llega no cuenta

/* Scroll real del documento suavizado con Lenis → progress, velocidad y snap a tarjeta. */
export class Scroll {
  constructor(store, count) {
    this.store = store;
    this.count = count;
    this.idle = 0;
    this.pointerDown = false;
    this.lenis = new Lenis({
      autoRaf: false,
      lerp: store.reducedMotion ? 1 : 0.09,
      wheelMultiplier: 0.9,
    });
    this.lenis.on('scroll', (e) => {
      this.raw = e.velocity;
      this.idle = 0;
    });
    this.raw = 0;
    /* Final de la columna: seguir haciendo scroll tira de la cámara hacia atrás y, pasado el umbral,
       onEnd devuelve la vista al inicio (lo anima Experience con store.rewind). */
    this.onEnd = null;
    this.pull = 0;
    this.pullIdle = 0;
    this.endTime = 0;
    this.real = 0;
    addEventListener('wheel', (e) => this.pushEnd(e.deltaY), { passive: true });
    let touchY = 0;
    addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; }, { passive: true });
    addEventListener('touchmove', (e) => {
      const y = e.touches[0].clientY;
      this.pushEnd((touchY - y) * 1.6);
      touchY = y;
    }, { passive: true });
    addEventListener('pointerdown', () => { this.pointerDown = true; });
    addEventListener('pointerup', () => { this.pointerDown = false; });
    addEventListener('pointercancel', () => { this.pointerDown = false; });
    addEventListener('keydown', (e) => this.onKey(e));
  }

  get limit() { return this.lenis.limit || 1; }

  cardProgress(i) {
    return params.takeoff + (i * (1 - params.takeoff)) / (this.count - 1);
  }

  /* i = −1 vuelve al hero. */
  toCard(i, immediate = false) {
    const target = i < 0 ? 0 : this.cardProgress(MathUtils.clamp(i, 0, this.count - 1)) * this.limit;
    this.lenis.scrollTo(target, {
      immediate,
      force: true,
      duration: this.store.reducedMotion ? 0.3 : 0.9,
      easing: easeOutExpo,
    });
  }

  get atEnd() { return this.store.state === State.BROWSE && this.real > 0.999; }

  pushEnd(delta) {
    if (!this.atEnd || delta <= 0) { this.pull = 0; return; }
    if (this.endTime < END_SETTLE) return;
    this.pull += delta;
    this.pullIdle = 0;
    if (this.pull >= END_PULL) { this.pull = 0; this.onEnd?.(); }
  }

  step(dir) {
    const s = this.store;
    const current = s.browse < 0.5 ? -1 : s.active;
    this.toCard(MathUtils.clamp(current + dir, -1, this.count - 1));
  }

  onKey(e) {
    if (this.store.state !== State.BROWSE || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.('input, textarea, select')) return;
    const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    if (dir > 0 && this.atEnd) { this.onEnd?.(); return; }
    this.step(dir);
  }

  stop() { this.lenis.stop(); }
  start() { this.lenis.start(); }

  update(time, dt) {
    const s = this.store;
    this.lenis.raf(time * 1000);
    const limit = this.limit;
    s.progress = MathUtils.clamp(this.lenis.animatedScroll / limit, 0, 1);
    this.real = s.progress;   // el de verdad: s.progress se falsea durante la vuelta al inicio
    this.endTime = this.atEnd ? this.endTime + dt : 0;
    if (s.state === State.BROWSE) {
      // El tirón se suelta solo si se deja de hacer scroll; mientras, la cámara cede un poco.
      this.pullIdle += dt;
      if (this.pullIdle > 0.25) this.pull = MathUtils.damp(this.pull, 0, 6, dt);
      s.rewind = s.reducedMotion ? 0 : MathUtils.damp(s.rewind, (0.16 * this.pull) / END_PULL, 8, dt);
      if (s.rewind < 0.0005) s.rewind = 0;
    }
    const v = MathUtils.clamp(this.raw / 70, -1, 1);
    s.velocity = MathUtils.damp(s.velocity, v, 8, dt);
    this.raw *= 0.85;

    const T = params.takeoff;
    s.browse = MathUtils.smoothstep(s.progress, 0, T);
    s.cardPos = MathUtils.clamp((s.progress - T) / (1 - T), 0, 1) * (this.count - 1);
    s.active = Math.round(s.cardPos);
    // Vuelta al inicio: la hélice se queda en la última tarjeta y solo retrocede el tramo del hero.
    if (s.rewind > 0) {
      s.progress = T * (1 - s.rewind);
      s.browse = MathUtils.smoothstep(s.progress, 0, T);
    }

    /* Snap: al parar, el scroll se asienta en el hero o en la tarjeta más cercana. */
    if (s.state !== State.BROWSE || this.pointerDown) { this.idle = 0; return; }
    this.idle += dt;
    if (this.idle < 0.18 || Math.abs(s.velocity) > 0.02) return;
    const target = s.progress < T * 0.5 ? 0 : this.cardProgress(s.active) * limit;
    if (Math.abs(this.lenis.animatedScroll - target) > 2) {
      this.toCard(s.progress < T * 0.5 ? -1 : s.active);
      this.idle = 0;
    }
  }
}
