// Sonido sintetizado con WebAudio. Se puede jugar sin sonido: todo es opcional.
// Motor con turbina + ruido de viento, cañón, misiles, explosiones y avisos.
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.started = false;
    this.engine = null;
    this.noiseBuf = null;
  }

  ensure() {
    if (this.ctx || !this.enabled) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterGain ?? 0.3;
      // compresor suave para que nada sature
      try {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.comp = comp;
      } catch {
        this.master.connect(this.ctx.destination);
      }
      // buffer de ruido
      const len = this.ctx.sampleRate * 1.4;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch {
      this.ctx = null;
    }
  }

  resume() {
    if (!this.enabled) return;
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setEnabled(on) {
    this.enabled = on;
    this.masterGain = on ? 0.3 : 0;
    if (this.master) this.master.gain.value = this.masterGain;
    if (!on) {
      this.stopEngine();
      // silencio total: se suspende el contexto para que no quede nada sonando
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }
  }

  startEngine() {
    if (!this.enabled) return;
    this.ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (!this.ctx || this.engine) return;
    const ctx = this.ctx;
    // turbina: diente de sierra + triángulo
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 70;
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 140;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 420;
    filt.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = 0.0;
    // zumbido grave del reactor
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 46;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.0;
    // ruido de escape / postquemador
    const nz = ctx.createBufferSource();
    nz.buffer = this.noiseBuf;
    nz.loop = true;
    const nzFilt = ctx.createBiquadFilter();
    nzFilt.type = 'bandpass';
    nzFilt.frequency.value = 300;
    nzFilt.Q.value = 0.7;
    const nzGain = ctx.createGain();
    nzGain.gain.value = 0.0;
    // viento: otro ruido, más agudo, según velocidad
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuf;
    wind.loop = true;
    const windFilt = ctx.createBiquadFilter();
    windFilt.type = 'lowpass';
    windFilt.frequency.value = 900;
    windFilt.Q.value = 0.4;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    sub.connect(subGain);
    subGain.connect(this.master);
    nz.connect(nzFilt);
    nzFilt.connect(nzGain);
    nzGain.connect(this.master);
    wind.connect(windFilt);
    windFilt.connect(windGain);
    windGain.connect(this.master);
    osc.start();
    osc2.start();
    sub.start();
    nz.start();
    wind.start();
    this.engine = { osc, osc2, filt, g, sub, subGain, nz, nzFilt, nzGain, wind, windFilt, windGain };
  }

  stopEngine() {
    const e = this.engine;
    if (!e) return;
    this.engine = null;
    try {
      e.osc.stop();
      e.osc2.stop();
      e.sub.stop();
      e.nz.stop();
      e.wind.stop();
      e.g.disconnect();
      e.subGain.disconnect();
      e.nzGain.disconnect();
      e.windGain.disconnect();
    } catch {
      /* ignorar */
    }
  }

  updateEngine(throttle, ab, speedNorm) {
    const e = this.engine;
    if (!e || !this.ctx) return;
    // Golpe de encendido al pasar de empuje militar a postquemador.
    if (ab && !e.wasAb) this.abKick();
    e.wasAb = ab;
    const t = this.ctx.currentTime;
    const f = 58 + throttle * 55 + (ab ? 62 : 0) + speedNorm * 26;
    e.osc.frequency.setTargetAtTime(f, t, 0.12);
    e.osc2.frequency.setTargetAtTime(f * 2.02, t, 0.12);
    e.sub.frequency.setTargetAtTime(38 + throttle * 26 + (ab ? 18 : 0), t, 0.15);
    e.filt.frequency.setTargetAtTime(360 + throttle * 420 + (ab ? 700 : 0), t, 0.15);
    // equilibrio: motor presente en crucero, viento que crece sin taparlo y postquemador con cuerpo
    e.g.gain.setTargetAtTime(0.085 + throttle * 0.085 + (ab ? 0.15 : 0), t, 0.12);
    e.subGain.gain.setTargetAtTime(0.045 + throttle * 0.06 + (ab ? 0.145 : 0), t, 0.15);
    e.nzGain.gain.setTargetAtTime(0.012 + (ab ? 0.16 : 0) + throttle * 0.018, t, 0.12);
    e.nzFilt.frequency.setTargetAtTime(280 + (ab ? 980 : 0), t, 0.12);
    // viento: sube con la velocidad (más audible a alta velocidad, con más brillo)
    const sp = Math.max(0, Math.min(1.25, speedNorm));
    e.windGain.gain.setTargetAtTime(0.01 + sp * sp * 0.1 + (ab ? 0.02 : 0), t, 0.2);
    e.windFilt.frequency.setTargetAtTime(420 + sp * 2100 + (ab ? 500 : 0), t, 0.2);
  }

  _noise(dur, freq, q, gain, type = 'bandpass', sweepTo = null, delay = 0) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx || !this.ctx.createBufferSource) return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (sweepTo) {
      f.frequency.setValueAtTime(freq, t);
      f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    }
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  _tone(freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    const t = ctx.currentTime + delay;
    o.frequency.setValueAtTime(freq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.06);
  }

  /** Golpe seco de encendido del postquemador (se llama solo al pasar de apagado a encendido). */
  abKick() {
    this._noise(0.32, 180, 0.7, 0.34, 'lowpass', 900);
    this._noise(0.16, 1800, 0.8, 0.16, 'bandpass', 3200);
    this._tone(92, 0.26, 0.2, 'sawtooth', 150);
  }

  /** Golpe de viento y chorro de vapor al salir de la catapulta. */
  whoosh() {
    this._noise(0.95, 420, 0.6, 0.26, 'bandpass', 1500);
    this._noise(0.6, 5200, 0.9, 0.1, 'highpass');
  }

  gun() {
    this._noise(0.06, 1900, 0.8, 0.15, 'highpass');
    this._noise(0.09, 340, 1.1, 0.13, 'bandpass');
    this._tone(150, 0.05, 0.075, 'square', 68);
  }

  missile() {
    this._noise(1.3, 500, 0.6, 0.26, 'bandpass', 2200);
    this._tone(240, 0.9, 0.08, 'sawtooth', 74);
    this._noise(0.18, 120, 0.7, 0.2, 'lowpass');
    // Paso del misil: silbido que se acerca y se va alejando (efecto Doppler barato, sin bucles nuevos).
    this.missilePass(0.55);
  }

  /** Silbido de paso de un misil cerca del jugador, con retardo opcional en segundos. */
  missilePass(delay = 0) {
    this._noise(0.55, 2600, 2.2, 0.11, 'bandpass', 700, delay);
    this._noise(0.35, 900, 1.4, 0.06, 'bandpass', 320, delay + 0.45);
  }

  explosion(scale = 1, delay = 0) {
    const d = Math.min(1.6, scale);
    // Explosiones pequeñas/lejanas (bots y remotos): llegan más tarde y más apagadas, como a distancia.
    const far = scale <= 0.95;
    const t0 = delay + (far ? 0.32 : 0);
    const g = far ? 0.55 : 1;
    this._noise(1.1 * d, far ? 150 : 220, 0.5, 0.62 * g, 'lowpass', 55, t0);
    this._noise(0.25, far ? 900 : 1600, 0.6, 0.28 * g, 'bandpass', null, t0);
    this._tone(78, 0.6, 0.36 * g, 'sine', 28, t0);
    this._tone(44, 0.9, 0.22 * g, 'triangle', 22, t0 + 0.02);
  }

  hit() {
    this._noise(0.11, 2400, 2, 0.15, 'bandpass');
    this._tone(190, 0.08, 0.08, 'square', 90);
  }

  lockTick() {
    this._tone(980, 0.05, 0.06, 'square');
  }

  lockOn() {
    this._tone(1320, 0.14, 0.09, 'square');
    this._tone(1760, 0.2, 0.08, 'square', null, 0.13);
  }

  warning() {
    this._tone(640, 0.1, 0.11, 'square');
    this._tone(640, 0.1, 0.11, 'square', null, 0.14);
  }

  uiClick() {
    this._tone(720, 0.05, 0.06, 'triangle');
    this._tone(1080, 0.04, 0.03, 'triangle', null, 0.03);
  }

  gate() {
    this._tone(880, 0.12, 0.09, 'triangle');
    this._tone(1320, 0.2, 0.08, 'triangle', null, 0.1);
  }
}
