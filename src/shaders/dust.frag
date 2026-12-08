uniform vec3 uColor, uColorB;
varying float vA;
varying float vSeed;
void main() {
  float g = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(mix(uColor, uColorB, step(0.8, fract(vSeed * 13.0))), g * g * vA);
}
