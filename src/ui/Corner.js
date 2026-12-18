import { Sound } from './Sound.js';

/* Botón del sonido, arriba a la derecha (index.html, .hud-corner): «SONIDO ≈ ON».
   El sonido está activo por defecto (salvo que se haya apagado en una visita anterior: se recuerda) y empieza a sonar
   cuando aparece el botón, al acabar la portada (ready()); antes, nada. Activo, varios hilos se trenzan y ondulan,
   con más amplitud cuanto más suena; en silencio se juntan en uno solo, plano. Debajo, en un lienzo pequeño (.snd-rain),
   caen partículas de luz como las que entran por la superficie: más densas en el centro, titilan, y se avivan
   cuando el sonido sube. En silencio dejan de nacer y las que quedan se apagan. */
const W = 48;
const MID = 9;
const RAIN = { n: 64, h: 40, color: '150, 240, 222' };
const THREADS = [
  { ph: 0, f: 0.3, a: 1 },
  { ph: 2.1, f: 0.27, a: 0.85 },
  { ph: 4.2, f: 0.33, a: 0.7 },
  { ph: 1.1, f: 0.22, a: 0.55 },
];

export class Corner {
  constructor() {
    this.el = document.getElementById('hud-corner');
    this.btn = document.getElementById('hud-sound');
    this.stateEl = document.getElementById('hud-sound-state');
    this.paths = [...this.btn.querySelectorAll('path')];
    this.sound = new Sound();
    this.amp = 0;
    this.phase = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.rain = document.createElement('canvas');
    this.rain.className = 'snd-rain';
    this.rain.setAttribute('aria-hidden', 'true');
    this.btn.append(this.rain);
    this.rctx = this.rain.getContext('2d');
    this.drops = Array.from({ length: RAIN.n }, () => this.spawn(true));
    this.glow = 0;
    this.level = 0;
    let off = false;
    try { off = localStorage.getItem('sound') === 'off'; } catch { /* sin almacenamiento */ }
    this.wanted = !off;
    this.btn.addEventListener('click', () => {
      const on = this.sound.toggle();
      try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch { /* sin almacenamiento */ }
      this.sync();
    });
    this.sync();
  }

  ready() {
    this.el.classList.remove('is-intro');
    if (this.wanted) this.sound.enable();
    this.sync();
    this.sizeRain();
    addEventListener('resize', () => this.sizeRain());
    this.wake();
  }

  sizeRain() {
    const r = this.rain.getBoundingClientRect();
    const pr = Math.min(devicePixelRatio || 1, 2);
    this.rain.width = Math.max(1, Math.round(r.width * pr));
    this.rain.height = Math.max(1, Math.round(r.height * pr));
    this.rw = r.width;
    this.rctx.setTransform(pr, 0, 0, pr, 0, 0);
  }

  /* Una partícula: x en 0…1 (más cerca del centro), cae despacio y titila. fresh: repartida por toda la altura. */
  spawn(fresh = false) {
    const g = (Math.random() + Math.random() + Math.random()) / 3;   // campana: más en el centro
    return {
      x: g, y: fresh ? Math.random() * RAIN.h : -2 - Math.random() * 6,
      v: 4 + Math.random() * 10, len: 2 + Math.random() * 7, a: 0.35 + Math.random() * 0.65,
      tw: Math.random() * 6.28, tws: 2 + Math.random() * 5,
    };
  }

  drawRain(dt) {
    const ctx = this.rctx;
    const w = this.rw ?? 0;
    if (!w) return;
    ctx.clearRect(0, 0, w, RAIN.h);
    if (this.glow < 0.01) return;
    ctx.globalCompositeOperation = 'lighter';
    const boost = 1.5 + 1.2 * this.level;
    for (const d of this.drops) {
      d.y += d.v * dt * (0.7 + this.level);
      d.tw += d.tws * dt;
      if (d.y - d.len > RAIN.h) {
        if (this.sound.on) Object.assign(d, this.spawn());
        else continue;
      }
      const edge = Math.sqrt(1 - Math.abs(d.x - 0.5) * 2);   // se apaga hacia los lados
      const fall = (1 - Math.min(Math.max(d.y / RAIN.h, 0), 1)) ** 0.7;   // y al alejarse del botón
      const flick = 0.55 + 0.45 * Math.sin(d.tw);
      const a = d.a * edge * fall * flick * this.glow * boost;
      if (a < 0.01) continue;
      const x = Math.round(d.x * w) + 0.5;
      const grad = ctx.createLinearGradient(0, d.y - d.len, 0, d.y);
      grad.addColorStop(0, `rgba(${RAIN.color}, 0)`);
      grad.addColorStop(1, `rgba(${RAIN.color}, ${Math.min(a, 1).toFixed(3)})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, d.y - d.len);
      ctx.lineTo(x, d.y);
      ctx.stroke();
    }
  }

  sync() {
    // Antes de ready() el botón no se ve: enseña lo que va a pasar al aparecer.
    const on = this.sound.on || (this.wanted && !this.sound.ctx);
    this.btn.setAttribute('aria-pressed', String(on));
    this.stateEl.textContent = on ? 'On' : 'Off';
    this.wake();
  }

  play(kind) { this.sound.play(kind); }
  foam(stir, dt) { this.sound.foam(stir, dt); }

  wake() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((now) => this.tick(now));
  }

  tick(now) {
    this.raf = 0;
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    // Activo pero aún sin sonar (el navegador espera un gesto): hilos algo separados, sin llegar a la onda plena.
    this.level = this.sound.running ? this.sound.level() : 0;
    const target = !this.sound.on ? 0 : this.sound.running ? 0.6 + 0.4 * this.level : 0.3;
    this.amp += (target - this.amp) * (1 - Math.exp(-dt * 5));
    this.glow += ((this.sound.on ? 1 : 0) - this.glow) * (1 - Math.exp(-dt * 2.5));
    if (!this.calm) this.phase += dt * 3.2;
    this.draw();
    // Con movimiento reducido las partículas no caen: se dibujan quietas.
    this.drawRain(this.calm ? 0 : dt);
    if (this.sound.on || this.amp > 0.01 || this.glow > 0.01) this.wake();
    else { this.amp = 0; this.glow = 0; this.draw(); this.drawRain(0); }
  }

  draw() {
    const A = 5.2 * this.amp;
    this.paths.forEach((p, k) => {
      const th = THREADS[k];
      let d = `M2 ${MID}`;
      for (let x = 2; x <= W - 2; x += 1.5) {
        const env = Math.sin((Math.PI * (x - 2)) / (W - 4));   // los extremos se juntan, como un cordón trenzado
        const y = MID + A * th.a * env * Math.sin(x * th.f - this.phase * (1 + k * 0.15) + th.ph);
        d += `L${x.toFixed(1)} ${y.toFixed(2)}`;
      }
      p.setAttribute('d', d);
    });
  }
}
