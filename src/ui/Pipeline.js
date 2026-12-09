/* «Formación» como una ejecución de GitHub Actions dentro de la tarjeta. Cada curso es un job; los
   jobs se agrupan en tres fases (data-stage: grado medio, grado superior y especialización) y se
   ejecutan por orden de fecha. Izquierda: título y grafo de jobs con sus cables. Derecha: la
   ventana de la ejecución con su estado, el año que avanza, el log del job en curso y los
   artefactos (un título por job). Al terminar, cada job o artefacto se puede pulsar para ver su
   log. Todo sale del HTML de la sección, así que se traduce con el resto. */

const SVG = 'http://www.w3.org/2000/svg';
const TEXT = {
  es: {
    stages: ['grado medio', 'grado superior', 'especialización'],
    queued: 'En cola', running: 'En curso', success: 'Completado',
    status: 'Estado', year: 'Año', jobs: 'Jobs', duration: 'Duración',
    years: (n) => (n === 1 ? '1 año' : `${n} años`),
    commit: 'feat: formación completa', push: 'push a',
    waiting: 'Esperando runner…', artifacts: 'Artefactos', prefix: 'titulo-',
    keys: ['título', 'centro', 'periodo'], hint: 'Pulsa un job para ver su log',
  },
  en: {
    stages: ['intermediate VET', 'higher VET', 'specialisation'],
    queued: 'Queued', running: 'In progress', success: 'Success',
    status: 'Status', year: 'Year', jobs: 'Jobs', duration: 'Duration',
    years: (n) => (n === 1 ? '1 year' : `${n} years`),
    commit: 'feat: complete education', push: 'push to',
    waiting: 'Waiting for a runner…', artifacts: 'Artifacts', prefix: 'diploma-',
    keys: ['title', 'school', 'period'], hint: 'Click a job to see its log',
  },
};

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

export class Pipeline {
  constructor(section, meta, lang) {
    this.lang = lang === 'en' ? 'en' : 'es';
    this.t = TEXT[this.lang];
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.token = 0;
    this.done = false;
    this.cur = -1;
    this.lit = 0;       // tramos de cable encendidos (jobs terminados)
    this.flows = [];
    // En orden cronológico, que es el orden en que corren los jobs.
    this.items = [...section.querySelectorAll('.edu > li')].map((li, k) => {
      const when = li.querySelector('.job-date').textContent.trim();
      const [from, to = from] = when.match(/\d{4}/g).map(Number);
      return {
        k, id: li.dataset.id, short: li.dataset.short, stage: Number(li.dataset.stage) - 1, cmd: li.dataset.cmd,
        title: li.querySelector('h3').textContent, school: li.querySelector('p').textContent, when, from, to,
      };
    }).sort((a, b) => a.from - b.from || a.to - b.to || b.k - a.k);
    this.first = this.items[0]?.from ?? 0;
    this.el = this.build(section, meta);
  }

  build(section, meta) {
    const t = this.t;
    const wrap = h('div', 'ci');
    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', meta), h('h2', 'contact-title', section.querySelector('.section-title').textContent),
      h('p', 'contact-lead', section.querySelector('.section-lead').textContent));

    // Grafo: una columna por fase y, debajo de los jobs, los cables (SVG del tamaño del grafo).
    const board = (this.board = h('div', 'ci-board'));
    this.wires = document.createElementNS(SVG, 'svg');
    this.wires.setAttribute('class', 'ci-wires');
    this.wires.setAttribute('aria-hidden', 'true');
    board.append(this.wires);
    const cols = t.stages.map((name) => {
      const col = h('div', 'ci-col');
      col.append(h('p', 'ci-stage', name));
      board.append(col);
      return col;
    });
    this.jobs = this.items.map((it, i) => {
      const b = h('button', 'ci-job');
      b.type = 'button';
      b.setAttribute('aria-label', `${it.title} · ${it.school} · ${it.when}`);
      const name = h('span', 'ci-job-name', it.short);
      name.append(h('small', null, it.from === it.to ? String(it.from) : `${it.from}–${String(it.to).slice(2)}`));
      b.append(h('span', 'ci-ic'), name);
      b.addEventListener('click', () => this.pick(i));
      cols[Math.min(cols.length - 1, Math.max(0, it.stage || 0))].append(b);
      return b;
    });
    this.hint = h('p', 'ci-hint', t.hint);
    board.append(this.hint);

