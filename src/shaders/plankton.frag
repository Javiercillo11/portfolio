uniform sampler2D uGlyphs;
varying vec3 vColor;
varying float vA;
varying float vGlyph;
void main() {
  if (vGlyph >= 0.0) {
    vec2 cell = vec2(mod(vGlyph, 8.0), floor(vGlyph / 8.0));
    vec2 uv = vec2((cell.x + gl_PointCoord.x) / 8.0, 1.0 - (cell.y + gl_PointCoord.y) / 8.0);
    float ga = texture2D(uGlyphs, uv).a;
    if (ga < 0.5 || vA < 0.02) discard;   // escriben profundidad: lo que no es trazo no debe tapar
    gl_FragColor = vec4(vColor * 2.4, ga * min(vA * 1.5, 1.0));
    return;
  }
  float d = length(gl_PointCoord - 0.5);
  float disc = 1.0 - smoothstep(0.42, 0.5, d);
  if (disc < 0.5 || vA < 0.02) discard;
  // Bolita mate con algo de volumen: más clara arriba a la izquierda, más oscura en el borde.
  vec2 q = gl_PointCoord - 0.5;
  float shade = 0.75 + 0.5 * clamp(dot(normalize(q + 1e-4), vec2(-0.6, -0.8)) * (d / 0.5), -1.0, 1.0) * 0.5;
  vec3 col = vColor * shade * (1.0 - 0.35 * smoothstep(0.3, 0.5, d));
  gl_FragColor = vec4(col, disc * vA);
}
