import { skillIcons, iconMarkup, drawIcon } from '../content/skillIcons.js';
import { currentLang, t } from '../i18n.js';
import { Metro } from './Metro.js';
import { Pipeline } from './Pipeline.js';
import { Prism } from './Prism.js';

/* Color de cada área de Skills, en el orden del documento. */
const AREA_COLORS = ['#55dfff', '#6fb4ff', '#b88cff', '#2fd08a', '#f0a44a', '#ff7fb0'];
const HIVE_COLUMNS = [2, 3, 4, 5, 4, 3, 2];   // 23 celdas en un panal apaisado
const CLOUD = 3400;      // partículas del logo de Skills
const CLOUD_RES = 110;   // lado del lienzo donde se muestrea cada icono
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/_#';   // descifrado del título de cLoak Studios

/* Máscara de borde «de nube» para el vídeo y la foto de cLoak Studios: una elipse cuyo contorno se rompe con ruido,
   así la imagen se deshace en jirones hacia la tarjeta en lugar de mostrar un rectángulo. Se genera una vez. */
let cloudMaskUrl = null;
function cloudMask() {
  if (cloudMaskUrl) return cloudMaskUrl;
  const W = 320, H = 180;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = g.createImageData(W, H);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), cc = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * noise(x, y); x *= 2.03; y *= 2.03; a *= 0.5; } return s; };
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x / W - 0.5) * 2, ny = (y / H - 0.5) * 2;
      // superelipse: casi llena el encuadre en el centro de cada lado y se recoge en las esquinas
      const d = (Math.abs(nx) ** 4 + Math.abs(ny) ** 4) ** (1 / 4);
      const edge = 1.0 + (fbm(x / 26, y / 26) - 0.5) * 0.26;
      const a = 1 - smooth(edge - 0.2, edge, d);
      const i = (y * W + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  cloudMaskUrl = c.toDataURL('image/png');
  return cloudMaskUrl;
}

/* Panel de detalle: muestra un clon de la sección abierta y se cierra con un gesto de scroll
   (si el contenido no cabe, primero se desplaza y cierra al llegar al extremo). */
const LIMIT = 30;   // basta un gesto de rueda o un arrastre corto en el extremo del contenido para cerrar

