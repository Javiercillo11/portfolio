// Columna: mezcla de holograma azul (portada) y cristal oscuro iridiscente (de cerca).
uniform vec3 uBlue, uCyan, uViolet, uCore;
uniform float uTime, uReveal, uSweep, uDim, uPieces, uRim, uBody, uCrystal;
varying vec3 vNormal, vViewDir, vObj, vWorld;
varying float vHeight, vIndex;

float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Irisación acotada a la gama de la escena: azul → turquesa → blanco azulado → violeta → azul.
vec3 film(float t) {
  t = fract(t) * 4.0;
  vec3 blue = vec3(0.02, 0.2, 1.0), turq = vec3(0.08, 0.8, 0.9), white = vec3(0.78, 0.9, 1.0), violet = vec3(0.45, 0.22, 1.0);
  vec3 c = mix(blue, turq, smoothstep(0.0, 1.0, t));
  c = mix(c, white, smoothstep(1.0, 2.0, t));
  c = mix(c, violet, smoothstep(2.0, 3.0, t));
  return mix(c, blue, smoothstep(3.0, 4.0, t));
}

void main() {
  if (vHeight > uReveal) discard;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);

  // Piezas pares: huesos; impares: discos intervertebrales.
  float piece = floor(vIndex * (uPieces - 1.0) + 0.5);
  float disc = mod(piece, 2.0);
  float bone = floor(piece * 0.5);

  // ── Holograma ──
  float fres = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.2);
  float alt = 1.0 - step(0.5, abs(mod(bone, 3.0) - 1.0));
  float vio = clamp(alt * smoothstep(0.12, 0.5, vHeight) * 0.85 + smoothstep(0.7, 1.0, vHeight) * 0.3, 0.0, 1.0);
  vec3 base = mix(uBlue, uViolet, vio);
  vec3 rim = mix(uCyan, mix(uCyan, uViolet, 0.55), vio);
  float lit = 0.5 + 0.5 * dot(N, normalize(vec3(0.35, 0.55, 0.75)));
  float scan = smoothstep(0.8, 1.0, sin(vHeight * 460.0 - uTime * 2.4));
  float shimmer = 0.9 + 0.1 * sin(vHeight * 70.0 + uTime * 1.3 + piece);
  vec3 holo = base * (0.1 + 0.42 * lit) * uBody * shimmer;
  holo += rim * fres * uRim;
  holo += uCore * pow(fres, 6.0) * 0.4;
  holo += rim * scan * 0.07;
  holo += disc * (uCyan * 0.4 + uCore * fres * 0.35);

  // ── Cristal ──
  // Normal facetada (derivadas de la posición) con algo de rugosidad: caras que brillan por separado.
  vec3 Nf = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (dot(Nf, V) < 0.0) Nf = -Nf;
  float n1 = noise(vObj * 5.0);
  float n2 = noise(vObj * 17.0 + 4.0);
  vec3 bump = vec3(noise(vObj * 11.0), noise(vObj * 11.0 + 7.0), noise(vObj * 11.0 + 13.0)) - 0.5;
  vec3 Nc = normalize(mix(N, Nf, 0.55) + bump * 0.45);
  float ndv = clamp(dot(Nc, V), 0.0, 1.0);
  float fc = pow(1.0 - ndv, 2.0);
  vec3 R = reflect(-V, Nc);

  // Reflejo de un entorno imaginario: franjas de luz que recorren la superficie.
  float bands = smoothstep(0.35, 1.0, sin(R.y * 5.0 + R.x * 3.0 + n1 * 5.0 + uTime * 0.25));
  float sky = smoothstep(-0.2, 0.9, R.y);
  vec3 iri = film(ndv * 1.25 + n1 * 0.7 + vHeight * 1.6 + R.x * 0.25 + uTime * 0.02);
  vec3 iri2 = film(fc * 1.7 + n2 * 0.5 + 0.33);

  vec3 crystal = vec3(0.0, 0.01, 0.045) + base * (0.08 + 0.14 * lit);
  crystal += iri * bands * (0.1 + 0.38 * sky);
  crystal += iri2 * fc * 0.7 + rim * fres * 0.35;
  crystal += iri * pow(n2, 3.0) * 0.22;
  // Brillos especulares de tres luces: blanco azulado, violeta y turquesa.
  crystal += vec3(0.8, 0.93, 1.0) * pow(max(dot(R, normalize(vec3(0.4, 0.7, 0.6))), 0.0), 60.0) * 1.0;
  crystal += vec3(0.55, 0.35, 1.0) * pow(max(dot(R, normalize(vec3(-0.7, 0.2, 0.5))), 0.0), 30.0) * 0.45;
  crystal += vec3(0.2, 0.85, 0.95) * pow(max(dot(R, normalize(vec3(0.6, -0.4, 0.5))), 0.0), 26.0) * 0.35;
  // Los discos conservan un filo de luz azul para separar las vértebras.
  crystal += disc * (uCyan * 0.12 + iri2 * fc * 0.4);

  vec3 col = mix(holo, crystal, uCrystal);

  // Frente del revelado y banda de luz al volver del detalle.
  float edge = smoothstep(uReveal - 0.022, uReveal, vHeight);
  col += uCore * edge * 2.6;
  float sweep = exp(-pow((vHeight - uSweep) * 13.0, 2.0));
  col += mix(uCyan, uCore, 0.5) * sweep * 1.5;

  gl_FragColor = vec4(col * uDim, 1.0);
}
