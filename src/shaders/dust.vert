// Polvo: deriva lenta y ascenso suave; más denso cerca de la base.
attribute float aSeed;
uniform float uTime, uSize, uScale, uOn, uTop;
varying float vA;
varying float vSeed;
void main() {
  vec3 p = position;
  float t = uTime * 0.25;
  p.x += sin(t * 1.3 + aSeed * 40.0) * 0.35 + sin(t * 0.37 + p.y) * 0.2;
  p.z += cos(t * 1.1 + aSeed * 31.0) * 0.35 + cos(t * 0.41 + p.y * 1.3) * 0.2;
  p.y = mod(p.y + 0.6 + uTime * (0.03 + aSeed * 0.07), uTop + 0.6) - 0.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float fade = smoothstep(-0.6, 0.2, p.y) * smoothstep(uTop, uTop - 1.5, p.y);
  vA = (0.25 + 0.75 * pow(aSeed, 3.0)) * fade * uOn * (0.7 + 0.3 * sin(uTime * (0.6 + aSeed) + aSeed * 70.0));
  vSeed = aSeed;
  gl_PointSize = uSize * (0.5 + 1.8 * pow(aSeed, 5.0)) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
