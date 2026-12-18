import * as THREE from 'three';
import { Text } from 'troika-three-text';
import { cardFonts } from '../content/fonts.js';
import { params } from '../content/theme.js';

/* Portada: una bienvenida escrita dentro de la escena, entre las vértebras sueltas. No es una capa encima:
   es un rótulo en el espacio, con la tipografía y los colores de las tarjetas (Kode Mono para el título,
   Martian Mono para la frase). Está quieto en pantalla, flotando apenas; al entrar en la escena se apaga.
   Sale de #hero-copy, ya traducido. */
const TITLE = '#e4eefb';   // el blanco azulado de los títulos de las tarjetas
const SOFT = '#8fb0e6';    // azul apagado del texto del HUD
const ACCENT = '#35e0ff';  // cian de las capas de color de los títulos
const WORD_TIME = 3;       // segundos que dura cada palabra de la frase
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 4;

function makeText(font, color, spacing) {
  const t = new Text();
  t.font = font;
  t.anchorX = 'center';
  t.anchorY = 'bottom-baseline';
  t.letterSpacing = spacing;
  t.whiteSpace = 'nowrap';
  // Sin escribir profundidad, pero comparándola: las vértebras que pasan por delante lo tapan.
  t.material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  // Por encima de 1: la imagen es HDR y el tono final (ACES) lo deja en el blanco de las tarjetas, con algo de halo.
  t.material.color.set(color).multiplyScalar(1.7);
  t.frustumCulled = false;
  return t;
}

export class Cover {
  constructor(store) {
    this.store = store;
    this.group = new THREE.Group();
    // Título pequeño y muy espaciado, como un subtítulo de cine: la escena es la protagonista.
    this.line1 = makeText(cardFonts.title, TITLE, 0.3);
    this.line2 = makeText(cardFonts.title, TITLE, 0.3);
    this.lead = makeText(cardFonts.text, SOFT, 0.06);
    this.word = makeText(cardFonts.text, ACCENT, 0.06);
    this.lead.anchorX = this.word.anchorX = 'left';
    this.texts = [this.line1, this.line2, this.lead, this.word];
    // Sondas sin escena: miden la palabra más ancha para que el arranque de la frase no se mueva al cambiar de palabra.
    this.probe = makeText(cardFonts.text, SOFT, 0.06);
    this.probe.anchorX = 'left';
    this.wordWidth = 0;
    this.group.add(...this.texts);
    this.words = [];
    this.wordIndex = -1;
    this.aspect = 1;
    this.tan = Math.tan(THREE.MathUtils.degToRad(params.browseFov / 2));
    this.dir = new THREE.Vector3();
    this.setContent();
  }

  /* Textos del documento (#hero-copy), ya en el idioma activo. */
  setContent() {
    const get = (k) => document.querySelector(`#hero-copy [data-k="${k}"]`)?.textContent.trim() ?? '';
    this.parts = [get('welcome1').toUpperCase(), get('welcome2').toUpperCase()];
    this.lead.text = get('lead').toUpperCase();
    this.words = ['w1', 'w2', 'w3'].map((k) => get(k).toUpperCase()).filter(Boolean);
    this.wordIndex = -1;
    this.word.text = this.words[0] ?? '';
    this.layout();
  }

  resize(aspect) { this.aspect = aspect; this.layout(); }

  /* En unidades de escena: el tamaño sale de lo que se ve a la distancia del rótulo, para que quepa en cualquier pantalla. */
  layout() {
    const high = 2 * params.cover.text * this.tan;
    const wide = high * this.aspect;
    // En una sola línea, en el centro; en pantallas estrechas, en dos para que no quede diminuto.
    this.two = this.aspect < 0.9;
    this.line1.text = this.two ? this.parts[0] : this.parts.join(' ');
    this.line2.text = this.two ? this.parts[1] : '';
    const longest = Math.max(this.line1.text.length, this.line2.text.length, 8);
    // El tope por ancho (wide * 0.023) es para pantallas apaisadas; en vertical lo deja diminuto, más pequeño que la frase.
    this.size = Math.min((wide * 0.86) / (longest * 0.92), this.two ? wide * 0.06 : wide * 0.023, high * 0.06);
    this.small = Math.max(this.size * 0.36, high * 0.013);
    // Líneas base, respecto al centro de la pantalla: título arriba, frase debajo. Los botones (HTML) van bajo la frase:
    // tools es la distancia del centro a su borde superior, como fracción del alto de la pantalla. En dos líneas, la
    // segunda (titleY - 1.35 size) queda donde iría la única: no pisa la frase.
    this.titleY = this.two ? this.size * 1.8 : this.size * 0.45;
    this.subY = -this.size * 0.75;
    this.tools = (-this.subY + this.small * 2.4) / high;
    this.line1.fontSize = this.line2.fontSize = this.size;
    this.lead.fontSize = this.word.fontSize = this.small;
    for (const t of this.texts) t.sync();
    this.measureWords();
  }

