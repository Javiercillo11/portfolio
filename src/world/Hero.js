import * as THREE from 'three';
import { Text } from 'troika-three-text';
import { cardFonts } from '../content/fonts.js';
import { params } from '../content/theme.js';

/* Portada: una capa aparte (fondo de estrellas + texto) que se pinta en su propia textura.
   El postproceso la superpone a la escena y la retira con un corte que sube por la pantalla (ver WipeEffect en PostFX):
   no se funde, se quita, y debajo la columna y las tarjetas ya están en su sitio.
   El texto es WebGL (troika) para que el corte lo rasgue igual que al fondo; sale de #hero-copy, ya traducido. */
const veilVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// La misma bruma que el postproceso echa sobre el fondo lejano (FogEffect), para que la portada tenga su mismo ambiente.
const veilFrag = /* glsl */ `
uniform vec3 uFogA, uFogB;
uniform float uMax;
varying vec2 vUv;
void main() {
  vec3 fogc = mix(uFogB, uFogA, smoothstep(0.15, 0.95, vUv.y * 0.75 + (1.0 - vUv.x) * 0.45));
  fogc *= 0.25 + 0.95 * pow(1.0 - vUv.x * 0.8, 1.5);
  gl_FragColor = vec4(fogc, uMax);
}`;

/* Agua bajo el ratón: una superficie de ondas (ecuación de onda sobre una textura pequeña, r = altura, g = altura anterior).
   Al mover el ratón se hunde el agua a lo largo de su recorrido, como al pasar la mano: queda una estela
   y las ondas se abren y se apagan solas. */
const rippleFrag = /* glsl */ `
uniform sampler2D uState;
uniform vec2 uTexel, uA, uB;
uniform float uForce, uAspect, uRadius;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(uState, vUv);
  float sum = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r + texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r
            + texture2D(uState, vUv + vec2(0.0, uTexel.y)).r + texture2D(uState, vUv - vec2(0.0, uTexel.y)).r;
  float h = (sum * 0.5 - c.g) * 0.972;
  vec2 p = vec2(vUv.x * uAspect, vUv.y), a = vec2(uA.x * uAspect, uA.y), b = vec2(uB.x * uAspect, uB.y);
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  float d = length(p - (a + ab * t));
  h -= uForce * exp(-d * d / (uRadius * uRadius));
  gl_FragColor = vec4(clamp(h, -2.0, 2.0), c.r, 0.0, 1.0);
}`;

class Ripples {
  constructor() {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.a = new THREE.WebGLRenderTarget(4, 4, opts);
    this.b = new THREE.WebGLRenderTarget(4, 4, opts);
    this.uniforms = {
      uState: { value: null }, uTexel: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2(-9, -9) },
      uB: { value: new THREE.Vector2(-9, -9) }, uForce: { value: 0 }, uAspect: { value: 1 }, uRadius: { value: 0.05 },   // huella ancha y blanda
    };
    this.scene = new THREE.Scene();
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: veilVert, fragmentShader: rippleFrag, uniforms: this.uniforms, depthTest: false, depthWrite: false,
    }));
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.camera = new THREE.Camera();
    this.last = null;
    this.stir = null;   // { ax, ay, bx, by, force } en uv: remueve el agua a lo largo de un segmento durante un fotograma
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
    // Empujón externo (las letras de la portada al caer): este fotograma manda él, no el ratón.
    if (this.stir) {
      const { ax, ay, bx, by, force, radius = 0.05 } = this.stir;
      this.stir = null;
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
    u.uA.value.set(this.last.x, this.last.y);
    u.uB.value.set(x, y);
    u.uForce.value = active ? Math.min(moved * 5, 0.2) : 0;
    this.last.x = x; this.last.y = y;
    u.uState.value = this.a.texture;
    renderer.setRenderTarget(this.b);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    [this.a, this.b] = [this.b, this.a];
  }
}

function makeText(font, hdr) {
  const t = new Text();
  t.font = font;
  t.anchorX = 'left';
  t.anchorY = 'top';
  t.material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false });
  // Por encima de 1: la imagen es HDR y el tono final (ACES) lo deja en blanco limpio.
  t.material.color.setRGB(hdr * 0.96, hdr * 0.98, hdr);
  t.renderOrder = 2;
  t.frustumCulled = false;
  return t;
}

