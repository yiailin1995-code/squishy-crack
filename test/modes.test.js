import test from 'node:test';
import assert from 'node:assert/strict';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';
import { KINDS } from '../src/kinds.js';
import { breath, IN, OUT } from '../src/breath.js';
import { frameOf } from '../src/record.js';

const core = createCore(); block.init(core);
// two thumbs on the face you see, as in mouse play. z: how deep; pull: how far the hands want it drawn out
const play = (z, pull = null, calm = false) => block.frame({ dt: 1 / 60, calm, pull, tips: z === null ? [] : [1, -1].map(m => ({ p: [m * 0.8, 0, z], r: 0.74, press: true, limit: 0.8, force: 1.5 })), colliders: new Float32Array(z === null ? [] : [1, -1].flatMap(m => [m * 0.8, 0, z + 2, 0.8, m * 0.8, 0, z, 0.72, 0, 0.5])), origin: [0, 0, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -6 } });
const squeeze = () => { let r, main = 0, snaps = 0; for (let i = 0; i < 90; i++) { r = play(3.2 - 2.35 * Math.min(1, i / 45)); main += r.events.filter(e => e.main).length; snaps += r.events.filter(e => !e.tick).length; } return { r, main, snaps }; };
const front = () => core.surface([0.8, 0, 2]).r, rest = n => { let r; for (let i = 0; i < n; i++) r = play(null); return r; };

// no toy on the tray is jelly at the moment; the filling can still do it
KINDS.jelly = { ...KINDS.mochi, wobble: 21, recoil: 5, back: 0, drag: 13 };
test('jelly shakes when let go: it goes past its shape and comes back', () => {
  block.reset(5, 'jelly'); squeeze(); let turns = 0, was = front(), dir = 1; for (let i = 0; i < 70; i++) { play(null); const now = front(), d = Math.sign(now - was); if (Math.abs(now - was) > 2e-3 && d !== dir) { turns++; dir = d; } was = now; } assert.ok(turns >= 2, `${turns} turns`);
});
test('dough draws out far and creeps back; a toy with little pull hardly stretches', () => {
  KINDS.stiff = { ...KINDS.classic, pull: 0.25 }; const pull = id => { block.reset(5, id); squeeze(); let r; for (let i = 0; i < 90; i++) r = play(0.9, 3.6); return r.pulled; };
  assert.ok(pull('stiff') < 1); assert.ok(pull('mochi') > 2.8); assert.ok(rest(240).pulled < 0.2);
});
test('calm mode: any toy slowly takes its shape again', () => { block.reset(5, 'classic'); const whole = front(); squeeze(); for (let i = 0; i < 700; i++) play(null, null, true); assert.ok(whole - front() < 0.15, `${whole - front()}`); });
test('breathing: opens for the in-breath, closes for the longer out-breath, counts whole breaths', () => {
  assert.ok(!breath(1).out && breath(IN + 1).out); assert.ok(breath(IN - 0.01).open > 0.99 && breath(IN + OUT - 0.01).open < 0.01); assert.equal(breath((IN + OUT) * 3 + 1).count, 3);
});
test('a clip is upright, undistorted, and stays inside the picture whatever the screen', () => {
  for (const [w, h] of [[1920, 1080], [800, 1000], [390, 844], [300, 900]]) for (const x of [0, 0.5, 1]) { const f = frameOf(w, h, x * w); assert.ok(f.sx >= 0 && f.sx + f.sw <= w + 0.01 && f.sy >= -0.01 && f.sy + f.sh <= h + 0.01); assert.ok(Math.abs(f.sw / f.sh - 720 / f.dh) < 1e-6); assert.ok(f.dh <= 1280.01); }
});