    // Ventana de la ejecución.
    const run = h('div', 'ci-run');
    const top = h('div', 'ci-run-head');
    this.stIc = h('span', 'ci-ic is-big');
    const title = h('p', 'ci-run-title', t.commit);
    const sub = h('small');
    sub.append(`education.yml · ${t.push} `, h('span', 'ci-ok', 'main'), ' · ', h('span', 'ci-hash', 'e81d0b4'));
    title.append(' ', h('span', 'ci-dim', '#8'), sub);
    top.append(this.stIc, title);

    const stats = h('div', 'ci-stats');
    const stat = (label, value) => { const d = h('div'); const b = h('b', null, value); d.append(label, b); stats.append(d); return b; };
    this.sStatus = stat(t.status, t.queued);
    this.sYear = stat(t.year, '—');
    this.sJobs = stat(t.jobs, `0 / ${this.items.length}`);
    this.sDur = stat(t.duration, t.years(0));

    const log = h('div', 'ci-log');
    const logHead = h('p', 'ci-log-head');
    this.logName = h('b', null, t.waiting);
    this.logWhen = h('span');
    logHead.append(this.logName, this.logWhen);
    this.logBody = h('div', 'ci-log-body');
    log.append(logHead, this.logBody);

    this.arts = h('div', 'ci-arts');
    this.arts.append(h('span', 'ci-arts-label', t.artifacts));
    run.append(top, stats, log, this.arts);

