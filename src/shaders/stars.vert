attribute float aSeed;
uniform float uTime, uScale, uOn;
varying float vA;
varying float vSeed;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (0.4 + aSeed * 1.6) + aSeed * 90.0);
  // La mayoría apenas visibles; unos pocos destellos intensos.
  float mag = 0.12 + 0.88 * pow(aSeed, 7.0);
  float appear = smoothstep(aSeed * 0.7, aSeed * 0.7 + 0.3, uOn);
  vA = tw * mag * appear;
  vSeed = aSeed;
  gl_PointSize = (1.2 + 3.4 * pow(aSeed, 9.0)) * uScale * appear;
  gl_Position = projectionMatrix * mv;
}
