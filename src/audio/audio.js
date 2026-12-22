// Sonido sintetizado con WebAudio. Se puede jugar sin sonido: todo es opcional.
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
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
      // buffer de ruido
      const len = this.ctx.sampleRate * 1.2;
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
    if (this.master) this.master.gain.value = on ? 0.32 : 0;
    if (!on) this.stopEngine();
  }

  startEngine() {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx || this.engine) return;
    const ctx = this.ctx;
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
    const nz = ctx.createBufferSource();
    nz.buffer = this.noiseBuf;
    nz.loop = true;
    const nzFilt = ctx.createBiquadFilter();
    nzFilt.type = 'bandpass';
    nzFilt.frequency.value = 300;
    const nzGain = ctx.createGain();
    nzGain.gain.value = 0;
    osc.connect(filt);
    osc2.connect(filt);
    filt.connect(g);
    g.connect(this.master);
    nz.connect(nzFilt);
    nzFilt.connect(nzGain);
    nzGain.connect(this.master);
    osc.start();
    osc2.start();
    nz.start();
    this.engine = { osc, osc2, filt, g, nz, nzFilt, nzGain };
  }

  stopEngine() {
    const e = this.engine;
    if (!e) return;
    this.engine = null;
    try {
      e.osc.stop();
      e.osc2.stop();
      e.nz.stop();
      e.g.disconnect();
      e.nzGain.disconnect();
    } catch {
      /* ignorar */
    }
  }

  updateEngine(throttle, ab, speedNorm) {
    const e = this.engine;
    if (!e || !this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 58 + throttle * 55 + (ab ? 46 : 0) + speedNorm * 26;
    e.osc.frequency.setTargetAtTime(f, t, 0.12);
    e.osc2.frequency.setTargetAtTime(f * 2.02, t, 0.12);
    e.filt.frequency.setTargetAtTime(360 + throttle * 420 + (ab ? 700 : 0), t, 0.15);
    e.g.gain.setTargetAtTime(0.1 + throttle * 0.1 + (ab ? 0.12 : 0), t, 0.15);
    e.nzGain.gain.setTargetAtTime(0.015 + (ab ? 0.09 : 0) + throttle * 0.02, t, 0.15);
    e.nzFilt.frequency.setTargetAtTime(280 + (ab ? 600 : 0), t, 0.15);
  }

  _noise(dur, freq, q, gain, type = 'bandpass') {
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
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
    src.stop(t + dur + 0.05);
  }

  _tone(freq, dur, gain, type = 'sine', slideTo = null) {
    if (!this.enabled) return;
    this.ensure();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start();
    o.stop(t + dur + 0.05);
  }

  gun() {
    this._noise(0.07, 1400, 0.9, 0.22, 'highpass');
    this._tone(130, 0.05, 0.08, 'square', 70);
  }

  missile() {
    this._noise(1.1, 900, 0.7, 0.3);
    this._tone(220, 0.8, 0.08, 'sawtooth', 80);
  }

  explosion(scale = 1) {
    this._noise(0.9 * Math.min(1.4, scale), 160, 0.6, 0.55, 'lowpass');
    this._tone(70, 0.5, 0.3, 'sine', 32);
  }

  hit() {
    this._noise(0.12, 2200, 2, 0.16, 'bandpass');
  }

  lockTick() {
    this._tone(980, 0.06, 0.07, 'square');
  }

  lockOn() {
    this._tone(1320, 0.16, 0.1, 'square');
    this._tone(1760, 0.22, 0.08, 'square');
  }

  warning() {
    this._tone(620, 0.16, 0.12, 'square');
  }

  uiClick() {
    this._tone(720, 0.05, 0.06, 'triangle');
  }

  gate() {
    this._tone(880, 0.12, 0.09, 'triangle');
    this._tone(1320, 0.2, 0.08, 'triangle');
  }
}
