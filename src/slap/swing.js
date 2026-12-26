// From where a hand is to a slap: when it lands, on which cheek, and how hard. No page and no 3D in here, so it can be tested.
// Lengths are centimetres as the player sees them: x to the right, y up, z away from the camera. Times are ms, speeds cm/s.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const CHEEK = 10;       // the hand lands when it gets this close to the middle of the picture, from either side
export const LEAST = 200;      // slower than this is only moving a hand about; a small hand seems to move faster than it does, so leave some room
export const CAMERA_TOP = 800; // this fast, from far enough back, is full power: 8 metres a second is about as hard as people slap
export const POINTER = { top: 1400, least: 130, both: true }; // a mouse flies more easily than an arm, and has no side of its own
const REACH = 24;  // a hand further above or below the middle than this misses
const ARM = 14;    // a slap starts from at least this far out
const NEAR = 5;    // or, if it is known which side it slaps from, from here: some take it back only a little
const OVER = 6;    // and then it lands after this much of a swing, though the line is behind it already
const COME = 16;   // brought back this far it can slap again, though it is not all the way back
const SPAN = 26;   // a swing this wide is meant, even if it is
const GENTLE = 0.93; // only this fast, against LEAST
const SOFT = 0.76; // against LEAST: a gentle slap, if it was this fast over at least
const LONG = 140;  // ms, which leaves out the shaking, and went
const WAY = 20;    // cm from where it set out
const MILD = 0.73; // and even this, if the player has just been told that a slap was too slow and tries again within
const AGAIN = 6000; // ms. With MILD any lower, moving a hand to and fro in front of the face begins to count
const HOLD = 400;  // ms: a hand held up for longer than this says no more about the side it slaps from
const TINY = 1.6;  // a hand this much smaller than it was a moment ago is something else: in the dark, a bit of the face
const SHAKY = 0.8; // the fastest of several readings is a lucky one
const LEAP = 1.7;  // from rest to somewhere else, the top speed is at least this much above the average
const SPRINT = 200; // ms; a slap is through by then, and a hand that takes its time has been read on the way
const STEPS = 2;   // readings from the last one at rest to the one over here: more of them, and its speed was seen
const RUN = 12;    // cm; a shorter way than this says nothing
const TRIED = 0.65; // of LEAST: a hand that crosses the face at this speed was meant to slap
const PEAK = 180;  // ms: it may already be slowing down when it lands
const DRAW = 20;   // drawn back this far beyond the cheek is a full wind-up
const PUSH = 20;   // a slap towards the camera covers at least this much
const REST = 220;  // between two slaps of the same hand
const PAST = 50;   // out across the face and back takes longer than this; a reading that says otherwise was taken before the slap and has only just arrived
const PAUSE = 600; // a hand that has kept still for this long may slap from where it is
const BACKHAND = 1.9; // how much faster than LEAST it must be from the wrong side: going back in a hurry is not a slap
const APART = 45;  // two readings closer together than this say more about the shaking than about the speed
const CHECKED = 0.9; // the speed over the whole stretch may be this much below what is needed, else it was only a shaky reading
const UNREAD = 1.15; // and at least this much above LEAST when the hand itself was not read, only something moving
const SURER = 1.8; // what a speed seen for a shorter time than that must be, against one seen for longer
const WINDOW = 50; // the shortest stretch of a swing its speed is taken from
const BRIEF = 0.65; // of the speed from one picture to the next, if there is nothing longer to go by
const SWING = 84;  // a swing over 45 cm that starts and ends at rest is over in this many cm at its top speed
const NEARER = 0.95; // half-way through a swing the hand is nearer the camera than when it was measured, and looks faster
const GUESS = 160; // how far ahead of the last reading the hand may be guessed
const FASTER = 1.5; // at most this much faster than the last two readings say
const EASE = 0.5;  // an arm does not go on speeding up evenly; half is what comes closest over many made-up swings
const STAYS = 1000; // a hand that was not read for this long, with nothing moving since, is still shown where it was
const GLIDE = 90;  // and one that moves is shown this far ahead of what was last seen of it,
const GLIDES = 10; // but no further than this many cm: it may have stopped, and a hand that shoots past and comes back looks wrong
const LOST = 450;  // a hand unseen for longer than this has left the picture,
const AWAY = 2500; // but may have been drawn back out of it, and for so long is still the same hand

/** 1…100. Mostly speed; the last three tenths are for how far the hand was drawn back. */
export function powerOf(speed, travel = 1, top = CAMERA_TOP, least = LEAST) {
  const s = clamp((speed - least * 0.75) / (top - least * 0.75), 0, 1);
  return Math.max(1, Math.round(100 * s ** 0.9 * (0.7 + 0.3 * clamp(travel, 0, 1))));
}
const USUAL = 60;  // how far from the camera people hold their hand, for as long as none was seen
export const GRADES = [[90, '飛天巴掌'], [70, '大耳光'], [45, '好響'], [20, '啪'], [0, '摸一下']];
export const gradeOf = power => GRADES.find(g => power >= g[0])[1];

/** The fastest stretch of a swing from that side, over at least WINDOW ms. The shorter the whole swing, the more its peak is flattened by looking at a stretch of it. */
function fastest(track, side) {
  const most = Math.max(...track.map(p => side * p.x)), path = []; let low = 1e9, best = 0;
  for (const p of track.slice(track.findLastIndex(p => side * p.x > most - 1))) if (side * p.x <= low + 3) { path.push(p); low = Math.min(low, side * p.x); } // from where it set out; what seems to go back on the way is only the place it left
  for (let i = 0; i < path.length; i++) for (let j = i + 1; j < path.length; j++) { const d = path[j].t - path[i].t; if (d >= WINDOW) { const v = -side * (path[j].x - path[i].x) / d * 1000, u = v * d / 1000 / SWING; best = Math.max(best, v / Math.max(0.75, 1 - u * u * 2 / 3)); } }
  return best * NEARER;
}

/** One hand. Feed it readings; it says when a slap lands. A slap is only over when the hand has gone back to where it came from:
    going back is no slap. With `both` (a mouse) every crossing counts. */
