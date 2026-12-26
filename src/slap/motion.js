// What moved in the camera's picture, and where to. A fast hand is a smear in one or two pictures: no hand reader finds it there, but it is still the
// biggest thing that is somewhere it was not a moment ago. Works on small pictures: one of light and dark, and one of warm and cold, since a hand in front
// of a pale wall is often just as light as the wall. No page in here, so it can be tested.
const BOX = [0.15, 0.36]; // a hand with its smear, as a share of the picture's width and height
const FULL = 0.3;         // a box this full of movement is worth looking at
const FINE = 4;           // steps to one shade of grey: in a dark picture everything lies within a few shades
const WIDE = 90;          // shades between the dark and the light parts of a picture in good light; with less, less of a difference is needed
const BOOK = 20;          // so many pictures are remembered
const ALL = 0.6;          // more of the picture than this changing at once is the light, not a hand

/** A picture in RGBA, w by h, made k times smaller: how light, and how warm, each part is, 0…255. All dots are averaged, or the noise of a dark picture stays in. */
export function shrink(px, w, h, k) {
  const W = w / k | 0, H = h / k | 0, grey = new Uint8Array(W * H), tint = new Uint8Array(W * H), n = k * k;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0; for (let v = 0; v < k; v++) for (let u = 0, i = ((y * k + v) * w + x * k) * 4; u < k; u++, i += 4) { r += px[i]; g += px[i + 1]; b += px[i + 2]; } grey[y * W + x] = (r * 2 + g * 5 + b) / n / 8 + 0.5; tint[y * W + x] = Math.max(0, Math.min(255, 128.5 + (r - b) / n)); }
  return { grey, tint, w: W, h: H };
}
/** Returns see(grey, w, h, tint) → { amount, spots: [{ x, y, amount }], changed }: up to `most` places, the fullest first; x and y 0…1 across the picture, amount how full.
    changed(x0, y0, x1, y1, ago): how much of that part of the picture is not what it was so many pictures ago, 0…1, or null if that is too long ago. */
export function createMotion({ most = 3 } = {}) {
  let book = []; // the last pictures, light and warmth, the newest first
  /** Every dot averaged with its neighbours: a dark picture crawls with noise. */
  const calm = (g, w, h) => { const o = new Uint16Array(g.length), r = new Uint16Array(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; r[i] = g[x ? i - 1 : i] + 2 * g[i] + g[x < w - 1 ? i + 1 : i]; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; o[i] = ((r[y ? i - w : i] + 2 * r[i] + r[y < h - 1 ? i + w : i]) * FINE) >> 4; } return o; };
  /** How far apart the dark and the light parts are, against a picture in good light: 0.2…1. */
  const contrast = g => { const t = new Uint32Array(256 * FINE); for (const v of g) t[v]++; const at = share => { let k = 0; for (let s = t[0]; s < g.length * share; s += t[++k]); return k; }; return Math.min(1, Math.max(0.2, (at(0.9) - at(0.1)) / FINE / WIDE)); };
  /** How much two pictures differ in most places. The camera brightens and darkens by itself: that is not movement. */
  function apart(now, a) {
    const n = now.length, MID = 255 * FINE, tally = new Uint32Array(MID * 2 + 1); for (let i = 0; i < n; i++) tally[now[i] - a[i] + MID]++;
    let shift = 0, sum = 0; while (sum + tally[shift] < n / 2) sum += tally[shift++]; shift -= MID;
    let noise = 0, k = 0; for (sum = 0; ; k++) { sum += (tally[shift + k + MID] || 0) + (k ? tally[shift - k + MID] || 0 : 0); if (sum >= n / 2) { noise = k; break; } }
    return { shift, noise };
  }
  return function see(grey, w, h, tint = null) {
    const now = [grey, tint].filter(Boolean).map(g => calm(g, w, h)), rough = 7 * FINE * contrast(now[0]); if (book[0]?.[0].length !== now[0].length || book[0].length !== now.length) book = []; book.unshift(now); if (book.length > BOOK) book.pop();
    const pages = [...book], [, a, b] = pages, changed = (x0, y0, x1, y1, ago) => {
      const old = pages[ago]; if (!old) return null; const by = now.map((g, c) => apart(g, old[c])); let all = 0, n = 0;
      for (let y = Math.max(0, Math.round(y0 * h)); y < Math.min(h, y1 * h); y++) for (let x = Math.max(0, Math.round(x0 * w)); x < Math.min(w, x1 * w); x++) { const i = y * w + x; n++; if (now.some((g, c) => Math.abs(g[i] - old[c][i] - by[c].shift) > rough + 3 * by[c].noise)) all++; } return n ? all / n : null;
    };
    if (!a) return { amount: 0, spots: [], changed };
    // new here: different from the last picture and from the one before it, else it is only the place something left
    const [light, warm] = now.map((g, c) => { const { shift, noise } = apart(g, a[c]), least = rough + 3 * noise, p = a[c], q = b?.[c]; return i => Math.abs(g[i] - p[i] - shift) > least && (!q || Math.abs(g[i] - q[i] - shift) > least); });
    const n = w * h, cols = w + 1, S = new Float32Array(cols * (h + 1)), X = new Float32Array(S.length), Y = new Float32Array(S.length); let all = 0;
    for (let y = 0; y < h; y++) { let s = 0, sx = 0, sy = 0; for (let x = 0; x < w; x++) { const i = y * w + x, v = light(i) || warm?.(i) ? 1 : 0; all += v; s += v; sx += v * x; sy += v * y; const j = (y + 1) * cols + x + 1; S[j] = S[j - cols] + s; X[j] = X[j - cols] + sx; Y[j] = Y[j - cols] + sy; } }
    const amount = all / n, spots = []; if (amount > ALL) return { amount, spots, changed };
    const bw = Math.round(BOX[0] * w), bh = Math.round(BOX[1] * h), box = (T, x0, y0) => T[(y0 + bh) * cols + x0 + bw] - T[y0 * cols + x0 + bw] - T[(y0 + bh) * cols + x0] + T[y0 * cols + x0];
    while (spots.length < most) {
      let top = 0, at = null; for (let y = 0; y <= h - bh; y++) for (let x = 0; x <= w - bw; x++) { const v = box(S, x, y); if (v > top && !spots.some(q => Math.abs(q.i - x) < bw && Math.abs(q.j - y) < bh)) { top = v; at = [x, y]; } }
      if (!at || top < FULL * bw * bh) break; const [i, j] = at; spots.push({ i, j, x: (box(X, i, j) / top + 0.5) / w, y: (box(Y, i, j) / top + 0.5) / h, amount: top / (bw * bh) });
    }
    return { amount, spots, changed };
  };
}
