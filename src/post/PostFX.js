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
  c += (n - 0.5) * (0.004 + 0.026 * uGrain) * (0.5 + l);
  vec2 a = vec2(resolution.x / resolution.y, 1.0);
  // En la escena de las tarjetas las cuatro esquinas las da la bruma (FogEffect), que respeta la profundidad;
  // aquí solo queda el violeta de la portada.
  c += vec3(0.13, 0.07, 0.24) * exp(-length((uv - vec2(0.0, 0.0)) * a) * 2.0) * 0.32 * (1.0 - uGrain);
  // Saturación algo reducida y exposición contenida: nada se quema y los negros se quedan negros.
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, mix(1.06, 0.9, uGrain));
  c *= vec3(0.97, 0.99, 1.0) * mix(1.0, 0.92, uGrain);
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
// La misma pendiente medida en un tramo más ancho: el brillo de una onda larga sale como un degradado, sin escalón.
vec2 rippleSlopeWide(vec2 uv) {
  vec2 d = uRippleTexel * 4.0;
  return vec2(
    texture2D(uRipple, uv + vec2(d.x, 0.0)).r - texture2D(uRipple, uv - vec2(d.x, 0.0)).r,
    texture2D(uRipple, uv + vec2(0.0, d.y)).r - texture2D(uRipple, uv - vec2(0.0, d.y)).r) * 0.25;
}
// Brillo en las crestas que miran a la luz y sombra en las que no, igual que en la portada. Crece poco a poco desde
// cero (sin umbral): una onda floja apenas tiñe el agua, y nunca dibuja un borde.
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float glint = dot(mix(rippleSlopeWide(uv), rippleSlope(uv), 0.35), vec2(-0.6, 0.8));
  float lit = smoothstep(0.0, 0.3, glint), dark = smoothstep(0.0, 0.3, -glint);
  vec3 c = inputColor.rgb + vec3(0.14, 0.3, 0.42) * lit * lit * 0.3;
  c *= 1.0 - 0.26 * dark * dark;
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

/* Agua oscura: cuanto más lejos, más se funde lo de detrás en un agua azul petróleo y violeta, cargada de sedimento.
   El fondo (profundidad máxima) queda cubierto por ella: es el «agua» que llena la escena. La turbidez no es uniforme:
   bancos de sedimento anchos derivan despacio y la espesan o la aclaran por zonas.
   Rayos de luz: haces anchos y suaves que bajan en abanico desde la superficie (arriba a la izquierda, como en la portada)
   y se apagan antes de llegar abajo. Son luz en el agua, así que lo que queda cerca los tapa: se ven detrás de la columna
   y de las tarjetas. uRays los gradúa: muchos al empezar y casi ninguno al final, porque el recorrido baja. */
