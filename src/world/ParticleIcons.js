import * as THREE from 'three';

/* Iconos hechos de partículas (Contacto y Skills): cada uno es un volumen (cara frontal y canto) muestreado
   de su silueta. Al cambiar de icono las partículas se deshacen en un remolino y forman el siguiente. */
export const RES = 200;        // lado del lienzo donde se dibuja cada silueta
const DEPTH = 0.075;    // medio grosor del volumen
const LINKEDIN = 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z';
const GITHUB = 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C2.422 18.07 1.633 17.7 1.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12';

/* Dibuja la silueta en un lienzo y devuelve su máscara (1 dentro, 0 fuera). */
export function mask(icon) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = RES;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const k = (RES / 24) * 0.94;
  ctx.translate(RES / 2, RES / 2);
  ctx.scale(k, k);
  ctx.translate(-12, -12);
  ctx.fillStyle = '#fff';
  if (icon === 'cv') {
    // Hoja con la esquina doblada y «CV» recortado en ella.
    ctx.beginPath();
    ctx.moveTo(4.2, 1.4); ctx.lineTo(14.6, 1.4); ctx.lineTo(19.8, 6.6); ctx.lineTo(19.8, 22.6); ctx.lineTo(4.2, 22.6);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.moveTo(14.6, 1.4); ctx.lineTo(14.6, 6.6); ctx.lineTo(19.8, 6.6);
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.font = '600 7.6px "Martian Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CV', 12, 15.4);
  } else if (icon === 'mail') {
    // Sobre: cuerpo relleno y la solapa recortada como un surco.
    ctx.beginPath();
    ctx.roundRect(0.6, 3.6, 22.8, 16.8, 2.4);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2.6, 6.2);
    ctx.lineTo(10.9, 12.6);
    ctx.quadraticCurveTo(12, 13.4, 13.1, 12.6);
    ctx.lineTo(21.4, 6.2);
    ctx.stroke();
  } else if (icon.text) {
    ctx.font = '400 11.5px "Martian Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon.text, 12, 12.6);
  } else if (icon.stroke) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.3;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(icon.d));
  } else {
    ctx.fill(new Path2D(icon.d), icon.evenodd ? 'evenodd' : 'nonzero');
  }
  const data = ctx.getImageData(0, 0, RES, RES).data;
  const m = new Uint8Array(RES * RES);
  for (let i = 0; i < m.length; i++) m[i] = data[i * 4 + 3] > 128 ? 1 : 0;
  return m;
}

/* Reparte n partículas por la superficie del volumen: cara frontal, canto y algo de cara trasera. */
function sample(m, n, height) {
  const at = (x, y) => (x < 0 || y < 0 || x >= RES || y >= RES ? 0 : m[y * RES + x]);
  const inside = [];
  const edge = [];
  for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
    if (!m[y * RES + x]) continue;
    inside.push(x, y);
    if (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1)) edge.push(x, y);
  }
  const pos = new Float32Array(n * 3);
  const nrm = new Float32Array(n * 3);
  const unit = height / RES;
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    const wall = r > 0.6 && r < 0.92;
    const list = wall ? edge : inside;
    const j = Math.floor(Math.random() * (list.length / 2)) * 2;
    const x = list[j];
    const y = list[j + 1];
    let nx = 0, ny = 0, nz = r <= 0.6 ? 1 : -1;
    let z = nz * DEPTH;
    if (wall) {
      // Normal del canto: hacia donde la silueta se vacía.
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!at(x + dx, y + dy)) { nx += dx; ny -= dy; }
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l; nz = 0;
      z = (Math.random() * 2 - 1) * DEPTH;
    }
    pos.set([(x + Math.random() - RES / 2) * unit, -(y + Math.random() - RES / 2) * unit, z + (Math.random() - 0.5) * 0.006], i * 3);
    nrm.set([nx, ny, nz], i * 3);
  }
  return { pos, nrm };
}

