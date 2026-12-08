/* Rutas con hash: /#/proyectos abre el detalle de esa sección. */
export class Router {
  constructor(ids, { onOpen, onClose }) {
    this.ids = ids;
    this.pushed = false;
    addEventListener('popstate', () => {
      this.pushed = false;
      const i = this.current();
      if (i >= 0) onOpen(i);
      else onClose();
    });
  }

  current() {
    const m = location.hash.match(/^#\/(.+)$/);
    return m ? this.ids.indexOf(decodeURIComponent(m[1])) : -1;
  }

  open(i) {
    if (this.current() === i) return;
    history.pushState(null, '', `#/${this.ids[i]}`);
    this.pushed = true;
  }

  /* Devuelve true si el cierre lo hará popstate (había una entrada propia en el historial). */
  close() {
    if (this.current() < 0) return false;
    if (this.pushed) { history.back(); return true; }
    history.replaceState(null, '', location.pathname + location.search);
    return false;
  }
}