    wrap.append(head, board, run);
    return wrap;
  }

  steps(it) {
    const t = this.t;
    return [
      { name: 'Set up job', du: '0s' },
      { name: `Checkout ${it.school}`, du: '0s' },
      { name: `Run ${it.cmd}`, du: it.when.replace(/\s/g, ''), out: [[t.keys[0], it.title], [t.keys[1], it.school], [t.keys[2], it.when]], main: true },
      { name: `Upload artifact ${t.prefix}${it.id}`, du: '0s' },
    ];
  }

  mount(intro) {
    this.ro = new ResizeObserver(() => this.drawWires());
    this.ro.observe(this.board);
    this.drawWires();
    if (!intro || this.calm) { this.finish(); return; }
    this.play(++this.token);
  }

  /* Cables entre jobs consecutivos. Se mide con offsetLeft/Top (sin transformaciones), así no
     les afecta la animación de entrada del panel. Al montar el panel aún está oculto: los dibuja
     el ResizeObserver en cuanto el grafo tiene tamaño. */
  drawWires() {
    const W = this.board.clientWidth, H = this.board.clientHeight;
    if (!W) return;
    this.wires.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const box = (b) => {
      const x = b.parentElement.offsetLeft + b.offsetLeft, y = b.parentElement.offsetTop + b.offsetTop;
      return { l: x, r: x + b.offsetWidth, t: y, b: y + b.offsetHeight, cx: x + b.offsetWidth / 2, cy: y + b.offsetHeight / 2 };
    };
    this.wires.replaceChildren();
    this.flows = this.jobs.slice(1).map((job, k) => {
      const A = box(this.jobs[k]), B = box(job);
      let d;
      if (Math.abs(A.cx - B.cx) < 4) d = `M${A.cx} ${A.b} L${B.cx} ${B.t}`;
      else { const m = (A.r + B.l) / 2; d = `M${A.r} ${A.cy} C${m} ${A.cy} ${m} ${B.cy} ${B.l} ${B.cy}`; }
      const base = document.createElementNS(SVG, 'path');
      base.setAttribute('d', d);
      const flow = base.cloneNode();
      flow.setAttribute('class', 'ci-flow' + (k < this.lit ? ' is-on' : ''));
      flow.setAttribute('pathLength', '1');
      this.wires.append(base, flow);
      return flow;
    });
  }

  setStatus(state) {
    this.stIc.className = `ci-ic is-big${state === 'queued' ? '' : ` is-${state}`}`;
    this.sStatus.parentElement.className = `is-${state}`;
    this.sStatus.textContent = state === 'success' ? `✓ ${this.t.success}` : this.t[state];
  }

  header(it) { this.logName.textContent = `${it.short} · ${it.school}`; this.logWhen.textContent = it.when; }

  stepRow(s, state) {
    const r = h('p', `ci-step is-${state}`);
    r.append(h('span', 'ci-ic'), h('span', 'ci-step-name', s.name), h('span', 'ci-step-du', state === 'ok' ? s.du : ''));
    this.logBody.append(r);
    return r;
  }

  outRows(s) {
    for (const [k, v] of s.out ?? []) {
      const o = h('p', 'ci-out');
      o.append(h('span', 'ci-out-k', k), h('span', 'ci-out-v', v));
      this.logBody.append(o);
    }
  }

  complete(i) {
    const it = this.items[i];
    this.jobs[i].classList.remove('is-run');
    this.jobs[i].classList.add('is-ok');
    this.lit = i + 1;
    this.flows[i]?.classList.add('is-on');
    this.sJobs.textContent = `${i + 1} / ${this.items.length}`;
    this.sDur.textContent = this.t.years(it.to - this.first);
    this.sYear.textContent = it.to;
    const a = h('button', 'ci-art', `${this.t.prefix}${it.id}`);
    a.type = 'button';
    a.addEventListener('click', () => this.pick(i));
    this.arts.append(a);
  }

  async play(token) {
    const alive = () => token === this.token;
    const wait = (ms) => new Promise((r) => { this.timer = setTimeout(r, ms); });
    await wait(900);   // tras la zambullida de la tarjeta
    if (!alive()) return;
    this.setStatus('running');
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      this.jobs[i].classList.add('is-run');
      this.header(it);
      this.logBody.replaceChildren();
      this.sYear.textContent = it.from;
      for (const s of this.steps(it)) {
        const r = this.stepRow(s, 'run');
        if (s.main) {   // el paso largo: el año avanza mientras corre
          const ms = 500 + (it.to - it.from + 1) * 380;
          const t0 = performance.now();
          while (performance.now() - t0 < ms) {
            await wait(80);
            if (!alive()) return;
            this.sYear.textContent = Math.floor(it.from + (it.to - it.from) * Math.min(1, (performance.now() - t0) / ms));
          }
        } else {
          await wait(200);
          if (!alive()) return;
        }
        r.className = 'ci-step is-ok';
        r.lastChild.textContent = s.du;
        if (s.out) { this.outRows(s); await wait(260); if (!alive()) return; }
      }
      this.complete(i);
      await wait(380);
      if (!alive()) return;
    }
    this.end();
  }

  /* Estado final sin animación: al abrir sin intro, con movimiento reducido o si se salta la ejecución. */
  finish() {
    this.token++;
    clearTimeout(this.timer);
    this.arts.querySelectorAll('.ci-art').forEach((a) => a.remove());
    this.jobs.forEach((j) => j.classList.remove('is-run', 'is-ok'));
    this.items.forEach((_, i) => this.complete(i));
    this.end();
  }

  end() {
    this.done = true;
    this.setStatus('success');
    this.el.classList.add('is-done');
    this.select(this.items.length - 1);
  }

  select(i) {
    this.cur = i;
    this.jobs.forEach((j, k) => j.classList.toggle('is-sel', k === i));
    this.arts.querySelectorAll('.ci-art').forEach((a, k) => a.classList.toggle('is-sel', k === i));
    this.header(this.items[i]);
    this.logBody.replaceChildren();
    for (const s of this.steps(this.items[i])) { this.stepRow(s, 'ok'); this.outRows(s); }
    this.logBody.classList.remove('is-swap');
    void this.logBody.offsetWidth;
    this.logBody.classList.add('is-swap');
  }

  /* Pulsar un job durante la ejecución la completa de golpe. */
  pick(i) {
    if (!this.done) this.finish();
    this.select(i);
  }

  step(dir) {
    if (!this.done) { this.finish(); return; }
    const n = Math.max(0, Math.min(this.items.length - 1, this.cur + dir));
    if (n !== this.cur) this.select(n);
  }

  stop() {
    this.token++;
    clearTimeout(this.timer);
    this.ro?.disconnect();
  }
}