const vert = /* glsl */ `
uniform float uScale, uSize, uShow, uRot;
attribute vec4 aState;   // posición simulada y «calor» (0 en reposo, 1 recién agitada)
attribute vec3 aN;
attribute vec4 aSeed;
varying float vShade;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main() {
  vec3 pos = aState.xyz;
  float heat = aState.w;
  vec3 nrm = aN;
  pos.xz = rot(uRot) * pos.xz; nrm.xz = rot(uRot) * nrm.xz;
  float lambert = max(dot(nrm, normalize(vec3(-0.45, 0.6, 0.66))), 0.0);
  // Brillo desigual de una partícula a otra; las agitadas se encienden como espuma.
  vShade = 0.06 + lambert * (0.25 + 0.75 * aSeed.y * aSeed.y) * (1.0 - 0.5 * heat) + heat * (0.25 + 1.0 * aSeed.z);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float vis = step(aSeed.w, uShow * 1.05);
  gl_PointSize = uSize * (0.7 + 0.6 * aSeed.x) * (1.0 + 0.35 * heat) * uScale / -mv.z * vis;
  if (vis < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const frag = /* glsl */ `
uniform vec3 uDark, uBright;
varying float vShade;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  // Cada punto se sombrea como una esferita.
  gl_FragColor = vec4(mix(uDark, uBright, clamp(vShade, 0.0, 1.6)) * (0.5 + 0.5 * sqrt(1.0 - r2 * 4.0)), 1.0);
}`;

const REACH = 0.19;   // radio de influencia del ratón, en unidades de la tarjeta

/* En el mismo orden que los enlaces de la sección Contacto del documento. */
export const contactIcons = [{ d: LINKEDIN, evenodd: true }, { d: GITHUB, evenodd: true }, 'mail', 'cv'];

export class ParticleIcons {
  /* icons: 'mail', { d } (relleno), { d, stroke } (línea) o { text }. height: alto en unidades de la tarjeta. */
  constructor(card, quality, icons, { height = 0.6, count = 22000, y = 0, dark = [0.004, 0.04, 0.026], bright = [0.42, 0.95, 0.7] } = {}) {
    this.card = card;
    const n = quality.low ? Math.round(count * 0.42) : count;
    this.n = n;
    this.icons = icons;
    this.height = height;
    this.shapes = [];
    this.shape(0);
    this.current = 0;
    // Simulación en CPU: cada partícula tiene posición, velocidad, calor y la figura a la que pertenece.
    this.state = new Float32Array(n * 4);
    this.vel = new Float32Array(n * 3);
    this.owner = new Uint8Array(n);
    this.normals = new Float32Array(this.shapes[0].nrm);
    this.seed = new Float32Array(n * 4);
    for (let i = 0; i < this.seed.length; i++) this.seed[i] = Math.random();
    for (let i = 0; i < n; i++) this.state.set(this.shapes[0].pos.subarray(i * 3, i * 3 + 3), i * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.shapes[0].pos, 3));
    this.aState = new THREE.BufferAttribute(this.state, 4).setUsage(THREE.DynamicDrawUsage);
    this.aN = new THREE.BufferAttribute(this.normals, 3);
    geo.setAttribute('aState', this.aState);
    geo.setAttribute('aN', this.aN);
    geo.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 4));
    this.uniforms = {
      uScale: { value: 1 }, uSize: { value: 0.0105 }, uShow: { value: 0 }, uRot: { value: 0 },
      uDark: { value: new THREE.Color(...dark) }, uBright: { value: new THREE.Color(...bright) },
    };
    this.points = new THREE.Points(geo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms }));
    this.points.frustumCulled = false;
    this.points.position.set(0, y, 0.26);   // por delante del vidrio
    this.points.visible = false;
    card.group.add(this.points);
    this.morph = 9;        // segundos desde el último cambio de icono
    this.dir = 0;
    this.last = 0;
    this.wasOn = false;
    this.stir = 0;         // 0…1: cuánto está removiendo el ratón las partículas (para el sonido)
    this.mouse = new THREE.Vector3(9, 9, 0);
    this.prev = new THREE.Vector3(9, 9, 0);
    this.raycaster = new THREE.Raycaster();
    this.inverse = new THREE.Matrix4();
    this.ray = new THREE.Ray();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  }

  resize(pointScale) { this.uniforms.uScale.value = pointScale; }

  /* Las figuras se muestrean la primera vez que hacen falta. */
  shape(i) { return (this.shapes[i] ??= sample(mask(this.icons[i]), this.n, this.height)); }

  /* Pasa al icono i; dir: −1 anterior, 1 siguiente, 0 sin animación. Las partículas cambian de
     figura una a una (ver update), así el relevo recorre la nube. */
  show(i, dir, instant) {
    this.shape(i);
    this.current = i;
    this.dir = dir;
    this.morph = !dir || instant ? 9 : 0;
    if (!dir || instant) this.snap();
  }

  /* Coloca todas las partículas en su sitio, sin animación. */
  snap() {
    const { pos, nrm } = this.shapes[this.current];
    for (let i = 0; i < this.n; i++) {
      this.state.set(pos.subarray(i * 3, i * 3 + 3), i * 4);
      this.state[i * 4 + 3] = 0;
    }
    this.vel.fill(0);
    this.owner.fill(this.current);
    this.normals.set(nrm);
    this.aN.needsUpdate = true;
  }

  /* Al abrir, la figura se condensa desde una nube dispersa. */
  scatter() {
    this.snap();
    for (let i = 0; i < this.n; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.25 + Math.random() * 0.55;
      this.state.set([Math.cos(a) * r, Math.sin(a) * r * 0.7, (Math.random() - 0.5) * 0.5, 1], i * 4);
    }
  }

  update(time, store, pointer, camera) {
    const on = store.detailIndex === this.card.index && store.detail > 0.55;
    this.points.visible = on;
    const dt = Math.min(time - this.last, 0.05);
    this.last = time;
    if (!on) { this.wasOn = false; this.stir = 0; return; }
    const u = this.uniforms;
    u.uShow.value = THREE.MathUtils.smoothstep(store.detail, 0.62, 1);
    if (store.reducedMotion) {
      if (!this.wasOn || this.morph < 9) { this.snap(); this.morph = 9; }
      this.wasOn = true;
      u.uRot.value = 0;
      this.aState.needsUpdate = true;
      return;
    }
    if (!this.wasOn) { this.scatter(); this.prev.set(9, 9, 0); }
    this.wasOn = true;
    // Vaivén lento, más lo que tire el ratón: el icono nunca llega a verse de canto.
    this.lean = THREE.MathUtils.damp(this.lean ?? 0, pointer.x * 0.4, 3, dt);
    const rot = Math.sin(time * 0.45) * 0.42 + this.lean;
    u.uRot.value = rot;

    // Ratón sobre el plano del icono, en sus coordenadas, y su velocidad.
    this.points.updateWorldMatrix(true, false);
    this.raycaster.setFromCamera(pointer, camera);
    this.ray.copy(this.raycaster.ray).applyMatrix4(this.inverse.copy(this.points.matrixWorld).invert());
    const hit = this.ray.intersectPlane(this.plane, this.mouse);
    const mx = hit ? this.mouse.x : 9, my = hit ? this.mouse.y : 9;
    let mvx = 0, mvy = 0;
    if (hit && this.prev.x < 8 && dt > 0) { mvx = (mx - this.prev.x) / dt; mvy = (my - this.prev.y) / dt; }
    this.prev.set(mx, my, 0);
    const speed = Math.min(Math.hypot(mvx, mvy), 6);
    if (speed >= 6) { const k = 6 / Math.hypot(mvx, mvy); mvx *= k; mvy *= k; }

    this.morph += dt;
    const morphing = this.morph < 1.2;
    const target = this.shapes[this.current];
    const { state, vel, seed, owner, shapes } = this;
    const c = Math.cos(rot), s = Math.sin(rot);
    const R2 = REACH * REACH;
    const damp = Math.exp(-dt * 4.2);
    let normalsDirty = false;
    let stirred = 0;
    for (let i = 0; i < this.n; i++) {
      const i3 = i * 3, i4 = i * 4;
      let x = state[i4], y = state[i4 + 1], z = state[i4 + 2], heat = state[i4 + 3];
      let vx = vel[i3], vy = vel[i3 + 1], vz = vel[i3 + 2];
      const sa = seed[i4], sb = seed[i4 + 1], sc = seed[i4 + 2];
      // Relevo: llegado su turno, la partícula salta al icono nuevo con un empujón en remolino.
      if (morphing && owner[i] !== this.current && this.morph > sa * 0.55) {
        owner[i] = this.current;
        heat = 1;
        vx += -z * 5 * this.dir + (sb - 0.5) * 1.6;
        vz += x * 5 * this.dir + (sc - 0.5) * 1.6;
        vy += (sa - 0.35) * 1.4;
        this.normals.set(target.nrm.subarray(i3, i3 + 3), i3);
        normalsDirty = true;
      }
      const t = shapes[owner[i]].pos;
      let ax = 0, ay = 0, az = 0;
      // El ratón empuja y arrastra lo que tiene cerca (en el espacio ya girado de la tarjeta).
      const rx = c * x + s * z;
      const dx = rx - mx, dy = y - my, d2 = dx * dx + dy * dy;
      if (d2 < R2) {
        let f = 1 - d2 / R2;
        f *= f;
        const inv = 1 / Math.sqrt(d2 + 1e-5);
        const push = 2.2 + speed * 1.6;
        const fx = dx * inv * f * push + mvx * f * 4.5;
        ay += dy * inv * f * push + mvy * f * 4.5;
        const fz = (sb - 0.5) * f * (2 + speed * 2.5);
        ax += c * fx - s * fz;
        az += s * fx + c * fz;
        heat = Math.max(heat, Math.min(1, f * (0.35 + speed * 0.5)));
        stirred += f * speed;
      }
      if (heat > 0.01) {
        // Agitada: deriva en una corriente turbulenta antes de volver.
        const qx = x * 5 + sb * 6.283, qy = y * 5 + sc * 6.283, qz = z * 5 + sa * 6.283;
        ax += (Math.sin(qy * 1.7 + time * 2.1) + Math.sin(qz * 2.3 - time * 1.7)) * 1.3 * heat;
        ay += (Math.sin(qz * 1.9 + time * 1.9) + Math.sin(qx * 2.1 + time * 1.3) + 0.5) * 1.3 * heat;
        az += (Math.sin(qx * 1.5 - time * 2.3) + Math.sin(qy * 2.7 + time * 1.5)) * 1.3 * heat;
        heat = Math.max(0, heat - dt * (0.55 + 0.5 * sa));
      }
      // Muelle hacia su sitio: flojo mientras está caliente, firme al enfriarse.
      const cool = 1 - heat;
      const k = 1.5 + 38 * cool * cool;
      ax += (t[i3] - x) * k; ay += (t[i3 + 1] - y) * k; az += (t[i3 + 2] - z) * k;
      vx = (vx + ax * dt) * damp; vy = (vy + ay * dt) * damp; vz = (vz + az * dt) * damp;
      state[i4] = x + vx * dt; state[i4 + 1] = y + vy * dt; state[i4 + 2] = z + vz * dt; state[i4 + 3] = heat;
      vel[i3] = vx; vel[i3 + 1] = vy; vel[i3 + 2] = vz;
    }
    this.aState.needsUpdate = true;
    if (normalsDirty) this.aN.needsUpdate = true;
    // Removido: partículas tocadas por su velocidad, en proporción a la nube; sube rápido y se apaga algo más lento.
    const raw = Math.min(stirred / (this.n * 0.012), 1);
    this.stir = THREE.MathUtils.damp(this.stir, raw, raw > this.stir ? 18 : 7, dt);
  }
}
