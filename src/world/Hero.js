import * as THREE from 'three';
import { Text } from 'troika-three-text';
import { heroFonts } from '../content/fonts.js';
import { params } from '../content/theme.js';

/* Portada: el texto que flota en la superficie del agua, pintado en su propia textura (con transparencia).
   El postproceso (WipeEffect en PostFX) pone debajo la escena vista a través del agua y lo retira todo con la zambullida.
   El texto es WebGL (troika) para que las ondas lo deformen igual que al agua; sale de #hero-copy, ya traducido. */
const veilVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/* Agua bajo el ratón: una superficie de ondas (ecuación de onda sobre una textura pequeña, r = altura, g = altura anterior).
   Al mover el ratón se hunde el agua a lo largo de su recorrido, como al pasar la mano: queda una estela
   y las ondas se abren y se apagan solas. */
const rippleFrag = /* glsl */ `
uniform sampler2D uState;
uniform vec2 uTexel, uA, uB;
uniform float uForce, uAspect, uRadius, uHold;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uState, vUv);
  float sum = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r + texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r
            + texture2D(uState, vUv + vec2(0.0, uTexel.y)).r + texture2D(uState, vUv - vec2(0.0, uTexel.y)).r;
  // uHold: solo se hunde el agua, sin avanzar la onda (para varios golpes en el mismo fotograma).
  float h = mix((sum * 0.5 - c.g) * 0.972, c.r, uHold);
  vec2 p = vec2(vUv.x * uAspect, vUv.y), a = vec2(uA.x * uAspect, uA.y), b = vec2(uB.x * uAspect, uB.y);
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  float d = length(p - (a + ab * t));
  h -= uForce * exp(-d * d / (uRadius * uRadius));
  gl_FragColor = vec4(clamp(h, -2.0, 2.0), mix(c.r, c.g, uHold), 0.0, 1.0);
}`;

const CALM = 300;

class Ripples {
  constructor() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(4, 4, opts);
    this.b = new THREE.WebGLRenderTarget(4, 4, opts);
    this.uniforms = {
      uState: { value: null }, uTexel: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2(-9, -9) },
      uB: { value: new THREE.Vector2(-9, -9) }, uForce: { value: 0 }, uHold: { value: 0 }, uAspect: { value: 1 }, uRadius: { value: 0.085 },   // huella ancha y blanda: la estela del ratón es una onda larga, no una raya
    };
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: veilVert, fragmentShader: rippleFrag, uniforms: this.uniforms, depthTest: false, depthWrite: false,
    }));
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.Camera();
    this.last = null;
    this.idle = 0;      // fotogramas seguidos sin que nada toque el agua
    this.stir = null;   // { ax, ay, bx, by, force } en uv: remueve el agua a lo largo de un segmento durante un fotograma
    this.pokes = [];    // { x, y, radius, force } en uv: golpes puntuales (salpicaduras de la entrada); caben varios por fotograma
  }

  get texture() { return this.a.texture; }

  resize(w, h) {
    const sw = 288;
    const sh = THREE.MathUtils.clamp(Math.round((sw * h) / w), 96, 640);
    this.a.setSize(sw, sh);
    this.b.setSize(sw, sh);
    this.uniforms.uTexel.value.set(1 / sw, 1 / sh);
    this.uniforms.uAspect.value = w / h;
    this.fresh = true;   // texturas nuevas: hay que dejarlas a cero antes de usarlas
    this.idle = 0;
  }

  /* pointer: ratón en NDC. La fuerza sale de lo que se ha movido desde el fotograma anterior. */
  step(renderer, pointer, active) {
    const u = this.uniforms;
    if (this.fresh) {
      this.fresh = false;
      const colour = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 1);
      for (const rt of [this.a, this.b]) { renderer.setRenderTarget(rt); renderer.clear(); }
      renderer.setClearColor(colour, alpha);
    }
    // Golpes puntuales: cada uno hunde (o levanta, con fuerza negativa) su punto sin avanzar la onda.
    if (this.pokes.length) {
      this.idle = 0;
      const r0 = u.uRadius.value;
      u.uHold.value = 1;
      for (const p of this.pokes) {
        u.uRadius.value = p.radius;
        u.uA.value.set(p.x, p.y);
        u.uB.value.set(p.x, p.y);
        u.uForce.value = p.force;
        u.uState.value = this.a.texture;
        renderer.setRenderTarget(this.b);
        renderer.render(this.scene, this.camera);
        [this.a, this.b] = [this.b, this.a];
      }
      renderer.setRenderTarget(null);
      this.pokes.length = 0;
      u.uHold.value = 0;
      u.uRadius.value = r0;
    }
    // Empujón externo (las letras de la portada al caer): este fotograma manda él, no el ratón.
    if (this.stir) {
      const { ax, ay, bx, by, force, radius = 0.05 } = this.stir;
      this.stir = null;
      this.idle = 0;
      const r0 = u.uRadius.value;
      u.uRadius.value = radius;
      u.uA.value.set(ax, ay);
      u.uB.value.set(bx, by);
      u.uForce.value = force;
      u.uState.value = this.a.texture;
      renderer.setRenderTarget(this.b);
      renderer.render(this.scene, this.camera);
      renderer.setRenderTarget(null);
      [this.a, this.b] = [this.b, this.a];
      u.uRadius.value = r0;
      return;
    }
    const x = pointer.x * 0.5 + 0.5;
    const y = pointer.y * 0.5 + 0.5;
    if (!this.last) this.last = { x, y };
    const moved = Math.hypot((x - this.last.x) * u.uAspect.value, y - this.last.y);
    // Un movimiento muy rápido (o el ratón entrando por otro lado) no remueve todo el trayecto de golpe: dejaría una
    // zanja recta de lado a lado, que se ve como una línea que recorre la pantalla. Solo cuenta el último tramo, y más flojo.
    const reach = Math.min(1, 0.07 / Math.max(moved, 1e-6));
    u.uA.value.set(x - (x - this.last.x) * reach, y - (y - this.last.y) * reach);
    u.uB.value.set(x, y);
    u.uForce.value = active ? Math.min(moved * 4, 0.15) * (0.4 + 0.6 * reach) : 0;
    this.last.x = x; this.last.y = y;
    // Agua en calma: cada paso amortigua las ondas un 2,8 %; tras CALM fotogramas sin tocarla queda menos de una
    // milésima de la última onda y seguir simulando no cambia la imagen.
    this.idle = u.uForce.value > 0 ? 0 : this.idle + 1;
    if (this.idle > CALM) return;
    u.uState.value = this.a.texture;
    renderer.setRenderTarget(this.b);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    [this.a, this.b] = [this.b, this.a];
  }
}

