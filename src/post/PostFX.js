import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ChromaticAberrationEffect,
  VignetteEffect, ToneMappingEffect, ToneMappingMode, Effect, BlendFunction, DepthOfFieldEffect,
} from 'postprocessing';
import { params, sectionTones } from '../content/theme.js';

const gradeFrag = /* glsl */ `
uniform vec3 uTint;
uniform float uMix, uGrain;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // Detalle: la escena se oscurece y vira al tono de la sección, con líneas de escaneo.
  vec3 g = mix(c * 0.42, uTint * l * 1.5, 0.6);
  // Corrientes: vetas horizontales tenues que se desplazan, como agua turbia.
  float streak = fract(sin(floor(uv.y * resolution.y * 0.5) * 91.7) * 43758.5453);
  float drift = sin(uv.x * (6.0 + streak * 9.0) + time * (0.3 + streak) + streak * 40.0);
  g += uTint * 0.022 * smoothstep(0.55, 1.0, streak) * (0.5 + 0.5 * drift);
  float scan = 1.0 - 0.1 * uMix * step(0.5, fract(uv.y * resolution.y * 0.25));
  c = mix(c, g, uMix) * scan;
  float n = fract(sin(dot(uv * resolution + fract(time) * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
  c += (n - 0.5) * (0.012 + 0.03 * uGrain) * (0.5 + l);
  outputColor = vec4(max(c, 0.0), inputColor.a);
}`;

const waterFrag = /* glsl */ `
uniform float uAmp, uMouseAmp, uAspect;
uniform vec2 uMouse;
void mainUv(inout vec2 uv) {
  float t = time;
  vec2 c = uv - 0.5;
  // Oleaje general: fuerte al zambullirse en una tarjeta, muy leve mientras se está dentro.
  uv += uAmp * 0.011 * vec2(sin(uv.y * 17.0 + t * 3.1) + 0.4 * sin(uv.y * 41.0 - t * 2.3),
                            cos(uv.x * 13.0 - t * 2.6) + 0.4 * cos(uv.x * 37.0 + t * 1.9));
  uv -= c * uAmp * 0.06 * sin(length(c) * 9.0 - t * 5.0);
  // Estela del ratón: ondas que salen del puntero y se apagan con la distancia.
  vec2 d = (uv - uMouse) * vec2(uAspect, 1.0);
  float r = length(d);
  uv += normalize(d + 1e-5) / vec2(uAspect, 1.0) * sin(r * 46.0 - t * 9.0) * exp(-r * 7.0) * 0.012 * uMouseAmp;
}`;

class WaterEffect extends Effect {
  constructor() {
    super('WaterEffect', waterFrag, {
      uniforms: new Map([
        ['uAmp', new THREE.Uniform(0)], ['uMouseAmp', new THREE.Uniform(0)], ['uAspect', new THREE.Uniform(1)],
        ['uMouse', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
      ]),
    });
  }
}

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', gradeFrag, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map([['uTint', new THREE.Uniform(new THREE.Color('#1e5df6'))], ['uMix', new THREE.Uniform(0)], ['uGrain', new THREE.Uniform(0)]]),
    });
  }
}

/* Postproceso en HDR: profundidad de campo → bloom → aberración por velocidad → viraje → viñeta → ACES. */
export class PostFX {
  constructor(renderer, scene, camera, store, quality, focusPoint) {
    this.store = store;
    renderer.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: quality.low ? 0 : 4,
    });
    this.composer.addPass(new RenderPass(scene, camera));

    // Profundidad de campo: nítida la tarjeta activa, desenfocado lo que queda delante y detrás.
    this.dof = null;
    if (!quality.low) {
      this.dof = new DepthOfFieldEffect(camera, { worldFocusRange: 5.5, bokehScale: 0, resolutionScale: 0.75 });
      this.dof.target = focusPoint;
      this.dofPass = new EffectPass(camera, this.dof);
      this.composer.addPass(this.dofPass);
    }

    const b = params.bloom;
    this.bloom = new BloomEffect({
      intensity: b.intensity, luminanceThreshold: b.threshold, luminanceSmoothing: b.smoothing,
      mipmapBlur: true, radius: b.radius,
    });
    this.water = new WaterEffect();
    this.composer.addPass(new EffectPass(camera, this.water, this.bloom));

    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.25,
    });
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.composer.addPass(new EffectPass(camera, this.aberration, this.grade, this.vignette, tone));
    this.tint = this.grade.uniforms.get('uTint').value;
  }

  resize(width, height) {
    this.composer.setSize(width, height);
    this.water.uniforms.get('uAspect').value = width / height;
  }

  /* pointer: posición del ratón en NDC · speed: su velocidad suavizada (0–1). */
  render(dt, pointer, speed) {
    const s = this.store;
    const w = this.water.uniforms;
    // Pico de oleaje a mitad de la transición; dentro del detalle queda un vaivén de fondo.
    w.get('uAmp').value = s.reducedMotion ? 0 : Math.sin(Math.min(s.detail, 1) * Math.PI) * 1.6 + s.detail * 0.12;
    w.get('uMouse').value.set(pointer.x * 0.5 + 0.5, pointer.y * 0.5 + 0.5);
    w.get('uMouseAmp').value = s.reducedMotion ? 0 : s.detail * Math.min(0.25 + speed * 1.6, 1.6);
    const ca = 0.0004 + Math.abs(s.velocity) * 0.0022;
    this.aberration.offset.set(ca, ca * 0.6);
    if (s.detailIndex >= 0) this.tint.set(sectionTones[s.detailIndex % sectionTones.length]);
    this.grade.uniforms.get('uMix').value = s.detail;
    this.grade.uniforms.get('uGrain').value = s.browse;
    if (this.dof) {
      this.dofPass.enabled = s.browse > 0.02;
      this.dof.bokehScale = 2.0 * s.browse;
    }
    this.composer.render(dt);
  }
}
