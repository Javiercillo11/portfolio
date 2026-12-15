import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ChromaticAberrationEffect,
  VignetteEffect, ToneMappingEffect, ToneMappingMode, Effect, EffectAttribute, BlendFunction, DepthOfFieldEffect,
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
  // Con uGrain a 0 (portada) queda solo un tramado mínimo, para que el degradado oscuro no haga bandas.
  c += (n - 0.5) * (0.004 + 0.022 * uGrain) * (0.5 + l);
  // Luz de color en las esquinas, como en un acuario: violeta abajo a la izquierda, azul verdoso abajo
  // a la derecha y un velo petróleo arriba a la izquierda.
  vec2 a = vec2(resolution.x / resolution.y, 1.0);
  c += vec3(0.16, 0.06, 0.3) * exp(-length((uv - vec2(0.0, 0.0)) * a) * 2.6) * 0.5;
  c += vec3(0.03, 0.14, 0.2) * exp(-length((uv - vec2(1.0, 0.0)) * a) * 3.0) * 0.22;
  c += vec3(0.02, 0.12, 0.11) * exp(-length((uv - vec2(0.0, 1.0)) * a) * 2.8) * 0.45;
  // Un punto de frío en las luces; los negros se quedan negros y el color, entero.
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.06);
  c *= vec3(0.96, 1.0, 0.99);
  outputColor = vec4(max(c, 0.0), inputColor.a);
}`;

const waterFrag = /* glsl */ `
uniform float uAmp, uMouseAmp, uAspect;
uniform vec2 uMouse;
uniform sampler2D uRipple;      // superficie de ondas que levanta el ratón (world/Hero.js); la misma de la portada
uniform vec2 uRippleTexel;
vec2 rippleSlope(vec2 uv) {
  return vec2(
    texture2D(uRipple, uv + vec2(uRippleTexel.x, 0.0)).r - texture2D(uRipple, uv - vec2(uRippleTexel.x, 0.0)).r,
    texture2D(uRipple, uv + vec2(0.0, uRippleTexel.y)).r - texture2D(uRipple, uv - vec2(0.0, uRippleTexel.y)).r);
}
// Brillo en las crestas que miran a la luz y sombra en las que no, igual que en la portada.
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float glint = dot(rippleSlope(uv), vec2(-0.6, 0.8));
  vec3 c = inputColor.rgb + vec3(0.14, 0.3, 0.42) * smoothstep(0.004, 0.2, glint) * 0.22;
  c *= 1.0 - 0.22 * smoothstep(0.004, 0.2, -glint);
  outputColor = vec4(c, inputColor.a);
}
void mainUv(inout vec2 uv) {
  // Agua bajo el ratón sobre las tarjetas: la escena se ve a través de las ondas.
  uv += rippleSlope(uv) * 0.055;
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
      blendFunction: BlendFunction.SET,
      uniforms: new Map([
        ['uAmp', new THREE.Uniform(0)], ['uMouseAmp', new THREE.Uniform(0)], ['uAspect', new THREE.Uniform(1)],
        ['uMouse', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
        ['uRipple', new THREE.Uniform(null)], ['uRippleTexel', new THREE.Uniform(new THREE.Vector2(1 / 256, 1 / 256))],
      ]),
    });
  }
}

/* Bruma submarina: cuanto más lejos, más se funde lo de detrás en un agua verde azulada y morada.
   El fondo (profundidad máxima) queda casi del todo cubierto: es el «agua» que llena la escena. */
const fogFrag = /* glsl */ `
uniform vec3 uFogA, uFogB;
uniform float uDensity, uMax;
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z = -getViewZ(depth);
  float f = min(1.0 - exp(-max(z - 1.2, 0.0) * uDensity), uMax);
  // Verde azulado arriba a la izquierda, morado abajo a la izquierda, más oscuro hacia la derecha.
  vec3 fogc = mix(uFogB, uFogA, smoothstep(0.15, 0.95, uv.y * 0.75 + (1.0 - uv.x) * 0.45));
  fogc *= 0.25 + 0.95 * pow(1.0 - uv.x * 0.8, 1.5);
  outputColor = vec4(mix(inputColor.rgb, fogc, f), inputColor.a);
}`;

