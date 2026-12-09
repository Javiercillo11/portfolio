import { skillIcons, iconMarkup } from '../content/skillIcons.js';

/* «Sobre mí», bajo la ficha: un Dockerfile que cuenta cómo trabajo, como la receta de una imagen.
   No repite los datos de la ficha (ubicación, experiencia, enfoque…): añade lo que no está arriba.
   Al abrir la ficha, las líneas se escriben una tras otra. */

const FILE = {
  es: [
    [['c', '# syntax=javier/sobre-mi:v4']],
    [['k', 'FROM'], ['', ' '], ['v', 'curiosidad:latest']],
    [['k', 'WORKDIR'], ['', ' '], ['v', '/proyectos']],
    [['k', 'COPY'], ['', ' '], ['v', 'idea/ ./'], ['', '  '], ['c', '# y la llevo hasta producción, sin pasar el testigo']],
    [['k', 'RUN'], ['', ' '], ['v', 'tests --e2e && auditoria-de-seguridad --antes-de-cada-release']],
    [['k', 'RUN'], ['', ' '], ['v', 'agentes-ia --skills --workflows --optimizar-tokens']],
    [['k', 'ENV'], ['', ' '], ['p', 'METODO='], ['s', '"scrum · entregas pequeñas y frecuentes"']],
    [['k', 'ENV'], ['', ' '], ['p', 'EN_MIS_RATOS='], ['s', '"cLoak Studios, mi propio estudio"']],
    [['k', 'HEALTHCHECK'], ['', ' '], ['p', '--interval=90m'], ['', ' '], ['v', 'CMD decidir --bajo-presion'], ['', '  '], ['c', '# árbitro RFEF']],
    [['k', 'EXPOSE'], ['', ' '], ['v', '443'], ['', '  '], ['c', '# siempre seguro']],
    [['k', 'CMD'], ['', ' '], ['s', '["entregar", "--y-mantener-en-produccion"]']],
  ],
  en: [
    [['c', '# syntax=javier/about-me:v4']],
    [['k', 'FROM'], ['', ' '], ['v', 'curiosity:latest']],
    [['k', 'WORKDIR'], ['', ' '], ['v', '/projects']],
    [['k', 'COPY'], ['', ' '], ['v', 'idea/ ./'], ['', '  '], ['c', '# and I take it all the way to production']],
    [['k', 'RUN'], ['', ' '], ['v', 'tests --e2e && security-audit --before-every-release']],
    [['k', 'RUN'], ['', ' '], ['v', 'ai-agents --skills --workflows --optimise-tokens']],
    [['k', 'ENV'], ['', ' '], ['p', 'METHOD='], ['s', '"scrum · small, frequent releases"']],
    [['k', 'ENV'], ['', ' '], ['p', 'ON_THE_SIDE='], ['s', '"cLoak Studios, my own studio"']],
    [['k', 'HEALTHCHECK'], ['', ' '], ['p', '--interval=90m'], ['', ' '], ['v', 'CMD decide --under-pressure'], ['', '  '], ['c', '# football referee']],
    [['k', 'EXPOSE'], ['', ' '], ['v', '443'], ['', '  '], ['c', '# always secure']],
    [['k', 'CMD'], ['', ' '], ['s', '["ship", "--and-keep-it-running"]']],
  ],
};

