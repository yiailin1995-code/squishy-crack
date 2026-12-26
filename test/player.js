// A made-up player in front of a made-up webcam, for testing the slaps: an arm that swings, comes back, hesitates and drops, filmed 30 times a
// second with motion blur, and a hand reader that is late, shaky, and loses the hand when it is fast. Same seed, same performance.
import { createHands, CHEEK } from '../src/slap/swing.js';
import { createLook } from '../src/slap/look.js';

export const dice = seed => { let r = seed * 7919 % 2147483647 || 1; const u = () => (r = r * 16807 % 2147483647) / 2147483647; return { u, n: () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(6.2832 * u()), in: (a, b) => a + (b - a) * u() }; };
const ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u);

/** An arm: go(to, speed) moves it there at that top speed in cm/s, hold(ms) waits. It swings from the shoulder, so in the middle of the picture it is nearer the camera. */
export function arm(x, y = 0, z = 62, { dip = 9 } = {}) {
  const legs = [], strikes = []; let t = 600, at = [x, y, z];
  const me = {
    strikes, get end() { return t; },
    go(to, speed, slap = false) {
      const a = at, b = [to[0], to[1] ?? a[1], to[2] ?? a[2]], long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ms = 1875 * long / speed, sway = Math.abs(b[0] - a[0]) > 20 ? dip * Math.min(1, Math.abs(b[0] - a[0]) / 45) : 0;
      const leg = { t, ms, at: u => { const k = ease(u); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - sway * Math.sin(Math.PI * k)]; } }; legs.push(leg);
      if (slap) { let u = 0; const push = slap === 'push', side = push ? Math.sign(a[0]) || 1 : Math.sign(a[0]); while (u < 1 && (push ? leg.at(u)[2] > (a[2] + b[2]) / 2 : side * leg.at(u)[0] > CHEEK)) u += 0.002; strikes.push({ t: t + u * ms, side, speed, push }); }
      t += ms; at = b; return me;
    },
    hold(ms) { t += ms; return me; },
    where(time) { let p = legs.length ? legs[0].at(0) : at; for (const l of legs) if (time >= l.t) p = l.at((time - l.t) / l.ms); return p; },
  };
  return me;
}

const HAND = Array.from({ length: 21 }, (_, i) => { const f = (i - 1) / 4 | 0, j = (i - 1) % 4; return !i ? [0, -7] : f ? [4.4 - f * 1.9, 2 + j * 2.6] : [3 + j * 1.4, -5 + j * 2]; });
/** What motion.js tells about a part of the picture: how much of it is covered by something else than so many pictures ago. The noise makes it a little uncertain. */
function changed(pages, W, H, F, R, x0, y0, x1, y1, ago) {
  if (!pages[ago]) return null; let n = 0, all = 0;
  const what = (hands, u, v) => { for (const [i, { p: [x, y, z], smear }] of hands.entries()) { const a = -(u - 0.5) * W * z / F - x, b = -(v - 0.5) * H * z / F - y; if (Math.abs(a) < 4.5 + smear / 2 && b > -7 && b < 10) return `${i} ${Math.round(x / 4)} ${Math.round(y / 4)}`; if (b <= -7 && Math.abs(a - b * 0.15) < 4) return `arm ${i} ${Math.round(x / 3)}`; } return ''; };
  for (let i = 0.5; i < 6; i++) for (let j = 0.5; j < 6; j++) { n++; const u = x0 + (x1 - x0) * i / 6, v = y0 + (y1 - y0) * j / 6; if (what(pages[0], u, v) !== what(pages[ago], u, v)) all++; }
  return Math.min(1, Math.max(0, all / n + R.n() * 0.08));
}
/** Film the arms (right one first) and return every slap the game would have played. size: how much bigger than it is the reader takes the hand to be;
    everything then seems further away and faster. With the real reader and a smallish hand it came to 1.16. one: read a single hand, as the page does;
    the reader then follows whichever it got hold of, and look.js has to notice when it is the wrong one. first: which one was held up at the start. */
