// Filamento: tramos de intensidad variable que se desplazan, con zonas casi apagadas.
uniform vec3 uColor, uColorB;
uniform float uTime, uDraw, uGain, uSpeed, uP1;
varying float vT;
void main() {
  if (vT > uDraw) discard;
  float a = vT * 6.28318530718;
  float s1 = 0.5 + 0.5 * sin(a * 2.0 - uTime * uSpeed * 6.0 + uP1);
  float s2 = 0.5 + 0.5 * sin(a * 5.0 + uTime * uSpeed * 9.0 + uP1 * 2.3);
  float k = 0.1 + 0.9 * pow(s1, 2.0) * (0.45 + 0.55 * s2);
  vec3 col = mix(uColor, uColorB, smoothstep(0.55, 0.95, 0.5 + 0.5 * sin(a * 1.0 + uP1 * 3.1)));
  float head = smoothstep(uDraw - 0.03, uDraw, vT) * step(uDraw, 0.999);
  gl_FragColor = vec4(col * (k * uGain + head * 3.0), 1.0);
}
