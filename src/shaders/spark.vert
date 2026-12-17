// Destellos sobre la superficie: apagados casi siempre, se encienden de golpe.
#include "./pieceMotion.glsl"
attribute float aSeed;
uniform float uSize, uScale, uHeightScale, uReveal;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(movePiece(position, pieceRotation()), 1.0);
  float on = step(position.y / uHeightScale, uReveal);
  vA = pow(0.5 + 0.5 * sin(uTime * (1.2 + aSeed * 2.6) + aSeed * 40.0), 7.0) * on;
  gl_PointSize = uSize * (0.35 + vA) * uScale / -mv.z;
  gl_Position = projectionMatrix * mv;
}
