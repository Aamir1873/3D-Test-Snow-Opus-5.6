// All sound is synthesised: wind, footsteps, fire, bells and a waltz that gains
// a voice for every lantern you light.
import { clamp } from './util.js';

const hz = (m) => 440 * 2 ** ((m - 69) / 12);
// eight bars of 3/4 in D: [bass, pad notes, melody as [beat, midi, length]]
const SCORE = [
  [38, [62, 66, 69], [[0, 78, 2], [2, 81, 1]]], [37, [61, 64, 69], [[0, 76, 2], [2, 73, 1]]],
  [35, [59, 62, 66], [[0, 74, 1], [1, 76, 1], [2, 78, 1]]], [42, [61, 66, 69], [[0, 73, 3]]],
  [43, [59, 62, 67], [[0, 71, 1], [1, 74, 1], [2, 79, 1]]], [38, [62, 66, 69], [[0, 78, 2], [2, 76, 1]]],
  [40, [59, 64, 67], [[0, 76, 1], [1, 78, 1], [2, 79, 1]]], [33, [61, 64, 69], [[0, 76, 3]]],
];
const BEAT = 60 / 92;

export class Sound {
  constructor() { this.ctx = null; this.level = 0; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = this.ctx = new AudioContext();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.85;
    const limit = c.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8;
    this.master.connect(limit).connect(c.destination);
    this.room = c.createConvolver(); this.room.buffer = this.#impulse(3.2);
    const wet = c.createGain(); wet.gain.value = 0.55; this.room.connect(wet).connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.42; this.music.connect(this.master); this.music.connect(this.room);
    this.noise = this.#noise(4);
    this.#wind(); this.#fire();
    this.bar = 0; this.nextBar = c.currentTime + 0.6;
  }
  setMuted(m) { this.muted = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.85, this.ctx.currentTime, 0.05); }
  suspend() { this.ctx?.suspend(); }

  #impulse(sec) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t); d[i] = lp * (1 - t) ** 2.8; } }
    return b;
  }
  #noise(sec) { const c = this.ctx, b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  #loop() { const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(0, Math.random() * 3); return s; }
  #wind() {
    const c = this.ctx;
    const lane = (type, f, q, g) => { const s = this.#loop(), b = c.createBiquadFilter(), v = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = g; s.connect(b).connect(v).connect(this.master); return { b, v }; };
    this.low = lane('lowpass', 240, 0.4, 0.09); this.howl = lane('bandpass', 520, 7, 0.02); this.hiss = lane('highpass', 3200, 0.3, 0.004);
  }
  #fire() { const c = this.ctx, s = this.#loop(), b = c.createBiquadFilter(); this.fire = c.createGain(); b.type = 'bandpass'; b.frequency.value = 420; b.Q.value = 0.7; this.fire.gain.value = 0; s.connect(b).connect(this.fire).connect(this.master); this.crackle = 0; }

  // Called every frame while playing.
  update(dt, { gust, shield, fire, lit, finale }) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = c.currentTime, set = (p, v, k = 0.18) => p.setTargetAtTime(v, t, k), w = Math.sin(t * 0.31) * 0.5 + Math.sin(t * 0.13 + 2) * 0.5;
    set(this.low.v.gain, 0.08 + 0.03 * w + gust * 0.26); set(this.low.b.frequency, 230 + gust * 420);
    set(this.howl.v.gain, 0.012 + 0.008 * w + gust * 0.12); set(this.howl.b.frequency, 440 + 130 * w + gust * 380); set(this.hiss.v.gain, 0.003 + gust * 0.03);
    set(this.fire.gain, fire * 0.05 * (1 + shield * 0.4));
    this.crackle -= dt * (0.6 + fire * 5);
    if (this.crackle < 0 && fire > 0.05) { this.crackle = 0.3 + Math.random() * 1.4; this.#burst(2400 + Math.random() * 2600, 3, 0.018, 0.06 * fire); }
    while (this.nextBar < t + 0.35) { this.#playBar(Math.max(this.nextBar, t + 0.02), lit, finale); this.nextBar += BEAT * 3; }
  }

  #burst(f, q, len, gain, type = 'bandpass', when = 0, out = this.master) {
    const c = this.ctx, t = c.currentTime + when, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.006, len / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(b).connect(g).connect(out); s.start(t, Math.random() * 3); s.stop(t + len + 0.02); return b;
  }
  #tone(f, t, len, gain, { type = 'sine', attack = 0.005, out = this.music, pan = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = type; o.frequency.value = f; p.pan.value = pan;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(p).connect(out); o.start(t); o.stop(t + len + 0.05);
  }
  #box(m, t, gain, pan = 0) { const f = hz(m); this.#tone(f, t, 1.9, gain, { pan }); this.#tone(f * 3.01, t, 0.5, gain * 0.24, { pan }); this.#tone(f * 5.4, t, 0.16, gain * 0.12, { pan }); }
  #bell(m, t, gain, len = 6) { const f = hz(m); for (const [r, g, l] of [[0.5, 0.5, 1], [1, 1, 0.8], [1.19, 0.5, 0.6], [1.5, 0.35, 0.5], [2, 0.5, 0.45], [2.74, 0.25, 0.25], [4.1, 0.12, 0.12]]) this.#tone(f * r, t, len * l, gain * g, { attack: 0.004 }); }

  #playBar(t, lit, finale) {
    const [bass, pad, tune] = SCORE[this.bar % 8], round = Math.floor(this.bar / 8); this.bar++;
    const n = finale ? 7 : lit, soft = finale ? 1.25 : 1;
    if (n === 0) { if (this.bar % 2) this.#box(pad[this.bar % 3] + 12, t, 0.07, 0.2); return; } // one lonely note
    for (const m of pad) for (const d of [-0.06, 0.06]) this.#tone(hz(m + d), t, BEAT * 4.4, 0.022 * soft, { type: 'triangle', attack: BEAT, pan: d * 8 });
    if (n >= 2) this.#tone(hz(bass + (bass < 36 ? 12 : 0)), t, BEAT * 2.8, 0.15 * soft, { type: 'triangle', attack: 0.02 });
    if (n >= 3) [1, 2].forEach((b) => pad.forEach((m, i) => this.#box(m, t + b * BEAT + i * 0.012, 0.028 * soft, -0.3 + i * 0.3)));
    if (n >= 1 && (n >= 4 || round % 2 === 0)) for (const [b, m] of tune) this.#box(m, t + b * BEAT, (n >= 4 ? 0.13 : 0.075) * soft, 0.12);
    if (n >= 5) for (const [b, m] of tune) this.#tone(hz(m - 12), t + b * BEAT, BEAT * 1.5, 0.028 * soft, { type: 'sawtooth', attack: 0.14, pan: -0.25 });
    if (n >= 6) [0.5, 1.5, 2.5].forEach((b, i) => this.#box(pad[i] + 24, t + b * BEAT, 0.03 * soft, 0.45));
    if (n >= 7) this.#bell(bass + 24, t, 0.035 * soft, 3);
  }

  step(run, surface) {
    if (!this.ctx) return; const g = run ? 0.3 : 0.2, wood = surface === 'wood', ice = surface === 'ice';
    if (wood) { this.#burst(190, 5, 0.12, g * 1.7); this.#burst(900, 2, 0.05, g * 0.35); return; }
    if (ice) { this.#burst(2600, 4, 0.09, g * 0.4); this.#burst(320, 6, 0.1, g * 0.7); return; }
    for (let i = 0; i < 6; i++) this.#burst(1100 + Math.random() * 1900, 1.4, 0.035 + Math.random() * 0.05, g * (0.35 + Math.random() * 0.4), 'bandpass', i * 0.021 + Math.random() * 0.012); // the crunch
    this.#burst(260, 1, 0.13, g * 0.8);
  }
  kindle() { if (this.ctx) this.#burst(700, 0.8, 0.9, 0.12, 'bandpass', 0, this.room); }
  lit(count) {
    if (!this.ctx) return; const t = this.ctx.currentTime + 0.02;
    const b = this.#burst(300, 0.6, 1.1, 0.5, 'lowpass'); b.frequency.setValueAtTime(200, t); b.frequency.exponentialRampToValueAtTime(1800, t + 0.25); b.frequency.exponentialRampToValueAtTime(200, t + 1);
    [62, 66, 69, 74, 78].forEach((m, i) => this.#box(m + (count > 4 ? 12 : 0), t + 0.12 + i * 0.09, 0.2, -0.3 + i * 0.15)); this.#bell(62, t + 0.1, 0.09, 4);
  }
  out() { if (!this.ctx) return; this.#burst(1800, 0.7, 0.8, 0.3, 'highpass'); const t = this.ctx.currentTime; [66, 62, 57].forEach((m, i) => this.#box(m, t + 0.2 + i * 0.24, 0.13)); }
  rekindle() { if (!this.ctx) return; this.#burst(500, 0.7, 0.6, 0.3, 'lowpass'); const t = this.ctx.currentTime; [62, 69].forEach((m, i) => this.#box(m, t + 0.05 + i * 0.12, 0.15)); }
  chime(pan, gain) { if (!this.ctx) return; const t = this.ctx.currentTime; this.#tone(hz(93), t, 1.4, 0.05 * gain, { pan: clamp(pan, -1, 1) }); this.#tone(hz(98) * 1.003, t + 0.09, 1.2, 0.035 * gain, { pan: clamp(pan, -1, 1) }); }
  midnight() { if (!this.ctx) return; const t = this.ctx.currentTime; for (let i = 0; i < 12; i++) this.#bell(50, t + 0.4 + i * 1.5, 0.17, 5); }
  boom() { if (!this.ctx) return; this.#burst(110, 0.7, 1.2, 0.75, 'lowpass', 0.12); for (let i = 0; i < 16; i++) this.#burst(3000 + Math.random() * 3000, 2, 0.04, 0.06, 'bandpass', 0.5 + Math.random() * 1.1); }
}
