// Columna: mezcla de holograma azul (portada) y cristal oscuro iridiscente (de cerca).
uniform vec3 uBlue, uCyan, uViolet, uCore;
uniform vec3 uFilm0, uFilm1, uFilm2, uFilm3;   // gama de la irisación del cristal
uniform vec3 uPearl0, uPearl1, uPearl2, uPearl3;   // gama de la película fina (variante oscura)
uniform float uDark;   // 0 cristal azul, 1 mineral oscuro
uniform float uBump, uKey;   // altura del relieve y luz principal
uniform vec3 uSection;   // color de la sección activa (tinte de su tarjeta), suavizado
uniform vec4 uMirror;    // x: fuerza del reflejo · y: película fina · z: luz ambiental y de sección · w: desenfoque
uniform samplerCube uEnv;   // lo que rodea a la columna (CubeCamera), para los reflejos
uniform float uEnvOn;
uniform float uDiscs;
uniform float uTime, uReveal, uSweep, uDim, uPieces, uRim, uBody, uCrystal;
varying vec3 vNormal, vViewDir, vObj, vWorld;
varying float vHeight, vIndex;
varying float vLock;
uniform float uFlash;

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

// Inclusiones minerales (variante oscura): recorre los cuatro tonos de uPearl.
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

  // Con discos (uDiscs = 1) las piezas pares son huesos y las impares discos; sin ellos, todas son huesos.
  float piece = floor(vIndex * (uPieces - 1.0) + 0.5);
  float disc = mod(piece, 2.0) * uDiscs;
  float bone = uDiscs > 0.5 ? floor(piece * 0.5) : piece;

  // DARK_ONLY (world/Spine.js): con la columna oscura fija, el holograma y el cristal no se ven y no se calculan.
  vec3 col = vec3(0.0);
#ifndef DARK_ONLY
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

  col = mix(holo, crystal, uCrystal);
