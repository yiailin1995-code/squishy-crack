import test from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../src/shape.js';
import { createCore } from '../src/core.js';
import { Shell, buildShell, SHARDS } from '../src/shell.js';
import { renderCrack } from '../src/grain.js';
import { clayGain } from '../src/audio.js';


test('shards tile the whole surface', () => {
  const t = performance.now(), g = buildShell(3), ms = performance.now() - t;
  let area = 0; const p = g.pos;
  for (let i = 0; i < p.length; i += 9) { if (g.side[i / 3] !== 0) continue; const u = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]], v = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]; area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; }
  console.log({ buildMs: ms | 0, tris: p.length / 9, edges: g.edges.length, area: area.toFixed(1) });
  assert.equal(new Set(g.shard).size, SHARDS); assert.ok(area > 85 && area < 125);
});

test('an untouched shell stays whole; a punch cracks it locally over time', async () => {
  const c = createCore(), s = new Shell(c, 3);
  for (let i = 0; i < 20; i++) s.step(1 / 60, [0, 0, 0], { n: [0, 0, 1], d: -4 });
  assert.equal(s.brokenCount, 0);
  const tip = [0.1, 0.2, 2.2], hit = s.probe(tip, 0.8); assert.ok(hit && hit.n[2] > 0.95, JSON.stringify(hit));
  s.impact(hit.id, [0.1, 0.2, 1.85], 1);
  const log = [];
  for (let i = 0; i < 40; i++) { c.step(1 / 60); c.mesh(); s.step(1 / 60, [0, 0, 0], { n: [0, 0, 1], d: -4 }); if (i % 5 === 0) log.push(s.brokenCount); }
  console.log('broken bonds over time', log, 'of', s.edges.length, 'pieces', s.comps.length);
  assert.ok(log[0] < log[3], 'cracks spread'); assert.ok(s.brokenCount < s.edges.length * 0.55, 'far side survives');
  assert.ok([...s.out].every(Number.isFinite));
});

test('crack sound is a dry, unpitched crunch like the reference (not ringing glass)', () => {
  const sr = 44100, N = 2048; let flat = 0, top = 0, dec = 0, peaks = 0, low = 0, mid = 0; const K = 12;
  for (let k = 1; k <= K; k++) {
    const x = renderCrack(sr, 1, k), S = [];
    for (let b = 0; b < 1024; b++) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const v = x[i] * (0.5 - 0.5 * Math.cos(6.28319 * (i + 400) / (N + 400))), a = 6.28319 * b * i / N; re += v * Math.cos(a); im += v * Math.sin(a); } S.push(re * re + im * im); }
    const T = S.reduce((a, b) => a + b), P = S.slice(23, 372), band = (a, b) => S.slice(a * N / sr | 0, b * N / sr | 0).reduce((p, q) => p + q, 0) / T;
    flat += Math.exp(P.reduce((a, v) => a + Math.log(v + 1e-12), 0) / P.length) / (P.reduce((a, b) => a + b) / P.length) / K; top += Math.max(...S) / T / K; low += band(0, 500) / K; mid += band(800, 5000) / K;
    const e = []; for (let i = 0; i + 44 < x.length; i += 44) { let s = 0; for (let j = 0; j < 44; j++) s += x[i + j] ** 2; e.push(Math.sqrt(s)); }
    const m = Math.max(...e), p = e.indexOf(m); let q = p + 1; while (e[q] > m * 0.32) q++; dec += (q - p) / K;
    for (let i = 2; i < e.length - 2; i++) if (e[i] > m * 0.12 && e[i] === Math.max(...e.slice(i - 2, i + 3))) peaks += 1 / K;
  }
  console.log({ flat: flat.toFixed(3), 'topBin%': (100 * top).toFixed(1), decay10dBms: dec.toFixed(1), peaks: peaks.toFixed(1), 'below500%': (100 * low).toFixed(1), '800-5k%': (100 * mid).toFixed(0) });
  assert.ok(flat > 0.15, 'noise-like'); assert.ok(top < 0.08, 'no dominant pitch'); assert.ok(dec < 6, 'dry'); assert.ok(peaks > 5 && peaks < 22, 'a cluster of snaps'); assert.ok(low < 0.05 && mid > 0.4);
});

test('the filling is a soft rustle, well below the shell breaking, and silent when nothing moves', () => {
  assert.equal(clayGain(0), 0); const a = [0.1, 0.5, 1, 2].map(clayGain); assert.ok(a.every((v, i) => !i || v > a[i - 1])); assert.ok(a[0] > 0.1 && a[3] < 0.6);
});
