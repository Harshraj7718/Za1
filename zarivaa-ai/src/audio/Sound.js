// All sound is synthesized live with the Web Audio API: no audio files.
// - an ambient pad (slow chord changes through a breathing low-pass filter)
// - UI blips tuned to the pad's scale, portal chimes, whooshes
// - the music bus is "muffled" (filter closes, volume ducks) when a modal opens

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19]; // major pentatonic, so every blip fits the pad
const CHORDS = [
  [45, 52, 57, 59, 64], // A  (add9 colour)
  [41, 48, 53, 57, 64], // F
  [43, 50, 55, 59, 62], // G
  [40, 47, 52, 55, 59], // Em
];
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.lastHover = 0;
  }

  get ready() { return !!this.ctx; }

  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // reverb from a generated impulse
    this.verb = ctx.createConvolver();
    this.verb.buffer = this.impulse(3.2, 2.4);
    const verbGain = ctx.createGain(); verbGain.gain.value = 0.35;
    this.verb.connect(verbGain).connect(this.master);

    // music bus
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1400;
    this.musicFilter.Q.value = 0.7;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.master);
    this.musicGain.connect(this.verb);

    // filter breathing
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 500;
    lfo.connect(lfoAmt).connect(this.musicFilter.frequency); lfo.start();

    // sfx bus
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.55;
    this.sfx.connect(this.master); this.sfx.connect(this.verb);

    this.buildPad();
    this.buildWind();
    this.chordIndex = 0;
    this.nextChord();
    this.chordTimer = setInterval(() => this.nextChord(), 9000);
  }

  impulse(seconds, decay) {
    const rate = this.ctx.sampleRate, len = rate * seconds;
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  buildPad() {
    const ctx = this.ctx;
    this.voices = CHORDS[0].map(() => {
      const g = ctx.createGain(); g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const oscs = [-7, 7].map((det) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth'; o.detune.value = det;
        o.connect(g); o.start();
        return o;
      });
      const sub = ctx.createOscillator(); sub.type = 'sine'; sub.connect(g); sub.start();
      if (pan) { pan.pan.value = Math.random() * 1.2 - 0.6; g.connect(pan).connect(this.musicFilter); } else g.connect(this.musicFilter);
      return { g, oscs, sub };
    });
  }

  buildWind() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 3; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.18;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
    const amt = ctx.createGain(); amt.gain.value = 300;
    lfo.connect(amt).connect(bp.frequency); lfo.start();
    src.connect(bp).connect(g).connect(this.musicFilter);
    src.start();
  }

  nextChord() {
    const now = this.ctx.currentTime;
    const chord = CHORDS[this.chordIndex++ % CHORDS.length];
    this.root = chord[0] + 24;
    this.voices.forEach((v, i) => {
      const f = mtof(chord[i]);
      v.oscs.forEach((o) => o.frequency.setTargetAtTime(f, now, 1.2));
      v.sub.frequency.setTargetAtTime(f / 2, now, 1.2);
      v.g.gain.cancelScheduledValues(now);
      v.g.gain.setTargetAtTime(0.028 + (i === 0 ? 0.02 : 0), now, 1.6);
    });
  }

  setEnabled(on) {
    if (!this.ctx) { if (on) this.start(); else return; }
    this.enabled = on;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, now, on ? 0.8 : 0.2);
    this.musicGain.gain.setTargetAtTime(on ? 0.55 : 0, now, 1.5);
  }

  muffle(on) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(on ? 320 : 1400, now, 0.4);
    this.musicGain.gain.setTargetAtTime(this.enabled ? (on ? 0.3 : 0.55) : 0, now, 0.4);
  }

  tone(freq, { type = 'sine', attack = 0.005, decay = 0.25, gain = 0.2, when = 0, to = this.sfx } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    o.connect(g).connect(to);
    o.start(t); o.stop(t + attack + decay + 0.05);
  }

  ok() { return this.ctx && this.enabled; }

  hover() {
    if (!this.ok()) return;
    const now = performance.now();
    if (now - this.lastHover < 45) return;
    this.lastHover = now;
    const n = SCALE[(Math.random() * 5) | 0];
    this.tone(mtof(this.root + n), { type: 'sine', decay: 0.18, gain: 0.07 });
    this.tone(mtof(this.root + n + 12), { type: 'triangle', decay: 0.08, gain: 0.025 });
  }

  click() {
    if (!this.ok()) return;
    this.tone(mtof(this.root + 7), { type: 'triangle', decay: 0.12, gain: 0.12 });
    this.tone(mtof(this.root + 12), { type: 'sine', decay: 0.3, gain: 0.1, when: 0.06 });
  }

  portal(i = 0) {
    if (!this.ok()) return;
    const n = SCALE[i % SCALE.length];
    [0, 12, 19].forEach((o, k) => this.tone(mtof(this.root + n + o), { type: 'sine', attack: 0.01, decay: 1.4 - k * 0.3, gain: 0.08 / (k + 1), when: k * 0.03 }));
  }

  activate() {
    if (!this.ok()) return;
    [0, 4, 7, 12, 16].forEach((n, k) => this.tone(mtof(this.root + n), { type: 'triangle', decay: 0.9, gain: 0.06, when: k * 0.06 }));
    this.whoosh(0.15);
  }

  whoosh(when = 0) {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const len = ctx.sampleRate * 0.9;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t);
  }

  enter() {
    if (!this.ok()) return;
    this.whoosh();
    [0, 7, 12, 16, 19].forEach((n, k) => this.tone(mtof(this.root - 12 + n), { type: 'sine', attack: 0.02, decay: 2.2, gain: 0.07, when: 0.1 + k * 0.09 }));
  }
}

export const sound = new SoundEngine();
