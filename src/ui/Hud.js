import { params } from '../content/theme.js';

const pad = (n) => String(n).padStart(2, '0');

/* Interfaz DOM sobre el lienzo: botones de la portada, aviso de scroll y acceso por teclado a las tarjetas. */
export class Hud {
  constructor(store, sections, { onFocusCard, onOpenCard }) {
    this.store = store;
    this.sections = sections;
    this.el = document.getElementById('hud');
    this.hero = document.getElementById('hud-hero');
    this.openLabel = document.getElementById('hud-open');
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

  update() {
    const s = this.store;
    // Los botones de la portada solo existen mientras se ve algo de ella: fuera no se ven ni reciben foco.
    const onHero = s.browse < 1 && s.detail < 0.05;
    if (onHero !== this.last.onHero) {
      this.last.onHero = onHero;
      this.el.classList.toggle('is-hero', onHero);
    }
    if (!onHero) return;
    if (params.cover.on) {
      // Portada nueva: no hay corte; los botones y el aviso se apagan según se entra.
      const fade = Math.max(1 - s.browse * 3, 0).toFixed(2);
      if (fade !== this.last.fade) { this.last.fade = fade; this.hero.style.opacity = fade; this.hero.style.pointerEvents = fade > 0.3 ? '' : 'none'; }
      return;
    }
    // El mismo corte que retira la portada en el lienzo (WipeEffect, sin el rasgado): una recta inclinada que sube.
    const { tilt, pad: out } = params.hero;
    const edge = s.heroSide ? 1 - s.browse : s.browse;
    const y0 = (1 - (-tilt - out + (1 + 2 * out + tilt) * edge)) * 100;   // altura del corte en el borde izquierdo, % desde arriba
    const yL = y0.toFixed(2);
    const yR = (y0 - tilt * 100).toFixed(2);
    const clip = s.heroSide
      ? `polygon(0 ${yL}%, 100% ${yR}%, 100% 100%, 0 100%)`
      : `polygon(0 0, 100% 0, 100% ${yR}%, 0 ${yL}%)`;
    if (clip !== this.last.clip) {
      this.last.clip = clip;
      this.hero.style.clipPath = clip;
    }
  }
}
