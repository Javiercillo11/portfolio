import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/* El Cervino en 3D: la misma malla que usa cloakstudios.app (relieve real de swisstopo, triangulación adaptativa),
   recortada a la cima como una maqueta y pintada como el «modelo técnico» de la foto del antes y después:
   arcilla oscura, curvas de nivel en cian cada 100 m (cada 500 m, en magenta) y una cuadrícula tenue.
   Se gira arrastrando, con inercia; en reposo gira despacio. Tiene su propio lienzo y solo dibuja a la vista. */
const CROP = 2200;    // semilado del recorte alrededor de la cima (m)
const IDLE = 0.22;    // giro en reposo, rad/s

let cached = null;   // la geometría se carga y se recorta una vez
function loadModel() {
  if (!cached) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    cached = loader.loadAsync(`${import.meta.env.BASE_URL}models/cervino.glb`).then((gltf) => {
      let mesh = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
      gltf.scene.updateMatrixWorld(true);
      // Posiciones en metros: se leen ya sin cuantizar y se les aplica la escala del nodo (KHR_mesh_quantization).
      const pos = mesh.geometry.attributes.position;
      const xyz = new Float32Array(pos.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        xyz.set([v.x, v.y, v.z], i * 3);
      }
      // Recorte: solo los triángulos de la cima.
      const idx = mesh.geometry.index.array;
      const inside = (i) => Math.abs(xyz[i * 3]) < CROP && Math.abs(xyz[i * 3 + 2]) < CROP;
      const keep = [];
      for (let t = 0; t < idx.length; t += 3) {
        if (inside(idx[t]) && inside(idx[t + 1]) && inside(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(xyz, 3));
      geo.setIndex(keep);
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      return geo;
    });
  }
  return cached;
}

const vert = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  void main() {
    vPos = position;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  }
`;
const frag = /* glsl */ `
  uniform float uCrop, uFlash, uMinY, uMaxY;
  varying vec3 vPos;
  varying vec3 vNormal;
  // 1 sobre la línea y 0 lejos de ella; el ancho es de un píxel y medio, sea cual sea la distancia.
  float line(float v, float period, float px) {
    float x = v / period;
    float d = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-5);
    return 1.0 - smoothstep(px - 0.5, px + 0.5, d);
  }
  void main() {
    vec3 n = normalize(vNormal);
    float sun = max(dot(n, normalize(vec3(-0.5, 0.75, 0.45))), 0.0);
    float sky = 0.5 + 0.5 * n.y;
    vec3 clay = vec3(0.06, 0.07, 0.11) + vec3(0.2, 0.22, 0.32) * sun + vec3(0.03, 0.03, 0.06) * sky;
    float h = vPos.y;
    float c = line(h, 100.0, 0.8);
    float c5 = line(h, 500.0, 1.2);
    float g = max(line(vPos.x, 400.0, 0.7), line(vPos.z, 400.0, 0.7));
    float k = (h - uMinY) / (uMaxY - uMinY);
    vec3 col = clay;
    col += vec3(0.55, 0.62, 0.85) * g * 0.16;
    col = mix(col, vec3(0.33, 0.87, 1.0) * (0.6 + 0.6 * k), c * 0.6);
    col = mix(col, vec3(0.86, 0.12, 0.96), c5);
    col += vec3(0.83, 0.0, 0.94) * uFlash * 0.35 * (c + c5 + 0.15);
    // Bordes del recorte: la maqueta se desvanece en lugar de cortarse en seco.
    float edge = max(abs(vPos.x), abs(vPos.z)) / uCrop;
    float alpha = 1.0 - smoothstep(0.78, 0.99, edge);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class CloakMountain {
  constructor(canvas, { calm = false } = {}) {
    this.canvas = canvas;
    this.calm = calm;
    this.running = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 10, 40000);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: true, side: THREE.DoubleSide,
      uniforms: { uCrop: { value: CROP }, uFlash: { value: 0 }, uMinY: { value: 0 }, uMaxY: { value: 1 } },
    });
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    // Giro sobre el eje vertical (yaw) e inclinación de la cámara (pitch); el arrastre fija la velocidad y al soltar decae.
    this.yaw = 0.6; this.pitch = 0.5;
    this.vYaw = IDLE; this.vPitch = 0;
    this.drag = null;
    this.flash = 0;

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, t: performance.now() };
      canvas.classList.add('is-grab');
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const now = performance.now();
      const dt = Math.max((now - this.drag.t) / 1000, 1 / 240);
      const dx = (e.clientX - this.drag.x) * 0.01;
      const dy = (e.clientY - this.drag.y) * 0.006;
      this.yaw += dx;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy, 0.12, 1.2);
      this.vYaw = THREE.MathUtils.clamp(dx / dt, -10, 10);
      this.vPitch = THREE.MathUtils.clamp(dy / dt, -4, 4);
      this.drag = { x: e.clientX, y: e.clientY, t: now };
    });
    const release = () => {
      if (!this.drag) return;
      this.drag = null;
      canvas.classList.remove('is-grab');
      this.flash = 1;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
    loadModel().then((geo) => {
      if (this.disposed) return;
      const { min, max } = geo.boundingBox;
      this.material.uniforms.uMinY.value = min.y;
      this.material.uniforms.uMaxY.value = max.y;
      this.mesh = new THREE.Mesh(geo, this.material);
      // La cima queda en el centro del giro, algo por encima de la mitad del encuadre.
      this.mesh.position.y = -(min.y + (max.y - min.y) * 0.45);
      this.pivot.add(this.mesh);
      this.fit();
      this.draw(0);
    }).catch(() => canvas.classList.add('is-failed'));
  }

  fit() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now) => {
      if (!this.running) return;
      const dt = Math.min((now - this.last) / 1000, 0.05);
      this.last = now;
      this.draw(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  draw(dt) {
    if (!this.drag) {
      // Inercia: vuelve poco a poco al giro de reposo; la inclinación vuelve a su ángulo.
      this.vYaw = THREE.MathUtils.damp(this.vYaw, this.calm ? 0 : IDLE, 1.4, dt);
      this.vPitch = THREE.MathUtils.damp(this.vPitch, 0, 3, dt);
      this.yaw += this.vYaw * dt;
      this.pitch = THREE.MathUtils.damp(THREE.MathUtils.clamp(this.pitch + this.vPitch * dt, 0.12, 1.2), 0.5, 0.8, dt);
    }
    this.pivot.rotation.y = this.yaw;
    // Cámara en órbita: la distancia encuadra la maqueta entera.
    const dist = CROP * 3.1;
    this.camera.position.set(0, Math.sin(this.pitch) * dist, Math.cos(this.pitch) * dist);
    this.camera.lookAt(0, 0, 0);
    this.flash = Math.max(0, this.flash - dt * 1.4);
    this.material.uniforms.uFlash.value = this.flash * this.flash;
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    this.stop();
    this.resize.disconnect();
    this.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
