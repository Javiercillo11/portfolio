// Cara de la tarjeta: vidrio ahumado «sumergido». Deja ver lo que hay detrás, borroso y ondulado,
// con un tinte tenue, un filo fino y la preview animada de la sección cuando está activa.
uniform vec2 uSize;
uniform vec3 uGlow, uTint, uTintB;
uniform float uFocus, uOpacity, uHover, uTime, uRadius, uKind;
uniform float uDetail, uHasPhoto, uCalm;   // uCalm: pantalla atenuada, para poner contenido encima   // 1 cuando la tarjeta es la pantalla del detalle · hay foto
uniform sampler2D uPhoto;
uniform sampler2D uCover;   // portada animada: miniatura en bucle de lo que hay dentro
uniform float uHasCover;
uniform float uBand;         // 1: banda oscura tras el título centrado · 0: portada a tarjeta completa, sin banda
uniform vec2 uMouse;         // posición del ratón sobre la tarjeta, en unidades de la tarjeta
uniform sampler2D uScene;   // la escena sin tarjetas, a baja resolución
uniform vec2 uRes;          // tamaño del lienzo en píxeles
varying vec2 vUv;
varying vec3 vNormal, vViewDir;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 7.3; a *= 0.5; }
  return s;
}

// Motivo animado de cada sección, en coordenadas de la tarjeta (p) y con el tiempo t.
float motif(vec2 p, float t) {
  if (uKind < 0.5) {            // sobre mí: ondas de radar desde un foco
    float d = length(p - vec2(0.62, 0.05));
    return smoothstep(0.035, 0.0, abs(fract(d * 2.6 - t * 0.35) - 0.5) - 0.44) * smoothstep(1.5, 0.1, d);
  } else if (uKind < 1.5) {     // skills: rejilla de nodos que se encienden
    vec2 g = p * 6.5;
    vec2 c = floor(g);
    float on = step(0.55, fract(hash(c) + t * (0.08 + 0.12 * hash(c + 3.0))));
    return smoothstep(0.34, 0.2, length(fract(g) - 0.5)) * (0.15 + 0.85 * on);
  } else if (uKind < 2.5) {     // experiencia: barras de una línea de tiempo que avanzan
    float row = floor(p.y * 9.0);
    float x = fract(p.x * 0.55 + t * (0.05 + 0.09 * hash(vec2(row, 1.0))) + hash(vec2(row, 7.0)));
    float bar = step(x, 0.25 + 0.5 * hash(vec2(row, 3.0)));
    return bar * step(0.25, fract(p.y * 9.0)) * step(fract(p.y * 9.0), 0.62);
  } else if (uKind < 3.5) {     // proyectos: ventanas que derivan
    float s = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      vec2 c = vec2(0.25 + 0.8 * sin(t * 0.21 + fi * 2.1), 0.42 * sin(t * 0.17 + fi * 1.3));
      float d = sdRoundBox(p - c, vec2(0.34, 0.2) * (0.7 + 0.2 * fi), 0.03);
      s += smoothstep(0.012, 0.0, abs(d)) + smoothstep(0.0, -0.3, d) * 0.12;
    }
    return s;
  } else if (uKind < 4.5) {     // formación: franjas diagonales que barren
    float k = fract((p.x + p.y * 0.6) * 2.2 - t * 0.22);
    return smoothstep(0.0, 0.06, k) * smoothstep(0.42, 0.3, k);
  }
  // contacto: señal de onda
  float s = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y = 0.22 * sin(p.x * (3.0 + fi * 1.7) + t * (0.9 + fi * 0.4) + fi) * (0.6 + 0.4 * sin(t * 0.3 + fi));
    s += smoothstep(0.018, 0.0, abs(p.y - y + 0.05)) * (1.0 - 0.25 * fi);
  }
  return s;
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRoundBox(p, uSize * 0.5, uRadius);
  // En el detalle las esquinas pasan de redondeadas a achaflanadas.
  vec2 ap = abs(p);
  vec2 hb = uSize * 0.5;
  float dCh = max(max(ap.x - hb.x, ap.y - hb.y), (ap.x + ap.y - (hb.x + hb.y - 0.17)) * 0.70710678);
  d = mix(d, dCh, uDetail);
  float aa = fwidth(d);
  float inside = 1.0 - smoothstep(-aa, aa, d);
  if (inside < 0.01) discard;

  // Canto: un bisel fino, no un trazo. Solo se enciende donde le da la luz (arriba a la izquierda) y un poco en la esquina opuesta.
  float line = 1.0 - smoothstep(0.0025, 0.0025 + aa * 1.2, abs(d + 0.01));
  float glow = exp(-abs(d + 0.01) * 30.0);
  float bevel = dot(normalize(p / uSize + 1e-4), normalize(vec2(-0.55, 0.83)));
  float catchLight = pow(clamp(bevel * 0.5 + 0.5, 0.0, 1.0), 3.0) + 0.25 * pow(clamp(-bevel, 0.0, 1.0), 6.0);
  float fres = pow(max(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0), 2.0);

  // Las tarjetas no activas se rompen en bandas, como una señal con interferencias.
  float away = 1.0 - uFocus;
  vec2 q = p;
  float band = floor(vUv.y * 22.0);
  q.x += (hash(vec2(band, floor(uTime * 9.0))) - 0.5) * 0.07 * away * step(0.93, hash(vec2(band * 1.7, floor(uTime * 3.0))));

  // Preview: flujo de color con el motivo de la sección encima.
  float t = uTime;
  float flow = fbm(q * 1.5 + vec2(t * 0.07, -t * 0.045) + fbm(q * 2.3 - t * 0.06) * 0.9);
  vec3 preview = mix(uTint, uTintB, smoothstep(0.3, 0.75, flow)) * (0.07 + 0.36 * flow * flow);
  float m = uHasCover > 0.5 ? 0.0 : motif(q, t);
  preview += mix(uTint, uTintB, 0.35) * m * (0.14 + 0.2 * uFocus);
  // Una banda más oscura detrás del título, centrado, para que se lea.
  preview *= 1.0 - 0.55 * uBand * exp(-pow(p.y / (uSize.y * 0.2), 2.0));
  float grain = hash(vUv * uSize * 160.0 + fract(t) * 13.0);
  preview *= 0.92 + 0.16 * grain;

  vec2 suv = gl_FragCoord.xy / uRes;
  vec3 smoke = mix(mix(vec3(0.2, 0.3, 0.36), vec3(0.3, 0.27, 0.38), smoothstep(0.2, 0.8, vUv.x + (vUv.y - 0.5) * 0.4)), uTint, 0.4);
  // Placa de agua: ondas anchas que desplazan la imagen, rizado medio que la rompe en manchas
  // y un temblor fino. Todo se mueve despacio, así que lo de detrás «nada» dentro de la tarjeta.
  vec2 warp = vec2(fbm(p * 1.3 + vec2(t * 0.09, 3.1)), fbm(p * 1.3 + vec2(7.7, -t * 0.08))) - 0.5;
  vec2 ripple = vec2(noise(p * 3.2 + warp * 2.5 + vec2(t * 0.2, 1.7)), noise(p * 3.2 + warp * 2.5 + vec2(5.3, t * 0.17))) - 0.5;
  vec2 fine = vec2(noise(p * 11.0 - t * 0.3), noise(p * 11.0 + 9.0 + t * 0.26)) - 0.5;
  vec2 bend = warp * 0.034 + ripple * 0.02 + fine * 0.006 + (vUv - 0.5) * 0.01;
  // El ratón levanta ondas en la placa.
  vec2 dm = p - uMouse;
  float dd = length(dm);
  bend += normalize(dm + 1e-4) * sin(dd * 24.0 - t * 7.0) * exp(-dd * 3.2) * 0.022 * uHover;
  float asp = uRes.x / uRes.y;
  vec3 behind = vec3(0.0);
  // GLASS_TAPS: muestras del desenfoque de lo que hay tras el vidrio (16; 8 en calidad baja, ver world/Card.js).
  for (int i = 0; i < GLASS_TAPS; i++) {
    float a = float(i) * 2.39996;
    float rr = sqrt((float(i) + 0.5) / float(GLASS_TAPS)) * 0.012;
    // Se recortan los brillos (destellos, bordes) para que no quemen el vidrio.
    behind += min(texture2D(uScene, suv + bend + vec2(cos(a), sin(a) * asp) * rr).rgb, vec3(0.5));
  }
  behind /= float(GLASS_TAPS);
  // Cáusticas suaves: la luz se mueve por dentro del vidrio.
  float caustic = 0.8 + 0.4 * noise(p * 3.5 + vec2(t * 0.22, -t * 0.18));

  // Vidrio oscuro: lo de detrás se adivina con suavidad, teñido y muy atenuado, sin llegar a blanquear.
  // El tinte solo colorea a medias: si multiplicara del todo, una tarjeta cálida apagaría la columna azul.
  // Vidrio de color: lo de detrás pasa filtrado por el tinte (se queda con su color) y muy atenuado.
  // Vidrio ahumado: el tinte de cada tarjeta se rebaja hacia un gris petróleo/violáceo común (smoke).
  vec3 glass = behind * 0.17 * caustic * mix(vec3(1.0), smoke * 1.9, 0.6);
  glass += smoke * (0.012 + 0.03 * vUv.y * vUv.y);         // cuerpo del vidrio: más denso arriba, casi negro abajo
  glass += mix(smoke, vec3(0.45, 0.55, 0.7), 0.3) * fres * 0.035;   // reflejo rasante, muy suave
  // Al pasar el ratón la preview se aviva y aparece un punto de luz bajo el puntero.
  vec3 fill = glass + preview * (0.03 + 0.14 * uFocus + 0.3 * uHover);
  fill += uTint * exp(-dd * 3.5) * 0.14 * uHover;
  fill *= 0.95 + 0.1 * grain;

  // Las tarjetas que no están en el centro no son lisas: su cara es agua que se mueve. Refleja lo que tiene delante
  // (la escena, vista en espejo y rota por el rizado) y la luz resbala por las crestas.
  float side = (1.0 - smoothstep(0.55, 1.0, uFocus)) * (1.0 - uDetail);
  vec3 wn = normalize(vec3(-(warp * 1.6 + ripple) * 2.4, 1.0));   // normal de la superficie rizada, en el plano de la tarjeta
  vec3 mirror = min(texture2D(uScene, vec2(1.0 - suv.x, suv.y) + wn.xy * 0.09).rgb, vec3(0.6));
  fill += mirror * mix(vec3(1.0), smoke * 1.9, 0.45) * (0.12 + 0.3 * fres) * side;
  float crest = pow(max(dot(wn, normalize(vec3(-0.3, 0.42, 0.86))), 0.0), 26.0);
  fill += mix(smoke, vec3(0.6, 0.72, 0.85), 0.4) * crest * 0.06 * side;

  // Portada: la miniatura animada de la sección, vista a través del agua. En las tarjetas no activas
  // hereda la interferencia (bandas desplazadas y canales de color separados).
  if (uHasCover > 0.5) {
    vec2 cuv = q / uSize + 0.5 + bend * 0.45;
    vec2 ca = vec2(0.001 + 0.003 * away, 0.0);
    vec3 cover = vec3(texture2D(uCover, cuv + ca).r, texture2D(uCover, cuv).g, texture2D(uCover, cuv - ca).b);
    // Solo en la tarjeta centrada; ocupa toda la tarjeta, con una banda más oscura detrás del título.
    float k = smoothstep(0.8, 1.0, uFocus) * (1.0 - uDetail);
    k *= 1.0 - 0.5 * uBand * exp(-pow(p.y / (uSize.y * 0.18), 2.0));
    // Lo de detrás se apaga un poco bajo la portada para que el dibujo se lea.
    float lum = max(cover.r, max(cover.g, cover.b));
    fill *= 1.0 - 0.55 * smoothstep(0.02, 0.3, lum) * k * (0.4 + 0.6 * uFocus);
    fill += cover * k * caustic * (0.1 + 0.8 * uFocus + 0.3 * uHover) * (0.85 + 0.3 * grain);
    // En las vecinas la portada también está, pero hundida: muy removida por el agua, apagada y teñida por el vidrio.
    vec2 duv = q / uSize + 0.5 + bend * 2.4 + wn.xy * 0.035;
    vec3 deep = vec3(texture2D(uCover, duv + ca * 2.0).r, texture2D(uCover, duv).g, texture2D(uCover, duv - ca * 2.0).b);
    fill += deep * mix(vec3(1.0), uTint * 1.9, 0.5) * caustic * 0.5 * side * (0.85 + 0.3 * grain);
  }

  // Pantalla del detalle: la foto (o la preview a plena fuerza), movida por el agua.
  if (uDetail > 0.001) {
    vec2 muv = vUv + bend * 0.7;
    vec3 media = preview * 2.2 + glass * 0.6 + uTint * 0.03;
    if (uHasPhoto > 0.5) {
      // Foto cuadrada en marco apaisado: se usa todo el ancho y se recorta en vertical.
      vec3 photo = texture2D(uPhoto, vec2(muv.x, (muv.y - 0.5) * (uSize.y / uSize.x) + 0.56)).rgb;
      media = mix(photo, photo * (uTint * 1.1 + 0.4), 0.12) * 0.85;
    }
    // Estela del ratón: una mancha oscura llena de motas que centellean, como al remover el agua.
    float wake = exp(-dd * 2.4) * uHover * (1.0 - uCalm);
    vec2 cell = floor((p + bend * 3.0) * 44.0);
    float mote = step(0.7, hash(cell)) * (0.45 + 0.55 * sin(t * 6.0 + hash(cell + 3.0) * 40.0));
    media = mix(media, media * 0.16 + (uTint * 1.4 + 0.45) * mote, wake);
    // Con contenido encima la pantalla baja a un vidrio oscuro, algo más claro hacia los bordes.
    media *= mix(1.0, 0.16 + 0.2 * smoothstep(0.25, 1.3, length(p * vec2(0.8, 1.2))), uCalm);
    fill = mix(fill, media * (0.88 + 0.24 * grain), uDetail);
  }

  // Filo fino y discreto, sin blanco: apenas más claro que el vidrio; se aviva algo con el foco y el hover.
  float energy = 0.3 + 0.7 * uFocus + 0.8 * uHover;
  vec3 rimCol = mix(smoke, vec3(0.55, 0.66, 0.78), 0.35);
  vec3 col = fill + rimCol * (line * (0.1 + 0.3 * catchLight) + glow * 0.02 * catchLight) * (0.4 + 0.6 * energy) * (1.0 - 0.8 * uDetail);

  // Dentro del detalle la escena se oscurece; la pantalla compensa para seguir legible.
  col *= 1.0 + 0.55 * uDetail;
  gl_FragColor = vec4(col, inside * uOpacity);
}