const fogFrag = /* glsl */ `
uniform vec3 uFogA, uFogB, uFogC, uFogBase;
uniform float uDensity, uMax, uRays, uMotion, uBeam;
// Sin senos: sin(x) * 43758 amplifica el último bit de x, y según la tarjeta gráfica la misma esquina de la rejilla
// da un valor distinto vista desde la celda de al lado. El ruido queda con una costura recta en cada línea de la
// rejilla, que con la deriva del sedimento se ve como una raya que cruza la pantalla.
float fh(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float fn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float z = -getViewZ(depth);
  vec2 q = vec2(uv.x * resolution.x / resolution.y, uv.y);
  float t = time * uMotion;
  // FOG_LEAN (nivel mínimo): una sola escala de ruido en el sedimento y otra en los rayos.
  #ifdef FOG_LEAN
  float silt = fn(q * 2.2 + vec2(t * 0.035, -t * 0.02));
  #else
  float silt = fn(q * 2.2 + vec2(t * 0.035, -t * 0.02)) * 0.65 + fn(q * 5.0 - vec2(t * 0.05, t * 0.03)) * 0.35;
  #endif
  float f = min(1.0 - exp(-max(z - 1.2, 0.0) * uDensity * (0.55 + 0.9 * silt)), uMax);
  // Cuatro campos de luz radiales, cada uno con su centro fuera o al borde de la pantalla y una caída muy ancha
  // (no se ven círculos): petróleo arriba a la derecha, turquesa abajo a la derecha, violeta abajo a la izquierda
  // y casi nada arriba a la izquierda. Entre ellos queda una zona oscura; el sedimento rompe la simetría.
  // Más anchos que altos: cada esquina se extiende a lo largo de su borde, pero el centro de cada lado queda más oscuro.
  vec2 fa = vec2(resolution.x / resolution.y * 0.6, 1.0);
  float fTR = exp(-pow(length((uv - vec2(1.05, 1.05)) * fa) / 0.56, 2.0));
  float fBR = exp(-pow(length((uv - vec2(1.08, -0.08)) * fa) / 0.54, 2.0));
  float fBL = exp(-pow(length((uv - vec2(-0.08, -0.1)) * fa) / 0.6, 2.0));
  float fML = exp(-pow(length((uv - vec2(-0.2, 0.42)) * fa) / 0.45, 2.0));
  vec3 fogc = uFogBase + uFogA * fTR + uFogC * fBR + uFogB * (fBL * 1.15 + 0.4 * fML);
  fogc *= 0.8 + 0.4 * silt;
  vec3 col = mix(inputColor.rgb, fogc, f);
  // Rayos: abanico desde un punto fuera de la pantalla; dos escalas de ruido en el ángulo dan haces anchos con vetas.
  vec2 ld = q - vec2(0.16 * resolution.x / resolution.y, 1.55);
  float ang = atan(ld.x, -ld.y);
  #ifdef FOG_LEAN
  float rays = fn(vec2(ang * 10.0 + t * 0.05, t * 0.03)) * 0.75;
  #else
  float rays = fn(vec2(ang * 10.0 + t * 0.05, t * 0.03)) * (0.5 + 0.5 * fn(vec2(ang * 29.0 - t * 0.08, 5.0 + t * 0.02)));
  #endif
  rays = smoothstep(0.2, 0.72, rays);
  // Cuanto más hondo, menos luz llega y antes se apagan los haces.
  float reach = exp(-length(ld) * mix(2.6, 0.95, uRays));
  vec3 beam = mix(vec3(0.05, 0.1, 0.16), vec3(0.08, 0.17, 0.24), smoothstep(0.2, 1.0, uv.y)) * (rays * 0.6 + 0.08) * reach * uRays * uBeam;
  col += beam * (0.2 + 0.8 * f / uMax);
  outputColor = vec4(col, inputColor.a);
}`;

class FogEffect extends Effect {
  constructor() {
    super('FogEffect', fogFrag, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uFogBase', new THREE.Uniform(new THREE.Color(0.009, 0.016, 0.018))],   // negro azulado (arriba a la izquierda)
        ['uFogA', new THREE.Uniform(new THREE.Color(0.047, 0.088, 0.106))],   // azul petróleo (arriba a la derecha)
        ['uFogB', new THREE.Uniform(new THREE.Color(0.07, 0.046, 0.135))],   // violeta (abajo a la izquierda)
        ['uFogC', new THREE.Uniform(new THREE.Color(0.048, 0.12, 0.14))],   // petróleo con algo de turquesa (abajo a la derecha)
        ['uDensity', new THREE.Uniform(0.06)], ['uMax', new THREE.Uniform(0.56)], ['uRays', new THREE.Uniform(0)], ['uMotion', new THREE.Uniform(1)], ['uBeam', new THREE.Uniform(0.35)],   // agua cargada: a unos metros todo se disuelve en ella
      ]),
    });
  }
}

