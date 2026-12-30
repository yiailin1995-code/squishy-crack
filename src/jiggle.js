// The whole toy answers a touch: it spreads a little under the finger, leans towards it, and shakes when let go.
// Your finger covers the dent itself, so this is what tells you it is soft.
const SPREAD = 0.06;  // share it widens by when pressed fully
const LEAN = 0.13;    // rad it tips towards a finger at its edge

/** quiver: how much of this a toy does, 0…1 · hz: how fast it shakes · calm: how soon it stops, 1/s */
export function createJiggle() {
  const s = { spread: 0, x: 0, y: 0 }, v = { spread: 0, x: 0, y: 0 };
  return Object.assign(s, {
    update(dt, press, lean, { quiver, hz, still }) {
      const to = { spread: press * SPREAD * quiver, x: lean.x * LEAN * (0.35 + 0.65 * quiver), y: lean.y * LEAN * (0.35 + 0.65 * quiver) }, w = hz * 2 * Math.PI, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
      for (let i = 0; i < n; i++) for (const k of ['spread', 'x', 'y']) { const damp = press > 0.02 ? Math.max(still, w * 0.7) : still; v[k] += ((to[k] - s[k]) * w * w - v[k] * 2 * damp) * h; s[k] += v[k] * h; } // under a finger it hardly shakes
      return s;
    },
    reset() { for (const k of ['spread', 'x', 'y']) s[k] = v[k] = 0; },
  });
}
