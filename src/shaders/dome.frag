// Cúpula: negro azulado, petróleo arriba a la derecha y violeta abajo a la izquierda.
uniform vec3 uVoid, uDeep;
uniform float uColor, uTime;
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
  col += uDeep * halo * back * 0.7;
  // Sin nebulosa: dos manchas anchas y lentas modulan el color para que el degradado no sea plano.
  float w1 = fbm(d * 1.3 + vec3(uTime * 0.012, 2.0 + uTime * 0.02, 5.0));
  float w2 = fbm(d * 1.1 - vec3(4.0, 1.0 + uTime * 0.016, 2.0 - uTime * 0.01));
  // Cuatro campos independientes por dirección: petróleo arriba a la derecha, turquesa abajo a la derecha,
  // violeta abajo a la izquierda y negro azulado arriba a la izquierda.
  float rgt = smoothstep(-0.2, 0.8, d.x), lft = smoothstep(0.2, -0.8, d.x);
  float up = smoothstep(0.05, 0.7, d.y), dn = smoothstep(0.0, -0.6, d.y);
  vec3 tint = vec3(0.03, 0.068, 0.085) * rgt * up * (0.6 + 0.6 * w1);
  tint += vec3(0.026, 0.085, 0.1) * rgt * dn * (0.6 + 0.6 * w2);
  tint += vec3(0.05, 0.034, 0.105) * lft * (dn + 0.4 * (1.0 - up) * (1.0 - dn)) * (0.6 + 0.6 * w2);
  col += tint * uColor * (0.3 + 0.3 * back);
  // Bruma a ras de suelo.
  col += uDeep * exp(-pow((d.y + 0.07) * 9.0, 2.0)) * 0.45;
  gl_FragColor = vec4(col, 1.0);
}
