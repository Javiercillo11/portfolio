import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ChromaticAberrationEffect,
  VignetteEffect, ToneMappingEffect, ToneMappingMode, Effect, BlendFunction,
} from 'postprocessing';
import { params, sectionTones } from '../content/theme.js';

const gradeFrag = /* glsl */ `
uniform vec3 uTint;
uniform float uMix;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Detalle: la escena se oscurece y vira al tono de la sección, con líneas de escaneo.
  vec3 g = mix(c * 0.5, uTint * l * 1.6, 0.55);
  float scan = 1.0 - 0.1 * uMix * step(0.5, fract(uv.y * resolution.y * 0.25));
  c = mix(c, g, uMix) * scan;
  float n = fract(sin(dot(uv * resolution + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) * 0.012 * (0.5 + l);
  outputColor = vec4(max(c, 0.0), inputColor.a);
}`;

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', gradeFrag, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map([['uTint', new THREE.Uniform(new THREE.Color('#1e5df6'))], ['uMix', new THREE.Uniform(0)]]),
    });
  }
}

/* Postproceso en HDR: bloom → aberración por velocidad → viraje → viñeta → ACES. */
export class PostFX {
  constructor(renderer, scene, camera, store, quality) {
    this.store = store;
    renderer.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: quality.low ? 0 : 4,
    });
    this.composer.addPass(new RenderPass(scene, camera));

    const b = params.bloom;
    this.bloom = new BloomEffect({
      intensity: b.intensity, luminanceThreshold: b.threshold, luminanceSmoothing: b.smoothing,
      mipmapBlur: true, radius: b.radius,
    });
    this.composer.addPass(new EffectPass(camera, this.bloom));

    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.25,
    });
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(camera, this.aberration, this.grade, this.vignette, tone));
    this.tint = this.grade.uniforms.get('uTint').value;
  }

  resize(width, height) { this.composer.setSize(width, height); }

  render(dt) {
    const s = this.store;
    const ca = 0.0004 + Math.abs(s.velocity) * 0.0022;
    this.aberration.offset.set(ca, ca * 0.6);
    if (s.detailIndex >= 0) this.tint.set(sectionTones[s.detailIndex % sectionTones.length]);
    this.grade.uniforms.get('uMix').value = s.detail;
    this.composer.render(dt);
  }
}
