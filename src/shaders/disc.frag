// Niveles de la plataforma: metal negro pulido, despiece en paneles y tiras de luz en el canto.
uniform vec3 uBlue, uCyan, uTint;
uniform float uOn, uTime, uPanels, uSeed, uInner;
varying vec3 vNormal, vViewDir, vWorld;
varying vec2 vUv;

float hash(float n) { return fract(sin(n * 127.1 + uSeed * 31.7) * 43758.5453); }

void main() {
  vec3 N = normalize(vNormal);
  float f = pow(max(1.0 - abs(dot(N, normalize(vViewDir))), 0.0), 3.0);
  float top = step(0.5, N.y);
  float side = 1.0 - step(0.35, abs(N.y));
  float r = length(vWorld.xz);
  float turn = atan(vWorld.z, vWorld.x) / 6.2831853 + 0.5;

  // Juntas entre paneles, medidas en unidades de mundo para que no engorden con el radio.
  float cell = floor(turn * uPanels);
  float seamDist = abs(fract(turn * uPanels) - 0.5);
  float seam = smoothstep(0.5 - 0.011 * uPanels / max(r, 0.3), 0.5, seamDist);

  vec3 col = vec3(0.0, 0.003, 0.014);

  // Cara superior: reflejo rasante, surcos concéntricos y la luz del nivel de encima.
  vec3 topCol = uBlue * f * 0.42;
  topCol += uBlue * 0.02 * smoothstep(0.86, 1.0, sin(r * 46.0));
  topCol += uTint * exp(-max(r - uInner, 0.0) * 3.2) * 0.4;
  topCol += uCyan * exp(-r * 0.85) * 0.22;
  topCol *= 1.0 - 0.75 * seam;
  // Algunos paneles llevan una marca luminosa junto al borde.
  float mark = step(0.78, hash(cell + 11.0)) * smoothstep(0.1, 0.0, abs(fract(turn * uPanels) - 0.5) - 0.18);
  topCol += uTint * mark * smoothstep(0.16, 0.0, abs(r - uInner - 0.32)) * 0.5;

  // Canto: paneles con una tira de luz a media altura; unos encendidos, otros apagados.
  float lit = step(0.42, hash(cell));
  float strip = smoothstep(0.16, 0.04, abs(vUv.y - 0.5));
  float flicker = 0.7 + 0.3 * sin(uTime * (0.6 + hash(cell + 3.0)) + hash(cell + 5.0) * 40.0);
  vec3 sideCol = uBlue * (0.035 + 0.3 * f);
  sideCol += uTint * strip * lit * flicker * 1.5;
  sideCol += uTint * strip * (1.0 - lit) * 0.12;
  sideCol *= 1.0 - 0.9 * seam;

  col += topCol * top + sideCol * side;
  gl_FragColor = vec4(col * uOn, 1.0);
}
