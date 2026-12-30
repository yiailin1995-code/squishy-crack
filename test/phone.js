// Fingers on a phone, for tests: real touch events go in, the simulation runs, the clay as drawn comes out.
import { PerspectiveCamera } from 'three';
import { createTouch } from '../src/touch.js';
import { createCore } from '../src/core.js';
import * as block from '../src/block.js';
import { KINDS } from '../src/kinds.js';

globalThis.addEventListener ??= () => {};
export const core = createCore(); block.init(core);
/** Fingers on a phone, playing with the real thing. x, y in cm from the toy's resting place. */
export function phone(id = 'classic', seed = 5) {
  const on = {}, canvas = { addEventListener: (k, f) => { on[k] = f; }, getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }), setPointerCapture() {} };
  const cam = new PerspectiveCamera(26, 0.5, 5, 140); cam.position.set(0, 0, 36.4); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const cm = 800 / (2 * 35.4 * Math.tan(13 * Math.PI / 180));
  const K = KINDS[id], H = K.shape.half, touch = createTouch(canvas, cam), origin = { x: 0, y: 0 }, down = new Set(); block.reset(seed, id); let last = null, verts = null;
  const e = (k, p) => ({ pointerId: k, pointerType: 'touch', button: 0, clientX: 200 + p[0] * cm, clientY: 400 - p[1] * cm });
  const P = {
    touch, origin, events: [], get verts() { return verts; }, send: (type, k, p = [0, 0]) => on[type](e(k, p)), get last() { return last; },
    run(n, at) {
      for (let i = 0; i < n; i++) {
        (at ? at(n > 1 ? i / (n - 1) : 1) : []).forEach((p, k) => { if (p) { P.send(down.has(k) ? 'pointermove' : 'pointerdown', k, p); down.add(k); } else if (down.delete(k)) P.send('pointerup', k); });
        const s = touch.update(1 / 60, { H, origin, last, neck: K.grip, soft: K.drag }), k = 1 - Math.exp(-(s.count ? 30 : 9) / 60); origin.x += (s.shift.x - origin.x) * k; origin.y += (s.shift.y - origin.y) * k;
        last = block.frame({ dt: 1 / 60, tips: s.tips.map(t => t && { ...t }), colliders: new Float32Array(0), grip: s.grip, stick: true, floor: H[2], origin: [origin.x, origin.y, 0], turn: [0, 0, 0, 1], rays: [], plate: { n: [0, 0, 1], d: -H[2] } }); P.events.push(...last.events); if (last.verts) verts = last.verts;
      }
      return last;
    },
    up(n = 1) { for (const k of [...down]) { P.send('pointerup', k); down.delete(k); } return P.run(n); },
  };
  return P;
}
export const at = d => core.surface(d).r, wide = v => { let x = 0, y = 0; for (let o = 0; o < v.length; o += 10) { x = Math.max(x, Math.abs(v[o] - 40) / 4); y = Math.max(y, Math.abs(v[o + 1] - 36) / 4); } return [x, y]; };

/** Two fingers r cm each side of the middle, along `deg`. */
export const pair = (r, deg) => { const a = deg * Math.PI / 180, x = r * Math.cos(a), y = r * Math.sin(a); return [[-x, -y], [x, y]]; };
/** How far the clay, as drawn, reaches from the middle along `deg`. */
export const reach = (v, deg) => { const a = deg * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); let m = 0; for (let o = 0; o < v.length; o += 10) m = Math.max(m, (v[o] - 40) / 4 * x + (v[o + 1] - 36) / 4 * y); return m; };
export const uneven = v => { const r = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map(d => reach(v, d)); return Math.max(...r) / Math.min(...r); };
/** A toy that has been cracked open all over. */
export const opened = id => { const p = phone(id); if (!KINDS[id].bare) for (let k = 0; k < (id === 'choco' ? 8 : 5); k++) { p.run(36, () => [[(k % 3 - 1) * 1.3, k % 2 * 1.4 - 0.7]]); p.up(5); } return p; };
