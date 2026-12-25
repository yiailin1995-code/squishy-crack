import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';
import { KINDS, ORDER } from '../src/kinds.js';

const core = createCore(); block.init(core);
// two thumbs on the face you see, as in mouse play. z: how deep; pull: how far the hands want it drawn out
const play = (z, pull = null, calm = false) => block.frame({ dt: 1 / 60, calm, pull, tips: z === null ? [] : [1, -1].map(m => ({ p: [m * 0.8, 0, z], r: 0.74, press: true, limit: 0.8, force: 1.5 })), colliders: new Float32Array(z === null ? [] : [1, -1].flatMap(m => [m * 0.8, 0, z + 2, 0.8, m * 0.8, 0, z, 0.72, 0, 0.5])), origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -6 } });
const squeeze = () => { let r, main = 0, snaps = 0; for (let i = 0; i < 90; i++) { r = play(3.2 - 2.35 * Math.min(1, i / 45)); main += r.events.filter(e => e.main).length; snaps += r.events.filter(e => !e.tick).length; } return { r, main, snaps }; };
const front = () => core.surface([0.8, 0, 2]).r, rest = n => { let r; for (let i = 0; i < n; i++) r = play(null); return r; };

for (const id of ORDER) test(`${id}: gives under the thumbs, keeps its volume, stays finite`, () => {
  block.reset(5, id); const K = KINDS[id], whole = front(), first = play(3.4); assert.equal(first.cracked, K.bare);
  const { r, main, snaps } = squeeze(); assert.ok(front() < whole - 0.4, `dented ${whole - front()}`); assert.ok(K.bare ? snaps === 0 : main >= 1, `breaks ${main}`);
  const end = rest(120), v = core.volume() / core.total; assert.ok(v > 0.97 && v < 1.1, `volume ${v}`); assert.ok(r.verts.every(Number.isFinite) && end.shards.every(Number.isFinite));
  const left = whole - front(); console.log(id, 'dent left', left.toFixed(3), 'broken', r.broken.toFixed(2), 'snaps', snaps); if (K.wobble || K.back) assert.ok(left < 0.09, `springs back: ${left}`); else assert.ok(left > 0.1, `keeps the dent: ${left}`);
  assert.ok(rest(20).activity < 0.02, 'silent when nobody touches it');
});
