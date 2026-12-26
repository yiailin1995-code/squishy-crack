// A webcam in a dim room gives a dark picture that crawls with noise, and in noise the hand reader finds nothing. Here what keeps still is averaged over
// the last few pictures, what moves is only smoothed (averaged, it would be a ghost), and the whole is made brighter. No page in here, so it can be tested.
const B = 4;       // dots to a block, both ways: whether something moved is asked of blocks, not of single dots
const KEEP = 0.25; // how much of a new picture goes into what keeps still
const NOISY = 2;   // dots this unlike their neighbours, where the picture ought to be flat, are noise
const WELL = 120, MOST = 4; // how bright a picture should be, and how many times brighter it is made at most
export const DARK = 1.15;   // brightening by less than this is not worth the time

/** measure(dots, w, h, before) → { light, noise, gain, dots } of a picture in RGBA: how bright it is, 0…255, how noisy, and how many times brighter it should be.
    before: the `dots` of the last time. Most of a room keeps still, so what still differs there is noise, and not the pattern of the wallpaper. */
export function measure(px, w, h, before = null) {
  const grey = new Uint32Array(256), flat = new Uint32Array(512), dots = []; let n = 0;
  for (let y = 1; y < h - 1; y += 3) for (let x = 1; x < w - 1; x += 3) { const i = (y * w + x) * 4; grey[(px[i] * 2 + px[i + 1] * 5 + px[i + 2]) >> 3]++; n++; flat[Math.abs(2 * px[i + 1] - px[i - 3] - px[i + 5])]++; dots.push(px[i + 1]); }
  const at = (t, share) => { let k = 0; for (let s = t[0]; s < share && k < t.length - 1; s += t[++k]); return k; };
  const light = at(grey, n * 0.5); let noise = at(flat, n * 0.5) / 2;
  if (before?.length === n) { const d = new Uint32Array(511), a = new Uint32Array(511); for (let i = 0; i < n; i++) d[dots[i] - before[i] + 255]++; const shift = at(d, n * 0.5); for (let k = 0; k < 511; k++) a[Math.abs(k - shift)] += d[k]; noise = Math.min(noise, at(a, n * 0.5)); } // the camera brightens and darkens by itself
  return { light, noise, dots, gain: Math.min(MOST, Math.max(1, WELL / Math.max(8, (light + at(grey, n * 0.9)) / 2))) };
}

/** Every dot averaged with its neighbours, in place. */
function smooth(px, w, h) {
  const s = new Uint8ClampedArray(px), up = w * 4;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let c = 0, a = (y * w + x) * 4; c < 3; c++, a++) px[a] = (s[a] * 4 + (s[a - 4] + s[a + 4] + s[a - up] + s[a + up]) * 2 + s[a - up - 4] + s[a - up + 4] + s[a + up - 4] + s[a + up + 4]) / 16;
}
export function createCalm() {
  let old = null, was = null, W = 0, H = 0; // the picture as it is remembered, and the brightness of its blocks
  return {
    clear() { old = was = null; },
    /** Changes the dots in place. `gain` as measure() tells it. */
    run(px, w, h, gain) {
      smooth(px, w, h);
      const bw = Math.ceil(w / B), bh = Math.ceil(h / B), n = bw * bh, now = new Float32Array(n), dots = new Uint8Array(n);
      for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4, r = (y / B | 0) * bw; x < w; x++, i += 4) { const j = r + (x / B | 0); now[j] += px[i] * 2 + px[i + 1] * 5 + px[i + 2]; dots[j]++; }
      for (let j = 0; j < n; j++) now[j] /= dots[j] * 8;
      if (!old || W !== w || H !== h) { W = w; H = h; was = null; old = new Float32Array(w * h * 3); for (let i = 0, j = 0; j < old.length; i += 4) { old[j++] = px[i]; old[j++] = px[i + 1]; old[j++] = px[i + 2]; } }
      let moved = null; if (was) {
        const tally = new Uint32Array(1024); for (let j = 0; j < n; j++) tally[Math.min(1023, Math.abs(now[j] - was[j]) * 4 | 0)]++;
        let k = 0; for (let s = tally[0]; s < n / 2; s += tally[++k]); const least = Math.max(2.5, k * 1.1); moved = new Uint8Array(n); // most of the picture keeps still: what differs much more than that has moved, and a little around it too
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (Math.abs(now[y * bw + x] - was[y * bw + x]) > least) for (let v = Math.max(0, y - 1); v <= Math.min(bh - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(bw - 1, x + 1); u++) moved[v * bw + u] = 1;
      }
      const src = moved && new Uint8ClampedArray(px), up = w * 4;
      for (let y = 0; y < h; y++) for (let x = 0, r = (y / B | 0) * bw; x < w; x++) {
        const i = (y * w + x) * 4, j = (y * w + x) * 3;
        if (moved?.[r + (x / B | 0)] && x && y && x < w - 1 && y < h - 1) for (let c = 0; c < 3; c++) { const a = i + c, v = (src[a] * 4 + (src[a - 4] + src[a + 4] + src[a - up] + src[a + up]) * 2 + src[a - up - 4] + src[a - up + 4] + src[a + up - 4] + src[a + up + 4]) / 16; old[j + c] = v; px[a] = v * gain; }
        else for (let c = 0; c < 3; c++) px[i + c] = (old[j + c] += (px[i + c] - old[j + c]) * KEEP) * gain;
      }
      if (!was) was = now; else for (let j = 0; j < n; j++) was[j] = moved[j] ? now[j] : was[j] + (now[j] - was[j]) * KEEP;
    },
  };
}
export const noisy = m => m.noise >= NOISY;
