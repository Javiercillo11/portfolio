import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Card } from './Card.js';
import { params, sectionTones } from '../content/theme.js';

const { dTheta, y0, dY, radius } = params.helix;
const W = params.card.width;
const H = params.card.height;
const smooth = THREE.MathUtils.smoothstep;

/* Tarjetas en hélice alrededor de la columna. Cada tarjeta sigue a su hueco (slot) del anillo
   y, en el detalle, se interpola hacia una posición fija respecto a la cámara. */
export class CardRing {
  constructor(store, count) {
    this.store = store;
    this.ring = new THREE.Group();     // gira con el scroll; contiene los huecos
    this.group = new THREE.Group();    // tarjetas, en coordenadas de mundo
    this.hovered = -1;
    this.raycaster = new THREE.Raycaster();
    this.shared = {
      uTime: { value: 0 },
      faceGeo: new THREE.PlaneGeometry(W, H),
      bodyGeo: new RoundedBoxGeometry(W, H, 0.08, 4, 0.1),
    };
    this.slots = [];
    this.cards = [];
    for (let i = 0; i < count; i++) {
      const slot = new THREE.Object3D();
      const a = i * dTheta;
      slot.position.set(Math.sin(a) * radius, y0 + i * dY, Math.cos(a) * radius);
      slot.rotation.y = a;
      this.ring.add(slot);
      this.slots.push(slot);
      const card = new Card(i, this.shared);
      card.uniforms.uTint.value.set(sectionTones[i % sectionTones.length]);
      this.group.add(card.group);
      this.cards.push(card);
    }
    this.jump = true;
    this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    this._t = new THREE.Vector3(); this._n = new THREE.Vector3(); this._c = new THREE.Vector3();
    this._dir = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
  }

  cardY(pos) { return y0 + pos * dY; }

  setContent(items) {
    return Promise.all(this.cards.map((c, i) => c.setContent(items[i])));
  }

  /* Posición del detalle: a la derecha del panel en pantallas anchas, arriba en estrechas. */
  detailTarget(camera, out) {
    const wide = innerWidth > 900;
    const frac = wide ? 0.4 : 0.8;
    const nx = wide ? 0.44 : 0;
    const ny = wide ? 0 : 0.62;
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const dist = W / (frac * 2 * tanH * camera.aspect);
    camera.getWorldDirection(this._dir);
    this._right.setFromMatrixColumn(camera.matrixWorld, 0);
    this._up.setFromMatrixColumn(camera.matrixWorld, 1);
    return out.copy(camera.position)
      .addScaledVector(this._dir, dist)
      .addScaledVector(this._right, nx * tanH * camera.aspect * dist)
      .addScaledVector(this._up, ny * tanH * dist);
  }

  pick(pointer, camera) {
    this.raycaster.setFromCamera(pointer, camera);
    const faces = this.cards.filter((c) => c.group.visible && c.uniforms.uOpacity.value > 0.3).map((c) => c.face);
    const hit = this.raycaster.intersectObjects(faces, false)[0];
    return hit ? hit.object.userData.card : -1;
  }

  update(time, dt, camera, pointer) {
    const s = this.store;
    this.shared.uTime.value = time;
    const targetRot = -s.cardPos * dTheta;
    this.ring.rotation.y = this.jump ? targetRot : THREE.MathUtils.damp(this.ring.rotation.y, targetRot, 6, dt);
    this.jump = false;
    this.ring.updateMatrixWorld(true);

    const d = s.detail;
    const away = smooth(d, 0, 0.55);
    this.cards.forEach((card, i) => {
      const slot = this.slots[i];
      slot.matrixWorld.decompose(this._p, this._q, this._s);
      const focus = 1 - THREE.MathUtils.clamp(Math.abs(s.cardPos - i), 0, 1);
      let opacity = s.browse * THREE.MathUtils.lerp(0.32, 1, focus);
      let scale = THREE.MathUtils.lerp(0.72, 1, focus);
      this._n.set(0, 0, 1).applyQuaternion(this._q);

      if (i === s.detailIndex && d > 0) {
        // La tarjeta abierta vuela hacia la cámara; al volver describe un pequeño arco.
        this.detailTarget(camera, this._t);
        this._p.lerp(this._t, d);
        this._p.y += Math.sin(d * Math.PI) * 0.35;
        this._q.slerp(camera.quaternion, d);
        opacity = THREE.MathUtils.lerp(opacity, 1, d);
        scale = THREE.MathUtils.lerp(scale, 1, d);
      } else if (d > 0) {
        // Las demás se apartan del eje y se desvanecen, escalonadas.
        const lag = smooth(d, 0.04 * Math.abs(i - s.detailIndex), 0.55 + 0.04 * Math.abs(i - s.detailIndex));
        this._p.addScaledVector(this._n, 2.4 * lag);
        opacity *= 1 - Math.max(away, lag);
      }

      card.group.position.copy(this._p);
      card.group.quaternion.copy(this._q);
      card.group.scale.setScalar(scale);
      this._n.set(0, 0, 1).applyQuaternion(this._q);
      const facing = smooth(this._n.dot(this._c.copy(camera.position).sub(this._p).normalize()), 0.05, 0.4);
      card.apply(focus, opacity, facing, pointer, dt, this.hovered === i && d === 0, Math.min(d * 3, 1));
    });
  }
}