export function film(arms, { seed = 1, reader = [42, 68], exposure = 20, fps = 30, blur = true, size = 1, wide = true, one = false, first = 0, make = () => createHands({ one }) } = {}) {
  const W = 640, H = wide ? 360 : 480, F = H * 4 / 3, seen = (p, more = 0) => Math.abs(p[0]) < p[2] * W / F / 2 + more && Math.abs(p[1]) < p[2] * H / F / 2 + more;
  const R = dice(seed), hands = make(), end = Math.max(...arms.map(a => a.end)) + 700, hits = [], later = []; let free = 0, shot = null, sent = -1, before = null, last = -1e9, turning = 0;
  const take = (now, list) => { for (const h of list) if (now - last >= 120) { last = now; hits.push({ t: now, ...h }); } };
  const lost = arms.map(() => 0), look = createLook(); let moved = [], held = -1; const past = [], own = dice(seed + 7919); film.read = []; // which hand was read, for the tests
  if (one && first !== null && seen(arms[first].where(0))) { const [x, y, z] = arms[first].where(0); look.next(0, W, H); look.follow(0, 0.5 - x / z * F / W, 0.5 - y / z * F / H); held = first; hands.begin?.(Math.sign(x));
    const shown = HAND.map(([a, b]) => ({ x: 0.5 - (x - a * (first ? -1 : 1)) / z * F / W, y: 0.5 - (y + b) / z * F / H })); look.aim(true); for (let i = 0; i < 6; i++) look.saw(i * 50 - 300, [{ image: shown, side: first ? 'Left' : 'Right' }], look.next(i * 50 - 300, W, H)); look.aim(false); } // held up in the drawn hand, as before every game
  for (let t = 0, frame = 0, draw = 0; t < end; t += 4) {
    if (t >= frame) { // a picture is taken; the page has it 30 ms later
      frame += fps === 30 ? 33.3 : 1000 / fps; const now = arms.map(a => { const p = a.where(t), q = a.where(t - exposure); return { p: p.map((v, i) => (v + q[i]) / 2), smear: Math.hypot(p[0] - q[0], p[1] - q[1]) }; }), took = t;
      later.push([t + 30, () => { shot = { t: took, hands: now }; past.unshift(now); if (past.length > 20) past.pop(); const pages = [...past];
        if (blur && before) { // what moved: the hand, more vaguely when it smears; its arm below it; then the head and the shoulder, which go along with a slap
          const spots = [], add = (x, y, z, amount) => { const u = 0.5 - x / z * F / W, v = 0.5 - y / z * F / H; if (amount > 0.3 && u > 0 && u < 1 && v > 0 && v < 1) spots.push({ x: u, y: v, amount }); }; let far = 0;
          now.forEach((h, i) => {
            const o = before[i].p, d = Math.hypot(h.p[0] - o[0], h.p[1] - o[1]); far = Math.max(far, d); if (d < 1.2 || !seen(h.p, -2)) return; const m = Math.min(1, 0.25 + d / 12), full = m * R.in(0.6, 1) * (1 - Math.min(0.55, h.smear * 0.02));
            add(h.p[0] + R.n() * (1.2 + h.smear * 0.12), h.p[1] + 1 + R.n(), h.p[2], full); add(h.p[0] * 0.85 + R.n() * 2, h.p[1] - 15, h.p[2], m * R.in(0.4, 0.95));
            if (d > 9 && R.u() < 0.4) add((i ? -1 : 1) * R.in(9, 24), -18, 60, R.in(0.3, 0.5));
          });
          if (turning > 5 && R.u() < 0.7) add(R.in(-4, 4), R.in(-1, 4), 60, R.in(0.3, 0.65)); turning = Math.max(far, turning * 0.6);
          for (const q of spots) moved.push({ t: took, x: q.x, y: q.y }); const list = hands.feedBlur(took, { changed: (...a) => changed(pages, W, H, F, own, ...a), amount: spots.reduce((a, q) => a + q.amount * 0.05, 0), spots: spots.sort((a, b) => b.amount - a.amount).slice(0, 3) }, W, H); for (const h of list) if (one && h.dot) look.follow(took, h.dot.x, h.dot.y); take(t + 30, list);
        }
        before = now; }]);
    }
    for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= t) { const [[, f]] = later.splice(i, 1); f(); }
    if (t >= free && shot && shot.t > sent) {
      sent = shot.t; let image = [], world = [], side = [], looks = 1, other = false; const whose = [];
      shot.hands.forEach(({ p, smear }, i) => {
        const [x, y, z] = p, inside = seen(p, -1), miss = 1 / (1 + Math.exp(-(smear - 7) / 1.3)); // two centimetres of smear are nothing, ten are too much
        if (!inside || R.u() < miss || (lost[i] && R.u() < 0.25)) { lost[i] = 1; return; } lost[i] = 0;
        const turned = 1 + Math.min(0.2, smear * 0.02), k = (1 + R.n() * (0.015 + smear * 0.01)) / turned, dx = R.n() * (0.25 + smear * 0.12), dy = R.n() * (0.25 + smear * 0.12), m = i ? -1 : 1;
        image.push(HAND.map(([a, b]) => ({ x: 0.5 - (x + dx - a * m * k) / z * F / W, y: 0.5 - (y + dy + b * k) / z * F / H }))); world.push(HAND.map(([a, b]) => ({ x: a * m * size / 100, y: -b * size / 100, z: 0 }))); side.push((R.u() < 0.01 + smear * 0.02) === !i ? 'Left' : 'Right'); whose.push(i);
      });
      if (one) {
        const all = image.map((l, i) => ({ image: l, side: side[i], i, who: whose[i] })), any = list => list.length ? [list[Math.floor(R.u() * list.length)]] : []; looks = 0;
        const res = look.read(shot.t, W, H, moved.splice(0), {
          whole() { looks++; const a = all.filter(a => a.who === held), b = a.length ? a : any(all); held = b[0]?.who ?? -1; return b; }, forget() { held = -1; },
          near(q) { looks++; return any(all.filter(a => { const p = a.image[9]; return p.x * W > q.x && p.x * W < q.x + q.s && p.y * H > q.y && p.y * H < q.y + q.s; })); },
        }), r = res.hand; other = res.other;
        film.read.push([shot.t, r ? r.who : -1]); const pick = list => r ? [list[r.i]] : []; image = pick(image); world = pick(world); side = pick(side);
      }
      const ms = R.in(...reader) + (one ? (looks - 1) * 32 : lost.some(Boolean) ? 12 : 0), d = { time: shot.t, w: W, h: H, image, world, side, other }; free = t + ms; later.push([t + ms, () => take(t + ms, hands.feed(d))]);
    }
    if (t >= draw) { draw += 33.3; take(t, hands.update(t)); }
  }
  return hits;
}