/* Portada: la superficie del agua vista desde arriba. Debajo está la escena de verdad (columna, racimos, estrellas),
   desenfocada, oscurecida y refractada por el oleaje y por las ondas del ratón; encima flota el texto (world/Hero.js).
   La luz entra desde arriba a la izquierda: rayos que bajan y cáusticas que se mueven despacio.
   Con el scroll no hay corte: es una zambullida. La línea del agua sube por la pantalla; por debajo de ella la escena
   se ve ya nítida, removida cerca de la línea, y por encima sigue la superficie.
   uDark: velo negro de la entrada. */
const wipeFrag = /* glsl */ `
uniform sampler2D uHero, uRipple;
uniform vec2 uRippleTexel;
uniform vec3 uFogA, uFogB;
uniform float uEdge, uSide, uTilt, uPad, uBlur, uDark, uMotion;
float wh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh(i), wh(i + vec2(1.0, 0.0)), f.x), mix(wh(i + vec2(0.0, 1.0)), wh(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Oleaje de fondo: pendiente de una superficie hecha de cuatro trenes de ondas que se cruzan.
vec2 swell(vec2 p, float t) {
  vec2 g = vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 6.0 + t * 0.9);
  g += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86)) * 9.5 - t * 1.15) * 0.6;
  g += vec2(0.2, -0.98) * cos(dot(p, vec2(0.2, -0.98)) * 15.0 + t * 1.6) * 0.35;
  g += vec2(-0.9, -0.3) * cos(dot(p, vec2(-0.9, -0.3)) * 24.0 + t * 2.1) * 0.18;
  return g;
}
// Cáusticas: la red de luz que el oleaje enfoca bajo la superficie.
float caustics(vec2 p, float t) {
  vec2 q = mod(p * 6.28318, 6.28318) - 250.0;
  vec2 i = q;
  float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - 3.5 / float(n + 1));
    i = q + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(q.x / (sin(i.x + tt) / 0.005), q.y / (cos(i.y + tt) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float asp = resolution.x / resolution.y;
  float t = time * uMotion;
  vec2 p = vec2(uv.x * asp, uv.y);
  float dive = sin(uEdge * 3.14159);   // 0 en reposo, 1 a mitad de la zambullida
  // Línea del agua: sube con el scroll, ondulada. d > 0: todavía sobre la superficie.
  float line = mix(-uTilt - uPad, 1.0 + uPad, uEdge) + uv.x * uTilt;
  float wave = sin(uv.x * 7.0 + t * 1.3) * 0.012 + sin(uv.x * 17.0 - t * 2.1) * 0.006 + sin(uv.x * 41.0 + t * 3.3) * 0.0025;
  float d = (uv.y - line - wave) * (1.0 - 2.0 * uSide);
  vec2 rs = vec2(
    texture2D(uRipple, uv + vec2(uRippleTexel.x, 0.0)).r - texture2D(uRipple, uv - vec2(uRippleTexel.x, 0.0)).r,
    texture2D(uRipple, uv + vec2(0.0, uRippleTexel.y)).r - texture2D(uRipple, uv - vec2(0.0, uRippleTexel.y)).r);
  vec2 sw = swell(p, t);
  float px = wh(floor(uv * resolution));

  // Bajo la superficie: la escena, desenfocada y desplazada por la pendiente del agua.
  vec2 buv = uv + sw * (0.0035 + 0.006 * dive) + rs * 0.06;
  float rad = 0.013 + 0.03 * uBlur;
  vec3 under = vec3(0.0);
  for (int i = 0; i < TAPS; i++) {
    // Cada píxel gira el patrón de muestras: el desenfoque sale liso en vez de punteado.
    float a = float(i) * 2.39996 + px * 6.2832;
    float rr = sqrt((float(i) + 0.5) / float(TAPS)) * rad;
    under += texture2D(inputBuffer, buv + vec2(cos(a), sin(a) * asp) * rr).rgb;
  }
  under *= (1.0 / float(TAPS)) * uDim * vec3(0.8, 0.96, 1.0);
  // El agua tiene color propio: verde azulado hacia la luz, morado en el fondo.
  vec3 fogc = mix(uFogB, uFogA, smoothstep(0.15, 0.95, uv.y * 0.75 + (1.0 - uv.x) * 0.45));
  under += fogc * (0.25 + 0.95 * pow(1.0 - uv.x * 0.8, 1.5)) * 0.55;

  // Luz: entra por arriba a la izquierda. Rayos en abanico desde fuera de la pantalla y cáusticas por toda la superficie.
  vec2 lo = vec2(0.08 * asp, 1.4);
  vec2 ld = p - lo;
  float ang = atan(ld.x, -ld.y);
  float rays = vn(vec2(ang * 9.0 + t * 0.06, t * 0.04)) * (0.55 + 0.45 * vn(vec2(ang * 26.0 - t * 0.09, 7.0 + t * 0.03)));
  rays = smoothstep(0.12, 0.8, rays) * exp(-length(ld) * 1.15) * 3.2;
  float lit = exp(-length(ld) * 0.9) * 2.2;   // todo se apaga al alejarse de la luz
  float ca = caustics(p * 1.25 + sw * 0.012, t * 0.32) * 0.65 + caustics(p * 2.3 - sw * 0.01 + 0.37, t * 0.41 + 4.0) * 0.35;
  under += vec3(0.07, 0.3, 0.34) * rays * 0.12;
  under += vec3(0.1, 0.36, 0.4) * ca * (0.05 + 0.17 * lit);
  // Ondas del ratón: brillo en las crestas que miran a la luz y sombra en las que no.
  float glint = dot(rs, vec2(-0.6, 0.8));
  under += vec3(0.14, 0.3, 0.42) * smoothstep(0.004, 0.2, glint) * 0.26;
  under *= 1.0 - 0.22 * smoothstep(0.004, 0.2, -glint);

  // El texto flota en la superficie: se mece con el oleaje y las ondas lo deforman. Proyecta una sombra blanda en el agua.
  // Flota: un vaivén lento que recorre la línea (cada letra sube y baja un poco a destiempo de la de al lado).
  vec2 bob = vec2(sin(t * 0.47 + uv.x * 5.0) * 0.0016, sin(t * 0.62 + uv.x * 7.0) * 0.0045 + sin(t * 0.31 - uv.x * 2.6) * 0.003);
  vec2 huv = uv + rs * 0.1 + sw * (0.0022 + 0.006 * dive) + bob;
  vec4 hero = texture2D(uHero, huv);
  // La luz que cruza el agua cruza también las letras: las cáusticas y los rayos las encienden y las apagan al pasar.
  hero.rgb *= 0.8 + ca * (0.25 + 0.55 * lit) + rays * 0.3;
  float shade = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854 + px * 6.2832;
    shade += texture2D(uHero, huv + vec2(cos(a), sin(a) * asp) * 0.009 + vec2(0.004, -0.006)).a;
  }
  under *= 1.0 - 0.6 * shade * 0.125;
  vec3 cover = under * (1.0 - hero.a) + hero.rgb;
  cover *= 1.0 - uDark;

  // Bajo la línea: la escena nítida, removida justo debajo de la superficie, con la luz que se cuela por ella.
  float depth = max(-d, 0.0);
  float churn = exp(-depth * 10.0);
  vec3 scene = texture2D(inputBuffer, uv + (sw * 0.011 + vec2(0.0, 0.028 * (1.0 - 2.0 * uSide))) * churn).rgb;
  scene += vec3(0.05, 0.2, 0.26) * churn * (0.35 + 0.5 * ca);
  vec3 col = mix(scene, cover, smoothstep(-0.0015, 0.0015, d));
  // Menisco: el filo brillante del agua.
  col += vec3(0.3, 0.75, 0.9) * (exp(-abs(d) * 420.0) * 0.9 + exp(-abs(d) * 60.0) * 0.12);
  outputColor = vec4(col, inputColor.a);
}`;

