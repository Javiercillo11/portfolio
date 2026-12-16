import * as THREE from 'three';
import vert from '../shaders/plankton.vert';
import frag from '../shaders/plankton.frag';
import { codeGlyphs } from '../content/codeGlyphs.js';

/* Motas de colores en suspensión, agrupadas en racimos como coral: alrededor de la columna o, si se le pasan
   centros (spots), pegadas a los bordes de las tarjetas. Una de cada diez es un símbolo de código.
   No brillan: son bolitas mates que se mecen despacio, para dar sensación de estar sumergido.
   Escriben profundidad: así la bruma y el desenfoque las tratan por su distancia (las cercanas, nítidas; las lejanas,
   disueltas en el agua) y las que quedan por delante de una tarjeta se ven por delante. */
// Tonos polvorientos, como coral bajo el agua: malva, rosa viejo, lavanda, violeta, verde agua y algún ocre.
const COLORS = ['#ff5fa8', '#ff7ac0', '#b48cff', '#7a5cff', '#2fd6d0', '#48b8ff', '#3a7cff', '#ffa23a', '#ff6a3a', '#8fa8d8', '#4fd08a', '#d8e4ff'];

export class Plankton {
  /* spots: [{ x, y, z, spread }] centros fijos de los racimos; sin ellos, se reparten alrededor de la columna. */
  constructor(store, quality, { spots = null, per: perSpot = null } = {}) {
    this.store = store;
    const clusters = spots ? spots.length : quality.low ? 26 : 46;
    const per = perSpot ?? (quality.low ? 90 : 170);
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
      const r = Math.random() < 0.88 ? 1.15 + Math.random() * 1.5 : 3.0 + Math.random() * 2.0;
      const cx = spots ? spots[i].x : Math.cos(a) * r;
      const cy = spots ? spots[i].y : 0.4 + Math.random() * 10.2;
      const cz = spots ? spots[i].z : Math.sin(a) * r;
      // La mayoría, racimos prietos; uno de cada cuatro, una nube suelta y ancha, como sedimento levantado.
      const loose = !spots && Math.random() < 0.26;
      const spread = spots ? spots[i].spread * 0.7 : loose ? 0.4 + Math.random() * 0.45 : 0.1 + Math.random() * 0.26;
      const main = COLORS[Math.floor(Math.random() * COLORS.length)];
      for (let j = 0; j < per; j++) {
        centre.set([cx, cy, cz], k * 3);
        // Racimo irregular: un núcleo denso y bultos alrededor.
        // Unas pocas motas se sueltan del racimo y quedan a la deriva alrededor.
        const stray = Math.random();
        const lump = stray < 0.07 ? 4.5 : stray < 0.4 ? 1.8 : 1;
        pos.set([gauss() * spread * lump, gauss() * spread * 1.2, gauss() * spread * lump], k * 3);
        // Cada racimo tiene un color dominante con algunas motas de otros.
        c.set(Math.random() < 0.72 ? main : COLORS[Math.floor(Math.random() * COLORS.length)]);
        c.multiplyScalar(0.4 + Math.random() * 0.6).toArray(color, k * 3);
        seed[k] = Math.random();
        k++;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aCenter', new THREE.BufferAttribute(centre, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = { uTime: { value: 0 }, uSize: { value: 0.036 }, uScale: { value: 1 }, uOn: { value: 0 }, uNear: { value: 1.2 }, uGlyphs: { value: codeGlyphs() } };
    this.group = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, transparent: true,
    }));
    this.group.frustumCulled = false;
  }

  resize(pointScale) { this.uniforms.uScale.value = pointScale; }

  update(time) {
    const s = this.store;
    this.uniforms.uTime.value = s.reducedMotion ? 0 : time;
    // En la portada apenas se insinúan; aparecen al bajar a las tarjetas.
    this.uniforms.uOn.value = s.intro.stars * (1 - 0.6 * s.detail);
    // Con un detalle abierto, las motas que quedarían entre la cámara y la tarjeta-pantalla se apagan.
    this.uniforms.uNear.value = 1.2 + 2.5 * s.detail;
  }
}
