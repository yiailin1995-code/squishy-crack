// Two ways to drive the hands: webcam landmarks, or a pointer that moves both thumbs. On a touch screen two fingers move a thumb each.
import * as THREE from 'three';
import { heightAt, field, HALF } from './shape.js';
import { createStretch, MOST } from './stretch.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;

// ---------- the grip ----------
// Mouse play uses one ready-made grip: thumbs on the face you can see, fingers cradling the back.
export const TOUCH = 2.62;     // thumb-tip height (cm above the block's middle) at which it meets the shell
const BASE = { wrist: V(9.9, -4.5, -2.0), f: V(-0.88, 0.46, -0.12).normalize(), up: V(0.40, 0.84, 0.36) };
/** m: +1 right, -1 left. g: { x, y thumb position on the face · z thumb height · away pull-apart · roll · curl[4] } */
export function grip(hand, m, origin, g) {
  const spin = v => V(v.x * Math.cos(g.roll) - v.y * Math.sin(g.roll), v.x * Math.sin(g.roll) + v.y * Math.cos(g.roll), v.z);
  const mir = v => { const r = spin(v); r.x *= m; return r; }, lm = Array.from({ length: 21 }, () => V());
  const deep = clamp((TOUCH - g.z) / 2.2, 0, 1), hover = Math.max(0, g.z - TOUCH);
  const w = mir(BASE.wrist).add(V(g.x * 0.45 + m * (g.away * 0.95 + hover * 0.25), g.y * 0.5, 0)).add(origin);
  const f = mir(BASE.f), side = mir(BASE.up), n = V().crossVectors(f, side).normalize(); side.crossVectors(n, f);
  lm[0].copy(w);
  [[5, 1.9], [9, 0.3], [13, -1.2], [17, -2.6]].forEach(([i, o]) => lm[i].copy(w).addScaledVector(f, 9).addScaledVector(side, o));
  [5, 9, 13, 17].forEach((b, i) => {
    for (let j = 0; j < 3; j++) { const a = g.curl[i] * (j + 0.4) + i * 0.1, d = f.clone().multiplyScalar(Math.cos(a)).add(V(0, 0, Math.sin(a))).addScaledVector(side, 0.12 - i * 0.07).normalize(); lm[b + j + 1].copy(lm[b + j]).addScaledVector(d, 3); }
  });
  lm[1].copy(w); lm[2].copy(lm[1]).add(mir(V(-0.62, 0.45, 0.64)).normalize()); lm[3].copy(lm[2]).add(mir(V(-0.85, 0.28, 0.42)).normalize()); lm[4].copy(lm[3]).add(mir(V(-0.98, 0.1, 0.02)).normalize());
  hand.pose(lm);
  const thick = (g.H || HALF)[2] - HALF[2]; // how much deeper the block is when turned side on
  hand.reach(0, V(g.x, g.y, g.z + thick).add(origin), 8);
  // index and middle fingers support the back; they never dig in
  [1, 2].forEach(i => hand.reach(i, V(m * (1.1 + g.away * 0.95), g.y * 0.3 + (i === 1 ? 0.9 : -0.8), -2.6 - thick + deep * 0.2).add(origin), 4));
  return { stick: deep > 0.45 ? 0.85 : 0.05, deep };
}

