import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../src/core.js';
import { CELL, CENTER, rng } from '../src/shape.js';

const c = createCore(), cells = (x, y, z) => [x, y, z].map((v, a) => v / CELL + CENTER[a]);
const span = a => { let lo = 9, hi = -9; const { verts: v } = c.mesh(); for (let i = a; i < v.length; i += 10) { const x = (v[i] - CENTER[a]) * CELL; lo = Math.min(lo, x); hi = Math.max(hi, x); } return hi - lo; };
const finger = (o, a, b, r) => c.C.set([...cells(...a), r / CELL, ...cells(...b), r / CELL], o * 16);
const rest = n => { c.w.setColliders(0); for (let i = 0; i < n; i++) c.step(1 / 60); };

test('left alone the filling keeps its shape exactly', () => {
  c.reset(); const a = c.radii.slice(); rest(120); assert.ok(a.every((v, i) => Math.abs(v - c.radii[i]) < 0.02));
});

test('pressed on two sides it swells on the others, keeps its volume and does not flow back', () => {
  c.reset(); const v = c.volume(), y = span(1), x = span(0);
  for (let i = 0; i < 50; i++) { const h = 4.2 - i * 0.02; finger(0, [-1.5, h, 0], [1.5, h, 0], 1.5); finger(1, [-1.5, -h, 0], [1.5, -h, 0], 1.5); c.w.setColliders(2); c.step(1 / 60); }
  for (let i = 0; i < 30; i++) { const h = 3.2; finger(0, [-1.5, h, 0], [1.5, h, 0], 1.5); finger(1, [-1.5, -h, 0], [1.5, -h, 0], 1.5); c.step(1 / 60); }
  rest(60); const a = c.radii.slice(), wide = span(0); rest(300);
  console.log({ x, wide, y, after: span(1), slide: Math.max(...a.map((q, i) => Math.abs(q - c.radii[i]))) });
  assert.ok(wide > x + 0.1, 'swells'); assert.ok(c.volume() / v > 0.995 && c.volume() / v < 1.005, 'volume'); assert.ok(a.every((q, i) => Math.abs(q - c.radii[i]) < 0.03), 'stays as it was left');
});

test('however it is hauled about, it is one solid lump: no holes, no strands', () => {
  c.reset(); const v = c.volume(), R = rng(4);
  for (let round = 0; round < 25; round++) {
    const p = () => [R() * 7 - 3.5, R() * 7 - 3.5, R() * 5 - 2.5], a = [p(), p(), p(), p()], b = [p(), p(), p(), p()];
    for (let i = 0; i < 24; i++) { for (let k = 0; k < 4; k++) { const q = a[k].map((s, j) => s + (b[k][j] - s) * i / 24); finger(k, q, q.map(s => s * 2), 0.5 + 0.3 * k); } c.w.setColliders(4); c.step(1 / 60); }
  }
  rest(40); let lo = 9, hi = 0; for (const r of c.radii) { assert.ok(Number.isFinite(r)); lo = Math.min(lo, r); hi = Math.max(hi, r); }
  console.log({ thinnest: lo, furthest: hi, volume: c.volume() / v }); assert.ok(lo > 0.9 && hi < 5); assert.ok(Math.abs(c.volume() / v - 1) < 0.02);
  const { verts } = c.mesh(); for (let k = 0; k < verts.length; k += 70) for (const t of [0.2, 0.5, 0.8, 0.9]) assert.ok(c.w.density(...[0, 1, 2].map(j => CENTER[j] + (verts[k + j] - CENTER[j]) * t)) > 1.25, 'full from the middle to the surface');
});

test('performance on this machine', () => {
  c.reset(); for (let k = 0; k < 24; k++) finger(k, [-1, 3, k / 12 - 1], [1, 3, k / 12 - 1], 1.2); c.w.setColliders(24);
  let t = performance.now(); for (let i = 0; i < 60; i++) c.step(1 / 60); const s = (performance.now() - t) / 60; t = performance.now(); for (let i = 0; i < 30; i++) c.mesh(false);
  console.log({ stepMs: s.toFixed(1), meshMs: ((performance.now() - t) / 30).toFixed(1) });
});

/** How far the worst point stands out from the points around it (cm), and the steepest step between two of them. */
function spikes() {
  const { verts: v, index } = c.mesh(), n = v.length / 10, q = i => [0, 1, 2].map(a => (v[i * 10 + a] - CENTER[a]) * CELL), R = Array.from({ length: n }, (_, i) => Math.hypot(...q(i))), near = R.map(() => new Set());
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) { near[index[t + k]].add(index[t + (k + 1) % 3]); near[index[t + (k + 1) % 3]].add(index[t + k]); }
  let out = 0, step = 0, far = 0; R.forEach((r, i) => { let m = 0; for (const j of near[i]) { m += R[j]; step = Math.max(step, Math.abs(r - R[j])); } out = Math.max(out, Math.abs(r - m / near[i].size)); far = Math.max(far, r); }); return { out, step, far };
}
test('squeezed hard from every side and hauled about, no spikes shoot out', () => {
  const R = rng(11); let worst = { out: 0, step: 0, far: 0 };
  const look = () => { const s = spikes(); for (const k in worst) worst[k] = Math.max(worst[k], s[k]); };
  for (const [shape, sides] of [['two', 2], ['four', 4], ['all', 6]]) {
    c.reset(); const v = c.volume();
    for (let round = 0; round < 6; round++) {
      const tilt = R() * 1.2 - 0.6, way = R() * 3 - 1.5;
      for (let i = 0; i < 60; i++) { // broad fingers closing until almost nothing is left uncovered
        const h = 4.4 - 2.6 * Math.min(1, i / 20), dx = way * i / 60; let o = 0;
        for (const [a, b, d] of [[1, 0, 2], [0, 1, 2], [2, 0, 1]].slice(0, sides / 2)) for (const sg of [1, -1]) for (const z of [-1.4, 0, 1.4]) {
          const p = [0, 0, 0], q = [0, 0, 0]; p[a] = q[a] = sg * h; p[b] = -2.2; q[b] = 2.2; p[d] = q[d] = z; p[a] += tilt; q[a] -= tilt; p[0] += dx; q[0] += dx; finger(o++, p, q, 1.5);
        }
        c.w.setColliders(o); c.step(1 / 60); if (i % 6 === 5) look();
      }
      rest(8); look();
    }
    rest(120); const back = c.volume() / v; assert.ok(Math.abs(back - 1) < 0.02, 'volume ' + back); console.log(shape, worst);
  }
  assert.ok(worst.out < 0.2, 'no point stands out'); assert.ok(worst.step < 0.6, 'no cliffs'); assert.ok(worst.far < 5.2, 'nothing shoots off');
});
