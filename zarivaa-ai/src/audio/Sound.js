// All sound is synthesized live with the Web Audio API: no audio files.
// - an ambient pad in a dark modal key with a low drone, like a hall in a northern keep
// - kingdom effects: portcullis chains, great doors, distant horn, choir swell, fanfare, torch crackle
// - UI blips tuned to the pad's scale, portal chimes, whooshes
// - the music bus is "muffled" (filter closes, volume ducks) when a modal opens

const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19]; // minor pentatonic, so every blip fits the pad
const CHORDS = [
  [38, 45, 50, 53, 57], // Dm
  [34, 41, 46, 50, 53], // Bb
  [43, 50, 55, 58, 62], // Gm
  [45, 52, 57, 60, 64], // Am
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
    this.buildDrone();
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

  /** a very low drone and a slow pulse, the weight under everything */
  buildDrone() {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 36.7;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 73.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
    const g = ctx.createGain(); g.gain.value = 0.07;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
    const amt = ctx.createGain(); amt.gain.value = 0.03;
    lfo.connect(amt).connect(g.gain); lfo.start();
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.musicFilter);
    o.start(); o2.start();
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
    if (now - this.lastHover < 60) return;
    this.lastHover = now;
    const n = SCALE[(Math.random() * 5) | 0];
    // a fine steel tick and a small bell, tuned to the pad
    this.burst({ dur: 0.05, freq: 3400, q: 7, gain: 0.1 });
    this.tone(mtof(this.root + n + 12), { type: 'triangle', attack: 0.002, decay: 0.28, gain: 0.13 });
    this.tone(mtof(this.root + n + 24), { type: 'sine', attack: 0.002, decay: 0.16, gain: 0.05 });
  }

  click() {
    if (!this.ok()) return;
    this.burst({ dur: 0.08, freq: 1800, q: 5, gain: 0.16 });
    this.tone(mtof(this.root), { type: 'triangle', attack: 0.002, decay: 0.3, gain: 0.2 });
    this.tone(mtof(this.root + 7), { type: 'sine', attack: 0.002, decay: 0.5, gain: 0.12, when: 0.05 });
    this.tone(mtof(this.root - 12), { type: 'sine', attack: 0.005, decay: 0.4, gain: 0.2 });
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

  noiseBuffer(sec) {
    if (!this._nb || this._nb.duration < sec) {
      const ctx = this.ctx, len = Math.ceil(ctx.sampleRate * Math.max(sec, 1));
      const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._nb = b;
    }
    return this._nb;
  }

  /** a shaped burst of noise: clanks, scrapes, rumbles, crackles */
  burst({ when = 0, dur = 0.1, freq = 2000, q = 1, type = 'bandpass', gain = 0.2, attack = 0.004, to = this.sfx, sweep = null } = {}) {
    const ctx = this.ctx, t = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuffer(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(to);
    src.start(t, Math.random() * 0.2); src.stop(t + dur + 0.05);
  }

  /** the portcullis rises: a ratcheting chain, a grinding of iron in stone, a deep rumble */
  portcullis() {
    if (!this.ok()) return;
    for (let i = 0; i < 26; i++) {
      const w = i * 0.105 + Math.random() * 0.03;
      this.burst({ when: w, dur: 0.07, freq: 2200 + Math.random() * 1800, q: 9, gain: 0.18 });
      this.tone(900 + Math.random() * 600, { type: 'triangle', attack: 0.001, decay: 0.07, gain: 0.035, when: w });
    }
    this.burst({ dur: 2.9, freq: 220, q: 0.8, type: "lowpass", gain: 0.4, attack: 0.5, sweep: 120 });
    this.tone(46, { type: 'sine', attack: 0.4, decay: 2.6, gain: 0.3 });
  }

  /** the great doors: a boom, a long groan of timber and iron, a final thud */
  gate(scale = 1) {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    this.tone(55, { type: "sine", attack: 0.01, decay: 2.2, gain: 0.85 * scale });
    this.tone(82, { type: "sine", attack: 0.01, decay: 1.2, gain: 0.35 * scale });
    this.tone(110, { type: 'triangle', attack: 0.01, decay: 0.9, gain: 0.2 * scale, when: 0.02 });
    // the groan
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, t + 0.15); o.frequency.exponentialRampToValueAtTime(62, t + 2.4);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 7; bp.frequency.setValueAtTime(520, t); bp.frequency.exponentialRampToValueAtTime(260, t + 2.4);
    const trem = ctx.createOscillator(); trem.frequency.value = 11; const tg = ctx.createGain(); tg.gain.value = 0.04 * scale;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t + 0.15); g.gain.linearRampToValueAtTime(0.12 * scale, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    trem.connect(tg).connect(g.gain); trem.start(t); trem.stop(t + 2.7);
    o.connect(bp).connect(g).connect(this.sfx); o.start(t + 0.15); o.stop(t + 2.7);
    this.burst({ dur: 2.4, freq: 160, type: 'lowpass', gain: 0.2 * scale, attack: 0.3, sweep: 90 });
    // timber settling against the stone
    this.tone(70, { type: 'sine', attack: 0.005, decay: 1.2, gain: 0.4 * scale, when: 2.3 });
    this.burst({ when: 2.3, dur: 0.4, freq: 300, type: 'lowpass', gain: 0.3 * scale });
  }
  keepDoors() { this.gate(0.7); }

  /** a long horn across the snow */
  horn(note = 38, hold = 3.2, gain = 0.09) {
    if (!this.ok()) return;
    const ctx = this.ctx, t = ctx.currentTime;
    [0, 7.02].forEach((iv, k) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(note + iv);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1100, t + hold * 0.4); lp.frequency.linearRampToValueAtTime(400, t + hold);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain / (k + 1), t + 0.5); g.gain.setValueAtTime(gain / (k + 1), t + hold * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + hold + 0.8);
      o.connect(lp).connect(g); g.connect(this.sfx); g.connect(this.verb);
      o.start(t); o.stop(t + hold + 1);
    });
  }
  bridge() { this.horn(38, 3.4, 0.08); }

  /** the light from the great window: a choir swells out of the dark and bells shimmer over it */
  light() {
    if (!this.ok()) return;
    [50, 57, 62, 66, 69, 74].forEach((m, i) => {
      this.tone(mtof(m), { type: 'sine', attack: 1.6, decay: 3.4, gain: 0.05, when: i * 0.12 });
      this.tone(mtof(m) * 1.004, { type: 'triangle', attack: 1.8, decay: 3.2, gain: 0.018, when: i * 0.12 });
    });
    [86, 90, 93, 98, 102].forEach((m, i) => this.tone(mtof(m), { type: 'sine', attack: 0.004, decay: 2.2, gain: 0.03, when: 0.9 + i * 0.16 }));
    this.whoosh(0.2);
  }

  /** as the page rises: horns and a drum roll, then a soft chord */
  fanfare() {
    if (!this.ok()) return;
    const ctx = this.ctx;
    [[0, 62, 0.5], [0.42, 69, 0.5], [0.84, 74, 1.8]].forEach(([w, m, d]) => {
      const t = ctx.currentTime + w;
      [0, 12].forEach((iv, k) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m + iv - 12);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06 / (k + 1), t + 0.07); g.gain.setValueAtTime(0.06 / (k + 1), t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
        o.connect(lp).connect(g); g.connect(this.sfx); g.connect(this.verb);
        o.start(t); o.stop(t + d + 0.6);
      });
    });
    for (let i = 0; i < 6; i++) this.tone(70 - i * 2, { type: 'sine', attack: 0.004, decay: 0.5, gain: 0.3, when: i * 0.14 });
    this.tone(55, { type: 'sine', attack: 0.004, decay: 1.6, gain: 0.45, when: 0.9 });
  }

  /** entering a new place on the page: a stone chime and a breath of wind */
  sectionIn() {
    if (!this.ok()) return;
    const now = performance.now();
    if (now - (this._lastSection || 0) < 1200) return;
    this._lastSection = now;
    this.tone(mtof(this.root + 12), { type: 'sine', attack: 0.004, decay: 1.4, gain: 0.05 });
    this.tone(mtof(this.root + 19), { type: 'sine', attack: 0.004, decay: 1.1, gain: 0.03, when: 0.09 });
    this.tone(mtof(this.root - 12), { type: 'sine', attack: 0.01, decay: 1.6, gain: 0.12 });
    this.whoosh(0.05);
  }

  /** fire crackle while you are indoors */
  crackle(on) {
    if (!this.ctx) return;
    clearInterval(this._crackle); this._crackle = null;
    if (!on) return;
    this._crackle = setInterval(() => {
      if (!this.ok() || Math.random() < 0.35) return;
      this.burst({ dur: 0.03 + Math.random() * 0.05, freq: 1500 + Math.random() * 3500, q: 1.5, type: 'bandpass', gain: 0.03 + Math.random() * 0.05 });
    }, 140);
  }

  enter() {
    if (!this.ok()) return;
    this.gate(1);
    this.horn(38, 2.8, 0.07);
    return;
  }
  enterOld() {
    if (!this.ok()) return;
    this.whoosh();
    [0, 7, 12, 16, 19].forEach((n, k) => this.tone(mtof(this.root - 12 + n), { type: 'sine', attack: 0.02, decay: 2.2, gain: 0.07, when: 0.1 + k * 0.09 }));
  }
}

export const sound = new SoundEngine();
