/* Panel de detalle: muestra un clon de la sección abierta y se cierra al seguir haciendo scroll. */
const LIMIT = 400;   // píxeles de rueda o arrastre acumulados antes de cerrar

export class DetailPanel {
  constructor({ onClose }) {
    this.el = document.getElementById('detail');
    this.scroller = document.getElementById('detail-scroll');
    this.body = document.getElementById('detail-body');
    this.meta = document.getElementById('detail-meta');
    this.hint = document.getElementById('detail-hint');
    this.closeBtn = document.getElementById('detail-close');
    this.onClose = onClose;
    this.pull = 0;
    this.isOpen = false;
    this.section = null;

    this.closeBtn.addEventListener('click', () => onClose());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.isOpen) onClose(); });

    this.el.addEventListener('wheel', (e) => this.push(e.deltaY), { passive: true });
    let lastY = 0;
    this.el.addEventListener('touchstart', (e) => { lastY = e.touches[0].clientY; }, { passive: true });
    this.el.addEventListener('touchmove', (e) => {
      const y = e.touches[0].clientY;
      this.push((lastY - y) * 1.6);
      lastY = y;
    }, { passive: true });
  }

  /* Acumula el scroll que sobra en los extremos; el anillo se llena antes de cerrar. */
  push(delta) {
    if (!this.isOpen || delta === 0) return;
    const el = this.scroller;
    const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    const atTop = el.scrollTop <= 0;
    if ((atEnd && delta > 0) || (atTop && delta < 0)) {
      this.pull += Math.abs(delta);
      if (this.pull >= LIMIT) { this.setPull(1); this.onClose(); return; }
    } else {
      this.pull = Math.max(0, this.pull - 40);
    }
    this.setPull(this.pull / LIMIT);
    clearTimeout(this.decay);
    this.decay = setTimeout(() => { this.pull = 0; this.setPull(0); }, 900);
  }

  setPull(p) { this.hint.style.setProperty('--p', Math.min(p, 1).toFixed(3)); }

  fill() {
    const clone = this.section.querySelector('.container').cloneNode(true);
    clone.classList.remove('reveal');
    clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    this.body.replaceChildren(clone);
  }

  open(section, meta) {
    this.section = section;
    this.meta.textContent = meta;
    this.fill();
    this.pull = 0;
    this.setPull(0);
    clearTimeout(this.hideTimer);
    this.el.hidden = false;
    this.scroller.scrollTop = 0;
    void this.el.offsetWidth;   // fuerza el estilo inicial antes de la transición
    this.el.classList.add('is-open');
    this.isOpen = true;
    this.closeBtn.focus({ preventScroll: true });
  }

  /* Al cambiar de idioma se vuelve a clonar la sección, ya traducida. */
  refresh() { if (this.isOpen) this.fill(); }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    clearTimeout(this.decay);
    this.el.classList.remove('is-open');
    this.hideTimer = setTimeout(() => { this.el.hidden = true; }, 600);
  }
}
