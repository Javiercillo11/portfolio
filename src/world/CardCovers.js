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

function experience(section) {
  const jobs = [...section.querySelectorAll('.timeline > li')];
  const main = Math.max(jobs.filter((j) => !j.dataset.line).length, 2);
  // Línea principal en escalera, de la más antigua (izquierda) a la actual (derecha, arriba).
  const pts = [[226, 126], [270, 126], [302, 94], [356, 94], [388, 62], [476, 62]];
  const side = [[318, 146], [362, 146], [388, 120], [476, 120]];
  const L = lengthOf(pts);
  const stops = Array.from({ length: main }, (_, i) => (L * i) / (main - 1));
  return (ctx, t) => {
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = ctx.lineJoin = 'round';
    // Vías apagadas.
    for (const [line, col] of [[pts, '#6f86b8'], [side, SIDE]]) {
      ctx.strokeStyle = rgba(col, 0.22);
      ctx.lineWidth = 5;
      ctx.beginPath();
      line.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
      ctx.stroke();
    }
    // El tren recorre la línea principal y enciende los tramos con el color de cada puesto.
    const cycle = (t * 0.16) % 1.25;
    const pos = Math.min(cycle, 1) * L;
    for (let i = 0; i < main - 1; i++) {
      const a = stops[i];
      const b = Math.min(stops[i + 1], pos);
      if (b <= a) break;
      ctx.strokeStyle = rgba(METRO[i % METRO.length], 0.95);
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let s = a; s <= b; s += 4) { const [x, y] = along(pts, s); ctx[s === a ? 'moveTo' : 'lineTo'](x, y); }
      const [ex, ey] = along(pts, b);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    // Línea aparte: siempre encendida, con un latido.
    ctx.strokeStyle = rgba(SIDE, 0.55 + 0.25 * Math.sin(t * 2.4));
    ctx.lineWidth = 5;
    ctx.beginPath();
    side.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.stroke();
    // Paradas.
    stops.forEach((s, i) => {
      const [x, y] = along(pts, s);
      const lit = pos >= s - 1;
      ctx.fillStyle = '#05081c';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(lit ? METRO[Math.max(i - 1, 0) % METRO.length] : '#6f86b8', lit ? 1 : 0.5);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });
    const [sx, sy] = side[0];
    ctx.strokeStyle = rgba(SIDE, 0.9);
    ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.stroke();
    // Tren.
    const [tx, ty] = along(pts, pos);
    glowDot(ctx, tx, ty, 26, '#ffffff', 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(tx, ty, 4.5, 0, Math.PI * 2); ctx.fill();
  };
}

function projects(section) {
  const kickers = [...section.querySelectorAll('.project-kicker')].map((k) => k.textContent.trim());
  const n = Math.max(kickers.length, 3);
  const w = 168; const h = 108;
  return (ctx, t, tint, accent) => {
    ctx.globalCompositeOperation = 'source-over';
    // Pila de ventanas: cada 2,4 s la de delante se desliza fuera y entra la siguiente por detrás.
    const period = 2.4;
    const k = Math.floor(t / period);
    const f = ease(clamp01(((t / period) % 1 - 0.55) / 0.45));
    for (let d = 3; d >= 0; d--) {
      const depth = d - f;   // 0 delante
      const idx = (k + d) % n;
      let x = 288 + depth * 20;
      let y = 58 - depth * 14;
      let a = clamp01(1 - depth * 0.28);
      if (d === 0) { x -= f * 140; y += f * 30; a *= 1 - f; }
      if (d === 3) a *= f;
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#060b22';
      ctx.strokeStyle = rgba(d === 0 ? '#bfe3ff' : tint, 0.9);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 7); ctx.fill(); ctx.stroke();
      // Barra de la ventana con sus tres puntos.
      ctx.fillStyle = rgba(tint, 0.35);
      ctx.beginPath(); ctx.roundRect(x, y, w, 18, [7, 7, 0, 0]); ctx.fill();
      ['#ff5f7a', '#ffd23f', '#2fd08a'].forEach((c, j) => {
        ctx.fillStyle = rgba(c, 0.9);
        ctx.beginPath(); ctx.arc(x + 11 + j * 10, y + 9, 2.8, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = rgba('#bfe3ff', 0.9);
      ctx.font = `400 9px ${FONT}`;
      ctx.fillText((kickers[idx] ?? '').slice(0, 20), x + 10, y + 36);
      // Contenido esbozado: un bloque de imagen y líneas de texto.
      const gr = ctx.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, rgba(tint, 0.55));
      gr.addColorStop(1, rgba(accent, 0.55));
      ctx.fillStyle = gr;
      ctx.fillRect(x + 10, y + 46, 58, 50);
      ctx.fillStyle = rgba('#8fb0e6', 0.55);
      for (let l = 0; l < 4; l++) ctx.fillRect(x + 78, y + 48 + l * 12, 40 + hash(idx * 9 + l) * 40, 4);
    }
    ctx.globalAlpha = 1;
  };
}

function education(section) {
  const items = [...section.querySelectorAll('.edu li')].reverse();   // de la más antigua a la reciente
  const years = items.map((li) => li.querySelector('.job-date')?.textContent.trim().split(/\s/)[0] ?? '');
  const n = Math.max(items.length, 2);
  const x = 372; const top = 50; const bottom = 226;
  const yAt = (i) => bottom - ((bottom - top) * i) / (n - 1);
  return (ctx, t, tint, accent) => {
    ctx.globalCompositeOperation = 'lighter';
    const cycle = (t * 0.2) % 1.3;
    const prog = ease(clamp01(cycle)) * (n - 1);
    ctx.strokeStyle = rgba(tint, 0.25);
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, bottom); ctx.lineTo(x, top); ctx.stroke();
    const head = bottom - ((bottom - top) * prog) / (n - 1);
    const g = ctx.createLinearGradient(0, bottom, 0, head);
    g.addColorStop(0, rgba(tint, 0.6));
    g.addColorStop(1, rgba('#bfe3ff', 1));
    ctx.strokeStyle = g;
    ctx.beginPath(); ctx.moveTo(x, bottom); ctx.lineTo(x, head); ctx.stroke();
    glowDot(ctx, x, head, 22, accent, 0.8);
    ctx.font = `400 10px ${FONT}`;
    for (let i = 0; i < n; i++) {
      const y = yAt(i);
      const on = clamp01(prog - i + 1);
      const pulse = Math.exp(-Math.abs(prog - i) * 4);
      ctx.fillStyle = '#05081c';
      ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(on > 0.99 ? '#bfe3ff' : tint, 0.4 + 0.6 * on);
      ctx.lineWidth = 2;
      ctx.stroke();
      if (pulse > 0.05) {
        ctx.strokeStyle = rgba(accent, pulse * 0.8);
        ctx.beginPath(); ctx.arc(x, y, 6 + (1 - pulse) * 16, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = rgba(tint, 0.45 + 0.5 * on);
      ctx.fillText(years[i] ?? '', x - 58, y + 3.5);
      ctx.fillStyle = rgba('#bfe3ff', 0.15 + 0.6 * on);
      ctx.fillRect(x + 18, y - 4, (50 + hash(i * 5) * 50) * (0.35 + 0.65 * on), 4);
      ctx.fillStyle = rgba('#8fb0e6', 0.1 + 0.35 * on);
      ctx.fillRect(x + 18, y + 3, 34 + hash(i * 11) * 26, 3);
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

function cloak() {
  // El logo en 3D flota delante del vidrio (CardLogo, en la escena); aquí solo su halo y las motas que lo orbitan.
  const cx = 256; const cy = 143;   // centro del logo en el lienzo (centro de la tarjeta, y 0,08)
  return (ctx, t) => {
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, cx, cy, 200, '#d400f0', 0.24 + 0.07 * Math.sin(t * 1.6));
    for (let k = 0; k < 26; k++) {
      const a = t * (0.35 + 0.25 * hash(k)) + k * 2.4;
      const rx = 185 + 30 * hash(k + 5);
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * rx * 0.3;
      const front = Math.sin(a) > 0;
      ctx.fillStyle = rgba(k % 3 ? '#d400f0' : '#c4b5fd', front ? 0.9 : 0.35);
      ctx.beginPath(); ctx.arc(x, y, front ? 2 : 1.3, 0, Math.PI * 2); ctx.fill();
    }
  };
}

const FACTORIES = { 'sobre-mi': about, skills, experiencia: experience, proyectos: projects, 'cloak-studios': cloak, formacion: education, contacto: contact };

export class CardCovers {
  constructor(sections, cards, { reducedMotion = false, low = false } = {}) {
    this.cards = cards;
    this.reduced = reducedMotion;
    this.interval = low ? 1 / 20 : 1 / 30;
    this.items = sections.map((section, i) => {
      const make = FACTORIES[section.id];
      if (!make) return null;
      const canvas = document.createElement('canvas');
      canvas.width = CW;
      canvas.height = CH;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      texture.generateMipmaps = false;
      const card = cards[i];
      card.uniforms.uCover.value = texture;
      card.uniforms.uHasCover.value = 1;
      return { ctx: canvas.getContext('2d'), texture, draw: make(section), card, clock: 0, drawn: false };
    });
    // cLoak Studios: su logo en 3D delante del vidrio, en el centro del halo de la portada (x 256, y 143 del lienzo).
    const ci = sections.findIndex((s) => s.id === 'cloak-studios');
    this.logo = ci >= 0 ? new CardLogo(cards[ci]) : null;
  }

  update(time, dt) {
    this.logo?.update(dt, this.reduced);
    for (const item of this.items) {
      if (!item) continue;
      const u = item.card.uniforms;
      // Solo se pintan las tarjetas que se ven en la hélice; en el detalle la portada se apaga.
      if (!item.card.group.visible || u.uDetail.value > 0.99) continue;
      if (this.reduced && item.drawn) continue;
      item.clock += dt;
      if (item.drawn && item.clock < this.interval) continue;
      item.clock = 0;
      const { ctx } = item;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, CW, CH);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, CW, CH);
      item.draw(ctx, this.reduced ? 3.2 : time, `#${u.uTint.value.getHexString()}`, `#${u.uTintB.value.getHexString()}`);
      item.texture.needsUpdate = true;
      item.drawn = true;
    }
  }
}