/** Compare with what the player meant: { missed, extra, late: [ms], off: [hit, strike] }. */
export function judge(hits, strikes) {
  const left = [...hits], pairs = []; let missed = 0;
  for (const s of [...strikes].sort((a, b) => a.t - b.t)) { const i = left.findIndex(h => h.t > s.t - 110 && h.t < s.t + 280 && (s.push || h.side === s.side)); if (i < 0) missed++; else pairs.push([left.splice(i, 1)[0], s]); }
  return { missed, extra: left.length, late: pairs.map(([h, s]) => h.t - s.t), pairs };
}

/** What people do. Each returns the arms; the slaps they mean are in arm.strikes. */
export const HABITS = {
  '一下就收手': R => { const s = R.u() < 0.5 ? 1 : -1, a = arm(27 * s).hold(R.in(200, 500)).go([-R.in(18, 27) * s], R.in(230, 650), true).hold(R.in(0, 250)).go([R.in(18, 27) * s], R.in(110, 420)); return s > 0 ? [a] : [arm(60, -60), a]; },
  '同方向連打': R => { const s = R.u() < 0.5 ? 1 : -1, a = arm(26 * s), v = R.in(250, 600); for (let i = 0; i < 5; i++) a.hold(R.in(0, 160)).go([-R.in(16, 26) * s], v * R.in(0.85, 1.15), true).hold(R.in(0, 80)).go([R.in(18, 27) * s], v * R.in(0.5, 1)); return s > 0 ? [a] : [arm(60, -60), a]; },
  '快速連打': R => { const a = arm(24), v = R.in(330, 520); for (let i = 0; i < 6; i++) a.go([-R.in(14, 20)], v, true).go([R.in(17, 24)], v * R.in(0.7, 1)); return [a]; },
  '停在臉前': R => { const a = arm(R.in(22, 28)), v = R.in(280, 480); for (let i = 0; i < 5; i++) a.hold(R.in(150, 450)).go([R.in(0, 7)], v * R.in(0.9, 1.1), true).hold(R.in(0, 90)).go([R.in(20, 27)], v * R.in(0.6, 1)); return [a]; },
  '收回不遠': R => { const a = arm(R.in(22, 28)), v = R.in(280, 480); for (let i = 0; i < 5; i++) a.hold(R.in(150, 450)).go([-R.in(12, 24)], v * R.in(0.9, 1.1), true).hold(R.in(0, 90)).go([R.in(9.5, 14)], v * R.in(0.6, 1)); return [a]; },
  '左右手輪流': R => { const a = arm(26), b = arm(-26), v = R.in(250, 550); for (let i = 0; i < 3; i++) { a.go([-R.in(12, 20)], v, true).go([26], v * 0.6); b.hold(a.end - b.end + R.in(0, 80)).go([R.in(12, 20)], v, true).go([-26], v * 0.6); a.hold(Math.max(0, b.end - a.end)); } return [a, b]; },
  '蓄力到畫面外': R => { const a = arm(26); for (let i = 0; i < 3; i++) a.go([R.in(36, 46)], 180).hold(R.in(60, 500)).go([-R.in(14, 26)], R.in(350, 700), true).hold(R.in(0, 150)).go([26], R.in(150, 400)); return [a]; },
  '往前推掌': R => { const a = arm(R.in(-6, 8), 0, 82); for (let i = 0; i < 4; i++) a.hold(R.in(80, 400)).go([a.where(1e9)[0], 0, 44], R.in(230, 480), 'push').hold(R.in(0, 150)).go([a.where(1e9)[0], 0, 82], R.in(120, 300)); return [a]; },
  '停在另一邊再反手': R => { const a = arm(27).go([-24], R.in(300, 500), true); a.hold(R.in(800, 1200)).go([24], R.in(380, 600), true); return [a]; },
  '假動作': R => { const a = arm(27); for (let i = 0; i < 4; i++) a.hold(R.in(100, 400)).go([R.in(14.5, 18)], R.in(120, 260)).hold(R.in(0, 150)).go([27], R.in(100, 250)); return [a]; },
  '慢慢移動': R => { const a = arm(24); for (let i = 0; i < 4; i++) a.go([-24], R.in(50, 125)).hold(R.in(0, 300)).go([24], R.in(50, 125)); return [a]; },
  '舉手和放下': R => { const a = arm(R.in(14, 24), -45); for (let i = 0; i < 3; i++) a.go([R.in(8, 24), 0], R.in(120, 350)).hold(R.in(200, 700)).go([R.in(4, 22), -45], R.in(150, 400)).hold(300); return [a]; },
  '前後晃動': R => { const a = arm(R.in(-8, 8), 0, 62); for (let i = 0; i < 6; i++) a.go([R.in(-9, 9), R.in(-6, 6), R.in(54, 70)], R.in(50, 150)); return [a]; },
  '揮很快': R => { const a = arm(26); for (let i = 0; i < 4; i++) a.hold(R.in(100, 400)).go([-R.in(20, 60)], R.in(750, 1300), true).hold(R.in(50, 400)).go([26], R.in(250, 700)); return [a]; },
  '揮出另一邊畫面': R => { const a = arm(26); for (let i = 0; i < 3; i++) a.hold(R.in(100, 300)).go([-R.in(55, 68)], R.in(350, 800), true).hold(R.in(50, 1500)).go([26], R.in(200, 500)); return [a]; },
  '兩邊都出畫面連打': R => { const a = arm(24).hold(300).go([60], 220); for (let i = 0; i < 4; i++) a.hold(R.in(0, 150)).go([-R.in(52, 62)], R.in(450, 900), true).hold(R.in(0, 100)).go([60], R.in(300, 600)); return [a]; },
  '沒看過手就揮': R => { const a = arm(66).hold(R.in(600, 2000)).go([-R.in(18, 60)], R.in(400, 900), true).hold(R.in(100, 400)).go([66], R.in(250, 450)); return [a]; },
  '在畫面外蓄力很久': R => { const a = arm(24).hold(300).go([64], 220).hold(R.in(2600, 4500)).go([-R.in(16, 55)], R.in(400, 900), true).hold(200).go([24], 300); return [a]; },
  '打完手留在外面再回來': R => { const a = arm(26).hold(200).go([-62], R.in(400, 700), true).hold(R.in(1500, 3500)).go([26], R.in(150, 330)).hold(400); return [a]; },
  '沒有舉手': R => [arm(110).hold(R.in(4500, 6500))],
};
