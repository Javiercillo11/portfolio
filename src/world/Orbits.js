import * as THREE from 'three';
import { palette } from '../content/theme.js';
import lineVert from '../shaders/orbitLine.vert';
import lineFrag from '../shaders/orbitLine.frag';
import pointVert from '../shaders/orbitPoint.vert';
import pointFrag from '../shaders/orbitPoint.frag';

const hdr = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const deg = THREE.MathUtils.degToRad;

/* Órbitas decorativas: elipses deformadas en planos distintos, de la base a la zona cervical.
   y: altura · a, b: radios · h: alabeo vertical · tx, tz: inclinación (°) · turn: s por vuelta (signo = sentido). */
const ORBITS = [
  { y: 1.1, a: 3.9, b: 3.3, h: 0.25, tx: 12, tz: -9, turn: 26, color: palette.blue500, alt: palette.violet, pts: 46 },
  { y: 2.7, a: 2.5, b: 2.9, h: 0.35, tx: -18, tz: 14, turn: -19, color: palette.cyan400, alt: palette.indigo, pts: 40 },
  { y: 4.3, a: 3.4, b: 2.6, h: 0.3, tx: 24, tz: 11, turn: 22, color: palette.blue500, alt: palette.violet, pts: 44 },
  { y: 5.9, a: 2.2, b: 2.7, h: 0.4, tx: -29, tz: -16, turn: -15, color: palette.cyan400, alt: palette.blue600, pts: 36 },
  { y: 7.4, a: 3.1, b: 2.4, h: 0.3, tx: 17, tz: -24, turn: 28, color: palette.blue500, alt: palette.violet, pts: 38 },
  { y: 8.9, a: 2.0, b: 2.3, h: 0.25, tx: -13, tz: 20, turn: -13, color: palette.cyan400, alt: palette.indigo, pts: 30 },
];

export class Orbits {
  constructor(store, quality) {
    this.store = store;
    this.group = new THREE.Group();
    this.time = 0;
    this.shared = { uTime: { value: 0 }, uDraw: { value: 0 }, uScale: { value: 1 } };
    this.items = [];

    const SEG = 360;
    const lineT = new Float32Array(SEG + 1);
    for (let i = 0; i <= SEG; i++) lineT[i] = i / SEG;
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 3), 3));
    lineGeo.setAttribute('aT', new THREE.BufferAttribute(lineT, 1));

    ORBITS.forEach((o, i) => {
      const rnd = (n) => { const x = Math.sin((i + 1) * 91.7 + n * 13.3) * 43758.5453; return x - Math.floor(x); };
      const tilt = new THREE.Matrix3().setFromMatrix4(
        new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(deg(o.tx), rnd(1) * 6.28, deg(o.tz))),
      );
      const curve = {
        uA: { value: o.a }, uB: { value: o.b }, uY: { value: o.y }, uH: { value: o.h },
        uD1: { value: 0.06 + rnd(2) * 0.08 }, uD2: { value: 0.04 + rnd(3) * 0.07 },
        uP1: { value: rnd(4) * 6.28 }, uP2: { value: rnd(5) * 6.28 }, uP3: { value: rnd(6) * 6.28 },
        uTilt: { value: tilt },
      };
      const speed = 1 / o.turn;
      const lineU = {
        ...curve, uTime: this.shared.uTime, uDraw: this.shared.uDraw, uSpeed: { value: speed },
        uGain: { value: 0.9 }, uColor: { value: hdr(o.color) }, uColorB: { value: hdr(o.alt) },
      };
      const line = new THREE.Line(lineGeo, new THREE.ShaderMaterial({
        vertexShader: lineVert, fragmentShader: lineFrag, uniforms: lineU,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      line.frustumCulled = false;

      // Puntos repartidos de forma irregular: racimos y tramos vacíos.
      const n = quality.low ? Math.round(o.pts * 0.6) : o.pts;
      const t = new Float32Array(n);
      const seed = new Float32Array(n);
      let c = Math.random();
      for (let k = 0; k < n; k++) {
        if (Math.random() < 0.3) c = Math.random();
        t[k] = (c + (Math.random() - 0.5) * 0.16 + 1) % 1;
        seed[k] = Math.random();
      }
      const ptGeo = new THREE.BufferGeometry();
      ptGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      ptGeo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
      ptGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      const ptU = {
        ...curve, uTime: this.shared.uTime, uDraw: this.shared.uDraw, uScale: this.shared.uScale,
        uSpeed: { value: speed }, uSize: { value: 0.11 }, uGain: { value: 1.5 },
        uColor: { value: hdr(o.color) }, uCore: { value: hdr(palette.core) },
      };
      const points = new THREE.Points(ptGeo, new THREE.ShaderMaterial({
        vertexShader: pointVert, fragmentShader: pointFrag, uniforms: ptU,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      points.frustumCulled = false;
      this.group.add(line, points);
      this.items.push({ lineU, ptU });
    });
  }

  resize(pointScale) { this.shared.uScale.value = pointScale; }

  update(time, dt) {
    const s = this.store;
    // En scroll, algo más de velocidad; la aceleración está limitada.
    const rate = s.reducedMotion ? 0 : 1 + Math.min(Math.abs(s.velocity), 1) * 1.6;
    this.time += dt * rate;
    this.shared.uTime.value = this.time;
    this.shared.uDraw.value = s.intro.draw;
    const dim = 1 - 0.6 * s.detail;
    for (const it of this.items) { it.lineU.uGain.value = 0.35 * dim; it.ptU.uGain.value = 0.7 * dim; }
  }
}
