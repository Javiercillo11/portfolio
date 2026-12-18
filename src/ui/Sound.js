/* Sonido de la versión 3D: un hilo musical suave y un par de detalles. Todo se sintetiza con Web Audio, sin archivos,
   así que no pesa nada y nunca suena exactamente igual.
   - Música (music()): ambiente lento en re mayor. Acordes largos que se funden unos con otros (pad de dos osciladores
     un poco desafinados, tras un filtro que respira, como oído bajo el agua), un bajo muy suave con la fundamental y,
     de vez en cuando, una nota suelta y cristalina de la escala que rebota en un eco. Todo pasa por una reverb larga.
   - play('open' | 'close'): burbujas al abrir una tarjeta (suben) y al cerrarla (bajan).
   - foam(stir, dt): bolitas de corcho blanco que se mueven, al remover las partículas de Contacto con el ratón.
   Empieza cuando aparece el botón (Corner.ready). Los navegadores no dejan sonar nada hasta que la persona ha
   interactuado con la página (clic, tecla o toque): si aún no lo ha hecho, arranca con su primer gesto.
   level() da el volumen actual, 0…1, para dibujar los hilos del botón. */
const VOLUME = 0.8;
const MUSIC = 0.32;          // volumen de la música dentro del total
const CHORD = 9;             // s que dura cada acorde (se solapan al fundirse)
const midi = (m) => 440 * 2 ** ((m - 69) / 12);
// Re mayor, en voces cerradas y graves: Re(add9) · Si m7 · Sol maj7(9) · La(sus2→add9). Se recorren en bucle.
const CHORDS = [
  [50, 57, 62, 64, 69],
  [47, 54, 57, 62, 66],
  [43, 50, 54, 57, 62],
  [45, 52, 57, 59, 64],
];
// Notas sueltas: pentatónica de re, en el registro alto.
const BELLS = [69, 71, 74, 76, 78, 81, 83, 86];