/* color: [r, g, b] · hdr: por encima de 1, porque la imagen es HDR y el tono final (ACES) lo deja limpio. */
function makeText(font, color, hdr) {
  const t = new Text();
  t.font = font;
  t.anchorX = 'left';
  t.anchorY = 'bottom-baseline';
  t.lineHeight = 1.0;
  t.whiteSpace = 'nowrap';
  t.material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
  t.material.color.setRGB(color[0] * hdr, color[1] * hdr, color[2] * hdr);
  t.renderOrder = 2;
  t.frustumCulled = false;
  return t;
}

const IVORY = [0.965, 0.953, 0.933];   // blanco roto
const AMBER = [1.0, 0.7, 0.4];         // ámbar cálido, contra el agua fría (más saturado que en pantalla: el tono final lo aclara)
const MIST = [0.843, 0.875, 0.941];
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 4;
const WORD_TIME = 3;   // segundos que dura cada palabra de la frase

/* Texto de la portada, abajo a la izquierda: el nombre en blanco roto y el apellido en cursiva ámbar; debajo,
   una frase cuya última palabra va cambiando. Cada pieza es un texto aparte porque cambia la fuente o el color. */
export class Hero {
  constructor(store) {
    this.store = store;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.camera.position.z = 1;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });

    this.copy = new THREE.Group();
    this.first = makeText(heroFonts.regular, IVORY, 1.6);
    this.last = makeText(heroFonts.italic, AMBER, 1.1);
    this.lead = makeText(heroFonts.regular, MIST, 1.15);
    this.word = makeText(heroFonts.italicLight, AMBER, 1.0);
    this.first.letterSpacing = this.last.letterSpacing = -0.035;
    this.texts = [this.first, this.last, this.lead, this.word];
    this.copy.add(...this.texts);
    this.scene.add(this.copy);
    this.ripples = new Ripples();
    this.size = new THREE.Vector2(1, 1);
    this.words = [];
    this.wordIndex = -1;
    this.metrics = { left: 0, name: 0, role: 0, size: 1, small: 1 };
    this.setContent();
  }

  /* Textos del documento (#hero-copy), ya en el idioma activo. */
  setContent() {
    const get = (k) => document.querySelector(`#hero-copy [data-k="${k}"]`)?.textContent.trim() ?? '';
    const [first, ...rest] = get('name').split(' ');
    this.first.text = first;
    this.last.text = rest.join(' ');
    this.lead.text = get('lead');
    this.words = ['w1', 'w2', 'w3'].map(get).filter(Boolean);
    this.wordIndex = -1;
    this.word.text = this.words[0] ?? '';
    this.layout();
  }

  /* Unidades = píxeles CSS, origen en el centro. */
  resize(w, h, pixelRatio) {
    this.size.set(w, h);
    this.rt.setSize(Math.ceil(w * pixelRatio), Math.ceil(h * pixelRatio));
    this.ripples.resize(w, h);
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  /* Todo va por línea base: la de la frase a un 23 % del alto desde abajo y la del nombre encima.
     En pantallas estrechas el nombre se ajusta al ancho. */
  layout() {
    const { x: w, y: h } = this.size;
    const wide = w > 860 && w > h;
    const margin = wide ? w * 0.09 : Math.max(22, w * 0.07);
    const size = wide ? Math.min(w * 0.1, h * 0.21) : Math.min((w - margin * 2) / 5.3, h * 0.11);
    const small = Math.max(size * 0.21, 16);
    const role = -h / 2 + h * 0.235;
    this.metrics = { left: -w / 2 + margin, name: role + small * 2.1, role, size, small };
    this.first.fontSize = this.last.fontSize = size;
    this.lead.fontSize = this.word.fontSize = small;
    for (const t of this.texts) t.sync();
  }

  /* Resuelve cuando cada texto tiene su fuente cargada y su geometría hecha (troika no avisa si no había nada pendiente). */
  ready() {
    return Promise.all(this.texts.map((t) => new Promise((done) => {
      if (t.textRenderInfo) { done(); return; }
      const on = () => { t.removeEventListener('synccomplete', on); done(); };
      t.addEventListener('synccomplete', on);
      t.sync();
    })));
  }

  /* Coloca las piezas (cada una empieza donde acaba la anterior) y anima la entrada y el cambio de palabra.
     Las que suben lo hacen desde detrás de una máscara a la altura de su línea, como si salieran del agua. */
  place(time) {
    const s = this.store;
    const { left, name, role, size, small } = this.metrics;
    const width = (t) => t.textRenderInfo?.blockBounds[2] ?? 0;
    const rise = (t, x, base, fs, k) => {
      const off = -(1 - k) * fs * 1.15;
      t.position.set(x, base + off, 0);
      t.clipRect = [-1e5, -fs * 0.3 - off, 1e5, fs * 1.4 - off];
      t.fillOpacity = k > 0 ? 1 : 0;
    };
    // Entrada: sube el nombre, después el apellido; la frase llega al final.
    rise(this.first, left, name, size, easeOut(s.intro.hud / 0.7));
    rise(this.last, left + width(this.first) + size * 0.2, name, size, easeOut((s.intro.hud - 0.3) / 0.7));
    this.lead.position.set(left, role, 0);
    this.lead.fillOpacity = s.intro.sub;

    // La última palabra cambia cada pocos segundos: la que hay se va por arriba y la siguiente sube desde abajo.
    const n = this.words.length;
    let k = s.intro.sub;
    let offset = 0;
    if (n > 1 && !s.reducedMotion && s.intro.sub >= 1) {
      const t = time / WORD_TIME;
      const index = Math.floor(t) % n;
      if (index !== this.wordIndex) { this.wordIndex = index; this.word.text = this.words[index]; this.word.sync(); }
      const phase = (t % 1) * WORD_TIME;
      const out = easeOut((phase - (WORD_TIME - 0.45)) / 0.45);
      k = easeOut(phase / 0.6) * (1 - out);
      offset = out;
    }
    const x = left + width(this.lead) + small * 0.26;
    if (offset > 0) {
      const off = offset * small * 1.15;
      this.word.position.set(x, role + off, 0);
      this.word.clipRect = [-1e5, -small * 0.3 - off, 1e5, small * 1.05 - off];
      this.word.fillOpacity = 1;
    } else {
      rise(this.word, x, role, small, k);
    }
  }

  /* Pinta el texto en su textura, sobre transparente. */
  render(renderer, time) {
    const s = this.store;
    this.place(time);
    // Al irse, el texto sube con el scroll; al volver (final del recorrido) entra desde abajo hasta su sitio.
    const away = s.browse * params.hero.rise * this.size.y;
    this.copy.position.y = s.heroSide ? -away : away;

    const colour = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const auto = renderer.autoClear;
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
    renderer.setClearColor(colour, alpha);
    renderer.setRenderTarget(null);
  }
}
