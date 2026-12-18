import * as THREE from 'three';
import { palette, params, cardTints, sectionAccents } from '../content/theme.js';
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
   y se calcula el centro de cada pieza para poder girarla sobre sí misma en el shader.
   La columna viene enroscada en hélice (tools/spiral_spine.mjs). */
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
  // Posición en la columna recta (el GLB en hélice la trae ÷10 en _STRAIGHT): el ruido y la oclusión
  // del shader se calculan con ella, así siguen pegados a cada vértebra aunque esta esté girada.
  const straight = new Float32Array(count * 3);
  const srcStraight = src.attributes._straight;
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3();
  let pieces = 0;
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(pos, i * 3);
    v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(normalMatrix).normalize().toArray(nor, i * 3);
    height[i] = src.attributes._height.getX(i);
    index[i] = src.attributes._index.getX(i);
    if (srcStraight) {
      straight[i * 3] = srcStraight.getX(i) * 10;
      straight[i * 3 + 1] = srcStraight.getY(i) * 10;
      straight[i * 3 + 2] = srcStraight.getZ(i) * 10;
    } else {
      straight[i * 3] = pos[i * 3]; straight[i * 3 + 1] = pos[i * 3 + 1]; straight[i * 3 + 2] = pos[i * 3 + 2];
    }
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
  geo.setAttribute('aStraight', new THREE.BufferAttribute(straight, 3));
  geo.computeBoundingSphere();
  return { geo, pieces };
}

/* Copia a otra geometría la pieza (aIndex, aCenter) de cada vértice, buscándolo por posición:
   los contornos se mueven con su vértebra. */
function tagByPosition(target, geo) {
  const key = (a, i) => `${a[i * 3]},${a[i * 3 + 1]},${a[i * 3 + 2]}`;
  const src = geo.attributes.position.array;
  const lookup = new Map();
  for (let i = 0; i < geo.attributes.position.count; i++) lookup.set(key(src, i), i);
  const pos = target.attributes.position.array;
  const n = target.attributes.position.count;
  const index = new Float32Array(n);
  const centre = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const j = lookup.get(key(pos, i)) ?? 0;
    index[i] = geo.attributes.aIndex.array[j];
    centre.set(geo.attributes.aCenter.array.subarray(j * 3, j * 3 + 3), i * 3);
  }
  target.setAttribute('aIndex', new THREE.BufferAttribute(index, 1));
  target.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
  return target;
}

/* N puntos al azar sobre la superficie (por área), cada uno con la pieza a la que pertenece. */
function sampleSurface(geo, N) {
  const P = geo.attributes.position.array;
  const I = geo.index.array;
  const tris = I.length / 3;
  const cum = new Float32Array(tris);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromArray(P, I[t * 3] * 3); b.fromArray(P, I[t * 3 + 1] * 3); c.fromArray(P, I[t * 3 + 2] * 3);
    total += b.sub(a).cross(c.sub(a)).length() * 0.5;
    cum[t] = total;
  }
  const pos = new Float32Array(N * 3), seed = new Float32Array(N), index = new Float32Array(N), centre = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    const r = Math.random() * total;
    let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
    let u = Math.random(), v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const i0 = I[lo * 3], i1 = I[lo * 3 + 1], i2 = I[lo * 3 + 2];
    for (let d = 0; d < 3; d++) pos[k * 3 + d] = P[i0 * 3 + d] + (P[i1 * 3 + d] - P[i0 * 3 + d]) * u + (P[i2 * 3 + d] - P[i0 * 3 + d]) * v;
    seed[k] = Math.random();
    index[k] = geo.attributes.aIndex.array[i0];
    centre.set(geo.attributes.aCenter.array.subarray(i0 * 3, i0 * 3 + 3), k * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  g.setAttribute('aIndex', new THREE.BufferAttribute(index, 1));
  g.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
  return g;
}

const mirror = { env: 1.6, film: 0.3, section: 0.6, blur: 1, ...params.spineMirror };
// Color de la luz de cada sección: mitad tinte de la tarjeta, mitad acento.
const sectionColors = cardTints.map((c, i) => new THREE.Color(c).lerp(new THREE.Color(sectionAccents[i % sectionAccents.length]), 0.5));
const sectionTarget = new THREE.Color();

const C = params.cover;

