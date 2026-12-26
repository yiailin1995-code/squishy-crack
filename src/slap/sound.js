// Slaps, the rush of air before them, the twang of the spring and the voices of the heads, all made from scratch.
const TAU = Math.PI * 2;

/** One slap as samples. p: 0…1. Palm and fingers do not arrive together: several cracks within ten milliseconds make it a hand and not a clap. */
export function renderSlap(sr, p, seed = 1) {
  const n = Math.floor(sr * (0.2 + 0.55 * p)), out = new Float32Array(n); let r = seed * 7919 + 1, lo = 0, low = 0, peak = 0;
  const rnd = () => (r = r * 16807 % 2147483647) / 1073741823.5 - 1, taps = [[0, 1], [0.0021, 0.55], [0.0052, 0.35 + 0.35 * p], [0.0094, 0.25]], open = 0.22 + 0.6 * p;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = rnd(); let e = 0;
    for (const [at, g] of taps) if (t >= at) { const u = t - at; e += g * (Math.exp(-u / (0.003 + 0.004 * p)) + 0.32 * Math.exp(-u / (0.014 + 0.026 * p))); }
    lo += (w - lo) * open; low += (lo - low) * 0.06;
    const body = Math.sin(TAU * (92 * t + 2.4 * (1 - Math.exp(-t / 0.018)))) * Math.exp(-t / (0.028 + 0.035 * p)) * (0.25 + 0.4 * p) * Math.min(1, t * 900);
    const room = t > 0.012 ? (lo - low) * Math.exp(-t / (0.05 + 0.09 * p)) * 0.09 * p : 0;
    out[i] = ((lo - low) * e * 1.5 + body + room) * Math.min(1, (n - i) / (sr * 0.02)); peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < n; i++) out[i] *= 0.95 / peak;
  return out;
}

const VOWELS = [[820, 1300], [340, 2300], [520, 950], [380, 780], [540, 1900]]; // a, i, o, u, e: the two notes a mouth adds to a voice

