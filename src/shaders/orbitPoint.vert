#include "./orbit.glsl"
attribute float aT;
attribute float aSeed;
uniform float uTime, uSpeed, uSize, uScale, uDraw;
varying float vA;
varying float vSeed;
void main() {
  float t = fract(aT + uTime * uSpeed);
  vec4 mv = modelViewMatrix * vec4(orbit(t), 1.0);
  float tw = 0.65 + 0.35 * sin(uTime * (1.0 + aSeed * 3.0) + aSeed * 50.0);
  // Unos pocos puntos grandes y muchos pequeños.
  float size = 0.5 + 2.6 * pow(aSeed, 4.0);
  vA = tw * uDraw;
  vSeed = aSeed;
  gl_PointSize = uSize * size * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
