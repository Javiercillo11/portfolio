/* «Proyectos»: las capturas de los proyectos llenan la tarjeta entera, una cada vez. La siguiente entra con un
   barrido de borde ondulado y la imagen ondeando como bajo el agua (wipe()). Abajo a la izquierda, el número, el
   nombre, la descripción y los enlaces del proyecto (demo y código, a la vista); abajo a la derecha, las flechas y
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
        // Enlaces visibles bajo la descripción, con el texto ya traducido del HTML (sin el aviso de pestaña nueva).
        links: [live, repo].filter(Boolean).map((a) => ({
          href: a.href,
          text: a.querySelector('span:not(.sr-only)')?.textContent.trim() || a.textContent.trim(),
          main: a === live,
        })),
      };
    });
    this.n = this.items.length;
    this.cur = mod(start, this.n);
    // La distorsión de agua es un filtro SVG: en táctil (móviles, tabletas) solo queda el barrido, que es barato.
    this.wavy = matchMedia('(pointer: fine)').matches;
    this.fid = `prj-water-${Math.random().toString(36).slice(2, 8)}`;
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
      b.append(img);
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
    this.links = h('div', 'prj-links');
    info.append(this.kicker, this.title, this.text, this.links);

    // Filtro de agua para el cambio de proyecto: ruido que desplaza los píxeles (la escala la anima wipe()).
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'prj-defs');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = `<filter id="${this.fid}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.006 0.022" numOctaves="2" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>`;
    this.turb = svg.querySelector('feTurbulence');
    this.disp = svg.querySelector('feDisplacementMap');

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

    wrap.append(svg, stage, head, info, nav);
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

  step(dir) { this.goTo(this.cur + dir, dir); }

  goTo(i, dir) {
    const next = mod(i, this.n);
    if (next !== this.cur) {
      const prev = this.cur;
      this.cur = next;
      this.update(prev, dir ?? (next > prev ? 1 : -1));
    }
    this.schedule();
  }

  /* Cambio de captura: la nueva entra desde un lado (dir 1: desde la derecha) tras un borde ondulado que avanza,
     y mientras dura las dos ondean con el filtro de agua, más en el centro del barrido que al principio y al final. */
  wipe(from, to, dir) {
    cancelAnimationFrame(this.wipeRaf);
    this.endWipe?.();
    const inS = this.slides[to];
    const outS = this.slides[from];
    const imgs = [inS, outS].map((s) => s.querySelector('img'));
    outS.classList.add('is-leaving');
    inS.classList.add('is-wiping');
    if (this.wavy) imgs.forEach((img) => { img.style.filter = `url(#${this.fid}) brightness(.82)`; });
    const DUR = 1150;
    const t0 = performance.now();
    const STEPS = 18;
    const seed = Math.random() * 10;
    this.endWipe = () => {
      this.endWipe = null;
      outS.classList.remove('is-leaving');
      inS.classList.remove('is-wiping');
      inS.style.clipPath = '';
      imgs.forEach((img) => { img.style.filter = ''; });
      this.disp.setAttribute('scale', '0');
    };
    const frame = (now) => {
      const k = Math.min((now - t0) / DUR, 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;   // easeInOutCubic
      // Borde: recta vertical que cruza la tarjeta con una onda que se mueve; empieza y acaba fuera de ella.
      const amp = 4.5 * Math.sin(Math.PI * k);   // % del ancho
      const base = -8 + 116 * e;
      const pts = [];
      for (let j = 0; j <= STEPS; j++) {
        const y = (100 * j) / STEPS;
        const w = amp * Math.sin(y * 0.075 + seed + k * 9) + amp * 0.45 * Math.sin(y * 0.19 - k * 14);
        const x = dir > 0 ? 100 - base + w : base + w;
        pts.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`);
      }
      const side = dir > 0 ? ['100% 100%', '100% 0%'] : ['0% 100%', '0% 0%'];
      inS.style.clipPath = `polygon(${pts.join(',')},${side.join(',')})`;
      if (this.wavy) {
        this.disp.setAttribute('scale', (34 * Math.sin(Math.PI * k)).toFixed(1));
        this.turb.setAttribute('baseFrequency', `${(0.006 + 0.002 * Math.sin(k * 6)).toFixed(4)} ${(0.022 + 0.006 * k).toFixed(4)}`);
      }
      if (k < 1) this.wipeRaf = requestAnimationFrame(frame);
      else this.endWipe();
    };
    this.wipeRaf = requestAnimationFrame(frame);
  }

  update(prev, dir) {
    const i = this.cur;
    const it = this.items[i];
    this.el.style.setProperty('--tint', it.tint);
    this.el.style.setProperty('--auto', `${AUTO}ms`);
    this.kicker.textContent = `${pad(i + 1)} / ${pad(this.n)} · ${it.kicker}`;
    this.title.textContent = it.title;
    this.text.textContent = it.text;
    this.links.replaceChildren(...it.links.map((l) => {
      const a = h('a', `prj-link${l.main ? ' is-main' : ''}`);
      a.href = l.href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.append(h('span', null, `${l.main ? '↗ ' : ''}${l.text}`), h('span', 'sr-only', this.t.newTab));
      return a;
    }));
    this.slides.forEach((s, k) => {
      const on = k === i;
      s.classList.toggle('is-on', on);
      s.tabIndex = on ? 0 : -1;
      s.setAttribute('aria-hidden', String(!on));
    });
    if (prev != null && !this.calm) this.wipe(prev, i, dir);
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
    cancelAnimationFrame(this.wipeRaf);
    this.endWipe?.();
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
  }
}
