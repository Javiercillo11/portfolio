// Trayectoria de una órbita: elipse deformada e inclinada. t en 0–1.
uniform float uA, uB, uY, uH, uD1, uD2, uP1, uP2, uP3;
uniform mat3 uTilt;
vec3 orbit(float t) {
  float a = t * 6.28318530718;
  float ra = uA * (1.0 + uD1 * sin(2.0 * a + uP1));
  float rb = uB * (1.0 + uD2 * sin(3.0 * a + uP2));
  vec3 p = vec3(ra * cos(a), uH * sin(a + uP3), rb * sin(a));
  p = uTilt * p;
  p.y += uY;
  return p;
}
