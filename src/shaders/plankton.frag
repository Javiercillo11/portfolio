uniform sampler2D uGlyphs;
varying vec3 vColor;
varying float vA;
varying float vGlyph;
void main() {
  if (vGlyph >= 0.0) {
    vec2 cell = vec2(mod(vGlyph, 8.0), floor(vGlyph / 8.0));
    vec2 uv = vec2((cell.x + gl_PointCoord.x) / 8.0, 1.0 - (cell.y + gl_PointCoord.y) / 8.0);
    gl_FragColor = vec4(vColor * 2.4, texture2D(uGlyphs, uv).a * min(vA * 1.5, 1.0));
    return;
  }
  float d = length(gl_PointCoord - 0.5);
  float disc = 1.0 - smoothstep(0.42, 0.5, d);
  // Bolita mate con algo de volumen: más clara arriba a la izquierda, más oscura en el borde.
  vec2 q = gl_PointCoord - 0.5;
  float shade = 0.75 + 0.5 * clamp(dot(normalize(q + 1e-4), vec2(-0.6, -0.8)) * (d / 0.5), -1.0, 1.0) * 0.5;
  vec3 col = vColor * shade * (1.0 - 0.35 * smoothstep(0.3, 0.5, d));
  gl_FragColor = vec4(col, disc * vA);
}
