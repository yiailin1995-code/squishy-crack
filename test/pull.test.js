import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, ORDER } from '../src/kinds.js';
import { MOST } from '../src/stretch.js';
import { core, opened, pair, reach, uneven } from './phone.js';

for (const id of ORDER) test(`${id}: it can be pulled again and again, any way, and squeezed back into one round lump`, () => {
  const p = opened(id), far = MOST * KINDS[id].pull;
  for (const deg of [0, 90, 45, 135, 135, 20]) { // the same way twice as well
    p.run(12, () => pair(1.1, deg)); const before = p.last.layers.length ? reach(p.verts, deg) : 0, was = p.last.held; p.run(26, u => pair(1.1 + 1.9 * u, deg)); p.run(8, () => pair(3, deg));
    assert.ok(p.last.held && p.last.held !== was, 'a pull of its own'); const own = p.last.layers.at(-1); assert.ok(own.d > Math.min(1.5, far * 0.85), `${deg}: this pull gives ${own.d}`); assert.ok(Math.abs(own.u[0] * Math.cos(deg * Math.PI / 180) + own.u[1] * Math.sin(deg * Math.PI / 180)) > 0.99);
    const now = reach(p.verts, deg); assert.ok(now > before - 0.5 && now > 3.6, `${deg}: ${now} from ${before}`); assert.ok(now < 3.6 + MOST + 0.6, `not without end: ${now}`); assert.ok(p.last.layers.length <= 6); p.up(4);
  }
  p.run(12, () => pair(3, 20)); p.run(35, u => pair(3 - 2.2 * u, 20)); p.up(3); p.run(35, u => pair(3.8 - 2.2 * u, 110)); p.up(40);
  assert.ok(p.last.pulled < 0.1, `gathered: ${p.last.pulled}`); const round = uneven(p.verts); assert.ok(round < 1.2, `round: ${round}`); const v = core.volume() / core.total; assert.ok(v > 0.97 && v < 1.1, `volume ${v}`);
  p.up(150); assert.ok(uneven(p.verts) < 1.2, 'and it stays a ball'); assert.ok([...p.verts].every(Number.isFinite));
});