// ---------- pointer ----------
export function createPointer(canvas, camera) {
  const s = { x: 0, y: 0.1, down: false, press: 0, spread: 0, long: 0, from: 0, pull: null, sx: 0, at: V(), raw: V(), two: 0, thumb: { 1: { x: 1, y: 0 }, '-1': { x: -1, y: 0 } } };
  const fingers = new Map(); let pair = null; // touching fingers by pointer id · pair: { 1: right finger, -1: left finger, wide: how far apart they landed }
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const read = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, camera); ray.ray.intersectPlane(plane, s.raw); };
  // which way is outwards: away from the middle. Taken hold of in the very middle, either way is.
  const grab = () => { s.down = true; s.sx = s.raw.x; s.side = Math.abs(s.sx) > 0.8 ? Math.sign(s.sx) : 0; };
  const up = () => { s.down = false; fingers.clear(); pair = null; };
  /** A finger came or went: start measuring afresh, so nothing jumps. */
  const regrip = () => {
    s.from = s.long; s.spread = 0; const f = [...fingers.values()];
    if (f.length > 1) { const [l, r] = f[0].x <= f[1].x ? f : [f[1], f[0]]; pair = { 1: r, '-1': l, wide: Math.hypot(r.x - l.x, r.y - l.y) }; s.down = true; s.side = 0; }
    else { pair = null; if (f.length) { s.raw.set(f[0].x, f[0].y, 0); grab(); } else s.down = false; }
  };
  const track = e => { read(e); const f = fingers.get(e.pointerId); if (f) { f.x = s.raw.x; f.y = s.raw.y; } };
  canvas.addEventListener('pointermove', e => { if (e.pointerType !== 'touch' || fingers.has(e.pointerId)) track(e); });
  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    if (e.pointerType !== 'touch') { read(e); grab(); } else { if (fingers.size > 1) return; read(e); fingers.set(e.pointerId, { x: s.raw.x, y: s.raw.y }); regrip(); }
    canvas.setPointerCapture(e.pointerId);
  });
  const lift = e => { if (e.pointerType !== 'touch') up(); else if (fingers.delete(e.pointerId)) regrip(); };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('contextmenu', e => e.preventDefault()); // a long press is a squeeze, not a menu
  addEventListener('keydown', e => { if (e.code === 'Space' && !e.repeat && !e.target.closest?.('button')) { e.preventDefault(); grab(); } });
  addEventListener('keyup', e => { if (e.code === 'Space') up(); });
  addEventListener('blur', up);

  return {
    state: s,
    /** lump: how far the clay is drawn out now (cm each way) */
    update(dt, H = HALF, lump = 0) {
      s.long = lump; if (!s.down) s.from = lump;
      s.H = H; const lx = (H[0] - 0.75) * (1 - 0.85 * Math.min(1, lump / 1.5)), ly = H[1] - 0.55;
      const k = 1 - Math.exp(-dt * 16);
      s.press = clamp(s.press + (s.down ? dt / 0.55 : -dt / 0.28), 0, 1);
      s.two += ((pair ? 1 : 0) - s.two) * k;
      const moved = s.raw.x - s.sx; if (s.down && !s.side && Math.abs(moved) > 0.5) s.side = Math.sign(moved);
      // two fingers: opening them draws the clay out, closing them pushes it back
      if (pair && lump < 0.05) { const w = Math.hypot(pair[1].x - pair[-1].x, pair[1].y - pair[-1].y); if (w < pair.wide) { pair.wide = w; s.from = lump; } } // already a lump: closing further only kneads, and opening pulls from there
      const wider = pair ? (Math.hypot(pair[1].x - pair[-1].x, pair[1].y - pair[-1].y) - pair.wide) / 2 : 0;
      const spread = pair ? Math.sign(wider) * Math.max(0, Math.abs(wider) - 0.25) : s.down ? clamp(Math.sign(moved) * s.side * Math.max(0, Math.abs(moved) - 0.5), -6, 6) : 0; // + drags outwards, − pushes back in
      s.spread += (spread - s.spread) * (1 - Math.exp(-dt * 9));
      s.pull = s.down && s.press > 0.6 && Math.abs(s.spread) > 0.05 ? clamp(s.from + s.spread * (s.spread > 0 ? 0.9 : 1.1), 0, MOST + 0.4) : null;
      const tx = s.down ? clamp(s.sx, -lx, lx) : clamp(s.raw.x, -lx, lx);
      const ty = clamp(s.raw.y, -ly, ly), out = H.p < 3 && lump < 0.3 ? Math.max(1, Math.hypot(tx / lx, ty / ly)) : 1; // a round toy has no corners to press on
      s.x += (tx / out - s.x) * k; s.y += (ty / out - s.y) * k;
      for (const m of [1, -1]) { const h = s.thumb[m]; if (pair) { const to = clamp(m * pair[m].x, 0.62, H[0] - 0.75 + lump * 0.9), base = to - lump * 0.9; if (!(h.of === pair)) { h.of = pair; h.grip = Math.min(1.4, Math.max(0.62, base)); } h.grip = Math.max(0.62, Math.min(h.grip, base)); h.x += (m * Math.min(to, h.grip + lump * 0.9 + 0.35) - h.x) * k; /* a thumb holds on where it landed and goes only as far as the clay does, or it would slide off */ const top = H.p < 3 && lump < 0.3 ? ly * Math.sqrt(1 - Math.min(0.9, (h.x / H[0]) ** 2)) : ly; h.y += (clamp(pair[m].y + 0.35, -top, top) - h.y) * k; } else if (s.two < 0.05) { h.x = s.x + m * 0.78; h.y = s.y; } }
    },
    apply(hand, m, origin, t) {
      const apart = s.long * 0.9 + clamp(s.spread * 0.3, -0.3 * Math.min(1, s.long), 0.4);
      const e = s.press * s.press * (3 - 2 * s.press), flat = 1 - 0.8 * Math.min(1, s.long / 1.2), idle = 1 - clamp(e / 0.18, 0, 1); // lifted thumbs step aside so the break is visible; behind a thin, drawn-out lump fingers lie flat or they would show in front of it
      const mix = (a, b) => a + (b - a) * s.two, h = s.thumb[m];
      return grip(hand, m, origin, { H: s.H, x: mix(s.x * (1 - idle * 0.4) + m * (0.78 + idle * 1.35 + apart), h.x + m * idle * 1.1), y: mix(s.y + m * 0.1, h.y) + Math.sin(t * 1.3 + m) * 0.03, z: TOUCH + 0.55 - e * (2.1 + 0.3 * Math.min(2, s.long)), // a drawn-out lump is thinner: press further to stay on it
         away: apart, roll: 0, curl: [0.16, 0.16, 0.2, 0.22].map(c => (c + 0.3 * e) * flat) });
    },
  };
}

