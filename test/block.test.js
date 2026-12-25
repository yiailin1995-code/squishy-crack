import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';

// two hands pinching top and bottom, on every side of the block in turn
test('squeezed on every face it stays solid, bulges elsewhere, and sounds every time', async () => {
  const core = createCore(); block.init(core); block.reset(3);
  let turn = [0, 0, 0, 1], H, face = null, last, act = [], snaps = 0, most = 0;
  const frame = e => {
    const near = H[2] - 0.65, tips = [], caps = [], pads = [], rays = [];
    for (const m of [1, -1]) { for (const [sg, r] of [[-1, 0.74], [1, 0.62]]) {
      const i = tips.length % 5 + (m > 0 ? 0 : 5), f = face?.[rays.length] ?? H[1] * 0.97, hold = Math.min(Math.max(H[1] * 0.5 + 0.68, Math.min(Math.max(H[1] * 0.6 + 0.68, f * 0.6 + 0.7), f + r - 0.5)), f + r - 0.4), y = e < 0.14 ? f + r + 0.9 * (1 - e / 0.14) : f + r + (0.18 - f - r) * (e - 0.14) / 0.86, p = [m * H[0] * 0.5, sg * y, near], o = last?.offs[i] || [0, 0, 0], t = p.map((v, a) => v + o[a]);
      rays.push({ o: [p[0], 0, near], d: [0, sg, 0] }); tips.push({ p, r, press: true, deep: near + H[2] - 0.7 });
      caps.push(t[0] + m * 2, t[1] + sg * 0.8, t[2], 0.8, ...t, 0.6, 0, 0.5, t[0], sg * (Math.max(hold, sg * t[1]) + 1.55 - r), t[2], 1.55, t[0], sg * (Math.max(hold, sg * t[1]) + 1.55 - r), -H[2] + 0.7, 1.55, 0, 0.9); pads.push(caps.slice(-10));
    } tips.push(null, null, null); }
    for (const d of [0, 1]) for (const z of [0, 0.33, 0.67, 1]) { for (const p of [pads[d], pads[d + 2]]) for (let k = 0; k < 4; k++) caps.push(p[k] + (p[k + 4] - p[k]) * z); caps.push(0, 0); }
    last = block.frame({ dt: 1 / 60, tips: e === null ? tips.map(() => null) : tips, colliders: new Float32Array(e === null ? [] : caps), origin: [0, 0, 0], turn, rays, plate: { n: [0, 0, 1], d: -6 } });
    if (e !== null && e < 0.1 && last.hits?.every(v => v > 0.6)) face = last.hits; most = Math.max(most, core.packed); act.push(last.activity); snaps += last.events.length;
  };
  const wide = () => { const x = []; for (let i = 0; i < core.count; i++) x.push(core.P[i * core.STRIDE]); x.sort((a, b) => a - b); return (x[x.length * 0.99 | 0] - x[x.length * 0.01 | 0]) / 4; };
  // pieces still on the block with a hollow under them
  const hollow = () => { let bad = 0, all = 0; for (let i = 0; i < last.shards.length; i += 12) { const p = [...last.shards.slice(i, i + 3)], l = Math.hypot(...p); if (l > 4.6) continue; all++; if (l - core.surface(p).r > 0.6) bad++; } return bad / all; };
  const r2 = Math.SQRT1_2, log = [];
  for (const [q, h] of [[[0, 0, 0, 1], [2.75, 2.55, 1.85]], [[0, r2, 0, r2], [1.85, 2.55, 2.75]], [[0, 1, 0, 0], [2.75, 2.55, 1.85]], [[r2, 0, 0, r2], [2.75, 1.85, 2.55]]]) {
    turn = q; H = h; face = null; for (let i = 0; i < 10; i++) frame(i < 5 && last ? null : 0);
    for (let n = 0; n < (q === turn && q[0] ? 2 : 1); n++) {
      const w = wide(); act = []; for (let i = 0; i < 50; i++) frame(0.9 * i / 50); const a = act.reduce((x, y) => x + y) / 50, bulge = wide() - w, under = hollow();
      for (let i = 0; i < 40; i++) frame(0.9 * (1 - i / 40)); for (let i = 0; i < 70; i++) frame(0);
      let solid = 0, all = 0; for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) for (let z = -4; z <= 4; z++) { all++; if (core.w.density(40 + x, 36 + y, 26 + z) > 1.25) solid++; }
      log.push({ sound: +a.toFixed(2), bulge: +bulge.toFixed(2), solid: +(solid / all).toFixed(3), hollow: +Math.max(under, hollow()).toFixed(2), broken: +last.broken.toFixed(2) }); act = []; for (let i = 0; i < 20; i++) frame(0); assert.ok(Math.max(...act) < 0.05, 'quiet when nothing moves');
    }
  }
  console.log(log, 'snaps', snaps, 'hidden', most.toFixed(3)); assert.ok(most < 0.12, 'what is pressed in comes out: it does not vanish inside');
  for (const l of log) { assert.ok(l === log[0] || l.sound > 0.15, 'audible'); // the first squeeze is spent on the shell
    assert.ok(l.solid > 0.85, 'solid inside'); assert.ok(l.hollow < 0.15, 'nothing hangs over a hollow'); }
  assert.ok(log[0].broken > 0.03 && log[0].broken < 0.35, 'the first squeeze opens only a part'); assert.ok(log[4].broken > log[0].broken + 0.2, 'more goes each time');
  assert.ok(log[0].bulge + log[1].bulge > 0.1, 'the first squeeze pushes clay out sideways');
});

test('resting a finger on the shell, or a jumpy camera reading, does not break it; a firm push does', () => {
  const core = createCore(); block.init(core); block.reset(2);
  const at = y => block.frame({ dt: 1 / 60, tips: [{ p: [0.5, y, 1], r: 0.65, press: true, limit: 1.35 }], colliders: new Float32Array(), origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -6 } });
  for (let i = 0; i < 60; i++) at(3.6); for (let i = 0; i < 90; i++) at(3.1 - 0.9 * Math.min(1, i / 30)); assert.equal(at(2.2).cracked, false, 'leaning on it');
  at(0.5); at(0.5); at(0.5); at(0.5); for (let i = 0; i < 30; i++) at(2.4); assert.equal(at(2.4).cracked, false, 'one wild reading, about 65 ms');
  for (let i = 0; i < 30; i++) at(2.4 - i * 0.05); assert.equal(at(0.9).cracked, true, 'pushed');
});

test('hairlines come before the break, and taking a finger away breaks nothing', () => {
  const core = createCore(); block.init(core); block.reset(4); let y = 3.6, r, main = 0, hair = 0;
  const go = (to, n) => { const from = y; for (let i = 1; i <= n; i++) { y = from + (to - from) * i / n; r = block.frame({ dt: 1 / 60, tips: [{ p: [0.5, y, 1], r: 0.65, press: true, limit: 1.35 }], colliders: new Float32Array([0.5, y + 2, 1, 0.8, 0.5, y, 1, 0.6, 0, 0.5]), origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -6 } }); for (const e of r.events) if (e.main) main++; else if (!r.cracked) hair++; } };
  go(2.1, 40); assert.ok(!r.cracked && hair >= 1 && hair <= 3, `${hair} warning ticks`); go(0.6, 50); assert.ok(main >= 1); go(0.6, 30);
  for (let k = 0; k < 4; k++) { main = 0; go(3.8, 25); go(3.8, 30); assert.equal(main, 0, 'leaving'); go(0.8, 40); go(0.8, 20); }
});
