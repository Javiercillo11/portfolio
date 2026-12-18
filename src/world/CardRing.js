import * as THREE from 'three';
import { Card } from './Card.js';
import { Plankton } from './Plankton.js';
import { params, cardTints, sectionAccents } from '../content/theme.js';

const { dTheta, radius, yaw } = params.helix;
// La hélice baja por la columna a su escala: cada tarjeta queda frente al mismo tramo.
const y0 = params.helix.y0 * params.spineScale;
const dY = params.helix.dY * params.spineScale;
const W = params.card.width;
const H = params.card.height;
const smooth = THREE.MathUtils.smoothstep;
const THICK = 0.04;   // grosor de la losa de vidrio: una lámina fina

/* Losa fina con las esquinas de la cara (uRadius en Card.js) y el filo apenas matado. Centrada en z. */
function slabGeometry(radius) {
  const bevel = 0.008;
  const w = W / 2 - bevel;
  const h = H / 2 - bevel;
  const r = radius - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h); shape.absarc(w - r, -h + r, r, -Math.PI / 2, 0);
  shape.lineTo(w, h - r); shape.absarc(w - r, h - r, r, 0, Math.PI / 2);
  shape.lineTo(-w + r, h); shape.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-w, -h + r); shape.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: THICK - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10,
  });
  geo.translate(0, 0, -(THICK - bevel * 2) / 2);
  return geo;
}

/* Racimos agarrados a los bordes de una tarjeta (en coordenadas del anillo): sobre todo en las esquinas
   y en el canto exterior, algunos por delante y otros por detrás del vidrio, como si se deshiciera. */
function coralAround(slot) {
  const a = slot.rotation.y;
  const tangent = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
  const normal = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
  const spots = [];
  const n = 3 + Math.floor(Math.random() * 2);
  for (let k = 0; k < n; k++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const along = Math.random() < 0.65 ? side * (0.42 + Math.random() * 0.12) : (Math.random() - 0.5) * 0.9;
    const up = Math.random() < 0.6 ? (Math.random() < 0.5 ? -1 : 1) * (0.42 + Math.random() * 0.1) : (Math.random() - 0.5) * 0.8;
    const p = slot.position.clone()
      .addScaledVector(tangent, along * W * (1.05 + Math.random() * 0.2))
      .addScaledVector(normal, (Math.random() - 0.4) * 0.6);
    p.y += up * H * 1.1;
    spots.push({ x: p.x, y: p.y, z: p.z, spread: 0.1 + Math.random() * 0.2 });
  }
  return spots;
}

/* Tarjetas en hélice alrededor de la columna. Cada tarjeta sigue a su hueco (slot) del anillo
   y, en el detalle, se interpola hacia una posición fija respecto a la cámara. */