export class Hero {
  constructor(store, fog) {
    this.store = store;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    this.camera.position.z = 1;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });

    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      vertexShader: veilVert, fragmentShader: veilFrag, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uFogA: fog.get('uFogA'), uFogB: fog.get('uFogB'), uMax: fog.get('uMax') },
    }));
    veil.frustumCulled = false;
    veil.renderOrder = 0;

    // El nombre, grande, y el lema en una línea pequeña debajo y a la derecha.
    this.copy = new THREE.Group();
    this.title = makeText(cardFonts.title, 1.7);
    this.title.letterSpacing = 0.01;
    this.tag = makeText(cardFonts.text, 1.25);
    this.tag.letterSpacing = 0.1;
    for (const t of [this.title, this.tag]) { t.lineHeight = 1.0; t.whiteSpace = 'nowrap'; }
    this.texts = [this.title, this.tag];
    this.copy.add(...this.texts);
    this.scene.add(veil, this.copy);
    this.ripples = new Ripples();
    this.size = new THREE.Vector2(1, 1);
    this.setContent();
  }

  /* Textos del documento (#hero-copy), ya en el idioma activo. */
  setContent() {
    const get = (k) => document.querySelector(`#hero-copy [data-k="${k}"]`)?.textContent.trim() ?? '';
    this.title.text = get('name').toUpperCase();
    this.tag.text = get('tag').toUpperCase();
    this.layout();
  }

  /* Unidades = píxeles CSS, origen en el centro. El nombre a la izquierda, algo por encima del centro,
     y el lema pequeño debajo, hacia la derecha (bajo el nombre, alineado con él, en pantallas estrechas). */
  resize(w, h, pixelRatio) {
    this.size.set(w, h);
    this.rt.setSize(Math.ceil(w * pixelRatio), Math.ceil(h * pixelRatio));
    this.ripples.resize(w, h);
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.camera.updateProjectionMatrix();
    this.layout();
  }

  layout() {
    const { x: w, y: h } = this.size;
    const wide = w > 860 && w > h;
    const left = -w / 2 + (wide ? w * 0.098 : Math.max(20, w * 0.07));
    const size = wide ? Math.min(h * 0.13, w * 0.07) : Math.min((w - (left + w / 2) * 2) / 8.6, h * 0.075);
    const small = THREE.MathUtils.clamp(w * 0.0105, 10, 15);
    const top = size / 2 + h * 0.055;
    this.title.fontSize = size;
    this.title.position.set(left, top, 0);
    this.tag.fontSize = small;
    this.tag.position.set(wide ? -w / 2 + w * 0.62 : left, top - size * (wide ? 1.45 : 1.5), 0);
    for (const t of this.texts) t.sync();
  }

  /* Resuelve cuando los textos tienen ya su geometría (troika no avisa si no había nada pendiente). */
  ready() {
    return Promise.all(this.texts.map((t) => new Promise((done) => {
      if (t.textRenderInfo) { done(); return; }
      const on = () => { t.removeEventListener('synccomplete', on); done(); };
      t.addEventListener('synccomplete', on);
      t.sync();
    })));
  }

  /* Pinta la capa: el fondo liso de la escena (sin estrellas, columna ni tarjetas), la bruma y el texto.
     hidden: lo que no forma parte de la portada · pointer: ratón en NDC, para el agua. */
  render(renderer, scene, camera, hidden, dome, pointer) {
    const s = this.store;
    // Al irse, el texto sube con el scroll; al volver (final del recorrido) entra desde abajo hasta su sitio.
    const away = s.browse * params.hero.rise * this.size.y;
    this.copy.position.y = s.heroSide ? -away : away;
    // Entrada: primero el nombre y después el lema, poco a poco.
    this.title.fillOpacity = s.intro.hud;
    this.tag.fillOpacity = s.intro.sub;

    const shown = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const colour = dome.uColor.value;
    dome.uColor.value = s.intro.stars * 0.2;   // la portada, casi negra; la escena de debajo tiene más color
    const auto = renderer.autoClear;
    renderer.setRenderTarget(this.rt);
    renderer.autoClear = true;
    renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
    renderer.setRenderTarget(null);
    dome.uColor.value = colour;
    hidden.forEach((o, i) => { o.visible = shown[i]; });
  }
}
