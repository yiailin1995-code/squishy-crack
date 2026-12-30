import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';
import { BLOCK, CELL, CENTER, EGG } from '../src/shape.js';
import { KINDS } from '../src/kinds.js';

const core = createCore(); block.init(core);
const play = (z, x = 0) => block.frame({ dt: 1 / 60, calm: false, pull: null, tips: z === null ? [] : [1, -1].map(m => ({ p: [x + m * 0.8, 0, z], r: 0.74, press: true, limit: 0.8, force: 1.5 })), colliders: new Float32Array(z === null ? [] : [1, -1].flatMap(m => [x + m * 0.8, 0, z + 2, 0.8, x + m * 0.8, 0, z, 0.72, 0, 0.5])), origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -6 } });
/** One squeeze like a mouse press; returns the last frame. */
const squeeze = (x = 0) => { let r; for (let i = 0; i < 70; i++) r = play(3.55 - 2.4 * Math.min(1, i / 35), x); for (let i = 0; i < 12; i++) play(1.15 + i * 0.2, x); return r; };
const size = r => { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let o = 0; o < r.verts.length; o += 10) for (let a = 0; a < 3; a++) { const v = (r.verts[o + a] - CENTER[a]) * CELL; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return hi.map((v, a) => v - lo[a]); };
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

test('it is egg shaped: longer than wide, round across, blunter at one end', () => {
  const at = (...d) => Math.hypot(...EGG.onSurface(d)); const long = at(1, 0, 0) + at(-1, 0, 0), wide = at(0, 1, 0) * 2; assert.ok(long / wide > 1.35 && long / wide < 1.5, `${long / wide}`);
  const half = x => { let y = 0; while (EGG.field(x, y, 0) < 1) y += 0.01; return y; }; assert.ok(half(2.4) > half(-2.4) * 1.05, `${half(2.4)} ${half(-2.4)}`);
  for (const d of [[1, 0.3, 0.2], [-1, 0.5, -0.4], [0.1, -1, 0.6]]) for (const S of [EGG, BLOCK]) { const p = S.onSurface(d); assert.ok(Math.abs(S.sdf(...p)) < 1e-6); assert.ok(S.sdf(...p.map(v => v * 1.1)) > 0.1 && S.sdf(...p.map(v => v * 0.9)) < -0.1); }
});
test('switching toys refills the right shape', () => {
  const total = id => { block.reset(3, id); return core.total; }; const a = total('classic'), b = total('egg'); assert.ok(Math.abs(a - b) > 0.5); assert.equal(total('choco'), a); assert.ok(Math.abs(total('mochi') - a) > 0.5, 'mochi has a shape of its own'); assert.equal(total('egg'), b); assert.equal(total('classic'), a);
});
test('squeezed, it spreads flat, the yolk comes out where nothing presses, and the shell stays in the bag', () => {
  block.reset(5, 'egg'); const before = size(play(4)); let r = squeeze(); const y1 = mean(r.yolk); assert.ok(r.cracked && r.broken > 0.2 && r.broken < 0.7, `opens only partly: ${r.broken}`); assert.ok(y1 > 0.02, `yolk ${y1}`);
  const under = core.yolkAt([0.8, 0, 2]), round = Math.max(...[[0, 2, 1], [0, -2, 1], [2, 1, 1], [-2, 1, 1]].map(d => core.yolkAt(d))); assert.ok(round > under, `round the thumbs ${round}, under them ${under}`);
  for (const x of [1.4, -1.4, 0]) r = squeeze(x); const after = size(r); console.log('size', before.map(v => v.toFixed(1)).join('×'), '→', after.map(v => v.toFixed(1)).join('×'), 'yolk', y1.toFixed(2), mean(r.yolk).toFixed(2)); assert.ok(after[0] * after[1] > before[0] * before[1] * 1.1, 'wider'); assert.ok(mean(r.yolk) > y1);
  for (let i = 0; i < 78; i++) assert.ok(Math.hypot(...r.shards.slice(i * 12, i * 12 + 3)) < 6, 'no bit of shell falls out');
});
test('kneaded for long enough it becomes one colour, with the shell ground in; left alone nothing goes on mixing', () => {
  block.reset(6, 'egg'); let r, n = 0; do { r = squeeze([0, 1.4, -1.4, 0.7, -0.7][n % 5]); n++; } while (r.mixed < 1 && n < 30); console.log('squeezes until mixed', n, 'broken', r.broken.toFixed(2)); assert.ok(n > 5 && n < 30, `${n} squeezes`); assert.ok(r.broken > 0.9, `${r.broken}`);
  let out = 0; for (let i = 0; i < 78; i++) { const p = [...r.shards.slice(i * 12, i * 12 + 3)]; if (Math.hypot(...p) > core.surface(p).r + 0.02) out++; } assert.ok(out < 20, `${out} bits still on top`); const v = core.volume() / core.total; assert.ok(v > 0.97 && v < 1.1, `volume ${v}`);
  block.reset(6, 'egg'); squeeze(); for (let i = 0; i < 30; i++) r = play(null); const m = r.mixed; for (let i = 0; i < 60; i++) r = play(null); assert.equal(r.mixed, m);
});
test('the other toys have neither yolk nor bag', () => { for (const id of ['classic', 'choco', 'mochi']) { block.reset(5, id); const r = squeeze(); assert.ok(!KINDS[id].yolk && !KINDS[id].layers && !KINDS[id].bag); if (!KINDS[id].flour) assert.equal(r.yolk, undefined); assert.equal(r.mixed, 0); } });
test('mochi is floured: it rubs off where the fingers press, stays on elsewhere, and a fresh one is white again', () => {
  block.reset(5, 'mochi'); assert.ok(Math.max(...play(4).yolk) < 1e-6, 'floured all over at first'); const y = squeeze().yolk, n = y.length; let bare = 0, white = 0; for (const v of y) { if (v > 0.4) bare++; if (v < 0.1) white++; } console.log('flour gone', (bare / n).toFixed(2), 'still on', (white / n).toFixed(2));
  assert.ok(bare / n > 0.02, `rubbed off ${bare / n}`); assert.ok(white / n > 0.3, `left on ${white / n}`); block.reset(6, 'mochi'); assert.ok(Math.max(...play(4).yolk) < 1e-6);
});
