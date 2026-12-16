import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/* El logo completo de cLoak Studios en 3D (la C, «cLoak» y «STUDIOS» de cloak_logo_robusto.blend) flotando delante
   del vidrio de su tarjeta, donde la portada tiene el halo. Se mece despacio, se inclina con la tarjeta y aparece y
   desaparece con su texto. Sombreado propio y ligero con los colores del .blend: la C en degradado magenta → violeta,
   «cLoak» en blanco satinado y «STUDIOS» en morado; brillo y un filo magenta. */
const MAGENTA = new THREE.Color('#d400f0');
const VIOLET = new THREE.Color('#7c00c4');
const WHITE = new THREE.Color().setRGB(0.9, 0.9, 0.9);        // cLoak_Blanco_Satinado (lineal, como en Blender)
const PURPLE = new THREE.Color().setRGB(0.56, 0.14, 0.82);    // STUDIOS_Morado

const vert = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vC;
  void main() {
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = normalize(-mv.xyz);
    vC = color;
    gl_Position = projectionMatrix * mv;
  }
`;
const frag = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vC;
  void main() {
    vec3 n = normalize(vN);
    vec3 v = normalize(vV);
    if (!gl_FrontFacing) n = -n;
    vec3 L = normalize(vec3(-0.45, 0.7, 0.6));
    float dif = max(dot(n, L), 0.0);
    float spec = pow(max(dot(n, normalize(L + v)), 0.0), 48.0);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 2.5);
    vec3 col = vC * (0.3 + 0.9 * dif) + vec3(1.0, 0.86, 1.0) * spec * 0.9 + vec3(0.95, 0.35, 1.0) * fres * 0.6;
    gl_FragColor = vec4(col, uOpacity);
  }
`;

export class CardLogo {
  /* card: la tarjeta (Card) · at: centro del logo en coordenadas de la tarjeta (m) · width: ancho del logo (m). */
  constructor(card, { at = new THREE.Vector3(0.05, 0.1, 0.17), width = 1.2 } = {}) {
    this.card = card;
    this.base = at.clone();
    this.group = new THREE.Group();
    this.group.position.copy(at);
    this.group.visible = false;
    card.tilt.add(this.group);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, vertexColors: true, transparent: true, side: THREE.DoubleSide,
      uniforms: { uOpacity: { value: 0 } },
    });
    this.time = Math.random() * 10;
    this.ready = false;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    // loaded: resuelve con el modelo ya en la tarjeta (o sin él, si falla la carga).
    this.loaded = loader.loadAsync(`${import.meta.env.BASE_URL}models/cloak-logo.glb`).then((gltf) => {
      // El modelo mide 1 de ancho (logo completo) y conserva la posición de cada pieza.
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const geo = o.geometry;
        geo.computeBoundingBox();
        const { min, max } = geo.boundingBox;
        const pos = geo.attributes.position;
        const col = new Float32Array(pos.count * 3);
        const c = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          if (o.name.startsWith('Cloak_C')) {
            const k = (pos.getY(i) - min.y) / (max.y - min.y);
            c.copy(VIOLET).lerp(MAGENTA, THREE.MathUtils.smoothstep(k, 0.1, 0.95));
          } else {
            c.copy(o.name.includes('STUDIOS') ? PURPLE : WHITE);
          }
          col.set([c.r, c.g, c.b], i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
        o.material = this.material;
        o.renderOrder = 4;
      });
      // Algo menos de fondo que en el .blend: así flota pegado al vidrio sin meterse detrás al mecerse.
      gltf.scene.scale.set(width, width, width * 0.7);
      this.group.add(gltf.scene);
      this.ready = true;
    }).catch(() => {});
  }

  update(dt, calm) {
    // Se ve lo mismo que el texto de la tarjeta (nada en el detalle ni de espaldas).
    const alpha = this.card.textAlpha;
    this.material.uniforms.uOpacity.value = alpha;
    this.group.visible = this.ready && alpha > 0.01 && this.card.group.visible;
    if (!this.group.visible) return;
    this.time += calm ? 0 : dt;
    // Vaivén suave (el texto del logo siempre se lee y nada se mete detrás del vidrio) y una flotación ligera.
    this.group.rotation.y = Math.sin(this.time * 0.55) * 0.12;
    this.group.rotation.x = Math.sin(this.time * 0.4) * 0.05;
    this.group.position.y = this.base.y + Math.sin(this.time * 1.1) * 0.012;
  }
}
