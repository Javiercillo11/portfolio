// Canto de la losa de vidrio: apenas visible de frente, un brillo tenue al quedar de perfil, sin destello blanco.
uniform vec3 uGlow;
uniform float uOpacity, uFocus;
varying vec2 vUv;
varying vec3 vNormal, vViewDir, vLocalN;
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float f = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.5);
  // Caras laterales del canto (normal casi en el plano de la tarjeta).
  float side = smoothstep(0.35, 0.95, length(vLocalN.xy));
  float facing = max(dot(N, V), 0.0);
  // Brillo especular de dos luces: al girar, el canto «pasa» por ellas y destella.
  vec3 R = reflect(-V, N);
  float glint = pow(max(dot(R, normalize(vec3(0.35, 0.5, 0.8))), 0.0), 14.0)
              + pow(max(dot(R, normalize(vec3(-0.6, 0.2, 0.75))), 0.0), 22.0) * 0.7;
  vec3 col = uGlow * f * (0.1 + 0.2 * uFocus);
  col += mix(uGlow, vec3(0.5, 0.6, 0.72), 0.4) * side * (0.015 + 0.06 * facing + 0.3 * glint);
  gl_FragColor = vec4(col, uOpacity);
}
