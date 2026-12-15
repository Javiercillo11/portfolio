import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { palette, params } from '../content/theme.js';
import spineVert from '../shaders/spine.vert';
import spineFrag from '../shaders/spine.frag';
import edgesVert from '../shaders/edges.vert';
import edgesFrag from '../shaders/edges.frag';
import sparkVert from '../shaders/spark.vert';
import sparkFrag from '../shaders/spark.frag';

const hdr = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
function lookIsDark() {
  const q = new URLSearchParams(location.search).get('columna');
  return q ? q === 'oscura' : params.spineLook === 'dark';
}

/* El GLB llega cuantizado (meshopt): se pasa a float con la transformación del nodo aplicada
   y se calcula el centro de cada pieza para poder girarla sobre sí misma en el shader. */
function buildGeometry(gltf) {
  let mesh;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  const src = mesh.geometry;
  const count = src.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const height = new Float32Array(count);
  const index = new Float32Array(count);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3();
  let pieces = 0;
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(normalMatrix).normalize().toArray(nor, i * 3);
    height[i] = src.attributes._height.getX(i);
    index[i] = src.attributes._index.getX(i);
  }
  // Centro de cada pieza (el índice va de 0 a 1 en pasos iguales).
  const ids = new Set(index);
  pieces = ids.size;
  const sums = new Float32Array(pieces * 4);
  for (let i = 0; i < count; i++) {
    const k = Math.round(index[i] * (pieces - 1)) * 4;
    sums[k] += pos[i * 3]; sums[k + 1] += pos[i * 3 + 1]; sums[k + 2] += pos[i * 3 + 2]; sums[k + 3] += 1;
  }
  const centre = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = Math.round(index[i] * (pieces - 1)) * 4;
    centre[i * 3] = sums[k] / sums[k + 3];
    centre[i * 3 + 1] = sums[k + 1] / sums[k + 3];
    centre[i * 3 + 2] = sums[k + 2] / sums[k + 3];
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(src.index.clone());
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('aHeight', new THREE.BufferAttribute(height, 1));
  geo.setAttribute('aIndex', new THREE.BufferAttribute(index, 1));
  geo.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
  geo.computeBoundingSphere();
  return { geo, pieces };
}

export class Spine {
  constructor(gltf, store, quality) {
    this.store = store;
    this.group = new THREE.Group();
    this.spinAngle = 0.6;
    this.dragVel = 0;         // inercia del giro manual, rad/s
    this.dragging = false;
    const { geo, pieces } = buildGeometry(gltf);

    this.uniforms = {
      uTime: { value: 0 }, uReveal: { value: 0 }, uWave: { value: 0 }, uSweep: { value: -0.2 }, uDim: { value: 1 },
      uPieces: { value: pieces }, uRim: { value: 0.95 }, uBody: { value: 1 }, uCrystal: { value: 0 },
      uBlue: { value: hdr(palette.blue600) },
      uCyan: { value: hdr(palette.cyan400) },
      uViolet: { value: hdr(palette.violet) },
      uCore: { value: hdr(palette.core) },
      uHeightScale: { value: params.spineHeight },
      // Irisación del cristal: azul → turquesa → blanco azulado → violeta.
      uFilm0: { value: new THREE.Color(0.02, 0.2, 1.0) }, uFilm1: { value: new THREE.Color(0.08, 0.8, 0.9) },
      uFilm2: { value: new THREE.Color(0.78, 0.9, 1.0) }, uFilm3: { value: new THREE.Color(0.45, 0.22, 1.0) },
      // Columna oscura con reflejos irisados (por defecto) o de cristal; ?columna=cristal|oscura la cambia.
      uDark: { value: lookIsDark() ? 1 : 0 },
      uPearl0: { value: hdr(params.spinePearl[0]) }, uPearl1: { value: hdr(params.spinePearl[1]) },
      uPearl2: { value: hdr(params.spinePearl[2]) }, uPearl3: { value: hdr(params.spinePearl[3]) },
      uEnv: { value: null }, uEnvOn: { value: 0 },
    };

    // Superficie holográfica (opaca: escribe profundidad y tapa lo que queda detrás).
    this.holo = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: spineVert, fragmentShader: spineFrag, uniforms: this.uniforms,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }));
    this.group.add(this.holo);

    // Contornos: aristas marcadas de la anatomía.
    this.edgeUniforms = {
      uColor: { value: hdr(palette.cyan300) }, uOpacity: { value: 0.2 },
      uReveal: this.uniforms.uReveal, uDim: this.uniforms.uDim, uHeightScale: this.uniforms.uHeightScale,
    };
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 38), new THREE.ShaderMaterial({
      vertexShader: edgesVert, fragmentShader: edgesFrag, uniforms: this.edgeUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.edgeOpacity = this.edgeUniforms.uOpacity.value;
    this.group.add(this.edges);

    // Destellos repartidos por la superficie.
    const N = quality.low ? 1200 : 2600;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const p = new THREE.Vector3();
    const sampler = new MeshSurfaceSampler(this.holo).build();
    for (let i = 0; i < N; i++) { sampler.sample(p); p.toArray(pos, i * 3); seed[i] = Math.random(); }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.sparkUniforms = {
      uTime: this.uniforms.uTime, uSize: { value: 0.085 }, uScale: { value: 1 }, uColor: { value: hdr(palette.core, 1.3) },
      uReveal: this.uniforms.uReveal, uDim: this.uniforms.uDim, uHeightScale: this.uniforms.uHeightScale,
    };
    this.sparks = new THREE.Points(sparkGeo, new THREE.ShaderMaterial({
      vertexShader: sparkVert, fragmentShader: sparkFrag, uniforms: this.sparkUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.sparkSize = this.sparkUniforms.uSize.value;
    this.group.add(this.sparks);
  }

  resize(pointScale) { this.sparkUniforms.uScale.value = pointScale; }

  /* Giro manual: dx en píxeles desde el último evento. */
  drag(dx, dt) {
    const da = dx * 0.006;
    this.spinAngle += da;
    this.dragVel = THREE.MathUtils.clamp(da / Math.max(dt, 0.008), -6, 6);
  }

  update(time, dt, ringRotation) {
    const s = this.store;
    const u = this.uniforms;
    u.uTime.value = time;
    u.uReveal.value = s.intro.reveal * 1.06;
    u.uWave.value = THREE.MathUtils.damp(u.uWave.value, s.velocity, 5, dt);
    u.uSweep.value = s.sweep;
    u.uDim.value = 1 - 0.62 * s.detail;
    const crystal = 0.85;
    u.uCrystal.value = crystal;
    // La variante oscura no lleva contornos ni destellos: el color está solo en los reflejos.
    const dark = u.uDark.value;
    this.edgeUniforms.uOpacity.value = this.edgeOpacity * (1 - 0.75 * crystal) * (1 - dark);
    this.sparkUniforms.uSize.value = this.sparkSize * (1 - 0.45 * crystal) * (1 - 0.9 * dark);
    if (!this.dragging) {
      if (!s.reducedMotion) this.spinAngle += dt * params.spin * 0.3;
      this.spinAngle += this.dragVel * dt;
      this.dragVel = THREE.MathUtils.damp(this.dragVel, 0, 2.5, dt);
    }
    this.group.rotation.y = this.spinAngle + ringRotation;
  }
}
