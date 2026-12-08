varying vec3 vColor;
varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float disc = 1.0 - smoothstep(0.4, 0.5, d);
  // Disco mate con un borde algo más claro, sin halo.
  vec3 col = vColor * (0.8 + 0.5 * smoothstep(0.2, 0.45, d));
  gl_FragColor = vec4(col, disc * vA);
}
