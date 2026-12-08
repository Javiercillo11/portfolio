// Cúpula: casi negro, azul marino muy oscuro detrás de la columna y nebulosa de bajo contraste.
uniform vec3 uVoid, uDeep, uNebula;
varying vec3 vDir;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
  return s;
}

void main() {
  vec3 d = normalize(vDir);
  vec3 col = uVoid;
  // Halo detrás de la columna (la cámara mira hacia −Z).
  float back = smoothstep(0.2, 1.0, -d.z);
  float halo = exp(-(d.x * d.x * 7.0 + pow(d.y - 0.02, 2.0) * 2.2));
  col += uDeep * halo * back * 1.1;
  float n = fbm(d * 2.6 + vec3(3.1, 0.0, 1.7));
  float m = fbm(d * 5.5 - vec3(1.3, 4.0, 0.0));
  col += uNebula * pow(smoothstep(0.42, 0.85, n), 2.0) * (0.35 + 0.65 * m) * 0.55;
  // Bruma a ras de suelo.
  col += uDeep * exp(-pow((d.y + 0.07) * 9.0, 2.0)) * 0.45;
  gl_FragColor = vec4(col, 1.0);
}
