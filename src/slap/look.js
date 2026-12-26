// Where to look for the hand, and whether what was found is the right one: only one hand plays. The reader shrinks what it is given to a thumbnail, so in the
// whole picture a hand far away, smeared, or half outside is easily lost; a square cut out around it is a second chance. Each look takes as long as the other,
// so they take turns. No page in here, so it can be tested.
import { SPOT } from './place.js';

const HOLD = 700; // for so long after the hand was last found it is looked for near there, then everywhere
const ROOM = 3;   // the square is this many hands wide,
const LEAST = 0.3; // and at least this much of the picture's height
const WHOLE = 8;  // of so many looks at a hand that only the square finds, one is at the whole picture: once it is found there, it can be followed better and faster
const FRESH = 160; // a hand found this short a time ago and missing now is worth a second look at the same picture
const KEEP = 1500; // for so long another hand is not taken for the one that was lost
const JUMP = 1.3; // hands: one further away than this has either moved, and then something was seen to move there, or it is another one
const BY = 0.9;   // hands: near enough to what moved
const QUICK = 0.014; // hands a ms, 2.5 m/s: one this fast is a smear, and looking again only makes everything late
const SURE = 3;   // readings: after so many more of one kind it is known whether it is a left or a right hand
const SLIP = 100; // ms: in a smear left and right are mixed up, but not for longer than this
const BACK = 6000; // for so long after another hand has taken over, the first one may come back
const CHANGE = 4000; // ms: the player started with one hand, and only when that has been gone for so long may the other one play

