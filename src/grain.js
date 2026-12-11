// Stand-ins for the recorded sounds, for when those cannot be used.
// Chocolate-shell crunch, voiced a little brighter than the reference for extra snap. Measured from the reference: each snap is a dry burst of noise that drops 10 dB in
// 2–4 ms, with no pitch at all, and a break is a ragged cluster of ~10 of them over 100–250 ms.
// (Decaying sine modes ring, and that is exactly what makes a crack sound like glass.)
import { rng } from './shape.js';

/** @param size 0 (crumb) … 1 (the shell giving way) */
export function renderCrack(sr, size, seed) {
  const R = rng(seed * 7919 + 13), n = Math.floor(sr * (0.03 + 0.24 * size)), out = new Float32Array(n + 64);
  const snaps = 1 + Math.round(size * (9 + 6 * R()) + R());
  let t = 0.0005;
  for (let k = 0; k < snaps; k++) {
    const at = Math.floor(t * sr); if (at > n - 0.015 * sr) break;
    const amp = k === 0 ? 1 : (0.18 + 0.62 * R() * R()) * (1 - 0.6 * k / snaps);
    // three broad noise bands; the mix differs from snap to snap
    const bands = [[950 + 400 * R(), 0.8, 0.42 + 0.3 * R(), 0.0022], [2100 + 900 * R(), 0.7, 0.9, 0.0017], [4000 + 1600 * R(), 0.75, 0.85 + 0.4 * R(), 0.0012]];
    for (const [f, Q, a, d] of bands) {
      const w = 6.28319 * f / sr, al = Math.sin(w) / (2 * Q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0;
      const dec = d * (0.8 + 0.7 * R()) * sr, m = Math.min(n - at, Math.floor(dec * 7)), g = amp * a / Math.sqrt(f / 1500);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < m; i++) { const x = (R() * 2 - 1) * Math.exp(-i / dec), y = b0 * (x - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; out[at + i] += y * g; }
    }
    t += R() < 0.75 ? 0.003 + 0.011 * R() : 0.015 + 0.03 * R();
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] / peak * 1.5) / Math.tanh(1.5) * Math.min(1, (out.length - i) / 100);
  return out;
}

/** The body of the sound: thick clay being worked. A seamless loop of overlapping soft, sticky smears; no hiss, no pitch. */
export function renderSquish(sr, seconds = 3, seed = 5) {
  const R = rng(seed), n = Math.floor(sr * seconds), out = new Float32Array(n);
  for (let k = 0; k < seconds * 26; k++) {
    const at = R() * n | 0, m = Math.floor(sr * (0.03 + 0.09 * R() * R())), amp = 0.25 + R() * R(), f0 = 320 + 1100 * R() * R(), f1 = f0 * (0.7 + 0.9 * R()), grit = 45 + 90 * R(), ph = R() * 6.28;
    let low = 0, band = 0;
    for (let i = 0; i < m; i++) { // a filter sliding through noise, stuttering as clay sticks and lets go
      const u = i / m, f = 2 * Math.sin(Math.PI * (f0 + (f1 - f0) * u) / sr), x = R() * 2 - 1, high = x - low - 0.55 * band; band += f * high; low += f * band;
      out[(at + i) % n] += band * amp * Math.sin(Math.PI * Math.sqrt(u)) * (0.45 + 0.55 * Math.max(0, Math.sin(6.28318 * grit * i / sr + ph)));
    }
  }
  let peak = 1e-6; for (const v of out) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] / peak * 2);
  return out;
}
