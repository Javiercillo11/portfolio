// Columna: gira levemente cada pieza sobre su propio eje según la velocidad del scroll.
attribute float aHeight;
attribute float aIndex;
attribute vec3 aCenter;
uniform float uTime, uWave;
varying vec3 vNormal, vViewDir;
varying float vHeight, vIndex;
varying vec3 vObj, vWorld;

void main() {
  vec3 p = position;
  vec3 n = normal;
  float a = uWave * sin(aIndex * 40.0 + uTime * 2.0) * 0.22;
  float c = cos(a), s = sin(a);
  mat2 r = mat2(c, -s, s, c);
  p.xz = r * (p.xz - aCenter.xz) + aCenter.xz;
  n.xz = r * n.xz;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vNormal = normalize(mat3(modelMatrix) * n);
  vViewDir = normalize(cameraPosition - wp.xyz);
  vObj = position;
  vWorld = wp.xyz;
  vHeight = aHeight;
  vIndex = aIndex;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
