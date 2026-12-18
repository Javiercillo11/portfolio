import * as THREE from 'three';
import { skillIcons, drawIcon } from '../content/skillIcons.js';
import { contactIcons, mask, RES } from './ParticleIcons.js';
import { CardLogo } from './CardLogo.js';

/* Portadas animadas de las tarjetas: cada una es un bucle corto, como un gif, que adelanta lo que
   hay dentro (la ficha, el panal de skills, el metro, las ventanas de proyectos…). Se dibujan en un
   lienzo 2D y el vidrio de la tarjeta las muestra ondeadas por el agua. Los datos salen del documento. */
const CW = 512;
const CH = 320;
const METRO = ['#ff4f9a', '#a77bff', '#55dfff', '#2fd08a', '#f0a44a'];
const SIDE = '#ffd23f';
const HIVE = [2, 3, 4, 5, 4, 3, 2];
const FONT = '"Martian Mono", monospace';

const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

const rgbCache = new Map();
function rgba(hex, a) {
  let c = rgbCache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
    rgbCache.set(hex, c);
  }
  return `rgba(${c},${a.toFixed(3)})`;
}

function glowDot(ctx, x, y, r, color, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.35, rgba(color, a * 0.35));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function hexPath(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (Math.PI / 3) * k;
    ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

/* Punto a una distancia s a lo largo de una polilínea. */
function along(pts, s) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const l = Math.hypot(bx - ax, by - ay);
    if (s <= l) return [ax + ((bx - ax) * s) / l, ay + ((by - ay) * s) / l];
    s -= l;
  }
  return pts[pts.length - 1];
}
const lengthOf = (pts) => pts.slice(1).reduce((L, p, i) => L + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

/* —— Portadas, una por sección. Cada fábrica recibe la sección y devuelve draw(ctx, t, tint, accent). —— */

function about() {
  const src = document.querySelector('#inicio .avatar img');
  let img = null;
  if (src?.src) {
    const im = new Image();
    im.onload = () => { img = im; };
    im.src = src.src;
  }
  const rows = document.querySelectorAll('#sobre-mi .facts li').length || 5;
  const cx = 398; const cy = 142; const R = 62;
  return (ctx, t, tint, accent) => {
    // Foto en un círculo, teñida, con una línea de escaneo que la recorre.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    if (img) {
      // Blanco y negro con el tono de la sección encima (conserva la luminancia de la foto).
      ctx.filter = 'grayscale(1) contrast(1.2) brightness(1.1)';
      ctx.drawImage(img, cx - R, cy - R, R * 2, R * 2);
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = rgba(tint, 0.7);
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.globalCompositeOperation = 'lighter';
    }
    const sy = cy - R + ((t * 0.45) % 1) * R * 2;
    const g = ctx.createLinearGradient(0, sy - 26, 0, sy + 2);
    g.addColorStop(0, rgba(accent, 0));
    g.addColorStop(1, rgba('#bfe3ff', 0.7));
    ctx.fillStyle = g;
    ctx.fillRect(cx - R, sy - 26, R * 2, 28);
    ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    // Anillo punteado que gira y un arco que lo recorre.
    ctx.strokeStyle = rgba(tint, 0.8);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 7]);
    ctx.lineDashOffset = -t * 18;
    ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = rgba('#bfe3ff', 0.9);
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, R + 18, t * 1.1, t * 1.1 + 1.1); ctx.stroke();
    // Esquinas de visor.
    ctx.strokeStyle = rgba(accent, 0.9);
    ctx.lineWidth = 2;
    const B = R + 30;
    for (const [sx, sy2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * B, cy + sy2 * (B - 14));
      ctx.lineTo(cx + sx * B, cy + sy2 * B);
      ctx.lineTo(cx + sx * (B - 14), cy + sy2 * B);
      ctx.stroke();
    }
    // Filas de datos que se escriben una tras otra.
    const cycle = (t * 0.32) % 1;
    for (let i = 0; i < rows; i++) {
      const y = 84 + i * 20;
      const p = clamp01(cycle * (rows + 1.5) - i);
      ctx.fillStyle = rgba(tint, 0.55);
      ctx.fillRect(196, y, 34, 5);
      ctx.fillStyle = rgba('#bfe3ff', 0.75);
      const w = (52 + hash(i + 3) * 40) * ease(p);
      ctx.fillRect(238, y, w, 5);
      if (p > 0 && p < 1) { ctx.fillStyle = rgba('#ffffff', 0.9); ctx.fillRect(238 + w + 3, y - 2, 4, 9); }
    }
  };
}

