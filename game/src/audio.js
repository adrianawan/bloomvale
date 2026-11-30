// Sound. Every note is synthesised in the browser with WebAudio, so the game ships no audio
// files at all. A slow pentatonic pad runs under play, and each action has its own short sound so
// feedback is never silent: a dig, a placement, a seed taking root, a stage of growth, a bloom.
export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.step = 0;
    this.nextBeat = 0;
    this.timer = 0;
  }

  /** Called on the first click: browsers only allow audio after a user gesture. */
  start() {
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    this.ctx = new Context();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
    if (this.ctx.state === 'suspended') this.ctx.resume?.();
    this.nextBeat = this.ctx.currentTime + 0.3;
    this.timer = setInterval(() => this.scheduleMusic(), 200);
    this.scheduleMusic();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, duration, { type = 'sine', gain = 0.14, when = 0, glide = 0, target = this.master } = {}) {
    if (!this.ctx || !target) return;
    const at = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, glide), at + duration);
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(env).connect(target);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  noise(duration, gain = 0.16, frequency = 900, when = 0, q = 1.2) {
    if (!this.ctx) return;
    const rate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * duration));
    const buffer = this.ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    source.connect(filter).connect(env).connect(this.master);
    source.start(this.ctx.currentTime + when);
  }

  // ---------- the island's own soundtrack ----------
  scheduleMusic() {
    if (!this.ctx || this.muted) return;
    const scale = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3];
    const roots = [0, -5, -2, 3];
    while (this.nextBeat < this.ctx.currentTime + 0.7) {
      const when = Math.max(0, this.nextBeat - this.ctx.currentTime);
      const root = roots[Math.floor(this.step / 8) % roots.length];
      if (this.step % 2 === 0) {
        const semitone = scale[Math.floor(this.step / 2) % scale.length] + root;
        const freq = 220 * 2 ** (semitone / 12);
        this.tone(freq, 1.5, { type: 'triangle', gain: 0.075, when, target: this.musicGain });
        this.tone(freq * 2, 0.9, { type: 'sine', gain: 0.03, when: when + 0.02, target: this.musicGain });
      }
      if (this.step % 8 === 0) {
        const pad = 110 * 2 ** (root / 12);
        this.tone(pad, 3.4, { type: 'sine', gain: 0.06, when, target: this.musicGain });
        this.tone(pad * 1.5, 3.2, { type: 'sine', gain: 0.035, when: when + 0.05, target: this.musicGain });
      }
      this.nextBeat += 0.34;
      this.step += 1;
    }
  }

  // ---------- action sounds ----------
  dig(hard = false) {
    this.noise(0.12, 0.2, hard ? 420 : 780, 0, 0.9);
    this.tone(hard ? 92 : 150, 0.1, { type: 'square', gain: 0.05, glide: 60 });
  }

  place() {
    this.tone(210, 0.09, { type: 'square', gain: 0.06, glide: 150 });
    this.noise(0.06, 0.1, 1400, 0, 1.4);
  }

  plant() {
    this.tone(520, 0.16, { type: 'sine', gain: 0.1, glide: 940 });
    this.noise(0.1, 0.05, 2200, 0.02, 2);
  }

  /** A soft upward ping each time a sprout visibly changes stage. */
  sprout(stage = 0) {
    this.tone(360 + stage * 90, 0.12, { type: 'sine', gain: 0.045, glide: 520 + stage * 90 });
  }

  grow() {
    this.tone(660, 0.28, { type: 'triangle', gain: 0.09 });
    this.tone(990, 0.34, { type: 'sine', gain: 0.055, when: 0.06 });
  }

  bloom() {
    [0, 4, 7, 12].forEach((semitone, i) => {
      this.tone(330 * 2 ** (semitone / 12), 1.4, { type: 'triangle', gain: 0.08, when: i * 0.11 });
    });
  }

  heartLost() {
    this.tone(320, 0.5, { type: 'sawtooth', gain: 0.09, glide: 80 });
    this.noise(0.3, 0.12, 300, 0, 0.6);
  }

  win() {
    [0, 4, 7, 12, 16, 19, 24].forEach((semitone, i) => {
      this.tone(262 * 2 ** (semitone / 12), 1.6, { type: 'triangle', gain: 0.085, when: i * 0.13 });
    });
  }

  step() {
    this.noise(0.05, 0.05, 520, 0, 0.8);
  }

  click() {
    this.tone(720, 0.06, { type: 'sine', gain: 0.07, glide: 880 });
  }

  seedFound() {
    [0, 5, 10, 12].forEach((semitone, i) => {
      this.tone(440 * 2 ** (semitone / 12), 0.9, { type: 'sine', gain: 0.07, when: i * 0.07 });
    });
  }

  /** A landmark or a new seed kind enters the vale's map. */
  discover() {
    this.tone(392, 0.35, { type: 'triangle', gain: 0.06 });
    this.tone(587, 0.45, { type: 'sine', gain: 0.04, when: 0.09 });
  }

  /** A seed kind fills its journal page and pays out a rare seed. */
  mastery() {
    [0, 4, 7, 12, 19].forEach((semitone, i) => {
      this.tone(392 * 2 ** (semitone / 12), 1.1, { type: 'triangle', gain: 0.075, when: i * 0.09 });
    });
  }
}
