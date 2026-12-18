import * as THREE from 'three';
import { params } from '../content/theme.js';

/* Entrada (params.intro): la caída de las vértebras al agua, en primera persona.
   Mientras carga, una sola vértebra gira delante de la cámara; las demás esperan detrás de ella, fuera de la vista.
   Al empezar caemos con la primera. Cuando la cámara se frena, la primera sigue y las demás nos adelantan desde detrás:
   pasan enormes junto a la cámara, encogen al alejarse y rompen la superficie del agua (un plano frente a la cámara, a
   intro.surface). Ahí el agua las frena de golpe y derivan hasta su sitio en la nube de la portada.
   Cada impacto hunde la superficie de ondas (Ripples, en Hero.js) y un instante después la hace rebotar, y levanta una
   corona de gotas y un chorro central; cada gota vuela en parábola y, al volver a caer, deja su propia onda.
   Las piezas se mueven con uPieceFall (pieceMotion.glsl): un desplazamiento y un giro extra por vértebra. */
const IN = params.intro;
const TAU = Math.PI * 2;
const smooth = (x) => { const k = Math.min(Math.max(x, 0), 1); return k * k * (3 - 2 * k); };
const lerp = (a, b, x) => a + (b - a) * x;

const dropVert = /* glsl */ `
attribute float aSize, aAge;
uniform float uScale;
varying float vAge;
void main() {
  vAge = aAge;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aAge > 0.0 ? clamp(aSize * uScale / -mv.z, 1.5, 96.0) : 0.0;
  gl_Position = projectionMatrix * mv;
}`;
/* Gota: una bolita de agua con la luz arriba a la izquierda, como el resto de la escena. */
const dropFrag = /* glsl */ `
varying float vAge;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  if (d > 0.5 || vAge <= 0.0) discard;
  float body = smoothstep(0.5, 0.36, d);
  float glint = pow(max(1.0 - length(q - vec2(-0.14, -0.16)) * 3.4, 0.0), 2.0);
  vec3 col = mix(vec3(0.05, 0.2, 0.3), vec3(0.4, 0.75, 0.95), smoothstep(0.5, 0.05, d)) + vec3(1.8) * glint;
  gl_FragColor = vec4(col, body * 0.85 * min(vAge * 10.0, 1.0));
}`;

export class Plunge {
  constructor({ spine, ripples, camera }) {
    this.spine = spine;
    this.ripples = ripples;
    this.camera = camera;
    this.active = false;
    this.t = -1;          // segundos desde que la carga llega a 100 (negativo: cargando). Lo mueve la línea de tiempo de la entrada.
    this.last = -1;
    this.spin = 0;        // giro de la primera vértebra mientras carga
    // Segundos desde que la vértebra real sustituye a la imagen fija de la carga (#loader-bone). Arranca quieta, en la
    // misma pose que la imagen, y empieza a girar poco a poco: el cambio no se ve.
    this.wake = 0;
    const n = spine.pieces;
    this.lead = Math.min(IN.lead, n - 1);
    this.pieces = Array.from({ length: n }, (_, i) => ({
      // Salen escalonadas, sin orden: la proporción áurea las reparte sin que dos seguidas salgan juntas.
      t0: i === this.lead ? IN.stop : IN.stop - 0.1 + ((i * 0.618034) % 1) * IN.spread,
      from: new THREE.Vector3(), crossed: false, started: false,
    }));
    this.events = [];     // ondas y gotas pendientes: { at, run }

    // Gotas
    const max = n * (IN.drops + 1);
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.age = new Float32Array(max);
    this.floor = new Float32Array(max);   // profundidad de la superficie donde volverá a caer cada gota
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAge', new THREE.BufferAttribute(this.age, 1));
    this.uniforms = { uScale: { value: 1 } };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: dropVert, fragmentShader: dropFrag, uniforms: this.uniforms, transparent: true, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;

    this.eye = new THREE.Vector3();
    this.view = new THREE.Vector3();
    this.right = new THREE.Vector3();
    this.up = new THREE.Vector3();
    this.local = new THREE.Vector3();
    this.rest = new THREE.Vector3();
    this.a = new THREE.Vector3();
    this.b = new THREE.Vector3();
    this.p = new THREE.Vector3();
  }

  resize(pointScale) { this.uniforms.uScale.value = pointScale; }

