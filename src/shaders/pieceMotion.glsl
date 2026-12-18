// Movimiento propio de cada vértebra: flota, cabecea y gira un poco sobre su centro,
// con un desfase que recorre la columna como una onda. Lo comparten la superficie,
// los contornos y los destellos para que se muevan juntos.
attribute float aIndex;     // orden de la pieza, 0 (sacro) → 1 (atlas)
attribute vec3 aCenter;     // centro de la pieza
uniform float uTime, uWave, uFloat;
// Portada: las piezas flotan sueltas en una nube y acuden a su sitio con el scroll.
uniform float uAssemble;    // 0 todas sueltas, 1 columna montada
uniform vec3 uCloud;        // centro de la nube, en coordenadas de la columna
uniform vec3 uMouseL;       // punto bajo el ratón, en coordenadas de la columna
uniform vec4 uScatter;      // radio mínimo y máximo de la nube · achatado vertical · escalonado del encaje
uniform vec3 uLoose;        // giro en espiral al acudir · velocidad de volteo · fuerza con que aparta el ratón
uniform float uPieces;      // número de piezas
uniform vec3 uPieceBase[32];   // sitio de cada pieza en la nube, respecto a su centro (lo calcula Spine.js)
uniform vec4 uPieceFall[32];   // entrada: desplazamiento (xyz) y giro extra (w) de cada pieza mientras cae al agua (Plunge.js)
int pieceId() { return int(aIndex * (uPieces - 1.0) + 0.5); }

float pieceHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// Cuánto de suelta está esta pieza (1 flotando, 0 encajada). Se encajan de abajo arriba, escalonadas.
float pieceLoose() {
  float k = clamp((uAssemble - aIndex * uScatter.w) / max(1.0 - uScatter.w, 0.001), 0.0, 1.0);
  return 1.0 - k * k * (3.0 - 2.0 * k);
}
mat3 axisAngle(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(k * a.x * a.x + c, k * a.x * a.y + s * a.z, k * a.x * a.z - s * a.y,
              k * a.x * a.y - s * a.z, k * a.y * a.y + c, k * a.y * a.z + s * a.x,
              k * a.x * a.z + s * a.y, k * a.y * a.z - s * a.x, k * a.z * a.z + c);
}

float piecePhase() { return aIndex * 9.0 + fract(sin(aIndex * 91.7) * 43758.5) * 0.8; }
// El scroll (uWave) agita más las piezas.
float pieceAmp() { return uFloat * (1.0 + min(abs(uWave), 1.0)); }

mat3 pieceRotation() {
  float ph = piecePhase(), amp = pieceAmp();
  float a = uWave * sin(aIndex * 40.0 + uTime * 2.0) * 0.22 + amp * 0.07 * sin(uTime * 0.55 + ph);
  float b = amp * 0.03 * sin(uTime * 0.8 + ph * 1.7);
  float c = amp * 0.03 * cos(uTime * 0.7 + ph * 2.3);
  mat3 ry = mat3(cos(a), 0.0, -sin(a), 0.0, 1.0, 0.0, sin(a), 0.0, cos(a));
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cos(b), sin(b), 0.0, -sin(b), cos(b));
  mat3 rz = mat3(cos(c), sin(c), 0.0, -sin(c), cos(c), 0.0, 0.0, 0.0, 1.0);
  mat3 r = rz * rx * ry;
  // Suelta, la pieza voltea sobre un eje propio; el giro se deshace según se acerca a su sitio.
  float s = pieceLoose();
  if (s > 0.0) {
    float id = aIndex * 53.0 + 1.0;
    vec3 axis = normalize(vec3(pieceHash(id + 41.0), pieceHash(id + 43.0), pieceHash(id + 47.0)) - 0.5 + 1e-4);
    r = axisAngle(axis, s * (pieceHash(id + 51.0) * 6.2832 + uTime * uLoose.y * (0.12 + 0.3 * pieceHash(id + 57.0)) + uPieceFall[pieceId()].w)) * r;
  }
  return r;
}

vec3 pieceOffset() {
  float ph = piecePhase(), amp = pieceAmp();
  return amp * vec3(0.02 * sin(uTime * 0.6 + ph * 3.1), 0.01 * sin(uTime * 0.9 + ph), 0.02 * cos(uTime * 0.5 + ph * 1.3));
}

// Centro de la pieza: su sitio en la columna o, suelta, un punto de la nube que deriva despacio y se aparta del ratón.
vec3 pieceCentre() {
  float s = pieceLoose();
  if (s <= 0.0) return aCenter;
  float id = aIndex * 53.0 + 1.0;
  vec3 cloud = uCloud + uPieceBase[pieceId()];
  cloud += 0.22 * vec3(sin(uTime * 0.21 + id), sin(uTime * 0.17 + id * 1.7), cos(uTime * 0.19 + id * 2.3)) * min(uLoose.y, 1.0);
  vec3 dm = cloud - uMouseL;
  cloud += normalize(dm + 1e-4) * uLoose.z * exp(-dot(dm, dm) / 1.1);
  vec3 c = mix(aCenter, cloud, s);
  // Acude en espiral alrededor del eje: el giro es nulo suelta del todo y encajada.
  float a = s * (1.0 - s) * 4.0 * uLoose.x * (pieceHash(id + 3.0) > 0.5 ? 1.0 : -1.0);
  c.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * c.xz;
  return c + uPieceFall[pieceId()].xyz * s;
}

vec3 movePiece(vec3 p, mat3 r) { return r * (p - aCenter) + pieceCentre() + pieceOffset(); }
