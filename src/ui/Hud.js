import { MathUtils } from 'three';
import { params } from '../content/theme.js';

const pad = (n) => String(n).padStart(2, '0');

/* Interfaz DOM sobre el lienzo: hero, indicador de scroll, contador y acceso por teclado a las tarjetas. */
export class Hud {
  constructor(store, sections, { onStep, onFocusCard, onOpenCard }) {
    this.store = store;
    this.sections = sections;
    this.root = document.documentElement;
    this.el = document.getElementById('hud');
    this.index = document.getElementById('hud-index');
    this.openLabel = document.getElementById('hud-open');
    document.getElementById('hud-total').textContent = pad(sections.length);
    this.last = {};

    const nav = document.getElementById('hud-cards');
    this.buttons = sections.map((_, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.addEventListener('focus', () => onFocusCard(i));
      b.addEventListener('click', () => onOpenCard(i));
      nav.append(b);
      return b;
    });
    this.el.querySelectorAll('[data-step]').forEach((b) => {
      b.addEventListener('click', () => onStep(Number(b.dataset.step)));
    });
    this.label();
  }

  /* Los textos salen de las secciones del documento, ya traducidas. */
  label() {
    this.buttons.forEach((b, i) => {
      const title = this.sections[i].querySelector('.section-title').textContent;
      b.textContent = `${pad(i + 1)} · ${this.openLabel.textContent} ${title}`;
    });
  }

  ready() { this.el.classList.remove('is-intro'); }

  set(name, value) {
    const v = value.toFixed(3);
    if (this.last[name] === v) return;
    this.last[name] = v;
    this.root.style.setProperty(name, v);
  }

  update() {
    const s = this.store;
    const closed = 1 - MathUtils.smoothstep(s.detail, 0, 0.4);
    this.set('--hero', (1 - MathUtils.smoothstep(s.progress, 0, params.takeoff * 0.55)) * closed);
    this.set('--browse', MathUtils.smoothstep(s.browse, 0.6, 1) * closed);
    const browsing = s.browse > 0.6 && s.detail < 0.4;
    if (browsing !== this.last.browsing) {
      this.last.browsing = browsing;
      this.el.classList.toggle('is-browse', browsing);
    }
    if (s.active !== this.last.active) {
      this.last.active = s.active;
      this.index.textContent = pad(s.active + 1);
    }
  }
}
