import test from 'node:test';
import assert from 'node:assert/strict';
import { createSwing, createHands, powerOf, gradeOf, CAMERA_TOP, POINTER } from '../src/slap/swing.js';
import { FOES } from '../src/slap/foes.js';
import { createGame, syllables, mouthAt, beats, clockOf, RUSH } from '../src/slap/game.js';
import { createCalm, measure, noisy, DARK } from '../src/slap/calm.js';
import { createLook } from '../src/slap/look.js';
import { advise, createAim, SPOT } from '../src/slap/place.js';
import { createMotion, shrink } from '../src/slap/motion.js';
import { arm, film, judge, dice, HABITS } from './player.js';
import { renderSlap } from '../src/slap/sound.js';

const noise = seed => { let r = seed; return () => (r = r * 16807 % 2147483647) / 1073741823.5 - 1; };
/** Play a movement: path(ms) → [x, y, z] in cm, read `hz` times a second and `late` ms after the fact, drawn at 60. miss(ms): the reader does not find the hand. */
function play(path, { ms = 1500, hz = 16, late = 80, miss = () => false, shake = 0, blur = false, swing = createSwing() } = {}) {
  const hits = [], R = noise(7), queue = []; let next = 0, frame = 0;
  for (let t = 0; t < ms; t += 1000 / 60) {
    if (t >= next) { const [x, y, z] = path(t); queue.push([t, miss(t) ? null : { x: x + R() * shake, y: y + R() * shake, z: z + R() * shake * 3 }]); next += 1000 / hz; }
    if (blur && t >= frame) { const [a] = path(t - 33), [b] = path(t); if (Math.abs(a - b) > 1) hits.push([t, swing.feedBlur(t, { x: b, y: 0, amount: 0.7 })]); frame += 33; }
    while (queue.length && queue[0][0] + late <= t) { const [at, p] = queue.shift(); hits.push([t, swing.feed(at, p)]); }
    hits.push([t, swing.update(t)]);
  }
  return hits.filter(h => h[1]).map(([t, h]) => ({ t, ...h }));
}
/** Wait at x = from, then go to x = to, reaching `speed` cm/s. */
const swipe = (from, to, speed, start = 500, z = 60) => t => { const long = Math.abs(to - from) * Math.PI / 2 / speed * 1000, u = Math.min(1, Math.max(0, (t - start) / long)); return [from + (to - from) * (1 - Math.cos(u * Math.PI)) / 2, 0, z]; };

