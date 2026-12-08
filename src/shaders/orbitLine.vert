#include "./orbit.glsl"
attribute float aT;
varying float vT;
void main() {
  vT = aT;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(orbit(aT), 1.0);
}