const UI = {
  es: {
    hint: 'Enter', hintLabel: 'Ejecutar el comando',
    build: 'docker build -t javier/sobre-mi .',
    run: 'docker run --rm javier/sobre-mi',
    back: 'cat Dockerfile',
    building: 'Building', finished: 'FINISHED',
    load: '[internal] load build definition from Dockerfile',
    export: 'exporting to image', naming: 'naming to docker.io/javier/sobre-mi:latest',
    hello: [['s', 'Imagen construida, testeada y lista para producción.'], ['b', '¡Hola! Soy Javier 👋']],
    story: (n) => `${n} años construyendo software de punta a punta, de la idea hasta su paso a producción.`,
  },
  en: {
    hint: 'Enter', hintLabel: 'Run the command',
    build: 'docker build -t javier/about-me .',
    run: 'docker run --rm javier/about-me',
    back: 'cat Dockerfile',
    building: 'Building', finished: 'FINISHED',
    load: '[internal] load build definition from Dockerfile',
    export: 'exporting to image', naming: 'naming to docker.io/javier/about-me:latest',
    hello: [['s', 'Image built, tested and ready for production.'], ['b', 'Hi! I’m Javier 👋']],
    story: (n) => `${n} years building software end to end, from the idea all the way to production.`,
  },
};

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const PROMPT = [['u', '➜ '], ['w', '~/javier '], ['d', '$ ']];
const STEPS = new Set(['FROM', 'WORKDIR', 'COPY', 'RUN']);   // las instrucciones que BuildKit muestra como pasos
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* Terminal interactiva: muestra el Dockerfile y, al pulsar Enter (o el botón), ejecuta el comando
   del prompt: docker build → docker run → cat Dockerfile, y vuelta a empezar. */
export class AboutTerminal {
  constructor(lang) {
    const k = lang === 'en' ? 'en' : 'es';
    this.lines = FILE[k];
    this.ui = UI[k];
    this.token = 0;
    this.stage = 'file';   // file → built → ran → file
    this.busy = false;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.el = this.build();
    this.showFile(false);
  }

  build() {
    const win = el('figure', 'aterm');
    const bar = el('figcaption', 'aterm-bar');
    const dots = el('span', 'aterm-dots');
    dots.setAttribute('aria-hidden', 'true');
    dots.append(el('i'), el('i'), el('i'));
    // Nombre del fichero con el logo de Docker en su azul.
    const file = el('span', 'aterm-file');
    const icon = el('span', 'aterm-icon');
    icon.setAttribute('aria-hidden', 'true');
    if (skillIcons.docker) icon.innerHTML = `<svg viewBox="0 0 24 24">${iconMarkup(skillIcons.docker)}</svg>`;
    this.title = el('span', '', 'Dockerfile');
    file.append(icon, this.title);
    bar.append(dots, file);
    this.screen = el('div', 'aterm-screen');
    this.screen.setAttribute('aria-live', 'polite');
    win.append(bar, this.screen);
    return win;
  }

  row(parts, numbered) {
    const r = el('div', 'aterm-line');
    if (numbered != null) {
      const n = el('span', 'aterm-n', String(numbered));
      n.setAttribute('aria-hidden', 'true');
      r.append(n);
    }
    for (const [cls, text] of parts) r.append(cls ? el('span', `aterm-${cls}`, text) : document.createTextNode(text));
    return r;
  }

  add(parts, numbered) {
    const r = this.row(parts, numbered);
    this.screen.append(r);
    this.screen.scrollTop = this.screen.scrollHeight;
    return r;
  }

  /* Prompt con el siguiente comando ya escrito, el cursor y el botón «Enter». */
  prompt(cmd) {
    const r = this.add([...PROMPT, ['v', cmd]]);
    r.classList.add('is-prompt');
    const caret = el('span', 'aterm-caret');
    caret.setAttribute('aria-hidden', 'true');
    const key = el('button', 'aterm-key', `↵ ${this.ui.hint}`);
    key.type = 'button';
    key.setAttribute('aria-label', `${this.ui.hintLabel}: ${cmd}`);
    key.addEventListener('click', () => this.enter());
    r.append(caret, key);
  }

  /* Escribe las líneas del Dockerfile una tras otra y deja preparado el docker build. */
  async showFile(animate) {
    const token = ++this.token;
    this.stage = 'file';
    this.title.textContent = 'Dockerfile';
    this.screen.replaceChildren();
    const slow = animate && !this.calm;
    if (slow) await wait(500);
    for (let i = 0; i < this.lines.length; i++) {
      if (token !== this.token) return;
      this.add(this.lines[i], i + 1);
      if (slow) await wait(90);
    }
    if (slow) await wait(250);
    if (token === this.token) this.prompt(this.ui.build);
  }