test('a swing across the face is one slap, on the cheek it came from', () => {
  for (const s of [1, -1]) { const h = play(swipe(30 * s, -25 * s, 300)); assert.equal(h.length, 1); assert.equal(h[0].side, s); assert.equal(h[0].push, false); }
});
test('it lands within a tenth of a second of the hand really getting there', () => {
  const path = swipe(30, -25, 300); let real = 0; while (path(real)[0] > 10) real++;
  const [h] = play(path); assert.ok(Math.abs(h.t - real) < 100, `${(h.t - real).toFixed(0)} ms`);
});
test('faster is harder, all the way up', () => {
  let prev = 0; for (const v of [220, 300, 400, 550, 700]) { const h = play(swipe(32, -28, v), { blur: true }); assert.equal(h.length, 1, `${v} cm/s`); assert.ok(h[0].power > prev, `${v} cm/s: ${h[0].power} after ${prev}`); prev = h[0].power; }
  assert.ok(prev >= 65, `${prev}`); assert.equal(gradeOf(100), '飛天巴掌'); assert.equal(gradeOf(1), '摸一下');
});
test('full marks take 8 metres a second and a full wind-up: speed is seven tenths, drawing back three', () => {
  assert.equal(powerOf(CAMERA_TOP, 1), 100); assert.equal(powerOf(CAMERA_TOP, 0), 70); assert.equal(CAMERA_TOP, 800);
  assert.ok(powerOf(400, 1) < 50, `an ordinary slap, 4 m/s: ${powerOf(400, 1)}`); assert.ok(powerOf(600, 1) < 80, `a hard one, 6 m/s: ${powerOf(600, 1)}`);
  const near = play(swipe(17, -25, 400))[0], far = play(swipe(32, -25, 400))[0]; assert.ok(far.travel > near.travel + 0.4 && far.power > near.power, `${near.power} from close by, ${far.power} from further out`);
});
test('the score follows the real speed, whenever the camera happens to look', () => {
  let sum = 0, n = 0;
  for (const hz of [10, 15, 20]) for (const v of [240, 320, 420, 520]) for (let late = 0; late < 1000 / hz; late += 7) { const [h] = play(swipe(32, -28, v, 500 + late), { hz, blur: true }); const e = h.power - powerOf(v); assert.ok(Math.abs(e) < 25, `${hz} Hz ${v} cm/s: off by ${e}`); sum += e; n++; }
  assert.ok(Math.abs(sum / n) < 6, `leans by ${sum / n}`);
});
test('moving a hand slowly, holding it still or shaking a little is not a slap', () => {
  for (const v of [70, 120, 170]) assert.equal(play(swipe(30, -30, v), { ms: 3000, blur: true }).length, 0, `${v} cm/s`);
  assert.equal(play(() => [11, 0, 60], { ms: 8000, shake: 1.2 }).length, 0);
  assert.equal(play(() => [0, 0, 60], { ms: 8000, shake: 1.2 }).length, 0);
  assert.equal(play(swipe(12, 34, 300)).length, 0, 'drawing back');
  assert.equal(play(t => [20, -40 + Math.min(40, t * 0.1), 60]).length, 0, 'raising it');
});
test('a slap towards the camera counts too', () => {
  const h = play(t => { const [d] = swipe(70, 35, 260)(t); return [5, 0, d]; }); assert.equal(h.length, 1); assert.ok(h[0].push && h[0].side === 1);
});
test('a harder push scores higher, close to its real speed', () => {
  const mean = v => { let sum = 0, n = 0; for (const hz of [15, 21]) for (let late = 0; late < 60; late += 5) { const h = play(t => { const [d] = swipe(85, 40, v, 500 + late)(t); return [4, 0, d]; }, { hz, shake: 0.4 }); assert.equal(h.length, 1, `${v} cm/s, ${late} ms`); sum += h[0].power; n++; } return sum / n; };
  const real = [240, 300, 370, 450], got = real.map(mean); got.forEach((p, i) => { assert.ok(Math.abs(p - powerOf(real[i])) < 15, `${got}`); if (i) assert.ok(p > got[i - 1], `${got}`); });
});
test('a push seen in only two readings, close together, still has a speed', () => {
  const s = createSwing(); s.feed(1000, { x: 4, y: 0, z: 80 }); const h = s.feed(1035, { x: 4, y: 0, z: 58 }); assert.ok(h.push && h.power > 40, JSON.stringify(h));
});
test('one long push is one slap, however long it goes on; drawn back, the hand can push again', () => {
  for (let late = 0; late < 60; late += 6) for (const v of [230, 280, 340]) {
    const push = t => [4, 0, Math.max(38, 90 - Math.max(0, t - 500 - late) / 1000 * v)]; assert.equal(play(push, { hz: 20 }).length, 1, `${v} cm/s, ${late} ms`);
    const again = t => t < 1000 ? push(t) : t < 1500 ? [4, 0, 38 + (t - 1000) * 0.1] : [4, 0, Math.max(38, 88 - Math.max(0, t - 1500 - late) / 1000 * v)]; assert.equal(play(again, { hz: 20, ms: 2400 }).length, 2, `twice, ${v} cm/s, ${late} ms`);
  }
});
test('there and back again is one slap: taking the hand back does not count', () => {
  for (const s of [1, -1]) for (const v of [240, 350, 500, 650]) for (const wait of [0, 60, 150, 300]) for (let late = 0; late < 60; late += 12) {
    const a = swipe(30 * s, -26 * s, v, 500 + late), over = 500 + late + 56 * Math.PI / 2 / v * 1000 + wait, b = swipe(-26 * s, 30 * s, v, over), h = play(t => t < over ? a(t) : b(t), { ms: over + 1000 });
    assert.deepEqual(h.map(x => x.side), [s], `${v} cm/s, ${wait} ms on the other side`);
  }
});
test('back on its own side, the hand can slap again at once', () => {
  const path = t => { const u = (t - 500) / 700; return u < 0 ? [28, 0, 60] : [3 + 25 * Math.cos(u * 2 * Math.PI), 0, 60]; }, h = play(path, { ms: 500 + 700 * 5, hz: 20 }); assert.deepEqual(h.map(x => x.side), [1, 1, 1, 1, 1]);
});
test('a backhand needs a pause on the other side, and has to be a hard one', () => {
  const twice = v => { const a = swipe(30, -28, 400), b = swipe(-28, 30, v, 1900); return play(t => t < 1900 ? a(t) : b(t), { ms: 3200 }).map(x => x.side); };
  assert.deepEqual(twice(600), [1, -1]); assert.deepEqual(twice(250), [1], 'only taking it back, a little later');
});
test('with a mouse every crossing counts, both ways', () => {
  const a = swipe(30, -28, 600), b = swipe(-28, 30, 600, 900); assert.deepEqual(play(t => t < 900 ? a(t) : b(t), { ms: 1800, hz: 60, late: 0, swing: createSwing(POINTER) }).map(x => x.side), [1, -1]);
});
test('a hand the reader loses in mid-swing still lands, once', () => {
  const path = swipe(30, -25, 380), quick = t => t > 520 && t < 730;
  const seen = play(path, { miss: quick, blur: true }); assert.equal(seen.length, 1); assert.equal(seen[0].side, 1); assert.ok(Math.abs(seen[0].power - powerOf(380)) < 15, `${seen[0].power}, not ${powerOf(380)}`);
  assert.equal(play(path, { miss: t => t > 520, blur: true }).length, 1, 'and never comes back');
  assert.equal(play(path, { miss: quick }).length, 1, 'even without the moving picture');
  assert.equal(play(swipe(30, 45, 200), { miss: t => t > 520, blur: true }).length, 0, 'but leaving the picture is no slap');
});
test('a slap that stops in front of the face counts, though nobody saw it on the way; the way back does not', () => {
  const H = createSwing(), hits = [], at = (t, x) => { const h = H.feed(t, x === null ? null : { x, y: 0, z: 60 }); if (h) hits.push(t); };
  for (let t = 0; t <= 300; t += 50) at(t, 25); for (let t = 33; t <= 300; t += 33) H.quiet(t); at(350, null); at(400, 3); assert.equal(hits.length, 1); at(450, 3); at(500, null); at(560, 14); at(620, 25); assert.equal(hits.length, 1);
  const K = createSwing(); let n = 0; for (let t = 0; t <= 900; t += 50) if (K.feed(t, { x: 25 - Math.max(0, t - 200) * 0.09, y: 0, z: 60 })) n++; assert.equal(n, 0, 'moving over slowly is no slap');
});
test('a slap that does not count says why, once', () => {
  const tell = (path, H = createSwing()) => { H.from(1); const why = []; let hits = 0; for (let t = 0; t <= 1500; t += 40) { if (H.feed(t, { z: 60, ...path(t) })) hits++; const w = H.missed; if (w) why.push(w); } return [hits, why]; };
  const go = (cms, y = 0) => t => ({ x: Math.max(-6, 22 - Math.max(0, t - 500) * cms / 1000), y });
  assert.deepEqual(tell(go(145)), [0, ['slow']]); assert.deepEqual(tell(go(170)), [1, []], 'gentle, but a slap'); assert.deepEqual(tell(go(400)), [1, []]); assert.deepEqual(tell(go(90)), [0, []], 'only moving a hand about'); assert.deepEqual(tell(go(400, 30)), [0, ['high']]); assert.deepEqual(tell(go(400, -30)), [0, ['low']]);
});
test('two hands are kept apart, and the pictures are turned the way the player sees them', () => {
  const H = createHands(), hand = x => Array.from({ length: 21 }, (_, i) => ({ x: x + ((i - 1) / 4 | 0) * 0.02, y: 0.6 - ((i - 1) % 4) * 0.03 - (i ? 0.1 : 0) })), world = hand(0).map(p => ({ x: p.x * 0.6, y: p.y * 0.45, z: 0 }));
  const feed = (t, xs) => H.feed({ time: t, w: 640, h: 480, image: xs.map(hand), world: xs.map(() => world), side: xs.map(() => 'Right') });
  for (let i = 0; i < 6; i++) feed(1000 + i * 60, [0.1, 0.8]);
  const [a, b] = H.slots.map(s => s.at.x); assert.ok(a * b < 0, 'one on each side'); const right = H.slots.find(s => s.at.x > 0), other = H.slots.find(s => s !== right);
  assert.ok(right.right > 0 && right.at.z > 20 && right.at.z < 120, `${right.at.z} cm`);
  const hits = [0.3, 0.55].flatMap((x, i) => feed(1360 + i * 60, [0.8, x])); assert.equal(hits.length, 1); assert.equal(hits[0].slot, right); assert.ok(other.at.x < 0);
});
for (const [name, act, most] of Object.entries(HABITS).map(([n, f]) => [n, f, { '停在另一邊再反手': 0.12, '停在臉前': 0.12, '收回不遠': 0.06 }[n] ?? 0.04])) test(`a made-up player in front of a made-up webcam: ${name}`, () => {
  let meant = 0, missed = 0, extra = 0; const N = 45; // no two hands are the same size
  for (let seed = 9001; seed < 9001 + N; seed++) { const arms = act(dice(seed)), strikes = arms.flatMap(a => a.strikes), r = judge(film(arms, { seed, size: [1.05, 1.15, 1.25][seed % 3] }), strikes); meant += strikes.length; missed += r.missed; extra += r.extra; }
  assert.ok(missed <= meant * most, `missed ${missed} of ${meant}`); assert.ok(extra <= Math.max(1, meant * 0.03) + (meant ? 0 : N * 0.1), `${extra} that nobody meant, next to ${meant} real ones`);
});
test('an ordinary slap in front of the webcam is far from full marks, a harder one scores more', () => {
  const by = { easy: [], fair: [], hard: [] };
  for (const name of ['一下就收手', '同方向連打', '蓄力到畫面外']) for (let seed = 1; seed <= 60; seed++) { const arms = HABITS[name](dice(seed)); for (const [h, s] of judge(film(arms, { seed, size: 1.15 }), arms.flatMap(a => a.strikes)).pairs) by[s.speed < 350 ? 'easy' : s.speed < 500 ? 'fair' : 'hard'].push(h.power); }
  const mean = a => a.reduce((x, y) => x + y) / a.length, most = a => a.sort((x, y) => x - y)[Math.floor(a.length * 0.95)]; assert.ok(most(by.easy) < 45 && most(by.fair) < 70 && most(by.hard) < 97, `nineteen in twenty score at most ${Object.values(by).map(most)}`);
  assert.ok(mean(by.easy) < mean(by.fair) - 8 && mean(by.fair) < mean(by.hard) - 8, `on average ${Object.values(by).map(mean)}`);
});
test('what moved in the picture is found where it is now, not where it was', () => {
  const W = 96, H = 54, R = dice(5), shot = (x, light = 0) => Uint8Array.from({ length: W * H }, (_, i) => { const u = i % W, v = i / W | 0; return Math.max(0, Math.min(255, (u >= x && u < x + 14 && v >= 12 && v < 32 ? 190 : 70 + 40 * Math.sin(u / 5)) + light + R.n() * 3)); });
  const see = createMotion(); see(shot(70), W, H); assert.equal(see(shot(70), W, H).spots.length, 0, 'noise is not movement');
  const [m] = see(shot(30), W, H).spots; assert.ok(Math.abs(m.x - 37 / W) < 0.03 && Math.abs(m.y - 22 / H) < 0.05, `${m.x * W}, ${m.y * H}`);
  assert.equal(see(shot(30, 25), W, H).spots.length, 0, 'nor is the light changing'); see(shot(30, 25), W, H); assert.equal(see(shot(30, 25), W, H).spots.length, 0);
});
test('a hand just as light as the wall behind it is found by its colour, in a dark and noisy picture too', () => {
  const W = 288, H = 162; for (const [bright, noise] of [[1, 2], [0.4, 8]]) {
    const R = dice(9), shot = x => { const px = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) { const u = i % W, v = i / W | 0, hand = u >= x && u < x + 42 && v >= 36 && v < 96; [hand ? [225, 185, 160] : [192, 192, 190]].flat().forEach((c, k) => { px[i * 4 + k] = c * bright + R.n() * noise; }); } return shrink(px, W, H, 3); };
    const plain = createMotion(), see = createMotion(), look = (f, p, tint) => f(p.grey, p.w, p.h, tint && p.tint).spots; for (let i = 0; i < 3; i++) { const p = shot(210); look(plain, p); assert.equal(look(see, p, true).length, 0, 'noise is not movement'); }
    const p = shot(90); assert.equal(look(plain, p).length, 0, 'nothing to see without the colour'); const at = look(see, p, true); assert.ok(at.some(q => Math.abs(q.x - 111 / W) < 0.03 && Math.abs(q.y - 66 / H) < 0.06), JSON.stringify(at));
  }
});
test('the picture tells whether a place is still what it was', () => {
  const W = 96, H = 54, R = dice(3), shot = (x, light = 0) => Uint8Array.from({ length: W * H }, (_, i) => (i % W >= x && i % W < x + 14 ? 170 : 90) + light + R.n() * 2), see = createMotion(); see(shot(10), W, H); see(shot(10, 20), W, H); const m = see(shot(50, 20), W, H);
  assert.ok(m.changed(0.12, 0.2, 0.22, 0.6, 2) > 0.9, 'it has left'); assert.ok(m.changed(0.54, 0.2, 0.64, 0.6, 2) > 0.9, 'and is here'); assert.ok(m.changed(0.3, 0.2, 0.5, 0.6, 2) < 0.1, 'and not in between, though the light has changed'); assert.equal(m.changed(0, 0, 1, 1, 9), null, 'too long ago');
});
test('a hand that was seen to be back does not set out from where a late reading still finds it', () => {
  const H = createSwing(), hits = []; H.from(1); const read = (t, x) => hits.push(H.feed(t, x === null ? null : { x, y: 0, z: 60 })), move = (t, x) => hits.push(H.feedBlur(t, { x, y: 0, amount: 0.7 }));
  for (let t = 0; t <= 400; t += 66) read(t, 24);
  move(433, 16); move(466, -4); read(466, null); move(500, -19); read(500, null); assert.equal(hits.filter(Boolean).length, 1); // the slap
  move(666, -20); move(733, 19); read(666, -20); move(766, 25); read(733, null); read(766, null); assert.equal(hits.filter(Boolean).length, 1, 'going back is no slap, though the reading is older than what was seen');
  for (let t = 830; t <= 1100; t += 66) read(t, 24); move(1130, 14); move(1163, -6); read(1130, null); move(1196, -20); read(1196, null); assert.deepEqual(hits.filter(Boolean).map(h => h.side), [1, 1], 'and the next one counts again');
});
test('nobody loses a whole row of slaps because the sides got mixed up', () => {
  const bad = []; for (const [name, tilt, v, back] of [['plain', 0, [280, 500], [0.6, 1]], ['at an angle', 0.58, [280, 500], [0.6, 1]], ['back and forth', 0, [280, 500], [1, 1.3]]]) for (const seed of [3, 5, 7, 11, 13, 21, 46, 48, 64, 80]) {
    const R = dice(seed * 13 + 5), speed = R.in(...v), y = tilt ? 8 : 0, a = arm(R.in(22, 30), y, 60); for (let i = 0; i < 10; i++) { const to = R.in(-24, -12), x = a.where(1e9)[0]; a.hold(R.in(100, 500)).go([to, y - Math.abs(to - x) * tilt * 0.6, 60], speed * R.in(0.9, 1.1), true).hold(R.in(0, 80)).go([R.in(20, 28), y, 60], speed * R.in(...back)); }
    const r = judge(film([a], { seed, size: 1.15, one: true, reader: [36, 60] }), a.strikes); if (r.missed + r.extra > 3) bad.push(`${name} ${seed}: ${r.missed} missed, ${r.extra} extra`);
  }
  assert.deepEqual(bad, []);
});
test('almost in the dark only the sleeve is seen to move: that is enough, once the hand itself never shows', () => {
  const run = low => {
    const H = createHands({ one: true }), hits = [], w = 1280, h = 720; H.begin(1); const f = Math.min(w, h) * 4 / 3, spot = (x, y) => ({ x: 0.5 - x * f / 60 / w, y: 0.5 - y * f / 60 / h, amount: 0.5 }), changed = () => 0; // nowhere does the picture look different, for the hand is just like the wall
    const read = (t, x) => { const im = [], wd = []; for (let j = 0; j < 21; j++) { const u = (j % 5 - 2) * 2, v = (j / 5 | 0) * 4 - 8; im.push({ x: 0.5 - (x + u) * f / 60 / w, y: 0.5 - v * f / 60 / h, z: 0 }); wd.push({ x: -u / 100, y: -v / 100, z: 0 }); } hits.push(...H.feed({ time: t, w, h, image: x === null ? [] : [im], world: x === null ? [] : [wd], side: x === null ? [] : ['Right'] })); }, move = (t, ...x) => hits.push(...H.feedBlur(t, { amount: 0.1, spots: x.map(x => spot(x, low)), changed }, w, h));
    let t = 0; const rest = () => { for (let i = 0; i < 9; i++, t += 33) { move(t, ...(i < 4 ? [24 + i % 2 * 2] : [])); if (i % 2 === 0) read(t, 24); } };
    rest(); rest(); move(t += 33, 22); move(t += 33, 16); read(t, null); move(t += 33, -14); move(t += 33, -20); read(t, null); move(t += 33); read(t, null); return hits.length;
  };
  assert.equal(run(-13), 1, 'the sleeve went over to the other side'); assert.equal(run(0), 0, 'a hand that can be seen has not left its place');
});
test('only a hand that has left its side was in front of the face', () => {
  const run = way => {
    const H = createHands({ one: true }), hits = [], w = 1280, h = 720; H.begin(1); const f = Math.min(w, h) * 4 / 3, px = x => 0.5 - x * f / 60 / w, spot = (x, y, amount) => ({ x: px(x), y: 0.5 - y * f / 60 / h, amount }), changed = (a, b, c) => (a + c) / 2 < px(25) + 0.02 ? 1 : way;
    const hand = x => { const im = [], wd = []; for (let j = 0; j < 21; j++) { const u = (j % 5 - 2) * 2, v = (j / 5 | 0) * 4 - 8; im.push({ x: px(x + u), y: 0.5 - v * f / 60 / h, z: 0 }); wd.push({ x: -u / 100, y: -v / 100, z: 0 }); } return { im, wd }; }, read = (t, x) => { const q = x == null ? null : hand(x); hits.push(...H.feed({ time: t, w, h, image: q ? [q.im] : [], world: q ? [q.wd] : [], side: q ? ['Right'] : [] })); }, move = (t, ...spots) => hits.push(...H.feedBlur(t, { amount: 0.1, spots, changed }, w, h));
    for (let t = 0; t < 600; t += 33) { move(t); if (t % 66 === 0) read(t, 25); }
    move(627, spot(22, 0, 0.6)); move(660, spot(14, 0, 0.6)); move(693, spot(1, 0, 0.6)); read(693, null); move(726); read(759, null); move(792, spot(16, 0, 0.7)); read(825, 25); return hits.length;
  };
  assert.equal(run(0.2), 1, 'nothing is left between its place and the face'); assert.equal(run(1), 0, 'it is still in between');
});
test('a body that never stops swaying is hardly ever a slap, with no hand up', () => {
  let hits = 0; for (let seed = 1; seed <= 5; seed++) {
    const R = dice(seed), H = createHands(), spot = (x, y, amount) => ({ x: 0.5 - x / 80, y: 0.5 - y / 45, amount }); let at = 0, v = 0;
    for (let t = 0; t < 120000; t += 33.3) {
      if (R.u() < 0.06) v = R.in(-1, 1) * 5; at = Math.max(-16, Math.min(16, at + v)); if (Math.abs(at) === 16) v = 0;
      const spots = Math.abs(v) > 1 ? [spot(at + R.n() * 2, 1, 0.7), spot(at + 19 + R.n() * 2, -17, 0.6), spot(at - 19 + R.n() * 2, -17, 0.55)].filter(() => R.u() < 0.75).sort((a, b) => b.amount - a.amount) : []; // head and shoulders
      hits += H.feedBlur(t, { amount: 0.1, spots }, 640, 360).length; if (R.u() < 0.5) hits += H.feed({ time: t, w: 640, h: 360, image: [], world: [], side: [] }).length;
    }
  }
  assert.ok(hits <= 25, `${hits} in ten minutes`); // it was 150 before the body was told apart
});
test('the slap sound is sharp, clean and dies away; a harder one is brighter and longer', () => {
  const sr = 48000, bright = d => { let hi = 0, all = 0; for (let i = 1; i < d.length; i++) { hi += (d[i] - d[i - 1]) ** 2; all += d[i] ** 2; } return hi / all; };
  const soft = renderSlap(sr, 0.1), hard = renderSlap(sr, 1);
  for (const d of [soft, hard]) { let peak = 0, at = 0; d.forEach((v, i) => { assert.ok(Number.isFinite(v)); if (Math.abs(v) > peak) { peak = Math.abs(v); at = i; } }); assert.ok(peak > 0.8 && peak <= 1); assert.ok(at / sr < 0.015, `loudest at ${at / sr}`); assert.ok(Math.abs(d.at(-1)) < 0.01); }
  assert.ok(hard.length > soft.length && bright(hard) > bright(soft));
});

