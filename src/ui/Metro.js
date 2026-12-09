import { monthsWorked, formatDuration } from '../content/duration.js';

/* «Experiencia» como un plano de metro. La línea principal tiene una parada por empresa, de la más
   antigua (abajo a la izquierda) a la actual (arriba a la derecha). Los <li> con data-line no son
   desarrollo (el arbitraje): van en una línea independiente, sin conexión con la principal, que sube
   recta de su inicio (abajo) a hoy (arriba). Cada línea tiene su tren; al elegir un puesto, el tren
   de su línea viaja hasta él, ilumina lo que deja atrás y la ficha se descifra a la derecha.
   Todo sale del HTML de la sección, así que se traduce con el resto. */

const SVG = 'http://www.w3.org/2000/svg';
const COLORS = ['#ff4f9a', '#a77bff', '#55dfff', '#2fd08a', '#f0a44a'];   // línea principal, de la más antigua a la actual
const SIDE_COLOR = '#ffd23f';   // líneas aparte: amarillo de tarjeta
const ORIGIN = [44, 270];       // inicio de la línea principal
const SIDE_X = 12;              // las líneas aparte corren en vertical a la izquierda de la principal
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/_#';
const TEXT = {
  es: { next: 'PRÓXIMA', station: 'ESTACIÓN', now: 'EN CURSO', today: 'HOY' },
  en: { next: 'NEXT', station: 'STATION', now: 'CURRENT', today: 'TODAY' },
};

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const ease = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);

/* Línea principal en escalera (lienzo de 400 × 300): un tramo horizontal por puesto y un último
   tramo vertical que sube hasta hoy. Con tres puestos: M20 270 H110 Q150 270 150 230 V170 … V40.
   segs: inicio y fin (punto aproximado) del tramo de color de cada puesto; null = hasta el final. */
function mainRoute(n) {
  const rows = Math.max(1, n - 1);
  const y = (k) => 270 - (k * 140) / Math.max(1, rows - 1);
  const x = (k) => 150 + (k * 190) / Math.max(1, rows - 1);
  let d = `M${ORIGIN[0]} ${ORIGIN[1]}`;
  const stops = [];
  for (let k = 0; k < rows; k++) {
    stops.push(k === 0 ? [x(0) - 40, y(0)] : [x(k - 1) + 55, y(k)]);
    d += ` H${x(k) - 40} Q${x(k)} ${y(k)} ${x(k)} ${y(k) - 40}`;
    d += k < rows - 1 ? ` V${y(k + 1) + 40} Q${x(k)} ${y(k + 1)} ${x(k) + 40} ${y(k + 1)}` : ' V40';
  }
  stops.push([x(rows - 1), 40]);
  // Entre un puesto y otro la vía va punteada. El último tramo horizontal acaba antes de la curva.
  const segs = stops.map((_, k) => {
    if (k === n - 1) return [[x(rows - 1), y(rows - 1) - 26], null];
    return [k === 0 ? ORIGIN : [x(k - 1) + 18, y(k)], k === rows - 1 ? [x(k) - 40, y(k)] : [x(k), y(k) - 20]];
  });
  return { d, stops: stops.slice(0, n), segs: segs.slice(0, n), labels: stops.slice(0, n).map((_, k) => (k === n - 1 ? 'left' : k === 0 ? 'below' : 'above')) };
}

/* Línea aparte: recta de abajo (inicio) a arriba (hoy), con una terminal en cada extremo. El tren
   para en la de arriba. Es una actividad continua, así que va entera en color. */
function sideRoute(n, x) {
  const stops = Array.from({ length: n }, (_, k) => [x, 270 - (230 * (k + 1)) / n]);
  return { d: `M${x} 270 V40`, stops, segs: [[[x, 270], null]], labels: stops.map(() => 'right'), start: [x, 270] };
}