export function createSwing({ top = CAMERA_TOP, least = LEAST, both = false } = {}) {
  let trail = [], blur = [], armed = null, gone = false, hitAt = -1e9, level = null;
  let done = null, slow = 0; // the slap { side, push } the hand has yet to come back from; for a push, how many readings in a row it has not gone on
  let tried = null, why = null; // a slap that has not counted so far { t, why }; and why it never did
  let calm = []; // when nothing moved, lately
  let gentle = -1e9; // when it last slapped too softly to count, or only just hard enough
  let first = 0, visits = []; // the side the hand was held up on; where it has been
  let early = null; // it was seen to come back before it was read there: { t, done }
  let home = 0, still = null, since = -1e9; // the side it slaps from; since when it has kept still; since when it may push
  const last = () => trail.at(-1);

  /** The newest reading against one a little older. Distance is the shakiest number, so it is compared over a longer time. */
  function velocity() {
    const b = last(), v = { x: 0, y: 0, z: 0 }; if (!b) return v;
    const before = ms => { let a = null; for (let i = trail.length - 2; i >= 0; i--) { if (b.t - trail[i].t > LOST) break; a = trail[i]; if (b.t - a.t >= ms) break; } return a && b.t - a.t >= 8 ? a : null; };
    const a = before(APART), c = before(90); if (!a) return v;
    v.x = (b.x - a.x) / (b.t - a.t) * 1000; v.y = (b.y - a.y) / (b.t - a.t) * 1000; v.z = (b.z - c.z) / (b.t - c.t) * 1000; v.side = (b.x - c.x) / (b.t - c.t) * 1000;
    return v;
  }
  /** The speed over the two readings before those of velocity(), and the times it was measured at. */
  function earlier() {
    const b = last(); let i = trail.length - 2; while (i > 0 && b.t - trail[i].t < APART) i--;
    const a = trail[i]; let j = i - 1; while (j > 0 && a.t - trail[j].t < APART) j--;
    const o = trail[j]; return !o || b.t - a.t > LOST || a.t - o.t > LOST ? null : { a, b, o, x: (a.x - o.x) / (a.t - o.t) * 1000 };
  }
  /** A slap is over in three or four readings, and the speed between two of them is an average that is already out of date:
      the hand is still speeding up. How much faster is it at time t? */
  function rush(t, side) {
    const e = earlier(); if (!e) return 1;
    const v = -side * (e.b.x - e.a.x) / (e.b.t - e.a.t), u = -side * e.x / 1000; if (v <= u) return Math.min(FASTER, u / Math.max(v, 1e-6));
    return clamp(1 + (v - u) / ((e.b.t - e.o.t) / 2) * (t - (e.a.t + e.b.t) / 2) / v * EASE, 1, FASTER);
  }
  /** The fastest stretch of a push, lately. The average would take in the start, when the hand was barely moving. */
  function thrust() {
    const b = last(); let most = 0;
    for (let i = trail.length - 2; i >= 0 && b.t - trail[i + 1].t < 130; i--) { const a = trail[i], c = trail.find(q => q.t - a.t >= 40); if (c) most = Math.max(most, (a.z - c.z) / (c.t - a.t) * 1000); }
    return most;
  }
  /** The fastest stretch of a swing, from the readings and from what moved in the picture between them. From one picture to the next
      is too short: the fastest of many shaky steps is always too fast. Null if nothing was seen to move between the readings. */
  function pace(t, side) {
    const seen = blur.filter(m => m.t <= t && t - m.t < 300); if (!seen.length) return null;
    return fastest([...trail.filter(q => !q.guess && q.t <= t && t - q.t < 300), ...seen].sort((a, b) => a.t - b.t), side);
  }
  /** Where the hand has been: out on one side, in front of the face (0), on the other side; and from when to when. */
  function visit(t, x) {
    const z = Math.abs(x) > CHEEK ? Math.sign(x) : 0, v = visits.at(-1); if (v && t < v.from) { const o = visits.findLast(o => o.z === z && o.from <= t); if (o) o.to = Math.max(o.to, t); return; } // readings are late
    if (v?.z === z) v.to = Math.max(v.to, t); else { visits.push({ z, from: t, to: t }); if (visits.length > 8) visits.shift(); }
  }
  /** Is this only the way back? Someone who really slaps from the other side than the one the hand was held up on has kept it there for a moment;
      a hand that was over there for less time than it was at home before that has slapped, and nobody noticed. */
  function homeward(side) {
    if (both || !first || side === first) return false; const a = visits.findLast(v => v.z === side), b = a && visits.findLast(v => v.z === first && v.from < a.from);
    return !!b && Math.min(b.to - b.from, HOLD) > a.to - a.from + 80;
  }
  function land(t, side, speed, travel, push) {
    if (!push && homeward(side)) { home = first; done = tried = null; armed = { side: first, t, out: -1e9 }; blur = []; since = t; return null; }
    speed = Math.min(speed, top * 1.6); travel = clamp(travel, 0, 1);
    hitAt = t; armed = tried = null; blur = []; trail = trail.slice(-1); slow = 0; if (!both) { done = { side, push }; if (!push) home = side; }
    return { side, speed, push, travel, power: powerOf(speed, travel, top, least) };
  }
  /** How far out it was lately, before this swing. */
  const out = (t, side) => Math.max(-99, ...trail.filter(q => t - q.t < 700).map(q => side * q.x));
  /** It lands here, seen from that side. */
  const line = (t, side) => both || home !== side ? CHEEK : Math.min(CHEEK, out(t, side) - OVER);
  const need = (side, wide = 0) => home && side !== home ? least * BACKHAND : !both && wide > SPAN ? least * GENTLE : least;
  /** The fastest it has come in from that side within PEAK ms. */
  function peak(t, side) {
    let v = 0; for (let j = trail.length - 1; j > 0 && t - trail[j].t < PEAK; j--) { const a = trail.findLast((q, i) => i < j && trail[j].t - q.t >= APART); if (a && trail[j].t - a.t < LOST) v = Math.max(v, -side * (trail[j].x - a.x) / (trail[j].t - a.t) * 1000); } return v;
  }
  /** The fastest it has come in over at least LONG ms. */
  function steady(t, side) {
    const run = trail.filter(q => !q.guess && t - q.t < 400 && q.t > hitAt + PAST); let v = 0;
    for (let i = 0; i < run.length; i++) { const b = run.find(q => q.t - run[i].t >= LONG); if (b && b.t - run[i].t < LONG * 2) v = Math.max(v, -side * (b.x - run[i].x) / (b.t - run[i].t) * 1000); } return v;
  }
  /** It was at rest out there, could not be read on the way, and now it is here. How fast must it have been? The time it still kept still does not count. */
  function leapt(t, side) {
    const b = last(), far = out(t, side), a = trail.findLast(q => q.t < b.t && !q.guess && q.t > hitAt + PAST && side * q.x > far - 2.5); if (!a || both || home === -side || t - a.t > LOST || trail.filter(q => !q.guess && q.t > a.t).length > STEPS) return 0;
    let from = a.t, best = 0; for (const q of calm) if (q > from && q - from < 45) from = q; if (t - from > SPRINT) return 0;
    for (const q of [...blur.filter(m => m.t > from && m.t < b.t), b]) { const d = side * (a.x - q.x); if (d > RUN && Math.abs(b.y - a.y) < d * 0.8) best = Math.max(best, d / Math.max(q.t - from, APART) * 1000 * LEAP); }
    return best;
  }
  /** Could it have been no faster than v, for all that was seen of it? An arm that goes from rest to rest does so evenly (see SWING), so a few places and their times
      leave little room, while the speed from one reading to the next is only an average, and far too low for a short swing. */
  function slower(t, side, v) {
    const seen = [...trail.filter(q => !q.guess && t - q.t < 500 && q.t > hitAt + PAST).map(q => [q.t, side * q.x, 1]), ...blur.filter(m => t - m.t < 500 && m.t <= t && m.t > hitAt + PAST).map(m => [m.t, side * m.x, 0.15])], far = out(t, side), low = Math.min(...seen.map(q => q[1])), most = 3 * seen.reduce((a, q) => a + q[2], 0) + 2;
    const still = seen.filter(q => q[2] === 1 && q[1] > far - 3); if (far < ARM || still.length < 2 || still.at(-1)[0] - still[0][0] < 30) return true; // it was not seen to set out
    for (const more of [0, 5, 12, 22, 34]) for (const k of [1, 0.8, 0.6, 0.45, 0.33, 0.24]) { const d = far - low + more, long = 1875 * d / (v * k); // it may be on its way still
      for (let from = t - 60 - Math.max(500, long); from < t; from += 12) { let e = 0; for (const [at, x, w] of seen) { const u = clamp((at - from) / long, 0, 1), r = far - d * u * u * u * (10 - 15 * u + 6 * u * u) - x; e += r * r * w; if (e > most) break; } if (e <= most) return true; } }
    return false;
  }
  /** Did it cross the face like a slap, and nothing came of it? It may still count a little later, so this waits. */
  function doubt(t, p) {
    if (tried && t - tried.t > 250) { why = tried.why; if (why === 'slow') gentle = tried.t; tried = null; } const side = home; if (both || !side || tried || t - hitAt < REST + 100) return;
    const far = Math.max(-99, ...trail.filter(q => t - q.t < 700 && q.t > hitAt + PAST).map(q => side * q.x)), v = peak(t, side); if (side * p.x > (done ? far - COME : 4) || far < (done ? -4 : ARM) || v < least * TRIED) return;
    if (done) { if (!done.push && v > least) tried = { t, why: 'back' }; } else tried = { t, why: p.y > REACH ? 'high' : p.y < -REACH ? 'low' : 'slow' };
  }
  /** How far back this slap started, as a share of a full wind-up. */
  const drawn = (t, side) => armed.out > t - 700 ? 1 : (Math.max(ARM, ...trail.filter(q => t - q.t < 700).map(q => side * q.x)) - CHEEK) / DRAW;
  /** Has a hand at p, moving at v, reached the face? ahead: p is a guess, so be surer. */
  function check(t, p, v, ahead = false) {
    if (done || t - hitAt < REST || Math.abs(p.y) > REACH) return null;
    if (armed && t - armed.t < LOST) {
      const s = armed.side, now = -s * v.x, into = ahead || both ? now : Math.max(now, now > -60 ? peak(t, s) * SHAKY : 0), n = need(s, out(t, s) - s * p.x), e = ahead && earlier();
      if (s * p.x < line(t, s) && into > n && Math.abs(v.y) < into * 1.2 && (!ahead || into > n * 2.2 || (e && -s * e.x > n * 0.6))) { const seen = pace(t, s); if (!seen || seen > n * CHECKED) return land(t, s, seen || (into > now * 1.2 ? into : Math.hypot(v.x, v.y * 0.5) * rush(t, s)), drawn(t, s), false); }
    }
    if (armed && !ahead && !both && home === armed.side && home * p.x < line(t, home) && -home * v.x > 0 && Math.abs(v.y) < Math.abs(v.x) && out(t, home) - home * p.x > WAY) { const u = steady(t, home); if (u > least * (t - gentle < AGAIN ? MILD : SOFT)) { if (u < least) gentle = t; return land(t, home, u, drawn(t, home), false); } }
    if (armed && !ahead && armed.side * p.x < CHEEK + 2) { const s = armed.side, v = leapt(t, s); if (v > need(s)) return land(t, s, Math.max(v, pace(t, s) || 0), drawn(t, s), false); }
    if (armed && !ahead && !both && home === armed.side && home * p.x < line(t, home) && out(t, home) - home * p.x > RUN && Math.abs(v.y) < 150 && !slower(t, home, least)) return land(t, home, Math.max(least, pace(t, home) || 0), drawn(t, home), false);
    // straight at the camera, not a swing that comes nearer on its way past
    let far = p.z; for (const q of trail) if (t - q.t < 700 && q.t >= since && Math.abs(q.x - p.x) < 10 && Math.abs(q.y - p.y) < 8) far = Math.max(far, q.z);
    if (Math.abs(p.x) < CHEEK + 6 && -v.z > least && far - p.z > PUSH && Math.abs(v.side) < -v.z * 0.45) return land(t, p.x >= 0 ? 1 : -1, Math.max(thrust(), -v.z), (far - p.z) / (PUSH + 10), true);
    return null;
  }
  /** After a slap: is it back where it can slap again? x: how far out it is on its own side. */
  function cameBack(x) { done.low = Math.min(done.low ?? x, x); return x > CHEEK + 3 || (x > NEAR && x - done.low > COME); }
  /** A fast hand smears, and the hand reader loses it just when it matters. What moved in the picture then shows where it went. */
  function follow(now) {
    const b = last(); if (!b || now - b.t > LOST) return null; const run = blur.filter(m => m.t > b.t + 5); if (!run.length) return null;
    if (done) { if (!gone) return null; // going back can be too fast to read as well
      const m = run.at(-1); if (!done.push && m.t > hitAt + PAST && done.side * m.x > CHEEK + 4) { armed = { side: done.side, t: m.t, out: -1e9 }; early = { t: m.t, done }; done = null; since = m.t; trail.push({ t: m.t, x: m.x, y: b.y, z: b.z, guess: true }); }
      return null;
    }
    if (!armed || now - hitAt < REST) return null;
    const s = armed.side, path = [b], edge = line(now, s), far = out(now, s); let from = b, top1 = 0, sure = 0;
    for (const m of run) {
      const n = need(s, far - s * m.x); top1 = Math.max(top1, -s * (m.x - from.x) / Math.max(m.t - from.t, 14) * 1000); from = m;
      const o = path.findLast(q => m.t - q.t >= APART); path.push(m); if (o) sure = Math.max(sure, -s * (m.x - o.x) / (m.t - o.t) * 1000);
      if (s * m.x >= edge || (!gone && !(s * m.x <= -CHEEK && run.some(q => q.t < m.t && s * q.x > ARM))) || (sure < n && top1 < n * SURER)) continue; // from one picture to the next is too short a time to trust, unless it is far more than enough. No need to wait for the reader if the hand was seen to set out
      const speed = pace(m.t, s) || top1 * BRIEF; if (speed >= Math.max(n * CHECKED, least * UNREAD)) return land(m.t, s, speed, drawn(m.t, s), false);
    }
    return null;
  }
  return {
    /** p: { x, y, z }, or null when the hand was not found in the picture taken at t. */
    feed(t, p) {
      if (!p) { gone = true; return follow(t); }
      const b = last(), away = b ? t - b.t : 1e9;
      trail = trail.filter(q => !(q.guess && q.t >= t)); // readings are older than what has moved since
      if (early && t < early.t && !done && hitAt < early.t && early.done.side * p.x < 0) { done = early.done; armed = null; } early = null; // it was still over there then, so it has not set out from there
      if (away > LOST) { trail = []; still = null; if (b && away > AWAY) { armed = done = null; home = 0; } }
      visit(t, p.x); gone = false; trail.push({ t, x: p.x, y: p.y, z: p.z }); if (trail.length > 60) trail.shift(); blur = blur.filter(m => m.t > t - 300);
      level = level === null ? p.z : level + (p.z - level) * 0.03;
      const v = velocity(); still = trail.length > 1 && Math.hypot(v.side, v.z) < 60 ? still ?? t : null;
      if (done && t > hitAt + PAST) {
        slow = done.push && trail.length > 1 && -v.z < least / 3 ? slow + 1 : 0;
        if ((done.push ? slow > 1 : cameBack(done.side * p.x)) || (still !== null && t - still >= PAUSE)) { done = null; since = t; }
      }
      const hit = check(t, p, v); if (!hit) doubt(t, p); if (hit || done) return hit;
      if (Math.abs(p.x) > ARM || (!both && home * p.x > NEAR)) { const side = Math.sign(p.x), same = armed?.side === side; armed = { side, t, out: same && away > LOST ? t : same ? armed.out : -1e9 }; }
      return null;
    },
    /** Something moved at m: { x, y } in the picture taken at t, and it can only have been this hand. */
    feedBlur(t, m) { visit(t, m.x); blur.push({ t, ...m }); if (blur.at(-2)?.t > t) blur.sort((a, b) => a.t - b.t); if (blur.length > 30) blur.shift(); return follow(t); },
    /** Why the last try did not count, once: 'slow', 'back', 'high' or 'low'. */
    get missed() { const w = why; why = null; return w; },
    /** Nothing at all moved in the picture taken at t. */
    quiet(t) { const v = visits.at(-1); if (v) v.to = Math.max(v.to, t); calm.push(t); if (calm.length > 12) calm.shift(); },
    /** It slapped without having been read, and is at x now. */
    struck(t, side, x) { hitAt = t; armed = tried = null; done = { side, push: false }; home = side; blur = []; slow = 0; still = null; trail = [{ t, x, y: 0, z: last()?.z ?? USUAL, guess: true }]; gone = true; },
    /** The side it slaps from, if that is known beforehand. */
    from(side) { home = first = side; },
    /** It turned up where the last slap ended, so it has yet to go back. */
    owes(side) { done = { side, push: false }; armed = null; },
    get home() { return home; },
    /** Which way it can only be going: 1 right, -1 left, 0 either. */
    get back() { return !!done && !done.push; },
    get way() { return done ? (done.push ? 0 : done.side) : armed ? -armed.side : 0; },
    /** Between readings: where the hand must be by now. Readings are late, so a slap would otherwise sound late too. */
    update(now) {
      const b = last(); if (!b || both) return null;
      const v = velocity(), age = now - b.t; if (age <= 0 || age > GUESS || Math.hypot(v.x, v.z) < least) return null;
      const k = age / 1000; return check(now, { x: b.x + v.x * k, y: b.y + v.y * k, z: b.z + v.z * k }, v, true);
    },
    clear() { visits = []; gentle = -1e9; early = null; trail = []; blur = []; calm = []; tried = why = null; armed = done = still = null; gone = false; home = 0; since = -1e9; },
    /** For showing the hand and the face's reaction to it. charge: 0…1 drawn back. threat: 0…1 coming at the face. back: it has to go back before it can slap again. */
    state(now) {
      const b = last(); if (!b || now - b.t > LOST + 150) return null;
      const v = velocity(), k = clamp(now - b.t, 0, GUESS) / 1000, x = b.x + v.x * k, y = b.y + v.y * k, z = b.z + v.z * k;
      const charge = done ? 0 : clamp(Math.max((Math.abs(b.x) - CHEEK) / DRAW, (b.z - level) / 18), 0, 1);
      return { x, y, z, speed: Math.hypot(v.x, v.y, Math.min(0, v.z)), charge, back: !!done && !done.push, threat: done ? 0 : clamp(charge * 0.7 + Math.max(-Math.sign(b.x) * v.x, -v.z, 0) / 400, 0, 1) };
    },
    get speed() { return velocity(); },
  };
}