function skills(section) {
  const keys = [...section.querySelectorAll('[data-icon]')].map((li) => li.dataset.icon).filter((k) => skillIcons[k]);
  const r = 24;
  const cells = [];
  HIVE.forEach((n, col) => {
    for (let k = 0; k < n; k++) {
      cells.push({ x: 370 + (col - 3) * r * 1.5, y: 138 + (k - (n - 1) / 2) * r * Math.sqrt(3) });
    }
  });
  cells.forEach((c, i) => { c.icon = skillIcons[keys[i % Math.max(keys.length, 1)]]; });
  // Recorrido: cada medio segundo se enciende una celda vecina de la anterior.
  const path = [Math.floor(cells.length / 2)];
  for (let s = 1; s < 64; s++) {
    const last = cells[path[s - 1]];
    const near = cells.map((c, i) => [i, Math.hypot(c.x - last.x, c.y - last.y)])
      .filter(([i, d]) => d < r * 2 && i !== path[s - 1] && i !== path[s - 2]);
    path.push(near[Math.floor(hash(s * 7.3) * near.length)][0]);
  }
  return (ctx, t, tint, accent) => {
    ctx.globalCompositeOperation = 'lighter';
    const step = t / 0.55;
    const heat = new Float32Array(cells.length);
    for (let k = 0; k < 6; k++) {
      const s = Math.floor(step) - k;
      const idx = path[((s % path.length) + path.length) % path.length];
      heat[idx] = Math.max(heat[idx], Math.exp(-(step - Math.floor(step) + k) * 0.9));
    }
    cells.forEach((c, i) => {
      const h = heat[i];
      hexPath(ctx, c.x, c.y, r - 2.5);
      ctx.fillStyle = rgba(tint, 0.16 + 0.4 * h);
      ctx.fill();
      ctx.strokeStyle = rgba(h > 0.5 ? '#bfe3ff' : '#7fd8ff', 0.5 + 0.5 * h);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      if (h > 0.3) glowDot(ctx, c.x, c.y, r * 2.2, accent, 0.35 * h);
      if (c.icon) {
        ctx.save();
        ctx.translate(c.x - 10, c.y - 10);
        ctx.globalAlpha = 0.55 + 0.45 * h;
        drawIcon(ctx, c.icon, 20, '#d8ecff');
        ctx.restore();
      }
    });
  };
}

/* Zona libre de la portada: la franja de arriba (el título y la frase ocupan la mitad de abajo).
   El shader apaga la portada hacia la izquierda, así que el contenido se apoya a la derecha. */
const BAND = { top: 58, bottom: 134 };

function label(ctx, text, x, y, size, color, a, align = 'left', weight = 600, spacing = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillStyle = rgba(color, a);
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
}

const smooth = (a, b, x) => ease(clamp01((x - a) / (b - a)));

/* Experiencia: el metro del detalle, muy apagado y sin rótulos, cruza la tarjeta de lado a lado. Encima, como
   recuerdos sueltos, aparecen fragmentos del recorrido (empresa y años, tecnologías) en las franjas de arriba y de
   abajo, nunca en la del título: entran con un parpadeo y la imagen desdoblada en color, se quedan un momento y se
   desvanecen. Dos turnos desfasados (arriba y abajo), así que casi siempre hay uno o dos a la vista. */
