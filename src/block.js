// The block in the hands: filling, shell and the way fingertips meet them. Runs in a worker; also used by tests.
import { Shell, rot } from './shell.js';
import { CELL, CENTER } from './shape.js';
import { createLayers, MOST } from './stretch.js';
import { KINDS } from './kinds.js';

let touching = 0; // seconds since a pressing finger last touched, counting down
let mixed = 0; // 0 untouched … 1 kneaded into one colour
let stir = 0, activity = 0, stirX = 0; // how fast fingers are moving through clay
let core, shell, sent = false, tips = [], stretch = createLayers(), hold = { id: 0 }, gather = 0, low = 0, K = KINDS.classic;
export const init = c => { core = c; };
export function reset(seed, kind = 'classic') { K = KINDS[kind]; core.reset(K); core.mesh(); activity = touching = mixed = gather = low = 0; stretch = createLayers(); hold = { id: 0 }; shell = new Shell(core, seed, K); shell.stretch = stretch; tips = []; sent = false; }

// catch-up rate (1/s) in free air and in clay, and the furthest a fingertip may trail (cm)
const DRAG = { air: 45, max: 1.7 }; // in clay: K.drag

const TOUGH = 6, STICK = 18; // how readily clay follows when pulled (1/s): the hands on screen, which give way to it, and real fingers, which it has to keep up with
const FADE = 0.3;            // 1/cm: how fast earlier pulls give way as a new one draws the clay its own way
const LAYERS = 4;            // pulls remembered at once
/** 0…1: a shell that still holds together does not let the clay be drawn out or balled up; it has to be cracked open first. */
const loose = () => Math.min(1, Math.max(0, (shell.brokenCount / shell.edges.length - 0.08) / 0.3));

/** The hands on screen draw the lump out. want: how far (cm) they would like each half to go, or null when they are not pulling. way: which way, seen from outside. */
function pull(want, way, inv, dt, held, fold) {
  if (want === null && !stretch.d) return 0;
  const x = rot(inv, way), st = stretch.top || stretch.add(x, K.grip), was = st.d; let swung = 0;
  for (const l of stretch.list) if (l !== st) l.d *= Math.exp(-dt * 4);
  if (want !== null && held) {
    const most = MOST * K.pull * loose(), c = st.on(x);
    if (Math.abs(c) < 0.7 && st.d > 0.05) { if (want > 0.25) st.d *= Math.exp(-dt * 4); } // pulled quite another way: first that length goes back in
    else { const k = st.d > 0.05 ? 1 - Math.exp(-dt * 9) : 1, u = st.u.map((v, a) => v + (x[a] * (c < 0 ? -1 : 1) - v) * k), l = Math.hypot(...u); swung = st.d * (1 - Math.abs(c)) > 1e-5 ? 1e-6 : 0; st.u = u.map(v => v / l); // a long lump swings round with the fingers
      st.d += (Math.min(Math.max(0, want), Math.max(most, was)) - was) * (1 - Math.exp(-dt * TOUGH)); }
  } else if (held && activity > 0.1) st.d *= Math.exp(-dt * 0.35 * Math.min(1, activity)); // kneading works it back into a lump
  if (K.recoil && !(want !== null && held)) st.d *= Math.exp(-dt * K.recoil);
  if (fold && st.d > 0.8) st.d += (0.8 - st.d) * (1 - Math.exp(-dt * 9));
  const drew = st.d - was; tidy(); if (drew > 0) shell.part();
  return drew || swung;
}
const tidy = keep => { for (let i = stretch.list.length - 1; i >= 0; i--) if (stretch.list[i].d < 0.01 && stretch.list[i] !== keep) stretch.list.splice(i, 1); };

/** Real fingers on a screen. g: { id: new for every fresh pull or squeeze · way · both: two fingers have it · open: cm each half is to get longer than it was, neck: cm from the middle it is held · close: cm each finger has come in }
    Every pull starts from the shape the last one left, so it can be drawn out again and again, any way; closing gathers all of it. */