  /* Empieza la espera: la primera vértebra delante de la cámara y las demás detrás. */
  begin() {
    this.active = true;
    this.t = this.last = -1;
    this.points.visible = true;
  }

  /* Todo está ya en su sitio: se sueltan las piezas y se apagan las gotas. */
  end() {
    this.active = false;
    this.points.visible = false;
    for (const f of this.spine.fall) f.set(0, 0, 0, 0);
  }

  /* Una onda en la superficie, en el punto de la pantalla donde se ve «point». radius: fracción del alto de pantalla. */
  poke(point, radius, force) {
    this.p.copy(point).project(this.camera);
    const x = this.p.x * 0.5 + 0.5, y = this.p.y * 0.5 + 0.5;
    if (this.p.z > 1 || x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) return;
    this.ripples.pokes.push({ x, y, radius, force });
  }

  /* Una gota: sale de «point» con velocidad «v» (mundo) y volverá a caer a la profundidad «floor». */
  spray(point, v, size, floor) {
    const k = this.next;
    this.next = (k + 1) % this.max;
    point.toArray(this.pos, k * 3);
    v.toArray(this.vel, k * 3);
    this.size[k] = size;
    this.age[k] = 1e-4;
    this.floor[k] = floor;
  }

  /* La pieza rompe la superficie en «point», a profundidad «depth» de la cámara. */
  splash(point, depth) {
    const screen = 2 * depth * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));   // alto de pantalla a esa profundidad
    const radius = THREE.MathUtils.clamp((0.6 * params.spineScale * 0.5) / screen, 0.025, 0.12);
    const at = point.clone(), t = this.t;
    // Cráter y, un instante después, el rebote: de los dos salen solos los trenes de anillos.
    this.poke(at, radius, IN.force);
    this.events.push({ at: t + 0.15, run: () => this.poke(at, radius * 0.75, -IN.force * 0.55) });
    // Corona: gotas hacia fuera y hacia la cámara («arriba» es contra la vista; la gravedad tira a favor).
    for (let j = 0; j < IN.drops; j++) {
      const ang = Math.random() * TAU, out = lerp(0.5, 2.4, Math.random());
      this.a.copy(this.right).multiplyScalar(Math.cos(ang)).addScaledVector(this.up, Math.sin(ang));
      this.b.copy(at).addScaledVector(this.a, 0.1 + Math.random() * 0.35);
      this.a.multiplyScalar(out).addScaledVector(this.view, -lerp(2.5, 6.2, Math.random()));
      this.spray(this.b, this.a, lerp(0.04, 0.1, Math.random() ** 2), depth);
    }
    // Chorro central: una gota gorda que sube recta y vuelve a caer en el mismo sitio.
    this.events.push({
      at: t + 0.16,
      run: () => {
        this.a.copy(this.view).multiplyScalar(-7.2).addScaledVector(this.right, (Math.random() - 0.5) * 0.3);
        this.spray(at, this.a, 0.15, depth);
      },
    });
  }

  update(time, frame = 0.016) {
    if (!this.active) return;
    const { spine, camera, pieces } = this;
    const t = this.t, dt = Math.min(Math.max(t - this.last, 0), 0.1);
    this.last = t;
    const eye = this.eye.copy(camera.position);
    const view = camera.getWorldDirection(this.view);
    this.right.setFromMatrixColumn(camera.matrixWorld, 0);
    this.up.setFromMatrixColumn(camera.matrixWorld, 1);
    spine.group.updateWorldMatrix(true, false);
    if (t < IN.stop) {
      this.wake += frame;
      this.spin += frame * 0.55 * smooth((this.wake - 0.4) / 0.9);
    }
    // Lo que la pieza ya gira por su cuenta mientras flota (pieceRotation en pieceMotion.glsl): mientras espera se
    // descuenta, para que su giro sea solo el de aquí.
    const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    const own = time * spine.uniforms.uLoose.value.y * (0.12 + 0.3 * hash((this.lead / (pieces.length - 1)) * 53 + 1 + 57));

    for (let i = 0; i < pieces.length; i++) {
      const s = pieces[i], lead = i === this.lead;
      if (lead && t >= s.t0 && !s.started) {
        // La primera cae recta, por el centro de la pantalla: su sitio en la nube pasa a estar en la línea de visión,
        // más allá de la superficie. Desde ahí deriva con la nube como las demás.
        spine.rest(i, time, this.local);
        spine.group.worldToLocal(this.p.copy(eye).addScaledVector(view, IN.sink));
        spine.base[i].add(this.p).sub(this.local);
      }
      spine.rest(i, time, this.local);
      const rest = spine.group.localToWorld(this.rest.copy(this.local));
      const pos = this.p;
      let turn = 0;
      if (t < s.t0) {
        if (lead) { pos.copy(eye).addScaledVector(view, IN.hold); turn = this.spin - own; }
        else pos.copy(eye).addScaledVector(view, -1.5);   // detrás de la cámara
      } else {
        if (!s.started) {
          s.started = true;
          if (lead) s.from.copy(eye).addScaledVector(view, IN.hold);
          else {
            // Sale de detrás de la cámara, por el lado hacia el que queda su sitio: pasa rozándola, no a través.
            this.a.subVectors(rest, eye);
            this.a.addScaledVector(view, -this.a.dot(view));
            if (this.a.lengthSq() < 1e-6) this.a.copy(this.right);
            s.from.copy(eye).addScaledVector(view, -1.2).addScaledVector(this.a.normalize(), 1.7);
          }
        }
        const dir = this.a.subVectors(rest, s.from), len = dir.length();
        dir.multiplyScalar(1 / Math.max(len, 1e-6));
        const d0 = this.b.subVectors(s.from, eye).dot(view), d1 = this.b.subVectors(rest, eye).dot(view);
        // Superficie: el plano del agua o, si su sitio queda antes, justo delante de él.
        const depth = Math.min(IN.surface, d1 - 0.3);
        const air = THREE.MathUtils.clamp((depth - d0) / Math.max(dir.dot(view), 1e-3), 0, len);
        const tau = t - s.t0, ta = air / IN.speed;
        // En el aire, a velocidad constante; en el agua se frena de golpe y deriva hasta su sitio.
        const run = tau < ta ? tau * IN.speed : len - (len - air) * Math.exp(-IN.drag * (tau - ta));
        pos.copy(s.from).addScaledVector(dir, run);
        if (tau >= ta && !s.crossed) {
          s.crossed = true;
          if (air > 0 || lead) this.splash(this.b.copy(s.from).addScaledVector(dir, air), Math.max(depth, 0.5));
        }
        const q = smooth(tau / (ta + 1.3));
        // Giro extra: acaba siempre en vueltas completas, para que al soltar la pieza no dé un salto.
        if (lead) { s.turn0 ??= this.spin - own; turn = lerp(s.turn0, Math.ceil((s.turn0 + Math.PI) / TAU) * TAU, q); }
        else turn = TAU * (1 - q);
      }
      spine.group.worldToLocal(pos);
      spine.fall[i].set(pos.x - this.local.x, pos.y - this.local.y, pos.z - this.local.z, turn);
    }

    // Ondas y gotas pendientes
    for (let k = this.events.length - 1; k >= 0; k--) {
      if (this.events[k].at <= t) { this.events[k].run(); this.events.splice(k, 1); }
    }
    // Gotas: parábola con la gravedad a favor de la vista; al volver a la superficie dejan su onda.
    const g = IN.gravity * dt;
    for (let k = 0; k < this.max; k++) {
      if (this.age[k] <= 0) continue;
      const o = k * 3;
      this.vel[o] += view.x * g; this.vel[o + 1] += view.y * g; this.vel[o + 2] += view.z * g;
      this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      this.age[k] += dt;
      this.p.fromArray(this.pos, o);
      const depth = this.b.subVectors(this.p, eye).dot(view);
      const falling = this.vel[o] * view.x + this.vel[o + 1] * view.y + this.vel[o + 2] * view.z > 0;
      if (falling && depth >= this.floor[k]) {
        this.age[k] = 0;
        this.poke(this.a.copy(this.p), 0.008 + this.size[k] * 0.09, 0.03 + this.size[k] * 0.35);
      } else if (depth < 0.15) this.age[k] = 0;   // llegó a la cámara
    }
    const at = this.points.geometry.attributes;
    at.position.needsUpdate = at.aAge.needsUpdate = at.aSize.needsUpdate = true;
  }
}