const FLASH = {
  period: 2.7,   // s entre dos fragmentos del mismo turno
  life: 2.0,     // s que dura cada uno
  // Franjas libres (el título ocupa la banda central, más o menos de 112 a 208 en alto).
  top: [[64, 58, 'left'], [256, 50, 'center'], [448, 58, 'right'], [120, 88, 'left'], [392, 88, 'right']],
  bottom: [[64, 248, 'left'], [256, 270, 'center'], [448, 248, 'right'], [140, 278, 'left'], [372, 278, 'right']],
};
function experience(section) {
  const all = [...section.querySelectorAll('.timeline > li')];
  const lang = () => (document.documentElement.lang === 'en' ? 'NOW' : 'HOY');
  const main = all.filter((j) => !j.dataset.line).reverse();   // de la más antigua a la actual
  const colorOf = (li) => (li.dataset.line ? SIDE : METRO[Math.min(main.indexOf(li), METRO.length - 1)]);
  const frags = [];
  const seen = new Set();
  for (const li of all) {
    const col = colorOf(li);
    const from = (li.dataset.from ?? '').slice(0, 4);
    const to = li.dataset.to ? li.dataset.to.slice(0, 4) : null;
    frags.push({
      kind: 'station', col,
      name: (li.querySelector('h3')?.textContent.split('·').pop() ?? '').trim().toUpperCase(),
      years: () => (to ? (to === from ? from : `${from} – ${to}`) : `${from} – ${lang()}`),
    });
    for (const tag of [...li.querySelectorAll('.tags li')].slice(0, 4)) {
      const text = tag.textContent.trim().toUpperCase();
      if (!text || seen.has(text) || text.length > 22) continue;
      seen.add(text);
      frags.push({ kind: 'tag', col, text });
    }
  }
  // Las estaciones salen más a menudo que las tecnologías: cada una cuenta dos veces en el sorteo.
  const pool = frags.flatMap((f) => (f.kind === 'station' ? [f, f] : [f]));

  // Metro de fondo: tres líneas a lo ancho, con un escalón suave, y la del arbitraje más abajo.
  const lines = main.map((_, i) => {
    const y = 150 + i * 9;
    return [[-10, y + 8], [150 + i * 30, y + 8], [176 + i * 30, y], [530, y]];
  });
  const sideLine = [[200, 196], [530, 196]];

  const drawFrag = (ctx, f, [x, y, align], k) => {
    // k: 0…1 a lo largo de su vida. Entrada con parpadeo y desdoble; salida con fundido y un leve ascenso.
    const inK = clamp01(k / 0.14);
    const outK = clamp01((1 - k) / 0.3);
    const flick = k < 0.14 ? (hash(Math.floor(k * 120) + x) > 0.35 ? 1 : 0.25) : 1;
    const a = Math.min(inK, outK) * flick;
    if (a <= 0.01) return;
    const split = 7 * (1 - inK) + 3 * (1 - outK);
    const dy = -6 * (1 - outK);
    const ghost = (dx, color, alpha) => {
      ctx.save();
      ctx.translate(dx, dy);
      if (f.kind === 'station') {
        const tx = align === 'left' ? x + 20 : align === 'right' ? x - 20 : x;
        const cx = align === 'left' ? x + 5 : align === 'right' ? x - 5 : x;
        const cy = align === 'center' ? y - 26 : y - 4;
        ctx.strokeStyle = rgba(color ?? f.col, alpha);
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.stroke();
        label(ctx, f.name, tx, y, 15, color ?? '#ffffff', alpha, align, 700, 1);
        label(ctx, f.years(), tx, y + 15, 11, color ?? f.col, alpha * 0.9, align, 600, 0.5);
      } else {
        label(ctx, f.text, x, y + 6, 12, color ?? f.col, alpha * 0.85, align, 600, 2);
      }
      ctx.restore();
    };
    if (split > 0.3) {
      ghost(-split, '#ff3b6b', a * 0.55);
      ghost(split, '#35e0ff', a * 0.55);
    }
    ghost(0, null, a);
  };

  const draw = (ctx, t) => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = ctx.lineJoin = 'round';
    // Metro de fondo, muy apagado, y un tren tenue que lo recorre.
    lines.forEach((pts, i) => {
      ctx.strokeStyle = rgba(METRO[Math.min(i, METRO.length - 1)], 0.2);
      ctx.lineWidth = 4;
      ctx.beginPath();
      pts.forEach(([x, y], j) => ctx[j ? 'lineTo' : 'moveTo'](x, y));
      ctx.stroke();
      const L = lengthOf(pts);
      const pos = (((t * 0.06 + i * 0.37) % 1.3) / 1.3) * L * 1.3;
      if (pos < L) { const [tx, ty] = along(pts, pos); glowDot(ctx, tx, ty, 18, '#ffffff', 0.18); }
    });
    ctx.strokeStyle = rgba(SIDE, 0.1);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(...sideLine[0]); ctx.lineTo(...sideLine[1]); ctx.stroke();

    // Fragmentos: dos turnos, arriba y abajo, desfasados medio periodo.
    [['top', 0], ['bottom', 0.5]].forEach(([band, phase], track) => {
      const zones = FLASH[band];
      const u = t / FLASH.period + phase;
      const slot = Math.floor(u);
      const k = ((u - slot) * FLASH.period) / FLASH.life;
      if (k >= 1) return;
      const f = pool[Math.floor(hash(slot * 13.7 + track * 5.1) * pool.length)];
      const zone = zones[Math.floor(hash(slot * 7.3 + track * 2.9) * zones.length)];
      drawFrag(ctx, f, zone, k);
    });
  };
  draw.still = 0.8;   // fotograma fijo (movimiento reducido): un fragmento arriba, entero
  return draw;
}