export class Metro {
  constructor(section, meta, lang) {
    this.lang = lang === 'en' ? 'en' : 'es';
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // En orden cronológico: así lo recorre el tren en la intro y con las flechas.
    const items = [...section.querySelectorAll('.timeline > li')].sort((a, b) => a.dataset.from.localeCompare(b.dataset.from));
    let mainCount = 0;
    this.jobs = items.map((li) => {
      const [role, company] = li.querySelector('h3').textContent.split(' · ');
      const metaLine = li.querySelector('.job-meta');
      const months = monthsWorked(li.dataset.from, li.dataset.to);
      const side = li.dataset.line ?? null;
      return {
        role, company: company?.toUpperCase() ?? '', now: !li.dataset.to, months, side,
        place: metaLine.firstChild.textContent.replace(/\s*·\s*$/, '').trim(),
        what: metaLine.querySelector('[data-i18n]')?.textContent ?? '',
        dates: li.querySelector('.job-date').textContent,
        duration: formatDuration(months, this.lang),
        bullets: [...li.querySelectorAll('.bullets li')].map((b) => b.textContent),
        tags: [...li.querySelectorAll('.tags li')].map((t) => t.textContent),
        year: li.dataset.from.slice(0, 4), until: li.dataset.to?.slice(0, 4),
        color: side ? SIDE_COLOR : COLORS[mainCount++ % COLORS.length],
      };
    });
    this.el = this.build(section, meta);
    this.cur = -1;
  }

  /* Líneas: la principal y una por cada data-line distinto. Cada una sabe qué puestos lleva. */
  layout() {
    const groups = new Map([['main', []]]);
    this.jobs.forEach((job, i) => {
      const key = job.side ?? 'main';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    });
    let sideNo = 0;
    return [...groups].filter(([, list]) => list.length).map(([key, list]) => {
      const geo = key === 'main' ? mainRoute(list.length) : sideRoute(list.length, SIDE_X - 14 * sideNo);
      return { key, jobs: list, ...geo, code: key === 'main' ? 'L1' : `L${2 + sideNo++}` };
    });
  }

  build(section, meta) {
    const t = TEXT[this.lang];
    const wrap = h('div', 'metro');
    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', meta), h('h2', 'contact-title', section.querySelector('.section-title').textContent),
      h('p', 'contact-lead', section.querySelector('.section-lead').textContent));
    // Panel de andén: línea, «PRÓXIMA / ESTACIÓN» y el nombre en letras de led.
    const board = h('p', 'metro-board');
    board.setAttribute('aria-hidden', 'true');
    this.bLine = h('span', 'metro-board-line', 'L1');
    this.bLabel = h('span', 'metro-board-label', t.station);
    this.bName = h('span', 'metro-board-led', '——');
    board.append(this.bLine, this.bLabel, h('span', 'metro-board-arrow', '▸'), this.bName);
    head.append(board);

    const svg = s('svg', { class: 'metro-map', viewBox: '0 0 400 300', 'aria-hidden': 'true' });
    const defs = s('defs');
    // Región fija sobre el lienzo: con la caja del elemento, una vía recta (ancho 0) no se pintaría.
    const glow = s('filter', { id: 'metro-glow', filterUnits: 'userSpaceOnUse', x: -50, y: -50, width: 500, height: 400 });
    glow.append(s('feGaussianBlur', { stdDeviation: 2.2, result: 'b' }));
    const merge = s('feMerge');
    merge.append(s('feMergeNode', { in: 'b' }), s('feMergeNode', { in: 'SourceGraphic' }));
    glow.append(merge);
    defs.append(glow);
    svg.append(defs);
    const mask = (id, d) => {
      const m = s('mask', { id, maskUnits: 'userSpaceOnUse', x: -50, y: -50, width: 500, height: 400 });
      const p = s('path', { d, class: 'metro-mask' });
      m.append(p);
      defs.append(m);
      return p;
    };

