import { currentLang } from '../i18n.js';

/* Bandera del botón de idioma, ondeando. Se pinta en un lienzo pequeño a la resolución de la pantalla:
   la imagen se dibuja columna a columna, cada una desplazada en vertical según una onda que avanza hacia el
   extremo libre (el lado del mástil apenas se mueve). Así el borde queda liso, sin escalones. */
const svg = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="60" height="40" viewBox="0 0 60 40">${body}</svg>`)}`;
const FLAGS = {
  es: svg('<rect width="60" height="40" fill="#c60b1e"/><rect y="10" width="60" height="20" fill="#ffc400"/>'),
  en: svg('<rect width="60" height="40" fill="#012169"/><path d="M0 0l60 40M60 0L0 40" stroke="#fff" stroke-width="8"/>'
    + '<path d="M0 0l60 40M60 0L0 40" stroke="#c8102e" stroke-width="3.2"/><path d="M30 0v40M0 20h60" stroke="#fff" stroke-width="13.4"/>'
    + '<path d="M30 0v40M0 20h60" stroke="#c8102e" stroke-width="8"/>'),
};
const W = 26, H = 17, PAD = 3;   // tamaño de la bandera en píxeles CSS y margen vertical para la onda

export function initFlags() {
  const canvases = [...document.querySelectorAll('canvas.flag')];
  if (!canvases.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scale = Math.min(Math.ceil(devicePixelRatio || 1), 3);
  const fw = W * scale, fh = H * scale;
  // Cada bandera se pasa una vez a un lienzo del tamaño final: de ahí se copian las columnas.
  const images = {};
  for (const [lang, src] of Object.entries(FLAGS)) {
    const img = new Image();
    const buffer = document.createElement('canvas');
    buffer.width = fw;
    buffer.height = fh;
    img.onload = () => { buffer.getContext('2d').drawImage(img, 0, 0, fw, fh); buffer.ready = true; draw(0); };
    img.src = src;
    images[lang] = buffer;
  }
  let lang = currentLang();
  document.addEventListener('langchange', (e) => { lang = e.detail.lang; if (still) draw(0); });

  for (const c of canvases) {
    c.width = W * scale;
    c.height = (H + PAD * 2) * scale;
    c.style.width = `${W}px`;
    c.style.height = `${H + PAD * 2}px`;
  }

  function draw(time) {
    const img = images[lang] ?? images.es;
    if (!img.ready) return;
    for (const c of canvases) {
      if (!c.offsetParent) continue;   // botón oculto: nada que pintar
      const ctx = c.getContext('2d');
      const w = fw, h = fh;
      ctx.clearRect(0, 0, w, c.height);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const phase = u * 7.5 - time * 4.2;
        const amp = (0.25 + 0.75 * u) * 1.5 * scale * (still ? 0 : 1);
        const y = PAD * scale + Math.sin(phase) * amp;
        ctx.drawImage(img, x, 0, 1, h, x, y, 1, h);
        // Luz y sombra en los pliegues: la cara que mira arriba se aclara y la otra se oscurece.
        const light = Math.cos(phase) * (0.25 + 0.75 * u) * (still ? 0 : 1);
        ctx.fillStyle = light > 0 ? `rgba(255,255,255,${(light * 0.18).toFixed(3)})` : `rgba(0,0,10,${(-light * 0.22).toFixed(3)})`;
        ctx.fillRect(x, y, 1, h);
      }
    }
  }

  if (still) return;
  const loop = (now) => { requestAnimationFrame(loop); if (!document.hidden) draw(now / 1000); };
  requestAnimationFrame(loop);
}
