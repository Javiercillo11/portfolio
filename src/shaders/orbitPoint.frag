uniform vec3 uColor, uCore;
uniform float uGain;
varying float vA;
varying float vSeed;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float g = smoothstep(0.5, 0.0, d);
  vec3 col = mix(uColor, uCore, smoothstep(0.25, 0.0, d) * (0.4 + 0.6 * vSeed));
  gl_FragColor = vec4(col * uGain, g * g * vA);
}
