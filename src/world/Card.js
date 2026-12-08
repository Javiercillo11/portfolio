import * as THREE from 'three';
import { Text } from 'troika-three-text';
import fontRegular from '@fontsource/departure-mono/files/departure-mono-latin-400-normal.woff?url';
import { palette, params } from '../content/theme.js';
import cardVert from '../shaders/card.vert';
import cardFrag from '../shaders/card.frag';
import bodyFrag from '../shaders/cardBody.frag';

const W = params.card.width;
const H = params.card.height;
const PAD = 0.16;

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
      uSize: { value: new THREE.Vector2(W, H) }, uRadius: { value: 0.1 },
      uGlow: { value: new THREE.Color(palette.blue500).lerp(new THREE.Color(palette.cyan400), 0.35) },
      uTint: { value: new THREE.Color(palette.blue500) },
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
    this.body.position.z = -0.045;
    this.body.renderOrder = 1;

    this.label = makeText({ font: fontRegular, size: 0.075, color: palette.cyan400, spacing: 0.18 });
    this.label.position.set(-W / 2 + PAD, H / 2 - PAD, 0.012);
    this.title = makeText({ font: fontRegular, size: 0.25, color: '#c4d8ff', anchorY: 'bottom', spacing: 0.02 });
    this.title.position.set(-W / 2 + PAD, -0.2, 0.012);
    this.sub = makeText({ font: fontRegular, size: 0.064, color: '#8fb0e6', maxWidth: W - PAD * 2 });
    this.sub.position.set(-W / 2 + PAD, -0.27, 0.012);
    this.open = makeText({ font: fontRegular, size: 0.06, color: palette.core, anchorX: 'right', spacing: 0.16 });
    this.open.position.set(W / 2 - PAD, H / 2 - PAD, 0.012);
    this.texts = [this.label, this.title, this.sub, this.open];

    this.tilt.add(this.body, this.face, ...this.texts);
  }

  setContent({ label, title, sub, open }) {
    this.label.text = label;
    this.title.text = title.toUpperCase();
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
    this.group.visible = opacity > 0.01;

    const textAlpha = opacity * facing;
    this.label.fillOpacity = textAlpha;
    this.title.fillOpacity = textAlpha * (0.45 + 0.55 * focus);
    this.sub.fillOpacity = textAlpha * THREE.MathUtils.smoothstep(focus, 0.3, 0.9);
    this.open.fillOpacity = textAlpha * THREE.MathUtils.smoothstep(focus, 0.8, 1) * (0.55 + 0.45 * this.hover) * (1 - detail);
    for (const t of this.texts) t.visible = t.fillOpacity > 0.01;

    // La tarjeta se inclina hacia el ratón y avanza un poco.
    this.tilt.rotation.y = pointer.x * 0.14 * this.hover;
    this.tilt.rotation.x = -pointer.y * 0.1 * this.hover;
    this.tilt.position.z = 0.15 * this.hover;
  }
}
