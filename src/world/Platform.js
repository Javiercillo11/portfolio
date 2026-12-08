import * as THREE from 'three';
import { palette } from '../content/theme.js';
import discVert from '../shaders/disc.vert';
import discFrag from '../shaders/disc.frag';
import cardVert from '../shaders/card.vert';
import beamFrag from '../shaders/beam.frag';
import floorVert from '../shaders/floor.vert';
import floorFrag from '../shaders/floor.frag';

const hdr = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);

/* Plataforma tecnológica de varios niveles, de abajo arriba: cada nivel es un tambor con bisel,
   despiece en paneles y tiras de luz en el canto. Arriba, un zócalo del que sale la columna. */
const LEVELS = [
  { r: 4.7, h: 0.14, panels: 48, rim: palette.blue500, k: 1.5 },
  { r: 3.6, h: 0.2, panels: 36, rim: palette.violet, k: 1.4 },
  { r: 2.55, h: 0.26, panels: 24, rim: palette.cyan400, k: 1.7 },
  { r: 1.5, h: 0.44, panels: 16, rim: palette.cyan300, k: 1.9 },
];
const SOCKET = { r: 0.56, rBase: 0.84, h: 0.24 };

export class Platform {
  constructor(store) {
    this.store = store;
    this.group = new THREE.Group();
    this.rims = [];
    this.shared = { uOn: { value: 0 }, uTime: { value: 0 } };

    const total = LEVELS.reduce((s, l) => s + l.h, 0);
    this.floorY = -total;
    let y = -total;
    LEVELS.forEach((l, i) => {
      const next = LEVELS[i + 1];
      const bevel = 0.05;
      const mat = this.discMaterial(l.panels, i, l.rim, next ? next.r : SOCKET.rBase);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(l.r - bevel, l.r, l.h, 128, 1), mat);
      disc.position.y = y + l.h / 2;
      this.group.add(disc);
      // Canto superior emisivo, línea interior fina y línea inferior más tenue.
      this.addRim(l.r - bevel, y + l.h, 0.013, l.rim, l.k, i);
      this.addRim(l.r - bevel - 0.11, y + l.h + 0.002, 0.004, l.rim, l.k * 0.35, i + 0.3);
      this.addRim(l.r + 0.012, y + 0.014, 0.008, i % 2 ? palette.indigo : palette.blue600, l.k * 0.55, i + 0.5);

      // Bloques técnicos repartidos sobre el nivel, al pie del siguiente, con huecos.
      if (next && i > 0) this.addBlocks(next.r + 0.2, y + l.h, Math.round(next.r * 14), mat, i);
      y += l.h;
    });

    // Zócalo: la columna sale de él, con un aro de acoplamiento y un haz de luz.
    const socketMat = this.discMaterial(12, 7, palette.core, 0);
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(SOCKET.r, SOCKET.rBase, SOCKET.h, 64, 1), socketMat);
    socket.position.y = SOCKET.h / 2;
    this.group.add(socket);
    this.addRim(SOCKET.r, SOCKET.h, 0.016, palette.core, 1.9, 9);
    this.addRim(SOCKET.rBase + 0.02, 0.012, 0.009, palette.cyan400, 1.3, 8.5);
    this.addRim(1.12, 0.006, 0.02, palette.core, 1.2, 8);        // anillo ancho sobre el tambor superior

    this.beamUniforms = { uColor: { value: hdr(palette.cyan400, 0.5) }, uOn: this.shared.uOn, uTime: this.shared.uTime };
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, SOCKET.r - 0.02, 2.4, 48, 1, true), new THREE.ShaderMaterial({
      vertexShader: cardVert, fragmentShader: beamFrag, uniforms: this.beamUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    beam.position.y = SOCKET.h + 1.2;
    this.group.add(beam);

    this.floorUniforms = {
      uTime: this.shared.uTime, uOn: this.shared.uOn, uKick: { value: 0 },
      uBlue: { value: hdr(palette.blue500) }, uCyan: { value: hdr(palette.cyan400) }, uViolet: { value: hdr(palette.violet) },
    };
    const floor = new THREE.Mesh(new THREE.RingGeometry(LEVELS[0].r, 15, 160, 1), new THREE.ShaderMaterial({
      vertexShader: floorVert, fragmentShader: floorFrag, uniforms: this.floorUniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = this.floorY + 0.004;
    this.group.add(floor);
  }

  discMaterial(panels, seed, tint, inner) {
    return new THREE.ShaderMaterial({
      vertexShader: discVert, fragmentShader: discFrag,
      uniforms: {
        uOn: this.shared.uOn, uTime: this.shared.uTime,
        uBlue: { value: hdr(palette.blue500) }, uCyan: { value: hdr(palette.cyan400) }, uTint: { value: hdr(tint) },
        uPanels: { value: panels }, uSeed: { value: seed + 1 }, uInner: { value: inner },
      },
    });
  }

  addBlocks(radius, y, count, mat, seed) {
    const w = 0.24, h = 0.1, d = 0.15;
    const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(d, h, w), mat, count);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (let k = 0; k < count; k++) {
      const rnd = Math.sin((k + 1) * 12.9898 + seed * 78.233) * 43758.5453;
      if (rnd - Math.floor(rnd) < 0.3) continue;   // huecos irregulares
      const a = (k / count) * Math.PI * 2;
      q.setFromAxisAngle(up, -a);
      m.compose(new THREE.Vector3(Math.cos(a) * radius, y + h / 2, Math.sin(a) * radius), q, new THREE.Vector3(1, 1, 1));
      blocks.setMatrixAt(n++, m);
    }
    blocks.count = n;
    this.group.add(blocks);
  }

  addRim(radius, y, tube, color, k, phase) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 160), mat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = y;
    this.group.add(rim);
    this.rims.push({ mat, base: hdr(color, k), phase });
  }

  update(time) {
    const s = this.store;
    const on = s.intro.platform;
    this.shared.uOn.value = on;
    this.shared.uTime.value = time;
    this.floorUniforms.uKick.value = s.kick;
    for (const r of this.rims) {
      // Encendido escalonado de dentro afuera y respiración lenta, desfasada por nivel.
      const start = (1 - Math.min(r.phase, 9) / 9) * 0.5;
      const lit = THREE.MathUtils.smoothstep(on, start, start + 0.4);
      const breathe = 0.82 + 0.18 * Math.sin(time * 1.1 - r.phase * 0.9);
      r.mat.color.copy(r.base).multiplyScalar(lit * breathe);
    }
  }
}
