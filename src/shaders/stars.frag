uniform vec3 uColor, uCore;
varying float vA;
varying float vSeed;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float g = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(mix(uColor, uCore, step(0.9, vSeed)) * (0.6 + 2.2 * step(0.97, vSeed)), g * g * vA);
}
