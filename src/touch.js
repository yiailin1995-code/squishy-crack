// Playing with real fingers on the glass. No hands are drawn: every finger presses the toy right where it touches.
//   from above: it sinks in, deeper the longer it stays (screens cannot feel how hard you press)
//   two fingers from the sides, closing: they squash it between them
//   two fingers on it, opening: the clay sticks to them and is drawn out, whichever way they go
//   one finger dragged outwards: the same, with the far end staying where it is, so one thumb is enough
import * as THREE from 'three';
import { heightAt, HALF } from './shape.js';
import { createStretch, GRIP, MOST } from './stretch.js';

export const FINGERS = 5;
const R = 0.74;              // cm: the fingertip that feels for the shell
const PAD = [0.8, 1.45];     // cm: how broad it presses, from the side and from above. From above it must be wider than the finger, or your own finger hides the dent
const LOW = 0.25;            // cm above the middle: how deep a long press gets
const HOLD = 0.35;           // share of a press from which a finger has hold of the clay
const SLACK = [0.12, 0.45];  // cm two fingers and one finger move before it counts as pulling
const REACH = 2.6;           // cm the toy can be carried about
const clamp = THREE.MathUtils.clamp;

/** any: a mouse counts as a finger too, where fingers are the main way to point. */
export function createTouch(canvas, camera, any = false) {
  const on = new Map(), st = createStretch(), ray = new THREE.Raycaster(), face = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1), hit = new THREE.Vector3();
  let next = 0, hold = null, changed = false, enabled = true;
  const s = { tips: [], pull: null, way: [1, 0, 0], shift: { x: 0, y: 0 }, lean: { x: 0, y: 0 }, press: 0, get count() { return on.size; } };
  const read = e => { const r = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, camera); ray.ray.intersectPlane(face, hit); return { x: hit.x, y: hit.y }; };
  const finger = e => any || e.pointerType === 'touch' || e.pointerType === 'pen';
  canvas.addEventListener('pointerdown', e => {
    if (!enabled || e.button || !finger(e) || on.size >= FINGERS) return;
    const used = new Set([...on.values()].map(f => f.slot)); while (used.has(next)) next = (next + 1) % FINGERS; // going round: a place just given up is not taken again at once
    on.set(e.pointerId, { slot: next, ...read(e), t: 0, e: 0, side: null }); next = (next + 1) % FINGERS; changed = true; canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => { const f = on.get(e.pointerId); if (f) Object.assign(f, read(e)); });
  const lift = e => { if (on.delete(e.pointerId)) changed = true; };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  const drop = () => { if (on.size) changed = true; on.clear(); }; addEventListener('blur', drop);

  /** A finger came or went: measure afresh from here, so nothing jumps. */
  function regrip(origin) {
    changed = false; const f = [...on.values()]; if (!f.length) { hold = null; return; }
    if (f.length === 1) { const [a] = f, x = a.x - origin.x, y = a.y - origin.y; hold = { a, x0: a.x, y0: a.y, x, y, from: st.d, sx: s.shift.x, sy: s.shift.y, dir: null }; return; }
    let best = [f[0], f[1]], far = -1; f.forEach((a, i) => f.slice(i + 1).forEach(b => { const l = Math.hypot(a.x - b.x, a.y - b.y); if (l > far) { far = l; best = [a, b]; } }));
    const [a, b] = best; hold = { a, b, wide: far, from: st.d, grip: 0, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, sx: s.shift.x, sy: s.shift.y };
  }
  return {
    state: s, drop, set enabled(v) { enabled = v; if (!v) drop(); },
    /** H: half sizes as turned now · origin: where the toy's middle is · long, way, neck: how far it is drawn out, which way, and how far out it is held · soft: how quickly a finger sinks in, 1/s */
    update(dt, { H = HALF, origin, long = 0, way = [1, 0, 0], neck = GRIP, soft = 6 }) {
      st.d = long; st.g = neck; const flat = Math.hypot(way[0], way[1]); if (long > 0 && flat > 0.5) st.u = [way[0] / flat, way[1] / flat, 0];
      if (changed) regrip(origin);
      s.tips = Array(FINGERS).fill(null); s.pull = null; let press = 0, lx = 0, ly = 0;
      for (const f of on.values()) {
        const x = f.x - origin.x, y = f.y - origin.y, q = st.in([x, y, 0]), top = heightAt(q[0], q[1], 0.1, H) * st.thin(st.on(q));
        f.side ??= top <= 0; f.t += dt; // landed next to it: this finger comes in from the side
        f.e = 0.78 * (1 - Math.exp(-f.t * soft / 1.3)) + 0.22 * (1 - Math.exp(-f.t / 1.2)); // gives way at once, then goes on sinking slowly
        const z = f.side ? -0.3 : Math.max(top, 0.9) + 0.12 - f.e * (Math.max(top, 0.9) + 0.12 - LOW) + R;
        s.tips[f.slot] = { p: [x, y, z], r: R, press: true, limit: 0.8, force: 1.5, pad: PAD[f.side ? 0 : 1], quick: 3 };
        const near = f.side ? clamp(2.2 - Math.max(Math.abs(q[0]) / H[0], Math.abs(q[1]) / H[1]), 0, 1) * 0.5 : 1; press = Math.max(press, f.e * near); if (!f.side) { lx += f.e * clamp(x / H[0], -1.2, 1.2); ly += f.e * clamp(y / H[1], -1.2, 1.2); }
      }
      s.press = press; s.lean.x = lx / Math.max(1, on.size); s.lean.y = ly / Math.max(1, on.size);
      if (!hold) { s.shift.x = s.shift.y = 0; return s; }

      const go = (x, y) => { const l = Math.hypot(x, y), k = l > REACH ? REACH / l : 1; s.shift.x = x * k; s.shift.y = y * k; };
      if (hold.b) {
        const { a, b } = hold, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-3;
        if (!hold.grip || st.d < 0.05 && l < hold.wide) { hold.wide = l; hold.from = st.d; hold.grip = Math.max(0.6, st.back(l / 2)); } // closing on a lump kneads it; opening pulls from there
        const wider = (l - hold.wide) / 2, open = Math.max(0, wider - SLACK[0]) / st.share(hold.grip); // the clay stays under the fingertips
        if (a.e > HOLD && b.e > HOLD && !(a.side && b.side) && Math.abs(wider) > SLACK[0]) { s.pull = clamp(hold.from + (wider > 0 ? open : wider * 1.1), 0, MOST + 0.4); s.way = [dx / l, dy / l, 0]; }
        go(hold.sx + ((a.x + b.x) / 2 - hold.mx) * 0.9, hold.sy + ((a.y + b.y) / 2 - hold.my) * 0.9); return s; // held between two fingers it goes where they go
      }
      const { a } = hold, vx = a.x - hold.x0, vy = a.y - hold.y0, v = Math.hypot(vx, vy); let along = 0;
      if (a.e > HOLD && !a.side) {
        if (hold.from > 0.3) { // already long: along its length, out or back in
          let [ux, uy] = st.u; const end = hold.x * ux + hold.y * uy || 1e-3; if (Math.abs(end) > 0.4 ? end < 0 : vx * ux + vy * uy < 0) { ux = -ux; uy = -uy; }
          hold.dir ??= [ux, uy]; const m = vx * hold.dir[0] + vy * hold.dir[1]; if (Math.abs(m) > SLACK[0]) s.pull = clamp(hold.from + m / 2, 0, MOST + 0.4);
        } else if (v > SLACK[1] && (hold.dir || Math.hypot(hold.x, hold.y) < 1 || vx * hold.x + vy * hold.y > 0)) { // outwards. Inwards it only kneads
          hold.dir = [vx / v, vy / v]; s.pull = clamp(hold.from + (v - SLACK[1]) / 2 / st.share(Math.max(0.8, Math.abs(hold.x * hold.dir[0] + hold.y * hold.dir[1]))), 0, MOST + 0.4);
        }
        if (s.pull !== null) s.way = [...hold.dir, 0]; if (hold.dir) along = st.d - hold.from;
      }
      const [ux, uy] = hold.dir || [0, 0]; go(hold.sx + ux * along + vx * 0.08, hold.sy + uy * along + vy * 0.08); // the far end stays put, so the middle moves half as far as the finger
      return s;
    },
  };
}