class FogEffect extends Effect {
  constructor() {
    super('FogEffect', fogFrag, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uFogA', new THREE.Uniform(new THREE.Color(0.012, 0.05, 0.046))],
        ['uFogB', new THREE.Uniform(new THREE.Color(0.034, 0.014, 0.058))],
        ['uDensity', new THREE.Uniform(0.03)], ['uMax', new THREE.Uniform(0.3)],   // bruma leve: el fondo llega casi negro
      ]),
    });
  }
}

/* Portada: una capa encima de la escena que se retira con un corte inclinado que sube por la pantalla.
   No hay fundido: a un lado del corte está la portada y al otro la escena, que ya estaba ahí.
   El corte no es una recta: es una línea quebrada, con tramos casi llanos y rampas entre ellos, que cambia
   despacio, y su filo es granulado (como un borde arrancado), no nítido. Sin interferencias: las filas estiradas
   solo aparecen si se sube uGlitch (0–1). */
const wipeFrag = /* glsl */ `
uniform sampler2D uHero, uRipple;
uniform vec2 uRippleTexel;
uniform float uEdge, uSide, uTilt, uPad, uGlitch, uBlur;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(wh(vec2(i, 3.0)), wh(vec2(i + 1.0, 3.0)), f); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float tick = floor(time * 8.0);
  float line = mix(-uTilt - uPad, 1.0 + uPad, uEdge) + uv.x * uTilt;
  float row = floor(uv.y * resolution.y / 3.0);
  // Perfil quebrado: escalones de dos tamaños (mesetas y rampas cortas entre ellas) que derivan muy despacio.
  float xa = uv.x * 3.1 + 0.37 + time * 0.03, xb = uv.x * 7.3 + 4.1 - time * 0.045;
  float stepsA = mix(wh(vec2(floor(xa), 7.0)), wh(vec2(floor(xa) + 1.0, 7.0)), smoothstep(0.62, 0.98, fract(xa)));
  float stepsB = mix(wh(vec2(floor(xb), 9.0)), wh(vec2(floor(xb) + 1.0, 9.0)), smoothstep(0.7, 1.0, fract(xb)));
  // Filo granulado: cada píxel entra un poco antes o después.
  float grit = wh(floor(uv * resolution)) - 0.5;
  float tear = (stepsA - 0.5) * 0.075 + (stepsB - 0.5) * 0.028 + grit * 0.007
             + (wh(vec2(floor(uv.x * resolution.x / 30.0), tick)) - 0.5) * 0.01 * uGlitch;
  // d > 0: portada. uSide 0: la portada queda por encima del corte; 1: por debajo (vuelve desde abajo).
  float d = (uv.y - line - tear) * (1.0 - 2.0 * uSide);
  float k = clamp(1.0 - d / (0.02 + 0.06 * uGlitch), 0.0, 1.0);
  k *= k * uGlitch;
  float r = wh(vec2(row, tick));
  float r2 = wh(vec2(row * 1.7 + 5.0, tick));
  // Filas que se estiran: la imagen se cuantiza en horizontal, cada vez más cerca del filo.
  float cell = 1.0 + 50.0 * k * step(0.5, r) * r2;
  vec2 huv = uv;
  huv.x = (floor(uv.x * resolution.x / cell) + 0.5) * cell / resolution.x + (r - 0.5) * 0.02 * k;
  // Agua: el ratón deja una estela de ondas (world/Hero.js); la portada se ve a través de ellas, desplazada
  // por la pendiente de la superficie, con un brillo en las crestas que miran a la luz.
  vec2 slope = vec2(
    texture2D(uRipple, uv + vec2(uRippleTexel.x, 0.0)).r - texture2D(uRipple, uv - vec2(uRippleTexel.x, 0.0)).r,
    texture2D(uRipple, uv + vec2(0.0, uRippleTexel.y)).r - texture2D(uRipple, uv - vec2(0.0, uRippleTexel.y)).r);
  huv += slope * 0.1;
  vec3 hero = texture2D(uHero, huv).rgb;
  // Entrada: la portada llega desenfocada y oscura, como vista bajo el agua, y se va aclarando (uBlur 1 → 0).
  if (uBlur > 0.002) {
    float asp = resolution.x / resolution.y;
    for (int i = 0; i < 28; i++) {
      // Cada píxel gira el patrón de muestras: el desenfoque sale liso en vez de punteado.
      float a = float(i) * 2.39996 + wh(floor(uv * resolution)) * 6.2832;
      float rr = sqrt((float(i) + 0.5) / 28.0) * 0.026 * uBlur;
      hero += texture2D(uHero, huv + vec2(cos(a), sin(a) * asp) * rr).rgb;
    }
    hero *= (1.0 / 29.0) * (1.0 - 0.6 * uBlur);
  }
  float glint = dot(slope, vec2(-0.6, 0.8));
  hero += vec3(0.14, 0.3, 0.42) * smoothstep(0.004, 0.2, glint) * 0.22;
  hero *= 1.0 - 0.22 * smoothstep(0.004, 0.2, -glint);
  // Filas que ya se han caído: dejan ver la escena a trozos.
  // Solo cerca del filo y con interferencia activada (k > 0): si no, una fila con r2 = 0 se caería en toda la pantalla.
  float gone = step(0.0001, k) * step(r2, k * 0.45) * step(0.5, wh(vec2(floor(uv.x * resolution.x / 46.0) + row, tick)));
  float m = step(0.0, d) * (1.0 - gone);
  outputColor = vec4(mix(inputColor.rgb, hero, m), inputColor.a);
}`;

