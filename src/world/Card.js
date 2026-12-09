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
const FLOAT = 0.07;   // separación entre el vidrio y el texto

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

    this.uniforms = {
      uSize: { value: new THREE.Vector2(W, H) }, uRadius: { value: 0.13 },
      uScene: shared.uScene, uRes: shared.uRes, uMouse: { value: new THREE.Vector2(9, 9) },
      uDetail: { value: 0 }, uCalm: { value: 0 }, uHasPhoto: { value: 0 }, uPhoto: { value: shared.blank },
      uHasCover: { value: 0 }, uCover: { value: shared.blank },
      uGlow: { value: new THREE.Color(palette.blue500).lerp(new THREE.Color(palette.cyan400), 0.35) },
      uTint: { value: new THREE.Color(palette.blue500) }, uTintB: { value: new THREE.Color(palette.violet) }, uKind: { value: index },
      uFocus: { value: 0 }, uOpacity: { value: 0 }, uHover: { value: 0 }, uTime: shared.uTime,
    };
    this.face = new THREE.Mesh(shared.faceGeo, new THREE.ShaderMaterial({
      vertexShader: cardVert, fragmentShader: cardFrag, uniforms: this.uniforms, transparent: true, side: THREE.DoubleSide,
    }));
    this.face.renderOrder = 2;
    this.face.userData.card = index;

    this.body = new THREE.Mesh(shared.bodyGeo, new THREE.ShaderMaterial({
      vertexShader: cardVert, fragmentShader: bodyFrag, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.body.position.z = -0.075;
    this.body.renderOrder = 1;

    this.label = makeText({ font: cardFonts.text, size: 0.062, color: palette.cyan400, spacing: 0.14 });
    this.label.position.set(-W / 2 + PAD, H / 2 - PAD, 0.012);
    this.title = makeText({ font: cardFonts.title, size: 0.22, color: '#c4d8ff', anchorY: 'bottom', spacing: 0.01 });
    this.title.position.set(-W / 2 + PAD, -0.2, 0.012);
    this.sub = makeText({ font: cardFonts.text, size: 0.054, color: '#8fb0e6', maxWidth: W - PAD * 2 });
    this.sub.position.set(-W / 2 + PAD, -0.27, 0.012);
    this.open = makeText({ font: cardFonts.text, size: 0.05, color: palette.core, anchorX: 'right', spacing: 0.12 });
    this.open.position.set(W / 2 - PAD, H / 2 - PAD, 0.012);
    // Copias del título en turquesa y violeta: en las tarjetas no activas se separan y tiemblan.
    this.ghosts = ['#35e0ff', '#a05bff'].map((color) => {
      const g = makeText({ font: cardFonts.title, size: 0.22, color, anchorY: 'bottom', spacing: 0.01 });
      g.renderOrder = 2.5;
      return g;
    });
    this.texts = [this.label, this.title, this.sub, this.open, ...this.ghosts];
    // El texto flota por delante del vidrio: al girar la tarjeta se nota el paralaje.
    for (const t of this.texts) t.position.z = FLOAT;
    this.glitch = 0;
    this.glitchClock = 0;

    this.tilt.add(this.body, this.face, ...this.texts);
  }

  setContent({ label, title, sub, open, keepCase, noTitle }) {
    this.label.text = label;
    // Las marcas conservan su grafía (cLoak Studios); el resto de títulos va en mayúsculas.
    // Con logo en 3D (noTitle) la portada no lleva título.
    this.title.text = noTitle ? '' : keepCase ? title : title.toUpperCase();
    for (const g of this.ghosts) g.text = this.title.text;
    this.sub.text = sub;
    this.open.text = `[ ${open.toUpperCase()} ]`;
    return Promise.all(this.texts.map((t) => new Promise((done) => t.sync(done))));
  }

  /* focus: cercanía a la tarjeta activa · opacity: visibilidad · facing: 1 si mira a la cámara. */
  apply(focus, opacity, facing, pointer, dt, hovered, detail) {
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
    this.label.fillOpacity = textAlpha;
    this.title.fillOpacity = textAlpha * (0.45 + 0.55 * focus);
    this.sub.fillOpacity = textAlpha * THREE.MathUtils.smoothstep(focus, 0.3, 0.9);
    this.open.fillOpacity = textAlpha * THREE.MathUtils.smoothstep(focus, 0.8, 1) * (0.55 + 0.45 * this.hover);
    // Interferencia: fuerte lejos del foco, un chispazo breve al activarse.
    this.glitchClock -= dt;
    if (this.glitchClock <= 0) {
      this.glitchClock = 0.05 + Math.random() * 0.07;
      this.glitch = Math.random();
    }
    const away = 1 - THREE.MathUtils.smoothstep(focus, 0.55, 0.98);
    const split = away * (0.02 + 0.07 * this.glitch);
    this.ghosts.forEach((g, k) => {
      const dir = k ? 1 : -1;
      g.position.set(this.title.position.x + dir * split, this.title.position.y + dir * away * 0.012 * (this.glitch - 0.5), FLOAT - 0.004);
      g.fillOpacity = textAlpha * away * 0.75;
    });
    this.title.position.x = -W / 2 + PAD + away * (this.glitch - 0.5) * 0.02;
    for (const t of this.texts) t.visible = t.fillOpacity > 0.01;

    // La tarjeta se inclina hacia el ratón y avanza un poco.
    const still = 1 - screen;   // como pantalla del detalle no se inclina
    this.tilt.rotation.y = pointer.x * 0.14 * this.hover * still;
    this.tilt.rotation.x = -pointer.y * 0.1 * this.hover * still;
    this.tilt.position.z = 0.15 * this.hover * still;
  }
}