// ---------- from the hand reader ----------
const OWNER = 0.6; // how much closer a hand that is already moving counts as being to the next movement
const RIVAL = 0.55; // movement this full, against the fullest, may be the hand as well
const ARMS = 0.55; // but well below the hand it is more likely the arm
const FAIR = 0.78; // the reader takes most hands to be bigger than they are, and the fastest stretch of a shaky track is a lucky one; found by filming swings of known speed
const GONE = 0.6;  // of a place must look different before the hand that was there has left it, and no more than this of another if it is not there either
const SETS = 350; // ms; it set out so lately at most
const SAME = 0.35; // with less than this it is still there
const DASH = 0.45; // cm a ms; a hand this fast can be out of the picture again before it is seen behind the face
const STRANGE = 1.6; // how much faster than LEAST something must cross the face when no hand has been seen for a while
const STROLL = 0.3; // cm a ms; a body does not move faster than this
const BUSY = 3000; // for so long after a slap the hand that gave it is the one that plays, and no other
const FLASH = 1.5; // cm a ms; from one picture to the next no hand gets further than this
const COMPANY = 6000; // ms for which the other hand is taken to be about after it was seen
const GAP = 130;   // ms between two readings, in which no hand goes across and back again
const AROUND = 10; // cm; what moved this far beyond both of them was not this hand
const SPRING = 1.15; // cm a ms; a hand that was not moving yet one picture ago gets no further than this
const COMING = 0.1; // cm a ms; a hand that turns up on the other side was on its way there one picture before, or it is another one
const STIR = 3000; // ms
const HELD = 200;  // ms to wait for a reading at most
const OTHERS = 700; // ms for which it is remembered where the other hand moved
const ENTRY = 16;  // a hand nobody has read comes in from at least this far out, or goes that much further on the other side,
const OUT = 5000; // ms for which a hand that has left the picture is taken to be drawn back
const BOTH = 8000; // ms for which someone who showed two hands is taken to be using both
const TOO_FAST = 2400; // and no arm is faster than this
const EDGES = [[0, 5], [0, 17], [5, 17], [0, 9]], PALM = [0, 5, 9, 13, 17];
/** The focal length of a usual webcam in pixels. A wide picture shows more to the sides, not less above and below. */
const lens = (w, h) => Math.min(w, h) * 4 / 3;
/** One hand of a reading, in cm. The scene is seen over the player's own shoulder: their right hand is on the right, and what
    is nearer the camera is further into the picture. A webcam's angle of view is a guess, so distances are approximate. */
