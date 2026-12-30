// Playing with real fingers on the glass. No hands are drawn: every finger presses the toy right where it touches.
//   from above: it sinks in, deeper the longer it stays (screens cannot feel how hard you press)
//   two fingers closing, from beside it or on it: they squeeze it together, and what was drawn out gathers into a ball again
//   two fingers on it, opening: the clay sticks to them and is drawn out, whichever way they go
//   one finger dragged outwards: the same, with the far end staying where it is, so one thumb is enough
// Every change from closing to opening is a fresh pull, on top of the ones before; there is no need to lift the fingers.
import * as THREE from 'three';
import { heightAt, HALF } from './shape.js';
import { createLayers, createStretch, GRIP, MOST } from './stretch.js';

export const FINGERS = 5;
const R = 0.74;              // cm: the fingertip that feels for the shell
const PAD = [0.8, 1.45, 1.4]; // cm: how broad it presses, from the side, from above, and from the side when squeezing it into a ball. From above it must be wider than the finger, or your own finger hides the dent
const LOW = 0.25;            // cm above the middle: how deep a long press gets
const HOLD = 0.35;           // share of a press from which a finger has hold of the clay
const SLACK = [0.12, 0.45];  // cm two fingers and one finger move before it counts as pulling
const BACK = 0.35;           // cm one finger has to turn back before that counts
const BALL = 1.7;            // cm from the middle: squeezed into a ball it gives way no further than this
const REACH = 2.6;           // cm the toy can be carried about
const clamp = THREE.MathUtils.clamp;

