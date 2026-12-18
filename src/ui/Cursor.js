/* Cursor propio de toda la web (con y sin 3D, también dentro del detalle), solo con ratón: un aro pegado al puntero
   que suelta burbujas al moverse (más cuanto más rápido; suben, se apartan un poco y se deshacen). Sobre una tarjeta
   de la columna (body.is-card-hover, lo pone Experience.js) el aro se rellena y aparece «Abrir →» a su lado; sobre
   un botón o un enlace crece un poco. Estilos en styles.css (.mouse, .mouse-bubbles; no .cursor, que es el cursor de texto del bloque de código). */
const MAX_BUBBLES = 28;

export class Cursor {
  static supported() {
    return matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  constructor() {
    this.el = document.getElementById('cursor');
    this.label = document.getElementById('cursor-label');
    this.layer = document.getElementById('cursor-bubbles');
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.x = this.y = -100;
    this.last = null;
    this.state = '';
    this.inside = false;
    this.live = 0;
    this.setLabel();
    document.documentElement.classList.add('has-cursor');

    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.x = e.clientX;
      this.y = e.clientY;
      this.inside = true;
      this.target = e.target;
      this.render();
      this.bubble();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.inside = false; this.last = null; this.render(); });
    // La tarjeta bajo el ratón cambia sin que se mueva (la hélice gira con el scroll).
    new MutationObserver(() => this.render()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('langchange', () => this.setLabel());
  }

  setLabel() {
    this.label.textContent = document.getElementById('hud-open')?.textContent || 'Abrir';
  }

  render() {
    const t = this.target;
    let state = '';
    if (document.body.classList.contains('is-card-hover')) state = 'is-card';
    else if (t?.closest?.('a, button, [role="button"], label, summary')) state = 'is-link';
    if (state !== this.state) {
      if (this.state) this.el.classList.remove(this.state);
      if (state) this.el.classList.add(state);
      this.state = state;
    }
    this.el.classList.toggle('is-on', this.inside);
    this.el.style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
  }

  /* Burbujas: la probabilidad de soltar una crece con la velocidad del ratón. Se colocan con left/top y no con
     transform: la animación las encoge (scale) y, con transform, el encogimiento arrastraría también su posición hacia
     la esquina de arriba a la izquierda. */
  bubble() {
    const speed = this.last ? Math.hypot(this.x - this.last[0], this.y - this.last[1]) : 0;
    this.last = [this.x, this.y];
    if (this.calm || this.live >= MAX_BUBBLES) return;
    if (Math.random() >= Math.min(speed / 26, 0.8)) return;
    const b = document.createElement('i');
    const size = 3 + Math.random() * 6;
    b.style.cssText = `width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;margin:${(-size / 2).toFixed(1)}px;`
      + `left:${this.x}px;top:${this.y}px;--dx:${(2 + Math.random() * 3).toFixed(1)}px;animation-delay:0s,${(-Math.random() * 0.8).toFixed(2)}s,0s`;
    this.live += 1;
    b.addEventListener('animationend', () => { b.remove(); this.live -= 1; }, { once: true });
    this.layer.append(b);
  }
}
