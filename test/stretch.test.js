import test from 'node:test';
import assert from 'node:assert/strict';
import { createLayers, createStretch, GRIP, MOST } from '../src/stretch.js';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';

test('drawing out keeps every bit of clay, can be undone, and turns the surface correctly', () => {
  for (const u of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.6, 0.8, 0], [0.48, -0.6, 0.64]]) for (const d of [0, 1, MOST]) {
    const s = createStretch(); s.u = u; s.d = d;
    for (const p of [[0.3, 1, -0.5], [-1.2, 0.4, 1.4], [2.5, -1, 0.2], [0, 0.8, 0.8]]) {
      const q = s.in(s.out(p)); assert.ok(q.every((v, i) => Math.abs(v - p[i]) < 1e-4));
      const h = 1e-4, J = [0, 1, 2].map(i => { const u = [...p], v = [...p]; u[i] += h; v[i] -= h; const A = s.out(u), B = s.out(v); return A.map((x, k) => (x - B[k]) / (2 * h)); });
      const det = J[0][0] * (J[1][1] * J[2][2] - J[1][2] * J[2][1]) - J[0][1] * (J[1][0] * J[2][2] - J[1][2] * J[2][0]) + J[0][2] * (J[1][0] * J[2][1] - J[1][1] * J[2][0]); assert.ok(Math.abs(det - 1) < 1e-3, `volume ${det}`);
      const n = [0.6, 0.64, 0.48], t = [0.8, -0.48, -0.36], m = s.normal(p, n), T = [0, 1, 2].map(k => t[0] * J[0][k] + t[1] * J[1][k] + t[2] * J[2][k]); assert.ok(Math.abs(T.reduce((x, v, k) => x + v * m[k], 0)) < 1e-2, 'still square to the surface');
    }
  }
});

test('pulls on top of one another still lose no clay, can be undone, and the mesh drawn at once agrees', () => {
  const L = createLayers().set([{ u: [1, 0, 0], g: 1.9, d: 2 }, { u: [0, 1, 0], g: 1.55, d: 3 }, { u: [0.6, -0.8, 0], g: 2.6, d: 1.2 }]), C = [40, 36, 26];
  for (const p of [[0.3, 1, -0.5], [-1.2, 0.4, 1.4], [2.5, -1, 0.2], [-2.2, 1.9, 0.8]]) {
    const q = L.out(p); assert.ok(L.in(q).every((v, i) => Math.abs(v - p[i]) < 2e-3), `${L.in(q)} from ${p}`);
    const h = 1e-4, J = [0, 1, 2].map(i => { const u = [...p], v = [...p]; u[i] += h; v[i] -= h; const A = L.out(u), B = L.out(v); return A.map((x, k) => (x - B[k]) / (2 * h)); });
    const det = J[0][0] * (J[1][1] * J[2][2] - J[1][2] * J[2][1]) - J[0][1] * (J[1][0] * J[2][2] - J[1][2] * J[2][0]) + J[0][2] * (J[1][0] * J[2][1] - J[1][1] * J[2][0]); assert.ok(Math.abs(det - 1) < 1e-3, `volume ${det}`);
    const n = [0.6, 0.64, 0.48], m = L.normal(p, n), v = new Float32Array([...p.map((x, i) => x / 0.25 + C[i]), ...n, 0, 0, 0, 1]), low = L.draw(v, 0.25, C, [0, 0, -1]);
    assert.ok(q.every((x, i) => Math.abs((v[i] - C[i]) * 0.25 - x) < 1e-4), 'same place'); assert.ok(m.every((x, i) => Math.abs(v[3 + i] - x) < 1e-4), 'same way round'); assert.ok(Math.abs(low - Math.max(0, -q[2])) < 1e-4);
  }
  assert.equal(createLayers().d, 0); assert.deepEqual(createLayers().out([1, 2, 3]), [1, 2, 3]);
});

test('held by both hands and pulled apart it gets long and thin, stays so when let go, and can be pushed back', () => {
  const core = createCore(); block.init(core); block.reset(3); let r, snaps = 0;
  const go = (close, pull, n) => { for (let i = 0; i < n; i++) { const tips = [], d = r?.pulled || 0; for (const m of [1, -1]) { for (const sg of [-1, 1]) tips.push({ p: [m * (GRIP + d), sg * (3.6 - 2.6 * close), 1.2], r: 0.65, press: true, deep: 2 }); tips.push(null, null, null); }
    const caps = []; for (const t of tips) if (t) caps.push(t.p[0], Math.sign(t.p[1]) * (Math.max(1.9, Math.abs(t.p[1])) + 0.8), 1.2, 1.5, t.p[0], Math.sign(t.p[1]) * (Math.max(1.9, Math.abs(t.p[1])) + 0.8), -1.2, 1.5, 0, 1);
    r = block.frame({ dt: 1 / 30, tips: close === null ? tips.map(() => null) : tips, colliders: new Float32Array(close === null ? [] : caps), pull, origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [{ o: [0, 0, 0], d: [0, 1, 0] }, { o: [0, 0, 0], d: [1, 0, 0] }], plate: { n: [0, 0, 1], d: -6 } }); snaps += r.events.length; } return r; };
  go(0, null, 5); go(0.5, 3, 10); assert.equal(r.pulled, 0, 'an unbroken block does not stretch');
  for (let k = 0; k < 4; k++) { for (let i = 0; i <= 20; i++) go(i / 20, null, 1); go(0, null, 15); }
  for (let i = 0; i <= 20; i++) go(i / 20, null, 1); const [thick, long] = r.hits; snaps = 0;
  for (let i = 0; i < 40; i++) go(1, Math.min(3.4, i * 0.12), 1); const loud = r.activity; go(1, 3.4, 30); const [thin, longer] = r.hits; console.log({ thick, thin, long, longer, pulled: r.pulled, snaps, broken: r.broken, loud });
  assert.ok(longer > long + 2, 'longer'); assert.ok(thin < thick * 0.7 && thin > 0.4, 'thinner in the middle, not gone'); assert.ok(loud > 0.2, 'pulling is heard'); assert.ok(r.activity < 0.05, 'quiet once it stops');
  assert.ok([...r.shards].every(Number.isFinite)); const d = r.pulled; go(null, null, 60); assert.ok(Math.abs(r.pulled - d) < 0.01, 'clay does not spring back');
  go(1, 0, 60); assert.ok(r.pulled < 0.1, 'pushed together again');
});
