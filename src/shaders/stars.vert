attribute float aSeed;
uniform float uTime, uScale, uOn;
varying float vA;
varying float vSeed;
varying float vGlyph;   // celda del atlas de código, o −1 si es una estrella normal
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (0.4 + aSeed * 1.6) + aSeed * 90.0);
  // La mayoría apenas visibles; unos pocos destellos intensos.
  float mag = 0.12 + 0.88 * pow(aSeed, 7.0);
  float appear = smoothstep(aSeed * 0.7, aSeed * 0.7 + 0.3, uOn);
  vSeed = aSeed;
  // Unas pocas son símbolos de código que cambian cada pocos segundos (las más brillantes siguen siendo estrellas).
  float code = step(fract(aSeed * 37.13), 0.15) * (1.0 - step(0.96, aSeed));
  float slot = floor(uTime * (0.06 + fract(aSeed * 53.7) * 0.18) + aSeed * 20.0);
  vGlyph = code > 0.5 ? floor(fract(sin(slot * 12.9898 + aSeed * 78.233) * 43758.5453) * 64.0) : -1.0;
  if (code > 0.5) {
    vA = tw * (0.32 + 0.5 * fract(aSeed * 29.3)) * appear;
    gl_PointSize = (10.0 + 8.0 * fract(aSeed * 17.1)) * uScale * appear;
  } else {
    vA = tw * mag * appear;
    gl_PointSize = (1.2 + 3.4 * pow(aSeed, 9.0)) * uScale * appear;
  }
  gl_Position = projectionMatrix * mv;
}
