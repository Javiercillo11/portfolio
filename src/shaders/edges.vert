#include "./pieceMotion.glsl"
uniform float uHeightScale;
varying float vHeight;
void main() {
  vHeight = position.y / uHeightScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(movePiece(position, pieceRotation()), 1.0);
}