/* Proyectos: cada proyecto llena la tarjeta unos segundos con su captura, a todo color, y da paso al
   siguiente con una cortina. Sin rótulos: solo las capturas y el título de la tarjeta, centrado. */
function projects(section) {
  const items = [...section.querySelectorAll('.project')].map((card) => {
    const item = { img: null };
    if (card.dataset.shot) {
      const im = new Image();
      im.onload = () => { item.img = im; };
      im.src = card.dataset.shot;
    }
    return item;
  });
  const n = Math.max(items.length, 1);
  const D = 3.4;   // segundos por proyecto
  const full = (ctx, it, zoom, dx) => {
    const w = CW * zoom; const h = CH * zoom;
    if (it?.img) ctx.drawImage(it.img, (CW - w) / 2 + dx, (CH - h) / 2, w, h);
  };
  const draw = (ctx, t) => {
    ctx.globalCompositeOperation = 'source-over';
    const k = Math.floor(t / D) % n; const nx = (k + 1) % n;
    const u = (t / D) % 1;
    const e = ease(smooth(0.8, 1, u));
    const split = CW * (1 - e);
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, CH); ctx.clip(); full(ctx, items[k], 1.04 + 0.05 * u, -40 * e); ctx.restore();
    if (e > 0) { ctx.save(); ctx.beginPath(); ctx.rect(split, 0, CW - split, CH); ctx.clip(); full(ctx, items[nx], 1.04, 40 * (1 - e)); ctx.restore(); }
    // Un atenuado ligero: el vidrio ya oscurece la franja del título.
    ctx.fillStyle = 'rgba(0,0,0,.24)';
    ctx.fillRect(0, 0, CW, CH);
    if (e > 0 && e < 1) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(split - 1, 0, 1.5, CH); }
  };
  draw.still = 1;   // fotograma fijo (movimiento reducido): el primer proyecto, sin cortina
  draw.ready = () => items.every((it) => it.img);
  return draw;
}

/* Formación: el grafo de jobs de la ejecución de GitHub Actions del detalle. Tres fases en columnas
   (grado medio, superior y especialización); los jobs se ejecutan por orden de fecha: en cola, en curso
   (con su rueda) y completados con el check verde; al terminar todos, el grafo queda en verde un momento. */
