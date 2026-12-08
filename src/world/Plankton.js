import * as THREE from 'three';
import vert from '../shaders/plankton.vert';
import frag from '../shaders/plankton.frag';

/* Motas de colores en suspensión, agrupadas en racimos alrededor de la columna.
   No brillan: son discos mates en azules, violetas, turquesa y blanco que se mecen despacio, para dar sensación de estar sumergido. */
const COLORS = ['#1e5df6', '#409efc', '#7a3cff', '#9a7bff', '#22c7c9', '#5fe0e6', '#dbe9ff', '#2a3fd8'];

export class Plankton {
  constructor(store, quality) {
    this.store = store;
    const clusters = quality.low ? 20 : 42;
    const per = quality.low ? 60 : 110;
    const N = clusters * per;
    const pos = new Float32Array(N * 3);
    const centre = new Float32Array(N * 3);
    const color = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const c = new THREE.Color();
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    let k = 0;
    for (let i = 0; i < clusters; i++) {
      // Racimos pegados a la columna y otros más alejados, a distintas alturas.
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() < 0.55 ? 1.0 + Math.random() * 1.6 : 3.0 + Math.random() * 4.5;
      const cx = Math.cos(a) * r;
      const cy = 0.4 + Math.random() * 10.2;
      const cz = Math.sin(a) * r;
      const spread = 0.35 + Math.random() * 0.75;
      const main = COLORS[Math.floor(Math.random() * COLORS.length)];
      for (let j = 0; j < per; j++) {
        centre.set([cx, cy, cz], k * 3);
        pos.set([gauss() * spread, gauss() * spread * 1.5, gauss() * spread], k * 3);
        // Cada racimo tiene un color dominante con algunas motas de otros.
        c.set(Math.random() < 0.72 ? main : COLORS[Math.floor(Math.random() * COLORS.length)]);
        c.multiplyScalar(0.3 + Math.random() * 0.32).toArray(color, k * 3);
        seed[k] = Math.random();
        k++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = { uTime: { value: 0 }, uSize: { value: 0.056 }, uScale: { value: 1 }, uOn: { value: 0 } };
    this.group = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, transparent: true, depthWrite: false,
    }));
    this.group.frustumCulled = false;
  }

  resize(pointScale) { this.uniforms.uScale.value = pointScale; }

  update(time) {
    const s = this.store;
    this.uniforms.uTime.value = s.reducedMotion ? 0 : time;
    // En la portada apenas se insinúan; aparecen al bajar a las tarjetas.
    this.uniforms.uOn.value = s.intro.stars * (0.12 + 0.88 * s.browse) * (1 - 0.6 * s.detail);
  }
}