export function handOf(d, i, span = null) {
  const im = d.image[i], w = d.world[i]; let k = 1e9;
  for (const [a, b] of EDGES) k = Math.min(k, 100 * Math.hypot(w[a].x - w[b].x, w[a].y - w[b].y) / (Math.hypot((im[a].x - im[b].x) * d.w, (im[a].y - im[b].y) * d.h) + 1e-3)); // cm per pixel, from the least foreshortened edge
  const near = span ?? k, mean = f => PALM.reduce((s, j) => s + f(j), 0) / 5, u = mean(j => im[j].x), v = mean(j => im[j].y), z = mean(j => w[j].z);
  return { x: -(u - 0.5) * d.w * near, y: -(v - 0.5) * d.h * near, z: k * lens(d.w, d.h), k, label: d.side[i], pts: im.map((p, j) => [-(p.x - u) * d.w * k, -(p.y - v) * d.h * k, (w[j].z - z) * 100]) };
}

/** Up to two hands, told apart by where they were a moment ago, and remembered for a while when they leave the picture. With `one` only one of them plays:
    the other is there for when the player changes hands. */
export function createHands(options) {
  const { top = CAMERA_TOP, least = LEAST, one = false } = options || {}, slots = (one ? [0] : [0, 1]).map(() => ({ swing: createSwing(options), seen: -1e9, lost: -1e9, born: -1e9, at: null, pts: null, span: null, sizes: [], right: 0, trace: null, dash: null, front: null, rest: null, base: null, held: [], plain: 0, quiet: -1e9 })); let when = []; // the times of the last pictures, the newest first
  let struck = null, usual = null, film = [], over = null, crossed = -1e9, pair = -1e9, read = -1e9; // the last slap; cm per pixel of the last hand seen; what moved lately; the side the slapping hand has yet to go back to; when an unread hand last crossed the face; when two hands were last seen; when any was last read
  let start = 0; // where the player held up the hand before the game
  let company = -1e9; const two = t => one && t - company < COMPANY; // when the other hand was last seen: only then is anything left out, for that may cost a very fast slap
  let stir = -1e9; // when the other hand last moved
  let others = []; // what moved on the far side while the hand that plays was being read on its own side. That is the other hand
  const middle = a => [...a].sort((p, q) => p - q)[a.length >> 1];
  /** Something that suddenly is in front of the face looks like a slap; and its size would make the real hand seem further away than it is, and then nearer again at once, like another.
      A hand drawn back from a push gets smaller too, but that one was in front of the face already. */
  const tiny = h => one && slots[0].sizes.length > 2 && Math.abs(slots[0].at.x) > CHEEK && h.k > Math.max(usual, slots[0].sizes.at(-1)) * TINY && Math.abs(h.x) < CHEEK;
  const kept = (t, s) => s.span && t - s.seen < AWAY, near = (t, s) => s.span && t - s.seen < LOST;
  /** A hand that only turned up after another one's slap, across the face, is that same hand. */
  const own = (slot, hit, t) => {
    if (!hit || (struck && struck.slot !== slot && t - struck.t < 400 && slot.born > struck.t - 150)) return null;
    struck = { slot, t, side: hit.side }; film = []; over = hit.push ? null : { side: hit.side, t };
    const speed = hit.push ? hit.speed : Math.min(hit.speed * FAIR, top * 1.2); return { ...hit, slot, speed, power: powerOf(speed, hit.travel, top, least) };
  };
  /** A hand comes with an arm: it reaches down from it, or lies beside it. The player's head, which need not be in the middle, moves by itself. In the dark the arm
      may not show; but if something in the middle moves as well, that is the head, and what moves more and is further out is not. */
  const onArm = (q, spots, low = -8) => q.y < low || spots.some(p => p !== q && Math.abs(p.x - q.x) < 20 && p.y < q.y + 4 && p.amount > 0.3)
    || (Math.abs(q.x) >= CHEEK + 5 && spots.some(p => p !== q && Math.abs(p.x) < CHEEK && Math.abs(p.y - q.y) < 12 && q.amount > p.amount * 1.2));
  /** Of all that moved, what was this hand? Its arm and the shoulder move along; the hand is what gets furthest. In front of the face it cannot be told
      from the player's own head, which goes along with every slap; a hand that is that fast is past it one picture later. */
  function pick(t, s, spots, all) {
    const b = s.trace && t - s.trace.t < 120 ? s.trace : s.swing.state(t) || s.at, way = s.swing.way, full = q => q.amount * (q.y < s.at.y - 10 ? ARMS : 1), fast = s.trace && t - s.trace.t < 120 && way * s.trace.v > 0.25, most = Math.max(0, ...spots.filter(q => !fast || Math.abs(q.x) >= CHEEK).map(full));
    const good = spots.filter(q => Math.abs(q.y) < REACH && full(q) >= most * RIVAL), list = good.filter(q => Math.abs(q.x) >= CHEEK && (way * q.x < 0 || onArm(q, all, two(t) ? -8 : -6)));
    const out = s.swing.back && list.filter(q => way * q.x < 0); // after a slap the shoulder is the last to follow: as long as anything moves out there, so is the hand
    const best = of => of.length ? of.reduce((a, q) => (way ? way * q.x > way * a.x : Math.abs(q.x - b.x) < Math.abs(a.x - b.x)) ? q : a) : null, o = s.trace;
    const limb = spots.filter(q => Math.abs(q.x) < CHEEK && q.y < s.at.y - 10 && q.amount > 0.4).sort((p, q) => q.amount - p.amount)[0]; // below a hand in front of the face there is an arm, below the head there is not
    const at = best(out?.length ? out : limb ? good : list); // only to know whose the next movement is
    if (limb && o && t - o.t < 120 && way * o.x < -ARM && way * o.v > -0.1 && way * (limb.x - o.x) / (t - o.t) > DASH) s.dash = { t, x: limb.x, v: (limb.x - o.x) / (t - o.t) };
    // It set out a moment ago, and now something moves in front of the face, as high as the hand was, and nothing does out there any more. If the reader cannot find it either, and then it comes back from there, that was a slap. A hand that is only put down makes the head move too, but does not come back
    const side = Math.sign(s.at.x), high = q => Math.abs(q.y - s.at.y) < 12, face = spots.filter(q => Math.abs(q.x) < CHEEK && high(q) && q.amount > 0.4).sort((a, b) => b.amount - a.amount)[0];
    if (face && way === -side && o && t - o.t < 110 && o.t > s.quiet && side * o.x > CHEEK && way * o.v > -0.1 && !spots.some(q => side * q.x >= CHEEK && high(q) && q.amount > face.amount * 0.7)) s.front = { t, x: face.x, y: face.y, blind: false, set: way * o.v > 0.1 };
    if (at) s.trace = { t, x: at.x, v: o && t - o.t < 120 && t > o.t ? (at.x - o.x) / (t - o.t) : 0 };
    return best(out?.length ? out : list);
  }
  /** The hand is back out there: was it in front of the face until now, where nobody could see it? */
  function behind(s, t, found = false) { const f = s.front; if (!f || !(f.blind || (f.set && s.lost > s.seen && f.t > s.seen + 40)) || t < f.t + 30) return null; s.front = null; return t - f.t < 350 && (found || !f.near) ? own(s, s.swing.feedBlur(f.t, { x: f.x, y: f.y, amount: 0.5 }), f.t) : null; }
  /** Has the hand left the place where it was last, r? Its place there looks different then, and what is between there and the face does not. A hand that only came
      a little closer and went back makes the head move as well, and another hand moves by itself, but neither empties that place.
      left: how much the place itself has changed, way: what is in between, both 0…1. Null: cannot tell. */
  function place(s, m, w, h, r) {
    if (!r || !m.changed || Math.abs(r.x) < CHEEK + 4) return null; const ago = when.findIndex(a => a <= r.t + 2), side = Math.sign(r.x), home = side * r.x; if (ago < 1) return null; const part = (a, b) => { const u = [a, b].map(x => 0.5 - side * x / (w * s.span)).sort((a, b) => a - b), v = [r.y + 7, r.y - 3].map(y => 0.5 - y / (h * s.span)); return m.changed(u[0], v[0], u[1], v[1], ago); };
    const left = part(home - 4, home + 4), way = home - 7 > CHEEK + 5 ? part(CHEEK + 2, home - 7) : 0; if (left == null || way == null) return null; return { left, way };
  }
  /** What moved just as this hand was moving already, if there is such a thing: a little further on the way it was going, and as high. */
  function goes(t, s, o, spots) {
    const side = Math.sign(s.at.x), away = Math.abs(s.at.x) > CHEEK && spots.find(q => side * q.x > side * s.at.x + 3 && side * q.x < side * s.at.x + 25 && Math.abs(q.y - s.at.y) < 9 && q.amount > 0.35); if (away) return away; // further out than it was: that is not the place it has just left
    if (!o || t - o.t > 80) return null; const way = Math.sign(o.v || o.x - s.at.x), most = Math.max(6, Math.abs(o.v) * (t - o.t) * 2.2);
    return spots.find(q => Math.abs(q.x) >= CHEEK && q.x * o.x > 0 && Math.abs(q.y - s.at.y) < 9 && way * (q.x - o.x) > 0.7 && way * (q.x - o.x) < most) ?? null;
  }
  /** Since when has something been moving there? */
  function since(t, q) { let at = { ...q, t }; for (const f of [...film].reverse()) if (f.t < at.t) { const p = at.t - f.t < 60 && f.spots.find(p => Math.abs(p.x - at.x) < 7 && Math.abs(p.y - at.y) < 14); if (!p) break; at = { ...p, t: f.t }; } return at.t; }
  /** Is there another hand, and has it moved lately? One that is only held still does not get in the way. */
  const busy = t => two(t) && t - stir < STIR;
  /** A hand is read in front of the face, and not a trace of it before that. Did something come in from the side just now, as high as it is, and get to where it is?
      Then that was this hand: it had been drawn back to where it cannot be read. Returns its places on the way, the first one first. */
  function cameIn(t, s, h) {
    const side = s.swing.home || (two(t) ? 0 : null); if (side === 0) return []; let best = [];
    for (const d of side ? [side] : [1, -1]) { if ((over ?? struck) && (over ?? struck).side !== d) continue; let at = { t, x: h.x }, way = []; for (const f of [...film].reverse()) {
      if (f.t > t + 5) continue; if (at.t - f.t > 75) break; const q = f.spots.filter(q => Math.abs(q.y - h.y) < 10 && d * (q.x - at.x) > -5 && (way.length || d * (q.x - at.x) < 14) && q.amount > 0.35).sort((a, b) => d * (b.x - a.x))[0];
      if (!q) { if (way.length) break; continue; } if (way.length && d * (q.x - at.x) < 2) { if (d * at.x > ARM) break; continue; } way.unshift({ t: f.t, x: q.x, y: q.y }); at = way[0]; }
      if (way.length > 1 && d * way[0].x > 20 && way.length > best.length) best = way; }
    return best;
  }
  /** With another hand about, what moved is only taken for this one when the next reading has not found it somewhere else. h: where it was read at t, or null. */
  function settle(s, t, h) {
    const hits = [], due = s.held.filter(a => a.t <= t + 5); if (!due.length) return hits; s.held = s.held.filter(a => !due.includes(a));
    const both = h && s.at && t - s.seen < GAP, a = both ? Math.min(h.x, s.at.x) - AROUND : -1e9, b = both ? Math.max(h.x, s.at.x) + AROUND : 1e9, set = h || !s.at || !busy(t) || film.some(f => f.t > s.seen - 40 && f.spots.some(q => Math.hypot(q.x - s.at.x, q.y - s.at.y) < 14));
    for (const { t: at, q, away, left } of due) if (q.x > a && q.x < b && (!h || Math.abs(q.x - h.x) < AROUND + Math.max(0, t - at) * FLASH) && (h || !away) && (set || left || q.x * s.at.x > 0)) hits.push(own(s, s.swing.feedBlur(at, q), at)); else { others.push({ t: at, x: q.x, y: q.y }); stir = at; if (both && one) company = t; if (s.trace?.t === at) s.trace = null; }
    return hits.filter(Boolean);
  }
  /** Leaves out what the other hand did: it moves where it moved before while this one was being read elsewhere, or where this one cannot have got to yet. */
  function without(t, s, spots, left) {
    others = others.filter(o => t - o.t < OTHERS); const out = film.some(f => f.t > s.seen && f.spots.some(q => Math.hypot(q.x - s.at.x, q.y - s.at.y) < 14)), m = s.trace?.t > s.seen ? s.trace : { t: s.seen, x: s.at.x }, since = Math.max(m.t, s.quiet);
    return spots.filter(q => {
      if (Math.abs(q.x - m.x) > 15 && others.some(o => o.t < t && t - o.t < 80 && Math.hypot(q.x - o.x, q.y - o.y) < 9)) { others.push({ t, x: q.x, y: q.y }); return false; } // it goes on where the other one was moving
      const over = Math.sign(m.x) * q.x < -CHEEK && Math.abs(m.x) > CHEEK, o = over && (Math.abs(q.x - m.x) > Math.max(t - since, 30) * FLASH || (!out && !left && others.some(o => Math.hypot(q.x - o.x, q.y - o.y) < 14))); if (o) others.push({ t, x: q.x, y: q.y }); return !o;
    });
  }
  /** Did what was at `from` only drift on, and is it something else by now than what is at `to`? The head and the shoulders do when someone leans over. */
  function drifted(f, from, to) {
    let at = { ...from, t: f.t }; for (const g of film) if (g.t > f.t && g.spots.length) {
      const q = g.spots.filter(q => Math.abs(q.y - at.y) < 6 && Math.abs(q.x - at.x) < STROLL * (g.t - at.t)).sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0]; if (q) at = { ...q, t: g.t, spot: q };
    }
    return at.t === film.at(-1).t && at.spot !== to && Math.abs(at.x - from.x) > 5 && at.amount > to.amount * 0.7;
  }
  /** Followed back in time, does what is at `to` turn out to have come over at walking pace, from somewhere else than `from`? Then it is a part of the body. */
  function strolled(f, from, to, s) {
    let at = { ...to, t: film.at(-1).t }; for (const g of [...film].reverse()) if (g.t < at.t && g.t >= f.t && g.spots.length) {
      const q = g.spots.filter(q => Math.abs(q.y - at.y) < 6 && Math.abs(q.x - at.x) < STROLL * (at.t - g.t) && q.amount > to.amount * 0.6).sort((a, b) => Math.abs(a.x - at.x) - Math.abs(b.x - at.x))[0]; if (q) at = { ...q, t: g.t };
    }
    return at.t - f.t < 45 && s * at.x < s * from.x - 8;
  }
  /** A hand that nobody has read: drawn back out of the picture, or only just come. It shows as something that comes in from the side and crosses the face. */
  function sweep(t) {
    if (two(t) && slots.some(s => t - s.seen < 200)) return null; // the hand that plays is in plain sight: this is the other one
    const now = film.at(-1).spots; if (t - Math.max(crossed, struck?.t ?? -1e9) < REST) return null; let best = null; const most = Math.max(0, ...now.map(q => q.amount)), strange = t - read > OUT, floor = least * (strange ? STRANGE : UNREAD);
    for (const s of [1, -1]) for (const to of now) if (s * to.x <= -CHEEK && Math.abs(to.y) < REACH && to.amount > most * RIVAL && onArm(to, now) && !(one && slots.some(q => t - q.seen < LOST && q.plain > -2 && to.y < q.at.y - 13))) for (const f of film) {
      const d = t - f.t; if (d < 14 || d > 220 || f.spots.some(q => Math.abs(q.x - to.x) < 7)) continue; // it was there before: a shoulder, or the head
      if (film.some(g => g.t < f.t && f.t - g.t < 120 && g.spots.some(q => s * q.x < -CHEEK))) continue; // the hand has only just come from there; what is left there is the arm
      const there = slots.some(q => near(t, q) && q.seen >= f.t - 100 && Math.abs(q.at.x - to.x) < 15); if (there && slots.some(q => q.seen >= f.t && Math.abs(q.at.x - to.x) < 15)) continue; // a hand that has been read there since
      for (const from of f.spots) {
        if (Math.abs(from.x) < 25 && !onArm(from, f.spots)) continue; // coming in over the edge, the arm may not show yet
        const far = s * (from.x - to.x), v = far / d * 1000; if (s * from.x < CHEEK || Math.abs(from.y) > REACH || far < (s * from.x < ENTRY ? 32 : 22) || v < floor || v > TOO_FAST || f.spots.some(q => s * q.x <= -CHEEK && q.amount > from.amount * 0.8)) continue; // what moved more was on the other side already
        if (slots.some(q => near(t, q) && (Math.abs(q.at.x - from.x) < 15 || (q.trace && t - q.trace.t < LOST && Math.abs(q.trace.x - from.x) < 12)))) continue; // a hand that was being read a moment ago speaks for itself
        const path = [from], mid = film.filter(g => g.t > f.t && g.t < t && g.spots.length); let ok = true;
        for (const g of mid) { const q = g.spots.filter(q => s * q.x < s * path.at(-1).x + 3 && s * q.x > s * to.x - 3).sort((a, b) => b.amount - a.amount)[0]; if (q) path.push({ t: g.t, x: q.x }); else ok = false; }
        if (there && !path.slice(1).some(q => s * q.x < s * from.x - 6 && s * q.x > s * to.x + 6)) continue; // the other hand was there already, and nothing was seen on the way
        if (ok && (!best || v > best.v) && !drifted(f, from, to) && !(strange && strolled(f, from, to, s))) best = { s, v, from, to, path: [{ t: f.t, x: from.x }, ...path.slice(1), { t, x: to.x }] };
      }
    }
    if (!best) return null; const { s, from, to } = best; film = []; crossed = t;
    if (over && over.side !== s) { over = null; return null; } // going back
    if (struck && struck.side !== s && t - pair > BOTH) return null; // going back as well, from a slap that was missed: there is only this one hand
    if (two(t) && slots.some(q => q.swing.home === -s && t - q.seen < OUT)) return null; // the hand that plays slaps from over there
    const slot = one ? slots[0] : [...slots].filter(q => !near(t, q)).sort((a, b) => Math.sign(b.right) * s - Math.sign(a.right) * s || a.seen - b.seen)[0]; if (!slot) return null;
    const speed = fastest(best.path, s) || best.v * BRIEF, travel = clamp((s * from.x + 8 - CHEEK) / DRAW, 0, 1);
    slot.span ||= usual; slot.seen = t; slot.at = { x: to.x, y: 0, z: slot.at?.z ?? USUAL }; slot.swing.struck(t, s, to.x);
    const hit = own(slot, { side: s, speed, push: false, travel }, t); return hit && { ...hit, dot: to.dot }; // where in the picture it is now, for the reader to look there
  }
  return {
    slots,
    /** The hand that plays: the one seen last. */
    get hand() { return slots.filter(s => s.pts).sort((a, b) => b.seen - a.seen)[0] ?? null; },
    feed(d) {
      if (d.other) company = d.time; const t = d.time, hits = [], raw = d.image.map((_, i) => handOf(d, i)), free = new Set(slots), done = new Set();
      raw.forEach((h, i) => { if (raw.some((o, j) => j < i && Math.hypot(h.x - o.x, h.y - o.y) < 5)) done.add(i); }); // the same hand, read twice
      const list = raw.map((_, i) => i).filter(i => !done.has(i) && !tiny(raw[i])).slice(0, slots.length);
      const cost = (i, s) => { // how unlike this hand it is
        const age = t - s.seen, odd = Math.abs(s.right) > 2 && (raw[i].label === 'Right') !== s.right > 0 ? 18 : 0; // left and right are often mixed up in a blur, so that alone does not make it another hand
        if (age >= AWAY) return 58; if (age >= LOST) return 40 + odd;
        const q = s.swing.state(t) || s.at, at = handOf(d, i, s.span); return Math.min(38, Math.hypot(at.x - q.x, at.y - q.y), Math.hypot(at.x - s.at.x, at.y - s.at.y)) + odd;
      };
      const [a, b] = list, [p, q] = slots, straight = !q || (list.length > 1 ? cost(a, p) + cost(b, q) <= cost(a, q) + cost(b, p) : list.length && cost(a, p) <= cost(a, q));
      if (list.length) read = t; if (list.length > 1) pair = t;
      for (const [n, i] of list.entries()) {
        const s = slots[straight ? n : 1 - n]; free.delete(s);
        const back = t - s.seen > LOST && t - pair > BOTH; if (t - s.seen > AWAY) { s.swing.clear(); s.sizes = []; s.right = 0; s.born = t; if (start) { s.swing.from(start); start = 0; } }
        if (!s.sizes.length || !d.image[i].some(p => p.x < 0.01 || p.x > 0.99)) s.sizes.push(raw[i].k); if (s.sizes.length > 9) s.sizes.shift(); // half out of the picture, its size is only a guess
        s.span = usual = middle(s.sizes); // a turning or smeared hand looks smaller, which must not pass for movement
        const h = handOf(d, i, s.span); if (two(t) && s.at && t - s.seen < 200 && Math.abs(h.x) > CHEEK && h.x * s.at.x > 0) for (const f of film) if (f.t > s.seen && f.t <= t + 5) for (const q of f.spots) if (Math.sign(h.x) * q.x < -CHEEK) others.push({ t: f.t, x: q.x, y: q.y });
        const before = s.seen; if (s.at && (h.x * s.at.x > 0 || Math.abs(h.x) < CHEEK)) hits.push(behind(s, t, Math.abs(h.x) < CHEEK)); hits.push(...settle(s, t, h)); s.seen = Math.max(t, before); s.at = h; if (Math.abs(h.x) >= CHEEK + 4 && t >= (s.rest?.t ?? -1e9)) { s.rest = { t, x: h.x, y: h.y }; if (!s.base || t - s.base.t > 350 || h.x * s.base.x < 0 || Math.abs(h.x) > Math.abs(s.base.x) - 3) s.base = s.rest; } if (s.front && t >= s.front.t - 5) s.front = null; s.pts = h.pts; s.right = clamp(s.right + (h.label === 'Right' ? 1 : -1), -6, 6);
        if (over && t > over.t + PAST && over.side * h.x > CHEEK + 3) over = null;
        const way = one && t - before > LOST && Math.abs(h.x) < CHEEK ? cameIn(t, s, h) : []; if (way.length) { s.swing.feed(way[0].t, { ...h, x: way[0].x }); for (const q of way.slice(1)) hits.push(own(s, s.swing.feedBlur(q.t, q), q.t)); }
        hits.push(own(s, s.swing.feed(t, h), t)); if (back && over && over.side * h.x < 0) s.swing.owes(over.side); // it turned up again where the last slap ended
      }
      for (const s of free) if (kept(t, s)) {
        s.lost = t; hits.push(own(s, s.swing.feed(t, null), t)); hits.push(...settle(s, t, null)); if (s.front && t >= s.front.t - 5) s.front.blind = true; const q = s.dash; if (!q || t < q.t || t - q.t > 150) continue; s.dash = null; // last seen flying at the face, and now it is neither where it was nor in front of it: it is through, and out of the picture
        if (!hits.some(Boolean) && Math.sign(q.v) === s.swing.way) hits.push(own(s, s.swing.feedBlur(q.t + 33, { x: q.x + q.v * 33, y: s.at.y, amount: 0.5 }), q.t + 33));
      }
      return hits.filter(Boolean);
    },
    /** What moved between two pictures of w by h, as motion.js tells it. */
    feedBlur(t, m, w, h) {
      usual ||= USUAL / lens(w, h); const cm = k => m.spots.map(q => ({ x: -(q.x - 0.5) * w * k, y: -(q.y - 0.5) * h * k, amount: q.amount, dot: q }));
      film = film.filter(f => t - f.t < 260); film.push({ t, spots: cm(usual) }); when.unshift(t); if (when.length > 30) when.pop(); const still = s => { s.quiet = t; s.swing.quiet(t); };
      if (!m.spots.length) { slots.forEach(still); return []; }
      const known = slots.filter(s => near(t, s)), mine = new Map(known.map(s => [s, []]));
      const far = (s, x) => {
        const rest = Math.abs(x - (s.swing.state(t) || s.at).x), q = s.trace; if (!q || t - q.t > 120) return rest;
        return Math.min(rest, OWNER * Math.min(Math.abs(x - q.x), Math.abs(x - q.x - q.v * (t - q.t)))); // what was moving goes on moving, also when it passes the other hand
      };
      m.spots.forEach((_, i) => { const best = known.map(s => ({ s, q: cm(s.span)[i] })).sort((a, b) => far(a.s, a.q.x) - far(b.s, b.q.x))[0]; if (best) mine.get(best.s).push(best.q); }); // it belongs to the hand that is nearest
      const hits = [];
      for (const s of known) {
        const all = mine.get(s); if (!all.length) still(s);
        const by = all.filter(q => Math.abs(q.x - s.at.x) < 9); if (by.length) s.plain = clamp(s.plain + (by.some(q => q.y > s.at.y - 9) ? 1 : -1), -3, 3); const dull = s.plain <= -2; // only the sleeve is seen to move, never the hand: it is just like the wall, and whether it is still there cannot be told
        const o = s.trace && t - s.trace.t < 110 ? s.trace : null, home = o && o.t > s.seen ? o.x : s.at.x, going = o && s.quiet <= o.t ? -Math.sign(home) * o.v : 0; // where it was, and how fast it was coming closer to the face
        const empty = two(t) && s.rest?.x * s.at.x > 0 && t - s.rest.t < SETS ? place(s, m, w, h, s.rest) : null, left = !!empty && empty.left > GONE && empty.way < GONE; // the hand is not where it was, nor between there and the face
        const list = two(t) ? without(t, s, all, left) : all; let q = list.length && pick(t, s, list, all); const on = one && q && (two(t) || q.x * home < 0) ? goes(t, s, o, all) : null; if (on && on !== q && Math.abs(q.x - on.x) > AROUND) { others.push({ t, x: q.x, y: q.y }); if (q.x * home < 0) company = stir = t; q = on; s.trace = { t, x: on.x, v: o ? (on.x - o.x) / (t - o.t) : 0 }; }
        const over = q && q.x * home < 0 && Math.abs(q.x) >= CHEEK && Math.abs(home) > CHEEK; // it seems to be on the other side
        const fresh = s.front?.t === t, last = fresh ? s.base : s.rest, at = !dull && last?.x * home > 0 && (fresh || over) ? place(s, m, w, h, last) : null;
        if (at && fresh) s.front.near = at.left < GONE || at.way > GONE;
        if (s.front?.blind && list.some(q => q.x * s.at.x > 0 && Math.abs(q.x) > CHEEK && (dull || Math.abs(q.y - s.at.y) < 12) && q.amount > 0.3)) hits.push(behind(s, t));
        if (!q) continue;
        const went = over && at && at.left > GONE && at.way < GONE && t - last.t < SETS, from = Math.max(o?.t ?? -1e9, s.seen, ...film.filter(f => f.t < t && !f.spots.some(q => Math.abs(q.y) < REACH && Math.sign(home) * q.x > -CHEEK)).map(f => f.t)), leap = over && Math.abs(q.x - home) > Math.max(since(t, q) - from, 30) * (SPRING + 1.5 * Math.max(0, going));
        if (over && one && at?.left < SAME) { others.push({ t, x: q.x, y: q.y }); company = stir = t; s.trace = null; } // it never left
        else if (busy(t) || s.held.some(a => a.over) || (one && over && (leap || (!dull && q.y < s.at.y - 13) || (!went && going < COMING)))) s.held.push({ t, q, over, left, away: q.x * home < 0 && going < -COMING });
        else hits.push(own(s, s.swing.feedBlur(t, q), t));
      }
      for (const s of slots) if (s.held[0]?.t < t - HELD) hits.push(...settle(s, t - HELD, null));
      if (!hits.some(Boolean)) hits.push(sweep(t));
      return hits.filter(Boolean);
    },
    /** No hand is being read. Did one leave the picture a moment ago, or slap from outside? 'back': and it has to go back before it can slap again. */
    outside(now) { const at = Math.max(...slots.map(s => s.seen), struck?.t ?? -1e9); return now - at > OUT ? null : over ? 'back' : 'ready'; },
    /** Where to show this hand: the newest of what was read and what moved, and a little ahead of it, for as long as it moves. Null when it is gone. */
    shown(s, now) {
      if (!s.at || !s.pts) return null; const m = s.trace?.t > s.seen + 5 ? s.trace : null, t = m ? m.t : s.seen, still = s.quiet >= t - 5; if (now - t > (still ? STAYS : LOST + 150)) return null;
      const q = s.swing.state(Math.min(now, s.seen + LOST)), v = s.swing.speed, k = clamp(now - t, 0, GLIDE) / 1000, ahead = v => still ? 0 : clamp(v * k, -GLIDES, GLIDES); if (!q) return null;
      const x = m ? m.x + ahead((m.v || (m.x - s.at.x) / Math.max(m.t - s.seen, 30)) * 1000) : s.at.x + ahead(v.x);
      return { ...q, x, y: s.at.y + (m ? 0 : ahead(v.y)), z: s.at.z + (m ? 0 : ahead(v.z)), charge: q.back || !q.charge ? q.charge : Math.max(clamp((Math.abs(x) - CHEEK) / DRAW, 0, 1), m ? 0 : q.charge) };
    },
    /** The player has shown a hand on this side: 1 right, -1 left. */
    begin(side) { start = 0; const live = slots.filter(s => s.pts).sort((a, b) => b.seen - a.seen)[0]; if (live) live.swing.from(side); else start = side; },
    /** Why a try did not count, if there was one: see createSwing. */
    missed() { return slots.map(s => s.swing.missed).find(Boolean) ?? null; },
    update(now) { return slots.map(s => own(s, s.swing.update(now), now)).filter(Boolean); },
    clear() { struck = usual = over = null; crossed = pair = -1e9; film = []; when = []; others = []; company = stir = -1e9; for (const s of slots) { s.swing.clear(); s.seen = -1e9; s.plain = 0; s.pts = s.span = s.at = s.trace = s.dash = s.front = s.rest = s.base = null; s.held = []; } },
  };
}