  /* Ancho de la palabra más larga, medido de una en una con una sonda. */
  measureWords() {
    const probe = this.probe;
    const token = (this.measureToken = (this.measureToken ?? 0) + 1);
    const words = [...this.words];
    let widest = 0;
    const next = () => {
      if (token !== this.measureToken) return;
      if (!words.length) { this.wordWidth = widest; return; }
      probe.text = words.shift();
      probe.fontSize = this.small;
      probe.sync(() => {
        widest = Math.max(widest, probe.textRenderInfo?.blockBounds[2] ?? 0);
        next();
      });
    };
    next();
  }

  /* Resuelve cuando cada texto tiene su fuente cargada y su geometría hecha. */
  ready() {
    return Promise.all(this.texts.map((t) => new Promise((done) => {
      if (t.textRenderInfo) { done(); return; }
      const on = () => { t.removeEventListener('synccomplete', on); done(); };
      t.addEventListener('synccomplete', on);
      t.sync();
    })));
  }

  /* El rótulo va sujeto a la cámara: no se mueve en pantalla aunque la cámara orbite o avance. Lo único que hace
     es flotar: un vaivén lento y muy corto, cada línea un poco a destiempo, como algo que se mece en el agua. */
  update(time, camera) {
    const s = this.store;
    const { size, small } = this;
    camera.getWorldDirection(this.dir);
    // En la caída de la entrada la cámara está más lejos (intro.dist) y alabeada (intro.roll): el rótulo se queda donde
    // estará al llegar, así que se ve pequeño y girado y crece según caemos.
    this.group.position.copy(camera.position).addScaledVector(this.dir, params.cover.text + s.intro.dist);
    this.group.quaternion.copy(camera.quaternion);
    this.group.rotateZ(-s.intro.roll);
    const t = s.reducedMotion ? 0 : time;
    const float = params.cover.float * size;
    const bob = (phase) => Math.sin(t * 0.55 + phase) * float + Math.sin(t * 0.31 + phase * 2.3) * float * 0.5;
    this.group.rotation.z += Math.sin(t * 0.23) * 0.004 * params.cover.float / 0.03;

    // Entrada: aparece la primera línea, después la segunda; la frase llega al final. Sin desplazamientos.
    this.line1.position.y = this.titleY + bob(0);
    this.line1.fillOpacity = easeOut(s.intro.hud / 0.7);
    this.line2.position.y = this.titleY - size * 1.35 + bob(0.9);
    this.line2.fillOpacity = easeOut((s.intro.hud - 0.3) / 0.7);

    // La última palabra cambia cada pocos segundos, con un fundido.
    const n = this.words.length;
    let k = s.intro.sub;
    if (n > 1 && !s.reducedMotion && s.intro.sub >= 1) {
      const t = time / WORD_TIME;
      const index = Math.floor(t) % n;
      if (index !== this.wordIndex) { this.wordIndex = index; this.word.text = this.words[index]; this.word.sync(); }
      const phase = (t % 1) * WORD_TIME;
      k = easeOut(phase / 0.5) * (1 - easeOut((phase - (WORD_TIME - 0.4)) / 0.4));
    }
    const width = (t) => t.textRenderInfo?.blockBounds[2] ?? 0;
    // Frase centrada bajo el título: la palabra empieza donde acaba el arranque.
    const gap = small * 0.7;
    // El ancho total es el de la palabra más larga, así el arranque ("Desarrollo") queda fijo en las tres frases.
    const total = width(this.lead) + gap + Math.max(this.wordWidth, width(this.word));
    const y = this.subY + bob(1.8);
    this.lead.position.set(-total / 2, y, 0);
    this.lead.fillOpacity = s.intro.sub;
    this.word.position.set(-total / 2 + width(this.lead) + gap, y, 0);
    this.word.fillOpacity = k;

    // Se apaga al empezar a entrar en la escena, sin moverse.
    const near = (1 - THREE.MathUtils.smoothstep(s.browse, 0.05, 0.4)) * (1 - s.detail);
    for (const t of this.texts) t.material.opacity = near;
    this.group.visible = near > 0.001 && s.browse < 1;
  }
}
