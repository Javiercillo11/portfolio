// Canto de la tarjeta: solo brillo de fresnel, para dar grosor de vidrio.
uniform vec3 uGlow;
uniform float uOpacity, uFocus;
varying vec2 vUv;
varying vec3 vNormal, vViewDir;
void main() {
  float f = pow(max(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0), 2.5);
  gl_FragColor = vec4(uGlow * f * (0.25 + 0.5 * uFocus), uOpacity);
}
