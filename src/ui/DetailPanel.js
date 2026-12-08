/* Panel de detalle: muestra un clon de la sección abierta y se cierra con un gesto de scroll
   (si el contenido no cabe, primero se desplaza y cierra al llegar al extremo). */
const LIMIT = 30;   // basta un gesto de rueda o un arrastre corto en el extremo del contenido para cerrar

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
    this.introToken = 0;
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
    this.el.classList.toggle('is-intro', this.section.id === 'sobre-mi');
    if (this.section.id === 'sobre-mi') this.body.prepend(this.presentation());
  }

  /* «Sobre mí» es una ficha de identidad: foto nítida con marco técnico, datos en filas y la
     descripción escrita a máquina. Todo sale del documento, así que se traduce con el resto. */
  presentation() {
    const hero = document.getElementById('inicio');
    const h = (tag, cls, text) => {
      const el = document.createElement(tag);
      el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const card = h('header', 'idcard');

    const frame = h('div', 'idcard-photo');
    const photo = hero.querySelector('.avatar img');
    if (photo) {
      const img = photo.cloneNode();
      img.removeAttribute('onerror');
      img.alt = '';
      frame.append(img);
    }
    frame.append(h('i', 'idcard-scan'), h('i', 'idcard-ring'), h('i', 'idcard-arc'));
    for (const c of ['tl', 'tr', 'bl', 'br']) frame.append(h('i', `idcard-corner ${c}`));
    // Etiqueta con la hora de Madrid en vivo.
    const tag = h('span', 'idcard-tag', 'ID // 01 · MAD ');
    this.clock = h('b', '', '');
    tag.append(this.clock);
    frame.append(tag);
    card.append(frame);

    const data = h('div', 'idcard-data');
    data.append(h('p', 'idcard-kicker', hero.querySelector('.status')?.textContent));
    data.append(h('h2', 'idcard-name', hero.querySelector('#hero-title .name')?.textContent));
    const rows = h('dl', 'idcard-rows');
    this.section.querySelectorAll('.facts li').forEach((li) => {
      const [label, value] = li.children;
      const row = h('div', 'idcard-row');
      row.style.setProperty('--i', rows.children.length);
      row.append(h('dt', '', label.textContent), h('dd', '', value.textContent));
      rows.append(row);
    });
    data.append(rows);
    card.append(data);

    // Tecnologías de la sección Skills, en una cinta que se desplaza sin fin.
    this.techs = [...new Set([...document.querySelectorAll('#skills .card:not(.soft) .tags li')].map((li) => li.textContent.trim()))];
    const ticker = h('div', 'idcard-ticker');
    const track = h('div', 'idcard-track');
    for (let pass = 0; pass < 2; pass++) for (const name of this.techs) track.append(h('span', '', name));
    ticker.setAttribute('aria-hidden', 'true');
    ticker.append(track);

    const lead = h('p', 'idcard-lead');
    this.highlight(lead, hero.querySelector('.hero-text')?.textContent ?? '');
    const wrap = document.createDocumentFragment();
    wrap.append(card, lead, ticker);
    return wrap;
  }

  /* Escribe el texto en el párrafo resaltando las tecnologías que menciona. */
  highlight(lead, text) {
    lead.dataset.text = text;
    // «Claude (Anthropic)» cuenta como «Claude».
    const names = [...new Set((this.techs ?? []).map((n) => n.split(' (')[0]))].filter((n) => n.length > 2).sort((a, b) => b.length - a.length);
    const esc = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = names.length ? new RegExp(`(${names.map(esc).join('|')})`, 'g') : null;
    lead.textContent = '';
    let k = 0;
    for (const part of re ? text.split(re) : [text]) {
      if (re && names.includes(part)) {
        const kw = document.createElement('span');
        kw.className = 'kw';
        kw.style.setProperty('--k', k++);
        kw.textContent = part;
        lead.append(kw);
      } else {
        lead.append(part);
      }
    }
  }

  tick() {
    if (!this.clock) return;
    this.clock.textContent = new Intl.DateTimeFormat('es-ES', {
      timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).format(new Date());
  }

  /* Entrada de la ficha: los valores se descifran fila a fila y la descripción se teclea. */
  animateIntro() {
    const token = ++this.introToken;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const GLYPHS = '░▒▓<>/\\|_#01';
    this.body.querySelectorAll('.idcard-row dd, .idcard-name').forEach((el, k) => {
      const final = el.textContent;
      const start = performance.now() + 250 + k * 90;
      el.textContent = '';
      const step = (now) => {
        if (token !== this.introToken) return;
        const t = (now - start) / 620;
        if (t < 0) { requestAnimationFrame(step); return; }
        const shown = Math.floor(Math.min(t, 1) * final.length);
        let out = final.slice(0, shown);
        for (let i = shown; i < final.length; i++) out += final[i] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        el.textContent = out;
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    const lead = this.body.querySelector('.idcard-lead');
    if (!lead) return;
    const text = lead.dataset.text;
    const begin = performance.now() + 900;
    lead.textContent = '';
    lead.classList.add('is-typing');
    const type = (now) => {
      if (token !== this.introToken) return;
      const n = Math.max(0, Math.floor((now - begin) / 16));
      lead.textContent = text.slice(0, n);
      if (n < text.length) { requestAnimationFrame(type); return; }
      // Al terminar de teclear, las tecnologías se iluminan una a una.
      lead.classList.remove('is-typing');
      this.highlight(lead, text);
    };
    requestAnimationFrame(type);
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
    // El foco pasa al contenido (no al botón de cerrar, que solo aparece al tabular).
    this.scroller.focus({ preventScroll: true });
    if (section.id === 'sobre-mi') this.animateIntro();
    clearInterval(this.clockTimer);
    this.tick();
    this.clockTimer = setInterval(() => this.tick(), 1000);
  }

  /* Al cambiar de idioma se vuelve a clonar la sección, ya traducida. */
  refresh() {
    if (!this.isOpen) return;
    this.introToken++;   // corta la animación en curso: el texto nuevo aparece ya completo
    this.fill();
    this.tick();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.introToken++;
    clearInterval(this.clockTimer);
    clearTimeout(this.decay);
    this.el.classList.remove('is-open');
    this.hideTimer = setTimeout(() => { this.el.hidden = true; }, 600);
  }
}