class WipeEffect extends Effect {
  constructor() {
    super('WipeEffect', wipeFrag, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map([
        ['uHero', new THREE.Uniform(null)], ['uRipple', new THREE.Uniform(null)], ['uRippleTexel', new THREE.Uniform(new THREE.Vector2(1 / 256, 1 / 256))], ['uEdge', new THREE.Uniform(0)], ['uSide', new THREE.Uniform(0)],
        ['uGlitch', new THREE.Uniform(params.hero.glitch)], ['uBlur', new THREE.Uniform(0)], ['uTilt', new THREE.Uniform(params.hero.tilt)], ['uPad', new THREE.Uniform(params.hero.pad)],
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

/* Postproceso en HDR: profundidad de campo → bruma → bloom → capa de la portada → aberración por velocidad → viraje → viñeta → ACES. */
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
      this.dof = new DepthOfFieldEffect(camera, { worldFocusRange: 6.5, bokehScale: 1.4, resolutionScale: 0.75 });
      this.dof.target = focusPoint;
      this.dofPass = new EffectPass(camera, this.dof);
      this.composer.addPass(this.dofPass);
    }

    this.fog = new FogEffect();
    this.composer.addPass(new EffectPass(camera, this.fog));

    const b = params.bloom;
    this.bloom = new BloomEffect({
      intensity: b.intensity, luminanceThreshold: b.threshold, luminanceSmoothing: b.smoothing,
      mipmapBlur: true, radius: b.radius,
    });
    this.water = new WaterEffect();
    this.composer.addPass(new EffectPass(camera, this.water, this.bloom));

    // La portada entra después del bloom y la bruma (lleva la suya) y antes del viraje, que la trata igual que a la escena.
    this.wipe = new WipeEffect();
    this.wipePass = new EffectPass(camera, this.wipe);
    this.composer.addPass(this.wipePass);

    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.25,
    });
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ offset: 0.3, darkness: 0.6 });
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
    // La portada va limpia: sin separación de colores en las letras ni grano. Aparecen con la escena de las tarjetas.
    const ca = s.browse < 1 ? 0 : 0.0003 + Math.abs(s.velocity) * 0.001;
    this.aberration.offset.set(ca, ca * 0.6);
    if (s.detailIndex >= 0) this.tint.set(sectionTones[s.detailIndex % sectionTones.length]);
    this.grade.uniforms.get('uMix').value = s.detail;
    this.grade.uniforms.get('uGrain').value = s.browse;
    // Con la portada tapándolo todo no hace falta desenfocar lo de debajo.
    if (this.dof) this.dofPass.enabled = s.browse > 0;
    // Capa de la portada: el corte sube con el scroll; al final del recorrido vuelve desde abajo.
    this.wipePass.enabled = s.browse < 1;
    this.wipe.uniforms.get('uEdge').value = s.heroSide ? 1 - s.browse : s.browse;
    this.wipe.uniforms.get('uSide').value = s.heroSide;
    this.wipe.uniforms.get('uBlur').value = 1 - s.intro.focus;
    this.composer.render(dt);
  }
}
