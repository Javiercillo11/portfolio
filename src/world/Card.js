import * as THREE from 'three';
import { Text } from 'troika-three-text';
import { cardFonts } from '../content/fonts.js';
import { palette, params } from '../content/theme.js';
import cardVert from '../shaders/card.vert';
import cardFrag from '../shaders/card.frag';
import bodyFrag from '../shaders/cardBody.frag';

const W = params.card.width;
const H = params.card.height;
const PAD = 0.16;
const FLOAT = 0.2;    // separación entre el vidrio y el título: flota por delante
// Capas del título entre él y el vidrio: de frente casi se tapan (un fino desfase de color);
// al girar la tarjeta se separan y el título se ve en láminas, como en un holograma.
const LAYERS = [
  { color: '#35e0ff', dz: 0.035, dx: -0.006, a: 0.55 },
  { color: '#ff5fa8', dz: 0.07, dx: 0.006, a: 0.4 },
  { color: '#9fb4ff', dz: 0.105, dx: -0.003, a: 0.28 },
  { color: '#6fe0c0', dz: 0.14, dx: 0.003, a: 0.18 },
];

function makeText({ font, size, color, anchorX = 'left', anchorY = 'top', spacing = 0, maxWidth }) {
  const text = new Text();
  text.font = font;
  text.fontSize = size;
  text.color = color;
  text.anchorX = anchorX;
  text.anchorY = anchorY;
  text.letterSpacing = spacing;
  text.lineHeight = 1.45;
  if (maxWidth) text.maxWidth = maxWidth;
  text.material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  text.renderOrder = 3;
  return text;
}

/* Una tarjeta: canto de vidrio, cara con borde emisivo y textos. */
export class Card {
  constructor(index, shared) {
    this.index = index;
    this.group = new THREE.Group();   // posición en el mundo (hélice o detalle)
    this.tilt = new THREE.Group();    // inclinación por hover
    this.group.add(this.tilt);
    this.hover = 0;
    this.textAlpha = 0;

    this.uniforms = {
      uSize: { value: new THREE.Vector2(W, H) }, uRadius: { value: 0.13 },
      uScene: shared.uScene, uRes: shared.uRes, uMouse: { value: new THREE.Vector2(9, 9) },
      uDetail: { value: 0 }, uCalm: { value: 0 }, uHasPhoto: { value: 0 }, uPhoto: { value: shared.blank },
      uHasCover: { value: 0 }, uCover: { value: shared.blank }, uBand: { value: 1 },
      uGlow: { value: new THREE.Color(palette.blue500).lerp(new THREE.Color(palette.cyan400), 0.35) },
      uTint: { value: new THREE.Color(palette.blue500) }, uTintB: { value: new THREE.Color(palette.violet) }, uKind: { value: index },
      uFocus: { value: 0 }, uOpacity: { value: 0 }, uHover: { value: 0 }, uTime: shared.uTime,
    };
    this.face = new THREE.Mesh(shared.faceGeo, new THREE.ShaderMaterial({
      vertexShader: cardVert, fragmentShader: cardFrag, uniforms: this.uniforms, transparent: true, side: THREE.DoubleSide,
      defines: { GLASS_TAPS: shared.lean ? 8 : 16 },
    }));
    this.face.renderOrder = 2;
    this.face.userData.card = index;

    this.body = new THREE.Mesh(shared.bodyGeo, new THREE.ShaderMaterial({
      vertexShader: cardVert, fragmentShader: bodyFrag, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.body.position.z = -0.025;   // la cara delantera de la losa, justo detrás del vidrio
    this.body.renderOrder = 1;

    // Solo el título, centrado: la previsualización ocupa toda la tarjeta cuando está en el centro.
    this.title = makeText({ font: cardFonts.title, size: 0.26, color: '#e4eefb', anchorX: 'center', anchorY: 'middle', spacing: 0.02, maxWidth: W - PAD * 2 });
    this.title.textAlign = 'center';
    this.title.lineHeight = 1.1;
    this.title.position.set(0, 0, 0.012);
    this.title.position.z = FLOAT;
    this.layers = LAYERS.map((l) => {
      const t = makeText({ font: cardFonts.title, size: 0.26, color: l.color, anchorX: 'center', anchorY: 'middle', spacing: 0.02, maxWidth: W - PAD * 2 });
      t.textAlign = 'center';
      t.lineHeight = 1.1;
      t.position.set(l.dx, 0, FLOAT - l.dz);
      t.renderOrder = 2.6;
      t.material.blending = THREE.AdditiveBlending;
      return t;
    });
    this.texts = [this.title, ...this.layers];

    this.tilt.add(this.body, this.face, ...this.texts);
  }

  setContent({ title, keepCase, noTitle }) {
    // Las marcas conservan su grafía (cLoak Studios); el resto de títulos va en mayúsculas.
    // Con logo en 3D (noTitle) la portada no lleva título.
    this.title.text = noTitle ? '' : keepCase ? title : title.toUpperCase();
    for (const l of this.layers) l.text = this.title.text;
    return Promise.all(this.texts.map((t) => new Promise((done) => t.sync(done))));
  }

  /* focus: cercanía a la tarjeta activa · opacity: visibilidad · facing: 1 si mira a la cámara. */
  apply(focus, opacity, facing, pointer, dt, hovered, detail, ndot = 1) {
    this.hover = THREE.MathUtils.damp(this.hover, hovered ? 1 : 0, 8, dt);
    const u = this.uniforms;
    u.uFocus.value = focus;
    u.uOpacity.value = opacity;
    u.uHover.value = this.hover;
    // detail: 0 en la hélice, 1 cuando esta tarjeta es la pantalla del detalle.
    const screen = THREE.MathUtils.smoothstep(detail, 0.55, 1);
    u.uDetail.value = screen;
    this.group.visible = opacity > 0.01;

    const textAlpha = opacity * facing * (1 - THREE.MathUtils.smoothstep(detail, 0.15, 0.5));
    this.textAlpha = textAlpha;   // lo usa el logo 3D de cLoak Studios, que hace de título
    this.title.fillOpacity = textAlpha * (0.45 + 0.55 * focus);
    // Las capas se ven más cuanto más de lado está la tarjeta (de frente apenas asoman; de espaldas, nada).
    const side = 1 - THREE.MathUtils.smoothstep(ndot, 0.3, 0.9);
    const layerAlpha = opacity * THREE.MathUtils.smoothstep(ndot, -0.02, 0.12) * (1 - THREE.MathUtils.smoothstep(detail, 0.15, 0.5));
    this.layers.forEach((t, k) => { t.fillOpacity = layerAlpha * LAYERS[k].a * (0.04 + 0.55 * side); });
    for (const t of this.texts) t.visible = t.fillOpacity > 0.01;

    // Paralaje: la tarjeta centrada sigue al ratón con una inclinación leve aunque no esté encima; con el ratón
    // encima se inclina más y avanza un poco. (pointer ya llega suavizado y a cero con movimiento reducido.)
    const still = 1 - screen;   // como pantalla del detalle no se inclina
    const lean = (0.07 * focus * focus + 0.1 * this.hover) * still;
    this.tilt.rotation.y = pointer.x * lean * 1.4;
    this.tilt.rotation.x = -pointer.y * lean;
    this.tilt.position.z = 0.15 * this.hover * still;
  }
}
