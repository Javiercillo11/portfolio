/* «Proyectos» como un prisma holográfico de cuatro caras sobre una base de proyector, en el centro de la
   tarjeta. Cada cara es un proyecto con su captura, tintada y con líneas de barrido. En reposo el prisma
   queda algo girado, de modo que se ve la cara actual y el canto de la siguiente. Las flechas (o arrastrar)
   lo giran 90°, y cada 4 s pasa solo al siguiente. La cara de delante se abre al pulsarla: la demo si está publicada (a[data-live]) y si no
   el repositorio; al pasar por encima aparece el rótulo. Debajo, como en la cartela de un museo, el nombre
   y una frase (data-tagline). Todo sale del HTML de la sección, así que se traduce con el resto. */

const TEXT = {
  es: { prev: 'Proyecto anterior', next: 'Proyecto siguiente', demo: 'Demo', code: 'Código', live: 'Abrir la demo', repo: 'Ver el código', newTab: '(se abre en una pestaña nueva)' },
  en: { prev: 'Previous project', next: 'Next project', demo: 'Demo', code: 'Code', live: 'Open the demo', repo: 'See the code', newTab: '(opens in a new tab)' },
};
/* Flechas: un chevron dentro de un rombo (el rombo lo dibuja el CSS). */
const CHEVRON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5 16 12l-6.5 6.5"/></svg>',
};
const AUTO = 4000;   // ms entre un proyecto y el siguiente
const YAW = 20;   // giro en reposo, en grados: asoma la cara del proyecto siguiente

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
const mod = (n, m) => ((n % m) + m) % m;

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
        tagline: card.dataset.tagline || card.querySelector('p').textContent.trim(),
        shot: card.dataset.shot,
        tint: card.dataset.tint || '#55dfff',
        light: card.hasAttribute('data-shot-light'),   // captura clara: se invierte para que se lea como holograma
        url: (live ?? repo)?.href ?? '',
        live: Boolean(live),
      };
    });
    this.n = this.items.length;
    this.target = this.pos = start;
    this.shown = -1;
    this.el = this.build(section, meta);
  }

  /* Índice del proyecto que queda (o quedará) delante. */
  get index() { return mod(Math.round(this.target), this.n); }

  build(section, meta) {
    const t = this.t;
    const wrap = h('div', 'prj');
    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', meta), h('h2', 'contact-title', section.querySelector('.section-title').textContent));

    // Escenario: base de proyector (anillo, haz de luz) y el prisma con cuatro caras y dos tapas.
    const stage = (this.stage = h('div', 'prj-stage'));
    const base = h('div', 'prj-base');
    base.append(h('i', 'prj-ring'), h('i', 'prj-ring is-inner'), h('i', 'prj-lens'));
    const spin = h('div', 'prj-spin');
    const prism = (this.prism = h('div', 'prj-prism'));
    prism.append(h('div', 'prj-cap is-top'), h('div', 'prj-cap is-bottom'));
    this.faces = this.items.map((it, i) => {
      const f = h('button', 'prj-face');
      f.type = 'button';
      f.style.setProperty('--tint', it.tint);
      f.style.setProperty('--i', i);
      f.classList.toggle('is-light', it.light);
      const img = h('img');
      img.src = it.shot;
      img.alt = '';
      img.decoding = 'async';
      const cta = h('span', 'prj-face-cta', it.live ? `▶ ${t.demo}` : `</> ${t.code}`);
      cta.setAttribute('aria-hidden', 'true');
      f.append(img, cta);
      f.addEventListener('click', () => { if (!this.dragged) this.activate(i); });
      prism.append(f);
      return f;
    });
    spin.append(prism);
    const beam = h('div', 'prj-beam');
    for (let k = 0; k < 7; k++) { const m = h('i'); m.style.setProperty('--k', k); beam.append(m); }   // motas que suben por el haz
    stage.append(beam, base, spin);

    // Cartela: flecha · número, nombre y frase · flecha; y los puntos debajo.
    const arrow = (cls, label, dir) => {
      const b = h('button', `prj-arrow ${cls}`);
      b.type = 'button';
      b.innerHTML = CHEVRON[cls];
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => this.step(dir));
      return b;
    };
    const plate = h('div', 'prj-plate');
    const info = (this.info = h('div', 'prj-info'));
    info.setAttribute('aria-live', 'polite');
    this.title = h('h3', 'prj-title');
    this.tagline = h('p', 'prj-tagline');
    info.append(this.title, this.tagline);
    plate.append(arrow('prev', t.prev, -1), info, arrow('next', t.next, 1));

    // Pase automático: se para mientras el ratón está sobre el prisma o el foco del teclado dentro de la tarjeta.
    this.hover = false;
    stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { this.hover = true; this.schedule(); } });
    stage.addEventListener('pointerleave', () => { this.hover = false; this.schedule(); });
    wrap.addEventListener('focusin', () => this.schedule());
    wrap.addEventListener('focusout', () => requestAnimationFrame(() => this.schedule()));

    // Arrastrar gira el prisma con el dedo; al soltar se asienta en la cara más cercana.
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, t0: this.target, w: stage.clientWidth };
      this.dragged = false;
    });
    this.onMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) this.dragged = true;
      if (this.dragged) { this.target = drag.t0 - dx / (drag.w * 0.45); this.wake(); }
    };
    this.onUp = () => {
      if (!drag) return;
      drag = null;
      if (this.dragged) { this.target = Math.round(this.target); this.update(); this.wake(); }
      this.schedule();
    };
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);

    wrap.append(head, stage, plate);
    return wrap;
  }

  mount(intro) {
    this.update();
    // Entrada: el prisma llega girando media vuelta y se para en el proyecto actual.
    if (intro && !this.calm) this.pos = this.target - 2.5;
    this.frame();
    this.wake();
    this.schedule();
  }

  /* Cada AUTO ms pasa al siguiente proyecto; cualquier giro reinicia la cuenta. */
  schedule() {
    clearTimeout(this.timer);
    const keyboard = this.el.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (this.calm || this.stopped || this.hover || keyboard) return;
    this.timer = setTimeout(() => this.step(1), AUTO);
  }

  step(dir) { this.target = Math.round(this.target) + dir; this.update(); this.wake(); this.schedule(); }

  goTo(i) {
    const d = mod(i - this.index + 2, this.n) - 2;   // por el lado más corto
    if (d) this.step(d);
  }

  /* La cara de delante abre el proyecto; las demás giran el prisma hasta ellas. */
  activate(i) {
    if (i === this.index && Math.abs(this.pos - this.target) < 0.1) {
      const url = this.items[i].url;
      if (url) window.open(url, '_blank', 'noopener');
    } else this.goTo(i);
  }

  update() {
    const i = this.index;
    if (i === this.shown) return;
    this.shown = i;
    const it = this.items[i], t = this.t;
    this.title.textContent = it.title;
    this.tagline.textContent = it.tagline;
    this.el.style.setProperty('--tint', it.tint);
    this.faces.forEach((f, k) => {
      const p = this.items[k];
      f.setAttribute('aria-label', k === i ? `${p.live ? t.live : t.repo}: ${p.title} ${t.newTab}` : p.title);
    });
    // El texto entra de nuevo y el proyector da un destello al cambiar de proyecto.
    this.info.classList.remove('is-swap');
    this.stage.classList.remove('is-flash');
    void this.info.offsetWidth;
    this.info.classList.add('is-swap');
    this.stage.classList.add('is-flash');
  }

  wake() {
    if (this.raf || this.stopped) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((now) => this.tick(now));
  }

  tick(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const k = this.calm ? 1 : 1 - Math.exp(-dt * 6);
    this.pos += (this.target - this.pos) * k;
    if (Math.abs(this.target - this.pos) < 0.0005) this.pos = this.target;
    this.frame();
    this.raf = this.pos === this.target ? 0 : requestAnimationFrame((t) => this.tick(t));
  }

  frame() {
    this.prism.style.setProperty('--turn', `${-this.pos * 90 - YAW}deg`);
    const settled = Math.abs(this.pos - this.target) < 0.03;
    this.faces.forEach((f, i) => {
      // Cuánto mira cada cara a la cámara, contando el giro de reposo.
      const c = Math.max(0, Math.cos(((i - this.pos) * 90 + YAW) * Math.PI / 180));
      f.style.opacity = (0.1 + 0.9 * c ** 1.2).toFixed(3);
      const front = settled && i === this.index;
      f.classList.toggle('is-front', front);
      f.tabIndex = front ? 0 : -1;
    });
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
  }
}
