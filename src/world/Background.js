import * as THREE from 'three';
import { palette } from '../content/theme.js';
import domeVert from '../shaders/dome.vert';
import domeFrag from '../shaders/dome.frag';
import starsVert from '../shaders/stars.vert';
import starsFrag from '../shaders/stars.frag';
import { codeGlyphs } from '../content/codeGlyphs.js';

/* Cúpula negro azulado (petróleo arriba a la derecha, violeta abajo a la izquierda) y unas pocas motas lejanas. */
export class Background {
  constructor(store, quality) {
    this.store = store;
    this.group = new THREE.Group();

    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      vertexShader: domeVert, fragmentShader: domeFrag, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        uVoid: { value: new THREE.Color('#030507') },
        uDeep: { value: new THREE.Color('#04090d') },
        uColor: { value: 0.25 }, uTime: { value: 0 },
      },
    }));
    this.domeUniforms = dome.material.uniforms;
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    this.group.add(dome);

    const N = quality.low ? 180 : 300;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    const v = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      v.randomDirection().multiplyScalar(34 + Math.random() * 26);
      v.y = Math.abs(v.y) * 0.9 - 4;
      v.toArray(pos, i * 3);
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.uniforms = {
      uTime: { value: 0 }, uScale: { value: 1 }, uOn: { value: 0 },
      uColor: { value: new THREE.Color('#5f7486') }, uCore: { value: new THREE.Color('#aab4c4') },
      uGlyphs: { value: codeGlyphs() },
    };
    this.stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: starsVert, fragmentShader: starsFrag, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.stars.renderOrder = -9;
    this.group.add(this.stars);
  }

  resize(pointScale, pixelRatio) { this.uniforms.uScale.value = pixelRatio; }

  update(time) {
    this.uniforms.uTime.value = this.store.reducedMotion ? 0 : time;
    this.uniforms.uOn.value = this.store.intro.stars;
    this.domeUniforms.uTime.value = this.uniforms.uTime.value;
    // Fondo de la escena de las tarjetas; la portada pinta el suyo, casi negro (world/Hero.js).
    this.domeUniforms.uColor.value = this.store.intro.stars * 0.9;
  }
}