function handle(g, inv, dt, held) {
  const { list } = stretch, free = loose(), most = MOST * K.pull * free, on = g && held, was = list.map(l => l.d); let swung = 0, grew = false, want = 0;
  if (!on) hold = { id: 0 };
  else {
    if (g.id !== hold.id) hold = { id: g.id, from: list.map(l => [l, l.d]) };
    const x = rot(inv, g.way);
    if (g.both && hold.way) { // held at both ends it turns with the fingers
      const a = hold.way, c = Math.min(1, a[0] * x[0] + a[1] * x[1] + a[2] * x[2]), n = [a[1] * x[2] - a[2] * x[1], a[2] * x[0] - a[0] * x[2], a[0] * x[1] - a[1] * x[0]], w = 1 + c, l = Math.hypot(...n, w);
      if (c > -0.5 && Math.hypot(...n) > 1e-5) { const q = [...n, w].map(v => v / l); for (const e of list) e.u = rot(q, e.u); if (stretch.d > 0.05) swung = 1e-6; }
    }
    hold.way = x;
    if (g.open > 0.02 && most > 0.02) {
      const l = hold.layer ||= stretch.add(x, g.neck || K.grip), d = l.d;
      if (!g.both && l.d > 0.05) { const c = l.on(x) < 0 ? -1 : 1, k = 1 - Math.exp(-dt * 9), u = l.u.map((v, a) => v + (x[a] * c - v) * k), m = Math.hypot(...u); l.u = u.map(v => v / m); swung = 1e-6; }
      l.d += (Math.min(g.open, most) - d) * (1 - Math.exp(-dt * STICK)); const more = Math.max(0, l.d - d); grew = more > 0;
      // there is only so much clay: the earlier pulls give way, most of all those that went the same way
      let along = 0; for (const e of list) if (e !== l) { e.d *= Math.exp(-more * FADE); along += e.d * Math.abs(e.on(l.u)); }
      const over = Math.min(l.d + along - most, more * 1.5 + dt); if (over > 0 && along > 0.01) for (const e of list) if (e !== l) e.d *= Math.max(0, 1 - Math.min(1, over / along) * Math.abs(e.on(l.u)));
    }
    if (g.close > 0) {
      let all = 0, along = 0; for (const [l, d] of hold.from) { all += d; along += d * Math.abs(l.on(x)); }
      const left = Math.max(0, 1 - g.close * 1.5 / Math.max(0.3, along, all * 0.6)); for (const [l, d] of hold.from) if (l.d > d * left) l.d += (d * left - l.d) * (1 - Math.exp(-dt * STICK));
      if (g.both) want = Math.min(1, g.close / 0.8) * free;
    }
  }
  gather += (want - gather) * (1 - Math.exp(-dt * (want > gather ? 12 : 5)));
  const pulling = on && g.open > 0.02;
  if (!pulling) { const k = (K.recoil && !(on && g.both) ? K.recoil : 0) + (held && activity > 0.1 ? 0.35 * Math.min(1, activity) : 0); if (k) for (const l of list) l.d *= Math.exp(-dt * k); }
  if (list.length > LAYERS) list[0].d *= Math.exp(-dt * 12);
  let drew = 0; list.forEach((l, i) => { drew += Math.abs(l.d - (was[i] || 0)); });
  tidy(hold.layer); if (grew) shell.part();
  return drew > 1e-6 ? drew : swung;
}

