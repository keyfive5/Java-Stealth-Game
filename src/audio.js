// Everything you hear is synthesised at runtime with the Web Audio API -
// there is not a single audio file in this repo.

const NOTE = (semitone) => 440 * Math.pow(2, (semitone - 9) / 12);

export class Audio {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.musicVol = 0.5;
    this.sfxVol = 0.7;
    this.muted = false;
    this._tension = 0;      // 0 calm .. 1 alarmed, drives the score
    this._nextStep = 0;
    this._step = 0;
    this._timer = null;
    this._noise = null;
  }

  /** Must be called from a user gesture (browsers block audio otherwise). */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();

    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(this.ctx.destination);

    // Gentle bus compression keeps the alert stings from clipping the drone.
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 4;
    comp.connect(this.master);
    this.bus = comp;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVol * 0.5;
    this.musicGain.connect(this.bus);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVol;
    this.sfxGain.connect(this.bus);

    // A shared 2-second noise buffer serves footsteps, impacts and air.
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._noise = buf;

    this.ready = true;
    this._startBeds();
  }

  setMusicVolume(v) {
    this.musicVol = v;
    if (this.musicGain) this.musicGain.gain.value = v * 0.5;
  }

  setSfxVolume(v) {
    this.sfxVol = v;
    if (this.sfxGain) this.sfxGain.gain.value = v;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 1;
  }

  /** 0 = patrolling quietly, 1 = full alarm. Ramps the score's intensity. */
  setTension(t) {
    this._tension = t;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._padFilter.frequency.setTargetAtTime(220 + t * 900, now, 0.35);
    this._padGain.gain.setTargetAtTime(0.16 + t * 0.14, now, 0.35);
    this._subGain.gain.setTargetAtTime(0.2 + t * 0.16, now, 0.4);
  }

  // ---------------------------------------------------------------- beds

  _startBeds() {
    const ctx = this.ctx;

    // Sub drone: two detuned saws an octave apart, heavily filtered.
    this._subGain = ctx.createGain();
    this._subGain.gain.value = 0.2;
    this._subGain.connect(this.musicGain);
    const subFilter = ctx.createBiquadFilter();
    subFilter.type = 'lowpass';
    subFilter.frequency.value = 180;
    subFilter.connect(this._subGain);
    for (const [f, det] of [[55, -6], [55.6, 7], [110, 3]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(subFilter);
      o.start();
    }

    // Airy pad that opens up as tension rises.
    this._padGain = ctx.createGain();
    this._padGain.gain.value = 0.16;
    this._padGain.connect(this.musicGain);
    this._padFilter = ctx.createBiquadFilter();
    this._padFilter.type = 'bandpass';
    this._padFilter.frequency.value = 240;
    this._padFilter.Q.value = 1.2;
    this._padFilter.connect(this._padGain);
    const air = ctx.createBufferSource();
    air.buffer = this._noise;
    air.loop = true;
    air.connect(this._padFilter);
    air.start();

    // A slow LFO wobbles the pad so it never sits perfectly still.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 90;
    lfo.connect(lfoAmt).connect(this._padFilter.frequency);
    lfo.start();

    this._nextStep = ctx.currentTime;
    this._timer = setInterval(() => this._schedule(), 60);
  }

  /** Look-ahead sequencer for the pulse the score rides on. */
  _schedule() {
    if (!this.ready || this.ctx.state !== 'running') return;
    const spb = 0.5;   // 120 bpm eighth-notes
    while (this._nextStep < this.ctx.currentTime + 0.4) {
      this._tick(this._nextStep, this._step);
      this._nextStep += spb / 2;
      this._step = (this._step + 1) % 16;
    }
  }

  _tick(t, step) {
    const T = this._tension;
    // Heartbeat pulse - always there, harder when hunted.
    if (step % 8 === 0 || (T > 0.35 && step % 4 === 0)) {
      this._thump(t, 46 + T * 14, 0.12 + T * 0.22);
    }
    // Sparse minor arpeggio; more notes as things heat up.
    const pattern = [0, null, 7, null, 3, null, null, 10, 0, null, null, 3, 7, null, 10, null];
    const n = pattern[step];
    if (n !== null && (T > 0.12 || step % 4 === 0)) {
      this._pluck(t, NOTE(n - 12), 0.05 + T * 0.07);
    }
    if (T > 0.55 && step % 2 === 1) this._tick_hat(t, 0.05 * T);
  }

  _thump(t, freq, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(freq * 2.2, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.09);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g).connect(this.musicGain);
    o.start(t); o.stop(t + 0.45);
  }

  _pluck(t, freq, gain) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = 'triangle';
    o.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, t);
    f.frequency.exponentialRampToValueAtTime(400, t + 0.3);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    o.connect(f).connect(g).connect(this.musicGain);
    o.start(t); o.stop(t + 0.6);
  }

  _tick_hat(t, gain) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this._noise;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f).connect(g).connect(this.musicGain);
    s.start(t); s.stop(t + 0.06);
  }

  // ---------------------------------------------------------------- sfx

  _env(node, t, peak, attack, decay) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    node.connect(g);
    g.connect(this.sfxGain);
    return g;
  }

  _tone(freq, { type = 'sine', dur = 0.2, peak = 0.3, attack = 0.005, slideTo = null, delay = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    this._env(o, t, peak, attack, dur);
    o.start(t);
    o.stop(t + dur + attack + 0.05);
  }

  _burst({ dur = 0.12, peak = 0.3, hp = 200, lp = 6000, delay = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this._noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const h = this.ctx.createBiquadFilter();
    h.type = 'highpass'; h.frequency.value = hp;
    const l = this.ctx.createBiquadFilter();
    l.type = 'lowpass'; l.frequency.value = lp;
    s.connect(h).connect(l);
    this._env(l, t, peak, 0.004, dur);
    s.start(t);
    s.stop(t + dur + 0.1);
  }

  footstep(sneaking) {
    this._burst({ dur: sneaking ? 0.05 : 0.09, peak: sneaking ? 0.05 : 0.13, hp: 300, lp: sneaking ? 1400 : 2600 });
  }

  intel() {
    this._tone(880, { type: 'square', dur: 0.06, peak: 0.16 });
    this._tone(1320, { type: 'square', dur: 0.1, peak: 0.14, delay: 0.05 });
  }

  keycard() {
    this._tone(520, { type: 'sawtooth', dur: 0.1, peak: 0.16, slideTo: 1040 });
    this._tone(1560, { type: 'sine', dur: 0.22, peak: 0.16, delay: 0.1 });
  }

  takedown() {
    this._burst({ dur: 0.18, peak: 0.34, hp: 90, lp: 1400 });
    this._tone(120, { type: 'sine', dur: 0.24, peak: 0.3, slideTo: 48 });
    this._tone(2600, { type: 'square', dur: 0.05, peak: 0.07, delay: 0.01 });
  }

  swing() {
    this._burst({ dur: 0.07, peak: 0.1, hp: 1800, lp: 9000 });
  }

  /** The "you have been noticed" sting. */
  alert() {
    this._tone(1245, { type: 'square', dur: 0.1, peak: 0.2 });
    this._tone(1245, { type: 'square', dur: 0.16, peak: 0.18, delay: 0.14 });
  }

  suspicious() {
    this._tone(660, { type: 'triangle', dur: 0.12, peak: 0.12 });
  }

  fail() {
    this._tone(330, { type: 'sawtooth', dur: 0.7, peak: 0.24, slideTo: 62 });
    this._burst({ dur: 0.5, peak: 0.14, hp: 60, lp: 900, delay: 0.04 });
  }

  levelClear() {
    [0, 4, 7, 12].forEach((n, i) =>
      this._tone(NOTE(n), { type: 'triangle', dur: 0.42, peak: 0.16, delay: i * 0.09 }));
  }

  victory() {
    [0, 7, 12, 16, 19, 24].forEach((n, i) =>
      this._tone(NOTE(n), { type: 'triangle', dur: 0.8, peak: 0.15, delay: i * 0.13 }));
  }

  ui() {
    this._tone(1400, { type: 'square', dur: 0.03, peak: 0.05 });
  }

  laserZap() {
    this._tone(180, { type: 'sawtooth', dur: 0.3, peak: 0.24, slideTo: 40 });
    this._burst({ dur: 0.25, peak: 0.16, hp: 400, lp: 5000 });
  }
}
