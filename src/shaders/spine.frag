// Columna: mezcla de holograma azul (portada) y cristal oscuro iridiscente (de cerca).
uniform vec3 uBlue, uCyan, uViolet, uCore;
uniform vec3 uFilm0, uFilm1, uFilm2, uFilm3;   // gama de la irisación del cristal
uniform vec3 uPearl0, uPearl1, uPearl2, uPearl3;   // gama de la película fina (variante oscura)
uniform float uDark;   // 0 cristal azul, 1 oscura irisada
uniform samplerCube uEnv;   // lo que rodea a la columna (CubeCamera), para los reflejos
uniform float uEnvOn;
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
  vec3 blue = uFilm0, turq = uFilm1, white = uFilm2, violet = uFilm3;
  vec3 c = mix(blue, turq, smoothstep(0.0, 1.0, t));
  c = mix(c, white, smoothstep(1.0, 2.0, t));
  c = mix(c, violet, smoothstep(2.0, 3.0, t));
  return mix(c, blue, smoothstep(3.0, 4.0, t));
}

// Película fina (variante oscura): recorre los cuatro tonos de uPearl, como nácar o aceite.
vec3 pearl(float t) {
  t = fract(t) * 4.0;
  vec3 c = mix(uPearl0, uPearl1, smoothstep(0.0, 1.0, t));
  c = mix(c, uPearl2, smoothstep(1.0, 2.0, t));
  c = mix(c, uPearl3, smoothstep(2.0, 3.0, t));
  return mix(c, uPearl0, smoothstep(3.0, 4.0, t));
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

  // ── Oscura irisada ──
  // Cuerpo opaco casi negro que no emite luz: el color solo aparece en los reflejos, como una película
  // de aceite o titanio anodizado. Normales suaves (sin facetas) y sombra en los huecos entre vértebras.
  if (uDark > 0.001) {
    // Superficie granulada: la normal se agita a escala fina (piedra o esmalte con grano).
    vec3 gb = vec3(noise(vObj * 34.0), noise(vObj * 34.0 + 7.0), noise(vObj * 34.0 + 13.0)) - 0.5;
    vec3 Ng = normalize(N + gb * 0.22);   // casi lisa: metal líquido, no piedra
    float ndvS = clamp(dot(Ng, V), 0.0, 1.0);
    float graze = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
    vec3 Rs = reflect(-V, N);
    float n3 = noise(vObj * 1.6 + uTime * 0.03);
    // El color de la película depende del ángulo y de un grosor que varía despacio por la superficie.
    vec3 filmD = pearl(clamp(dot(N, V), 0.0, 1.0) * 1.5 + n3 * 1.1 + vHeight * 0.8);
    // Entorno de estudio imaginario: dos luces alargadas y un cielo tenue.
    float box1 = smoothstep(0.25, 0.85, Rs.y * 0.8 + Rs.x * 0.3 + (n3 - 0.5) * 0.5);
    float box2 = smoothstep(0.45, 0.95, -Rs.x * 0.9 + Rs.z * 0.2);
    float sky = smoothstep(-0.3, 1.0, Rs.y);
    // Oclusión barata: lo que queda cerca del eje (huecos y juntas) y los discos, más oscuros.
    float occ = mix(0.3, 1.0, smoothstep(0.2, 0.75, length(vObj.xz / vec2(1.07, 0.78)))) * (1.0 - 0.5 * disc);
    // 1 · Cuerpo gris lila apagado, moteado, con luz difusa suave para que se lea el volumen.
    float speck = noise(vObj * 9.0);
    // Luz principal desde arriba a la izquierda: el lado contrario cae a negro.
    vec3 Lk = normalize(vec3(-0.65, 0.55, 0.52));
    float key = smoothstep(-0.15, 0.85, dot(Ng, Lk));
    float diff = key;
    float lit = 0.06 + 0.94 * key;
    vec3 dark = vec3(0.028, 0.027, 0.04) * (0.25 + 1.1 * key) * occ;
    // 2 · Reflejo real del entorno (racimos, tarjetas, fondo), roto por el grano y teñido por la película.
    vec3 Rg = reflect(-V, Ng);
    vec3 env = min(textureCube(uEnv, Rg, 1.2).rgb, vec3(1.0)) * uEnvOn;
    float fr = 0.3 + 0.7 * pow(1.0 - ndvS, 2.0);
    dark += env * mix(vec3(1.0), filmD * 1.6, 0.55) * (0.15 + fr) * 1.1 * occ * (0.35 + 0.65 * lit);
    // 3 · Película de aceite suave en salientes y bordes.
    // Pocos reflejos y concentrados: el filo rasante del lado de la luz y la franja del foco alargado.
    float strip = smoothstep(0.62, 0.92, Rs.y * 0.8 + Rs.x * 0.3 + (n3 - 0.5) * 0.5);
    float sheen = graze * 0.55 + strip * 0.9 + box2 * 0.12;
    dark += filmD * sheen * 1.5 * (0.8 + 0.3 * speck) * occ * lit;
    // Contraluz frío muy fino en el lado en sombra, para que la silueta no se pierda.
    dark += vec3(0.1, 0.25, 0.4) * pow(graze, 2.0) * (1.0 - key) * 0.35 * occ;
    // Brillos metálicos: dos luces nítidas y un reflejo de cielo tenue en las caras de arriba.
    dark += vec3(0.95, 0.97, 1.0) * pow(max(dot(Rg, Lk), 0.0), 70.0) * 2.4 * occ;
    dark += filmD * pow(max(dot(Rg, Lk), 0.0), 12.0) * 0.8 * occ;
    dark += filmD * smoothstep(0.5, 1.0, Rg.y) * 0.05 * occ;
    // 4 · Purpurina: motas diminutas de muchos colores por toda la superficie; algunas centellean.
    vec3 cell = floor(vObj * 150.0);
    float hg = hash(cell);
    float glitter = step(0.82, hg) * (0.35 + 0.65 * step(0.97, hg) * (0.5 + 0.5 * sin(uTime * 3.0 + hash(cell + 1.0) * 40.0)));
    dark += pearl(hash(cell + 3.0) + 0.37 * hg) * glitter * 0.0 * diff;   // purpurina apagada
    col = mix(col, dark, uDark);
  }

  // Frente del revelado y banda de luz al volver del detalle.
  float edge = smoothstep(uReveal - 0.022, uReveal, vHeight);
  col += uCore * edge * 2.6;
  float sweep = exp(-pow((vHeight - uSweep) * 13.0, 2.0));
  col += mix(uCyan, uCore, 0.5) * sweep * 1.5 * (1.0 - 0.6 * uDark);

  gl_FragColor = vec4(col * uDim, 1.0);
}
