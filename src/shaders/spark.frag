uniform vec3 uColor;
uniform float uDim;
varying float vA;
void main() {
  float g = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(uColor * uDim, g * g * vA);
}