class WipeEffect extends Effect {
  constructor() {
    super('WipeEffect', wipeFrag, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION,
      defines: new Map([['TAPS', '30'], ['uDim', params.hero.dim.toFixed(3)]]),
      uniforms: new Map([
        ['uHero', new THREE.Uniform(null)], ['uRipple', new THREE.Uniform(null)], ['uRippleTexel', new THREE.Uniform(new THREE.Vector2(1 / 256, 1 / 256))], ['uEdge', new THREE.Uniform(0)], ['uSide', new THREE.Uniform(0)],
        ['uFogA', new THREE.Uniform(null)], ['uFogB', new THREE.Uniform(null)],
        ['uBlur', new THREE.Uniform(0)], ['uDark', new THREE.Uniform(0)], ['uMotion', new THREE.Uniform(1)], ['uTilt', new THREE.Uniform(params.hero.tilt)], ['uPad', new THREE.Uniform(params.hero.pad)],
      ]),
    });
  }
}

/* Entrada: la caída hacia el agua. Mientras carga, uLight = 0 deja a oscuras todo lo que no esté cerca de la cámara
   (solo se ve la vértebra que gira delante); al empezar, la escena se enciende. Durante la caída la velocidad estira la
   imagen desde el centro y lo que cae más despacio que nosotros pasa en estelas. uFlash es un destello. */