/** any: a mouse counts as a finger too, where fingers are the main way to point. */
export function createTouch(canvas, camera, any = false) {
  const on = new Map(), st = createLayers(), ray = new THREE.Raycaster(), face = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1), hit = new THREE.Vector3();
  let next = 0, hold = null, changed = false, enabled = true, ids = 0, tall = 1, ball = 0;
  const s = { tips: [], grip: null, shift: { x: 0, y: 0 }, lean: { x: 0, y: 0 }, press: 0, get count() { return on.size; } };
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
    if (f.length === 1) { hold = { a: f[0] }; anchor(origin); return; }
    let best = [f[0], f[1]], far = -1; f.forEach((a, i) => f.slice(i + 1).forEach(b => { const l = Math.hypot(a.x - b.x, a.y - b.y); if (l > far) { far = l; best = [a, b]; } }));
    const [a, b] = best; hold = { a, b, id: ++ids, mode: null, lo: far, hi: far, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, sx: s.shift.x, sy: s.shift.y };
  }
  /** One finger: what it does next is measured from where it is now. */
  function anchor(origin) { const { a } = hold; Object.assign(hold, { id: ++ids, mode: null, x0: a.x, y0: a.y, x: a.x - origin.x, y: a.y - origin.y, sx: s.shift.x, sy: s.shift.y, far: 0, dir: null }); }
  const span = createStretch(); /** How much of a pull gripped at `neck` reaches clay x cm from the middle. */
  const share = (x, neck) => { span.g = neck; return span.share(x); };

  return {
    state: s, drop, set enabled(v) { enabled = v; if (!v) drop(); },
    /** H: half sizes as turned now · origin: where the toy's middle is · neck, soft: see kinds.js · last: the latest from the simulation: layers (how it is drawn out), held (which pull it is following), loose (0…1, how far the shell has come apart), tall (cm from the middle to its top) */
    update(dt, { H = HALF, origin, neck = GRIP, soft = 6, last }) {
      st.set(last?.layers); const loose = last?.loose || 0; if (!on.size && last?.tall) tall = clamp(last.tall / H[2], 0.6, 1.5);
      if (changed) regrip(origin);
      s.tips = Array(FINGERS).fill(null); s.grip = null; let press = 0, lx = 0, ly = 0;
      ball += ((hold?.b && hold.mode === 'close' ? clamp((hold.hi - Math.hypot(hold.b.x - hold.a.x, hold.b.y - hold.a.y)) / 1.6, 0, 1) * loose : 0) - ball) * (1 - Math.exp(-dt * 10));
      for (const f of on.values()) {
        let x = f.x - origin.x, y = f.y - origin.y; const q = st.in([x, y, 0]), top = heightAt(q[0], q[1], 0.1, H) * tall * st.thin(q);
        f.side ??= top <= 0; f.t += dt; // landed next to it: this finger comes in from the side
        f.e = 0.78 * (1 - Math.exp(-f.t * soft / 1.3)) + 0.22 * (1 - Math.exp(-f.t / 1.2)); // gives way at once, then goes on sinking slowly
        const near = f.side ? clamp(2.2 - Math.max(Math.abs(q[0]) / H[0], Math.abs(q[1]) / H[1]), 0, 1) * 0.5 : 1; press = Math.max(press, f.e * near); if (!f.side) { lx += f.e * clamp(x / H[0], -1.2, 1.2); ly += f.e * clamp(y / H[1], -1.2, 1.2); }
        // squeezing it into a ball, fingers cup it instead of digging in
        const pad = f.side ? PAD[0] + (PAD[2] - PAD[0]) * ball : PAD[1], deep = f.e * (1 - 0.75 * ball), from = Math.max(top, 0.9) + 0.12;
        if (f.side && ball > 0.01) { const l = Math.hypot(x, y) || 1, k = Math.max(1, (BALL + pad) * ball / l); x *= k; y *= k; }
        const z = f.side ? -0.3 : from - deep * (from - LOW) + R;
        s.tips[f.slot] = { p: [x, y, z], r: R, press: true, limit: 0.8, force: 1.5, pad, quick: 3 };
      }
      s.press = press; s.lean.x = lx / Math.max(1, on.size); s.lean.y = ly / Math.max(1, on.size);
      if (!hold) { s.shift.x = s.shift.y = 0; return s; }

      const go = (x, y) => { const l = Math.hypot(x, y), k = l > REACH ? REACH / l : 1; s.shift.x = x * k; s.shift.y = y * k; };
      if (hold.b) {
        const { a, b } = hold, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1e-3, way = [dx / l, dy / l, 0];
        const turn = (mode, from) => { hold.mode = mode; hold.id = ++ids; hold.from = from; hold.hi = Math.max(l, mode === 'close' ? from : 0); hold.lo = Math.min(l, mode === 'open' ? from : 99); hold.neck = Math.max(neck, Math.min(3.4, from / 2)); };
        if (a.e < HOLD || b.e < HOLD) hold.hi = hold.lo = l; else { hold.hi = Math.max(hold.hi, l); hold.lo = Math.min(hold.lo, l); }
        if (hold.mode !== 'open' && l > hold.lo + 2 * SLACK[0] && !(a.side && b.side)) turn('open', hold.lo);
        else if (hold.mode !== 'close' && l < hold.hi - 2 * SLACK[0]) turn('close', hold.hi);
        const by = Math.max(0, Math.abs(l - hold.from) / 2 - SLACK[0]);
        s.grip = { id: hold.id, both: true, way, neck: hold.neck, open: hold.mode === 'open' && l > hold.from ? Math.min(MOST + 0.4, by / share(Math.max(0.6, hold.from / 2), hold.neck)) : 0, close: hold.mode === 'close' && l < hold.from ? by : 0 }; // the clay stays under the fingertips
        go(hold.sx + ((a.x + b.x) / 2 - hold.mx) * 0.9, hold.sy + ((a.y + b.y) / 2 - hold.my) * 0.9); return s; // held between two fingers it goes where they go
      }
      const { a } = hold; if (a.side) return s; if (a.e < HOLD && !hold.mode) { hold.x0 = a.x; hold.y0 = a.y; }
      let vx = a.x - hold.x0, vy = a.y - hold.y0, v = Math.hypot(vx, vy); hold.far = Math.max(hold.far, v);
      if (hold.mode && v < hold.far - BACK) { anchor(origin); vx = vy = v = 0; } // it turns back
      if (!hold.mode && v > SLACK[1]) { if (Math.hypot(hold.x, hold.y) < 1 || vx * hold.x + vy * hold.y > 0) hold.mode = 'open'; else if (st.d > 0.3) hold.mode = 'close'; } // inwards on a round lump it only kneads
      if (!hold.mode) { go(hold.sx + vx * 0.08, hold.sy + vy * 0.08); return s; }
      if (v > 0.3 || !hold.dir) hold.dir = [vx / (v || 1), vy / (v || 1)];
      const [ux, uy] = hold.dir, way = [ux, uy, 0], by = Math.max(0, v - SLACK[1]) / 2;
      if (hold.mode === 'close') { s.grip = { id: hold.id, way, open: 0, close: by }; go(hold.sx + vx / 2 * loose, hold.sy + vy / 2 * loose); return s; }
      const k = share(Math.max(0.8, Math.abs(hold.x * ux + hold.y * uy)), neck), got = last?.held === hold.id ? st.top.d * k : 0;
      s.grip = { id: hold.id, way, neck, open: Math.min(MOST + 0.4, by / k), close: 0 };
      const go1 = 0.08 + 0.92 * loose; go(hold.sx + ux * Math.max(0, v - got) * go1, hold.sy + uy * Math.max(0, v - got) * go1); // the clay sticks to the finger: what it does not give by getting longer, the whole toy goes along
      return s;
    },
  };
}