// ---------- the game ----------
const game = (kind, foe = 0) => { const g = createGame(FOES); g.start(kind); for (let i = 0; i < foe; i++) g.next(); return g; };
test('slaps in a row count more, up to a point, and so does a slap that shuts him up', () => {
  const g = game('free'), one = g.hit(50, 1, 0), two = g.hit(50, 1, 900); assert.equal(one.damage, 50); assert.equal(one.note, ''); assert.ok(two.damage > 50); assert.equal(two.note, '連續 2 下');
  let most = 0; for (let i = 2; i < 30; i++) most = g.hit(50, 1, i * 900).damage; assert.ok(most <= 75, `${most}`); assert.equal(g.hit(50, 1, 60000).damage, 50); assert.equal(g.hit(50, 1, 90000, true).damage, 75); assert.match(g.hit(50, 1, 120000, true).note, /說話/);
  const h = game('free'); h.hit(50, 1, 0); h.hit(50, -1, 800); assert.equal(h.hit(50, 1, 1600).note, '左右開弓 3 下'); assert.equal(h.hit(50, 1, 2400).note, '連續 4 下');
});
test('the rounds: everybody is beaten once, then a pause, then a slap starts anew', () => {
  const g = game('rounds'); let t = 0, out = 0; for (let i = 0; i < 500 && !g.over; i++) { g.tick(3); const r = g.hit(45, 1, t += 3000); if (r.ko) { out++; if (!g.over) { g.next(); assert.equal(g.hp, FOES[g.foe].hp); } } }
  assert.equal(out, FOES.length); assert.ok(g.n >= 30 && g.n <= 70, `${g.n} fair slaps`); const n = g.n, time = g.time; g.tick(1); assert.equal(g.hit(90, 1, t += 1000), null, 'still going'); g.tick(1); assert.equal(g.hit(90, 1, t += 1000), null); assert.equal(g.n, n); assert.equal(g.time, time);
  g.tick(2); assert.ok(g.ready); const r = g.hit(40, 1, t += 2000); assert.ok(r.fresh); assert.deepEqual([g.n, g.foe, g.over, g.time], [1, 0, false, 0]);
});
test('the rush: the clock waits for the first slap, stands still while nobody is there, and ends once', () => {
  const g = game('rush'); assert.equal(g.tick(10), false); assert.equal(g.time, 0); g.hit(50, 1, 0); g.tick(5, false); assert.equal(g.time, 0); let ends = 0; for (let i = 0; i < 40 * 60; i++) if (g.tick(1 / 60)) ends++; assert.equal(ends, 1); assert.equal(g.time, RUSH); assert.equal(g.sum, 50);
  assert.ok(beats('rush', 300, 200) && !beats('rush', 200, 200) && beats('rush', 5, 0)); assert.ok(beats('rounds', 60, 70) && !beats('rounds', 80, 70)); assert.equal(clockOf(75.4), '1:15');
});
test('everybody has something to say, short enough to be slapped in the middle of', () => {
  for (const f of FOES) { assert.ok(f.name && f.hp > 0 && f.look); for (const l of [f.first, f.out, ...f.idle, ...f.weak, ...f.fair, ...f.hard]) { const s = syllables(l); assert.ok([...l].length <= 12, l); assert.ok(s.length > 0.2 && s.length < 1.8, `${l} takes ${s.length}`); s.list.forEach((a, i) => { assert.ok(a.len > 0.05 && (!i || a.at >= s.list[i - 1].at + s.list[i - 1].len), l); }); assert.equal(mouthAt(s, s.length + 1), 0); } for (const k of ['idle', 'weak', 'fair', 'hard']) assert.ok(f[k].length > 1 && new Set(f[k]).size === f[k].length); }
  assert.deepEqual(syllables('……'), { list: [], length: 0.24 });
});

