// Cara de la tarjeta: vidrio oscuro con borde emisivo (SDF de rectángulo redondeado).
uniform vec2 uSize;
uniform vec3 uGlow, uTint;
uniform float uFocus, uOpacity, uHover, uTime, uRadius;
varying vec2 vUv;
varying vec3 vNormal, vViewDir;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRoundBox(p, uSize * 0.5, uRadius);
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  if (inside < 0.01) discard;

  float line = 1.0 - smoothstep(0.006, 0.006 + aa * 1.3, abs(d + 0.016));
  float glow = exp(-abs(d + 0.016) * 16.0);
  float fres = pow(max(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0), 2.0);

  vec3 fill = mix(vec3(0.0, 0.006, 0.035), uTint * 0.11, vUv.y * 0.8 + 0.1);
  fill += uTint * 0.05 * smoothstep(0.35, 0.0, abs(vUv.x + vUv.y * 0.35 - 0.3 - 0.5 * sin(uTime * 0.25)));
  fill += uTint * fres * 0.25;
  fill *= 1.0 - 0.1 * step(0.5, fract(vUv.y * 90.0));

  float energy = 0.25 + 0.9 * uFocus + 0.8 * uHover;
  vec3 col = fill + uGlow * (line * (0.5 + 1.6 * energy) + glow * 0.18 * energy);
  // Marca de esquina: pequeño trazo bajo la etiqueta.
  float tick = step(abs(p.y - uSize.y * 0.5 + 0.34), 0.004) * step(abs(p.x + uSize.x * 0.5 - 0.3), 0.15);
  col += uGlow * tick * (0.6 + energy);

  float alpha = inside * mix(0.96, 1.0, max(line, tick));
  gl_FragColor = vec4(col, alpha * uOpacity);
}
