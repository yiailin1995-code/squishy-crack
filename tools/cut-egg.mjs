// Cuts the salted egg's sounds out of its reference video, from stretches where nobody is speaking.
//   afconvert -f WAVE -d LEI16@44100 -c 1 video.mp4 ref.wav && node tools/cut-egg.mjs ref.wav public/sound
// The recording belongs to whoever made the video. Until they agree to it being published, the results stay out of git (see .gitignore).
import fs from 'node:fs';
const [, , src, dir] = process.argv, b = fs.readFileSync(src), sr = 44100; let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
const n = (b.length - o - 8) >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(o + 8 + i * 2) / 32768;
{ const w = 2 * Math.PI * 170 / sr, al = Math.sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al; for (let p = 0; p < 2; p++) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const v = x[i], y = ((1 + c) / 2 * (v - 2 * x1 + x2) + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } } } // room hum
const W = 220, E = []; for (let i = 0; i + W <= n; i += W) { let s = 0; for (let k = 0; k < W; k++) s += x[i + k] ** 2; E.push(10 * Math.log10(s / W + 1e-12)); } // 5 ms steps, dB
const at = t => Math.round(t * sr / W), rms = d => Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
const write = (f, d) => { const h = Buffer.alloc(44 + d.length * 2); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length * 2, 40); d.forEach((v, i) => h.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), 44 + i * 2)); fs.writeFileSync(`${dir}/${f}`, h); };

// ---------- eggs giving way, later breaks, and single snaps ----------
const clips = [], map = { crack: [], snap: [], open: [] }, take = (kind, a, len, peak, tail = 0.3) => {
  const s = Math.round(a * sr), m = Math.round(len * sr), d = x.slice(s, s + m); let p = 1e-6; for (const v of d) p = Math.max(p, Math.abs(v));
  for (let i = 0; i < m; i++) d[i] = Math.tanh(d[i] * 1.35 * peak / p) * Math.min(1, i / 60) * Math.min(1, (m - i) / (m * tail));
  map[kind].push([clips.reduce((t, c) => t + c.length, 0) / sr, len]); clips.push(d, new Float32Array(sr * 0.02 | 0));
};
// [look from, look to, speech starts again]: the first press on each egg
for (const [a, e, stop] of [[9.46, 10.2, 11.2], [34.94, 35.3, 36.6], [57.9, 58.6, 59], [81.2, 81.8, 83], [108.3, 109.2, 110], [155.6, 157.2, 158.2], [185.7, 186.1, 187], [211.1, 211.8, 213], [238.3, 239, 240.6]]) {
  let i = at(a), top = -1e9; for (let k = at(a); k < at(e); k++) top = Math.max(top, E[k]); while (E[i] < top - 14) i++; // the first sharp rise
  let z = i + 60; while (z < Math.min(at(stop), i + 260) && E.slice(z, z + 40).some(v => v > top - 24)) z++; // …and on until it has gone quiet
  console.log('open', (i * W / sr).toFixed(2), 'length', ((z - i) * W / sr).toFixed(2), 'top', top.toFixed(0)); take('open', i * W / sr - 0.006, (z - i) * W / sr, 0.95, 0.25);
}
for (const [a, e, many] of [[10.4, 16.8, 5], [42.9, 46.8, 3], [82, 83, 1], [85.5, 88, 2], [136.4, 140.4, 3], [157.6, 160.3, 2], [186.3, 186.9, 1], [190, 190.9, 1], [212, 213.6, 1], [244, 246, 2]]) {
  const hits = []; for (let i = at(a); i < at(e); i++) if (E[i] > -27 && E[i] - Math.max(...E.slice(i - 8, i - 1)) > 9) hits.push([E.slice(i, i + 24).reduce((s, v) => s + 10 ** (v / 10), 0), i]);
  hits.sort((p, q) => q[0] - p[0]); const kept = []; for (const h of hits) if (kept.length < many && kept.every(k => Math.abs(k[1] - h[1]) > 60)) kept.push(h);
  for (const [, i] of kept) { let j = i + 24; while (j < i + 80 && E.slice(j, j + 8).some(v => v > -34)) j++; take('crack', i * W / sr - 0.004, (j - i) * W / sr + 0.04, 0.9); }
}
for (const [a, e] of [[10.4, 16.8], [42.9, 46.8], [82, 83], [85.5, 88], [109.6, 110.1], [136.4, 140.4], [157.6, 160.3], [189.9, 190.9], [212, 213.6], [239.4, 240.7]]) {
  const hits = []; for (let i = at(a); i < at(e); i++) if (E[i] > -34 && E[i] - Math.max(...E.slice(i - 6, i - 1)) > 10) hits.push([E[i], i]);
  hits.sort((p, q) => q[0] - p[0]).slice(0, 4).forEach(([, i]) => take('snap', i * W / sr - 0.003, 0.075, 0.9));
}
const all = new Float32Array(clips.reduce((t, c) => t + c.length, 0)); let q = 0; for (const c of clips) { all.set(c, q); q += c.length; }
write('egg.wav', all); fs.writeFileSync(`${dir}/egg.json`, JSON.stringify(map, (k, v) => typeof v === 'number' ? +v.toFixed(4) : v)); console.log('opens', map.open.length, 'cracks', map.crack.length, 'snaps', map.snap.length, (all.length / sr).toFixed(1), 's');

// ---------- being kneaded: while there is still shell in it, and once it is all paste in a crinkling bag ----------
function bed(file, parts, quiet, hold) {
  const on = []; for (const [a, e] of parts) { let s = -1; for (let i = at(a); i <= at(e); i++) { const v = i < at(e) && Math.max(...E.slice(i - 14, i + 14)) > quiet; if (v && s < 0) s = i; if (!v && s >= 0) { if (i - s > 40) on.push([s, i]); s = -1; } } }
  const fade = Math.round(sr * 0.05), out = []; let g = 1;
  for (const [a, e] of on) {
    const d = x.slice(a * W, e * W), env = new Float32Array(d.length); let v = 0; for (let i = 0; i < d.length; i++) { v = Math.max(Math.abs(d[i]), v * Math.exp(-1 / (sr * 0.03))); env[i] = v; }
    const K = 0.05; for (let i = 0; i < d.length; i++) { const l = Math.max(env[i], env[Math.min(d.length - 1, i + 130)]), want = (K / Math.max(l, 0.008)) ** hold; g += (want - g) * (want < g ? 0.02 : 0.0008); d[i] *= g; }
    if (!out.length) for (const v of d) out.push(v); else { const s = out.length - fade; for (let i = 0; i < d.length; i++) { if (i < fade) out[s + i] = out[s + i] * Math.cos(i / fade * 1.5708) + d[i] * Math.sin(i / fade * 1.5708); else out.push(d[i]); } }
  }
  const f = Float32Array.from(out), r = rms(f); for (let i = 0; i < f.length; i++) f[i] = Math.tanh(f[i] * 0.1 / r); // -20 dB
  write(file, f); console.log(file, (f.length / sr).toFixed(1), 's from', on.length, 'passages');
}
bed('egg-crunch.wav', [[10.4, 16.8], [42.9, 46.9], [85.6, 88], [136.4, 140.4], [157.6, 160.3], [190, 190.9]], -42, 0.55);
bed('egg-knead.wav', [[63.2, 69], [91.2, 95.7], [98.1, 100.3], [117.2, 123.1], [197, 204.5], [222.2, 228.3]], -38, 0.5);