export class Spine {
  constructor(gltf, store, quality) {
    this.store = store;
    this.group = new THREE.Group();
    this.spinAngle = 0.6;
    this.dragVel = 0;         // inercia del giro manual, rad/s
    this.dragging = false;
    const { geo, pieces } = buildGeometry(gltf);
    this.pieces = pieces;
    // Sitio de cada pieza en la nube de la portada, respecto al centro de la nube: una dirección y un radio propios.
    // Se calcula aquí y no en el shader para que la entrada (Plunge.js) sepa dónde acaba cada una.
    const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    this.base = Array.from({ length: 32 }, (_, i) => {
      const v = new THREE.Vector3();
      if (i >= pieces) return v;
      const id = (i / (pieces - 1)) * 53 + 1;
      v.set(hash(id) - 0.5 + 1e-4, hash(id + 7) - 0.5 + 1e-4, hash(id + 13) - 0.5 + 1e-4).normalize();
      v.multiplyScalar(THREE.MathUtils.lerp(C.radius[0], C.radius[1], hash(id + 29)));
      v.y *= C.squash;
      return v;
    });
    this.fall = Array.from({ length: 32 }, () => new THREE.Vector4());

    // uDiscs: 49 piezas con discos intervertebrales, 25 sin ellos.
    this.uniforms = {
      // Portada: piezas sueltas en una nube (ver pieceMotion.glsl y params.cover). Sin portada nueva, siempre montada.
      uPieceBase: { value: this.base }, uPieceFall: { value: this.fall },
      uAssemble: { value: 1 }, uCloud: { value: new THREE.Vector3() }, uMouseL: { value: new THREE.Vector3(99, 99, 99) },
      uScatter: { value: new THREE.Vector4(C.radius[0], C.radius[1], C.squash, C.stagger) },
      uLoose: { value: new THREE.Vector3(C.swirl, C.tumble, C.repel) }, uFlash: { value: C.flash },
      uTime: { value: 0 }, uReveal: { value: 0 }, uWave: { value: 0 }, uFloat: { value: params.spineFloat ?? 1 }, uSweep: { value: -0.2 }, uDim: { value: 1 },
      uPieces: { value: pieces }, uDiscs: { value: pieces > 30 ? 1 : 0 }, uRim: { value: 0.95 }, uBody: { value: 1 }, uCrystal: { value: 0 },
      uBlue: { value: hdr(palette.blue600) },
      uCyan: { value: hdr(palette.cyan400) },
      uViolet: { value: hdr(palette.violet) },
      uCore: { value: hdr(palette.core) },
      uHeightScale: { value: params.spineHeight },
      // Irisación del cristal: azul → turquesa → blanco azulado → violeta.
      uFilm0: { value: new THREE.Color(0.02, 0.2, 1.0) }, uFilm1: { value: new THREE.Color(0.08, 0.8, 0.9) },
      uFilm2: { value: new THREE.Color(0.78, 0.9, 1.0) }, uFilm3: { value: new THREE.Color(0.45, 0.22, 1.0) },
      // Columna mineral oscura (por defecto) o de cristal; ?columna=cristal|oscura la cambia.
      uDark: { value: lookIsDark() ? 1 : 0 },
      uPearl0: { value: hdr(params.spinePearl[0]) }, uPearl1: { value: hdr(params.spinePearl[1]) },
      uPearl2: { value: hdr(params.spinePearl[2]) }, uPearl3: { value: hdr(params.spinePearl[3]) },
      uEnv: { value: null }, uEnvOn: { value: 0 },
      // Relieve y luz principal; y el reflejo: la columna toma el color del entorno y de la sección activa (spineMirror en theme.js).
      uBump: { value: params.spineMineral.bump }, uKey: { value: params.spineMineral.key },
      uSection: { value: new THREE.Color() },
      uMirror: { value: new THREE.Vector4(mirror.env, mirror.film, mirror.section, mirror.blur) },
    };

    // Los contornos y los destellos se mueven con las mismas piezas.
    const { uAssemble, uCloud, uMouseL, uScatter, uLoose, uPieces, uPieceBase, uPieceFall } = this.uniforms;
    const loose = { uAssemble, uCloud, uMouseL, uScatter, uLoose, uPieces, uPieceBase, uPieceFall };

    // Superficie holográfica (opaca: escribe profundidad y tapa lo que queda detrás).
    this.holo = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: spineVert, fragmentShader: spineFrag, uniforms: this.uniforms,
      // La variante oscura no se mezcla con las otras: el shader se compila sin ellas.
      defines: this.uniforms.uDark.value === 1 ? { DARK_ONLY: 1 } : {},
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    }));
    this.holo.frustumCulled = false;   // sueltas, las piezas se salen de la caja de la columna montada
    this.group.add(this.holo);

    // Contornos: aristas marcadas de la anatomía.
    this.edgeUniforms = {
      uColor: { value: hdr(palette.cyan300) }, uOpacity: { value: 0.2 },
      uReveal: this.uniforms.uReveal, uDim: this.uniforms.uDim, uHeightScale: this.uniforms.uHeightScale,
      uTime: this.uniforms.uTime, uWave: this.uniforms.uWave, uFloat: this.uniforms.uFloat, ...loose,
    };
    this.edges = new THREE.LineSegments(tagByPosition(new THREE.EdgesGeometry(geo, 38), geo), new THREE.ShaderMaterial({
      vertexShader: edgesVert, fragmentShader: edgesFrag, uniforms: this.edgeUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.edgeOpacity = this.edgeUniforms.uOpacity.value;
    this.edges.frustumCulled = false;
    this.group.add(this.edges);

    // Destellos repartidos por la superficie.
    const N = quality.low ? 1200 : 2600;
    const sparkGeo = sampleSurface(geo, N);
    this.sparkUniforms = {
      uTime: this.uniforms.uTime, uWave: this.uniforms.uWave, uFloat: this.uniforms.uFloat, ...loose, uSize: { value: 0.085 }, uScale: { value: 1 }, uColor: { value: hdr(palette.core, 1.3) },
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

  /* Dónde flota la pieza i en la nube de la portada (coordenadas de la columna), sin el empujón del ratón.
     Es la misma cuenta que pieceCentre() en pieceMotion.glsl. */
  rest(i, time, out) {
    const u = this.uniforms, id = (i / (this.pieces - 1)) * 53 + 1, k = 0.22 * Math.min(u.uLoose.value.y, 1);
    out.copy(u.uCloud.value).add(this.base[i]);
    out.x += k * Math.sin(time * 0.21 + id);
    out.y += k * Math.sin(time * 0.17 + id * 1.7);
    out.z += k * Math.cos(time * 0.19 + id * 2.3);
    return out;
  }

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
    u.uFloat.value = s.reducedMotion ? 0 : params.spineFloat ?? 1;
    // Luz de la sección: se funde entre la tarjeta anterior y la siguiente según el scroll.
    const n = sectionColors.length;
    const at = Math.max(s.cardPos, 0);
    const i0 = Math.floor(at);
    sectionTarget.copy(sectionColors[i0 % n]).lerp(sectionColors[(i0 + 1) % n], at - i0).multiplyScalar(0.4 + 0.6 * s.browse);
    u.uSection.value.lerp(sectionTarget, 1 - Math.exp(-3 * dt));
    const crystal = 0.85;
    u.uCrystal.value = crystal;
    // La variante oscura no lleva contornos ni destellos: el color está solo en los reflejos.
    const dark = u.uDark.value;
    this.edgeUniforms.uOpacity.value = this.edgeOpacity * (1 - 0.75 * crystal) * (1 - dark);
    this.edges.visible = this.edgeUniforms.uOpacity.value > 0;   // con opacidad cero no se mandan a pintar
    this.sparkUniforms.uSize.value = this.sparkSize * (1 - 0.45 * crystal) * (1 - 0.9 * dark);
    if (!this.dragging) {
      if (!s.reducedMotion) this.spinAngle += dt * params.spin * 0.3;
      this.spinAngle += this.dragVel * dt;
      this.dragVel = THREE.MathUtils.damp(this.dragVel, 0, 2.5, dt);
    }
    this.group.rotation.y = this.spinAngle + ringRotation;
    // Portada: la nube y el ratón llegan en coordenadas de mundo (Experience) y se pasan a las de la columna.
    if (this.cover) {
      const c = this.cover;
      u.uAssemble.value = c.assemble;
      u.uLoose.value.y = s.reducedMotion ? 0 : C.tumble;
      this.group.updateWorldMatrix(true, false);
      this.group.worldToLocal(u.uCloud.value.copy(c.cloud));
      if (c.mouse) this.group.worldToLocal(u.uMouseL.value.copy(c.mouse));
      else u.uMouseL.value.set(99, 99, 99);
    }
  }
}