  async runBuild() {
    const token = this.token;
    const u = this.ui;
    this.title.textContent = u.build;
    this.screen.replaceChildren();
    this.add([...PROMPT, ['v', u.build]]);
    const steps = this.lines
      .map((parts) => parts.filter(([cls]) => cls).map(([, t]) => t))
      .filter((t) => STEPS.has(t[0]))
      .map((t) => `${t[0]} ${t.slice(1).filter((x) => !x.startsWith('#')).join(' ')}`.trim());
    const total = steps.length + 2;
    const head = this.add([['b', ''], ['d', '']]);
    let elapsed = 0;
    const setHead = (done, fin) => {
      head.children[0].textContent = `[+] ${u.building} ${elapsed.toFixed(1)}s (${done}/${total}) `;
      head.children[1].textContent = fin ? u.finished : '';
    };
    setHead(0);
    // Cada paso: aparece «en curso» con su contador y se cierra con su tiempo.
    const step = async (label, secs) => {
      const r = this.add([['a', ' => '], ['v', label], ['d', '']]);
      const time = r.children[2];
      r.classList.add('is-running');
      const ms = this.calm ? 0 : Math.max(120, secs * 520);
      const t0 = performance.now();
      while (performance.now() - t0 < ms) {
        if (token !== this.token) return false;
        time.textContent = `  ${((performance.now() - t0) / 520).toFixed(1)}s`;
        await wait(60);
      }
      r.classList.remove('is-running');
      time.textContent = `  ${secs.toFixed(1)}s`;
      elapsed += secs;
      return true;
    };
    let done = 0;
    const plan = [[u.load, 0.1], ...steps.map((st, i) => [`[${i + 1}/${steps.length}] ${st.length > 58 ? `${st.slice(0, 57)}…` : st}`, [0.4, 0.1, 0.2, 1.3, 0.9][i] ?? 0.5]), [u.export, 0.3]];
    for (const [label, secs] of plan) {
      if (!(await step(label, secs))) return;
      setHead(++done);
    }
    this.add([['a', ' => => '], ['d', u.naming]]);
    setHead(done, true);
    if (!this.calm) await wait(300);
    if (token !== this.token) return;
    this.stage = 'built';
    this.prompt(u.run);
  }

  async runImage() {
    const token = this.token;
    const u = this.ui;
    this.title.textContent = u.run;
    // Pantalla limpia: de la build solo queda su resumen.
    const summary = this.screen.children[1]?.cloneNode(true);
    this.screen.replaceChildren();
    if (summary) this.screen.append(summary);
    this.add([...PROMPT, ['v', u.run]]);
    // Primero el resultado de la imagen (en verde) y debajo el saludo, en blanco.
    for (const line of u.hello) {
      if (!this.calm) await wait(260);
      if (token !== this.token) return;
      this.add([line]);
    }
    if (!this.calm) await wait(260);
    if (token !== this.token) return;
    // Los años salen de la ficha (data-exp-total), que se recalcula sola con el tiempo.
    const years = document.querySelector('#sobre-mi [data-exp-total]')?.textContent.match(/\+\d+|\d+\+/)?.[0] ?? '+4';
    this.add([['v', u.story(years)]]);
    this.add([['', ' ']]);
    this.stage = 'ran';
    this.prompt(u.back);
  }

  /* Enter: ejecuta el comando que espera en el prompt. */
  async enter() {
    if (this.busy || !this.screen.querySelector('.is-prompt')) return;
    this.busy = true;
    try {
      if (this.stage === 'file') { this.screen.querySelector('.is-prompt')?.remove(); await this.runBuild(); }
      else if (this.stage === 'built') await this.runImage();
      else await this.showFile(true);
    } finally {
      this.busy = false;
    }
  }

  /* Al abrir la ficha: el Dockerfile se vuelve a escribir. */
  play() { this.busy = false; this.showFile(true); }

  stop() { this.token++; this.busy = false; }
}
