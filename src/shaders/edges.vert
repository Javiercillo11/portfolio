uniform float uHeightScale;
varying float vHeight;
void main() {
  vHeight = position.y / uHeightScale;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