export function createSound() {
  let speech = null, ctx, out, air, tone, muted = false; const slaps = [];
  const LEVELS = [0.1, 0.35, 0.6, 0.85, 1];
  function start() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older iPhones stay silent when the ring switch is off */ }
    if (ctx) { ctx.resume(); return; }
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const sr = ctx.sampleRate;
    const buffer = d => { const b = ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; };
    out = ctx.createGain(); out.gain.value = muted ? 0 : 1; const cap = ctx.createDynamicsCompressor(); cap.threshold.value = -2; cap.knee.value = 0; cap.ratio.value = 20; cap.attack.value = 0.001; cap.release.value = 0.12; const down = ctx.createGain(); down.gain.value = 1.05; out.connect(down).connect(cap).connect(ctx.destination); // a slap, a yell and a bell at once must not crackle
    LEVELS.forEach((p, i) => { slaps[i] = [1, 2, 3].map(s => buffer(renderSlap(sr, p, s + i * 10))); });
    // air: a steady hiss, silent until a hand flies
    const hiss = new Float32Array(sr * 2).map(() => Math.random() * 2 - 1), src = ctx.createBufferSource(); src.buffer = buffer(hiss); src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9; tone = f.frequency; const g = ctx.createGain(); g.gain.value = 0; air = g.gain; src.connect(f).connect(g).connect(out); src.start();
  }
  /** A throat: a buzz through two filters. Returns what is needed to make it say something. */
  function throat(loud) {
    const o = ctx.createOscillator(), g = ctx.createGain(), end = ctx.createGain(); o.type = 'sawtooth'; g.gain.value = 0; end.gain.value = loud; end.connect(out);
    const f = [6, 9].map((q, i) => { const b = ctx.createBiquadFilter(), k = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; k.gain.value = i ? 0.8 : 1; o.connect(b).connect(k).connect(g); return b.frequency; }); g.connect(end); return { o, g: g.gain, end: end.gain, f };
  }
  /** Something struck: a few notes that die away. */
  function ring(notes, at, long, loud, type = 'sine') { for (const [hz, k] of notes) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * k, at + 0.003); g.gain.exponentialRampToValueAtTime(0.0002, at + long * (0.5 + 0.5 * k)); o.connect(g).connect(out); o.start(at); o.stop(at + long + 0.05); } }
  return {
    start,
    /** line: from syllables(). high: the voice, in Hz. */
    speak(line, high) {
      this.hush(); if (!ctx || !line.list.length) return; const t = ctx.currentTime + 0.02, v = throat(0.95), { o, g, f } = v;
      for (const s of line.list) { const a = t + s.at, hz = high * s.pitch; o.frequency.setValueAtTime(hz * 1.08, a); o.frequency.linearRampToValueAtTime(hz * 0.94, a + s.len); VOWELS[s.vowel].forEach((q, i) => f[i].setTargetAtTime(q * (0.85 + high / 900), a, 0.012)); g.setValueAtTime(0, a); g.linearRampToValueAtTime(0.5, a + 0.014); g.linearRampToValueAtTime(0.32, a + s.len * 0.7); g.linearRampToValueAtTime(0, a + s.len); }
      o.start(t); o.stop(t + line.length + 0.2); speech = v;
    },
    /** Cut off in the middle of a word. */
    hush() { if (speech) { speech.end.setTargetAtTime(0, ctx.currentTime, 0.006); speech = null; } },
    /** Ow. */
    cry(p, high) {
      if (!ctx || p < 0.12) return; const t = ctx.currentTime + 0.05 + 0.05 * p, long = 0.14 + 0.5 * p * p, { o, g, f } = throat(0.4 + 0.6 * p), top = high * (1.25 + 1.1 * p);
      o.frequency.setValueAtTime(high, t); o.frequency.exponentialRampToValueAtTime(top, t + 0.05 + 0.05 * p); o.frequency.exponentialRampToValueAtTime(high * 0.8, t + long); const from = VOWELS[p > 0.45 ? 0 : 4], to = VOWELS[p > 0.45 ? 2 : 3]; f.forEach((q, i) => { q.setValueAtTime(from[i], t); q.linearRampToValueAtTime(to[i], t + long); });
      const shiver = ctx.createOscillator(), k = ctx.createGain(); shiver.frequency.value = 13; k.gain.value = high * 0.12 * p; shiver.connect(k).connect(o.frequency); shiver.start(t); shiver.stop(t + long);
      g.setValueAtTime(0, t); g.linearRampToValueAtTime(0.7, t + 0.02); g.setValueAtTime(0.6, t + long * 0.6); g.linearRampToValueAtTime(0, t + long); o.start(t); o.stop(t + long + 0.05);
    },
    bell() { if (!ctx) return; for (const d of [0.12, 0.34, 0.56]) ring([[830, 1], [1247, 0.6], [2090, 0.45], [3310, 0.25]], ctx.currentTime + d, 0.9, 0.13); },
    tooth() { if (!ctx) return; [0, 0.13, 0.21, 0.26].forEach((d, i) => ring([[3400 + 260 * i, 1], [5150, 0.4]], ctx.currentTime + 0.42 + d, 0.09, 0.07 / (1 + i * 0.5))); },
    tick(last) { if (ctx) ring([[last ? 1320 : 880, 1]], ctx.currentTime, 0.12, 0.12, 'triangle'); },
    /** The next one lands on the spring. */
    boing() { if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), v = ctx.createOscillator(), d = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(230, t + 0.12); o.frequency.exponentialRampToValueAtTime(140, t + 0.6); v.frequency.value = 15; d.gain.setValueAtTime(45, t); d.gain.linearRampToValueAtTime(4, t + 0.6); v.connect(d).connect(o.frequency); g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.65); o.connect(g).connect(out); o.start(t); v.start(t); o.stop(t + 0.7); v.stop(t + 0.7); },
    cheer() { if (ctx) [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.38], [784, 0.56], [1047, 0.68]].forEach(([hz, d]) => ring([[hz, 1], [hz * 2, 0.3]], ctx.currentTime + 0.5 + d, hz > 1000 ? 0.5 : 0.18, 0.12, 'triangle')); },
    get running() { return ctx?.state === 'running'; },
    mute(v) { muted = v; if (out) out.gain.setTargetAtTime(v ? 0 : 1, ctx.currentTime, 0.02); },
    /** speed of the hand, cm/s */
    wind(speed) { if (!ctx) return; const k = Math.min(1, Math.max(0, speed - 90) / 420), t = ctx.currentTime; air.setTargetAtTime(k * k * 0.3, t, 0.02); tone.setTargetAtTime(350 + k * 1100, t, 0.03); },
    slap(p, side) {
      if (!ctx) return; const t = ctx.currentTime; air.cancelScheduledValues(t); air.setTargetAtTime(0, t, 0.006);
      let i = 0; LEVELS.forEach((l, j) => { if (Math.abs(l - p) < Math.abs(LEVELS[i] - p)) i = j; });
      const s = ctx.createBufferSource(), g = ctx.createGain(), pan = ctx.createStereoPanner(); s.buffer = slaps[i][Math.random() * 3 | 0]; s.playbackRate.value = 0.94 + Math.random() * 0.12; g.gain.value = 0.22 + 0.78 * p; pan.pan.value = side * 0.35;
      s.connect(g).connect(pan).connect(out); s.start(t);
      if (p < 0.5) return;
      const o = ctx.createOscillator(), v = ctx.createOscillator(), d = ctx.createGain(), a = ctx.createGain(), long = 0.5 + p * 0.7; // the spring
      o.type = 'triangle'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(120, t + long); v.frequency.setValueAtTime(17, t); v.frequency.linearRampToValueAtTime(8, t + long); d.gain.setValueAtTime(60 * p, t); d.gain.linearRampToValueAtTime(6, t + long);
      a.gain.value = 0; a.gain.setValueAtTime(0, t + 0.05); a.gain.linearRampToValueAtTime(0.1 * p, t + 0.09); // silent until then: by itself a gain is full on
      a.gain.exponentialRampToValueAtTime(0.0008, t + long); v.connect(d).connect(o.frequency); o.connect(a).connect(out); o.start(t); v.start(t); o.stop(t + long); v.stop(t + long);
    },
  };
}
