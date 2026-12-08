// Suelo: anillos concéntricos segmentados con pulsos que se expanden, y reflejo azul tenue.
uniform vec3 uBlue, uCyan, uViolet;
uniform float uTime, uOn, uKick;
varying vec2 vP;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

void main() {
  float r = length(vP);
  float ang = atan(vP.y, vP.x) + 3.14159265;
  float w = fwidth(r);
  vec3 col = vec3(0.0);

  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float ri = 5.3 + fi * 0.9 + hash(fi + 3.0) * 0.3;
    float line = 1.0 - smoothstep(0.012, 0.012 + w * 1.4, abs(r - ri));
    float dir = mod(fi, 2.0) * 2.0 - 1.0;
    float cells = 9.0 + fi * 4.0;
    float cell = floor((ang / 6.2831853 + uTime * 0.004 * dir + hash(fi) ) * cells);
    float on = step(0.2, hash(cell + fi * 31.0));
    float dim = mix(0.22, 1.0, step(0.45, hash(cell * 1.7 + fi * 7.0)));
    float pulse = pow(0.5 + 0.5 * sin(ri * 1.15 - uTime * 2.5 + hash(fi + 9.0) * 1.5), 3.0);
    float kick = exp(-pow((ri - 4.4 - uKick * 8.0) * 1.2, 2.0)) * step(0.001, uKick) * (1.0 - uKick);
    vec3 c = mix(uBlue, uCyan, hash(fi + 1.0));
    c = mix(c, uViolet, step(0.72, hash(fi * 5.3 + cell * 0.31)));
    col += c * line * on * dim * (0.35 + 1.5 * pulse + 4.0 * kick) * smoothstep(14.0, 9.0, r);
  }

  // Reflejo de la columna y la plataforma sobre un suelo negro pulido.
  float sheen = exp(-(r - 4.7) * 0.75) * 0.16 + exp(-(r - 4.7) * 0.22) * 0.035;
  // Estela vertical hacia la cámara, como en un suelo de espejo (la cámara queda en −y del plano).
  float streak = exp(-vP.x * vP.x * 0.5) * smoothstep(-4.0, -7.5, vP.y) * exp((vP.y + 4.7) * 0.16) * 0.12;
  col += uBlue * sheen + mix(uBlue, uCyan, 0.4) * streak;

  gl_FragColor = vec4(col * uOn, 1.0);
}