    // Por cada línea: vía punteada, tramos de color apagados y, encima, los encendidos por el tren.
    this.lines = this.layout().map((line, li) => {
      const reveal = mask(`metro-reveal-${li}`, line.d);
      const lit = mask(`metro-lit-${li}`, line.d);
      const track = s('g', { mask: `url(#metro-reveal-${li})` });
      const dim = s('g');
      const on = s('g', { mask: `url(#metro-lit-${li})` });
      track.append(s('path', { d: line.d, class: 'metro-gap' }), dim, on);
      // La ruta sirve también de estela del tren y para medir distancias.
      const trail = s('path', { d: line.d, class: 'metro-trail' });
      svg.append(track, trail);
      // Terminal de inicio de las líneas aparte (la de arriba es su parada).
      if (line.start) {
        const end = s('circle', { class: 'metro-terminal', cx: line.start[0], cy: line.start[1], r: 5 });
        end.style.setProperty('--c', SIDE_COLOR);
        svg.append(end);
      }
      line.jobs.forEach((j, k) => { this.jobs[j].line = li; this.jobs[j].xy = line.stops[k]; this.jobs[j].label = line.labels[k]; });
      return { ...line, reveal, lit, dim, on, trail, pos: 0 };
    });

    this.stopEls = this.jobs.map((job) => {
      const [x, y] = job.xy;
      const g = s('g', { class: `metro-stop${job.now ? ' is-now' : ''}` });
      g.style.setProperty('--c', job.color);
      if (job.now) g.append(s('circle', { class: 'ping', cx: x, cy: y, r: 9 }));
      g.append(s('circle', { class: 'rip', cx: x, cy: y, r: 9 }), s('circle', { class: 'rip r2', cx: x, cy: y, r: 9 }),
        s('circle', { class: 'o', cx: x, cy: y, r: 9 }), s('circle', { class: 'i', cx: x, cy: y, r: 4.5 }));
      const pos = {
        below: [x, y + 28, 'middle'], above: [x, y - 34, 'middle'],
        left: [x - 18, y - 34, 'end'], right: [x + 18, y - 2, 'start'],
      }[job.label];
      const [tx, ty, anchor] = pos;
      const name = s('text', { class: 'n', x: tx, y: ty, 'text-anchor': anchor });
      name.textContent = job.company;
      const years = s('text', { class: 'y', x: tx, y: ty + 13, 'text-anchor': anchor });
      years.textContent = job.now ? `${job.year} → ` : `${job.year}–${job.until}`;
      if (job.now) { const today = s('tspan', { class: 'today' }); today.textContent = t.today; years.append(today); }
      g.append(name, years);
      svg.append(g);
      return g;
    });
    // Un tren por línea: cada una es independiente.
    for (const line of this.lines) {
      line.train = s('g', { class: 'metro-train', opacity: 0 });
      line.train.append(s('circle', { class: 'halo', r: 11 }), s('rect', { x: -7, y: -2.6, width: 14, height: 5.2, rx: 2.6 }));
      svg.append(line.train);
    }

    // Las paradas son botones HTML sobre el mapa: foco, teclado y lector de pantalla de verdad.
    const hits = h('div', 'metro-hits');
    this.buttons = this.jobs.map((job, i) => {
      const b = h('button', `metro-hit${job.side ? ' is-line' : ''}`);
      b.type = 'button';
      b.style.left = `${(job.xy[0] / 400) * 100}%`;
      b.style.top = `${(job.xy[1] / 300) * 100}%`;
      // En las líneas aparte se pulsa toda la línea, no solo la parada.
      if (job.side) b.style.height = `${((270 - job.xy[1]) / 300) * 100}%`;
      b.setAttribute('aria-label', `${job.company} · ${job.dates}`);
      b.addEventListener('click', () => { this.touring = false; this.go(i); });
      b.addEventListener('pointerenter', () => this.stopEls[i].classList.add('is-hover'));
      b.addEventListener('pointerleave', () => this.stopEls[i].classList.remove('is-hover'));
      hits.append(b);
      return b;
    });
    const map = h('div', 'metro-mapbox');
    map.append(svg, hits);

