/* «Proyectos»: las capturas de los proyectos llenan la tarjeta entera, una cada vez, y se funden de una a otra.
   Abajo a la izquierda, el número, el nombre y la descripción del proyecto; abajo a la derecha, las flechas y
   el progreso. Cada AUTO ms pasa solo al siguiente (se para con el ratón encima o con el foco dentro), y se
   puede arrastrar con el dedo. Pulsar la captura abre el proyecto: la demo si está publicada (a[data-live]) y
   si no el repositorio. Todo sale del HTML de la sección, así que se traduce con el resto.
   (Antes era un prisma holográfico; la clase conserva el nombre y la interfaz que usa DetailPanel.) */

const TEXT = {
  es: { prev: 'Proyecto anterior', next: 'Proyecto siguiente', demo: 'Abrir la demo', code: 'Ver el código', newTab: '(se abre en una pestaña nueva)' },
  en: { prev: 'Previous project', next: 'Next project', demo: 'Open the demo', code: 'See the code', newTab: '(opens in a new tab)' },
};
const CHEVRON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>',
};
const AUTO = 5000;   // ms entre un proyecto y el siguiente

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
const mod = (n, m) => ((n % m) + m) % m;
const pad = (n) => String(n).padStart(2, '0');

export class Prism {
  constructor(section, meta, lang, start = 0) {
    this.lang = lang === 'en' ? 'en' : 'es';
    this.t = TEXT[this.lang];
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.items = [...section.querySelectorAll('.project')].map((card) => {
      const live = card.querySelector('a[data-live]');
      const repo = [...card.querySelectorAll('.links a')].find((a) => !a.hasAttribute('data-live'));
      return {
        title: card.querySelector('h3').textContent.trim(),
        text: card.querySelector('p')?.textContent.trim() || card.dataset.tagline || '',
        kicker: card.querySelector('.project-kicker')?.textContent.trim() ?? '',
        shot: card.dataset.shot,
        tint: card.dataset.tint || '#55dfff',
        url: (live ?? repo)?.href ?? '',
        live: Boolean(live),
      };
    });
    this.n = this.items.length;
    this.cur = mod(start, this.n);
    this.el = this.build(section, meta);
  }

  get index() { return this.cur; }

  build(section, meta) {
    const t = this.t;
    const wrap = h('div', 'prj');

    // Capturas: una capa por proyecto, a toda la tarjeta; solo la actual es visible.
    const stage = (this.stage = h('div', 'prj-stage'));
    this.slides = this.items.map((it, i) => {
      const b = h('button', 'prj-slide');
      b.type = 'button';
      b.style.setProperty('--tint', it.tint);
      const img = h('img');
      img.src = it.shot;
      img.alt = '';
      img.decoding = 'async';
      const cta = h('span', 'prj-cta', `↗ ${it.live ? t.demo : t.code}`);
      cta.setAttribute('aria-hidden', 'true');
      b.append(img, cta);
      b.setAttribute('aria-label', `${it.live ? t.demo : t.code}: ${it.title} ${t.newTab}`);
      b.addEventListener('click', () => { if (!this.dragged && it.url) window.open(it.url, '_blank', 'noopener'); });
      stage.append(b);
      return b;
    });

    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', meta), h('h2', 'contact-title', section.querySelector('.section-title').textContent));

    // Pie: nombre y descripción a la izquierda; flechas y progreso a la derecha.
    const info = (this.info = h('div', 'prj-info'));
    info.setAttribute('aria-live', 'polite');
    this.kicker = h('p', 'prj-kicker');
    this.title = h('h3', 'prj-title');
    this.text = h('p', 'prj-text');
    info.append(this.kicker, this.title, this.text);

    const arrow = (cls, label, dir) => {
      const b = h('button', `prj-arrow ${cls}`);
      b.type = 'button';
      b.innerHTML = CHEVRON[cls];
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => this.step(dir));
      return b;
    };
    const nav = h('div', 'prj-nav');
    this.bars = this.items.map((it, i) => {
      const b = h('button', 'prj-bar');
      b.type = 'button';
      b.setAttribute('aria-label', it.title);
      b.addEventListener('click', () => this.goTo(i));
      return b;
    });
    const bars = h('div', 'prj-bars');
    bars.append(...this.bars);
    nav.append(arrow('prev', t.prev, -1), bars, arrow('next', t.next, 1));

    // Pase automático: se para mientras el ratón está encima o el foco del teclado dentro.
    this.hover = false;
    wrap.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { this.hover = true; this.schedule(); } });
    wrap.addEventListener('pointerleave', () => { this.hover = false; this.schedule(); });
    wrap.addEventListener('focusin', () => this.schedule());
    wrap.addEventListener('focusout', () => requestAnimationFrame(() => this.schedule()));

    // Arrastrar en horizontal pasa de proyecto.
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, w: stage.clientWidth };
      this.dragged = false;
    });
    this.onMove = (e) => { if (drag && Math.abs(e.clientX - drag.x) > 8) this.dragged = true; };
    this.onUp = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const w = drag.w;
      drag = null;
      if (this.dragged && Math.abs(dx) > w * 0.08) this.step(dx < 0 ? 1 : -1);
    };
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);

    wrap.append(stage, head, info, nav);
    return wrap;
  }

  mount() {
    this.update();
    this.schedule();
  }

  /* Cada AUTO ms pasa al siguiente proyecto; cualquier cambio reinicia la cuenta. */
  schedule() {
    clearTimeout(this.timer);
    this.el.classList.remove('is-timing');
    const keyboard = this.el.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (this.calm || this.stopped || this.hover || keyboard) return;
    void this.el.offsetWidth;
    this.el.classList.add('is-timing');   // la barra del proyecto actual se llena en AUTO ms
    this.timer = setTimeout(() => this.step(1), AUTO);
  }

  step(dir) { this.goTo(this.cur + dir); }

  goTo(i) {
    const next = mod(i, this.n);
    if (next !== this.cur) { this.cur = next; this.update(); }
    this.schedule();
  }

  update() {
    const i = this.cur;
    const it = this.items[i];
    this.el.style.setProperty('--tint', it.tint);
    this.el.style.setProperty('--auto', `${AUTO}ms`);
    this.kicker.textContent = `${pad(i + 1)} / ${pad(this.n)} · ${it.kicker}`;
    this.title.textContent = it.title;
    this.text.textContent = it.text;
    this.slides.forEach((s, k) => {
      const on = k === i;
      s.classList.toggle('is-on', on);
      s.tabIndex = on ? 0 : -1;
      s.setAttribute('aria-hidden', String(!on));
    });
    this.bars.forEach((b, k) => {
      b.classList.toggle('is-on', k === i);
      b.classList.toggle('is-done', k < i);
      b.setAttribute('aria-current', k === i ? 'true' : 'false');
    });
    // El texto entra de nuevo al cambiar de proyecto.
    this.info.classList.remove('is-swap');
    void this.info.offsetWidth;
    this.info.classList.add('is-swap');
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
  }
}
