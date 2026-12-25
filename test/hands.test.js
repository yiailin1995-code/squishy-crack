import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { sdf, rng, EGG } from '../src/shape.js';
import { createCameraHands, createPointer, readPose, startPose } from '../src/controls.js';

// a flat hand, palm centred on (x, y) cm in the user's view, as a 640×480 webcam 60 cm wide would report it
const seen = (x, y, m = 1) => { const p = []; for (let i = 0; i < 21; i++) p.push(i === 0 ? [0, -5] : [(((i - 1) / 4 | 0) - 2) * 1.6 * -m, ((i - 1) % 4) * 2 + 1]); return { image: p.map(q => ({ x: 0.5 - (q[0] + x) / 60, y: 0.5 - (q[1] + y) / 45 })), world: p.map(q => ({ x: -q[0] / 100, y: -q[1] / 100, z: 0 })) }; };
const feed = (c, t, hs) => { const s = hs.map(h => seen(...h)); c.feed({ time: t, w: 640, h: 480, image: s.map(a => a.image), world: s.map(a => a.world), side: hs.map(() => 'Left') }, t); };

test('a dropped hand stays in play and mirrors the other one, then is picked up again', () => {
  const c = createCameraHands(); let t = 1000;
  for (let i = 0; i < 20; i++) feed(c, t += 33, [[8, 0], [-8, 0, -1]]);
  for (let i = 0; i < 30; i++) feed(c, t += 33, [[8 + i * 0.1, 0]]);
  assert.ok(c.visible('left', t) && c.visible('right', t)); c.predict('left', t);
  assert.ok(c.hands.left.center.x < -10, `left mirrored outwards: ${c.hands.left.center.x}`);
  for (let i = 0; i < 10; i++) feed(c, t += 33, [[11, 0], [-9, 0, -1]]);
  c.predict('left', t); assert.ok(Math.abs(c.hands.left.center.x - c.hands.left.at.x) < 1);
});
test('a single hand crossing the middle does not swap sides', () => {
  const c = createCameraHands(); let t = 1000;
  for (let i = 0; i < 40; i++) feed(c, t += 33, [[8 - i * 0.4, 0]]);
  assert.equal(c.hands.left.real, -1e9); assert.ok(c.visible('right', t));
});
test('a moving hand is followed with under 1 cm of lag at 20 cm/s despite 50 ms of delay', () => {
  const c = createCameraHands(); let t = 1000, x = 0;
  for (let i = 0; i < 40; i++) { t += 33; x = i * 0.66; feed(c, t, [[x - 8, 0]]); }
  c.predict('left', t + 50); c.predict('right', t + 50);
  const s = c.hands.left.real > c.hands.right.real ? c.hands.left : c.hands.right, lag = s.at.x + 1.0 - s.center.x;
  console.log('lag cm', lag.toFixed(2)); assert.ok(Math.abs(lag) < 1);
});