    this.card = h('article', 'metro-job');
    this.card.setAttribute('aria-live', 'polite');
    wrap.append(head, map, this.card);
    return wrap;
  }

  /* Ya en el documento: mide las rutas, pinta los tramos y arranca (con intro o directo a hoy). */
  mount(intro) {
    for (const line of this.lines) {
      const L = (line.L = line.trail.getTotalLength());
      const near = ([x, y]) => {
        let best = 0, bd = Infinity;
        for (let at = 0; at <= L; at += 0.5) {
          const p = line.trail.getPointAtLength(at);
          const dd = (p.x - x) ** 2 + (p.y - y) ** 2;
          if (dd < bd) { bd = dd; best = at; }
        }
        return best;
      };
      line.segs.forEach(([a, b], k) => {
        const from = near(a), to = b ? near(b) : L;
        const color = this.jobs[line.jobs[Math.min(k, line.jobs.length - 1)]].color;
        // dasharray + dashoffset (no un primer guion de 0, que con extremo redondo pinta un punto).
        const attrs = { d: line.d, stroke: color, 'stroke-dasharray': `${to - from} ${L * 2}`, 'stroke-dashoffset': -from };
        line.dim.append(s('path', { ...attrs, class: 'metro-seg' }));
        line.on.append(s('path', { ...attrs, class: 'metro-seg is-lit' }));
      });
      line.jobs.forEach((j) => { this.jobs[j].at = near(this.jobs[j].xy); });
      line.reveal.style.strokeDasharray = `${L} ${L}`;
    }
    // Sin intro cada tren espera al final de su línea y se muestra el puesto actual de la principal.
    const home = this.lines[0].jobs[this.lines[0].jobs.length - 1];
    if (!intro || this.calm) {
      this.lines.forEach((line, li) => {
        line.reveal.style.strokeDashoffset = 0;
        line.pos = this.jobs[line.jobs[line.jobs.length - 1]].at;
        this.paint(li, 0);
      });
      this.stopEls.forEach((g) => g.classList.add('is-in'));
      this.arrive(home, false);
      return;
    }
    // Intro: las líneas se trazan a la vez, las paradas aparecen a su paso y los trenes las recorren.
    this.lines.forEach((line) => { line.reveal.style.strokeDashoffset = line.L; });
    const t0 = performance.now() + 700;   // tras la zambullida de la tarjeta
    const draw = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / 1500));
      const e = 1 - (1 - p) ** 3;
      this.lines.forEach((line) => { line.reveal.style.strokeDashoffset = line.L * (1 - e); });
      this.jobs.forEach((job, i) => { if (e * this.lines[job.line].L >= job.at - 6) this.stopEls[i].classList.add('is-in'); });
      if (p < 1) this.raf = requestAnimationFrame(draw);
      else this.tour(home);
    };
    this.raf = requestAnimationFrame(draw);
  }

  /* Recorrido de la intro: todas las paradas por orden de fecha, y termina en el puesto actual. */
  tour(home) {
    this.touring = true;
    const order = [...this.jobs.keys()].filter((i) => i !== home).concat(home);
    const next = (k) => {
      if (!this.touring) return;
      this.go(order[k], () => {
        if (this.touring && k < order.length - 1) this.timer = setTimeout(() => next(k + 1), 1400);
        else this.touring = false;
      });
    };
    next(0);
  }

  step(dir) {
    this.touring = false;
    const n = Math.max(0, Math.min(this.jobs.length - 1, (this.cur < 0 ? this.jobs.length - 1 : this.cur) + dir));
    if (n !== this.cur) this.go(n);
  }

  /* El tren de la línea del puesto i viaja hasta él; tarda más cuanto más lejos. */
  go(i, done) {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    const job = this.jobs[i];
    const li = job.line, line = this.lines[li];
    this.board(TEXT[this.lang].next, job);
    line.train.style.setProperty('--tc', job.color);
    this.stopEls.forEach((g) => g.classList.remove('is-on'));
    const from = line.pos, to = job.at;
    const dur = this.calm ? 0 : Math.max(500, Math.abs(to - from) * 4.2);
    const t0 = performance.now();
    const move = (now) => {
      const p = dur ? Math.min(1, (now - t0) / dur) : 1;
      line.pos = from + (to - from) * ease(p);
      this.paint(li, p < 1 ? Math.sin(p * Math.PI) : 0);
      if (p < 1) { this.raf = requestAnimationFrame(move); return; }
      this.arrive(i, true);
      done?.();
    };
    this.raf = requestAnimationFrame(move);
  }

  /* Tren, estela y tramos encendidos de una línea; speed (0-1) alarga la estela. */
  paint(li, speed) {
    const line = this.lines[li], L = line.L, pos = line.pos, r = line.trail;
    const a = r.getPointAtLength(Math.max(0, pos - 1)), b = r.getPointAtLength(Math.min(L, pos + 1)), p = r.getPointAtLength(pos);
    line.train.setAttribute('opacity', 1);
    line.train.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`);
    line.lit.style.strokeDasharray = `${pos} ${L * 2}`;
    const tail = Math.min(pos, 8 + speed * 60);
    line.trail.style.strokeDasharray = `${tail} ${L * 2}`;
    line.trail.style.strokeDashoffset = -(pos - tail);
    line.trail.style.opacity = speed > 0 ? 0.25 + speed * 0.7 : 0;
    this.jobs.forEach((job, k) => { if (job.line === li) this.stopEls[k].classList.toggle('is-passed', pos >= job.at - 1); });
  }

  arrive(i, animate) {
    this.cur = i;
    const job = this.jobs[i];
    const t = TEXT[this.lang];
    this.stopEls.forEach((g, k) => {
      g.classList.toggle('is-on', k === i);
      g.classList.remove('is-arrive');
      if (k === i && animate) { void g.getBBox(); g.classList.add('is-arrive'); }
    });
    this.buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    this.board(t.station, job, animate);

    const c = this.card;
    c.style.setProperty('--c', job.color);
    c.classList.toggle('is-swap', animate);
    const co = h('p', 'metro-co');
    // Distintivo: E1, E2… en la línea principal; en las demás, su código de línea.
    const badge = job.side ? this.lines[job.line].code : `E${this.lines[0].jobs.indexOf(i) + 1}`;
    co.append(h('span', 'metro-badge', badge), `${job.company} · ${job.place.toUpperCase()}`);
    if (job.now) co.append(h('span', 'metro-live', t.now));
    const role = h('h3', 'metro-role', job.role);
    const when = h('p', 'metro-when', `${job.dates} · ${job.what}`);
    // Duración: una raya del color de la parada (igual de larga en todos) y el texto.
    const dur = h('p', 'metro-dur');
    const bar = h('span', 'metro-bar');
    bar.setAttribute('aria-hidden', 'true');
    dur.append(bar, h('b', '', job.duration.toUpperCase()));
    const list = h('ul', 'metro-bullets');
    job.bullets.forEach((text, k) => { const li = h('li', '', text); li.style.animationDelay = `${0.25 + k * 0.08}s`; list.append(li); });
    const tags = h('ul', 'metro-tags');
    job.tags.forEach((text, k) => { const li = h('li', '', text); li.style.animationDelay = `${0.65 + k * 0.05}s`; tags.append(li); });
    c.replaceChildren(co, role, when, dur, list, tags);
    if (animate) this.scramble(role, job.role, 700);
  }

  board(label, job, animate = true) {
    this.bLabel.textContent = label;
    const line = this.lines[job.line];
    this.bLine.textContent = line.code;
    this.bLine.classList.toggle('is-side', Boolean(job.side));
    if (animate) this.scramble(this.bName, job.company, 450);
    else this.bName.textContent = job.company;
  }

  /* Letras al azar que se van fijando de izquierda a derecha. */
  scramble(el, text, ms) {
    if (this.calm) { el.textContent = text; return; }
    const t0 = performance.now();
    el._scramble = t0;
    const frame = (now) => {
      if (el._scramble !== t0 || this.stopped) return;
      const p = Math.min(1, (now - t0) / ms);
      const n = Math.floor(p * text.length);
      let out = text.slice(0, n);
      for (let k = n; k < text.length; k++) out += text[k] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      el.textContent = out;
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  stop() {
    this.stopped = true;
    this.touring = false;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
  }
}
