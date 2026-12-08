import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { MathUtils } from 'three';
import { State } from './Store.js';
import { params } from '../content/theme.js';

const easeOutExpo = (t) => (t === 1 ? 1 : 1 - 2 ** (-10 * t));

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
    this.step(dir);
  }

  stop() { this.lenis.stop(); }
  start() { this.lenis.start(); }

  update(time, dt) {
    const s = this.store;
    this.lenis.raf(time * 1000);
    const limit = this.limit;
    s.progress = MathUtils.clamp(this.lenis.animatedScroll / limit, 0, 1);
    const v = MathUtils.clamp(this.raw / 70, -1, 1);
    s.velocity = MathUtils.damp(s.velocity, v, 8, dt);
    this.raw *= 0.85;

    const T = params.takeoff;
    s.browse = MathUtils.smoothstep(s.progress, 0, T);
    s.cardPos = MathUtils.clamp((s.progress - T) / (1 - T), 0, 1) * (this.count - 1);
    s.active = Math.round(s.cardPos);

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