export class CardRing {
  constructor(store, count, lean = false) {
    this.store = store;
    this.ring = new THREE.Group();     // gira con el scroll; contiene los huecos
    this.group = new THREE.Group();    // tarjetas, en coordenadas de mundo
    this.hovered = -1;
    this.raycaster = new THREE.Raycaster();
    this.shared = {
      lean,   // calidad baja: el vidrio desenfoca con menos muestras
      uTime: { value: 0 },
      uScene: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      blank: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1),
      faceGeo: new THREE.PlaneGeometry(W, H),
      bodyGeo: slabGeometry(0.13),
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
      card.uniforms.uTint.value.set(cardTints[i % cardTints.length]);
      card.uniforms.uTintB.value.set(sectionAccents[i % sectionAccents.length]);
      card.uniforms.uGlow.value.set(cardTints[i % cardTints.length]).lerp(new THREE.Color('#bfe3ff'), 0.35);
      this.group.add(card.group);
      this.cards.push(card);
    }
    this.jump = true;
    this.yaw = yaw;   // giro de la activa respecto a la cámara; 0 en pantallas verticales (Experience.fitCards)
    this.fit = 1;     // escala de las tarjetas para que quepan a lo ancho; 1 salvo en pantallas verticales
    this.coralSpots = this.slots.flatMap((slot) => coralAround(slot));
    this.focusPoint = new THREE.Vector3(0, y0, radius);   // dónde enfoca la cámara
    this._p = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3();
    this._t = new THREE.Vector3(); this._n = new THREE.Vector3(); this._c = new THREE.Vector3();
    this._m = new THREE.Vector3();
    this._dir = new THREE.Vector3(); this._right = new THREE.Vector3(); this._up = new THREE.Vector3();
  }

  cardY(pos) { return y0 + pos * dY; }

  /* Cambio de nivel de calidad en marcha: muestras del desenfoque del vidrio. */
  setLean(lean) {
    if (lean === this.shared.lean) return;
    this.shared.lean = lean;
    for (const card of this.cards) {
      card.face.material.defines.GLASS_TAPS = lean ? 8 : 16;
      card.face.material.needsUpdate = true;
    }
  }

  setContent(items) {
    return Promise.all(this.cards.map((c, i) => c.setContent(items[i])));
  }

  /* Pantalla del detalle: tras la zambullida, la tarjeta se asienta a la derecha del texto
     (arriba en pantallas estrechas). */
  mediaTarget(camera, out) {
    const wide = innerWidth > 900;
    let frac = wide ? 0.5 : 0.86;
    let nx = wide ? 0.4 : 0;
    let ny = wide ? 0.04 : 0.56;
    // Contacto: la tarjeta queda grande y centrada (mismas medidas que .contact en styles.css).
    if (this.store.detailCenter) {
      frac = Math.min(wide ? 0.72 : 0.92, (0.78 * W) / H / camera.aspect);
      nx = 0; ny = wide ? 0 : this.store.detailLift;
    }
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

  /* Zambullida: al abrir, la tarjeta viene de frente hacia la cámara hasta llenar la pantalla. */
  detailTarget(camera, out) {
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    // Tan cerca que la tarjeta desborda la pantalla por los cuatro lados.
    const dist = Math.min(W / (1.9 * 2 * tanH * camera.aspect), H / (1.9 * 2 * tanH));
    camera.getWorldDirection(this._dir);
    return out.copy(camera.position).addScaledVector(this._dir, Math.max(dist, 0.18));
  }

  pick(pointer, camera) {
    this.raycaster.setFromCamera(pointer, camera);
    const faces = this.cards.filter((c) => c.group.visible && c.uniforms.uOpacity.value > 0.3).map((c) => c.face);
    const hit = this.raycaster.intersectObjects(faces, false)[0];
    if (!hit) return -1;
    // Punto de impacto en coordenadas de la tarjeta, para las ondas del ratón.
    this.cards[hit.object.userData.card].uniforms.uMouse.value.set((hit.uv.x - 0.5) * W, (hit.uv.y - 0.5) * H);
    return hit.object.userData.card;
  }

  update(time, dt, camera, pointer) {
    const s = this.store;
    this.shared.uTime.value = time;
    // La tarjeta activa queda algo girada y a un lado, con la columna asomando detrás.
    const targetRot = -s.cardPos * dTheta - this.yaw;   // yaw > 0 desplaza la activa a la izquierda; < 0, a la derecha
    this.ring.rotation.y = this.jump ? targetRot : THREE.MathUtils.damp(this.ring.rotation.y, targetRot, 6, dt);
    this.jump = false;
    this.ring.updateMatrixWorld(true);

    const d = s.detail;
    const away = smooth(d, 0, 0.55);
    this.cards.forEach((card, i) => {
      const slot = this.slots[i];
      slot.matrixWorld.decompose(this._p, this._q, this._s);
      const focus = 1 - THREE.MathUtils.clamp(Math.abs(s.cardPos - i), 0, 1);
      // Las tarjetas están siempre en su sitio (la portada es una capa que las tapa).
      // Solo se muestran la activa y sus vecinas inmediatas; el resto de la hélice queda oculto.
      const near = 1 - smooth(Math.abs(s.cardPos - i), 1.15, 1.9);
      // Opacas siempre que se ven: si fueran translúcidas, la escena nítida se colaría a través del vidrio.
      let opacity = near;
      let scale = THREE.MathUtils.lerp(0.94, 1, focus) * this.fit;
      this._n.set(0, 0, 1).applyQuaternion(this._q);

      if (i === s.detailIndex && d > 0) {
        // La tarjeta abierta viene hacia la cámara; al cerrar hace el camino inverso y emerge.
        this.detailTarget(camera, this._t);
        this.mediaTarget(camera, this._m);
        // Dos tiempos: primero llena la pantalla; después se retira y queda como pantalla del detalle.
        this._p.lerp(this._t, smooth(d, 0, 0.62));
        this._p.lerp(this._m, smooth(d, 0.55, 1));
        this._q.slerp(camera.quaternion, Math.min(d * 1.6, 1));
        opacity = THREE.MathUtils.lerp(opacity, 1, d);
        // En «Sobre mí» no queda pantalla: la tarjeta se atraviesa y el protagonismo es de la ficha.
        if (s.detailPlain) opacity *= 1 - smooth(d, 0.6, 0.9);
        scale = THREE.MathUtils.lerp(scale, 1, d);
      } else if (d > 0) {
        // Las demás se apartan del eje y se desvanecen, escalonadas.
        const lag = smooth(d, 0.04 * Math.abs(i - s.detailIndex), 0.55 + 0.04 * Math.abs(i - s.detailIndex));
        this._p.addScaledVector(this._n, 2.4 * lag);
        opacity *= 1 - Math.max(away, lag);
      }

      card.uniforms.uCalm.value = i === s.detailIndex && s.detailCalm ? 1 : 0;
      card.group.position.copy(this._p);
      if (i === (s.detailIndex >= 0 ? s.detailIndex : s.active)) this.focusPoint.copy(this._p);
      card.group.quaternion.copy(this._q);
      card.group.scale.setScalar(scale);
      this._n.set(0, 0, 1).applyQuaternion(this._q);
      const ndot = this._n.dot(this._c.copy(camera.position).sub(this._p).normalize());
      const facing = smooth(ndot, 0.05, 0.4);
      card.apply(focus, opacity, facing, pointer, dt, this.hovered === i, i === s.detailIndex ? d : 0, ndot);
    });
  }
}