// Pseudo-haptics: a fingertip is held on the solid shell until it pushes hard enough to break through.
function resist(list, dt) {
  return list.map((t, i) => {
    const s = tips[i] || (tips[i] = { off: [0, 0, 0], free: 0, load: 0, at: null });
    s.free = Math.max(0, s.free - dt); s.load = 0;
    s.go = (s.go || [0, 0, 0]).map((v, a) => v + ((t && s.was ? (t.p[a] - s.was[a]) / dt : 0) - v) * (1 - Math.exp(-dt * 20))); s.was = t ? t.p.slice() : null;
    const leaving = n => s.go[0] * n[0] + s.go[1] * n[1] + s.go[2] * n[2] > 1; // cm/s: a finger on its way out breaks nothing
    // Where the finger first met the shell is where it stays until the shell gives; the push is measured from there.
    // (Asking for the nearest surface each time goes wrong once the real finger is well inside: another face is nearer.)
    if (!t || s.free > 0 || (s.hold && (shell.s[s.hold.id].free || shell.cracked && shell.s[s.hold.id].whole < 0.55))) s.hold = null;
    const within = t && s.at && shell.cracked && (shell.probe(s.at, t.r)?.depth ?? 0) > 0.35; // already through: the shell must not trap it on the way out
    if (t && s.free <= 0 && !s.hold && !within) { const h = shell.probe(t.p, t.r); if (h && h.depth > 0.04 && !(shell.cracked && leaving(h.n))) s.hold = { id: h.id, n: h.n, q: t.p.map((v, a) => v + h.n[a] * Math.min(0.6, h.depth - 0.04)) }; }
    if (s.hold) {
      const { id, n, q } = s.hold, d = t.p.map((v, a) => v - q[a]), over = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), slide = d.map((v, a) => v + n[a] * over);
      const limit = t.press ? (t.limit || 1.35) * K.tough * (shell.cracked ? 0.55 : 1) : Infinity; // once cracked it is weaker
      // how far (cm) the real finger must push past the shell before it gives
      s.hold.from ??= over;
      if (over < 0) s.hold = null;
      else {
        s.load = t.press ? Math.min(1, over / limit) : 0; if (t.press) { touching = 0.3; shell.lean(q.map((v, a) => v - n[a] * t.r), s.load); }
        s.lean = over > limit && over > s.hold.from + 0.2 && !leaving(n) ? (s.lean || 0) + dt : 0; // one bad camera reading is not a push
        if (s.lean > 0.08) {
          const g = shell.s[id], e = q.map((v, a) => v - n[a] * t.r - g.p[a]), i = [-g.q[0], -g.q[1], -g.q[2], g.q[3]];
          shell.impact(id, rot(i, e).map((v, a) => v + g.c[a]), t.force || 1); s.free = 0.45; s.lean = 0; s.hold = null; s.at = q.slice();
        } else {
          const grip = Math.max(0, 1 - over * 4), give = Math.min(over, limit) * 0.1; // pressed, it no longer slides about
          for (let a = 0; a < 3; a++) { const m = slide[a] * grip; q[a] += m; } s.at = q.map((v, a) => v - n[a] * give); s.off = s.at.map((v, a) => v - t.p[a]); return s;
        }
      }
    }
    if (!t) { s.at = null; s.off = [0, 0, 0]; return s; }
    if (t.press && shell.cracked && s.at && core.w.density(...s.at.map((v, a) => v / CELL + CENTER[a])) > 0.4) touching = 0.3; // sitting in the clay counts, moving or not
    if (!s.at || !shell.cracked && s.free <= 0) s.at = t.p.slice();
    // Clay drag: the fingertip creeps towards where the real finger is, at a speed set by how hard it pushes.
    const d = t.p.map((v, a) => v - s.at[a]), l = Math.hypot(...d);
    if (l > 1e-4) {
      // the whole pad feels for clay, not only the point of the fingertip
      const back = t.back || [0, 0, 0], den = h => { let m = 0; for (let j = 0; j < (t.back ? 5 : 1); j++) m = Math.max(m, core.w.density(...s.at.map((v, a) => (v + d[a] / l * h + back[a] * j / 4) / CELL + CENTER[a]))); return m; };
      const ahead = !shell.cracked ? 0 : Math.min(1, Math.max(den(t.r * 0.6), den(t.r + 0.15)) / 2.2); // clay in the way, 0…1
      if (t.press && ahead > 0.25) touching = 0.3;
      const soft = K.drag * (t.quick || 1), rate = DRAG.air + (soft - DRAG.air) * Math.sqrt(ahead), k = 1 - Math.exp(-rate * dt);
      s.at = s.at.map((v, a) => v + d[a] * k);
      const near = shell.cracked ? Math.max(ahead, 0.7 * Math.min(1, den(-t.r - 0.15) / 2.2)) : 0; // clay peeling off behind the finger sounds too
      if (near > 0.15) { // averaged as a direction, so back-and-forth tracking jitter cancels out
        s.vel = (s.vel || [0, 0, 0]).map((v, a) => v + (d[a] * k / dt - v) * (1 - Math.exp(-dt * 14)));
        stir += Math.max(0, Math.hypot(...s.vel) - 0.7) * near * (t.press ? 1 : 0.5); if (t.press) stirX = s.at[0];
      } else s.vel = null;
      const rest = l * (1 - k); if (rest > DRAG.max) s.at = t.p.map((v, a) => v - d[a] / l * DRAG.max);
    }
    s.off = s.at.map((v, a) => v - t.p[a]);
    return s;
  });
}

