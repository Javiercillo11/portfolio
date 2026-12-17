// Movimiento propio de cada vértebra: flota, cabecea y gira un poco sobre su centro,
// con un desfase que recorre la columna como una onda. Lo comparten la superficie,
// los contornos y los destellos para que se muevan juntos.
attribute float aIndex;     // orden de la pieza, 0 (sacro) → 1 (atlas)
attribute vec3 aCenter;     // centro de la pieza
uniform float uTime, uWave, uFloat;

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
  return rz * rx * ry;
}

vec3 pieceOffset() {
  float ph = piecePhase(), amp = pieceAmp();
  return amp * vec3(0.02 * sin(uTime * 0.6 + ph * 3.1), 0.01 * sin(uTime * 0.9 + ph), 0.02 * cos(uTime * 0.5 + ph * 1.3));
}

vec3 movePiece(vec3 p, mat3 r) { return r * (p - aCenter) + aCenter + pieceOffset(); }