const fallFrag = /* glsl */ `
uniform float uLight, uSpeed, uTravel, uFlash;
uniform vec2 uShake;
float dh(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float asp = resolution.x / resolution.y;
  vec2 c = uv - 0.5;
  vec2 p = vec2(c.x * asp, c.y);
  float r = length(p);
  float ang = atan(p.y, p.x);
  vec2 suv = uv + uShake;
  vec3 col = vec3(0.0);
  float jit = fract(sin(dot(uv * resolution, vec2(12.9898, 78.233))) * 43758.5453);   // cada píxel desplaza sus muestras: sin escalones
  for (int i = 0; i < TAPS; i++) col += texture2D(inputBuffer, suv - c * ((float(i) + jit) / float(TAPS)) * uSpeed * BLUR * (0.3 + 2.0 * r)).rgb;
  col /= float(TAPS);
  // Estelas: una por sector, cada una a su distancia del centro; se alargan con la velocidad.
  float a01 = ang / 6.28318 + 0.5;
  float id = floor(a01 * 96.0);
  float rr = fract(dh(id) + uTravel * (0.6 + dh(id + 7.0)));
  float rad = (0.03 + pow(rr, 1.8)) * 1.05;
  float len = 0.012 + uSpeed * rr * 0.3;
  float along = smoothstep(rad, rad + len * 0.35, r) * (1.0 - smoothstep(rad + len * 0.6, rad + len, r));
  float across = abs(fract(a01 * 96.0) - 0.5) * (6.28318 / 96.0) * r * resolution.y;   // px al eje de la estela
  col += vec3(0.75, 0.89, 1.0) * step(0.4, dh(id + 3.0)) * along * (1.0 - smoothstep(0.4, 1.6, across)) * rr * uSpeed * STREAKS;
  // A oscuras: solo queda lo que está a un paso de la cámara.
  float near = 1.0 - smoothstep(NEAR, NEAR + 3.0, -getViewZ(depth));
  col *= mix(near, 1.0, uLight);
  col += vec3(0.75, 0.89, 1.0) * uFlash;
  outputColor = vec4(col, inputColor.a);
}`;

