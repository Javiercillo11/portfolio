import * as THREE from 'three';
import vert from '../shaders/plankton.vert';
import frag from '../shaders/plankton.frag';
import { codeGlyphs } from '../content/codeGlyphs.js';

/* Motas de colores en suspensión, agrupadas en racimos como coral: alrededor de la columna o, si se le pasan
   centros (spots), pegadas a los bordes de las tarjetas. Una de cada diez es un símbolo de código.
   No brillan: son bolitas mates que se mecen despacio, para dar sensación de estar sumergido.
   Escriben profundidad: así la bruma y el desenfoque las tratan por su distancia (las cercanas, nítidas; las lejanas,
   disueltas en el agua) y las que quedan por delante de una tarjeta se ven por delante. */
// Tonos apagados: violeta, azul grisáceo, turquesa tenue y rosa envejecido; los cálidos, muy escasos.
const COLORS = ['#7d6a9c', '#8a6fa8', '#6f7f9a', '#56707f', '#5f8f96', '#4f7f8c', '#a8788f', '#9a668c', '#8f86b0'];
const WARM = ['#b09a78', '#b0806a'];
const pick = () => { const list = Math.random() < 0.05 ? WARM : COLORS; return list[Math.floor(Math.random() * list.length)]; };

export class Plankton {
  /* spots: [{ x, y, z, spread }] centros fijos de los racimos; sin ellos, se reparten alrededor de la columna. */
  constructor(store, quality, { spots = null, per: perSpot = null } = {}) {
    this.store = store;
    // Alrededor de la columna, pocos racimos grandes (8–14) en vez de muchos pequeños: el fondo queda despejado.
    const clusters = spots ? spots.length : quality.low ? 10 : 14;
    const per = perSpot ?? (quality.low ? 150 : 260);
    const N = clusters * per;
    const pos = new Float32Array(N * 3);
    const centre = new Float32Array(N * 3);
    const color = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const c = new THREE.Color();
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    let k = 0;
    const lumps = [];
    for (let i = 0; i < clusters; i++) {
      // Anclas junto a la columna: alturas repartidas por tramos y ángulos que alternan de lado, para que
      // siempre haya racimos a izquierda y derecha y ninguno lejos del eje.
      const a = i * 2.39996 + (Math.random() - 0.5) * 0.9;
      const r = 1.05 + Math.random() * 0.85;
      const cx = spots ? spots[i].x : Math.cos(a) * r;
      const cy = spots ? spots[i].y : 0.4 + ((i + 0.15 + Math.random() * 0.7) / clusters) * 10.2;
      const cz = spots ? spots[i].z : Math.sin(a) * r;
      const spread = spots ? spots[i].spread * 0.7 : 0.2 + Math.random() * 0.16;
      // Cada racimo es un puñado de grumos de distinto tamaño repartidos en las tres dimensiones: tiene volumen.
      lumps.length = 0;
      const nl = spots ? 2 : 4 + Math.floor(Math.random() * 3);
      for (let l = 0; l < nl; l++) {
        lumps.push({ x: gauss() * spread * 1.5, y: gauss() * spread * 1.9, z: gauss() * spread * 1.5, s: spread * (0.3 + Math.random() * 0.5) });
      }
      const main = pick();
      for (let j = 0; j < per; j++) {
        centre.set([cx, cy, cz], k * 3);
        const lump = lumps[Math.floor(Math.random() ** 1.4 * nl)];
        // Unas pocas motas se sueltan del racimo y quedan a la deriva; la densidad cae con la distancia.
        const stray = Math.random();
        const far = stray < 0.06 ? 4.5 : stray < 0.3 ? 1.9 : 1;
        pos.set([lump.x + gauss() * lump.s * far, lump.y + gauss() * lump.s * far, lump.z + gauss() * lump.s * far], k * 3);
        // Cada racimo tiene un color dominante con algunas motas de otros.
        c.set(Math.random() < 0.7 ? main : pick());
        c.multiplyScalar(0.45 + Math.random() * 0.55).toArray(color, k * 3);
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
