// Cuts the sounds out of the reference video.
//   afconvert -f WAVE -d LEI16@44100 -c 1 video.mp4 ref.wav && node tools/cut-sound.mjs ref.wav public/sound
// The recording belongs to whoever made the video; they have agreed to its use here.
import fs from 'node:fs';
const [, , src, dir] = process.argv, b = fs.readFileSync(src), sr = 44100; let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
const n = (b.length - o - 8) >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(o + 8 + i * 2) / 32768;
{ const w = 2 * Math.PI * 110 / sr, al = Math.sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al; for (let p = 0; p < 2; p++) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const v = x[i], y = ((1 + c) / 2 * (v - 2 * x1 + x2) + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } } } // room hum
const W = 220, E = []; for (let i = 0; i + W <= n; i += W) { let s = 0; for (let k = 0; k < W; k++) s += x[i + k] ** 2; E.push(10 * Math.log10(s / W + 1e-12)); } // 5 ms steps, dB
const at = t => Math.round(t * sr / W), write = (f, d) => { const h = Buffer.alloc(44 + d.length * 2); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length * 2, 40); d.forEach((v, i) => h.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2)); fs.writeFileSync(`${dir}/${f}`, h); };

// ---------- the shell giving way (one per block), and single snaps just afterwards ----------
const clips = [], map = { crack: [], snap: [], open: [] }, opens = [], take = (kind, a, len, peak) => {
  const s = Math.round(a * sr), m = Math.round(len * sr), d = x.slice(s, s + m); let p = 1e-6; for (const v of d) p = Math.max(p, Math.abs(v));
  for (let i = 0; i < m; i++) d[i] *= peak / p * Math.min(1, i / 60) * Math.min(1, (m - i) / (m * 0.3));
  map[kind].push([clips.reduce((t, c) => t + c.length, 0) / sr, len]); clips.push(d, new Float32Array(sr * 0.02 | 0));
};
for (const [a, e] of [[5, 6.2], [17.2, 18.4], [24, 25.2], [31, 32.2], [36.3, 38], [44, 45.2], [56, 57.2], [62, 63.2], [68, 69.2], [76, 77.2], [83.2, 84.4], [90, 91.2], [101.2, 102.6], [109, 110.2]]) {
  let best = 0, bs = -1e9; for (let i = at(a); i < at(e); i++) { let s = 0; for (let k = 0; k < 50; k++) s += 10 ** ((E[i + k] ?? -120) / 10); if (s > bs) { bs = s; best = i; } } // the loudest quarter second
  let i = best; while (i < best + 50 && E[i] < -32) i++; let j = i + 30; while (j < i + 90 && E.slice(j, j + 8).some(v => v > -36)) j++;
  console.log('crack', (i * W / sr).toFixed(2), 'length', ((j - i) * W / sr).toFixed(2), 'peak', Math.max(...E.slice(i, j)).toFixed(0)); take('crack', i * W / sr - 0.004, (j - i) * W / sr + 0.05, 0.95);
  // the same break from its first snap to the last, for a shell that was whole
  let f = i; while (f > i - 100 && E.slice(f - 12, f).some(v => v > -32)) f--; let z = i + 40; while (z < f + 190 && E.slice(z, z + 32).some(v => v > -38)) z++; opens.push([f * W / sr - 0.004, (z - f) * W / sr + 0.06]);
}
for (const [a, e] of [[6.2, 9], [18.4, 20], [25.2, 27], [32.2, 33.5], [45.2, 47], [57.2, 59], [63.2, 64.5], [69.2, 71], [77.2, 79], [84.4, 86], [91.2, 94], [102.4, 104]]) {
  const hits = []; for (let i = at(a); i < at(e); i++) if (E[i] > -30 && E[i] - Math.max(...E.slice(i - 6, i - 1)) > 12) hits.push([E[i], i]);
  hits.sort((p, q) => q[0] - p[0]).slice(0, 3).forEach(([, i]) => take('snap', i * W / sr - 0.003, 0.075, 0.9));
}
for (const [a, l] of opens) { console.log('open', a.toFixed(2), l.toFixed(2)); take('open', a, l, 0.95); }
const all = new Float32Array(clips.reduce((t, c) => t + c.length, 0)); let q = 0; for (const c of clips) { all.set(c, q); q += c.length; }
write('shell.wav', all); fs.writeFileSync(`${dir}/shell.json`, JSON.stringify(map, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v));

// ---------- nothing but filling being worked: the pauses taken out, the loud snaps held down ----------
const on = []; for (const [a, e] of [[11, 16.8], [20.2, 22.8], [28, 30], [33.5, 35.8], [50.5, 55.5], [64.2, 66.8], [72, 75], [80, 82.6], [104.5, 106.8], [111.5, 124.8]]) { const p = []; for (let i = at(a); i < at(e); i++) p.push(Math.max(...E.slice(i - 12, i + 12)) > -44); let s = -1; p.forEach((v, k) => { if (v && s < 0) s = k; if ((!v || k === p.length - 1) && s >= 0) { if (k - s > 40) on.push([at(a) + s, at(a) + k]); s = -1; } }); }
const fade = Math.round(sr * 0.04), bed = []; let g = 1;
for (const [a, e] of on) {
  const d = x.slice(a * W, e * W), env = new Float32Array(d.length); let v = 0; for (let i = 0; i < d.length; i++) { v = Math.max(Math.abs(d[i]), v * Math.exp(-1 / (sr * 0.018))); env[i] = v; }
  const look = 130, K = 0.012; for (let i = 0; i < d.length; i++) { const l = Math.max(env[i], env[Math.min(d.length - 1, i + look)]), want = l < 0.0025 ? 0.5 * K / 0.0025 : (K / l) ** 0.72; g += (want - g) * (want < g ? 0.02 : 0.0012); d[i] *= g; } // even out: quiet rustle up, pops down
  if (!bed.length) bed.push(...d); else { const s = bed.length - fade; for (let i = 0; i < d.length; i++) { if (i < fade) bed[s + i] = bed[s + i] * Math.cos(i / fade * 1.5708) + d[i] * Math.sin(i / fade * 1.5708); else bed.push(d[i]); } }
}
const out = Float32Array.from(bed), rms = Math.sqrt(out.reduce((s, v) => s + v * v, 0) / out.length); for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 0.1 / rms); // -20 dB
const lv = []; for (let i = 0; i + 441 < out.length; i += 441) { let s = 0; for (let k = 0; k < 441; k++) s += out[i + k] ** 2; lv.push(10 * Math.log10(s / 441 + 1e-12)); } lv.sort((a, b) => a - b);
console.log('filling', (out.length / sr).toFixed(1), 's from', on.length, 'passages; 10 ms level p10/50/90/99', [0.1, 0.5, 0.9, 0.99].map(p => lv[lv.length * p | 0].toFixed(0)).join(' ')); console.log('snaps', map.snap.length, 'cracks', map.crack.length);
write('clay.wav', out);
