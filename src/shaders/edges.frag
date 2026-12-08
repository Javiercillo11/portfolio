uniform vec3 uColor;
uniform float uOpacity, uReveal, uDim;
varying float vHeight;
void main() {
  if (vHeight > uReveal) discard;
  gl_FragColor = vec4(uColor * uDim, uOpacity);
}
