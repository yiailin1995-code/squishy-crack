import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace, LEVELS } from '../src/pace.js';
import { createCameraHands } from '../src/controls.js';

test('while the camera is on, pictures come at an even 30 a second on 60 and 120 Hz screens', () => {
  for (const hz of [60, 120]) { const p = createPace(); let n = 0; for (let i = 0; i < hz * 2; i++) if (p.due(1000 + i * 1000 / hz)) n++; assert.ok(Math.abs(n / 2 - 30) <= 10 * (hz / 60 - 1) + 1, `${hz} Hz: ${n / 2}`); }
});
test('the picture gives way only when reading the hands stays slow, and never past the last level', () => {
  const p = createPace(); let t = 0; const go = (ms, n) => { let c = 0; for (let i = 0; i < n; i++) if (p.reading(ms, t += ms)) c++; return c; };
  assert.equal(go(65, 200), 0); assert.equal(go(600, 1), 0); assert.equal(go(65, 40), 0); assert.equal(p.level, 0, 'one hiccup is forgiven');
  assert.ok(go(200, 30) >= 1); go(400, 200); assert.equal(p.level, LEVELS.length - 1); go(45, 600); assert.ok(p.level < LEVELS.length - 1 && p.level >= 0, 'cooled down: the picture comes back'); p.reset(); assert.equal(p.level, 0);
});
test('a slow reading is not mistaken for a lost hand', () => {
  const c = createCameraHands(), hand = x => Array.from({ length: 21 }, (_, i) => ({ x: x + (i % 4) * 0.02, y: 0.4 + i * 0.01 })), w = Array.from({ length: 21 }, (_, i) => ({ x: (i % 4) * 0.01, y: i * 0.005, z: 0 })); let t = 1000;
  const feed = xs => c.feed({ time: t, w: 640, h: 480, image: xs.map(hand), world: xs.map(() => w), side: xs.map(() => 'Left') }, t);
  for (let i = 0; i < 20; i++) { t += 400; feed([0.2, 0.7]); } assert.ok(!c.lost('right', t + 390) && !c.lost('left', t + 390) && c.visible('left', t + 700));
  for (let i = 0; i < 5; i++) { t += 400; feed([0.2]); } assert.ok(c.lost('left', t) !== c.lost('right', t), 'one really is missing');
});