// stand-in for the skinned model: joints are the landmarks, reach() just moves the tip
const fake = () => { const J = startPose(1); return { J, pose(l) { l.forEach((p, i) => J[i].copy(p)); }, shift(d) { J.forEach(j => j.add(d)); }, reach(k, t) { J[k * 4 + 4].copy(t); }, bend(k, t) { J[k * 4 + 4].copy(t); } }; };
const pose = (m, close, spin = 0) => { // close 0…1 brings thumb and index together; spin turns the hand in the picture
  const p = startPose(m), mid = p[4].clone().lerp(p[8], 0.5); p[4].lerp(mid, close * 0.9); p[8].lerp(mid, close * 0.9);
  return p.map(q => q.applyAxisAngle(new Vector3(0, 0, 1), spin));
};
const rig = (on, size) => {
  const c = createCameraHands(), H = { right: fake(), left: fake() }; let out;
  return { H, run(close, x, y, n, spin = 0) { for (let i = 0; i < n; i++) { for (const s of on) { const m = s === 'right' ? 1 : -1; c.hands[s].lm = pose(m, close, m * spin); c.hands[s].center.set(m * x, y, 0); } out = c.play(on, s => H[s], 1 / 60, true, size); } return out; } };
};
test('wherever the hands are, the block is between thumb and index, and squeezing presses into it', () => {
  for (const on of [['right', 'left'], ['right'], ['left']]) for (const [x, y] of [[12, -14], [5, 10], [20, 0]]) for (const spin of [0, 0.5, -0.5]) {
    const r = rig(on); let o = r.run(0, x, y, 90, spin);
    const tips = s => [4, 8].map(i => r.H[s].J[i].clone().sub(o.home));
    for (const s of on) { const [t, i] = tips(s); assert.ok(sdf(...t) > 0.6 && sdf(...i) > 0.6, 'open fingers are clear of it'); const c = t.clone().lerp(i, 0.5); assert.ok(Math.hypot(c.x, c.y) < 2, 'block in between'); assert.ok(Math.abs(t.z - i.z) < 1e-6); }
    o = r.run(1, x, y, 60, spin); for (const s of on) for (const p of tips(s)) assert.ok(sdf(...p) < 0.3, `${on} ${x},${y} ${spin} pressed in: ${sdf(...p)}`);
  }
});
test('an egg is held round its middle, where the fingers press straight into it instead of sliding off', () => {
  for (const on of [['right', 'left'], ['right'], ['left']]) for (const spin of [0, 0.4, -0.4]) {
    const r = rig(on, EGG.half); let o = r.run(0, 9, 0, 90, spin); const tips = s => [4, 8].map(i => r.H[s].J[i].clone().sub(o.home));
    for (const s of on) for (const p of tips(s)) { assert.ok(EGG.sdf(...p) > 0.6, 'open fingers are clear of it'); const q = EGG.onSurface(p.toArray()), n = EGG.normalAt(...q); assert.ok(Math.hypot(n[0], n[1]) > 0.8, `faces the finger: ${n.map(v => v.toFixed(2))}`); }
    o = r.run(1, 9, 0, 60, spin); for (const s of on) for (const p of tips(s)) assert.ok(EGG.sdf(...p) < 0.2, `pressed in: ${EGG.sdf(...p)}`);
  }
});
test('holding on and moving the hands apart drags the fingers only a little way: the lump does not tear', () => {
  const r = rig(['right', 'left']); r.run(0, 9, 0, 60); r.run(1, 9, 0, 40); const a = r.H.right.J[4].x; r.run(1, 11, 0, 20); const d = r.H.right.J[4].x - a; assert.ok(d > 0.3 && d < 1.1, `${d}`);
});
test('the starting pose reads as an open pinch seen side on', () => { for (const m of [1, -1]) { const r = readPose(pose(m, 0)); assert.ok(r.flat > 0.9 && r.gap > 5); assert.ok(readPose(pose(m, 1)).gap < 1.9); } });
test('the hand never flips while the fingertips meet, whatever the tracking noise', () => {
  const R = rng(5), c = createCameraHands(), H = { right: fake(), left: fake() }, on = ['right', 'left']; let prev = null, worst = 0;
  for (let i = 0; i < 400; i++) {
    const close = 0.5 - 0.5 * Math.cos(i / 25);
    for (const s of on) { const m = s === 'right' ? 1 : -1; c.hands[s].lm = pose(m, close * 1.1).map(p => p.add(new Vector3(R() - 0.5, R() - 0.5, (R() - 0.5) * 3).multiplyScalar(0.5))); c.hands[s].center.set(m * 9, 0, 0); }
    c.play(on, s => H[s], 1 / 60, true); const J = H.right.J, f = J[9].clone().sub(J[0]).normalize(), n = f.clone().cross(J[5].clone().sub(J[17])).normalize();
    if (prev) worst = Math.max(worst, f.angleTo(prev.f), n.angleTo(prev.n)); prev = { f, n };
  }
  assert.ok(worst < 0.05, `largest turn in one frame: ${worst}`);
});

test('when your fingers meet, the ones on screen meet too, even if the camera reads a gap', () => {
  for (const close of [1.1, 0.95, 0.8]) { // the tracker seldom reads a closed pinch as zero
    const r = rig(['right', 'left']); r.run(0, 9, 0, 90); r.run(close, 9, 0, 60); const read = readPose(pose(1, close)).gap;
    for (const s of ['right', 'left']) { const d = r.H[s].J[4].distanceTo(r.H[s].J[8]); assert.ok(d < 1.1 && d > 0.95, `touching, not inside each other: camera reads ${read.toFixed(1)} cm, screen shows ${d.toFixed(2)}`); }
  }
});

test('the two hands never run into each other, however they tilt and drift inwards', () => {
  for (const spin of [0, 0.5, -0.5]) { const r = rig(['right', 'left']); r.run(0, 9, 0, 60, spin); r.run(1, 9, 0, 40, spin); const o = r.run(1, 4, 0, 40, spin);
    for (const j of [4, 8]) { const a = r.H.right.J[j].x - o.home.x, b = r.H.left.J[j].x - o.home.x; assert.ok(a > 0.8 && b < -0.8, `${spin}: ${a.toFixed(2)} ${b.toFixed(2)}`); } }
});

