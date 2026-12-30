import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera } from 'three';
import { createTouch, FINGERS } from '../src/touch.js';
import { createJiggle } from '../src/jiggle.js';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';
import { KINDS, ORDER } from '../src/kinds.js';

globalThis.addEventListener ??= () => {};
const core = createCore(); block.init(core);
/** Fingers on a phone, playing with the real thing. x, y in cm from the toy's resting place. */
function phone(id = 'classic', seed = 5) {
  const on = {}, canvas = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }), setPointerCapture() {} };
  const cam = new PerspectiveCamera(26, 0.5, 5, 140); cam.position.set(0, 0, 36.4); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const cm = 800 / (2 * 35.4 * Math.tan(13 * Math.PI / 180));
  const K = KINDS[id], H = K.shape.half, touch = createTouch(canvas, cam), origin = { x: 0, y: 0 }, down = new Set(); block.reset(seed, id); let last = null;
  const e = (k, p) => ({ pointerId: k, pointerType: 'touch', button: 0, clientX: 200 + p[0] * cm, clientY: 400 - p[1] * cm });
  const P = {
    touch, origin, events: [], send: (type, k, p = [0, 0]) => on[type](e(k, p)), get last() { return last; },
    run(n, at) {
      for (let i = 0; i < n; i++) {
        (at ? at(n > 1 ? i / (n - 1) : 1) : []).forEach((p, k) => { if (p) { P.send(down.has(k) ? 'pointermove' : 'pointerdown', k, p); down.add(k); } else if (down.delete(k)) P.send('pointerup', k); });
        const s = touch.update(1 / 60, { H, origin, long: last?.pulled, way: last?.way, neck: K.grip, soft: K.drag }), k = 1 - Math.exp(-(s.count ? 30 : 9) / 60); origin.x += (s.shift.x - origin.x) * k; origin.y += (s.shift.y - origin.y) * k;
        last = block.frame({ dt: 1 / 60, tips: s.tips.map(t => t && { ...t }), colliders: new Float32Array(0), pull: s.pull, way: s.way, stick: true, floor: H[2], origin: [origin.x, origin.y, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -H[2] } }); P.events.push(...last.events);
      }
      return last;
    },
    up(n = 1) { for (const k of [...down]) { P.send('pointerup', k); down.delete(k); } return P.run(n); },
  };
  return P;
}
const at = d => core.surface(d).r, wide = v => { let x = 0, y = 0; for (let o = 0; o < v.length; o += 10) { x = Math.max(x, Math.abs(v[o] - 40) / 4); y = Math.max(y, Math.abs(v[o + 1] - 36) / 4); } return [x, y]; };

for (const id of ORDER) test(`${id}: one finger presses in where it touches; a tap breaks nothing, a longer press does`, () => {
  const p = phone(id), bare = KINDS[id].bare, whole = at([0.6, 0.4, 2]); p.run(5, () => [[0.6, 0.4]]); assert.ok(!p.events.some(e => e.main), 'a tap'); p.up(20);
  const n = p.events.length; p.run(15); assert.equal(p.events.length, n, 'silent when nobody touches it');
  p.run(75, () => [[0.6, 0.4]]); if (!bare) assert.ok(p.events.some(e => e.main), 'breaks'); assert.ok(at([0.6, 0.4, 2]) < whole - 0.5, `dent ${whole - at([0.6, 0.4, 2])}`);
  assert.ok(at([0.6, 0.4, 2]) < at([-1.4, -1.2, 1.5]), 'deepest under the finger'); const v = core.volume() / core.total; assert.ok(v > 0.97 && v < 1.1, `volume ${v}`);
});
test('two fingers closing from the sides squash it between them: narrower one way, longer the other', () => {
  const p = phone('mochi'); let r = p.run(5); const [x0, y0] = wide(r.verts ?? core.mesh(false).verts); r = p.run(60, u => [[-3.6 + 2.1 * u, 0], [3.6 - 2.1 * u, 0]]);
  assert.equal(r.pulled, 0, 'closing pulls nothing'); const [, y] = wide(core.mesh(false).verts), side = at([1, 0, 0]); assert.ok(side < x0 - 0.8, `side ${side} of ${x0}`); assert.ok(y > y0 + 0.25, `length ${y} from ${y0}`); assert.ok([...core.mesh(false).verts].every(Number.isFinite));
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
  p.touch.drop(); p.run(2); assert.equal(p.touch.state.count, 0); assert.ok(p.touch.state.tips.every(t => !t)); assert.equal(p.touch.state.pull, null);
});
test('let go, mochi shakes a few times and settles; a hard toy hardly does', () => {
  const shake = K => { const j = createJiggle(); for (let i = 0; i < 40; i++) j.update(1 / 60, 1, { x: 1, y: 0 }, K); const pressed = j.spread; let turns = 0, was = j.spread, dir = 0, least = 0; for (let i = 0; i < 180; i++) { j.update(1 / 60, 0, { x: 0, y: 0 }, K); const d = Math.sign(j.spread - was); if (d !== dir) { turns++; dir = d; } was = j.spread; least = Math.min(least, was); } return { pressed, turns, least, end: Math.abs(was) }; };
  const m = shake(KINDS.mochi), c = shake(KINDS.choco); assert.ok(m.pressed > 0.04 && m.least < -0.02 && m.turns >= 4 && m.end < 2e-3, JSON.stringify(m)); assert.ok(c.pressed < 0.01 && c.least > -0.008);
});
