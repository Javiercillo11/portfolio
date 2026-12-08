import * as THREE from 'three';
import { palette } from '../content/theme.js';
import dustVert from '../shaders/dust.vert';
import dustFrag from '../shaders/dust.frag';

/* Polvo azul en varios planos de profundidad; el eje de la columna queda despejado. */
export class Particles {
  constructor(store, quality) {
    this.store = store;
    const N = quality.low ? 1000 : 2800;
    const TOP = 11.5;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.7 + Math.random() ** 0.7 * 9.5;
      // Más densidad cerca de la plataforma.
      const y = Math.random() < 0.45 ? Math.random() ** 2 * 3 - 0.5 : Math.random() * TOP;
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = {
      uTime: { value: 0 }, uSize: { value: 0.05 }, uScale: { value: 1 }, uOn: { value: 0 }, uTop: { value: TOP }, uColorful: { value: 0 },
      uColor: { value: new THREE.Color(palette.blue500) }, uColorB: { value: new THREE.Color(palette.cyan400) },
    };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: dustVert, fragmentShader: dustFrag, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    this.group = this.points;
  }

  resize(pointScale) { this.uniforms.uScale.value = pointScale; }

  update(time) {
    const s = this.store;
    this.uniforms.uTime.value = s.reducedMotion ? 0 : time;
    this.uniforms.uOn.value = s.intro.stars * (1 - 0.5 * s.detail);
    this.uniforms.uColorful.value = 0.15 + 0.85 * s.browse;
  }
}
