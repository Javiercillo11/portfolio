// Haz de luz que sube desde el zócalo y envuelve la base de la columna.
uniform vec3 uColor;
uniform float uOn, uTime;
varying vec2 vUv;
varying vec3 vNormal, vViewDir;
void main() {
  float up = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 2.6);
  float body = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.5);
  float pulse = 0.85 + 0.15 * sin(uTime * 1.7 - vUv.y * 9.0);
  gl_FragColor = vec4(uColor * up * body * pulse * uOn, 1.0);
}