function education(section) {
  const items = [...section.querySelectorAll('.edu li')].reverse();   // de la más antigua a la reciente
  const jobs = items.map((li, order) => ({
    name: li.dataset.short || li.querySelector('h3')?.textContent.trim() || '',
    stage: Number(li.dataset.stage) || 1,
    order,
  }));
  const stages = [...new Set(jobs.map((j) => j.stage))].sort();
  const pw = 96; const ph = 22;
  const colX = (k) => 178 + k * 108;
  const mid = (BAND.top + BAND.bottom) / 2 + 4;
  stages.forEach((sg, k) => {
    const col = jobs.filter((j) => j.stage === sg);
    col.forEach((j, r) => { j.x = colX(k); j.y = mid + (r - (col.length - 1) / 2) * 26 - ph / 2; });
  });
  const per = 0.75;
  const total = jobs.length * per + 2.4;
  const GREEN = '#2fd08a'; const AMBER = '#f0a44a';
  return (ctx, t, tint) => {
    ctx.globalCompositeOperation = 'lighter';
    const clock = t % total;
    const state = (j) => {
      const s = (clock - j.order * per) / per;
      return s < 0 ? 0 : s < 1 ? 1 : 2;   // 0 en cola · 1 en curso · 2 completado
    };
    // Cables entre fases.
    for (let k = 0; k < stages.length - 1; k++) {
      const from = jobs.filter((j) => j.stage === stages[k]);
      const to = jobs.filter((j) => j.stage === stages[k + 1]);
      for (const a of from) for (const b of to) {
        const done = state(a) === 2;
        ctx.strokeStyle = rgba(done ? GREEN : '#6f86b8', done ? 0.55 : 0.25);
        ctx.lineWidth = 1.5;
        const x0 = a.x + pw; const y0 = a.y + ph / 2; const x1 = b.x; const y1 = b.y + ph / 2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.bezierCurveTo(x0 + 8, y0, x1 - 8, y1, x1, y1);
        ctx.stroke();
      }
    }
    for (const j of jobs) {
      const st = state(j);
      const col = st === 2 ? GREEN : st === 1 ? AMBER : '#6f86b8';
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#070c24';
      ctx.beginPath(); ctx.roundRect(j.x, j.y, pw, ph, 6); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      if (st === 1) glowDot(ctx, j.x + pw / 2, j.y + ph / 2, 52, AMBER, 0.35);
      ctx.strokeStyle = rgba(st ? col : tint, st ? 0.9 : 0.45);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(j.x, j.y, pw, ph, 6); ctx.stroke();
      // Icono de estado.
      const ix = j.x + 13; const iy = j.y + ph / 2;
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgba(col, 1);
      if (st === 2) {
        ctx.fillStyle = rgba(GREEN, 0.9);
        ctx.beginPath(); ctx.arc(ix, iy, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#04140c';
        ctx.beginPath(); ctx.moveTo(ix - 3.2, iy + 0.2); ctx.lineTo(ix - 0.8, iy + 2.6); ctx.lineTo(ix + 3.4, iy - 2.4); ctx.stroke();
      } else if (st === 1) {
        ctx.beginPath(); ctx.arc(ix, iy, 5.5, t * 7, t * 7 + 4.4); ctx.stroke();
      } else {
        ctx.setLineDash([2, 2.5]);
        ctx.beginPath(); ctx.arc(ix, iy, 5.5, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
      }
      label(ctx, j.name, j.x + 25, j.y + 15, 11, '#e6f2ff', st ? 0.95 : 0.55, 'left', 700);
    }
  };
}

function contact() {
  // Los tres iconos hechos de puntos, que se deshacen y se rehacen uno tras otro.
  const STEP = 4;
  const S = 150;
  const shapes = contactIcons.map((icon) => {
    const m = mask(icon);
    const dots = [];
    for (let y = 0; y < S; y += STEP) for (let x = 0; x < S; x += STEP) {
      if (m[Math.floor((y / S) * RES) * RES + Math.floor((x / S) * RES)]) dots.push([x - S / 2, y - S / 2]);
    }
    return dots;
  });
  const cx = 384; const cy = 128;
  return (ctx, t, tint, accent) => {
    ctx.globalCompositeOperation = 'lighter';
    // Ondas de señal desde el icono.
    for (let k = 0; k < 3; k++) {
      const p = (t * 0.35 + k / 3) % 1;
      ctx.strokeStyle = rgba(tint, (1 - p) * 0.5);
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, 70 + p * 70, 0, Math.PI * 2); ctx.stroke();
    }
    const period = 2.6;
    const i = Math.floor(t / period) % shapes.length;
    const f = (t / period) % 1;
    const out = clamp01((f - 0.78) / 0.22);
    const inn = clamp01(f / 0.22);
    const dots = shapes[i];
    for (let d = 0; d < dots.length; d++) {
      const [x, y] = dots[d];
      const r = hash(d + i * 999);
      const a = Math.PI * 2 * r + t;
      const spread = (1 - ease(inn)) * 60 * r + ease(out) * 80 * hash(d * 3.1);
      const px = cx + x + Math.cos(a) * spread;
      const py = cy + y + Math.sin(a) * spread;
      const tw = 0.6 + 0.4 * Math.sin(t * 5 + r * 30);
      ctx.fillStyle = rgba(r > 0.85 ? accent : '#bfe3ff', tw * (1 - out) * (0.3 + 0.7 * inn));
      ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
    }
  };
}

/* cLoak Studios: el plano del Cervino de su web, mitad modelo (malla y curvas de nivel) y mitad render final,
   con la cortina del comparador del detalle yendo y viniendo. Sin rótulos: el logo en 3D flota en el centro
   (CardLogo, en la escena). */
const CLOAK_LOGO = { x: 256, y: 160, w: 250 };   // centro y ancho del logo en el lienzo
function cloak() {
  // cloak-split.webp: arriba el render (1280 × 720), abajo el mismo plano en modelo.
  let split = null;
  const im = new Image();
  im.onload = () => { split = im; };
  im.src = `${import.meta.env.BASE_URL}cloak-split.webp`;
  const draw = (ctx, t) => {
    ctx.globalCompositeOperation = 'source-over';
    const sx = 256 + 190 * Math.sin(t * 0.45);
    const zoom = 1.03 + 0.02 * Math.sin(t * 0.2);
    const dw = 569 * zoom; const dh = 320 * zoom; const dx = (CW - dw) / 2; const dy = (CH - dh) / 2 + 6;
    if (split) {
      ctx.drawImage(split, 0, 720, 1280, 720, dx, dy, dw, dh);
      ctx.save();
      ctx.beginPath(); ctx.rect(sx, 0, CW - sx, CH); ctx.clip();
      ctx.drawImage(split, 0, 0, 1280, 720, dx, dy, dw, dh);
      // El render, con sus nubes blancas, se rebaja y se tiñe de violeta para que no queme el vidrio.
      ctx.fillStyle = 'rgba(30,8,58,.42)';
      ctx.fillRect(sx, 0, CW - sx, CH);
      ctx.restore();
    }
    // Un velo oscuro en el centro, detrás del logo, para que se lea sobre las nubes.
    const v = ctx.createRadialGradient(256, 160, 30, 256, 160, 230);
    v.addColorStop(0, 'rgba(0,0,0,.55)'); v.addColorStop(1, 'rgba(0,0,0,.15)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, CW, CH);
    // Cortina del comparador.
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, sx, 160, 60, '#d400f0', 0.3);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, 'rgba(240,107,255,0)'); g.addColorStop(0.15, 'rgba(240,107,255,.9)'); g.addColorStop(0.85, 'rgba(240,107,255,.9)'); g.addColorStop(1, 'rgba(240,107,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - 0.75, 0, 1.5, CH);
  };
  draw.still = 0;   // fotograma fijo: la cortina en el centro
  draw.ready = () => !!split;
  return draw;
}

/* Portadas compuestas para la tarjeta entera: no se reencuadran.
   band: conservan la banda oscura del vidrio detrás del título centrado (sin ella, la portada va sin banda). */
const FULL = { proyectos: { band: true }, 'cloak-studios': {}, experiencia: {} };

/* Recuadro que ocupa el dibujo de una portada (unión de varios momentos de su animación) y la escala
   y el desplazamiento para que llene el lienzo con un pequeño margen. */
let scratch = null;
function fitOf(item) {
  // Se mide en un lienzo aparte, preparado para leerse: el de la portada se queda en la GPU.
  scratch ??= Object.assign(document.createElement('canvas'), { width: CW, height: CH }).getContext('2d', { willReadFrequently: true });
  const ctx = scratch;
  let x0 = CW, y0 = CH, x1 = 0, y1 = 0;
  const tint = `#${item.card.uniforms.uTint.value.getHexString()}`;
  const tintB = `#${item.card.uniforms.uTintB.value.getHexString()}`;
  for (const t of [0.4, 1.3, 2.7, 4.1, 6.2, 8.5]) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, CW, CH);
    try { item.draw(ctx, t, tint, tintB); } catch { continue; }
    const d = ctx.getImageData(0, 0, CW, CH).data;
    for (let y = 0; y < CH; y += 2) {
      for (let x = 0; x < CW; x += 2) {
        const i = (y * CW + x) * 4;
        // Solo lo que se ve con claridad: los halos tenues no cuentan como dibujo.
        if (Math.max(d[i], d[i + 1], d[i + 2]) > 70) {
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
    }
  }
  if (x1 <= x0 || y1 <= y0) return { s: 1, x: 0, y: 0 };
  const bw = x1 - x0, bh = y1 - y0;
  const s = Math.min((CW * 0.94) / bw, (CH * 0.9) / bh, 3);
  return { s, x: CW / 2 - (x0 + bw / 2) * s, y: CH / 2 - (y0 + bh / 2) * s };
}

const FACTORIES = { 'sobre-mi': about, skills, experiencia: experience, proyectos: projects, 'cloak-studios': cloak, formacion: education, contacto: contact };

export class CardCovers {
  constructor(sections, cards, { reducedMotion = false, low = false } = {}) {
    this.cards = cards;
    this.reduced = reducedMotion;
    this.interval = low ? 1 / 20 : 1 / 30;
    // Lienzo al doble (1024 × 640) salvo en calidad baja: las portadas llevan rótulos pequeños y capturas.
    const K = this.k = low ? 1 : 2;
    this.items = sections.map((section, i) => {
      const make = FACTORIES[section.id];
      if (!make) return null;
      const canvas = document.createElement('canvas');
      canvas.width = CW * K;
      canvas.height = CH * K;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      const card = cards[i];
      card.uniforms.uCover.value = texture;
      card.uniforms.uHasCover.value = 1;
      const full = FULL[section.id];
      if (full) {
        card.uniforms.uBand.value = full.band ? 1 : 0;
      }
      return { ctx: canvas.getContext('2d'), texture, draw: make(section, i), card, clock: 0, drawn: false, done: false, full: !!full };
    });
    // Cada dibujo ocupa solo una parte del lienzo: se mide y se amplía para que llene toda la tarjeta.
    this.items.forEach((item) => { if (item) item.fit = item.full ? { s: 1, x: 0, y: 0 } : fitOf(item); });
    // cLoak Studios: su logo en 3D delante del vidrio, en el centro (CLOAK_LOGO, en píxeles del lienzo).
    const ci = sections.findIndex((s) => s.id === 'cloak-studios');
    const u = cards[ci]?.uniforms.uSize.value;   // tamaño de la tarjeta, en metros
    this.logo = ci >= 0 ? new CardLogo(cards[ci], {
      at: new THREE.Vector3((CLOAK_LOGO.x / CW - 0.5) * u.x, (0.5 - CLOAK_LOGO.y / CH) * u.y, 0.17),
      width: (CLOAK_LOGO.w / CW) * u.x,
    }) : null;
  }

  update(time, dt) {
    this.logo?.update(dt, this.reduced);
    for (const item of this.items) {
      if (!item) continue;
      const u = item.card.uniforms;
      // Solo se pintan las tarjetas que se ven en la hélice; en el detalle la portada se apaga.
      if (!item.card.group.visible || u.uDetail.value > 0.99) continue;
      // Con movimiento reducido basta un fotograma, pero se repite hasta que han cargado sus imágenes.
      if (this.reduced && item.drawn && item.done) continue;
      item.clock += dt;
      if (item.drawn && item.clock < this.interval) continue;
      item.clock = 0;
      const { ctx } = item;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const K = this.k;
      ctx.clearRect(0, 0, CW * K, CH * K);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CW * K, CH * K);
      const { s, x, y } = item.fit;
      ctx.setTransform(s * K, 0, 0, s * K, x * K, y * K);
      item.done = item.draw.ready ? item.draw.ready() : true;
      item.draw(ctx, this.reduced ? item.draw.still ?? 3.2 : time, `#${u.uTint.value.getHexString()}`, `#${u.uTintB.value.getHexString()}`);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      item.texture.needsUpdate = true;
      item.drawn = true;
    }
  }
}