// ---------- helping the hand reader ----------
/** A room of W by H with a pattern on the wall and a pale square at x, in light so bright, with so much noise. */
const room = (x, light, noise, seed, W = 96, H = 54) => { let q = seed * 7919 + 1; const rnd = () => { q = (q * 1103515245 + 12345) % 2147483648; return q / 2147483648; }, px = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let u = 0; u < W; u++) { const i = (y * W + u) * 4, v = u >= x && u < x + 16 && y > 18 && y < 40 ? 200 : 80 + 40 * ((u >> 2) + (y >> 2) & 1), e = (rnd() + rnd() + rnd() - 1.5) * 2 * noise; px[i] = px[i + 1] = px[i + 2] = v * light + e; px[i + 3] = 255; } return px; };
const off = (a, b, W, x0, x1) => { let s = 0, n = 0; for (let y = 20; y < 38; y++) for (let x = x0; x < x1; x++) { s += Math.abs(a[(y * W + x) * 4] - b[(y * W + x) * 4]); n++; } return s / n; };
test('noise is told from a pattern on the wall, and darkness from a dark wall colour', () => {
  const clean = measure(room(20, 1, 0, 1), 96, 54), again = measure(room(20, 1, 0, 2), 96, 54, clean.dots); assert.ok(!noisy(again), 'a pattern that keeps still is not noise'); assert.ok(again.gain < DARK);
  const a = measure(room(20, 0.4, 8, 1), 96, 54), b = measure(room(20, 0.4, 8, 2), 96, 54, a.dots); assert.ok(noisy(b), `${b.noise}`); assert.ok(b.gain > 1.5, `${b.gain}`);
  const lamp = measure(room(20, 0.8, 0, 3), 96, 54, clean.dots); assert.ok(!noisy(lamp), 'the camera getting darker by itself is not noise');
});
test('what keeps still gets clean, and what moves leaves no ghost', () => {
  const calm = createCalm(), W = 96; let px; for (let i = 0; i < 12; i++) calm.run(px = room(20, 1, 8, i + 1), W, 54, 1); const truth = room(20, 1, 0, 1), raw = off(room(20, 1, 8, 50), truth, W, 22, 34), left = off(px, truth, W, 22, 34); assert.ok(left < raw * 0.55, `${left} of ${raw}`);
  calm.run(px = room(60, 1, 8, 99), W, 54, 1); const now = room(60, 1, 0, 1); assert.ok(off(px, now, W, 64, 72) < 10, 'it is where it went'); assert.ok(off(px, now, W, 24, 32) < 25, 'and not where it was');
  const one = createCalm(); one.run(px = room(20, 1, 8, 7), W, 54, 1); const first = off(px, truth, W, 22, 34); assert.ok(first < raw * 0.75, `already the first picture: ${first} of ${raw}`);
  const dark = createCalm(); for (let i = 0; i < 4; i++) dark.run(px = room(20, 0.4, 3, i + 1), W, 54, 2); assert.ok(off(px, room(20, 0.8, 0, 1), W, 24, 32) < 12, 'brighter by as much as asked');
});
const hand21 = [[0, -5], ...Array.from({ length: 4 }, (_, i) => [2 + i, -3 + i]), ...[2.5, 0.6, -1.2, -2.8].flatMap(b => [0, 1, 2, 3].map(j => [b, 4 + j * 2.6]))]; // cm
const palm = (x, y, size) => [[x - size / 2, y - size / 2], [x + size / 2, y + size / 2], [x, y]].map(([a, b]) => ({ x: a / 1280, y: b / 720 }));
const as = (l, side = 'Right') => ({ image: l, side });
test('a hand that is found in the whole picture needs no second look; a lost one gets one near where it was', () => {
  const l = createLook(); for (let i = 0; i < 5; i++) { assert.equal(l.next(i * 45, 1280, 720), null); assert.equal(l.saw(i * 45, [as(palm(900 - i * 40, 300, 200))], null).hand, 0); }
  assert.equal(l.next(225, 1280, 720), null); const q = l.saw(225, [], null).again; assert.ok(q, 'the same picture is looked at again'); assert.ok(q.s >= 600 && q.s <= 720 && q.x < 700 && q.x + q.s > 800, JSON.stringify(q)); assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.s <= 1280 && q.y + q.s <= 720);
  assert.equal(l.saw(225, [as(palm(700, 300, 200))], q).hand, 0); let wide = 0; for (let i = 1; i <= 10; i++) { const n = l.next(225 + i * 45, 1280, 720); if (!n) wide++; const more = l.saw(225 + i * 45, n ? [as(palm(700, 300, 200))] : [], n).again; if (!n) { assert.ok(more, 'it does not flicker'); l.saw(225 + i * 45, [as(palm(700, 300, 200))], more); } } assert.ok(wide >= 1 && wide <= 3, `${wide} looks at the whole picture`);
});
test('a hand that flies is not looked at twice: that would only make the slap late', () => {
  const l = createLook(); for (let i = 0; i < 4; i++) { l.next(i * 45, 1280, 720); l.saw(i * 45, [as(palm(900 - i * 150, 300, 200))], null); } l.next(180, 1280, 720); assert.equal(l.saw(180, [], null).again, null);
});
test('with no hand about, the whole picture and its parts take turns, and every part has its turn', () => {
  for (const [W, H] of [[1280, 720], [640, 480], [720, 1280]]) { const l = createLook(), seen = new Set(); let whole = 0; for (let i = 0; i < 12; i++) { const q = l.next(i * 45, W, H); if (!q) whole++; else { assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.s <= W + 1e-6 && q.y + q.s <= H + 1e-6); for (let k = 0; k < 10; k++) { const at = (k + 0.5) / 10 * Math.max(W, H), from = W > H ? q.x : q.y; if (at > from && at < from + q.s) seen.add(k); } } assert.equal(l.saw(i * 45, [], q).again, null, 'one look at a time'); } assert.equal(whole, 6); assert.equal(seen.size, 10, `${W} by ${H}`); }
});
/** A reader that sees these hands, [[x, y, size, side]], and holds on to the one it has. */
const eyes = () => { const e = { list: [], held: null, looks: 0, at: (n = null) => n === null ? e.list : e.list.filter(([x, y]) => x > n.x && x < n.x + n.s && y > n.y && y < n.y + n.s), out: l => l.slice(0, 1).map(([x, y, s, side]) => as(palm(x, y, s), side)), whole() { e.looks++; const l = [...e.list].sort((a, b) => (b[3] === e.held) - (a[3] === e.held)); e.held = l[0]?.[3] ?? null; return e.out(l); }, near(q) { e.looks++; return e.out(e.at(q)); }, forget() { e.held = null; } }; return e; };
test('only one hand plays: the other one is not taken for it, wherever the first has gone, until it has been away for long', () => {
  const l = createLook(), e = eyes(); let t = 0; const read = (moved = []) => l.read(t += 45, 1280, 720, moved.map(([x, y]) => ({ t, x: x / 1280, y: y / 720 })), e).hand?.side ?? null;
  e.list = [[300, 380, 220, 'Right']]; for (let i = 0; i < 8; i++) assert.equal(read(), 'Right');
  e.list = [[980, 400, 220, 'Left'], [300, 380, 220, 'Right']]; for (let i = 0; i < 20; i++) assert.equal(read(i % 3 ? [] : [[980, 400]]), 'Right', 'the other one comes up and moves about');
  e.held = null; e.list = [[980, 400, 220, 'Left']]; for (let i = 0; i < 20; i++) assert.equal(read(), null, 'the first one is drawn back out of the picture'); e.list.push([300, 380, 220, 'Right']); let n = 0; while (read() !== 'Right') assert.ok(++n < 4, 'and is found again at once');
  e.list.pop(); let long = 0; while (read() !== 'Left') assert.ok(++long < 100); assert.ok(long * 45 > 3000, `it took over after ${long * 45} ms`); for (let i = 0; i < 9; i++) assert.equal(read(), 'Left', 'the player has changed hands');
});
test('a slap from the other end of the picture is still followed: the hand has moved, and nothing is left where it was', () => {
  const l = createLook(), e = eyes(); let t = 0; e.list = [[300, 380, 220, 'Right']]; for (let i = 0; i < 8; i++) l.read(t += 45, 1280, 720, [], e); e.list = []; l.read(t += 45, 1280, 720, [{ t, x: 0.35, y: 0.5 }], e);
  e.list = [[960, 380, 220, 'Right']]; const r = l.read(t += 45, 1280, 720, [{ t, x: 0.75, y: 0.53 }], e); assert.ok(r.hand, 'at the first reading');
});
test('at the start only the two places where a hand should be are looked at', () => {
  const l = createLook(), e = eyes(); l.aim(true); let t = 0; for (let i = 0; i < 6; i++) { const q = l.next(t += 45, 1280, 720); assert.ok(q && q.s < 720); l.saw(t, [], q); } e.list = [[640 + 384, 396, 300, 'Left']]; let n = 0; while (!l.read(t += 45, 1280, 720, [], e).hand) assert.ok(++n < 3);
  l.aim(false); assert.equal(l.next(t += 45, 1280, 720), null, 'then it is found in the whole picture, which is faster');
});
test('the advice about where to hold the hand says what is wrong, for either hand', () => {
  const at = (x, y, tall) => { const l = palm(x, y, tall); return [l, advise(l, 1280, 720)]; }, W = 1280, H = 720, tall = SPOT.tall * H;
  for (const s of [1, -1]) { const x = W * (0.5 - s * SPOT.x), y = H * SPOT.y, say = (dx, dy, k = 1) => at(x + dx, y + dy, tall * k)[1]; assert.deepEqual(say(0, 0), { side: s, ok: true, say: '很好，先別動' }); assert.ok(say(40, -40, 1.2).ok && say(-40, 40, 0.75).ok, 'it need not be exact');
    assert.match(say(0, 0, 0.4).say, /靠近/); assert.match(say(0, 0, 1.8).say, /後退/); assert.match(say(0, 200).say, /再高/); assert.match(say(0, -230).say, /再低/); assert.match(say(s * 230, 0).say, /旁邊/); assert.match(say(-s * 190, 0).say, /中間/); }
  const aim = createAim(), good = at(W * 0.2, H * SPOT.y, tall)[0], bad = at(W * 0.2, H * 0.9, tall)[0]; let r; for (let t = 0; t <= 300; t += 50) r = aim.feed(t, good, W, H); assert.ok(r.k > 0.3 && r.k < 1 && r.side === 1); r = aim.feed(350, null, W, H); assert.ok(r.k > 0.3, 'a blink does not matter'); assert.equal(aim.feed(400, bad, W, H).k, 0, 'leaving does'); for (let t = 450; t <= 1100; t += 50) r = aim.feed(t, good, W, H); assert.equal(r.k, 1);
});
for (const [name, make, miss, more] of [['is held still beside him', (R, end) => arm(-R.in(18, 30), R.in(-12, 4)).hold(end), 0.06, 0.08], ['never keeps still', (R, end) => { const b = arm(-24, -6); while (b.end < end) b.hold(R.in(100, 700)).go([-R.in(16, 32), R.in(-14, 4)], R.in(40, 220)); return b; }, 0.08, 0.16], ['goes up and down', (R, end) => { const b = arm(-22, -45); while (b.end < end) b.hold(R.in(200, 900)).go([-R.in(16, 28), R.in(-8, 2)], R.in(100, 250)).hold(R.in(300, 1500)).go([-22, -45], R.in(100, 250)); return b; }, 0.08, 0.2]])
  test(`one hand slaps while the other ${name}`, () => {
    let meant = 0, missed = 0, extra = 0, wrong = 0, all = 0; for (const n of ['一下就收手', '同方向連打', '快速連打', '蓄力到畫面外']) for (let seed = 1; seed <= 25; seed++) { const [a, no] = HABITS[n](dice(seed)); if (no) continue; const r = judge(film([a, make(dice(seed + 500), a.end)], { seed, size: 1.15, one: true, reader: [36, 60] }), a.strikes); meant += a.strikes.length; missed += r.missed; extra += r.extra; for (const [, w] of film.read) { all++; wrong += w === 1; } }
    assert.ok(missed <= meant * miss && extra <= meant * more, `missed ${missed}, ${extra} too many, of ${meant}`); assert.ok(wrong < all * 0.15, `the other hand in ${wrong} of ${all} readings`);
  });