// ---------- webcam ----------
class OneEuro { // smooth when still, quick when moving
  constructor(min, beta) { this.min = min; this.beta = beta; this.x = null; this.d = 0; }
  next(x, dt) { if (this.x === null) { this.x = x; return x; } const a = c => 1 / (1 + 1 / (6.283 * c * dt)); this.d += (((x - this.x) / dt) - this.d) * a(1); this.x += (x - this.x) * a(this.min + this.beta * Math.abs(this.d)); return this.x; }
}
const slot = () => ({ f: Array.from({ length: 63 }, () => new OneEuro(3, 0.4)), c: [new OneEuro(2.5, 0.45), new OneEuro(2.5, 0.45)], raw: null, at: V(), lm: null, center: V(), time: 0, seen: -1e9, real: -1e9 });
const MIRROR_MS = 4000;

export function createCameraHands() {
  const hands = { right: slot(), left: slot() }; let span = null, lastT = 0, fed = null, gap = 33; // gap: usual time between readings, ms
  const write = (side, pts, x, y, dt, time, now) => {
    const s = hands[side]; if (now - s.seen > 700) Object.assign(s, slot());
    s.raw = pts; s.at.set(x, y, 0); s.time = time; s.seen = now;
    s.c[0].next(x, dt); s.c[1].next(y, dt);
    pts.forEach((p, j) => { s.f[j * 3].next(p.x, dt); s.f[j * 3 + 1].next(p.y, dt); s.f[j * 3 + 2].next(p.z, dt); });
  };
  return {
    hands,
    /** Feed one detection. The scene is a mirror: left–right flipped, and whatever is nearer the camera is nearer you. */
    feed(r, now) {
      if (fed !== null) gap += (Math.min(now - fed, 1000) - gap) * 0.2; fed = now;
      const dt = clamp((r.time - lastT) / 1000, 0.008, 0.2); lastT = r.time;
      let list = r.image.map((im, i) => {
        const w = r.world[i].map(p => V(-p.x * 100, -p.y * 100, -p.z * 100));
        const px = p => V(p.x * r.w, p.y * r.h), d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        // cm per pixel, from the palm edges that are least foreshortened
        const pairs = [[0, 5], [0, 17], [5, 17], [0, 9]]; let k = 1e9; for (const [a, b] of pairs) k = Math.min(k, w[a].distanceTo(w[b]) / (d2(px(im[a]), px(im[b])) + 1e-3));
        const ids = [0, 5, 9, 13, 17], u = ids.reduce((s, j) => s + im[j].x, 0) / 5, v = ids.reduce((s, j) => s + im[j].y, 0) / 5;
        const palm = ids.reduce((s, j) => s.add(w[j]), V()).divideScalar(5);
        return { pts: w.map((p, j) => V(-(im[j].x - u) * r.w * k, -(im[j].y - v) * r.h * k, p.z - palm.z)), u, v, k, label: r.side[i] };
      });
      if (!list.length) return;
      const k = list.reduce((s, h) => s + h.k, 0) / list.length; span = span === null ? k : span + (k - span) * 0.15;
      for (const h of list) { h.x = -(h.u - 0.5) * r.w * span; h.y = -(h.v - 0.5) * r.h * span; }
      // when hands meet, the detector sometimes reports the same hand twice
      if (list.length > 1 && Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) < 3) list = [list[0]];
      const near = (h, s) => now - hands[s].real < 1000 ? Math.hypot(h.x - hands[s].at.x, h.y - hands[s].at.y) : null;
      let names;
      if (list.length > 1) { list.sort((a, b) => b.x - a.x); names = ['right', 'left']; }
      else { // one hand: keep whichever side it was a moment ago
        const h = list[0], a = near(h, 'right'), b = near(h, 'left');
        names = [a !== null && b !== null ? (a <= b ? 'right' : 'left') : a !== null && a < 12 ? 'right' : b !== null && b < 12 ? 'left' : Math.abs(h.u - 0.5) > 0.12 ? (h.x > 0 ? 'right' : 'left') : h.label === 'Left' ? 'right' : 'left'];
      }
      const before = names.length === 1 ? hands[names[0]].at.clone() : null, had = before && now - hands[names[0]].seen < 700;
      list.forEach((h, i) => { if (i < 2) { write(names[i], h.pts, h.x, h.y, dt, r.time, now); hands[names[i]].real = now; } });
      // the other hand dropped out: let it copy this one, mirrored, until it is found again
      if (names.length === 1) {
        const o = names[0] === 'right' ? 'left' : 'right', s = hands[o], h = list[0];
        if (s.raw && now - s.real < MIRROR_MS) write(o, h.pts.map(p => V(-p.x, p.y, p.z)), s.at.x - (had ? h.x - before.x : 0), s.at.y + (had ? h.y - before.y : 0), dt, r.time, now);
      }
    },
    /** Filtered pose carried forward to the present, to hide camera and detection delay. */
    predict(side, now) {
      const s = hands[side]; if (!s.raw) return;
      const lead = clamp((now - s.time) / 1000, 0, 0.12) * 0.75, at = f => f.x + clamp(f.d * lead, -1.5, 1.5);
      s.center.set(at(s.c[0]), at(s.c[1]), 0);
      s.lm = s.raw.map((_, j) => V(at(s.f[j * 3]), at(s.f[j * 3 + 1]), at(s.f[j * 3 + 2])));
    },
    visible(side, now) { return hands[side].raw && now - hands[side].seen < Math.max(600, gap * 3); },
    /** Missing from several readings in a row, not just waiting for the next one. */
    lost(side, now) { return now - hands[side].real > Math.max(250, gap * 3); },
    read(side) { return readPose(hands[side].lm); },
    /** Before play: can we see an open thumb-and-index pinch? One hand is enough, two start sooner. */
    guide(now, dt) {
      const g = this.hint ||= { p: 0 }, on = ['right', 'left'].filter(s => this.visible(s, now) && now - hands[s].real < 400), ok = {};
      let step = on.length ? null : 'none';
      for (const s of on) { const r = this.read(s), bad = r.flat < 0.6 ? 'turn' : r.gap < 4 ? 'wide' : null; ok[s] = !bad; step ||= bad; }
      g.p = clamp(g.p + (step ? -dt * 2 : dt / (on.length > 1 ? 0.6 : 1.6)), 0, 1);
      return { step: step || (on.length > 1 ? 'hold' : 'solo'), progress: g.p, ok };
    },
    begin(on) {
      const st = this.state = { home: null, hand: {} };
      for (const s of on) st.hand[s] = fresh(this.read(s));
      this.hint = null; return st;
    },
    /** Two fingers per hand, squeezing in the plane of the picture, where one camera is accurate. The block comes to the
        fingers rather than the other way round: it always sits between thumb and index, at any angle and place. How far
        the two fingertips are apart decides how hard they press; moving the hands apart pulls the block apart. */
    play(on, model, dt, live, H = HALF, surf = null) {
      const st = this.state || this.begin(on), k = r => 1 - Math.exp(-dt * r), info = {}, two = on.length > 1, rays = [], key = `${on}|${H.map(v => v.toFixed(1))}`;
      const R = {}, mean = V(), hits = surf?.key === key ? surf.hits : null;
      const lump = st.lump ||= createStretch(); lump.d = surf?.across ? surf.pulled : 0; let held = 0, drew = 0; // how far it is drawn out already
      for (const s of on) { const r = R[s] = this.read(s); r.c = hands[s].center.clone().add(r.mid); r.c.z = 0; mean.addScaledVector(r.c, 1 / on.length); }
      // the webcam sees about twice as much space as the scene shows
      const to = mean.clone().multiplyScalar(0.42).clamp(V(-4.5, -1.6, 0), V(4.5, 2.4, 0));
      if (!st.home) st.home = to.clone(); else st.home.lerp(to, k(16));
      const same = st.on === on.join(); st.on = on.join();
      on.forEach((s, n) => {
        const m = s === 'right' ? 1 : -1, r = R[s], h = st.hand[s] ||= fresh(r), hand = model(s), J = hand.J;
        h.gap += (r.gap - h.gap) * k(5 + 45 * Math.abs(r.gap - h.gap)); r.gap = h.gap; // steady when still, quick when moving
        if (r.gap > h.open) h.open = Math.min(7, h.open + (r.gap * 0.92 - h.open) * k(1));
        // "Fingers together" reads as anything from 1 to 2.5 cm, depending on the hand and the angle. Learn it as we go.
        h.shut = Math.min(h.shut, Math.max(SHUT[0], r.gap + 0.35)); h.shut += (SHUT[1] - h.shut) * k(0.02);
        const e = live ? clamp((h.open - r.gap) / (h.open - h.shut), 0, 1) : 0, free = e < TAP * 0.8;
        // how briskly the real fingers are working, even where the ones on screen have nowhere left to go
        h.vg += ((r.gap - (h.was ?? r.gap)) / Math.max(dt, 1e-3) - h.vg) * k(10); h.was = r.gap;
        // The hand's tilt in the picture comes from wrist and knuckles, never from the two fingertips: those meet, and
        // a direction between two touching points jumps about and used to flip the whole hand over.
        const w = V().subVectors(r.L[9], r.L[0]), C = REST[s], c0 = V().subVectors(C[9], C[0]);
        if (Math.hypot(w.x, w.y) > 3.5) {
          const a = wrap(Math.atan2(w.y, w.x) - Math.atan2(c0.y, c0.x)), max = two ? 0.4 : 1.1, want = clamp(a, -max, max) * clamp((2.8 - Math.abs(a)) / 0.8, 0, 1);
          h.angle += (want - h.angle) * k(7);
        }
        const roll = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), h.angle), dir = V(0, 1, 0).applyQuaternion(roll), out = V(m, 0, 0).applyQuaternion(roll);

        // Where on the block: each hand owns a few spots and, while open, moves to where the filling is thickest now.
        const spots = (two ? [0.3, 0.42, 0.54, 0.66, 0.78].map(v => v * m) : [0, 0.25, -0.25, 0.5, -0.5]).map(v => v * H[0]);
        if (h.key !== key) { h.key = key; h.spot = two ? 2 : 0; h.face = null; }
        const at = i => { const q = hits?.slice((n * spots.length + i) * 3), u = q?.[0], d = q?.[1]; if (u == null || d == null || u + d < 0.5) return null; return { u, d, z: q[2] ?? H[2] }; };
        if (free && hits) {
          let best = null, bs = -1; spots.forEach((x, i) => { const f = at(i), v = f ? f.u + f.d + f.z * 0.5 - Math.abs(i - 2) * 0.12 * two + (i === h.spot ? 0.5 : 0) : -1; if (v > bs) { bs = v; best = i; } });
          if (best !== null && bs > 0) h.spot = best;
        }
        const round = H.p < 3, seat = z => round ? z * 0.35 : z - 0.65; // pinch just behind the front, so you see the fingers sink in; something round is held nearer its middle, or they would slide off
        const f = (free && at(h.spot)) || h.face || (() => { const z = round ? heightAt(spots[h.spot], 0, 0, H) : H[2]; return { u: reachOf(spots[h.spot], dir, 1, seat(z), H), d: reachOf(spots[h.spot], dir, -1, seat(z), H), z }; })();
        h.face = h.face ? { u: h.face.u + (f.u - h.face.u) * k(10), d: h.face.d + (f.d - h.face.d) * k(10), z: h.face.z + (f.z - h.face.z) * k(6) } : { ...f };
        const { u, d, z } = h.face, near = clamp(seat(z) + 0.25 * e, -0.3, 5.5);
        for (const c of spots) { const x = lump.along(c); rays.push({ o: [x, 0, near], d: dir.toArray() }, { o: [x, 0, near], d: dir.clone().negate().toArray() }, { o: [x, 0, 0], d: [0, 0, 1] }); }

        h.base += (spots[h.spot] - h.base) * k(h.placed ? 5 : 1e3); h.placed = true;
        const rel = V().subVectors(r.c, mean); // held, the hand pulls the clay, which fights back more the further it goes
        if (e > 0.3 && same && h.rel) h.dev.add(V().subVectors(rel, h.rel).multiplyScalar(1 / (1 + 0.35 * h.dev.length()))); else if (e <= 0.3) h.dev.multiplyScalar(Math.exp(-dt * 5));
        if (two && same && h.rel && e > 0.45) { held++; drew += m * (rel.x - h.rel.x) / 2; }
        h.vr.lerp(V().subVectors(rel, h.rel && same ? h.rel : rel).divideScalar(Math.max(dt, 1e-3)), k(8)); h.rel = rel; h.dev.x = m * clamp(m * h.dev.x, -0.5, lump.d > 0.1 ? 0.35 : 0.9); h.dev.y = clamp(h.dev.y, -0.9, 0.9); // beyond what the clay follows, fingers slide over it a little way
        const mid = V(lump.along(h.base), 0, near).add(h.dev).add(st.home).addScaledVector(dir, (u - d) / 2);

        // The hand: one steady grip, tilted as yours is. Spare fingers copy your own, measured against your palm.
        const L = C.map(p => p.clone()), pm = palmFrame(r.L), pc = palmFrame(C), turnTo = pc.multiply(pm.invert());
        for (const b of [9, 13, 17]) for (let j = 1; j < 4; j++) {
          const i = b + j, v = V().subVectors(r.L[i], r.L[i - 1]).normalize().applyQuaternion(turnTo), s0 = h.bone[i] ||= v.clone(); s0.lerp(v, k(12));
          L[i].copy(L[i - 1]).addScaledVector(s0, 2.4);
        }
        hand.pose(L.map(p => p.applyQuaternion(roll)));
        hand.shift(V().lerpVectors(J[4], J[8], 0.5).negate().add(mid).addScaledVector(out, SEAT[0] + SEAT[2] * e).addScaledVector(dir, SEAT[1] + SEAT[3] * e));
        let push = 0; for (const i of [1, 2, 5, 9, 13, 17]) if (heightAt(J[i].x - st.home.x, J[i].y - st.home.y, 0.8, H) > 0) push = Math.max(push, H[0] * Math.abs(out.x) + H[1] * Math.abs(out.y) + 0.75 - V().subVectors(J[i], st.home).dot(out));
        h.push += (clamp(push, 0, 4) - h.push) * k(10); hand.shift(out.clone().multiplyScalar(h.push));
        // The broad of the hand only flattens the lump so far (hold). The fingertips go on, right in, until they meet as yours do.
        const half = (u + d) / 2, keep = (H[1] || 2.55), shut = Math.max(keep * 0.6 + 0.68, half * 0.6 + 0.7), hover = 0.9 + clamp(r.gap - h.open, 0, 2) * 0.4;
        const hold = [0.74, 0.62].map(rad => Math.min(Math.max(keep * 0.5 + 0.68, Math.min(shut, half + rad - 0.5)), half + rad - 0.4));
        for (const [dg, sg, rad] of [[0, -1, 0.74], [1, 1, 0.62]]) {
          const x = e < TAP ? half + rad + hover * (1 - e / TAP) : half + rad + (SKIN[dg] - half - rad) * (e - TAP) / (1 - TAP);
          const to = mid.clone().addScaledVector(dir, sg * x); if (two) to.x = st.home.x + m * Math.max(APART, m * (to.x - st.home.x)); // each hand keeps to its own side
          hand.bend(dg, to, V(0, 0, dg ? m : -m)); // in the plane of the picture, each towards the other
        }
        for (const q of [2, 3, 4]) { // spare fingers pass behind the block instead of through it
          const tip = J[q * 4 + 4], zz = heightAt(tip.x - st.home.x, tip.y - st.home.y, 0.9, H), goal = zz > 0 && tip.z > -zz - 0.8 ? 1 : 0;
          h.hide[q] = (h.hide[q] || 0) + (goal - (h.hide[q] || 0)) * k(12);
          if (h.hide[q] > 0.02) hand.reach(q, V(tip.x, tip.y, tip.z + (-H[2] - 1 - tip.z) * h.hide[q]), 6);
        }
        const opening = e < (h.e ?? 0) - dt * 0.4; h.e = e;
        info[s] = { stick: e > 0.4 && !opening ? 0.55 : 0, press: live ? [0, 1] : [], e, deep: near + H[2] - 0.7, dir, mid, hold, rub: e > 0.3 ? Math.max(0, Math.abs(h.vg) - 1.5) / 8 + Math.max(0, h.vr.length() - 3) / 15 : 0, pull: clamp(h.dev.length(), 0, 1) * 0.6 * !opening };
      });
      // Both hands holding on and moving apart draw the lump out; moving together pushes it back. It gets harder the longer it is.
      if (held < 2) st.want = null;
      else { st.want ??= lump.d; st.want = clamp(st.want + drew * (drew > 0 ? 1 / (1 + 0.15 * st.want) : 1), 0, MOST + 0.4); }
      return { home: st.home, info, rays, key, pull: live ? st.want : null };
    },
  };
}
const SEAT = [0.5, 0, -0.9, 0.5]; // cm: where the palm sits against the start pose, outwards and up, and how that changes as the fingers close
const SKIN = [0.56, 0.46]; // thumb and index, closed: from the middle of the fingertip to where the two touch (cm)
const APART = 0.82;        // the two hands' fingertips stay this far from the line between them
const SHUT = [1.3, 2.6], TAP = 0.14; // fingertip gap (cm) that counts as closed: least, and first guess; share of the squeeze spent reaching the shell
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const fresh = r => ({ gap: r.gap, open: clamp(r.gap * 0.92, 3.8, 7), angle: 0, base: 0, dev: V(), shut: SHUT[1], vg: 0, vr: V(), push: 0, hide: [], bone: [] });
/** Palm orientation: x along the hand, z out of it. */
function palmFrame(L) { const f = V().add(L[5]).add(L[9]).add(L[13]).divideScalar(3).sub(L[0]).normalize(), n = V().crossVectors(f, V().subVectors(L[5], L[17])).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, V().crossVectors(n, f), n)); }
/** Distance from (x, 0) to the block's outline along ±dir. */
function reachOf(x, dir, sg, z, H) { let t = 0; while (t < 5 && field(x + dir.x * sg * t, dir.y * sg * t, z, H) < 1) t += 0.05; return t; }
/** What thumb and index are doing. Depth is the least reliable number, so it counts for less. */
export function readPose(lm) {
  const k = 9.2 / (lm[0].distanceTo(lm[9]) + 1e-3), L = lm.map(p => p.clone().multiplyScalar(k)), d = V().subVectors(L[8], L[4]), long = Math.hypot(d.x, d.y);
  return { L, gap: Math.hypot(long, d.z * 0.6 * clamp(long / 3.5, 0.2, 1)), flat: long / (d.length() + 1e-3), mid: V().lerpVectors(lm[4], lm[8], 0.5) };
}
/** The starting pose: an open pinch shown to the camera. Same format as tracked landmarks. */
export function startPose(m) {
  const p = Array.from({ length: 21 }, () => V()), put = (i, x, y, z) => p[i].set(-m * x, y, z);
  put(0, -0.6, -5, 0); put(1, 1.9, -3.6, 0.6); put(2, 4.2, -2.4, 1); put(3, 6.4, -1.5, 1.1); put(4, 8.4, -0.6, 1);
  put(5, 2.3, 4, 0); put(6, 4.2, 7, 0.6); put(7, 6.2, 7.6, 0.9); put(8, 8.0, 6.4, 1);
  [[9, 0.3, 4.2, 0.1], [13, -1.6, 3.8, 0], [17, -3.3, 2.9, -0.14]].forEach(([b, x, y, a]) => { for (let j = 1; j < 4; j++) put(b + j, x + a * j * 2.4, y + j * 2.4, j * j * 0.12); put(b, x, y, 0); });
  return p;
}
const REST = { right: startPose(1), left: startPose(-1) };
