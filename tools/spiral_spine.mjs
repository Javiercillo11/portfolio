// spiral_spine.mjs — retuerce la columna en espiral (estilo Active Theory).
//
// Modo twist (por defecto): la columna sigue recta y cada pieza (vértebra o disco)
// gira sobre el eje vertical un ángulo proporcional a su altura, como un tornillo.
// Modo helix: además el eje sube trazando una hélice; cada pieza sigue la tangente
// de la curva y el conjunto se reescala para seguir midiendo 10 u de alto.
// En los dos casos las piezas se mueven como sólidos rígidos: no se deforman.
//
// Escribe además:
//   _HEIGHT   altura normalizada nueva (0 base → 1 atlas), la que usan los shaders
//   _STRAIGHT posición original ÷10 (columna recta), para que el ruido y la oclusión
//             del shader sigan pegados a cada vértebra aunque esta se mueva
//
// Uso:
//   node tools/spiral_spine.mjs <entrada.glb> <salida.glb> [--turns 1] [--radius 0.4]
//        [--mode twist|helix] [--discs drop|keep] [--shrink 0.92] [--phase 0] [--face in|out] [--taper 0]
//
//   --mode    twist (eje recto, vértebras giradas) o helix (el eje sube en hélice)
//   --discs   drop: quita los discos para que las vértebras queden sueltas · keep: los conserva
//   --shrink  escala de cada pieza sobre su centro; menos de 1 abre hueco entre vértebras
//   --turns   vueltas completas a lo largo de la columna
//   --radius  solo helix: radio de la hélice (unidades del modelo, la columna mide 10)
//   --phase   ángulo de arranque de la hélice en la base, en grados
//   --face    solo helix: hacia dónde mira la cara anterior (cuerpos vertebrales): in = al eje, out = afuera
//   --taper   solo helix: 0…1: cuánto se cierra el radio hacia arriba (0 = radio constante)
//
// Partir siempre del GLB recto (assets-src/spine/spine.glb o el public/models/spine.glb original):
// aplicarlo sobre una columna ya enroscada la enroscaría dos veces.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, quantize, meshopt, prune, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

const args = process.argv.slice(2);
const [input, output] = args.filter((a, i) => !a.startsWith('--') && !(args[i - 1] || '').startsWith('--'));
if (!input || !output) {
  console.error('Uso: node tools/spiral_spine.mjs <entrada.glb> <salida.glb> [--turns 1] [--radius 0.4] [--phase 0] [--face in|out] [--taper 0]');
  process.exit(1);
}
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const TURNS = parseFloat(opt('turns', '1'));
const RADIUS = parseFloat(opt('radius', '0.4'));
const PHASE = (parseFloat(opt('phase', '0')) * Math.PI) / 180;
const FACE = opt('face', 'in') === 'out' ? 1 : -1;
const TAPER = parseFloat(opt('taper', '0'));
const MODE = opt('mode', 'twist');
const DISCS = opt('discs', 'drop');   // drop: quita los discos y deja aire entre vértebras · keep
const SHRINK = parseFloat(opt('shrink', '0.92'));   // escala de cada pieza sobre su centro (<1 = más separación)   // twist: eje recto, vértebras giradas · helix: el eje sube en hélice
const HEIGHT = 10;

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
await doc.transform(dequantize());

const root = doc.getRoot();
const node = root.listNodes().find((n) => n.getMesh());
const prim = node.getMesh().listPrimitives()[0];
if (prim.getAttribute('_STRAIGHT')) {
  console.error('Esta columna ya está en hélice (_STRAIGHT presente): parte del GLB recto (assets-src/spine/spine.glb).');
  process.exit(1);
}
const world = node.getWorldMatrix();