export class Sound {
  constructor() {
    this.on = false;
    this.ctx = null;
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (this.on) this.ctx.resume();
    });
    // Desbloqueo: si el contexto nació suspendido (sin gesto previo), el primer gesto lo pone en marcha.
    const unlock = () => {
      if (this.on && this.ctx && this.ctx.state !== 'running') this.ctx.resume();
      if (this.ctx?.state === 'running') ['pointerdown', 'keydown', 'touchend'].forEach((t) => removeEventListener(t, unlock, true));
    };
    ['pointerdown', 'keydown', 'touchend'].forEach((t) => addEventListener(t, unlock, true));
  }

  get running() { return this.ctx?.state === 'running'; }

  build() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = (this.ctx = new Ctx());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    // Ruido blanco corto para los granos de corcho.
    this.white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;

    // Reverb: respuesta al impulso sintética, ruido estéreo que se apaga en 4 s.
    const len = Math.round(ctx.sampleRate * 4);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6;
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet).connect(this.master);

    // Bus de la música: seco + reverb, con un paso bajo suave por encima de todo.
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 3200;
    this.musicBus.connect(tone);
    tone.connect(this.master);
    tone.connect(this.reverb);

    // Filtro del pad, que respira muy despacio.
    this.padFilter = ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.value = 760;
    this.padFilter.Q.value = 0.4;
    this.padFilter.connect(this.musicBus);
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.035;
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain).connect(this.padFilter.frequency);
    lfo.start();

    // Eco para las notas sueltas.
    this.echo = ctx.createDelay(2);
    this.echo.delayTime.value = 0.62;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2200;
    this.echo.connect(echoTone).connect(feedback).connect(this.echo);
    echoTone.connect(this.musicBus);

    // Detalles (burbujas): sin brillo, con algo de reverb. Corcho: directo.
    this.soft = ctx.createBiquadFilter();
    this.soft.type = 'lowpass';
    this.soft.frequency.value = 2600;
    this.soft.connect(this.master);
    const softWet = ctx.createGain();
    softWet.gain.value = 0.25;
    this.soft.connect(softWet).connect(this.reverb);
    this.fx = ctx.createGain();
    this.fx.connect(this.master);
    return true;
  }

  /* —— Música —— */

  /* Una nota del pad: dos osciladores un poco desafinados que entran y salen despacio. */
  pad(m, t, dur, gain) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 3.2);
    g.gain.setValueAtTime(gain, t + dur - 0.5);
    g.gain.linearRampToValueAtTime(0, t + dur + 4);
    g.connect(this.padFilter);
    for (const [type, cents, k] of [['triangle', -6, 1], ['sawtooth', 7, 0.35]]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midi(m);
      o.detune.value = cents;
      const og = ctx.createGain();
      og.gain.value = k;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 4.1);
    }
  }

  /* Nota suelta: seno con un armónico, ataque rápido y cola larga, con eco. */
  bell(m, t, gain) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    g.connect(this.musicBus);
    g.connect(this.echo);
    [[1, 1], [2, 0.22], [3.01, 0.06]].forEach(([mult, k]) => {
      const o = ctx.createOscillator();
      o.frequency.value = midi(m) * mult;
      const og = ctx.createGain();
      og.gain.value = k;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 3.3);
    });
  }

  /* Programa el siguiente acorde (y sus notas sueltas) un poco por delante del reloj de audio. Con la pestaña oculta
     el contexto está suspendido: se espera sin acumular. */
  music() {
    clearTimeout(this.musicTimer);
    if (!this.on) return;
    if (this.running) {
      const now = this.ctx.currentTime;
      this.next = Math.max(this.next ?? now + 0.1, now + 0.1);
      const chord = CHORDS[(this.step = ((this.step ?? -1) + 1) % CHORDS.length)];
      const t = this.next;
      chord.forEach((m, k) => this.pad(m, t + k * 0.12, CHORD, k === 0 ? 0.05 : 0.032));
      this.pad(chord[0] - 12, t, CHORD, 0.05);   // bajo, una octava por debajo
      // Una o dos notas sueltas dentro del acorde, no siempre.
      const n = Math.random() < 0.25 ? 0 : 1 + (Math.random() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const m = BELLS[Math.floor(Math.random() * BELLS.length)];
        this.bell(m, t + 1.5 + Math.random() * (CHORD - 3), 0.035 + Math.random() * 0.02);
      }
      this.next = t + CHORD;
    }
    // Se vuelve un par de segundos antes de que acabe el acorde programado.
    const wait = this.running ? Math.max((this.next - this.ctx.currentTime - 2) * 1000, 200) : 500;
    this.musicTimer = setTimeout(() => this.music(), wait);
  }

  /* —— Detalles —— */

  /* Tono corto que se desliza de f0 a f1: burbujas. */
  blip(f0, f1, dur, gain, delay = 0, out = this.soft) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.6);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur * 1.7);
  }

  /* Ráfaga de ruido filtrado: los granos de corcho. */
  burst({ freq, q = 1, dur, gain, attack = 0.004, delay = 0, out = this.fx }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 0.8);
    src.stop(t + dur + 0.02);
  }

  /* Grupo de burbujas que suben (dir 1) o bajan (dir −1). */
  bubbles(n, dir, gain) {
    for (let i = 0; i < n; i++) {
      const f = 340 + Math.random() * 480 + i * 60 * dir;
      const k = dir > 0 ? 2.3 : 0.55;
      this.blip(f, f * k, 0.05 + Math.random() * 0.05, gain * (0.7 + Math.random() * 0.5), i * (0.05 + Math.random() * 0.07));
    }
  }

  async enable() {
    if (!this.ctx && !this.build()) return;
    this.on = true;
    try { await this.ctx.resume(); } catch { /* sin gesto aún: lo arranca unlock() */ }
    const t = this.ctx.currentTime;
    for (const [param, to, secs] of [[this.master.gain, VOLUME, 1.2], [this.musicBus.gain, MUSIC, 5]]) {
      param.cancelScheduledValues(t);
      param.setValueAtTime(param.value, t);
      param.linearRampToValueAtTime(to, t + secs);
    }
    clearTimeout(this.offTimer);
    this.music();
  }

  disable() {
    this.on = false;
    clearTimeout(this.musicTimer);
    if (!this.ctx) return;
    const g = this.master.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + 0.8);
    clearTimeout(this.offTimer);
    // Al suspender, lo ya programado se queda congelado: al volver, music() sigue desde el reloj actual.
    this.offTimer = setTimeout(() => { if (!this.on) { this.ctx.suspend(); this.next = null; } }, 900);
  }

  toggle() { return this.on ? (this.disable(), false) : (this.enable(), true); }

  play(kind) {
    if (!this.on || !this.running) return;
    if (kind === 'open') this.bubbles(3, 1, 0.06);
    else if (kind === 'close') this.bubbles(2, -1, 0.05);
  }

  /* Corcho blanco: granos secos y agudos, muy cortos, tantos más cuanto más se remueve; de vez en cuando un chirrido
     (bolitas que rozan entre sí). Se llama en cada fotograma con stir 0…1. */
  foam(stir, dt) {
    if (!this.on || !this.running || stir < 0.02) return;
    const rate = 6 + stir * 70;   // granos por segundo
    let n = rate * dt;
    while (n > 0) {
      if (n < 1 && Math.random() > n) break;
      n -= 1;
      const delay = Math.random() * dt;
      this.burst({
        freq: 2400 + Math.random() * 5200, q: 5 + Math.random() * 6, dur: 0.008 + Math.random() * 0.018,
        gain: (0.015 + Math.random() * 0.025) * (0.4 + stir), attack: 0.001, delay,
      });
      if (Math.random() < 0.06) {
        const f = 1700 + Math.random() * 1500;
        this.blip(f, f * (0.85 + Math.random() * 0.3), 0.02 + Math.random() * 0.02, 0.012 * (0.5 + stir), delay, this.fx);
      }
    }
  }

  /* Volumen eficaz de lo que suena ahora, aproximado a 0…1. */
  level() {
    if (!this.running) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const v of this.samples) sum += v * v;
    return Math.min(Math.sqrt(sum / this.samples.length) * 6, 1);
  }
}