test('hands holding on and moving apart ask for the lump to be drawn out, and the fingers go with it; letting go asks for nothing', () => {
  const on = ['right', 'left'], c = createCameraHands(), H = { right: fake(), left: fake() }; let long = 0, out;
  const run = (close, from, to, n) => { for (let i = 0; i < n; i++) { for (const s of on) { const m = s === 'right' ? 1 : -1; c.hands[s].lm = pose(m, close); c.hands[s].center.set(m * (from + (to - from) * i / n), 0, 0); } out = c.play(on, s => H[s], 1 / 60, true, undefined, { across: true, pulled: long }); if (out.pull !== null) long += (out.pull - long) * 0.15; } };
  run(0, 9, 9, 60); assert.equal(out.pull, null); run(0, 9, 14, 30); assert.equal(out.pull, null, 'open hands pull nothing'); run(0, 9, 9, 30); run(1, 9, 9, 40); assert.ok(out.pull < 0.1); const x = H.right.J[8].x;
  run(1, 9, 14, 60); run(1, 14, 14, 30); assert.ok(out.pull > 2.5, `${out.pull}`); assert.ok(H.right.J[8].x - x > 2, 'fingers stay on the clay'); run(1, 14, 8, 60); run(1, 8, 8, 30); assert.ok(out.pull < 0.3, 'pushed back');
});

test('mouse: dragging outwards draws the lump out, dragging inwards gathers it up again, on either side', () => {
  const on = {}, canvas = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), setPointerCapture() {} }; globalThis.addEventListener ??= () => {};
  const cam = new PerspectiveCamera(26, 4 / 3, 5, 140); cam.position.set(0, 0, 33); cam.updateMatrixWorld();
  const p = createPointer(canvas, cam), s = p.state; let long = 0; const step = n => { for (let i = 0; i < n; i++) { p.update(1 / 60, undefined, long); if (s.pull !== null) long += (s.pull - long) * 0.1; } };
  const drag = (a, b) => { const e = x => ({ clientX: x, clientY: 300, button: 0, pointerId: 1 }); on.pointerdown(e(a)); step(40); for (let i = 1; i <= 30; i++) { on.pointermove(e(a + (b - a) * i / 30)); step(1); } step(40); on.pointerup(e(b)); step(30); };
  for (const m of [1, -1]) { drag(400 + m * 60, 400 + m * 260); assert.ok(long > 2.5, `out ${long}`); const was = long; step(60); assert.equal(long, was, 'stays'); drag(400 + m * 240, 400 + m * 20); assert.ok(long < 0.1, `in ${long}`); drag(400 + m * 100, 400); assert.ok(long < 0.1); }
  drag(400, 600); assert.ok(long > 2.5, 'from the middle');
});
test('touch: two fingers move a thumb each; opening them draws the lump out, closing them gathers it', () => {
  const on = {}; globalThis.addEventListener ||= () => {}; const canvas = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), setPointerCapture() {} };
  const cam = new PerspectiveCamera(26, 800 / 600, 5, 140); cam.position.set(0, 0, 33); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const p = createPointer(canvas, cam), s = p.state; let long = 0; const step = n => { for (let i = 0; i < n; i++) { p.update(1 / 60, undefined, long); if (s.pull !== null) long += (s.pull - long) * 0.1; } };
  const e = (id, x, y = 300) => ({ clientX: x, clientY: y, button: 0, pointerId: id, pointerType: 'touch' });
  const pinch = (a, b) => { on.pointerdown(e(1, 400 - a)); on.pointerdown(e(2, 400 + a)); step(45); for (let i = 1; i <= 30; i++) { const d = a + (b - a) * i / 30; on.pointermove(e(1, 400 - d)); on.pointermove(e(2, 400 + d)); step(1); } step(40); };
  pinch(50, 50); assert.ok(s.press === 1 && s.thumb[1].x > 0.6 && s.thumb[-1].x < -0.6, 'pressing where the fingers are'); assert.equal(long, 0, 'holding still pulls nothing');
  on.pointerup(e(1, 350)); assert.ok(s.down, 'one finger still holds'); on.pointerup(e(2, 450)); assert.ok(!s.down); step(40);
  pinch(60, 200); assert.ok(long > 2, `out ${long}`); on.pointerup(e(2, 600)); on.pointerup(e(1, 200)); step(40); const was = long; step(30); assert.equal(long, was);
  pinch(200, 50); assert.ok(long < 0.1, `in ${long}`);
  on.pointerdown(e(3, 700)); assert.ok(s.down); on.pointercancel(e(1, 0)); on.pointercancel(e(2, 0)); on.pointerup(e(3, 700)); assert.ok(!s.down, 'a third finger never gets it stuck');
});