export function createLook() {
  let lock = 0, met = -1e9; // the kind of hand that plays, 1 right, -1 left, 0 not known yet; when it was last found
  let last = null, streak = 0, turn = 0, side = 0, tried = false, aiming = false, film = [], w = 1, h = 1; // the hand last found; looks in a row at which only the square found it; what moved lately
  let kind = 0, home = null, astray = 0, was = null, n = 0, rival = null; // above 0 a right hand, below a left one; where it was last seen on its own side of the picture; looks in a row that only found the other hand; the one that played before; where the other hand is
  const within = (v, most) => Math.min(Math.max(0, most), Math.max(0, v)), apart = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
  const box = l => { const x = l.map(p => p.x * w), y = l.map(p => p.y * h), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y); return { x: (a + b) / 2, y: (c + d) / 2, size: Math.max(b - a, d - c) }; };
  const around = (q, s) => ({ x: within(q.x - s / 2, w - s), y: within(q.y - s / 2, h - s), s }), wide = (q, hands) => Math.min(w, h, Math.max(LEAST * h, q.size * hands));
  /** The square to look at. */
  function square(t) {
    const short = Math.min(w, h), long = Math.max(w, h);
    if (last && t - last.t < HOLD) { const d = t - last.t, dx = last.vx * d / 2, dy = last.vy * d / 2; return around({ x: last.x + dx, y: last.y + dy }, Math.min(short, Math.max(LEAST * h, last.size * ROOM + Math.hypot(dx, dy)))); } // half-way to where it would be by now: it may have stopped
    if (aiming) return around({ x: (0.5 + (side++ % 2 ? 1 : -1) * SPOT.x) * w, y: SPOT.y * h }, short * 0.9); // only where the hand should be: one resting somewhere else is not the one
    const n = Math.max(1, Math.ceil(long / short - 0.1)), at = n > 1 ? (long - short) * (side++ % n) / (n - 1) : 0; return w > h ? { x: at, y: 0, s: short } : { x: 0, y: at, s: short };
  }
  const known = t => last && t - last.t < KEEP, odd = q => Math.abs(kind) >= SURE && (q.side === 'Right') !== kind > 0;
  const far = q => apart(q, last) > JUMP * Math.max(q.size, last.size), came = q => film.some(m => m.t > last.t - 40 && apart(m, q) < BY * q.size); // something moved there
  const left = () => film.some(m => m.t > last.t - 40 && apart(m, last) < last.size); // something moved where it was: it has set out
  /** The other hand: a left one instead of a right one, unless it only seems so for a moment, or is just where the right one was and has not moved. */
  const wrong = (t, q) => odd(q) && (far(q) || (left() && t - last.t > SLIP));
  /** Not the kind that plays. Close to where that one just was it is only a slip of the reader, unless the other hand has been seen lately. */
  const barred = (t, q) => lock && t - met < CHANGE && (q.side === 'Right') !== lock > 0 && !(known(t) && !far(q) && !(rival && t - rival.t < CHANGE));
  /** The kind is right, but it is where the other hand was a moment ago: once may be a slip, twice is not. */
  function doubtful(t, q) { if (!rival || t - rival.t > KEEP || odd(q) || apart(q, rival) > JUMP * q.size / 2 || !far(q)) return false; return rival.met++ < 1; }
  /** Is it flying, going by its last two readings or by what has moved since? */
  function quick() {
    const now = film.at(-1)?.t; let v = Math.hypot(last.vx, last.vy); if (now > last.t + 5) v = Math.max(v, Math.min(...film.filter(m => m.t === now).map(m => apart(m, last))) / (now - last.t)); return v > QUICK * last.size;
  }
  const me = {
    clear() { lock = 0; met = -1e9; last = home = was = rival = null; streak = turn = kind = astray = 0; tried = aiming = false; film = []; },
    /** While the player is shown where to hold the hand, only those two places are looked at. Whichever hand is found there is the one. */
    aim(on) { if (on && !aiming) { lock = 0; last = home = was = rival = null; kind = astray = streak = turn = 0; } aiming = on; if (!on) { streak = last ? WHOLE : 0; if (Math.abs(kind) >= SURE) lock = Math.sign(kind); } },
    /** A slap came from a hand that was not being read, and it is at (x, y) now, 0…1: that is the one, then. */
    follow(t, x, y) { if (last && t - last.t < 200) return; last = { x: x * w, y: y * h, vx: 0, vy: 0, t, size: last?.size ?? SPOT.tall * Math.min(w, h) }; streak = 1; tried = false; },
    /** The next look at a picture of W by H: null for the whole picture, or a square { x, y, s } in dots. moved: what moved since the last time, [{ t, x, y }], 0…1. */
    next(t, W, H, moved = []) {
      w = W; h = H; n++; for (const m of moved) film.push({ t: m.t, x: m.x * w, y: m.y * h }); film = film.filter(m => t - m.t < KEEP + 200); if (was && t - was.t > BACK) was = null;
      if (astray % 3 && home) return around(home, wide(home, ROOM));
      if (!aiming && !streak && turn % 2 === 1 && known(t) && last.whole && left() && quick()) return null; // it was easy to find, and has flown off: no use looking where it was
      return aiming || (streak > 0 ? streak % WHOLE !== 0 : turn % 2 === 1) ? square(t) : null;
    },
    /** What it found: hands as { image: points 0…1 across the whole picture, side }. Tells which of them is the one (or -1), a square if the same picture deserves a
        second look, and whether the reader has got hold of the wrong hand and should let go. doubt: a hand far from where the one was, and something did move there:
        a square around that place, to see whether it is still there. If not, say so with `sure`. */
    saw(t, hands, square1, sure = false) {
      const all = hands.map((a, i) => ({ i, side: a.side, ...box(a.image) })), before = was && all.find(q => (q.side === 'Right') === was.kind > 0 && apart(q, was.home) < JUMP * q.size && !(known(t) && !odd(q)));
      if (before) { kind = was.kind; last = null; was = null; } // the first one is back
      if (known(t)) for (const q of all) if (wrong(t, q)) rival = { x: q.x, y: q.y, t, met: 0, n: rival && t - rival.t < 1000 && apart(q, rival) < q.size ? rival.n + 1 : 1 };
      const able = (known(t) ? all.filter(q => !wrong(t, q) && !doubtful(t, q)) : all).filter(q => !barred(t, q)), mine = before || able.filter(q => !known(t) || !far(q) || (came(q) && (sure || left()))).sort((p, q) => last ? odd(p) - odd(q) || apart(p, last) - apart(q, last) : 0)[0];
      if (mine) {
        if (lock && t - met >= CHANGE && (mine.side === 'Right') !== lock > 0) lock = 0; met = t;
        if (!known(t) && !before) { if (Math.abs(kind) >= SURE && home && odd(mine)) was = { kind, home, t }; if (!last || odd(mine)) { kind = 0; home = null; } }
        const slip = odd(mine) && left(); streak = square1 ? streak + 1 : 0; turn = 0; tried = false; if (slip) return { hand: mine.i, again: null, drop: false, doubt: null }; // for now
        const d = last ? t - last.t : 1e9, v = d < 200 && d > 5; last = { x: mine.x, y: mine.y, size: mine.size, t, whole: !square1, vx: v ? (mine.x - last.x) / d : 0, vy: v ? (mine.y - last.y) / d : 0 };
        kind = Math.max(-6, Math.min(6, kind + (mine.side === 'Right' ? 1 : -1))); if (!lock && !aiming && Math.abs(kind) === 6) lock = Math.sign(kind); astray = 0; if (!home || (mine.x - w / 2) * (home.x - w / 2) > 0) home = mine; return { hand: mine.i, again: null, drop: false, doubt: null };
      }
      if (!sure && able.some(came)) return { hand: -1, again: null, drop: false, doubt: around(last, wide(last, 2)) };
      if (all.length || astray) astray++;
      const drop = !square1 && all.length > 0, again = !square1 && !tried && last && t - last.t < (drop ? HOLD : FRESH) && (drop || !quick()); if (square1) { streak = 0; turn = 0; } else turn = 1; if (again) tried = true; // once: twice the work each time would only make everything late
      return { hand: -1, again: again ? square(t) : null, drop, doubt: null };
    },
    /** All of it for one picture. eyes.whole() and eyes.near(square) read it, and give what they find as [{ image: points, side, … }]; eyes.forget() makes the reader let
        go of the hand it follows. Returns the hand that plays, or null, whether it took a square to find it, and whether the other hand is about too. */
    read(t, W, H, moved, eyes) {
      let q = me.next(t, W, H, moved);
      if (was && n % 5 === 0) { const p = around(was.home, wide(was.home, ROOM)), back = eyes.near(p).filter(a => (a.side === 'Right') === was.kind > 0); if (back.length) { const r = me.saw(t, back, p); if (!was && r.hand >= 0) { eyes.forget(); return { hand: back[r.hand], near: true }; } } } // has the first one come back?
      let found = q ? eyes.near(q) : eyes.whole(), r = me.saw(t, found, q);
      if (r.doubt) {
        const there = eyes.near(r.doubt).filter(a => { const q = { side: a.side, ...box(a.image) }; return !far(q) && !odd(q); });
        if (there.length) { if (!q) eyes.forget(); q = r.doubt; r = me.saw(t, found = there, q); } else r = me.saw(t, found, q, true);
      }
      if (r.drop) eyes.forget(); if (r.again) { q = r.again; r = me.saw(t, found = eyes.near(q), q, true); }
      return { hand: found[r.hand] ?? null, near: !!q, other: rival?.t === t && rival.n > 1 }; // seen once may be a slip
    },
  };
  return me;
}