#endif

  // ── Metal oscuro erosionado ──
  // Superficie orgánica con relieve, poros y vetas, pero reflectante: no tiene color propio, lo toma del entorno.
  if (uDark > 0.001) {
    vec3 q = vObj;
    // Relieve en cuatro escalas: erosión ancha, vetas, poros y micrograno.
    float h1 = noise(q * 5.0 + 1.7);
    float ridge = 1.0 - abs(2.0 * noise(q * 10.0 + 2.0) - 1.0);
    float h2 = noise(q * 21.0 + 4.0);
    float h3 = noise(q * 60.0 + 9.0);
    float hgt = h1 * 0.45 + ridge * ridge * 0.3 + h2 * 0.22 + h3 * 0.09;
    // Normal perturbada por la pendiente del relieve (bump por derivadas, sin texturas ni UV).
    vec3 dpx = dFdx(vWorld), dpy = dFdy(vWorld);
    vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
    float det = dot(dpx, r1);
    vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2) / max(abs(det), 1e-9);
    vec3 Ng = normalize(N - grad * uBump);
    float ndvS = clamp(dot(Ng, V), 0.0, 1.0);
    float graze = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    // Oclusión barata: lo que queda cerca del eje (huecos y juntas) y los discos, más oscuros; y las cavidades del relieve.
    float occ = mix(0.25, 1.0, smoothstep(0.2, 0.75, length(vObj.xz / vec2(1.07, 0.78)))) * (1.0 - 0.5 * disc);
    float cav = mix(0.28, 1.0, smoothstep(0.3, 0.6, hgt));
    occ *= cav;
    // Rugosidad por zonas (0.30–0.90); algunas crestas, pulidas por el roce, dan reflejos rotos y pequeños.
    float rough = mix(0.3, 0.9, smoothstep(0.3, 0.75, noise(q * 2.1 + 5.0)));
    float worn = smoothstep(0.6, 0.8, noise(q * 7.0 + 12.0)) * smoothstep(0.5, 0.72, hgt);
    rough = mix(rough, 0.45, worn * 0.8);
    float shin = 2.0 / pow(rough, 4.0) - 2.0;
    // Sin color propio: el cuerpo es casi negro y todo el color llega de lo que refleja (entorno, luz de las
    // esquinas y sección activa), como metal oscuro sin pulir. El relieve y la rugosidad rompen el reflejo.
    vec3 Lk = normalize(vec3(-0.6, 0.6, 0.55));
    float key = max(dot(Ng, Lk), 0.0) * smoothstep(0.05, 0.65, dot(N, Lk));
    vec3 dark = vec3(0.02, 0.02, 0.03) * (0.3 + key) * occ;
    vec3 Rg = reflect(-V, Ng);
    // 1 · Entorno real (CubeCamera: tarjetas, racimos, cúpula). Las zonas rugosas lo leen muy borroso; las pulidas, nítido.
    float lod = mix(0.6, 4.2, smoothstep(0.42, 0.9, rough)) * uMirror.w;
    vec3 env = min(textureCube(uEnv, Rg, lod).rgb, vec3(2.0)) * uEnvOn;
    env = pow(env, vec3(1.2)) * 1.3;
    // 2 · Luz ambiental de las cuatro esquinas (la misma que tiñe el agua, que el cubemap no ve): según hacia dónde
    //     mire cada cara refleja petróleo (arriba a la derecha), turquesa (abajo a la derecha) o violeta (izquierda).
    float rgt = smoothstep(-0.3, 0.8, Rg.x), lft = smoothstep(0.3, -0.8, Rg.x);
    float up = smoothstep(-0.1, 0.7, Rg.y), dn = smoothstep(0.1, -0.6, Rg.y);
    vec3 amb = vec3(0.047, 0.088, 0.106) * rgt * up + vec3(0.048, 0.12, 0.14) * rgt * dn
             + vec3(0.07, 0.046, 0.135) * lft * (dn + 0.45 * (1.0 - up));
    // 3 · Luz de la sección activa: la «sala» toma su color, más fuerte por arriba y delante.
    float room = 0.2 + 0.8 * smoothstep(-0.6, 0.9, Rg.y * 0.7 + Rg.z * 0.3);
    env = (env + amb * uMirror.z * 4.0) * uMirror.x + uSection * room * uMirror.z * 0.5;
    // Película fina: irisa el reflejo según el ángulo; se nota sobre todo en el filo rasante.
    float n3 = noise(q * 1.6 + uTime * 0.03);
    vec3 filmD = pearl(clamp(dot(N, V), 0.0, 1.0) * 1.5 + n3 * 1.1 + vHeight * 0.8);
    float fr = mix(0.22, 0.5, worn) + 0.6 * pow(1.0 - ndvS, 3.0);   // semimetal: refleja también de frente
    dark += env * mix(vec3(1.0), filmD * 1.5, uMirror.y) * fr * occ;
    dark += filmD * graze * 0.3 * uMirror.y * occ;
    // Brillo de la luz principal: ancho y débil en lo rugoso, pequeño y vivo en las crestas pulidas.
    float specAmt = (0.04 + 0.3 * worn) * (shin + 2.0) * 0.125;
    dark += vec3(0.8, 0.95, 1.05) * pow(max(dot(Ng, normalize(Lk + V)), 0.0), shin) * key * specAmt * uKey * occ;
    // Contraluz frío muy fino, para que la silueta no se pierda contra el fondo.
    dark += vec3(0.06, 0.22, 0.3) * graze * 0.2 * occ;
    col = mix(col, dark, uDark);
  }

  // Frente del revelado y banda de luz al volver del detalle.
  float edge = smoothstep(uReveal - 0.022, uReveal, vHeight);
  col += uCore * edge * 2.6 * (1.0 - 0.6 * uDark);
  float sweep = exp(-pow((vHeight - uSweep) * 13.0, 2.0));
  col += mix(uCyan, uCore, 0.5) * sweep * 1.5 * (1.0 - 0.8 * uDark);

  // Portada: cada vértebra se enciende un instante por el filo mientras encaja.
  col += mix(uCyan, uCore, 0.4) * vLock * vLock * uFlash * (0.15 + pow(1.0 - abs(dot(N, V)), 2.0));
  gl_FragColor = vec4(col * uDim, 1.0);
}
