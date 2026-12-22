// audio.js — every sound is synthesized with WebAudio. No audio files,
// no network: an engine that follows the revs, countdown beeps, a
// pickup chime, boost noise and a little finish fanfare.

export class KartAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
  }

  // Browsers only let audio start after a user gesture, so the context
  // is created lazily on the first key press or click.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, { type = 'sine', gain = 0.18, slideTo = null, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.2, freq = 900, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  startEngine() {
    if (!this.ctx || this.engineOsc) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 55;
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 28;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start();
    sub.start();
    this.engineOsc = osc;
    this.engineSub = sub;
    this.engineGain = gain;
    this.engineFilter = filter;
  }

  // revs: 0..1 of top speed. The pitch climbs and the filter opens.
  setEngine(revs, boosting) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const base = 52 + revs * 165 + (boosting ? 38 : 0);
    this.engineOsc.frequency.setTargetAtTime(base, t, 0.05);
    this.engineSub.frequency.setTargetAtTime(base / 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(380 + revs * 1500, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.028 + revs * 0.05, t, 0.09);
  }

  stopEngine() {
    if (!this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    const osc = this.engineOsc;
    const sub = this.engineSub;
    setTimeout(() => { try { osc.stop(); sub.stop(); } catch { /* already stopped */ } }, 350);
    this.engineOsc = null;
  }

  countdown(final) {
    this.tone(final ? 880 : 440, final ? 0.45 : 0.18, { type: 'square', gain: 0.12 });
  }

  pickup() {
    this.tone(660, 0.09, { type: 'triangle', gain: 0.2 });
    this.tone(990, 0.14, { type: 'triangle', gain: 0.2, delay: 0.07 });
  }

  boost() {
    this.noise(0.55, { gain: 0.22, freq: 1400 });
    this.tone(220, 0.5, { type: 'sawtooth', gain: 0.05, slideTo: 660 });
  }

  shield() {
    this.tone(520, 0.25, { type: 'sine', gain: 0.16, slideTo: 780 });
  }

  bump() {
    this.noise(0.16, { gain: 0.25, freq: 300 });
    this.tone(90, 0.18, { type: 'sine', gain: 0.25, slideTo: 55 });
  }

  spin() {
    this.tone(700, 0.6, { type: 'triangle', gain: 0.16, slideTo: 140 });
    this.noise(0.5, { gain: 0.12, freq: 2000 });
  }

  drift() {
    this.noise(0.12, { gain: 0.05, freq: 2600 });
  }

  lap(finalLap) {
    const notes = finalLap ? [523, 659, 784, 1046] : [659, 880];
    notes.forEach((f, i) => this.tone(f, 0.16, { type: 'triangle', gain: 0.18, delay: i * 0.11 }));
  }

  fanfare(won) {
    const notes = won ? [523, 659, 784, 1046, 784, 1046] : [392, 494, 587, 784];
    notes.forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.2, delay: i * 0.16 }));
  }
}
