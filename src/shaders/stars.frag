uniform vec3 uColor, uCore;
uniform sampler2D uGlyphs;
varying float vA;
varying float vSeed;
varying float vGlyph;
void main() {
  if (vGlyph >= 0.0) {
    vec2 cell = vec2(mod(vGlyph, 8.0), floor(vGlyph / 8.0));
    vec2 uv = vec2((cell.x + gl_PointCoord.x) / 8.0, 1.0 - (cell.y + gl_PointCoord.y) / 8.0);
    float g = texture2D(uGlyphs, uv).a;
    gl_FragColor = vec4(mix(uColor, uCore, 0.35) * 1.3, g * vA);
    return;
  }
  float d = length(gl_PointCoord - 0.5);
  float g = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(mix(uColor, uCore, step(0.9, vSeed)) * (0.6 + 2.2 * step(0.97, vSeed)), g * g * vA);
}
