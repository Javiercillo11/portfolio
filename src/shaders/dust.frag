uniform vec3 uColor, uColorB;
uniform float uColorful;
varying float vA;
varying float vSeed;
void main() {
  float g = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  vec3 c = mix(uColor, uColorB, step(0.8, fract(vSeed * 13.0)));
  // Motas blancas, turquesa y violeta entre el polvo azul, más presente al recorrer las tarjetas.
  float k = fract(vSeed * 37.0);
  vec3 confetti = k < 0.25 ? vec3(0.85, 0.93, 1.0) : k < 0.5 ? vec3(0.15, 0.85, 0.9) : k < 0.75 ? vec3(0.6, 0.4, 1.0) : vec3(0.3, 0.55, 1.0);
  c = mix(c, confetti, step(1.0 - 0.55 * uColorful, fract(vSeed * 71.0)));
  gl_FragColor = vec4(c, g * g * vA);
}