class FallEffect extends Effect {
  constructor() {
    super('FallEffect', fallFrag, {
      blendFunction: BlendFunction.SET,
      attributes: EffectAttribute.CONVOLUTION | EffectAttribute.DEPTH,
      defines: new Map([
        ['TAPS', '10'], ['BLUR', params.intro.blur.toFixed(3)], ['STREAKS', params.intro.streaks.toFixed(3)],
        ['NEAR', (params.intro.hold + 2).toFixed(2)],
      ]),
      uniforms: new Map([
        ['uLight', new THREE.Uniform(1)], ['uSpeed', new THREE.Uniform(0)], ['uTravel', new THREE.Uniform(0)],
        ['uFlash', new THREE.Uniform(0)], ['uShake', new THREE.Uniform(new THREE.Vector2())],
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

/* Postproceso en HDR: profundidad de campo → bruma → bloom → superficie de la portada → caída de la entrada → aberración por velocidad → viraje → viñeta → ACES.
   Los efectos se crean una vez; las pasadas que los agrupan dependen del nivel de calidad (core/Quality.js) y se
   rehacen cuando cambia: en los niveles bajos hay menos efectos y menos pasadas a pantalla completa. */
export class PostFX {
  constructor(renderer, scene, camera, store, quality, focusPoint) {
    this.store = store;
    this.camera = camera;
    renderer.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: quality.level.msaa,
    });
    this.renderPass = new RenderPass(scene, camera);

    // Profundidad de campo: nítida la tarjeta activa, desenfocado lo que queda delante y detrás.
    this.dof = null;
    this.dofPass = null;
    this.dofOn = quality.level.dof > 0;
    if (this.dofOn) {
      this.dof = new DepthOfFieldEffect(camera, { worldFocusRange: 6.5, bokehScale: 1.4, resolutionScale: quality.level.dof });
      this.dof.target = focusPoint;
    }

    this.fog = new FogEffect();
    const b = params.bloom;
    this.bloom = new BloomEffect({
      intensity: b.intensity, luminanceThreshold: b.threshold, luminanceSmoothing: b.smoothing,
      mipmapBlur: true, radius: b.radius,
    });
    this.water = new WaterEffect();

    // La portada entra después del bloom y la bruma y antes del viraje: es la propia escena vista a través del agua.
    this.wipe = new WipeEffect();
    // La portada tiene su propia agua, más limpia y oscura que la del fondo, para que el texto se lea.
    this.wipe.uniforms.get('uFogA').value = new THREE.Color(0.012, 0.05, 0.046);
    this.wipe.uniforms.get('uFogB').value = new THREE.Color(0.034, 0.014, 0.058);
    // Entrada: la caída hacia el agua (penumbra de la carga, estelas, desenfoque por velocidad). Solo se enciende entonces.
    this.fall = new FallEffect();
    this.shakeTime = 0;

    this.aberration = new ChromaticAberrationEffect({
      offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.4,   // solo hacia los bordes: el centro queda limpio
    });
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ offset: 0.32, darkness: 0.3 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.tint = this.grade.uniforms.get('uTint').value;
    this.chain = '';
    this.build(quality.level);
  }

  /* Monta las pasadas para un nivel. No hace nada si la cadena que le toca es la que ya hay. */
  build(level) {
    const chain = [level.bloom, level.aberration, level.lean, level.merged].join();
    if (chain === this.chain) return;
    this.chain = chain;
    const { composer, camera } = this;
    // Las pasadas que se encienden y apagan según el momento conservan su estado.
    const on = { dof: this.dofPass?.enabled ?? true, wipe: this.wipePass?.enabled ?? true, fall: this.fallPass?.enabled ?? true };
    // Las pasadas viejas sueltan sus efectos (dejan de escucharlos) y su shader; los efectos siguen vivos.
    for (const pass of composer.passes) {
      if (!(pass instanceof EffectPass)) continue;
      pass.setEffects([]);
      pass.fullscreenMaterial.dispose();
    }
    composer.removeAllPasses();

    this.wipe.defines.set('TAPS', level.lean ? '14' : '30');
    this.fall.defines.set('TAPS', level.lean ? '6' : '10');
    if (level.merged) this.fog.defines.set('FOG_LEAN', '1');
    else this.fog.defines.delete('FOG_LEAN');

    composer.addPass(this.renderPass);
    if (this.dof) {
      this.dofPass = new EffectPass(camera, this.dof);
      this.dofPass.enabled = on.dof;
      composer.addPass(this.dofPass);
    }
    // El bloom sale de la escena ya con bruma, así que la bruma necesita su propia pasada antes. Sin bloom, bruma y
    // agua caben en una: el resultado es el mismo y es una pasada a pantalla completa menos.
    if (level.merged && !level.bloom) {
      composer.addPass(new EffectPass(camera, this.fog, this.water));
    } else {
      composer.addPass(new EffectPass(camera, this.fog));
      composer.addPass(level.bloom ? new EffectPass(camera, this.water, this.bloom) : new EffectPass(camera, this.water));
    }
    this.wipePass = new EffectPass(camera, this.wipe);
    this.wipePass.enabled = on.wipe;
    composer.addPass(this.wipePass);
    this.fallPass = new EffectPass(camera, this.fall);
    this.fallPass.enabled = on.fall;
    composer.addPass(this.fallPass);
    const last = [this.grade, this.vignette, this.tone];
    if (level.aberration) last.unshift(this.aberration);
    composer.addPass(new EffectPass(camera, ...last));
  }

  /* Cambio de nivel en marcha (core/Quality.js): antialiasing, profundidad de campo y pasadas. La resolución la pone resize(). */
  setLevel(level) {
    this.composer.multisampling = level.msaa;
    this.dofOn = level.dof > 0;
    if (this.dof && this.dofOn) this.dof.resolution.scale = level.dof;
    this.build(level);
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
    const ca = s.browse < 1 ? 0 : 0.0002 + Math.abs(s.velocity) * 0.0007;
    this.aberration.offset.set(ca, ca * 0.6);   // sin efecto en los niveles que no llevan aberración
    if (s.detailIndex >= 0) this.tint.set(sectionTones[s.detailIndex % sectionTones.length]);
    this.grade.uniforms.get('uMix').value = s.detail;
    this.grade.uniforms.get('uGrain').value = s.browse;
    // Bajo la portada la escena ya va desenfocada por el agua.
    if (this.dof) this.dofPass.enabled = this.dofOn && s.browse > 0;
    // Portada: la línea del agua sube con el scroll; al final del recorrido vuelve desde abajo.
    // La portada nueva (params.cover) es la propia escena: no hay capa de agua.
    this.wipePass.enabled = s.browse < 1 && !params.cover.on;
    this.wipe.uniforms.get('uEdge').value = s.heroSide ? 1 - s.browse : s.browse;
    this.wipe.uniforms.get('uSide').value = s.heroSide;
    this.wipe.uniforms.get('uBlur').value = 1 - s.intro.focus;
    // Velo negro, solo en la entrada: el agua llega oscura y se aclara.
    this.wipe.uniforms.get('uDark').value = (1 - s.intro.focus) * 0.9;
    this.wipe.uniforms.get('uMotion').value = s.reducedMotion ? 0 : 1;
    // Rayos de luz: de más a menos según se baja por la columna. En el tramo final (vuelve la portada) se recuperan,
    // para que el último fotograma del recorrido sea igual que el primero.
    const T = params.takeoff;
    const deep = THREE.MathUtils.clamp((s.progress - T) / (1 - 2 * T), 0, 1) * (1 - THREE.MathUtils.clamp((s.progress - (1 - T)) / T, 0, 1));
    this.fog.uniforms.get('uRays').value = s.intro.stars * (1 - 0.9 * deep) * (1 - 0.7 * s.detail);
    this.fog.uniforms.get('uMotion').value = s.reducedMotion ? 0 : 1;
    // Entrada: penumbra de la carga, estelas, destello y temblor.
    const i = s.intro;
    const d = this.fall.uniforms;
    this.fallPass.enabled = i.light < 0.999 || i.speed > 0.001 || i.flash > 0.001 || i.shake > 0.00001;
    this.shakeTime += dt;
    d.get('uLight').value = i.light;
    d.get('uSpeed').value = i.speed;
    d.get('uTravel').value = i.travel;
    d.get('uFlash').value = i.flash;
    d.get('uShake').value.set(Math.sin(this.shakeTime * 61) * i.shake, Math.cos(this.shakeTime * 53) * i.shake);
    this.composer.render(dt);
  }
}
