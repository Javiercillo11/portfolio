// Columna: cada vértebra flota suelta y se agita más con la velocidad del scroll.
#include "./pieceMotion.glsl"
attribute float aHeight;
attribute vec3 aStraight;   // posición en la columna recta: el material va pegado a la vértebra
varying vec3 vNormal, vViewDir;
varying float vHeight, vIndex;
varying vec3 vObj, vWorld;
varying float vLock;   // 1 justo cuando la pieza está encajando (portada)

void main() {
  mat3 r = pieceRotation();
  vec3 p = movePiece(position, r);
  vec3 n = r * normal;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vNormal = normalize(mat3(modelMatrix) * n);
  vViewDir = normalize(cameraPosition - wp.xyz);
  vObj = aStraight;
  float loose = pieceLoose();
  vLock = exp(-pow((loose - 0.08) / 0.07, 2.0));   // campana justo antes de quedar en su sitio
  vWorld = wp.xyz;
  vHeight = aHeight;
  vIndex = aIndex;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