test('a gentle slap counts, moving a hand about does not', () => {
  const slaps = (lo, hi) => { let n = 0, missed = 0; for (let seed = 1; seed <= 25; seed++) { const R = dice(seed * 13 + 5), v = R.in(lo, hi), a = arm(R.in(22, 30)); for (let i = 0; i < 8; i++) a.hold(R.in(150, 500)).go([R.in(-24, -8)], v * R.in(0.95, 1.05), true).hold(R.in(0, 80)).go([R.in(20, 28)], v * R.in(0.6, 1)); missed += judge(film([a], { seed, size: [1.05, 1.15, 1.25][seed % 3], one: true, reader: [36, 60] }), a.strikes).missed; n += 8; } return missed / n; };
  const soft = slaps(150, 175), fair = slaps(175, 240); assert.ok(soft < 0.2 && fair < 0.05, `missed ${soft} and ${fair}`);
  let extra = 0; for (let seed = 1; seed <= 60; seed++) extra += judge(film(HABITS['慢慢移動'](dice(seed)), { seed, size: [1.05, 1.15, 1.25][seed % 3], one: true, reader: [36, 60] }), []).extra; assert.ok(extra <= 12, `${extra} in 480 slow crossings`);
});
test('the glove stays with the hand: it does not shoot past one that stopped, and goes along with one that cannot be read', () => {
  const H = createHands(), W = 1280, k = 60 / 960, spot = (x, amount = 0.8) => ({ amount: 0.1, spots: [{ x: 0.5 - x / k / W, y: 0.5, amount }] }), none = { amount: 0, spots: [] };
  const read = (t, x) => H.feed({ time: t, w: W, h: 720, side: ['Right'], image: [hand21.map(([a, b]) => ({ x: 0.5 - (x + a) / k / W, y: 0.5 - b / k / 720 }))], world: [hand21.map(([a, b]) => ({ x: -a / 100, y: -b / 100, z: 0 }))] });
  for (let t = 0; t <= 300; t += 50) { read(t, 40); H.feedBlur(t, none, W, 720); } read(350, 30); H.feedBlur(350, spot(30), W, 720); read(400, 20); H.feedBlur(400, spot(20), W, 720); H.feedBlur(433, none, W, 720); H.feedBlur(466, none, W, 720);
  for (const now of [440, 480, 550, 700]) assert.ok(Math.abs(H.shown(H.slots[0], now)?.x - 20) < 3, `stopped at 20, shown at ${H.shown(H.slots[0], now)?.x} after ${now - 400} ms`);
  H.feedBlur(733, spot(26), W, 720); H.feedBlur(766, spot(33), W, 720); const x = H.shown(H.slots[0], 780).x; assert.ok(x > 30 && x < 44, `moved on to 33, shown at ${x}`); assert.equal(H.shown(H.slots[0], 3000), null); assert.equal(H.shown(H.slots[1], 780), null);
});
test('slaps at a head in mid-air count, and what is over hurts the next one, but not too much', () => {
  const g = game('rounds'); let r; for (let t = 0; !r?.ko; t += 700) r = g.hit(80, 1, t); const n = g.n; assert.ok(g.chase(60, 1, 9000).damage >= 60); assert.equal(g.n, n + 1); g.next(); assert.equal(g.hp, FOES[1].hp - 60);
  g.chase(40, 1, 20000); assert.equal(g.hp, FOES[1].hp - 100); for (let i = 0; i < 40; i++) g.chase(100, 1, 30000 + i * 3000); assert.equal(g.hp, 1, 'he has to be there to be knocked out');
  const h = game('rounds'); r = null; for (let t = 0; !r?.ko; t += 700) r = h.hit(80, 1, t); for (let i = 0; i < 9; i++) h.chase(100, 1, 9000 + i * 3000); h.next(); assert.ok(h.hp >= FOES[1].hp * 0.69); h.next(); assert.equal(h.hp, FOES[2].hp);
  const q = game('rush'); q.hit(50, 1, 0); assert.equal(q.chase(50, 1, 900), null, 'the clock is standing still'); assert.equal(q.n, 1);
});
/** Someone who slaps ten times in a row. off: how far from the middle he sits; v: how fast; wait: how long the hand rests in between. */
const row = (seed, { off = 0, v = [280, 500], wait = [150, 500] } = {}) => { const R = dice(seed * 13 + 5), u = R.in(...v), a = arm(R.in(22, 30) + off); for (let i = 0; i < 10; i++) { const to = R.in(-24, -12) + off; a.hold(R.in(...wait)).go([to], u * R.in(0.9, 1.1), true).hold(R.in(0, 80)).go([R.in(20, 28) + off], u * R.in(0.6, 1)); } return a; };
const plays = { size: 1.15, one: true, first: 0, reader: [36, 60] };
test('very fast slaps count while the other hand is raised and lowered', () => {
  const lifts = (R, end) => { const b = arm(-22, -45); while (b.end < end) b.hold(R.in(200, 900)).go([-R.in(16, 28), R.in(-8, 2)], R.in(100, 250)).hold(R.in(300, 1500)).go([-22, -45], R.in(100, 250)); return b; };
  let n = 0, missed = 0, extra = 0; for (let seed = 1; seed <= 60; seed++) { const [a] = HABITS['揮很快'](dice(seed)), r = judge(film([a, lifts(dice(seed + 500), a.end)], { ...plays, seed }), a.strikes); n += a.strikes.length; missed += r.missed; extra += r.extra; }
  assert.ok(missed <= n * 0.05 && extra <= n * 0.05, `missed ${missed}, ${extra} too many, of ${n}`);
});
test('someone who sits to one side, with his hand at the edge of the picture, is not missed more often', () => {
  let missed = 0, extra = 0; for (let seed = 1; seed <= 60; seed++) { const a = row(seed, { off: 14 }), r = judge(film([a], { ...plays, seed }), a.strikes); missed += r.missed; extra += r.extra; } assert.ok(missed <= 20 && extra <= 12, `missed ${missed}, ${extra} too many, of 600`);
});
test('one missed slap does not turn the sides around for all that follow', () => {
  for (const [seed, how] of [[409, { v: [600, 900] }], [432, { wait: [0, 30] }]]) { const a = row(seed, how), r = judge(film([a], { ...plays, seed }), a.strikes); assert.ok(r.missed <= 1 && r.extra <= 1, `${seed}: missed ${r.missed}, ${r.extra} too many, of 10`); }
});
test('a slap that is a little too gentle counts when it is tried again', () => {
  let first = 0, later = 0; for (let seed = 1; seed <= 40; seed++) { const R = dice(seed * 17 + 3), a = arm(R.in(22, 30)); for (let i = 0; i < 6; i++) a.hold(R.in(300, 600)).go([R.in(-24, -14)], R.in(120, 135), true).hold(R.in(0, 80)).go([R.in(20, 28)], R.in(90, 130)); const done = new Set(judge(film([a], { ...plays, seed }), a.strikes).pairs.map(p => p[1])); a.strikes.forEach((s, i) => { if (done.has(s)) i ? later++ : first++; }); }
  assert.ok(later / 200 > 0.65, `${later} of 200 counted, and ${first} of 40 the first time`);
});
test('a bit of the face taken for a tiny hand does not make the real one jump', () => {
  const H = createHands({ one: true }), W = 1280, none = { amount: 0, spots: [] }, hits = [];
  const read = (t, x, k) => { hits.push(...H.feedBlur(t, none, W, 720), ...H.feed({ time: t, w: W, h: 720, side: ['Right'], image: [hand21.map(([a, b]) => ({ x: 0.5 - (x + a) / k / W, y: 0.5 - b / k / 720 }))], world: [hand21.map(([a, b]) => ({ x: -a / 100, y: -b / 100, z: 0 }))] })); };
  let t = 0; for (; t < 600; t += 60) read(t, 22, 60 / 960); for (; t < 1300; t += 60) read(t, -5, 150 / 960); const far = []; for (; t < 2200; t += 60) { read(t, 22, 60 / 960); far.push(H.slots[0].at.x); }
  assert.ok(Math.max(...far) < 28, `the hand at 22 was taken to be at ${Math.max(...far).toFixed(0)}`); assert.equal(hits.length, 0);
});
test('a hand drawn back from a push at the camera, and smaller again, is still the hand', () => {
  let n = 0, missed = 0; for (let seed = 1; seed <= 60; seed++) for (const size of [1.05, 1.25]) { const arms = HABITS['往前推掌'](dice(seed)), all = arms.flatMap(a => a.strikes); missed += judge(film(arms, { ...plays, seed, size }), all).missed; n += all.length; }
  assert.ok(missed <= n * 0.035, `missed ${missed} of ${n}`);
});
