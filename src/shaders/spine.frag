// Material holográfico: núcleo azul oscuro, fresnel cian, discos luminosos y acentos violeta.
uniform vec3 uBlue, uCyan, uViolet, uCore;
uniform float uTime, uReveal, uSweep, uDim, uPieces, uRim, uBody;
varying vec3 vNormal, vViewDir;
varying float vHeight, vIndex;

void main() {
  if (vHeight > uReveal) discard;
  vec3 N = normalize(vNormal);
  vec3 V = normalize(vViewDir);
  float fres = pow(max(1.0 - abs(dot(N, V)), 0.0), 2.2);

  // Piezas pares: huesos; impares: discos intervertebrales.
  float piece = floor(vIndex * (uPieces - 1.0) + 0.5);
  float disc = mod(piece, 2.0);
  float bone = floor(piece * 0.5);

  // Violeta en vértebras alternas de la zona media y alta; nunca domina.
  float alt = 1.0 - step(0.5, abs(mod(bone, 3.0) - 1.0));
  float vio = clamp(alt * smoothstep(0.12, 0.5, vHeight) * 0.85 + smoothstep(0.7, 1.0, vHeight) * 0.3, 0.0, 1.0);
  vec3 base = mix(uBlue, uViolet, vio);
  vec3 rim = mix(uCyan, mix(uCyan, uViolet, 0.55), vio);

  float lit = 0.5 + 0.5 * dot(N, normalize(vec3(0.35, 0.55, 0.75)));
  float scan = smoothstep(0.8, 1.0, sin(vHeight * 460.0 - uTime * 2.4));
  float shimmer = 0.9 + 0.1 * sin(vHeight * 70.0 + uTime * 1.3 + piece);

  vec3 col = base * (0.1 + 0.42 * lit) * uBody * shimmer;
  col += rim * fres * uRim;
  col += uCore * pow(fres, 6.0) * 0.4;
  col += rim * scan * 0.07;
  col += disc * (uCyan * 0.4 + uCore * fres * 0.35);

  // Frente del revelado y banda de luz al volver del detalle.
  float edge = smoothstep(uReveal - 0.022, uReveal, vHeight);
  col += uCore * edge * 2.6;
  float sweep = exp(-pow((vHeight - uSweep) * 13.0, 2.0));
  col += mix(uCyan, uCore, 0.5) * sweep * 1.5;

  gl_FragColor = vec4(col * uDim, 1.0);
}