export function frame(m) {
  core.heal = m.calm ? 0.3 : 0; const t0 = performance.now(), dt = Math.min(Math.max(m.dt, 1 / 120), 1 / 20), steps = dt > 0.025 ? 2 : 1;
  // everything below happens in the block's own frame, which may be turned in the hands
  const T = m.turn, inv = [-T[0], -T[1], -T[2], T[3]]; shell.turn = T;
  for (const t of m.tips) if (t) { t.w = rot(inv, t.p); t.p = stretch.in(t.w); if (t.deep) t.back = rot(inv, [0, 0, -t.deep]); }
  for (let o = 0; o < m.colliders.length; o += 10) for (const k of [0, 4]) { const p = stretch.in(rot(inv, [m.colliders[o + k], m.colliders[o + k + 1], m.colliders[o + k + 2]])); m.colliders.set(p, o + k); if (stretch.d) m.colliders[o + k + 3] /= stretch.thin(p); }
  shell.events.length = 0; touching = Math.max(0, touching - dt); stir = 0;
  const load = resist(m.tips, dt), offs = load.map((s, i) => { const t = m.tips[i]; if (!t) return [0, 0, 0]; return stretch.d ? stretch.out(t.p.map((v, a) => v + s.off[a])).map((v, a) => v - t.w[a]) : s.off; });
  if ((m.grip ? m.grip.open > 0 || m.grip.close > 0 : m.pull != null && m.pull < stretch.d) && shell.cracked && m.tips.some(t => t?.press)) touching = 0.3; // pushing the ends together: the grip is on them even where the middle is thin
  const held = touching > 0 && shell.cracked, drew = m.stick ? handle(m.grip, inv, dt, held) : pull(m.pull ?? null, m.way || [1, 0, 0], inv, dt, held, m.fold); if (!m.stick) gather = 0;
  // 1.8 cm/s of finger travel in the filling is steady kneading
  const want = touching > 0 && shell.cracked ? Math.max(0, stir / 1.8 - 0.15) + (m.rub || 0) + Math.abs(drew) / dt * 0.35 * Math.min(1, Math.abs(drew) / dt / 0.3) : 0; activity += (want - activity) * (1 - Math.exp(-dt * (want > activity ? 40 : 14)));
  if (K.blend && touching > 0) mixed = Math.min(1, mixed + dt * K.blend * Math.min(1.5, activity));
  let changed = false;
  if (shell.cracked) {
    // real fingers on a screen bring no hand with them: the pad of each presses right where the fingertip has got to, from the viewer's side
    const c = [...m.colliders], up = rot(inv, [0, 0, 1]); m.tips.forEach((t, i) => {
      if (!t?.pad || !tips[i].at) return; const w = stretch.out(tips[i].at);
      for (const h of [t.pad - t.r, t.pad - t.r + 4]) { const p = stretch.in(w.map((v, a) => v + up[a] * h)); c.push(...p, t.pad / Math.max(0.45, stretch.thin(p))); } c.push(0, 0);
    });
    core.gather = gather * 4.5; core.floor = m.floor ? { n: rot(inv, m.plate.n), d: m.floor } : null;
    const n = c.length / 10;
    for (let i = 0; i < n; i++) {
      const o = i * 10, d = i * 16, at = k => c[o + k] / CELL + CENTER[k % 4];
      core.C.set([at(0), at(1), at(2), c[o + 3] / CELL, at(4), at(5), at(6), c[o + 7] / CELL], d);
    }
    core.w.setColliders(n);
    changed = core.step(dt, steps);
  }
  const mesh = changed || drew || !sent ? core.mesh(!sent) : {}; if (mesh.verts) low = stretch.draw(mesh.verts, CELL, CENTER, rot(inv, m.plate.n.map(v => -v))); if (mesh.verts && core.yolk) mesh.yolk = core.yolk.slice(); sent = true;
  const at = m.tips.map((t, i) => t && t.press && tips[i].at ? tips[i].at : null).filter(Boolean);
  shell.step(dt, m.origin, m.plate, at, activity, touching > 0, mixed);
  const shards = shell.out.slice();
  // where is the surface now? each ray comes in from 6 cm out; the answer is how far from the block's middle plane it lands
  const hits = !shell.cracked ? null : (m.rays || []).map(r => {
    const o = rot(inv, r.o), d = rot(inv, r.d);
    for (let t = stretch.d ? 7.5 : 6; t > -2; t -= 0.12) if (core.w.density(...stretch.in(o.map((v, a) => v + d[a] * t)).map((v, a) => v / CELL + CENTER[a])) > 1.25) return t;
    return null;
  });
  return {
    hits, key: m.key,
    type: 'frame', epoch: m.epoch, ...mesh, shards, events: touching > 0 ? shell.events.slice(0, 24) : shell.events.filter(e => e.tick), origin: m.origin, cracked: shell.cracked, mixed,
    broken: shell.brokenCount / shell.edges.length, touch: touching > 0, activity, stirX, turn: T, offs: offs.map(o => rot(T, o)), pulled: stretch.d, grip: stretch.top?.g || K.grip, way: rot(T, stretch.u), layers: stretch.list.map(l => ({ d: l.d, g: l.g, u: rot(T, l.u) })), held: hold.layer ? hold.id : 0, loose: loose(), low, tall: core.surface(rot(inv, [0, 0, 1])).r, across: Math.abs(rot(T, stretch.u)[0]) > 0.7, load: load.map(s => s.load), ms: performance.now() - t0,
  };
}