// 0) Sin discos: las vértebras quedan sueltas, cada una con aire por arriba y por abajo.
if (DISCS === 'drop') {
  const idx = prim.getAttribute('_INDEX');
  const count = new Map();
  for (let i = 0; i < idx.getCount(); i++) count.set(idx.getScalar(i), (count.get(idx.getScalar(i)) || 0) + 1);
  const isDisc = (k) => count.get(k) < 100;   // los discos son anillos de 28–40 vértices
  const src = prim.getIndices().getArray();
  const kept = [];
  for (let f = 0; f < src.length; f += 3) {
    if (!isDisc(idx.getScalar(src[f]))) kept.push(src[f], src[f + 1], src[f + 2]);
  }
  prim.getIndices().setArray(new Uint32Array(kept));
  compactPrimitive(prim);
  // Renumerar de abajo arriba en pasos iguales (Spine.js cuenta con ello).
  const left = prim.getAttribute('_INDEX');
  const ids = [...new Set(Array.from({ length: left.getCount() }, (_, i) => left.getScalar(i)))].sort((a, b) => a - b);
  const rank = new Map(ids.map((k, i) => [k, i / Math.max(ids.length - 1, 1)]));
  const fresh = new Float32Array(left.getCount());
  for (let i = 0; i < fresh.length; i++) fresh[i] = rank.get(left.getScalar(i));
  prim.setAttribute('_INDEX', doc.createAccessor().setType('SCALAR').setArray(fresh).setBuffer(root.listBuffers()[0]));
}
const POS = prim.getAttribute('POSITION');
const NOR = prim.getAttribute('NORMAL');
const IDX = prim.getAttribute('_INDEX');
const n = POS.getCount();

// 1) Posiciones y normales en coordenadas de mundo (columna recta, 0…10 en Y).
const mul = (m, v, w) => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12] * w,
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13] * w,
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14] * w,
];
const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const straight = new Float32Array(n * 3);
const normals = new Float32Array(n * 3);
const piece = new Float32Array(n);
const e = [];
for (let i = 0; i < n; i++) {
  straight.set(mul(world, POS.getElement(i, e), 1), i * 3);
  normals.set(norm(mul(world, NOR.getElement(i, e), 0)), i * 3);
  piece[i] = IDX.getScalar(i);
}

// 2) Altura del centro de cada pieza: es el punto de la hélice donde se apoya.
const sums = new Map();
for (let i = 0; i < n; i++) {
  const s = sums.get(piece[i]) || { x: 0, y: 0, z: 0, c: 0 };
  s.x += straight[i * 3]; s.y += straight[i * 3 + 1]; s.z += straight[i * 3 + 2]; s.c += 1;
  sums.set(piece[i], s);
}
const centroid = new Map([...sums].map(([k, s]) => [k, [s.x / s.c, s.y / s.c, s.z / s.c]]));
const centreY = new Map([...sums].map(([k, s]) => [k, s.y / s.c]));

// 3) Hélice por longitud de arco: la columna conserva su longitud (10 u) sobre la curva.
//    Con radio variable se integra numéricamente la altura que corresponde a cada tramo.
const omega = (2 * Math.PI * TURNS) / HEIGHT;            // radianes por unidad de arco
const radiusAt = (s) => RADIUS * (1 - TAPER * (s / HEIGHT));
const STEPS = 2000;
const ys = new Float64Array(STEPS + 1);
for (let k = 1; k <= STEPS; k++) {
  const s = (k - 0.5) * (HEIGHT / STEPS);
  const horiz = radiusAt(s) * omega;                     // velocidad horizontal (ignora dR/ds, pequeño)
  const vert = Math.sqrt(Math.max(1 - horiz * horiz, 0.04));
  ys[k] = ys[k - 1] + vert * (HEIGHT / STEPS);
}
const heightAt = (s) => {
  const f = Math.min(Math.max(s / HEIGHT, 0), 1) * STEPS;
  const k = Math.min(Math.floor(f), STEPS - 1);
  return ys[k] + (ys[k + 1] - ys[k]) * (f - k);
};
function frameAt(s) {
  if (MODE === 'twist') {
    // Columna recta: cada pieza gira sobre el eje vertical un ángulo proporcional a su altura.
    const th = PHASE + omega * s;
    const c = Math.cos(th), sn = Math.sin(th);
    return { c: [0, s, 0], X: [c, 0, -sn], Y: [0, 1, 0], Z: [sn, 0, c] };
  }
  const th = PHASE + omega * s;
  const r = radiusAt(s);
  const c = [r * Math.cos(th), heightAt(s), r * Math.sin(th)];
  const radial = [Math.cos(th), 0, Math.sin(th)];
  const ds = 1e-3;
  const c2 = [radiusAt(s + ds) * Math.cos(th + omega * ds), heightAt(s + ds), radiusAt(s + ds) * Math.sin(th + omega * ds)];
  const T = norm([c2[0] - c[0], c2[1] - c[1], c2[2] - c[2]]);
  // Eje anterior (X original): hacia el eje de la hélice o hacia fuera, perpendicular a la tangente.
  const d = radial[0] * T[0] + radial[1] * T[1] + radial[2] * T[2];
  const X = norm([FACE * (radial[0] - d * T[0]), FACE * (radial[1] - d * T[1]), FACE * (radial[2] - d * T[2])]);
  const Z = cross(X, T);                                 // base directa: X × Y = Z
  return { c, X, Y: T, Z };
}

