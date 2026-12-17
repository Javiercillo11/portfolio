// Motas en suspensión: racimos que se mecen y giran muy despacio, como partículas en un líquido.
attribute vec3 aCenter;
attribute vec3 aColor;
attribute float aSeed;
uniform float uTime, uSize, uScale, uOn, uNear;
varying vec3 vColor;
varying float vA;
varying float vGlyph;   // celda del atlas de código, o −1 si es una mota

void main() {
  float t = uTime;
  float ph = aSeed * 6.2831853;
  float cp = dot(aCenter, vec3(1.3, 0.7, 2.1));           // fase propia de cada racimo
  // El racimo entero deriva y cabecea.
  vec3 c = aCenter + vec3(sin(t * 0.11 + cp), sin(t * 0.085 + cp * 1.7) * 0.7, cos(t * 0.097 + cp * 2.3)) * 0.32;
  // Cada mota orbita lentamente su centro y respira hacia dentro y hacia fuera.
  float a = t * 0.06 * (fract(cp * 0.37) > 0.5 ? 1.0 : -1.0) + sin(t * 0.21 + ph) * 0.18;
  float ca = cos(a), sa = sin(a);
  vec3 o = position;
  o.xz = mat2(ca, -sa, sa, ca) * o.xz;
  o *= 1.0 + 0.1 * sin(t * 0.3 + ph * 3.0);
  o += vec3(sin(t * 0.47 + ph * 5.0), cos(t * 0.39 + ph * 7.0), sin(t * 0.43 + ph * 3.0)) * 0.05;

  vec4 mv = modelViewMatrix * vec4(c + o, 1.0);
  // Lo lejano se apaga, como visto a través de agua turbia.
  float depth = smoothstep(26.0, 5.0, -mv.z);
  vColor = aColor * (0.35 + 0.65 * depth);
  // Opacidad distinta en cada mota: unas apenas se ven.
  vA = uOn * (0.45 + 0.55 * depth) * (0.5 + 0.5 * fract(aSeed * 7.31)) * smoothstep(uNear, uNear + 1.8, -mv.z);
  // Una de cada veinte motas es un símbolo de código, que cambia de vez en cuando.
  float code = step(fract(aSeed * 41.7), 0.05);
  float slot = floor(t * (0.05 + fract(aSeed * 13.1) * 0.12) + aSeed * 30.0);
  vGlyph = code > 0.5 ? floor(fract(sin(slot * 12.9898 + aSeed * 78.233) * 43758.5453) * 64.0) : -1.0;
  // Motas pequeñas: nunca más de unos pocos píxeles, aunque pasen cerca de la cámara. Los símbolos, algo mayores para leerse.
  float px = uSize * (0.45 + 1.1 * aSeed * aSeed) * uScale / -mv.z;
  gl_PointSize = code > 0.5 ? clamp(px * 5.0, 4.0, 0.02 * uScale) : clamp(px, 1.5, 0.009 * uScale);
  gl_Position = projectionMatrix * mv;
}
