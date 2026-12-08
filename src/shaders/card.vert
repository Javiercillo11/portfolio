varying vec2 vUv;
varying vec3 vNormal, vViewDir, vLocalN;
void main() {
  vUv = uv;
  vLocalN = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
