import test from 'node:test';
import assert from 'node:assert/strict';
import { FINGERS } from '../src/touch.js';
import { createJiggle } from '../src/jiggle.js';
import { KINDS, ORDER } from '../src/kinds.js';
import { rng } from '../src/shape.js';
import { at, core, opened, pair, phone, reach } from './phone.js';

for (const id of ORDER) test(`${id}: one finger presses in where it touches; a tap breaks nothing, a longer press does`, () => {
  const p = phone(id), bare = KINDS[id].bare, whole = at([0.6, 0.4, 2]); p.run(5, () => [[0.6, 0.4]]); assert.ok(!p.events.some(e => e.main), 'a tap'); p.up(20);
  const n = p.events.length; p.run(15); assert.equal(p.events.length, n, 'silent when nobody touches it');
  p.run(75, () => [[0.6, 0.4]]); if (!bare) assert.ok(p.events.some(e => e.main), 'breaks'); assert.ok(at([0.6, 0.4, 2]) < whole - 0.5, `dent ${whole - at([0.6, 0.4, 2])}`);
  assert.ok(at([0.6, 0.4, 2]) < at([-1.4, -1.2, 1.5]), 'deepest under the finger'); const v = core.volume() / core.total; assert.ok(v > 0.97 && v < 1.1, `volume ${v}`);
});
test('two fingers closing from the sides squeeze it: it gives way under them', () => {
  const p = phone('mochi'); p.run(2); const x0 = reach(p.verts, 0); p.run(50, u => pair(3.6 - 1.7 * u, 0)); assert.equal(p.last.pulled, 0, 'closing pulls nothing'); const x = reach(p.verts, 0); assert.ok(x < x0 - 0.4, `${x} of ${x0}`); assert.ok(p.verts.every(Number.isFinite));
});
test('no need to lift the fingers: out, in, out again; and one finger can pull one way after another', () => {
  const p = phone('mochi'); p.run(15, () => pair(1.1, 0)); for (let k = 0; k < 3; k++) { p.run(26, u => pair(1.1 + 1.9 * u, 0)); const out = p.last.pulled; assert.ok(out > 1.2, `out ${k}: ${out}`); p.run(26, u => pair(3 - 1.9 * u, 0)); assert.ok(p.last.pulled < out * 0.45, `in ${k}: ${p.last.pulled}`); }
  const q = phone('mochi'); for (const deg of [0, 120, 240]) { const at = r => [pair(r, deg)[1]]; q.run(14, () => at(1.2)); q.run(35, u => at(1.2 + 2.6 * u)); const l = q.last.layers.at(-1); assert.ok(l.d > 0.7, `${deg}: ${l.d}`); assert.ok(l.u[0] * Math.cos(deg * Math.PI / 180) + l.u[1] * Math.sin(deg * Math.PI / 180) > 0.95); q.up(5); }
});
test('however wildly it is pulled about it stays one lump of the same size, within reach', () => {
  const R = rng(7), p = opened('classic'); let most = 0, slow = 0;
  for (let k = 0; k < 26; k++) { const n = 1 + (R() * 3 | 0), from = Array.from({ length: n }, () => [R() * 6 - 3, R() * 6 - 3]), to = from.map(() => [R() * 8 - 4, R() * 10 - 5]); p.run(6 + R() * 20 | 0, u => from.map((f, i) => f.map((v, a) => v + (to[i][a] - v) * u))); if (R() < 0.6) p.up(1 + R() * 5 | 0); assert.ok(p.verts.every(Number.isFinite) && p.last.shards.every(Number.isFinite)); for (const d of [0, 45, 90, 135, 180, 225, 270, 315]) most = Math.max(most, reach(p.verts, d)); slow = Math.max(slow, p.last.layers.length); }
  const v = core.volume() / core.total; console.log('furthest', most.toFixed(1), 'pulls at once', slow, 'volume', v.toFixed(3)); assert.ok(most < 8.5, `${most}`); assert.ok(slow <= 8); assert.ok(v > 0.97 && v < 1.1);
});
test('two fingers opening draw it out the way they go, and the clay keeps up with them; mochi creeps back when let go', () => {
  for (const [x, y] of [[1, 0], [0, 1], [0.7, 0.7], [-0.6, 0.8]]) {
    const p = phone('mochi'); p.run(25, () => [[-x, -y], [x, y]]); assert.equal(p.last.pulled, 0, 'holding still pulls nothing');
    const r = p.run(45, u => [[-x * (1 + 2 * u), -y * (1 + 2 * u)], [x * (1 + 2 * u), y * (1 + 2 * u)]]); assert.ok(r.pulled > 1.6, `${x},${y}: ${r.pulled}`); const l = Math.hypot(x, y); assert.ok(Math.abs(r.way[0] * x + r.way[1] * y) / l > 0.99, `way ${r.way}`);
    p.up(240); assert.ok(p.last.pulled < 0.15, `back ${p.last.pulled}`); assert.ok(Math.hypot(p.origin.x, p.origin.y) < 0.01);
  }
});
test('a long lump swings round with the fingers', () => {
  const p = phone('mochi'); p.run(25, () => [[-1, 0], [1, 0]]); p.run(40, u => [[-1 - 2 * u, 0], [1 + 2 * u, 0]]);
  const r = p.run(60, u => { const a = u * 1.2; return [[-3 * Math.cos(a), -3 * Math.sin(a)], [3 * Math.cos(a), 3 * Math.sin(a)]]; }); assert.ok(r.pulled > 1.5); assert.ok(Math.abs(r.way[0] * Math.cos(1.2) + r.way[1] * Math.sin(1.2)) > 0.97, `${r.way}`);
});
test('one thumb is enough: dragging outwards draws it out from that side while the far end stays, dragging inwards gathers it', () => {
  const p = phone('mochi'); p.run(25, () => [[1, 0]]); p.run(45, u => [[1 + 2.6 * u, 0]]); p.run(15, () => [[3.6, 0]]); const d = p.last.pulled; assert.ok(d > 0.8, `out ${d}`);
  assert.ok(Math.abs(p.origin.x - d) < 0.45, `the middle has moved ${p.origin.x}, half as far as the end`); p.run(45, u => [[3.6 - 2.6 * u, 0]]); assert.ok(p.last.pulled < 0.35, `in ${p.last.pulled}`);
  const q = phone('mochi'); q.run(25, () => [[1.5, 0]]); q.run(30, u => [[1.5 - 1.4 * u, 0]]); assert.equal(q.last.pulled, 0, 'inwards on a round lump only kneads');
});
test('held between two fingers it goes along with them, and comes to rest again', () => {
  const p = phone('mochi'); p.run(25, () => [[-1.2, 0], [1.2, 0]]); p.run(40, u => [[-1.2 + u, 1.5 * u], [1.2 + u, 1.5 * u]]); assert.ok(p.origin.x > 0.7 && p.origin.y > 1.1); p.up(60); assert.ok(Math.hypot(p.origin.x, p.origin.y) < 0.02);
});
test('any number of fingers can come and go; none gets stuck', () => {
  const p = phone('classic'); for (let k = 0; k < FINGERS + 2; k++) p.send('pointerdown', k, [k - 3, 0]); p.run(3); assert.equal(p.touch.state.count, FINGERS); assert.equal(p.touch.state.tips.filter(Boolean).length, FINGERS);
  p.send('pointercancel', 0); p.send('pointerup', 3); p.run(2); assert.equal(p.touch.state.count, FINGERS - 2); p.send('pointerdown', 9, [0, 1]); p.run(2); assert.equal(p.touch.state.tips.filter(Boolean).length, FINGERS - 1);
  p.touch.drop(); p.run(2); assert.equal(p.touch.state.count, 0); assert.ok(p.touch.state.tips.every(t => !t)); assert.equal(p.touch.state.grip, null);
});
test('let go, mochi shakes a few times and settles; a hard toy hardly does', () => {
  const shake = K => { const j = createJiggle(); for (let i = 0; i < 40; i++) j.update(1 / 60, 1, { x: 1, y: 0 }, K); const pressed = j.spread; let turns = 0, was = j.spread, dir = 0, least = 0; for (let i = 0; i < 180; i++) { j.update(1 / 60, 0, { x: 0, y: 0 }, K); const d = Math.sign(j.spread - was); if (d !== dir) { turns++; dir = d; } was = j.spread; least = Math.min(least, was); } return { pressed, turns, least, end: Math.abs(was) }; };
  const m = shake(KINDS.mochi), c = shake(KINDS.choco); assert.ok(m.pressed > 0.04 && m.least < -0.02 && m.turns >= 4 && m.end < 2e-3, JSON.stringify(m)); assert.ok(c.pressed < 0.01 && c.least > -0.008);
});