export class DetailPanel {
  constructor({ onClose, onContact, onSkill }) {
    this.onContact = onContact;
    this.onSkill = onSkill;
    this.mouse = { x: -999, y: -999 };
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
    addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') onClose();
      else if (this.cloakPhases && e.key === 'ArrowLeft') this.cloakStep(-1);
      else if (this.cloakPhases && e.key === 'ArrowRight') this.cloakStep(1);
      else if (this.links && e.key === 'ArrowLeft') this.stepContact(-1);
      else if (this.links && e.key === 'ArrowRight') this.stepContact(1);
      else if (this.metro && (e.key === 'ArrowLeft' || e.key === 'ArrowDown')) this.metro.step(-1);
      else if (this.metro && (e.key === 'ArrowRight' || e.key === 'ArrowUp')) this.metro.step(1);
      else if (this.prism && e.key === 'ArrowLeft') this.prism.step(-1);
      else if (this.prism && e.key === 'ArrowRight') this.prism.step(1);
      else if (this.pipeline && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) this.pipeline.step(-1);
      else if (this.pipeline && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) this.pipeline.step(1);
    });

    this.el.addEventListener('wheel', (e) => this.push(e.deltaY), { passive: true });
    this.el.addEventListener('pointermove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    this.el.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -999; });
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

  fill(intro = false) {
    this.links = null;
    this.metro?.stop();
    this.metro = null;
    this.pipeline?.stop();
    this.pipeline = null;
    if (this.prism) this.projIndex = this.prism.index;   // al cambiar de idioma se queda en el mismo proyecto
    this.prism?.stop();
    this.prism = null;
    this.reel?.pause();
    this.reel = null;
    cancelAnimationFrame(this.cloakRaf);
    this.cloakToken = (this.cloakToken ?? 0) + 1;
    this.cloakAlive = null;
    this.cloakModel?.dispose();
    this.cloakModel = null;
    this.cloakPhases = null;
    this.el.classList.toggle('is-exp', this.section.id === 'experiencia');
    this.el.classList.toggle('is-cloak', this.section.id === 'cloak-studios');
    this.el.classList.toggle('is-edu', this.section.id === 'formacion');
    this.el.classList.toggle('is-proj', this.section.id === 'proyectos');
    if (this.section.id === 'proyectos') {
      this.el.classList.remove('is-intro', 'is-skills', 'is-contact');
      this.cells = null;
      this.prism = new Prism(this.section, this.meta.textContent, currentLang(), this.projIndex ?? 0);
      this.body.replaceChildren(this.prism.el);
      this.prism.mount(intro);
      return;
    }
    if (this.section.id === 'formacion') {
      this.el.classList.remove('is-intro', 'is-skills', 'is-contact');
      this.cells = null;
      this.pipeline = new Pipeline(this.section, this.meta.textContent, currentLang());
      this.body.replaceChildren(this.pipeline.el);
      this.pipeline.mount(intro);
      return;
    }
    if (this.section.id === 'cloak-studios') {
      this.el.classList.remove('is-intro', 'is-skills', 'is-contact');
      this.cells = null;
      this.body.replaceChildren(this.cloak());
      return;
    }
    if (this.section.id === 'experiencia') {
      this.el.classList.remove('is-intro', 'is-skills', 'is-contact');
      this.cells = null;
      this.metro = new Metro(this.section, this.meta.textContent, currentLang());
      this.body.replaceChildren(this.metro.el);
      this.metro.mount(intro);
      return;
    }
    this.el.classList.toggle('is-contact', this.section.id === 'contacto');
    this.cells = null;
    this.el.classList.toggle('is-skills', this.section.id === 'skills');
    if (this.section.id === 'skills') {
      this.el.classList.remove('is-intro');
      this.body.replaceChildren(this.skills());
      this.setSkill(this.skillIndex ?? 0, 0);
      return;
    }
    if (this.section.id === 'contacto') {
      this.el.classList.remove('is-intro');
      this.body.replaceChildren(this.contact());
      this.setContact(this.contactIndex ?? 0, 0);
      return;
    }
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

  /* «Skills»: todo va dentro de la tarjeta, grande y centrada. A la izquierda, el título y un panal
     con el icono de cada tecnología, agrupadas por área; a la derecha, el icono activo en partículas.
     El cursor hace de lupa sobre el panal. */
  skills() {
    const h = (tag, cls, text) => {
      const el = document.createElement(tag);
      el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const sec = this.section;
    const wrap = h('div', 'skills');
    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', this.meta.textContent), h('h2', 'contact-title', sec.querySelector('.section-title').textContent),
      h('p', 'contact-lead', sec.querySelector('.section-lead').textContent));
    wrap.append(head);
    const hive = h('div', 'hive');
    this.hive = hive;
    const items = [];
    sec.querySelectorAll('.card:not(.soft)').forEach((card, area) => {
      card.querySelectorAll('.tags li[data-icon]').forEach((li) => {
        items.push({ name: li.textContent.trim(), icon: skillIcons[li.dataset.icon], area, areaName: card.querySelector('h3').textContent });
      });
    });
    // Posición de cada celda en el panal, por columnas: así cada área queda junta.
    const slots = [];
    HIVE_COLUMNS.forEach((n, col) => { for (let row = 0; row < n; row++) slots.push({ x: 1.5 * (col - 3), y: Math.sqrt(3) * (row - (n - 1) / 2) }); });
    this.cells = items.slice(0, slots.length).map((item, i) => {
      const b = h('button', 'hive-cell');
      b.type = 'button';
      b.style.setProperty('--c', AREA_COLORS[item.area % AREA_COLORS.length]);
      b.setAttribute('aria-label', `${item.name} · ${item.areaName}`);
      b.innerHTML = `<svg viewBox="-12 -12 24 24" aria-hidden="true"><polygon points="11.4,0 5.7,9.87 -5.7,9.87 -11.4,0 -5.7,-9.87 5.7,-9.87"/><g transform="translate(-5.6 -5.6) scale(.467)">${iconMarkup(item.icon)}</g></svg>`;
      const pick = () => { this.skillIdle = 0; this.setSkill(i, 1); };
      b.addEventListener('pointerenter', pick);
      b.addEventListener('focus', pick);
      hive.append(b);
      return { ...item, ...slots[i], el: b, s: 1, ox: 0, oy: 0 };
    });
    this.tip = h('span', 'hive-tip');
    this.tip.setAttribute('aria-hidden', 'true');
    hive.append(this.tip);
    wrap.append(hive);
    // Rótulo del icono de partículas.
    this.skillLabel = h('p', 'skills-label');
    this.skillLabel.setAttribute('aria-live', 'polite');
    this.sName = h('span', 'contact-name');
    this.sArea = h('span', 'skills-area');
    this.skillLabel.append(this.sName, this.sArea);
    // Logo de partículas en 2D: plano y con el color del área (en Contacto son volúmenes 3D).
    this.cloudCanvas = h('canvas', 'skills-cloud');
    this.cloudCanvas.setAttribute('aria-hidden', 'true');
    this.cloud ??= Array.from({ length: CLOUD }, () => ({ x: (Math.random() - 0.5) * 1.6, y: (Math.random() - 0.5) * 1.6, vx: 0, vy: 0, seed: Math.random() }));
    this.cloudTargets = new Map();
    wrap.append(this.cloudCanvas, this.skillLabel);
    return wrap;
  }

  setSkill(i, dir) {
    const cell = this.cells[i];
    const changed = i !== this.skillIndex;
    this.skillIndex = i;
    this.cells.forEach((c, k) => {
      c.el.classList.toggle('on', k === i);
      c.el.classList.toggle('same', c.area === cell.area);
    });
    this.sName.textContent = cell.name;
    this.sArea.textContent = cell.areaName;
    this.skillLabel.style.setProperty('--c', cell.el.style.getPropertyValue('--c'));
    this.tip.textContent = cell.name;
    if (changed || !dir) { this.cloudGoal = this.cloudTarget(cell); this.cloudColor = cell.el.style.getPropertyValue('--c'); this.cloudSince = dir ? 0 : 9; }
    if (dir && changed) {
      this.skillLabel.classList.remove('is-swap');
      void this.skillLabel.offsetWidth;
      this.skillLabel.classList.add('is-swap');
    }
    if (changed || !dir) this.onSkill?.(i, dir);
  }

  /* Puntos del logo: posiciones al azar dentro de la silueta del icono, en −0,5…0,5. */
  cloudTarget(cell) {
    if (this.cloudTargets.has(cell.icon)) return this.cloudTargets.get(cell.icon);
    const c = document.createElement('canvas');
    c.width = c.height = CLOUD_RES;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.translate(CLOUD_RES * 0.04, CLOUD_RES * 0.04);
    drawIcon(ctx, cell.icon, CLOUD_RES * 0.92);
    const data = ctx.getImageData(0, 0, CLOUD_RES, CLOUD_RES).data;
    const inside = [];
    for (let i = 0; i < CLOUD_RES * CLOUD_RES; i++) if (data[i * 4 + 3] > 100) inside.push(i);
    const pts = new Float32Array(CLOUD * 2);
    for (let i = 0; i < CLOUD; i++) {
      const p = inside[Math.floor(Math.random() * inside.length)] ?? 0;
      pts[i * 2] = ((p % CLOUD_RES) + Math.random()) / CLOUD_RES - 0.5;
      pts[i * 2 + 1] = (Math.floor(p / CLOUD_RES) + Math.random()) / CLOUD_RES - 0.5;
    }
    this.cloudTargets.set(cell.icon, pts);
    return pts;
  }

  /* Nube 2D: cada partícula va con un muelle a su punto del logo; al cambiar de icono un remolino
     las dispersa, y el ratón las aparta. */
  cloudFrame(t, dt, calm) {
    const canvas = this.cloudCanvas;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(rect.width * dpr)) { canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr); }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const size = rect.height * 0.56, cx = rect.width / 2, cy = rect.height * 0.43;
    const mx = (this.mouse.x - rect.left - cx) / size, my = (this.mouse.y - rect.top - cy) / size;
    this.cloudSince += dt;
    const since = this.cloudSince, burst = Math.max(0, 1 - since / 0.55), goal = this.cloudGoal;
    const px = Math.max(1.4, size / 190);
    for (let i = 0; i < CLOUD; i++) {
      const p = this.cloud[i];
      const tx = goal[i * 2], ty = goal[i * 2 + 1];
      if (calm) { p.x = tx; p.y = ty; p.vx = p.vy = 0; }
      else {
        const k = since > p.seed * 0.5 ? 26 : 0;
        let ax = (tx - p.x) * k, ay = (ty - p.y) * k;
        ax += (-p.y * 9 + Math.sin(p.seed * 50 + t * 5) * 3) * burst; ay += (p.x * 9 + Math.cos(p.seed * 70 + t * 4) * 3) * burst;
        const dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
        if (d2 < 0.03) { const f = (0.03 - d2) * 2200; ax += dx * f; ay += dy * f; }
        p.vx = (p.vx + ax * dt) * 0.88; p.vy = (p.vy + ay * dt) * 0.88;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      const r = px * (0.8 + p.seed * 1.1);
      ctx.globalAlpha = 0.5 + 0.5 * p.seed;
      // Las que van rápido se encienden en blanco.
      ctx.fillStyle = Math.hypot(p.vx, p.vy) > 0.4 ? '#eaf6ff' : this.cloudColor;
      ctx.fillRect(cx + p.x * size - r / 2, cy + p.y * size - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }

  /* Cada fotograma: lupa del cursor sobre el panal y, sin interacción, paso automático de celda. */
  hiveFrame(now) {
    if (!this.isOpen || !this.cells) return;
    this.hiveRaf = requestAnimationFrame((t) => this.hiveFrame(t));
    const dt = Math.min((now - (this.hiveLast ?? now)) / 1000, 0.05);
    this.hiveLast = now;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rect = this.hive.getBoundingClientRect();
    const R = rect.width / 11.6;
    this.hive.style.height = `${(R * 9.7).toFixed(1)}px`;
    const cx = rect.width / 2, cy = (R * 9.7) / 2;
    const mx = this.mouse.x - rect.left, my = this.mouse.y - rect.top;
    const over = mx > -R && my > -R && mx < rect.width + R && my < R * 10.7;
    this.hive.classList.toggle('is-over', over);
    this.skillIdle = (this.skillIdle ?? 0) + dt;
    if (!calm && !over && this.skillIdle > 3.4) { this.skillIdle = 0; this.setSkill((this.skillIndex + 1) % this.cells.length, 1); }
    const k = Math.min(1, dt * 12);
    for (const c of this.cells) {
      const bx = cx + c.x * R, by = cy + c.y * R;
      const dx = bx - mx, dy = by - my;
      const m = over && !calm ? Math.exp(-(dx * dx + dy * dy) / (2 * (R * 1.9) ** 2)) : 0;
      c.s += (1 + 0.42 * m - c.s) * k; c.ox += (dx * m * 0.3 - c.ox) * k; c.oy += (dy * m * 0.3 - c.oy) * k;
      const bob = calm ? 0 : Math.sin(now / 900 + c.x * 1.3 + c.y) * 1.5;
      c.el.style.width = c.el.style.height = `${(R * 2).toFixed(1)}px`;
      c.el.style.transform = `translate(${(bx + c.ox - R).toFixed(1)}px, ${(by + c.oy + bob - R).toFixed(1)}px) scale(${c.s.toFixed(3)})`;
      c.el.style.zIndex = Math.round(c.s * 100);
    }
    this.cloudFrame(now / 1000, dt, calm);
    const hot = this.cells[this.skillIndex];
    this.tip.style.transform = `translate(calc(${(cx + hot.x * R + hot.ox).toFixed(1)}px - 50%), ${(cy + hot.y * R + hot.oy + R * 0.92 * hot.s).toFixed(1)}px)`;
  }

  /* «cLoak Studios»: dentro de la tarjeta, la cabecera con la C arriba a la izquierda y, en el centro,
     cuatro fases que se cambian con flechas: el descenso en vídeo, así se hizo (modelo frente a resultado),
     el Cervino en 3D y el stack con las cifras. El título se descifra y el lema se revela bajo el ratón («beyond the visible»).
     Todo se clona de la sección, así que se traduce con el resto. */
  cloak() {
    const sec = this.section;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const h = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const wrap = h('div', 'cloak');
    const head = h('header', 'contact-head');
    const brand = sec.querySelector('.cloak-head').cloneNode(true);
    brand.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    const title = brand.querySelector('.section-title');
    title.className = 'contact-title';
    const name = title.textContent;
    title.setAttribute('aria-label', name);

    // Lema velado: el texto real queda tenue y borroso; la capa nítida solo asoma alrededor del puntero.
    const tag = brand.querySelector('.cloak-tagline');
    const motto = tag.textContent;
    tag.classList.add('veil');
    tag.replaceChildren(h('span', 'veil-base', motto), h('span', 'veil-reveal', motto));
    tag.lastChild.setAttribute('aria-hidden', 'true');
    // Sin ratón (táctil) o con «reducir movimiento», el lema se descubre solo.
    if (calm || !matchMedia('(hover: hover)').matches) setTimeout(() => tag.classList.add('is-revealed'), calm ? 0 : 1400);
    // Pista sin texto: cada pocos segundos una «lente» recorre el lema, como un cursor invisible que lo destapa.
    // Se apaga para siempre en cuanto el puntero se acerca (ya se ha descubierto el gesto).
    let found = false;
    if (!calm && matchMedia('(hover: hover)').matches) {
      const alive = (this.cloakAlive = {});   // se invalida al cerrar o rehacer el panel
      const peek = () => {
        if (found || alive !== this.cloakAlive) return;
        const w = tag.getBoundingClientRect().width;
        const t0 = performance.now();
        tag.classList.add('is-peek');
        const glide = (now) => {
          if (found || alive !== this.cloakAlive) return;
          const k = Math.min(1, (now - t0) / 1700);
          const e = k * k * (3 - 2 * k);
          tag.style.setProperty('--mx', `${(-20 + e * (w + 40)).toFixed(0)}px`);
          tag.style.setProperty('--my', '50%');
          if (k < 1) requestAnimationFrame(glide);
          else { tag.classList.remove('is-peek'); setTimeout(peek, 4200); }
        };
        requestAnimationFrame(glide);
      };
      setTimeout(peek, 1800);
    }
    wrap.addEventListener('pointermove', (e) => {
      const r = tag.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      // Cerca del lema (a menos de 90 px), el puntero toma el relevo de la pista.
      if (mx > -90 && mx < r.width + 90 && my > -60 && my < r.height + 60) { found = true; tag.classList.remove('is-peek'); }
      if (!found) return;
      tag.style.setProperty('--mx', `${mx.toFixed(0)}px`);
      tag.style.setProperty('--my', `${my.toFixed(0)}px`);
      tag.classList.add('is-near');
    });
    wrap.addEventListener('pointerleave', () => tag.classList.remove('is-near'));

    head.append(h('p', 'contact-meta', this.meta.textContent), brand, h('p', 'contact-lead', sec.querySelector('.section-lead').textContent));

    // Cuatro fases con flechas: el descenso, así se hizo (modelo frente a resultado), el Cervino en 3D y las cifras.
    const reelSrc = sec.querySelector('.cloak-reel');
    const href = reelSrc.getAttribute('href');
    const stage = h('div', 'cloak-stage');
    const phases = [this.cloakVideo(reelSrc, calm, h), this.cloakSplit(calm, h), this.cloakMountainPhase(calm, h), this.cloakFacts(sec, h)];
    phases.forEach((p) => stage.append(p.el));
    const arrow = (dir, label) => {
      const b = h('button', `contact-arrow ${dir < 0 ? 'prev' : 'next'}`);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.innerHTML = '<svg viewBox="0 0 56 12" aria-hidden="true"><path d="M7 1 1 6l6 5M1 6h55"/></svg>';
      b.addEventListener('click', () => this.cloakStep(dir));
      return b;
    };
    // Navegación: solo la fase actual, centrada (número grande y nombre), y cuatro rayas finas de progreso.
    const nav = h('div', 'cloak-nav');
    const names = [t('cloak.p1') || 'El descenso', t('cloak.p4') || 'Así se hizo', t('cloak.p2') || 'El Cervino en 3D', t('cloak.p3') || 'Stack y métricas'];
    const count = h('span', 'cloak-nav-count');
    const num = h('b', 'cloak-nav-num', '01');
    count.append(num, h('span', 'cloak-nav-total', ` / 0${names.length}`));
    const navName = h('span', 'cloak-nav-name', names[0]);
    navName.setAttribute('aria-live', 'polite');
    const bars = h('span', 'cloak-nav-bars');
    const dots = names.map((n, i) => {
      const d = h('button', 'cloak-dot');
      d.type = 'button';
      d.setAttribute('aria-label', `0${i + 1} · ${n}`);
      d.addEventListener('click', () => this.cloakGo(i));
      bars.append(d);
      return d;
    });
    nav.append(count, navName, bars);
    this.cloakNav = { num, name: navName, names };
    const link = h('a', 'cloak-link');
    link.append(h('span', 'cloak-link-text', 'cloakstudios.app'), h('span', 'cloak-link-arrow', '↗'));
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.append(h('span', 'sr-only', reelSrc.querySelector('.sr-only')?.textContent ?? ''));
    stage.append(arrow(-1, t('cloak.prev') || 'Fase anterior'), arrow(1, t('cloak.next') || 'Fase siguiente'));
    wrap.append(head, stage, nav, link);
    this.cloakPhases = phases;
    this.cloakDots = dots;
    this.cloakIndex = -1;
    this.cloakGo(this.cloakLast ?? 0, true);

    const loop = (now) => {
      const p = this.cloakPhases?.[this.cloakIndex];
      p?.frame?.(now);
      this.cloakRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(this.cloakRaf);
    this.cloakRaf = requestAnimationFrame(loop);

    // Título: letras al azar que se fijan de izquierda a derecha.
    if (!calm) {
      const t0 = performance.now();
      const token = (this.cloakToken = (this.cloakToken ?? 0) + 1);
      const frameTitle = (now) => {
        if (token !== this.cloakToken) return;
        const k = Math.min(1, (now - t0 - 250) / 1100);
        const n = Math.max(0, Math.floor(k * name.length));
        let out = name.slice(0, n);
        for (let i = n; i < name.length; i++) out += name[i] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        title.textContent = out;
        if (k < 1) requestAnimationFrame(frameTitle);
      };
      requestAnimationFrame(frameTitle);
    }
    return wrap;
  }

  /* Cambia de fase en el detalle de cLoak Studios. */
  cloakStep(dir) {
    const n = this.cloakPhases.length;
    this.cloakGo((this.cloakIndex + dir + n) % n);
  }

  cloakGo(i, first = false) {
    if (i === this.cloakIndex) return;
    const prev = this.cloakPhases[this.cloakIndex];
    prev?.leave?.();
    this.cloakPhases.forEach((p, k) => {
      p.el.classList.toggle('is-on', k === i);
      p.el.toggleAttribute('inert', k !== i);
    });
    this.cloakDots.forEach((d, k) => {
      d.classList.toggle('on', k === i);
      d.setAttribute('aria-current', k === i ? 'step' : 'false');
    });
    // Número y nombre de la fase: el número entra deslizándose y el nombre se descifra.
    const { num, name, names } = this.cloakNav;
    num.textContent = `0${i + 1}`;
    num.classList.remove('is-swap');
    void num.offsetWidth;
    num.classList.add('is-swap');
    const text = names[i];
    if (first || matchMedia('(prefers-reduced-motion: reduce)').matches) name.textContent = text;
    else {
      const t0 = performance.now();
      const token = (this.cloakNavToken = (this.cloakNavToken ?? 0) + 1);
      const step = (now) => {
        if (token !== this.cloakNavToken) return;
        const k = Math.min(1, (now - t0) / 520);
        const n = Math.floor(k * text.length);
        let out = text.slice(0, n);
        for (let c = n; c < text.length; c++) out += text[c] === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        name.textContent = out;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    this.cloakIndex = i;
    this.cloakLast = i;
    this.cloakPhases[i].enter?.(first);
  }

  /* Fase 1: la web en vídeo, en bucle: la carga, el «Bienvenido» y el descenso hasta la cima. Lleva ya el marcador
     de la propia web, así que no se le pone otro encima. */
  cloakVideo(reelSrc, calm, h) {
    const el = h('div', 'cloak-phase p-video');
    const frame = h('div', 'split-frame is-video');
    frame.style.setProperty('--cloud', `url(${cloudMask()})`);
    const video = reelSrc.querySelector('video').cloneNode(true);
    video.className = 'phase-video';
    video.disablePictureInPicture = true;   // sin los botones del navegador encima (imagen en imagen)
    video.setAttribute('disableremoteplayback', '');
    frame.append(video);
    el.append(frame);
    this.reel = video;
    return {
      el,
      enter: () => { if (!calm) video.play().catch(() => {}); },
      leave: () => video.pause(),
    };
  }

  /* Fase 2: así se hizo. Una foto del mismo plano en dos versiones apiladas (arriba el render final de Cycles,
     abajo el modelo técnico de Blender) que una barra separa: se arrastra para comparar. En reposo se mece sola. */
  cloakSplit(calm, h) {
    const el = h('div', 'cloak-phase p-split');
    const frame = h('div', 'split-frame');
    frame.style.setProperty('--cloud', `url(${cloudMask()})`);
    const canvas = h('canvas', 'split-canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const howText = t('cloak.how') || 'Así se hizo: el mismo plano en Blender, del modelo al render final';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', howText);
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}cloak-split.webp`;
    const handle = h('span', 'split-handle');
    handle.tabIndex = 0;
    handle.setAttribute('role', 'slider');
    handle.setAttribute('aria-label', t('cloak.drag') || 'Arrastra para comparar');
    handle.setAttribute('aria-valuemin', '0');
    handle.setAttribute('aria-valuemax', '100');
    handle.append(h('i', 'split-grip'));
    frame.append(canvas, h('span', 'split-tag l', t('cloak.model') || 'Modelo'), h('span', 'split-tag r', t('cloak.result') || 'Resultado'), handle);
    el.append(frame);

    let split = 0.5;
    let touched = false;
    const set = (v) => {
      split = Math.min(1, Math.max(0, v));
      frame.style.setProperty('--split', split.toFixed(4));
      handle.setAttribute('aria-valuenow', String(Math.round(split * 100)));
    };
    set(0.5);
    const fromEvent = (e) => { const r = frame.getBoundingClientRect(); set((e.clientX - r.left) / r.width); };
    frame.addEventListener('pointerdown', (e) => {
      touched = true;
      frame.setPointerCapture(e.pointerId);
      frame.classList.add('is-drag');
      fromEvent(e);
    });
    frame.addEventListener('pointermove', (e) => { if (frame.classList.contains('is-drag')) fromEvent(e); });
    const up = () => frame.classList.remove('is-drag');
    frame.addEventListener('pointerup', up);
    frame.addEventListener('pointercancel', up);
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      e.stopPropagation();   // con la barra enfocada, las flechas la mueven en vez de cambiar de fase
      touched = true;
      set(split + (e.key === 'ArrowLeft' ? -0.05 : 0.05));
    });

    const ctx = canvas.getContext('2d');
    let drawn = -1;
    return {
      el,
      enter: () => { drawn = -1; },
      frame: (now) => {
        if (!touched && !calm) set(0.5 + 0.22 * Math.sin(now * 0.0009));
        if (!img.complete || !img.naturalWidth || drawn === split) return;
        drawn = split;
        const sw = img.naturalWidth;
        const sh = img.naturalHeight / 2;
        const x = Math.round(split * 1280);
        // izquierda: el modelo (mitad de abajo); derecha: el resultado (mitad de arriba)
        if (x > 0) ctx.drawImage(img, 0, sh, (x / 1280) * sw, sh, 0, 0, x, 720);
        if (x < 1280) ctx.drawImage(img, (x / 1280) * sw, 0, sw - (x / 1280) * sw, sh, x, 0, 1280 - x, 720);
      },
    };
  }

  /* Fase 3: el Cervino en 3D (la malla de la web, recortada a la cima), que se gira arrastrando.
     El visor se crea la primera vez que se ve. */
  cloakMountainPhase(calm, h) {
    const el = h('div', 'cloak-phase p-model');
    const canvas = h('canvas', 'model-canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t('cloak.p2') || 'El Cervino en 3D');
    el.append(canvas, h('span', 'model-hint', `⟲ ${t('cloak.spin') || 'Arrastra para girar'} · swissALTI3D © swisstopo`));
    const phase = {
      el,
      enter: async () => {
        if (!this.cloakModel) {
          const { CloakMountain } = await import('./CloakMountain.js');
          if (!el.isConnected || this.cloakPhases?.[this.cloakIndex] !== phase) return;
          this.cloakModel = new CloakMountain(canvas, { calm });
        }
        this.cloakModel.start();
      },
      leave: () => this.cloakModel?.stop(),
    };
    return phase;
  }

  /* Fase 4: cifras reales del proyecto (cuentan al aparecer) y el stack. Se clonan de la sección. */
  cloakFacts(sec, h) {
    const el = h('div', 'cloak-phase p-facts');
    const facts = sec.querySelector('.cloak-facts').cloneNode(true);
    el.append(facts);
    const nums = [...facts.querySelectorAll('[data-count]')];
    const fmt = (v, dec) => new Intl.NumberFormat(currentLang() === 'en' ? 'en-GB' : 'es-ES',
      { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: 'always' }).format(v);
    let t0 = 0;
    return {
      el,
      enter: () => { t0 = performance.now(); el.classList.remove('is-shown'); void el.offsetWidth; el.classList.add('is-shown'); },
      frame: (now) => {
        const k = Math.min(1, (now - t0) / 1300);
        const e = 1 - (1 - k) ** 3;
        nums.forEach((n) => {
          const dec = Number(n.dataset.dec || 0);
          n.textContent = fmt(Number(n.dataset.count) * e, dec) + (n.dataset.unit ?? '');
        });
      },
    };
  }

  /* «Contacto»: todo va dentro de la tarjeta, grande y centrada. Arriba el título; en el centro,
     un icono de partículas por vía de contacto, de uno en uno, que se cambia con las flechas. */
  contact() {
    const h = (tag, cls, text) => {
      const el = document.createElement(tag);
      el.className = cls;
      if (text != null) el.textContent = text;
      return el;
    };
    const sec = this.section;
    this.links = [...sec.querySelectorAll('.contact-card')].map((a) => ({
      href: a.getAttribute('href'), blank: a.target === '_blank',
      name: a.querySelector('strong').textContent, value: a.querySelector('.val').textContent,
      note: a.querySelector('.sr-only')?.textContent ?? '',
    }));
    const wrap = h('div', 'contact');
    const head = h('header', 'contact-head');
    head.append(h('p', 'contact-meta', this.meta.textContent), h('h2', 'contact-title', sec.querySelector('.section-title').textContent),
      h('p', 'contact-lead', sec.querySelector('.section-lead').textContent));
    this.cLink = h('a', 'contact-link');
    const arrow = (cls, dir) => {
      const b = h('button', `contact-arrow ${cls}`);
      b.type = 'button';
      b.innerHTML = '<svg viewBox="0 0 56 12" aria-hidden="true"><path d="M1 8.5h54M1 8.5l12-7"/></svg>';
      b.addEventListener('click', () => this.stepContact(dir));
      return b;
    };
    this.cPrev = arrow('prev', -1);
    this.cNext = arrow('next', 1);
    const label = h('p', 'contact-label');
    this.cName = h('span', 'contact-name');
    this.cValue = h('span', 'contact-value');
    label.setAttribute('aria-live', 'polite');
    label.append(this.cName, this.cValue);
    const dots = h('p', 'contact-dots');
    dots.setAttribute('aria-hidden', 'true');
    this.cDots = this.links.map(() => dots.appendChild(h('i', '')));
    wrap.append(head, this.cPrev, this.cLink, this.cNext, label, dots, h('p', 'contact-credits', sec.querySelector('.contact-credits')?.textContent));
    return wrap;
  }

  stepContact(dir) {
    const n = this.links.length;
    this.setContact((this.contactIndex + dir + n) % n, dir);
  }

  setContact(i, dir) {
    const n = this.links.length;
    const link = this.links[i];
    this.contactIndex = i;
    this.cLink.href = link.href;
    this.cLink.target = link.blank ? '_blank' : '';
    this.cLink.rel = link.blank ? 'noopener' : '';
    this.cLink.setAttribute('aria-label', `${link.name}: ${link.value} ${link.note}`.trim());
    this.cName.textContent = link.name;
    this.cValue.textContent = link.value;
    // Las flechas se anuncian con el nombre del contacto al que llevan.
    this.cPrev.setAttribute('aria-label', this.links[(i - 1 + n) % n].name);
    this.cNext.setAttribute('aria-label', this.links[(i + 1) % n].name);
    this.cDots.forEach((d, k) => d.classList.toggle('on', k === i));
    const label = this.cName.parentElement;
    label.classList.remove('is-swap');
    if (dir) { void label.offsetWidth; label.classList.add('is-swap'); }
    this.onContact?.(i, dir);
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
    this.contactIndex = 0;
    this.skillIndex = 0;
    this.projIndex = 0;
    this.skillIdle = 0;
    this.fill(true);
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
    cancelAnimationFrame(this.hiveRaf);
    this.hiveLast = undefined;
    if (this.cells) this.hiveRaf = requestAnimationFrame((t) => this.hiveFrame(t));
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
    cancelAnimationFrame(this.hiveRaf);
    if (this.cells) this.hiveRaf = requestAnimationFrame((t) => this.hiveFrame(t));
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.introToken++;
    this.metro?.stop();
    this.pipeline?.stop();
    this.prism?.stop();
    this.reel?.pause();
    cancelAnimationFrame(this.cloakRaf);
    this.cloakToken = (this.cloakToken ?? 0) + 1;
    this.cloakAlive = null;
    this.cloakModel?.dispose();
    this.cloakModel = null;
    this.cloakPhases = null;
    clearInterval(this.clockTimer);
    cancelAnimationFrame(this.hiveRaf);
    clearTimeout(this.decay);
    this.el.classList.remove('is-open');
    this.hideTimer = setTimeout(() => { this.el.hidden = true; }, 600);
  }
}
