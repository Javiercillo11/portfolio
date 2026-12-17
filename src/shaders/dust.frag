uniform vec3 uColor, uColorB;
uniform float uColorful;
varying float vA;
varying float vSeed;
void main() {
  float g = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  vec3 c = mix(uColor, uColorB, step(0.8, fract(vSeed * 13.0)));
  // Algunas motas gris claro, turquesa tenue, violeta y rosa viejo entre el polvo.
  float k = fract(vSeed * 37.0);
  vec3 confetti = k < 0.25 ? vec3(0.6, 0.66, 0.74) : k < 0.5 ? vec3(0.3, 0.56, 0.6) : k < 0.75 ? vec3(0.5, 0.4, 0.66) : vec3(0.62, 0.42, 0.54);
  c = mix(c, confetti, step(1.0 - 0.55 * uColorful, fract(vSeed * 71.0)));
  gl_FragColor = vec4(c, g * g * vA);
}