// 4) Mover cada pieza como un sólido: p' = C(s) + R · (p − (0, s, 0)).
const frames = new Map([...centreY].map(([k, y]) => [k, frameAt(y)]));
const pos = new Float32Array(n * 3);
const nor = new Float32Array(n * 3);
for (let i = 0; i < n; i++) {
  const s = centreY.get(piece[i]);
  const { c, X, Y, Z } = frames.get(piece[i]);
  // Cada pieza encoge un poco sobre su propio centro: deja aire con las vecinas.
  const g = centroid.get(piece[i]);
  const sx = g[0] + (straight[i * 3] - g[0]) * SHRINK;
  const sy = g[1] + (straight[i * 3 + 1] - g[1]) * SHRINK;
  const sz = g[2] + (straight[i * 3 + 2] - g[2]) * SHRINK;
  const lx = sx, ly = sy - s, lz = sz;
  for (let a = 0; a < 3; a++) pos[i * 3 + a] = c[a] + X[a] * lx + Y[a] * ly + Z[a] * lz;
  const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
  for (let a = 0; a < 3; a++) nor[i * 3 + a] = X[a] * nx + Y[a] * ny + Z[a] * nz;
}

// 5) Volver a 10 u de alto con la base en y = 0 (la cámara y las tarjetas cuentan con ello).
let ymin = Infinity, ymax = -Infinity;
for (let i = 0; i < n; i++) { ymin = Math.min(ymin, pos[i * 3 + 1]); ymax = Math.max(ymax, pos[i * 3 + 1]); }
const k = HEIGHT / (ymax - ymin);
const height = new Float32Array(n);
let rmax = 0;
for (let i = 0; i < n; i++) {
  pos[i * 3] *= k; pos[i * 3 + 1] = (pos[i * 3 + 1] - ymin) * k; pos[i * 3 + 2] *= k;
  height[i] = pos[i * 3 + 1] / HEIGHT;
  rmax = Math.max(rmax, Math.hypot(pos[i * 3], pos[i * 3 + 2]));
}

// 6) Escribir atributos (el nodo queda sin transformación: todo va en mundo).
const buffer = root.listBuffers()[0];
const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
prim.setAttribute('POSITION', acc('VEC3', pos));
prim.setAttribute('NORMAL', acc('VEC3', nor));
prim.setAttribute('_HEIGHT', acc('SCALAR', height));
// Guardada ÷10 para que quepa en [-1, 1] y se pueda cuantizar (Spine.js la multiplica por 10).
prim.setAttribute('_STRAIGHT', acc('VEC3', straight.map((v) => v / HEIGHT)));
node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);

await doc.transform(
  prune(),
  quantize({ quantizeNormal: 8 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);
console.log(MODE === 'twist' ? `Torsión: ${TURNS} vueltas sobre el eje recto` : `Hélice: ${TURNS} vueltas, radio ${RADIUS}, cara ${FACE < 0 ? 'al eje' : 'afuera'}, taper ${TAPER}`);
console.log(`Discos: ${DISCS} · piezas a ×${SHRINK}`);
console.log(`Reescalado ×${k.toFixed(3)} para 10 u de alto · radio máximo ocupado ${rmax.toFixed(2)} u · ${frames.size} piezas`);
console.log(`Escrito ${output}`);
